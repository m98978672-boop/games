"""Запуск YouTube Studio: python -m youtube_studio [run|make|doctor|stop|status|token]"""
from __future__ import annotations

import argparse
import importlib.util
import json
import os
import shutil
import signal
import subprocess
import sys
import threading
import time
from pathlib import Path

from . import __version__, categories
from .comments import CommentWorker
from .config import Config
from .llm import LLM
from .logbus import LogBus
from .panel import PanelContext, _panel_url, load_or_create_token, qr_ascii, start_server
from .pipeline import Pipeline
from .render import Renderer
from .sources import SteamClient
from .state import Runtime
from .store import Store
from .tts import PIPER_VOICES, TTS
from .util import FFmpeg, disk_free_gb, is_process_alive, lan_ip, load_env_file, resolve_font
from .visuals import ImageFetcher
from .youtube import YouTubeClient

PROJECT_ROOT = Path(__file__).resolve().parent.parent
DEFAULT_DATA_DIR = PROJECT_ROOT / "data"

REQUIRED_MODULES = {
    "fastapi": "fastapi",
    "uvicorn": "uvicorn",
    "PIL": "pillow",
    "qrcode": "qrcode",
    "imageio_ffmpeg": "imageio-ffmpeg",
}
OPTIONAL_MODULES = {
    "googleapiclient": "google-api-python-client",
    "piper_tts": "piper-tts",
    "edge_tts": "edge-tts",
}


def _bootstrap(auto: bool = True, quiet: bool = False, data_dir: str | os.PathLike | None = None) -> None:
    """Самоустановка: venv → pip → ffmpeg → голоса Piper → отчёт «что/сколько/куда»."""
    if not auto or os.getenv("STUDIO_NO_INSTALL", "").lower() in ("1", "true", "yes"):
        return
    try:
        from . import bootstrap  # импорт позже: модуль только stdlib

        # при обычном запуске пробуем скачать только основной русский голос и с коротким таймаутом,
        # чтобы старт не зависал; все четыре голоса — по команде `install`
        bootstrap.ensure_ready(
            PROJECT_ROOT, Path(data_dir or DEFAULT_DATA_DIR).resolve(), quiet=quiet,
            piper_want=("ru_RU-irina-medium",), piper_timeout=60.0,
        )
    except Exception as exc:  # noqa: BLE001 — установка не должна ронять запуск
        print(f"  ! самоустановка не удалась ({exc.__class__.__name__}: {exc}) — пробую запуститься как есть")


def _ensure_dependencies(no_install: bool = False) -> None:
    """Ставит недостающие Python-пакеты из requirements.txt (один раз)."""
    missing = [mod for mod in REQUIRED_MODULES if importlib.util.find_spec(mod) is None]
    if not missing:
        return
    if no_install or os.getenv("STUDIO_NO_INSTALL", "").lower() in ("1", "true", "yes"):
        print("Не хватает модулей: " + ", ".join(missing) + ". Установите: pip install -r youtube-studio/requirements.txt")
        sys.exit(2)
    req = PROJECT_ROOT / "requirements.txt"
    print(f"Устанавливаю зависимости ({', '.join(missing)})… это один раз.")
    cmd = [sys.executable, "-m", "pip", "install", "-q", "-r", str(req)]
    proc = subprocess.run(cmd)
    if proc.returncode != 0:
        print("Не удалось автоматически установить зависимости.")
        print("Варианты:")
        print("  1) Запустите через ./start.sh (Linux/macOS) или start.bat (Windows) — они создадут .venv и поставят всё сами.")
        print("  2) Вручную: python3 -m venv .venv && .venv/bin/pip install -r youtube-studio/requirements.txt")
        print("     (Windows: python -m venv .venv && .venv\\Scripts\\pip install -r youtube-studio\\requirements.txt)")
        sys.exit(2)


def _print_qr(url: str) -> None:
    try:
        print(qr_ascii(url))
    except Exception:
        pass


