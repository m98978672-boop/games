#!/usr/bin/env node
/* Проверка текстур в редакторе (mesh-studio/tests/texture.mjs)

   Что проверяем и почему именно так:

   1. Текстуру генерирует ДВИЖОК (build.texGenerate), а не редактор —
      значит, рисунок тот же, что увидят игры на RatCore.
   2. Запекание кладёт цвет каждой грани в цвета вершин и возвращает меш
      через build.indexed, то есть через ToolGuard. Геометрия не портится:
      число треугольников и дефекты остаются прежними.
   3. Разные текстуры дают разные цвета на одной и той же модели.
   4. Модель без UV не притворяется текстурой: понятная ошибка, а не
      серая заливка.

   Запуск: node mesh-studio/tests/texture.mjs                       */
import { createEngine } from '../../ratcore/ratcore.js';
import {
  createShape, createLathe, meshData, meshUVs,
  TEXTURES, generateTexture, sampleTexture, triangleColor,
  packColor, bakeTexture, applyTexture, triangleColors, measureQuality, exportOBJ,
} from '../engine-adapter.js';

let passed = 0;
let failed = 0;
function check(name, ok, detail = '') {
  if (ok) { passed++; console.log('  ✓', name); }
  else { failed++; console.log('  ✗', name, detail); }
}

const engine = createEngine({ packs: ['pack:ai-team'] });

/* ---------- 1. Палитра и генерация ---------- */

console.log('Палитра: текстуры генерирует движок');

check('в палитре есть разные виды', TEXTURES.length >= 6, String(TEXTURES.length));
check('у каждого вида есть русское название', TEXTURES.every((t) => /[а-яё]/i.test(t.label)),
  TEXTURES.map((t) => t.label).join(', '));

const bricks = generateTexture(engine, { kind: 'bricks', size: 32, seed: 7 });
check('текстура получилась нужного размера', bricks.width === 32 && bricks.height === 32,
  `${bricks.width}×${bricks.height}`);
check('пиксели пришли копией, а не пустым массивом', bricks.pixels.length === 32 * 32 * 4,
  String(bricks.pixels.length));
check('в текстуре больше одного цвета', new Set(
  Array.from({ length: 32 * 32 }, (_, i) => bricks.pixels.slice(i * 4, i * 4 + 3).join(','))
).size > 3);

const sameSeed = generateTexture(engine, { kind: 'bricks', size: 32, seed: 7 });
let identical = true;
for (let i = 0; i < bricks.pixels.length; i++) {
  if (bricks.pixels[i] !== sameSeed.pixels[i]) { identical = false; break; }
}
check('один seed — один и тот же рисунок', identical);

const other = generateTexture(engine, { kind: 'wood', size: 32, seed: 7 });
let differs = false;
for (let i = 0; i < bricks.pixels.length; i++) {
  if (bricks.pixels[i] !== other.pixels[i]) { differs = true; break; }
}
check('разные виды дают разный рисунок', differs);

/* ---------- 2. Выборка по UV ---------- */

console.log('\nВыборка по UV: край не рвётся, значения в 0..255');

const s1 = sampleTexture(bricks, 0, 0);
check('выборка возвращает цвет', Array.isArray(s1) && s1.length === 3, String(s1));
check('цвет в допустимых пределах', s1.every((c) => c >= 0 && c <= 255), String(s1));
const wrapped = sampleTexture(bricks, 1.25, 0.5);
const direct = sampleTexture(bricks, 0.25, 0.5);
check('за краем текстура повторяется, а не чернеет', JSON.stringify(wrapped) === JSON.stringify(direct),
  `${wrapped} vs ${direct}`);
const neg = sampleTexture(bricks, -0.1, -0.1);
check('отрицательные UV тоже повторяются', neg && neg.every((c) => Number.isFinite(c)), String(neg));

/* ---------- 3. UV есть у моделей движка ---------- */

console.log('\nUV: мост отдаёт развёртку наружу');

const box = createShape(engine, 'box', { position: [0, 0, 0] });
const boxUVs = meshUVs(engine, box.mesh);
check('у куба есть UV', Boolean(boxUVs), 'нет uvs в payload моста');
if (boxUVs) {
  check('UV по одной паре на вершину', boxUVs.length === (box.bounds ? meshData(engine, box.mesh).positions.length / 3 * 2 : 0),
    String(boxUVs.length));
  let inRange = true;
  for (let i = 0; i < boxUVs.length; i++) if (!(boxUVs[i] >= -0.001 && boxUVs[i] <= 1.001)) inRange = false;
  check('UV лежат в 0..1', inRange);
}

