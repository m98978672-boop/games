/* Модель по фотографиям — «визуальная оболочка» (visual hull).

   Идея: у нейросети нет фотограмметрии и облака точек, зато есть картинки
   с видом спереди/сбоку/сверху. Каждая картинка задаёт силуэт — «здесь
   объект есть, здесь нет». Пересечение силуэтов и есть объём: в каждой
   ячейке сетки проверяем, попадает ли её центр во все силуэты сразу.
   Дальше из этого поля марширующими кубами снимается поверхность.

   Что это даёт на практике: по одному фото получается выдавленный силуэт
   (барельеф), по двум — тело с толщиной, по трём — узнаваемый объём. Это
   честно и предсказуемо; красивее делает не алгоритм, а число ракурсов.

   Всё детерминировано: тот же набор картинок → та же сетка → та же модель. */

import { RatCoreError } from '../core/seal.js';

const EPS = 1e-6;

/** Самый частый цвет по краям — это фон. */
function estimateBackground(pixels, width, height) {
  const counts = new Map();
  const add = (x, y) => {
    const p = pixels[y * width + x];
    // Квантуем по 8: сжатие слегка шумит, точный цвет фона не нужен.
    const key = (p & 0xf8f8f8) >>> 0;
    counts.set(key, (counts.get(key) || 0) + 1);
  };
  for (let x = 0; x < width; x++) { add(x, 0); add(x, height - 1); }
  for (let y = 0; y < height; y++) { add(0, y); add(width - 1, y); }
  let best = 0, bestKey = 0;
  for (const [key, n] of counts) if (n > best) { best = n; bestKey = key; }
  return bestKey;
}

/** Маска объекта и её габариты в долях картинки. */
export function silhouetteOf(image, { threshold = 32, background = null, invert = false } = {}) {
  const { width, height, pixels } = image;
  const bg = background == null ? estimateBackground(pixels, width, height) : background;
  const br = bg & 255, bgG = (bg >> 8) & 255, bgB = (bg >> 16) & 255;
  const mask = new Uint8Array(width * height);
  const t2 = threshold * threshold * 3;
  for (let i = 0; i < width * height; i++) {
    const p = pixels[i];
    const r = p & 255, g = (p >> 8) & 255, b = (p >> 16) & 255;
    const dr = r - br, dg = g - bgG, db = b - bgB;
    const isBg = dr * dr + dg * dg + db * db <= t2;
    // Прозрачный пиксель — всегда фон: у PNG с альфой это надёжнее цвета.
    const transparent = (p >>> 24) < 128;
    const on = transparent ? false : (invert ? isBg : !isBg);
    mask[i] = on ? 1 : 0;
  }
  let minX = width, minY = height, maxX = -1, maxY = -1, count = 0;
  for (let y = 0; y < height; y++) {
    for (let x = 0; x < width; x++) {
      if (!mask[y * width + x]) continue;
      count++;
      if (x < minX) minX = x;
      if (x > maxX) maxX = x;
      if (y < minY) minY = y;
      if (y > maxY) maxY = y;
    }
  }
  if (maxX < 0) {
    return {
      width, height, mask, background: bg, coverage: 0, empty: true,
      bounds: null,
    };
  }
  return {
    width, height, mask, background: bg, empty: false,
    coverage: count / (width * height),
    // Габариты в долях: по ним ракурс растягивается на весь объём, иначе
    // объект, снятый с полями, выходил бы сплющенным.
    bounds: {
      u0: minX / width, u1: (maxX + 1) / width,
      v0: minY / height, v1: (maxY + 1) / height,
    },
    pixelBounds: { minX, minY, maxX, maxY },
  };
}

/** Есть ли объект в точке (u,v) силуэта; билинейно, чтобы край был плавным. */
function sampleMask(sil, u, v) {
  if (u < 0 || u > 1 || v < 0 || v > 1) return 0;
  const { width, height, mask } = sil;
  const x = u * (width - 1);
  const y = v * (height - 1);
  const x0 = Math.floor(x), y0 = Math.floor(y);
  const x1 = Math.min(width - 1, x0 + 1), y1 = Math.min(height - 1, y0 + 1);
  const fx = x - x0, fy = y - y0;
  const a = mask[y0 * width + x0];
  const b = mask[y0 * width + x1];
  const c = mask[y1 * width + x0];
  const d = mask[y1 * width + x1];
  return (a * (1 - fx) + b * fx) * (1 - fy) + (c * (1 - fx) + d * fx) * fy;
}

