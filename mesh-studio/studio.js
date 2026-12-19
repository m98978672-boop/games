/* ============================================================
   MESH STUDIO — интерфейс редактора (mesh-studio/studio.js)

   Связывает панели с движком: нажатие «Куб» → build.primitive →
   build.placeEntity → кадр через look.capture → на экран.

   Здесь только интерфейс. Геометрия и рендер — в движке (RatCore),
   операции над сценой — в core.js, стык с движком — в engine-adapter.js.
   ============================================================ */
import { fly, flyVector, look, pan, scaleMesh } from './navigation.js';
import {
  nextName, addItem, removeItem, replaceItem, duplicateItem,
  createHistory, sceneStats, sceneQuality, sceneBounds, sceneGaps, gapSummary,
  worldBoundsOf, parsePoints, parseLayer, fileName,
} from './core.js';
import {
  SHAPES, createShape, createAuto, measureQuality, createLathe, createExtrude, createLayer,
  moveItem, recolorItem, removeItem as engineRemove, capture, exportScene,
  meshData, replaceMesh, placeItem, placeMesh, projectPoint, rayFromPixel,
  TEXTURES, generateTexture, applyTexture, bakeTexture, exportOBJ,
  snapTogether, snapAll, closeGaps, gapBetween, touchSides,
} from './engine-adapter.js';
import {
  createSession, resetSession, selectVertex, selectFace, selectAll, subdivideForClay,
  clearSelection, activeVerts, selectionInfo, dragTransform, pixelToWorld,
  applyKnife, applyMerge, pickTriangle, nearestVertex,
} from './session.js';

const COLORS = ['#8fb8d8', '#e0a060', '#7bd88f', '#e8665e', '#c58fe8', '#f0d060', '#9aa7b8', '#4a5a6e'];
const $ = (sel) => document.querySelector(sel);

/* ---------- состояние ---------- */

const state = {
  engine: null,
  scene: [],
  selected: null,
  color: COLORS[0],
  texture: null,          // текущая текстура палитры (объект с пикселями)
  textureKind: 'bricks',
  camera: { x: -5, y: -5, h: 4, targetX: 0, targetY: 0, targetH: 0.8, fovDeg: 60 },
  canvas: null,
  ctx: null,
  image: null,
  imageData: null,
  frame: null,
  rendering: false,
  dirty: true,
  viewW: 0,
  viewH: 0,
  // Правка формы: пока выключена, редактор ведёт себя как раньше.
  freeCamera: false,
  cameraMoving: false,
  editing: false,
  edit: null,
  drag: null,
};

const history = createHistory(60);

/* ---------- сообщения ---------- */

function say(text, kind = '') {
  const el = $('#status-text');
  if (!el) return;
  el.textContent = text;
  el.className = kind;
}

function fail(err) {
  const msg = err && err.message ? err.message : String(err);
  say(msg, 'error');
}

/* ---------- движок ---------- */

function startEngine() {
  const RC = window.RatCore;
  if (!RC || typeof RC.createEngine !== 'function') {
    $('#engine-note').textContent = 'Движок RatCore не загрузился. Проверьте, что файл ratcore.bundle.js на месте.';
    say('Движок недоступен', 'error');
    return false;
  }
  try {
    // pack:ai-team даёт bridge.exportMesh — единственный официальный способ
    // получить геометрию для правки руками. Без него редактор работает как
    // раньше, просто кнопка правки честно скажет, чего не хватает.
    try {
      state.engine = RC.createEngine({ packs: ['pack:ai-team'] });
    } catch (err) {
      state.engine = RC.createEngine({});
    }
    const tools = Object.keys(state.engine.tools || {}).length;
    $('#engine-note').textContent =
      `RatCore ${RC.VERSION || RC.RATCORE_VERSION || ''} — ${tools} наборов инструментов. `
      + 'Геометрию, сцену и кадр считает движок.';
    return true;
  } catch (err) {
    $('#engine-note').textContent = `Движок не запустился: ${err.message}`;
    say('Движок не запустился', 'error');
    return false;
  }
}

/* ---------- камера ---------- */

function cameraDistance() {
  const b = sceneBounds(state.scene);
  const c = b.center;
  // Дистанция от радиуса сцены: чуть больше, чем нужно на глаз, иначе
  // одиночная модель теряется в углу кадра, а большая сцена обрезается.
  const dist = Math.max(3.2, b.radius * 2.15);
  // Направление взгляда: 3/4 сзади-слева, как в 3D-редакторах.
  return {
    x: c[0] - dist * 0.62,
    y: c[1] - dist * 0.72,
    h: c[2] + dist * 0.52,
    targetX: c[0],
    targetY: c[1],
    targetH: c[2],
  };
}

function resetCamera() {
  state.camera = { ...state.camera, ...cameraDistance() };
  state.dirty = true;
}

function orbit(dx, dy) {
  const cam = state.camera;
  const tx = cam.targetX, ty = cam.targetY, tz = cam.targetH;
  let ox = cam.x - tx, oy = cam.y - ty, oz = cam.h - tz;

  // Горизонтальное вращение вокруг цели.
  const ang = dx * 0.008;
  const cos = Math.cos(ang), sin = Math.sin(ang);
  const nx = ox * cos - oy * sin;
  const ny = ox * sin + oy * cos;
  ox = nx; oy = ny;

  // Вертикальный наклон с ограничением, чтобы не перевернуться.
  const angV = dy * 0.008;
  const distXZ = Math.hypot(ox, oy) || 0.001;
  let elevation = Math.atan2(oz, distXZ);
  elevation = Math.max(-0.25, Math.min(1.45, elevation + angV));
  const radius = Math.hypot(distXZ, oz);
  const newXZ = Math.cos(elevation) * radius;
  const newZ = Math.sin(elevation) * radius;
  const scale = newXZ / distXZ;

  cam.x = tx + ox * scale;
  cam.y = ty + oy * scale;
  cam.h = tz + newZ;
  state.dirty = true;
}

function zoom(factor) {
  const cam = state.camera;
  const k = Math.max(0.25, Math.min(4, factor));
  cam.x = cam.targetX + (cam.x - cam.targetX) * k;
  cam.y = cam.targetY + (cam.y - cam.targetY) * k;
  cam.h = cam.targetH + (cam.h - cam.targetH) * k;
  state.dirty = true;
}

function setView(kind) {
  const b = sceneBounds(state.scene);
  const c = b.center;
  const d = Math.max(3.2, b.radius * 2.15);
  const base = { targetX: c[0], targetY: c[1], targetH: c[2], fovDeg: 60 };
  if (kind === 'front') state.camera = { ...base, x: c[0], y: c[1] - d, h: c[2] };
  else if (kind === 'side') state.camera = { ...base, x: c[0] + d, y: c[1], h: c[2] };
  else if (kind === 'top') state.camera = { ...base, x: c[0], y: c[1] - 0.01, h: c[2] + d };
  else resetCamera();
  state.dirty = true;
}

/* ---------- отрисовка ---------- */

function ensureCanvas() {
  if (state.canvas) return true;
  const canvas = $('#view');
  if (!canvas) return false;
  const ctx = canvas.getContext('2d');
  if (!ctx) {
    $('#viewport-error').hidden = false;
    $('#viewport-error-text').textContent = 'Браузер не дал 2D-контекст. Модели можно создавать и экспортировать.';
    return false;
  }
  state.canvas = canvas;
  state.ctx = ctx;
  return true;
}

function resizeCanvas() {
  const canvas = state.canvas;
  if (!canvas) return;
  const rect = canvas.getBoundingClientRect();
  const dpr = Math.min(window.devicePixelRatio || 1, 2);
  const w = Math.max(64, Math.round(rect.width * dpr));
  const h = Math.max(64, Math.round(rect.height * dpr));
  if (canvas.width !== w || canvas.height !== h) {
    canvas.width = w;
    canvas.height = h;
    state.imageData = null;
    state.dirty = true;
  }
  const viewW = Math.max(64, Math.round(rect.width));
  const viewH = Math.max(64, Math.round(rect.height));
  if (viewW !== state.viewW || viewH !== state.viewH) {
    state.viewW = viewW;
    state.viewH = viewH;
    state.dirty = true;
  }
}

/* Кадр рисует движок, а мы переносим его пиксели на canvas.
   Размер кадра держим умеренным: программный рендер на телефоне
   не должен превращаться в слайд-шоу. */
const RENDER_MAX = 1200;

