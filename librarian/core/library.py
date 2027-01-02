"""Библиотека страниц: вся память в интернете, локально — только каталог.

Локальный диск:
    catalog.json   — список страниц, их заголовки, теги и АДРЕС (location) в облаке
    config.json    — настройки
    audit.jsonl    — журнал действий (кольцевой, до 500 строк)

На диске НЕТ ни одного тела страницы. При чтении страница подгружается по
адресу из облака, живёт только в ОЗУ (LRU с лимитом cache_max_bytes и TTL)
и вытесняется. Даже при перезапуске память не оседает на диске.
"""

from __future__ import annotations

import hashlib
import json
import os
import threading
import time
import urllib.error
import urllib.parse
import urllib.request
from collections import OrderedDict
from dataclasses import asdict, dataclass, field
from pathlib import Path
from typing import Any, Protocol

from . import SCHEMA

KINDS = ("fact", "dialogue", "skill", "note", "document")


def sha256_text(text: str) -> str:
    return hashlib.sha256(text.encode("utf-8")).hexdigest()


def now_iso() -> str:
    return time.strftime("%Y-%m-%dT%H:%M:%SZ", time.gmtime())


def make_id(title: str, salt: str = "") -> str:
    digest = hashlib.sha1(f"{title}|{salt}|{time.time_ns()}".encode("utf-8")).hexdigest()[:12]
    return "p_" + digest


@dataclass
class PageMeta:
    id: str
    title: str
    kind: str = "note"
    tags: list[str] = field(default_factory=list)
    summary: str = ""
    location: str = ""  # «где искать»: pages/<id>.json или URL в облаке
    size: int = 0
    sha256: str = ""
    revision: int = 1
    created_at: str = field(default_factory=now_iso)
    updated_at: str = field(default_factory=now_iso)
    pinned: bool = False

    @classmethod
    def from_dict(cls, data: dict) -> "PageMeta":
        known = set(cls.__dataclass_fields__.keys())
        return cls(**{k: v for k, v in data.items() if k in known})


class LibraryBackend(Protocol):
    name: str

    def get_catalog(self) -> dict: ...
    def get_page(self, page_id: str, location: str) -> dict: ...
    def put_page(self, page_id: str, body: dict) -> dict: ...
    def delete_page(self, page_id: str) -> None: ...


class HttpLibraryBackend:
    """Любой REST-бэкенд с API из backend/server.py (Supabase Edge, VPS, Cloudflare)."""

    name = "http"

    def __init__(self, base_url: str, token: str = "", timeout: float = 8.0) -> None:
        self.base_url = base_url.rstrip("/")
        self.token = token
        self.timeout = timeout

    def _request(self, method: str, path: str, payload: dict | None = None) -> dict:
        url = self.base_url + path
        data = json.dumps(payload, ensure_ascii=False).encode("utf-8") if payload is not None else None
        req = urllib.request.Request(url, data=data, method=method)
        req.add_header("Accept", "application/json")
        if data is not None:
            req.add_header("Content-Type", "application/json; charset=utf-8")
        if self.token:
            req.add_header("Authorization", "Bearer " + self.token)
        try:
            with urllib.request.urlopen(req, timeout=self.timeout) as resp:
                return json.loads(resp.read().decode("utf-8"))
        except urllib.error.HTTPError as exc:
            raise RuntimeError(f"библиотека ответила {exc.code}: {exc.reason}") from exc
        except Exception as exc:
            raise RuntimeError(f"нет связи с облачной библиотекой: {exc}") from exc

    def get_catalog(self) -> dict:
        return self._request("GET", "/catalog")

    def get_page(self, page_id: str, location: str) -> dict:
        return self._request("GET", "/pages/" + urllib.parse.quote(page_id))

    def put_page(self, page_id: str, body: dict) -> dict:
        return self._request("PUT", "/pages/" + urllib.parse.quote(page_id), body)

    def delete_page(self, page_id: str) -> None:
        self._request("DELETE", "/pages/" + urllib.parse.quote(page_id))


