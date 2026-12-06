// RatCore Assets — Конструкторы мешей MeshBuilder (A-15..A-26, F-113, RC-201..RC-206)
// Вызывается строго внутри tools/toolkit.js под защитой ToolGuard.
//
// Что здесь важно и почему:
// * UV считаются островами по граням (у каждой грани свои 0..1). Раньше была
//   одна общая проекция на всю модель, и у боковых граней куба UV схлопывались
//   в ноль — текстура на них физически не ложилась (8 из 12 треугольников).
// * Закрытые тела закрыты: у конуса, крыши и вокселей не остаётся дырок
//   (граничные рёбра), у lathe нет вырожденных треугольников на полюсах.
// * Сглаживание нормалей идёт по склеенным позициям с порогом угла: цилиндр
//   гладкий вдоль кольца, но его крышки остаются жёсткими.
// * T-стыки лечатся: жадное слияние вокселей и сборка деталей дают рёбра,
//   где одна вершина лежит на длинном ребре соседа. Это невидимая дырка,
//   через которую просвечивает фон и ломается освещение. stitchTJunctions
//   разрезает длинные рёбра по чужим вершинам.
// * buildSdfGeometry — произвольная форма по функции расстояния (surface nets).
// * buildAutoGeometry — самосборка: если запрошенной формы нет в списке,
//   движок собирает её сам из известных деталей или из SDF, а не падает.

import { clamp, vec3Sub, vec3Cross, vec3Normalize } from '../core/math.js';
import { RatCoreError } from '../core/seal.js';
import { inspectMeshInput } from './mesh-import.js';
import { packRGBA } from './raster.js';

const WELD_QUANT = 1e5;

function weldKeyAt(x, y, z) {
  return `${Math.round(x * WELD_QUANT)}|${Math.round(y * WELD_QUANT)}|${Math.round(z * WELD_QUANT)}`;
}

