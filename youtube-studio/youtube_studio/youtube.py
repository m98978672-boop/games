"""YouTube: бесплатный OAuth (Google Cloud Console), загрузка, обложки, планирование.

Никаких платных API. Нужен только бесплатный OAuth-клиент Google (Web application)
и один раз пройти согласие в браузере. Токен хранится локально в data/yt_token.json.
Если рядом уже есть токен youtube-bot (youtube-bot/data/token.json) — студия подхватит его.
"""
from __future__ import annotations

import json
import os
import threading
import time
import urllib.error
import urllib.parse
import urllib.request
import zlib
from datetime import datetime, timedelta, timezone
from pathlib import Path
from typing import Any, Callable

from .config import Config
from .logbus import LogBus
from .state import Runtime
from .util import atomic_write_text, ensure_dir, now_iso, read_json

# Минимальные разрешения для загрузки роликов (совместимо с токеном youtube-bot)
MIN_SCOPES = ["https://www.googleapis.com/auth/youtube.upload"]
# force-ssl: чтение и ответы на комментарии под своими видео
COMMENT_SCOPES = ["https://www.googleapis.com/auth/youtube.force-ssl"]
# Что запрашиваем при подключении YouTube из панели: загрузка + комментарии
SCOPES = MIN_SCOPES + COMMENT_SCOPES

_OAUTH_FLOWS: dict[str, tuple[Any, float]] = {}
_OAUTH_LOCK = threading.Lock()

# Вход «по коду» (OAuth 2.0 for limited-input devices): телефон открывает
# google.com/device и вводит код — компьютер при этом НИЧЕГО не принимает из сети,
# поэтому работает и с мобильного интернета, и без общей Wi-Fi, и без брандмауэра.
DEVICE_CODE_URL = "https://oauth2.googleapis.com/device/code"
DEVICE_TOKEN_URL = "https://oauth2.googleapis.com/token"
DEVICE_GRANT = "urn:ietf:params:oauth:grant-type:device_code"
_DEVICE_FLOWS: dict[str, dict[str, Any]] = {}


def _form_post(url: str, fields: dict[str, str], timeout: float = 20.0) -> tuple[int, dict[str, Any]]:
    body = urllib.parse.urlencode(fields).encode("utf-8")
    req = urllib.request.Request(url, data=body, method="POST",
                                 headers={"Content-Type": "application/x-www-form-urlencoded",
                                          "Accept": "application/json"})
    try:
        with urllib.request.urlopen(req, timeout=timeout) as resp:
            raw = resp.read().decode("utf-8", "replace")
            return int(resp.status), (json.loads(raw) if raw else {})
    except urllib.error.HTTPError as exc:
        raw = ""
        try:
            raw = exc.read().decode("utf-8", "replace")
        except Exception:  # noqa: BLE001
            pass
        try:
            return int(exc.code), (json.loads(raw) if raw else {})
        except Exception:  # noqa: BLE001
            return int(exc.code), {"error": (raw or str(exc.reason))[:200]}


class YouTubeError(RuntimeError):
    pass


def fallback_comment_id(thread_id: str, author: str, text: str) -> str:
    """Стабильный id комментария, если YouTube не отдал свой (в API id есть всегда).

    Раньше здесь был hash(text): он рандомизируется от запуска к запуску (PYTHONHASHSEED),
    из-за чего после перезапуска тот же комментарий попадал в базу как новый и получал
    второй ответ. crc32 даёт одинаковый id во всех запусках.
    """
    digest = zlib.crc32(text.encode("utf-8")) % 100000
    return f"{thread_id}:{author[:20]}:{digest}"