function renderFrame() {
  if (!state.engine || !state.ctx || state.rendering) return;
  state.rendering = true;
  try {
    const vw = state.viewW || 320;
    const vh = state.viewH || 240;
    const dpr = Math.min(window.devicePixelRatio || 1, 1.5);
    const limit = state.freeCamera && state.cameraMoving ? 720 : RENDER_MAX;
    const scale = Math.min(dpr, limit / Math.max(vw, vh));
    const w = Math.max(64, Math.round(vw * scale));
    const h = Math.max(64, Math.round(vh * scale));

    // В режиме правки показываем именно то, что человек нарисовал: правка
    // живёт ещё не в движке, и кадр движка её бы не показал.
    let scan = null;
    if (state.editing && state.edit) {
      scan = previewEdit(w, h);
    } else {
      const frame = capture(state.engine, state.camera, w, h);
      if (!frame.pixels) throw new Error('движок не вернул пиксели');
      state.frame = { ...frame, tris: frame.tris, backend: frame.backend };
    }
    if (!state.editing && !state.frame) throw new Error('движок не вернул кадр');

    if (!state.imageData || state.imageData.width !== w || state.imageData.height !== h) {
      state.imageData = state.ctx.createImageData(w, h);
    }
    const out = state.imageData.data;
    const pixels = scan ? scan.pixels : state.frame.pixels;
    for (let i = 0, p = 0; i < pixels.length; i++, p += 4) {
      const v = pixels[i];
      out[p] = v & 0xff;
      out[p + 1] = (v >>> 8) & 0xff;
      out[p + 2] = (v >>> 16) & 0xff;
      out[p + 3] = 255;
    }

    // Заглушка-канвас промежуточного размера, затем растягиваем на весь вид.
    const tmp = document.createElement('canvas');
    tmp.width = w;
    tmp.height = h;
    tmp.getContext('2d').putImageData(state.imageData, 0, 0);

    const ctx = state.ctx;
    ctx.imageSmoothingEnabled = true;
    ctx.imageSmoothingQuality = 'high';
    ctx.clearRect(0, 0, state.canvas.width, state.canvas.height);
    ctx.drawImage(tmp, 0, 0, state.canvas.width, state.canvas.height);

    if (scan) {
      drawEditMesh(ctx, scan);
      state.frame = {
        width: w,
        height: h,
        pixels: pixels32(scan),
        tris: scan.tris,
        backend: 'edit',
      };
    }
    updateStats();
    state.dirty = false;
    $('#viewport-error').hidden = true;
  } catch (err) {
    $('#viewport-error').hidden = false;
    $('#viewport-error-text').textContent = `Отрисовка не удалась: ${err.message}. Модели и экспорт работают.`;
    state.dirty = false;
  } finally {
    state.rendering = false;
  }
}

/* ---------- предпросмотр правки ---------- */

/* Правка живёт в браузере до нажатия «Применить» — значит, её нужно
   нарисовать самим. Делаем это той же математикой, что и движок
   (projectPoint в adapter, он проверен тестом на совпадение с кадром):
   только одна модель, её треугольники и простой свет по нормали.

   Почему не «просто попросить движок»: сцена движка знает только меш,
   который ей дали. Изменённые вершины туда ещё не попали, и ждать
   «Применить» нельзя — человек должен видеть, что тянет. */
function previewEdit(w, h) {
  const item = currentItem();
  if (!item || !state.edit) return null;
  const { positions, indices } = state.edit.arrays;
  const size = { width: w, height: h };
  const cam = state.camera;
  const bg = [18, 28, 42];
  const pixels = new Uint32Array(w * h);
  const pack = (r, g, b) => (255 << 24) | (b << 16) | (g << 8) | r;
  pixels.fill(pack(bg[0], bg[1], bg[2]));
  const depth = new Float32Array(w * h).fill(Infinity);

  // Цвет модели; в правке он же и остаётся — перекраска не часть формы.
  const hex = String(item.color || '#8fb8d8').replace('#', '');
  const base = [parseInt(hex.slice(0, 2), 16) || 143, parseInt(hex.slice(2, 4), 16) || 184, parseInt(hex.slice(4, 6), 16) || 216];

  const [px, py, pz] = item.position;
  const yaw = (item.yaw || 0) * Math.PI / 180;
  const s = item.scale || 1;
  const cosY = Math.cos(yaw), sinY = Math.sin(yaw);
  const world = (i) => {
    const lx = positions[i * 3] * s;
    const ly = positions[i * 3 + 1] * s;
    const lz = positions[i * 3 + 2] * s;
    // Та же раскладка, что у движка: правка вершины задаёт мировые [x, h, y].
    const wx = px + lx * cosY - lz * sinY;
    const wz = pz + lx * sinY + lz * cosY;
    return [wx, py + ly, wz];
  };

  const sun = [0.45, 0.82, 0.36];
  const norm = Math.hypot(...sun) || 1;
  const sunDir = sun.map((v) => v / norm);
  let drawn = 0;

  for (let t = 0; t < indices.length; t += 3) {
    const i0 = indices[t], i1 = indices[t + 1], i2 = indices[t + 2];
    const a = world(i0), b = world(i1), c = world(i2);
    const p0 = projectPoint(cam, a, size);
    const p1 = projectPoint(cam, b, size);
    const p2 = projectPoint(cam, c, size);
    if (!p0.visible || !p1.visible || !p2.visible) continue;
    // Нормаль в мире: её же используем для света.
    const ux = b[0] - a[0], uy = b[1] - a[1], uz = b[2] - a[2];
    const vx = c[0] - a[0], vy = c[1] - a[1], vz = c[2] - a[2];
    const nx = uy * vz - uz * vy, ny = uz * vx - ux * vz, nz = ux * vy - uy * vx;
    const len = Math.hypot(nx, ny, nz) || 1;
    const light = Math.abs((nx * sunDir[0] + ny * sunDir[1] + nz * sunDir[2]) / len);
    const shade = 0.34 + light * 0.62;
    const col = pack(
      Math.min(255, base[0] * shade) | 0,
      Math.min(255, base[1] * shade) | 0,
      Math.min(255, base[2] * shade) | 0,
    );
    rasterize(pixels, depth, w, h, p0, p1, p2, col);
    drawn++;
  }
  return { pixels, depth, width: w, height: h, tris: drawn };
}

/* Рёбра и точки поверх предпросмотра; дальняя сторона скрыта по глубине. */
function drawEditMesh(ctx, scan) {
  if (typeof ctx.beginPath !== 'function') return;
  const item = currentItem(), edit = state.edit;
  if (!item || !edit) return;
  const { positions, indices } = edit.arrays;
  const [px, py, pz] = item.position, scale = item.scale || 1;
  const yaw = (item.yaw || 0) * Math.PI / 180, c = Math.cos(yaw), s = Math.sin(yaw);
  const size = { width: scan.width, height: scan.height };
  const sx = state.canvas.width / scan.width, sy = state.canvas.height / scan.height;
  const pts = [];
  for (let i = 0; i < positions.length; i += 3) {
    const x = positions[i] * scale, y = positions[i+1] * scale, z = positions[i+2] * scale;
    const p = projectPoint(state.camera, [px+x*c-z*s, py+y, pz+x*s+z*c], size);
    const ix = Math.round(p.x), iy = Math.round(p.y);
    p.front = p.visible && ix >= 0 && iy >= 0 && ix < scan.width && iy < scan.height &&
      p.depth <= scan.depth[iy * scan.width + ix] + 0.08;
    pts.push(p);
  }
  ctx.save(); ctx.lineWidth = Math.max(1, state.canvas.width / (state.viewW || 1));
  ctx.strokeStyle = 'rgba(255,198,116,.7)'; ctx.beginPath();
  const seen = new Set();
  for (let i = 0; i < indices.length; i += 3) {
    for (const [a,b] of [[indices[i],indices[i+1]], [indices[i+1],indices[i+2]], [indices[i+2],indices[i]]]) {
      const key = a < b ? `${a}:${b}` : `${b}:${a}`;
      if (seen.has(key) || !pts[a].front || !pts[b].front) continue;
      seen.add(key); ctx.moveTo(pts[a].x*sx, pts[a].y*sy); ctx.lineTo(pts[b].x*sx, pts[b].y*sy);
    }
  }
  ctx.stroke();
  for (let i = 0; i < pts.length; i++) {
    const p = pts[i]; if (!p.front) continue;
    ctx.beginPath(); ctx.fillStyle = edit.verts.includes(i) ? '#fff4d7' : '#f39a40';
    ctx.arc(p.x*sx, p.y*sy, Math.max(2, 2.3*sx), 0, Math.PI*2); ctx.fill();
  }
  ctx.restore();
}

/* Заливка треугольника по правилу «ближайший побеждает». Тот же
   алгоритм, что в программном рендере движка: иначе предпросмотр и
   настоящий кадр расходились бы по перекрытиям. */
function rasterize(pixels, depth, w, h, p0, p1, p2, color) {
  const minX = Math.max(0, Math.floor(Math.min(p0.x, p1.x, p2.x)));
  const maxX = Math.min(w - 1, Math.ceil(Math.max(p0.x, p1.x, p2.x)));
  const minY = Math.max(0, Math.floor(Math.min(p0.y, p1.y, p2.y)));
  const maxY = Math.min(h - 1, Math.ceil(Math.max(p0.y, p1.y, p2.y)));
  const area = (p1.x - p0.x) * (p2.y - p0.y) - (p1.y - p0.y) * (p2.x - p0.x);
  if (Math.abs(area) < 1e-6) return;
  const inv = 1 / area;
  for (let y = minY; y <= maxY; y++) {
    for (let x = minX; x <= maxX; x++) {
      const cx = x + 0.5, cy = y + 0.5;
      const w0 = ((p1.x - cx) * (p2.y - cy) - (p1.y - cy) * (p2.x - cx)) * inv;
      const w1 = ((p2.x - cx) * (p0.y - cy) - (p2.y - cy) * (p0.x - cx)) * inv;
      const w2 = 1 - w0 - w1;
      if (w0 < 0 || w1 < 0 || w2 < 0) continue;
      const z = w0 * p0.depth + w1 * p1.depth + w2 * p2.depth;
      const idx = y * w + x;
      if (z < depth[idx]) {
        depth[idx] = z;
        pixels[idx] = color;
      }
    }
  }
}