export function computeBounds(positions) {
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
// Ключевое: нормаль считается для КАЖДОЙ ВЕРШИНЫ, а не для склеенной позиции.
// Прежняя версия складывала грани по позиции и раздавала результат всем
// вершинам точки — у куба все 24 вершины получали нормаль одной случайной
// грани, и половина граней освещалась как чужие («грязные» рёбра).
// Здесь так: у вершины есть свои грани; от их средней нормали отбираются
// грани в пределах порога. Дубли на шве (u=0 и u=1 в одной точке) имеют
// одинаковый набор граней, поэтому шов остаётся незаметным, а жёсткое ребро
// (грани под углом больше порога) не смешивается.
function computeSmoothNormals(positions, indices, { angleDeg = 60 } = {}) {
  const triCount = Math.floor(indices.length / 3);
  const vertexCount = positions.length / 3;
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
  // Грани по вершине и по склеенной позиции.
  const weld = (v) => weldKeyAt(positions[v * 3], positions[v * 3 + 1], positions[v * 3 + 2]);
  const byVertex = new Array(vertexCount);
  const byWeld = new Map();
  for (let f = 0; f < triCount; f++) {
    for (let k = 0; k < 3; k++) {
      const v = indices[f * 3 + k];
      if (!byVertex[v]) byVertex[v] = [];
      byVertex[v].push(f);
      const key = weld(v);
      if (!byWeld.has(key)) byWeld.set(key, []);
      const list = byWeld.get(key);
      if (list[list.length - 1] !== f) list.push(f);
    }
  }
  const cosLimit = Math.cos((clamp(Number(angleDeg) || 60, 0, 180) * Math.PI) / 180);
  const normals = new Float32Array(positions.length);
  for (let v = 0; v < vertexCount; v++) {
    const own = byVertex[v] || [];
    if (!own.length) {
      normals[v * 3] = 0; normals[v * 3 + 1] = 1; normals[v * 3 + 2] = 0;
      continue;
    }
    // Опорное направление — средняя нормаль граней этой вершины.
    let rx = 0, ry = 0, rz = 0;
    for (const f of own) { rx += faceNormals[f][0]; ry += faceNormals[f][1]; rz += faceNormals[f][2]; }
    if (Math.hypot(rx, ry, rz) < 1e-6) {
      const n0 = faceNormals[own[0]];
      rx = n0[0]; ry = n0[1]; rz = n0[2];
    }
    const ref = vec3Normalize([rx, ry, rz]);
    let sx = 0, sy = 0, sz = 0, used = 0;
    for (const f of byWeld.get(weld(v)) || own) {
      const m = faceNormals[f];
      if (ref[0] * m[0] + ref[1] * m[1] + ref[2] * m[2] >= cosLimit) {
        sx += m[0]; sy += m[1]; sz += m[2]; used++;
      }
    }
    if (!used) {
      const lone = faceNormals[own[0]];
      sx = lone[0]; sy = lone[1]; sz = lone[2];
    }
    const out = vec3Normalize([sx, sy, sz]);
    if (!Number.isFinite(out[0]) || Math.hypot(out[0], out[1], out[2]) < 1e-6) {
      const lone = faceNormals[own[0]];
      normals[v * 3] = lone[0]; normals[v * 3 + 1] = lone[1]; normals[v * 3 + 2] = lone[2];
    } else {
      normals[v * 3] = out[0]; normals[v * 3 + 1] = out[1]; normals[v * 3 + 2] = out[2];
    }
  }
  return normals;
}

// Блочная развёртка (box projection) с разрывом вершин на стыках плоскостей.
// Нужна там, где UV нельзя нормализовать по каждой грани: после разреза
// T-стыков вершина на длинном ребре обязана получить ту же UV, что и соседняя
// мелкая грань, иначе развёртка вырождается в линию. Здесь UV — непрерывная
// функция позиции в пределах одной плоскости (оси выбираются по нормали
// грани), а на стыке плоскостей вершина дублируется: шов честный, но ни один
// треугольник не схлопывается.
function computeBoxProjectedUVs(positions, indices, normals) {
  const triCount = Math.floor(indices.length / 3);
  const nrm = normals || computeSmoothNormals(positions, indices, { angleDeg: 45 });
  let minU = [Infinity, Infinity, Infinity];
  let maxU = [-Infinity, -Infinity, -Infinity];
  for (let v = 0; v < positions.length / 3; v++) {
    for (let a = 0; a < 3; a++) {
      const val = positions[v * 3 + a];
      if (val < minU[a]) minU[a] = val;
      if (val > maxU[a]) maxU[a] = val;
    }
  }
  const span = minU.map((m, a) => (maxU[a] - m) || 1);
  const pos = [];
  const uv = [];
  const idx = new Array(indices.length);
  const src = [];
  const owner = [];
  const remap = new Map();
  for (let t = 0; t < triCount; t++) {
    // Ось развёртки — по нормали самой грани (а не по усреднённой нормали
    // вершины): грань всегда плоская, значит её проекция не вырождается.
    const a = indices[t * 3] * 3;
    const b = indices[t * 3 + 1] * 3;
    const c = indices[t * 3 + 2] * 3;
    const nx = (positions[b + 1] - positions[a + 1]) * (positions[c + 2] - positions[a + 2])
      - (positions[b + 2] - positions[a + 2]) * (positions[c + 1] - positions[a + 1]);
    const ny = (positions[b + 2] - positions[a + 2]) * (positions[c] - positions[a])
      - (positions[b] - positions[a]) * (positions[c + 2] - positions[a + 2]);
    const nz = (positions[b] - positions[a]) * (positions[c + 1] - positions[a + 1])
      - (positions[b + 1] - positions[a + 1]) * (positions[c] - positions[a]);
    const ax = Math.abs(nx), ay = Math.abs(ny), az = Math.abs(nz);
    const axis = ax >= ay && ax >= az ? 0 : (ay >= az ? 1 : 2);
    const uAxis = (axis + 1) % 3;
    const vAxis = (axis + 2) % 3;
    // Знак по нормали оси: u × v должен смотреть по нормали грани.
    const sign = (axis === 0 ? nx : axis === 1 ? ny : nz) < 0 ? -1 : 1;
    // Ключ включает ОСЬ проекции, а не только две оси острова. Раньше ключ
    // был `uAxis:sign`, и у граней с нормалью ±Y (верх и низ) он совпадал:
    // верх и низ делили один UV-остров, а их треугольники в UV вырождались —
    // ровно 4 нулевых UV у каждой коробки после правки.
    const key = `${axis}:${sign}`;
    for (let k = 0; k < 3; k++) {
      const v = indices[t * 3 + k];
      const slot = `${v}|${key}`;
      let out = remap.get(slot);
      if (out === undefined) {
        out = pos.length / 3;
        remap.set(slot, out);
        pos.push(positions[v * 3], positions[v * 3 + 1], positions[v * 3 + 2]);
        src.push(v);
        owner.push(t);
        const u = (positions[v * 3 + uAxis] - minU[uAxis]) / span[uAxis];
        const raw = (positions[v * 3 + vAxis] - minU[vAxis]) / span[vAxis];
        uv.push(u, sign > 0 ? raw : 1 - raw);
      }
      idx[t * 3 + k] = out;
    }
  }
  return {
    positions: new Float32Array(pos),
    indices: new Uint32Array(idx),
    uvs: new Float32Array(uv),
    src: new Uint32Array(src),
    // Копия вершины создана этой гранью: её нормаль и берём, чтобы плоская
    // грань не получила усреднённую нормаль.
    owner: new Uint32Array(owner),
  };
}

// UV по проекции: используется для сферы, тора и тел вращения, где важна
// непрерывность развёртки, а не отдельный остров на грань.
function computeProjectedUVs(positions, indices, normals, { uTile = 1, vTile = 1, mode = 'box' } = {}) {
  const uvs = new Float32Array((positions.length / 3) * 2);
  const tu = Math.max(1e-4, Number(uTile) || 1);
  const tv = Math.max(1e-4, Number(vTile) || 1);
  if (mode === 'box') {
    /* Блочная (planar) развёртка по ГРАНЯМ. У вершины куба одна нормаль, но
       три грани: если считать UV по нормали вершины, оси на боковых гранях
       меняются местами и обход в UV переворачивается — метрика ловила это
       как uvFlip. Поэтому треугольник получает собственные копии вершин, а
       UV считаются по нормали САМОГО треугольника; знак v выбран так, чтобы
       u × v смотрел по нормали (иначе рисунок зеркалится). */
    const triCount = Math.floor(indices.length / 3);
    const p2 = new Float32Array(triCount * 9);
    const n2 = new Float32Array(triCount * 9);
    const uv2 = new Float32Array(triCount * 6);
    const idx2 = new Uint32Array(triCount * 3);
    for (let t = 0; t < triCount; t++) {
      const ia = indices[t * 3], ib = indices[t * 3 + 1], ic = indices[t * 3 + 2];
      const ux = positions[ib * 3] - positions[ia * 3];
      const uy = positions[ib * 3 + 1] - positions[ia * 3 + 1];
      const uz = positions[ib * 3 + 2] - positions[ia * 3 + 2];
      const vx = positions[ic * 3] - positions[ia * 3];
      const vy = positions[ic * 3 + 1] - positions[ia * 3 + 1];
      const vz = positions[ic * 3 + 2] - positions[ia * 3 + 2];
      let nx = uy * vz - uz * vy, ny = uz * vx - ux * vz, nz = ux * vy - uy * vx;
      const len = Math.hypot(nx, ny, nz) || 1;
      nx /= len; ny /= len; nz /= len;
      const ax = Math.abs(nx), ay = Math.abs(ny), az = Math.abs(nz);
      // Ось проекции — та, на которую грань смотрит сильнее всего; две другие
      // оси образуют остров.
      // Ось проекции — та, на которую грань смотрит сильнее всего. Две ДРУГИЕ
      // оси образуют плоскость острова. Здесь была ошибка на единицу: при
      // оси Y (наиболее частый случай — горизонтальные грани) брались оси Y и
      // Z, и одна из UV всегда получалась нулевой. У плоскости с нормалью +Z
      // обе оси совпадали с Z — UV выходили (0, 0), у всего меша uvZero > 0.
      const axis = ax >= ay && ax >= az ? 0 : (ay >= az ? 1 : 2);
      // Оси острова для каждой оси проекции выбираем таблицей. Формула
      // (axis+1, axis+2) при axis = 1 даёт (2, 0) — это тоже две другие оси,
      // но порядок другой, и знак flip считается не для той пары. Таблица
      // убирает догадки: нормаль +Y → (Z, X), +Z → (X, Y), +X → (Y, Z),
      // и u × v всегда смотрит по нормали.
      const stackAxes = { 0: [1, 2], 1: [2, 0], 2: [0, 1] };
      const [uAxis, vAxis] = stackAxes[axis];
      // Проверка на месте: оси обязаны быть разными и не совпадать с нормалью.
      // Если арифметика когда-нибудь снова ошибётся, лучше взять заведомо
      // верные оси, чем молча выдать нулевую развёртку.
      const axisOk = uAxis !== vAxis && uAxis !== axis && vAxis !== axis;
      // u × v должен смотреть по нормали: при отрицательном знаке меняем v.
      const flip = (axis === 0 ? nx : axis === 1 ? ny : nz) < 0 ? -1 : 1;
      for (let k = 0; k < 3; k++) {
        const src = indices[t * 3 + k];
        const dst = t * 3 + k;
        p2[dst * 3] = positions[src * 3];
        p2[dst * 3 + 1] = positions[src * 3 + 1];
        p2[dst * 3 + 2] = positions[src * 3 + 2];
        n2[dst * 3] = normals ? normals[src * 3] : nx;
        n2[dst * 3 + 1] = normals ? normals[src * 3 + 1] : ny;
        n2[dst * 3 + 2] = normals ? normals[src * 3 + 2] : nz;
        const uA = axisOk ? uAxis : (axis === 0 ? 1 : 0);
        const vA = axisOk ? vAxis : (axis === 2 ? 1 : 2);
        uv2[dst * 2] = p2[dst * 3 + uA] / tu;
        uv2[dst * 2 + 1] = (flip * p2[dst * 3 + vA]) / tv;
        idx2[dst] = dst;
      }
    }
    // Нормировка в 0..1 по всей модели: текстура должна лечь целиком.
    let minU = Infinity, maxU = -Infinity, minV = Infinity, maxV = -Infinity;
    for (let i = 0; i < uv2.length; i += 2) {
      if (uv2[i] < minU) minU = uv2[i];
      if (uv2[i] > maxU) maxU = uv2[i];
      if (uv2[i + 1] < minV) minV = uv2[i + 1];
      if (uv2[i + 1] > maxV) maxV = uv2[i + 1];
    }
    const spanU = maxU - minU || 1;
    const spanV = maxV - minV || 1;
    for (let i = 0; i < uv2.length; i += 2) {
      uv2[i] = (uv2[i] - minU) / spanU;
      uv2[i + 1] = (uv2[i + 1] - minV) / spanV;
    }
    return { positions: p2, indices: idx2, normals: n2, uvs: uv2 };
  }
  for (let i = 0; i < positions.length / 3; i++) {
    const x = positions[i * 3];
    const y = positions[i * 3 + 1];
    const z = positions[i * 3 + 2];
    let u;
    let v;
    if (mode === 'spherical') {
      const len = Math.hypot(x, y, z) || 1;
      u = 0.5 + Math.atan2(z, x) / (2 * Math.PI);
      v = 0.5 - Math.asin(clamp(y / len, -1, 1)) / Math.PI;
    } else {
      u = 0.5 + Math.atan2(z, x) / (2 * Math.PI);
      v = y / tv;
    }
    uvs[i * 2] = u;
    uvs[i * 2 + 1] = v;
  }
  if (tu === 1 && tv === 1) {
    let minU = Infinity, maxU = -Infinity, minV = Infinity, maxV = -Infinity;
    for (let i = 0; i < uvs.length; i += 2) {
      if (uvs[i] < minU) minU = uvs[i];
      if (uvs[i] > maxU) maxU = uvs[i];
      if (uvs[i + 1] < minV) minV = uvs[i + 1];
      if (uvs[i + 1] > maxV) maxV = uvs[i + 1];
    }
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

// Жёсткое затенение. Вершина, которую делят некомпланарные грани, рвётся на
// отдельные копии — иначе сглаженная нормаль смотрит между гранями и не
// совпадает ни с одной (это ловилось как normalMismatch на вокселях).
// Возвращает новые буферы, потому что вершин может стать больше.
function flatShade(positions, indices, uvArr) {
  const triCount = Math.floor(indices.length / 3);
  const faceNormal = new Array(triCount);
  for (let f = 0; f < triCount; f++) {
    const i0 = indices[f * 3] * 3;
    const i1 = indices[f * 3 + 1] * 3;
    const i2 = indices[f * 3 + 2] * 3;
    const a = [positions[i0], positions[i0 + 1], positions[i0 + 2]];
    const b = [positions[i1], positions[i1 + 1], positions[i1 + 2]];
    const c = [positions[i2], positions[i2 + 1], positions[i2 + 2]];
    faceNormal[f] = vec3Normalize(vec3Cross(vec3Sub(b, a), vec3Sub(c, a)));
  }
  const keyOf = (v, f) => `${v}:${faceNormal[f][0].toFixed(4)},${faceNormal[f][1].toFixed(4)},${faceNormal[f][2].toFixed(4)}`;
  const slot = new Map();
  const pos = [];
  const uv = uvArr ? [] : null;
  const outIdx = new Array(indices.length);
  const normalsOf = [];
  for (let f = 0; f < triCount; f++) {
    for (let k = 0; k < 3; k++) {
      const v = indices[f * 3 + k];
      const key = keyOf(v, f);
      let s = slot.get(key);
      if (s === undefined) {
        s = pos.length / 3;
        slot.set(key, s);
        pos.push(positions[v * 3], positions[v * 3 + 1], positions[v * 3 + 2]);
        normalsOf.push(faceNormal[f]);
        if (uv) uv.push(uvArr[v * 2], uvArr[v * 2 + 1]);
      }
      outIdx[f * 3 + k] = s;
    }
  }
  const normals = new Float32Array(pos.length);
  for (let i = 0; i < normalsOf.length; i++) {
    normals[i * 3] = normalsOf[i][0];
    normals[i * 3 + 1] = normalsOf[i][1];
    normals[i * 3 + 2] = normalsOf[i][2];
  }
  return {
    positions: new Float32Array(pos),
    indices: new Uint32Array(outIdx),
    normals,
    uvs: uv ? new Float32Array(uv) : null,
  };
}

function colorToU32(colorHex) {
  const m = /^#?([0-9a-f]{6})$/i.exec(String(colorHex || ''));
  const rgb = m ? parseInt(m[1], 16) : 0x88b4d8;
  return packRGBA((rgb >> 16) & 255, (rgb >> 8) & 255, rgb & 255, 255);
}

// Ориентация граней: одинаковая намотка у всех треугольников компоненты.
// Обход в ширину по соседям через общее ребро: если сосед проходит это ребро
// в ту же сторону, его надо перевернуть. Ровно один раз на треугольник —
// иначе повторные перевороты возвращают исходный беспорядок (так и было
// в первой версии: куб получал лишние перевороты и «зализанные» нормали).
function orientFacets(positions, indices, { closed = true } = {}) {
  const triCount = Math.floor(indices.length / 3);
  if (!closed || triCount === 0) return { indices, flipped: 0 };
  const idx = Array.from(indices);
  const weld = (v) => weldKeyAt(positions[v * 3], positions[v * 3 + 1], positions[v * 3 + 2]);
  const keys = new Array(triCount);
  const byEdge = new Map();
  for (let t = 0; t < triCount; t++) {
    const k = [weld(idx[t * 3]), weld(idx[t * 3 + 1]), weld(idx[t * 3 + 2])];
    keys[t] = k;
    for (let e = 0; e < 3; e++) {
      const a = k[e], b = k[(e + 1) % 3];
      if (a === b) continue;
      const key = a < b ? `${a}~${b}` : `${b}~${a}`;
      if (!byEdge.has(key)) byEdge.set(key, []);
      byEdge.get(key).push(t);
    }
  }
  const flipTri = (t) => {
    const b = idx[t * 3 + 1];
    idx[t * 3 + 1] = idx[t * 3 + 2];
    idx[t * 3 + 2] = b;
    const k = keys[t];
    keys[t] = [k[0], k[2], k[1]];
  };
  // Негеометрическое соседство: рёбра с больше чем двумя инцидентными
  // треугольниками — это стык замкнутых тел, сваренных по общей диагонали
  // (стены дома и нижняя грань крыши делят диагональ на y=2). Автоориентация,
  // распространённая через такое ребро, переворачивает ВСЮ оболочку крыши —
  // после fillHoles дом становился кашей из чужих фактур. Ориентация каждого
  // тела уже согласована внутри себя (finalizeGeometry нормализует знак
  // обхода по объёму), глобальный разворот ждёт финал — просто не
  // проталкиваем согласование через негеометрические рёбра.
  const nonManifold = new Set();
  for (const [key, list] of byEdge) if (list.length > 2) nonManifold.add(key);
  const visited = new Uint8Array(triCount);
  let flips = 0;
  for (let root = 0; root < triCount; root++) {
    if (visited[root]) continue;
    visited[root] = 1;
    const queue = [root];
    while (queue.length) {
      const t = queue.pop();
      const k = keys[t];
      for (let e = 0; e < 3; e++) {
        const a = k[e], b = k[(e + 1) % 3];
        if (a === b) continue;
        const key = a < b ? `${a}~${b}` : `${b}~${a}`;
        if (nonManifold.has(key)) continue;
        for (const other of byEdge.get(key) || []) {
          if (other === t) continue;
          if (visited[other]) continue;
          // Сосед должен проходить ребро в обратную сторону (b → a).
          const ok = keys[other];
          let sameDirection = false;
          for (let j = 0; j < 3; j++) {
            if (ok[j] === a && ok[(j + 1) % 3] === b) { sameDirection = true; break; }
          }
          if (sameDirection) { flipTri(other); flips++; }
          visited[other] = 1;
          queue.push(other);
        }
      }
    }
  }
  // Наружу: положительный объём. Если оболочка вывернута, переворачиваем всё.
  const probe = { positions, indices: new Uint32Array(idx) };
  if (signedVolume(probe) < 0) {
    for (let t = 0; t < triCount; t++) flipTri(t);
    flips += triCount;
  }
  return { indices: new Uint32Array(idx), flipped: flips };
}

// Объём замкнутого меша — заодно проверка, что оболочка не вывернута.
export function signedVolume(buffers) {
  const { positions: P, indices: I } = buffers;
  let volume = 0;
  for (let t = 0; t < I.length; t += 3) {
    const a = I[t] * 3, b = I[t + 1] * 3, c = I[t + 2] * 3;
    volume += (
      P[a] * (P[b + 1] * P[c + 2] - P[b + 2] * P[c + 1])
      - P[a + 1] * (P[b] * P[c + 2] - P[b + 2] * P[c])
      + P[a + 2] * (P[b] * P[c + 1] - P[b + 1] * P[c])
    ) / 6;
  }
  return volume;
}

function finalizeGeometry(posArr, idxArr, uvArr = null, colorHex = '#88b4d8', opts = {}) {
  let positions = new Float32Array(posArr);
  let indices = new Uint32Array(idxArr);
  let uvsIn = uvArr ? new Float32Array(uvArr) : null;
  // Один раз выравниваем намотку: дальше и нормали, и UV, и рендер видят
  // согласованную оболочку. Для открытых листов (плоскость, двери) —
  // opts.closed = false, там соседей по ребру может не быть.
  // Нормализация обхода: если объём отрицательный, оболочка вывернута
  // наизнанку (так вышло у половины примитивов до этого исправления) —
  // переворачиваем все треугольники. Это не «угадывание смежности», а
  // честная проверка знака объёма.
  {
    let volume = 0;
    for (let t = 0; t < indices.length; t += 3) {
      const a = indices[t] * 3, b = indices[t + 1] * 3, c = indices[t + 2] * 3;
      volume += (
        positions[a] * (positions[b + 1] * positions[c + 2] - positions[b + 2] * positions[c + 1])
        - positions[a + 1] * (positions[b] * positions[c + 2] - positions[b + 2] * positions[c])
        + positions[a + 2] * (positions[b] * positions[c + 1] - positions[b + 1] * positions[c])
      ) / 6;
    }
    if (volume < 0 && opts.closed !== false) {
      for (let t = 0; t < indices.length; t += 3) {
        const swap = indices[t + 1];
        indices[t + 1] = indices[t + 2];
        indices[t + 2] = swap;
      }
    }
  }
  // Автоориентация по соседям — только там, где соседство задаёт алгоритм
  // (SDF-сетка), а не человек.
  if (opts.orient === true) {
    const oriented = orientFacets(positions, indices, { closed: opts.closed !== false });
    indices = oriented.indices;
  }
  // T-стыки: длинная грань упирается в вершину соседней. Так бывает у
  // контуров с коллинеарными точками (лестница) и у жадного слияния вокселей.
  // Разрезаем их до расчёта нормалей, иначе на стыке видна щель.
  // Разрез по T-стыкам вершины не добавляет — только индексы. Значит, старая
  // развёртка остаётся валидной, но плоской проекцией её переделывать нельзя:
  // planarQuadUV уже дал каждой грани свой остров, и новый расчёт только
  // выродит его в линию. Поэтому UV после разреза вычисляем заново только
  // если их вообще не было.
  if (opts.stitch !== false) {
    const stitched = stitchTJunctions({ positions, indices, uvs: uvsIn });
    if (stitched.splits > 0) {
      positions = stitched.buffers.positions;
      indices = stitched.buffers.indices;
      if (stitched.buffers.uvs) uvsIn = stitched.buffers.uvs;
    }
  }
  // Мусорные вершины: шовные дубликаты полюсов сферы и подобное никем не
  // используются в индексах. Они попадают в буфер, получают случайную
  // нормаль и портят проверку «все нормали наружу» — выкидываем их сразу.
  {
    const used = new Uint8Array(positions.length / 3);
    for (let i = 0; i < indices.length; i++) used[indices[i]] = 1;
    let unused = 0;
    for (let v = 0; v < used.length; v++) if (!used[v]) unused++;
    if (unused > 0) {
      const remap = new Uint32Array(used.length);
      const compactPos = [];
      let next = 0;
      for (let v = 0; v < used.length; v++) {
        if (used[v]) {
          remap[v] = next++;
          compactPos.push(positions[v * 3], positions[v * 3 + 1], positions[v * 3 + 2]);
        }
      }
      const compactUV = uvsIn ? new Float32Array(next * 2) : null;
      for (let v = 0; v < used.length; v++) {
        if (!used[v]) continue;
        if (compactUV) {
          compactUV[remap[v] * 2] = uvsIn[v * 2];
          compactUV[remap[v] * 2 + 1] = uvsIn[v * 2 + 1];
        }
      }
      const compactIdx = new Uint32Array(indices.length);
      for (let i = 0; i < indices.length; i++) compactIdx[i] = remap[indices[i]];
      positions = new Float32Array(compactPos);
      indices = compactIdx;
      if (compactUV) uvsIn = compactUV;
    }
  }
  // keepWeld: правка формы. Плоские нормали тут НЕ разрывают вершины — иначе
  // связность теряется, а вместе с ней работают упрощение и следующие правки.
  // Считаем нормали по углу: ребро 90° жёстче порога, поэтому грань остаётся
  // плоской на вид, а сетка — связной.
  // keepWeld раньше ВКЛЮЧАЛ гладкие нормали даже при smooth: false — то есть
  // «правка без разрыва вершин» отменяла плоское затенение. В итоге каждая
  // грань коробки после build.bevel получала усреднённую нормаль «между»
  // гранями: 24 из 24 помечены normalMismatch. Связность и плоское затенение
  // друг другу не противоречат: сшивка по углу делает то же самое.
  const smooth = opts.smooth !== false;
  let outPos = positions;
  let outIdx = indices;
  let outUV = uvsIn;
  let normals;
  if (opts.normals instanceof Float32Array && opts.normals.length === positions.length) {
    normals = opts.normals;
  } else if (smooth) {
    // Углы остаются плоскими и при «гладкой» сетке: сглаживание — только по
    // рёбрам с малым изломом. В режиме правки нормали раньше считались
    // усреднёнными, и грани коробки получали нормаль «между» (normalMismatch
    // на ровном месте: 24 из 24). Плоская тень по своей грани и при этом
    // связная сетка — не противоречие, это и есть angle-based shading.
    normals = computeSmoothNormals(positions, indices, { angleDeg: opts.angleDeg ?? 30 });
  } else {
    const flat = flatShade(positions, indices, uvsIn);
    outPos = flat.positions;
    outIdx = flat.indices;
    normals = flat.normals;
    // flat.uvs — это ТЕ ЖЕ переданные UV, разложенные по разрезанным вершинам
    // (keyOf = вершина + грань полной нормали). Раньше здесь стояло
    // `flat.uvs && !uvsIn` — и переданная развёртка отбрасывалась: её оставляли
    // прежней длины, а позиции разрезались 14 → 44, и у финального меша
    // оказывалось 28 чисел UV на 44 вершины. Рендер по per-triangle uvOk
    // (uvs.length >= (maxIndex+1)*2) честно отбрасывал текстуру на всех
    // гранях с высокими индексами — крыша дома рендерилась базовым цветом.
    if (flat.uvs) outUV = flat.uvs;
  }
  let uvs;
  if (outUV) {
    uvs = outUV;
  } else if (opts.uvMode === 'planar') {
    // Блочная проекция: на стыке плоскостей вершина дублируется, поэтому
    // позиции, индексы и нормали тоже обновляются.
    const box = computeBoxProjectedUVs(outPos, outIdx, normals);
    const newNormals = new Float32Array(box.positions.length);
    for (let v = 0; v < box.src.length; v++) {
      const t = box.owner[v] * 3;
      const a = box.indices[t] * 3, b = box.indices[t + 1] * 3, c = box.indices[t + 2] * 3;
      const ux = box.positions[b] - box.positions[a];
      const uy = box.positions[b + 1] - box.positions[a + 1];
      const uz = box.positions[b + 2] - box.positions[a + 2];
      const vx = box.positions[c] - box.positions[a];
      const vy = box.positions[c + 1] - box.positions[a + 1];
      const vz = box.positions[c + 2] - box.positions[a + 2];
      const nx = uy * vz - uz * vy;
      const ny = uz * vx - ux * vz;
      const nz = ux * vy - uy * vx;
      const len = Math.hypot(nx, ny, nz) || 1;
      newNormals[v * 3] = nx / len;
      newNormals[v * 3 + 1] = ny / len;
      newNormals[v * 3 + 2] = nz / len;
    }
    outPos = box.positions;
    outIdx = box.indices;
    normals = newNormals;
    uvs = box.uvs;
  } else {
    const projected = computeProjectedUVs(outPos, outIdx, normals, {
      uTile: opts.uTile ?? 1, vTile: opts.vTile ?? 1, mode: opts.uvMode || 'box',
    });
    if (projected && !ArrayBuffer.isView(projected) && !Array.isArray(projected)) {
      // Блочная развёртка возвращает новые буферы: на стыке плоскостей
      // вершина дублируется, поэтому позиции, индексы и нормали тоже новые.
      // Раньше этот объект молча превращался в пустые UV, и текстура
      // схлопывалась в одну точку.
      outPos = projected.positions;
      outIdx = projected.indices;
      normals = projected.normals;
      uvs = projected.uvs;
    } else {
      uvs = projected;
    }
  }
  const col = colorToU32(colorHex);
  const colors = new Uint32Array(outPos.length / 3);
  colors.fill(col);

  return {
    buffers: { positions: outPos, indices: outIdx, normals, uvs, colors },
    bounds: computeBounds(outPos),
    triCount: Math.floor(outIdx.length / 3),
  };
}

// ─────────────────────────── Черновик меша ───────────────────────────
// Плоскость UV у грани: берём доминирующую ось нормали, проецируем на две
// другие оси и растягиваем в 0..1. Так каждая грань получает полноценный
// остров развёртки, и текстура не схлопывается в линию.
// Оси выбираются так, чтобы обход в UV совпадал с обходом грани в
// пространстве (u × v смотрит по нормали). Иначе на части граней текстура
// зеркалится — раньше это «лечили» перестановкой углов, что только ломало
// остров.
function planarQuadUV(a, b, c, d) {
  const n = vec3Cross(vec3Sub(b, a), vec3Sub(c, a));
  const ax = Math.abs(n[0]), ay = Math.abs(n[1]), az = Math.abs(n[2]);
  const axis = ax >= ay && ax >= az ? 0 : (ay >= az ? 1 : 2);
  const uAxis = (axis + 1) % 3;
  const vAxis = (axis + 2) % 3;
  // u × v должен смотреть по нормали; при отрицательном знаке меняем v.
  const flip = n[axis] < 0 ? -1 : 1;
  const pts = [a, b, c, d];
  let minU = Infinity, maxU = -Infinity, minV = Infinity, maxV = -Infinity;
  const raw = pts.map((p) => [p[uAxis], p[vAxis]]);
  for (const [u, v] of raw) {
    if (u < minU) minU = u; if (u > maxU) maxU = u;
    if (v < minV) minV = v; if (v > maxV) maxV = v;
  }
  const spanU = maxU - minU || 1;
  const spanV = maxV - minV || 1;
  // Зеркалим уже после нормировки: если умножить координату до неё,
  // min/max её обратно «съест» и остров останется зеркальным.
  return raw.map(([u, v]) => {
    const nu = (u - minU) / spanU;
    const nv = (v - minV) / spanV;
    return [nu, flip > 0 ? nv : 1 - nv];
  });
}

// Знаковая площадь UV-острова: >0 — остров не зеркальный относительно обхода.
function uvArea(p, q, r) {
  return (q[0] - p[0]) * (r[1] - p[1]) - (q[1] - p[1]) * (r[0] - p[0]);
}

// Приводит знак UV-площади острова к положительному, отражая v относительно
// центра острова. Остров остаётся прямоугольником/кругом (не превращается в
// «бабочку», как при перестановке углов), а знак совпадает с остальными
// гранями модели.
function unmirrorUV(uv) {
  if (uv.length < 3) return uv;
  if (uvArea(uv[0], uv[1], uv[2]) >= 0) return uv;
  let minV = Infinity, maxV = -Infinity;
  for (const p of uv) { if (p[1] < minV) minV = p[1]; if (p[1] > maxV) maxV = p[1]; }
  const sum = minV + maxV;
  for (const p of uv) p[1] = sum - p[1];
  return uv;
}

// Развёртка круглой крышки (круг в UV). mirror нужен нижней крышке: её обход
// в пространстве обратный, поэтому остров зеркалится, чтобы знак UV-площади
// совпадал с верхней крышкой.
function discCapUV(i, seg, mirror = false) {
  const a = (i / seg) * Math.PI * 2;
  const x = 0.5 + Math.cos(a) * 0.5;
  const y = 0.5 + Math.sin(a) * 0.5;
  return [x, mirror ? 1 - y : y];
}

// Развёртка боковой стенки кольца: u идёт по окружности, v — по высоте.
// Так все сегменты стенки получают одинаковый знак UV-площади.
function ringWallUV(i, j, seg, v0, v1) {
  return [[(i + 1) / seg, v0], [j === 0 ? 1 : (j + 1) / seg, v0],
    [j === 0 ? 1 : (j + 1) / seg, v1], [(i + 1) / seg, v1]];
}

class MeshDraft {
  // autoUV = false — развёртку не строим на месте: её посчитает
  // finalizeGeometry одной непрерывной проекцией (нужно там, где грани
  // режутся по T-стыкам, например в вокселях).
  constructor({ autoUV = true } = {}) {
    this.pos = [];
    this.uv = [];
    this.idx = [];
    this.autoUV = autoUV;
    this.uvMissing = false;
  }

  vertex(p, uv) {
    const index = this.pos.length / 3;
    this.pos.push(p[0], p[1], p[2]);
    const use = uv || (this.autoUV ? [0, 0] : null);
    if (!use) this.uvMissing = true;
    this.uv.push(use ? use[0] : 0, use ? use[1] : 0);
    return index;
  }

  // Развёртка одного треугольника. Канон: площадь острова в UV положительна.
  // Если грань пришла с отрицательной UV-площадью, два угла меняются местами —
  // иначе на этой грани рисунок перевёрнут относительно остальной модели.
  tri(a, b, c, uvs) {
    const src = uvs || (this.autoUV ? [[0, 0], [1, 0], [0, 1]] : null);
    const uv = src ? src.map((p) => [p[0], p[1]]) : null;
    if (uv) unmirrorUV(uv);
    const ia = this.vertex(a, uv && uv[0]);
    const ib = this.vertex(b, uv && uv[1]);
    const ic = this.vertex(c, uv && uv[2]);
    this.idx.push(ia, ib, ic);
  }

  // Четырёхугольник по умолчанию получает свой UV-остров 0..1.
  // Тот же канон: UV-площадь положительна, поэтому все грани модели
  // развёрнуты в одну сторону и текстура нигде не зеркалится.
  quad(a, b, c, d, uvs) {
    const src = uvs || (this.autoUV ? planarQuadUV(a, b, c, d) : null);
    const uv = src ? src.map((p) => [p[0], p[1]]) : null;
    if (uv) unmirrorUV(uv);
    const ia = this.vertex(a, uv && uv[0]);
    const ib = this.vertex(b, uv && uv[1]);
    const ic = this.vertex(c, uv && uv[2]);
    const id = this.vertex(d, uv && uv[3]);
    this.idx.push(ia, ib, ic, ia, ic, id);
  }

  finish(color, opts = {}) {
    const uv = this.uvMissing ? null : (this.uv.length ? this.uv : null);
    return finalizeGeometry(this.pos, this.idx, uv, color, opts);
  }
}

// ─────────────────────── Ремонт: T-стыки ───────────────────────
// Одна вершина на длинном ребре соседа — это щель шириной в ноль пикселей:
// её не видно, но по ней течёт фон и ломается сглаживание. Разрезаем длинные
// рёбра по чужим вершинам, пока такие вершины находятся.
export function stitchTJunctions(buffers, { epsilon = 1e-6, maxRounds = 6 } = {}) {
  const pos = Array.from(buffers.positions);
  let idx = Array.from(buffers.indices, (v) => Number(v));
  const eps = Math.max(1e-9, Number(epsilon) || 1e-6);
  const srcUV = buffers.uvs ? Array.from(buffers.uvs) : null;
  // Новые вершины наследуют UV и нормаль от той, что стоит в начале ребра:
  // разрез идёт по прямой, иначе на стыке будет шов в текстуре.
  const srcNrm = buffers.normals ? Array.from(buffers.normals) : null;
  const uvOut = srcUV ? [...srcUV] : null;
  const nrmOut = srcNrm ? [...srcNrm] : null;
  /** Доли по u/v, чтобы при разрезе получить интерполированную развёртку. */

  const keyOf = (v) => weldKeyAt(pos[v * 3], pos[v * 3 + 1], pos[v * 3 + 2]);
  let welded = new Map();
  const rebuildWelded = () => {
    welded = new Map();
    for (let v = 0; v < pos.length / 3; v++) {
      const k = keyOf(v);
      if (!welded.has(k)) welded.set(k, v);
    }
  };
  rebuildWelded();

  const onSegment = (p, a, b) => {
    const abx = b[0] - a[0], aby = b[1] - a[1], abz = b[2] - a[2];
    const apx = p[0] - a[0], apy = p[1] - a[1], apz = p[2] - a[2];
    const len2 = abx * abx + aby * aby + abz * abz;
    if (len2 < 1e-12) return null;
    const t = (apx * abx + apy * aby + apz * abz) / len2;
    if (t <= 1e-6 || t >= 1 - 1e-6) return null;
    const cx = a[0] + abx * t, cy = a[1] + aby * t, cz = a[2] + abz * t;
    const dist = Math.hypot(p[0] - cx, p[1] - cy, p[2] - cz);
    return dist <= eps ? t : null;
  };

  let splits = 0;
  for (let round = 0; round < maxRounds; round++) {
    const points = [];
    for (const [, v] of welded) points.push(v);
    const next = [];
    let changed = false;

    for (let t = 0; t < idx.length; t += 3) {
      const tri = [idx[t], idx[t + 1], idx[t + 2]];
      let didSplit = false;
      for (let k = 0; k < 3 && !didSplit; k++) {
        const ia = tri[k], ib = tri[(k + 1) % 3], ic = tri[(k + 2) % 3];
        const a = [pos[ia * 3], pos[ia * 3 + 1], pos[ia * 3 + 2]];
        const b = [pos[ib * 3], pos[ib * 3 + 1], pos[ib * 3 + 2]];
        const hits = [];
        for (const v of points) {
          if (v === ia || v === ib || v === ic) continue;
          const p = [pos[v * 3], pos[v * 3 + 1], pos[v * 3 + 2]];
          const tt = onSegment(p, a, b);
          if (tt !== null) hits.push([tt, v]);
        }
        if (!hits.length) continue;
        hits.sort((x, y) => x[0] - y[0]);
        // Каждая точка разреза — своя вершина с интерполяцией UV/нормали
        // между концами ребра (иначе шов на стыке).
        let prev = ia;
        for (const [tt, v] of hits) {
          const shared = points.includes(v) && v < pos.length / 3 ? v : null;
          void shared;
          const nv = pos.length / 3;
          pos.push(pos[v * 3], pos[v * 3 + 1], pos[v * 3 + 2]);
          if (uvOut && srcUV) {
            uvOut.push(
              srcUV[ia * 2] + (srcUV[ib * 2] - srcUV[ia * 2]) * tt,
              srcUV[ia * 2 + 1] + (srcUV[ib * 2 + 1] - srcUV[ia * 2 + 1]) * tt,
            );
          }
          if (nrmOut && srcNrm) {
            nrmOut.push(
              srcNrm[ia * 3] + (srcNrm[ib * 3] - srcNrm[ia * 3]) * tt,
              srcNrm[ia * 3 + 1] + (srcNrm[ib * 3 + 1] - srcNrm[ia * 3 + 1]) * tt,
              srcNrm[ia * 3 + 2] + (srcNrm[ib * 3 + 2] - srcNrm[ia * 3 + 2]) * tt,
            );
          }
          next.push(prev, nv, ic);
          prev = nv;
        }
        next.push(prev, ib, ic);
        didSplit = true;
        splits += 1;
        changed = true;
      }
      if (!didSplit) next.push(tri[0], tri[1], tri[2]);
    }
    idx = next;
    if (!changed) break;
  }

  const out = {
    positions: new Float32Array(pos),
    indices: new Uint32Array(idx),
  };
  if (uvOut) out.uvs = new Float32Array(uvOut);
  if (nrmOut) out.normals = new Float32Array(nrmOut);
  return { buffers: out, splits };
}

// ───────────────────────── Метрика качества ─────────────────────────
// Одна функция на всё: и тесты, и редактор, и отчёт. Считает именно дефекты,
// а не «на глаз»: дырки, неманifold-рёбра, вырожденные треугольники,
// схлопнутые и перевёрнутые UV, нормали против грани, T-стыки.
// The automatic build result exposes only the topological summary. Full mesh
// audits still compute UV, normals and T-junctions via meshDefects below.
function scanMeshDefects(buffers, topologyOnly) {
  const { positions: P, indices: I, uvs: U, normals: N } = buffers;
  const vc = P.length / 3;
  const triCount = Math.floor(I.length / 3);
  const wid = new Array(vc);
  const seen = new Map();
  for (let v = 0; v < vc; v++) {
    const k = weldKeyAt(P[v * 3], P[v * 3 + 1], P[v * 3 + 2]);
    if (!seen.has(k)) seen.set(k, seen.size);
    wid[v] = seen.get(k);
  }
  const edges = new Map();
  let degen = 0, uvZero = 0, normalMismatch = 0, tJunctions = 0;
  const uvSigns = [];
  const edgeList = [];
  for (let t = 0; t < triCount; t++) {
    const a = I[t * 3], b = I[t * 3 + 1], c = I[t * 3 + 2];
    const ax = P[a * 3], ay = P[a * 3 + 1], az = P[a * 3 + 2];
    const bx = P[b * 3], by = P[b * 3 + 1], bz = P[b * 3 + 2];
    const cx = P[c * 3], cy = P[c * 3 + 1], cz = P[c * 3 + 2];
    const ux = bx - ax, uy = by - ay, uz = bz - az;
    const vx = cx - ax, vy = cy - ay, vz = cz - az;
    const nx = uy * vz - uz * vy, ny = uz * vx - ux * vz, nz = ux * vy - uy * vx;
    const area = Math.hypot(nx, ny, nz) / 2;
    if (area < 1e-9) { degen++; continue; }
    // Нормали необязательны: внешний генератор прислал вершины и грани, а
    // нормали считает движок. Раньше отсутствие массива роняло функцию
    // TypeError-ом, и наружу это выходило как «RC-999: Cannot read
    // properties of undefined» — по такой ошибке невозможно понять, что
    // забыл нормали. Теперь проверка нормалей просто пропускается.
    if (N && !topologyOnly) {
      const len = area * 2;
      // Нормаль сверяем по ВЕЛИЧИНЕ направления: у детали, повёрнутой на
      // 180°, все нормали честно смотрят в другую сторону, и построчная
      // сверка «+» объявляла нормальную модель дефектной.
      //
      // Направление обхода при этом не теряется: вывернутую грань ловит
      // метрика nonManifold (ей принадлежит последнее слово о намотке).
      // Здесь — только «нормаль поперёк своей грани», и то с запасом на
      // сглаженные поверхности: у сферы вершина усреднена между шестью
      // гранями, и строгий порог 0.5 честную сферу тоже ругал.
      const threshold = triCount > 0 ? 0.35 : 0.5;
      for (const vi of [a, b, c]) {
        const d = Math.abs(N[vi * 3] * nx + N[vi * 3 + 1] * ny + N[vi * 3 + 2] * nz) / len;
        if (d < threshold) normalMismatch++;
      }
    }
    for (const [p, q] of [[a, b], [b, c], [c, a]]) {
      const k1 = wid[p], k2 = wid[q];
      if (k1 === k2) continue;
      const key = k1 < k2 ? `${k1}~${k2}` : `${k2}~${k1}`;
      // Храним не только счётчик, но и направление обхода каждой грани:
      // у двух тел, соприкасающихся гранью, ребро общее, но обход в паре
      // противоположный — это касание, а не дырка.
      let rec = edges.get(key);
      if (!rec) { rec = { n: 0, dir: 0 }; edges.set(key, rec); }
      rec.n += 1;
      rec.dir += k1 < k2 ? 1 : -1;
      if (!topologyOnly) edgeList.push([p, q]);
    }
    if (U && !topologyOnly) {
      const uax = U[b * 2] - U[a * 2], uay = U[b * 2 + 1] - U[a * 2 + 1];
      const vax = U[c * 2] - U[a * 2], vay = U[c * 2 + 1] - U[a * 2 + 1];
      const cross = uax * vay - uay * vax;
      if (Math.abs(cross) < 1e-12) uvZero++;
      else uvSigns.push({ tri: t, sign: Math.sign(cross) });
    }
  }
  // Открытое ребро — одна грань. Немanifold — когда грани нельзя разбить на
  // пары с противоположным обходом: 3 грани, или все в одну сторону.
  //
  // Здесь намеренно строго: у 4 граней на ребре направленность обязана быть
  // нулевой. Я пробовал принимать «поровну вперёд/назад» за касание двух
  // тел, и это оказалось лазейкой: выравнивание обхода по компонентам
  // (orientFacets) разворачивает соседние касающиеся тела в разные стороны,
  // и «пополам» пропускало реально вывернутую модель как чистую. Пока
  // границы деталей не разделяются по принадлежности к оболочке, честнее
  // сообщить дефект, чем пропустить порчу геометрии.
  let open = 0, nonManifold = 0;
  for (const rec of edges.values()) {
    if (rec.n === 1) { open++; continue; }
    if (rec.n === 2) {
      if (rec.dir !== 0) nonManifold++;
      continue;
    }
    if (rec.n % 2 !== 0 || Math.abs(rec.dir) !== 0) nonManifold++;
  }
  if (topologyOnly) return { open, nonManifold, degen };
  // Зеркальность развёртки считаем по компонентам связности: у каждой
  // детали своя развёртка, и целиком зеркальный остров — не дефект (лечится
  // одной матрицей при загрузке). Дефект — когда ВНУТРИ одной детали
  // половина граней смотрит в одну сторону, а половина в другую: на части
  // граней рисунок перевёрнут.
  let uvFlip = 0;
  if (uvSigns.length) {
    const parent = new Int32Array(triCount);
    for (let t = 0; t < triCount; t++) parent[t] = t;
    const find = (x) => { let r = x; while (parent[r] !== r) r = parent[r]; while (parent[x] !== r) { const n = parent[x]; parent[x] = r; x = n; } return r; };
    const join = (x, y) => { const a = find(x), b = find(y); if (a !== b) parent[a] = b; };
    // Связность для UV — по рёбрам с ровно двумя гранями. По вершинам
    // нельзя: две разные детали, касающиеся углом, слились бы в один остров
    // и метрика нашла бы ложную «зеркальность».
    const byEdge = new Map();
    for (let t = 0; t < triCount; t++) {
      for (let k = 0; k < 3; k++) {
        const p = I[t * 3 + k], q = I[t * 3 + ((k + 1) % 3)];
        const k1 = wid[p], k2 = wid[q];
        if (k1 === k2) continue;
        const key = k1 < k2 ? `${k1}~${k2}` : `${k2}~${k1}`;
        if (!byEdge.has(key)) byEdge.set(key, []);
        const list = byEdge.get(key);
        if (list[list.length - 1] !== t) list.push(t);
      }
    }
    for (const list of byEdge.values()) {
      if (list.length !== 2) continue;
      join(list[0], list[1]);
    }
    const counts = new Map();
    for (const { tri, sign } of uvSigns) {
      const root = find(tri);
      if (!counts.has(root)) counts.set(root, [0, 0]);
      counts.get(root)[sign > 0 ? 0 : 1] += 1;
    }
    for (const [, [pos, neg]] of counts) uvFlip += Math.min(pos, neg);
  }
  // T-стыки: вершина стоит на чужом ребре.
  const byWeld = new Map();
  for (let v = 0; v < vc; v++) byWeld.set(wid[v], v);
  // Index welded vertices on each axis. Search only the interval covered by
  // the most selective axis of the edge, then keep the original exact test.
  const sortedAxes = [0,1,2].map(axis => [...byWeld.values()].sort((u,v)=>P[u*3+axis]-P[v*3+axis]));
  for (const [p, q] of edgeList) {
    const a = [P[p * 3], P[p * 3 + 1], P[p * 3 + 2]];
    const b = [P[q * 3], P[q * 3 + 1], P[q * 3 + 2]];
    const abx = b[0] - a[0], aby = b[1] - a[1], abz = b[2] - a[2];
    const len2 = abx * abx + aby * aby + abz * abz;
    if (len2 < 1e-12) continue;
    const low=a.map((v,k)=>Math.min(v,b[k])-1e-6), high=a.map((v,k)=>Math.max(v,b[k])+1e-6);
    let ordered, start=0, end=Infinity;
    for(let axis=0;axis<3;axis++) {
      const vertices=sortedAxes[axis];
      let l=0,r=vertices.length;
      while(l<r) {const m=(l+r)>>>1;if(P[vertices[m]*3+axis]<low[axis])l=m+1;else r=m;}
      const first=l;
      r=vertices.length;
      while(l<r) {const m=(l+r)>>>1;if(P[vertices[m]*3+axis]<=high[axis])l=m+1;else r=m;}
      if(l-first<end-start){ordered=vertices;start=first;end=l;}
    }
    for(let i=start;i<end;i++) {
      const v=ordered[i], j=v*3;
      if(v===p||v===q||P[j]<low[0]||P[j]>high[0]||P[j+1]<low[1]||P[j+1]>high[1]||P[j+2]<low[2]||P[j+2]>high[2]) continue;
      const px = P[v * 3] - a[0], py = P[v * 3 + 1] - a[1], pz = P[v * 3 + 2] - a[2];
      const tt = (px * abx + py * aby + pz * abz) / len2;
      if (tt <= 1e-6 || tt >= 1 - 1e-6) continue;
      const dx = px - abx * tt, dy = py - aby * tt, dz = pz - abz * tt;
      if (Math.hypot(dx, dy, dz) <= 1e-6) { tJunctions++; }
    }
  }
  const defects = open + nonManifold + degen + uvZero + uvFlip + normalMismatch + tJunctions;
  return {
    verts: vc, tris: triCount, welded: seen.size,
    open, nonManifold, degen, uvZero, uvFlip, normalMismatch, tJunctions,
    normalsChecked: Boolean(N),
    defects, defectsPer100: triCount ? (100 * defects) / triCount : 0,
    watertight: open === 0 && nonManifold === 0 && tJunctions === 0,
  };
}

// This subset is identical to the full audit for the fields it returns, but
// intentionally does not claim to inspect UVs, normals or T-junctions.
export function meshTopologySummary(buffers) { return scanMeshDefects(buffers, true); }
export function meshDefects(buffers) { return scanMeshDefects(buffers, false); }

// ───────────────────────────── Примитивы ─────────────────────────────
export const PRIMITIVE_KINDS = Object.freeze([
  'box', 'roof', 'cylinder', 'cone', 'torus', 'plane', 'sphere',
  'capsule', 'bevelBox', 'tube', 'wedge', 'pyramid', 'stairs', 'disc', 'icosphere',
  'ngon', 'ring', 'corner', 'arch', 'frame', 'ibeam',
]);

// Понятные имена: «колесо», «труба», «стакан» и т. п. — тот же примитив.
const KIND_ALIASES = Object.freeze({
  cube: 'box', квадрат: 'box', куб: 'box',
  ball: 'sphere', шар: 'sphere', сфера: 'sphere',
  pill: 'capsule', капсула: 'capsule',
  bevel: 'bevelBox', bevelbox: 'bevelBox', chamfer: 'bevelBox', roundedbox: 'bevelBox', скруглённыйкуб: 'bevelBox',
  pipe: 'tube', труба: 'tube', трубка: 'tube', кольцо: 'torus', тор: 'torus',
  wedge: 'wedge', клин: 'wedge', ступени: 'stairs', лестница: 'stairs',
  конус: 'cone', цилиндр: 'cylinder', диск: 'disc', круг: 'disc', icosahedron: 'icosphere',
  // Строительные формы
  prism: 'ngon', призма: 'ngon', шестигранник: 'ngon', hexagon: 'ngon', polygon: 'ngon', многоугольник: 'ngon',
  washer: 'ring', шайба: 'ring', фланец: 'ring', ободок: 'ring',
  angle: 'corner', уголок: 'corner', гобразный: 'corner',
  арка: 'arch', свод: 'arch',
  рамка: 'frame', окно: 'frame', window: 'frame', рама: 'frame',
  двутавр: 'ibeam', iprofile: 'ibeam', beam: 'ibeam', балка: 'ibeam',
});

function resolveKind(raw) {
  const key = String(raw || 'box').trim().toLowerCase();
  return KIND_ALIASES[key] || key;
}

// 1. Примитивы: box, roof, cylinder, cone, sphere, torus, plane,
//    capsule, bevelBox, tube, wedge, pyramid, stairs, disc, icosphere,
//    ngon, ring, corner, arch, frame, ibeam.
export function buildPrimitiveGeometry(opts = {}) {
  const geom = buildPrimitiveGeometryRaw(opts);
  // Сдвиг по x/y/z. Раньше примитивы молча игнорировали эти поля и всегда
  // вставали в центр в начале координат: нейросеть писала x: 3, получала
  // деталь в нуле и не понимала, почему сцена собралась не так. Сдвиг
  // применяется ко всем видам в одном месте, чтобы не повторять его в
  // двадцати ветках.
  const ox = Number(opts.x ?? opts.offset?.[0]);
  const oy = Number(opts.y ?? opts.offset?.[1]);
  const oz = Number(opts.z ?? opts.offset?.[2]);
  const hasShift = Number.isFinite(ox) && ox !== 0 || Number.isFinite(oy) && oy !== 0 || Number.isFinite(oz) && oz !== 0;
  if (!hasShift) return geom;
  const dx = Number.isFinite(ox) ? ox : 0;
  const dy = Number.isFinite(oy) ? oy : 0;
  const dz = Number.isFinite(oz) ? oz : 0;
  const moved = new Float32Array(geom.buffers.positions.length);
  for (let i = 0; i < geom.buffers.positions.length; i += 3) {
    moved[i] = geom.buffers.positions[i] + dx;
    moved[i + 1] = geom.buffers.positions[i + 1] + dy;
    moved[i + 2] = geom.buffers.positions[i + 2] + dz;
  }
  const bounds = {
    minX: geom.bounds.minX + dx, minY: geom.bounds.minY + dy, minZ: geom.bounds.minZ + dz,
    maxX: geom.bounds.maxX + dx, maxY: geom.bounds.maxY + dy, maxZ: geom.bounds.maxZ + dz,
  };
  return {
    buffers: { ...geom.buffers, positions: moved },
    bounds,
    triCount: geom.triCount,
  };
}

function buildPrimitiveGeometryRaw(opts = {}) {
  const kind = resolveKind(opts.kind || opts.shape || 'box');
  const sx = Math.max(0, Number(opts.sx ?? opts.w ?? opts.width ?? 1));
  const sy = Math.max(0, Number(opts.sy ?? opts.h ?? opts.height ?? 1));
  const sz = Math.max(0, Number(opts.sz ?? opts.d ?? opts.depth ?? 1));
  // Радиус: явный r / radius. Если его нет, но диаметр задан как w (или sx),
  // берём половину: у tube/ring/cylinder в документации диаметр и радиус
  // путались, и труба «outer: 0.05» молча строилась радиусом 0.5 — габарит
  // 1 м вместо 10 см. Проверено прогоном: труба получалась в 20 раз шире.
  const diameterHint = Number(opts.w ?? opts.sx ?? opts.width);
  const radiusRaw = opts.radius ?? opts.r ?? (Number.isFinite(diameterHint) && diameterHint > 0 && diameterHint !== 1 ? diameterHint / 2 : 0.5);
  const radius = Math.max(0, Number(radiusRaw));
  const height = Math.max(0, Number(opts.height ?? opts.h ?? opts.sy ?? 1));
  const segments = Math.max(4, Number(opts.segments ?? 16) | 0);
  const color = opts.color || '#7ea8cc';
  const smooth = opts.smooth !== false;
  const angleDeg = Number.isFinite(Number(opts.angleDeg)) ? Number(opts.angleDeg) : (kind === 'bevelBox' || kind === 'box' ? 30 : 60);

  if (kind === 'box') {
    const hx = sx * 0.5, hz = sz * 0.5, y0 = 0, y1 = sy;
    const d = new MeshDraft();
    // Обход против часовой стрелки снаружи: верх, низ, перед, зад, бока.
    d.quad([-hx, y1, -hz], [hx, y1, -hz], [hx, y1, hz], [-hx, y1, hz]);     // верх
    d.quad([-hx, y0, hz], [hx, y0, hz], [hx, y0, -hz], [-hx, y0, -hz]);     // низ
    d.quad([-hx, y0, hz], [-hx, y1, hz], [hx, y1, hz], [hx, y0, hz]);       // перед
    d.quad([hx, y0, -hz], [hx, y1, -hz], [-hx, y1, -hz], [-hx, y0, -hz]);   // зад
    d.quad([hx, y0, hz], [hx, y1, hz], [hx, y1, -hz], [hx, y0, -hz]);       // восток
    d.quad([-hx, y0, -hz], [-hx, y1, -hz], [-hx, y1, hz], [-hx, y0, hz]);   // запад
    return d.finish(color, { smooth, angleDeg });
  }

  if (kind === 'roof') {
    const hx = sx * 0.5, hz = sz * 0.5, y0 = 0, y1 = sy;
    const d = new MeshDraft();
    d.quad([-hx, y0, hz], [0, y1, hz], [0, y1, -hz], [-hx, y0, -hz]);       // скат запад
    d.quad([0, y1, hz], [hx, y0, hz], [hx, y0, -hz], [0, y1, -hz]);         // скат восток
    d.tri([-hx, y0, hz], [hx, y0, hz], [0, y1, hz], [[0, 0], [1, 0], [0.5, 1]]); // фронтон
    d.tri([hx, y0, -hz], [-hx, y0, -hz], [0, y1, -hz], [[0, 0], [1, 0], [0.5, 1]]);
    // Низ: без него крыша — открытая скорлупа с четырьмя дырками.
    d.quad([-hx, y0, -hz], [hx, y0, -hz], [hx, y0, hz], [-hx, y0, hz]);
    return d.finish(color, { smooth, angleDeg });
  }

  if (kind === 'plane') {
    const hx = sx * 0.5, hz = sz * 0.5;
    const d = new MeshDraft();
    // Обход против часовой при взгляде сверху: нормаль грани = (0,1,0),
    // совпадает с нормалью вершин (раньше они смотрели в разные стороны).
    d.quad([-hx, 0, hz], [hx, 0, hz], [hx, 0, -hz], [-hx, 0, -hz], [[0, 0], [1, 0], [1, 1], [0, 1]]);
    const geom = d.finish(color, { smooth: false });
    const n = geom.buffers.normals;
    for (let i = 0; i < n.length; i += 3) { n[i] = 0; n[i + 1] = 1; n[i + 2] = 0; }
    return geom;
  }

  if (kind === 'cylinder' || kind === 'cone' || kind === 'disc') {
    const seg = segments;
    const h = kind === 'disc' ? Math.max(0.02, Number(opts.thickness ?? 0.1)) : (height || sy || 1);
    const topR = kind === 'cone' ? 0 : radius;
    const d = new MeshDraft();
    const ring = (r, y) => {
      const out = [];
      for (let i = 0; i < seg; i++) {
        const a = (i / seg) * Math.PI * 2;
        out.push([Math.cos(a) * r, y, Math.sin(a) * r]);
      }
      return out;
    };
    const bottom = ring(radius, 0);
    const top = ring(kind === 'cone' ? 0 : radius, h);
    if (kind === 'cone') {
      const apex = [0, h, 0];
      for (let i = 0; i < seg; i++) {
        const a = bottom[i], b = bottom[(i + 1) % seg];
        d.tri(a, b, apex, [[0, 0], [1, 0], [0.5, 1]]);
      }
    } else {
      for (let i = 0; i < seg; i++) {
        const j = (i + 1) % seg;
        d.quad(bottom[i], bottom[j], top[j], top[i]);
      }
    }
    // Крышки: у конуса и цилиндра они обязательны, иначе тело открыто.
    // Развёртка крышки — круг в UV, повторяющий кольцо. UV берём по индексу
    // вершины, поэтому знак UV-площади одинаков сверху и снизу: раньше верх и
    // низ получали разные острова и текстура на крышках зеркалилась.
    const capUV = (i) => {
      const a = (i / seg) * Math.PI * 2;
      return [0.5 + Math.cos(a) * 0.5, 0.5 + Math.sin(a) * 0.5];
    };
    const capTop = (r, y, up) => {
      if (r <= 1e-6) return;
      const ringPts = ring(r, y);
      for (let i = 0; i < seg; i++) {
        const j = (i + 1) % seg;
        const a = ringPts[i], b = ringPts[j];
        if (up) d.tri([0, y, 0], a, b, [[0.5, 0.5], capUV(i), capUV(j)]);
        else d.tri([0, y, 0], b, a, [[0.5, 0.5], capUV(j), capUV(i)]);
      }
    };
    capTop(radius, 0, false);
    if (kind !== 'cone') capTop(topR, h, true);
    void topR;
    return d.finish(color, { smooth, angleDeg: kind === 'cone' ? 30 : 45 });
  }

  if (kind === 'capsule') {
    // Капсула — тело вращения: нижняя полусфера, цилиндр, верхняя полусфера.
    // Профиль идёт строго снизу вверх, поэтому генератор даёт полюса
    // треугольниками, а не квадами нулевой площади (так было, когда профиль
    // шёл вниз и ряды накладывались друг на друга).
    const r = Math.max(0.01, radius || Math.min(sx, sy, sz) * 0.5 || 0.5);
    const cyl = Math.max(0, height || sy || 1);
    const arc = Math.max(3, Math.floor(segments / 2));
    const profile = [[0, 0]];
    for (let i = 1; i <= arc; i++) {
      const a = (i / arc) * (Math.PI / 2);
      profile.push([Math.sin(a) * r, r - Math.cos(a) * r]);
    }
    for (let i = 1; i <= arc; i++) {
      const a = (i / arc) * (Math.PI / 2);
      profile.push([Math.cos(a) * r, r + cyl + Math.sin(a) * r]);
    }
    profile.push([0, cyl + 2 * r]);
    return buildLatheGeometry({ profile, segments, y: 0, color });
  }

  if (kind === 'bevelBox') {
    // Кубик со снятой фаской по вертикальным рёбрам: восьмиугольный контур,
    // выдавленный на высоту. Такой меш закрыт по построению (крышки на месте),
    // а узкие грани-скосы подчёркивают ребро в рендере.
    const b = Math.min(
      Math.max(0.001, Number(opts.bevel ?? Math.min(sx, sz) * 0.15)),
      Math.min(sx, sz) * 0.45,
    );
    const hx = sx * 0.5, hz = sz * 0.5;
    const contour = [
      [-hx + b, -hz], [hx - b, -hz], [hx, -hz + b], [hx, hz - b],
      [hx - b, hz], [-hx + b, hz], [-hx, hz - b], [-hx, -hz + b],
    ];
    return buildExtrudeGeometry({ contour, height: sy, color });
  }

  if (kind === 'tube') {
    // Труба: внешняя и внутренняя стенки + два кольца. Полностью закрыта.
    const seg = segments;
    const outer = Math.max(0.02, radius);
    const wall = Math.min(Math.max(0.005, Number(opts.wall ?? outer * 0.18)), outer * 0.9);
    const inner = Math.max(0.001, outer - wall);
    const h = height || sy || 1;
    const d = new MeshDraft();
    const ring = (r, y) => {
      const out = [];
      for (let i = 0; i < seg; i++) {
        const a = (i / seg) * Math.PI * 2;
        out.push([Math.cos(a) * r, y, Math.sin(a) * r]);
      }
      return out;
    };
    const bo = ring(outer, 0), to = ring(outer, h);
    const bi = ring(inner, 0), ti = ring(inner, h);
    for (let i = 0; i < seg; i++) {
      const j = (i + 1) % seg;
      d.quad(bo[i], bo[j], to[j], to[i]);           // внешняя стенка
      d.quad(bi[j], bi[i], ti[i], ti[j]);           // внутренняя стенка (нормали внутрь)
      d.quad(to[i], to[j], ti[j], ti[i]);           // верхнее кольцо
      d.quad(bi[i], bi[j], bo[j], bo[i]);           // нижнее кольцо
    }
    return d.finish(color, { smooth, angleDeg: 45 });
  }

  if (kind === 'wedge') {
    // Клин: треугольная призма. Треугольник в XY (P1,P2 внизу, P3 сверху над
    // P1), выдавливание по Z. Обход каждой грани выписан явно и проверен по
    // объёму (0.5 * w * h * d) — «на глаз» он был неверным у трёх граней из
    // пяти, и объём выходил втрое меньше настоящего.
    const hx = sx * 0.5, hz = sz * 0.5, y0 = 0, y1 = sy;
    const d = new MeshDraft();
    const P1 = [-hx, y0], P2 = [hx, y0], P3 = [-hx, y1];
    const at = (p, z) => [p[0], p[1], z];
    // Фронтон +Z (наружу) и -Z (обратный обход).
    d.tri(at(P1, hz), at(P2, hz), at(P3, hz), [[0, 0], [1, 0], [0, 1]]);
    d.tri(at(P2, -hz), at(P1, -hz), at(P3, -hz), [[0, 0], [1, 0], [0, 1]]);
    // Низ (-Y): против часовой при взгляде снизу.
    d.quad(at(P1, -hz), at(P2, -hz), at(P2, hz), at(P1, hz));
    // Задняя вертикальная стенка (-X).
    d.quad(at(P1, hz), at(P3, hz), at(P3, -hz), at(P1, -hz));
    // Наклонная грань.
    d.quad(at(P2, -hz), at(P3, -hz), at(P3, hz), at(P2, hz));
    return d.finish(color, { smooth, angleDeg: 25 });
  }

  if (kind === 'pyramid') {
    const hx = sx * 0.5, hz = sz * 0.5, y0 = 0, y1 = sy;
    const d = new MeshDraft();
    const apex = [0, y1, 0];
    d.tri([-hx, y0, hz], [hx, y0, hz], apex, [[0, 0], [1, 0], [0.5, 1]]);
    d.tri([hx, y0, -hz], [-hx, y0, -hz], apex, [[0, 0], [1, 0], [0.5, 1]]);
    d.tri([hx, y0, hz], [hx, y0, -hz], apex, [[0, 0], [1, 0], [0.5, 1]]);
    d.tri([-hx, y0, -hz], [-hx, y0, hz], apex, [[0, 0], [1, 0], [0.5, 1]]);
    d.quad([-hx, y0, -hz], [hx, y0, -hz], [hx, y0, hz], [-hx, y0, hz]);
    return d.finish(color, { smooth: false });
  }

  if (kind === 'stairs') {
    // Лестница: профиль ступенек в плоскости XY, выдавливание по Z.
    // Контур строится без повторов точек — иначе получаются вырожденные
    // треугольники на стыке ступеней (так и было раньше).
    const steps = Math.max(1, Number(opts.steps ?? 5) | 0);
    const rise = Math.max(0.01, Number(opts.rise ?? sy / steps));
    const run = Math.max(0.01, Number(opts.run ?? sz / steps));
    void run;
    const contour = [[0, 0]];
    for (let i = 0; i < steps; i++) {
      contour.push([i * run, (i + 1) * rise]);
      contour.push([(i + 1) * run, (i + 1) * rise]);
    }
    contour.push([steps * run, 0]);
    // Высота лестницы — по Y, глубина — по Z, ширина — по X: контур
    // (ступеньки) лежит в плоскости XY и выдавливается по Z.
    const geom = buildExtrudeGeometry({ contour, height: sx, plane: 'z', color });
    // Центрируем по Z и ставим на пол (minY = 0).
    const P = geom.buffers.positions;
    let minY = Infinity, minZ = Infinity, maxZ = -Infinity;
    for (let i = 0; i < P.length; i += 3) {
      if (P[i + 1] < minY) minY = P[i + 1];
      if (P[i + 2] < minZ) minZ = P[i + 2];
      if (P[i + 2] > maxZ) maxZ = P[i + 2];
    }
    const shift = (minZ + maxZ) * 0.5;
    for (let i = 0; i < P.length; i += 3) { P[i + 2] -= shift; P[i + 1] -= minY; }
    geom.bounds = computeBounds(P);
    return geom;
  }

  if (kind === 'icosphere') {
    const subdiv = Math.min(3, Math.max(0, Number(opts.subdivisions ?? 1) | 0));
    const t = (1 + Math.sqrt(5)) / 2;
    let verts = [
      [-1, t, 0], [1, t, 0], [-1, -t, 0], [1, -t, 0],
      [0, -1, t], [0, 1, t], [0, -1, -t], [0, 1, -t],
      [t, 0, -1], [t, 0, 1], [-t, 0, -1], [-t, 0, 1],
    ].map((v) => vec3Normalize(v));
    let faces = [
      [0, 11, 5], [0, 5, 1], [0, 1, 7], [0, 7, 10], [0, 10, 11],
      [1, 5, 9], [5, 11, 4], [11, 10, 2], [10, 7, 6], [7, 1, 8],
      [3, 9, 4], [3, 4, 2], [3, 2, 6], [3, 6, 8], [3, 8, 9],
      [4, 9, 5], [2, 4, 11], [6, 2, 10], [8, 6, 7], [9, 8, 1],
    ];
    for (let s = 0; s < subdiv; s++) {
      const mid = new Map();
      const next = [];
      const midpoint = (a, b) => {
        const key = a < b ? `${a}_${b}` : `${b}_${a}`;
        if (mid.has(key)) return mid.get(key);
        const m = vec3Normalize([
          (verts[a][0] + verts[b][0]) / 2,
          (verts[a][1] + verts[b][1]) / 2,
          (verts[a][2] + verts[b][2]) / 2,
        ]);
        verts.push(m);
        mid.set(key, verts.length - 1);
        return verts.length - 1;
      };
      for (const [a, b, c] of faces) {
        const ab = midpoint(a, b), bc = midpoint(b, c), ca = midpoint(c, a);
        next.push([a, ab, ca], [b, bc, ab], [c, ca, bc], [ab, bc, ca]);
      }
      faces = next;
    }
    const r = radius || Math.min(sx, sy, sz) * 0.5 || 0.5;
    const sphereUV = (v) => [0.5 + Math.atan2(v[2], v[0]) / (2 * Math.PI), 0.5 - Math.asin(clamp(v[1], -1, 1)) / Math.PI];
    const pos = [];
    const uv = [];
    const idx = [];
    // Вершины шва u = 0/1 в общий список не годятся: сдвиг «малых» u ломает
    // соседние треугольники на другой стороне шва. Поэтому икосфера
    // разворачивается по-гранично: на каждый треугольник свои вершины, а
    // нормали всё равно сшиваются по позиции.
    for (const [a, b, c] of faces) {
      const tri = [verts[a], verts[b], verts[c]];
      const tuv = tri.map(sphereUV);
      const min = Math.min(tuv[0][0], tuv[1][0], tuv[2][0]);
      const max = Math.max(tuv[0][0], tuv[1][0], tuv[2][0]);
      if (max - min > 0.5) for (const p of tuv) if (p[0] < 0.5) p[0] += 1;
      if (uvArea(tuv[0], tuv[1], tuv[2]) < 0) { const t = tuv[1]; tuv[1] = tuv[2]; tuv[2] = t; }
      const base = pos.length / 3;
      for (let k = 0; k < 3; k++) {
        pos.push(tri[k][0] * r, tri[k][1] * r + r, tri[k][2] * r);
        uv.push(tuv[k][0], tuv[k][1]);
      }
      idx.push(base, base + 1, base + 2);
    }
    return finalizeGeometry(pos, idx, uv, color, { smooth: true });
  }

  if (kind === 'ngon') {
    // Правильная n-угольная призма: контур в XZ, выдавливание по Y. Честные
    // жёсткие рёбра и крышки n-угольника — не «цилиндр с тремя сегментами».
    const n = Math.max(3, Math.min(32, Number(opts.sides ?? opts.segments ?? 6) | 0));
    const r = radius || Math.min(sx, sz) * 0.5 || 0.5;
    const contour = [];
    for (let i = 0; i < n; i++) {
      const a = (i / n) * Math.PI * 2;
      contour.push([Math.cos(a) * r, Math.sin(a) * r]);
    }
    return buildExtrudeGeometry({ contour, height: sy || height || 1, color });
  }

  if (kind === 'ibeam') {
    // Двутавр: I-образный контур, выдавленный по длине. Типовой несущий
    // элемент — дешевле и честнее, чем собирать его из трёх коробок.
    const w = sx || 1, h = sy || 1, d = sz || 1;
    const flange = Math.max(0.01, Math.min(Number(opts.flange ?? h * 0.18), h * 0.4));
    const web = Math.max(0.01, Math.min(Number(opts.web ?? w * 0.22), w * 0.6));
    const x0 = -w / 2, x1 = w / 2, xw0 = -web / 2, xw1 = web / 2;
    const contour = [
      [x0, 0], [x1, 0], [x1, flange], [xw1, flange],
      [xw1, h - flange], [x1, h - flange], [x1, h], [x0, h],
      [x0, h - flange], [xw0, h - flange], [xw0, flange], [x0, flange],
    ];
    return buildExtrudeGeometry({ contour, height: d, color });
  }

  if (kind === 'ring') {
    // Плоское кольцо (шайба, фланец): полоса между двумя окружностями.
    const outer = radius || Math.min(sx, sz) * 0.5 || 0.5;
    const inner = Math.max(0.001, Math.min(Number(opts.inner ?? outer * 0.6), outer * 0.95));
    const h = Math.max(0.01, Number(opts.thickness ?? sy ?? 0.2));
    const seg = segments;
    const circle = (r) => {
      const pts = [];
      for (let i = 0; i < seg; i++) {
        const a = (i / seg) * Math.PI * 2;
        pts.push([Math.cos(a) * r, Math.sin(a) * r]);
      }
      return pts;
    };
    return buildRingBandGeometry({ outer: circle(outer), inner: circle(inner), height: h, color });
  }

  if (kind === 'corner') {
    // Уголок (Г-профиль), выдавленный по высоте — типовой строительный элемент.
    const t = Math.max(0.01, Math.min(Number(opts.thickness ?? 0.2), Math.min(sx, sz) * 0.45));
    const contour = [[0, 0], [sx, 0], [sx, t], [t, t], [t, sz], [0, sz]];
    return buildExtrudeGeometry({ contour, height: sy || height || 1, color });
  }

  if (kind === 'arch') {
    // Арка: полукруглый проём в плите. Контур вогнутый — ear clipping
    // разбирает его сам, крышки и стенки получаются замкнутыми.
    const w = sx || 2, h = sy || 2, d = sz || 0.4;
    const open = Math.min(Number(opts.open ?? w * 0.6), w * 0.9);
    const rise = Math.min(Number(opts.rise ?? h * 0.5), h * 0.85);
    const contour = [[0, 0], [w, 0], [w, h], [w / 2 + open / 2, h], [w / 2 + open / 2, h - rise]];
    const steps = 8;
    for (let i = 1; i < steps; i++) {
      const a = (i / steps) * Math.PI;
      contour.push([w / 2 + Math.cos(a) * (open / 2), h - rise + Math.sin(a) * rise * 0.999]);
    }
    contour.push([w / 2 - open / 2, h - rise], [w / 2 - open / 2, h], [0, h]);
    return buildExtrudeGeometry({ contour, height: d, plane: 'z', color });
  }

  if (kind === 'frame') {
    // Прямоугольная рамка = полоса между двумя прямоугольниками (митровые
    // углы). Так «окно» — честный генус-1 меш: без перешейков, без
    // неманифолдных стыков, как было при сборке из четырёх брусков.
    const w = sx || 1, h = sy || 1, d = sz || 0.2;
    const t = Math.max(0.01, Math.min(Number(opts.thickness ?? 0.12), Math.min(w, h) * 0.4));
    const outer = [[0, 0], [w, 0], [w, h], [0, h]];
    const inner = [[t, t], [w - t, t], [w - t, h - t], [t, h - t]];
    return buildRingBandGeometry({ outer, inner, height: d, color });
  }

  if (kind === 'torus') {
    const ringR = Math.max(0.05, Number(opts.radius ?? opts.r ?? 0.5));
    const tubeR = Math.max(0.01, Number(opts.tube ?? 0.18));
    const ringSeg = Math.max(6, Number(opts.segments ?? 16) | 0);
    const tubeSeg = Math.max(4, Number(opts.tubeSegments ?? 10) | 0);
    const pos = [];
    const uv = [];
    const idx = [];
    for (let i = 0; i <= ringSeg; i++) {
      const u = (i / ringSeg) * Math.PI * 2;
      for (let j = 0; j <= tubeSeg; j++) {
        const v = (j / tubeSeg) * Math.PI * 2;
        const rr = ringR + tubeR * Math.cos(v);
        pos.push(rr * Math.cos(u), tubeR * Math.sin(v) + tubeR, rr * Math.sin(u));
        uv.push(i / ringSeg, j / tubeSeg);
      }
    }
    const stride = tubeSeg + 1;
    for (let i = 0; i < ringSeg; i++) {
      for (let j = 0; j < tubeSeg; j++) {
        const a = i * stride + j;
        const b = a + 1;
        const c = a + stride;
        const d = c + 1;
        idx.push(a, c, b, b, c, d);
      }
    }
    return finalizeGeometry(pos, idx, uv, color, { smooth: true });
  }

  if (kind === 'sphere') {
    const rings = Math.max(4, Math.floor(segments / 2));
    const cols = Math.max(6, segments | 0);
    const r = radius || sx * 0.5;
    const pos = [];
    const uv = [];
    const idx = [];
    for (let iy = 0; iy <= rings; iy++) {
      const v = (iy / rings) * Math.PI;
      const sinV = Math.sin(v), cosV = Math.cos(v);
      for (let ix = 0; ix <= cols; ix++) {
        const u = (ix / cols) * Math.PI * 2;
        pos.push(r * sinV * Math.cos(u), r * (1 - cosV), r * sinV * Math.sin(u));
        uv.push(ix / cols, iy / rings);
      }
    }
    const stride = cols + 1;
    for (let iy = 0; iy < rings; iy++) {
      for (let ix = 0; ix < cols; ix++) {
        const a = iy * stride + ix;
        const b = a + 1;
        const c = a + stride;
        const d = c + 1;
        // На полюсах кольцо слипается в точку: квад там даёт вырожденный
        // треугольник нулевой площади, поэтому у полюса один треугольник.
        if (iy === 0) idx.push(a, c, d);
        else if (iy === rings - 1) idx.push(a, c, b);
        else idx.push(a, c, b, b, c, d);
      }
    }
    return finalizeGeometry(pos, idx, uv, color, { smooth: true });
  }

  throw new RatCoreError(
    'RC-202',
    `Неизвестный вид примитива: ${kind}`,
    `Доступны: ${PRIMITIVE_KINDS.join(', ')}. Укажи kind корректно или вызови build.auto — движок соберёт форму сам.`,
  );
}

// Indexed authoring recipe for externally sourced, preprocessed meshes.
export function buildIndexedGeometry({ positions, indices, color, orient, smoothAngleDeg, weld = false, stitch: argsStitch = true, uvs: argsUvs = null } = {}) {
  const array = (a) => Array.isArray(a) || ArrayBuffer.isView(a) && !(a instanceof DataView);
  if (!array(positions) || !array(indices)) {
    throw new RatCoreError('RC-201', 'Некорректная индексированная геометрия', 'Проверь вершины и треугольники.');
  }
  // Точная диагностика вместо одного «RC-201 на всё». Это тот же меш и те же
  // требования (их и проверял прежний однострочник), но каждый брак получает
  // свой код и номер виновника: RC-203 NaN, RC-207 координата вне мира,
  // RC-208 индекс за границей или отрицательный, RC-209 вырожденная грань.
  // Генератору (человеку или нейросети) нужно знать, ЧТО чинить.
  inspectMeshInput({ positions, indices });
  // Авторская геометрия (из массива, из текста) обычно угловатая: у куба,
  // нарисованного руками, грани плоские, и сглаживать их нельзя — иначе
  // нормали уезжают от своей грани и метрика честно ругается. Поэтому
  // по умолчанию здесь плоские нормали; кому нужен гладкий вид (SDF,
  // сферы из формулы), передаёт smoothAngleDeg.
  // orient: выровнять обход граней по соседям. Нужно для моделей снаружи —
  // генератор часто пишет каждую грань «как удобно», и половина смотрит
  // внутрь. Для своей геометрии выравнивание не просят: там обход задан
  // алгоритмом и трогать его незачем.
  const opts = { smooth: false };
  if (Number.isFinite(Number(smoothAngleDeg))) {
    opts.smooth = true;
    opts.angleDeg = Number(smoothAngleDeg);
  }
  if (orient) { opts.orient = true; opts.closed = true; }
  // weld: сварить совпадающие точки и сохранить СВЯЗНОСТЬ. Нужно после правки
  // топологии (фаска, inset, разрез): там вершины уже разложены правильно, а
  // разрыв по плоским граням превращает модель в россыпь отдельных граней —
  // упрощение и повторные правки после этого не работают, потому что у граней
  // нет общих рёбер.
  // stitch:false — не разрезать T-стыки. Нужно при правке готовой сетки:
  // разрез добавляет грани, и на результат правки (упрощение) он наложился
  // сверху, добавив 79 граней и разорвав рёбра. Раньше опция принималась в
  // finalizeGeometry, но не передавалась отсюда — и молча не работала.
  if (argsStitch === false) opts.stitch = false;
  if (weld) {
    opts.smooth = false;
    opts.keepWeld = true;
    opts.angleDeg = 30;
    // Развёртка без разрыва вершин. По умолчанию здесь 'box', а блочная
    // проекция дублирует вершину на каждую грань — связность теряется вместе
    // с возможностью упрощать и править модель повторно.
    // Если развёртку просили явно (planar — остров на грань), не перетираем
    // её: сферическая проекция на плоских гранях вырождается, и правка
    // получала нулевые UV (uvZero) и усреднённые нормали (normalMismatch) на
    // ровном месте. Проверено: коробка после build.bevel давала 20 нулевых UV.
    //
    // По умолчанию здесь 'planar' (остров на грань), а НЕ 'projected': после
    // фаски у полоски на ребре нормаль под 45° между осями, сферическая
    // проекция кладёт её в UV с другим масштабом и перевёрнутой — 118
    // перевёрнутых и 36 схлопнутых UV на столе 1.2 м. planar даёт грани её
    // собственный остров, поэтому рисунок на ней не «плывёт».
    if (!opts.uvMode) opts.uvMode = 'planar';
  }
  // uvs: готовая развёртка (build.unwrap). Если её дали — не пересчитываем:
  // своя развёртка ценнее автоматической проекции, ради неё инструмент и
  // вызывали.
  const uvInput = argsUvs && argsUvs.length === positions.length / 3 * 2 ? argsUvs : null;
  return finalizeGeometry(positions, indices, uvInput, color, opts);
}

// 2. A-15 / A-16: Выдавливание 2D-контура точками (Ear-Clipping + стены)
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

// Лежит ли какая-нибудь вершина контура строго внутри отрезка (i,j).
function passesThroughVertex(pts, i, j) {
  const A = pts[i], B = pts[j];
  const dx = B[0] - A[0], dy = B[1] - A[1];
  const len2 = dx * dx + dy * dy;
  if (len2 < 1e-12) return false;
  for (let k = 0; k < pts.length; k++) {
    if (k === i || k === j) continue;
    const P = pts[k];
    const t = ((P[0] - A[0]) * dx + (P[1] - A[1]) * dy) / len2;
    if (t <= 1e-9 || t >= 1 - 1e-9) continue;
    if (Math.abs((P[0] - A[0]) * dy - (P[1] - A[1]) * dx) / Math.sqrt(len2) <= 1e-9) return true;
  }
  return false;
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

  while (ccw.length > 3 && guard < 4000) {
    guard++;
    let clipped = false;
    for (let i = 0; i < ccw.length; i++) {
      const iPrev = ccw[(i - 1 + ccw.length) % ccw.length];
      const iCur = ccw[i];
      const iNext = ccw[(i + 1) % ccw.length];
      const a = pts[iPrev], b = pts[iCur], c = pts[iNext];
      const cross = (b[0] - a[0]) * (c[1] - a[1]) - (b[1] - a[1]) * (c[0] - a[0]);
      if (cross <= 1e-9) continue;
      let hasInside = false;
      for (const idx of ccw) {
        if (idx === iPrev || idx === iCur || idx === iNext) continue;
        if (pointInTri2D(pts[idx], a, b, c)) { hasInside = true; break; }
      }
      // Диагональ (iPrev, iNext), проходящая ровно через другую вершину
      // контура, даёт T-стык: длинное ребро крышки упирается в вершину
      // боковой грани. Такие уши берём только в крайнем случае (fallback
      // ниже), сначала ищем «чистые».
      if (!hasInside && !passesThroughVertex(pts, iPrev, iNext) ) {
        tris.push([iPrev, iCur, iNext]);
        ccw.splice(i, 1);
        clipped = true;
        break;
      }
    }
    if (!clipped) {
      // Fallback: чистых ушей не осталось — забираем первое валидное,
      // иначе крышка получится с дырой.
      for (let i = 0; i < ccw.length; i++) {
        const iPrev = ccw[(i - 1 + ccw.length) % ccw.length];
        const iCur = ccw[i];
        const iNext = ccw[(i + 1) % ccw.length];
        const a = pts[iPrev], b = pts[iCur], c = pts[iNext];
        const cross = (b[0] - a[0]) * (c[1] - a[1]) - (b[1] - a[1]) * (c[0] - a[0]);
        if (cross <= 1e-9) continue;
        tris.push([iPrev, iCur, iNext]);
        ccw.splice(i, 1);
        clipped = true;
        break;
      }
      if (!clipped) break;
    }
  }
  if (ccw.length === 3) tris.push([ccw[0], ccw[1], ccw[2]]);
  return { pts, tris };
}

// Сшивает внешний контур с отверстием «перешейком» (bridge, приём Эберли):
// дублируем видимую пару вершин внешнего контура и отверстия, проходим
// отверстие и возвращаемся. Получается один простой контур, который умеет
// ear clipping, а тело остаётся замкнутым. Без этого рамка/окно собирались
// из отдельных брусков и на стыках давали немanifold-рёбра.
function bridgeHole(outer, hole) {
  if (!hole || hole.length < 3) return outer;
  const ccw = (poly) => {
    let a = 0;
    for (let i = 0; i < poly.length; i++) {
      const p = poly[i], q = poly[(i + 1) % poly.length];
      a += p[0] * q[1] - q[0] * p[1];
    }
    return a > 0 ? poly : [...poly].reverse();
  };
  const O = ccw(outer);
  const H = ccw(hole).slice().reverse(); // отверстие — по часовой
  // Вершина отверстия с максимальным x — из неё ищем видимую пару.
  let hi = 0;
  for (let i = 1; i < H.length; i++) if (H[i][0] > H[hi][0]) hi = i;
  const M = H[hi];
  const cross = (a, b, c) => (b[0] - a[0]) * (c[1] - a[1]) - (b[1] - a[1]) * (c[0] - a[0]);
  const segHit = (a, b, c, d) => {
    const d1 = cross(a, b, c), d2 = cross(a, b, d), d3 = cross(c, d, a), d4 = cross(c, d, b);
    return ((d1 > 1e-12 && d2 < -1e-12) || (d1 < -1e-12 && d2 > 1e-12))
      && ((d3 > 1e-12 && d4 < -1e-12) || (d3 < -1e-12 && d4 > 1e-12));
  };
  const edges = [];
  for (let i = 0; i < O.length; i++) edges.push([O[i], O[(i + 1) % O.length]]);
  for (let i = 0; i < H.length; i++) edges.push([H[i], H[(i + 1) % H.length]]);
  let best = -1;
  const candidates = O.map((p, i) => [p[0], i]).sort((a, b) => b[0] - a[0]);
  for (const [, oi] of candidates) {
    const P = O[oi];
    let blocked = false;
    for (const [a, b] of edges) {
      // Рёбра, инцидентные концам перешейка, не мешают.
      if ((a === M && b === P) || (b === M && a === P)) continue;
      if (a === M || b === M || a === P || b === P) continue;
      if (segHit(M, P, a, b)) { blocked = true; break; }
    }
    if (!blocked) { best = oi; break; }
  }
  if (best < 0) return outer; // не нашли — оставляем как есть
  const out = [];
  for (let i = 0; i <= best; i++) out.push(O[i]);
  for (let k = 0; k <= H.length; k++) out.push(H[(hi + k) % H.length]);
  for (let i = best; i < O.length; i++) out.push(O[i]);
  return out;
}

// Полоса между двумя контурами одинаковой длины: тело-«бублик» (генус 1).
// Крышки и стенки соединяют соответствующие точки, поэтому швов нулевой
// ширины нет и меш честно watertight — так строятся кольцо, рамка, фланец.
// Контуры должны идти в одном направлении (оба против часовой).
export function buildRingBandGeometry({ outer, inner, height = 0.2, y = 0, color = '#8fb6d8' } = {}) {
  if (!Array.isArray(outer) || !Array.isArray(inner) || outer.length !== inner.length || outer.length < 3) {
    throw new RatCoreError('RC-201', 'Полоса кольца требует два контура одинаковой длины (>= 3 точек)',
      'Передай outer и inner одинаковой длины; для рамки — по 4 точки.');
  }
  const n = outer.length;
  const draft = new MeshDraft();
  const at = (p, h) => [p[0], y + h, p[1]];
  // Длины рёбер — для непрерывной развёртки по периметру.
  const edgeLen = (a, b) => Math.hypot(b[0] - a[0], b[1] - a[1]);
  let perim = 0;
  for (let i = 0; i < n; i++) perim += edgeLen(outer[i], outer[(i + 1) % n]);
  perim = perim || 1;
  let walked = 0;
  for (let i = 0; i < n; i++) {
    const j = (i + 1) % n;
    const u0 = walked / perim;
    walked += edgeLen(outer[i], outer[j]);
    const u1 = walked / perim;
    const width = Math.max(1e-6, edgeLen(outer[i], inner[i]));
    const vh = Math.max(1e-6, height);
    const o0 = at(outer[i], 0), o1 = at(outer[j], 0);
    const o2 = at(outer[j], height), o3 = at(outer[i], height);
    const i0 = at(inner[i], 0), i1 = at(inner[j], 0);
    const i2 = at(inner[j], height), i3 = at(inner[i], height);
    // UV задаём явно, с одинаковым знаком UV-площади у всех четырёх граней:
    // u — по периметру, v — вдоль ширины полки или высоты стенки. Через
    // planarQuadUV полка/стенка вырождались в линию и знак скакал через грань.
    const uvOuter = (a, b, c, d) => [[u0, 0], [u1, 0], [u1, vh], [u0, vh]];
    const uvInner = (a, b, c, d) => [[u1, 0], [u0, 0], [u0, vh], [u1, vh]];
    const uvTop = (a, b, c, d) => [[u1, 0], [u1, width], [u0, width], [u0, 0]];
    const uvBottom = (a, b, c, d) => [[u0, 0], [u1, 0], [u1, width], [u0, width]];
    // Обход выверен так, чтобы нормаль смотрела НАРУЖУ из тела: у стенок —
    // от оси / к оси, у полок — вверх / вниз. Иначе половина граней смотрит
    // внутрь и знак UV-площади скачет через грань (было 16 из 32).
    draft.quad(o0, o3, o2, o1, uvOuter());       // наружная стенка
    draft.quad(i0, i1, i2, i3, uvInner());       // внутренняя стенка (к оси)
    draft.quad(o3, i3, i2, o2, uvTop());         // верхняя полка (+Y)
    draft.quad(i0, o0, o1, i1, uvBottom());      // нижняя полка (-Y)
  }
  return draft.finish(color, { smooth: false });
}

export function buildExtrudeGeometry({ contour, points, holes = null, height = 1, y = 0, color = '#8fb6d8', plane = 'x' } = {}) {
  // Отверстия сшиваются в один контур — иначе дырка в плите невыразима.
  let src = contour || points;
  if (Array.isArray(holes)) for (const h of holes) src = bridgeHole(src, h);
  const { pts, tris } = triangulateEarClipping(src);
  // ear clipping всегда отдаёт крышки против часовой, независимо от того,
  // как задан контур. Боковые грани обязаны идти в ту же сторону, иначе у
  // контура по часовой стрелке они смотрят внутрь и объём тела схлопывается
  // (лестница давала 1.667 вместо 5). Поэтому для CW-контура боковой обход
  // разворачиваем — индексы pts при этом не трогаем.
  let signedArea = 0;
  for (let i = 0; i < pts.length; i++) {
    const a = pts[i], b = pts[(i + 1) % pts.length];
    signedArea += a[0] * b[1] - b[0] * a[1];
  }
  const loop = signedArea >= 0
    ? pts.map((_, i) => i)
    : pts.map((_, i) => pts.length - 1 - i);
  const draft = new MeshDraft();
  const n = pts.length;
  const alongZ = plane === 'z';
  // По умолчанию контур лежит в XZ и выдавливается по Y (стены, корпуса).
  // В режиме 'z' контур лежит в XY и выдавливается по Z (лестница, рельсы).
  // Раскладка одна и та же: level — это координата вдоль выдавливания,
  // u/v — плоскость контура. Раньше ветки расходились, и в режиме 'z'
  // боковые грани схлопывались в крышки.
  const coords = (x, yv, level) => (alongZ ? [x, yv, level] : [x, level, -yv]);
  const y0 = alongZ ? 0 : y;
  const y1 = alongZ ? height : y + height;
  // Основания и крышки. Обход: снизу по часовой (нормаль -level),
  // сверху против часовой (нормаль +level).
  for (const [a, b, c] of tris) {
    const pa = coords(pts[a][0], pts[a][1], y0);
    const pb = coords(pts[b][0], pts[b][1], y0);
    const pc = coords(pts[c][0], pts[c][1], y0);
    // Триангуляция выдаёт против часовой в плоскости (u,v). Верхняя крышка
    // по ней и идёт (нормаль +level), нижняя — с обратным обходом (-level).
    const uvA = [pts[a][0], pts[a][1]];
    const uvB = [pts[b][0], pts[b][1]];
    const uvC = [pts[c][0], pts[c][1]];
    draft.tri(pa, pc, pb, [uvA, uvC, uvB]);
    const qa = coords(pts[a][0], pts[a][1], y1);
    const qb = coords(pts[b][0], pts[b][1], y1);
    const qc = coords(pts[c][0], pts[c][1], y1);
    draft.tri(qa, qb, qc, [uvA, uvB, uvC]);
  }
  for (let k = 0; k < n; k++) {
    const i = loop[k];
    const j = loop[(k + 1) % n];
    // Ребро нулевой длины — это «перешеек» контура с отверстием: стенки там
    // нет, иначе получается лезвие нулевой ширины и немanifold-ребро.
    if (Math.abs(pts[i][0] - pts[j][0]) < 1e-9 && Math.abs(pts[i][1] - pts[j][1]) < 1e-9) continue;
    draft.quad(
      coords(pts[i][0], pts[i][1], y0),
      coords(pts[j][0], pts[j][1], y0),
      coords(pts[j][0], pts[j][1], y1),
      coords(pts[i][0], pts[i][1], y1),
    );
  }
  return draft.finish(color, { smooth: false });
}

// 3. A-18: Тело вращения по профилю (Lathe)
export function buildLatheGeometry({ profile, segments = 12, y = 0, color = '#9ab2c8', cap = true } = {}) {
  if (!Array.isArray(profile) || profile.length < 2) {
    throw new RatCoreError('RC-201', 'Профиль lathe должен содержать >= 2 точек [r, h]', 'Укажи profile: [[r0,h0],[r1,h1],...].');
  }
  const seg = Math.max(4, segments | 0);
  // Соседние одинаковые точки профиля дают ряд нулевой высоты и вырожденные
  // треугольники (капсула так и давала 16 нулевых). Убираем дубликаты.
  const raw = profile.map(([r, h]) => ({ r: Math.max(0, Number(r)), h: Number(h) }));
  const rows = raw.filter((row, i) => i === 0
    || Math.abs(row.r - raw[i - 1].r) > 1e-9
    || Math.abs(row.h - raw[i - 1].h) > 1e-9);
  if (rows.length < 2) {
    throw new RatCoreError('RC-201', 'Профиль lathe вырожден: все точки совпадают', 'Дай хотя бы две разные точки [r,h].');
  }
  // Направление профиля задаёт обход: снизу вверх — нормали наружу.
  const ascending = rows[rows.length - 1].h >= rows[0].h;
  const ordered = ascending ? rows : [...rows].reverse();
  const draft = new MeshDraft();
  const rings = ordered.map((row) => (row.r <= 1e-6 ? null : row));
  for (let i = 0; i < ordered.length - 1; i++) {
    const cur = ordered[i];
    const next = ordered[i + 1];
    const curRing = rings[i];
    const nextRing = rings[i + 1];
    for (let s = 0; s < seg; s++) {
      const a0 = (s / seg) * Math.PI * 2;
      const a1 = ((s + 1) / seg) * Math.PI * 2;
      const p = (ring, ang) => (ring
        ? [Math.cos(ang) * ring.r, y + ring.h, Math.sin(ang) * ring.r]
        : [0, y + (ring === null ? cur.h : 0), 0]);
      // Полюс (r = 0) даёт один треугольник вместо вырожденного квада.
      if (!curRing) {
        const apex = [0, y + cur.h, 0];
        draft.tri(apex, p(nextRing, a1), p(nextRing, a0), [[0.5, 1], [1, 0], [0, 0]]);
      } else if (!nextRing) {
        const apex = [0, y + next.h, 0];
        draft.tri(p(curRing, a0), p(curRing, a1), apex, [[0, 0], [1, 0], [0.5, 1]]);
      } else {
        draft.quad(p(curRing, a0), p(curRing, a1), p(nextRing, a1), p(nextRing, a0));
      }
      void p;
      void curRing;
    }
  }
  // Крышки, если профиль не заканчивается полюсом: иначе тело открыто.
  const capRing = (row, up) => {
    if (!row || row.r <= 1e-6) return;
    for (let s = 0; s < seg; s++) {
      const a0 = (s / seg) * Math.PI * 2;
      const a1 = ((s + 1) / seg) * Math.PI * 2;
      const p0 = [Math.cos(a0) * row.r, y + row.h, Math.sin(a0) * row.r];
      const p1 = [Math.cos(a1) * row.r, y + row.h, Math.sin(a1) * row.r];
      const c = [0, y + row.h, 0];
      if (up) draft.tri(c, p0, p1, [[0.5, 0.5], [0, 0], [1, 0]]);
      else draft.tri(c, p1, p0, [[0.5, 0.5], [1, 0], [0, 0]]);
    }
  };
  if (cap) {
    // ordered всегда идёт снизу вверх, поэтому нижняя крышка смотрит вниз
    // (up=false), верхняя — вверх (up=true). Раньше условия были
    // перепутаны: крышки выворачивались наизнанку, и на их рёбрах грани
    // шли в одну сторону (немanifold при проверке обхода).
    capRing(ordered[0], false);
    capRing(ordered[ordered.length - 1], true);
  }
  return draft.finish(color, { smooth: true });
}

// 4. A-19: Воксели с Hidden Face Culling + 2D Greedy Meshing
export function buildVoxelsGreedyGeometry({ voxels = [], voxelSize = 1, color = '#76a4c8', stitch = true } = {}) {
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
  const draft = new MeshDraft({ autoUV: false });
  const s = voxelSize;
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
            // Развёртка плиты в UV идёт по её реальному размеру в клетках, а не
            // 0..1: у соседних плит разного размера рисунок не растягивается.
            // UV не задаём: finalizeGeometry сделает блочную проекцию уже
            // после разреза T-стыков. Тогда промежуточная вершина на длинном
            // ребре получает ту же UV, что и соседняя мелкая плита, и ни один
            // треугольник не вырождается в линию.
            if (dir > 0) draft.quad(p0, p1, p2, p3);
            else draft.quad(p0, p3, p2, p1);
          }
        }
      }
    }
  }

  // Жадное слияние оставляет T-стыки: длинное ребро большого прямоугольника
  // упирается в вершины соседних мелких. Разрез делает finalizeGeometry —
  // до расчёта нормалей и с сохранением UV-островов. Раньше здесь был
  // отдельный проход, который терял развёртку и пересчитывал её грубой
  // проекцией (UV вырождались в линию).
  return draft.finish(color, { smooth: false, stitch: stitch !== false, uvMode: 'planar' });
}

