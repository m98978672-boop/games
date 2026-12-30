"""Утилиты: файлы, сеть, ffmpeg, шрифты. Только стандартная библиотека."""
from __future__ import annotations

import json
import os
import re
import shutil
import socket
import subprocess
import sys
import time
import urllib.request
from datetime import datetime, timezone
from pathlib import Path
from typing import Any


# ---------------------------------------------------------------- время / формат

def now_utc() -> datetime:
    return datetime.now(timezone.utc)


def now_iso() -> str:
    return now_utc().strftime("%Y-%m-%dT%H:%M:%SZ")


def unix_ts() -> float:
    return time.time()


def human_duration(seconds: float) -> str:
    """1234 -> '20 мин 34 с', 4321 -> '1 ч 12 мин'."""
    seconds = int(max(0, round(seconds)))
    h, rem = divmod(seconds, 3600)
    m, s = divmod(rem, 60)
    if h:
        return f"{h} ч {m:02d} мин"
    if m:
        return f"{m} мин {s:02d} с"
    return f"{s} с"


def human_bytes(n: int) -> str:
    n = float(n)
    for unit in ("Б", "КБ", "МБ", "ГБ", "ТБ"):
        if abs(n) < 1024 or unit == "ТБ":
            return f"{n:.0f} {unit}" if unit in ("Б", "КБ") else f"{n:.1f} {unit}"
        n /= 1024
    return f"{n:.1f} ТБ"


# ---------------------------------------------------------------- файлы

def ensure_dir(path: str | os.PathLike) -> Path:
    p = Path(path)
    p.mkdir(parents=True, exist_ok=True)
    return p


def atomic_write_text(path: str | os.PathLike, text: str, mode: int | None = 0o600) -> None:
    path = Path(path)
    ensure_dir(path.parent)
    tmp = path.with_name(path.name + f".tmp.{os.getpid()}")
    tmp.write_text(text, encoding="utf-8")
    os.replace(tmp, path)
    if mode is not None:
        try:
            os.chmod(path, mode)
        except OSError:
            pass


def atomic_write_json(path: str | os.PathLike, obj: Any, mode: int | None = 0o600) -> None:
    atomic_write_text(path, json.dumps(obj, ensure_ascii=False, indent=2), mode=mode)


def read_json(path: str | os.PathLike, default: Any = None) -> Any:
    try:
        return json.loads(Path(path).read_text(encoding="utf-8"))
    except (OSError, json.JSONDecodeError):
        return default


def safe_filename(name: str, max_len: int = 80) -> str:
    cleaned = re.sub(r"[^\w\s.-]+", "", name, flags=re.UNICODE).strip()
    cleaned = re.sub(r"\s+", "_", cleaned)
    cleaned = cleaned[:max_len].strip("._")
    return cleaned or "video"


def disk_free_gb(path: str | os.PathLike) -> float:
    try:
        return shutil.disk_usage(str(path)).free / (1024 ** 3)
    except OSError:
        return 0.0


def disk_used_gb(path: str | os.PathLike) -> float:
    try:
        usage = shutil.disk_usage(str(path))
        return usage.used / (1024 ** 3)
    except OSError:
        return 0.0


def lan_ip() -> str:
    """Локальный IP для QR-кода (не 127.0.0.1)."""
    candidates: list[str] = []
    for env in ("STUDIO_PANEL_URL",):
        value = os.getenv(env, "").strip()
        if value:
            return value
    s = socket.socket(socket.AF_INET, socket.SOCK_DGRAM)
    try:
        s.connect(("10.255.255.255", 1))
        candidates.append(s.getsockname()[0])
    except OSError:
        pass
    finally:
        s.close()
    try:
        candidates.append(socket.gethostbyname(socket.gethostname()))
    except OSError:
        pass
    for ip in candidates:
        if ip and not ip.startswith("127.") and not ip.startswith("169.254."):
            return ip
    return "127.0.0.1"


def load_env_file(path: str | os.PathLike, override: bool = False) -> None:
    """Мини-парсер .env без зависимостей (KEY=VALUE, комментарии #)."""
    path = Path(path)
    if not path.is_file():
        return
    try:
        for raw in path.read_text(encoding="utf-8").splitlines():
            line = raw.strip()
            if not line or line.startswith("#"):
                continue
            if line.startswith("export "):
                line = line[len("export "):].strip()
            if "=" not in line:
                continue
            key, value = line.split("=", 1)
            key = key.strip()
            value = value.strip().strip('"').strip("'")
            if not key:
                continue
            if override or key not in os.environ:
                os.environ[key] = value
    except OSError:
        pass


