"""Автообновление YouTube Studio с GitHub — полностью автоматическое, без участия пользователя.

Схема: релизы с тегом `yt-studio-v<версия>`, внутри ассет `YouTube-Studio-<версия>.zip`.
Кто обновляется:
  • сама студия — фоновый поток (проверка при старте и раз в 6 часов);
  • окно установки (gui) — шаг «Обновление с GitHub» перед запуском студии;
  • панель — карточка «Обновление» (кнопка «Обновить сейчас»);
  • консоль — `python -m youtube_studio update [--check]`.

Порядок: спросить api.github.com о свежем релизе → скачать zip (с проверкой sha256, если
GitHub её отдал) → распаковать поверх папки студии (не трогая data/, .venv/, секреты) →
перезапустить студию новым процессом из уже обновлённого кода.

Модуль на стандартной библиотеке (urllib/json/zipfile/hashlib) — работает даже в системном
Python до установки пакетов.
"""
from __future__ import annotations

import hashlib
import json
import os
import re
import shutil
import signal
import subprocess
import sys
import threading
import time
import urllib.request
import zipfile
from pathlib import Path
from typing import Any

from . import __version__

PROJECT_ROOT = Path(__file__).resolve().parent.parent
DEFAULT_DATA_DIR = PROJECT_ROOT / "data"

REPO = "m98978672-boop/games"  # переопределяется переменной STUDIO_UPDATE_REPO
TAG_PREFIX = "yt-studio-v"
ASSET_PREFIX = "youtube-studio-"
API = "https://api.github.com"
UA = "youtube-studio-updater"
CHECK_INTERVAL_S = 6 * 3600
FIRST_CHECK_DELAY_S = 45
SKIP_TOP = {"data", ".venv", "tests", "__pycache__"}
SKIP_NAMES = {"client_secret.json", ".env"}
TOP_DIR = "YouTube-Studio"


# ------------------------------------------------------------------ версии
def version_tuple(value: str) -> tuple[int, ...]:
    """'1.0.10' → (1, 0, 10); 'v1.2' → (1, 2)."""
    out: list[int] = []
    for chunk in str(value or "").strip().lstrip("vV").split("."):
        num = ""
        for ch in chunk:
            if ch.isdigit():
                num += ch
            else:
                break
        out.append(int(num) if num else 0)
    return tuple(out) or (0,)


def is_newer(latest: str, current: str) -> bool:
    return version_tuple(latest) > version_tuple(current)


def repo() -> str:
    return (os.getenv("STUDIO_UPDATE_REPO") or REPO).strip() or REPO


# ------------------------------------------------------------------ GitHub API
def _get_json(url: str, timeout: float = 15.0) -> Any:
    req = urllib.request.Request(url, headers={"User-Agent": UA, "Accept": "application/vnd.github+json"})
    with urllib.request.urlopen(req, timeout=timeout) as resp:  # noqa: S310 — только https://api.github.com
        return json.loads(resp.read().decode("utf-8", "ignore"))


def latest_release(timeout: float = 15.0) -> dict[str, Any] | None:
    """Самый свежий релиз с тегом yt-studio-v* и zip-ассетом YouTube-Studio-*.zip."""
    try:
        items = _get_json(f"{API}/repos/{repo()}/releases?per_page=10", timeout=timeout)
    except Exception:  # noqa: BLE001 — нет сети/лимит API: просто «не проверили»
        return None
    best: dict[str, Any] | None = None
    for rel in items or []:
        if not isinstance(rel, dict):
            continue
        tag = str(rel.get("tag_name") or "")
        if not tag.startswith(TAG_PREFIX):
            continue
        ver = tag[len(TAG_PREFIX):]
        asset = None
        for a in rel.get("assets") or []:
            name = str((a or {}).get("name") or "").lower()
            if name.startswith(ASSET_PREFIX) and name.endswith(".zip"):
                asset = a
                break
        if not asset:
            continue
        if best is None or version_tuple(ver) > version_tuple(best["version"]):
            best = {
                "version": ver,
                "tag": tag,
                "name": asset.get("name"),
                "url": asset.get("browser_download_url"),
                "size": int(asset.get("size") or 0),
                "digest": str(asset.get("digest") or ""),
                "published_at": rel.get("published_at"),
                "html_url": rel.get("html_url"),
            }
    return best


