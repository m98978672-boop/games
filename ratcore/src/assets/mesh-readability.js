/* Читаемость силуэта: видно ли, ЧТО это, с одного взгляда.

   Зачем это отдельно от пропорций. Пропорции отвечают на вопрос «стул ли
   это по числам»: сиденье 45 см, спинка 40. Но модель может пройти все
   числа и всё равно выглядеть плохо: ножки толщиной 8 мм (в кадре их нет),
   деталь, висящая в воздухе, силуэт, слившийся в один блок — сбоку такой
   стул читается как тумба.

   Человек судит по силуэту, а не по числам. Здесь силуэт и меряется:
   заливка против выпуклой оболочки (сплошной блок или форма с просветами),
   толщина самых мелких частей относительно целого, части, не касающиеся
   остального.

   Это не «вкус». Вкус — «спинка слишком прямая», «цвет не тот». Здесь только
   то, что можно посчитать и что объективно ломает восприятие: невидимые
   детали, висящие в воздухе куски, силуэт без единого просвета у предмета,
   который без просветов не бывает.

   Модуль чистый: вход — буферы модели, выход — числа и человеческий вывод. */

import { RatCoreError } from '../core/seal.js';
import { meshIslands } from './mesh-inspect.js';

// Виды: те же оси, что у рендера, но здесь нужен только силуэт.
const VIEWS = {
  front: { right: [1, 0, 0], up: [0, 1, 0], name: 'спереди' },
  side: { right: [0, 0, 1], up: [0, 1, 0], name: 'сбоку' },
  top: { right: [1, 0, 0], up: [0, 0, 1], name: 'сверху' },
};

const dot = (a, b) => a[0] * b[0] + a[1] * b[1] + a[2] * b[2];

/**
 * Заливка силуэта: какие пиксели закрыты моделью.
 * Без z-буфера и света — для силуэта нужен сам факт перекрытия.
 */
export function silhouetteMask(positions, indices, viewKey = 'front', { size = 96 } = {}) {
  const view = VIEWS[viewKey];
  if (!view) throw new RatCoreError('RC-103', `Неизвестный вид силуэта: ${viewKey}`, `Допустимы: ${Object.keys(VIEWS).join(', ')}.`);
  const n = Math.max(32, Math.min(256, Math.floor(size) || 96));
  const mask = new Uint8Array(n * n);
  const verts = positions.length / 3;
  if (!verts) return { mask, size: n, filled: 0, view: viewKey };

  // Проекция вершин и границы в плоскости вида.
  const pu = new Float64Array(verts);
  const pv = new Float64Array(verts);
  let minU = Infinity, maxU = -Infinity, minV = Infinity, maxV = -Infinity;
  for (let v = 0; v < verts; v++) {
    const x = positions[v * 3], y = positions[v * 3 + 1], z = positions[v * 3 + 2];
    const u = dot([x, y, z], view.right);
    const w = dot([x, y, z], view.up);
    pu[v] = u; pv[v] = w;
    if (u < minU) minU = u; if (u > maxU) maxU = u;
    if (w < minV) minV = w; if (w > maxV) maxV = w;
  }
  const spanU = Math.max(1e-9, maxU - minU);
  const spanV = Math.max(1e-9, maxV - minV);
  const scale = (n - 1) / Math.max(spanU, spanV);
  const offU = (n - spanU * scale) / 2;
  const offV = (n - spanV * scale) / 2;
  // Y экрана вниз, Y модели вверх.
  const sx = (u) => offU + (u - minU) * scale;
  const sy = (w) => n - 1 - (offV + (w - minV) * scale);

  let filled = 0;
  const triCount = Math.floor(indices.length / 3);
  for (let t = 0; t < triCount; t++) {
    const a = indices[t * 3], b = indices[t * 3 + 1], c = indices[t * 3 + 2];
    const ax = sx(pu[a]), ay = sy(pv[a]);
    const bx = sx(pu[b]), by = sy(pv[b]);
    const cx = sx(pu[c]), cy = sy(pv[c]);
    const area2 = (bx - ax) * (cy - ay) - (by - ay) * (cx - ax);
    if (Math.abs(area2) < 1e-9) continue;
    const lo = Math.max(0, Math.floor(Math.min(ax, bx, cx)));
    const hi = Math.min(n - 1, Math.ceil(Math.max(ax, bx, cx)));
    const lo2 = Math.max(0, Math.floor(Math.min(ay, by, cy)));
    const hi2 = Math.min(n - 1, Math.ceil(Math.max(ay, by, cy)));
    for (let py = lo2; py <= hi2; py++) {
      const y = py + 0.5;
      for (let px = lo; px <= hi; px++) {
        const x = px + 0.5;
        // Барицентрика со знаком: точка внутри, если все три одного знака.
        const w0 = ((bx - x) * (cy - y) - (by - y) * (cx - x)) / area2;
        const w1 = ((cx - x) * (ay - y) - (cy - y) * (ax - x)) / area2;
        const w2 = 1 - w0 - w1;
        if (w0 < -0.001 || w1 < -0.001 || w2 < -0.001) continue;
        const idx = py * n + px;
        if (!mask[idx]) { mask[idx] = 1; filled++; }
      }
    }
  }
  return { mask, size: n, filled, view: viewKey };
}

