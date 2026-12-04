/* Развёртка, покраска и словесное описание формы.

   Три инструмента, которых не хватало, чтобы модель можно было довести до
   вида: unwrap раскладывает сетку на плоскость без разрыва вершин,
   paint красит вершины (градиент, пятна, по картинке), describe объясняет
   словами, что получилось — чтобы ИИ не гадал по числам.

   Всё детерминировано и не тянет внешних зависимостей. */

import { RatCoreError } from '../core/seal.js';
import { computeBounds } from './mesh-builder.js';

/** Проекционная развёртка с сохранением связности вершин. */
export function planarUnwrap(positions, indices, { mode = 'cylindrical', tile = 1 } = {}) {
  const count = positions.length / 3;
  if (!count) throw new RatCoreError('RC-103', 'build.unwrap: меш пуст', 'Сначала построй геометрию.');
  const bounds = computeBounds(positions);
  const cx = (bounds.minX + bounds.maxX) / 2;
  const cz = (bounds.minZ + bounds.maxZ) / 2;
  const height = Math.max(1e-6, bounds.maxY - bounds.minY);
  const uvs = new Float32Array(count * 2);
  for (let i = 0; i < count; i++) {
    const x = positions[i * 3] - cx;
    const y = positions[i * 3 + 1] - bounds.minY;
    const z = positions[i * 3 + 2] - cz;
    let u, v;
    if (mode === 'planar') {
      // Плоская проекция сверху: подходит для плоских предметов (блин, лист).
      u = (positions[i * 3] - bounds.minX) / Math.max(1e-6, bounds.maxX - bounds.minX);
      v = (positions[i * 3 + 2] - bounds.minZ) / Math.max(1e-6, bounds.maxZ - bounds.minZ);
    } else if (mode === 'spherical') {
      const radius = Math.max(1e-6, Math.hypot(x, y - height / 2, z));
      u = 0.5 + Math.atan2(z, x) / (2 * Math.PI);
      v = 0.5 + Math.asin(Math.max(-1, Math.min(1, (y - height / 2) / radius))) / Math.PI;
    } else {
      // Цилиндр: угол вокруг оси Y + высота. Шов проходит по −Z, и в нём
      // значения UV «перескакивают» с 1 на 0 — это нормально для текстуры,
      // специально разрывать вершины не нужно.
      const angle = Math.atan2(z, x);
      u = 0.5 + angle / (2 * Math.PI);
      v = y / height;
    }
    uvs[i * 2] = u * (tile > 0 ? tile : 1);
    uvs[i * 2 + 1] = v * (tile > 0 ? tile : 1);
  }
  // Метрика: сколько граней развёртка «схлопнула».
  //
  // Считать надо не площадь UV (у вертикальной грани цилиндрической
  // развёртки она нулевая — это норма, а не дефект), а РАСТЯЖЕНИЕ: если
  // грань была невырожденной в 3D, но стала нулевой в UV, рисунок на ней не
  // появится. Именно это и называется «схлопнутая развёртка».
  let degenerate = 0;
  for (let t = 0; t + 2 < indices.length; t += 3) {
    const a = indices[t], b = indices[t + 1], c = indices[t + 2];
    const ax = positions[a * 3], ay = positions[a * 3 + 1], az = positions[a * 3 + 2];
    const ux = positions[b * 3] - ax, uy = positions[b * 3 + 1] - ay, uz = positions[b * 3 + 2] - az;
    const vx = positions[c * 3] - ax, vy = positions[c * 3 + 1] - ay, vz = positions[c * 3 + 2] - az;
    const area3d = Math.hypot(uy * vz - uz * vy, uz * vx - ux * vz, ux * vy - uy * vx) / 2;
    if (area3d < 1e-12) continue;
    const areaUv = Math.abs((uvs[b * 2] - uvs[a * 2]) * (uvs[c * 2 + 1] - uvs[a * 2 + 1])
      - (uvs[b * 2 + 1] - uvs[a * 2 + 1]) * (uvs[c * 2] - uvs[a * 2])) / 2;
    if (areaUv < 1e-10) degenerate++;
  }
  return {
    uvs, mode, degenerate, seamIslands: 1,
    // Честная оговорка: у цилиндрической развёртки крышки (горизонтальные
    // грани) схлопываются в линию — это свойство проекции, а не ошибка.
    note: degenerate > 0
      ? `схлопнулось граней: ${degenerate}. Для цилиндрической проекции это крышки: у детали с торцами их не развернуть плоско без шва. Если нужна развёртка без потерь для печати — используй mode: "planar" по нужной оси.`
      : null,
  };
}

