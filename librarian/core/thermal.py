"""Тепловой регулятор «не греть ПК».

Принципы:
1. Агент никогда не разгоняет железо — он только снижает собственную нагрузку.
2. Заблаговременное торможение начинается за 8 °C до цели (при 52 °C для 60 °C).
3. Гистерезис не даёт дёргаться туда-сюда вокруг границы.
4. В критике агент ставит свой процесс в IDLE и полностью ставит рассуждения на паузу.

Важно: софт не может физически гарантировать «не выше 60 °C» при внешней нагрузке
или плохом охлаждении. Он гарантирует, что сам не является источником перегрева.
"""

from __future__ import annotations

import json
import re
import time
import urllib.request
from dataclasses import asdict, dataclass, field
from typing import Iterable, Protocol

NOMINAL = "nominal"
WARM = "warm"
HOT = "hot"
CRITICAL = "critical"

LEVEL_RANK = {NOMINAL: 0, WARM: 1, HOT: 2, CRITICAL: 3}


@dataclass
class Reading:
    cpu_c: float | None = None
    gpu_c: float | None = None
    disk_c: float | None = None
    package_c: float | None = None  # максимальная по всем датчикам
    source: str = "none"
    at: float = field(default_factory=time.time)

    @property
    def max_c(self) -> float | None:
        values = [v for v in (self.cpu_c, self.gpu_c, self.disk_c, self.package_c) if v is not None]
        return max(values) if values else None


class SensorProvider(Protocol):
    name: str

    def read(self) -> Reading: ...


class DemoSensorProvider:
    """Детерминированный датчик для демо и тестов (без железа)."""

    name = "demo"

    def __init__(self, temperatures: Iterable[float | None] | None = None) -> None:
        self._temps = list(temperatures) if temperatures is not None else None
        self._index = 0

    def read(self) -> Reading:
        if self._temps:
            value = self._temps[min(self._index, len(self._temps) - 1)]
            self._index += 1
            return Reading(cpu_c=value, package_c=value, source="demo")
        # Мягкий естественный фон
        value = 38.0 + 3.0 * ((self._index % 7) / 6.0)
        self._index += 1
        return Reading(cpu_c=value, package_c=value, source="demo")


class LibreHardwareMonitorProvider:
    """Читает JSON LibreHardwareMonitor (http://127.0.0.1:8085/data.json)."""

    name = "lhm"
    CPU_KEYS = ("CPU Package", "CPU Total", "Core Max", "Package")
    GPU_KEYS = ("GPU Core", "GPU Temperature", "Core (GPU)")
    DISK_KEYS = ("Temperature", "HDD Temperature")

    def __init__(self, url: str, timeout: float = 1.2) -> None:
        self.url = url
        self.timeout = timeout
        self._last: Reading = Reading(source="lhm-unavailable")

    def read(self) -> Reading:
        try:
            with urllib.request.urlopen(self.url, timeout=self.timeout) as resp:
                raw = json.loads(resp.read().decode("utf-8", errors="replace"))
            return self.parse(raw)
        except Exception:
            return Reading(source="lhm-unavailable", at=time.time())

    def parse(self, tree: dict) -> Reading:
        cpu: list[float] = []
        gpu: list[float] = []
        disk: list[float] = []

        def walk(node: dict, category: str = "") -> None:
            text = str(node.get("Text", ""))
            cat = category
            if node.get("Type") == "Hardware":
                cat = text.lower()
            value = node.get("Value")
            if isinstance(value, str):
                match = re.search(r"(-?\d+(?:\.\d+)?)\s*°?\s*C", value)
                if match:
                    temp = float(match.group(1))
                    if 0 <= temp <= 125:
                        low = text.lower()
                        if "gpu" in cat or any(k.lower() in low for k in self.GPU_KEYS):
                            gpu.append(temp)
                        elif "disk" in cat or "storage" in cat:
                            disk.append(temp)
                        elif "cpu" in cat or any(k.lower() in low for k in self.CPU_KEYS):
                            cpu.append(temp)
            for child in node.get("Children", []) or []:
                walk(child, cat)

        walk(tree)
        cpu_c = max(cpu) if cpu else None
        gpu_c = max(gpu) if gpu else None
        disk_c = max(disk) if disk else None
        values = [v for v in (cpu_c, gpu_c, disk_c) if v is not None]
        return Reading(
            cpu_c=cpu_c,
            gpu_c=gpu_c,
            disk_c=disk_c,
            package_c=max(values) if values else None,
            source="lhm" if values else "lhm-no-sensors",
        )


class WmiSensorProvider:
    """Резервный чтение через PowerShell/CIM (на многих ПК датчиков нет)."""

    name = "wmi"

    def __init__(self, runner=None, timeout: float = 2.0) -> None:
        self._runner = runner
        self.timeout = timeout

    def read(self) -> Reading:
        if self._runner is None:
            return Reading(source="wmi-unavailable")
        try:
            out = self._runner(
                "Get-CimInstance -ClassName Win32_TemperatureProbe | "
                "Select-Object -ExpandProperty CurrentReading",
                self.timeout,
            )
            values = [float(x) for x in re.findall(r"\d+(?:\.\d+)?", out or "")]
            # WMI отдаёт десятые градуса Кельвина (например 323 = ~50 C)
            celsius = [v / 10.0 - 273.15 for v in values if 250 <= v <= 420]
            if celsius:
                peak = max(celsius)
                return Reading(cpu_c=peak, package_c=peak, source="wmi")
        except Exception:
            pass
        return Reading(source="wmi-unavailable")