/** Выпуклая оболочка точек (монотонная цепочка). */
function hullPoints(points) {
  if (points.length < 3) return 0;
  const pts = points.slice().sort((p, q) => (p[0] - q[0]) || (p[1] - q[1]));
  const cross = (o, a, b) => (a[0] - o[0]) * (b[1] - o[1]) - (a[1] - o[1]) * (b[0] - o[0]);
  const lower = [];
  for (const p of pts) {
    while (lower.length >= 2 && cross(lower[lower.length - 2], lower[lower.length - 1], p) <= 0) lower.pop();
    lower.push(p);
  }
  const upper = [];
  for (let i = pts.length - 1; i >= 0; i--) {
    const p = pts[i];
    while (upper.length >= 2 && cross(upper[upper.length - 2], upper[upper.length - 1], p) <= 0) upper.pop();
    upper.push(p);
  }
  return lower.slice(0, -1).concat(upper.slice(0, -1));
}

/* Оболочка, закрашенная ТЕМ ЖЕ правилом (центр пикселя внутри), что и силуэт.
   Иначе сравнивать нельзя: площадь многоугольника по центрам пикселей меньше
   числа закрашенных пикселей, и «сплошность» выходила 100% у любой формы. */
function rasterizeHull(hull, n) {
  const mask = new Uint8Array(n * n);
  if (hull.length < 3) return { mask, filled: 0 };
  const { points } = hull;
  let filled = 0;
  for (let i = 1; i + 1 < points.length; i++) {
    const a = points[0], b = points[i], c = points[i + 1];
    const area2 = (b[0] - a[0]) * (c[1] - a[1]) - (b[1] - a[1]) * (c[0] - a[0]);
    if (Math.abs(area2) < 1e-9) continue;
    const lo = Math.max(0, Math.floor(Math.min(a[0], b[0], c[0])));
    const hi = Math.min(n - 1, Math.ceil(Math.max(a[0], b[0], c[0])));
    const lo2 = Math.max(0, Math.floor(Math.min(a[1], b[1], c[1])));
    const hi2 = Math.min(n - 1, Math.ceil(Math.max(a[1], b[1], c[1])));
    for (let py = lo2; py <= hi2; py++) {
      for (let px = lo; px <= hi; px++) {
        const x = px + 0.5, y = py + 0.5;
        const w0 = ((b[0] - x) * (c[1] - y) - (b[1] - y) * (c[0] - x)) / area2;
        const w1 = ((c[0] - x) * (a[1] - y) - (c[1] - y) * (a[0] - x)) / area2;
        const w2 = 1 - w0 - w1;
        if (w0 < -0.001 || w1 < -0.001 || w2 < -0.001) continue;
        const idx = py * n + px;
        if (!mask[idx]) { mask[idx] = 1; filled++; }
      }
    }
  }
  return { mask, filled };
}

