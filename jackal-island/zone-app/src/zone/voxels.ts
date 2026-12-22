import * as THREE from "three";
import { ATT, B, COLLIDE, EMIT, FACE, GLOW, KIND, KINDS, OPAQUE, SWAY, VOID } from "./blocks";

/** The supplied map occupies the first 384×384 blocks; the outer ring is playable too. */
export const BASE_MAP_SIZE = 384;
export const W = 448;
export const D = 448;
export const H = 96;
export const CHUNK = 32;
export const CHUNKS_X = W / CHUNK;
export const CHUNKS_Z = D / CHUNK;

// the arrays carry a one-cell border so neighbour lookups never leave them
const NX = W + 2;
const NZ = D + 2;
const NY = H + 2;
const SZ = NX;
const SY = NX * NZ;
const NEIGHBOURS = [1, -1, SZ, -SZ, SY, -SY];

export interface RayHit {
  x: number;
  y: number;
  z: number;
  id: number;
  dist: number;
}

/** Block storage plus baked sky / lamp light (sky in the high nibble, lamps in the low one). */
export class Voxels {
  readonly blocks = new Uint8Array(NX * NZ * NY);
  readonly light = new Uint8Array(NX * NZ * NY).fill(0xf0);
  /** 1 = built-up column (nothing may grow), 2 = grass is fine but no trees */
  readonly reserved = new Uint8Array(W * D);
  private changeListeners = new Set<(x: number, y: number, z: number, oldId: number, id: number) => void>();

  constructor() {
    const { blocks } = this;
    for (let y = 0; y < NY; y++) {
      for (let z = 0; z < NZ; z++) {
        const row = y * SY + z * SZ;
        if (y === 0 || y === NY - 1 || z === 0 || z === NZ - 1) blocks.fill(VOID, row, row + NX);
        else blocks[row] = blocks[row + NX - 1] = VOID;
      }
    }
  }

  index(x: number, y: number, z: number) {
    return x + 1 + (z + 1) * SZ + (y + 1) * SY;
  }

  inside(x: number, z: number) {
    return x >= 0 && z >= 0 && x < W && z < D;
  }

  get(x: number, y: number, z: number) {
    return x < 0 || y < 0 || z < 0 || x >= W || y >= H || z >= D ? 0 : this.blocks[this.index(x, y, z)];
  }

  set(x: number, y: number, z: number, id: number) {
    if (x < 0 || y < 0 || z < 0 || x >= W || y >= H || z >= D) return;
    const index = this.index(x, y, z);
    const oldId = this.blocks[index];
    if (oldId === id) return;
    this.blocks[index] = id;
    for (const listener of [...this.changeListeners]) listener(x, y, z, oldId, id);
  }

  onChange(listener: (x: number, y: number, z: number, oldId: number, id: number) => void) {
    this.changeListeners.add(listener);
    return () => this.changeListeners.delete(listener);
  }

  /** highest non-air block of a column, −1 when empty */
  top(x: number, z: number) {
    if (!this.inside(x, z)) return -1;
    for (let y = H - 1, i = this.index(x, y, z); y >= 0; y--, i -= SY) if (this.blocks[i]) return y;
    return -1;
  }

  /** y of the surface one can stand on at or below `from` */
  floor(x: number, z: number, from = H - 1) {
    const ix = Math.floor(x);
    const iz = Math.floor(z);
    for (let y = Math.min(H - 1, Math.floor(from)); y >= 0; y--) if (COLLIDE[this.get(ix, y, iz)]) return y + 1;
    return 0;
  }

  /** combined light 0–1 at a point, used to tint the first-person weapon */
  brightness(x: number, y: number, z: number) {
    const ix = Math.floor(x);
    const iy = Math.floor(y);
    const iz = Math.floor(z);
    if (!this.inside(ix, iz) || iy < 0 || iy >= H) return 1;
    const l = this.light[this.index(ix, iy, iz)];
    return Math.max((l >> 4) / 15, ((l & 15) / 15) * 0.8);
  }

