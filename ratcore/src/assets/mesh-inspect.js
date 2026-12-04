// Измерения модели и её картинка — то, чего не хватало, чтобы работа с
// формой не была слепой.
//
// Зачем. Инструменты build.* возвращают только «ok» и число граней. Нейросеть
// пишет координаты и не видит, что получилось: где дырка, симметрично ли,
// не провалилась ли модель под пол, из скольких кусков она состоит. Здесь
// два ответа на это:
//
//   probeMesh()   — числа: размеры, объём, площадь, центр, куски, симметрия,
//                   «стоит ли на земле», распределение размеров граней.
//   renderMeshViews() — картинка (PNG или SVG) в нескольких видах, без
//                   браузера, без canvas и без внешних библиотек.
//
// Рендер свой: ортографическая проекция с z-буфером и ламбертовым светом.
// Он нарочно простой — его задача быть быстрым и детерминированным, а не
// красивым. Один и тот же меш всегда даёт один и тот же пиксель.

import { RatCoreError } from '../core/seal.js';

// ─────────────────────────────── Измерения ───────────────────────────────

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
 * Разбить модель на связные куски по общим вершинам.
 * Это отвечает на вопрос «получилась одна вещь или рассыпалась на детали».
 */
export function meshIslands(positions, indices) {
  const vertexCount = positions.length / 3;
  // Связность считаем по СОВПАДЕНИЮ КООРДИНАТ, а не по номеру вершины.
  // После плоских нормалей и блочной развёртки каждая грань куба имеет свои
  // восемь вершин — по индексам куб выглядел шестью отдельными кусками,
  // хотя это одна замкнутая коробка.
  const EPS = 1e-5;
  const keyOf = (x, y, z) => `${Math.round(x / EPS)}|${Math.round(y / EPS)}|${Math.round(z / EPS)}`;
  const parent = new Map();
  const find = (k) => {
    let r = k;
    while (parent.get(r) !== r) r = parent.get(r);
    while (parent.get(k) !== r) { const n = parent.get(k); parent.set(k, r); k = n; }
    return r;
  };
  const add = (k) => { if (!parent.has(k)) parent.set(k, k); };
  const join = (a, b) => {
    add(a); add(b);
    const ra = find(a);
    const rb = find(b);
    if (ra !== rb) parent.set(ra, rb);
  };
  const keyAt = new Array(vertexCount);
  const used = new Uint8Array(vertexCount);
  for (let v = 0; v < vertexCount; v++) {
    keyAt[v] = keyOf(positions[v * 3], positions[v * 3 + 1], positions[v * 3 + 2]);
  }
  for (let i = 0; i < indices.length; i++) used[indices[i]] = 1;
  for (let v = 0; v < vertexCount; v++) if (used[v]) add(keyAt[v]);
  for (let t = 0; t + 2 < indices.length; t += 3) {
    join(keyAt[indices[t]], keyAt[indices[t + 1]]);
    join(keyAt[indices[t + 1]], keyAt[indices[t + 2]]);
  }
  // Группируем по корню: число вершин и рамки.
  const groups = new Map();
  for (let v = 0; v < vertexCount; v++) {
    if (!used[v]) continue;
    const root = find(keyAt[v]);
    if (!groups.has(root)) {
      groups.set(root, {
        vertices: 0,
        bounds: { minX: Infinity, minY: Infinity, minZ: Infinity, maxX: -Infinity, maxY: -Infinity, maxZ: -Infinity },
      });
    }
    const rec = groups.get(root);
    rec.vertices++;
    const x = positions[v * 3], y = positions[v * 3 + 1], z = positions[v * 3 + 2];
    const b = rec.bounds;
    if (x < b.minX) b.minX = x; if (x > b.maxX) b.maxX = x;
    if (y < b.minY) b.minY = y; if (y > b.maxY) b.maxY = y;
    if (z < b.minZ) b.minZ = z; if (z > b.maxZ) b.maxZ = z;
  }
  const list = [...groups.values()];
  // Порядок детерминированный: по числу вершин, потом по координатам.
  list.sort((a, b) => b.vertices - a.vertices
    || a.bounds.minX - b.bounds.minX || a.bounds.minY - b.bounds.minY || a.bounds.minZ - b.bounds.minZ);
  return list;
}

/** Объём и площадь поверхности по треугольникам. */
function volumeAndArea(positions, indices) {
  let volume = 0;
  let area = 0;
  let centroidX = 0, centroidY = 0, centroidZ = 0;
  const triCount = Math.floor(indices.length / 3);
  for (let t = 0; t < triCount; t++) {
    const a = indices[t * 3] * 3, b = indices[t * 3 + 1] * 3, c = indices[t * 3 + 2] * 3;
    const ax = positions[a], ay = positions[a + 1], az = positions[a + 2];
    const bx = positions[b], by = positions[b + 1], bz = positions[b + 2];
    const cx = positions[c], cy = positions[c + 1], cz = positions[c + 2];
    volume += (ax * (by * cz - bz * cy) - ay * (bx * cz - bz * cx) + az * (bx * cy - by * cx)) / 6;
    const ux = bx - ax, uy = by - ay, uz = bz - az;
    const vx = cx - ax, vy = cy - ay, vz = cz - az;
    const nx = uy * vz - uz * vy;
    const ny = uz * vx - ux * vz;
    const nz = ux * vy - uy * vx;
    const triArea = Math.hypot(nx, ny, nz) * 0.5;
    area += triArea;
    // Центр масс тетраэдра (0, a, b, c) с весом triArea * dist/3 — для
    // площади центр считаем взвешенно, этого достаточно для отчёта.
    centroidX += (ax + bx + cx) / 3 * triArea;
    centroidY += (ay + by + cy) / 3 * triArea;
    centroidZ += (az + bz + cz) / 3 * triArea;
  }
  const w = area || 1;
  return {
    volume: Math.abs(volume),
    signedVolume: volume,
    area,
    centroid: [centroidX / w, centroidY / w, centroidZ / w],
  };
}

