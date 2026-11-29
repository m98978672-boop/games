import base64
import contextlib
import io
import os
import sys
import tempfile
import unittest
from pathlib import Path

from PIL import Image
sys.path.insert(0, str(Path(__file__).resolve().parents[1]))
from warzone_probe.frame_notice import encode_thumbnail, main


class FrameNoticeTests(unittest.TestCase):
    def test_thumbnails_are_bounded_and_all_three_are_emitted(self):
        with tempfile.TemporaryDirectory() as temp:
            folder = Path(temp)
            image = Image.frombytes('RGB', (800, 600), os.urandom(800 * 600 * 3))
            for name in ('notice-before.png', 'notice-after.png', 'final-frame.png'):
                image.save(folder / name)
                encoded = encode_thumbnail(folder / name)
                self.assertLessEqual(len(encoded), 4000)
                self.assertTrue(base64.b64decode(encoded).startswith(b'\xff\xd8'))
            text = io.StringIO()
            with contextlib.redirect_stdout(text):
                main(folder)
            lines = text.getvalue().splitlines()
            self.assertLessEqual(len(lines), 6)
            for name in ('notice-before.png', 'notice-after.png', 'final-frame.png'):
                self.assertTrue(any(name in line for line in lines))


if __name__ == '__main__': unittest.main()
