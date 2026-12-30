import * as THREE from "three";
import { bx, cyl, mat } from "./vox";

/* ── Palettes ─────────────────────────────────────────────────────────── */

const CH = "#f2c14e";
const CH_L = "#f8d878";
const CH_HOLE = "#d8a238";
const RIND = "#e08a2c";
const RIND_D = "#bf6d22";

const GOLD = "#d8a93a";
const GOLD_L = "#f2ca62";
const GOLD_HOLE = "#b07f24";
const GOLD_D = "#a97a22";
const RUBY = "#c8463d";

const PELLET = "#8a5a3c";
const PELLET_L = "#b98a5a";
const CARROT = "#e08a3a";
const SEED = "#c9a35a";

/* ── Small shared pieces ──────────────────────────────────────────────── */

function miniCrown(parent: THREE.Object3D, x: number, y: number, z: number, s = 1): THREE.Group {
  const g = new THREE.Group();
  g.position.set(x, y, z);
  parent.add(g);
  bx(g, GOLD, 5.0 * s, 1.25 * s, 4.6 * s, 0, 0.6 * s, 0, undefined, "metal");
  const spikes: [number, number, number][] = [
    [0, -1.8, 2.4],
    [-1.7, -1.7, 1.7],
    [1.7, -1.7, 1.7],
    [-1.8, 1.6, 1.4],
    [1.8, 1.6, 1.4],
  ];
  for (const [sx, sz, sh] of spikes) {
    bx(g, GOLD_L, 1.0 * s, sh * s, 1.0 * s, sx * s, (1.25 + sh / 2) * s, sz * s, undefined, "metal");
    bx(g, GOLD, 0.55 * s, 0.55 * s, 0.55 * s, sx * s, (1.25 + sh) * s, sz * s, undefined, "metal");
  }
  bx(g, RUBY, 0.9 * s, 0.9 * s, 0.4 * s, 0, 0.65 * s, -2.45 * s);
  return g;
}

function scatter(
  parent: THREE.Object3D,
  items: [x: number, y: number, z: number, size: number, color: string, ry?: number][],
): void {
  for (const [x, y, z, size, color, ry] of items) {
    bx(parent, color, size, size * 0.72, size * 0.86, x, y, z, { ry: ry ?? 0, rz: 0.1 });
  }
}

/* ── 01 · Cheese wedge ────────────────────────────────────────────────── */

interface WedgeColors {
  base: string;
  light: string;
  hole: string;
  rind: string;
  rindDark: string;
}

const CHEESE_COLORS: WedgeColors = {
  base: CH,
  light: CH_L,
  hole: CH_HOLE,
  rind: RIND,
  rindDark: RIND_D,
};

export function buildWedge(colors: WedgeColors, slabs = 7, s = 1): THREE.Group {
  const g = new THREE.Group();
  const H = 1.08 * s;
  const D = 12 * s;
  const maxW = 14 * s;
  const shrink = (maxW * 0.86) / slabs;

  for (let i = 0; i < slabs; i++) {
    const w = maxW - i * shrink;
    const x = -maxW / 2 + w / 2;
    const y = i * H + H / 2;
    bx(g, i === 0 ? colors.rindDark : colors.base, w, H, D, x, y, 0);
    // orange rind band along the tall side
    bx(g, colors.rind, 1.25 * s, H, D + 0.5 * s, -maxW / 2 + 0.625 * s, y, 0);
    // lighter highlight along the back of each step
    bx(g, colors.light, w * 0.7, 0.34 * s, 0.5 * s, x * 0.8, y + H / 2, D / 2 + 0.1 * s);
  }

  // holes on the two large faces
  const holes: [slab: number, fx: number, size: number, face: 1 | -1][] = [
    [1, 0.55, 1.9, -1],
    [2, 0.3, 1.4, -1],
    [4, 0.4, 1.6, -1],
    [0, 0.65, 1.5, 1],
    [3, 0.35, 1.9, 1],
    [5, 0.45, 1.2, 1],
  ];
  for (const [slab, fx, size, face] of holes) {
    if (slab >= slabs) continue;
    const w = maxW - slab * shrink;
    const x = -maxW / 2 + w * fx;
    const y = slab * H + H * 0.55;
    bx(g, colors.hole, size * s, size * 0.78 * s, 0.4 * s, x, y, face * (D / 2 + 0.12 * s), {
      noShadow: true,
    });
  }
  // hole on the top step
  const last = slabs - 1;
  const lw = maxW - last * shrink;
  bx(g, colors.hole, lw * 0.42, 0.3 * s, 2.4 * s, -maxW / 2 + lw * 0.5, last * H + H + 0.05 * s, -1.2 * s, {
    noShadow: true,
  });
  return g;
}

