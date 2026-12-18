#!/usr/bin/env node
/* Правка формы руками (mesh-studio/tests/edit.mjs)

   Проверяем ядро правки и сессию без браузера: геометрию тянут числа,
   поэтому всё считается в Node. Главное — не «функция не упала», а что
   правка не рвёт тело: площадь и объём остаются теми же, грани не
   пропадают, повторный вызов не удваивает смещение.

   Запуск: node mesh-studio/tests/edit.mjs                              */
import {
  meshFromPayload, payloadFromMesh, triangleCount, pickTriangle, nearestVertex,
  moveVertices, rotateVertices, scaleVertices, extrudeFace, knifeCut,
  mergeByDistance, proportionalMove, allVertices, editStats,
  bestFitNormal, rotationAxis,
} from '../edit.js';
import {
  createSession, resetSession, selectVertex, selectFace, selectAll, activeVerts,
  clearSelection, dragTransform, pixelToWorld, applyKnife, applyMerge,
  selectionInfo, knifePlane, subdivideForClay,
} from '../session.js';

let passed = 0;
let failed = 0;
function check(name, ok, detail = '') {
  if (ok) { passed++; console.log('  ✓', name); }
  else { failed++; console.log('  ✗', name, detail); }
}

/* Куб: 8 вершин, 12 граней, обход наружу. */
const CUBE = {
  positions: [
    -0.5, -0.5, -0.5, 0.5, -0.5, -0.5, 0.5, 0.5, -0.5, -0.5, 0.5, -0.5,
    -0.5, -0.5, 0.5, 0.5, -0.5, 0.5, 0.5, 0.5, 0.5, -0.5, 0.5, 0.5,
  ],
  indices: [
    0, 2, 1, 0, 3, 2, 4, 5, 6, 4, 6, 7,
    0, 1, 5, 0, 5, 4, 1, 2, 6, 1, 6, 5,
    2, 3, 7, 2, 7, 6, 3, 0, 4, 3, 4, 7,
  ],
};

function area(mesh) {
  const { positions: P, indices: I } = mesh;
  let sum = 0;
  for (let t = 0; t < I.length; t += 3) {
    const a = [P[I[t] * 3], P[I[t] * 3 + 1], P[I[t] * 3 + 2]];
    const b = [P[I[t + 1] * 3], P[I[t + 1] * 3 + 1], P[I[t + 1] * 3 + 2]];
    const c = [P[I[t + 2] * 3], P[I[t + 2] * 3 + 1], P[I[t + 2] * 3 + 2]];
    const u = [b[0] - a[0], b[1] - a[1], b[2] - a[2]];
    const v = [c[0] - a[0], c[1] - a[1], c[2] - a[2]];
    sum += 0.5 * Math.hypot(
      u[1] * v[2] - u[2] * v[1],
      u[2] * v[0] - u[0] * v[2],
      u[0] * v[1] - u[1] * v[0],
    );
  }
  return sum;
}

function volume(mesh) {
  const { positions: P, indices: I } = mesh;
  let vol = 0;
  for (let t = 0; t < I.length; t += 3) {
    const [i, j, k] = [I[t], I[t + 1], I[t + 2]];
    const [x1, y1, z1] = [P[i * 3], P[i * 3 + 1], P[i * 3 + 2]];
    const [x2, y2, z2] = [P[j * 3], P[j * 3 + 1], P[j * 3 + 2]];
    const [x3, y3, z3] = [P[k * 3], P[k * 3 + 1], P[k * 3 + 2]];
    vol += (x1 * (y2 * z3 - y3 * z2) - y1 * (x2 * z3 - x3 * z2) + z1 * (x2 * y3 - x3 * y2)) / 6;
  }
  return vol;
}

