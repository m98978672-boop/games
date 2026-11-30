/* ============================================================
   MESH STUDIO — адаптер к движку RatCore (mesh-studio/engine-adapter.js)

   Мост между редактором и движком. Геометрию создаёт только движок
   (tools.build.*), сцену держит тоже он (build.placeEntity / move.entity),
   а кадр отдаёт look.capture. Редактор не рисует свою 3D-математику:
   он просит движок и показывает результат.

   Почему так: у движка закрытое хранилище мешей, и это правильно — оно не
   даёт подсунуть неподписанную геометрию (RC-101). Поэтому редактор не
   лезет внутрь, а пользуется сценой, камерой и рендером движка.
   ============================================================ */

import { meshFromPayload } from './edit.js';

/* Ответ инструмента: отказ приходит в поле error, а не исключением. */
function unwrap(res, what) {
  if (!res) throw new Error(`${what}: движок не ответил`);
  if (res.ok === false) {
    const code = res.error && res.error.code ? ` (${res.error.code})` : '';
    const msg = (res.error && (res.error.message || res.error.detail)) || 'инструмент вернул отказ';
    throw new Error(`${what}: ${msg}${code}`);
  }
  return res.data;
}

function meshOf(data) {
  if (!data) return null;
  if (data.mesh) return data.mesh;
  if (data.__kind === 'RatCoreMeshHandle' || data.triCount != null) return data;
  return null;
}

function newId() {
  return `m-${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 7)}`;
}

export const SHAPES = [
  { id: 'box', label: 'Куб', args: { kind: 'box', width: 1, height: 1, depth: 1 }, base: 'Куб' },
  { id: 'sphere', label: 'Сфера', args: { kind: 'sphere', radius: 0.6, segments: 16 }, base: 'Сфера' },
  { id: 'cylinder', label: 'Цилиндр', args: { kind: 'cylinder', radius: 0.45, height: 1.4, segments: 16 }, base: 'Цилиндр' },
  { id: 'cone', label: 'Конус', args: { kind: 'cone', radius: 0.6, height: 1.4, segments: 16 }, base: 'Конус' },
  { id: 'torus', label: 'Тор', args: { kind: 'torus', radius: 0.6, tube: 0.18, segments: 24, tubeSegments: 12 }, base: 'Тор' },
  { id: 'plane', label: 'Плоскость', args: { kind: 'plane', width: 2, depth: 2 }, base: 'Плоскость' },
  { id: 'roof', label: 'Крыша', args: { kind: 'roof', width: 1.4, height: 0.7, depth: 1.4 }, base: 'Крыша' },
  // Строительный набор: всё это замкнутые (watertight) тела.
  { id: 'capsule', label: 'Капсула', args: { kind: 'capsule', radius: 0.35, height: 0.8, segments: 16 }, base: 'Капсула' },
  { id: 'tube', label: 'Труба', args: { kind: 'tube', radius: 0.45, height: 1.2, segments: 16 }, base: 'Труба' },
  { id: 'bevelBox', label: 'Куб с фаской', args: { kind: 'bevelBox', width: 1, height: 1, depth: 1, bevel: 0.12 }, base: 'Куб с фаской' },
  { id: 'wedge', label: 'Клин', args: { kind: 'wedge', width: 1.2, height: 0.9, depth: 1.2 }, base: 'Клин' },
  { id: 'pyramid', label: 'Пирамида', args: { kind: 'pyramid', width: 1.2, height: 1.1, depth: 1.2 }, base: 'Пирамида' },
  { id: 'stairs', label: 'Ступени', args: { kind: 'stairs', width: 1.2, height: 1, depth: 1.6, steps: 4 }, base: 'Ступени' },
  { id: 'disc', label: 'Диск', args: { kind: 'disc', radius: 0.6, thickness: 0.16, segments: 24 }, base: 'Диск' },
  { id: 'icosphere', label: 'Икосфера', args: { kind: 'icosphere', radius: 0.6, subdivisions: 1 }, base: 'Икосфера' },
  { id: 'ngon', label: 'Призма', args: { kind: 'ngon', radius: 0.6, height: 1.2, sides: 6 }, base: 'Призма' },
  { id: 'ring', label: 'Кольцо', args: { kind: 'ring', radius: 0.6, thickness: 0.16, segments: 24 }, base: 'Кольцо' },
  { id: 'corner', label: 'Уголок', args: { kind: 'corner', width: 0.6, depth: 0.6, height: 1.4, thickness: 0.12 }, base: 'Уголок' },
  { id: 'arch', label: 'Арка', args: { kind: 'arch', width: 1.4, height: 1.6, depth: 0.3, open: 0.8, rise: 0.7 }, base: 'Арка' },
  { id: 'frame', label: 'Рамка', args: { kind: 'frame', width: 1.4, height: 1.4, depth: 0.18, thickness: 0.18 }, base: 'Рамка' },
  { id: 'ibeam', label: 'Двутавр', args: { kind: 'ibeam', width: 0.7, height: 0.7, depth: 1.6 }, base: 'Двутавр' },
];