function buildCheeseWedge(): ItemModel {
  const g = buildWedge(CHEESE_COLORS, 7, 1.12);
  return { group: g };
}

/* ── 02 · Cheese block (4 cut stages) ─────────────────────────────────── */

function buildCheeseBlock(): ItemModel {
  const g = new THREE.Group();
  const size = 14;
  const slabT = 3.5;
  const slabs: THREE.Group[] = [];
  const centers = [-5.25, -1.75, 1.75, 5.25];

  centers.forEach((zc, i) => {
    const slab = new THREE.Group();
    slab.position.set(0, 0, 0);
    g.add(slab);
    slabs.push(slab);
    bx(slab, i % 2 === 0 ? CH : "#efbf4c", size, size, slabT, 0, size / 2, zc);
    // rind strip on the left edge of each slab
    bx(slab, RIND, 1.2, size, slabT, -size / 2 + 0.6, size / 2, zc);
  });

  // rind on bottom and back
  bx(g, RIND_D, size + 0.2, 1.4, size + 0.2, 0, 0.7, 0);
  bx(g, RIND, size + 0.1, size - 1.2, 0.8, 0, size / 2 + 0.2, size / 2 + 0.2);

  // holes on the two flanks and the top, shared by every stage
  for (const [hx, hy, hz, hs] of [
    [-4.2, 4.0, -5.0, 1.9],
    [3.0, 9.4, -2.2, 1.5],
    [-1.4, 2.9, 2.2, 1.5],
    [4.1, 5.8, 4.8, 1.7],
    [0.8, 10.9, 2.4, 1.2],
  ]) {
    for (const side of [-1, 1]) {
      bx(g, CH_HOLE, 0.5, hs, hs * 0.92, side * (size / 2 + 0.16), hy, hz, { noShadow: true });
    }
    bx(g, CH_HOLE, hs, 0.4, hs * 0.92, hx, size + 0.14, hz, { noShadow: true });
  }

  // cut face with fresh holes: slides forward as slabs are removed
  const cutFace = new THREE.Group();
  g.add(cutFace);
  bx(cutFace, "#f6cf62", size - 0.6, size - 0.6, 0.3, 0, size / 2, -0.15);
  bx(cutFace, CH_HOLE, 2.2, 1.8, 0.4, -2.6, 8.8, -0.3, { noShadow: true });
  bx(cutFace, CH_HOLE, 1.5, 1.2, 0.4, 2.9, 4.4, -0.3, { noShadow: true });
  bx(cutFace, CH_HOLE, 1.1, 0.9, 0.4, 0.6, 11.2, -0.3, { noShadow: true });

  // little wedges that appear as the block gets sliced
  const cutWedges: THREE.Group[] = [];
  for (let i = 0; i < 3; i++) {
    const w = buildWedge(CHEESE_COLORS, 5, 0.42);
    w.position.set(-4.5 + i * 4.5, 0, -7.4 - (i === 1 ? 1.5 : 0));
    w.rotation.y = -0.32 + i * 0.32;
    cutFace.add(w);
    cutWedges.push(w);
  }

  let stage = 0;
  const setStage = (s: number) => {
    stage = Math.max(0, Math.min(3, s));
    slabs.forEach((slab, i) => {
      slab.visible = i >= stage;
    });
    const frontZ = -7 + 3.5 * stage;
    cutFace.position.z = frontZ;
    cutWedges.forEach((w, i) => {
      w.visible = i < stage;
    });
  };
  setStage(0);

  g.userData.stage = () => stage;
  return { group: g, setVariant: setStage };
}

/* ── 03 · Golden cheese ───────────────────────────────────────────────── */

function buildGoldenCheese(): ItemModel {
  const g = new THREE.Group();
  const s = 1.24;
  const colors: WedgeColors = {
    base: GOLD,
    light: GOLD_L,
    hole: GOLD_HOLE,
    rind: GOLD_D,
    rindDark: "#8f651c",
  };
  // Build in a temporary group so we can promote every mesh to the metal style.
  const wedge = buildWedge(colors, 8, s);
  wedge.traverse((o) => {
    const mesh = o as THREE.Mesh;
    if (mesh.isMesh) {
      const c = mesh.material as THREE.MeshStandardMaterial;
      mesh.material = met (c.color.getHexString());
    }
  });
  g.add(wedge);
  const topY = 8 * 1.08 * s;
  const crown = miniCrown(g, -4.6 * s, topY - 0.35, 0, 1.05);
  crown.rotation.y = 0.12;
  // base plinth
  bx(g, GOLD_D, 17.5 * s, 0.7, 14.4 * s, 0, 0.35, 0, undefined, "metal");
  return { group: g };
}

