// Освещение как в Minecraft: небесный и блочный свет 0..15, распространение BFS.
import { BLOCKS } from './blocks.js';

// Сколько света теряется при входе в блок (15 — непрозрачный).
const OPACITY = new Uint8Array(256);
const EMIT = new Uint8Array(256);
for (const info of BLOCKS) {
  OPACITY[info.id] = info.opaque ? 15 : info.liquid ? 3 : info.key === 'leaves' ? 2 : 1;
  EMIT[info.id] = info.light;
}

class Queue {
  constructor(size = 1 << 16) {
    this.buf = new Int32Array(size);
    this.head = 0;
    this.tail = 0;
  }

  reset() {
    this.head = 0;
    this.tail = 0;
  }

  push(v) {
    if (this.tail === this.buf.length) {
      if (this.head > this.buf.length / 2) {
        this.buf.copyWithin(0, this.head, this.tail);
        this.tail -= this.head;
        this.head = 0;
      } else {
        const next = new Int32Array(this.buf.length * 2);
        next.set(this.buf.subarray(this.head, this.tail));
        this.tail -= this.head;
        this.head = 0;
        this.buf = next;
      }
    }
    this.buf[this.tail++] = v;
  }

  get size() {
    return this.tail - this.head;
  }

  shift() {
    return this.buf[this.head++];
  }
}

const queue = new Queue(1 << 20);

// Распространение света из всех индексов очереди в пределах прямоугольника.
function spread(world, light, box) {
  const { w, d } = world;
  const area = w * d;
  const data = world.data;
  const [x0, z0, x1, z1] = box;
  const top = world.h - 1;
  while (queue.size > 0) {
    const i = queue.shift();
    const level = light[i];
    if (level <= 1) continue;
    const y = (i / area) | 0;
    const rest = i - y * area;
    const z = (rest / w) | 0;
    const x = rest - z * w;
    if (x > x0) visit(i - 1, level);
    if (x < x1) visit(i + 1, level);
    if (z > z0) visit(i - w, level);
    if (z < z1) visit(i + w, level);
    if (y > 0) visit(i - area, level);
    if (y < top) visit(i + area, level);
  }

  function visit(n, level) {
    const next = level - OPACITY[data[n]];
    if (next > light[n]) {
      light[n] = next;
      queue.push(n);
    }
  }
}

// Прямой солнечный свет сверху вниз по колонке.
function skyColumn(world, x, z) {
  const { data, sky, h } = world;
  const area = world.w * world.d;
  let level = 15;
  let i = world.index(x, h - 1, z);
  for (let y = h - 1; y >= 0; y--, i -= area) {
    const op = OPACITY[data[i]];
    if (op >= 15) level = 0;
    else if (op > 1) level = Math.max(0, level - op);
    sky[i] = level;
  }
}

export function computeAllLight(world) {
  const { w, d, h, sky, glow, data } = world;
  const area = w * d;
  sky.fill(0);
  glow.fill(0);
  for (let z = 0; z < d; z++) for (let x = 0; x < w; x++) skyColumn(world, x, z);
  // Источники горизонтального распространения — освещённые клетки рядом с тёмными.
  queue.reset();
  for (let y = 0; y < h; y++) {
    for (let z = 0; z < d; z++) {
      for (let x = 0; x < w; x++) {
        const i = x + w * (z + d * y);
        const level = sky[i];
        if (level <= 1) continue;
        if ((x > 0 && sky[i - 1] < level - 1 && OPACITY[data[i - 1]] < 15)
          || (x < w - 1 && sky[i + 1] < level - 1 && OPACITY[data[i + 1]] < 15)
          || (z > 0 && sky[i - w] < level - 1 && OPACITY[data[i - w]] < 15)
          || (z < d - 1 && sky[i + w] < level - 1 && OPACITY[data[i + w]] < 15)
          || (y > 0 && sky[i - area] < level - 1 && OPACITY[data[i - area]] < 15)) {
          queue.push(i);
        }
      }
    }
  }
  spread(world, sky, [0, 0, w - 1, d - 1]);

  queue.reset();
  for (let i = 0; i < data.length; i++) {
    const emit = EMIT[data[i]];
    if (emit) {
      glow[i] = emit;
      queue.push(i);
    }
  }
  spread(world, glow, [0, 0, w - 1, d - 1]);
}

