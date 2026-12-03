/* Профилировщик: где движок тормозит и что с этим делать.

   Почему отдельный модуль. «Ультра-оптимизировать» — это не флаг, а измерение.
   Человек видит «лаг»; сеть видит «работает». Разница между ними — числа:
   какие инструменты вызываются чаще всех, сколько миллисекунд съедают, что
   даёт 90% времени.

   Здесь три вещи, которые не угадываются:

     1. ГОРЯЧИЕ ТОЧКИ. 90% времени обычно в 2–3 инструментах. Показываем те,
        что вместе дают 80% времени, а не список всех подряд.
     2. ЦЕНА ОДНОГО ВЫЗОВА. Инструмент, который зовут 400 раз по 0.05 мс, не
        проблема; инструмент, который зовут 3 раза по 200 мс, — проблема.
     3. ЧТО СДЕЛАТЬ. Не «оптимизируйте», а конкретно: «build.combine 2.1 с на
        400 деталей — объединяй части заранее или уменьши число».

   Числа честные: это замеренные вызовы, а не оценки «на глаз». */

import { RatCoreError } from '../core/seal.js';

/** Процентиль по отсортированному массиву (без мутации входа). */
export function percentile(values, p) {
  if (!values.length) return null;
  const sorted = [...values].sort((a, b) => a - b);
  const idx = Math.min(sorted.length - 1, Math.max(0, Math.ceil((p / 100) * sorted.length) - 1));
  return sorted[idx];
}

/**
 * Разбор журнала вызовов: [{tool, costMs, tick}].
 * Возвращает картину по инструментам и горячие точки.
 */
export function profileCalls(log, { top = 8 } = {}) {
  const list = Array.isArray(log) ? log : [];
  if (!list.length) {
    return {
      calls: 0,
      tools: [],
      hot: [],
      verdict: 'журнал пуст: профилировать нечего. Сделай работу — потом смотри, что заняло время.',
    };
  }
  const byTool = new Map();
  let total = 0;
  for (const rec of list) {
    const ms = Number(rec.costMs) || 0;
    total += ms;
    const name = String(rec.tool || 'unknown');
    let t = byTool.get(name);
    if (!t) {
      t = { tool: name, calls: 0, totalMs: 0, maxMs: 0, costs: [] };
      byTool.set(name, t);
    }
    t.calls++;
    t.totalMs += ms;
    if (ms > t.maxMs) t.maxMs = ms;
    if (t.costs.length < 2000) t.costs.push(ms);
  }
  const tools = [...byTool.values()]
    .map((t) => ({
      tool: t.tool,
      calls: t.calls,
      totalMs: Number(t.totalMs.toFixed(3)),
      avgMs: Number((t.totalMs / t.calls).toFixed(3)),
      maxMs: Number(t.maxMs.toFixed(3)),
      p95Ms: percentile(t.costs, 95) === null ? null : Number(percentile(t.costs, 95).toFixed(3)),
      share: total > 0 ? Number((t.totalMs / total).toFixed(4)) : 0,
    }))
    .sort((a, b) => b.totalMs - a.totalMs);

  // Горячие точки: те, что вместе дают 80% времени. Их обычно 2–3.
  const hot = [];
  let acc = 0;
  for (const t of tools) {
    hot.push(t.tool);
    acc += t.share;
    if (acc >= 0.8 || hot.length >= top) break;
  }

  // Дорогой одиночный вызов: важнее частоты. 50 мс на вызов — это 3 кадра.
  const expensive = tools
    .filter((t) => t.avgMs >= 16 || t.maxMs >= 100)
    .sort((a, b) => b.maxMs - a.maxMs);

  const fixes = [];
  for (const t of expensive.slice(0, 3)) {
    if (/build\.combine|build\.fromRecipe/.test(t.tool)) {
      fixes.push(`${t.tool}: до ${t.maxMs.toFixed(0)} мс на вызов. Собирай меньше деталей за раз или объединяй части заранее — это самая дорогая операция.`);
    } else if (/snapshot|render|look\.capture/.test(t.tool)) {
      fixes.push(`${t.tool}: до ${t.maxMs.toFixed(0)} мс — это растр. Уменьши size, сними меньше видов, делай снимок реже, а не после каждого шага.`);
    } else if (/style\.check|readability|subjectCheck|probe/.test(t.tool)) {
      fixes.push(`${t.tool}: до ${t.maxMs.toFixed(0)} мс — проверка. Не проверяй после каждой мелочи: собери всё, потом проверь один раз.`);
    } else if (/genTerrain|mapGenerate|voxels/.test(t.tool)) {
      fixes.push(`${t.tool}: до ${t.maxMs.toFixed(0)} мс — генерация. Считай меньшими кусками и кэшируй: местность не меняется между шагами.`);
    } else {
      fixes.push(`${t.tool}: до ${t.maxMs.toFixed(0)} мс на вызов, всего ${t.totalMs.toFixed(0)} мс. Раздели работу на шаги поменьше.`);
    }
  }
  if (!fixes.length) {
    // «Нет дорогих вызовов» и «влезает в кадр» — разные вещи: сумма мелочи
    // может не влезть, хотя каждый вызов дешёвый. Раньше совет противоречил
    // вердикту про кадр — это сбивало с толку.
    const fits = total <= 16.7;
    fixes.push(fits
      ? 'дорогих вызовов нет и сумма влезает в кадр: дальше оптимизировать нечего — работай.'
      : `ни один вызов не дорогой, но вместе они дают ${total.toFixed(0)} мс — больше кадра. Дело не в одном инструменте: не зови проверки и снимки после каждого шага, собери работу и проверь один раз.`);
  }

  return {
    calls: list.length,
    totalMs: Number(total.toFixed(3)),
    tools,
    hot,
    expensive,
    fixes,
    verdict: tools.length
      ? `всего ${total.toFixed(0)} мс на ${list.length} вызовов; 80% времени дают: ${hot.join(', ')}`
      : 'пусто',
  };
}