/** Local helper: hex → metallic material. */
function met(hex: string): THREE.MeshStandardMaterial {
  return mat(`#${hex.replace(/^#/, "")}`, "metal");
}

/* ── 04/05 · Feed sacks ───────────────────────────────────────────────── */

interface SackColors {
  sack: string;
  sackDark: string;
  band: string;
  bandDark: string;
  label: string;
  filler: string;
  fillerL: string;
  seed?: boolean;
}

function buildSack(colors: SackColors): ItemModel {
  const g = new THREE.Group();
  // body, slightly stepped for a sewn look
  bx(g, colors.sack, 11.2, 3.0, 8.6, 0, 1.5, 0);
  bx(g, colors.sack, 12.4, 10.4, 9.6, 0, 8.0, 0);
  bx(g, colors.sackDark, 12.4, 1.0, 9.7, 0, 3.2, 0);
  bx(g, colors.sack, 13.4, 2.2, 10.4, 0, 14.2, 0);
  bx(g, colors.sackDark, 14.2, 1.4, 11.0, 0, 16.0, 0, { rx: 0 });
  // open mouth with filler
  bx(g, colors.sackDark, 11.4, 0.5, 8.4, 0, 16.75, 0, { noShadow: true });
  const seedLike = colors.seed === true;
  const topBits: [number, number][]= [
    [-3.4, -2.2],
    [-0.6, 0.4],
    [2.4, -1.6],
    [3.8, 2.0],
    [-2.2, 2.4],
    [0.9, -2.8],
  ];
  topBits.forEach(([x, z], i) => {
    if (seedLike) {
      bx(g, i % 2 ? colors.filler : colors.fillerL, 1.9, 0.9, 1.0, x, 17.1, z, { ry: i * 0.7, rz: 0.2 });
    } else {
      bx(g, i % 2 ? colors.filler : colors.fillerL, 1.5, 1.2, 1.5, x, 17.1, z, { ry: i * 0.5, rz: 0.15 });
    }
  });

  // rope neck + knot
  bx(g, colors.bandDark, 13.1, 1.2, 10.1, 0, 12.9, 0);
  bx(g, colors.band, 3.2, 1.3, 10.3, 5.2, 12.9, 0);
  bx(g, colors.band, 1.5, 2.8, 1.4, 7.0, 11.4, 3.4, { rz: 0.45 });
  bx(g, colors.band, 1.5, 2.8, 1.4, 7.0, 11.4, -3.4, { rz: -0.45 });

  // paw-print patch on the front
  bx(g, colors.label, 7.0, 7.0, 0.6, 0, 7.6, -5.12);
  bx(g, colors.bandDark, 3.2, 2.3, 0.4, 0, 6.2, -5.55, { noShadow: true });
  bx(g, colors.bandDark, 1.15, 1.35, 0.4, -1.7, 8.5, -5.55, { ry: -0.18, noShadow: true });
  bx(g, colors.bandDark, 1.15, 1.35, 0.4, 0, 9.2, -5.55, { noShadow: true });
  bx(g, colors.bandDark, 1.15, 1.35, 0.4, 1.7, 8.5, -5.55, { ry: 0.18, noShadow: true });

  // little label on the right flank
  bx(g, colors.label, 0.5, 4.2, 5.2, 6.35, 8.4, 0.4);
  bx(g, colors.band, 0.5, 1.1, 4.4, 6.45, 8.6, 0.4, { noShadow: true });

  // spilled filler at the base
  const spill: [number, number, number, number, string, number?][] = [
    [-5.4, 0.7, -5.6, 1.6, colors.filler, 0.3],
    [-2.2, 0.65, -6.6, 1.4, colors.fillerL, 0.8],
    [3.4, 0.6, -6.9, 1.5, colors.filler, 0.2],
    [6.2, 0.65, -5.0, 1.3, colors.fillerL, 0.6],
    [5.9, 0.6, 5.6, 1.5, colors.filler, 0.9],
    [-4.6, 0.6, 6.0, 1.3, colors.fillerL, 0.4],
  ];
  spill.forEach(([x, y, z, size, color, ry], i) => {
    if (seedLike) {
      bx(g, color, size * 0.9, size * 0.55, size * 1.7, x, y, z, { ry: ry ?? 0, rz: 0.15 });
    } else {
      bx(g, color, size, size, size, x, y, z, { ry: i * 0.6, rz: 0.15 });
    }
  });

  return { group: g };
}

