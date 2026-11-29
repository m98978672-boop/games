// RatCore Pack [pack:bridge] — Мосты как магистрали: не только трафик туда-сюда,
// а энергия, тепло и доставка контента (модели, текстуры, звук, данные).
// ------------------------------------------------------------
// Зачем: в `BRIDGE.md` мост был описан как «передать меш в Three.js». На деле
// мост — это линия снабжения: по нему идёт питание и вместе с ним едет то,
// что нужно сцене прямо сейчас. Если линия перегружена — питание падает,
// доставка ждёт в очереди, а сцена получает честный ответ «когда будет».
//
// Что моделируется:
//   • Канал (`Channel`): пропускная способность (единиц/с), задержка (с),
//     потери. Три вида полезной нагрузки: `power` (энергия), `heat` (тепло),
//     `data` (контент).
//   • Узел (`Hub`): накопитель, приоритеты, ограничитель. Умеет отдавать
//     энергию по приоритету и честно отказывать, когда её нет.
//   • Магистраль (`Trunk`): несколько каналов, балансировка нагрузки,
//     отказ одного канала не валит линию (запасной путь).
//   • Доставка (`Delivery`): очередь контента с оценкой времени готовности.
//     Это ответ на вопрос «когда модель доедет», а не «может быть, когда-то».
//
// Ничего не ходит в сеть: всё внутри процесса, детерминированно, с сидом.
// Внешние каналы (браузер/файлы) могут подключаться через `attachPort`,
// но сама математика от них не зависит.

import { RatCoreError } from '../core/seal.js';

const EPS = 1e-6;

export const LOAD_KINDS = ['power', 'heat', 'data'];

export const BRIDGE_PRIORITIES = {
  critical: 0,   // остановится мир: рендер, физика
  high: 1,       // игрок и его управление
  normal: 2,     // контент сцены
  low: 3,        // предзагрузка, фоновый декор
};

function clamp01(v) {
  return Math.max(0, Math.min(1, Number(v) || 0));
}

// ---------------------------------------------------------------------------
// Канал: одна линия передачи с пропускной способностью и задержкой
// ---------------------------------------------------------------------------
export class Channel {
  constructor({
    id = 'ch-1',
    kind = 'data',
    capacity = 100,      // единиц в секунду
    latencySec = 0.05,   // чистая задержка распространения
    lossPct = 0,         // потери, %
    meterPerSec = 0,     // физическая скорость по земле (0 — не важно)
    lengthM = 0,
  } = {}) {
    this.id = String(id);
    this.kind = LOAD_KINDS.includes(kind) ? kind : 'data';
    this.capacity = Math.max(EPS, Number(capacity) || 100);
    this.latencySec = Math.max(0, Number(latencySec) || 0);
    this.lossPct = Math.max(0, Math.min(100, Number(lossPct) || 0));
    this.meterPerSec = Math.max(0, Number(meterPerSec) || 0);
    this.lengthM = Math.max(0, Number(lengthM) || 0);
    this.inFlight = [];   // [{ amount, arrivesAt }]
    this.delivered = 0;
    this.dropped = 0;
    this.time = 0;
  }

  // Задержка с учётом физической длины: сигнал идёт не мгновенно.
  totalLatency() {
    const travel = this.meterPerSec > 0 ? this.lengthM / this.meterPerSec : 0;
    return this.latencySec + travel;
  }

  // Сколько канал способен протолкнуть за dt секунд
  throughput(dt) {
    return this.capacity * Math.max(0, Number(dt) || 0);
  }

