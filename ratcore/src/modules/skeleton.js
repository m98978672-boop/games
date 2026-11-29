// RatCore Module [anim] — Скелеты из мешей, веса вершин и анимация по костям
// ------------------------------------------------------------
// Зачем отдельный файл: в `anim.js` были только 2-костная IK, скалярные клипы
// и цепь Verlet. Персонажа из этого не собрать — нечем двигать части модели.
//
// Что здесь:
//   1. `rigFromMesh()` — строит скелет ПРЯМО ИЗ МЕША, без ручной разметки.
//      Кости нарезаются по длинной оси модели (голова/торс/ноги или ствол/ветви),
//      каждая вершина получает веса к ближайшим костям (2 веса, сумма = 1).
//   2. `Rig` — кости, иерархия, bind-позы, веса; правка весов вручную.
//   3. Клипы по костям: каналы «кость + поворот/смещение/масштаб» с
//      линейной и сглаженной (ease) интерполяцией.
//   4. `skin()` — пересчёт вершин под позу (линейное смешивание матриц).
//
// Всё считается на CPU, без внешних зависимостей и без сети: движок обязан
// работать с file:// и в Node 22.
//
// Соглашения осей — как в остальном движке: (x, y) — план, h — высота.

import { RatCoreError } from '../core/seal.js';

const EPS = 1e-6;

function toVec3(v, fallback = [0, 0, 0]) {
  if (Array.isArray(v) && v.length >= 3) return [Number(v[0]), Number(v[1]), Number(v[2])];
  if (v && typeof v === 'object') return [Number(v.x || 0), Number(v.y || 0), Number(v.h || v.z || 0)];
  return [...fallback];
}

function dist3(a, b) {
  return Math.hypot(a[0] - b[0], a[1] - b[1], a[2] - b[2]);
}

// Поворот вектора вокруг оси Y (план) и X (наклон) — позы костей задаются ими.
function rotAxis(v, axis, angleRad) {
  const c = Math.cos(angleRad);
  const s = Math.sin(angleRad);
  const [x, y, h] = v;
  if (axis === 'h' || axis === 'y') return [x * c + y * s, -x * s + y * c, h];
  if (axis === 'x') return [x, y * c - h * s, y * s + h * c];
  return [x * c - h * s, y, x * s + h * c];
}

function matMulPoint(m, p) {
  // m — матрица 3x3 построчно
  return [
    m[0][0] * p[0] + m[0][1] * p[1] + m[0][2] * p[2],
    m[1][0] * p[0] + m[1][1] * p[1] + m[1][2] * p[2],
    m[2][0] * p[0] + m[2][1] * p[1] + m[2][2] * p[2],
  ];
}

function eulerMatrix(rx = 0, ry = 0, rz = 0) {
  const cx = Math.cos(rx), sx = Math.sin(rx);
  const cy = Math.cos(ry), sy = Math.sin(ry);
  const cz = Math.cos(rz), sz = Math.sin(rz);
  return [
    [cy * cz, cy * sz, -sy],
    [sx * sy * cz - cx * sz, sx * sy * sz + cx * cz, sx * cy],
    [cx * sy * cz + sx * sz, cx * sy * sz - sx * cz, cx * cy],
  ];
}

export const RIG_UP_AXIS_VERSION = 1;

// ---------------------------------------------------------------------------
// Rig — скелет: кости, иерархия, bind-позы, веса
// ---------------------------------------------------------------------------
export class Rig {
  constructor({ id = 'rig', source = 'mesh' } = {}) {
    this.id = String(id);
    this.source = source;
    this.bones = new Map();     // boneId -> { id, parent, head, tail, bindDir, length }
    this.order = [];            // порядок создания: родители раньше детей
    this.weights = [];          // [{ vertex, pairs: [{ bone, w }, ...] }]
    this.version = 1;
  }

