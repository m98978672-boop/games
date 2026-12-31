"""Конфигурация: data/config.json + переменные окружения STUDIO_*.

Каждый ключ описан в CONFIG_SPEC — отсюда же строится форма настроек в панели.
"""
from __future__ import annotations

import copy
import os
from pathlib import Path
from typing import Any

from .util import atomic_write_json, ensure_dir, load_env_file, read_json

# key -> описание поля панели
CONFIG_SPEC: dict[str, dict[str, Any]] = {
    "niche": {
        "label": "Тематика канала",
        "type": "text",
        "default": "короткие познавательные факты: космос, океан, история, технологии",
        "help": "О чём канал. ИИ будет предлагать темы и писать сценарии в этом направлении.",
    },
    "channel_name": {
        "label": "Название канала",
        "type": "str",
        "default": "",
        "help": "Необязательно: подпись-водяной знак в углу видео и на обложке.",
    },
    "format": {
        "label": "Формат роликов",
        "type": "select",
        "options": [("both", "Оба (Shorts + длинные)"), ("shorts", "Только Shorts 9:16"), ("long", "Только длинные 16:9")],
        "default": "both",
    },
    "shorts_duration_s": {
        "label": "Длина Shorts, сек",
        "type": "int",
        "min": 20,
        "max": 60,
        "default": 45,
    },
    "long_duration_min": {
        "label": "Длина одного длинного ролика, минут (до 360 = 6 часов)",
        "type": "int",
        "min": 1,
        "max": 360,
        "default": 60,
        "help": "Один ролик может быть до 6 часов (360 минут). Сколько длинных видео делать в день — настройка «Длинных видео в день, часов» (по умолчанию 6).",
    },
    "autonomy": {
        "label": "Автономный режим",
        "type": "bool",
        "default": True,
        "help": "Включено — студия сама делает ролики без остановки (по очереди Shorts и длинные).",
    },
    "publish_mode": {
        "label": "Публикация на YouTube",
        "type": "select",
        "options": [
            ("auto", "Сразу публиковать"),
            ("schedule", "Планировать по слотам"),
            ("manual", "Только рендер (публикация вручную)"),
            ("off", "Публикация выключена"),
        ],
        "default": "auto",
    },
    "slot_shorts": {
        "label": "Слоты Shorts (время через запятую)",
        "type": "str",
        "default": "09:00,13:00,18:00",
        "help": "Местное время компьютера. Для режима «Планировать по слотам».",
    },
    "slot_long": {
        "label": "Слоты длинных роликов",
        "type": "str",
        "default": "18:00",
    },
    "min_gap_min": {
        "label": "Минимальный интервал между публикациями, мин",
        "type": "int",
        "min": 15,
        "max": 1440,
        "default": 120,
    },
    "made_for_kids": {
        "label": "Видео для детей (COPPA)",
        "type": "bool",
        "default": False,
        "help": "YouTube требует честной классификации. По умолчанию — нет.",
    },
    "youtube_category": {
        "label": "Категория YouTube (ID)",
        "type": "int",
        "min": 1,
        "max": 29,
        "default": 20,
        "help": "20 — Игры, 27 — Образование, 28 — Наука и техника, 24 — Развлечения, 22 — Люди и блоги. Для игровых каталогов берётся 20 автоматически.",
    },
    "llm_base_url": {
        "label": "Адрес ИИ (LLM)",
        "type": "str",
        "default": "",
        "help": "Пусто = авто, настраивать ничего не нужно: бесплатный ИИ Pollinations (без ключа), затем локальный Ollama, затем бесплатные API по переменным OPENAI_API_KEY и т.п.",
    },
    "llm_model": {
        "label": "Модель ИИ (LLM)",
        "type": "str",
        "default": "",
        "help": "Пусто = авто: любая установленная модель Ollama. Пример: qwen2.5:7b, llama3.1:8b.",
    },
    "llm_api_key": {
        "label": "Ключ ИИ (если не локальный Ollama)",
        "type": "password",
        "default": "",
        "help": "Необязательно. Для бесплатных OpenAI-совместимых API (Groq, OpenRouter free и т.п.).",
    },
    "tts_engine": {
        "label": "Озвучка (голос)",
        "type": "select",
        "options": [
            ("auto", "Авто (лучший доступный)"),
            ("piper", "Piper — локально, без лимитов"),
            ("edge", "edge-tts — бесплатно онлайн, живые голоса"),
            ("espeak", "espeak-ng — офлайн, робот-голос, без сети"),
            ("none", "Без голоса (немое видео + субтитры)"),
        ],
        "default": "auto",
    },
    "tts_voice": {
        "label": "Голос",
        "type": "str",
        "default": "",
        "help": "Пусто = авто, русский голос. Piper: irina, denis, dmitri, ruslan (качается сам: huggingface → hf-mirror → github, без VPN). edge-tts: ru-RU-SvetlanaNeural, ru-RU-DmitryNeural. espeak-ng: ru.",
    },
    "tts_russian_only": {
        "label": "Озвучка только на русском",
        "type": "bool",
        "default": True,
        "help": "Включено по умолчанию: даже если в настройке «Голос» указан иностранный голос, студия возьмёт русский (Piper irina / edge ru-RU-SvetlanaNeural).",
    },
    "tts_speed": {
        "label": "Скорость речи",
        "type": "float",
        "min": 0.7,
        "max": 1.5,
        "default": 1.0,
    },
    "visual_mode": {
        "label": "Картинка видео",
        "type": "select",
        "options": [
            ("auto", "Авто: ИИ-иллюстрации, иначе процедурные фоны"),
            ("images", "ИИ-иллюстрации (Pollinations, бесплатно без ключа)"),
            ("procedural", "Процедурные анимированные фоны (без интернета)"),
        ],
        "default": "auto",
    },
    "animation": {
        "label": "Анимация картинок",
        "type": "select",
        "options": [
            ("auto", "Да: ИИ оживляет картинки (наезд, панорама, блик, пылинки, 2.5D)"),
            ("off", "Нет: статичные кадры"),
        ],
        "default": "auto",
    },
    "sponsor_enabled": {
        "label": "Спонсорский блок в описании",
        "type": "bool",
        "default": False,
        "help": "Включено — в описание каждого ролика добавляется блок «Реклама. …» с вашим текстом (пометка рекламы обязательна: так требуют правила YouTube и закон о рекламе).",
    },
    "sponsor_text": {
        "label": "Текст спонсора / партнёрская ссылка",
        "type": "text",
        "default": "",
        "help": "Например: «Спонсор выпуска — <название>, промокод <код>, ссылка в описании». Скрытая реклама не делается — только с явной пометкой.",
    },
    "music": {
        "label": "Фоновая музыка",
        "type": "select",
        "options": [("on", "Включена (процедурный эмбиент)"), ("off", "Выключена")],
        "default": "on",
    },
    "music_volume": {
        "label": "Громкость музыки (0–0.4)",
        "type": "float",
        "min": 0.0,
        "max": 0.4,
        "default": 0.12,
    },
    "workers": {
        "label": "Потоков рендера (0 = авто)",
        "type": "int",
        "min": 0,
        "max": 16,
        "default": 0,
    },
    "max_disk_gb": {
        "label": "Минимум свободного места на диске, ГБ",
        "type": "int",
        "min": 1,
        "max": 500,
        "default": 10,
        "help": "Когда свободного места меньше — студия ждёт и пишет в лог. Для 6-часовых роликов держи хотя бы 15–20 ГБ.",
    },
    "keep_last_n": {
        "label": "Сколько готовых роликов хранить",
        "type": "int",
        "min": 1,
        "max": 100,
        "default": 12,
        "help": "Более старые локальные файлы удаляются (записи в истории остаются).",
    },
    "crf": {
        "label": "Качество видео (CRF, меньше = лучше)",
        "type": "int",
        "min": 18,
        "max": 32,
        "default": 23,
    },
    "fps_shorts": {
        "label": "FPS для Shorts",
        "type": "select",
        "options": [("30", "30"), ("24", "24")],
        "default": "30",
    },
    "fps_long": {
        "label": "FPS для длинных роликов",
        "type": "select",
        "options": [("24", "24"), ("30", "30")],
        "default": "24",
        "help": "24 fps заметно ускоряет рендер длинных видео.",
    },
    "panel_port": {
        "label": "Порт панели",
        "type": "int",
        "min": 1024,
        "max": 65535,
        "default": 8780,
    },
    "youtube_client_secrets": {
        "label": "Файл OAuth-клиента Google (client_secret.json)",
        "type": "str",
        "default": "",
        "help": "Пусто = client_secret.json рядом с проектом youtube-studio. Создаётся бесплатно в Google Cloud Console.",
    },
    "yt_token_file": {
        "label": "Файл токена YouTube",
        "type": "str",
        "default": "",
        "help": "Пусто = data/yt_token.json. Если пусто и файла нет — студия попробует взять токен из youtube-bot/data/token.json.",
    },
    "catalog": {
        "label": "Каталог (какие видео делает канал)",
        "type": "str",
        "default": "video_reviews.games",
        "help": "Путь в каталоге: Видеообзоры → Игры (по умолчанию), Новости → Игры, Топы → Игры, Познавательное → Космос… Выбирается на вкладке «Каталоги».",
    },
    "daily_long_hours": {
        "label": "Длинных видео в день, часов (минимум — сколько захочешь)",
        "type": "float",
        "min": 0,
        "max": 24,
        "default": 6.0,
        "help": "По умолчанию 6 часов длинных видео в день (один длинный ролик длиной long_duration_min). Ставь больше — сделает больше; 0 — длинные не делаются.",
    },
    "llm_allow_free": {
        "label": "Бесплатный ИИ без ключа и настройки (Pollinations)",
        "type": "bool",
        "default": True,
        "help": "Включено по умолчанию: ИИ для сценариев и ответов работает сам, без ключей, регистрации и настройки. Если недоступен — студия берёт локальный Ollama или офлайн-шаблоны.",
    },
    "comments_enabled": {
        "label": "Читать комментарии на YouTube",
        "type": "bool",
        "default": True,
        "help": "Проверяет комментарии под роликами канала и показывает их на вкладке «Комментарии».",
    },
    "comments_reply": {
        "label": "Автоматически отвечать на комментарии",
        "type": "bool",
        "default": True,
        "help": "Отвечает от имени канала коротким вежливым текстом (ИИ или шаблон). Спам и ссылки пропускает.",
    },
    "comments_reply_tone": {
        "label": "Тон ответов на комментарии",
        "type": "str",
        "default": "дружелюбно, коротко, по делу",
        "help": "Например: «дружелюбно и с юмором» или «строго и по делу».",
    },
    "comments_check_min": {
        "label": "Как часто проверять комментарии, минут",
        "type": "int",
        "min": 5,
        "max": 720,
        "default": 30,
    },
    "comments_max_replies_per_run": {
        "label": "Максимум ответов за один заход",
        "type": "int",
        "min": 1,
        "max": 50,
        "default": 10,
        "help": "Защита от спама со стороны канала: не больше N ответов за одну проверку.",
    },
    "comments_max_fetch": {
        "label": "Сколько комментариев читать за заход",
        "type": "int",
        "min": 10,
        "max": 200,
        "default": 60,
    },
}

