// RatCore Pack [assist] — Быстрый помощник: правила решают кадр, память хранит
// опыт, модель зовут только когда без неё нельзя.
// ------------------------------------------------------------
// Требование владельца: «быстро, чётко, грамотно, с памятью».
// Отсюда три слоя и жёсткие правила, кто за что отвечает:
//
//   1. МГНОВЕННЫЙ слой (правила, ~0.1 мс). Смотрит на состояние и выдаёт
//      подсказку сразу, в том же кадре. Никакой сети, никаких моделей.
//   2. ПАМЯТЬ (кольцевой буфер событий + сводка). Что уже подсказали, что
//      сработало, чего игрок не любит. Ограничено по размеру, чтобы не росла.
//   3. МЕДЛЕННЫЙ слой (внешний советник, опционально). Вызывается ТОЛЬКО
//      когда правила не справились И есть запас времени. С кэшем по
//      ситуации — повторная та же ситуация не ждёт модель снова.
//
// Гарантии:
//   • `advise()` никогда не бросает исключение из-за отсутствия модели —
//     помощник обязан работать офлайн.
//   • Ответ всегда содержит `source: 'rules' | 'memory' | 'model' | 'cache'`,
//     чтобы было видно, откуда взялась подсказка.
//   • Бюджет: не больше `maxAdvicePerSec` подсказок в секунду, чтобы не
//     заваливать игрока и не жечь кадры.

import { RatCoreError } from '../core/seal.js';

const EPS = 1e-6;

export const HINT_LEVELS = ['none', 'nudge', 'hint', 'full'];

function round(v, d = 3) {
  return Number(Number(v).toFixed(d));
}

// ---------------------------------------------------------------------------
// Память помощника: события, статистика срабатываний, «не любит»
// ---------------------------------------------------------------------------
export class AssistantMemory {
  constructor({ size = 240, dislikesLimit = 24 } = {}) {
    this.size = Math.max(8, Number(size) | 0 || 240);
    this.events = [];                  // кольцо последних событий
    this.bySituation = new Map();      // ситуация -> { shown, helped, ignored }
    this.dislikes = new Map();         // id подсказки -> сколько раз проигнорировали
    this.dislikesLimit = Math.max(1, Number(dislikesLimit) | 0 || 24);
    this.total = 0;
  }

  remember(event) {
    const e = { at: this.total, ...event };
    this.events.push(e);
    if (this.events.length > this.size) this.events.shift();
    this.total += 1;
    return e;
  }

  noteSituation(situation, outcome) {
    const s = this.bySituation.get(situation) || { shown: 0, helped: 0, ignored: 0 };
    s.shown += 1;
    if (outcome === 'helped') s.helped += 1;
    if (outcome === 'ignored') s.ignored += 1;
    this.bySituation.set(situation, s);
    return s;
  }

  noteIgnored(hintId) {
    const n = (this.dislikes.get(hintId) || 0) + 1;
    this.dislikes.set(hintId, n);
    // Старое забываем, чтобы память не превратилась в чёрный список навсегда
    if (this.dislikes.size > this.dislikesLimit) {
      const oldest = this.dislikes.keys().next().value;
      this.dislikes.delete(oldest);
    }
    return n;
  }

  // Помощник не должен повторять то, что игрок уже трижды проигнорировал
  isDisliked(hintId) {
    return (this.dislikes.get(hintId) || 0) >= 3;
  }

  // Востребованность подсказки: если она помогала — показываем охотнее
  effectiveness(situation) {
    const s = this.bySituation.get(situation);
    if (!s || !s.shown) return 0.5;
    return s.helped / Math.max(1, s.shown);
  }

  recent(n = 8) {
    return this.events.slice(-n);
  }

  stats() {
    return {
      events: this.events.length, total: this.total,
      situations: this.bySituation.size, disliked: this.dislikes.size,
    };
  }
}