  /** first collidable block along a ray (Amanatides–Woo) */
  raycast(o: THREE.Vector3, d: THREE.Vector3, max: number): RayHit | null {
    let x = Math.floor(o.x);
    let y = Math.floor(o.y);
    let z = Math.floor(o.z);
    const sx = Math.sign(d.x);
    const sy = Math.sign(d.y);
    const sz = Math.sign(d.z);
    const first = (p: number, c: number, dir: number) => (dir === 0 ? Infinity : ((dir > 0 ? c + 1 : c) - p) / dir);
    let tx = first(o.x, x, d.x);
    let ty = first(o.y, y, d.y);
    let tz = first(o.z, z, d.z);
    const dx = Math.abs(1 / d.x);
    const dy = Math.abs(1 / d.y);
    const dz = Math.abs(1 / d.z);
    let t = 0;
    while (t < max) {
      const id = this.get(x, y, z);
      if (COLLIDE[id]) return { x, y, z, id, dist: t };
      if (tx < ty && tx < tz) {
        t = tx;
        tx += dx;
        x += sx;
      } else if (ty < tz) {
        t = ty;
        ty += dy;
        y += sy;
      } else {
        t = tz;
        tz += dz;
        z += sz;
      }
      if (y < 0 || (y >= H && sy >= 0)) return null;
    }
    return null;
  }

  /** Minecraft-style flood-filled light. Without arguments it relights the whole map. */
  computeLight(x0 = 0, z0 = 0, x1 = W - 1, z1 = D - 1) {
    x0 = Math.max(0, x0);
    z0 = Math.max(0, z0);
    x1 = Math.min(W - 1, x1);
    z1 = Math.min(D - 1, z1);
    const { blocks, light } = this;
    const sky: number[][] = Array.from({ length: 16 }, () => []);
    const lamp: number[][] = Array.from({ length: 16 }, () => []);
    const rw = x1 - x0 + 3;
    const highest = new Int16Array(rw * (z1 - z0 + 3)).fill(-1);
    for (let z = z0 - 1; z <= z1 + 1; z++) {
      for (let x = x0 - 1; x <= x1 + 1; x++) highest[(z - z0 + 1) * rw + x - x0 + 1] = this.top(x, z);
    }

    // sunlight falls straight down until something blocks it
    for (let z = z0; z <= z1; z++) {
      for (let x = x0; x <= x1; x++) {
        let l = 15;
        for (let y = H - 1, i = this.index(x, y, z); y >= 0; y--, i -= SY) {
          const id = blocks[i];
          if (id === 0) {
            light[i] = l << 4;
            continue;
          }
          const a = ATT[id];
          l = a >= 15 ? 0 : Math.max(0, l - a);
          const g = GLOW[id];
          light[i] = (l << 4) | g;
          if (g > 1) lamp[g].push(i);
        }
      }
    }

    // sunlit cells next to darker ones are the seeds of the flood fill
    const darker = (j: number, l: number) => light[j] >> 4 < l - 1 && ATT[blocks[j]] < 15;
    for (let z = z0; z <= z1; z++) {
      for (let x = x0; x <= x1; x++) {
        const c = (z - z0 + 1) * rw + x - x0 + 1;
        const from = Math.min(H - 1, Math.max(highest[c], highest[c - 1], highest[c + 1], highest[c - rw], highest[c + rw]) + 1);
        for (let y = from, i = this.index(x, from, z); y >= 0; y--, i -= SY) {
          const l = light[i] >> 4;
          if (l === 0) break;
          if (l > 1 && (darker(i + 1, l) || darker(i - 1, l) || darker(i + SZ, l) || darker(i - SZ, l))) sky[l].push(i);
        }
      }
    }

    // when relighting a patch, light also flows in from the untouched surroundings
    const border = (x: number, z: number) => {
      if (!this.inside(x, z)) return;
      for (let y = 0, i = this.index(x, 0, z); y < H; y++, i += SY) {
        const s = light[i] >> 4;
        const b = light[i] & 15;
        if (s > 1) sky[s].push(i);
        if (b > 1) lamp[b].push(i);
      }
    };
    for (let x = x0; x <= x1; x++) {
      border(x, z0 - 1);
      border(x, z1 + 1);
    }
    for (let z = z0; z <= z1; z++) {
      border(x0 - 1, z);
      border(x1 + 1, z);
    }

    const spread = (queue: number[][], shift: number) => {
      for (let level = 15; level > 1; level--) {
        const list = queue[level];
        for (let k = 0; k < list.length; k++) {
          const i = list[k];
          if (((light[i] >> shift) & 15) !== level) continue;
          for (let n = 0; n < 6; n++) {
            const j = i + NEIGHBOURS[n];
            const a = ATT[blocks[j]];
            if (a >= 15) continue;
            const next = level - (a > 1 ? a : 1);
            if (next > ((light[j] >> shift) & 15)) {
              light[j] = shift ? (next << 4) | (light[j] & 15) : (light[j] & 0xf0) | next;
              if (next > 1) queue[next].push(j);
            }
          }
        }
      }
    };
    spread(sky, 4);
    spread(lamp, 0);
  }
}

