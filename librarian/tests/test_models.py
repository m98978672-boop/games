"""Тесты бригады моделей: задачи, выбор, тепловые предпочтения, отказ и подстраховка."""

from __future__ import annotations

import sys
import tempfile
import unittest
from pathlib import Path

sys.path.insert(0, str(Path(__file__).resolve().parent.parent))

from core.audit import AuditLog
from core.config import Config
from core.library import DemoLibraryBackend, RemoteLibrary
from core.llm import LLMReply
from core.models import ModelRouter, ModelSpec, default_models, specs_from_config, specs_to_config
from core.sandbox import PermissionGuard
from core.thermal import DemoSensorProvider, ThermalGovernor, ThermalPlan
from core.tools import ToolKit


class FakeBrain:
    """Заглушка локальных мозгов без процессов и файлов."""

    def __init__(self, available=True, running=False, level_lock=None):
        self.available = available
        self.running = running
        self.model_name = "qwen-test"
        self.chat_url = "http://127.0.0.1:8091/v1/chat/completions"
        self.port = 8091
        self.last_error = ""

    def missing(self):
        return [] if self.available else ["нет файла модели .gguf"]

    def ensure(self, plan=None):
        if not self.available:
            return {"ok": False, "detail": "нет модели"}
        self.running = True
        return {"ok": True, "detail": "модель проснулась"}

    def stop(self):
        self.running = False
        return {"ok": True, "detail": "остановлена"}

    def status(self):
        return {"installed": self.available, "running": self.running, "model": self.model_name,
                "missing": self.missing(), "model_bytes": 1, "install_bytes": 1, "port": 8091}


class FakeClient:
    def __init__(self, ok=True, text="ответ модели", error="сеть недоступна"):
        self.ok = ok
        self.text = text
        self.error = error
        self.calls = 0
        self.configured = True

    def chat(self, messages, max_tokens=800, temperature=0.3):
        self.calls += 1
        return LLMReply(text=self.text, ok=self.ok, error="" if self.ok else self.error)

    def decide(self, messages, max_tokens=800):
        self.calls += 1
        return LLMReply(text=self.text, ok=self.ok, error="" if self.ok else self.error)


def plan(level="nominal"):
    return ThermalPlan(level=level, temp_c=50.0, source="test")


def cloud(model_id="cloud-deep", tasks=("reasoning",), key="k"):
    return ModelSpec(id=model_id, title="Облако " + model_id, tasks=list(tasks), provider="cloud",
                     url="https://api.example/v1/chat/completions", model="big", api_key=key, tier="deep")


class ClassifyTests(unittest.TestCase):
    def setUp(self):
        self.router = ModelRouter(default_models())

    def test_tasks_are_recognised(self):
        cases = {
            "привет, как дела": "chat",
            "напиши функцию на python для сортировки": "code",
            "почему падает этот sql-запрос, разбери пошагово": "reasoning",
            "что на скриншоте?": "vision",
            "запомни: я люблю чай": "memory",
            "что ты знаешь про чай?": "memory",
            "оцени риски и архитектуру проекта": "reasoning",
        }
        for text, expected in cases.items():
            self.assertEqual(self.router.classify(text), expected, text)


class ReadyTests(unittest.TestCase):
    def test_local_needs_brain(self):
        router = ModelRouter(default_models())
        local = router.get("local")
        ok, why = router.ready(local)
        self.assertFalse(ok)
        self.assertIn("мозги", why)

        router = ModelRouter(default_models(), brain=FakeBrain())
        local_spec = next(s for s in router.specs if s.id == "local")
        self.assertTrue(router.ready(local_spec)[0])

    def test_cloud_needs_key_and_url(self):
        router = ModelRouter(default_models())
        spec = next(s for s in router.specs if s.id == "cloud-deep")
        self.assertFalse(spec.enabled)
        spec.enabled = True
        ok, why = router.ready(spec)
        self.assertFalse(ok)
        self.assertIn("URL", why)
        spec.url = "https://api.example/v1/chat/completions"
        spec.model = "big"
        self.assertIn("ключ", router.ready(spec)[1])
        spec.api_key = "secret"
        self.assertTrue(router.ready(spec)[0])

    def test_demo_is_always_ready(self):
        router = ModelRouter(default_models())
        demo = next(s for s in router.specs if s.provider == "demo")
        self.assertTrue(router.ready(demo)[0])


