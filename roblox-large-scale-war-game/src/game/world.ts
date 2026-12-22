import type { Team } from '../data/factions';

/** Карта 1200 × 1200 м: север — скалы и снег, юг — сухая степь, посередине река с тремя мостами. */
export const CELL = 4, N = 300, SIZE = CELL * N, HALF = SIZE / 2, WATER = 0;
export const BASE_Z = 410, BASE_H = [13, 8] as const, DECK = 4.2, BRIDGE_W = 7.5, BRIDGE_L = 27;
export const LANE_X = [-300, 0, 300];

export const enum G { Grass, Dry, Snow, Rock, Dirt, Road, Pad, Sand, Bed, Burnt, Tundra, Runway }

export interface Prop { id: string; x: number; y: number; z: number; yaw: number; s: number }
export interface Solid {
  x: number; z: number; hx: number; hz: number; y: number; h: number;
  kind: 'house' | 'wall' | 'bag' | 'hog' | 'unit'; hp: number; dead: boolean; prop?: Prop; team?: Team; owner?: number;
}

export function hash(x: number, y: number, s = 0) {
  let h = Math.imul(x | 0, 374761393) + Math.imul(y | 0, 668265263) + Math.imul(s | 0, 1442695041);
  h = Math.imul(h ^ (h >>> 13), 1274126177);
  return ((h ^ (h >>> 16)) >>> 0) / 4294967296;
}
const fade = (t: number) => t * t * (3 - 2 * t);
export function noise(x: number, y: number, s = 0) {
  const xi = Math.floor(x), yi = Math.floor(y), u = fade(x - xi), v = fade(y - yi);
  const a = hash(xi, yi, s), b = hash(xi + 1, yi, s), c = hash(xi, yi + 1, s), d = hash(xi + 1, yi + 1, s);
  return a + (b - a) * u + (c - a) * v + (a - b - c + d) * u * v;
}
const fbm = (x: number, y: number, s: number) => noise(x, y, s) * 0.55 + noise(x * 2.1, y * 2.1, s + 1) * 0.29 + noise(x * 4.3, y * 4.3, s + 2) * 0.16;
export const clamp = (v: number, a: number, b: number) => (v < a ? a : v > b ? b : v);
export const smooth = (a: number, b: number, v: number) => fade(clamp((v - a) / (b - a), 0, 1));
const mix = (a: number, b: number, t: number) => a + (b - a) * t;

export const riverZ = (x: number) => 34 * Math.sin(x / 165) + 16 * Math.sin(x / 70 + 1.3);

/** Местные координаты базы → мир. Перёд базы (+z) смотрит на врага. */
export function toWorld(team: Team, lx: number, lz: number): [number, number] {
  const s = team ? -1 : 1;
  return [s * lx, (team ? BASE_Z : -BASE_Z) + s * lz];
}
export const baseYaw = (team: Team) => (team ? Math.PI : 0);

type P2 = [number, number];
/** Дорога от ворот Гранита до ворот Степи по одному из трёх направлений */
export function lanePath(i: number): P2[] {
  const s = i - 1, bx = LANE_X[i], rz = riverZ(bx);
  if (s === 0) return [[0, -318], [0, -215], [15, rz - 92], [0, rz - 32], [0, rz + 32], [-15, rz + 92], [0, 215], [0, 318]];
  return [[0, -318], [s * 95, -284], [s * 250, -212], [bx, -110], [bx, rz - 32], [bx, rz + 32], [bx, 110], [s * 250, 212], [s * 95, 284], [0, 318]];
}

function segDist(px: number, pz: number, a: P2, b: P2) {
  const dx = b[0] - a[0], dz = b[1] - a[1], t = clamp(((px - a[0]) * dx + (pz - a[1]) * dz) / (dx * dx + dz * dz), 0, 1);
  return Math.hypot(px - a[0] - dx * t, pz - a[1] - dz * t);
}

export class World {
  h = new Int16Array(N * N);
  t = new Uint8Array(N * N);
  shade = new Uint8Array(N * N);
  h0: Int16Array;
  /** исходные покрытия: по дорогам и плацам воронка только чернит */
  t0: Uint8Array;
  props: Prop[] = [];
  solids: Solid[] = [];
  lanes = [0, 1, 2].map(lanePath);
  private grid = new Map<number, Solid[]>();

