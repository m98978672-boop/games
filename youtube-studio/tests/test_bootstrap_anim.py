"""Тесты самоустановки, анимаций из картинок и нормализации речи."""
from __future__ import annotations

import sys
import tempfile
import unittest
from pathlib import Path

ROOT = Path(__file__).resolve().parent.parent
sys.path.insert(0, str(ROOT))

from youtube_studio import animations, textnorm  # noqa: E402
from youtube_studio import visuals  # noqa: E402
from youtube_studio.bootstrap import build_report, human_size, ensure_ready  # noqa: E402
from youtube_studio.util import FFmpeg  # noqa: E402


class TestTextNorm(unittest.TestCase):
    def test_numbers_and_years(self):
        self.assertEqual(textnorm.normalize("5 фактов"), "пять фактов")
        self.assertEqual(textnorm.normalize("в 2015 году"), "в две тысячи пятнадцатый год")
        self.assertEqual(textnorm.normalize("в 1999-м"), "в тысяча девятьсот девяносто девятый")
        self.assertEqual(textnorm.normalize("2 000 000 зрителей"), "два миллиона зрителей")
        self.assertEqual(textnorm.normalize("3,5 км/ч"), "три запятая пять километров в час")
        self.assertEqual(textnorm.normalize("100%"), "сто процентов")

    def test_abbrev_and_pauses(self):
        self.assertIn("так далее", textnorm.normalize("Т.д."))
        self.assertIn("и тому подобное", textnorm.normalize("т.п."))
        self.assertNotIn("—", textnorm.normalize("Цена — 100 руб."))
        self.assertNotIn("«", textnorm.normalize("Он сказал: «Привет!»"))
        self.assertNotIn("…", textnorm.normalize("и ушёл…"))

    def test_no_digits_left(self):
        text = "В 2015 году вышло 2 млн копий, 15% роста, 3 кг, 7 м/с."
        out = textnorm.normalize(text)
        self.assertNotRegex(out, r"\d", out)

    def test_split_sentences(self):
        parts = textnorm.split_sentences("Первое. Второе! Третье?")
        self.assertEqual(len(parts), 3)

    def test_fractions_read_digit_by_digit(self):
        # Баг: «3,14» читалось как «три запятая четырнадцать», а «3,05» — как «три запятая пять»
        # (зритель слышал другое число). Теперь дробная часть идёт по цифрам.
        self.assertEqual(textnorm.normalize("3,14"), "три запятая один четыре")
        self.assertEqual(textnorm.normalize("3,05"), "три запятая ноль пять")
        self.assertEqual(textnorm.normalize("12,05%"), "двенадцать запятая ноль пять процентов")
        self.assertEqual(textnorm.normalize("0,5"), "ноль запятая пять")

    def test_fraction_with_big_unit(self):
        # Баг: «1,25 млн» читалось как «один запятая двадцать пять миллион» — неверное склонение
        self.assertEqual(textnorm.normalize("1,25 млн"), "один запятая два пять миллиона")
        self.assertEqual(textnorm.normalize("2,5 млн копий"), "два запятая пять миллиона копий")
        self.assertEqual(textnorm.normalize("5,7 млрд"), "пять запятая семь миллиарда")

    def test_minus_sign_kept(self):
        # Баг: «−3,5 °C» теряло знак минус и читалось как «три запятая пять градусов»
        self.assertEqual(textnorm.normalize("−3,5 °C"), "минус три запятая пять градусов Цельсия")
        self.assertEqual(textnorm.normalize("-5 градусов"), "минус пять градусов")
        # тире-разделитель и диапазоны не должны превращаться в «минус»
        self.assertEqual(textnorm.normalize("Итог — 2015 год"), "Итог, две тысячи пятнадцатый год")
        self.assertEqual(textnorm.normalize("3-5 лет"), "три-пять лет")

    def test_no_doubled_i_before_to_samo_podobnoe(self):
        # Баг: «и т.п.» превращалось в «и и тому подобное»
        out = textnorm.normalize("Т.д. и т.п., 3,5 км/ч!")
        self.assertEqual(out, "так далее и тому подобное, три запятая пять километров в час!")
        self.assertEqual(textnorm.normalize("и т.п."), "и тому подобное")
        self.assertNotIn("и и ", textnorm.normalize("и т.п."))


class TestAnimations(unittest.TestCase):
    def test_pick_deterministic(self):
        self.assertEqual(animations.pick(7), animations.pick(7))
        self.assertIn(animations.pick(7), animations.STYLES)
        styles = {animations.pick(i) for i in range(len(animations.STYLES))}
        self.assertEqual(styles, set(animations.STYLES))

    def test_all_styles_render(self):
        with tempfile.TemporaryDirectory() as td:
            td = Path(td)
            ff = FFmpeg(td)
            img = td / "ill.jpg"
            self.assertTrue(visuals.make_illustration(
                img, seed=5, preset="cosmos", kind="long", heading="Космос",
                text="Юпитер — крупнейшая планета", source_label="научные обзоры", fact_no=1,
            ))
            for i, style in enumerate(animations.STYLES):
                out = td / f"{style}.mp4"
                ok = animations.render(img, out, ff=ff, style=style, dur=2.0, w=960, h=540, fps=24, seed=i,
                                       dust_png=td / "dust.png", fill_color="0x05070f")
                self.assertTrue(ok, f"стиль {style} не отрисовался")
                p = ff.probe(out)
                self.assertEqual((p["width"], p["height"]), (960, 540), style)
                self.assertGreater(p["duration"], 1.5, style)
                self.assertTrue(ff.decode_check(out), style)


class TestBootstrap(unittest.TestCase):
    def test_human_size(self):
        self.assertEqual(human_size(0), "0 Б")
        self.assertEqual(human_size(2048), "2.0 КБ")
        self.assertIn("МБ", human_size(5 * 1024 * 1024))

    def test_report_structure(self):
        with tempfile.TemporaryDirectory() as td:
            td = Path(td)
            report = build_report(ROOT, td, network=False, piper=True)
            self.assertTrue(report["components"])
            names = [c["name"] for c in report["components"]]
            self.assertIn("python", names)
            self.assertTrue(any("espeak-ng" in n for n in names), names)
            self.assertGreater(report["total_size"], 0)
            self.assertIn("size_h", report["components"][0])
            self.assertIn("where", report["components"][0])
            self.assertIn("disk_free_h", report)

    def test_piper_voices_offline_report(self):
        from youtube_studio.bootstrap import piper_voices

        with tempfile.TemporaryDirectory() as td:
            rep = piper_voices(Path(td), network=False)
            self.assertEqual(len(rep), 4)
            self.assertTrue(all("пропущен" in v["status"] or "уже установлен" in v["status"] for v in rep))

    def test_ensure_ready_idempotent(self):
        with tempfile.TemporaryDirectory() as td:
            td = Path(td)
            r1 = ensure_ready(ROOT, td, network=False, piper=False, quiet=True, force=True)
            r2 = ensure_ready(ROOT, td, network=False, piper=False, quiet=True)
            self.assertEqual(r1["generated_at"], r2["generated_at"])
            self.assertTrue((td / "install_report.json").is_file())


if __name__ == "__main__":
    unittest.main()