class ChainTests(unittest.TestCase):
    def setUp(self):
        self.brain = FakeBrain()
        self.specs = [
            ModelSpec(id="local", title="Локальная", tasks=["chat", "memory", "code"], provider="local", tier="fast"),
            cloud(tasks=("reasoning", "code")),
            ModelSpec(id="demo", title="Демо", provider="demo", tasks=["chat", "memory"]),
        ]
        self.router = ModelRouter(self.specs, brain=self.brain)

    def ids(self, task, level="nominal"):
        return [s.id for s in self.router.chain(task, plan(level))]

    def test_cool_machine_prefers_local_for_chat(self):
        self.assertEqual(self.ids("chat")[0], "local")

    def test_deep_task_prefers_cloud_even_when_cool(self):
        self.assertEqual(self.ids("reasoning")[0], "cloud-deep")

    def test_hot_machine_sends_heavy_work_to_cloud(self):
        self.assertEqual(self.ids("code", "hot")[0], "cloud-deep")

    def test_critical_excludes_local(self):
        self.assertNotIn("local", self.ids("chat", "critical"))

    def test_demo_is_last_resort(self):
        self.assertEqual(self.ids("reasoning")[-1], "demo")

    def test_disabled_models_are_skipped(self):
        self.specs[1].enabled = False
        self.assertNotIn("cloud-deep", self.ids("reasoning"))


class RouterServiceTests(unittest.TestCase):
    def test_mark_used_and_status(self):
        router = ModelRouter(default_models(), brain=FakeBrain(), clock=lambda: 123.0)
        router.mark_used("local", 42)
        spec = router.get("local")
        self.assertEqual(spec.last_ms, 42)
        self.assertEqual(spec.last_used_at, 123.0)
        router.mark_used("local", 0, "ошибка")
        self.assertEqual(spec.last_error, "ошибка")
        row = next(r for r in router.status() if r["id"] == "local")
        self.assertIn("ready", row)
        self.assertIn("state", row)
        self.assertFalse(row["api_key_set"])

    def test_test_endpoint_honest_about_missing_key(self):
        router = ModelRouter(default_models(), brain=FakeBrain())
        spec = next(s for s in router.specs if s.id == "cloud-deep")
        spec.enabled = True
        spec.url = "https://api.example/v1/chat/completions"
        spec.model = "big"
        result = router.test("cloud-deep")
        self.assertFalse(result["ok"])
        self.assertIn("ключ", result["detail"])

    def test_test_uses_client_and_measures(self):
        ticks = iter([0.0, 0.25])
        router = ModelRouter(default_models(), brain=FakeBrain(),
                             client_factory=lambda spec: FakeClient(),
                             clock=lambda: next(ticks, 1.0))
        spec = next(s for s in router.specs if s.id == "local")
        result = router.test("local")
        self.assertTrue(result["ok"], result)
        self.assertGreater(result["ms"], 0)

    def test_secrets_not_leaked_in_status(self):
        specs = default_models()
        collection = specs + [cloud(key="super-secret-key")]
        router = ModelRouter(collection, brain=FakeBrain())
        dump = str(router.status())
        self.assertNotIn("super-secret-key", dump)

    def test_config_roundtrip(self):
        config = Config()
        specs = default_models(config)
        config.models = specs_to_config(specs)
        restored = specs_from_config(config)
        self.assertEqual([s.id for s in restored], [s.id for s in specs])
        self.assertTrue(any(s.provider == "demo" for s in restored))


