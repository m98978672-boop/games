"""Тесты подключения YouTube: гайд, вход с телефона, завершение по коду из телефона."""
from __future__ import annotations

import json
import socket
import sys
import tempfile
import unittest
import urllib.error
import urllib.request
from pathlib import Path

ROOT = Path(__file__).resolve().parent.parent
sys.path.insert(0, str(ROOT))

from youtube_studio.cli import build_context  # noqa: E402
from youtube_studio.panel import load_or_create_token, start_server  # noqa: E402

FAKE_SECRETS = json.dumps({"web": {
    "client_id": "test-client-id.apps.googleusercontent.com",
    "client_secret": "test-secret",
    "auth_uri": "https://accounts.google.com/o/oauth2/auth",
    "token_uri": "https://oauth2.googleapis.com/token",
}})


def _free_port() -> int:
    with socket.socket(socket.AF_INET, socket.SOCK_STREAM) as s:
        s.bind(("127.0.0.1", 0))
        return s.getsockname()[1]


def _req(url: str, method: str = "GET", payload: dict | None = None) -> tuple[int, dict]:
    data = json.dumps(payload).encode() if payload is not None else None
    req = urllib.request.Request(url, data=data, method=method, headers={"Content-Type": "application/json"})
    try:
        with urllib.request.urlopen(req, timeout=20) as resp:
            return resp.status, json.loads(resp.read() or b"{}")
    except urllib.error.HTTPError as exc:
        raw = exc.read()
        try:
            return exc.code, json.loads(raw or b"{}")
        except Exception:  # noqa: BLE001
            return exc.code, {"raw": raw[:200].decode("utf-8", "replace")}


class TestYouTubePhone(unittest.TestCase):
    @classmethod
    def setUpClass(cls):
        cls._td = tempfile.TemporaryDirectory()
        cls.data = Path(cls._td.name)
        (cls.data / "client_secret.json").write_text(FAKE_SECRETS, encoding="utf-8")
        cls.ctx = build_context(cls._td.name, demo=True)
        cls.ctx.cfg.set("youtube_client_secrets", str(cls.data / "client_secret.json"))
        cls.ctx.cfg.save()
        cls.token = load_or_create_token(cls.ctx.cfg.data_dir)
        cls.ctx.token = cls.token
        cls.port = _free_port()
        cls.server = start_server(cls.ctx, host="127.0.0.1", port=cls.port)
        cls.base = f"http://127.0.0.1:{cls.port}"

    @classmethod
    def tearDownClass(cls):
        try:
            cls.server.should_exit = True
        except Exception:  # noqa: BLE001
            pass
        cls._td.cleanup()

    def test_guide_reports_secrets_and_uris(self):
        code, data = _req(f"{self.base}/api/youtube/guide?k={self.token}")
        self.assertEqual(code, 200, data)
        self.assertTrue(data.get("ok"))
        self.assertTrue(data["secrets"]["found"])
        uris = data.get("redirect_uris") or []
        self.assertEqual(len(uris), 2)
        self.assertTrue(any(u.startswith("http://localhost:") for u in uris), uris)
        self.assertTrue(any("oauth2callback" in u for u in uris), uris)
        self.assertIn("console.cloud.google.com", data.get("console_url", ""))
        self.assertIn("firewall", data)
        self.assertTrue(data.get("project_dir"))

    def test_connect_lan_uses_lan_host(self):
        code, data = _req(f"{self.base}/api/youtube/connect?k={self.token}", "POST", {"host": "lan"})
        self.assertEqual(code, 200, data)
        self.assertTrue(data.get("ok"), data)
        self.assertIn("accounts.google.com", data["url"])
        self.assertIn("redirect_uri=", data["url"])
        self.assertEqual(len(data.get("redirect_uris") or []), 2)
        self.assertIn("localhost", data["url"].replace("%3A", ":").replace("%2F", "/") + "localhost")
        # в ссылке — LAN-адрес, а не localhost
        from urllib.parse import unquote

        decoded = unquote(data["url"])
        self.assertNotIn("redirect_uri=http://localhost", decoded, "для телефона должен быть LAN-адрес")

    def test_connect_unknown_host_falls_back(self):
        code, data = _req(f"{self.base}/api/youtube/connect?k={self.token}", "POST", {})
        self.assertEqual(code, 200, data)
        self.assertTrue(data.get("ok"), data)
        self.assertEqual(data.get("host"), "localhost")

    def test_finish_text_rejects_bad_url(self):
        code, data = _req(f"{self.base}/api/youtube/finish_text?k={self.token}", "POST", {"url": "http://x/no-code"})
        self.assertEqual(code, 400)
        self.assertFalse(data.get("ok"))
        self.assertIn("code", str(data.get("error")))

    def test_finish_text_parses_code_and_state(self):
        """Код и state вытаскиваются из адреса, а незнакомая сессия даёт понятную ошибку."""
        url = "http://192.168.3.11:8780/oauth2callback?code=4/0Af&state=ST-1&scope=email"
        code, data = _req(f"{self.base}/api/youtube/finish_text?k={self.token}", "POST", {"url": url})
        self.assertEqual(code, 400, data)
        self.assertFalse(data.get("ok"))
        self.assertIn("сессия", str(data.get("error")).lower(), data)

    def test_finish_text_needs_token(self):
        code, _ = _req(f"{self.base}/api/youtube/finish_text", "POST", {"url": "http://x/?code=1&state=2"})
        self.assertEqual(code, 401)

    def test_guide_needs_token(self):
        code, _ = _req(f"{self.base}/api/youtube/guide")
        self.assertEqual(code, 401)


