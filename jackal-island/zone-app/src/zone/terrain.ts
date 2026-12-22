import { B } from "./blocks";
import { G, WATER, fbm, noise, smooth, type Builder } from "./builder";
import { D, W } from "./voxels";

type Pt = [x: number, z: number];

export interface Road {
  pts: Pt[];
  /** half width in blocks */
  half: number;
  kind: "main" | "city" | "dirt";
}

export const ROADS: Road[] = [
  // checkpoint → junction, then east to the power plant and west to the city
  { kind: "main", half: 3.5, pts: [[196, 383], [196, 332], [189, 302], [176, 270], [172, 240], [172, 178]] },
  { kind: "main", half: 3.5, pts: [[172, 178], [342, 178]] },
  { kind: "main", half: 3.5, pts: [[172, 178], [110, 178]] },
  { kind: "main", half: 3.5, pts: [[180, 281], [150, 291], [40, 291]] },
  { kind: "main", half: 3.5, pts: [[157, 64], [182, 64], [204, 50]] },
  // city grid
  { kind: "city", half: 3.5, pts: [[110, 178], [110, 104]] },
  { kind: "city", half: 3.5, pts: [[28, 108], [173, 108]] },
  { kind: "city", half: 3.5, pts: [[28, 147], [173, 147]] },
  { kind: "city", half: 3.5, pts: [[62, 27], [62, 147]] },
  { kind: "city", half: 3.5, pts: [[157, 62], [157, 147]] },
  // country lanes
  { kind: "dirt", half: 2.2, pts: [[60, 291], [60, 316]] },
  { kind: "dirt", half: 2.2, pts: [[194, 326], [302, 326]] },
  { kind: "dirt", half: 2, pts: [[107, 181], [84, 183], [52, 181]] },
  { kind: "dirt", half: 1.4, pts: [[42, 288], [24, 262], [20, 226], [30, 196], [44, 182]] },
  { kind: "dirt", half: 1.4, pts: [[62, 27], [78, 14], [150, 12], [204, 34]] },
  { kind: "dirt", half: 1.4, pts: [[302, 326], [352, 326], [362, 300], [376, 290]] },
  // Roads into the playable outer ring, beyond the supplied 384×384 map.
  { kind: "main", half: 3.5, pts: [[196, 383], [196, 405], [290, 405], [290, 435]] },
  { kind: "dirt", half: 2.2, pts: [[379, 250], [405, 250], [443, 250]] },
];

/** railway tracks run along x */
export const RAILS = [
  { z: 158, x0: 0, x1: 182 },
  { z: 163, x0: 14, x1: 126 },
];

const RIVER: Pt[] = [[228, -20], [232, 20], [246, 48], [280, 70], [330, 82], [400, 88]];
const RIVER_HALF = 14;

/** building areas levelled to G: x0, z0, x1, z1 */
const FLAT: [number, number, number, number][] = [
  [26, 24, 177, 154],
  [180, 96, 382, 207],
  [18, 154, 112, 186],
  [114, 160, 172, 184],
  [16, 252, 166, 300],
  [20, 306, 110, 356],
  [112, 300, 376, 364],
  [168, 350, 226, 383],
  [196, 32, 232, 66],
  [140, 244, 162, 258],
  // Open farmland beyond the city, kept separate from the built-up blocks.
  [28, 8, 174, 20],
  [8, 38, 22, 146],
  [180, 214, 218, 290],
  // Level ground for the fields and the road into the outer forest.
  [238, 396, 334, 438],
  [380, 238, 443, 262],
];

export const RED_FOREST = { x: 137, z: 214, rx: 31, rz: 29 };
export const SWAMP = { x: 52, z: 218, rx: 24, rz: 18 };
export const POND = { x: 294, z: 250, rx: 80, rz: 37 };
export const CHANNEL = { x0: 318, x1: 326, z0: 174, z1: 216 };

/** 0 in the centre of an ellipse, 1 on its edge */
export const ellipse = (e: { x: number; z: number; rx: number; rz: number }, x: number, z: number) =>
  Math.hypot((x - e.x) / e.rx, (z - e.z) / e.rz);

const near = { d: 0, s: 0, alongX: false };
/** distance to a polyline, position along it and local direction (written to `near`) */
function toLine(pts: Pt[], x: number, z: number) {
  near.d = Infinity;
  let at = 0;
  for (let i = 0; i < pts.length - 1; i++) {
    const [ax, az] = pts[i];
    const dx = pts[i + 1][0] - ax;
    const dz = pts[i + 1][1] - az;
    const len = Math.hypot(dx, dz);
    const t = Math.max(0, Math.min(1, ((x - ax) * dx + (z - az) * dz) / (len * len)));
    const d = Math.hypot(x - ax - dx * t, z - az - dz * t);
    if (d < near.d) {
      near.d = d;
      near.s = at + t * len;
      near.alongX = Math.abs(dx) > Math.abs(dz);
    }
    at += len;
  }
  return near;
}

