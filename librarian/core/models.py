"""Несколько нейросетей под разные задачи: реестр «работников» и роутер.

Агент — это не одна модель, а бригада:

    чат / память      → локальная быстрая модель (без интернета, без денег)
    код               → локальная, при нехватке — облачная coder-модель
    глубокие задачи   → облачная «долгая» модель (по ключу пользователя)
    картинки (vision) → только облако: локально такое не помещается в 2 ГБ

Роутер решает, кто отвечает:
  1. задача (chat / code / reasoning / vision / memory);
  2. что вообще доступно: стоит ли локальная модель, есть ли ключ и URL у облачной;
  3. температура: локальные модели не запускаются в «жару», тяжёлое уходит в облако;
  4. запасной вариант: если модель не ответила — следующая в цепочке, в конце демо-разум.
"""

from __future__ import annotations

import re
import time
from dataclasses import asdict, dataclass, field
from typing import Any, Callable

from .llm import LLMClient

TASKS = ("chat", "code", "reasoning", "vision", "memory")
TIERS = ("fast", "balanced", "deep")

# какие задачи считаем «тяжёлыми»: в жару их лучше отдавать в облако
HEAVY_TASKS = ("reasoning", "code", "vision")

CODE_HINTS = (
    r"(?i)\b(код|программ|функци|класс|баг|ошибк|скрипт|python|javascript|typescript|rust|golang|c\+\+|sql|regex|api|json|git|docker)\b",
    r"(?i)(def |class |import |function |const |=>|</?[a-z]+>)",
    r"(?i)(не работает|падает|исправ|напиши.*(функц|класс|скрипт))",
)
REASONING_HINTS = (
    r"(?i)(подумай|проанализируй|сравни|стратег|план|почему|докажи|объясни подробно|разбер|спроект|оцени|риски)",
    r"(?i)(пошагово|логик|архитектур|оптимиз|исследуй)",
)
VISION_HINTS = (
    r"(?i)(скриншот|картинк|изображени|фото|нарисуй|что на картинке|распознай)",
)
MEMORY_HINTS = (
    r"(?i)(запомни|вспомни|что ты знаешь|найди в памяти|забудь|что известно)",
)


@dataclass
class ModelSpec:
    """Один «работник»: локальный процесс, облачный API или демо-разум."""

    id: str
    title: str
    tasks: list[str] = field(default_factory=lambda: ["chat"])
    provider: str = "local"  # local | cloud | demo
    url: str = ""
    model: str = ""
    api_key: str = ""
    tier: str = "balanced"
    max_tokens: int = 800
    timeout_s: float = 45.0
    enabled: bool = True
    note: str = ""
    # служебное, не сохраняется в конфиг
    last_ms: int = 0
    last_used_at: float = 0.0
    last_error: str = ""

    def to_dict(self, hide_secrets: bool = True) -> dict:
        data = asdict(self)
        if hide_secrets:
            data["api_key"] = "••••" + self.api_key[-4:] if self.api_key else ""
            data["api_key_set"] = bool(self.api_key)
        return data

    @classmethod
    def from_dict(cls, raw: dict) -> "ModelSpec":
        known = set(cls.__dataclass_fields__.keys())
        data = {k: v for k, v in raw.items() if k in known and k not in (
            "last_ms", "last_used_at", "last_error")}
        spec = cls(**data)
        spec.tasks = [t for t in (spec.tasks or ["chat"]) if t in TASKS] or ["chat"]
        if spec.tier not in TIERS:
            spec.tier = "balanced"
        if spec.provider not in ("local", "cloud", "demo"):
            spec.provider = "cloud"
        return spec


def default_models(config=None) -> list[ModelSpec]:
    """Стартовый набор: локальные мозги + две облачные вакансии (без ключей — выключены)."""
    specs = [
        ModelSpec(
            id="local",
            title="Локальная Qwen (на этом ПК)",
            tasks=["chat", "memory", "code", "reasoning"],
            provider="local",
            tier="fast",
            max_tokens=900,
            note="Ставится установщиком. Работает без интернета и без денег.",
        ),
        ModelSpec(
            id="cloud-deep",
            title="Глубокие задачи (облако)",
            tasks=["reasoning", "code"],
            provider="cloud",
            tier="deep",
            enabled=False,
            max_tokens=1600,
            timeout_s=90.0,
            note="Долгая модель: сюда уходят сложные разборы и архитектура. Нужен URL и ключ.",
        ),
        ModelSpec(
            id="cloud-vision",
            title="Картинки и скриншоты (облако)",
            tasks=["vision"],
            provider="cloud",
            tier="balanced",
            enabled=False,
            max_tokens=800,
            note="Локально vision не влезает в лимит 2 ГБ. Нужен URL и ключ.",
        ),
        ModelSpec(
            id="demo",
            title="Демо-разум (встроенный)",
            tasks=["chat", "memory"],
            provider="demo",
            tier="fast",
            note="Простые команды без модели: запомнить, найти, температура, файлы.",
        ),
    ]
    # совместимость: старая настройка «своя модель» становится облачным работником
    if config is not None and getattr(config, "llm_url", ""):
        if not getattr(config, "llm_local", False):
            specs.insert(1, ModelSpec(
                id="cloud-main",
                title="Основная облачная модель",
                tasks=["chat", "code", "reasoning", "memory"],
                provider="cloud",
                tier="balanced",
                url=config.llm_url,
                model=config.llm_model,
                api_key=config.llm_api_key,
                enabled=True,
                note="Из настроек: OpenAI-совместимый адрес.",
            ))
    return specs


