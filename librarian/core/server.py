"""Мини-HTTP-сервер для UI: только stdlib, только localhost, с токеном сессии.

Любая страница в интернете, открытая в браузере, не сможет командовать агентом:
- сервер слушает 127.0.0.1;
- все POST требуют заголовок X-Librarian-Token, который UI получает при загрузке;
- Origin допускается только собственный;
- максимум 1 МБ данных на запрос.
"""

from __future__ import annotations

import json
import mimetypes
import os
import secrets
import threading
from http.server import BaseHTTPRequestHandler, ThreadingHTTPServer
from pathlib import Path
from typing import Any, Callable

from . import __version__
from urllib.parse import urlparse

MAX_BODY = 1 << 20
ALLOWED_STATIC = {".html", ".css", ".js", ".svg", ".png", ".ico", ".woff2", ".webmanifest"}


class _Handler(BaseHTTPRequestHandler):
    server_version = "LibrarianUI/1.0"
    protocol_version = "HTTP/1.1"

    # навешивается фабрикой
    app: "AppServer" = None  # type: ignore

    def log_message(self, fmt: str, *args: Any) -> None:  # тишина в консоли
        return

    # ---------- helpers ----------

    def _send(self, code: int, body: bytes, ctype: str = "application/json; charset=utf-8") -> None:
        self.send_response(code)
        self.send_header("Content-Type", ctype)
        self.send_header("Content-Length", str(len(body)))
        self.send_header("Cache-Control", "no-store")
        self.send_header("X-Content-Type-Options", "nosniff")
        self.end_headers()
        try:
            self.wfile.write(body)
        except (BrokenPipeError, ConnectionResetError):
            pass

    def _json(self, data: Any, code: int = 200) -> None:
        self._send(code, json.dumps(data, ensure_ascii=False).encode("utf-8"))

    def _origin_ok(self) -> bool:
        origin = self.headers.get("Origin")
        if not origin:
            return True
        if origin in self.app.allowed_origins:
            return True
        return any(origin.endswith(suffix) for suffix in self.app.allowed_origin_suffixes)

    def _token_ok(self) -> bool:
        token = self.headers.get("X-Librarian-Token") or ""
        return secrets.compare_digest(token, self.app.token)

    def _read_json(self) -> dict:
        length = int(self.headers.get("Content-Length") or 0)
        if length <= 0:
            return {}
        if length > MAX_BODY:
            raise ValueError("слишком большой запрос")
        raw = self.rfile.read(length)
        data = json.loads(raw.decode("utf-8"))
        return data if isinstance(data, dict) else {}

    # ---------- routes ----------

    def do_GET(self) -> None:  # noqa: N802
        path = urlparse(self.path).path
        if path == "/api/bootstrap":
            return self._json({
                "token": self.app.token,
                "version": __version__,
                "data_dir": str(self.app.data_dir),
                "config": self.app.agent.config.public_dict(),
                "status": self.app.agent.status(),
                "greeting": self.app.greeting(),
            })
        if path == "/api/status":
            return self._json(self.app.agent.status())
        if path == "/api/brain":
            return self._json(self.app.brain_status())
        if path == "/api/models":
            return self._json({
                "models": self.app.agent.models_status(),
                "last_model": self.app.agent.last_model,
                "last_task": self.app.agent.last_task,
            })
        if path.startswith("/api/page/"):
            page_id = path.rsplit("/", 1)[-1]
            try:
                meta = next((p for p in self.app.agent.library.pages if p.id == page_id), None)
                if meta is None:
                    return self._json({"error": "нет страницы"}, 404)
                return self._json({
                    "meta": meta.__dict__,
                    "content": self.app.agent.library.read_page(page_id),
                })
            except Exception as exc:
                return self._json({"error": str(exc)}, 404)
        return self._static(path)

    def do_POST(self) -> None:  # noqa: N802
        if not self._origin_ok():
            return self._json({"error": "чужой Origin"}, 403)
        if not self._token_ok():
            return self._json({"error": "нужен токен сессии"}, 403)
        path = urlparse(self.path).path
        try:
            payload = self._read_json()
        except Exception as exc:
            return self._json({"error": str(exc)}, 400)

        try:
            if path == "/api/chat":
                return self._json(self.app.agent.handle(str(payload.get("message", ""))))
            if path == "/api/memory/search":
                query = str(payload.get("query", ""))
                hits = self.app.agent.library.search(query, kind=str(payload.get("kind", "")), limit=30)
                return self._json({"pages": [h.__dict__ for h in hits]})
            if path == "/api/memory/write":
                page = self.app.agent.library.write_page(
                    title=str(payload.get("title", "")),
                    content=str(payload.get("content", "")),
                    kind=str(payload.get("kind", "note")),
                    tags=[str(t) for t in payload.get("tags", [])],
                )
                self.app.agent.auditor.record("memory", "новая страница: " + page.title)
                return self._json({"page": page.__dict__})
            if path == "/api/memory/forget":
                ok = self.app.agent.library.forget(str(payload.get("id", "")))
                return self._json({"ok": ok})
            if path == "/api/memory/sync":
                catalog = self.app.agent.library.sync_catalog()
                return self._json({"pages": len(catalog.get("pages", [])), "error": self.app.agent.library.last_error})
            if path == "/api/config":
                cfg = self.app.agent.config.update(payload)
                cfg.save(self.app.data_dir)
                self.app.agent.llm.url = cfg.llm_url
                self.app.agent.llm.model = cfg.llm_model
                self.app.agent.llm.api_key = cfg.llm_api_key
                self.app.agent.governor.target_c = float(cfg.target_temp_c)
                self.app.agent.auditor.record("config", "настройки изменены")
                return self._json({"config": cfg.public_dict(), "status": self.app.agent.status()})
            if path == "/api/tool":
                result = self.app.agent.toolkit.call(str(payload.get("tool", "")), payload.get("args") or {})
                return self._json(result.to_dict())
            if path == "/api/brain":
                action = str(payload.get("action", "status"))
                brain = self.app.agent.brain
                if brain is None:
                    return self._json({"ok": False, "detail": "мозги не подключены"})
                if action == "start":
                    result = brain.start(self.app.agent.governor.status())
                elif action == "stop":
                    result = brain.stop()
                else:
                    result = {"ok": True, "detail": "статус", "status": brain.status()}
                self.app.agent.auditor.record("brain", f"{action}: {result.get('detail', '')}",
                                             allowed=bool(result.get("ok")))
                return self._json({"result": result, "brain": brain.status()})
            if path == "/api/uninstall":
                if str(payload.get("confirm", "")).strip().upper() != "УДАЛИТЬ":
                    return self._json({"error": "нужно подтверждение словом УДАЛИТЬ"}, 400)
                result = self.app.uninstall() if self.app._uninstall_factory is None else self.app._uninstall_factory()
                if result.get("ok"):
                    threading.Timer(1.5, self.app.shutdown).start()
                return self._json(result)
            if path == "/api/models/update":
                model_id = str(payload.pop("id", ""))
                result = self.app.agent.update_model(model_id, payload)
                self.app.agent.config.save(self.app.data_dir)
                return self._json({**result, "last_model": self.app.agent.last_model})
            if path == "/api/models/test":
                return self._json(self.app.agent.test_model(str(payload.get("id", ""))))
            if path == "/api/folder":
                from .desktop import open_folder

                return self._json(open_folder(self.app.data_dir))
            if path == "/api/shortcut":
                created = self.app.create_shortcut()
                return self._json({"ok": created["ok"], "detail": created["detail"], "path": created["path"]})
            if path == "/api/quit":
                threading.Thread(target=self.app.shutdown, daemon=True).start()
                return self._json({"ok": True})
        except Exception as exc:
            return self._json({"error": str(exc)}, 500)
        return self._json({"error": "неизвестный маршрут"}, 404)

    # ---------- static ----------

    def _static(self, path: str) -> None:
        rel = "index.html" if path in ("/", "") else path.lstrip("/")
        rel = rel.replace("\\", "/")
        if ".." in rel.split("/"):
            return self._json({"error": "плохой путь"}, 400)
        target = (self.app.ui_dir / rel).resolve()
        if not str(target).startswith(str(self.app.ui_dir.resolve())) or not target.is_file():
            return self._json({"error": "не найдено"}, 404)
        if target.suffix.lower() not in ALLOWED_STATIC:
            return self._json({"error": "тип файла не отдаём"}, 403)
        ctype = mimetypes.guess_type(str(target))[0] or "application/octet-stream"
        if target.suffix == ".js":
            ctype = "text/javascript; charset=utf-8"
        if target.suffix == ".css":
            ctype = "text/css; charset=utf-8"
        body = target.read_bytes()
        # UI получает токен отдельным запросом, поэтому index.html не кэшируем
        self._send(200, body, ctype)