  // Поставить груз в канал. Возвращает, сколько реально принято.
  push(amount, { now = this.time, dt = null } = {}) {
    const a = Math.max(0, Number(amount) || 0);
    if (a <= 0) return 0;
    // Сначала освобождаем то, что уже доехало.
    // Запас по времени считаем ДО advance: иначе время «съедалось» и канал
    // пропускал меньше, чем может.
    const elapsed = dt != null ? Math.max(0, Number(dt) || 0) : Math.max(0, now - this.time);
    this.advance(now);
    const sent = Math.min(a, this.throughput(elapsed));
    const lost = sent * (this.lossPct / 100);
    const arrivesAt = now + this.totalLatency();
    this.inFlight.push({ amount: sent - lost, arrivesAt });
    this.dropped += lost;
    this.time = Math.max(this.time, now);
    return sent - lost;
  }

  // Продвинуть время: доставленное выходит из канала
  advance(now) {
    if (!this.inFlight.length) return 0;
    let done = 0;
    const keep = [];
    for (const item of this.inFlight) {
      if (item.arrivesAt <= now + EPS) done += item.amount;
      else keep.push(item);
    }
    this.inFlight = keep;
    this.delivered += done;
    this.time = Math.max(this.time, now);
    return done;
  }

  stats() {
    return {
      id: this.id, kind: this.kind, capacity: this.capacity,
      latencySec: Number(this.totalLatency().toFixed(4)),
      inFlight: this.inFlight.length, delivered: Number(this.delivered.toFixed(2)),
      dropped: Number(this.dropped.toFixed(2)),
    };
  }
}

// ---------------------------------------------------------------------------
// Узел: накопитель энергии / буфер контента с приоритетами
// ---------------------------------------------------------------------------
export class Hub {
  constructor({ id = 'hub-1', capacity = 1000, rechargePerSec = 20, kind = 'power' } = {}) {
    this.id = String(id);
    this.kind = LOAD_KINDS.includes(kind) ? kind : 'power';
    this.capacity = Math.max(EPS, Number(capacity) || 1000);
    this.stored = 0;
    this.rechargePerSec = Math.max(0, Number(rechargePerSec) || 0);
    this.requests = [];   // [{ id, amount, priority, note }]
    this.denied = 0;
    this.served = 0;
  }

  charge(amount) {
    this.stored = Math.min(this.capacity, this.stored + Math.max(0, Number(amount) || 0));
    return this.stored;
  }

  tick(dt) {
    const sec = Math.max(0, Number(dt) || 0);
    this.charge(this.rechargePerSec * sec);
    // Отдаём по приоритету: critical раньше high, и так далее
    this.requests.sort((a, b) => (BRIDGE_PRIORITIES[a.priority] ?? 2) - (BRIDGE_PRIORITIES[b.priority] ?? 2));
    const granted = [];
    for (const req of this.requests) {
      const want = Math.max(0, Number(req.amount) || 0);
      const give = Math.min(want, this.stored);
      if (give > EPS) {
        this.stored -= give;
        this.served += give;
        granted.push({ id: req.id, granted: Number(give.toFixed(3)), short: Number((want - give).toFixed(3)) });
      } else {
        this.denied += 1;
        granted.push({ id: req.id, granted: 0, short: Number(want.toFixed(3)) });
      }
    }
    this.lastGrant = granted;
    this.requests = [];
    return granted;
  }

  request({ id = 'req', amount = 1, priority = 'normal', note = '' } = {}) {
    this.requests.push({ id: String(id), amount: Number(amount) || 0, priority: String(priority), note: String(note) });
    return { queued: this.requests.length };
  }

  stats() {
    return {
      id: this.id, kind: this.kind, stored: Number(this.stored.toFixed(2)),
      capacity: this.capacity, fill: Number((this.stored / this.capacity).toFixed(3)),
      served: Number(this.served.toFixed(2)), denied: this.denied,
    };
  }
}

// ---------------------------------------------------------------------------
// Магистраль: несколько каналов, балансировка и живучесть
// ---------------------------------------------------------------------------
export class Trunk {
  constructor({ id = 'trunk-1', kind = 'data' } = {}) {
    this.id = String(id);
    this.kind = LOAD_KINDS.includes(kind) ? kind : 'data';
    this.channels = new Map();
    this.dead = new Set();
    this.time = 0;
  }

