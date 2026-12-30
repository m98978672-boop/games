/**
 * Procedural realm survey.
 *
 * The map is rebuilt from data every time the view opens: a seeded terrain is
 * sampled every 4 blocks (biome, top block, height, owning clan). Rendering then
 * derives pixels (biome colours from BiomeColors-style tints + top block, height
 * shading and contour lines every 16 Y blocks), Voronoi clan borders, markers,
 * grid, compass and a legend sorted by real coverage.
 */

export interface RealmPoi {
  cx: number;
  cy: number;
  x: number;
  z: number;
}

export interface ClanSpec {
  id: string;
  name: string;
  species: string;
  color: string;
  capitalName: string;
}

export const REALM_CLANS: ClanSpec[] = [
  { id: "grey", name: "Серое Королевство", species: "Крысы · серый окрас", color: "#3f6fb5", capitalName: "Серый Престол" },
  { id: "black", name: "Выводок Угля", species: "Крысы · чёрный окрас", color: "#6a4b8f", capitalName: "Угольный Холм" },
  { id: "mice", name: "Мышиный Сход", species: "Мыши · бежевый окрас", color: "#d98a2b", capitalName: "Тёплая Нора" },
  { id: "cats", name: "Кошачий Дозор", species: "Кошки · рыжий и лиловый", color: "#c4483f", capitalName: "Сторожевая Гряда" },
];

interface BiomeSpec {
  name: string;
  grass: string;
  foliage: string;
  water: string;
  sand: string;
  stone: string;
  dirt: string;
  snow: string;
  legend: string;
}

const B = {
  ocean: 0,
  frozen_ocean: 1,
  beach: 2,
  plains: 3,
  forest: 4,
  dark_forest: 5,
  taiga: 6,
  snowy_taiga: 7,
  jungle: 8,
  savanna: 9,
  desert: 10,
  badlands: 11,
  swamp: 12,
  hills: 13,
  snowy_peaks: 14,
} as const;

const BIOMES: BiomeSpec[] = [
  { name: "Океан", grass: "#6f9a7a", foliage: "#5f8a6a", water: "#3f6f96", sand: "#d9cfae", stone: "#7d8792", dirt: "#6b5a4a", snow: "#eef3f7", legend: "#3f6f96" },
  { name: "Мёрзлый океан", grass: "#8fa6a3", foliage: "#7d9693", water: "#7fb0c8", sand: "#d9cfae", stone: "#8a949c", dirt: "#6b5a4a", snow: "#eef3f7", legend: "#8fb9cd" },
  { name: "Песчаный берег", grass: "#a3b47a", foliage: "#8aa56a", water: "#4f86ab", sand: "#e3d3a4", stone: "#a09a8c", dirt: "#b49a78", snow: "#f1f5f8", legend: "#e3d3a4" },
  { name: "Луга", grass: "#93bd63", foliage: "#6f9f4c", water: "#4a80a6", sand: "#dfd3ad", stone: "#94958e", dirt: "#8a6c4e", snow: "#f0f4f7", legend: "#93bd63" },
  { name: "Лес", grass: "#6a9c50", foliage: "#3f7a3d", water: "#3f7590", sand: "#dfd3ad", stone: "#8b8d86", dirt: "#7d6245", snow: "#f0f4f7", legend: "#548f46" },
  { name: "Тёмный лес", grass: "#4c7444", foliage: "#2f5632", water: "#3a6a7c", sand: "#d6cba6", stone: "#7c8079", dirt: "#5f4c35", snow: "#eef2f4", legend: "#3c6238" },
  { name: "Тайга", grass: "#719a7c", foliage: "#3f6650", water: "#447489", sand: "#d8cda8", stone: "#868b86", dirt: "#6d5a42", snow: "#edf2f4", legend: "#6d9480" },
  { name: "Снежная тайга", grass: "#93b3a7", foliage: "#4f7566", water: "#5d8598", sand: "#e2dcc8", stone: "#9aa3a5", dirt: "#7a6a55", snow: "#eef2f4", legend: "#c7d6d8" },
  { name: "Джунгли", grass: "#4f9a3f", foliage: "#2f7a2f", water: "#3c7c86", sand: "#d8c99b", stone: "#7f8674", dirt: "#6b5638", snow: "#eef4f2", legend: "#3d8d36" },
  { name: "Саванна", grass: "#c2a05b", foliage: "#93933f", water: "#55809a", sand: "#e0cb95", stone: "#9c917c", dirt: "#a07e51", snow: "#f2f3ef", legend: "#c2a05b" },
  { name: "Пустыня", grass: "#c9b878", foliage: "#a8a05f", water: "#4f85a8", sand: "#e6d5a6", stone: "#b7a17c", dirt: "#c2a273", snow: "#f5f5f0", legend: "#e6d5a6" },
  { name: "Пустошь", grass: "#b3885a", foliage: "#9c7a48", water: "#5a7f8f", sand: "#cf8f5f", stone: "#b4674a", dirt: "#9a573e", snow: "#f3ede6", legend: "#b4674a" },
  { name: "Болото", grass: "#62733f", foliage: "#4d6234", water: "#445f52", sand: "#b7ab7c", stone: "#7b7c6c", dirt: "#5f4d37", snow: "#edf0e8", legend: "#5d6d42" },
  { name: "Холмы", grass: "#869f76", foliage: "#5f8358", water: "#4a7d9a", sand: "#d9cda9", stone: "#8f908b", dirt: "#806a50", snow: "#eef2f5", legend: "#8f908b" },
  { name: "Снежные пики", grass: "#a6b3a3", foliage: "#7f9488", water: "#6f95a8", sand: "#e4e0d2", stone: "#9aa1a8", dirt: "#8a7d6c", snow: "#f3f6fa", legend: "#e8eef4" },
];

