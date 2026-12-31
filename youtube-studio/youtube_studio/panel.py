"""Веб-панель управления (мобильный интерфейс + JSON API).

Открывается с телефона по QR-коду в той же Wi-Fi сети. Доступ — по секретному
ключу в ссылке (data/panel_token.txt), без пароля и без регистрации.
"""
from __future__ import annotations

import json
import os
import secrets
import threading
import time
from pathlib import Path
from typing import Any

from fastapi import FastAPI, Request
from fastapi.responses import FileResponse, HTMLResponse, JSONResponse, RedirectResponse, Response

from . import __version__, categories
from .config import CONFIG_SPEC, Config
from .logbus import LogBus
from .pipeline import Pipeline
from .render import Renderer
from .state import Runtime
from .store import Store
from .util import atomic_write_text, disk_free_gb, ensure_dir, lan_ip, read_json

PANEL_HTML = Path(__file__).resolve().parent / "panel_ui.html"


async def _in_thread(fn, *args):
    """Тяжёлые вызовы (сеть, ИИ, загрузка на YouTube) — в отдельном потоке.

    Иначе async-обработчик FastAPI блокирует весь event loop: панель «замирает»,
    опрос состояния встаёт, а кнопка выглядит нерабочей.
    """
    import anyio

    return await anyio.to_thread.run_sync(fn, *args)


class PanelContext:
    """Всё, что нужно панели и конвейеру."""

    def __init__(self, **kwargs: Any):
        self.__dict__.update(kwargs)


# ---------------------------------------------------------------- сеть/фаервол
_FIREWALL: dict[str, str] = {}


def project_root() -> Path:
    """Папка программы (та, где лежит youtube_studio и data)."""
    return Path(__file__).resolve().parent.parent


def allow_firewall(port: int) -> str:
    """Открыть порт в брандмауэре Windows, чтобы телефон/другие устройства достучались.

    Без прав администратора netsh вернёт ошибку — тогда просто сообщаем, что нужно
    разрешить вручную (или нажать «Разрешить доступ» в окне брандмауэра).
    """
    if os.name != "nt":
        return "n/a"
    key = str(port)
    if key in _FIREWALL:
        return _FIREWALL[key]
    status = "нет прав"
    try:
        import subprocess

        rule = f"YouTube Studio {port}"
        subprocess.run(
            ["netsh", "advfirewall", "firewall", "delete", "rule", f"name={rule}"],
            capture_output=True, timeout=20,
        )
        done = subprocess.run(
            ["netsh", "advfirewall", "firewall", "add", "rule", f"name={rule}",
             "dir=in", "action=allow", "protocol=TCP", f"localport={port}"],
            capture_output=True, timeout=20,
        )
        status = "ок" if done.returncode == 0 else "нет прав"
    except Exception:  # noqa: BLE001
        status = "нет прав"
    _FIREWALL[key] = status
    return status


# ---------------------------------------------------------------- QR
def qr_ascii(data: str) -> str:
    """QR-код в терминал (полублоки)."""
    import qrcode

    qr = qrcode.QRCode(border=1, box_size=1)
    qr.add_data(data)
    qr.make(fit=True)
    m = qr.get_matrix()
    size = len(m)
    lines = []
    for y in range(0, size, 2):
        row = []
        for x in range(size):
            top = m[y][x]
            bottom = m[y + 1][x] if y + 1 < size else False
            row.append("█" if top and bottom else "▀" if top else "▄" if bottom else " ")
        lines.append("".join(row))
    return "\n".join(lines)


def qr_svg(data: str) -> str:
    import qrcode
    import qrcode.image.svg

    img = qrcode.make(data, image_factory=qrcode.image.svg.SvgPathImage, box_size=10, border=2)
    buf = img.to_string() if hasattr(img, "to_string") else None
    if buf is None:
        import io

        s = io.BytesIO()
        img.save(s)
        buf = s.getvalue()
    return buf.decode("utf-8", errors="replace") if isinstance(buf, bytes) else str(buf)