/* Создать модель и сразу поставить её в сцену движка.
   Возвращает запись, которую хранит редактор (id, имя, цвет, меш). */
export function createShape(engine, shapeId, opts = {}) {
  const shape = SHAPES.find((s) => s.id === shapeId);
  if (!shape) throw new Error(`Неизвестная форма: ${shapeId}`);
  const build = engine && engine.tools && engine.tools.build;
  if (!build) throw new Error('Движок не загрузился: нет tools.build');

  const color = opts.color || '#8fb8d8';
  const args = { ...shape.args, ...(opts.args || {}), color };

  const started = Date.now();
  const mesh = meshOf(unwrap(build.primitive(args), `Создание «${shape.label}»`));
  if (!mesh) throw new Error(`Создание «${shape.label}»: движок не вернул меш`);
  // Бейдж чёткости: метрика считается движком по закрытым буферам.
  const quality = measureQuality(engine, mesh);

  const pos = opts.position || [0, 0, 0];
  const placed = placeMesh(engine, mesh, pos, opts);
  return {
    id: newId(),
    name: opts.name || shape.label,
    base: shape.base,
    color,
    mesh,
    entityId: placed.id,
    position: [placed.x, placed.y, placed.h],
    yaw: placed.yaw || 0,
    scale: placed.scale || 1,
    triCount: mesh.triCount,
    bounds: mesh.bounds,
    origin: mesh.origin || { auto: false },
    quality,
    op: 'primitive',
    args,
    ms: Date.now() - started,
  };
}

/* Метрика чёткости меша: считается движком (engine.meshDefects), поэтому
   редактор показывает ровно те же цифры, что и тесты. Всё, что не достали,
   остаётся null — врать нулями нельзя. */
export function measureQuality(engine, mesh) {
  if (!engine || !mesh) return null;
  try {
    const d = engine.meshDefects(mesh);
    if (!d) return null;
    return {
      defects: d.defects,
      open: d.open,
      nonManifold: d.nonManifold,
      degen: d.degen,
      uvZero: d.uvZero,
      uvFlip: d.uvFlip,
      normalMismatch: d.normalMismatch,
      tJunctions: d.tJunctions,
      watertight: d.watertight,
      volume: engine.signedVolume ? Number(engine.signedVolume(mesh).toFixed(4)) : null,
      clean: d.watertight && d.defects === 0,
    };
  } catch {
    return null;
  }
}

/* Самосборка: движок строит модель по имени, даже если такого примитива нет.
   Это и есть ответ на «модели сами строят, если чего-то нету». */
export function createAuto(engine, name, opts = {}) {
  const build = engine.tools.build;
  const color = opts.color || '#8fb8d8';
  const mesh = meshOf(unwrap(build.auto({ name, color, ...(opts.args || {}) }), `Самосборка «${name}»`));
  if (!mesh) throw new Error(`Самосборка «${name}»: движок не вернул меш`);
  const placed = placeMesh(engine, mesh, opts.position || [0, 0, 0], opts);
  return {
    id: newId(), name: opts.name || String(name), base: `Авто: ${name}`, color,
    mesh, entityId: placed.id, position: [placed.x, placed.y, placed.h],
    yaw: placed.yaw || 0, scale: placed.scale || 1,
    triCount: mesh.triCount, bounds: mesh.bounds,
    origin: mesh.origin || { auto: true },
    quality: measureQuality(engine, mesh),
    op: 'auto', args: { name, ...(opts.args || {}) },
  };
}

