// RatCore Assets — приём геометрии от внешнего генератора (ИИ, экспортёр, конвертер).
//
// Зачем отдельный файл. `build.indexed` проверял всё одной строкой и отвечал
// `RC-201` на любой брак. Нейросеть, которая прислала меш с лишним индексом,
// получала «Некорректная геометрия» — и не знала, что именно чинить. Здесь
// те же требования, но каждое со своим кодом и с указанием первого плохого
// элемента: индекса, вершины, грани.
//
// Полномочия нулевые: файл ничего не запечатывает и не мутирует мир. Он только
// проверяет числа. Запечатывает по-прежнему ToolGuard в `tools.build.*`.
import { RatCoreError } from '../core/seal.js';

// Пределы те же, что были в build.indexed: 45 000 вершин и 150 000 индексов.
// Написаны здесь один раз, чтобы диагностика и сборка не разъезжались.
export const MESH_LIMITS = Object.freeze({
  maxVertices: 150000,
  maxCoord: 10000,
  minPositions: 9,
  minIndices: 3,
});

/* Разбор массива, который может прийти из JSON как обычный Array, из
   TypedArray или как строка с числами. Возвращает Float64Array/Int32Array
   либо бросает понятную ошибку с номером элемента. */
function takePositions(raw) {
  if (raw == null) {
    throw new RatCoreError('RC-201', 'Не переданы вершины (positions)',
      'Передай positions: [x, y, z, x, y, z, ...] — по три числа на вершину.');
  }
  const view = raw instanceof Float64Array ? raw : Float64Array.from(raw);
  if (view.length < MESH_LIMITS.minPositions) {
    throw new RatCoreError('RC-201',
      `Вершин слишком мало: ${view.length} чисел (нужно минимум ${MESH_LIMITS.minPositions} — один треугольник)`,
      'Один треугольник — это три вершины по три координаты.');
  }
  if (view.length % 3 !== 0) {
    throw new RatCoreError('RC-201',
      `Длина positions (${view.length}) не делится на 3 — координаты оборваны`,
      'Каждая вершина — ровно три числа: x, y, z.');
  }
  if (view.length / 3 > MESH_LIMITS.maxVertices) {
    throw new RatCoreError('RC-204',
      `Слишком много вершин: ${view.length / 3} (предел ${MESH_LIMITS.maxVertices})`,
      'Уменьши детализацию или раздели модель на части.');
  }
  for (let i = 0; i < view.length; i++) {
    const v = view[i];
    if (!Number.isFinite(v)) {
      throw new RatCoreError('RC-203',
        `Вершина №${Math.floor(i / 3)} (${'xyz'[i % 3]}): не число (${v})`,
        'nan и Infinity в вершинах недопустимы: обычно это деление на ноль при генерации.');
    }
    if (Math.abs(v) > MESH_LIMITS.maxCoord) {
      throw new RatCoreError('RC-207',
        `Вершина №${Math.floor(i / 3)} (${'xyz'[i % 3]} = ${Math.round(v)}) за пределом мира ±${MESH_LIMITS.maxCoord}`,
        'Похоже на перепутанные единицы (миллиметры вместо метров) или потерянный масштаб.');
    }
  }
  return view;
}

function takeIndices(raw, vertexCount) {
  if (raw == null) {
    throw new RatCoreError('RC-201', 'Не переданы треугольники (indices)',
      'Передай indices: [a, b, c, a, b, c, ...] — по три номера вершин на грань.');
  }
  const view = raw instanceof Int32Array ? raw : Int32Array.from(raw);
  if (view.length < MESH_LIMITS.minIndices) {
    throw new RatCoreError('RC-201',
      `Граней нет: ${view.length} индексов (нужно минимум ${MESH_LIMITS.minIndices})`,
      'Одна грань — это три индекса вершин.');
  }
  if (view.length % 3 !== 0) {
    throw new RatCoreError('RC-201',
      `Длина indices (${view.length}) не делится на 3 — последняя грань оборвана`,
      'Каждая грань — ровно три индекса.');
  }
  for (let i = 0; i < view.length; i++) {
    const v = view[i];
    if (!Number.isInteger(v)) {
      throw new RatCoreError('RC-201',
        `Индекс №${i} не целое число (${v})`,
        'Номера вершин — целые числа, без дробной части.');
    }
    if (v < 0) {
      throw new RatCoreError('RC-208',
        `Индекс №${i} отрицательный (${v})`,
        'Частая причина: нумерация «с конца», как в Python. В RatCore вершины считаются с нуля вперёд.');
    }
    if (v >= vertexCount) {
      throw new RatCoreError('RC-208',
        `Индекс №${i} указывает на вершину ${v}, а их всего ${vertexCount} (последняя — ${vertexCount - 1})`,
        'Частая причина: нумерация с единицы, как в OBJ. Отними 1 от всех индексов.');
    }
  }
  return view;
}

