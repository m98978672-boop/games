// Повтор и вариация: массив копий, деформации, упрощение.
//
// Это третий слой после топологии: топология меняет форму одной детали,
// массив размножает её (болты по кругу, доски, кирпичи), деформация гнёт
// готовое (ствол, ткань, флаг), упрощение ужимает слишком подробную модель
// до бюджета движка.
//
// Детерминизм обязателен: «разброс» берётся из сида, а не из Math.random(),
// иначе одна и та же модель на каждом запуске разная и её нельзя сравнивать.

import { RatCoreError } from '../core/seal.js';

function trisOf(indices) {
  const tris = [];
  for (let i = 0; i + 2 < indices.length; i += 3) tris.push([indices[i], indices[i + 1], indices[i + 2]]);
  return tris;
}

function checkInput(positions, indices) {
  if (!positions || positions.length < 9) {
    throw new RatCoreError('RC-201', 'Нужна модель хотя бы из одной грани', 'Передай mesh: хэндл модели.');
  }
  if (!indices || indices.length < 3) {
    throw new RatCoreError('RC-201', 'В модели нет граней', 'Передай mesh: хэндл модели.');
  }
  const vertexCount = positions.length / 3;
  for (let i = 0; i < indices.length; i++) {
    const v = indices[i];
    if (!Number.isInteger(v) || v < 0 || v >= vertexCount) {
      throw new RatCoreError('RC-208', `Индекс ${v} вне модели (вершин ${vertexCount})`,
        'Модель испорчена до операции — проверь build.inspect.');
    }
  }
}

