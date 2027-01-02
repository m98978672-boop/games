"""Клиент модели. Работает с любым OpenAI-совместимым /chat/completions.

По умолчанию модели нет — тогда агент отвечает локальным «демо-разумом»
(deterministic intent engine), чтобы всё можно было проверить без ключей.
Ключ хранится только в config.json на этом ПК и никогда не уходит в каталог.
"""

from __future__ import annotations

import json
import urllib.error
import urllib.request
from dataclasses import dataclass


@dataclass
class LLMReply:
    text: str = ""
    tool: str = ""
    args: dict | None = None
    ok: bool = True
    error: str = ""
    prompt_tokens: int = 0


SYSTEM_PROMPT = """Ты — Библиотекарь, личный агент на ПК пользователя.
Твоя память хранится в облачной библиотеке страниц. Ты видишь только КАТАЛОГ:
id, заголовки и адреса. Полный текст страницы появляется у тебя лишь после
чтения (инструмент library.read).

Правила:
- Не выдумывай факты о пользователе. Если факта нет в подсказке — так и скажи.
- ОС Windows и системные каталоги защищены: ты не читаешь и не меняешь их.
- Ты никогда не запускаешь автозапуск, не завершаешь системные процессы,
  не форматируешь диски.
- Отвечай по-русски, кратко и по делу.
- Если нужен инструмент, верни строгий JSON:
  {"tool": "<имя>", "args": {...}}
- Если инструмент не нужен, верни строгий JSON:
  {"answer": "<текст ответа>"}
Никакого текста вокруг JSON."""


class LLMClient:
    def __init__(self, url: str = "", model: str = "", api_key: str = "", timeout: float = 45.0) -> None:
        self.url = (url or "").strip()
        self.model = (model or "").strip()
        self.api_key = api_key or ""
        self.timeout = timeout

    @property
    def configured(self) -> bool:
        return bool(self.url and self.model)

    def chat(self, messages: list[dict], max_tokens: int = 800, temperature: float = 0.3) -> LLMReply:
        if not self.configured:
            return LLMReply(ok=False, error="модель не настроена")
        payload = {
            "model": self.model,
            "messages": messages,
            "max_tokens": int(max_tokens),
            "temperature": temperature,
        }
        data = json.dumps(payload, ensure_ascii=False).encode("utf-8")
        req = urllib.request.Request(self.url, data=data, method="POST")
        req.add_header("Content-Type", "application/json")
        req.add_header("Accept", "application/json")
        if self.api_key:
            req.add_header("Authorization", "Bearer " + self.api_key)
        try:
            with urllib.request.urlopen(req, timeout=self.timeout) as resp:
                blob = json.loads(resp.read().decode("utf-8", errors="replace"))
        except urllib.error.HTTPError as exc:
            return LLMReply(ok=False, error=f"модель ответила {exc.code}: {exc.reason}")
        except Exception as exc:
            return LLMReply(ok=False, error=f"модель недоступна: {exc}")

        try:
            text = blob["choices"][0]["message"]["content"] or ""
        except (KeyError, IndexError, TypeError):
            return LLMReply(ok=False, error="непонятный ответ модели")
        usage = blob.get("usage") or {}
        return LLMReply(text=text.strip(), prompt_tokens=int(usage.get("prompt_tokens") or 0))

    def decide(self, messages: list[dict], max_tokens: int = 800) -> LLMReply:
        reply = self.chat(messages, max_tokens=max_tokens)
        if not reply.ok:
            return reply
        parsed = parse_json_object(reply.text)
        if parsed and isinstance(parsed.get("tool"), str):
            reply.tool = parsed["tool"]
            reply.args = parsed.get("args") if isinstance(parsed.get("args"), dict) else {}
            reply.text = ""
        elif parsed and isinstance(parsed.get("answer"), str):
            reply.text = parsed["answer"]
        return reply


def parse_json_object(text: str) -> dict | None:
    raw = (text or "").strip()
    if raw.startswith("```"):
        raw = raw.strip("`")
        if raw.lower().startswith("json"):
            raw = raw[4:]
    start = raw.find("{")
    end = raw.rfind("}")
    if start == -1 or end <= start:
        return None
    try:
        value = json.loads(raw[start : end + 1])
        return value if isinstance(value, dict) else None
    except ValueError:
        return None