class AgentCrewTests(unittest.TestCase):
    """Агент переключается на запасную модель и честно падает в демо-разум."""

    def setUp(self):
        self.tmp = tempfile.TemporaryDirectory()
        folder = Path(self.tmp.name)
        self.config = Config()
        self.library = RemoteLibrary(folder, DemoLibraryBackend(folder / "cloud.json"))
        self.auditor = AuditLog(folder)
        self.gov = ThermalGovernor(DemoSensorProvider([45.0]))
        self.brain = FakeBrain()
        self.router = ModelRouter(default_models(), brain=self.brain, governor=self.gov,
                                  auditor=self.auditor)
        self.agent = self._make_agent()
        self.agent.brain = self.brain

    def _make_agent(self):
        from core.agent import Agent

        toolkit = ToolKit(PermissionGuard(False), self.auditor, self.gov)
        return Agent(self.config, self.library, toolkit, self.gov, self.auditor,
                     router=self.router)

    def tearDown(self):
        self.tmp.cleanup()

    def _enable_cloud(self, ok=True):
        responses = {}
        self.router.client_for = lambda spec: responses.setdefault(spec.id, FakeClient(
            ok=(ok if spec.provider == "cloud" else True),
            text="облачный ответ" if spec.provider == "cloud" else "локальный ответ",
        ))
        return responses

    def test_local_model_answers_when_present(self):
        self._enable_cloud()
        reply = self.agent.handle("привет")
        self.assertEqual(reply["text"], "локальный ответ")
        self.assertEqual(reply["status"]["model"], "Локальная Qwen (на этом ПК)")
        self.assertEqual(reply["status"]["task"], "chat")

    def test_local_handles_reasoning_when_no_cloud(self):
        self._enable_cloud()
        reply = self.agent.handle("объясни подробно, почему так происходит")
        self.assertEqual(reply["status"]["task"], "reasoning")
        self.assertEqual(reply["text"], "локальный ответ")

    def test_cloud_answers_deep_question(self):
        spec = next(s for s in self.router.specs if s.id == "cloud-deep")
        spec.enabled = True
        spec.url = "https://api.example/v1/chat/completions"
        spec.model = "big"
        spec.api_key = "k"
        self._enable_cloud()
        reply = self.agent.handle("проанализируй архитектуру и риски")
        self.assertEqual(reply["text"], "облачный ответ")
        self.assertIn("облако", reply["status"]["model"].lower())
        self.assertEqual(reply["status"]["task"], "reasoning")

    def test_failing_cloud_falls_back_to_local(self):
        spec = next(s for s in self.router.specs if s.id == "cloud-deep")
        spec.enabled = True
        spec.url = "https://api.example/v1/chat/completions"
        spec.model = "big"
        spec.api_key = "k"
        clients = self._enable_cloud(ok=False)  # облако отвечает ошибкой
        reply = self.agent.handle("сравни варианты и подумай")
        # облако сломано (FakeClient ok=False) → отвечает следующая в цепочке — локальная
        self.assertIn("локальная", reply["status"]["model"].lower())
        self.assertEqual(reply["text"], "локальный ответ")
        self.assertTrue(clients["cloud-deep"].calls >= 1)

    def test_all_models_down_means_demo_with_reason(self):
        spec = next(s for s in self.router.specs if s.id == "local")
        spec.enabled = False
        self.router.client_for = lambda s: FakeClient(ok=False)
        self.agent.router.specs = [s for s in self.router.specs if s.id != "cloud-deep"]
        reply = self.agent.handle("привет")
        self.assertIn("демо", reply["status"]["model"])
        self.assertIn("демо-разуме", reply["text"])

    def test_model_update_persists_and_clears_client(self):
        result = self.agent.update_model("cloud-deep", {
            "enabled": True,
            "url": "https://api.example/v1/chat/completions",
            "model": "big",
            "api_key": "k",
        })
        self.assertTrue(result["ok"])
        stored = next(m for m in self.config.models if m["id"] == "cloud-deep")
        self.assertTrue(stored["enabled"])
        self.assertEqual(stored["api_key"], "k")
        self.assertNotIn("cloud-deep", self.router._clients)

    def test_crew_summary_is_honest(self):
        summary = self.agent.crew_summary()
        self.assertIn("локально", summary)
        self.assertIn("демо", summary)

    def test_no_models_installed_summary(self):
        self.brain.available = False
        self.agent.brain = FakeBrain(available=False)
        summary = self.agent.crew_summary()
        self.assertIn("демо-разум", summary)


if __name__ == "__main__":
    unittest.main(verbosity=2)