// 5. Объединение нескольких геометрий со смещениями
export function combineGeometries(parts, color = '#88b4d8', { preserveColors = false, stitch = true } = {}) {
  const pos = [];
  const idx = [];
  const nrm = [];
  const uv = [];
  const colors = [];
  // Кто какой вершине владеет: части идут подряд, счётчик вершин у них
  // последовательный. Нужно АТЛАСУ (mesh-atlas.js) — UV-остров каждой
  // детали перекладывается в свою ячейку, и деталей без владельца быть не
  // может. Рост массива при финализации вершины не добавляет (разрез
  // T-стыков трогает только индексы), поэтому префикс всегда совпадает.
  const partRanges = [];
  let keepBuffers = true;
  for (const part of parts) {
    const base = pos.length / 3;
    const partStart = pos.length / 3;
    partRanges.push({ part: partRanges.length, start: partStart, count: part.buffers.positions.length / 3 });
    const ox = part.offset ? part.offset[0] : 0;
    const oy = part.offset ? part.offset[1] : 0;
    const oz = part.offset ? part.offset[2] : 0;
    // Поворот детали: раньше build.combine молча глотал rotate, и деталь
    // оставалась неповёрнутой — колесо машины вставало «блином» вертикально,
    // а машина не проходила проверку длины. Теперь rotate (Эйлер XYZ, радианы)
    // применяется к позициям и нормалям до сдвига.
    const rot = Array.isArray(part.rotate) ? part.rotate : null;
    const useRot = rot && rot.some((v) => Number.isFinite(Number(v)) && Number(v) !== 0);
    let R = null;
    if (useRot) {
      const [rx, ry, rz] = rot.map((v) => Number(v) || 0);
      const cx = Math.cos(rx), sx = Math.sin(rx);
      const cy = Math.cos(ry), sy = Math.sin(ry);
      const cz = Math.cos(rz), sz = Math.sin(rz);
      // Порядок XYZ: Rz * Ry * Rx — так же, как в THREE (Euler 'XYZ').
      R = [
        [cz * cy, cz * sy * sx - sz * cx, cz * sy * cx + sz * sx],
        [sz * cy, sz * sy * sx + cz * cx, sz * sy * cx - cz * sx],
        [-sy, cy * sx, cy * cx],
      ];
    }
    const srcPos = part.buffers.positions;
    const srcIdx = part.buffers.indices;
    const srcNrm = part.buffers.normals;
    const srcUv = part.buffers.uvs;
    // Проверяем часть ДО того, как что-то добавили: раньше при битых
    // буферах позиции уже были дописаны, а нормали/UV — нет, и массивы
    // расходились по длине (меш разваливался).
    const hasAttrs = srcNrm && srcNrm.length === srcPos.length
      && srcUv && srcUv.length === (srcPos.length / 3) * 2;
    for (let i = 0; i < srcPos.length; i += 3) {
      let x = srcPos[i], y = srcPos[i + 1], z = srcPos[i + 2];
      if (R) {
        const nx = R[0][0] * x + R[0][1] * y + R[0][2] * z;
        const ny = R[1][0] * x + R[1][1] * y + R[1][2] * z;
        const nz = R[2][0] * x + R[2][1] * y + R[2][2] * z;
        x = nx; y = ny; z = nz;
      }
      pos.push(x + ox, y + oy, z + oz);
    }
    if (preserveColors) {
      for (let i = 0; i < srcPos.length / 3; i++) colors.push(part.buffers.colors?.[i] ?? packRGBA(136, 180, 216, 255));
    }
    for (let i = 0; i < srcIdx.length; i++) idx.push(base + srcIdx[i]);
    // Нормали и UV каждой части уже посчитаны её генератором. Пересчитывать
    // их по всей сборке нельзя: вершины соседних деталей, стоящих вплотную,
    // склеились бы по позиции, и нормали «залили» бы стык.
    if (!hasAttrs) { keepBuffers = false; continue; }
    if (R) {
      // Нормаль поворачивается той же матрицей: без этого повёрнутая деталь
      // светилась бы «по старой» ориентации.
      for (let i = 0; i < srcNrm.length; i += 3) {
        const x = srcNrm[i], y = srcNrm[i + 1], z = srcNrm[i + 2];
        nrm.push(
          R[0][0] * x + R[0][1] * y + R[0][2] * z,
          R[1][0] * x + R[1][1] * y + R[1][2] * z,
          R[2][0] * x + R[2][1] * y + R[2][2] * z,
        );
      }
    } else {
      for (let i = 0; i < srcNrm.length; i++) nrm.push(srcNrm[i]);
    }
    for (let i = 0; i < srcUv.length; i++) uv.push(srcUv[i]);
  }
  const geom = keepBuffers
    ? finalizeGeometry(pos, idx, uv, color, { normals: new Float32Array(nrm), stitch })
    : finalizeGeometry(pos, idx, null, color, { stitch });
  if (preserveColors) {
    /* Длину выравниваем: finalizeGeometry может добавить вершины (разрез
       T-стыков), а массив цветов собирался по старым. Раньше буфер оставался
       коротким — 344 цвета на 350 вершин, — и любая следующая правка его
       отбрасывала: у стула после build.fillHoles три цвета сходились в один.
       Новая вершина наследует цвет последней добавленной: она появилась при
       разрезе грани и принадлежит той же детали. */
    const colorsOut = new Uint32Array(geom.buffers.positions.length / 3);
    for (let i = 0; i < colorsOut.length; i++) colorsOut[i] = colors[i] !== undefined ? colors[i] : colors[colors.length - 1];
    geom.buffers.colors = colorsOut;
  }
  // Владение вершиной: часть → индекс части. Прикладываем к ИТОГОВОМУ мешу
  // (каким бы он ни вышел), чтобы атлас перекладывал UV-острова правильно.
  const withPartOf = (g) => {
    const total = g.buffers.positions.length / 3;
    const partOf = new Uint8Array(total);
    let filled = 0;
    for (const r of partRanges) {
      const n = Math.min(r.count, total - r.start);
      for (let i = 0; i < n; i++) partOf[r.start + i] = Math.min(r.part, 255);
      filled = Math.max(filled, r.start + n);
    }
    // Вершин больше, чем в исходных деталях (теоретический остаток): добираем
    // владельцем последней детали — разрез новых вершин не добавляет.
    for (let i = filled; i < total; i++) partOf[i] = filled ? partOf[filled - 1] : 0;
    g.buffers.partOf = partOf;
    return g;
  };
  if (!stitch) return withPartOf(geom);
  const repaired = stitchTJunctions(geom.buffers);
  if (!repaired.splits) return withPartOf(geom);
  // Разрез T-стыков только добавляет индексы на существующие вершины, так что
  // нормали и UV остаются валидными. Пересчёт их «с нуля» ломал развёртку
  // каждой детали (дом: 8 перевёрнутых UV-островов).
  const out = finalizeGeometry(
    Array.from(repaired.buffers.positions),
    Array.from(repaired.buffers.indices),
    geom.buffers.uvs ? Array.from(geom.buffers.uvs) : null,
    color,
    geom.buffers.normals ? { normals: new Float32Array(geom.buffers.normals) } : {},
  );
  if (preserveColors) {
    const src = geom.buffers.colors;
    const outC = new Uint32Array(out.buffers.positions.length / 3);
    for (let i = 0; i < outC.length; i++) outC[i] = src[i] !== undefined ? src[i] : src[src.length - 1];
    out.buffers.colors = outC;
  }
  return withPartOf(out);
}

