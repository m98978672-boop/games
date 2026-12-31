"""Тесты настольного приложения (tkinter-панель без браузера)."""
from __future__ import annotations

import io
import json
import sys
import tempfile
import unittest
import urllib.request
from pathlib import Path
from unittest import mock

ROOT = Path(__file__).resolve().parent.parent
sys.path.insert(0, str(ROOT))

from youtube_studio import desktop  # noqa: E402


class FakeResp:
    def __init__(self, payload: dict) -> None:
        self._data = json.dumps(payload).encode("utf-8")

    def read(self) -> bytes:
        return self._data

    def __enter__(self):
        return self

    def __exit__(self, *a):
        return False


class TestDesktop(unittest.TestCase):
    def test_panel_url_carries_token(self):
        p = desktop.Panel(8780, "SECRET")
        self.assertEqual(p._url("/api/state?since=0"), "http://127.0.0.1:8780/api/state?since=0&k=SECRET")
        self.assertEqual(p._url("/api/control"), "http://127.0.0.1:8780/api/control?k=SECRET")

    def test_panel_without_token(self):
        p = desktop.Panel(9000, "")
        self.assertEqual(p._url("/health"), "http://127.0.0.1:9000/health")

    def test_get_parses_json(self):
        p = desktop.Panel(8780, "T")
        with mock.patch.object(urllib.request, "urlopen", return_value=FakeResp({"ok": True, "x": 1})):
            self.assertEqual(p.get("/api/state?since=0"), {"ok": True, "x": 1})

    def test_post_sends_json(self):
        p = desktop.Panel(8780, "T")
        captured = {}

        def fake(req, timeout=None):
            captured["url"] = req.full_url
            captured["data"] = req.data
            return FakeResp({"ok": True})

        with mock.patch.object(urllib.request, "urlopen", side_effect=fake):
            self.assertEqual(p.post("/api/control", {"action": "start"}), {"ok": True})
        self.assertEqual(json.loads(captured["data"]), {"action": "start"})
        self.assertIn("k=T", captured["url"])

    def test_read_token(self):
        with tempfile.TemporaryDirectory() as td:
            self.assertEqual(desktop.read_token(Path(td)), "")
            (Path(td) / "panel_token.txt").write_text("abc123\n", encoding="utf-8")
            self.assertEqual(desktop.read_token(Path(td)), "abc123")

    def test_native_window_and_tabs(self):
        src = (ROOT / "youtube_studio" / "desktop.py").read_text(encoding="utf-8")
        for need in ("tk.Tk", "ttk.Notebook", "Обзор", "Каталоги", "Видео", "Комментарии",
                     "Деньги", "Обновление", "/api/state", "/api/catalogs", "/api/videos",
                     "/api/comments", "/api/money", "/api/update", "launch_studio"):
            self.assertIn(need, src, f"в настольной панели должно быть: {need}")
        # окно общается с панелью по HTTP, а не открывает браузер
        self.assertIn("http://127.0.0.1:", src)

    def test_desktop_is_stdlib_only(self):
        """Модуль настольной панели не должен тянуть fastapi/uvicorn (только stdlib)."""
        src = (ROOT / "youtube_studio" / "desktop.py").read_text(encoding="utf-8")
        for mod in ("fastapi", "uvicorn", "PIL", "starlette"):
            self.assertNotIn(f"import {mod}", src, f"{mod} не должен импортироваться desktop.py")
        self.assertIn("tkinter", src)

    def test_dispatch_and_gui_button(self):
        main_src = (ROOT / "youtube_studio" / "__main__.py").read_text(encoding="utf-8")
        self.assertIn('"desktop"', main_src)
        gui_src = (ROOT / "youtube_studio" / "gui.py").read_text(encoding="utf-8")
        self.assertIn("Настольная панель", gui_src)
        self.assertIn("_open_desktop", gui_src)

    def test_desktop_is_in_archive(self):
        import zipfile

        sys.path.insert(0, str(ROOT))
        import make_zip

        z = zipfile.ZipFile(io.BytesIO(make_zip.build_zip(ROOT)))
        self.assertIn("YouTube-Studio/youtube_studio/desktop.py", z.namelist())


if __name__ == "__main__":
    unittest.main()


class _FakeWidget:
    """Заглушка виджета tkinter: любой метод — no-op, чтобы прогнать логику окна без GUI."""

    def __init__(self, *args, **kwargs):
        self.kw = dict(kwargs)

    def configure(self, *args, **kwargs):
        self.kw.update(kwargs)

    config = configure

    def __getattr__(self, name):
        def _noop(*a, **k):
            return None

        return _noop


class _FakePanel:
    def __init__(self, payload):
        self.payload = payload

    def get(self, path, timeout=6.0):
        return self.payload

    def post(self, path, payload=None, timeout=10.0):
        return {"ok": True}

    def alive(self):
        return True


