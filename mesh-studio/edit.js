/* ============================================================
   MESH STUDIO — правка меша руками (mesh-studio/edit.js)

   Здесь то, чем 3D-редактор отличается от набора кнопок «добавить куб»:
   вы тянете за вершину (G), крутите грань (R), вытягиваете её (E),
   режете тело плоскостью (K), склеиваете вершины (M) и тянете одну
   вершину наружу (Пропорциональное редактирование, O).

   Файл чистый: ни DOM, ни движка, ни рендера. На вход — массивы вершин
   и треугольников, на выход — новые массивы. Поэтому в Node его можно
   проверить без браузера, а в браузере он одинаково работает и для
   меша, который пришёл из движка, и для меша после правки.

   Треугольники записываются тройками индексов в плоском массиве:
   [i0, i1, i2, i0, i1, i2, ...]. Вершины — [x, y, z, x, y, z, ...].
   ============================================================ */

/* ---------- мелкая арифметика ---------- */

const EPS = 1e-9;

export function vecSub(a, b) { return [a[0] - b[0], a[1] - b[1], a[2] - b[2]]; }
export function vecAdd(a, b) { return [a[0] + b[0], a[1] + b[1], a[2] + b[2]]; }
export function vecScale(a, k) { return [a[0] * k, a[1] * k, a[2] * k]; }
export function dot(a, b) { return a[0] * b[0] + a[1] * b[1] + a[2] * b[2]; }
export function cross(a, b) {
  return [a[1] * b[2] - a[2] * b[1], a[2] * b[0] - a[0] * b[2], a[0] * b[1] - a[1] * b[0]];
}
export function length(a) { return Math.hypot(a[0], a[1], a[2]); }
export function normalize(a) {
  const l = length(a);
  return l < EPS ? [0, 0, 0] : [a[0] / l, a[1] / l, a[2] / l];
}

function vertexAt(positions, i) {
  return [positions[i * 3], positions[i * 3 + 1], positions[i * 3 + 2]];
}

function setVertex(positions, i, v) {
  positions[i * 3] = v[0];
  positions[i * 3 + 1] = v[1];
  positions[i * 3 + 2] = v[2];
}

/* ---------- чтение того, что отдал движок ---------- */

/* Движок отдаёт буферы меша только внутренним слоям, но наружу есть
   bridge.exportMesh — он и есть официальный способ получить геометрию.
   Здесь приводим любой из форматов (threejs/gltf-подобный payload или
   «сырые» массивы) к одному виду. */
export function meshFromPayload(payload) {
  if (!payload) throw new Error('Нет данных меша');
  const body = payload.payload || payload;
  const positions = Array.from(body.positions || []);
  // Движок отдаёт поле `index` (как three.js), свои форматы могут звать его
  // `indices` — принимаем оба, чтобы правка не зависела от имени поля.
  let indices = body.indices || body.index ? Array.from(body.indices || body.index) : null;
  if (!indices) {
    // Неиндексированный меш: вершины идут по три на треугольник.
    indices = Array.from({ length: positions.length / 3 }, (_, i) => i);
  }
  if (positions.length % 3 || positions.length < 9) throw new Error('Вершины меша повреждены: нужно кратно 3');
  if (indices.length % 3) throw new Error('Треугольники меша повреждены: нужно кратно 3');
  return { positions, indices };
}

/* Обратный путь: в формат, который принимает движок (bridge/importMesh
   при необходимости сам превратит это в build.indexed). */
export function payloadFromMesh(mesh, { color = '#8fb8d8' } = {}) {
  return {
    positions: mesh.positions.slice(),
    index: mesh.indices.slice(),
    colors: color,
  };
}

/* ---------- выбор ---------- */

export function triangleCount(mesh) {
  return Math.floor(mesh.indices.length / 3);
}

/* Вершины одного треугольника. */
export function triangleVerts(indices, tri) {
  const t = tri * 3;
  return [indices[t], indices[t + 1], indices[t + 2]];
}

