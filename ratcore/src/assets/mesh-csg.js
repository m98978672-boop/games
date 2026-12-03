// Булевы операции над мешами: объединить, вырезать, оставить пересечение.
//
// Зачем это нужно отдельно от build.combine: combine просто кладёт детали
// рядом, и в месте стыка остаётся две стенки. Вырезать окно в стене, дырку в
// кастрюле или паз в доске combine не умеет вообще.
//
// Метод — BSP-дерево (как в классическом CSG): каждая операция выражается
// через «отсечь многоугольники одной модели другой». Это чистая арифметика
// на числах, без случайности, поэтому результат воспроизводим.
//
// Что важно для приёмки движка: на выходе должна быть ЗАКРЫТАЯ оболочка.
// BSP даёт согласованный обход граней, но оставляет совпадающие вершины
// раздельными, поэтому результат обязательно сваривается по расстоянию —
// иначе детектор честно увидит дыры по всем швам.

import { RatCoreError } from '../core/seal.js';

const EPS = 1e-5;

// ───────────────────────────── Плоскость и многоугольник ─────────────────────────────

function planeFromPoints(a, b, c) {
  const ux = b[0] - a[0], uy = b[1] - a[1], uz = b[2] - a[2];
  const vx = c[0] - a[0], vy = c[1] - a[1], vz = c[2] - a[2];
  let nx = uy * vz - uz * vy;
  let ny = uz * vx - ux * vz;
  let nz = ux * vy - uy * vx;
  const l = Math.hypot(nx, ny, nz);
  if (l < 1e-12) return null; // вырожденная грань — не плоскость
  nx /= l; ny /= l; nz /= l;
  return { nx, ny, nz, w: nx * a[0] + ny * a[1] + nz * a[2] };
}

const COPLANAR = 0;
const FRONT = 1;
const BACK = 2;
const SPANNING = 3;

/** Разрезать многоугольник плоскостью: что спереди, что сзади, что совпало. */
function splitPolygon(poly, plane, coplanarFront, coplanarBack, front, back) {
  let polyType = 0;
  const types = [];
  for (const v of poly) {
    const t = plane.nx * v[0] + plane.ny * v[1] + plane.nz * v[2] - plane.w;
    const type = t < -EPS ? BACK : t > EPS ? FRONT : COPLANAR;
    polyType |= type;
    types.push(type);
  }
  switch (polyType) {
    case COPLANAR: {
      // Совпадающая грань идёт по направлению нормали: так union не
      // задваивает общую стенку двух деталей.
      const facing = plane.nx * polyNormal(poly)[0] + plane.ny * polyNormal(poly)[1] + plane.nz * polyNormal(poly)[2];
      (facing > 0 ? coplanarFront : coplanarBack).push(poly);
      break;
    }
    case FRONT:
      front.push(poly);
      break;
    case BACK:
      back.push(poly);
      break;
    default: {
      const f = [];
      const b = [];
      for (let i = 0; i < poly.length; i++) {
        const j = (i + 1) % poly.length;
        const ti = types[i];
        const tj = types[j];
        const vi = poly[i];
        const vj = poly[j];
        if (ti !== BACK) f.push(vi);
        if (ti !== FRONT) b.push(vi);
        if ((ti | tj) === SPANNING) {
          const di = plane.nx * vi[0] + plane.ny * vi[1] + plane.nz * vi[2] - plane.w;
          const dj = plane.nx * vj[0] + plane.ny * vj[1] + plane.nz * vj[2] - plane.w;
          const t = di / (di - dj);
          const v = [vi[0] + (vj[0] - vi[0]) * t, vi[1] + (vj[1] - vi[1]) * t, vi[2] + (vj[2] - vi[2]) * t];
          f.push(v);
          b.push(v);
        }
      }
      if (f.length >= 3) front.push(f);
      if (b.length >= 3) back.push(b);
      break;
    }
  }
}

function polyNormal(poly) {
  // Нормаль Ньюэлла: устойчива к почти вырожденным многоугольникам.
  let nx = 0, ny = 0, nz = 0;
  for (let i = 0; i < poly.length; i++) {
    const a = poly[i];
    const b = poly[(i + 1) % poly.length];
    nx += (a[1] - b[1]) * (a[2] + b[2]);
    ny += (a[2] - b[2]) * (a[0] + b[0]);
    nz += (a[0] - b[0]) * (a[1] + b[1]);
  }
  const l = Math.hypot(nx, ny, nz) || 1;
  return [nx / l, ny / l, nz / l];
}

class Node {
  constructor(polygons = []) {
    this.plane = null;
    this.front = null;
    this.back = null;
    this.polygons = [];
    if (polygons.length) this.build(polygons);
  }