/**
 * Профиль поверхности по высоте: сколько «покрытия» и сколько «стенок»
 * приходится на каждый слой модели.
 *
 * Зачем. Все «это не стул» и «это не стол» сводятся к одному: где масса по
 * высоте. У стула внизу ножки, на 45 см сиденье, выше спинка. У стола почти
 * весь горизонтальный материал наверху и пусто под ним. По габариту и общему
 * объёму это не различить: глухая коробка 0.45×0.85×0.45 и настоящий стул
 * дают одинаковые числа.
 *
 * Почему два профиля, а не один. Горизонтальная площадка (сиденье, столешница,
 * дно) лежит в ОДНОМ слое — это и есть метка высоты. Вертикальная стенка
 * тянется через много слоёв — она рассказывает, есть ли над сиденьем спинка.
 * Если смешать их в один профиль, стенка спинки «закрашивает» сиденье и
 * высота сиденья выходит неверной (проверено: стул давал 0.855 вместо 0.50).
 *
 *   flat — площадь горизонтальных граней (вид сверху), по слоям;
 *   side — площадь вертикальных граней, растянутая на перекрытые слои.
 *
 * Оба нормированы на свой максимум: нам нужны не абсолютные числа, а форма.
 */
export function heightProfile(positions, indices, { bands = 16 } = {}) {
  const b = Math.max(2, Math.min(64, bands | 0));
  const flat = new Float64Array(b);
  const side = new Float64Array(b);
  let minY = Infinity, maxY = -Infinity;
  for (let i = 1; i < positions.length; i += 3) {
    const y = positions[i];
    if (y < minY) minY = y;
    if (y > maxY) maxY = y;
  }
  const h = maxY - minY;
  if (!Number.isFinite(h) || h <= 1e-9) {
    return { flat: new Array(b).fill(0), side: new Array(b).fill(0), minY: 0, maxY: 0, height: 0 };
  }
  // Крупные горизонтальные площадки — с ТОЧНОЙ высотой, а не в слоях.
  // Сиденье толщиной 4 см занимает полслоя, и по слоям его верх уезжает на
  // 3–5 см (проверено: настоящий стул показывал сиденье на 53 вместо 49).
  // Площадка — это конкретная грань на конкретной высоте, и её видно точно.
  const platforms = [];
  const triCount = Math.floor(indices.length / 3);
  for (let t = 0; t < triCount; t++) {
    const a = indices[t * 3] * 3, bb = indices[t * 3 + 1] * 3, c = indices[t * 3 + 2] * 3;
    const ax = positions[a], ay = positions[a + 1], az = positions[a + 2];
    const bx = positions[bb], by = positions[bb + 1], bz = positions[bb + 2];
    const cx = positions[c], cy = positions[c + 1], cz = positions[c + 2];
    const ux = bx - ax, uy = by - ay, uz = bz - az;
    const vx = cx - ax, vy = cy - ay, vz = cz - az;
    const nx = uy * vz - uz * vy;
    const ny = uz * vx - ux * vz;
    const nz = ux * vy - uy * vx;
    const len = Math.hypot(nx, ny, nz);
    if (len <= 1e-12) continue;
    const area = len * 0.5;
    const flatness = Math.abs(ny) / len;          // 1 — строго горизонтальная
    const yc = (ay + by + cy) / 3;
    if (flatness > 0.9) platforms.push({ y: Number(yc.toFixed(4)), area: Number(area.toFixed(6)) });
    const idx = Math.max(0, Math.min(b - 1, Math.floor((yc - minY) / h * b)));
    flat[idx] += area * flatness;
    const sideArea = area * (1 - flatness);
    if (sideArea > 0) {
      const y0 = Math.min(ay, by, cy);
      const y1 = Math.max(ay, by, cy);
      const i0 = Math.max(0, Math.floor((y0 - minY) / h * b));
      const i1 = Math.min(b - 1, Math.floor((y1 - minY) / h * b));
      const span = Math.max(1, i1 - i0 + 1);
      for (let i = i0; i <= i1; i++) side[i] += sideArea / span;
    }
  }
  const norm = (arr) => {
    let max = 0;
    for (let i = 0; i < b; i++) if (arr[i] > max) max = arr[i];
    return max > 0 ? Array.from(arr, (v) => Number((v / max).toFixed(4))) : Array.from(arr, () => 0);
  };
  // Собираем площадки, лежащие на одной высоте (у коробки это сотни
  // треугольников одной грани), и оставляем восемь самых крупных.
  const byY = new Map();
  for (const p of platforms) {
    const k = p.y.toFixed(3);
    const prev = byY.get(k);
    if (prev) prev.area += p.area;
    else byY.set(k, { y: p.y, area: p.area });
  }
  const top = [...byY.values()]
    .sort((u, v) => v.area - u.area)
    .slice(0, 8)
    .map((p) => ({ y: Number(p.y.toFixed(4)), area: Number(p.area.toFixed(5)) }))
    .sort((u, v) => u.y - v.y);
  return {
    flat: norm(flat),
    side: norm(side),
    platforms: top,
    minY: Number(minY.toFixed(4)),
    maxY: Number(maxY.toFixed(4)),
    height: Number(h.toFixed(4)),
  };
}

/**
 * Симметрия: доля вершин, у которых есть зеркальный двойник.
 * Считается по квантованным координатам, допуск задаётся.
 */
function symmetryScore(positions, indices, axis = 0, tolerance = 1e-3) {
  const key = (x, y, z) => `${Math.round(x / tolerance)}|${Math.round(y / tolerance)}|${Math.round(z / tolerance)}`;
  const set = new Map();
  const used = new Uint8Array(positions.length / 3);
  for (let i = 0; i < indices.length; i++) used[indices[i]] = 1;
  for (let v = 0; v < used.length; v++) {
    if (!used[v]) continue;
    const k = key(positions[v * 3], positions[v * 3 + 1], positions[v * 3 + 2]);
    set.set(k, (set.get(k) || 0) + 1);
  }
  let total = 0;
  let matched = 0;
  for (const [k, count] of set) {
    const parts = k.split('|').map(Number);
    const mirror = [...parts];
    mirror[axis] = -parts[axis];
    total += count;
    const mirrorKey = mirror.join('|');
    matched += Math.min(count, set.get(mirrorKey) || 0);
  }
  return total ? matched / total : 0;
}

