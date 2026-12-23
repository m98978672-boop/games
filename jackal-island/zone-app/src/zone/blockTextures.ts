import { mulberry32 } from "@/game/textures";

/** 16×16 painter; y = 0 is the top row. Returns a hex colour, or "" for a transparent pixel. */
type Painter = (x: number, y: number, r: () => number) => string;

const pick = (l: readonly string[], r: number) => l[(r * l.length) | 0];
const hash = (n: number) => {
  const s = Math.sin(n * 12.9898 + 4.1) * 43758.5453;
  return s - Math.floor(s);
};

export function shade(hex: string, k: number) {
  const n = parseInt(hex.slice(1), 16);
  const c = (v: number) => Math.max(0, Math.min(255, Math.round(v * k)));
  return `#${((c(n >> 16) << 16) | (c((n >> 8) & 255) << 8) | c(n & 255)).toString(16).padStart(6, "0")}`;
}

const GRASS = ["#668b37", "#6f953c", "#5e8132", "#779d42", "#587a2e"];
const DIRT = ["#7d5a3e", "#715036", "#8a6545", "#674930", "#80603f"];
const DEAD = ["#9a8c4e", "#a59759", "#8d8045", "#ae9f62", "#82753e"];
const PODZOL = ["#7a4a22", "#8a5426", "#6c4120", "#95602c", "#5f3a1c"];
const GRAVEL = ["#8a8580", "#77726d", "#9b9690", "#6a6560", "#847a70"];
const RUST = ["#7a4526", "#8c5230", "#6a3a20", "#9c6238", "#5b3320"];

const speck =
  (...l: string[]): Painter =>
  (_x, _y, r) =>
    pick(l, r());
const tone =
  (hex: string, s = 0.06): Painter =>
  (_x, _y, r) =>
    shade(hex, 1 - s + r() * 2 * s);
/** paints `line` wherever `at` is true, otherwise falls back to the base painter */
const lined =
  (base: Painter, line: string, at: (x: number, y: number) => boolean): Painter =>
  (x, y, r) =>
    at(x, y) ? shade(line, 0.94 + r() * 0.12) : base(x, y, r);

const sideOf =
  (top: string[], soil: string[]): Painter =>
  (x, y, r) =>
    y < 3 + (hash(x) > 0.5 ? 1 : 0) + (hash(x + 40) > 0.75 ? 1 : 0) ? pick(top, r()) : pick(soil, r());
const leaves = (a: string) => speck(a, shade(a, 0.86), shade(a, 1.14), shade(a, 0.66), a);
const bark =
  (hex: string): Painter =>
  (x, _y, r) =>
    shade(hex, (hash(x * 3.3) < 0.3 ? 0.68 : 0.92) + r() * 0.16);
const boards =
  (hex: string): Painter =>
  (x, y, r) => {
    if (y % 4 === 3) return shade(hex, 0.66);
    if (x === ((y >> 2) * 5 + 3) % 16) return shade(hex, 0.74);
    return shade(hex, 0.93 + r() * 0.14);
  };
const bricks =
  (hex: string, mortar: string): Painter =>
  (x, y, r) =>
    y % 4 === 3 || (x + ((y >> 2) % 2) * 4) % 8 === 7 ? mortar : shade(hex, 0.87 + r() * 0.22);
const corrugated =
  (hex: string): Painter =>
  (x, _y, r) =>
    shade(hex, (x % 4 === 0 ? 0.76 : x % 4 === 2 ? 1.08 : 0.95) + r() * 0.05);
const tiles =
  (hex: string, joint: string, n = 4): Painter =>
  (x, y, r) =>
    x % n === n - 1 || y % n === n - 1 ? joint : shade(hex, 0.95 + r() * 0.08);
/** concrete panel with vertical rain streaks */
const panel =
  (hex: string): Painter =>
  (x, _y, r) =>
    shade(hex, (hash(x * 7.7) > 0.84 ? 0.87 : 0.97) + r() * 0.05);
const seam = (hex: string) => lined(panel(hex), shade(hex, 0.6), (_x, y) => y === 0);
/** paint flaking off rusty steel */
const flaking =
  (hex: string, amount = 0.3): Painter =>
  (x, y, r) =>
    hash((x >> 1) * 7.3 + (y >> 1) * 13.1) < amount ? pick(RUST, r()) : shade(hex, 0.92 + r() * 0.14);

