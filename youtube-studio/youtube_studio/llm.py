"""LLM-клиент: бесплатный ИИ без ключа и настройки, локальный Ollama, любой
OpenAI-совместимый API или офлайн-шаблоны. Никаких платных подписок.

Порядок автоопределения (ничего настраивать не нужно):
  1. STUDIO_LLM_BASE_URL / config llm_base_url — если адрес задан явно
  2. Локальный Ollama http://127.0.0.1:11434 (или OLLAMA_HOST)
  3. Бесплатный ИИ Pollinations без ключа и регистрации (llm_allow_free)
  4. Бесплатный API по ключу в окружении (OPENAI_API_KEY / GROQ_API_KEY / OPENROUTER_API_KEY)
  5. Шаблоны (templates.py) — работает вообще без ИИ и интернета
"""
from __future__ import annotations

import zlib

import json
import os
import re
import random
import socket
import urllib.error
import urllib.request
from typing import Any

from . import templates
from .config import Config

POLLINATIONS_BASE = "https://text.pollinations.ai/openai"
POLLINATIONS_MODELS_URL = "https://text.pollinations.ai/models"

OLLAMA_PREFERRED_MODELS = [
    "qwen2.5:7b", "qwen2.5:3b", "qwen3:8b", "llama3.1:8b", "llama3.2:3b",
    "mistral:7b", "gemma2:9b", "phi3:14b", "yi:9b",
]

PART_CHARS = {"long": 4500, "shorts": 700}
MIN_SCENE_CHARS = 45

_SYSTEM_PROMPT = (
    "Ты — опытный сценарист познавательных YouTube-роликов на русском языке. "
    "Пишешь живой, понятный, интересный текст без канцелярита, без эмодзи, без списков и без markdown. "
    "Отвечаешь СТРОГО одним JSON-объектом без пояснений вокруг."
)

_PLAN_SCHEMA = """{
  "title": "цепляющий заголовок до 90 символов",
  "description": "описание видео, 2-4 предложения",
  "tags": ["8-12 тегов"],
  "visual_base": "английское описание стиля иллюстраций, 4-8 слов",
  "preset": "одно из: cosmos|ocean|forest|neon|sunset|calm|fire|mono",
  "hook": "первая фраза-крючок"
}"""

_SCENES_SCHEMA = """{
  "summary": "краткое резюме этой части для продолжения следующей части",
  "scenes": [
    {
      "heading": "короткий заголовок сцены до 40 символов",
      "text": "текст озвучки 2-4 предложения, 300-450 символов",
      "visual": "английское описание иллюстрации для генерации картинки",
      "preset": "одно из: cosmos|ocean|forest|neon|sunset|calm|fire|mono"
    }
  ]
}"""


class LLMError(RuntimeError):
    pass


def _http_json(
    url: str,
    payload: dict[str, Any] | None = None,
    *,
    headers: dict[str, str] | None = None,
    timeout: float = 30.0,
) -> Any:
    data = json.dumps(payload).encode("utf-8") if payload is not None else None
    req = urllib.request.Request(
        url,
        data=data,
        method="POST" if data is not None else "GET",
        headers={"User-Agent": "youtube-studio/1.0", **(headers or {})},
    )
    if data is not None:
        req.add_header("Content-Type", "application/json")
    try:
        with urllib.request.urlopen(req, timeout=timeout) as resp:
            body = resp.read().decode("utf-8", errors="replace")
    except urllib.error.HTTPError as exc:
        detail = ""
        try:
            detail = exc.read().decode("utf-8", errors="replace")[:300]
        except Exception:
            pass
        raise LLMError(f"HTTP {exc.code}: {detail or exc.reason}") from exc
    except (urllib.error.URLError, socket.timeout, TimeoutError) as exc:
        raise LLMError(f"сеть недоступна: {exc}") from exc
    if not body:
        return {}
    try:
        return json.loads(body)
    except json.JSONDecodeError as exc:
        raise LLMError("ответ не JSON") from exc


def _ollama_models(base: str) -> list[str]:
    base = base.rstrip("/")
    try:
        data = _http_json(f"{base}/api/tags", timeout=4)
    except LLMError:
        return []
    models = data.get("models") if isinstance(data, dict) else None
    out: list[str] = []
    for m in models or []:
        name = m.get("name") or m.get("model")
        if name:
            out.append(str(name))
    return out


def _openai_models(base: str, api_key: str) -> list[str]:
    base = base.rstrip("/")
    if not base.endswith("/v1") and "/v1/" not in base:
        base = base + "/v1"
    try:
        data = _http_json(f"{base}/models", headers={"Authorization": f"Bearer {api_key}"}, timeout=6)
    except LLMError:
        return []
    out = []
    for m in (data.get("data") or []):
        if isinstance(m, dict) and m.get("id"):
            out.append(str(m["id"]))
    return out


