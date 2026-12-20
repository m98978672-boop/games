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
import { treeChunkVisibility } from './tree-visibility.mjs';
import { advanceWater, visibleWaterLevel } from './water-simulation.mjs';
import { planBucketFlow } from './runoff.mjs';
import { coastalWaterCells } from './waterways.mjs';
import { planChunkWindow, terrainColumn, naturalDecorAt } from './streaming-world.mjs';
import { hybridIndex, createHybridTiles } from './hybrid-world.mjs';
import { advanceRiverFlow } from './river-flow.mjs';
import { createSaveStore } from './save-store.mjs';
import { estimateChunkGrowth } from './background-simulation.mjs';
import { loadSettings, storeSettings, sanitizeSettings, LANGUAGES } from './preferences.mjs';
import { translate, applyTranslations, readOnlyNotice } from './localization.mjs';
import { itemName } from './item-localization.mjs';
import { chatText, applyChatTranslations } from './chat-localization.mjs';
import { createGlobalChat } from './global-chat.mjs';
import { damageForHit } from './combat.mjs';
import { pixelItemGeometry } from './pixel-item-geometry.mjs';
import { validBuiltPhrase, formatBuiltPhrase, phraseBuilderData } from './phrase-builder.mjs';
import { makeCorpse, corpseExpired, restoreCorpses, nearestCorpse } from './corpse-state.mjs';
import { uiText, extraText, applyUITranslations } from './ui-localization.mjs';

const WORLD_W = 512, WORLD_H = 56, WORLD_D = 512;   // x, y, z в блоках (карта ×6.5 по площади + подземелье)
const SAVE_KEY = 'pixel-world-3d-save-v4';
const preferenceStorage = (() => { try { return globalThis.localStorage; } catch (_) { return null; } })();
let settings = loadSettings(preferenceStorage, globalThis.navigator?.languages || globalThis.navigator?.language || []);
const saveStore = createSaveStore(globalThis.indexedDB, (() => { try { return globalThis.localStorage; } catch (_) { return null; } })(), SAVE_KEY);
let knownSavedWorld = false, worldWritable = true;
const T = { AIR: 0, GRASS: 1, DIRT: 2, STONE: 3, BEDROCK: 4, LOG: 5, PLANKS: 6, STONEBRICK: 7, COAL: 8, IRON: 9, CHEST: 10, WORKBENCH: 11, SAND: 12, CLAY: 13, BIRCH_LOG: 14, PINE_LOG: 15, SPRUCE_LOG: 16, OAK_LEAVES: 17, BIRCH_LEAVES: 18, PINE_LEAVES: 19, SPRUCE_LEAVES: 20, WATER: 21, WET_SOIL: 22, ICE: 23, SNOW: 24 };
const HUD_TILE_NAMES = {[T.GRASS]:'grass',[T.DIRT]:'dirt',[T.STONE]:'stone',[T.LOG]:'log',[T.PLANKS]:'planks',[T.STONEBRICK]:'stonebrick',[T.SAND]:'sand',[T.CLAY]:'clay',[T.COAL]:'coal',[T.IRON]:'iron',[T.CHEST]:'chest',[T.WORKBENCH]:'workbench',[T.BIRCH_LOG]:'birch_log',[T.PINE_LOG]:'pine_log',[T.SPRUCE_LOG]:'spruce_log',[T.OAK_LEAVES]:'oak_leaves',[T.BIRCH_LEAVES]:'birch_leaves',[T.PINE_LEAVES]:'pine_leaves',[T.SPRUCE_LEAVES]:'spruce_leaves'};
const TREE_TYPES = ['spruce', 'oak', 'birch', 'pine'];
function isTreeType(t) { return TREE_TYPES.includes(t); }
function setHint(t) { const el = document.getElementById('stage-hint'); if (el) el.textContent = t; }
const CELL = 16, ATLAS_COLS = 8;
const EYE = 1.62, P_HALF = 0.3, P_HEIGHT = 1.8;