function buildRatFeed(): ItemModel {
  return buildSack({
    sack: "#c9a97a",
    sackDark: "#a98658",
    band: "#a33b2c",
    bandDark: "#7e2a22",
    label: "#ead8b6",
    filler: PELLET,
    fillerL: PELLET_L,
  });
}

function buildMouseFeed(): ItemModel {
  return buildSack({
    sack: "#e2cfa6",
    sackDark: "#c2ab7e",
    band: "#5f7f9a",
    bandDark: "#46627a",
    label: "#f6ecd6",
    filler: SEED,
    fillerL: "#e0c07a",
    seed: true,
  });
}

/* ── 06 · Cat food bowl ───────────────────────────────────────────────── */

function buildCatFood(): ItemModel {
  const g = new THREE.Group();
  const clay = "#b46a4a";
  const clayD = "#8d5037";
  const rim = "#ead9bd";
  bx(g, clayD, 12.0, 1.2, 10.2, 0, 0.6, 0);
  bx(g, clay, 14.2, 1.6, 11.8, 0, 1.9, 0);
  bx(g, clay, 16.0, 1.8, 13.2, 0, 3.5, 0);
  bx(g, rim, 16.8, 1.0, 13.9, 0, 4.7, 0);
  bx(g, "#5a3c2b", 13.6, 0.7, 10.8, 0, 5.0, 0, { noShadow: true });
  // small bone badge on the front
  bx(g, "#f1e4c8", 5.4, 1.5, 0.5, 0, 2.0, -6.05);
  bx(g, clayD, 1.4, 2.3, 0.6, -2.5, 2.0, -6.2, { noShadow: true });
  bx(g, clayD, 1.4, 2.3, 0.6, 2.5, 2.0, -6.2, { noShadow: true });

  // heaped dry food
  bx(g, PELLET, 13.6, 1.6, 10.8, 0, 5.9, 0, { ry: 0.0 });
  bx(g, PELLET_L, 11.2, 1.5, 8.8, 0.2, 7.3, 0.2, { ry: 0.12 });
  bx(g, PELLET, 8.0, 1.3, 6.2, 0, 8.6, 0.1, { ry: -0.1 });
  bx(g, PELLET_L, 4.4, 1.1, 3.6, 0.3, 9.7, 0, { ry: 0.3 });
  scatter(g, [
    [-4.0, 8.6, -2.9, 2.0, PELLET_L, 0.3],
    [3.4, 8.9, -3.2, 1.8, PELLET, 0.8],
    [-2.4, 9.9, -1.0, 1.9, PELLET, 0.2],
    [2.2, 10.4, 0.8, 1.7, PELLET_L, 0.6],
    [0.2, 10.9, -0.6, 1.6, CARROT, 0.1],
    [-4.8, 7.6, 1.8, 1.8, PELLET, 0.9],
    [4.6, 7.4, 2.4, 1.9, PELLET_L, 0.4],
    [0.7, 8.0, 4.0, 1.7, PELLET, 1.1],
    [-1.6, 10.1, 2.0, 1.5, CARROT, 0.5],
  ]);
  return { group: g };
}

/* ── 07 · Tuna can ────────────────────────────────────────────────────── */

