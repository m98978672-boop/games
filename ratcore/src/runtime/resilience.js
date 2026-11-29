// RatCore — Запасные пути: каскад отката, автосейв и понятные ошибки
// ------------------------------------------------------------
// Требование: «по запасам реши сам, добавь всё что нужно». Отсюда три
// независимых механизма, каждый из которых включается сам, без настройки.
//
//   1. `FallbackChain` — каскад: пробуем основной путь, при ошибке берём
//      следующий. Не «попробуем ещё раз», а именно переход на другой способ.
//      Пример: WebGPU → WebGL2 → Software → отказ с понятным текстом.
//   2. `AutoSave` — снимок состояния по таймеру и восстановление последнего
//      ЦЕЛОГО снимка. Битый снимок не затирает хороший.
//   3. `explainError` — перевод кода RC-1xx/2xx в человеческую инструкцию.
//      Игрок видит не «RC-201», а что случилось и что нажать.

import { RatCoreError } from '../core/seal.js';

const EPS = 1e-6;

// ---------------------------------------------------------------------------
// 1. Каскад путей
// ---------------------------------------------------------------------------
export class FallbackChain {
  constructor({ name = 'chain', onFallback = null } = {}) {
    this.name = String(name);
    this.links = [];
    this.current = -1;
    this.history = [];
    this.onFallback = typeof onFallback === 'function' ? onFallback : null;
  }

  // link: { id, probe() -> bool (доступен ли), init() -> ресурс, cost? }
  add(link) {
    if (!link || !link.id || typeof link.init !== 'function') {
      throw new RatCoreError('RC-104', 'Путь отката без id или init()',
        'Передай { id, init() } — init создаёт ресурс, probe проверяет доступность.');
    }
    this.links.push({
      id: String(link.id),
      probe: typeof link.probe === 'function' ? link.probe : () => true,
      init: link.init,
      // 0 — законная стоимость (самый дешёвый путь). Раньше `||` съедал её
      // и подставлял индекс, из-за чего порядок попыток путался.
      cost: link.cost != null && Number.isFinite(Number(link.cost)) ? Number(link.cost) : this.links.length,
    });
    // Дешёвые и быстрые пути — первыми, если порядок не задан явно
    this.links.sort((a, b) => a.cost - b.cost);
    return this;
  }

  // Пробуем по очереди. Возвращает { ok, id, resource, tried: [...] }
  init() {
    const tried = [];
    for (let i = 0; i < this.links.length; i++) {
      const link = this.links[i];
      const step = { id: link.id };
      try {
        if (!link.probe()) {
          step.skipped = true;
          tried.push(step);
          continue;
        }
        const resource = link.init();
        this.current = i;
        step.ok = true;
        tried.push(step);
        this.history.push({ at: Date.now(), id: link.id, ok: true, tried });
        return { ok: true, id: link.id, resource, tried };
      } catch (err) {
        step.ok = false;
        step.error = String((err && err.message) || err);
        tried.push(step);
        if (this.onFallback) this.onFallback(step);
      }
    }
    this.history.push({ at: Date.now(), id: null, ok: false, tried });
    return {
      ok: false, id: null, resource: null, tried,
      reason: 'все способы недоступны — сообщи игроку честно и предложи облегчённый режим',
    };
  }

  // Текущий путь упал во время работы — переключаемся на следующий живой
  degrade(reason = '') {
    const from = this.current >= 0 ? this.links[this.current].id : null;
    for (let i = this.current + 1; i < this.links.length; i++) {
      const link = this.links[i];
      try {
        if (!link.probe()) continue;
        const resource = link.init();
        this.current = i;
        this.history.push({ at: Date.now(), from, to: link.id, ok: true, reason });
        return { ok: true, from, to: link.id, resource };
      } catch (err) {
        continue;
      }
    }
    this.history.push({ at: Date.now(), from, to: null, ok: false, reason });
    return { ok: false, from, to: null, reason: 'запасных путей больше нет' };
  }

  status() {
    return {
      name: this.name,
      current: this.current >= 0 ? this.links[this.current].id : null,
      links: this.links.map((l) => l.id),
      fallbacks: this.history.filter((h) => h.to || h.from).length,
    };
  }
}

// ---------------------------------------------------------------------------
// 2. Автосейв: снимки с проверкой целостности
// ---------------------------------------------------------------------------
export class AutoSave {
  constructor({
    everySec = 15,
    slots = 3,
    store = null,                 // { read(key), write(key, text) } — например, localStorage-адаптер
    serialize = (s) => JSON.stringify(s),
    deserialize = (t) => JSON.parse(t),
  } = {}) {
    this.everySec = Math.max(1, Number(everySec) || 15);
    // slots: 0 невозможен — иначе некуда писать и восстановление пустое
    this.slots = Math.max(1, Number(slots) | 0 || 3);
    this.store = store || new Map();   // в памяти — тоже рабочий вариант
    this.serialize = serialize;
    this.deserialize = deserialize;
    this.elapsed = 0;
    this.saves = 0;
    this.lastSlot = -1;
    this.errors = [];
  }

  key(slot) {
    return `ratcore.autosave.${slot}`;
  }

  read(key) {
    if (this.store instanceof Map) return this.store.get(key) ?? null;
    if (this.store && typeof this.store.read === 'function') return this.store.read(key);
    return null;
  }

  write(key, value) {
    if (this.store instanceof Map) { this.store.set(key, value); return true; }
    if (this.store && typeof this.store.write === 'function') return this.store.write(key, value);
    return false;
  }

