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
    texture: opts.texture || undefined,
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
  if (!rebuild) return replaceMesh(engine, item, meshData(engine, item.mesh), { color });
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
    // Software renderer старой версии считает 0 отсутствующей координатой.
    // Малый сдвиг сохраняет реальное положение камеры при проходе через ноль.
    x: camera.x, y: camera.y || 1e-9, h: camera.h || 1e-9,
    targetX: camera.targetX, targetY: camera.targetY, targetH: camera.targetH || 1e-9,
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

/* ---------- зазор между моделями ----------

   Жалоба «между одной моделью и другой появляется зазор» — на самом деле
   не про отрисовку. Движок ставит геометрию точно, но редактор мерил её
   ЛОКАЛЬНЫМ габаритом меша. Стоило модели дать масштаб или поворот — и
   «поставить вплотную» ставило её по прежнему, немасштабированному
   размеру. Отсюда щель, растущая вместе с масштабом.

   Поэтому все расстояния ниже считаются по МИРОВЫМ габаритам: вершина
   умножена на масштаб, повёрнута на yaw и сдвинута в позицию модели.
   Габарит по осям X/Y/Z мира, а не по осям меша. */

/* Мировые вершины модели — ровно так, как их видит рендерер движка
   (software-3d.js): сначала масштаб, потом поворот, потом позиция. */
export function worldVertices(item, arrays = null) {
  if (!item) return [];
  const positions = arrays ? arrays.positions : item.arraysSlice && item.arraysSlice.positions;
  if (!positions) return [];
  const s = item.scale || 1;
  const yaw = ((item.yaw || 0) * Math.PI) / 180;
  const cosY = Math.cos(yaw);
  const sinY = Math.sin(yaw);
  const [x, y, h] = item.position || [0, 0, 0];
  const out = new Array(positions.length / 3);
  for (let i = 0; i < positions.length / 3; i++) {
    const lx = positions[i * 3] * s;
    const ly = positions[i * 3 + 1] * s;
    const lz = positions[i * 3 + 2] * s;
    out[i] = [x + lx * cosY - lz * sinY, y + ly, h + lx * sinY + lz * cosY];
  }
  return out;
}

/* Мировой габарит по массивам вершин (или по локальному габариту, если
   массивов под рукой нет — тогда масштаб и поворот учитываются по
   восьми углам габарита, этого достаточно для коробки). */
export function worldBounds(item, arrays = null) {
  const verts = arrays ? worldVertices(item, arrays) : null;
  if (verts && verts.length) {
    let minX = Infinity, minY = Infinity, minZ = Infinity;
    let maxX = -Infinity, maxY = -Infinity, maxZ = -Infinity;
    for (const [x, y, z] of verts) {
      if (x < minX) minX = x; if (x > maxX) maxX = x;
      if (y < minY) minY = y; if (y > maxY) maxY = y;
      if (z < minZ) minZ = z; if (z > maxZ) maxZ = z;
    }
    return { minX, minY, minZ, maxX, maxY, maxZ };
  }
  const b = item.bounds || { minX: 0, minY: 0, minZ: 0, maxX: 0, maxY: 0, maxZ: 0 };
  const s = item.scale || 1;
  const yaw = ((item.yaw || 0) * Math.PI) / 180;
  const cosY = Math.cos(yaw);
  const sinY = Math.sin(yaw);
  const [px, py, ph] = item.position || [0, 0, 0];
  let minX = Infinity, minY = Infinity, minZ = Infinity;
  let maxX = -Infinity, maxY = -Infinity, maxZ = -Infinity;
  for (const cx of [b.minX, b.maxX]) {
    for (const cy of [b.minY, b.maxY]) {
      for (const cz of [b.minZ, b.maxZ]) {
        const lx = cx * s, ly = cy * s, lz = cz * s;
        const wx = px + lx * cosY - lz * sinY;
        const wz = ph + lx * sinY + lz * cosY;
        const wy = py + ly;
        if (wx < minX) minX = wx; if (wx > maxX) maxX = wx;
        if (wy < minY) minY = wy; if (wy > maxY) maxY = wy;
        if (wz < minZ) minZ = wz; if (wz > maxZ) maxZ = wz;
      }
    }
  }
  return { minX, minY, minZ, maxX, maxY, maxZ };
}

export function boundsSize(bounds) {
  if (!bounds) return { x: 0, y: 0, z: 0 };
  return {
    x: bounds.maxX - bounds.minX,
    y: bounds.maxY - bounds.minY,
    z: bounds.maxZ - bounds.minZ,
  };
}

