"""Тесты комментариев: чтение, автоответы, спам-фильтр, лимит ответов за заход."""
from __future__ import annotations

import sys
import tempfile
import unittest
from pathlib import Path

ROOT = Path(__file__).resolve().parent.parent
sys.path.insert(0, str(ROOT))

from youtube_studio.cli import build_context  # noqa: E402
from youtube_studio.comments import CommentWorker, looks_like_spam  # noqa: E402
from youtube_studio.config import Config  # noqa: E402
from youtube_studio.llm import LLM  # noqa: E402
from youtube_studio.logbus import LogBus  # noqa: E402
from youtube_studio.state import Runtime  # noqa: E402
from youtube_studio.store import Store  # noqa: E402


class FakeYT:
    def __init__(self, comments: list[dict] | None = None, connected: bool = True, comments_ready: bool = True):
        self.comments = comments or []
        self.connected = connected
        self.comments_ready = comments_ready
        self.posted: list[tuple[str, str]] = []

    def status(self) -> dict:
        return {"connected": self.connected, "comments_ready": self.comments_ready, "channel": "Мой канал"}

    def list_comments(self, max_results: int = 60) -> list[dict]:
        return self.comments[:max_results]

    def reply_comment(self, parent_comment_id: str, text: str) -> dict:
        self.posted.append((str(parent_comment_id), str(text)))
        return {"id": "reply-1", "text": text}


def _comment(comment_id: str, text: str, author: str = "Зритель") -> dict:
    return {
        "comment_id": comment_id, "video_id": "vid1", "video_title": "Обзор игры", "thread_id": "th-" + comment_id,
        "author": author, "text": text, "published_at": "2026-12-30T10:00:00Z", "like_count": 1,
    }


def _worker(td: str, yt: FakeYT, **cfg_overrides) -> CommentWorker:
    cfg = Config(Path(td))
    for key, value in cfg_overrides.items():
        cfg.set(key, value)
    store = Store(cfg.db_path)
    bus = LogBus(store)
    runtime = Runtime()
    llm = LLM(cfg, cfg.data_dir, offline=True)
    return CommentWorker(cfg, store, bus, runtime, yt, llm)  # type: ignore[arg-type]


class TestSpamFilter(unittest.TestCase):
    def test_spam_markers(self):
        self.assertTrue(looks_like_spam("https://example.com подпишись бесплатно"))
        self.assertTrue(looks_like_spam("Купи у меня за 500 руб"))
        self.assertTrue(looks_like_spam("ok"))
        self.assertTrue(looks_like_spam(""))
        self.assertFalse(looks_like_spam("Спасибо за обзор, очень полезно!"))
        self.assertFalse(looks_like_spam("А когда следующий выпуск?"))


