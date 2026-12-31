"""Тесты зеркал для скачивания русских голосов Piper (без VPN / HF)."""
from __future__ import annotations

import io
import sys
import tarfile
import tempfile
import unittest
from pathlib import Path
from unittest import mock

ROOT = Path(__file__).resolve().parent.parent
sys.path.insert(0, str(ROOT))

from youtube_studio import tts  # noqa: E402


def make_tarball(path: Path, voice: str, nested: bool = True) -> None:
    prefix = f"vits-piper-{voice}/" if nested else ""
    with tarfile.open(path, "w:bz2") as tf:
        for name, data in ((f"{prefix}{voice}.onnx", b"MODEL-BYTES"),
                           (f"{prefix}{voice}.onnx.json", b'{"audio": {"sample_rate": 22050}}')):
            info = tarfile.TarInfo(name)
            info.size = len(data)
            tf.addfile(info, io.BytesIO(data))


class TestMirrors(unittest.TestCase):
    def test_hf_path(self):
        self.assertEqual(tts.piper_hf_path("ru_RU-irina-medium"), "ru/ru_RU/irina/medium/ru_RU-irina-medium")
        for v in ("irina", "denis", "dmitri", "ruslan"):
            full = tts.PIPER_VOICES[v]
            self.assertEqual(tts.piper_hf_path(full), f"ru/ru_RU/{v}/medium/{full}")
        self.assertEqual(tts.piper_hf_path("без-дефисов"), "")
        self.assertIn("huggingface.co", tts.PIPER_HF_HOSTS[0])
        self.assertIn("hf-mirror.com", tts.PIPER_HF_HOSTS[1])
        self.assertIn("github.com", tts.PIPER_GITHUB_ARCHIVE)
        self.assertIn("{voice}", tts.PIPER_GITHUB_ARCHIVE)

    def test_download_first_host_works(self):
        with tempfile.TemporaryDirectory() as td:
            d = Path(td)
            voice = "ru_RU-irina-medium"

            def fake_fetch(url, dest, timeout=None, on_progress=None):
                dest.parent.mkdir(parents=True, exist_ok=True)
                dest.write_bytes(b"DATA")

            with mock.patch.object(tts, "_fetch", side_effect=fake_fetch) as f:
                src = tts.download_piper_voice(voice, d)
            self.assertEqual(src, "huggingface.co")
            self.assertEqual(f.call_count, 2)
            self.assertTrue((d / f"{voice}.onnx").is_file())
            self.assertTrue((d / f"{voice}.onnx.json").is_file())
            self.assertFalse((d / f"{voice}.onnx.part").exists())

    def test_download_falls_back_to_mirror_then_github(self):
        with tempfile.TemporaryDirectory() as td:
            d = Path(td)
            voice = "ru_RU-denis-medium"
            calls: list[str] = []

            def fake_fetch(url, dest, timeout=None, on_progress=None):
                calls.append(url)
                if "huggingface.co" in url:
                    raise OSError("HTTP Error 403: blocked")
                if "hf-mirror.com" in url:
                    raise OSError("timed out")
                # github: отдаём настоящий tar.bz2
                make_tarball(dest, voice)

            with mock.patch.object(tts, "_fetch", side_effect=fake_fetch):
                src = tts.download_piper_voice(voice, d)
            self.assertEqual(src, "github.com (sherpa-onnx)")
            self.assertTrue((d / f"{voice}.onnx").read_bytes() == b"MODEL-BYTES")
            self.assertTrue((d / f"{voice}.onnx.json").is_file())
            self.assertFalse(list(d.glob("*.tar.bz2")), "временный архив должен удаляться")
            self.assertFalse(list(d.glob("*.part")))
            self.assertTrue(any("hf-mirror.com" in c for c in calls))
            self.assertTrue(any("github.com" in c for c in calls))

    def test_download_reports_all_failures(self):
        with tempfile.TemporaryDirectory() as td:
            d = Path(td)

            def fake_fetch(url, dest, timeout=None, on_progress=None):
                raise OSError(f"нет сети: {url}")

            with mock.patch.object(tts, "_fetch", side_effect=fake_fetch):
                with self.assertRaises(RuntimeError) as ctx:
                    tts.download_piper_voice("ru_RU-ruslan-medium", d)
            msg = str(ctx.exception)
            self.assertIn("huggingface.co", msg)
            self.assertIn("hf-mirror.com", msg)
            self.assertIn("github.com", msg)
            self.assertEqual(list(d.iterdir()), [], "после неудачи не должно остаться мусора")

    def test_extract_flat_archive(self):
        with tempfile.TemporaryDirectory() as td:
            d = Path(td)
            blob = d / "voice.tar.bz2"
            make_tarball(blob, "ru_RU-dmitri-medium", nested=False)
            self.assertTrue(tts._extract_from_archive(blob, "ru_RU-dmitri-medium", d))
            self.assertEqual((d / "ru_RU-dmitri-medium.onnx").read_bytes(), b"MODEL-BYTES")
            self.assertTrue((d / "ru_RU-dmitri-medium.onnx.json").is_file())

    def test_bootstrap_uses_mirrors(self):
        """Окно установки тоже качает голоса с зеркал, а не только с huggingface.co."""
        from youtube_studio import bootstrap

        with tempfile.TemporaryDirectory() as td:
            d = Path(td)
            voice = "ru_RU-irina-medium"
            events: list[dict] = []

            def fake_download(voice_name, tts_dir, on_progress=None):
                tts_dir = Path(tts_dir)
                (tts_dir / f"{voice_name}.onnx").write_bytes(b"M" * 10)
                (tts_dir / f"{voice_name}.onnx.json").write_bytes(b"{}")
                if on_progress:
                    on_progress(10, 10)
                return "github.com (sherpa-onnx)"

            with mock.patch.object(tts, "download_piper_voice", side_effect=fake_download):
                rep = bootstrap.piper_voices(d, want=(voice,), network=True, on_event=events.append)
            self.assertEqual(len(rep), 1)
            self.assertIn("github.com (sherpa-onnx)", rep[0]["status"])
            self.assertTrue(any(e.get("kind") == "progress" for e in events))
            # повторный вызов — уже установлен, в сеть не лезем
            with mock.patch.object(tts, "download_piper_voice", side_effect=AssertionError("не должен звать")):
                rep2 = bootstrap.piper_voices(d, want=(voice,), network=True)
            self.assertEqual(rep2[0]["status"], "уже установлен")

        src = (ROOT / "youtube_studio" / "bootstrap.py").read_text(encoding="utf-8")
        self.assertIn("download_piper_voice", src)
        self.assertNotIn("huggingface.co/rhasspy/piper-voices", src)

    def test_detail_explains_why_piper_failed(self):
        """Статус озвучки должен объяснять, почему Piper не поднялся (какие зеркала пробовали)."""
        from youtube_studio.config import Config

        with tempfile.TemporaryDirectory() as td:
            cfg = Config(td)
            cfg.set("tts_voice", "denis")
            cfg.set("tts_engine", "auto")

            def fail(*a, **k):
                raise RuntimeError("huggingface.co: blocked; hf-mirror.com: timeout; github.com: 404")

            with mock.patch.object(tts, "download_piper_voice", side_effect=fail), \
                    mock.patch.dict("os.environ", {"STUDIO_TTS_DOWNLOAD": "1"}):
                t = tts.TTS(cfg, td)
            info = t.info()
            self.assertIn("hf-mirror.com", info["detail"])
            self.assertEqual(info["engine"], "espeak")  # офлайн-голос остаётся

    def test_detect_piper_uses_mirrors(self):
        src = (ROOT / "youtube_studio" / "tts.py").read_text(encoding="utf-8")
        self.assertIn("download_piper_voice(voice, tts_dir)", src)
        self.assertIn("скачан с {source}", src)
        self.assertNotIn("from piper_tts.download_voices import download_voice", src)


if __name__ == "__main__":
    unittest.main()