const TEXTURES = [
  'water', 'wet-soil', 'ice', 'snow', 'bucket', 'water-bucket', 'map',
  ...['cold', 'warm'].flatMap(zone => ['top', 'block'].flatMap(face => [1,2,3].map(v => zone + '-grass-' + face + '-' + v))),
  'grass-top-1', 'grass-top-2', 'grass-top-3',
  'grass-block-1', 'grass-block-2', 'grass-block-3',
  'log', 'log-top', 'birch-log', 'birch-log-top', 'pine-log', 'pine-log-top', 'spruce-log', 'spruce-log-top', 'oak-leaves', 'birch-leaves', 'pine-leaves', 'spruce-leaves', 'planks', 'stonebrick', 'oak-trunk', 'sand', 'sand-2', 'sand-3', 'clay',
  ...['log', 'birch-log', 'pine-log', 'spruce-log'].flatMap(name => [name + '-2', name + '-3']),
  'oak-sapling', 'birch-sapling', 'pine-sapling', 'spruce-sapling',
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
  'chest', 'sword-wood', 'sword-stone', 'sword-iron', 'workbench', 'stick', 'wood-pick', 'stone-pick', 'iron-pick', 'wood-axe', 'stone-axe', 'iron-axe', 'wood-shovel', 'stone-shovel', 'iron-shovel',
];
const TOOL_HINTS = {
  bucket: 'Ведро: ПКМ по воде — набрать.',
  water_bucket: 'Ведро воды: ПКМ по земле — вылить.',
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
let streamWorld = null, streamDecorChunks = new Set(), streamWaterChunks = new Set();
let worldSimulationSeconds = 0, chunkLastSimulation = new Map();
let mapExplored = new Map(), mapMarkers = [];
const WORLD_LIMIT = 1000000;
let voxelTrees = new Map(), treeBlockOwners = new Map();
let restorationJobs = [];
let lakes = [];
let waterLevels = new Map();
let snowCells = new Map(), snowTick = 0, snowCursor = 0;
let climate = { elapsed: 0, precip: false, untilChange: 45, event: 0 };
let decorByKey = new Map();       // "x,z" -> {x, z, gy, type, variant}; gy — блок травы (его y)
let seed = 20261219;
let stats = { broken: 0, placed: 0 };
let inv = null;
function starterInventory() { return { grass: 0, dirt: 0, sand: 0, clay: 0, stone: 0, log: 0, planks: 0, stonebrick: 0, spruce: 0, oak: 0, birch: 0, pine: 0, tuft: 0, flower: 0, stick: 0, wpick: 0, spick: 0, coal: 0, iron: 0, sword: 0, ssword: 0, isword: 0, iaxe: 0, ishovel: 0, chest: 0, workbench: 0, bucket: 0, water_bucket: 0, map: 0 }; }
inv = starterInventory();
const idx = (x, y, z) => hybridIndex(x, y, z, WORLD_W, WORLD_D);
const inWorld = (x, y, z) => x >= -WORLD_LIMIT && x < WORLD_LIMIT && y >= 0 && y < WORLD_H && z >= -WORLD_LIMIT && z < WORLD_LIMIT;
function enableStreamTiles(snapshot = [], version = 2) {
  const result = createHybridTiles(tiles, seed, T, WORLD_H, snapshot, version);
  tiles = result.view; streamWorld = result.chunks;
}
function tileAt(x, y, z) {
  if (!inWorld(x,y,z)) return T.AIR;
  if (streamWorld && (x < 0 || x >= WORLD_W || z < 0 || z >= WORLD_D)) return streamWorld.get(x,y,z);
  return tiles[idx(x,y,z)];
}
function isSolid(x, y, z) {
  if (x < -WORLD_LIMIT || x >= WORLD_LIMIT || z < -WORLD_LIMIT || z >= WORLD_LIMIT || y < 0) return true;
  if (y >= WORLD_H) return false;
  const tile = tileAt(x,y,z);
  return tile !== T.AIR && tile !== T.WATER;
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

function treeSiteClear(trees, x, z) {
  for (let dz = -3; dz <= 3; dz++) for (let dx = -3; dx <= 3; dx++)
    if (Math.abs(dx) + Math.abs(dz) < 4 && trees.has((x + dx) + ',' + (z + dz))) return false;
  return true;
}
// A connected coastal sea and tidal river share one surface level.
function createContinentalWater(heights) {
  const waterY = 24, floor = waterY - 1, cells = coastalWaterCells(WORLD_W, WORLD_D);
  if (!cells.length || waterY >= WORLD_H - 1) return;
  for (const c of cells) {
    const column = c.z * WORLD_W + c.x, old = heights[column];
    for (let y = old + 1; y <= floor; y++) tiles[idx(c.x,y,c.z)] = T.DIRT;
    for (let y = floor + 1; y <= Math.max(old,waterY); y++) tiles[idx(c.x,y,c.z)] = T.AIR;
    tiles[idx(c.x,floor,c.z)] = T.SAND;
    tiles[idx(c.x,waterY,c.z)] = T.WATER;
    heights[column] = floor; c.y = waterY;
    waterLevels.set(idx(c.x,c.y,c.z), .7);
  }
  lakes.push({cells, kind:'sea', level:.7, snow:0, drySeconds:0, dried:false});
}
// Небольшие природные озёра только при создании нового мира. В старых мирах ничего не выкапываем.
function createNaturalLakes(rand, heights) {
  if (WORLD_W < 64 || WORLD_D < 64) return;
  const target = 8, margin = 6, cx = Math.floor(WORLD_W / 2), cz = Math.floor(WORLD_D / 2);
  for (let tries = 0; tries < 300 && lakes.length < target; tries++) {
    const radius = lakes.length >= 6 ? 1 : 3;
    const x = tries === 0 ? cx + 17 : margin + Math.floor(rand() * (WORLD_W - margin * 2));
    const z = tries === 0 ? cz : margin + Math.floor(rand() * (WORLD_D - margin * 2));
    if (x < margin || z < margin || x >= WORLD_W - margin || z >= WORLD_D - margin || Math.hypot(x-cx,z-cz) < 12) continue;
    if (lakes.some(l => Math.hypot(l.cells[0].x-x, l.cells[0].z-z) < 16)) continue;
    const cells = [];
    for (let dz = -radius; dz <= radius; dz++) for (let dx = -radius; dx <= radius; dx++)
      if (dx * dx + dz * dz <= radius * radius) cells.push({x:x+dx,z:z+dz});
    if (cells.some(c => tileAt(c.x, heights[c.z * WORLD_W + c.x] + 1, c.z) === T.WATER)) continue;
    const hs = cells.map(c => heights[c.z * WORLD_W + c.x]);
    const waterY = Math.min(...hs), high = Math.max(...hs);
    if (waterY < 5 || waterY >= WORLD_H - 2 || high - waterY > 2) continue;
    for (const c of cells) {
      const surface = heights[c.z * WORLD_W + c.x];
      for (let y = waterY; y <= surface; y++) tiles[idx(c.x,y,c.z)] = T.AIR;
      tiles[idx(c.x,waterY-1,c.z)] = T.DIRT;
      tiles[idx(c.x,waterY,c.z)] = T.WATER;
      heights[c.z * WORLD_W + c.x] = waterY - 1;
      c.y = waterY;
    }
    for (const c of cells) waterLevels.set(idx(c.x,c.y,c.z), .7);
    lakes.push({cells, kind: radius === 1 ? 'puddle' : 'lake', level:.7, snow:0, drySeconds:0, dried:false});
  }
}
// Three broad latitude bands with gently irregular boundaries; a temperate spawn.
function biomeAt(x, z) {
  if (x < 0 || x >= WORLD_W || z < 0 || z >= WORLD_D) return terrainColumn(seed,x,z).biome;
  const latitude = z / WORLD_D + .045 * Math.sin(x / 60);
  return latitude < .30 ? 'cold' : latitude > .70 ? 'warm' : 'temperate';
}
function worldTemperature(x = WORLD_W / 2, z = WORLD_D / 2) {
  const zone = biomeAt(x,z), offset = zone === 'cold' ? -13 : zone === 'warm' ? 13 : 0;
  return 10 + offset + 16 * Math.sin(2 * Math.PI * climate.elapsed / 600) + 6 * Math.sin(2 * Math.PI * (dayTime - .25));
}
// A weather front is patchy: neighbouring regions may be dry while it rains here.
function localPrecipitation(x, z) {
  if (!climate.precip) return false;
  if (!Number.isInteger(climate.event)) return true; // older saves/test contexts
  const gx = Math.floor(x / 96), gz = Math.floor(z / 96), event = climate.event;
  let h = Math.imul(gx + 41, 73856093) ^ Math.imul(gz + 37, 19349663) ^ Math.imul(event + 1, 83492791) ^ seed;
  h ^= h >>> 16;
  const zone = biomeAt(x,z), chance = zone === 'warm' ? 45 : zone === 'cold' ? 55 : 70;
  return (h >>> 0) % 100 < chance;
}
let climateSaveClock = 0;
function updateClimate(dt) {
  climate.elapsed = (climate.elapsed + dt) % 600;
  climate.untilChange -= dt; climateSaveClock += dt;
  if (climate.untilChange <= 0) {
    climate.precip = !climate.precip && Math.random() < .65;
    climate.event = (Number.isInteger(climate.event) ? climate.event + 1 : 1) % 1000000;
    climate.untilChange = climate.precip ? 30 + Math.random() * 25 : 45 + Math.random() * 40;
    climateSaveClock = 0; scheduleSave();
  } else if (climateSaveClock >= 20) { climateSaveClock = 0; scheduleSave(); }
}
function rainCanReach(c) {
  for (let y = c.y + 1; y < WORLD_H; y++) if (tileAt(c.x,y,c.z) !== T.AIR) return false;
  return true;
}
let lakeTick = 0, lakePersistHeat = 0;
function updateLakes(dt, force = false) {
  lakeTick += dt;
  if (lakeTick < 2 && !force) return;
  const elapsed = force ? 0 : lakeTick;
  if (!force) lakeTick = 0;
  const dirty = [];
  let changed = false, simulated = false;
  for (const lake of lakes) {
    if (!lake.cells.length) continue;
    const origin = lake.cells[Math.floor(lake.cells.length / 2)];
    let temp = worldTemperature(origin.x, origin.z), precip = localPrecipitation(origin.x, origin.z);
    // Sample a large connected sea across its extent, rather than using the weather at one end.
    let seaRain = 0, seaSnow = 0, seaSamples = 0;
    if (lake.kind === 'sea' || lake.kind === 'ocean') {
      let tempSum = 0;
      const step = Math.max(1, Math.floor(lake.cells.length / 32));
      for (let i=0; i<lake.cells.length && seaSamples<32; i+=step) {
        const c=lake.cells[i], t=worldTemperature(c.x,c.z); tempSum += t; seaSamples++;
        if (localPrecipitation(c.x,c.z) && rainCanReach(c)) { if (t <= 0) seaSnow++; else seaRain++; }
      }
      temp = tempSum / seaSamples; precip = seaRain + seaSnow > 0;
    }
    if (!Number.isFinite(lake.level)) lake.level = lake.cells.filter(c => [T.WATER,T.ICE].includes(tileAt(c.x,c.y,c.z))).length / lake.cells.length;
    if (!Number.isFinite(lake.snow)) lake.snow = 0;
    lake.drySeconds = precip ? 0 : (lake.drySeconds || 0) + elapsed;
    const oldLevel = visibleWaterLevel(lake.level);
    const sampleStep = Math.max(1, Math.ceil(lake.cells.length / 32));
    let exposedCount = 0, sampleCount = 0;
    for (let i=0; i<lake.cells.length; i+=sampleStep) { sampleCount++; if (rainCanReach(lake.cells[i])) exposedCount++; }
    const exposed = exposedCount / sampleCount;
    let next;
    if (lake.kind === 'spill') {
      if (!lake.flowing && temp > 0) lake.spillAge = Math.min(DAY_LENGTH, (lake.spillAge || 0) + elapsed);
      next = {level: lake.spillAge >= DAY_LENGTH ? 0 : lake.level, snow: 0};
      simulated = true;
    } else if (seaSamples) {
      next = advanceWater(lake, elapsed, temp, false, precip ? 0 : exposed);
      const rainLevel = next.level + elapsed * .0005 * seaRain / seaSamples;
      next.overflow += Math.max(0, rainLevel - 1);
      next.level = Math.min(1, rainLevel);
      next.snow += elapsed * .0005 * seaSnow / seaSamples;
    } else next = advanceWater(lake, elapsed, temp, precip, exposed);
    simulated ||= Math.abs(next.level-lake.level) > 0.000001 || Math.abs(next.snow-lake.snow) > 0.000001;
    if (next.overflow > 0) {
      // Preserve excess as volume until a passable outlet becomes available.
      lake.overflowVolume = (lake.overflowVolume || 0) + next.overflow * lake.cells.length;
      simulated = true;
    }
    lake.level = next.level; lake.snow = next.snow;
    const level = visibleWaterLevel(lake.level);
    let phaseChanges = 0;
    for (const c of lake.cells) {
      const id = idx(c.x,c.y,c.z), tile = tiles[id];
      if (level === 0) {
        if (tile !== T.WATER) continue;
        tiles[id] = T.AIR; waterLevels.delete(id); dirty.push(c); changed = true;
        // Высохшая мелкая стоячая вода оставляет на дне мокрую почву.
        if ((lake.kind === 'puddle' || (lake.kind === 'spill' && !lake.flowing)) && temp >= 15 && !precip && [T.DIRT,T.GRASS,T.SAND,T.CLAY].includes(tileAt(c.x,c.y-1,c.z))) {
          tiles[idx(c.x,c.y-1,c.z)] = T.WET_SOIL; dirty.push({x:c.x,y:c.y-1,z:c.z});
        }
      } else if (tile === T.AIR) {
        const bottom = tileAt(c.x,c.y-1,c.z);
        const supported = lake.kind === 'spill' || lake.naturalRunoff ? isSolid(c.x,c.y-1,c.z) : [T.DIRT,T.GRASS,T.SAND,T.CLAY,T.WET_SOIL,T.STONE].includes(bottom);
        if (!supported || decorAtCell(c.x,c.y,c.z)) continue;
        tiles[id] = T.WATER; waterLevels.set(id, level); dirty.push(c); changed = true;
      } else if (tile === T.WATER || tile === T.ICE) {
        if (phaseChanges < 16) {
          const cellTemp = seaSamples ? worldTemperature(c.x,c.z) : temp;
          if (cellTemp <= 0 && tile === T.WATER && !cellOverlapsPlayer(c.x,c.y,c.z) && !cellOverlapsMob(c.x,c.y,c.z)) {
            tiles[id] = T.ICE; dirty.push(c); phaseChanges++; changed = true;
          } else if (cellTemp > 2 && tile === T.ICE) {
            tiles[id] = T.WATER; dirty.push(c); phaseChanges++; changed = true;
          }
        }
        if (waterLevels.get(id) !== level) { waterLevels.set(id, level); dirty.push(c); changed = true; }
      }
    }
    lake.dried = level === 0;
    if (oldLevel !== level) changed = true;
  }
  if (dirty.length) queueWaterChunks(dirty);
  if (lakes.some(l => (l.kind === 'spill' || l.naturalRunoff) && l.dried && !(l.overflowVolume > 0))) lakes = lakes.filter(l => !((l.kind === 'spill' || l.naturalRunoff) && l.dried && !(l.overflowVolume > 0)));
  if (simulated) lakePersistHeat += elapsed;
  if (changed || lakePersistHeat >= 15) { lakePersistHeat = 0; scheduleSave(); }
}
// Higher probability of natural plants near all generated water bodies.
function shorelinePositions(bodies) {
  const positions = new Set();
  for (const body of bodies) for (const c of body.cells) for (let dz=-4; dz<=4; dz++) for (let dx=-4; dx<=4; dx++) {
    if (dx*dx+dz*dz > 16) continue;
    const x=c.x+dx, z=c.z+dz;
    if (x>=0 && z>=0 && x<WORLD_W && z<WORLD_D) positions.add(x+','+z);
  }
  return positions;
}
function generateWorld(newSeed) {
  streamWorld = null; streamDecorChunks = new Set(); streamWaterChunks = new Set();
  mapExplored = new Map(); mapMarkers = [];
  resetHorizon();
  worldSimulationSeconds = 0; chunkLastSimulation = new Map(); pendingCatchup.clear();
  snowCells = new Map(); snowTick = snowCursor = 0;
  restorationJobs = []; lakes = []; waterLevels = new Map(); climate = { elapsed: 0, precip: false, untilChange: 45, event: 0 };
  lakeTick = lakePersistHeat = climateSaveClock = runoffTick = runoffCursor = 0;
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
      const surfaceNoise = fine(x / WORLD_W, z / WORLD_D), zone = biomeAt(x,z);
      const surface = dist < 12 ? T.GRASS : (zone === 'warm' ? surfaceNoise > .53 : surfaceNoise > .76) ? T.SAND : surfaceNoise < .22 ? T.CLAY : T.GRASS;
      tiles[idx(x, 0, z)] = T.BEDROCK;
      for (let y = 1; y <= h; y++) {
        tiles[idx(x, y, z)] = y === h ? surface : (y >= h - 3 ? T.DIRT : T.STONE);
      }
    }
  }
  createContinentalWater(heights);
  carveCaves(rand, heights);
  placeOres(rand, heights);
  placeDungeons(rand);
  createNaturalLakes(rand, heights);
  // декор поверх травы: деревья (4 вида × 3 картинки), цветы и пучки травы
  const trees = new Set(), shoreline = shorelinePositions(lakes);
  for (let z = 2; z < WORLD_D - 2; z++) {
    for (let x = 2; x < WORLD_W - 2; x++) {
      if (Math.hypot(x - cx, z - cz) < 4) continue;
      const gy = heights[z * WORLD_W + x];
      if (tileAt(x, gy, z) !== T.GRASS) continue;
      const r = rand(), zone = biomeAt(x,z), nearWater = shoreline.has(x + ',' + z);
      const treeChance = zone === 'cold' ? .018 : zone === 'warm' ? .014 : .022;
      const flowerChance = nearWater ? (zone === 'cold' ? .08 : .14) : (zone === 'cold' ? .04 : .08);
      const tuftChance = nearWater ? (zone === 'cold' ? .28 : .48) : (zone === 'cold' ? .15 : .25);
      if (r < treeChance && treeSiteClear(trees, x, z)) {
        const tr = rand();
        const type = zone === 'cold' ? (tr < .68 ? 'spruce' : tr < .9 ? 'pine' : 'birch') : zone === 'warm' ? (tr < .8 ? 'oak' : tr < .95 ? 'pine' : 'birch') : (tr < .4 ? 'spruce' : tr < .65 ? 'oak' : tr < .85 ? 'birch' : 'pine');
        const variant = type === 'spruce' ? 1 + Math.floor(rand() * 3) : 1;
        decorByKey.set(x + ',' + z, { x, z, gy, type, variant, stage: 1 + Math.floor(rand() * 3) });
        trees.add(x + ',' + z);
      } else if (r < flowerChance) {
        decorByKey.set(x + ',' + z, { x, z, gy, type: 'flower', variant: 1 + Math.floor(rand() * 3) });
      } else if (r < tuftChance) {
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
  enableStreamTiles();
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
function treeCells(d, stage = d.stage, modern = false) {
  const version=modern ? (d.type==='oak'?3:2) : (d.shapeVersion || 1);
  return treeShape(d.type, stage, version===1, version).map(p => ({ x: d.x + p.x, y: d.gy + 1 + p.y, z: d.z + p.z, tile: TREE_BLOCKS[d.type][p.kind], kind: p.kind }));
}
function refreshTreeChunks(cells, deferred = false) {
  const chunks = new Set();
  for (const p of cells) {
    const cx = Math.floor(p.x / CHUNK), cz = Math.floor(p.z / CHUNK);
    const lx = ((p.x % CHUNK) + CHUNK) % CHUNK, lz = ((p.z % CHUNK) + CHUNK) % CHUNK;
    for (const [dx, dz] of [[0,0], ...(lx === 0 ? [[-1,0]] : []), ...(lx === CHUNK-1 ? [[1,0]] : []), ...(lz === 0 ? [[0,-1]] : []), ...(lz === CHUNK-1 ? [[0,1]] : [])]) {
      chunks.add((cx + dx) + ',' + (cz + dz));
    }
  }
  for (const key of chunks) {
    if (!chunkMeshes.has(key)) continue;
    if (deferred) pendingTreeChunkRefresh.add(key);
    else { const [cx, cz] = key.split(',').map(Number); buildChunk(cx, cz); }
  }
}
function materializeTree(d, stage, deferMesh = false, checkPlayer = true) {
  if (!TREE_BLOCKS[d.type] || tileAt(d.x, d.gy, d.z) !== T.GRASS) return false;
  const key = treeKey(d), current = voxelTrees.get(key);
  if (current && current.gy !== d.gy) return false;
  const missing = new Set(current?.missing || []);
  const oldTiles = new Map(current ? treeCells(current).map(p=>[idx(p.x,p.y,p.z),p.tile]) : []);
  const allCells = treeCells(d, stage, true);
  if (allCells.some(p => !inWorld(p.x, p.y, p.z))) return false;
  const cells = allCells.filter(p => !missing.has(idx(p.x, p.y, p.z)));
  const removeDecor = new Map();
  for (const p of cells) {
    const id = idx(p.x, p.y, p.z), existing=tileAt(p.x,p.y,p.z);
    const own = treeBlockOwners.get(id) === key && oldTiles.get(id) === existing;
    if (existing !== T.AIR && !own) return false;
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
      if (treeBlockOwners.get(id) === key) { if(tiles[id]===p.tile) {tiles[id] = T.AIR; changed.push(p);} treeBlockOwners.delete(id); }
    }
  }
  for (const k of removeDecor.keys()) decorByKey.delete(k);
  decorByKey.delete(key);
  for (const p of cells) { const id = idx(p.x, p.y, p.z); tiles[id] = p.tile; treeBlockOwners.set(id, key); changed.push(p); }
  const record = { x: d.x, z: d.z, gy: d.gy, type: d.type, stage, shapeVersion: d.type==='oak'?3:2, missing: [...missing], nextGrowAt: stage < 3 ? Date.now() + 15000 + Math.random() * 5000 : 0 };
  voxelTrees.set(key, record);
  if (!deferMesh) { refreshTreeChunks(changed, true); rebuildDecorAt([d, ...removeDecor.values()]); scheduleSave(); }
  return true;
}
function restoreVoxelTrees(saved) {
  if (!Array.isArray(saved)) return;
  for (const d of saved) {
    if (!d || !TREE_BLOCKS[d.type] || !Number.isInteger(d.x) || !Number.isInteger(d.z) || !Number.isInteger(d.gy) || ![2,3].includes(d.stage)) continue;
    const key = treeKey(d), missing = new Set(Array.isArray(d.missing) ? d.missing.filter(v => Number.isSafeInteger(v) || (typeof v === 'string' && /^@-?\d+,-?\d+,-?\d+$/.test(v))) : []);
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
    const deadline = Date.now() + 45000 + Math.random() * 45000;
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
    const validGround = d.wild ? isSolid(d.x,d.gy,d.z) : tileAt(d.x,d.gy,d.z) === T.GRASS;
    if (!validGround || tileAt(d.x,d.gy+1,d.z) !== T.AIR) decorByKey.delete(key);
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
const decorGroup = new THREE.Group();
scene.add(decorGroup);
const decorMeshes = new Map();
let decorMaterial = null;
const CHUNK = 16;
let NCX = 1, NCZ = 1;
const chunkMeshes = new Map();
// Reverse dependency index: only chunks containing trees that cross a changed
// boundary need a refresh. Updates are budgeted across frames.
const treeChunkDependents=new Map(), pendingTreeChunkRefresh=new Set();
function unregisterTreeChunkDependencies(key,mesh) {
  for(const dep of mesh?.userData?.treeDeps || []) {const set=treeChunkDependents.get(dep);set?.delete(key);if(set && !set.size)treeChunkDependents.delete(dep);}
}
function registerTreeChunkDependencies(key,mesh,deps) {
  mesh.userData ||= {};mesh.userData.treeDeps=deps;
  for(const dep of deps){let set=treeChunkDependents.get(dep);if(!set)treeChunkDependents.set(dep,set=new Set());set.add(key);}
}
function queueTreeDependencyRefresh(key) {
  for(const dependent of treeChunkDependents.get(key)||[])if(chunkMeshes.has(dependent))pendingTreeChunkRefresh.add(dependent);
}

const dirtyWaterChunks = new Set();
function queueWaterChunks(cells) {
  for (const p of cells) {
    const cx = Math.floor(p.x / CHUNK), cz = Math.floor(p.z / CHUNK);
    const lx = ((p.x % CHUNK) + CHUNK) % CHUNK, lz = ((p.z % CHUNK) + CHUNK) % CHUNK;
    const offsets = [[0,0], ...(lx === 0 ? [[-1,0]] : []), ...(lx === CHUNK-1 ? [[1,0]] : []),
      ...(lz === 0 ? [[0,-1]] : []), ...(lz === CHUNK-1 ? [[0,1]] : [])];
    for (const [dx,dz] of offsets) dirtyWaterChunks.add((cx+dx)+','+(cz+dz));
  }
}
function updateWaterMeshes() {
  for (let i=0; i<2 && dirtyWaterChunks.size; i++) {
    const key = dirtyWaterChunks.values().next().value; dirtyWaterChunks.delete(key);
    const [cx,cz] = key.split(',').map(Number); if (chunkMeshes.has(key)) buildChunk(cx,cz);
  }
}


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
  decorMaterial = new THREE.MeshBasicMaterial({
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
function blockTexName(t, face, v, biome = 'temperate') {
  if (t === T.WATER) return 'water';
  if (t === T.ICE) return 'ice';
  if (t === T.SNOW) return 'snow';
  if (t === T.WET_SOIL) return 'wet-soil';
  if (t === T.BEDROCK) return 'bedrock';
  if (t === T.STONE) return 'stone-block-' + v;
  if (t === T.SAND) return v === 1 ? 'sand' : 'sand-' + v;
  if (t === T.CLAY) return 'clay';
  if (t === T.LOG) return face.kind === 'side' ? 'log' : 'log-top';
  if (t === T.BIRCH_LOG) return face.kind === 'side' ? 'birch-log' : 'birch-log-top';
  if (t === T.PINE_LOG) return face.kind === 'side' ? 'pine-log' : 'pine-log-top';
  if (t === T.SPRUCE_LOG) return face.kind === 'side' ? 'spruce-log' : 'spruce-log-top';
  if (t === T.OAK_LEAVES) return 'oak-leaves';
  if (t === T.BIRCH_LEAVES) return 'birch-leaves';
  if (t === T.PINE_LEAVES) return 'pine-leaves';
  if (t === T.SPRUCE_LEAVES) return 'spruce-leaves';
  if (t === T.PLANKS) return 'planks';
  if (t === T.STONEBRICK) return 'stonebrick';
  if (t === T.COAL) return 'coal-block-' + v;
  if (t === T.IRON) return 'iron-block-' + v;
  if (t === T.CHEST) return 'chest';
  if (t === T.WORKBENCH) return 'workbench';
  if (t === T.GRASS && biome !== 'temperate' && face.kind !== 'bottom') return biome + '-grass-' + (face.kind === 'top' ? 'top-' : 'block-') + v;
  if (t === T.GRASS) return face.kind === 'top' ? 'grass-top-' + v : face.kind === 'bottom' ? 'dirt-block-' + v : 'grass-block-' + v;
  return 'dirt-block-' + v;
}
function buildChunk(cx, cz) {
  const x0 = cx * CHUNK, x1 = x0 + CHUNK;
  const z0 = cz * CHUNK, z1 = z0 + CHUNK;
  const pos = [], uv = [], col = [], ind = [], key=cx+','+cz, dependencies=new Set(), treeVisibility=new Map();
  const neighborsReady=[[-1,-1],[0,-1],[1,-1],[-1,0],[1,0],[-1,1],[0,1],[1,1]].every(([dx,dz])=>chunkMeshes.has((cx+dx)+','+(cz+dz)));
  function treeDrawn(t,x,y,z) {
    if(!TREE_TILE_ITEMS[t])return true;
    if(neighborsReady) {
      // Interior chunks need no per-block ownership lookup. Remember only
      // neighboring chunks touched by tree blocks, so an unload still refreshes.
      if(x>=x0 && x<x1 && z>=z0 && z<z1) {
        const dx=x===x0?-1:x===x1-1?1:0,dz=z===z0?-1:z===z1-1?1:0;
        if(dx)dependencies.add((cx+dx)+','+cz);if(dz)dependencies.add(cx+','+(cz+dz));
        if(dx && dz)dependencies.add((cx+dx)+','+(cz+dz));
      }
      return true;
    }
    const owner=treeBlockOwners.get(idx(x,y,z));if(!owner)return true;
    if(!treeVisibility.has(owner)) {
      const tree=voxelTrees.get(owner);if(!tree){treeVisibility.set(owner,true);return true;}
      const radius=tree.type==='oak' && tree.stage>=3?3:2;
      const lx=tree.x-x0,lz=tree.z-z0;
      if(lx>=radius && lx<CHUNK-radius && lz>=radius && lz<CHUNK-radius) {treeVisibility.set(owner,true);return true;}
      const result=treeChunkVisibility(treeCells(tree),new Set(tree.missing||[]),idx,CHUNK,key,chunkMeshes);
      for(const dep of result.dependencies)dependencies.add(dep);
      treeVisibility.set(owner,result.visible);
    }
    return treeVisibility.get(owner);
  }
  for (let y = 0; y < WORLD_H; y++)
    for (let z = z0; z < z1; z++)
      for (let x = x0; x < x1; x++) {
        const t = tileAt(x, y, z);
        if (t === T.AIR || (TREE_TILE_ITEMS[t] && !treeDrawn(t,x,y,z))) continue;
        const v = hash3(x, y, z) + 1, biome = t === T.GRASS ? biomeAt(x,z) : 'temperate';
        for (const face of FACES) {
          const nx = x + face.dir[0], ny = y + face.dir[1], nz = z + face.dir[2];
          const rawNeighbor = tileAt(nx,ny,nz);
          const neighbor = TREE_TILE_ITEMS[rawNeighbor] && !treeDrawn(rawNeighbor,nx,ny,nz) ? T.AIR : rawNeighbor;
          if (neighbor !== T.AIR && (t === T.WATER || neighbor !== T.WATER)) continue;
          const texName = blockTexName(t, face, v, biome);
          const base = pos.length / 3;
          for (let i = 0; i < 4; i++) {
            const c = face.corners[i];
            const surface = t === T.WATER ? (waterLevels.get(idx(x,y,z)) ?? 1) : 1;
            pos.push(x + c[0], y + c[1] * surface, z + c[2]);
            // ОДИНАКОВАЯ ориентация на всех боковых гранях: фринж травы — строго сверху
            let lu, lv;
            if (face.kind === 'side') { lu = face.dir[0] !== 0 ? c[2] : c[0]; lv = c[1]; }
            else { lu = c[0]; lv = c[2]; }
            // Rotate turf tops independently for more combinations; shared,
            // symmetric texture borders keep the rotated tiles seamless.
            if (t === T.GRASS && face.kind === 'top') {
              const turn = (Math.imul(x, 73) ^ Math.imul(z, 151) ^ (x >>> 3) ^ (z >>> 3)) & 3;
              if (turn === 1) [lu, lv] = [lv, 1 - lu];
              else if (turn === 2) { lu = 1 - lu; lv = 1 - lv; }
              else if (turn === 3) [lu, lv] = [1 - lv, lu];
            }
            // Every leaf variant must use the same original texture and tint.
            // Rotate its UVs instead of mixing in unrelated generated artwork.
            if (t === T.OAK_LEAVES || t === T.BIRCH_LEAVES || t === T.PINE_LEAVES || t === T.SPRUCE_LEAVES) {
              const turn = (Math.imul(x, 73) ^ Math.imul(y, 59) ^ Math.imul(z, 151)) & 3;
              if (turn === 1) [lu, lv] = [lv, 1 - lu];
              else if (turn === 2) { lu = 1 - lu; lv = 1 - lv; }
              else if (turn === 3) [lu, lv] = [1 - lv, lu];
            }
            uv.push(...uvOf(texName, lu, lv));
            col.push(face.shade, face.shade, face.shade);
          }
          ind.push(base, base + 1, base + 2, base + 2, base + 1, base + 3);
          // Join a higher river surface to adjacent lower water visually. The
          // ordinary side face above remains, while this fills the vertical gap.
          if (t === T.WATER && face.kind === 'side' && neighbor === T.AIR && tileAt(nx,y-1,nz) === T.WATER) {
            const lower = waterLevels.get(idx(nx,y-1,nz)) ?? 1;
            const start = pos.length / 3;
            for (const c of face.corners) {
              pos.push(x+c[0], c[1] ? y : y-1+lower, z+c[2]);
              uv.push(...uvOf(texName, face.dir[0] !== 0 ? c[2] : c[0], c[1]));
              col.push(face.shade,face.shade,face.shade);
            }
            ind.push(start,start+1,start+2,start+2,start+1,start+3);
          }
        }
      }
  const geo = new THREE.BufferGeometry();
  geo.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
  geo.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2));
  geo.setAttribute('color', new THREE.Float32BufferAttribute(col, 3));
  geo.setIndex(ind);
  let mesh = chunkMeshes.get(key);
  if (!mesh) { mesh = new THREE.Mesh(geo, blockMaterial); mesh.frustumCulled = true; chunkGroup.add(mesh); chunkMeshes.set(key, mesh); }
  else { unregisterTreeChunkDependencies(key,mesh); mesh.geometry.dispose(); mesh.geometry = geo; }
  registerTreeChunkDependencies(key,mesh,dependencies);
}
function rebuildAllChunks() {
  dirtyWaterChunks.clear();
  for (const m of chunkMeshes.values()) { chunkGroup.remove(m); m.geometry.dispose(); }
  chunkMeshes.clear();treeChunkDependents.clear();pendingTreeChunkRefresh.clear(); updateChunkWindow.cache=null;
  NCX = Math.ceil(WORLD_W / CHUNK); NCZ = Math.ceil(WORLD_D / CHUNK);
}
// перестраиваем ТОЛЬКО чанки вокруг изменённого блока — без лагов при постройке/ломке
function markBlockDirty(x, y, z) {
  const cx = Math.floor(x / CHUNK), cz = Math.floor(z / CHUNK);
  const refresh = (x,z) => { if (chunkMeshes.has(x + ',' + z)) buildChunk(x,z); };
  const lx = ((x % CHUNK) + CHUNK) % CHUNK, lz = ((z % CHUNK) + CHUNK) % CHUNK;
  refresh(cx, cz);
  if (lx === 0) refresh(cx - 1, cz);
  if (lx === CHUNK - 1) refresh(cx + 1, cz);
  if (lz === 0) refresh(cx, cz - 1);
  if (lz === CHUNK - 1) refresh(cx, cz + 1);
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
// Пересобираем только декор затронутого чанка, а не всю карту при каждом росте дерева.
function rebuildDecorChunk(cx, cz) {
  if (!chunkMeshes.has(cx + ',' + cz)) return;
  const pos = [], uv = [], col = [], ind = [];
  const x0 = cx * CHUNK, z0 = cz * CHUNK;
  for (let z = z0; z < z0 + CHUNK; z++)
    for (let x = x0; x < x0 + CHUNK; x++) {
      const d = decorByKey.get(x + ',' + z);
      if (!d) continue;
      if (isTreeType(d.type)) pushCrossQuadScaled(pos, uv, col, ind, d.x, d.gy + 1, d.z, .9, d.type + '-sapling');
      else pushCrossQuad(pos, uv, col, ind, d.x, d.gy + 1, d.z, d.type + '-' + d.variant);
    }
  const key = cx + ',' + cz, old = decorMeshes.get(key);
  if (old) { decorGroup.remove(old); old.geometry.dispose(); decorMeshes.delete(key); }
  if (!pos.length) return;
  const geo = new THREE.BufferGeometry();
  geo.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
  geo.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2));
  geo.setAttribute('color', new THREE.Float32BufferAttribute(col, 3));
  geo.setIndex(ind);
  const mesh = new THREE.Mesh(geo, decorMaterial);
  mesh.frustumCulled = true; decorGroup.add(mesh); decorMeshes.set(key, mesh);
}
function rebuildDecorAt(cells) {
  const chunks = new Set();
  for (const p of cells) chunks.add(Math.floor(p.x / CHUNK) + ',' + Math.floor(p.z / CHUNK));
  for (const key of chunks) { const [cx, cz] = key.split(',').map(Number); rebuildDecorChunk(cx, cz); }
}
function rebuildDecor() {
  for (const mesh of decorMeshes.values()) { decorGroup.remove(mesh); mesh.geometry.dispose(); }
  decorMeshes.clear();
}
// Register generated surface water as connected bodies, including across chunk
// edges, so bucket use and weather share the same simulation as the spawn area.
function ensureStreamWater(cx, cz) {
  if (cx >= 0 && cz >= 0 && cx < NCX && cz < NCZ) return;
  const chunkKey = cx + ',' + cz;
  if (streamWaterChunks.has(chunkKey)) return;
  const pending = new Map(), owners = new Map(), occupied = new Set();
  const keyOf = (x,y,z) => x+','+y+','+z;
  for (let z=cz*CHUNK; z<(cz+1)*CHUNK; z++) for (let x=cx*CHUNK; x<(cx+1)*CHUNK; x++) {
    const column=terrainColumn(seed,x,z,streamWorld?.version ?? 2), y=column.waterY;
    if (column.water && tileAt(x,y,z) === T.WATER) pending.set(keyOf(x,y,z),{x,y,z,kind:column.water});
  }
  if (!pending.size) { streamWaterChunks.add(chunkKey); return; }
  for (const lake of lakes) for (const c of lake.cells) {
    const key=keyOf(c.x,c.y,c.z); occupied.add(key);
    if (lake.kind === 'sea' || lake.kind === 'river') owners.set(key,lake);
  }
  for (const key of occupied) pending.delete(key);
  while (pending.size) {
    const first=pending.values().next().value, component=[first], neighbours=new Set();
    pending.delete(keyOf(first.x,first.y,first.z));
    for (let i=0;i<component.length;i++) {
      const c=component[i];
      for (const [dx,dz] of [[1,0],[-1,0],[0,1],[0,-1]]) {
        const key=keyOf(c.x+dx,c.y,c.z+dz), found=pending.get(key), body=owners.get(key);
        if (found) { pending.delete(key); component.push(found); }
        if (body) neighbours.add(body);
      }
    }
    let body=null;
    for (const candidate of neighbours) { body=candidate; break; }
    if (!body) {
      body={kind:component.some(c=>c.kind==='sea')?'sea':'river',cells:[],level:.7,snow:0,drySeconds:0,dried:false};
      lakes.push(body);
    }
    if (component.some(c=>c.kind==='sea')) body.kind='sea';
    for (const c of component) {
      delete c.kind; body.cells.push(c); owners.set(keyOf(c.x,c.y,c.z),body);
      waterLevels.set(idx(c.x,c.y,c.z),visibleWaterLevel(body.level));
    }
    for (const other of neighbours) {
      if (other===body) continue;
      const a=body.cells.length, b=other.cells.length;
      body.level=(body.level*a+other.level*b)/(a+b);
      body.snow=((body.snow||0)*a+(other.snow||0)*b)/(a+b);
      body.overflowVolume=(body.overflowVolume||0)+(other.overflowVolume||0);
      if (other.kind==='sea') body.kind='sea';
      for (const c of other.cells) { body.cells.push(c); owners.set(keyOf(c.x,c.y,c.z),body); }
      lakes.splice(lakes.indexOf(other),1);
    }
  }
  streamWaterChunks.add(chunkKey);
}
function ensureStreamDecor(cx, cz) {
  if (cx >= 0 && cz >= 0 && cx < NCX && cz < NCZ) return;
  const key = cx + ',' + cz;
  if (streamDecorChunks.has(key)) return;
  streamDecorChunks.add(key);
  const changed = [];
  for (let z = cz * CHUNK; z < (cz + 1) * CHUNK; z++) for (let x = cx * CHUNK; x < (cx + 1) * CHUNK; x++) {
    const d = naturalDecorAt(seed,x,z,streamWorld?.version ?? 2);
    if (!d || tileAt(x,d.gy,z) !== T.GRASS || tileAt(x,d.gy+1,z) !== T.AIR || decorByKey.has(x+','+z)) continue;
    if (isTreeType(d.type) && d.stage > 1) {
      if (materializeTree(d,d.stage,true,true)) changed.push(...treeCells(voxelTrees.get(x+','+z)));
      else decorByKey.set(x+','+z,{...d,stage:1});
    } else decorByKey.set(x+','+z,d);
  }
  if (changed.length) { refreshTreeChunks(changed); rebuildDecorAt(changed); }
  scheduleSave();
}
// Generate and render the surrounding chunks as the player travels.
function updateChunkWindow(budget = 1) {
  const cx = Math.floor(player.pos.x / CHUNK), cz = Math.floor(player.pos.z / CHUNK);
  // Keep the same ordered load plan until the player changes chunks or the
  // loaded set changes externally. Avoid sorting 169 entries every frame.
  let cache=updateChunkWindow.cache;
  if(!cache || cache.cx!==cx || cache.cz!==cz || cache.expectedSize!==chunkMeshes.size) {
    cache={cx,cz,plan:planChunkWindow(cx,cz,6,[...chunkMeshes.keys()]),index:0,expectedSize:chunkMeshes.size};
    updateChunkWindow.cache=cache;
  }
  const plan=cache.plan;
  for (const key of plan.unload) {
    const [x,z] = key.split(',').map(Number), id = key;
    if (!pendingCatchup.has(key)) chunkLastSimulation.set(key,worldSimulationSeconds);
    const mesh = chunkMeshes.get(id);
    if (mesh) { unregisterTreeChunkDependencies(id,mesh); chunkGroup.remove(mesh); mesh.geometry.dispose(); chunkMeshes.delete(id); pendingTreeChunkRefresh.delete(id); queueTreeDependencyRefresh(id); }
    const decor = decorMeshes.get(id);
    if (decor) { decorGroup.remove(decor); decor.geometry.dispose(); decorMeshes.delete(id); }
    dirtyWaterChunks.delete(key);
    if (streamWorld) streamWorld.unload(x,z);
  }
  plan.unload.length=0;
  let built = 0;
  while (cache.index < plan.load.length) {
    const c=plan.load[cache.index++];
    if (chunkMeshes.has(c.key)) continue;
    if (Math.abs(c.cx * CHUNK) >= WORLD_LIMIT - CHUNK || Math.abs(c.cz * CHUNK) >= WORLD_LIMIT - CHUNK) continue;
    ensureStreamWater(c.cx,c.cz);
    ensureStreamDecor(c.cx,c.cz);
    buildChunk(c.cx,c.cz); rebuildDecorChunk(c.cx,c.cz); queueTreeDependencyRefresh(c.key);
    requestChunkCatchup(c.cx,c.cz);
    if (++built >= budget) break;
  }
  cache.expectedSize=chunkMeshes.size;
  // One extra refresh per frame avoids a burst of chunk rebuilds at borders.
  const next=pendingTreeChunkRefresh.values().next();
  if(!built && !next.done) {pendingTreeChunkRefresh.delete(next.value);if(chunkMeshes.has(next.value)){const [x,z]=next.value.split(',').map(Number);buildChunk(x,z);}}
}
function rebuildWorld() { rebuildAllChunks(); rebuildDecor(); updateChunkWindow(9); }
// Prepare nearby external terrain without waiting for the renderer. Existing
// edits are applied at adoption, not copied into the worker's stale snapshot.
let chunkWorker = null, chunkWorkerFailed = false, chunkWorkId = 0, prefetchClock = 0;
const chunkWork = new Map(), pendingCatchup = new Map();
function chunkNeighbors(cx,cz) {
  let neighborPlants=0, wetNeighbors=0, temperature=0;
  for (const [dx,dz] of [[1,0],[-1,0],[0,1],[0,-1]]) {
    const nx=cx+dx,nz=cz+dz, x=nx*CHUNK+8,z=nz*CHUNK+8;
    if (localPrecipitation(x,z)) wetNeighbors++;
    temperature+=worldTemperature(x,z);
    for (const [ox,oz] of [[4,4],[4,12],[12,4],[12,12]]) if (decorByKey.has((nx*CHUNK+ox)+','+(nz*CHUNK+oz))) neighborPlants++;
  }
  return {neighborPlants,wetNeighbors,temperature:temperature/4};
}
function applyChunkCatchup(job,changes) {
  if (job.world !== streamWorld || !chunkMeshes.has(job.key) || (chunkLastSimulation.get(job.key) ?? 0) !== job.from) return;
  const changed=[];
  for (const proposal of changes) {
    const {x,z}=proposal;
    if (Math.floor(x/CHUNK)!==job.cx || Math.floor(z/CHUNK)!==job.cz || !inWorld(x,1,z) || decorByKey.has(x+','+z)) continue;
    const top = proposal.underground ? Math.min(WORLD_H-1,job.playerY+2) : WORLD_H-1;
    const y=groundTopAt(x,z,top)-1, floor=tileAt(x,y,z);
    if (![T.GRASS,T.DIRT,T.WET_SOIL,T.SAND,T.CLAY,T.STONE,T.PLANKS,T.STONEBRICK].includes(floor) ||
        !inWorld(x,y+1,z) || tileAt(x,y+1,z)!==T.AIR || cellOverlapsPlayer(x,y+1,z) || cellOverlapsMob(x,y+1,z)) continue;
    const d={x,z,gy:y,type:proposal.type==='flower'?'flower':'tuft',variant:Math.max(1,Math.min(3,proposal.variant|0)),wild:true};
    decorByKey.set(x+','+z,d); changed.push(d);
  }
  chunkLastSimulation.set(job.key,job.to);
  if (changed.length) { rebuildDecorAt(changed); scheduleSave(); }
}
function failChunkWorker() {
  if (chunkWorker) chunkWorker.terminate();
  chunkWorker=null; chunkWorkerFailed=true;
  const jobs=[...chunkWork.values()]; chunkWork.clear(); pendingCatchup.clear();
  for (const job of jobs) if (job.kind==='estimate') applyChunkCatchup(job,estimateChunkGrowth(job.args));
}
function ensureChunkWorker() {
  if (chunkWorkerFailed || typeof Worker === 'undefined') return false;
  if (chunkWorker) return true;
  try {
    chunkWorker = new Worker(new URL('./chunk-worker.mjs', import.meta.url), {type:'module'});
    chunkWorker.onmessage = ({data}) => {
      const job=chunkWork.get(data.id); chunkWork.delete(data.id);
      if (!job) return;
      if (job.kind === 'estimate') {
        if (pendingCatchup.get(job.key) === data.id) pendingCatchup.delete(job.key);
        const changes=data.type==='estimated' && Array.isArray(data.changes) ? data.changes : estimateChunkGrowth(job.args);
        applyChunkCatchup(job,changes);
      } else if (data.type === 'generated' && job.world === streamWorld) job.world.acceptGenerated(job.cx,job.cz,data.voxels);
    };
    chunkWorker.onerror = failChunkWorker;
    return true;
  } catch (_) { chunkWorker=null; chunkWorkerFailed=true; return false; }
}
function requestChunkCatchup(cx,cz) {
  const key=cx+','+cz, from=chunkLastSimulation.get(key) ?? 0, to=worldSimulationSeconds;
  if (pendingCatchup.has(key)) return;
  if (Math.floor(to/80) <= Math.floor(from/80)) { chunkLastSimulation.set(key,to); return; }
  const args={seed,cx,cz,from,to,...chunkNeighbors(cx,cz)};
  const job={kind:'estimate',key,cx,cz,from,to,args,world:streamWorld,playerY:Math.floor(player.pos.y)};
  if (!ensureChunkWorker()) { applyChunkCatchup(job,estimateChunkGrowth(args)); return; }
  const id=++chunkWorkId; chunkWork.set(id,job); pendingCatchup.set(key,id);
  try { chunkWorker.postMessage({type:'estimate',id,...args}); }
  catch (_) { chunkWork.delete(id); pendingCatchup.delete(key); applyChunkCatchup(job,estimateChunkGrowth(args)); }
}
function updateChunkPrefetch(dt) {
  prefetchClock += dt;
  if (prefetchClock < .75 || !streamWorld || !ensureChunkWorker()) return;
  prefetchClock = 0;
  try {
    const cx=Math.floor((player.pos.x+player.vel.x*3)/CHUNK), cz=Math.floor((player.pos.z+player.vel.z*3)/CHUNK);
    const pendingKeys=new Set([...chunkWork.values()].filter(j=>j.kind==='generate' && j.world===streamWorld).map(j=>j.cx+','+j.cz));
    for (const c of planChunkWindow(cx,cz,7,streamWorld.loaded.keys()).load) {
      if (chunkWork.size>=4) break;
      if (c.cx>=0 && c.cz>=0 && c.cx<NCX && c.cz<NCZ) continue;
      if (Math.abs(c.cx*CHUNK)>=WORLD_LIMIT-CHUNK || Math.abs(c.cz*CHUNK)>=WORLD_LIMIT-CHUNK || pendingKeys.has(c.key)) continue;
      const id=++chunkWorkId;
      chunkWork.set(id,{kind:'generate',world:streamWorld,cx:c.cx,cz:c.cz}); pendingKeys.add(c.key);
      chunkWorker.postMessage({type:'generate',id,cx:c.cx,cz:c.cz,seed,version:streamWorld.version,tiles:T,height:WORLD_H});
    }
  } catch (_) { failChunkWorker(); }
}
function snapshotChunkTimes() {
  const times=new Map(chunkLastSimulation);
  for (const key of chunkMeshes.keys()) if (!pendingCatchup.has(key)) times.set(key,worldSimulationSeconds);
  return [...times];
}


// The map stores coarse observations, never generates unexplored chunks.
// Survey at most one loaded chunk per interval to avoid per-frame world scans.
let mapSurveyClock = 0, mapCenterX = 0, mapCenterZ = 0, mapScale = .8;
function surveyMapChunk(cx,cz) {
  const key=cx+','+cz, samples=[];
  if (!chunkMeshes.has(key)) return;
  for (let z=0;z<4;z++) for (let x=0;x<4;x++) {
    const wx=cx*CHUNK+x*4+2, wz=cz*CHUNK+z*4+2;
    let tile=T.AIR;
    for (let y=WORLD_H-1;y>=0;y--) { tile=tileAt(wx,y,wz); if (tile!==T.AIR) break; }
    samples.push(tile);
  }
  mapExplored.set(key,samples);
  scheduleSave();
}
function updateMapSurvey(dt) {
  mapSurveyClock+=dt;
  if (mapSurveyClock<.15) return;
  mapSurveyClock=0;
  for (const key of chunkMeshes.keys()) if (!mapExplored.has(key)) {
    const [x,z]=key.split(',').map(Number); surveyMapChunk(x,z); break;
  }
}
const mapColors = {0:'#343b3a',1:'#6b9951',2:'#967454',3:'#85857d',4:'#686860',5:'#775c40',6:'#a98a60',7:'#8f8d83',8:'#74736f',9:'#8c8074',10:'#a38350',11:'#aa8653',12:'#d5c27d',13:'#aa9f8a',14:'#a59f8a',15:'#645740',16:'#645740',17:'#4f813e',18:'#6a974a',19:'#486f45',20:'#426841',21:'#5689ad',22:'#6d5547',23:'#a4d1df',24:'#ecf1e9'};
function drawWorldMap() {
  const canvas=$('world-map'), ctx=canvas.getContext('2d'), size=canvas.width;
  ctx.fillStyle='#343b3a'; ctx.fillRect(0,0,size,size);
  const left=mapCenterX-size/(2*mapScale), top=mapCenterZ-size/(2*mapScale);
  const minX=Math.floor(left/16), maxX=Math.floor((left+size/mapScale)/16);
  const minZ=Math.floor(top/16), maxZ=Math.floor((top+size/mapScale)/16);
  // Iterate only visible chunk keys, rather than every chunk ever discovered.
  for (let cz=minZ;cz<=maxZ;cz++) for (let cx=minX;cx<=maxX;cx++) {
    const samples=mapExplored.get(cx+','+cz); if (!samples) continue;
    for(let z=0;z<4;z++) for(let x=0;x<4;x++) {
      ctx.fillStyle=mapColors[samples[z*4+x]] || '#818178';
      const px=(cx*16+x*4-left)*mapScale, py=(cz*16+z*4-top)*mapScale;
      ctx.fillRect(Math.floor(px),Math.floor(py),Math.ceil(4*mapScale)+1,Math.ceil(4*mapScale)+1);
    }
  }
  const point=(x,z)=>[(x-left)*mapScale,(z-top)*mapScale];
  for (const m of mapMarkers) { const [x,z]=point(m.x,m.z); if(x < -20 || z < -20 || x > size+20 || z > size+20) continue;
    ctx.fillStyle='#b32d26';ctx.beginPath();ctx.arc(x,z,5,0,Math.PI*2);ctx.fill();ctx.fillStyle='#fff';ctx.font='bold 12px sans-serif';ctx.fillText(m.name,x+7,z-5);
  }
  const [px,pz]=point(player.pos.x,player.pos.z);ctx.fillStyle='#fff';ctx.strokeStyle='#202020';ctx.lineWidth=2;
  ctx.beginPath();ctx.arc(px,pz,5,0,Math.PI*2);ctx.fill();ctx.stroke();
  $('map-coordinates').textContent=uiText(settings.language,'center')+': '+Math.floor(mapCenterX)+', '+Math.floor(mapCenterZ)+' · '+translate(settings.language,'player')+': '+Math.floor(player.pos.x)+', '+Math.floor(player.pos.z);
  const list=$('map-markers'); list.replaceChildren();
  for(const [i,m] of mapMarkers.entries()) {
    const b=document.createElement('button');b.type='button';b.textContent=m.name+' ('+Math.floor(m.x)+', '+Math.floor(m.z)+')';
    b.title=uiText(settings.language,'showMarker'); b.addEventListener('click',()=>{mapCenterX=m.x;mapCenterZ=m.z;drawWorldMap();});
    const del=document.createElement('button');del.type='button';del.textContent='×';del.setAttribute('aria-label',uiText(settings.language,'deleteMarker')+' '+m.name);
    del.addEventListener('click',()=>{mapMarkers.splice(i,1);scheduleSave();drawWorldMap();});list.append(b,del);
  }
}
function openWorldMap() {
  if (!started || invOpen || !$('map-overlay').hidden) return;
  heldAction=null; for(const key of Object.keys(keys)) keys[key]=false;
  if (document.pointerLockElement) document.exitPointerLock();
  mapCenterX=player.pos.x; mapCenterZ=player.pos.z;
  const cx=Math.floor(player.pos.x/CHUNK),cz=Math.floor(player.pos.z/CHUNK);
  surveyMapChunk(cx,cz);
  $('map-overlay').hidden=false; drawWorldMap();
}
function closeWorldMap() { $('map-overlay').hidden=true; }
function addMapMarker(x,z,name) {
  if(mapMarkers.length>=100) { toast(uiText(settings.language,'markerLimit')); return; }
  x=Math.max(-WORLD_LIMIT,Math.min(WORLD_LIMIT-1,Math.floor(x))); z=Math.max(-WORLD_LIMIT,Math.min(WORLD_LIMIT-1,Math.floor(z)));
  mapMarkers.push({x,z,name:(name.trim() || uiText(settings.language,'marker')).slice(0,32)});
  scheduleSave(); drawWorldMap();
}
$('map-close').addEventListener('click',closeWorldMap);
$('map-here').addEventListener('click',()=>addMapMarker(player.pos.x,player.pos.z,$('map-name').value));
$('map-home').addEventListener('click',()=>addMapMarker(player.pos.x,player.pos.z,uiText(settings.language,'home')));
$('world-map').addEventListener('click',e=>{
  const rect=e.currentTarget.getBoundingClientRect(), x=(e.clientX-rect.left)/rect.width*512, z=(e.clientY-rect.top)/rect.height*512;
  addMapMarker(mapCenterX+(x-256)/mapScale,mapCenterZ+(z-256)/mapScale,$('map-name').value);
});
for(const [id,dx,dz] of [['map-left',-1,0],['map-right',1,0],['map-up',0,-1],['map-down',0,1]]) $(id).addEventListener('click',()=>{mapCenterX+=dx*160/mapScale;mapCenterZ+=dz*160/mapScale;drawWorldMap();});
$('map-in').addEventListener('click',()=>{mapScale=Math.min(2,mapScale*2);drawWorldMap();});
$('map-out').addEventListener('click',()=>{mapScale=Math.max(.125,mapScale/2);drawWorldMap();});
$('map-center').addEventListener('click',()=>{mapCenterX=player.pos.x;mapCenterZ=player.pos.z;drawWorldMap();});

// A single coarse horizon mesh replaces thousands of distant block meshes.
// Samples from the starting area and loaded chunks use actual blocks; elsewhere
// the deterministic terrain generator supplies a deliberately approximate view.
let horizonWorker=null, horizonMesh=null, horizonJob=null, horizonId=0, horizonDisabled=false, horizonAnchor='';
function disableHorizon() {
  if(horizonWorker) horizonWorker.terminate(); horizonWorker=null; horizonDisabled=true; horizonJob=null;
  if(horizonMesh) { scene.remove(horizonMesh); horizonMesh.geometry.dispose(); horizonMesh=null; }
  scene.fog.near=20; scene.fog.far=72;
}
// Trees and buildings must never be turned into a floating terrain sheet.
function isHorizonSurface(t) {return [T.GRASS,T.DIRT,T.STONE,T.BEDROCK,T.SAND,T.CLAY,T.WATER,T.WET_SOIL,T.ICE,T.SNOW].includes(t);}
function updateHorizon() {
  if(horizonDisabled) return;
  if (!horizonWorker) {
    if(typeof Worker==='undefined') { disableHorizon(); return; }
    try {
      horizonWorker=new Worker(new URL('./landscape-worker.mjs',import.meta.url),{type:'module'});
      horizonWorker.onerror=disableHorizon;
      horizonWorker.onmessage=({data})=>{
        if(data.id!==horizonId) return;
        if(data.error || !(data.vertices instanceof Float32Array) || !(data.vertexColors instanceof Float32Array)) { disableHorizon(); return; }
        const geometry=new THREE.BufferGeometry(); geometry.setAttribute('position',new THREE.BufferAttribute(data.vertices,3)); geometry.setAttribute('color',new THREE.BufferAttribute(data.vertexColors,3)); geometry.computeBoundingSphere();
        if(horizonMesh) { scene.remove(horizonMesh); horizonMesh.geometry.dispose(); }
        else scene.fog.near=96;
        horizonMesh=new THREE.Mesh(geometry,new THREE.MeshBasicMaterial({vertexColors:true}));
        // Share a single material across rebuilds.
        if (updateHorizon.material) { horizonMesh.material.dispose(); horizonMesh.material=updateHorizon.material; }
        else updateHorizon.material=horizonMesh.material;
        scene.add(horizonMesh); scene.fog.far=320;
      };
    } catch (_) { disableHorizon(); return; }
  }
  const ax=Math.floor(player.pos.x/32)*32,az=Math.floor(player.pos.z/32)*32,key=ax+','+az;
  if(key!==horizonAnchor) {
    horizonAnchor=key; const n=85,step=8;
    horizonJob={id:++horizonId,seed,version:streamWorld?.version??2,originX:ax-336,originZ:az-336,n,step,index:0,
      observedHeight:new Float32Array(n*n).fill(-1),observedTile:new Uint8Array(n*n)};
  }
  const job=horizonJob; if(!job) return;
  // Bound the synchronous scan each frame; never load a chunk just to draw it.
  const end=Math.min(job.n*job.n,job.index+100);
  for(;job.index<end;job.index++) {
    const i=job.index,x=job.originX+(i%job.n)*job.step,z=job.originZ+Math.floor(i/job.n)*job.step;
    if(!inWorld(x,1,z)) continue;
    const central=x>=0&&x<WORLD_W&&z>=0&&z<WORLD_D;
    if(!central && !streamWorld?.loaded.has(Math.floor(x/CHUNK)+','+Math.floor(z/CHUNK))) continue;
    for(let y=WORLD_H-1;y>=0;y--) { const t=tileAt(x,y,z); if(isHorizonSurface(t)) { job.observedHeight[i]=y+1;job.observedTile[i]=t;break; } }
  }
  if(job.index===job.n*job.n) {
    horizonJob=null;
    try { horizonWorker.postMessage(job,[job.observedHeight.buffer,job.observedTile.buffer]); } catch (_) { disableHorizon(); }
  }
}
function resetHorizon() {
  horizonAnchor=''; horizonJob=null; horizonId++;
  if(horizonMesh) {scene.remove(horizonMesh);horizonMesh.geometry.dispose();horizonMesh=null;}
  scene.fog.near=20;scene.fog.far=72;
}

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
handGroup.position.set(0.35, -0.22, -0.80);
let handObjects = {};
let playerHand = null;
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
function makeHeldTool(name) {
  const image=images[name]; if(!image)return null;
  const canvas=document.createElement('canvas');canvas.width=canvas.height=16;
  const ctx=canvas.getContext('2d');ctx.drawImage(image,0,0,16,16);
  const data=pixelItemGeometry(ctx.getImageData(0,0,16,16).data);
  const geo=new THREE.BufferGeometry();
  geo.setAttribute('position',new THREE.Float32BufferAttribute(data.positions,3));
  geo.setAttribute('color',new THREE.Float32BufferAttribute(data.colors,3));geo.setIndex(data.indices);
  return new THREE.Mesh(geo,new THREE.MeshBasicMaterial({vertexColors:true,side:THREE.DoubleSide}));
}
function buildHand() {
  // A blocky first-person arm stays visible even with an empty hotbar.
  playerHand = new THREE.Group();
  const sleeve = new THREE.Mesh(new THREE.BoxGeometry(.18,.48,.18), new THREE.MeshBasicMaterial({color:0x398f95, depthTest:false}));
  const fist = new THREE.Mesh(new THREE.BoxGeometry(.18,.19,.18), new THREE.MeshBasicMaterial({color:0xc89472, depthTest:false}));
  sleeve.position.y = -.30; fist.position.y = -.02;
  // Positive rotation makes the forearm enter from the lower right, not the centre.
  playerHand.add(sleeve, fist); playerHand.scale.setScalar(.75); playerHand.rotation.z = .78;
  sleeve.renderOrder = 100; fist.renderOrder = 120; handGroup.add(playerHand);
  // Grip origin is the centre of the fist; each item's handle is placed here.
  const itemGrip = new THREE.Group(); itemGrip.position.set(0,-.02,-.06); playerHand.add(itemGrip);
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
    m.position.y = .18; // lower face rests against the fist
    return m;
  };
  const mkPlane = (name) => {
    const tools=['stick','wood-pick','stone-pick','iron-pick','wood-axe','stone-axe','iron-axe','wood-shovel','stone-shovel','iron-shovel','sword-wood','sword-stone','sword-iron'];
    const m = (tools.includes(name) && makeHeldTool(name)) || new THREE.Mesh(
      new THREE.PlaneGeometry(0.36, 0.36),
      new THREE.MeshBasicMaterial({ map: texFromImage(images[name]), alphaTest: 0.5, side: THREE.DoubleSide }),
    );
    m.rotation.y = -0.2;
    // Tool sprites have their handle at the lower left; swords use the centre.
    const diagonal = ['stick','wood-pick','stone-pick','iron-pick','wood-axe','stone-axe','iron-axe','wood-shovel','stone-shovel','iron-shovel'].includes(name);
    m.scale.setScalar(1.5);
    m.position.set(diagonal ? .15 : 0, .21, 0);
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
    bucket: mkPlane('bucket'), water_bucket: mkPlane('water-bucket'), map: mkPlane('map'),
    spruce: mkPlane('spruce-sapling'),
    oak: mkPlane('oak-sapling'),
    birch: mkPlane('birch-sapling'),
    pine: mkPlane('pine-sapling'),
    tuft: mkPlane('tuft-1'),
    flower: mkPlane('flower-1'),
    stick: mkPlane('stick'), coal: mkPlane('coal-block-1'), iron: mkPlane('iron-block-1'),
    eraser: mkCube([dirtMat, dirtMat, dirtMat, dirtMat, dirtMat, dirtMat]),
    chest: mkCube([chestMat, chestMat, chestMat, chestMat, chestMat, chestMat]),
    workbench: mkCube(Array(6).fill(new THREE.MeshBasicMaterial({ map: texFromImage(images['workbench']) }))),
    sword: mkPlane('sword-wood'), ssword: mkPlane('sword-stone'),
    isword: mkPlane('sword-iron'),
    wpick: mkPlane('wood-pick'), spick: mkPlane('stone-pick'), ipick: mkPlane('iron-pick'),
    waxe: mkPlane('wood-axe'), saxe: mkPlane('stone-axe'), iaxe: mkPlane('iron-axe'), wshovel: mkPlane('wood-shovel'), sshovel: mkPlane('stone-shovel'), ishovel: mkPlane('iron-shovel'),
  };
  // Render held objects above the arm and nearby world geometry, not behind it.
  for (const o of Object.values(handObjects)) {
    o.visible = false; o.renderOrder = 110;
    for (const material of (Array.isArray(o.material) ? o.material : [o.material])) {
      material.depthTest = false; material.depthWrite = false;
    }
    itemGrip.add(o);
  }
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
  player.pos.x = Math.max(-WORLD_LIMIT + 2, Math.min(WORLD_LIMIT - 2, player.pos.x));
  player.pos.z = Math.max(-WORLD_LIMIT + 2, Math.min(WORLD_LIMIT - 2, player.pos.z));
  player.pos.y = Math.max(1.01, player.pos.y);
  const hSpeed = Math.hypot(player.vel.x, player.vel.z);
  if (player.grounded && hSpeed > 0.5) player.bobPhase += dt * hSpeed * 1.7;
  return hSpeed;
}

/* ------------------------------------------------------------ рейкаст по вокселям (как в Minecraft) */
function raycastVoxel(maxDist = 7, includeWater = false) {
  const dir = new THREE.Vector3();
  camera.getWorldDirection(dir);
  const origin = camera.position.clone();
  let prev = null;
  for (let d = 0; d <= maxDist; d += 0.05) {
    const p = origin.clone().addScaledVector(dir, d);
    const cell = [Math.floor(p.x), Math.floor(p.y), Math.floor(p.z)];
    if (prev && cell[0] === prev[0] && cell[1] === prev[1] && cell[2] === prev[2]) {
      if (includeWater && tileAt(...cell) === T.WATER && p.y < cell[1] + (waterLevels.get(idx(...cell)) ?? 1)) return {type:'block',tile:T.WATER,cell,normal:[0,1,0],dist:d};
      continue;
    }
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
    if (includeWater && tileAt(cell[0], cell[1], cell[2]) === T.WATER && p.y < cell[1] + (waterLevels.get(idx(...cell)) ?? 1)) return {type:'block',tile:T.WATER,cell,normal,dist:d};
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
let swingT = 0, hitMarkerT = 0;
function showHitMarker() { hitMarkerT = .25; document.querySelector('.crosshair')?.classList.add('hit'); }
let health = 100, hurtFlashT = 0, lastAttackAt = 0;
let dayTime = 0.32;
const DAY_LENGTH = 200;
function doBreak() {
  const am = aimMob();
  if (am) {
    return attackMob(am);
  }
  const hit = raycastVoxel();
  if (!hit || (hit.type === 'block' && hit.tile === T.BEDROCK)) return false;
  completeMine(hit);
  return true;
}
function waterBodyAt(x, y, z) {
  return lakes.find(lake => lake.cells.some(c => c.x === x && c.y === y && c.z === z)) || null;
}
function useBucket(hit) {
  if (tool === 'bucket') {
    if (hit.type !== 'block' || hit.tile !== T.WATER || !(inv.bucket > 0)) return false;
    const body = waterBodyAt(...hit.cell);
    const liquidCells = body ? body.cells.filter(c => tileAt(c.x,c.y,c.z) === T.WATER).length : 0;
    if (!body || body.level * liquidCells < 1 - 1e-8) { toast(extraText(settings.language,'waterLow')); return false; }
    body.level = Math.max(0, body.level - 1 / body.cells.length);
    inv.bucket--; inv.water_bucket = (inv.water_bucket || 0) + 1;
  } else {
    if (!(inv.water_bucket > 0)) return false;
    let [x,y,z] = hit.cell;
    if (hit.tile !== T.WATER) { x += hit.normal[0]; y += hit.normal[1]; z += hit.normal[2]; }
    if (!inWorld(x,y,z)) return false;
    let body = tileAt(x,y,z) === T.WATER ? waterBodyAt(x,y,z) : null;
    if (!body) {
      if (tileAt(x,y,z) !== T.AIR) return false;
      const floor = groundTopAt(x,z,y);
      if (!inWorld(x,floor,z) || floor > y) return false;
      for (let cy = y; cy >= floor; cy--) if (tileAt(x,cy,z) !== T.AIR && tileAt(x,cy,z) !== T.WATER) return false;
      y = floor;
      if (tileAt(x,y,z) === T.WATER || tileAt(x,y,z) === T.AIR) body = waterBodyAt(x,y,z);
    }
    let plan = null;
    if (!body) {
      if (decorAtCell(x,y,z)) return false;
      const inspect = (nx, fromY, nz) => {
        if (!inWorld(nx,fromY,nz)) return null;
        const obstacle = tileAt(nx,fromY,nz);
        if (obstacle !== T.AIR && obstacle !== T.WATER) return null;
        const top = groundTopAt(nx,nz,fromY);
        if (!inWorld(nx,top,nz) || top > fromY || decorAtCell(nx,top,nz)) return null;
        const target = tileAt(nx,top,nz), found = waterBodyAt(nx,top,nz);
        if (found) return found.kind !== 'spill' ? {y:top, body:found} : null;
        return target === T.AIR ? {y:top} : null;
      };
      plan = planBucketFlow({x,y,z}, 9, inspect);
      body = plan.destination;
    }
    if (body) {
      if (body.level + 1 / body.cells.length > 1 + 1e-8) { toast(extraText(settings.language,'waterFull')); return false; }
      body.level = Math.min(1, body.level + 1 / body.cells.length);
      if (body.kind === 'spill') body.spillAge = 0;
    } else {
      if (lakes.length >= 8192 || !plan.cells.length) return false;
      const cells = plan.cells.map(({x,y,z})=>({x,y,z}));
      body = {kind:'spill', cells, level:1/cells.length, snow:0, spillAge:0, flowing:plan.hasSlope, dried:false};
      lakes.push(body);
    }
    inv.water_bucket--; inv.bucket = (inv.bucket || 0) + 1;
  }
  // Мгновенно обновляем воду, не ожидая следующего тика погоды.
  updateLakes(0, true);
  updateInventoryUI(); playPlace(); scheduleSave(); return true;
}
// Re-check bucket spills occasionally, with a fixed budget so a large number cannot stall the frame.
let runoffTick = 0, runoffCursor = 0;
function updateRunoff(dt) {
  runoffTick += dt;
  if (runoffTick < 10) return;
  runoffTick = 0;
  const spills = lakes.filter(l => (l.kind === 'spill' || l.naturalRunoff) && l.cells.length && l.level > 0);
  if (!spills.length) return;
  const dirty = [], remove = new Set();
  for (let n = 0; n < Math.min(8, spills.length); n++) {
    const spill = spills[(runoffCursor + n) % spills.length];
    if (spill.cells.some(c => tileAt(c.x,c.y,c.z) === T.ICE)) { spill.flowing = true; continue; }
    const lowest = spill.cells.reduce((a,b) => a.y <= b.y ? a : b);
    const inspect = (x, fromY, z) => {
      if (!inWorld(x,fromY,z)) return null;
      const obstacle = tileAt(x,fromY,z);
      const ownerAtHeight = obstacle === T.WATER ? waterBodyAt(x,fromY,z) : null;
      if (obstacle !== T.AIR && ownerAtHeight !== spill && !(obstacle === T.WATER && ownerAtHeight)) return null;
      const top = groundTopAt(x,z,fromY);
      if (!inWorld(x,top,z) || top > fromY || decorAtCell(x,top,z)) return null;
      const target = tileAt(x,top,z), owner = waterBodyAt(x,top,z);
      if (owner && owner !== spill) return owner.kind === 'spill' || owner.naturalRunoff ? null : {y:top,body:owner};
      return target === T.AIR || (target === T.WATER && owner === spill) ? {y:top} : null;
    };
    const route = planBucketFlow(lowest, 9, inspect);
    const volume = spill.level * spill.cells.length;
    if (route.destination && route.destination.level + volume / route.destination.cells.length > 1 + 1e-8) {
      spill.flowing = false; continue;
    }
    if (!route.hasSlope) { spill.flowing = false; continue; }
    if (route.destination) route.destination.level = Math.min(1, route.destination.level + volume / route.destination.cells.length);
    for (const c of spill.cells) if (tileAt(c.x,c.y,c.z) === T.WATER) {
      tiles[idx(c.x,c.y,c.z)] = T.AIR; waterLevels.delete(idx(c.x,c.y,c.z)); dirty.push(c);
    }
    if (route.destination) remove.add(spill);
    else {
      spill.cells = route.cells.map(({x,y,z}) => ({x,y,z}));
      spill.level = Math.min(1, volume / spill.cells.length);
      spill.spillAge = 0; spill.flowing = true;
    }
  }
  runoffCursor = (runoffCursor + Math.min(8, spills.length)) % spills.length;
  if (remove.size) lakes = lakes.filter(l => !remove.has(l));
  if (dirty.length) { refreshTreeChunks(dirty); updateLakes(0, true); scheduleSave(); }
}
// Drain accumulated precipitation through an accessible edge without overwriting blocks.
// Each pass transfers at most one block of water per basin; a blocked basin keeps
// its excess for a later pass rather than discarding it.
let naturalOverflowTick = 0;
function updateNaturalOverflow(dt) {
  naturalOverflowTick += dt;
  if (naturalOverflowTick < 10) return;
  naturalOverflowTick = 0;
  if (!lakes.some(body => body.kind !== 'spill' && body.overflowVolume >= 0.01)) return;
  const owners = new Map();
  for (const lake of lakes) for (const c of lake.cells) owners.set(c.x + ',' + c.y + ',' + c.z, lake);
  let changed = false;
  for (const body of [...lakes]) {
    if (!(body.overflowVolume >= 0.01) || !body.cells.length || body.kind === 'spill') continue;
    const occupied = new Set(body.cells.map(c => c.x + ',' + c.y + ',' + c.z));
    let outlet = null;
    for (const c of body.cells) {
      if (tileAt(c.x,c.y,c.z) !== T.WATER) continue;
      for (const [dx,dz] of [[1,0],[-1,0],[0,1],[0,-1]]) {
        const x=c.x+dx, z=c.z+dz;
        if (!inWorld(x,c.y,z) || occupied.has(x+','+c.y+','+z)) continue;
        const obstacle=tileAt(x,c.y,z);
        if (obstacle !== T.AIR && obstacle !== T.WATER) continue;
        const y=groundTopAt(x,z,c.y);
        if (!inWorld(x,y,z) || y > c.y || decorAtCell(x,y,z)) continue;
        const tile=tileAt(x,y,z), target=(tile === T.WATER || tile === T.AIR) ? owners.get(x+','+y+','+z) : null;
        if (target === body || target?.kind === 'spill' || (tile !== T.AIR && !target)) continue;
        if (target && target.level >= 1 - 1e-9) continue;
        if (!target && lakes.length >= 8192) continue;
        if (!outlet || y < outlet.y) outlet={x,y,z,target};
      }
    }
    if (!outlet) continue;
    let volume = Math.min(1, body.overflowVolume);
    if (outlet.target) {
      const target=outlet.target;
      volume=Math.min(volume, (1-target.level)*target.cells.length);
      if (volume <= 1e-9) continue;
      target.level += volume/target.cells.length;
    } else {
      const runoff = {kind:'puddle', naturalRunoff:true, flowing:true,
        cells:[{x:outlet.x,y:outlet.y,z:outlet.z}], level:volume,
        snow:0, drySeconds:0, dried:false};
      lakes.push(runoff);
      owners.set(outlet.x+','+outlet.y+','+outlet.z, runoff);
    }
    body.overflowVolume = Math.max(0, body.overflowVolume-volume);
    changed = true;
  }
  if (changed) { updateLakes(0, true); scheduleSave(); }
}
// Move water from higher river reaches into lower, accessible connected bodies.
let riverFlowTick = 0;
function updateRiverFlow(dt) {
  riverFlowTick += dt;
  if (riverFlowTick < 10) return;
  const elapsed=riverFlowTick; riverFlowTick=0;
  const amount=advanceRiverFlow(lakes,elapsed,(high,low) =>
    tileAt(high.x,high.y,high.z) === T.WATER &&
    [T.WATER,T.AIR].includes(tileAt(low.x,low.y,low.z)) &&
    tileAt(low.x,high.y,low.z) === T.AIR);
  if (amount > 0) { updateLakes(0,true); scheduleSave(); }
}
// Snow accumulates on exposed nearby ground and becomes natural water at thaw.
function updateSnowpack(dt) {
  snowTick += dt;
  if (snowTick < 2) return;
  snowTick = 0;
  const dirty = [], records = [...snowCells.values()];
  const count = Math.min(32, records.length);
  for (let i=0; i<count; i++) {
    const c=records[(snowCursor+i)%records.length], id=idx(c.x,c.y,c.z);
    if (tileAt(c.x,c.y,c.z)!==T.SNOW) { snowCells.delete(id); continue; }
    if (worldTemperature(c.x,c.z)<=2) continue;
    const y=groundTopAt(c.x,c.z,c.y-1);
    if (!inWorld(c.x,y,c.z) || y>c.y || (y!==c.y && ![T.AIR,T.WATER].includes(tileAt(c.x,y,c.z))) || decorAtCell(c.x,y,c.z)) continue;
    const existing=waterBodyAt(c.x,y,c.z);
    if (!existing && tileAt(c.x,y,c.z)===T.WATER) continue;
    if (!existing && lakes.length>=8192) continue;
    tiles[id]=T.AIR; snowCells.delete(id); dirty.push(c);
    if (existing) {
      const capacity=Math.max(0,1-existing.level)*existing.cells.length, added=Math.min(1,capacity);
      existing.level+=added/existing.cells.length;
      existing.overflowVolume=(existing.overflowVolume||0)+1-added;
    } else {
      lakes.push({kind:'puddle', naturalRunoff:true, flowing:y<c.y,
        cells:[{x:c.x,y,z:c.z}], level:1, snow:0, drySeconds:0, dried:false});
    }
  }
  if (records.length) snowCursor=(snowCursor+count)%records.length;
  for (let i=0;i<4 && snowCells.size<4096;i++) {
    const x=Math.floor(player.pos.x)+(Math.floor(Math.random()*37)-18);
    const z=Math.floor(player.pos.z)+(Math.floor(Math.random()*37)-18);
    if (!inWorld(x,1,z) || !localPrecipitation(x,z) || worldTemperature(x,z)>0) continue;
    const y=groundTopAt(x,z,WORLD_H-1), below=tileAt(x,y-1,z);
    if (!inWorld(x,y,z) || tileAt(x,y,z)!==T.AIR || below===T.SNOW || below===T.ICE || isLeafTile(below) || decorAtCell(x,y,z) ||
        !rainCanReach({x,y,z}) || cellOverlapsPlayer(x,y,z) || cellOverlapsMob(x,y,z)) continue;
    tiles[idx(x,y,z)]=T.SNOW; const c={x,y,z}; snowCells.set(idx(x,y,z),c); dirty.push(c);
  }
  if (dirty.length) { queueWaterChunks(dirty); updateLakes(0,true); scheduleSave(); }
}
function doPlace() {
  if (openAimedCorpse()) return true;
  if (tool === 'map') { openWorldMap(); return true; }
  const hit = raycastVoxel(7, tool === 'bucket' || tool === 'water_bucket');
  if (!hit) return false;
  if (tool === 'bucket' || tool === 'water_bucket') return useBucket(hit);
  if (hit.type === 'block' && hit.tile === T.WORKBENCH) { craftingAtWorkbench = true; toggleInventory(true); return true; }
  if (tool === 'eraser') return doBreak();
  if (tool === 'sword' || tool === 'ssword' || tool === 'isword') return false;   // меч не ставит блоки
  swingT = 1;
  playSwing();
  const blockTile = { grass: T.GRASS, dirt: T.DIRT, sand: T.SAND, clay: T.CLAY, stone: T.STONE, log: T.LOG, birch_log: T.BIRCH_LOG, pine_log: T.PINE_LOG, spruce_log: T.SPRUCE_LOG, oak_leaves: T.OAK_LEAVES, birch_leaves: T.BIRCH_LEAVES, pine_leaves: T.PINE_LEAVES, spruce_leaves: T.SPRUCE_LEAVES, planks: T.PLANKS, stonebrick: T.STONEBRICK, chest: T.CHEST, workbench: T.WORKBENCH }[tool];
  if (blockTile) {
    if (inv[tool] <= 0) { playError(); toast(uiText(settings.language,'empty')+': '+(itemDef(tool)?.name || tool)); return false; }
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
    if (inv[tool] <= 0) { playError(); toast(uiText(settings.language,'empty')+': '+(itemDef(tool)?.name || tool)); return false; }
    decorByKey.set(x + ',' + z, { x, z, gy, type: tool, variant: 1, stage: 1, planted: true, nextGrowAt: Date.now() + TREE_GROW_MS * 1000 });
    inv[tool]--; updateInventoryUI();
    playPlant();
    rebuildDecorAt([{x, z}]);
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
  { type: 'map', name: 'Карта', img: 'assets/map.png', placeable: false, note: 'ПКМ — открыть' },
  { type: 'bucket', name: 'Ведро', img: 'assets/bucket.png' },
  { type: 'water_bucket', name: 'Ведро воды', img: 'assets/water-bucket.png' },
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
  { type: 'iaxe', name: 'Железный топор', img: 'assets/iron-axe.png' },
  { type: 'wshovel', name: 'Деревянная лопата', img: 'assets/wood-shovel.png' },
  { type: 'sshovel', name: 'Каменная лопата', img: 'assets/stone-shovel.png' },
  { type: 'ishovel', name: 'Железная лопата', img: 'assets/iron-shovel.png' },
  { type: 'coal', name: 'Уголь', img: 'assets/coal-block-1.png', placeable: false, note: 'руда' },
  { type: 'iron', name: 'Железо', img: 'assets/iron-block-1.png', placeable: false, note: 'руда' },
  { type: 'sword', name: 'Деревянный меч', img: 'assets/sword-wood.png', placeable: false, note: 'урон по мобам' },
  { type: 'ssword', name: 'Каменный меч', img: 'assets/sword-stone.png', placeable: false },
  { type: 'isword', name: 'Железный меч', img: 'assets/sword-iron.png', placeable: false, note: 'сильный урон' },
  { type: 'chest', name: 'Сундук', img: 'assets/chest.png' },
  { type: 'workbench', name: 'Верстак', img: 'assets/workbench.png' },
];
function itemDef(type) { const d=ITEM_DEFS.find((v)=>v.type===type); return !d || settings.language==='ru' ? d : {...d,name:itemName(settings.language,type,d.name)}; }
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
    b.type = 'button'; b.setAttribute('aria-label', uiText(settings.language,'slot')+' '+(i + 1) + (type ? ': ' + itemDef(type).name : ': '+uiText(settings.language,'empty')));
    b.setAttribute('aria-pressed', String(i === selectedSlot));
    const def = itemDef(type);
    b.innerHTML = (def ? '<img class="px" src="' + itemIcon(type) + '" width="40" height="40" alt=""><span class="count">' + inventoryStacks[i].count + '</span>' : '') + '<b>' + (i + 1) + '</b>';
    b.addEventListener('click', () => selectSlot(i));
    bar.appendChild(b);
  });
  const b = document.createElement('button');
  b.type = 'button'; b.className = 'hotbar-inv'; b.setAttribute('aria-label', translate(settings.language,'inventory')); b.textContent = '🎒';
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
  b.setAttribute('aria-label', uiText(settings.language,'slot')+' '+(i+1) + (def ? ': ' + def.name + ' ×' + stack.count : ': '+uiText(settings.language,'empty')));
  b.title = def ? def.name + ' ×' + stack.count : uiText(settings.language,'empty');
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
  $('selected-item').textContent = selectedItem && itemDef(selectedItem) ? itemDef(selectedItem).name : uiText(settings.language,'chooseItem');
  $('inv-drop-selected').disabled = !selectedItem || !(inv[selectedItem] > 0);
}
function discardItem(type) {
  if (!(inv[type] > 0)) return;
  inv[type]--;
  const direction = new THREE.Vector3(-Math.sin(player.yaw), 0, -Math.cos(player.yaw));
  spawnDrop(type, player.pos.x + direction.x * 1.8, player.pos.y + 1, player.pos.z + direction.z * 1.8, 8);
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

// A closed inventory does not need 36 slots and the recipe list rebuilt for
// every pickup. Opening it always performs the full refresh.
function refreshAfterPickup() {
  if(invOpen) {updateInventoryUI();return;}
  reconcileStacks();tool=hotbarSlots[selectedSlot];
  for(const [key,obj] of Object.entries(handObjects))obj.visible=key===tool;
  buildHotbar();
}

/* крафт: простые рецепты как в Minecraft, без лишнего (порталов и измерениям нечего делать) */
const RECIPES = [
  { id: 'map', out: 'map', outN: 1, needs: { planks: 2, stick: 1 } },
  { id: 'planks', out: 'planks', outN: 4, needs: { log: 1 } },
  { id: 'birch_planks', out: 'planks', outN: 4, needs: { birch_log: 1 } },
  { id: 'pine_planks', out: 'planks', outN: 4, needs: { pine_log: 1 } },
  { id: 'spruce_planks', out: 'planks', outN: 4, needs: { spruce_log: 1 } },
  { id: 'sticks', out: 'stick', outN: 4, needs: { planks: 2 } },
  { id: 'workbench', out: 'workbench', outN: 1, needs: { planks: 4 } },
  { table: true, id: 'wpick', out: 'wpick', outN: 1, needs: { planks: 3, stick: 2 } },
  { table: true, id: 'spick', out: 'spick', outN: 1, needs: { stone: 3, stick: 2 } },
  { table: true, id: 'bucket', out: 'bucket', outN: 1, needs: { iron: 3 } },
  { table: true, id: 'ipick', out: 'ipick', outN: 1, needs: { iron: 3, stick: 2 } },
  { table: true, id: 'waxe', out: 'waxe', outN: 1, needs: { planks: 3, stick: 2 } },
  { table: true, id: 'saxe', out: 'saxe', outN: 1, needs: { stone: 3, stick: 2 } },
  { table: true, id: 'iaxe', out: 'iaxe', outN: 1, needs: { iron: 3, stick: 2 } },
  { table: true, id: 'waxe_mirror', out: 'waxe', outN: 1, needs: { planks: 3, stick: 2 } },
  { table: true, id: 'saxe_mirror', out: 'saxe', outN: 1, needs: { stone: 3, stick: 2 } },
  { table: true, id: 'iaxe_mirror', out: 'iaxe', outN: 1, needs: { iron: 3, stick: 2 } },
  { table: true, id: 'wshovel', out: 'wshovel', outN: 1, needs: { planks: 1, stick: 2 } },
  { table: true, id: 'sshovel', out: 'sshovel', outN: 1, needs: { stone: 1, stick: 2 } },
  { table: true, id: 'ishovel', out: 'ishovel', outN: 1, needs: { iron: 1, stick: 2 } },
  { table: true, id: 'stonebrick', out: 'stonebrick', outN: 4, needs: { stone: 4 } },
  { table: true, id: 'sword', out: 'sword', outN: 1, needs: { planks: 2, stick: 1 } },
  { table: true, id: 'ssword', out: 'ssword', outN: 1, needs: { stone: 2, stick: 1 } },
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
  map: [['planks', 'planks'], [null, 'stick']],
  planks: [['log']], birch_planks: [['birch_log']], pine_planks: [['pine_log']], spruce_planks: [['spruce_log']], sticks: [['planks'], ['planks']],
  workbench: [['planks', 'planks'], ['planks', 'planks']],
  wpick: [['planks', 'planks', 'planks'], [null, 'stick', null], [null, 'stick', null]],
  spick: [['stone', 'stone', 'stone'], [null, 'stick', null], [null, 'stick', null]],
  bucket: [['iron', null, 'iron'], [null, 'iron', null]],
  ipick: [['iron', 'iron', 'iron'], [null, 'stick', null], [null, 'stick', null]],
  waxe: [['planks', 'planks'], ['planks', 'stick'], [null, 'stick']],
  saxe: [['stone', 'stone'], ['stone', 'stick'], [null, 'stick']],
  iaxe: [['iron','iron'], ['iron','stick'], [null,'stick']],
  waxe_mirror: [['planks','planks'], ['stick','planks'], ['stick',null]],
  saxe_mirror: [['stone','stone'], ['stick','stone'], ['stick',null]],
  iaxe_mirror: [['iron','iron'], ['stick','iron'], ['stick',null]],
  wshovel: [['planks'], ['stick'], ['stick']], sshovel: [['stone'], ['stick'], ['stick']],
  ishovel: [['iron'], ['stick'], ['stick']],
  stonebrick: [['stone', 'stone'], ['stone', 'stone']],
  sword: [['planks'], ['planks'], ['stick']], ssword: [['stone'], ['stone'], ['stick']], isword: [['iron'], ['iron'], ['stick']],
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
  $('inv-title').textContent = craftingAtWorkbench ? itemName(settings.language,'workbench','Верстак') : translate(settings.language,'inventory');
  $('inventory-window').dataset.station = craftingAtWorkbench ? 'workbench' : 'inventory';
  grid.style.gridTemplateColumns = 'repeat(' + size + ', var(--mc-slot))';
  grid.innerHTML = '';
  for (let i = 0; i < size * size; i++) {
    const type = craftCells[i], b = document.createElement('button');
    b.type = 'button'; b.className = 'mc-slot';
    const def = itemDef(type);
    b.innerHTML = def ? '<img class="px" src="' + itemIcon(type) + '" alt="">' : '';
    b.setAttribute('aria-label', uiText(settings.language,'craft')+' '+(i + 1) + (def ? ': ' + def.name : ': '+uiText(settings.language,'empty')));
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
  result.disabled = !match; result.title = match ? itemDef(match.out).name : uiText(settings.language,'noRecipe');
  result.setAttribute('aria-label', match ? uiText(settings.language,'craft')+': ' + itemDef(match.out).name : uiText(settings.language,'noRecipe'));
  recipes.innerHTML = '';
  for (const r of RECIPES) {
    const pattern = CRAFT_PATTERNS[r.id];
    if (r.table && !craftingAtWorkbench || pattern.length > size || pattern[0].length > size) continue;
    const b = document.createElement('button'); b.type = 'button'; b.className = 'mc-recipe';
    b.title = itemDef(r.out).name + ' — ' + Object.entries(r.needs).map(([t, n]) => itemDef(t).name + ' ×' + n).join(', ');
    b.setAttribute('aria-label', translate(settings.language,'recipes')+': ' + b.title); b.disabled = !canCraft(r);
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
$('inv-move-mode').addEventListener('click', () => { moveOne = !moveOne; $('inv-move-mode').textContent = moveOne ? uiText(settings.language,'one') : translate(settings.language,'allStack'); $('inv-move-mode').setAttribute('aria-pressed', String(moveOne)); });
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
  toast(uiText(settings.language,'crafted')+': '+name+(r.outN > 1 ? ' ×'+r.outN : ''));
  updateInventoryUI();
  scheduleSave();
}

/* выпавшие предметы: физика, притяжение и подбор в инвентарь */
const drops = [];
let pendingSavedDrops=[];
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
    bucket: plane('bucket'), water_bucket: plane('water-bucket'), map: plane('map'),
    spruce: plane('spruce-1-mid'), oak: plane('oak-1-mid'), birch: plane('birch-1-mid'), pine: plane('pine-1-mid'),
    tuft: plane('tuft-1'), flower: plane('flower-1'),
    coal: cube('coal-block-1'), iron: cube('iron-block-1'), chest: cube('chest'), workbench: cube('workbench'),
    stick: plane('stick'), wpick: plane('wood-pick'), spick: plane('stone-pick'), ipick: plane('iron-pick'), waxe: plane('wood-axe'), saxe: plane('stone-axe'), iaxe: plane('iron-axe'), wshovel: plane('wood-shovel'), sshovel: plane('stone-shovel'), ishovel: plane('iron-shovel'), sword: plane('sword-wood'), ssword: plane('sword-stone'), isword: plane('sword-iron'),
  };
}
function spawnDrop(type, x, y, z, pickupDelay = 2.5, notifySave = true) {
  if (!dropMats || !dropMats[type]) return;
  const isPlane = isTreeType(type) || type === 'tuft' || type === 'flower' || ['bucket', 'water_bucket', 'map', 'stick', 'wpick', 'spick', 'ipick', 'waxe', 'saxe', 'iaxe', 'wshovel', 'sshovel', 'ishovel', 'sword', 'ssword', 'isword'].includes(type);
  const mesh = new THREE.Mesh(isPlane ? dropPlaneGeo : dropCubeGeo, dropMats[type]);
  mesh.position.set(x + (Math.random() - 0.5) * 0.3, y, z + (Math.random() - 0.5) * 0.3);
  mesh.rotation.y = Math.random() * 3;
  scene.add(mesh);
  drops.push({
    type, mesh, age: 0, createdAt:Date.now(), pickupDelay, phase: Math.random() * 6.28, resting: false,
    vel: new THREE.Vector3((Math.random() - 0.5) * 1.8, 3.2 + Math.random() * 1.4, (Math.random() - 0.5) * 1.8),
  });
  if(notifySave)scheduleSave();
}
function snapshotDrops() {return drops.map(d=>({type:d.type,x:d.mesh.position.x,y:d.mesh.position.y,z:d.mesh.position.z,createdAt:d.createdAt,pickupDelay:d.pickupDelay}));}
function restoreDrops() {
  const now=Date.now();for(const d of pendingSavedDrops) {
    if(!d || !itemDef(d.type) || !dropMats[d.type] || ![d.x,d.y,d.z,d.createdAt,d.pickupDelay].every(Number.isFinite) || d.createdAt>now || now-d.createdAt>=600000 || d.pickupDelay<0 || d.pickupDelay>60 || !inWorld(Math.floor(d.x),Math.floor(d.y),Math.floor(d.z)))continue;
    spawnDrop(d.type,d.x,d.y,d.z,d.pickupDelay,false);const drop=drops[drops.length-1];drop.mesh.position.set(d.x,d.y,d.z);drop.createdAt=d.createdAt;drop.age=(now-d.createdAt)/1000;drop.vel.set(0,0,0);
  }
  pendingSavedDrops=[];
}
function groundTopAt(x, z, fromY) {
  for (let y = Math.min(WORLD_H - 1, Math.floor(fromY)); y >= 0; y--) {
    if (isSolid(x, y, z)) return y + 1;
  }
  return 1;
}
const dropChest=new THREE.Vector3(),dropToPlayer=new THREE.Vector3();
function updateDrops(dt, nowSec) {
  if(!drops.length)return;
  const now=Date.now(), chest=dropChest.set(player.pos.x,player.pos.y+0.9,player.pos.z);
  let inventoryPrepared=false,picked=0,expired=false;
  for (let i = drops.length - 1; i >= 0; i--) {
    const d = drops[i];
    if (now - d.createdAt >= 600000) {scene.remove(d.mesh);drops.splice(i,1);expired=true;continue;}
    d.age += dt;
    const p=d.mesh.position,toPlayer=dropToPlayer.subVectors(chest,p),dist0=toPlayer.length();
    let eligible=false;
    if(d.age>=d.pickupDelay && dist0<1.1) {
      if(!inventoryPrepared){reconcileStacks();inventoryPrepared=true;}
      eligible=inventoryStacks.some(stack=>!stack || (stack.type===d.type && stack.count<STACK_LIMIT));
    }
    if (eligible) {
      if(dist0 > 0.001)p.addScaledVector(toPlayer.normalize(),dt*(1.2+(1.1-dist0)*2.2));
      d.vel.set(0,0,0);d.resting=false;
    } else {
      const previousY = p.y;
      d.vel.y-=16*dt;p.addScaledVector(d.vel,dt);
      // Sweep from the previous height so a long frame cannot skip a block.
      const restY=groundTopAt(Math.floor(p.x),Math.floor(p.z),previousY)+0.18;
      if(p.y<=restY && d.vel.y<=0){p.y=restY;d.vel.y=0;d.vel.x*=0.8;d.vel.z*=0.8;d.resting=true;}
      else d.resting=false;
    }
    d.mesh.rotation.y+=dt*2.2;
    if(d.resting)p.y+=Math.sin(nowSec*3+d.phase)*0.004;
    if(eligible && picked<16 && p.distanceTo(chest)<0.55) {
      // Reserve the slot immediately so the next drop in this frame sees the
      // real remaining capacity; render the inventory only once per batch.
      let stack=inventoryStacks.find(v=>v && v.type===d.type && v.count<STACK_LIMIT);
      if(stack)stack.count++;
      else {const slot=inventoryStacks.indexOf(null);if(slot<0)continue;inventoryStacks[slot]={type:d.type,count:1};}
      inv[d.type]=(inv[d.type]||0)+1;picked++;scene.remove(d.mesh);drops.splice(i,1);
    }
  }
  if(picked){refreshAfterPickup();playPickup();}
  if(picked || expired)scheduleSave();
}

// Corpses are persisted as data, not meshes. Expiry uses real time even offline.
const corpses=[];
let openedCorpse=null, corpseCheckAt=0, corpseRevision=0;
const corpseRay=new THREE.Raycaster();
const corpseLabels={
 ru:['Останки игрока','Нажмите на предмет, чтобы забрать его. Волки могут съесть останки вместе с вещами.','Разложение через','мин','Забрать всё','Пусто','Инвентарь заполнен'],
 'en-US':['Player remains','Click an item to take it. Wolves can eat the remains and their contents.','Decays in','min','Take all','Empty','Inventory full'],
 es:['Restos del jugador','Pulsa un objeto para recogerlo. Los lobos pueden comer los restos y su contenido.','Se descompone en','min','Tomar todo','Vacío','Inventario lleno'],
 'pt-BR':['Restos do jogador','Toque em um item para pegar. Lobos podem comer os restos e os itens.','Decompõe em','min','Pegar tudo','Vazio','Inventário cheio'],
 fr:['Restes du joueur','Touchez un objet pour le prendre. Les loups peuvent manger les restes et leur contenu.','Décomposition dans','min','Tout prendre','Vide','Inventaire plein'],
 de:['Überreste des Spielers','Gegenstand zum Nehmen anklicken. Wölfe können Überreste und Inhalt fressen.','Verfall in','Min.','Alles nehmen','Leer','Inventar voll'],
 hi:['खिलाड़ी के अवशेष','वस्तु लेने के लिए दबाएँ। भेड़िए अवशेष और सामान खा सकते हैं।','सड़ने का समय','मिनट','सब लें','खाली','इन्वेंटरी भरी है'],
 ar:['رفات اللاعب','اضغط على عنصر لأخذه. يمكن للذئاب أكل الرفات ومحتوياتها.','تتحلل خلال','دقيقة','خذ الكل','فارغ','المخزون ممتلئ'],
 'zh-CN':['玩家遗体','点击物品领取。狼可能吃掉遗体及其中物品。','腐烂剩余','分钟','全部领取','空','物品栏已满'],
 ja:['プレイヤーの遺体','アイテムを押して回収。オオカミが遺体と中身を食べることがあります。','腐敗まで','分','すべて取る','空','インベントリがいっぱいです']
};
const corpseHint={ru:'Останки: ПКМ или ＋', 'en-US':'Remains: right-click or ＋',es:'Restos: clic derecho o ＋','pt-BR':'Restos: clique direito ou ＋',fr:'Restes : clic droit ou ＋',de:'Überreste: Rechtsklick oder ＋',hi:'अवशेष: राइट क्लिक या ＋',ar:'الرفات: انقر بالزر الأيمن أو ＋','zh-CN':'遗体：右键或 ＋',ja:'遺体：右クリックか ＋'};
function addCorpseMesh(body) {
  const group=new THREE.Group();
  const shirt=new THREE.MeshBasicMaterial({color:0x398f95}),pants=new THREE.MeshBasicMaterial({color:0x394b80}),skin=new THREE.MeshBasicMaterial({color:0xc89472});
  function box(w,h,d,material,x,y,z) {const mesh=new THREE.Mesh(new THREE.BoxGeometry(w,h,d),material);mesh.position.set(x,y,z);group.add(mesh);}
  box(.55,.22,.65,shirt,0,.20,0);box(.42,.25,.40,skin,0,.22,.52);
  box(.22,.20,.52,pants,-.16,.17,-.55);box(.22,.20,.52,pants,.16,.17,-.55);
  box(.17,.16,.55,shirt,-.36,.15,0);box(.17,.16,.55,shirt,.36,.15,0);
  group.position.set(body.x,body.y,body.z);group.userData.corpse=body;body.mesh=group;corpses.push(body);corpseRevision++;scene.add(group);return body;
}
function removeCorpse(body) {
  const i=corpses.indexOf(body);if(i<0)return;
  if(openedCorpse===body)closeCorpse();scene.remove(body.mesh);
  body.mesh.traverse(o=>{o.geometry?.dispose();if(o.material)o.material.dispose();});corpses.splice(i,1);corpseRevision++;
}
function clearCorpses() {for(const body of [...corpses])removeCorpse(body);}
function createDeathCorpse() {
  if(openedCorpse)closeCorpse();
  const items={};for(const [type,count] of Object.entries(inv||{}))if(itemDef(type)&&Number.isSafeInteger(count)&&count>0)items[type]=count;
  const p=player.pos;const floor=groundTopAt(Math.floor(p.x),Math.floor(p.z),p.y);
  addCorpseMesh(makeCorpse({x:p.x,y:Math.max(0,Math.min(WORLD_H-1,Math.min(p.y,floor))),z:p.z},items));
  inv=starterInventory();inventoryStacks=Array(36).fill(null);hotbarSlots=Array(9).fill(null);selectedFrom=null;selectedItem=null;tool=null;
  updateInventoryUI();
}
function updateCorpses() {
  const now=Date.now();if(now<corpseCheckAt)return;corpseCheckAt=now+1000;let changed=false;
  for(const body of [...corpses])if(corpseExpired(body,now)){removeCorpse(body);changed=true;}
  if(changed)scheduleSave();if(openedCorpse)renderCorpse();
}
function aimedCorpse() {
  if(!corpses.length)return null;
  corpseRay.setFromCamera({x:0,y:0},camera);
  const hits=corpseRay.intersectObjects(corpses.map(c=>c.mesh),true);
  const hit=hits[0];if(!hit || hit.distance>4.5)return null;
  const block=raycastVoxel(4.5);if(block && block.dist+0.08<hit.distance)return null;
  let object=hit.object;while(object && !object.userData.corpse)object=object.parent;
  return object?.userData.corpse || null;
}
function openAimedCorpse() {
  const body=aimedCorpse();if(!body)return false;
  if(corpseExpired(body)){removeCorpse(body);scheduleSave();return false;}
  openedCorpse=body;heldAction=null;for(const key of Object.keys(keys))keys[key]=false;
  if(document.pointerLockElement)document.exitPointerLock();$('corpse-overlay').hidden=false;renderCorpse();return true;
}
function closeCorpse() {openedCorpse=null;$('corpse-overlay').hidden=true;}
function corpseSpace(type) {
  reconcileStacks();return inventoryStacks.reduce((n,stack)=>n+(!stack?STACK_LIMIT:stack.type===type?Math.max(0,STACK_LIMIT-stack.count):0),0);
}
function takeCorpseItem(type,refresh=true) {
  if(!worldWritable || !openedCorpse || corpseExpired(openedCorpse))return 0;
  const available=openedCorpse.items[type]||0;if(!itemDef(type)||!available)return 0;
  const count=Math.min(available,corpseSpace(type));if(count<=0)return 0;
  inv[type]=(inv[type]||0)+count;openedCorpse.items[type]-=count;if(!openedCorpse.items[type])delete openedCorpse.items[type];
  updateInventoryUI();if(refresh){renderCorpse();saveWorld(false);}return count;
}
function renderCorpse() {
  const body=openedCorpse;if(!body)return;
  const l=corpseLabels[settings.language]||corpseLabels['en-US'];$('corpse-title').textContent=l[0];$('corpse-description').textContent=l[1];
  $('corpse-time').textContent=l[2]+': '+Math.max(0,Math.ceil((body.expiresAt-Date.now())/60000))+' '+l[3];$('corpse-take-all').textContent=l[4];$('corpse-take-all').disabled=!worldWritable;
  const list=$('corpse-items');list.replaceChildren();const entries=Object.entries(body.items).filter(([,v])=>v>0);
  if(!entries.length){list.textContent=l[5];return;}
  for(const [type,count] of entries) {const def=itemDef(type);if(!def)continue;const button=document.createElement('button'),img=document.createElement('img');
    img.src=itemIcon(type);img.alt='';button.append(img,document.createTextNode(def.name+' × '+count));button.type='button';button.disabled=!worldWritable;
    button.addEventListener('click',()=>{if(!takeCorpseItem(type))toast(l[6]);});list.append(button);}
}
$('corpse-close').addEventListener('click',closeCorpse);
$('corpse-overlay').addEventListener('click',e=>{if(e.target===$('corpse-overlay'))closeCorpse();});
$('corpse-take-all').addEventListener('click',()=>{if(!openedCorpse)return;let moved=0;for(const type of Object.keys(openedCorpse.items))moved+=takeCorpseItem(type,false);if(!moved)toast((corpseLabels[settings.language]||corpseLabels['en-US'])[6]);renderCorpse();if(moved)saveWorld(false);});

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
  if (hit.tile === T.DIRT || hit.tile === T.WET_SOIL) return 0.45;
  if (hit.tile === T.SAND) return 0.5;
  if (hit.tile === T.CLAY) return 0.6;
  if (hit.tile === T.ICE) return 0.4;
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
    return tool === 'iaxe' ? 4 : tool === 'saxe' ? 2.8 : tool === 'waxe' ? 1.8 : 1;
  if (hit.type === 'block' && [T.DIRT, T.GRASS, T.SAND, T.CLAY, T.WET_SOIL].includes(hit.tile)) return tool === 'ishovel' ? 4 : tool === 'sshovel' ? 2.8 : tool === 'wshovel' ? 1.8 : 1;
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
      if (d.type === 'tuft' || d.type === 'flower') queueRestoration({kind:'plant', x:d.x, y:d.gy, z:d.z, type:d.type, variant:d.variant, wild:d.wild === true}, 90 + Math.random() * 90);
    }
    playBreak('decor');
  } else {
    const [x, y, z] = hit.cell;
    if (cellOverlapsPlayer(x, y, z)) return;
    const id = idx(x, y, z), was = tiles[id];
    if (was === T.BEDROCK) return;
    if (was === T.ICE) { tiles[id] = T.WATER; markBlockDirty(x,y,z); playBreak('stone'); stats.broken++; scheduleSave(); updateStatLabel(); return; }
    const ownerKey = treeBlockOwners.get(id), owner = ownerKey && voxelTrees.get(ownerKey);
    if (owner && x === owner.x && z === owner.z && was === TREE_BLOCKS[owner.type].log) {
      startVoxelTreeFall(ownerKey); playBreak('log'); stats.broken++; scheduleSave(); updateStatLabel(); return;
    }
    forgetTreeBlock(id);
    tiles[id] = T.AIR;
    const supportedDecor = decorByKey.get(x + ',' + z);
    if (supportedDecor && supportedDecor.gy === y) { decorByKey.delete(x + ',' + z); rebuildDecorAt([supportedDecor]); }
    if ([T.DIRT, T.GRASS, T.SAND, T.CLAY, T.STONE, T.COAL, T.IRON].includes(was)) queueRestoration({kind: 'block', x, y, z, tile: was}, 240 + Math.random() * 240);
    let kind = null;
    if (was === T.CHEST) spawnChestLoot(x + 0.5, y + 0.7, z + 0.5);
    else {
      kind = TREE_TILE_ITEMS[was] || { [T.GRASS]: 'grass', [T.DIRT]: 'dirt', [T.WET_SOIL]: 'dirt', [T.SAND]: 'sand', [T.CLAY]: 'clay', [T.STONE]: 'stone', [T.LOG]: 'log', [T.PLANKS]: 'planks', [T.STONEBRICK]: 'stonebrick', [T.COAL]: 'coal', [T.IRON]: 'iron', [T.WORKBENCH]: 'workbench' }[was];
      if (kind && canHarvest(was, tool)) spawnDrop(kind, x + 0.5, y + 0.7, z + 0.5);
      if (owner && [T.OAK_LEAVES, T.BIRCH_LEAVES, T.PINE_LEAVES, T.SPRUCE_LEAVES].includes(was) && Math.random() < .08) spawnDrop(owner.type, x + 0.5, y + 0.7, z + 0.5);
    }
    const soundKind = [T.STONE,T.STONEBRICK,T.COAL,T.IRON].includes(was)?'stone':was===T.SAND?'sand':TREE_TILE_ITEMS[was]?'log':kind||'dirt';
    playBreak(soundKind);
    markBlockDirty(x, y, z);
  }
  stats.broken++;
  if (hit.type === 'decor') rebuildDecorAt([hit.decor]);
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
    playMineTick(hit.type==='block' ? hit.tile : null);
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
  if (!inWorld(x, y, z) || tileAt(x, y, z) !== T.DIRT || tileAt(x,y+1,z) !== T.AIR) return false;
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
    if (!inWorld(x,1,z)) continue;
    const fromY = i % 2 ? WORLD_H - 1 : Math.min(WORLD_H - 1, Math.floor(player.pos.y) + 2);
    const y = groundTopAt(x, z, fromY) - 1;
    if (tileAt(x, y, z) === T.DIRT && !grassCandidates.has(x + ',' + y + ',' + z) && Math.random() < .15 && growGrassAt(x, y, z)) changed.push([x, y, z]);
  }
  for (const [x, y, z] of changed) markBlockDirty(x, y, z);
  if (changed.length) scheduleSave();
}