const TOP = { lava: 0, ice: 1, water: 2, snow: 3, leaves: 4, sand: 5, stone: 6, dirt: 7, grass: 8 } as const;
type Top = number;
const TOP_NAMES = ["Лава", "Лёд", "Вода", "Снег", "Листва", "Песок", "Камень", "Земля", "Трава"];
export const TOP_PRIORITY = ["лава", "вода / лёд", "снег", "листва", "песок", "камень", "земля"];

const SEA = 0.44;
const CLAIM_CELLS = 46;

/* ── Small math helpers ───────────────────────────────────────────────── */

const clamp = (v: number, a = 0, b = 1) => (v < a ? a : v > b ? b : v);

function hash2(x: number, y: number, seed: number): number {
  let h = Math.imul(x | 0, 374761393) + Math.imul(y | 0, 668265263) + Math.imul(seed | 0, 1274126177);
  h = Math.imul(h ^ (h >>> 13), 1274126177);
  h ^= h >>> 16;
  return (h >>> 0) / 4294967295;
}

function vnoise(x: number, y: number, seed: number): number {
  const ix = Math.floor(x);
  const iy = Math.floor(y);
  const fx = x - ix;
  const fy = y - iy;
  const ux = fx * fx * (3 - 2 * fx);
  const uy = fy * fy * (3 - 2 * fy);
  const a = hash2(ix, iy, seed);
  const b = hash2(ix + 1, iy, seed);
  const c = hash2(ix, iy + 1, seed);
  const d = hash2(ix + 1, iy + 1, seed);
  return a + (b - a) * ux + (c - a) * uy + (a - b - c + d) * ux * uy;
}

function fbm(x: number, y: number, seed: number, oct: number): number {
  let amp = 0.5;
  let freq = 1;
  let sum = 0;
  let norm = 0;
  for (let o = 0; o < oct; o++) {
    sum += amp * vnoise(x * freq, y * freq, seed + o * 131);
    norm += amp;
    amp *= 0.5;
    freq *= 2.03;
  }
  return sum / norm;
}

function hex(h: string): [number, number, number] {
  const s = h.replace("#", "");
  return [parseInt(s.slice(0, 2), 16), parseInt(s.slice(2, 4), 16), parseInt(s.slice(4, 6), 16)];
}
function mixc(a: [number, number, number], b: [number, number, number], t: number): [number, number, number] {
  return [a[0] + (b[0] - a[0]) * t, a[1] + (b[1] - a[1]) * t, a[2] + (b[2] - a[2]) * t];
}
function mulc(a: [number, number, number], k: number): [number, number, number] {
  return [clamp(a[0] * k, 0, 255), clamp(a[1] * k, 0, 255), clamp(a[2] * k, 0, 255)];
}

/* ── Terrain rules ────────────────────────────────────────────────────── */

function biomeAt(e: number, temp: number, moist: number): number {
  if (e < SEA) return temp < 0.2 ? B.frozen_ocean : B.ocean;
  if (e < SEA + 0.03) return B.beach;
  if (e > 0.72) return temp < 0.42 ? B.snowy_peaks : B.hills;
  if (temp < 0.2) return B.snowy_taiga;
  if (temp < 0.36) return moist > 0.5 ? B.taiga : B.forest;
  if (temp < 0.58) {
    if (moist > 0.68) return e < SEA + 0.12 ? B.swamp : B.dark_forest;
    if (moist > 0.48) return B.forest;
    return B.plains;
  }
  if (temp < 0.78) {
    if (moist > 0.66) return B.jungle;
    if (moist < 0.3) return B.savanna;
    if (moist < 0.45) return B.plains;
    return B.forest;
  }
  return moist < 0.34 ? B.desert : moist < 0.52 ? B.badlands : B.savanna;
}

/**
 * Candidate top blocks are resolved by the layer priority
 * lava > ice/water > snow > leaves > sand > stone > dirt > grass.
 */
