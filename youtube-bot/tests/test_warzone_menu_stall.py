import sys
import unittest
from pathlib import Path
sys.path.insert(0, str(Path(__file__).resolve().parents[1]))
from warzone_probe.run import menu_stalled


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


if __name__ == '__main__':
    unittest.main()