/* Пиксели для state.frame: подборка и подсветка выделения уже не нужны —
   достаточно того, что нарисовано. */
function pixels32(scan) {
  return scan.pixels;
}

let rafId = 0;
function scheduleRender() {
  if (!state.dirty) return;
  cancelAnimationFrame(rafId);
  rafId = requestAnimationFrame(() => {
    resizeCanvas();
    renderFrame();
  });
}

/* ---------- статистика и список ---------- */

function updateStats() {
  const s = sceneStats(state.scene);
  $('#stat-meshes').innerHTML = `<strong>${s.meshes}</strong> моделей`;
  $('#stat-tris').innerHTML = `<strong>${s.tris.toLocaleString('ru-RU')}</strong> треугольников`;
  const sceneTris = state.frame ? state.frame.tris : 0;
  $('#stat-scene-tris').innerHTML = `<strong>${sceneTris}</strong> в кадре`;
  // Бейдж чёткости: суммарные дефекты по всем моделям сцены. Считает движок,
  // поэтому цифра совпадает с тестами.
  const q = sceneQuality(state.scene);
  const badge = $('#stat-quality');
  if (badge) {
    badge.classList.toggle('warn', q.defects > 0);
    badge.innerHTML = q.defects === 0
      ? 'чёткость: <strong>идеально</strong>'
      : `чёткость: <strong>${q.defects}</strong> дефектов`;
    badge.title = `Чистых мешей: ${q.clean} из ${q.total} · дырки ${q.open} · неманифолд ${q.nonManifold} · вырожденные ${q.degen} · UV ${q.uvZero + q.uvFlip} · нормали ${q.normalMismatch} · T-стыки ${q.tJunctions}`;
  }
  $('#scene-count').textContent = String(s.items);
  updateGapBadge();
  updateButtons();
}

function updateButtons() {
  $('#btn-undo').disabled = !history.canUndo;
  $('#btn-redo').disabled = !history.canRedo;
  $('#btn-duplicate').disabled = !state.selected;
  $('#btn-delete').disabled = !state.selected;
  $('#btn-export-obj').disabled = state.scene.length === 0;
  $('#btn-export-json').disabled = state.scene.length === 0;
  const hasSelection = Boolean(state.selected);
  for (const id of ['#btn-texture-apply', '#btn-texture-facet', '#btn-texture-clear']) {
    const el = $(id);
    if (el) el.disabled = !hasSelection;
  }
  for (const id of ['#scale-apply', '#scale-up', '#scale-down']) {
    const el = $(id); if (el) el.disabled = !hasSelection || state.editing;
  }
  for (const id of ['#btn-snap-x', '#btn-snap-y', '#btn-close-gaps']) {
    const el = $(id);
    if (el) el.disabled = state.scene.length < 2;
  }
}

function renderList() {
  const list = $('#scene-list');
  list.textContent = '';
  if (!state.scene.length) {
    const empty = document.createElement('li');
    empty.className = 'scene-empty';
    empty.textContent = 'Пока пусто. Нажмите «Куб» или другую форму слева — модель сразу появится в сцене.';
    list.appendChild(empty);
    updateStats();
    return;
  }
  for (const item of state.scene) {
    const li = document.createElement('li');
    li.className = 'scene-item';
    li.setAttribute('role', 'option');
    li.setAttribute('aria-selected', String(item.id === state.selected));
    li.tabIndex = 0;
    li.dataset.id = item.id;

    const dot = document.createElement('span');
    dot.className = 'scene-dot';
    dot.style.background = item.color;

    const name = document.createElement('span');
    name.className = 'scene-name';
    name.textContent = item.name;

    const tris = document.createElement('span');
    tris.className = 'scene-tris';
    tris.textContent = `${item.triCount || 0}`;

    li.append(dot, name, tris);
    li.addEventListener('click', () => select(item.id));
    li.addEventListener('keydown', (e) => {
      if (e.key === 'Enter' || e.key === ' ') { e.preventDefault(); select(item.id); }
    });
    list.appendChild(li);
  }
  updateStats();
}

function select(id) {
  const next = state.selected === id ? null : id;
  // Переключение модели во время правки означало бы «правлю одну, а
  // применяю к другой». Поэтому правка закрывается без сохранения.
  if (state.editing && next !== state.selected) {
    endEdit({ apply: false });
    editStatus('Правка закрыта: выбрана другая модель.');
  }
  state.selected = next;
  renderList();
  updateButtons();
  const item = state.scene.find((m) => m.id === state.selected);
  if (item) {
    const q = item.quality;
    const verdict = !q ? '' : (q.clean ? ' · меш чистый' : ` · дефектов ${q.defects}`);
    const origin = item.origin && item.origin.auto ? ` · автосборка (${item.origin.source})` : '';
    say(`Выбрано: ${item.name} · ${item.triCount} треугольников${verdict}${origin}`);
  }
}

/* ---------- действия ---------- */

function commit(scene, message) {
  state.scene = history.push(scene);
  if (state.selected && !state.scene.some((m) => m.id === state.selected)) state.selected = null;
  renderList();
  state.dirty = true;
  scheduleRender();
  if (message) say(message, 'ok');
}

function addModel(item) {
  item.name = nextName(state.scene, item.base || item.name);
  state.selected = item.id;
  commit(addItem(state.scene, item), `${item.name}: добавлено (${item.triCount} треугольников)`);
}

function makeShape(shapeId) {
  if (!state.engine) return;
  try {
    // Новая модель ставится рядом с предыдущей, чтобы не пряталась внутри.
    const offset = state.scene.length * 0.9;
    const item = createShape(state.engine, shapeId, {
      color: state.color,
      position: [offset, 0, 0],
    });
    addModel(item);
  } catch (err) {
    fail(err);
  }
}

function makeLathe() {
  if (!state.engine) return;
  try {
    const profile = parsePoints($('#lathe-profile').value).map(([r, y]) => [Math.max(0, r), y]);
    const segments = Math.max(3, Math.min(48, Number($('#lathe-segments').value) || 16));
    const item = createLathe(state.engine, profile, segments, {
      color: state.color,
      position: [state.scene.length * 0.9, 0, 0],
    });
    addModel(item);
  } catch (err) {
    fail(err);
  }
}

function makeExtrude() {
  if (!state.engine) return;
  try {
    const contour = parsePoints($('#extrude-shape').value);
    const depth = Math.max(0.05, Math.min(20, Number($('#extrude-depth').value) || 1));
    const item = createExtrude(state.engine, contour, depth, {
      color: state.color,
      position: [state.scene.length * 0.9, 0, 0],
    });
    addModel(item);
  } catch (err) {
    fail(err);
  }
}

function makeLayer() {
  if (!state.engine) return;
  try {
    const expr = parseLayer($('#layer-expr').value);
    const voxel = Math.max(0.05, Math.min(2, Number($('#layer-voxel').value) || 0.25));
    const item = createLayer(state.engine, expr, voxel, {
      color: state.color,
      position: [state.scene.length * 0.9, 0, 0],
    });
    addModel(item);
  } catch (err) {
    fail(err);
  }
}

function applyObjectScale(factors) {
  const item = currentItem();
  if (!item || state.editing) { say('Выберите объект и завершите лепку перед изменением размера.', 'warn'); return; }
  try {
    const arrays = scaleMesh(meshData(state.engine, item.mesh), factors);
    const updated = replaceMesh(state.engine, item, arrays);
    commit(replaceItem(state.scene, item.id, updated), `Размер изменён: ${item.name}`);
  } catch (err) { fail(err); }
}

/* История хранит неизменяемые меши. Возвращаем в движок именно их,
   а не пытаемся заново собрать изменённые модели по старым рецептам. */
function restoreHistoryScene(snapshot) {
  for (const item of state.scene) engineRemove(state.engine, item);
  return snapshot.map(item => {
    const placed = placeMesh(state.engine, item.mesh, item.position, item);
    return { ...item, entityId: placed.id, position: [placed.x, placed.y, placed.h] };
  });
}

function doUndo() {
  if (state.editing) { say('Сначала примените или отмените лепку.', 'warn'); return; }
  const prev = history.undo();
  if (!prev) { say('Отменять нечего'); return; }
  try { state.scene = restoreHistoryScene(prev); }
  catch (err) { fail(err); return; }
  if (state.selected && !state.scene.some(m => m.id === state.selected)) state.selected = null;
  renderList(); state.dirty = true; scheduleRender(); say('Отменено');
}

function doRedo() {
  if (state.editing) { say('Сначала примените или отмените лепку.', 'warn'); return; }
  const next = history.redo();
  if (!next) { say('Повторять нечего'); return; }
  try { state.scene = restoreHistoryScene(next); }
  catch (err) { fail(err); return; }
  if (state.selected && !state.scene.some(m => m.id === state.selected)) state.selected = null;
  renderList(); state.dirty = true; scheduleRender(); say('Повторено');
}