function topAt(b: number, e: number, temp: number, y: number, nA: number, nB: number, slope: number): Top {
  const c: Top[] = [];
  const add = (t: Top) => c.push(t);
  const resolved = (): Top => (c.length ? (Math.min(...c) as Top) : (TOP.grass as Top));

  switch (b) {
    case B.ocean:
      add(temp < 0.2 ? TOP.ice : TOP.water);
      return resolved();
    case B.frozen_ocean:
      return TOP.ice;
    case B.beach:
      if (temp < 0.2) add(TOP.snow);
      add(TOP.sand);
      if (nA < 0.12) add(TOP.dirt);
      return resolved();
    case B.desert:
      if (nB > 0.985 && temp > 0.75) add(TOP.lava);
      add(TOP.sand);
      if (nA > 0.86) add(TOP.dirt);
      return resolved();
    case B.badlands:
      if (nB > 0.94 && temp > 0.7) add(TOP.lava);
      if (nA < 0.2) add(TOP.sand);
      add(TOP.stone);
      if (nA > 0.72) add(TOP.dirt);
      return resolved();
    case B.plains:
      if (nA > 0.84) add(TOP.leaves);
      add(TOP.grass);
      if (nA < 0.2) add(TOP.dirt);
      return resolved();
    case B.forest:
      if (nA > 0.58) add(TOP.leaves);
      add(TOP.grass);
      if (nA < 0.2) add(TOP.dirt);
      return resolved();
    case B.dark_forest:
      if (nA > 0.46) add(TOP.leaves);
      add(TOP.grass);
      if (nA < 0.3) add(TOP.dirt);
      return resolved();
    case B.taiga:
      if (nA > 0.64) add(TOP.leaves);
      add(TOP.grass);
      if (nA < 0.22) add(TOP.dirt);
      if (slope > 0.42) add(TOP.stone);
      if (y > 108 && temp < 0.3) add(TOP.snow);
      return resolved();
    case B.snowy_taiga:
      if (nA > 0.66) return TOP.leaves;
      if (nA < 0.14) return TOP.stone;
      return TOP.snow;
    case B.jungle:
      if (nA > 0.44) add(TOP.leaves);
      add(TOP.grass);
      if (slope > 0.55) add(TOP.stone);
      return resolved();
    case B.savanna:
      if (nA > 0.84) add(TOP.leaves);
      add(TOP.grass);
      if (nA < 0.24) add(TOP.dirt);
      return resolved();
    case B.swamp:
      if (e < SEA + 0.055 && nA < 0.44) add(TOP.water);
      if (nA > 0.74) add(TOP.leaves);
      add(TOP.grass);
      if (nA > 0.88) add(TOP.dirt);
      return resolved();
    case B.hills:
      if (y > 118 && temp < 0.45) add(TOP.snow);
      if (slope > 0.36) add(TOP.stone);
      if (nA > 0.7) add(TOP.leaves);
      add(TOP.grass);
      if (nB > 0.992 && y > 108) add(TOP.lava);
      return resolved();
    case B.snowy_peaks:
      if (slope > 0.42 && nA < 0.55) return TOP.stone;
      return y > 118 ? TOP.snow : nA > 0.4 ? TOP.snow : TOP.stone;
    default:
      return TOP.grass;
  }
}

function topBaseColor(b: BiomeSpec, t: Top): [number, number, number] {
  switch (t) {
    case TOP.lava:
      return hex("#e2662a");
    case TOP.ice:
      return mixc(hex(b.water), hex("#dbeaf3"), 0.74);
    case TOP.water:
      return hex(b.water);
    case TOP.snow:
      return hex(b.snow);
    case TOP.leaves:
      return hex(b.foliage);
    case TOP.sand:
      return hex(b.sand);
    case TOP.stone:
      return hex(b.stone);
    case TOP.dirt:
      return hex(b.dirt);
    default:
      return hex(b.grass);
  }
}

/* ── Result types ─────────────────────────────────────────────────────── */

export interface RealmBiomeStat {
  id: number;
  name: string;
  color: string;
  count: number;
  share: number;
}
export interface RealmClanStat extends ClanSpec {
  capital: RealmPoi;
  count: number;
  share: number;
}
export interface RealmMap {
  seed: number;
  cols: number;
  rows: number;
  step: number;
  half: number;
  base: Uint8ClampedArray;
  biome: Uint8Array;
  top: Uint8Array;
  height: Float32Array;
  clan: Int8Array;
  loaded: Uint8Array;
  biomes: RealmBiomeStat[];
  clans: RealmClanStat[];
  spawn: RealmPoi;
  player: RealmPoi & { angle: number };
  capitals: RealmPoi[];
  loadedCount: number;
  landCount: number;
  total: number;
  sampleCount: number;
  generatedAt: number;
  bounds: { minX: number; maxX: number; minZ: number; maxZ: number };
  minY: number;
  maxY: number;
}

export interface RealmCellInfo {
  cx: number;
  cy: number;
  x: number;
  z: number;
  loaded: boolean;
  biome: string;
  top: string;
  height: number;
  clan: string | null;
  clanColor: string | null;
}

/* ── Generator ────────────────────────────────────────────────────────── */

