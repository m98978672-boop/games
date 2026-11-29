import contextlib
import io
import sys
import unittest
from pathlib import Path

sys.path.insert(0, str(Path(__file__).resolve().parents[1]))
import gameplay_today


class GameplayTodaySafetyTests(unittest.TestCase):
    def test_review_queue_cannot_be_used_as_playthrough_ledger(self):
        with self.assertRaises(RuntimeError):
            gameplay_today._rows()
        with contextlib.redirect_stdout(io.StringIO()) as output:
            result = gameplay_today.main(['--game', 'warzone2100'])
        self.assertEqual(result, 1)
        self.assertNotIn('publish=true', output.getvalue())


if __name__ == '__main__':
    unittest.main()
