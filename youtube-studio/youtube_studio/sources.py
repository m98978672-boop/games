"""Бесплатные источники данных без ключей и подписок: публичный Steam API.

Используется каталогами «Видеообзоры → Игры», «Новости → Игры», «Топы → Игры»:
  * полки Steam (featuredcategories) — какие игры сейчас в центре внимания;
  * карточка игры (appdetails, русская локализация) — описание, жанры, дата, скриншоты;
  * сводка отзывов Steam (appreviews) — процент положительных и оценка;
  * свежие отзывы игроков (appreviews, русский язык) — цитаты «за» и «против»;
  * новости игры (ISteamNews/GetNewsForApp) — для новостных роликов.

Всё кешируется в data/cache/steam, запросы идут с таймаутами и повторами.
"""
from __future__ import annotations

import hashlib
import html
import json
import os
import re
import time
import urllib.error
import urllib.parse
import urllib.request
from datetime import datetime, timezone
from html.parser import HTMLParser
from pathlib import Path
from typing import Any

from .util import ensure_dir, read_json

STEAM_HOST = "store.steampowered.com"
FEATURED_URL = f"https://{STEAM_HOST}/api/featuredcategories/"
APPDETAILS_URL = f"https://{STEAM_HOST}/api/appdetails/"
APPREVIEWS_URL = f"https://{STEAM_HOST}/appreviews/"
STEAM_NEWS_URL = "https://api.steampowered.com/ISteamNews/GetNewsForApp/v2/"
USER_AGENT = "youtube-studio/1.0 (+https://github.com/m98978672-boop/games)"
MAX_SCREENSHOT_BYTES = 8 * 1024 * 1024


class SteamUnavailable(RuntimeError):
    """Steam не ответил / вернул не то — вызывающий код откатится на ИИ-тему."""


class _TextExtractor(HTMLParser):
    def __init__(self) -> None:
        super().__init__(convert_charrefs=True)
        self.parts: list[str] = []

    def handle_data(self, data: str) -> None:
        if data.strip():
            self.parts.append(data.strip())


def _plain_text(value: Any, limit: int = 1200) -> str:
    parser = _TextExtractor()
    try:
        parser.feed(html.unescape(str(value or "")))
    except Exception:
        return str(value or "")[:limit]
    return re.sub(r"\s+", " ", " ".join(parser.parts)).strip()[:limit]


def _cyrillic_ratio(text: str) -> float:
    letters = [c for c in text if c.isalpha()]
    if not letters:
        return 0.0
    return sum("Ѐ" <= c <= "ӿ" for c in letters) / len(letters)


def _http_json(url: str, *, timeout: float = 20.0, retries: int = 3) -> Any:
    """GET JSON с повторами на 429/5xx. Бросает SteamUnavailable."""
    parsed = urllib.parse.urlsplit(url)
    if parsed.scheme != "https":
        raise SteamUnavailable("нужен https")
    request = urllib.request.Request(url, headers={"Accept": "application/json", "User-Agent": USER_AGENT})
    last_error = ""
    for attempt in range(retries):
        try:
            with urllib.request.urlopen(request, timeout=timeout) as resp:
                if resp.status != 200:
                    raise SteamUnavailable(f"HTTP {resp.status}")
                return json.loads(resp.read().decode("utf-8", errors="replace"))
        except urllib.error.HTTPError as exc:
            last_error = f"HTTP {exc.code}"
            if exc.code in (429, 500, 502, 503, 504) and attempt < retries - 1:
                time.sleep((1.5, 4.0, 8.0)[attempt])
                continue
            raise SteamUnavailable(last_error) from exc
        except (urllib.error.URLError, TimeoutError, OSError) as exc:
            last_error = type(exc).__name__
            if attempt < retries - 1:
                time.sleep((1.0, 3.0, 6.0)[attempt])
                continue
            raise SteamUnavailable(last_error) from exc
        except (UnicodeDecodeError, json.JSONDecodeError) as exc:
            raise SteamUnavailable("не JSON") from exc
    raise SteamUnavailable(last_error or "нет ответа")


RATING_RU = {
    "overwhelmingly positive": "крайне положительные",
    "very positive": "очень положительные",
    "mostly positive": "в основном положительные",
    "mixed": "смешанные",
    "mostly negative": "в основном отрицательные",
    "very negative": "очень отрицательные",
    "overwhelmingly negative": "крайне отрицательные",
}

PLATFORM_RU = {"windows": "Windows", "mac": "macOS", "linux": "Linux"}