# Алиасы переменных окружения (помимо STUDIO_<KEY>)
_ENV_ALIASES: dict[str, list[str]] = {
    "llm_base_url": ["OPENAI_BASE_URL", "OPENROUTER_BASE_URL", "OLLAMA_HOST", "STUDIO_LLM_URL"],
    "llm_api_key": ["OPENAI_API_KEY", "OPENROUTER_API_KEY", "GROQ_API_KEY"],
    "llm_model": ["OPENAI_MODEL", "OPENROUTER_MODEL", "STUDIO_LLM_MODEL"],
    "tts_voice": ["PIPER_VOICE", "EDGE_VOICE"],
}


def _coerce(key: str, value: Any) -> Any:
    spec = CONFIG_SPEC[key]
    typ = spec["type"]
    if typ == "bool":
        if isinstance(value, bool):
            return value
        return str(value).strip().lower() in ("1", "true", "yes", "on", "да")
    if typ == "int":
        try:
            num = int(float(value))
        except (TypeError, ValueError):
            return spec["default"]
        return max(spec.get("min", num), min(spec.get("max", num), num))
    if typ == "float":
        try:
            num = float(value)
        except (TypeError, ValueError):
            return spec["default"]
        return max(spec.get("min", num), min(spec.get("max", num), num))
    if typ == "select":
        allowed = [opt[0] for opt in spec["options"]]
        return value if value in allowed else spec["default"]
    if value is None:
        return spec["default"]
    return str(value).strip()


