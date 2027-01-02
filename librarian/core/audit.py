"""Журнал действий: что агент делал и что ему запретили. Кольцевой, на диске."""

from __future__ import annotations

import json
import threading
import time
from pathlib import Path

MAX_LINES = 500


class AuditLog:
    def __init__(self, data_dir: Path) -> None:
        self.data_dir = data_dir
        self.data_dir.mkdir(parents=True, exist_ok=True)
        self.path = data_dir / "audit.jsonl"
        self._lock = threading.Lock()
        self._trim_if_needed()

    def _trim_if_needed(self) -> None:
        try:
            if self.path.is_file() and self.path.stat().st_size > 400_000:
                lines = self.path.read_text(encoding="utf-8", errors="replace").splitlines()[-MAX_LINES:]
                self.path.write_text("\n".join(lines) + "\n", encoding="utf-8")
        except OSError:
            pass

    def record(self, kind: str, summary: str, allowed: bool = True, detail: str = "") -> dict:
        entry = {
            "at": time.strftime("%Y-%m-%dT%H:%M:%SZ", time.gmtime()),
            "kind": kind,
            "summary": summary[:400],
            "allowed": bool(allowed),
            "detail": detail[:400],
        }
        with self._lock:
            try:
                with self.path.open("a", encoding="utf-8") as fh:
                    fh.write(json.dumps(entry, ensure_ascii=False) + "\n")
            except OSError:
                pass
        return entry

    def recent(self, limit: int = 20) -> list[dict]:
        if not self.path.is_file():
            return []
        try:
            lines = self.path.read_text(encoding="utf-8", errors="replace").splitlines()[-limit:]
        except OSError:
            return []
        out = []
        for line in lines:
            try:
                out.append(json.loads(line))
            except ValueError:
                continue
        out.reverse()
        return out