def free_ports(port: int) -> bool:
    with socket.socket(socket.AF_INET, socket.SOCK_STREAM) as s:
        s.setsockopt(socket.SOL_SOCKET, socket.SO_REUSEADDR, 1)
        try:
            s.bind(("0.0.0.0", port))
            return True
        except OSError:
            return False


# ---------------------------------------------------------------- ffmpeg

_DUR_RE = re.compile(r"Duration:\s*(\d+):(\d+):(\d+(?:\.\d+)?)")
_STREAM_RE = re.compile(r"Stream #\d+:\d+.*?: Video: (\w+).*?(\d{2,5})x(\d{2,5})")
_FPS_RE = re.compile(r"(\d+(?:\.\d+)?)\s*fps")


class FFmpeg:
    """Обёртка над ffmpeg: поиск бинарника, разбор длительности/потоков."""

    def __init__(self, data_dir: str | os.PathLike):
        self.data_dir = Path(data_dir)
        self.binary = self._resolve()

    def _resolve(self) -> str:
        env = os.getenv("STUDIO_FFMPEG", "").strip()
        if env and Path(env).is_file():
            return env
        found = shutil.which("ffmpeg")
        if found:
            return found
        try:
            import imageio_ffmpeg  # type: ignore

            return imageio_ffmpeg.get_ffmpeg_exe()
        except Exception:
            pass
        raise RuntimeError(
            "ffmpeg не найден. Установите ffmpeg (apt install ffmpeg / winget install ffmpeg / brew install ffmpeg) "
            "или выполните: pip install imageio-ffmpeg"
        )

    def base_args(self) -> list[str]:
        return [self.binary, "-hide_banner", "-loglevel", "error", "-nostdin", "-y"]

    def run(
        self,
        args: list[str],
        *,
        timeout: float | None = None,
        check: bool = False,
        capture: bool = True,
        cwd: str | os.PathLike | None = None,
    ) -> subprocess.CompletedProcess:
        cmd = self.base_args() + [str(a) for a in args]
        if capture:
            return subprocess.run(cmd, capture_output=True, text=True, timeout=timeout, cwd=cwd)
        return subprocess.run(cmd, timeout=timeout, cwd=cwd)

    def run_cancellable(
        self,
        args: list[str],
        cancel_event: Any,
        *,
        cwd: str | os.PathLike | None = None,
        timeout: float | None = None,
    ) -> subprocess.CompletedProcess:
        """Запуск с возможностью прервать процесс из другого потока (кнопка «Стоп»)."""
        import time as _time

        cmd = self.base_args() + [str(a) for a in args]
        proc = subprocess.Popen(
            cmd,
            stdout=subprocess.DEVNULL,
            stderr=subprocess.PIPE,
            stdin=subprocess.DEVNULL,
            cwd=cwd,
        )
        deadline = _time.time() + (timeout or 1800)
        try:
            while proc.poll() is None:
                if cancel_event is not None and cancel_event.is_set():
                    proc.terminate()
                    try:
                        proc.wait(timeout=5)
                    except subprocess.TimeoutExpired:
                        proc.kill()
                        proc.wait(timeout=5)
                    return subprocess.CompletedProcess(cmd, -9, "", "cancelled")
                if _time.time() > deadline:
                    proc.kill()
                    proc.wait(timeout=5)
                    return subprocess.CompletedProcess(cmd, -9, "", "timeout")
                _time.sleep(0.05)
            stderr = ""
            if proc.stderr is not None:
                try:
                    stderr = proc.stderr.read().decode("utf-8", errors="replace")
                except Exception:
                    stderr = ""
                finally:
                    try:
                        proc.stderr.close()
                    except Exception:
                        pass
            return subprocess.CompletedProcess(cmd, proc.returncode or 0, "", stderr)
        finally:
            if proc.poll() is None:
                proc.kill()
                try:
                    proc.wait(timeout=5)
                except Exception:
                    pass
            try:
                if proc.stderr is not None and not proc.stderr.closed:
                    proc.stderr.close()
            except Exception:
                pass

    def spawn(self, args: list[str], cwd: str | os.PathLike | None = None) -> subprocess.Popen:
        cmd = self.base_args() + [str(a) for a in args]
        return subprocess.Popen(
            cmd,
            stdout=subprocess.DEVNULL,
            stderr=subprocess.PIPE,
            stdin=subprocess.DEVNULL,
            cwd=cwd,
        )

    def probe(self, path: str | os.PathLike) -> dict[str, Any]:
        """Длительность и основные параметры потоков (по выводу ffmpeg -i)."""
        cmd = [self.binary, "-hide_banner", "-i", str(path)]
        proc = subprocess.run(cmd, capture_output=True, text=True, timeout=60)
        text = (proc.stderr or "") + (proc.stdout or "")
        info: dict[str, Any] = {"duration": 0.0, "width": 0, "height": 0, "fps": 0.0, "has_audio": False}
        m = _DUR_RE.search(text)
        if m:
            h, mi, s = int(m.group(1)), int(m.group(2)), float(m.group(3))
            info["duration"] = h * 3600 + mi * 60 + s
        vm = _STREAM_RE.search(text)
        if vm:
            info["width"] = int(vm.group(2))
            info["height"] = int(vm.group(3))
            tail = text[vm.end():vm.end() + 120]
            fm = _FPS_RE.search(tail)
            if fm:
                info["fps"] = float(fm.group(1))
        info["has_audio"] = bool(re.search(r"Stream #\d+:\d+.*?: Audio:", text))
        return info

    def duration(self, path: str | os.PathLike) -> float:
        return float(self.probe(path)["duration"])

    def decode_check(self, path: str | os.PathLike) -> bool:
        """Полная проверка файла декодированием (без вывода)."""
        try:
            proc = self.run(["-i", path, "-f", "null", "-"], timeout=600)
            return proc.returncode == 0
        except subprocess.TimeoutExpired:
            return False

    def extract_frame(self, video: str | os.PathLike, t: float, out: str | os.PathLike, width: int | None = None) -> bool:
        args = ["-ss", f"{max(0.0, t):.2f}", "-i", video, "-frames:v", "1"]
        if width:
            args += ["-vf", f"scale={width}:-2"]
        args += ["-q:v", "2", out]
        proc = self.run(args, timeout=120)
        return proc.returncode == 0 and Path(out).is_file()


