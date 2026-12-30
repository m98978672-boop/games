import * as THREE from "three";
import { bx, cone, cyl, grp, mat, P, type MatStyle } from "./vox";
import { buildFeedBowl } from "./items";
import type { CoatId, RoleId, SpeciesId } from "../data";

/* ── Shared colours ───────────────────────────────────────────────────── */

export const RED = "#b8432f";
export const RED_D = "#8a2f24";
export const GOLD = "#d6a23a";
export const GOLD_L = "#f2ca62";
export const GOLD_D = "#a97a22";
export const GOLD_DARK = "#8f651c";
export const GEM_R = "#c8463d";
export const GEM_B = "#3f7fbf";
const EYE = "#1f1a17";
const GLINT = "#fff6e8";

export const CHUNK = "#f2c14e";
export const CHUNK_L = "#f8d878";
export const CHUNK_RIND = "#e08a2c";

/* ── Palettes ─────────────────────────────────────────────────────────── */

interface RodentPalette {
  body: string;
  dark: string;
  belly: string;
  pink: string;
  earInner: string;
  tail: string;
  ring: string;
  nose: string;
  paw: string;
  whisker: string;
}

const RODENT_PALETTES: Record<"ash" | "black" | "sand", RodentPalette> = {
  ash: {
    body: "#8c8880",
    dark: "#6f6b65",
    belly: "#d9d2c6",
    pink: "#e3a59d",
    earInner: "#e7a8a0",
    tail: "#d8a39a",
    ring: "#b8837c",
    nose: "#d98f8d",
    paw: "#cfc7ba",
    whisker: "#f3ead9",
  },
  black: {
    body: "#46423e",
    dark: "#2f2c29",
    belly: "#8a857c",
    pink: "#d79a94",
    earInner: "#d99892",
    tail: "#c9948d",
    ring: "#9d6d68",
    nose: "#d08d8b",
    paw: "#6f6a63",
    whisker: "#efe6d8",
  },
  sand: {
    body: "#d8bd95",
    dark: "#bb9e73",
    belly: "#f3e6cf",
    pink: "#e8a99f",
    earInner: "#eeb2a8",
    tail: "#dcae9f",
    ring: "#bd8f83",
    nose: "#e0908c",
    paw: "#efdcc0",
    whisker: "#fbf3e4",
  },
};

interface CatPalette {
  body: string;
  dark: string;
  belly: string;
  pink: string;
  earInner: string;
  stripe: string;
  nose: string;
  paw: string;
  whisker: string;
  iris: string;
}

const CAT_PALETTES: Record<"ginger" | "lilac", CatPalette> = {
  ginger: {
    body: "#d78a4d",
    dark: "#a55f2c",
    belly: "#f2ddc4",
    pink: "#e9a49c",
    earInner: "#e9a49c",
    stripe: "#a55f2c",
    nose: "#e2918a",
    paw: "#f2ddc4",
    whisker: "#fbf3e6",
    iris: "#e8b54c",
  },
  lilac: {
    body: "#9a91b2",
    dark: "#6d658a",
    belly: "#e0d8ea",
    pink: "#ddaab5",
    earInner: "#ddaab5",
    stripe: "#6d658a",
    nose: "#d79aa6",
    paw: "#ece4f3",
    whisker: "#f6f1fa",
    iris: "#b9c46a",
  },
};

/* ── Rig types ────────────────────────────────────────────────────────── */

export interface NodeBase {
  p: THREE.Vector3;
  r: THREE.Euler;
  s: THREE.Vector3;
}

export interface RigDims {
  bodyBaseY: number;
  sleepBodyY: number;
  deathBodyY: number;
  bodyWidth: number;
  bodyHeight: number;
  noseZ: number;
}

export interface Rig {
  species: SpeciesId;
  coat: CoatId;
  root: THREE.Group;
  /** Animated nodes: index 0 is always `body`. 9 channels each: px,py,pz,rx,ry,rz,sx,sy,sz. */
  nodes: THREE.Object3D[];
  idx: Record<string, number>;
  base: NodeBase[];
  cur: Float32Array;
  tailIndices: number[];
  tailBaseRx: number[];
  tailAltStretch: number[];
  tailAltWrap: number[];
  tailWrapYaw: number[];
  prop: THREE.Object3D;
  propGround: THREE.Vector3;
  propHold: THREE.Vector3;
  bowl: THREE.Object3D;
  bowlPos: THREE.Vector3;
  anchors: Record<string, THREE.Object3D>;
  eyesOpen: THREE.Object3D[];
  eyesClosed: THREE.Object3D[];
  soldier: THREE.Object3D[];
  royal: THREE.Object3D[];
  dims: RigDims;
  displayScale: number;
}

class RigAssembler {
  root = new THREE.Group();
  map = new Map<string, THREE.Group>();
  order: THREE.Group[] = [];
  tailNames: string[] = [];
  soldier: THREE.Object3D[] = [];
  royal: THREE.Object3D[] = [];
  eyesOpen: THREE.Object3D[] = [];
  eyesClosed: THREE.Object3D[] = [];
  anchors: Record<string, THREE.Object3D> = {};