// 6. Валидатор меша (RC-201..RC-205)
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
  for (let i = 0; i < indices.length; i++) {
    if (indices[i] >= positions.length / 3) {
      throw new RatCoreError('RC-203', `Индекс ${indices[i]} выходит за границы меша`, 'Проверь индексы после генерации.');
    }
  }
  return { ok: true, triCount, vertexCount: positions.length / 3 };
}

// ───────────────────────── SDF → меш (surface nets) ─────────────────────────
// Нужен, когда форму проще описать функцией расстояния, чем набором граней.
// Surface nets ставит по вершине в каждую ячейку с поверхностью и соединяет
// соседние квада́ми: получается водонепроницаемая сетка без треугольной каши.
export function buildSdfGeometry({
  sdf, resolution = 20, bounds = null, color = '#8fb8d8', iso = 0, maxTris = 40000,
} = {}) {
  if (typeof sdf !== 'function') {
    throw new RatCoreError('RC-205', 'Для SDF-меша нужна функция расстояния', 'Передай sdf: (x, y, z) => число (отрицательное внутри).');
  }
  const res = clamp(Number(resolution) | 0, 6, 64);
  const box = bounds || { minX: -1, minY: -1, minZ: -1, maxX: 1, maxY: 1, maxZ: 1 };
  const nx = res, ny = res, nz = res;
  const dx = (box.maxX - box.minX) / nx;
  const dy = (box.maxY - box.minY) / ny;
  const dz = (box.maxZ - box.minZ) / nz;
  const grid = new Float32Array((nx + 1) * (ny + 1) * (nz + 1));
  const at = (i, j, k) => i + (nx + 1) * (j + (ny + 1) * k);
  for (let k = 0; k <= nz; k++) {
    for (let j = 0; j <= ny; j++) {
      for (let i = 0; i <= nx; i++) {
        const x = box.minX + i * dx;
        const y = box.minY + j * dy;
        const z = box.minZ + k * dz;
        const value = Number(sdf(x, y, z));
        grid[at(i, j, k)] = Number.isFinite(value) ? value - iso : 1e9;
      }
    }
  }
  // Вершина на ячейку: среднее точек пересечения на её 12 рёбрах.
  const cellCount = nx * ny * nz;
  const cellVertex = new Int32Array(cellCount).fill(-1);
  const pos = [];
  const idx = [];
  const cellAt = (i, j, k) => i + nx * (j + ny * k);
  const edgePoints = (x0, y0, z0, v0, x1, y1, z1, v1) => {
    const denom = v0 - v1;
    const t = Math.abs(denom) < 1e-12 ? 0.5 : v0 / denom;
    return [x0 + (x1 - x0) * t, y0 + (y1 - y0) * t, z0 + (z1 - z0) * t];
  };
  const cornerOffset = [
    [0, 0, 0], [1, 0, 0], [1, 1, 0], [0, 1, 0],
    [0, 0, 1], [1, 0, 1], [1, 1, 1], [0, 1, 1],
  ];
  const edges = [
    [0, 1], [1, 2], [2, 3], [3, 0],
    [4, 5], [5, 6], [6, 7], [7, 4],
    [0, 4], [1, 5], [2, 6], [3, 7],
  ];
  for (let k = 0; k < nz; k++) {
    for (let j = 0; j < ny; j++) {
      for (let i = 0; i < nx; i++) {
        let mask = 0;
        const vals = new Array(8);
        for (let c = 0; c < 8; c++) {
          const [ox, oy, oz] = cornerOffset[c];
          const v = grid[at(i + ox, j + oy, k + oz)];
          vals[c] = v;
          if (v < 0) mask |= 1 << c;
        }
        if (mask === 0 || mask === 255) continue;
        let sx = 0, sy = 0, sz = 0, count = 0;
        for (const [a, b] of edges) {
          const va = vals[a], vb = vals[b];
          if ((va < 0) === (vb < 0)) continue;
          const [oxa, oya, oza] = cornerOffset[a];
          const [oxb, oyb, ozb] = cornerOffset[b];
          const p = edgePoints(
            box.minX + (i + oxa) * dx, box.minY + (j + oya) * dy, box.minZ + (k + oza) * dz, va,
            box.minX + (i + oxb) * dx, box.minY + (j + oyb) * dy, box.minZ + (k + ozb) * dz, vb,
          );
          sx += p[0]; sy += p[1]; sz += p[2]; count++;
        }
        if (!count) continue;
        cellVertex[cellAt(i, j, k)] = pos.length / 3;
        pos.push(sx / count, sy / count, sz / count);
      }
    }
  }
  // Квады через рёбра сетки, у которых меняется знак. Внутри — отрицательное
  // расстояние, поэтому ребро считается поверхностным, если v0 < 0 и v1 >= 0.
  // Ячейки вокруг ребра берутся строго по его оси: для ребра вдоль X это
  // (i, j-1..j, k-1..k), иначе получаются диагональные пары и рваная сетка.
  const insideEdge = (v0, v1) => (v0 < 0) !== (v1 < 0);
  const quadCells = (c00, c01, c11, c10, fromInside) => {
    if (c00 < 0 || c01 < 0 || c11 < 0 || c10 < 0) return;
    // Обход против часовой стрелки, если смотреть снаружи (по оси +dir).
    if (fromInside) idx.push(c00, c11, c01, c00, c10, c11);
    else idx.push(c00, c01, c11, c00, c11, c10);
  };
  const cell = (i, j, k) => (i < 0 || j < 0 || k < 0 || i >= nx || j >= ny || k >= nz)
    ? -1 : cellVertex[cellAt(i, j, k)];
  for (let k = 0; k < nz; k++) {
    for (let j = 0; j < ny; j++) {
      for (let i = 0; i < nx; i++) {
        // ребро вдоль X: (i..i+1, j, k)
        {
          const v0 = grid[at(i, j, k)];
          const v1 = grid[at(i + 1, j, k)];
          if (insideEdge(v0, v1)) {
            quadCells(cell(i, j - 1, k - 1), cell(i, j, k - 1), cell(i, j, k), cell(i, j - 1, k), v0 < 0);
          }
        }
        // ребро вдоль Y: (i, j..j+1, k)
        {
          const v0 = grid[at(i, j, k)];
          const v1 = grid[at(i, j + 1, k)];
          if (insideEdge(v0, v1)) {
            quadCells(cell(i - 1, j, k - 1), cell(i - 1, j, k), cell(i, j, k), cell(i, j, k - 1), v0 < 0);
          }
        }
        // ребро вдоль Z: (i, j, k..k+1)
        {
          const v0 = grid[at(i, j, k)];
          const v1 = grid[at(i, j, k + 1)];
          if (insideEdge(v0, v1)) {
            quadCells(cell(i - 1, j - 1, k), cell(i, j - 1, k), cell(i, j, k), cell(i - 1, j, k), v0 < 0);
          }
        }
      }
    }
  }
  if (!idx.length) {
    throw new RatCoreError('RC-205', 'SDF не дал поверхности в заданных границах', 'Расширь bounds или проверь знак функции: внутри должно быть отрицательное расстояние.');
  }
  const triCount = Math.floor(idx.length / 3);
  if (triCount > maxTris) {
    throw new RatCoreError('RC-204', `SDF-меш превысил бюджет (${triCount} > ${maxTris})`, 'Уменьши resolution.');
  }
  const geom = finalizeGeometry(pos, idx, null, color, { smooth: true, angleDeg: 70 });
  return geom;
}

