"""Windows-слой: ярлык, приоритет процесса, автозапуск (по желанию), трей.

Всё опционально: если модуль недоступен или ОС не Windows, функции возвращают
понятную ошибку, а ядро продолжает работать.
"""

from __future__ import annotations

import json
import os
import subprocess
import sys
import time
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

def open_folder(path: Path) -> dict:
    """Открывает папку в проводнике/файловом менеджере."""
    target = Path(path)
    if not target.exists():
        return {"ok": False, "detail": f"папки нет: {target}"}
    try:
        if sys.platform == "win32":
            os.startfile(str(target))  # type: ignore[attr-defined]
        elif sys.platform == "darwin":
            subprocess.Popen(["open", str(target)])
        else:
            subprocess.Popen(["xdg-open", str(target)])
        return {"ok": True, "detail": f"открыл {target}"}
    except Exception as exc:
        return {"ok": False, "detail": f"не удалось открыть папку: {exc}"}


def open_in_default_browser(url: str) -> None:
    import webbrowser

    webbrowser.open(url)


EDGE_PATHS = (
    r"C:\Program Files (x86)\Microsoft\Edge\Application\msedge.exe",
    r"C:\Program Files\Microsoft\Edge\Application\msedge.exe",
)
CHROME_PATHS = (
    r"C:\Program Files\Google\Chrome\Application\chrome.exe",
    r"C:\Program Files (x86)\Google\Chrome\Application\chrome.exe",
)


def find_browser_app() -> tuple[Path, str] | None:
    """Ищет браузер, умеющий режим --app (окно без адресной строки, как приложение)."""
    for path in EDGE_PATHS:
        if Path(path).is_file():
            return Path(path), "edge"
    for path in CHROME_PATHS:
        if Path(path).is_file():
            return Path(path), "chrome"
    # Edge может стоять в нестандартном месте — спросим реестр
    if sys.platform == "win32":
        try:
            import winreg  # type: ignore

            for root in (winreg.HKEY_LOCAL_MACHINE, winreg.HKEY_CURRENT_USER):
                try:
                    key = winreg.OpenKey(
                        root, r"SOFTWARE\Microsoft\Windows\CurrentVersion\App Paths\msedge.exe")
                    value, _ = winreg.QueryValueEx(key, "")
                    if value and Path(value).is_file():
                        return Path(value), "edge"
                except OSError:
                    continue
        except Exception:
            pass
    return None


def app_window_command(url: str, profile_dir: Path | None = None,
                       size: tuple[int, int] = (1120, 780)) -> list[str] | None:
    """Команда окна «как приложение»: msedge --app=... с отдельным профилем."""
    found = find_browser_app()
    if not found:
        return None
    exe, _kind = found
    profile = Path(profile_dir) if profile_dir else Path.home() / ".librarian-edge-profile"
    return [
        str(exe),
        f"--app={url}",
        f"--window-size={size[0]},{size[1]}",
        f"--user-data-dir={profile}",
        "--no-first-run",
        "--no-default-browser-check",
        "--disable-features=Translate,msEdgeSidebarV2",
    ]


def open_app_window(url: str, profile_dir: Path | None = None) -> dict:
    """Открывает окно чата: WebView2 (если есть) → браузер в режиме --app → браузер."""
    try:
        import webview  # type: ignore

        webview.create_window(APP_NAME, url, width=1040, height=720, min_size=(720, 520))
        webview.start()
        return {"ok": True, "mode": "webview2", "detail": "окно WebView2 закрыто"}
    except ModuleNotFoundError:
        pass
    except Exception as exc:
        note = f"WebView2 недоступен ({exc})"
    else:
        note = ""

    command = app_window_command(url, profile_dir)
    if command:
        try:
            flags = 0x00000008 if sys.platform == "win32" else 0  # DETACHED_PROCESS
            subprocess.Popen(command, close_fds=True, creationflags=flags)
            return {"ok": True, "mode": "app-window",
                    "detail": "открыл окно приложения (Edge/Chrome без адресной строки)"}
        except Exception as exc:
            note = f"окно приложения не открылось ({exc})"

    open_in_default_browser(url)
    return {"ok": True, "mode": "browser", "detail": (note + "; открыл браузер").strip("; ")}