# ---------------------------------------------------------------- шрифты

_FONT_CANDIDATES_BOLD = [
    "/usr/share/fonts/truetype/dejavu/DejaVuSans-Bold.ttf",
    "/usr/share/fonts/dejavu/DejaVuSans-Bold.ttf",
    "/usr/share/fonts/truetype/liberation/LiberationSans-Bold.ttf",
    "/Library/Fonts/Arial Bold.ttf",
    "/System/Library/Fonts/Supplemental/Arial Bold.ttf",
    "C:/Windows/Fonts/arialbd.ttf",
    "C:/Windows/Fonts/segoeuib.ttf",
    "C:/Windows/Fonts/arial.ttf",
]
_FONT_CANDIDATES_REGULAR = [
    "/usr/share/fonts/truetype/dejavu/DejaVuSans.ttf",
    "/usr/share/fonts/dejavu/DejaVuSans.ttf",
    "/usr/share/fonts/truetype/liberation/LiberationSans-Regular.ttf",
    "/Library/Fonts/Arial.ttf",
    "/System/Library/Fonts/Supplemental/Arial.ttf",
    "C:/Windows/Fonts/arial.ttf",
    "C:/Windows/Fonts/segoeui.ttf",
]

_DEJAVU_URLS = [
    # Релизы DejaVu на GitHub (бесплатно, лицензия Bitstream Vera / public domain)
    "https://github.com/dejavu-fonts/dejavu-fonts/releases/download/version_2_37/dejavu-fonts-ttf-2.37.tar.gz",
    "https://github.com/dejavu-fonts/dejavu-fonts/releases/download/version_2_37/ttf-dejavu-2.37.zip",
]