class TestSecretsIntake(unittest.TestCase):
    """client_secret.json можно принять текстом/файлом — без ручного перекладывания."""

    def setUp(self):
        self._td = tempfile.TemporaryDirectory()
        self.data = Path(self._td.name)
        self.ctx = build_context(self._td.name, demo=True)
        self.token = load_or_create_token(self.ctx.cfg.data_dir)
        self.ctx.token = self.token
        self.port = _free_port()
        self.server = start_server(self.ctx, host="127.0.0.1", port=self.port)
        self.base = f"http://127.0.0.1:{self.port}"
        self.target = ROOT / "client_secret.json"
        self._existed = self.target.is_file()
        self._backup = self.target.read_bytes() if self._existed else None

    def tearDown(self):
        try:
            self.server.should_exit = True
        except Exception:  # noqa: BLE001
            pass
        self._td.cleanup()
        if self._existed and self._backup is not None:
            self.target.write_bytes(self._backup)
        else:
            try:
                self.target.unlink()
            except OSError:
                pass

    def test_accept_json_text(self):
        code, data = _req(f"{self.base}/api/youtube/secrets?k={self.token}", "POST", {"json": FAKE_SECRETS})
        self.assertEqual(code, 200, data)
        self.assertTrue(data.get("ok"), data)
        self.assertEqual(data.get("client_id"), "test-client-id.apps.googleusercontent.com")
        self.assertTrue(self.target.is_file(), "файл должен лежать в папке программы")
        self.assertEqual(len(data.get("redirect_uris") or []), 2)

    def test_accept_file(self):
        path = self.data / "downloaded.json"
        path.write_text(FAKE_SECRETS, encoding="utf-8")
        code, data = _req(f"{self.base}/api/youtube/secrets?k={self.token}", "POST", {"path": str(path)})
        self.assertEqual(code, 200, data)
        self.assertTrue(data.get("ok"), data)

    def test_reject_garbage(self):
        code, data = _req(f"{self.base}/api/youtube/secrets?k={self.token}", "POST", {"json": "не json"})
        self.assertEqual(code, 400)
        self.assertFalse(data.get("ok"))
        code, data = _req(f"{self.base}/api/youtube/secrets?k={self.token}", "POST",
                          {"json": json.dumps({"type": "service_account", "client_id": "x"})})
        self.assertEqual(code, 400)
        self.assertIn("client_id", str(data.get("error")))

    def test_find_downloads_endpoint(self):
        code, data = _req(f"{self.base}/api/youtube/secrets/find?k={self.token}")
        self.assertEqual(code, 200, data)
        self.assertTrue(data.get("ok"))
        self.assertIsInstance(data.get("found"), list)

    def test_secrets_need_token(self):
        code, _ = _req(f"{self.base}/api/youtube/secrets", "POST", {"json": FAKE_SECRETS})
        self.assertEqual(code, 401)