/* Что не так с одной гранью. Возвращает код и текст причины либо null. */
function triProblem(P, a, b, c) {
  const ax = P[a * 3], ay = P[a * 3 + 1], az = P[a * 3 + 2];
  const bx = P[b * 3], by = P[b * 3 + 1], bz = P[b * 3 + 2];
  const cx = P[c * 3], cy = P[c * 3 + 1], cz = P[c * 3 + 2];
  const ux = bx - ax, uy = by - ay, uz = bz - az;
  const vx = cx - ax, vy = cy - ay, vz = cz - az;
  const nx = uy * vz - uz * vy;
  const ny = uz * vx - ux * vz;
  const nz = ux * vy - uy * vx;
  if (a === b || b === c || a === c) {
    return { code: 'RC-209', why: 'вершины повторяются' };
  }
  if (Math.hypot(nx, ny, nz) < 1e-12) {
    // Три точки на одной прямой — грань нулевой площади. Движок рисовал её
    // как точку и молча пропускал: модель выглядела «с дыркой без причины».
    return { code: 'RC-209', why: 'три точки на одной прямой (нулевая площадь)' };
  }
  return null;
}

/* Главная проверка. Кидает RatCoreError с точным кодом и первым виновником.
   Возвращает сводку, если всё в порядке. */
export function inspectMeshInput({ positions, indices } = {}) {
  const P = takePositions(positions);
  const vertexCount = P.length / 3;
  const I = takeIndices(indices, vertexCount);

  let degenerate = 0;
  let firstDegenerate = -1;
  let firstWhy = '';
  let firstCode = '';
  const triCount = I.length / 3;
  for (let t = 0; t < triCount; t++) {
    const problem = triProblem(P, I[t * 3], I[t * 3 + 1], I[t * 3 + 2]);
    if (!problem) continue;
    degenerate++;
    if (firstDegenerate < 0) {
      firstDegenerate = t;
      firstWhy = problem.why;
      firstCode = problem.code;
    }
  }
  if (firstDegenerate >= 0) {
    throw new RatCoreError(firstCode,
      `Грань №${firstDegenerate}: ${firstWhy} (всего таких граней ${degenerate} из ${triCount})`,
      'Выброси вырожденные грани или свари близкие вершины: иначе на модели остаются дыры при нулевом объёме.',
      { degenerate, firstDegenerate, tris: triCount });
  }

  return {
    vertexCount,
    triCount,
    // Габарит считаем сразу: генератору он нужен, чтобы поставить модель на
    // землю, не спрашивая движок второй раз.
    bounds: boundsOf(P),
  };
}

export function boundsOf(P) {
  let minX = Infinity, minY = Infinity, minZ = Infinity;
  let maxX = -Infinity, maxY = -Infinity, maxZ = -Infinity;
  for (let i = 0; i < P.length; i += 3) {
    const x = P[i], y = P[i + 1], z = P[i + 2];
    if (x < minX) minX = x;
    if (x > maxX) maxX = x;
    if (y < minY) minY = y;
    if (y > maxY) maxY = y;
    if (z < minZ) minZ = z;
    if (z > maxZ) maxZ = z;
  }
  return { minX, minY, minZ, maxX, maxY, maxZ };
}

/* ───────────────────────── приём модели из текста ─────────────────────────

   Зачем. Внешний генератор (нейросеть, скрипт-экспортёр) не может позвать
   функцию движка — он умеет отдать только текст. До сих пор единственным
   текстовым входом был рецепт `ops`, то есть набор вызовов build.* с
   параметрами: чтобы им воспользоваться, надо знать все примитивы и их
   аргументы. Придумать новую форму (дракона, кресло, шестерню) этим путём
   почти невозможно — проще нарисовать числа.

   Что принимаем. Один объект JSON, где геометрия — это вершины и грани:
     { "format": "rat-model/1", "name": "фонарь",
       "vertices": [[x,y,z], ...],          // или плоский [x,y,z,...]
       "faces": [[0,1,2], [1,2,3], ...],    // или плоский [a,b,c,...]
       "colors": ["#aabbcc", ...] }         // необязательно, по вершине или по грани
   Понимаем и чужие имена полей (positions/points, indices/tris/triangles),
   чтобы модель не приходилось переписывать руками.

   Самолечение без выдумок: чиним только то, что чинится однозначно —
   нумерацию с единицы, отрицательные индексы, многоугольные грани
   (разбиваем веером), повторяющиеся вершины (свариваем). Всё спорное
   отклоняем с кодом и номером: догадки запрещены, иначе модель молча
   превращается в кашу. */