  // Вызывается каждый кадр. Сам решает, пора ли сохранять.
  tick(dt, snapshot) {
    this.elapsed += Math.max(0, Number(dt) || 0);
    if (this.elapsed < this.everySec) return null;
    this.elapsed = 0;
    return this.save(snapshot);
  }

  save(snapshot) {
    const slot = (this.lastSlot + 1) % this.slots;
    const payload = {
      v: 1, slot, at: Date.now(),
      data: snapshot,
      // Контрольная сумма: битый снимок не должен притворяться хорошим
      sum: AutoSave.checksum(this.serialize(snapshot || {})),
    };
    const text = JSON.stringify(payload);
    try {
      this.write(this.key(slot), text);
      this.lastSlot = slot;
      this.saves += 1;
      return { saved: true, slot, bytes: text.length };
    } catch (err) {
      this.errors.push(String((err && err.message) || err));
      return { saved: false, reason: 'запись не удалась, игра продолжается без снимка' };
    }
  }

  // Восстановление: берём самый свежий ЦЕЛЫЙ снимок, битые пропускаем.
  load() {
    const found = [];
    for (let slot = 0; slot < this.slots; slot++) {
      const text = this.read(this.key(slot));
      if (!text) continue;
      try {
        const payload = JSON.parse(text);
        const sum = AutoSave.checksum(this.serialize(payload.data || {}));
        if (payload.sum !== sum) {
          found.push({ slot, ok: false, reason: 'контрольная сумма не совпала' });
          continue;
        }
        found.push({ slot, ok: true, at: payload.at || 0, data: payload.data });
      } catch (err) {
        found.push({ slot, ok: false, reason: 'файл снимка испорчен' });
      }
    }
    const good = found.filter((f) => f.ok).sort((a, b) => b.at - a.at);
    return {
      restored: Boolean(good.length),
      slot: good.length ? good[0].slot : null,
      data: good.length ? good[0].data : null,
      skipped: found.filter((f) => !f.ok),
      slots: found.length,
    };
  }

  static checksum(text) {
    // FNV-1a 32 бита: быстро и достаточно, чтобы поймать повреждение
    let h = 0x811c9dc5;
    for (let i = 0; i < text.length; i++) {
      h ^= text.charCodeAt(i);
      h = (h + ((h << 1) + (h << 4) + (h << 7) + (h << 8) + (h << 24))) >>> 0;
    }
    return h >>> 0;
  }

  stats() {
    return { saves: this.saves, slots: this.slots, everySec: this.everySec, errors: this.errors.length };
  }
}

// ---------------------------------------------------------------------------
// 3. Понятные ошибки
// ---------------------------------------------------------------------------
export const ERROR_HELP = {
  'RC-101': {
    what: 'В движок попытались передать готовый меш «как есть», минуя конструктор.',
    todo: 'Собери модель через tools.build.primitive / fromRecipe — движок сам проверит геометрию.',
  },
  'RC-102': {
    what: 'Текстура пришла без печати подлинности.',
    todo: 'Сгенерируй её через tools.build.texGenerate и передавай хэндл, а не картинку напрямую.',
  },
  'RC-104': {
    what: 'Не найдено то, на что ссылается вызов (кость, клип, канал, правило).',
    todo: 'Проверь список: anim.status(), bridge.grid.status() или assist.report().',
  },
  'RC-105': {
    what: 'Печать уже выдана — повторно её получить нельзя.',
    todo: 'Это защита от подделки. Создай новый меш, а не пытайся переиспользовать старый.',
  },
  'RC-106': {
    what: 'Хэндл ссылается на запись, которой больше нет в хранилище.',
    todo: 'Пересобери модель из рецепта — запись была удалена или повреждена.',
  },
  'RC-108': {
    what: 'Модуль отключён политикой «нулевой стоимости».',
    todo: 'Включи его в профиле движка: packs: ["pack:..."] при создании createEngine.',
  },
  'RC-201': {
    what: 'Геометрия не годится: слишком мало вершин или вырожденный контур.',
    todo: 'Увеличь число сегментов или упрости контур (убери точки на одной прямой).',
  },
  'RC-204': {
    what: 'Модель тяжелее бюджета треугольников.',
    todo: 'Уменьши segments, включи Greedy Meshing или построй упрощённый уровень (LOD).',
  },
};

export function explainError(code, { detail = '' } = {}) {
  const c = String(code || '').toUpperCase();
  const help = ERROR_HELP[c];
  if (!help) {
    return {
      code: c || 'RC-???',
      what: 'Неизвестная ошибка движка.',
      todo: 'Сохрани текст целиком и передай разработчику — по коду не нашлось инструкции.',
      detail: String(detail || ''),
      severity: 'unknown',
    };
  }
  const severity = c === 'RC-101' || c === 'RC-105' ? 'critical' : 'recoverable';
  return {
    code: c,
    what: help.what,
    todo: help.todo,
    detail: String(detail || ''),
    severity,
    // Готовая фраза для игрока: без кодов и внутренних терминов
    playerMessage: `${help.what} Что сделать: ${help.todo}`,
  };
}

// Обёртка для вызова инструмента: ошибка превращается в понятный ответ,
// а не в необработанное исключение посреди кадра.
export function guardCall(fn, { onError = null } = {}) {
  return function guarded(...args) {
    try {
      return fn.apply(this, args);
    } catch (err) {
      const code = (err && err.code) || 'RC-???';
      const explained = explainError(code, { detail: (err && err.message) || '' });
      if (onError) onError(explained, err);
      return { ok: false, error: explained };
    }
  };
}