/* Ближайшая вершина к точке (мировые координаты). Возвращает индекс и
   расстояние — по расстоянию редактор понимает, попал ли клик. */
export function nearestVertex(positions, point) {
  let best = -1;
  let bestDist = Infinity;
  for (let i = 0; i < positions.length / 3; i++) {
    const d = length(vecSub(vertexAt(positions, i), point));
    if (d < bestDist) { bestDist = d; best = i; }
  }
  return { index: best, distance: bestDist };
}

/* Ближайший треугольник к лучу взгляда: метод «луч попал в грань».
   Нужен, чтобы выделять мышью, как в 3D-редакторах. */
export function pickTriangle(positions, indices, origin, direction) {
  const dir = normalize(direction);
  let best = -1;
  let bestT = Infinity;
  for (let t = 0; t < indices.length / 3; t++) {
    const [i0, i1, i2] = triangleVerts(indices, t);
    const a = vertexAt(positions, i0);
    const b = vertexAt(positions, i1);
    const c = vertexAt(positions, i2);
    const e1 = vecSub(b, a);
    const e2 = vecSub(c, a);
    const p = cross(dir, e2);
    const det = dot(e1, p);
    if (Math.abs(det) < 1e-8) continue;
    const inv = 1 / det;
    const s = vecSub(origin, a);
    const u = dot(s, p) * inv;
    if (u < -1e-6 || u > 1 + 1e-6) continue;
    const q = cross(s, e1);
    const v = dot(dir, q) * inv;
    if (v < -1e-6 || u + v > 1 + 1e-6) continue;
    const hit = dot(e2, q) * inv;
    if (hit > 1e-6 && hit < bestT) { bestT = hit; best = t; }
  }
  return { triangle: best, distance: bestT };
}

/* ---------- G: перемещение вершин ---------- */

/* Тянем выбранные вершины на смещение. Это «G» из 3D-редактора: тело
   меняет форму, но остаётся тем же телом — топология не трогается. */
export function moveVertices(mesh, verts, delta, { axis = null, amount = null } = {}) {
  const positions = mesh.positions.slice();
  let d = delta;
  if (axis) d = vecScale(normalize(axis), amount == null ? length(delta) : amount);
  for (const v of verts) {
    setVertex(positions, v, vecAdd(vertexAt(positions, v), d));
  }
  return { ...mesh, positions };
}

/* Вершины треугольника — удобный «выбор» для операций над гранью. */
export function faceSelection(indices, tri) {
  return triangleVerts(indices, tri);
}

/* Все вершины меша: «выделить всё» (A). */
export function allVertices(mesh) {
  return Array.from({ length: mesh.positions.length / 3 }, (_, i) => i);
}

/* ---------- R: поворот выделения ---------- */

export function selectionCenter(positions, verts) {
  if (!verts.length) return [0, 0, 0];
  let x = 0, y = 0, z = 0;
  for (const v of verts) {
    const p = vertexAt(positions, v);
    x += p[0]; y += p[1]; z += p[2];
  }
  return [x / verts.length, y / verts.length, z / verts.length];
}

/* Поворот вокруг оси. Угол в радианах. По умолчанию — вокруг центра
   выделения, как «R» в 3D-редакторе. */
export function rotateVertices(mesh, verts, angle, axis = [0, 1, 0], { pivot = null } = {}) {
  const n = normalize(axis);
  const p0 = pivot || selectionCenter(mesh.positions, verts);
  const c = Math.cos(angle), s = Math.sin(angle);
  const positions = mesh.positions.slice();
  for (const v of verts) {
    const p = vecSub(vertexAt(positions, v), p0);
    // Rodrigues: v·cos + (n×v)·sin + n·(n·v)·(1-cos)
    const k = cross(n, p);
    const d = dot(n, p) * (1 - c);
    const out = [
      p[0] * c + k[0] * s + n[0] * d,
      p[1] * c + k[1] * s + n[1] * d,
      p[2] * c + k[2] * s + n[2] * d,
    ];
    setVertex(positions, v, vecAdd(out, p0));
  }
  return { ...mesh, positions };
}

