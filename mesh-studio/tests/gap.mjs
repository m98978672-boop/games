#!/usr/bin/env node
/* Проверка: между двумя моделями не должно быть зазора
   (mesh-studio/tests/gap.mjs)

   Жалоба владельца: «между 1 моделькой и 2 моделькой появляется зазор,
   которого не должно быть». Здесь этот зазор измеряется числом.

   Зазор рождается не в интерфейсе, а в стыке с движком — поэтому проверка
   идёт без браузера: те же функции, которыми пользуются кнопки редактора.

   Что проверяем:
   1. Габарит модели — это габарит её геометрии, без «поля» вокруг.
   2. Модель стоит там, куда её попросили (движок не сдвигает сам).
   3. Прилипание ставит две модели вплотную: зазор ровно 0.
   4. Прилипание не тащит модель сквозь соседку и не оставляет щели
      между деталями одной сборки.

   Запуск: node mesh-studio/tests/gap.mjs                        */
import { createEngine } from '../../ratcore/ratcore.js';
import {
  createShape, createExtrude, createLayer, createAuto,
  meshData, replaceMesh,
  gapBetween, snapTogether, snapAll, closeGaps, boundsSize, touchSides,
  worldBounds, worldVertices, capture, removeItem as engineRemove,
} from '../engine-adapter.js';

let passed = 0;
let failed = 0;
function check(name, ok, detail = '') {
  if (ok) { passed++; console.log('  ✓', name); }
  else { failed++; console.log('  ✗', name, detail); }
}
function near(a, b, eps = 1e-3) { return Math.abs(a - b) <= eps; }

const engine = createEngine({ packs: ['pack:ai-team'] });

/* ---------- 1. Габарит = габарит геометрии ---------- */

console.log('Габариты: то, что видно, и то, что посчитано');

const box = createShape(engine, 'box', { color: '#8fb8d8', position: [0, 0, 0] });
const size = boundsSize(box.bounds);
check('у куба габарит ровно 1×1×1', near(size.x, 1) && near(size.y, 1) && near(size.z, 1),
  JSON.stringify(size));

// Сверяем габарит из сцены с настоящими вершинами: если движок округлил
// габарит вверх, между моделями появится щель ровно на это округление.
const raw = meshData(engine, box.mesh);
let minX = Infinity, maxX = -Infinity;
for (let i = 0; i < raw.positions.length; i += 3) {
  minX = Math.min(minX, raw.positions[i]);
  maxX = Math.max(maxX, raw.positions[i]);
}
check('габарит совпадает с вершинами', near(maxX - minX, size.x),
  `вершины ${(maxX - minX).toFixed(4)}, габарит ${size.x.toFixed(4)}`);

/* ---------- 2. Модель стоит там, куда её попросили ---------- */

console.log('\nПостановка: движок не сдвигает модель сам');

const at = createShape(engine, 'cylinder', { position: [2, 0, 0] });
check('позиция сохранена точно', near(at.position[0], 2) && near(at.position[1], 0) && near(at.position[2], 0),
  JSON.stringify(at.position));
check('высота модели — от пола, а не от центра',
  near(at.bounds.minY, 0, 1e-3) || near(at.position[1] + at.bounds.minY, 0, 1e-3),
  `minY=${at.bounds.minY} position=${at.position[1]}`);

/* ---------- 3. Прилипание: зазор ровно 0 ---------- */

console.log('\nПрилипание: две модели вплотную');

const a = createShape(engine, 'box', { position: [0, 0, 0] });
const b = createShape(engine, 'box', { position: [3, 0, 0] });
check('до прилипания зазор есть', gapBetween(a, b, 'x') > 1, String(gapBetween(a, b, 'x')));

const snapped = snapTogether(engine, a, b, 'x');
check('после прилипания зазор нулевой', near(gapBetween(snapped.a, snapped.b, 'x'), 0),
  String(gapBetween(snapped.a, snapped.b, 'x')));