/* Зазор между двумя моделями вдоль оси 'x' (мировое X) или 'y' (мировое Z —
   в редакторе ось «в глубину» называется y). Отрицательное число означает
   наложение: модели стоят друг в друге. */
export function gapBetween(a, b, axis = 'x', arraysA = null, arraysB = null) {
  const A = worldBounds(a, arraysA);
  const B = worldBounds(b, arraysB);
  if (axis === 'y') {
    // Кто левее по глубине — тот и берётся первым; знак не важен для зазора.
    return Math.max(B.minZ - A.maxZ, A.minZ - B.maxZ);
  }
  return Math.max(B.minX - A.maxX, A.minX - B.maxX);
}

/* Какими сторонами две модели смотрят друг на друга. Нужно, чтобы понимать,
   куда двигать при прилипании, и чтобы показать человеку «стык здесь». */
export function touchSides(a, b) {
  const A = worldBounds(a);
  const B = worldBounds(b);
  const dx = (B.minX + B.maxX) / 2 - (A.minX + A.maxX) / 2;
  const dz = (B.minZ + B.maxZ) / 2 - (A.minZ + A.maxZ) / 2;
  if (Math.abs(dx) >= Math.abs(dz)) {
    return dx >= 0 ? { axis: 'x', a: 'maxX', b: 'minX' } : { axis: 'x', a: 'minX', b: 'maxX' };
  }
  return dz >= 0 ? { axis: 'y', a: 'maxZ', b: 'minZ' } : { axis: 'y', a: 'minZ', b: 'maxZ' };
}

/* Движение модели в сцене движка: позиция плюс поворот и масштаб.
   Используется и прилипанием, и обычным перетаскиванием. */
function moveTo(engine, item, position) {
  if (!engine || !engine.tools || !engine.tools.move) {
    return { ...item, position };
  }
  const res = engine.tools.move.entity({
    id: item.entityId,
    x: position[0], y: position[1], h: position[2],
    yaw: item.yaw || 0,
    scale: item.scale || 1,
    allowUnderground: true,
    allowWater: true,
  });
  if (!res || res.ok === false) {
    // Сцена движка может не знать про модель (например, после отмены) —
    // тогда позиция всё равно обновляется, иначе прилипание «не сработает».
    return { ...item, position };
  }
  return item;
}

/* Поставить вторую модель вплотную к первой по выбранной оси.
   Первая не двигается: человек выбрал её как опору, и дёргать её —
   значит потерять всю сцену из-за одного щелчка. */
export function snapTogether(engine, a, b, axis = 'x') {
  const A = worldBounds(a);
  const B = worldBounds(b);
  const pos = (b.position || [0, 0, 0]).slice();
  if (axis === 'y') {
    const toRight = (B.minZ + B.maxZ) / 2 >= (A.minZ + A.maxZ) / 2;
    const shift = toRight ? A.maxZ - B.minZ : A.minZ - B.maxZ;
    pos[2] += shift;
  } else {
    const toRight = (B.minX + B.maxX) / 2 >= (A.minX + A.maxX) / 2;
    const shift = toRight ? A.maxX - B.minX : A.minX - B.maxX;
    pos[0] += shift;
  }
  const moved = moveTo(engine, b, pos);
  return { a, b: { ...moved, position: pos } };
}

/* Прилипание цепочкой: каждая следующая деталь ставится вплотную к
   предыдущей. Порядок сохраняется — детали не перепрыгивают друг друга. */
export function snapAll(engine, items, axis = 'x') {
  const out = items.slice();
  for (let i = 1; i < out.length; i++) {
    const pair = snapTogether(engine, out[i - 1], out[i], axis);
    out[i - 1] = pair.a;
    out[i] = pair.b;
  }
  return out;
}

/* Убрать щель между деталями сборки: если модели стоят почти вплотную
   (щель меньше tolerance), они притягиваются. Большие расстояния не
   трогаются — иначе «прилипание» склеит всю сцену в одну точку. */
export function closeGaps(engine, items, { axis = 'x', tolerance = 0.25 } = {}) {
  const out = items.slice();
  for (let i = 1; i < out.length; i++) {
    const gap = gapBetween(out[i - 1], out[i], axis);
    if (gap > 0 && gap <= tolerance) {
      const pair = snapTogether(engine, out[i - 1], out[i], axis);
      out[i - 1] = pair.a;
      out[i] = pair.b;
    }
  }
  return out;
}

