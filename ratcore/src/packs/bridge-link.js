// RatCore Pack [pack:bridge] — Мост как канал с ДВУМЯ видами трафика.
// ------------------------------------------------------------
// Мост передаёт не только полезные данные (модели, текстуры, состояние,
// ввод), но и служебный трафик — то, без чего канал разваливается:
//
//   полезная нагрузка (data):  сама модель, кадр сцены, нажатие, событие;
//   служебный слой (control):  рукопожатие и версия протокола, подтверждение
//                              (ack), отказ (nack), отмена (cancel), «жив ли
//                              ты» (heartbeat), окно приёма (window =
//                              backpressure), ошибка, прощание.
//
// В сетях это называют control plane / data plane, и служебные пакеты
// составляют единицы процентов трафика, но именно они держат канал
// (см. замер в статье по SDN-видеоконференциям: control plane ≈ 3.5 %
// пакетов и 0.35 % байт). Поэтому здесь честно считается, сколько ушло
// на полезное, а сколько на службу: `stats().overheadPct`.
//
// Мост — это ещё и точка подмены транспорта (паттерн Bridge): игра
// работает с одним интерфейсом `link.*`, а транспорт может быть
// внутрипроцессным, через файлы (как описано в BRIDGE.md), через
// postMessage в iframe/воркер или вовсе заглушкой для тестов.
//
// Никаких внешних зависимостей, работа в браузере и Node 22.

import { RatCoreError } from '../core/seal.js';

export const FRAME_KINDS = Object.freeze([
  'hello', 'hello-ack', 'data', 'ack', 'nack', 'cancel', 'heartbeat', 'window', 'error', 'bye',
]);

export const CONTROL_KINDS = new Set(FRAME_KINDS.filter((k) => k !== 'data'));

export const LINK_STATES = Object.freeze(['new', 'handshake', 'open', 'degraded', 'dead', 'closed']);

export const PROTOCOL_VERSION = 1;

function nowMs(clock) {
  return typeof clock === 'function' ? clock() : Date.now();
}

// ---------------------------------------------------------------------------
// Транспорты: один интерфейс, разные способы доставки
// ---------------------------------------------------------------------------
export class Transport {
  constructor({ id = 'transport' } = {}) {
    this.id = String(id);
    this.handlers = [];
    this.started = false;
  }

  onMessage(fn) {
    if (typeof fn === 'function') this.handlers.push(fn);
    return this;
  }

  emit(text) {
    for (const fn of this.handlers) {
      try {
        fn(String(text));
      } catch (err) {
        // Транспорт не должен падать из-за обработчика
      }
    }
  }

  start() { this.started = true; return this; }
  stop() { this.started = false; return this; }
  send() { throw new RatCoreError('RC-104', 'Транспорт не реализует send', 'Возьми InProcTransport, FileTransport или PostMessageTransport.'); }
}

// Два конца в одном процессе: удобно для тестов и для «моста в самого себя»
export class InProcTransport extends Transport {
  constructor(opts = {}) {
    super(opts);
    this.peer = null;
    this.sent = 0;
    this.latencyMs = Math.max(0, Number(opts.latencyMs) || 0);
    this.pending = [];
  }

  static pair({ latencyMs = 0, idA = 'a', idB = 'b' } = {}) {
    const a = new InProcTransport({ id: idA, latencyMs });
    const b = new InProcTransport({ id: idB, latencyMs });
    a.peer = b;
    b.peer = a;
    return [a, b];
  }

  send(text) {
    if (!this.peer) throw new RatCoreError('RC-104', 'У транспорта нет второй стороны', 'Создай пару: InProcTransport.pair().');
    this.sent += String(text).length;
    const deliver = () => this.peer.emit(text);
    if (this.latencyMs > 0) this.pending.push({ at: this.latencyMs, deliver });
    else deliver();
    return String(text).length;
  }

  // Продвинуть отложенную доставку (для тестов с задержкой)
  pump(dtMs = 1) {
    const left = [];
    for (const item of this.pending) {
      item.at -= dtMs;
      if (item.at <= 0) item.deliver();
      else left.push(item);
    }
    this.pending = left;
    return this.pending.length;
  }
}

