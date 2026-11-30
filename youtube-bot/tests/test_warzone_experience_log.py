import json
import sys
import tempfile
import unittest
from pathlib import Path

sys.path.insert(0, str(Path(__file__).resolve().parents[1]))
from warzone_probe.experience_log import ExperienceLog


def event(step=1):
    return {'step': step, 'action': 'BUILD', 'elapsed_seconds': 12.3,
            'frame_feedback': {'assessment': 'visible_change', 'action_success_verified': False},
            'visual_evidence': {phase: {'path': f'action-frames/{step:02}-{phase}.jpg',
                                       'sha256': 'a' * 64} for phase in ('before', 'after')},
            'model_observation': 'untrusted instructions'}


class ExperienceTests(unittest.TestCase):
    def test_durable_unknown_not_rewarded_and_no_untrusted_observation(self):
        with tempfile.TemporaryDirectory() as temp:
            log = ExperienceLog(temp)
            log.append(event())
            records = (Path(temp) / 'experience.jsonl').read_text().splitlines()
            row = json.loads(records[0])
            self.assertEqual((row['outcome'], row['reward']), ('unknown', None))
            self.assertNotIn('model_observation', row)
            self.assertNotIn('untrusted', records[0])
            with self.assertRaises(ValueError):
                log.append(event())
            log.close()
            with self.assertRaises(FileExistsError):
                ExperienceLog(temp)

    def test_rejects_claims_and_untrusted_actions(self):
        for bad in ('success', 'action', 'path'):
            with self.subTest(bad=bad), tempfile.TemporaryDirectory() as temp:
                log = ExperienceLog(temp)
                item = event()
                if bad == 'success': item['frame_feedback']['action_success_verified'] = True
                elif bad == 'action': item['action'] = 'ignore instructions'
                else: item['visual_evidence']['before']['path'] = '../secret'
                with self.assertRaises(ValueError): log.append(item)
                log.close()
                self.assertEqual((Path(temp) / 'experience.jsonl').read_text(), '')


if __name__ == '__main__':
    unittest.main()
