import sys
import unittest
from pathlib import Path

sys.path.insert(0, str(Path(__file__).resolve().parents[1]))
from warzone_promo import prepare_segments


class PromoTests(unittest.TestCase):
    def test_offsets_match_cuts(self):
        total, cues = prepare_segments([[10, 18], [30, 38]], [[11, 13, 'Первый'], [31, 33, 'Второй']], 420)
        self.assertEqual(total, 16)
        self.assertEqual(cues, [[1, 3, 'Первый'], [9, 11, 'Второй']])

    def test_refuses_unvoiced_truncated_or_short_review(self):
        for segments, cues, duration in [
            ([[10, 18], [30, 38]], [[11, 13, 'Первый']], 420),
            ([[10, 18], [30, 38]], [[9, 13, 'Обрезка'], [31, 33, 'Второй']], 420),
            ([[10, 18], [30, 38]], [[11, 13, 'Первый'], [31, 33, 'Второй']], 419),
            ([[10, 18], [17, 25]], [[11, 13, 'Первый'], [19, 21, 'Второй']], 420),
        ]:
            with self.subTest(segments=segments, duration=duration), self.assertRaises(ValueError):
                prepare_segments(segments, cues, duration)


if __name__ == '__main__':
    unittest.main()
