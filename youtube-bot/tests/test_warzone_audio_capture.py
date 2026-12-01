import unittest
from pathlib import Path

ROOT = Path(__file__).resolve().parents[1]


class WarzoneAudioCaptureTests(unittest.TestCase):
    def test_capture_uses_private_null_sink_not_host_device(self):
        script = (ROOT / 'warzone_probe' / 'container.py').read_text()
        dockerfile = (ROOT / 'warzone_probe' / 'Dockerfile').read_text()
        self.assertIn('module-null-sink', script)
        self.assertIn('warzone_probe.monitor', script)
        self.assertIn("'-framerate', '50'", script)
        self.assertIn("'--sound'", script)
        self.assertNotIn("'--nosound'", script)
        self.assertIn('pulseaudio', dockerfile)
        self.assertIn("'--network', 'none'", (ROOT / 'warzone_probe' / 'run.py').read_text())


if __name__ == '__main__':
    unittest.main()

class WarzoneInspectionTests(unittest.TestCase):
    def test_game_sound_is_not_treated_as_narration(self):
        import sys
        sys.path.insert(0, str(ROOT))
        from warzone_probe.inspect_capture import summarize
        info = {'format': {'duration': '5', 'size': '100'}, 'streams': [
            {'codec_type': 'video', 'width': 800, 'height': 600, 'avg_frame_rate': '20/1'},
            {'codec_type': 'audio'}]}
        result = summarize(info, {'private_probe': True, 'review_ready': False, 'actions': []})
        self.assertTrue(result['game_audio_stream_present'])
        self.assertFalse(result['commentary_present'])
        self.assertFalse(result['victory_verified'])
        self.assertFalse(result['real_gameplay_fps_50_verified'])
