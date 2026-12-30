"""Общее состояние рантайма: статус пайплайна, этап, прогресс, движки."""
from __future__ import annotations

import threading
import time
from typing import Any


class Runtime:
    def __init__(self) -> None:
        self._lock = threading.RLock()
        self.pipeline: dict[str, Any] = {
            "status": "idle",          # idle | running | stopping | stopped | error
            "stage": "",
            "stage_label": "",
            "progress": 0.0,
            "detail": "",
            "eta_s": None,
            "started_at": None,
            "updated_at": time.time(),
            "current_video_id": None,
            "current_kind": "",
            "current_title": "",
            "once_requested": False,
            "last_finished_video_id": None,
            "last_error": "",
        }
        self.engines: dict[str, Any] = {
            "llm": {"name": "шаблоны (офлайн)", "ready": False, "detail": ""},
            "tts": {"name": "немой", "ready": False, "detail": ""},
            "images": {"name": "процедурные фоны", "ready": False, "detail": ""},
            "youtube": {"name": "не подключен", "ready": False, "detail": ""},
        }
        self.demo = False
        self.started_at = time.time()

    # ------------------------------------------------------------ пайплайн
    def update_pipeline(self, **kwargs: Any) -> None:
        with self._lock:
            self.pipeline.update(kwargs)
            self.pipeline["updated_at"] = time.time()

    def pipeline_snapshot(self) -> dict[str, Any]:
        with self._lock:
            return dict(self.pipeline)

    # ------------------------------------------------------------ движки
    def set_engine(self, name: str, display: str, ready: bool, detail: str = "") -> None:
        with self._lock:
            self.engines[name] = {"name": display, "ready": bool(ready), "detail": detail}

    def engine_snapshot(self) -> dict[str, Any]:
        with self._lock:
            return {k: dict(v) for k, v in self.engines.items()}