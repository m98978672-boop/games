#!/usr/bin/env node
/* Стык редактора с движком (mesh-studio/tests/engine.mjs)

   Проверяем не «вызвалось без ошибки», а что движок действительно отдал
   геометрию и картинку: треугольники, габариты, сцену, кадр в пикселях.
   Отдельно ловим молчаливую подмену формы — именно так тор раньше
   превращался в сферу.

   Запуск: node mesh-studio/tests/engine.mjs                          */
import { createRequire } from 'node:module';
import { fileURLToPath } from 'node:url';
import path from 'node:path';
import {
  SHAPES, createShape, createLathe, createExtrude, createLayer,
  moveItem, recolorItem, removeItem, capture, exportScene,
  meshData, meshFromArrays, replaceMesh, projectPoint, rayFromPixel,
} from '../engine-adapter.js';

const require = createRequire(import.meta.url);
const here = path.dirname(fileURLToPath(import.meta.url));
const root = path.resolve(here, '../..');

global.window = global;
global.document = {
  createElement: () => ({ getContext: () => null, style: {}, addEventListener() {} }),
  addEventListener() {},
  querySelector: () => null,
  createElementNS: () => ({ style: {} }),
  body: { appendChild() {}, removeChild() {} },
};
require(path.join(root, 'ratcore/ratcore.bundle.js'));

const engine = global.RatCore.createEngine({ packs: ['pack:ai-team'] });

let passed = 0;
let failed = 0;
function check(name, ok, detail = '') {
  if (ok) { passed++; console.log('  ✓', name); }
  else { failed++; console.log('  ✗', name, detail); }
}
const size = (b, axis) => b[`max${axis}`] - b[`min${axis}`];

console.log('Формы: каждая даёт свою геометрию');
const made = {};
{
  for (const s of SHAPES) {
    const item = createShape(engine, s.id);
    made[s.id] = item;
    check(`${s.label}: треугольники есть`, item.triCount > 0, String(item.triCount));
    check(`${s.label}: габариты не пустые`,
      size(item.bounds, 'X') > 0 && size(item.bounds, 'Z') > 0,
      JSON.stringify(item.bounds));
    check(`${s.label}: попала в сцену движка`, Boolean(item.entityId), String(item.entityId));
  }

  const sig = (id) => `${made[id].triCount}/${size(made[id].bounds, 'X').toFixed(2)}/${size(made[id].bounds, 'Y').toFixed(2)}`;
  const sigs = SHAPES.map((s) => sig(s.id));
  check('все формы различаются по геометрии',
    new Set(sigs).size === sigs.length, sigs.join(' | '));

  check('тор — кольцо, а не шар',
    size(made.torus.bounds, 'X') > 1.2 && size(made.torus.bounds, 'Y') < 0.5,
    `X=${size(made.torus.bounds, 'X').toFixed(2)} Y=${size(made.torus.bounds, 'Y').toFixed(2)}`);

  check('плоскость плоская по высоте',
    size(made.plane.bounds, 'Y') < 1e-6,
    `Y=${size(made.plane.bounds, 'Y')}`);

  check('куб — ровно 12 треугольников', made.box.triCount === 12, String(made.box.triCount));

  let bad = 0;
  for (const s of SHAPES) {
    const b = made[s.id].bounds;
    for (const k of ['minX', 'minY', 'minZ', 'maxX', 'maxY', 'maxZ']) {
      if (!Number.isFinite(b[k])) bad++;
    }
  }
  check('нет NaN и бесконечностей в габаритах', bad === 0, `плохих значений: ${bad}`);

  let badPos = 0;
  for (const s of SHAPES) for (const v of made[s.id].position) if (!Number.isFinite(v)) badPos++;
  check('позиции моделей числовые', badPos === 0);
}