// Пересчёт света вокруг изменённой области. Возвращает множество ключей чанков,
// в которых освещение действительно изменилось.
export function relight(world, bx0, bz0, bx1, bz1, chunkSize = 16) {
  const { w, d, h, sky, glow, data } = world;
  const x0 = Math.max(0, bx0 - 15);
  const z0 = Math.max(0, bz0 - 15);
  const x1 = Math.min(w - 1, bx1 + 15);
  const z1 = Math.min(d - 1, bz1 + 15);
  const changed = new Set();
  const spanX = x1 - x0 + 1;
  const spanZ = z1 - z0 + 1;
  const beforeSky = new Uint8Array(spanX * spanZ * h);
  const beforeGlow = new Uint8Array(spanX * spanZ * h);
  let k = 0;
  for (let y = 0; y < h; y++) {
    for (let z = z0; z <= z1; z++) {
      const from = world.index(x0, y, z);
      beforeSky.set(sky.subarray(from, from + spanX), k);
      beforeGlow.set(glow.subarray(from, from + spanX), k);
      k += spanX;
    }
  }

  // Небесный свет: колонки заново + свет с границы области.
  for (let z = z0; z <= z1; z++) for (let x = x0; x <= x1; x++) skyColumn(world, x, z);
  queue.reset();
  for (let y = 0; y < h; y++) {
    for (let z = z0; z <= z1; z++) {
      for (let x = x0; x <= x1; x++) {
        const i = world.index(x, y, z);
        if (sky[i] > 1) queue.push(i);
      }
    }
  }
  seedBorder(world, sky, x0, z0, x1, z1);
  spread(world, sky, [x0, z0, x1, z1]);

  // Блочный свет.
  for (let y = 0; y < h; y++) {
    for (let z = z0; z <= z1; z++) {
      const from = world.index(x0, y, z);
      glow.fill(0, from, from + spanX);
    }
  }
  queue.reset();
  for (let y = 0; y < h; y++) {
    for (let z = z0; z <= z1; z++) {
      for (let x = x0; x <= x1; x++) {
        const i = world.index(x, y, z);
        const emit = EMIT[data[i]];
        if (emit) {
          glow[i] = emit;
          queue.push(i);
        }
      }
    }
  }
  seedBorder(world, glow, x0, z0, x1, z1);
  spread(world, glow, [x0, z0, x1, z1]);

  k = 0;
  for (let y = 0; y < h; y++) {
    for (let z = z0; z <= z1; z++) {
      let i = world.index(x0, y, z);
      for (let x = x0; x <= x1; x++, i++, k++) {
        if (sky[i] !== beforeSky[k] || glow[i] !== beforeGlow[k]) {
          markChunks(changed, x, z, chunkSize);
        }
      }
    }
  }
  return changed;
}

// Клетки на краю области получают свет от соседей снаружи.
function seedBorder(world, light, x0, z0, x1, z1) {
  const { w, d, h, data } = world;
  const pull = (i, n) => {
    const next = light[n] - OPACITY[data[i]];
    if (next > light[i]) {
      light[i] = next;
      queue.push(i);
    }
  };
  for (let y = 0; y < h; y++) {
    for (let z = z0; z <= z1; z++) {
      if (x0 > 0) pull(world.index(x0, y, z), world.index(x0 - 1, y, z));
      if (x1 < w - 1) pull(world.index(x1, y, z), world.index(x1 + 1, y, z));
    }
    for (let x = x0; x <= x1; x++) {
      if (z0 > 0) pull(world.index(x, y, z0), world.index(x, y, z0 - 1));
      if (z1 < d - 1) pull(world.index(x, y, z1), world.index(x, y, z1 + 1));
    }
  }
}

export function markChunks(set, x, z, size = 16) {
  const cx = Math.floor(x / size);
  const cz = Math.floor(z / size);
  set.add(`${cx},${cz}`);
  const lx = x - cx * size;
  const lz = z - cz * size;
  if (lx === 0) set.add(`${cx - 1},${cz}`);
  if (lx === size - 1) set.add(`${cx + 1},${cz}`);
  if (lz === 0) set.add(`${cx},${cz - 1}`);
  if (lz === size - 1) set.add(`${cx},${cz + 1}`);
}
