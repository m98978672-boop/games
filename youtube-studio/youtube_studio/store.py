"""SQLite-хранилище: ролики, события, ключ-значение. Потокобезопасно."""
from __future__ import annotations

import json
import sqlite3
import threading
from pathlib import Path
from typing import Any

from .util import ensure_dir, now_iso

_SCHEMA = """
CREATE TABLE IF NOT EXISTS videos (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    created TEXT NOT NULL,
    updated TEXT NOT NULL,
    kind TEXT NOT NULL,
    status TEXT NOT NULL DEFAULT 'new',
    title TEXT DEFAULT '',
    topic TEXT DEFAULT '',
    description TEXT DEFAULT '',
    duration_s REAL DEFAULT 0,
    path TEXT DEFAULT '',
    thumb TEXT DEFAULT '',
    srt TEXT DEFAULT '',
    yt_id TEXT DEFAULT '',
    yt_url TEXT DEFAULT '',
    publish_at TEXT DEFAULT '',
    error TEXT DEFAULT '',
    meta TEXT DEFAULT '{}'
);
CREATE INDEX IF NOT EXISTS idx_videos_status ON videos(status);
CREATE INDEX IF NOT EXISTS idx_videos_created ON videos(created);

CREATE TABLE IF NOT EXISTS events (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    ts TEXT NOT NULL,
    level TEXT NOT NULL,
    stage TEXT NOT NULL,
    message TEXT NOT NULL
);
CREATE INDEX IF NOT EXISTS idx_events_id ON events(id);

CREATE TABLE IF NOT EXISTS kv (
    key TEXT PRIMARY KEY,
    value TEXT NOT NULL
);

CREATE TABLE IF NOT EXISTS comments (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    comment_id TEXT UNIQUE NOT NULL,
    video_id TEXT DEFAULT '',
    video_title TEXT DEFAULT '',
    author TEXT DEFAULT '',
    text TEXT DEFAULT '',
    published TEXT DEFAULT '',
    like_count INTEGER DEFAULT 0,
    status TEXT DEFAULT 'new',
    reply TEXT DEFAULT '',
    replied_at TEXT DEFAULT '',
    created TEXT NOT NULL
);
CREATE INDEX IF NOT EXISTS idx_comments_status ON comments(status);
"""

_COLUMNS = {
    "created", "updated", "kind", "status", "title", "topic", "description", "duration_s",
    "path", "thumb", "srt", "yt_id", "yt_url", "publish_at", "error", "meta",
}


