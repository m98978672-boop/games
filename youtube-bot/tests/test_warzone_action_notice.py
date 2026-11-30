import contextlib
import hashlib
import io
import json
import sys
import tempfile
import unittest
from pathlib import Path
from PIL import Image

sys.path.insert(0, str(Path(__file__).resolve().parents[1]))
from warzone_probe.action_notice import emit


class ActionNoticeTests(unittest.TestCase):
    def test_emits_paired_frames_and_rejects_unexpected_path(self):
        with tempfile.TemporaryDirectory() as tmp:
            folder = Path(tmp)
            (folder / 'action-frames').mkdir()
            evidence = {}
            for phase in ('before', 'after'):
                path = f'action-frames/01-{phase}.jpg'
                Image.new('RGB', (800, 600), 'black').save(folder / path)
                evidence[phase] = {'path': path, 'sha256': hashlib.sha256((folder / path).read_bytes()).hexdigest()}
            trace = {'actions': [{'step': 1, 'action': 'BUILD', 'visual_evidence': evidence}]}
            (folder / 'trace.json').write_text(json.dumps(trace))
            output = io.StringIO()
            with contextlib.redirect_stdout(output):
                emit(folder, 1)
            self.assertIn('action-01-before:000:', output.getvalue())
            self.assertIn('action-01-after:000:', output.getvalue())
            evidence['before']['path'] = '../outside.jpg'
            (folder / 'trace.json').write_text(json.dumps(trace))
            with contextlib.redirect_stdout(io.StringIO()), self.assertRaises(ValueError):
                emit(folder, 1)


if __name__ == '__main__':
    unittest.main()