function around(pts: Pt[], margin: number, fn: (x: number, z: number) => void) {
  const xs = pts.map((p) => p[0]);
  const zs = pts.map((p) => p[1]);
  for (let z = Math.max(0, Math.floor(Math.min(...zs) - margin)); z <= Math.min(D - 1, Math.max(...zs) + margin); z++) {
    for (let x = Math.max(0, Math.floor(Math.min(...xs) - margin)); x <= Math.min(W - 1, Math.max(...xs) + margin); x++) fn(x, z);
  }
}

export function pondEdge(x: number, z: number) {
  const p = (Math.abs((x - POND.x) / POND.rx) ** 3 + Math.abs((z - POND.z) / POND.rz) ** 3) ** (1 / 3);
  return p + (noise(x * 0.06, z * 0.06) - 0.5) * 0.16;
}

export function buildTerrain(b: Builder) {
  // distance to the nearest road or railway edge keeps everything level around them
  const edge = new Float32Array(W * D).fill(99);
  for (const r of ROADS) {
    around(r.pts, r.half + 16, (x, z) => {
      const i = z * W + x;
      edge[i] = Math.min(edge[i], toLine(r.pts, x, z).d - r.half);
    });
  }
  for (const r of RAILS) {
    for (let x = r.x0; x <= r.x1; x++) {
      for (let z = r.z - 18; z <= r.z + 18; z++) edge[z * W + x] = Math.min(edge[z * W + x], Math.abs(z - r.z) - 3);
    }
  }

  for (let z = 0; z < D; z++) {
    for (let x = 0; x < W; x++) {
      const wild = Math.max(-1.2, Math.min(11, (fbm(x * 0.021, z * 0.021) - 0.44) * 27));
      let level = 1 - smooth(edge[z * W + x] / 14);
      for (const [x0, z0, x1, z1] of FLAT) {
        const d = Math.hypot(Math.max(x0 - x, 0, x - x1), Math.max(z0 - z, 0, z - z1));
        if (d < 16) level = Math.max(level, 1 - smooth(d / 16));
      }
      let h = G + wild * (1 - level);
      let top: number = B.grass;

      const patch = noise(x * 0.09 + 40, z * 0.09);
      const red = ellipse(RED_FOREST, x, z) + (patch - 0.5) * 0.3;
      if (red < 1.05) {
        h = G + (h - G) * 0.5 + noise(x * 0.14, z * 0.14) * 2.2 * smooth((1.05 - red) * 3) * (1 - level);
        top = patch > 0.72 ? B.dead : B.podzol;
      } else if (x > 176 && z > 92 && z < 214) top = patch > 0.42 ? B.dead : patch > 0.3 ? B.dirt : B.grass;
      else if (patch > 0.78) top = B.dead;
      else if (patch < 0.16 && level < 0.5) top = B.podzol;

      const swamp = ellipse(SWAMP, x, z) + (patch - 0.5) * 0.35;
      if (swamp < 1.1 && level < 0.6) {
        const wet = WATER + noise(x * 0.17 + 9, z * 0.17) * 3.4 - 1.9;
        const k = smooth((1.1 - swamp) * 3);
        h = h * (1 - k) + wet * k;
        if (k > 0.5) top = h > WATER + 0.4 ? B.moss : B.mud;
      }

      const river = toLine(RIVER, x, z).d + (noise(x * 0.05, z * 0.05) - 0.5) * 7;
      if (river < RIVER_HALF + 9) {
        const t = smooth((river - RIVER_HALF) / 9);
        h = river < RIVER_HALF ? WATER - 1 - 5 * (1 - (river / RIVER_HALF) ** 2) : (WATER + 0.4) * (1 - t) + h * t;
        if (river < RIVER_HALF + 2.5) top = patch > 0.45 ? B.sand : B.mud;
      }

      const pond = pondEdge(x, z);
      if (pond < 1.14 && z > 208) {
        if (pond < 1) {
          h = WATER - 1 - 6 * Math.min(1, (1 - pond) * 2.4);
          top = B.mud;
          const isle = Math.hypot(x - 266, (z - 258) * 1.2);
          if (isle < 13) {
            h = Math.max(h, WATER + 2.6 - isle * 0.42);
            top = isle < 6 ? B.grass : B.sand;
          }
        } else {
          h = G;
          top = pond < 1.035 ? B.concrete : pond < 1.09 ? B.gravel : B.dead;
        }
      }

      if (x >= CHANNEL.x0 - 1 && x <= CHANNEL.x1 + 1 && z >= CHANNEL.z0 - 1 && z <= CHANNEL.z1) {
        const wall = x < CHANNEL.x0 || x > CHANNEL.x1 || z < CHANNEL.z0;
        h = wall ? G : WATER - 3;
        top = B.concrete;
      }

      column(b, x, z, Math.round(h), top);
    }
  }
  paintRoads(b);
  paintRails(b);
}

