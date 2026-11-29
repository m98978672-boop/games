import hashlib
import sys
import tempfile
import unittest
from pathlib import Path
from unittest.mock import patch

sys.path.insert(0, str(Path(__file__).resolve().parents[1]))
from warzone_probe.guide_lookup import load_guide, lookup_guide

GUIDE = '''To select a unit or cyborg, left click on it.\nTo move the selected units, left click terrain.\n\nQueuing and waypoints\n\nTo build, you need to select Build on the Command Panel\nthen click the top row to open structures.\n\nSelecting a location\n'''


class GuideTests(unittest.TestCase):
    def test_verified_search_selects_relevant_passage(self):
        with tempfile.TemporaryDirectory() as tmp:
            path = Path(tmp) / 'guide.txt'
            path.write_text(GUIDE)
            digest = hashlib.sha256(GUIDE.encode()).hexdigest()
            with patch('warzone_probe.guide_lookup.GUIDE_SHA256', digest):
                guide = load_guide(path)
            self.assertIn('top row', lookup_guide(guide, ['TRUCKS', 'BUILD']))
            self.assertIn('move the selected units', lookup_guide(guide, ['MOVE_BC']))
            self.assertEqual(lookup_guide(guide, ['WAIT']), '')

    def test_tampered_source_is_rejected(self):
        with tempfile.TemporaryDirectory() as tmp:
            path = Path(tmp) / 'guide.txt'
            path.write_text(GUIDE)
            with self.assertRaisesRegex(ValueError, 'hash mismatch'):
                load_guide(path)


if __name__ == '__main__':
    unittest.main()
