import { B } from "./blocks";
import { G, WATER, noise, type Builder } from "./builder";
import { RED_FOREST, SWAMP, ellipse, pondEdge } from "./terrain";
import { BASE_MAP_SIZE, D, W } from "./voxels";

type Grow = (b: Builder, x: number, y: number, z: number) => void;

/** one layer of a crown; corners are thinned out so crowns look ragged */
function layer(b: Builder, cx: number, y: number, cz: number, r: number, id: number, corners = 0.35) {
  for (let dz = -r; dz <= r; dz++) {
    for (let dx = -r; dx <= r; dx++) {
      if (r > 0 && Math.abs(dx) === r && Math.abs(dz) === r && !b.chance(corners)) continue;
      b.add(cx + dx, y, cz + dz, id);
    }
  }
}

const trunk = (b: Builder, x: number, y: number, z: number, h: number, id: number) => b.box(x, y, z, x, y + h - 1, z, id);

const oak: Grow = (b, x, y, z) => {
  const h = b.int(4, 6);
  trunk(b, x, y, z, h, B.oakLog);
  layer(b, x, y + h - 3, z, 2, B.oakLeaves);
  layer(b, x, y + h - 2, z, 2, B.oakLeaves, 0.6);
  layer(b, x, y + h - 1, z, 1, B.oakLeaves, 0.8);
  layer(b, x, y + h, z, 1, B.oakLeaves, 0);
};

const birch: Grow = (b, x, y, z) => {
  const h = b.int(6, 8);
  trunk(b, x, y, z, h, B.birchLog);
  layer(b, x, y + h - 4, z, 1, B.birchLeaves, 0.5);
  layer(b, x, y + h - 3, z, 2, B.birchLeaves, 0.1);
  layer(b, x, y + h - 2, z, 1, B.birchLeaves, 1);
  layer(b, x, y + h - 1, z, 1, B.birchLeaves, 0.5);
  layer(b, x, y + h, z, 0, B.birchLeaves);
};

const spruce: Grow = (b, x, y, z) => {
  const h = b.int(8, 12);
  trunk(b, x, y, z, h, B.oakLog);
  for (let k = 2; k <= h; k++) {
    const left = h - k;
    const r = left > 7 ? (k % 2 ? 3 : 2) : left > 3 ? (k % 2 ? 2 : 1) : left > 1 ? (k % 2 ? 1 : 0) : 0;
    layer(b, x, y + k, z, r, B.spruceLeaves, 0);
  }
  layer(b, x, y + h + 1, z, 0, B.spruceLeaves);
};

/** Scots pine: long bare trunk, flat crown */
const pineWith =
  (leaves: number, log: number, bare: number): Grow =>
  (b, x, y, z) => {
    const h = b.int(9, 14);
    trunk(b, x, y, z, h, log);
    if (b.chance(0.5)) b.add(x + b.pick([-1, 1]), y + b.int(3, 5), z, log);
    if (b.chance(bare)) {
      for (const [dx, dz, k] of [[1, 0, 2], [-1, 0, 4], [0, 1, 3], [0, -1, 5]]) b.add(x + dx, y + h - k, z + dz, log);
      return;
    }
    layer(b, x, y + h - 4, z, 1, leaves, 0.3);
    layer(b, x, y + h - 3, z, 2, leaves, 0.1);
    layer(b, x, y + h - 2, z, 2, leaves, 0.2);
    layer(b, x, y + h - 1, z, 1, leaves, 0.9);
    layer(b, x, y + h, z, 1, leaves, 0);
  };
const pine = pineWith(B.pineLeaves, B.pineLog, 0);
const redPine = pineWith(B.redLeaves, B.deadLog, 0.3);

// Dense belts outside the city make the fields feel like a real rural edge.
const FOREST_BELTS: [number, number, number, number][] = [
  [30, 1, 174, 7], // north of the northern fields
  [8, 154, 22, 250], // west of the city, south of the western field
  [350, 214, 378, 292], // eastern shore forest
  [390, 214, 443, 306], // playable forest beyond the old eastern boundary
  [390, 390, 443, 443], // woodland around the outer fields
];

const deadTree: Grow = (b, x, y, z) => {
  const h = b.int(4, 8);
  trunk(b, x, y, z, h, B.deadLog);
  for (let i = 0; i < 3; i++) {
    const [dx, dz] = b.pick([[1, 0], [-1, 0], [0, 1], [0, -1]]);
    const k = b.int(2, h - 1);
    b.add(x + dx, y + k, z + dz, B.deadLog);
    b.add(x + dx * 2, y + k + 1, z + dz * 2, B.deadLog);
  }
};

const bush: Grow = (b, x, y, z) => {
  b.add(x, y, z, B.oakLeaves);
  if (b.chance(0.6)) b.add(x + 1, y, z, B.oakLeaves);
  if (b.chance(0.6)) b.add(x, y, z + 1, B.oakLeaves);
  if (b.chance(0.3)) b.add(x, y + 1, z, B.oakLeaves);
};

