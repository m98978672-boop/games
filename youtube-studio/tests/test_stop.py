"""Тест остановки конвейера: кнопка СТОП прерывает рендер, процессов ffmpeg не остаётся."""
from __future__ import annotations

import subprocess
import sys
import tempfile
import time
import unittest
from pathlib import Path

ROOT = Path(__file__).resolve().parent.parent
sys.path.insert(0, str(ROOT))

from youtube_studio.cli import build_context  # noqa: E402


def _ffmpeg_procs() -> int:
    try:
        out = subprocess.run(["pgrep", "-fc", "imageio_ffmpeg|ffmpeg"], capture_output=True, text=True)
        return int(out.stdout.strip() or 0)
    except Exception:
        return -1


class TestStopPipeline(unittest.TestCase):
    def test_stop_mid_render(self):
        with tempfile.TemporaryDirectory() as td:
            ctx = build_context(td, demo=True)
            # Длинный ролик, чтобы точно застать рендер
            ctx.cfg.data["autonomy"] = True
            ctx.cfg.data["long_duration_min"] = 2
            ctx.cfg.data["workers"] = 1
            ctx.cfg.data["max_disk_gb"] = 1  # в песочнице мало свободного места
            before = _ffmpeg_procs()

            ctx.pipeline.ensure_started()
            # Ждём, пока начнётся рендер
            deadline = time.time() + 90
            saw_render = False
            while time.time() < deadline:
                st = ctx.runtime.pipeline_snapshot()
                if st.get("stage") == "render":
                    saw_render = True
                    break
                if st.get("status") in ("idle", "stopped", "error"):
                    break
                time.sleep(0.5)
            self.assertTrue(saw_render, "рендер не начался")

            t0 = time.time()
            ctx.pipeline.request_stop()
            ctx.pipeline.shutdown()
            self.assertLess(time.time() - t0, 25)

            st = ctx.runtime.pipeline_snapshot()
            self.assertEqual(st["status"], "stopped")
            self.assertFalse(ctx.pipeline.is_running())

            # Ни один ролик не должен остаться в статусе "новый"
            for v in ctx.store.list_videos(limit=10):
                self.assertIn(v["status"], ("aborted", "error", "rendered", "published", "scheduled"))

            # Хвостов ffmpeg не осталось
            deadline = time.time() + 10
            while time.time() < deadline and _ffmpeg_procs() > max(0, before):
                time.sleep(0.3)
            self.assertLessEqual(_ffmpeg_procs(), max(0, before))

    def test_stop_file(self):
        with tempfile.TemporaryDirectory() as td:
            ctx = build_context(td, demo=True)
            ctx.cfg.data["autonomy"] = True
            ctx.cfg.data["long_duration_min"] = 1
            ctx.cfg.data["max_disk_gb"] = 1
            ctx.pipeline.ensure_started()
            time.sleep(1.0)
            ctx.cfg.stop_file.write_text("stop", encoding="utf-8")
            deadline = time.time() + 20
            while time.time() < deadline and ctx.pipeline.is_running():
                time.sleep(0.5)
            self.assertFalse(ctx.pipeline.is_running())
            self.assertEqual(ctx.runtime.pipeline_snapshot()["status"], "stopped")


class TestStopRequestFile(unittest.TestCase):
    """Баг: `studio stop` при выключенной студии оставлял data/stop.request, и следующий запуск
    студии мгновенно останавливался (цикл первым делом видел файл и вызывал request_stop)."""

    def test_stop_command_while_stopped_leaves_no_file(self):
        import argparse

        from youtube_studio import cli
        from youtube_studio.config import Config

        with tempfile.TemporaryDirectory() as td:
            cfg = Config(Path(td))
            cli.cmd_stop(argparse.Namespace(data_dir=td))
            self.assertFalse(cfg.stop_file.exists(), "stop.request не должен оставаться у выключенной студии")

    def test_clear_stop_request_at_startup(self):
        from youtube_studio import cli
        from youtube_studio.config import Config

        with tempfile.TemporaryDirectory() as td:
            cfg = Config(Path(td))
            cfg.stop_file.write_text("stop", encoding="utf-8")
            self.assertTrue(cfg.stop_file.exists())
            cli.clear_stop_request(cfg)
            self.assertFalse(cfg.stop_file.exists())
            # повторный вызов безопасен
            cli.clear_stop_request(cfg)


if __name__ == "__main__":
    unittest.main()