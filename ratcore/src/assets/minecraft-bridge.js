/* Мост к воксельному миру: то, что реально нужно «движку внутри Minecraft».

   Честно о границе. Настоящий мод для Minecraft — это Java-код, который
   выполняется в JVM самой игры. Это не «второй движок, который перестраивает
   Minecraft»: переписать чужую игру своим движком нельзя, и обещать это было
   бы враньём. Что можно и что здесь сделано — три вещи, которые приносят
   пользу и не врут:

     1. ВОКСЕЛЬНЫЙ МЕШ. Мир Minecraft — это блоки. `build.voxels` уже собирает
        такие миры. Здесь — шаг от вокселей к тому, что игра может показать:
        грани только там, где есть сосед-воздух, склейка одинаковых граней
        (жадное слияние), отсечение невидимых блоков внутри массива.
     2. СНАПШОТ МИРА. Движок может отдать сцему компактным пакетом (палитра +
        индексы, а не объекты), чтобы хост — мод, сервер, плагин — собрал её
        у себя. Пакет маленький и воспроизводимый.
     3. ПОРЯДОК И СТАБИЛЬНОСТЬ. Детерминированный порядок обхода: одинаковый
        вход даёт побайтно одинаковый выход. Без этого «ультра-оптимизация»
        превращается в мерцающие дыры.

   Модуль чистый: ни движка, ни состояния. */

import { RatCoreError } from '../core/seal.js';

const FACES = [
  // dir: [dx, dy, dz], corner order: counter-clockwise, outward normal
  { name: '+x', dir: [1, 0, 0], corners: [[1, 0, 0], [1, 1, 0], [1, 1, 1], [1, 0, 1]] },
  { name: '-x', dir: [-1, 0, 0], corners: [[0, 0, 1], [0, 1, 1], [0, 1, 0], [0, 0, 0]] },
  { name: '+y', dir: [0, 1, 0], corners: [[0, 1, 0], [0, 1, 1], [1, 1, 1], [1, 1, 0]] },
  { name: '-y', dir: [0, -1, 0], corners: [[0, 0, 1], [0, 0, 0], [1, 0, 0], [1, 0, 1]] },
  { name: '+z', dir: [0, 0, 1], corners: [[0, 0, 1], [1, 0, 1], [1, 1, 1], [0, 1, 1]] },
  { name: '-z', dir: [0, 0, -1], corners: [[0, 0, 0], [0, 1, 0], [1, 1, 0], [1, 0, 0]] },
];

const key3 = (x, y, z) => `${x},${y},${z}`;

/**
 * Отпечаток видимых граней: какие грани каждого блока смотрят в воздух.
 * Блок с шестью соседями внутри массива не виден вовсе — его выбрасываем.
 */
function visibleFaces(cells) {
  const map = new Map();
  for (const c of cells) map.set(key3(c.x, c.y, c.z), c);
  const out = [];
  for (const c of cells) {
    const faces = [];
    for (const f of FACES) {
      const [dx, dy, dz] = f.dir;
      if (!map.has(key3(c.x + dx, c.y + dy, c.z + dz))) faces.push(f.name);
    }
    if (faces.length) out.push({ ...c, faces });
  }
  return { visible: out, hidden: cells.length - out.length };
}

/**
 * Жадное слияние граней в прямоугольники. Это то, что делает воксельный
 * рендер быстрым: стена 32×32 — это один прямоугольник, а не 1024 квадрата.
 * Слияние идёт в плоскости по осям u/v, только для граней с одинаковым
 * материалом и одинаковым направлением.
 */