const VIEW_NAMES = ['front', 'back', 'left', 'right', 'side', 'top', 'bottom'];

/**
 * Поле 1 (внутри объекта) / 0 (снаружи) по набору ракурсов.
 * Каждый ракурс: { image, view, threshold, flipU, flipV, invert }.
 */
export function visualHullField(views, { resolution = 32, bounds = null, threshold = 32, strictViews = false } = {}) {
  if (!Array.isArray(views) || !views.length) {
    throw new RatCoreError('RC-309', 'build.photo: нужен хотя бы один ракурс',
      'Передай images: [{ image: <base64>, view: "front" }] — front, side, top.');
  }
  const res = Math.max(8, Math.min(128, Math.round(resolution)));
  const prepared = views.map((v, i) => {
    const view = String(v.view || (i === 0 ? 'front' : i === 1 ? 'side' : 'top'));
    if (!VIEW_NAMES.includes(view)) {
      throw new RatCoreError('RC-309', `build.photo: неизвестный ракурс «${view}»`,
        `Ракурсы: ${VIEW_NAMES.join(', ')}.`);
    }
    const sil = silhouetteOf(v.image, {
      threshold: v.threshold ?? threshold,
      background: v.background ?? null,
      invert: Boolean(v.invert),
    });
    if (sil.empty) {
      throw new RatCoreError('RC-103', `build.photo: на ракурсе «${view}» нет объекта`,
        'Вся картинка оказалась фоном. Укажи background: 0xRRGGBB иначе или подними threshold (сейчас ' + (v.threshold ?? threshold) + ').');
    }
    return { view, sil, flipU: Boolean(v.flipU), flipV: Boolean(v.flipV) };
  });
  const box = bounds || { x: [-0.5, 0.5], y: [0, 1], z: [-0.5, 0.5] };
  const nx = res, ny = res, nz = res;
  const field = new Float32Array(nx * ny * nz);
  // Мягкий край: без него поверхность выходит лестницей из кубиков.
  const soft = Math.max(1.5 / res, 1e-3);

  for (let k = 0; k < nz; k++) {
    // Координаты узла, а не центра ячейки: `i / (nx - 1)`. Раньше здесь было
    // `(i + 0.5) / n`, и поле уезжало на полшага относительно марширующих
    // кубов (они берут узлы). Из-за сдвига нижний слой сетки целиком попадал
    // «за край» силуэта, и в готовой модели оставались 40 открытых рёбер
    // ровно по плоскости y=0 — дно было распахнуто.
    const z01 = k / (nz - 1);
    for (let j = 0; j < ny; j++) {
      const y01 = j / (ny - 1);
      for (let i = 0; i < nx; i++) {
        const x01 = i / (nx - 1);
        let value = 1;
        // «Мягкий» набор: если есть вид сверху, он почти не несёт толщины
        // (в снимке сверху объект сплющен до полоски), и строгое пересечение
        // с ним режет модель в блин. Поэтому сверху ограничивает только
        // при 1–2 ракурсах; при трёх и больше толщину задаёт вид сбоку.
        // Это не подгонка: так и задумано — каждый ракурс отвечает за свою
        // пару осей, а не за все сразу.
        const ownsDepth = prepared.some((p) => p.view === 'top' || p.view === 'bottom');
        const contributors = !strictViews && ownsDepth && prepared.length >= 3
          ? prepared.filter((p) => p.view !== 'top' && p.view !== 'bottom')
          : prepared;
        for (const { view, sil, flipU, flipV } of contributors) {
          // Что видит ракурс: две координаты мира → две координаты картинки.
          let u, v;
          if (view === 'front') { u = x01; v = 1 - y01; }
          else if (view === 'back') { u = 1 - x01; v = 1 - y01; }
          else if (view === 'right' || view === 'side') { u = z01; v = 1 - y01; }
          else if (view === 'left') { u = 1 - z01; v = 1 - y01; }
          else if (view === 'top') { u = x01; v = z01; }
          else { u = x01; v = 1 - z01; } // bottom
          // Растягиваем габарит силуэта на весь объём.
          const bu = sil.bounds;
          u = (u - bu.u0) / Math.max(EPS, bu.u1 - bu.u0);
          v = (v - bu.v0) / Math.max(EPS, bu.v1 - bu.v0);
          if (flipU) u = 1 - u;
          if (flipV) v = 1 - v;
          const inside = sampleMask(sil, u, v);
          const signed = (inside - 0.5) / soft;
          const clamped = signed > 1 ? 1 : signed < -1 ? -1 : signed;
          const contribution = 0.5 + clamped * 0.5;
          if (contribution < value) value = contribution;
          if (value <= 0) break;
        }
        // Внешний слой сетки всегда «снаружи». Иначе объект, дотянувшийся до
        // края, разрезается границей области и марширующие кубы не могут
        // закрыть поверхность: оставались 40 открытых рёбер ровно по дну.
        if (i === 0 || j === 0 || k === 0 || i === nx - 1 || j === ny - 1 || k === nz - 1) value = 0;
        field[k * ny * nx + j * nx + i] = value;
      }
    }
  }
  return {
    field, dims: [nx, ny, nz], bounds: box, resolution: res,
    views: prepared.map((p) => ({
      view: p.view,
      coverage: p.sil.coverage,
      bounds: p.sil.bounds,
    })),
  };
}

