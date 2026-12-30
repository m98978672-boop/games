"""Шина событий: лог пишется в SQLite и раздаётся подписчикам (панель)."""
from __future__ import annotations

import queue
import threading
from collections import deque
from typing import Any

from .store import Store
from .util import unix_ts


class LogBus:
    def __init__(self, store: Store, ring_size: int = 500):
        self.store = store
        self._ring: deque[dict[str, Any]] = deque(maxlen=ring_size)
        self._subs: set[queue.Queue] = set()
        self._lock = threading.Lock()

    def emit(self, level: str, stage: str, message: str) -> dict[str, Any]:
        event = {
            "ts": unix_ts(),
            "level": level,
            "stage": stage,
            "message": message,
        }
        try:
            event["id"] = self.store.add_event(level, stage, message)
        except Exception:
            event["id"] = 0
        with self._lock:
            self._ring.append(event)
            dead: list[queue.Queue] = []
            for q in list(self._subs):
                try:
                    q.put_nowait(event)
                except Exception:
                    dead.append(q)
            for q in dead:
                self._subs.discard(q)
        return event

    # Короткие алиасы
    def info(self, stage: str, message: str) -> None:
        self.emit("info", stage, message)

    def ok(self, stage: str, message: str) -> None:
        self.emit("ok", stage, message)

    def warn(self, stage: str, message: str) -> None:
        self.emit("warn", stage, message)

    def err(self, stage: str, message: str) -> None:
        self.emit("err", stage, message)

    def subscribe(self) -> queue.Queue:
        q: queue.Queue = queue.Queue(maxsize=500)
        with self._lock:
            self._subs.add(q)
        return q

    def unsubscribe(self, q: queue.Queue) -> None:
        with self._lock:
            self._subs.discard(q)

    def recent(self, limit: int = 100) -> list[dict[str, Any]]:
        with self._lock:
            items = list(self._ring)[-limit:]
        return items