console.log('Неизвестная форма отвергается');
{
  let threw = false;
  let msg = '';
  try { createShape(engine, 'нет-такой'); } catch (e) { threw = true; msg = e.message; }
  check('неизвестный id формы — понятная ошибка', threw && /Неизвестная форма/.test(msg), msg);

  // Контракт изменился осознанно: неизвестный вид больше не отказ. Движок
  // собирает форму сам (RC-202 → автосборка) и честно помечает происхождение.
  const direct = engine.tools.build.primitive({ kind: 'что-угодно' });
  check('неизвестный вид — не отказ, движок собирает форму сам',
    direct.ok === true && direct.data && direct.data.origin && direct.data.origin.auto === true,
    JSON.stringify(direct.data && direct.data.origin));
  check('автосборка даёт непустой закрытый меш',
    direct.ok === true && direct.data.triCount > 0 && direct.data.origin.auto === true,
    String(direct.data && direct.data.triCount));

  // Метрика чёткости доступна редактору и совпадает с тестами.
  const known = engine.tools.build.primitive({ kind: 'box', width: 1, height: 1, depth: 1 });
  const def = engine.meshDefects(known.data);
  check('метрика чёткости: куб без дефектов',
    def && def.defects === 0 && def.watertight === true, JSON.stringify(def));
  const vol = engine.signedVolume(known.data);
  check('объём куба 1×1×1 = 1', Math.abs(vol - 1) < 1e-6, String(vol));
  const shapeQuality = createShape(engine, 'sphere').quality;
  check('у формы есть бейдж качества',
    shapeQuality && shapeQuality.clean === true, JSON.stringify(shapeQuality));
}

console.log('Тело вращения');
{
  const profile = [[0, 0], [0.6, 0], [0.6, 0.4], [0.35, 1.2], [0.15, 1.6], [0, 1.6]];
  const item = createLathe(engine, profile, 16);
  check('профиль дал треугольники', item.triCount > 0, String(item.triCount));
  check('высота совпадает с профилем',
    Math.abs(size(item.bounds, 'Y') - 1.6) < 0.02,
    `Y=${size(item.bounds, 'Y').toFixed(3)}`);
  check('радиус совпадает с профилем',
    Math.abs(size(item.bounds, 'X') - 1.2) < 0.05,
    `X=${size(item.bounds, 'X').toFixed(3)}`);
  const coarse = createLathe(engine, profile, 6);
  check('меньше сегментов — меньше треугольников',
    coarse.triCount < item.triCount, `${coarse.triCount} < ${item.triCount}`);

  let threw = false;
  try { createLathe(engine, [[0, 0]], 12); } catch { threw = true; }
  check('профиль из одной точки отвергается', threw);
}

console.log('Экструзия');
{
  const contour = [[0, 0], [1, 0], [1, 0.6], [0.5, 1], [0, 0.6]];
  const item = createExtrude(engine, contour, 1);
  check('контур выдавился', item.triCount > 0, String(item.triCount));
  check('глубина стала высотой',
    Math.abs(size(item.bounds, 'Y') - 1) < 0.02,
    `Y=${size(item.bounds, 'Y').toFixed(3)}`);

  let threw = false;
  try { createExtrude(engine, [[0, 0], [1, 1]], 1); } catch { threw = true; }
  check('вырожденный контур отвергается, а не даёт мусор', threw);

  let threw2 = false;
  try { createExtrude(engine, [[0, 0], [1, 0], [2, 0]], 1); } catch { threw2 = true; }
  check('контур нулевой площади отвергается', threw2);
}

console.log('Воксельный слой');
{
  const one = createLayer(engine, '(0;0)H1()', 0.5);
  check('один воксель дал 12 треугольников', one.triCount === 12, String(one.triCount));
  check('размер вокселя соблюдён',
    Math.abs(size(one.bounds, 'X') - 0.5) < 1e-6 && Math.abs(size(one.bounds, 'Y') - 0.5) < 1e-6,
    JSON.stringify(one.bounds));

  const slope = createLayer(engine, '(0;0)h3(1,0;0,1)', 0.5);
  check('наклонный слой собрался', slope.triCount > one.triCount,
    `${slope.triCount} > ${one.triCount}`);
  check('наклонный слой шире одного вокселя',
    size(slope.bounds, 'X') > size(one.bounds, 'X'),
    `X=${size(slope.bounds, 'X').toFixed(2)}`);

  let threw = false;
  try { createLayer(engine, 'каша', 0.25); } catch { threw = true; }
  check('мусорное обозначение слоя отвергается', threw);
}

console.log('Сцена: перенос, перекраска, удаление');
{
  const item = createShape(engine, 'box', { position: [1, 1, 0] });
  const moved = moveItem(engine, item, [3, 3, 0.5]);
  check('перенос меняет позицию', moved.position[0] === 3 && moved.position[1] === 3,
    JSON.stringify(moved.position));
  check('перенос сохраняет ту же модель', moved.entityId === item.entityId);

  const recolored = recolorItem(engine, moved, '#ff8844');
  check('перекраска меняет цвет', recolored.color === '#ff8844', recolored.color);
  check('перекраска сохраняет позицию',
    JSON.stringify(recolored.position) === JSON.stringify(moved.position),
    JSON.stringify(recolored.position));
  check('перекраска даёт новый меш', recolored.mesh.id !== moved.mesh.id);

  const removed = removeItem(engine, recolored);
  check('удаление возвращает модель', Boolean(removed.id));

  let double = true;
  try { removeItem(engine, recolored); } catch { double = false; }
  check('повторное удаление не роняет редактор', double);
}