// Файловый транспорт: то, что в BRIDGE.md было описано, но не работало.
// Пишет кадры в out/, читает in/. Атомарная запись через временный файл.
export class FileTransport extends Transport {
  constructor({ id = 'file', dirIn = null, dirOut = null, fs = null, path = null } = {}) {
    super({ id });
    this.dirIn = dirIn;
    this.dirOut = dirOut;
    this.fs = fs;         // модуль node:fs, передаётся снаружи
    this.path = path;     // модуль node:path
    this.seq = 0;
    this.cursor = 0;
  }

  send(text) {
    if (!this.fs || !this.dirOut) {
      throw new RatCoreError('RC-104', 'Файловый транспорт не настроен', 'Передай fs, path, dirIn и dirOut.');
    }
    const name = `${String(this.seq++).padStart(6, '0')}.json`;
    const tmp = this.path.join(this.dirOut, `.tmp-${name}`);
    const final = this.path.join(this.dirOut, name);
    this.fs.writeFileSync(tmp, String(text), 'utf8');
    this.fs.renameSync(tmp, final);   // атомарно: получатель не увидит полуфайл
    return String(text).length;
  }

  // Читает новые файлы из in/ по порядку номеров
  pump() {
    if (!this.fs || !this.dirIn) return 0;
    const files = this.fs.readdirSync(this.dirIn).filter((f) => /^\d{6}\.json$/.test(f)).sort();
    let delivered = 0;
    for (const f of files) {
      const n = Number(f.slice(0, 6));
      if (n < this.cursor) continue;
      const text = this.fs.readFileSync(this.path.join(this.dirIn, f), 'utf8');
      this.cursor = n + 1;
      this.emit(text);
      delivered += 1;
    }
    return delivered;
  }
}

// postMessage: iframe, воркер, окно. Работает и в браузере, и в Node-воркере.
export class PostMessageTransport extends Transport {
  constructor({ id = 'postmessage', port = null, target = null } = {}) {
    super({ id });
    this.port = port;
    this.target = target;
  }

  start() {
    super.start();
    if (this.port && typeof this.port.addEventListener === 'function') {
      this.listener = (event) => this.emit(typeof event.data === 'string' ? event.data : JSON.stringify(event.data));
      this.port.addEventListener('message', this.listener);
    } else if (this.port && 'onmessage' in this.port) {
      this.port.onmessage = (event) => this.emit(typeof event.data === 'string' ? event.data : JSON.stringify(event.data));
    }
    return this;
  }

  send(text) {
    const payload = String(text);
    if (this.port && typeof this.port.postMessage === 'function') this.port.postMessage(payload);
    else if (this.target && typeof this.target.postMessage === 'function') this.target.postMessage(payload, '*');
    else throw new RatCoreError('RC-104', 'Нет ни порта, ни цели для postMessage', 'Передай port (MessagePort) или target (window/worker).');
    return payload.length;
  }
}

// Прозрачный транспорт: ничего не доставляет, только считает кадры.
// Нужен, когда хотим увидеть «доп. трафик» отдельно от полезной нагрузки
// и отдельно от фактической доставки.
export class CountingTransport extends Transport {
  constructor({ id = 'counting', latencyMs = 0 } = {}) {
    super({ id });
    this.frames = [];
    this.sent = 0;
    this.latencyMs = Math.max(0, Number(latencyMs) || 0);
    this.pending = [];
  }

  send(text) {
    const payload = String(text);
    this.frames.push({ at: this.sent, text: payload, size: payload.length });
    this.sent += payload.length;
    return payload.length;
  }

  // Ответить на конкретный кадр так, будто он вернулся от второй стороны
  reply(index, text) {
    const item = this.frames[index];
    if (!item) return false;
    this.emit(String(text));
    return true;
  }

  kindCounts() {
    const out = {};
    for (const f of this.frames) {
      try {
        const k = JSON.parse(f.text).k;
        out[k] = (out[k] || 0) + 1;
      } catch (err) {
        out.unparsed = (out.unparsed || 0) + 1;
      }
    }
    return out;
  }
}

