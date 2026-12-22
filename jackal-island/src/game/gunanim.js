// Ключевые кадры перезарядки и передёргивания для оружия игрока.
// Игре нужны моменты, когда патроны оказываются в оружии, отрисовке — позы и звуки.
import { ARSENAL } from '../data/arsenal.js';
import { buildReload, buildCycle } from '../data/reloads.js';

const cache = new Map();

function build(item, count) {
  const def = ARSENAL[item.model];
  return buildReload(count ? { ...def, loadCount: count } : def);
}

// count — сколько патронов не хватает: у дробовика их заряжают по одному.
export function reloadPlan(item, count) {
  const shells = ARSENAL[item.model].reload === 'shells';
  const n = shells ? Math.max(1, Math.min(count, ARSENAL[item.model].capacity)) : 0;
  const key = `${item.key}:${n}`;
  let plan = cache.get(key);
  if (!plan) {
    const tl = build(item, n);
    const full = shells ? build(item, ARSENAL[item.model].capacity).duration : tl.duration;
    plan = { tl, time: (item.reload * tl.duration) / full, interruptible: shells };
    cache.set(key, plan);
  }
  return plan;
}

const cycles = new Map();

export function cyclePlan(item) {
  let tl = cycles.get(item.key);
  if (tl === undefined) {
    tl = buildCycle(ARSENAL[item.model]);
    cycles.set(item.key, tl);
  }
  return tl;
}