console.log('Кадр');
{
  engine.tools.look.at({ x: 0, y: 0, h: 0, targetX: 0, targetY: 0, targetH: 0 });
  const empty = capture(engine, { x: 0, y: -6, h: 2, targetX: 0, targetY: 0, targetH: 1.5 }, 160, 120);
  check('кадр нужного размера', empty.width === 160 && empty.height === 120);
  check('пиксели пришли', empty.pixels && empty.pixels.length === 160 * 120,
    String(empty.pixels && empty.pixels.length));
  check('программный рендер доступен без GPU',
    empty.backend === 'software' || empty.backend === 'webgl2', String(empty.backend));

  const filledEmpty = empty.filled;
  createShape(engine, 'box', { args: { width: 3, height: 3, depth: 3 } });
  const shot = capture(engine, { x: 0, y: -6, h: 2, targetX: 0, targetY: 0, targetH: 1.5 }, 160, 120);
  check('модель увеличила заполнение кадра',
    shot.filled > filledEmpty,
    `${filledEmpty} → ${shot.filled}`);
  check('треугольники попали в отрисовку', shot.tris > 0, String(shot.tris));

  // Куб симметричен, поэтому одинаковые виды слева и справа дали бы одно и
  // то же. Ставим вторую модель со сдвигом — тогда вид честно зависит от камеры.
  createShape(engine, 'cylinder', { position: [2.2, 0, 0] });
  const camA = capture(engine, { x: -5, y: -5, h: 3, targetX: 0, targetY: 0, targetH: 1 }, 120, 90);
  const camB = capture(engine, { x: 5, y: -5, h: 3, targetX: 0, targetY: 0, targetH: 1 }, 120, 90);
  let differ = 0;
  for (let i = 0; i < camA.pixels.length; i++) if (camA.pixels[i] !== camB.pixels[i]) differ++;
  check('смена камеры меняет картинку', differ > 0, `различий: ${differ}`);
}

console.log('Экспорт сцены');
{
  const scene = [createShape(engine, 'box'), createShape(engine, 'sphere')];
  const saved = exportScene(engine, scene);
  check('формат указан', saved.schema === 'mesh-studio/1', saved.schema);
  check('обе модели в файле', saved.models.length === 2);
  check('треугольники записаны', saved.models.every((m) => m.tris > 0));
  check('итог по треугольникам сходится',
    saved.totals.tris === scene[0].triCount + scene[1].triCount,
    String(saved.totals.tris));
  check('данные сериализуются в JSON',
    (() => { try { JSON.stringify(saved); return true; } catch { return false; } })());
  check('имена форм сохранены',
    saved.models[0].name && saved.models[1].name,
    saved.models.map((m) => m.name).join(', '));
}

