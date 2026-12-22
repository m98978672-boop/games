// Значки предметов для интерфейса: блоки — изометрическими кубиками, остальное — пиксельные.
import { paintTexture, TILE, averageColor } from '../render/textures.js';
import { flatIcon, hasFlatIcon } from '../render/icons.js';
import { BLOCK_MODELS } from '../render/blockmodels.js';
import { ARSENAL } from '../data/arsenal.js';
import { BLOCKS } from '../world/blocks.js';
import { ITEMS } from '../game/items.js';

const cache = new Map();

function canvasFrom(rgba, size = TILE) {
  const c = document.createElement('canvas');
  c.width = size;
  c.height = size;
  c.getContext('2d').putImageData(new ImageData(new Uint8ClampedArray(rgba), size, size), 0, 0);
  return c;
}

const textureCanvas = (name) => canvasFrom(paintTexture(name));

function cube(blockId) {
  const info = BLOCKS[blockId];
  const out = document.createElement('canvas');
  out.width = 64;
  out.height = 64;
  const g = out.getContext('2d');
  g.imageSmoothingEnabled = false;
  const h = info.shape === 'slab' ? info.height : 1;
  const drop = 30 * (1 - h);
  const face = (tex, a, b, c, d, e, f, shade, sh = TILE) => {
    g.setTransform(a, b, c, d, e, f);
    g.drawImage(textureCanvas(tex), 0, TILE - sh, TILE, sh, 0, 0, TILE, sh);
    if (shade) {
      g.globalCompositeOperation = 'source-atop';
      g.fillStyle = `rgba(0,0,0,${shade})`;
      g.fillRect(0, 0, TILE, sh);
      g.globalCompositeOperation = 'source-over';
    }
  };
  const k = 30 / TILE;
  const m = 15 / TILE;
  const sh = Math.max(1, Math.round(TILE * h));
  face(info.tex.side, k, m, 0, k, 2, 17 + drop, 0.26, sh);
  face(info.tex.side, k, -m, 0, k, 32, 32 + drop, 0.45, sh);
  face(info.tex.top, k, -m, k, m, 2, 17 + drop, 0);
  g.setTransform(1, 0, 0, 1, 0, 0);
  return out;
}

// Особые модели (костёр, кактус, бочка) — теми же гранями, что и в мире.
const SHADE = { '-1,0,0': 0.74, '1,0,0': 0.6, '0,0,1': 0.55, '0,0,-1': 0.7, '0,1,0': 1, '0,-1,0': 0.5 };
const project = ([x, y, z]) => [2 + 30 * (x + z), 17 - 15 * x + 15 * z + 30 * (1 - y)];

function shadedTexture(name, shade, cacheMap) {
  const key = `${name}:${shade}`;
  let c = cacheMap.get(key);
  if (!c) {
    const rgba = paintTexture(name).slice();
    for (let i = 0; i < rgba.length; i += 4) for (let k = 0; k < 3; k++) rgba[i + k] *= shade;
    c = canvasFrom(rgba);
    cacheMap.set(key, c);
  }
  return c;
}

function modelIcon(model) {
  const out = document.createElement('canvas');
  out.width = 64;
  out.height = 64;
  const g = out.getContext('2d');
  g.imageSmoothingEnabled = false;
  const textures = new Map();
  // Камера смотрит вдоль (1, -1, -1): сначала дальние грани.
  const depth = (f) => f.pts.reduce((sum, [x, y, z]) => sum + x - y - z, 0);
  const faces = BLOCK_MODELS[model]
    .filter((f) => f.double || !f.n || f.n[0] - f.n[1] - f.n[2] < 0)
    .sort((a, b) => depth(b) - depth(a));
  for (const face of faces) {
    const [bl, br, tl] = face.pts.map(project);
    const [u0, v0, u1, v1] = face.uv.map((v) => v * TILE);
    const su = u1 - u0;
    const sv = v1 - v0;
    if (su <= 0 || sv <= 0) continue;
    const a = (br[0] - bl[0]) / su;
    const b = (br[1] - bl[1]) / su;
    const c = (bl[0] - tl[0]) / sv;
    const d = (bl[1] - tl[1]) / sv;
    g.setTransform(a, b, c, d, tl[0] - a * u0 - c * v0, tl[1] - b * u0 - d * v0);
    const shade = face.glow || !face.n ? 1 : SHADE[face.n.join(',')] ?? face.shade;
    g.drawImage(shadedTexture(face.tex, shade, textures), u0, v0, su, sv, u0, v0, su + 0.35, sv + 0.35);
  }
  g.setTransform(1, 0, 0, 1, 0, 0);
  return out;
}