export function generateRealm(seed = Math.floor(Math.random() * 9000) + 1000, size = 141, step = 4): RealmMap {
  const cols = size;
  const rows = size;
  const half = (size - 1) / 2;
  const n = cols * rows;
  const total = n;

  const hgt = new Float32Array(n);
  const eArr = new Float32Array(n);
  const temA = new Float32Array(n);
  const moiA = new Float32Array(n);
  const bi = new Uint8Array(n);
  const top = new Uint8Array(n);
  const lod = new Uint8Array(n);
  const cln = new Int8Array(n).fill(-1);

  let minY = Infinity;
  let maxY = -Infinity;

  for (let cy = 0; cy < rows; cy++) {
    for (let cx = 0; cx < cols; cx++) {
      const i = cy * cols + cx;
      const ndx = (cx - half) / half;
      const ndz = (cy - half) / half;
      const r = Math.hypot(ndx, ndz);
      const cont = fbm(cx * 0.032, cy * 0.032, seed + 11, 4);
      const edge = Math.max(0, r - 0.55) / 0.55;
      let e = cont - 0.16 * edge * edge;
      e = clamp(e + 0.04 * (fbm(cx * 0.12, cy * 0.12, seed + 5, 2) - 0.5));
      const temp = clamp((fbm(cx * 0.026 + 7.3, cy * 0.026 + 1.7, seed + 23, 3) - 0.5) * 1.9 + 0.5 + ndz * 0.14);
      const moist = clamp((fbm(cx * 0.03 - 3.1, cy * 0.03 + 5.4, seed + 37, 3) - 0.5) * 1.9 + 0.5);
      const y =
        e < SEA
          ? Math.max(18, 64 - (SEA - e) * 190)
          : 64 + (e - SEA) * 175 + (fbm(cx * 0.22, cy * 0.22, seed + 9, 2) - 0.5) * 8;
      const b = biomeAt(e, temp, moist);
      const nA = clamp((fbm(cx * 0.19, cy * 0.19, seed + 77, 2) - 0.5) * 2.1 + 0.5);
      const nB = hash2(cx, cy, seed + 301);
      const slope = Math.abs(fbm(cx * 0.11, cy * 0.11, seed + 61, 2) - 0.5) * 2;
      const t = topAt(b, e, temp, y, nA, nB, slope);

      hgt[i] = y;
      eArr[i] = e;
      temA[i] = temp;
      moiA[i] = moist;
      bi[i] = b;
      top[i] = t;
      if (y < minY) minY = y;
      if (y > maxY) maxY = y;
    }
  }

  // ── points of interest: spawn, capitals, player ──
  const at = (cx: number, cy: number): number => {
    if (cx < 0 || cy < 0 || cx >= cols || cy >= rows) return -1;
    return cy * cols + cx;
  };
  const isDryLand = (cx: number, cy: number): boolean => {
    const i = at(cx, cy);
    if (i < 0) return false;
    if (bi[i] === B.ocean || bi[i] === B.frozen_ocean) return false;
    if (top[i] === TOP.water || top[i] === TOP.ice || top[i] === TOP.lava) return false;
    return true;
  };
  const findLand = (cx0: number, cy0: number, radius = 14): [number, number] => {
    const sx = Math.round(clamp(cx0, 0, cols - 1));
    const sy = Math.round(clamp(cy0, 0, rows - 1));
    for (let rad = 0; rad <= radius; rad++) {
      for (let dy = -rad; dy <= rad; dy++) {
        for (let dx = -rad; dx <= rad; dx++) {
          if (Math.max(Math.abs(dx), Math.abs(dy)) !== rad) continue;
          const cx = sx + dx;
          const cy = sy + dy;
          if (isDryLand(cx, cy)) return [cx, cy];
        }
      }
    }
    return [sx, sy];
  };
  const toBlocks = (v: number) => Math.round((v - half) * step);
  const makePoi = (cx: number, cy: number): RealmPoi => ({
    cx,
    cy,
    x: toBlocks(cx),
    z: toBlocks(cy),
  });

  const [scx, scy] = findLand(Math.round(half + half * 0.02), Math.round(half + half * 0.04));
  const spawn = makePoi(scx, scy);

  const capitalOffsets: [number, number][] = [
    [-0.34, -0.26],
    [0.3, -0.22],
    [-0.2, 0.32],
    [0.34, 0.24],
  ];
  const capitals: RealmPoi[] = capitalOffsets.map(([ox, oy]) => {
    const [cx, cy] = findLand(Math.round(half + half * ox), Math.round(half + half * oy));
    return makePoi(cx, cy);
  });

  const [pcx, pcy] = findLand(Math.round(half + half * 0.15), Math.round(half + half * 0.34));
  const playerBase = makePoi(pcx, pcy);
  const player = { ...playerBase, angle: hash2(pcx, pcy, seed + 999) * Math.PI * 2 };

  const pois = [spawn, ...capitals, playerBase];

  // ── loaded chunks (server-side "loaded only") ──
  let loadedCount = 0;
  for (let cy = 0; cy < rows; cy++) {
    for (let cx = 0; cx < cols; cx++) {
      const i = cy * cols + cx;
      const ndx = (cx - half) / half;
      const ndz = (cy - half) / half;
      const dn = Math.min(1, Math.hypot(ndx, ndz) / 1.4);
      const th = 0.15 + 0.64 * Math.pow(dn, 2.6);
      let l = fbm(cx * 0.075, cy * 0.075, seed + 101, 3) > th;
      if (!l) {
        for (const p of pois) {
          if (Math.max(Math.abs(cx - p.cx), Math.abs(cy - p.cy)) <= 9) {
            l = true;
            break;
          }
        }
      }
      lod[i] = l ? 1 : 0;
      if (l) loadedCount++;
    }
  }

  // ── Voronoi-like claim by nearest capital ──
  let landCount = 0;
  for (let cy = 0; cy < rows; cy++) {
    for (let cx = 0; cx < cols; cx++) {
      const i = cy * cols + cx;
      if (!lod[i] || !isDryLand(cx, cy)) continue;
      landCount++;
      let best = -1;
      let bd = Infinity;
      for (let k = 0; k < capitals.length; k++) {
        const d = Math.hypot(cx - capitals[k].cx, cy - capitals[k].cy);
        if (d < bd) {
          bd = d;
          best = k;
        }
      }
      if (bd <= CLAIM_CELLS) cln[i] = best;
    }
  }

  // ── rasterise the base map (RGBA) ──
  const base = new Uint8ClampedArray(n * 4);
  const deep = hex("#1e3350");
  const parchmentA = hex("#3a3328");
  const parchmentB = hex("#4b4032");
  const ink = hex("#2a2119");

  for (let cy = 0; cy < rows; cy++) {
    for (let cx = 0; cx < cols; cx++) {
      const i = cy * cols + cx;
      const o = i * 4;
      const nB = hash2(cx, cy, seed + 301);
      const mott = hash2(cx, cy, seed + 55);

      if (!lod[i]) {
        // unexplored chunk: dark parchment with a woven pixel texture
        const weave = (((cx * 7 + cy * 13) % 5) - 2) * 1.3;
        const c = mulc(mixc(parchmentA, parchmentB, nB), 1 + weave / 160);
        base[o] = c[0];
        base[o + 1] = c[1];
        base[o + 2] = c[2];
        base[o + 3] = 255;
        continue;
      }

      const b = BIOMES[bi[i]];
      const t = top[i] as Top;
      const y = hgt[i];
      const e = eArr[i];
      let c = topBaseColor(b, t);

      if (t === TOP.water) {
        const depth = clamp((SEA - e) / 0.22);
        c = mixc(c, deep, depth * 0.55);
        c = mulc(c, 0.96 + 0.08 * nB);
      } else if (t === TOP.ice) {
        c = mulc(c, 0.95 + 0.08 * nB);
      } else if (t === TOP.lava) {
        c = mulc(c, 0.94 + 0.12 * nB);
      } else {
        const iNW = at(cx - 1, cy - 1);
        const iSE = at(cx + 1, cy + 1);
        const iR = at(cx + 1, cy);
        const iD = at(cx, cy + 1);
        const hNW = hgt[iNW >= 0 ? iNW : i];
        const hSE = hgt[iSE >= 0 ? iSE : i];
        const hR = hgt[iR >= 0 ? iR : i];
        const hD = hgt[iD >= 0 ? iD : i];
        const hill = clamp(1 + (hNW - hSE) * 0.011, 0.84, 1.14);
        const alt = clamp(1 + (y - 64) * 0.0009, 0.94, 1.1);
        c = mulc(c, hill * alt * (0.955 + 0.09 * nB));
        // contour lines every 16 blocks of Y
        if (Math.floor(y / 16) !== Math.floor(hR / 16) || Math.floor(y / 16) !== Math.floor(hD / 16)) {
          c = mulc(mixc(c, ink, 0.26), 0.84);
        }
      }

      // mottled large-scale variation
      c = mulc(c, 0.97 + 0.06 * mott);

      // clan tint
      const clan = cln[i];
      if (clan >= 0) {
        c = mixc(c, hex(REALM_CLANS[clan].color), 0.24);
      }

      base[o] = c[0];
      base[o + 1] = c[1];
      base[o + 2] = c[2];
      base[o + 3] = 255;
    }
  }

  // ── statistics for the auto-built legend ──
  const biomeCounts = new Array<number>(BIOMES.length).fill(0);
  const clanCounts = new Array<number>(REALM_CLANS.length).fill(0);
  for (let i = 0; i < n; i++) {
    if (!lod[i]) continue;
    biomeCounts[bi[i]]++;
    if (cln[i] >= 0) clanCounts[cln[i]]++;
  }
  const biomes: RealmBiomeStat[] = biomeCounts
    .map((count, id) => ({
      id,
      name: BIOMES[id].name,
      color: BIOMES[id].legend,
      count,
      share: loadedCount ? count / loadedCount : 0,
    }))
    .filter((s) => s.count > 0 && s.count / Math.max(1, loadedCount) >= 0.001)
    .sort((a, b) => b.count - a.count);

  const clans: RealmClanStat[] = REALM_CLANS.map((spec, i) => ({
    ...spec,
    capital: capitals[i],
    count: clanCounts[i],
    share: loadedCount ? clanCounts[i] / loadedCount : 0,
  })).sort((a, b) => b.count - a.count);

  return {
    seed,
    cols,
    rows,
    step,
    half,
    base,
    biome: bi,
    top,
    height: hgt,
    clan: cln,
    loaded: lod,
    biomes,
    clans,
    spawn,
    player,
    capitals,
    loadedCount,
    landCount,
    total,
    sampleCount: loadedCount,
    generatedAt: Date.now(),
    bounds: { minX: -half * step, maxX: half * step, minZ: -half * step, maxZ: half * step },
    minY,
    maxY,
  };
}