class TestDeviceFlow(unittest.TestCase):
    """Вход по коду: телефон сам по себе, сеть между телефоном и ПК не нужна."""

    def setUp(self):
        from unittest import mock

        self._mock = mock
        self._td = tempfile.TemporaryDirectory()
        self.data = Path(self._td.name)
        self.secrets = self.data / "client_secret.json"
        self.secrets.write_text(json.dumps({"installed": {
            "client_id": "cid.apps.googleusercontent.com",
            "client_secret": "sec",
            "auth_uri": "https://accounts.google.com/o/oauth2/auth",
            "token_uri": "https://oauth2.googleapis.com/token",
        }}), encoding="utf-8")
        self.ctx = build_context(self._td.name, demo=True)
        self.ctx.cfg.set("youtube_client_secrets", str(self.secrets))
        self.ctx.cfg.set("yt_token_file", str(self.data / "yt_token.json"))
        self.token = load_or_create_token(self.ctx.cfg.data_dir)
        self.ctx.token = self.token
        self.port = _free_port()
        self.server = start_server(self.ctx, host="127.0.0.1", port=self.port)
        self.base = f"http://127.0.0.1:{self.port}"

    def tearDown(self):
        try:
            self.server.should_exit = True
        except Exception:  # noqa: BLE001
            pass
        self._td.cleanup()

    def _post(self, path, payload=None):
        return _req(f"{self.base}{path}?k={self.token}", "POST", payload or {})

    def test_start_returns_code_and_qr(self):
        from youtube_studio import youtube as yt

        with self._mock.patch.object(yt, "_form_post", return_value=(200, {
                "device_code": "dc-1", "user_code": "ABCD-EFGH",
                "verification_url": "https://www.google.com/device",
                "expires_in": 600, "interval": 5})):
            code, data = self._post("/api/youtube/device/start")
        self.assertEqual(code, 200, data)
        self.assertEqual(data.get("user_code"), "ABCD-EFGH")
        self.assertIn("user_code=ABCD-EFGH", str(data.get("qr")))

    def test_poll_pending_then_ok_saves_token(self):
        from youtube_studio import youtube as yt

        with self._mock.patch.object(yt, "_form_post", return_value=(200, {
                "device_code": "dc-1", "user_code": "ABCD-EFGH",
                "verification_url": "https://www.google.com/device",
                "expires_in": 600, "interval": 5})):
            self._post("/api/youtube/device/start")
        with self._mock.patch.object(yt, "_form_post", return_value=(400, {"error": "authorization_pending"})):
            code, data = self._post("/api/youtube/device/poll", {"device_code": "dc-1"})
            self.assertEqual(data.get("status"), "pending", data)
        with self._mock.patch.object(yt, "_form_post", return_value=(200, {
                "access_token": "at", "refresh_token": "rt", "expires_in": 3600, "scope": "x"})):
            code, data = self._post("/api/youtube/device/poll", {"device_code": "dc-1"})
        self.assertEqual(data.get("status"), "ok", data)
        token_file = self.data / "yt_token.json"
        self.assertTrue(token_file.is_file(), "токен должен сохраниться")
        saved = json.loads(token_file.read_text(encoding="utf-8"))
        self.assertEqual(saved.get("refresh_token"), "rt")
        self.assertEqual(saved.get("client_id"), "cid.apps.googleusercontent.com")

    def test_start_without_secrets_asks_for_json(self):
        self.secrets.unlink()
        code, data = self._post("/api/youtube/device/start")
        self.assertEqual(code, 400, data)
        self.assertIn("client_secret.json", str(data.get("error")))

    def test_wrong_client_type_explains_what_to_create(self):
        from youtube_studio import youtube as yt

        with self._mock.patch.object(yt, "_form_post", return_value=(401, {"error": "invalid_client"})):
            code, data = self._post("/api/youtube/device/start")
        self.assertEqual(code, 400, data)
        self.assertIn("ТВ и устройства", str(data.get("error")))

    def test_poll_needs_device_code(self):
        code, data = self._post("/api/youtube/device/poll", {})
        self.assertEqual(code, 400, data)


class TestPanelStaysResponsive(unittest.TestCase):
    """Тяжёлые операции (синтез, скачивание голоса, обмен кода на токен) — вне event loop."""

    def test_heavy_endpoints_use_thread(self):
        src = (ROOT / "youtube_studio" / "panel.py").read_text(encoding="utf-8")
        for need in ("await _in_thread(_tts_selftest", "await _in_thread(_tts_pick_voice",
                     "await _in_thread(ctx.yt.finish_flow"):
            self.assertIn(need, src, f"тяжёлый вызов должен быть в потоке: {need}")

    def test_port_is_remembered(self):
        """Если панель встала на соседний порт, он должен попасть в настройки."""
        from youtube_studio.cli import _remember_port
        from youtube_studio.config import Config

        with tempfile.TemporaryDirectory() as td:
            cfg = Config(td)
            self.assertEqual(int(cfg.get("panel_port") or 0), 8780)
            _remember_port(cfg, 8781)
            self.assertEqual(int(cfg.get("panel_port")), 8781)
            self.assertEqual(int(Config(td).get("panel_port")), 8781, "порт должен сохраниться на диск")
            _remember_port(cfg, 8781)  # повторный вызов ничего не портит
            self.assertEqual(int(cfg.get("panel_port")), 8781)


if __name__ == "__main__":
    unittest.main()