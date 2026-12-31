"""Тесты окна установки (`youtube_studio.gui`): start.bat/start.sh, JSON-события install, команды запуска.

tkinter в песочнице нет — проверяем всё, что не требует окна: лёгкий вход `python -m youtube_studio install --events`,
сборку команд, прогресс скачивания голоса, ASCII-безопасность start.bat (на UTF-8 с кириллицей cmd.exe ломал разбор).
"""
from __future__ import annotations

import json
import os
import subprocess
import sys
import tempfile
import unittest
from pathlib import Path

ROOT = Path(__file__).resolve().parent.parent
sys.path.insert(0, str(ROOT))

from youtube_studio import bootstrap, gui  # noqa: E402


class TestLaunchers(unittest.TestCase):
    def test_start_bat_is_pure_ascii_with_crlf(self):
        data = (ROOT / "start.bat").read_bytes()
        self.assertTrue(all(b < 128 for b in data), "в start.bat не должно быть не-ASCII: cmd.exe ломает разбор")
        self.assertNotIn(b"\xef\xbb\xbf", data, "BOM в .bat ломает первую строку")
        self.assertGreater(data.count(b"\r\n"), 10, "нужны переводы строк CRLF")
        self.assertEqual(data.count(b"\n"), data.count(b"\r\n"), "не должно быть одиночных LF")
        text = data.decode("ascii")
        # bat больше не ищет Python сам: всё делает start.ps1 (он же рисует окно)
        self.assertIn("-File \"%~dp0start.ps1\"", text)
        # скобки в echo ломают только if-блоки — их в bat быть не должно (везде goto)
        import re

        self.assertIsNone(re.search(r"^\s*if\b.*\(\s*$", text, re.M),
                          "в bat не должно быть if-блоков со скобками: cmd.exe ломает их разбор")
        self.assertNotIn(") else (", text)
        for line in text.splitlines():
            stripped = line.strip().lower()
            if stripped.startswith("echo") and "(" in stripped:
                self.assertIn("unpacked", text)  # единственные скобки в echo — в пояснениях, вне блоков

    def test_start_ps1_installs_python_when_missing(self):
        raw = (ROOT / "start.ps1").read_bytes()
        self.assertTrue(raw[:3] == b"\xef\xbb\xbf", "Windows PowerShell 5.1 читает UTF-8 только с BOM")
        text = raw.decode("utf-8-sig")
        self.assertIn("function Find-Python", text)
        self.assertIn("function Install-Python", text)
        self.assertIn("Python.Python.3.12", text)
        self.assertIn("https://www.python.org/ftp/python/3.12.10/", text)
        self.assertIn('"youtube_studio", "gui"', text)
        # считаем только код: комментарии и строки могут содержать скобки-«единицы» («1) окно»)
        import re

        code = "\n".join(
            re.sub(r"'(?:[^']|'')*'", "''", ln.split("#")[0]) if not ln.lstrip().startswith("#") else ""
            for ln in text.splitlines()
        )
        self.assertEqual(code.count("{"), code.count("}"), "несбалансированные скобки в start.ps1")
        self.assertEqual(code.count("("), code.count(")"), "несбалансированные скобки в start.ps1")

    def test_start_ps1_shows_window_instead_of_console(self):
        """Баг: без Python весь запуск шёл текстом в консоли, окно появлялось только потом.
        Теперь окно (WinForms) открывается сразу и прячет консоль."""
        text = (ROOT / "start.ps1").read_bytes().decode("utf-8-sig")
        self.assertIn("System.Windows.Forms.Form", text, "нужно настоящее окно")
        self.assertIn("System.Windows.Forms.ProgressBar", text, "в окне должен быть прогресс-бар")
        self.assertIn("GetConsoleWindow", text, "консоль надо прятать")
        self.assertIn("ShowWindow", text)
        self.assertIn("Hide-Console", text)
        self.assertIn("pythonw.exe", text, "окно установки запускаем без чёрной консоли")
        self.assertIn("pyw.exe", text)
        # сообщение об ошибке показывается в окне, а не только в консоли
        self.assertIn("function Show-Fatal", text)
        self.assertIn("Закрыть", text)
        # и только потом — окно установки студии
        self.assertLess(text.index("function Show-Fatal"), text.rindex('"youtube_studio", "gui"'))

    def test_start_bat_falls_back_to_ps1(self):
        text = (ROOT / "start.bat").read_bytes().decode("ascii")
        self.assertIn("start.ps1", text, "bat должен звать start.ps1 — он и окно, и установка Python")
        self.assertIn("-ExecutionPolicy Bypass", text)
        self.assertIn("youtube_studio\\__init__.py", text, "bat должен ловить неполную распаковку архива")
        self.assertIn("powershell", text.lower())

    def test_start_sh_launches_gui(self):
        text = (ROOT / "start.sh").read_text(encoding="utf-8")
        self.assertIn("-m youtube_studio gui", text)
        self.assertNotIn("pip install", text, "start.sh не должен сам ставить пакеты — это делает окно/установка")


