import sys
import unittest
from pathlib import Path
sys.path.insert(0, str(Path(__file__).resolve().parents[1]))
from warzone_probe.run import menu_stalled, mission_stalled, save_action_frame


class MenuStallTests(unittest.TestCase):
    def test_only_stops_on_five_unidentified_static_menu_steps(self):
        event = {'ocr_menu': [], 'frame_feedback': {'assessment': 'little_visible_change'}}
        self.assertFalse(menu_stalled([event]*4, False))
        self.assertTrue(menu_stalled([event]*5, False))
        self.assertFalse(menu_stalled([event]*5, True))
        visible = {'ocr_menu': [{'label': 'new campaign'}], 'frame_feedback': {'assessment': 'little_visible_change'}}
        self.assertFalse(menu_stalled([event]*4+[visible], False))
        changed = {'ocr_menu': [], 'frame_feedback': {'assessment': 'visible_change'}}
        self.assertFalse(menu_stalled([event]*4+[changed], False))


    def test_mission_stops_only_after_twelve_similar_views_without_menu(self):
        still = {'ocr_menu': [], 'frame_feedback': {'assessment': 'little_visible_change'}}
        changed = {'ocr_menu': [], 'frame_feedback': {'assessment': 'visible_change'}}
        menu = {'ocr_menu': [{'label': 'new campaign'}], 'frame_feedback': {'assessment': 'little_visible_change'}}
        self.assertFalse(mission_stalled([still] * 11, True))
        self.assertFalse(mission_stalled([still] * 12, False))
        self.assertTrue(mission_stalled([still] * 12, True))
        self.assertFalse(mission_stalled([still] * 11 + [changed], True))
        self.assertFalse(mission_stalled([still] * 11 + [menu], True))


    def test_action_evidence_is_bounded_and_does_not_assert_success(self):
        import hashlib
        import io
        import tempfile
        from PIL import Image
        png = io.BytesIO()
        Image.new('RGB', (800, 600), 'blue').save(png, format='PNG')
        with tempfile.TemporaryDirectory() as temp:
            folder = Path(temp)
            record = save_action_frame(folder, 1, 'before', png.getvalue())
            self.assertEqual(record['path'], 'action-frames/01-before.jpg')
            self.assertEqual(record['sha256'], hashlib.sha256((folder / record['path']).read_bytes()).hexdigest())
            self.assertNotIn('success', record)
            with self.assertRaises(ValueError):
                save_action_frame(folder, 1, 'before', png.getvalue())
            with self.assertRaises(ValueError):
                save_action_frame(folder, 61, 'after', png.getvalue())
            with self.assertRaises(ValueError):
                save_action_frame(folder, 2, '../escape', png.getvalue())


if __name__ == '__main__':
    unittest.main()