/* ───────────────────────── meshing ───────────────────────── */

/** Growable quad buffer that turns into one indexed geometry. */
class Quads {
  n = 0;
  private cap = 6000;
  private pos = new Float32Array(this.cap * 12);
  private nor = new Int8Array(this.cap * 16);
  private uvl = new Uint16Array(this.cap * 16);
  private lum = new Uint8Array(this.cap * 16);
  private idx = new Uint32Array(this.cap * 6);

  private grow() {
    this.cap *= 2;
    const bigger = <T extends Float32Array | Int8Array | Uint16Array | Uint8Array | Uint32Array>(old: T, next: T) => {
      next.set(old);
      return next;
    };
    this.pos = bigger(this.pos, new Float32Array(this.cap * 12));
    this.nor = bigger(this.nor, new Int8Array(this.cap * 16));
    this.uvl = bigger(this.uvl, new Uint16Array(this.cap * 16));
    this.lum = bigger(this.lum, new Uint8Array(this.cap * 16));
    this.idx = bigger(this.idx, new Uint32Array(this.cap * 6));
  }

  /**
   * One quad: origin a, edges u and v, normal n. `c0…c3` hold packed corner light
   * (ao 2 bits | sky 4 bits | lamp 4 bits) for the corners a, a+u, a+u+v, a+v.
   */
  add(
    ax: number,
    ay: number,
    az: number,
    ux: number,
    uy: number,
    uz: number,
    vx: number,
    vy: number,
    vz: number,
    nx: number,
    ny: number,
    nz: number,
    tu: number,
    tv: number,
    mirrorU: boolean,
    mirrorV: boolean,
    layer: number,
    fx: number,
    emit: number,
    c0: number,
    c1: number,
    c2: number,
    c3: number,
    flip: boolean,
  ) {
    if (this.n === this.cap) this.grow();
    const q = this.n++;
    const { pos, nor, uvl, lum, idx } = this;
    let p = q * 12;
    pos[p++] = ax;
    pos[p++] = ay;
    pos[p++] = az;
    pos[p++] = ax + ux;
    pos[p++] = ay + uy;
    pos[p++] = az + uz;
    pos[p++] = ax + ux + vx;
    pos[p++] = ay + uy + vy;
    pos[p++] = az + uz + vz;
    pos[p++] = ax + vx;
    pos[p++] = ay + vy;
    pos[p] = az + vz;
    const u0 = mirrorU ? tu * 16 : 0;
    const u1 = mirrorU ? 0 : tu * 16;
    const v0 = mirrorV ? tv * 16 : 0;
    const v1 = mirrorV ? 0 : tv * 16;
    for (let k = 0; k < 4; k++) {
      const t = q * 16 + k * 4;
      const c = k === 0 ? c0 : k === 1 ? c1 : k === 2 ? c2 : c3;
      nor[t] = nx;
      nor[t + 1] = ny;
      nor[t + 2] = nz;
      uvl[t] = k === 1 || k === 2 ? u1 : u0;
      uvl[t + 1] = k > 1 ? v1 : v0;
      uvl[t + 2] = layer;
      uvl[t + 3] = fx;
      lum[t] = (c & 3) * 85;
      lum[t + 1] = ((c >> 2) & 15) * 17;
      lum[t + 2] = ((c >> 6) & 15) * 17;
      lum[t + 3] = emit;
    }
    // split along the brighter diagonal, otherwise corner shadows look skewed
    const sum = (c: number) => (c & 3) * 4 + ((c >> 2) & 15) + ((c >> 6) & 15);
    const b = q * 4;
    const i = q * 6;
    const s = sum(c0) + sum(c2) > sum(c1) + sum(c3) ? 0 : 1;
    idx[i] = b + s;
    idx[i + 1] = b + s + (flip ? 2 : 1);
    idx[i + 2] = b + s + (flip ? 1 : 2);
    idx[i + 3] = b + s;
    idx[i + 4] = b + (flip ? (s + 3) & 3 : s + 2);
    idx[i + 5] = b + (flip ? s + 2 : (s + 3) & 3);
  }

