#!/usr/bin/env python3
"""Zip-Drop: приёмник ZIP-архивов с распаковкой и запуском веб-игр.

Только стандартная библиотека Python 3.11+. Без зависимостей.

Запуск:
    python3 zip-drop/server.py            # порт 8765 (ZIP_DROP_PORT)
    curl -X POST --data-binary @game.zip "http://127.0.0.1:8765/upload?name=game.zip"

Что умеет:
  - GET  /                      страница загрузки (перетащи ZIP мышью)
  - POST /upload?name=...zip    сырой ZIP в теле запроса -> безопасная распаковка
                                в uploads/<slug>/, поиск index.html,
                                ответ JSON с готовой ссылкой play_url
  - GET  /play/<slug>/          запуск игры (корень распакованного архива)
  - GET  /play/<slug>/<path>    статика игры с верными MIME (.wasm, .js, ...),
                                Range-поддержка, COOP/COEP для Godot/WebGL
  - GET  /api/projects          список распакованных проектов
  - POST /delete/<slug>         удалить проект
  - GET  /healthz               {"ok": true}

Безопасность распаковки: запрет zip-slip (.. и абсолютные пути), запрет
симлинков, пропуск __MACOSX, лимиты на размер архива / число файлов /
распакованный объём (защита от zip-бомб).
"""

import json
import mimetypes
import os
import re
import shutil
import sys
import time
import zipfile
from http.server import BaseHTTPRequestHandler, ThreadingHTTPServer
from pathlib import Path
from urllib.parse import parse_qs, quote, unquote, urlparse

ROOT = Path(__file__).resolve().parent
INDEX_HTML = ROOT / "index.html"
UPLOADS = ROOT / "uploads"
TMPDIR = ROOT / ".tmp-uploads"

PORT = int(os.environ.get("ZIP_DROP_PORT", "8765"))
MAX_ZIP_BYTES = int(os.environ.get("ZIP_DROP_MAX_MB", "250")) * 1024 * 1024
MAX_FILES = 5000
MAX_UNCOMPRESSED = int(os.environ.get("ZIP_DROP_MAX_UNCOMPRESSED_MB", "1024")) * 1024 * 1024

MIME_EXTRA = {
    ".wasm": "application/wasm",
    ".js": "text/javascript; charset=utf-8",
    ".mjs": "text/javascript; charset=utf-8",
    ".html": "text/html; charset=utf-8",
    ".json": "application/json; charset=utf-8",
    ".css": "text/css; charset=utf-8",
    ".svg": "image/svg+xml",
    ".pck": "application/octet-stream",
    ".pako": "application/octet-stream",
    ".data": "application/octet-stream",
    ".symbols": "application/octet-stream",
    ".mem": "application/octet-stream",
    ".unityweb": "application/octet-stream",
    ".br": "application/octet-stream",
    ".gz": "application/gzip",
    ".mp3": "audio/mpeg",
    ".ogg": "audio/ogg",
    ".wav": "audio/wav",
    ".webmanifest": "application/manifest+json",
}
for ext, mime in MIME_EXTRA.items():
    mimetypes.add_type(mime, ext)


def slugify(name: str) -> str:
    name = Path(name).stem if name else "game"
    name = name.lower()
    name = re.sub(r"[^\w\-]+", "-", name, flags=re.UNICODE)
    name = re.sub(r"-{2,}", "-", name).strip("-._")
    return name[:60] or "game"


def unique_slug(base: str) -> str:
    slug = base
    n = 2
    while (UPLOADS / slug).exists():
        slug = f"{base}-{n}"
        n += 1
    return slug


def safe_member_path(member_name: str):
    """Вернуть нормализованный путь внутри архива или None, если путь опасен."""
    normalized = member_name.replace("\\", "/")
    if not normalized or normalized.endswith("/"):
        return None  # директория или пустое имя — пропускаем
    if normalized.startswith("/") or re.match(r"^[A-Za-z]:/", normalized):
        return None
    parts = [p for p in normalized.split("/") if p not in ("", ".")]
    if not parts or any(p == ".." for p in parts):
        return None
    if parts[0] == "__MACOSX":
        return None
    return "/".join(parts)


