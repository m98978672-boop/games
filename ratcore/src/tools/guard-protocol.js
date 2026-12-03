/* Протоколы устойчивости: «антибаг» и «антиошибка».

   Зачем отдельный слой. Движок обещает не бросать исключений наружу и всегда
   отвечать `{ok, error}`. Но у этого обещания две дыры, и обе встречались:

     · АНТИОШИБКА — вызов ПАДАЕТ: NaN в аргументах, деление на ноль, пустой
       массив, хэндл из чужой сессии, тупик в расчёте. Пользователь видит
       стектрейс вместо «здесь не хватает mesh». Плохой ответ — это ответ,
       который ничего не говорит о том, как исправить.
     · АНТИБАГ — вызов НЕ падает, но врёт: возвращает NaN, Infinity, -0,
       пустую строку, «успех» без данных, тихо съеденную половину результата.
       Это хуже исключения: сеть получает `ok: true` и строит на этом дальше.

   Здесь оба проверяются ДО того, как ответ уйдёт наружу. Проверка дешёвая:
   обход результата на несколько уровней вглубь.

   Правило простое: движок либо отвечает честно, либо говорит, чего не хватает.
   Молчаливый NaN недопустим. */

/** Считать ли число «плохим». -0 допустим, NaN и Infinity — нет. */
function badNumber(v) {
  return typeof v === 'number' && (!Number.isFinite(v) || Number.isNaN(v));
}

/**
 * Обход результата: ищем то, что ломает следующие шаги.
 * Глубина ограничена: движок возвращает деревья на 5–6 уровней, глубже уже
 * не данные, а циклы.
 */
export function findRotten(value, { path = '$', depth = 0, maxDepth = 6, budget = { n: 4000 } } = {}) {
  const found = [];
  const walk = (v, p, d) => {
    if (budget.n-- <= 0) return;
    if (d > maxDepth) return;
    if (badNumber(v)) {
      found.push({ path: p, problem: Number.isNaN(v) ? 'NaN' : 'Infinity', value: String(v) });
      return;
    }
    // Длинная строка — не порча: картинки уходят в base64/dataUrl, бандлы в
    // SVG, экспорт в JSON. Порог поэтому по-настоящему огромный, а известные
    // полезные нагрузки не проверяются вовсе.
    const PAYLOAD_FIELD = /(base64|dataUrl|png|svg|wire|bundle|json|html|source)$/i;
    if (typeof v === 'string' && v.length > 1_000_000 && !PAYLOAD_FIELD.test(p)) {
      found.push({ path: p, problem: 'строка на ' + v.length + ' символов', value: v.slice(0, 40) + '…' });
      return;
    }
    if (typeof v === 'function') {
      found.push({ path: p, problem: 'функция в данных', value: 'function' });
      return;
    }
    if (v === null || v === undefined) return;
    if (Array.isArray(v)) {
      if (v.length > 200000) found.push({ path: p, problem: 'массив на ' + v.length + ' элементов', value: '' });
      for (let i = 0; i < Math.min(v.length, 200); i++) walk(v[i], `${p}[${i}]`, d + 1);
      return;
    }
    if (typeof v === 'object') {
      // Буферы и тайпированные массивы осматриваем, но не рекурсивно по элементам.
      if (ArrayBuffer.isView(v)) {
        for (let i = 0; i < Math.min(v.length, 4096); i++) {
          if (badNumber(v[i])) {
            found.push({ path: `${p}[${i}]`, problem: Number.isNaN(v[i]) ? 'NaN' : 'Infinity', value: String(v[i]) });
            break;
          }
        }
        return;
      }
      if (v.__kind) return;
      let keys = 0;
      for (const k of Object.keys(v)) {
        if (keys++ > 400) break;
        walk(v[k], `${p}.${k}`, d + 1);
      }
    }
  };
  walk(value, path, depth);
  return found;
}

/**
 * Антиошибка: превратить падение в честный ответ.
 * Если у ошибки есть код RatCore — отдаём его как есть: это уже человеческий
 * диагноз. Всё прочее — RC-999 с подсказкой, куда смотреть.
 */
