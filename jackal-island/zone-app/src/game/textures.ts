import * as THREE from "three";

export function mulberry32(seed: number) {
  let a = seed >>> 0;
  return () => {
    a = (a + 0x6d2b79f5) >>> 0;
    let t = a;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

type Painter = (x: number, y: number, rnd: () => number) => string;

export function pixelCanvas(size: number, painter: Painter, seed = 1) {
  const canvas = document.createElement("canvas");
  canvas.width = size;
  canvas.height = size;
  const g = canvas.getContext("2d")!;
  const rnd = mulberry32(seed);
  for (let y = 0; y < size; y++) {
    for (let x = 0; x < size; x++) {
      g.fillStyle = painter(x, y, rnd);
      g.fillRect(x, y, 1, 1);
    }
  }
  return canvas;
}

export function canvasTexture(canvas: HTMLCanvasElement, srgb = true) {
  const t = new THREE.CanvasTexture(canvas);
  t.magFilter = THREE.NearestFilter;
  t.minFilter = THREE.NearestMipmapLinearFilter;
  t.wrapS = THREE.RepeatWrapping;
  t.wrapT = THREE.RepeatWrapping;
  t.colorSpace = srgb ? THREE.SRGBColorSpace : THREE.NoColorSpace;
  t.anisotropy = 4;
  return t;
}

const pick = (list: string[], r: number) => list[Math.floor(r * list.length) % list.length];

/** Grayscale grain multiplied with vertex colours so every voxel pixel gets its own shade. */
export function grainTexture() {
  return canvasTexture(
    pixelCanvas(
      16,
      (_x, _y, rnd) => {
        const v = Math.round(218 + rnd() * 37);
        return `rgb(${v},${v},${v})`;
      },
      7,
    ),
    false,
  );
}

const GRASS = ["#5f9f35", "#69ab3b", "#579331", "#72b544", "#528a2e"];
const DIRT = ["#866043", "#79553a", "#966f4e", "#6e4c33", "#8a6446"];
const STONE = ["#808080", "#898989", "#767676", "#848484"];

export type BlockTextures = ReturnType<typeof blockTextures>;

export function blockTextures() {
  const tex = (p: Painter, seed: number) => canvasTexture(pixelCanvas(16, p, seed));

  const grassTop = tex((_x, _y, r) => pick(GRASS, r()), 2);
  const dirt = tex((_x, _y, r) => (r() > 0.95 ? "#9a9a92" : pick(DIRT, r())), 3);
  const grassSide = tex((x, y, r) => {
    const fringe = 3 + ((x * 7) % 3 === 0 ? 1 : 0) + ((x * 5) % 7 === 0 ? 1 : 0);
    return y < fringe ? pick(GRASS, r()) : pick(DIRT, r());
  }, 4);
  const stone = tex((_x, _y, r) => pick(STONE, r()), 5);
  const bricks = tex((x, y, r) => {
    const row = Math.floor(y / 8);
    const mortar = y % 8 === 7 || (row === 0 ? x === 15 : x === 7);
    if (mortar) return "#5d5d5d";
    if (y % 8 === 0) return "#9a9a9a";
    return pick(STONE, r());
  }, 6);
  const smooth = tex((x, y, r) => {
    if (x === 0 || y === 0 || x === 15 || y === 15) return "#8c8c8c";
    return pick(["#a3a3a3", "#9e9e9e", "#a8a8a8"], r());
  }, 8);
  const planks = tex((x, y, r) => {
    const board = Math.floor(y / 4);
    if (y % 4 === 3) return "#7d5e36";
    if (x === (board * 5 + 3) % 16) return "#8a693d";
    return pick(["#b8945f", "#ae8a56", "#c09b66", "#b28d58"], r());
  }, 9);
  const logSide = tex((x, _y, r) => {
    if (x % 4 === 0) return "#4b3519";
    return pick(["#6b4f2a", "#5e4423", "#735630"], r());
  }, 10);
  const logTop = tex((x, y, r) => {
    const d = Math.max(Math.abs(x - 7.5), Math.abs(y - 7.5));
    if (d > 6.5) return "#5e4423";
    return Math.floor(d) % 2 === 0 ? pick(["#b8945f", "#ae8a56"], r()) : "#94734a";
  }, 11);
  const leaves = tex((_x, _y, r) => pick(["#3f7a28", "#356a22", "#4a8a30", "#2c571c", "#3f7a28"], r()), 12);
  const quartz = tex((x, y, r) => {
    if (y === 0 || y === 15 || x === 0 || x === 15) return "#cfc9be";
    if (y === 3 || y === 12) return "#dcd6cc";
    return pick(["#ebe6dd", "#e6e0d6", "#efeae2"], r());
  }, 13);
  const craftTop = tex((x, y, r) => {
    if (x === 0 || y === 0 || x === 15 || y === 15) return "#5a3d1f";
    const inGrid = x >= 2 && x <= 13 && y >= 2 && y <= 13;
    if (inGrid && ((x - 2) % 4 === 3 || (y - 2) % 4 === 3)) return "#6e4b27";
    return pick(["#c09b66", "#b28d58"], r());
  }, 14);
  const craftSide = tex((x, y, r) => {
    if (y < 3) return pick(["#b8945f", "#ae8a56"], r());
    if (y === 3) return "#5a3d1f";
    // saw and hammer silhouettes
    if (x >= 2 && x <= 6 && y >= 6 && y <= 8) return "#b9bec4";
    if (x === 4 && y >= 9 && y <= 13) return "#5a3d1f";
    if (x >= 9 && x <= 13 && y === 6) return "#8d939b";
    if (x === 11 && y >= 7 && y <= 13) return "#5a3d1f";
    return pick(["#8a6a3e", "#80613a", "#94734a"], r());
  }, 15);
  const hay = tex((x, y, r) => {
    if (y === 3 || y === 12) return "#9b3a1f";
    if (x % 3 === 0) return "#b8901e";
    return pick(["#d9b43a", "#cfa82f", "#e2c04a"], r());
  }, 16);

  return { grassTop, dirt, grassSide, stone, bricks, smooth, planks, logSide, logTop, leaves, quartz, craftTop, craftSide, hay };
}

/** Wooden sign with pixel lettering. */
export function signTexture(lines: { text: string; size: number; color?: string }[], width = 256, height = 96) {
  const canvas = document.createElement("canvas");
  canvas.width = width;
  canvas.height = height;
  const g = canvas.getContext("2d")!;
  const rnd = mulberry32(width + lines[0].text.length * 31);
  const px = 8;
  for (let y = 0; y < height; y += px) {
    for (let x = 0; x < width; x += px) {
      const seam = Math.floor(y / px) % 4 === 3;
      g.fillStyle = seam ? "#c39a60" : pick(["#e6c690", "#dfbd84", "#d9b67c"], rnd());
      g.fillRect(x, y, px, px);
    }
  }
  g.strokeStyle = "#4a2f14";
  g.lineWidth = 8;
  g.strokeRect(4, 4, width - 8, height - 8);

  g.textAlign = "center";
  g.textBaseline = "middle";
  const total = lines.reduce((s, l) => s + l.size * 1.5, 0);
  let y = (height - total) / 2;
  for (const line of lines) {
    let size = line.size;
    const font = () => `700 ${size}px "Monocraft", monospace`;
    g.font = font();
    while (g.measureText(line.text).width > width - 28 && size > 8) {
      size -= 1;
      g.font = font();
    }
    y += line.size * 0.75;
    g.fillStyle = line.color ?? "#241505";
    g.fillText(line.text, width / 2, y);
    y += line.size * 0.75;
  }
  const t = new THREE.CanvasTexture(canvas);
  t.magFilter = THREE.NearestFilter;
  t.colorSpace = THREE.SRGBColorSpace;
  t.anisotropy = 8;
  return t;
}

export function glowTexture() {
  const canvas = document.createElement("canvas");
  canvas.width = canvas.height = 64;
  const g = canvas.getContext("2d")!;
  const grad = g.createRadialGradient(32, 32, 0, 32, 32, 32);
  grad.addColorStop(0, "rgba(255,220,150,1)");
  grad.addColorStop(0.35, "rgba(255,170,70,0.45)");
  grad.addColorStop(1, "rgba(255,140,40,0)");
  g.fillStyle = grad;
  g.fillRect(0, 0, 64, 64);
  const t = new THREE.CanvasTexture(canvas);
  t.colorSpace = THREE.SRGBColorSpace;
  return t;
}