const windowed =
  (glass: Painter, frame = "#dedacd"): Painter =>
  (x, y, r) => {
    if (x === 0 || y === 0 || x === 15 || y === 15) return "#7d7a71";
    if (x === 1 || y === 1 || x === 14 || y === 14 || x === 8 || (y === 5 && x > 8)) return shade(frame, 0.88 + r() * 0.14);
    return glass(x, y, r);
  };
const storefront =
  (glass: Painter): Painter =>
  (x, y, r) =>
    x === 0 || y === 0 || x === 15 || y === 15 ? shade("#8b8f8d", 0.9 + r() * 0.15) : glass(x, y, r);
const darkGlass: Painter = (x, y, r) => shade((x + y) % 11 < 2 ? "#6c8493" : "#33444f", 0.92 + r() * 0.14);
const shards: Painter = (x, y) => {
  const edge = Math.min(x - 1, 14 - x, y - 1, 14 - y);
  return hash(x * 3.1 + 17) * 5 > edge * 1.7 && hash(y * 5.7 + x) > 0.3 ? "#57707f" : "";
};

/** thin steel truss; everything between the bars is transparent */
const lattice =
  (hex: string): Painter =>
  (x, y, r) =>
    x === 0 || y === 0 || x === 15 || y === 15 || x === y || x + y === 15 || x === y + 1 || x + y === 14
      ? shade(hex, 0.86 + r() * 0.26)
      : "";

const trefoil = (x: number, y: number, cx: number, cy: number, size: number) => {
  const dx = x - cx;
  const dy = y - cy;
  const d = Math.hypot(dx, dy);
  if (d < size * 0.24) return true;
  if (d < size * 0.36 || d > size) return false;
  const a = ((Math.atan2(dy, dx) * 180) / Math.PI + 360) % 360;
  return [90, 210, 330].some((c) => Math.abs(((a - c + 540) % 360) - 180) < 31);
};

const asphalt = tone("#4f5053", 0.07);
const gravel = speck(...GRAVEL);
const sleeper: Painter = (x, y, r) => (x % 8 < 4 ? shade("#5a4228", 0.86 + r() * 0.22) : gravel(x, y, r));
const stone = speck("#7d7d7d", "#868686", "#737373", "#818181");

/** a tuft of thin vertical blades */
const blades =
  (cols: string[], min: number, max: number, gap = 0.2): Painter =>
  (x, y, r) =>
    15 - y < min + hash(x * 5.3) * (max - min) && hash(x * 2.1 + 3) > gap ? shade(pick(cols, r()), 0.78 + (15 - y) / 34) : "";
const flower =
  (petal: string, heart: string): Painter =>
  (x, y, r) => {
    const d = Math.hypot(x - 7.5, y - 5);
    if (d < 1.2) return heart;
    if (d < 3) return shade(petal, 0.9 + r() * 0.2);
    if ((x === 7 || x === 8) && y > 6) return "#4c7a2c";
    return y > 10 && Math.abs(Math.abs(x - 7.5) - (15 - y)) < 1 ? "#5d8f36" : "";
  };