class YouTubeClient:
    def __init__(self, cfg: Config, runtime: Runtime | None = None, bus: LogBus | None = None):
        self.cfg = cfg
        self.runtime = runtime
        self.bus = bus
        self._last_error = ""
        self._service_cache: Any = None
        self._service_token_mtime = 0.0

    # ------------------------------------------------------------ статус
    def status(self) -> dict[str, Any]:
        try:
            import googleapiclient  # noqa: F401
            import google_auth_oauthlib  # noqa: F401
        except Exception:
            return {"connected": False, "ready": False, "channel": "", "detail": "не установлены google-библиотеки (pip install -r requirements.txt)", "scopes": [], "comments_ready": False}
        token_path = self.cfg.yt_token_path
        if not token_path.is_file():
            self._try_borrow_token()
        if not token_path.is_file():
            secrets = self.cfg.yt_client_secrets_path
            detail = "не подключен"
            if not secrets.is_file():
                detail = "не подключен (нет client_secret.json — создайте бесплатный OAuth-клиент в Google Cloud Console)"
            return {"connected": False, "ready": False, "channel": "", "detail": detail, "scopes": [], "comments_ready": False}
        creds = self._load_credentials()
        if creds is None:
            return {"connected": False, "ready": False, "channel": "", "detail": "токен недействителен — подключите YouTube заново", "scopes": [], "comments_ready": False}
        channel = ""
        try:
            info = self.channel_info()
            channel = info.get("channel") or ""
        except Exception:
            channel = ""
        scopes = list(creds.scopes or [])
        connected = set(MIN_SCOPES).issubset(set(scopes))
        comments_ready = set(COMMENT_SCOPES).issubset(set(scopes))
        detail = f"подключен{': ' + channel if channel else ''}"
        if connected and not comments_ready:
            detail += " (ответы на комментарии: подключите YouTube заново и выдайте разрешение на комментарии)"
        return {
            "connected": connected,
            "ready": connected,
            "channel": channel,
            "detail": detail,
            "scopes": scopes,
            "comments_ready": comments_ready,
            "token_file": str(token_path),
        }

    def _try_borrow_token(self) -> bool:
        """Берём существующий OAuth-токен из youtube-bot или из STUDIO_YT_TOKEN, если он есть."""
        candidates: list[Path] = []
        env = os.getenv("STUDIO_YT_TOKEN", "").strip()
        if env:
            candidates.append(Path(env).expanduser())
        project_root = Path(__file__).resolve().parent.parent.parent  # .../games
        candidates += [
            project_root / "youtube-bot" / "data" / "token.json",
            project_root / "youtube_bot" / "data" / "token.json",
            Path.cwd() / "youtube-bot" / "data" / "token.json",
        ]
        for cand in candidates:
            data = read_json(cand, None)
            if not isinstance(data, dict):
                continue
            scopes = set(data.get("scopes") or [])
            if not set(MIN_SCOPES).issubset(scopes):
                continue
            target = self.cfg.yt_token_path
            try:
                atomic_write_text(target, json.dumps(data, ensure_ascii=False, indent=2), mode=0o600)
                if self.bus:
                    self.bus.ok("youtube", f"подхвачен готовый OAuth-токен из {cand}")
                return True
            except OSError:
                continue
        return False

    # ------------------------------------------------------------ OAuth
    def connect_url(self, host: str = "localhost") -> tuple[str, str]:
        """Возвращает (url согласия, state). Redirect URI должен быть добавлен в Google Cloud Console.

        host="localhost" — подтверждение на этом компьютере; host=<LAN-IP> — чтобы
        открыть ссылку на телефоне и подтвердить вход там (редирект придёт на этот
        же IP: порт, телефон и компьютер должны быть в одной Wi-Fi).
        """
        from google_auth_oauthlib.flow import Flow

        secrets = self.cfg.yt_client_secrets_path
        if not secrets.is_file():
            raise YouTubeError(
                "Нет файла client_secret.json. Создайте бесплатный OAuth-клиент (Web application) в Google Cloud Console "
                "и положите JSON в youtube-studio/client_secret.json"
            )
        port = int(self.cfg.get("panel_port") or 8780)
        redirect_uri = f"http://{str(host or 'localhost')}:{port}/oauth2callback"
        flow = Flow.from_client_secrets_file(str(secrets), scopes=SCOPES, redirect_uri=redirect_uri)
        auth_url, state = flow.authorization_url(
            access_type="offline", prompt="consent", include_granted_scopes="true"
        )
        with _OAUTH_LOCK:
            _OAUTH_FLOWS[state] = (flow, time.time() + 900)
        return auth_url, state

    def client_info(self) -> tuple[str, str]:
        """(client_id, client_secret) из client_secret.json — для входа по коду."""
        secrets = self.cfg.yt_client_secrets_path
        if not secrets.is_file():
            raise YouTubeError("нет файла client_secret.json — скачай JSON из Google Cloud Console "
                               "и нажми «Взять JSON из «Загрузок»»")
        try:
            data = json.loads(secrets.read_text(encoding="utf-8"))
        except Exception as exc:  # noqa: BLE001
            raise YouTubeError(f"client_secret.json не читается: {exc}") from exc
        client = data.get("installed") or data.get("web") or {}
        client_id = str(client.get("client_id") or "")
        client_secret = str(client.get("client_secret") or "")
        if not client_id:
            raise YouTubeError("в client_secret.json нет client_id")
        return client_id, client_secret

    def device_start(self) -> dict[str, Any]:
        """Просит у Google код для входа с телефона (работает без сети между телефоном и ПК)."""
        client_id, client_secret = self.client_info()
        status, data = _form_post(DEVICE_CODE_URL, {"client_id": client_id, "scope": " ".join(SCOPES)})
        if status != 200 or not data.get("device_code"):
            err = str(data.get("error") or data.get("error_description") or f"HTTP {status}")
            if "invalid_client" in err or "unauthorized_client" in err:
                raise YouTubeError(
                    "этот ключ не подходит для входа по коду. Создай в Google Cloud Console ключ "
                    "типа «ТВ и устройства с ограниченным вводом» (TVs and Limited Input devices) — "
                    "тогда вход будет по коду с телефона, без Wi-Fi и без адресов."
                )
            raise YouTubeError(f"Google не дал код для входа: {err}")
        entry = {
            "client_id": client_id,
            "client_secret": client_secret,
            "expires": time.time() + int(data.get("expires_in") or 1800),
            "interval": max(3, int(data.get("interval") or 5)),
            "device_code": str(data["device_code"]),
        }
        with _OAUTH_LOCK:
            _DEVICE_FLOWS[entry["device_code"]] = entry
        return {
            "user_code": str(data.get("user_code") or ""),
            "verification_url": str(data.get("verification_url") or "https://www.google.com/device"),
            "expires_in": int(data.get("expires_in") or 1800),
            "interval": entry["interval"],
            "device_code": entry["device_code"],
        }

    def device_poll(self, device_code: str) -> dict[str, Any]:
        """Опрашивает Google: подтвердил ли пользователь вход на телефоне."""
        with _OAUTH_LOCK:
            entry = _DEVICE_FLOWS.get(str(device_code or ""))
        if not entry:
            return {"status": "expired"}
        if time.time() > entry["expires"]:
            with _OAUTH_LOCK:
                _DEVICE_FLOWS.pop(entry["device_code"], None)
            return {"status": "expired"}
        status, data = _form_post(DEVICE_TOKEN_URL, {
            "client_id": entry["client_id"],
            "client_secret": entry["client_secret"],
            "device_code": entry["device_code"],
            "grant_type": DEVICE_GRANT,
        })
        err = str(data.get("error") or "")
        if status == 200 and data.get("access_token"):
            payload = {
                "token": data.get("access_token"),
                "refresh_token": data.get("refresh_token") or "",
                "token_uri": DEVICE_TOKEN_URL,
                "client_id": entry["client_id"],
                "client_secret": entry["client_secret"],
                "scopes": list(SCOPES),
                "expiry": (datetime.now(timezone.utc)
                           + timedelta(seconds=int(data.get("expires_in") or 3600))).isoformat(),
            }
            atomic_write_text(self.cfg.yt_token_path, json.dumps(payload, ensure_ascii=False, indent=2), mode=0o600)
            self._service_cache = None
            with _OAUTH_LOCK:
                _DEVICE_FLOWS.pop(entry["device_code"], None)
            if self.bus:
                self.bus.ok("youtube", "YouTube подключен по коду с телефона, токен сохранён")
            return {"status": "ok", "channel": ""}
        if err in ("authorization_pending", "slow_down"):
            return {"status": "pending"}
        if err in ("access_denied", "expired_token", "invalid_grant", "invalid_client", "unauthorized_client"):
            with _OAUTH_LOCK:
                _DEVICE_FLOWS.pop(entry["device_code"], None)
            return {"status": "error", "error": err}
        return {"status": "error", "error": err or f"HTTP {status}"}

    def finish_flow(self, state: str, code: str) -> None:
        with _OAUTH_LOCK:
            entry = _OAUTH_FLOWS.pop(state, None)
        if not entry:
            raise YouTubeError("сессия авторизации устарела — начните подключение заново")
        flow, _ = entry
        flow.fetch_token(code=code)
        creds = flow.credentials
        target = self.cfg.yt_token_path
        atomic_write_text(target, creds.to_json(), mode=0o600)
        self._service_cache = None
        if self.bus:
            self.bus.ok("youtube", "YouTube подключен, токен сохранён")

    def disconnect(self) -> None:
        try:
            self.cfg.yt_token_path.unlink(missing_ok=True)
        except OSError:
            pass
        self._service_cache = None

    # ------------------------------------------------------------ токен/сервис
    def _load_credentials(self):
        try:
            from google.auth.transport.requests import Request as GoogleRequest
            from google.oauth2.credentials import Credentials
        except Exception:
            return None
        token_path = self.cfg.yt_token_path
        if not token_path.is_file():
            return None
        try:
            creds = Credentials.from_authorized_user_file(str(token_path), SCOPES)
        except Exception:
            return None
        if not creds.valid and creds.expired and creds.refresh_token:
            try:
                creds.refresh(GoogleRequest())
                atomic_write_text(token_path, creds.to_json(), mode=0o600)
            except Exception:
                return None
        return creds if creds.valid else None

    def _service(self):
        from googleapiclient.discovery import build

        token_path = self.cfg.yt_token_path
        mtime = token_path.stat().st_mtime if token_path.is_file() else 0.0
        if self._service_cache is not None and mtime == self._service_token_mtime:
            return self._service_cache
        creds = self._load_credentials()
        if creds is None:
            raise YouTubeError("YouTube не подключен: откройте панель и нажмите «Подключить YouTube»")
        self._service_cache = build("youtube", "v3", credentials=creds, cache_discovery=False)
        self._service_token_mtime = mtime
        return self._service_cache

    # ------------------------------------------------------------ канал
    def channel_info(self) -> dict[str, Any]:
        service = self._service()
        resp = service.channels().list(part="snippet", mine=True, maxResults=1).execute()
        items = resp.get("items") or []
        if not items:
            return {}
        snip = items[0].get("snippet") or {}
        thumb = ((snip.get("thumbnails") or {}).get("default") or {}).get("url", "")
        return {"channel": snip.get("title") or "", "thumb": thumb}

    def recent_uploads(self, limit: int = 10) -> list[dict[str, Any]]:
        service = self._service()
        search = service.search().list(part="snippet", forMine=True, type="video", maxResults=limit, order="date").execute()
        ids = [it["id"]["videoId"] for it in (search.get("items") or []) if it.get("id", {}).get("videoId")]
        if not ids:
            return []
        vids = service.videos().list(part="snippet,status", id=",".join(ids)).execute().get("items") or []
        out = []
        for v in vids:
            snip = v.get("snippet") or {}
            status = v.get("status") or {}
            out.append(
                {
                    "id": v.get("id"),
                    "title": snip.get("title") or "",
                    "url": f"https://youtu.be/{v.get('id')}",
                    "published_at": snip.get("publishedAt") or "",
                    "privacy": status.get("privacyStatus") or "",
                    "scheduled": status.get("publishAt") or "",
                }
            )
        return out

    # ------------------------------------------------------------ комментарии
    def channel_title(self) -> str:
        try:
            info = self.channel_info()
            return str(info.get("channel") or "")
        except Exception:  # noqa: BLE001
            return ""

    def comments_ready(self) -> bool:
        st = self.status()
        return bool(st.get("connected") and st.get("comments_ready"))

    def list_comments(self, max_results: int = 60) -> list[dict[str, Any]]:
        """Читает комментарии под последними видео канала (чужие и ответы зрителей).

        Возвращает список словарей: video_id, video_title, thread_id, comment_id,
        author, text, published_at, like_count. Свои ответы не возвращаются.
        """
        service = self._service()
        channel_title = self.channel_title()
        videos = self.recent_uploads(limit=6)
        out: list[dict[str, Any]] = []
        seen: set[str] = set()
        for video in videos:
            video_id = str(video.get("id") or "")
            if not video_id:
                continue
            try:
                resp = (
                    service.commentThreads()
                    .list(part="snippet,replies", videoId=video_id, textFormat="plainText", order="time", maxResults=30)
                    .execute()
                )
            except Exception:  # noqa: BLE001 — комментарии могут быть выключены
                continue
            for thread in resp.get("items") or []:
                snippet = (thread.get("snippet") or {}).get("topLevelComment") or {}
                top_snippet = snippet.get("snippet") or {}
                candidates = [top_snippet]
                for reply in ((thread.get("replies") or {}).get("comments") or [])[:5]:
                    if isinstance(reply, dict):
                        candidates.append(reply.get("snippet") or {})
                thread_id = str(thread.get("id") or "")
                for item in candidates:
                    author = str(item.get("authorDisplayName") or "").strip()
                    if not author or author.lower() == (channel_title or "").strip().lower():
                        continue  # свой ответ пропускаем
                    text = str(item.get("textDisplay") or "").strip()
                    if len(text) < 3:
                        continue
                    # zlib.crc32 вместо hash(): hash() рандомизируется от запуска к запуску
                    # (PYTHONHASHSEED), из-за чего один и тот же комментарий получал бы новый id
                    # после перезапуска — повторная запись в базе и повторный ответ зрителю.
                    comment_id = str(item.get("id") or fallback_comment_id(thread_id, author, text))
                    if comment_id in seen:
                        continue
                    seen.add(comment_id)
                    out.append(
                        {
                            "video_id": video_id,
                            "video_title": str(video.get("title") or ""),
                            "thread_id": thread_id,
                            "comment_id": comment_id,
                            "author": author[:80],
                            "text": text[:1200],
                            "published_at": str(item.get("publishedAt") or ""),
                            "like_count": int(item.get("likeCount") or 0),
                        }
                    )
                    if len(out) >= max_results:
                        return out
        return out

    def reply_comment(self, parent_comment_id: str, text: str) -> dict[str, Any]:
        """Отправляет ответ от имени канала под комментарий (parent_comment_id — id комментария или треда)."""
        service = self._service()
        clean = str(text or "").strip()[:400]
        if not clean:
            raise YouTubeError("пустой ответ")
        resp = (
            service.comments()
            .insert(part="snippet", body={"snippet": {"parentId": str(parent_comment_id), "textOriginal": clean}})
            .execute()
        )
        return {"id": (resp.get("id") or ""), "text": ((resp.get("snippet") or {}).get("textOriginal") or clean)}

    # ------------------------------------------------------------ загрузка
    def upload(
        self,
        video_path: str | os.PathLike,
        *,
        title: str,
        description: str,
        tags: list[str] | None = None,
        publish_at: str | None = None,
        make_public: bool = False,
        thumb_path: str | os.PathLike | None = None,
        on_progress: Callable[[float], None] | None = None,
        made_for_kids: bool = False,
        category_id: int = 27,
    ) -> dict[str, Any]:
        """Resumable-загрузка видео (приватно), затем публикация/планирование и обложка."""
        from googleapiclient.errors import HttpError
        from googleapiclient.http import MediaFileUpload

        service = self._service()
        video_path = Path(video_path)
        if not video_path.is_file():
            raise YouTubeError(f"файл видео не найден: {video_path}")
        body: dict[str, Any] = {
            "snippet": {
                "title": (title or "Без названия")[:100],
                "description": (description or "")[:5000],
                "tags": [t for t in (tags or []) if t][:15],
                "categoryId": str(int(category_id)),
                "defaultLanguage": "ru",
            },
            "status": {
                "privacyStatus": "private",
                "selfDeclaredMadeForKids": bool(made_for_kids),
                "madeForKids": bool(made_for_kids),
            },
        }
        if publish_at:
            body["status"]["publishAt"] = publish_at
        media = MediaFileUpload(str(video_path), chunksize=8 * 1024 * 1024, resumable=True, mimetype="video/mp4")
        request = service.videos().insert(part="snippet,status", body=body, media_body=media)
        response = None
        last_progress = -1.0
        while response is None:
            status, response = request.next_chunk()
            if status:
                p = float(status.progress())
                if p - last_progress >= 0.02 or p >= 1.0:
                    last_progress = p
                    if on_progress:
                        on_progress(min(1.0, p))
        video_id = str(response.get("id") or "")
        if not video_id:
            raise YouTubeError("YouTube не вернул ID видео")
        url = f"https://youtu.be/{video_id}"

        if make_public and not publish_at:
            try:
                service.videos().update(
                    part="status",
                    body={"id": video_id, "status": {"privacyStatus": "public", "selfDeclaredMadeForKids": bool(made_for_kids)}},
                ).execute()
            except HttpError:
                pass  # ролик уже загружен; приватность можно поправить вручную
        if thumb_path and Path(thumb_path).is_file():
            try:
                service.thumbnails().set(
                    videoId=video_id,
                    media_body=MediaFileUpload(str(thumb_path), mimetype="image/jpeg"),
                ).execute()
            except Exception:
                pass  # обложка не критична
        self._last_error = ""
        return {"id": video_id, "url": url, "publish_at": publish_at or "", "public": bool(make_public and not publish_at)}

    # ------------------------------------------------------------ вспомогательное
    def verify(self, video_id: str) -> dict[str, Any] | None:
        try:
            service = self._service()
            items = service.videos().list(part="snippet,status", id=video_id).execute().get("items") or []
            if not items:
                return None
            v = items[0]
            return {
                "id": v.get("id"),
                "title": (v.get("snippet") or {}).get("title", ""),
                "privacy": (v.get("status") or {}).get("privacyStatus", ""),
                "publish_at": (v.get("status") or {}).get("publishAt", ""),
            }
        except Exception:
            return None


