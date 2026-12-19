/* «Пиксельный мир 3D» — вид от первого лица, как в Minecraft.
 *
 * Кубы мира текстурируются теми же картинками 16x16 (assets/*.png), что и раньше:
 *   grass-top-1..3.png — только верх блока травы, dirt-block-1..3.png — бока и земля,
 *   stone-block-1..3.png — камень, bedrock.png — дно мира.
 * Ёлочка по-прежнему собирается из ТРЁХ картинок 16x16 — spruce-N-bottom
 * (ствол), spruce-N-mid (крона), spruce-N-top (верхушка) — в 3D каждая
 * картинка — крестом сложенная «моделька», три слоя дают ёлочку высотой 3 блока.
 * Пучки травы (tuft-1..3) и цветы (flower-1..3) — тоже крестовые модельки.
 *
 * Случайность и сид мира берутся из ядра: window.GamesEngine.rng(seed).
 * Рендер — Three.js (копия в vendor/, как в isocity), текстуры — один атлас из PNG.
 */
import * as THREE from './vendor/three.module.js';

const WORLD_W = 64, WORLD_H = 28, WORLD_D = 64;   // x, y, z в блоках
const SAVE_KEY = 'pixel-world-3d-save-v2';
const T = { AIR: 0, GRASS: 1, DIRT: 2, STONE: 3, BEDROCK: 4 };
const CELL = 16, ATLAS_COLS = 8;
const EYE = 1.62, P_HALF = 0.3, P_HEIGHT = 1.8;

const TEXTURES = [
  'grass-top-1', 'grass-top-2', 'grass-top-3',
  'dirt-block-1', 'dirt-block-2', 'dirt-block-3',
  'stone-block-1', 'stone-block-2', 'stone-block-3', 'bedrock',
  'crack-1', 'crack-2', 'crack-3',
  'tuft-1', 'tuft-2', 'tuft-3',
  'flower-1', 'flower-2', 'flower-3',
  'spruce-1-top', 'spruce-1-mid', 'spruce-1-bottom',
  'spruce-2-top', 'spruce-2-mid', 'spruce-2-bottom',
  'spruce-3-top', 'spruce-3-mid', 'spruce-3-bottom',
];
const TOOL_HINTS = {
  grass: 'Блок травы: ЛКМ ломает, ПКМ ставит куб травы туда, куда смотришь.',
  dirt: 'Блок земли: ЛКМ ломает, ПКМ ставит куб земли. Копай и строй холмы.',
  stone: 'Камень: добудь его под землёй, зажав ЛКМ. ПКМ ставит куб камня из инвентаря.',
  spruce: 'Ёлочка: ПКМ по верху блока травы — вырастет ёлочка из 3 картинок (ствол, середина, верхушка).',
  tuft: 'Пучок травы: ПКМ по верху блока травы — один из трёх пучков (tuft-1..3).',
  flower: 'Цветок: ПКМ по верху блока травы — мак, лютик или ромашка.',
  eraser: 'Убрать: клик ломает блок или убирает ёлочку, пучок или цветок.',
};
const TOOL_KEYS = ['grass', 'dirt', 'stone', 'spruce', 'tuft', 'flower', 'eraser'];
const TOOL_NAMES = { grass: 'Блок травы', dirt: 'Земля', stone: 'Камень', spruce: 'Ёлочка', tuft: 'Пучок травы', flower: 'Цветок', eraser: 'Убрать' };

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
let decorByKey = new Map();       // "x,z" -> {x, z, gy, type, variant}; gy — блок травы (его y)
let seed = 20261219;
let stats = { broken: 0, placed: 0 };
let inv = null;
function starterInventory() { return { grass: 2, dirt: 12, stone: 0, spruce: 1, tuft: 2, flower: 1 }; }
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