/**
 * Полный отчёт по модели: то, что нужно проверить перед тем, как показать
 * её человеку.
 */
export function probeMesh(positions, indices, { groundY = 0 } = {}) {
  if (!positions || !positions.length) {
    throw new RatCoreError('RC-201', 'Нет вершин для измерений', 'Передай mesh: хэндл модели.');
  }
  if (!indices || !indices.length) {
    throw new RatCoreError('RC-201', 'Нет граней для измерений', 'Передай mesh: хэндл модели.');
  }
  const bounds = boundsOf(positions);
  const size = { x: bounds.maxX - bounds.minX, y: bounds.maxY - bounds.minY, z: bounds.maxZ - bounds.minZ };
  const vol = volumeAndArea(positions, indices);
  const islands = meshIslands(positions, indices);
  const profile = heightProfile(positions, indices);

  // Длины рёбер: по ним видно «мыло» (тысячи микроскопических граней) и
  // «прорехи» (огромные грани среди мелких).
  const edgeSet = new Set();
  let minEdge = Infinity;
  let maxEdge = 0;
  let totalEdge = 0;
  for (let t = 0; t + 2 < indices.length; t += 3) {
    const tri = [indices[t], indices[t + 1], indices[t + 2]];
    for (let i = 0; i < 3; i++) {
      const a = tri[i], b = tri[(i + 1) % 3];
      const key = a < b ? `${a}|${b}` : `${b}|${a}`;
      if (edgeSet.has(key)) continue;
      edgeSet.add(key);
      const len = Math.hypot(
        positions[a * 3] - positions[b * 3],
        positions[a * 3 + 1] - positions[b * 3 + 1],
        positions[a * 3 + 2] - positions[b * 3 + 2],
      );
      if (len < minEdge) minEdge = len;
      if (len > maxEdge) maxEdge = len;
      totalEdge += len;
    }
  }
  const avgEdge = edgeSet.size ? totalEdge / edgeSet.size : 0;

  // «Стоит на земле» — низ модели в пределах 2% её высоты от поверхности.
  // Раньше порог мешал 1 см на любую модель, и коробка на высоте 5 м
  // считалась «размеры и положение в порядке».
  const onGround = Math.abs(bounds.minY - groundY) <= Math.max(0.01, size.y * 0.02);
  const belowGround = bounds.minY < groundY - 1e-6;

  return {
    vertices: positions.length / 3,
    triangles: Math.floor(indices.length / 3),
    bounds,
    size,
    volume: Number(vol.volume.toFixed(6)),
    signedVolume: Number(vol.signedVolume.toFixed(6)),
    surfaceArea: Number(vol.area.toFixed(6)),
    centroid: vol.centroid.map((v) => Number(v.toFixed(6))),
    islands: islands.length,
    largestIslandShare: islands.length
      ? Number((islands[0].vertices / islands.reduce((s, r) => s + r.vertices, 0)).toFixed(4))
      : 0,
    islandBounds: islands.slice(0, 8).map((r) => ({
      vertices: r.vertices,
      bounds: Object.fromEntries(Object.entries(r.bounds).map(([k, v]) => [k, Number(v.toFixed(4))])),
    })),
    symmetry: {
      x: Number(symmetryScore(positions, indices, 0).toFixed(4)),
      y: Number(symmetryScore(positions, indices, 1).toFixed(4)),
      z: Number(symmetryScore(positions, indices, 2).toFixed(4)),
    },
    edges: {
      count: edgeSet.size,
      min: Number(minEdge.toFixed(6)),
      max: Number(maxEdge.toFixed(6)),
      average: Number(avgEdge.toFixed(6)),
      // «Мыло»: заметная доля рёбер короче процента среднего.
      tinyShare: avgEdge > 0
        ? Number(([...edgeSet].filter((k) => {
          const [a, b] = k.split('|').map(Number);
          const len = Math.hypot(
            positions[a * 3] - positions[b * 3],
            positions[a * 3 + 1] - positions[b * 3 + 1],
            positions[a * 3 + 2] - positions[b * 3 + 2],
          );
          return len < avgEdge * 0.01;
        }).length / edgeSet.size).toFixed(4))
        : 0,
    },
    // Профили по высоте — по ним видно, где сиденье, где столешница и есть ли
    // спинка. Без них проверка пропорций слепа (см. assets/proportions.js).
    profile: { flat: profile.flat, side: profile.side, platforms: profile.platforms },
    profileHeight: profile.height,
    placement: {
      onGround,
      belowGround,
      bottomAt: Number(bounds.minY.toFixed(4)),
      heightAboveGround: Number((bounds.minY - groundY).toFixed(4)),
    },
    // Готовый человеческий вывод: что не так с пропорциями и положением.
    verdict: placementVerdict({ bounds, size, onGround, belowGround, islands: islands.length, groundY }),
  };
}

function placementVerdict({ bounds, size, onGround, belowGround, islands, groundY }) {
  const notes = [];
  if (belowGround) notes.push(`модель уходит под землю на ${(groundY - bounds.minY).toFixed(3)} — подними или поставь snapToTerrain`);
  else if (!onGround) notes.push(`висит над землёй на ${(bounds.minY - groundY).toFixed(3)}`);
  if (islands > 1) notes.push(`${islands} отдельных кусков: если задумана одна вещь — детали не соединены`);
  const maxDim = Math.max(size.x, size.y, size.z);
  const minDim = Math.min(size.x, size.y, size.z);
  if (maxDim > 0 && minDim / maxDim < 0.02) notes.push('одна сторона в 50 раз меньше другой — похоже на сплющенную или вырожденную форму');
  if (maxDim > 40) notes.push(`самая большая сторона ${maxDim.toFixed(1)} — для городской сцены это очень много`);
  if (!notes.length) notes.push('размеры и положение в порядке');
  return notes;
}