  build() {
    if (!this.n) return null;
    const nv = this.n * 4;
    const ni = this.n * 6;
    const g = new THREE.BufferGeometry();
    g.setAttribute("position", new THREE.BufferAttribute(this.pos.slice(0, nv * 3), 3));
    g.setAttribute("normal", new THREE.BufferAttribute(this.nor.slice(0, nv * 4), 4, true));
    g.setAttribute("uvl", new THREE.BufferAttribute(this.uvl.slice(0, nv * 4), 4));
    g.setAttribute("lum", new THREE.BufferAttribute(this.lum.slice(0, nv * 4), 4, true));
    g.setIndex(new THREE.BufferAttribute(nv > 65535 ? this.idx.slice(0, ni) : Uint16Array.from(this.idx.subarray(0, ni)), 1));
    return g;
  }
}

/** ambient occlusion and smooth light of one face corner, packed as ao | sky << 2 | lamp << 6 */
function corner(blocks: Uint8Array, light: Uint8Array, o: number, du: number, dv: number) {
  const a = OPAQUE[blocks[o + du]];
  const b = OPAQUE[blocks[o + dv]];
  const c = OPAQUE[blocks[o + du + dv]];
  let l = light[o];
  let sky = l >> 4;
  let lamp = l & 15;
  let n = 1;
  if (!a) {
    l = light[o + du];
    sky += l >> 4;
    lamp += l & 15;
    n++;
  }
  if (!b) {
    l = light[o + dv];
    sky += l >> 4;
    lamp += l & 15;
    n++;
  }
  if (!c && !(a && b)) {
    l = light[o + du + dv];
    sky += l >> 4;
    lamp += l & 15;
    n++;
  }
  const ao = a && b ? 0 : 3 - a - b - c;
  return ao | (((sky / n + 0.5) | 0) << 2) | (((lamp / n + 0.5) | 0) << 6);
}

const U_CONST = 1 << 16;
const V_CONST = 1 << 17;
const maskA = new Int32Array(CHUNK * Math.max(CHUNK, H));
const maskB = new Int32Array(CHUNK * Math.max(CHUNK, H));
const solid = new Quads();
const cutout = new Quads();
const water = new Quads();

export interface ChunkGeometry {
  solid: THREE.BufferGeometry | null;
  cutout: THREE.BufferGeometry | null;
  water: THREE.BufferGeometry | null;
}

