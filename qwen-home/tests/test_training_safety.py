"""Verify adapter preservation without loading model weights or using a GPU."""
import importlib.util
import json
import sys
import tempfile
import types
import unittest
from pathlib import Path
from unittest.mock import patch


class TrainingSafetyTests(unittest.TestCase):
    def test_previous_adapter_required_compatible_and_separate_from_output(self):
        names = ('torch', 'torch.nn', 'torch.nn.functional', 'peft', 'transformers', 'huggingface_hub')
        stubs = {name: types.ModuleType(name) for name in names}
        stubs['torch'].nn = stubs['torch.nn']
        for name, attrs in {'peft': ('LoraConfig', 'PeftModel', 'get_peft_model'),
                            'transformers': ('AutoModelForImageTextToText', 'AutoTokenizer'),
                            'huggingface_hub': ('hf_hub_download',)}.items():
            for attr in attrs:
                setattr(stubs[name], attr, object)
        with patch.dict(sys.modules, stubs):
            spec = importlib.util.spec_from_file_location('trainer_safety', Path(__file__).parents[1] / 'tools/train-learn.py')
            module = importlib.util.module_from_spec(spec)
            spec.loader.exec_module(module)
            with tempfile.TemporaryDirectory() as temp:
                root = Path(temp)
                prior = root / 'old' / 'adapter'
                prior.mkdir(parents=True)
                config = prior / 'adapter_config.json'
                config.write_text(json.dumps({'r': module.LORA_R, 'target_modules': module.LORA_MODULES}))
                with self.assertRaises(ValueError):
                    module.resolve_initial_adapter(root / 'old', root / 'new')
                (prior / 'adapter_model.safetensors').write_bytes(b'weights')
                self.assertEqual(module.resolve_initial_adapter(root / 'old', root / 'new'), prior)
                with self.assertRaises(ValueError):
                    module.resolve_initial_adapter(root / 'old', root / 'old' / 'new')
                config.write_text(json.dumps({'r': 8, 'target_modules': module.LORA_MODULES}))
                with self.assertRaises(ValueError):
                    module.resolve_initial_adapter(root / 'old', root / 'new')


if __name__ == '__main__':
    unittest.main()