def extract_zip(zip_path: Path, dest: Path):
    """Безопасно распаковать zip в dest. Возвращает (файлы, entry_rel, пропущено)."""
    dest.mkdir(parents=True, exist_ok=False)
    files = []
    skipped = 0
    total_size = 0
    with zipfile.ZipFile(zip_path) as zf:
        infos = zf.infolist()
        if len(infos) > MAX_FILES:
            raise ValueError(f"Слишком много файлов в архиве: {len(infos)} > {MAX_FILES}")
        for info in infos:
            # Симлинки не разрешаем: внешний атрибут хранит unix-режим файла.
            mode = (info.external_attr >> 16) & 0o170000
            if mode == 0o120000:
                skipped += 1
                continue
            rel = safe_member_path(info.filename)
            if rel is None:
                if not info.filename.endswith("/"):
                    skipped += 1
                continue
            total_size += info.file_size
            if total_size > MAX_UNCOMPRESSED:
                raise ValueError("Архив слишком большой после распаковки (лимит 1 ГБ)")
            target = dest / rel
            target.parent.mkdir(parents=True, exist_ok=True)
            with zf.open(info) as src, open(target, "wb") as out:
                shutil.copyfileobj(src, out, length=1024 * 256)
            files.append(rel)
    # Точка входа: самый неглубокий index.html, иначе самый неглубокий .html.
    def depth(p):
        return (p.count("/"), len(p))

    index_files = [f for f in files if f.rsplit("/", 1)[-1].lower() == "index.html"]
    html_files = [f for f in files if f.lower().endswith(".html")]
    entry = None
    if index_files:
        entry = sorted(index_files, key=depth)[0]
    elif html_files:
        entry = sorted(html_files, key=depth)[0]
    return files, entry, skipped


def list_projects():
    projects = []
    if not UPLOADS.is_dir():
        return projects
    for child in sorted(UPLOADS.iterdir()):
        if not child.is_dir():
            continue
        meta_file = child / ".zipdrop.json"
        meta = {}
        if meta_file.exists():
            try:
                meta = json.loads(meta_file.read_text(encoding="utf-8"))
            except Exception:
                meta = {}
        projects.append({
            "slug": child.name,
            "entry": meta.get("entry"),
            "play_url": f"/play/{quote(child.name)}/" + (quote(meta["entry"]) if meta.get("entry") else ""),
            "zip_name": meta.get("zip_name"),
            "files": meta.get("files"),
            "uploaded_at": meta.get("uploaded_at"),
        })
    return projects


