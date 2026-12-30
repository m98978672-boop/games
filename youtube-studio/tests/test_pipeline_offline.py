"""Сквозной офлайн-тест: конвейер делает реальные MP4 (Shorts и длинный) в демо-режиме.

Долгий тест (~1-2 минуты). Запуск: python -m unittest youtube-studio/tests/test_pipeline_offline.py
"""
from __future__ import annotations

import sys
import tempfile
import unittest
from pathlib import Path

ROOT = Path(__file__).resolve().parent.parent
sys.path.insert(0, str(ROOT))

from youtube_studio.cli import build_context  # noqa: E402
from youtube_studio.util import FFmpeg  # noqa: E402


class TestOfflinePipeline(unittest.TestCase):
    def test_shorts_and_long(self):
        with tempfile.TemporaryDirectory() as td:
            ctx = build_context(td, demo=True)
            # Укоротим ролики, чтобы тест шёл быстро (значения ниже минимума формы — только для теста)
            ctx.cfg.data["shorts_duration_s"] = 20
            ctx.cfg.data["long_duration_min"] = 0.4
            ff: FFmpeg = ctx.ffmpeg

            # --- Shorts
            vid1 = ctx.pipeline.produce_now("shorts")
            v1 = ctx.store.get_video(vid1)
            self.assertEqual(v1["status"], "rendered")
            self.assertTrue(Path(v1["path"]).is_file())
            self.assertTrue(Path(v1["thumb"]).is_file())
            self.assertTrue(Path(v1["srt"]).is_file())
            p1 = ff.probe(v1["path"])
            self.assertEqual((p1["width"], p1["height"]), (1080, 1920))
            self.assertGreater(p1["duration"], 15)
            self.assertTrue(p1["has_audio"])
            self.assertTrue(ff.decode_check(v1["path"]))

            # --- Длинный
            vid2 = ctx.pipeline.produce_now("long")
            v2 = ctx.store.get_video(vid2)
            self.assertEqual(v2["status"], "rendered")
            p2 = ff.probe(v2["path"])
            self.assertEqual((p2["width"], p2["height"]), (1920, 1080))
            self.assertGreater(p2["duration"], 15)
            self.assertTrue(ff.decode_check(v2["path"]))

            # --- События и статистика
            self.assertGreaterEqual(ctx.store.count_videos(), 2)
            events = ctx.store.recent_events(50)
            self.assertTrue(any(e["stage"] == "сборка" for e in events))

    def test_custom_topic_fallback(self):
        with tempfile.TemporaryDirectory() as td:
            ctx = build_context(td, demo=True)
            ctx.cfg.data["shorts_duration_s"] = 20
            vid = ctx.pipeline.produce_now("shorts", "Почему небо голубое")
            v = ctx.store.get_video(vid)
            self.assertEqual(v["status"], "rendered")
            self.assertEqual(v["title"], "Почему небо голубое")
            self.assertTrue(ctx.ffmpeg.decode_check(v["path"]))


if __name__ == "__main__":
    unittest.main()