// ─────────────────── Марширующие кубы ───────────────────
//
// Поверхность собирается локально, без глобальных таблиц на 256 строк:
// 1) находим рёбра куба, пересечённые изоповерхностью;
// 2) на каждой грани куба соединяем пары таких рёбер (при четырёх —
//    решаем по значению в центре грани, как в классическом решателе);
// 3) обходим полученный граф — он распадается на замкнутые контуры;
// 4) контур разбиваем веером на треугольники;
// 5) каждый треугольник разворачиваем по градиенту поля: нормаль должна
//    смотреть туда, где поле убывает, то есть наружу.

const CUBE_CORNERS = [
  [0, 0, 0], [1, 0, 0], [0, 1, 0], [1, 1, 0],
  [0, 0, 1], [1, 0, 1], [0, 1, 1], [1, 1, 1],
];
const CUBE_EDGES = [
  [0, 1], [2, 3], [4, 5], [6, 7],
  [0, 2], [1, 3], [4, 6], [5, 7],
  [0, 4], [1, 5], [2, 6], [3, 7],
];
const EDGE_OF = new Map();
CUBE_EDGES.forEach(([a, b], i) => {
  EDGE_OF.set(`${a}-${b}`, i);
  EDGE_OF.set(`${b}-${a}`, i);
});
const CUBE_FACES = [
  [0, 1, 3, 2], [4, 5, 7, 6],
  [0, 1, 5, 4], [2, 3, 7, 6],
  [0, 2, 6, 4], [1, 3, 7, 5],
];

/**
 * Снимает изоповерхность с поля. Возвращает вершины и треугольники в
 * мировых координатах, плюс счётчики для отчёта.
 */
