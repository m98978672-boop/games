"""Автономный конвейер: тема → сценарий → озвучка → рендер → публикация.

Поддерживает:
  * непрерывную автономную работу (формат both: Shorts + длинные),
  * длинные ролики до 6 часов (пишутся частями, рендер по сценам с чекпоинтами),
  * остановку из панели/терминала в любой момент (текущий ffmpeg прерывается),
  * продолжение после сбоя: готовые части сценария, аудио и сегменты не теряются,
  * повтор загрузки на YouTube при ошибке (до 3 попыток),
  * защиту диска (ожидание, если свободного места мало).
"""
from __future__ import annotations

import json
import math
import os
import random
import shutil
import threading
import time
import traceback
from concurrent.futures import ThreadPoolExecutor, wait as futures_wait, FIRST_COMPLETED
from pathlib import Path
from typing import Any

from . import categories, templates
from .comments import CommentWorker
from .config import Config
from .llm import LLM, PART_CHARS
from .logbus import LogBus
from .render import CaptionCue, Renderer, SceneSpec
from .sources import SteamClient, SteamUnavailable
from .state import Runtime
from .store import Store
from .tts import TTS
from .util import atomic_write_json, ensure_dir, human_duration, now_iso, read_json, safe_filename
from .visuals import ImageFetcher
from .youtube import YouTubeClient, next_publish_slot, to_yt_time

STAGE_LABELS = {
    "topic": "Тема",
    "script": "Сценарий",
    "voice": "Озвучка",
    "render": "Рендер",
    "finalize": "Сборка",
    "publish": "Публикация",
    "idle": "Ожидание",
}
CHARS_PER_SECOND = 13.5  # оценка: символов озвучки в секунду


class _Cancelled(Exception):
    pass