def _engine_names(ctx: PanelContext) -> None:
    rt = ctx.runtime
    rt.set_engine("llm", _llm_name(ctx.llm), ctx.llm.backend != "template", ctx.llm.detail)
    rt.set_engine("tts", _tts_name(ctx.tts), ctx.tts.engine != "none", ctx.tts.detail)
    info = ctx.images.info()
    if not ctx.images._checked:
        info = ctx.images.detect()
    rt.set_engine("images", "ИИ-иллюстрации" if info.get("ready") else "факт-карточки (локально)", bool(info.get("ready")), info.get("detail", ""))
    st = ctx.yt.status()
    rt.set_engine("youtube", "YouTube подключен" if st.get("connected") else "YouTube не подключен", bool(st.get("connected")), st.get("detail") or "")


def _llm_name(llm: LLM) -> str:
    if llm.backend == "ollama":
        return f"Ollama · {llm.model}"
    if llm.backend == "openai":
        if "pollinations" in str(llm.base_url or "").lower():
            return f"Pollinations (бесплатно, без ключа) · {llm.model}"
        return f"API · {llm.model}"
    return "шаблоны (офлайн)"


def _tts_name(tts: TTS) -> str:
    if tts.engine == "piper":
        return f"Piper · {tts.voice}"
    if tts.engine == "edge":
        return f"edge-tts · {tts.voice}"
    if tts.engine == "espeak":
        return f"espeak-ng · {tts.voice}"
    return "немой + субтитры"


def build_context(data_dir: str | os.PathLike, demo: bool = False, env_file: str | os.PathLike | None = None) -> PanelContext:
    """Собирает все движки и конвейер вокруг data_dir."""
    data_dir = Path(data_dir).resolve()
    if env_file:
        load_env_file(env_file)
    else:
        load_env_file(PROJECT_ROOT / ".env")
    cfg = Config(data_dir)
    store = Store(cfg.db_path)
    bus = LogBus(store)
    runtime = Runtime()
    ffmpeg = FFmpeg(cfg.data_dir)
    font_bold = resolve_font(True, cfg.data_dir)
    font_regular = resolve_font(False, cfg.data_dir)
    renderer = Renderer(ffmpeg, font_bold, font_regular, cfg.data_dir)
    llm = LLM(cfg, cfg.data_dir, offline=demo)
    # Голос Piper (~60 МБ) на старте не качаем: панель поднимается сразу,
    # а докачка идёт в фоне (см. _warm_voice в cmd_run).
    tts = TTS(cfg, cfg.data_dir, ffmpeg, allow_download=False)
    images = ImageFetcher(cfg.image_dir)
    yt = YouTubeClient(cfg, runtime, bus)
    steam = SteamClient(cfg.data_dir / "cache")
    comments = CommentWorker(cfg, store, bus, runtime, yt, llm)

    if demo:
        # Демо-режим: всё офлайн и быстро, без публикации.
        if os.getenv("STUDIO_DEMO_TTS") is None:
            # Голос в демо тоже есть: локальный espeak-ng (русский, без сети), а не тишина.
            cfg.set("tts_engine", "espeak")
            tts.detect()
        if os.getenv("STUDIO_DEMO_VISUALS") is None:
            # Картинки в демо тоже есть: локальные «факт-карточки» без сети.
            cfg.set("visual_mode", "auto")
        cfg.set("publish_mode", "off")
        if os.getenv("STUDIO_DEMO_AUTONOMY") is None:
            cfg.set("autonomy", False)
        if os.getenv("STUDIO_DEMO_SHORTS") is None:
            cfg.set("shorts_duration_s", 30)
        if os.getenv("STUDIO_DEMO_LONG_MIN") is None:
            cfg.set("long_duration_min", 1)
        if os.getenv("STUDIO_DEMO_DAILY") is None:
            cfg.set("daily_long_hours", 0)  # демо: без суточной нормы длинных
        runtime.demo = True

    pipeline = Pipeline(cfg, store, bus, runtime, ffmpeg, renderer, llm, tts, images, yt, steam=steam, comments=comments)
    ctx = PanelContext(
        cfg=cfg, store=store, bus=bus, runtime=runtime, ffmpeg=ffmpeg, renderer=renderer,
        llm=llm, tts=tts, images=images, yt=yt, pipeline=pipeline, steam=steam, comments=comments,
        token="", demo=demo,
    )
    if demo:
        # Демо-панель работает полностью офлайн: без сети и публикации
        ctx.images._checked = True
        ctx.images.enabled = False
        ctx.images.detail = "демо-режим: локальные факт-карточки (без сети)"
    _engine_names(ctx)
    return ctx