function buildTunaCan(): ItemModel {
  const g = new THREE.Group();
  const steel = "#c9ccd0";
  const steelD = "#9aa0a6";
  const steelL = "#e6e9ec";
  const label = "#3f7373";
  const labelD = "#2d5656";
  const cream = "#e7d9b8";

  cyl(g, steelD, 7.0, 7.1, 0.9, 0, 0.45, 0, 8, { ry: Math.PI / 8 }, "metal");
  cyl(g, steel, 7.0, 7.0, 7.4, 0, 4.6, 0, 8, { ry: Math.PI / 8 }, "metal");
  cyl(g, label, 7.3, 7.3, 3.8, 0, 4.1, 0, 8, { ry: Math.PI / 8 });
  cyl(g, labelD, 7.36, 7.36, 0.55, 0, 2.35, 0, 8, { ry: Math.PI / 8 });
  cyl(g, labelD, 7.36, 7.36, 0.55, 0, 5.95, 0, 8, { ry: Math.PI / 8 });
  // lid and rims
  cyl(g, steelL, 7.35, 7.35, 0.85, 0, 8.75, 0, 8, { ry: Math.PI / 8 }, "metal");
  cyl(g, steelD, 5.7, 5.7, 0.5, 0, 9.35, 0, 8, { ry: Math.PI / 8 }, "metal");
  cyl(g, steel, 6.6, 6.6, 0.35, 0, 9.2, 0, 16, { ry: Math.PI / 8 }, "metal");
  // pull tab
  bx(g, steelL, 3.6, 0.45, 1.5, 1.9, 9.8, 1.0, { ry: 0.55 }, "metal");
  bx(g, steelD, 0.5, 0.5, 2.1, 3.1, 9.85, 1.9, { ry: 0.55 }, "metal");
  bx(g, steelD, 2.1, 0.5, 0.5, 3.75, 9.85, 1.85, { ry: 0.55 }, "metal");

  // front label plate with a tiny fish
  const faceZ = -7.05;
  bx(g, cream, 6.0, 3.0, 0.45, 0, 4.1, faceZ);
  bx(g, "#d98a5a", 2.9, 1.25, 0.35, 0.3, 4.1, faceZ - 0.35);
  bx(g, "#d98a5a", 1.2, 1.9, 0.35, -1.55, 4.1, faceZ - 0.35, { rz: 0.0, ry: 0.0 });
  bx(g, "#d98a5a", 0.9, 0.6, 0.35, -2.15, 5.0, faceZ - 0.35);
  bx(g, "#d98a5a", 0.9, 0.6, 0.35, -2.15, 3.2, faceZ - 0.35);
  bx(g, "#2b2620", 0.42, 0.42, 0.3, 1.25, 4.35, faceZ - 0.5, { noShadow: true });
  bx(g, cream, 1.2, 0.35, 0.35, 2.05, 4.0, faceZ - 0.35, { ry: 0.2 });

  return { group: g };
}

/* ── 08 · Peanut ──────────────────────────────────────────────────────── */

function buildPeanut(): ItemModel {
  const g = new THREE.Group();
  const shell = "#d9b47a";
  const shellD = "#a9824e";
  const shellL = "#ecd3a4";
  const y0 = 4.2;

  // two fused lobes along X
  bx(g, shell, 6.6, 6.8, 6.8, -4.5, y0, 0);
  bx(g, shell, 6.6, 6.8, 6.8, 4.5, y0, 0);
  bx(g, shell, 4.4, 4.4, 4.6, 0, y0 - 0.2, 0);
  bx(g, shell, 3.0, 5.8, 5.9, -1.8, y0, 0);
  bx(g, shell, 3.0, 5.8, 5.9, 1.8, y0, 0);
  // raised ridges
  for (const x of [-6.0, -4.4, -2.9, 2.9, 4.4, 6.0]) {
    bx(g, shellD, 0.62, 6.95, 6.95, x, y0, 0);
  }
  bx(g, shellD, 15.2, 0.6, 7.0, 0, y0 + 0.1, 0);
  bx(g, shellD, 13.5, 6.5, 0.55, 0, y0, 0);
  // bumps and highlights
  bx(g, shellL, 2.4, 1.1, 2.2, -5.0, y0 + 3.35, -1.4);
  bx(g, shellL, 2.4, 1.1, 2.2, 4.6, y0 + 3.35, 1.3);
  bx(g, shellL, 1.8, 0.9, 1.6, 0.6, y0 + 2.05, -1.2);
  bx(g, shellD, 1.4, 1.3, 1.0, -3.4, y0 - 0.8, -3.3, { noShadow: true });
  bx(g, shellD, 1.4, 1.3, 1.0, 3.6, y0 - 0.8, -3.3, { noShadow: true });
  g.position.y = 0;
  return { group: g };
}

/* ── 09 · Feed bowl block (3 fill stages) ─────────────────────────────── */

