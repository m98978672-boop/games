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
                     "YouTube-Studio/youtube_studio/gui.py", "YouTube-Studio/requirements.txt",
                     "YouTube-Studio/youtube_studio/panel_ui.html"):
            self.assertIn(need, names)
        # «Запуск ПО.bat» — тот же ASCII-лаунчер с CRLF
        bat = z.read(LAUNCH)
        self.assertTrue(all(b < 128 for b in bat))
        self.assertEqual(bat.count(b"\n"), bat.count(b"\r\n"))
        self.assertIn(b"start.ps1", bat, "лаунчер должен звать start.ps1 (окно + установка Python)")
        self.assertIn(b"-ExecutionPolicy Bypass", bat)
        # окно установки теперь открывает сам start.ps1 — проверяем, что он в архиве с BOM
        ps1 = z.read("YouTube-Studio/start.ps1")
        self.assertTrue(ps1[:3] == b"\xef\xbb\xbf", "PowerShell 5.1 читает UTF-8 только с BOM")
        self.assertIn(b"System.Windows.Forms.Form", ps1, "окно должно открываться сразу, а не после установки Python")
        self.assertIn(b"youtube_studio", ps1, "в архиве должен быть запуск окна установки")
        # ничего лишнего
        tops = {n.split("/")[0] for n in names}
        self.assertEqual(tops, {"YouTube-Studio"})
        self.assertFalse(any("__pycache__" in n or n.endswith(".pyc") for n in names))

    def test_zip_is_deterministic(self):
        self.assertEqual(make_zip.build_zip(ROOT), make_zip.build_zip(ROOT))

    def test_zip_is_windows_friendly(self):
        """Архив должен открываться Проводником Windows: запись папки, FAT-атрибуты, без zip64."""
        data = make_zip.build_zip(ROOT)
        z = zipfile.ZipFile(io.BytesIO(data))
        names = z.namelist()
        self.assertEqual(names[0], "YouTube-Studio/", "первой должна идти запись папки")
        for zi in z.infolist():
            self.assertEqual(len(zi.extra), 0, "лишние поля ломают старые распаковщики")
            self.assertFalse(zi.flag_bits & 0x08, "не должно быть data descriptor")
        self.assertNotIn(b"PK\x06\x06", data, "zip64 не нужен для 0.5 МБ")
        self.assertEqual(z.getinfo("YouTube-Studio/start.bat").create_system, 0)
        self.assertEqual(z.getinfo("YouTube-Studio/start.bat").external_attr, 0x20)
        sh = z.getinfo("YouTube-Studio/start.sh")
        self.assertEqual(sh.create_system, 3)
        self.assertEqual(sh.external_attr >> 16, 0o755)

    def test_zip_can_carry_the_installer(self):
        """В архиве должен лежать и установщик: «в зипке нет установщика» — жалоба пользователя."""
        import tempfile

        with tempfile.TemporaryDirectory() as td:
            exe = Path(td) / "YouTubeStudio-Setup.exe"
            exe.write_bytes(b"MZ" + b"\x00" * 100)
            z = zipfile.ZipFile(io.BytesIO(make_zip.build_zip(ROOT, exe)))
            names = z.namelist()
            self.assertIn("YouTube-Studio/YouTubeStudio-Setup.exe", names)
            self.assertEqual(z.read("YouTube-Studio/YouTubeStudio-Setup.exe"), exe.read_bytes())
            # без установщика архив остаётся прежним (значит, установщик внутри не зацикливается)
            self.assertNotIn("YouTube-Studio/YouTubeStudio-Setup.exe",
                             zipfile.ZipFile(io.BytesIO(make_zip.build_zip(ROOT))).namelist())


if __name__ == "__main__":
    unittest.main()