/** Describe a sampled cell for the hover readout. */
export function realmCellInfo(map: RealmMap, cx: number, cy: number): RealmCellInfo | null {
  if (cx < 0 || cy < 0 || cx >= map.cols || cy >= map.rows) return null;
  const i = cy * map.cols + cx;
  const loaded = map.loaded[i] === 1;
  const clan = loaded ? map.clan[i] : -1;
  return {
    cx,
    cy,
    x: (cx - map.half) * map.step,
    z: (cy - map.half) * map.step,
    loaded,
    biome: loaded ? BIOMES[map.biome[i]].name : "Неразведанные чанки",
    top: loaded ? (TOP_NAMES[map.top[i]] ?? "—") : "—",
    height: Math.round(map.height[i]),
    clan: clan >= 0 ? REALM_CLANS[clan].name : null,
    clanColor: clan >= 0 ? REALM_CLANS[clan].color : null,
  };
}

/* ── Canvas rendering ─────────────────────────────────────────────────── */

export interface RealmRect {
  x: number;
  y: number;
  size: number;
  cellW: number;
  cellH: number;
}

function roundRect(ctx: CanvasRenderingContext2D, x: number, y: number, w: number, h: number, r: number): void {
  const rr = Math.min(r, w / 2, h / 2);
  ctx.beginPath();
  ctx.moveTo(x + rr, y);
  ctx.arcTo(x + w, y, x + w, y + h, rr);
  ctx.arcTo(x + w, y + h, x, y + h, rr);
  ctx.arcTo(x, y + h, x, y, rr);
  ctx.arcTo(x, y, x + w, y, rr);
  ctx.closePath();
}