function buildFeedBowl(initialFill = 2): ItemModel {
  const g = new THREE.Group();
  const clay = "#b9714f";
  const clayD = "#8a5338";
  const rim = "#e7d3b3";
  const inner = "#5a3c2c";

  bx(g, clayD, 11.0, 1.7, 11.0, 0, 0.85, 0);
  bx(g, clay, 14.0, 1.9, 14.0, 0, 2.6, 0);
  bx(g, clay, 15.2, 1.8, 15.2, 0, 4.4, 0);
  // rim as a square ring
  bx(g, rim, 16.0, 1.9, 2.1, 0, 5.8, 6.95);
  bx(g, rim, 16.0, 1.9, 2.1, 0, 5.8, -6.95);
  bx(g, rim, 2.1, 1.9, 11.8, 6.95, 5.8, 0);
  bx(g, rim, 2.1, 1.9, 11.8, -6.95, 5.8, 0);
  bx(g, inner, 11.8, 0.7, 5.8, 0, 4.6, 0, { noShadow: true });
  bx(g, clayD, 0.45, 1.3, 11.8, 6.95, 6.4, 0, { noShadow: true });
  bx(g, clayD, 0.45, 1.3, 11.8, -6.95, 6.4, 0, { noShadow: true });

  // bowl stamp: a small paw print on the front rim
  bx(g, clayD, 2.8, 1.0, 0.4, 0, 5.8, -8.05);
  bx(g, clayD, 0.8, 0.9, 0.4, -1.1, 6.6, -8.05);
  bx(g, clayD, 0.8, 0.9, 0.4, 1.1, 6.6, -8.05);

  // half fill
  const half = new THREE.Group();
  g.add(half);
  bx(half, PELLET, 11.6, 1.5, 11.6, 0, 5.5, 0);
  scatter(half, [
    [-3.4, 6.5, -3.0, 2.1, PELLET_L, 0.2],
    [1.6, 6.6, -3.8, 1.8, PELLET, 0.7],
    [4.0, 6.5, -0.6, 1.9, PELLET_L, 0.4],
    [-1.2, 6.5, 1.4, 1.8, PELLET, 0.9],
    [-4.2, 6.5, 2.8, 1.7, PELLET, 0.1],
    [2.8, 6.5, 3.2, 2.0, PELLET_L, 0.5],
    [0.2, 6.5, 4.2, 1.5, PELLET, 1.2],
    [-2.6, 6.5, 4.4, 1.7, CARROT, 0.3],
  ]);

  // full fill, heaped above the rim
  const full = new THREE.Group();
  g.add(full);
  bx(full, PELLET, 11.8, 1.6, 11.8, 0, 7.2, 0);
  bx(full, PELLET_L, 10.2, 1.8, 10.2, 0.2, 8.6, 0.2, { ry: 0.1 });
  bx(full, PELLET, 7.6, 1.6, 7.6, 0, 10.0, 0.1, { ry: -0.12 });
  bx(full, PELLET_L, 4.6, 1.3, 4.6, -0.2, 11.3, 0, { ry: 0.2 });
  scatter(full, [
    [-4.0, 9.9, -2.6, 2.1, PELLET_L, 0.3],
    [3.8, 9.9, -2.8, 1.9, PELLET, 0.8],
    [-2.2, 11.3, -1.2, 2.0, PELLET, 0.2],
    [2.4, 11.9, 0.8, 1.8, PELLET_L, 0.6],
    [0.2, 12.6, -0.4, 1.6, CARROT, 0.1],
    [0.9, 12.4, 1.4, 1.4, "#8fae5a", 0.5],
    [-0.8, 12.2, 1.8, 1.5, PELLET_L, 0.9],
    [-4.9, 8.4, 1.8, 1.8, PELLET, 0.4],
    [4.6, 8.4, 2.4, 1.9, PELLET_L, 0.7],
    [0.4, 9.0, 4.2, 1.7, PELLET, 1.1],
    [-2.4, 10.2, 2.8, 1.5, CARROT, 0.6],
  ]);

  let fill = initialFill;
  const setFill = (f: number) => {
    fill = Math.max(0, Math.min(2, f));
    half.visible = fill >= 1;
    full.visible = fill >= 2;
  };
  setFill(initialFill);
  g.userData.fill = () => fill;
  return { group: g, setVariant: setFill };
}

/* ── Registry ─────────────────────────────────────────────────────────── */

export interface ItemModel {
  group: THREE.Group;
  setVariant?: (v: number) => void;
}

export function buildItemModels(): Record<string, ItemModel> {
  return {
    cheese_wedge: buildCheeseWedge(),
    cheese_block: buildCheeseBlock(),
    golden_cheese: buildGoldenCheese(),
    rat_feed: buildRatFeed(),
    mouse_feed: buildMouseFeed(),
    cat_food: buildCatFood(),
    tuna_can: buildTunaCan(),
    peanut: buildPeanut(),
    feed_bowl: buildFeedBowl(2),
  };
}

export { buildFeedBowl };