const fallen: Grow = (b, x, y, z) => {
  const n = b.int(3, 6);
  for (let i = 0; i < n; i++) if (b.v.get(x + i, y - 1, z) !== 0) b.add(x + i, y, z, B.deadLog);
};

function treeAt(b: Builder, x: number, z: number): { p: number; grow: Grow } {
  const red = ellipse(RED_FOREST, x, z);
  if (red < 1.12) return { p: 0.95, grow: b.chance(0.05) ? fallen : redPine };
  if (ellipse(SWAMP, x, z) < 1.05) return { p: 0.42, grow: b.chance(0.8) ? deadTree : birch };
  if (FOREST_BELTS.some(([x0, z0, x1, z1]) => x >= x0 && x <= x1 && z >= z0 && z <= z1)) {
    const kind = noise(x * 0.05 + 80, z * 0.05 + 33) + (b.rnd() - 0.5) * 0.4;
    return { p: 0.88, grow: kind < 0.45 ? pine : kind < 0.75 ? birch : spruce };
  }
  const city = x > 24 && x < 178 && z > 22 && z < 154;
  if (city) return { p: 0.3, grow: b.pick([birch, birch, oak, bush, bush]) };
  if (x > 178 && x < BASE_MAP_SIZE && z > 94 && z < 212) return { p: 0.06, grow: b.pick([deadTree, bush, birch]) };
  if (pondEdge(x, z) < 1.12 && Math.hypot(x - 266, z - 258) > 9) return { p: 0.04, grow: bush };
  const wood = noise(x * 0.028 + 12, z * 0.028 + 5);
  const edge = Math.min(x, z, W - x, D - z) < 34 ? 0.3 : 0;
  const p = Math.max(0.05, Math.min(0.92, (wood - 0.3) * 3.2 + edge));
  const kind = noise(x * 0.05 + 80, z * 0.05 + 33) + (b.rnd() - 0.5) * 0.4;
  return { p, grow: kind < 0.34 ? birch : kind < 0.62 ? pine : kind < 0.8 ? spruce : b.chance(0.12) ? fallen : oak };
}

export function buildNature(b: Builder) {
  const { v } = b;
  const STEP = 5;
  for (let gz = 1; gz < D; gz += STEP) {
    for (let gx = 1; gx < W; gx += STEP) {
      const x = gx + b.int(0, STEP - 1);
      const z = gz + b.int(0, STEP - 1);
      const { p, grow } = treeAt(b, x, z);
      if (!b.chance(p) || x < 2 || z < 2 || x > W - 3 || z > D - 3) continue;
      if (b.isReserved(x, z) || b.isReserved(x + 1, z) || b.isReserved(x - 1, z) || b.isReserved(x, z + 1) || b.isReserved(x, z - 1)) continue;
      const y = v.top(x, z);
      const ground = v.get(x, y, z);
      if (y < WATER || ![B.grass, B.podzol, B.moss, B.dead, B.mud, B.dirt].includes(ground)) continue;
      grow(b, x, y + 1, z);
    }
  }

  // undergrowth
  for (let z = 0; z < D; z++) {
    for (let x = 0; x < W; x++) {
      if (b.isReserved(x, z) === 1) continue;
      let y = v.top(x, z);
      // look under tree crowns
      while (y > WATER && ![B.grass, B.podzol, B.moss, B.dead, B.sand, B.mud].includes(v.get(x, y, z))) {
        y--;
        if (y < G - 3) break;
      }
      const ground = v.get(x, y, z);
      if (y < WATER || v.get(x, y + 1, z) !== 0) continue;
      const lush = noise(x * 0.11 + 5, z * 0.11 + 70);
      if (ground === B.grass && b.chance(0.05 + lush * 0.2)) {
        const t = b.rnd();
        v.set(x, y + 1, z, t < 0.8 ? B.tallGrass : t < 0.9 ? B.wormwood : t < 0.95 ? B.flowerRed : B.flowerWhite);
      } else if (ground === B.dead && b.chance(0.3)) v.set(x, y + 1, z, b.pick([B.dryGrass, B.dryGrass, B.wormwood, B.deadBush]));
      else if (ground === B.podzol && b.chance(0.09)) v.set(x, y + 1, z, b.pick([B.deadBush, B.dryGrass, B.mushroom, B.dryGrass]));
      else if ((ground === B.sand || ground === B.mud) && y <= WATER + 1 && b.chance(0.22)) v.set(x, y + 1, z, B.reed);
      // Cacti belong on dry sand above the waterline, not in the river.
      if ((ground === B.sand || ground === B.mud) && y > WATER && v.get(x, y + 1, z) === 0 && b.chance(0.025)) v.set(x, y + 1, z, B.cactus);
    }
  }
}