# ---------------------------------------------------------------- приложение
def create_app(ctx: PanelContext):
    app = FastAPI(title="YouTube Studio", version=__version__, docs_url=None, redoc_url=None)
    token: str = ctx.token
    cfg: Config = ctx.cfg

    def valid_token(value: str | None) -> bool:
        return bool(value) and secrets.compare_digest(value, token)

    @app.middleware("http")
    async def auth_middleware(request: Request, call_next):
        path = request.url.path
        if path in ("/health", "/oauth2callback", "/favicon.ico"):
            return await call_next(request)
        # Песочница Arena: превью-домен *.e2b.app открываем без ключа (это личный предпросмотр)
        host = (request.headers.get("host") or "").split(":")[0].lower()
        if host.endswith(".e2b.app"):
            response = await call_next(request)
            if request.cookies.get("st_token") != token:
                response.set_cookie("st_token", token, max_age=60 * 60 * 24 * 30, httponly=True, samesite="lax")
            return response
        supplied = (
            request.cookies.get("st_token")
            or request.query_params.get("k")
            or request.headers.get("X-Studio-Token")
            or ""
        )
        if not valid_token(supplied):
            if path.startswith("/api/"):
                return JSONResponse({"error": "нужен ключ доступа (?k=… из терминала или QR)"}, status_code=401)
            return HTMLResponse(
                "<meta charset='utf-8'><title>YouTube Studio — нужен ключ</title>"
                "<body style='background:#0b0e14;color:#e5e7eb;font-family:system-ui;padding:32px;max-width:760px'>"
                "<h2>Нужен ключ доступа</h2>"
                "<p>Это <b>не Google</b> и не YouTube. Это пароль самой панели студии — "
                "чтобы никто чужой не мог ею управлять.</p>"
                "<p>Открой панель правильно — одним из двух способов:</p>"
                "<ol><li>В окне студии нажми <b>«Открыть в браузере»</b> — откроется уже с ключом.</li>"
                "<li>Или вставь ключ сюда:</li></ol>"
                "<input id='k' placeholder='вставь ключ из файла panel_token.txt' "
                "style='width:100%;box-sizing:border-box;padding:10px;font-size:14px'>"
                "<button onclick=\"go()\" style=\"margin-top:8px;padding:10px 18px;font-size:14px\">Открыть панель</button>"
                "<p style='color:#9ca3af'>Ключ лежит в файле <code>youtube-studio/data/panel_token.txt</code> "
                "(в окне установки он показан в ссылке, а также на экране в виде QR-кода).</p>"
                "<script>function go(){var v=document.getElementById('k').value.trim();"
                "if(v){location.search='?k='+encodeURIComponent(v);}}</script></body>",
                status_code=401,
            )
        response = await call_next(request)
        if request.query_params.get("k") and request.cookies.get("st_token") != token:
            response.set_cookie("st_token", token, max_age=60 * 60 * 24 * 30, httponly=True, samesite="lax")
        return response

    # ------------------------------------------------------------ страницы
    @app.get("/")
    async def index():
        try:
            return HTMLResponse(PANEL_HTML.read_text(encoding="utf-8"))
        except OSError:
            return HTMLResponse(
                "<meta charset='utf-8'><body style='background:#0b0e14;color:#e5e7eb;"
                "font-family:system-ui;padding:32px'><h2>YouTube Studio</h2>"
                "<p>Не найден файл панели <code>panel_ui.html</code> — студия распакована не полностью.</p>"
                "<p>Что делать: запустите установщик ещё раз (он докачает недостающие файлы) "
                "или нажмите в панели «Обновить сейчас».</p></body>",
                status_code=500,
            )

    @app.get("/qr")
    async def qr_page():
        html = f"""<!doctype html><html lang="ru"><head><meta charset="utf-8">
<meta name="viewport" content="width=device-width,initial-scale=1"><title>QR — YouTube Studio</title>
<style>body{{background:#0b0e14;color:#e5e7eb;font-family:system-ui,sans-serif;display:flex;flex-direction:column;align-items:center;justify-content:center;min-height:100vh;margin:0;padding:24px;box-sizing:border-box}}
.card{{background:#fff;padding:16px;border-radius:18px;max-width:min(88vw,380px)}}svg{{width:100%;height:auto;display:block}}
a{{color:#7dd3fc}}code{{background:#1f2937;padding:2px 6px;border-radius:6px;word-break:break-all}}</style></head>
<body><h2 style="font-weight:600">Открыть панель на телефоне</h2>
<div class="card">{qr_svg(_panel_url(ctx))}</div>
<p style="color:#9ca3af;font-size:14px;text-align:center">Наведи камеру телефона на QR<br>или открой ссылку:</p>
<p><a id="lnk" href="{_panel_url(ctx)}">{_panel_url(ctx)}</a></p>
<p style="color:#9ca3af;font-size:13px">Телефон и компьютер должны быть в одной Wi-Fi сети.</p>
<script>if(navigator.clipboard){{navigator.clipboard.writeText(document.getElementById('lnk').href)}}</script>
</body></html>"""
        return HTMLResponse(html)

    @app.get("/health")
    async def health():
        return {"ok": True, "app": "youtube-studio", "version": __version__, "demo": bool(ctx.runtime.demo)}

    # ------------------------------------------------------------ состояние
    def _server_info() -> dict[str, Any]:
        port = int(cfg.get("panel_port") or 8780)
        ip = lan_ip()
        base = os.getenv("STUDIO_PANEL_URL", "").strip()
        lan = f"http://{ip}:{port}/?k={token}" if not base else f"{base.rstrip('/')}/?k={token}"
        local = f"http://127.0.0.1:{port}/?k={token}"
        return {"lan_ip": ip, "port": port, "lan_url": lan, "local_url": local, "qr_url": f"http://{ip}:{port}/qr?k={token}"}

    def _stats() -> dict[str, Any]:
        store: Store = ctx.store
        counts = {s: store.count_videos(s) for s in ("new", "rendered", "published", "scheduled", "upload_failed", "aborted", "error")}
        total = store.count_videos()
        kinds = store.list_videos(limit=1000)
        shorts = sum(1 for v in kinds if v.get("kind") == "shorts")
        return {
            "total": total,
            "shorts": shorts,
            "longs": total - shorts,
            **counts,
            "disk_free_gb": round(disk_free_gb(cfg.data_dir), 1),
            "disk_max_gb": int(cfg.get("max_disk_gb") or 20),
        }

    def _catalog_info() -> dict[str, Any]:
        leaf = categories.leaf_for(str(cfg.get("catalog") or ""))
        hours_today = 0.0
        try:
            hours_today = round(ctx.pipeline._long_seconds_today() / 3600.0, 2)
        except Exception:  # noqa: BLE001
            hours_today = 0.0
        return {
            "id": leaf["id"],
            "label": f"{leaf.get('parent_label')} → {leaf.get('label')}",
            "hint": str(leaf.get("niche") or ""),
            "steam": categories.is_steam(leaf),
            "kind": str(leaf.get("kind") or "facts"),
            "daily_long_hours": float(cfg.get("daily_long_hours") or 0),
            "long_duration_min": int(cfg.get("long_duration_min") or 60),
            "long_hours_today": hours_today,
        }

    def _state_payload(since: int = 0) -> dict[str, Any]:
        events = ctx.store.events_since(since, 400) if since >= 0 else ctx.store.recent_events(150)
        return {
            "state": ctx.runtime.pipeline_snapshot(),
            "engines": ctx.runtime.engine_snapshot(),
            "stats": _stats(),
            "server": _server_info(),
            "demo": bool(ctx.runtime.demo),
            "publish_mode": str(cfg.get("publish_mode") or "auto"),
            "autonomy": bool(cfg.get("autonomy")),
            "format": str(cfg.get("format") or "both"),
            "new_events": events,
            "last_event_id": ctx.store.last_event_id(),
            "now": time.time(),
            "uptime_s": int(time.time() - ctx.runtime.started_at),
            "catalog": _catalog_info(),
            "comments": ctx.store.comment_counts(),
        }

    @app.get("/api/state")
    async def api_state(since: int = -1):
        return _state_payload(since)

    @app.get("/api/logs")
    async def api_logs(limit: int = 120):
        return {"events": ctx.store.recent_events(limit)}

    @app.get("/api/selfcheck")
    async def api_selfcheck():
        """«Проверить всё»: самопроверка студии (окружение, голос, ffmpeg, каталоги, настройки…)."""
        import anyio

        from . import selfcheck

        report = await anyio.to_thread.run_sync(lambda: selfcheck.run_checks(ctx))
        return report

    @app.get("/api/update")
    async def api_update():
        """Автообновление: что установлено, что есть на GitHub, когда проверяли."""
        from . import updater

        st = updater.load_status(cfg.data_dir)
        # «current» — это версия запущенного процесса, а не то, что было записано при прошлой проверке
        st["current"] = __version__
        st.setdefault("checked_at", "")
        st.setdefault("latest", None)
        st.setdefault("available", False)
        st.setdefault("last_error", "")
        st.setdefault("repo", updater.repo())
        return st

    @app.post("/api/update")
    async def api_update_now(request: Request):
        """Проверить и обновить: скачать архив, установить, перезапустить студию — в фоне."""
        from . import updater

        try:
            body = await request.json()
        except Exception:  # noqa: BLE001
            body = {}
        check_only = bool((body or {}).get("check"))
        force = bool((body or {}).get("force"))

        def _work() -> None:
            try:
                updater.run_once(Path(__file__).resolve().parent.parent, cfg.data_dir, bus=ctx.bus,
                                 apply=not check_only, restart=not check_only, force=force)
            except Exception as exc:  # noqa: BLE001
                ctx.bus.error("update", f"обновление не удалось: {exc.__class__.__name__}: {exc}")

        threading.Thread(target=_work, name="update-now", daemon=True).start()
        return {"ok": True, "started": True, "check_only": check_only}

    @app.get("/api/install")
    async def api_install():
        from . import bootstrap

        report = bootstrap.load_report(cfg.data_dir)
        return {"has_report": bool(report), "report": report}

    @app.post("/api/install/check")
    async def api_install_check():
        """Перепроверить установку (венв/пакеты/голоса) и обновить отчёт «что/сколько/куда»."""
        import anyio

        from . import bootstrap

        root = Path(__file__).resolve().parent.parent
        # короткий таймаут на голоса Piper: кнопка в панели не должна «висеть» по 10 минут
        report = await anyio.to_thread.run_sync(
            lambda: bootstrap.ensure_ready(root, cfg.data_dir, quiet=True, force=True, piper_timeout=90.0)
        )
        return {"ok": True, "report": report}

    @app.get("/api/money")
    async def api_money():
        """Трекер дохода: куда кладём заработанное и как вывести на свой счёт."""
        yt = ctx.yt.status()
        return {
            "money": ctx.store.money_total(),
            "youtube": {"connected": bool(yt.get("connected")), "detail": yt.get("detail") or ""},
            "payout": {
                "where": "Google AdSense (YouTube Partner Program) → ваш банковский счёт",
                "steps": [
                    "Канал должен быть принят в YouTube Partner Program: 1000 подписчиков и 4000 часов просмотра (или 10 млн просмотров Shorts за 90 дней).",
                    "В панели YouTube Studio: «Монетизация» → принять условия → создать или привязать аккаунт Google AdSense.",
                    "В AdSense: «Платежи» → способы оплаты → добавить банковский счёт и пройти проверку адреса и налогов.",
                    "Выплаты приходят раз в месяц, если накопилось больше порога (обычно от 100 $).",
                ],
                "note": "Студия не выводит деньги сама: выплаты идут через ваш собственный аккаунт AdSense и ваш банк. Здесь вы отмечаете полученные выплаты, чтобы видеть итог.",
            },
        }

    @app.post("/api/money")
    async def api_money_add(request: Request):
        body = await request.json()
        try:
            amount = float(body.get("amount") or 0)
        except (TypeError, ValueError):
            amount = 0.0
        if amount <= 0:
            return {"ok": False, "error": "сумма должна быть больше нуля"}
        total = ctx.store.add_money(amount, str(body.get("note") or ""))
        ctx.bus.info("деньги", f"доход +{amount:.2f} ({body.get('note') or 'выплата'}), всего {total['total']:.2f}")
        return {"ok": True, "money": total}

    @app.get("/api/config")
    async def api_config():
        meta = cfg.public_metadata()
        return {
            "fields": meta["fields"],
            "engines": ctx.runtime.engine_snapshot(),
            "youtube": ctx.yt.status(),
            "server": _server_info(),
            "demo": bool(ctx.runtime.demo),
        }

    @app.post("/api/config")
    async def api_config_save(request: Request):
        body = await request.json()
        changed = []
        for key, value in (body or {}).items():
            if key not in CONFIG_SPEC:
                continue
            old = cfg.get(key)
            cfg.set(key, value)
            if str(cfg.get(key)) != str(old):
                changed.append(key)
        cfg.save()
        if changed:
            ctx.bus.info("настройки", "изменено: " + ", ".join(changed))
            # Горячее применение движков
            if any(k.startswith("llm_") for k in changed):
                ctx.llm.detect()
                ctx.runtime.set_engine("llm", _llm_name(ctx.llm), ctx.llm.backend != "template", ctx.llm.detail)
                ctx.bus.info("настройки", f"ИИ: {ctx.llm.info()['detail']}")
            if any(k.startswith("tts_") for k in changed):
                ctx.tts.detect()
                ctx.runtime.set_engine("tts", _tts_name(ctx.tts), ctx.tts.engine != "none", ctx.tts.detail)
                ctx.bus.info("настройки", f"Озвучка: {ctx.tts.detail}")
            if any(k.startswith("visual_") or k == "music" for k in changed):
                _refresh_images(ctx)
            if any(k.startswith("youtube_") or k == "yt_token_file" for k in changed):
                _refresh_youtube(ctx)
        return {"ok": True, "changed": changed, "config": (await api_config())}

    # ------------------------------------------------------------ управление
    @app.post("/api/control")
    async def api_control(request: Request):
        body = await request.json()
        action = str(body.get("action") or "")
        pipeline: Pipeline = ctx.pipeline
        if action in ("start", "resume"):
            cfg.set("autonomy", True)
            cfg.save()
            pipeline.ensure_started()
            ctx.bus.info("панель", "запуск с телефона/панели")
            return {"ok": True, "action": action}
        if action in ("stop", "pause"):
            pipeline.request_stop()
            return {"ok": True, "action": action}
        if action == "produce":
            kind = str(body.get("kind") or "") or None
            title = str(body.get("title") or "").strip()[:110]
            catalog = str(body.get("catalog") or "").strip()
            pipeline.request_once(kind=kind, title=title, catalog=catalog)
            ctx.bus.info("панель", f"запрошен ролик{': ' + title if title else ''}{' (' + catalog + ')' if catalog else ''}")
            return {"ok": True, "action": action}
        if action == "retry_uploads":
            n = await _in_thread(pipeline.retry_now)
            return {"ok": True, "retried": n}
        if action == "shutdown":
            pipeline.request_stop()
            ctx.bus.info("панель", "выключение по кнопке…")

            def _exit_later():
                time.sleep(1.2)
                try:
                    pipeline.shutdown()
                except Exception:
                    pass
                os._exit(0)

            threading.Thread(target=_exit_later, daemon=True).start()
            return {"ok": True, "action": action, "shutting_down": True}
        return JSONResponse({"error": f"неизвестное действие: {action}"}, status_code=400)

    # ------------------------------------------------------------ видео
    @app.get("/api/videos")
    async def api_videos(limit: int = 60):
        videos = ctx.store.list_videos(limit=limit)
        return {"videos": videos}

    @app.post("/api/videos/{video_id}/delete")
    async def api_video_delete(video_id: int):
        ctx.store.delete_video(video_id)
        ctx.bus.info("панель", f"ролик #{video_id} удалён")
        return {"ok": True}

    @app.post("/api/videos/{video_id}/reupload")
    async def api_video_reupload(video_id: int):
        ok = await _in_thread(ctx.pipeline.retry_video, video_id)
        return {"ok": ok}

    @app.get("/api/video/{video_id}/file")
    async def api_video_file(video_id: int):
        v = ctx.store.get_video(video_id)
        if not v or not v.get("path") or not Path(v["path"]).is_file():
            return JSONResponse({"error": "файл не найден"}, status_code=404)
        return FileResponse(v["path"], media_type="video/mp4", filename=Path(v["path"]).name)

    @app.get("/api/video/{video_id}/thumb")
    async def api_video_thumb(video_id: int):
        v = ctx.store.get_video(video_id)
        if not v or not v.get("thumb") or not Path(v["thumb"]).is_file():
            return Response(status_code=404)
        return FileResponse(v["thumb"], media_type="image/jpeg")

    # ------------------------------------------------------------ каталоги
    @app.get("/api/catalogs")
    async def api_catalogs():
        current = categories.leaf_for(str(cfg.get("catalog") or ""))
        return {
            "tree": categories.tree(current["id"]),
            "current": _catalog_info(),
        }

    @app.post("/api/catalog/select")
    async def api_catalog_select(request: Request):
        body = await request.json()
        leaf = categories.resolve(str(body.get("id") or ""))
        if not leaf:
            return JSONResponse({"error": "каталог не найден"}, status_code=404)
        cfg.set("catalog", leaf["id"])
        if body.get("apply_niche", True):
            hint = str(leaf.get("niche") or "")
            if hint and (not str(cfg.get("niche") or "").strip() or body.get("apply_niche") is True):
                cfg.set("niche", hint)
        if leaf.get("yt_category"):
            cfg.set("youtube_category", int(leaf["yt_category"]))
        cfg.save()
        label = f"{leaf.get('parent_label')} → {leaf.get('label')}"
        ctx.bus.ok("каталог", f"выбран каталог: {label}")
        return {"ok": True, "catalog": leaf["id"], "label": label, "info": _catalog_info()}

    @app.post("/api/catalog/make")
    async def api_catalog_make(request: Request):
        body = await request.json()
        leaf = categories.resolve(str(body.get("id") or cfg.get("catalog") or ""))
        if not leaf:
            return JSONResponse({"error": "каталог не найден"}, status_code=404)
        cfg.set("catalog", leaf["id"])
        if body.get("apply_niche", True) and leaf.get("niche"):
            cfg.set("niche", str(leaf["niche"]))
        if leaf.get("yt_category"):
            cfg.set("youtube_category", int(leaf["yt_category"]))
        cfg.save()
        kind = str(body.get("kind") or "")
        if kind not in ("shorts", "long"):
            kind = ctx.pipeline._choose_kind()
        ctx.pipeline.request_once(kind=kind, catalog=leaf["id"])
        ctx.bus.info("каталог", f"сделать сейчас: {leaf.get('parent_label')} → {leaf.get('label')} ({kind})")
        return {"ok": True, "catalog": leaf["id"], "kind": kind}

    # ------------------------------------------------------------ комментарии
    def _comments_ctx() -> Any:
        return getattr(ctx, "comments", None)

    @app.get("/api/comments")
    async def api_comments(limit: int = 60, status: str = ""):
        items = ctx.store.list_comments(limit=limit, status=status or None)
        yt_status: dict[str, Any] = {}
        try:
            yt_status = ctx.yt.status()
        except Exception:  # noqa: BLE001
            yt_status = {}
        return {
            "comments": items,
            "counts": ctx.store.comment_counts(),
            "settings": {
                "enabled": bool(cfg.get("comments_enabled")),
                "reply": bool(cfg.get("comments_reply")),
                "tone": str(cfg.get("comments_reply_tone") or ""),
                "check_min": int(cfg.get("comments_check_min") or 30),
            },
            "yt": {"connected": bool(yt_status.get("connected")), "comments_ready": bool(yt_status.get("comments_ready")),
                   "channel": str(yt_status.get("channel") or "")},
        }

    @app.post("/api/comments/{comment_id}/reply")
    async def api_comment_reply(comment_id: int, request: Request):
        body = await request.json()
        text = str(body.get("text") or "").strip()
        worker = _comments_ctx()
        ok = bool(await _in_thread(worker.reply_to, comment_id, text)) if worker else False
        return {"ok": ok, "counts": ctx.store.comment_counts(), "comments": ctx.store.list_comments(limit=60)}

    @app.post("/api/comments/{comment_id}/skip")
    async def api_comment_skip(comment_id: int):
        ctx.store.update_comment(comment_id, status="skipped")
        return {"ok": True, "counts": ctx.store.comment_counts(), "comments": ctx.store.list_comments(limit=60)}

    @app.post("/api/comments/check")
    async def api_comments_check():
        worker = _comments_ctx()
        stats = await _in_thread(worker.tick) if worker else {}
        return {
            "ok": True,
            "stats": stats,
            "counts": ctx.store.comment_counts(),
            "comments": ctx.store.list_comments(limit=60),
        }

    @app.post("/api/comments/reply_all")
    async def api_comments_reply_all():
        worker = _comments_ctx()
        replied = 0
        if worker:
            stats = await _in_thread(worker.tick)
            replied = int(stats.get("replied") or 0)
        return {"ok": True, "replied": replied, "counts": ctx.store.comment_counts(), "comments": ctx.store.list_comments(limit=60)}

    # ------------------------------------------------------------ YouTube
    @app.get("/api/youtube/status")
    async def api_yt_status():
        st = await _in_thread(ctx.yt.status)
        recent = []
        if st.get("connected"):
            try:
                recent = await _in_thread(ctx.yt.recent_uploads, 8)
            except Exception:
                recent = []
        return {"status": st, "recent": recent}

    @app.post("/api/youtube/connect")
    async def api_yt_connect(request: Request):
        """Ссылка для входа в Google. host="lan" — чтобы подтвердить вход с телефона."""
        try:
            body = await request.json()
        except Exception:  # noqa: BLE001
            body = {}
        host = str((body or {}).get("host") or "localhost").strip()
        if host == "lan":
            host = lan_ip()
        port = int(ctx.cfg.get("panel_port") or 8780)
        uris = [f"http://localhost:{port}/oauth2callback", f"http://{lan_ip()}:{port}/oauth2callback"]
        try:
            url, state = ctx.yt.connect_url(host=host)
            return {"ok": True, "url": url, "state": state, "host": host, "redirect_uris": uris,
                    "console_url": "https://console.cloud.google.com/apis/credentials"}
        except Exception as exc:  # noqa: BLE001
            return JSONResponse({"ok": False, "error": str(exc), "redirect_uris": uris,
                                 "console_url": "https://console.cloud.google.com/apis/credentials"},
                                status_code=400)

    @app.post("/api/youtube/device/start")
    async def api_yt_device_start():
        """Вход по коду: Google даёт код, пользователь вводит его на телефоне."""
        try:
            info = await _in_thread(ctx.yt.device_start)
        except Exception as exc:  # noqa: BLE001
            return JSONResponse({"ok": False, "error": str(exc)}, status_code=400)
        out = dict(info)
        out["ok"] = True
        out["qr"] = f"{info.get('verification_url') or 'https://www.google.com/device'}?user_code={info.get('user_code') or ''}"
        return out

    @app.post("/api/youtube/device/poll")
    async def api_yt_device_poll(request: Request):
        """Проверяет, подтвердил ли пользователь вход на телефоне."""
        try:
            body = await request.json()
        except Exception:  # noqa: BLE001
            body = {}
        code = str((body or {}).get("device_code") or "")
        if not code:
            return JSONResponse({"ok": False, "status": "error", "error": "нет device_code"}, status_code=400)
        res = await _in_thread(ctx.yt.device_poll, code)
        if isinstance(res, dict) and res.get("status") == "ok":
            _refresh_youtube(ctx)
        return res if isinstance(res, dict) else {"status": "error", "error": "пустой ответ"}

    @app.post("/api/youtube/borrow")
    async def api_yt_borrow():
        ok = await _in_thread(ctx.yt._try_borrow_token)
        _refresh_youtube(ctx)
        return {"ok": ok, "status": ctx.yt.status()}

    @app.post("/api/youtube/disconnect")
    async def api_yt_disconnect():
        ctx.yt.disconnect()
        _refresh_youtube(ctx)
        return {"ok": True}

    @app.get("/oauth2callback")
    async def oauth_callback(request: Request):
        code = request.query_params.get("code")
        state = request.query_params.get("state")
        err = request.query_params.get("error")
        target = f"/?k={token}&yt={'err' if err or not code else 'ok'}"
        if err or not code or not state:
            return RedirectResponse(target, status_code=303)
        try:
            ctx.yt.finish_flow(state, code)
            _refresh_youtube(ctx)
        except Exception as exc:  # noqa: BLE001
            ctx.bus.err("youtube", f"ошибка подключения: {exc}")
            target = f"/?k={token}&yt=err"
        return RedirectResponse(target, status_code=303)

    # ------------------------------------------------------------ проверка озвучки
    @app.post("/api/tts/selftest")
    async def api_tts_selftest():
        """Озвучка реально работает? Синтезируем фразу и смотрим, что звук не тишина."""
        tts = getattr(ctx, "tts", None)
        if tts is None:
            return {"ok": False, "error": "нет движка озвучки"}
        # синтез (и detect, который может качать голос) — в отдельном потоке:
        # иначе панель «замирает» на всё время проверки
        return await _in_thread(_tts_selftest, ctx, tts)

    @app.post("/api/tts/voice")
    async def api_tts_voice(request: Request):
        """Скачать выбранный русский голос Piper: HF → hf-mirror.com → архив GitHub."""
        try:
            body = await request.json()
        except Exception:  # noqa: BLE001
            body = {}
        tts = getattr(ctx, "tts", None)
        if tts is None:
            return {"ok": False, "error": "нет движка озвучки"}
        from .tts import PIPER_VOICES

        voice = str((body or {}).get("voice") or "").strip()
        if voice not in PIPER_VOICES:
            return JSONResponse({"ok": False, "error": f"неизвестный голос: {voice}"}, status_code=400)
        # скачивание голоса (~60 МБ) и detect() — в отдельном потоке, иначе панель
        # не отвечает, пока качается модель
        return await _in_thread(_tts_pick_voice, ctx, tts, voice)

    @app.post("/api/youtube/secrets")
    async def api_yt_secrets(request: Request):
        """Принять client_secret.json — текстом из буфера или файлом с диска."""
        try:
            body = await request.json()
        except Exception:  # noqa: BLE001
            body = {}
        raw = str((body or {}).get("json") or "").strip()
        path = str((body or {}).get("path") or "").strip()
        if not raw and path:
            try:
                raw = Path(path).read_text(encoding="utf-8", errors="replace")
            except OSError as exc:
                return JSONResponse({"ok": False, "error": f"не прочитать файл: {exc}"}, status_code=400)
        if not raw:
            return JSONResponse({"ok": False, "error": "пусто — вставь JSON"}, status_code=400)
        try:
            data = json.loads(raw)
        except Exception as exc:  # noqa: BLE001
            return JSONResponse({"ok": False, "error": f"это не JSON: {exc}"}, status_code=400)
        client = data.get("web") or data.get("installed")
        if not isinstance(client, dict) or not client.get("client_id"):
            return JSONResponse({"ok": False, "error": "в JSON нет client_id — нужен файл "
                                                        "«Идентификатор клиента OAuth»"}, status_code=400)
        target = project_root() / "client_secret.json"
        try:
            target.write_text(json.dumps(data, ensure_ascii=False, indent=2), encoding="utf-8")
        except OSError as exc:
            return JSONResponse({"ok": False, "error": f"не записать файл: {exc}"}, status_code=400)
        port = int(ctx.cfg.get("panel_port") or 8780)
        uris = [f"http://localhost:{port}/oauth2callback", f"http://{lan_ip()}:{port}/oauth2callback"]
        try:
            ctx.bus.ok("youtube", f"client_secret.json сохранён ({client.get('client_id')})")
        except Exception:  # noqa: BLE001
            pass
        return {"ok": True, "path": str(target), "client_id": str(client.get("client_id")),
                "redirect_uris": uris}

    @app.get("/api/youtube/secrets/find")
    async def api_yt_secrets_find():
        """Ищет скачанный из Google client_secret.json в папке «Загрузки»."""
        home = Path(os.environ.get("USERPROFILE") or Path.home())
        found: list[dict[str, Any]] = []
        seen: set[str] = set()
        for folder in (home / "Downloads", home / "Загрузки"):
            try:
                files = [p for p in folder.glob("*.json") if p.is_file()]
            except OSError:
                continue
            files.sort(key=lambda x: x.stat().st_mtime, reverse=True)
            for path in files[:40]:
                key = str(path).lower()
                if key in seen:
                    continue
                seen.add(key)
                try:
                    if path.stat().st_size > 200_000:
                        continue
                    data = json.loads(path.read_text(encoding="utf-8", errors="replace"))
                except Exception:  # noqa: BLE001
                    continue
                client = data.get("web") or data.get("installed")
                if not isinstance(client, dict) or not client.get("client_id"):
                    continue
                found.append({"path": str(path), "name": path.name,
                              "client_id": str(client.get("client_id")),
                              "type": "web" if "web" in data else "installed",
                              "mtime": int(path.stat().st_mtime)})
        found.sort(key=lambda c: c["mtime"], reverse=True)
        return {"ok": True, "found": found[:5]}

    @app.get("/api/youtube/guide")
    async def api_yt_guide():
        """Что нужно сделать, чтобы подключить канал (файл, адреса, фаервол)."""
        secrets = ctx.cfg.yt_client_secrets_path
        port = int(ctx.cfg.get("panel_port") or 8780)
        host = lan_ip()
        uris = [f"http://localhost:{port}/oauth2callback", f"http://{host}:{port}/oauth2callback"]
        return {
            "ok": True,
            "secrets": {"found": secrets.is_file(), "path": str(secrets)},
            "redirect_uris": uris,
            "host": host,
            "port": port,
            "token_saved": bool(ctx.cfg.yt_token_path.is_file()),
            "project_dir": str(project_root()),
            "console_url": "https://console.cloud.google.com/apis/credentials",
            "firewall": allow_firewall(port),
        }

    @app.post("/api/youtube/finish_text")
    async def api_yt_finish_text(request: Request):
        """Завершить вход по адресу, на который Google перенаправил телефон.

        Если телефон не смог достучаться до компьютера (фаервол/другая сеть),
        Google всё равно показывает адрес вида ...?code=...&state=... — его можно
        вставить сюда, и студия сама заберёт код.
        """
        from urllib.parse import parse_qs, urlparse

        try:
            body = await request.json()
        except Exception:  # noqa: BLE001
            body = {}
        raw = str((body or {}).get("url") or "").strip()
        if not raw:
            return JSONResponse({"ok": False, "error": "пусто — вставьте адрес"}, status_code=400)
        query = urlparse(raw).query or raw.split("?", 1)[-1]
        params = parse_qs(query)
        code = (params.get("code") or [""])[0]
        state = (params.get("state") or [""])[0]
        if not code or not state:
            return JSONResponse({"ok": False, "error": "в адресе нет code=… и state=…"}, status_code=400)
        try:
            # обмен кода на токен — сетевой вызов, в отдельном потоке
            await _in_thread(ctx.yt.finish_flow, state, code)
            await _in_thread(_refresh_youtube, ctx)
        except Exception as exc:  # noqa: BLE001
            ctx.bus.err("youtube", f"вход по коду: {exc}")
            return JSONResponse({"ok": False, "error": str(exc)}, status_code=400)
        ctx.bus.ok("youtube", "YouTube подключён по коду из телефона")
        return {"ok": True, "detail": "YouTube подключён"}

    @app.get("/api/qr")
    async def api_qr():
        url = _panel_url(ctx)
        return {"url": url, "svg": qr_svg(url)}

    @app.get("/api/qr.svg")
    async def api_qr_svg(url: str = ""):
        """QR-картинка (SVG) для произвольного адреса — например, ссылки входа в Google."""
        target = str(url or "").strip() or _panel_url(ctx)
        try:
            return Response(qr_svg(target), media_type="image/svg+xml")
        except Exception as exc:  # noqa: BLE001
            return JSONResponse({"ok": False, "error": str(exc)}, status_code=500)

    return app