def open_chat_window(url: str, title: str = APP_NAME, profile_dir: Path | None = None) -> dict:
    """Совместимая обёртка: окно чата и ожидание его закрытия для WebView2."""
    try:
        import webview  # type: ignore

        webview.create_window(title, url, width=1040, height=720, min_size=(720, 520))
        webview.start()
        return {"ok": True, "mode": "webview2", "detail": "окно WebView2 закрыто"}
    except ModuleNotFoundError:
        result = open_app_window(url, profile_dir)
        return result
    except Exception:
        return open_app_window(url, profile_dir)


# --------------------------------------------------------------------------- #
# Полное удаление программы (кнопка в меню)
# --------------------------------------------------------------------------- #

MARKER_NAME = "install.json"


def write_install_marker(data_dir: Path, install_dir: Path) -> Path:
    data_dir.mkdir(parents=True, exist_ok=True)
    marker = data_dir / MARKER_NAME
    marker.write_text(
        json.dumps({
            "install_dir": str(Path(install_dir)),
            "data_dir": str(Path(data_dir)),
            "created": time.strftime("%Y-%m-%dT%H:%M:%SZ", time.gmtime()),
        }, ensure_ascii=False, indent=2),
        encoding="utf-8",
    )
    return marker


def _under(path: Path, parent: Path) -> bool:
    try:
        path.resolve().relative_to(parent.resolve())
        return True
    except (ValueError, OSError):
        return False


def uninstall_check(install_dir: Path, data_dir: Path) -> tuple[bool, str]:
    """Проверяет, что удалять безопасно. Возвращает (можно, причина)."""
    install_dir, data_dir = Path(install_dir), Path(data_dir)
    if not install_dir.exists():
        return False, f"папка программы не найдена: {install_dir}"
    if install_dir.name.lower() != "librarian" and data_dir.name.lower() != "librarian":
        return False, "папка не похожа на установку «Библиотекаря» — удаление отменено"
    if (install_dir / ".git").exists() or (install_dir.parent / ".git").exists():
        return False, "это рабочая копия репозитория — удаление запрещено"
    localappdata = Path(os.environ.get("LOCALAPPDATA") or Path.home())
    if sys.platform == "win32" and not (_under(install_dir, localappdata) or _under(data_dir, localappdata)):
        return False, "программа стоит вне %LOCALAPPDATA% — удалю только вручную, для безопасности"
    if install_dir == install_dir.anchor or data_dir == data_dir.anchor:
        return False, "нельзя удалять корень диска"
    if install_dir.resolve() == Path.home().resolve():
        return False, "нельзя удалять домашний каталог"
    return True, "можно удалять"


def build_uninstall_script(install_dir: Path, data_dir: Path, shortcut: Path | None = None,
                           temp_dir: Path | None = None) -> Path:
    """Создаёт .cmd, который удалит папки после выхода агента (Windows не даёт удалить себя изнутри)."""
    ok, reason = uninstall_check(install_dir, data_dir)
    if not ok:
        raise PermissionError(reason)
    temp = Path(temp_dir) if temp_dir else Path(os.environ.get("TEMP") or "/tmp")
    temp.mkdir(parents=True, exist_ok=True)
    script = temp / "librarian-uninstall.cmd"
    lnk = Path(shortcut) if shortcut else shortcut_path()
    lines = [
        "@echo off",
        "chcp 65001 >nul",
        "timeout /t 4 /nobreak >nul",
        "taskkill /f /im llama-server.exe >nul 2>&1",
        "taskkill /f /im pythonw.exe >nul 2>&1",
        f'rd /s /q "{install_dir}"',
        f'rd /s /q "{data_dir}"',
        f'del /f /q "{lnk}" >nul 2>&1',
        'del /f /q "%~f0"',
    ]
    script.write_bytes(("\r\n".join(lines) + "\r\n").encode("utf-8"))
    return script


def start_uninstall(script: Path) -> dict:
    if sys.platform != "win32":
        return {"ok": True, "detail": f"на этой ОС удаление выполнит скрипт: {script}"}
    try:
        flags = 0x00000008 | 0x00000200  # DETACHED_PROCESS | CREATE_NEW_PROCESS_GROUP
        subprocess.Popen(["cmd.exe", "/c", str(script)], close_fds=True, creationflags=flags)
        return {"ok": True, "detail": "удаление запущено"}
    except Exception as exc:
        return {"ok": False, "detail": f"не удалось запустить удаление: {exc}"}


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