  node(name: string, parent: THREE.Object3D, x = 0, y = 0, z = 0, rx = 0, ry = 0, rz = 0): THREE.Group {
    if (this.map.has(name)) throw new Error(`duplicate part ${name}`);
    const g = grp(parent, name, x, y, z, rx, ry, rz);
    this.map.set(name, g);
    this.order.push(g);
    return g;
  }

  anchor(name: string, parent: THREE.Object3D, x: number, y: number, z: number): THREE.Object3D {
    const o = new THREE.Object3D();
    o.name = `fx_${name}`;
    o.position.set(x, y, z);
    parent.add(o);
    this.anchors[name] = o;
    return o;
  }
}

function finishRig(
  a: RigAssembler,
  species: SpeciesId,
  coat: CoatId,
  displayScale: number,
  extra: {
    dims: RigDims;
    propGround: [number, number, number];
    propHold: [number, number, number];
    bowl: THREE.Group;
    bowlPos: [number, number, number];
    tailAltStretch: number[];
    tailAltWrap: number[];
    tailWrapYaw: number[];
  },
): Rig {
  const idx: Record<string, number> = {};
  a.order.forEach((n, i) => {
    idx[n.name] = i;
  });
  const base: NodeBase[] = a.order.map((n) => ({
    p: n.position.clone(),
    r: n.rotation.clone(),
    s: n.scale.clone(),
  }));
  const root = a.root;
  root.name = `specimen_${species}_${coat}`;
  root.scale.setScalar(P * displayScale);

  const prop = a.map.get("prop")!;
  const tailIndices = a.tailNames.map((n) => idx[n]);
  const tailBaseRx = tailIndices.map((i) => base[i].r.x);
  const bowl = extra.bowl;
  const bowlPos = new THREE.Vector3(...extra.bowlPos);

  return {
    species,
    coat,
    root,
    nodes: a.order,
    idx,
    base,
    cur: new Float32Array(a.order.length * 9),
    tailIndices,
    tailBaseRx,
    tailAltStretch: extra.tailAltStretch,
    tailAltWrap: extra.tailAltWrap,
    tailWrapYaw: extra.tailWrapYaw,
    prop,
    propGround: new THREE.Vector3(...extra.propGround),
    propHold: new THREE.Vector3(...extra.propHold),
    bowl,
    bowlPos,
    anchors: a.anchors,
    eyesOpen: a.eyesOpen,
    eyesClosed: a.eyesClosed,
    soldier: a.soldier,
    royal: a.royal,
    dims: extra.dims,
    displayScale,
  };
}

/* ── Shared part builders (all dimensions in voxel pixels) ────────────── */

type BoxSpec = [w: number, h: number, d: number, x: number, y: number, z: number];

interface LegColors {
  leg: string;
  lower?: string;
  paw: string;
  bands?: { color: string; spec: BoxSpec; noShadow?: boolean }[];
}

function addLeg(
  a: RigAssembler,
  name: string,
  parent: THREE.Object3D,
  x: number,
  y: number,
  z: number,
  parts: { upper: BoxSpec; lower: BoxSpec; paw: BoxSpec },
  colors: LegColors,
): THREE.Group {
  const g = a.node(name, parent, x, y, z);
  bx(g, colors.leg, ...parts.upper);
  bx(g, colors.lower ?? colors.leg, ...parts.lower);
  bx(g, colors.paw, ...parts.paw);
  for (const b of colors.bands ?? []) bx(g, b.color, ...b.spec, { noShadow: b.noShadow });
  return g;
}

function addRoundEars(
  a: RigAssembler,
  head: THREE.Object3D,
  pal: RodentPalette,
  cfg: { x: number; y: number; z: number; r: number; innerR: number; thick: number; out: number; lean: number },
): void {
  for (const side of [-1, 1] as const) {
    const g = a.node(side < 0 ? "ear_left" : "ear_right", head, side * cfg.x, cfg.y, cfg.z, 0, side * -cfg.out, side * -cfg.lean);
    cyl(g, pal.dark, cfg.r, cfg.r, cfg.thick, 0, 0, 0, 10, { rx: Math.PI / 2 });
    cyl(g, pal.earInner, cfg.innerR, cfg.innerR, cfg.thick * 0.7, 0, 0, -cfg.thick * 0.4, 10, { rx: Math.PI / 2, noShadow: true });
    // tiny voxel notch so the ear reads as a critter ear rather than a coin
    bx(g, pal.body, cfg.r * 0.55, cfg.r * 0.55, cfg.thick * 0.9, side * cfg.r * 0.25, -cfg.r * 0.93, 0.05, { noShadow: true });
  }
}

function addRoundEye(
  a: RigAssembler,
  head: THREE.Object3D,
  side: number,
  x: number,
  y: number,
  z: number,
  w: number,
  h: number,
  lidColor: string,
): void {
  const tag = side < 0 ? "L" : "R";
  const open = new THREE.Group();
  open.name = `eye_open_${tag}`;
  open.position.set(x, y, z);
  head.add(open);
  a.eyesOpen.push(open);
  bx(open, EYE, w, h, 1.6, 0, 0, 0);
  bx(open, GLINT, w * 0.3, h * 0.28, 0.4, w * 0.2, h * 0.26, -0.94, { noShadow: true });
  const closed = new THREE.Group();
  closed.name = `eye_closed_${tag}`;
  closed.position.set(x, y, z);
  closed.visible = false;
  head.add(closed);
  a.eyesClosed.push(closed);
  bx(closed, lidColor, w * 1.02, 0.42, 1.0, 0, 0, -0.78, { noShadow: true });
}