# ---------------------------------------------------------------- команды
def cmd_gui(args: argparse.Namespace) -> int:
    """Открывает окно установки и запуска (как обычное ПО): шаги, прогресс, лог, отчёт."""
    from . import gui

    return gui.run_gui(
        data_dir=args.data_dir, port=int(getattr(args, "port", 8780) or 8780), demo=bool(getattr(args, "demo", False)),
        force=bool(getattr(args, "force", False)), no_launch=bool(getattr(args, "no_launch", False)),
    )


def cmd_install(args: argparse.Namespace) -> int:
    """Ставит всё нужное и показывает отчёт «что, сколько, куда» (без запуска панели)."""
    if getattr(args, "events", False):
        # JSON-события для окна установки: без человекочитаемого текста, чтобы строка = один JSON
        from .gui import cmd_install_light

        argv = ["--data-dir", str(args.data_dir)]
        if getattr(args, "force", False):
            argv.append("--force")
        return cmd_install_light(argv)
    from . import bootstrap

    print("YouTube Studio — установка")
    report = bootstrap.ensure_ready(
        PROJECT_ROOT, Path(args.data_dir).resolve(), quiet=False, force=bool(getattr(args, "force", False)),
        piper_want=None, piper_timeout=600.0,
    )
    print(f"  Отчёт сохранён: {Path(args.data_dir) / 'install_report.json'}")
    return 0 if report.get("ok") else 1


def _stop_previous(cfg: Config) -> None:
    """Останавливает предыдущий экземпляр студии с тем же data-dir.

    Без этого новый процесс не может занять порт (WinError 10048) и умирает,
    а панель продолжает отдавать старый код — пользователь видит ошибки старой версии.
    """
    pid = 0
    try:
        if cfg.pid_file.is_file():
            pid = int(cfg.pid_file.read_text().strip())
    except (OSError, ValueError):
        pid = 0
    if not pid or pid == os.getpid() or not is_process_alive(pid):
        return
    try:
        if os.name == "nt":
            subprocess.run(["taskkill", "/PID", str(pid), "/F"], capture_output=True, timeout=20)
        else:
            os.kill(pid, signal.SIGTERM)
        print(f"  остановил предыдущую студию (pid {pid})")
    except Exception:  # noqa: BLE001 — не смогли убить, попробуем следующий порт
        pass
    for _ in range(50):  # до 5 секунд ждём, пока порт освободится
        if not is_process_alive(pid):
            break
        time.sleep(0.1)


def _warm_voice(ctx: PanelContext) -> None:
    """Докачать русский голос Piper в фоне — уже после того, как панель поднялась.

    Раньше detect() качал голос прямо при сборке контекста: панель не отвечала
    минутами, а окно установки не дожидалось токена и писало «панель не ответила».
    """
    try:
        tts = ctx.tts
        if os.getenv("STUDIO_TTS_DOWNLOAD", "1").lower() in ("0", "false", "no"):
            return
        voice = str(ctx.cfg.get("tts_voice") or "").strip() or "irina"
        target = Path(ctx.cfg.data_dir) / "tts" / f"{PIPER_VOICES.get(voice, 'ru_RU-irina-medium')}.onnx"
        if target.is_file():
            return
    except Exception:  # noqa: BLE001
        return

    def work() -> None:
        try:
            tts._allow_download = True
            tts._download_attempted = False
            tts.detect()
            ctx.runtime.set_engine("tts", _tts_name(tts), tts.engine != "none", tts.detail)
            ctx.bus.info("озвучка", f"голос: {tts.detail}")
            print(f"  [озвучка] {tts.detail}", flush=True)
        except Exception as exc:  # noqa: BLE001 — фоновая докачка не должна ронять студию
            print(f"  [озвучка] не удалось: {exc}", flush=True)

    threading.Thread(target=work, name="voice-warmup", daemon=True).start()