class Pipeline:
    def __init__(
        self,
        cfg: Config,
        store: Store,
        bus: LogBus,
        runtime: Runtime,
        ffmpeg: Any,
        renderer: Renderer,
        llm: LLM,
        tts: TTS,
        images: ImageFetcher,
        yt: YouTubeClient,
        steam: Any = None,
        comments: Any = None,
    ):
        self.cfg = cfg
        self.store = store
        self.bus = bus
        self.runtime = runtime
        self.ffmpeg = ffmpeg
        self.renderer = renderer
        self.llm = llm
        self.tts = tts
        self.images = images
        self.yt = yt
        self.steam = steam or SteamClient(cfg.data_dir / "cache")
        self.comments: CommentWorker | None = comments

        self._stop = threading.Event()
        self._wake = threading.Event()
        self._cancel_render = threading.Event()
        self._thread: threading.Thread | None = None
        self._lock = threading.RLock()
        self._manual: list[dict[str, Any]] = []
        self._yt_warned_at = 0.0
        self._disk_warned_at = 0.0

    # ============================================================ управление
    def is_running(self) -> bool:
        return bool(self._thread and self._thread.is_alive())

    def ensure_started(self) -> None:
        with self._lock:
            if self._thread and self._thread.is_alive():
                return
            self._stop.clear()
            self._cancel_render.clear()
            self._thread = threading.Thread(target=self._worker, name="pipeline", daemon=True)
            self._thread.start()
            if self.comments is not None:
                self.comments.ensure_started()

    def request_stop(self) -> None:
        self._stop.set()
        self._cancel_render.set()
        if self.comments is not None:
            self.comments.request_stop()
        self._wake.set()
        self.runtime.update_pipeline(status="stopping", detail="останавливаю после текущего шага…")
        self.bus.info("pipeline", "получен сигнал остановки")

    def shutdown(self) -> None:
        self.request_stop()
        t = self._thread
        if t and t.is_alive():
            t.join(timeout=20)

    def request_once(self, kind: str | None = None, title: str | None = None, catalog: str | None = None) -> None:
        """Кнопка «Сделать сейчас» — один ролик вне очереди."""
        with self._lock:
            self._manual.append(
                {"kind": kind or self._choose_kind(), "title": title or "", "catalog": catalog or "", "manual": True}
            )
        self._wake.set()
        if not self._thread or not self._thread.is_alive():
            self.ensure_started()

    def _pending_manual(self) -> dict[str, Any] | None:
        with self._lock:
            if self._manual:
                return self._manual.pop(0)
        return None

    def retry_now(self) -> int:
        """Кнопка «Повторить загрузки» — пробует выложить неудачные ролики прямо сейчас."""
        count = 0
        for v in self.store.retry_candidates(limit=10):
            if not self.yt.status().get("connected"):
                break
            try:
                self._do_upload(v, self.yt.status())
                count += 1
            except Exception as exc:  # noqa: BLE001
                self.bus.warn("публикация", f"повторная загрузка #{v['id']} не удалась: {exc}")
        if count:
            self.bus.ok("публикация", f"повторно загружено роликов: {count}")
        return count

    def retry_video(self, video_id: int) -> bool:
        """Повторная загрузка одного конкретного ролика."""
        v = self.store.get_video(video_id)
        if not v or not v.get("path") or not Path(v["path"]).is_file():
            return False
        try:
            self._do_upload(v, self.yt.status())
            return True
        except Exception as exc:  # noqa: BLE001
            self.bus.warn("публикация", f"повторная загрузка #{video_id} не удалась: {exc}")
            return False

    # ============================================================ рабочий цикл
    def _worker(self) -> None:
        self.runtime.update_pipeline(status="running", started_at=now_iso(), updated_at=time.time(), last_error="")
        self.bus.info("pipeline", "автономный цикл запущен")
        errors = 0
        while not self._stop.is_set():
            # внешняя остановка через файл stop.request (команда `studio stop`)
            stop_file = self.cfg.stop_file
            if stop_file.exists():
                try:
                    stop_file.unlink()
                except OSError:
                    pass
                self.request_stop()
                break
            job = self._next_job()
            if job is None:
                self._set_idle()
                self._wake.wait(2.0)
                self._wake.clear()
                continue
            try:
                self._produce(job)
                errors = 0
                if self._stop.is_set():
                    break
                # Если автономность выключена и ручных задач больше нет — цикл завершается
                if not bool(self.cfg.get("autonomy")) and not self._pending_manual():
                    break
                # Небольшая пауза между роликами (и проверка стоп-файла)
                self._set_idle("пауза перед следующим роликом")
                self._wake.wait(2.0)
                self._wake.clear()
            except _Cancelled:
                break
            except Exception as exc:  # noqa: BLE001 — автономность важнее
                errors += 1
                self.bus.err("pipeline", f"ошибка цикла: {exc}")
                self.runtime.update_pipeline(status="error", last_error=str(exc)[:300], updated_at=time.time())
                self._wake.wait(min(90.0, 4.0 * errors))
                self._wake.clear()
        final_status = "stopped" if self._stop.is_set() else "idle"
        final_detail = "остановлено" if self._stop.is_set() else "ожидание команд (автономность выключена)"
        self.runtime.update_pipeline(status=final_status, stage="", stage_label="", detail=final_detail, updated_at=time.time())
        self.bus.info("pipeline", "цикл остановлен" if self._stop.is_set() else "ролик готов, ожидаю команд")

    def _set_idle(self, detail: str = "ожидание задач") -> None:
        cur = self.runtime.pipeline_snapshot()
        if cur.get("status") in ("running", "error"):
            self.runtime.update_pipeline(status="running" if self.is_running() else "idle", stage="idle",
                                         stage_label=STAGE_LABELS["idle"], progress=0.0, detail=detail,
                                         current_video_id=None, updated_at=time.time())

    def _next_job(self) -> dict[str, Any] | None:
        manual = self._pending_manual()
        if manual:
            return manual
        if not bool(self.cfg.get("autonomy")):
            return None
        # Сначала — повтор неудачных загрузок
        if self._retry_failed_uploads():
            return None
        # Защита диска
        from .util import disk_free_gb

        free = disk_free_gb(self.cfg.data_dir)
        need = float(self.cfg.get("max_disk_gb") or 20)
        if free < need:
            now = time.time()
            if now - self._disk_warned_at > 300:
                self._disk_warned_at = now
                self.bus.warn("pipeline", f"мало места на диске: свободно {free:.1f} ГБ, нужно {need:.0f} ГБ — жду")
            self._wake.wait(30.0)
            self._wake.clear()
            return None
        # В режиме планирования не копим больше, чем нужно на сутки вперёд
        if str(self.cfg.get("publish_mode")) == "schedule" and self._queue_filled():
            self._wake.wait(120.0)
            self._wake.clear()
            return None
        return {"kind": self._choose_kind(), "title": "", "manual": False}

    def _long_seconds_today(self) -> float:
        """Сколько часов длинных видео уже сделано (или в работе) сегодня."""
        from datetime import datetime, timezone

        today = datetime.now(timezone.utc).date().isoformat()
        total = 0.0
        planned = float(self.cfg.get("long_duration_min") or 60) * 60
        for v in self.store.list_videos(limit=500):
            if v.get("kind") != "long":
                continue
            if not str(v.get("created") or "").startswith(today):
                continue
            status = str(v.get("status") or "")
            if status == "new":
                total += planned  # ролик ещё делается
            elif status in ("rendered", "published", "scheduled", "uploading"):
                total += float(v.get("duration_s") or 0)
        return total

    def _choose_kind(self) -> str:
        fmt = str(self.cfg.get("format") or "both")
        if fmt in ("shorts", "long"):
            return fmt
        # Сначала добираем суточную норму длинных видео (по умолчанию 6 часов в день)
        quota_hours = float(self.cfg.get("daily_long_hours") or 0)
        if quota_hours > 0:
            need = quota_hours * 3600.0
            one_long = float(self.cfg.get("long_duration_min") or 60) * 60
            if self._long_seconds_today() + one_long <= need + 60:
                return "long"
        idx = int(self.store.kv_get("kind_cursor", "0") or 0)
        pattern = ["shorts", "shorts", "long"]  # 2 Shorts и 1 длинный в день
        kind = pattern[idx % len(pattern)]
        self.store.kv_set("kind_cursor", str(idx + 1))
        return kind

    def _queue_filled(self) -> bool:
        scheduled = self.store.list_videos(limit=200, status="scheduled")
        now_ts = time.time()
        shorts = longs = 0
        for v in scheduled:
            pa = v.get("publish_at") or ""
            try:
                from datetime import datetime

                ts = datetime.fromisoformat(pa.replace("Z", "+00:00")).timestamp()
            except ValueError:
                continue
            if ts > now_ts:
                if v.get("kind") == "shorts":
                    shorts += 1
                else:
                    longs += 1
        return shorts >= 2 and longs >= 1

    def _retry_failed_uploads(self) -> bool:
        """Пробуем ещё раз выложить то, что не удалось (не чаще раза в 10 минут на ролик)."""
        now = time.time()
        for v in self.store.retry_candidates(limit=2):
            meta = v.get("meta") or {}
            if now - float(meta.get("last_attempt_ts") or 0) < 600:
                continue
            path = v.get("path") or ""
            if not path or not Path(path).is_file():
                continue
            status = self.yt.status()
            if not status.get("connected"):
                return False
            try:
                self._do_upload(v, status)
                return True
            except Exception as exc:  # noqa: BLE001
                self.bus.warn("publish", f"повторная загрузка #{v['id']} не удалась: {exc}")
                return False
        return False

    # ============================================================ производство
    def _stage(self, stage: str, progress: float, detail: str = "", **extra: Any) -> None:
        self.runtime.update_pipeline(
            status="running",
            stage=stage,
            stage_label=STAGE_LABELS.get(stage, stage),
            progress=max(0.0, min(100.0, progress)),
            detail=detail[:300],
            updated_at=time.time(),
            **extra,
        )

    def _check_stop(self) -> None:
        if self._stop.is_set():
            raise _Cancelled()
        try:
            if self.cfg.stop_file.exists():
                self.request_stop()  # выставит и _stop, и _cancel_render (убьёт текущий ffmpeg)
                raise _Cancelled()
        except OSError:
            pass

    def produce_now(self, kind: str, title: str = "", catalog: str = "") -> int:
        """Синхронно делает один ролик (для CLI `make`). Возвращает id ролика."""
        return self._produce({"kind": kind, "title": title or "", "catalog": catalog or "", "manual": True})

    def _produce(self, job: dict[str, Any]) -> int:
        kind = job["kind"]
        video_id = self.store.create_video(kind, title=job.get("title") or "")
        work = ensure_dir(self.cfg.work_dir / f"video_{video_id:04d}")
        self._cancel_render.clear()
        self._stage("topic", 1.0, f"ролик #{video_id}, {kind}")
        t_start = time.time()
        self.bus.info("pipeline", f"старт ролика #{video_id} ({'Shorts' if kind == 'shorts' else 'длинный'})")
        try:
            plan = self._stage_topic(video_id, kind, work, job)
            self.runtime.update_pipeline(current_title=plan["title"], current_video_id=video_id, current_kind=kind)
            parts = self._stage_script(plan, kind, work, video_id)
            rendered = self._stage_voice_render(plan, kind, work, parts, video_id)
            out_path, thumb_path, srt_path, total_dur = self._stage_finalize(plan, kind, work, rendered, video_id)
            self._stage_publish(plan, kind, video_id, out_path, thumb_path, total_dur)
            elapsed = time.time() - t_start
            self.bus.ok("pipeline", f"ролик #{video_id} готов за {human_duration(elapsed)}: {plan['title']}")
            self.runtime.update_pipeline(current_video_id=None, last_finished_video_id=video_id, updated_at=time.time())
            self.store.prune(int(self.cfg.get("keep_last_n") or 12))
            # Готовый ролик уже скопирован в data/videos — рабочую папку с сегментами убираем (экономим диск)
            shutil.rmtree(work, ignore_errors=True)
            return video_id
        except _Cancelled:
            self.bus.warn("pipeline", f"ролик #{video_id} остановлен пользователем")
            self.store.update_video(video_id, status="aborted")
            shutil.rmtree(work, ignore_errors=True)
            raise
        except Exception as exc:
            self.bus.err("pipeline", f"ролик #{video_id} упал: {exc}")
            self.store.update_video(video_id, status="error", error=str(exc)[:500])
            shutil.rmtree(work, ignore_errors=True)
            raise

    # ------------------------------------------------------------ тема
    def _used_steam_apps(self) -> list[str]:
        raw = self.store.kv_get("used_steam_apps", "[]")
        try:
            data = json.loads(raw or "[]")
            return [str(x) for x in data if str(x)]
        except (ValueError, TypeError):
            return []

    def _remember_steam_app(self, app_id: str) -> None:
        apps = self._used_steam_apps()
        if app_id not in apps:
            apps.append(str(app_id))
        self.store.kv_set("used_steam_apps", json.dumps(apps[-80:]))

    def _steam_plan(self, leaf: dict[str, Any], kind: str, rng: random.Random, work: Path) -> dict[str, Any] | None:
        """Тема из бесплатного Steam API: свежая игра, её отзывы, новости и скриншоты."""
        mode = str(leaf.get("steam_mode") or "")
        used = self._used_steam_apps()
        try:
            year = leaf.get("steam_year")
            game = self.steam.pick_game(used, year=int(year) if year else None)
            if mode == "news":
                game["news"] = self.steam.game_news(game["app_id"], count=5)
        except SteamUnavailable as exc:
            self.bus.warn("тема", f"Steam недоступен ({exc}) — тема подберётся по каталогу через ИИ/шаблоны")
            return None
        except Exception as exc:  # noqa: BLE001 — сеть/формат ответа
            self.bus.warn("тема", f"ошибка Steam: {exc} — тема подберётся через ИИ/шаблоны")
            return None
        shots: list[str] = []
        if game.get("screenshots"):
            try:
                shots = [str(p) for p in self.steam.download_screenshots(game["screenshots"], work / "shots", limit=6)]
            except Exception:  # noqa: BLE001
                shots = []
        title = categories.title_for(leaf, str(game.get("title") or ""), rng)
        desc = categories.description_for(leaf, game, rng)
        ctx = categories.context_lines(game, leaf)
        tags = [
            str(game.get("title") or "")[:40].lower(),
            str(leaf.get("label") or "").lower(),
            "обзор",
            "steam",
            "игра",
        ]
        plan = {
            "kind": kind,
            "topic_key": f"steam:{game['app_id']}",
            "title": title[:110],
            "description": desc,
            "tags": [t for t in tags if t][:10],
            "visual_base": str(leaf.get("visual_base") or "video game screenshot, neon lighting, cinematic"),
            "preset": str(leaf.get("preset") or "neon"),
            "hook": "",
            "facts": ctx,
            "topic_name": str(game.get("title") or "")[:60],
            "source": f"steam ({leaf.get('label')})",
            "steam": game,
            "steam_app_id": str(game.get("app_id") or ""),
            "context": ctx,
            "shots": shots,
            "catalog": str(leaf.get("id") or ""),
            "catalog_label": f"{leaf.get('parent_label')} → {leaf.get('label')}",
            "steam_year": leaf.get("steam_year"),
            "niche": str(leaf.get("niche") or ""),
            "yt_category": int(leaf.get("yt_category") or self.cfg.get("youtube_category") or 20),
        }
        self._remember_steam_app(str(game.get("app_id") or ""))
        self.bus.info("тема", f"Steam: «{game.get('title')}» ({leaf.get('label')}), отзывы {game.get('review_pct')}%")
        return plan

    def _stage_topic(self, video_id: int, kind: str, work: Path, job: dict[str, Any]) -> dict[str, Any]:
        used: list[str] = []
        for v in self.store.list_videos(limit=120):
            if v.get("topic"):
                used.append(str(v["topic"]))
        rng = templates.rng_for(f"topic|{video_id}|{int(time.time() // 60)}")
        leaf = categories.leaf_for(str(job.get("catalog") or self.cfg.get("catalog") or categories.DEFAULT_CATALOG))
        catalog_label = f"{leaf.get('parent_label')} → {leaf.get('label')}"
        self._stage("topic", 2.0, f"придумываю тему ({catalog_label})")
        title = str(job.get("title") or "").strip()
        plan: dict[str, Any] | None = None
        if title:
            plan = templates.plan_custom(kind, title, rng)
            plan["source"] = "ручная тема"
        elif categories.is_steam(leaf):
            plan = self._steam_plan(leaf, kind, rng, work)
        if plan is None:
            plan = self.llm.make_plan(kind, used, rng, niche=str(leaf.get("niche") or ""))
        # каталог применяем ко всем темам: стиль, категория YouTube, подсказка для ИИ
        plan["catalog"] = str(leaf.get("id") or "")
        plan["catalog_label"] = catalog_label
        plan["niche"] = str(leaf.get("niche") or plan.get("niche") or self.cfg.get("niche") or "")
        plan["yt_category"] = int(plan.get("yt_category") or leaf.get("yt_category") or self.cfg.get("youtube_category") or 20)
        if not plan.get("preset") and leaf.get("preset"):
            plan["preset"] = str(leaf["preset"])
        if not plan.get("visual_base"):
            plan["visual_base"] = str(leaf.get("visual_base") or "")
        # Спонсорский блок: только с явной пометкой «Реклама» (скрытая реклама не делается)
        if str(self.cfg.get("sponsor_enabled") or "") in ("1", "true", "True", "on", True):
            sponsor = str(self.cfg.get("sponsor_text") or "").strip()
            if sponsor:
                block = f"Реклама. {sponsor}"
                if block not in str(plan.get("description") or ""):
                    plan["description"] = (str(plan.get("description") or "").rstrip() + "\n\n" + block).strip()
                plan["sponsor"] = sponsor
        atomic_write_json(work / "plan.json", plan)
        old_meta = (self.store.get_video(video_id) or {}).get("meta") or {}
        meta = dict(old_meta)
        meta.update(
            {
                "catalog": plan["catalog"],
                "catalog_label": plan["catalog_label"],
                "yt_category": plan["yt_category"],
                "tags": plan.get("tags") or [],
            }
        )
        if plan.get("steam_app_id"):
            meta["steam_app_id"] = plan["steam_app_id"]
        if plan.get("steam"):
            meta["steam_title"] = str((plan.get("steam") or {}).get("title") or "")
        self.store.update_video(
            video_id,
            title=plan["title"],
            topic=plan["topic_key"],
            description=plan["description"],
            meta=meta,
        )
        self.bus.info("тема", f"«{plan['title']}» (источник: {plan.get('source')}; каталог: {catalog_label})")
        return plan

    # ------------------------------------------------------------ сценарий
    def _stage_script(self, plan: dict[str, Any], kind: str, work: Path, video_id: int) -> list[Path]:
        if kind == "shorts":
            target_total = int(max(450, min(820, float(self.cfg.get("shorts_duration_s") or 45) * CHARS_PER_SECOND)))
        else:
            target_total = int(float(self.cfg.get("long_duration_min") or 10) * 60 * CHARS_PER_SECOND)
        rng = templates.rng_for(f"script|{video_id}|{plan.get('title')}")
        parts: list[Path] = []
        acc_chars = 0
        part_i = 0
        prev_summary = ""
        part_char_budget = PART_CHARS[kind]
        while acc_chars < target_total * 0.97 and part_i < 400:
            self._check_stop()
            part_file = work / f"script_part_{part_i:02d}.json"
            if part_file.is_file():
                data = read_json(part_file, None)
                if isinstance(data, dict) and data.get("scenes"):
                    parts.append(part_file)
                    acc_chars += sum(len(s.get("text", "")) for s in data["scenes"])
                    prev_summary = str(data.get("summary") or "")
                    part_i += 1
                    continue
            self._stage("script", 5.0 + 15.0 * min(1.0, acc_chars / max(1, target_total)),
                        f"часть {part_i + 1}: пишу сценарий ({human_duration(acc_chars / CHARS_PER_SECOND)} из {human_duration(target_total / CHARS_PER_SECOND)})")
            remaining = target_total - acc_chars
            target_chars = min(part_char_budget, max(500, remaining))
            data = self.llm.make_scenes(plan, part_i, prev_summary, target_chars, kind, rng, context=plan.get("context"))
            scenes = data["scenes"]
            prev_summary = data.get("summary") or ""
            atomic_write_json(part_file, {"part": part_i, "scenes": scenes, "summary": prev_summary, "source": data.get("source")})
            parts.append(part_file)
            chars = sum(len(s["text"]) for s in scenes)
            acc_chars += chars
            self.bus.info("сценарий", f"часть {part_i + 1}: {len(scenes)} сцен, {chars} символов ({data.get('source')})")
            part_i += 1
            if kind == "shorts":
                break  # для Shorts достаточно одной части
        if not parts:
            raise RuntimeError("не удалось сгенерировать сценарий")
        self.runtime.update_pipeline(progress=20.0, updated_at=time.time())
        return parts

    # ------------------------------------------------------------ озвучка + рендер
    def _collect_scenes(self, parts: list[Path]) -> list[dict[str, Any]]:
        scenes: list[dict[str, Any]] = []
        for pf in parts:
            data = read_json(pf, {}) or {}
            for sc in data.get("scenes") or []:
                if isinstance(sc, dict) and str(sc.get("text") or "").strip():
                    scenes.append(
                        {
                            "heading": str(sc.get("heading") or "")[:60],
                            "text": str(sc.get("text")),
                            "visual": str(sc.get("visual") or ""),
                            "preset": str(sc.get("preset") or "calm"),
                        }
                    )
        return scenes

    def _stage_voice_render(self, plan: dict[str, Any], kind: str, work: Path, parts: list[Path], video_id: int) -> list[dict[str, Any]]:
        scenes = self._collect_scenes(parts)
        if not scenes:
            raise RuntimeError("сценарий пуст")
        total_scenes = len(scenes)
        segments: list[dict[str, Any]] = []
        # По умолчанию — половина ядер (ffmpeg сам многопоточный, больше потоков = конкуренция за CPU)
        workers = int(self.cfg.get("workers") or 0) or max(1, min(4, (os.cpu_count() or 2) // 2))
        watermark = str(self.cfg.get("channel_name") or "")
        music = str(self.cfg.get("music") or "on") == "on"
        music_volume = float(self.cfg.get("music_volume") or 0.12)
        visual_mode = str(self.cfg.get("visual_mode") or "auto")
        tts_thread_safe = self.tts.engine in ("edge", "none")

        # ---- Фаза A: аудио + субтитры + картинки (последовательно, с чекпоинтами)
        for idx, scene in enumerate(scenes):
            self._check_stop()
            sdir = ensure_dir(work / f"scene_{idx:04d}")
            meta_path = sdir / "scene.json"
            meta = read_json(meta_path, {}) or {}
            if not (sdir / "seg.mp4").is_file() or not meta.get("cues"):
                meta = self._build_scene_meta(idx, sdir, scene, kind, plan, visual_mode)
            self._stage(
                "voice", 20.0 + 20.0 * (idx + 1) / total_scenes,
                f"сцена {idx + 1}/{total_scenes}: озвучка и картинка",
            )
            segments.append({"idx": idx, "dir": sdir, "meta": meta})

        # ---- Фаза B: параллельный рендер сегментов
        total_est = len(segments)
        done = {"n": 0, "t0": time.time()}
        render_lock = threading.Lock()

        def render_one(item: dict[str, Any]) -> float:
            sdir: Path = item["dir"]
            meta: dict[str, Any] = item["meta"]
            seg = sdir / "seg.mp4"
            if seg.is_file() and seg.stat().st_size > 5000 and not meta.get("incomplete"):
                item["dur"] = float(meta.get("dur") or self.ffmpeg.duration(seg))
                return item["dur"]
            spec = SceneSpec(
                kind=kind,
                audio_wav=sdir / "voice.wav",
                audio_dur=float(meta.get("audio_dur") or 1.0),
                cues=[CaptionCue(c["file"], float(c["start"]), float(c["end"]), int(c.get("size") or 0)) for c in meta.get("cues") or []],
                heading=str(meta.get("heading") or ""),
                visual_mode=str(meta.get("visual_mode") or "procedural"),
                preset=str(meta.get("preset") or "calm"),
                image=Path(meta["image"]) if meta.get("image") else None,
                watermark=watermark,
                music=music,
                music_volume=music_volume,
                crf=int(self.cfg.get("crf") or 23),
                fps=int(self.cfg.get(f"fps_{'shorts' if kind == 'shorts' else 'long'}") or {"shorts": 30, "long": 24}[kind]),
                seed=idx + video_id,
                preset_speed="veryfast" if kind == "long" else "faster",
                fact_no=int(meta.get("fact_no") or 0),
                source_label=str(meta.get("source_label") or ""),
                badge=bool(meta.get("badge")),
                animation_file=Path(meta["animation_file"]) if meta.get("animation_file") else None,
            )
            try:
                dur = self.renderer.render_scene(sdir, spec, "seg.mp4", cancel_event=self._cancel_render)
            except RuntimeError:
                if self._stop.is_set() or self._cancel_render.is_set():
                    raise _Cancelled()
                raise
            meta["dur"] = dur
            meta["visual_mode"] = spec.visual_mode
            atomic_write_json(sdir / "scene.json", meta)
            item["dur"] = dur
            with render_lock:
                done["n"] += 1
                elapsed = time.time() - done["t0"]
                avg = elapsed / max(1, done["n"])
                eta = avg * max(0, total_est - done["n"])
                self._stage(
                    "render", 40.0 + 50.0 * done["n"] / max(1, total_est),
                    f"рендер сцены {item['idx'] + 1}/{total_scenes}, осталось ~{human_duration(eta)}",
                    eta_s=int(eta),
                )
            self.bus.info("рендер", f"сцена {item['idx'] + 1}/{total_scenes}: {human_duration(dur)}")
            return dur

        pending = [s for s in segments if not (s["dir"] / "seg.mp4").is_file()]
        if pending:
            self._stage("render", 40.0, f"рендер {len(pending)} сцен в {workers} поток(ов)")
            with ThreadPoolExecutor(max_workers=workers) as ex:
                futures = {ex.submit(render_one, s): s for s in pending}
                pending_set = set(futures)
                try:
                    while pending_set:
                        self._check_stop()
                        finished, pending_set = futures_wait(pending_set, timeout=0.4, return_when=FIRST_COMPLETED)
                        for fut in finished:
                            fut.result()  # поднимает исключения и _Cancelled
                except _Cancelled:
                    for f in futures:
                        f.cancel()
                    raise
        else:
            for s in segments:
                s["dur"] = float(s["meta"].get("dur") or self.ffmpeg.duration(s["dir"] / "seg.mp4"))

        if self._stop.is_set():
            raise _Cancelled()
        return segments

    def _build_scene_meta(self, idx: int, sdir: Path, scene: dict[str, Any], kind: str, plan: dict[str, Any], visual_mode: str) -> dict[str, Any]:
        """Озвучивает сцену по кускам, готовит субтитры, картинку и scene.json."""
        from . import visuals

        w, h = (1080, 1920) if kind == "shorts" else (1920, 1080)
        chunks = visuals.split_caption_chunks(scene["text"], max_chars=95)
        if not chunks:
            chunks = [scene["text"]]
        gap = 0.12
        wavs: list[tuple[Path, float]] = []
        t_cursor = 0.0
        cues: list[dict[str, Any]] = []
        cap_max_chars = 95
        for ci, text in enumerate(chunks):
            wav = sdir / f"chunk_{ci:02d}.wav"
            if not wav.is_file() or wav.stat().st_size < 500:
                self.tts.synth(text, wav)
                self.bus.info("озвучка", f"сцена {idx + 1}, кусок {ci + 1}/{len(chunks)}: {human_duration(self._wav_len(wav))}")
            dur = self._wav_len(wav)
            wavs.append((wav, dur))
            # файл субтитра с переносом
            cap_size = 54 if kind == "shorts" else 44
            lines, size = visuals.wrap_text(text, self.renderer.font_regular, int(w * (0.86 if kind == "shorts" else 0.74)), max_lines=3,
                                            start_size=cap_size, min_size=24)
            cap_file = f"cap_{ci:02d}.txt"
            visuals.write_caption_file(sdir / cap_file, lines)
            cues.append({"file": cap_file, "start": t_cursor, "end": t_cursor + dur, "size": size, "text": text})
            t_cursor += dur + gap
        total_audio = max(0.5, t_cursor - gap)
        self._concat_wavs(wavs, sdir / "voice.wav", gap)

        # Картинка-доказательство: 1) скриншоты Steam → 2) ИИ-иллюстрации → 3) локальная карточка факта (офлайн)
        source_label = self._source_label(plan)
        image_path: Path | None = None
        badge = False
        shots = [str(x) for x in (plan.get("shots") or []) if x]
        if visual_mode in ("images", "auto") and shots:
            img_path = sdir / "image.jpg"
            src = Path(shots[idx % len(shots)])
            if src.is_file() and visuals.local_image(src, img_path, w, h):
                image_path = img_path
                badge = True  # плашки «ФАКТ N» и «Источник» рисуются поверх скриншота
                self.bus.info("картинка", f"сцена {idx + 1}: кадр из Steam «{src.name}» ({source_label})")
        # zlib.crc32 вместо hash(): hash() рандомизируется от запуска к запуску (PYTHONHASHSEED),
        # из-за чего стиль анимации/тема карточки менялись бы между попытками
        seed = self._stable_seed(f"{plan.get('title')}|{idx}|{scene['text'][:40]}")
        if image_path is None:
            use_image = visual_mode in ("images", "auto") and self.images.enabled
            if use_image:
                img_path = sdir / "image.jpg"
                ok = self.images.get(f"{scene.get('visual') or plan.get('visual_base', '')}", img_path, w, h, seed=seed)
                if ok:
                    image_path = img_path
                    badge = True
        if image_path is None and visual_mode in ("images", "auto"):
            # Локальная «факт-карточка»: тема, номер факта и источник — без сети и без ключей
            img_path = sdir / "image.jpg"
            ok = visuals.make_illustration(
                img_path,
                seed=seed,
                preset=str(scene.get("preset") or plan.get("preset") or "calm"),
                kind=kind,
                heading=str(scene.get("heading") or plan.get("title") or ""),
                text=str(scene["text"]),
                source_label=source_label,
                fact_no=idx + 1,
            )
            if ok:
                image_path = img_path
                badge = False  # плашки уже нарисованы внутри карточки
                self.bus.info("картинка", f"сцена {idx + 1}: иллюстрация факта №{idx + 1} ({source_label})")
        # ---- анимация из картинки: оживляем неподвижный кадр (наезд, панорама, блик, пылинки, 2.5D)
        animation = ""
        anim_file: Path | None = None
        if image_path is not None and str(self.cfg.get("animation") or "auto") != "off":
            from . import animations

            animation = animations.pick(seed + idx)
            fps_now = int(self.cfg.get(f"fps_{'shorts' if kind == 'shorts' else 'long'}") or {"shorts": 30, "long": 24}[kind])
            anim_file = sdir / "anim.mp4"
            if not anim_file.is_file():
                from . import visuals as _visuals

                preset_now = str(scene.get("preset") or plan.get("preset") or "calm")
                ok = animations.render(
                    image_path, anim_file, ff=self.ffmpeg, style=animation,
                    dur=total_audio + 1.6, w=w, h=h, fps=fps_now, seed=seed,
                    fill_color=str(_visuals.preset_palette(preset_now).get("c0") or "0x0b1220"),
                )
                if ok:
                    self.bus.info("анимация", f"сцена {idx + 1}: {animations.label(animation)} (из картинки)")
                else:
                    anim_file = None
        meta = {
            "idx": idx,
            "heading": scene.get("heading") or "",
            "text": scene["text"],
            "preset": scene.get("preset") or plan.get("preset") or "calm",
            "visual_mode": "image" if image_path else "procedural",
            "image": str(image_path) if image_path else "",
            "badge": badge,
            "fact_no": idx + 1,
            "source_label": source_label,
            "animation": animation,
            "animation_file": str(anim_file) if anim_file else "",
            "audio_dur": total_audio,
            "cues": cues,
            "dur": 0.0,
            "incomplete": False,
        }
        atomic_write_json(sdir / "scene.json", meta)
        return meta

    @staticmethod
    def _stable_seed(key: str) -> int:
        """Стабильный seed из строки (не зависит от PYTHONHASHSEED)."""
        import zlib

        return int(zlib.crc32(str(key).encode("utf-8")) % 100000)

    @staticmethod
    def _source_label(plan: dict[str, Any]) -> str:
        """Человекочитаемая подпись источника факта (для плашки в кадре)."""
        steam = plan.get("steam") or {}
        if steam:
            name = str(steam.get("title") or "")[:38]
            year = plan.get("steam_year") or steam.get("release_year") or ""
            return f"Steam · {name}" + (f" ({year})" if year else "")
        if plan.get("shots"):
            return "Steam"
        src = str(plan.get("source") or "").lower()
        if "steam" in src:
            return "Steam · каталог"
        if "llm" in src:
            return "открытые источники · ИИ-обзор"
        return "открытые источники"

    @staticmethod
    def _wav_len(path: Path) -> float:
        import wave

        try:
            with wave.open(str(path), "rb") as wf:
                return wf.getnframes() / float(wf.getframerate() or 1)
        except Exception:
            return 0.0

    @staticmethod
    def _concat_wavs(wavs: list[tuple[Path, float]], out: Path, gap: float) -> None:
        """Склеивает WAV-куски одной сцены с паузами (все 22.05 кГц моно 16 бит)."""
        import wave

        rate = 22050
        gap_frames = int(rate * gap)
        with wave.open(str(out), "wb") as wout:
            wout.setnchannels(1)
            wout.setsampwidth(2)
            wout.setframerate(rate)
            for i, (wav, _) in enumerate(wavs):
                if i:
                    wout.writeframes(b"\x00\x00" * gap_frames)
                try:
                    with wave.open(str(wav), "rb") as win:
                        frames = win.readframes(win.getnframes())
                        if win.getframerate() != rate or win.getnchannels() != 1 or win.getsampwidth() != 2:
                            # нестандартный формат — перекодируем через ffmpeg не будем, просто пишем как есть
                            pass
                        wout.writeframes(frames)
                except Exception:
                    continue

    # ------------------------------------------------------------ финализация
    def _stage_finalize(self, plan: dict[str, Any], kind: str, work: Path, rendered: list[dict[str, Any]], video_id: int) -> tuple[Path, Path, Path, float]:
        self._stage("finalize", 92.0, "склейка ролика и обложка")
        seg_paths = [s["dir"] / "seg.mp4" for s in rendered]
        final = work / "final.mp4"
        total_dur = self.renderer.concat(seg_paths, final)
        probe = self.ffmpeg.probe(final)
        out_dir = ensure_dir(self.cfg.out_dir)
        base_name = f"{video_id:04d}_{kind}_{safe_filename(plan['title'], 48)}"
        out_path = out_dir / f"{base_name}.mp4"
        shutil.copyfile(final, out_path)
        thumb_path = out_dir / f"{base_name}.jpg"
        self.renderer.make_thumbnail(final, thumb_path, plan["title"], str(self.cfg.get("channel_name") or ""), kind)
        # SRT с общими таймингами
        srt_cues: list[tuple[float, float, str]] = []
        offset = 0.0
        for s in rendered:
            meta = s["meta"]
            lead = 0.35
            for c in meta.get("cues") or []:
                a = offset + lead + float(c["start"])
                b = offset + lead + float(c["end"])
                srt_cues.append((a, b, str(c.get("text") or "")))
            offset += float(s.get("dur") or meta.get("dur") or 0.0)
        srt_path = out_dir / f"{base_name}.srt"
        self.renderer.write_srt(srt_path, srt_cues)
        self.store.update_video(
            video_id,
            duration_s=round(total_dur, 2),
            path=str(out_path),
            thumb=str(thumb_path),
            srt=str(srt_path),
            title=plan["title"],
            description=plan.get("description") or "",
            meta={
                **(self.store.get_video(video_id) or {}).get("meta", {}),
                "source": plan.get("source"),
                "preset": plan.get("preset"),
                "tags": plan.get("tags") or [],
                "scenes": len(rendered),
                "images": int(sum(1 for s in rendered if (s.get("meta") or {}).get("image"))),
                "badges": int(sum(1 for s in rendered if (s.get("meta") or {}).get("badge"))),
                "animated": int(sum(1 for s in rendered if (s.get("meta") or {}).get("animation_file"))),
            },
        )
        self.bus.ok("сборка", f"видео {human_duration(total_dur)}: {out_path.name} ({probe.get('width')}x{probe.get('height')}, {probe.get('fps')} fps)")
        return out_path, thumb_path, srt_path, total_dur

    # ------------------------------------------------------------ публикация
    def _stage_publish(self, plan: dict[str, Any], kind: str, video_id: int, out_path: Path, thumb_path: Path, total_dur: float) -> None:
        mode = str(self.cfg.get("publish_mode") or "auto")
        self._stage("publish", 94.0, "подготовка к публикации")
        if self.runtime.demo or mode in ("off", "manual"):
            self.store.update_video(video_id, status="rendered")
            self.bus.ok("публикация", f"ролик #{video_id} готов локально (публикация: {mode})")
            return
        status = self.yt.status()
        if not status.get("connected"):
            now = time.time()
            if now - self._yt_warned_at > 1800:
                self._yt_warned_at = now
                self.bus.warn("публикация", "YouTube не подключен — ролики копятся локально (подключите в панели)")
            self.store.update_video(video_id, status="rendered")
            return
        try:
            self._do_upload(self.store.get_video(video_id) or {}, status)
        except Exception as exc:  # noqa: BLE001
            self.bus.err("публикация", f"не удалось загрузить ролик #{video_id}: {exc}")
            meta = (self.store.get_video(video_id) or {}).get("meta") or {}
            meta["upload_attempts"] = int(meta.get("upload_attempts") or 0) + 1
            meta["last_attempt_ts"] = time.time()
            self.store.update_video(video_id, status="upload_failed", error=str(exc)[:500], meta=meta)

    def _do_upload(self, video: dict[str, Any], status: dict[str, Any]) -> None:
        video_id = int(video["id"])
        kind = str(video.get("kind") or "shorts")
        title = str(video.get("title") or "Без названия")
        desc = str(video.get("description") or "")
        if "сгенерирован" not in desc.lower():
            desc += "\n\nСценарий и иллюстрации подготовлены ИИ (youtube-studio)."
        tags = []
        try:
            plan_tags = (self.store.get_video(video_id) or {}).get("meta", {}).get("tags")
            if isinstance(plan_tags, list):
                tags = [str(t) for t in plan_tags]
        except Exception:
            pass
        if not tags:
            tags = ["факты", "наука", "интересное", "shorts" if kind == "shorts" else "документальное"]
        mode = str(self.cfg.get("publish_mode") or "auto")
        publish_at = ""
        if mode == "schedule":
            existing = self.store.list_videos(limit=100, status="scheduled")
            dt = next_publish_slot(self.cfg, kind, existing)
            publish_at = to_yt_time(dt)
        self._stage("publish", 95.0, f"загрузка на YouTube ({'по расписанию' if publish_at else 'сразу'})")
        self.bus.info("публикация", f"загрузка ролика #{video_id} ({human_duration(float(video.get('duration_s') or 0))})…")

        def on_progress(p: float) -> None:
            self._stage("publish", 95.0 + 4.0 * p, f"загрузка {int(p * 100)}%")

        result = self.yt.upload(
            video["path"],
            title=title,
            description=desc,
            tags=tags,
            publish_at=publish_at or None,
            make_public=(mode == "auto"),
            thumb_path=video.get("thumb") or None,
            on_progress=on_progress,
            made_for_kids=bool(self.cfg.get("made_for_kids")),
            category_id=int((video.get("meta") or {}).get("yt_category") or self.cfg.get("youtube_category") or 20),
        )
        meta = video.get("meta") or {}
        meta.update({"yt_id": result["id"], "upload_attempts": 0})
        new_status = "scheduled" if publish_at else "published"
        self.store.update_video(
            video_id,
            status=new_status,
            yt_id=result["id"],
            yt_url=result["url"],
            publish_at=publish_at,
            error="",
            meta=meta,
        )
        self._stage("publish", 100.0, "опубликовано")
        if publish_at:
            self.bus.ok("публикация", f"ролик #{video_id} запланирован на {publish_at}: {result['url']}")
        else:
            self.bus.ok("публикация", f"ролик #{video_id} опубликован: {result['url']}")