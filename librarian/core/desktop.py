"""Windows-слой: ярлык, приоритет процесса, автозапуск (по желанию), трей.

Всё опционально: если модуль недоступен или ОС не Windows, функции возвращают
понятную ошибку, а ядро продолжает работать.
"""

from __future__ import annotations

import os
import subprocess
import sys
from pathlib import Path

APP_NAME = "Библиотекарь"
SHORTCUT_NAME = "Библиотекарь.lnk"


# --------------------------------------------------------------------------- #
# Ярлык на рабочем столе
# --------------------------------------------------------------------------- #

def desktop_dir() -> Path:
    if sys.platform == "win32":
        # OneDrive-перенаправленный рабочий стол тоже учитываем
        try:
            import winreg  # type: ignore

            key = winreg.OpenKey(
                winreg.HKEY_CURRENT_USER,
                r"Software\Microsoft\Windows\CurrentVersion\Explorer\User Shell Folders",
            )
            value, _ = winreg.QueryValueEx(key, "Desktop")
            return Path(os.path.expandvars(value))
        except Exception:
            return Path.home() / "Desktop"
    return Path.home() / "Desktop"


def shortcut_path() -> Path:
    return desktop_dir() / SHORTCUT_NAME


def _powershell(script: str, timeout: float = 25.0) -> subprocess.CompletedProcess:
    flags = 0x08000000 if sys.platform == "win32" else 0
    return subprocess.run(
        ["powershell", "-NoProfile", "-NonInteractive", "-ExecutionPolicy", "Bypass", "-Command", script],
        capture_output=True,
        text=True,
        timeout=timeout,
        creationflags=flags,
    )


def create_shortcut(target_exe: str | None = None, args: str = "", workdir: str | None = None,
                    icon: str | None = None) -> dict:
    """Создаёт «Библиотекарь.lnk» на рабочем столе. Возвращает {ok, detail, path}."""
    if sys.platform != "win32":
        return {"ok": False, "detail": "ярлыки Windows создаются только на Windows", "path": ""}

    target = target_exe or (sys.executable if getattr(sys, "frozen", False) else str(Path.home() / "AppData/Local/Programs/Librarian/Librarian.exe"))
    work = workdir or str(Path(target).parent)
    lnk = shortcut_path()
    icon_line = f"$s.IconLocation = '{icon}';" if icon else ""
    script = (
        "$ws = New-Object -ComObject WScript.Shell; "
        f"$s = $ws.CreateShortcut('{lnk}'); "
        f"$s.TargetPath = '{target}'; "
        f"$s.Arguments = '{args}'; "
        f"$s.WorkingDirectory = '{work}'; "
        f"$s.Description = '{APP_NAME} — личный ИИ-агент'; "
        f"{icon_line} "
        "$s.Save(); "
        f"if (Test-Path '{lnk}') {{ 'ok' }} else {{ 'fail' }}"
    )
    try:
        proc = _powershell(script)
        if "ok" in (proc.stdout or ""):
            return {"ok": True, "detail": "ярлык создан", "path": str(lnk)}
        return {"ok": False, "detail": (proc.stderr or proc.stdout or "PowerShell не ответил").strip()[:300], "path": str(lnk)}
    except Exception as exc:
        return {"ok": False, "detail": f"не удалось создать ярлык: {exc}", "path": str(lnk)}


# --------------------------------------------------------------------------- #
# Приоритет и «не мешать»
# --------------------------------------------------------------------------- #

def set_process_priority(level: str = "below_normal") -> dict:
    """BELOW_NORMAL_PRIORITY_CLASS / IDLE_PRIORITY_CLASS без psutil."""
    table = {"idle": 0x00000040, "below_normal": 0x00004000, "normal": 0x00000020,
             "above_normal": 0x00008000, "high": 0x00000080}
    if sys.platform != "win32":
        try:
            os.nice(10 if level != "normal" else 0)
            return {"ok": True, "detail": f"nice применён ({level})"}
        except OSError as exc:
            return {"ok": False, "detail": str(exc)}
    try:
        import ctypes

        kernel32 = ctypes.windll.kernel32  # type: ignore[attr-defined]
        handle = kernel32.GetCurrentProcess()
        ok = kernel32.SetPriorityClass(handle, table.get(level, 0x00004000))
        return {"ok": bool(ok), "detail": f"приоритет: {level}"}
    except Exception as exc:
        return {"ok": False, "detail": f"приоритет не изменён: {exc}"}


