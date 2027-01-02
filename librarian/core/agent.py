"""Оркестратор агента: температура → каталог → инструмент → ответ → память."""

from __future__ import annotations

import json
import re
import time
from typing import Any

from .audit import AuditLog
from .config import Config
from .library import RemoteLibrary
from .llm import LLMClient, SYSTEM_PROMPT
from .models import ModelRouter, ModelSpec, describe_task, specs_from_config, specs_to_config
from .thermal import ThermalGovernor
from .tools import ToolKit, ToolResult

MAX_HISTORY = 12

DEMO_HELP = (
    "Я Библиотекарь. Память живая, но тела страниц лежат в облаке — локально только каталог.\n"
    "Что попробовать:\n"
    "• «запомни: я люблю крепкий чай без сахара»\n"
    "• «что ты знаешь про чай?»\n"
    "• «прочитай файл C:\\Users\\Public\\notes.txt»\n"
    "• «что в папке D:\\Проекты»\n"
    "• «какая температура и не греешься ли ты»\n"
    "• «покажи журнал действий»\n"
    "Модель пока не подключена, поэтому я работаю на локальном демо-разуме. "
    "Ключ и URL модели вводятся в настройках — после этого включится полноценный диалог."
)


class Agent:
    def __init__(
        self,
        config: Config,
        library: RemoteLibrary,
        toolkit: ToolKit,
        governor: ThermalGovernor,
        auditor: AuditLog,
        llm: LLMClient | None = None,
        router: ModelRouter | None = None,
    ) -> None:
        self.config = config
        self.library = library
        self.toolkit = toolkit
        self.governor = governor
        self.auditor = auditor
        self.llm = llm or LLMClient(config.llm_url, config.llm_model, config.llm_api_key, config.llm_timeout_s)
        self.history: list[dict] = []
        self.brain = None  # подключается в app.build_context, если стоят местные мозги
        # бригада моделей: локальные + облачные, с выбором под задачу и тепловой режим
        self.router = router or ModelRouter(specs_from_config(config), governor=governor, auditor=auditor)
        self.last_task = ""
        self.last_model = ""

    # ---------- статус ----------

    def status(self) -> dict:
        plan = self.governor.status()
        return {
            "thermal": plan.to_dict(),
            "library": self.library.cache_stats(),
            "tools": self.toolkit.describe(),
            "llm": {
                "configured": self.llm.configured,
                "model": self.llm.model or "демо-разум",
                "url_set": bool(self.llm.url),
                "local": bool(self.config.llm_local),
            },
            "brain": self.brain.status() if self.brain is not None else {"installed": False},
            "models": self.router.status(),
            "last_task": self.last_task,
            "last_model": self.last_model,
            "config": {
                "target_temp_c": self.config.target_temp_c,
                "allow_fs_write": self.config.allow_fs_write,
                "quiet_mode": self.config.quiet_mode,
                "idle_learning": self.config.idle_learning,
                "priority_class": self.config.priority_class,
                "demo_library": not bool(self.config.library_url),
            },
            "recent_audit": self.auditor.recent(6),
        }

    # ---------- основной вход ----------

    def handle(self, message: str) -> dict:
        text = (message or "").strip()
        started = time.time()
        if not text:
            return self._reply("Пустое сообщение — напишите, чем помочь.", started, [])

        plan = self.governor.wait_for_capacity(max_wait_s=3.0)
        if not plan.allow_inference:
            note = (
                f"Сейчас {plan.temp_c} °C при цели {self.config.target_temp_c} °C — "
                "я намеренно притормозил, чтобы не греть ПК. Отвечу, как только остынет."
            )
            self.auditor.record("thermal", "ответ отложен из-за температуры", allowed=False)
            return self._reply(note, started, [], thermal=plan.to_dict())

        tool_calls: list[dict] = []
        task = self.router.classify(text)
        chain = self.router.chain(task, plan, text)
        self.last_task = task

        answer = None
        errors: list[str] = []
        for spec in chain:
            if spec.provider == "demo":
                answer = self._demo_turn(text, tool_calls)
                self.last_model = "демо-разум"
                tool_calls.append({"tool": "model:demo", "ok": True, "args": {"task": describe_task(task)}})
                break
            if spec.provider == "local" and self.brain is not None:
                launch = self.brain.ensure(plan)
                if not launch.get("ok"):
                    errors.append(f"{spec.title}: {launch.get('detail', '')}")
                    self.auditor.record("brain", launch.get("detail", ""), allowed=False)
                    tool_calls.append({"tool": "brain.start", "ok": False, "args": {"detail": launch.get("detail", "")}})
                    continue
                tool_calls.append({"tool": "brain.start", "ok": True, "args": {"detail": "модель проснулась"}})
            client = self.router.client_for(spec)
            if not client.configured:
                errors.append(f"{spec.title}: не настроена")
                continue
            try:
                started_model = time.time()
                answer = self._llm_turn(text, tool_calls, plan.token_budget, client, spec)
                ms = int((time.time() - started_model) * 1000)
                self.router.mark_used(spec.id, ms)
                self.last_model = spec.title
                tool_calls.append({"tool": "model:" + spec.id, "ok": True, "args": {"task": describe_task(task), "ms": ms}})
                break
            except Exception as exc:
                self.router.mark_used(spec.id, 0, str(exc))
                errors.append(f"{spec.title}: {exc}")
                self.auditor.record("model", f"{spec.id}: {exc}", allowed=False)
                answer = None
                continue

        if answer is None:
            hint = "; ".join(errors[:3])
            answer = ("Все модели недоступны" + (f" ({hint})" if hint else "") +
                      ".\nОтвечаю локальным демо-разумом.\n\n" + self._demo_turn(text, tool_calls))
            self.last_model = "демо-разум"

        self.history.append({"role": "user", "content": text})
        self.history.append({"role": "assistant", "content": answer})
        self.history = self.history[-MAX_HISTORY * 2 :]
        self.auditor.record("chat", text[:120])
        return self._reply(answer, started, tool_calls, thermal=self.governor.status().to_dict())

    def _reply(self, text: str, started: float, tool_calls: list[dict], thermal: dict | None = None) -> dict:
        return {
            "text": text,
            "ms": int((time.time() - started) * 1000),
            "tool_calls": tool_calls,
            "thermal": thermal or self.governor.status().to_dict(),
            "status": {
                "pages": len(self.library.pages),
                "library_error": self.library.last_error,
                "model": self.last_model or self.llm.model or "демо-разум",
                "task": self.last_task,
                "brain_running": bool(self.brain and self.brain.running),
            },
        }

    # ---------- бригада моделей ----------

    def crew_summary(self) -> str:
        """Короткая строка «кто в бригаде»: локальные мозги, облако, демо."""
        rows = self.router.status()
        local = [m for m in rows if m["provider"] == "local" and m["ready"]]
        cloud = [m for m in rows if m["provider"] == "cloud" and m["ready"]]
        parts = []
        if local:
            parts.append("локально: " + (self.brain.model_name if self.brain else local[0].get("local_model", "модель")))
        if cloud:
            parts.append("облако: " + ", ".join(m["title"] for m in cloud))
        if not parts:
            return ("Мозги не установлены — работаю демо-разумом. "
                    "Вкладка «Модели» покажет, что подключить.")
        return "Бригада: " + " · ".join(parts) + (" · плюс демо-разум" if any(m["provider"] == "demo" for m in rows) else "")

    def models_status(self) -> list[dict]:
        return self.router.status()

    def update_model(self, model_id: str, patch: dict) -> dict:
        spec = self.router.get(model_id)
        if spec is None:
            return {"ok": False, "detail": "нет такой модели"}
        for key in ("enabled", "url", "model", "tier", "max_tokens", "tasks", "title"):
            if key not in patch:
                continue
            if key == "tasks":
                spec.tasks = [t for t in (patch["tasks"] or []) if isinstance(t, str)]
            else:
                setattr(spec, key, patch[key])
        # секрет меняем только если пришёл непустой
        if patch.get("api_key"):
            spec.api_key = str(patch["api_key"]).strip()
        self.config.models = specs_to_config(self.router.specs)
        self.router._clients.pop(model_id, None)
        self.auditor.record("model", f"настройки модели {model_id} обновлены")
        return {"ok": True, "detail": "сохранено", "models": self.router.status()}

    def test_model(self, model_id: str) -> dict:
        result = self.router.test(model_id)
        self.auditor.record("model", f"проверка {model_id}: {result.get('detail', '')}",
                            allowed=bool(result.get("ok")))
        return result

    # ---------- режим модели ----------

    def _context_for(self, query: str) -> tuple[str, list[dict]]:
        hits = self.library.search(query, limit=6)
        tool_calls: list[dict] = []
        if not hits:
            return "Каталог: совпадений нет. При необходимости сохрани новый факт.", tool_calls
        lines = ["Каталог (только адреса и заголовки, без содержимого):"]
        for page in hits:
            lines.append(f"- id={page.id} | {page.title} | тип={page.kind} | адрес={page.location} | теги={','.join(page.tags)}")
        # По требованию «знать, где искать»: подгружаем ОДНУ самую релевантную страницу,
        # чтобы ответ был на фактах, а не на догадках.
        best = hits[0]
        try:
            content = self.library.read_page(best.id)
            tool_calls.append({"tool": "library.read", "ok": True, "args": {"id": best.id}})
            lines.append("")
            lines.append(f"Содержимое самой близкой страницы {best.id}:")
            lines.append(content[:2500])
        except Exception as exc:
            tool_calls.append({"tool": "library.read", "ok": False, "error": str(exc), "args": {"id": best.id}})
        return "\n".join(lines), tool_calls

    def _llm_turn(self, text: str, tool_calls: list[dict], token_budget: int,
                  client: LLMClient | None = None, spec: ModelSpec | None = None) -> str:
        client = client or self.llm
        spec = spec or ModelSpec(id="default", title="модель")
        context, used = self._context_for(text)
        tool_calls.extend(used)
        tools_line = ", ".join(f"{t['name']} ({t['about']})" for t in self.toolkit.describe())
        messages = [
            {"role": "system", "content": SYSTEM_PROMPT},
            {"role": "system", "content": f"Доступные инструменты: {tools_line}"},
            {"role": "system", "content": context},
        ]
        messages.extend(self.history[-MAX_HISTORY:])
        messages.append({"role": "user", "content": text})

        cap = min(spec.max_tokens or 800, max(256, min(token_budget, 1600)))
        reply = client.decide(messages, max_tokens=cap)
        if not reply.ok:
            raise RuntimeError(reply.error)
        if reply.tool:
            result = self._run_tool(reply.tool, reply.args or {}, tool_calls)
            messages.append({"role": "assistant", "content": json.dumps({"tool": reply.tool, "args": reply.args}, ensure_ascii=False)})
            messages.append({
                "role": "system",
                "content": "Результат инструмента:\n" + json.dumps(result.to_dict(), ensure_ascii=False)[:6000],
            })
            follow = client.decide(messages, max_tokens=cap)
            if follow.ok and follow.text:
                return follow.text
            if follow.ok and follow.tool:
                second = self._run_tool(follow.tool, follow.args or {}, tool_calls)
                return "Готово: " + json.dumps(second.to_dict(), ensure_ascii=False)[:1500]
            return "Инструмент выполнен, но модель не сформулировала ответ."
        return reply.text or "Модель вернула пустой ответ."

    # ---------- локальный демо-режим ----------

    def _demo_turn(self, text: str, tool_calls: list[dict]) -> str:
        low = text.lower().strip()

        if re.search(r"^(привет|здравствуй|хай|ку)\b", low):
            return "Привет. Я Библиотекарь — ваш агент. Память в облаке, на диске только каталог.\n\n" + DEMO_HELP

        if low in ("помощь", "help", "что ты умеешь", "что умеешь", "?", "/help"):
            return DEMO_HELP

        remember = re.search(r"^(запомни|запиши|сохрани)\s*[:\-]?\s*(.+)$", text, re.I | re.S)
        if remember:
            fact = remember.group(2).strip()
            tags = self._guess_tags(fact)
            try:
                page = self.library.learn(fact, tags=tags)
                tool_calls.append({"tool": "library.learn", "ok": True, "args": {"title": page.title}})
                return (
                    f"Запомнил как страницу {page.id} («{page.title}»).\n"
                    f"Адрес в библиотеке: {page.location}. На этом ПК сохранены только заголовок и адрес."
                )
            except Exception as exc:
                tool_calls.append({"tool": "library.learn", "ok": False, "error": str(exc)})
                return f"Не смог сохранить в облако: {exc}. Проверьте адрес библиотеки в настройках."

        if re.search(r"(что ты знаешь|вспомни|найди в памяти|поищи|что известно)", low):
            query = re.sub(r"(что ты знаешь (о|про)?|вспомни( про| о)?|найди в памяти|поищи|что известно (о|про)?)",
                           " ", text, flags=re.I).strip(" ?:.,")
            return self._recall(query or text, tool_calls)

        if re.search(r"(сколько|статистика|статус|catalog|каталог)", low):
            stats = self.library.cache_stats()
            plan = self.governor.status()
            return (
                f"Страниц в каталоге: {stats['pages_in_catalog']}.\n"
                f"Каталог на диске: {stats['catalog_bytes'] / 1024:.1f} КБ. Тел страниц на диске: {stats['local_page_bodies']}.\n"
                f"ОЗУ-кэш: {stats['ram_cache_pages']} стр. / {stats['ram_cache_bytes']} байт "
                f"(лимит {stats['ram_cache_limit_bytes']} байт).\n"
                f"Температура: {plan.temp_c if plan.temp_c is not None else 'датчик не найден'} °C, "
                f"режим «{plan.level}», приоритет {plan.priority}."
            )

        if re.search(r"(температур|греешься|нагрев|жара|датчик)", low):
            plan = self.governor.status()
            temp = f"{plan.temp_c} °C" if plan.temp_c is not None else "датчик не найден"
            throttles = "; ".join(plan.throttles) if plan.throttles else "торможение не требуется"
            return (
                f"Температура: {temp} (источник: {plan.source}). Цель: {self.config.target_temp_c} °C.\n"
                f"Уровень: {plan.level}. Приоритет процесса: {plan.priority}.\n"
                f"Ограничения: {throttles}.\n"
                "Датчик читается из LibreHardwareMonitor (порт 8085). Без него я работаю в предельно "
                "осторожном режиме и не обещаю цифру — физику софт не отменяет."
            )

        if re.search(r"(журнал|что ты делал|аудит|audit)", low):
            rows = self.auditor.recent(8)
            if not rows:
                return "Журнал пуст."
            lines = [f"• {r['at']} — {r['kind']}: {r['summary']}" + ("" if r["allowed"] else " [запрещено]") for r in rows]
            return "Последние действия:\n" + "\n".join(lines)

        listing = re.search(r"(что в папке|список файлов|покажи папку|list)\s*[:\-]?\s*(.+)$", text, re.I)
        if listing:
            path = listing.group(2).strip().strip('"')
            result = self._run_tool("fs.list", {"path": path}, tool_calls)
            return self._format_tool(result, "Содержимое " + path)

        reading = re.search(r"(прочитай|открой|покажи файл|read)\s*[:\-]?\s*(.+)$", text, re.I)
        if reading:
            path = reading.group(2).strip().strip('"')
            result = self._run_tool("fs.read", {"path": path, "max_bytes": 4000}, tool_calls)
            return self._format_tool(result, "Файл " + path)

        # Свободный вопрос: ищем в библиотеке и подтягиваем страницу
        hits = self.library.search(text, limit=3)
        if hits:
            return self._recall(text, tool_calls, hits=hits)
        return (
            "В каталоге ничего похожего нет, а модель пока не подключена — я не буду выдумывать.\n"
            "Скажите «запомни: …», и факт уедет страницей в облако.\n\n" + DEMO_HELP
        )

    def _recall(self, query: str, tool_calls: list[dict], hits=None) -> str:
        hits = hits if hits is not None else self.library.search(query, limit=5)
        if not hits:
            return f"В каталоге нет страниц по запросу «{query}». Могу сохранить новый факт — просто скажите «запомни: …»."
        lines = [f"По запросу «{query}» в каталоге {len(hits)} стр.: " + ", ".join(f"{h.id} «{h.title}»" for h in hits[:5])]
        best = hits[0]
        try:
            content = self.library.read_page(best.id)
            tool_calls.append({"tool": "library.read", "ok": True, "args": {"id": best.id}})
            lines.append("")
            lines.append(f"Читаю {best.id} по адресу {best.location} (только в ОЗУ, на диск не кладу):")
            lines.append(content[:1500])
        except Exception as exc:
            tool_calls.append({"tool": "library.read", "ok": False, "error": str(exc), "args": {"id": best.id}})
            lines.append(f"\nТело страницы сейчас не достать: {exc}")
        return "\n".join(lines)

    # ---------- утилиты ----------

    def _run_tool(self, name: str, args: dict, tool_calls: list[dict]) -> ToolResult:
        result = self.toolkit.call(name, args)
        tool_calls.append({"tool": name, "ok": result.ok, "args": args, "error": result.error})
        return result

    def _format_tool(self, result: ToolResult, header: str) -> str:
        if not result.ok:
            return f"{header}: {result.error}"
        data = result.output or {}
        if isinstance(data, dict) and "entries" in data:
            names = [e.get("name", "?") + ("/" if e.get("dir") else "") for e in data["entries"]]
            return f"{header}: элементов {data.get('count', len(names))}\n" + ", ".join(names[:80])
        if isinstance(data, dict) and "text" in data:
            return f"{header} ({data.get('bytes')} байт):\n{data['text'][:4000]}"
        return header + ": " + json.dumps(data, ensure_ascii=False)[:2000]

    def _guess_tags(self, fact: str) -> list[str]:
        tags = ["выучено"]
        words = re.findall(r"[A-Za-zА-Яа-яЁё0-9]{4,}", fact.lower())
        for word in words[:4]:
            if word not in tags:
                tags.append(word)
        return tags[:6]
