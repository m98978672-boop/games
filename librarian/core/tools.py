"""Инструменты агента. Каждый вызов проходит через PermissionGuard и аудит."""

from __future__ import annotations

import os
import subprocess
import sys
from dataclasses import dataclass
from pathlib import Path
from typing import Any, Callable

from .sandbox import PermissionGuard, TOOL_DESCRIPTIONS


@dataclass
class ToolResult:
    ok: bool
    output: Any = ""
    error: str = ""

    def to_dict(self) -> dict:
        return {"ok": self.ok, "output": self.output, "error": self.error}


class ToolKit:
    def __init__(self, guard: PermissionGuard, auditor=None, governor=None, executor_timeout: float = 20.0) -> None:
        self.guard = guard
        self.auditor = auditor
        self.governor = governor
        self.executor_timeout = executor_timeout
        self._handlers: dict[str, Callable[[dict], Any]] = {
            "fs.list": self._fs_list,
            "fs.read": self._fs_read,
            "fs.write": self._fs_write,
            "exec.run": self._exec_run,
            "system.info": self._system_info,
            "thermal.status": self._thermal_status,
            "audit.recent": self._audit_recent,
        }

    # ---------- публичный интерфейс ----------

    def names(self) -> list[str]:
        return sorted(self._handlers)

    def describe(self) -> list[dict]:
        return [{"name": n, "about": TOOL_DESCRIPTIONS.get(n, "")} for n in self.names()]

    def call(self, name: str, args: dict | None = None) -> ToolResult:
        args = args or {}
        if name not in self._handlers:
            return ToolResult(False, error="неизвестный инструмент: " + name)
        decision = self.guard.check_tool(name, args)
        if not decision.allowed:
            if self.auditor:
                self.auditor.record("denied", f"{name}: {decision.reason}", allowed=False,
                                    detail=str(args.get("path") or args.get("command") or "")[:200])
            return ToolResult(False, error="запрещено: " + decision.reason)
        # Тепловой тормоз: тяжёлые инструменты не запускаются в жару
        if self.governor is not None:
            plan = self.governor.status()
            if name in ("exec.run", "fs.read") and plan.level in ("hot", "critical"):
                if self.auditor:
                    self.auditor.record("throttled", f"{name}: пауза из-за температуры {plan.temp_c}")
                return ToolResult(False, error=f"сейчас жарко ({plan.temp_c} °C) — инструмент отложен")
        try:
            result = self._handlers[name](args)
            if self.auditor:
                self.auditor.record("tool", name, detail=str(args.get("path") or args.get("command") or "")[:200])
            return ToolResult(True, result)
        except Exception as exc:  # инструменты не должны ронять агента
            if self.auditor:
                self.auditor.record("error", f"{name}: {exc}", allowed=False)
            return ToolResult(False, error=str(exc))

    # ---------- реализации ----------

    def _fs_list(self, args: dict) -> Any:
        path = Path(os.path.expanduser(str(args.get("path") or ".")))
        limit = int(args.get("limit") or 200)
        entries = []
        for item in sorted(path.iterdir(), key=lambda p: (p.is_file(), p.name.lower()))[:limit]:
            decision = self.guard.check_path(str(item), "read")
            if not decision.allowed:
                entries.append({"name": item.name, "hidden_by_guard": True})
                continue
            try:
                stat = item.stat()
                entries.append({
                    "name": item.name,
                    "dir": item.is_dir(),
                    "size": stat.st_size,
                    "modified": int(stat.st_mtime),
                })
            except OSError:
                entries.append({"name": item.name, "unreadable": True})
        return {"path": str(path), "count": len(entries), "entries": entries}

    def _fs_read(self, args: dict) -> Any:
        path = Path(os.path.expanduser(str(args.get("path") or "")))
        max_bytes = int(args.get("max_bytes") or 60_000)
        if path.is_dir():
            raise ValueError("это каталог, используйте fs.list")
        raw = path.read_bytes()[:max_bytes]
        try:
            text = raw.decode("utf-8")
        except UnicodeDecodeError:
            text = raw.decode("cp1251", errors="replace")
        return {"path": str(path), "bytes": len(raw), "text": text}

    def _fs_write(self, args: dict) -> Any:
        path = Path(os.path.expanduser(str(args.get("path") or "")))
        content = str(args.get("content") or "")
        path.parent.mkdir(parents=True, exist_ok=True)
        path.write_text(content, encoding="utf-8")
        return {"path": str(path), "bytes": len(content.encode("utf-8"))}

    def _exec_run(self, args: dict) -> Any:
        command = str(args.get("command") or "").strip()
        if not command:
            raise ValueError("пустая команда")
        shell = True
        creationflags = 0x08000000 if sys.platform == "win32" else 0  # CREATE_NO_WINDOW
        proc = subprocess.run(
            command,
            shell=shell,
            capture_output=True,
            timeout=self.executor_timeout,
            creationflags=creationflags,
            text=True,
            encoding="utf-8",
            errors="replace",
        )
        return {
            "command": command,
            "returncode": proc.returncode,
            "stdout": (proc.stdout or "")[:8000],
            "stderr": (proc.stderr or "")[:2000],
        }

    def _system_info(self, args: dict) -> Any:
        info = {
            "platform": sys.platform,
            "python": sys.version.split()[0],
            "cpu_count": os.cpu_count(),
            "user": os.environ.get("USERNAME") or os.environ.get("USER"),
            "home": str(Path.home()),
            "cwd": os.getcwd(),
        }
        try:
            usage = os.getloadavg()  # есть на Linux/macOS
            info["loadavg"] = [round(x, 2) for x in usage]
        except (OSError, AttributeError):
            info["loadavg"] = None
        if sys.platform == "win32":
            info["computer"] = os.environ.get("COMPUTERNAME")
        return info

    def _thermal_status(self, args: dict) -> Any:
        if self.governor is None:
            return {"level": "unknown", "note": "регулятор не подключён"}
        return self.governor.status().to_dict()

    def _audit_recent(self, args: dict) -> Any:
        if self.auditor is None:
            return []
        return self.auditor.recent(int(args.get("limit") or 15))