def _remember_port(cfg: Config, port: int) -> None:
    """Фактический порт панели — в настройки.

    Если 8780 был занят и панель встала на 8781, то redirect URI для входа в Google
    и QR-адрес для телефона должны указывать на 8781, иначе Google/телефон стучатся
    в закрытый порт.
    """
    if int(cfg.get("panel_port") or 0) != int(port):
        cfg.set("panel_port", int(port))
        cfg.save()


def cmd_run(args: argparse.Namespace) -> int:
    if not args.no_install:
        _bootstrap(auto=True, data_dir=args.data_dir)
    _ensure_dependencies(args.no_install)
    # Токен создаём ДО сборки контекста: сборка может занять время (ffmpeg, шрифты),
    # а окно установки ждёт файл data/panel_token.txt и без него открывает панель с пустым ?k=
    token = load_or_create_token(Path(args.data_dir).resolve())
    ctx = build_context(args.data_dir, demo=args.demo)
    cfg: Config = ctx.cfg
    port = int(args.port or cfg.get("panel_port") or 8780)
    if args.port:
        cfg.set("panel_port", port)
    host = args.host or "0.0.0.0"
    ctx.token = token

    _stop_previous(cfg)
    server = start_server(ctx, host=host, port=port)
    _warm_voice(ctx)
    try:
        port = int(getattr(getattr(server, "config", None), "port", port) or port)
    except Exception:  # noqa: BLE001
        pass
    # фактический порт всегда попадает в настройки: если 8780 был занят и панель
    # встала на 8781, то redirect URI для входа в Google и QR-адрес должны
    # указывать на 8781, иначе телефон/Google стучатся в закрытый порт.
    _remember_port(cfg, port)
    # как запущена студия — чтобы автообновление перезапустило её точно так же
    try:
        (cfg.data_dir / "run_args.json").write_text(
            json.dumps({"port": port, "demo": bool(args.demo), "data_dir": str(cfg.data_dir)}, ensure_ascii=False),
            encoding="utf-8",
        )
    except OSError:
        pass

    # pid-файл и адрес панели
    pid_path = cfg.pid_file
    pid_path.write_text(str(os.getpid()), encoding="utf-8")
    lan_url = _panel_url(ctx)
    local_url = f"http://127.0.0.1:{port}/?k={token}"
    (cfg.data_dir / "panel_url.txt").write_text(lan_url, encoding="utf-8")

    # Демо/обычный запуск конвейера
    clear_stop_request(cfg)
    if args.once:
        ctx.pipeline.request_once()
    elif not args.no_autostart and (bool(cfg.get("autonomy")) or args.demo):
        ctx.pipeline.ensure_started()

    bus = ctx.bus
    bus.info("старт", f"YouTube Studio {__version__} запущена (порт {port})")
    # автообновление с GitHub: проверка при старте и раз в 6 часов, без участия пользователя
    try:
        from . import updater

        updater.start_background(cfg.data_dir, PROJECT_ROOT, bus=ctx.bus)
    except Exception:  # noqa: BLE001 — обновление не должно мешать работе студии
        pass

    print("=" * 62)
    print(f"  YouTube Studio {__version__} — автономная генерация видео для YouTube")
    if ctx.runtime.demo:
        print("  РЕЖИМ: ДЕМО (шаблоны, голос espeak-ng, факт-карточки, без публикации)")
    print("=" * 62)
    print(f"  Панель на компьютере : {local_url}")
    print(f"  Панель с телефона    : {lan_url}")
    print("  QR-код для телефона (та же Wi-Fi):")
    _print_qr(lan_url)
    for key, label in (("llm", "ИИ"), ("tts", "Голос"), ("images", "Картинка"), ("youtube", "YouTube")):
        e = ctx.runtime.engines.get(key, {})
        print(f"  {label:9s}: {e.get('name')} — {e.get('detail')}")
    leaf = categories.leaf_for(str(cfg.get("catalog") or ""))
    print(
        f"  Каталог            : {leaf.get('parent_label')} → {leaf.get('label')}"
        f" ({'бесплатный Steam API' if categories.is_steam(leaf) else 'ИИ / шаблоны'})"
    )
    print(
        f"  Длинные видео      : {cfg.get('daily_long_hours')} ч/день (минимум), один ролик до {cfg.get('long_duration_min')} мин"
        f" · публикация: {cfg.get('publish_mode')}"
    )
    print(
        f"  Комментарии        : читать={'да' if cfg.get('comments_enabled') else 'нет'}, "
        f"отвечать={'да' if cfg.get('comments_reply') else 'нет'} (раз в {cfg.get('comments_check_min')} мин)"
    )
    print("  ИИ настраивать не нужно: бесплатный ИИ без ключа подхватится сам, иначе офлайн-шаблоны")
    print(f"  Данные: {cfg.data_dir}")
    print(f"  Диск: свободно {disk_free_gb(cfg.data_dir):.1f} ГБ (порог {cfg.get('max_disk_gb')} ГБ)")
    print("  Остановить: Ctrl+C · команда `python -m youtube_studio stop` · кнопка СТОП в панели")
    print("=" * 62, flush=True)

    stop_evt = threading.Event()

    def _handle(signum, frame):  # noqa: ARG001
        print("\nПолучен сигнал остановки — останавливаю студию…", flush=True)
        stop_evt.set()

    try:
        signal.signal(signal.SIGINT, _handle)
        signal.signal(signal.SIGTERM, _handle)
    except (ValueError, OSError):
        pass

    try:
        while not stop_evt.wait(0.5):
            pass
    finally:
        try:
            ctx.pipeline.shutdown()
        except Exception:
            pass
        try:
            server.should_exit = True
        except Exception:
            pass
        try:
            pid_path.unlink(missing_ok=True)
        except OSError:
            pass
    print("Студия остановлена. До связи!", flush=True)
    return 0