  addBone({ id, parent = null, head = [0, 0, 0], tail = [0, 0, 1] } = {}) {
    if (!id) throw new RatCoreError('RC-104', 'Кость без id', 'Передай id: "spine".');
    if (parent && !this.bones.has(parent)) {
      throw new RatCoreError('RC-104', `Родитель "${parent}" не найден`, 'Сначала добавь родительскую кость.');
    }
    const h = toVec3(head);
    const t = toVec3(tail);
    const dir = [t[0] - h[0], t[1] - h[1], t[2] - h[2]];
    const length = Math.max(EPS, Math.hypot(...dir));
    const bone = {
      id: String(id), parent: parent ? String(parent) : null,
      head: h, tail: t, length,
      bindDir: [dir[0] / length, dir[1] / length, dir[2] / length],
    };
    this.bones.set(bone.id, bone);
    this.order.push(bone.id);
    return { ...bone };
  }

  boneList() {
    return this.order.map((id) => ({ ...this.bones.get(id) }));
  }

  // Ручная установка весов: vertex -> [{ bone, w }]
  setWeight(vertex, pairs) {
    const clean = (pairs || [])
      .filter((p) => p && this.bones.has(p.bone))
      .map((p) => ({ bone: String(p.bone), w: Math.max(0, Number(p.w) || 0) }))
      .sort((a, b) => b.w - a.w)
      .slice(0, 4);
    const sum = clean.reduce((acc, p) => acc + p.w, 0);
    if (!clean.length || sum <= EPS) {
      throw new RatCoreError('RC-104', 'Веса вершины пусты', 'Укажи хотя бы одну кость с весом > 0.');
    }
    this.weights[vertex] = { vertex, pairs: clean.map((p) => ({ bone: p.bone, w: p.w / sum })) };
    return this.weights[vertex];
  }

  weightOf(vertex) {
    return this.weights[vertex] || null;
  }

  stats() {
    let maxPairs = 0;
    let weighted = 0;
    for (const w of this.weights) {
      if (!w) continue;
      weighted += 1;
      maxPairs = Math.max(maxPairs, w.pairs.length);
    }
    return { id: this.id, bones: this.bones.size, vertices: this.weights.length, weighted, maxPairsPerVertex: maxPairs };
  }
}

// Скелет узнаём по устройству (кости + веса), а не по имени класса:
// так он работает и в бандле, и в воркере, и в копии модуля.
export function isRig(value) {
  return Boolean(value)
    && typeof value === 'object'
    && value.bones && typeof value.bones.has === 'function'
    && Array.isArray(value.weights)
    && Array.isArray(value.order);
}