class TestCommentWorker(unittest.TestCase):
    def test_tick_replies_and_skips_spam(self):
        with tempfile.TemporaryDirectory() as td:
            yt = FakeYT(
                [
                    _comment("c1", "Спасибо за обзор, очень полезно!"),
                    _comment("c2", "А когда следующий выпуск?"),
                    _comment("c3", "https://spam.example подпишись бесплатно"),
                    _comment("c4", "ок"),
                ]
            )
            worker = _worker(td, yt, comments_max_replies_per_run=10)
            stats = worker.tick()
            self.assertEqual(stats["checked"], 4)
            self.assertEqual(stats["new"], 4)
            self.assertEqual(stats["replied"], 2)
            self.assertEqual(stats["skipped"], 2)
            self.assertEqual(len(yt.posted), 2)
            parents = {p for p, _ in yt.posted}
            self.assertEqual(parents, {"c1", "c2"})
            counts = worker.store.comment_counts()
            self.assertEqual(counts["replied"], 2)
            self.assertEqual(counts["skipped"], 2)
            # ответы непустые, без ссылок
            for _, reply in yt.posted:
                self.assertTrue(5 <= len(reply) <= 400)
                self.assertFalse(looks_like_spam(reply))
            # повторный заход не дублирует ответы
            stats2 = worker.tick()
            self.assertEqual(stats2["new"], 0)
            self.assertEqual(stats2["replied"], 0)
            self.assertEqual(len(yt.posted), 2)

    def test_reply_budget(self):
        with tempfile.TemporaryDirectory() as td:
            comments = [_comment(f"c{i}", f"Спасибо за выпуск номер {i}, смотрю с удовольствием!") for i in range(5)]
            yt = FakeYT(comments)
            worker = _worker(td, yt, comments_max_replies_per_run=2)
            stats = worker.tick()
            self.assertEqual(stats["replied"], 2)
            self.assertEqual(len(yt.posted), 2)

    def test_replies_disabled(self):
        with tempfile.TemporaryDirectory() as td:
            yt = FakeYT([_comment("c1", "Спасибо за обзор, очень полезно!")])
            worker = _worker(td, yt, comments_reply=False)
            stats = worker.tick()
            self.assertEqual(stats["new"], 1)
            self.assertEqual(stats["replied"], 0)
            self.assertEqual(yt.posted, [])
            self.assertEqual(worker.store.comment_counts()["new"], 1)

    def test_no_reading_without_permission(self):
        with tempfile.TemporaryDirectory() as td:
            yt = FakeYT([_comment("c1", "Спасибо!")], connected=True, comments_ready=False)
            worker = _worker(td, yt)
            stats = worker.tick()
            self.assertEqual(stats["checked"], 0)
            self.assertEqual(yt.posted, [])
            self.assertEqual(worker.store.comment_counts()["total"], 0)

    def test_reply_to_manual_and_error(self):
        with tempfile.TemporaryDirectory() as td:
            yt = FakeYT([_comment("c1", "Как дела?")])
            worker = _worker(td, yt)
            worker.tick()
            # комментарий уже обработан (replied), но ручной ответ тоже должен пройти
            cid = worker.store.list_comments()[0]["id"]
            worker.store.update_comment(cid, status="new", reply="")
            self.assertTrue(worker.reply_to(cid, "Отлично, спасибо!"))
            self.assertIn(("c1", "Отлично, спасибо!"), yt.posted)
            row = worker.store.get_comment(cid)
            self.assertEqual(row["status"], "replied")
            self.assertEqual(row["reply"], "Отлично, спасибо!")
            # без подключения — отказ
            yt.connected = False
            self.assertFalse(worker.reply_to(cid, "ещё раз"))

    def test_reply_generation_without_ai(self):
        with tempfile.TemporaryDirectory() as td:
            yt = FakeYT([_comment("c1", "Спасибо за обзор, очень полезно!")])
            worker = _worker(td, yt)
            reply = worker.llm.reply_to_comment("Спасибо за обзор!", "", "Обзор игры")
            self.assertTrue(5 <= len(reply) <= 400)
            reply2 = worker.llm.reply_to_comment("А когда следующий выпуск?", "", "Обзор игры")
            self.assertTrue(reply2)
            self.assertNotEqual(reply, reply2)

    def test_panel_reply_all_helper(self):
        with tempfile.TemporaryDirectory() as td:
            yt = FakeYT([_comment("c1", "Спасибо за обзор, очень полезно!"), _comment("c2", "Когда продолжение?")])
            worker = _worker(td, yt)
            self.assertEqual(worker.reply_all_new(), 2)
            self.assertEqual(len(yt.posted), 2)


if __name__ == "__main__":
    unittest.main()

class TestStableCommentIds(unittest.TestCase):
    """Баг: fallback-id комментария строился через hash() — он меняется от запуска к запуску."""

    def test_fallback_id_is_deterministic(self):
        from youtube_studio.youtube import fallback_comment_id

        a = fallback_comment_id("thread-1", "Зритель", "Отличное видео!")
        b = fallback_comment_id("thread-1", "Зритель", "Отличное видео!")
        self.assertEqual(a, b)
        self.assertNotEqual(a, fallback_comment_id("thread-1", "Зритель", "Другой текст"))
        self.assertNotEqual(a, fallback_comment_id("thread-2", "Зритель", "Отличное видео!"))

    def test_fallback_id_stable_across_processes(self):
        """hash() в Python рандомизируется (PYTHONHASHSEED) — id должен быть одинаковым в разных процессах."""
        import os
        import subprocess

        code = (
            "import sys; sys.path.insert(0, r'%s');"
            "from youtube_studio.youtube import fallback_comment_id as f;"
            "print(f('thread-1', 'Зритель', 'Отличное видео!'))" % ROOT
        )
        outs = set()
        for seed in ("0", "1", "12345"):
            env = dict(os.environ, PYTHONHASHSEED=seed)
            proc = subprocess.run([sys.executable, "-c", code], capture_output=True, text=True, env=env)
            self.assertEqual(proc.returncode, 0, proc.stderr)
            outs.add(proc.stdout.strip())
        self.assertEqual(len(outs), 1, outs)

    def test_comment_added_twice_not_duplicated_in_db(self):
        with tempfile.TemporaryDirectory() as td:
            cfg = Config(Path(td))
            store = Store(cfg.db_path)
            bus = LogBus(store)
            runtime = Runtime()
            worker = CommentWorker(cfg, store, bus, runtime, FakeYT(), LLM(cfg, offline=True))
            cid = "thread-1:Зритель:12345"
            c = _comment(cid, "Классное видео, спасибо!")
            first = store.add_comment(cid, c["video_id"], c["video_title"], c["author"], c["text"],
                                      c["published_at"], c["like_count"])
            second = store.add_comment(cid, c["video_id"], c["video_title"], c["author"], c["text"],
                                       c["published_at"], c["like_count"])
            self.assertEqual(first, second)
            self.assertEqual(len(store.list_comments()), 1)