  constructor() {
    const raw = new Float32Array(N * N), road = new Float32Array(N * N);
    for (let j = 0; j < N; j++) for (let i = 0; i < N; i++) {
      const x = (i + 0.5) * CELL - HALF, z = (j + 0.5) * CELL - HALF, k = j * N + i;
      let h = 1 + fbm(x * 0.0062 + 40, z * 0.0062 + 9, 3) * 22 + fbm(x * 0.021, z * 0.021, 11) * 5 - 4;
      h += Math.max(0, fbm(x * 0.0105 + 3, z * 0.0105, 21) - 0.56) * 62;
      const e = Math.max(Math.abs(x), Math.abs(z)) / HALF;
      h += smooth(0.87, 1, e) * (26 + 26 * noise(x * 0.02, z * 0.02, 5));
      raw[k] = Math.max(1, h);
      let d = 1e9;
      for (const L of this.lanes) for (let s = 0; s < L.length - 1; s++) d = Math.min(d, segDist(x, z, L[s], L[s + 1]));
      road[k] = d;
    }
    const soft = this.blur(this.blur(raw, 7), 7);
    for (let j = 0; j < N; j++) for (let i = 0; i < N; i++) {
      const x = (i + 0.5) * CELL - HALF, z = (j + 0.5) * CELL - HALF, k = j * N + i;
      const rd = Math.abs(z - riverZ(x)), d = road[k];
      let h = mix(soft[k], raw[k], smooth(6, 34, d));
      const vill = 1 - smooth(96, 128, Math.max(Math.abs(x), rd));
      h = mix(h, Math.min(soft[k], 6), vill);
      h = mix(DECK, h, smooth(30, 78, rd + Math.min(d, 60) * 0.7 + (d > 40 ? 40 : 0)));
      h = mix(-3.2 - noise(x * 0.05, z * 0.05, 7), h, smooth(11, 25, rd));
      const team: Team = z < 0 ? 0 : 1, s = team ? -1 : 1, lx = x * s, lz = (z - (team ? BASE_Z : -BASE_Z)) * s;
      const pad = Math.max(Math.abs(lx) - 142, Math.abs(lz + 4) - 112);
      h = mix(BASE_H[team], h, smooth(0, 46, pad));
      this.h[k] = Math.round(h);
      this.shade[k] = Math.floor(hash(i, j, 5) * 255);
      const v = z / HALF + (noise(x * 0.018, z * 0.018, 31) - 0.5) * 0.5 + (hash(i, j, 77) - 0.5) * 0.05;
      let t: G = v < -0.42 ? G.Snow : v < -0.12 ? G.Tundra : v < 0.17 ? G.Grass : v < 0.6 ? G.Dry : hash(i, j, 3) < 0.5 ? G.Dry : G.Sand;
      if (noise(x * 0.045, z * 0.045, 51) > 0.76) t = G.Dirt;
      if (rd < 27) t = h < 0.4 ? G.Bed : G.Sand;
      if (h > 26 + 6 * noise(x * 0.05, z * 0.05, 2)) t = v < 0 ? G.Snow : G.Rock;
      if (d < 5.4) t = G.Road; else if (d < 8.4 && hash(i, j, 8) < 0.55) t = G.Dirt;
      if (pad < 0) {
        t = hash(i, j, 12) < 0.1 ? G.Dirt : v < 0 ? (hash(i, j, 14) < 0.45 ? G.Snow : G.Tundra) : (hash(i, j, 14) < 0.5 ? G.Sand : G.Dry);
        if (Math.abs(lx) < 82 && lz > -92 && lz < 58 && hash(i, j, 15) > 0.05) t = G.Pad;
        if (Math.abs(lx + 118) < 9 && lz > -72 && lz < 104) t = G.Runway;
        if (Math.abs(lx - 112) < 10 && Math.abs(((lz + 100) % 34) - 17) < 9 && lz > -66 && lz < 70) t = G.Runway;
        if (Math.abs(lx) < 6 && lz >= 58) t = G.Road;
      }
      this.t[k] = t;
    }
    // крутые склоны — скала
    for (let j = 1; j < N - 1; j++) for (let i = 1; i < N - 1; i++) {
      const k = j * N + i, m = Math.max(Math.abs(this.h[k] - this.h[k + 1]), Math.abs(this.h[k] - this.h[k - 1]), Math.abs(this.h[k] - this.h[k + N]), Math.abs(this.h[k] - this.h[k - N]));
      if (m >= 4 && this.t[k] !== G.Bed && this.t[k] !== G.Pad) this.t[k] = G.Rock;
    }
    this.h0 = this.h.slice();
    this.t0 = this.t.slice();
    this.scatter(road);
  }

