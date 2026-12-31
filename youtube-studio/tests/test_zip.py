"""Тесты архива YouTube-Studio-1.0.0.zip: внутри должен быть файл «Запуск ПО.bat»."""
from __future__ import annotations

import io
import sys
import unittest
import zipfile
from pathlib import Path

ROOT = Path(__file__).resolve().parent.parent
sys.path.insert(0, str(ROOT))

import make_zip  # noqa: E402

LAUNCH = "YouTube-Studio/Запуск ПО.bat"


class TestZip(unittest.TestCase):
    def test_zip_has_launch_file_and_studio(self):
        z = zipfile.ZipFile(io.BytesIO(make_zip.build_zip(ROOT)))
        names = z.namelist()
        self.assertIn(LAUNCH, names)
        for need in ("YouTube-Studio/start.bat", "YouTube-Studio/start.ps1",
                     "YouTube-Studio/youtube_studio/gui.py", "YouTube-Studio/requirements.txt"):
            self.assertIn(need, names)
        # «Запуск ПО.bat» — тот же ASCII-лаунчер с CRLF
        bat = z.read(LAUNCH)
        self.assertTrue(all(b < 128 for b in bat))
        self.assertEqual(bat.count(b"\n"), bat.count(b"\r\n"))
        self.assertIn(b"-m youtube_studio gui", bat)
        self.assertIn(b"start.ps1", bat)
        # ничего лишнего
        tops = {n.split("/")[0] for n in names}
        self.assertEqual(tops, {"YouTube-Studio"})
        self.assertFalse(any("__pycache__" in n or n.endswith(".pyc") for n in names))

    def test_zip_is_deterministic(self):
        self.assertEqual(make_zip.build_zip(ROOT), make_zip.build_zip(ROOT))


if __name__ == "__main__":
    unittest.main()
