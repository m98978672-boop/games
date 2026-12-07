/* ============================================================
   RAT CITY — логика бота (bot/src/game-logic.mjs)
   ------------------------------------------------------------
   Чистые функции без сети и Telegram:
     • профиль игрока и его обновление;
     • «выбор дня» — тот же генератор, что в игре;
     • начисление результата выбора;
     • ежедневная награда и лидерборд.
   Благодаря этому всё тестируется без токена и интернета.
   ============================================================ */
import { createRequire } from 'node:module';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const require = createRequire(import.meta.url);
const __dirname = path.dirname(fileURLToPath(import.meta.url));
const CORE = require(path.join(__dirname, '../../src/core.js'));

export const DAY_MS = 24 * 60 * 60 * 1000;

export function createProfile({ id, name, gangId }) {
  const gang = CORE.GANGS.find((g) => g.id === gangId) || CORE.GANGS[0];
  return {
    schema: 'rat-city-bot-profile/1',
    id: String(id),
    name: String(name || 'Крыс').slice(0, 24),
    gangId: gang.id,
    districtId: 'docks',
    cash: CORE.DEFAULT_STATS.cash,
    bank: 0,
    hunger: CORE.DEFAULT_STATS.hunger,
    energy: CORE.DEFAULT_STATS.energy,
    heat: CORE.DEFAULT_STATS.heat,
    health: CORE.DEFAULT_STATS.health,
    respect: 0,
    businesses: [],
    solved: 0,
    right: 0,
    dailyAt: 0,
    dailyStake: 0,
    activeChoice: null,
    createdAt: Date.now(),
  };
}

/** «Выбор дня»: seed зависит от даты, пользователя и его профиля. */
export function dailyChoice(profile, now = Date.now()) {
  const day = Math.floor(now / DAY_MS);
  const kind = ['quick', 'blink', 'heist', 'moral'][day % 4];
  const district = CORE.MAP.districts[day % CORE.MAP.districts.length];
  const choice = CORE.generateChoice({
    kind,
    districtId: district.id,
    playerSeed: profile.id + '|' + profile.gangId + '|' + (profile.respect || 0),
    time: day,
    note: 'daily',
  });
  const base = {
    id: 'daily-' + day + '-' + CORE.hashString(profile.id + day).toString(16),
    choice,
    openedAt: now,
    ttlMs: choice.ttlMs,
  };
  // «Не лезть» остаётся; действовать можно только пока окно живо.
  return {
    ...base,
    state: 'open',
    result: null,
    /** Сколько миллисекунд осталось у исчезающего варианта. */
    leftMs(nowMs = Date.now()) {
      return Math.max(0, base.ttlMs - (nowMs - base.openedAt));
    },
    expired(nowMs = Date.now()) {
      return nowMs - base.openedAt > base.ttlMs;
    },
  };
}

/** Собрать callback_data для вариантов: короткие и предсказуемые. */
export function choiceButtons(choiceId) {
  return {
    inline_keyboard: [
      [{ text: 'Действовать', callback_data: 'choice:act:' + choiceId }],
      [{ text: 'Не лезть', callback_data: 'choice:ignore:' + choiceId }],
    ],
  };
}

/**
 * Разрешить выбор и записать итог в профиль.
 * Возвращает { profile, result } — профиль мутирует (как в игре).
 */
export function applyChoice(profile, choiceState, pickId, now = Date.now()) {
  const elapsed = now - choiceState.openedAt;
  const result = CORE.resolveChoice(choiceState.choice, pickId, {
    cash: profile.cash,
    bank: profile.bank,
    hunger: profile.hunger,
    energy: profile.energy,
    heat: profile.heat,
    health: profile.health,
    respect: profile.respect,
  }, elapsed);
  const next = { ...profile };
  next.cash = result.stats.cash;
  next.heat = result.stats.heat;
  next.respect = result.stats.respect;
  next.solved = (profile.solved || 0) + 1;
  if (result.correct) next.right = (profile.right || 0) + 1;
  return { profile: next, result };
}

/** Ежедневная награда: 250 ₽ раз в сутки (по UTC). */
export function claimDaily(profile, now = Date.now()) {
  const today = Math.floor(now / DAY_MS);
  const last = Math.floor((profile.dailyAt || 0) / DAY_MS);
  if (last === today) {
    return { ok: false, reason: 'already', nextInMs: DAY_MS - (now % DAY_MS), profile };
  }
  const profileNext = { ...profile, cash: profile.cash + 250, dailyAt: now };
  return { ok: true, amount: 250, profile: profileNext };
}

export function serializeChoice(state) {
  return {
    id: state.id,
    kind: state.choice.kind,
    districtName: state.choice.districtName,
    text: state.choice.text,
    topic: state.choice.topic,
    actionLabel: state.choice.action.label,
    ttlMs: state.choice.ttlMs,
    openedAt: state.openedAt,
    choice: state.choice,
  };
}

export function deserializeChoice(state) {
  if (!state) return null;
  return {
    id: state.id,
    choice: state.choice,
    openedAt: state.openedAt,
    ttlMs: state.ttlMs,
    state: 'open',
    result: null,
    leftMs(nowMs = Date.now()) { return Math.max(0, state.ttlMs - (nowMs - state.openedAt)); },
    expired(nowMs = Date.now()) { return nowMs - state.openedAt > state.ttlMs; },
  };
}

export function formatProfile(profile) {
  const gang = CORE.GANGS.find((g) => g.id === profile.gangId) || CORE.GANGS[0];
  const district = CORE.MAP.districts.find((d) => d.id === profile.districtId) || CORE.MAP.districts[0];
  const solved = profile.solved || 0;
  const rightPercent = solved ? Math.round(((profile.right || 0) / solved) * 100) : 0;
  return {
    name: profile.name,
    gang: gang.emoji + ' ' + gang.name,
    district: district.emoji + ' ' + district.name,
    cash: profile.cash,
    bank: profile.bank,
    hunger: Math.round(profile.hunger),
    energy: Math.round(profile.energy),
    heat: Math.round(profile.heat),
    health: Math.round(profile.health),
    respect: profile.respect,
    solved,
    rightPercent,
    businesses: (profile.businesses || []).length ? profile.businesses.map((b) => (b.emoji || '💼') + ' ' + (b.name || b)).join(', ') : 'пока нет',
  };
}

export function leaderboardRows(profiles) {
  return profiles.map((p, i) => {
    const medal = i === 0 ? '🥇' : i === 1 ? '🥈' : i === 2 ? '🥉' : (i + 1) + '.';
    const gang = CORE.GANGS.find((g) => g.id === p.gangId);
    return `${medal} <b>${escapeHtml(p.name)}</b> — ${p.respect} ув. · выборы ${p.right || 0}/${p.solved || 0} ${gang ? gang.emoji : ''}`;
  });
}

export function escapeHtml(text) {
  return String(text == null ? '' : text)
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;');
}

/** Простая подстановка {ключей} в шаблон. */
export function fillTemplate(template, values) {
  return String(template).replace(/\{(\w+)\}/g, (m, key) => (values[key] != null ? String(values[key]) : m));
}

export { CORE };
