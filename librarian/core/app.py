"""Сборка приложения из частей: конфиг, библиотека, регулятор, агент, UI-сервер."""

from __future__ import annotations

import os
import sys
import threading
import time
from dataclasses import dataclass
from pathlib import Path

from .audit import AuditLog
from .agent import Agent
from .brain import LocalBrain
from .config import Config, default_data_dir
from .desktop import (
    build_uninstall_script,
    create_shortcut as _create_shortcut,
    open_app_window,
    set_process_priority,
    start_tray,
    start_uninstall,
    uninstall_check,
    write_install_marker,
)
from .library import DemoLibraryBackend, HttpLibraryBackend, RemoteLibrary
from .llm import LLMClient
from .models import ModelRouter, specs_from_config, specs_to_config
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


def install_root() -> Path:
    """Где лежат рантайм и мозги: папка установки или папка проекта при разработке."""
    env = os.environ.get("LIBRARIAN_HOME")
    if env:
        return Path(env)
    if getattr(sys, "frozen", False):
        return Path(sys.executable).resolve().parent
    return Path(__file__).resolve().parent.parent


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
    brain: LocalBrain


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

    root = install_root()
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

    # Локальные мозги: если установщик положил llama.cpp и .gguf, агент работает без ключей.
    brain = LocalBrain(root / "runtime", root / "models", port=int(os.environ.get("LIBRARIAN_BRAIN_PORT", "8091")))
    if brain.available and not config.llm_url:
        config.llm_url = brain.chat_url
        config.llm_model = brain.model_name
        config.save(data_dir)
        auditor.record("brain", f"мозги на месте: {brain.model_name}")
    # локальные ли мозги — считаем по факту, а не по сохранённому флагу
    config.llm_local = bool(brain.available and config.llm_url == brain.chat_url)

    # Бригада моделей: локальные + облачные, каждая под свои задачи.
    specs = specs_from_config(config)
    for spec in specs:
        if spec.provider == "local" and brain.model_name:
            spec.model = brain.model_name
    router = ModelRouter(specs, brain=brain, governor=governor, auditor=auditor)
    if not config.models:
        config.models = specs_to_config(specs)
        config.save(data_dir)

    guard = PermissionGuard(config.allow_fs_write, config.allowed_write_roots)
    toolkit = ToolKit(guard, auditor, governor)
    llm = LLMClient(config.llm_url, config.llm_model, config.llm_api_key, config.llm_timeout_s)
    agent = Agent(config, library, toolkit, governor, auditor, llm, router=router)
    agent.brain = brain

    try:
        write_install_marker(data_dir, root)
    except OSError:
        pass

    def shortcut_factory() -> dict:
        result = _create_shortcut(icon=str(Path(sys.executable)))
        auditor.record("shortcut", result["detail"], allowed=result["ok"])
        return result

    def uninstall_factory() -> dict:
        """Кнопка «Удалить программу»: останавливает мозги и сносит папки после выхода."""
        ok, reason = uninstall_check(root, data_dir)
        if not ok:
            auditor.record("uninstall", reason, allowed=False)
            return {"ok": False, "detail": reason}
        brain.stop()
        try:
            script = build_uninstall_script(root, data_dir)
        except PermissionError as exc:
            return {"ok": False, "detail": str(exc)}
        result = start_uninstall(script)
        auditor.record("uninstall", "удаление программы запущено", allowed=True)
        return {"ok": result["ok"], "detail": result["detail"] + ". Окно закроется через несколько секунд."}

    server = AppServer(agent, UI_DIR, data_dir, shortcut_factory=shortcut_factory,
                       uninstall_factory=uninstall_factory, host=host, port=port)
    return AppContext(data_dir, config, library, governor, guard, auditor, toolkit, agent, server, brain)


def run(headless: bool = False, open_window: bool = True, tray: bool = False,
        data_dir: Path | None = None, host: str = "127.0.0.1", port: int = 0) -> int:
    ctx = build_context(data_dir, host=host, port=port)
    ctx.server.start()
    url = ctx.server.url
    brain = ctx.brain
    print(f"Библиотекарь: {url}")
    print(f"Память: {'демо-облако' if ctx.config.library_url == '' else ctx.config.library_url} | "
          f"страниц: {len(ctx.library.pages)} | мозги: {brain.model_name or 'демо-разум'}")
    if brain.available:
        print(f"Модель: {brain.model_name} ({brain.status()['model_bytes'] / 1e9:.2f} ГБ), "
              f"порт {brain.port}, ставится только по требованию")
    else:
        print("Мозги не установлены:", "; ".join(brain.missing()))
    ready = [m["title"] for m in ctx.agent.router.status() if m["ready"]]
    print("Бригада моделей:", ", ".join(ready) if ready else "только демо-разум")

    if ctx.config.auto_shortcut and sys.platform == "win32":
        created = ctx.server.create_shortcut()
        print("Ярлык:", created["detail"])

    if tray:
        start_tray(url, ctx.server.shutdown)

    def _thermal_loop() -> None:
        applied = None
        while not ctx.server.stopped:
            time.sleep(max(0.5, ctx.config.thermal_poll_s))
            plan = ctx.governor.plan()
            if plan.priority != applied:
                set_process_priority(plan.priority)
                applied = plan.priority
            if plan.level == "critical" and brain.running:
                brain.stop()
                ctx.auditor.record("thermal", "модель остановлена: перегрев", allowed=False)

    threading.Thread(target=_thermal_loop, name="thermal", daemon=True).start()

    if open_window and not headless:
        result = open_app_window(url, profile_dir=ctx.data_dir / "window-profile")
        print("Окно:", result["detail"])
        # Не закрываем ядро сразу: ждём кнопку «Завершить» в чате или Ctrl+C.
        try:
            while not ctx.server.stopped:
                time.sleep(0.5)
        except KeyboardInterrupt:
            pass
        brain.stop()
        ctx.server.shutdown()
        return 0

    try:
        ctx.server.serve_forever()
    except KeyboardInterrupt:
        pass
    brain.stop()
    ctx.server.shutdown()
    return 0


if __name__ == "__main__":  # pragma: no cover
    raise SystemExit(run())