def _pollinations_models() -> list[str]:
    """Список бесплатных моделей Pollinations (без ключа). [] если сервис недоступен."""
    try:
        request = urllib.request.Request(POLLINATIONS_MODELS_URL, headers={"User-Agent": "youtube-studio/1.0"})
        with urllib.request.urlopen(request, timeout=12) as resp:
            data = json.loads(resp.read().decode("utf-8", errors="replace"))
    except Exception:  # noqa: BLE001
        return []
    names: list[str] = []
    if isinstance(data, list):
        for item in data:
            if isinstance(item, str) and item.strip():
                names.append(item.strip())
            elif isinstance(item, dict) and item.get("name"):
                names.append(str(item["name"]).strip())
    return names


def _pick_pollinations_model(preferred: str, available: list[str]) -> str:
    if preferred and preferred in available:
        return preferred
    for want in ("openai-fast", "openai", "openai-large", "openai-audio", "mistral", "qwen-coder"):
        for m in available:
            if m == want or m.startswith(want + ":"):
                return m
    return available[0]


class LLM:
    def __init__(self, cfg: Config, data_dir: str | os.PathLike | None = None, offline: bool = False):
        self.cfg = cfg
        self.data_dir = data_dir
        self.offline = bool(offline)   # демо/тесты: не трогаем сеть, сразу шаблоны
        self.backend = "template"      # ollama | openai | template
        self.base_url = ""
        self.model = ""
        self.api_key = ""
        self.detail = ""
        self.detect()

    # ------------------------------------------------------------ детект
    def detect(self) -> dict[str, Any]:
        cfg = self.cfg
        if self.offline:
            self.backend = "template"
            self.base_url = ""
            self.model = ""
            self.api_key = ""
            self.detail = "офлайн-режим (демо/тесты): работает шаблонный генератор"
            return self.info()
        base = str(cfg.get("llm_base_url") or "").strip()
        model = str(cfg.get("llm_model") or "").strip()
        key = str(cfg.get("llm_api_key") or "").strip()

        # 1) Явно заданный адрес
        if base:
            self._try_endpoint(base, model, key)
            if self.backend != "template":
                return self.info()
            self.detail = f"адрес {base} недоступен"
            return self.info()

        # 2) Локальный Ollama
        ollama_host = os.getenv("OLLAMA_HOST", "").strip()
        for candidate in ([ollama_host] if ollama_host else []) + ["http://127.0.0.1:11434", "http://localhost:11434"]:
            self._try_endpoint(candidate, model, "")
            if self.backend != "template":
                return self.info()
        self.detail = "локальный Ollama не запущен"

        # 2b) Бесплатный ИИ без ключа и без настройки — Pollinations
        if bool(cfg.get("llm_allow_free")):
            if self._try_pollinations(model):
                return self.info()
            self.detail = "бесплатный ИИ без ключа недоступен"

        # 3) Бесплатные/любой OpenAI-совместимый API по ключу в окружении
        free_sources = [
            ("GROQ_API_KEY", "https://api.groq.com/openai/v1", "llama-3.3-70b-versatile"),
            ("OPENROUTER_API_KEY", "https://openrouter.ai/api/v1", ""),
            ("OPENAI_API_KEY", "https://api.openai.com/v1", "gpt-4o-mini"),
        ]
        for env_name, url, default_model in free_sources:
            env_key = os.getenv(env_name, "").strip()
            if not env_key:
                continue
            use_key = key or env_key
            use_model = model or default_model
            self._try_endpoint(url, use_model, use_key)
            if self.backend != "template":
                self.detail = f"API {env_name} (бесплатный тариф / свой ключ)"
                return self.info()
        self.detail = "ИИ-сервис не найден — работает офлайн-шаблонный генератор"
        return self.info()

    def _try_endpoint(self, base: str, model: str, key: str) -> None:
        base = base.strip()
        if "://" not in base:
            base = "http://" + base
        # Сначала пробуем как Ollama
        models = _ollama_models(base)
        if models:
            self.backend = "ollama"
            self.base_url = base.rstrip("/")
            self.api_key = ""
            self.model = self._pick_model(model, models)
            self.detail = f"локальная Ollama, модель {self.model}"
            return
        # Затем как OpenAI-совместимый
        if key:
            models = _openai_models(base, key)
            if models:
                self.backend = "openai"
                self.base_url = base.rstrip("/")
                if not self.base_url.endswith("/v1") and "/v1/" not in self.base_url and "/openai" not in self.base_url:
                    self.base_url += "/v1"
                self.api_key = key
                self.model = self._pick_model(model, models)
                self.detail = f"OpenAI-совместимый API, модель {self.model}"
                return
            # Некоторые API не отдают /models, но работают по чату — доверяем ключу и адресу
            if model or key:
                self.backend = "openai"
                self.base_url = base.rstrip("/")
                if not self.base_url.endswith("/v1") and "/v1/" not in self.base_url and "/openai" not in self.base_url:
                    self.base_url += "/v1"
                self.api_key = key
                self.model = model or "default"
                self.detail = f"OpenAI-совместимый API, модель {self.model}"

    def _try_pollinations(self, preferred: str = "") -> bool:
        """Бесплатный ИИ без ключа: Pollinations (text.pollinations.ai)."""
        models = _pollinations_models()
        if not models:
            return False
        model = _pick_pollinations_model(preferred or "", models)
        self.backend = "openai"
        self.base_url = POLLINATIONS_BASE
        self.api_key = ""
        self.model = model
        # быстрая проверка, что чат правда отвечает
        try:
            self.chat([{"role": "user", "content": "Ответь одним словом: ок"}], temperature=0.0, timeout=30, json_mode=False)
        except Exception as exc:  # noqa: BLE001
            self.backend = "template"
            self.detail = f"Pollinations недоступен ({exc.__class__.__name__})"
            return False
        self.detail = f"бесплатный ИИ Pollinations без ключа (модель {model})"
        return True

    @staticmethod
    def _pick_model(preferred: str, available: list[str]) -> str:
        if preferred:
            for m in available:
                if m == preferred or m.startswith(preferred.split(":")[0]):
                    return m
            return preferred
        low = [m.lower() for m in available]
        for want in OLLAMA_PREFERRED_MODELS:
            for i, m in enumerate(low):
                if m == want or m.startswith(want.split(":")[0] + ":") or want.startswith(m.split(":")[0]):
                    return available[i]
        return available[0]

    def info(self) -> dict[str, Any]:
        return {
            "backend": self.backend,
            "ready": self.backend != "template",
            "base_url": self.base_url,
            "model": self.model,
            "detail": self.detail,
        }

    # ------------------------------------------------------------ чат
    def chat(self, messages: list[dict[str, str]], *, temperature: float = 0.7, timeout: float = 600.0, json_mode: bool = True) -> str:
        if self.backend == "template":
            raise LLMError("работает офлайн-шаблонный генератор")
        if self.backend == "ollama":
            payload: dict[str, Any] = {
                "model": self.model,
                "messages": messages,
                "stream": False,
                "options": {"temperature": temperature},
            }
            if json_mode:
                payload["format"] = "json"
            data = _http_json(f"{self.base_url}/api/chat", payload, timeout=timeout)
            content = ((data or {}).get("message") or {}).get("content")
            if not content:
                raise LLMError("пустой ответ модели")
            return str(content)
        # OpenAI-совместимый
        payload = {
            "model": self.model,
            "messages": messages,
            "temperature": temperature,
            "stream": False,
        }
        if json_mode:
            payload["response_format"] = {"type": "json_object"}
        headers = {"Authorization": f"Bearer {self.api_key}"} if self.api_key else {}
        try:
            data = _http_json(f"{self.base_url}/chat/completions", payload, headers=headers, timeout=timeout)
        except LLMError:
            # Некоторые провайдеры не понимают response_format — пробуем ещё раз без него
            payload.pop("response_format", None)
            data = _http_json(f"{self.base_url}/chat/completions", payload, headers=headers, timeout=timeout)
        choices = (data or {}).get("choices") or []
        if not choices:
            raise LLMError("пустой ответ API")
        content = (choices[0].get("message") or {}).get("content") or ""
        if not content:
            raise LLMError("пустой контент ответа")
        return str(content)

    # ------------------------------------------------------------ JSON
    @staticmethod
    def extract_json(text: str) -> Any:
        raw = text.strip()
        # Убираем ```json ... ```
        fenced = re.search(r"```(?:json)?\s*(.*?)```", raw, flags=re.S)
        if fenced:
            raw = fenced.group(1).strip()
        try:
            return json.loads(raw)
        except json.JSONDecodeError:
            pass
        # Ищем самый внешний сбалансированный объект/массив
        start = None
        for i, ch in enumerate(raw):
            if ch in "{[":
                start = i
                break
        if start is None:
            raise LLMError("в ответе нет JSON")
        stack: list[str] = []
        in_str = False
        esc = False
        for i in range(start, len(raw)):
            ch = raw[i]
            if in_str:
                if esc:
                    esc = False
                elif ch == "\\":
                    esc = True
                elif ch == '"':
                    in_str = False
                continue
            if ch == '"':
                in_str = True
            elif ch in "{[":
                stack.append(ch)
            elif ch in "}]":
                if not stack:
                    break
                stack.pop()
                if not stack:
                    candidate = raw[start : i + 1]
                    candidate = re.sub(r",\s*([}\]])", r"\1", candidate)  # висячие запятые
                    return json.loads(candidate)
        raise LLMError("не удалось разобрать JSON из ответа")

    # ------------------------------------------------------------ генерация плана
    def make_plan(
        self,
        kind: str,
        used_topics: list[str],
        rng: random.Random,
        niche: str = "",
        context: list[str] | None = None,
    ) -> dict[str, Any]:
        cfg = self.cfg
        niche = str(niche or cfg.get("niche") or "")
        if self.backend != "template":
            facts = "\n".join("- " + str(line) for line in (context or [])[:20])
            messages = [
                {"role": "system", "content": _SYSTEM_PROMPT},
                {
                    "role": "user",
                    "content": (
                        f"Тематика канала: {niche}\n"
                        f"Формат ролика: {'короткий вертикальный Shorts' if kind == 'shorts' else 'длинный горизонтальный выпуск'}.\n"
                        + (f"Факты, которые можно использовать (не выдумывай сверх них):\n{facts}\n" if facts else "")
                        + f"Уже использованные темы (не повторяй): {', '.join(used_topics[-30:]) or 'нет'}.\n"
                        f"Придумай одну свежую тему выпуска и верни JSON строго по схеме:\n{_PLAN_SCHEMA}"
                    ),
                },
            ]
            try:
                data = self.extract_json(self.chat(messages, temperature=0.9))
                plan = self._normalize_plan(data, kind, rng)
                plan["source"] = f"llm:{self.model}"
                return plan
            except Exception as exc:  # noqa: BLE001 — откат на шаблоны
                self.detail = f"ошибка ИИ: {exc}; используется шаблон"
        plan = templates.plan_template(kind, rng, used_topics)
        plan["source"] = "templates"
        return plan

    @staticmethod
    def _normalize_plan(data: Any, kind: str, rng: random.Random) -> dict[str, Any]:
        if not isinstance(data, dict):
            raise LLMError("план не объект")
        title = str(data.get("title") or "").strip()
        if not (8 <= len(title) <= 110):
            raise LLMError("плохой заголовок")
        desc = str(data.get("description") or "").strip()
        if len(desc) < 20:
            raise LLMError("плохое описание")
        tags = [str(t).strip().lower()[:40] for t in (data.get("tags") or []) if str(t).strip()][:12]
        if len(tags) < 3:
            raise LLMError("мало тегов")
        preset = str(data.get("preset") or "calm").strip().lower()
        if preset not in ("cosmos", "ocean", "forest", "neon", "sunset", "calm", "fire", "mono"):
            preset = "calm"
        return {
            "kind": kind,
            "topic_key": templates.rng_for(title).choice(["llm-" + str(zlib.crc32(title.encode("utf-8")) % 9973)]),
            "title": title,
            "description": desc,
            "tags": tags,
            "visual_base": str(data.get("visual_base") or "cinematic science illustration, dramatic lighting").strip()[:120],
            "preset": preset,
            "hook": str(data.get("hook") or "").strip()[:200],
            "facts": [],
            "topic_name": title[:60],
            "source": "llm",
        }

    # ------------------------------------------------------------ генерация сцен
    def make_scenes(
        self,
        plan: dict[str, Any],
        part_index: int,
        prev_summary: str,
        target_chars: int,
        kind: str,
        rng: random.Random,
        context: list[str] | None = None,
    ) -> dict[str, Any]:
        cfg = self.cfg
        niche = str(plan.get("niche") or cfg.get("niche") or "")
        if self.backend != "template":
            facts = "\n".join("- " + str(line) for line in (context if context is not None else plan.get("context") or [])[:24])
            messages = [
                {"role": "system", "content": _SYSTEM_PROMPT},
                {
                    "role": "user",
                    "content": (
                        f"Тема выпуска: {plan.get('title')}\n"
                        f"Тематика канала: {niche}\n"
                        + (f"Факты об объекте (используй только их, ничего не выдумывай):\n{facts}\n" if facts else "")
                        + (
                            f"Часть №{part_index + 1}. {'Это первая часть.' if part_index == 0 else 'Продолжай с того места, где остановилась предыдущая часть.'}\n"
                        )
                        + (f"Краткое резюме предыдущей части: {prev_summary}\n" if prev_summary else "")
                        + f"Объём текста озвучки: примерно {target_chars} символов (не больше {int(target_chars * 1.15)}).\n"
                        f"Стиль картинок: {plan.get('visual_base', '')}.\n"
                        f"Верни JSON строго по схеме (5-12 сцен, каждая 300-450 символов текста):\n{_SCENES_SCHEMA}"
                    ),
                },
            ]
            try:
                data = self.extract_json(self.chat(messages, temperature=0.85))
                scenes = self._normalize_scenes(data, kind, target_chars)
                summary = str((data or {}).get("summary") or "").strip()[:600]
                return {"summary": summary, "scenes": scenes, "source": f"llm:{self.model}"}
            except Exception as exc:  # noqa: BLE001
                self.detail = f"ошибка ИИ: {exc}; используется шаблон"
        if str(plan.get("topic_key") or "").startswith("steam:"):
            result = templates.scenes_review(plan, part_index, target_chars, rng, kind)
        elif str(plan.get("topic_key") or "").startswith("custom:"):
            result = templates.scenes_about(plan, part_index, target_chars, rng, kind)
        else:
            result = templates.scenes_template(plan, part_index, target_chars, rng, kind)
        result["source"] = "templates"
        return result

    @staticmethod
    def _normalize_scenes(data: Any, kind: str, target_chars: int) -> list[dict[str, Any]]:
        if not isinstance(data, dict):
            raise LLMError("сцены не объект")
        raw_scenes = data.get("scenes")
        if not isinstance(raw_scenes, list) or len(raw_scenes) < 2:
            raise LLMError("слишком мало сцен")
        out: list[dict[str, Any]] = []
        total = 0
        for i, raw in enumerate(raw_scenes[:40]):
            if not isinstance(raw, dict):
                continue
            text = str(raw.get("text") or "").strip()
            text = re.sub(r"[*_#`>]+", "", text)
            text = re.sub(r"\s+", " ", text)
            if len(text) < MIN_SCENE_CHARS:
                continue
            if kind == "shorts":
                text = text[:260]
            else:
                text = text[:700]
            heading = str(raw.get("heading") or f"Сцена {i + 1}").strip()[:60] or f"Сцена {i + 1}"
            visual = str(raw.get("visual") or "").strip()[:200] or "cinematic science illustration"
            preset = str(raw.get("preset") or "calm").strip().lower()
            if preset not in ("cosmos", "ocean", "forest", "neon", "sunset", "calm", "fire", "mono"):
                preset = "calm"
            out.append({"heading": heading, "text": text, "visual": visual, "preset": preset})
            total += len(text)
        if len(out) < 2 or total < target_chars * 0.45:
            raise LLMError("ответ ИИ слишком короткий")
        # Если сильно длиннее — обрезаем хвост по сценам
        if total > target_chars * 1.35:
            trimmed: list[dict[str, Any]] = []
            acc = 0
            for sc in out:
                if acc >= target_chars * 1.15:
                    break
                trimmed.append(sc)
                acc += len(sc["text"])
            if len(trimmed) >= 2:
                out = trimmed
        return out

    # ------------------------------------------------------------ ответы на комментарии
    def reply_to_comment(self, comment: str, tone: str = "", video_title: str = "") -> str:
        """Короткий вежливый ответ на комментарий зрителя (ИИ, а без ИИ — шаблон)."""
        text = str(comment or "").strip()[:800]
        if self.backend != "template":
            messages = [
                {
                    "role": "system",
                    "content": (
                        "Ты — автор YouTube-канала и вежливый комментатор. Отвечай на комментарии зрителей "
                        "на русском языке: 1-3 предложения, по-доброму, по делу, без эмодзи, без ссылок, без рекламы. "
                        'Отвечай СТРОГО JSON: {"reply": "текст ответа"}'
                    ),
                },
                {
                    "role": "user",
                    "content": (
                        f"Видео: {video_title or 'выпуск канала'}\n"
                        f"Тон ответа: {tone or 'дружелюбно, коротко'}\n"
                        f"Комментарий зрителя: {text}\n"
                        "Напиши ответ на этот комментарий."
                    ),
                },
            ]
            try:
                data = self.extract_json(self.chat(messages, temperature=0.6, timeout=60, json_mode=True))
                reply = str((data or {}).get("reply") or "").strip() if isinstance(data, dict) else ""
                reply = templates.clean_reply(reply)
                if 5 <= len(reply) <= 400:
                    return reply
            except Exception:  # noqa: BLE001 — молча откатываемся на шаблон
                pass
        return templates.reply_template(text, tone)
