"""Регрессии: падение _pip_install (TypeError) и блокировка старта на скачивании голоса."""
from __future__ import annotations

import sys
import tempfile
import unittest
from pathlib import Path
from unittest import mock

ROOT = Path(__file__).resolve().parent.parent
sys.path.insert(0, str(ROOT))

from youtube_studio import bootstrap  # noqa: E402
from youtube_studio import tts as tts_mod  # noqa: E402
from youtube_studio.config import Config  # noqa: E402


class TestPipInstall(unittest.TestCase):
    def test_pip_install_returns_list_of_dicts(self):
        """_installed_packages() отдаёт dict; раньше по нему итерировались как по списку → TypeError."""
        before = {"pip": {"name": "pip", "version": "1", "size": 1, "location": ""}}
        after = {"pip": {"name": "pip", "version": "1", "size": 1, "location": ""},
                 "fastapi": {"name": "fastapi", "version": "0.170", "size": 100, "location": ""}}
        proc = mock.Mock(returncode=0, stdout="ok", stderr="")
        with tempfile.TemporaryDirectory() as td:
            req = Path(td) / "requirements.txt"
            req.write_text("fastapi\n", encoding="utf-8")
            with mock.patch.object(bootstrap, "_installed_packages", side_effect=[before, after]), \
                    mock.patch.object(bootstrap.subprocess, "run", return_value=proc):
                ok, out, fresh = bootstrap._pip_install(Path(td), req)
        self.assertTrue(ok, out)
        self.assertIsInstance(fresh, list, "должен быть список пакетов")
        self.assertTrue(all(isinstance(x, dict) for x in fresh), f"элементы — словари, а не строки: {fresh!r}")
        self.assertEqual([x["name"] for x in fresh], ["fastapi"])

    def test_pip_install_reports_failure_without_crash(self):
        proc = mock.Mock(returncode=1, stdout="boom", stderr="boom")
        with tempfile.TemporaryDirectory() as td:
            req = Path(td) / "requirements.txt"
            req.write_text("fastapi\n", encoding="utf-8")
            with mock.patch.object(bootstrap, "_installed_packages", return_value={}), \
                    mock.patch.object(bootstrap.subprocess, "run", return_value=proc):
                ok, out, fresh = bootstrap._pip_install(Path(td), req)
        self.assertFalse(ok)
        self.assertIn("boom", out)
        self.assertEqual(fresh, [])


class TestStartupDoesNotBlock(unittest.TestCase):
    def test_allow_download_false_skips_download(self):
        """Сборка контекста не должна качать голос: иначе панель не поднимается минутами."""
        with tempfile.TemporaryDirectory() as td:
            cfg = Config(td)
            cfg.set("tts_engine", "auto")
            cfg.set("tts_voice", "irina")

            def boom(*a, **k):
                raise AssertionError("скачивание не должно запускаться при allow_download=False")

            with mock.patch.object(tts_mod, "download_piper_voice", side_effect=boom), \
                    mock.patch.dict("os.environ", {"STUDIO_TTS_DOWNLOAD": "1"}):
                t = tts_mod.TTS(cfg, td, None, allow_download=False)
            info = t.info()
            self.assertFalse(t._download_attempted, "попытки скачивания быть не должно")
            self.assertNotEqual(info["engine"], "piper")
            self.assertIn(info["engine"], ("espeak", "edge"), "офлайн-голос должен остаться")

    def test_download_allowed_when_requested(self):
        with tempfile.TemporaryDirectory() as td:
            cfg = Config(td)
            cfg.set("tts_engine", "auto")
            cfg.set("tts_voice", "irina")
            calls: list[str] = []

            def fake_download(voice, tts_dir, on_progress=None):
                calls.append(voice)
                raise RuntimeError("нет зеркал")

            with mock.patch.object(tts_mod, "download_piper_voice", side_effect=fake_download), \
                    mock.patch.dict("os.environ", {"STUDIO_TTS_DOWNLOAD": "1"}):
                tts_mod.TTS(cfg, td, None, allow_download=True)
            self.assertEqual(calls, ["ru_RU-irina-medium"], "при allow_download=True скачивание пробуется")

    def test_context_builds_without_download(self):
        src = (ROOT / "youtube_studio" / "cli.py").read_text(encoding="utf-8")
        self.assertIn("allow_download=False", src, "build_context обязан собирать TTS без докачки")
        self.assertIn("def _warm_voice", src, "докачка голоса — отдельная фоновая функция")
        self.assertIn("load_or_create_token(Path(args.data_dir).resolve())", src,
                      "токен должен создаваться до сборки контекста")


if __name__ == "__main__":
    unittest.main()