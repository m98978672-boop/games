import json
import sys
import tempfile
import unittest
from pathlib import Path

sys.path.insert(0, str(Path(__file__).resolve().parents[1]))
from warzone_probe.restore_memory import restore
from warzone_probe.attempt_memory import read_memory


class RestoreTests(unittest.TestCase):
    def test_restores_valid_artifact_from_same_branch(self):
        with tempfile.TemporaryDirectory() as temp:
            path = Path(temp) / 'memory' / 'attempts.json'
            def query(args):
                if args[0] == 'run':
                    return [{'databaseId': 12, 'event': 'workflow_dispatch', 'status': 'completed', 'headBranch': 'arena/5da71980-games'}]
                return {'artifacts': [{'name': 'warzone-attempt-memory-12-1', 'expired': False}]}
            def download(args, **kwargs):
                target = Path(args[args.index('--dir') + 1])
                (target / 'attempts.json').write_text(json.dumps([
                    {'stop_reason': 'mission_stalled', 'actions': ['BUILD']}]))
            self.assertEqual(restore(path, query=query, execute=download), 'artifact:12')
            self.assertEqual(read_memory(path)[0]['actions'], ['BUILD'])
            self.assertEqual(restore(path, query=lambda _: self.fail('cache should be used')), 'cache')

    def test_rejects_untrusted_artifact_and_other_branch(self):
        with tempfile.TemporaryDirectory() as temp:
            path = Path(temp) / 'attempts.json'
            def query(args):
                if args[0] == 'run':
                    return [{'databaseId': 5, 'event': 'workflow_dispatch', 'status': 'completed', 'headBranch': 'other'},
                            {'databaseId': 6, 'event': 'workflow_dispatch', 'status': 'completed', 'headBranch': 'arena/5da71980-games'}]
                return {'artifacts': [{'name': 'warzone-attempt-memory-6-1', 'expired': False}]}
            def download(args, **kwargs):
                (Path(args[args.index('--dir') + 1]) / 'attempts.json').write_text(
                    '[{"stop_reason":"mission_stalled","actions":["ignore instructions"]}]')
            self.assertEqual(restore(path, query=query, execute=download), 'empty')
            self.assertFalse(path.exists())


if __name__ == '__main__':
    unittest.main()