// ─────────────────────────────── Картинка ───────────────────────────────
//
// Растеризатор: ортографическая проекция, z-буфер, ламбертов свет с
// полунаправленным источником и фоновой подсветкой. Тени не считаются
// намеренно: для проверки силуэта они мешают, а не помогают.

function hexToRgb(hex) {
  const s = String(hex || '#8fb8d8').replace('#', '');
  const full = s.length === 3 ? s.split('').map((c) => c + c).join('') : s;
  const n = parseInt(full.slice(0, 6), 16);
  if (!Number.isFinite(n)) return [143, 184, 216];
  return [(n >> 16) & 255, (n >> 8) & 255, n & 255];
}

function normalize3(v) {
  const l = Math.hypot(v[0], v[1], v[2]) || 1;
  return [v[0] / l, v[1] / l, v[2] / l];
}

export const VIEW_AXES = {
  front: { right: [1, 0, 0], up: [0, 1, 0], look: [0, 0, -1], name: 'спереди' },
  back: { right: [-1, 0, 0], up: [0, 1, 0], look: [0, 0, 1], name: 'сзади' },
  left: { right: [0, 0, -1], up: [0, 1, 0], look: [-1, 0, 0], name: 'слева' },
  right: { right: [0, 0, 1], up: [0, 1, 0], look: [1, 0, 0], name: 'справа' },
  top: { right: [1, 0, 0], up: [0, 0, 1], look: [0, -1, 0], name: 'сверху' },
  /* Две изометрии, и обе нужны.

     `iso` — камера СЗАДИ (look = (-0.577,-0.577,-0.577), up = (-0.4082, 0.8165,
     -0.4082)): она показывает сиденье сверху и спинку за ним, то есть ровно
     то, что делает стул стулом. Это исторически основная камера, и менять её
     нельзя: с камеры «спереди» спинка закрывает сиденье, и стул на снимке
     читается плохо.

     `isoFront` — та же изометрия с ПЕРЕДНЕЙ стороны (look = (0.577,-0.577,
     0.577)). Обе ортогональны (up·look = 0) — я это проверил замером, а не на
     глаз: у старой камеры up·look тоже было 0, и мой первый вывод «камера
     смотрит снизу» оказался неверным. Разница между ними — только сторона
     обзора.

     Обе оси — единичные и взаимно перпендикулярные; тест это держит. */
  iso: { right: [0.7071, 0, -0.7071], up: [-0.4082, 0.8165, -0.4082], look: [-0.577, -0.577, -0.577], name: 'изометрия' },
  isoFront: { right: [0.7071, 0, -0.7071], up: [0.4082, 0.8165, 0.4082], look: [0.577, -0.577, 0.577], name: 'изометрия спереди' },
};

function dot(a, b) { return a[0] * b[0] + a[1] * b[1] + a[2] * b[2]; }

/**
 * Один вид: массив RGB (по 3 байта) + глубина для наложения.
 */
/* Цвета элемента текстуры по UV: без этого снимок модели — однотонная
   фигурка, а текстура, которую движок сгенерировал, нигде не видна. Раньше
   build.snapshot вообще не знал про текстуры: в картинке стула было ДВА
   цвета — фон и подпись ракурса. */
function sampleTexture(texture, u, v) {
  if (!texture || !texture.pixels || !texture.width) return null;
  const w = texture.width;
  const h = texture.height;
  // Острова развёртки лежат в 0..1; за краем — повтор, как в игровом сэмплере.
  let tu = Math.floor(((u % 1) + 1) % 1 * w);
  let tv = Math.floor((1 - (((v % 1) + 1) % 1)) * h); // PNG-строка 0 сверху
  if (tu < 0) tu = 0; if (tu >= w) tu = w - 1;
  if (tv < 0) tv = 0; if (tv >= h) tv = h - 1;
  const px = texture.pixels[tv * w + tu] >>> 0;
  return [px & 0xff, (px >>> 8) & 0xff, (px >>> 16) & 0xff];
}