class Config:
    def __init__(self, data_dir: str | os.PathLike):
        self.data_dir = Path(data_dir)
        self.path = self.data_dir / "config.json"
        self.data: dict[str, Any] = {}
        self.reload()

    # ------------------------------------------------------------ загрузка
    def reload(self) -> None:
        ensure_dir(self.data_dir)
        saved = read_json(self.path, {}) or {}
        data = {k: copy.deepcopy(spec["default"]) for k, spec in CONFIG_SPEC.items()}
        if isinstance(saved, dict):
            for k, v in saved.items():
                if k in CONFIG_SPEC:
                    data[k] = _coerce(k, v)
        # Окружение: STUDIO_<KEY> и алиасы
        env_overrides: dict[str, Any] = {}
        for key in CONFIG_SPEC:
            env_name = f"STUDIO_{key.upper()}"
            if env_name in os.environ:
                env_overrides[key] = os.environ[env_name]
        for key, aliases in _ENV_ALIASES.items():
            if key in env_overrides:
                continue
            for alias in aliases:
                if os.environ.get(alias, "").strip():
                    env_overrides[key] = os.environ[alias]
                    break
        for k, v in env_overrides.items():
            data[k] = _coerce(k, v)
        self.data = data

    def save(self) -> None:
        atomic_write_json(self.path, {k: self.data.get(k) for k in CONFIG_SPEC})

    # ------------------------------------------------------------ доступ
    def get(self, key: str, default: Any = None) -> Any:
        if key in self.data:
            return self.data[key]
        if key in CONFIG_SPEC:
            return CONFIG_SPEC[key]["default"]
        return default

    def set(self, key: str, value: Any) -> None:
        if key not in CONFIG_SPEC:
            raise KeyError(f"Неизвестная настройка: {key}")
        self.data[key] = _coerce(key, value)

    def update(self, values: dict[str, Any]) -> None:
        for k, v in values.items():
            if k in CONFIG_SPEC:
                self.data[k] = _coerce(k, v)

    def snapshot(self, hide_secrets: bool = True) -> dict[str, Any]:
        out = {}
        for k, spec in CONFIG_SPEC.items():
            value = self.data.get(k, spec["default"])
            if hide_secrets and spec["type"] == "password":
                value = "***" if value else ""
            out[k] = value
        return out

    def public_metadata(self) -> dict[str, Any]:
        """Метаданные для формы настроек в панели (без значений-секретов)."""
        fields = []
        for k, spec in CONFIG_SPEC.items():
            fields.append(
                {
                    "key": k,
                    "label": spec["label"],
                    "type": spec["type"],
                    "options": [{"value": v, "label": l} for v, l in spec.get("options", [])],
                    "min": spec.get("min"),
                    "max": spec.get("max"),
                    "help": spec.get("help", ""),
                    "value": self.snapshot(hide_secrets=True).get(k),
                }
            )
        return {"fields": fields}

    # ------------------------------------------------------------ пути
    @property
    def out_dir(self) -> Path:
        return ensure_dir(self.data_dir / "videos")

    @property
    def work_dir(self) -> Path:
        return ensure_dir(self.data_dir / "work")

    @property
    def image_dir(self) -> Path:
        return ensure_dir(self.data_dir / "images")

    @property
    def tts_dir(self) -> Path:
        return ensure_dir(self.data_dir / "tts")

    @property
    def fonts_dir(self) -> Path:
        return ensure_dir(self.data_dir / "fonts")

    @property
    def db_path(self) -> Path:
        return self.data_dir / "studio.db"

    @property
    def token_file(self) -> Path:
        return self.data_dir / "panel_token.txt"

    @property
    def pid_file(self) -> Path:
        return self.data_dir / "studio.pid"

    @property
    def stop_file(self) -> Path:
        return self.data_dir / "stop.request"

    @property
    def yt_token_path(self) -> Path:
        custom = str(self.get("yt_token_file") or "").strip()
        if custom:
            return Path(custom).expanduser()
        return self.data_dir / "yt_token.json"

    @property
    def yt_client_secrets_path(self) -> Path:
        custom = str(self.get("youtube_client_secrets") or "").strip()
        if custom:
            return Path(custom).expanduser()
        # По умолчанию: рядом с проектом, затем данные студии
        project_root = Path(__file__).resolve().parent.parent
        for cand in (project_root / "client_secret.json", self.data_dir / "client_secret.json"):
            if cand.is_file():
                return cand
        return project_root / "client_secret.json"

    def slot_times(self, kind: str) -> list[tuple[int, int]]:
        """Слоты публикации как [(час, минута), ...] по типу ролика."""
        raw = self.get("slot_shorts" if kind == "shorts" else "slot_long")
        out: list[tuple[int, int]] = []
        for part in str(raw or "").replace(";", ",").split(","):
            part = part.strip()
            if not part:
                continue
            try:
                h, m = part.split(":")[:2]
                hh, mm = int(h), int(m)
                if 0 <= hh < 24 and 0 <= mm < 60:
                    out.append((hh, mm))
            except (ValueError, TypeError):
                continue
        return out or [(18, 0)]