/**
 * Многоядерность: сколько потоков реально доступно и что можно распараллелить.
 * Не обещаем «много ядер», а показываем, есть ли они и где польза.
 */
export function parallelReport({ poolStats = null, governor = null, calls = [] } = {}) {
  const stats = poolStats || {};
  const gov = governor || {};
  const workers = Number(stats.workers ?? stats.workersAlive ?? 0);
  const target = Number(gov.targetWorkers ?? stats.targetWorkers ?? 0);
  const runtime = stats.runtime || 'неизвестно';
  const bigJobs = (Array.isArray(calls) ? calls : [])
    .filter((r) => (Number(r.costMs) || 0) >= 8)
    .length;
  const notes = [];
  if (workers === 0) {
    notes.push('потоков сейчас 0: governor их выключил (скрытая вкладка или экономия). Работа идёт на главном потоке.');
  } else {
    notes.push(`потоков ${workers} из цели ${target} (${runtime}).`);
  }
  notes.push(bigJobs
    ? `дорогих шагов ${bigJobs}: их стоит резать на куски и отдавать в пул, а не считать подряд.`
    : 'дорогих шагов нет: распараллеливать нечего — накладные расходы на поток съедят выигрыш.');
  return {
    workers,
    target,
    runtime,
    bigJobs,
    notes,
    // Честно про предел: больше потоков, чем ядер, — это не скорость.
    limit: typeof navigator !== 'undefined' && navigator.hardwareConcurrency
      ? navigator.hardwareConcurrency
      : null,
    hint: 'Пуск рабочих потоков живёт в stream.* (workerPoolStats, dispatchWorkerTask). Здесь — ответ на вопрос «даст ли это что-то».',
  };
}

/** Простейшая проверка бюджета кадра: 60 fps — это 16.7 мс на всё. */
export function frameBudget(totalMs, { fps = 60 } = {}) {
  const limit = 1000 / Math.max(1, fps);
  const share = limit > 0 ? totalMs / limit : 0;
  return {
    fps,
    budgetMs: Number(limit.toFixed(2)),
    spentMs: Number(totalMs.toFixed(2)),
    share: Number(share.toFixed(2)),
    fits: totalMs <= limit,
    verdict: totalMs <= limit
      ? `укладывается в кадр ${fps} fps: ${totalMs.toFixed(1)} из ${limit.toFixed(1)} мс`
      : `не укладывается в кадр ${fps} fps: ${totalMs.toFixed(1)} мс при бюджете ${limit.toFixed(1)} — теряется ${(share - 1 > 0 ? ((totalMs - limit) / limit * 100).toFixed(0) : 0)}% кадра`,
  };
}