function renderView(positions, indices, view, { width, height, bounds, color, uvs = null, texture = null, colors = null }) {
  const { right, up, look } = view;
  const rgb = new Uint8Array(width * height * 3).fill(0);
  const bg = [24, 26, 32];
  for (let i = 0; i < width * height; i++) {
    rgb[i * 3] = bg[0]; rgb[i * 3 + 1] = bg[1]; rgb[i * 3 + 2] = bg[2];
  }
  // look смотрит В СЦЕНУ: ближние грани — маленькие d. z-буфер стартует с +∞.
  const depth = new Float32Array(width * height).fill(Infinity);

  // Проекция в плоскость вида.
  const project = (x, y, z) => [dot([x, y, z], right), dot([x, y, z], up), dot([x, y, z], look)];

  // Границы в плоскости вида — по всем вершинам.
  let minU = Infinity, maxU = -Infinity, minV = Infinity, maxV = -Infinity;
  const vertexCount = positions.length / 3;
  const projected = new Float32Array(vertexCount * 3);
  for (let v = 0; v < vertexCount; v++) {
    const p = project(positions[v * 3], positions[v * 3 + 1], positions[v * 3 + 2]);
    projected[v * 3] = p[0];
    projected[v * 3 + 1] = p[1];
    projected[v * 3 + 2] = p[2];
    if (p[0] < minU) minU = p[0]; if (p[0] > maxU) maxU = p[0];
    if (p[1] < minV) minV = p[1]; if (p[1] > maxV) maxV = p[1];
  }
  const spanU = Math.max(1e-6, maxU - minU);
  const spanV = Math.max(1e-6, maxV - minV);
  const margin = 0.06;
  const scale = Math.min((width * (1 - 2 * margin)) / spanU, (height * (1 - 2 * margin)) / spanV);
  const offX = (width - spanU * scale) / 2;
  const offY = (height - spanV * scale) / 2;
  const toScreen = (u, v) => [
    offX + (u - minU) * scale,
    // Y экрана вниз, Y модели вверх — переворачиваем.
    height - (offY + (v - minV) * scale),
  ];

  const base = hexToRgb(color);
  // Краска деталей (цвет вершин) живёт под текстурой: текстура несёт рельеф
  // и фактуру, тон детали задаёт vertex color. Раньше при наложении текстуры
  // цвет детали становился невидимым — крышу дома красили в тёмный, а на
  // снимке она была той же кирпичной, что и стены.
  let vcol = null;
  let vcolAvg = null;
  if (colors && colors.length >= vertexCount) {
    let ar = 0, ag = 0, ab = 0;
    vcol = new Float32Array(vertexCount * 3);
    for (let i = 0; i < vertexCount; i++) {
      const c = colors[i] >>> 0;
      const r = c & 255, g = (c >>> 8) & 255, b = (c >>> 16) & 255;
      vcol[i * 3] = r; vcol[i * 3 + 1] = g; vcol[i * 3 + 2] = b;
      ar += r; ag += g; ab += b;
    }
    const inv = 1 / (vertexCount || 1);
    ar *= inv; ag *= inv; ab *= inv;
    // Средний тон слишком тёмный — нормализовать нечего, краску не трогаем.
    if (ar < 2 || ag < 2 || ab < 2) { vcol = null; vcolAvg = null; } else { vcolAvg = [ar, ag, ab]; }
  }
  // Свет привязан к камере: сверху-слева-спереди от зрителя. Фиксированный
  // мировой свет давал тёмный силуэт в половине видов (сзади модель просто
  // пропадала в фон), и по картинке нельзя было судить о форме.
  const L = normalize3([
    -look[0] * 0.6 + up[0] * 0.7 - right[0] * 0.35,
    -look[1] * 0.6 + up[1] * 0.7 - right[1] * 0.35,
    -look[2] * 0.6 + up[2] * 0.7 - right[2] * 0.35,
  ]);
  const H = normalize3([L[0] - look[0], L[1] - look[1], L[2] - look[2]]);

  const triCount = Math.floor(indices.length / 3);
  for (let t = 0; t < triCount; t++) {
    const ia = indices[t * 3], ib = indices[t * 3 + 1], ic = indices[t * 3 + 2];
    const ax = positions[ia * 3], ay = positions[ia * 3 + 1], az = positions[ia * 3 + 2];
    const bx = positions[ib * 3], by = positions[ib * 3 + 1], bz = positions[ib * 3 + 2];
    const cx = positions[ic * 3], cy = positions[ic * 3 + 1], cz = positions[ic * 3 + 2];
    // Нормаль в пространстве модели.
    const ux = bx - ax, uy = by - ay, uz = bz - az;
    const vx = cx - ax, vy = cy - ay, vz = cz - az;
    let nx = uy * vz - uz * vy;
    let ny = uz * vx - ux * vz;
    let nz = ux * vy - uy * vx;
    const nl = Math.hypot(nx, ny, nz);
    if (nl < 1e-12) continue;
    nx /= nl; ny /= nl; nz /= nl;
    // Отсечение обратных граней: у закрытой модели это половина работы и,
    // главное, правильная видимость без сортировки.
    if (dot([nx, ny, nz], look) > 0.0001) continue;

    let bU = projected[ib * 3], bV = projected[ib * 3 + 1], bD = projected[ib * 3 + 2];
    let cU = projected[ic * 3], cV = projected[ic * 3 + 1], cD = projected[ic * 3 + 2];
    const aU = projected[ia * 3], aV = projected[ia * 3 + 1], aD = projected[ia * 3 + 2];
    let [sax, say] = toScreen(aU, aV);
    let [sbx, sby] = toScreen(bU, bV);
    let [scx, scy] = toScreen(cU, cV);
    // Ориентация в экранных осях плавает от ракурса к ракурсу: при Y вниз
    // большинство граней даёт отрицательную площадь, но часть — положительную.
    // Пиксельный тест отсечения рассчитан на отрицательную (иначе веса внутри
    // отрицательны, и треугольник молча не рисуется: «спереди» терялись
    // полската и фронтон, «слева» — полстены). Унифицируем ориентацию:
    // положительную площадь превращаем в отрицательную перестановкой B↔C
    // во ВСЕХ связанных данных — экранные точки, глубина, UV, краска.
    // 3D-нормаль это не трогает (она нужна только для кэша освещения).
    const preArea = (sbx - sax) * (scy - say) - (scx - sax) * (sby - say);
    let swapBC = false;
    if (preArea > 0) {
      let tx;
      tx = bU; bU = cU; cU = tx; tx = bV; bV = cV; cV = tx; tx = bD; bD = cD; cD = tx;
      tx = sbx; sbx = scx; scx = tx; tx = sby; sby = scy; scy = tx;
      swapBC = true;
    }

    const minX = Math.max(0, Math.floor(Math.min(sax, sbx, scx)));
    const maxX = Math.min(width - 1, Math.ceil(Math.max(sax, sbx, scx)));
    const minY = Math.max(0, Math.floor(Math.min(say, sby, scy)));
    const maxY = Math.min(height - 1, Math.ceil(Math.max(say, sby, scy)));
    const area = (sbx - sax) * (scy - say) - (scx - sax) * (sby - say);
    if (Math.abs(area) < 1e-9) continue;

    const ndl = Math.max(0, dot([nx, ny, nz], L));
    const spec = Math.pow(Math.max(0, dot([nx, ny, nz], H)), 24);
    const shade = 0.22 + 0.78 * ndl;
    // Текстура сэмплится ПО ПИКСЕЛЮ: UV интерполируются теми же весами, что
    // и глубина. Один образец на треугольник дал бы плоское пятно — то есть
    // ровно ту «недоделку», из-за которой снимок и перестал быть доказательством.
    const uvOk = Boolean(texture && uvs && uvs.length >= (indices[t * 3 + 2] + 1) * 2);
    const su0 = uvs ? uvs[ia * 2] : 0, sv0 = uvs ? uvs[ia * 2 + 1] : 0;
    let su1 = uvs ? uvs[ib * 2] : 0, sv1 = uvs ? uvs[ib * 2 + 1] : 0;
    let su2 = uvs ? uvs[ic * 2] : 0, sv2 = uvs ? uvs[ic * 2 + 1] : 0;
    // Цвета трёх вершин треугольника для краски под текстурой.
    const inTint = Boolean(vcol);
    const crA = inTint ? vcol[ia * 3] : 255, cgA = inTint ? vcol[ia * 3 + 1] : 255, cbA = inTint ? vcol[ia * 3 + 2] : 255;
    let crB = inTint ? vcol[ib * 3] : 255, cgB = inTint ? vcol[ib * 3 + 1] : 255, cbB = inTint ? vcol[ib * 3 + 2] : 255;
    let crC = inTint ? vcol[ic * 3] : 255, cgC = inTint ? vcol[ic * 3 + 1] : 255, cbC = inTint ? vcol[ic * 3 + 2] : 255;
    // Производные UV по экрану — для рельефного освещения: детали текстуры
    // сами отбрасывают тень, иначе дерево/металл плоские при любой фактуре.
    // Считаются один раз на треугольник (постоянны внутри него).
    if (swapBC) {
      let tu = su1; su1 = su2; su2 = tu; tu = sv1; sv1 = sv2; sv2 = tu;
      const tr = crB; crB = crC; crC = tr;
      const tg = cgB; cgB = cgC; cgC = tg;
      const tb = cbB; cbB = cbC; cbC = tb;
    }
    const dudX = (su0 * (sby - scy) + su1 * (scy - say) + su2 * (say - sby)) / area;
    const dudY = (su0 * (scx - sbx) + su1 * (sax - scx) + su2 * (sbx - sax)) / area;
    const dvdX = (sv0 * (sby - scy) + sv1 * (scy - say) + sv2 * (say - sby)) / area;
    const dvdY = (sv0 * (scx - sbx) + sv1 * (sax - scx) + sv2 * (sbx - sax)) / area;
    // Направление света в экранных осях (x вправо, y ВНИЗ).
    const Lx = dot(L, right), Ly = -dot(L, up);
    const lLen = Math.hypot(Lx, Ly) || 1;
    const ldx = Lx / lLen, ldy = Ly / lLen;
    const uvSpanPx = Math.hypot(dudX, dvdX) + Math.abs(dudY) + Math.abs(dvdY);
    const bumpOk = uvOk && uvSpanPx > 1e-5 && uvSpanPx < 0.6;
    // Насколько сильный рельеф у этой текстуры (из generateTexture).
    const relief = texture && Number.isFinite(texture.relief) ? texture.relief : 1;

    for (let y = minY; y <= maxY; y++) {
      for (let x = minX; x <= maxX; x++) {
        const w0 = ((sbx - sax) * (y + 0.5 - say) - (x + 0.5 - sax) * (sby - say)) / area;
        const w1 = ((x + 0.5 - sax) * (scy - say) - (scx - sax) * (y + 0.5 - say)) / area;
        const w2 = 1 - w0 - w1;
        if (w0 < -0.002 || w1 < -0.002 || w2 < -0.002) continue;
        // Веса по Крамеру: s = w1 — это вес вершины B, t = w0 — вес вершины C,
        // w2 = 1-s-t — вес вершины A. (Комментарий «w0 → b, w1 → c» был неверным:
        // при нём глубина и UV интерполировались с переставленными B/C весами,
        // и ближняя грань выигрывала у дальней только на линиях s=0/t=0.)
        const d = w2 * aD + w1 * bD + w0 * cD;
        const idx = y * width + x;
        if (d >= depth[idx]) continue; // look смотрит В СЦЕНУ: больше d = дальше, храним БЛИЖНЮЮ грань
        depth[idx] = d;
        let src = base;
        let shadePx = shade;
        if (uvOk) {
          const u = su0 * w2 + su1 * w1 + su2 * w0;
          const v = sv0 * w2 + sv1 * w1 + sv2 * w0;
          src = sampleTexture(texture, u, v) || base;
          if (inTint) {
            // Тонировка под текстуру: цвет детали смещает тон, рельеф и
            // светлота фактуры сохраняются. Веса: w2 → a, w1 → b, w0 → c.
            const ir = crA * w2 + crB * w1 + crC * w0;
            const ig = cgA * w2 + cgB * w1 + cgC * w0;
            const ib = cbA * w2 + cbB * w1 + cbC * w0;
            let tr = ir / vcolAvg[0], tg = ig / vcolAvg[1], tb = ib / vcolAvg[2];
            tr = tr < 0.35 ? 0.35 : tr > 2.3 ? 2.3 : tr;
            tg = tg < 0.35 ? 0.35 : tg > 2.3 ? 2.3 : tg;
            tb = tb < 0.35 ? 0.35 : tb > 2.3 ? 2.3 : tb;
            src = [
              Math.min(255, Math.round(src[0] * tr)),
              Math.min(255, Math.round(src[1] * tg)),
              Math.min(255, Math.round(src[2] * tb)),
            ];
          }
          if (bumpOk) {
            // Рельеф: яркость тексли — высота. Градиент вдоль экранной
            // проекции света поднимает или прижимает тон: волокна дерева,
            // царапины металла и швы кладки читаются как рельеф, а не как
            // плоская картинка.
            const lumAt = (du, dv) => {
              const p = sampleTexture(texture, u + du, v + dv);
              return p ? (0.299 * p[0] + 0.587 * p[1] + 0.114 * p[2]) / 255 : 0.5;
            };
            const gx = (lumAt(dudX, dvdX) - lumAt(-dudX, -dvdX)) * 0.5;
            const gy = (lumAt(dudY, dvdY) - lumAt(-dudY, -dvdY)) * 0.5;
            let bump = (gx * ldx + gy * ldy) * 1.15 * relief;
            if (bump > 0.34) bump = 0.34; else if (bump < -0.34) bump = -0.34;
            shadePx = shade + bump;
            if (shadePx < 0.06) shadePx = 0.06; else if (shadePx > 1.3) shadePx = 1.3;
          }
        }
        rgb[idx * 3] = Math.min(255, Math.round(src[0] * shadePx + 255 * spec * 0.28));
        rgb[idx * 3 + 1] = Math.min(255, Math.round(src[1] * shadePx + 255 * spec * 0.28));
        rgb[idx * 3 + 2] = Math.min(255, Math.round(src[2] * shadePx + 255 * spec * 0.28));
      }
    }
  }
  return rgb;
}