function addCatEye(
  a: RigAssembler,
  head: THREE.Object3D,
  side: number,
  x: number,
  y: number,
  z: number,
  pal: CatPalette,
): void {
  const tag = side < 0 ? "L" : "R";
  const open = new THREE.Group();
  open.name = `eye_open_${tag}`;
  open.position.set(x, y, z);
  head.add(open);
  a.eyesOpen.push(open);
  bx(open, "#2a211c", 2.5, 2.05, 0.8, 0, 0, 0);
  bx(open, pal.iris, 2.0, 1.55, 0.45, 0, 0, -0.52, { noShadow: true });
  bx(open, "#1d1916", 0.55, 1.5, 0.35, 0, 0, -0.78, { noShadow: true });
  bx(open, GLINT, 0.44, 0.44, 0.25, 0.45, 0.5, -0.95, { noShadow: true });
  const closed = new THREE.Group();
  closed.name = `eye_closed_${tag}`;
  closed.position.set(x, y, z);
  closed.visible = false;
  head.add(closed);
  bx(closed, "#2a211c", 2.35, 0.42, 1.0, 0, 0, -0.7, { rz: side * -0.1, noShadow: true });
  // dark eyelid patch hides the iris while asleep
  bx(closed, pal.body, 2.2, 1.5, 0.5, 0, 0.15, 0.05, { noShadow: true });
}

function addCrown(
  a: RigAssembler,
  head: THREE.Object3D,
  x: number,
  y: number,
  z: number,
  w: number,
  h: number,
  d: number,
): void {
  const g = a.node("crown", head, x, y, z);
  bx(g, GOLD, w, h, d, 0, h / 2, 0, undefined, "metal");
  bx(g, GOLD_D, w + 0.25, h * 0.3, d + 0.25, 0, h * 0.22, 0, { noShadow: true }, "metal");
  const spikes: [dx: number, dz: number, hgt: number][] = [
    [-w * 0.37, -d * 0.31, h * 1.28],
    [0, -d * 0.37, h * 1.85],
    [w * 0.37, -d * 0.31, h * 1.28],
    [-w * 0.37, d * 0.28, h * 1.05],
    [w * 0.37, d * 0.28, h * 1.05],
  ];
  for (const [dx, dz, hgt] of spikes) {
    bx(g, GOLD_L, w * 0.17, hgt, d * 0.22, dx, h + hgt / 2, dz, undefined, "metal");
    bx(g, GOLD, w * 0.095, h * 0.3, d * 0.12, dx, h + hgt + h * 0.15, dz, undefined, "metal");
  }
  bx(g, GEM_R, w * 0.19, h * 0.8, 0.5, 0, h * 0.55, -d / 2 - 0.2, { noShadow: true });
  bx(g, GEM_B, w * 0.13, h * 0.6, 0.45, -w * 0.36, h * 0.55, -d / 2 - 0.18, { noShadow: true });
  bx(g, GEM_B, w * 0.13, h * 0.6, 0.45, w * 0.36, h * 0.55, -d / 2 - 0.18, { noShadow: true });
  a.royal.push(g);
}

function addTailChain(
  a: RigAssembler,
  body: THREE.Object3D,
  start: [number, number, number],
  opts: {
    segs: number;
    len: number;
    r0: number;
    r1: number;
    deg: number[];
    colors: { main: string; ring: string };
    goldSegs?: number[];
    ringEvery?: number;
  },
): void {
  let parent: THREE.Object3D = body;
  for (let i = 0; i < opts.segs; i++) {
    const name = i === 0 ? "tail" : `tail${i}`;
    const angle = THREE.MathUtils.degToRad(opts.deg[i] ?? 0);
    const g =
      i === 0
        ? a.node(name, parent, start[0], start[1], start[2], angle, 0, 0)
        : a.node(name, parent, 0, 0, opts.len, angle, 0, 0);
    a.tailNames.push(name);
    const t = opts.r0 + (opts.r1 - opts.r0) * (i / (opts.segs - 1));
    bx(g, opts.colors.main, t, t, opts.len + 0.02, 0, 0, opts.len / 2);
    if (i > 0 && i % (opts.ringEvery ?? 2) === 0) {
      bx(g, opts.colors.ring, t + 0.24, t + 0.24, opts.len * 0.3, 0, 0, opts.len * 0.3, { noShadow: true });
    }
    if (i === opts.segs - 1) {
      bx(g, opts.colors.ring, t * 0.96, t * 0.96, 0.4, 0, 0, opts.len + 0.04, { noShadow: true });
    }
    if (opts.goldSegs?.includes(i)) {
      a.royal.push(bx(g, GOLD, t + 0.5, t + 0.5, opts.len * 0.36, 0, 0, opts.len * 0.34, undefined, "metal"));
    }
    parent = g;
  }
}

