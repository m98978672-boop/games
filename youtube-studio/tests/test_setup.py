"""Тесты установщика YouTubeStudio-Setup.exe: формат файла, вложенный архив, разбор trailer."""
from __future__ import annotations

import io
import struct
import sys
import tempfile
import unittest
import zipfile
from pathlib import Path

ROOT = Path(__file__).resolve().parent.parent
sys.path.insert(0, str(ROOT))

import make_setup  # noqa: E402
import make_zip  # noqa: E402


class TestSetupExe(unittest.TestCase):
    def _stub(self, td: str) -> Path:
        """Минимальный «staб»: файл с MZ-заголовком (настоящий exe в тестах не нужен)."""
        p = Path(td) / "setup_stub.exe"
        p.write_bytes(b"MZ" + b"\x00" * 4096)
        return p

    def test_build_and_read_payload_roundtrip(self):
        with tempfile.TemporaryDirectory() as td:
            stub = self._stub(td)
            payload = make_zip.build_zip(ROOT)
            out = Path(td) / "YouTubeStudio-Setup.exe"
            data = make_setup.build_exe(stub, payload, out)
            self.assertTrue(data.startswith(b"MZ"))
            # exe = staб + zip + trailer
            self.assertEqual(len(data), stub.stat().st_size + len(payload) + make_setup.TRAILER.size)

            got, off, size = make_setup.read_payload(out)
            self.assertEqual(off, stub.stat().st_size)
            self.assertEqual(size, len(payload))
            self.assertEqual(got, payload, "вложенный архив должен совпадать байт в байт")
            z = zipfile.ZipFile(io.BytesIO(got))
            self.assertIsNone(z.testzip())
            self.assertIn("YouTube-Studio/start.ps1", z.namelist())

    def test_payload_contains_window_launcher(self):
        """В установщике должен лежать лаунчер с окном, а не консольный вариант."""
        with tempfile.TemporaryDirectory() as td:
            stub = self._stub(td)
            out = Path(td) / "setup.exe"
            make_setup.build_exe(stub, make_zip.build_zip(ROOT), out)
            data, _, _ = make_setup.read_payload(out)
            z = zipfile.ZipFile(io.BytesIO(data))
            ps1 = z.read("YouTube-Studio/start.ps1")
            self.assertTrue(ps1[:3] == b"\xef\xbb\xbf", "PowerShell 5.1 читает UTF-8 только с BOM")
            self.assertIn(b"System.Windows.Forms.Form", ps1, "окно должно открываться сразу")
            self.assertIn(b"GetConsoleWindow", ps1, "консоль прячется")
            self.assertIn(b"Install-Shortcuts", ps1, "ярлыки и запись в «Программы и компоненты»")
            bat = z.read("YouTube-Studio/Запуск ПО.bat")
            self.assertTrue(all(b < 128 for b in bat), "батник должен быть ASCII")
            self.assertIn("YouTube-Studio/uninstall.bat", z.namelist(), "в архиве должен быть uninstall.bat")

    def test_rejects_non_setup_file(self):
        with tempfile.TemporaryDirectory() as td:
            p = Path(td) / "notepad.exe"
            p.write_bytes(b"MZ" + b"\x00" * 100)
            with self.assertRaises(ValueError):
                make_setup.read_payload(p)

    def test_rejects_truncated_payload(self):
        with tempfile.TemporaryDirectory() as td:
            stub = self._stub(td)
            out = Path(td) / "broken.exe"
            make_setup.build_exe(stub, b"zip-bytes", out)
            data = out.read_bytes()
            # «забываем» часть вложения: размер в trailer больше не сходится с файлом
            out.write_bytes(data[: len(data) - 10] + data[-24:])
            with self.assertRaises(ValueError):
                make_setup.read_payload(out)

    def test_stub_source_is_win32_gui(self):
        """Исходник staба должен собираться в GUI-подсистему (без консольного окна)."""
        src = (ROOT / "setup_stub.c").read_text(encoding="utf-8")
        self.assertIn("WinMain", src)
        self.assertIn("MessageBoxW", src, "ошибки показываются окном, а не в консоли")
        self.assertIn("CSIDL_LOCAL_APPDATA", src, "установка в %LOCALAPPDATA%")
        self.assertIn("tar.exe", src, "распаковка zip без внешних библиотек")
        self.assertIn("start.ps1", src)

    def test_stub_finds_launcher_in_subfolder(self):
        """Установщик не должен падать с «Не удалось распаковать студию», если архив
        распаковался в подпапку (YouTube-Studio/). Именно на этом он падал в 1.0.7."""
        src = (ROOT / "setup_stub.c").read_text(encoding="utf-8")
        self.assertIn("find_start_ps1", src, "поиск start.ps1 должен быть отдельной функцией")
        self.assertIn("YouTube-Studio", src, "проверяется и подпапка YouTube-Studio")
        self.assertIn("FindFirstFileW", src, "и перебор подпапок верхнего уровня")

    def test_installer_payload_is_flat(self):
        """Внутри exe архив должен быть плоским: start.ps1 в корне, без YouTube-Studio/.
        Иначе установщик распаковывает его в Programs\YouTubeStudio\YouTube-Studio\ и
        не находит лаунчер."""
        with tempfile.TemporaryDirectory() as td:
            stub = self._stub(td)
            out = Path(td) / "setup.exe"
            make_setup.build_exe(stub, make_zip.build_zip(ROOT, flat=True), out)
            data, _, _ = make_setup.read_payload(out)
            names = zipfile.ZipFile(io.BytesIO(data)).namelist()
            self.assertIn("start.ps1", names)
            self.assertIn("youtube_studio/gui.py", names)
            self.assertIn("youtube_studio/panel_ui.html", names,
                          "без html панели главная страница падает (FileNotFoundError в 1.0.9)")
            self.assertFalse(any(n.startswith("YouTube-Studio/") for n in names),
                             "в установщике не должно быть верхней папки YouTube-Studio/")
            self.assertNotIn("YouTube-Studio/", names)


if __name__ == "__main__":
    unittest.main()