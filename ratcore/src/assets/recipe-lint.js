// Проверка рецепта ДО исполнения: то, что нужно, чтобы нейросеть не
// переписывала модель заново после каждой опечатки, а видела точное место.
//
// Зачем отдельный модуль. Сейчас ошибка видна только после запуска: инструмент
// что-то построил, упал с кодом, и генератор начинает гадать, какая из сорока
// строк виновата. Здесь рецепт разбирается статически — до единого вызова
// build.*. На выходе адрес ошибки (шаг №, поле, символ) и готовая замена,
// которую можно применить точечно.
//
// Режимы:
//   lint      — только сообщить (ничего не меняется);
//   autofix   — предложить исправленный рецепт (`fixed`), применив только
//               однозначные правки: регистр, синонимы полей, «1» вместо 1,
//               лишние кавычки у чисел, порядок аргументов.
//   strict    — считать предупреждения ошибками.
//
// Правила те же, что у движка: 0 зависимостей, детерминизм, ничего не
// исполняется — рецепт разбирается как данные, а не как код.

import { RatCoreError } from '../core/seal.js';

// ───────────────────────────── Каталог инструментов ─────────────────────────────
//
// Минимум, который нужен линтеру: имя инструмента, обязательные аргументы и
// известные необязательные. Полный список для tools.discover лежит отдельно в
// tools-manifest.json; здесь — только то, что участвует в рецептах.

const BUILD_TOOLS = Object.freeze({
  'build.primitive': { required: ['kind'], optional: ['w', 'h', 'd', 'radius', 'height', 'segments', 'color', 'x', 'y', 'z', 'bevel', 'smooth', 'seed', 'name', 'shape'] },
  'build.fromJSON': { required: ['json'], optional: ['color', 'weld', 'center', 'orient', 'name'] },
  'build.sdf': { required: ['expr'], optional: ['resolution', 'bounds', 'color', 'iso', 'size', 'name'] },
  'build.indexed': { required: ['positions', 'indices'], optional: ['color', 'colors', 'orient', 'smoothAngleDeg', 'uvMode'] },
  'build.extrude': { required: ['contour'], optional: ['height', 'y', 'color', 'plane', 'holes', 'points'] },
  'build.lathe': { required: ['profile'], optional: ['segments', 'y', 'color', 'cap'] },
  'build.voxels': { required: ['voxels'], optional: ['voxelSize', 'color', 'stitch'] },
  'build.combine': { required: ['parts'], optional: ['color', 'preserveColors', 'stitch'] },
  'build.boolean': { required: ['mesh', 'tool'], optional: ['op', 'offset', 'scale', 'color'] },
  'build.subdivide': { required: ['mesh'], optional: ['levels'] },
  'build.bevel': { required: ['mesh'], optional: ['width', 'segments'] },
  'build.mirror': { required: ['mesh'], optional: ['axis', 'plane', 'weld'] },
  'build.loopCut': { required: ['mesh'], optional: ['axis', 'at'] },
  'build.inset': { required: ['mesh'], optional: ['face', 'amount'] },
  'build.deleteFaces': { required: ['mesh'], optional: ['faces'] },
  'build.moveVertices': { required: ['mesh', 'delta'], optional: ['select'] },
  'build.array': { required: ['mesh'], optional: ['count', 'mode', 'offset', 'axis', 'radius', 'jitter', 'seed'] },
  'build.deform': { required: ['mesh'], optional: ['mode', 'amount', 'axis', 'seed', 'frequency'] },
  'build.placeEntity': { required: ['mesh'], optional: ['x', 'y', 'z', 'scale', 'yaw', 'snapToTerrain', 'color', 'texture', 'name'] },
  'build.inspect': { required: [], optional: ['mesh', 'json', 'orient'] },
  'build.probe': { required: [], optional: ['mesh', 'json', 'groundY'] },
  'build.snapshot': { required: [], optional: ['mesh', 'json', 'views', 'size', 'format', 'color', 'labels'] },
});