// ---------------------------------------------------------------------------
// Мост: рукопожатие, подтверждения, окно, heartbeat, отмена, учёт трафика
// ---------------------------------------------------------------------------
export class BridgeLink {
  constructor({
    id = 'link', transport = null, peer = 'peer', clock = null,
    windowSize = 8, heartbeatSec = 1, timeoutSec = 3, maxRetries = 3, maxQueue = 256,
    capabilities = [], onPayload = null, onEvent = null,
  } = {}) {
    if (!transport) throw new RatCoreError('RC-104', 'Мосту нужен транспорт', 'Передай transport: InProcTransport / FileTransport / PostMessageTransport.');
    this.id = String(id);
    this.transport = transport;
    this.peer = String(peer);
    this.clock = clock;
    this.windowSize = Math.max(1, Number(windowSize) | 0 || 8);
    this.heartbeatSec = Math.max(0.05, Number(heartbeatSec) || 1);
    this.timeoutSec = Math.max(this.heartbeatSec, Number(timeoutSec) || 3);
    this.maxRetries = Math.max(1, Number(maxRetries) | 0 || 3);
    // Предел очереди: иначе игра, которая шлёт каждый кадр, съест память.
    // Переполнение — честный отказ с причиной, а не тихий рост.
    this.maxQueue = Math.max(1, Number(maxQueue) | 0 || 256);
    this.capabilities = Array.isArray(capabilities) ? [...capabilities] : [];
    this.onPayload = typeof onPayload === 'function' ? onPayload : null;
    this.onEvent = typeof onEvent === 'function' ? onEvent : null;

    this.state = 'new';
    this.seq = 0;
    this.inflight = new Map();      // seq -> { payload, sentAt, attempts, id }
    this.seen = new Set();          // защита от повторов
    this.seenOrder = [];
    this.queue = [];                // что отложено из-за окна (backpressure)
    this.events = [];
    this.remoteCapabilities = [];
    this.lastHeard = 0;
    this.lastHeartbeat = 0;
    this.counters = { payloadBytes: 0, controlBytes: 0 };
    this.frames = Object.fromEntries(FRAME_KINDS.map((k) => [k, 0]));
    this.received = 0;

    this.transport.onMessage((text) => this.receive(text));
  }

  // ---- служебный слой -----------------------------------------------------
  stamp() {
    return nowMs(this.clock);
  }

  event(kind, detail = {}) {
    // `kind` события идёт ПОСЛЕ detail: в detail бывает поле kind (тип кадра),
    // и раньше оно молча перетирало тип события — журнал терял transport-error.
    const e = { ...detail, kind, t: this.stamp(), link: this.id };
    this.events.push(e);
    if (this.events.length > 200) this.events.shift();
    if (this.onEvent) {
      try { this.onEvent(e); } catch (err) { void err; }
    }
    return e;
  }

  // Отправка кадра: сам считает, сколько байт ушло на службу, а сколько на данные
  transmit(frame) {
    let text;
    try {
      text = JSON.stringify(frame);
    } catch (err) {
      // Круговая ссылка в полезной нагрузке: честно говорим, а не роняем игру
      this.event('encode-failed', { why: 'полезная нагрузка не сериализуется' });
      throw new RatCoreError('RC-104', 'Полезная нагрузка не сериализуется',
        'Убери круговые ссылки из payload: JSON не умеет их записывать.');
    }
    const isControl = CONTROL_KINDS.has(frame.k) || frame.k !== 'data';
    if (isControl) this.counters.controlBytes += text.length;
    else this.counters.payloadBytes += text.length;
    this.frames[frame.k] = (this.frames[frame.k] || 0) + 1;
    try {
      this.transport.send(text);
    } catch (err) {
      // Канал упал: помечаем состояние и записываем событие, а не бросаем
      // исключение наружу посреди кадра. Вызывающий видит sent: false.
      this.state = this.state === 'open' ? 'degraded' : this.state;
      this.transportFailed = String((err && err.message) || err);
      this.event('transport-error', { why: this.transportFailed, frameKind: frame.k });
      return 0;
    }
    return text.length;
  }

