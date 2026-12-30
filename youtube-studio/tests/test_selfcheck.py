"""Тесты самопроверки и исправленных багов (POST-body панели, детерминированные seed, edge-проба, таймауты)."""
from __future__ import annotations

import sys
import tempfile
import unittest
from pathlib import Path

ROOT = Path(__file__).resolve().parent.parent
sys.path.insert(0, str(ROOT))

from youtube_studio import bootstrap, selfcheck  # noqa: E402
from youtube_studio.cli import build_context  # noqa: E402
from youtube_studio.pipeline import Pipeline  # noqa: E402


class TestSelfCheck(unittest.TestCase):
    def test_selfcheck_runs(self):
        with tempfile.TemporaryDirectory() as td:
            ctx = build_context(td, demo=True)
            rep = selfcheck.run_checks(ctx)
            self.assertTrue(rep["checks"], "список проверок пуст")
            names = [c["name"] for c in rep["checks"]]
            for must in ("Python и окружение", "ffmpeg", "Голос (озвучка)", "Каталоги", "Анимации из картинок", "Текст для озвучки"):
                self.assertIn(must, names, names)
            voice = [c for c in rep["checks"] if c["name"] == "Голос (озвучка)"][0]
            self.assertTrue(voice["ok"], voice["detail"])
            # YouTube не подключён в песочнице, Piper-моделей нет — это информационные проверки,
            # они не должны валить итоговое «всё в порядке»
            fatal_bad = [c for c in rep["checks"] if not c["ok"] and c.get("fatal", True)]
            self.assertFalse(fatal_bad, fatal_bad)
            self.assertTrue(rep["ok"])
            infos = {c["name"] for c in rep["checks"] if not c.get("fatal", True)}
            self.assertIn("YouTube", infos)
            self.assertIn("Голоса Piper", infos)
            text = selfcheck.format_text(rep)
            self.assertIn("Самопроверка YouTube Studio", text)
            self.assertIn("Итог:", text)

    def test_check_catches_exception(self):
        def boom():
            raise RuntimeError("бум")

        c = selfcheck._check("тест", boom)
        self.assertFalse(c["ok"])
        self.assertIn("бум", c["detail"])


class TestFixedBugs(unittest.TestCase):
    def test_stable_seed_is_deterministic(self):
        a = Pipeline._stable_seed("Космос|0|текст")
        b = Pipeline._stable_seed("Космос|0|текст")
        self.assertEqual(a, b)
        self.assertTrue(0 <= a < 100000)
        self.assertNotEqual(a, Pipeline._stable_seed("Космос|1|текст"))

    def test_edge_probe_offline_is_fast_and_safe(self):
        """Проба edge-tts в песочнице (без сети) не должна падать и висеть дольше ~8 с."""
        import time

        from youtube_studio.tts import TTS

        t0 = time.time()
        ok = TTS._edge_reachable("ru-RU-SvetlanaNeural", timeout=3.0)
        dt = time.time() - t0
        self.assertFalse(ok)
        self.assertLess(dt, 12.0, f"проба edge заняла {dt:.1f} с")

    def test_bootstrap_single_voice_retry(self):
        """ensure_ready с одним голосом и крошечным таймаутом не должен висеть и не должен ронять старт."""
        with tempfile.TemporaryDirectory() as td:
            td = Path(td)
            rep = bootstrap.ensure_ready(
                ROOT, td, network=True, piper=True, quiet=True, force=True,
                piper_want=("ru_RU-irina-medium",), piper_timeout=0.5,
            )
            voices = [c for c in rep["components"] if c["name"].startswith("голос Piper")]
            self.assertEqual(len(voices), 1, voices)
            status = str(voices[0]["status"])
            self.assertTrue(
                any(word in status for word in ("скачан", "уже установлен", "пропущен", "не скачан")),
                status,
            )

    def test_install_report_written(self):
        with tempfile.TemporaryDirectory() as td:
            td = Path(td)
            bootstrap.ensure_ready(ROOT, td, network=False, piper=False, quiet=True, force=True)
            saved = bootstrap.load_report(td)
            self.assertTrue(saved["components"])
            self.assertIn("total_h", saved)


if __name__ == "__main__":
    unittest.main()