class DemoLibraryBackend:
    """Имитатор облака для демо/тестов: данные «уезжают» из локального каталога.

    В реальной установке не используется — вместо неё HttpLibraryBackend.
    """

    name = "demo-cloud"

    def __init__(self, store_path: Path | None = None) -> None:
        self.store_path = store_path
        self.catalog: dict = {"schema": SCHEMA, "updated_at": now_iso(), "pages": []}
        self.pages: dict[str, dict] = {}
        if store_path and store_path.is_file():
            try:
                blob = json.loads(store_path.read_text(encoding="utf-8"))
                self.catalog = blob.get("catalog", self.catalog)
                self.pages = blob.get("pages", {})
            except (OSError, ValueError):
                pass

    def _flush(self) -> None:
        if self.store_path:
            self.store_path.parent.mkdir(parents=True, exist_ok=True)
            self.store_path.write_text(
                json.dumps({"catalog": self.catalog, "pages": self.pages}, ensure_ascii=False, indent=2),
                encoding="utf-8",
            )

    def get_catalog(self) -> dict:
        return json.loads(json.dumps(self.catalog))

    def get_page(self, page_id: str, location: str) -> dict:
        if page_id not in self.pages:
            raise KeyError("страница не найдена в облаке: " + page_id)
        return json.loads(json.dumps(self.pages[page_id]))

    def put_page(self, page_id: str, body: dict) -> dict:
        self.pages[page_id] = json.loads(json.dumps(body))
        # Настоящее облако строит каталог из строк БД — здесь делаем то же самое,
        # иначе после перезапуска синхронизация «теряла» бы выученные страницы.
        content = str(body.get("content", ""))
        meta_in = body.get("metadata") or {}
        existing = next((p for p in self.catalog["pages"] if p.get("id") == page_id), None)
        entry = {
            "id": page_id,
            "title": str(meta_in.get("title") or "Без названия"),
            "kind": str(meta_in.get("kind") or "note"),
            "tags": [str(t) for t in (meta_in.get("tags") or [])],
            "summary": str(meta_in.get("summary") or ""),
            "location": "pages/" + page_id + ".json",
            "size": len(content.encode("utf-8")),
            "sha256": sha256_text(content),
            "revision": (int(existing.get("revision", 1)) + 1) if existing else 1,
            "created_at": existing.get("created_at", now_iso()) if existing else now_iso(),
            "updated_at": now_iso(),
            "pinned": bool(meta_in.get("pinned") or (existing or {}).get("pinned")),
        }
        self.catalog["pages"] = [p for p in self.catalog["pages"] if p.get("id") != page_id]
        self.catalog["pages"].append(entry)
        self.catalog["updated_at"] = entry["updated_at"]
        self._flush()
        return {"ok": True, "page": entry}

    def delete_page(self, page_id: str) -> None:
        self.pages.pop(page_id, None)
        self.catalog["pages"] = [p for p in self.catalog["pages"] if p["id"] != page_id]
        self.catalog["updated_at"] = now_iso()
        self._flush()