// Wild plants can reclaim exposed floors even in mines or player buildings.
// Never replace a block or a player; removing the plant only delays its return.
let wildGrowthTick = 0;
function updateWildGrowth(dt) {
  wildGrowthTick += dt;
  if (wildGrowthTick < 8) return;
  wildGrowthTick = 0;
  for (let i=0;i<12;i++) {
    const x=Math.floor(player.pos.x)+Math.floor(Math.random()*25)-12;
    const z=Math.floor(player.pos.z)+Math.floor(Math.random()*25)-12;
    if (!inWorld(x,1,z) || decorByKey.has(x+','+z)) continue;
    const y=groundTopAt(x,z,Math.min(WORLD_H-1,Math.floor(player.pos.y)+2))-1;
    const floor=tileAt(x,y,z);
    if (![T.GRASS,T.DIRT,T.WET_SOIL,T.SAND,T.CLAY,T.STONE,T.PLANKS,T.STONEBRICK].includes(floor) ||
        !inWorld(x,y+1,z) || tileAt(x,y+1,z)!==T.AIR || cellOverlapsPlayer(x,y+1,z) || cellOverlapsMob(x,y+1,z)) continue;
    const d={x,z,gy:y,type:Math.random()<.2?'flower':'tuft',variant:1+Math.floor(Math.random()*3),wild:true};
    decorByKey.set(x+','+z,d); rebuildDecorAt([d]); scheduleSave(); break;
  }
}
// Мелкие, ограниченные во времени изменения: не заполнять уже занятые клетки.
function queueRestoration(job, delay) {
  restorationJobs.push({...job, due: Date.now() + delay * 1000});
}
let restorationCheckAt = 0;
function updateRestoration() {
  const now = Date.now();
  if (now < restorationCheckAt) return;
  restorationCheckAt = now + 2000;
  let processed = 0, changed = false;
  for (let i = 0; i < restorationJobs.length && processed < 4;) {
    const j = restorationJobs[i];
    if (j.due > now) { i++; continue; }
    processed++;
    if (j.kind === 'block') {
      if (tileAt(j.x,j.y,j.z) !== T.AIR) { restorationJobs.splice(i,1); changed = true; continue; }
      if (cellOverlapsPlayer(j.x,j.y,j.z) || cellOverlapsMob(j.x,j.y,j.z) || decorAtCell(j.x,j.y,j.z)) { j.due = now + 30000; i++; continue; }
      tiles[idx(j.x,j.y,j.z)] = j.tile; markBlockDirty(j.x,j.y,j.z);
    } else {
      const y = j.wild && j.kind === 'plant' ? j.y : groundTopAt(j.x,j.z,WORLD_H-1) - 1;
      const validGround = j.wild && j.kind === 'plant' ? isSolid(j.x,y,j.z) : tileAt(j.x,y,j.z) === T.GRASS;
      if (!validGround || decorByKey.has(j.x+','+j.z) || !inWorld(j.x,y+1,j.z) || tileAt(j.x,y+1,j.z) !== T.AIR || cellOverlapsPlayer(j.x,y+1,j.z) || cellOverlapsMob(j.x,y+1,j.z)) { j.due = now + 30000; i++; continue; }
      if (j.kind === 'seed' && !isTreeType(j.type)) { restorationJobs.splice(i,1); changed = true; continue; }
      if (j.kind === 'plant' && !['tuft','flower'].includes(j.type)) { restorationJobs.splice(i,1); changed = true; continue; }
      decorByKey.set(j.x+','+j.z, {x:j.x,z:j.z,gy:y,type:j.type,variant:j.kind === 'seed' ? 1 : Math.max(1,Math.min(3,Number(j.variant)||1)),stage:1,nextGrowAt:now+60000,wild:j.wild === true});
      rebuildDecorAt([{x:j.x,z:j.z}]);
    }
    restorationJobs.splice(i,1); changed = true;
  }
  if (changed) scheduleSave();
}

