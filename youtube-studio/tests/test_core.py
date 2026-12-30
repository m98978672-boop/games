"""Офлайн-тесты YouTube Studio (без интернета, без ИИ-сервисов, без OAuth).

Запуск:  python -m unittest discover -s youtube-studio/tests -v
"""
from __future__ import annotations

import json
import random
import sys
import tempfile
import time
import unittest
from datetime import datetime, timedelta, timezone
from pathlib import Path

ROOT = Path(__file__).resolve().parent.parent
sys.path.insert(0, str(ROOT))

from youtube_studio import templates  # noqa: E402
from youtube_studio.config import Config  # noqa: E402
from youtube_studio.llm import LLM  # noqa: E402
from youtube_studio.util import atomic_write_json, atomic_write_text, human_duration, read_json  # noqa: E402
from youtube_studio.youtube import next_publish_slot, to_yt_time  # noqa: E402


class TestUtil(unittest.TestCase):
    def test_human_duration(self):
        self.assertEqual(human_duration(45), "45 с")
        self.assertEqual(human_duration(754), "12 мин 34 с")
        self.assertEqual(human_duration(3725), "1 ч 02 мин")

    def test_atomic_write(self):
        with tempfile.TemporaryDirectory() as td:
            p = Path(td) / "sub" / "x.json"
            atomic_write_json(p, {"a": 1})
            self.assertEqual(read_json(p), {"a": 1})
            atomic_write_text(p, "hello")
            self.assertEqual(p.read_text(encoding="utf-8"), "hello")


class TestConfig(unittest.TestCase):
    def test_defaults_and_env(self):
        with tempfile.TemporaryDirectory() as td:
            cfg = Config(td)
            self.assertEqual(cfg.get("format"), "both")
            self.assertEqual(cfg.get("shorts_duration_s"), 45)
            self.assertEqual(cfg.get("publish_mode"), "auto")
            cfg.set("shorts_duration_s", "9999")  # клампится к 60
            self.assertEqual(cfg.get("shorts_duration_s"), 60)
            cfg.set("format", "что-то")  # невалидное значение → дефолт
            self.assertEqual(cfg.get("format"), "both")
            cfg.set("autonomy", "true")
            self.assertTrue(cfg.get("autonomy"))
            cfg.save()
            cfg2 = Config(td)
            self.assertTrue(cfg2.get("autonomy"))

    def test_secrets_masked(self):
        with tempfile.TemporaryDirectory() as td:
            cfg = Config(td)
            cfg.set("llm_api_key", "sk-secret")
            snap = cfg.snapshot()
            self.assertEqual(snap["llm_api_key"], "***")
            self.assertEqual(cfg.get("llm_api_key"), "sk-secret")


class TestTemplates(unittest.TestCase):
    def test_plan_and_scenes_lengths(self):
        rng = random.Random(42)
        used: list[str] = []
        for kind, target in (("shorts", 600), ("long", 3000)):
            plan = templates.plan_template(kind, rng, used)
            used.append(plan["topic_key"])
            self.assertTrue(plan["title"])
            self.assertTrue(plan["tags"])
            data = templates.scenes_template(plan, 0, target, rng, kind)
            scenes = data["scenes"]
            self.assertGreaterEqual(len(scenes), 2)
            total = sum(len(s["text"]) for s in scenes)
            self.assertGreaterEqual(total, target * 0.8)
            for s in scenes:
                self.assertGreaterEqual(len(s["text"]), 40)
                self.assertIn(s["preset"], templates.__dict__ and ("cosmos", "ocean", "forest", "neon", "sunset", "calm", "fire", "mono"))

    def test_custom_topic_scenes(self):
        rng = random.Random(7)
        plan = templates.plan_custom("shorts", "Почему небо голубое", rng)
        self.assertTrue(plan["topic_key"].startswith("custom:"))
        data = templates.scenes_about(plan, 0, 500, rng, "shorts")
        self.assertGreaterEqual(len(data["scenes"]), 2)

    def test_unique_topics_preferred(self):
        rng = random.Random(1)
        used = [t["key"] for t in templates._TOPIC_BANK[:-1]]
        plan = templates.plan_template("long", rng, used)
        self.assertEqual(plan["topic_key"], templates._TOPIC_BANK[-1]["key"])


