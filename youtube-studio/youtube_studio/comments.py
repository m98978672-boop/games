"""Комментарии: читает комментарии под роликами канала и отвечает на них от имени канала.

Всё автоматически: раз в N минут (comments_check_min) студия проверяет новые комментарии,
спам пропускает, на нормальные отвечает коротким вежливым текстом (ИИ, а без ИИ — шаблон)
и сохраняет переписку в data/studio.db — панель показывает её на вкладке «Комментарии».

Нужно разрешение YouTube на комментарии (выдаётся один раз при подключении YouTube в панели:
«Подключить YouTube» → войти в Google → «Разрешить»). Токен хранится локально.
"""
from __future__ import annotations

import threading
import time
import urllib.parse
from typing import Any

from . import templates
from .config import Config
from .llm import LLM
from .logbus import LogBus
from .state import Runtime
from .store import Store
from .util import now_iso
from .youtube import YouTubeClient

SPAM_MARKERS = (
    "http://", "https://", "www.", "t.me/", "vk.com", "подпис", "подписк", "бесплатн", "зарабо",
    "казино", "ставк", "крипт", "розыгрыш", "пиши в лс", "купи", "скидк", "промокод", "лайк и подпишись",
)
MAX_REPLY_CHARS = 400


def looks_like_spam(text: str) -> bool:
    low = str(text or "").lower()
    if len(low.strip()) < 4:
        return True
    if "://" in low or low.count("http") or "t.me/" in low:
        return True
    return any(marker in low for marker in SPAM_MARKERS)


