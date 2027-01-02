"""Тесты локальных мозгов, окна-приложения и полного удаления. Без Windows и без модели."""

from __future__ import annotations

import json
import sys
import tempfile
import unittest
from pathlib import Path

sys.path.insert(0, str(Path(__file__).resolve().parent.parent))

from core import desktop
from core.brain import LocalBrain
from core.thermal import ThermalPlan


class FakeProc:
    def __init__(self, exit_after: int | None = None) -> None:
        self.polls = 0
        self.exit_after = exit_after
        self.terminated = False
        self.killed = False

    def poll(self):
        self.polls += 1
        if self.exit_after is not None and self.polls > self.exit_after:
            return 1
        return None

    def terminate(self):
        self.terminated = True
        self.exit_after = 0

    def wait(self, timeout=None):
        return 0

    def kill(self):
        self.killed = True


def plan(level: str) -> ThermalPlan:
    return ThermalPlan(level=level, temp_c=50.0, source="test")


class BrainDiscoveryTests(unittest.TestCase):
    def setUp(self):
        self.tmp = tempfile.TemporaryDirectory()
        self.root = Path(self.tmp.name)
        self.runtime = self.root / "runtime"
        self.models = self.root / "models"
        self.runtime.mkdir()
        self.models.mkdir()

    def tearDown(self):
        self.tmp.cleanup()

    def test_empty_install_reports_missing(self):
        brain = LocalBrain(self.runtime, self.models)
        self.assertFalse(brain.available)
        self.assertEqual(len(brain.missing()), 2)
        status = brain.status()
        self.assertFalse(status["installed"])
        self.assertEqual(status["model_bytes"], 0)

    def test_finds_nested_runtime_and_biggest_model(self):
        nested = self.runtime / "llama-b6000-bin-win-cpu-x64"
        nested.mkdir()
        (nested / "llama-server.exe").write_bytes(b"MZ fake")
        (self.models / "small.gguf").write_bytes(b"GGUF" + b"0" * 100)
        (self.models / "big.gguf").write_bytes(b"GGUF" + b"0" * 5000)
        brain = LocalBrain(self.runtime, self.models)
        self.assertTrue(brain.available)
        self.assertEqual(brain.model_path.name, "big.gguf")
        self.assertEqual(brain.model_name, "big")
        self.assertEqual(brain.chat_url, "http://127.0.0.1:8091/v1/chat/completions")

    def test_plan_params_react_to_heat(self):
        brain = LocalBrain(self.runtime, self.models)
        calm = brain.plan_params(plan("nominal"))
        hot = brain.plan_params(plan("hot"))
        self.assertGreaterEqual(calm["threads"], 1)
        self.assertEqual(hot["threads"], 1)
        self.assertLess(hot["ctx"], calm["ctx"])

    def test_command_is_complete(self):
        exe = self.runtime / "llama-server.exe"
        model = self.models / "m.gguf"
        exe.write_bytes(b"MZ")
        model.write_bytes(b"GGUF")
        brain = LocalBrain(self.runtime, self.models, port=8123)
        command = brain.build_command(exe, model, {"threads": 2, "ctx": 2048})
        joined = " ".join(command)
        self.assertIn("--model", command)
        self.assertIn(str(model), joined)
        self.assertIn("8123", joined)
        self.assertIn("2048", joined)
        self.assertIn("--no-webui", command)  # наружу не торчит лишний веб-интерфейс