def cmd_update(args: argparse.Namespace) -> int:
    """Автообновление с GitHub: проверить / скачать / установить / перезапустить."""
    from . import updater

    if getattr(args, "restart", False):
        return updater.do_restart(args.data_dir, PROJECT_ROOT, port=getattr(args, "port", None), demo=bool(args.demo))
    check_only = bool(getattr(args, "check", False))
    st = updater.run_once(PROJECT_ROOT, args.data_dir, apply=not check_only, restart=not check_only,
                          force=bool(getattr(args, "force", False)))
    print(json.dumps({k: st.get(k) for k in ("current", "latest", "available", "applied", "restarted",
                                              "ok", "last_error")}, ensure_ascii=False, indent=2))
    return 0 if st.get("ok") else 1


def cmd_make(args: argparse.Namespace) -> int:
    """Один ролик из командной строки (без панели)."""
    _ensure_dependencies(args.no_install)
    ctx = build_context(args.data_dir, demo=args.demo)
    cfg: Config = ctx.cfg
    kind = args.kind or "shorts"
    if args.minutes and kind == "long":
        cfg.set("long_duration_min", int(args.minutes))
    catalog = str(getattr(args, "catalog", "") or "").strip()
    if catalog:
        from . import categories

        leaf = categories.resolve(catalog)
        if leaf:
            cfg.set("catalog", leaf["id"])
            if leaf.get("niche"):
                cfg.set("niche", str(leaf["niche"]))
            cfg.save()
            catalog = leaf["id"]
            print(f"Каталог: {leaf.get('parent_label')} → {leaf.get('label')}")
    print(f"Делаю ролик ({'Shorts' if kind == 'shorts' else 'длинный'}){': ' + args.title if args.title else ''}…")
    t0 = time.time()
    video_id = ctx.pipeline.produce_now(kind, args.title or "", catalog=catalog)
    v = ctx.store.get_video(video_id) or {}
    print(f"Готово за {time.time() - t0:.0f} с: {v.get('path')}")
    print(f"Статус: {v.get('status')}")
    return 0