function addSoldierGear(
  a: RigAssembler,
  body: THREE.Object3D,
  legFR: THREE.Object3D,
  p: {
    w: number;
    h: number;
    band: number;
    tilt: number;
    armW: number;
    armH: number;
    armD: number;
    armY: number;
  },
): void {
  const g = new THREE.Group();
  g.name = "soldier_sash";
  body.add(g);
  a.soldier.push(g);
  // tilted ring around the torso: a bandolier running from one shoulder to the opposite hip
  const ring = new THREE.Group();
  ring.rotation.z = p.tilt;
  g.add(ring);
  const halfW = p.w / 2 + 0.2;
  const halfH = p.h / 2 + 0.2;
  for (const side of [-1, 1]) {
    bx(ring, RED, 0.85, p.h + 0.4, p.band, side * halfW, 0, 0);
    bx(ring, RED_D, 0.95, p.h + 0.4, p.band * 0.2, side * (halfW + 0.05), 0, side * p.band * 0.3, { noShadow: true });
  }
  bx(ring, RED, p.w + 0.85, 0.85, p.band, 0, halfH, 0);
  bx(ring, RED, p.w + 0.85, 0.85, p.band, 0, -halfH, 0);
  // gold buckle on the flank band
  bx(ring, GOLD, 0.5, p.h * 0.26, 1.4, halfW + 0.35, 0, 0, undefined, "metal");
  bx(ring, GOLD_L, 0.3, p.h * 0.12, 0.8, halfW + 0.6, 0, 0, { noShadow: true }, "metal");

  // red armband on the right foreleg
  const arm = new THREE.Group();
  arm.name = "armband";
  arm.position.set(0, p.armY, 0);
  legFR.add(arm);
  a.soldier.push(arm);
  bx(arm, RED, p.armW, p.armH, p.armD, 0, 0, 0);
  bx(arm, RED_D, p.armW + 0.24, p.armH * 0.34, p.armD + 0.24, 0, p.armH * 0.26, 0, { noShadow: true });
  bx(arm, GOLD, p.armW + 0.3, 0.3, p.armD + 0.3, 0, -p.armH * 0.32, 0, { noShadow: true }, "metal");
}

function addRoyalGear(
  a: RigAssembler,
  body: THREE.Object3D,
  p: {
    plate: [number, number, number];
    plateX: number;
    plateY: number;
    plateZ: number;
    med: number;
    medY: number;
    medZ: number;
  },
): void {
  const g = new THREE.Group();
  g.name = "royal_regalia";
  body.add(g);
  a.royal.push(g);
  for (const side of [-1, 1]) {
    bx(g, GOLD, p.plate[0], p.plate[1], p.plate[2], side * p.plateX, p.plateY, p.plateZ, undefined, "metal");
    bx(g, GOLD_L, p.plate[0] + 0.3, 0.45, p.plate[2] * 0.78, side * p.plateX, p.plateY + p.plate[1] * 0.45, p.plateZ, { noShadow: true }, "metal");
    bx(g, GEM_B, 0.7, 0.7, 0.6, side * (p.plateX + p.plate[0] * 0.5), p.plateY, p.plateZ - p.plate[2] * 0.25, { noShadow: true });
  }
  bx(g, GOLD, p.med, p.med, 0.9, 0, p.medY, p.medZ, undefined, "metal");
  bx(g, GOLD_L, p.med + 0.5, 0.5, 0.4, 0, p.medY + p.med * 0.34, p.medZ - 0.5, { noShadow: true }, "metal");
  bx(g, GEM_R, p.med * 0.48, p.med * 0.48, 0.5, 0, p.medY, p.medZ - 0.6, { noShadow: true });
}

/* ── Rat ──────────────────────────────────────────────────────────────── */

