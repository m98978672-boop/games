"""Тесты автообновления с GitHub (`youtube_studio.updater`) — без сети: подменяем GitHub-ответы."""
from __future__ import annotations

import hashlib
import io
import json
import sys
import tempfile
import unittest
import zipfile
from pathlib import Path

ROOT = Path(__file__).resolve().parent.parent
sys.path.insert(0, str(ROOT))

from youtube_studio import updater  # noqa: E402


def _release(ver: str, url: str = "", digest: str = "") -> dict:
    url = url or f"https://example.invalid/YouTube-Studio-{ver}.zip"
    return {"tag_name": f"yt-studio-v{ver}", "html_url": "https://github.com/x/y/releases/tag/x",
            "published_at": "2026-01-01T00:00:00Z",
            "assets": [{"name": f"YouTube-Studio-{ver}.zip", "size": 1234, "browser_download_url": url,
                        "digest": digest}]}


class TestVersion(unittest.TestCase):
    def test_version_tuple(self):
        self.assertEqual(updater.version_tuple("1.0.10"), (1, 0, 10))
        self.assertEqual(updater.version_tuple("v2.1"), (2, 1))
        self.assertEqual(updater.version_tuple(""), (0,))
        self.assertTrue(updater.is_newer("1.0.2", "1.0.1"))
        self.assertTrue(updater.is_newer("1.1", "1.0.99"))
        self.assertFalse(updater.is_newer("1.0.1", "1.0.1"))
        self.assertFalse(updater.is_newer("1.0.0", "1.0.1"))


class TestLatestRelease(unittest.TestCase):
    def _patch(self, items):
        self._old = updater._get_json
        updater._get_json = lambda url, timeout=15.0: items  # type: ignore[assignment]

    def tearDown(self):
        old = getattr(self, "_old", None)
        if old is not None:
            updater._get_json = old  # type: ignore[assignment]

    def test_picks_newest_yt_studio_release_with_zip(self):
        self._patch([
            {"tag_name": "game.rbxlx-123", "assets": [{"name": "x.zip", "browser_download_url": "u"}]},
            _release("1.0.0"),
            _release("1.0.1"),
            _release("1.0.2"),
            {"tag_name": "yt-studio-v9.9.9", "assets": []},  # без zip-ассета — пропускаем
        ])
        rel = updater.latest_release()
        self.assertIsNotNone(rel)
        self.assertEqual(rel["version"], "1.0.2")
        self.assertTrue(rel["url"].endswith("YouTube-Studio-1.0.2.zip"))

    def test_no_network_is_not_an_error(self):
        old = updater._get_json

        def boom(url, timeout=15.0):
            raise OSError("нет сети")

        updater._get_json = boom  # type: ignore[assignment]
        try:
            self.assertIsNone(updater.latest_release())
            chk = updater.check(current="1.0.0", timeout=1.0)
        finally:
            updater._get_json = old  # type: ignore[assignment]
        self.assertFalse(chk["ok"])
        self.assertFalse(chk["available"])

    def test_check_available_flag(self):
        self._patch([_release("1.0.2")])
        chk = updater.check(current="1.0.1", timeout=1.0)
        self.assertTrue(chk["ok"])
        self.assertTrue(chk["available"])
        self.assertEqual(chk["latest"], "1.0.2")
        chk2 = updater.check(current="1.0.2", timeout=1.0)
        self.assertFalse(chk2["available"])
        updater._get_json = self._old  # type: ignore[assignment]