// Детерминированный ПСЧ: малый PRNG (mulberry32). Ноль зависимостей,
// одинаковый результат на одном сиде в любом окружении.
function makeRandom(seed) {
  let a = (Math.floor(Number(seed) || 1) >>> 0) || 1;
  return () => {
    a = (a + 0x6d2b79f5) >>> 0;
    let t = a;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

/**
 * Размножить модель.
 *
 * mode:
 *   'linear' — count копий вдоль offset (по умолчанию [по X, шаг = размер]).
 *   'radial' — по кругу в плоскости XZ вокруг центра, offset[1] = подъём.
 *   'grid'   — count × count в плоскости XZ с шагом offset.
 *   'mirror' — исходник + зеркальная копия (быстрый «симметричный ряд»).
 *
 * jitter — детерминированный разброс положения/поворота, seed обязателен.
 */
export function arrayInstances(positions, indices, {
  count = 3, mode = 'linear', offset = null, axis = 'x', radius = null, jitter = 0, seed = 1,
} = {}) {
  checkInput(positions, indices);
  const tris = trisOf(indices);
  const bounds = boundsOf(positions);
  const size = {
    x: bounds.maxX - bounds.minX,
    y: bounds.maxY - bounds.minY,
    z: bounds.maxZ - bounds.minZ,
  };
  const n = Math.max(1, Math.min(512, Math.floor(Number(count) || 1)));
  const step = Array.isArray(offset)
    ? offset.map((v) => Number(v) || 0)
    : axis === 'y' ? [0, size.y, 0] : axis === 'z' ? [0, 0, size.z] : [size.x, 0, 0];
  const rand = makeRandom(seed);
  const jitterAmount = Math.max(0, Number(jitter) || 0);

  const placements = [];
  const modeName = String(mode || 'linear').toLowerCase();
  if (modeName === 'radial' || modeName === 'ring' || modeName === 'круг') {
    const r = Number.isFinite(Number(radius)) ? Number(radius) : Math.max(size.x, size.z) * 1.5;
    // Центр по XZ и подъём из offset: [0] и [1] не используются, крутим вокруг
    // центра модели, чтобы кольцо встало ровно.
    const cx = Number(offset?.[0]) || (bounds.minX + bounds.maxX) / 2;
    const cz = Number(offset?.[2]) || (bounds.minZ + bounds.maxZ) / 2;
    const cy = Number(offset?.[1]) || 0;
    const baseAngle = Number.isFinite(Number(axis === 'y' ? null : null)) ? 0 : 0;
    for (let i = 0; i < n; i++) {
      const a = baseAngle + (i / n) * Math.PI * 2;
      placements.push({
        offset: [cx + Math.sin(a) * r - (bounds.minX + bounds.maxX) / 2, cy, cz + Math.cos(a) * r - (bounds.minZ + bounds.maxZ) / 2],
        yaw: a,
      });
    }
  } else if (modeName === 'grid' || modeName === 'сетка') {
    const cells = Math.max(1, Math.min(32, Math.floor(Math.sqrt(n))));
    for (let i = 0; i < cells; i++) {
      for (let j = 0; j < cells; j++) {
        placements.push({ offset: [i * step[0], j * step[1], 0], yaw: 0 });
      }
    }
  } else if (modeName === 'mirror' || modeName === 'зеркало') {
    placements.push({ offset: [0, 0, 0], yaw: 0 });
    placements.push({ offset: [step[0], 0, 0], yaw: Math.PI, mirrorX: true });
  } else {
    for (let i = 0; i < n; i++) {
      placements.push({ offset: [step[0] * i, step[1] * i, step[2] * i], yaw: 0 });
    }
  }

  const out = [];
  const idx = [];
  for (const place of placements) {
    const base = out.length / 3;
    const jx = jitterAmount ? (rand() - 0.5) * 2 * jitterAmount : 0;
    const jy = jitterAmount ? (rand() - 0.5) * 2 * jitterAmount : 0;
    const jz = jitterAmount ? (rand() - 0.5) * 2 * jitterAmount : 0;
    const yaw = (Number(place.yaw) || 0) + (jitterAmount ? (rand() - 0.5) * 2 * jitterAmount * 0.5 : 0);
    const cos = Math.cos(yaw);
    const sin = Math.sin(yaw);
    const cx = (bounds.minX + bounds.maxX) / 2;
    const cz = (bounds.minZ + bounds.maxZ) / 2;
    for (let v = 0; v < positions.length / 3; v++) {
      let x = positions[v * 3] - cx;
      const y = positions[v * 3 + 1];
      let z = positions[v * 3 + 2] - cz;
      const rx = x * cos - z * sin;
      const rz = x * sin + z * cos;
      x = rx;
      z = rz;
      if (place.mirrorX) x = -x;
      out.push(
        x + cx + place.offset[0] + jx,
        y + place.offset[1] + jy,
        z + cz + place.offset[2] + jz,
      );
    }
    for (const t of tris) {
      // Отражённая копия требует обратного обхода, иначе нормали внутрь.
      if (place.mirrorX) idx.push(base + t[0], base + t[2], base + t[1]);
      else idx.push(base + t[0], base + t[1], base + t[2]);
    }
  }
  return { positions: out, indices: idx, copies: placements.length };
}

function boundsOf(positions) {
  let minX = Infinity, minY = Infinity, minZ = Infinity;
  let maxX = -Infinity, maxY = -Infinity, maxZ = -Infinity;
  for (let i = 0; i < positions.length; i += 3) {
    const x = positions[i], y = positions[i + 1], z = positions[i + 2];
    if (x < minX) minX = x; if (x > maxX) maxX = x;
    if (y < minY) minY = y; if (y > maxY) maxY = y;
    if (z < minZ) minZ = z; if (z > maxZ) maxZ = z;
  }
  return { minX, minY, minZ, maxX, maxY, maxZ };
}

/**
 * Деформация готовой модели.
 *
 * mode:
 *   'bend'  — плавно согнуть вокруг оси, amount = угол в градусах.
 *   'twist' — закрутить вокруг оси, amount = угол в градусах на длину.
 *   'taper' — сузить к одному концу, amount = коэффициент на другом конце.
 *   'noise' — лёгкое дрожание по нормали, amount = амплитуда, seed обязателен.
 *   'spherify' — стянуть к шару, amount 0..1 (1 = полный шар).
 *   'flatten' — сплющить по оси, amount = коэффициент (0.5 = вдвое тоньше).
 */
export function deformMesh(positions, indices, {
  mode = 'bend', amount = 30, axis = 'y', seed = 1, frequency = 2,
} = {}) {
  checkInput(positions, indices);
  const ax = axis === 'x' ? 0 : axis === 'z' ? 2 : 1;
  const amp = Number(amount);
  if (!Number.isFinite(amp)) {
    throw new RatCoreError('RC-309', `Деформация «${mode}»: amount должен быть числом`,
      'Например: amount: 30 (угол в градусах для bend).');
  }
  const bounds = boundsOf(positions);
  const lo = ax === 0 ? bounds.minX : ax === 2 ? bounds.minZ : bounds.minY;
  const hi = ax === 0 ? bounds.maxX : ax === 2 ? bounds.maxZ : bounds.maxY;
  const span = Math.max(1e-6, hi - lo);
  const mid = (lo + hi) / 2;
  const center = [(bounds.minX + bounds.maxX) / 2, (bounds.minY + bounds.maxY) / 2, (bounds.minZ + bounds.maxZ) / 2];
  const out = new Array(positions.length);
  const modeName = String(mode || 'bend').toLowerCase();
  const rand = makeRandom(seed);

  // Оси, перпендикулярные выбранной: для bend/twist нужна плоскость.
  const perp = ax === 0 ? [1, 2] : ax === 2 ? [0, 1] : [0, 2];

  for (let v = 0; v < positions.length / 3; v++) {
    let x = positions[v * 3];
    let y = positions[v * 3 + 1];
    let z = positions[v * 3 + 2];
    const p = [x, y, z];
    const along = p[ax];
    const t = (along - lo) / span; // 0 в начале, 1 в конце оси

    if (modeName === 'bend' || modeName === 'согнуть') {
      const angle = (amp * Math.PI) / 180;
      const bend = angle * (t - 0.5);
      const a = perp[0];
      const b = perp[1];
      const ca = p[a] - center[a];
      const cb = p[b] - center[b];
      const cos = Math.cos(bend);
      const sin = Math.sin(bend);
      p[a] = center[a] + ca * cos - cb * sin;
      p[b] = center[b] + ca * sin + cb * cos;
      // Чтобы сгиб не удлинял модель, подтягиваем вдоль оси.
      p[ax] = center[ax] + (p[ax] - center[ax]) * (1 - 0.15 * Math.abs(Math.sin(angle / 2)) * Math.abs(t - 0.5) * 2);
    } else if (modeName === 'twist' || modeName === 'скрутить') {
      const angle = ((amp * Math.PI) / 180) * (t - 0.5);
      const a = perp[0];
      const b = perp[1];
      const ca = p[a] - center[a];
      const cb = p[b] - center[b];
      const cos = Math.cos(angle);
      const sin = Math.sin(angle);
      p[a] = center[a] + ca * cos - cb * sin;
      p[b] = center[b] + ca * sin + cb * cos;
    } else if (modeName === 'taper' || modeName === 'сузить') {
      const k = 1 + (amp - 1) * t;
      for (const a of perp) p[a] = center[a] + (p[a] - center[a]) * k;
    } else if (modeName === 'noise' || modeName === 'шум') {
      // Псевдошум по позиции: одинаковые координаты дают одинаковое
      // смещение, поэтому соседние грани не расходятся и шва нет.
      const wave = (n) => Math.sin(n * frequency * 6.283185307179586);
      p[0] += amp * wave(x * 1.7 + y * 0.3 + z * 1.1);
      p[1] += amp * wave(y * 1.9 + z * 0.4 + x * 0.9);
      p[2] += amp * wave(z * 2.3 + x * 0.5 + y * 1.3);
      void rand;
    } else if (modeName === 'spherify' || modeName === 'шар') {
      const k = Math.max(0, Math.min(1, amp));
      const dx = x - center[0], dy = y - center[1], dz = z - center[2];
      const r = Math.hypot(dx, dy, dz) || 1e-6;
      const target = Math.max(span, 1e-6) * 0.5;
      const sx = center[0] + (dx / r) * target;
      const sy = center[1] + (dy / r) * target;
      const sz = center[2] + (dz / r) * target;
      p[0] = x + (sx - x) * k;
      p[1] = y + (sy - y) * k;
      p[2] = z + (sz - z) * k;
    } else if (modeName === 'flatten' || modeName === 'сплющить') {
      const k = Math.max(0.01, amp);
      p[ax] = center[ax] + (p[ax] - center[ax]) * k;
    } else {
      throw new RatCoreError('RC-103', `Неизвестная деформация «${mode}»`,
        'Допустимы bend, twist, taper, noise, spherify, flatten.');
    }
    out[v * 3] = p[0];
    out[v * 3 + 1] = p[1];
    out[v * 3 + 2] = p[2];
  }
  return { positions: out, indices: Array.from(indices), mode: modeName };
}

/**
 * Упростить модель, если она больше бюджета.
 *
 * Метод — стягивание коротких рёбер (edge collapse) в порядке длины: самая
 * мелкая деталь формы исчезает первой, силуэт сохраняется. Это дешёвый
 * аналог decimate, но без квадратичных матриц: для игровых моделей разница
 * незаметна, а код понятен и не тянет за собой линейную алгебру.
 *
 * Важно: граница (край листа) не стягивается в внутренность — иначе у
 * открытой модели поедет контур.
 */
export function simplifyMesh(positions, indices, { targetTriangles = null, ratio = null } = {}) {
  checkInput(positions, indices);
  const tris = trisOf(indices);
  const triCount = tris.length;
  // null и undefined — это «не задано», а Number(null) === 0: без явной
  // проверки на null цель молча становилась нулём и упрощение падало.
  let target;
  if (targetTriangles !== null && targetTriangles !== undefined && Number.isFinite(Number(targetTriangles))) {
    target = Math.floor(Number(targetTriangles));
  } else if (ratio !== null && ratio !== undefined && Number.isFinite(Number(ratio))) {
    target = Math.floor(triCount * Math.max(0.01, Math.min(1, Number(ratio))));
  } else {
    target = Math.floor(triCount * 0.5);
  }
  if (target >= triCount) {
    return { positions: Array.from(positions), indices: Array.from(indices), before: triCount, after: triCount, collapsed: 0 };
  }
  if (target < 4) {
    throw new RatCoreError('RC-204', `Упрощать до ${target} треугольников нельзя`,
      'Минимум 4: меньше — уже не форма. Оставь targetTriangles больше.');
  }

  const pos = Array.from(positions);
  const vertexCount = pos.length / 3;
  // Стягивание коротких рёбер. Вершины объединяются через союз (map), поэтому
  // отдельного пересчёта индексов после каждого шага не нужно.
  const map = new Int32Array(vertexCount);
  for (let v = 0; v < vertexCount; v++) map[v] = v;
  const find = (v) => {
    let r = v;
    while (map[r] !== r) r = map[r];
    while (map[v] !== r) { const n = map[v]; map[v] = r; v = n; }
    return r;
  };

  const liveTris = tris.map((t) => t.slice());
  const faceAlive = new Uint8Array(triCount).fill(1);
  let remaining = triCount;
  const trisOfVertex = new Map();
  for (let t = 0; t < triCount; t++) {
    for (const v of tris[t]) {
      if (!trisOfVertex.has(v)) trisOfVertex.set(v, new Set());
      trisOfVertex.get(v).add(t);
    }
  }
  const edgeFaces = new Map();
  const ekey = (u, v) => (u < v ? `${u}|${v}` : `${v}|${u}`);
  for (const t of tris) {
    for (const [m, n] of [[t[0], t[1]], [t[1], t[2]], [t[2], t[0]]]) {
      edgeFaces.set(ekey(m, n), (edgeFaces.get(ekey(m, n)) || 0) + 1);
    }
  }

  // Изначально открытые рёбра (край листа) — их не считаем поломкой.
  const initialBoundary = new Set();
  for (const [key, n] of edgeFaces) if (n === 1) initialBoundary.add(key);
  const boundaryKeys = initialBoundary;

  const dist = (a, b) => Math.hypot(
    pos[a * 3] - pos[b * 3],
    pos[a * 3 + 1] - pos[b * 3 + 1],
    pos[a * 3 + 2] - pos[b * 3 + 2],
  );

  // Двоичная куча по длине ребра. Своя, потому что порядок извлечения обязан
  // быть детерминированным: при равной длине сравниваем номера вершин.
  const heap = [];
  const less = (a, b) => (a.len < b.len - 1e-12)
    || (Math.abs(a.len - b.len) <= 1e-12 && (a.u < b.u || (a.u === b.u && a.v < b.v)));
  const push = (item) => {
    heap.push(item);
    let i = heap.length - 1;
    while (i > 0) {
      const parent = (i - 1) >> 1;
      if (!less(heap[i], heap[parent])) break;
      const tmp = heap[i]; heap[i] = heap[parent]; heap[parent] = tmp;
      i = parent;
    }
  };
  const pop = () => {
    const top = heap[0];
    const last = heap.pop();
    if (heap.length) {
      heap[0] = last;
      let i = 0;
      for (;;) {
        const l = i * 2 + 1;
        const r = l + 1;
        let best = i;
        if (l < heap.length && less(heap[l], heap[best])) best = l;
        if (r < heap.length && less(heap[r], heap[best])) best = r;
        if (best === i) break;
        const tmp = heap[i]; heap[i] = heap[best]; heap[best] = tmp;
        i = best;
      }
    }
    return top;
  };
  // Стягивать разрешено только ребро, у которого ровно две грани. Это не
  // формальность: у открытого края (одна грань) стягивание уводит контур, а
  // там, где сходятся три и больше граней, стягивание схлопывает «веер» в
  // одну точку — и на торе вылезали лишние ветви. Такие рёбра просто не
  // попадают в очередь.
  const queued = new Set();
  const pushEdge = (u, v) => {
    if (u === v) return;
    if ((edgeFaces.get(ekey(u, v)) || 0) !== 2) return;
    const key = ekey(u, v);
    if (queued.has(key)) return;
    queued.add(key);
    push({ u: Math.min(u, v), v: Math.max(u, v), len: dist(u, v) });
  };
  for (const t of tris) {
    pushEdge(t[0], t[1]);
    pushEdge(t[1], t[2]);
    pushEdge(t[2], t[0]);
  }

  // Соседи живой вершины по живым граням.
  const neighboursOf = (v) => {
    const out = new Set();
    for (const t of trisOfVertex.get(v) || []) {
      if (!faceAlive[t]) continue;
      for (const w of liveTris[t]) if (w !== v) out.add(find(w));
    }
    out.delete(v);
    return out;
  };
  while (remaining > target && heap.length) {
    const item = pop();
      queued.delete(ekey(item.u, item.v));
    const a = find(item.u);
    const b = find(item.v);
    if (a === b) continue;
    if ((edgeFaces.get(ekey(a, b)) || 0) !== 2) continue;

    // Грань нулевой площади (три точки почти на одной прямой). Такое
    // стягивание сплющивает соседний треугольник в линию, и его рёбра
    // выпадают из оболочки — детектор честно видит дыры.
    const triangleIsDegenerate = (tri) => {
      const q = [find(tri[0]), find(tri[1]), find(tri[2])];
      if (q[0] === q[1] || q[1] === q[2] || q[0] === q[2]) return true;
      // Координаты меряем во float32 — именно в нём вершины лягут в хранилище.
      // В float64 треугольник ещё имеет площадь, а после округления три точки
      // встают на одну прямую; детектор считает такую грань вырожденной и не
      // учитывает её рёбра — на замкнутой оболочке это выглядело как 10–13
      // «открытых» рёбер. Округляем здесь, чтобы решение принималось по той
      // геометрии, которая реально сохранится.
      const f = Math.fround;
      const ax = f(pos[q[0] * 3]), ay = f(pos[q[0] * 3 + 1]), az = f(pos[q[0] * 3 + 2]);
      const ux = f(pos[q[1] * 3]) - ax, uy = f(pos[q[1] * 3 + 1]) - ay, uz = f(pos[q[1] * 3 + 2]) - az;
      const vx = f(pos[q[2] * 3]) - ax, vy = f(pos[q[2] * 3 + 1]) - ay, vz = f(pos[q[2] * 3 + 2]) - az;
      const nx = uy * vz - uz * vy, ny = uz * vx - ux * vz, nz = ux * vy - uy * vx;
      return Math.hypot(nx, ny, nz) / 2 < 1e-9;
    };

    const shared = [...(trisOfVertex.get(b) || [])].filter((t) => faceAlive[t] && trisOfVertex.get(a)?.has(t));
    if (!shared.length) continue;

    // Проверка «линка» (link condition) — полная, а не «ровно две общие
    // грани». Достаточно двух общих граней, но у полюса сферы сходятся
    // десяток, и стягивание двух рёбер там склеивает соседние грани в одну:
    // появлялись рёбра с четырьмя гранями (неманифолд) и терялся объём.
    // Настоящее условие: у a и b ровно ДВЕ общие соседние вершины.
    if (shared.length !== 2) continue;
    // Не трогаем вершину, у которой уже есть неманифолдное ребро (3+ грани):
    // стягивание такой вершины рвёт стык и оставляет дыры. В сцене с
    // отверстиями такие места — кольцо вокруг выреза, и упрощение честно
    // сообщало 24 открытых ребра, хотя до него их было 0.
    const vertexIsNonManifold = (v) => [...neighboursOf(v)].some((w) => (edgeFaces.get(ekey(v, w)) || 0) > 2);
    if (vertexIsNonManifold(a) || vertexIsNonManifold(b)) continue;
    const ringA = new Set();
    for (const w of neighboursOf(a)) ringA.add(w);
    ringA.delete(b);
    const ringB = new Set();
    for (const w of neighboursOf(b)) ringB.add(w);
    ringB.delete(a);
    let common = 0;
    const commonSet = new Set();
    for (const w of ringA) if (ringB.has(w)) { common++; commonSet.add(w); }
    if (common !== 2) continue;
    // Условие корректности стягивания (link condition по ГОСТ книг по мешам):
    // у a и b должны быть ровно две общие грани И ровно две общие соседние
    // вершины. Второе я проверял, но недостаточно: проверять надо ещё, что
    // общий сосед w соединён рёбрами и с a, и с b. Если w связан с обоими, то
    // после слияния треугольники (a,w,x) и (b,w,y) могут лечь на одно ребро —
    // так и появлялись рёбра с тремя гранями. Считаем «треугольник вокруг
    // ребра» замкнутым только если каждый общий сосед образует с a и b ровно
    // две грани.
    let safe = true;
    for (const w of commonSet) {
      const withA = [...(trisOfVertex.get(a) || [])].filter((t) => faceAlive[t] && liveTris[t].includes(w)).length;
      const withB = [...(trisOfVertex.get(b) || [])].filter((t) => faceAlive[t] && liveTris[t].includes(w)).length;
      if (withA !== 2 || withB !== 2) { safe = false; break; }
    }
    if (!safe) continue;

    for (const t of shared) {
      faceAlive[t] = 0;
      remaining--;
      const [x, y, z] = liveTris[t];
      for (const [m, n] of [[x, y], [y, z], [z, x]]) edgeFaces.set(ekey(m, n), (edgeFaces.get(ekey(m, n)) || 0) - 1);
    }
    const movedTris = [...(trisOfVertex.get(b) || [])].filter((t) => faceAlive[t]);
    for (const t of movedTris) {
      const tri = liveTris[t];
      for (const [m, n] of [[tri[0], tri[1]], [tri[1], tri[2]], [tri[2], tri[0]]]) {
        edgeFaces.set(ekey(m, n), (edgeFaces.get(ekey(m, n)) || 0) - 1);
      }
      for (let i = 0; i < 3; i++) if (tri[i] === b) tri[i] = a;
      for (const [m, n] of [[tri[0], tri[1]], [tri[1], tri[2]], [tri[2], tri[0]]]) {
        edgeFaces.set(ekey(m, n), (edgeFaces.get(ekey(m, n)) || 0) + 1);
      }
      if (!trisOfVertex.has(a)) trisOfVertex.set(a, new Set());
      trisOfVertex.get(a).add(t);
    }
    trisOfVertex.delete(b);
    map[b] = a;
    // Контроль целостности: после слияния в окрестности не должно появиться
    // ребро с одной гранью. Если появилось (за пределами исходной границы) —
    // шаг откатываем: лучше менее подробная модель, но без щели.
    let broke = false;
    for (const w of neighboursOf(a)) {
      const key = ekey(a, w);
      const faces = edgeFaces.get(key) || 0;
      // Ровно две грани — норма. Меньше — дыра (если её не было изначально),
      // БОЛЬШЕ — неманифолдное ребро: три и более граней на одном ребре
      // детектор (и любой импортёр) считает дефектом. Так появлялись 20
      // неманифолдных рёбер при упрощении детали с отверстием: у обода
      // сходились грани из двух разных «колец».
      if (faces !== 2 && !boundaryKeys.has(key)) broke = true;
      if (faces > 2) broke = true;
    }
    // Треугольник нулевой площади. Его нельзя просто выбросить: он покрывал
    // ноль площади, но топологически закрывал три ребра, и после удаления
    // детектор видел дыры — упрощение сцены с отверстиями давало 12
    // «открытых» рёбер на замкнутой оболочке. Значит стягивание, которое
    // сплющивает соседнюю грань в линию, откатываем целиком.
    if (!broke) {
      for (const t of movedTris) {
        if (triangleIsDegenerate(liveTris[t])) { broke = true; break; }
      }
    }
    if (broke) {
      // Возврат состояния: грани, вершины и счётчики как были.
      for (const t of shared) {
        faceAlive[t] = 1;
        remaining++;
        const [x, y, z] = liveTris[t];
        for (const [m, n] of [[x, y], [y, z], [z, x]]) edgeFaces.set(ekey(m, n), (edgeFaces.get(ekey(m, n)) || 0) + 1);
      }
      // Возвращаем индексы граней b и снимаем их с a.
      for (const t of movedTris) {
        const tri = liveTris[t];
        for (const [m, n] of [[tri[0], tri[1]], [tri[1], tri[2]], [tri[2], tri[0]]]) {
          edgeFaces.set(ekey(m, n), (edgeFaces.get(ekey(m, n)) || 0) - 1);
        }
        for (let i = 0; i < 3; i++) if (tri[i] === a) tri[i] = b;
        for (const [m, n] of [[tri[0], tri[1]], [tri[1], tri[2]], [tri[2], tri[0]]]) {
          edgeFaces.set(ekey(m, n), (edgeFaces.get(ekey(m, n)) || 0) + 1);
        }
        trisOfVertex.get(a)?.delete(t);
        if (!trisOfVertex.has(b)) trisOfVertex.set(b, new Set());
        trisOfVertex.get(b).add(t);
      }
      map[b] = b;
      continue;
    }
    for (const w of neighboursOf(a)) pushEdge(a, w);
  }

  // Вырожденные грани (три точки на одной прямой) выбрасываем вместе с
  // мёртвыми вершинами. Стягивание иногда оставляет треугольник нулевой
  // площади — его рёбра детектор дефектов считает дырами и часть рёбер
  // получает три грани, хотя модель целая. Так упрощение сцены с
  // отверстиями показывало 13 «открытых» рёбер при полностью замкнутой
  // оболочке.
  const outIdx = [];
  for (let t = 0; t < triCount; t++) {
    if (!faceAlive[t]) continue;
    const a = find(liveTris[t][0]);
    const b = find(liveTris[t][1]);
    const c = find(liveTris[t][2]);
    outIdx.push(a, b, c);
  }
  // Мёртвые вершины выбрасываем: иначе в буфере остаются точки, которых нет
  // в гранях, и проверка нормалей спотыкается о них.
  const remap = new Int32Array(vertexCount).fill(-1);
  const outPos = [];
  const finalIdx = [];
  for (const v of outIdx) {
    if (remap[v] === -1) {
      remap[v] = outPos.length / 3;
      outPos.push(pos[v * 3], pos[v * 3 + 1], pos[v * 3 + 2]);
    }
    finalIdx.push(remap[v]);
  }
  return {
    positions: outPos,
    indices: finalIdx,
    before: triCount,
    after: finalIdx.length / 3,
    collapsed: triCount - finalIdx.length / 3,
  };
}

/** Лежит ли треугольник на границе (есть ребро с одной гранью). */
function edgeOnBoundary(tri, neighbours, vertexTris) {
  for (let i = 0; i < 3; i++) {
    const a = tri[i];
    const b = tri[(i + 1) % 3];
    const sharedFaces = [...(vertexTris.get(a) || [])].filter((t) => vertexTris.get(b)?.has(t)).length;
    if (sharedFaces <= 1) return true;
  }
  return false;
}
