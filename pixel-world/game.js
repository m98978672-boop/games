/* «Пиксельный мир 3D» — вид от первого лица, как в Minecraft.
 *
 * Кубы мира текстурируются картинками 16x16 (assets/*.png): у блока травы сверху
 * grass-top (полностью зелёная), сбоку grass-block с рваной зелёной кромкой как
 * в Minecraft, снизу земля; глубже dirt/stone, на дне bedrock. Бревно, доски и
 * каменные кирпичи крафтятся в панели «Крафт» из добычи с деревьев и камня.
 * Деревья — ёлочка, дуб, берёза и сосна — каждое собирается из ТРЁХ картинок
 * 16x16 (bottom/mid/top), в 3D каждая картинка — крестом сложенная «моделька».
 * Пучки травы (tuft-1..3) и цветы (flower-1..3) — тоже крестовые модельки.
 * По миру бродят мобы (свинья, корова, овца, курица) из тех же картинок 16x16.
 *
 * Случайность и сид мира берутся из ядра: window.GamesEngine.rng(seed).
 * Рендер — Three.js (копия в vendor/, как в isocity), текстуры — один атлас из PNG.
 */
import * as THREE from './vendor/three.module.js';
import { treeShape, treeFallPose } from './tree-shapes.mjs';

const WORLD_W = 512, WORLD_H = 56, WORLD_D = 512;   // x, y, z в блоках (карта ×6.5 по площади + подземелье)
const SAVE_KEY = 'pixel-world-3d-save-v4';
const T = { AIR: 0, GRASS: 1, DIRT: 2, STONE: 3, BEDROCK: 4, LOG: 5, PLANKS: 6, STONEBRICK: 7, COAL: 8, IRON: 9, CHEST: 10, WORKBENCH: 11, SAND: 12, CLAY: 13, BIRCH_LOG: 14, PINE_LOG: 15, SPRUCE_LOG: 16, OAK_LEAVES: 17, BIRCH_LEAVES: 18, PINE_LEAVES: 19, SPRUCE_LEAVES: 20 };
const TREE_TYPES = ['spruce', 'oak', 'birch', 'pine'];
function isTreeType(t) { return TREE_TYPES.includes(t); }
function setHint(t) { const el = document.getElementById('stage-hint'); if (el) el.textContent = t; }
const CELL = 16, ATLAS_COLS = 8;
const EYE = 1.62, P_HALF = 0.3, P_HEIGHT = 1.8;

const TEXTURES = [
  'grass-top-1', 'grass-top-2', 'grass-top-3',
  'grass-block-1', 'grass-block-2', 'grass-block-3',
  'log', 'log-top', 'birch-log', 'birch-log-top', 'pine-log', 'pine-log-top', 'spruce-log', 'spruce-log-top', 'oak-leaves', 'birch-leaves', 'pine-leaves', 'spruce-leaves', 'planks', 'stonebrick', 'oak-trunk', 'sand', 'clay',
  ...['log', 'birch-log', 'pine-log', 'spruce-log', 'oak-leaves', 'birch-leaves', 'pine-leaves', 'spruce-leaves'].flatMap(name => [name + '-2', name + '-3']),
  'oak-1-top', 'oak-1-mid', 'oak-1-bottom',
  'birch-1-top', 'birch-1-mid', 'birch-1-bottom',
  'pine-1-top', 'pine-1-mid', 'pine-1-bottom',
  'dirt-block-1', 'dirt-block-2', 'dirt-block-3',
  'stone-block-1', 'stone-block-2', 'stone-block-3', 'bedrock',
  'crack-1', 'crack-2', 'crack-3',
  'tuft-1', 'tuft-2', 'tuft-3',
  'flower-1', 'flower-2', 'flower-3',
  'spruce-1-top', 'spruce-1-mid', 'spruce-1-bottom',
  'spruce-2-top', 'spruce-2-mid', 'spruce-2-bottom',
  'spruce-3-top', 'spruce-3-mid', 'spruce-3-bottom',
  'coal-block-1', 'coal-block-2', 'coal-block-3',
  'iron-block-1', 'iron-block-2', 'iron-block-3',
  'chest', 'sword-wood', 'sword-iron', 'workbench', 'stick', 'wood-pick', 'stone-pick', 'iron-pick', 'wood-axe', 'stone-axe', 'wood-shovel', 'stone-shovel',
];
const TOOL_HINTS = {
  grass: 'Блок травы: зажми ЛКМ, чтобы добыть; ПКМ ставит куб травы из инвентаря. Сверху трава, сбоку — кромка как в Minecraft.',
  sand: 'Песок: быстрее добывается лопатой.',
  clay: 'Глина: быстрее добывается лопатой.',
  dirt: 'Блок земли: зажми ЛКМ, чтобы добыть; ПКМ ставит куб земли. Копай и строй холмы.',
  stone: 'Камень: добудь его под землёй, зажав ЛКМ (кирка ускоряет). ПКМ ставит куб камня из инвентаря.',
  log: 'Бревно: сруби дерево за ЛКМ по стволу. Из бревна крафтятся доски.',
  planks: 'Доски: крафт из бревна (1 бревно → 4 доски). ПКМ ставит блок досок.',
  stonebrick: 'Каменные кирпичи: крафт из 4 камней. ПКМ ставит блок кирпичей.',
  spruce: 'Еловый саженец растёт в дерево из блоков.',
  oak: 'Дубовый саженец вырастает в дерево из блоков.',
  birch: 'Берёзовый саженец вырастает в дерево с белым блочным стволом.',
  pine: 'Сосновый саженец вырастает в высокое дерево из блоков.',
  tuft: 'Пучок травы: ПКМ по верху блока травы — один из трёх пучков (tuft-1..3).',
  flower: 'Цветок: ПКМ по верху блока травы — мак, лютик или ромашка.',
  sword: 'Деревянный меч: ЛКМ по мобу — урон. Правый клик ничего не ставит.',
  isword: 'Железный меч: ЛКМ по мобу — сильный урон.',
  chest: 'Сундук: ломай, чтобы забрать лут из подземелья.',
  eraser: 'Убрать: клик ломает блок или убирает дерево, пучок или цветок.',
};
Object.assign(TOOL_HINTS, { birch_log: 'Берёзовое бревно', pine_log: 'Сосновое бревно', spruce_log: 'Еловое бревно' });
const TOOL_KEYS = ['grass', 'dirt', 'stone', 'log', 'planks', 'stonebrick', 'spruce', 'oak', 'birch', 'pine', 'tuft', 'flower', 'eraser', 'sword', 'isword'];
const TOOL_NAMES = { grass: 'Блок травы', dirt: 'Земля', sand: 'Песок', clay: 'Глина', stone: 'Камень', log: 'Бревно', planks: 'Доски', stonebrick: 'Каменные кирпичи', spruce: 'Ёлочка', oak: 'Дуб', birch: 'Берёза', pine: 'Сосна', tuft: 'Пучок травы', flower: 'Цветок', eraser: 'Убрать', stick: 'Палки', wpick: 'Деревянная кирка', spick: 'Каменная кирка' };
Object.assign(TOOL_NAMES, { birch_log: 'Берёзовое бревно', pine_log: 'Сосновое бревно', spruce_log: 'Еловое бревно', oak_leaves: 'Листва дуба', birch_leaves: 'Листва берёзы', pine_leaves: 'Хвоя сосны', spruce_leaves: 'Хвоя ели' });
const KEY_CODES = ['Digit1', 'Digit2', 'Digit3', 'Digit4', 'Digit5', 'Digit6', 'Digit7', 'Digit8', 'Digit9', 'Digit0', 'Minus', 'Equal', 'Backslash', 'BracketLeft', 'BracketRight'];

const $ = (id) => document.getElementById(id);
const stageEl = $('stage'), glEl = $('gl');

/* ------------------------------------------------------------ случайность из ядра */
function engineRng(s) {
  if (window.GamesEngine && typeof window.GamesEngine.rng === 'function') {
    const r = window.GamesEngine.rng(s);
    if (r && typeof r.next === 'function') return () => r.next();
  }
  let a = (Number(s) >>> 0) || 1;
  return () => {
    a = (a + 0x6d2b79f5) >>> 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}
async function waitEngine() {
  try {
    if (window.GamesEngine && typeof window.GamesEngine.ready === 'function') {
      await Promise.race([window.GamesEngine.ready(), new Promise((r) => setTimeout(r, 2500))]);
    }
  } catch (err) { /* запасной ГПСЧ */ }
}
function hash3(x, y, z) {
  let h = Math.imul(x + 0x9e37, 374761393) ^ Math.imul(y + 12345, 668265263) ^ Math.imul(z + 6789, 1274126177);
  h ^= h >>> 13;
  return ((h % 3) + 3) % 3;
}

/* ------------------------------------------------------------ мир (воксели) */
let tiles = new Uint8Array(WORLD_W * WORLD_H * WORLD_D);
let voxelTrees = new Map(), treeBlockOwners = new Map();
let decorByKey = new Map();       // "x,z" -> {x, z, gy, type, variant}; gy — блок травы (его y)
let seed = 20261219;
let stats = { broken: 0, placed: 0 };
let inv = null;
function starterInventory() { return { grass: 0, dirt: 0, sand: 0, clay: 0, stone: 0, log: 0, planks: 0, stonebrick: 0, spruce: 0, oak: 0, birch: 0, pine: 0, tuft: 0, flower: 0, stick: 0, wpick: 0, spick: 0, coal: 0, iron: 0, sword: 0, isword: 0, chest: 0, workbench: 0 }; }
inv = starterInventory();
const idx = (x, y, z) => (y * WORLD_D + z) * WORLD_W + x;
const inWorld = (x, y, z) => x >= 0 && x < WORLD_W && y >= 0 && y < WORLD_H && z >= 0 && z < WORLD_D;
function tileAt(x, y, z) { return inWorld(x, y, z) ? tiles[idx(x, y, z)] : T.AIR; }
function isSolid(x, y, z) {
  if (x < 0 || x >= WORLD_W || z < 0 || z >= WORLD_D || y < 0) return true;
  if (y >= WORLD_H) return false;
  return tiles[idx(x, y, z)] !== T.AIR;
}

function valueNoiseGrid(rand, cells) {
  const g = new Float32Array((cells + 1) * (cells + 1));
  for (let i = 0; i < g.length; i++) g[i] = rand();
  return (u, v) => {
    const x = u * cells, z = v * cells;
    const x0 = Math.min(cells - 1, Math.floor(x)), z0 = Math.min(cells - 1, Math.floor(z));
    let tx = x - x0, tz = z - z0;
    tx = tx * tx * (3 - 2 * tx); tz = tz * tz * (3 - 2 * tz);
    const a = g[z0 * (cells + 1) + x0], b = g[z0 * (cells + 1) + x0 + 1];
    const c = g[(z0 + 1) * (cells + 1) + x0], d = g[(z0 + 1) * (cells + 1) + x0 + 1];
    return a + (b - a) * tx + (c - a) * tz + (a - b - c + d) * tx * tz;
  };
}

/* ------------------------------------------------------------ подземелье: 3D-шум, пещеры, руды, данжи */
let dungeonSpawns = [];
function makeNoise3(sd) {
  function hash(ix, iy, iz) {
    let h = Math.imul(ix | 0, 374761393) ^ Math.imul(iy | 0, 668265263) ^ Math.imul(iz | 0, 1274126177) ^ Math.imul(sd | 0, 2654435761);
    h ^= h >>> 13; h = Math.imul(h, 1274126177); h ^= h >>> 16;
    return ((h >>> 0) % 100000) / 100000;
  }
  const sm = (t) => t * t * (3 - 2 * t);
  const lerp = (a, b, t) => a + (b - a) * t;
  return (x, y, z) => {
    const x0 = Math.floor(x), y0 = Math.floor(y), z0 = Math.floor(z);
    const tx = sm(x - x0), ty = sm(y - y0), tz = sm(z - z0);
    const c000 = hash(x0, y0, z0), c100 = hash(x0 + 1, y0, z0), c010 = hash(x0, y0 + 1, z0), c110 = hash(x0 + 1, y0 + 1, z0);
    const c001 = hash(x0, y0, z0 + 1), c101 = hash(x0 + 1, y0, z0 + 1), c011 = hash(x0, y0 + 1, z0 + 1), c111 = hash(x0 + 1, y0 + 1, z0 + 1);
    const x00 = lerp(c000, c100, tx), x10 = lerp(c010, c110, tx), x01 = lerp(c001, c101, tx), x11 = lerp(c011, c111, tx);
    return lerp(lerp(x00, x10, ty), lerp(x01, x11, ty), tz);
  };
}
function carveCaves(rand, heights) {
  const n = makeNoise3((seed ^ 0x9e3779b1) >>> 0);
  for (let z = 0; z < WORLD_D; z++) for (let x = 0; x < WORLD_W; x++) {
    const top = heights[z * WORLD_W + x] - 4;
    if (top < 4) continue;
    for (let y = 3; y <= top; y++) {
      if (tiles[idx(x, y, z)] !== T.STONE) continue;
      const v = n(x * 0.07, y * 0.09, z * 0.07) * 0.65 + n(x * 0.16 + 40, y * 0.13, z * 0.16 + 20) * 0.35;
      if (v > 0.62) tiles[idx(x, y, z)] = T.AIR;   // пещера
    }
  }
}
function placeOres(rand, heights) {
  const n = makeNoise3((seed ^ 0x12345) >>> 0);
  for (let z = 0; z < WORLD_D; z++) for (let x = 0; x < WORLD_W; x++) {
    const top = heights[z * WORLD_W + x] - 4;
    for (let y = 3; y <= top; y++) {
      if (tiles[idx(x, y, z)] !== T.STONE) continue;
      const v = n(x * 0.45, y * 0.55, z * 0.45);
      const df = y / Math.max(1, top);
      if (v > 0.9) tiles[idx(x, y, z)] = T.COAL;
      else if (v > 0.84 && df < 0.55) tiles[idx(x, y, z)] = T.IRON;
    }
  }
}
function placeDungeons(rand) {
  const cx0 = WORLD_W / 2, cz0 = WORLD_D / 2;
  let made = 0, tries = 0;
  while (made < 22 && tries < 600) {
    tries++;
    const x = 10 + Math.floor(rand() * (WORLD_W - 20));
    const z = 10 + Math.floor(rand() * (WORLD_D - 20));
    if (Math.hypot(x - cx0, z - cz0) < 34) continue;
    let h = -1; for (let y = WORLD_H - 1; y >= 0; y--) if (tileAt(x, y, z) !== T.AIR) { h = y; break; }
    if (h < 10) continue;
    const cy = 4 + Math.floor(rand() * Math.min(h - 7, 22));
    if (cy < 3 || cy > h - 5) continue;
    buildDungeonRoom(x, cy, z);
    made++;
  }
}
function buildDungeonRoom(cx, cy, cz) {
  const rx = 2, rz = 2;
  for (let dy = -2; dy <= 2; dy++) for (let dx = -rx; dx <= rx; dx++) for (let dz = -rz; dz <= rz; dz++) {
    const x = cx + dx, y = cy + dy, z = cz + dz;
    if (!inWorld(x, y, z)) continue;
    const edge = Math.abs(dx) === rx || Math.abs(dz) === rz || dy === -2 || dy === 2;
    if (edge) { if (tiles[idx(x, y, z)] === T.AIR || tiles[idx(x, y, z)] === T.STONE) tiles[idx(x, y, z)] = T.STONEBRICK; }
    else tiles[idx(x, y, z)] = T.AIR;
  }
  if (inWorld(cx, cy - 1, cz) && tileAt(cx, cy - 1, cz) === T.AIR) tiles[idx(cx, cy - 1, cz)] = T.CHEST;
  dungeonSpawns.push({ x: cx, y: cy + 0.3, z: cz });
}

function generateWorld(newSeed) {
  seed = newSeed >>> 0;
  const rand = engineRng(seed);
  tiles = new Uint8Array(WORLD_W * WORLD_H * WORLD_D);
  decorByKey = new Map(); voxelTrees = new Map(); treeBlockOwners = new Map();
  dungeonSpawns = [];
  grassCandidates.clear(); grassClock = 0;
  const coarse = valueNoiseGrid(rand, 5);
  const fine = valueNoiseGrid(rand, 13);
  const heights = new Int32Array(WORLD_W * WORLD_D);
  const cx = WORLD_W / 2, cz = WORLD_D / 2;
  for (let z = 0; z < WORLD_D; z++) {
    for (let x = 0; x < WORLD_W; x++) {
      let h = Math.round(20 + coarse(x / WORLD_W, z / WORLD_D) * 10 + (fine(x / WORLD_W, z / WORLD_D) - 0.5) * 4);
      h = Math.max(16, Math.min(36, h));
      const dist = Math.hypot(x - cx, z - cz);
      const blend = Math.min(1, dist / 20);
      const smooth = blend * blend * (3 - 2 * blend);   // плавный сглаженный переход: без кратера-стен вокруг спавна
      h = Math.round(26 + (h - 26) * smooth);
      heights[z * WORLD_W + x] = h;
      // Небольшие участки песка и глины появляются только в новых мирах.
      const surfaceNoise = fine(x / WORLD_W, z / WORLD_D);
      const surface = dist < 12 ? T.GRASS : surfaceNoise > 0.76 ? T.SAND : surfaceNoise < 0.22 ? T.CLAY : T.GRASS;
      tiles[idx(x, 0, z)] = T.BEDROCK;
      for (let y = 1; y <= h; y++) {
        tiles[idx(x, y, z)] = y === h ? surface : (y >= h - 3 ? T.DIRT : T.STONE);
      }
    }
  }
  carveCaves(rand, heights);
  placeOres(rand, heights);
  placeDungeons(rand);
  // декор поверх травы: деревья (4 вида × 3 картинки), цветы и пучки травы
  const trees = [];
  for (let z = 2; z < WORLD_D - 2; z++) {
    for (let x = 2; x < WORLD_W - 2; x++) {
      if (Math.hypot(x - cx, z - cz) < 4) continue;
      const gy = heights[z * WORLD_W + x];
      if (tileAt(x, gy, z) !== T.GRASS) continue;
      const r = rand();
      if (r < 0.022 && trees.every(([sx, sz]) => Math.abs(sx - x) + Math.abs(sz - z) >= 4)) {
        const tr = rand();
        const type = tr < 0.4 ? 'spruce' : tr < 0.65 ? 'oak' : tr < 0.85 ? 'birch' : 'pine';
        const variant = type === 'spruce' ? 1 + Math.floor(rand() * 3) : 1;
        decorByKey.set(x + ',' + z, { x, z, gy, type, variant, stage: 1 + Math.floor(rand() * 3) });
        trees.push([x, z]);
      } else if (r < 0.08) {
        decorByKey.set(x + ',' + z, { x, z, gy, type: 'flower', variant: 1 + Math.floor(rand() * 3) });
      } else if (r < 0.25) {
        decorByKey.set(x + ',' + z, { x, z, gy, type: 'tuft', variant: 1 + Math.floor(rand() * 3) });
      }
    }
  }
  convertLegacyTrees(true, false);
  respawn();
  promoteNearbyNaturalTrees(true);
  stats = { broken: 0, placed: 0 };
  inv = starterInventory();
  hotbarSlots = Array(9).fill(null); inventoryStacks = Array(36).fill(null); selectedSlot = 0; tool = null;
}
// Старые деревья-спрайты остаются саженцами; выросшие деревья живут в обычных вокселях.
const TREE_BLOCKS = {
  oak: { log: T.LOG, leaves: T.OAK_LEAVES, item: 'log' },
  birch: { log: T.BIRCH_LOG, leaves: T.BIRCH_LEAVES, item: 'birch_log' },
  pine: { log: T.PINE_LOG, leaves: T.PINE_LEAVES, item: 'pine_log' },
  spruce: { log: T.SPRUCE_LOG, leaves: T.SPRUCE_LEAVES, item: 'spruce_log' },
};
const TREE_TILE_ITEMS = { [T.LOG]: 'log', [T.BIRCH_LOG]: 'birch_log', [T.PINE_LOG]: 'pine_log', [T.SPRUCE_LOG]: 'spruce_log',
  [T.OAK_LEAVES]: 'oak_leaves', [T.BIRCH_LEAVES]: 'birch_leaves', [T.PINE_LEAVES]: 'pine_leaves', [T.SPRUCE_LEAVES]: 'spruce_leaves' };
function treeKey(d) { return d.x + ',' + d.z; }
function treeCells(d, stage = d.stage) {
  return treeShape(d.type, stage).map(p => ({ x: d.x + p.x, y: d.gy + 1 + p.y, z: d.z + p.z, tile: TREE_BLOCKS[d.type][p.kind], kind: p.kind }));
}
function refreshTreeChunks(cells) {
  const chunks = new Set();
  for (const p of cells) {
    const cx = Math.floor(p.x / CHUNK), cz = Math.floor(p.z / CHUNK);
    for (const [dx, dz] of [[0,0], ...(p.x % CHUNK === 0 ? [[-1,0]] : []), ...(p.x % CHUNK === CHUNK-1 ? [[1,0]] : []), ...(p.z % CHUNK === 0 ? [[0,-1]] : []), ...(p.z % CHUNK === CHUNK-1 ? [[0,1]] : [])]) {
      if (cx + dx >= 0 && cz + dz >= 0 && cx + dx < NCX && cz + dz < NCZ) chunks.add((cx + dx) + ',' + (cz + dz));
    }
  }
  for (const key of chunks) { const [cx, cz] = key.split(',').map(Number); buildChunk(cx, cz); }
}
function materializeTree(d, stage, deferMesh = false, checkPlayer = true) {
  if (!TREE_BLOCKS[d.type] || tileAt(d.x, d.gy, d.z) !== T.GRASS) return false;
  const key = treeKey(d), current = voxelTrees.get(key);
  if (current && current.gy !== d.gy) return false;
  const missing = new Set(current?.missing || []);
  const allCells = treeCells(d, stage);
  if (allCells.some(p => !inWorld(p.x, p.y, p.z))) return false;
  const cells = allCells.filter(p => !missing.has(idx(p.x, p.y, p.z)));
  const removeDecor = new Map();
  for (const p of cells) {
    const id = idx(p.x, p.y, p.z), own = treeBlockOwners.get(id) === key;
    if (tileAt(p.x, p.y, p.z) !== T.AIR && !own) return false;
    if (checkPlayer && !own && (cellOverlapsPlayer(p.x, p.y, p.z) || cellOverlapsMob(p.x, p.y, p.z))) return false;
    const other = decorAtCell(p.x, p.y, p.z);
    if (other && other !== d) {
      if (isTreeType(other.type) || other.planted) return false;
      removeDecor.set(treeKey(other), other);
    }
  }
  const changed = [];
  if (current) {
    for (const p of treeCells(current)) {
      if (!inWorld(p.x, p.y, p.z)) continue;
      const id = idx(p.x, p.y, p.z);
      if (treeBlockOwners.get(id) === key) { tiles[id] = T.AIR; treeBlockOwners.delete(id); changed.push(p); }
    }
  }
  for (const k of removeDecor.keys()) decorByKey.delete(k);
  decorByKey.delete(key);
  for (const p of cells) { const id = idx(p.x, p.y, p.z); tiles[id] = p.tile; treeBlockOwners.set(id, key); changed.push(p); }
  const record = { x: d.x, z: d.z, gy: d.gy, type: d.type, stage, missing: [...missing], nextGrowAt: stage < 3 ? Date.now() + 15000 + Math.random() * 5000 : 0 };
  voxelTrees.set(key, record);
  if (!deferMesh) { refreshTreeChunks(changed); rebuildDecor(); scheduleSave(); }
  return true;
}
function restoreVoxelTrees(saved) {
  if (!Array.isArray(saved)) return;
  for (const d of saved) {
    if (!d || !TREE_BLOCKS[d.type] || !Number.isInteger(d.x) || !Number.isInteger(d.z) || !Number.isInteger(d.gy) || ![2,3].includes(d.stage)) continue;
    const key = treeKey(d), missing = new Set(Array.isArray(d.missing) ? d.missing.filter(Number.isSafeInteger) : []);
    d.missing = [...missing];
    if (d.stage === 2) d.nextGrowAt = Number.isFinite(d.nextGrowAt) && d.nextGrowAt > 0 ? Math.min(d.nextGrowAt, Date.now() + 20000) : Date.now() + 15000;
    voxelTrees.set(key, d);
    for (const p of treeCells(d)) if (inWorld(p.x, p.y, p.z)) {
      const id = idx(p.x, p.y, p.z);
      if (!missing.has(id) && tiles[id] === p.tile) treeBlockOwners.set(id, key);
    }
  }
}
function convertLegacyTrees(deferMesh, checkPlayer = true) {
  for (const d of [...decorByKey.values()]) {
    if (!isTreeType(d.type)) continue;
    const stage = Math.min(3, Math.max(1, d.stage || 1));
    if (stage > 1 && materializeTree(d, stage, deferMesh, checkPlayer)) continue;
    d.stage = 1;
    const deadline = Date.now() + 12000 + Math.random() * 8000;
    if (!d.nextGrowAt || d.nextGrowAt < 1000000000000 || d.nextGrowAt > deadline) d.nextGrowAt = deadline;
  }
}
function forgetTreeBlock(id) {
  const key = treeBlockOwners.get(id); if (!key) return;
  const tree = voxelTrees.get(key);
  if (tree && !tree.missing.includes(id)) tree.missing.push(id);
  treeBlockOwners.delete(id);
}

function pruneDecor() {
  for (const [key, d] of decorByKey) {
    if (tileAt(d.x, d.gy, d.z) !== T.GRASS) decorByKey.delete(key);
  }
}
function decorAtCell(x, y, z) {
  const d = decorByKey.get(x + ',' + z);
  if (!d) return null;
  if (isTreeType(d.type)) return y === d.gy + 1 ? d : null;
  return y === d.gy + 1 ? d : null;
}

/* ------------------------------------------------------------ Three.js сцена */
const renderer = new THREE.WebGLRenderer({ antialias: false, powerPreference: 'high-performance' });
renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, 2));
renderer.outputColorSpace = THREE.SRGBColorSpace;
glEl.appendChild(renderer.domElement);
const scene = new THREE.Scene();
scene.background = new THREE.Color(0x87ceeb);
scene.fog = new THREE.Fog(0x87ceeb, 20, 72);
const camera = new THREE.PerspectiveCamera(75, 1, 0.1, 450);
camera.rotation.order = 'YXZ';
scene.add(camera);