def check(current: str | None = None, timeout: float = 15.0) -> dict[str, Any]:
    """Свежий релиз есть? Возвращает {'ok', 'current', 'latest', 'available', 'release', 'url', 'size'}."""
    cur = str(current or __version__)
    rel = latest_release(timeout=timeout)
    if not rel or not rel.get("url"):
        return {"ok": False, "current": cur, "latest": None, "available": False,
                "error": "GitHub недоступен или нет релиза с архивом"}
    avail = is_newer(rel["version"], cur)
    return {"ok": True, "current": cur, "latest": rel["version"], "available": avail, "release": rel,
            "url": rel["url"] if avail else "", "size": int(rel.get("size") or 0) if avail else 0}


# ------------------------------------------------------------------ скачивание
def sha256_file(path: str | os.PathLike) -> str:
    h = hashlib.sha256()
    with open(path, "rb") as fh:
        for chunk in iter(lambda: fh.read(1024 * 256), b""):
            h.update(chunk)
    return h.hexdigest()


def download(url: str, dest: str | os.PathLike, *, timeout: float = 900.0, on_progress: Any = None,
             digest: str = "") -> Path:
    """Скачивает файл (с прогрессом и проверкой sha256, если digest вида 'sha256:…')."""
    dest = Path(dest)
    dest.parent.mkdir(parents=True, exist_ok=True)
    tmp = dest.with_suffix(dest.suffix + ".part")
    req = urllib.request.Request(url, headers={"User-Agent": UA})
    with urllib.request.urlopen(req, timeout=timeout) as resp:  # noqa: S310 — ссылка из API GitHub
        try:
            total = int(resp.headers.get("Content-Length") or 0) or None
        except Exception:  # noqa: BLE001
            total = None
        done = 0
        with open(tmp, "wb") as fh:
            while True:
                chunk = resp.read(1024 * 256)
                if not chunk:
                    break
                fh.write(chunk)
                done += len(chunk)
                if on_progress:
                    try:
                        on_progress(done, total)
                    except Exception:  # noqa: BLE001
                        pass
    if digest.lower().startswith("sha256:"):
        got = "sha256:" + sha256_file(tmp)
        if got.lower() != digest.lower():
            tmp.unlink(missing_ok=True)
            raise RuntimeError(f"контрольная сумма не совпала: {got} ≠ {digest}")
    tmp.replace(dest)
    return dest


# ------------------------------------------------------------------ установка
def _zip_version(zf: zipfile.ZipFile) -> str:
    for name in zf.namelist():
        if name.replace("\\", "/").endswith("youtube_studio/__init__.py"):
            try:
                text = zf.read(name).decode("utf-8", "ignore")
            except Exception:  # noqa: BLE001
                return ""
            m = re.search(r'__version__\s*=\s*["\']([^"\']+)["\']', text)
            return m.group(1) if m else ""
    return ""


def _drop_pycache(app_dir: str | os.PathLike) -> int:
    """Удаляет __pycache__ внутри папки студии (только верхние уровни пакета). Возвращает число папок."""
    root = Path(app_dir)
    removed = 0
    for pkg_dir in [root, root / "youtube_studio"]:
        if not pkg_dir.is_dir():
            continue
        for cache in pkg_dir.glob("__pycache__"):
            if cache.is_dir():
                shutil.rmtree(cache, ignore_errors=True)
                removed += 1
    return removed