export function marchingCubes(field, dims, bounds, iso = 0.5) {
  const [nx, ny, nz] = dims;
  const stress = { cases: 0, ambiguous: 0, loops: 0, empty: 0 };
  const at = (i, j, k) => field[k * ny * nx + j * nx + i];
  const positions = [];
  const indices = [];
  const vertexCache = new Map();
  const sx = (bounds.x[1] - bounds.x[0]) / (nx - 1);
  const sy = (bounds.y[1] - bounds.y[0]) / (ny - 1);
  const sz = (bounds.z[1] - bounds.z[0]) / (nz - 1);

  const vertexOn = (a, b) => {
    const key = a[0] < b[0] ? `${a}|${b}` : `${b}|${a}`;
    const cached = vertexCache.get(key);
    if (cached !== undefined) return cached;
    const va = at(a[0], a[1], a[2]);
    const vb = at(b[0], b[1], b[2]);
    const denom = vb - va;
    const t = Math.abs(denom) < EPS ? 0.5 : (iso - va) / denom;
    const x = bounds.x[0] + (a[0] + (b[0] - a[0]) * t) * sx;
    const y = bounds.y[0] + (a[1] + (b[1] - a[1]) * t) * sy;
    const z = bounds.z[0] + (a[2] + (b[2] - a[2]) * t) * sz;
    const id = positions.length / 3;
    positions.push(x, y, z);
    vertexCache.set(key, id);
    return id;
  };

  for (let k = 0; k < nz - 1; k++) {
    for (let j = 0; j < ny - 1; j++) {
      for (let i = 0; i < nx - 1; i++) {
        const vox = new Array(8);
        let mask = 0;
        for (let c = 0; c < 8; c++) {
          const [dx, dy, dz] = CUBE_CORNERS[c];
          const val = at(i + dx, j + dy, k + dz);
          vox[c] = val;
          if (val >= iso) mask |= 1 << c;
        }
        if (mask === 0 || mask === 255) continue;
        stress.cases++;
        const cornerAt = (c) => [i + CUBE_CORNERS[c][0], j + CUBE_CORNERS[c][1], k + CUBE_CORNERS[c][2]];

        // Пересечённые рёбра куба.
        const crossed = [];
        for (let e = 0; e < 12; e++) {
          const [a, b] = CUBE_EDGES[e];
          const ain = Boolean(mask & (1 << a));
          const bin = Boolean(mask & (1 << b));
          if (ain !== bin) crossed.push(e);
        }
        if (crossed.length < 3) continue;

        // Ссылки «ребро ↔ ребро» по граням.
        const links = new Map(crossed.map((e) => [e, []]));
        for (const face of CUBE_FACES) {
          const onFace = [];
          for (let s = 0; s < 4; s++) {
            const a = face[s], b = face[(s + 1) % 4];
            const e = EDGE_OF.get(`${a}-${b}`);
            if (crossed.includes(e)) onFace.push(e);
          }
          if (onFace.length === 2) {
            links.get(onFace[0]).push(onFace[1]);
            links.get(onFace[1]).push(onFace[0]);
          } else if (onFace.length === 4) {
            // Седловая грань: соединяем так, чтобы «внутренние» углы
            // оказались по одну сторону. Решает значение в центре грани.
            stress.ambiguous++;
            const centre = (vox[face[0]] + vox[face[1]] + vox[face[2]] + vox[face[3]]) / 4;
            const insideCornerIsLow = centre < iso;
            // onFace идёт по кругу: 0-1, 1-2, 2-3, 3-0. Пары (0,1) и (2,3)
            // соединяем, если центр внутри — иначе (1,2) и (3,0).
            const pairs = insideCornerIsLow ? [[0, 2], [1, 3]] : [[0, 1], [2, 3]];
            for (const [p, q] of pairs) {
              links.get(onFace[p]).push(onFace[q]);
              links.get(onFace[q]).push(onFace[p]);
            }
          }
        }

        // Обход контуров.
        const visited = new Set();
        for (const start of crossed) {
          if (visited.has(start)) continue;
          const loop = [];
          let current = start;
          let guard = 0;
          while (current !== undefined && !visited.has(current) && guard++ < 16) {
            visited.add(current);
            loop.push(current);
            const nexts = links.get(current) || [];
            current = nexts.find((n) => !visited.has(n));
          }
          if (loop.length < 3) { stress.empty++; continue; }
          stress.loops++;
          const ids = loop.map((e) => {
            const [a, b] = CUBE_EDGES[e];
            return vertexOn(cornerAt(a), cornerAt(b));
          });
          // Треугольники веером.
          for (let t = 1; t + 1 < ids.length; t++) {
            const tri = [ids[0], ids[t], ids[t + 1]];
            if (tri[0] === tri[1] || tri[1] === tri[2] || tri[0] === tri[2]) continue;
            // Ориентация: нормаль должна смотреть против градиента поля.
            const [p0, p1, p2] = tri.map((id) => [positions[id * 3], positions[id * 3 + 1], positions[id * 3 + 2]]);
            const ux = p1[0] - p0[0], uy = p1[1] - p0[1], uz = p1[2] - p0[2];
            const vx = p2[0] - p0[0], vy = p2[1] - p0[1], vz = p2[2] - p0[2];
            const nxv = uy * vz - uz * vy;
            const nyv = uz * vx - ux * vz;
            const nzv = ux * vy - uy * vx;
            // Градиент по 8 значениям куба (центральная разность).
            const gx = (vox[1] + vox[3] + vox[5] + vox[7]) - (vox[0] + vox[2] + vox[4] + vox[6]);
            const gy = (vox[2] + vox[3] + vox[6] + vox[7]) - (vox[0] + vox[1] + vox[4] + vox[5]);
            const gz = (vox[4] + vox[5] + vox[6] + vox[7]) - (vox[0] + vox[1] + vox[2] + vox[3]);
            const dot = nxv * gx + nyv * gy + nzv * gz;
            if (dot > 0) indices.push(tri[0], tri[2], tri[1]);
            else indices.push(tri[0], tri[1], tri[2]);
          }
        }
      }
    }
  }
  return { positions, indices, stress };
}