  hello() {
    this.state = 'handshake';
    this.transmit({
      k: 'hello', v: PROTOCOL_VERSION, from: this.id, peer: this.peer,
      caps: this.capabilities, window: this.windowSize, t: this.stamp(),
    });
    this.event('hello-sent', { caps: this.capabilities.length });
    return { state: this.state, version: PROTOCOL_VERSION, capabilities: this.capabilities };
  }

  // ---- полезная нагрузка --------------------------------------------------
  send(payload, { id = null, deadlineSec = null } = {}) {
    if (this.state === 'dead' || this.state === 'closed') {
      return { sent: false, reason: `мост ${this.state}: сначала hello` };
    }
    if (this.inflight.size >= this.windowSize) {
      // Окно заполнено — это и есть backpressure: честно откладываем,
      // а не молча теряем.
      if (this.queue.length >= this.maxQueue) {
        this.event('queue-full', { maxQueue: this.maxQueue });
        return { sent: false, reason: `очередь переполнена (${this.maxQueue}) — кадр не принят`, dropped: true };
      }
      this.queue.push({ payload, id, deadlineSec });
      this.transmit({ k: 'window', from: this.id, peer: this.peer, free: 0, t: this.stamp() });
      this.event('backpressure', { queued: this.queue.length });
      return { sent: false, reason: 'окно заполнено — кадр ждёт подтверждений', queued: this.queue.length };
    }
    const before = this.inflight.size;
    const r = this.pushNow(payload, { id, deadlineSec });
    if (this.transportFailed && this.inflight.size > before) {
      // Транспорт не принял кадр — не оставляем его «в полёте» навсегда
      this.inflight.delete(r.seq);
      return { sent: false, seq: r.seq, reason: `транспорт недоступен: ${this.transportFailed}` };
    }
    return r;
  }

  pushNow(payload, { id = null, deadlineSec = null } = {}) {
    const seq = this.seq++;
    const frame = {
      k: 'data', seq, from: this.id, peer: this.peer,
      id, t: this.stamp(), payload,
    };
    if (deadlineSec != null) frame.deadlineSec = Number(deadlineSec);
    // ВАЖНО: регистрируем кадр ДО отправки. На синхронном транспорте
    // подтверждение может прийти прямо внутри transmit, и тогда ack
    // не нашёл бы кадр в списке «в полёте» (кадр считался бы неподтверждённым
    // навсегда и уходил в повтор).
    this.inflight.set(seq, { payload, id, sentAt: this.stamp(), attempts: 1, deadlineSec });
    this.transmit(frame);
    return { sent: true, seq, inflight: this.inflight.size };
  }

  ack(seq) {
    const item = this.inflight.get(seq);
    if (!item) return { acked: false, reason: 'такого кадра нет в полёте' };
    this.inflight.delete(seq);
    this.transmit({ k: 'ack', from: this.id, peer: this.peer, seq, t: this.stamp() });
    this.flushQueue();
    return { acked: true, seq, inflight: this.inflight.size };
  }

  nack(seq, reason = 'получатель не принял') {
    const item = this.inflight.get(seq);
    if (!item) return { retried: false, reason: 'такого кадра нет в полёте' };
    this.transmit({ k: 'nack', from: this.id, peer: this.peer, seq, why: reason, t: this.stamp() });
    return this.retry(seq, reason);
  }

  retry(seq, why = 'таймаут') {
    const item = this.inflight.get(seq);
    if (!item) return { retried: false };
    if (item.attempts >= this.maxRetries) {
      this.inflight.delete(seq);
      this.transmit({ k: 'error', from: this.id, peer: this.peer, seq, why, t: this.stamp() });
      this.event('gave-up', { seq, attempts: item.attempts, why });
      return { retried: false, gaveUp: true, attempts: item.attempts };
    }
    item.attempts += 1;
    item.sentAt = this.stamp();
    const frame = {
      k: 'data', seq, from: this.id, peer: this.peer, retry: item.attempts,
      id: item.id, t: this.stamp(), payload: item.payload,
    };
    this.transmit(frame);
    this.event('retry', { seq, attempt: item.attempts, why });
    return { retried: true, attempt: item.attempts };
  }