# Публичные appid игр 2015 года (проверяются через appdetails; что не подошло — пропускается)
GAMES_2015: list[tuple[str, str]] = [
    ("292030", "Ведьмак 3: Дикая Охота"),
    ("377160", "Fallout 4"),
    ("379720", "Metal Gear Solid V: The Phantom Pain"),
    ("208650", "Batman: Arkham Knight"),
    ("239140", "Dying Light"),
    ("252950", "Rocket League"),
    ("391540", "Undertale"),
    ("319630", "Life is Strange"),
    ("255710", "Cities: Skylines"),
    ("225540", "Just Cause 3"),
    ("359550", "Tom Clancy's Rainbow Six Siege"),
    ("261030", "Ori and the Blind Forest"),
    ("368370", "Her Story"),
    ("291650", "Pillars of Eternity"),
    ("368500", "Assassin's Creed Syndicate"),
    ("234140", "Mad Max"),
    ("234630", "Project CARS"),
    ("276720", "Anno 2205"),
    ("235540", "Warhammer: End Times - Vermintide"),
    ("266490", "Hand of Fate"),
    ("247080", "Crypt of the NecroDancer"),
    ("282140", "SOMA"),
    ("304240", "Sunless Sea"),
    ("346110", "ARK: Survival Evolved"),
    ("271590", "Grand Theft Auto V"),
    ("1237980", "STAR WARS Battlefront (2015)"),
    ("1222690", "Need for Speed (2015)"),
]