// Понятные синонимы аргументов — их пишут чаще всего.
const ARG_ALIASES = Object.freeze({
  width: 'w', depth: 'd', height: 'h',
  r: 'radius', rad: 'radius', diamet: 'radius', diameter: 'radius',
  seg: 'segments', segs: 'segments', resolution: 'resolution',
  color: 'color', colour: 'color', tint: 'color',
  json: 'json', text: 'text', model: 'model',
  formula: 'expr', expression: 'expr', sdf: 'expr', func: 'expr',
  positions: 'positions', vertices: 'positions', points: 'positions',
  faces: 'indices', triangles: 'indices', index: 'indices',
  contour: 'contour', outline: 'contour', path: 'contour',
  profile: 'profile', shape: 'kind', type: 'kind', primitive: 'kind', геометрия: 'kind',
  mesh: 'mesh', target: 'mesh', model1: 'mesh', base: 'mesh',
  pos: 'offset', position: 'offset', translate: 'offset',
  amount: 'amount', force: 'width', bevel: 'width', chamfer: 'width',
});

const OP_ALIASES = Object.freeze({
  minus: 'subtract', difference: 'subtract', cut: 'subtract', вырезать: 'subtract', remove: 'subtract',
  add: 'union', plus: 'union', merge: 'union', объединить: 'union',
  and: 'intersect', пересечение: 'intersect', common: 'intersect',
});

function isPlainObject(v) {
  return Boolean(v) && typeof v === 'object' && !Array.isArray(v);
}

// Левенштейн для «похоже, ты имел в виду»: одна-две буквы разницы.
function distance(a, b) {
  const s = String(a);
  const t = String(b);
  if (s === t) return 0;
  const dp = new Array(t.length + 1);
  for (let j = 0; j <= t.length; j++) dp[j] = j;
  for (let i = 1; i <= s.length; i++) {
    let prev = dp[0];
    dp[0] = i;
    for (let j = 1; j <= t.length; j++) {
      const tmp = dp[j];
      dp[j] = Math.min(
        dp[j] + 1,
        dp[j - 1] + 1,
        prev + (s[i - 1] === t[j - 1] ? 0 : 1),
      );
      prev = tmp;
    }
  }
  return dp[t.length];
}

function closest(word, candidates) {
  let best = null;
  let bestScore = Infinity;
  for (const c of candidates) {
    const d = distance(word, c);
    if (d < bestScore) { bestScore = d; best = c; }
  }
  // Предлагаем только правдоподобное: не больше трети длины слова.
  return bestScore <= Math.max(1, Math.floor(String(word).length / 3)) ? best : null;
}

/** Привести значение к числу, если оно им притворяется. */
function coerceNumber(value) {
  if (typeof value === 'number') return { value, changed: false };
  if (typeof value === 'string') {
    const trimmed = value.trim().replace(',', '.');
    if (trimmed === '') return { value, changed: false };
    if (/^-?\d*\.?\d+(?:[eE][-+]?\d+)?$/.test(trimmed)) {
      return { value: Number(trimmed), changed: true };
    }
    if (/^(true|false)$/i.test(trimmed)) return { value: /^true$/i.test(trimmed), changed: true };
  }
  return { value, changed: false };
}

// ───────────────────────────── Нормализация рецепта ─────────────────────────────

/**
 * Привести рецепт к канону. Не бросает: всё непонятное остаётся как было, а
 * в `issues` попадает объяснение.
 */
