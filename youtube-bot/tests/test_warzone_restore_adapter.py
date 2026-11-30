import hashlib
import sys
import tempfile
import unittest
from pathlib import Path
from unittest.mock import patch

sys.path.insert(0, str(Path(__file__).resolve().parents[1]))
from warzone_probe.restore_previous_adapter import restore


class AdapterRecoveryTests(unittest.TestCase):
    def test_valid_archive_and_no_overwrite(self):
        with tempfile.TemporaryDirectory() as temp:
            root, dst = Path(temp) / 'artifact', Path(temp) / 'recovered'
            adapter = root / 'learn-output' / 'adapter'
            adapter.mkdir(parents=True)
            values = {'adapter_config.json': b'config', 'adapter_model.safetensors': b'weights'}
            for name, content in values.items(): (adapter / name).write_bytes(content)
            pins = {name: hashlib.sha256(data).hexdigest() for name, data in values.items()}
            with patch('warzone_probe.restore_previous_adapter.PINNED', pins):
                restore(root, dst)
                self.assertEqual((dst / 'adapter_model.safetensors').read_bytes(), b'weights')
                with self.assertRaises(ValueError): restore(root, dst)

    def test_tampering_never_creates_destination(self):
        with tempfile.TemporaryDirectory() as temp:
            root, dst = Path(temp) / 'artifact', Path(temp) / 'recovered'
            adapter = root / 'adapter'
            adapter.mkdir(parents=True)
            (adapter / 'adapter_config.json').write_bytes(b'bad')
            (adapter / 'adapter_model.safetensors').write_bytes(b'bad')
            with self.assertRaisesRegex(ValueError, 'digest mismatch'): restore(root, dst)
            self.assertFalse(dst.exists())

    def test_rejects_symlinked_adapter_file(self):
        with tempfile.TemporaryDirectory() as temp:
            root, dst = Path(temp) / 'artifact', Path(temp) / 'recovered'
            adapter = root / 'adapter'
            adapter.mkdir(parents=True)
            original = Path(temp) / 'outside'
            original.write_bytes(b'config')
            (adapter / 'adapter_config.json').symlink_to(original)
            (adapter / 'adapter_model.safetensors').write_bytes(b'weights')
            with self.assertRaisesRegex(ValueError, 'symlinks'):
                restore(root, dst)
            self.assertFalse(dst.exists())


if __name__ == '__main__':
    unittest.main()