  addChannel(opts = {}) {
    const ch = opts instanceof Channel ? opts : new Channel({ ...opts, kind: opts.kind || this.kind });
    this.channels.set(ch.id, ch);
    return ch.stats();
  }

  // Канал вышел из строя: линия продолжает работать на остальных.
  kill(id) {
    if (!this.channels.has(id)) throw new RatCoreError('RC-104', `Канала "${id}" нет`, 'Проверь trunk.status().');
    this.dead.add(String(id));
    return this.status();
  }

  revive(id) {
    this.dead.delete(String(id));
    return this.status();
  }

  // Отправить груз: раскладываем по живым каналам пропорционально их ёмкости.
  send(amount, { now = this.time } = {}) {
    const alive = [...this.channels.values()].filter((c) => !this.dead.has(c.id));
    if (!alive.length) {
      return { sent: 0, reason: 'все каналы магистрали недоступны — нужен запасной путь' };
    }
    let total = Math.max(0, Number(amount) || 0);
    const want = total;
    const capacitySum = alive.reduce((acc, c) => acc + c.capacity, 0) || 1;
    const per = alive.map((c) => ({ ch: c, share: (c.capacity / capacitySum) * want }));
    let sent = 0;
    for (const { ch, share } of per) {
      const real = ch.push(share, { now });
      sent += real;
      total -= real;
    }
    this.time = Math.max(this.time, now);
    return {
      sent: Number(sent.toFixed(3)),
      short: Number(Math.max(0, want - sent).toFixed(3)),
      channels: alive.length,
      latencySec: Number(Math.max(...alive.map((c) => c.totalLatency())).toFixed(4)),
    };
  }

  advance(now) {
    let done = 0;
    for (const c of this.channels.values()) done += c.advance(now);
    this.time = Math.max(this.time, now);
    return Number(done.toFixed(3));
  }

  status() {
    return {
      id: this.id, kind: this.kind,
      channels: [...this.channels.values()].map((c) => ({ ...c.stats(), dead: this.dead.has(c.id) })),
      alive: this.channels.size - this.dead.size,
      capacity: [...this.channels.values()]
        .filter((c) => !this.dead.has(c.id))
        .reduce((acc, c) => acc + c.capacity, 0),
    };
  }
}

// ---------------------------------------------------------------------------
// Доставка контента: очередь с честной оценкой «когда будет»
// ---------------------------------------------------------------------------
export class DeliveryQueue {
  constructor() {
    this.items = new Map();   // id -> { id, kind, bytes, priority, sentAt, etaSec, done, at }
    this.time = 0;
    this.completed = 0;
  }

  // Поставить контент в очередь. bytes — размер в КБ, trunk — магистраль данных.
  enqueue({ id = 'asset', kind = 'model', bytes = 100, priority = 'normal', trunk = null } = {}) {
    const size = Math.max(1, Number(bytes) || 1);
    const cap = trunk ? Math.max(EPS, trunk.status().capacity) : 100;
    const latency = trunk ? Math.max(...trunk.status().channels.map((c) => c.latencySec), 0) : 0;
    const etaSec = Number((size / cap + latency).toFixed(3));
    this.items.set(String(id), {
      id: String(id), kind: String(kind), bytes: size,
      priority: String(priority), sentAt: this.time,
      etaSec, done: false, at: null,
    });
    return { id: String(id), etaSec, priority: String(priority) };
  }