class TestDesktopLogic(unittest.TestCase):
    """Логика окна (сборка, разбор /api/state, вкладки) без настоящего tkinter."""

    def setUp(self):
        import types

        self._saved = {k: sys.modules.get(k) for k in ("tkinter", "tkinter.ttk")}
        tk_mod = types.ModuleType("tkinter")
        for name in ("Tk", "Frame", "Label", "Text", "Listbox", "Scrollbar", "Entry", "Button",
                     "Toplevel", "StringVar", "BooleanVar", "IntVar"):
            setattr(tk_mod, name, _FakeWidget)
        ttk_mod = types.ModuleType("tkinter.ttk")
        for name in ("Style", "Notebook", "Frame", "Label", "Button", "Entry", "Checkbutton", "Progressbar",
                     "Combobox"):
            setattr(ttk_mod, name, _FakeWidget)
        tk_mod.ttk = ttk_mod
        sys.modules["tkinter"] = tk_mod
        sys.modules["tkinter.ttk"] = ttk_mod

    def tearDown(self):
        for k, v in self._saved.items():
            if v is None:
                sys.modules.pop(k, None)
            else:
                sys.modules[k] = v

    def _app(self, payload=None):
        payload = payload or {
            "state": {"status": "idle", "stage_label": "", "detail": ""},
            "engines": {"llm": {"name": "шаблоны", "ready": False, "detail": ""}},
            "stats": {"total": 1, "shorts": 1, "longs": 0, "published": 0, "error": 0, "disk_free_gb": 16.1},
            "server": {"port": 8780},
            "catalog": {"label": "Видеообзоры → Игры"},
            "comments": {"new": 0},
            "new_events": [{"id": 1, "ts": "2026-01-01T10:00:00", "level": "info", "stage": "тест", "message": "привет"}],
            "last_event_id": 1,
        }
        return desktop.App(_FakeWidget(), _FakePanel(payload), desktop.DEFAULT_DATA_DIR, 8780)

    def test_wizard_has_four_steps_and_hint(self):
        app = self._app()
        app._yt_wizard()
        self.assertEqual(set(app._yt_wizard_ui), {"s1", "s2", "s3", "s4", "hint"})
        app._yt_wizard_show(True, {"secrets": {"found": False}, "redirect_uris": ["http://localhost:8780/oauth2callback"]}, {"connected": False})
        self.assertTrue(app._yt_wizard_ui["hint"].kw["text"].startswith("Сейчас: Шаг 2–3"))
        app._yt_wizard_show(True, {"secrets": {"found": True}}, {"connected": True})
        self.assertIn("Готово", app._yt_wizard_ui["hint"].kw["text"])
        self.assertEqual(app._yt_wizard_ui["s1"].kw["text"], "готово")
        app._yt_wizard_close()
        self.assertIsNone(app._yt_wizard_win)

    def test_device_window_shows_code(self):
        app = self._app()
        app._show_yt_device({"user_code": "ABCD-EFGH", "device_code": "dc-1", "expires_in": 600,
                             "verification_url": "https://www.google.com/device",
                             "qr": "https://www.google.com/device?user_code=ABCD-EFGH"})
        self.assertEqual(app._yt_device_ui["code"], "ABCD-EFGH")
        self.assertEqual(app._yt_device_ui["device_code"], "dc-1")
        app._yt_device_result({"status": "pending"})
        self.assertIn("жду", app._yt_device_ui["status"].kw["text"])
        app._yt_device_result({"status": "ok"})
        self.assertTrue(app._yt_device_ui.get("done"))
        self.assertIn("готово", app._yt_device_ui["status"].kw["text"])
        app._yt_device_close()
        self.assertIsNone(app._yt_device_win)

    def test_device_error_is_shown_not_swallowed(self):
        app = self._app()
        app._show_yt_device({"user_code": "ABCD-EFGH", "device_code": "dc-1", "expires_in": 600,
                             "verification_url": "https://www.google.com/device", "qr": "https://x"})
        app._yt_device_fail("нет файла client_secret.json")
        self.assertIn("нет файла", app.lbl_yt_hint.kw["text"])
        app._yt_device_result({"status": "error", "error": "invalid_client"})
        self.assertIn("invalid_client", app._yt_device_ui["status"].kw["text"])

    def test_builds_and_applies_state(self):
        app = self._app()
        app._on_state(self._app().panel.payload, "")
        self.assertEqual(app.last_event_id, 1)

    def test_missing_panel_switches_to_start_button(self):
        app = self._app()
        app._on_state(None, "Connection refused")
        self.assertEqual(app.btn_launch.kw.get("state"), "normal")

    def test_tab_renderers(self):
        app = self._app()
        app._show_catalogs([("games", "Видеообзоры → Игры")], {"label": "Видеообзоры → Игры"})
        self.assertEqual(app.catalogs, [("games", "Видеообзоры → Игры")])
        app._show_videos([{"id": 1, "status": "rendered", "title": "Тест"}])
        self.assertEqual(len(app.videos), 1)
        app._show_comments([{"id": 1, "status": "new", "text": "круто"}])
        self.assertEqual(len(app.comments), 1)
        app._show_money({"money": {"total": 12.5, "count": 1, "entries": [{"amount": 12.5, "note": "выплата"}]},
                         "payout": {"where": "AdSense"}})
        app._show_update({"current": "1.0.11", "latest": "1.0.11", "available": False})
        app._log("проверка", "ok")