class CompositeSensorProvider:
    """Пробует датчики по очереди, помнит последний рабочий."""

    name = "auto"

    def __init__(self, providers: list) -> None:
        self.providers = providers
        self.active = providers[0].name if providers else "none"
        self._fallback: Reading | None = None

    def read(self) -> Reading:
        for provider in self.providers:
            reading = provider.read()
            if reading.max_c is not None:
                self.active = provider.name
                self._fallback = reading
                return reading
        # Если датчики недоступны — не выдумываем температуру: просим пользователя
        # поставить LibreHardwareMonitor, но продолжаем работать в безопасном режиме.
        return Reading(source="unavailable")


@dataclass
class ThermalPlan:
    level: str
    temp_c: float | None
    source: str
    concurrency: int = 2
    step_delay_ms: int = 0
    token_budget: int = 1200
    priority: str = "below_normal"
    allow_background: bool = False
    allow_inference: bool = True
    throttles: list[str] = field(default_factory=list)
    at: float = field(default_factory=time.time)

    def to_dict(self) -> dict:
        return asdict(self)


class ThermalGovernor:
    """Определяет, насколько сильно притормозить агента.

    Пороги относительно target (по умолчанию 60 °C):
      < 52   nominal  — обычная работа
      >= 52  warm     — -конкурентность до 1, паузы 120 мс, приоритет BELOW_NORMAL
      >= 57  hot      — 1 вызов за шаг, паузы 450 мс, бюджет токенов 512, IDLE
      >= 60  critical — полная пауза рассуждений, IDLE, ждём остывания до 56
    """

    def __init__(
        self,
        provider: SensorProvider,
        target_c: float = 60.0,
        base_priority: str = "below_normal",
        cooldown_s: float = 0.0,
        clock=time.time,
    ) -> None:
        self.provider = provider
        self.target_c = float(target_c)
        self.base_priority = base_priority
        self.cooldown_s = cooldown_s
        self._clock = clock
        self._level = NOMINAL
        self._paused_until = 0.0
        self._last_plan = ThermalPlan(level=NOMINAL, temp_c=None, source="init")

    @property
    def level(self) -> str:
        return self._level

    def _next_level(self, temp: float | None) -> str:
        if temp is None:
            # Нет датчика — работаем максимально осторожно, но не блокируем чат.
            return HOT
        t = self.target_c
        cur = self._level
        # Гистерезис: чтобы перейти на более лёгкий уровень, нужно остыть глубже
        if cur == CRITICAL:
            if temp <= t - 4:
                return HOT if temp > t - 7 else WARM
            return CRITICAL
        if cur == HOT:
            if temp <= t - 6:
                return WARM if temp > t - 11 else NOMINAL
            if temp >= t:
                return CRITICAL
            return HOT
        if cur == WARM:
            if temp <= t - 11:
                return NOMINAL
            if temp >= t - 3:
                return HOT
            return WARM
        # NOMINAL
        if temp >= t:
            return CRITICAL
        if temp >= t - 3:
            return HOT
        if temp >= t - 8:
            return WARM
        return NOMINAL

    def plan(self) -> ThermalPlan:
        reading = self.provider.read()
        temp = reading.max_c
        self._level = self._next_level(temp)
        now = self._clock()

        if self._level == CRITICAL and temp is not None and temp >= self.target_c + 2:
            self._paused_until = max(self._paused_until, now + 10.0)

        level = self._level
        if self._paused_until > now:
            level = CRITICAL

        plan = ThermalPlan(
            level=level,
            temp_c=temp,
            source=reading.source,
            priority=(
                "idle" if level in (HOT, CRITICAL)
                else ("below_normal" if self.base_priority == "below_normal" else self.base_priority)
            ),
        )

        if level == NOMINAL:
            plan.token_budget = 1200
        elif level == WARM:
            plan.concurrency = 1
            plan.step_delay_ms = 120
            plan.token_budget = 900
            plan.throttles = ["один инструмент за шаг", "небольшая пауза между шагами"]
        elif level == HOT:
            plan.concurrency = 1
            plan.step_delay_ms = 450
            plan.token_budget = 512
            plan.allow_background = False
            plan.throttles = ["приоритет IDLE", "пауза 450 мс", "короткий контекст", "фон выключен"]
        else:  # CRITICAL
            plan.concurrency = 0
            plan.step_delay_ms = 1200
            plan.token_budget = 256
            plan.allow_background = False
            plan.allow_inference = False
            plan.throttles = ["рассуждения на паузе до остывания", "приоритет IDLE"]

        plan.at = now
        self._last_plan = plan
        return plan

    def status(self) -> ThermalPlan:
        return self._last_plan

    def wait_for_capacity(self, max_wait_s: float = 12.0) -> ThermalPlan:
        """Вызывается перед каждым шагом агента; честно ждёт остывания."""
        started = self._clock()
        while True:
            plan = self.plan()
            if plan.allow_inference and plan.concurrency > 0:
                return plan
            if self._clock() - started >= max_wait_s:
                return plan
            time.sleep(min(0.5, max(0.05, self.cooldown_s or 0.5)))