export function toHonestFailure(err, context = {}) {
  const isRat = err && typeof err.code === 'string' && /^RC-\d+$/.test(err.code);
  const tool = context.tool || 'tool';
  if (isRat) {
    return {
      ok: false,
      error: {
        code: err.code,
        message: err.message || 'ошибка без описания',
        hint: err.hint || err.autoFixHint || '',
      },
      failureKind: 'expected',
      tool,
    };
  }
  const message = err && err.message ? String(err.message) : String(err || 'неизвестная ошибка');
  // Частые причины падения, о которых можно сказать по-человечески.
  let hint = 'Это ошибка движка, а не твоя. Не повторяй тот же вызов — попробуй другой подход и сообщи через bugs.report.';
  if (/undefined|null|Cannot read|Cannot destructure/i.test(message)) {
    hint = 'В аргументах не хватает данных. Проверь, что передаёшь mesh/поле, которое просит инструмент, и что модель создана в этой же сессии.';
  } else if (/not a function|is not defined/i.test(message)) {
    hint = 'Инструмент не подключён в этой сборке. Проверь discover/help: возможно, нужен пакет.';
  } else if (/Maximum call stack|out of memory|RangeError/i.test(message)) {
    hint = 'Модель слишком велика для этого расчёта. Раздели работу: упрости (build.simplify) или считай по частям.';
  } else if (/timeout/i.test(message)) {
    hint = 'Расчёт не уложился во время. Уменьши объём (количество частей, разрешение).';
  }
  return {
    ok: false,
    error: {
      code: 'RC-999',
      message: `${tool}: ${message}`,
      hint,
      stack: context.includeStack ? String(err && err.stack || '').split('\n').slice(0, 5).join(' | ') : undefined,
    },
    failureKind: 'internal',
    tool,
  };
}

/**
 * Антибаг: проверить успешный ответ на враньё.
 * Возвращает либо исходный ответ, либо честный отказ с указанием места.
 */
export function sanitizeResult(result, { tool = 'tool', allowEmpty = false } = {}) {
  if (result === undefined) {
    return {
      ok: false,
      error: {
        code: 'RC-999',
        message: `${tool}: инструмент ничего не вернул`,
        hint: 'Это баг движка: успех без данных. Напиши в bugs.report с названием инструмента.',
      },
      failureKind: 'internal',
      tool,
      guarded: 'empty_result',
    };
  }
  const rotten = findRotten(result);
  if (rotten.length) {
    const first = rotten[0];
    return {
      ok: false,
      error: {
        code: 'RC-999',
        message: `${tool}: в результате ${first.problem} по пути ${first.path}`,
        hint: 'Данные испорчены ещё до тебя. Не используй этот результат — вызови инструмент с меньшим объёмом или другими аргументами, и сообщи через bugs.report.',
      },
      failureKind: 'internal',
      tool,
      guarded: 'rotten_data',
      rotten: rotten.slice(0, 5),
    };
  }
  return result;
}

/** Допустимые ограничения: то, что можно проверить заранее. */
export const LIMITS = Object.freeze({
  maxVertices: 2_000_000,
  maxTriangles: 4_000_000,
  maxPrimitiveCount: 2000,
  maxTextureSide: 4096,
  maxStringLength: 1_000_000,
  maxIterations: 1_000_000,
});

/**
 * Проверка аргументов до работы: не «правильно ли», а «можно ли вообще».
 * Ловит то, что гарантированно даст NaN или бесконечный цикл.
 */
export function preflight(tool, args = {}, spec = {}) {
  const problems = [];
  const num = (name, { min = -Infinity, max = Infinity, integer = false } = {}) => {
    if (!(name in args) || args[name] === undefined) return;
    const v = args[name];
    if (typeof v !== 'number') {
      problems.push({ arg: name, code: 'RC-309', message: `${name} должен быть числом, а пришло ${typeof v}`, hint: `передай ${name}: число` });
      return;
    }
    if (!Number.isFinite(v)) {
      problems.push({ arg: name, code: 'RC-309', message: `${name} = ${v} — не число для расчёта`, hint: `Дай конечное число${Number.isFinite(min) ? `, минимум ${min}` : ''}` });
      return;
    }
    if (v < min || v > max) {
      problems.push({ arg: name, code: 'RC-202', message: `${name} = ${v} вне допустимого ${min}…${max}`, hint: `Возьми значение в пределах ${min}…${max}` });
    }
    if (integer && !Number.isInteger(v)) {
      problems.push({ arg: name, code: 'RC-309', message: `${name} = ${v} должно быть целым`, hint: 'округли: Math.round(value)' });
    }
  };
  for (const [name, rule] of Object.entries(spec)) {
    if (rule.type === 'number') num(name, rule);
    else if (rule.type === 'array' && name in args && !Array.isArray(args[name])) {
      problems.push({ arg: name, code: 'RC-309', message: `${name} должен быть массивом`, hint: `передай ${name}: [...]` });
    }
  }
  return problems.length
    ? { ok: false, error: { code: problems[0].code, message: `${tool}: ${problems[0].message}`, hint: problems[0].hint, details: problems }, tool }
    : { ok: true };
}

/**
 * Протокол целиком: обёртка вызова.
 * Порядок важен — сначала «можно ли начинать», потом работа, потом «не врёт ли
 * ответ». Падение внутри превращается в RC-999 с подсказкой.
 */
export function guarded(tool, args, spec, body) {
  const pre = preflight(tool, args, spec);
  if (!pre.ok) return pre;
  let raw;
  try {
    raw = body();
  } catch (err) {
    return toHonestFailure(err, { tool });
  }
  return sanitizeResult(raw, { tool });
}