  tick(dt) {
    this.time += Math.max(0, Number(dt) || 0);
    const ready = [];
    // Приоритет влияет на порядок готовности: критичное доезжает первым
    const sorted = [...this.items.values()]
      .filter((it) => !it.done)
      .sort((a, b) => (BRIDGE_PRIORITIES[a.priority] ?? 2) - (BRIDGE_PRIORITIES[b.priority] ?? 2));
    for (const it of sorted) {
      const wait = Math.max(0, this.time - it.sentAt);
      if (wait + EPS >= it.etaSec) {
        it.done = true;
        it.at = Number(this.time.toFixed(3));
        this.completed += 1;
        ready.push({ id: it.id, kind: it.kind, at: it.at });
      }
    }
    return ready;
  }

  // Сколько ещё ждать: конкретное число секунд, а не «скоро»
  remaining(id) {
    const it = this.items.get(String(id));
    if (!it) return null;
    if (it.done) return { id: it.id, done: true, waitSec: 0 };
    return { id: it.id, done: false, waitSec: Number(Math.max(0, it.etaSec - (this.time - it.sentAt)).toFixed(3)) };
  }

  pending() {
    return [...this.items.values()].filter((it) => !it.done)
      .sort((a, b) => (BRIDGE_PRIORITIES[a.priority] ?? 2) - (BRIDGE_PRIORITIES[b.priority] ?? 2))
      .map((it) => ({ id: it.id, kind: it.kind, waitSec: Number(Math.max(0, it.etaSec - (this.time - it.sentAt)).toFixed(3)) }));
  }

  stats() {
    return {
      queued: this.pending().length, completed: this.completed,
      total: this.items.size,
    };
  }
}

// ---------------------------------------------------------------------------
// Магистральная сеть: узлы + магистрали + очередь доставки в одном месте
// ---------------------------------------------------------------------------
export class BridgeGrid {
  constructor({ seed = 2026 } = {}) {
    this.seed = Number(seed) || 2026;
    this.hubs = new Map();
    this.trunks = new Map();
    this.delivery = new DeliveryQueue();
    this.time = 0;
    this.history = [];
  }

  addHub(opts = {}) {
    const hub = opts instanceof Hub ? opts : new Hub(opts);
    this.hubs.set(hub.id, hub);
    return hub.stats();
  }

  addTrunk(opts = {}) {
    const trunk = opts instanceof Trunk ? opts : new Trunk(opts);
    this.trunks.set(trunk.id, trunk);
    return trunk.status();
  }

  trunk(id) {
    const t = this.trunks.get(String(id));
    if (!t) throw new RatCoreError('RC-104', `Магистрали "${id}" нет`, 'Создай её: bridge.grid.addTrunk.');
    return t;
  }

  hub(id) {
    const h = this.hubs.get(String(id));
    if (!h) throw new RatCoreError('RC-104', `Узла "${id}" нет`, 'Создай его: bridge.grid.addHub.');
    return h;
  }

  // Один шаг мира: питание по узлам, движение груза по магистралям,
  // готовность контента. Всё за один детерминированный вызов.
  tick(dt = 1 / 60) {
    const sec = Math.max(0, Number(dt) || 0);
    this.time += sec;
    const energy = [];
    for (const hub of this.hubs.values()) {
      const grants = hub.tick(sec);
      if (grants.length) energy.push({ hub: hub.id, grants });
    }
    const moved = [];
    for (const trunk of this.trunks.values()) {
      const done = trunk.advance(this.time);
      if (done > 0) moved.push({ trunk: trunk.id, delivered: done });
    }
    const ready = this.delivery.tick(sec);
    const step = { t: Number(this.time.toFixed(3)), energy, moved, ready };
    this.history.push(step);
    if (this.history.length > 240) this.history.shift();
    return step;
  }

  // Сводка «как дела у снабжения» — для HUD и для ИИ
  status() {
    return {
      time: Number(this.time.toFixed(3)),
      hubs: [...this.hubs.values()].map((h) => h.stats()),
      trunks: [...this.trunks.values()].map((t) => t.status()),
      delivery: this.delivery.stats(),
      brownout: [...this.hubs.values()].some((h) => h.stored / h.capacity < 0.15),
    };
  }
}