function greedyRectangles(visible) {
  const byFace = new Map();
  for (const c of visible) {
    for (const face of c.faces) {
      const axis = face[1] === 'x' ? 'x' : face[1] === 'y' ? 'y' : 'z';
      const sign = face[0] === '+' ? 1 : -1;
      // Плоскость грани: по оси, перпендикулярной грани, координата = c[axis] (+1 для +)
      const level = axis === 'x' ? (sign > 0 ? c.x + 1 : c.x)
        : axis === 'y' ? (sign > 0 ? c.y + 1 : c.y)
          : (sign > 0 ? c.z + 1 : c.z);
      const k = `${axis}${sign}:${level}:${c.mat ?? 0}`;
      let list = byFace.get(k);
      if (!list) { list = []; byFace.set(k, list); }
      list.push(c);
    }
  }
  const rects = [];
  for (const [k, list] of byFace) {
    const [head] = k.split(':');
    const axis = head[0];
    const sign = Number(head.slice(1));
    const level = Number(k.split(':')[1]);
    const mat = Number(k.split(':')[2]);
    // Разворачиваем плоскость в 2D: u/v — две другие оси.
    const uAxis = axis === 'x' ? 'y' : 'x';
    const vAxis = axis === 'z' ? 'y' : 'z';
    const cells = new Map();
    let minU = Infinity, minV = Infinity, maxU = -Infinity, maxV = -Infinity;
    for (const c of list) {
      const u = c[uAxis], v = c[vAxis];
      cells.set(`${u},${v}`, true);
      if (u < minU) minU = u; if (u > maxU) maxU = u;
      if (v < minV) minV = v; if (v > maxV) maxV = v;
    }
    const used = new Set();
    for (let v = minV; v <= maxV; v++) {
      for (let u = minU; u <= maxU; u++) {
        const key = `${u},${v}`;
        if (!cells.has(key) || used.has(key)) continue;
        // Расширяем по u, потом по v — так прямоугольники выходят крупными.
        let w = 1;
        while (cells.has(`${u + w},${v}`) && !used.has(`${u + w},${v}`)) w++;
        let h = 1;
        let grow = true;
        while (grow) {
          for (let i = 0; i < w; i++) {
            if (!cells.has(`${u + i},${v + h}`) || used.has(`${u + i},${v + h}`)) { grow = false; break; }
          }
          if (grow) h++;
        }
        for (let dv = 0; dv < h; dv++) for (let du = 0; du < w; du++) used.add(`${u + du},${v + dv}`);
        rects.push({ axis, sign, level, mat, u, v, w, h });
      }
    }
  }
  return rects;
}

/**
 * Главный вход: воксели → видимые грани → слитые прямоугольники.
 * Возвращает статистику, по которой видно выигрыш: сколько граней было бы
 * без слияния и сколько стало.
 */
export function voxelSurfaceReport(cells, { voxelSize = 1 } = {}) {
  if (!Array.isArray(cells) || !cells.length) {
    throw new RatCoreError('RC-201', 'Пустой воксельный массив',
      'Передай cells: [{ x, y, z, mat }]. Без блоков мерить нечего.');
  }
  // Детерминированный порядок: одинаковый вход — побайтно одинаковый выход.
  const sorted = cells
    .map((c) => ({ x: Math.round(c.x), y: Math.round(c.y), z: Math.round(c.z), mat: c.mat ?? 0 }))
    .sort((a, b) => (a.y - b.y) || (a.z - b.z) || (a.x - b.x) || (a.mat - b.mat));

  const { visible, hidden } = visibleFaces(sorted);
  // Сколько было бы граней без отсечения внутренних и без слияния.
  const naiveFaces = cells.length * 6;
  const culledFaces = visible.reduce((s, c) => s + c.faces.length, 0);
  const rects = greedyRectangles(visible);
  const mergedQuads = rects.length;

  // Теоретический минимум граней для закрытого объёма: 2·(площадь проекций).
  const xs = new Set(), ys = new Set(), zs = new Set();
  for (const c of sorted) { xs.add(c.x); ys.add(c.y); zs.add(c.z); }
  const bbox = { x: xs.size, y: ys.size, z: zs.size };

  const savedByCull = naiveFaces ? (naiveFaces - culledFaces) / naiveFaces : 0;
  const savedByMerge = culledFaces ? (culledFaces - mergedQuads) / culledFaces : 0;

  return {
    blocks: sorted.length,
    hiddenBlocks: hidden,
    visibleBlocks: visible.length,
    faces: {
      naive: naiveFaces,
      afterCull: culledFaces,
      afterMerge: mergedQuads,
      // Итоговая экономия — то, что видит GPU. Считаем в «во сколько раз
      // меньше»: процент 99.95 округляется до 100 и звучит как «ничего не
      // осталось», хотя грани есть.
      totalSaved: naiveFaces ? Number((1 - mergedQuads / naiveFaces).toFixed(6)) : 0,
      timesFewer: mergedQuads ? Number((naiveFaces / mergedQuads).toFixed(1)) : null,
      byCulling: Number(savedByCull.toFixed(4)),
      byMerging: Number(savedByMerge.toFixed(4)),
    },
    quads: rects,
    bbox,
    voxelSize,
    words: mergedQuads
      ? `из ${naiveFaces} граней осталось ${mergedQuads} (в ${(naiveFaces / mergedQuads).toFixed(0)} раз меньше): ${hidden} блоков спрятаны внутри массива, одинаковые грани склеены в прямоугольники`
      : 'граней не осталось: все блоки внутри массива',
    honest: 'Это подготовка геометрии, а не мод: настоящий мод для Minecraft — Java-код внутри JVM игры. Здесь движок делает то, что от него зависит: правильную и компактную поверхность из блоков.',
  };
}