class BrainRuntimeTests(unittest.TestCase):
    def setUp(self):
        self.tmp = tempfile.TemporaryDirectory()
        self.root = Path(self.tmp.name)
        self.runtime = self.root / "runtime"
        self.models = self.root / "models"
        self.runtime.mkdir()
        self.models.mkdir()
        (self.runtime / "llama-server.exe").write_bytes(b"MZ")
        (self.models / "qwen.gguf").write_bytes(b"GGUF" + b"x" * 1000)
        self.spawned: list[list[str]] = []
        self.proc = FakeProc()

    def tearDown(self):
        self.tmp.cleanup()

    def _brain(self, health_results, **kwargs):
        results = list(health_results)

        def health(_timeout=1.5):
            return results.pop(0) if results else False

        clock = {"t": 0.0}

        def now():
            clock["t"] += 1.0
            return clock["t"]

        def spawn(command):
            self.spawned.append(command)
            return self.proc

        return LocalBrain(self.runtime, self.models, spawn=spawn, health_get=health,
                          clock=now, sleep=lambda _s: None, **kwargs)

    def test_start_waits_for_health_and_reports_ready(self):
        brain = self._brain([False, False, True])
        result = brain.start(plan("nominal"))
        self.assertTrue(result["ok"], result)
        self.assertTrue(brain.running)
        self.assertEqual(len(self.spawned), 1)
        self.assertIn("--model", self.spawned[0])

    def test_start_fails_when_model_never_answers(self):
        brain = self._brain([False] * 200)
        result = brain.start(plan("nominal"))
        self.assertFalse(result["ok"])
        self.assertIn("не ответила", result["detail"])
        self.assertTrue(self.proc.terminated)  # не оставляем висеть процесс
        self.assertFalse(brain.owned)

    def test_stop_is_clean(self):
        brain = self._brain([True])
        brain.start(plan("nominal"))
        result = brain.stop()
        self.assertTrue(result["ok"])
        self.assertFalse(brain.running)

    def test_ensure_blocks_in_critical(self):
        brain = self._brain([True])
        brain.start(plan("nominal"))
        result = brain.ensure(plan("critical"))
        self.assertFalse(result["ok"])
        self.assertIn("перегрев", result["detail"])
        self.assertFalse(brain.running)

    def test_ensure_starts_once(self):
        # первая проверка — «а вдруг уже работает», вторая — быстрая в start(), третья — готовность
        brain = self._brain([False, False, True])
        first = brain.ensure(plan("warm"))
        second = brain.ensure(plan("warm"))
        self.assertTrue(first["ok"])
        self.assertTrue(second["ok"])
        self.assertEqual(len(self.spawned), 1)  # второй раз не поднимаем

    def test_missing_brains_do_not_crash(self):
        empty = self.root / "empty"
        brain = LocalBrain(empty / "runtime", empty / "models")
        self.assertFalse(brain.start(plan("nominal"))["ok"])
        self.assertIn("не установлены", brain.last_error)

    def test_status_shape(self):
        brain = self._brain([True])
        brain.start(plan("nominal"))
        status = brain.status()
        for key in ("installed", "running", "port", "chat_url", "model", "threads", "ctx"):
            self.assertIn(key, status)
        self.assertGreater(status["install_bytes"], 0)


class AppWindowTests(unittest.TestCase):
    def test_command_uses_app_mode_and_separate_profile(self):
        original = desktop.find_browser_app
        desktop.find_browser_app = lambda: (Path(r"C:\Edge\msedge.exe"), "edge")
        try:
            command = desktop.app_window_command("http://127.0.0.1:8090/", Path("/tmp/prof"))
        finally:
            desktop.find_browser_app = original
        self.assertIsNotNone(command)
        joined = " ".join(command)
        self.assertIn("--app=http://127.0.0.1:8090/", joined)
        self.assertIn("--user-data-dir=", joined)
        self.assertIn("--window-size=", joined)

    def test_no_browser_means_none(self):
        original = desktop.find_browser_app
        desktop.find_browser_app = lambda: None
        try:
            self.assertIsNone(desktop.app_window_command("http://127.0.0.1:1/"))
        finally:
            desktop.find_browser_app = original


class UninstallTests(unittest.TestCase):
    def setUp(self):
        self.tmp = tempfile.TemporaryDirectory()
        self.base = Path(self.tmp.name)
        self.install = self.base / "librarian"
        self.data = self.base / "librarian-data"
        self.install.mkdir()
        self.data.mkdir()

    def tearDown(self):
        self.tmp.cleanup()

    def test_marker_written(self):
        marker = desktop.write_install_marker(self.data, self.install)
        blob = json.loads(marker.read_text(encoding="utf-8"))
        self.assertEqual(blob["install_dir"], str(self.install))
        self.assertIn("created", blob)

    def test_safe_install_is_allowed(self):
        ok, reason = desktop.uninstall_check(self.install, self.data)
        self.assertTrue(ok, reason)

    def test_git_checkout_is_protected(self):
        (self.install / ".git").mkdir()
        ok, reason = desktop.uninstall_check(self.install, self.data)
        self.assertFalse(ok)
        self.assertIn("репозитор", reason)

    def test_foreign_folder_is_refused(self):
        other = self.base / "important"
        other.mkdir()
        ok, reason = desktop.uninstall_check(other, self.base / "another")
        self.assertFalse(ok)
        self.assertIn("не похожа", reason)

    def test_drive_root_is_refused(self):
        ok, _reason = desktop.uninstall_check(Path("/"), self.data)
        self.assertFalse(ok)

    def test_script_contains_both_folders_and_deletes_itself(self):
        script = desktop.build_uninstall_script(self.install, self.data, temp_dir=self.base / "tmp")
        text = script.read_bytes().decode("utf-8")  # без универсальных переводов строк
        self.assertIn("rd /s /q", text)
        self.assertIn(str(self.install), text)
        self.assertIn(str(self.data), text)
        self.assertIn('del /f /q "%~f0"', text)
        self.assertIn("\r\n", text)  # cmd на Windows ждёт CRLF

    def test_unsafe_script_raises(self):
        (self.install / ".git").mkdir()
        with self.assertRaises(PermissionError):
            desktop.build_uninstall_script(self.install, self.data, temp_dir=self.base / "tmp")


if __name__ == "__main__":
    unittest.main(verbosity=2)
