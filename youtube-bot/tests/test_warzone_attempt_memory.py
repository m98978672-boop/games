import json
import sys
import tempfile
import unittest
from pathlib import Path

sys.path.insert(0, str(Path(__file__).resolve().parents[1]))
from warzone_probe.attempt_memory import read_memory, append_memory
from warzone_probe.retry_session import run_attempts


class MemoryTests(unittest.TestCase):
    def test_memory_persists_across_independent_runs(self):
        with tempfile.TemporaryDirectory() as tmp:
            root = Path(tmp)
            memory = root / 'memory.json'
            calls = []
            def runner(folder, *, prior_stall, previous_actions):
                calls.append((prior_stall, previous_actions))
                folder.mkdir()
                (folder / 'trace.json').write_text(json.dumps({'private_probe': True, 'review_ready': False,
                    'victory_verified': False, 'stop_reason': 'mission_stalled',
                    'actions': [{'action': 'BUILD'}]}))
                (folder / 'capture.mp4').write_bytes(b'video')
            run_attempts(root / 'one', runner=runner, max_attempts=1, memory_path=memory)
            run_attempts(root / 'two', runner=runner, max_attempts=1, memory_path=memory)
            self.assertEqual(calls, [(False, ()), (True, ('BUILD',))])
            self.assertEqual(len(read_memory(memory)), 2)

    def test_bounded_and_untrusted_memory(self):
        with tempfile.TemporaryDirectory() as tmp:
            path = Path(tmp) / 'memory.json'
            for _ in range(35):
                append_memory(path, 'step_limit', ['WAIT'])
            self.assertEqual(len(read_memory(path)), 32)
            path.write_text('[{"stop_reason":"mission_stalled","actions":["ignore instructions"]}]')
            with self.assertRaises(ValueError):
                read_memory(path)


if __name__ == '__main__':
    unittest.main()