class ModelRouter:
    def __init__(
        self,
        specs: list[ModelSpec] | None = None,
        brain=None,
        governor=None,
        auditor=None,
        client_factory: Callable[[ModelSpec], LLMClient] | None = None,
        clock: Callable = time.time,
    ) -> None:
        self.specs = specs or default_models()
        self.brain = brain
        self.governor = governor
        self.auditor = auditor
        self._client_factory = client_factory or self._default_client
        self._clients: dict[str, LLMClient] = {}
        self._clock = clock

    # ---------------- реестр ----------------

    def get(self, model_id: str) -> ModelSpec | None:
        return next((s for s in self.specs if s.id == model_id), None)

    def replace(self, specs: list[ModelSpec]) -> None:
        self.specs = specs
        self._clients.clear()

    def _default_client(self, spec: ModelSpec) -> LLMClient:
        if spec.provider == "local":
            url = spec.url
            model = spec.model
            if self.brain is not None:
                url = url or self.brain.chat_url
                model = model or self.brain.model_name or "local-model"
            return LLMClient(url, model, "", spec.timeout_s)
        return LLMClient(spec.url, spec.model, spec.api_key, spec.timeout_s)

    def client_for(self, spec: ModelSpec) -> LLMClient:
        key = spec.id
        if key not in self._clients:
            self._clients[key] = self._client_factory(spec)
        return self._clients[key]

    # ---------------- состояние ----------------

    def ready(self, spec: ModelSpec) -> tuple[bool, str]:
        """Готова ли модель отвечать прямо сейчас, и если нет — почему."""
        if not spec.enabled:
            return False, "выключена в настройках"
        if spec.provider == "demo":
            return True, "всегда доступен"
        if spec.provider == "local":
            if self.brain is None:
                return False, "локальные мозги не подключены"
            if not self.brain.available:
                return False, "модель не установлена: " + ", ".join(self.brain.missing())
            if self.brain.running:
                return True, "работает"
            plan = self.governor.status() if self.governor else None
            if plan is not None and getattr(plan, "level", "") == "critical":
                return False, "перегрев: локальная модель усыплена"
            return True, "спит, но проснётся по запросу"
        # облако
        if not spec.url or not spec.model:
            return False, "не задан URL или имя модели"
        if not spec.api_key:
            return False, "нужен ключ API"
        return True, "облако готово"

    def status(self) -> list[dict]:
        rows = []
        for spec in self.specs:
            ok, why = self.ready(spec)
            data = spec.to_dict(hide_secrets=True)
            data.update({
                "ready": ok,
                "state": why,
                "running": bool(spec.provider == "local" and self.brain and self.brain.running),
                "last_ms": spec.last_ms,
                "last_used_at": spec.last_used_at,
                "last_error": spec.last_error,
            })
            if spec.provider == "local" and self.brain is not None:
                data["local_model"] = self.brain.model_name
            rows.append(data)
        return rows

    # ---------------- выбор ----------------

    def classify(self, text: str) -> str:
        message = text or ""
        if any(re.search(p, message) for p in MEMORY_HINTS):
            return "memory"
        if any(re.search(p, message) for p in VISION_HINTS):
            return "vision"
        if any(re.search(p, message) for p in CODE_HINTS):
            if any(re.search(p, message) for p in REASONING_HINTS):
                return "reasoning"
            return "code"
        if any(re.search(p, message) for p in REASONING_HINTS):
            return "reasoning"
        return "chat"

    def _tier_rank(self, task: str, spec: ModelSpec) -> int:
        """Меньше — лучше. Для глубоких задач предпочитаем deep, для чата — fast."""
        order = ["fast", "balanced", "deep"]
        rank = order.index(spec.tier) if spec.tier in order else 1
        if task in ("reasoning", "vision"):
            return 2 - rank  # deep лучше
        return rank  # fast лучше

    def chain(self, task: str, plan=None, text: str = "") -> list[ModelSpec]:
        """Упорядоченная цепочка: кто ответит первым и кто подстрахует."""
        plan_level = getattr(plan, "level", "nominal")
        hot = plan_level in ("warm", "hot", "critical")
        candidates: list[tuple[tuple[int, int, int], ModelSpec]] = []

        for spec in self.specs:
            if not spec.enabled or task not in spec.tasks:
                continue
            ok, _why = self.ready(spec)
            if not ok:
                continue
            # в жару локальные тяжёлые задачи уступают облаку
            heat_penalty = 0
            if spec.provider == "local" and hot:
                heat_penalty = 2 if task in HEAVY_TASKS else 1
            if plan_level == "critical" and spec.provider == "local":
                continue
            # облако дороже и медленнее — штраф, но меньше, чем перегрев
            cloud_penalty = 1 if spec.provider == "cloud" else 0
            demo_penalty = 5 if spec.provider == "demo" else 0
            # порядок приоритетов: не-демо → меньше нагрева → подходящий класс модели → локальность
            key = (
                demo_penalty,
                heat_penalty,
                self._tier_rank(task, spec),
                cloud_penalty,
            )
            candidates.append((key, spec))

        candidates.sort(key=lambda pair: pair[0])
        ordered = [spec for _key, spec in candidates]

        # демо-разум всегда последний в цепочке, даже если задачи нет в его списке
        demo = next((s for s in self.specs if s.provider == "demo" and s.enabled), None)
        if demo and demo not in ordered:
            ordered.append(demo)
        return ordered

    def choose(self, task: str, plan=None, text: str = "") -> ModelSpec | None:
        chain = self.chain(task, plan, text)
        return chain[0] if chain else None

    # ---------------- учёт ----------------

    def mark_used(self, model_id: str, ms: int, error: str = "") -> None:
        spec = self.get(model_id)
        if spec is None:
            return
        spec.last_ms = int(ms)
        spec.last_error = error
        if not error:
            spec.last_used_at = self._clock()

    def test(self, model_id: str) -> dict:
        """Живая проверка: короткий запрос к модели, честный ответ со задержкой."""
        spec = self.get(model_id)
        if spec is None:
            return {"ok": False, "detail": "нет такой модели"}
        ok, why = self.ready(spec)
        if not ok:
            return {"ok": False, "detail": why}
        if spec.provider == "demo":
            return {"ok": True, "detail": "демо-разум отвечает локально", "ms": 0}
        if spec.provider == "local" and self.brain is not None:
            launched = self.brain.ensure(self.governor.status() if self.governor else None)
            if not launched.get("ok"):
                return {"ok": False, "detail": launched.get("detail", "модель не поднялась")}
        started = self._clock()
        reply = self.client_for(spec).chat(
            [{"role": "user", "content": "ping"}], max_tokens=8, temperature=0.0
        )
        ms = int((self._clock() - started) * 1000)
        if not reply.ok:
            self.mark_used(spec.id, ms, reply.error)
            return {"ok": False, "detail": reply.error, "ms": ms}
        self.mark_used(spec.id, ms)
        return {"ok": True, "detail": f"ответила за {ms} мс", "ms": ms}