function rebuild(item) {
  const opts = { color: item.color, position: item.position, name: item.name, id: item.id };
  if (item.op === 'lathe') return createLathe(state.engine, item.args.profile, item.args.segments, opts);
  if (item.op === 'extrude') return createExtrude(state.engine, item.args.contour, item.args.height, opts);
  if (item.op === 'layer') return createLayer(state.engine, item.args.expr, item.args.voxelSize, opts);
  const kind = item.args && item.args.kind ? item.args.kind : 'box';
  return createShape(state.engine, kind, { ...opts, args: item.args });
}

function attach(rebuilt, original) {
  // У rebuilt новый id — переносим старый и подменяем запись в сцене.
  original.mesh = rebuilt.mesh;
  original.entityId = rebuilt.entityId;
}

function doDuplicate() {
  const item = state.scene.find((m) => m.id === state.selected);
  if (!item) return;
  try {
    const placed = placeMesh(state.engine, item.mesh, item.position, item);
    const copy = { ...item, id: `copy-${Date.now()}-${placed.id}`, entityId: placed.id, position: [placed.x, placed.y, placed.h] };
    copy.base = item.base;
    const result = duplicateItem(state.scene, item.id, () => copy.id);
    copy.name = result.copy.name;
    state.selected = copy.id;
    commit(addItem(result.scene.filter((m) => m.id !== copy.id), copy),
      `Копия: ${copy.name}`);
  } catch (err) {
    fail(err);
  }
}

function doDelete() {
  const item = state.scene.find((m) => m.id === state.selected);
  if (!item) return;
  engineRemove(state.engine, item);
  state.selected = null;
  commit(removeItem(state.scene, item.id), `Удалено: ${item.name}`);
}

function doRecolor() {
  const item = state.scene.find((m) => m.id === state.selected);
  if (!item) return;
  try {
    const recolored = recolorItem(state.engine, item, state.color);
    const next = replaceItem(state.scene, item.id, {
      color: state.color, mesh: recolored.mesh, entityId: recolored.entityId, args: recolored.args,
    });
    commit(next, `Цвет: ${item.name}`);
  } catch (err) {
    fail(err);
  }
}

/* ---------- правка формы ---------- */

/* Правка — это отдельный режим, а не «всё время включено»: пока он выключен,
   мышь вращает камеру, как привычно. Включили — мышь работает по геометрии. */

function editStatus(text, kind = '') {
  const el = $('#edit-status');
  if (!el) return;
  el.textContent = text;
  el.className = kind ? `hint ${kind}` : 'hint';
}

function currentItem() {
  return state.scene.find((m) => m.id === state.selected) || null;
}

/* Начать правку выбранной модели: берём её геометрию у движка и заводим
   сессию. Без движка править нечего — честно говорим об этом. */
function beginEdit() {
  setFreeCamera(false);
  const item = currentItem();
  if (!item) { editStatus('Сначала выберите модель в списке справа.', 'error'); return false; }
  try {
    const original = meshData(state.engine, item.mesh);
    const levels = original.indices.length / 3 < 128 ? 2 : original.indices.length / 3 < 1000 ? 1 : 0;
    const arrays = subdivideForClay(original, levels);
    state.edit = createSession(arrays);
    state.edit.tool = 'move';
    $('#edit-proportional').checked = true;
    $('#edit-snap').value = '0';
    state.editing = true;
    setFreeCamera(false);
    updateButtons();
    syncEditUI();
    editStatus(`Правка «${item.name}»: ${arrays.positions.length / 3} вершин, ${arrays.indices.length / 3} граней. Тяните мышью или выберите инструмент.`, 'ok');
    refreshOverlay();
    return true;
  } catch (err) {
    editStatus(`Правка недоступна: ${err.message}`, 'error');
    return false;
  }
}

function endEdit({ apply = false } = {}) {
  if (!state.editing) return;
  const item = currentItem();
  if (apply && item && state.edit && state.edit.touched) {
    try {
      const replaced = replaceMesh(state.engine, item, state.edit.arrays, { color: item.color });
      replaced.name = item.name;
      replaced.base = item.base;
      replaced.op = 'edited';
      replaced.args = { ...(item.args || {}), edited: true };
      commit(replaceItem(state.scene, item.id, replaced), `Форма применена: ${item.name} (${replaced.triCount} треугольников)`);
    } catch (err) {
      fail(err);
      return;
    }
  }
  state.editing = false;
  state.edit = null;
  setFreeCamera(false);
  updateButtons();
  state.drag = null;
  syncEditUI();
  refreshOverlay();
  editStatus(apply ? 'Правка применена.' : 'Правка отменена — модель осталась прежней.');
}

function setTool(tool) {
  if (!state.edit) return;
  state.edit = { ...state.edit, tool };
  for (const btn of document.querySelectorAll('#edit-tools .tool')) {
    btn.setAttribute('aria-pressed', String(btn.dataset.tool === tool));
  }
}

/* Синхронизация кнопок с режимом: две кнопки «вкл/выкл» звучат странно,
   поэтому оставляем одну активную и подписываем состояние. */
function syncEditUI() {
  const on = $('#btn-edit-on'), off = $('#btn-edit-off');
  if (on) {
    on.setAttribute('aria-pressed', String(state.editing));
    on.textContent = state.editing ? 'Лепка включена' : 'Лепить форму';
    on.disabled = state.editing;
  }
  // «Выйти» появляется только в режиме правки: две кнопки, одна из которых
  // всегда бесполезна, — это не выбор, а путаница.
  if (off) off.hidden = !state.editing;
  for (const id of ['#btn-edit-apply', '#btn-edit-cancel']) {
    const btn = $(id);
    if (btn) btn.disabled = !state.editing;
  }
  for (const btn of document.querySelectorAll('#edit-tools .tool')) {
    btn.disabled = !state.editing;
    if (state.edit) btn.setAttribute('aria-pressed', String(btn.dataset.tool === state.edit.tool));
  }
  const view = $('.viewport');
  if (view) view.classList.toggle('edit-mode', state.editing);
}

function refreshOverlay() {
  const overlay = $('#edit-overlay');
  if (!overlay) return;
  overlay.hidden = !state.editing;
  if (!state.editing || !state.edit) return;
  const info = selectionInfo(state.edit);
  $('#edit-count').textContent = `выделено ${info.selected} · ${info.tris} граней`;
  $('#edit-gizmo').textContent = state.edit.tool.toUpperCase();
}

/* Луч из камеры в пиксель кадра. Размер кадра берём из state.frame, а не
   из размеров холста: движок рисует уменьшенную копию, и путать эти два
   размера — значит целиться мимо. */
function pickAt(px, py) {
  if (!state.frame) return null;
  const size = { width: state.frame.width, height: state.frame.height };
  const scaleX = size.width / (state.canvas.clientWidth || 1);
  const scaleY = size.height / (state.canvas.clientHeight || 1);
  const worldRay = rayFromPixel(state.camera, px * scaleX, py * scaleY, size);
  const item = currentItem();
  if (!item) return null;
  const [x, y, z] = item.position, scale = item.scale || 1;
  const yaw = (item.yaw || 0) * Math.PI / 180, c = Math.cos(yaw), s = Math.sin(yaw);
  const ox = worldRay.origin[0] - x, oy = worldRay.origin[1] - y, oz = -worldRay.origin[2] - z;
  const dx = worldRay.direction[0], dy = worldRay.direction[1], dz = -worldRay.direction[2];
  const ray = { origin: [(ox*c+oz*s)/scale, oy/scale, (-ox*s+oz*c)/scale], direction: [dx*c+dz*s, dy, -dx*s+dz*c] };
  return { ray, size };
}

/* Видимые вершины для рамки: клик по модели выделяет ближайшую. */
function selectAtPointer(px, py, { add = false } = {}) {
  const pick = pickAt(px, py);
  if (!pick) return false;
  const { ray } = pick;
  const arrays = state.edit.arrays;
  const hit = pickTriangle(arrays.positions, arrays.indices, ray.origin, ray.direction);
  if (hit.triangle < 0) return false;
  // Сначала пробуем взять вершину рядом с точкой попадания: по грани
  // удобнее целиться, но тянут всё-таки вершину.
  const point = [
    ray.origin[0] + ray.direction[0] * hit.distance,
    ray.origin[1] + ray.direction[1] * hit.distance,
    ray.origin[2] + ray.direction[2] * hit.distance,
  ];
  const near = nearestVertex(arrays.positions, point);
  if (near.index >= 0 && (state.edit.tool === 'move' || near.distance < 0.35)) {
    state.edit = selectVertex(state.edit, near.index, { add });
    editStatus(`Вершина ${near.index} выделена. G — двигать, E — выдавить, K — нож.`);
  } else {
    state.edit = selectFace(state.edit, hit.triangle);
    editStatus(`Грань ${hit.triangle} выделена (3 вершины). E — выдавить, R — крутить.`);
  }
  refreshOverlay();
  state.dirty = true;
  scheduleRender();
  return true;
}

/* Применить инструмент к точке под курсором. Движение мыши сюда не
   относится: оно живёт в dragTransform. */
