"""Интеграционные тесты: UI-сервер агента и облачный REST-бэкенд библиотеки."""

from __future__ import annotations

import json
import sys
import tempfile
import threading
import unittest
import urllib.error
import urllib.request
from pathlib import Path

sys.path.insert(0, str(Path(__file__).resolve().parent.parent))
sys.path.insert(0, str(Path(__file__).resolve().parent.parent / "backend"))

from core import app as app_module
from core.library import HttpLibraryBackend, RemoteLibrary


def http(url: str, method: str = "GET", payload: dict | None = None, headers: dict | None = None):
    data = json.dumps(payload, ensure_ascii=False).encode("utf-8") if payload is not None else None
    req = urllib.request.Request(url, data=data, method=method)
    if data is not None:
        req.add_header("Content-Type", "application/json")
    for key, value in (headers or {}).items():
        req.add_header(key, value)
    try:
        with urllib.request.urlopen(req, timeout=10) as resp:
            body = resp.read()
            ctype = resp.headers.get("Content-Type", "")
            return resp.status, (json.loads(body) if "json" in ctype else body.decode("utf-8", "replace"))
    except urllib.error.HTTPError as exc:
        body = exc.read()
        try:
            return exc.code, json.loads(body)
        except ValueError:
            return exc.code, body.decode("utf-8", "replace")


class AgentServerTests(unittest.TestCase):
    @classmethod
    def setUpClass(cls):
        cls.tmp = tempfile.TemporaryDirectory()
        cls.ctx = app_module.build_context(Path(cls.tmp.name))
        cls.ctx.server.start()
        cls.base = f"http://127.0.0.1:{cls.ctx.server.port}"
        cls.token = cls.ctx.server.token

    @classmethod
    def tearDownClass(cls):
        cls.ctx.server.shutdown()
        cls.tmp.cleanup()

    def post(self, path, payload=None, token=True):
        headers = {"X-Librarian-Token": self.token} if token else {}
        return http(self.base + path, "POST", payload or {}, headers)

    def test_bootstrap_returns_token_and_status(self):
        code, data = http(self.base + "/api/bootstrap")
        self.assertEqual(code, 200)
        self.assertEqual(data["token"], self.token)
        self.assertIn("thermal", data["status"])
        self.assertIn("страниц", data["greeting"])

    def test_chat_requires_token(self):
        code, data = self.post("/api/chat", {"message": "привет"}, token=False)
        self.assertEqual(code, 403)
        self.assertIn("токен", data["error"])

    def test_chat_roundtrip_and_memory(self):
        code, data = self.post("/api/chat", {"message": "запомни: люблю крепкий чай без сахара"})
        self.assertEqual(code, 200)
        self.assertIn("Запомнил", data["text"])
        code, found = self.post("/api/memory/search", {"query": "чай"})
        self.assertEqual(code, 200)
        self.assertTrue(found["pages"])
        page_id = found["pages"][0]["id"]
        code, page = http(self.base + "/api/page/" + page_id)
        self.assertEqual(code, 200)
        self.assertIn("без сахара", page["content"])

    def test_write_page_and_stats(self):
        code, data = self.post("/api/memory/write", {
            "title": "Список дел",
            "content": "1. Позвонить маме\n2. Сходить в зал",
            "kind": "note",
            "tags": ["дела"],
        })
        self.assertEqual(code, 200)
        self.assertTrue(data["page"]["id"].startswith("p_"))
        code, status = http(self.base + "/api/status")
        self.assertEqual(status["library"]["local_page_bodies"], 0)

    def test_static_ui_and_traversal(self):
        code, body = http(self.base + "/")
        self.assertEqual(code, 200)
        self.assertIn("Библиотекарь", body)
        code, _ = http(self.base + "/../core/config.py")
        self.assertIn(code, (400, 403, 404))

    def test_brain_endpoint_reports_state(self):
        code, data = http(self.base + "/api/brain")
        self.assertEqual(code, 200)
        self.assertIn("installed", data)
        self.assertIn("running", data)
        self.assertIn("missing", data)

    def test_brain_start_without_model_is_honest(self):
        code, data = self.post("/api/brain", {"action": "start"})
        self.assertEqual(code, 200)
        if not data["brain"]["installed"]:
            self.assertFalse(data["result"]["ok"])
            self.assertIn("не установлены", data["result"]["detail"])

    def test_models_endpoint_lists_crew(self):
        code, data = http(self.base + "/api/models")
        self.assertEqual(code, 200)
        ids = [m["id"] for m in data["models"]]
        self.assertIn("local", ids)
        self.assertIn("demo", ids)
        self.assertIn("cloud-deep", ids)
        local = next(m for m in data["models"] if m["id"] == "local")
        self.assertFalse(local["ready"])  # в тестах модели не установлены
        self.assertIn("state", local)

    def test_models_update_persists_to_config(self):
        code, data = self.post("/api/models/update", {
            "id": "cloud-deep",
            "enabled": True,
            "url": "https://api.example/v1/chat/completions",
            "model": "big-model",
            "api_key": "test-key-123",
        })
        self.assertEqual(code, 200)
        self.assertTrue(data["ok"])
        saved = json.loads((Path(self.tmp.name) / "config.json").read_text(encoding="utf-8-sig"))
        entry = next(m for m in saved["models"] if m["id"] == "cloud-deep")
        self.assertTrue(entry["enabled"])
        self.assertEqual(entry["model"], "big-model")
        code, models = http(self.base + "/api/models")
        cloud = next(m for m in models["models"] if m["id"] == "cloud-deep")
        self.assertTrue(cloud["ready"])
        self.assertTrue(cloud["api_key_set"])
        self.assertNotIn("test-key-123", json.dumps(models))

    def test_model_test_endpoint(self):
        code, data = self.post("/api/models/test", {"id": "demo"})
        self.assertEqual(code, 200)
        self.assertTrue(data["ok"])
        code, missing = self.post("/api/models/test", {"id": "нет-такой"})
        self.assertFalse(missing["ok"])

    def test_chat_records_which_model_answered(self):
        code, data = self.post("/api/chat", {"message": "объясни подробно, почему небо синее"})
        self.assertEqual(code, 200)
        self.assertIn("task", data["status"])
        self.assertIn("model", data["status"])
        code, status = http(self.base + "/api/status")
        self.assertIn("models", status)
        self.assertTrue(status["last_model"])

    def test_uninstall_requires_word(self):
        code, data = self.post("/api/uninstall", {"confirm": "да"})
        self.assertEqual(code, 400)
        self.assertIn("УДАЛИТЬ", data["error"])

    def test_uninstall_refuses_repository_checkout(self):
        # тесты идут из рабочей копии репозитория — удалять её нельзя
        code, data = self.post("/api/uninstall", {"confirm": "УДАЛИТЬ"})
        self.assertEqual(code, 200)
        self.assertFalse(data["ok"])
        self.assertIn("репозитор", data["detail"])

    def test_folder_and_version(self):
        code, data = http(self.base + "/api/bootstrap")
        self.assertTrue(data.get("version"))
        self.assertTrue(data.get("data_dir"))
        code, result = self.post("/api/folder", {})
        self.assertEqual(code, 200)
        self.assertIn("detail", result)

    def test_config_update_persists(self):
        code, data = self.post("/api/config", {"target_temp_c": 58, "allow_fs_write": True})
        self.assertEqual(code, 200)
        self.assertEqual(data["config"]["target_temp_c"], 58)
        saved = json.loads((Path(self.tmp.name) / "config.json").read_text(encoding="utf-8"))
        self.assertEqual(saved["target_temp_c"], 58)
        self.assertNotIn("secret", json.dumps(data["config"]).lower())