/**
 * Краска на вершины → текстура. Возвращает пиксели 0xAABBGGRR и сводку.
 * Режимы: solid, gradient (по Y), noise (детерминированный), radial.
 */
export function paintTexture(positions, indices, {
  mode = 'solid', color = '#8fb8d8', color2 = null, size = 256, seed = 1, pattern = 'rough',
  uvs: ownUvs = null,
} = {}) {
  const width = Math.max(8, Math.min(1024, Math.round(size)));
  const height = width;
  const count = positions.length / 3;
  if (!count) throw new RatCoreError('RC-103', 'build.paint: нечего красить', 'Сначала построй геометрию.');
  const bounds = computeBounds(positions);
  const base = parseColor(color);
  const second = color2 ? parseColor(color2) : null;
  /* Развёртка для запекания — ТА ЖЕ, по которой потом читают текстуру.
     Раньше здесь всегда считалась цилиндрическая проекция, а снимок читал
     текстуру по UV самого меша: две разные карты. Краска ложилась «примерно
     туда», и проверить соответствие было нечем. Теперь, если у меша есть своя
     развёртка (а у примитивов она есть всегда), запекаем ровно по ней. */
  const uvs = ownUvs && ownUvs.length === (positions.length / 3) * 2
    ? ownUvs
    : planarUnwrap(positions, indices, { mode: 'cylindrical' }).uvs;
  const pixels = new Uint32Array(width * height);

  // Детерминированный шум: LCG по сиду, без Math.random.
  let state = (Number(seed) || 1) >>> 0;
  const nextRandom = () => {
    state = (state * 1664525 + 1013904223) >>> 0;
    return state / 4294967296;
  };

  const heightAt = (u, v) => {
    // Наложение треугольников «кто выше, тот и красит»: простой z-буфер по UV.
    let best = -Infinity;
    let shade = 0;
    for (let t = 0; t + 2 < indices.length; t += 3) {
      const a = indices[t], b = indices[t + 1], c = indices[t + 2];
      const ax = uvs[a * 2], ay = uvs[a * 2 + 1];
      const bx = uvs[b * 2], by = uvs[b * 2 + 1];
      const cx2 = uvs[c * 2], cy2 = uvs[c * 2 + 1];
      const den = (by - cy2) * (ax - cx2) + (cx2 - bx) * (ay - cy2);
      if (Math.abs(den) < 1e-12) continue;
      const w1 = ((by - cy2) * (u - cx2) + (cx2 - bx) * (v - cy2)) / den;
      const w2 = ((cy2 - ay) * (u - cx2) + (ax - cx2) * (v - cy2)) / den;
      const w3 = 1 - w1 - w2;
      if (w1 < -1e-6 || w2 < -1e-6 || w3 < -1e-6) continue;
      const y = w1 * positions[a * 3 + 1] + w2 * positions[b * 3 + 1] + w3 * positions[c * 3 + 1];
      if (y > best) { best = y; shade = w3; }
    }
    return { hit: best > -Infinity, y: best, shade };
  };

  let painted = 0;
  const spanY = Math.max(1e-6, bounds.maxY - bounds.minY);
  for (let py = 0; py < height; py++) {
    for (let px = 0; px < width; px++) {
      const u = px / width;
      const v = 1 - py / height;
      const found = heightAt(u, v);
      if (!found.hit) {
        pixels[py * width + px] = packAlpha(0, 0, 0, 0);
        continue;
      }
      let rgb;
      if (mode === 'gradient' && second) {
        const t = Math.max(0, Math.min(1, (found.y - bounds.minY) / spanY));
        rgb = [lerp(base.r, second.r, t), lerp(base.g, second.g, t), lerp(base.b, second.b, t)];
      } else if (mode === 'noise') {
        const n = nextRandom();
        const k = 0.75 + n * 0.5;
        rgb = [base.r * k, base.g * k, base.b * k];
      } else if (mode === 'radial' && second) {
        const dx = u - 0.5, dy = v - 0.5;
        const t = Math.min(1, Math.hypot(dx, dy) * 2);
        rgb = [lerp(base.r, second.r, t), lerp(base.g, second.g, t), lerp(base.b, second.b, t)];
      } else {
        rgb = [base.r, base.g, base.b];
      }
      // Лёгкое затенение по граням: плоская заливка выглядит мёртвой.
      const shade = pattern === 'flat' ? 1 : 0.82 + found.shade * 0.18;
      pixels[py * width + px] = packAlpha(rgb[0] * shade, rgb[1] * shade, rgb[2] * shade, 255);
      painted++;
    }
  }
  return {
    width, height, pixels,
    report: {
      mode,
      painted,
      coverage: Number((painted / (width * height)).toFixed(3)),
      colors: second ? [color, color2] : [color],
    },
  };
}