function applyToolAt(px, py) {
  if (!state.edit) return;
  const tool = state.edit.tool;
  if (tool === 'knife') {
    const pick = pickAt(px, py);
    if (!pick) return;
    const { ray } = pick;
    const arrays = state.edit.arrays;
    const hit = pickTriangle(arrays.positions, arrays.indices, ray.origin, ray.direction);
    if (hit.triangle < 0) { editStatus('Нож: наведите на модель и щёлкните ещё раз.', 'warn'); return; }
    const point = [
      ray.origin[0] + ray.direction[0] * hit.distance,
      ray.origin[1] + ray.direction[1] * hit.distance,
      ray.origin[2] + ray.direction[2] * hit.distance,
    ];
    const res = applyKnife(state.edit, { point, viewDirection: ray.direction });
    state.edit = res.session;
    state.dirty = true;
    scheduleRender();
    refreshOverlay();
    editStatus(res.cuts > 0
      ? `Нож: сделано ${res.cuts} разрезов, граней ${res.session.arrays.indices.length / 3}.`
      : 'Нож: в этой точке разрез не нужен — плоскость не пересекает грань.', res.cuts > 0 ? 'ok' : 'warn');
    return;
  }
  if (tool === 'merge') {
    const threshold = Math.max(1e-6, Number($('#edit-snap').value) / 20 || 1e-4);
    const res = applyMerge(state.edit, threshold);
    state.edit = res.session;
    state.dirty = true;
    scheduleRender();
    refreshOverlay();
    editStatus(`Склейка: убрано ${res.merged} вершин, ${res.removed} вырожденных граней.`, res.merged || res.removed ? 'ok' : 'warn');
    return;
  }
  // Остальные инструменты работают перетаскиванием — здесь только подсказка.
  const hint = {
    select: 'Рамка: щёлкните по модели, Shift — добавить вершину к выделению.',
    move: 'Двигать: нажмите на вершину и тяните. Shift — по одной оси, Ctrl — привязка к сетке.',
    rotate: 'Крутить: тяните влево-вправо. У плоского листа поворот идёт в его плоскости.',
    scale: 'Масштаб: тяните вправо — крупнее, влево — мельче.',
    extrude: 'Выдавить: нажмите на грань и тяните вверх — она вытянется по нормали.',
  };
  editStatus(hint[tool] || 'Выберите инструмент.');
}

/* ---------- текстуры ---------- */

/* Палитра: миниатюра каждой текстуры рисуется из настоящих пикселей
   движка, а не из CSS-градиента — человек видит ровно тот рисунок,
   который ляжет на модель. */
function textureTile(tex) {
  const btn = document.createElement('button');
  btn.type = 'button';
  btn.className = 'texture-tile';
  btn.id = `texture-${tex.id}`;
  btn.dataset.texture = tex.id;
  btn.title = tex.label;
  btn.setAttribute('aria-pressed', String(state.textureKind === tex.id));
  btn.textContent = tex.label;
  return btn;
}

function renderTextures() {
  const list = $('#texture-list');
  if (!list) return;
  list.textContent = '';
  for (const t of TEXTURES) list.appendChild(textureTile(t));
  textureStatus(state.textureKind
    ? `Выбран рисунок «${(TEXTURES.find((t) => t.id === state.textureKind) || {}).label}». Нажмите «Наложить».`
    : 'Выберите модель и нажмите на рисунок.');
}

function textureStatus(text) {
  const el = $('#texture-status');
  if (el) el.textContent = text;
}

function textureOptions() {
  const seed = Number(($('#texture-seed') || {}).value) || 1337;
  const size = Number(($('#texture-size') || {}).value) || 32;
  return { kind: state.textureKind || 'bricks', seed, size };
}

function ensureTexture() {
  const opts = textureOptions();
  // Текстуру держим в памяти: перегенерация на каждый кадр — это лишние
  // пиксели на каждое движение мыши.
  if (!state.texture || state.texture.kind !== opts.kind ||
      state.texture.seed !== opts.seed || state.texture.width !== opts.size) {
    const tex = generateTexture(state.engine, { kind: opts.kind, size: opts.size, seed: opts.seed });
    state.texture = { ...tex, kind: opts.kind, seed: opts.seed };
  }
  return state.texture;
}

function selectTexture(kind) {
  state.textureKind = kind;
  state.texture = null;
  for (const btn of document.querySelectorAll('#texture-list .texture-tile')) {
    btn.setAttribute('aria-pressed', String(btn.dataset.texture === kind));
  }
  const label = (TEXTURES.find((t) => t.id === kind) || {}).label || kind;
  textureStatus(`Рисунок «${label}» выбран. Нажмите «Наложить» — он запечётся в модель.`);
  updateButtons();
}

function applyTextureToSelected({ soften = true } = {}) {
  const item = currentItem();
  if (!item) { textureStatus('Сначала выберите модель в списке справа.'); return; }
  if (state.editing) { textureStatus('Сначала закончите правку формы: текстура ляжет на новую форму.'); return; }
  try {
    const tex = ensureTexture();
    const updated = applyTexture(state.engine, item, tex, { soften });
    commit(replaceItem(state.scene, item.id, updated), `Текстура «${tex.label}» наложена на ${item.name}.`);
    textureStatus(soften
      ? `На «${item.name}» наложен рисунок «${tex.label}» (${tex.width}×${tex.height}).`
      : `На «${item.name}» наложен рисунок «${tex.label}» гранями: у каждой грани свой цвет.`);
    state.dirty = true;
    scheduleRender();
  } catch (err) {
    textureStatus(`Не вышло: ${err.message}`);
    fail(err);
  }
}

function clearTexture() {
  const item = currentItem();
  if (!item) return;
  try {
    // «Снять» — вернуть плоский цвет модели: геометрия та же, цвета даёт цвет.
    const arrays = meshData(state.engine, item.mesh);
    const flat = new Uint32Array(arrays.positions.length / 3);
    const hex = String(item.color || '#8fb8d8').replace('#', '');
    const r = parseInt(hex.slice(0, 2), 16) || 143;
    const g = parseInt(hex.slice(2, 4), 16) || 184;
    const b = parseInt(hex.slice(4, 6), 16) || 216;
    const packed = (((255 << 24) | (b << 16) | (g << 8) | r) >>> 0);
    flat.fill(packed);
    const updated = replaceMesh(state.engine, item, arrays, { color: item.color });
    commit(replaceItem(state.scene, item.id, { ...updated, colors: flat, texture: null }),
      `Текстура снята с ${item.name}.`);
    textureStatus(`С ${item.name} текстура снята.`);
    state.dirty = true;
    scheduleRender();
  } catch (err) {
    textureStatus(`Не вышло: ${err.message}`);
    fail(err);
  }
}

function bindTextureUI() {
  const list = $('#texture-list');
  if (list) {
    list.addEventListener('click', (e) => {
      const btn = e.target && e.target.closest ? e.target.closest('.texture-tile') : null;
      if (!btn) return;
      selectTexture(btn.dataset.texture);
    });
  }
  const apply = $('#btn-texture-apply');
  if (apply) apply.addEventListener('click', () => applyTextureToSelected({ soften: true }));
  const facet = $('#btn-texture-facet');
  if (facet) facet.addEventListener('click', () => applyTextureToSelected({ soften: false }));
  const clear = $('#btn-texture-clear');
  if (clear) clear.addEventListener('click', clearTexture);
  for (const id of ['#texture-seed', '#texture-size']) {
    const el = $(id);
    if (el) el.addEventListener('change', () => { state.texture = null; });
  }
  renderTextures();
}

/* ---------- стык моделей: зазор и прилипание ---------- */

/* Зазор показываем числом, а не «на глаз». Считается по мировым габаритам:
   масштаб и поворот учтены, иначе щель и появлялась. */
function updateGapBadge() {
  const badge = $('#stat-gap');
  const status = $('#gap-status');
  const summary = gapSummary(state.scene, 0.02);
  if (badge) {
    if (summary.min == null) {
      badge.innerHTML = 'зазор: <strong>одна модель</strong>';
      badge.classList.remove('warn');
    } else if (summary.min <= 0.02) {
      badge.innerHTML = 'зазор: <strong>вплотную</strong>';
      badge.classList.remove('warn');
    } else {
      badge.innerHTML = `зазор: <strong>${summary.min.toFixed(2)}</strong> м`;
      badge.classList.toggle('warn', summary.min > 0.25);
    }
    badge.title = `Вплотную: ${summary.tight} · с щелью: ${summary.loose} · всего: ${summary.total}`;
  }
  if (status) {
    if (summary.min == null) status.textContent = 'Между моделями: нужна вторая модель.';
    else if (summary.min <= 0.02) status.textContent = 'Между моделями: вплотную, щели нет.';
    else if (summary.min <= 0.25) status.textContent = `Между моделями: щель ${summary.min.toFixed(2)} м — можно закрыть кнопкой «Убрать щели».`;
    else status.textContent = `Между моделями: ${summary.min.toFixed(2)} м. Это расстояние, а не ошибка.`;
  }
}

/* Сосед для прилипания: либо выделенная модель и её ближайшая соседка,
   либо две последние модели сцены. */