/* Масштаб выделения (S). */
export function scaleVertices(mesh, verts, factor, { pivot = null } = {}) {
  const k = Array.isArray(factor) ? factor : [factor, factor, factor];
  const p0 = pivot || selectionCenter(mesh.positions, verts);
  const positions = mesh.positions.slice();
  for (const v of verts) {
    const p = vecSub(vertexAt(positions, v), p0);
    setVertex(positions, v, vecAdd([p[0] * k[0], p[1] * k[1], p[2] * k[2]], p0));
  }
  return { ...mesh, positions };
}

/* ---------- E: выдавливание грани ---------- */

/* Нормаль треугольника — по обходу вершин. */
export function triangleNormal(positions, indices, tri) {
  const [i0, i1, i2] = triangleVerts(indices, tri);
  const a = vertexAt(positions, i0);
  return normalize(cross(vecSub(vertexAt(positions, i1), a), vecSub(vertexAt(positions, i2), a)));
}

/* Выдавливание одной грани: три её вершины получают двойников, верхушка
   поднимается по нормали, и между старой и новой гранью встают три
   боковых треугольника. Это простейший случай того, что делает «E» в
   редакторах: новая геометрия не рвётся, обход сохраняется.

   Возвращает новый меш и индексы новых вершин, чтобы редактор мог сразу
   продолжить тянуть именно их. */
export function extrudeFace(mesh, tri, distance = 0.4, { normal = null } = {}) {
  if (tri < 0 || tri * 3 >= mesh.indices.length) throw new Error('Грань не найдена');
  const positions = mesh.positions.slice();
  const indices = mesh.indices.slice();
  const t = tri * 3;
  const [i0, i1, i2] = [indices[t], indices[t + 1], indices[t + 2]];
  const nrm = normal ? normalize(normal) : triangleNormal(positions, indices, tri);
  const shift = vecScale(nrm, distance);

  const top = [i0, i1, i2].map((src) => {
    const idx = positions.length / 3;
    positions.push(...vecAdd(vertexAt(positions, src), shift));
    return idx;
  });

  // Верхняя грань — двойники в том же порядке обхода: нормаль смотрит туда же.
  indices[t] = top[0];
  indices[t + 1] = top[1];
  indices[t + 2] = top[2];

  // Боковые стенки. Порядок ребра разворачиваем, чтобы нормали смотрели
  // наружу так же, как у верхней грани.
  const pairs = [[i0, i1], [i1, i2], [i2, i0]];
  for (let k = 0; k < 3; k++) {
    const [a, b] = pairs[k];
    const A = top[k];
    const B = top[(k + 1) % 3];
    indices.push(a, b, B, a, B, A);
  }
  return { mesh: { ...mesh, positions, indices }, top, normal: nrm };
}

/* ---------- K: нож — разрезать тело плоскостью ---------- */

/* Нож режет каждое ребро, которое плоскость пересекает, и ставит в
   месте разреза новую вершину. Треугольник, у которого вершины оказались
   по разные стороны, делится на части по числу рёбер разреза.

   Это не булева операция «отрезать и выкинуть», а именно разрез: обе
   половины остаются в меше, но между ними появляются новые вершины и
   рёбра. Так ведёт себя «K» в редакторах до нажатия Enter. */