console.log('Ввод и вывод геометрии');
{
  const payload = { positions: CUBE.positions.slice(), index: CUBE.indices.slice() };
  const mesh = meshFromPayload(payload);
  check('формат моста движка читается (поле index)', triangleCount(mesh) === 12, String(triangleCount(mesh)));
  check('вершины на месте', mesh.positions.length / 3 === 8, String(mesh.positions.length / 3));
  const alt = meshFromPayload({ payload: { positions: CUBE.positions, indices: CUBE.indices } });
  check('формат с indices тоже читается', triangleCount(alt) === 12);
  // Неиндексированный меш: вершины по три на треугольник.
  const flat = meshFromPayload({ positions: CUBE.positions.slice(0, 9) });
  check('неиндексированный меш получает индексы', triangleCount(flat) === 1, String(triangleCount(flat)));
  let threw = false;
  try { meshFromPayload({ positions: [0, 0, 0] }); } catch { threw = true; }
  check('битые вершины отвергаются', threw);
  let threwIdx = false;
  try { meshFromPayload({ positions: CUBE.positions, indices: [0, 1] }); } catch { threwIdx = true; }
  check('обрезанные треугольники отвергаются', threwIdx);
  const back = payloadFromMesh(mesh, { color: '#336699' });
  check('обратно в движок уходит index', Array.isArray(back.index) && back.index.length === 36);
}

console.log('Выбор мышью');
{
  const hit = pickTriangle(CUBE.positions, CUBE.indices, [0, 0.5, -3], [0, 0, 1]);
  check('луч попал в грань', hit.triangle >= 0, String(hit.triangle));
  const miss = pickTriangle(CUBE.positions, CUBE.indices, [5, 5, -3], [0, 0, 1]);
  check('луч мимо — грани нет', miss.triangle < 0);
  const near = nearestVertex(CUBE.positions, [0.45, 0.5, 0.45]);
  check('ближайшая вершина найдена', near.index === 6, String(near.index));
  check('расстояние посчитано', Math.abs(near.distance - 0.0707) < 1e-3, String(near.distance));
}

console.log('G — двигать вершины');
{
  const moved = moveVertices(CUBE, [6], [0, 0.5, 0]);
  check('вершина сдвинулась', Math.abs(moved.positions[19] - 1) < 1e-9, String(moved.positions[19]));
  check('остальные вершины не тронуты', moved.positions[0] === CUBE.positions[0]);
  check('исходный меш не изменился', CUBE.positions[19] === 0.5);
  check('треугольники не появились', triangleCount(moved) === 12);
  const all = moveVertices(CUBE, allVertices(CUBE), [0, 1, 0]);
  check('смещение всех вершин — перенос тела', area(all) === area(CUBE));
}

console.log('R — крутить');
{
  const rot = rotateVertices(CUBE, allVertices(CUBE), Math.PI / 2, [0, 1, 0]);
  check('поворот на 90° переставил оси', Math.abs(rot.positions[0] + 0.5) < 1e-9 && Math.abs(rot.positions[2] - 0.5) < 1e-9,
    `${rot.positions[0]},${rot.positions[2]}`);
  check('объём не изменился', Math.abs(volume(rot) - volume(CUBE)) < 1e-9);
  check('площадь не изменилась', Math.abs(area(rot) - area(CUBE)) < 1e-9);

  // Плоский лист: нормаль должна совпасть с нормалью листа, иначе «R»
  // выворачивает его ребром.
  const sheet = { positions: [0, 0, 0, 1, 0, 0, 0, 0, 1], indices: [0, 1, 2] };
  const n = bestFitNormal(sheet.positions, [0, 1, 2]);
  check('нормаль листа — вертикальная', Math.abs(Math.abs(n[1]) - 1) < 1e-6, n.join(','));
  const ax = rotationAxis(sheet.positions, [0, 1, 2]);
  check('у листа поворот идёт в его плоскости', ax.flat === true);
  const spun = rotateVertices(sheet, [0, 1, 2], 0.4, ax.axis);
  check('поворот листа сохранил площадь', Math.abs(area(spun) - 0.5) < 1e-9, String(area(spun)));
}