function column(b: Builder, x: number, z: number, h: number, top: number) {
  const { v } = b;
  const cut = x === 0 || z === 0 || x === W - 1 || z === D - 1;
  v.set(x, 0, z, B.bedrock);
  for (let y = 1; y <= h; y++) {
    let id: number = y === h ? top : y > h - 4 ? B.dirt : B.stone;
    // ore veins on the cut sides of the map: iron, and uranium that glows
    if (cut && id === B.stone) {
      const n = noise((x + z) * 0.45, y * 0.45 + 50);
      if (n > 0.84) id = B.oreIron;
      else if (n < 0.1 && y < 14) id = B.oreUran;
      else if (y < 2 && b.chance(0.5)) id = B.bedrock;
    }
    v.set(x, y, z, id);
  }
  for (let y = h + 1; y <= WATER; y++) v.set(x, y, z, B.water);
}

/** puts a surface block at ground level and clears whatever terrain rises above it */
function pave(b: Builder, x: number, z: number, id: number) {
  const { v } = b;
  v.set(x, G, z, id);
  for (let y = G + 1; y <= G + 4; y++) v.set(x, y, z, 0);
  if (v.get(x, G - 1, z) === 0) v.set(x, G - 1, z, B.gravel);
}

function paintRoads(b: Builder) {
  const owners = new Uint8Array(W * D);
  // shoulders and pavements first, so crossings come out clean
  for (const r of ROADS) {
    if (r.kind === "dirt") continue;
    const side = r.kind === "city" ? 2 : 1;
    around(r.pts, r.half + side, (x, z) => {
      if (toLine(r.pts, x, z).d > r.half + side) return;
      const id = r.kind === "main" ? B.gravel : b.chance(0.1) ? B.moss : b.chance(0.04) ? B.grass : B.tile;
      pave(b, x, z, id);
      b.reserve(x, z, x, z);
    });
  }
  for (const r of ROADS) {
    around(r.pts, r.half, (x, z) => {
      const p = toLine(r.pts, x, z);
      if (p.d > r.half) return;
      const i = z * W + x;
      if (r.kind === "dirt") {
        if (owners[i]) return;
        const ruts = Math.abs(p.d - r.half * 0.55) < 0.7;
        pave(b, x, z, b.chance(ruts ? 0.06 : 0.45) ? B.dead : b.chance(0.12) ? B.gravel : B.path);
      } else {
        owners[i]++;
        pave(b, x, z, b.chance(0.07) ? B.asphaltCrack : b.chance(0.012) ? B.moss : B.asphalt);
      }
      b.reserve(x, z, x, z);
    });
  }
  // dashed centre lines, except on crossings
  for (const r of ROADS) {
    if (r.kind === "dirt") continue;
    around(r.pts, 1, (x, z) => {
      const p = toLine(r.pts, x, z);
      if (p.d > 0.5 || Math.floor(p.s) % 7 > 3 || owners[z * W + x] > 1) return;
      b.v.set(x, G, z, p.alongX ? B.roadX : B.roadZ);
    });
  }
}

function paintRails(b: Builder) {
  for (const r of RAILS) {
    for (let x = r.x0; x <= r.x1; x++) {
      const road = b.v.get(x, G, r.z - 3) === B.asphalt || b.v.get(x, G, r.z - 3) === B.asphaltCrack;
      for (let dz = -3; dz <= 3; dz++) {
        const z = r.z + dz;
        const track = Math.abs(dz) <= 1;
        if (track) pave(b, x, z, dz < 0 ? B.railN : dz > 0 ? B.railS : B.railM);
        else if (!road && ![B.railN, B.railM, B.railS].includes(b.v.get(x, G, z))) pave(b, x, z, b.chance(0.08) ? B.dead : B.gravel);
        b.reserve(x, z, x, z);
      }
    }
  }
}