export function knifeCut(mesh, plane, { epsilon = 1e-6 } = {}) {
  const n = normalize(plane.normal || [0, 1, 0]);
  const d = plane.offset == null ? 0 : plane.offset;
  const signed = (p) => dot(n, p) - d;

  const positions = mesh.positions.slice();
  const vertCount = mesh.positions.length / 3;
  // Расстояния считаем по исходным координатам: точки, добавленные прошлой
  // гранью, лежат ровно на плоскости, и по ним нельзя понять, с какой
  // стороны начиналось ребро.
  const initial = mesh.positions.slice();
  const distOf = (v) => signed(v < vertCount
    ? [initial[v * 3], initial[v * 3 + 1], initial[v * 3 + 2]]
    : vertexAt(positions, v));

  const cache = new Map();
  const isNew = new Set();

  /* Точка разреза на ребре. Одна и та же точка нужна обеим граням, которые
     делят это ребро, — иначе тела разойдутся щелью. Поэтому кэш по ребру. */
  function splitEdge(a, b) {
    const key = a < b ? `${a}:${b}` : `${b}:${a}`;
    if (cache.has(key)) return cache.get(key);
    const da = distOf(a);
    const db = distOf(b);
    const t = da / (da - db);
    const pa = vertexAt(positions, a);
    const pb = vertexAt(positions, b);
    const idx = positions.length / 3;
    positions.push(
      pa[0] + (pb[0] - pa[0]) * t,
      pa[1] + (pb[1] - pa[1]) * t,
      pa[2] + (pb[2] - pa[2]) * t,
    );
    // Досылаем точку ровно на плоскость: иначе она попадёт «чуть выше» и
    // следующая грань решит, что ребро не пересечено.
    const p = vertexAt(positions, idx);
    const err = signed(p);
    setVertex(positions, idx, [p[0] - n[0] * err, p[1] - n[1] * err, p[2] - n[2] * err]);
    cache.set(key, idx);
    isNew.add(idx);
    return idx;
  }

  const area = (a, b, c) => {
    const pa = vertexAt(positions, a), pb = vertexAt(positions, b), pc = vertexAt(positions, c);
    return length(cross(vecSub(pb, pa), vecSub(pc, pa))) / 2;
  };

  const indices = [];
  let cuts = 0;

  for (let t = 0; t < mesh.indices.length; t += 3) {
    const tri = [mesh.indices[t], mesh.indices[t + 1], mesh.indices[t + 2]];
    const dist = tri.map(distOf);
    const above = dist.some((v) => v > epsilon);
    const below = dist.some((v) => v < -epsilon);
    if (!above || !below) { indices.push(...tri); continue; }

    /* Контур грани с точками разреза по порядку обхода. Треугольник
       выпуклый, точки стоят на его сторонах, поэтому контур остаётся
       выпуклым и его можно разбить веером — без ear clipping. */
    const loop = [];
    for (let k = 0; k < 3; k++) {
      const a = tri[k];
      const b = tri[(k + 1) % 3];
      const da = dist[k];
      const db = dist[(k + 1) % 3];
      loop.push(a);
      if (Math.abs(da) <= epsilon) continue;      // вершина уже на плоскости
      if (Math.abs(db) <= epsilon) continue;      // соседняя вершина там же
      if ((da > 0) === (db > 0)) continue;        // ребро целиком с одной стороны
      loop.push(splitEdge(a, b));
      cuts++;
    }

    // Склеиваем подряд идущие одинаковые индексы (в том числе через край).
    const clean = [];
    for (const v of loop) if (clean[clean.length - 1] !== v) clean.push(v);
    while (clean.length > 2 && clean[0] === clean[clean.length - 1]) clean.pop();

    if (clean.length < 3) { indices.push(...tri); continue; }

    /* Веер из первой вершины тут не годится: линия разреза может не
       проходить через неё, и тогда куски «перепрыгнут» через нож.
       Поэтому делим контур по двум точкам разреза на две цепочки и
       триангулируем каждую отдельно. Треугольник выпуклый, точки стоят
       на его сторонах, поэтому цепочки тоже выпуклые — веер законен. */
    const cutsInLoop = clean.map((v, i) => (isNew.has(v) ? i : -1)).filter((i) => i >= 0);
    if (cutsInLoop.length === 2) {
      const [i, j] = cutsInLoop;
      const chainA = [];
      for (let k = i; ; k = (k + 1) % clean.length) {
        chainA.push(clean[k]);
        if (k === j) break;
      }
      const chainB = [];
      for (let k = j; ; k = (k + 1) % clean.length) {
        chainB.push(clean[k]);
        if (k === i) break;
      }
      for (const chain of [chainA, chainB]) {
        for (let k = 1; k + 1 < chain.length; k++) {
          const [A, B, C] = [chain[0], chain[k], chain[k + 1]];
          if (area(A, B, C) < 1e-12) continue;
          indices.push(A, B, C);
        }
      }
      continue;
    }
    for (let k = 1; k + 1 < clean.length; k++) {
      const [A, B, C] = [clean[0], clean[k], clean[k + 1]];
      if (area(A, B, C) < 1e-12) continue;
      indices.push(A, B, C);
    }
  }

  return { mesh: { ...mesh, positions, indices }, cuts, newVerts: [...isNew] };
}