  invert() {
    this.polygons.forEach((p) => p.reverse());
    if (this.plane) {
      this.plane.nx = -this.plane.nx;
      this.plane.ny = -this.plane.ny;
      this.plane.nz = -this.plane.nz;
      this.plane.w = -this.plane.w;
    }
    if (this.front) this.front.invert();
    if (this.back) this.back.invert();
    const tmp = this.front;
    this.front = this.back;
    this.back = tmp;
  }

  clipPolygons(polygons) {
    if (!this.plane) return polygons.slice();
    let front = [];
    let back = [];
    for (const p of polygons) splitPolygon(p, this.plane, front, back, front, back);
    if (this.front) front = this.front.clipPolygons(front);
    back = this.back ? this.back.clipPolygons(back) : [];
    return front.concat(back);
  }

  clipTo(node) {
    this.polygons = node.clipPolygons(this.polygons);
    if (this.front) this.front.clipTo(node);
    if (this.back) this.back.clipTo(node);
  }

  allPolygons() {
    let out = this.polygons.slice();
    if (this.front) out = out.concat(this.front.allPolygons());
    if (this.back) out = out.concat(this.back.allPolygons());
    return out;
  }

  build(polygons) {
    if (!polygons.length) return;
    if (!this.plane) this.plane = planeFromPoints(polygons[0][0], polygons[0][1], polygons[0][2]);
    if (!this.plane) {
      // Первая грань вырождена — берём плоскую из остальных.
      for (const p of polygons) {
        const pl = planeFromPoints(p[0], p[1], p[2]);
        if (pl) { this.plane = pl; break; }
      }
      if (!this.plane) return;
    }
    const front = [];
    const back = [];
    for (const p of polygons) splitPolygon(p, this.plane, this.polygons, this.polygons, front, back);
    if (front.length) {
      if (!this.front) this.front = new Node();
      this.front.build(front);
    }
    if (back.length) {
      if (!this.back) this.back = new Node();
      this.back.build(back);
    }
  }
}

// ───────────────────────────── Вход/выход ─────────────────────────────

function toPolygons(positions, indices) {
  const polys = [];
  for (let i = 0; i + 2 < indices.length; i += 3) {
    const a = indices[i], b = indices[i + 1], c = indices[i + 2];
    const pa = [positions[a * 3], positions[a * 3 + 1], positions[a * 3 + 2]];
    const pb = [positions[b * 3], positions[b * 3 + 1], positions[b * 3 + 2]];
    const pc = [positions[c * 3], positions[c * 3 + 1], positions[c * 3 + 2]];
    if (!planeFromPoints(pa, pb, pc)) continue; // вырожденные грани не нужны
    polys.push([pa, pb, pc]);
  }
  if (!polys.length) {
    throw new RatCoreError('RC-209', 'У модели нет ни одной невырожденной грани',
      'Булева операция требует настоящих треугольников: проверь build.inspect.');
  }
  return polys;
}

/** Сварка одинаковых точек: без неё каждый шов BSP выглядит дырой. */
function weldPolygons(polys) {
  const map = new Map();
  const outPositions = [];
  const key = (p) => `${Math.round(p[0] / EPS)}|${Math.round(p[1] / EPS)}|${Math.round(p[2] / EPS)}`;
  const vid = (p) => {
    const k = key(p);
    if (map.has(k)) return map.get(k);
    const idx = outPositions.length / 3;
    outPositions.push(p[0], p[1], p[2]);
    map.set(k, idx);
    return idx;
  };
  const idx = [];
  for (const poly of polys) {
    const ids = [];
    for (const v of poly) {
      const id = vid(v);
      if (ids.length && ids[ids.length - 1] === id) continue; // повтор подряд
      ids.push(id);
    }
    if (ids.length > 1 && ids[0] === ids[ids.length - 1]) ids.pop();
    if (ids.length < 3) continue;
    for (let i = 1; i + 1 < ids.length; i++) {
      const a = ids[0], b = ids[i], c = ids[i + 1];
      if (a === b || b === c || a === c) continue;
      idx.push(a, b, c);
    }
  }
  return { positions: outPositions, indices: idx };
}

/**
 * Объединить две модели в одну оболочку.
 * @param {{positions:ArrayLike<number>,indices:ArrayLike<number>}} a
 * @param {{positions:ArrayLike<number>,indices:ArrayLike<number>}} b
 */
export function union(a, b) {
  const A = new Node(toPolygons(a.positions, a.indices));
  const B = new Node(toPolygons(b.positions, b.indices));
  A.clipTo(B);
  B.clipTo(A);
  B.invert();
  B.clipTo(A);
  B.invert();
  A.build(B.allPolygons());
  return weldPolygons(A.allPolygons());
}