  private blur(src: Float32Array, r: number) {
    const a = new Float32Array(N * N), b = new Float32Array(N * N);
    for (let j = 0; j < N; j++) for (let i = 0; i < N; i++) { let s = 0; for (let q = -r; q <= r; q++) s += src[j * N + clamp(i + q, 0, N - 1)]; a[j * N + i] = s / (2 * r + 1); }
    for (let j = 0; j < N; j++) for (let i = 0; i < N; i++) { let s = 0; for (let q = -r; q <= r; q++) s += a[clamp(j + q, 0, N - 1) * N + i]; b[j * N + i] = s / (2 * r + 1); }
    return b;
  }

  private scatter(road: Float32Array) {
    const put = (id: string, x: number, z: number, yaw: number, s: number) => { const p = { id, x, y: this.cellH(x, z), z, yaw, s }; this.props.push(p); return p; };
    const house = (id: string, x: number, z: number, yaw: number) => {
      const turned = Math.abs(Math.sin(yaw)) > 0.5, p = put(id, x, z, yaw, 1);
      if (id === 'ruin') this.addSolid({ x, z, hx: 4.5, hz: 4, y: p.y, h: 1.2, kind: 'house', hp: 1e9, dead: false, prop: p });
      else this.addSolid({ x, z, hx: turned ? 4.2 : 5, hz: turned ? 5 : 4.2, y: p.y, h: id === 'house1' || id === 'house3' ? 7 : 5, kind: 'house', hp: 1400, dead: false, prop: p });
    };
    for (const side of [-1, 1]) for (const row of [44, 70, 98]) for (const cx of [-98, -74, -50, -28, 28, 50, 74, 98]) {
      const q = hash(cx, row * side, 91);
      if (q < 0.16) continue;
      const x = cx + (hash(cx, row, 92) - 0.5) * 6, z = riverZ(cx) + side * row + (hash(row, cx, 93) - 0.5) * 6;
      house(q > 0.86 ? 'ruin' : side < 0 ? (q > 0.55 ? 'house1' : 'house0') : q > 0.55 ? 'house3' : 'house2', x, z, (Math.floor(q * 40) % 4) * (Math.PI / 2));
    }
    for (const [fx, fz] of [[-170, -150], [178, -140], [-176, 152], [170, 148], [-440, -90], [450, -110], [-450, 120], [436, 96]] as P2[]) for (let i = 0; i < 4; i++) {
      const a = i * 1.57 + hash(fx, fz, i) * 0.5;
      house(fz < 0 ? 'house' + (i % 3 ? 0 : 1) : 'house' + (i % 3 ? 2 : 3), fx + Math.cos(a) * 17, fz + Math.sin(a) * 17, (i % 4) * (Math.PI / 2));
    }
    // передовые траншеи у каждой дороги
    for (const side of [-1, 1]) for (let l = 0; l < 3; l++) for (const [ox, oz] of [[-26, 0], [-20, 2], [-14, 0], [14, 0], [20, 2], [26, 0]] as P2[]) {
      const x = LANE_X[l] + ox + (l === 1 ? side * -14 : 0), z = side * (132 + oz), p = put('bag', x, z, 0, 1);
      this.addSolid({ x, z, hx: 2, hz: 0.6, y: p.y, h: 1.3, kind: 'bag', hp: 700, dead: false, prop: p, team: side < 0 ? 0 : 1 });
      if (ox === -14 || ox === 14) { const q = put('hog', x, z - side * 9, 0.4, 1); this.addSolid({ x, z: z - side * 9, hx: 1, hz: 1, y: q.y, h: 1.6, kind: 'hog', hp: 1500, dead: false, prop: q }); }
    }
    // стены баз: ворота спереди и проезды к аэродрому
    for (const team of [0, 1] as Team[]) {
      const wall = (lx: number, lz: number, alongX: boolean) => {
        const [x, z] = toWorld(team, lx, lz), p = put('wall', x, z, alongX ? 0 : Math.PI / 2, 1);
        this.addSolid({ x, z, hx: alongX ? 3 : 0.6, hz: alongX ? 0.6 : 3, y: p.y, h: 3, kind: 'wall', hp: 2600, dead: false, prop: p, team });
      };
      for (let x = -87; x <= 87; x += 6) { if (Math.abs(x) > 14) wall(x, 72, true); wall(x, -100, true); }
      for (let z = -97; z <= 69; z += 6) if (z < -16 || z > 18) { wall(-90, z, false); wall(90, z, false); }
    }
    for (let j = 0; j < SIZE / 9; j++) for (let i = 0; i < SIZE / 9; i++) {
      const x = (i + 0.2 + hash(i, j, 61) * 0.6) * 9 - HALF, z = (j + 0.2 + hash(i, j, 62) * 0.6) * 9 - HALF;
      const ci = clamp(Math.floor((x + HALF) / CELL), 0, N - 1), cj = clamp(Math.floor((z + HALF) / CELL), 0, N - 1), k = cj * N + ci, t = this.t[k];
      const e = Math.max(Math.abs(x), Math.abs(z)) / HALF, lz = Math.abs(z) - BASE_Z;
      if (road[k] < 13 || t === G.Bed || t === G.Road || e > 0.97 || (Math.abs(x) < 152 && lz > -122) || Math.abs(z - riverZ(x)) < 21) continue;
      const vill = Math.abs(x) < 112 && Math.abs(z - riverZ(x)) < 116, q = hash(i, j, 63), wood = noise(x * 0.0125, z * 0.0125, 71);
      if (this.solids.some((s) => s.kind === 'house' && Math.abs(s.x - x) < 9 && Math.abs(s.z - z) < 9)) continue;
      const dens = vill ? 0.05 : wood > 0.56 ? 0.62 : wood > 0.45 ? 0.14 : 0.04;
      if (q > dens) { if (q > 0.988) put('rock', x, z, hash(i, j, 64) * 6, 0.7 + hash(i, j, 65)); continue; }
      const r = hash(i, j, 66), id = t === G.Snow ? 'fir' : t === G.Tundra ? (r < 0.72 ? 'spruce' : 'birch') : t === G.Grass ? (r < 0.4 ? 'birch' : r < 0.8 ? 'oak' : 'bush') : t === G.Dirt || t === G.Rock ? (z < 0 ? 'spruce' : 'bush') : r < 0.55 ? 'dry' : 'bush';
      put(id, x, z, Math.floor(r * 40) * 0.4, 0.8 + hash(i, j, 67) * 0.7);
    }
    for (const [x, d] of [[-60, 13], [120, -14], [330, 15], [-210, -13]] as P2[]) this.props.push({ id: 'boat', x, y: WATER - 0.1, z: riverZ(x) + d, yaw: 0.5 + x, s: 1.2 });
  }

