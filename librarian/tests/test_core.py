"""Тесты ядра: тепло, песочница, библиотека, агент. Без сети и без железа."""

from __future__ import annotations

import json
import sys
import tempfile
import time
import unittest
from pathlib import Path

sys.path.insert(0, str(Path(__file__).resolve().parent.parent))

from core.agent import Agent
from core.audit import AuditLog
from core.config import Config
from core.library import DemoLibraryBackend, RemoteLibrary, sha256_text
from core.llm import parse_json_object
from core.sandbox import PermissionGuard, normalize_windows_path
from core.thermal import (
    CRITICAL,
    HOT,
    NOMINAL,
    WARM,
    CompositeSensorProvider,
    DemoSensorProvider,
    LibreHardwareMonitorProvider,
    ThermalGovernor,
    ThermalPlan,
)
from core.tools import ToolKit


class ThermalTests(unittest.TestCase):
    def test_levels_follow_temperature(self):
        gov = ThermalGovernor(DemoSensorProvider([45.0]), target_c=60.0)
        self.assertEqual(gov.plan().level, NOMINAL)

        gov = ThermalGovernor(DemoSensorProvider([54.0]), target_c=60.0)
        plan = gov.plan()
        self.assertEqual(plan.level, WARM)
        self.assertEqual(plan.concurrency, 1)
        self.assertGreater(plan.step_delay_ms, 0)

        gov = ThermalGovernor(DemoSensorProvider([58.5]), target_c=60.0)
        plan = gov.plan()
        self.assertEqual(plan.level, HOT)
        self.assertEqual(plan.priority, "idle")
        self.assertFalse(plan.allow_background)

        gov = ThermalGovernor(DemoSensorProvider([61.0]), target_c=60.0)
        plan = gov.plan()
        self.assertEqual(plan.level, CRITICAL)
        self.assertFalse(plan.allow_inference)
        self.assertEqual(plan.concurrency, 0)

    def test_hysteresis_prevents_flapping(self):
        # Перешли в HOT при 58.5 °C, при 57 °C не должны возвращаться в WARM
        gov = ThermalGovernor(DemoSensorProvider([58.5, 57.0, 57.0]), target_c=60.0)
        self.assertEqual(gov.plan().level, HOT)
        self.assertEqual(gov.plan().level, HOT)
        self.assertEqual(gov.plan().level, HOT)

    def test_no_sensor_is_cautious_but_alive(self):
        gov = ThermalGovernor(CompositeSensorProvider([DemoSensorProvider([])]), target_c=60.0)
        plan = gov.plan()
        # Пустой демо-датчик всё же отдаёт значение; проверяем отдельный случай без источников
        class Dead:
            name = "dead"
            def read(self):
                from core.thermal import Reading
                return Reading(source="unavailable")
        gov = ThermalGovernor(CompositeSensorProvider([Dead()]), target_c=60.0)
        plan = gov.plan()
        self.assertEqual(plan.level, HOT)
        self.assertIsNone(plan.temp_c)
        self.assertTrue(plan.allow_inference)  # чат не должен умирать

    def test_wait_for_capacity_returns_after_timeout(self):
        class Always:
            name = "always-hot"
            def read(self):
                from core.thermal import Reading
                return Reading(cpu_c=70.0, package_c=70.0, source="test")
        gov = ThermalGovernor(Always(), target_c=60.0, cooldown_s=0.01)
        plan = gov.wait_for_capacity(max_wait_s=0.05)
        self.assertEqual(plan.level, CRITICAL)
        self.assertFalse(plan.allow_inference)

    def test_lhm_parser_extracts_peak(self):
        tree = {
            "Text": "Sensor",
            "Children": [
                {
                    "Text": "CPU",
                    "Type": "Hardware",
                    "Children": [
                        {"Text": "CPU Package", "Value": "58.0 °C"},
                        {"Text": "Core #1", "Value": "56.0 °C"},
                    ],
                },
                {
                    "Text": "GPU",
                    "Type": "Hardware",
                    "Children": [{"Text": "GPU Core", "Value": "63.5 °C"}],
                },
                {"Text": "Why", "Value": "not a temperature"},
            ],
        }
        reading = LibreHardwareMonitorProvider("http://127.0.0.1:1/data.json").parse(tree)
        self.assertEqual(reading.cpu_c, 58.0)
        self.assertEqual(reading.gpu_c, 63.5)
        self.assertEqual(reading.package_c, 63.5)
        self.assertEqual(reading.source, "lhm")


