/* «Пиксельный мир»: блоки 16x16, земля с травой, декор из картинок 16x16.
 *
 * Ёлочка рисуется из ТРЁХ картинок 16x16 (assets/spruce-N-*.png), поставленных
 * друг под другом над блоком травы:
 *   spruce-N-bottom.png — нижняя картинка (низ кроны + ствол) — на блоке травы,
 *   spruce-N-mid.png    — средняя картинка (крона),
 *   spruce-N-top.png    — верхняя картинка (верхушка ёлочки).
 * Пучки травы (tuft-1..3) и цветы (flower-1..3) — тоже отдельные картинки 16x16.
 * Случайность и сид мира берутся из ядра: window.GamesEngine.rng(seed).
 */
'use strict';

const WORLD_W = 160;
const WORLD_H = 48;
const SRC = 16;               // исходная картинка блока — 16x16 пикселей
const SAVE_KEY = 'pixel-world-save-v1';
const T = { AIR: 0, GRASS: 1, DIRT: 2 };

const ASSET_NAMES = [
  'grass-block-1', 'grass-block-2', 'grass-block-3',
  'dirt-block-1', 'dirt-block-2', 'dirt-block-3',
  'tuft-1', 'tuft-2', 'tuft-3',
  'flower-1', 'flower-2', 'flower-3',
  'spruce-1-top', 'spruce-1-mid', 'spruce-1-bottom',
  'spruce-2-top', 'spruce-2-mid', 'spruce-2-bottom',
  'spruce-3-top', 'spruce-3-mid', 'spruce-3-bottom',
  'player', 'player-step',
];

const TOOL_HINTS = {
  grass: 'Блок травы: правая кнопка — поставить, левая — сломать. Трава сверху, земля снизу — так выглядит каждый блок.',
  dirt: 'Блок земли: правая кнопка — поставить, левая — сломать. Копай под землёй или строй холмы.',
  spruce: 'Ёлочка: кликни по блоку травы (или по клетке над ним) — вырастет ёлочка из 3 картинок: ствол, середина, верхушка.',
  tuft: 'Пучок травы: кликни по блоку травы — посадится один из трёх пучков (tuft-1, tuft-2, tuft-3).',
  flower: 'Цветок: кликни по блоку травы — мак, лютик или ромашка (flower-1..3).',
  eraser: 'Убрать: клик по блоку ломает его, клик по ёлочке, пучку или цветку убирает декор.',
};
const TOOL_KEYS = ['grass', 'dirt', 'spruce', 'tuft', 'flower', 'eraser'];

const canvas = document.getElementById('game');
const stageEl = document.getElementById('stage');
const ctx = canvas.getContext('2d');

let images = {};
let tiles = new Uint8Array(WORLD_W * WORLD_H);
let decorByX = new Map();          // x колонки -> {x, gy, type, variant}
let seed = 20261219;
let tool = 'grass';
let touchMode = 'build';           // на телефоне: 'build' | 'break'
let tilePx = 48;
let camX = 0, camY = 0;
let animTime = 0;
let mouseTile = null;
let pointerDownTile = null;
let stats = { broken: 0, placed: 0 };
let saveTimer = 0;
const player = { x: 10, y: 10, w: 0.8, h: 0.95, vx: 0, vy: 0, grounded: false, face: 1 };
const keys = { left: false, right: false, jump: false };