/* ---------- текстуры ----------

   Движок умеет генерировать процедурные текстуры (build.texGenerate) и
   отдавать их наружу копией (bridge.exportTexture), но рендерер редактора
   рисовал плоским цветом модели. Здесь текстура превращается в цвет
   КАЖДОГО треугольника по его UV — это и есть «текстура на модели» без
   WebGL: та же математика, что у движка, только в пикселях редактора. */

/* Готовая палитра: вид рисунка и два цвета. Названия — по-русски, потому
   что выбирать их будет человек, а не программа. */
export const TEXTURES = [
  { id: 'bricks', label: 'Кирпич', base: '#9a5b45', accent: '#d8c3a5' },
  { id: 'panels', label: 'Панели', base: '#6f7d8c', accent: '#c3ccd6' },
  { id: 'wood', label: 'Дерево', base: '#8a5f38', accent: '#c99a63' },
  { id: 'metal', label: 'Металл', base: '#7f8b96', accent: '#b9c4cf' },
  { id: 'grass', label: 'Трава', base: '#4d6b3a', accent: '#7fa05a' },
  { id: 'asphalt', label: 'Асфальт', base: '#3f4247', accent: '#6b7076' },
  { id: 'water', label: 'Вода', base: '#2f6f8f', accent: '#6fb6d0' },
  { id: 'noise', label: 'Шум', base: '#5a666f', accent: '#a8b4bd' },
];

/* Сгенерировать текстуру движком и вернуть её в удобном для редактора
   виде. Движок держит текстуру в своём хранилище, а наружу отдаёт копию —
   поэтому дальше работаем с копией пикселей, а не с хэндлом. */
export function generateTexture(engine, { kind = 'bricks', size = 32, seed = 1337 } = {}) {
  const preset = TEXTURES.find((t) => t.id === kind) || TEXTURES[0];
  const build = engine.tools.build;
  if (!build.texGenerate) throw new Error('Движок не умеет текстуры: нет build.texGenerate');
  const made = unwrap(build.texGenerate({
    kind,
    width: size,
    height: size,
    baseColor: preset.base,
    accentColor: preset.accent,
    seed,
  }), 'Текстура');
  const copy = unwrap(engine.tools.bridge.exportTexture({ texture: made }), 'Копия текстуры');
  return {
    id: preset.id,
    label: preset.label,
    width: copy.width,
    height: copy.height,
    // Пиксели в RGBA плоским массивом — ровно то, что нужно для выборки по UV.
    pixels: copy.pixels,
    textureId: made.id,
    // Запечатанный хэндл: по нему рендерер движка сам возьмёт пиксели
    // текстуры и наложит рисунок. Наружу он не «сырой» — это печать.
    handle: made,
  };
}

/* Выборка цвета текстуры по UV. UV движок кладёт в 0..1; повторяем
   рисунок за краем, чтобы швы не давали чёрных полос. */
export function sampleTexture(tex, u, v) {
  if (!tex || !tex.pixels) return null;
  const w = tex.width;
  const h = tex.height;
  let x = Math.floor((u - Math.floor(u)) * w);
  let y = Math.floor((v - Math.floor(v)) * h);
  if (x < 0) x += w;
  if (y < 0) y += h;
  const at = (Math.min(h - 1, y) * w + Math.min(w - 1, x)) * 4;
  return [tex.pixels[at], tex.pixels[at + 1], tex.pixels[at + 2]];
}

/* UV треугольника: движок отдаёт их на вершину, а нам нужен цвет грани.
   Берём среднюю точку треугольника — так на грани видно не «один пиксель
   текстуры», а её характер (кирпич остаётся кирпичом, доска — доской). */
export function triangleColor(tex, uvs, indices, tri, fallback = [143, 184, 216]) {
  if (!uvs || !tex) return fallback;
  const t = tri * 3;
  const i0 = indices[t], i1 = indices[t + 1], i2 = indices[t + 2];
  const u = (uvs[i0 * 2] + uvs[i1 * 2] + uvs[i2 * 2]) / 3;
  const v = (uvs[i0 * 2 + 1] + uvs[i1 * 2 + 1] + uvs[i2 * 2 + 1]) / 3;
  return sampleTexture(tex, u, v) || fallback;
}

/* UV модели — тем же официальным путём, что и геометрия: через мост,
   потому что буферы меша закрыты (RC-101). */
export function meshUVs(engine, mesh) {
  if (!engine || !engine.tools || !engine.tools.bridge || !engine.tools.bridge.exportMesh) return null;
  try {
    const data = unwrap(engine.tools.bridge.exportMesh({ mesh, format: 'threejs' }), 'UV модели');
    const uvs = data.payload && data.payload.uvs;
    return uvs ? Float32Array.from(uvs) : null;
  } catch {
    return null;
  }
}