function buildRat(coat: "ash" | "black"): Rig {
  const pal = RODENT_PALETTES[coat];
  const a = new RigAssembler();
  const BODY_Y = 12.0;
  const body = a.node("body", a.root, 0, BODY_Y, 0);

  // torso — long, low body with rounded voxel steps
  bx(body, pal.body, 9.0, 7.6, 15.0, 0, 0, 0.4);
  bx(body, pal.body, 7.6, 1.0, 12.6, 0, 4.2, 0.2);
  bx(body, pal.belly, 7.2, 1.1, 12.0, 0, -4.2, -0.2);
  bx(body, pal.dark, 6.4, 0.45, 10.4, 0, 4.75, 0.2, { noShadow: true });
  bx(body, pal.body, 8.8, 7.4, 3.0, 0, 0, -8.0);
  bx(body, pal.body, 8.4, 7.0, 3.2, 0, -0.1, 8.0);
  bx(body, pal.dark, 7.6, 0.7, 1.4, 0, 4.05, -8.2, { noShadow: true });

  // legs
  const frontLeg = (side: number, name: string) =>
    addLeg(
      a,
      name,
      body,
      side * 3.3,
      -3.6,
      -5.8,
      {
        upper: [3.2, 4.0, 3.4, 0, -1.9, 0],
        lower: [2.5, 3.7, 2.7, 0, -4.95, 0],
        paw: [2.8, 1.5, 4.0, 0, -7.6, -0.6],
      },
      { leg: pal.body, paw: pal.paw },
    );
  const backLeg = (side: number, name: string) =>
    addLeg(
      a,
      name,
      body,
      side * 3.6,
      -3.6,
      6.2,
      {
        upper: [4.0, 4.8, 4.8, 0, -2.0, -0.2],
        lower: [2.7, 4.0, 2.9, 0, -5.25, 0.3],
        paw: [2.8, 1.5, 4.0, 0, -7.6, -0.6],
      },
      { leg: pal.body, paw: pal.paw },
    );
  frontLeg(-1, "leg_front_left");
  frontLeg(1, "leg_front_right");
  backLeg(-1, "leg_back_left");
  backLeg(1, "leg_back_right");
  const fr = a.map.get("leg_front_right")!;

  // head
  const head = a.node("head", body, 0, 1.3, -9.0);
  bx(head, pal.body, 8.0, 7.2, 5.8, 0, 0, -2.8);
  bx(head, pal.belly, 6.0, 2.0, 2.0, 0, -2.5, -4.7, { noShadow: true });
  bx(head, pal.dark, 7.6, 0.7, 4.2, 0, 3.5, -2.3, { noShadow: true });
  addRoundEye(a, head, -1, -3.2, 0.85, -5.05, 1.5, 1.8, pal.body);
  addRoundEye(a, head, 1, 3.2, 0.85, -5.05, 1.5, 1.8, pal.body);
  addRoundEars(a, head, pal, { x: 3.15, y: 3.55, z: -1.1, r: 2.0, innerR: 1.35, thick: 0.9, out: 0.28, lean: 0.1 });

  // snout — pointed, tapering in three steps
  const snout = a.node("snout", head, 0, -1.35, -5.7);
  bx(snout, pal.body, 4.6, 2.4, 2.8, 0, 0.8, -1.0);
  bx(snout, pal.body, 3.4, 1.9, 1.9, 0, 0.45, -2.7);
  bx(snout, pal.belly, 2.8, 1.1, 2.0, 0, -0.65, -2.4, { noShadow: true });
  for (const side of [-1, 1]) {
    bx(snout, pal.whisker, 3.4, 0.24, 0.24, side * 3.1, 0.15, -2.3, { ry: side * 0.3, rz: side * 0.1, noShadow: true });
    bx(snout, pal.whisker, 2.8, 0.22, 0.22, side * 2.8, -0.35, -2.1, { ry: side * 0.35, rz: side * -0.08, noShadow: true });
  }
  const nose = a.node("nose", snout, 0, 0.95, -3.9);
  bx(nose, pal.nose, 1.8, 1.5, 1.3, 0, 0, -0.2);
  bx(nose, pal.pink, 0.45, 0.65, 0.4, -0.4, 0.1, -0.9, { noShadow: true });
  bx(nose, pal.pink, 0.45, 0.65, 0.4, 0.4, 0.1, -0.9, { noShadow: true });

  addCrown(a, head, 0, 3.4, -1.9, 7.8, 1.6, 5.2);

  // build block prop (child of body, shown only in BUILD)
  const prop = a.node("prop", body, 0, 0, 0);
  bx(prop, CHUNK, 3.4, 3.4, 3.4, 0, 0, 0);
  bx(prop, CHUNK_L, 3.5, 0.5, 3.5, 0, 1.5, 0, { noShadow: true });
  bx(prop, CHUNK_RIND, 3.6, 0.7, 3.6, 0, -1.5, 0, { noShadow: true });
  prop.visible = false;

  // tail — long, thin, ringed, trailing on the ground
  addTailChain(a, body, [0, -1.6, 9.8], {
    segs: 7,
    len: 3.1,
    r0: 2.2,
    r1: 0.8,
    deg: [22, 12, 4, -2, -3, -3, -3],
    colors: { main: pal.tail, ring: pal.ring },
    goldSegs: [1, 3, 5],
  });

  addSoldierGear(a, body, fr, {
    w: 8.8,
    h: 7.6,
    band: 3.2,
    tilt: 0.62,
    armW: 3.45,
    armH: 1.7,
    armD: 3.65,
    armY: -2.25,
  });
  addRoyalGear(a, body, {
    plate: [1.6, 1.4, 4.4],
    plateX: 4.75,
    plateY: 2.7,
    plateZ: -5.3,
    med: 2.4,
    medY: 1.4,
    medZ: -9.95,
  });

  a.anchor("crown", head, 0, 7.2, -1.9);
  a.anchor("head", head, 0, 1.4, -2.9);
  a.anchor("mouth", nose, 0, -0.2, -1.6);
  a.anchor("paws", body, 0, -4.6, -8.6);
  a.anchor("back", body, 0, 5.1, 0.6);

  const bowl = buildFeedBowl(2).group;
  bowl.scale.setScalar(0.56);
  bowl.position.set(2.3, 0, -20.0);
  bowl.visible = false;
  a.root.add(bowl);

  return finishRig(a, "rat", coat, 1.06, {
    dims: { bodyBaseY: BODY_Y, sleepBodyY: 6.0, deathBodyY: 5.3, bodyWidth: 9.0, bodyHeight: 7.6, noseZ: -19.2 },
    propGround: [2.6, -8.7, -13.6],
    propHold: [1.4, 1.1, -11.4],
    bowl,
    bowlPos: [2.3, 0, -20.0],
    tailAltStretch: [-0.06, 0.02, 0.04, 0.04, 0.03, 0.02, 0.0],
    tailAltWrap: [0.18, 0.06, 0.0, -0.04, -0.06, -0.06, -0.06],
    tailWrapYaw: [0.5, 0.45, 0.4, 0.32, 0.26, 0.2, 0.12],
  });
}