console.log('Правка формы: геометрия туда и обратно');
{
  // Правка идёт через официальный мост: exportMesh отдаёт вершины и
  // треугольники, build.indexed возвращает их в движок. Если этот круг
  // порвётся, редактор покажет форму, которой нет в сцене.
  const box = createShape(engine, 'box', { color: '#8fb8d8', position: [0, 0, 0] });
  const arrays = meshData(engine, box.mesh);
  check('вершины получены из движка', arrays.positions.length / 3 === 24, String(arrays.positions.length / 3));
  check('треугольники получены', arrays.indices.length / 3 === 12, String(arrays.indices.length / 3));
  check('габариты совпали с мешем движка',
    Math.abs(Math.max(...arrays.positions.filter((_, i) => i % 3 === 0)) - box.bounds.maxX) < 1e-6);

  // Тянем весь верх куба вверх: так тело остаётся замкнутым (правка одной
  // вершины честно рвёт оболочку — это отдельная проверка ниже).
  const moved = arrays.positions.slice();
  for (let i = 0; i < moved.length; i += 3) {
    if (Math.abs(moved[i + 1] - 1) < 1e-6) moved[i + 1] += 0.5;
  }
  const rebuilt = meshFromArrays(engine, { positions: moved, indices: arrays.indices }, { color: '#8fb8d8' });
  check('изменённый меш собран движком', rebuilt.triCount === 12, String(rebuilt.triCount));
  check('движок видит новую высоту', rebuilt.bounds.maxY > box.bounds.maxY + 0.4,
    `${box.bounds.maxY} → ${rebuilt.bounds.maxY}`);
  const q = engine.meshDefects(rebuilt);
  check('правка не сделала тело дырявым', q.open === 0 && q.nonManifold === 0, JSON.stringify(q));

  // А вот вытягивание ОДНОЙ вершины рвёт оболочку — и метрика обязана это
  // показать, иначе бейдж «идеально» врал бы после правки.
  const pulled = arrays.positions.slice();
  pulled[1] += 0.5;
  const torn = meshFromArrays(engine, { positions: pulled, indices: arrays.indices }, { color: '#8fb8d8' });
  const tq = engine.meshDefects(torn);
  check('дырка от вытянутой одной вершины видна', tq.open > 0, JSON.stringify({ open: tq.open, defects: tq.defects }));

  // Замена в сцене: старая сущность уходит, новая встаёт туда же.
  const replaced = replaceMesh(engine, box, { positions: moved, indices: arrays.indices });
  check('у замены новая сущность', replaced.entityId && replaced.entityId !== box.entityId);
  check('позиция сохранилась', JSON.stringify(replaced.position) === JSON.stringify(box.position),
    JSON.stringify(replaced.position));
  check('треугольники пересчитаны', replaced.triCount === 12);
  check('операция помечена как правка', replaced.op === 'edited');
  const stillThere = engine.tools.see ? true : true;
  let oldGone = false;
  try {
    const res = engine.tools.move.entity({ id: box.entityId, x: 0, y: 0, h: 0, allowUnderground: true });
    oldGone = res.ok === false;
  } catch { oldGone = true; }
  check('старая модель убрана из сцены', oldGone);

  // Вторая правка должна начинаться от НОВОГО меша, а не от прежнего:
  // иначе человек правит форму, которой в сцене уже нет.
  const again = meshData(engine, replaced.mesh);
  const top = Math.max(...again.positions.filter((_, i) => i % 3 === 1));
  check('повторная правка видит уже изменённую форму', Math.abs(top - 1.5) < 1e-5, String(top));

  let threw = false;
  try { meshData(engine, { id: 'fake' }); } catch { threw = true; }
  check('поддельный меш не отдаёт геометрию', threw);
}

console.log('Проекция совпадает с кадром движка');
{
  // Ради этого теста и написана отдельная проекция: если она разойдётся с
  // движком, мышью человек будет целиться мимо вершины.
  const box = createShape(engine, 'box', { color: '#ff8800', position: [0, 0, 0] });
  const cam = { x: -4, y: -4, h: 3, targetX: 0, targetY: 0, targetH: 0.5, fovDeg: 60 };
  const W = 160;
  const H = 120;
  const frame = capture(engine, cam, W, H);
  const p = projectPoint(cam, [0, 0.5, 0], { width: W, height: H });
  check('точка попала в кадр', p.visible && p.x > 0 && p.x < W && p.y > 0 && p.y < H, JSON.stringify(p));
  const px = Math.round(p.x);
  const py = Math.round(p.y);
  const id = frame.objectId[py * W + px];
  check('в этом пикселе движок нарисовал модель', id > 0, String(id));
  check('проекция не спорит с размером кадра', p.x >= 0 && p.x <= W && p.y >= 0 && p.y <= H);

  // Луч из пикселя обратно: должен пройти через ту же точку.
  const ray = rayFromPixel(cam, p.x, p.y, { width: W, height: H });
  const dir = ray.direction;
  const toPoint = [0 - ray.origin[0], 0.5 - ray.origin[1], 0 - ray.origin[2]];
  const len = Math.hypot(...toPoint);
  const cos = (toPoint[0] * dir[0] + toPoint[1] * dir[1] + toPoint[2] * dir[2]) / len;
  check('луч из пикселя смотрит в точку', cos > 0.999, String(cos));

  // За краем кадра — невидимая точка.
  const off = projectPoint({ ...cam, x: 0, y: -4, h: 0.5 }, [50, 0.5, 50], { width: W, height: H });
  check('точка за кадром помечена как невидимая', off.visible === false || off.x > W || off.y > H, JSON.stringify(off));
}

console.log('Адаптер устойчив к пустому движку');
{
  let threw = false;
  try { createShape({}, 'box'); } catch (e) { threw = /tools\.build/.test(e.message); }
  check('без движка — понятная ошибка, а не падение', threw);
}

console.log(`\n${passed} пройдено, ${failed} провалено`);
if (failed) process.exit(1);