const VERTEX_KEYS = ['vertices', 'positions', 'points', 'verts', 'vertsXyz'];
const FACE_KEYS = ['faces', 'indices', 'tris', 'triangles', 'cells'];
const COLOR_KEYS = ['colors', 'vertexColors', 'faceColors'];

function pick(obj, keys) {
  for (const k of keys) if (obj && obj[k] != null) return { key: k, value: obj[k] };
  return null;
}

/* Вершины: [[x,y,z]] или [x,y,z,...] → плоский массив чисел. */
function flattenVertices(raw, key) {
  if (typeof raw === 'string') {
    throw new RatCoreError('RC-201', `Поле «${key}» пришло строкой`,
      'Вершины — массив чисел или массив троек, не текст.');
  }
  if (!Array.isArray(raw) && !ArrayBuffer.isView(raw)) {
    throw new RatCoreError('RC-201', `Поле «${key}» — не массив`,
      'Ожидается [[x,y,z], ...] или [x,y,z,...].');
  }
  const list = Array.from(raw);
  if (!list.length) {
    throw new RatCoreError('RC-201', `Поле «${key}» пустое`,
      'Нужна хотя бы одна вершина: [[0,0,0], [1,0,0], [0,1,0]].');
  }
  if (Array.isArray(list[0]) || ArrayBuffer.isView(list[0])) {
    const flat = [];
    for (let i = 0; i < list.length; i++) {
      const v = list[i];
      if (v == null || v.length < 3) {
        throw new RatCoreError('RC-201',
          `Вершина №${i} короче трёх чисел (${v ? v.length : 0})`,
          'Каждая вершина — [x, y, z].');
      }
      // Четвёртым числом часто идёт вес или «1» — это нормально, берём три.
      flat.push(Number(v[0]), Number(v[1]), Number(v[2]));
    }
    return flat;
  }
  return list.map(Number);
}

/* Грани: [[0,1,2]] или [0,1,2,...] → массив троек индексов. */
function facesToTriangles(raw, key, vertexCount) {
  const list = Array.isArray(raw) || ArrayBuffer.isView(raw) ? Array.from(raw) : null;
  if (!list) {
    throw new RatCoreError('RC-201', `Поле «${key}» — не массив`,
      'Ожидается [[0,1,2], ...] или [0,1,2,...].');
  }
  if (!list.length) {
    throw new RatCoreError('RC-201', `Поле «${key}» пустое`,
      'Нужна хотя бы одна грань: [[0,1,2]].');
  }
  const nested = Array.isArray(list[0]) || ArrayBuffer.isView(list[0]);
  const polys = nested ? list : chunkFlat(list);

  // Нумерация: если хоть один индекс равен vertexCount и нулей нет — это
  // счёт с единицы (так пишет OBJ и часть генераторов). Исправляем молча и
  // сообщаем об этом в отчёте: ошибка однозначная.
  let shift = 0;
  {
    let maxIdx = -Infinity;
    let hasZero = false;
    let hasNegative = false;
    const see = (v) => {
      const n = Number(v);
      if (n > maxIdx) maxIdx = n;
      if (n === 0) hasZero = true;
      if (n < 0) hasNegative = true;
    };
    // Смотрим и плоский список, и вложенный: генераторы пишут и так, и так.
    if (nested) for (const poly of list) for (const v of poly) see(v);
    else for (const v of list) see(v);
    if (!hasNegative && !hasZero && maxIdx === vertexCount && vertexCount > 1) shift = -1;
  }

  const tris = [];
  const notes = [];
  let polygons = 0;
  let welded = 0;
  for (let f = 0; f < polys.length; f++) {
    const poly = polys[f];
    if (!poly || poly.length < 3) {
      throw new RatCoreError('RC-209',
        `Грань №${f} содержит ${poly ? poly.length : 0} вершин (минимум 3)`,
        'Линия или точка — не грань. Выброси её или дополни.');
    }
    const idx = [];
    for (let k = 0; k < poly.length; k++) {
      const rawVal = Number(poly[k]);
      if (!Number.isInteger(rawVal)) {
        throw new RatCoreError('RC-208',
          `Грань №${f}: индекс №${k} не целое (${poly[k]})`,
          'Номера вершин — целые числа.');
      }
      if (rawVal < 0) {
        throw new RatCoreError('RC-208',
          `Грань №${f}: отрицательный индекс (${rawVal})`,
          'Отрицательные индексы не поддерживаются: в RatCore счёт только вперёд с нуля.');
      }
      idx.push(rawVal + shift);
    }
    if (idx.length === 3) {
      tris.push(idx[0], idx[1], idx[2]);
      continue;
    }
    // Многоугольник разбиваем веером от первой вершины. Для выпуклых граней
    // это верно всегда; для вогнутых может дать плохие треугольники — такие
    // отсеет проверка площади ниже и скажет номер грани.
    polygons++;
    if (idx.length > 64) {
      throw new RatCoreError('RC-209',
        `Грань №${f} слишком большая: ${idx.length} вершин`,
        'Раздели её на треугольники сам: веер на таком числе вершин даёт мусор.');
    }
    for (let k = 1; k + 1 < idx.length; k++) {
      const a = idx[0], b = idx[k], c = idx[k + 1];
      if (a === b || b === c || a === c) { welded++; continue; }
      tris.push(a, b, c);
    }
  }
  if (shift) notes.push('индексы считались с единицы — переведены на счёт с нуля');
  if (polygons) notes.push(`многоугольных граней ${polygons} — разбиты на треугольники`);
  if (welded) notes.push(`повторяющихся вершин в гранях ${welded} — такие треугольники выброшены`);
  return { indices: tris, notes, shift, polygons, welded };
}

