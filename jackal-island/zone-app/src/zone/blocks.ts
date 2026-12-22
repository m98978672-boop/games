import { TEX_INDEX, textureData, type TexName } from "./blockTextures";

/** How a block is drawn. Everything above WATER is a thin cut-out shape instead of a cube. */
export const KINDS = {
  AIR: 0,
  SOLID: 1,
  CUTOUT: 2,
  WATER: 3,
  PLANT: 4,
  PANE: 5,
  BOARD_Z: 6,
  BOARD_X: 7,
  VINE: 8,
  CARPET: 9,
  CAMPFIRE: 10,
  CACTUS: 11,
} as const;

interface Def {
  tex: [top: TexName, side: TexName, bottom: TexName];
  kind: number;
  /** block light level 0–15 */
  glow?: number;
  /** self-illumination 0–255 */
  emit?: number;
  /** light lost when passing through (15 = opaque) */
  att?: number;
  /** sways in the wind */
  sway?: boolean;
}
type Extra = Partial<Omit<Def, "tex" | "kind">>;

const pillar = (top: TexName, side: TexName, bottom: TexName = top, o: Extra = {}): Def => ({
  tex: [top, side, bottom],
  kind: KINDS.SOLID,
  ...o,
});
const cube = (t: TexName, o: Extra = {}) => pillar(t, t, t, o);
const thin = (kind: number, t: TexName, o: Extra = {}): Def => ({ tex: [t, t, t], kind, att: 0, ...o });
const cut = (t: TexName) => thin(KINDS.CUTOUT, t);
const plant = (t: TexName, o: Extra = {}) => thin(KINDS.PLANT, t, { sway: true, ...o });

const DEFS = {
  grass: pillar("grassTop", "grassSide", "dirt"),
  dirt: cube("dirt"),
  dead: pillar("deadTop", "deadSide", "dirt"),
  podzol: pillar("podzolTop", "podzolSide", "dirt"),
  moss: pillar("mossTop", "dirt", "dirt"),
  stone: cube("stone"),
  bedrock: cube("bedrock"),
  sand: cube("sand"),
  gravel: cube("gravel"),
  path: pillar("path", "dirt", "dirt"),
  mud: cube("mud"),
  farm: pillar("farmTop", "dirt", "dirt"),
  oreIron: cube("oreIron"),
  oreUran: cube("oreUran", { glow: 3, emit: 90 }),
  water: { tex: ["water", "water", "water"], kind: KINDS.WATER, att: 2 },
  toxic: cube("toxic", { glow: 9, emit: 190 }),

  oakLog: pillar("logTop", "oakSide"),
  birchLog: pillar("logTop", "birchSide"),
  pineLog: pillar("logTop", "pineSide"),
  deadLog: pillar("logTop", "deadSideLog"),
  oakLeaves: cube("leavesOak", { att: 2 }),
  birchLeaves: cube("leavesBirch", { att: 2 }),
  spruceLeaves: cube("leavesSpruce", { att: 2 }),
  pineLeaves: cube("leavesPine", { att: 2 }),
  redLeaves: cube("leavesRed", { att: 2 }),
  planks: cube("planks"),
  planksOld: cube("planksOld"),
  planksDark: cube("planksDark"),
  planksBlue: cube("planksBlue"),
  crate: cube("crate"),
  hay: pillar("hayTop", "haySide"),

  asphalt: pillar("asphalt", "gravel"),
  asphaltCrack: pillar("asphaltCrack", "gravel"),
  roadX: pillar("roadX", "gravel", "gravel"),
  roadZ: pillar("roadZ", "gravel", "gravel"),
  zebra: pillar("zebra", "gravel", "gravel"),
  tile: pillar("tile", "concrete"),
  railN: pillar("railN", "gravel", "gravel"),
  railM: pillar("railM", "gravel", "gravel"),
  railS: pillar("railS", "gravel", "gravel"),

  concrete: cube("concrete"),
  concreteDark: cube("concreteDark"),
  rubble: cube("rubble"),
  slab: pillar("parquet", "concrete", "whitewash"),
  panelBeige: cube("panelBeige"),
  seamBeige: pillar("concrete", "seamBeige"),
  panelWhite: cube("panelWhite"),
  seamWhite: pillar("concrete", "seamWhite"),
  panelBlue: cube("panelBlue"),
  seamBlue: pillar("concrete", "seamBlue"),
  panelOchre: cube("panelOchre"),
  seamOchre: pillar("concrete", "seamOchre"),
  brick: cube("brick"),
  brickWhite: cube("brickWhite"),
  roofTar: pillar("roofTar", "concrete", "whitewash"),
  roofSlate: cube("roofSlate"),
  roofRed: cube("roofRed"),
  roofGreen: cube("roofGreen"),
  whitewash: cube("whitewash"),
  paintGreen: cube("paintGreen"),
  paintBlue: cube("paintBlue"),
  tileWhite: cube("tileWhite"),
  tileBlue: cube("tileBlue"),
  mosaic: cube("mosaic"),
  win: pillar("concrete", "win", "concrete"),
  winBroken: cut("winBroken"),
  winLit: pillar("concrete", "winLit", "concrete", { glow: 7, emit: 215 }),
  glass: pillar("concrete", "glass", "concrete"),
  glassBroken: cut("glassBroken"),

  metal: cube("metal"),
  rust: cube("rust"),
  metalRust: cube("metalRust"),
  metalRed: cube("metalRed"),
  metalWhite: cube("metalWhite"),
  metalYellow: cube("metalYellow"),
  metalGreen: cube("metalGreen"),
  metalBlue: cube("metalBlue"),
  arch: cube("arch"),
  archRib: cut("archRib"),
  latticeGray: cut("latticeGray"),
  latticeRust: cut("latticeRust"),
  latticeYellow: cut("latticeYellow"),
  gate: cube("gate"),

  graphite: cube("graphite"),
  corium: cube("corium", { glow: 15, emit: 255 }),
  barrel: pillar("barrelTop", "barrelSide"),
  sandbag: cube("sandbag"),
  camo: cube("camo"),
  lamp: cube("lamp", { glow: 14, emit: 255 }),
  lampOff: cube("lampOff"),
  redLamp: cube("redLamp", { glow: 6, emit: 255 }),
  gold: cube("gold"),

  tallGrass: plant("tallGrass"),
  dryGrass: plant("dryGrass"),
  wheat: plant("wheat"),
  flowerRed: plant("flowerRed"),
  flowerWhite: plant("flowerWhite"),
  wormwood: plant("wormwood"),
  sunflower: plant("sunflower"),
  deadBush: plant("deadBush"),
  reed: plant("reed"),
  mushroom: plant("mushroom", { glow: 5, emit: 170 }),
  pole: plant("pole", { sway: false }),
  fence: thin(KINDS.PANE, "fence"),
  barbed: thin(KINDS.PANE, "barbed"),
  picket: thin(KINDS.PANE, "picket"),
  railing: thin(KINDS.PANE, "railing"),
  signRad: thin(KINDS.BOARD_Z, "signRad"),
  signRadX: thin(KINDS.BOARD_X, "signRad"),
  signStop: thin(KINDS.BOARD_Z, "signStop"),
  vine: thin(KINDS.VINE, "vine"),
  lily: thin(KINDS.CARPET, "lily"),
  embers: thin(KINDS.CARPET, "embers", { glow: 13, emit: 255 }),
  campfire: { tex: ["campfireFlame", "campfireSide", "logTop"], kind: KINDS.CAMPFIRE, glow: 13, emit: 180, att: 0 },
  cactus: { tex: ["cactusTop", "cactusSide", "cactusTop"], kind: KINDS.CACTUS, att: 0 },
  chest: pillar("chestTop", "chestSide", "planks"),
  crafting: pillar("craftingTop", "craftingSide", "planks"),
} satisfies Record<string, Def>;