/**
 * Компактный пакет сцены для хоста: палитра + индексы вместо объектов.
 * Объект на сущность — это мегабайты на большой город; палитра с индексами —
 * десятки килобайт. Формат безверсионный и читаемый глазами (JSON).
 */
export function packScene(entities, { palette: extraPalette = [] } = {}) {
  const list = Array.isArray(entities) ? entities : [];
  const palette = [...extraPalette];
  const indexOf = (v) => {
    const i = palette.indexOf(v);
    if (i >= 0) return i;
    palette.push(v);
    return palette.length - 1;
  };
  const quant = (v) => Math.round(Number(v) * 1000) / 1000;
  const rows = all(list, (e) => [
    indexOf(e.kind || e.type || 'entity'),
    quant(e.x), quant(e.h ?? e.y ?? 0), quant(e.y ?? 0),
    quant(e.scale ?? 1),
    indexOf(String(e.meshId || (e.mesh && e.mesh.id) || '')),
  ]);
  return {
    format: 'ratcore.scene/1',
    // rows — ПЛОСКИЙ массив (6 чисел на сущность). Раньше count считал элементы
    // массива, то есть числа, и врал в шесть раз.
    count: rows.length / 6,
    stride: 6,
    palette,
    // Плоский массив чисел: разбирается быстрее, чем объекты, и меньше весит.
    fields: ['kind', 'x', 'h', 'y', 'scale', 'mesh'],
    rows,
    bytes: JSON.stringify(rows).length,
    words: `${rows.length / 6} сущностей в ${rows.length} числах, палитра ${palette.length} значений`,
  };
}

function all(list, fn) {
  const out = [];
  for (const item of list) out.push(...fn(item));
  return out;
}

/** Разбор пакета обратно — для тестов и для хоста. */
export function unpackScene(packed) {
  if (!packed || packed.format !== 'ratcore.scene/1') {
    throw new RatCoreError('RC-309', 'Не пакет сцены', 'Ожидается результат bridge.packScene ({format:"ratcore.scene/1"}).');
  }
  const out = [];
  const stride = Number(packed.stride) || 6;
  for (let i = 0; i + stride <= packed.rows.length; i += stride) {
    const r = packed.rows.slice(i, i + stride);
    out.push({
      kind: packed.palette[r[0]],
      x: r[1],
      h: r[2],
      y: r[3],
      scale: r[4],
      mesh: packed.palette[r[5]] || null,
    });
  }
  return out;
}

/* ─────────────── Модели в формате Minecraft ───────────────
   Вопрос «в Майне легче строить модельки?» — справедливый, и ответ зависит от
   того, ЧТО строится.

   Легче: блочные вещи. Дом, мебель, машина из коробок, ландшафт, пиксель-арт
   текстуры. Здесь блок — единица, и «сложить из кубов» действительно быстрее,
   чем вести вершины.

   Не легче: органическое. Круглая чашка, лицо, плащ с тканями, дерево с
   ветвями. Это десятки тысяч треугольников, и на блоках получается лестница.

   Поэтому движку нужны ОБА пути. Второй — здесь: приём модели в формате
   minecraft:model (тот самый JSON с elements/from/to). Он переводится в
   обычную геометрию, и дальше работают все проверки движка: пропорции,
   читаемость силуэта, стиль.

   Единицы: в Minecraft 16 пикселей = 1 блок, а координаты модели идут от -16
   до 32. Переводим в метры: 1 блок = 1 м, то есть 16 px = 1. */

const MC_PX_PER_BLOCK = 16;
// Формат модели: координаты в пикселях, -16..32. Делим на 16 → блоки (=метры).
const mcToMeters = (v) => Number(v) / MC_PX_PER_BLOCK;

/**
 * Разобрать JSON-модель Minecraft в обычную геометрию.
 * Каждый element — это коробка (cuboid); faces нам не нужны, геометрия от них
 * не зависит, а материал сохраняем отдельно.
 */