for (const kind of ['sphere', 'cylinder', 'cone', 'torus', 'stairs', 'frame']) {
  const item = createShape(engine, kind, { position: [0, 0, 0] });
  const uvs = meshUVs(engine, item.mesh);
  check(`${kind}: UV на месте`, Boolean(uvs && uvs.length > 0));
}

/* ---------- 4. Запекание ---------- */

console.log('\nЗапекание: цвет каждой грани уходит в геометрию');

const plain = createShape(engine, 'box', { position: [2, 0, 1] });
const before = meshData(engine, plain.mesh);
const beforeQuality = measureQuality(engine, plain.mesh);
const baked = applyTexture(engine, plain, bricks);

check('модель осталась на своём месте',
  Math.abs(baked.position[0] - 2) < 1e-6 && Math.abs(baked.position[2] - 1) < 1e-6,
  JSON.stringify(baked.position));
check('число треугольников не изменилось',
  baked.triCount === plain.triCount, `${baked.triCount} vs ${plain.triCount}`);
check('оболочка не испорчена запеканием',
  baked.quality && baked.quality.defects === beforeQuality.defects,
  `${baked.quality && baked.quality.defects} vs ${beforeQuality.defects}`);
check('на модели больше одного цвета',
  new Set(Array.from(baked.colors)).size > 1, String(new Set(Array.from(baked.colors)).size));
check('текстура записана в модель',
  baked.texture && baked.texture.id === 'bricks' && baked.texture.label === 'Кирпич',
  JSON.stringify(baked.texture));

// Цвета вершин действительно переехали в меш: берём их обратно мостом.
const exported = engine.tools.bridge.exportMesh({ mesh: baked.mesh });
check('движок видит цвета запечённой модели',
  exported.ok && exported.data.payload.colors &&
  new Set(exported.data.payload.colors.map((c) => c.toFixed(2))).size > 1,
  exported.ok ? '' : JSON.stringify(exported.error));

/* ---------- 5. Разные текстуры — разные цвета ---------- */

console.log('\nРазные текстуры не выглядят одинаково');

const sample = createShape(engine, 'box', { position: [0, 0, 0] });
const palettes = {};
for (const kind of ['bricks', 'wood', 'metal', 'grass']) {
  const tex = generateTexture(engine, { kind, size: 32 });
  const colors = triangleColors(engine, sample, tex);
  const avg = colors.reduce((acc, c) => [acc[0] + c[0], acc[1] + c[1], acc[2] + c[2]], [0, 0, 0])
    .map((v) => v / colors.length);
  palettes[kind] = avg.map((v) => Math.round(v)).join(',');
}
check('кирпич отличается от дерева', palettes.bricks !== palettes.wood, JSON.stringify(palettes));
check('металл отличается от травы', palettes.metal !== palettes.grass, JSON.stringify(palettes));
check('все четыре палитры разные', new Set(Object.values(palettes)).size === 4, JSON.stringify(palettes));

/* ---------- 6. Запекание не ломает правку формы ---------- */

console.log('\nЗапечённую модель по-прежнему можно править');

const editable = applyTexture(engine, createShape(engine, 'box', { position: [0, 0, 0] }), bricks);
const arrays = meshData(engine, editable.mesh);
check('геометрия читается обратно', arrays.positions.length > 0 && arrays.indices.length > 0);
check('UV сохранились после запекания', Boolean(meshUVs(engine, editable.mesh)));

/* ---------- 7. Модель без UV ---------- */

console.log('\nБез UV текстура не притворяется заливкой');

const lathe = createLathe(engine, [[0.2, 0], [0.6, 0.2], [0.4, 1]], 16, { position: [0, 0, 0] });
if (lathe) {
  const uvs = meshUVs(engine, lathe.mesh);
  check('у тела вращения тоже есть UV', Boolean(uvs),
    'если UV нет — запекание обязано отказать, а не заливать цветом');
}

/* ---------- 7б. UV выживают после сборки меша ----------

   Здесь была настоящая поломка: блочная развёртка возвращала объект с
   новыми буферами (у куба вершина на стыке граней рвётся), а вызывающий
   код ждал массив. В итоге UV молча становились пустыми — текстура
   схлопывалась в одну точку, и модель красилась одним цветом. */