/* Поставить меш в сцену. Рельеф по умолчанию не учитываем: в редакторе
   модели ставятся на ровную плоскость, а не на землю карты. */
export function placeMesh(engine, mesh, position, opts = {}) {
  const build = engine.tools.build;
  const [x, y, h] = position || [0, 0, 0];
  const data = unwrap(build.placeEntity({
    mesh,
    x, y, h,
    yaw: opts.yaw || 0,
    scale: opts.scale || 1,
    allowUnderground: true,
    allowWater: true,
    snapToTerrain: false,
  }), 'Размещение модели');
  return data;
}

/* Тело вращения: профиль [[r, h], …] прокручивается вокруг оси Y. */
export function createLathe(engine, profile, segments, opts = {}) {
  const build = engine.tools.build;
  const color = opts.color || '#8fb8d8';
  const mesh = meshOf(unwrap(build.lathe({ profile, segments, color }), 'Тело вращения'));
  if (!mesh) throw new Error('Тело вращения: движок не вернул меш');
  const placed = placeMesh(engine, mesh, opts.position || [0, 0, 0], opts);
  return {
    id: newId(), name: opts.name || 'Тело вращения', base: 'Тело вращения', color,
    mesh, entityId: placed.id, position: [placed.x, placed.y, placed.h],
    yaw: placed.yaw || 0, scale: placed.scale || 1,
    triCount: mesh.triCount, bounds: mesh.bounds,
    origin: mesh.origin || { auto: false },
    quality: measureQuality(engine, mesh),
    op: 'lathe', args: { profile, segments },
  };
}

/* Экструзия: контур [[x, y], …] выдавливается на высоту. */
export function createExtrude(engine, contour, height, opts = {}) {
  const build = engine.tools.build;
  const color = opts.color || '#8fb8d8';
  const mesh = meshOf(unwrap(build.extrude({ contour, height, color }), 'Экструзия'));
  if (!mesh) throw new Error('Экструзия: движок не вернул меш');
  const quality = measureQuality(engine, mesh);
  const placed = placeMesh(engine, mesh, opts.position || [0, 0, 0], opts);
  return {
    id: newId(), name: opts.name || 'Экструзия', base: 'Экструзия', color,
    mesh, entityId: placed.id, position: [placed.x, placed.y, placed.h],
    yaw: placed.yaw || 0, scale: placed.scale || 1,
    triCount: mesh.triCount, bounds: mesh.bounds,
    origin: mesh.origin || { auto: false },
    quality,
    op: 'extrude', args: { contour, height },
  };
}

/* Воксельный слой: «1x1, 3x3» + размер вокселя. */
export function createLayer(engine, expr, voxelSize, opts = {}) {
  const build = engine.tools.build;
  const color = opts.color || '#8fb8d8';
  const res = unwrap(build.layer({ expr, voxelSize, color }), 'Воксельный слой');
  const mesh = meshOf(res);
  if (!mesh) throw new Error('Воксельный слой: движок не вернул меш');
  const quality = measureQuality(engine, mesh);
  const placed = placeMesh(engine, mesh, opts.position || [0, 0, 0], opts);
  return {
    id: newId(), name: opts.name || 'Слой', base: 'Слой', color,
    mesh, entityId: placed.id, position: [placed.x, placed.y, placed.h],
    yaw: placed.yaw || 0, scale: placed.scale || 1,
    triCount: mesh.triCount, bounds: mesh.bounds,
    origin: mesh.origin || { auto: false },
    quality,
    op: 'layer', args: { expr, voxelSize },
  };
}

/* Сдвинуть модель. Движок обновляет сцену и проверяет высоту. */
export function moveItem(engine, item, pos) {
  const data = unwrap(engine.tools.move.entity({
    id: item.entityId,
    x: pos[0], y: pos[1], h: pos[2],
    allowUnderground: true,
    allowWater: true,
  }), 'Перемещение');
  return { ...item, position: [data.x, data.y, data.h] };
}

/* Сделать модель полупрозрачной нельзя: движок рисует свои поверхности.
   Зато можно сменить цвет при создании заново — этим пользуется редактор. */