/* ------------------------------------------------------------ мобы: свинья, корова, овца и курица */
const MOB_TEXTURES = ['mob-pig-face', 'mob-pig-side', 'mob-cow-face', 'mob-cow-side', 'mob-sheep-face', 'mob-sheep-wool', 'mob-chicken-face', 'mob-chicken-side', 'mob-monster-face', 'mob-monster-side', 'mob-wolf-face', 'mob-wolf-side'];
const MOB_DEFS = {
  pig:     { name: 'Свинья', speed: 1.15, face: 'mob-pig-face',     side: 'mob-pig-side',     leg: 0xe78aa2, dark: 0xd96b88, extra: 0xe97f9a },
  cow:     { name: 'Корова', speed: 1.0,  face: 'mob-cow-face',     side: 'mob-cow-side',     leg: 0x8a5a38, dark: 0x6f4a2f, extra: 0xe8e0c8 },
  sheep:   { name: 'Овца',   speed: 1.05, face: 'mob-sheep-face',   side: 'mob-sheep-wool',   leg: 0x57504a, dark: 0x3d3833, extra: 0x8f857a },
  chicken: { name: 'Курица', speed: 1.45, face: 'mob-chicken-face', side: 'mob-chicken-side', leg: 0xfb8c00, dark: 0xef6c00, extra: 0xe53935 },
  wolf:    { name: 'Волк', speed: 1.3, face: 'mob-wolf-face', side: 'mob-wolf-side', leg: 0x90918a, dark: 0x51544f, extra: 0xc7c7bd, health: 18 },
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
  } else if (type === 'wolf') {
    body = mobBox(.5,.48,.86,M.side,0,.62,0);bodyY=.62;
    head = mobBox(.42,.42,.42,[M.side,M.side,M.side,M.side,M.face,M.side],0,.82,.57);
    const muzzle=mobBox(.25,.18,.16,M.extra,0,.72,.83);
    const earL=mobBox(.12,.19,.12,M.dark,-.15,1.09,.57),earR=mobBox(.12,.19,.12,M.dark,.15,1.09,.57);
    const tail=mobBox(.12,.34,.12,M.side,0,.78,-.55);tail.rotation.x=-.7;
    g.add(body,head,muzzle,earL,earR,tail);
    addLeg(-.17,.28,.13,.38);addLeg(.17,.28,.13,.38);addLeg(-.17,-.28,.13,.38);addLeg(.17,-.28,.13,.38);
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
  // Tag individual hitboxes, including facial features; limbs remain distinct.
  for (const mesh of g.children) {
    if (mesh === head) mesh.userData.hitZone='head';
    else if (mesh === body) mesh.userData.hitZone='body';
    else if (legs.includes(mesh)) mesh.userData.hitZone='leg';
    else if ((g.userData.arms || []).includes(mesh)) mesh.userData.hitZone='arm';
    else if (Math.abs(mesh.position.y-head.position.y)<.38 && Math.abs(mesh.position.z-head.position.z)<.46) mesh.userData.hitZone='head';
    else mesh.userData.hitZone='body';
  }
  return { group: g, parts: { legs, head, body, bodyY, arms: g.userData.arms || null } };
}
function spawnMobs() {
  for (const m of mobs) mobRoot.remove(m.group);
  mobs.length = 0;
  if (!mobMats) return;
  const rand = engineRng((seed ^ 0x51ab1) >>> 0);
  const plan = [['pig', 12], ['cow', 10], ['sheep', 12], ['chicken', 14], ['wolf', 8]];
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
        phase: rand() * 6.28, lastPushAt: -9999, health:MOB_DEFS[type].health||12,
      };
      built.group.userData.mob = mob;
      mobRoot.add(built.group);
      mobs.push(mob);
      placed++;
    }
  }
  // Опасные мобы появляются после генерации или загрузки данжей.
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
    return o ? { mob: o.userData.mob, dist: h.distance, zone: h.object.userData.hitZone || 'body' } : null;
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
  // Pushing is not an attack: avoid a loud cry on every bump.
  if (Math.random() < 0.15) playMobSound(mob.type, 0.06);
}
function playMobSound(type, vol) {
  const clips={pig:['mobs_pig'],cow:['mobs_cow'],sheep:['mobs_sheep'],chicken:['mobs_chicken.1','mobs_chicken.2']};
  if (clips[type]) playSample(clips[type],vol);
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
// Keep wildlife near the explorer instead of leaving every animal at spawn.
let wildlifeTick = 0;
function updateWildlife(dt) {
  wildlifeTick += dt;
  if (wildlifeTick < 4 || !mobMats) return;
  wildlifeTick = 0;
  for (let i=mobs.length-1;i>=0;i--) {
    const m=mobs[i], p=m.group.position;
    if (m.def.hostile || Math.hypot(p.x-player.pos.x,p.z-player.pos.z) <= 100) continue;
    mobRoot.remove(m.group);
    m.group.traverse(o => { if (o.geometry) o.geometry.dispose(); });
    mobs.splice(i,1);
  }
  if (mobs.filter(m => !m.def.hostile && Math.hypot(m.group.position.x-player.pos.x,m.group.position.z-player.pos.z)<50).length >= 8) return;
  const types=['pig','cow','sheep','chicken','wolf'];
  for (let attempt=0;attempt<18;attempt++) {
    const angle=Math.random()*Math.PI*2, radius=15+Math.random()*22;
    const x=Math.floor(player.pos.x+Math.cos(angle)*radius), z=Math.floor(player.pos.z+Math.sin(angle)*radius);
    if (!inWorld(x,1,z)) continue;
    const y=groundTopAt(x,z,WORLD_H-1), type=types[Math.floor(Math.random()*types.length)];
    if (tileAt(x,y-1,z)!==T.GRASS || tileAt(x,y,z)!==T.AIR || decorAtCell(x,y,z) || !mobCanEnter(x+.5,y,z+.5,mobHeight(type))) continue;
    const built=buildMobMesh(type);
    built.group.position.set(x+.5,y,z+.5);
    const mob={type,def:MOB_DEFS[type],group:built.group,parts:built.parts,
      yaw:Math.random()*6.28,vy:0,grounded:true,state:'idle',timer:Math.random()*3,
      tx:x+.5,tz:z+.5,fleeT:0,graze:0,phase:Math.random()*6.28,lastPushAt:-9999,health:MOB_DEFS[type].health||12};
    built.group.userData.mob=mob; mobRoot.add(built.group); mobs.push(mob); break;
  }
}
function updateMobs(dt, now) {
  for (const m of mobs) {
    if (m.hitFlashUntil && now >= m.hitFlashUntil) restoreMobFlash(m);
    if (m.type === 'monster') { updateMonster(m, dt, now); continue; }
    const p = m.group.position;
    if (m.grounded && mobFootTiles(p.x, p.y, p.z).some(isLeafTile)) recoverMobFromLeaves(m);
    m.timer -= dt;
    if (m.graze > 0) m.graze -= dt;
    const dxP = p.x - player.pos.x, dzP = p.z - player.pos.z;
    const distP = Math.hypot(dxP, dzP);
    let moving = false, spd = m.def.speed;
    // Wolves pursue only corpses in their loaded simulation area. Unloaded
    // areas still decay by timestamps but cannot simulate an unseen animal.
    let prey=null;
    if(m.type==='wolf' && worldWritable && m.fleeT<=0 && corpses.length) {
      if(m.corpseRevision!==corpseRevision || now>=(m.preyCheckAt||0)) {
        m.prey=nearestCorpse(corpses,p,Date.now());m.corpseRevision=corpseRevision;m.preyCheckAt=now+1000;
      }
      if(m.prey?.mesh?.parent && !corpseExpired(m.prey))prey=m.prey;
    }
    if(prey && Math.hypot(prey.x-p.x,prey.z-p.z)<1.1) {
      m.eating=(m.eating||0)+dt;m.state='idle';m.timer=1;m.graze=.5;
      if(m.eating>=5) {removeCorpse(prey);m.eating=0;saveWorld(false);}
    } else if(prey) {m.eating=0;m.state='walk';m.tx=prey.x;m.tz=prey.z;m.timer=1;}
    else m.eating=0;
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
        m.tx = clampNum(p.x + Math.sin(a) * r, -WORLD_LIMIT + 2, WORLD_LIMIT - 2);
        m.tz = clampNum(p.z + Math.cos(a) * r, -WORLD_LIMIT + 2, WORLD_LIMIT - 2);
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
    p.x = clampNum(p.x, -WORLD_LIMIT + 1.5, WORLD_LIMIT - 1.5);
    p.z = clampNum(p.z, -WORLD_LIMIT + 1.5, WORLD_LIMIT - 1.5);
    // анимация: шаг ног, покачивание тела и щипание травы головой
    if (moving && m.grounded) m.phase += dt * spd * 4.2;
    const sw = moving && m.grounded ? Math.sin(m.phase) * 0.5 : 0;
    m.parts.legs.forEach((leg, i) => { leg.rotation.x = (i === 0 || i === 3) ? sw : -sw; });
    m.parts.body.position.y = m.parts.bodyY + (moving && m.grounded ? Math.abs(Math.sin(m.phase)) * 0.03 : 0);
    const headTarget = (m.graze > 0 && !moving) ? 0.55 : 0;
    m.parts.head.rotation.x += (headTarget - m.parts.head.rotation.x) * Math.min(1, dt * 3);
    m.group.rotation.y = m.yaw;
    if (distP < 13 && now - mobSoundAt > 12000 && Math.random() < dt * 0.004) {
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
  p.x = clampNum(p.x, -WORLD_LIMIT + 1.5, WORLD_LIMIT - 1.5); p.z = clampNum(p.z, -WORLD_LIMIT + 1.5, WORLD_LIMIT - 1.5);
  m.phase += dt * spd * 4; const sw = Math.sin(m.phase) * 0.6;
  m.parts.legs.forEach((leg, i) => { leg.rotation.x = (i === 0 || i === 3) ? sw : -sw; });
  if (m.parts.arms) m.parts.arms.forEach((arm) => { arm.rotation.x = -1.4 + Math.sin(m.phase) * 0.2; });
  m.group.rotation.y = m.yaw;
}
// Materials are normally shared between animals: replace only the hit mob's
// mesh references, then restore them. Never tint a shared material in place.
const mobHitMaterial = new THREE.MeshBasicMaterial({color:0xff3333});
function flashMob(mob, now) {
  if (!mob.hitFlashMaterials) {
    mob.hitFlashMaterials=[];
    mob.group.traverse(mesh=>{if(mesh.isMesh){mob.hitFlashMaterials.push([mesh,mesh.material]);mesh.material=mobHitMaterial;}});
  }
  mob.hitFlashUntil=now+1000;
}
function restoreMobFlash(mob) {
  for (const [mesh,material] of mob.hitFlashMaterials || []) mesh.material=material;
  mob.hitFlashMaterials=null;mob.hitFlashUntil=0;
}
function attackMob(aimed = null) {
  const now = performance.now(); if (now - lastAttackAt < 300) return false; lastAttackAt = now;
  // Swing on a miss too; impact audio and damage only occur for a visible target.
  swingT = 1; playSwing();
  const am = aimed || aimMob();
  if (!am) return false;
  const wall = raycastVoxel();
  if (wall && am.dist > wall.dist + 0.4) return false;
  playImpact(); playMobSound(am.mob.type, 0.18); showHitMarker();
  const baseDamage = tool === 'isword' ? 10 : tool === 'ssword' ? 8 : tool === 'sword' ? 6 : tool ? 2 : 1;
  am.mob.health -= damageForHit(baseDamage, am.zone, am.mob.armor);
  flashMob(am.mob, now);
  const p = am.mob.group.position;
  let dx = p.x - player.pos.x, dz = p.z - player.pos.z; const l = Math.hypot(dx, dz) || 1;
  dx /= l; dz /= l;
  tryMobMove(am.mob, p.x + dx * 0.7, p.z + dz * 0.7);
  am.mob.vy = 3; am.mob.fleeT = 2.4; am.mob.state = 'walk';
  am.mob.tx = p.x + dx * 6; am.mob.tz = p.z + dz * 6;
  if (am.mob.health <= 0) killMob(am.mob);
  return true;
}
function killMob(mob) {
  mobRoot.remove(mob.group);
  restoreMobFlash(mob); mob.group.traverse(o=>{if(o.geometry)o.geometry.dispose();});
  const i = mobs.indexOf(mob); if (i >= 0) mobs.splice(i, 1);
  const p = mob.group.position;
  if (mob.type === 'monster' && dropMats) { spawnDrop('coal', p.x, p.y + 1, p.z); spawnDrop('iron', p.x, p.y + 1, p.z); }
  playImpact();
}
function damagePlayer(amount) {
  health -= amount; hurtFlashT = 0.5; updateHealthHUD();
  playImpact();
  if (health <= 0) {
    const deathX=Math.floor(player.pos.x),deathZ=Math.floor(player.pos.z);
    if(worldWritable) createDeathCorpse(); else toast(readOnlyNotice(settings.language));
    health = 100; updateHealthHUD();
    const gx = Math.floor(WORLD_W / 2), gz = Math.floor(WORLD_D / 2);
    let gy = 0; for (let y = WORLD_H - 1; y >= 0; y--) if (tileAt(gx, y, gz) !== T.AIR) { gy = y; break; }
    player.pos.set(gx + 0.5, gy + 1.02, gz + 0.5); player.vel.set(0, 0, 0); player.yaw = 0.7; player.pitch = -0.12;
    if(worldWritable) saveWorld(false);
    toast(uiText(settings.language,'death')+(worldWritable?' · '+(corpseHint[settings.language]||corpseHint['en-US'])+' ('+deathX+', '+deathZ+')':'')); playChime();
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
  toast(itemDef('chest').name+': +'+itemDef(a).name+' ×'+(a === 'spick' ? 1 : 2)+', +'+itemDef(b).name+' ×'+(b === 'spick' ? 1 : 2));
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
    if (!run || offset + run > bytes.length || value > T.SNOW) throw new Error('Invalid world');
    bytes.fill(value, offset, offset + run); offset += run;
  }
  if (offset !== bytes.length) throw new Error('Incomplete world');
  return bytes;
}
function serialize() {
  return JSON.stringify({
    seed, tilesRleB64: encodeTilesRle(), decor: Array.from(decorByKey.values()),
    player: { x: player.pos.x, y: player.pos.y, z: player.pos.z, yaw: player.yaw, pitch: player.pitch, fly: player.fly },
    stats, tool, inv, health, hotbarSlots, inventoryStacks, selectedSlot, droppedItems:snapshotDrops(), corpses:corpses.map(({mesh,...data})=>data), voxelTrees: Array.from(voxelTrees.values()), restorationJobs, lakes, dayTime, climate, dungeonSpawns, snowCells: [...snowCells.values()], worldSimulationSeconds, chunkLastSimulation: snapshotChunkTimes(), mapExplored: [...mapExplored], mapMarkers, streamTerrainVersion: streamWorld?.version ?? 2, streamEdits: streamWorld?.snapshot() || [], streamDecorChunks: [...streamDecorChunks], streamWaterChunks: [...streamWaterChunks],
  });
}
let saveTimer = 0, lastSaveStartedAt = 0, dirtySinceSave = false;
// Coalesce frequent climate, water and vegetation changes. Manual saves and
// backgrounding the tab still request an immediate snapshot.
function scheduleSave() {
  dirtySinceSave = true;
  if (saveTimer) return;
  const delay=Math.max(400,8000-(Date.now()-lastSaveStartedAt));
  saveTimer=setTimeout(() => { saveTimer=0; saveWorld(false); },delay);
}
document.addEventListener('visibilitychange', () => {
  if (document.hidden && dirtySinceSave) saveWorld(false);
});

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
      const x = Math.max(-WORLD_LIMIT, Math.min(WORLD_LIMIT - 1, Math.floor(f.d.x + f.direction.x * reach)));
      const z = Math.max(-WORLD_LIMIT, Math.min(WORLD_LIMIT - 1, Math.floor(f.d.z + f.direction.z * reach)));
      const y = Math.max(0, groundTopAt(x, z, WORLD_H - 1) - 1);
      spawnBreakParticles({type: 'block', tile: TREE_BLOCKS[f.d.type].log, cell: [x, y, z]}, 9);
      playBreak('log');
    }
    if (!pose.done) continue;
    scene.remove(f.group); fallingVoxelTrees.splice(i, 1);
    for (let n = 0; n < f.logs; n++) {
      const x = Math.max(-WORLD_LIMIT + .5, Math.min(WORLD_LIMIT - .5, f.d.x + .5 + f.direction.x * n * .8));
      const z = Math.max(-WORLD_LIMIT + .5, Math.min(WORLD_LIMIT - .5, f.d.z + .5 + f.direction.z * n * .8));
      const y = groundTopAt(Math.floor(x), Math.floor(z), WORLD_H - 1);
      spawnDrop(TREE_BLOCKS[f.d.type].item, x, y + .6, z);
    }
    const sx = Math.max(-WORLD_LIMIT + .5, Math.min(WORLD_LIMIT - .5, f.d.x + .5 + f.direction.x * f.logs * .8));
    const sz = Math.max(-WORLD_LIMIT + .5, Math.min(WORLD_LIMIT - .5, f.d.z + .5 + f.direction.z * f.logs * .8));
    spawnDrop(f.d.type, sx, groundTopAt(Math.floor(sx), Math.floor(sz), WORLD_H - 1) + .6, sz);
    queueRestoration({kind:'seed', x:Math.floor(sx), y:Math.floor(f.d.gy), z:Math.floor(sz), type:f.d.type}, 45 + Math.random() * 45);
    scheduleSave();
  }
}
function clearFallingVoxelTrees() { for (const f of fallingVoxelTrees) scene.remove(f.group); fallingVoxelTrees.length = 0; }