/**
 * Заливка против выпуклой оболочки — «сплошной ли это блок».
 * 1.0 — силуэт выпуклый (кирпич), 0.6 — с большими просветами (стул сбоку).
 */
export function silhouetteSolidity(maskInfo) {
  const { mask, size: n } = maskInfo;
  if (!maskInfo.filled) return null;
  const points = [];
  for (let y = 0; y < n; y++) {
    for (let x = 0; x < n; x++) {
      if (mask[y * n + x]) points.push([x + 0.5, y + 0.5]);
    }
  }
  const hull = rasterizeHull({ points: hullPoints(points) }, n);
  if (!hull.filled) return null;
  return Math.min(1, maskInfo.filled / hull.filled);
}

/**
 * Самый крупный просвет внутри силуэта, в долях габарита вида.
 * Считается по строкам: самая длинная непрерывная дырка, окружённая
 * материалом слева и справа — то, что человек видит как «просвет».
 */
export function widestGap(maskInfo) {
  const { mask, size: n } = maskInfo;
  let best = 0;
  for (let y = 0; y < n; y++) {
    let x = 0;
    while (x < n) {
      if (mask[y * n + x]) { x++; continue; }
      let x2 = x;
      while (x2 < n && !mask[y * n + x2]) x2++;
      // Дырка должна быть между материалом, а не с краю кадра.
      const leftSolid = x > 0 && mask[y * n + x - 1];
      const rightSolid = x2 < n && mask[y * n + x2];
      if (leftSolid && rightSolid) best = Math.max(best, x2 - x);
      x = x2;
    }
  }
  return best / n;
}

/** Части модели, которые не касаются остальных: висят в воздухе. */
export function floatingIslands(positions, indices, { tolerance = 0.004 } = {}) {
  const islands = meshIslands(positions, indices);
  if (islands.length < 2) return { islands: islands.length, floating: [] };
  const boxes = islands.map((r) => r.bounds);
  const touch = (a, b, tol) => (
    a.minX - tol <= b.maxX && b.minX - tol <= a.maxX
    && a.minY - tol <= b.maxY && b.minY - tol <= a.maxY
    && a.minZ - tol <= b.maxZ && b.minZ - tol <= a.maxZ
  );
  const floating = [];
  for (let i = 0; i < boxes.length; i++) {
    let touches = false;
    for (let j = 0; j < boxes.length; j++) {
      if (i === j) continue;
      if (touch(boxes[i], boxes[j], tolerance)) { touches = true; break; }
    }
    if (!touches) {
      const b = boxes[i];
      floating.push({
        size: {
          x: Number((b.maxX - b.minX).toFixed(4)),
          y: Number((b.maxY - b.minY).toFixed(4)),
          z: Number((b.maxZ - b.minZ).toFixed(4)),
        },
        y: Number(b.minY.toFixed(4)),
      });
    }
  }
  return { islands: islands.length, floating };
}

/**
 * Толщина самых мелких частей относительно целого.
 * Деталь тоньше 1.5% габарита в кадре исчезает: на стуле высотой 85 см это
 * 13 мм — как раз «ножки из проволоки», которые на рендере не видно.
 */
export function thinnestPart(positions, indices, size) {
  const islands = meshIslands(positions, indices);
  const maxDim = Math.max(size.x, size.y, size.z) || 0;
  if (!maxDim) return null;
  let thinnest = null;
  for (const r of islands) {
    const dims = [r.bounds.maxX - r.bounds.minX, r.bounds.maxY - r.bounds.minY, r.bounds.maxZ - r.bounds.minZ];
    const t = Math.min(...dims);
    if (!(t > 0)) continue;
    const share = t / maxDim;
    if (!thinnest || share < thinnest.share) {
      thinnest = { thickness: t, share, dims: dims.map((v) => Number(v.toFixed(4))) };
    }
  }
  if (!thinnest) return null;
  return {
    thickness: Number(thinnest.thickness.toFixed(4)),
    share: Number(thinnest.share.toFixed(4)),
    // Часть, у которой самая мелкая сторона — обычно ножка, ручка, обод.
    part: thinnest.dims,
  };
}