/** Greedy mesher: neighbouring faces with the same texture and light collapse into one quad. */
export function meshChunk(world: Voxels, cx: number, cz: number): ChunkGeometry {
  const { blocks, light } = world;
  const ox = cx * CHUNK;
  const oz = cz * CHUNK;
  let height = 1;
  for (let z = 0; z < CHUNK; z++) for (let x = 0; x < CHUNK; x++) height = Math.max(height, world.top(ox + x, oz + z) + 1);
  solid.n = cutout.n = water.n = 0;
  const base = world.index(ox, 0, oz);

  for (let d = 0; d < 6; d++) {
    const axis = d >> 1;
    const sign = d & 1 ? -1 : 1;
    const ss = axis === 0 ? 1 : axis === 1 ? SY : SZ;
    const su = axis === 0 ? SZ : 1;
    const sv = axis === 1 ? SZ : SY;
    const slices = axis === 1 ? height : CHUNK;
    const nv = axis === 1 ? CHUNK : height;
    const out = sign * ss;
    const flip = axis === 2 ? sign < 0 : sign > 0;
    const mirrorU = d === 0 || d === 5;
    const nx = axis === 0 ? sign * 127 : 0;
    const ny = axis === 1 ? sign * 127 : 0;
    const nz = axis === 2 ? sign * 127 : 0;

    // the underside of the world is never visible
    for (let s = d === 3 ? 1 : 0; s < slices; s++) {
      let n = 0;
      let any = false;
      for (let v = 0; v < nv; v++) {
        let i = base + s * ss + v * sv;
        for (let u = 0; u < CHUNK; u++, i += su, n++) {
          maskA[n] = 0;
          const id = blocks[i];
          if (id === 0) continue;
          const kind = KIND[id];
          if (kind === KINDS.AIR || kind > KINDS.WATER) continue;
          const o = i + out;
          const nb = blocks[o];
          if (OPAQUE[nb] || (kind !== KINDS.SOLID && nb === id)) continue;
          const c0 = corner(blocks, light, o, -su, -sv);
          const c1 = corner(blocks, light, o, su, -sv);
          const c2 = corner(blocks, light, o, su, sv);
          const c3 = corner(blocks, light, o, -su, sv);
          maskA[n] =
            id |
            ((c0 & 3) << 8) |
            ((c1 & 3) << 10) |
            ((c2 & 3) << 12) |
            ((c3 & 3) << 14) |
            (c0 === c1 && c3 === c2 ? U_CONST : 0) |
            (c0 === c3 && c1 === c2 ? V_CONST : 0);
          maskB[n] = (c0 >> 2) | ((c1 >> 2) << 8) | ((c2 >> 2) << 16) | ((c3 >> 2) << 24);
          any = true;
        }
      }
      if (!any) continue;

      n = 0;
      for (let v = 0; v < nv; v++) {
        for (let u = 0; u < CHUNK; ) {
          const a = maskA[n];
          if (a === 0) {
            u++;
            n++;
            continue;
          }
          const b = maskB[n];
          let w = 1;
          if (a & U_CONST) while (u + w < CHUNK && maskA[n + w] === a && maskB[n + w] === b) w++;
          let h = 1;
          if (a & V_CONST) {
            grow: while (v + h < nv) {
              for (let k = 0; k < w; k++) {
                const m = n + k + h * CHUNK;
                if (maskA[m] !== a || maskB[m] !== b) break grow;
              }
              h++;
            }
          }
          for (let k = 0; k < h; k++) maskA.fill(0, n + k * CHUNK, n + k * CHUNK + w);

          const id = a & 255;
          const kind = KIND[id];
          const target = kind === KINDS.SOLID ? solid : kind === KINDS.WATER ? water : cutout;
          const c0 = ((a >> 8) & 3) | ((b & 255) << 2);
          const c1 = ((a >> 10) & 3) | (((b >> 8) & 255) << 2);
          const c2 = ((a >> 12) & 3) | (((b >> 16) & 255) << 2);
          const c3 = ((a >> 14) & 3) | ((b >>> 24) << 2);
          const far = s + (sign > 0 ? 1 : 0);
          const layer = FACE[id * 6 + d];
          if (axis === 0) {
            target.add(ox + far, v, oz + u, 0, 0, w, 0, h, 0, nx, ny, nz, w, h, mirrorU, false, layer, 0, EMIT[id], c0, c1, c2, c3, flip);
          } else if (axis === 1) {
            const y = kind === KINDS.WATER && sign > 0 ? far - 0.14 : far;
            target.add(ox + u, y, oz + v, w, 0, 0, 0, 0, h, nx, ny, nz, w, h, false, true, layer, 0, EMIT[id], c0, c1, c2, c3, flip);
          } else {
            target.add(ox + u, v, oz + far, w, 0, 0, 0, h, 0, nx, ny, nz, w, h, mirrorU, false, layer, 0, EMIT[id], c0, c1, c2, c3, flip);
          }
          u += w;
          n += w;
        }
      }
    }
  }

  // plants, fences, signs, vines
  for (let y = 0; y < height; y++) {
    for (let z = 0; z < CHUNK; z++) {
      let i = base + y * SY + z * SZ;
      for (let x = 0; x < CHUNK; x++, i++) {
        const id = blocks[i];
        if (id !== 0 && KIND[id] > KINDS.WATER) thinShape(world, i, id, ox + x, y, oz + z);
      }
    }
  }
  return { solid: solid.build(), cutout: cutout.build(), water: water.build() };
}