/* ── Mouse ────────────────────────────────────────────────────────────── */

function buildMouse(): Rig {
  const pal = RODENT_PALETTES.sand;
  const a = new RigAssembler();
  const BODY_Y = 8.9;
  const body = a.node("body", a.root, 0, BODY_Y, 0);

  // compact body with rounded steps
  bx(body, pal.body, 7.0, 6.2, 10.6, 0, 0, 0.2);
  bx(body, pal.body, 5.6, 0.9, 8.8, 0, 3.5, 0.2);
  bx(body, pal.belly, 5.4, 1.0, 8.8, 0, -3.4, -0.2);
  bx(body, pal.dark, 4.6, 0.4, 7.0, 0, 4.0, 0.2, { noShadow: true });
  bx(body, pal.body, 6.8, 6.0, 2.4, 0, 0, -5.6);
  bx(body, pal.body, 6.4, 5.6, 2.6, 0, -0.1, 5.8);

  const frontLeg = (side: number, name: string) =>
    addLeg(
      a,
      name,
      body,
      side * 2.45,
      -2.85,
      -4.1,
      {
        upper: [2.4, 2.8, 2.6, 0, -1.3, 0],
        lower: [1.9, 2.6, 2.0, 0, -3.65, 0],
        paw: [2.2, 1.1, 3.0, 0, -5.55, -0.5],
      },
      { leg: pal.body, paw: pal.paw },
    );
  const backLeg = (side: number, name: string) =>
    addLeg(
      a,
      name,
      body,
      side * 2.8,
      -2.85,
      4.4,
      {
        upper: [3.0, 3.3, 3.6, 0, -1.45, -0.15],
        lower: [2.1, 2.8, 2.2, 0, -3.85, 0.3],
        paw: [2.2, 1.1, 3.0, 0, -5.55, -0.5],
      },
      { leg: pal.body, paw: pal.paw },
    );
  frontLeg(-1, "leg_front_left");
  frontLeg(1, "leg_front_right");
  backLeg(-1, "leg_back_left");
  backLeg(1, "leg_back_right");
  const fr = a.map.get("leg_front_right")!;

  // head
  const head = a.node("head", body, 0, 1.2, -6.2);
  bx(head, pal.body, 7.0, 6.4, 5.0, 0, 0, -2.4);
  bx(head, pal.belly, 5.0, 1.9, 2.0, 0, -2.2, -4.05, { noShadow: true });
  bx(head, pal.dark, 4.6, 0.6, 3.4, 0, 3.1, -2.0, { noShadow: true });
  addRoundEye(a, head, -1, -2.9, 0.8, -4.35, 1.5, 1.9, pal.body);
  addRoundEye(a, head, 1, 2.9, 0.8, -4.35, 1.5, 1.9, pal.body);
  // big round ears
  addRoundEars(a, head, pal, { x: 2.8, y: 3.65, z: -0.9, r: 3.3, innerR: 2.2, thick: 1.0, out: 0.3, lean: 0.05 });

  // snout — small and pointed
  const snout = a.node("snout", head, 0, -1.0, -4.9);
  bx(snout, pal.body, 4.0, 2.0, 2.4, 0, 0.7, -0.9);
  bx(snout, pal.body, 2.8, 1.6, 1.7, 0, 0.35, -2.4);
  bx(snout, pal.belly, 2.4, 1.0, 1.9, 0, -0.7, -2.1, { noShadow: true });
  for (const side of [-1, 1]) {
    bx(snout, pal.whisker, 2.8, 0.2, 0.2, side * 2.5, 0.1, -1.95, { ry: side * 0.35, rz: side * 0.08, noShadow: true });
  }
  const nose = a.node("nose", snout, 0, 0.7, -3.55);
  bx(nose, pal.nose, 1.6, 1.3, 1.2, 0, 0, -0.2);

  addCrown(a, head, 0, 3.0, -1.7, 6.8, 1.4, 4.6);

  // prop
  const prop = a.node("prop", body, 0, 0, 0);
  bx(prop, CHUNK, 2.6, 2.6, 2.6, 0, 0, 0);
  bx(prop, CHUNK_L, 2.7, 0.4, 2.7, 0, 1.15, 0, { noShadow: true });
  bx(prop, CHUNK_RIND, 2.8, 0.55, 2.8, 0, -1.15, 0, { noShadow: true });
  prop.visible = false;

  // thin tail
  addTailChain(a, body, [0, -1.1, 7.2], {
    segs: 6,
    len: 2.8,
    r0: 1.5,
    r1: 0.5,
    deg: [18, 11, 3, -2, -3, -4],
    colors: { main: pal.tail, ring: pal.ring },
    goldSegs: [1, 3, 5],
  });

  addSoldierGear(a, body, fr, {
    w: 6.6,
    h: 6.2,
    band: 2.6,
    tilt: 0.6,
    armW: 2.75,
    armH: 1.3,
    armD: 2.95,
    armY: -1.55,
  });
  addRoyalGear(a, body, {
    plate: [1.3, 1.1, 3.1],
    plateX: 3.65,
    plateY: 2.0,
    plateZ: -3.9,
    med: 1.9,
    medY: 0.9,
    medZ: -7.05,
  });

  a.anchor("crown", head, 0, 6.0, -1.7);
  a.anchor("head", head, 0, 1.1, -2.5);
  a.anchor("mouth", nose, 0, -0.2, -1.4);
  a.anchor("paws", body, 0, -3.6, -5.6);
  a.anchor("back", body, 0, 4.25, 0.4);

  const bowl = buildFeedBowl(2).group;
  bowl.scale.setScalar(0.46);
  bowl.position.set(2.0, 0, -16.6);
  bowl.visible = false;
  a.root.add(bowl);

  return finishRig(a, "mouse", "sand", 1.24, {
    dims: { bodyBaseY: BODY_Y, sleepBodyY: 5.2, deathBodyY: 4.2, bodyWidth: 7.0, bodyHeight: 6.2, noseZ: -16.2 },
    propGround: [2.0, -6.9, -11.4],
    propHold: [1.2, 0.5, -8.7],
    bowl,
    bowlPos: [2.0, 0, -16.6],
    tailAltStretch: [-0.06, 0.02, 0.02, 0.02, 0.01, 0.0],
    tailAltWrap: [0.2, 0.06, -0.02, -0.04, -0.06, -0.08],
    tailWrapYaw: [0.5, 0.46, 0.4, 0.34, 0.26, 0.16],
  });
}