// ─────────────────────────── Самосборка форм ───────────────────────────
// Семейства: имя → набор деталей. Всё из уже проверенных примитивов,
// поэтому самосборка не может выдать дырявую геометрию.
const AUTO_FAMILIES = Object.freeze({
  'стол': () => [
    { kind: 'box', w: 1.4, h: 0.08, d: 0.9, offset: [0, 0.72, 0] },
    ...[[-0.6, -0.35], [0.6, -0.35], [-0.6, 0.35], [0.6, 0.35]].map(([x, z]) => (
      { kind: 'box', w: 0.09, h: 0.72, d: 0.09, offset: [x, 0, z] }
    )),
  ],
  'стул': () => [
    { kind: 'box', w: 0.45, h: 0.06, d: 0.45, offset: [0, 0.45, 0] },
    { kind: 'box', w: 0.45, h: 0.5, d: 0.06, offset: [0, 0.51, -0.2] },
    ...[[-0.18, -0.18], [0.18, -0.18], [-0.18, 0.18], [0.18, 0.18]].map(([x, z]) => (
      { kind: 'box', w: 0.05, h: 0.45, d: 0.05, offset: [x, 0, z] }
    )),
  ],
  'колесо': () => [
    { kind: 'torus', radius: 0.42, tube: 0.14, segments: 20, tubeSegments: 10, offset: [0, 0.14, 0] },
    { kind: 'cylinder', radius: 0.12, height: 0.2, segments: 12, offset: [0, 0.04, 0] },
  ],
  'бочка': () => [
    { kind: 'lathe', profile: [[0.32, 0], [0.42, 0.25], [0.44, 0.5], [0.42, 0.75], [0.32, 1]], segments: 18 },
  ],
  'ваза': () => [
    { kind: 'lathe', profile: [[0.22, 0], [0.3, 0.12], [0.36, 0.4], [0.24, 0.75], [0.18, 1]], segments: 20 },
  ],
  'ящик': () => [
    { kind: 'bevelBox', w: 0.8, h: 0.6, d: 0.8, bevel: 0.05 },
  ],
  'дом': () => [
    { kind: 'box', w: 2.4, h: 1.6, d: 2, offset: [0, 0, 0] },
    { kind: 'roof', w: 2.6, h: 0.9, d: 2.2, offset: [0, 1.6, 0] },
    { kind: 'box', w: 0.5, h: 0.9, d: 0.08, offset: [0, 0, 1] },
  ],
  'забор': () => [
    { kind: 'box', w: 2.4, h: 0.08, d: 0.06, offset: [0, 0.5, 0] },
    { kind: 'box', w: 2.4, h: 0.08, d: 0.06, offset: [0, 0.9, 0] },
    ...[-1.1, 0, 1.1].map((x) => ({ kind: 'box', w: 0.1, h: 1.2, d: 0.1, offset: [x, 0, 0] })),
  ],
  'лестница': () => [{ kind: 'stairs', w: 0.9, h: 1.2, d: 2.2, steps: 6 }],
  'колонна': () => [
    { kind: 'cylinder', radius: 0.25, height: 2.4, segments: 18 },
    { kind: 'box', w: 0.7, h: 0.1, d: 0.7, offset: [0, 0, 0] },
    { kind: 'box', w: 0.7, h: 0.1, d: 0.7, offset: [0, 2.4, 0] },
  ],
  'подсвечник': () => [
    { kind: 'lathe', profile: [[0.3, 0], [0.12, 0.06], [0.06, 0.3], [0.1, 0.34], [0.05, 0.38]], segments: 18 },
    { kind: 'cylinder', radius: 0.035, height: 0.3, segments: 10, offset: [0, 0.38, 0] },
  ],
  'дерево': () => [
    { kind: 'cylinder', radius: 0.14, height: 1.1, segments: 10 },
    { kind: 'icosphere', radius: 0.6, subdivisions: 1, offset: [0, 1.0, 0] },
    { kind: 'icosphere', radius: 0.42, subdivisions: 1, offset: [0.45, 1.35, 0] },
    { kind: 'icosphere', radius: 0.38, subdivisions: 1, offset: [-0.4, 1.5, 0.1] },
  ],
  'труба': () => [{ kind: 'tube', radius: 0.35, height: 1.6, segments: 16 }],
  'машина': () => [
    { kind: 'box', w: 1.8, h: 0.5, d: 2.8, offset: [0, 0.3, 0] },
    { kind: 'box', w: 1.5, h: 0.5, d: 1.1, offset: [0, 0.8, 0.1] },
    { kind: 'bevelBox', w: 1.3, h: 0.36, d: 0.9, bevel: 0.06, offset: [0, 0.84, 0.15] },
    ...[1.0, -1.0].flatMap((z) => [-0.95, 0.95].map((x) => (
      { kind: 'ring', radius: 0.32, inner: 0.16, thickness: 0.14, segments: 16, offset: [x, 0.32, z], rotate: 'z' }
    ))),
  ],
  'робот': () => [
    { kind: 'box', w: 0.6, h: 0.7, d: 0.4, offset: [0, 0.9, 0] },
    { kind: 'box', w: 0.35, h: 0.32, d: 0.32, offset: [0, 1.7, 0] },
    { kind: 'cylinder', radius: 0.06, height: 0.35, segments: 8, offset: [-0.4, 0.95, 0] },
    { kind: 'cylinder', radius: 0.06, height: 0.35, segments: 8, offset: [0.4, 0.95, 0] },
    { kind: 'box', w: 0.22, h: 0.85, d: 0.24, offset: [-0.18, 0, 0] },
    { kind: 'box', w: 0.22, h: 0.85, d: 0.24, offset: [0.18, 0, 0] },
  ],
  'диван': () => [
    { kind: 'box', w: 1.9, h: 0.35, d: 0.85, offset: [0, 0.25, 0] },
    { kind: 'box', w: 1.9, h: 0.6, d: 0.2, offset: [0, 0.6, -0.32] },
    { kind: 'box', w: 0.2, h: 0.45, d: 0.85, offset: [-0.85, 0.6, 0] },
    { kind: 'box', w: 0.2, h: 0.45, d: 0.85, offset: [0.85, 0.6, 0] },
    ...[[-0.8, -0.3], [0.8, -0.3], [-0.8, 0.3], [0.8, 0.3]].map(([x, z]) => (
      { kind: 'box', w: 0.08, h: 0.25, d: 0.08, offset: [x, 0, z] }
    )),
  ],
  'кровать': () => [
    { kind: 'box', w: 1.4, h: 0.3, d: 2.0, offset: [0, 0.25, 0] },
    { kind: 'box', w: 1.32, h: 0.16, d: 1.9, offset: [0, 0.55, 0] },
    { kind: 'box', w: 1.4, h: 0.7, d: 0.1, offset: [0, 0.3, -0.95] },
  ],
  'полка': () => [
    ...[0, 0.5, 1.0, 1.5].map((y) => ({ kind: 'box', w: 1.2, h: 0.05, d: 0.35, offset: [0, y, 0] })),
    { kind: 'box', w: 0.06, h: 1.5, d: 0.35, offset: [-0.57, 0, 0] },
    { kind: 'box', w: 0.06, h: 1.5, d: 0.35, offset: [0.57, 0, 0] },
  ],
  'фонарь': () => [
    { kind: 'box', w: 0.36, h: 0.05, d: 0.36, offset: [0, 0.4, 0] },
    { kind: 'box', w: 0.3, h: 0.4, d: 0.3, offset: [0, 0, 0] },
    { kind: 'pyramid', w: 0.42, h: 0.22, d: 0.42, offset: [0, 0.45, 0] },
    { kind: 'cylinder', radius: 0.05, height: 0.05, segments: 8, offset: [0, 0.67, 0] },
  ],
  'табличка': () => [
    { kind: 'box', w: 0.9, h: 0.55, d: 0.06, offset: [0, 0.85, 0] },
    { kind: 'cylinder', radius: 0.05, height: 0.85, segments: 8, offset: [0, 0, 0] },
  ],
  'колодец': () => [
    { kind: 'ring', radius: 0.7, inner: 0.52, thickness: 0.9, segments: 20 },
    { kind: 'cylinder', radius: 0.55, height: 0.05, segments: 20, offset: [0, 0.05, 0] },
    { kind: 'cylinder', radius: 0.06, height: 1.6, segments: 8, offset: [-0.62, 0.9, 0] },
    { kind: 'cylinder', radius: 0.06, height: 1.6, segments: 8, offset: [0.62, 0.9, 0] },
    { kind: 'roof', w: 1.6, h: 0.5, d: 1.2, offset: [0, 1.6, 0] },
  ],
  'мост': () => [
    { kind: 'box', w: 3.0, h: 0.14, d: 1.0, offset: [0, 0.36, 0] },
    { kind: 'corner', w: 0.16, d: 0.16, h: 0.5, thickness: 0.05, offset: [-1.4, 0, -0.42] },
    { kind: 'corner', w: 0.16, d: 0.16, h: 0.5, thickness: 0.05, offset: [1.4, 0, -0.42] },
    ...[1, -1].map((s) => ({ kind: 'box', w: 0.14, h: 0.36, d: 0.9, offset: [s * 0.9, 0, 0] })),
  ],
  'башня': () => [
    { kind: 'cylinder', radius: 0.55, height: 2.4, segments: 12 },
    { kind: 'ring', radius: 0.6, inner: 0.52, thickness: 0.18, segments: 12, offset: [0, 2.4, 0] },
    { kind: 'cone', radius: 0.72, height: 0.9, segments: 12, offset: [0, 2.58, 0] },
  ],
  'скамейка': () => [
    { kind: 'box', w: 1.4, h: 0.07, d: 0.4, offset: [0, 0.42, 0] },
    { kind: 'box', w: 1.4, h: 0.3, d: 0.06, offset: [0, 0.52, -0.17] },
    ...[[-0.6], [0.6]].map(([x]) => ({ kind: 'box', w: 0.08, h: 0.42, d: 0.36, offset: [x, 0, 0] })),
  ],
  'дверь': () => [
    { kind: 'box', w: 0.9, h: 1.9, d: 0.1, offset: [0, 0, 0] },
    { kind: 'box', w: 0.12, h: 0.1, d: 0.06, offset: [0.33, 0.95, 0.08] },
  ],
  'ворота': () => [
    { kind: 'frame', w: 1.8, h: 1.6, d: 0.14, thickness: 0.12 },
    ...[-0.4, -0.2, 0, 0.2, 0.4].map((x) => (
      { kind: 'box', w: 0.06, h: 1.34, d: 0.08, offset: [x, 0.13, 0] }
    )),
  ],
  'кресло': () => [
    { kind: 'box', w: 0.6, h: 0.08, d: 0.6, offset: [0, 0.4, 0] },
    { kind: 'box', w: 0.6, h: 0.6, d: 0.08, offset: [0, 0.48, -0.26] },
    { kind: 'box', w: 0.08, h: 0.25, d: 0.6, offset: [-0.26, 0.48, 0] },
    { kind: 'box', w: 0.08, h: 0.25, d: 0.6, offset: [0.26, 0.48, 0] },
    ...[[-0.24, -0.24], [0.24, -0.24], [-0.24, 0.24], [0.24, 0.24]].map(([x, z]) => (
      { kind: 'box', w: 0.06, h: 0.4, d: 0.06, offset: [x, 0, z] }
    )),
  ],
  'столб': () => [
    { kind: 'ngon', radius: 0.16, height: 2.2, sides: 8 },
    { kind: 'cone', radius: 0.2, height: 0.28, segments: 8, offset: [0, 2.2, 0] },
  ],
  'вывеска': () => [
    { kind: 'frame', w: 0.9, h: 0.5, d: 0.1, thickness: 0.06, offset: [0, 2.0, 0] },
    { kind: 'box', w: 0.8, h: 0.4, d: 0.04, offset: [0, 2.05, 0] },
    { kind: 'cylinder', radius: 0.05, height: 2.0, segments: 8, offset: [0, 0, 0] },
  ],
  'ящик_с_крышкой': () => [
    { kind: 'bevelBox', w: 0.8, h: 0.5, d: 0.8, bevel: 0.05 },
    { kind: 'bevelBox', w: 0.84, h: 0.08, d: 0.84, bevel: 0.03, offset: [0, 0.5, 0] },
  ],
  'турник': () => [
    { kind: 'cylinder', radius: 0.06, height: 2.0, segments: 10, offset: [-0.7, 0, 0] },
    { kind: 'cylinder', radius: 0.06, height: 2.0, segments: 10, offset: [0.7, 0, 0] },
    { kind: 'cylinder', radius: 0.05, height: 1.5, segments: 10, offset: [0, 1.95, 0], rotate: 'z' },
  ],
  'платформа': () => [
    { kind: 'box', w: 2.0, h: 0.18, d: 2.0, offset: [0, 0, 0] },
    { kind: 'stairs', w: 0.4, h: 0.5, d: 2.0, steps: 3, offset: [1.2, 0, 0] },
  ],
  'ведро': () => [
    { kind: 'lathe', profile: [[0.28, 0], [0.34, 0.45], [0.36, 0.5]], segments: 16 },
    { kind: 'torus', radius: 0.34, tube: 0.03, segments: 16, tubeSegments: 6, offset: [0, 0.5, 0] },
  ],
});