/** Словами о форме: что это по пропорциям, где центр, что стоит на земле. */
export function describeShape(probe, extras = {}) {
  // probe отдаёт size {x,y,z}; старый вид bounds {minX..maxZ} тоже понимаем,
  // чтобы функция не зависела от того, кто её позвал.
  const size = probe.size || {};
  const b = probe.bounds || {};
  const width = Number(size.x ?? (b.maxX - b.minX) ?? 0);
  const height = Number(size.y ?? (b.maxY - b.minY) ?? 0);
  const depth = Number(size.z ?? (b.maxZ - b.minZ) ?? 0);
  const volume = Number(probe.volume) || 0;
  const volumeBox = Math.max(1e-9, width * height * depth);
  const fill = volume / volumeBox;
  const parts = [];
  if (fill > 0.72) parts.push('плотный, почти как коробка');
  else if (fill > 0.45) parts.push('объёмный, с выпуклыми боками');
  else if (fill > 0.2) parts.push('тонкий в сечении, силуэт важнее объёма');
  else parts.push('очень тонкий — похоже на пластину или прут');

  const ratios = [width, height, depth];
  const max = Math.max(...ratios);
  const which = max === height ? 'вытянуто вверх' : max === width ? 'вытянуто вбок' : 'вытянуто вглубь';
  parts.push(which);

  if (extras.islands > 1) parts.push(`состоит из ${extras.islands} отдельных кусков`);
  else parts.push('цельное');
  // watertight может прийти из probe (поле watertight) или из дефектов.
  // Раньше брали только extras.watertight, а probe отдаёт его в корне —
  // описание всегда говорило «есть открытые края», даже у закрытого куба.
  const tight = extras.watertight ?? probe.watertight ?? null;
  if (tight === true) parts.push('оболочка закрыта со всех сторон');
  else if (tight === false) parts.push('есть открытые края — это видно на просвет');

  const sizeWord = max > 2 ? 'крупное' : max > 0.4 ? 'обычное' : max > 0.08 ? 'мелкое' : 'крошечное';
  return {
    summary: `${sizeWord} тело: ${parts.join(', ')}.`,
    fill: Number(fill.toFixed(3)),
    proportions: {
      width: Number(width.toFixed(3)),
      height: Number(height.toFixed(3)),
      depth: Number(depth.toFixed(3)),
      longest: max === height ? 'высота' : max === width ? 'ширина' : 'глубина',
    },
    parts,
  };
}

function parseColor(input) {
  const s = String(input || '#8fb8d8').trim();
  if (s.startsWith('#')) {
    const hex = s.slice(1);
    const full = hex.length === 3 ? hex.split('').map((c) => c + c).join('') : hex;
    const n = parseInt(full.slice(0, 6), 16);
    if (!Number.isFinite(n)) throw new RatCoreError('RC-309', `Цвет «${input}» не разобран`, 'Нужен вид #RRGGBB.');
    return { r: (n >> 16) & 255, g: (n >> 8) & 255, b: n & 255 };
  }
  const m = s.match(/rgba?\(([^)]+)\)/i);
  if (m) {
    const [r, g, b] = m[1].split(',').map((v) => Number(v.trim()));
    return { r: r || 0, g: g || 0, b: b || 0 };
  }
  const named = { red: [214, 69, 65], green: [80, 160, 90], blue: [70, 120, 200], white: [240, 240, 240], black: [30, 30, 30], grey: [140, 140, 140], gray: [140, 140, 140], yellow: [230, 200, 80], orange: [230, 140, 60] }[s.toLowerCase()];
  if (named) return { r: named[0], g: named[1], b: named[2] };
  throw new RatCoreError('RC-309', `Цвет «${input}» не разобран`, 'Нужен #RRGGBB или имя: red, green, blue, white, black, grey, yellow, orange.');
}

const lerp = (a, b, t) => a + (b - a) * t;
// В движке пиксели упакованы как 0xAABBGGRR (см. raster.js).
const packAlpha = (r, g, b, a) => (((a & 255) << 24) | ((b & 255) << 16) | ((g & 255) << 8) | (r & 255)) >>> 0;