export type BlockName = keyof typeof DEFS;
const NAMES = Object.keys(DEFS) as BlockName[];

/** Block ids by name; 0 is air. */
export const B = Object.fromEntries(NAMES.map((n, i) => [n, i + 1])) as Record<BlockName, number>;
/** Filler for the one-cell border around the world: invisible, never lets light flow through. */
export const VOID = 255;

export const KIND = new Uint8Array(256);
export const OPAQUE = new Uint8Array(256);
/** cubes and fences stop the player and bullets */
export const COLLIDE = new Uint8Array(256);
export const ATT = new Uint8Array(256);
export const GLOW = new Uint8Array(256);
export const EMIT = new Uint8Array(256);
export const SWAY = new Uint8Array(256);
/** texture layer per face: +x −x +y −y +z −z */
export const FACE = new Uint8Array(256 * 6);

ATT[VOID] = 15;
NAMES.forEach((name, i) => {
  const def: Def = DEFS[name];
  const id = i + 1;
  const solid = def.kind === KINDS.SOLID;
  KIND[id] = def.kind;
  OPAQUE[id] = solid ? 1 : 0;
  COLLIDE[id] = solid || def.kind === KINDS.CUTOUT || def.kind === KINDS.PANE || def.kind === KINDS.CAMPFIRE || def.kind === KINDS.CACTUS ? 1 : 0;
  ATT[id] = def.att ?? 15;
  GLOW[id] = def.glow ?? 0;
  EMIT[id] = def.emit ?? 0;
  SWAY[id] = def.sway ? 1 : 0;
  const [top, side, bottom] = def.tex.map((t) => TEX_INDEX[t]);
  FACE.set([side, side, top, bottom, side, side], id * 6);
});

/** Average colour of the block seen from above, 0–255 per channel. */
export function blockColor(id: number): [number, number, number] {
  return textureData().average[FACE[id * 6 + 2]] ?? [128, 128, 128];
}

export function blockHex(id: number) {
  const [r, g, b] = textureData().average[FACE[id * 6]] ?? [128, 128, 128];
  return `#${((Math.round(r) << 16) | (Math.round(g) << 8) | Math.round(b)).toString(16).padStart(6, "0")}`;
}