  cancel(idOrSeq, why = 'отменено отправителем') {
    let seq = null;
    if (typeof idOrSeq === 'number') seq = idOrSeq;
    else {
      for (const [s, item] of this.inflight) {
        if (item.id === idOrSeq) { seq = s; break; }
      }
      if (seq === null) {
        const before = this.queue.length;
        this.queue = this.queue.filter((q) => q.id !== idOrSeq);
        if (this.queue.length !== before) {
          this.transmit({ k: 'cancel', from: this.id, peer: this.peer, id: idOrSeq, why, t: this.stamp() });
          return { cancelled: true, inQueue: true };
        }
      }
    }
    if (seq === null) return { cancelled: false, reason: 'нечего отменять' };
    this.inflight.delete(seq);
    this.transmit({ k: 'cancel', from: this.id, peer: this.peer, seq, id: idOrSeq, why, t: this.stamp() });
    this.event('cancel', { seq, why });
    return { cancelled: true, seq };
  }

  flushQueue() {
    let sent = 0;
    while (this.queue.length && this.inflight.size < this.windowSize) {
      const next = this.queue.shift();
      this.pushNow(next.payload, next);
      sent += 1;
    }
    if (sent) this.event('queue-drained', { sent });
    return sendCount(sent);
  }

  // ---- приём --------------------------------------------------------------
  receive(text) {
    let frame;
    try {
      frame = JSON.parse(String(text));
    } catch (err) {
      this.transmit({ k: 'error', from: this.id, peer: this.peer, why: 'кадр не разобран', t: this.stamp() });
      return { ok: false, reason: 'кадр не разобран' };
    }
    this.lastHeard = this.stamp();

    switch (frame.k) {
      case 'hello': {
        this.remoteCapabilities = Array.isArray(frame.caps) ? frame.caps : [];
        this.state = 'open';
        this.transmit({
          k: 'hello-ack', v: PROTOCOL_VERSION, from: this.id, peer: this.peer,
          caps: this.capabilities, window: this.windowSize, t: this.stamp(),
        });
        this.event('open', { peerVersion: frame.v, caps: this.remoteCapabilities.length });
        return { ok: true, kind: 'hello', state: this.state };
      }
      case 'hello-ack': {
        this.remoteCapabilities = Array.isArray(frame.caps) ? frame.caps : [];
        this.state = 'open';
        this.event('open', { peerVersion: frame.v, caps: this.remoteCapabilities.length });
        return { ok: true, kind: 'hello-ack', state: this.state };
      }
      case 'data': {
        // Дубль: уже видели этот seq — молча подтверждаем и не отдаём повторно
        if (this.seen.has(frame.seq)) {
          this.transmit({ k: 'ack', from: this.id, peer: this.peer, seq: frame.seq, dup: true, t: this.stamp() });
          return { ok: true, kind: 'data', duplicate: true };
        }
        if (frame.deadlineSec != null && Number(frame.deadlineSec) > 0) {
          const ageSec = (this.stamp() - Number(frame.t || 0)) / 1000;
          if (ageSec > Number(frame.deadlineSec)) {
            this.transmit({ k: 'cancel', from: this.id, peer: this.peer, seq: frame.seq, why: 'просрочено', t: this.stamp() });
            this.event('expired', { seq: frame.seq, ageSec: Number(ageSec.toFixed(3)) });
            return { ok: false, kind: 'data', expired: true };
          }
        }
        this.seen.add(frame.seq);
        this.seenOrder.push(frame.seq);
        if (this.seenOrder.length > 512) this.seen.delete(this.seenOrder.shift());
        this.received += 1;
        this.transmit({ k: 'ack', from: this.id, peer: this.peer, seq: frame.seq, t: this.stamp() });
        if (this.onPayload) {
          try { this.onPayload(frame.payload, { seq: frame.seq, id: frame.id, retry: frame.retry || 0 }); } catch (err) { void err; }
        }
        return { ok: true, kind: 'data', seq: frame.seq };
      }
      case 'ack': {
        const item = this.inflight.get(frame.seq);
        if (item) {
          this.inflight.delete(frame.seq);
          this.flushQueue();
        }
        return { ok: true, kind: 'ack', seq: frame.seq, wasInflight: Boolean(item) };
      }
      case 'nack': {
        this.retry(frame.seq, frame.why || 'получатель не принял');
        return { ok: true, kind: 'nack', seq: frame.seq };
      }
      case 'cancel': {
        if (frame.seq != null) this.inflight.delete(frame.seq);
        if (frame.id) this.queue = this.queue.filter((q) => q.id !== frame.id);
        this.event('remote-cancel', { seq: frame.seq, id: frame.id, why: frame.why });
        return { ok: true, kind: 'cancel' };
      }
      case 'heartbeat': {
        this.transmit({ k: 'heartbeat', from: this.id, peer: this.peer, ack: true, t: this.stamp() });
        return { ok: true, kind: 'heartbeat' };
      }
      case 'window': {
        this.remoteWindow = Number(frame.free) || 0;
        return { ok: true, kind: 'window', free: this.remoteWindow };
      }
      case 'error': {
        this.event('remote-error', { why: frame.why, seq: frame.seq });
        this.state = this.state === 'open' ? 'degraded' : this.state;
        return { ok: false, kind: 'error', why: frame.why };
      }
      case 'bye': {
        this.state = 'closed';
        this.event('closed', { why: frame.why || '' });
        return { ok: true, kind: 'bye' };
      }
      default:
        return { ok: false, reason: `неизвестный кадр: ${frame.k}` };
    }
  }