def cmd_connect(args: argparse.Namespace) -> int:
    """Показывает, как выдать разрешения YouTube (один раз, без настройки ИИ)."""
    _ensure_dependencies(args.no_install)
    ctx = build_context(args.data_dir, demo=args.demo)
    st = ctx.yt.status()
    port = int(ctx.cfg.get("panel_port") or 8780)
    print("=" * 62)
    print("  YouTube Studio — подключение YouTube")
    print("=" * 62)
    if st.get("connected"):
        print(f"  YouTube уже подключен: {st.get('channel') or 'канал'}")
        print("  Комментарии      : " + ("можно читать и отвечать ✅" if st.get("comments_ready") else "нужно разрешение — подключите YouTube заново в панели"))
        return 0
    print(f"  Статус           : {st.get('detail') or 'не подключен'}")
    print("")
    print("  Что нужно (один раз, бесплатно):")
    print("   1) Google Cloud Console → включите YouTube Data API v3")
    print("   2) Создайте OAuth-клиент типа «ТВ и устройства с ограниченным вводом»")
    print("      (TVs and Limited Input devices) — адреса вписывать НЕ надо")
    print("   3) Скачайте JSON: студия подхватит его сама из «Загрузок»,")
    print("      либо положите в youtube-studio/client_secret.json")
    print("   4) В окне/панели нажмите «Подключить с телефона (код)», на телефоне")
    print(f"      откройте google.com/device и введите код (Wi-Fi не нужен)")
    print(f"   (для клиента «Веб-приложение» нужен redirect URI: http://localhost:{port}/oauth2callback)")
    print("")
    print("  Если у вас уже есть youtube-bot с токеном — студия подхватит его сама")
    print("  (кнопка «Подхватить токен youtube-bot» в панели). ИИ при этом настраивать не нужно.")
    print("=" * 62)
    return 0


def cmd_doctor(args: argparse.Namespace) -> int:
    _ensure_dependencies(args.no_install)
    ctx = build_context(args.data_dir, demo=args.demo)
    try:
        from . import selfcheck

        print(selfcheck.format_text(selfcheck.run_checks(ctx)))
    except Exception as exc:  # noqa: BLE001
        print(f"самопроверка не удалась ({exc.__class__.__name__}: {exc}) — печатаю окружение вручную")
    print("=" * 62)
    print("  YouTube Studio — проверка окружения")
    print("=" * 62)
    ok = True
    print(f"  Python           : {sys.version.split()[0]}")
    try:
        ff = FFmpeg(ctx.cfg.data_dir)
        print(f"  ffmpeg           : {ff.binary}")
    except Exception as exc:  # noqa: BLE001
        ok = False
        print(f"  ffmpeg           : ОШИБКА — {exc}")
    try:
        print(f"  Шрифт            : {resolve_font(True, ctx.cfg.data_dir)}")
    except Exception as exc:  # noqa: BLE001
        ok = False
        print(f"  Шрифт            : ОШИБКА — {exc}")
    for key, label in (("llm", "ИИ (сценарий)"), ("tts", "Озвучка"), ("images", "Картинки"), ("youtube", "YouTube")):
        e = ctx.runtime.engines.get(key, {})
        mark = "✓" if e.get("ready") else "—"
        print(f"  {label:16s} : {mark} {e.get('name')} — {e.get('detail')}")
    print(f"  Диск             : свободно {disk_free_gb(ctx.cfg.data_dir):.1f} ГБ (порог {ctx.cfg.get('max_disk_gb')} ГБ)")
    print(f"  Данные           : {ctx.cfg.data_dir}")
    for mod, pkg in OPTIONAL_MODULES.items():
        if importlib.util.find_spec(mod) is None:
            print(f"  (опционально) не установлен {pkg} — pip install {pkg}")
    print("=" * 62)
    print("  Итог: " + ("всё готово к работе" if ok else "есть проблемы — см. выше"))
    return 0 if ok else 1


