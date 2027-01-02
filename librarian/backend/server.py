"""Облачная библиотека: референсный REST-бэкенд (stdlib, SQLite).

Протокол (тот же, что ждёт librarian/core/library.py::HttpLibraryBackend):

    GET    /catalog                 → {"schema", "updated_at", "pages": [метаданные]}
    GET    /pages/<id>              → {"id", "content", "metadata", "revision"}
    PUT    /pages/<id>              → сохранить страницу (кто угодно, у кого есть токен)
    DELETE /pages/<id>              → удалить страницу
    GET    /health                  → состояние

Авторизация: заголовок Authorization: Bearer <LIBRARIAN_TOKEN>.
Такую же схему легко повторить на Supabase Edge Function (см. supabase/ в корне
репозитория и schema.sql рядом), Cloudflare Worker или обычном VPS.
"""

from __future__ import annotations

import hashlib
import json
import os
import re
import sqlite3
import time
from http.server import BaseHTTPRequestHandler, ThreadingHTTPServer
from pathlib import Path
from urllib.parse import unquote, urlparse

SCHEMA = "librarian-catalog/1"
PAGE_ID_RE = re.compile(r"^[A-Za-z0-9_\-]{3,64}$")
MAX_CONTENT = 512 * 1024


def now_iso() -> str:
    return time.strftime("%Y-%m-%dT%H:%M:%SZ", time.gmtime())


class Store:
    def __init__(self, path: str) -> None:
        self.path = path
        Path(path).parent.mkdir(parents=True, exist_ok=True)
        self.conn = sqlite3.connect(path, check_same_thread=False)
        self.conn.execute("PRAGMA journal_mode=WAL")
        self.conn.execute(
            """
            CREATE TABLE IF NOT EXISTS pages (
                id TEXT PRIMARY KEY,
                title TEXT NOT NULL,
                kind TEXT NOT NULL DEFAULT 'note',
                tags TEXT NOT NULL DEFAULT '[]',
                summary TEXT NOT NULL DEFAULT '',
                location TEXT NOT NULL DEFAULT '',
                content TEXT NOT NULL,
                size INTEGER NOT NULL DEFAULT 0,
                sha256 TEXT NOT NULL DEFAULT '',
                revision INTEGER NOT NULL DEFAULT 1,
                created_at TEXT NOT NULL,
                updated_at TEXT NOT NULL,
                pinned INTEGER NOT NULL DEFAULT 0
            )
            """
        )
        self.conn.commit()

    def upsert(self, page_id: str, body: dict) -> dict:
        content = str(body.get("content", ""))
        meta = body.get("metadata") or {}
        title = str(meta.get("title") or body.get("title") or "Без названия")[:200]
        kind = str(meta.get("kind") or "note")
        tags = [str(t) for t in (meta.get("tags") or [])]
        digest = hashlib.sha256(content.encode("utf-8")).hexdigest()
        size = len(content.encode("utf-8"))
        location = "pages/" + page_id + ".json"
        row = self.conn.execute("SELECT revision, created_at FROM pages WHERE id=?", (page_id,)).fetchone()
        revision = (row[0] + 1) if row else 1
        created = row[1] if row else now_iso()
        self.conn.execute(
            """INSERT INTO pages (id,title,kind,tags,summary,location,content,size,sha256,revision,created_at,updated_at,pinned)
               VALUES (?,?,?,?,?,?,?,?,?,?,?,?,?)
               ON CONFLICT(id) DO UPDATE SET
                 title=excluded.title, kind=excluded.kind, tags=excluded.tags, summary=excluded.summary,
                 content=excluded.content, size=excluded.size, sha256=excluded.sha256,
                 revision=excluded.revision, updated_at=excluded.updated_at""",
            (
                page_id, title, kind, json.dumps(tags, ensure_ascii=False),
                str(meta.get("summary") or content.replace("\n", " ")[:180]),
                location, content, size, digest, revision, created, now_iso(),
                1 if meta.get("pinned") else 0,
            ),
        )
        self.conn.commit()
        return self.get(page_id) or {}

    def get(self, page_id: str) -> dict | None:
        row = self.conn.execute(
            """SELECT id,title,kind,tags,summary,location,content,size,sha256,revision,created_at,updated_at,pinned
               FROM pages WHERE id=?""",
            (page_id,),
        ).fetchone()
        if not row:
            return None
        keys = ("id", "title", "kind", "tags", "summary", "location", "content", "size",
                "sha256", "revision", "created_at", "updated_at", "pinned")
        page = dict(zip(keys, row))
        page["tags"] = json.loads(page["tags"] or "[]")
        page["pinned"] = bool(page["pinned"])
        return page

    def catalog(self) -> dict:
        rows = self.conn.execute(
            """SELECT id,title,kind,tags,summary,location,size,sha256,revision,created_at,updated_at,pinned
               FROM pages ORDER BY updated_at DESC"""
        ).fetchall()
        keys = ("id", "title", "kind", "tags", "summary", "location", "size", "sha256",
                "revision", "created_at", "updated_at", "pinned")
        pages = []
        for row in rows:
            item = dict(zip(keys, row))
            item["tags"] = json.loads(item["tags"] or "[]")
            item["pinned"] = bool(item["pinned"])
            pages.append(item)
        updated = max((p["updated_at"] for p in pages), default="")
        return {"schema": SCHEMA, "updated_at": updated, "pages": pages}

    def delete(self, page_id: str) -> bool:
        cur = self.conn.execute("DELETE FROM pages WHERE id=?", (page_id,))
        self.conn.commit()
        return cur.rowcount > 0