let images = {};
let atlasTex = null, atlasUV = new Map();
const blockMaterial = new THREE.MeshBasicMaterial({ map: null, vertexColors: true });
const chunkGroup = new THREE.Group();
scene.add(chunkGroup);
const decorMesh = new THREE.Mesh(new THREE.BufferGeometry(), null);
scene.add(decorMesh);
const CHUNK = 16;
let NCX = 1, NCZ = 1;
const chunkMeshes = new Map();

function buildAtlas() {
  const rows = Math.ceil(TEXTURES.length / ATLAS_COLS);
  const cv = document.createElement('canvas');
  cv.width = ATLAS_COLS * CELL; cv.height = rows * CELL;
  const c = cv.getContext('2d');
  c.imageSmoothingEnabled = false;
  TEXTURES.forEach((name, i) => {
    const col = i % ATLAS_COLS, row = Math.floor(i / ATLAS_COLS);
    const img = images[name];
    if (img) c.drawImage(img, col * CELL, row * CELL);
    else { c.fillStyle = name.startsWith('grass') || name.startsWith('tuft') ? '#5da244' : '#8a5a33'; c.fillRect(col * CELL, row * CELL, CELL, CELL); }
    const u0 = col * CELL / cv.width, u1 = (col + 1) * CELL / cv.width;
    const vTop = 1 - row * CELL / cv.height, vBot = 1 - (row + 1) * CELL / cv.height;
    const eu = 0.5 / cv.width, ev = 0.5 / cv.height;
    atlasUV.set(name, [u0 + eu, u1 - eu, vBot + ev, vTop - ev]);   // [u0,u1,vBottom,vTop]
  });
  atlasTex = new THREE.CanvasTexture(cv);
  atlasTex.magFilter = THREE.NearestFilter;
  atlasTex.minFilter = THREE.NearestFilter;
  atlasTex.generateMipmaps = false;
  atlasTex.colorSpace = THREE.SRGBColorSpace;
  blockMaterial.map = atlasTex;
  blockMaterial.needsUpdate = true;
  decorMesh.material = new THREE.MeshBasicMaterial({
    map: atlasTex, vertexColors: true, alphaTest: 0.5, side: THREE.DoubleSide,
  });
}
function uvOf(name, lu, lv) {
  const [u0, u1, vb, vt] = atlasUV.get(name);
  return [u0 + (u1 - u0) * lu, vb + (vt - vb) * lv];
}

// грани куба: направление, оттенок затенения, вид текстуры, углы + их UV (таблица воксельной геометрии)
const FACES = [
  { dir: [-1, 0, 0], kind: 'side', shade: 0.78, corners: [[0, 1, 0], [0, 0, 0], [0, 1, 1], [0, 0, 1]] },
  { dir: [1, 0, 0], kind: 'side', shade: 0.78, corners: [[1, 1, 1], [1, 0, 1], [1, 1, 0], [1, 0, 0]] },
  { dir: [0, -1, 0], kind: 'bottom', shade: 0.55, corners: [[1, 0, 1], [0, 0, 1], [1, 0, 0], [0, 0, 0]] },
  { dir: [0, 1, 0], kind: 'top', shade: 1.0, corners: [[0, 1, 1], [1, 1, 1], [0, 1, 0], [1, 1, 0]] },
  { dir: [0, 0, -1], kind: 'side', shade: 0.66, corners: [[1, 0, 0], [0, 0, 0], [1, 1, 0], [0, 1, 0]] },
  { dir: [0, 0, 1], kind: 'side', shade: 0.66, corners: [[0, 0, 1], [1, 0, 1], [0, 1, 1], [1, 1, 1]] },
];
const FACE_UV = [[0, 1], [0, 0], [1, 1], [1, 0]];

function treeTextureVariant(name, v) { return v === 1 ? name : name + '-' + v; }
function blockTexName(t, face, v) {
  if (t === T.BEDROCK) return 'bedrock';
  if (t === T.STONE) return 'stone-block-' + v;
  if (t === T.SAND) return 'sand';
  if (t === T.CLAY) return 'clay';
  if (t === T.LOG) return face.kind === 'side' ? 'log' : 'log-top';
  if (t === T.BIRCH_LOG) return face.kind === 'side' ? 'birch-log' : 'birch-log-top';
  if (t === T.PINE_LOG) return face.kind === 'side' ? treeTextureVariant('pine-log', v) : 'pine-log-top';
  if (t === T.SPRUCE_LOG) return face.kind === 'side' ? 'spruce-log' : 'spruce-log-top';
  if (t === T.OAK_LEAVES) return 'oak-leaves';
  if (t === T.BIRCH_LEAVES) return 'birch-leaves';
  if (t === T.PINE_LEAVES) return treeTextureVariant('pine-leaves', v);
  if (t === T.SPRUCE_LEAVES) return 'spruce-leaves';
  if (t === T.PLANKS) return 'planks';
  if (t === T.STONEBRICK) return 'stonebrick';
  if (t === T.COAL) return 'coal-block-' + v;
  if (t === T.IRON) return 'iron-block-' + v;
  if (t === T.CHEST) return 'chest';
  if (t === T.WORKBENCH) return 'workbench';
  if (t === T.GRASS) return face.kind === 'top' ? 'grass-top-' + v : face.kind === 'bottom' ? 'dirt-block-' + v : 'grass-block-' + v;
  return 'dirt-block-' + v;
}
function buildChunk(cx, cz) {
  const x0 = cx * CHUNK, x1 = Math.min(x0 + CHUNK, WORLD_W);
  const z0 = cz * CHUNK, z1 = Math.min(z0 + CHUNK, WORLD_D);
  const pos = [], uv = [], col = [], ind = [];
  for (let y = 0; y < WORLD_H; y++)
    for (let z = z0; z < z1; z++)
      for (let x = x0; x < x1; x++) {
        const t = tiles[idx(x, y, z)];
        if (t === T.AIR) continue;
        const v = hash3(x, y, z) + 1;
        for (const face of FACES) {
          const nx = x + face.dir[0], ny = y + face.dir[1], nz = z + face.dir[2];
          if (inWorld(nx, ny, nz) && tiles[idx(nx, ny, nz)] !== T.AIR) continue;
          const texName = blockTexName(t, face, v);
          const base = pos.length / 3;
          for (let i = 0; i < 4; i++) {
            const c = face.corners[i];
            pos.push(x + c[0], y + c[1], z + c[2]);
            // ОДИНАКОВАЯ ориентация на всех боковых гранях: фринж травы — строго сверху
            let lu, lv;
            if (face.kind === 'side') { lu = face.dir[0] !== 0 ? c[2] : c[0]; lv = c[1]; }
            else { lu = c[0]; lv = c[2]; }
            uv.push(...uvOf(texName, lu, lv));
            col.push(face.shade, face.shade, face.shade);
          }
          ind.push(base, base + 1, base + 2, base + 2, base + 1, base + 3);
        }
      }
  const geo = new THREE.BufferGeometry();
  geo.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
  geo.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2));
  geo.setAttribute('color', new THREE.Float32BufferAttribute(col, 3));
  geo.setIndex(ind);
  const key = cz * NCX + cx;
  let mesh = chunkMeshes.get(key);
  if (!mesh) { mesh = new THREE.Mesh(geo, blockMaterial); mesh.frustumCulled = true; chunkGroup.add(mesh); chunkMeshes.set(key, mesh); }
  else { mesh.geometry.dispose(); mesh.geometry = geo; }
}
function rebuildAllChunks() {
  for (const m of chunkMeshes.values()) { chunkGroup.remove(m); m.geometry.dispose(); }
  chunkMeshes.clear();
  NCX = Math.ceil(WORLD_W / CHUNK); NCZ = Math.ceil(WORLD_D / CHUNK);
  for (let cz = 0; cz < NCZ; cz++) for (let cx = 0; cx < NCX; cx++) buildChunk(cx, cz);
}
// перестраиваем ТОЛЬКО чанки вокруг изменённого блока — без лагов при постройке/ломке
function markBlockDirty(x, y, z) {
  const cx = Math.floor(x / CHUNK), cz = Math.floor(z / CHUNK);
  buildChunk(cx, cz);
  if (x % CHUNK === 0 && cx > 0) buildChunk(cx - 1, cz);
  if (x % CHUNK === CHUNK - 1 && cx < NCX - 1) buildChunk(cx + 1, cz);
  if (z % CHUNK === 0 && cz > 0) buildChunk(cx, cz - 1);
  if (z % CHUNK === CHUNK - 1 && cz < NCZ - 1) buildChunk(cx, cz + 1);
}

function pushCrossQuad(pos, uv, col, ind, x, y, z, texName) {
  const e = 0.03, shade = 1;
  const quads = [
    [[x + e, y, z + e], [x + 1 - e, y, z + 1 - e], [x + 1 - e, y + 1, z + 1 - e], [x + e, y + 1, z + e]],
    [[x + 1 - e, y, z + e], [x + e, y, z + 1 - e], [x + e, y + 1, z + 1 - e], [x + 1 - e, y + 1, z + e]],
  ];
  const localUV = [[0, 0], [1, 0], [1, 1], [0, 1]];
  for (const q of quads) {
    const base = pos.length / 3;
    q.forEach((p, i) => {
      pos.push(...p);
      uv.push(...uvOf(texName, localUV[i][0], localUV[i][1]));
      col.push(shade, shade, shade);
    });
    ind.push(base, base + 1, base + 2, base, base + 2, base + 3);
  }
}

function pushCrossQuadScaled(pos, uv, col, ind, x, y, z, scale, texName) {
  const h = scale / 2;
  const quads = [
    [[x + 0.5 - h, y, z + 0.5 - h], [x + 0.5 + h, y, z + 0.5 + h], [x + 0.5 + h, y + scale, z + 0.5 + h], [x + 0.5 - h, y + scale, z + 0.5 - h]],
    [[x + 0.5 + h, y, z + 0.5 - h], [x + 0.5 - h, y, z + 0.5 + h], [x + 0.5 - h, y + scale, z + 0.5 + h], [x + 0.5 + h, y + scale, z + 0.5 - h]],
  ];
  const localUV = [[0, 0], [1, 0], [1, 1], [0, 1]];
  for (const q of quads) {
    const base = pos.length / 3;
    q.forEach((pp, i) => { pos.push(pp[0], pp[1], pp[2]); uv.push(...uvOf(texName, localUV[i][0], localUV[i][1])); col.push(1, 1, 1); });
    ind.push(base, base + 1, base + 2, base, base + 2, base + 3);
  }
}
function rebuildDecor() {
  const pos = [], uv = [], col = [], ind = [];
  for (const d of decorByKey.values()) {
    if (isTreeType(d.type)) {
      // Only stage one uses a sprite; grown trees are solid voxels in chunk meshes.
      pushCrossQuadScaled(pos, uv, col, ind, d.x, d.gy + 1, d.z, .9, d.type + '-' + d.variant + '-bottom');
    } else {
      pushCrossQuad(pos, uv, col, ind, d.x, d.gy + 1, d.z, d.type + '-' + d.variant);
    }
  }
  const geo = new THREE.BufferGeometry();
  geo.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
  geo.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2));
  geo.setAttribute('color', new THREE.Float32BufferAttribute(col, 3));
  geo.setIndex(ind);
  decorMesh.geometry.dispose();
  decorMesh.geometry = geo;
}
function rebuildWorld() { rebuildAllChunks(); rebuildDecor(); }

// подсветка выбранного блока
const highlight = new THREE.LineSegments(
  new THREE.EdgesGeometry(new THREE.BoxGeometry(1.004, 1.004, 1.004)),
  new THREE.LineBasicMaterial({ color: 0x101010, transparent: true, opacity: 0.85 }),
);
highlight.visible = false;
scene.add(highlight);

// квадратное солнце и блочные облака
const sun = (() => {
  const cv = document.createElement('canvas'); cv.width = cv.height = 32;
  const c = cv.getContext('2d');
  c.fillStyle = '#f9a825'; c.fillRect(0, 0, 32, 32);
  c.fillStyle = '#ffd54f'; c.fillRect(4, 4, 24, 24);
  const tex = new THREE.CanvasTexture(cv);
  tex.magFilter = THREE.NearestFilter; tex.colorSpace = THREE.SRGBColorSpace;
  const sp = new THREE.Sprite(new THREE.SpriteMaterial({ map: tex, fog: false, depthWrite: false }));
  sp.scale.set(14, 14, 1);
  scene.add(sp);
  return sp;
})();
const clouds = new THREE.Group();
{
  const rand = engineRng(777);
  const mat = new THREE.MeshBasicMaterial({ color: 0xffffff, transparent: true, opacity: 0.72, fog: false });
  for (let i = 0; i < 40; i++) {
    const m = new THREE.Mesh(new THREE.BoxGeometry(4 + rand() * 7, 0.7, 3 + rand() * 4), mat);
    m.position.set(rand() * WORLD_W, WORLD_H + 4 + rand() * 3, rand() * WORLD_D);
    clouds.add(m);
  }
  scene.add(clouds);
}