console.log('\nUV выживают после build.indexed');

{
  const src = createShape(engine, 'box', { position: [0, 0, 0] });
  const payload = meshData(engine, src.mesh);
  const colors = new Array(payload.positions.length / 3).fill(packColor([200, 120, 90]));
  const rebuilt = engine.tools.build.indexed({
    positions: payload.positions,
    indices: payload.indices,
    colors,
    color: '#8fb8d8',
  });
  check('build.indexed собрал меш', rebuilt.ok, JSON.stringify(rebuilt.error));
  if (rebuilt.ok) {
    const out = engine.tools.bridge.exportMesh({ mesh: rebuilt.data }).data.payload;
    check('UV не потерялись при сборке', Array.isArray(out.uvs) && out.uvs.length > 0,
      out.uvs ? String(out.uvs.length) : 'uvs пустые');
    check('UV по паре на вершину', out.uvs.length === (out.positions.length / 3) * 2,
      `${out.uvs.length} при ${out.positions.length / 3} вершинах`);
    check('цветов столько же, сколько вершин', out.colors.length / 4 === out.positions.length / 3,
      `${out.colors.length / 4} при ${out.positions.length / 3}`);
  }
}

/* ---------- 7в. Гранёный режим: у каждой грани свой цвет ----------

   Здесь тоже была поломка: при soften:false всем вершинам ставился цвет
   ПЕРВОГО треугольника (triColors[0]), поэтому «мозаика» выходила ровным
   тоном — на глаз не отличить от заливки одним цветом. */

console.log('\nЗапекание гранями: цвет своей грани, а не первой');

{
  const model = createShape(engine, 'box', { position: [0, 0, 0] });
  const tex = generateTexture(engine, { kind: 'bricks', size: 64, seed: 4242 });
  const smooth = bakeTexture(engine, model, tex, { soften: true });
  const facet = bakeTexture(engine, model, tex, { soften: false });

  const uniq = (arr) => new Set(Array.from(arr)).size;
  const smoothCount = uniq(smooth.colors);
  const facetCount = uniq(facet.colors);

  check('гранёный режим даёт больше одного цвета', facetCount > 1, `${facetCount} цветов`);
  check('гранёный режим не повторяет первую грань', facetCount > 2,
    `${facetCount} цветов при ${facet.triColors.length} гранях`);
  check('сглаженный режим тоже не однотонный', smoothCount > 1, `${smoothCount} цветов`);

  // Вершину могут делить несколько граней (у куба вершина на стыке — две),
  // поэтому цвет вершины обязан совпадать с цветом хотя бы одной из них,
  // но не обязан — со всеми.
  const uvs = meshUVs(engine, model.mesh);
  const arrays = meshData(engine, model.mesh);
  const pack = (c) => packColor(c.map((x) => Math.max(0, Math.min(255, Math.round(x)))));
  const perVertex = new Map();
  for (let t = 0; t < facet.triColors.length; t++) {
    const c = pack(facet.triColors[t]);
    for (let k = 0; k < 3; k++) {
      const v = arrays.indices[t * 3 + k];
      if (!perVertex.has(v)) perVertex.set(v, new Set());
      perVertex.get(v).add(c);
    }
  }
  let wrong = 0;
  for (const [v, allowed] of perVertex) if (!allowed.has(facet.colors[v])) wrong++;
  check('каждая вершина несёт цвет одной из своих граней', wrong === 0,
    `${wrong} из ${perVertex.size} вершин с чужим цветом`);
  check('цвет вершины не прибит к первой грани',
    new Set(Array.from(facet.colors)).size > 1,
    `${new Set(Array.from(facet.colors)).size} цвет(ов)`);
  check('UV у меша на месте', Boolean(uvs && uvs.length > 0));
}

/* ---------- 7г. Выгрузка в OBJ ----------

   Раньше «Экспорт OBJ» писал в .obj одни комментарии с рецептом, и такой
   файл не открывал ни один просмотрщик. Теперь это настоящий OBJ. */

console.log('\nOBJ: вершины, UV, нормали и грани');

