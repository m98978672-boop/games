"""Локальные «мозги»: llama.cpp + GGUF-модель, уже стоящие на этом ПК.

Установщик кладёт в папку программы рантайм (llama-server.exe) и модель (.gguf),
поэтому агенту не нужны ни интернет, ни ключи API, ни библиотеки Python.

Менеджер умеет:
  • находить рантайм и модель (в т.ч. после переустановки/обновления);
  • поднимать сервер с числом потоков и контекстом, подобранным под железо;
  • держать его в рамках теплового бюджета (в «жару» — остановить);
  • отдавать статус в UI и честно сообщать, чего не хватает.
"""

from __future__ import annotations

import json
import os
import subprocess
import sys
import time
import urllib.error
import urllib.request
from pathlib import Path
from typing import Callable

CREATE_NO_WINDOW = 0x08000000
BELOW_NORMAL_PRIORITY_CLASS = 0x00004000
MODEL_SUFFIXES = (".gguf",)
HEALTH_TIMEOUT_S = 90.0


def _default_runtime_dir() -> Path:
    env = os.environ.get("LIBRARIAN_HOME")
    if env:
        return Path(env) / "runtime"
    if getattr(sys, "frozen", False):
        return Path(sys.executable).resolve().parent / "runtime"
    return Path(__file__).resolve().parent.parent / "runtime"


def _default_models_dir() -> Path:
    env = os.environ.get("LIBRARIAN_HOME")
    if env:
        return Path(env) / "models"
    if getattr(sys, "frozen", False):
        return Path(sys.executable).resolve().parent / "models"
    return Path(__file__).resolve().parent.parent / "models"


