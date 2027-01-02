"""Сборка приложения из частей: конфиг, библиотека, регулятор, агент, UI-сервер."""

from __future__ import annotations

import sys
import threading
import time
from dataclasses import dataclass
from pathlib import Path

from .audit import AuditLog
from .agent import Agent
from .config import Config, default_data_dir
from .desktop import (
    create_shortcut as _create_shortcut,
    set_process_priority,
    start_tray,
)
from .library import DemoLibraryBackend, HttpLibraryBackend, RemoteLibrary
from .llm import LLMClient
from .sandbox import PermissionGuard
from .server import AppServer
from .thermal import (
    CompositeSensorProvider,
    DemoSensorProvider,
    LibreHardwareMonitorProvider,
    ThermalGovernor,
    WmiSensorProvider,
)
from .tools import ToolKit

UI_DIR = Path(__file__).resolve().parent.parent / "ui"

SEED_PAGES = [
    {
        "title": "Кто мой пользователь",
        "kind": "fact",
        "tags": ["пользователь", "профиль"],
        "content": (
            "Пользователь хочет личного ИИ-агента на Windows. Требования: вес до 2 ГБ, "
            "температура комплектующих не выше 60 °C, вся память хранится в интернете как книги "
            "в библиотеке, локально — только каталог и адреса. Агент не должен мешать работе и "
            "иметь полный доступ ко всему, кроме Windows."
        ),
    },
    {
        "title": "Как устроена библиотека памяти",
        "kind": "skill",
        "tags": ["память", "библиотека", "облако"],
        "content": (
            "Каждая запись — страница в облаке с адресом pages/<id>.json. На этом ПК лежит только "
            "catalog.json: id, заголовок, тип, теги, краткое описание, адрес и контрольная сумма. "
            "Полный текст запрашивается по адресу, живёт в ОЗУ не дольше TTL и вытесняется. "
            "Поэтому память не ограничена диском и не оседает локально."
        ),
    },
    {
        "title": "Правила безопасности агента",
        "kind": "note",
        "tags": ["безопасность", "windows", "правила"],
        "content": (
            "1) ОС Windows и системные каталоги защищены: чтение и запись запрещены. "
            "2) Автозапуск по умолчанию выключен. 3) Системные процессы не завершаются. "
            "4) Разрушительные команды (format, diskpart, bcdedit, takeown) отклоняются. "
            "5) Каждое решение пишется в audit.jsonl. 6) Запись разрешена только в указанные "
            "пользователем каталоги и только при включённом allow_fs_write."
        ),
    },
]


@dataclass
class AppContext:
    data_dir: Path
    config: Config
    library: RemoteLibrary
    governor: ThermalGovernor
    guard: PermissionGuard
    auditor: AuditLog
    toolkit: ToolKit
    agent: Agent
    server: AppServer


def _build_sensor(config: Config):
    providers = []
    mode = (config.thermal_sensor or "auto").lower()
    if mode in ("auto", "lhm"):
        providers.append(LibreHardwareMonitorProvider(config.lhm_url))
    if mode in ("auto", "wmi"):
        providers.append(WmiSensorProvider())
    if mode == "demo" or not providers:
        providers.append(DemoSensorProvider())
    if mode not in ("auto", "lhm", "wmi", "demo"):
        providers.insert(0, DemoSensorProvider())
    return CompositeSensorProvider(providers)


def _build_library(config: Config, data_dir: Path) -> RemoteLibrary:
    if config.library_url:
        backend = HttpLibraryBackend(config.library_url, config.library_token)
    else:
        backend = DemoLibraryBackend(data_dir / "demo-cloud.json")
    library = RemoteLibrary(
        data_dir=data_dir,
        backend=backend,
        cache_max_bytes=config.cache_max_bytes,
        cache_ttl_s=config.cache_ttl_s,
    )
    if config.sync_catalog_on_start:
        library.sync_catalog()
    if isinstance(backend, DemoLibraryBackend) and not library.pages:
        for seed in SEED_PAGES:
            try:
                library.write_page(seed["title"], seed["content"], seed["kind"], seed["tags"])
            except Exception:
                break
    return library


def build_context(data_dir: Path | None = None, host: str = "127.0.0.1", port: int = 0) -> AppContext:
    data_dir = Path(data_dir) if data_dir else default_data_dir()
    data_dir.mkdir(parents=True, exist_ok=True)

    config = Config.load(data_dir)
    auditor = AuditLog(data_dir)
    library = _build_library(config, data_dir)
    governor = ThermalGovernor(
        _build_sensor(config),
        target_c=config.target_temp_c,
        base_priority=config.priority_class,
    )
    plan = governor.plan()
    priority_result = set_process_priority(plan.priority)
    auditor.record("start", f"агент запущен; {priority_result.get('detail', '')}")

    guard = PermissionGuard(config.allow_fs_write, config.allowed_write_roots)
    toolkit = ToolKit(guard, auditor, governor)
    llm = LLMClient(config.llm_url, config.llm_model, config.llm_api_key, config.llm_timeout_s)
    agent = Agent(config, library, toolkit, governor, auditor, llm)

    def shortcut_factory() -> dict:
        result = _create_shortcut(icon=str(Path(sys.executable)))
        auditor.record("shortcut", result["detail"], allowed=result["ok"])
        return result

    server = AppServer(agent, UI_DIR, data_dir, shortcut_factory=shortcut_factory, host=host, port=port)
    return AppContext(data_dir, config, library, governor, guard, auditor, toolkit, agent, server)


def run(headless: bool = False, open_window: bool = True, tray: bool = False,
        data_dir: Path | None = None, host: str = "127.0.0.1", port: int = 0) -> int:
    ctx = build_context(data_dir, host=host, port=port)
    ctx.server.start()
    url = ctx.server.url
    print(f"Библиотекарь: {url}")
    print(f"Режим памяти: {'демо-облако' if ctx.config.is_demo else 'облако'} | "
          f"страниц: {len(ctx.library.pages)} | температура: {ctx.governor.status().temp_c}")
    if ctx.config.auto_shortcut and sys.platform == "win32":
        created = ctx.server.create_shortcut()
        print("Ярлык:", created["detail"])

    if tray:
        start_tray(url, ctx.server.shutdown)

    if open_window:
        from .desktop import open_chat_window

        open_chat_window(url)  # блокирует, пока окно открыто
        ctx.server.shutdown()
        return 0

    # Без окна: сервер работает, тепловой регулятор тикает в фоне.
    def _thermal_loop() -> None:
        applied = None
        while True:
            time.sleep(max(0.5, ctx.config.thermal_poll_s))
            plan = ctx.governor.plan()
            if plan.priority != applied:
                set_process_priority(plan.priority)
                applied = plan.priority

    if headless:
        threading.Thread(target=_thermal_loop, name="thermal", daemon=True).start()

    try:
        ctx.server.serve_forever()
    except KeyboardInterrupt:
        ctx.server.shutdown()
    return 0


if __name__ == "__main__":  # pragma: no cover
    raise SystemExit(run())