console.log('S — масштаб');
{
  const scaled = scaleVertices(CUBE, allVertices(CUBE), 2);
  check('масштаб ×2 удвоил габарит', Math.abs(editStats(scaled).bounds.maxX - 1) < 1e-9);
  check('объём вырос в 8 раз', Math.abs(volume(scaled) / volume(CUBE) - 8) < 1e-6);
}

console.log('E — выдавить грань');
{
  const res = extrudeFace(CUBE, 0, 0.5);
  check('появились три вершины сверху', res.top.length === 3 && res.mesh.positions.length / 3 === 11);
  check('добавилось шесть боковых треугольников', triangleCount(res.mesh) === 18, String(triangleCount(res.mesh)));
  check('нормаль верхней грани наружу', res.normal[2] === -1, res.normal.join(','));
  check('объём вырос на призму', volume(res.mesh) > volume(CUBE), `${volume(CUBE)} → ${volume(res.mesh)}`);
  check('исходный меш не тронут', triangleCount(CUBE) === 12);
}

console.log('K — нож');
{
  const tri = { positions: [0, 0, 0, 1, 0, 0, 0, 0, 1], indices: [0, 1, 2] };
  const cut = knifeCut(tri, { normal: [1, 0, 0], offset: 0.5 });
  check('плоскость разрезала грань', cut.cuts === 2, String(cut.cuts));
  check('кусков стало больше', triangleCount(cut.mesh) === 3, String(triangleCount(cut.mesh)));
  check('площадь сохранилась', Math.abs(area(cut.mesh) - 0.5) < 1e-9, String(area(cut.mesh)));
  check('новые вершины лежат на плоскости',
    cut.newVerts.every((v) => Math.abs(cut.mesh.positions[v * 3] - 0.5) < 1e-6),
    cut.newVerts.join(','));
  const none = knifeCut(tri, { normal: [0, 1, 0], offset: 0 });
  check('плоскость мимо — грань целая', none.cuts === 0 && triangleCount(none.mesh) === 1);

  const cube = knifeCut(CUBE, { normal: [0, 1, 0], offset: 0 });
  check('куб разрезан по середине', cube.cuts > 0, String(cube.cuts));
  check('объём куба сохранился', Math.abs(volume(cube.mesh) - volume(CUBE)) < 1e-9,
    `${volume(CUBE).toFixed(4)} → ${volume(cube.mesh).toFixed(4)}`);
  check('наружу не появилось лишних дырок', area(cube.mesh) >= area(CUBE) - 1e-9);
}

console.log('M — склеить вершины');
{
  const split = { positions: [0, 0, 0, 1, 0, 0, 0, 1, 0, 1, 0, 0], indices: [0, 1, 2, 1, 2, 3] };
  const res = mergeByDistance(split, 1e-4);
  check('дубликат склеен', res.merged === 1, String(res.merged));
  check('вырожденная грань выброшена', res.removed === 1 && triangleCount(res.mesh) === 1);
  const same = mergeByDistance(CUBE, 1e-4);
  check('на чистом кубе склеивать нечего', same.merged === 0 && same.removed === 0);
}

console.log('O — пропорциональная правка');
{
  const res = proportionalMove(CUBE, 6, [0, 0.5, 0], 1.4);
  check('соседи подхватились', res.affected > 0, String(res.affected));
  check('сама вершина сдвинулась полностью', Math.abs(res.mesh.positions[19] - 1) < 1e-9, String(res.mesh.positions[19]));
  const far = proportionalMove(CUBE, 6, [0, 1, 0], 0.1);
  check('за радиусом вершины не двигаются', far.affected === 0);
}