def resolve_font(bold: bool = False, data_dir: str | os.PathLike | None = None) -> str:
    """Возвращает путь к TTF-шрифту с кириллицей (DejaVu/Arial/…), при необходимости скачивает DejaVu."""
    env = os.getenv("STUDIO_FONT", "").strip()
    if env and Path(env).is_file():
        return env
    if data_dir is not None:
        local = Path(data_dir) / "fonts" / ("DejaVuSans-Bold.ttf" if bold else "DejaVuSans.ttf")
        if local.is_file():
            return str(local)
        reg = Path(data_dir) / "fonts" / "DejaVuSans.ttf"
        if reg.is_file():
            return str(reg)
    for cand in (_FONT_CANDIDATES_BOLD if bold else _FONT_CANDIDATES_REGULAR):
        if Path(cand).is_file():
            return cand
    # Ничего не нашли — пробуем скачать DejaVu (если есть интернет).
    if data_dir is not None:
        try:
            font = _download_dejavu(data_dir)
            if font:
                return font
        except Exception:
            pass
    # Последний шанс: любой ttf из системных папок.
    for root in ("/usr/share/fonts", "/Library/Fonts", "/System/Library/Fonts", "C:/Windows/Fonts"):
        try:
            for p in Path(root).rglob("*.ttf"):
                return str(p)
        except OSError:
            continue
    raise RuntimeError("Не найден шрифт с кириллицей. Установите шрифт DejaVu Sans или задайте STUDIO_FONT=/путь/к/шрифту.ttf")


def _download_dejavu(data_dir: str | os.PathLike) -> str | None:
    import io
    import tarfile
    import zipfile

    out_dir = ensure_dir(Path(data_dir) / "fonts")
    target = out_dir / "DejaVuSans-Bold.ttf"
    if target.is_file():
        return str(target)
    req = urllib.request.Request(_DEJAVU_URLS[0], headers={"User-Agent": "youtube-studio/1.0"})
    with urllib.request.urlopen(req, timeout=120) as resp:
        blob = resp.read()
    if not blob:
        return None
    if blob[:2] == b"\x1f\x8b":
        with tarfile.open(fileobj=io.BytesIO(blob), mode="r:gz") as tf:
            for member in tf.getmembers():
                if member.isfile() and member.name.endswith("DejaVuSans-Bold.ttf"):
                    data = tf.extractfile(member)
                    if data:
                        target.write_bytes(data.read())
                elif member.isfile() and member.name.endswith("DejaVuSans.ttf") and not (out_dir / "DejaVuSans.ttf").is_file():
                    data = tf.extractfile(member)
                    if data:
                        (out_dir / "DejaVuSans.ttf").write_bytes(data.read())
    elif blob[:2] == b"PK":
        with zipfile.ZipFile(io.BytesIO(blob)) as zf:
            for name in zf.namelist():
                if name.endswith("DejaVuSans-Bold.ttf"):
                    target.write_bytes(zf.read(name))
                    break
                if name.endswith("DejaVuSans.ttf") and not (out_dir / "DejaVuSans.ttf").is_file():
                    (out_dir / "DejaVuSans.ttf").write_bytes(zf.read(name))
    return str(target) if target.is_file() else None


# ---------------------------------------------------------------- процесс

def is_process_alive(pid: int) -> bool:
    if pid <= 0:
        return False
    try:
        os.kill(pid, 0)
        return True
    except OSError:
        return False
    except Exception:
        return False


def http_get_json(url: str, timeout: float = 10.0, headers: dict[str, str] | None = None) -> Any:
    req = urllib.request.Request(url, headers={"User-Agent": "youtube-studio/1.0", **(headers or {})})
    with urllib.request.urlopen(req, timeout=timeout) as resp:
        return json.loads(resp.read().decode("utf-8"))


def http_post_json(url: str, payload: dict[str, Any], timeout: float = 120.0, headers: dict[str, str] | None = None) -> Any:
    data = json.dumps(payload).encode("utf-8")
    req = urllib.request.Request(
        url,
        data=data,
        method="POST",
        headers={"Content-Type": "application/json", "User-Agent": "youtube-studio/1.0", **(headers or {})},
    )
    with urllib.request.urlopen(req, timeout=timeout) as resp:
        body = resp.read().decode("utf-8")
    return json.loads(body) if body else {}


def strip_control_chars(text: str) -> str:
    return "".join(ch for ch in text if ch == "\n" or ch == "\t" or ord(ch) >= 32)