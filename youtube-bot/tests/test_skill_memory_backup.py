import json
import sys
import tempfile
import unittest
from pathlib import Path

sys.path.insert(0, str(Path(__file__).resolve().parents[1]))
from gameplay.skill_memory import SkillMemory


class SkillMemoryBackupTests(unittest.TestCase):
    def test_backup_is_idempotent_and_preserves_existing_counters(self):
        with tempfile.TemporaryDirectory() as temp:
            root = Path(temp)
            original = SkillMemory(root / 'source.db')
            for _ in range(150):
                original.record('a' * 16, 'FORWARD', True)
            snapshot = original.export(root / 'skills.json')
            restored = SkillMemory(root / 'restored.db')
            restored.record('a' * 16, 'FORWARD', False)
            self.assertEqual(restored.load_json(snapshot), 1)
            first = restored.dump()
            self.assertEqual((first[0]['hits'], first[0]['misses']), (150, 1))
            self.assertEqual(restored.load_json(snapshot), 1)
            self.assertEqual(restored.dump(), first)
            restored.close()
            reopened = SkillMemory(root / 'restored.db')
            self.assertEqual(reopened.dump(), first)
            original.close()
            reopened.close()

    def test_capacity_does_not_evict_existing_skills(self):
        with tempfile.TemporaryDirectory() as temp:
            root = Path(temp)
            snapshot = root / 'snapshot.json'
            snapshot.write_text(json.dumps({'version': 1, 'skills': [
                {'signature': 'b' * 16, 'intent': 'LEFT', 'hits': 9, 'misses': 0}]}))
            for path in (None, root / 'db'):
                memory = SkillMemory(path, max_entries=1)
                memory.record('a' * 16, 'FORWARD', True)
                self.assertEqual(memory.load_json(snapshot), 0)
                self.assertEqual(memory.recall('a' * 16), 'FORWARD')
                self.assertIsNone(memory.recall('b' * 16))
                memory.close()

    def test_recording_at_capacity_preserves_known_skills_and_reports_rejection(self):
        with tempfile.TemporaryDirectory() as temp:
            for path in (None, Path(temp) / 'db'):
                memory = SkillMemory(path, max_entries=1)
                self.assertTrue(memory.record('a' * 16, 'FORWARD', True))
                self.assertFalse(memory.record('b' * 16, 'LEFT', True))
                self.assertEqual(memory.capacity_rejections, 1)
                self.assertTrue(memory.record('a' * 16, 'FORWARD', True))
                self.assertEqual(memory.recall('a' * 16), 'FORWARD')
                self.assertIsNone(memory.recall('b' * 16))
                self.assertEqual(memory.dump()[0]['hits'], 2)
                memory.close()

    def test_other_connection_updates_invalidate_cached_hits_and_misses(self):
        with tempfile.TemporaryDirectory() as temp:
            path = Path(temp) / 'skills.db'
            first, second = SkillMemory(path), SkillMemory(path)
            self.assertIsNone(first.recall('a' * 16))
            second.record('a' * 16, 'FORWARD', True)
            self.assertEqual(first.recall('a' * 16), 'FORWARD')
            second.record('a' * 16, 'FORWARD', False)
            self.assertIsNone(first.recall('a' * 16))
            first.close()
            second.close()

    def test_malformed_or_excessive_data_is_ignored(self):
        with tempfile.TemporaryDirectory() as temp:
            path = Path(temp) / 'bad.json'
            path.write_text(json.dumps({'version': 1, 'skills': [
                {'signature': 'a' * 16, 'intent': 'UP', 'hits': 10**15, 'misses': 0},
                {'signature': 'z' * 16, 'intent': 'UP', 'hits': 1, 'misses': 0},
                {'signature': 'a' * 16, 'intent': 'UP', 'hits': True, 'misses': 0}]}))
            memory = SkillMemory()
            self.assertEqual(memory.load_json(path), 0)
            self.assertEqual(memory.dump(), [])


    def test_adventure_backup_is_separate_from_ephemeral_video(self):
        workflow = (Path(__file__).resolve().parents[2] / '.github/workflows/adventure-experiment.yml').read_text()
        section = workflow.split('      - name: Back up verified adventure skills', 1)[1].split('  finite-puzzle:', 1)[0]
        self.assertIn('adventure-recording/skills.json', section)
        self.assertIn('retention-days: 90', section)
        self.assertIn('if: always()', section)
        self.assertNotIn('publish', section)


if __name__ == '__main__':
    unittest.main()