def clear_stop_request(cfg: Config) -> None:
    """Убирает старый stop.request, оставшийся от `studio stop` при выключенной студии.

    Иначе он «повиснет» в data/ и при следующем запуске мгновенно погасит только что
    поднятый цикл: `_worker` первым делом видит файл и вызывает request_stop().
    """
    try:
        cfg.stop_file.unlink(missing_ok=True)
    except OSError:
        pass


def cmd_stop(args: argparse.Namespace) -> int:
    cfg = Config(Path(args.data_dir).resolve())
    pid_file = cfg.pid_file
    pid = 0
    if pid_file.is_file():
        try:
            pid = int(pid_file.read_text().strip())
        except ValueError:
            pid = 0
    stopped = False
    if pid and is_process_alive(pid):
        try:
            cfg.stop_file.write_text("stop", encoding="utf-8")
        except OSError:
            pass
        try:
            os.kill(pid, signal.SIGTERM)
            stopped = True
            print(f"Отправлен сигнал остановки процессу {pid}")
        except OSError as exc:
            print(f"Не удалось остановить процесс {pid}: {exc}")
    if not stopped:
        # Студия не запущена — файл stop.request не нужен: иначе он «повиснет» в data/
        # и при следующем запуске мгновенно остановит только что поднятый цикл.
        try:
            cfg.stop_file.unlink(missing_ok=True)
        except OSError:
            pass
        print("Студия не запущена (или уже остановлена).")
    return 0


def cmd_status(args: argparse.Namespace) -> int:
    cfg = Config(Path(args.data_dir).resolve())
    store = Store(cfg.db_path)
    print("YouTube Studio — состояние")
    print(f"  Данные       : {cfg.data_dir}")
    print(f"  Всего роликов: {store.count_videos()}")
    for status in ("new", "rendered", "published", "scheduled", "upload_failed", "aborted", "error"):
        print(f"    {status:14s}: {store.count_videos(status)}")
    pid_file = cfg.pid_file
    if pid_file.is_file():
        try:
            pid = int(pid_file.read_text().strip())
            print(f"  Процесс      : {pid} ({'жив' if is_process_alive(pid) else 'мёртв'})")
        except ValueError:
            pass
    else:
        print("  Процесс      : не запущен")
    url_file = cfg.data_dir / "panel_url.txt"
    if url_file.is_file():
        print(f"  Панель       : {url_file.read_text().strip()}")
    print("  Последние события:")
    for e in store.recent_events(8):
        print(f"    [{e['ts'][11:19]}] {e['stage']}: {e['message'][:110]}")
    return 0


def cmd_token(args: argparse.Namespace) -> int:
    cfg = Config(Path(args.data_dir).resolve())
    token = load_or_create_token(cfg.data_dir)
    port = int(cfg.get("panel_port") or 8780)
    base = os.getenv("STUDIO_PANEL_URL", "").strip()
    host = base.rstrip("/") if base else f"http://{lan_ip()}:{port}"
    lan_url = f"{host}/?k={token}"
    local_url = f"http://127.0.0.1:{port}/?k={token}"
    print(f"Панель на компьютере: {local_url}")
    print(f"Панель с телефона   : {lan_url}")
    _print_qr(lan_url)
    return 0