const fmtCoord = (v: number) => (v > 0 ? `+${v}` : v < 0 ? `−${Math.abs(v)}` : "0");

export function drawRealm(canvas: HTMLCanvasElement, map: RealmMap): RealmRect | null {
  const parent = canvas.parentElement;
  const cssW = Math.max(1, Math.floor(canvas.clientWidth || parent?.clientWidth || 600));
  const cssH = Math.max(1, Math.floor(canvas.clientHeight || parent?.clientHeight || 480));
  const dpr = Math.min(window.devicePixelRatio || 1, 2);
  const bw = Math.round(cssW * dpr);
  const bh = Math.round(cssH * dpr);
  if (canvas.width !== bw || canvas.height !== bh) {
    canvas.width = bw;
    canvas.height = bh;
  }
  const ctx = canvas.getContext("2d");
  if (!ctx) return null;
  ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
  ctx.clearRect(0, 0, cssW, cssH);

  const padL = 26;
  const padR = Math.max(10, Math.min(26, cssW * 0.035));
  const padT = Math.max(10, Math.min(22, cssH * 0.04));
  const padB = 24;
  const availW = cssW - padL - padR;
  const availH = cssH - padT - padB;
  const size = Math.max(80, Math.floor(Math.min(availW, availH)));
  const x0 = padL + Math.max(0, Math.floor((availW - size) / 2));
  const y0 = padT + Math.max(0, Math.floor((availH - size) / 2));
  const cellW = size / map.cols;
  const cellH = size / map.rows;
  const rect: RealmRect = { x: x0, y: y0, size, cellW, cellH };
  const small = size < 360;

  // frame + soft drop shadow
  ctx.save();
  ctx.shadowColor = "rgba(48,34,18,0.28)";
  ctx.shadowBlur = 22;
  ctx.shadowOffsetY = 9;
  ctx.fillStyle = "#efe3cc";
  ctx.fillRect(x0 - 5, y0 - 5, size + 10, size + 10);
  ctx.restore();

  // ── base pixels (nearest neighbour, no smoothing) ──
  const off = document.createElement("canvas");
  off.width = map.cols;
  off.height = map.rows;
  const octx = off.getContext("2d")!;
  octx.putImageData(new ImageData(new Uint8ClampedArray(map.base), map.cols, map.rows), 0, 0);
  ctx.save();
  ctx.beginPath();
  ctx.rect(x0, y0, size, size);
  ctx.clip();
  ctx.imageSmoothingEnabled = false;
  ctx.drawImage(off, 0, 0, map.cols, map.rows, x0, y0, size, size);

  const cellX = (cx: number) => x0 + cx * cellW;
  const cellY = (cy: number) => y0 + cy * cellH;
  const isLandCell = (cx: number, cy: number): boolean => {
    if (cx < 0 || cy < 0 || cx >= map.cols || cy >= map.rows) return false;
    const i = cy * map.cols + cx;
    if (!map.loaded[i]) return false;
    if (map.biome[i] === B.ocean || map.biome[i] === B.frozen_ocean) return false;
    const t = map.top[i];
    return t !== TOP.water && t !== TOP.ice && t !== TOP.lava;
  };

  // ── Voronoi borders as crisp vectors ──
  const outer = new Path2D();
  const inner = new Path2D();
  for (let cy = 0; cy < map.rows; cy++) {
    for (let cx = 0; cx < map.cols; cx++) {
      const i = cy * map.cols + cx;
      const c = map.clan[i];
      if (c < 0 || !isLandCell(cx, cy)) continue;
      // right edge
      if (isLandCell(cx + 1, cy)) {
        const cn = map.clan[i + 1];
        if (cn !== c) {
          const px = cellX(cx + 1);
          const path = cn < 0 ? outer : inner;
          path.moveTo(px, cellY(cy) - 0.4);
          path.lineTo(px, cellY(cy + 1) + 0.4);
        }
      }
      // bottom edge
      if (isLandCell(cx, cy + 1)) {
        const cn = map.clan[i + map.cols];
        if (cn !== c) {
          const py = cellY(cy + 1);
          const path = cn < 0 ? outer : inner;
          path.moveTo(cellX(cx) - 0.4, py);
          path.lineTo(cellX(cx + 1) + 0.4, py);
        }
      }
    }
  }
  ctx.lineCap = "round";
  ctx.lineJoin = "round";
  ctx.strokeStyle = "rgba(255,249,236,0.6)";
  ctx.lineWidth = Math.max(1, cellW * 0.16);
  ctx.stroke(outer);
  ctx.strokeStyle = "rgba(255,249,236,0.9)";
  ctx.lineWidth = Math.max(1.1, cellW * 0.24);
  ctx.stroke(inner);

  // ── coordinate grid, multiples of 64 blocks from the centre ──
  const gridCells = 16; // 16 cells × 4 blocks = 64 blocks
  const gridStart = ((map.half % gridCells) + gridCells) % gridCells;
  ctx.strokeStyle = "rgba(42,33,24,0.17)";
  ctx.lineWidth = 1;
  ctx.beginPath();
  for (let cx = gridStart; cx < map.cols; cx += gridCells) {
    const px = Math.round(cellX(cx)) + 0.5;
    ctx.moveTo(px, y0);
    ctx.lineTo(px, y0 + size);
  }
  for (let cy = gridStart; cy < map.rows; cy += gridCells) {
    const py = Math.round(cellY(cy)) + 0.5;
    ctx.moveTo(x0, py);
    ctx.lineTo(x0 + size, py);
  }
  ctx.stroke();

  // ── compass (north is always up) ──
  const compX = x0 + size - (small ? 19 : 23);
  const compY = y0 + (small ? 19 : 23);
  const compR = small ? 12 : 14;
  ctx.save();
  ctx.shadowColor = "rgba(40,28,16,0.25)";
  ctx.shadowBlur = 8;
  ctx.shadowOffsetY = 2;
  ctx.beginPath();
  ctx.arc(compX, compY, compR, 0, Math.PI * 2);
  ctx.fillStyle = "rgba(251,246,234,0.92)";
  ctx.fill();
  ctx.restore();
  ctx.strokeStyle = "rgba(42,33,24,0.26)";
  ctx.lineWidth = 1;
  ctx.stroke();
  // needle
  ctx.beginPath();
  ctx.moveTo(compX, compY - compR + 3.5);
  ctx.lineTo(compX + 3.6, compY + 2.2);
  ctx.lineTo(compX, compY + 0.2);
  ctx.closePath();
  ctx.fillStyle = "#3a2f25";
  ctx.fill();
  ctx.beginPath();
  ctx.moveTo(compX, compY + compR - 3.5);
  ctx.lineTo(compX - 3.6, compY - 2.2);
  ctx.lineTo(compX, compY - 0.2);
  ctx.closePath();
  ctx.fillStyle = "rgba(58,45,31,0.35)";
  ctx.fill();
  ctx.fillStyle = "#3a2f25";
  ctx.font = `700 ${small ? 7.5 : 8.5}px Manrope, system-ui, sans-serif`;
  ctx.textAlign = "center";
  ctx.textBaseline = "middle";
  ctx.fillText("N", compX, compY - compR - 6.5);

  // ── markers ──
  const markR = Math.max(5.4, Math.min(9, cellW * 1.6));
  const labelFont = `600 ${small ? 9 : 10}px Manrope, system-ui, sans-serif`;
  for (let k = 0; k < map.capitals.length; k++) {
    const cap = map.capitals[k];
    const spec = REALM_CLANS[k];
    const px = cellX(cap.cx) + cellW / 2;
    const py = cellY(cap.cy) + cellH / 2;
    ctx.save();
    ctx.shadowColor = "rgba(30,20,10,0.35)";
    ctx.shadowBlur = 5;
    ctx.shadowOffsetY = 1.5;
    ctx.beginPath();
    ctx.arc(px, py, markR, 0, Math.PI * 2);
    ctx.fillStyle = "rgba(251,246,234,0.97)";
    ctx.fill();
    ctx.restore();
    ctx.lineWidth = 2.2;
    ctx.strokeStyle = spec.color;
    ctx.stroke();
    ctx.beginPath();
    ctx.moveTo(px - markR * 0.52, py);
    ctx.lineTo(px + markR * 0.52, py);
    ctx.moveTo(px, py - markR * 0.52);
    ctx.lineTo(px, py + markR * 0.52);
    ctx.strokeStyle = "#332a22";
    ctx.lineWidth = 1.7;
    ctx.lineCap = "round";
    ctx.stroke();

    if (!small) {
      ctx.font = labelFont;
      const label = spec.capitalName;
      const tw = ctx.measureText(label).width;
      const lh = 15;
      let lx = px - tw / 2 - 4;
      lx = Math.max(x0 + 3, Math.min(x0 + size - tw - 11, lx));
      let ly = py - markR - lh - 3;
      if (ly < y0 + 3) ly = py + markR + 4;
      roundRect(ctx, lx, ly, tw + 8, lh, 5);
      ctx.fillStyle = "rgba(251,246,234,0.93)";
      ctx.fill();
      ctx.strokeStyle = "rgba(42,33,24,0.14)";
      ctx.lineWidth = 1;
      ctx.stroke();
      ctx.fillStyle = "#33291f";
      ctx.textAlign = "left";
      ctx.textBaseline = "middle";
      ctx.fillText(label, lx + 4, ly + lh / 2 + 0.5);
    }
  }

  // spawn marker — square with an S
  {
    const px = cellX(map.spawn.cx) + cellW / 2;
    const py = cellY(map.spawn.cy) + cellH / 2;
    const s = small ? 13 : 15;
    ctx.save();
    ctx.shadowColor = "rgba(30,20,10,0.3)";
    ctx.shadowBlur = 5;
    ctx.shadowOffsetY = 1.5;
    roundRect(ctx, px - s / 2, py - s / 2, s, s, 3.5);
    ctx.fillStyle = "#2f2822";
    ctx.fill();
    ctx.restore();
    ctx.strokeStyle = "rgba(251,246,234,0.9)";
    ctx.lineWidth = 1.4;
    ctx.stroke();
    ctx.fillStyle = "#fbf6ea";
    ctx.font = `800 ${small ? 8.5 : 9.5}px Manrope, system-ui, sans-serif`;
    ctx.textAlign = "center";
    ctx.textBaseline = "middle";
    ctx.fillText("S", px, py + 0.6);
  }

  // player marker with facing wedge
  {
    const px = cellX(map.player.cx) + cellW / 2;
    const py = cellY(map.player.cy) + cellH / 2;
    const pr = small ? 8 : 9.5;
    ctx.save();
    ctx.setLineDash([2.5, 2.5]);
    ctx.beginPath();
    ctx.arc(px, py, pr + 3.5, 0, Math.PI * 2);
    ctx.strokeStyle = "rgba(42,36,30,0.6)";
    ctx.lineWidth = 1.2;
    ctx.stroke();
    ctx.restore();
    ctx.beginPath();
    ctx.arc(px, py, pr * 0.52, 0, Math.PI * 2);
    ctx.fillStyle = "#fbf6ea";
    ctx.fill();
    ctx.strokeStyle = "#2a241e";
    ctx.lineWidth = 1.6;
    ctx.stroke();
    // facing wedge: screen +x is +X, +y is +Z, so use (cos a, sin a)
    const a = map.player.angle;
    ctx.beginPath();
    ctx.moveTo(px + Math.cos(a) * (pr + 1.5), py + Math.sin(a) * (pr + 1.5));
    ctx.lineTo(px + Math.cos(a + 2.45) * (pr * 0.8), py + Math.sin(a + 2.45) * (pr * 0.8));
    ctx.lineTo(px + Math.cos(a - 2.45) * (pr * 0.8), py + Math.sin(a - 2.45) * (pr * 0.8));
    ctx.closePath();
    ctx.fillStyle = "#bf6f4a";
    ctx.fill();
    ctx.strokeStyle = "rgba(42,33,24,0.55)";
    ctx.lineWidth = 1;
    ctx.stroke();
  }

  // scale bar (bottom-left, inside the map)
  {
    const target = (size * 0.2 * map.step) / cellW;
    const nice = [50, 100, 200, 400].reduce((best, v) =>
      Math.abs(Math.log(v / target)) < Math.abs(Math.log(best / target)) ? v : best,
    );
    const barW = (nice / map.step) * cellW;
    const bx0 = x0 + 10;
    const by0 = y0 + size - (small ? 23 : 27);
    const boxW = barW + 30;
    roundRect(ctx, bx0, by0, boxW, small ? 18 : 21, 6);
    ctx.fillStyle = "rgba(251,246,234,0.9)";
    ctx.fill();
    ctx.strokeStyle = "rgba(42,33,24,0.14)";
    ctx.lineWidth = 1;
    ctx.stroke();
    const ly = by0 + (small ? 12.5 : 14.5);
    ctx.strokeStyle = "#332a22";
    ctx.lineWidth = 1.8;
    ctx.lineCap = "butt";
    ctx.beginPath();
    ctx.moveTo(bx0 + 8, ly);
    ctx.lineTo(bx0 + 8 + barW, ly);
    ctx.moveTo(bx0 + 8, ly - 3.5);
    ctx.lineTo(bx0 + 8, ly + 1.5);
    ctx.moveTo(bx0 + 8 + barW, ly - 3.5);
    ctx.lineTo(bx0 + 8 + barW, ly + 1.5);
    ctx.stroke();
    ctx.fillStyle = "#3a2f25";
    ctx.font = `600 ${small ? 8 : 9}px Manrope, system-ui, sans-serif`;
    ctx.textAlign = "left";
    ctx.textBaseline = "alphabetic";
    ctx.fillText(`${nice} блоков`, bx0 + 8, ly - 6);
  }
  ctx.restore(); // end of map clip

  // frame hairline
  ctx.strokeStyle = "rgba(42,33,24,0.42)";
  ctx.lineWidth = 1;
  ctx.strokeRect(x0 - 0.5, y0 - 0.5, size + 1, size + 1);

  // ── coordinate labels ──
  ctx.fillStyle = "rgba(74,60,45,0.8)";
  ctx.font = `600 ${small ? 8 : 9}px Manrope, system-ui, sans-serif`;
  const labelStep = cellW * gridCells < 34 ? gridCells * 2 : gridCells;
  ctx.textAlign = "center";
  ctx.textBaseline = "top";
  for (let cx = gridStart; cx < map.cols; cx += gridCells) {
    const gx = (cx - gridStart) / gridCells;
    const isLabelled = Math.round(gx * gridCells) % labelStep === 0;
    if (!isLabelled) continue;
    const px = cellX(cx);
    const label = fmtCoord((cx - map.half) * map.step);
    const tx = Math.max(x0 + 12, Math.min(x0 + size - 12, px));
    ctx.fillText(label, tx, y0 + size + 7);
  }
  ctx.textAlign = "right";
  ctx.textBaseline = "middle";
  for (let cy = gridStart; cy < map.rows; cy += gridCells) {
    const gy = (cy - gridStart) / gridCells;
    const isLabelled = Math.round(gy * gridCells) % labelStep === 0;
    if (!isLabelled) continue;
    const py = cellY(cy);
    const label = fmtCoord((cy - map.half) * map.step);
    ctx.fillText(label, x0 - 6, Math.max(y0 + 6, Math.min(y0 + size - 6, py)));
  }
  // axis hints, drawn inside the map's bottom-right corner
  {
    const hint = "X → · Z ↓";
    ctx.font = `600 ${small ? 7.5 : 8.5}px Manrope, system-ui, sans-serif`;
    const tw = ctx.measureText(hint).width;
    const hw = tw + 12;
    const hx = x0 + size - hw - 6;
    const hy = y0 + size - (small ? 22 : 25);
    roundRect(ctx, hx, hy, hw, small ? 16 : 18, 5);
    ctx.fillStyle = "rgba(251,246,234,0.82)";
    ctx.fill();
    ctx.fillStyle = "rgba(58,45,31,0.75)";
    ctx.textAlign = "left";
    ctx.textBaseline = "middle";
    ctx.fillText(hint, hx + 6, hy + (small ? 8.3 : 9.3));
  }

  return rect;
}
