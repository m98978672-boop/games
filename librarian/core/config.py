"""Настройки агента. На диске хранится ТОЛЬКО конфиг, каталог страниц и аудит."""

from __future__ import annotations

import json
import os
import sys
from dataclasses import asdict, dataclass, field
from pathlib import Path
from typing import Any


def default_data_dir() -> Path:
    """%LOCALAPPDATA%\\Librarian на Windows, ~/.local/share/librarian elsewhere."""
    if sys.platform == "win32":
        base = os.environ.get("LOCALAPPDATA") or Path.home() / "AppData" / "Local"
        return Path(base) / "Librarian"
    return Path.home() / ".local" / "share" / "librarian"


@dataclass
class Config:
    # --- Тепловой регулятор ---
    target_temp_c: float = 60.0
    thermal_poll_s: float = 2.0
    lhm_url: str = "http://127.0.0.1:8085/data.json"  # LibreHardwareMonitor
    thermal_sensor: str = "auto"  # auto | lhm | wmi | demo

    # --- Поведение «не мешать» ---
    quiet_mode: bool = True
    launch_at_startup: bool = False  # намеренно выключено
    priority_class: str = "below_normal"  # normal | below_normal | idle
    idle_learning: bool = False  # фоновое обучение выключено по умолчанию
    confirm_destructive: bool = True

    # --- Библиотека (память в интернете) ---
    # Пустой URL = демо-режим: локальный имитатор облака, полезен для проверки.
    library_url: str = ""
    library_token: str = ""
    cache_max_bytes: int = 2 * 1024 * 1024  # ОЗУ, не диск
    cache_ttl_s: float = 300.0
    sync_catalog_on_start: bool = True

    # --- Модель (подключается позже; по умолчанию честный демо-агент) ---
    llm_url: str = ""  # например https://api.openrouter.ai/api/v1/chat/completions
    llm_model: str = ""
    llm_api_key: str = ""
    llm_timeout_s: float = 45.0
    llm_local: bool = False  # модель поднята локально (llama.cpp), без ключей
    # бригада нейросетей: каждая под свои задачи (см. core/models.py)
    models: list[dict] = field(default_factory=list)

    # --- Разрешения ---
    allow_fs_write: bool = False  # чтение разрешено везде, кроме Windows
    allowed_write_roots: list[str] = field(default_factory=list)

    # ---Interface---
    window_width: int = 1040
    window_height: int = 720
    auto_shortcut: bool = True

    @classmethod
    def load(cls, data_dir: Path) -> "Config":
        path = data_dir / "config.json"
        cfg = cls()
        if path.is_file():
            try:
                raw = json.loads(path.read_text(encoding="utf-8-sig"))
                if isinstance(raw, dict):
                    known = set(asdict(cfg).keys())
                    for key, value in raw.items():
                        if key in known:
                            setattr(cfg, key, value)
            except (OSError, ValueError):
                pass  # битый конфиг не должен мешать запуску
        return cfg

    def save(self, data_dir: Path) -> None:
        data_dir.mkdir(parents=True, exist_ok=True)
        path = data_dir / "config.json"
        tmp = data_dir / "config.json.tmp"
        tmp.write_text(json.dumps(asdict(self), ensure_ascii=False, indent=2), encoding="utf-8")
        tmp.replace(path)

    def update(self, patch: dict[str, Any]) -> "Config":
        known = set(asdict(self).keys())
        for key, value in patch.items():
            if key in known:
                setattr(self, key, value)
        return self

    def public_dict(self) -> dict[str, Any]:
        """Настройки для UI без секретов."""
        data = asdict(self)
        for secret in ("library_token", "llm_api_key"):
            value = data.get(secret, "")
            data[secret] = ("•" * 8 + value[-4:]) if value else ""
            data[secret + "_set"] = bool(value)
        return data

    @property
    def is_demo(self) -> bool:
        return not self.library_url or not self.llm_url