  addSolid(s: Solid) {
    this.solids.push(s);
    for (let i = Math.floor((s.x - s.hx - 3) / 16); i <= Math.floor((s.x + s.hx + 3) / 16); i++) for (let j = Math.floor((s.z - s.hz - 3) / 16); j <= Math.floor((s.z + s.hz + 3) / 16); j++) {
      const k = i * 4096 + j, a = this.grid.get(k);
      if (a) a.push(s); else this.grid.set(k, [s]);
    }
    return s;
  }
  near(x: number, z: number): Solid[] | undefined { return this.grid.get(Math.floor(x / 16) * 4096 + Math.floor(z / 16)); }

  cellH(x: number, z: number) {
    const i = clamp(Math.floor((x + HALF) / CELL), 0, N - 1), j = clamp(Math.floor((z + HALF) / CELL), 0, N - 1);
    return this.h[j * N + i];
  }
  typeAt(x: number, z: number): G {
    return this.t[clamp(Math.floor((z + HALF) / CELL), 0, N - 1) * N + clamp(Math.floor((x + HALF) / CELL), 0, N - 1)];
  }
  onBridge(x: number, z: number) {
    for (const bx of LANE_X) if (Math.abs(x - bx) < BRIDGE_W && Math.abs(z - riverZ(bx)) < BRIDGE_L) return true;
    return false;
  }
  /** сглаженная высота земли; мосты учитываются */
  ground(x: number, z: number) {
    if (Math.abs(z) < 90 && this.onBridge(x, z)) return DECK;
    const fx = clamp((x + HALF) / CELL - 0.5, 0, N - 1.001), fz = clamp((z + HALF) / CELL - 0.5, 0, N - 1.001), i = Math.floor(fx), j = Math.floor(fz), u = fx - i, v = fz - j, k = j * N + i, h = this.h;
    return (h[k] * (1 - u) + h[k + 1] * u) * (1 - v) + (h[k + N] * (1 - u) + h[k + N + 1] * u) * v;
  }
  wet(x: number, z: number) { return this.cellH(x, z) < WATER - 0.5 && !this.onBridge(x, z); }