function snapPair() {
  if (state.scene.length < 2) return null;
  const gaps = sceneGaps(state.scene);
  const selected = gaps.find((g) => g.item.id === state.selected);
  if (selected && selected.nearest) return { ref: selected.item, moving: selected.nearest.other };
  const last = state.scene[state.scene.length - 1];
  const prev = state.scene[state.scene.length - 2];
  return { ref: prev, moving: last };
}

function doSnap(axis) {
  const pair = snapPair();
  if (!pair) { say('Нужны две модели, чтобы их состыковать.', 'warn'); return; }
  try {
    const res = snapTogether(state.engine, pair.ref, pair.moving, axis);
    let scene = replaceItem(state.scene, pair.ref.id, res.a);
    scene = replaceItem(scene, pair.moving.id, res.b);
    const gap = gapBetween(res.a, res.b, axis);
    commit(scene, `Состыковано по ${axis.toUpperCase()}: зазор ${gap.toFixed(3)} м.`);
    noteGap(`Зазор после стыка: ${gap.toFixed(3)} м.`);
    state.dirty = true;
    scheduleRender();
  } catch (err) {
    noteGap(`Не вышло: ${err.message}`);
    fail(err);
  }
}

function doCloseGaps() {
  if (state.scene.length < 2) { say('Нужны две модели, чтобы убирать щели.', 'warn'); return; }
  try {
    const tolEl = $('#gap-tolerance');
    const tolerance = Math.max(0, Math.min(2, Number(tolEl && tolEl.value) || 0.25));
    // По каждой оси отдельно: щель может быть и вбок, и в глубину.
    let scene = state.scene;
    for (const axis of ['x', 'y']) {
      const closed = closeGaps(state.engine, scene, { axis, tolerance });
      scene = closed;
    }
    let closedCount = 0;
    for (let i = 1; i < scene.length; i++) {
      if (Math.abs(scene[i].position[0] - state.scene[i].position[0]) > 1e-6 ||
          Math.abs(scene[i].position[2] - state.scene[i].position[2]) > 1e-6) closedCount++;
    }
    commit(scene, closedCount
      ? `Закрыто щелей: ${closedCount} (допуск ${tolerance} м).`
      : `Щелей в пределах ${tolerance} м нет — ничего не тронуто.`);
    noteGap(closedCount ? `Моделей подвинуто: ${closedCount}.` : 'Все щели больше допуска — оставлены как есть.');
    state.dirty = true;
    scheduleRender();
  } catch (err) {
    noteGap(`Не вышло: ${err.message}`);
    fail(err);
  }
}

function noteGap(text) {
  const el = $('#gap-status');
  if (el) el.textContent = text;
  updateGapBadge();
}

function bindGapUI() {
  const sx = $('#btn-snap-x');
  if (sx) sx.addEventListener('click', () => doSnap('x'));
  const sy = $('#btn-snap-y');
  if (sy) sy.addEventListener('click', () => doSnap('y'));
  const close = $('#btn-close-gaps');
  if (close) close.addEventListener('click', doCloseGaps);
}

function bindEditUI() {
  const on = $('#btn-edit-on');
  if (on) on.addEventListener('click', () => {
    if (state.editing) { editStatus('Правка уже идёт. «Применить» — сохранить, «Отменить» — вернуть.'); return; }
    if (beginEdit()) {
      refreshOverlay();
      state.dirty = true;
      scheduleRender();
    }
  });
  const off = $('#btn-edit-off');
  if (off) off.addEventListener('click', () => {
    if (state.editing) { endEdit({ apply: false }); return; }
  });
  const applyBtn = $('#btn-edit-apply');
  if (applyBtn) applyBtn.addEventListener('click', () => endEdit({ apply: true }));
  const cancel = $('#btn-edit-cancel');
  if (cancel) cancel.addEventListener('click', () => endEdit({ apply: false }));
  for (const btn of document.querySelectorAll('#edit-tools .tool')) {
    btn.addEventListener('click', () => {
      if (!state.editing) { editStatus('Включите правку, чтобы выбрать инструмент.', 'warn'); return; }
      setTool(btn.dataset.tool);
      applyToolAt(0, 0);
    });
  }
  const prop = $('#edit-proportional');
  if (prop) prop.addEventListener('change', () => {
    editStatus(prop.checked
      ? 'Пропорциональная правка: соседние вершины подхватятся с затуханием.'
      : 'Пропорциональная правка выключена.');
  });
  syncEditUI();
}

/* ---------- экспорт ---------- */

function download(text, name, type) {
  const blob = new Blob([text], { type });
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = name;
  document.body.appendChild(a);
  a.click();
  document.body.removeChild(a);
  setTimeout(() => URL.revokeObjectURL(url), 1000);
}

function exportJson() {
  if (!state.scene.length) return;
  try {
    const data = exportScene(state.engine, state.scene);
    download(JSON.stringify(data, null, 2), fileName('mesh-studio', 'json'), 'application/json');
    $('#export-note').textContent = `Сохранено ${data.models.length} моделей, ${data.totals.tris} треугольников. JSON — родной формат RatCore.`;
    say('Проект сохранён', 'ok');
  } catch (err) {
    fail(err);
  }
}

function exportObj() {
  // Настоящий OBJ: вершины в мировых координатах, UV, нормали, грани.
  // Мост отдаёт буферы официальным путём (bridge.exportMesh), так что
  // выгружаем ту же геометрию, что видно в редакторе, а не её описание.
  if (!state.scene.length) return;
  try {
    const obj = exportOBJ(state.engine, state.scene);
    download(obj.text, fileName('mesh-studio-scene', 'obj'), 'text/plain');
    $('#export-note').textContent =
      `OBJ: ${obj.models} моделей, ${obj.vertices} вершин, ${obj.tris} граней` +
      (obj.textured ? `, у ${obj.textured} есть UV под текстуру.` : '.');
    say('OBJ с геометрией выгружен', 'ok');
  } catch (err) {
    fail(err);
  }
}

/* ---------- настройка интерфейса ---------- */

function buildShapeButtons() {
  const box = $('#primitive-list');
  if (!box) return;
  box.textContent = '';
  for (const shape of SHAPES) {
    const btn = document.createElement('button');
    btn.type = 'button';
    btn.className = 'shape-btn';
    btn.textContent = shape.label;
    btn.title = `Добавить: ${shape.label}`;
    btn.addEventListener('click', () => makeShape(shape.id));
    box.appendChild(btn);
  }
}

/* Самосборка по имени: если нужной формы нет в списке, движок строит её сам. */
function makeAuto() {
  if (!state.engine) return;
  const input = $('#auto-name');
  const name = (input && input.value || '').trim();
  if (!name) { say('Впиши название: стол, колесо, бочка или своё', 'warn'); return; }
  try {
    const offset = state.scene.length * 0.9;
    const item = createAuto(state.engine, name, { color: state.color, position: [offset, 0, 0] });
    addModel(item);
  } catch (err) {
    fail(err);
  }
}

function buildSwatches() {
  const row = $('#color-row');
  if (!row) return;
  row.textContent = '';
  for (const color of COLORS) {
    const btn = document.createElement('button');
    btn.type = 'button';
    btn.className = 'swatch';
    btn.style.background = color;
    btn.setAttribute('aria-label', `Цвет ${color}`);
    btn.setAttribute('aria-pressed', String(color === state.color));
    btn.addEventListener('click', () => {
      state.color = color;
      for (const el of row.children) el.setAttribute('aria-pressed', String(el === btn));
      const item = state.scene.find((m) => m.id === state.selected);
      if (item) doRecolor();
    });
    row.appendChild(btn);
  }
}