// ---------------------------------------------------------------------------
// Быстрый помощник
// ---------------------------------------------------------------------------
export class FastAssistant {
  constructor({
    maxAdvicePerSec = 2,
    memory = null,
    advisor = null,        // (situation) => string | Promise<string> | null
    cacheSize = 64,
    slowBudgetMs = 12,     // сколько ждём внешнего советника, не больше
  } = {}) {
    this.rules = [];
    // Проверка по устройству, а не по instanceof: модуль может быть собран
    // в бандл или воркер, и тогда строгая проверка класса отбросила бы
    // годную память (эта же ошибка уже была со скелетом).
    const memoryOk = memory && typeof memory.remember === 'function'
      && typeof memory.isDisliked === 'function' && typeof memory.effectiveness === 'function';
    this.memory = memoryOk ? memory : new AssistantMemory();
    // min 1 в секунду: 0 означал бы «без предела», но тогда троттлинг
    // терял смысл. Хочешь тишины — не добавляй правил.
    this.maxAdvicePerSec = Math.max(1, Number(maxAdvicePerSec) || 2);
    this.advisor = typeof advisor === 'function' ? advisor : null;
    this.cacheSize = Math.max(4, Number(cacheSize) | 0 || 64);
    this.cache = new Map();     // ситуация -> подсказка
    this.slowBudgetMs = Math.max(1, Number(slowBudgetMs) || 12);
    this.shownAt = [];
    this.shownHistory = [];   // что реально показали и когда (для кулдаунов)
    this.time = 0;
    this.counters = { shown: 0, cached: 0, byModel: 0, byRules: 0, throttled: 0 };
    this.pending = null;        // незавершённая медленная подсказка
  }

  // Правило: { id, situation, when(state) -> bool, text(state) -> string, level }
  addRule(rule) {
    if (!rule || !rule.id || typeof rule.when !== 'function' || typeof rule.text !== 'function') {
      throw new RatCoreError('RC-104', 'Правило помощника неполное', 'Нужны id, when(state) и text(state).');
    }
    this.rules.push({
      id: String(rule.id),
      situation: String(rule.situation || rule.id),
      level: HINT_LEVELS.includes(rule.level) ? rule.level : 'hint',
      cooldownSec: Math.max(0, Number(rule.cooldownSec) || 3),
      when: rule.when,
      text: rule.text,
      weight: Number(rule.weight) || 1,
    });
    return { rules: this.rules.length };
  }

  ruleList() {
    return this.rules.map((r) => ({ id: r.id, situation: r.situation, level: r.level, cooldownSec: r.cooldownSec }));
  }