function generateWorld(newSeed) {
  seed = newSeed >>> 0;
  const rand = engineRng(seed);
  tiles = new Uint8Array(WORLD_W * WORLD_H * WORLD_D);
  decorByKey = new Map();
  const coarse = valueNoiseGrid(rand, 5);
  const fine = valueNoiseGrid(rand, 13);
  const heights = new Int32Array(WORLD_W * WORLD_D);
  const cx = WORLD_W / 2, cz = WORLD_D / 2;
  for (let z = 0; z < WORLD_D; z++) {
    for (let x = 0; x < WORLD_W; x++) {
      let h = Math.round(8 + coarse(x / WORLD_W, z / WORLD_D) * 5 + (fine(x / WORLD_W, z / WORLD_D) - 0.5) * 2);
      h = Math.max(7, Math.min(15, h));
      const dist = Math.hypot(x - cx, z - cz);
      if (dist < 6) h = Math.round(10 + (h - 10) * (dist / 6));   // ровная поляна у спавна
      heights[z * WORLD_W + x] = h;
      // Слои как в Minecraft: трава — только самый верхний слой, ниже земля, глубже камень, на дне бедрок
      tiles[idx(x, 0, z)] = T.BEDROCK;
      for (let y = 1; y <= h; y++) {
        tiles[idx(x, y, z)] = y === h ? T.GRASS : (y >= h - 3 ? T.DIRT : T.STONE);
      }
    }
  }
  // декор поверх травы: ёлочки (3 картинки!), цветы и пучки травы
  const spruces = [];
  for (let z = 2; z < WORLD_D - 2; z++) {
    for (let x = 2; x < WORLD_W - 2; x++) {
      if (Math.hypot(x - cx, z - cz) < 4) continue;
      const gy = heights[z * WORLD_W + x];
      const r = rand();
      if (r < 0.022 && spruces.every(([sx, sz]) => Math.abs(sx - x) + Math.abs(sz - z) >= 4)) {
        decorByKey.set(x + ',' + z, { x, z, gy, type: 'spruce', variant: 1 + Math.floor(rand() * 3) });
        spruces.push([x, z]);
      } else if (r < 0.08) {
        decorByKey.set(x + ',' + z, { x, z, gy, type: 'flower', variant: 1 + Math.floor(rand() * 3) });
      } else if (r < 0.30) {
        decorByKey.set(x + ',' + z, { x, z, gy, type: 'tuft', variant: 1 + Math.floor(rand() * 3) });
      }
    }
  }
  respawn();
  stats = { broken: 0, placed: 0 };
  inv = starterInventory();
}
function pruneDecor() {
  for (const [key, d] of decorByKey) {
    if (tileAt(d.x, d.gy, d.z) !== T.GRASS) decorByKey.delete(key);
  }
}
function decorAtCell(x, y, z) {
  const d = decorByKey.get(x + ',' + z);
  if (!d) return null;
  if (d.type === 'spruce') return (y >= d.gy + 1 && y <= d.gy + 3) ? d : null;
  return y === d.gy + 1 ? d : null;
}

/* ------------------------------------------------------------ Three.js сцена */
const renderer = new THREE.WebGLRenderer({ antialias: false, powerPreference: 'high-performance' });
renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, 2));
renderer.outputColorSpace = THREE.SRGBColorSpace;
glEl.appendChild(renderer.domElement);
const scene = new THREE.Scene();
scene.background = new THREE.Color(0x87ceeb);
scene.fog = new THREE.Fog(0x87ceeb, 16, 54);
const camera = new THREE.PerspectiveCamera(75, 1, 0.1, 300);
camera.rotation.order = 'YXZ';
scene.add(camera);

let images = {};
let atlasTex = null, atlasUV = new Map();
const blockMesh = new THREE.Mesh(new THREE.BufferGeometry(), null);
const decorMesh = new THREE.Mesh(new THREE.BufferGeometry(), null);
scene.add(blockMesh, decorMesh);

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
  blockMesh.material = new THREE.MeshBasicMaterial({ map: atlasTex, vertexColors: true });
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