console.log('Сессия: жест не удваивает смещение');
{
  let s = createSession(CUBE);
  s = selectVertex(s, 6);
  const one = dragTransform(s, { kind: 'move', dx: 10, perPixel: 0.01, axisRight: [1, 0, 0] });
  const two = dragTransform(one, { kind: 'move', dx: 10, perPixel: 0.01, axisRight: [1, 0, 0] });
  check('тот же жест — тот же результат', one.arrays.positions[18] === two.arrays.positions[18]);
  check('смещение посчитано один раз', Math.abs(one.arrays.positions[18] - 0.6) < 1e-9, String(one.arrays.positions[18]));
  const rotated = dragTransform(selectAll(s), { kind: 'rotate', dx: 40, viewAxis: [0, 0, 1] });
  const rotated2 = dragTransform(rotated, { kind: 'rotate', dx: 40, viewAxis: [0, 0, 1] });
  check('поворот тоже от base', rotated.arrays.positions[0] === rotated2.arrays.positions[0]);
  const scaled = dragTransform(selectAll(s), { kind: 'scale', dx: 40 });
  check('масштаб от base', scaled.arrays.positions[0] !== s.base.positions[0]);

  // Shift по уже выделенной вершине снимает её, по новой — добавляет.
  s = selectVertex(s, 6);
  s = selectVertex(s, 7, { add: true });
  check('выделение из двух вершин', s.verts.length === 2 && activeVerts(s).length === 2);
  s = selectVertex(s, 7, { add: true });
  check('повторный Shift снимает вершину', s.verts.length === 1, String(s.verts.length));
  const cleared = clearSelection(s);
  check('снятие выделения', cleared.verts.length === 0);
}

console.log('Сессия: нож, склейка, откат');
{
  let s = selectAll(createSession(CUBE));
  const knife = applyKnife(s, { point: [0, 0, 0], viewDirection: [0, 0, 1] });
  check('нож выбрал плоскость по взгляду', knife.plane.normal[2] === 1, knife.plane.normal.join(','));
  check('нож сделал разрезы', knife.cuts > 0, String(knife.cuts));
  check('после ножа выделены новые вершины', knife.session.verts.length > 0);

  const merged = applyMerge(selectAll(createSession(CUBE)), 1e-4);
  check('склейка на чистом кубе ничего не ломает', merged.session.arrays.indices.length === 36);

  const dirty = dragTransform(selectVertex(createSession(CUBE), 6), { kind: 'move', dx: 20, perPixel: 0.01, axisRight: [1, 0, 0] });
  check('правка помечена как изменённая', dirty.touched === true);
  const back = resetSession(dirty);
  check('сброс вернул исходную геометрию', back.arrays.positions[18] === CUBE.positions[18]);
  check('сброс снял выделение', back.verts.length === 0);
  check('сброс оставил базу', back.base.positions.length === CUBE.positions.length);
}

console.log('Сессия: сколько мира в пикселе');
{
  const near = pixelToWorld({ width: 400, height: 300 }, 60, 2);
  const far = pixelToWorld({ width: 400, height: 300 }, 60, 8);
  check('дальше — крупнее шаг', far > near, `${near} < ${far}`);
  check('шаг положительный', near > 0 && far > 0);
  const info = selectionInfo(selectAll(createSession(CUBE)));
  check('информация о выделении', info.tris === 12 && info.selected === 8, JSON.stringify(info));
}

console.log('Уплотнение сетки для лепки');
{
  const dense = subdivideForClay(CUBE, 2);
  check('каждый треугольник делится на шестнадцать', dense.indices.length === CUBE.indices.length * 16);
  check('сетку можно тянуть без изменения исходника', CUBE.indices.length === 36 && dense.positions.length > CUBE.positions.length);
  check('границы куба не изменились', JSON.stringify(editStats(dense).bounds) === JSON.stringify(editStats(CUBE).bounds));
  const unique = new Set();
  for (let i = 0; i < dense.positions.length; i += 3) unique.add(dense.positions.slice(i, i + 3).join(','));
  check('общие вершины не дублируются', unique.size === dense.positions.length / 3);
}

console.log(`\nПРАВКА ФОРМЫ: ${passed} пройдено, ${failed} провалено`);
if (failed) process.exit(1);