class ConfigTests(unittest.TestCase):
    def test_load_tolerates_bom_and_unknown_keys(self):
        import tempfile as _tmp
        from core.config import Config

        with _tmp.TemporaryDirectory() as folder:
            data = Path(folder)
            (data / "config.json").write_text(
                '\ufeff{"target_temp_c": 57, "llm_url": "http://127.0.0.1:8091/v1/chat/completions",'
                ' "llm_model": "m", "мусор": 1}',
                encoding="utf-8",
            )
            cfg = Config.load(data)
            self.assertEqual(cfg.target_temp_c, 57)
            self.assertTrue(cfg.llm_url.endswith("/v1/chat/completions"))

    def test_public_dict_hides_secrets(self):
        from core.config import Config

        cfg = Config(llm_api_key="super-secret-key-1234", library_token="tok-abcdefgh")
        public = cfg.public_dict()
        self.assertNotIn("super-secret-key-1234", str(public))
        self.assertTrue(public["llm_api_key_set"])
        self.assertTrue(public["library_token_set"])


class SandboxTests(unittest.TestCase):
    def setUp(self):
        self.guard = PermissionGuard(allow_fs_write=False)

    def test_windows_is_locked(self):
        for path in (
            r"C:\Windows",
            r"c:/windows/system32/drivers/etc/hosts",
            r"C:\WINDOWS\System32",
            r"\\?\C:\Windows\explorer.exe",
            r"C:\Windows\\System32\\cmd.exe",
            r"D:\Windows\notepad.exe",
            r"C:\Program Files\App\app.exe",
            r"C:\Users\me\AppData\Roaming\Microsoft\Windows\Start Menu\Programs\Startup\x.lnk",
            r"C:\pagefile.sys",
            r"C:\\..\\Windows\\win.ini",
        ):
            decision = self.guard.check_path(path, "read")
            self.assertFalse(decision.allowed, f"должно быть запрещено: {path}")

    def test_whole_drive_is_locked(self):
        self.assertFalse(self.guard.check_path("C:\\", "read").allowed)
        self.assertFalse(self.guard.check_path("C:", "read").allowed)

    def test_user_files_are_readable(self):
        for path in (
            r"C:\Users\me\Documents\report.docx",
            r"D:\Проекты\код.py",
            r"\\server\share\file.txt",
        ):
            decision = self.guard.check_path(path, "read")
            self.assertTrue(decision.allowed, f"должно быть разрешено: {path} ({decision.reason})")

    def test_write_blocked_by_default(self):
        self.assertFalse(self.guard.check_path(r"D:\Проекты\a.txt", "write").allowed)

    def test_write_only_in_allowed_roots(self):
        guard = PermissionGuard(allow_fs_write=True, allowed_write_roots=[r"D:\Работа", r"E:\Заметки"])
        self.assertTrue(guard.check_path(r"D:\Работа\план.md", "write").allowed)
        self.assertFalse(guard.check_path(r"D:\Другое\план.md", "write").allowed)
        self.assertFalse(guard.check_path(r"C:\Windows\System32\evil.dll", "write").allowed)

    def test_registry_autostart_blocked(self):
        self.assertFalse(self.guard.check_registry(
            r"HKCU\Software\Microsoft\Windows\CurrentVersion\Run\Librarian", "read").allowed)
        self.assertFalse(self.guard.check_registry(r"HKLM\SYSTEM\CurrentControlSet\Services", "read").allowed)
        self.assertTrue(self.guard.check_registry(r"HKCU\Software\Vendor\App", "read").allowed)

    def test_destructive_commands_blocked(self):
        for cmd in (
            "format c: /q",
            "diskpart",
            "bcdedit /set {default} safeboot minimal",
            "shutdown /r /t 0",
            "takeown /f C:\\Windows /r",
            "taskkill /f /im lsass.exe",
            "reg delete HKLM\\Software\\Microsoft\\Windows\\CurrentVersion\\Run /v X /f",
        ):
            self.assertFalse(self.guard.check_command(cmd).allowed, f"должно быть запрещено: {cmd}")

    def test_normal_commands_allowed(self):
        self.assertTrue(self.guard.check_command("dir C:\\Users").allowed)
        self.assertTrue(self.guard.check_command("python --version").allowed)

    def test_tool_router_uses_guard(self):
        kit = ToolKit(self.guard)
        result = kit.call("fs.read", {"path": r"C:\Windows\win.ini"})
        self.assertFalse(result.ok)
        self.assertIn("запрещено", result.error)

    def test_path_normalizer(self):
        self.assertEqual(normalize_windows_path(r"C:/Windows/System32/"), r"c:\windows\system32")
        self.assertEqual(normalize_windows_path(r"\\?\C:\Temp\x.txt"), r"c:\temp\x.txt")