class LocalBrain:
    def __init__(
        self,
        runtime_dir: Path | None = None,
        models_dir: Path | None = None,
        port: int = 8091,
        host: str = "127.0.0.1",
        spawn: Callable | None = None,
        health_get: Callable | None = None,
        clock: Callable = time.time,
        sleep: Callable = time.sleep,
    ) -> None:
        self.runtime_dir = Path(runtime_dir) if runtime_dir else _default_runtime_dir()
        self.models_dir = Path(models_dir) if models_dir else _default_models_dir()
        self.port = int(port)
        self.host = host
        self._spawn = spawn or self._real_spawn
        self._health_get = health_get or self._real_health
        self._clock = clock
        self._sleep = sleep
        self._proc = None
        self.owned = False
        self.last_error = ""
        self.last_started_at = 0.0
        self.threads = 0
        self.ctx = 0
        self.log_path = self.runtime_dir / "brain.log"

    # ---------------- обнаружение ----------------

    def find_server_exe(self) -> Path | None:
        if not self.runtime_dir.is_dir():
            return None
        preferred = self.runtime_dir / "llama-server.exe"
        if preferred.is_file():
            return preferred
        found = sorted(self.runtime_dir.rglob("llama-server.exe"))
        return found[0] if found else None

    def find_model(self) -> Path | None:
        if not self.models_dir.is_dir():
            return None
        models = [p for p in self.models_dir.rglob("*") if p.suffix.lower() in MODEL_SUFFIXES and p.is_file()]
        if not models:
            return None
        # предпочитаем самую крупную (лучшее качество в пределах лимита 2 ГБ)
        models.sort(key=lambda p: p.stat().st_size, reverse=True)
        return models[0]

    @property
    def server_exe(self) -> Path | None:
        return self.find_server_exe()

    @property
    def model_path(self) -> Path | None:
        return self.find_model()

    @property
    def available(self) -> bool:
        return bool(self.server_exe and self.model_path)

    @property
    def chat_url(self) -> str:
        return f"http://{self.host}:{self.port}/v1/chat/completions"

    @property
    def model_name(self) -> str:
        model = self.model_path
        return model.stem if model else ""

    def missing(self) -> list[str]:
        problems = []
        if not self.server_exe:
            problems.append("нет рантайма llama-server.exe")
        if not self.model_path:
            problems.append("нет файла модели .gguf")
        return problems

    def install_size_bytes(self) -> int:
        total = 0
        for folder in (self.runtime_dir, self.models_dir):
            if folder.is_dir():
                for item in folder.rglob("*"):
                    if item.is_file():
                        try:
                            total += item.stat().st_size
                        except OSError:
                            pass
        return total

    # ---------------- параметры под железо и температуру ----------------

    def plan_params(self, plan=None) -> dict:
        cores = os.cpu_count() or 2
        threads = max(1, min(6, cores // 2))
        ctx = 4096
        level = getattr(plan, "level", "nominal")
        if level in ("warm",):
            threads = max(1, threads - 1)
            ctx = 3072
        elif level in ("hot", "critical"):
            threads = 1
            ctx = 2048
        self.threads, self.ctx = threads, ctx
        return {"threads": threads, "ctx": ctx}

    def build_command(self, exe: Path, model: Path, params: dict) -> list[str]:
        return [
            str(exe),
            "--model", str(model),
            "--host", self.host,
            "--port", str(self.port),
            "--ctx-size", str(params["ctx"]),
            "--threads", str(params["threads"]),
            "--threads-batch", str(params["threads"]),
            "--parallel", "1",
            "--no-webui",
            "--log-file", str(self.log_path),
        ]

    # ---------------- запуск / остановка ----------------

    def _real_spawn(self, command: list[str]) -> subprocess.Popen:
        flags = 0
        if sys.platform == "win32":
            flags = CREATE_NO_WINDOW | BELOW_NORMAL_PRIORITY_CLASS
        self.runtime_dir.mkdir(parents=True, exist_ok=True)
        return subprocess.Popen(
            command,
            cwd=str(Path(command[0]).parent),
            stdout=subprocess.DEVNULL,
            stderr=subprocess.DEVNULL,
            creationflags=flags,
        )

    def _real_health(self, timeout: float = 1.5) -> bool:
        try:
            with urllib.request.urlopen(f"http://{self.host}:{self.port}/health", timeout=timeout) as resp:
                resp.read(4096)
                return resp.status == 200
        except Exception:
            return False

    @property
    def running(self) -> bool:
        if self._proc is not None and self._proc.poll() is None:
            return True
        if self.owned:
            return False
        return bool(self._health_get(0.6))

    def start(self, plan=None) -> dict:
        if not self.available:
            self.last_error = "мозги не установлены: " + ", ".join(self.missing())
            return {"ok": False, "detail": self.last_error}
        if self._proc is not None and self._proc.poll() is None:
            return {"ok": True, "detail": "модель уже работает"}
        if not self.owned and self._health_get(0.6):
            return {"ok": True, "detail": "модель уже отвечает на порту"}

        params = self.plan_params(plan)
        command = self.build_command(self.server_exe, self.model_path, params)
        try:
            self._proc = self._spawn(command)
        except Exception as exc:
            self.last_error = f"не удалось запустить llama-server: {exc}"
            return {"ok": False, "detail": self.last_error}
        self.owned = True
        self.last_started_at = self._clock()
        ready = self.wait_ready()
        if not ready:
            self.last_error = "модель не ответила за отведённое время" + self._log_tail()
            self.stop()
            return {"ok": False, "detail": self.last_error}
        self.last_error = ""
        return {"ok": True, "detail": f"модель загружена: {self.model_name}", "threads": params["threads"], "ctx": params["ctx"]}

    def wait_ready(self, timeout: float = HEALTH_TIMEOUT_S, max_ticks: int = 400) -> bool:
        deadline = self._clock() + timeout
        ticks = 0
        while self._clock() < deadline and ticks < max_ticks:
            ticks += 1
            if self._proc is not None and self._proc.poll() is not None:
                return False
            if self._health_get(2.0):
                return True
            self._sleep(1.0)
        return False

    def stop(self) -> dict:
        if self._proc is None or self._proc.poll() is not None:
            self._proc = None
            self.owned = False
            return {"ok": True, "detail": "модель не запущена"}
        try:
            self._proc.terminate()
            try:
                self._proc.wait(timeout=8)
            except subprocess.TimeoutExpired:
                self._proc.kill()
        except Exception as exc:
            self.last_error = f"не удалось остановить модель: {exc}"
            return {"ok": False, "detail": self.last_error}
        self._proc = None
        self.owned = False
        return {"ok": True, "detail": "модель остановлена, нагрев снижен"}

    def ensure(self, plan) -> dict:
        """Гарантирует работающую модель, но только в разумном тепловом режиме."""
        if getattr(plan, "level", "") == "critical":
            self.stop()
            return {"ok": False, "detail": "перегрев: модель остановлена до остывания"}
        if self.running:
            return {"ok": True, "detail": "модель работает"}
        return self.start(plan)

    def _log_tail(self, lines: int = 6) -> str:
        try:
            if self.log_path.is_file():
                tail = self.log_path.read_text(encoding="utf-8", errors="replace").splitlines()[-lines:]
                return " | " + " / ".join(tail)[:500]
        except OSError:
            pass
        return ""

    def status(self) -> dict:
        exe, model = self.server_exe, self.model_path
        return {
            "installed": self.available,
            "missing": self.missing(),
            "server_exe": str(exe) if exe else "",
            "model": model.name if model else "",
            "model_bytes": model.stat().st_size if model else 0,
            "install_bytes": self.install_size_bytes(),
            "running": self.running,
            "owned": self.owned,
            "port": self.port,
            "chat_url": self.chat_url,
            "threads": self.threads,
            "ctx": self.ctx,
            "last_error": self.last_error,
            "log": str(self.log_path),
        }


def brain_config_defaults(brain: LocalBrain) -> dict:
    """Параметры модели, которые агент подставляет, если пользователь не задал свои."""
    return {
        "llm_url": brain.chat_url,
        "llm_model": brain.model_name,
        "llm_local": True,
    }