class RemoteLibrary:
    """Фасад: каталог на диске + тела страниц в облаке + LRU-кэш только в ОЗУ."""

    def __init__(
        self,
        data_dir: Path,
        backend: LibraryBackend,
        cache_max_bytes: int = 2 * 1024 * 1024,
        cache_ttl_s: float = 300.0,
    ) -> None:
        self.data_dir = data_dir
        self.data_dir.mkdir(parents=True, exist_ok=True)
        self.catalog_path = data_dir / "catalog.json"
        self.backend = backend
        self.cache_max_bytes = max(0, int(cache_max_bytes))
        self.cache_ttl_s = float(cache_ttl_s)
        self._lock = threading.RLock()
        self._cache: OrderedDict[str, tuple[str, float, int]] = OrderedDict()
        self._cache_bytes = 0
        self.catalog: dict = self._load_catalog()
        self.last_error: str = ""

    def _load_catalog(self) -> dict:
        if self.catalog_path.is_file():
            try:
                blob = json.loads(self.catalog_path.read_text(encoding="utf-8"))
                if isinstance(blob, dict) and isinstance(blob.get("pages"), list):
                    return blob
            except (OSError, ValueError):
                pass
        return {"schema": SCHEMA, "updated_at": "", "pages": []}

    def _save_catalog(self) -> None:
        tmp = self.catalog_path.with_suffix(".json.tmp")
        tmp.write_text(json.dumps(self.catalog, ensure_ascii=False, indent=2), encoding="utf-8")
        tmp.replace(self.catalog_path)

    def sync_catalog(self) -> dict:
        """Скачивает ТОЛЬКО индекс страниц (без содержимого)."""
        try:
            remote = self.backend.get_catalog()
            if isinstance(remote, dict) and isinstance(remote.get("pages"), list):
                with self._lock:
                    self.catalog = {
                        "schema": SCHEMA,
                        "updated_at": remote.get("updated_at", now_iso()),
                        "pages": remote["pages"],
                    }
                    self._save_catalog()
                self.last_error = ""
        except Exception as exc:
            self.last_error = str(exc)
        return self.catalog

    @property
    def pages(self) -> list[PageMeta]:
        with self._lock:
            return [PageMeta.from_dict(p) for p in self.catalog.get("pages", [])]

    def search(self, query: str = "", kind: str = "", limit: int = 20) -> list[PageMeta]:
        """Локальный поиск по каталогу: быстро, дёшево, без загрузки страниц."""
        q = (query or "").strip().lower()
        tokens = [t for t in q.replace(",", " ").split() if t]
        results = []
        for page in self.pages:
            if kind and page.kind != kind:
                continue
            haystack = " ".join([page.title, page.summary, " ".join(page.tags), page.id]).lower()
            score = sum(1 for token in tokens if token in haystack)
            if not tokens or score > 0:
                results.append((score + (2 if page.pinned else 0), page))
        results.sort(key=lambda pair: (-pair[0], -_ts(pair[1].updated_at)))
        return [page for _, page in results[:limit]]

    def page_exists(self, page_id: str) -> bool:
        return any(p.id == page_id for p in self.pages)

    def _cache_put(self, page_id: str, content: str) -> None:
        size = len(content.encode("utf-8"))
        now = time.time()
        with self._lock:
            self._cache.pop(page_id, None)
            while self._cache and (self._cache_bytes + size > self.cache_max_bytes or self.cache_max_bytes == 0):
                _, dropped = self._cache.popitem(last=False)
                self._cache_bytes -= dropped[2]
            if self.cache_max_bytes == 0 or size > self.cache_max_bytes:
                return
            self._cache[page_id] = (content, now, size)
            self._cache_bytes += size

    def _cache_get(self, page_id: str) -> str | None:
        with self._lock:
            item = self._cache.get(page_id)
            if not item:
                return None
            content, ts, size = item
            if time.time() - ts > self.cache_ttl_s:
                self._cache.pop(page_id, None)
                self._cache_bytes -= size
                return None
            self._cache.move_to_end(page_id)
            return content

    def read_page(self, page_id: str, verify_hash: bool = True) -> str:
        """Подгружает тело страницы из облака по адресу из каталога."""
        cached = self._cache_get(page_id)
        if cached is not None:
            return cached
        meta = next((p for p in self.pages if p.id == page_id), None)
        if meta is None:
            raise KeyError("страницы нет в каталоге: " + page_id)
        body = self.backend.get_page(meta.id, meta.location)
        content = str(body.get("content", ""))
        if verify_hash and meta.sha256 and sha256_text(content) != meta.sha256:
            raise ValueError("контрольная сумма страницы не совпала: " + page_id)
        self._cache_put(page_id, content)
        return content

    def write_page(
        self,
        title: str,
        content: str,
        kind: str = "note",
        tags: list[str] | None = None,
        summary: str = "",
        page_id: str | None = None,
        pinned: bool = False,
    ) -> PageMeta:
        """Отправляет страницу в облако; локально обновляется только каталог."""
        if kind not in KINDS:
            kind = "note"
        pid = page_id or make_id(title)
        existing = next((p for p in self.pages if p.id == pid), None)
        body = {
            "schema": SCHEMA,
            "id": pid,
            "content": content,
            "metadata": {"title": title, "kind": kind, "tags": list(tags or [])},
        }
        self.backend.put_page(pid, body)
        digest = sha256_text(content)
        meta = PageMeta(
            id=pid,
            title=title.strip() or "Без названия",
            kind=kind,
            tags=[str(t).strip().lower() for t in (tags or []) if str(t).strip()],
            # В индекс не копируем тело: только то, что пользователь прислал явно.
            summary=(summary or "").strip(),
            location="pages/" + pid + ".json",
            size=len(content.encode("utf-8")),
            sha256=digest,
            revision=(existing.revision + 1) if existing else 1,
            created_at=existing.created_at if existing else now_iso(),
            updated_at=now_iso(),
            pinned=pinned or (existing.pinned if existing else False),
        )
        with self._lock:
            self.catalog["pages"] = [p for p in self.catalog["pages"] if p.get("id") != pid]
            self.catalog["pages"].append(asdict(meta))
            self.catalog["updated_at"] = now_iso()
            self._save_catalog()
            self._cache.pop(pid, None)  # избегаем расхождения кэша с облаком
        return meta

    def learn(self, fact: str, tags: list[str] | None = None, title: str = "") -> PageMeta:
        """Запоминает факт. В локальный индекс уходит только короткая подпись.

        Тело факта целиком живёт в облаке, поэтому даже очень длинная запись
        не оседает на диске этого ПК.
        """
        text = fact.strip()
        if not text:
            raise ValueError("нечего запоминать")
        clean_title = (title or (text[:60] + ("…" if len(text) > 60 else ""))).strip()
        return self.write_page(clean_title, text, kind="fact", tags=tags or ["выучено"], summary="")

    def forget(self, page_id: str) -> bool:
        if not self.page_exists(page_id):
            return False
        self.backend.delete_page(page_id)
        with self._lock:
            self.catalog["pages"] = [p for p in self.catalog["pages"] if p.get("id") != page_id]
            self.catalog["updated_at"] = now_iso()
            self._save_catalog()
            self._cache.pop(page_id, None)
        return True

    def cache_stats(self) -> dict:
        with self._lock:
            return {
                "pages_in_catalog": len(self.catalog.get("pages", [])),
                "catalog_bytes": self.catalog_path.stat().st_size if self.catalog_path.is_file() else 0,
                "ram_cache_pages": len(self._cache),
                "ram_cache_bytes": self._cache_bytes,
                "ram_cache_limit_bytes": self.cache_max_bytes,
                "local_page_bodies": 0,
                "backend": self.backend.name,
                "last_error": self.last_error,
            }


def _ts(value: str) -> float:
    try:
        return time.mktime(time.strptime(value, "%Y-%m-%dT%H:%M:%SZ"))
    except (ValueError, TypeError):
        return 0.0