# --------------------------------------------------------------------------- #
# Автозапуск (по умолчанию ВЫКЛЮЧЕН: агент не должен закрепляться в системе)
# --------------------------------------------------------------------------- #

def set_autostart(enabled: bool, command: str | None = None) -> dict:
    if sys.platform != "win32":
        return {"ok": False, "detail": "автозапуск настраивается только на Windows"}
    run_key = r"Software\Microsoft\Windows\CurrentVersion\Run"
    cmd = command or f'"{sys.executable}"'
    try:
        import winreg  # type: ignore

        key = winreg.OpenKey(winreg.HKEY_CURRENT_USER, run_key, 0, winreg.KEY_SET_VALUE)
        if enabled:
            winreg.SetValueEx(key, APP_NAME, 0, winreg.REG_SZ, cmd)
            detail = "автозапуск включён"
        else:
            try:
                winreg.DeleteValue(key, APP_NAME)
            except FileNotFoundError:
                pass
            detail = "автозапуск выключен"
        winreg.CloseKey(key)
        return {"ok": True, "detail": detail}
    except Exception as exc:
        return {"ok": False, "detail": str(exc)}


# --------------------------------------------------------------------------- #
# Браузер / WebView2
# --------------------------------------------------------------------------- #

def open_in_default_browser(url: str) -> None:
    import webbrowser

    webbrowser.open(url)


def open_chat_window(url: str, title: str = APP_NAME) -> dict:
    """Окно чата: pywebview → Edge WebView2; иначе системный браузер."""
    try:
        import webview  # type: ignore

        window = webview.create_window(title, url, width=1040, height=720, min_size=(720, 520))
        webview.start()  # блокирует до закрытия окна
        return {"ok": True, "detail": "окно WebView2 закрыто", "window": bool(window)}
    except ModuleNotFoundError:
        open_in_default_browser(url)
        return {"ok": True, "detail": "pywebview не установлен — открыл системный браузер", "window": False}
    except Exception as exc:
        open_in_default_browser(url)
        return {"ok": False, "detail": f"WebView2 недоступен ({exc}) — открыл браузер", "window": False}


# --------------------------------------------------------------------------- #
# Трей
# --------------------------------------------------------------------------- #

def start_tray(open_url: str, on_quit) -> object | None:
    """Иконка в трее, если установлен pystray+Pillow (необязательно)."""
    try:
        import pystray  # type: ignore
        from PIL import Image, ImageDraw  # type: ignore
    except Exception:
        return None

    image = Image.new("RGB", (64, 64), (22, 26, 33))
    draw = ImageDraw.Draw(image)
    draw.rounded_rectangle((8, 14, 56, 50), radius=6, fill=(96, 165, 250))
    draw.rectangle((16, 22, 48, 24), fill=(15, 18, 24))
    draw.rectangle((16, 30, 48, 32), fill=(15, 18, 24))
    draw.rectangle((16, 38, 36, 40), fill=(15, 18, 24))

    def _open(icon, item):
        open_in_default_browser(open_url)

    def _quit(icon, item):
        icon.stop()
        on_quit()

    menu = pystray.Menu(
        pystray.MenuItem("Открыть чат", _open, default=True),
        pystray.MenuItem("Выход", _quit),
    )
    icon = pystray.Icon("librarian", image, APP_NAME, menu)
    try:
        import threading

        threading.Thread(target=icon.run, daemon=True).start()
    except Exception:
        return None
    return icon


def single_instance_lock(data_dir: Path):
    """Не даём запустить второй экземпляр и греться вдвойне."""
    lock_path = Path(data_dir) / "app.lock"
    try:
        import msvcrt  # type: ignore

        handle = open(lock_path, "a+")
        msvcrt.locking(handle.fileno(), msvcrt.LK_NBLCK, 1)
        return handle
    except Exception:
        try:
            import fcntl  # type: ignore

            handle = open(lock_path, "a+")
            fcntl.flock(handle, fcntl.LOCK_EX | fcntl.LOCK_NB)
            return handle
        except Exception:
            return None