  /** прямая видимость над рельефом */
  los(ax: number, ay: number, az: number, bx: number, by: number, bz: number) {
    const d = Math.hypot(bx - ax, bz - az), n = Math.min(22, Math.floor(d / 9));
    for (let i = 1; i < n; i++) { const t = i / n; if (this.ground(ax + (bx - ax) * t, az + (bz - az) * t) > ay + (by - ay) * t + 0.2) return false; }
    return true;
  }

  /** воронка: опускает клетки, возвращает изменённую область */
  crater(x: number, z: number, r: number, depth: number): [number, number, number, number] | null {
    const i0 = clamp(Math.floor((x - r + HALF) / CELL), 1, N - 2), i1 = clamp(Math.floor((x + r + HALF) / CELL), 1, N - 2), j0 = clamp(Math.floor((z - r + HALF) / CELL), 1, N - 2), j1 = clamp(Math.floor((z + r + HALF) / CELL), 1, N - 2);
    let hit = false;
    for (let j = j0; j <= j1; j++) for (let i = i0; i <= i1; i++) {
      const k = j * N + i, d = Math.hypot((i + 0.5) * CELL - HALF - x, (j + 0.5) * CELL - HALF - z);
      if (d > r || this.t[k] === G.Bed) continue;
      this.t[k] = G.Burnt;
      hit = true;
      if (this.t0[k] === G.Road || this.t0[k] === G.Pad || this.t0[k] === G.Runway) continue;
      const low = Math.round(this.h0[k] - depth * (1 - d / (r + 0.1)));
      if (this.h[k] > low) this.h[k] = Math.max(low, this.h[k] - Math.ceil(depth / 2));
    }
    return hit ? [i0, i1, j0, j1] : null;
  }

  /** лечит воронку: поднимает клетки к исходному рельефу, возвращает изменённую область */
  repair(x: number, z: number, r: number): [number, number, number, number] | null {
    const i0 = clamp(Math.floor((x - r + HALF) / CELL), 1, N - 2), i1 = clamp(Math.floor((x + r + HALF) / CELL), 1, N - 2);
    const j0 = clamp(Math.floor((z - r + HALF) / CELL), 1, N - 2), j1 = clamp(Math.floor((z + r + HALF) / CELL), 1, N - 2);
    let hit = false;
    for (let j = j0; j <= j1; j++) for (let i = i0; i <= i1; i++) {
      const k = j * N + i, d = Math.hypot((i + 0.5) * CELL - HALF - x, (j + 0.5) * CELL - HALF - z);
      if (d > r) continue;
      if (this.h[k] < this.h0[k]) { this.h[k] = Math.min(this.h0[k], this.h[k] + 1); hit = true; }
      if (this.h[k] >= this.h0[k] && this.t[k] === G.Burnt) { this.t[k] = this.t0[k]; hit = true; }
    }
    return hit ? [i0, i1, j0, j1] : null;
  }
}