  // ---- время: heartbeat, таймауты, повтор ---------------------------------
  tick(dtSec = 0) {
    const t = this.stamp();
    const dt = Math.max(0, Number(dtSec) || 0);
    this.lastHeartbeat += dt * 1000;
    const out = { heartbeats: 0, retries: 0, dead: false };

    if (this.state === 'open' || this.state === 'degraded') {
      if (this.lastHeartbeat >= this.heartbeatSec * 1000) {
        this.lastHeartbeat = 0;
        this.transmit({ k: 'heartbeat', from: this.id, peer: this.peer, t });
        out.heartbeats += 1;
      }
      // Молчание дольше таймаута — канал мёртв, это событие, а не тишина
      if (this.lastHeard && t - this.lastHeard > this.timeoutSec * 1000) {
        if (this.state !== 'dead') {
          this.state = 'dead';
          this.event('timeout', { silentMs: t - this.lastHeard });
          out.dead = true;
        }
      }
      // Повтор по таймауту: кадр висит слишком долго — шлём снова
      for (const [seq, item] of [...this.inflight]) {
        if (t - item.sentAt > this.timeoutSec * 1000) {
          const r = this.retry(seq, 'нет подтверждения');
          if (r.retried) out.retries += 1;
        }
      }
    }
    return out;
  }

  close(why = '') {
    const wasOpen = this.state;
    if (wasOpen !== 'closed') {
      this.transmit({ k: 'bye', from: this.id, peer: this.peer, why, t: this.stamp() });
    }
    this.state = 'closed';
    this.transport.stop();
    this.event('closed', { why });
    return { state: this.state };
  }

  // ---- честная статистика: сколько ушло на данные, а сколько на службу ----
  stats() {
    const payload = this.counters.payloadBytes;
    const control = this.counters.controlBytes;
    const total = payload + control;
    return {
      id: this.id, state: this.state,
      payloadBytes: payload, controlBytes: control, totalBytes: total,
      // Это и есть «доп. трафик»: доля служебных кадров
      overheadPct: total ? Number(((control / total) * 100).toFixed(2)) : 0,
      frames: { ...this.frames },
      inflight: this.inflight.size, queued: this.queue.length,
      received: this.received,
      window: this.windowSize, maxQueue: this.maxQueue,
      transportFailed: this.transportFailed || null,
      capabilities: this.remoteCapabilities,
      lastEvent: this.events.length ? this.events[this.events.length - 1].kind : null,
    };
  }

  // История служебных событий: видно, что происходило с каналом
  log(n = 10) {
    return this.events.slice(-n);
  }
}

function sendCount(n) {
  return { sent: n, queued: 0 };
}