// ─────────────────────────────── PNG ───────────────────────────────
// Свой кодировщик: zlib из Node недоступен в браузерном бандле, а тянуть
// зависимость нельзя. Пишем PNG без сжатия (stored deflate-блоки) и с
// контрольными суммами CRC32/adler32 — это валидный PNG, просто крупнее.

const CRC_TABLE = (() => {
  const table = new Uint32Array(256);
  for (let n = 0; n < 256; n++) {
    let c = n;
    for (let k = 0; k < 8; k++) c = c & 1 ? 0xedb88320 ^ (c >>> 1) : c >>> 1;
    table[n] = c >>> 0;
  }
  return table;
})();

function crc32(bytes) {
  let c = 0xffffffff;
  for (let i = 0; i < bytes.length; i++) c = CRC_TABLE[(c ^ bytes[i]) & 0xff] ^ (c >>> 8);
  return (c ^ 0xffffffff) >>> 0;
}

function adler32(bytes) {
  let a = 1;
  let b = 0;
  for (let i = 0; i < bytes.length; i++) {
    a = (a + bytes[i]) % 65521;
    b = (b + a) % 65521;
  }
  return ((b << 16) | a) >>> 0;
}

function chunk(type, data) {
  const out = new Uint8Array(12 + data.length);
  const view = new DataView(out.buffer);
  view.setUint32(0, data.length);
  for (let i = 0; i < 4; i++) out[4 + i] = type.charCodeAt(i);
  out.set(data, 8);
  const crcInput = new Uint8Array(4 + data.length);
  crcInput.set(out.subarray(4, 8), 0);
  crcInput.set(data, 4);
  view.setUint32(8 + data.length, crc32(crcInput));
  return out;
}