/**
 * Лечение результата оболочки: убираем островки-пылинки, сливаем соседние
 * точки и закрываем мелкие дыры, оставшиеся от марширующих кубов.
 *
 * Почему это нужно отдельным шагом: марширующие кубы дают замкнутую
 * поверхность только когда поле непрерывно меняет знак. У оболочки по
 * силуэтам край поля ступенчатый (маска), и на стыке двух ракурсов остаются
 * щели в одну ячейку. Вместо того чтобы прятать их усреднением, сначала
 * свариваем совпадающие точки, затем заливаем дыры-треугольники и «швы»
 * из двух рёбер — это дёшево и не портит форму.
 */
export function cleanHull(positions, indices, { weldEps = 1e-5, minIslandTris = 8, fillHoles = true } = {}) {
  // 1) Сварка по координатам.
  const keyOf = (i) => {
    const q = 1 / weldEps;
    return `${Math.round(positions[i * 3] * q)}|${Math.round(positions[i * 3 + 1] * q)}|${Math.round(positions[i * 3 + 2] * q)}`;
  };
  const remap = new Int32Array(positions.length / 3);
  const seen = new Map();
  const outPos = [];
  for (let v = 0; v < positions.length / 3; v++) {
    const key = keyOf(v);
    if (seen.has(key)) { remap[v] = seen.get(key); continue; }
    const id = outPos.length / 3;
    seen.set(key, id);
    remap[v] = id;
    outPos.push(positions[v * 3], positions[v * 3 + 1], positions[v * 3 + 2]);
  }
  let tris = [];
  for (let t = 0; t + 2 < indices.length; t += 3) {
    const a = remap[indices[t]], b = remap[indices[t + 1]], c = remap[indices[t + 2]];
    if (a === b || b === c || a === c) continue;
    tris.push([a, b, c]);
  }

  // 2) Островки: мелкие — мусор.
  const neighbours = new Map();
  const link = (a, b) => {
    if (!neighbours.has(a)) neighbours.set(a, new Set());
    if (!neighbours.has(b)) neighbours.set(b, new Set());
    neighbours.get(a).add(b);
    neighbours.get(b).add(a);
  };
  for (const [a, b, c] of tris) { link(a, b); link(b, c); link(c, a); }
  const parent = new Map();
  const find = (x) => {
    let r = x;
    while (parent.get(r) !== r) r = parent.get(r);
    while (parent.get(x) !== r) { const n = parent.get(x); parent.set(x, r); x = n; }
    return r;
  };
  for (const v of neighbours.keys()) parent.set(v, v);
  for (const [a, b] of neighbours) for (const c of b) {
    const ra = find(a), rb = find(c);
    if (ra !== rb) parent.set(ra, rb);
  }
  const component = new Map();
  for (const [a, b, c] of tris) {
    const root = find(a);
    if (!component.has(root)) component.set(root, 0);
    component.set(root, component.get(root) + 1);
    void b; void c;
  }
  const keepRoots = new Set();
  for (const [root, count] of component) if (count >= minIslandTris) keepRoots.add(root);
  const beforeTris = tris.length;
  tris = tris.filter(([a]) => keepRoots.has(find(a)));

  // 3) Сваренные вершины перенумеровываем компактно, иначе в буфере остаётся
  //    мусор и детектор дефектов спотыкается о вершины без граней.
  const used = new Uint8Array(outPos.length / 3);
  for (const [a, b, c] of tris) { used[a] = 1; used[b] = 1; used[c] = 1; }
  const compact = new Int32Array(outPos.length / 3).fill(-1);
  const positionsOut = [];
  for (let v = 0; v < used.length; v++) {
    if (!used[v]) continue;
    compact[v] = positionsOut.length / 3;
    positionsOut.push(outPos[v * 3], outPos[v * 3 + 1], outPos[v * 3 + 2]);
  }
  let outIndices = tris.flatMap(([a, b, c]) => [compact[a], compact[b], compact[c]]);

  let filled = 0;
  if (fillHoles) {
    // 4) Дыры. Ребро с одной гранью — край дыры. Собираем контуры краёв и
    //    закрываем те, что короткие (до 12 рёбер): это щели оболочки, а не
    //    осознанно открытая поверхность.
    for (let round = 0; round < 4; round++) {
      const edgeCount = new Map();
      const edgeTri = new Map();
      for (let t = 0; t < outIndices.length; t += 3) {
        const a = outIndices[t], b = outIndices[t + 1], c = outIndices[t + 2];
        for (const [p, q] of [[a, b], [b, c], [c, a]]) {
          const key = p < q ? `${p}~${q}` : `${q}~${p}`;
          edgeCount.set(key, (edgeCount.get(key) || 0) + 1);
          if (!edgeTri.has(key)) edgeTri.set(key, []);
          edgeTri.get(key).push([p, q]);
        }
      }
      const open = [];
      for (const [key, n] of edgeCount) if (n === 1) open.push(edgeTri.get(key)[0]);
      if (!open.length) break;
      // Направленный граф краёв: у каждого конца ищем продолжение.
      const next = new Map();
      for (const [p, q] of open) {
        if (!next.has(p)) next.set(p, []);
        next.get(p).push(q);
      }
      const visited = new Set();
      let closedThisRound = 0;
      for (const [p] of open) {
        if (visited.has(p)) continue;
        const loop = [p];
        let current = p;
        let guard = 0;
        visited.add(current);
        for (;;) {
          const options = next.get(current) || [];
          const step = options.find((n) => !visited.has(n));
          if (step === undefined) break;
          visited.add(step);
          loop.push(step);
          current = step;
          if (step === p) break;
          if (guard++ > 64) break;
        }
        if (loop.length < 3 || loop.length > 13) continue;
        // Веер по контуру. Ориентацию задаёт уже существующая грань рядом.
        for (let i = 1; i + 1 < loop.length; i++) {
          outIndices.push(loop[0], loop[i + 1], loop[i]);
          filled++;
        }
        closedThisRound++;
      }
      if (!closedThisRound) break;
    }
  }

  return {
    positions: positionsOut,
    indices: outIndices,
    report: {
      welded: positions.length / 3 - positionsOut.length / 3,
      droppedTriangles: beforeTris - tris.length,
      filledTriangles: filled,
    },
  };
}