// ---------------------------------------------------------------------------
// Построение скелета из меша
// ---------------------------------------------------------------------------
// Раскладка по умолчанию: цепочка костей вдоль самой длинной оси модели.
// Это «гуманоидная» схема: голова → шея → торс → бёдра → ноги, а для
// вертикальных объектов (дерево, фонарь) — ствол → ветви.
export function rigFromMesh(buffers, {
  id = 'rig-from-mesh',
  layout = 'chain',          // 'chain' (зверь, дерево, фонарь) | 'biped' (руки-ноги)
  boneCount = 4,
  maxWeightsPerVertex = 2,
  falloff = 1.6,
} = {}) {
  const positions = buffers && buffers.positions;
  if (!positions || !positions.length) {
    throw new RatCoreError('RC-101', 'Для скелета нужен меш с позициями', 'Собери меш через tools.build.primitive и передай его buffers.');
  }
  const n = positions.length / 3;
  if (n < 8) {
    throw new RatCoreError('RC-201', `Слишком мало вершин для скелета: ${n}`, 'Собери модель хотя бы из 8 вершин.');
  }

  // Габариты и выбор главной оси
  let min = [Infinity, Infinity, Infinity];
  let max = [-Infinity, -Infinity, -Infinity];
  for (let i = 0; i < n; i++) {
    for (let k = 0; k < 3; k++) {
      const v = positions[i * 3 + k];
      if (v < min[k]) min[k] = v;
      if (v > max[k]) max[k] = v;
    }
  }
  const extent = [max[0] - min[0], max[1] - min[1], max[2] - min[2]];
  let axis = 0;
  if (extent[1] > extent[axis]) axis = 1;
  if (extent[2] > extent[axis]) axis = 2;

  const count = Math.max(2, Math.min(16, Number(boneCount) | 0 || 4));
  const start = min[axis];
  const span = Math.max(EPS, extent[axis]);
  const center = [0, 0, 0];
  for (let k = 0; k < 3; k++) center[k] = (min[k] + max[k]) * 0.5;

  const rig = new Rig({ id, source: 'mesh' });

  // Скелет гуманоидного типа: позвоночник вдоль высоты, две ноги и две руки.
  // Для зверей и деревьев такая раскладка не нужна — там цепочка.
  if (layout === 'biped') {
    rig.__positions = positions;
    return rigBiped(rig, { min, max, center, extent, maxWeightsPerVertex, falloff });
  }

  const step = span / count;
  const chain = [];
  for (let i = 0; i < count; i++) {
    const head = [...center];
    const tail = [...center];
    head[axis] = start + step * i;
    tail[axis] = start + step * (i + 1);
    const boneId = i === 0 ? 'root' : `bone_${i}`;
    rig.addBone({ id: boneId, parent: i === 0 ? null : chain[i - 1], head, tail });
    chain.push(boneId);
  }

  // Веса: два ближайших отрезка кости, обратно пропорционально расстоянию.
  // Это дешёвая и предсказуемая альтернатива heat-diffusion: для процедурных
  // мешей разница в картинке мала, а считается за один проход.
  const maxW = Math.max(1, Math.min(4, Number(maxWeightsPerVertex) | 0 || 2));
  const f = Math.max(0.1, Number(falloff) || 1.6);
  const segDist = (p, a, b) => {
    const ab = [b[0] - a[0], b[1] - a[1], b[2] - a[2]];
    const ap = [p[0] - a[0], p[1] - a[1], p[2] - a[2]];
    const len2 = ab[0] * ab[0] + ab[1] * ab[1] + ab[2] * ab[2] || EPS;
    let t = (ap[0] * ab[0] + ap[1] * ab[1] + ap[2] * ab[2]) / len2;
    t = Math.max(0, Math.min(1, t));
    return dist3(p, [a[0] + ab[0] * t, a[1] + ab[1] * t, a[2] + ab[2] * t]);
  };

  for (let i = 0; i < n; i++) {
    const p = [positions[i * 3], positions[i * 3 + 1], positions[i * 3 + 2]];
    const scored = chain.map((boneId) => {
      const b = rig.bones.get(boneId);
      const d = segDist(p, b.head, b.tail);
      return { bone: boneId, d };
    }).sort((x, y) => x.d - y.d);

    const picked = scored.slice(0, maxW);
    const raw = picked.map((s) => ({ bone: s.bone, w: 1 / Math.pow(Math.max(EPS, s.d), f) }));
    const sum = raw.reduce((acc, r) => acc + r.w, 0) || 1;
    rig.weights[i] = { vertex: i, pairs: raw.map((r) => ({ bone: r.bone, w: r.w / sum })) };
  }

  return rig;
}