/* ------------------------------------------------------------ случайность из ядра */
function engineRng(s) {
  if (window.GamesEngine && typeof window.GamesEngine.rng === 'function') {
    const r = window.GamesEngine.rng(s);
    if (r && typeof r.next === 'function') return () => r.next();
  }
  let a = (Number(s) >>> 0) || 1;   // запасной ГПСЧ, если движок не загрузился
  return () => {
    a = (a + 0x6d2b79f5) >>> 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}
function tileVariant(x, y) {
  let h = Math.imul(x + 0x9e37, 374761393) ^ Math.imul(y + 12345, 668265263);
  h ^= h >>> 13;
  return ((h % 3) + 3) % 3;
}

/* ------------------------------------------------------------ мир */
function idx(x, y) { return y * WORLD_W + x; }
function tileAt(x, y) {
  if (x < 0 || x >= WORLD_W || y < 0 || y >= WORLD_H) return T.AIR;
  return tiles[idx(x, y)];
}
function isSolid(x, y) {
  if (x < 0 || x >= WORLD_W || y >= WORLD_H) return true;
  if (y < 0) return false;
  return tiles[idx(x, y)] !== T.AIR;
}

function generateWorld(newSeed) {
  seed = newSeed >>> 0;
  const rand = engineRng(seed);
  tiles = new Uint8Array(WORLD_W * WORLD_H);
  decorByX = new Map();

  // холмы: поверхность плавно бродит, у спавна ровно
  const heights = new Int32Array(WORLD_W);
  let h = 24;
  for (let x = 0; x < WORLD_W; x++) {
    if (x >= 8 && x <= 20) h = 24;
    else {
      const step = rand();
      if (step < 0.22) h -= 1; else if (step > 0.78) h += 1;
      h = Math.max(17, Math.min(29, h));
    }
    heights[x] = h;
  }
  for (let x = 0; x < WORLD_W; x++) {
    for (let y = heights[x]; y < WORLD_H; y++) {
      tiles[idx(x, y)] = y === heights[x] ? T.GRASS : T.DIRT;
    }
  }
  // декор поверх травы: ёлочки (3 картинки!), цветы и пучки травы
  let lastSpruce = -99;
  for (let x = 2; x < WORLD_W - 2; x++) {
    if (x >= 9 && x <= 19) continue;              // поляна у спавна — пустая
    const gy = heights[x];
    const r = rand();
    if (r < 0.055 && x - lastSpruce >= 5) {
      decorByX.set(x, { x, gy, type: 'spruce', variant: 1 + Math.floor(rand() * 3) });
      lastSpruce = x;
    } else if (r < 0.12) {
      decorByX.set(x, { x, gy, type: 'flower', variant: 1 + Math.floor(rand() * 3) });
    } else if (r < 0.40) {
      decorByX.set(x, { x, gy, type: 'tuft', variant: 1 + Math.floor(rand() * 3) });
    }
  }
  const gy = heights[12];
  player.x = 12.1; player.y = gy - player.h - 0.01;
  player.vx = 0; player.vy = 0; player.grounded = false; player.face = 1;
  camX = Math.max(0, Math.min(WORLD_W - viewCols(), player.x - viewCols() / 2));
  camY = 0;
  stats = { broken: 0, placed: 0 };
}

/* ------------------------------------------------------------ физика (шаг = 1/120 с) */
function overlapsSolidTiles() {
  const x0 = Math.floor(player.x), x1 = Math.floor(player.x + player.w - 1e-4);
  const y0 = Math.floor(player.y), y1 = Math.floor(player.y + player.h - 1e-4);
  const out = [];
  for (let y = y0; y <= y1; y++) for (let x = x0; x <= x1; x++) {
    if (isSolid(x, y)) out.push([x, y]);
  }
  return out;
}
function stepPhysics(dt) {
  const dir = (keys.right ? 1 : 0) - (keys.left ? 1 : 0);
  player.vx = dir * 5.4;
  if (dir !== 0) player.face = dir;
  if (keys.jump && player.grounded) { player.vy = -11.8; player.grounded = false; }
  player.vy = Math.min(player.vy + 28 * dt, 18);

  player.x += player.vx * dt;
  for (const [tx] of overlapsSolidTiles()) {
    if (player.vx > 0) player.x = Math.min(player.x, tx - player.w - 0.001);
    else if (player.vx < 0) player.x = Math.max(player.x, tx + 1 + 0.001);
  }
  player.x = Math.max(0, Math.min(WORLD_W - player.w, player.x));

  player.y += player.vy * dt;
  const wasGrounded = player.grounded;
  player.grounded = false;
  for (const [, ty] of overlapsSolidTiles()) {
    if (player.vy > 0) { player.y = Math.min(player.y, ty - player.h - 0.001); player.grounded = true; }
    else if (player.vy < 0) { player.y = Math.max(player.y, ty + 1 + 0.001); }
  }
  if (wasGrounded && player.vy > 0) player.vy = 0;
  if (player.grounded) player.vy = 0;
}

/* ------------------------------------------------------------ декор: проверка опоры */
function pruneDecor() {
  for (const [x, d] of decorByX) {
    if (tileAt(d.x, d.gy) !== T.GRASS) decorByX.delete(x);
  }
}
function decorAtTile(tx, ty) {
  const d = decorByX.get(tx);
  if (!d) return null;
  if (d.type === 'spruce') {
    if (ty >= d.gy - 3 && ty <= d.gy - 1) return d;
  } else if (ty === d.gy - 1) return d;
  return null;
}
function tileOverlapsPlayer(tx, ty) {
  return tx + 1 > player.x && tx < player.x + player.w &&
         ty + 1 > player.y && ty < player.y + player.h;
}

/* ------------------------------------------------------------ ломать / ставить */
function breakAt(tx, ty) {
  if (tx < 0 || tx >= WORLD_W || ty < 0 || ty >= WORLD_H) return false;
  const d = decorAtTile(tx, ty);
  if (d) { decorByX.delete(d.x); stats.broken++; return true; }
  if (tiles[idx(tx, ty)] === T.AIR) return false;
  if (tileOverlapsPlayer(tx, ty)) return false;
  tiles[idx(tx, ty)] = T.AIR;
  const above = decorByX.get(tx);
  if (above && above.gy === ty) decorByX.delete(tx);   // выкопали опору — декор упал
  stats.broken++;
  return true;
}
function groundForPlant(tx, ty) {
  if (tileAt(tx, ty) === T.GRASS) return ty;
  if (tileAt(tx, ty) === T.AIR && tileAt(tx, ty + 1) === T.GRASS) return ty + 1;
  return null;
}
function placeAt(tx, ty) {
  if (tx < 0 || tx >= WORLD_W || ty < 0 || ty >= WORLD_H) return false;
  if (tool === 'grass' || tool === 'dirt') {
    if (tiles[idx(tx, ty)] !== T.AIR) return false;
    if (decorAtTile(tx, ty)) return false;
    if (tileOverlapsPlayer(tx, ty)) return false;
    const neighborSolid = isSolid(tx - 1, ty) || isSolid(tx + 1, ty) ||
                          isSolid(tx, ty - 1) || isSolid(tx, ty + 1);
    if (!neighborSolid) return false;
    tiles[idx(tx, ty)] = tool === 'grass' ? T.GRASS : T.DIRT;
    stats.placed++;
    return true;
  }
  if (tool === 'spruce' || tool === 'tuft' || tool === 'flower') {
    const gy = groundForPlant(tx, ty);
    if (gy === null || decorByX.has(tx)) return false;
    if (tool === 'spruce') {
      for (let y = gy - 3; y <= gy - 1; y++) {
        if (tileAt(tx, y) !== T.AIR || tileOverlapsPlayer(tx, y)) return false;
      }
      decorByX.set(tx, { x: tx, gy, type: 'spruce', variant: 1 + tileVariant(tx, gy) });
    } else {
      if (tileAt(tx, gy - 1) !== T.AIR || tileOverlapsPlayer(tx, gy - 1)) return false;
      decorByX.set(tx, { x: tx, gy, type: tool, variant: 1 + tileVariant(tx * 3 + 1, gy) });
    }
    stats.placed++;
    return true;
  }
  return false;
}
function applyTool(tx, ty, mode) {
  let changed = false;
  if (mode === 'break' || tool === 'eraser') changed = breakAt(tx, ty);
  else changed = placeAt(tx, ty);
  if (changed) scheduleSave();
  updateStatLabel();
}

/* ------------------------------------------------------------ сохранение */
function serialize() {
  return JSON.stringify({
    seed, tiles: Array.from(tiles), decor: Array.from(decorByX.values()),
    player: { x: player.x, y: player.y }, stats,
  });
}
function scheduleSave() {
  clearTimeout(saveTimer);
  saveTimer = setTimeout(() => saveWorld(false), 400);
}
function saveWorld(showToast) {
  try {
    localStorage.setItem(SAVE_KEY, serialize());
    if (showToast) toast('Мир сохранён в браузере');
  } catch (err) {
    if (showToast) toast('Не удалось сохранить мир в этом браузере');
  }
}
function loadWorld() {
  try {
    const raw = localStorage.getItem(SAVE_KEY);
    if (!raw) return false;
    const data = JSON.parse(raw);
    if (!Array.isArray(data.tiles) || data.tiles.length !== WORLD_W * WORLD_H) return false;
    seed = (data.seed >>> 0) || 20261219;
    tiles = Uint8Array.from(data.tiles);
    decorByX = new Map();
    for (const d of data.decor || []) {
      if (d && d.x >= 0 && d.x < WORLD_W) decorByX.set(d.x, d);
    }
    if (data.player) { player.x = data.player.x; player.y = data.player.y; }
    if (data.stats) stats = data.stats;
    pruneDecor();
    return true;
  } catch (err) {
    return false;
  }
}

/* ------------------------------------------------------------ отрисовка */
function viewCols() { return Math.max(1, canvas.width / tilePx); }
function viewRows() { return Math.max(1, canvas.height / tilePx); }

function drawImageOrFallback(img, dx, dy, fallback) {
  if (img && img.complete && img.naturalWidth) {
    ctx.drawImage(img, dx, dy, tilePx, tilePx);
  } else {
    ctx.fillStyle = fallback;
    ctx.fillRect(dx, dy, tilePx, tilePx);
  }
}
function pixelCircle(cx, cy, r, color) {
  ctx.fillStyle = color;
  const step = 4;
  for (let y = -r; y < r; y += step) {
    const w = Math.floor(Math.sqrt(Math.max(0, r * r - y * y)) / step) * step;
    ctx.fillRect(cx - w, cy + y, w * 2, step);
  }
}

function render(dt) {
  pruneDecor();
  // камера плавно следует за игроком
  const tx = Math.max(0, Math.min(Math.max(0, WORLD_W - viewCols()), player.x + player.w / 2 - viewCols() / 2));
  const ty = Math.max(0, Math.min(Math.max(0, WORLD_H - viewRows()), player.y + player.h / 2 - viewRows() / 2));
  const k = Math.min(1, dt * 7);
  camX += (tx - camX) * k;
  camY += (ty - camY) * k;

  const W = canvas.width, H = canvas.height;
  // небо полосками по 4 px — чтобы оставалось пиксельным
  const sky = ctx.createLinearGradient(0, 0, 0, H);
  sky.addColorStop(0, '#6fc3f7');
  sky.addColorStop(0.65, '#a5ddfb');
  sky.addColorStop(1, '#cdeffd');
  ctx.fillStyle = sky;
  ctx.fillRect(0, 0, W, H);

  pixelCircle(W - tilePx * 1.6 - camX * tilePx * 0.05 % (tilePx * 3), tilePx * 1.1, tilePx * 0.7, '#ffd54f');

  // пиксельные облака с параллаксом
  ctx.fillStyle = '#ffffff';
  for (let i = 0; i < 7; i++) {
    const cw = tilePx * (2.2 + (i % 3));
    let cx = (i * 263 + animTime * 7 - camX * tilePx * 0.35) % (W + cw * 2);
    if (cx < -cw) cx += W + cw * 2;
    const cy = tilePx * (0.55 + (i % 4) * 0.5);
    const uh = tilePx / 3;
    ctx.fillRect(cx, cy, cw, uh);
    ctx.fillRect(cx + uh * 2, cy - uh, cw - uh * 4, uh);
  }

  // далёкие холмы (силуэт за блоками мира)
  ctx.fillStyle = '#5da244';
  const x0 = Math.floor(camX) - 1, x1 = Math.ceil(camX + viewCols()) + 1;
  for (let x = x0; x <= x1; x++) {
    const s = Math.sin(x * 0.32) + Math.sin(x * 0.09 + 2) * 1.6;
    const top = H * 0.72 - s * tilePx * 0.55 - camY * tilePx * 0.35;
    ctx.fillRect(Math.round((x - camX) * tilePx), top, tilePx + 1, H - top);
  }

  // блоки мира: каждый блок — картинка 16x16, растянутая без сглаживания
  const y0 = Math.max(0, Math.floor(camY)), y1 = Math.min(WORLD_H - 1, Math.ceil(camY + viewRows()));
  for (let y = y0; y <= y1; y++) {
    for (let x = Math.max(0, x0); x <= Math.min(WORLD_W - 1, x1); x++) {
      const t = tiles[idx(x, y)];
      if (t === T.AIR) continue;
      const dx = Math.round((x - camX) * tilePx), dy = Math.round((y - camY) * tilePx);
      const v = tileVariant(x, y) + 1;
      if (t === T.GRASS) {
        drawImageOrFallback(images['grass-block-' + v], dx, dy, '#7a4e2b');
        if (!images['grass-block-' + v]) {
          ctx.fillStyle = '#5da244'; ctx.fillRect(dx, dy, tilePx, Math.round(tilePx * 0.3));
        }
      } else {
        drawImageOrFallback(images['dirt-block-' + v], dx, dy, '#8a5a33');
      }
    }
  }

  // декор поверх блоков
  const decors = Array.from(decorByX.values()).sort((a, b) => a.gy - b.gy || a.x - b.x);
  for (const d of decors) {
    const dx = Math.round((d.x - camX) * tilePx);
    if (dx < -tilePx * 3 || dx > W) continue;
    if (d.type === 'spruce') {
      // Ёлочка из трёх картинок: bottom (ствол) -> mid (крона) -> top (верхушка)
      const gyPx = Math.round((d.gy - camY) * tilePx);
      drawImageOrFallback(images['spruce-' + d.variant + '-bottom'], dx, gyPx - tilePx, '#2e7d32');
      drawImageOrFallback(images['spruce-' + d.variant + '-mid'], dx, gyPx - tilePx * 2, '#2e7d32');
      drawImageOrFallback(images['spruce-' + d.variant + '-top'], dx, gyPx - tilePx * 3, '#2e7d32');
    } else {
      const dy = Math.round((d.gy - 1 - camY) * tilePx);
      const img = images[d.type + '-' + d.variant];
      drawImageOrFallback(img, dx, dy, d.type === 'flower' ? '#e53935' : '#43a047');
    }
  }

  // игрок (кадр ходьбы меняется, пока идём по земле)
  const moving = (keys.left || keys.right) && player.grounded;
  const stepFrame = moving && Math.floor(animTime * 9) % 2 === 1;
  const pImg = images[stepFrame ? 'player-step' : 'player'];
  const pcx = (player.x + player.w / 2 - camX) * tilePx;
  const pTop = Math.round((player.y - camY) * tilePx);
  const bob = moving && Math.floor(animTime * 9) % 2 === 1 ? 2 : 0;
  ctx.save();
  ctx.translate(Math.round(pcx), pTop + bob);
  ctx.scale(player.face, 1);
  if (pImg && pImg.complete && pImg.naturalWidth) {
    ctx.drawImage(pImg, -tilePx / 2, 0, tilePx, tilePx);
  } else {
    ctx.fillStyle = '#26a69a'; ctx.fillRect(-tilePx / 3, 0, tilePx * 2 / 3, tilePx);
  }
  ctx.restore();

  // подсветка клетки под курсором
  if (mouseTile) {
    const dx = Math.round((mouseTile.x - camX) * tilePx), dy = Math.round((mouseTile.y - camY) * tilePx);
    ctx.strokeStyle = 'rgba(0,0,0,0.65)'; ctx.lineWidth = 4;
    ctx.strokeRect(dx + 1, dy + 1, tilePx - 2, tilePx - 2);
    ctx.strokeStyle = '#ffffff'; ctx.lineWidth = 1.5;
    ctx.strokeRect(dx + 3, dy + 3, tilePx - 6, tilePx - 6);
  }
}

/* ------------------------------------------------------------ ввод */
function eventTile(e) {
  const rect = canvas.getBoundingClientRect();
  const px = (e.clientX - rect.left) * (canvas.width / rect.width);
  const py = (e.clientY - rect.top) * (canvas.height / rect.height);
  return {
    x: Math.floor(px / tilePx + camX),
    y: Math.floor(py / tilePx + camY),
  };
}
canvas.addEventListener('contextmenu', (e) => e.preventDefault());
canvas.addEventListener('pointerdown', (e) => {
  const t = eventTile(e);
  pointerDownTile = t;
  mouseTile = t;
  if (e.pointerType === 'touch') {
    applyTool(t.x, t.y, touchMode === 'break' ? 'break' : 'build');
  } else if (e.button === 0) {
    applyTool(t.x, t.y, 'break');
  } else if (e.button === 2) {
    applyTool(t.x, t.y, 'build');
  }
});
canvas.addEventListener('pointermove', (e) => {
  const t = eventTile(e);
  mouseTile = t;
  if (e.buttons > 0 && (!pointerDownTile || pointerDownTile.x !== t.x || pointerDownTile.y !== t.y)) {
    pointerDownTile = t;
    if (e.pointerType === 'touch') applyTool(t.x, t.y, touchMode === 'break' ? 'break' : 'build');
    else if (e.buttons & 1) applyTool(t.x, t.y, 'break');
    else if (e.buttons & 2) applyTool(t.x, t.y, 'build');
  }
});
canvas.addEventListener('pointerup', () => { pointerDownTile = null; });
canvas.addEventListener('pointerleave', () => { mouseTile = null; pointerDownTile = null; });

function selectTool(name) {
  tool = name;
  document.querySelectorAll('#tools button').forEach((b) => {
    b.setAttribute('aria-pressed', String(b.dataset.tool === name));
  });
  document.getElementById('tool-hint').textContent = TOOL_HINTS[name] || '';
}
document.getElementById('tools').addEventListener('click', (e) => {
  const btn = e.target.closest('button[data-tool]');
  if (btn) selectTool(btn.dataset.tool);
});

window.addEventListener('keydown', (e) => {
  const code = e.code;
  if (code === 'KeyA' || code === 'ArrowLeft') { keys.left = true; e.preventDefault(); }
  else if (code === 'KeyD' || code === 'ArrowRight') { keys.right = true; e.preventDefault(); }
  else if (code === 'KeyW' || code === 'ArrowUp' || code === 'Space') { keys.jump = true; e.preventDefault(); }
  else if (/^Digit[1-6]$/.test(code)) selectTool(TOOL_KEYS[Number(code.slice(5)) - 1]);
});
window.addEventListener('keyup', (e) => {
  const code = e.code;
  if (code === 'KeyA' || code === 'ArrowLeft') keys.left = false;
  else if (code === 'KeyD' || code === 'ArrowRight') keys.right = false;
  else if (code === 'KeyW' || code === 'ArrowUp' || code === 'Space') keys.jump = false;
});

document.querySelectorAll('[data-hold]').forEach((btn) => {
  const key = btn.dataset.hold;
  const on = (e) => { e.preventDefault(); keys[key] = true; };
  const off = () => { keys[key] = false; };
  btn.addEventListener('pointerdown', on);
  btn.addEventListener('pointerup', off);
  btn.addEventListener('pointerleave', off);
  btn.addEventListener('pointercancel', off);
});

const touchModeBtn = document.getElementById('btn-touch-mode');
touchModeBtn.addEventListener('click', () => {
  touchMode = touchMode === 'build' ? 'break' : 'build';
  touchModeBtn.textContent = touchMode === 'build' ? 'На телефоне: ставить блоки' : 'На телефоне: ломать блоки';
  toast(touchMode === 'build' ? 'Касание ставит выбранный инструмент' : 'Касание ломает блоки и декор');
});

let toastTimer = 0;
function toast(text) {
  const el = document.getElementById('toast');
  el.textContent = text;
  el.classList.add('show');
  clearTimeout(toastTimer);
  toastTimer = setTimeout(() => el.classList.remove('show'), 2200);
}
function updateStatLabel() {
  document.getElementById('stat-label').textContent = stats.broken + ' / ' + stats.placed;
}

document.getElementById('btn-save').addEventListener('click', () => saveWorld(true));
document.getElementById('btn-new').addEventListener('click', () => {
  const rand = engineRng((Date.now() % 2147483647) >>> 0);
  const newSeed = Math.floor(rand() * 1000000000);
  generateWorld(newSeed);
  document.getElementById('seed-label').textContent = String(seed);
  updateStatLabel();
  saveWorld(false);
  toast('Новый базовый мир: сид ' + seed);
});

/* ------------------------------------------------------------ размер холста */
function resize() {
  const w = stageEl.clientWidth, h = stageEl.clientHeight;
  if (!w || !h) return;
  const scale = Math.max(2, Math.min(4, Math.floor(Math.min(w / (22 * SRC), h / (13 * SRC))) || 2));
  tilePx = SRC * scale;
  canvas.width = Math.max(tilePx, Math.floor(w / tilePx) * tilePx);
  canvas.height = Math.max(tilePx, Math.floor(h / tilePx) * tilePx);
  ctx.imageSmoothingEnabled = false;
}
if (typeof ResizeObserver === 'function') new ResizeObserver(resize).observe(stageEl);
window.addEventListener('resize', resize);

/* ------------------------------------------------------------ загрузка картинок и старт */
function loadImages() {
  return Promise.all(ASSET_NAMES.map((name) => new Promise((resolve) => {
    const img = new Image();
    img.onload = () => { images[name] = img; resolve(); };
    img.onerror = () => resolve();      // без картинки нарисуется цветной запасной блок
    img.src = 'assets/' + name + '.png';
  })));
}
async function waitEngine() {
  try {
    if (window.GamesEngine && typeof window.GamesEngine.ready === 'function') {
      await Promise.race([
        window.GamesEngine.ready(),
        new Promise((resolve) => setTimeout(resolve, 2500)),
      ]);
    }
  } catch (err) { /* движок недоступен — сработает запасной ГПСЧ */ }
}

async function init() {
  resize();
  const loadingImages = loadImages();
  await waitEngine();
  if (!loadWorld()) generateWorld(seed);
  await loadingImages;
  selectTool('grass');
  document.getElementById('seed-label').textContent = String(seed);
  updateStatLabel();
  document.getElementById('loading').hidden = true;
  toast('Мир готов: трава, земля и ёлочки из трёх картинок');

  let last = performance.now();
  let acc = 0;
  const STEP = 1 / 120;
  let hudTimer = 0;
  function frame(now) {
    const dt = Math.min(0.1, (now - last) / 1000);
    last = now;
    animTime += dt;
    acc += dt;
    while (acc >= STEP) { stepPhysics(STEP); acc -= STEP; }
    render(dt);
    hudTimer += dt;
    if (hudTimer > 0.15) {
      hudTimer = 0;
      document.getElementById('pos-label').textContent =
        Math.floor(player.x + player.w / 2) + ' · ' + Math.floor(player.y + player.h / 2);
    }
    requestAnimationFrame(frame);
  }
  requestAnimationFrame(frame);
}
init();