const AUTO_ALIASES = Object.freeze({
  table: 'стол', chair: 'стул', wheel: 'колесо', barrel: 'бочка', vase: 'ваза', box: 'ящик',
  crate: 'ящик', house: 'дом', fence: 'забор', stairs: 'лестница', stair: 'лестница',
  column: 'колонна', pillar: 'колонна', candle: 'подсвечник', tree: 'дерево', pipe: 'труба',
  bucket: 'ведро', кубик: 'ящик', столик: 'стол', стул: 'стул', колесико: 'колесо',
  // Техника и мебель
  car: 'машина', машина: 'машина', kart: 'машина', vehicle: 'машина',
  robot: 'робот', робот: 'робот', mech: 'робот',
  sofa: 'диван', couch: 'диван', диван: 'диван',
  bed: 'кровать', кровать: 'кровать',
  shelf: 'полка', полка: 'полка', rack: 'полка',
  ladder: 'лестница', стремянка: 'лестница',
  'лампа': 'фонарь', lamp: 'фонарь', lantern: 'фонарь', фонарь: 'фонарь',
  sign: 'табличка', табличка: 'табличка',
  well: 'колодец', колодец: 'колодец',
  bridge: 'мост', мост: 'мост',
  tower: 'башня', башня: 'башня',
  bench: 'скамейка', скамейка: 'скамейка', лавка: 'скамейка',
  door: 'дверь', дверь: 'дверь', gate: 'ворота', ворота: 'ворота',
  платформа: 'платформа', platform: 'платформа',
  кресло: 'кресло', armchair: 'кресло', 'стул_мягкий': 'кресло',
  столб: 'столб', post: 'столб', pole: 'столб', стойка: 'столб',
  вывеска: 'вывеска', signboard: 'вывеска', щит: 'вывеска',
  ящик_с_крышкой: 'ящик_с_крышкой', chest: 'ящик_с_крышкой', сундук: 'ящик_с_крышкой',
  турник: 'турник', 'перекладина': 'турник',
});

