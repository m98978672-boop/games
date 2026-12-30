"""Тесты одного файла запуска YouTubeStudio.bat (самодостаточный, «нажал — открылось окно»)."""
from __future__ import annotations

import base64
import io
import re
import sys
import unittest
import zipfile
from pathlib import Path

ROOT = Path(__file__).resolve().parent.parent
sys.path.insert(0, str(ROOT))

import make_single_file as msf  # noqa: E402

SINGLE = ROOT.parent / "YouTubeStudio.bat"


class TestSingleFile(unittest.TestCase):
    def test_single_file_is_ascii_crlf_and_skips_payload(self):
        raw = SINGLE.read_bytes()
        self.assertTrue(all(b < 128 for b in raw), "bat должен быть ASCII — иначе cmd ломает разбор")
        self.assertEqual(raw.count(b"\n"), raw.count(b"\r\n"), "нужны CRLF и никаких одиночных LF")
        text = raw.decode("ascii")
        head = text.split(msf.PAYLOAD_START)[0]
        self.assertIn("goto :eof", head, "шапка должна уходить на :eof до base64-полезной нагрузки")
        self.assertIsNone(re.search(r"^\s*if\b.*\(\s*$", head, re.M), "никаких if-блоков со скобками")

    def test_payload_is_zip_with_studio(self):
        text = SINGLE.read_bytes().decode("ascii")
        b64 = text.split(msf.PAYLOAD_START)[1].split(msf.PAYLOAD_END)[0]
        z = zipfile.ZipFile(io.BytesIO(base64.b64decode(re.sub(r"\s", "", b64))))
        names = z.namelist()
        for need in ("start.bat", "start.ps1", "youtube_studio/gui.py", "requirements.txt"):
            self.assertIn(need, names)
        self.assertTrue(z.read("start.ps1")[:3] == b"\xef\xbb\xbf", "PowerShell 5.1 читает UTF-8 только с BOM")
        self.assertTrue(all(b < 128 for b in z.read("start.bat")))
        self.assertNotIn("data", {n.split("/")[0] for n in names}, "данные и кэш не должны попадать в один файл")

    def test_encoded_command_is_powershell(self):
        text = SINGLE.read_bytes().decode("ascii")
        enc = re.search(r'-EncodedCommand (\S+) "%~f0"', text).group(1)
        ps = base64.b64decode(enc).decode("utf-16-le")
        for needle in ("LOCALAPPDATA", "ExtractToDirectory", "start.ps1", "YS-B64-START"):
            self.assertIn(needle, ps)
        self.assertEqual(ps.count("{"), ps.count("}"), "несбалансированные скобки в PowerShell-скрипте")
        self.assertEqual(ps.count("("), ps.count(")"))

    def test_generator_reproduces_the_file(self):
        self.assertEqual(msf.build_bat(ROOT), SINGLE.read_bytes(), "файл в репозитории устарел — пересоберите make_single_file.py")


if __name__ == "__main__":
    unittest.main()