class LibraryTests(unittest.TestCase):
    def setUp(self):
        self.tmp = tempfile.TemporaryDirectory()
        self.dir = Path(self.tmp.name)
        self.backend = DemoLibraryBackend(self.dir / "cloud.json")
        self.lib = RemoteLibrary(self.dir, self.backend, cache_max_bytes=4096, cache_ttl_s=60)

    def tearDown(self):
        self.tmp.cleanup()

    def test_catalog_has_no_bodies(self):
        secret = "Абзац номер ноль. " * 40 + "ПАРОЛЬ-ОТ-БАНКА-42"
        page = self.lib.learn(secret, tags=["чай"])
        catalog_text = (self.dir / "catalog.json").read_text(encoding="utf-8")
        self.assertIn(page.id, catalog_text)
        self.assertIn("pages/" + page.id + ".json", catalog_text)  # адрес есть
        self.assertNotIn("ПАРОЛЬ-ОТ-БАНКА-42", catalog_text)  # тела страницы на диске нет
        self.assertEqual(json.loads(catalog_text)["pages"][0]["summary"], "")
        self.assertEqual([f.name for f in self.dir.iterdir() if f.suffix != ".json"], [])

    def test_read_fetches_from_cloud_and_verifies_hash(self):
        page = self.lib.write_page("Заметка", "Секретное содержимое", kind="note")
        self.lib._cache.clear()
        content = self.lib.read_page(page.id)
        self.assertEqual(content, "Секретное содержимое")
        # Порча содержимого в облаке должна быть замечена
        self.backend.pages[page.id]["content"] = "подменённое"
        self.lib._cache.clear()
        with self.assertRaises(ValueError):
            self.lib.read_page(page.id)

    def test_cache_is_bounded_and_expires(self):
        lib = RemoteLibrary(self.dir, self.backend, cache_max_bytes=200, cache_ttl_s=0.05)
        a = lib.write_page("A", "a" * 120)
        b = lib.write_page("B", "b" * 120)
        lib.read_page(a.id)
        lib.read_page(b.id)
        stats = lib.cache_stats()
        self.assertLessEqual(stats["ram_cache_bytes"], 200)
        self.assertEqual(stats["local_page_bodies"], 0)
        time.sleep(0.08)
        self.assertIsNone(lib._cache_get(a.id))

    def test_search_by_tags_and_text(self):
        self.lib.learn("Проект «Атлас»: дедлайн 12 марта", tags=["работа", "атлас"])
        self.lib.learn("Кот Барсик не любит рыбу", tags=["дом"])
        hits = self.lib.search("атлас")
        self.assertEqual(len(hits), 1)
        self.assertIn("Атлас", hits[0].title)
        self.assertEqual(len(self.lib.search("дом")), 1)

    def test_revision_and_forget(self):
        page = self.lib.write_page("Черновик", "v1")
        again = self.lib.write_page("Черновик", "v2", page_id=page.id)
        self.assertEqual(again.revision, 2)
        self.assertTrue(self.lib.forget(page.id))
        self.assertEqual(self.lib.search("Черновик"), [])
        self.assertNotIn(page.id, self.backend.pages)

    def test_learned_page_survives_restart_through_cloud_catalog(self):
        page = self.lib.learn("Мой любимый сорт чая — сенча", tags=["чай"])
        # «Перезапуск»: новый клиент синхронизирует каталог из облака
        restarted = RemoteLibrary(self.dir, DemoLibraryBackend(self.dir / "cloud.json"))
        restarted.sync_catalog()
        ids = [p.id for p in restarted.pages]
        self.assertIn(page.id, ids)
        self.assertEqual(restarted.read_page(page.id), "Мой любимый сорт чая — сенча")

    def test_sync_replaces_catalog(self):
        self.lib.learn("Факт номер один", tags=["разное"])
        backend2 = DemoLibraryBackend(None)
        backend2.catalog["pages"] = [{
            "id": "p_external01", "title": "Внешняя", "kind": "fact", "tags": ["x"],
            "location": "pages/p_external01.json",
        }]
        lib = RemoteLibrary(self.dir / "second", backend2)
        lib.sync_catalog()
        self.assertEqual([p.id for p in lib.pages], ["p_external01"])