export function normalizeRecipe(recipe, { fix = true } = {}) {
  const issues = [];
  const applied = [];
  const push = (severity, code, message, fixHint, where) => {
    issues.push({ severity, code, message, fixHint, where });
  };

  let ops = recipe;
  if (isPlainObject(recipe) && Array.isArray(recipe.ops)) {
    ops = recipe.ops;
    const extra = Object.keys(recipe).filter((k) => !['ops', 'name', 'kind', 'description', 'meta'].includes(k));
    if (extra.length) {
      push('info', 'RC-301', `В обёртке рецепта лишние поля: ${extra.join(', ')}`,
        'Допустимы ops, name, kind, meta. Остальное движок не читает.', { field: extra[0] });
    }
  }
  if (typeof recipe === 'string') {
    // Рецепт пришёл текстом — пробуем разобрать. Это частая ошибка: прислали
    // JSON-строку вместо объекта.
    try {
      const parsed = JSON.parse(recipe);
      push('warning', 'RC-302', 'Рецепт пришёл строкой, а не объектом',
        'Разобрал как JSON. Лучше передавать объект: {"ops": [...]}.', { field: 'ops' });
      ops = Array.isArray(parsed) ? parsed : parsed.ops;
      if (!Array.isArray(ops)) {
        throw new RatCoreError('RC-302', 'В JSON-строке нет массива ops', 'Ожидался {"ops":[...]} или [...]');
      }
    } catch (err) {
      if (err instanceof RatCoreError) throw err;
      throw new RatCoreError('RC-302', `Рецепт — строка, и это не JSON: ${err.message}`,
        'Пришли объект {"ops": [...]} или JSON-строку с ним.');
    }
  }
  if (!Array.isArray(ops)) {
    throw new RatCoreError('RC-301', 'Рецепт должен быть массивом ops или объектом {ops:[...]}',
      'Например: {"ops":[{"tool":"build.primitive","args":{"kind":"box"}}]}');
  }
  if (!ops.length) {
    throw new RatCoreError('RC-301', 'Рецепт пуст: ни одной операции', 'Добавь хотя бы build.primitive.');
  }

  const out = [];
  const meshVars = new Set();
  ops.forEach((rawStep, i) => {
    const where = { step: i };
    if (!isPlainObject(rawStep)) {
      push('error', 'RC-301', `Шаг ${i}: операция должна быть объектом`, 'Каждый шаг — {"tool": ..., "args": {...}}.', where);
      return;
    }
    // Форма шага: {tool, args}. Часто пишут {op,args}, {tool,params}, или даже
    // просто "build.primitive": {...}.
    let tool = rawStep.tool ?? rawStep.op ?? rawStep.name ?? rawStep.action ?? null;
    let args = rawStep.args ?? rawStep.params ?? rawStep.arguments ?? rawStep.with ?? null;

    if (typeof tool !== 'string') {
      const keys = Object.keys(rawStep);
      push('error', 'RC-301', `Шаг ${i}: нет имени инструмента`,
        `Нужно поле "tool" со значением вроде "build.primitive". Сейчас есть: ${keys.join(', ') || 'ничего'}.`, where);
      return;
    }
    // Имя инструмента: регистр, пробелы, «build primitive», «build.primitive()».
    let normalizedTool = tool.trim().replace(/\s+/g, '.').replace(/\(\)$/, '').toLowerCase();
    if (normalizedTool !== tool) {
      applied.push({ step: i, field: 'tool', from: tool, to: normalizedTool, code: 'RC-303' });
      if (fix) {
        push('warning', 'RC-303', `Шаг ${i}: имя инструмента «${tool}» записано нестандартно`,
          `Использую «${normalizedTool}».`, { ...where, field: 'tool' });
        tool = normalizedTool;
      } else {
        tool = normalizedTool;
      }
    }
    if (!BUILD_TOOLS[tool]) {
      const suggestion = closest(tool, Object.keys(BUILD_TOOLS));
      push('error', 'RC-304', `Шаг ${i}: инструмента «${tool}» нет`,
        suggestion
          ? `Возможно, ты имел в виду «${suggestion}».`
          : `Рецепт собирается только из build.*: ${Object.keys(BUILD_TOOLS).join(', ')}.`,
        { ...where, field: 'tool', suggestion });
      return;
    }
    if (args === null || args === undefined) args = {};
    if (!isPlainObject(args)) {
      push('error', 'RC-301', `Шаг ${i}: args должен быть объектом`,
        `Сейчас args — ${Array.isArray(args) ? 'массив' : typeof args}. Пример: {"kind":"box","w":1}.`, where);
      return;
    }

    // Аргументы: синонимы полей.
    const fixedArgs = {};
    const seen = new Map();
    for (const [key, value] of Object.entries(args)) {
      let name = key;
      const lower = key.trim();
      if (ARG_ALIASES[lower] && ARG_ALIASES[lower] !== lower) {
        name = ARG_ALIASES[lower];
        applied.push({ step: i, field: lower, from: lower, to: name, code: 'RC-305' });
        push('warning', 'RC-305', `Шаг ${i}: поле «${lower}» — синоним «${name}»`,
          `Использую «${name}». Обычные имена у «${tool}»: ${BUILD_TOOLS[tool].optional.slice(0, 6).join(', ')}.`, { ...where, field: lower });
      }
      if (name !== key && fixedArgs[name] !== undefined) {
        push('error', 'RC-306', `Шаг ${i}: поля «${key}» и «${name}» означают одно и то же`,
          'Оставь одно из них, иначе непонятно, какое значение главное.', { ...where, field: key });
      }
      if (seen.has(name)) {
        push('warning', 'RC-306', `Шаг ${i}: поле «${key}» повторяет «${seen.get(name)}»`,
          'Оставь одно значение.', { ...where, field: key });
      }
      seen.set(name, key);
      // Число в кавычках — самая частая порча от генерации текста.
      const num = coerceNumber(value);
      if (num.changed) {
        applied.push({ step: i, field: name, from: value, to: num.value, code: 'RC-307' });
        push('info', 'RC-307', `Шаг ${i}: «${name}» было строкой «${value}»`,
          `Понял как ${JSON.stringify(num.value)}. Движок принимает и строку, но лучше число.`, { ...where, field: name });
        fixedArgs[name] = num.value;
      } else {
        fixedArgs[name] = value;
      }
    }

    // Неизвестные поля.
    const spec = BUILD_TOOLS[tool];
    const known = new Set([...spec.required, ...spec.optional]);
    for (const key of Object.keys(fixedArgs)) {
      if (known.has(key)) continue;
      const suggestion = closest(key, [...known]);
      const isVar = key === 'id' || key === 'as';
      if (isVar) continue;
      if (suggestion) {
        const value = fixedArgs[key];
        delete fixedArgs[key];
        fixedArgs[suggestion] = value;
        applied.push({ step: i, field: key, from: key, to: suggestion, code: 'RC-308' });
        push('warning', 'RC-308', `Шаг ${i}: у «${tool}» нет поля «${key}», но есть «${suggestion}»`,
          `Переношу значение в «${suggestion}».`, { ...where, field: key });
      } else {
        push('warning', 'RC-308', `Шаг ${i}: поле «${key}» у «${tool}» неизвестно`,
          `Движок его не прочитает. Допустимы: ${[...known].sort().join(', ')}.`, { ...where, field: key });
      }
    }

    // Обязательные поля.
    for (const req of spec.required) {
      const value = fixedArgs[req];
      if (value === undefined || value === null) {
        push('error', 'RC-309', `Шаг ${i}: у «${tool}» не хватает обязательного поля «${req}»`,
          `Добавь "${req}": ... — без него инструмент откажет.`, { ...where, field: req });
      }
    }

    // Союз операций: у галереи-примитива «kind» бывает числом или пустым.
    if (tool === 'build.primitive' && fixedArgs.kind !== undefined) {
      const kind = String(fixedArgs.kind).trim().toLowerCase();
      if (!kind) {
        push('error', 'RC-309', `Шаг ${i}: пустое имя формы`,
          'Укажи kind: "box", "sphere", "cylinder" и т. п.', { ...where, field: 'kind' });
      } else if (kind !== fixedArgs.kind) {
        fixedArgs.kind = kind;
        applied.push({ step: i, field: 'kind', from: rawStep.args?.kind, to: kind, code: 'RC-303' });
      }
    }

    // Булева операция: имя операции.
    if (tool === 'build.boolean' && fixedArgs.op !== undefined) {
      const opName = String(fixedArgs.op).trim().toLowerCase();
      if (OP_ALIASES[opName]) {
        applied.push({ step: i, field: 'op', from: fixedArgs.op, to: OP_ALIASES[opName], code: 'RC-310' });
        push('info', 'RC-310', `Шаг ${i}: операция «${fixedArgs.op}» называется «${OP_ALIASES[opName]}»`,
          `Использую «${OP_ALIASES[opName]}». Допустимы union, subtract, intersect.`, { ...where, field: 'op' });
        fixedArgs.op = OP_ALIASES[opName];
      } else if (!['union', 'subtract', 'intersect'].includes(opName)) {
        push('error', 'RC-310', `Шаг ${i}: булева операция «${fixedArgs.op}» неизвестна`,
          'Допустимы union (объединить), subtract (вырезать), intersect (общее).', { ...where, field: 'op' });
      }
    }

    // Ссылки на предыдущие шаги: mesh: "$0" или mesh: "step0".
    if (typeof fixedArgs.mesh === 'string') {
      const ref = fixedArgs.mesh.trim();
      const m = ref.match(/^\$?(\d+)$/) || ref.match(/^step\s*(\d+)$/i) || ref.match(/^op\s*(\d+)$/i);
      if (m) {
        const target = Number(m[1]);
        if (target >= i) {
          push('error', 'RC-311', `Шаг ${i}: ссылка «${ref}» смотрит вперёд или на себя`,
            `Ссылаться можно только на предыдущие шаги: 0..${i - 1}.`, { ...where, field: 'mesh' });
        } else if (!meshVars.has(target)) {
          push('warning', 'RC-311', `Шаг ${i}: шаг ${target} не строит меш`,
            'Ссылаться можно только на шаги, которые дают модель (build.primitive, build.union и т. п.).', { ...where, field: 'mesh' });
        }
        fixedArgs.mesh = target;
      } else if (ref.startsWith('$')) {
        push('error', 'RC-311', `Шаг ${i}: ссылка «${ref}» не разобрана`,
          'Пиши "$0", "$1" — номер предыдущего шага, дающего модель.', { ...where, field: 'mesh' });
      }
    }

    // Шаг, который даёт модель: запоминаем номер для ссылок.
    if (['build.primitive', 'build.fromJSON', 'build.sdf', 'build.indexed', 'build.extrude', 'build.lathe', 'build.voxels', 'build.combine', 'build.boolean', 'build.subdivide', 'build.bevel', 'build.mirror', 'build.loopCut', 'build.inset', 'build.deleteFaces', 'build.moveVertices', 'build.array', 'build.deform'].includes(tool)) {
      meshVars.add(i);
    }

    out.push({ tool, args: fixedArgs });
  });

  // Если ни один шаг не строит модель — рецепт бессмысленный.
  const builds = [...meshVars];
  if (!builds.length) {
    push('error', 'RC-312', 'В рецепте нет ни одной операции, которая создаёт модель',
      'Нужен хотя бы один build.primitive / build.fromJSON / build.boolean.', {});
  }

  const errors = issues.filter((it) => it.severity === 'error');
  return {
    ok: errors.length === 0,
    ops: out,
    issues,
    errors: errors.length,
    warnings: issues.filter((it) => it.severity === 'warning').length,
    applied,
    fixed: { ops: out },
  };
}