class CommentWorker:
    def __init__(self, cfg: Config, store: Store, bus: LogBus, runtime: Runtime, yt: YouTubeClient, llm: LLM):
        self.cfg = cfg
        self.store = store
        self.bus = bus
        self.runtime = runtime
        self.yt = yt
        self.llm = llm
        self._thread: threading.Thread | None = None
        self._stop = threading.Event()
        self._lock = threading.RLock()
        self._last_check = 0.0
        self._last_reply_at = 0.0
        self._warned_at = 0.0
        self._checked_flag = False

    # ------------------------------------------------------------ управление
    def is_running(self) -> bool:
        return bool(self._thread and self._thread.is_alive())

    def ensure_started(self) -> None:
        with self._lock:
            if self._thread and self._thread.is_alive():
                return
            self._stop.clear()
            self._thread = threading.Thread(target=self._loop, name="comments", daemon=True)
            self._thread.start()

    def request_stop(self) -> None:
        self._stop.set()

    def _interval_s(self) -> float:
        return max(60.0, float(self.cfg.get("comments_check_min") or 30) * 60.0)

    def _loop(self) -> None:
        self.bus.info("комментарии", "слежение за комментариями запущено")
        while not self._stop.is_set():
            try:
                self.tick()
            except Exception as exc:  # noqa: BLE001 — автономность важнее
                self.bus.warn("комментарии", f"ошибка проверки комментариев: {exc}")
            self._stop.wait(self._interval_s())

    # ------------------------------------------------------------ один заход
    def tick(self) -> dict[str, Any]:
        """Проверяет комментарии и отвечает на новые. Возвращает статистику захода."""
        now = time.time()
        self._last_check = now
        stats = {"checked": 0, "new": 0, "replied": 0, "skipped": 0, "skipped_due_to": ""}
        if not bool(self.cfg.get("comments_enabled")):
            return stats
        status = self.yt.status()
        if not status.get("connected"):
            self._warn_once("YouTube не подключен — комментарии пока не читаются (подключите в панели)")
            return stats
        if not status.get("comments_ready"):
            self._warn_once(
                "нужно разрешение на комментарии: откройте панель → «Подключить YouTube» и выберите «Разрешить»"
            )
            return stats
        try:
            items = self.yt.list_comments(max_results=int(self.cfg.get("comments_max_fetch") or 60))
        except Exception as exc:  # noqa: BLE001
            self._warn_once(f"не удалось прочитать комментарии: {exc}")
            return stats
        for item in items:
            added = self.store.add_comment(
                comment_id=str(item.get("comment_id") or ""),
                video_id=str(item.get("video_id") or ""),
                video_title=str(item.get("video_title") or ""),
                author=str(item.get("author") or ""),
                text=str(item.get("text") or ""),
                published=str(item.get("published_at") or ""),
                like_count=int(item.get("like_count") or 0),
            )
            stats["checked"] += 1
            if added and str(item.get("comment_id") or "") and added:
                pass
        new_comments = [c for c in self.store.list_comments(limit=60, status="new")]
        stats["new"] = len(new_comments)
        self._checked_flag = True
        if not bool(self.cfg.get("comments_reply")):
            return stats
        budget = max(1, int(self.cfg.get("comments_max_replies_per_run") or 10))
        tone = str(self.cfg.get("comments_reply_tone") or "")
        for comment in new_comments:
            if stats["replied"] >= budget:
                break
            if self._stop.is_set():
                break
            text = str(comment.get("text") or "")
            if looks_like_spam(text):
                self.store.update_comment(int(comment["id"]), status="skipped", reply="")
                stats["skipped"] += 1
                continue
            try:
                reply = self.llm.reply_to_comment(text, tone, str(comment.get("video_title") or ""))
                reply = templates.clean_reply(reply)
                if looks_like_spam(reply) or len(reply) < 5:
                    reply = templates.reply_template(text, tone)
                reply = reply[:MAX_REPLY_CHARS]
                result = self.yt.reply_comment(str(comment["comment_id"]), reply)
                self.store.update_comment(
                    int(comment["id"]), status="replied", reply=reply, replied_at=now_iso()
                )
                stats["replied"] += 1
                self._last_reply_at = time.time()
                self.bus.ok(
                    "комментарии",
                    f"ответил {comment.get('author') or 'зрителю'} под «{str(comment.get('video_title') or '')[:40]}»: {reply[:80]}",
                )
                time.sleep(1.2)  # не спамим API
            except Exception as exc:  # noqa: BLE001
                self.bus.warn("комментарии", f"не удалось ответить на комментарий #{comment['id']}: {exc}")
                break
        return stats

    def _warn_once(self, message: str) -> None:
        now = time.time()
        if now - self._warned_at > 3600:
            self._warned_at = now
            self.bus.warn("комментарии", message)

    # ------------------------------------------------------------ панель: ручной ответ
    def reply_to(self, comment_id: int, text: str = "") -> bool:
        """Отвечает на один комментарий (текст пустой — придумает ИИ). Возвращает True при успехе."""
        comment = self.store.get_comment(comment_id)
        if not comment:
            return False
        status = self.yt.status()
        if not (status.get("connected") and status.get("comments_ready")):
            self.bus.warn("комментарии", "нужно разрешение на комментарии: подключите YouTube заново")
            return False
        body = templates.clean_reply(text or "")
        if not body:
            body = self.llm.reply_to_comment(
                str(comment.get("text") or ""), str(self.cfg.get("comments_reply_tone") or ""),
                str(comment.get("video_title") or ""),
            )
        body = templates.clean_reply(body)[:MAX_REPLY_CHARS]
        if looks_like_spam(body) or len(body) < 5:
            body = templates.reply_template(str(comment.get("text") or ""), str(self.cfg.get("comments_reply_tone") or ""))
        try:
            self.yt.reply_comment(str(comment["comment_id"]), body)
        except Exception as exc:  # noqa: BLE001
            self.bus.err("комментарии", f"не удалось ответить: {exc}")
            return False
        self.store.update_comment(int(comment_id), status="replied", reply=body, replied_at=now_iso())
        self.bus.ok("комментарии", f"ответил {comment.get('author') or 'зрителю'}: {body[:80]}")
        return True

    def reply_all_new(self) -> int:
        """Проверяет комментарии и отвечает на все новые (в пределах лимита за заход)."""
        stats = self.tick()
        return int(stats.get("replied") or 0)