/* Сколько просвета в силуэте считается нормой. Предметы с ножками и
   подвесами обязаны им давать: иначе силуэт = блок. Сплошные предметы
   (меч, бутылка, дом) проверяются только на вменяемость. */
/* Самая мелкая сторона детали в долях габарита. Меч и бутылка законно тонкие
   (клинок, горлышко), а ножка стула тоньше 2% габарита — это проволока.
   Числа из реальных размеров: у стула 85 см это 1.7 см (настоящие ножки
   2–3 см), у лампы 1.6 м — 1.3 см (стойки бывают такие). */
const MIN_PART_SHARE = {
  chair: 0.02,
  armchair: 0.02,
  table: 0.02,
  house: 0.02,
  car: 0.01,
  mug: 0.01,
  bottle: 0.008,
  sword: 0.005,
  lamp: 0.008,
};
const DEFAULT_MIN_PART_SHARE = 0.015;

/* Оценка «видно ли это на картинке»: рендер по умолчанию 256 px на вид. */
const RENDER_PX = 240;

const SOLIDITY_LIMIT = {
  chair: 0.82,
  armchair: 0.86,
  table: 0.82,
  lamp: 0.86,
  mug: 0.94,
  sword: 0.97,
  house: 0.97,
  car: 0.94,
  bottle: 0.96,
};

/**
 * Полный отчёт о читаемости. Ошибки — в терминах того, что видно глазами.
 */