# ---------------------------------------------------------------- планирование слотов
def next_publish_slot(cfg: Config, kind: str, existing: list[dict[str, Any]], now: datetime | None = None) -> datetime:
    """Ближайший свободный слот публикации для типа ролика (местное время)."""
    now = now or datetime.now().astimezone()
    min_gap = timedelta(minutes=int(cfg.get("min_gap_min") or 120))
    buffer = now + timedelta(minutes=20)  # YouTube требует publishAt минимум ~15 мин вперёд
    # Занятые слоты: уже запланированные ролики того же типа
    busy = []
    for v in existing:
        pa = v.get("publish_at") or ""
        if not pa:
            continue
        try:
            dt = datetime.fromisoformat(pa.replace("Z", "+00:00")).astimezone()
        except ValueError:
            continue
        if dt > now:
            busy.append(dt)
    slots = cfg.slot_times(kind)
    for day_offset in range(0, 8):
        day = buffer + timedelta(days=day_offset)
        candidates = []
        for hh, mm in slots:
            cand = day.replace(hour=hh, minute=mm, second=0, microsecond=0)
            if cand < buffer:
                cand += timedelta(days=1)
            candidates.append(cand)
        candidates.sort()
        for cand in candidates:
            if any(abs((cand - b).total_seconds()) < min_gap.total_seconds() for b in busy):
                continue
            return cand
    return buffer + timedelta(hours=1)


def to_yt_time(dt: datetime) -> str:
    return dt.astimezone(timezone.utc).strftime("%Y-%m-%dT%H:%M:%SZ")