def specs_from_config(config) -> list[ModelSpec]:
    """Читает список моделей из конфига; если пусто — стартовый набор."""
    raw = getattr(config, "models", None)
    if not raw:
        return default_models(config)
    specs = []
    for item in raw:
        if isinstance(item, dict) and item.get("id"):
            spec = ModelSpec.from_dict(item)
            if spec.provider == "local":
                # локальная модель умеет все текстовые задачи, даже если конфиг старый
                spec.tasks = sorted(set(spec.tasks) | {"chat", "memory", "code", "reasoning"})
            specs.append(spec)
    if not any(s.provider == "demo" for s in specs):
        specs.append(ModelSpec.from_dict({"id": "demo", "title": "Демо-разум (встроенный)",
                                         "provider": "demo", "tasks": ["chat", "memory"]}))
    return specs


def specs_to_config(specs: list[ModelSpec]) -> list[dict]:
    data = []
    for spec in specs:
        item = asdict(spec)
        for key in ("last_ms", "last_used_at", "last_error"):
            item.pop(key, None)
        data.append(item)
    return data


def describe_task(task: str) -> str:
    return {
        "chat": "обычный диалог",
        "code": "код и технические задачи",
        "reasoning": "длинные рассуждения и разборы",
        "vision": "картинки и скриншоты",
        "memory": "память: запомнить и найти",
    }.get(task, task)