class Handler(BaseHTTPRequestHandler):
    server_version = "LibrarianLibrary/1.0"
    protocol_version = "HTTP/1.1"
    store: Store = None  # type: ignore
    token: str = ""

    def log_message(self, fmt, *args):
        return

    def _json(self, data, code=200):
        body = json.dumps(data, ensure_ascii=False).encode("utf-8")
        self.send_response(code)
        self.send_header("Content-Type", "application/json; charset=utf-8")
        self.send_header("Content-Length", str(len(body)))
        self.send_header("Cache-Control", "no-store")
        self.end_headers()
        self.wfile.write(body)

    def _authorized(self) -> bool:
        if not self.token:
            return True  # без токена сервер годится только для локальных опытов
        header = self.headers.get("Authorization", "")
        return header == "Bearer " + self.token

    def _body(self) -> dict:
        length = int(self.headers.get("Content-Length") or 0)
        if length <= 0 or length > MAX_CONTENT + 65536:
            raise ValueError("недопустимый размер тела")
        data = json.loads(self.rfile.read(length).decode("utf-8"))
        if not isinstance(data, dict):
            raise ValueError("ожидался JSON-объект")
        return data

    def do_GET(self):  # noqa: N802
        path = urlparse(self.path).path
        if path == "/health":
            return self._json({"ok": True, "schema": SCHEMA, "pages": len(self.store.catalog()["pages"])})
        if not self._authorized():
            return self._json({"error": "нужен Bearer-токен"}, 401)
        if path == "/catalog":
            return self._json(self.store.catalog())
        if path.startswith("/pages/"):
            page = self.store.get(unquote(path[len("/pages/"):]))
            if not page:
                return self._json({"error": "страница не найдена"}, 404)
            return self._json(page)
        return self._json({"error": "неизвестный маршрут"}, 404)

    def do_PUT(self):  # noqa: N802
        if not self._authorized():
            return self._json({"error": "нужен Bearer-токен"}, 401)
        path = urlparse(self.path).path
        if not path.startswith("/pages/"):
            return self._json({"error": "неизвестный маршрут"}, 404)
        page_id = unquote(path[len("/pages/"):])
        if not PAGE_ID_RE.match(page_id):
            return self._json({"error": "плохой id страницы"}, 400)
        try:
            body = self._body()
        except Exception as exc:
            return self._json({"error": str(exc)}, 400)
        content = str(body.get("content", ""))
        if len(content.encode("utf-8")) > MAX_CONTENT:
            return self._json({"error": "страница больше 512 КБ"}, 413)
        page = self.store.upsert(page_id, body)
        return self._json({"ok": True, "page": {k: page[k] for k in ("id", "revision", "sha256", "location")}})

    def do_DELETE(self):  # noqa: N802
        if not self._authorized():
            return self._json({"error": "нужен Bearer-токен"}, 401)
        path = urlparse(self.path).path
        if not path.startswith("/pages/"):
            return self._json({"error": "неизвестный маршрут"}, 404)
        ok = self.store.delete(unquote(path[len("/pages/"):]))
        return self._json({"ok": ok}, 200 if ok else 404)


def main() -> int:
    db = os.environ.get("LIBRARIAN_DB", "librarian-library.sqlite3")
    token = os.environ.get("LIBRARIAN_TOKEN", "")
    host = os.environ.get("LIBRARIAN_HOST", "127.0.0.1")
    port = int(os.environ.get("LIBRARIAN_PORT", "8099"))
    Handler.store = Store(db)
    Handler.token = token
    httpd = ThreadingHTTPServer((host, port), Handler)
    print(f"Облачная библиотека: http://{host}:{port}  (БД: {db}, токен: {'задан' if token else 'НЕ задан'})")
    try:
        httpd.serve_forever()
    except KeyboardInterrupt:
        pass
    return 0


if __name__ == "__main__":
    raise SystemExit(main())