// ---------------------------------------------------------------------------
// Раскладка «гуманоид»: таз, позвоночник, две ноги, две руки
// ---------------------------------------------------------------------------
// Соглашения движка: ось высоты — Y (внутри это h), план — X и Z.
// Модель стоит от minY (ступни) до maxY (макушка).
function rigBiped(rig, { min, max, center, extent, maxWeightsPerVertex, falloff }) {
  const yBot = min[1];
  const yTop = max[1];
  const height = Math.max(EPS, yTop - yBot);
  const legTop = yBot + height * 0.45;      // таз чуть ниже середины
  const chest = yBot + height * 0.72;       // грудь
  const hipY = yBot + height * 0.48;
  const shoulderY = yBot + height * 0.80;
  const hipHalf = Math.max(0.02, extent[0] * 0.22);   // где стоят ноги по X
  const shoulderHalf = Math.max(0.02, extent[0] * 0.38);
  const armY = yBot + height * 0.40;        // кисти на уровне бёдер
  const cx = center[0];
  const cz = center[2];

  // Позвоночник: таз -> грудь -> шея
  rig.addBone({ id: 'hips', parent: null, head: [cx, hipY, cz], tail: [cx, chest, cz] });
  rig.addBone({ id: 'spine', parent: 'hips', head: [cx, chest, cz], tail: [cx, shoulderY, cz] });
  rig.addBone({ id: 'head', parent: 'spine', head: [cx, shoulderY, cz], tail: [cx, yTop, cz] });

  // Ноги: бедро -> колено -> ступня
  for (const side of [-1, 1]) {
    const x = cx + side * hipHalf;
    const kneeY = yBot + height * 0.24;
    const ankleY = yBot + height * 0.06;
    const name = side < 0 ? 'legL' : 'legR';
    rig.addBone({ id: `${name}_upper`, parent: 'hips', head: [x, hipY, cz], tail: [x, kneeY, cz] });
    rig.addBone({ id: `${name}_lower`, parent: `${name}_upper`, head: [x, kneeY, cz], tail: [x, ankleY, cz] });
    rig.addBone({ id: `${name}_foot`, parent: `${name}_lower`, head: [x, ankleY, cz], tail: [x, yBot, cz + Math.max(0.02, extent[2] * 0.15)] });
  }

  // Руки: плечо -> локоть -> кисть
  for (const side of [-1, 1]) {
    const x = cx + side * shoulderHalf;
    const elbowY = yBot + height * 0.62;
    const name = side < 0 ? 'armL' : 'armR';
    rig.addBone({ id: `${name}_upper`, parent: 'spine', head: [x, shoulderY, cz], tail: [x, elbowY, cz] });
    rig.addBone({ id: `${name}_lower`, parent: `${name}_upper`, head: [x, elbowY, cz], tail: [x, armY, cz] });
    rig.addBone({ id: `${name}_hand`, parent: `${name}_lower`, head: [x, armY, cz], tail: [x, armY - height * 0.08, cz] });
  }

  // Веса: та же идея, что и в цепочке, но с привязкой к стороне.
  // Вершина слева от оси не должна тянуться к правой руке — иначе
  // при поднятии руки модель рвётся по шву.
  const n = rig.weights.length || 0;
  const maxW = Math.max(1, Math.min(4, Number(maxWeightsPerVertex) | 0 || 2));
  const f = Math.max(0.1, Number(falloff) || 1.6);
  const positions = rig.__positions;
  const segDist = (p, a, b) => {
    const ab = [b[0] - a[0], b[1] - a[1], b[2] - a[2]];
    const ap = [p[0] - a[0], p[1] - a[1], p[2] - a[2]];
    const len2 = ab[0] * ab[0] + ab[1] * ab[1] + ab[2] * ab[2] || EPS;
    let t = (ap[0] * ab[0] + ap[1] * ab[1] + ap[2] * ab[2]) / len2;
    t = Math.max(0, Math.min(1, t));
    return dist3(p, [a[0] + ab[0] * t, a[1] + ab[1] * t, a[2] + ab[2] * t]);
  };

  for (let i = 0; i < positions.length / 3; i++) {
    const p = [positions[i * 3], positions[i * 3 + 1], positions[i * 3 + 2]];
    const side = p[0] < cx ? 'L' : 'R';
    const scored = rig.order.map((boneId) => {
      const b = rig.bones.get(boneId);
      let d = segDist(p, b.head, b.tail);
      // Штраф за «чужую» сторону: левая рука/нога не тянет правые вершины
      if (boneId.endsWith('L') || boneId.includes('L_')) { if (side === 'R') d *= 4; }
      if (boneId.endsWith('R') || boneId.includes('R_')) { if (side === 'L') d *= 4; }
      return { bone: boneId, d };
    }).sort((a, b) => a.d - b.d);
    const picked = scored.slice(0, maxW);
    const raw = picked.map((s) => ({ bone: s.bone, w: 1 / Math.pow(Math.max(EPS, s.d), f) }));
    const sum = raw.reduce((acc, r) => acc + r.w, 0) || 1;
    rig.weights[i] = { vertex: i, pairs: raw.map((r) => ({ bone: r.bone, w: r.w / sum })) };
  }
  void n; void legTop;
  return rig;
}