check('прилипание не двигает первую модель', near(snapped.a.position[0], a.position[0]),
  `${snapped.a.position[0]} vs ${a.position[0]}`);
check('вторая модель осталась с той же стороны', snapped.b.position[0] > snapped.a.position[0]);

// Вторая ось: те же правила.
const c = createShape(engine, 'cylinder', { position: [0, 0, 0] });
const d = createShape(engine, 'sphere', { position: [0, 0, 4] });
const sy = snapTogether(engine, c, d, 'y');
check('прилипание по второй оси тоже нулевое', near(gapBetween(sy.a, sy.b, 'y'), 0),
  String(gapBetween(sy.a, sy.b, 'y')));

/* ---------- 4. Сборка из деталей без щелей ---------- */

console.log('\nСборка: детали стоят без щелей');

const parts = [
  createShape(engine, 'box', { position: [0, 0, 0] }),
  createShape(engine, 'box', { position: [2.5, 0, 0] }),
  createShape(engine, 'box', { position: [5.5, 0, 0] }),
];
const packed = snapAll(engine, parts, 'x');
let worst = 0;
for (let i = 1; i < packed.length; i++) {
  worst = Math.max(worst, Math.abs(gapBetween(packed[i - 1], packed[i], 'x')));
}
check('в цепочке из трёх деталей щелей нет', worst < 1e-3, `худший зазор ${worst}`);
check('порядок деталей не перепутан',
  packed.every((p, i) => i === 0 || p.position[0] > packed[i - 1].position[0] - 1e-6),
  packed.map((p) => p.position[0].toFixed(2)).join(' → '));

/* ---------- 5. Прилипание разных форм и размеров ---------- */

console.log('\nРазные формы: зазор не зависит от вида модели');

const shapes = ['box', 'cylinder', 'sphere', 'cone', 'wedge', 'pyramid', 'frame', 'ring'];
for (const shape of shapes) {
  const left = createShape(engine, 'box', { position: [0, 0, 0] });
  const right = createShape(engine, shape, { position: [4, 0, 0] });
  if (!right) { check(`${shape}: модель создалась`, false); continue; }
  const pair = snapTogether(engine, left, right, 'x');
  const gap = gapBetween(pair.a, pair.b, 'x');
  check(`${shape}: вплотную без зазора`, near(gap, 0), String(gap));
}

/* ---------- 6. Модели разной высоты — стык по полу ---------- */

console.log('\nРазная высота: стык по полу, а не по макушке');

const tall = createExtrude(engine, [[-0.6, -0.6], [0.6, -0.6], [0.6, 0.6], [-0.6, 0.6]], 2, { position: [0, 0, 0] });
const flat = createLayer(engine, '(0;0)H3(0,0;0,0)', 0.4, { position: [3, 0, 0] });
if (tall && flat) {
  check('выдавленная деталь стоит на полу', near(tall.bounds.minY, 0, 1e-3), String(tall.bounds.minY));
  const pair = snapTogether(engine, tall, flat, 'x');
  check('разная высота не мешает стыку', near(gapBetween(pair.a, pair.b, 'x'), 0),
    String(gapBetween(pair.a, pair.b, 'x')));
}

/* ---------- 7. После правки формы габарит пересчитан ---------- */

console.log('\nПосле правки формы габарит не отстаёт');

const edited = createShape(engine, 'box', { position: [0, 0, 0] });
const arrays = meshData(engine, edited.mesh);
for (let i = 0; i < arrays.positions.length; i += 3) {
  if (arrays.positions[i] > 0.49) arrays.positions[i] += 1; // растянули вправо
}
const stretched = replaceMesh(engine, edited, arrays);
const widthAfter = boundsSize(stretched.bounds).x;
check('габарит вырос вместе с формой', widthAfter > size.x + 0.5, `${widthAfter.toFixed(3)}`);
const neighbour = createShape(engine, 'box', { position: [5, 0, 0] });
const pairAfter = snapTogether(engine, stretched, neighbour, 'x');
check('после правки прилипание всё ещё нулевое', near(gapBetween(pairAfter.a, pairAfter.b, 'x'), 0),
  String(gapBetween(pairAfter.a, pairAfter.b, 'x')));