class TestDownloadAndApply(unittest.TestCase):
    def _make_zip(self, path: Path, version: str = "9.9.9") -> Path:
        buf = io.BytesIO()
        with zipfile.ZipFile(buf, "w", zipfile.ZIP_DEFLATED) as z:
            z.writestr("YouTube-Studio/youtube_studio/__init__.py", f'__version__ = "{version}"\n')
            z.writestr("YouTube-Studio/youtube_studio/new_module.py", "VALUE = 1\n")
            z.writestr("YouTube-Studio/Запуск ПО.bat", "@echo off\r\n")
            z.writestr("YouTube-Studio/data/old_video.mp4", "не должно попасть")
            z.writestr("YouTube-Studio/.venv/lib.py", "не должно попасть")
            z.writestr("YouTube-Studio/client_secret.json", "{}")
        path.write_bytes(buf.getvalue())
        return path

    def test_download_sha256(self):
        with tempfile.TemporaryDirectory() as td:
            src = Path(td) / "a.bin"
            src.write_bytes(b"y" * 5000)
            digest = "sha256:" + hashlib.sha256(src.read_bytes()).hexdigest()
            dest = Path(td) / "out.bin"
            seen = []
            updater.download(src.as_uri(), dest, on_progress=lambda d, t: seen.append((d, t)), digest=digest)
            self.assertEqual(dest.read_bytes(), src.read_bytes())
            self.assertTrue(seen and seen[-1][0] == 5000)
            # несовпадение контрольной суммы — файл не остаётся
            with self.assertRaises(RuntimeError):
                updater.download(src.as_uri(), Path(td) / "bad.bin", digest="sha256:" + "0" * 64)
            self.assertFalse((Path(td) / "bad.bin").exists())

    def test_apply_zip_overwrites_code_and_keeps_data(self):
        with tempfile.TemporaryDirectory() as td:
            app = Path(td) / "app"
            data = app / "data"
            (app / "youtube_studio").mkdir(parents=True)
            (app / "youtube_studio" / "__init__.py").write_text('__version__ = "1.0.0"\n', encoding="utf-8")
            data.mkdir()
            (data / "studio.db").write_text("база", encoding="utf-8")
            zpath = self._make_zip(Path(td) / "YouTube-Studio-9.9.9.zip", "9.9.9")
            res = updater.apply_zip(zpath, app, data)
            self.assertTrue(res["ok"])
            self.assertEqual(res["version"], "9.9.9")
            self.assertEqual((app / "youtube_studio" / "__init__.py").read_text(encoding="utf-8"),
                             '__version__ = "9.9.9"\n')
            self.assertTrue((app / "youtube_studio" / "new_module.py").is_file())
            self.assertTrue((app / "Запуск ПО.bat").is_file())
            self.assertEqual((data / "studio.db").read_text(encoding="utf-8"), "база")
            self.assertFalse((app / "data" / "old_video.mp4").exists(), "data/ из архива не должен ставиться")
            self.assertFalse((app / ".venv").exists(), ".venv из архива не должен ставиться")
            self.assertFalse((app / "client_secret.json").exists(), "секреты не перезаписываются")
            applied = json.loads((data / "update" / "applied.json").read_text(encoding="utf-8"))
            self.assertEqual(applied["version"], "9.9.9")

    def test_apply_zip_blocks_zip_slip(self):
        """Пути с «..» и абсолютные пути из архива не должны выходить за пределы папки студии."""
        with tempfile.TemporaryDirectory() as td:
            app = Path(td) / "app"
            app.mkdir()
            buf = io.BytesIO()
            with zipfile.ZipFile(buf, "w", zipfile.ZIP_DEFLATED) as z:
                z.writestr("YouTube-Studio/youtube_studio/__init__.py", '__version__ = "9.9.9"\n')
                z.writestr("YouTube-Studio/../../evil.py", "EVIL = 1\n")
                z.writestr("/absolute.py", "EVIL = 2\n")
                z.writestr("YouTube-Studio/..\\win.py", "EVIL = 3\n")
                z.writestr("C:/drive.py", "EVIL = 4\n")
            zpath = Path(td) / "bad.zip"
            zpath.write_bytes(buf.getvalue())
            res = updater.apply_zip(zpath, app, Path(td) / "data")
            self.assertTrue(res["ok"])
            self.assertEqual(res["files"], 1)
            self.assertFalse((Path(td) / "evil.py").exists())
            self.assertFalse((app / "evil.py").exists())
            self.assertFalse((app / "absolute.py").exists())
            self.assertFalse((app / "win.py").exists())
            self.assertFalse((app / "drive.py").exists())

    def test_apply_zip_drops_stale_pycache(self):
        """Старый __pycache__ может отдать Python устаревший байткод (mtime .pyc — с точностью до секунды)."""
        with tempfile.TemporaryDirectory() as td:
            app = Path(td) / "app"
            pkg = app / "youtube_studio"
            cache = pkg / "__pycache__"
            cache.mkdir(parents=True)
            (pkg / "__init__.py").write_text('__version__ = "1.0.0"\n', encoding="utf-8")
            (cache / "__init__.cpython-311.pyc").write_bytes(b"\x00stale bytecode")
            (cache / "old_module.cpython-311.pyc").write_bytes(b"\x00stale")
            zpath = self._make_zip(Path(td) / "YouTube-Studio-9.9.9.zip", "9.9.9")
            updater.apply_zip(zpath, app, Path(td) / "data")
            self.assertFalse(cache.exists(), "__pycache__ должен быть удалён после обновления")
            self.assertTrue((pkg / "new_module.py").is_file())

    def test_status_roundtrip(self):
        with tempfile.TemporaryDirectory() as td:
            updater.save_status(td, {"current": "1.0.1", "latest": "1.0.2", "available": True})
            st = updater.load_status(td)
            self.assertEqual(st["latest"], "1.0.2")
            self.assertTrue(st["available"])
            self.assertEqual(updater.load_status(Path(td) / "нет-такой-папки"), {})