/** Вырезать b из a (a минус b). */
export function subtract(a, b) {
  const A = new Node(toPolygons(a.positions, a.indices));
  const B = new Node(toPolygons(b.positions, b.indices));
  A.invert();
  A.clipTo(B);
  B.clipTo(A);
  B.invert();
  B.clipTo(A);
  B.invert();
  A.build(B.allPolygons());
  A.invert();
  return weldPolygons(A.allPolygons());
}

/** Оставить только общую часть двух моделей. */
export function intersect(a, b) {
  const A = new Node(toPolygons(a.positions, a.indices));
  const B = new Node(toPolygons(b.positions, b.indices));
  A.invert();
  B.clipTo(A);
  B.invert();
  A.clipTo(B);
  B.clipTo(A);
  A.build(B.allPolygons());
  A.invert();
  return weldPolygons(A.allPolygons());
}

/**
 * Одна дверь для инструмента: op = 'union' | 'subtract' | 'intersect'.
 * Сдвиг второй модели задаётся offset/scale — так удобнее, чем двигать
 * вершины руками: вырезать окно «вот здесь» одной командой.
 */
function boundsOfPositions(positions) {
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

export function booleanMeshes(a, b, { op = 'subtract', offset = [0, 0, 0], scale = 1 } = {}) {
  const name = String(op || 'subtract').toLowerCase();
  const ox = Number(offset[0]) || 0;
  const oy = Number(offset[1]) || 0;
  const oz = Number(offset[2]) || 0;
  const k = Number.isFinite(Number(scale)) && Number(scale) > 0 ? Number(scale) : 1;
  const bp = new Float64Array(b.positions.length);
  for (let v = 0; v < b.positions.length / 3; v++) {
    bp[v * 3] = b.positions[v * 3] * k + ox;
    bp[v * 3 + 1] = b.positions[v * 3 + 1] * k + oy;
    bp[v * 3 + 2] = b.positions[v * 3 + 2] * k + oz;
  }
  const A = { positions: a.positions, indices: a.indices };
  const B = { positions: bp, indices: b.indices };
  // Пересекаются ли тела ВООБЩЕ? Если нет, subtract молча вернёт исходник, а
  // union — две отдельные детали; генератор решит, что вырез сделан, и будет
  // искать несуществующее отверстие. Лучше отказать с числами.
  const boxA = boundsOfPositions(A.positions);
  const boxB = boundsOfPositions(B.positions);
  const overlap = boxA.minX <= boxB.maxX && boxA.maxX >= boxB.minX
    && boxA.minY <= boxB.maxY && boxA.maxY >= boxB.minY
    && boxA.minZ <= boxB.maxZ && boxA.maxZ >= boxB.minZ;
  if (!overlap) {
    const where = `первая занимает X ${boxA.minX.toFixed(2)}..${boxA.maxX.toFixed(2)}, вторая X ${boxB.minX.toFixed(2)}..${boxB.maxX.toFixed(2)}`;
    if (name === 'subtract' || name === 'intersect') {
      throw new RatCoreError('RC-103',
        `Операция «${name}»: детали не пересекаются, ${where}`,
        `Ничего не вырезано: сдвинь вторую деталь через offset так, чтобы она вошла в первую. Границы первой: X ${boxA.minX.toFixed(2)}..${boxA.maxX.toFixed(2)}, Y ${boxA.minY.toFixed(2)}..${boxA.maxY.toFixed(2)}, Z ${boxA.minZ.toFixed(2)}..${boxA.maxZ.toFixed(2)}.`);
    }
    // union двух разнесённых деталей — законная операция (сборка из частей),
    // но предупреждаем числами: получилось ДВЕ детали, а не одна.
  }
  let res;
  if (name === 'union' || name === 'объединить' || name === 'add' || name === 'plus') res = union(A, B);
  else if (name === 'intersect' || name === 'пересечение' || name === 'and') res = intersect(A, B);
  else if (name === 'subtract' || name === 'difference' || name === 'вырезать' || name === 'minus' || name === 'cut') res = subtract(A, B);
  else {
    throw new RatCoreError('RC-103', `Неизвестная булева операция «${op}»`,
      'Допустимы: union (объединить), subtract (вырезать), intersect (оставить общее).');
  }
  if (!res.indices.length) {
    throw new RatCoreError('RC-103', `Операция «${name}» ничего не оставила от модели`,
      'Проверь положение второй детали: при subtract она должна ПЕРЕСЕКАТЬ первую, иначе вычитать нечего.');
  }
  return { ...res, op: name, triCount: res.indices.length / 3 };
}