export const PAINT = {
  // ground
  grassTop: speck(...GRASS),
  grassSide: sideOf(GRASS, DIRT),
  dirt: speck(...DIRT),
  deadTop: speck(...DEAD),
  deadSide: sideOf(DEAD, DIRT),
  podzolTop: speck(...PODZOL),
  podzolSide: sideOf(PODZOL, DIRT),
  mossTop: speck("#56702f", "#4d672a", "#627c36", "#465e26"),
  stone,
  bedrock: speck("#3a3a3a", "#555555", "#2b2b2b", "#6a6a6a"),
  sand: tone("#cfc08a", 0.05),
  gravel,
  path: speck("#9a8058", "#8c734d", "#a58b62", "#806845"),
  mud: speck("#5a4a35", "#51422f", "#64523b", "#483a29"),
  farmTop: (_x, y, r) => shade(y % 4 < 2 ? "#6f4d30" : "#523723", 0.9 + r() * 0.17),
  oreIron: (x, y, r) => (hash((x >> 1) * 5.1 + (y >> 1) * 9.7) > 0.8 ? shade("#d8a07a", 0.9 + r() * 0.2) : stone(x, y, r)),
  oreUran: (x, y, r) => (hash((x >> 1) * 5.1 + (y >> 1) * 9.7) > 0.78 ? shade("#7dff4a", 0.85 + r() * 0.2) : stone(x, y, r)),
  water: tone("#3f6f86", 0.12),
  toxic: speck("#7dff4a", "#58e032", "#a6ff6e", "#43b526"),

  // wood
  logTop: (x, y, r) => {
    const d = Math.max(Math.abs(x - 7.5), Math.abs(y - 7.5));
    if (d > 6.5) return "#5e4423";
    return Math.floor(d) % 2 === 0 ? shade("#b8945f", 0.95 + r() * 0.1) : "#94734a";
  },
  oakSide: bark("#6b4f2a"),
  birchSide: (x, y, r) =>
    y % 5 === 2 && hash(y * 3 + (x >> 2)) > 0.55 ? "#2c2a26" : shade("#dcd8cb", 0.92 + r() * 0.1),
  pineSide: bark("#8a5a36"),
  deadSideLog: bark("#756a5c"),
  leavesOak: leaves("#4a7a2b"),
  leavesBirch: leaves("#7d9a3a"),
  leavesSpruce: leaves("#33562f"),
  leavesPine: leaves("#42693a"),
  leavesRed: leaves("#b0521d"),
  planks: boards("#b08d58"),
  planksOld: boards("#8b7a60"),
  planksDark: boards("#5c4730"),
  planksBlue: boards("#5d93a6"),
  crate: (x, y, r) =>
    x < 2 || y < 2 || x > 13 || y > 13 || Math.abs(x - y) < 1.5 ? shade("#7a5c34", 0.9 + r() * 0.16) : boards("#a88450")(x, y, r),
  hayTop: speck("#d9b43a", "#cfa82f", "#e2c04a", "#c79d2a"),
  haySide: (x, y, r) => (y === 3 || y === 12 ? "#9b3a1f" : shade(x % 3 === 0 ? "#b8901e" : "#d9b43a", 0.94 + r() * 0.12)),

  // roads
  asphalt,
  asphaltCrack: (x, y, r) =>
    Math.abs(y - 8 - 3 * Math.sin(x * 0.7)) < 0.75 || (y > 6 && Math.abs(x - 5 - 2 * Math.sin(y * 0.9)) < 0.7)
      ? r() > 0.4
        ? "#2b2c2e"
        : "#57682f"
      : asphalt(x, y, r),
  roadX: (x, y, r) => (y >= 6 && y <= 9 && r() > 0.16 ? shade("#d8d5c8", 0.84 + r() * 0.16) : asphalt(x, y, r)),
  roadZ: (x, y, r) => (x >= 6 && x <= 9 && r() > 0.16 ? shade("#d8d5c8", 0.84 + r() * 0.16) : asphalt(x, y, r)),
  zebra: (x, y, r) => (r() > 0.13 ? shade("#d6d3c7", 0.86 + r() * 0.14) : asphalt(x, y, r)),
  tile: tiles("#a8a59c", "#85837c", 8),
  railN: (x, y, r) => (y >= 10 && y <= 12 ? (y === 10 ? "#c3c7ca" : "#7d6a5c") : y < 3 ? gravel(x, y, r) : sleeper(x, y, r)),
  railM: sleeper,
  railS: (x, y, r) => (y >= 3 && y <= 5 ? (y === 3 ? "#c3c7ca" : "#7d6a5c") : y > 12 ? gravel(x, y, r) : sleeper(x, y, r)),

  // masonry
  concrete: tone("#a3a19a", 0.045),
  concreteDark: tone("#77766f", 0.07),
  rubble: (x, y, r) => pick(["#8f8d86", "#6d6b65", "#a6a49c", "#7e4a36", "#55534e"], hash((x >> 1) * 3.7 + (y >> 1) * 8.9) * 0.8 + r() * 0.2),
  panelBeige: panel("#b9b09a"),
  seamBeige: seam("#b9b09a"),
  panelWhite: panel("#d3d1c8"),
  seamWhite: seam("#d3d1c8"),
  panelBlue: panel("#8fa5b0"),
  seamBlue: seam("#8fa5b0"),
  panelOchre: panel("#c0995f"),
  seamOchre: seam("#c0995f"),
  brick: bricks("#94523c", "#b5aa9a"),
  brickWhite: bricks("#c9c4b6", "#9b978c"),
  roofTar: speck("#3a3a3c", "#424245", "#343436", "#4a4a4a"),
  roofSlate: corrugated("#808b91"),
  roofRed: corrugated("#8c4232"),
  roofGreen: corrugated("#4f7f6c"),
  whitewash: tone("#cbc6b6", 0.05),
  paintGreen: lined(tone("#7f9f88", 0.05), "#54655a", (_x, y) => y === 0),
  paintBlue: lined(tone("#7698a8", 0.05), "#4b6470", (_x, y) => y === 0),
  parquet: (x, y, r) => shade("#8a6238", (((x >> 2) + (y >> 2)) % 2 ? 0.98 : 0.84) + r() * 0.08),
  tileWhite: tiles("#e2e5e0", "#b3b7b3"),
  tileBlue: tiles("#4f9db8", "#3b7d95"),
  mosaic: (x, y, r) =>
    shade(["#c2432f", "#e0b03a", "#2f7ea0", "#e9e1cc"][(Math.hypot(x - 8, y - 18) >> 1) % 4], 0.82 + r() * 0.3),
  win: windowed(darkGlass),
  winBroken: windowed(shards),
  winLit: windowed((x, _y, r) => shade(x < 4 || x > 11 ? "#c9743a" : "#ffd77a", 0.9 + r() * 0.12)),
  glass: storefront(darkGlass),
  glassBroken: storefront(shards),

  // steel
  metal: corrugated("#a9b0b3"),
  rust: speck(...RUST),
  metalRust: flaking("#a39a8c", 0.5),
  metalRed: flaking("#b5372b", 0.12),
  metalWhite: flaking("#e0ded5", 0.1),
  metalYellow: flaking("#d9a520", 0.22),
  metalGreen: flaking("#5d7a48", 0.16),
  metalBlue: flaking("#41708f", 0.18),
  arch: lined(tone("#cdd2d5", 0.03), "#98a0a5", (x, y) => x === 0 || y === 0),
  archRib: lattice("#8c959b"),
  latticeGray: lattice("#8b9296"),
  latticeRust: lattice("#8f5a38"),
  latticeYellow: lattice("#d2a12a"),
  gate: (_x, y, r) => shade("#64705e", (y % 4 === 0 ? 0.68 : 0.94) + r() * 0.08),

  // reactor & military
  graphite: speck("#232427", "#2c2d31", "#1b1c1f", "#37383d"),
  corium: (_x, _y, r) => (r() > 0.42 ? pick(["#ffb02a", "#ff7a18", "#ffe07a"], r()) : pick(["#5a2a10", "#3a1c0c", "#803a12"], r())),
  barrelSide: (x, y, r) => {
    if (y % 5 === 0) return "#8e6d12";
    if (trefoil(x, y, 7.5, 7.5, 5)) return "#1c1a12";
    return hash(x * 2.7 + y * 6.1) > 0.9 ? pick(RUST, r()) : shade("#e3b51d", 0.92 + r() * 0.12);
  },
  barrelTop: (x, y, r) => (Math.hypot(x - 7.5, y - 7.5) > 6.6 ? "#8e6d12" : shade("#c49a18", 0.92 + r() * 0.12)),
  sandbag: (x, y, r) =>
    y % 5 === 4 || (x + (((y / 5) | 0) % 2) * 4) % 8 === 7 ? "#7d6c47" : shade("#b09b6b", 0.92 + r() * 0.14),
  camo: (x, y, r) =>
    shade(pick(["#55603a", "#46512f", "#6b6a45", "#3b4429"], hash((x >> 2) * 3.1 + (y >> 2) * 11.7)), 0.94 + r() * 0.12),
  lamp: (x, y, r) => (x < 2 || y < 2 || x > 13 || y > 13 ? "#6b5b3a" : shade("#ffe6a6", 0.92 + r() * 0.12)),
  lampOff: (x, y, r) => (x < 2 || y < 2 || x > 13 || y > 13 ? "#55503f" : shade("#8d8a7c", 0.9 + r() * 0.14)),
  redLamp: tone("#ff4030", 0.05),
  gold: tone("#e0b040", 0.08),

  // cut-out plants and panes
  tallGrass: blades(GRASS, 4, 15),
  dryGrass: blades(DEAD, 3, 13, 0.3),
  wheat: (x, y, r) => {
    const up = 15 - y;
    const h = 11 + hash(x * 3.9) * 4;
    if (up >= h || (x % 3 === 2 && hash(x + y) > 0.35)) return "";
    return up > h - 5 ? shade("#dcb74c", 0.85 + r() * 0.3) : shade("#b59a45", 0.8 + r() * 0.2);
  },
  flowerRed: flower("#d3402f", "#f2d04a"),
  flowerWhite: flower("#f0eee4", "#f0b92e"),
  wormwood: (x, y, r) =>
    hash(x * 4.4) > 0.3 && 15 - y < 6 + hash(x * 1.9) * 9 && r() > 0.22
      ? y < 6
        ? shade("#c2ba62", 0.9 + r() * 0.2)
        : shade("#8fa184", 0.82 + r() * 0.3)
      : "",
  sunflower: (x, y, r) => {
    const d = Math.hypot(x - 7.5, y - 4.5);
    if (d < 2) return shade("#5a3a1c", 0.9 + r() * 0.2);
    if (d < 4.3) return shade("#f0b81f", 0.88 + r() * 0.2);
    if ((x === 7 || x === 8) && y > 7) return "#55802f";
    return y > 9 && y < 12 && Math.abs(x - 7.5) < 4 ? "#67963a" : "";
  },
  deadBush: (x, y, r) =>
    [
      [8, 15, 3, 3],
      [8, 15, 13, 2],
      [8, 12, 8, 1],
      [6, 9, 1, 8],
      [10, 9, 15, 8],
    ].some(([ax, ay, bx, by]) => {
      const t = Math.max(0, Math.min(1, ((x - ax) * (bx - ax) + (y - ay) * (by - ay)) / ((bx - ax) ** 2 + (by - ay) ** 2)));
      return Math.hypot(x - ax - t * (bx - ax), y - ay - t * (by - ay)) < 0.7;
    })
      ? shade("#7a5a38", 0.85 + r() * 0.3)
      : "",
  reed: (x, y, r) => {
    const stem = [3, 7, 12].indexOf(x) >= 0 || [4, 8, 13].indexOf(x) >= 0;
    if (!stem) return x % 5 === 0 && y > 8 ? "#6f8a3c" : "";
    return y < 5 + (x % 3) ? shade("#6b4526", 0.9 + r() * 0.2) : x % 4 === 3 ? shade("#7c9444", 0.86 + r() * 0.2) : "";
  },
  mushroom: (x, y, r) => {
    if (y >= 8 && y <= 11 && Math.hypot((x - 7.5) * 0.75, y - 11.5) < 3.6) return shade("#8affc0", 0.84 + r() * 0.2);
    return (x === 7 || x === 8) && y > 11 ? "#d8f5e2" : "";
  },
  pole: (x) => (x === 7 || x === 8 ? "#71746f" : ""),
  vine: (x, y, r) => (hash(x * 2.3 + (y >> 2)) > 0.26 && r() > 0.24 ? shade("#4f702d", 0.72 + r() * 0.5) : ""),
  fence: (x, y) => (x === 0 || y === 0 || y === 15 ? "#83888b" : (x + y) % 4 === 0 || (x - y + 64) % 4 === 0 ? "#9ea3a6" : ""),
  barbed: (x, y) => {
    const row = [4, 9, 14].indexOf(y);
    if (row >= 0 || x === 0) return "#8b8f92";
    return x % 5 === 2 && (y % 5 === 0 || y % 5 === 3) && y > 2 ? "#b4b8ba" : "";
  },
  picket: (x, y, r) => {
    if (x % 4 === 3) return y === 5 || y === 11 ? "#6c5d46" : "";
    return y < (x % 4 === 1 ? 1 : 2) ? "" : shade("#8f7f63", 0.84 + r() * 0.24);
  },
  railing: (x, y) => (y < 2 || y > 13 ? "#66727a" : x % 4 === 1 ? "#75828a" : ""),
  signRad: (x, y) => {
    const dx = Math.abs(x - 7.5);
    const half = (y + 0.5) * 0.52;
    if (y > 13 || dx > half + 0.6) return dx < 1 ? "#71746f" : "";
    if (dx > half - 0.8 || y === 13) return "#1c1a12";
    return trefoil(x, y, 7.5, 8.9, 3.8) ? "#1c1a12" : "#f5c71e";
  },
  signStop: (x, y) => {
    const d = Math.hypot(x - 7.5, y - 6.5);
    if (d > 6.8) return Math.abs(x - 7.5) < 1 ? "#71746f" : "";
    return d > 6 || (Math.abs(y - 6.5) < 1.6 && Math.abs(x - 7.5) < 4.6) ? "#f0eee6" : "#c8281e";
  },
  lily: (x, y, r) => (Math.hypot(x - 7.5, y - 7.5) < 6 && !(x > 7 && Math.abs(y - 8) < (x - 7) * 0.5) ? shade("#4f8a35", 0.88 + r() * 0.2) : ""),
  embers: (x, y, r) => (Math.hypot(x - 7.5, y - 7.5) < 6 ? (r() > 0.45 ? pick(["#ffb02a", "#ff7a18", "#ffe07a"], r()) : "#33261c") : ""),

  // survival props: hand-painted pixels rather than a flat coloured cube
  campfireTop: (x, y, r) => {
    // вид сверху: кольцо углей, поленья крест-накрест, сердцевина
    const d = Math.hypot(x - 7.5, y - 7.5);
    if (d > 7) return "#4b3522";
    const cross = Math.abs(x - y) < 2 || Math.abs(x + y - 15) < 2;
    if (d < 3.1) return r() > 0.3 ? pick(["#ffd23a", "#ff8a1e", "#fff0a8"], r()) : "#f0641c";
    if (cross && d < 7) return r() > 0.35 ? "#73502d" : "#5b3b24";
    return r() > 0.5 ? "#4a3122" : "#2e241d";
  },
  campfireSide: (x, y, r) => {
    // сбоку: кора с рябью и обугленная кромка сверху
    if (y > 12) return r() > 0.4 ? "#241a13" : "#171310";
    if (y % 4 === 0) return "#2e2117"; // трещины
    if (x % 5 === 0) return "#3a2a1e"; // боковые швы
    return r() > 0.5 ? "#5b3b24" : "#4a3122";
  },
  campfireFlame: (x, y, r) => {
    // конус пламени: золотое ядро у основания, алая кромка, искры у верха
    const width = 1.2 + (15 - y) * 0.3;
    const off = Math.abs(x - 7.5);
    if (off > width || y < 1) return "";
    const coreW = 1.7 - y * 0.08; // ядро сужается кверху
    if (off < coreW && y > 3) return r() > 0.3 ? "#ffe27a" : "#fff6c8";
    if (off > width - 1.4) return pick(["#e04a12", "#c93a10", "#ff6a18"], r()); // кромка
    if (y > 9 && r() > 0.68) return "#ffd23a"; // отлетевшие искры
    return pick(["#ff8a1e", "#ffb02a", "#f0641c", "#ffd23a"], r());
  },
  cactusSide: (x, y, r) => {
    const ridge = x % 4 === 0 ? 0.68 : x % 4 === 2 ? 1.12 : 0.9;
    if (hash(x * 4.7 + y * 9.1) > 0.91) return "#d4d59a";
    return shade("#4f8a3c", ridge + r() * 0.12);
  },
  cactusTop: (x, y, r) => {
    const d = Math.max(Math.abs(x - 7.5), Math.abs(y - 7.5));
    return d > 6 ? "#37652d" : d > 3 ? shade("#6a9e45", 0.9 + r() * 0.15) : shade("#8db85a", 0.9 + r() * 0.15);
  },
  chestTop: (x, y, r) => {
    if (x < 2 || x > 13 || y < 2 || y > 13) return "#4b3524";
    if (x === 7 || x === 8 || y === 7 || y === 8) return "#77776d";
    return boards("#9a7040")(x, y, r);
  },
  chestSide: (x, y, r) => {
    if (x < 2 || x > 13 || y < 2 || y > 13 || x === 7 || x === 8) return "#55574f";
    if (x >= 6 && x <= 9 && y >= 6 && y <= 10) return y === 6 ? "#d0b45a" : "#77776d";
    return boards("#9a7040")(x, y, r);
  },
  craftingTop: (x, y, r) => {
    if (x % 5 === 0 || y % 5 === 0) return "#6b4b2c";
    return boards("#b08d58")(x, y, r);
  },
  craftingSide: (x, y, r) => {
    if (y < 3 || y > 12) return "#6b4b2c";
    if ((x >= 3 && x <= 5 && y >= 5 && y <= 10) || (x >= 10 && x <= 12 && y >= 4 && y <= 8)) return "#a9adb0";
    return boards("#9a7848")(x, y, r);
  },
  // Inventory-only food icons; appended so existing block texture IDs stay stable.
  cannedFood: (x, y, r) => {
    if (x < 3 || x > 12 || y < 2 || y > 13) return shade("#b8bec2", 0.9 + r() * 0.15);
    if (x === 3 || x === 12 || y === 2 || y === 13) return "#666d70";
    if (y >= 6 && y <= 10) return y === 6 || y === 10 ? "#d7c27a" : pick(["#a83b32", "#c44b38"], r());
    return shade("#d5d9d8", 0.92 + r() * 0.12);
  },
  cookedFood: (x, y, r) => {
    const d = Math.hypot((x - 7.5) * 0.8, y - 8);
    if (d > 6) return "";
    if (d < 2.2) return pick(["#f0c27a", "#d99a52", "#fff0b0"], r());
    return pick(["#6b3d24", "#8b4e28", "#a96832"], r());
  },
} satisfies Record<string, Painter>;

