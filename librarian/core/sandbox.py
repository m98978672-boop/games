"""Песочница разрешений: «полный доступ ко всему, кроме Windows».

Защита строится на нормализации путей (включая \\\\?\\, «/», «..», регистр)
и явном списке системных зон. Каждое решение протоколируется.
Дополнительно запрещены автозапуск и разрушительные системные команды —
иначе агент может случайно закрепиться в системе или сломать её.
"""

from __future__ import annotations

import ntpath
import os
import re
from dataclasses import dataclass

PROTECTED_WINDOWS_DIRS = {
    r"windows",
    r"program files",
    r"program files (x86)",
    r"programdata\microsoft",
    r"programdata\application data",
    r"system volume information",
    r"$recycle.bin",
    r"recovery",
    r"boot",
    r"efi",
    r"users\all users",
    r"users\default",
    r"users\public\documents",
}

PROTECTED_WINDOWS_FILES = {
    "pagefile.sys", "hiberfil.sys", "swapfile.sys", "bootmgr", "boot.ini",
    "ntuser.dat", "ntuser.ini", "ntuser.dat.log1", "ntuser.dat.log2",
    "sam", "system", "security", "ntds.dit",
}

PROTECTED_APPDATA_SUFFIXES = (
    r"\appdata\local\microsoft\windows",
    r"\appdata\roaming\microsoft\windows\start menu\programs\startup",
    r"\appdata\local\microsoft\windows\temporary internet files",
)

PROTECTED_REGISTRY_PREFIXES = (
    r"hklm\system",
    r"hklm\software\microsoft\windows nt",
    r"hklm\software\microsoft\windows\currentversion\run",
    r"hklm\bcd00000000",
    r"hkcu\software\microsoft\windows\currentversion\run",
    r"hkcu\software\microsoft\windows\currentversion\runonce",
)

PROTECTED_PROCESSES = {
    "system", "smss.exe", "csrss.exe", "wininit.exe", "winlogon.exe",
    "services.exe", "lsass.exe", "fontdrvhost.exe", "dwm.exe", "sihost.exe",
    "explorer.exe", "svchost.exe", "spoolsv.exe", "lsm.exe",
}

DANGEROUS_COMMAND_PATTERNS = (
    r"(?i)\bformat\s+[a-z]:",
    r"(?i)\bdiskpart\b",
    r"(?i)\bbcdedit\b",
    r"(?i)\b(shutdown|restart-computer|stop-computer)\b",
    r"(?i)\btakeown\b",
    r"(?i)\breg\s+delete\s+(hklm|hkcu\\software\\microsoft\\windows\\currentversion\\run)",
    r"(?i)\bremove-item\b.*-recurse.*([a-z]:\\?\s*$|c:\\windows)",
    r"(?i)\bdel\s+/[fsq].*c:\\windows",
    r"(?i)\b(taskkill|stop-process)\b.*\b(system|csrss|wininit|lsass|services|explorer)\b",
    r"(?i)\bmkfs\b",
    r"(?i)\bdd\s+if=",
    r"(?i):\(\)\s*\{\s*:\|\s*:\s*&\s*\}\s*;",
)


@dataclass(frozen=True)
class Decision:
    allowed: bool
    reason: str
    normalized: str = ""


def normalize_windows_path(path: str) -> str:
    """Приводит путь к каноническому виду Windows без обращения к файловой системе."""
    p = str(path).strip().strip('"').strip("'")
    p = p.replace("/", "\\")
    if p.upper().startswith("\\\\?\\UNC\\"):
        p = "\\\\" + p[8:]
    elif p.startswith("\\\\?\\") or p.startswith("\\\\.\\"):
        p = p[4:]
    p = ntpath.normpath(p) if p else ""
    # Схлопываем повторяющиеся бэкслэши, кроме сетевого префикса \\
    if not p.startswith("\\\\"):
        p = re.sub(r"\\{2,}", r"\\", p)
    return p.rstrip("\\").lower()