/** Собрать PNG из массива RGB (по 3 байта на пиксель). */
export function encodePng(width, height, rgb) {
  const raw = new Uint8Array(height * (width * 3 + 1));
  for (let y = 0; y < height; y++) {
    raw[y * (width * 3 + 1)] = 0; // фильтр None
    raw.set(rgb.subarray(y * width * 3, (y + 1) * width * 3), y * (width * 3 + 1) + 1);
  }
  // zlib: заголовок + stored-блоки по 65535 + adler32.
  const blocks = [];
  const MAX = 65535;
  for (let i = 0; i < raw.length; i += MAX) {
    const part = raw.subarray(i, Math.min(raw.length, i + MAX));
    const last = i + MAX >= raw.length ? 1 : 0;
    const head = new Uint8Array(5);
    head[0] = last;
    head[1] = part.length & 0xff;
    head[2] = (part.length >>> 8) & 0xff;
    head[3] = ~part.length & 0xff;
    head[4] = (~part.length >>> 8) & 0xff;
    blocks.push(head, part);
  }
  const zlib = new Uint8Array(2 + blocks.reduce((s, b) => s + b.length, 0) + 4);
  zlib[0] = 0x78;
  zlib[1] = 0x01;
  let at = 2;
  for (const b of blocks) { zlib.set(b, at); at += b.length; }
  const adler = adler32(raw);
  zlib[at] = (adler >>> 24) & 0xff;
  zlib[at + 1] = (adler >>> 16) & 0xff;
  zlib[at + 2] = (adler >>> 8) & 0xff;
  zlib[at + 3] = adler & 0xff;

  const ihdr = new Uint8Array(13);
  const ihdrView = new DataView(ihdr.buffer);
  ihdrView.setUint32(0, width);
  ihdrView.setUint32(4, height);
  ihdr[8] = 8; // бит на канал
  ihdr[9] = 2; // RGB
  ihdr[10] = 0; ihdr[11] = 0; ihdr[12] = 0;

  const signature = new Uint8Array([137, 80, 78, 71, 13, 10, 26, 10]);
  const chunks = [signature, chunk('IHDR', ihdr), chunk('IDAT', zlib), chunk('IEND', new Uint8Array(0))];
  const total = chunks.reduce((s, c) => s + c.length, 0);
  const png = new Uint8Array(total);
  let off = 0;
  for (const c of chunks) { png.set(c, off); off += c.length; }
  return png;
}

/** PNG в base64 (без Buffer — работает и в браузере). */
export function toBase64(bytes) {
  const chars = 'ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz0123456789+/';
  let out = '';
  for (let i = 0; i < bytes.length; i += 3) {
    const a = bytes[i];
    const b = i + 1 < bytes.length ? bytes[i + 1] : 0;
    const c = i + 2 < bytes.length ? bytes[i + 2] : 0;
    out += chars[a >> 2];
    out += chars[((a & 3) << 4) | (b >> 4)];
    out += i + 1 < bytes.length ? chars[((b & 15) << 2) | (c >> 6)] : '=';
    out += i + 2 < bytes.length ? chars[c & 63] : '=';
  }
  return out;
}

// ─────────────────────────────── SVG ───────────────────────────────
// Векторный вариант: его удобно открыть где угодно и он мелкий. Каждая грань
// — треугольник с заливкой по освещению, отсортированный от дальних к
// ближним (z-порядок вместо z-буфера, для оверлея этого достаточно).