class TestRunOnceOffline(unittest.TestCase):
    def test_no_release_no_crash(self):
        old = updater._get_json
        updater._get_json = lambda url, timeout=15.0: (_ for _ in ()).throw(OSError("нет сети"))  # type: ignore
        try:
            with tempfile.TemporaryDirectory() as td:
                st = updater.run_once(Path(td) / "app", td, apply=False, restart=False, timeout=1.0)
                self.assertFalse(st["ok"])
                self.assertFalse(st["available"])
                self.assertIn("GitHub", st["last_error"])
                self.assertTrue((Path(td) / "update" / "status.json").is_file())
        finally:
            updater._get_json = old  # type: ignore[assignment]

    def test_available_but_not_applied_when_check_only(self):
        old_get, old_dl, old_apply = updater._get_json, updater.download, updater.apply_zip
        updater._get_json = lambda url, timeout=15.0: [_release("9.9.9")]  # type: ignore[assignment]
        calls = {"download": 0, "apply": 0, "restart": 0}

        def fake_download(url, dest, **kw):
            calls["download"] += 1
            Path(dest).write_bytes(b"zip")

        def fake_apply(*a, **kw):
            calls["apply"] += 1
            return {"ok": True, "version": "9.9.9", "files": 1}

        updater.download = fake_download  # type: ignore[assignment]
        updater.apply_zip = fake_apply  # type: ignore[assignment]
        old_restart = updater.restart_studio
        updater.restart_studio = lambda *a, **kw: calls.__setitem__("restart", calls["restart"] + 1) or True  # type: ignore
        try:
            with tempfile.TemporaryDirectory() as td:
                app = Path(td) / "app"
                app.mkdir()
                st = updater.run_once(app, td, apply=False, restart=False, timeout=1.0)
                self.assertTrue(st["available"])
                self.assertEqual(calls["download"], 0, "в режиме проверки ничего не скачиваем")
                st2 = updater.run_once(app, td, apply=True, restart=True, timeout=1.0)
                self.assertEqual(calls["download"], 1)
                self.assertEqual(calls["apply"], 1)
                self.assertEqual(calls["restart"], 1)
                self.assertTrue(st2["restarted"])
                self.assertEqual(st2["applied"], "9.9.9")
                self.assertFalse(st2["available"])
        finally:
            updater._get_json = old_get  # type: ignore[assignment]
            updater.download = old_dl  # type: ignore[assignment]
            updater.apply_zip = old_apply  # type: ignore[assignment]
            updater.restart_studio = old_restart  # type: ignore[assignment]

    def test_background_thread_can_be_disabled(self):
        old = updater.os.environ.get("STUDIO_UPDATE")
        updater.os.environ["STUDIO_UPDATE"] = "0"
        try:
            self.assertIsNone(updater.start_background(tempfile.mkdtemp()))
        finally:
            if old is None:
                updater.os.environ.pop("STUDIO_UPDATE", None)
            else:
                updater.os.environ["STUDIO_UPDATE"] = old


if __name__ == "__main__":
    unittest.main()