def _tts_selftest(ctx: PanelContext, tts: Any) -> dict[str, Any]:
    """Синтез тестовой фразы и проверка, что звук не тишина (выполняется в потоке)."""
    try:
        tts.detect()
        info = tts.info()
        path = Path(ctx.cfg.data_dir) / "tts" / "selftest.wav"
        secs = float(tts.synth("Проверка голоса: YouTube Studio на связи.", path))
        size = path.stat().st_size if path.is_file() else 0
        peak = _wav_peak(path)
        ok = bool(info.get("ready")) and peak > 0.02 and secs > 0.4
        return {"ok": ok, "engine": info.get("engine"), "voice": info.get("voice"),
                "detail": info.get("detail"), "seconds": round(secs, 2), "bytes": size,
                "peak": round(peak, 3), "silent": peak <= 0.02}
    except Exception as exc:  # noqa: BLE001
        return {"ok": False, "error": str(exc), "engine": getattr(tts, "engine", "")}


def _tts_pick_voice(ctx: PanelContext, tts: Any, voice: str) -> dict[str, Any]:
    """Выбрать и скачать голос Piper (выполняется в потоке: скачивание ~60 МБ)."""
    # выбранный голос должен реально использоваться: ставим движок piper,
    # а если голос не скачается — detect() сам откатится на edge/espeak.
    ctx.cfg.set("tts_voice", voice)
    ctx.cfg.set("tts_engine", "piper")
    ctx.cfg.save()
    tts._download_attempted = False
    info = tts.detect()
    try:
        ctx.runtime.set_engine("tts", _tts_name(tts), tts.engine != "none", tts.detail)
        ctx.bus.info("озвучка", f"голос {voice}: {tts.detail}")
    except Exception:  # noqa: BLE001
        pass
    return {"ok": bool(info.get("ready")), "voice": voice, **info}