def apply_zip(zip_path: str | os.PathLike, app_dir: str | os.PathLike | None = None,
              data_dir: str | os.PathLike | None = None) -> dict[str, Any]:
    """Распаковывает архив поверх папки студии (data/, .venv/, тесты и секреты не трогаем)."""
    app_dir = Path(app_dir or PROJECT_ROOT)
    data_dir = Path(data_dir or (app_dir / "data"))
    written: list[str] = []
    with zipfile.ZipFile(zip_path) as zf:
        version = _zip_version(zf)
        for info in zf.infolist():
            if info.is_dir():
                continue
            parts = [p for p in info.filename.replace("\\", "/").split("/") if p and p != "."]
            if not parts:
                continue
            if parts[0] == TOP_DIR:  # внутри архива всё лежит в папке YouTube-Studio/
                parts = parts[1:]
            if not parts or parts[0] in SKIP_TOP:
                continue
            # защита от «zip slip»: пути вида «../../что-то» и абсолютные пути не распаковываем
            if ".." in parts or info.filename.startswith(("/", "\\")) or ":" in parts[0]:
                continue
            if parts[-1] in SKIP_NAMES or parts[-1].endswith(".pyc") or "__pycache__" in parts:
                continue
            dest = app_dir.joinpath(*parts)
            dest.parent.mkdir(parents=True, exist_ok=True)
            dest.write_bytes(zf.read(info))
            written.append("/".join(parts))
    # Старый __pycache__ рядом с новыми исходниками опасен: .pyc запоминает время изменения
    # исходника с точностью до секунды, и если файл перезаписан в ту же секунду, Python возьмёт
    # устаревший байткод (проверено: студия после обновления снова отдавала старую версию).
    _drop_pycache(app_dir)
    applied = {"version": version, "at": time.strftime("%Y-%m-%d %H:%M:%S"), "files": len(written),
               "zip": str(zip_path)}
    try:
        (data_dir / "update").mkdir(parents=True, exist_ok=True)
        (data_dir / "update" / "applied.json").write_text(json.dumps(applied, ensure_ascii=False, indent=2),
                                                          encoding="utf-8")
    except OSError:
        pass
    return {"ok": True, "version": version, "files": len(written), "applied": applied}


# ------------------------------------------------------------------ статус
def _update_dir(data_dir: str | os.PathLike) -> Path:
    return Path(data_dir) / "update"


def load_status(data_dir: str | os.PathLike) -> dict[str, Any]:
    p = _update_dir(data_dir) / "status.json"
    if p.is_file():
        try:
            data = json.loads(p.read_text(encoding="utf-8"))
            if isinstance(data, dict):
                return data
        except Exception:  # noqa: BLE001
            pass
    return {}


def save_status(data_dir: str | os.PathLike, status: dict[str, Any]) -> None:
    try:
        d = _update_dir(data_dir)
        d.mkdir(parents=True, exist_ok=True)
        (d / "status.json").write_text(json.dumps(status, ensure_ascii=False, indent=2), encoding="utf-8")
    except OSError:
        pass


def _log(bus: Any, text: str) -> None:
    if bus is not None:
        try:
            bus.info("update", text)
            return
        except Exception:  # noqa: BLE001
            pass
    print(f"  [обновление] {text}", flush=True)


# ------------------------------------------------------------------ перезапуск студии
def _studio_python(app_dir: str | os.PathLike | None = None) -> Path:
    app_dir = Path(app_dir or PROJECT_ROOT)
    py = app_dir / ".venv" / ("Scripts/python.exe" if os.name == "nt" else "bin/python")
    return py if py.is_file() else Path(sys.executable)


def _run_args(data_dir: str | os.PathLike) -> dict[str, Any]:
    try:
        data = json.loads((Path(data_dir) / "run_args.json").read_text(encoding="utf-8"))
        return data if isinstance(data, dict) else {}
    except Exception:  # noqa: BLE001
        return {}


def stop_studio(data_dir: str | os.PathLike, timeout: float = 25.0) -> bool:
    """Останавливает запущенную студию (файл stop.request + сигнал процессу из studio.pid)."""
    data_dir = Path(data_dir)
    pid_file = data_dir / "studio.pid"
    pid = 0
    try:
        pid = int(pid_file.read_text(encoding="utf-8").strip())
    except Exception:  # noqa: BLE001
        pid = 0
    try:
        (data_dir / "stop.request").write_text("stop", encoding="utf-8")
    except OSError:
        pass
    if pid:
        try:
            os.kill(pid, getattr(signal, "SIGTERM", signal.SIGTERM))
        except OSError:
            pass
    t0 = time.time()
    while time.time() - t0 < timeout:
        if not pid_file.exists():
            return True
        time.sleep(0.3)
    return not pid_file.exists()