class PermissionGuard:
    def __init__(self, allow_fs_write: bool = False, allowed_write_roots: list[str] | None = None) -> None:
        self.allow_fs_write = allow_fs_write
        self.allowed_write_roots = [normalize_windows_path(r) for r in (allowed_write_roots or []) if r]

    def check_path(self, path: str, operation: str = "read") -> Decision:
        norm = normalize_windows_path(path)
        if not norm:
            return Decision(False, "пустой путь", norm)
        if "\\.." in norm or norm.endswith(".."):
            return Decision(False, "выход за пределы каталога запрещён", norm)

        # Диск или корень тома целиком
        if re.fullmatch(r"[a-z]:", norm):
            return Decision(False, "запрещён доступ ко всему диску целиком", norm)

        # Системные каталоги на любом диске (C:\Windows, D:\Windows и т.п.)
        parts = norm.split("\\")
        drive = parts[0] if re.fullmatch(r"[a-z]:", parts[0]) else ""
        tail = parts[1:] if drive else parts
        if tail and tail[0] in PROTECTED_WINDOWS_DIRS:
            return Decision(False, "защита ОС Windows: системный каталог", norm)
        for depth in range(len(tail)):
            sub = "\\".join(tail[: depth + 1])
            if sub in PROTECTED_WINDOWS_DIRS:
                return Decision(False, "защита ОС Windows: вложенный системный каталог", norm)

        if any(suffix in norm for suffix in PROTECTED_APPDATA_SUFFIXES):
            return Decision(False, "защита ОС Windows: системный AppData / автозапуск", norm)

        if parts[-1] in PROTECTED_WINDOWS_FILES:
            return Decision(False, "защита ОС Windows: системный файл", norm)

        if operation in ("write", "delete", "move"):
            if not self.allow_fs_write:
                return Decision(False, "запись на диск выключена в настройках (читать можно всё, кроме Windows)", norm)
            if self.allowed_write_roots:
                if not any(norm == root or norm.startswith(root + "\\") for root in self.allowed_write_roots):
                    return Decision(False, "путь вне разрешённых каталогов для записи", norm)
            if operation == "delete" and drive and len(tail) <= 1:
                return Decision(False, "удаление верхнего уровня диска запрещено", norm)

        return Decision(True, "разрешено", norm)

    def check_registry(self, path: str, operation: str = "read") -> Decision:
        norm = normalize_windows_path(path)
        if any(norm.startswith(prefix) for prefix in PROTECTED_REGISTRY_PREFIXES):
            return Decision(False, "защита ОС Windows: системный раздел реестра / автозапуск", norm)
        if operation != "read":
            return Decision(False, "изменение реестра отключено по умолчанию", norm)
        return Decision(True, "разрешено", norm)

    def check_command(self, command: str) -> Decision:
        cmd = str(command).strip()
        if not cmd:
            return Decision(False, "пустая команда")
        for pattern in DANGEROUS_COMMAND_PATTERNS:
            if re.search(pattern, cmd):
                return Decision(False, "запрещена разрушительная или системная команда", cmd[:200])
        for proc in PROTECTED_PROCESSES:
            if re.search(rf"(?i)\b(taskkill|stop-process|kill)\b[^\n]*\b{re.escape(proc)}\b", cmd):
                return Decision(False, "запрещено завершать системный процесс Windows", cmd[:200])
        return Decision(True, "разрешено", cmd[:200])

    def check_tool(self, tool: str, args: dict) -> Decision:
        if tool in ("fs.read", "fs.list"):
            return self.check_path(str(args.get("path", "")), "read")
        if tool == "fs.write":
            return self.check_path(str(args.get("path", "")), "write")
        if tool == "fs.delete":
            return self.check_path(str(args.get("path", "")), "delete")
        if tool == "exec.run":
            return self.check_command(str(args.get("command", "")))
        if tool == "registry.read":
            return self.check_registry(str(args.get("path", "")), "read")
        if tool == "registry.write":
            return self.check_registry(str(args.get("path", "")), "write")
        return Decision(True, "разрешено")


TOOL_DESCRIPTIONS = {
    "library.search": "поиск по каталогу страниц облачной библиотеки (только индекс)",
    "library.read": "загрузить содержимое одной страницы из библиотеки по id",
    "library.write": "сохранить новую страницу в облачную библиотеку",
    "library.learn": "запомнить факт/предпочтение как страницу в облаке",
    "fs.list": "список файлов в каталоге (кроме Windows)",
    "fs.read": "прочитать файл (кроме Windows)",
    "fs.write": "записать файл (только если разрешено в настройках)",
    "exec.run": "выполнить команду (системные/разрушительные запрещены)",
    "thermal.status": "текущая температура и уровень торможения",
    "audit.recent": "последние действия агента",
}
