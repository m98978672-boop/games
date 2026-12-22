// Значки предметов для интерфейса: блоки — изометрическими кубиками, остальное — пиксельные.
import { paintTexture, TILE, averageColor } from '../render/textures.js';
import { flatIcon, hasFlatIcon } from '../render/icons.js';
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

export function iconURL(key) {
  let url = cache.get(key);
  if (url) return url;
  const info = ITEMS[key];
  let canvas;
  if (info?.type === 'block' && !hasFlatIcon(key)) canvas = cube(info.block);
  else canvas = canvasFrom(flatIcon(key) || flatIcon('coin'));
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