function startTreeFall(d) {
  decorByKey.delete(d.x + ',' + d.z);
  spawnDrop(d.type, d.x + .5, d.gy + 1.2, d.z + .5);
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

const TREE_GROW_MS = 60; // seconds until a planted sapling can first grow
let treeGrowCheckAt = 0;
function growPlantedTrees() {
  const now = Date.now();
  if (now < treeGrowCheckAt) return;
  treeGrowCheckAt = now + 500;
  const near = d => (d.x - player.pos.x) ** 2 + (d.z - player.pos.z) ** 2 <= 48 ** 2;
  const candidates = [];
  for (const d of decorByKey.values()) if (isTreeType(d.type) && (d.stage || 1) === 1 && d.nextGrowAt && now >= d.nextGrowAt && near(d)) candidates.push({d, stage: now - d.nextGrowAt >= 20000 ? 3 : 2});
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

// Compression runs in a worker; the committed save lives in IndexedDB.
let saveWorker = null, saveWorkerFailed = false, saveInFlight = false;
let savePending = false, savePendingToast = false, saveEpoch = 0;
function saveWorld(showToast) {
  if (!worldWritable) { if (saveTimer) clearTimeout(saveTimer); saveTimer=0; dirtySinceSave=false; if(showToast) toast(readOnlyNotice(settings.language)); return; }
  if (saveTimer) { clearTimeout(saveTimer); saveTimer=0; }
  if (saveInFlight) { savePending = true; savePendingToast ||= showToast; return; }
  dirtySinceSave = false; lastSaveStartedAt = Date.now();
  const epoch = saveEpoch;
  saveInFlight = true;
  const finish = () => {
    saveInFlight = false;
    if (savePending) { const notify = savePendingToast; savePending = savePendingToast = false; saveWorld(notify); }
  };
  const commit = async data => {
    try {
      if (epoch === saveEpoch) {
        await saveStore.write(data);
        knownSavedWorld = true;
        if (showToast && epoch === saveEpoch) toast(uiText(settings.language,'worldSaved'));
      }
    } catch (_) { if (showToast && epoch === saveEpoch) toast(uiText(settings.language,'saveFailed')); }
    finally { finish(); }
  };
  const saveSynchronously = () => {
    try { void commit(serialize()); }
    catch (_) { if (showToast) toast(uiText(settings.language,'saveFailed')); finish(); }
  };
  if (saveWorkerFailed || typeof Worker === 'undefined') { saveSynchronously(); return; }
  try {
    if (!saveWorker) saveWorker = new Worker('save-worker.js');
    const worker = saveWorker;
    const snapshot = tiles.slice();
    const state = { seed, decor: Array.from(decorByKey.values()),
      player: { x: player.pos.x, y: player.pos.y, z: player.pos.z, yaw: player.yaw, pitch: player.pitch, fly: player.fly },
      stats, tool, inv, health, hotbarSlots, inventoryStacks, selectedSlot, droppedItems:snapshotDrops(), corpses:corpses.map(({mesh,...data})=>data), voxelTrees: Array.from(voxelTrees.values()), restorationJobs, lakes, dayTime, climate, dungeonSpawns, snowCells: [...snowCells.values()], worldSimulationSeconds, chunkLastSimulation: snapshotChunkTimes(), mapExplored: [...mapExplored], mapMarkers, streamTerrainVersion: streamWorld?.version ?? 2, streamEdits: streamWorld?.snapshot() || [], streamDecorChunks: [...streamDecorChunks], streamWaterChunks: [...streamWaterChunks] };
    worker.onmessage = ({data}) => { void commit(data); };
    worker.onerror = () => {
      worker.terminate(); saveWorker = null; saveWorkerFailed = true;
      if (epoch === saveEpoch) saveSynchronously(); else finish();
    };
    worker.postMessage({tiles: snapshot, state}, [snapshot.buffer]);
  } catch (_) {
    if (saveWorker) saveWorker.terminate();
    saveWorker = null; saveWorkerFailed = true;
    saveSynchronously();
  }
}
async function loadWorld() {
  try {
    const raw = await saveStore.read();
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
    dungeonSpawns = Array.isArray(data.dungeonSpawns) ? data.dungeonSpawns.filter(p => p && Number.isFinite(p.x) && Number.isFinite(p.y) && Number.isFinite(p.z) && inWorld(Math.floor(p.x),Math.floor(p.y),Math.floor(p.z))).slice(0,100) : [];
    tiles = bytes;
    resetHorizon();
    mapExplored = new Map(); mapMarkers = [];
    if (Array.isArray(data.mapExplored)) for (const e of data.mapExplored) {
      if (Array.isArray(e) && typeof e[0] === 'string' && /^-?\d+,-?\d+$/.test(e[0]) && Array.isArray(e[1]) && e[1].length === 16 && e[1].every(n => Number.isInteger(n) && n >= 0 && n <= 24)) mapExplored.set(e[0],e[1]);
    }
    if (Array.isArray(data.mapMarkers)) mapMarkers = data.mapMarkers.filter(m => m && Number.isFinite(m.x) && Number.isFinite(m.z) && m.x>=-WORLD_LIMIT && m.x<WORLD_LIMIT && m.z>=-WORLD_LIMIT && m.z<WORLD_LIMIT && typeof m.name==='string').slice(0,100).map(m=>({x:m.x,z:m.z,name:m.name.slice(0,32)}));
    worldSimulationSeconds = Number.isFinite(data.worldSimulationSeconds) ? Math.max(0,data.worldSimulationSeconds) : 0;
    chunkLastSimulation = new Map(); pendingCatchup.clear();
    if (Array.isArray(data.chunkLastSimulation)) for (const entry of data.chunkLastSimulation) {
      if (Array.isArray(entry) && typeof entry[0] === 'string' && /^-?\d+,-?\d+$/.test(entry[0]) && Number.isFinite(entry[1]))
        chunkLastSimulation.set(entry[0],Math.max(0,Math.min(worldSimulationSeconds,entry[1])));
    }
    streamDecorChunks = new Set(Array.isArray(data.streamDecorChunks) ? data.streamDecorChunks.filter(k => typeof k === 'string' && /^-?\d+,-?\d+$/.test(k)) : []);
    streamWaterChunks = new Set(Array.isArray(data.streamWaterChunks) ? data.streamWaterChunks.filter(k => typeof k === 'string' && /^-?\d+,-?\d+$/.test(k)) : []);
    enableStreamTiles(data.streamEdits, data.streamTerrainVersion === 2 ? 2 : 1);
    decorByKey = new Map(); voxelTrees = new Map(); treeBlockOwners = new Map();
    for (const d of data.decor || []) if (d && Number.isInteger(d.x) && Number.isInteger(d.z) && Number.isInteger(d.gy) && inWorld(d.x,d.gy,d.z)) decorByKey.set(d.x + ',' + d.z, d);
    if (data.player) {
      player.pos.set(data.player.x, data.player.y, data.player.z);
      player.yaw = data.player.yaw ?? 0.7;
      player.pitch = data.player.pitch ?? -0.12;
      player.fly = !!data.player.fly;
    }
    if (data.stats) stats = data.stats;
    if (typeof data.health === 'number') health = data.health;
    pendingSavedDrops=Array.isArray(data.droppedItems)?data.droppedItems:[];
    clearCorpses();
    for(const body of restoreCorpses(data.corpses,type=>!!itemDef(type),inWorld)) addCorpseMesh(body);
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
    restorationJobs = Array.isArray(data.restorationJobs) ? data.restorationJobs.filter(j => j && Number.isFinite(j.due) && Number.isInteger(j.x) && Number.isInteger(j.y) && Number.isInteger(j.z) && inWorld(j.x, j.y, j.z) && (['seed', 'plant'].includes(j.kind) || (j.kind === 'block' && [T.DIRT, T.GRASS, T.SAND, T.CLAY, T.STONE, T.COAL, T.IRON].includes(j.tile)))) : [];
    lakes = Array.isArray(data.lakes) ? data.lakes.slice(0, 8192).filter(l => l && Array.isArray(l.cells)).map(l => ({
      cells: l.cells.filter(c => c && Number.isInteger(c.x) && Number.isInteger(c.y) && Number.isInteger(c.z) && inWorld(c.x,c.y,c.z) && c.y > 0),
      kind: ['puddle','river','lake','sea','ocean','spill'].includes(l.kind) ? l.kind : 'lake',
      level: Number.isFinite(l.level) ? Math.max(0, Math.min(1, l.level)) : null,
      flowing: l.flowing === true,
      naturalRunoff: l.naturalRunoff === true,
      overflowVolume: Number.isFinite(l.overflowVolume) ? Math.max(0, l.overflowVolume) : 0,
      drySeconds: Number.isFinite(l.drySeconds) ? Math.max(0, Math.min(100000, l.drySeconds)) : 0,
      spillAge: Number.isFinite(l.spillAge) ? Math.max(0, Math.min(200, l.spillAge)) : 0,
      snow: Number.isFinite(l.snow) ? Math.max(0, Math.min(10, l.snow)) : 0,
      heat: Number.isFinite(l.heat) ? Math.max(0, Math.min(10000, l.heat)) : 0,
      puddleHeat: Number.isFinite(l.puddleHeat) ? Math.max(0, Math.min(10000, l.puddleHeat)) : 0,
      cursor: Number.isInteger(l.cursor) ? Math.max(0, Math.min(100, l.cursor)) : 0,
      dried: !!l.dried,
    })) : [];
    snowCells = new Map(); snowTick = snowCursor = 0;
    if (Array.isArray(data.snowCells)) for (const c of data.snowCells.slice(0,4096)) {
      if (c && Number.isInteger(c.x) && Number.isInteger(c.y) && Number.isInteger(c.z) && inWorld(c.x,c.y,c.z) && tileAt(c.x,c.y,c.z) === T.SNOW) snowCells.set(idx(c.x,c.y,c.z),c);
    }
    waterLevels = new Map();
    for (const lake of lakes) {
      if (lake.level === null) lake.level = lake.cells.length ? lake.cells.filter(c => [T.WATER,T.ICE].includes(tileAt(c.x,c.y,c.z))).length / lake.cells.length : 0;
      const level = visibleWaterLevel(lake.level);
      for (const c of lake.cells) if ([T.WATER,T.ICE].includes(tileAt(c.x,c.y,c.z))) waterLevels.set(idx(c.x,c.y,c.z), level);
    }
    if (Number.isFinite(data.dayTime)) dayTime = ((data.dayTime % 1) + 1) % 1;
    climate = data.climate && Number.isFinite(data.climate.elapsed) && Number.isFinite(data.climate.untilChange)
      ? {elapsed: Math.max(0, data.climate.elapsed % 600), precip: data.climate.precip === true, untilChange: Math.max(0, Math.min(120, data.climate.untilChange)), event: Number.isInteger(data.climate.event) ? Math.max(0, data.climate.event % 1000000) : 0}
      : {elapsed: 0, precip: false, untilChange: 45};
    restoreVoxelTrees(data.voxelTrees);
    // Upgrade old crown geometry only if every new cell is available; never overwrite builds.
    for (const tree of [...voxelTrees.values()]) if (tree.shapeVersion !== (tree.type==='oak'?3:2)) materializeTree(tree, tree.stage, true, false);
    convertLegacyTrees(true);
    promoteNearbyNaturalTrees(false);
    return true;
  } catch (err) {
    return false;
  }
}

/* ------------------------------------------------------------ звук: короткие локальные сэмплы и мягкий синтез */
let audioCtx = null, masterGain = null, musicGain = null, noiseBuffer = null, lastErrorAt = 0;
const soundBuffers=new Map(); let soundsLoading=false;
const sampleNames=['mobs_pig','mobs_cow','mobs_sheep','mobs_chicken.1','mobs_chicken.2','default_dig_choppy.1','default_dig_choppy.2','default_dig_choppy.3','default_gravel_dig.1','default_gravel_dig.2','default_gravel_dug.1','default_gravel_dug.2','default_sand_footstep.1','default_sand_footstep.2','default_dig_snappy'];
function loadSoundSamples() {
  if(soundsLoading || !audioCtx)return;soundsLoading=true;
  for(const name of sampleNames) fetch(new URL('./assets/sounds/'+name+'.ogg',import.meta.url)).then(r=>{if(!r.ok)throw Error('sound unavailable');return r.arrayBuffer();}).then(data=>audioCtx.decodeAudioData(data)).then(buffer=>soundBuffers.set(name,buffer)).catch(()=>{});
}
function playSample(names,vol=0.2) {
  if(!audioReady() || !settings.effects || !settings.master || document.hidden)return false;
  const loaded=names.map(name=>soundBuffers.get(name)).filter(Boolean);if(!loaded.length)return false;
  try {const source=audioCtx.createBufferSource(),gain=audioCtx.createGain();source.buffer=loaded[Math.floor(Math.random()*loaded.length)];source.playbackRate.value=.96+Math.random()*.08;gain.gain.value=vol;source.connect(gain);gain.connect(masterGain);source.start();return true;}catch(_){return false;}
}
let soundOn = true;
try { soundOn = localStorage.getItem('pixel-world-sound') !== '0'; } catch (err) { /* оставим включённым */ }

function ensureAudio() {
  try {
    if (!audioCtx) {
      const AC = window.AudioContext || window.webkitAudioContext;
      if (!AC) return false;
      audioCtx = new AC();
      masterGain = audioCtx.createGain();
      masterGain.connect(audioCtx.destination);
      musicGain = audioCtx.createGain(); musicGain.connect(audioCtx.destination);
      applyAudioSettings();
      loadSoundSamples();
    }
    if (audioCtx.state === 'suspended') audioCtx.resume();
    return true;
  } catch (err) {
    return false;
  }
}
function applyAudioSettings() {
  if (!audioCtx || !masterGain || !musicGain) return;
  const master = soundOn ? settings.master / 100 : 0;
  masterGain.gain.value = 1.35 * master * settings.effects / 100;
  musicGain.gain.value = 0.66 * master * settings.music / 100;
}
let musicClock=0, musicStep=0;
// Sparse, low, softly enveloped notes instead of a constant high-pitched beep.
const musicMelody=[130.81,164.81,196,146.83,174.61,164.81,123.47,146.83];
function updateMusic(dt) {
  if (!audioCtx || !musicGain || !soundOn || !settings.music || !settings.master || document.hidden) return;
  musicClock -= dt; if(musicClock>0) return;
  musicClock=8;const t=audioCtx.currentTime,osc=audioCtx.createOscillator(),envelope=audioCtx.createGain();
  osc.type='sine';osc.frequency.value=musicMelody[musicStep++ % musicMelody.length];
  envelope.gain.setValueAtTime(.001,t);envelope.gain.linearRampToValueAtTime(.05,t+.9);envelope.gain.exponentialRampToValueAtTime(.001,t+4.5);
  osc.connect(envelope);envelope.connect(musicGain);osc.start(t);osc.stop(t+4.55);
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
  const clips = kind==='log'||kind==='planks'||kind==='workbench' ? ['default_dig_choppy.1','default_dig_choppy.2','default_dig_choppy.3'] : kind==='decor' ? ['default_dig_snappy'] : kind==='sand'||kind==='grass'||kind==='dirt'||kind==='clay' ? ['default_sand_footstep.1','default_sand_footstep.2'] : ['default_gravel_dug.1','default_gravel_dug.2'];
  if(!playSample(clips,.30)) noiseHit(.12,.12,'lowpass',700);
}
function playPlace() { noiseHit(.06,.13,'lowpass',750); }
function playPlant() { noiseHit(.07,.10,'lowpass',1000); }
function playStep(alt) { noiseHit(.045,.065,'lowpass',alt?500:650); }
function playSwing() { noiseHit(.07,.045,'bandpass',1000,.7); }
function playImpact() { noiseHit(.10,.22,'lowpass',420);tone('sine',95,55,.10,.12); }
function playJump() { noiseHit(.07,.045,'lowpass',700); }
function playLand(k) { noiseHit(.10,.18*k,'lowpass',500); }
function playError() { const now=performance.now();if(now-lastErrorAt<1200)return;lastErrorAt=now;noiseHit(.04,.035,'lowpass',450); }
function playSelect() { noiseHit(.02,.025,'lowpass',700); }
function playChime() { noiseHit(.04,.035,'lowpass',800); }
function playPickup() { noiseHit(.035,.045,'lowpass',850); }
function playCraft() { noiseHit(.07,.12,'lowpass',700); }
function playMineTick(tile) {
  const clips=[T.LOG,T.BIRCH_LOG,T.PINE_LOG,T.SPRUCE_LOG,T.PLANKS].includes(tile)?['default_dig_choppy.1','default_dig_choppy.2','default_dig_choppy.3']:[T.STONE,T.STONEBRICK,T.COAL,T.IRON].includes(tile)?['default_gravel_dig.1','default_gravel_dig.2']:['default_sand_footstep.1','default_sand_footstep.2'];
  if(!playSample(clips,.12)) noiseHit(.04,.05,'lowpass',800);
}
function setSoundOn(v) {
  soundOn = v;
  applyAudioSettings();
  try { localStorage.setItem('pixel-world-sound', v ? '1' : '0'); } catch (err) { /* не критично */ }
  const btn = $('btn-sound');
  if (btn) {
    btn.textContent = v ? '🔊' : '🔇';
    btn.setAttribute('aria-pressed', String(v));
    btn.setAttribute('aria-label',uiText(settings.language,v?'soundOn':'soundOff'));
    btn.title = uiText(settings.language,v?'soundOn':'soundOff')+' (M)';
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
  const hint = $('tool-hint'); if (hint) hint.textContent = settings.language==='ru' ? (TOOL_HINTS[name] || '') : (itemDef(name)?.name || '');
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
  } else if (!await requestGameFullscreen()) toast(extraText(settings.language,'fullscreenFail'));
});
document.addEventListener('fullscreenchange', () => {
  const btn = $('btn-fullscreen');
  btn.setAttribute('aria-label', extraText(settings.language,'fullscreen'));
  btn.title = btn.getAttribute('aria-label');
  resize();
});
$('btn-sound').addEventListener('click', () => setSoundOn(!soundOn));
$('btn-save').addEventListener('click', () => { saveWorld(true); playChime(); });
$('btn-inv-close').addEventListener('click', () => toggleInventory(false));
$('inv-overlay').addEventListener('click', (e) => { if (e.target === $('inv-overlay')) toggleInventory(false); });
$('btn-new').addEventListener('click', async () => {
  if(!worldWritable) {toast(readOnlyNotice(settings.language)); return;}
  if (!confirm(uiText(settings.language,'confirmNew'))) return;
  saveEpoch++; savePending = savePendingToast = false;
  started = false; heldAction = null; clearTimeout(saveTimer); saveTimer = 0; dirtySinceSave = false;
  for (const key of Object.keys(keys)) keys[key] = false;
  if (document.pointerLockElement) document.exitPointerLock();
  $('start-overlay').hidden = false; $('loading-content').hidden = false;
  $('loading-status').textContent = uiText(settings.language,'creating');
  await new Promise(resolve => requestAnimationFrame(() => setTimeout(resolve, 0)));
  for (const d of drops) scene.remove(d.mesh); drops.length = 0; clearCorpses(); clearBreakParticles(); clearFallingVoxelTrees();
  generateWorld(Math.floor(Math.random() * 1000000000));
  $('loading-status').textContent = uiText(settings.language,'terrain');
  await new Promise(resolve => requestAnimationFrame(() => setTimeout(resolve, 0)));
  rebuildWorld(); spawnMobs();
  health = 100; updateHealthHUD(); updateInventoryUI(); updateStatLabel();
  saveWorld(false);
  started = true; startGlobalChat(); $('start-overlay').hidden = true;
  $('lock-chip').hidden = coarsePointer;
  playChime(); toast(extraText(settings.language,'seed')+': '+seed);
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
  if(!worldWritable) return;
  if (hasStoredWorld() && !confirm(uiText(settings.language,'confirmNew'))) return;
  requestGameFullscreen(); beginWorld(true);
});
function hasStoredWorld() { return knownSavedWorld; }
$('lock-chip').addEventListener('click', tryLock);

function rotateView(dx, dy) {
  const factor=0.0023 * settings.sensitivity / 100;
  player.yaw -= dx * factor;
  player.pitch = Math.max(-1.55, Math.min(1.55, player.pitch - dy * factor * (settings.invertY ? -1 : 1)));
}
document.addEventListener('mousemove', (e) => {
  if (pointerLocked) rotateView(e.movementX, e.movementY);
});
const canvasEl = renderer.domElement;
canvasEl.addEventListener('contextmenu', (e) => e.preventDefault());
canvasEl.addEventListener('pointerdown', (e) => {
  if (!started || $('start-overlay').hidden === false || !$('corpse-overlay').hidden) return;
  if (e.pointerType !== 'touch' && e.button === 2 && openAimedCorpse()) {e.preventDefault();return;}
  if (e.pointerType !== 'touch' && e.button === 2 && tool === 'map') { e.preventDefault(); openWorldMap(); return; }
  dragLast = { x: e.clientX, y: e.clientY };
  dragStart = { x: e.clientX, y: e.clientY, t: performance.now() };
  dragButton = e.button;
  dragging = true;
  try { if(canvasEl.setPointerCapture && e.pointerId !== undefined) canvasEl.setPointerCapture(e.pointerId); } catch (_) { /* pointer may already have been released */ }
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
  if (e.pointerType === 'touch' && moved < 7 && quick) { if (tool === 'sword' || tool === 'ssword' || tool === 'isword') attackMob(); else doPlace(); }
});
canvasEl.addEventListener('pointercancel', () => { dragging = false; heldAction = null; });
canvasEl.addEventListener('wheel', (e) => {
  e.preventDefault();
  selectSlot((selectedSlot + (e.deltaY > 0 ? 1 : -1) + 9) % 9);
}, { passive: false });

/* ------------------------------------------------------------ клавиатура и сенсорные кнопки */
window.addEventListener('keydown', (e) => {
  if (!$('corpse-overlay').hidden) { if (e.code === 'Escape') closeCorpse(); return; }
  if (!$('settings-overlay').hidden) { if (e.code === 'Escape') closeSettings(); return; }
  if (!$('communication-overlay').hidden) { if (e.code === 'Escape') closeCommunication(); return; }
  if (layoutEditing) { if (e.code === 'Escape') finishLayout(); return; }
  if (!started) return;
  const code = e.code;
  if (!$('map-overlay').hidden) { if (code === 'Escape') closeWorldMap(); return; }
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
    toast(uiText(settings.language,player.fly?'flyOn':'flyOff'));
  } else if (code === 'KeyM' && !e.repeat) {
    setSoundOn(!soundOn);
    toast(uiText(settings.language,soundOn?'soundOn':'soundOff'));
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
  btn.addEventListener('pointerdown', (e) => { e.preventDefault(); if (action === 'place' && tool === 'map') { openWorldMap(); return; } heldAction = action; lastActionAt = 0; });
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

// Settings are stored independently from the world save.
let layoutEditing=false, layoutDrag=null;
const touchRoot=document.querySelector('.touch-controls');
const touchButtons=[...touchRoot.querySelectorAll('button')];
function touchKey(button) { return button.dataset.hold || (button.id==='btn-break'?'break':button.id==='btn-place'?'place':null); }
function renderTouchLayout() {
  touchRoot.style.setProperty('--touch-scale',String(settings.buttonSize/100));
  const custom=touchButtons.every(b=>settings.buttons[touchKey(b)]);
  touchRoot.classList.toggle('custom-layout',custom);
  if (!custom) { for(const b of touchButtons) {b.style.left='';b.style.top='';} return; }
  const w=stageEl.clientWidth,h=stageEl.clientHeight;
  for(const b of touchButtons) {
    const p=settings.buttons[touchKey(b)];
    b.style.left=Math.max(0,Math.min(w-b.offsetWidth,p.x*Math.max(0,w-b.offsetWidth)))+'px';
    b.style.top=Math.max(0,Math.min(h-b.offsetHeight,p.y*Math.max(0,h-b.offsetHeight)))+'px';
  }
}
function localizeEngineBadge() {
  const el=document.querySelector('.engine-status-text'); if(!el) return;
  const badge=el.closest('.engine-status-bar');
  const text=badge?.classList.contains('is-error') ? extraText(settings.language,'engineError') : badge?.classList.contains('is-loading') ? translate(settings.language,'loading') : extraText(settings.language,'engineReady');
  if(el.textContent!==text) el.textContent=text;
}
const engineSlot=document.querySelector('[data-engine-badge]');
if(engineSlot && typeof MutationObserver==='function') new MutationObserver(localizeEngineBadge).observe(engineSlot,{subtree:true,childList:true,characterData:true,attributes:true,attributeFilter:['class']});
function applyLanguage() {
  applyTranslations(document,settings.language); applyChatTranslations(document,settings.language); applyUITranslations(document,settings.language); document.documentElement.lang=settings.language;
  for(const el of document.querySelectorAll('[data-extra]')) el.textContent=extraText(settings.language,el.dataset.extra);
  for(const el of document.querySelectorAll('[data-i18n-alt]')) el.alt=translate(settings.language,el.dataset.i18nAlt);
  for(const el of document.querySelectorAll('[data-extra-title]')) {const text=extraText(settings.language,el.dataset.extraTitle);el.setAttribute('aria-label',text);el.title=text;}
  for(const el of document.querySelectorAll('[data-ui-item]')) {const text=itemDef(el.dataset.uiItem)?.name || '';if(el.tagName==='IMG') el.alt=text;else el.textContent=text;}
  for(const el of document.querySelectorAll('img[data-ui-title]')) el.alt=uiText(settings.language,el.dataset.uiTitle);
  for(const id of ['settings-overlay','communication-overlay','map-overlay','inv-overlay','corpse-overlay']) $(id).dir=settings.language==='ar'?'rtl':'ltr';
  document.querySelector('.panel').dir=settings.language==='ar'?'rtl':'ltr';
  $('btn-sound').setAttribute('aria-label',uiText(settings.language,soundOn?'soundOn':'soundOff'));
  $('btn-play').textContent=knownSavedWorld ? uiText(settings.language,'continue') : translate(settings.language,'play');
  $('inv-move-mode').textContent=moveOne ? uiText(settings.language,'one') : translate(settings.language,'allStack');
  if (!worldWritable) for (const id of ['btn-save','btn-new','btn-lobby-new']) $(id).title=readOnlyNotice(settings.language);
  syncNetworkLocale(); renderCommunicationPhrases(); renderNetworkStatus(); localizeEngineBadge();
}
function syncSettings() {
  for(const key of ['language','master','effects','music','fov','quality','sensitivity','buttonSize']) {
    const el=$('settings-'+key); el.value=settings[key];
    const out=el.parentElement.querySelector('output'); if(out) out.textContent=key==='quality'?Math.round(settings[key]*100)+'%':settings[key]+(key==='fov'?'°':'%');
  }
  $('settings-invertY').checked=settings.invertY;
}
function applySettings(save=true) {
  camera.fov=settings.fov;camera.updateProjectionMatrix();
  renderer.setPixelRatio(Math.max(.5,Math.min(2,(window.devicePixelRatio||1)*settings.quality)));resize();
  applyAudioSettings();renderTouchLayout();syncSettings();applyLanguage();
  if(save) storeSettings(preferenceStorage,settings);
}
function openSettings() {
  if (document.pointerLockElement) document.exitPointerLock();
  heldAction=null;for(const key of Object.keys(keys)) keys[key]=false;
  $('settings-edit').disabled=!started; $('settings-overlay').hidden=false;syncSettings();
}
function closeSettings() { $('settings-overlay').hidden=true; }
$('btn-settings').addEventListener('click',openSettings);
$('btn-stage-settings').addEventListener('click',openSettings);
$('settings-close').addEventListener('click',closeSettings);
for(const key of ['language','master','effects','music','fov','quality','sensitivity','buttonSize','invertY']) {
  const el=$('settings-'+key);
  el.addEventListener(key==='language' || key==='invertY'?'change':'input',()=>{
    settings=sanitizeSettings({...settings,[key]:key==='invertY'?el.checked:key==='language'?el.value:Number(el.value)});
    applySettings();
    if(started) updateInventoryUI();
  });
}
$('settings-reset').addEventListener('click',()=>{settings=sanitizeSettings();applySettings();});
$('settings-reset-buttons').addEventListener('click',()=>{settings.buttons={};applySettings();});
$('settings-edit').addEventListener('click',()=>{
  if(!started) return;
  closeSettings(); layoutEditing=true; heldAction=null;
  touchRoot.classList.add('force-layout');
  // Capture the current on-screen defaults before switching to absolute layout.
  requestAnimationFrame(()=>{
    if(!layoutEditing) return;
    const r=stageEl.getBoundingClientRect(), positions={};
    for(const b of touchButtons) {
      const br=b.getBoundingClientRect();
      positions[touchKey(b)]={x:Math.max(0,Math.min(1,(br.left-r.left)/Math.max(1,r.width-br.width))),y:Math.max(0,Math.min(1,(br.top-r.top)/Math.max(1,r.height-br.height)))};
    }
    settings.buttons=positions;touchRoot.classList.add('layout-edit');renderTouchLayout();
    $('layout-done').hidden=false;toast(translate(settings.language,'hintEdit'));
  });
});
function finishLayout() {
  layoutEditing=false;layoutDrag=null;touchRoot.classList.remove('layout-edit','force-layout');$('layout-done').hidden=true;
  storeSettings(preferenceStorage,settings);renderTouchLayout();
}
$('layout-done').addEventListener('click',finishLayout);
for(const b of touchButtons) {
  b.addEventListener('pointerdown',e=>{
    if(!layoutEditing) return;
    e.preventDefault();e.stopImmediatePropagation();layoutDrag={button:b,id:e.pointerId};try {b.setPointerCapture(e.pointerId);} catch (_) {layoutDrag=null;}
  },true);
  b.addEventListener('pointermove',e=>{
    if(!layoutEditing || !layoutDrag || layoutDrag.id!==e.pointerId || layoutDrag.button!==b) return;
    e.preventDefault();e.stopImmediatePropagation(); const r=stageEl.getBoundingClientRect();
    settings.buttons[touchKey(b)]={x:Math.max(0,Math.min(1,(e.clientX-r.left-b.offsetWidth/2)/Math.max(1,r.width-b.offsetWidth))),y:Math.max(0,Math.min(1,(e.clientY-r.top-b.offsetHeight/2)/Math.max(1,r.height-b.offsetHeight)))};
    renderTouchLayout();
  },true);
  const end=e=>{ if(layoutEditing && layoutDrag?.id===e.pointerId) {e.preventDefault();e.stopImmediatePropagation();layoutDrag=null;} };
  b.addEventListener('pointerup',end,true);b.addEventListener('pointercancel',end,true);
}
window.addEventListener('resize',renderTouchLayout);

// A shared global chat; never fall back to local-only delivery silently.
const phraseKeys=['hello','follow','help','here','thanks','danger'];
let lastPhraseAt=0;
const communicationMessages=[];
// No local fallback: messages must not appear delivered when the shared chat is offline.
function renderCommunicationPhrases() {
  const list=$('communication-phrases'); list.replaceChildren();
  for(const key of phraseKeys) {const b=document.createElement('button');b.type='button';b.textContent=translate(settings.language,key);b.disabled=!networkReady;b.addEventListener('click',()=>sendPhrase(key));list.append(b);}
  renderPhraseBuilder();
  $('communication-status').textContent=!networkReady?translate(settings.language,'noChannel'):'';
  renderCommunicationMessages();
}
function renderCommunicationMessages() {
  const list=$('communication-messages');list.replaceChildren();
  for(const m of communicationMessages) {const line=document.createElement('div'); const languageName=m.locale ? [...$('settings-language').options].find(o=>o.value===m.locale)?.textContent : ''; const flag=m.translation==='translated' ? ' ('+chatText(settings.language,'translated')+')'+(languageName?' ['+languageName+']':'') : m.translation==='unavailable' ? ' ('+chatText(settings.language,'translationUnavailable')+')' : ''; const phrase=m.parts?formatBuiltPhrase(settings.language,m.parts):translate(settings.language,m.phrase); line.textContent=m.remote ? m.name+': '+(m.text ?? phrase)+flag : translate(settings.language,m.self?'you':'player')+': '+phrase+' ('+m.x+', '+m.z+')'; list.append(line);}
  if (!networkReady || ['blocked','nameBlocked','translationFiltered','busy','moderationUnavailable'].includes(networkStatus)) {
    const status=document.createElement('div'); status.className='chat-system';
    status.textContent=chatText(settings.language,networkStatus)+(!networkReady ? ' · '+chatText(settings.language,'settingsHint') : '');
    list.append(status);
  }
  list.scrollTop=list.scrollHeight;
}
function sendPhrase(phrase) {
  if(!phraseKeys.includes(phrase) || !networkReady || !networkSocket || performance.now()-lastPhraseAt<1200 || performance.now()-lastNetworkSend<2000) return;
  lastPhraseAt=lastNetworkSend=performance.now(); void networkSocket.send({type:'phrase',phrase});
}
function renderPhraseBuilder() {
  const [labels,...groups]=phraseBuilderData(settings.language);
  for(const [id,value] of [['builder-title',labels[0]],['builder-label-action',labels[1]],['builder-label-topic',labels[2]],['builder-label-place',labels[3]],['builder-send',labels[4]],['builder-label-preview',labels[5]]]) $(id).textContent=value;
  ['builder-action','builder-topic','builder-place'].forEach((id,i)=>{
    const select=$(id),previous=select.selectedIndex;select.replaceChildren();
    groups[i].forEach((label,index)=>{const option=document.createElement('option');option.value=String(index);option.textContent=label;select.append(option);});
    select.selectedIndex=previous>=0?previous:0;
  });
  $('builder-send').disabled=!networkReady;
  updateBuiltPreview();
}
function chosenPhrase() {return ['builder-action','builder-topic','builder-place'].map(id=>Number($(id).value));}
function updateBuiltPreview() {$('builder-preview').textContent=formatBuiltPhrase(settings.language,chosenPhrase());}
for(const id of ['builder-action','builder-topic','builder-place']) $(id).addEventListener('change',updateBuiltPreview);
$('builder-send').addEventListener('click',()=>{
  const parts=chosenPhrase();
  if(!validBuiltPhrase(parts) || !networkReady || !networkSocket || performance.now()-lastPhraseAt<1200 || performance.now()-lastNetworkSend<2000)return;
  lastPhraseAt=lastNetworkSend=performance.now();void networkSocket.send({type:'builtPhrase',parts});
});
let networkSocket=null, networkReady=false, networkStatus='disconnected', lastNetworkSend=0;
function syncNetworkLocale() { /* Preset phrases are translated locally for each recipient. */ }
function renderNetworkStatus() {
  $('chat-network-status').textContent=chatText(settings.language,networkStatus);
  $('chat-translation-status').textContent=networkReady?chatText(settings.language,'translatorOffline'):'';
  $('chat-moderation-status').textContent=networkReady?chatText(settings.language,'moderationBasic'):'';
  $('chat-send').disabled=!networkReady;
  renderCommunicationMessages();
}
function startGlobalChat() {
  if(networkSocket)return;
  try {
    networkSocket=createGlobalChat({storage:preferenceStorage, enabled:()=>!document.hidden, active:()=>!$('communication-overlay').hidden,
      onStatus(status) {
        networkStatus=status==='unavailable'?'error':status;
        if(['connected','error','connecting'].includes(networkStatus)) networkReady=networkStatus==='connected';
        renderNetworkStatus();renderCommunicationPhrases();
      },
      onMessage(m) {
        if(m.type==='text') communicationMessages.push({remote:true,name:m.name,text:m.text,translation:'original'});
        else if(m.type==='builtPhrase') communicationMessages.push({remote:true,name:m.name,parts:m.parts});
        else if(m.type==='phrase') communicationMessages.push({remote:true,name:m.name,phrase:m.phrase});
        if(communicationMessages.length>40)communicationMessages.shift();
        renderCommunicationMessages();
      }
    });
    networkSocket.start();
  } catch (_) {networkStatus='error';networkReady=false;renderNetworkStatus();renderCommunicationPhrases();}
}
document.addEventListener('visibilitychange',()=>{if(!document.hidden && networkSocket)networkSocket.refresh();});
$('chat-form').addEventListener('submit',async e=>{
  e.preventDefault();const el=$('chat-text'),text=el.value.trim();
  if(!networkReady || !networkSocket || !text || performance.now()-lastNetworkSend<2000) return;
  lastNetworkSend=performance.now();$('chat-send').disabled=true;
  const result=await networkSocket.send({type:'text',text});
  if(result.ok && el.value.trim()===text)el.value='';
  $('chat-send').disabled=!networkReady;
});
function openCommunication() {
  if(!started) return;
  if(document.pointerLockElement)document.exitPointerLock();heldAction=null;for(const key of Object.keys(keys)) keys[key]=false;
  $('communication-overlay').hidden=false;renderCommunicationPhrases();if(networkSocket)networkSocket.refresh();
}
function closeCommunication() { $('communication-overlay').hidden=true; }
$('btn-communication').addEventListener('click',openCommunication);
$('communication-close').addEventListener('click',closeCommunication);
applySettings(false);

/* ------------------------------------------------------------ загрузка и старт */
function loadImage(name) {
  return new Promise((resolve) => {
    const img = new Image();
    img.onload = () => {
      // Minecraft foliage files are greyscale and receive their biome colour at render time.
      const foliageTint = { 'oak-leaves': [0x62, 0xa9, 0x37], 'birch-leaves': [0x80, 0xa7, 0x55], 'spruce-leaves': [0x61, 0x99, 0x61], 'pine-leaves': [0x61, 0x99, 0x61] }[name.replace(/-[23]$/, '')];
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

// One active tab owns write access. Secondary tabs can test communication
// against the same saved world, but their edits are deliberately read-only.
if (navigator.locks?.request) {
  worldWritable = await new Promise(resolve => {
    try {
      navigator.locks.request('pixel-world-world-save-v4', {ifAvailable:true}, lock => {
        resolve(!!lock);
        // The browser releases the lock when this tab closes.
        if (lock) return new Promise(() => {});
      }).catch(()=>resolve(false));
    } catch (_) { resolve(false); }
  });
}
try { knownSavedWorld = !!(await saveStore.read()); }
catch (_) {
  $('btn-play').textContent = uiText(settings.language,'storageFailed');
  $('btn-lobby-new').disabled = true;
  await new Promise(() => {}); // Do not overwrite a save that could not be read.
}
$('btn-play').disabled = !worldWritable && !knownSavedWorld; $('btn-lobby-new').disabled = !worldWritable;
if (!worldWritable) { $('btn-lobby-new').title=readOnlyNotice(settings.language); if(!knownSavedWorld) $('btn-play').title=readOnlyNotice(settings.language); }
$('btn-play').textContent = hasStoredWorld() ? uiText(settings.language,'continue') : translate(settings.language,'play');
const createNew = await lobbyChoice;
$('lobby-content').hidden = true; $('loading-content').hidden = false;
const loadingFrame = () => new Promise(resolve => requestAnimationFrame(() => setTimeout(resolve, 0)));
await loadingFrame();
await Promise.all(TEXTURES.concat(MOB_TEXTURES).map(loadImage));
await waitEngine();
$('loading-status').textContent = uiText(settings.language,createNew?'creating':'loadingWorld');
await loadingFrame();
const hadSave = !createNew && await loadWorld();
if (!hadSave && !createNew && knownSavedWorld) {
  $('loading-status').textContent = uiText(settings.language,'loadFailed');
  await new Promise(() => {});
}
if (!hadSave) generateWorld(createNew ? Math.floor(Math.random() * 1000000000) : seed);
$('loading-status').textContent = uiText(settings.language,'terrain');
await loadingFrame();
buildAtlas();
buildHand();
buildDropMaterials();
restoreDrops();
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
if (!hadSave) toast(uiText(settings.language,'defaultHint'));
$('btn-sound').textContent = soundOn ? '🔊' : '🔇';
$('btn-sound').setAttribute('aria-pressed', String(soundOn));
$('btn-sound').title = uiText(settings.language,soundOn?'soundOn':'soundOff')+' (M)';
if (createNew) saveWorld(true);
started = true; startGlobalChat(); $('start-overlay').hidden = true; $('btn-communication').hidden=false; $('btn-stage-settings').hidden=false;
$('btn-save').disabled = !worldWritable; $('btn-new').disabled = !worldWritable;
if(!worldWritable) { $('btn-save').title=readOnlyNotice(settings.language);$('btn-new').title=readOnlyNotice(settings.language);toast(readOnlyNotice(settings.language)); }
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
  last = now; worldSimulationSeconds += dt;
  // The coarse horizon can intersect real terrain and trees. Use fog until
  // a seam-safe distant representation is available; streaming remains unchanged.
  updateMapSurvey(dt); updateMusic(dt);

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
    if (tool === 'sword' || tool === 'ssword' || tool === 'isword') {
      attackMob();
    } else {
    const am = aimMob();
    const vh = am ? raycastVoxel() : null;
    if (am && (!vh || am.dist <= vh.dist + 0.4)) {
      attackMob(am);
      if (mineKey) resetMine();
    } else {
      if (now - lastActionAt >= 320) { lastActionAt = now; swingT = 1; playSwing(); }
      mineTick(dt);
    }
    }
  } else {
    if (mineKey) resetMine();
    if (heldAction === 'place' && now - lastActionAt > 220) { lastActionAt = now; doPlace(); }
  }
  spreadGrass(dt);
  updateWildGrowth(dt);
  updateRestoration();
  updateBreakParticles(dt);
  updateDrops(dt, now / 1000);
  updateCorpses();
  updateFallingVoxelTrees(dt);
  growPlantedTrees(now / 1000);
  updateWildlife(dt);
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

  if (hitMarkerT > 0 && (hitMarkerT = Math.max(0, hitMarkerT - dt)) === 0) document.querySelector('.crosshair')?.classList.remove('hit');

  // рука: покачивание и взмах при действии
  if (swingT > 0) swingT = Math.max(0, swingT - dt * 3.2);
  const swing = Math.sin((1 - swingT) * Math.PI);
  handGroup.rotation.x = -swing * 0.85;
  handGroup.rotation.z = -swing * 0.20;
  // Anchor to the bottom right of the camera view, not a fixed world offset:
  // horizontal field of view changes substantially with device orientation.
  const viewHalfHeight = .8 * Math.tan(camera.fov * Math.PI / 360);
  handGroup.scale.setScalar(Math.min(1, camera.aspect * 1.45));
  // In portrait the touch buttons occupy the extreme right edge.
  const rightAnchor = .42 + .30 * Math.min(1, Math.max(0, (camera.aspect - .5) * 2));
  handGroup.position.x = viewHalfHeight * camera.aspect * rightAnchor - swing * 0.10;
  handGroup.position.y = -viewHalfHeight * .72 + swing * 0.12 + (player.grounded && hSpeed > 0.5 ? Math.abs(Math.sin(player.bobPhase * 2)) * 0.03 : 0);

  // цель и подсказка
  const hit = raycastVoxel();
  if (hit) {
    highlight.visible = true;
    highlight.position.set(hit.cell[0] + 0.5, hit.cell[1] + 0.5, hit.cell[2] + 0.5);
    highlight.material.color.set(hit.type === 'block' && hit.tile === T.BEDROCK ? 0xff5555 : 0x101010);
    const label = hit.type==='decor' ? (itemDef(hit.decor.type)?.name || '') : hit.tile===T.ICE ? extraText(settings.language,'ice') : hit.tile===T.WET_SOIL ? extraText(settings.language,'wetSoil') : hit.tile===T.SNOW ? uiText(settings.language,'snow') : HUD_TILE_NAMES[hit.tile] ? itemDef(HUD_TILE_NAMES[hit.tile]).name : extraText(settings.language,'bedrock');
    setHint(label+' · '+uiText(settings.language,'defaultHint'));
  } else {
    highlight.visible = false;
    const am = aimMob();
    setHint(am ? uiText(settings.language,am.mob.type)+' · '+uiText(settings.language,'defaultHint') : uiText(settings.language,'defaultHint'));
  }

  // статичное солнце: медленно ходит по небу (день/ночь) и не следует за камерой
  dayTime = (dayTime + dt / DAY_LENGTH) % 1;
  updateClimate(dt);
  updateSnowpack(dt);
  updateLakes(dt);
  updateRunoff(dt);
  updateRiverFlow(dt);
  updateNaturalOverflow(dt);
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
  const localTemp = worldTemperature(player.pos.x,player.pos.z), localWet = localPrecipitation(player.pos.x,player.pos.z);
  const dn = $('daynight'); if (dn) dn.textContent = (daylight > 0.55 ? '☀ '+uiText(settings.language,'day') : daylight > 0.12 ? (dayTime < 0.5 ? '🌅 '+uiText(settings.language,'morning') : '🌇 '+uiText(settings.language,'evening')) : '🌙 '+uiText(settings.language,'night')) + ' · ' + Math.round(localTemp) + ' °C' + (localWet ? (localTemp <= 0 ? ' · ❄ '+uiText(settings.language,'snow') : ' · 🌧 '+uiText(settings.language,'rain')) : '');
  const weather = $('weather-overlay'); if (weather) { const underRoof = groundTopAt(Math.floor(player.pos.x), Math.floor(player.pos.z), WORLD_H - 1) > player.pos.y + EYE; weather.className = 'weather-overlay ' + (localWet && !underRoof ? (localTemp <= 0 ? 'snow' : 'rain') : ''); }
  if (hurtFlashT > 0) { hurtFlashT = Math.max(0, hurtFlashT - dt); }
  const hf = $('hurt-flash'); if (hf) hf.classList.toggle('show', hurtFlashT > 0);

  hudTimer += dt;
  if (hudTimer > 0.15) {
    hudTimer = 0;
    const posLabel = $('pos-label'); if (posLabel) posLabel.textContent =
      Math.floor(player.pos.x) + ' · ' + Math.floor(player.pos.y) + ' · ' + Math.floor(player.pos.z) + (player.fly ? ' ✈' : '');
  }

  updateChunkWindow();
  updateChunkPrefetch(dt);
  updateWaterMeshes();
  renderer.render(scene, camera);
}
requestAnimationFrame(animate);
