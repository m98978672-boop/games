/* ============================================================
   Мультитул RatCore — единый вход для ИИ ко ВСЕМ движкам.
   ------------------------------------------------------------
   Принцип тот же, что и у всего движка: честность статусов.
   Каталог говорит правду, что исполняется в этом процессе,
   что живёт рабочим модулем вне движка, а что пока только
   спроектировано в BRIDGE.md и нормальным RPC не является.

     live   — исполняется в этом процессе (RatCore);
     module — рабочий код в репозитории, подключается напрямую;
     spec   — спецификация (BRIDGE.md), транспорта в сборке нет.

   engine.call делегирует в тот же реестр инструментов, что и
   прямые вызовы: guard-протоколы, журнал работы и печать
   применяются сами собой. Шаг в журнале записывается под именем
   РЕАЛЬНОГО инструмента (build.primitive), а не engine.call.
   ============================================================ */

export const ENGINES = Object.freeze([
  {
    id: 'ratcore', title: 'RatCore (ядро этого экземпляра)', status: 'live', transport: 'in-process',
    ops: 'любые инструменты движка: tools.discover({ intent }) или manifest',
    notes: 'единственная live-цель этого экземпляра; всё проходит ToolGuard',
  },
  {
    id: 'route-engine', title: 'Route-Engine (граф и маршруты)', status: 'module', transport: 'import',
    ops: ['snapshotFromRatCoreExport', 'applyRouteToRatCore'],
    notes: 'рабочий код: route-engine/src/ratcore-bridge.mjs; импортируй напрямую, движок к нему не обращается сам',
  },
  {
    id: 'pereplet', title: 'Ядро «Переплёт» (планировщик и правила)', status: 'module', transport: 'import',
    ops: ['attachPereplet'],
    notes: 'рабочий код: pereplet-prototype/ratcore-bridge.mjs; импортируй напрямую',
  },
  {
    id: 'threejs', title: 'Three.js (3D-рендер в браузере)', status: 'spec', transport: 'ws|file',
    ops: ['exportMesh', 'exportTexture', 'exportMap', 'syncTick'],
    notes: 'BRIDGE.md §2.1; в рантайме движка не подключён; игры на Three.js используют движок через shared/engine.js напрямую',
  },
  {
    id: 'godot4', title: 'Godot 4 (натуральный/Web 3D)', status: 'spec', transport: 'ws|file',
    ops: ['exportMesh', 'exportMap', 'ratmodel.json'],
    notes: 'BRIDGE.md §2.2; подключения в движке нет; razlom-godot / shooter-2-godot — сгенерированный код, не RPC',
  },
  {
    id: 'canvas2d', title: 'Canvas 2D (растровый буфер)', status: 'spec', transport: 'in-page',
    ops: ['exportMap', 'worldToScreen', 'imagedata'],
    notes: 'BRIDGE.md §2.3; подходит country-atlas / frontline-command / game-base',
  },
  {
    id: 'federation', title: 'RatCore ↔ RatCore (несколько миров)', status: 'spec', transport: 'ws|wire',
    ops: ['lockstep', 'stateHash', 'syncTick'],
    notes: 'BRIDGE.md §2.5; макро 2D + микро 3D; рассинхрон детектируется stateHash',
  },
]);

export function listEngines() {
  return ENGINES.map((e) => ({ ...e }));
}

export function engineById(id) {
  const needle = String(id || '').toLowerCase();
  return ENGINES.find((e) => e.id === needle) || null;
}

/** Динамические возможности live-движка: перечисляет реальный реестр. */
export function liveCapabilities(tools) {
  const branches = {};
  for (const branch of Object.keys(tools || {})) {
    const b = tools[branch];
    if (!b || b.__disabled) continue;
    const methods = Object.keys(b).filter((m) => typeof b[m] === 'function');
    if (methods.length) branches[branch] = methods.sort();
  }
  return { live: true, toolCount: Object.values(branches).reduce((n, a) => n + a.length, 0), branches };
}

/**
 * Обработчик engine.call — делегирует в реальный реестр.
 * @param {object} args { engine, op, args }
 * @param {object} ctx  контекст вызова (dryRun, workId, …)
 * @param {() => object} getTools — возвращает живой объект tools (после сборки)
 */
export function makeCallHandler(getTools, RatCoreError) {
  return (args, ctx) => {
    const engineId = String((args && args.engine) || '').trim().toLowerCase();
    if (!engineId) {
      throw new RatCoreError('RC-712', 'engine.call: не указан движок', 'Пример: engine.call({ engine: "ratcore", op: "build.primitive", args: { kind: "box" } })');
    }
    const entry = engineById(engineId);
    if (!entry) {
      throw new RatCoreError('RC-713', `engine.call: неизвестный движок «${engineId}»`, `Доступные: ${ENGINES.map((e) => e.id).join(', ')}`);
    }
    if (entry.status !== 'live') {
      const hint = entry.status === 'module'
        ? `Это рабочий модуль вне движка: подключи его явным импортом (${entry.notes}).`
        : 'Это спецификация из BRIDGE.md: транспорта в этой сборке нет. Жди bridge.* или используй engine: "ratcore".';
      throw new RatCoreError('RC-710', `engine.call: мост «${entry.id}» в этом экземпляре не поднят (статус: ${entry.status})`, hint);
    }
    const op = String((args && args.op) || '').trim();
    if (!op) {
      throw new RatCoreError('RC-714', 'engine.call: не указан op (например «build.primitive»)', 'Список op этого экземпляра: engine.capabilities({ engine: "ratcore" })');
    }
    if (op.startsWith('engine.')) {
      throw new RatCoreError('RC-714', 'engine.call: рекурсия engine.* запрещена', 'engine.* — служебная ветка мультитула; work/metrics не накручиваются');
    }
    const dot = op.indexOf('.');
    if (dot <= 0 || dot === op.length - 1) {
      throw new RatCoreError('RC-715', `engine.call: op «${op}» не в форме «ветка.метод»`, 'Например: build.primitive, work.start, style.check');
    }
    const branch = op.slice(0, dot);
    const method = op.slice(dot + 1);
    const tools = getTools();
    const fn = tools && tools[branch] && typeof tools[branch][method] === 'function' ? tools[branch][method] : null;
    if (!fn) {
      throw new RatCoreError('RC-715', `engine.call: инструмента «${op}» в этом экземпляре нет`, 'Проверь engine.capabilities({ engine: "ratcore" }) или tools.discover({ intent })');
    }
    // делегирование ТЕМ ЖЕ путём: ctx уходит как есть — шаг в журнале будет build.primitive,
    // а не engine.call; guard-протоколы и печать применятся внутри инструмента.
    // Разворачиваем конверт: вызывающий получает те же data, что и при прямом вызове,
    // а внутренний отказ становится честным отказом наружу с исходным кодом.
    const res = fn(args.args && typeof args.args === 'object' ? args.args : {}, ctx);
    if (res && res.ok === false) {
      const err = res.error || {};
      throw new RatCoreError(err.code || 'RC-999', err.message || 'инструмент отказал', err.autoFixHint);
    }
    return res && res.data !== undefined ? res.data : res;
  };
}
