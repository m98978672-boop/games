// Хранилище мира: блоки, столкновения, лучи, изменения для сохранения.
import { WORLD_W, WORLD_D, WORLD_H, SEA } from '../core/constants.js';
import { B, BLOCKS } from './blocks.js';

export class World {
  constructor(seed = 1, { w = WORLD_W, h = WORLD_H, d = WORLD_D } = {}) {
    this.seed = seed;
    this.w = w;
    this.h = h;
    this.d = d;
    this.area = w * d;
    this.data = new Uint8Array(w * h * d);
    this.sky = new Uint8Array(w * h * d);
    this.glow = new Uint8Array(w * h * d);
    this.mods = new Map();      // index -> id, отличия от сгенерированного мира
    this.containers = new Map(); // index -> id ящика
    this.listeners = [];
  }

  index(x, y, z) {
    return x + this.w * (z + this.d * y);
  }

  inside(x, y, z) {
    return x >= 0 && z >= 0 && y >= 0 && x < this.w && z < this.d && y < this.h;
  }

  get(x, y, z) {
    if (y >= this.h) return B.air;
    if (y < 0) return B.bedrock;
    if (x < 0 || z < 0 || x >= this.w || z >= this.d) return y <= SEA ? B.water : B.air;
    return this.data[x + this.w * (z + this.d * y)];
  }

  // Запись во время генерации: не считается изменением игрока.
  place(x, y, z, id) {
    if (!this.inside(x, y, z)) return;
    this.data[this.index(x, y, z)] = id;
  }

  set(x, y, z, id) {
    if (!this.inside(x, y, z)) return false;
    const i = this.index(x, y, z);
    const old = this.data[i];
    if (old === id) return false;
    this.data[i] = id;
    this.mods.set(i, id);
    for (const fn of this.listeners) fn(x, y, z, old, id);
    return true;
  }

  onChange(fn) {
    this.listeners.push(fn);
  }

  // Высота коллизии блока (0 — проходим). За границей мира — стена.
  solidHeight(x, y, z) {
    if (y >= this.h) return 0;
    if (x < 0 || z < 0 || x >= this.w || z >= this.d) return 1;
    if (y < 0) return 1;
    const info = BLOCKS[this.data[x + this.w * (z + this.d * y)]];
    return info.solid ? info.height : 0;
  }

  isSolid(x, y, z) {
    return this.solidHeight(x, y, z) > 0;
  }

  isOpaque(x, y, z) {
    return BLOCKS[this.get(x, y, z)].opaque;
  }

  isWater(x, y, z) {
    return this.get(x, y, z) === B.water;
  }

  // Верхний твёрдый блок колонки (или -1).
  topSolid(x, z, fromY = this.h - 1) {
    for (let y = fromY; y >= 0; y--) if (this.isSolid(x, y, z)) return y;
    return -1;
  }

  // Высота ног для существа в колонке: первый свободный уровень над твёрдым.
  standY(x, z, fromY = this.h - 1) {
    const top = this.topSolid(Math.floor(x), Math.floor(z), fromY);
    if (top < 0) return 1;
    return top + this.solidHeight(Math.floor(x), top, Math.floor(z));
  }

  // DDA-луч. accept(id) решает, в какие блоки луч «упирается».
  raycast(ox, oy, oz, dx, dy, dz, maxDist, accept) {
    const len = Math.hypot(dx, dy, dz) || 1;
    dx /= len; dy /= len; dz /= len;
    let x = Math.floor(ox);
    let y = Math.floor(oy);
    let z = Math.floor(oz);
    const sx = dx > 0 ? 1 : -1;
    const sy = dy > 0 ? 1 : -1;
    const sz = dz > 0 ? 1 : -1;
    const tdx = dx !== 0 ? Math.abs(1 / dx) : Infinity;
    const tdy = dy !== 0 ? Math.abs(1 / dy) : Infinity;
    const tdz = dz !== 0 ? Math.abs(1 / dz) : Infinity;
    let tmx = dx !== 0 ? (dx > 0 ? x + 1 - ox : ox - x) * tdx : Infinity;
    let tmy = dy !== 0 ? (dy > 0 ? y + 1 - oy : oy - y) * tdy : Infinity;
    let tmz = dz !== 0 ? (dz > 0 ? z + 1 - oz : oz - z) * tdz : Infinity;
    let nx = 0;
    let ny = 0;
    let nz = 0;
    let t = 0;
    for (let steps = 0; steps < 512; steps++) {
      if (t > maxDist) return null;
      const id = this.get(x, y, z);
      if (id !== B.air && accept(id)) {
        const info = BLOCKS[id];
        if (info.shape === 'slab') {
          const hit = rayBox(ox, oy, oz, dx, dy, dz, x, y, z, x + 1, y + info.height, z + 1);
          if (hit && hit.t <= maxDist) return { x, y, z, id, t: hit.t, nx: hit.nx, ny: hit.ny, nz: hit.nz };
        } else {
          return { x, y, z, id, t, nx, ny, nz };
        }
      }
      if (tmx < tmy && tmx < tmz) {
        x += sx; t = tmx; tmx += tdx; nx = -sx; ny = 0; nz = 0;
      } else if (tmy < tmz) {
        y += sy; t = tmy; tmy += tdy; nx = 0; ny = -sy; nz = 0;
      } else {
        z += sz; t = tmz; tmz += tdz; nx = 0; ny = 0; nz = -sz;
      }
      if (y < 0 || y > this.h + 8) return null;
    }
    return null;
  }

  // Видимость между двумя точками (листва и стены закрывают, стекло и решётки — нет).
  lineOfSight(ax, ay, az, bx, by, bz) {
    const dx = bx - ax;
    const dy = by - ay;
    const dz = bz - az;
    const dist = Math.hypot(dx, dy, dz);
    if (dist < 0.01) return true;
    return !this.raycast(ax, ay, az, dx, dy, dz, dist, blocksSight);
  }
}

export const blocksSight = (id) => {
  const info = BLOCKS[id];
  return (info.solid && id !== B.glass && id !== B.bars) || id === B.leaves;
};

export const stopsBullets = (id) => {
  const info = BLOCKS[id];
  return info.solid || id === B.dynamite;
};

export const targetable = (id) => id !== B.air && id !== B.water;

export function rayBox(ox, oy, oz, dx, dy, dz, x0, y0, z0, x1, y1, z1) {
  let tmin = 0;
  let tmax = Infinity;
  let nx = 0;
  let ny = 0;
  let nz = 0;
  const axes = [
    [ox, dx, x0, x1, 0],
    [oy, dy, y0, y1, 1],
    [oz, dz, z0, z1, 2],
  ];
  for (const [o, d, lo, hi, axis] of axes) {
    if (Math.abs(d) < 1e-9) {
      if (o < lo || o > hi) return null;
      continue;
    }
    let t0 = (lo - o) / d;
    let t1 = (hi - o) / d;
    let sign = -1;
    if (t0 > t1) {
      const tmp = t0; t0 = t1; t1 = tmp;
      sign = 1;
    }
    if (t0 > tmin) {
      tmin = t0;
      nx = axis === 0 ? sign : 0;
      ny = axis === 1 ? sign : 0;
      nz = axis === 2 ? sign : 0;
    }
    if (t1 < tmax) tmax = t1;
    if (tmin > tmax) return null;
  }
  return { t: tmin, nx, ny, nz };
}