class Store:
    def __init__(self, db_path: str | Path):
        self.db_path = Path(db_path)
        ensure_dir(self.db_path.parent)
        self._lock = threading.RLock()
        self._init()

    def _connect(self) -> sqlite3.Connection:
        conn = sqlite3.connect(str(self.db_path), timeout=30)
        conn.row_factory = sqlite3.Row
        conn.execute("PRAGMA journal_mode=WAL")
        conn.execute("PRAGMA busy_timeout=5000")
        return conn

    def _init(self) -> None:
        with self._lock, self._connect() as conn:
            conn.executescript(_SCHEMA)
            conn.commit()

    # ------------------------------------------------------------ видео
    def create_video(self, kind: str, title: str = "", topic: str = "") -> int:
        ts = now_iso()
        with self._lock, self._connect() as conn:
            cur = conn.execute(
                "INSERT INTO videos (created, updated, kind, status, title, topic, meta) VALUES (?,?,?,?,?,?,?)",
                (ts, ts, kind, "new", title, topic, "{}"),
            )
            conn.commit()
            return int(cur.lastrowid)

    def update_video(self, video_id: int, **fields: Any) -> None:
        clean = {k: v for k, v in fields.items() if k in _COLUMNS}
        if not clean:
            return
        clean["updated"] = now_iso()
        if "meta" in clean and not isinstance(clean["meta"], str):
            clean["meta"] = json.dumps(clean["meta"], ensure_ascii=False)
        cols = ", ".join(f"{k}=?" for k in clean)
        with self._lock, self._connect() as conn:
            conn.execute(f"UPDATE videos SET {cols} WHERE id=?", (*clean.values(), video_id))
            conn.commit()

    def get_video(self, video_id: int) -> dict[str, Any] | None:
        with self._lock, self._connect() as conn:
            row = conn.execute("SELECT * FROM videos WHERE id=?", (video_id,)).fetchone()
        return self._row(row)

    def list_videos(self, limit: int = 50, status: str | None = None) -> list[dict[str, Any]]:
        with self._lock, self._connect() as conn:
            if status:
                rows = conn.execute(
                    "SELECT * FROM videos WHERE status=? ORDER BY id DESC LIMIT ?", (status, limit)
                ).fetchall()
            else:
                rows = conn.execute("SELECT * FROM videos ORDER BY id DESC LIMIT ?", (limit,)).fetchall()
        return [self._row(r) for r in rows]

    def count_videos(self, status: str | None = None) -> int:
        with self._lock, self._connect() as conn:
            if status:
                row = conn.execute("SELECT COUNT(*) AS c FROM videos WHERE status=?", (status,)).fetchone()
            else:
                row = conn.execute("SELECT COUNT(*) AS c FROM videos").fetchone()
        return int(row["c"]) if row else 0

    def delete_video(self, video_id: int) -> None:
        video = self.get_video(video_id)
        if video:
            for field in ("path", "thumb", "srt"):
                p = video.get(field)
                if p:
                    try:
                        Path(p).unlink(missing_ok=True)
                    except OSError:
                        pass
        with self._lock, self._connect() as conn:
            conn.execute("DELETE FROM videos WHERE id=?", (video_id,))
            conn.commit()

    def retry_candidates(self, limit: int = 3) -> list[dict[str, Any]]:
        """Ролики с ошибкой загрузки, которые стоит попробовать выложить ещё раз."""
        videos = self.list_videos(limit=200, status="upload_failed")
        out = []
        for v in videos:
            meta = v.get("meta") or {}
            if int(meta.get("upload_attempts", 0)) < 3 and v.get("path"):
                out.append(v)
            if len(out) >= limit:
                break
        return out

    @staticmethod
    def _row(row: sqlite3.Row | None) -> dict[str, Any] | None:
        if row is None:
            return None
        data = dict(row)
        try:
            data["meta"] = json.loads(data.get("meta") or "{}")
        except json.JSONDecodeError:
            data["meta"] = {}
        return data

    # ------------------------------------------------------------ события
    def add_event(self, level: str, stage: str, message: str) -> int:
        with self._lock, self._connect() as conn:
            cur = conn.execute(
                "INSERT INTO events (ts, level, stage, message) VALUES (?,?,?,?)",
                (now_iso(), level, stage, message[:2000]),
            )
            conn.commit()
            return int(cur.lastrowid)

    def events_since(self, after_id: int, limit: int = 300) -> list[dict[str, Any]]:
        with self._lock, self._connect() as conn:
            rows = conn.execute(
                "SELECT * FROM events WHERE id > ? ORDER BY id ASC LIMIT ?", (after_id, limit)
            ).fetchall()
        return [dict(r) for r in rows]

    def recent_events(self, limit: int = 100) -> list[dict[str, Any]]:
        with self._lock, self._connect() as conn:
            rows = conn.execute("SELECT * FROM events ORDER BY id DESC LIMIT ?", (limit,)).fetchall()
        return [dict(r) for r in reversed(rows)]

    def last_event_id(self) -> int:
        with self._lock, self._connect() as conn:
            row = conn.execute("SELECT COALESCE(MAX(id), 0) AS m FROM events").fetchone()
        return int(row["m"]) if row else 0

    # ------------------------------------------------------------ kv
    def kv_get(self, key: str, default: str = "") -> str:
        with self._lock, self._connect() as conn:
            row = conn.execute("SELECT value FROM kv WHERE key=?", (key,)).fetchone()
        return row["value"] if row else default

    def kv_set(self, key: str, value: str) -> None:
        with self._lock, self._connect() as conn:
            conn.execute(
                "INSERT INTO kv (key, value) VALUES (?, ?) ON CONFLICT(key) DO UPDATE SET value=excluded.value",
                (key, value),
            )
            conn.commit()

    # ------------------------------------------------------------ комментарии
    def add_comment(self, comment_id: str, video_id: str = "", video_title: str = "", author: str = "",
                    text: str = "", published: str = "", like_count: int = 0) -> int | None:
        """Добавляет новый комментарий (если его ещё нет). Возвращает id или None."""
        with self._lock, self._connect() as conn:
            row = conn.execute("SELECT id FROM comments WHERE comment_id=?", (comment_id,)).fetchone()
            if row:
                return int(row["id"])
            cur = conn.execute(
                "INSERT INTO comments (comment_id, video_id, video_title, author, text, published, like_count, status, created) "
                "VALUES (?,?,?,?,?,?,?,?,?)",
                (comment_id, video_id, video_title, author, text[:2000], published, int(like_count), "new", now_iso()),
            )
            conn.commit()
            return int(cur.lastrowid)

    def list_comments(self, limit: int = 100, status: str | None = None) -> list[dict[str, Any]]:
        with self._lock, self._connect() as conn:
            if status:
                rows = conn.execute(
                    "SELECT * FROM comments WHERE status=? ORDER BY id DESC LIMIT ?", (status, limit)
                ).fetchall()
            else:
                rows = conn.execute("SELECT * FROM comments ORDER BY id DESC LIMIT ?", (limit,)).fetchall()
        return [dict(r) for r in rows]

    def get_comment(self, comment_id: int) -> dict[str, Any] | None:
        with self._lock, self._connect() as conn:
            row = conn.execute("SELECT * FROM comments WHERE id=?", (int(comment_id),)).fetchone()
        return dict(row) if row else None

    def update_comment(self, comment_id: int, **fields: Any) -> None:
        allowed = {"status", "reply", "replied_at"}
        sets = []
        values: list[Any] = []
        for key, value in fields.items():
            if key in allowed:
                sets.append(f"{key}=?")
                values.append(value)
        if not sets:
            return
        values.append(int(comment_id))
        with self._lock, self._connect() as conn:
            conn.execute(f"UPDATE comments SET {', '.join(sets)} WHERE id=?", values)
            conn.commit()

    # ------------------------------------------------------------ деньги (трекер дохода)
    def money_entries(self) -> list[dict[str, Any]]:
        """Записи о заработке (вручную из панели): [{ts, amount, note}]."""
        import json as _json

        try:
            data = _json.loads(self.kv_get("money_entries", "[]") or "[]")
            return [e for e in data if isinstance(e, dict)]
        except Exception:  # noqa: BLE001
            return []

    def add_money(self, amount: float, note: str = "") -> dict[str, Any]:
        """Добавляет запись о доходе (например, выплата AdSense) и возвращает итог."""
        import json as _json
        import time as _time

        entries = self.money_entries()
        entries.append({"ts": _time.strftime("%Y-%m-%d %H:%M"), "amount": float(amount), "note": str(note)[:200]})
        entries = entries[-200:]
        self.kv_set("money_entries", _json.dumps(entries, ensure_ascii=False))
        return self.money_total()

    def money_total(self) -> dict[str, Any]:
        entries = self.money_entries()
        total = sum(float(e.get("amount") or 0) for e in entries)
        return {"total": round(total, 2), "count": len(entries), "entries": entries[-30:]}

    def comment_counts(self) -> dict[str, int]:
        with self._lock, self._connect() as conn:
            rows = conn.execute("SELECT status, COUNT(*) AS n FROM comments GROUP BY status").fetchall()
        counts = {"new": 0, "replied": 0, "skipped": 0, "total": 0}
        for row in rows:
            counts[str(row["status"])] = int(row["n"])
            counts["total"] += int(row["n"])
        return counts

    # ------------------------------------------------------------ уборка
    def prune(self, keep_last_n: int = 12, keep_days_events: int = 14) -> list[int]:
        """Удаляет локальные файлы старых роликов (сверх keep_last_n) и старые события.

        Возвращает список удалённых id.
        """
        removed: list[int] = []
        with self._lock, self._connect() as conn:
            rows = conn.execute(
                "SELECT id, path, thumb FROM videos WHERE path != '' ORDER BY id DESC LIMIT -1 OFFSET ?",
                (max(1, keep_last_n),),
            ).fetchall()
            for row in rows:
                vid = int(row["id"])
                for field in ("path", "thumb"):
                    p = row[field]
                    if p:
                        try:
                            Path(p).unlink(missing_ok=True)
                        except OSError:
                            pass
                conn.execute(
                    "UPDATE videos SET path='', thumb='', updated=? WHERE id=?",
                    (now_iso(), vid),
                )
                removed.append(vid)
            conn.execute("DELETE FROM events WHERE ts < datetime('now', ?)", (f"-{keep_days_events} days",))
            conn.commit()
        return removed