// ---------------------------------------------------------------------------
// Позы
// ---------------------------------------------------------------------------
// Поза — это повороты и смещения костей относительно bind-позы.
// Поворот задаётся в радианах вокруг локальных осей кости (x — наклон вперёд,
// y — поворот вокруг вертикали, z — крен).
export class SkeletonPose {
  constructor(rig) {
    // Проверяем по форме, а не по instanceof: движок может собрать модули
    // в другой контекст (бандл, воркер, копия файла), и строгая проверка
    // класса молча отклоняла корректный скелет.
    if (!isRig(rig)) {
      throw new RatCoreError('RC-104', 'Позе нужен скелет Rig', 'Сначала создай скелет: anim.rigFromMesh.');
    }
    this.rig = rig;
    this.rot = new Map();   // boneId -> [rx, ry, rz]
    this.offset = new Map();// boneId -> [dx, dy, dh]
    this.scale = new Map(); // boneId -> число
  }

  setBoneRotation(boneId, rx = 0, ry = 0, rz = 0) {
    if (!this.rig.bones.has(boneId)) throw new RatCoreError('RC-104', `Кости "${boneId}" нет`, 'Проверь rig.boneList().');
    this.rot.set(boneId, [Number(rx) || 0, Number(ry) || 0, Number(rz) || 0]);
    return this;
  }

  setBoneOffset(boneId, dx = 0, dy = 0, dh = 0) {
    if (!this.rig.bones.has(boneId)) throw new RatCoreError('RC-104', `Кости "${boneId}" нет`, 'Проверь rig.boneList().');
    this.offset.set(boneId, [Number(dx) || 0, Number(dy) || 0, Number(dh) || 0]);
    return this;
  }

  setBoneScale(boneId, s = 1) {
    if (!this.rig.bones.has(boneId)) throw new RatCoreError('RC-104', `Кости "${boneId}" нет`, 'Проверь rig.boneList().');
    this.scale.set(boneId, Math.max(0.01, Number(s) || 1));
    return this;
  }

  clear() {
    this.rot.clear();
    this.offset.clear();
    this.scale.clear();
    return this;
  }

  toJSON() {
    return {
      rot: Object.fromEntries(this.rot),
      offset: Object.fromEntries(this.offset),
      scale: Object.fromEntries(this.scale),
    };
  }
}

// Мировые матрицы костей: накопленный поворот по иерархии + смещение в
// родительской системе координат. Возвращает Map boneId -> матрица 3x3.
function worldMatrices(rig, pose) {
  const out = new Map();
  const heads = new Map();
  const tails = new Map();
  const visit = (boneId) => {
    if (out.has(boneId)) return;
    const bone = rig.bones.get(boneId);
    const r = pose.rot.get(boneId) || [0, 0, 0];
    const local = eulerMatrix(r[0], r[1], r[2]);
    if (!bone.parent) {
      out.set(boneId, local);
      return;
    }
    visit(bone.parent);
    const pm = out.get(bone.parent);
    const combined = [
      [0, 0, 0], [0, 0, 0], [0, 0, 0],
    ];
    for (let i = 0; i < 3; i++) {
      for (let j = 0; j < 3; j++) {
        combined[i][j] = pm[i][0] * local[0][j] + pm[i][1] * local[1][j] + pm[i][2] * local[2][j];
      }
    }
    out.set(boneId, combined);
  };
  for (const boneId of rig.order) visit(boneId);
  return { matrices: out, heads, tails };
}

