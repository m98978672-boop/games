"""Bounded, inspectable skill memory: the autopilot "learns" without training.

Two things are stored and both are plain data on local disk so an operator can
read, diff and delete them:

* **screen -> intent** table: the intent that previously produced a visible
  change on a screen with this coarse signature. A hit skips the slow model,
  which is what makes repeated situations cheap;
* **outcome log**: ``(signature, intent, changed)`` triples used to rank intents
  per screen and to report how often the reflex layer guessed right.

No gradients, no network, no free text from the game. A miss simply falls back
to the advisor, so a wrong memory entry costs one wasted action at worst.
"""
from __future__ import annotations

import json
import os
import re
import sqlite3
import tempfile
import threading
from dataclasses import dataclass
from pathlib import Path

SIGNATURE_PATTERN = r"[0-9a-f]{16}"
signature_pattern = re.compile(SIGNATURE_PATTERN)
MAX_ENTRIES = 5_000
MIN_CONFIDENCE = 0.6


@dataclass(frozen=True)
class Skill:
    signature: str
    intent: str
    hits: int
    misses: int

    @property
    def confidence(self) -> float:
        total = self.hits + self.misses
        return self.hits / total if total else 0.0


class SkillMemory:
    """SQLite-backed memory; one row per (signature, intent) pair."""

    def __init__(self, path: Path | str | None = None, *, max_entries: int = MAX_ENTRIES,
                 min_confidence: float = MIN_CONFIDENCE):
        self.path = Path(path) if path is not None else None
        self.max_entries = max_entries
        self.min_confidence = min_confidence
        self._rows: dict[tuple[str, str], list[int]] = {}
        self.capacity_rejections = 0
        # Hot cache of the last lookups: with a disk database every recall() would
        # be a query, and the reflex loop does one per frame. Bounded on purpose.
        self._hot: dict[str, str | None] = {}
        self._hot_limit = 512
        # A connection is cheap to open but 10x dearer than reusing one, and the
        # reflex loop reads and writes once per tick. WAL keeps readers fast.
        # One connection *per thread*: sqlite3 forbids sharing a connection across
        # threads, and the real-time loop calls the agent from a worker thread.
        self._conns: dict[int, sqlite3.Connection] = {}
        self._db_versions: dict[int, int] = {}
        if self.path is not None:
            self.path.parent.mkdir(parents=True, exist_ok=True, mode=0o700)
            with self._connect() as db:
                db.execute(
                    "CREATE TABLE IF NOT EXISTS skills ("
                    " signature TEXT NOT NULL, intent TEXT NOT NULL,"
                    " hits INTEGER NOT NULL DEFAULT 0, misses INTEGER NOT NULL DEFAULT 0,"
                    " last_seen REAL NOT NULL, PRIMARY KEY (signature, intent))")
                # recall() runs once per frame, so the lookup must be indexed.
                db.execute(
                    "CREATE INDEX IF NOT EXISTS skills_signature ON skills (signature)")

    def _connect(self):
        assert self.path is not None
        key = threading.get_ident()
        conn = self._conns.get(key)
        if conn is None:
            conn = sqlite3.connect(self.path, timeout=30, isolation_level=None)
            conn.execute("PRAGMA journal_mode=WAL")
            conn.execute("PRAGMA synchronous=NORMAL")
            self._conns[key] = conn
            self._db_versions[key] = conn.execute("PRAGMA data_version").fetchone()[0]
        return conn

    def close(self) -> None:
        """Close every thread's connection (safe to call from any thread)."""
        for conn in list(self._conns.values()):
            try:
                conn.close()
            except sqlite3.Error:
                pass
        self._conns.clear()
        self._db_versions.clear()
        self._hot.clear()

    # -- writes -----------------------------------------------------------
    def record(self, signature: str, intent: str, changed: bool) -> bool:
        intent = (intent or "").strip().upper()
        if not signature_pattern.fullmatch(signature or ""):
            raise ValueError("invalid screen signature")
        if not isinstance(intent, str) or not intent or len(intent) > 32 or not intent.isalnum():
            raise ValueError("invalid intent")
        if type(changed) is not bool:
            raise ValueError("changed must be boolean")
        self._hot.pop(signature, None)
        if self.path is None:
            key = (signature, intent)
            if key not in self._rows and len(self._rows) >= self.max_entries:
                self.capacity_rejections += 1
                return False
            hits, misses = self._rows.setdefault(key, [0, 0])
            self._rows[key] = [hits + int(changed), misses + int(not changed)]
            return True
        db = self._connect()
        db.execute("BEGIN IMMEDIATE")
        try:
            present = db.execute("SELECT 1 FROM skills WHERE signature=? AND intent=?",
                                 (signature, intent)).fetchone() is not None
            if not present and db.execute("SELECT COUNT(*) FROM skills").fetchone()[0] >= self.max_entries:
                db.execute("COMMIT")
                self.capacity_rejections += 1
                return False
            column = "hits" if changed else "misses"
            db.execute(
                "INSERT INTO skills (signature, intent, hits, misses, last_seen) VALUES (?,?,?,?, strftime('%s','now'))"
                f" ON CONFLICT(signature, intent) DO UPDATE SET {column} = {column} + 1,"
                " last_seen = strftime('%s','now')",
                (signature, intent, 1 if changed else 0, 0 if changed else 1))
            db.execute("COMMIT")
        except BaseException:
            db.execute("ROLLBACK")
            raise
        return True

    # -- reads ------------------------------------------------------------
    def best(self, signature: str, *, min_confidence: float | None = None) -> Skill | None:
        """Highest-confidence intent for a screen (single indexed query)."""
        if self.path is None:
            candidates = [Skill(signature, intent, h, m) for (sig, intent), (h, m) in self._rows.items()
                          if sig == signature]
        else:
            with self._connect() as db:
                candidates = [Skill(signature, intent, h, m) for intent, h, m in db.execute(
                    "SELECT intent, hits, misses FROM skills WHERE signature = ?", (signature,))]
        floor = self.min_confidence if min_confidence is None else min_confidence
        ranked = [s for s in candidates if s.confidence >= floor]
        if not ranked:
            return None
        return max(ranked, key=lambda s: (s.confidence, s.hits))

    def recall(self, signature: str) -> str | None:
        if self.path is not None:
            conn = self._connect()
            thread = threading.get_ident()
            version = conn.execute("PRAGMA data_version").fetchone()[0]
            if version != self._db_versions[thread]:
                # Another connection changed the DB: cached misses and hits may
                # now be stale, even when this process did not write anything.
                self._hot.clear()
                self._db_versions[thread] = version
        if signature in self._hot:  # reads are atomic enough for a dict cache
            return self._hot[signature]
        best = self.best(signature)
        intent = best.intent if best is not None else None
        if len(self._hot) >= self._hot_limit:
            self._hot.pop(next(iter(self._hot)))
        self._hot[signature] = intent
        return intent

    # -- file transfer ---------------------------------------------------
    def load_json(self, source: Path | str) -> int:
        """Conservatively merge a snapshot, without replaying or evicting skills.

        Counters are cumulative, so importing the same snapshot again must not
        multiply observations. For each counter retain the larger value. This
        deliberately does not sum independent replicas: without event IDs we
        cannot distinguish genuinely new observations from overlapping backups.
        Existing skills are never evicted to make room for imported ones.
        """
        try:
            path = Path(source)
            if path.stat().st_size > 4_000_000:
                return 0
            payload = json.loads(path.read_text(encoding="utf-8"))
        except (OSError, ValueError, UnicodeError):
            return 0
        if (not isinstance(payload, dict) or payload.get("version") != 1
                or not isinstance(payload.get("skills"), list)
                or len(payload["skills"]) > MAX_ENTRIES):
            return 0
        valid = []
        for row in payload["skills"]:
            if not isinstance(row, dict):
                continue
            signature, intent = row.get("signature"), row.get("intent")
            hits, misses = row.get("hits"), row.get("misses")
            if (not isinstance(signature, str) or not signature_pattern.fullmatch(signature)
                    or not isinstance(intent, str) or intent != intent.strip().upper()
                    or not intent or len(intent) > 32 or not intent.isalnum()
                    or type(hits) is not int or type(misses) is not int
                    or not 0 <= hits <= 1_000_000 or not 0 <= misses <= 1_000_000
                    or hits + misses == 0):
                continue
            valid.append((signature, intent, hits, misses))
        if self.path is None:
            merged = 0
            for signature, intent, hits, misses in valid:
                key = (signature, intent)
                if key not in self._rows and len(self._rows) >= self.max_entries:
                    continue
                current = self._rows.get(key, [0, 0])
                self._rows[key] = [max(current[0], hits), max(current[1], misses)]
                self._hot.pop(signature, None)
                merged += 1
            return merged
        db = self._connect()
        merged = 0
        db.execute("BEGIN IMMEDIATE")
        try:
            count = db.execute("SELECT COUNT(*) FROM skills").fetchone()[0]
            for signature, intent, hits, misses in valid:
                present = db.execute("SELECT 1 FROM skills WHERE signature=? AND intent=?",
                                     (signature, intent)).fetchone() is not None
                if not present and count >= self.max_entries:
                    continue
                db.execute(
                    "INSERT INTO skills (signature,intent,hits,misses,last_seen) VALUES (?,?,?,?,strftime('%s','now')) "
                    "ON CONFLICT(signature,intent) DO UPDATE SET "
                    "hits=max(skills.hits,excluded.hits), misses=max(skills.misses,excluded.misses), "
                    "last_seen=strftime('%s','now')", (signature, intent, hits, misses))
                if not present:
                    count += 1
                merged += 1
            db.execute("COMMIT")
        except BaseException:
            db.execute("ROLLBACK")
            raise
        self._hot.clear()
        return merged

    def forget(self, signature: str | None = None) -> int:
        """Delete one screen's entry (or everything); returns rows removed."""
        if signature is not None and not signature_pattern.fullmatch(signature or ""):
            raise ValueError("invalid screen signature")
        self._hot.clear()
        if self.path is None:
            victims = [k for k in self._rows if signature is None or k[0] == signature]
            for key in victims:
                del self._rows[key]
            return len(victims)
        with self._connect() as db:
            if signature is None:
                removed = db.execute("DELETE FROM skills").rowcount
            else:
                removed = db.execute("DELETE FROM skills WHERE signature = ?", (signature,)).rowcount
        return max(0, removed)

    def dump(self) -> list[dict]:
        if self.path is None:
            return [{"signature": s, "intent": i, "hits": h, "misses": m}
                    for (s, i), (h, m) in sorted(self._rows.items())]
        with self._connect() as db:
            return [{"signature": s, "intent": i, "hits": h, "misses": m}
                    for s, i, h, m in db.execute(
                        "SELECT signature, intent, hits, misses FROM skills"
                        " ORDER BY hits DESC, signature ASC LIMIT ?", (self.max_entries,))]

    def export(self, destination: Path) -> Path:
        """Atomically write a JSON snapshot (operator-readable backup)."""
        destination = Path(destination)
        destination.parent.mkdir(parents=True, exist_ok=True)
        payload = json.dumps({"version": 1, "skills": self.dump()}, ensure_ascii=False, indent=1)
        fd, tmp = tempfile.mkstemp(dir=str(destination.parent), prefix=".skills-")
        try:
            with os.fdopen(fd, "w", encoding="utf-8") as file:
                file.write(payload)
            os.replace(tmp, destination)
        except BaseException:
            Path(tmp).unlink(missing_ok=True)
            raise
        return destination