export function recolorItem(engine, item, color) {
  const build = engine.tools.build;
  const args = { ...item.args, color };
  const rebuild = {
    primitive: () => build.primitive(args),
    lathe: () => build.lathe(args),
    extrude: () => build.extrude(args),
    layer: () => build.layer(args),
  }[item.op];
  if (!rebuild) return item;
  const mesh = meshOf(unwrap(rebuild(), 'Перекраска'));
  if (!mesh) return item;
  removeItem(engine, item);
  const placed = placeMesh(engine, mesh, item.position, item);
  return { ...item, color, mesh, entityId: placed.id, args };
}

export function removeItem(engine, item) {
  try {
    unwrap(engine.tools.remove.entity({ id: item.entityId }), 'Удаление');
  } catch {
    /* Модель могли уже убрать: редактор не должен падать из-за этого. */
  }
  return item;
}

/* Кадр. Движок рисует сцену программно и отдаёт пиксели — тогда 3D работает
   даже без WebGL, что важно для слабых машин и офлайна. */
export function capture(engine, camera, width, height) {
  engine.tools.look.at({
    x: camera.x, y: camera.y, h: camera.h,
    targetX: camera.targetX, targetY: camera.targetY, targetH: camera.targetH,
    fovDeg: camera.fovDeg || 60,
  });
  const data = unwrap(engine.tools.look.capture({ width, height, includePixels: true }), 'Кадр');
  // Движок переиспользует один и тот же буфер кадра: следующий вызов затрёт
  // пиксели предыдущего. Копируем сразу, иначе сравнение кадров всегда даст
  // «ноль различий», а сохранённый кадр — чужую картинку.
  const pixels = data.pixels ? Uint32Array.from(data.pixels) : null;
  const objectId = data.objectIdBuffer ? Uint32Array.from(data.objectIdBuffer) : null;
  return {
    width: data.width,
    height: data.height,
    pixels,
    objectId,
    tris: data.drawnTris,
    filled: data.nonEmptyRatio,
    backend: data.backend,
  };
}

/* Снимок сцены для сохранения и экспорта. */
export function exportScene(engine, scene, meta = {}) {
  return {
    schema: 'mesh-studio/1',
    app: 'MESH STUDIO',
    engine: 'RatCore',
    created: new Date().toISOString(),
    note: meta.note || '',
    models: scene.map((m) => ({
      name: m.name,
      color: m.color,
      position: m.position,
      yaw: m.yaw || 0,
      scale: m.scale || 1,
      op: m.op,
      args: m.args,
      tris: m.triCount || 0,
    })),
    totals: {
      models: scene.length,
      tris: scene.reduce((sum, m) => sum + (m.triCount || 0), 0),
    },
  };
}

/* ---------- правка меша руками ---------- */

/* Геометрия модели как массивы вершин и треугольников. Берём её только
   официальным путём — bridge.exportMesh: сцена движка закрыта, и лезть в
   хранилище мешей редактор не имеет права (RC-101). Пакет pack:ai-team
   для этого включается при старте движка. */
export function meshData(engine, mesh) {
  const bridge = engine.tools.bridge;
  if (!bridge || !bridge.exportMesh) {
    throw new Error('Нет bridge.exportMesh: правка вершин требует пакета pack:ai-team');
  }
  const data = unwrap(bridge.exportMesh({ mesh, format: 'threejs', name: 'studio-edit' }), 'Геометрия модели');
  return meshFromPayload(data);
}

/* Положить изменённую геометрию назад в движок. build.indexed снова
   прогоняет её через ToolGuard: набор вершин и треугольников — это
   по-прежнему проверенный меш, а не «сырой» массив из браузера. */
export function meshFromArrays(engine, arrays, { color = '#8fb8d8' } = {}) {
  const build = engine.tools.build;
  const res = unwrap(build.indexed({
    positions: arrays.positions,
    indices: arrays.indices,
    color,
  }), 'Сборка изменённого меша');
  const mesh = meshOf(res);
  if (!mesh) throw new Error('Изменённый меш не собрался');
  return mesh;
}

/* Заменить геометрию модели: старую сущность убираем, новую ставим на то
   же место с тем же поворотом и масштабом. Возвращает обновлённую запись
   сцены — её и кладём в историю. */