const cameraKeys = new Set();
const padKeys = new Set();
let cameraLoop = 0, cameraLastTime = 0, cameraFast = false, cameraLookTimer = 0;
const directionKeys = {
  KeyW:'forward', KeyS:'back', KeyA:'left', KeyD:'right', KeyQ:'down', KeyE:'up',
  ArrowUp:'forward', ArrowDown:'back', ArrowLeft:'left', ArrowRight:'right',
};
const directionLetters = { w:'forward', ц:'forward', s:'back', ы:'back', a:'left', ф:'left', d:'right', в:'right', q:'down', й:'down', e:'up', у:'up' };
function cameraDirection(e) { return directionKeys[e.code] || directionLetters[String(e.key || '').toLowerCase()]; }
function stopCameraMovement() {
  cameraKeys.clear(); padKeys.clear(); cameraFast = false; cameraLastTime = 0;
  if (cameraLoop) cancelAnimationFrame(cameraLoop);
  cameraLoop = 0;
  if (state.cameraMoving) { state.cameraMoving = false; state.dirty = true; scheduleRender(); }
}
function cameraTick(now) {
  cameraLoop = 0;
  if (!state.freeCamera || (!cameraKeys.size && !padKeys.size)) { stopCameraMovement(); return; }
  const time = Number.isFinite(now) ? now : performance.now();
  const dt = cameraLastTime ? Math.min(0.05, Math.max(0, (time - cameraLastTime) / 1000)) : 0;
  cameraLastTime = time;
  const keys = new Set([...cameraKeys, ...padKeys]);
  const next = flyVector(state.camera, keys, dt * (cameraFast ? 7 : 2.6));
  if (next !== state.camera && dt > 0) { state.camera = next; state.cameraMoving = true; state.dirty = true; scheduleRender(); }
  cameraLoop = requestAnimationFrame(cameraTick);
}
function startCameraMovement() {
  if (!cameraLoop) { cameraLastTime = 0; cameraLoop = requestAnimationFrame(cameraTick); }
}
function setFreeCamera(enabled) {
  state.freeCamera = enabled;
  if (!enabled) {
    stopCameraMovement();
    clearTimeout(cameraLookTimer);
    if (document.pointerLockElement === state.canvas && document.exitPointerLock) document.exitPointerLock();
  }
  const button = $('#camera-fly'), pad = $('#camera-pad'), lock = $('#camera-lock');
  if (button) { button.setAttribute('aria-pressed', String(enabled)); button.textContent = enabled ? 'Выйти из свободной камеры' : 'Свободная камера'; }
  if (pad) pad.hidden = !enabled;
  if (lock) lock.hidden = !enabled;
  const hint = $('#viewport-hint');
  if (hint) hint.textContent = enabled ? 'Удерживайте WASD — полёт · Q / E — вниз / вверх · Shift — быстрее · мышь — обзор' : state.editing ? 'ЛКМ — лепить · ПКМ или средняя кнопка — вращать · Shift + средняя — сдвиг · колесо — масштаб' : 'Перетаскивание — вращать · Shift + мышь — сдвиг · колесо — приблизить';
}
function moveCamera(direction, amount = 0.35) {
  const dirs = { forward:[1,0,0], back:[-1,0,0], left:[0,-1,0], right:[0,1,0], up:[0,0,1], down:[0,0,-1] };
  const v = dirs[direction]; if (!v) return;
  state.camera = fly(state.camera, ...v, amount);
  state.dirty = true; scheduleRender();
}

function bindPointer() {
  const canvas = $('#view');
  if (!canvas) return;
  let dragging = false;
  let dragMode = 'orbit';
  canvas.addEventListener('contextmenu', (e) => e.preventDefault());
  document.addEventListener('mousemove', (e) => {
    if (!state.freeCamera || document.pointerLockElement !== canvas) return;
    state.camera = look(state.camera, e.movementX || 0, e.movementY || 0);
    state.cameraMoving = true; state.dirty = true; scheduleRender();
    clearTimeout(cameraLookTimer);
    cameraLookTimer = setTimeout(() => { if (!cameraKeys.size && !padKeys.size) { state.cameraMoving = false; state.dirty = true; scheduleRender(); } }, 150);
  });
  document.addEventListener('pointerlockchange', () => {
    const lock = $('#camera-lock');
    if (lock) lock.textContent = document.pointerLockElement === canvas ? 'Мышь захвачена · Esc — отпустить' : 'Захватить мышь';
  });
  let lastX = 0;
  let lastY = 0;

  canvas.addEventListener('pointerdown', (e) => {
    // Навигация обрабатывается до лепки: правой/средней кнопкой можно
    // осматривать сцену, не меняя ни выделение, ни черновик формы.
    const cameraDrag = state.editing && (state.freeCamera || e.button === 1 || e.button === 2);
    if (cameraDrag) {
      dragging = true;
      dragMode = state.freeCamera ? 'look' : e.shiftKey ? 'pan' : 'orbit';
      lastX = e.clientX; lastY = e.clientY;
      if (e.preventDefault) e.preventDefault();
      canvas.setPointerCapture(e.pointerId);
      return;
    }
    if (state.editing && state.edit) {
      const rect = canvas.getBoundingClientRect();
      const px = e.clientX - rect.left;
      const py = e.clientY - rect.top;
      const tool = state.edit.tool;
      if (tool === 'select' || tool === 'move' || tool === 'rotate' || tool === 'scale' || tool === 'extrude') {
        const hit = selectAtPointer(px, py, { add: tool === 'select' ? e.shiftKey : e.ctrlKey });
        if (tool === 'select') return;
        // Каждый новый жест начинается с результата предыдущего.
        state.edit = { ...state.edit, base: { positions: state.edit.arrays.positions.slice(), indices: state.edit.arrays.indices.slice() } };
        state.drag = { x: e.clientX, y: e.clientY, startX: e.clientX, startY: e.clientY, kind: tool, shift: e.shiftKey };
        if (hit === false) {
          editStatus('Под курсором ничего нет. Щёлкните по самой модели.', 'warn');
          state.drag = null;
        }
        canvas.setPointerCapture(e.pointerId);
        return;
      }
      // Нож и склейка срабатывают по щелчку, без перетаскивания.
      applyToolAt(px, py);
      return;
    }

    dragging = true;
    dragMode = state.freeCamera ? 'look' : (e.shiftKey || e.button === 1 || e.button === 2) ? 'pan' : 'orbit';
    if (e.preventDefault) e.preventDefault();
    lastX = e.clientX;
    lastY = e.clientY;
    canvas.setPointerCapture(e.pointerId);
  });

  canvas.addEventListener('pointermove', (e) => {
    if (state.freeCamera && document.pointerLockElement === canvas) return;
    if (state.editing && state.edit && state.drag) {
      const d = state.drag;
      const rect = canvas.getBoundingClientRect();
      const px = e.clientX - rect.left;
      const py = e.clientY - rect.top;
      // Смещение — накопленное с начала жеста: сессия считает от base,
      // поэтому складывать приращения нельзя.
      const dxTotal = e.clientX - d.startX;
      const dyTotal = e.clientY - d.startY;
      const cam = state.camera;
      const depth = Math.hypot(cam.x-cam.targetX, cam.y-cam.targetY, cam.h-cam.targetH);
      const perPixel = pixelToWorld({ width: state.viewW, height: state.viewH }, state.camera.fovDeg, depth) / (currentItem().scale || 1);
      const axes = screenAxes();
      const snap = Number($('#edit-snap').value) || 0;
      const proportional = Boolean($('#edit-proportional').checked);
      const radius = Math.max(0.05, Number($('#edit-radius').value) || 0.8);

      let kind = d.kind;
      let dx = dxTotal;
      let dy = dyTotal;
      if (d.kind === 'move' && d.shift) {
        // Shift — привязка к одной оси: какая больше, та и работает.
        if (Math.abs(dxTotal) > Math.abs(dyTotal)) dy = 0; else dx = 0;
      }
      state.edit = dragTransform(state.edit, {
        kind,
        dx,
        dy,
        perPixel,
        axisRight: axes.right,
        axisUp: axes.up,
        viewAxis: axes.view,
        proportional,
        radius,
        snap: d.kind === 'move' ? snap : 0,
      });
      state.dirty = true;
      scheduleRender();
      refreshOverlay();
      return;
    }
    if (!dragging) return;
    const dx = e.clientX - lastX, dy = e.clientY - lastY;
    if (dragMode === 'look') { state.camera = look(state.camera, dx, dy); state.cameraMoving = true; state.dirty = true; }
    else if (dragMode === 'pan') { state.camera = pan(state.camera, dx, dy, state.viewH); state.dirty = true; }
    else orbit(dx, dy);
    lastX = e.clientX;
    lastY = e.clientY;
    scheduleRender();
  });

  const stop = (e) => {
    if (state.drag) {
      state.drag = null;
      if (state.edit && state.edit.touched) {
        const info = selectionInfo(state.edit);
        editStatus(`Форма изменена: ${info.tris} граней. «Применить» — сохранить, «Отменить» — вернуть.`, 'ok');
      }
      state.dirty = true;
      scheduleRender();
    }
    dragging = false;
    if (state.freeCamera && state.cameraMoving && !cameraKeys.size && !padKeys.size) { state.cameraMoving = false; state.dirty = true; scheduleRender(); }
    if (canvas.hasPointerCapture && canvas.hasPointerCapture(e.pointerId)) {
      canvas.releasePointerCapture(e.pointerId);
    }
  };
  canvas.addEventListener('pointerup', stop);
  canvas.addEventListener('pointercancel', stop);

  canvas.addEventListener('wheel', (e) => {
    e.preventDefault();
    if (state.freeCamera) moveCamera(e.deltaY > 0 ? 'back' : 'forward', 0.5);
    else zoom(e.deltaY > 0 ? 1.12 : 0.89);
    scheduleRender();
  }, { passive: false });

  // Двумя пальцами — масштаб.
  let pinchDist = 0;
  canvas.addEventListener('touchstart', (e) => {
    if (e.touches.length === 2) {
      pinchDist = Math.hypot(
        e.touches[0].clientX - e.touches[1].clientX,
        e.touches[0].clientY - e.touches[1].clientY,
      );
    }
  }, { passive: true });
  canvas.addEventListener('touchmove', (e) => {
    if (e.touches.length !== 2 || !pinchDist) return;
    const dist = Math.hypot(
      e.touches[0].clientX - e.touches[1].clientX,
      e.touches[0].clientY - e.touches[1].clientY,
    );
    if (dist > 0) zoom(pinchDist / dist);
    pinchDist = dist;
    e.preventDefault();
    scheduleRender();
  }, { passive: false });
  canvas.addEventListener('touchend', () => { pinchDist = 0; }, { passive: true });
}

