"""Тест веб-панели: авторизация по ключу, состояние, настройки, управление, видео."""
from __future__ import annotations

import json
import socket
import sys
import tempfile
import time
import unittest
import urllib.error
import urllib.request
from pathlib import Path

ROOT = Path(__file__).resolve().parent.parent
sys.path.insert(0, str(ROOT))

from youtube_studio.cli import build_context  # noqa: E402
from youtube_studio.panel import load_or_create_token, start_server  # noqa: E402


def _free_port() -> int:
    with socket.socket(socket.AF_INET, socket.SOCK_STREAM) as s:
        s.bind(("127.0.0.1", 0))
        return s.getsockname()[1]


def _req(url: str, method: str = "GET", payload: dict | None = None) -> tuple[int, bytes, dict]:
    data = json.dumps(payload).encode() if payload is not None else None
    req = urllib.request.Request(url, data=data, method=method, headers={"Content-Type": "application/json"})
    try:
        with urllib.request.urlopen(req, timeout=15) as resp:
            return resp.status, resp.read(), dict(resp.headers)
    except urllib.error.HTTPError as exc:
        return exc.code, exc.read(), dict(exc.headers)


class TestPanel(unittest.TestCase):
    @classmethod
    def setUpClass(cls):
        cls._td = tempfile.TemporaryDirectory()
        cls.ctx = build_context(cls._td.name, demo=True)
        cls.token = load_or_create_token(cls.ctx.cfg.data_dir)
        cls.ctx.token = cls.token
        cls.port = _free_port()
        cls.server = start_server(cls.ctx, host="127.0.0.1", port=cls.port)
        cls.base = f"http://127.0.0.1:{cls.port}"

    @classmethod
    def tearDownClass(cls):
        try:
            cls.server.should_exit = True
        except Exception:
            pass
        cls._td.cleanup()

    def test_health_open(self):
        code, body, _ = _req(f"{self.base}/health")
        self.assertEqual(code, 200)
        data = json.loads(body)
        self.assertTrue(data["ok"])
        self.assertTrue(data["demo"])

    def test_auth_required(self):
        code, _, _ = _req(f"{self.base}/")
        self.assertEqual(code, 401)
        code, _, _ = _req(f"{self.base}/api/state")
        self.assertEqual(code, 401)

    def test_page_and_state_with_token(self):
        code, body, headers = _req(f"{self.base}/?k={self.token}")
        self.assertEqual(code, 200)
        self.assertIn("YouTube Studio", body.decode("utf-8", errors="replace"))
        self.assertIn("set-cookie", {k.lower() for k in headers})
        code, body, _ = _req(f"{self.base}/api/state?since=-1&k={self.token}")
        self.assertEqual(code, 200)
        data = json.loads(body)
        for key in ("state", "engines", "stats", "server", "last_event_id"):
            self.assertIn(key, data)
        self.assertTrue(data["server"]["local_url"].endswith(self.token))

    def test_config_roundtrip(self):
        code, body, _ = _req(f"{self.base}/api/config?k={self.token}")
        self.assertEqual(code, 200)
        data = json.loads(body)
        self.assertGreaterEqual(len(data["fields"]), 20)
        keys = {f["key"] for f in data["fields"]}
        self.assertIn("shorts_duration_s", keys)
        self.assertIn("publish_mode", keys)
        code, body, _ = _req(f"{self.base}/api/config?k={self.token}", "POST", {"shorts_duration_s": 25, "format": "shorts"})
        self.assertEqual(code, 200)
        res = json.loads(body)
        self.assertIn("shorts_duration_s", res["changed"])
        self.assertEqual(self.ctx.cfg.get("shorts_duration_s"), 25)
        self.assertEqual(self.ctx.cfg.get("format"), "shorts")
        # вернём как было
        _req(f"{self.base}/api/config?k={self.token}", "POST", {"shorts_duration_s": 45, "format": "both"})

    def test_control_produce_and_video_files(self):
        code, body, _ = _req(f"{self.base}/api/control?k={self.token}", "POST", {"action": "produce", "title": "Тестовая тема"})
        self.assertEqual(code, 200)
        # Ждём готовый ролик (демо: шаблоны + тишина, 20-30 сек видео)
        self.ctx.cfg.data["shorts_duration_s"] = 20
        video = None
        deadline = time.time() + 150
        while time.time() < deadline:
            code, body, _ = _req(f"{self.base}/api/videos?k={self.token}")
            videos = json.loads(body)["videos"]
            done = [v for v in videos if v["status"] == "rendered" and v["title"] == "Тестовая тема"]
            if done:
                video = done[0]
                break
            time.sleep(1.0)
        self.assertIsNotNone(video, "ролик не успел собраться")
        self.assertTrue(Path(video["path"]).is_file())

        code, body, _ = _req(f"{self.base}/api/video/{video['id']}/file?k={self.token}")
        self.assertEqual(code, 200)
        self.assertGreater(len(body), 10_000)
        code, body, _ = _req(f"{self.base}/api/video/{video['id']}/thumb?k={self.token}")
        self.assertEqual(code, 200)

        # Удаление
        code, _, _ = _req(f"{self.base}/api/videos/{video['id']}/delete?k={self.token}", "POST", {})
        self.assertEqual(code, 200)
        self.assertFalse(Path(video["path"]).exists())

    def test_catalogs_endpoints(self):
        code, body, _ = _req(f"{self.base}/api/catalogs?k={self.token}")
        self.assertEqual(code, 200)
        data = json.loads(body)
        self.assertEqual(len(data["tree"]), 5)
        self.assertTrue(any(c["id"] == "video_reviews.games" for g in data["tree"] for c in g["children"]))
        self.assertEqual(data["current"]["id"], "video_reviews.games")
        # выбор другого каталога
        code, body, _ = _req(f"{self.base}/api/catalog/select?k={self.token}", "POST", {"id": "top.games"})
        self.assertEqual(code, 200)
        self.assertEqual(json.loads(body)["catalog"], "top.games")
        self.assertEqual(self.ctx.cfg.get("catalog"), "top.games")
        code, _, _ = _req(f"{self.base}/api/catalog/select?k={self.token}", "POST", {"id": "несуществующий"})
        self.assertEqual(code, 404)
        # вернём игровой каталог
        code, body, _ = _req(f"{self.base}/api/catalog/select?k={self.token}", "POST", {"id": "video_reviews.games"})
        self.assertEqual(json.loads(body)["catalog"], "video_reviews.games")

    def test_comments_endpoints(self):
        code, body, _ = _req(f"{self.base}/api/comments?k={self.token}")
        self.assertEqual(code, 200)
        data = json.loads(body)
        self.assertIn("counts", data)
        self.assertIn("comments", data)
        self.assertTrue(data["settings"]["reply"])
        # проверка без подключения YouTube не падает
        code, body, _ = _req(f"{self.base}/api/comments/check?k={self.token}", "POST", {})
        self.assertEqual(code, 200)
        # ручной комментарий в базе + ручной ответ (без YouTube — честный отказ)
        cid = self.ctx.store.add_comment("test-comment-1", "vid1", "Обзор", "Зритель", "Спасибо за обзор, очень полезно!")
        self.assertIsNotNone(cid)
        code, body, _ = _req(f"{self.base}/api/comments/{cid}/skip?k={self.token}", "POST", {})
        self.assertEqual(code, 200)
        row = self.ctx.store.get_comment(cid)
        self.assertEqual(row["status"], "skipped")
        code, body, _ = _req(f"{self.base}/api/comments/{cid}/reply?k={self.token}", "POST", {"text": "Спасибо!"})
        self.assertEqual(code, 200)
        self.assertFalse(json.loads(body)["ok"])  # YouTube не подключен → отказ, но без 500
        self.assertEqual(self.ctx.store.get_comment(cid)["reply"], "")

    def test_qr_endpoint(self):
        code, body, _ = _req(f"{self.base}/api/qr?k={self.token}")
        self.assertEqual(code, 200)
        data = json.loads(body)
        self.assertIn(self.token, data["url"])
        self.assertIn("<svg", data["svg"])


if __name__ == "__main__":
    unittest.main()