function boneWorldHead(rig, pose, boneId) {
  // Голова кости = голова родителя + смещение (+ поворот родителя от bind)
  const bone = rig.bones.get(boneId);
  if (!bone.parent) {
    const off = pose.offset.get(boneId) || [0, 0, 0];
    return [bone.head[0] + off[0], bone.head[1] + off[1], bone.head[2] + off[2]];
  }
  const parentHead = boneWorldHead(rig, pose, bone.parent);
  const parent = rig.bones.get(bone.parent);
  const off = pose.offset.get(boneId) || [0, 0, 0];
  const local = [bone.head[0] - parent.head[0] + off[0],
    bone.head[1] - parent.head[1] + off[1],
    bone.head[2] - parent.head[2] + off[2]];
  const pr = pose.rot.get(bone.parent) || [0, 0, 0];
  const rotated = matMulPoint(eulerMatrix(pr[0], pr[1], pr[2]), local);
  return [parentHead[0] + rotated[0], parentHead[1] + rotated[1], parentHead[2] + rotated[2]];
}

// ---------------------------------------------------------------------------
// Пересчёт вершин под позу (линейное смешивание матриц)
// ---------------------------------------------------------------------------
export function skin(buffers, rig, pose, { into = null } = {}) {
  const positions = buffers && buffers.positions;
  if (!positions) throw new RatCoreError('RC-101', 'Нужен меш с позициями', 'Передай buffers из запечатанного меша.');
  if (!isRig(rig)) throw new RatCoreError('RC-104', 'Нужен скелет Rig', 'Создай скелет: anim.rigFromMesh.');
  const p = pose instanceof SkeletonPose ? pose : new SkeletonPose(rig);
  const n = positions.length / 3;
  const outPos = into || new Float32Array(positions.length);
  if (outPos.length !== positions.length) {
    throw new RatCoreError('RC-201', 'Буфер назначения другого размера', 'Передай into такой же длины, как positions.');
  }

  const { matrices } = worldMatrices(rig, p);
  // Каждая кость: поворот вокруг своей головы + перенос головы
  const worldHeads = new Map();
  for (const boneId of rig.order) worldHeads.set(boneId, boneWorldHead(rig, p, boneId));

  for (let i = 0; i < n; i++) {
    const w = rig.weights[i];
    const px = positions[i * 3], py = positions[i * 3 + 1], ph = positions[i * 3 + 2];
    if (!w) {
      outPos[i * 3] = px; outPos[i * 3 + 1] = py; outPos[i * 3 + 2] = ph;
      continue;
    }
    let ax = 0, ay = 0, ah = 0;
    for (const pair of w.pairs) {
      const bone = rig.bones.get(pair.bone);
      if (!bone) continue;
      const m = matrices.get(pair.bone);
      const headWorld = worldHeads.get(pair.bone);
      const s = p.scale.get(pair.bone) || 1;
      // Локальная позиция относительно головы кости в bind-позе
      const local = [px - bone.head[0], py - bone.head[1], ph - bone.head[2]];
      const rotated = matMulPoint(m, local);
      // Перенос головы кости в мировые координаты позы
      const headDelta = [headWorld[0] - bone.head[0], headWorld[1] - bone.head[1], headWorld[2] - bone.head[2]];
      ax += pair.w * (rotated[0] * s + bone.head[0] + headDelta[0]);
      ay += pair.w * (rotated[1] * s + bone.head[1] + headDelta[1]);
      ah += pair.w * (rotated[2] * s + bone.head[2] + headDelta[2]);
    }
    outPos[i * 3] = ax;
    outPos[i * 3 + 1] = ay;
    outPos[i * 3 + 2] = ah;
  }

  return {
    positions: outPos,
    bounds: boundsOf(outPos),
    skinnedVertices: n,
    bones: rig.bones.size,
  };
}

// Формат габаритов — как у движка (плоский: minX..maxZ), а не свой:
// иначе код, проверяющий bounds после скиннинга, читает undefined.
function boundsOf(positions) {
  const n = positions.length / 3;
  const min = [Infinity, Infinity, Infinity];
  const max = [-Infinity, -Infinity, -Infinity];
  for (let i = 0; i < n; i++) {
    for (let k = 0; k < 3; k++) {
      const v = positions[i * 3 + k];
      if (v < min[k]) min[k] = v;
      if (v > max[k]) max[k] = v;
    }
  }
  if (!Number.isFinite(min[0])) {
    return { minX: 0, minY: 0, minZ: 0, maxX: 0, maxY: 0, maxZ: 0, triCount: 0 };
  }
  return {
    minX: min[0], minY: min[1], minZ: min[2],
    maxX: max[0], maxY: max[1], maxZ: max[2],
  };
}

