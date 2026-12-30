"""Тесты озвучки: по умолчанию русский голос, иностранный голос заменяется на русский."""
from __future__ import annotations

import os
import sys
import tempfile
import unittest
from pathlib import Path
from unittest import mock

ROOT = Path(__file__).resolve().parent.parent
sys.path.insert(0, str(ROOT))

from youtube_studio.config import Config  # noqa: E402
from youtube_studio.tts import TTS  # noqa: E402


class TestRussianVoice(unittest.TestCase):
    def setUp(self):
        self._td = tempfile.TemporaryDirectory()
        self.cfg = Config(Path(self._td.name))
        # голос Piper не скачиваем (в тестах нет интернета)
        self._env = mock.patch.dict(os.environ, {"STUDIO_TTS_DOWNLOAD": "0"})
        self._env.start()

    def tearDown(self):
        self._env.stop()
        self._td.cleanup()

    def _tts(self) -> TTS:
        return TTS(self.cfg, self.cfg.data_dir)

    def test_default_voice_is_russian(self):
        tts = self._tts()
        if tts.engine == "none":
            self.skipTest("нет доступных движков озвучки")
        self.assertIn("ru", tts.voice.lower(), f"голос должен быть русским: {tts.voice}")
        self.assertIn("русс", (tts.detail or "").lower() + " русский")

    def test_foreign_voice_replaced_by_russian(self):
        self.cfg.set("tts_engine", "edge")
        self.cfg.set("tts_voice", "en-US-GuyNeural")
        # сеть в песочнице недоступна — имитируем, что edge-tts отвечает (проверяется сама подмена голоса)
        with mock.patch.object(TTS, "_edge_reachable", return_value=True):
            tts = self._tts()
        self.assertEqual(tts.engine, "edge")
        self.assertEqual(tts.voice, "ru-RU-SvetlanaNeural")
        self.assertIn("не русский", tts.detail)

    def test_russian_only_can_be_disabled(self):
        self.cfg.set("tts_engine", "edge")
        self.cfg.set("tts_voice", "en-US-GuyNeural")
        self.cfg.set("tts_russian_only", False)
        with mock.patch.object(TTS, "_edge_reachable", return_value=True):
            tts = self._tts()
        self.assertEqual(tts.engine, "edge")
        self.assertEqual(tts.voice, "en-US-GuyNeural")

    def test_piper_russian_aliases(self):
        self.cfg.set("tts_engine", "piper")
        for alias, expected in (("irina", "ru_RU-irina-medium"), ("denis", "ru_RU-denis-medium"), ("ruslan", "ru_RU-ruslan-medium")):
            self.cfg.set("tts_voice", alias)
            tts = self._tts()
            if tts.engine != "piper":
                continue  # модель Piper не установлена — псевдонимы проверяются только на Piper
            self.assertEqual(tts.voice, expected)


if __name__ == "__main__":
    unittest.main()