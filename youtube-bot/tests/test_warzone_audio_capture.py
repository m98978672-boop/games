import unittest
from pathlib import Path

ROOT = Path(__file__).resolve().parents[1]


class WarzoneAudioCaptureTests(unittest.TestCase):
    def test_capture_uses_private_null_sink_not_host_device(self):
        script = (ROOT / 'warzone_probe' / 'container.py').read_text()
        dockerfile = (ROOT / 'warzone_probe' / 'Dockerfile').read_text()
        self.assertIn('module-null-sink', script)
        self.assertIn('warzone_probe.monitor', script)
        self.assertIn("'--sound'", script)
        self.assertNotIn("'--nosound'", script)
        self.assertIn('pulseaudio', dockerfile)
        self.assertIn("'--network', 'none'", (ROOT / 'warzone_probe' / 'run.py').read_text())


if __name__ == '__main__':
    unittest.main()
