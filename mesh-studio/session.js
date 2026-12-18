/* ============================================================
   MESH STUDIO — сессия правки (mesh-studio/session.js)

   Пока модель правится, у неё две версии: base — какой меш пришёл из
   движка, и arrays — какой получается сейчас. Каждое движение мыши
   считается ОТ base, а не от предыдущего кадра. Иначе за десять кадров
   перетаскивания вершина уезжает в десять раз дальше, а «отменить
   движение» становится невозможно.

   Здесь нет ни DOM, ни движка: на вход — числа (смещение мыши в пикселях,
   масштаб кадра), на выход — новые массивы. Поэтому сессию можно проверить
   в Node и она одинаково работает в браузере.
   ============================================================ */

import {
  moveVertices, rotateVertices, scaleVertices, extrudeFace, knifeCut,
  mergeByDistance, proportionalMove, faceSelection, allVertices,
  triangleNormal, rotationAxis, vecAdd, vecScale, normalize, dot, cross,
  pickTriangle, nearestVertex,
} from './edit.js';

/* Новая сессия правки: выделения нет, инструмент — рамка. */
export function createSession(arrays) {
  return {
    base: { positions: arrays.positions.slice(), indices: arrays.indices.slice() },
    arrays: { positions: arrays.positions.slice(), indices: arrays.indices.slice() },
    verts: [],
    tri: null,
    tool: 'select',
    touched: false,
  };
}

/* Модель снова возвращается к тому, что пришло из движка (Esc, отмена
   перетаскивания). */
export function resetSession(session) {
  return {
    ...session,
    arrays: { positions: session.base.positions.slice(), indices: session.base.indices.slice() },
    verts: [],
    tri: null,
    touched: false,
  };
}

/* Отметить одну вершину. add=true — добавить к выделению (Shift). */
export function selectVertex(session, index, { add = false } = {}) {
  if (index == null || index < 0 || index * 3 >= session.arrays.positions.length) return session;
  const has = session.verts.includes(index);
  let verts;
  if (add) verts = has ? session.verts.filter((v) => v !== index) : [...session.verts, index];
  else verts = [index];
  return { ...session, verts, tri: null };
}

/* Отметить грань: удобно, когда целишься мышью в поверхность. */
export function selectFace(session, tri) {
  if (tri == null || tri < 0 || tri * 3 >= session.arrays.indices.length) return session;
  return { ...session, tri, verts: faceSelection(session.arrays.indices, tri) };
}

export function selectAll(session) {
  return { ...session, verts: allVertices(session.arrays), tri: null };
}

export function clearSelection(session) {
  return { ...session, verts: [], tri: null };
}

/* Какие вершины реально двинутся: выделенные, иначе вершины выбранной
   грани, иначе все. Так «R» без выделения крутит всю модель, как в
   редакторах при пустом выделении. */
export function activeVerts(session) {
  if (session.verts.length) return session.verts;
  if (session.tri != null) return faceSelection(session.arrays.indices, session.tri);
  return allVertices(session.arrays);
}

export function selectionInfo(session) {
  return {
    verts: session.verts.length,
    tris: session.arrays.indices.length / 3,
    tri: session.tri,
    selected: activeVerts(session).length,
    touched: session.touched,
  };
}

/* ---------- перетаскивание ---------- */

/* Сколько мировых единиц приходится на пиксель экрана на глубине depth.
   Берём из той же перспективы, что у движка: иначе вершина убегает от
   курсора тем сильнее, чем дальше камера. */
export function pixelToWorld(size, fovDeg, depth) {
  const f = 1 / Math.tan(((fovDeg || 60) * Math.PI) / 360);
  return (2 * Math.max(0.01, depth)) / (f * Math.max(1, size.height));
}

/* Применить движение мыши к сессии.

   Смещение dx/dy здесь — НАКОПЛЕННОЕ за весь жест, а не приращение с
   прошлого кадра. Тогда повторный вызов с теми же числами даёт тот же
   результат (жест идемпотентен), а «отменить перетаскивание» — это просто
   сброс сессии. Приращения складывает интерфейс, здесь их складывать
   нельзя: иначе вершина уезжает вдвое дальше за два кадра. */