/* Мировые оси «вправо» и «вверх» на экране: чтобы перетаскивание мышью
   двигало вершину туда, куда ведёт курсор, а не по произвольной оси. */
function screenAxes() {
  const cam = state.camera;
  const v = [cam.targetX - cam.x, cam.targetH - cam.h, cam.targetY - cam.y];
  const len = Math.hypot(...v) || 1;
  const f = v.map(n => n / len);
  const rlen = Math.hypot(f[0], f[2]) || 1;
  const r = [f[2] / rlen, 0, -f[0] / rlen];
  const u = [r[2]*f[1], r[0]*f[2]-r[2]*f[0], -r[0]*f[1]];
  const item = currentItem();
  const yaw = (item && item.yaw || 0) * Math.PI / 180, c = Math.cos(yaw), s = Math.sin(yaw);
  const local = a => [a[0]*c+a[2]*s, a[1], -a[0]*s+a[2]*c];
  return { right: local(r), up: local(u), view: local(f) };
}

function bindKeys() {
  window.addEventListener('keyup', e => {
    const direction = cameraDirection(e);
    if (direction) cameraKeys.delete(direction);
    if (e.key === 'Shift') cameraFast = false;
    if (!cameraKeys.size && !padKeys.size) stopCameraMovement();
  });
  window.addEventListener('blur', stopCameraMovement);
  document.addEventListener('visibilitychange', () => { if (document.hidden) stopCameraMovement(); });
  window.addEventListener('keydown', (e) => {
    const tag = (e.target && e.target.tagName) || '';
    if (tag === 'INPUT' || tag === 'TEXTAREA') return;
    const ctrl = e.ctrlKey || e.metaKey;
    if (state.freeCamera && !ctrl && !e.altKey) {
      const direction = cameraDirection(e);
      if (direction) { e.preventDefault(); cameraKeys.add(direction); cameraFast = e.shiftKey; startCameraMovement(); return; }
      if (e.key === 'Shift') { cameraFast = true; return; }
      if (e.key === 'Escape') { setFreeCamera(false); return; }
    }
    if (ctrl && e.key.toLowerCase() === 'z') {
      e.preventDefault();
      if (e.shiftKey) doRedo(); else doUndo();
      return;
    }
    if (ctrl && e.key.toLowerCase() === 'y') { e.preventDefault(); doRedo(); return; }
    if (ctrl && e.key.toLowerCase() === 'd') { e.preventDefault(); doDuplicate(); return; }
    if (state.editing) {
      const k = e.key.toLowerCase();
      if (k === 'g' || k === 'р') { setTool('move'); applyToolAt(0, 0); return; }
      if (k === 'r' || k === 'к') { setTool('rotate'); applyToolAt(0, 0); return; }
      if (k === 's' || k === 'ы') { setTool('scale'); applyToolAt(0, 0); return; }
      if (k === 'e' || k === 'у') { setTool('extrude'); applyToolAt(0, 0); return; }
      if (k === 'k' || k === 'л') { setTool('knife'); applyToolAt(0, 0); return; }
      if (k === 'm' || k === 'ь') { setTool('merge'); applyToolAt(0, 0); return; }
      if (k === 'a' || k === 'ф') { state.edit = selectAll(state.edit); refreshOverlay(); state.dirty = true; scheduleRender(); return; }
      if (k === 'o' || k === 'щ') {
        const box = $('#edit-proportional');
        if (box) { box.checked = !box.checked; editStatus(box.checked ? 'Пропорциональная правка включена.' : 'Пропорциональная правка выключена.'); }
        return;
      }
      if (e.key === 'Escape') { endEdit({ apply: false }); return; }
      if (e.key === 'Enter') { endEdit({ apply: true }); return; }
      if (e.key === 'Delete' || e.key === 'Backspace') { e.preventDefault(); return; }
    }
    if (e.key === 'Delete' || e.key === 'Backspace') { e.preventDefault(); doDelete(); return; }
    if (e.key === '1') { setView('front'); scheduleRender(); }
    if (e.key === '3') { setView('side'); scheduleRender(); }
    if (e.key === '7') { setView('top'); scheduleRender(); }
    if (e.key === '0') { resetCamera(); scheduleRender(); }
  });
}

function bindButtons() {
  const flyButton = $('#camera-fly');
  if (flyButton) flyButton.addEventListener('click', () => setFreeCamera(!state.freeCamera));
  const lock = $('#camera-lock');
  if (lock) lock.addEventListener('click', () => {
    if (!state.freeCamera || !state.canvas) return;
    if (document.pointerLockElement === state.canvas) { if (document.exitPointerLock) document.exitPointerLock(); return; }
    if (!state.canvas.requestPointerLock) { say('Захват мыши не поддерживается. Удерживайте кнопку мыши для обзора.', 'warn'); return; }
    try { const request = state.canvas.requestPointerLock(); if (request && request.catch) request.catch(() => say('Не удалось захватить мышь. Используйте перетаскивание.', 'warn')); }
    catch { say('Не удалось захватить мышь. Используйте перетаскивание.', 'warn'); }
  });
  const pad = $('#camera-pad');
  if (pad) {
    pad.addEventListener('pointerdown', e => {
      const button = e.target.closest('[data-fly]');
      if (!button || !state.freeCamera) return;
      e.preventDefault(); padKeys.add(button.dataset.fly); startCameraMovement();
      if (button.setPointerCapture) button.setPointerCapture(e.pointerId);
    });
    const release = e => { const button = e.target.closest('[data-fly]'); if (button) padKeys.delete(button.dataset.fly); if (!cameraKeys.size && !padKeys.size) stopCameraMovement(); };
    pad.addEventListener('pointerup', release); pad.addEventListener('pointercancel', release); pad.addEventListener('lostpointercapture', release);
    pad.addEventListener('click', e => { const button = e.target.closest('[data-fly]'); if (button && state.freeCamera && e.detail === 0) moveCamera(button.dataset.fly); });
  }
  const scaleApply = $('#scale-apply');
  if (scaleApply) scaleApply.addEventListener('click', () => {
    const inputs = ['#scale-x', '#scale-y', '#scale-z'].map(id => $(id));
    const factors = inputs.map(el => Number(el.value));
    applyObjectScale(factors);
  });
  const scaleUp = $('#scale-up'), scaleDown = $('#scale-down');
  if (scaleUp) scaleUp.addEventListener('click', () => applyObjectScale([1.1,1.1,1.1]));
  if (scaleDown) scaleDown.addEventListener('click', () => applyObjectScale([1/1.1,1/1.1,1/1.1]));
  const autoBtn = $('#btn-auto');
  if (autoBtn) autoBtn.addEventListener('click', makeAuto);
  const autoInput = $('#auto-name');
  if (autoInput) autoInput.addEventListener('keydown', (e) => { if (e.key === 'Enter') makeAuto(); });
  $('#btn-lathe').addEventListener('click', makeLathe);
  $('#btn-extrude').addEventListener('click', makeExtrude);
  $('#btn-layer').addEventListener('click', makeLayer);
  $('#btn-undo').addEventListener('click', doUndo);
  $('#btn-redo').addEventListener('click', doRedo);
  $('#btn-duplicate').addEventListener('click', doDuplicate);
  $('#btn-delete').addEventListener('click', doDelete);
  $('#btn-export-obj').addEventListener('click', exportObj);
  $('#btn-export-json').addEventListener('click', exportJson);
  $('#view-front').addEventListener('click', () => { setView('front'); scheduleRender(); });
  $('#view-side').addEventListener('click', () => { setView('side'); scheduleRender(); });
  $('#view-top').addEventListener('click', () => { setView('top'); scheduleRender(); });
  $('#view-reset').addEventListener('click', () => { resetCamera(); scheduleRender(); });
  $('#color-custom').addEventListener('input', (e) => {
    state.color = e.target.value;
    for (const el of $('#color-row').children) el.setAttribute('aria-pressed', 'false');
    const item = state.scene.find((m) => m.id === state.selected);
    if (item) doRecolor();
  });
}

/* ---------- запуск ---------- */

function boot() {
  history.init([]);
  buildShapeButtons();
  buildSwatches();
  bindButtons();
  bindTextureUI();
  bindGapUI();
  bindEditUI();
  bindPointer();
  bindKeys();

  if (!startEngine()) {
    renderList();
    return;
  }
  if (!ensureCanvas()) {
    renderList();
    return;
  }

  resizeCanvas();
  resetCamera();
  renderList();

  new ResizeObserver(() => {
    resizeCanvas();
    state.dirty = true;
    scheduleRender();
  }).observe($('#view').parentElement);

  // Первая сцена: показываем, что редактор живой, а не пустой экран.
  try {
    const item = createShape(state.engine, 'box', { color: COLORS[0], position: [0, 0, 0] });
    state.scene = addItem([], item);
    item.name = 'Куб 1';
    state.selected = item.id;
    history.init(state.scene);
    renderList();
    resetCamera();
  } catch (err) {
    fail(err);
  }

  state.dirty = true;
  scheduleRender();
  say('Готово. Добавьте форму слева или перетащите мышь, чтобы осмотреть сцену.');
}

if (document.readyState === 'loading') {
  document.addEventListener('DOMContentLoaded', boot);
} else {
  boot();
}