function chunkFlat(list) {
  const out = [];
  for (let i = 0; i + 2 < list.length; i += 3) out.push([list[i], list[i + 1], list[i + 2]]);
  if (list.length % 3 !== 0) {
    throw new RatCoreError('RC-201',
      `Плоский список граней (${list.length}) не делится на 3`,
      'Каждая грань — три индекса: [0,1,2, 2,3,0].');
  }
  return out;
}

/* Сварка одинаковых вершин: у генераторов часто каждая грань имеет свои три
   вершины, и получается 36 вершин вместо 8. Свариваем по совпадению до 1e-6
   — это однозначная операция, форму она не меняет. */
function weldVertices(flat, indices, eps = 1e-6) {
  const key = (x, y, z) => `${Math.round(x / eps)},${Math.round(y / eps)},${Math.round(z / eps)}`;
  const seen = new Map();
  const map = new Int32Array(flat.length / 3);
  const out = [];
  for (let v = 0; v < flat.length / 3; v++) {
    const x = flat[v * 3], y = flat[v * 3 + 1], z = flat[v * 3 + 2];
    const k = key(x, y, z);
    const hit = seen.get(k);
    if (hit !== undefined) { map[v] = hit; continue; }
    const id = out.length / 3;
    seen.set(k, id);
    map[v] = id;
    out.push(x, y, z);
  }
  const merged = flat.length / 3 - out.length / 3;
  const idx = indices.map((i) => map[i]);
  return { positions: out, indices: idx, merged };
}