def restart_studio(data_dir: str | os.PathLike, app_dir: str | os.PathLike | None = None) -> bool:
    """Просит отдельный фоновый процесс остановить студию и запустить её заново (уже из нового кода)."""
    data_dir = Path(data_dir).resolve()
    app_dir = Path(app_dir or PROJECT_ROOT)
    py = _studio_python(app_dir)
    cmd = [str(py), "-m", "youtube_studio", "update", "--restart", "--data-dir", str(data_dir)]
    args = _run_args(data_dir)
    if args.get("port"):
        cmd += ["--port", str(int(args["port"]))]
    if args.get("demo"):
        cmd.append("--demo")
    log_path = _update_dir(data_dir) / "restart.log"
    log_path.parent.mkdir(parents=True, exist_ok=True)
    env = dict(os.environ)
    env["PYTHONUTF8"] = "1"
    env["STUDIO_NO_REEXEC"] = "1"
    kwargs: dict[str, Any] = dict(cwd=str(app_dir), stdout=open(log_path, "a", encoding="utf-8"),  # noqa: SIM115
                                  stderr=subprocess.STDOUT, stdin=subprocess.DEVNULL, env=env)
    if os.name == "nt":
        kwargs["creationflags"] = 0x08000000 | 0x00000200  # CREATE_NO_WINDOW | CREATE_NEW_PROCESS_GROUP
        kwargs["close_fds"] = True
    else:
        kwargs["start_new_session"] = True
    subprocess.Popen(cmd, **kwargs)
    return True


def do_restart(data_dir: str | os.PathLike, app_dir: str | os.PathLike | None = None,
               port: int | None = None, demo: bool = False) -> int:
    """Фоновая часть перезапуска: остановить студию, подождать, запустить заново."""
    from . import gui  # только stdlib — можно и без установленных пакетов

    data_dir = Path(data_dir).resolve()
    app_dir = Path(app_dir or PROJECT_ROOT)
    args = _run_args(data_dir)
    port = int(port or args.get("port") or 8780)
    demo = bool(demo or args.get("demo"))
    stop_studio(data_dir)
    time.sleep(1.0)
    gui.launch_studio(app_dir, data_dir, port=port, demo=demo)
    return 0