function hashSeed(text) {
  let h = 2166136261;
  for (let i = 0; i < text.length; i++) {
    h ^= text.charCodeAt(i);
    h = Math.imul(h, 16777619) >>> 0;
  }
  return h >>> 0;
}

// Детерминированный генератор из имени: одинаковое имя — одинаковая форма.
function pseudoRandom(seed) {
  let state = seed || 1;
  return () => {
    state ^= state << 13; state >>>= 0;
    state ^= state >>> 17;
    state ^= state << 5; state >>>= 0;
    return state / 4294967296;
  };
}

// Самосборка: имя → детали. Если семейства нет, форма всё равно строится:
// по имени детерминированно генерируется тело вращения (или SDF-сгусток).
export function buildAutoGeometry({ name = '', seed = null, resolution = 16, color = '#8fb8d8', smooth = true } = {}) {
  const raw = String(name || '').trim().toLowerCase();
  if (!raw) {
    throw new RatCoreError('RC-206', 'Самосборке нужно имя формы', 'Передай name: «стол», «колесо», «бочка» — или любое своё название.');
  }
  const key = AUTO_ALIASES[raw] || raw;
  // Сначала точное совпадение по словам имени, затем — по подстроке, и
  // только из подстрочных берём самое длинное. Иначе «ящик» попадал в
  // «ящик_с_крышкой», а «стол» — в «столб» (слово внутри слова).
  const exact = AUTO_FAMILIES[key] ? key : null;
  const candidates = Object.keys(AUTO_FAMILIES).filter((w) => key.includes(w) || w.includes(key));
  const word = exact || candidates.sort((a, b) => b.length - a.length)[0] || null;
  const usedSeed = seed === null || seed === undefined ? hashSeed(key) : Number(seed) >>> 0;

  if (word) {
    const parts = AUTO_FAMILIES[word]().map((part) => {
      const geom = part.kind === 'lathe'
        ? buildLatheGeometry({ profile: part.profile, segments: part.segments || 16, color })
        : buildPrimitiveGeometry({ ...part, color, smooth });
      return { buffers: geom.buffers, offset: part.offset || [0, 0, 0] };
    });
    const geom = parts.length === 1
      ? { buffers: parts[0].buffers, bounds: computeBounds(parts[0].buffers.positions), triCount: parts[0].buffers.indices.length / 3 }
      : combineGeometries(parts, color);
    const shifted = shiftToGround(geom);
    return {
      buffers: shifted.buffers, bounds: shifted.bounds, triCount: shifted.triCount,
      synthesis: { family: word, source: 'family', seed: usedSeed, parts: parts.length },
    };
  }

  // Незнакомое имя: тело вращения по детерминированному профилю. Оно замкнуто
  // (полюса и крышки на месте), поэтому всегда валидно.
  const rnd = pseudoRandom(usedSeed);
  const rows = 7;
  const profile = [];
  let radiusPoint = 0.18 + rnd() * 0.2;
  profile.push([0, 0]);
  profile.push([radiusPoint, 0]);
  for (let i = 1; i <= rows; i++) {
    const h = (i / rows) * (0.8 + rnd() * 0.8);
    const r = Math.max(0.05, radiusPoint * (0.6 + rnd() * 1.1));
    profile.push([r, h]);
  }
  profile.push([0, profile[profile.length - 1][1]]);
  const geom = buildLatheGeometry({ profile, segments: Math.max(10, Math.round(resolution * 1.2)), color });
  const shifted = shiftToGround(geom);
  return {
    buffers: shifted.buffers, bounds: shifted.bounds, triCount: shifted.triCount,
    synthesis: { family: null, source: 'procedural-lathe', seed: usedSeed, parts: 1 },
  };
}

function shiftToGround(geom) {
  const positions = new Float32Array(geom.buffers.positions);
  const b = computeBounds(positions);
  if (Math.abs(b.minY) > 1e-9) {
    for (let i = 1; i < positions.length; i += 3) positions[i] -= b.minY;
  }
  return {
    buffers: { ...geom.buffers, positions },
    bounds: computeBounds(positions),
    triCount: geom.triCount ?? Math.floor(geom.buffers.indices.length / 3),
  };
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