// Значок оружия рисуется по его воксельной модели: чуть наклонён, с тёмным контуром.
function gunIcon(id, size = 36) {
  const def = ARSENAL[id];
  const boxes = Object.values(def.parts).flat().slice().sort((p, q) => (p[6] ?? 0) + p[4] / 2 - ((q[6] ?? 0) + q[4] / 2));
  const angle = def.fire.mode === 'minigun' ? -0.45 : -0.66;
  const cos = Math.cos(angle);
  const sin = Math.sin(angle);
  const rot = (x, y) => [x * cos + y * sin, x * sin - y * cos];
  const polys = boxes.map(([x, y, w, h, , color]) => ({ color, pts: [rot(x, y), rot(x + w, y), rot(x + w, y + h), rot(x, y + h)] }));
  const min = [Infinity, Infinity];
  const max = [-Infinity, -Infinity];
  for (const { pts } of polys) {
    for (const p of pts) {
      for (let k = 0; k < 2; k++) {
        min[k] = Math.min(min[k], p[k]);
        max[k] = Math.max(max[k], p[k]);
      }
    }
  }
  const scale = (size - 4) / Math.max(max[0] - min[0], max[1] - min[1]);
  const ox = (size - (max[0] - min[0]) * scale) / 2;
  const oy = (size - (max[1] - min[1]) * scale) / 2;
  const canvas = document.createElement('canvas');
  canvas.width = size;
  canvas.height = size;
  const g = canvas.getContext('2d', { willReadFrequently: true });
  for (const { color, pts } of polys) {
    g.fillStyle = color;
    g.strokeStyle = color;
    g.lineWidth = 0.6;
    g.beginPath();
    pts.forEach(([x, y], i) => {
      const px = ox + (x - min[0]) * scale;
      const py = oy + (y - min[1]) * scale;
      if (i) g.lineTo(px, py);
      else g.moveTo(px, py);
    });
    g.closePath();
    g.fill();
    g.stroke();
  }
  // Жёсткие пиксельные края и тёмная обводка, как у значков предметов.
  const img = g.getImageData(0, 0, size, size);
  const d = img.data;
  const solid = new Uint8Array(size * size);
  for (let i = 0; i < size * size; i++) {
    solid[i] = d[i * 4 + 3] > 90 ? 1 : 0;
    d[i * 4 + 3] = solid[i] ? 255 : 0;
    if (solid[i]) for (let k = 0; k < 3; k++) d[i * 4 + k] = Math.min(255, d[i * 4 + k] * 1.25 + 14);
  }
  for (let y = 0; y < size; y++) {
    for (let x = 0; x < size; x++) {
      const i = y * size + x;
      if (solid[i]) continue;
      const near = (x > 0 && solid[i - 1]) || (x < size - 1 && solid[i + 1]) || (y > 0 && solid[i - size]) || (y < size - 1 && solid[i + size]);
      if (near) d.set([16, 12, 14, 235], i * 4);
    }
  }
  g.putImageData(img, 0, 0);
  return canvas;
}

export function iconURL(key) {
  let url = cache.get(key);
  if (url) return url;
  const info = ITEMS[key];
  let canvas;
  if (info?.type === 'gun') canvas = gunIcon(info.model);
  else if (info?.type === 'block' && !hasFlatIcon(key)) {
    const model = BLOCKS[info.block].model;
    canvas = model ? modelIcon(model) : cube(info.block);
  } else canvas = canvasFrom(flatIcon(key) || flatIcon('coin'));
  url = canvas.toDataURL();
  cache.set(key, url);
  return url;
}

// Цвет блока для карты.
export function blockColor(id) {
  const tex = BLOCKS[id]?.tex;
  return tex ? averageColor(tex.top) : [0, 0, 0];
}

// Маленькие значки HUD из пиксельных строк.
const ART = {
  heart: ['.kk...kk.', 'kAAk.kAAk', 'kAWAkAAAk', 'kAAAAAAAk', 'kAAAAAAAk', '.kAAAAAk.', '..kAAAk..', '...kAk...', '....k....'],
  food: ['.....kkk.', '....kAAAk', '...kAAWAk', '..kAAAAAk', '..kAAAAk.', '.kkAAAk..', 'kBBkkk...', 'kBBk.....', '.kk......'],
  armor: ['kkkk.kkkk', 'kAAkkkAAk', 'kAWAAAAAk', '.kAAAAAk.', '.kAAAAAk.', '.kAAAAAk.', '.kAAAAAk.', '.kkkkkkk.', '.........'],
  air: ['..kkkk...', '.kAAAAk..', 'kAWWAAAk.', 'kAWAAAAk.', 'kAAAAAAk.', 'kAAAAAAk.', '.kAAAAk..', '..kkkk...', '.........'],
};
const PALETTE = { heart: '#e23b2e', food: '#c0742e', armor: '#c9d0d8', air: '#5fb8ff' };

export function hudIcon(name, fill = 'full') {
  const key = `${name}:${fill}`;
  let url = cache.get(key);
  if (url) return url;
  const c = document.createElement('canvas');
  c.width = 9;
  c.height = 9;
  const g = c.getContext('2d');
  ART[name].forEach((row, y) => {
    [...row].forEach((ch, x) => {
      if (ch === '.') return;
      let color = '#111';
      if (ch !== 'k') {
        const empty = fill === 'empty' || (fill === 'half' && (name === 'food' ? x < 5 : x > 4));
        color = empty ? '#3a2e2e' : ch === 'W' ? '#fff' : ch === 'B' ? '#eee6d2' : PALETTE[name];
      }
      g.fillStyle = color;
      g.fillRect(x, y, 1, 1);
    });
  });
  url = c.toDataURL();
  cache.set(key, url);
  return url;
}
