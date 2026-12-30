"""Тесты «в видео есть звук и картинки-доказательства» (офлайн, espeak-ng + локальные факт-карточки).

Проверяем:
1) espeak-ng синтезирует русскую речь (не тишина) — волновой файл и громкость в dB;
2) локальная иллюстрация рисуется с плашкой «ФАКТ N» и источником (цвет плашки = accent палитры);
3) сквозной демо-ролик: в миксе есть громкий голос, а в кадре — картинка-доказательство.
"""
from __future__ import annotations

import re
import sys
import tempfile
import unittest
from pathlib import Path

ROOT = Path(__file__).resolve().parent.parent
sys.path.insert(0, str(ROOT))

from youtube_studio import visuals  # noqa: E402
from youtube_studio.cli import build_context  # noqa: E402
from youtube_studio.util import FFmpeg  # noqa: E402


def _volume(ff: FFmpeg, path) -> tuple[float, float]:
    """(mean_volume, max_volume) в dB через ffmpeg volumedetect (нужен loglevel info)."""
    import subprocess

    proc = subprocess.run(
        [ff.binary, "-hide_banner", "-nostdin", "-i", str(path), "-af", "volumedetect", "-f", "null", "-"],
        capture_output=True, text=True, timeout=600,
    )
    text = proc.stderr or ""
    mean = re.search(r"mean_volume:\s*(-?[\d.]+)\s*dB", text)
    mx = re.search(r"max_volume:\s*(-?[\d.]+)\s*dB", text)
    return float(mean.group(1)) if mean else -99.0, float(mx.group(1)) if mx else -99.0


def _accent_rgb(hex_value: str) -> tuple[int, int, int]:
    raw = str(hex_value).replace("0x", "").ljust(6, "0")[:6]
    return int(raw[0:2], 16), int(raw[2:4], 16), int(raw[4:6], 16)


class TestEspeakVoice(unittest.TestCase):
    def test_espeak_synth_is_not_silence(self):
        """Демо-режим берёт espeak-ng; синтез даёт слышимый звук, а не тишину."""
        with tempfile.TemporaryDirectory() as td:
            ctx = build_context(td, demo=True)
            self.assertEqual(ctx.tts.engine, "espeak", ctx.tts.detail)
            self.assertIn("espeak", ctx.tts.detail.lower())
            wav = Path(td) / "voice.wav"
            dur = ctx.tts.synth(
                "Привет! Это русская озвучка для видеообзора. Пять фактов о космосе — прямо сейчас.", wav
            )
            self.assertGreater(dur, 2.0)
            self.assertGreater(wav.stat().st_size, 8000)
            mean, mx = _volume(ctx.ffmpeg, wav)
            self.assertGreater(mx, -8.0, f"громкость пика {mx} dB — это тишина")
            self.assertGreater(mean, -40.0, f"средняя громкость {mean} dB — это тишина")


class TestIllustrations(unittest.TestCase):
    def test_fact_card_has_badge_and_source(self):
        from PIL import Image

        palette = visuals.preset_palette("cosmos")
        accent = _accent_rgb(palette["accent"])
        with tempfile.TemporaryDirectory() as td:
            out = Path(td) / "ill.jpg"
            ok = visuals.make_illustration(
                out, seed=7, preset="cosmos", kind="long",
                heading="Планеты Солнечной системы", text="Юпитер — крупнейшая планета",
                source_label="Steam · Ведьмак 3 (2015)", fact_no=3,
            )
            self.assertTrue(ok)
            self.assertGreater(out.stat().st_size, 20000)
            img = Image.open(out).convert("RGB")
            w, h = img.size
            self.assertEqual((w, h), (1920, 1080))
            # плашка «ФАКТ 3» в левом верхнем углу — цветом accent палитры
            px = img.getpixel((int(w * 0.055), int(h * 0.052)))
            dist = sum(abs(px[i] - accent[i]) for i in range(3))
            self.assertLess(dist, 60, f"плашка факта не найдена в углу (пиксель {px}, accent {accent})")

    def test_theme_pick(self):
        """Подбор темы иллюстрации: космос / океан / игры / история / животные / еда / кино / книги."""
        cases = {
            "Планеты Солнечной системы": "space",
            "Океан: рекорды глубин": "ocean",
            "Обзор Ведьмак 3 (2015) — Steam карточка игры": "games",
            "История Древнего Рима": "history",
            "Животные: осьминог": "animals",
            "Что заказать на ужин: пицца и кофе": "food",
            "Фильмы и сериалы 2015": "movies",
            "Книги: романы": "books",
        }
        for text, theme in cases.items():
            self.assertEqual(visuals._theme_for(text, "calm"), theme, text)
        # «Ведьмак» больше не считается «едой» из-за подстроки «ед»
        self.assertEqual(visuals._theme_for("Ведьмак 3 — лучшая RPG 2015 года", "sunset"), "default")