export function replaceMesh(engine, item, arrays, { color = item.color } = {}) {
  const mesh = meshFromArrays(engine, arrays, { color });
  removeItem(engine, item);
  const placed = placeMesh(engine, mesh, item.position, item);
  return {
    ...item,
    color,
    mesh,
    entityId: placed.id,
    position: [placed.x, placed.y, placed.h],
    triCount: mesh.triCount,
    bounds: mesh.bounds,
    quality: measureQuality(engine, mesh),
    op: 'edited',
    args: { ...(item.args || {}), edited: true },
  };
}

/* Перенести модель: редактор двигает её мышью и стрелками. */
export function placeItem(engine, item, position, { yaw = item.yaw, scale = item.scale } = {}) {
  const data = unwrap(engine.tools.move.entity({
    id: item.entityId,
    x: position[0], y: position[1], h: position[2],
    yaw, scale,
    allowUnderground: true,
    allowWater: true,
  }), 'Перемещение');
  return { ...item, position: [data.x, data.y, data.h], yaw: data.yaw, scale };
}

/* ---------- проекция мира в пиксели ---------- */

/* Редактору нужно знать, где на экране оказалась вершина, чтобы за неё
   можно было взяться мышью. Матрицу рисует движок по своим правилам, и
   повторять её «на глаз» нельзя — расхождение в один знак отправляет
   вершину в противоположный угол. Поэтому та же математика, что в
   software-3d движка (lookAt + перспектива), повторяется здесь один раз и
   проверяется тестом на совпадение с кадром движка. */
export function projectPoint(camera, point, size) {
  const camX = camera.x, camY = camera.h, camZ = -(camera.y);
  const tgX = camera.targetX, tgY = camera.targetH, tgZ = -(camera.targetY);
  const fwd = normalize([tgX - camX, tgY - camY, tgZ - camZ]);
  const right = normalize(cross(fwd, [0, 1, 0]));
  const up = cross(right, fwd);
  const rel = [point[0] - camX, point[1] - camY, -point[2] - camZ];
  const cx = dot(rel, right);
  const cy = dot(rel, up);
  const cz = dot(rel, fwd);
  const f = 1 / Math.tan(((camera.fovDeg || 60) * Math.PI) / 360);
  const aspect = size.width / size.height;
  const halfW = size.width / 2;
  const halfH = size.height / 2;
  return {
    x: halfW + (cx * f / (cz * aspect)) * halfW,
    y: halfH - (cy * f / cz) * halfH,
    depth: cz,
    visible: cz > 0.1,
  };
}

/* Обратная операция: луч из камеры через пиксель. Нужен, чтобы понять,
   какую грань человек ткнул мышью. */
export function rayFromPixel(camera, px, py, size) {
  const camX = camera.x, camY = camera.h, camZ = -(camera.y);
  const fwd = normalize([camera.targetX - camX, camera.targetH - camY, -(camera.targetY) - camZ]);
  const right = normalize(cross(fwd, [0, 1, 0]));
  const up = cross(right, fwd);
  const f = 1 / Math.tan(((camera.fovDeg || 60) * Math.PI) / 360);
  const aspect = size.width / size.height;
  const nx = (px - size.width / 2) / (size.width / 2);
  const ny = -(py - size.height / 2) / (size.height / 2);
  const dir = normalize(add3(fwd, add3(scale3(right, nx * aspect / f), scale3(up, ny / f))));
  return { origin: [camX, camY, camZ], direction: dir };
}

function add3(a, b) { return [a[0] + b[0], a[1] + b[1], a[2] + b[2]]; }
function scale3(a, k) { return [a[0] * k, a[1] * k, a[2] * k]; }
function dot(a, b) { return a[0] * b[0] + a[1] * b[1] + a[2] * b[2]; }
function cross(a, b) { return [a[1] * b[2] - a[2] * b[1], a[2] * b[0] - a[0] * b[2], a[0] * b[1] - a[1] * b[0]]; }
function normalize(a) {
  const l = Math.hypot(a[0], a[1], a[2]) || 1;
  return [a[0] / l, a[1] / l, a[2] / l];
}

export default {
  SHAPES, createShape, createAuto, measureQuality, createLathe, createExtrude, createLayer,
  placeMesh, moveItem, recolorItem, removeItem, capture, exportScene,
  meshData, meshFromArrays, replaceMesh, placeItem, projectPoint, rayFromPixel,
};