export type TexName = keyof typeof PAINT;
export const TEX_NAMES = Object.keys(PAINT) as TexName[];
export const TEX_INDEX = Object.fromEntries(TEX_NAMES.map((n, i) => [n, i])) as Record<TexName, number>;

let cache: { data: Uint8Array<ArrayBuffer>; average: [number, number, number][] } | null = null;

/** RGBA pixels of every layer (bottom row first, ready for a texture array) plus average colours. */
export function textureData() {
  if (cache) return cache;
  const data = new Uint8Array(16 * 16 * 4 * TEX_NAMES.length);
  const average: [number, number, number][] = [];
  TEX_NAMES.forEach((name, layer) => {
    const r = mulberry32(layer * 977 + 13);
    const sum = [0, 0, 0, 0];
    for (let y = 0; y < 16; y++) {
      for (let x = 0; x < 16; x++) {
        const c = (PAINT[name] as Painter)(x, y, r);
        if (!c) continue;
        const n = parseInt(c.slice(1), 16);
        const o = (layer * 256 + (15 - y) * 16 + x) * 4;
        data[o] = n >> 16;
        data[o + 1] = (n >> 8) & 255;
        data[o + 2] = n & 255;
        data[o + 3] = 255;
        sum[0] += n >> 16;
        sum[1] += (n >> 8) & 255;
        sum[2] += n & 255;
        sum[3]++;
      }
    }
    const k = 1 / Math.max(1, sum[3]);
    const avg: [number, number, number] = [sum[0] * k, sum[1] * k, sum[2] * k];
    average.push(avg);
    // transparent texels carry the average colour, so mip levels don't get dark fringes
    for (let o = layer * 1024; o < (layer + 1) * 1024; o += 4) {
      if (!data[o + 3]) {
        data[o] = avg[0];
        data[o + 1] = avg[1];
        data[o + 2] = avg[2];
      }
    }
  });
  cache = { data, average };
  return cache;
}

/** Any block texture as a data URL, used for inventory-style icons in the HUD. */
export function textureIcon(name: TexName) {
  const { data } = textureData();
  const canvas = document.createElement("canvas");
  canvas.width = canvas.height = 16;
  const g = canvas.getContext("2d")!;
  const img = g.createImageData(16, 16);
  const layer = TEX_INDEX[name];
  for (let y = 0; y < 16; y++) {
    const from = (layer * 256 + (15 - y) * 16) * 4;
    img.data.set(data.subarray(from, from + 64), y * 64);
  }
  g.putImageData(img, 0, 0);
  return canvas.toDataURL();
}