class CloudBackendTests(unittest.TestCase):
    def setUp(self):
        import server as backend_server

        self.tmp = tempfile.TemporaryDirectory()
        self.dir = Path(self.tmp.name)
        self.backend_server = backend_server
        backend_server.Handler.store = backend_server.Store(str(self.dir / "lib.sqlite3"))
        backend_server.Handler.token = "test-token"
        self.httpd = backend_server.ThreadingHTTPServer(("127.0.0.1", 0), backend_server.Handler)
        self.port = self.httpd.server_address[1]
        threading.Thread(target=self.httpd.serve_forever, daemon=True).start()
        self.base = f"http://127.0.0.1:{self.port}"

    def tearDown(self):
        self.httpd.shutdown()
        self.httpd.server_close()
        self.tmp.cleanup()

    def test_auth_required(self):
        code, _ = http(self.base + "/catalog")
        self.assertEqual(code, 401)
        code, data = http(self.base + "/catalog", headers={"Authorization": "Bearer test-token"})
        self.assertEqual(code, 200)
        self.assertEqual(data["pages"], [])

    def test_full_roundtrip_from_client(self):
        client_dir = self.dir / "client"
        lib = RemoteLibrary(client_dir, HttpLibraryBackend(self.base, "test-token"))
        page = lib.write_page("Пароль от Wi-Fi", "сеть: dom-2, пароль: qwerty123", kind="fact", tags=["дом"])
        self.assertTrue((client_dir / "catalog.json").is_file())
        catalog_text = (client_dir / "catalog.json").read_text(encoding="utf-8")
        self.assertNotIn("qwerty123", catalog_text)

        # Второй «ПК» с тем же облаком видит каталог и достаёт тело по адресу
        other = RemoteLibrary(self.dir / "other", HttpLibraryBackend(self.base, "test-token"))
        other.sync_catalog()
        self.assertEqual([p.id for p in other.pages], [page.id])
        self.assertEqual(other.read_page(page.id), "сеть: dom-2, пароль: qwerty123")

        # Удаление в облаке убирает страницу из каталога
        self.assertTrue(lib.forget(page.id))
        other.sync_catalog()
        self.assertEqual(other.pages, [])

    def test_bad_payload_rejected(self):
        headers = {"Authorization": "Bearer test-token"}
        code, _ = http(self.base + "/pages/..%2Fevil", "PUT", {"content": "x"}, headers)
        self.assertEqual(code, 400)


if __name__ == "__main__":
    unittest.main(verbosity=2)