function renderViewSvg(positions, indices, view, { width, height, color }) {
  const { right, up, look } = view;
  const project = (x, y, z) => [dot([x, y, z], right), dot([x, y, z], up), dot([x, y, z], look)];
  const vertexCount = positions.length / 3;
  const proj = new Float32Array(vertexCount * 3);
  let minU = Infinity, maxU = -Infinity, minV = Infinity, maxV = -Infinity;
  for (let v = 0; v < vertexCount; v++) {
    const p = project(positions[v * 3], positions[v * 3 + 1], positions[v * 3 + 2]);
    proj[v * 3] = p[0]; proj[v * 3 + 1] = p[1]; proj[v * 3 + 2] = p[2];
    if (p[0] < minU) minU = p[0]; if (p[0] > maxU) maxU = p[0];
    if (p[1] < minV) minV = p[1]; if (p[1] > maxV) maxV = p[1];
  }
  const spanU = Math.max(1e-6, maxU - minU);
  const spanV = Math.max(1e-6, maxV - minV);
  const margin = 0.06;
  const scale = Math.min((width * (1 - 2 * margin)) / spanU, (height * (1 - 2 * margin)) / spanV) * 0.92;
  const offX = (width - spanU * scale) / 2;
  const offY = (height - spanV * scale) / 2;
  const sx = (u) => offX + (u - minU) * scale;
  const sy = (v) => height - (offY + (v - minV) * scale);
  const base = hexToRgb(color);
  const Ln = normalize3([
    -look[0] * 0.6 + up[0] * 0.7 - right[0] * 0.35,
    -look[1] * 0.6 + up[1] * 0.7 - right[1] * 0.35,
    -look[2] * 0.6 + up[2] * 0.7 - right[2] * 0.35,
  ]);
  const tris = [];
  for (let t = 0; t + 2 < indices.length; t += 3) {
    const ia = indices[t], ib = indices[t + 1], ic = indices[t + 2];
    const ax = positions[ia * 3], ay = positions[ia * 3 + 1], az = positions[ia * 3 + 2];
    const bx = positions[ib * 3], by = positions[ib * 3 + 1], bz = positions[ib * 3 + 2];
    const cx = positions[ic * 3], cy = positions[ic * 3 + 1], cz = positions[ic * 3 + 2];
    const ux = bx - ax, uy = by - ay, uz = bz - az;
    const vx = cx - ax, vy = cy - ay, vz = cz - az;
    let nx = uy * vz - uz * vy, ny = uz * vx - ux * vz, nz = ux * vy - uy * vx;
    const nl = Math.hypot(nx, ny, nz);
    if (nl < 1e-12) continue;
    nx /= nl; ny /= nl; nz /= nl;
    if (dot([nx, ny, nz], look) > 0.0001) continue;
    const ndl = Math.max(0, dot([nx, ny, nz], Ln));
    const shade = 0.22 + 0.78 * ndl;
    const fill = `rgb(${Math.round(base[0] * shade)},${Math.round(base[1] * shade)},${Math.round(base[2] * shade)})`;
    const depth = (proj[ia * 3 + 2] + proj[ib * 3 + 2] + proj[ic * 3 + 2]) / 3;
    tris.push({
      depth,
      points: `${sx(proj[ia * 3]).toFixed(1)},${sy(proj[ia * 3 + 1]).toFixed(1)} `
        + `${sx(proj[ib * 3]).toFixed(1)},${sy(proj[ib * 3 + 1]).toFixed(1)} `
        + `${sx(proj[ic * 3]).toFixed(1)},${sy(proj[ic * 3 + 1]).toFixed(1)}`,
      fill,
    });
  }
  // Художник: дальние грани рисуются первыми, ближняя перекрывает их.
  // look смотрит В СЦЕНУ, поэтому дальние — это БОЛЬШИЕ depth.
  tris.sort((a, b) => b.depth - a.depth);
  return tris.map((t) => `<polygon points="${t.points}" fill="${t.fill}" stroke="none"/>`).join('');
}

/**
 * Несколько видов модели в одной картинке.
 * @returns {{format:'png', width, height, base64, views:string[]} | {format:'svg', svg, views:string[]}}
 */
export function renderMeshViews(positions, indices, {
  views = ['front', 'iso', 'top'],
  size = 256,
  format = 'png',
  color = '#8fb8d8',
  labels = true,
  uvs = null,
  texture = null,
  colors = null,
} = {}) {
  // Регистр не должен ломать имя: 'isoFront' после toLowerCase превращался в
  // 'isofront', которого в VIEW_AXES нет, и вид молча выбрасывался — список
  // оставался пустым, а вызывающий получал RC-103 «неизвестные виды» на
  // правильном имени.
  const list = (Array.isArray(views) && views.length ? views : ['front', 'iso', 'top'])
    .map((v) => {
      const key = String(v);
      if (VIEW_AXES[key]) return key;
      const lower = key.toLowerCase();
      return Object.keys(VIEW_AXES).find((k) => k.toLowerCase() === lower) || null;
    })
    .filter(Boolean);
  if (!list.length) {
    throw new RatCoreError('RC-103', `Неизвестные виды: ${views.join(', ')}`,
      `Допустимы: ${Object.keys(VIEW_AXES).join(', ')}.`);
  }
  const px = Math.max(64, Math.min(768, Math.floor(Number(size) || 256)));
  const width = px * list.length;
  const height = px;
  if (format === 'svg') {
    const parts = list.map((name, i) => {
      const body = renderViewSvg(positions, indices, VIEW_AXES[name], { width: px, height: px, color });
      return `<g transform="translate(${i * px},0)">${body}`
        + (labels ? `<text x="8" y="18" fill="#9fb4c8" font-family="sans-serif" font-size="12">${VIEW_AXES[name].name}</text>` : '')
        + '</g>';
    });
    const svg = `<svg xmlns="http://www.w3.org/2000/svg" width="${width}" height="${height}" viewBox="0 0 ${width} ${height}">`
      + `<rect width="${width}" height="${height}" fill="#181a20"/>${parts.join('')}</svg>`;
    return { format: 'svg', svg, width, height, views: list };
  }
  const rgb = new Uint8Array(width * height * 3).fill(0);
  list.forEach((name, i) => {
    const tile = renderView(positions, indices, VIEW_AXES[name], { width: px, height: px, color, uvs, texture, colors });
    for (let y = 0; y < px; y++) {
      for (let x = 0; x < px; x++) {
        const src = (y * px + x) * 3;
        const dst = ((y * width) + i * px + x) * 3;
        rgb[dst] = tile[src];
        rgb[dst + 1] = tile[src + 1];
        rgb[dst + 2] = tile[src + 2];
      }
    }
  });
  const png = encodePng(width, height, rgb);
  return { format: 'png', width, height, views: list, base64: toBase64(png) };
}