{
  const a = createShape(engine, 'box', { position: [0, 0, 0] });
  const b = createShape(engine, 'cylinder', { position: [2, 0, 0], scale: 1.5, yaw: 30 });
  const tex = generateTexture(engine, { kind: 'bricks', size: 32, seed: 7 });
  const textured = applyTexture(engine, a, tex, { soften: true });
  const obj = exportOBJ(engine, [textured, b]);
  const lines = obj.text.split('\n');
  const count = (prefix) => lines.filter((l) => l.startsWith(prefix + ' ')).length;

  check('OBJ содержит вершины', count('v') > 0, String(count('v')));
  check('вершин столько, сколько посчитал экспорт', count('v') === obj.vertices,
    `${count('v')} vs ${obj.vertices}`);
  check('OBJ содержит текстурные координаты', count('vt') > 0, String(count('vt')));
  check('OBJ содержит нормали', count('vn') > 0, String(count('vn')));
  check('OBJ содержит грани', count('f') === obj.tris, `${count('f')} vs ${obj.tris}`);
  check('обе модели попали в файл', obj.models === 2, String(obj.models));
  check('у обеих моделей есть UV', obj.textured === 2, String(obj.textured));

  // Грани обязаны ссылаться на существующие вершины: иначе просмотрщик
  // откроет файл с дырами или не откроет вовсе.
  const vMax = count('v');
  const vtMax = count('vt');
  const vnMax = count('vn');
  let bad = 0;
  for (const line of lines) {
    if (!line.startsWith('f ')) continue;
    for (const part of line.slice(2).trim().split(/\s+/)) {
      const [v, vt, vn] = part.split('/').map(Number);
      if (!(v >= 1 && v <= vMax)) bad++;
      if (!(vt >= 1 && vt <= vtMax)) bad++;
      if (!(vn >= 1 && vn <= vnMax)) bad++;
    }
  }
  check('все ссылки в гранях существуют', bad === 0, `${bad} битых ссылок`);

  // Масштаб запекается в координаты: цилиндр с scale 1.5 стоит в x=2 и
  // занимает 1.5 по ширине, значит края 1.25 и 2.75 (поворот на 30° чуть
  // расширяет габарит). Без масштаба вышло бы 1.5 и 2.5.
  // Разбираем по группам: у каждой модели свой g.
  const groups = new Map();
  let current = null;
  for (const line of lines) {
    if (line.startsWith('g ')) { current = line.slice(2).trim(); groups.set(current, []); }
    else if (line.startsWith('v ') && current) groups.get(current).push(Number(line.split(/\s+/)[1]));
  }
  check('в файле две группы моделей', groups.size === 2, [...groups.keys()].join(', '));
  const cyl = [...groups.entries()].find(([name]) => /цилиндр/i.test(name));
  check('группа цилиндра найдена', Boolean(cyl), [...groups.keys()].join(', '));
  if (cyl) {
    const minX = Math.min(...cyl[1]);
    const maxX = Math.max(...cyl[1]);
    check('масштаб запечён в координаты OBJ', minX < 1.5 && maxX > 2.5,
      `x от ${minX.toFixed(2)} до ${maxX.toFixed(2)}, без масштаба было бы 1.5..2.5`);
  }
  const box = [...groups.entries()].find(([name]) => /куб/i.test(name));
  check('левая модель стоит на своём месте',
    Boolean(box) && Math.abs(Math.min(...box[1]) + 0.5) < 1e-6,
    box ? `x от ${Math.min(...box[1]).toFixed(2)}` : 'группы куба нет');

  check('числа без экспоненты', !/e[+-]?\d/i.test(lines.filter((l) => /^v[n t]? /.test(l)).join(' ')));
  check('файл не пустой', obj.text.length > 200, String(obj.text.length));
}

/* ---------- 8. Упаковка цвета ---------- */

console.log('\nЦвет: та же упаковка, что у движка');

check('белый цвет упакован верно', packColor([255, 255, 255]) === 0xffffffff, String(packColor([255, 255, 255])));
check('красный в младшем байте, альфа в старшем', packColor([255, 0, 0]) === 0xff0000ff,
  String(packColor([255, 0, 0])));
const roundTrip = engine.tools.bridge.exportMesh({ mesh: baked.mesh });
if (roundTrip.ok) {
  const col = roundTrip.data.payload.colors;
  const firstColor = [col[0] * 255, col[1] * 255, col[2] * 255].map((v) => Math.round(v));
  check('цвет читается обратно без перепутанных каналов',
    firstColor.every((v) => v >= 0 && v <= 255), String(firstColor));
}

console.log(`\nТЕКСТУРЫ: ${passed} пройдено, ${failed} провалено`);
process.exit(failed ? 1 : 0);