export function minecraftModelToMesh(model) {
  const data = typeof model === 'string' ? parseModelJson(model) : model;
  if (!data || typeof data !== 'object') {
    throw new RatCoreError('RC-201', 'Это не модель Minecraft',
      'Ожидается JSON вида {"elements":[{"from":[0,0,0],"to":[16,8,16]}]}.');
  }
  const elements = data.elements;
  if (!Array.isArray(elements) || !elements.length) {
    // Часто присылают не модель, а список текстур или blockstate — говорим, что именно.
    const fields = Object.keys(data).slice(0, 6).join(', ') || 'ничего';
    throw new RatCoreError('RC-103', 'В модели Minecraft нет элементов (elements)',
      `Есть поля: ${fields}. Похоже, это не модель: нужен файл из assets/<мод>/models/block/*.json с массивом "elements" (from/to).`);
  }

  const positions = [];
  const indices = [];
  const mats = [];
  let skipped = 0;
  let degenerate = 0;
  for (const el of elements) {
    const from = el && el.from;
    const to = el && el.to;
    if (!Array.isArray(from) || !Array.isArray(to) || from.length < 3 || to.length < 3) {
      skipped++;
      continue;
    }
    // Порядок может быть обратным (to < from) — это законно, приводим.
    const x0 = mcToMeters(Math.min(from[0], to[0])), x1 = mcToMeters(Math.max(from[0], to[0]));
    const y0 = mcToMeters(Math.min(from[1], to[1])), y1 = mcToMeters(Math.max(from[1], to[1]));
    const z0 = mcToMeters(Math.min(from[2], to[2])), z1 = mcToMeters(Math.max(from[2], to[2]));
    if (x1 - x0 <= 0 || y1 - y0 <= 0 || z1 - z0 <= 0) { degenerate++; continue; }
    const base = positions.length / 3;
    // Восемь углов коробки.
    for (const [x, y, z] of [
      [x0, y0, z0], [x1, y0, z0], [x1, y1, z0], [x0, y1, z0],
      [x0, y0, z1], [x1, y0, z1], [x1, y1, z1], [x0, y1, z1],
    ]) positions.push(x, y, z);
    // Двенадцать треугольников, наружу.
    const faces = [
      [0, 1, 2], [0, 2, 3], // -z
      [5, 4, 7], [5, 7, 6], // +z
      [4, 0, 3], [4, 3, 7], // -x
      [1, 5, 6], [1, 6, 2], // +x
      [3, 2, 6], [3, 6, 7], // +y
      [4, 5, 1], [4, 1, 0], // -y
    ];
    for (const [a, b, c] of faces) indices.push(base + a, base + b, base + c);
    mats.push(el.name || el.__comment || `element_${mats.length}`);
  }
  if (!indices.length) {
    throw new RatCoreError('RC-201', 'Модель Minecraft не дала ни одной коробки',
      `Элементов ${elements.length}, из них без from/to ${skipped}, пустых ${degenerate}. Проверь, что from и to — три числа и не совпадают.`);
  }
  const notes = [];
  if (skipped) notes.push(`элементов без from/to пропущено: ${skipped}`);
  if (degenerate) notes.push(`элементов нулевой толщины пропущено: ${degenerate}`);
  notes.push(`координаты переведены из пикселей в метры: 16 px = 1 блок = 1 м`);
  return {
    positions,
    indices,
    elements: indices.length / 36,
    materials: mats,
    notes,
    // Честно про границы формата: вращение и родительские связи не разворачиваем.
    unsupported: [
      hasField(data, 'elements', 'rotation') ? 'rotation у элементов: не разворачивается, берётся осевая коробка' : null,
      data.parent ? `parent: "${data.parent}" — наследование модели не подставляется` : null,
      data.textures ? 'textures: ссылки на картинки не разрешаются — они принадлежат чужому набору ресурсов' : null,
    ].filter(Boolean),
  };
}

function hasField(data, listKey, field) {
  const list = Array.isArray(data && data[listKey]) ? data[listKey] : [];
  return list.some((e) => e && (field in e));
}

function parseModelJson(text) {
  try {
    return JSON.parse(String(text));
  } catch (err) {
    const at = /position (\d+)/.exec(String(err && err.message));
    throw new RatCoreError('RC-201',
      `Это не JSON${at ? ` (сломалось около символа ${at[1]})` : ''}`,
      'Файлы моделей Minecraft — строгий JSON: комментарии // и висячие запятые в нём незаконны.');
  }
}

/** Собрать обратно: геометрия → блоки, если она на них похожа. */
export function meshToVoxelHints(size, { resolution = 16 } = {}) {
  const s = size || {};
  const span = Math.max(Number(s.x) || 0, Number(s.y) || 0, Number(s.z) || 0);
  if (!span) throw new RatCoreError('RC-201', 'Нулевой габарит', 'Мерить нечего: у модели нет размера.');
  // Сколько блоков по каждой оси при такой детализации.
  const along = (v) => Math.max(1, Math.round((Number(v) || 0) / (span / resolution)));
  return {
    resolution,
    blocks: { x: along(s.x), y: along(s.y), z: along(s.z) },
    blockMeters: Number((span / resolution).toFixed(4)),
    // Ниже этой детализации круглая форма станет лестницей.
    curveWarning: `при ${resolution} блоков по длинной стороне один блок = ${(span / resolution * 100).toFixed(1)} см: скругления и фаски превратятся в ступеньки`,
  };
}