def main(argv: list[str] | None = None) -> int:
    # Если запустили системным python без venv — сами создаём .venv и перезапускаемся в нём
    try:
        from . import bootstrap

        bootstrap.reexec_in_venv(PROJECT_ROOT)
    except Exception:  # noqa: BLE001
        pass
    common = argparse.ArgumentParser(add_help=False)
    common.add_argument("--data-dir", default=str(DEFAULT_DATA_DIR), help="папка данных (по умолчанию youtube-studio/data)")
    common.add_argument("--demo", action="store_true", help="демо-режим: офлайн, голос espeak-ng и факт-карточки, без публикации")
    common.add_argument("--no-install", action="store_true", help="не ставить зависимости автоматически")

    parser = argparse.ArgumentParser(
        prog="youtube_studio",
        parents=[common],
        description="YouTube Studio — автономная генерация видео для YouTube (бесплатно, без подписок)",
    )
    sub = parser.add_subparsers(dest="cmd")

    p_run = sub.add_parser("run", parents=[common], help="запустить панель и автономный конвейер (по умолчанию)")
    p_run.add_argument("--host", default="0.0.0.0")
    p_run.add_argument("--port", type=int, default=0)
    p_run.add_argument("--once", action="store_true", help="сделать один ролик и остановиться")
    p_run.add_argument("--no-autostart", action="store_true", help="не запускать автономный цикл (только панель)")
    p_run.set_defaults(func=cmd_run, host="0.0.0.0", port=0, once=False, no_autostart=False)

    p_make = sub.add_parser("make", parents=[common], help="сделать один ролик из командной строки")
    p_make.add_argument("--kind", choices=["shorts", "long"], default="shorts")
    p_make.add_argument("--title", default="")
    p_make.add_argument("--minutes", type=int, default=0, help="длина длинного ролика в минутах")
    p_make.add_argument("--catalog", default="", help="каталог, например: video_reviews.games (Видеообзоры → Игры)")
    p_make.set_defaults(func=cmd_make, catalog="")

    p_conn = sub.add_parser("connect", parents=[common], help="как выдать разрешения YouTube (подключение)")
    p_conn.set_defaults(func=cmd_connect)

    p_doc = sub.add_parser("doctor", parents=[common], help="проверить окружение")
    p_doc.set_defaults(func=cmd_doctor)

    p_inst = sub.add_parser("install", parents=[common], help="поставить всё нужное и показать отчёт «что/сколько/куда»")
    p_inst.add_argument("--force", action="store_true", help="пересобрать отчёт (заново проверить установку)")
    p_inst.add_argument("--events", action="store_true", help="печатать события JSON (для окна установки)")
    p_inst.set_defaults(func=cmd_install, force=False, events=False)

    p_gui = sub.add_parser("gui", parents=[common], help="окно установки и запуска (как обычное ПО: шаги, прогресс, лог)")
    p_gui.add_argument("--port", type=int, default=0)
    p_gui.add_argument("--no-launch", action="store_true", help="только установить, не запускать студию")
    p_gui.add_argument("--force", action="store_true", help="пересобрать отчёт установки заново")
    p_gui.set_defaults(func=cmd_gui, port=0, no_launch=False, force=False)

    p_upd = sub.add_parser("update", parents=[common],
                           help="автообновление с GitHub: проверить, скачать, установить, перезапустить")
    p_upd.add_argument("--check", action="store_true", help="только проверить, есть ли новая версия")
    p_upd.add_argument("--force", action="store_true", help="переустановить, даже если версия та же")
    p_upd.add_argument("--restart", action="store_true", help="служебное: остановить студию и запустить заново")
    p_upd.add_argument("--port", type=int, default=0)
    p_upd.set_defaults(func=cmd_update, check=False, force=False, restart=False, port=0)

    p_stop = sub.add_parser("stop", parents=[common], help="остановить запущенную студию")
    p_stop.set_defaults(func=cmd_stop)

    p_st = sub.add_parser("status", parents=[common], help="показать состояние и статистику")
    p_st.set_defaults(func=cmd_status)

    p_tok = sub.add_parser("token", parents=[common], help="показать ссылки панели и QR-код")
    p_tok.set_defaults(func=cmd_token)

    args = parser.parse_args(argv)
    if not hasattr(args, "func"):
        # `python -m youtube_studio` без подкоманды = запуск панели и конвейера
        args.func = cmd_run
        args.host = "0.0.0.0"
        args.port = 0
        args.once = False
        args.no_autostart = False
    return int(args.func(args) or 0)


if __name__ == "__main__":
    raise SystemExit(main())