/* ---------- M: склейка близких вершин ---------- */

/* Слияние по расстоянию: вершины ближе порога становятся одной. Это «M»
   в редакторах — убирает щели и лишние вершины на стыке двух тел. */
export function mergeByDistance(mesh, threshold = 1e-4) {
  const positions = [...mesh.positions];
  const remap = new Int32Array(positions.length / 3).fill(-1);
  const out = [];
  const buckets = new Map();
  const cell = Math.max(threshold, 1e-6);
  const key = (p) => `${Math.round(p[0] / cell)}:${Math.round(p[1] / cell)}:${Math.round(p[2] / cell)}`;

  for (let i = 0; i < positions.length / 3; i++) {
    const p = vertexAt(positions, i);
    let found = -1;
    const cx = Math.round(p[0] / cell), cy = Math.round(p[1] / cell), cz = Math.round(p[2] / cell);
    for (let dx = -1; dx <= 1 && found < 0; dx++) {
      for (let dy = -1; dy <= 1 && found < 0; dy++) {
        for (let dz = -1; dz <= 1 && found < 0; dz++) {
          const list = buckets.get(`${cx + dx}:${cy + dy}:${cz + dz}`);
          if (!list) continue;
          for (const j of list) {
            if (length(vecSub(vertexAt(out, j), p)) <= threshold) { found = j; break; }
          }
        }
      }
    }
    if (found < 0) {
      found = out.length / 3;
      out.push(p[0], p[1], p[2]);
      const k = key(p);
      if (!buckets.has(k)) buckets.set(k, []);
      buckets.get(k).push(found);
    }
    remap[i] = found;
  }

  const indices = [];
  let removed = 0;
  for (let t = 0; t < mesh.indices.length; t += 3) {
    const a = remap[mesh.indices[t]];
    const b = remap[mesh.indices[t + 1]];
    const c = remap[mesh.indices[t + 2]];
    // Вырожденные треугольники после склейки выбрасываем: у них два
    // индекса совпали, и они всё равно не рисуются.
    if (a === b || b === c || a === c) { removed++; continue; }
    indices.push(a, b, c);
  }
  return { mesh: { positions: out, indices }, merged: positions.length / 3 - out.length / 3, removed };
}

/* ---------- O: пропорциональное редактирование ---------- */

/* Тянем одну вершину, а соседние подхватываются с затуханием. Вес —
   гладкое ядро (1 - (d/r)²)², как в редакторах при включённом «O».
   Так сфера превращается в каплю, а не в мятый шарик. */