def _wav_peak(path: Path) -> float:
    """Максимальная амплитуда WAV (0..1): 0 — тишина."""
    try:
        import array
        import wave

        with wave.open(str(path), "rb") as wf:
            raw = wf.readframes(wf.getnframes())
        if not raw:
            return 0.0
        samples = array.array("h")
        samples.frombytes(raw[: len(raw) // 2 * 2])
        return max(abs(v) for v in samples) / 32768.0 if samples else 0.0
    except Exception:  # noqa: BLE001
        return 0.0


def _panel_url(ctx: PanelContext) -> str:
    cfg: Config = ctx.cfg
    port = int(cfg.get("panel_port") or 8780)
    base = os.getenv("STUDIO_PANEL_URL", "").strip()
    host = base.rstrip("/") if base else f"http://{lan_ip()}:{port}"
    return f"{host}/?k={ctx.token}"


def _llm_name(llm: Any) -> str:
    if llm.backend == "ollama":
        return f"Ollama · {llm.model}"
    if llm.backend == "openai":
        return f"API · {llm.model}"
    return "шаблоны (офлайн)"


def _tts_name(tts: Any) -> str:
    if tts.engine == "piper":
        return f"Piper · {tts.voice}"
    if tts.engine == "edge":
        return f"edge-tts · {tts.voice}"
    if tts.engine == "espeak":
        return f"espeak-ng · {tts.voice}"
    return "немой + субтитры"


def _refresh_images(ctx: PanelContext) -> None:
    info = ctx.images.detect()
    ctx.runtime.set_engine("images", "ИИ-иллюстрации" if info["ready"] else "факт-карточки (локально)", info["ready"], info["detail"])


def find_downloaded_secret() -> dict[str, Any] | None:
    """Ищет в «Загрузках» файл, похожий на client_secret.json из Google."""
    home = Path(os.environ.get("USERPROFILE") or Path.home())
    seen: set[str] = set()
    for folder in (home / "Downloads", home / "Загрузки"):
        try:
            files = sorted((p for p in folder.glob("*.json") if p.is_file()),
                           key=lambda x: x.stat().st_mtime, reverse=True)
        except OSError:
            continue
        for path in files[:40]:
            key = str(path).lower()
            if key in seen:
                continue
            seen.add(key)
            try:
                if path.stat().st_size > 200_000:
                    continue
                data = json.loads(path.read_text(encoding="utf-8", errors="replace"))
            except Exception:  # noqa: BLE001
                continue
            client = data.get("installed") or data.get("web")
            if isinstance(client, dict) and client.get("client_id"):
                return {"path": str(path), "name": path.name, "client_id": str(client.get("client_id")),
                        "type": "installed" if "installed" in data else "web"}
    return None


def start_secret_watcher(ctx: PanelContext) -> None:
    """Фон: как только Google-JSON появился в «Загрузках» — сам кладём его в программу."""
    if os.environ.get("STUDIO_YT_WATCH", "1") == "0":
        return

    def loop() -> None:
        target = project_root() / "client_secret.json"
        while True:
            time.sleep(6)
            try:
                if target.is_file():
                    continue
                found = find_downloaded_secret()
                if not found:
                    continue
                data = json.loads(Path(found["path"]).read_text(encoding="utf-8", errors="replace"))
                target.write_text(json.dumps(data, ensure_ascii=False, indent=2), encoding="utf-8")
                try:
                    ctx.bus.ok("youtube", f"подхвачен {found['name']} из «Загрузок» — client_secret.json готов")
                except Exception:  # noqa: BLE001
                    pass
            except Exception:  # noqa: BLE001
                continue

    threading.Thread(target=loop, name="yt-secret-watch", daemon=True).start()


def _refresh_youtube(ctx: PanelContext) -> None:
    st = ctx.yt.status()
    ctx.runtime.set_engine("youtube", "YouTube подключен" if st.get("connected") else "YouTube не подключен", bool(st.get("connected")), st.get("detail") or "")


# ---------------------------------------------------------------- запуск сервера
def load_or_create_token(data_dir: Path) -> str:
    path = ensure_dir(data_dir) / "panel_token.txt"
    if path.is_file():
        value = path.read_text(encoding="utf-8").strip()
        if len(value) >= 16:
            return value
    value = secrets.token_urlsafe(24)
    atomic_write_text(path, value, mode=0o600)
    return value


def start_server(ctx: PanelContext, host: str = "0.0.0.0", port: int | None = None) -> Any:
    """Запускает uvicorn в фоновом потоке. Возвращает объект сервера.

    Если порт занят (старый экземпляр студии ещё висит), берём следующий свободный:
    иначе новый процесс умирал с WinError 10048, а панель продолжал отдавать старый код.
    Фактический порт лежит в server.config.port.
    """
    import socket

    import uvicorn

    start_secret_watcher(ctx)
    app = create_app(ctx)
    base = int(port or ctx.cfg.get("panel_port") or 8780)
    server = None
    for chosen in range(base, base + 12):
        config = uvicorn.Config(app, host=host, port=chosen, log_level="warning", access_log=False)
        candidate = uvicorn.Server(config)
        thread = threading.Thread(target=candidate.run, name="panel", daemon=True)
        thread.start()
        # uvicorn ставит started=True только после успешного bind; при занятом порте
        # поток завершается с ошибкой и started остаётся False.
        deadline = time.time() + 10
        while time.time() < deadline and not candidate.started and thread.is_alive():
            time.sleep(0.05)
        if candidate.started:
            server = candidate
            break
    if server is None:
        # все порты подряд заняты — отдаём последний, пусть упадёт с понятной ошибкой
        server = uvicorn.Server(uvicorn.Config(app, host=host, port=base, log_level="warning", access_log=False))
        threading.Thread(target=server.run, name="panel", daemon=True).start()
    # чтобы телефон/другие устройства в той же Wi-Fi достучались до панели
    # (нужно и для входа в Google с телефона: callback приходит на этот порт)
    try:
        allow_firewall(int(server.config.port))
    except Exception:  # noqa: BLE001
        pass
    return server