// предмет в руке (вид от первого лица): куб блока или картинка модельки
const handGroup = new THREE.Group();
camera.add(handGroup);
handGroup.position.set(0.46, -0.46, -0.68);
let handObjects = {};
function texFromImage(img, cropTop) {
  if (!img) return null;
  let src = img;
  if (cropTop) {
    const cv = document.createElement('canvas'); cv.width = cv.height = CELL;
    const c = cv.getContext('2d'); c.imageSmoothingEnabled = false;
    c.drawImage(img, 0, 0, CELL, 5, 0, 0, CELL, CELL);
    src = cv;
  }
  const t = new THREE.CanvasTexture(src);
  t.magFilter = THREE.NearestFilter; t.minFilter = THREE.NearestFilter; t.generateMipmaps = false;
  t.colorSpace = THREE.SRGBColorSpace;
  return t;
}
function buildHand() {
  const grassTop = new THREE.MeshBasicMaterial({ map: texFromImage(images['grass-top-1']) });
  const grassSide = new THREE.MeshBasicMaterial({ map: texFromImage(images['grass-block-1']) });
  const dirtMat = new THREE.MeshBasicMaterial({ map: texFromImage(images['dirt-block-1']) });
  const stoneMat = new THREE.MeshBasicMaterial({ map: texFromImage(images['stone-block-1']) });
  const sandMat = new THREE.MeshBasicMaterial({ map: texFromImage(images['sand']) });
  const clayMat = new THREE.MeshBasicMaterial({ map: texFromImage(images['clay']) });
  const logMat = new THREE.MeshBasicMaterial({ map: texFromImage(images['log']) });
  const logTopMat = new THREE.MeshBasicMaterial({ map: texFromImage(images['log-top']) });
  const planksMat = new THREE.MeshBasicMaterial({ map: texFromImage(images['planks']) });
  const brickMat = new THREE.MeshBasicMaterial({ map: texFromImage(images['stonebrick']) });
  const chestMat = new THREE.MeshBasicMaterial({ map: texFromImage(images['chest']) });
  const treeMaterial = name => new THREE.MeshBasicMaterial({ map: texFromImage(images[name]) });
  const mkCube = (mats) => {
    const m = new THREE.Mesh(new THREE.BoxGeometry(0.34, 0.34, 0.34), mats);
    m.rotation.set(0.35, 0.7, 0);
    return m;
  };
  const mkPlane = (name) => {
    const m = new THREE.Mesh(
      new THREE.PlaneGeometry(0.36, 0.36),
      new THREE.MeshBasicMaterial({ map: texFromImage(images[name]), alphaTest: 0.5, side: THREE.DoubleSide }),
    );
    m.rotation.y = -0.5;
    return m;
  };
  handObjects = {
    grass: mkCube([grassSide, grassSide, grassTop, dirtMat, grassSide, grassSide]),
    dirt: mkCube([dirtMat, dirtMat, dirtMat, dirtMat, dirtMat, dirtMat]),
    sand: mkCube(Array(6).fill(sandMat)), clay: mkCube(Array(6).fill(clayMat)),
    stone: mkCube([stoneMat, stoneMat, stoneMat, stoneMat, stoneMat, stoneMat]),
    log: mkCube([logMat, logMat, logTopMat, logTopMat, logMat, logMat]),
    planks: mkCube([planksMat, planksMat, planksMat, planksMat, planksMat, planksMat]),
    stonebrick: mkCube([brickMat, brickMat, brickMat, brickMat, brickMat, brickMat]),
    ...Object.fromEntries(['birch', 'pine', 'spruce'].map(kind => { const side = treeMaterial(kind + '-log'), top = treeMaterial(kind + '-log-top'); return [kind + '_log', mkCube([side, side, top, top, side, side])]; })),
    ...Object.fromEntries(['oak', 'birch', 'pine', 'spruce'].map(kind => [kind + '_leaves', mkCube(Array(6).fill(treeMaterial(kind + '-leaves')))])),
    spruce: mkPlane('spruce-1-mid'),
    oak: mkPlane('oak-1-mid'),
    birch: mkPlane('birch-1-mid'),
    pine: mkPlane('pine-1-mid'),
    tuft: mkPlane('tuft-1'),
    flower: mkPlane('flower-1'),
    eraser: mkCube([dirtMat, dirtMat, dirtMat, dirtMat, dirtMat, dirtMat]),
    chest: mkCube([chestMat, chestMat, chestMat, chestMat, chestMat, chestMat]),
    workbench: mkCube(Array(6).fill(new THREE.MeshBasicMaterial({ map: texFromImage(images['workbench']) }))),
    sword: mkPlane('sword-wood'),
    isword: mkPlane('sword-iron'),
    wpick: mkPlane('wood-pick'), spick: mkPlane('stone-pick'), ipick: mkPlane('iron-pick'),
    waxe: mkPlane('wood-axe'), saxe: mkPlane('stone-axe'), wshovel: mkPlane('wood-shovel'), sshovel: mkPlane('stone-shovel'),
  };
  for (const o of Object.values(handObjects)) { o.visible = false; handGroup.add(o); }
}

/* ------------------------------------------------------------ игрок */
const player = {
  pos: new THREE.Vector3(WORLD_W / 2 + 0.5, WORLD_H - 4, WORLD_D / 2 + 0.5),
  vel: new THREE.Vector3(),
  yaw: 0.7, pitch: -0.12,
  grounded: false, fly: false, bobPhase: 0,
};
const keys = { forward: false, back: false, left: false, right: false, jump: false, sprint: false };
function respawn() {
  const gx = Math.floor(WORLD_W / 2), gz = Math.floor(WORLD_D / 2);
  let gy = 0;
  for (let y = WORLD_H - 1; y >= 0; y--) if (tileAt(gx, y, gz) !== T.AIR) { gy = y; break; }
  player.pos.set(gx + 0.5, gy + 1.02, gz + 0.5);
  player.vel.set(0, 0, 0);
}

function overlappedCells() {
  const x0 = Math.floor(player.pos.x - P_HALF), x1 = Math.floor(player.pos.x + P_HALF - 1e-7);
  const y0 = Math.floor(player.pos.y), y1 = Math.floor(player.pos.y + P_HEIGHT - 1e-7);
  const z0 = Math.floor(player.pos.z - P_HALF), z1 = Math.floor(player.pos.z + P_HALF - 1e-7);
  const out = [];
  for (let y = y0; y <= y1; y++) for (let z = z0; z <= z1; z++) for (let x = x0; x <= x1; x++) {
    if (isSolid(x, y, z)) out.push([x, y, z]);
  }
  return out;
}
function moveAxis(axis, amt) {
  if (!amt) return;
  player.pos[axis] += amt;
  for (const [cx, cy, cz] of overlappedCells()) {
    if (axis === 'x') player.pos.x = amt > 0 ? Math.min(player.pos.x, cx - P_HALF - 0.001) : Math.max(player.pos.x, cx + 1 + P_HALF + 0.001);
    else if (axis === 'z') player.pos.z = amt > 0 ? Math.min(player.pos.z, cz - P_HALF - 0.001) : Math.max(player.pos.z, cz + 1 + P_HALF + 0.001);
    else {
      if (amt > 0) player.pos.y = Math.min(player.pos.y, cy - P_HEIGHT - 0.001);
      else { player.pos.y = Math.max(player.pos.y, cy + 1); player.grounded = true; }
    }
  }
}
function stepPhysics(dt) {
  const f = (keys.forward ? 1 : 0) - (keys.back ? 1 : 0);
  const r = (keys.right ? 1 : 0) - (keys.left ? 1 : 0);
  const fwd = new THREE.Vector3(-Math.sin(player.yaw), 0, -Math.cos(player.yaw));
  const right = new THREE.Vector3(Math.cos(player.yaw), 0, -Math.sin(player.yaw));
  const wish = fwd.multiplyScalar(f).add(right.multiplyScalar(r));
  const hasWish = wish.lengthSq() > 0;
  if (hasWish) wish.normalize();
  const speed = player.fly ? (keys.sprint ? 13 : 8.5) : (keys.sprint ? 7.4 : 4.6);
  player.vel.x = wish.x * speed;
  player.vel.z = wish.z * speed;
  if (player.fly) {
    player.vel.y = (keys.jump ? speed * 0.9 : 0) + (keys.sprint ? -speed * 0.9 : 0);
    player.grounded = false;
  } else {
    if (keys.jump && player.grounded) { player.vel.y = 8.8; player.grounded = false; playJump(); }
    player.vel.y = Math.max(player.vel.y - 26 * dt, -42);
  }
  moveAxis('x', player.vel.x * dt);
  moveAxis('z', player.vel.z * dt);
  player.grounded = false;
  moveAxis('y', player.vel.y * dt);
  if (player.fly) player.grounded = false;
  player.pos.x = Math.max(P_HALF + 0.01, Math.min(WORLD_W - P_HALF - 0.01, player.pos.x));
  player.pos.z = Math.max(P_HALF + 0.01, Math.min(WORLD_D - P_HALF - 0.01, player.pos.z));
  player.pos.y = Math.max(1.01, player.pos.y);
  const hSpeed = Math.hypot(player.vel.x, player.vel.z);
  if (player.grounded && hSpeed > 0.5) player.bobPhase += dt * hSpeed * 1.7;
  return hSpeed;
}

/* ------------------------------------------------------------ рейкаст по вокселям (как в Minecraft) */
function raycastVoxel(maxDist = 7) {
  const dir = new THREE.Vector3();
  camera.getWorldDirection(dir);
  const origin = camera.position.clone();
  let prev = null;
  for (let d = 0; d <= maxDist; d += 0.05) {
    const p = origin.clone().addScaledVector(dir, d);
    const cell = [Math.floor(p.x), Math.floor(p.y), Math.floor(p.z)];
    if (prev && cell[0] === prev[0] && cell[1] === prev[1] && cell[2] === prev[2]) continue;
    let normal = [0, 1, 0];
    if (prev) {
      const diff = [prev[0] - cell[0], prev[1] - cell[1], prev[2] - cell[2]];
      let axis = 0;
      if (Math.abs(diff[1]) >= Math.abs(diff[axis])) axis = 1;
      if (Math.abs(diff[2]) >= Math.abs(diff[axis])) axis = 2;
      normal = [0, 0, 0]; normal[axis] = Math.sign(diff[axis]) || 1;
    }
    const decor = decorAtCell(cell[0], cell[1], cell[2]);
    if (decor) return { type: 'decor', decor, cell, normal, dist: d };
    if (isSolid(cell[0], cell[1], cell[2]) && inWorld(cell[0], cell[1], cell[2])) {
      return { type: 'block', tile: tileAt(cell[0], cell[1], cell[2]), cell, normal, dist: d };
    }
    prev = cell;
  }
  return null;
}
function cellOverlapsPlayer(cx, cy, cz) {
  return cx + 1 > player.pos.x - P_HALF && cx < player.pos.x + P_HALF &&
         cy + 1 > player.pos.y && cy < player.pos.y + P_HEIGHT &&
         cz + 1 > player.pos.z - P_HALF && cz < player.pos.z + P_HALF;
}
let swingT = 0;
let health = 100, hurtFlashT = 0, lastAttackAt = 0;
let dayTime = 0.32;
const DAY_LENGTH = 200;
function doBreak() {
  const am = aimMob();
  if (am) {
    if (performance.now() - am.mob.lastPushAt > 350) pushMob(am.mob, performance.now());
    return true;
  }
  const hit = raycastVoxel();
  if (!hit || (hit.type === 'block' && hit.tile === T.BEDROCK)) return false;
  completeMine(hit);
  return true;
}
function doPlace() {
  const hit = raycastVoxel();
  if (!hit) return false;
  if (hit.type === 'block' && hit.tile === T.WORKBENCH) { craftingAtWorkbench = true; toggleInventory(true); return true; }
  if (tool === 'eraser') return doBreak();
  if (tool === 'sword' || tool === 'isword') return false;   // меч не ставит блоки
  swingT = 1;
  playSwing();
  const blockTile = { grass: T.GRASS, dirt: T.DIRT, sand: T.SAND, clay: T.CLAY, stone: T.STONE, log: T.LOG, birch_log: T.BIRCH_LOG, pine_log: T.PINE_LOG, spruce_log: T.SPRUCE_LOG, oak_leaves: T.OAK_LEAVES, birch_leaves: T.BIRCH_LEAVES, pine_leaves: T.PINE_LEAVES, spruce_leaves: T.SPRUCE_LEAVES, planks: T.PLANKS, stonebrick: T.STONEBRICK, chest: T.CHEST, workbench: T.WORKBENCH }[tool];
  if (blockTile) {
    if (inv[tool] <= 0) { playError(); toast('В инвентаре пусто: ' + TOOL_NAMES[tool] + ' — добудь, зажав ЛКМ по блоку'); return false; }
    const [x, y, z] = [hit.cell[0] + hit.normal[0], hit.cell[1] + hit.normal[1], hit.cell[2] + hit.normal[2]];
    if (!inWorld(x, y, z) || tileAt(x, y, z) !== T.AIR) { playError(); return false; }
    if (decorAtCell(x, y, z) || cellOverlapsPlayer(x, y, z)) { playError(); return false; }
    tiles[idx(x, y, z)] = blockTile;
    if (blockTile === T.DIRT) grassCandidates.set(x + ',' + y + ',' + z, grassClock + 12 + Math.random() * 8);
    inv[tool]--; updateInventoryUI();
    playPlace();
    markBlockDirty(x, y, z);
  } else if (isTreeType(tool) || tool === 'tuft' || tool === 'flower') {
    if (hit.type !== 'block' || hit.tile !== T.GRASS || hit.normal[1] !== 1) { playError(); return false; }
    const [x, gy, z] = hit.cell;
    if (decorByKey.has(x + ',' + z)) { playError(); return false; }
    const cells = [gy + 1];
    for (const cy of cells) {
      if (!inWorld(x, cy, z) || tileAt(x, cy, z) !== T.AIR || decorAtCell(x, cy, z) || cellOverlapsPlayer(x, cy, z)) { playError(); return false; }
    }
    if (inv[tool] <= 0) { playError(); toast('В инвентаре пусто: ' + TOOL_NAMES[tool] + ' — добудь, зажав ЛКМ'); return false; }
    decorByKey.set(x + ',' + z, { x, z, gy, type: tool, variant: 1, stage: 1, planted: true, nextGrowAt: Date.now() + TREE_GROW_MS * 1000 });
    inv[tool]--; updateInventoryUI();
    playPlant();
    rebuildDecor();
  } else {
    return false;
  }
  stats.placed++;
  scheduleSave();
  updateStatLabel();
  return true;
}