/**
 * Проверить рецепт, НИЧЕГО не меняя.
 *
 * Разделение на «проверить» и «починить» принципиальное: инструмент check не
 * должен молча править то, что ему прислали. Он отвечает на вопрос «что не
 * так и где» и даёт превью правок отдельным полем `preview`.
 */
export function lintRecipe(recipe, { strict = false } = {}) {
  const result = normalizeRecipe(recipe, { fix: false });
  const problems = result.issues.filter((it) => it.severity === 'error' || (strict && it.severity === 'warning'));
  // Превью — рецепт с однозначными правками. Оно только показывается: если
  // его применить, за это отвечает отдельный repair.
  let preview = null;
  try {
    preview = normalizeRecipe(recipe, { fix: true }).fixed;
  } catch {
    preview = null;
  }
  return {
    ok: problems.length === 0,
    errors: result.errors,
    warnings: result.warnings,
    issues: result.issues,
    preview,
    strict,
    verdict: problems.length === 0
      ? (result.warnings ? `рецепт годен, ${result.warnings} замечаний` : 'рецепт годен, замечаний нет')
      : `${result.errors} ошибок: ${result.issues.filter((i) => i.severity === 'error').map((i) => i.message).join('; ')}`,
  };
}

/**
 * Проверить и починить рецепт. Возвращает то, что можно сразу исполнять,
 * и список сделанных правок — чтобы генератор знал, что именно было не так.
 */
export function repairRecipe(recipe) {
  // Починка не бросает исключение на «это не чинится автоматически»: она
  // возвращает всё, что удалось привести к канону, и честный список того, что
  // править руками. Иначе инструмент вёл себя как ошибка — генератор не
  // получал ни исправленного рецепта, ни адресов, а только код.
  const result = normalizeRecipe(recipe, { fix: true });
  return result;
}

export const RECIPE_TOOL_SPEC = BUILD_TOOLS;
