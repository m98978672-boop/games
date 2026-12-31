"""Тесты новых возможностей 1.0.13: вход с телефона, QR, полное удаление."""
from __future__ import annotations

import json
import sys
import tempfile
import unittest
from pathlib import Path
from unittest import mock

ROOT = Path(__file__).resolve().parent.parent
sys.path.insert(0, str(ROOT))

from youtube_studio import desktop  # noqa: E402
from youtube_studio import youtube as yt  # noqa: E402


class FakeFlow:
    last_kwargs: dict = {}

    def __init__(self, *a, **kw):
        pass

    @classmethod
    def from_client_secrets_file(cls, *a, **kw):
        cls.last_kwargs = kw
        return cls()

    def authorization_url(self, **kw):
        return "https://accounts.google.com/o/oauth2/auth?client_id=x&state=S", "S"


class TestPhoneLogin(unittest.TestCase):
    def test_connect_url_uses_given_host(self):
        cfg = mock.Mock()
        cfg.get = mock.Mock(return_value=8780)
        cfg.yt_client_secrets_path = mock.Mock()
        cfg.yt_client_secrets_path.is_file = mock.Mock(return_value=True)
        with tempfile.TemporaryDirectory() as td:
            cfg.yt_client_secrets_path = Path(td) / "client_secret.json"
            cfg.yt_client_secrets_path.write_text("{}", encoding="utf-8")
            fake_flow = type(sys)("google_auth_oauthlib.flow")
            fake_flow.Flow = FakeFlow
            fake_pkg = type(sys)("google_auth_oauthlib")
            fake_pkg.flow = fake_flow
            with mock.patch.dict(sys.modules, {"google_auth_oauthlib": fake_pkg,
                                               "google_auth_oauthlib.flow": fake_flow}):
                url, state = yt.YouTubeClient(cfg).connect_url(host="192.168.3.11")
                self.assertEqual(state, "S")
                self.assertEqual(FakeFlow.last_kwargs.get("redirect_uri"),
                                 "http://192.168.3.11:8780/oauth2callback")
                yt.YouTubeClient(cfg).connect_url()
                self.assertEqual(FakeFlow.last_kwargs.get("redirect_uri"),
                                 "http://localhost:8780/oauth2callback")

    def test_panel_connect_accepts_host_lan(self):
        src = (ROOT / "youtube_studio" / "panel.py").read_text(encoding="utf-8")
        self.assertIn('get("host")', src)
        self.assertIn('if host == "lan"', src)
        self.assertIn("lan_ip()", src)
        self.assertIn("connect_url(host=host)", src)

    def test_ascii_qr_is_text(self):
        txt = desktop._ascii_qr("http://192.168.3.11:8780/?k=abc")
        self.assertIsInstance(txt, str)
        self.assertTrue(txt == "" or "█" in txt)

    def test_dir_size(self):
        with tempfile.TemporaryDirectory() as td:
            p = Path(td)
            self.assertEqual(desktop._dir_size(p), "—")
            (p / "a.bin").write_bytes(b"x" * 2048)
            self.assertIn("КБ", desktop._dir_size(p))


class TestDesktopTabs(unittest.TestCase):
    def test_youtube_and_about_tabs(self):
        src = (ROOT / "youtube_studio" / "desktop.py").read_text(encoding="utf-8")
        for need in ('("YouTube"', '("О программе"', "/api/youtube/connect", "/api/youtube/disconnect",
                     "/api/youtube/status", "_ascii_qr", "_dir_size", "uninstall.bat"):
            self.assertIn(need, src, f"в настольной панели должно быть: {need}")


class TestUninstall(unittest.TestCase):
    def test_uninstall_bat_ascii_crlf(self):
        data = (ROOT / "uninstall.bat").read_bytes()
        self.assertFalse(data.startswith(b"\xef\xbb\xbf"))
        self.assertTrue(all(b < 128 for b in data), "uninstall.bat должен быть чистым ASCII")
        self.assertEqual(data.count(b"\r\n"), data.count(b"\n"), "нужны переводы строк CRLF")
        text = data.decode("ascii")

    def test_uninstall_removes_everything(self):
        text = (ROOT / "uninstall.bat").read_bytes().decode("ascii")
        for need in ('CurrentVersion\\Uninstall\\YouTubeStudio', "YouTube Studio.lnk",
                     '%PUBLIC%\\YouTubeStudio', "python-by-studio.txt", "python-3.12.10-amd64.exe",
                     'rmdir /s /q "%ROOT%"', "youtube-studio-setup.log",
                     "youtube-studio-payload.zip", "winget uninstall", "Python312"):
            self.assertIn(need, text, f"удаление должно зачищать: {need}")

    def test_uninstall_survives_locked_files(self):
        """Батник не может удалить сам себя и работающий python.exe — нужен обход."""
        text = (ROOT / "uninstall.bat").read_bytes().decode("ascii")
        # 1) перезапуск из TEMP, чтобы папку программы можно было удалить
        self.assertIn("%TEMP%\\yt-studio-uninstall.bat", text)
        self.assertIn('copy /y "%~f0"', text)
        # 2) гасим процессы студии, которые держат файлы
        self.assertIn("YouTubeStudio*", text)
        self.assertIn("Stop-Process", text)
        # 3) повторные попытки удаления
        self.assertIn("for /l %%i in (1,1,6) do", text)
        self.assertIn(":done", text)
        # 4) никаких русских букв: cmd.exe в OEM-кодировке их не переварит
        self.assertTrue(all(ord(ch) < 128 for ch in text), "uninstall.bat должен быть чистым ASCII")

    def test_start_ps1_marks_python(self):
        data = (ROOT / "start.ps1").read_bytes()
        self.assertTrue(data.startswith(b"\xef\xbb\xbf"), "start.ps1 должен быть UTF-8 с BOM")
        text = data.decode("utf-8-sig")
        self.assertEqual(text.count("\r\n"), text.count("\n"), "нужны переводы строк CRLF")
        self.assertIn("python-by-studio.txt", text)
        self.assertIn("Refresh-Path", text)

    def test_marker_is_next_to_start(self):
        text = (ROOT / "start.ps1").read_bytes().decode("utf-8-sig")
        self.assertIn('Join-Path $root "python-by-studio.txt"', text)


if __name__ == "__main__":
    unittest.main()