/* ---------- 8. Касание: какие стороны смотрят друг на друга ---------- */

console.log('\nСтороны касания: редактор знает, где у моделей стык');

const sides = touchSides(a, b);
check('правая сторона первой смотрит на левую второй', sides.a === 'maxX' && sides.b === 'minX',
  JSON.stringify(sides));

/* ---------- 9. Тот самый баг: масштаб и поворот ---------- */

console.log('\nМасштаб и поворот: раньше здесь и появлялся зазор');

{
  // Модель в два раза больше. Локальный габарит у неё по-прежнему 1,
  // поэтому «вплотную по габариту» оставляло ровно 0.5 пустоты.
  const small = createShape(engine, 'box', { position: [0, 0, 0] });
  const big = createShape(engine, 'box', { position: [3, 0, 0], scale: 2 });
  const localGap = (big.position[0] - small.position[0]) - (small.bounds.maxX - small.bounds.minX);
  check('со старым расчётом зазор был бы', localGap > 0.4, String(localGap));

  const pair = snapTogether(engine, small, big, 'x');
  check('с учётом масштаба зазор нулевой', near(gapBetween(pair.a, pair.b, 'x'), 0),
    String(gapBetween(pair.a, pair.b, 'x')));
}

{
  // Масштаб обязан доехать до редактора. Это была вторая половина того же
  // бага: build.placeEntity сохранял scale в сущность, но не возвращал его
  // в ответе, поэтому редактор считал модель нормального размера — и мерил
  // зазор по габариту, которого на экране нет.
  const one = createShape(engine, 'box', { position: [0, 0, 0], scale: 1 });
  const twice = createShape(engine, 'box', { position: [3, 0, 0], scale: 2 });
  check('масштаб доехал до модели', near(twice.scale, 2), String(twice.scale));
  check('мировой габарит вырос вместе с масштабом',
    near(boundsSize(worldBounds(twice)).x, 2 * boundsSize(worldBounds(one)).x),
    `${boundsSize(worldBounds(twice)).x.toFixed(2)} vs ${boundsSize(worldBounds(one)).x.toFixed(2)}`);
  check('поворот модели тоже сохранён',
    near(createShape(engine, 'box', { position: [0, 0, 0], yaw: 45 }).yaw, 45));
  check('масштаб и поворот вместе расширяют габарит',
    boundsSize(worldBounds(createShape(engine, 'box', { position: [0, 0, 0], scale: 2, yaw: 45 }))).x >
    boundsSize(worldBounds(twice)).x);
}

{
  // Повёрнутая модель занимает по миру больше, чем её локальный габарит.
  const straight = createShape(engine, 'box', { position: [0, 0, 0] });
  const turned = createShape(engine, 'box', { position: [4, 0, 0], yaw: 45 });
  const before = gapBetween(straight, turned, 'x');
  const pair = snapTogether(engine, straight, turned, 'x');
  const after = gapBetween(pair.a, pair.b, 'x');
  check('повёрнутая модель встаёт вплотную', near(after, 0), String(after));
  check('поворот действительно учитывается', before > 0 && Math.abs(before - after) > 0.05,
    `до ${before.toFixed(3)}, после ${after.toFixed(3)}`);
  check('повёрнутая модель не налезает на соседку', after >= -1e-6, String(after));
}

/* ---------- 10. Щель «почти вплотную» закрывается ---------- */

console.log('\nПочти вплотную: мелкая щель убирается, большая — остаётся');