/* ------------------------------------------------------------ инвентарь, добыча с дропом, распространение травы */
const ITEM_DEFS = [
  { type: 'grass', name: 'Трава', img: 'assets/grass-block-1.png' },
  { type: 'dirt', name: 'Земля', img: 'assets/dirt-block-1.png' },
  { type: 'sand', name: 'Песок', img: 'assets/sand.png' },
  { type: 'clay', name: 'Глина', img: 'assets/clay.png' },
  { type: 'stone', name: 'Камень', img: 'assets/stone-block-1.png' },
  { type: 'log', name: 'Дубовое бревно', img: 'assets/log.png' },
  { type: 'birch_log', name: 'Берёзовое бревно', img: 'assets/birch-log.png' },
  { type: 'pine_log', name: 'Сосновое бревно', img: 'assets/pine-log.png' },
  { type: 'spruce_log', name: 'Еловое бревно', img: 'assets/spruce-log.png' },
  { type: 'oak_leaves', name: 'Листва дуба', img: 'assets/oak-leaves.png' },
  { type: 'birch_leaves', name: 'Листва берёзы', img: 'assets/birch-leaves.png' },
  { type: 'pine_leaves', name: 'Хвоя сосны', img: 'assets/pine-leaves.png' },
  { type: 'spruce_leaves', name: 'Хвоя ели', img: 'assets/spruce-leaves.png' },
  { type: 'planks', name: 'Доски', img: 'assets/planks.png' },
  { type: 'stonebrick', name: 'Каменные кирпичи', img: 'assets/stonebrick.png' },
  { type: 'spruce', name: 'Ёлочка', img: 'assets/spruce-1-mid.png' },
  { type: 'oak', name: 'Дуб', img: 'assets/oak-1-mid.png' },
  { type: 'birch', name: 'Берёза', img: 'assets/birch-1-mid.png' },
  { type: 'pine', name: 'Сосна', img: 'assets/pine-1-mid.png' },
  { type: 'tuft', name: 'Пучок травы', img: 'assets/tuft-1.png' },
  { type: 'flower', name: 'Цветок', img: 'assets/flower-1.png' },
  { type: 'stick', name: 'Палки', img: 'assets/stick.png', placeable: false, note: 'для кирок' },
  { type: 'wpick', name: 'Деревянная кирка', img: 'assets/wood-pick.png', placeable: false, note: 'камень ×1.8' },
  { type: 'spick', name: 'Каменная кирка', img: 'assets/stone-pick.png', placeable: false, note: 'камень ×2.8' },
  { type: 'ipick', name: 'Железная кирка', img: 'assets/iron-pick.png' },
  { type: 'waxe', name: 'Деревянный топор', img: 'assets/wood-axe.png' },
  { type: 'saxe', name: 'Каменный топор', img: 'assets/stone-axe.png' },
  { type: 'wshovel', name: 'Деревянная лопата', img: 'assets/wood-shovel.png' },
  { type: 'sshovel', name: 'Каменная лопата', img: 'assets/stone-shovel.png' },
  { type: 'coal', name: 'Уголь', img: 'assets/coal-block-1.png', placeable: false, note: 'руда' },
  { type: 'iron', name: 'Железо', img: 'assets/iron-block-1.png', placeable: false, note: 'руда' },
  { type: 'sword', name: 'Деревянный меч', img: 'assets/sword-wood.png', placeable: false, note: 'урон по мобам' },
  { type: 'isword', name: 'Железный меч', img: 'assets/sword-iron.png', placeable: false, note: 'сильный урон' },
  { type: 'chest', name: 'Сундук', img: 'assets/chest.png' },
  { type: 'workbench', name: 'Верстак', img: 'assets/workbench.png' },
];
function itemDef(type) { return ITEM_DEFS.find((d) => d.type === type); }
const BLOCK_ICON_TEXTURES = {
  grass: ['grass-top-1', 'grass-block-1'], dirt: ['dirt-block-1', 'dirt-block-1'],
  stone: ['stone-block-1', 'stone-block-1'], sand: ['sand', 'sand'], clay: ['clay', 'clay'],
  log: ['log-top', 'log'], birch_log: ['birch-log-top', 'birch-log'], pine_log: ['pine-log-top', 'pine-log'], spruce_log: ['spruce-log-top', 'spruce-log'], oak_leaves: ['oak-leaves', 'oak-leaves'], birch_leaves: ['birch-leaves', 'birch-leaves'], pine_leaves: ['pine-leaves', 'pine-leaves'], spruce_leaves: ['spruce-leaves', 'spruce-leaves'], planks: ['planks', 'planks'], stonebrick: ['stonebrick', 'stonebrick'],
  chest: ['chest', 'chest'], workbench: ['workbench', 'workbench'],
};
const itemIconCache = new Map();
function itemIcon(type) {
  const def = itemDef(type), faces = BLOCK_ICON_TEXTURES[type];
  if (!def) return '';
  if (itemIconCache.has(type)) return itemIconCache.get(type);
  const c = document.createElement('canvas'); c.width = c.height = 64;
  const ctx = c.getContext('2d'); ctx.imageSmoothingEnabled = false;
  if (!faces) {
    const source = images[def.img.replace(/^assets\//, '').replace(/\.png$/, '')];
    if (!source) return def.img;
    // Пиксельный инструмент остаётся узнаваемым, но получает тонкую объёмную кромку.
    const silhouette = document.createElement('canvas'); silhouette.width = silhouette.height = 16;
    const sc = silhouette.getContext('2d'); sc.imageSmoothingEnabled = false;
    sc.drawImage(source, 0, 0, 16, 16); sc.globalCompositeOperation = 'source-in';
    sc.fillStyle = '#302a26'; sc.fillRect(0, 0, 16, 16);
    ctx.drawImage(silhouette, 11, 13, 44, 44);
    ctx.drawImage(silhouette, 10, 12, 44, 44);
    ctx.drawImage(source, 7, 7, 44, 44);
    const url = c.toDataURL('image/png'); itemIconCache.set(type, url); return url;
  }
  if (!images[faces[0]] || !images[faces[1]]) return def.img;
  // Каждая сторона — текстурированный параллелограмм, с разной освещённостью.
  function face(img, matrix, points, shade) {
    ctx.save(); ctx.transform(...matrix); ctx.drawImage(img, 0, 0, 16, 16); ctx.restore();
    if (shade) { ctx.save(); ctx.beginPath(); points.forEach(([x, y], i) => i ? ctx.lineTo(x, y) : ctx.moveTo(x, y)); ctx.closePath(); ctx.fillStyle = 'rgba(0,0,0,' + shade + ')'; ctx.fill(); ctx.restore(); }
  }
  face(images[faces[1]], [26/16, 13/16, 0, 25/16, 6, 19], [[6,19],[32,32],[32,57],[6,44]], .25);
  face(images[faces[1]], [26/16, -13/16, 0, 25/16, 32, 32], [[32,32],[58,19],[58,44],[32,57]], .4);
  face(images[faces[0]], [26/16, 13/16, -26/16, 13/16, 32, 6], [[32,6],[58,19],[32,32],[6,19]], 0);
  const url = c.toDataURL('image/png'); itemIconCache.set(type, url); return url;
}
let hotbarSlots = Array(9).fill(null), selectedSlot = 0;
let inventoryStacks = Array(36).fill(null), selectedFrom = null, moveOne = false;
const STACK_LIMIT = 64;
function buildHotbar() {
  const bar = $('hotbar');
  bar.innerHTML = '';
  hotbarSlots.forEach((type, i) => {
    const b = document.createElement('button');
    b.type = 'button'; b.setAttribute('aria-label', 'Ячейка ' + (i + 1) + (type ? ': ' + itemDef(type).name : ': пусто'));
    b.setAttribute('aria-pressed', String(i === selectedSlot));
    const def = itemDef(type);
    b.innerHTML = (def ? '<img class="px" src="' + itemIcon(type) + '" width="40" height="40" alt=""><span class="count">' + inventoryStacks[i].count + '</span>' : '') + '<b>' + (i + 1) + '</b>';
    b.addEventListener('click', () => selectSlot(i));
    bar.appendChild(b);
  });
  const b = document.createElement('button');
  b.type = 'button'; b.className = 'hotbar-inv'; b.setAttribute('aria-label', 'Открыть инвентарь'); b.textContent = '🎒';
  b.addEventListener('click', () => { craftingAtWorkbench = false; toggleInventory(); });
  bar.appendChild(b);
}
let selectedItem = null;
function slotContents(stack) {
  const def = stack && itemDef(stack.type);
  return def ? '<img class="px" src="' + itemIcon(stack.type) + '" alt=""><span class="mc-count">' + stack.count + '</span>' : '';
}
// inv остаётся общим счётчиком для мира; ячейки сохраняют распределение стопок.
function reconcileStacks() {
  for (const def of ITEM_DEFS) {
    const type = def.type, target = Math.max(0, Math.floor(inv[type] || 0));
    let have = inventoryStacks.reduce((n, stack) => n + (stack && stack.type === type ? stack.count : 0), 0);
    let remove = have - target;
    const order = [selectedFrom, selectedSlot, ...Array.from({length: 36}, (_, i) => i)].filter((v, i, a) => Number.isInteger(v) && a.indexOf(v) === i);
    for (const i of order) {
      const stack = inventoryStacks[i]; if (remove <= 0) break;
      if (!stack || stack.type !== type) continue;
      const n = Math.min(remove, stack.count); stack.count -= n; remove -= n;
      if (!stack.count) inventoryStacks[i] = null;
    }
    let add = Math.max(0, target - have);
    for (const stack of inventoryStacks) if (add && stack && stack.type === type && stack.count < STACK_LIMIT) {
      const n = Math.min(add, STACK_LIMIT - stack.count); stack.count += n; add -= n;
    }
    for (let i = 0; add && i < inventoryStacks.length; i++) if (!inventoryStacks[i]) {
      const n = Math.min(add, STACK_LIMIT); inventoryStacks[i] = {type, count: n}; add -= n;
    }
    // Если все ячейки заняты, не теряем ранее добытые ресурсы.
    if (add) { const stack = inventoryStacks.find(v => v && v.type === type); if (stack) stack.count += add; }
  }
  hotbarSlots = inventoryStacks.slice(0, 9).map(stack => stack ? stack.type : null);
}
function moveStack(from, to, one) {
  if (from === to || from < 0 || to < 0 || from >= 36 || to >= 36) return false;
  const src = inventoryStacks[from], dst = inventoryStacks[to];
  if (!src) return false;
  if (dst && dst.type !== src.type) {
    if (one) return false;
    inventoryStacks[from] = dst; inventoryStacks[to] = src; return true;
  }
  const amount = Math.min(one ? 1 : src.count, dst ? Math.max(0, STACK_LIMIT - dst.count) : STACK_LIMIT);
  if (!amount) return false;
  if (dst) dst.count += amount; else inventoryStacks[to] = {type: src.type, count: amount};
  src.count -= amount; if (!src.count) inventoryStacks[from] = null;
  return true;
}
function selectSlot(i) { selectedSlot = i; selectTool(hotbarSlots[i]); updateInventoryUI(); scheduleSave(); }
let pointerDrag = null, suppressSlotClick = false;
function clickInventorySlot(i, single = moveOne) {
  const stack = inventoryStacks[i];
  if (selectedFrom !== null && selectedFrom !== i) {
    if (moveStack(selectedFrom, i, single)) { selectedFrom = null; selectedItem = null; updateInventoryUI(); scheduleSave(); return; }
  }
  if (selectedFrom === i) { selectedFrom = null; selectedItem = null; }
  else { selectedFrom = stack ? i : null; selectedItem = stack ? stack.type : null; }
  if (i < 9) selectedSlot = i;
  updateInventoryUI();
}
function makeInventorySlot(i) {
  const stack = inventoryStacks[i], def = stack && itemDef(stack.type);
  const b = document.createElement('button'); b.type = 'button'; b.className = 'mc-slot'; b.dataset.stackSlot = String(i);
  b.innerHTML = slotContents(stack);
  b.classList.toggle('mc-active', i < 9 && selectedSlot === i);
  b.classList.toggle('mc-selected', selectedFrom === i);
  b.setAttribute('aria-label', (i < 9 ? 'Хотбар ' + (i + 1) : 'Инвентарь ' + (i - 8)) + (def ? ': ' + def.name + ' ×' + stack.count : ': пусто'));
  b.title = def ? def.name + ' ×' + stack.count : 'Пустая ячейка';
  b.addEventListener('pointerdown', e => { if (e.button === 0 && stack) pointerDrag = {from: i, x: e.clientX, y: e.clientY}; });
  b.addEventListener('click', () => { if (suppressSlotClick) { suppressSlotClick = false; return; } clickInventorySlot(i); });
  b.addEventListener('contextmenu', e => { e.preventDefault(); clickInventorySlot(i, true); });
  return b;
}
document.addEventListener('pointerup', e => {
  if (!pointerDrag) return;
  const drag = pointerDrag; pointerDrag = null;
  if (Math.hypot(e.clientX - drag.x, e.clientY - drag.y) < 8) return;
  const target = document.elementFromPoint(e.clientX, e.clientY)?.closest('[data-stack-slot]');
  if (!target) return;
  suppressSlotClick = true; setTimeout(() => { suppressSlotClick = false; }, 0);
  if (moveStack(drag.from, Number(target.dataset.stackSlot), moveOne)) {
    selectedFrom = null; selectedItem = null; updateInventoryUI(); scheduleSave();
  }
});
document.addEventListener('pointercancel', () => { pointerDrag = null; });
function buildInventoryUI() {
  const box = $('inventory'); if (!box) return;
  box.innerHTML = ''; $('inventory-hotbar').innerHTML = '';
  for (let i = 9; i < 36; i++) box.appendChild(makeInventorySlot(i));
  for (let i = 0; i < 9; i++) $('inventory-hotbar').appendChild(makeInventorySlot(i));
  $('selected-item').textContent = selectedItem && itemDef(selectedItem) ? itemDef(selectedItem).name : 'Выбери предмет';
  $('inv-drop-selected').disabled = !selectedItem || !(inv[selectedItem] > 0);
}
function discardItem(type) {
  if (!(inv[type] > 0)) return;
  inv[type]--;
  const direction = new THREE.Vector3(-Math.sin(player.yaw), 0, -Math.cos(player.yaw));
  spawnDrop(type, player.pos.x + direction.x * 1.8, player.pos.y + 1, player.pos.z + direction.z * 1.8, 3);
  const dropped = drops[drops.length - 1]; if (dropped) dropped.vel.addScaledVector(direction, 3);
  updateInventoryUI(); scheduleSave();
}
function updateInventoryUI() {
  reconcileStacks();
  if (selectedFrom !== null && !inventoryStacks[selectedFrom]) { selectedFrom = null; selectedItem = null; }
  tool = hotbarSlots[selectedSlot];
  for (const [key, obj] of Object.entries(handObjects)) obj.visible = key === tool;
  buildHotbar();
  if (selectedItem && !(inv[selectedItem] > 0)) selectedItem = null;
  buildInventoryUI();
  updateCraftUI();
}

/* крафт: простые рецепты как в Minecraft, без лишнего (порталов и измерениям нечего делать) */
const RECIPES = [
  { id: 'planks', out: 'planks', outN: 4, needs: { log: 1 } },
  { id: 'birch_planks', out: 'planks', outN: 4, needs: { birch_log: 1 } },
  { id: 'pine_planks', out: 'planks', outN: 4, needs: { pine_log: 1 } },
  { id: 'spruce_planks', out: 'planks', outN: 4, needs: { spruce_log: 1 } },
  { id: 'sticks', out: 'stick', outN: 4, needs: { planks: 2 } },
  { id: 'workbench', out: 'workbench', outN: 1, needs: { planks: 4 } },
  { table: true, id: 'wpick', out: 'wpick', outN: 1, needs: { planks: 3, stick: 2 } },
  { table: true, id: 'spick', out: 'spick', outN: 1, needs: { stone: 3, stick: 2 } },
  { table: true, id: 'ipick', out: 'ipick', outN: 1, needs: { iron: 3, stick: 2 } },
  { table: true, id: 'waxe', out: 'waxe', outN: 1, needs: { planks: 3, stick: 2 } },
  { table: true, id: 'saxe', out: 'saxe', outN: 1, needs: { stone: 3, stick: 2 } },
  { table: true, id: 'wshovel', out: 'wshovel', outN: 1, needs: { planks: 1, stick: 2 } },
  { table: true, id: 'sshovel', out: 'sshovel', outN: 1, needs: { stone: 1, stick: 2 } },
  { table: true, id: 'stonebrick', out: 'stonebrick', outN: 4, needs: { stone: 4 } },
  { table: true, id: 'sword', out: 'sword', outN: 1, needs: { planks: 2, stick: 1 } },
  { table: true, id: 'isword', out: 'isword', outN: 1, needs: { iron: 2, stick: 1 } },
];
let craftingAtWorkbench = false;
function canCraft(r) {
  if (r.table && !craftingAtWorkbench) return false;
  if ((r.out === 'wpick' || r.out === 'spick' || r.out === 'sword' || r.out === 'isword') && inv[r.out] > 0) return false;   // инструмент один на всю игру
  return Object.entries(r.needs).every(([t, n]) => (inv[t] || 0) >= n);
}
// Рецепты задаются как фигуры; пустые края сетки не влияют на результат.
const CRAFT_PATTERNS = {
  planks: [['log']], birch_planks: [['birch_log']], pine_planks: [['pine_log']], spruce_planks: [['spruce_log']], sticks: [['planks'], ['planks']],
  workbench: [['planks', 'planks'], ['planks', 'planks']],
  wpick: [['planks', 'planks', 'planks'], [null, 'stick', null], [null, 'stick', null]],
  spick: [['stone', 'stone', 'stone'], [null, 'stick', null], [null, 'stick', null]],
  ipick: [['iron', 'iron', 'iron'], [null, 'stick', null], [null, 'stick', null]],
  waxe: [['planks', 'planks'], ['planks', 'stick'], [null, 'stick']],
  saxe: [['stone', 'stone'], ['stone', 'stick'], [null, 'stick']],
  wshovel: [['planks'], ['stick'], ['stick']], sshovel: [['stone'], ['stick'], ['stick']],
  stonebrick: [['stone', 'stone'], ['stone', 'stone']],
  sword: [['planks'], ['planks'], ['stick']], isword: [['iron'], ['iron'], ['stick']],
};
let craftCells = Array(9).fill(null);
function craftWidth() { return craftingAtWorkbench ? 3 : 2; }
function currentCraftRecipe() {
  const size = craftWidth(); const occupied = [];
  for (let y = 0; y < size; y++) for (let x = 0; x < size; x++) if (craftCells[y * size + x]) occupied.push([x, y]);
  if (!occupied.length) return null;
  const minX = Math.min(...occupied.map(p => p[0])), maxX = Math.max(...occupied.map(p => p[0]));
  const minY = Math.min(...occupied.map(p => p[1])), maxY = Math.max(...occupied.map(p => p[1]));
  return RECIPES.find(r => {
    const pattern = CRAFT_PATTERNS[r.id];
    if (!pattern || pattern.length !== maxY - minY + 1 || pattern[0].length !== maxX - minX + 1 || (r.table && !craftingAtWorkbench)) return false;
    for (let y = 0; y < pattern.length; y++) for (let x = 0; x < pattern[0].length; x++)
      if ((pattern[y][x] || null) !== (craftCells[(y + minY) * size + x + minX] || null)) return false;
    return canCraft(r);
  }) || null;
}
function buildCraftUI() { updateCraftUI(); }
function updateCraftUI() {
  const grid = $('craft-grid'), recipes = $('craft-list'), result = $('craft-result');
  if (!grid || !recipes || !result) return;
  const size = craftWidth();
  $('inv-title').textContent = craftingAtWorkbench ? 'Верстак' : 'Инвентарь';
  $('inventory-window').dataset.station = craftingAtWorkbench ? 'workbench' : 'inventory';
  grid.style.gridTemplateColumns = 'repeat(' + size + ', var(--mc-slot))';
  grid.innerHTML = '';
  for (let i = 0; i < size * size; i++) {
    const type = craftCells[i], b = document.createElement('button');
    b.type = 'button'; b.className = 'mc-slot';
    const def = itemDef(type);
    b.innerHTML = def ? '<img class="px" src="' + itemIcon(type) + '" alt="">' : '';
    b.setAttribute('aria-label', 'Крафт ' + (i + 1) + (def ? ': ' + def.name : ': пусто'));
    b.addEventListener('click', () => {
      if (type && (!selectedItem || selectedItem === type)) craftCells[i] = null;
      else if (selectedItem) {
        const used = craftCells.slice(0, size * size).filter((t, j) => t === selectedItem && j !== i).length;
        if (used < (inv[selectedItem] || 0)) craftCells[i] = selectedItem;
      }
      updateCraftUI();
    });
    grid.appendChild(b);
  }
  const match = currentCraftRecipe();
  result.innerHTML = match ? '<img class="px" src="' + itemIcon(match.out) + '" alt=""><span class="mc-count">' + match.outN + '</span>' : '';
  result.disabled = !match; result.title = match ? itemDef(match.out).name : 'Нет подходящего рецепта';
  result.setAttribute('aria-label', match ? 'Создать: ' + itemDef(match.out).name : 'Нет подходящего рецепта');
  recipes.innerHTML = '';
  for (const r of RECIPES) {
    const pattern = CRAFT_PATTERNS[r.id];
    if (r.table && !craftingAtWorkbench || pattern.length > size || pattern[0].length > size) continue;
    const b = document.createElement('button'); b.type = 'button'; b.className = 'mc-recipe';
    b.title = itemDef(r.out).name + ' — ' + Object.entries(r.needs).map(([t, n]) => itemDef(t).name + ' ×' + n).join(', ');
    b.setAttribute('aria-label', 'Рецепт: ' + b.title); b.disabled = !canCraft(r);
    b.innerHTML = '<img class="px" src="' + itemIcon(r.out) + '" alt="">';
    b.addEventListener('click', () => {
      craftCells = Array(9).fill(null);
      pattern.forEach((row, y) => row.forEach((type, x) => { craftCells[y * size + x] = type; }));
      updateCraftUI();
    });
    recipes.appendChild(b);
  }
}
$('craft-result').addEventListener('click', () => {
  const recipe = currentCraftRecipe(); if (!recipe) return;
  craftCells = Array(9).fill(null); doCraft(recipe.id);
});
$('inv-drop-selected').addEventListener('click', () => { if (selectedItem) discardItem(selectedItem); });
$('inv-move-mode').addEventListener('click', () => { moveOne = !moveOne; $('inv-move-mode').textContent = moveOne ? 'По одному' : 'Вся стопка'; $('inv-move-mode').setAttribute('aria-pressed', String(moveOne)); });
$('recipe-toggle').addEventListener('click', () => {
  const panel = $('recipe-panel');
  panel.hidden = !panel.hidden;
  $('recipe-toggle').setAttribute('aria-expanded', String(!panel.hidden));
});
function doCraft(id) {
  const r = RECIPES.find((x) => x.id === id);
  if (!r || !canCraft(r)) { playError(); return; }
  for (const [t, n] of Object.entries(r.needs)) inv[t] -= n;
  inv[r.out] = (inv[r.out] || 0) + r.outN;
  playCraft();
  const name = itemDef(r.out).name;
  toast(r.out === 'wpick' ? 'Скрафчено: ' + name + ' — камень копается в 1.8 раза быстрее'
    : r.out === 'spick' ? 'Скрафчено: ' + name + ' — камень копается в 2.8 раза быстрее'
    : 'Скрафчено: ' + name + (r.outN > 1 ? ' ×' + r.outN : ''));
  updateInventoryUI();
  scheduleSave();
}

/* выпавшие предметы: физика, притяжение и подбор в инвентарь */
const drops = [];
let dropMats = null, dropCubeGeo = null, dropPlaneGeo = null;
function buildDropMaterials() {
  dropCubeGeo = new THREE.BoxGeometry(0.24, 0.24, 0.24);
  dropPlaneGeo = new THREE.PlaneGeometry(0.36, 0.36);
  const cube = (name) => new THREE.MeshBasicMaterial({ map: texFromImage(images[name]) });
  const plane = (name) => new THREE.MeshBasicMaterial({ map: texFromImage(images[name]), alphaTest: 0.5, side: THREE.DoubleSide });
  const dirtM = cube('dirt-block-1');
  const logM = cube('log');
  dropMats = {
    grass: [cube('grass-block-1'), cube('grass-block-1'), cube('grass-top-1'), dirtM, cube('grass-block-1'), cube('grass-block-1')],
    dirt: dirtM, sand: cube('sand'), clay: cube('clay'), stone: cube('stone-block-1'),
    log: [logM, logM, cube('log-top'), cube('log-top'), logM, logM],
    planks: cube('planks'), stonebrick: cube('stonebrick'),
    ...Object.fromEntries(['birch', 'pine', 'spruce'].map(k => { const side = cube(k + '-log'), top = cube(k + '-log-top'); return [k + '_log', [side, side, top, top, side, side]]; })),
    ...Object.fromEntries(['oak', 'birch', 'pine', 'spruce'].map(k => [k + '_leaves', cube(k + '-leaves')])) ,
    spruce: plane('spruce-1-mid'), oak: plane('oak-1-mid'), birch: plane('birch-1-mid'), pine: plane('pine-1-mid'),
    tuft: plane('tuft-1'), flower: plane('flower-1'),
    coal: cube('coal-block-1'), iron: cube('iron-block-1'), chest: cube('chest'), workbench: cube('workbench'),
    stick: plane('stick'), wpick: plane('wood-pick'), spick: plane('stone-pick'), ipick: plane('iron-pick'), waxe: plane('wood-axe'), saxe: plane('stone-axe'), wshovel: plane('wood-shovel'), sshovel: plane('stone-shovel'), sword: plane('sword-wood'), isword: plane('sword-iron'),
  };
}
function spawnDrop(type, x, y, z, pickupDelay = 0) {
  if (!dropMats) return;
  const isPlane = isTreeType(type) || type === 'tuft' || type === 'flower' || ['stick', 'wpick', 'spick', 'ipick', 'waxe', 'saxe', 'wshovel', 'sshovel', 'sword', 'isword'].includes(type);
  const mesh = new THREE.Mesh(isPlane ? dropPlaneGeo : dropCubeGeo, dropMats[type]);
  mesh.position.set(x + (Math.random() - 0.5) * 0.3, y, z + (Math.random() - 0.5) * 0.3);
  mesh.rotation.y = Math.random() * 3;
  scene.add(mesh);
  drops.push({
    type, mesh, age: 0, pickupDelay, phase: Math.random() * 6.28, resting: false,
    vel: new THREE.Vector3((Math.random() - 0.5) * 1.8, 3.2 + Math.random() * 1.4, (Math.random() - 0.5) * 1.8),
  });
}
function groundTopAt(x, z, fromY) {
  for (let y = Math.min(WORLD_H - 1, Math.floor(fromY)); y >= 0; y--) {
    if (isSolid(x, y, z)) return y + 1;
  }
  return 1;
}
function updateDrops(dt, nowSec) {
  const chest = new THREE.Vector3(player.pos.x, player.pos.y + 0.9, player.pos.z);
  for (let i = drops.length - 1; i >= 0; i--) {
    const d = drops[i];
    d.age += dt;
    const p = d.mesh.position;
    const toPlayer = chest.clone().sub(p);
    const dist0 = toPlayer.length();
    if (d.age >= d.pickupDelay && dist0 < 2.4 && dist0 > 0.001) {
      p.addScaledVector(toPlayer.normalize(), dt * (1.2 + (2.4 - dist0) * 2.2));
      d.vel.set(0, 0, 0);
      d.resting = false;
    } else {
      d.vel.y -= 16 * dt;
      p.addScaledVector(d.vel, dt);
      const restY = groundTopAt(Math.floor(p.x), Math.floor(p.z), p.y) + 0.18;
      if (p.y <= restY && d.vel.y <= 0) {
        p.y = restY;
        d.vel.x *= 0.8; d.vel.z *= 0.8;
        d.resting = true;
      } else d.resting = false;
    }
    d.mesh.rotation.y += dt * 2.2;
    if (d.resting) p.y += Math.sin(nowSec * 3 + d.phase) * 0.004;
    if (d.age >= d.pickupDelay && p.distanceTo(chest) < 0.95) {
      inv[d.type] = (inv[d.type] || 0) + 1;
      updateInventoryUI(); scheduleSave();
      playPickup();
      scene.remove(d.mesh);
      drops.splice(i, 1);
      continue;
    }
    if (d.age > 120) {
      scene.remove(d.mesh);
      drops.splice(i, 1);
    }
  }
}

/* Короткоживущие пиксельные осколки, материалы и геометрия переиспользуются. */
const breakParticles = [], particleMaterials = new Map();
const particleGeometry = new THREE.BoxGeometry(1, 1, 1);
const MAX_BREAK_PARTICLES = 96;
function particleTextureForHit(hit) {
  if (hit.type === 'decor') {
    const d = hit.decor;
    return isTreeType(d.type) ? 'log' : d.type + '-' + d.variant;
  }
  return blockTexName(hit.tile, {kind: 'side'}, 1);
}
function spawnBreakParticles(hit, count) {
  const name = particleTextureForHit(hit);
  if (!particleMaterials.has(name)) particleMaterials.set(name, new THREE.MeshBasicMaterial({ map: texFromImage(images[name]), alphaTest: 0.4 }));
  const material = particleMaterials.get(name);
  for (let i = 0; i < count; i++) {
    if (breakParticles.length >= MAX_BREAK_PARTICLES) { const old = breakParticles.shift(); scene.remove(old.mesh); }
    const mesh = new THREE.Mesh(particleGeometry, material);
    const size = 0.075 + Math.random() * 0.09;
    mesh.scale.setScalar(size);
    mesh.position.set(hit.cell[0] + 0.2 + Math.random() * 0.6, hit.cell[1] + 0.25 + Math.random() * 0.5, hit.cell[2] + 0.2 + Math.random() * 0.6);
    mesh.rotation.set(Math.random() * 3, Math.random() * 3, Math.random() * 3); scene.add(mesh);
    breakParticles.push({ mesh, life: 0.45 + Math.random() * 0.45,
      velocity: new THREE.Vector3((Math.random() - 0.5) * 3, 1.2 + Math.random() * 2.8, (Math.random() - 0.5) * 3) });
  }
}
function updateBreakParticles(dt) {
  for (let i = breakParticles.length - 1; i >= 0; i--) {
    const p = breakParticles[i]; p.life -= dt;
    p.velocity.y -= 10 * dt; p.mesh.position.addScaledVector(p.velocity, dt);
    p.mesh.rotation.x += dt * 4; p.mesh.rotation.y += dt * 3;
    p.mesh.scale.multiplyScalar(Math.max(0, 1 - dt * 1.1));
    if (p.life <= 0) { scene.remove(p.mesh); breakParticles.splice(i, 1); }
  }
}
function clearBreakParticles() { for (const p of breakParticles) scene.remove(p.mesh); breakParticles.length = 0; }

/* добыча удержанием ЛКМ: прогресс, трещины, прочность блоков (бедрок не добывается) */
const crackMesh = new THREE.Mesh(
  new THREE.BoxGeometry(1.02, 1.02, 1.02),
  new THREE.MeshBasicMaterial({ transparent: true, opacity: 0.92, depthWrite: false }),
);
crackMesh.visible = false;
scene.add(crackMesh);
let crackTexs = [];
let mineKey = null, mineProgress = 0, mineStage = -1;
function buildCrackTextures() {
  crackTexs = [1, 2, 3].map((s) => texFromImage(images['crack-' + s]));
  crackMesh.material.map = crackTexs[0];
}
function hardnessOf(hit) {
  if (hit.type === 'decor') return isTreeType(hit.decor.type) ? 0.3 : 0.18;
  if (hit.tile === T.GRASS) return 0.5;
  if (hit.tile === T.DIRT) return 0.45;
  if (hit.tile === T.SAND) return 0.5;
  if (hit.tile === T.CLAY) return 0.6;
  if ([T.LOG, T.BIRCH_LOG, T.PINE_LOG, T.SPRUCE_LOG].includes(hit.tile)) return 1.1;
  if ([T.OAK_LEAVES, T.BIRCH_LEAVES, T.PINE_LEAVES, T.SPRUCE_LEAVES].includes(hit.tile)) return 0.22;
  if (hit.tile === T.PLANKS) return 1.0;
  if (hit.tile === T.STONE) return 1.7;
  if (hit.tile === T.STONEBRICK) return 1.9;
  if (hit.tile === T.COAL) return 1.7;
  if (hit.tile === T.IRON) return 1.9;
  if (hit.tile === T.CHEST) return 2.2;
  if (hit.tile === T.WORKBENCH) return 1.0;
  return Infinity;   // бедрок
}
// Кирки из крафта ускоряют добычу: каменная — камень в 2.8 раза, деревянная — в 1.8.
function canHarvest(tile, heldTool) {
  if (tile === T.IRON) return heldTool === 'spick' || heldTool === 'ipick';
  if ([T.STONE, T.STONEBRICK, T.COAL].includes(tile)) return ['wpick', 'spick', 'ipick'].includes(heldTool);
  return true;
}
function pickFactor(hit) {
  if (hit.type === 'block' && [T.STONE, T.STONEBRICK, T.COAL, T.IRON].includes(hit.tile))
    return tool === 'ipick' ? 4 : tool === 'spick' ? 2.8 : tool === 'wpick' ? 1.8 : 1;
  if ((hit.type === 'decor' && isTreeType(hit.decor.type)) || (hit.type === 'block' && [T.LOG, T.BIRCH_LOG, T.PINE_LOG, T.SPRUCE_LOG, T.PLANKS, T.WORKBENCH, T.CHEST].includes(hit.tile)))
    return tool === 'saxe' ? 2.8 : tool === 'waxe' ? 1.8 : 1;
  if (hit.type === 'block' && [T.DIRT, T.GRASS, T.SAND, T.CLAY].includes(hit.tile)) return tool === 'sshovel' ? 2.8 : tool === 'wshovel' ? 1.8 : 1;
  return 1;
}
function setMineBar(p) {
  const bar = $('minebar'), fill = $('minefill');
  if (!bar || !fill) return;
  bar.style.opacity = p > 0.02 ? '1' : '0';
  fill.style.width = Math.round(p * 100) + '%';
}
function resetMine() {
  mineKey = null; mineProgress = 0; mineStage = -1;
  crackMesh.visible = false;
  setMineBar(0);
}
function completeMine(hit) {
  swingT = 1;
  if (hit.type === 'block' && cellOverlapsPlayer(...hit.cell)) return;
  spawnBreakParticles(hit, 12);
  if (hit.type === 'decor') {
    const d = hit.decor;
    decorByKey.delete(d.x + ',' + d.z);
    if (isTreeType(d.type)) {
      startTreeFall(d);   // дерево падает целиком, кроны сжимаются под тяжестью — рубить проще
    } else {
      spawnDrop(d.type, d.x + 0.5, d.gy + 1.7, d.z + 0.5);
    }
    playBreak('decor');
    rebuildDecor();
  } else {
    const [x, y, z] = hit.cell;
    if (cellOverlapsPlayer(x, y, z)) return;
    const id = idx(x, y, z), was = tiles[id];
    if (was === T.BEDROCK) return;
    const ownerKey = treeBlockOwners.get(id), owner = ownerKey && voxelTrees.get(ownerKey);
    if (owner && x === owner.x && z === owner.z && y === owner.gy + 1 && was === TREE_BLOCKS[owner.type].log) {
      startVoxelTreeFall(ownerKey); playBreak('log'); stats.broken++; scheduleSave(); updateStatLabel(); return;
    }
    forgetTreeBlock(id);
    tiles[id] = T.AIR;
    let kind = null;
    if (was === T.CHEST) spawnChestLoot(x + 0.5, y + 0.7, z + 0.5);
    else {
      kind = TREE_TILE_ITEMS[was] || { [T.GRASS]: 'grass', [T.DIRT]: 'dirt', [T.SAND]: 'sand', [T.CLAY]: 'clay', [T.STONE]: 'stone', [T.LOG]: 'log', [T.PLANKS]: 'planks', [T.STONEBRICK]: 'stonebrick', [T.COAL]: 'coal', [T.IRON]: 'iron', [T.WORKBENCH]: 'workbench' }[was];
      if (kind && canHarvest(was, tool)) spawnDrop(kind, x + 0.5, y + 0.7, z + 0.5);
      if (owner && [T.OAK_LEAVES, T.BIRCH_LEAVES, T.PINE_LEAVES, T.SPRUCE_LEAVES].includes(was) && Math.random() < .08) spawnDrop(owner.type, x + 0.5, y + 0.7, z + 0.5);
    }
    playBreak(kind || 'dirt');
    markBlockDirty(x, y, z);
  }
  stats.broken++;
  if (hit.type === 'decor') rebuildDecor();
  scheduleSave();
  updateStatLabel();
}
function mineTick(dt) {
  const hit = raycastVoxel();
  if (!hit) { if (mineKey) resetMine(); return; }
  const key = hit.type === 'decor' ? 'd' + hit.decor.x + ',' + hit.decor.z : 'b' + hit.cell.join(',');
  if (key !== mineKey) { mineKey = key; mineProgress = 0; mineStage = -1; }
  const hard = hardnessOf(hit);
  crackMesh.position.set(hit.cell[0] + 0.5, hit.cell[1] + 0.5, hit.cell[2] + 0.5);
  if (!isFinite(hard)) {
    crackMesh.visible = false;
    playError();
    setMineBar(0);
    return;
  }
  mineProgress += dt / hard * pickFactor(hit);
  const stage = Math.min(2, Math.floor(mineProgress * 3));
  if (stage !== mineStage) {
    mineStage = stage;
    crackMesh.material.map = crackTexs[stage] || crackTexs[0];
    crackMesh.material.needsUpdate = true;
    playMineTick();
    spawnBreakParticles(hit, 3);
  }
  crackMesh.visible = true;
  setMineBar(mineProgress);
  if (mineProgress >= 1) {
    completeMine(hit);
    resetMine();
  }
}

/* распространение травы: открытая поверхность земли рядом с травой зарастает (трава — только сверху) */
let spreadTimer = 0, grassClock = 0;
const grassCandidates = new Map();
function growGrassAt(x, y, z) {
  if (!inWorld(x, y, z) || tileAt(x, y, z) !== T.DIRT || groundTopAt(x, z, WORLD_H - 1) !== y + 1) return false;
  tiles[idx(x, y, z)] = T.GRASS; return true;
}
function spreadGrass(dt) {
  grassClock += dt; spreadTimer += dt;
  if (spreadTimer < 1) return;
  spreadTimer = 0;
  const changed = [];
  for (const [key, due] of grassCandidates) {
    if (due > grassClock || changed.length >= 4) continue;
    const [x, y, z] = key.split(',').map(Number);
    if (growGrassAt(x, y, z)) changed.push([x, y, z]);
    grassCandidates.delete(key);
  }
  // Независимые выборки открытых поверхностей также восстанавливают рост после загрузки.
  for (let i = 0; i < 100 && changed.length < 4; i++) {
    const x = Math.floor(player.pos.x) + Math.floor(Math.random() * 25) - 12;
    const z = Math.floor(player.pos.z) + Math.floor(Math.random() * 25) - 12;
    if (x < 0 || x >= WORLD_W || z < 0 || z >= WORLD_D) continue;
    const y = groundTopAt(x, z, WORLD_H - 1) - 1;
    if (tileAt(x, y, z) === T.DIRT && !grassCandidates.has(x + ',' + y + ',' + z) && Math.random() < .15 && growGrassAt(x, y, z)) changed.push([x, y, z]);
  }
  for (const [x, y, z] of changed) markBlockDirty(x, y, z);
  if (changed.length) scheduleSave();
}

/* ------------------------------------------------------------ мобы: свинья, корова, овца и курица */
const MOB_TEXTURES = ['mob-pig-face', 'mob-pig-side', 'mob-cow-face', 'mob-cow-side', 'mob-sheep-face', 'mob-sheep-wool', 'mob-chicken-face', 'mob-chicken-side', 'mob-monster-face', 'mob-monster-side'];
const MOB_DEFS = {
  pig:     { name: 'Свинья', speed: 1.15, face: 'mob-pig-face',     side: 'mob-pig-side',     leg: 0xe78aa2, dark: 0xd96b88, extra: 0xe97f9a },
  cow:     { name: 'Корова', speed: 1.0,  face: 'mob-cow-face',     side: 'mob-cow-side',     leg: 0x8a5a38, dark: 0x6f4a2f, extra: 0xe8e0c8 },
  sheep:   { name: 'Овца',   speed: 1.05, face: 'mob-sheep-face',   side: 'mob-sheep-wool',   leg: 0x57504a, dark: 0x3d3833, extra: 0x8f857a },
  chicken: { name: 'Курица', speed: 1.45, face: 'mob-chicken-face', side: 'mob-chicken-side', leg: 0xfb8c00, dark: 0xef6c00, extra: 0xe53935 },
  monster: { name: 'Зелёный монстр', speed: 1.7, face: 'mob-monster-face', side: 'mob-monster-side', leg: 0x4f7020, dark: 0x3c5618, extra: 0x86b03f, hostile: true, health: 24, dmg: 9 },
};
const mobRoot = new THREE.Group();
scene.add(mobRoot);
const mobs = [];
let mobMats = null;
let mobSoundAt = 0;
function buildMobMaterials() {
  mobMats = {};
  for (const [type, def] of Object.entries(MOB_DEFS)) {
    mobMats[type] = {
      face: new THREE.MeshBasicMaterial({ map: texFromImage(images[def.face]) }),
      side: new THREE.MeshBasicMaterial({ map: texFromImage(images[def.side]) }),
      leg: new THREE.MeshBasicMaterial({ color: def.leg }),
      dark: new THREE.MeshBasicMaterial({ color: def.dark }),
      extra: new THREE.MeshBasicMaterial({ color: def.extra }),
    };
  }
}
function mobBox(w, h, d, mat, x, y, z, pivotTop) {
  const geo = new THREE.BoxGeometry(w, h, d);
  if (pivotTop) geo.translate(0, -h / 2, 0);   // нога вращается вокруг бедра
  const m = new THREE.Mesh(geo, mat);
  m.position.set(x, y, z);
  return m;
}
function buildMobMesh(type) {
  const M = mobMats[type];
  const g = new THREE.Group();
  const legs = [];
  let head, body, bodyY;
  const addLeg = (x, z, w, h) => { const leg = mobBox(w, h, w, M.leg, x, h, z, true); legs.push(leg); g.add(leg); };
  if (type === 'pig') {
    body = mobBox(0.62, 0.52, 0.95, M.side, 0, 0.62, 0); bodyY = 0.62;
    head = mobBox(0.5, 0.48, 0.42, [M.side, M.side, M.side, M.side, M.face, M.side], 0, 0.68, 0.64);
    const snout = mobBox(0.28, 0.2, 0.1, M.extra, 0, 0.6, 0.88);
    const earL = mobBox(0.14, 0.17, 0.05, M.dark, -0.17, 0.97, 0.6); earL.rotation.z = 0.35;
    const earR = mobBox(0.14, 0.17, 0.05, M.dark, 0.17, 0.97, 0.6); earR.rotation.z = -0.35;
    const tail = mobBox(0.08, 0.22, 0.08, M.dark, 0, 0.72, -0.52);
    g.add(body, head, snout, earL, earR, tail);
    addLeg(-0.2, 0.32, 0.16, 0.36); addLeg(0.2, 0.32, 0.16, 0.36); addLeg(-0.2, -0.32, 0.16, 0.36); addLeg(0.2, -0.32, 0.16, 0.36);
  } else if (type === 'cow') {
    body = mobBox(0.72, 0.64, 1.08, M.side, 0, 0.82, 0); bodyY = 0.82;
    head = mobBox(0.52, 0.56, 0.5, [M.side, M.side, M.side, M.side, M.face, M.side], 0, 0.82, 0.74);
    const hornL = mobBox(0.18, 0.07, 0.07, M.extra, -0.35, 1.05, 0.7);
    const hornR = mobBox(0.18, 0.07, 0.07, M.extra, 0.35, 1.05, 0.7);
    const earL = mobBox(0.16, 0.1, 0.06, M.dark, -0.34, 0.92, 0.66); earL.rotation.z = 0.3;
    const earR = mobBox(0.16, 0.1, 0.06, M.dark, 0.34, 0.92, 0.66); earR.rotation.z = -0.3;
    const udder = mobBox(0.34, 0.2, 0.3, M.extra, 0, 0.44, -0.28);
    g.add(body, head, hornL, hornR, earL, earR, udder);
    addLeg(-0.24, 0.38, 0.18, 0.5); addLeg(0.24, 0.38, 0.18, 0.5); addLeg(-0.24, -0.38, 0.18, 0.5); addLeg(0.24, -0.38, 0.18, 0.5);
  } else if (type === 'sheep') {
    body = mobBox(0.72, 0.62, 0.98, M.side, 0, 0.74, 0); bodyY = 0.74;
    head = mobBox(0.44, 0.46, 0.44, [M.dark, M.dark, M.dark, M.dark, M.face, M.dark], 0, 0.84, 0.66);
    const earL = mobBox(0.15, 0.09, 0.06, M.dark, -0.28, 0.9, 0.62); earL.rotation.z = 0.4;
    const earR = mobBox(0.15, 0.09, 0.06, M.dark, 0.28, 0.9, 0.62); earR.rotation.z = -0.4;
    const cap = mobBox(0.48, 0.14, 0.48, M.side, 0, 1.1, 0.66);
    g.add(body, head, earL, earR, cap);
    addLeg(-0.23, 0.34, 0.15, 0.44); addLeg(0.23, 0.34, 0.15, 0.44); addLeg(-0.23, -0.34, 0.15, 0.44); addLeg(0.23, -0.34, 0.15, 0.44);
  } else if (type === 'monster') {
    body = mobBox(0.6, 0.7, 0.4, M.side, 0, 0.8, 0); bodyY = 0.8;
    head = mobBox(0.46, 0.46, 0.42, [M.side, M.side, M.side, M.side, M.face, M.side], 0, 1.15, 0.04);
    const eyeL = mobBox(0.1, 0.12, 0.05, M.dark, -0.13, 1.2, 0.24);
    const eyeR = mobBox(0.1, 0.12, 0.05, M.dark, 0.13, 1.2, 0.24);
    const armL = mobBox(0.16, 0.6, 0.16, M.side, -0.42, 0.95, 0.18, true); armL.rotation.x = -1.4;
    const armR = mobBox(0.16, 0.6, 0.16, M.side, 0.42, 0.95, 0.18, true); armR.rotation.x = -1.4;
    g.add(body, head, eyeL, eyeR, armL, armR);
    g.userData.arms = [armL, armR];
    addLeg(-0.18, 0, 0.16, 0.55); addLeg(0.18, 0, 0.16, 0.55);
  } else {   // chicken
    body = mobBox(0.38, 0.42, 0.52, M.side, 0, 0.4, 0); bodyY = 0.4;
    head = mobBox(0.3, 0.32, 0.3, [M.side, M.side, M.side, M.side, M.face, M.side], 0, 0.7, 0.3);
    const beak = mobBox(0.13, 0.08, 0.15, M.leg, 0, 0.66, 0.5);
    const comb = mobBox(0.08, 0.15, 0.2, M.extra, 0, 0.92, 0.3);
    const wattle = mobBox(0.09, 0.13, 0.06, M.extra, 0, 0.5, 0.44);
    const tail = mobBox(0.3, 0.32, 0.08, M.side, 0, 0.58, -0.3); tail.rotation.x = -0.55;
    g.add(body, head, beak, comb, wattle, tail);
    addLeg(-0.09, 0.12, 0.06, 0.2); addLeg(0.09, 0.12, 0.06, 0.2); addLeg(-0.09, -0.14, 0.06, 0.2); addLeg(0.09, -0.14, 0.06, 0.2);
  }
  return { group: g, parts: { legs, head, body, bodyY, arms: g.userData.arms || null } };
}
function spawnMobs() {
  for (const m of mobs) mobRoot.remove(m.group);
  mobs.length = 0;
  if (!mobMats) return;
  const rand = engineRng((seed ^ 0x51ab1) >>> 0);
  const plan = [['pig', 12], ['cow', 10], ['sheep', 12], ['chicken', 14]];
  const cx = WORLD_W / 2, cz = WORLD_D / 2;
  for (const [type, count] of plan) {
    let placed = 0, tries = 0;
    while (placed < count && tries < count * 40 + 80) {
      tries++;
      const x = 3 + rand() * (WORLD_W - 6), z = 3 + rand() * (WORLD_D - 6);
      if (Math.hypot(x - cx, z - cz) < 8) continue;
      const gx = Math.floor(x), gz = Math.floor(z);
      let top = -1;
      for (let y = WORLD_H - 1; y >= 0; y--) if (tileAt(gx, y, gz) !== T.AIR) { top = y; break; }
      if (top < 0 || tileAt(gx, top, gz) !== T.GRASS) continue;
      if (decorAtCell(gx, top + 1, gz) || !mobCanEnter(x, top + 1, z, mobHeight(type))) continue;
      const built = buildMobMesh(type);
      built.group.position.set(x, top + 1, z);
      const mob = {
        type, def: MOB_DEFS[type], group: built.group, parts: built.parts,
        yaw: rand() * 6.28, vy: 0, grounded: true,
        state: 'idle', timer: rand() * 3, tx: x, tz: z, fleeT: 0, graze: 0,
        phase: rand() * 6.28, lastPushAt: -9999,
      };
      built.group.userData.mob = mob;
      mobRoot.add(built.group);
      mobs.push(mob);
      placed++;
    }
  }
}
// опасные мобы появляются в данжах подземелья
for (const sp of dungeonSpawns) {
  if (!mobMats) break;
  const built = buildMobMesh('monster');
  built.group.position.set(sp.x, sp.y, sp.z);
  const mob = {
    type: 'monster', def: MOB_DEFS.monster, group: built.group, parts: built.parts,
    yaw: Math.random() * 6.28, vy: 0, grounded: true, state: 'chase', timer: 0, tx: sp.x, tz: sp.z, fleeT: 0, graze: 0,
    phase: Math.random() * 6.28, lastPushAt: -9999, attackCd: 0, health: MOB_DEFS.monster.health,
  };
  built.group.userData.mob = mob;
  mobRoot.add(built.group);
  mobs.push(mob);
}
const mobRay = new THREE.Raycaster();
function aimMob() {
  if (!mobs.length) return null;
  mobRay.setFromCamera({ x: 0, y: 0 }, camera);
  const hits = mobRay.intersectObject(mobRoot, true);
  for (const h of hits) {
    if (h.distance > 7.5) return null;
    let o = h.object;
    while (o && !o.userData.mob) o = o.parent;
    return o ? { mob: o.userData.mob, dist: h.distance } : null;
  }
  return null;
}
function pushMob(mob, now) {
  mob.lastPushAt = now;
  mob.fleeT = 2.4;
  mob.state = 'walk';
  const p = mob.group.position;
  let dx = p.x - player.pos.x, dz = p.z - player.pos.z;
  const len = Math.hypot(dx, dz) || 1;
  dx /= len; dz /= len;
  tryMobMove(mob, p.x + dx * 0.4, p.z + dz * 0.4);
  mob.vy = 5;
  mob.tx = p.x + dx * 6; mob.tz = p.z + dz * 6;
  swingT = 1;
  playMobSound(mob.type, 0.22);
}
function playMobSound(type, vol) {
  if (type === 'pig') { tone('square', 320, 170, 0.09, vol); tone('square', 300, 155, 0.09, vol, 0.12); }
  else if (type === 'cow') { tone('sine', 175, 110, 0.38, vol * 1.5); }
  else if (type === 'sheep') { tone('sawtooth', 520, 380, 0.15, vol * 0.7); tone('sawtooth', 500, 360, 0.15, vol * 0.7, 0.17); }
  else { tone('sine', 900, 1500, 0.06, vol); tone('sine', 1150, 1750, 0.06, vol, 0.09); }
}
function clampNum(v, lo, hi) { return Math.max(lo, Math.min(hi, v)); }
// Collision samples the mob's own height, never the highest block in the column.
function isLeafTile(tile) { return [T.OAK_LEAVES, T.BIRCH_LEAVES, T.PINE_LEAVES, T.SPRUCE_LEAVES].includes(tile); }
function mobHeight(type) { return type === 'chicken' ? 1 : type === 'monster' ? 1.45 : 1.25; }
function cellOverlapsMob(x, y, z) {
  return mobs.some(m => {
    const p = m.group.position, h = mobHeight(m.type), r = .28;
    return x + 1 > p.x - r && x < p.x + r && z + 1 > p.z - r && z < p.z + r && y + 1 > p.y && y < p.y + h;
  });
}
function mobFootTiles(x, y, z) {
  const result = [];
  for (const dx of [-.28, .28]) for (const dz of [-.28, .28]) result.push(tileAt(Math.floor(x + dx), Math.floor(y - .08), Math.floor(z + dz)));
  return result;
}
function mobSpaceFree(x, y, z, height) {
  for (const dx of [-.28, .28]) for (const dz of [-.28, .28]) {
    const cx = Math.floor(x + dx), cz = Math.floor(z + dz);
    for (let cy = Math.floor(y + .01); cy <= Math.floor(y + height - .01); cy++) if (isSolid(cx, cy, cz)) return false;
  }
  return true;
}
function mobCanEnter(x, y, z, height) {
  return mobSpaceFree(x, y, z, height) && !mobFootTiles(x, y, z).some(isLeafTile);
}
function tryMobMove(m, nx, nz) {
  const p = m.group.position, h = mobHeight(m.type);
  if (mobCanEnter(nx, p.y, nz, h)) { p.x = nx; p.z = nz; return true; }
  // A single solid step may be jumped, but not onto leaves or through a low ceiling.
  if (m.grounded && mobCanEnter(nx, p.y + 1.05, nz, h) && mobSpaceFree(p.x, p.y + 1.05, p.z, h)) m.vy = 8.4;
  return false;
}
function recoverMobFromLeaves(m) {
  const p = m.group.position, h = mobHeight(m.type), ox = Math.floor(p.x), oz = Math.floor(p.z);
  for (let radius = 0; radius <= 8; radius++) for (let dx = -radius; dx <= radius; dx++) for (let dz = -radius; dz <= radius; dz++) {
    if (radius && Math.max(Math.abs(dx), Math.abs(dz)) !== radius) continue;
    const x = ox + dx, z = oz + dz;
    if (!inWorld(x, 1, z)) continue;
    for (let y = Math.min(WORLD_H - 2, Math.floor(p.y)); y >= 1; y--) {
      if (tileAt(x, y, z) !== T.GRASS) continue;
      if (!mobCanEnter(x + .5, y + 1, z + .5, h)) continue;
      p.x = x + .5; p.y = y + 1; p.z = z + .5; m.vy = 0; m.grounded = true;
      return true;
    }
  }
  return false;
}
function advanceMobVertical(m, dt) {
  const p = m.group.position, h = mobHeight(m.type), before = p.y;
  m.vy = Math.max(m.vy - 24 * dt, -30);
  const next = before + m.vy * dt;
  if (m.vy > 0) {
    if (mobSpaceFree(p.x, next, p.z, h)) p.y = next;
    else { m.vy = 0; } // Head hits a block; never jump through a canopy.
    m.grounded = false;
    return;
  }
  let floor = 1;
  for (const dx of [-.28, .28]) for (const dz of [-.28, .28])
    floor = Math.max(floor, groundTopAt(Math.floor(p.x + dx), Math.floor(p.z + dz), before + .05));
  if (next <= floor && before >= floor - .05) {
    p.y = floor; m.vy = 0; m.grounded = true;
    if (mobFootTiles(p.x, p.y, p.z).some(isLeafTile)) recoverMobFromLeaves(m);
  } else { p.y = next; m.grounded = false; }
}
function updateMobs(dt, now) {
  for (const m of mobs) {
    if (m.type === 'monster') { updateMonster(m, dt, now); continue; }
    const p = m.group.position;
    if (m.grounded && mobFootTiles(p.x, p.y, p.z).some(isLeafTile)) recoverMobFromLeaves(m);
    m.timer -= dt;
    if (m.graze > 0) m.graze -= dt;
    const dxP = p.x - player.pos.x, dzP = p.z - player.pos.z;
    const distP = Math.hypot(dxP, dzP);
    let moving = false, spd = m.def.speed;
    if (m.fleeT > 0) {
      m.fleeT -= dt;
      spd *= 2.2;
      m.tx = p.x + (distP > 0.01 ? dxP / distP * 5 : 0);   // убегает прочь от игрока
      m.tz = p.z + (distP > 0.01 ? dzP / distP * 5 : 0);
    } else if (m.timer < 0) {
      const arrived = Math.hypot(m.tx - p.x, m.tz - p.z) < 0.7;
      if (m.state === 'walk' && !arrived) {
        m.timer = 2;   // долго идёт — передохнуть и выбрать заново
      } else if (Math.random() < 0.55) {
        m.state = 'idle'; m.timer = 1.5 + Math.random() * 4;
        if (Math.random() < 0.7) m.graze = 1.5 + Math.random() * 3;
      } else {
        m.state = 'walk';
        const a = Math.random() * 6.28, r = 4 + Math.random() * 9;
        m.tx = clampNum(p.x + Math.sin(a) * r, 2, WORLD_W - 2);
        m.tz = clampNum(p.z + Math.cos(a) * r, 2, WORLD_D - 2);
        m.timer = 8;
      }
    }
    if (m.state === 'walk' || m.fleeT > 0) {
      const dx = m.tx - p.x, dz = m.tz - p.z;
      if (Math.hypot(dx, dz) > 0.3) {
        moving = true;
        const targetYaw = Math.atan2(dx, dz);
        let dy = targetYaw - m.yaw;
        while (dy > Math.PI) dy -= Math.PI * 2;
        while (dy < -Math.PI) dy += Math.PI * 2;
        m.yaw += dy * Math.min(1, dt * 4.5);
        const nx = p.x + Math.sin(m.yaw) * spd * dt;
        const nz = p.z + Math.cos(m.yaw) * spd * dt;
        if (!tryMobMove(m, nx, nz)) moving = false;
      } else if (m.fleeT <= 0) {
        m.state = 'idle'; m.timer = 1 + Math.random() * 2;
      }
    }
    if (distP > 0.01 && distP < 1.0) {   // не даём игроку залезть внутрь моба
      tryMobMove(m, p.x + dxP / distP * dt * 1.6, p.z + dzP / distP * dt * 1.6);
    }
    advanceMobVertical(m, dt);
    p.x = clampNum(p.x, 1.5, WORLD_W - 1.5);
    p.z = clampNum(p.z, 1.5, WORLD_D - 1.5);
    // анимация: шаг ног, покачивание тела и щипание травы головой
    if (moving && m.grounded) m.phase += dt * spd * 4.2;
    const sw = moving && m.grounded ? Math.sin(m.phase) * 0.5 : 0;
    m.parts.legs.forEach((leg, i) => { leg.rotation.x = (i === 0 || i === 3) ? sw : -sw; });
    m.parts.body.position.y = m.parts.bodyY + (moving && m.grounded ? Math.abs(Math.sin(m.phase)) * 0.03 : 0);
    const headTarget = (m.graze > 0 && !moving) ? 0.55 : 0;
    m.parts.head.rotation.x += (headTarget - m.parts.head.rotation.x) * Math.min(1, dt * 3);
    m.group.rotation.y = m.yaw;
    if (distP < 13 && now - mobSoundAt > 1600 && Math.random() < dt * 0.02) {
      mobSoundAt = now;
      playMobSound(m.type, Math.max(0.05, 0.16 * (1 - distP / 13)));
    }
  }
}

/* ------------------------------------------------------------ опасные мобы, оружие, урон, здоровье */
function updateMonster(m, dt, now) {
  const p = m.group.position;
  m.attackCd = Math.max(0, m.attackCd - dt);
  const dxP = p.x - player.pos.x, dzP = p.z - player.pos.z;
  const distP = Math.hypot(dxP, dzP);
  const spd = m.def.speed;
  const targetYaw = Math.atan2(dxP, dzP);
  let dy = targetYaw - m.yaw; while (dy > Math.PI) dy -= 2 * Math.PI; while (dy < -Math.PI) dy += 2 * Math.PI;
  m.yaw += dy * Math.min(1, dt * 4);
  const nx = p.x + Math.sin(m.yaw) * spd * dt, nz = p.z + Math.cos(m.yaw) * spd * dt;
  tryMobMove(m, nx, nz);
  const dyP = Math.abs((player.pos.y + 1) - p.y);
  if (distP < 1.3 && dyP < 2.2 && m.attackCd <= 0 && m.grounded) { m.attackCd = 1.1; damagePlayer(m.def.dmg); }
  advanceMobVertical(m, dt);
  p.x = clampNum(p.x, 1.5, WORLD_W - 1.5); p.z = clampNum(p.z, 1.5, WORLD_D - 1.5);
  m.phase += dt * spd * 4; const sw = Math.sin(m.phase) * 0.6;
  m.parts.legs.forEach((leg, i) => { leg.rotation.x = (i === 0 || i === 3) ? sw : -sw; });
  if (m.parts.arms) m.parts.arms.forEach((arm) => { arm.rotation.x = -1.4 + Math.sin(m.phase) * 0.2; });
  m.group.rotation.y = m.yaw;
}
function attackMob() {
  const am = aimMob(); if (!am) return;
  const now = performance.now(); if (now - lastAttackAt < 300) return; lastAttackAt = now;
  swingT = 1; playSwing();
  const dmg = tool === 'isword' ? 10 : 6;
  am.mob.health -= dmg;
  const p = am.mob.group.position;
  let dx = p.x - player.pos.x, dz = p.z - player.pos.z; const l = Math.hypot(dx, dz) || 1;
  p.x += dx / l * 0.7; p.z += dz / l * 0.7; am.mob.vy = 3;
  if (am.mob.health <= 0) killMob(am.mob);
}
function killMob(mob) {
  mobRoot.remove(mob.group);
  const i = mobs.indexOf(mob); if (i >= 0) mobs.splice(i, 1);
  const p = mob.group.position;
  if (mob.type === 'monster' && dropMats) { spawnDrop('coal', p.x, p.y + 1, p.z); spawnDrop('iron', p.x, p.y + 1, p.z); }
  tone('square', 220, 90, 0.18, 0.12);
}
function damagePlayer(amount) {
  health -= amount; hurtFlashT = 0.5; updateHealthHUD();
  tone('square', 160, 80, 0.12, 0.18); noiseHit(0.12, 0.2, 'bandpass', 500, 1);
  if (health <= 0) {
    health = 100; updateHealthHUD();
    const gx = Math.floor(WORLD_W / 2), gz = Math.floor(WORLD_D / 2);
    let gy = 0; for (let y = WORLD_H - 1; y >= 0; y--) if (tileAt(gx, y, gz) !== T.AIR) { gy = y; break; }
    player.pos.set(gx + 0.5, gy + 1.02, gz + 0.5); player.vel.set(0, 0, 0); player.yaw = 0.7; player.pitch = -0.12;
    toast('Вы погибли — возрождение у спавна'); playChime();
  }
}
function updateHealthHUD() {
  const f = $('health-fill'); if (f) f.style.width = Math.max(0, Math.min(100, health)) + '%';
  const l = $('health-label'); if (l) l.textContent = '❤ ' + Math.max(0, Math.round(health));
}
function spawnChestLoot(x, y, z) {
  const r = engineRng((seed ^ Math.floor(x * 131 + z * 17 + y * 7)) >>> 0);
  const table = ['coal', 'iron', 'sword', 'isword', 'stone', 'spick', 'coal', 'iron'];
  const a = table[Math.floor(r() * table.length)]; inv[a] = (inv[a] || 0) + (a === 'spick' ? 1 : 2);
  const b = table[Math.floor(r() * table.length)]; inv[b] = (inv[b] || 0) + (b === 'spick' ? 1 : 2);
  updateInventoryUI(); scheduleSave();
  toast('Сундук: +' + a + ' ×' + (a === 'spick' ? 1 : 2) + ', +' + b + ' ×' + (b === 'spick' ? 1 : 2));
}


function encodeTiles() {
  let bin = '';
  const CH = 8192;
  for (let i = 0; i < tiles.length; i += CH) {
    bin += String.fromCharCode.apply(null, tiles.subarray(i, i + CH));
  }
  return btoa(bin);
}
// Run-length encoding keeps a full 512×512×56 world within browser storage quotas.
function encodeTilesRle() {
  const bytes = [];
  for (let i = 0; i < tiles.length;) {
    const value = tiles[i]; let run = 1;
    while (run < 255 && i + run < tiles.length && tiles[i + run] === value) run++;
    bytes.push(run, value); i += run;
  }
  let bin = '';
  for (let i = 0; i < bytes.length; i += 8192) bin += String.fromCharCode.apply(null, bytes.slice(i, i + 8192));
  return btoa(bin);
}
function decodeTilesRle(bin) {
  if (bin.length % 2) throw new Error('Invalid world');
  const bytes = new Uint8Array(WORLD_W * WORLD_H * WORLD_D); let offset = 0;
  for (let i = 0; i < bin.length; i += 2) {
    const run = bin.charCodeAt(i), value = bin.charCodeAt(i + 1);
    if (!run || offset + run > bytes.length || value > T.SPRUCE_LEAVES) throw new Error('Invalid world');
    bytes.fill(value, offset, offset + run); offset += run;
  }
  if (offset !== bytes.length) throw new Error('Incomplete world');
  return bytes;
}
function serialize() {
  return JSON.stringify({
    seed, tilesRleB64: encodeTilesRle(), decor: Array.from(decorByKey.values()),
    player: { x: player.pos.x, y: player.pos.y, z: player.pos.z, yaw: player.yaw, pitch: player.pitch, fly: player.fly },
    stats, tool, inv, health, hotbarSlots, inventoryStacks, selectedSlot, voxelTrees: Array.from(voxelTrees.values()),
  });
}
let saveTimer = 0;
function scheduleSave() { clearTimeout(saveTimer); saveTimer = setTimeout(() => saveWorld(false), 400); }

const fallingVoxelTrees = [];
const fallingVoxelGeometry = new THREE.BoxGeometry(1, 1, 1);
const fallingVoxelMaterials = new Map();
function fallingVoxelMaterial(tile) {
  if (!fallingVoxelMaterials.has(tile)) {
    const material = face => new THREE.MeshBasicMaterial({ map: texFromImage(images[blockTexName(tile, {kind: face}, 1)]) });
    const side = material('side'), top = material('top');
    fallingVoxelMaterials.set(tile, [side, side, top, top, side, side]);
  }
  return fallingVoxelMaterials.get(tile);
}
function startVoxelTreeFall(key) {
  const d = voxelTrees.get(key); if (!d) return false;
  const group = new THREE.Group(), crown = new THREE.Group(), changed = [];
  let logs = 0;
  // The pivot is at the centre of the stump, so the trunk and crown tip together.
  const dx = d.x + .5 - player.pos.x, dz = d.z + .5 - player.pos.z;
  const len = Math.hypot(dx, dz), direction = len > .001 ? { x: dx / len, z: dz / len } : { x: 1, z: 0 };
  const crownCells = treeCells(d).filter(p => p.kind === 'leaves');
  const crownY = crownCells.length ? crownCells.reduce((sum, p) => sum + p.y - d.gy - .5, 0) / crownCells.length : 0;
  group.position.set(d.x + .5, d.gy + 1, d.z + .5);
  group.rotation.y = Math.atan2(direction.z, -direction.x);
  crown.position.set(0, crownY, 0); group.add(crown);
  for (const p of treeCells(d)) {
    if (!inWorld(p.x, p.y, p.z)) continue;
    const id = idx(p.x, p.y, p.z);
    if (treeBlockOwners.get(id) !== key || tiles[id] !== p.tile) continue;
    const mesh = new THREE.Mesh(fallingVoxelGeometry, fallingVoxelMaterial(p.tile));
    const y = p.y - d.gy - .5;
    mesh.position.set(p.x - d.x, p.kind === 'leaves' ? y - crownY : y, p.z - d.z);
    (p.kind === 'leaves' ? crown : group).add(mesh);
    if (p.kind === 'log') logs++;
    tiles[id] = T.AIR; treeBlockOwners.delete(id); changed.push(p);
  }
  voxelTrees.delete(key); refreshTreeChunks(changed); scene.add(group);
  fallingVoxelTrees.push({ group, crown, time: 0, d, logs, direction, impacted: false });
  return true;
}
function updateFallingVoxelTrees(dt) {
  for (let i = fallingVoxelTrees.length - 1; i >= 0; i--) {
    const f = fallingVoxelTrees[i]; f.time += dt;
    const pose = treeFallPose(f.time);
    f.group.rotation.z = pose.angle;
    f.group.position.y = f.d.gy + 1 + Math.max(0, Math.sin(pose.angle)) * .5;
    f.crown.scale.y = 1 - pose.compression;
    f.crown.rotation.z = Math.sin(f.time * 9) * .025 * (pose.impact ? Math.exp(-(f.time - 1.62) * 5) : 1);
    if (pose.impact && !f.impacted) {
      f.impacted = true;
      const reach = Math.max(1, f.logs - 1);
      const x = Math.max(0, Math.min(WORLD_W - 1, Math.floor(f.d.x + f.direction.x * reach)));
      const z = Math.max(0, Math.min(WORLD_D - 1, Math.floor(f.d.z + f.direction.z * reach)));
      const y = Math.max(0, groundTopAt(x, z, WORLD_H - 1) - 1);
      spawnBreakParticles({type: 'block', tile: TREE_BLOCKS[f.d.type].log, cell: [x, y, z]}, 9);
      playBreak('log');
    }
    if (!pose.done) continue;
    scene.remove(f.group); fallingVoxelTrees.splice(i, 1);
    for (let n = 0; n < f.logs; n++) {
      const x = Math.max(.5, Math.min(WORLD_W - .5, f.d.x + .5 + f.direction.x * n * .8));
      const z = Math.max(.5, Math.min(WORLD_D - .5, f.d.z + .5 + f.direction.z * n * .8));
      const y = groundTopAt(Math.floor(x), Math.floor(z), WORLD_H - 1);
      spawnDrop(TREE_BLOCKS[f.d.type].item, x, y + .6, z);
    }
    const sx = Math.max(.5, Math.min(WORLD_W - .5, f.d.x + .5 + f.direction.x * f.logs * .8));
    const sz = Math.max(.5, Math.min(WORLD_D - .5, f.d.z + .5 + f.direction.z * f.logs * .8));
    spawnDrop(f.d.type, sx, groundTopAt(Math.floor(sx), Math.floor(sz), WORLD_H - 1) + .6, sz);
  }
}
function clearFallingVoxelTrees() { for (const f of fallingVoxelTrees) scene.remove(f.group); fallingVoxelTrees.length = 0; }

function startTreeFall(d) {
  decorByKey.delete(d.x + ',' + d.z);
  spawnDrop(d.type, d.x + .5, d.gy + 1.2, d.z + .5);
  rebuildDecor();
}
let invOpen = false;
function toggleInventory(force) {
  const ov = $('inv-overlay'); if (!ov) return;
  invOpen = (force === undefined) ? !invOpen : !!force;
  craftCells = Array(9).fill(null); selectedItem = null; selectedFrom = null;
  $('recipe-panel').hidden = true; $('recipe-toggle').setAttribute('aria-expanded', 'false');
  ov.hidden = !invOpen;
  if (invOpen) { heldAction = null; for (const key of Object.keys(keys)) keys[key] = false; if (document.pointerLockElement) document.exitPointerLock(); }
  else { craftingAtWorkbench = false; if (started) tryLock(); }
  updateInventoryUI();
}

const TREE_GROW_MS = 12; // seconds until a planted sapling can first grow
let treeGrowCheckAt = 0;
function growPlantedTrees() {
  const now = Date.now();
  if (now < treeGrowCheckAt) return;
  treeGrowCheckAt = now + 500;
  const near = d => (d.x - player.pos.x) ** 2 + (d.z - player.pos.z) ** 2 <= 48 ** 2;
  const candidates = [];
  for (const d of decorByKey.values()) if (isTreeType(d.type) && (d.stage || 1) === 1 && d.nextGrowAt && now >= d.nextGrowAt && near(d)) candidates.push({d, stage: 2});
  for (const d of voxelTrees.values()) if (d.stage === 2 && d.nextGrowAt && now >= d.nextGrowAt && near(d)) candidates.push({d, stage: 3});
  candidates.sort((a, b) => ((a.d.x - player.pos.x) ** 2 + (a.d.z - player.pos.z) ** 2) - ((b.d.x - player.pos.x) ** 2 + (b.d.z - player.pos.z) ** 2));
  for (const {d, stage} of candidates.slice(0, 2)) if (!materializeTree(d, stage)) d.nextGrowAt = now + 10000;
}
// Upgrade only pre-existing natural saplings, never planted or built blocks, near the view.
function promoteNearbyNaturalTrees(allowNew = false) {
  const px = player.pos.x, pz = player.pos.z, fx = -Math.sin(player.yaw), fz = -Math.cos(player.yaw);
  const visible = d => {
    const dx = d.x + .5 - px, dz = d.z + .5 - pz, dist = Math.hypot(dx, dz);
    return dist >= 6 && dist <= 30 && (dx * fx + dz * fz) / dist > .4;
  };
  let count = [...voxelTrees.values()].filter(visible).length;
  if (count >= 2) return;
  const natural = [...decorByKey.values()].filter(d => isTreeType(d.type) && !d.planted && visible(d));
  natural.sort((a, b) => Math.hypot(a.x - px, a.z - pz) - Math.hypot(b.x - px, b.z - pz));
  for (const d of natural) if (materializeTree(d, 2, true, true) && ++count >= 2) return;
  if (!allowNew) return;
  // Only a freshly generated world may receive a new tree in otherwise empty space.
  for (let r = 8; r <= 25; r += 2) for (let dx = -r; dx <= r; dx++) for (const dz of [-r, r]) {
    const x = Math.floor(px) + dx, z = Math.floor(pz) + dz;
    if (x < 3 || z < 3 || x >= WORLD_W - 3 || z >= WORLD_D - 3 || decorByKey.has(x + ',' + z) || voxelTrees.has(x + ',' + z)) continue;
    const gy = groundTopAt(x, z, WORLD_H - 1) - 1;
    const d = {x, z, gy, type: 'oak', variant: 1, stage: 1};
    if (visible(d) && materializeTree(d, 2, true, true) && ++count >= 2) return;
  }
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
    let bytes;
    if (data.tilesRleB64) bytes = decodeTilesRle(atob(data.tilesRleB64));
    else {
      const bin = atob(data.tilesB64 || '');
      if (bin.length !== WORLD_W * WORLD_H * WORLD_D) return false;
      bytes = new Uint8Array(bin.length);
      for (let i = 0; i < bin.length; i++) bytes[i] = bin.charCodeAt(i);
    }
    seed = (data.seed >>> 0) || 20261219;
    tiles = bytes;
    decorByKey = new Map(); voxelTrees = new Map(); treeBlockOwners = new Map();
    for (const d of data.decor || []) if (d && d.x >= 0 && d.x < WORLD_W && d.z >= 0 && d.z < WORLD_D) decorByKey.set(d.x + ',' + d.z, d);
    if (data.player) {
      player.pos.set(data.player.x, data.player.y, data.player.z);
      player.yaw = data.player.yaw ?? 0.7;
      player.pitch = data.player.pitch ?? -0.12;
      player.fly = !!data.player.fly;
    }
    if (data.stats) stats = data.stats;
    if (typeof data.health === 'number') health = data.health;
    if (data.tool) tool = data.tool;
    if (data.inv) inv = Object.assign(starterInventory(), data.inv);
    inventoryStacks = Array(36).fill(null);
    if (Array.isArray(data.inventoryStacks)) {
      inventoryStacks = Array.from({length: 36}, (_, i) => {
        const v = data.inventoryStacks[i];
        return v && itemDef(v.type) && Number.isSafeInteger(v.count) && v.count > 0 ? {type: v.type, count: v.count} : null;
      });
    } else if (Array.isArray(data.hotbarSlots)) {
      const remaining = {...inv};
      data.hotbarSlots.slice(0, 9).forEach((type, i) => {
        if (itemDef(type) && remaining[type] > 0) { const n = Math.min(STACK_LIMIT, remaining[type]); inventoryStacks[i] = {type, count: n}; remaining[type] -= n; }
      });
    }
    selectedSlot = Number.isInteger(data.selectedSlot) ? Math.max(0, Math.min(8, data.selectedSlot)) : 0;
    pruneDecor();
    restoreVoxelTrees(data.voxelTrees);
    convertLegacyTrees(true);
    promoteNearbyNaturalTrees(false);
    return true;
  } catch (err) {
    return false;
  }
}

/* ------------------------------------------------------------ звук: синтезируется WebAudio, звуковых файлов нет */
let audioCtx = null, masterGain = null, noiseBuffer = null, lastErrorAt = 0;
let soundOn = true;
try { soundOn = localStorage.getItem('pixel-world-sound') !== '0'; } catch (err) { /* оставим включённым */ }

function ensureAudio() {
  try {
    if (!audioCtx) {
      const AC = window.AudioContext || window.webkitAudioContext;
      if (!AC) return false;
      audioCtx = new AC();
      masterGain = audioCtx.createGain();
      masterGain.gain.value = 0.45;
      masterGain.connect(audioCtx.destination);
    }
    if (audioCtx.state === 'suspended') audioCtx.resume();
    return true;
  } catch (err) {
    return false;
  }
}
function audioReady() { return soundOn && !!audioCtx; }
function tone(type, f0, f1, dur, vol, delay = 0) {
  if (!audioReady()) return;
  try {
    const t = audioCtx.currentTime + delay;
    const osc = audioCtx.createOscillator();
    const g = audioCtx.createGain();
    osc.type = type;
    osc.frequency.setValueAtTime(Math.max(20, f0), t);
    osc.frequency.exponentialRampToValueAtTime(Math.max(20, f1), t + dur);
    g.gain.setValueAtTime(vol, t);
    g.gain.exponentialRampToValueAtTime(0.001, t + dur);
    osc.connect(g); g.connect(masterGain);
    osc.start(t); osc.stop(t + dur + 0.02);
  } catch (err) { /* звук не критичен */ }
}
function noiseHit(dur, vol, type, freq, q = 1, delay = 0) {
  if (!audioReady()) return;
  try {
    if (!noiseBuffer) {
      const rand = engineRng(987654);
      noiseBuffer = audioCtx.createBuffer(1, audioCtx.sampleRate, audioCtx.sampleRate);
      const data = noiseBuffer.getChannelData(0);
      for (let i = 0; i < data.length; i++) data[i] = rand() * 2 - 1;
    }
    const t = audioCtx.currentTime + delay;
    const src = audioCtx.createBufferSource();
    src.buffer = noiseBuffer;
    src.playbackRate.value = 0.9 + Math.random() * 0.25;
    const filt = audioCtx.createBiquadFilter();
    filt.type = type; filt.frequency.value = freq; filt.Q.value = q;
    const g = audioCtx.createGain();
    g.gain.setValueAtTime(vol, t);
    g.gain.exponentialRampToValueAtTime(0.001, t + dur);
    src.connect(filt); filt.connect(g); g.connect(masterGain);
    src.start(t, Math.random() * 0.5); src.stop(t + dur + 0.02);
  } catch (err) { /* звук не критичен */ }
}
function playBreak(kind) {
  if (kind === 'decor') {
    noiseHit(0.18, 0.22, 'bandpass', 2200, 1.2);
    tone('sine', 700, 300, 0.08, 0.05);
  } else if (kind === 'grass') {
    noiseHit(0.16, 0.5, 'lowpass', 900);
    tone('sine', 190, 70, 0.14, 0.32);
  } else {
    noiseHit(0.18, 0.55, 'lowpass', 600);
    tone('triangle', 140, 55, 0.16, 0.38);
  }
}
function playPlace() {
  noiseHit(0.07, 0.32, 'bandpass', 1000, 1);
  tone('triangle', 210, 120, 0.08, 0.22);
}
function playPlant() {
  tone('sine', 480, 920, 0.12, 0.16);
  noiseHit(0.08, 0.1, 'highpass', 1800);
}
function playStep(alt) {
  noiseHit(0.05, 0.09, 'lowpass', alt ? 500 : 650);
}
function playSwing() {
  noiseHit(0.09, 0.06, 'bandpass', 1400, 0.8);
}
function playJump() {
  noiseHit(0.12, 0.07, 'bandpass', 900, 0.8);
  tone('sine', 300, 430, 0.1, 0.04);
}
function playLand(k) {
  noiseHit(0.12, 0.3 * k, 'lowpass', 500);
  tone('sine', 120, 60, 0.12, 0.28 * k);
}
function playError() {
  const now = performance.now();
  if (now - lastErrorAt < 180) return;
  lastErrorAt = now;
  tone('square', 140, 110, 0.07, 0.1);
}
function playSelect() {
  tone('square', 1250, 1250, 0.03, 0.045);
}
function playChime() {
  tone('sine', 660, 660, 0.1, 0.12);
  tone('sine', 880, 880, 0.14, 0.12, 0.09);
}
function playPickup() {
  tone('sine', 700, 1150, 0.09, 0.14);
}
function playCraft() {
  noiseHit(0.06, 0.18, 'bandpass', 900, 1);
  tone('triangle', 500, 720, 0.09, 0.14, 0.03);
  tone('sine', 880, 880, 0.1, 0.09, 0.1);
}
function playMineTick() {
  noiseHit(0.04, 0.08, 'bandpass', 800, 1);
}
function setSoundOn(v) {
  soundOn = v;
  try { localStorage.setItem('pixel-world-sound', v ? '1' : '0'); } catch (err) { /* не критично */ }
  const btn = $('btn-sound');
  if (btn) {
    btn.textContent = v ? '🔊' : '🔇';
    btn.setAttribute('aria-pressed', String(v));
    btn.title = v ? 'Звук включён (M)' : 'Звук выключен (M)';
  }
  if (v) { ensureAudio(); playChime(); }
}
// первый жест пользователя создаёт AudioContext (политика браузеров)
document.addEventListener('pointerdown', () => ensureAudio(), { passive: true });
document.addEventListener('keydown', () => ensureAudio());

/* ------------------------------------------------------------ UI */
let tool = null;
let toastTimer = 0;
function toast(text) {
  const el = $('toast');
  el.textContent = text;
  el.classList.add('show');
  clearTimeout(toastTimer);
  toastTimer = setTimeout(() => el.classList.remove('show'), 2400);
}
function updateStatLabel() { const el = $('stat-label'); if (el) el.textContent = stats.broken + ' / ' + stats.placed; }
function selectTool(name) {
  tool = name;
  document.querySelectorAll('[data-tool]').forEach((b) => b.setAttribute('aria-pressed', String(b.dataset.tool === name)));
  const hint = $('tool-hint'); if (hint) hint.textContent = TOOL_HINTS[name] || '';
  for (const [key, obj] of Object.entries(handObjects)) obj.visible = key === name;
  playSelect();
}
document.addEventListener('click', (e) => {
  const btn = e.target.closest && e.target.closest('button[data-tool]');
  if (btn) selectTool(btn.dataset.tool);
});
async function requestGameFullscreen() {
  if (document.fullscreenElement) return true;
  const root = document.documentElement;
  if (!root.requestFullscreen) return false;
  try { await root.requestFullscreen(); return true; } catch (_) { return false; }
}
$('btn-fullscreen').addEventListener('click', async () => {
  if (document.fullscreenElement) {
    try { await document.exitFullscreen(); } catch (_) { /* браузер запретил выход */ }
  } else if (!await requestGameFullscreen()) toast('Полный экран недоступен в этом браузере');
});
document.addEventListener('fullscreenchange', () => {
  const btn = $('btn-fullscreen');
  btn.setAttribute('aria-label', document.fullscreenElement ? 'Выйти из полного экрана' : 'Полный экран');
  btn.title = btn.getAttribute('aria-label');
  resize();
});
$('btn-sound').addEventListener('click', () => setSoundOn(!soundOn));
$('btn-save').addEventListener('click', () => { saveWorld(true); playChime(); });
$('btn-inv-close').addEventListener('click', () => toggleInventory(false));
$('inv-overlay').addEventListener('click', (e) => { if (e.target === $('inv-overlay')) toggleInventory(false); });
$('btn-new').addEventListener('click', async () => {
  if (!confirm('Создать новый мир? Текущее сохранение будет заменено.')) return;
  started = false; heldAction = null; clearTimeout(saveTimer);
  for (const key of Object.keys(keys)) keys[key] = false;
  if (document.pointerLockElement) document.exitPointerLock();
  $('start-overlay').hidden = false; $('loading-content').hidden = false;
  $('loading-status').textContent = 'Создаём мир…';
  await new Promise(resolve => requestAnimationFrame(() => setTimeout(resolve, 0)));
  for (const d of drops) scene.remove(d.mesh); drops.length = 0; clearBreakParticles(); clearFallingVoxelTrees();
  generateWorld(Math.floor(Math.random() * 1000000000));
  $('loading-status').textContent = 'Строим ландшафт…';
  await new Promise(resolve => requestAnimationFrame(() => setTimeout(resolve, 0)));
  rebuildWorld(); spawnMobs();
  health = 100; updateHealthHUD(); updateInventoryUI(); updateStatLabel();
  saveWorld(false);
  started = true; $('start-overlay').hidden = true;
  $('lock-chip').hidden = coarsePointer;
  playChime(); toast('Новый 3D-мир: сид ' + seed);
});

/* ------------------------------------------------------------ обзор: pointer lock + перетаскивание */
let started = false;
let pointerLocked = false;
let dragging = false, dragLast = null, dragStart = null, dragButton = 0;
let heldAction = null;              // 'break' | 'place' — зажато, повторяется в цикле
let lastActionAt = 0;
const coarsePointer = window.matchMedia && window.matchMedia('(pointer: coarse)').matches;

function tryLock() {
  if (coarsePointer) return;
  const c = renderer.domElement;
  try {
    const r = c.requestPointerLock && c.requestPointerLock();
    if (r && typeof r.catch === 'function') r.catch(() => {});
  } catch (err) { /* останемся в режиме перетаскивания */ }
}
document.addEventListener('pointerlockchange', () => {
  pointerLocked = document.pointerLockElement === renderer.domElement;
  $('lock-chip').hidden = pointerLocked || !started || coarsePointer;
  if (pointerLocked) $('start-overlay').hidden = true;
});
let beginWorld;
const lobbyChoice = new Promise(resolve => { beginWorld = resolve; });
$('btn-play').addEventListener('click', () => { requestGameFullscreen(); beginWorld(false); }, { once: true });
$('btn-lobby-new').addEventListener('click', () => {
  if (hasStoredWorld() && !confirm('Создать новый мир? Текущее сохранение будет заменено.')) return;
  requestGameFullscreen(); beginWorld(true);
});
function hasStoredWorld() { try { return !!localStorage.getItem(SAVE_KEY); } catch (_) { return false; } }
$('lock-chip').addEventListener('click', tryLock);

function rotateView(dx, dy) {
  player.yaw -= dx * 0.0023;
  player.pitch = Math.max(-1.55, Math.min(1.55, player.pitch - dy * 0.0023));
}
document.addEventListener('mousemove', (e) => {
  if (pointerLocked) rotateView(e.movementX, e.movementY);
});
const canvasEl = renderer.domElement;
canvasEl.addEventListener('contextmenu', (e) => e.preventDefault());
canvasEl.addEventListener('pointerdown', (e) => {
  if (!started || $('start-overlay').hidden === false) return;
  dragLast = { x: e.clientX, y: e.clientY };
  dragStart = { x: e.clientX, y: e.clientY, t: performance.now() };
  dragButton = e.button;
  dragging = true;
  canvasEl.setPointerCapture && e.pointerId !== undefined && canvasEl.setPointerCapture(e.pointerId);
  if (e.pointerType !== 'touch') {
    heldAction = e.button === 2 ? 'place' : 'break';
    lastActionAt = 0;   // действие сразу в цикле; добыча идёт удержанием в mineTick
  }
});
canvasEl.addEventListener('pointermove', (e) => {
  if (!dragging || pointerLocked || !dragLast) return;
  rotateView(e.clientX - dragLast.x, e.clientY - dragLast.y);
  dragLast = { x: e.clientX, y: e.clientY };
});
canvasEl.addEventListener('pointerup', (e) => {
  const wasDragging = dragging;
  dragging = false;
  heldAction = null;
  if (!started || !wasDragging || !dragStart) return;
  const moved = Math.hypot(e.clientX - dragStart.x, e.clientY - dragStart.y);
  const quick = performance.now() - dragStart.t < 300;
  dragStart = null;
  // Быстрый тап по экрану на телефоне ставит выбранное; добыча на телефоне — кнопка с киркой.
  if (e.pointerType === 'touch' && moved < 7 && quick) { if (tool === 'sword' || tool === 'isword') attackMob(); else doPlace(); }
});
canvasEl.addEventListener('pointercancel', () => { dragging = false; heldAction = null; });
canvasEl.addEventListener('wheel', (e) => {
  e.preventDefault();
  selectSlot((selectedSlot + (e.deltaY > 0 ? 1 : -1) + 9) % 9);
}, { passive: false });

/* ------------------------------------------------------------ клавиатура и сенсорные кнопки */
window.addEventListener('keydown', (e) => {
  if (!started) return;
  const code = e.code;
  if (invOpen && code !== 'KeyE' && code !== 'Escape') return;
  if (code === 'KeyW' || code === 'ArrowUp') { keys.forward = true; e.preventDefault(); }
  else if (code === 'KeyS' && (e.ctrlKey || e.metaKey)) { e.preventDefault(); saveWorld(true); }
  else if (code === 'KeyS' || code === 'ArrowDown') { keys.back = true; e.preventDefault(); }
  else if (code === 'KeyA' || code === 'ArrowLeft') { keys.left = true; e.preventDefault(); }
  else if (code === 'KeyD' || code === 'ArrowRight') { keys.right = true; e.preventDefault(); }
  else if (code === 'Space') { keys.jump = true; e.preventDefault(); }
  else if (code === 'ShiftLeft' || code === 'ShiftRight') keys.sprint = true;
  else if (code === 'KeyF' && !e.repeat) {
    player.fly = !player.fly;
    if (player.fly) player.vel.y = 0;
    toast(player.fly ? 'Полёт включён: пробел вверх, Shift вниз' : 'Полёт выключен');
  } else if (code === 'KeyM' && !e.repeat) {
    setSoundOn(!soundOn);
    toast(soundOn ? 'Звук включён' : 'Звук выключен');
  } else if (code === 'KeyE' && !e.repeat) {
    craftingAtWorkbench = false; toggleInventory();
  } else if (code === 'Escape') {
    if (invOpen) toggleInventory(false);
  } else if (KEY_CODES.slice(0, 9).includes(code)) selectSlot(KEY_CODES.indexOf(code));
});
window.addEventListener('keyup', (e) => {
  const code = e.code;
  if (code === 'KeyW' || code === 'ArrowUp') keys.forward = false;
  else if (code === 'KeyS' || code === 'ArrowDown') keys.back = false;
  else if (code === 'KeyA' || code === 'ArrowLeft') keys.left = false;
  else if (code === 'KeyD' || code === 'ArrowRight') keys.right = false;
  else if (code === 'Space') keys.jump = false;
  else if (code === 'ShiftLeft' || code === 'ShiftRight') keys.sprint = false;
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
[['btn-break', 'break'], ['btn-place', 'place']].forEach(([id, action]) => {
  const btn = $(id);
  if (!btn) return;
  btn.addEventListener('pointerdown', (e) => { e.preventDefault(); heldAction = action; lastActionAt = 0; });
  const off = () => { if (heldAction === action) heldAction = null; };
  btn.addEventListener('pointerup', off);
  btn.addEventListener('pointerleave', off);
  btn.addEventListener('pointercancel', off);
});

/* ------------------------------------------------------------ размер */
function resize() {
  const w = stageEl.clientWidth, h = stageEl.clientHeight;
  if (!w || !h) return;
  renderer.setSize(w, h, false);
  camera.aspect = w / h;
  camera.updateProjectionMatrix();
}
if (typeof ResizeObserver === 'function') new ResizeObserver(resize).observe(stageEl);
window.addEventListener('resize', resize);

/* ------------------------------------------------------------ загрузка и старт */
function loadImage(name) {
  return new Promise((resolve) => {
    const img = new Image();
    img.onload = () => {
      // Minecraft foliage files are greyscale and receive their biome colour at render time.
      const foliageTint = { 'oak-leaves': [0x62, 0xa9, 0x37], 'birch-leaves': [0x80, 0xa7, 0x55], 'spruce-leaves': [0x61, 0x99, 0x61] }[name];
      if (!foliageTint) images[name] = img;
      else {
        const canvas = document.createElement('canvas'); canvas.width = canvas.height = 16;
        const ctx = canvas.getContext('2d'); ctx.drawImage(img, 0, 0);
        const pixels = ctx.getImageData(0, 0, 16, 16);
        for (let i = 0; i < pixels.data.length; i += 4)
          for (let c = 0; c < 3; c++) pixels.data[i + c] = Math.round(pixels.data[i + c] * foliageTint[c] / 255);
        ctx.putImageData(pixels, 0, 0); images[name] = canvas;
      }
      resolve();
    };
    img.onerror = () => resolve();
    img.src = 'assets/' + name + '.png';
  });
}

$('btn-play').textContent = hasStoredWorld() ? '▶ Продолжить мир' : '▶ Играть';
const createNew = await lobbyChoice;
$('lobby-content').hidden = true; $('loading-content').hidden = false;
const loadingFrame = () => new Promise(resolve => requestAnimationFrame(() => setTimeout(resolve, 0)));
await loadingFrame();
await Promise.all(TEXTURES.concat(MOB_TEXTURES).map(loadImage));
await waitEngine();
$('loading-status').textContent = createNew ? 'Создаём мир…' : 'Загружаем мир…';
await loadingFrame();
const hadSave = !createNew && loadWorld();
if (!hadSave) generateWorld(createNew ? Math.floor(Math.random() * 1000000000) : seed);
$('loading-status').textContent = 'Строим ландшафт…';
await loadingFrame();
buildAtlas();
buildHand();
buildDropMaterials();
buildCrackTextures();
buildMobMaterials();
buildInventoryUI();
buildCraftUI();
updateInventoryUI();
rebuildWorld();
spawnMobs();
updateHealthHUD();
resize();
selectTool(tool);
const seedLabel = $('seed-label'); if (seedLabel) seedLabel.textContent = String(seed);
updateStatLabel();
if (!hadSave) toast('Зажми ЛКМ по блоку, чтобы добыть его. Добыча падает в инвентарь — ПКМ ставит оттуда.');
$('btn-sound').textContent = soundOn ? '🔊' : '🔇';
$('btn-sound').setAttribute('aria-pressed', String(soundOn));
$('btn-sound').title = soundOn ? 'Звук включён (M)' : 'Звук выключен (M)';
if (createNew) saveWorld(true);
started = true; $('start-overlay').hidden = true;
$('btn-save').disabled = false; $('btn-new').disabled = false;
if (coarsePointer) $('lock-chip').hidden = true;
else $('lock-chip').hidden = false;

const sunDir = new THREE.Vector3();
let last = performance.now();
let acc = 0;
const STEP = 1 / 120;
let hudTimer = 0;
let lastStepIdx = -1;
const DEFAULT_HINT = 'Клик — захватить мышь · WASD идти · пробел прыжок · ЛКМ/ПКМ ломать и ставить';

function animate(now) {
  requestAnimationFrame(animate);
  if (!started) { last = now; return; }
  const dt = Math.min(0.1, (now - last) / 1000);
  last = now;

  const vyBefore = player.vel.y;
  const groundedBefore = player.grounded;
  acc += dt;
  let hSpeed = 0;
  while (acc >= STEP) { hSpeed = stepPhysics(STEP); acc -= STEP; }
  if (player.grounded && !groundedBefore && vyBefore < -6) {
    playLand(Math.min(1, Math.abs(vyBefore) / 16));
  }
  if (player.grounded && hSpeed > 0.5) {
    const si = Math.floor(player.bobPhase * 1.3);
    if (si !== lastStepIdx) { lastStepIdx = si; playStep(si % 2 === 0); }
  }

  // повтор действий при зажатой кнопке
  if (heldAction === 'break' && tool === 'eraser') {
    if (now - lastActionAt > 220) { lastActionAt = now; doBreak(); }
    if (mineKey) resetMine();
  } else if (heldAction === 'break') {
    if (tool === 'sword' || tool === 'isword') {
      attackMob();
    } else {
    const am = aimMob();
    const vh = am ? raycastVoxel() : null;
    if (am && (!vh || am.dist <= vh.dist + 0.4)) {
      if (now - am.mob.lastPushAt > 380) pushMob(am.mob, now);
      if (mineKey) resetMine();
    } else {
      mineTick(dt);
    }
    }
  } else {
    if (mineKey) resetMine();
    if (heldAction === 'place' && now - lastActionAt > 220) { lastActionAt = now; doPlace(); }
  }
  spreadGrass(dt);
  updateBreakParticles(dt);
  updateDrops(dt, now / 1000);
  updateFallingVoxelTrees(dt);
  growPlantedTrees(now / 1000);
  updateMobs(dt, now);

  const bob = player.grounded && hSpeed > 0.5 ? Math.sin(player.bobPhase * 2) * 0.045 : 0;
  camera.position.set(player.pos.x, player.pos.y + EYE + bob, player.pos.z);
  camera.rotation.set(player.pitch, player.yaw, 0);
  const targetFov = keys.sprint && hSpeed > 1 && !player.fly ? 82 : 75;
  if (Math.abs(camera.fov - targetFov) > 0.1) {
    camera.fov += (targetFov - camera.fov) * Math.min(1, dt * 8);
    camera.updateProjectionMatrix();
  }
  camera.updateMatrixWorld();

  // рука: покачивание и взмах при действии
  if (swingT > 0) swingT = Math.max(0, swingT - dt * 3.2);
  handGroup.rotation.x = -Math.sin((1 - swingT) * Math.PI) * 0.85;
  handGroup.position.y = -0.46 + (player.grounded && hSpeed > 0.5 ? Math.abs(Math.sin(player.bobPhase * 2)) * 0.03 : 0);

  // цель и подсказка
  const hit = raycastVoxel();
  if (hit) {
    highlight.visible = true;
    highlight.position.set(hit.cell[0] + 0.5, hit.cell[1] + 0.5, hit.cell[2] + 0.5);
    highlight.material.color.set(hit.type === 'block' && hit.tile === T.BEDROCK ? 0xff5555 : 0x101010);
    const label = hit.type === 'decor'
      ? (isTreeType(hit.decor.type) ? TOOL_NAMES[hit.decor.type] + ' (3 картинки)' : TOOL_NAMES[hit.decor.type])
      : (hit.tile === T.GRASS ? 'Блок травы' : hit.tile === T.DIRT ? 'Земля' : hit.tile === T.STONE ? 'Камень' : hit.tile === T.LOG ? 'Бревно' : hit.tile === T.PLANKS ? 'Доски' : hit.tile === T.STONEBRICK ? 'Каменные кирпичи' : 'Бедрок — не добывается');
    setHint(label + (hit.type === 'decor' && isTreeType(hit.decor.type) ? ' — зажми ЛКМ, чтобы срубить' : ' — ЛКМ ломать · ПКМ поставить'));
  } else {
    highlight.visible = false;
    const am = aimMob();
    setHint(am ? MOB_DEFS[am.mob.type].name + ' — зажми ЛКМ, чтобы подтолкнуть' : DEFAULT_HINT);
  }

  // статичное солнце: медленно ходит по небу (день/ночь) и не следует за камерой
  dayTime = (dayTime + dt / DAY_LENGTH) % 1;
  const sunAng = (dayTime - 0.25) * Math.PI * 2;   // 0.25 — восход, 0.5 — полдень, 0.75 — закат
  sunDir.set(Math.cos(sunAng), Math.sin(sunAng), 0.28).normalize();
  sun.position.copy(camera.position).addScaledVector(sunDir, 140);
  const daylight = Math.max(0, Math.sin(sunAng));   // 1 — полдень, 0 — ночь
  const sky = new THREE.Color(0x0a0e1c).lerp(new THREE.Color(0x87ceeb), daylight);
  scene.background.copy(sky); scene.fog.color.copy(sky);
  sun.visible = daylight > 0.04;
  const cloudsVisible = daylight > 0.15;
  for (const cloud of clouds.children) { cloud.visible = cloudsVisible; cloud.position.x += dt * 0.6; if (cloud.position.x > WORLD_W + 8) cloud.position.x = -8; }
  const nightEl = $('night-overlay'); if (nightEl) nightEl.style.opacity = String((1 - daylight) * 0.82);
  const dn = $('daynight'); if (dn) dn.textContent = daylight > 0.55 ? '☀ День' : daylight > 0.12 ? (dayTime < 0.5 ? '🌅 Утро' : '🌇 Вечер') : '🌙 Ночь';
  if (hurtFlashT > 0) { hurtFlashT = Math.max(0, hurtFlashT - dt); }
  const hf = $('hurt-flash'); if (hf) hf.classList.toggle('show', hurtFlashT > 0);

  hudTimer += dt;
  if (hudTimer > 0.15) {
    hudTimer = 0;
    const posLabel = $('pos-label'); if (posLabel) posLabel.textContent =
      Math.floor(player.pos.x) + ' · ' + Math.floor(player.pos.y) + ' · ' + Math.floor(player.pos.z) + (player.fly ? ' ✈' : '');
  }

  renderer.render(scene, camera);
}
requestAnimationFrame(animate);