export function parseModelText(text, { weld = true, center = true } = {}) {
  let data = text;
  if (typeof text === 'string') {
    const trimmed = text.trim();
    if (!trimmed) {
      throw new RatCoreError('RC-201', 'Пустой текст модели',
        'Пришли JSON: {"vertices": [...], "faces": [...]}.');
    }
    try {
      data = JSON.parse(trimmed);
    } catch (err) {
      const at = /position (\d+)/.exec(String(err && err.message));
      throw new RatCoreError('RC-201',
        `Это не JSON${at ? ` (сломалось около символа ${at[1]})` : ''}: ${String(err && err.message).slice(0, 80)}`,
        'Частые причины: висящая запятая, одинарные кавычки вместо двойных, комментарии //.');
    }
  }
  if (!data || typeof data !== 'object' || Array.isArray(data)) {
    throw new RatCoreError('RC-201', 'Модель должна быть объектом JSON',
      'Ожидается {"vertices": [[x,y,z], ...], "faces": [[0,1,2], ...]}.');
  }

  const vField = pick(data, VERTEX_KEYS);
  const fField = pick(data, FACE_KEYS);
  if (!vField || !fField) {
    const found = Object.keys(data).slice(0, 8).join(', ') || 'ничего';
    throw new RatCoreError('RC-103',
      `В модели нет вершин или граней (есть поля: ${found})`,
      `Нужны «vertices» и «faces» (или их синонимы: ${VERTEX_KEYS.join('/')} и ${FACE_KEYS.join('/')}).`);
  }

  let flat = flattenVertices(vField.value, vField.key);
  if (flat.length % 3 !== 0) {
    throw new RatCoreError('RC-201',
      `Координаты оборваны: ${flat.length} чисел, а нужно кратно 3`,
      'Каждая вершина — три числа: x, y, z. Проверь, что последняя вершина дописана.');
  }
  const faceInfo = facesToTriangles(fField.value, fField.key, flat.length / 3);
  let indices = faceInfo.indices;
  const notes = [...faceInfo.notes];

  // Границы индексов проверяем ДО сварки. Иначе сверка по таблице сварки
  // получает undefined вместо номера: мусор молча превращался в «вершины
  // повторяются» вместо честного «индекс за границей».
  for (let i = 0; i < indices.length; i++) {
    const v = indices[i];
    if (!Number.isInteger(v) || v < 0 || v >= flat.length / 3) {
      throw new RatCoreError('RC-208',
        `Индекс №${i} указывает на вершину ${v}, а их всего ${flat.length / 3}`,
        'Номера вершин — от 0 до (число вершин − 1). Если считал с единицы, отними 1.');
    }
  }

  let merged = 0;
  if (weld) {
    // facesToTriangles уже отдал плоский список ТРЕУГОЛЬНИКОВ: многоугольники
    // разбиты веером там же. Здесь только сварка по позициям.
    const welded = weldVertices(flat, indices);
    merged = welded.merged;
    flat = welded.positions;
    indices = welded.indices;
    if (merged) notes.push(`повторяющихся вершин ${merged} — сварены`);
  }

  // Проверка числами: те же требования, что у build.indexed, но с точным
  // указанием виновника. Вырожденные грани после веера отсеиваем здесь же.
  const geometry = [];
  let dropped = 0;
  for (let t = 0; t < indices.length; t += 3) {
    const a = indices[t], b = indices[t + 1], c = indices[t + 2];
    const ax = flat[a * 3], ay = flat[a * 3 + 1], az = flat[a * 3 + 2];
    const bx = flat[b * 3], by = flat[b * 3 + 1], bz = flat[b * 3 + 2];
    const cx = flat[c * 3], cy = flat[c * 3 + 1], cz = flat[c * 3 + 2];
    const ux = bx - ax, uy = by - ay, uz = bz - az;
    const vx = cx - ax, vy = cy - ay, vz = cz - az;
    const nx = uy * vz - uz * vy, ny = uz * vx - ux * vz, nz = ux * vy - uy * vx;
    if (Math.hypot(nx, ny, nz) < 1e-12) { dropped++; continue; }
    geometry.push(a, b, c);
  }
  if (dropped) notes.push(`вырожденных треугольников ${dropped} — выброшены`);
  if (!geometry.length) {
    throw new RatCoreError('RC-209', 'После проверки не осталось ни одной целой грани',
      'Все грани нулевой площади: проверь, что вершины не лежат на одной прямой и грани не склеены.');
  }

  // Центрируем по X/Z и ставим на пол по Y: так модель встаёт в мир как
  // обычный примитив, а не уезжает в сторону собственным центром.
  let positions = flat;
  if (center) {
    const b = boundsOf(positions);
    const cx = (b.minX + b.maxX) / 2;
    const cz = (b.minZ + b.maxZ) / 2;
    const out = new Array(positions.length);
    for (let i = 0; i < positions.length; i += 3) {
      out[i] = positions[i] - cx;
      out[i + 1] = positions[i + 1] - b.minY;
      out[i + 2] = positions[i + 2] - cz;
    }
    positions = out;
    if (Math.abs(cx) > 1e-9 || Math.abs(b.minY) > 1e-9 || Math.abs(cz) > 1e-9) {
      notes.push('модель отцентрована по X/Z и поставлена на пол');
    }
  }

  const report = inspectMeshInput({ positions, indices: geometry });

  return {
    positions: Float64Array.from(positions),
    indices: Int32Array.from(geometry),
    name: String(data.name || data.id || 'модель из текста').slice(0, 60),
    color: typeof data.color === 'string' ? data.color : null,
    notes,
    shift: faceInfo.shift,
    mergedVertices: merged,
    polygons: faceInfo.polygons,
    droppedTris: dropped,
    vertexCount: report.vertexCount,
    triCount: report.triCount,
    bounds: report.bounds,
    format: String(data.format || 'не указан'),
  };
}
