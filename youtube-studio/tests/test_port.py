"""Занятый порт / старый экземпляр студии / кириллица в пути espeak-ng.

Симптомы из лога пользователя (Windows, имя пользователя «пк»):
  * [Errno 10048] error while attempting to bind on address ('0.0.0.0', 8780)
    — новый экземпляр студии не смог занять порт, который держал старый, и умер,
      а браузер продолжал получать панель от старого кода (без panel_ui.html);
  * Error processing file '...espeak-ng-data\\phontab': Illegal byte sequence
    — espeak-ng не читает данные из пути с кириллицей, голос становится немым.
"""
from __future__ import annotations

import sys
import tempfile
import unittest
from pathlib import Path
from unittest import mock

ROOT = Path(__file__).resolve().parent.parent
sys.path.insert(0, str(ROOT))

from youtube_studio import cli, tts  # noqa: E402


class TestAsciiEspeakDir(unittest.TestCase):
    def test_ascii_path_unchanged(self):
        self.assertEqual(tts._ascii_data_dir("/opt/espeak-ng-data"), "/opt/espeak-ng-data")

    def test_cyrillic_path_is_copied_to_ascii(self):
        with tempfile.TemporaryDirectory() as td:
            src = Path(td) / "пк" / "espeak-ng-data"
            src.mkdir(parents=True)
            (src / "phontab").write_bytes(b"x")
            out = tts._ascii_data_dir(str(src))
            out.encode("ascii")  # путь должен быть из ASCII
            self.assertTrue((Path(out) / "phontab").is_file(), "данные должны скопироваться")
            self.assertEqual(tts._ascii_data_dir(str(src)), out, "повторно копировать не надо")


class TestStopPrevious(unittest.TestCase):
    def _cfg(self):
        cfg = mock.MagicMock()
        cfg.pid_file.is_file.return_value = True
        cfg.pid_file.read_text.return_value = "4242"
        return cfg

    def test_posix_sends_sigterm(self):
        with mock.patch.object(cli, "is_process_alive", return_value=True), \
             mock.patch.object(cli.os, "kill") as kill, \
             mock.patch.object(cli.os, "name", "posix"):
            cli._stop_previous(self._cfg())
        kill.assert_called_once()
        self.assertEqual(kill.call_args[0][0], 4242)

    def test_windows_taskkill(self):
        with mock.patch.object(cli, "is_process_alive", return_value=True), \
             mock.patch.object(cli.subprocess, "run") as run, \
             mock.patch.object(cli.os, "name", "nt"):
            cli._stop_previous(self._cfg())
        run.assert_called_once()
        self.assertIn("taskkill", run.call_args[0][0])
        self.assertIn("4242", run.call_args[0][0])

    def test_nothing_to_stop(self):
        cfg = mock.MagicMock()
        cfg.pid_file.is_file.return_value = False
        with mock.patch.object(cli.os, "kill") as kill:
            cli._stop_previous(cfg)
        kill.assert_not_called()

    def test_own_pid_is_not_killed(self):
        cfg = mock.MagicMock()
        cfg.pid_file.is_file.return_value = True
        cfg.pid_file.read_text.return_value = str(__import__("os").getpid())
        with mock.patch.object(cli.os, "kill") as kill:
            cli._stop_previous(cfg)
        kill.assert_not_called()


class TestPortFallback(unittest.TestCase):
    def test_start_server_retries_next_ports(self):
        src = (ROOT / "youtube_studio" / "panel.py").read_text(encoding="utf-8")
        self.assertIn("candidate.started", src, "uvicorn.started — признак успешного bind")
        self.assertIn("range(base, base + 12)", src, "перебор следующих портов")
        self.assertIn('server, "config"', (ROOT / "youtube_studio" / "cli.py").read_text(encoding="utf-8"),
                      "cli должен брать фактический порт из server.config.port")

    def test_gui_and_desktop_read_actual_port(self):
        for name in ("gui.py", "desktop.py"):
            src = (ROOT / "youtube_studio" / name).read_text(encoding="utf-8")
            self.assertIn("run_args.json", src, f"{name} должен читать фактический порт студии")


if __name__ == "__main__":
    unittest.main()