  // Основной вход. state — произвольный объект состояния игры.
  // Возвращает подсказку СРАЗУ (правила/память/кэш) либо ответ «пока ничего».
  advise(state = {}, { dt = 1 / 60 } = {}) {
    // null и мусор — законный вход: помощник не должен ронять кадр
    // из-за того, что игру вызвали до инициализации состояния.
    const st = state && typeof state === 'object' ? state : {};
    this.time += Math.max(0, Number(dt) || 0);
    this.shownAt = this.shownAt.filter((t) => this.time - t < 1);

    // 1) Правила: детерминированно, быстро, в том же кадре
    const matched = [];
    for (const rule of this.rules) {
      let hit = false;
      try {
        hit = Boolean(rule.when(st));
      } catch (err) {
        hit = false;   // правило не должно ронять игру
      }
      if (!hit) continue;
      if (this.memory.isDisliked(rule.id)) continue;
      // Кулдаун считаем только по реально показанным подсказкам этой
      // ситуации: иначе при потолке частоты они блокируют друг друга
      // навсегда (событие «показано» не пишется, а правило снова готово).
      const last = this.shownHistory.filter((e) => e.situation === rule.situation).pop();
      if (last && this.time - last.time < rule.cooldownSec) continue;
      matched.push(rule);
    }
    matched.sort((a, b) => (b.weight * this.memory.effectiveness(b.situation))
      - (a.weight * this.memory.effectiveness(a.situation)));

    if (matched.length) {
      const rule = matched[0];
      const text = String(rule.text(st) || '').slice(0, 400);
      if (!text) {
        // Правило сработало, но сказать нечего — не тратим кадр и
        // не помечаем ситуацию как «показанную».
        return this.empty('rules-empty');
      }
      this.counters.byRules += 1;
      return this.deliver({
        id: rule.id, situation: rule.situation, level: rule.level,
        text, source: 'rules',
      });
    }

    // 2) Кэш: та же ситуация уже объяснялась моделью — отвечаем мгновенно
    const situation = this.situationOf(st);
    if (situation && this.cache.has(situation)) {
      this.counters.cached += 1;
      return this.deliver({
        id: `cache:${situation}`, situation,
        level: 'hint', text: this.cache.get(situation), source: 'cache',
      });
    }

    // 3) Медленный слой: только если есть советник и не превышен бюджет
    if (this.advisor && situation && !this.pending) {
      const started = Date.now();
      let answer = null;
      try {
        answer = this.advisor(situation);
      } catch (err) {
        answer = null;
      }
      if (answer && typeof answer.then === 'function') {
        // Асинхронный советник не должен задерживать кадр: результат придёт
        // в следующий раз, а сейчас отвечаем «пока ничего».
        this.pending = answer
          .then((text) => {
            if (text) this.rememberAnswer(situation, String(text));
            return text;
          })
          .catch(() => null)
          .finally(() => { this.pending = null; });
        return this.empty('model-pending');
      }
      if (answer && Date.now() - started <= this.slowBudgetMs) {
        this.counters.byModel += 1;
        this.rememberAnswer(situation, String(answer));
        return this.deliver({
          id: `model:${situation}`, situation, level: 'hint',
          text: String(answer).slice(0, 400), source: 'model',
        });
      }
    }

    return this.empty('nothing');
  }

  situationOf(state) {
    // Ситуацию описываем коротко и стабильно: одинаковое положение дел
    // должно давать одинаковый ключ кэша.
    const parts = [];
    if (state.goalId) parts.push(`goal:${state.goalId}`);
    if (Number.isFinite(state.energy)) parts.push(`e:${Math.round(state.energy / 10)}`);
    if (Number.isFinite(state.stuckSec) && state.stuckSec > 5) parts.push('stuck');
    if (state.lastEvent) parts.push(String(state.lastEvent).slice(0, 24));
    return parts.join('|') || '';
  }

  rememberAnswer(situation, text) {
    this.cache.set(situation, text);
    if (this.cache.size > this.cacheSize) {
      const oldest = this.cache.keys().next().value;
      this.cache.delete(oldest);
    }
  }

  deliver(hint) {
    if (this.shownAt.length >= Math.ceil(this.maxAdvicePerSec)) {
      this.counters.throttled += 1;
      return this.empty('throttled');
    }
    this.shownAt.push(this.time);
    this.shownHistory.push({ time: this.time, situation: hint.situation, hintId: hint.id });
    if (this.shownHistory.length > 64) this.shownHistory.shift();
    this.counters.shown += 1;
    this.memory.remember({ time: this.time, hintId: hint.id, situation: hint.situation, source: hint.source });
    return { ...hint, time: round(this.time), throttled: false };
  }

  empty(reason) {
    return { text: '', level: 'none', source: 'nothing', reason, time: round(this.time) };
  }

  // Обратная связь: помогло или проигнорировали. Влияет на будущие подсказки.
  feedback({ hintId, situation, outcome = 'helped' } = {}) {
    if (situation) this.memory.noteSituation(situation, outcome);
    if (outcome === 'ignored' && hintId) this.memory.noteIgnored(hintId);
    return this.memory.stats();
  }

  // Сводка для ИИ и HUD: что показано, что в кэше, что ждём
  report() {
    return {
      time: round(this.time), rules: this.rules.length,
      counters: { ...this.counters },
      memory: this.memory.stats(),
      cache: this.cache.size,
      waitingForModel: Boolean(this.pending),
    };
  }
}
