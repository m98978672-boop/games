#!/usr/bin/env python3
"""RBX Publish — локальный сервер: статика страницы + прокси /publish.

Зачем: браузер блокирует прямые POST на apis.roblox.com с другой
страницы (CORS). Этот скрипт отдаёт саму страницу RBX Publish и
проксирует запрос публикации, так что кнопка «Опубликовать» работает.

Запуск (нужен только Python 3.8+):
    python3 proxy.py              # http://localhost:8791
    python3 proxy.py --port 9000  # другой порт

API-ключ уходит только на apis.roblox.com: прокси принимает лишь
запросы с адресом X-Publish-Url из этого домена.
"""

import argparse
import json
import os
import sys
import urllib.error
import urllib.request
from http.server import SimpleHTTPRequestHandler, ThreadingHTTPServer

ROOT = os.path.dirname(os.path.abspath(__file__))
# Страница обращается к ../shared/engine.js — корень репозитория,
# иначе общий движок раздела не отдастся.
SITE = os.path.dirname(ROOT)
ALLOWED_PREFIX = "https://apis.roblox.com/"


class Handler(SimpleHTTPRequestHandler):
    def __init__(self, *args, **kwargs):
        super().__init__(*args, directory=SITE, **kwargs)

    def end_headers(self):
        self.send_header("Cache-Control", "no-store")
        super().end_headers()

    def _allow_cors(self):
        self.send_header("Access-Control-Allow-Origin", "*")
        self.send_header("Access-Control-Allow-Headers", "*")
        self.send_header("Access-Control-Allow-Methods", "POST, OPTIONS")
        self.send_header("Access-Control-Expose-Headers", "X-Rbx-Publish")

    def do_OPTIONS(self):  # preflight
        self.send_response(204)
        self._allow_cors()
        self.end_headers()

    def do_POST(self):
        if self.path.split("?")[0].rstrip("/") != "/publish":
            self.send_error(404, "Not found")
            return

        url = self.headers.get("X-Publish-Url") or ""
        key = self.headers.get("X-Api-Key") or ""
        ctype = self.headers.get("Content-Type") or "application/octet-stream"

        if not url.startswith(ALLOWED_PREFIX):
            self._send_json(400, {"error": "X-Publish-Url must start with " + ALLOWED_PREFIX})
            return

        length = int(self.headers.get("Content-Length") or 0)
        body = self.rfile.read(length) if length else b""

        req = urllib.request.Request(
            url,
            data=body,
            method="POST",
            headers={"x-api-key": key, "Content-Type": ctype},
        )
        try:
            with urllib.request.urlopen(req, timeout=300) as resp:
                status = resp.status
                data = resp.read()
                rctype = resp.headers.get("Content-Type", "application/json; charset=utf-8")
        except urllib.error.HTTPError as err:
            status = err.code
            data = err.read()
            rctype = err.headers.get("Content-Type", "application/json; charset=utf-8")
        except Exception as err:  # сеть, таймаут
            self._send_json(502, {"error": str(err)})
            return

        self.send_response(status)
        self._allow_cors()
        self.send_header("X-Rbx-Publish", "proxy")
        self.send_header("Content-Type", rctype)
        self.end_headers()
        self.wfile.write(data)

    def _send_json(self, status, payload):
        data = json.dumps(payload, ensure_ascii=False).encode("utf-8")
        self.send_response(status)
        self._allow_cors()
        self.send_header("X-Rbx-Publish", "proxy")
        self.send_header("Content-Type", "application/json; charset=utf-8")
        self.end_headers()
        self.wfile.write(data)

    def log_message(self, fmt, *args):
        sys.stderr.write("[rbx-publish] " + (fmt % args) + "\n")


def main():
    parser = argparse.ArgumentParser(description="RBX Publish: статика + прокси публикации")
    parser.add_argument("--host", default="0.0.0.0", help="адрес (по умолчанию 0.0.0.0)")
    parser.add_argument("--port", type=int, default=8791, help="порт (по умолчанию 8791)")
    args = parser.parse_args()

    server = ThreadingHTTPServer((args.host, args.port), Handler)
    print(f"RBX Publish: http://localhost:{args.port}/rbx-publish/")
    print("Прокси /publish активен — открой эту страницу в браузере и публикуй.")
    try:
        server.serve_forever()
    except KeyboardInterrupt:
        print("\nОстановлено.")
        server.server_close()


if __name__ == "__main__":
    main()