class TestGuiLight(unittest.TestCase):
    def test_gui_imports_without_tkinter_and_unknown_cmd(self):
        # импорт не должен падать без tkinter
        self.assertTrue(callable(gui.run_gui))
        self.assertEqual(gui.main(["bogus"]), 2)

    def test_commands_are_built(self):
        with tempfile.TemporaryDirectory() as td:
            data = Path(td)
            inst = gui.install_command(ROOT, data, events=True)
            self.assertIn("install", inst)
            self.assertIn("--events", inst)
            self.assertIn(str(data), inst)
            run = gui.studio_command(ROOT, data, port=8781, demo=True)
            self.assertIn("run", run)
            self.assertIn("--port", run)
            self.assertIn("8781", run)
            self.assertIn("--demo", run)
            self.assertIn("--no-install", run)

    def test_light_install_events_json(self):
        """`python -m youtube_studio install --events` печатает JSON-события и отчёт (работает без fastapi/PIL)."""
        with tempfile.TemporaryDirectory() as td:
            env = dict(os.environ, STUDIO_TTS_DOWNLOAD="0", PYTHONIOENCODING="utf-8", PYTHONUTF8="1")
            proc = subprocess.run(
                [sys.executable, "-m", "youtube_studio", "install", "--data-dir", td, "--events",
                 "--no-piper", "--no-network"],
                cwd=str(ROOT), capture_output=True, text=True, timeout=180, env=env,
            )
            self.assertEqual(proc.returncode, 0, proc.stderr[-800:])
            events = []
            for line in proc.stdout.splitlines():
                line = line.strip()
                if line.startswith("{"):
                    events.append(json.loads(line))
            kinds = [e.get("kind") for e in events]
            self.assertIn("stage", kinds)
            self.assertIn("report", kinds)
            self.assertEqual(kinds[-1], "done")
            stages = {e["key"]: e for e in events if e.get("kind") == "stage"}
            self.assertEqual(stages["python"]["status"], "ok")
            self.assertEqual(stages["pip"]["status"], "ok")
            self.assertIn("report", stages)
            rep = next(e["report"] for e in events if e.get("kind") == "report")
            self.assertGreater(len(rep["components"]), 5)
            self.assertTrue(events[-1]["ok"])


class TestBootstrapEvents(unittest.TestCase):
    def test_piper_offline_emits_stage(self):
        events: list[dict] = []
        with tempfile.TemporaryDirectory() as td:
            voices = bootstrap.piper_voices(Path(td), want=("ru_RU-irina-medium",), network=False, on_event=events.append)
        self.assertEqual(voices[0]["status"], "пропущен (офлайн)")
        keys = [(e.get("kind"), e.get("key"), e.get("status")) for e in events]
        self.assertIn(("stage", "piper", "fail"), keys)

    def test_download_reports_progress(self):
        with tempfile.TemporaryDirectory() as td:
            src = Path(td) / "src.bin"
            src.write_bytes(b"x" * 20000)
            dest = Path(td) / "out.bin"
            seen: list[tuple[int, int | None]] = []
            size = bootstrap._download(src.as_uri(), dest, timeout=30, on_progress=lambda d, t: seen.append((d, t)))
            self.assertEqual(size, 20000)
            self.assertTrue(seen, "прогресс должен вызываться")
            self.assertEqual(seen[-1][0], 20000)


if __name__ == "__main__":
    unittest.main()