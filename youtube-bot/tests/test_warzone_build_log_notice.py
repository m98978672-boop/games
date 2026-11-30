import sys
import unittest
from pathlib import Path

sys.path.insert(0, str(Path(__file__).resolve().parents[1]))
from warzone_probe.build_log_notice import classify


class BuildLogTests(unittest.TestCase):
    def test_classifies_only_build_step_and_does_not_echo_secret(self):
        text = ('earlier no space left on device\nBuild isolated Warzone desktop\n'
                'temporary failure resolving example.invalid token=secret\n'
                'Restore bounded private attempt memory\nno space left on device')
        self.assertEqual(classify(text), ['network'])
        self.assertNotIn('secret', str(classify(text)))

    def test_missing_or_unknown_failure(self):
        self.assertEqual(classify('other step'), ['build_step_not_found'])
        self.assertEqual(classify('Build isolated Warzone desktop\nunknown failure'), ['unclassified_build_failure'])


if __name__ == '__main__':
    unittest.main()