export function readabilityReport(positions, indices, { subject = null, size = null } = {}) {
  if (!positions || !indices || indices.length < 3) {
    throw new RatCoreError('RC-201', 'Нечего измерять: нет граней', 'Передай mesh: хэндл модели.');
  }
  const s = size || { x: 1, y: 1, z: 1 };
  // У плоской вещи (меч) один из видов почти пуст — это её природа. Брак
  // объявляем, только когда почему-то «пустым» оказался вид, который у
  // предмета обязан быть широким.
  const THIN_OK = { sword: ['side'], mug: [], bottle: [], lamp: [], chair: ['top'], table: ['top'], house: ['top'], car: ['top'] };
  const thinOk = new Set(subject ? (THIN_OK[subject] || []) : []);
  const views = {};
  for (const key of Object.keys(VIEWS)) {
    const info = silhouetteMask(positions, indices, key, { size: 96 });
    // Наклон верхней кромки силуэта: насколько верх силуэта «гуляет» по
    // ширине кадра. У коробки и плиты кромка ровная (0), у ската крыши она
    // поднимается к коньку — это и есть то, чем настоящая крыша отличается
    // от плоской плиты, положенной на стены.
    let topMin = Infinity;
    let topMax = -Infinity;
    for (let x = 0; x < info.size; x++) {
      let top = -1;
      for (let y = 0; y < info.size; y++) if (info.mask[y * info.size + x]) top = y;
      if (top < 0) continue;
      if (top < topMin) topMin = top;
      if (top > topMax) topMax = top;
    }
    const topSlope = topMax > topMin ? (topMax - topMin) / info.size : 0;
    views[key] = {
      view: key,
      name: VIEWS[key].name,
      filled: Number((info.filled / (info.size * info.size)).toFixed(4)),
      solidity: (() => { const v = silhouetteSolidity(info); return v === null ? null : Number(v.toFixed(3)); })(),
      widestGap: Number(widestGap(info).toFixed(3)),
      topSlope: Number(topSlope.toFixed(3)),
    };
  }
  const floating = floatingIslands(positions, indices);
  const thin = thinnestPart(positions, indices, s);
  const maxDim = Math.max(s.x || 0, s.y || 0, s.z || 0) || 1;

  const issues = [];
  // 1. Висящие в воздухе части: с любой стороны это видно сразу.
  if (floating.floating.length) {
    const f = floating.floating[0];
    issues.push({
      code: 'floating_part',
      what: 'деталь висит в воздухе и не касается остальной модели',
      got: floating.floating.length,
      fix: `сдвинь её к остальному или убери: между ней и моделью зазор (на высоте ${(f.y * 100).toFixed(0)} см). Ближайшая деталь должна касаться или соединяться перемычкой`,
    });
  }
  // 2. Детали, которых не видно. Порог зависит от предмета: клинок меча тонкий
  // законно, ножка стула из проволоки — нет. Плюс переводим в пиксели рендера:
  // «2 пикселя в кадре 256» — это то, что человек реально не увидит.
  const minShare = subject ? (MIN_PART_SHARE[subject] ?? DEFAULT_MIN_PART_SHARE) : DEFAULT_MIN_PART_SHARE;
  if (thin && thin.share < minShare) {
    const px = (thin.thickness / maxDim) * RENDER_PX;
    issues.push({
      code: 'invisible_detail',
      what: `самая тонкая часть — ${(thin.thickness * 100).toFixed(1)} см, это ${px.toFixed(1)} пикселя в кадре: её не видно`,
      got: Number((thin.thickness * 100).toFixed(1)),
      fix: `при габарите ${(maxDim * 100).toFixed(0)} см деталь должна быть не тоньше ${(maxDim * minShare * 100).toFixed(1)} см — тогда это ${(minShare * RENDER_PX).toFixed(0)}+ пикселя и читается`,
    });
  }
  // 3. Силуэт-блок. Считаем НЕ «самый сплошной вид», а самый удачный: у стула
  // сверху сплошное сиденье — это правильно. Блок — когда просвета нет НИ В
  // ОДНОМ виде, то есть модель с любой стороны выглядит кирпичом.
  const limit = subject ? SOLIDITY_LIMIT[subject] : null;
  if (limit !== null && limit !== undefined) {
    const gapBest = Math.max(...Object.values(views).map((v) => v.widestGap));
    const best = Object.values(views)
      .filter((v) => v.solidity !== null)
      .sort((a, b) => a.solidity - b.solidity)[0];
    // Плита (столешница, сиденье как деталь) просвета не даёт законно: она
    // выпуклая во всех видах. За блок её не считаем.
    const thinSlab = (s.y || 0) > 0 && (s.y || 0) <= 0.18 && (s.y || 0) < (s.x || 0) * 0.4;
    // Наклонный скат: верх силуэта поднимается к коньку, а не идёт ровной
    // линией, как у коробки или плиты.
    const pitchedTop = Object.values(views).some((v) => v.topSlope > 0.15);
    if (best && gapBest < 0.05 && !thinSlab && !pitchedTop) {
      issues.push({
        code: 'blocky_silhouette',
        what: `силуэт читается как сплошной блок: просвета между деталями нет ни с одной стороны (лучший вид — ${best.name}, заливка ${(best.solidity * 100).toFixed(0)}%)`,
        got: Number(best.solidity.toFixed(3)),
        fix: `просвет в лучшем случае ${(gapBest * 100).toFixed(0)}% габарита. Разнеси ноги, оторви сиденье от пола, оставь воздух между деталями`,
      });
    }
  }
  // 4. Совсем пустой кадр с одной стороны: модель плоская, как открытка.
  const emptyView = Object.values(views).find((v) => v.filled < 0.004 && !thinOk.has(v.view));
  if (emptyView) {
    issues.push({
      code: 'flat_silhouette',
      what: `в виде ${emptyView.name} модель почти не занимает кадр — она плоская`,
      got: emptyView.filled,
      fix: 'у модели нет толщины по этой оси: вытяни её (build.scale по нужной оси) или это ошибка сборки',
    });
  }

  const worstCode = issues[0] ? issues[0].code : null;
  const verdict = issues.length
    ? `с виду не читается: ${issues.map((i) => i.what).join('; ')}`
    : 'силуэт читается: детали видны, части соединены, у формы есть просветы';

  return {
    subject,
    views,
    islands: floating.islands,
    floatingParts: floating.floating,
    thinnest: thin,
    issues,
    verdict,
    worstCode,
    ok: issues.length === 0,
    honest: 'Оценка по силуэту: видимость деталей, связность, просветы. Вкус, посадка и стиль здесь не оцениваются — это не «правильный ответ», а проверка на то, что модель не разваливается на глаз.',
  };
}