function thinShape(world: Voxels, i: number, id: number, x: number, y: number, z: number) {
  const { blocks, light } = world;
  const l = 3 | ((light[i] >> 4) << 2) | ((light[i] & 15) << 6);
  const layer = FACE[id * 6];
  const emit = EMIT[id];
  /** vertical quad from (x0,z0) to (x1,z1) */
  const wall = (x0: number, z0: number, x1: number, z1: number, tu: number, nx: number, ny: number, nz: number, fx = 0, h = 1, texture = layer) =>
    cutout.add(x + x0, y, z + z0, x1 - x0, 0, z1 - z0, 0, h, 0, nx, ny, nz, tu, 1, false, false, texture, fx, emit, l, l, l, l, false);

  switch (KIND[id]) {
    case KINDS.PLANT: {
      const sway = SWAY[id];
      const jx = sway ? (((x * 73 + z * 31) % 11) / 10 - 0.5) * 0.36 : 0;
      const jz = sway ? (((x * 17 + z * 91) % 13) / 12 - 0.5) * 0.36 : 0;
      wall(0.1 + jx, 0.1 + jz, 0.9 + jx, 0.9 + jz, 1, 0, 127, 0, sway);
      wall(0.9 + jx, 0.1 + jz, 0.1 + jx, 0.9 + jz, 1, 0, 127, 0, sway);
      break;
    }
    case KINDS.PANE: {
      const joins = (j: number) => {
        const n = blocks[j];
        return KIND[n] === KINDS.PANE || OPAQUE[n] === 1;
      };
      const west = joins(i - 1);
      const east = joins(i + 1);
      const north = joins(i - SZ);
      const south = joins(i + SZ);
      const alone = !west && !east && !north && !south;
      if ((west && east) || alone) wall(0, 0.5, 1, 0.5, 1, 0, 0, 127);
      else {
        if (west) wall(0, 0.5, 0.5, 0.5, 0.5, 0, 0, 127);
        if (east) wall(0.5, 0.5, 1, 0.5, 0.5, 0, 0, 127);
      }
      if (north && south) wall(0.5, 0, 0.5, 1, 1, 127, 0, 0);
      else {
        if (north) wall(0.5, 0, 0.5, 0.5, 0.5, 127, 0, 0);
        if (south) wall(0.5, 0.5, 0.5, 1, 0.5, 127, 0, 0);
      }
      break;
    }
    case KINDS.BOARD_Z:
      wall(0, 0.55, 1, 0.55, 1, 0, 0, 127);
      break;
    case KINDS.BOARD_X:
      wall(0.55, 1, 0.55, 0, 1, 127, 0, 0);
      break;
    case KINDS.VINE:
      if (OPAQUE[blocks[i - 1]]) wall(0.05, 1, 0.05, 0, 1, 127, 0, 0);
      if (OPAQUE[blocks[i + 1]]) wall(0.95, 0, 0.95, 1, 1, -127, 0, 0);
      if (OPAQUE[blocks[i - SZ]]) wall(0, 0.05, 1, 0.05, 1, 0, 0, 127);
      if (OPAQUE[blocks[i + SZ]]) wall(1, 0.95, 0, 0.95, 1, 0, 0, -127);
      break;
    case KINDS.CAMPFIRE: {
      const flame = FACE[id * 6 + 2];
      // два креста дров и три слоя пламени — огонь плотнее и живее
      wall(0.15, 0.15, 0.85, 0.85, 1, 0, 127, 0, 0, 0.32);
      wall(0.85, 0.15, 0.15, 0.85, 1, 0, 127, 0, 0, 0.32);
      wall(0.3, 0.3, 0.7, 0.7, 1, 0, 127, 0, 0, 0.86, flame);
      wall(0.7, 0.3, 0.3, 0.7, 1, 0, 127, 0, 0, 0.86, flame);
      wall(0.2, 0.5, 0.8, 0.5, 1, 0, 127, 0, 0, 0.7, flame);
      wall(0.5, 0.2, 0.5, 0.8, 1, 0, 127, 0, 0, 0.7, flame);
      break;
    }
    case KINDS.CACTUS: {
      const top = FACE[id * 6 + 2];
      wall(0.12, 0.12, 0.12, 0.88, 1, -127, 0, 0);
      wall(0.88, 0.12, 0.88, 0.88, 1, 127, 0, 0);
      wall(0.12, 0.12, 0.88, 0.12, 1, 0, 0, -127);
      wall(0.12, 0.88, 0.88, 0.88, 1, 0, 0, 127);
      cutout.add(x + 0.12, y + 0.98, z + 0.12, 0.76, 0, 0, 0, 0, 0.76, 0, 127, 0, 1, 1, false, true, top, 0, emit, l, l, l, l, false);
      break;
    }
    case KINDS.CARPET:
      cutout.add(x, y + 0.04, z, 1, 0, 0, 0, 0, 1, 0, 127, 0, 1, 1, false, true, layer, 0, emit, l, l, l, l, true);
      break;
  }
}

/** Blocks that shatter when a bullet passes through them. */
export function shatter(id: number) {
  if (id === B.win || id === B.winLit) return B.winBroken;
  if (id === B.glass) return B.glassBroken;
  if (id === B.winBroken || id === B.glassBroken || id === B.lamp || id === B.lampOff) return 0;
  return -1;
}