class AppServer:
    def __init__(
        self,
        agent,
        ui_dir: Path,
        data_dir: Path,
        shortcut_factory: Callable[[], dict] | None = None,
        uninstall_factory: Callable[[], dict] | None = None,
        host: str = "127.0.0.1",
        port: int = 0,
    ) -> None:
        self.agent = agent
        self.ui_dir = Path(ui_dir)
        self.data_dir = Path(data_dir)
        self.token = secrets.token_urlsafe(24)
        self.port = int(port)
        self.host = host
        self._httpd: ThreadingHTTPServer | None = None
        self._thread: threading.Thread | None = None
        self._shortcut_factory = shortcut_factory
        self._uninstall_factory = uninstall_factory
        self.stopped = threading.Event()
        extra = os.environ.get("LIBRARIAN_EXTRA_ORIGINS", "")
        self.allowed_origins = {o.strip() for o in extra.split(",") if o.strip()}
        # Префикс-совпадение для обратных прокси (например, превью-домены песочницы)
        self.allowed_origin_suffixes = tuple(
            s.strip() for s in os.environ.get("LIBRARIAN_ORIGIN_SUFFIXES", "").split(",") if s.strip()
        )

    @property
    def url(self) -> str:
        return f"http://{self.host}:{self.port}/"

    def greeting(self) -> str:
        plan = self.agent.governor.status()
        pages = len(self.agent.library.pages)
        mode = "демо-облако (локальный имитатор)" if not self.agent.config.library_url else "облачная библиотека"
        temp = f"{plan.temp_c} °C" if plan.temp_c is not None else "датчик не найден"
        return (
            f"Я Библиотекарь. Память: {mode}, страниц в каталоге: {pages}. "
            f"Температура: {temp}, режим: {plan.level}. "
            + " " + self.agent.crew_summary()
            + " Пишите «запомни: …» чтобы сохранить факт в облако, или задайте вопрос."
        )

    def create_shortcut(self) -> dict:
        if self._shortcut_factory is None:
            return {"ok": False, "detail": "фабрика ярлыка не подключена", "path": ""}
        return self._shortcut_factory()

    def start(self) -> "AppServer":
        handler = type("BoundHandler", (_Handler,), {"app": self})
        self._httpd = ThreadingHTTPServer((self.host, self.port), handler)
        self._httpd.daemon_threads = True
        self.port = self._httpd.server_address[1]
        self.allowed_origins.update({
            f"http://{self.host}:{self.port}",
            f"http://localhost:{self.port}",
            f"http://127.0.0.1:{self.port}",
        })
        self._thread = threading.Thread(target=self._httpd.serve_forever, name="librarian-http", daemon=True)
        self._thread.start()
        return self

    def serve_forever(self) -> None:
        if self._httpd is None:
            self.start()
        assert self._httpd is not None
        self._httpd.serve_forever()

    def shutdown(self) -> None:
        self.stopped.set()
        if self._httpd is not None:
            self._httpd.shutdown()
            self._httpd.server_close()

    def brain_status(self) -> dict:
        brain = self.agent.brain
        if brain is None:
            return {"installed": False, "missing": ["мозги не подключены"], "running": False}
        data = brain.status()
        data["thermals"] = self.agent.governor.status().to_dict()
        return data