class SteamClient:
    def __init__(self, cache_dir: str | os.PathLike, ttl_hours: float = 12.0):
        self.cache_dir = ensure_dir(Path(cache_dir) / "steam")
        self.ttl = ttl_hours * 3600

    # ------------------------------------------------------------ кеш
    def _cache_path(self, key: str) -> Path:
        safe = re.sub(r"[^\w.-]+", "_", key)[:120]
        return self.cache_dir / f"{safe}.json"

    def _cached(self, key: str) -> Any:
        path = self._cache_path(key)
        data = read_json(path, None)
        if isinstance(data, dict) and "fetched_at" in data and "payload" in data:
            try:
                age = time.time() - float(data["fetched_at"])
                if 0 <= age < self.ttl:
                    return data["payload"]
            except (TypeError, ValueError):
                pass
        return None

    def _store(self, key: str, payload: Any) -> None:
        try:
            path = self._cache_path(key)
            path.write_text(json.dumps({"fetched_at": time.time(), "payload": payload}, ensure_ascii=False), encoding="utf-8")
        except OSError:
            pass

    # ------------------------------------------------------------ полки Steam
    def featured_games(self, limit: int = 10, recent_ids: tuple[str, ...] | list[str] = ()) -> list[dict[str, Any]]:
        """Свежие игры из публичных полок Steam (top_sellers, new_releases, coming_soon)."""
        payload = self._cached("featured")
        if payload is None:
            params = urllib.parse.urlencode({"cc": "nl", "l": "russian"})
            payload = _http_json(f"{FEATURED_URL}?{params}")
            self._store("featured", payload)
        listings: list[dict[str, Any]] = []
        if isinstance(payload, dict):
            for shelf in ("top_sellers", "new_releases", "coming_soon", "specials"):
                section = payload.get(shelf)
                items = section.get("items") if isinstance(section, dict) else None
                for item in items or []:
                    if isinstance(item, dict) and str(item.get("id", "")).isdigit() and item.get("name"):
                        listings.append(item)
        seen: dict[str, dict[str, Any]] = {}
        for item in listings:
            seen.setdefault(str(item["id"]), item)
        recent = {str(x) for x in recent_ids}
        fresh = [v for v in seen.values() if str(v["id"]) not in recent]
        return fresh[: max(1, int(limit))]

    # ------------------------------------------------------------ карточка игры
    def game_details(self, app_id: str | int) -> dict[str, Any]:
        """Полная карточка игры: описание, жанры, отзывы Steam, скриншоты."""
        app_id = str(app_id)
        key = f"app_{app_id}"
        cached = self._cached(key)
        if cached:
            return cached
        params = urllib.parse.urlencode({"appids": app_id, "cc": "nl", "l": "russian"})
        response = _http_json(f"{APPDETAILS_URL}?{params}")
        item = response.get(app_id) if isinstance(response, dict) else None
        if not isinstance(item, dict) or not item.get("success") or not isinstance(item.get("data"), dict):
            raise SteamUnavailable(f"нет карточки для {app_id}")
        data = item["data"]
        if data.get("type") != "game":
            raise SteamUnavailable("не игра")
        title = _plain_text(data.get("name") or "", 140)
        summary = _plain_text(data.get("short_description"), 900)
        if not title or len(summary) < 40:
            raise SteamUnavailable("пустое описание")
        genres = [_plain_text(g.get("description"), 50) for g in (data.get("genres") or []) if isinstance(g, dict) and g.get("description")][:6]
        platforms_raw = data.get("platforms") if isinstance(data.get("platforms"), dict) else {}
        platforms = [PLATFORM_RU[name] for name in ("windows", "mac", "linux") if platforms_raw.get(name)]
        developers = [_plain_text(name, 80) for name in (data.get("developers") or []) if name][:3]
        release_data = data.get("release_date") if isinstance(data.get("release_date"), dict) else {}
        release = _plain_text(release_data.get("date"), 80)
        screenshots = [
            str(s.get("path_full"))
            for s in (data.get("screenshots") or [])[:8]
            if isinstance(s, dict) and str(s.get("path_full", "")).startswith("https://")
        ]
        # сводка отзывов Steam
        review_pct: int | None = None
        review_total = 0
        score_desc = ""
        try:
            rv = self.game_reviews_summary(app_id)
            review_pct = rv.get("pct")
            review_total = int(rv.get("total") or 0)
            score_desc = str(rv.get("score") or "")
        except SteamUnavailable:
            pass
        details = {
            "app_id": app_id,
            "title": title,
            "summary": summary,
            "genres": genres,
            "platforms": platforms,
            "developers": developers,
            "release_date": release,
            "screenshots": screenshots,
            "review_pct": review_pct,
            "review_total": review_total,
            "score_desc": score_desc,
            "store_url": f"https://{STEAM_HOST}/app/{app_id}/",
            "price_note": self._price_note(data),
        }
        self._store(key, details)
        return details

    @staticmethod
    def _price_note(data: dict[str, Any]) -> str:
        if data.get("is_free") is True:
            return "бесплатная (free-to-play)"
        price = data.get("price_overview") if isinstance(data.get("price_overview"), dict) else None
        if price and isinstance(price.get("final_formatted"), str):
            return _plain_text(price["final_formatted"], 40)
        return ""

    def game_reviews_summary(self, app_id: str | int) -> dict[str, Any]:
        key = f"reviews_summary_{app_id}"
        cached = self._cached(key)
        if cached:
            return cached
        url = f"{APPREVIEWS_URL}{app_id}?json=1&filter=all&language=all&num_per_page=0"
        data = _http_json(url)
        qs = data.get("query_summary") if isinstance(data, dict) else None
        if not isinstance(qs, dict):
            raise SteamUnavailable("нет сводки отзывов")
        total = int(qs.get("total_reviews") or 0)
        positive = int(qs.get("total_positive") or 0)
        negative = int(qs.get("total_negative") or 0)
        pct = round(100 * positive / (positive + negative)) if (positive + negative) > 0 else None
        raw_score = str(qs.get("review_score_desc") or "").lower()
        out = {"total": total, "positive": positive, "negative": negative, "pct": pct, "score": RATING_RU.get(raw_score, raw_score)}
        self._store(key, out)
        return out

    def game_reviews(self, app_id: str | int, num: int = 8) -> list[dict[str, Any]]:
        """Свежие русские отзывы игроков: текст, оценка (за/против), дата."""
        key = f"reviews_{app_id}"
        cached = self._cached(key)
        if cached is not None:
            return cached[:num]
        params = urllib.parse.urlencode(
            {"json": 1, "filter": "all", "language": "russian", "num_per_page": min(20, max(5, num)), "purchase_type": "all"}
        )
        data = _http_json(f"{APPREVIEWS_URL}{app_id}?{params}")
        reviews: list[dict[str, Any]] = []
        for item in (data.get("reviews") or [])[:num]:
            if not isinstance(item, dict):
                continue
            text = _plain_text(item.get("review"), 500)
            if len(text) < 30:
                continue
            author = ((item.get("author") or {}).get("steamid") or "игрок") if isinstance(item.get("author"), dict) else "игрок"
            reviews.append(
                {
                    "text": text,
                    "voted_up": bool(item.get("voted_up")),
                    "votes_up": int(((item.get("votes_up") or 0))),
                    "author": str(author),
                    "date": str(item.get("timestamp_created") or ""),
                }
            )
        self._store(key, reviews)
        return reviews

    def game_news(self, app_id: str | int, count: int = 5) -> list[dict[str, Any]]:
        """Последние новости игры из Steam (ISteamNews)."""
        key = f"news_{app_id}"
        cached = self._cached(key)
        if cached is not None:
            return cached[:count]
        params = urllib.parse.urlencode({"appid": str(app_id), "count": max(1, count), "maxlength": 500, "format": "json"})
        data = _http_json(f"{STEAM_NEWS_URL}?{params}")
        items = ((data.get("appnews") or {}).get("newsitems") or []) if isinstance(data, dict) else []
        out: list[dict[str, Any]] = []
        for item in items[:count]:
            if not isinstance(item, dict):
                continue
            out.append(
                {
                    "title": _plain_text(item.get("title"), 140),
                    "url": str(item.get("url") or ""),
                    "date": int(item.get("date") or 0),
                    "contents": _plain_text(item.get("contents"), 700),
                }
            )
        self._store(key, out)
        return out

    # ------------------------------------------------------------ скриншоты
    def download_screenshots(self, urls: list[str], out_dir: str | os.PathLike, limit: int = 6) -> list[Path]:
        """Скачивает публичные скриншоты Steam (только *.steamstatic.com)."""
        destination = ensure_dir(out_dir)
        paths: list[Path] = []
        for index, url in enumerate(urls[:limit]):
            parsed = urllib.parse.urlsplit(str(url))
            host = (parsed.hostname or "").lower().rstrip(".")
            if parsed.scheme != "https" or not (host == "steamstatic.com" or host.endswith(".steamstatic.com")):
                continue
            suffix = ".jpg"
            path = destination / f"shot_{index:02d}{suffix}"
            if path.is_file() and path.stat().st_size > 2000:
                paths.append(path)
                continue
            digest = hashlib.sha1(url.encode()).hexdigest()[:8]
            path = destination / f"shot_{index:02d}_{digest}.jpg"
            if path.is_file() and path.stat().st_size > 2000:
                paths.append(path)
                continue
            request = urllib.request.Request(url, headers={"User-Agent": USER_AGENT})
            try:
                with urllib.request.urlopen(request, timeout=20) as resp:
                    ctype = (resp.headers.get("Content-Type") or "").split(";")[0].lower()
                    blob = resp.read(MAX_SCREENSHOT_BYTES + 1)
            except (urllib.error.URLError, TimeoutError, OSError):
                continue
            if ctype not in ("image/jpeg", "image/png", "image/webp") or len(blob) > MAX_SCREENSHOT_BYTES or len(blob) < 1000:
                continue
            ext = {"image/jpeg": ".jpg", "image/png": ".png", "image/webp": ".webp"}[ctype]
            path = path.with_suffix(ext)
            path.write_bytes(blob)
            paths.append(path)
        return paths

    # ------------------------------------------------------------ подбор темы
    def pick_game(
        self,
        used_app_ids: list[str],
        recent_ids: list[str] | None = None,
        year: int | None = None,
    ) -> dict[str, Any]:
        """Выбирает игру с русским описанием, которой ещё не было на канале.

        year=2015 — каталог «Игры 2015»: берёт игры 2015 года из публичного списка
        и проверяет по Steam, что релиз действительно в 2015 году.
        """
        used = set(map(str, used_app_ids)) | set(map(str, recent_ids or []))
        if year:
            candidates: list[dict[str, Any]] = [
                {"id": app_id, "name": title} for app_id, title in GAMES_2015 if int(year) == 2015
            ]
        else:
            candidates = self.featured_games(limit=14, recent_ids=sorted(used))
        errors: list[str] = []
        for listing in candidates:
            app_id = str(listing.get("id"))
            if app_id in used:
                continue
            try:
                details = self.game_details(app_id)
            except SteamUnavailable as exc:
                errors.append(f"{app_id}: {exc}")
                continue
            if _cyrillic_ratio(details["summary"]) < 0.35:
                continue
            if year and str(year) not in str(details.get("release_date") or ""):
                continue  # релиз не в нужном году — пропускаем
            details["release_year"] = int(year) if year else None
            try:
                details["reviews_sample"] = self.game_reviews(app_id, num=6)
            except SteamUnavailable:
                details["reviews_sample"] = []
            return details
        raise SteamUnavailable("не нашлось подходящей игры: " + "; ".join(errors[-3:]))


def parse_iso_utc(ts: Any) -> str:
    try:
        return datetime.fromtimestamp(int(ts), tz=timezone.utc).strftime("%Y-%m-%d")
    except (TypeError, ValueError, OSError):
        return ""