function rebuildBlocks() {
  pruneDecor();
  const pos = [], uv = [], col = [], ind = [];
  for (let y = 0; y < WORLD_H; y++) for (let z = 0; z < WORLD_D; z++) for (let x = 0; x < WORLD_W; x++) {
    const t = tiles[idx(x, y, z)];
    if (t === T.AIR) continue;
    const v = hash3(x, y, z) + 1;
    for (const face of FACES) {
      const nx = x + face.dir[0], ny = y + face.dir[1], nz = z + face.dir[2];
      if (inWorld(nx, ny, nz) && tiles[idx(nx, ny, nz)] !== T.AIR) continue;   // сосед закрывает грань
      // Трава — только сверху: зелёная текстура лишь на верхней грани, бока и низ у блока травы — земля.
      const texName = t === T.BEDROCK ? 'bedrock'
        : t === T.STONE ? 'stone-block-' + v
        : t === T.GRASS && face.kind === 'top' ? 'grass-top-' + v
        : 'dirt-block-' + v;
      const base = pos.length / 3;
      for (let i = 0; i < 4; i++) {
        const c = face.corners[i];
        pos.push(x + c[0], y + c[1], z + c[2]);
        uv.push(...uvOf(texName, FACE_UV[i][0], FACE_UV[i][1]));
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
  blockMesh.geometry.dispose();
  blockMesh.geometry = geo;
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

function rebuildDecor() {
  const pos = [], uv = [], col = [], ind = [];
  for (const d of decorByKey.values()) {
    if (d.type === 'spruce') {
      // Ёлочка из трёх картинок: слой ствола, слой кроны, слой верхушки — друг над другом
      pushCrossQuad(pos, uv, col, ind, d.x, d.gy + 1, d.z, 'spruce-' + d.variant + '-bottom');
      pushCrossQuad(pos, uv, col, ind, d.x, d.gy + 2, d.z, 'spruce-' + d.variant + '-mid');
      pushCrossQuad(pos, uv, col, ind, d.x, d.gy + 3, d.z, 'spruce-' + d.variant + '-top');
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
function rebuildWorld() { rebuildBlocks(); rebuildDecor(); }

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
  for (let i = 0; i < 18; i++) {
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
  const dirtMat = new THREE.MeshBasicMaterial({ map: texFromImage(images['dirt-block-1']) });
  const stoneMat = new THREE.MeshBasicMaterial({ map: texFromImage(images['stone-block-1']) });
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
    grass: mkCube([dirtMat, dirtMat, grassTop, dirtMat, dirtMat, dirtMat]),
    dirt: mkCube([dirtMat, dirtMat, dirtMat, dirtMat, dirtMat, dirtMat]),
    stone: mkCube([stoneMat, stoneMat, stoneMat, stoneMat, stoneMat, stoneMat]),
    spruce: mkPlane('spruce-1-mid'),
    tuft: mkPlane('tuft-1'),
    flower: mkPlane('flower-1'),
    eraser: mkCube([dirtMat, dirtMat, dirtMat, dirtMat, dirtMat, dirtMat]),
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
function doBreak() {
  const hit = raycastVoxel();
  if (!hit) return false;
  swingT = 1;
  playSwing();
  if (hit.type === 'decor') {
    decorByKey.delete(hit.decor.x + ',' + hit.decor.z);
    playBreak('decor');
  } else {
    const [x, y, z] = hit.cell;
    if (cellOverlapsPlayer(x, y, z)) { playError(); return false; }
    const wasTile = tiles[idx(x, y, z)];
    tiles[idx(x, y, z)] = T.AIR;
    playBreak(wasTile === T.GRASS ? 'grass' : 'dirt');
  }
  stats.broken++;
  rebuildWorld();
  scheduleSave();
  updateStatLabel();
  return true;
}
function doPlace() {
  const hit = raycastVoxel();
  if (!hit) return false;
  if (tool === 'eraser') return doBreak();
  swingT = 1;
  playSwing();
  if (tool === 'grass' || tool === 'dirt' || tool === 'stone') {
    if (inv[tool] <= 0) { playError(); toast('В инвентаре пусто: ' + TOOL_NAMES[tool] + ' — добудь, зажав ЛКМ по блоку'); return false; }
    const [x, y, z] = [hit.cell[0] + hit.normal[0], hit.cell[1] + hit.normal[1], hit.cell[2] + hit.normal[2]];
    if (!inWorld(x, y, z) || tileAt(x, y, z) !== T.AIR) { playError(); return false; }
    if (decorAtCell(x, y, z) || cellOverlapsPlayer(x, y, z)) { playError(); return false; }
    tiles[idx(x, y, z)] = tool === 'grass' ? T.GRASS : tool === 'stone' ? T.STONE : T.DIRT;
    inv[tool]--; updateInventoryUI();
    playPlace();
  } else if (tool === 'spruce' || tool === 'tuft' || tool === 'flower') {
    if (hit.type !== 'block' || hit.tile !== T.GRASS || hit.normal[1] !== 1) { playError(); return false; }
    const [x, gy, z] = hit.cell;
    if (decorByKey.has(x + ',' + z)) { playError(); return false; }
    const cells = tool === 'spruce' ? [gy + 1, gy + 2, gy + 3] : [gy + 1];
    for (const cy of cells) {
      if (!inWorld(x, cy, z) || tileAt(x, cy, z) !== T.AIR || decorAtCell(x, cy, z) || cellOverlapsPlayer(x, cy, z)) { playError(); return false; }
    }
    if (inv[tool] <= 0) { playError(); toast('В инвентаре пусто: ' + TOOL_NAMES[tool] + ' — добудь, зажав ЛКМ'); return false; }
    decorByKey.set(x + ',' + z, { x, z, gy, type: tool, variant: 1 + hash3(x, gy * 7 + 1, z) });
    inv[tool]--; updateInventoryUI();
    playPlant();
  } else {
    return doBreak();
  }
  stats.placed++;
  rebuildWorld();
  scheduleSave();
  updateStatLabel();
  return true;
}

/* ------------------------------------------------------------ инвентарь, добыча с дропом, распространение травы */
const ITEM_DEFS = [
  { type: 'grass', name: 'Трава', img: 'assets/grass-block-1.png' },
  { type: 'dirt', name: 'Земля', img: 'assets/dirt-block-1.png' },
  { type: 'stone', name: 'Камень', img: 'assets/stone-block-1.png' },
  { type: 'spruce', name: 'Ёлочка', img: 'assets/spruce-1-mid.png' },
  { type: 'tuft', name: 'Пучок травы', img: 'assets/tuft-1.png' },
  { type: 'flower', name: 'Цветок', img: 'assets/flower-1.png' },
];
function buildInventoryUI() {
  const box = $('inventory');
  if (!box) return;
  box.innerHTML = '';
  for (const def of ITEM_DEFS) {
    const row = document.createElement('button');
    row.type = 'button';
    row.className = 'inv-row';
    row.dataset.tool = def.type;
    row.innerHTML = '<img class="px" src="' + def.img + '" width="36" height="36" alt=""><span>' + def.name + '</span><b data-inv-count="' + def.type + '">0</b>';
    box.appendChild(row);
  }
}
function updateInventoryUI() {
  document.querySelectorAll('[data-count]').forEach((el) => { el.textContent = String(inv[el.dataset.count] ?? 0); });
  document.querySelectorAll('[data-inv-count]').forEach((el) => { el.textContent = String(inv[el.dataset.invCount] ?? 0); });
  document.querySelectorAll('[data-tool]').forEach((b) => {
    const t = b.dataset.tool;
    if (t && t !== 'eraser') b.classList.toggle('is-empty', !(inv[t] > 0));
  });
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
  dropMats = {
    grass: [dirtM, dirtM, cube('grass-top-1'), dirtM, dirtM, dirtM],
    dirt: dirtM, stone: cube('stone-block-1'),
    spruce: plane('spruce-1-mid'), tuft: plane('tuft-1'), flower: plane('flower-1'),
  };
}
function spawnDrop(type, x, y, z) {
  if (!dropMats) return;
  const isPlane = type === 'spruce' || type === 'tuft' || type === 'flower';
  const mesh = new THREE.Mesh(isPlane ? dropPlaneGeo : dropCubeGeo, dropMats[type]);
  mesh.position.set(x + (Math.random() - 0.5) * 0.3, y, z + (Math.random() - 0.5) * 0.3);
  mesh.rotation.y = Math.random() * 3;
  scene.add(mesh);
  drops.push({
    type, mesh, age: 0, phase: Math.random() * 6.28, resting: false,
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
    if (dist0 < 2.4 && dist0 > 0.001) {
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
    if (p.distanceTo(chest) < 0.95) {
      inv[d.type] = (inv[d.type] || 0) + 1;
      updateInventoryUI();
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
  if (hit.type === 'decor') return hit.decor.type === 'spruce' ? 0.3 : 0.18;
  if (hit.tile === T.GRASS) return 0.5;
  if (hit.tile === T.DIRT) return 0.45;
  if (hit.tile === T.STONE) return 1.7;
  return Infinity;   // бедрок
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
  if (hit.type === 'decor') {
    const d = hit.decor;
    decorByKey.delete(d.x + ',' + d.z);
    spawnDrop(d.type, d.x + 0.5, d.gy + 1.7, d.z + 0.5);
    playBreak('decor');
  } else {
    const [x, y, z] = hit.cell;
    if (cellOverlapsPlayer(x, y, z)) return;
    const was = tiles[idx(x, y, z)];
    tiles[idx(x, y, z)] = T.AIR;
    const kind = was === T.GRASS ? 'grass' : was === T.DIRT ? 'dirt' : 'stone';
    spawnDrop(kind, x + 0.5, y + 0.7, z + 0.5);
    playBreak(kind);
  }
  stats.broken++;
  rebuildWorld();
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
  mineProgress += dt / hard;
  const stage = Math.min(2, Math.floor(mineProgress * 3));
  if (stage !== mineStage) {
    mineStage = stage;
    crackMesh.material.map = crackTexs[stage] || crackTexs[0];
    crackMesh.material.needsUpdate = true;
    playMineTick();
  }
  crackMesh.visible = true;
  setMineBar(mineProgress);
  if (mineProgress >= 1) {
    completeMine(hit);
    resetMine();
  }
}

/* распространение травы: открытая поверхность земли рядом с травой зарастает (трава — только сверху) */
let spreadTimer = 0;
function spreadGrass(dt) {
  spreadTimer += dt;
  if (spreadTimer < 1.6) return;
  spreadTimer = 0;
  let changed = false;
  for (let z = 1; z < WORLD_D - 1; z++) for (let x = 1; x < WORLD_W - 1; x++) {
    let top = -1;
    for (let y = WORLD_H - 1; y >= 0; y--) if (isSolid(x, y, z)) { top = y; break; }
    if (top < 0 || tiles[idx(x, top, z)] !== T.DIRT) continue;
    if (isSolid(x, top + 1, z)) continue;
    const nearGrass = [[1, 0], [-1, 0], [0, 1], [0, -1]].some(([dx, dz]) =>
      tileAt(x + dx, top, z + dz) === T.GRASS || tileAt(x + dx, top + 1, z + dz) === T.GRASS);
    if (nearGrass) { tiles[idx(x, top, z)] = T.GRASS; changed = true; }
  }
  if (changed) { rebuildWorld(); scheduleSave(); }
}

/* ------------------------------------------------------------ сохранение */
function encodeTiles() {
  let bin = '';
  const CH = 8192;
  for (let i = 0; i < tiles.length; i += CH) {
    bin += String.fromCharCode.apply(null, tiles.subarray(i, i + CH));
  }
  return btoa(bin);
}
function serialize() {
  return JSON.stringify({
    seed, tilesB64: encodeTiles(), decor: Array.from(decorByKey.values()),
    player: { x: player.pos.x, y: player.pos.y, z: player.pos.z, yaw: player.yaw, pitch: player.pitch, fly: player.fly },
    stats, tool, inv,
  });
}
let saveTimer = 0;
function scheduleSave() { clearTimeout(saveTimer); saveTimer = setTimeout(() => saveWorld(false), 400); }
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
    const bin = atob(data.tilesB64 || '');
    if (bin.length !== WORLD_W * WORLD_H * WORLD_D) return false;
    const bytes = new Uint8Array(bin.length);
    for (let i = 0; i < bin.length; i++) bytes[i] = bin.charCodeAt(i);
    seed = (data.seed >>> 0) || 20261219;
    tiles = bytes;
    decorByKey = new Map();
    for (const d of data.decor || []) if (d && d.x >= 0 && d.x < WORLD_W && d.z >= 0 && d.z < WORLD_D) decorByKey.set(d.x + ',' + d.z, d);
    if (data.player) {
      player.pos.set(data.player.x, data.player.y, data.player.z);
      player.yaw = data.player.yaw ?? 0.7;
      player.pitch = data.player.pitch ?? -0.12;
      player.fly = !!data.player.fly;
    }
    if (data.stats) stats = data.stats;
    if (data.tool) tool = data.tool;
    if (data.inv) inv = Object.assign(starterInventory(), data.inv);
    pruneDecor();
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
let tool = 'grass';
let toastTimer = 0;
function toast(text) {
  const el = $('toast');
  el.textContent = text;
  el.classList.add('show');
  clearTimeout(toastTimer);
  toastTimer = setTimeout(() => el.classList.remove('show'), 2400);
}
function updateStatLabel() { $('stat-label').textContent = stats.broken + ' / ' + stats.placed; }
function selectTool(name) {
  tool = name;
  document.querySelectorAll('[data-tool]').forEach((b) => b.setAttribute('aria-pressed', String(b.dataset.tool === name)));
  $('tool-hint').textContent = TOOL_HINTS[name] || '';
  for (const [key, obj] of Object.entries(handObjects)) obj.visible = key === name;
  playSelect();
}
document.addEventListener('click', (e) => {
  const btn = e.target.closest && e.target.closest('button[data-tool]');
  if (btn) selectTool(btn.dataset.tool);
});
$('btn-sound').addEventListener('click', () => setSoundOn(!soundOn));
$('btn-save').addEventListener('click', () => { saveWorld(true); playChime(); });
$('btn-new').addEventListener('click', () => {
  const rand = engineRng((Date.now() % 2147483647) >>> 0);
  generateWorld(Math.floor(rand() * 1000000000));
  rebuildWorld();
  $('seed-label').textContent = String(seed);
  updateStatLabel();
  saveWorld(false);
  playChime();
  toast('Новый 3D-мир: сид ' + seed);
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
$('btn-play').addEventListener('click', () => {
  ensureAudio();
  started = true;
  $('start-overlay').hidden = true;
  tryLock();
  toast('ЛКМ — ломать · ПКМ — ставить · F — полёт');
});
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
  if (e.pointerType === 'touch' && moved < 7 && quick) doPlace();
});
canvasEl.addEventListener('pointercancel', () => { dragging = false; heldAction = null; });
canvasEl.addEventListener('wheel', (e) => {
  e.preventDefault();
  const i = TOOL_KEYS.indexOf(tool);
  const next = TOOL_KEYS[(i + (e.deltaY > 0 ? 1 : -1) + TOOL_KEYS.length) % TOOL_KEYS.length];
  selectTool(next);
}, { passive: false });

/* ------------------------------------------------------------ клавиатура и сенсорные кнопки */
window.addEventListener('keydown', (e) => {
  const code = e.code;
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
  } else if (/^Digit[1-7]$/.test(code)) selectTool(TOOL_KEYS[Number(code.slice(5)) - 1]);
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
    img.onload = () => { images[name] = img; resolve(); };
    img.onerror = () => resolve();
    img.src = 'assets/' + name + '.png';
  });
}

await Promise.all(TEXTURES.concat(['grass-block-1', 'dirt-block-1']).map(loadImage));
await waitEngine();
const hadSave = loadWorld();
if (!hadSave) generateWorld(seed);
buildAtlas();
buildHand();
buildDropMaterials();
buildCrackTextures();
buildInventoryUI();
updateInventoryUI();
rebuildWorld();
resize();
selectTool(tool);
$('seed-label').textContent = String(seed);
updateStatLabel();
if (!hadSave) toast('Зажми ЛКМ по блоку, чтобы добыть его. Добыча падает в инвентарь — ПКМ ставит оттуда.');
$('btn-sound').textContent = soundOn ? '🔊' : '🔇';
$('btn-sound').setAttribute('aria-pressed', String(soundOn));
$('btn-sound').title = soundOn ? 'Звук включён (M)' : 'Звук выключен (M)';
if (coarsePointer) $('lock-chip').hidden = true;

const sunDir = new THREE.Vector3();
let last = performance.now();
let acc = 0;
const STEP = 1 / 120;
let hudTimer = 0;
let lastStepIdx = -1;
const DEFAULT_HINT = 'Клик — захватить мышь · WASD идти · пробел прыжок · ЛКМ/ПКМ ломать и ставить';

function animate(now) {
  requestAnimationFrame(animate);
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
    mineTick(dt);
  } else {
    if (mineKey) resetMine();
    if (heldAction === 'place' && now - lastActionAt > 220) { lastActionAt = now; doPlace(); }
  }
  spreadGrass(dt);
  updateDrops(dt, now / 1000);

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
      ? (hit.decor.type === 'spruce' ? 'Ёлочка (3 картинки)' : hit.decor.type === 'tuft' ? 'Пучок травы' : 'Цветок')
      : (hit.tile === T.GRASS ? 'Блок травы' : hit.tile === T.DIRT ? 'Земля' : hit.tile === T.STONE ? 'Камень' : 'Бедрок — не добывается');
    $('stage-hint').textContent = label + ' — ЛКМ ломать · ПКМ поставить';
  } else {
    highlight.visible = false;
    $('stage-hint').textContent = DEFAULT_HINT;
  }

  // солнце всегда над горизонтом впереди, облака дрейфуют
  camera.getWorldDirection(sunDir);
  sun.position.copy(camera.position).addScaledVector(sunDir, 110).add(new THREE.Vector3(0, 34, 0));
  for (const cloud of clouds.children) {
    cloud.position.x += dt * 0.6;
    if (cloud.position.x > WORLD_W + 8) cloud.position.x = -8;
  }

  hudTimer += dt;
  if (hudTimer > 0.15) {
    hudTimer = 0;
    $('pos-label').textContent =
      Math.floor(player.pos.x) + ' · ' + Math.floor(player.pos.y) + ' · ' + Math.floor(player.pos.z) + (player.fly ? ' ✈' : '');
  }

  renderer.render(scene, camera);
}
requestAnimationFrame(animate);