class AgentTests(unittest.TestCase):
    def setUp(self):
        self.tmp = tempfile.TemporaryDirectory()
        self.dir = Path(self.tmp.name)
        self.cfg = Config()
        self.lib = RemoteLibrary(self.dir, DemoLibraryBackend(self.dir / "cloud.json"))
        self.auditor = AuditLog(self.dir)
        self.guard = PermissionGuard(False)
        self.gov = ThermalGovernor(DemoSensorProvider([45.0]))
        self.agent = Agent(self.cfg, self.lib, ToolKit(self.guard, self.auditor, self.gov), self.gov, self.auditor)

    def tearDown(self):
        self.tmp.cleanup()

    def test_remember_then_recall(self):
        reply = self.agent.handle("запомни: мой день рождения 4 мая")
        self.assertIn("Запомнил", reply["text"])
        self.assertEqual(len(self.lib.pages), 1)
        recall = self.agent.handle("что ты знаешь про день рождения?")
        self.assertIn("4 мая", recall["text"])

    def test_unknown_is_honest(self):
        reply = self.agent.handle("какой пароль от моего банка?")
        self.assertNotIn("пароль:", reply["text"].lower())
        self.assertIn("не буду выдумывать", reply["text"].lower())

    def test_thermal_blocks_reasoning(self):
        class Hot:
            name = "hot"
            def read(self):
                from core.thermal import Reading
                return Reading(cpu_c=66.0, package_c=66.0, source="test")
        gov = ThermalGovernor(Hot(), target_c=60.0, cooldown_s=0.01)
        agent = Agent(self.cfg, self.lib, ToolKit(self.guard, self.auditor, gov), gov, self.auditor)
        reply = agent.handle("привет")
        self.assertIn("притормозил", reply["text"])
        self.assertEqual(reply["tool_calls"], [])

    def test_thermal_status_tool_available(self):
        reply = self.agent.toolkit.call("thermal.status", {})
        self.assertTrue(reply.ok)
        self.assertIn("level", reply.output)
        self.assertIn(reply.output["level"], ("nominal", "warm", "hot", "critical"))

    def test_blocked_command_is_audited(self):
        result = self.agent.toolkit.call("exec.run", {"command": "diskpart"})
        self.assertFalse(result.ok)
        rows = self.auditor.recent(5)
        self.assertTrue(any(r["kind"] == "denied" for r in rows))
        self.assertIn("запрещено", result.error)

    def test_windows_read_through_agent(self):
        reply = self.agent.handle(r"прочитай C:\Windows\win.ini")
        self.assertIn("запрещено", reply["text"])

    def test_status_shape(self):
        status = self.agent.status()
        for key in ("thermal", "library", "tools", "llm", "config"):
            self.assertIn(key, status)
        self.assertEqual(status["library"]["local_page_bodies"], 0)

    def test_llm_json_parsing(self):
        self.assertEqual(parse_json_object('{"answer":"ок"}')["answer"], "ок")
        self.assertEqual(parse_json_object('```json\n{"tool":"fs.list","args":{}}\n```')["tool"], "fs.list")
        self.assertIsNone(parse_json_object("просто текст"))


if __name__ == "__main__":
    unittest.main(verbosity=2)