/* Упаковать цвет в то же 32-битное число, что ждёт движок:
   ABGR (альфа в старшем байте). Разбирать обратно умеет unpackRGBA. */
export function packColor([r, g, b], a = 255) {
  return (((a & 255) << 24) | ((b & 255) << 16) | ((g & 255) << 8) | (r & 255)) >>> 0;
}

/* Запечь текстуру в модель: каждому треугольнику — цвет из текстуры по его
   UV. Дальше геометрия возвращается в движок через build.indexed с цветами
   вершин, поэтому текстуру видит и рендерер движка, и предпросмотр редактора,
   и экспорт. Хранить «материал рядом с мешем» не нужно — модель остаётся
   самодостаточной.

   Сглаживание: на границе двух граней берётся средний цвет, иначе на
   модели видна мозаика из кусочков текстуры. */
export function bakeTexture(engine, item, texture, { arrays = null, soften = true } = {}) {
  const meshArrays = arrays || meshData(engine, item.mesh);
  const uvs = meshUVs(engine, item.mesh);
  if (!uvs) throw new Error('У меша нет UV: текстуру не к чему привязать');
  const { positions, indices } = meshArrays;
  const vertCount = positions.length / 3;
  const triCount = Math.floor(indices.length / 3);
  const colors = new Uint32Array(vertCount);
  const triColors = new Array(triCount);
  for (let t = 0; t < triCount; t++) {
    triColors[t] = triangleColor(texture, uvs, indices, t);
  }
  // Собираем цвет вершины из граней, которые её делят.
  const sum = new Float64Array(vertCount * 3);
  const hits = new Uint32Array(vertCount);
  // Первая грань, которой принадлежит вершина: нужна для гранёного вида,
  // когда каждая вершина красится цветом своей грани, а не общей средней.
  const firstTri = new Int32Array(vertCount).fill(-1);
  for (let t = 0; t < triCount; t++) {
    const c = triColors[t];
    for (let k = 0; k < 3; k++) {
      const v = indices[t * 3 + k];
      if (firstTri[v] < 0) firstTri[v] = t;
      sum[v * 3] += c[0];
      sum[v * 3 + 1] += c[1];
      sum[v * 3 + 2] += c[2];
      hits[v] += 1;
    }
  }
  for (let v = 0; v < vertCount; v++) {
    const n = hits[v] || 1;
    let rgb = [sum[v * 3] / n, sum[v * 3 + 1] / n, sum[v * 3 + 2] / n];
    if (!soften && firstTri[v] >= 0) {
      // Без сглаживания: цвет своей грани, гранёный вид. Раньше здесь
      // брался triColors[0], то есть вся модель красилась цветом первой
      // грани — вместо мозаики получался ровный тон.
      rgb = triColors[firstTri[v]];
    }
    colors[v] = packColor(rgb.map((x) => Math.max(0, Math.min(255, Math.round(x)))));
  }
  const bake = unwrap(engine.tools.build.indexed({
    positions: Array.from(positions),
    indices: Array.from(indices),
    colors: Array.from(colors),
    color: item.color,
  }), 'Запекание текстуры');
  const mesh = meshOf(bake);
  if (!mesh) throw new Error('Запекание текстуры: движок не вернул меш');
  return { mesh, colors, triColors, texture };
}

/* Заменить геометрию модели запечённой текстурой, сохранив место в сцене. */
export function applyTexture(engine, item, texture, { arrays = null, soften = true } = {}) {
  const baked = bakeTexture(engine, item, texture, { arrays, soften });
  removeItem(engine, item);
  // Текстуру привязываем к сущности: движок нарисует рисунок сам, по UV.
  // Запечённые цвета вершин остаются запасным путём для предпросмотра и
  // экспорта — модель самодостаточна и без текстуры.
  const placed = placeMesh(engine, baked.mesh, item.position, {
    ...item,
    texture: texture.handle || null,
  });
  return {
    ...item,
    mesh: baked.mesh,
    entityId: placed.id,
    position: [placed.x, placed.y, placed.h],
    triCount: baked.mesh.triCount,
    bounds: baked.mesh.bounds,
    texture: { id: texture.id, label: texture.label, width: texture.width, height: texture.height },
    colors: baked.colors,
    op: 'texture',
    args: { ...(item.args || {}), texture: texture.id, soften },
    quality: measureQuality(engine, baked.mesh),
  };
}

/* Цвет каждого треугольника модели — для предпросмотра и для миниатюры
   текстуры в палитре. Один и тот же путь, что и у запекания. */