# ------------------------------------------------------------------ один цикл обновления
def run_once(app_dir: str | os.PathLike | None = None, data_dir: str | os.PathLike | None = None, *,
             bus: Any = None, apply: bool = True, restart: bool = True, force: bool = False,
             timeout: float = 15.0, on_progress: Any = None) -> dict[str, Any]:
    """Проверить → скачать → установить → перезапустить. Возвращает статус (он же в data/update/status.json)."""
    app_dir = Path(app_dir or PROJECT_ROOT)
    data_dir = Path(data_dir or DEFAULT_DATA_DIR).resolve()
    st = load_status(data_dir)
    chk = check(current=__version__, timeout=timeout)
    st["current"] = __version__
    st["checked_at"] = time.strftime("%Y-%m-%d %H:%M:%S")
    st["latest"] = chk.get("latest")
    st["available"] = bool(chk.get("available"))
    st["ok"] = bool(chk.get("ok"))
    if not chk.get("ok"):
        st["last_error"] = str(chk.get("error") or "нет связи с GitHub")
        save_status(data_dir, st)
        return st
    st["last_error"] = ""
    if not st["available"] and not force:
        save_status(data_dir, st)
        return st
    if not apply:
        save_status(data_dir, st)
        return st

    rel = chk.get("release") or {}
    url = str(rel.get("url") or "")
    if not url:
        st["last_error"] = "в релизе нет zip-ассета"
        save_status(data_dir, st)
        return st
    zip_path = _update_dir(data_dir) / (rel.get("name") or f"{TOP_DIR}-{st['latest']}.zip")
    _log(bus, f"есть версия {st['latest']} (у нас {__version__}) — скачиваю…")
    try:
        download(url, zip_path, on_progress=on_progress, digest=str(rel.get("digest") or ""))
    except Exception as exc:  # noqa: BLE001
        st["last_error"] = f"не скачалось: {exc.__class__.__name__}: {exc}"
        _log(bus, f"обновление: {st['last_error']}")
        save_status(data_dir, st)
        return st
    try:
        res = apply_zip(zip_path, app_dir, data_dir)
    except Exception as exc:  # noqa: BLE001
        st["last_error"] = f"не установилось: {exc.__class__.__name__}: {exc}"
        _log(bus, f"обновление: {st['last_error']}")
        save_status(data_dir, st)
        return st
    st["applied"] = res.get("version") or st["latest"]
    st["applied_at"] = time.strftime("%Y-%m-%d %H:%M:%S")
    st["available"] = False
    st["restarted"] = False
    _log(bus, f"обновление: установлено {st['applied']} ({res.get('files')} файлов)")
    if restart:
        try:
            restart_studio(data_dir, app_dir)
            st["restarted"] = True
            _log(bus, "обновление: перезапускаю студию…")
        except Exception as exc:  # noqa: BLE001
            st["last_error"] = f"не перезапустилось: {exc.__class__.__name__}: {exc}"
    save_status(data_dir, st)
    return st


# ------------------------------------------------------------------ фоновый поток студии
def _enabled() -> bool:
    return str(os.getenv("STUDIO_UPDATE", "1")).strip().lower() not in ("0", "false", "no", "off")


def start_background(data_dir: str | os.PathLike | None = None, app_dir: str | os.PathLike | None = None, *,
                     bus: Any = None, interval_s: float | None = None,
                     first_delay_s: float | None = None) -> threading.Thread | None:
    """Фоновый поток: проверка при старте (через ~45 с) и далее раз в 6 часов. Ничего не спрашивает."""
    if not _enabled():
        return None
    data_dir = str(Path(data_dir or DEFAULT_DATA_DIR).resolve())
    app_dir = str(Path(app_dir or PROJECT_ROOT).resolve())
    interval = float(interval_s if interval_s is not None else
                     (os.getenv("STUDIO_UPDATE_INTERVAL") or CHECK_INTERVAL_S))
    first = float(first_delay_s if first_delay_s is not None else
                  (os.getenv("STUDIO_UPDATE_FIRST_DELAY") or FIRST_CHECK_DELAY_S))

    def _loop() -> None:
        time.sleep(max(0.0, first))
        while True:
            try:
                st = run_once(app_dir, data_dir, bus=bus, apply=True, restart=True)
                if st.get("restarted"):
                    return  # процесс сейчас остановится и поднимется заново
            except Exception as exc:  # noqa: BLE001
                _log(bus, f"обновление: ошибка проверки ({exc.__class__.__name__}: {exc})")
            time.sleep(max(60.0, interval))

    t = threading.Thread(target=_loop, name="updater", daemon=True)
    t.start()
    return t


if __name__ == "__main__":  # python -m youtube_studio.updater [--check]
    import argparse

    ap = argparse.ArgumentParser(description="автообновление YouTube Studio с GitHub")
    ap.add_argument("--check", action="store_true", help="только проверить, есть ли новая версия")
    ap.add_argument("--data-dir", default=str(DEFAULT_DATA_DIR))
    ap.add_argument("--force", action="store_true", help="переустановить текущий релиз")
    a = ap.parse_args(argv=None)
    res = run_once(PROJECT_ROOT, a.data_dir, apply=not a.check, restart=not a.check, force=a.force)
    print(json.dumps({k: res.get(k) for k in ("current", "latest", "available", "applied", "restarted",
                                              "ok", "last_error")}, ensure_ascii=False, indent=2))