// Bake orthographic color into the sealed mesh, not onto a second surface.
export function projectPhotoColors(buffers, views, bounds) {
  const {positions,normals,colors}=buffers;
  // When a rear view is supplied, do not project the face onto the back.
  // Legacy three-view assets retain their previous double-sided projection.
  const hasBack=views.some(v=>v.view==='back');
  const sources=['front','back','side','top'].map(view=>views.find(v=>v.view===view));
  const masks=sources.map(v=>v?silhouetteOf(v.image,{threshold:v.threshold,invert:Boolean(v.invert)}):null);
  for(let i=0;i<colors.length;i++){
    const j=i*3;
    const [x,y,z]=['x','y','z'].map((axis,k)=>(positions[j+k]-bounds[axis][0])/(bounds[axis][1]-bounds[axis][0]));
    const nz=normals[j+2];
    const weights=[hasBack?Math.max(0,-nz):Math.abs(nz),hasBack?Math.max(0,nz):0,Math.abs(normals[j]),Math.abs(normals[j+1])];
    const uv=[[x,1-y],[1-x,1-y],[z,1-y],[x,z]];
    for(const k of [0,1,2,3].sort((a,b)=>weights[b]-weights[a])) {
      const source=sources[k]; if(!source || (hasBack && weights[k]<1e-6)) continue;
      const im=source.image, sil=masks[k]; if(sil.empty) continue;
      let [u,v]=uv[k];
      u=(u-sil.bounds.u0)/Math.max(EPS,sil.bounds.u1-sil.bounds.u0);
      v=(v-sil.bounds.v0)/Math.max(EPS,sil.bounds.v1-sil.bounds.v0);
      if(source.flipU) u=1-u;
      if(source.flipV) v=1-v;
      const px=Math.max(0,Math.min(im.width-1,Math.round(u*(im.width-1)))), py=Math.max(0,Math.min(im.height-1,Math.round(v*(im.height-1))));
      const at=py*im.width+px;
      if(masks[k].mask[at]) {colors[i]=im.pixels[at];break;}
    }
  }
}