/* ── Cat ──────────────────────────────────────────────────────────────── */

function buildCat(coat: "ginger" | "lilac"): Rig {
  const pal = CAT_PALETTES[coat];
  const a = new RigAssembler();
  const BODY_Y = 16.5;
  const body = a.node("body", a.root, 0, BODY_Y, 0);

  // big body with rounded steps
  bx(body, pal.body, 11.6, 9.6, 18.0, 0, 0, 0.5);
  bx(body, pal.body, 9.8, 1.2, 15.0, 0, 5.3, 0.4);
  bx(body, pal.belly, 9.2, 1.3, 14.5, 0, -5.3, -0.2);
  bx(body, pal.body, 11.0, 9.4, 3.6, 0, 0, -9.6);
  bx(body, pal.body, 10.6, 9.0, 3.8, 0, -0.1, 9.7);
  // tabby stripes on the back and flanks
  for (const z of [-6.6, -3.0, 0.6, 4.2, 7.2]) {
    bx(body, pal.stripe, 10.0, 0.6, 1.6, 0, 5.7, z, { noShadow: true });
  }
  for (const side of [-1, 1]) {
    for (const z of [-3.2, 0.6, 4.6]) {
      bx(body, pal.stripe, 0.7, 5.6, 1.4, side * 5.95, 0.9, z, { noShadow: true });
    }
  }

  // legs — tall
  const frontLeg = (side: number, name: string) =>
    addLeg(
      a,
      name,
      body,
      side * 3.7,
      -4.7,
      -7.0,
      {
        upper: [4.6, 5.6, 4.8, 0, -2.6, 0],
        lower: [3.3, 5.4, 3.5, 0, -7.5, 0],
        paw: [3.6, 1.6, 4.8, 0, -11.05, -0.8],
      },
      {
        leg: pal.body,
        lower: pal.body,
        paw: pal.paw,
        bands: [{ color: pal.stripe, spec: [4.75, 1.0, 4.95, 0, -5.0, 0], noShadow: true }],
      },
    );
  const backLeg = (side: number, name: string) =>
    addLeg(
      a,
      name,
      body,
      side * 4.0,
      -4.7,
      6.8,
      {
        upper: [5.0, 6.0, 6.0, 0, -2.7, -0.2],
        lower: [3.5, 5.2, 3.9, 0, -7.7, 0.5],
        paw: [3.6, 1.6, 4.8, 0, -11.05, -0.8],
      },
      {
        leg: pal.body,
        paw: pal.paw,
        bands: [
          { color: pal.stripe, spec: [5.15, 1.2, 6.15, 0, -3.6, -0.1], noShadow: true },
          { color: pal.stripe, spec: [3.65, 0.9, 4.05, 0, -8.2, 0.3], noShadow: true },
        ],
      },
    );
  frontLeg(-1, "leg_front_left");
  frontLeg(1, "leg_front_right");
  backLeg(-1, "leg_back_left");
  backLeg(1, "leg_back_right");
  const fr = a.map.get("leg_front_right")!;

  // head — wide with a short muzzle
  const head = a.node("head", body, 0, 2.4, -11.2);
  bx(head, pal.body, 10.0, 8.6, 7.0, 0, 0, -3.4);
  bx(head, pal.body, 10.6, 3.2, 4.0, 0, -2.6, -3.1);
  bx(head, pal.belly, 6.4, 2.4, 2.2, 0, -2.8, -5.9, { noShadow: true });
  // forehead tabby "m"
  for (const x of [-2.2, 0, 2.2]) {
    bx(head, pal.stripe, 1.3, 0.5, 3.6, x, 4.45, -3.4, { noShadow: true });
  }
  addCatEye(a, head, -1, -3.45, 1.0, -6.85, pal);
  addCatEye(a, head, 1, 3.45, 1.0, -6.85, pal);

  // tall triangular ears
  for (const side of [-1, 1] as const) {
    const g = a.node(side < 0 ? "ear_left" : "ear_right", head, side * 3.3, 4.1, -1.0, 0, side * -0.22, side * -0.2);
    cone(g, pal.body, 2.9, 6.4, 0, 3.2, 0, 4, { sz: 0.62 });
    cone(g, pal.earInner, 1.7, 4.4, 0, 2.55, -0.85, 4, { sz: 0.5, noShadow: true });
  }

  // short, wide muzzle
  const snout = a.node("snout", head, 0, -1.4, -6.2);
  bx(snout, pal.belly, 6.4, 2.7, 2.6, 0, 0.2, -1.0);
  bx(snout, pal.body, 4.2, 1.9, 2.0, 0, 1.1, -1.4);
  bx(snout, pal.belly, 3.0, 1.1, 1.9, 0, -1.35, -0.85, { noShadow: true });
  for (const side of [-1, 1]) {
    bx(snout, pal.whisker, 6.8, 0.24, 0.24, side * 5.0, 0.45, -0.9, { ry: side * 0.16, rz: side * 0.05, noShadow: true });
    bx(snout, pal.whisker, 6.2, 0.22, 0.22, side * 4.7, -0.3, -0.8, { ry: side * 0.18, rz: side * -0.07, noShadow: true });
  }
  const nose = a.node("nose", snout, 0, 1.05, -2.6);
  bx(nose, pal.nose, 1.9, 1.1, 1.2, 0, 0, -0.2);
  bx(nose, pal.pink, 0.42, 0.4, 0.4, -0.42, 0.05, -0.86, { noShadow: true });
  bx(nose, pal.pink, 0.42, 0.4, 0.4, 0.42, 0.05, -0.86, { noShadow: true });

  addCrown(a, head, 0, 4.0, -2.2, 8.6, 1.7, 5.8);

  // prop
  const prop = a.node("prop", body, 0, 0, 0);
  bx(prop, CHUNK, 4.2, 4.2, 4.2, 0, 0, 0);
  bx(prop, CHUNK_L, 4.3, 0.55, 4.3, 0, 1.85, 0, { noShadow: true });
  bx(prop, CHUNK_RIND, 4.4, 0.7, 4.4, 0, -1.85, 0, { noShadow: true });
  prop.visible = false;

  // thick raised tail, ringed
  addTailChain(a, body, [0, 0.6, 12.2], {
    segs: 5,
    len: 3.0,
    r0: 3.0,
    r1: 1.9,
    deg: [-50, 6, 14, 18, 12],
    colors: { main: pal.body, ring: pal.stripe },
    ringEvery: 2,
    goldSegs: [1, 3],
  });

  addSoldierGear(a, body, fr, {
    w: 11.2,
    h: 9.4,
    band: 4.2,
    tilt: 0.6,
    armW: 5.15,
    armH: 1.9,
    armD: 5.35,
    armY: -3.0,
  });
  addRoyalGear(a, body, {
    plate: [1.8, 1.7, 5.0],
    plateX: 5.95,
    plateY: 3.1,
    plateZ: -7.6,
    med: 2.6,
    medY: 1.6,
    medZ: -11.9,
  });

  a.anchor("crown", head, 0, 8.4, -2.2);
  a.anchor("head", head, 0, 2.0, -3.5);
  a.anchor("mouth", nose, 0, -0.4, -1.5);
  a.anchor("paws", body, 0, -5.6, -10.4);
  a.anchor("back", body, 0, 6.1, 0.5);

  const bowl = buildFeedBowl(2).group;
  bowl.scale.setScalar(0.68);
  bowl.position.set(2.8, 0, -24.2);
  bowl.visible = false;
  a.root.add(bowl);

  return finishRig(a, "cat", coat, 0.98, {
    dims: { bodyBaseY: BODY_Y, sleepBodyY: 8.6, deathBodyY: 6.9, bodyWidth: 11.6, bodyHeight: 9.6, noseZ: -23.4 },
    propGround: [3.4, -12.2, -17.4],
    propHold: [1.8, -0.3, -14.0],
    bowl,
    bowlPos: [2.8, 0, -24.2],
    tailAltStretch: [-0.1, 0.02, 0.06, 0.1, 0.14],
    tailAltWrap: [0.2, 0.25, 0.35, 0.2, 0.1],
    tailWrapYaw: [0.42, 0.4, 0.34, 0.28, 0.22],
  });
}

/* ── Registry ─────────────────────────────────────────────────────────── */

export function buildRigs(): Record<CoatId, Rig> {
  return {
    ash: buildRat("ash"),
    black: buildRat("black"),
    sand: buildMouse(),
    ginger: buildCat("ginger"),
    lilac: buildCat("lilac"),
  };
}

export interface AccessoryState {
  rig: Rig;
  role: RoleId;
  crownOn: boolean;
  soldierOn: boolean;
  propOn: boolean;
  bowlOn: boolean;
  closedEyes: boolean;
}

export function applyAccessories(s: AccessoryState): void {
  const { rig } = s;
  rig.royal.forEach((o) => {
    o.visible = s.role === "king";
  });
  rig.soldier.forEach((o) => {
    o.visible = s.role === "soldier";
  });
  rig.eyesOpen.forEach((o) => {
    o.visible = !s.closedEyes;
  });
  rig.eyesClosed.forEach((o) => {
    o.visible = s.closedEyes;
  });
  rig.prop.visible = s.propOn;
  rig.bowl.visible = s.bowlOn;
}

export { mat, P };
export type { MatStyle };