class Handler(BaseHTTPRequestHandler):
    protocol_version = "HTTP/1.1"
    server_version = "ZipDrop/1.0"

    # --- helpers ---------------------------------------------------------
    def log_message(self, fmt, *args):
        sys.stdout.write("[zip-drop] %s - %s\n" % (self.address_string(), fmt % args))
        sys.stdout.flush()

    def send_json(self, code, payload):
        body = json.dumps(payload, ensure_ascii=False).encode("utf-8")
        self.send_response(code)
        self.send_header("Content-Type", "application/json; charset=utf-8")
        self.send_header("Content-Length", str(len(body)))
        self.send_header("Access-Control-Allow-Origin", "*")
        self.send_header("Access-Control-Allow-Methods", "GET, POST, OPTIONS")
        self.send_header("Access-Control-Allow-Headers", "Content-Type, X-Filename, Range")
        self.end_headers()
        self.wfile.write(body)

    def send_file(self, path: Path, *, play=False):
        if not path.is_file():
            return self.send_json(404, {"ok": False, "error": "Файл не найден"})
        mime = mimetypes.guess_type(str(path))[0] or "application/octet-stream"
        size = path.stat().st_size
        range_header = self.headers.get("Range", "")
        m = re.match(r"bytes=(\d*)-(\d*)", range_header or "")
        if m and (m.group(1) or m.group(2)):
            start = int(m.group(1)) if m.group(1) else 0
            end = int(m.group(2)) if m.group(2) else size - 1
            end = min(end, size - 1)
            if start > end:
                return self.send_json(416, {"ok": False, "error": "Bad range"})
            length = end - start + 1
            self.send_response(206)
            self.send_header("Content-Range", f"bytes {start}-{end}/{size}")
            with open(path, "rb") as f:
                f.seek(start)
                chunk = f.read(length)
        else:
            length = size
            self.send_response(200)
            with open(path, "rb") as f:
                chunk = f.read()
        self.send_header("Content-Type", mime)
        self.send_header("Content-Length", str(length))
        self.send_header("Cache-Control", "no-cache")
        self.send_header("Access-Control-Allow-Origin", "*")
        if play:
            # Нужно Godot/Unity-сборкам с потоками (SharedArrayBuffer),
            # а credentialless не ломает CDN-ресурсы внутри игры.
            self.send_header("Cross-Origin-Opener-Policy", "same-origin")
            self.send_header("Cross-Origin-Embedder-Policy", "credentialless")
        self.end_headers()
        self.wfile.write(chunk)

    def redirect(self, location):
        body = b""
        self.send_response(302)
        self.send_header("Location", location)
        self.send_header("Content-Length", "0")
        self.end_headers()
        self.wfile.write(body)

    # --- routes ----------------------------------------------------------
    def do_OPTIONS(self):
        self.send_response(204)
        self.send_header("Access-Control-Allow-Origin", "*")
        self.send_header("Access-Control-Allow-Methods", "GET, POST, OPTIONS")
        self.send_header("Access-Control-Allow-Headers", "Content-Type, X-Filename, Range")
        self.send_header("Content-Length", "0")
        self.end_headers()

    def do_GET(self):
        parsed = urlparse(self.path)
        path = unquote(parsed.path)
        if path in ("/", "/index.html"):
            return self.send_file(INDEX_HTML)
        if path == "/healthz":
            return self.send_json(200, {"ok": True, "projects": len(list_projects())})
        if path == "/api/projects":
            return self.send_json(200, {"ok": True, "projects": list_projects()})
        if path.startswith("/play/"):
            return self.serve_play(path[len("/play/"):])
        return self.send_json(404, {"ok": False, "error": "Не найдено: " + path})

    def do_POST(self):
        parsed = urlparse(self.path)
        path = unquote(parsed.path)
        if path == "/upload":
            return self.handle_upload(parsed)
        if path.startswith("/delete/"):
            return self.handle_delete(path[len("/delete/"):])
        return self.send_json(404, {"ok": False, "error": "Не найдено: " + path})

    def serve_play(self, rest: str):
        parts = [p for p in rest.split("/") if p not in ("", ".")]
        if not parts or any(p == ".." for p in parts):
            return self.send_json(400, {"ok": False, "error": "Bad path"})
        slug = parts[0]
        project_dir = (UPLOADS / slug).resolve()
        if UPLOADS.resolve() not in project_dir.parents and project_dir != UPLOADS.resolve():
            return self.send_json(400, {"ok": False, "error": "Bad slug"})
        if not project_dir.is_dir():
            return self.send_json(404, {"ok": False, "error": "Проект не найден. Сначала загрузи ZIP на главной странице."})
        rel_parts = parts[1:]
        if not rel_parts:
            meta = {}
            meta_file = project_dir / ".zipdrop.json"
            if meta_file.exists():
                try:
                    meta = json.loads(meta_file.read_text(encoding="utf-8"))
                except Exception:
                    meta = {}
            entry = meta.get("entry") or "index.html"
            return self.redirect(f"/play/{quote(slug)}/{quote(entry)}")
        target = (project_dir / "/".join(rel_parts)).resolve()
        if project_dir.resolve() not in target.parents and target != project_dir.resolve():
            return self.send_json(400, {"ok": False, "error": "Path traversal"})
        if target.is_dir():
            index = target / "index.html"
            if index.is_file():
                prefix = "/play/" + "/".join(quote(p) for p in parts)
                return self.redirect(prefix.rstrip("/") + "/index.html")
            return self.send_json(404, {"ok": False, "error": "В папке нет index.html"})
        return self.send_file(target, play=True)

    def handle_upload(self, parsed):
        qs = parse_qs(parsed.query)
        zip_name = (self.headers.get("X-Filename") or (qs.get("name") or ["game.zip"])[0] or "game.zip")
        length = int(self.headers.get("Content-Length") or 0)
        if length <= 0:
            return self.send_json(400, {"ok": False, "error": "Пустое тело запроса. Пришли ZIP как есть: curl --data-binary @game.zip ..."})
        if length > MAX_ZIP_BYTES:
            return self.send_json(413, {"ok": False, "error": f"ZIP больше лимита {MAX_ZIP_BYTES // 1024 // 1024} МБ"})
        TMPDIR.mkdir(parents=True, exist_ok=True)
        tmp_zip = TMPDIR / f"upload-{int(time.time()*1000)}-{os.getpid()}.zip"
        try:
            remaining = length
            with open(tmp_zip, "wb") as out:
                while remaining > 0:
                    chunk = self.rfile.read(min(1024 * 256, remaining))
                    if not chunk:
                        break
                    out.write(chunk)
                    remaining -= len(chunk)
            if not zipfile.is_zipfile(tmp_zip):
                return self.send_json(400, {"ok": False, "error": "Это не ZIP-архив (или файл повреждён). Нужен именно .zip."})
            slug = unique_slug(slugify(unquote(zip_name)))
            dest = UPLOADS / slug
            try:
                files, entry, skipped = extract_zip(tmp_zip, dest)
            except zipfile.BadZipFile:
                shutil.rmtree(dest, ignore_errors=True)
                return self.send_json(400, {"ok": False, "error": "ZIP повреждён, распаковать не удалось."})
            except ValueError as e:
                shutil.rmtree(dest, ignore_errors=True)
                return self.send_json(400, {"ok": False, "error": str(e)})
            meta = {
                "zip_name": Path(unquote(zip_name)).name,
                "entry": entry,
                "files": len(files),
                "skipped": skipped,
                "uploaded_at": int(time.time()),
            }
            (dest / ".zipdrop.json").write_text(json.dumps(meta, ensure_ascii=False), encoding="utf-8")
            play_url = f"/play/{quote(slug)}/" + (quote(entry) if entry else "")
            payload = {
                "ok": True,
                "slug": slug,
                "entry": entry,
                "files": len(files),
                "skipped": skipped,
                "play_url": play_url,
                "message": (
                    "Готово! Игра запускается по ссылке play_url."
                    if entry else
                    "Архив распакован, но index.html/html внутри не нашёлся — игра так не запустится. "
                    "Нужен веб-экспорт (Godot HTML5 / Unity WebGL / обычный сайт с index.html)."
                ),
                "sample_files": files[:20],
            }
            return self.send_json(200, payload)
        finally:
            try:
                tmp_zip.unlink(missing_ok=True)
            except TypeError:
                pass

    def handle_delete(self, slug: str):
        slug = parts = slug.split("/")[0]
        if not slug or slug in (".", ".."):
            return self.send_json(400, {"ok": False, "error": "Bad slug"})
        target = UPLOADS / slug
        if not target.is_dir():
            return self.send_json(404, {"ok": False, "error": "Проект не найден"})
        shutil.rmtree(target, ignore_errors=True)
        return self.send_json(200, {"ok": True, "deleted": slug})


def main():
    UPLOADS.mkdir(parents=True, exist_ok=True)
    TMPDIR.mkdir(parents=True, exist_ok=True)
    server = ThreadingHTTPServer(("0.0.0.0", PORT), Handler)
    print(f"[zip-drop] listening on 0.0.0.0:{PORT}  uploads={UPLOADS}", flush=True)
    try:
        server.serve_forever()
    except KeyboardInterrupt:
        pass


if __name__ == "__main__":
    main()