export function dragTransform(session, {
  kind = 'move',
  dx = 0,
  dy = 0,
  perPixel = 0.01,
  axisRight = [1, 0, 0],
  axisUp = [0, 1, 0],
  viewAxis = [0, 0, 1],
  proportional = false,
  radius = 0.6,
  snap = 0,
} = {}) {
  // Вершины берём из base: после выдавливания или ножа индексов больше,
  // чем было, и «выделить всё» уже не совпадёт с исходным набором.
  const verts = activeVerts(session).filter((v) => v * 3 < session.base.positions.length);
  if (!verts.length) return session;

  // Округление до шага — привычная «привязка» при перетаскивании.
  const q = (v) => (snap > 0 ? Math.round(v / snap) * snap : v);

  // Всё считаем от base: сессия хранит, из чего пришёл меш, а какие
  // координаты получаются при текущем жесте.
  const base = { positions: session.base.positions, indices: session.base.indices };

  if (kind === 'move') {
    const right = normalize(axisRight);
    const up = normalize(axisUp);
    const delta = vecAdd(
      vecScale(right, q(dx * perPixel)),
      vecScale(up, q(-dy * perPixel)),
    );
    if (proportional && verts.length === 1) {
      const res = proportionalMove({ ...base }, verts[0], delta, radius);
      return { ...session, arrays: res.mesh, touched: true };
    }
    return { ...session, arrays: moveVertices(base, verts, delta), touched: true };
  }

  if (kind === 'rotate') {
    const { axis, flat } = rotationAxis(base.positions, verts);
    // У плоского выделения ось — его нормаль: лист крутится в своей
    // плоскости. У объёмного — ось взгляда, как «R» в редакторах.
    const useAxis = flat ? axis : normalize(viewAxis);
    return {
      ...session,
      arrays: rotateVertices(base, verts, dx * 0.01, useAxis),
      touched: true,
    };
  }

  if (kind === 'scale') {
    const factor = Math.max(0.05, 1 + dx * 0.005);
    return {
      ...session,
      arrays: scaleVertices(base, verts, factor),
      touched: true,
    };
  }

  if (kind === 'extrude') {
    // Выдавливаем всегда от base: иначе каждое движение мыши добавляло бы
    // новый слой геометрии поверх предыдущего.
    const tri = session.tri != null ? session.tri : nearestTriOfVerts(session);
    if (tri == null) return session;
    const base = { positions: session.base.positions, indices: session.base.indices };
    const distance = Math.max(0, -dy * perPixel);
    const res = extrudeFace(base, tri, distance);
    return { ...session, arrays: res.mesh, verts: res.top, touched: true };
  }

  return session;
}

/* Если пользователь выделил вершины, а не грань, для выдавливания берём
   грань, которая на этих вершинах стоит. */
function nearestTriOfVerts(session) {
  const { indices } = session.arrays;
  const set = new Set(activeVerts(session));
  for (let t = 0; t < indices.length; t += 3) {
    if (set.has(indices[t]) && set.has(indices[t + 1]) && set.has(indices[t + 2])) return t / 3;
  }
  return null;
}

/* ---------- нож ---------- */

/* Плоскость разреза: нормаль — та мировая ось, на которую сильнее всего
   смотрит камера, точка — куда попал клик. Так нож всегда режет «перед
   собой», и результат предсказуем без второй мышиной оси. */
export function knifePlane(point, viewDirection) {
  const d = normalize(viewDirection || [0, 0, 1]);
  const abs = d.map(Math.abs);
  const axis = abs[0] >= abs[1] && abs[0] >= abs[2] ? 0 : (abs[1] >= abs[2] ? 1 : 2);
  const normal = [0, 0, 0];
  normal[axis] = d[axis] >= 0 ? 1 : -1;
  return { normal, offset: dot(normal, point) };
}

export function applyKnife(session, { point, viewDirection, epsilon = 1e-6 }) {
  const plane = knifePlane(point, viewDirection);
  const res = knifeCut(session.arrays, plane, { epsilon });
  return {
    session: { ...session, arrays: res.mesh, verts: res.newVerts.slice(), tri: null, touched: res.cuts > 0 },
    cuts: res.cuts,
    plane,
  };
}

/* ---------- склейка ---------- */

/* «M» — слить вершины ближе порога. По умолчанию порог крошечный: он
   убирает настоящие дубликаты на швах, но не склеивает соседние вершины
   гладкой сферы. */
export function applyMerge(session, threshold = 1e-4) {
  const res = mergeByDistance(session.arrays, threshold);
  return {
    session: { ...session, arrays: res.mesh, verts: [], tri: null, touched: res.merged > 0 || res.removed > 0 },
    merged: res.merged,
    removed: res.removed,
  };
}

/* ---------- выбор мышью ---------- */

/* То, чем пользуется интерфейс при выборе мышью: так ему достаточно
   одного импорта из session.js, а не двух. */
export { pickTriangle, nearestVertex, triangleNormal };

/* Уплотняем сетку без изменения силуэта; общие рёбра имеют общую вершину. */
export function subdivideForClay(mesh, levels = 1) {
  let positions = Array.from(mesh.positions), indices = Array.from(mesh.indices);
  for (let level = 0; level < levels; level++) {
    const points = [], remap = [], welded = new Map();
    for (let i = 0; i < positions.length; i += 3) {
      const key = positions.slice(i, i + 3).map(n => Math.round(n * 1e6)).join(',');
      if (!welded.has(key)) { welded.set(key, points.length / 3); points.push(...positions.slice(i, i + 3)); }
      remap.push(welded.get(key));
    }
    const edges = new Map(), next = [];
    function midpoint(a, b) {
      const key = a < b ? `${a}:${b}` : `${b}:${a}`;
      if (!edges.has(key)) {
        const i = points.length / 3;
        points.push((points[a*3]+points[b*3])/2, (points[a*3+1]+points[b*3+1])/2, (points[a*3+2]+points[b*3+2])/2);
        edges.set(key, i);
      }
      return edges.get(key);
    }
    for (let i = 0; i < indices.length; i += 3) {
      const a = remap[indices[i]], b = remap[indices[i+1]], c = remap[indices[i+2]];
      const ab = midpoint(a,b), bc = midpoint(b,c), ca = midpoint(c,a);
      next.push(a,ab,ca, ab,b,bc, ca,bc,c, ab,bc,ca);
    }
    positions = points; indices = next;
  }
  return { positions, indices };
}