// ---------------------------------------------------------------------------
// Клипы по костям: каналы «кость + поворот/смещение/масштаб»
// ---------------------------------------------------------------------------
export class SkeletalAnimator {
  constructor() {
    this.clips = new Map();
  }

  defineClip({ id = 'idle', durationSec = 1, loop = true, channels = [] } = {}) {
    if (!Array.isArray(channels) || !channels.length) {
      throw new RatCoreError('RC-104', 'Клип без каналов', 'Передай channels: [{ bone: "spine", kind: "rot", keys: [{ t: 0, v: [0,0,0] }] }].');
    }
    const kinds = new Set(['rot', 'offset', 'scale']);
    const clean = channels.map((ch) => {
      if (!ch || !ch.bone) throw new RatCoreError('RC-104', 'Канал без кости', 'Укажи bone: "spine".');
      const kind = kinds.has(ch.kind) ? ch.kind : 'rot';
      const keys = (ch.keys || []).map((k) => ({
        t: Number(k.t) || 0,
        v: kind === 'scale' ? [Number(k.v) || 1, 0, 0] : toVec3(k.v),
        ease: k.ease === 'ease' ? 'ease' : 'linear',
      })).sort((a, b) => a.t - b.t);
      if (keys.length < 1) throw new RatCoreError('RC-104', `Канал ${ch.bone} без ключей`, 'Добавь хотя бы один ключ.');
      return { bone: String(ch.bone), kind, keys };
    });
    const clip = {
      id: String(id), durationSec: Math.max(0.05, Number(durationSec) || 1),
      loop: Boolean(loop), channels: clean,
    };
    this.clips.set(clip.id, clip);
    return { clipId: clip.id, channels: clean.length, durationSec: clip.durationSec };
  }

  clipList() {
    return [...this.clips.values()].map((c) => ({ id: c.id, durationSec: c.durationSec, loop: c.loop, channels: c.channels.length }));
  }

  // Применить клип в момент времени t к позе
  apply({ id, timeSec = 0, pose } = {}) {
    const clip = this.clips.get(id);
    if (!clip) throw new RatCoreError('RC-104', `Клип "${id}" не найден`, 'Создай его через anim.defineClip.');
    if (!(pose instanceof SkeletonPose)) throw new RatCoreError('RC-104', 'Нужна поза SkeletonPose', 'Создай её из скелета: anim.createPose.');
    let t = Number(timeSec) || 0;
    if (clip.loop) t = ((t % clip.durationSec) + clip.durationSec) % clip.durationSec;
    else t = Math.max(0, Math.min(clip.durationSec, t));

    for (const ch of clip.channels) {
      const keys = ch.keys;
      let a = keys[0];
      let b = keys[keys.length - 1];
      for (let i = 0; i < keys.length - 1; i++) {
        if (t >= keys[i].t && t <= keys[i + 1].t) { a = keys[i]; b = keys[i + 1]; break; }
      }
      const span = Math.max(EPS, b.t - a.t);
      let alpha = Math.max(0, Math.min(1, (t - a.t) / span));
      if (b.ease === 'ease') alpha = alpha * alpha * (3 - 2 * alpha); // smoothstep
      if (ch.kind === 'rot') {
        pose.setBoneRotation(ch.bone,
          a.v[0] + (b.v[0] - a.v[0]) * alpha,
          a.v[1] + (b.v[1] - a.v[1]) * alpha,
          a.v[2] + (b.v[2] - a.v[2]) * alpha);
      } else if (ch.kind === 'offset') {
        pose.setBoneOffset(ch.bone,
          a.v[0] + (b.v[0] - a.v[0]) * alpha,
          a.v[1] + (b.v[1] - a.v[1]) * alpha,
          a.v[2] + (b.v[2] - a.v[2]) * alpha);
      } else {
        pose.setBoneScale(ch.bone, a.v[0] + (b.v[0] - a.v[0]) * alpha);
      }
    }
    return pose;
  }
}
