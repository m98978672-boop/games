// RatCore Assets — Конструкторы мешей MeshBuilder (A-15..A-21, F-113, RC-201..204)
// Вызывается строго внутри tools/toolkit.js под защитой ToolGuard.

import { clamp, vec3Sub, vec3Cross, vec3Normalize } from '../core/math.js';
import { RatCoreError } from '../core/seal.js';
import { packRGBA } from './raster.js';

function computeBounds(positions) {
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

// Сглаженные нормали с порогом угла.
// Раньше нормали складывались по всем граням вершины без разбора, из-за чего
// у куба «зализались» рёбра, а у сферы всё равно оставался шов. Здесь грани
// группируются: если угол между ними больше порога (по умолчанию 60°), это
// жёсткое ребро и нормали не смешиваются.
function computeSmoothNormals(positions, indices, { angleDeg = 60 } = {}) {
  const triCount = Math.floor(indices.length / 3);
  const faceNormals = new Array(triCount);
  for (let f = 0; f < triCount; f++) {
    const i0 = indices[f * 3] * 3;
    const i1 = indices[f * 3 + 1] * 3;
    const i2 = indices[f * 3 + 2] * 3;
    const a = [positions[i0], positions[i0 + 1], positions[i0 + 2]];
    const b = [positions[i1], positions[i1 + 1], positions[i1 + 2]];
    const c = [positions[i2], positions[i2 + 1], positions[i2 + 2]];
    faceNormals[f] = vec3Normalize(vec3Cross(vec3Sub(b, a), vec3Sub(c, a)));
  }
  // Какие грани смотрят в какую вершину.
  // Вершины склеиваем по позиции: у сферы/цилиндра шов продублирован
  // (u=0 и u=1 — разные индексы, одна точка), и без склейки на шве
  // остаётся видимая полоса с другой нормалью.
  const weldKey = (v) => {
    const q = 1e5;
    return `${Math.round(positions[v * 3] * q)}|${Math.round(positions[v * 3 + 1] * q)}|${Math.round(positions[v * 3 + 2] * q)}`;
  };
  const welded = new Array(indices.length);
  for (let i = 0; i < indices.length; i++) welded[i] = weldKey(indices[i]);
  const byVertex = new Map();
  for (let f = 0; f < triCount; f++) {
    for (let k = 0; k < 3; k++) {
      const key = welded[f * 3 + k];
      if (!byVertex.has(key)) byVertex.set(key, []);
      byVertex.get(key).push(f);
    }
  }
  const cosLimit = Math.cos((Math.max(0, Math.min(180, Number(angleDeg) || 60)) * Math.PI) / 180);
  const normals = new Float32Array(positions.length);
  const perKey = new Map();
  for (const [key, faces] of byVertex) {
    const n = faceNormals[faces[0]];
    let sx = n[0], sy = n[1], sz = n[2];
    for (let i = 1; i < faces.length; i++) {
      const m = faceNormals[faces[i]];
      // Смешиваем только с теми гранями, что не образуют жёсткого ребра
      if (n[0] * m[0] + n[1] * m[1] + n[2] * m[2] >= cosLimit) {
        sx += m[0]; sy += m[1]; sz += m[2];
      }
    }
    let out = vec3Normalize([sx, sy, sz]);
    // У вершины на верхушке конуса грани гасят друг друга — берём грань как есть,
    // иначе получается нулевая нормаль и чёрное пятно в рендере.
    if (!Number.isFinite(out[0]) || Math.hypot(out[0], out[1], out[2]) < 1e-6) out = n;
    perKey.set(key, out);
  }
  // Нормаль берётся по склеенной позиции для КАЖДОЙ вершины, а не только
  // для тех, что попали в индексы. На полюсе сферы одна из вершин кольца
  // в индексах не участвует, но стоит в той же точке — иначе она получала
  // нулевую нормаль и давала чёрное пятно на макушке.
  for (let v = 0; v < positions.length / 3; v++) {
    const out = perKey.get(weldKey(v));
    if (out) {
      normals[v * 3] = out[0];
      normals[v * 3 + 1] = out[1];
      normals[v * 3 + 2] = out[2];
    } else {
      // Вершина, не связанная ни с одной гранью (центр конуса) — нормаль вверх
      normals[v * 3] = 0;
      normals[v * 3 + 1] = 1;
      normals[v * 3 + 2] = 0;
    }
  }
  return normals;
}

// UV по проекции: без них текстура физически не ложится на модель.
// Выбираем плоскость проекции по доминирующей нормали грани (box-маппинг),
// затем масштабируем, чтобы один тайл приходился примерно на uTile единиц мира.
function computeProjectedUVs(positions, indices, normals, { uTile = 1, vTile = 1, mode = 'box' } = {}) {
  const uvs = new Float32Array((positions.length / 3) * 2);
  const tu = Math.max(1e-4, Number(uTile) || 1);
  const tv = Math.max(1e-4, Number(vTile) || 1);
  for (let i = 0; i < positions.length / 3; i++) {
    const x = positions[i * 3];
    const y = positions[i * 3 + 1];
    const z = positions[i * 3 + 2];
    let u;
    let v;
    if (mode === 'spherical') {
      const len = Math.hypot(x, y, z) || 1;
      u = 0.5 + Math.atan2(z, x) / (2 * Math.PI);
      v = 0.5 - Math.asin(Math.max(-1, Math.min(1, y / len))) / Math.PI;
    } else if (mode === 'cylindrical') {
      u = 0.5 + Math.atan2(z, x) / (2 * Math.PI);
      v = y / tv;
    } else {
      // box: плоскость проекции по главной оси нормали
      const nx = Math.abs(normals[i * 3] || 0);
      const ny = Math.abs(normals[i * 3 + 1] || 0);
      const nz = Math.abs(normals[i * 3 + 2] || 0);
      if (ny >= nx && ny >= nz) { u = x / tu; v = z / tv; }
      else if (nx >= nz) { u = z / tu; v = y / tv; }
      else { u = x / tu; v = y / tv; }
    }
    uvs[i * 2] = u;
    uvs[i * 2 + 1] = v;
  }
  // Одна плитка без тайлинга => раскладываем UV в 0..1 по габаритам.
  // Так плоскость получает классический 0..1 (раньше приходили -0.5..0.5,
  // и текстура на ней обрезалась или зеркалилась), а не «как получится».
  if (mode === 'box' && tu === 1 && tv === 1) {
    let minU = Infinity, maxU = -Infinity, minV = Infinity, maxV = -Infinity;
    for (let i = 0; i < uvs.length; i += 2) {
      if (uvs[i] < minU) minU = uvs[i];
      if (uvs[i] > maxU) maxU = uvs[i];
      if (uvs[i + 1] < minV) minV = uvs[i + 1];
      if (uvs[i + 1] > maxV) maxV = uvs[i + 1];
    }
    // Один и тот же делитель по U и V — иначе квадратная текстура
    // растягивается на вытянутой модели (2x1 плоскость получала бы
    // разный масштаб по осям, и рисунок перекашивало).
    const spanU = maxU - minU || 1;
    const spanV = maxV - minV || 1;
    const span = Math.max(spanU, spanV);
    for (let i = 0; i < uvs.length; i += 2) {
      uvs[i] = (uvs[i] - minU) / span;
      uvs[i + 1] = (uvs[i + 1] - minV) / span;
    }
  }
  return uvs;
}

function computeFlatNormals(positions, indices) {
  const normals = new Float32Array(positions.length);
  for (let i = 0; i < indices.length; i += 3) {
    const i0 = indices[i] * 3;
    const i1 = indices[i + 1] * 3;
    const i2 = indices[i + 2] * 3;
    const a = [positions[i0], positions[i0 + 1], positions[i0 + 2]];
    const b = [positions[i1], positions[i1 + 1], positions[i1 + 2]];
    const c = [positions[i2], positions[i2 + 1], positions[i2 + 2]];
    const n = vec3Normalize(vec3Cross(vec3Sub(b, a), vec3Sub(c, a)));
    for (const k of [i0, i1, i2]) {
      normals[k] += n[0];
      normals[k + 1] += n[1];
      normals[k + 2] += n[2];
    }
  }
  for (let i = 0; i < normals.length; i += 3) {
    const n = vec3Normalize([normals[i], normals[i + 1], normals[i + 2]]);
    normals[i] = n[0]; normals[i + 1] = n[1]; normals[i + 2] = n[2];
  }
  return normals;
}

function finalizeGeometry(posArr, idxArr, uvArr = null, colorHex = '#88b4d8', opts = {}) {
  const positions = new Float32Array(posArr);
  const indices = new Uint32Array(idxArr);
  // Гладкие нормали по умолчанию: модели перестают выглядеть гранёными.
  // smooth: false возвращает прежнее поведение (плоские нормали).
  const smooth = opts.smooth !== false;
  const normals = opts.normals instanceof Float32Array && opts.normals.length === positions.length
    ? opts.normals
    : (smooth
      ? computeSmoothNormals(positions, indices, { angleDeg: opts.angleDeg ?? 60 })
      : computeFlatNormals(positions, indices));
  // UV: если примитив не задал свои, считаем проекцию — иначе текстура
  // не может лечь на модель вообще (раньше массив был из нулей).
  const uvs = uvArr
    ? new Float32Array(uvArr)
    : computeProjectedUVs(positions, indices, normals, {
      uTile: opts.uTile ?? 1, vTile: opts.vTile ?? 1, mode: opts.uvMode || 'box',
    });
  const m = /^#?([0-9a-f]{6})$/i.exec(String(colorHex || ''));
  const rgb = m ? parseInt(m[1], 16) : 0x88b4d8;
  const col = packRGBA((rgb >> 16) & 255, (rgb >> 8) & 255, rgb & 255, 255);
  const colors = new Uint32Array(positions.length / 3);
  colors.fill(col);

  return {
    buffers: { positions, indices, normals, uvs, colors },
    bounds: computeBounds(positions),
    triCount: Math.floor(indices.length / 3),
  };
}

// Indexed authoring recipe for externally sourced, preprocessed meshes.
export function buildIndexedGeometry({positions, indices, color} = {}) {
  const array = (a) => Array.isArray(a) || ArrayBuffer.isView(a) && !(a instanceof DataView);
  if (!array(positions) || !array(indices) || positions.length < 9 || positions.length % 3 ||
      indices.length < 3 || indices.length % 3 || positions.length > 450000 || indices.length > 150000 ||
      !positions.every(v => Number.isFinite(v) && Math.abs(v) <= 10000) ||
      !indices.every(i => Number.isInteger(i) && i >= 0 && i < positions.length / 3)) {
    throw new RatCoreError('RC-201', 'Некорректная индексированная геометрия', 'Проверь вершины и треугольники.');
  }
  return finalizeGeometry(positions, indices, null, color);
}

// 1. Примитивы: box, cylinder, cone, roof, sphere (поддерживает и sx/sy/sz/kind, и w/h/d/r/shape)
export function buildPrimitiveGeometry(opts = {}) {
  const kind = opts.kind || opts.shape || 'box';
  const sx = Number(opts.sx ?? opts.w ?? opts.width ?? 1);
  const sy = Number(opts.sy ?? opts.h ?? opts.height ?? 1);
  const sz = Number(opts.sz ?? opts.d ?? opts.depth ?? 1);
  const radius = Number(opts.radius ?? opts.r ?? 0.5);
  const height = Number(opts.height ?? opts.h ?? opts.sy ?? 1);
  const segments = Number(opts.segments ?? 12);
  const color = opts.color || '#7ea8cc';
  const pos = [];
  const idx = [];

  const pushQuad = (a, b, c, d) => {
    const base = pos.length / 3;
    pos.push(...a, ...b, ...c, ...d);
    idx.push(base, base + 1, base + 2, base, base + 2, base + 3);
  };

  if (kind === 'box') {
    const hx = sx * 0.5, hz = sz * 0.5, y0 = 0, y1 = sy;
    pushQuad([-hx, y1, -hz], [hx, y1, -hz], [hx, y1, hz], [-hx, y1, hz]); // top
    pushQuad([-hx, y0, hz], [hx, y0, hz], [hx, y0, -hz], [-hx, y0, -hz]); // bottom
    pushQuad([-hx, y0, hz], [-hx, y1, hz], [hx, y1, hz], [hx, y0, hz]);   // front
    pushQuad([hx, y0, -hz], [hx, y1, -hz], [-hx, y1, -hz], [-hx, y0, -hz]); // back
    pushQuad([hx, y0, hz], [hx, y1, hz], [hx, y1, -hz], [hx, y0, -hz]);   // east
    pushQuad([-hx, y0, -hz], [-hx, y1, -hz], [-hx, y1, hz], [-hx, y0, hz]); // west
    return finalizeGeometry(pos, idx, null, color);
  }

  if (kind === 'roof') {
    const hx = sx * 0.5, hz = sz * 0.5, y0 = 0, y1 = sy;
    pushQuad([-hx, y0, hz], [0, y1, hz], [0, y1, -hz], [-hx, y0, -hz]);
    pushQuad([0, y1, hz], [hx, y0, hz], [hx, y0, -hz], [0, y1, -hz]);
    // Фронтоны
    const b1 = pos.length / 3;
    pos.push(-hx, y0, hz, hx, y0, hz, 0, y1, hz);
    idx.push(b1, b1 + 1, b1 + 2);
    const b2 = pos.length / 3;
    pos.push(hx, y0, -hz, -hx, y0, -hz, 0, y1, -hz);
    idx.push(b2, b2 + 1, b2 + 2);
    return finalizeGeometry(pos, idx, null, color);
  }

  if (kind === 'cylinder' || kind === 'cone') {
    const seg = Math.max(4, segments | 0);
    const topR = kind === 'cone' ? 0.001 : radius;
    const h = height || sy;
    const baseCenter = 0;
    pos.push(0, 0, 0);
    const topCenter = 1;
    pos.push(0, h, 0);

    for (let i = 0; i < seg; i++) {
      const a0 = (i / seg) * Math.PI * 2;
      const a1 = ((i + 1) / seg) * Math.PI * 2;
      const b0 = [Math.cos(a0) * radius, 0, Math.sin(a0) * radius];
      const b1 = [Math.cos(a1) * radius, 0, Math.sin(a1) * radius];
      const t0 = [Math.cos(a0) * topR, h, Math.sin(a0) * topR];
      const t1 = [Math.cos(a1) * topR, h, Math.sin(a1) * topR];
      pushQuad(b0, t0, t1, b1);

      const bi = pos.length / 3;
      pos.push(...b1, ...b0);
      idx.push(baseCenter, bi, bi + 1);
      if (kind === 'cylinder') {
        const ti = pos.length / 3;
        pos.push(...t0, ...t1);
        idx.push(topCenter, ti, ti + 1);
      }
    }
    return finalizeGeometry(pos, idx, null, color);
  }

  // torus: кольцо, а не сфера. Раньше неизвестный вид молча уходил в сферу,
  // и «тор» с плоскостью выглядели как шар — молчаливая подмена.
  if (kind === 'torus') {
    const ringR = Math.max(0.05, Number(opts.radius ?? opts.r ?? 0.5));
    const tubeR = Math.max(0.01, Number(opts.tube ?? 0.18));
    const ringSeg = Math.max(6, Number(opts.segments ?? 16) | 0);
    const tubeSeg = Math.max(4, Number(opts.tubeSegments ?? 10) | 0);
    const base = pos.length / 3;
    for (let i = 0; i <= ringSeg; i++) {
      const u = (i / ringSeg) * Math.PI * 2;
      for (let j = 0; j <= tubeSeg; j++) {
        const v = (j / tubeSeg) * Math.PI * 2;
        const rr = ringR + tubeR * Math.cos(v);
        pos.push(rr * Math.cos(u), tubeR * Math.sin(v) + tubeR, rr * Math.sin(u));
      }
    }
    const stride = tubeSeg + 1;
    for (let i = 0; i < ringSeg; i++) {
      for (let j = 0; j < tubeSeg; j++) {
        const a = base + i * stride + j;
        const b = a + 1;
        const c = a + stride;
        const d = c + 1;
        idx.push(a, c, b, b, c, d);
      }
    }
    return finalizeGeometry(pos, idx, null, color);
  }

  // plane: плоский прямоугольник с толщиной 0, отдельная деталь, не сфера.
  if (kind === 'plane') {
    const hx = sx * 0.5;
    const hz = sz * 0.5;
    pos.push(-hx, 0, -hz, hx, 0, -hz, hx, 0, hz, -hx, 0, hz);
    idx.push(0, 2, 1, 0, 3, 2);
    const geom = finalizeGeometry(pos, idx, null, color);
    // Плоскости придают нормаль вверх: иначе освещение «съедает» её.
    const n = geom.buffers.normals;
    for (let i = 0; i < n.length; i += 3) {
      n[i] = 0; n[i + 1] = 1; n[i + 2] = 0;
    }
    return geom;
  }

  // Неизвестный вид — явный отказ, а не молчаливая сфера. Подмена была
  // настоящим багом: «torus» и «plane» возвращали шар с чужими габаритами.
  if (kind !== 'sphere') {
    throw new RatCoreError(
      'RC-202',
      `Неизвестный вид примитива: ${kind}`,
      'Доступны: box, roof, cylinder, cone, torus, plane, sphere. Укажи kind корректно.'
    );
  }

  // sphere
  const rings = Math.max(4, Math.floor(segments / 2));
  const cols = Math.max(6, segments | 0);
  const r = radius || sx * 0.5;
  for (let iy = 0; iy <= rings; iy++) {
    const v = (iy / rings) * Math.PI;
    const sinV = Math.sin(v), cosV = Math.cos(v);
    for (let ix = 0; ix <= cols; ix++) {
      const u = (ix / cols) * Math.PI * 2;
      pos.push(r * sinV * Math.cos(u), r * (1 - cosV), r * sinV * Math.sin(u));
    }
  }
  const stride = cols + 1;
  for (let iy = 0; iy < rings; iy++) {
    for (let ix = 0; ix < cols; ix++) {
      const a = iy * stride + ix;
      const b = a + 1;
      const c = a + stride;
      const d = c + 1;
      // На полюсах вершины кольца слипаются в одну точку: квад там даёт
      // вырожденный треугольник с нулевой площадью (их было 32 из 256).
      // У полюса выпускаем один треугольник вместо двух.
      if (iy === 0) {
        idx.push(a, c, d);
      } else if (iy === rings - 1) {
        idx.push(a, c, b);
      } else {
        idx.push(a, c, b, b, c, d);
      }
    }
  }
  return finalizeGeometry(pos, idx, null, color);
}

// 2. A-15 / A-16: Выдавливание 2D-контура точками (Ear-Clipping триангуляция + стены)
function polygonSignedArea(pts) {
  let area = 0;
  for (let i = 0; i < pts.length; i++) {
    const [x0, y0] = pts[i];
    const [x1, y1] = pts[(i + 1) % pts.length];
    area += x0 * y1 - x1 * y0;
  }
  return area * 0.5;
}

function pointInTri2D(p, a, b, c) {
  const s1 = (b[0] - a[0]) * (p[1] - a[1]) - (b[1] - a[1]) * (p[0] - a[0]);
  const s2 = (c[0] - b[0]) * (p[1] - b[1]) - (c[1] - b[1]) * (p[0] - b[0]);
  const s3 = (a[0] - c[0]) * (p[1] - c[1]) - (a[1] - c[1]) * (p[0] - c[0]);
  return s1 >= -1e-6 && s2 >= -1e-6 && s3 >= -1e-6;
}

export function triangulateEarClipping(contour) {
  if (!Array.isArray(contour) || contour.length < 3) {
    throw new RatCoreError('RC-201', 'Вырожденный контур: требуется минимум 3 точки', 'Передай массив contour: [[x,y], ...] из >= 3 вершин.');
  }
  const pts = contour.map(([x, y]) => [Number(x), Number(y)]);
  const area = polygonSignedArea(pts);
  if (Math.abs(area) < 1e-6) {
    throw new RatCoreError('RC-201', 'Вырожденный контур с нулевой площадью', 'Проверь, что точки контура не лежат на одной прямой.');
  }
  const ccw = area > 0 ? pts.map((_, i) => i) : pts.map((_, i) => pts.length - 1 - i);
  const tris = [];
  let guard = 0;

  while (ccw.length > 3 && guard < 2000) {
    guard++;
    let clipped = false;
    for (let i = 0; i < ccw.length; i++) {
      const iPrev = ccw[(i - 1 + ccw.length) % ccw.length];
      const iCur = ccw[i];
      const iNext = ccw[(i + 1) % ccw.length];
      const a = pts[iPrev], b = pts[iCur], c = pts[iNext];
      const cross = (b[0] - a[0]) * (c[1] - a[1]) - (b[1] - a[1]) * (c[0] - a[0]);
      if (cross <= 1e-6) continue;
      let hasInside = false;
      for (const idx of ccw) {
        if (idx === iPrev || idx === iCur || idx === iNext) continue;
        if (pointInTri2D(pts[idx], a, b, c)) { hasInside = true; break; }
      }
      if (!hasInside) {
        tris.push([iPrev, iCur, iNext]);
        ccw.splice(i, 1);
        clipped = true;
        break;
      }
    }
    if (!clipped) break;
  }
  if (ccw.length === 3) tris.push([ccw[0], ccw[1], ccw[2]]);
  return { pts, tris };
}

export function buildExtrudeGeometry({ contour, points, height = 1, y = 0, color = '#8fb6d8' } = {}) {
  const { pts, tris } = triangulateEarClipping(contour || points);
  const pos = [];
  const idx = [];
  const n = pts.length;
  const y0 = y;
  const y1 = y + height;

  // Верхняя и нижняя крышки
  for (let i = 0; i < n; i++) pos.push(pts[i][0], y0, -pts[i][1]);
  for (let i = 0; i < n; i++) pos.push(pts[i][0], y1, -pts[i][1]);

  for (const [a, b, c] of tris) {
    idx.push(a, c, b);               // дно
    idx.push(n + a, n + b, n + c);   // верх
  }

  // Боковые стены
  for (let i = 0; i < n; i++) {
    const j = (i + 1) % n;
    const base = pos.length / 3;
    pos.push(
      pts[i][0], y0, -pts[i][1],
      pts[j][0], y0, -pts[j][1],
      pts[j][0], y1, -pts[j][1],
      pts[i][0], y1, -pts[i][1]
    );
    idx.push(base, base + 1, base + 2, base, base + 2, base + 3);
  }
  return finalizeGeometry(pos, idx, null, color);
}

// 3. A-18: Тело вращения по профилю (Lathe)
export function buildLatheGeometry({ profile, segments = 12, y = 0, color = '#9ab2c8' } = {}) {
  if (!Array.isArray(profile) || profile.length < 2) {
    throw new RatCoreError('RC-201', 'Профиль lathe должен содержать >= 2 точек [r, h]', 'Укажи profile: [[r0,h0],[r1,h1],...].');
  }
  const seg = Math.max(4, segments | 0);
  const pos = [];
  const idx = [];
  const rows = profile.length;

  for (let r = 0; r < rows; r++) {
    const rad = Math.max(0, Number(profile[r][0]));
    const py = y + Number(profile[r][1]);
    for (let s = 0; s <= seg; s++) {
      const ang = (s / seg) * Math.PI * 2;
      pos.push(Math.cos(ang) * rad, py, Math.sin(ang) * rad);
    }
  }
  const stride = seg + 1;
  for (let r = 0; r < rows - 1; r++) {
    for (let s = 0; s < seg; s++) {
      const a = r * stride + s;
      const b = a + 1;
      const c = a + stride;
      const d = c + 1;
      idx.push(a, c, b, b, c, d);
    }
  }
  return finalizeGeometry(pos, idx, null, color);
}

// 4. A-19: Воксели с Hidden Face Culling + 2D Greedy Meshing (слияние соседних одинаковых граней!)
export function buildVoxelsGreedyGeometry({ voxels = [], voxelSize = 1, color = '#76a4c8' } = {}) {
  if (!Array.isArray(voxels) || voxels.length === 0) {
    throw new RatCoreError('RC-201', 'Пустой массив вокселей', 'Передай массив voxels: [{ x, y, z, mat }].');
  }
  const map = new Map();
  let minX = Infinity, minY = Infinity, minZ = Infinity;
  let maxX = -Infinity, maxY = -Infinity, maxZ = -Infinity;
  for (const v of voxels) {
    const ix = v.x | 0, iy = v.y | 0, iz = v.z | 0, mat = v.mat || 1;
    map.set(`${ix},${iy},${iz}`, mat);
    if (ix < minX) minX = ix; if (ix > maxX) maxX = ix;
    if (iy < minY) minY = iy; if (iy > maxY) maxY = iy;
    if (iz < minZ) minZ = iz; if (iz > maxZ) maxZ = iz;
  }
  const get = (x, y, z) => map.get(`${x},${y},${z}`) || 0;

  const pos = [];
  const idx = [];
  const s = voxelSize;
  const pushQuad = (a, b, c, d) => {
    const base = pos.length / 3;
    pos.push(...a, ...b, ...c, ...d);
    idx.push(base, base + 1, base + 2, base, base + 2, base + 3);
  };

  // Проход по всем 3 осям × 2 направлениям с жадным слиянием прямоугольников на каждом срезе
  const dims = [
    { min: minX, max: maxX },
    { min: minY, max: maxY },
    { min: minZ, max: maxZ },
  ];

  for (let axis = 0; axis < 3; axis++) {
    const uAxis = (axis + 1) % 3;
    const vAxis = (axis + 2) % 3;
    const uMin = dims[uAxis].min, uMax = dims[uAxis].max, uLen = uMax - uMin + 1;
    const vMin = dims[vAxis].min, vMax = dims[vAxis].max, vLen = vMax - vMin + 1;

    for (const dir of [1, -1]) {
      for (let d = dims[axis].min; d <= dims[axis].max; d++) {
        const mask = new Int32Array(uLen * vLen);
        for (let iv = 0; iv < vLen; iv++) {
          for (let iu = 0; iu < uLen; iu++) {
            const p = [0, 0, 0];
            p[axis] = d; p[uAxis] = uMin + iu; p[vAxis] = vMin + iv;
            const mat = get(p[0], p[1], p[2]);
            if (!mat) continue;
            const n = [p[0], p[1], p[2]];
            n[axis] += dir;
            if (!get(n[0], n[1], n[2])) mask[iv * uLen + iu] = mat;
          }
        }

        // Жадное слияние прямоугольников в маске среза
        for (let iv = 0; iv < vLen; iv++) {
          for (let iu = 0; iu < uLen; iu++) {
            const mat = mask[iv * uLen + iu];
            if (!mat) continue;
            let w = 1;
            while (iu + w < uLen && mask[iv * uLen + iu + w] === mat) w++;
            let h = 1;
            outer: while (iv + h < vLen) {
              for (let k = 0; k < w; k++) {
                if (mask[(iv + h) * uLen + iu + k] !== mat) break outer;
              }
              h++;
            }
            for (let dy = 0; dy < h; dy++) {
              for (let dx = 0; dx < w; dx++) mask[(iv + dy) * uLen + iu + dx] = 0;
            }

            const plane = d + (dir > 0 ? 1 : 0);
            const pt = (u, v) => {
              const q = [0, 0, 0];
              q[axis] = plane * s;
              q[uAxis] = (uMin + u) * s;
              q[vAxis] = (vMin + v) * s;
              return q;
            };
            const p0 = pt(iu, iv);
            const p1 = pt(iu + w, iv);
            const p2 = pt(iu + w, iv + h);
            const p3 = pt(iu, iv + h);
            if (dir > 0) pushQuad(p0, p1, p2, p3);
            else pushQuad(p0, p3, p2, p1);
          }
        }
      }
    }
  }

  return finalizeGeometry(pos, idx, null, color);
}

// 5. Объединение нескольких геометрий со смещениями
export function combineGeometries(parts, color = '#88b4d8', { preserveColors = false } = {}) {
  const pos = [];
  const idx = [];
  const nrm = [];
  const uv = [];
  const colors = [];
  let keepBuffers = true;
  for (const part of parts) {
    const base = pos.length / 3;
    const ox = part.offset ? part.offset[0] : 0;
    const oy = part.offset ? part.offset[1] : 0;
    const oz = part.offset ? part.offset[2] : 0;
    const srcPos = part.buffers.positions;
    for (let i = 0; i < srcPos.length; i += 3) {
      pos.push(srcPos[i] + ox, srcPos[i + 1] + oy, srcPos[i + 2] + oz);
    }
    if (preserveColors) {
      for (let i = 0; i < srcPos.length / 3; i++) colors.push(part.buffers.colors?.[i] ?? packRGBA(136, 180, 216, 255));
    }
    const srcIdx = part.buffers.indices;
    for (let i = 0; i < srcIdx.length; i++) idx.push(base + srcIdx[i]);
    // Нормали и UV каждой части уже посчитаны её генератором. Пересчитывать
    // их по всей сборке нельзя: вершины соседних деталей, стоящих вплотную,
    // склеились бы по позиции, и нормали «залили» бы стык — на стыке куба
    // и сферы появляется мыльная полоса.
    const srcNrm = part.buffers.normals;
    const srcUv = part.buffers.uvs;
    if (!srcNrm || srcNrm.length !== srcPos.length || !srcUv || srcUv.length !== (srcPos.length / 3) * 2) {
      keepBuffers = false;
      continue;
    }
    for (let i = 0; i < srcNrm.length; i++) nrm.push(srcNrm[i]);
    for (let i = 0; i < srcUv.length; i++) uv.push(srcUv[i]);
  }
  const geom = keepBuffers
    ? finalizeGeometry(pos, idx, uv, color, { normals: new Float32Array(nrm) })
    : finalizeGeometry(pos, idx, null, color);
  if (preserveColors) geom.buffers.colors = new Uint32Array(colors);
  return geom;
}

// 6. Валидатор меша (RC-201..RC-204)
export function validateMeshBuffers(buffers, { maxTris = 50000 } = {}) {
  const { positions, indices } = buffers;
  const triCount = Math.floor(indices.length / 3);
  if (triCount <= 0) {
    throw new RatCoreError('RC-201', 'Меш не содержит ни одного треугольника', 'Проверь входные параметры генератора.');
  }
  if (triCount > maxTris) {
    throw new RatCoreError('RC-204', `Превышен бюджет треугольников (${triCount} > ${maxTris})`, 'Уменьши segments или включи Greedy Meshing / LOD.');
  }
  for (let i = 0; i < positions.length; i++) {
    if (!Number.isFinite(positions[i])) {
      throw new RatCoreError('RC-203', `Обнаружена NaN/Infinity координата вершины в индексе ${i}`, 'Проверь числовые параметры контура или профиля.');
    }
  }
  return { ok: true, triCount, vertexCount: positions.length / 3 };
}

// F-113: Упаковка вершины в PackedVertex64 (ровно 8 байт на вершину!)
export function packVertex64({ x, y, z, normalIdx = 0, uvU = 0, uvV = 0, matId = 0, ao = 3 }) {
  const b0 = clamp(Math.round(x * 16), 0, 255);
  const b1 = clamp(Math.round(y * 16), 0, 255);
  const b2 = clamp(Math.round(z * 16), 0, 255);
  const b3 = ((normalIdx & 0x7) << 5) | ((ao & 0x3) << 3) | (matId & 0x7);
  const lo = ((b3 << 24) | (b2 << 16) | (b1 << 8) | b0) >>> 0;
  const hi = (((matId >>> 3) & 0xff) << 16) | ((clamp(uvV | 0, 0, 255) << 8) | clamp(uvU | 0, 0, 255));
  return new Uint32Array([lo, hi >>> 0]);
}