export function triangleColors(engine, item, texture) {
  const arrays = meshData(engine, item.mesh);
  const uvs = meshUVs(engine, item.mesh);
  const triCount = Math.floor(arrays.indices.length / 3);
  const out = new Array(triCount);
  for (let t = 0; t < triCount; t++) {
    out[t] = triangleColor(texture, uvs, arrays.indices, t);
  }
  return out;
}

/* ---------- выгрузка в OBJ ----------

   Раньше «Экспорт OBJ» писал в файл .obj одни комментарии с рецептом —
   ни один просмотрщик такой файл не откроет. Теперь, когда мост отдаёт
   UV, собираем настоящий OBJ: мировые вершины, текстурные координаты,
   нормали и грани. Масштаб и поворот запекаются в координаты, чтобы файл
   открывался там же, где модель стояла в редакторе. */

/* Число в формате OBJ: без экспоненты, без хвостовых нулей, с точкой. */
function num(x, digits = 6) {
  if (!Number.isFinite(x)) return '0';
  const v = Math.abs(x) < 1e-12 ? 0 : x;
  return v.toFixed(digits).replace(/\.?0+$/, '') || '0';
}

/* Нормаль грани из мировых координат — считаем сами: так OBJ не зависит
   от того, положил ли движок нормали в буфер. */
function faceNormal(a, b, c) {
  const ux = b[0] - a[0], uy = b[1] - a[1], uz = b[2] - a[2];
  const vx = c[0] - a[0], vy = c[1] - a[1], vz = c[2] - a[2];
  const n = [uy * vz - uz * vy, uz * vx - ux * vz, ux * vy - uy * vx];
  const len = Math.hypot(n[0], n[1], n[2]);
  return len < 1e-12 ? [0, 1, 0] : [n[0] / len, n[1] / len, n[2] / len];
}

export function exportOBJ(engine, scene, { name = 'mesh-studio-scene' } = {}) {
  const lines = [
    '# MESH STUDIO — настоящий OBJ (вершины, UV, нормали, грани)',
    `# моделей: ${scene.length}`,
    `o ${name}`,
  ];
  // Индексы в OBJ сквозные по всему файлу и начинаются с единицы.
  let vBase = 1;
  let vtBase = 1;
  let vnBase = 1;
  let tris = 0;
  let withUV = 0;

  for (const item of scene) {
    const arrays = meshData(engine, item.mesh);
    const uvs = meshUVs(engine, item.mesh);
    const world = worldVertices(item, arrays);
    lines.push(`g ${String(item.name || 'model').replace(/\s+/g, '_')}`);
    for (const w of world) lines.push(`v ${num(w[0])} ${num(w[1])} ${num(w[2])}`);

    const vertCount = world.length;
    if (uvs && uvs.length >= vertCount * 2) {
      for (let i = 0; i < vertCount; i++) lines.push(`vt ${num(uvs[i * 2])} ${num(uvs[i * 2 + 1])}`);
      withUV++;
    }

    // По нормали на грань: у куба грань плоская, у цилиндра — тоже честно.
    const triCount = Math.floor(arrays.indices.length / 3);
    const normals = [];
    for (let t = 0; t < triCount; t++) {
      const i0 = arrays.indices[t * 3];
      const i1 = arrays.indices[t * 3 + 1];
      const i2 = arrays.indices[t * 3 + 2];
      normals.push(faceNormal(world[i0], world[i1], world[i2]));
    }
    for (const n of normals) lines.push(`vn ${num(n[0])} ${num(n[1])} ${num(n[2])}`);

    const hasUV = uvs && uvs.length >= vertCount * 2;
    for (let t = 0; t < triCount; t++) {
      const parts = [];
      for (let k = 0; k < 3; k++) {
        const v = vBase + arrays.indices[t * 3 + k];
        const vn = vnBase + t;
        parts.push(hasUV ? `${v}/${vtBase + arrays.indices[t * 3 + k]}/${vn}` : `${v}//${vn}`);
      }
      lines.push(`f ${parts.join(' ')}`);
      tris++;
    }

    vBase += vertCount;
    if (hasUV) vtBase += vertCount;
    vnBase += triCount;
  }

  return {
    text: `${lines.join('\n')}\n`,
    models: scene.length,
    vertices: vBase - 1,
    tris,
    textured: withUV,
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
  worldVertices, worldBounds, boundsSize, gapBetween, touchSides,
  snapTogether, snapAll, closeGaps,
  TEXTURES, generateTexture, sampleTexture, triangleColor, meshUVs,
  packColor, bakeTexture, applyTexture, triangleColors, exportOBJ,
};
