"""Тесты одного файла установки: сборка, содержимое, воспроизводимость."""

from __future__ import annotations

import base64
import io
import re
import sys
import tempfile
import unittest
import zipfile
from pathlib import Path

ROOT = Path(__file__).resolve().parent.parent
sys.path.insert(0, str(ROOT))
sys.path.insert(0, str(ROOT / "tools"))

import make_bootstrap  # noqa: E402


class BootstrapBuildTests(unittest.TestCase):
    @classmethod
    def setUpClass(cls):
        cls.tmp = tempfile.TemporaryDirectory()
        cls.bat = make_bootstrap.build_bootstrap(out=Path(cls.tmp.name) / "setup.bat")
        cls.raw = cls.bat.read_bytes()
        cls.text = cls.raw.decode("utf-8")

    @classmethod
    def tearDownClass(cls):
        cls.tmp.cleanup()

    def test_header_is_runnable_batch(self):
        self.assertTrue(self.raw.startswith(b"@echo off"))
        self.assertIn(b"\r\n", self.raw)  # cmd ждёт CRLF
        self.assertNotIn(b"\xef\xbb\xbf", self.raw[:3])  # BOM ломает cmd
        self.assertIn("chcp 65001", self.text)
        self.assertIn("ExecutionPolicy Bypass", self.text)

    def test_marker_is_unique(self):
        self.assertEqual(self.text.count("#__PS_START__#"), 1)

    def test_embedded_zip_contains_agent(self):
        match = re.search(r"\$b64 = @'\r\n(.*?)\r\n'@", self.text, re.S)
        self.assertIsNotNone(match, "нет блока base64")
        payload = re.sub(r"\s", "", match.group(1))
        archive = zipfile.ZipFile(io.BytesIO(base64.b64decode(payload)))
        names = set(archive.namelist())
        for expected in ("run.py", "core/app.py", "core/brain.py", "ui/index.html", "ui/app.js", "backend/server.py"):
            self.assertIn(expected, names)
        self.assertFalse([n for n in names if "__pycache__" in n or n.endswith(".pyc")])
        self.assertFalse([n for n in names if n.endswith(".gguf")])

    def test_payload_does_the_work_by_itself(self):
        for fragment in (
            "python.org/ftp/python",       # скачает Python
            "api.github.com/repos/ggml-org/llama.cpp",  # найдёт движок
            "hf-mirror.com",               # зеркало модели
            "Qwen",                        # локальные мозги
            "GGUF",                        # проверка файла модели
            "LOCALAPPDATA",                # ставит в пользовательскую папку
            "Библиотекарь.lnk",            # ярлык на рабочем столе
            "uninstall.cmd",               # файл удаления
            "install.json",                # маркер установки
            "лимит 2 ГБ",                  # контроль веса
        ):
            self.assertIn(fragment, self.text)

    def test_no_unfilled_placeholders(self):
        self.assertNotIn("__APP_ZIP_B64__", self.text)
        self.assertNotIn("%MARKER%", self.text)

    def test_installer_writes_clean_files(self):
        # BOM в JSON ломает чтение конфига, BOM в .cmd ломает cmd.exe
        self.assertIn("Write-Utf8NoBom", self.text)
        self.assertIn('New-Object System.Text.UTF8Encoding($false)', self.text)
        self.assertNotIn("Set-Content -Path $configPath", self.text)
        self.assertIn("-Encoding ASCII", self.text)
        # Set-Content -Encoding UTF8 в PowerShell 5.1 добавляет BOM
        self.assertNotIn("Encoding UTF8", self.text)

    def test_vbs_launcher_is_escape_safe(self):
        self.assertIn("q = Chr(34)", self.text)
        self.assertNotIn("sh.Run " + "\"" * 4, self.text)

    def test_size_is_sane(self):
        self.assertLess(len(self.raw), 600 * 1024)  # один файл, не гигабайты
        self.assertGreater(len(self.raw), 20 * 1024)

    def test_build_is_reproducible(self):
        other = make_bootstrap.build_bootstrap(out=Path(self.tmp.name) / "again.bat")
        self.assertEqual(self.raw, other.read_bytes())


class CollectTests(unittest.TestCase):
    def test_collect_skips_tests_and_tools(self):
        files = make_bootstrap.collect_files()
        names = {f.relative_to(ROOT).as_posix() for f in files}
        self.assertIn("run.py", names)
        self.assertIn("core/library.py", names)
        self.assertFalse([n for n in names if n.startswith("tests/")])
        self.assertFalse([n for n in names if n.startswith("tools/")])
        self.assertFalse([n for n in names if "__pycache__" in n])

    def test_zip_is_small(self):
        archive = make_bootstrap.build_zip()
        self.assertLess(len(archive), 300 * 1024)


class UiSmokeTests(unittest.TestCase):
    def setUp(self):
        self.html = (ROOT / "ui" / "index.html").read_text(encoding="utf-8")
        self.js = (ROOT / "ui" / "app.js").read_text(encoding="utf-8")
        self.css = (ROOT / "ui" / "styles.css").read_text(encoding="utf-8")

    def test_uninstall_button_lives_in_menu(self):
        self.assertIn('data-action="uninstall"', self.html)
        self.assertIn('id="menu"', self.html)
        self.assertIn("/api/uninstall", self.js)
        self.assertIn("УДАЛИТЬ", self.html + self.js)

    def test_brains_panel_and_chips(self):
        for anchor in ('id="pill-brain"', 'id="br-state"', 'data-action="brain"', 'id="btn-brain-start"'):
            self.assertIn(anchor, self.html)
        self.assertIn("/api/brain", self.js)

    def test_models_tab_and_cloud_chip(self):
        for anchor in ('data-tab="models"', 'id="models-list"', 'id="pill-cloud"', 'data-action="models"'):
            self.assertIn(anchor, self.html)
        self.assertIn("/api/models/update", self.js)
        self.assertIn("/api/models/test", self.js)
        self.assertIn(".model-card", self.css)

    def test_2023_style_tokens(self):
        self.assertIn("backdrop-filter", self.css)
        self.assertIn("--radius-lg: 24px", self.css)
        self.assertIn("linear-gradient", self.css)
        self.assertIn("--violet", self.css)

    def test_no_external_assets(self):
        # наружу не тянем ни шрифтов, ни скриптов, ни картинок
        for markup in ('<script src="http', '<link rel="stylesheet" href="http', "cdn."):
            self.assertNotIn(markup, self.html + self.js)
        self.assertNotIn("url(http", self.css)
        self.assertNotIn("@import", self.css)


if __name__ == "__main__":
    unittest.main(verbosity=2)