{
  const parts = [
    createShape(engine, 'box', { position: [0, 0, 0] }),
    createShape(engine, 'box', { position: [1.08, 0, 0] }), // щель 0.08
    createShape(engine, 'box', { position: [5, 0, 0] }),    // далеко, не трогать
  ];
  const closed = closeGaps(engine, parts, { axis: 'x', tolerance: 0.25 });
  check('мелкая щель закрыта', near(gapBetween(closed[0], closed[1], 'x'), 0),
    String(gapBetween(closed[0], closed[1], 'x')));
  check('далёкая модель не притянута', gapBetween(closed[1], closed[2], 'x') > 1,
    String(gapBetween(closed[1], closed[2], 'x')));
}

/* ---------- 11. Зазор видно в кадре, а не только в числах ---------- */

console.log('\nКадр: щель видна глазом, вплотную — нет');

/* Сколько пикселей фона оказалось ВНУТРИ силуэта. Именно так выглядит
   щель: две модели стоят рядом, а между ними светится фон. Снаружи силуэта
   фон — норма, поэтому считаем только между крайними непрозрачными
   пикселями строки. */
function backgroundInside(frame) {
  const bg = (p) => (p & 255) === 18 && ((p >> 8) & 255) === 28 && ((p >> 16) & 255) === 42;
  const w = frame.width;
  const h = frame.height;
  let inside = 0;
  for (let y = 0; y < h; y++) {
    let first = -1;
    let last = -1;
    for (let x = 0; x < w; x++) {
      if (!bg(frame.pixels[y * w + x])) { if (first < 0) first = x; last = x; }
    }
    if (first < 0) continue;
    for (let x = first; x <= last; x++) if (bg(frame.pixels[y * w + x])) inside++;
  }
  return inside;
}

{
  // Вид сбоку: две коробки на одной линии, камера смотрит вдоль X.
  // Сцена к этому месту уже заполнена моделями от прошлых проверок, поэтому
  // для кадра берём ОТДЕЛЬНЫЙ движок: иначе «фон внутри силуэта» — это щели
  // между чужими моделями, а не проверяемый зазор.
  const sceneEngine = createEngine({ packs: ['pack:ai-team'] });
  const cam = { x: 1.0, y: -6, h: 4.2, targetX: 1.0, targetY: 0, targetH: 0.5, fovDeg: 40 };

  const wide = [
    createShape(sceneEngine, 'box', { position: [0, 0, 0] }),
    createShape(sceneEngine, 'box', { position: [1.8, 0, 0] }), // щель 0.8
  ];
  const gapFrame = capture(sceneEngine, cam, 240, 140);
  const gapPixels = backgroundInside(gapFrame);
  check('щель видна в кадре: фон просвечивает между моделями', gapPixels > 20,
    `${gapPixels} пикселей фона внутри силуэта`);
  for (const m of wide) engineRemove(sceneEngine, m);

  const a = createShape(sceneEngine, 'box', { position: [0, 0, 0] });
  const b = createShape(sceneEngine, 'box', { position: [1.8, 0, 0] });
  const pair = snapTogether(sceneEngine, a, b, 'x');
  check('стык дал нулевой зазор числом', near(gapBetween(pair.a, pair.b, 'x'), 0),
    String(gapBetween(pair.a, pair.b, 'x')));

  const tightFrame = capture(sceneEngine, cam, 240, 140);
  const tightPixels = backgroundInside(tightFrame);
  check('после стыка кадр не пустой', tightFrame.filled > 0.01, String(tightFrame.filled));
  check('после стыка фон между моделями не просвечивает', tightPixels === 0,
    `${tightPixels} пикселей фона внутри силуэта (с щелью было ${gapPixels})`);
  check('стык действительно убрал дырку, а не сдвинул её',
    tightPixels < gapPixels, `${gapPixels} → ${tightPixels}`);
}

console.log(`\nЗАЗОР МЕЖДУ МОДЕЛЯМИ: ${passed} пройдено, ${failed} провалено`);
process.exit(failed ? 1 : 0);