class TestVideoEvidence(unittest.TestCase):
    def test_demo_video_has_voice_and_pictures(self):
        """Сквозной Shorts: громкий голос в миксе + картинка-доказательство в кадре."""
        with tempfile.TemporaryDirectory() as td:
            ctx = build_context(td, demo=True)
            ctx.cfg.data["shorts_duration_s"] = 20
            vid = ctx.pipeline.produce_now("shorts")
            v = ctx.store.get_video(vid)
            self.assertEqual(v["status"], "rendered")
            path = v["path"]
            meta = v.get("meta") or {}
            # 1) звук: речь громкая, не тишина
            mean, mx = _volume(ctx.ffmpeg, path)
            self.assertGreater(mx, -6.0, f"пик {mx} dB — голос не попал в ролик")
            self.assertGreater(mean, -34.0, f"средняя громкость {mean} dB — почти тишина")
            # 2) картинки-доказательства в каждой сцене
            self.assertGreater(int(meta.get("scenes") or 0), 0)
            self.assertEqual(int(meta.get("images") or 0), int(meta.get("scenes") or 0),
                             "не во всех сценах есть картинка-доказательство")
            # 3) в кадре реально видна плашка «ФАКТ N» (яркая плашка в левом верхнем углу)
            from PIL import Image

            frame = Path(td) / "frame.jpg"
            self.assertTrue(ctx.ffmpeg.extract_frame(path, 3.5, frame, width=480))
            img = Image.open(frame).convert("RGB")
            w, h = img.size
            bright = 0
            total = 0
            for y in range(0, int(h * 0.10), 2):
                for x in range(0, int(w * 0.30), 2):
                    r, g, b = img.getpixel((x, y))
                    total += 1
                    if 0.2126 * r + 0.7152 * g + 0.0722 * b > 120:
                        bright += 1
            share = bright / max(1, total)
            self.assertGreater(share, 0.03,
                               f"плашка «ФАКТ» не видна в кадре (ярких пикселей {share:.1%})")
            # 4) картинка оживлена: кадры с разницей в секунду заметно отличаются (движение).
            # Замеры по всем 8 стилям на 320 px: от 2.04 (wobble) до 10.42 (shimmer); статичный кадр — ~0.
            self.assertGreater(int(meta.get("animated") or 0), 0, "ни одна сцена не анимирована")
            f1, f2 = Path(td) / "m1.jpg", Path(td) / "m2.jpg"
            self.assertTrue(ctx.ffmpeg.extract_frame(path, 3.4, f1, width=320))
            self.assertTrue(ctx.ffmpeg.extract_frame(path, 4.4, f2, width=320))
            from PIL import Image

            a = Image.open(f1).convert("L")
            b = Image.open(f2).convert("L")
            diff = sum(abs(x - y) for x, y in zip(a.tobytes(), b.tobytes()))
            self.assertGreater(diff / max(1, a.size[0] * a.size[1]), 1.0,
                               "кадр не движется — анимации из картинки нет")


if __name__ == "__main__":
    unittest.main()