export function proportionalMove(mesh, vertex, delta, radius = 0.6) {
  const center = vertexAt(mesh.positions, vertex);
  const positions = mesh.positions.slice();
  const n = positions.length / 3;
  let affected = 0;
  for (let i = 0; i < n; i++) {
    const p = vertexAt(positions, i);
    const d = length(vecSub(p, center));
    if (d > radius) continue;
    const x = d / radius;
    const w = (1 - x * x) * (1 - x * x);
    if (w <= 0) continue;
    setVertex(positions, i, [
      p[0] + delta[0] * w,
      p[1] + delta[1] * w,
      p[2] + delta[2] * w,
    ]);
    if (i !== vertex) affected++;
  }
  return { mesh: { ...mesh, positions }, affected };
}

/* ---------- статистика правки ---------- */

export function editStats(mesh) {
  const positions = mesh.positions;
  let minX = Infinity, minY = Infinity, minZ = Infinity;
  let maxX = -Infinity, maxY = -Infinity, maxZ = -Infinity;
  for (let i = 0; i < positions.length; i += 3) {
    minX = Math.min(minX, positions[i]); maxX = Math.max(maxX, positions[i]);
    minY = Math.min(minY, positions[i + 1]); maxY = Math.max(maxY, positions[i + 1]);
    minZ = Math.min(minZ, positions[i + 2]); maxZ = Math.max(maxZ, positions[i + 2]);
  }
  return {
    verts: positions.length / 3,
    tris: mesh.indices.length / 3,
    bounds: positions.length ? { minX, minY, minZ, maxX, maxY, maxZ } : null,
  };
}

/* ---------- ось и поворот для плоских выделений ---------- */

/* У листа (плоскость, дверь, стекло) поворот вокруг вертикали только
   выворачивает его ребром. Поэтому лучшая ось — нормаль выделения: у
   плоскости она совпадает с нормалью листа, и «R» крутит лист в его же
   плоскости, как поворот ручки. У объёмного выделения нормаль вырождена,
   и ось остаётся вертикальной. */
export function bestFitNormal(positions, verts = null) {
  const list = verts || Array.from({ length: positions.length / 3 }, (_, i) => i);
  if (list.length < 3) return [0, 1, 0];
  // Ковариационная матрица и её наименьшее собственное направление —
  // это нормаль плоскости, в которой лежат точки.
  let cx = 0, cy = 0, cz = 0;
  for (const v of list) {
    cx += positions[v * 3]; cy += positions[v * 3 + 1]; cz += positions[v * 3 + 2];
  }
  cx /= list.length; cy /= list.length; cz /= list.length;
  let xx = 0, xy = 0, xz = 0, yy = 0, yz = 0, zz = 0;
  for (const v of list) {
    const dx = positions[v * 3] - cx;
    const dy = positions[v * 3 + 1] - cy;
    const dz = positions[v * 3 + 2] - cz;
    xx += dx * dx; xy += dx * dy; xz += dx * dz;
    yy += dy * dy; yz += dy * dz; zz += dz * dz;
  }
  const n = list.length;
  xx /= n; xy /= n; xz /= n; yy /= n; yz /= n; zz /= n;
  // Нормаль через векторное произведение двух самых длинных направлений
  // рассеяния: для плоского выделения она совпадёт с нормалью листа.
  const axes = [
    [xx, xy, xz],
    [xy, yy, yz],
    [xz, yz, zz],
  ];
  const lens = axes.map(length);
  const order = [0, 1, 2].sort((a, b) => lens[b] - lens[a]);
  const nrm = cross(axes[order[0]], axes[order[1]]);
  const l = length(nrm);
  if (l < 1e-9) return [0, 1, 0];
  return [nrm[0] / l, nrm[1] / l, nrm[2] / l];
}

/* Ось и признак плоского выделения. У листа ось — его нормаль: поворот
   тогда крутит лист в его же плоскости, а не выворачивает ребром.
   У объёмного выделения любая «нормаль» условна, поэтому остаёмся на
   вертикали — это привычный поворот вокруг мировой оси. */
export function rotationAxis(positions, verts) {
  const n = bestFitNormal(positions, verts);
  const flat = Math.abs(dot(n, [0, 1, 0])) > 0.8;
  return { axis: n, flat };
}