class TestLLMHelpers(unittest.TestCase):
    def test_extract_json_fenced(self):
        text = 'Вот план:\n```json\n{"title": "Тест", "tags": ["a","b"]}\n```\nНадеюсь, помог.'
        data = LLM.extract_json(text)
        self.assertEqual(data["title"], "Тест")

    def test_extract_json_trailing_commas(self):
        text = 'шум {"a": 1, "b": [1, 2,],} ещё шум'
        self.assertEqual(LLM.extract_json(text), {"a": 1, "b": [1, 2]})

    def test_extract_json_invalid(self):
        with self.assertRaises(Exception):
            LLM.extract_json("просто текст без json")

    def test_normalize_scenes_rejects_short(self):
        with self.assertRaises(Exception):
            LLM._normalize_scenes({"scenes": [{"text": "мало"}, {"text": "мало"}]}, "long", 3000)

    def test_template_backend_no_network(self):
        with tempfile.TemporaryDirectory() as td:
            cfg = Config(td)
            cfg.data["llm_base_url"] = "http://127.0.0.1:1"  # заведомо недоступный адрес
            llm = LLM(cfg, td)
            self.assertEqual(llm.backend, "template")
            plan = llm.make_plan("shorts", [], random.Random(3))
            self.assertIn(plan["source"], ("templates",))
            data = llm.make_scenes(plan, 0, "", 600, "shorts", random.Random(3))
            self.assertEqual(data["source"], "templates")
            self.assertGreaterEqual(len(data["scenes"]), 2)


class TestScheduling(unittest.TestCase):
    def test_next_slot_is_future_and_respects_gap(self):
        with tempfile.TemporaryDirectory() as td:
            cfg = Config(td)
            cfg.data["slot_shorts"] = "09:00,13:00,18:00"
            cfg.data["min_gap_min"] = 120
            now = datetime(2026, 1, 10, 10, 0, tzinfo=timezone(timedelta(hours=3)))
            slot = next_publish_slot(cfg, "shorts", [], now=now)
            self.assertGreater(slot, now + timedelta(minutes=20))
            # слоты только из списка
            self.assertIn((slot.hour, slot.minute), [(9, 0), (13, 0), (18, 0)])
            # занятый слот пропускается
            busy = [{"kind": "shorts", "publish_at": to_yt_time(slot)}]
            slot2 = next_publish_slot(cfg, "shorts", busy, now=now)
            self.assertGreaterEqual(abs((slot2 - slot).total_seconds()), 120 * 60 - 1)


class TestStoreAndPanelHelpers(unittest.TestCase):
    def test_store_crud(self):
        from youtube_studio.store import Store

        with tempfile.TemporaryDirectory() as td:
            store = Store(Path(td) / "studio.db")
            vid = store.create_video("shorts", title="Тест")
            store.update_video(vid, status="rendered", duration_s=12.5, meta={"tags": ["a"]})
            v = store.get_video(vid)
            self.assertEqual(v["status"], "rendered")
            self.assertEqual(v["meta"]["tags"], ["a"])
            eid = store.add_event("info", "тест", "сообщение")
            events = store.events_since(eid - 1)
            self.assertTrue(any(e["message"] == "сообщение" for e in events))
            store.delete_video(vid)
            self.assertIsNone(store.get_video(vid))

    def test_qr_outputs(self):
        from youtube_studio.panel import qr_ascii, qr_svg

        url = "http://192.168.1.5:8780/?k=secret-token-123"
        ascii_qr = qr_ascii(url)
        self.assertTrue(any(ch in ascii_qr for ch in "█▀▄"))
        svg = qr_svg(url)
        self.assertIn("<svg", svg)


if __name__ == "__main__":
    unittest.main()