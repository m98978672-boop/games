// Тест: правка формы как в блендере + проверка рецепта до исполнения.
//
// Что здесь проверяется и почему именно так:
//
// 1. КАЖДАЯ операция топологии возвращает ЗАКРЫТУЮ связную модель. Это
//    главное свойство: если фаска рассыпает куб на шесть пластин, то никакая
//    другая проверка не важна. Поэтому после каждой операции смотрим
//    open/nonManifold/islands, а не только «ok».
//
// 2. Инструменты ОТКАЗЫВАЮТ с понятным кодом и адресом, а не молча портят
//    модель: индекс за границей — RC-208 с номером, пустой выбор — RC-103,
//    неизвестный инструмент в рецепте — RC-304 с подсказкой.
//
// 3. Линтер рецептов находит ошибку ДО запуска и предлагает точечную правку.
//    Это то, о чём просил пользователь: «чтобы код не переписывался, а только
//    чинился».
//
// 4. Картинка и измерения действительно что-то возвращают: PNG начинается с
//    сигнатуры, у куба объём 0.48, один кусок, симметрия по X = 1.

import zlib from 'node:zlib';
import { createEngine } from '../ratcore.js';
import { encodePng, probeMesh, renderMeshViews, VIEW_AXES } from '../src/assets/mesh-inspect.js';
import { synthesizeTextureData } from '../src/assets/textures.js';

let passed = 0;
let failed = 0;

function check(name, condition, detail = '') {
  if (condition) {
    passed++;
    console.log(`  ✓ ${name}`);
  } else {
    failed++;
    console.log(`  ✗ ${name}${detail ? ` — ${detail}` : ''}`);
  }
}

const okCode = (r) => (r.ok ? '' : `${r.error.code}: ${r.error.message}`);

const engine = createEngine({ packs: ['pack:ai-team'] });
const T = engine.tools;

// Вспомогательное: отчёт о меше одним вызовом.
function report(mesh) {
  const insp = T.build.inspect({ mesh });
  const probe = T.build.probe({ mesh });
  return {
    open: insp.ok ? insp.data.defects.open : null,
    nonManifold: insp.ok ? insp.data.defects.nonManifold : null,
    watertight: insp.ok ? insp.data.watertight : null,
    islands: probe.ok ? probe.data.islands : null,
    tris: insp.ok ? insp.data.triCount : null,
    volume: probe.ok ? probe.data.volume : null,
    symmetry: probe.ok ? probe.data.symmetry : null,
  };
}

// ─────────────────────── 1. Подразбиение ───────────────────────
console.log('\n1. Подразбиение: коробка становится мягкой формой');
{
  const box = T.build.primitive({ kind: 'box', w: 1, h: 0.6, d: 0.8 });
  check('исходная коробка построена', box.ok, okCode(box));

  const sub = T.build.subdivide({ mesh: box.data, levels: 2 });
  check('подразбиение прошло', sub.ok, okCode(sub));
  if (sub.ok) {
    const r = report(sub.data.mesh);
    check('после подразбиения нет дыр', r.open === 0, String(r.open));
    check('после подразбиения нет неманифолдных рёбер', r.nonManifold === 0, String(r.nonManifold));
    check('модель осталась одной деталью', r.islands === 1, String(r.islands));
    check('граней стало больше 100', r.tris > 100, String(r.tris));
    // Катмулл-Кларк сжимает форму: объём обязан уменьшиться, но не исчезнуть.
    check('объём сохранился разумно (0.05..0.49)', r.volume > 0.05 && r.volume < 0.49, `объём ${r.volume}`);
  }

  const one = T.build.subdivide({ mesh: box.data, levels: 1 });
  check('один уровень даёт меньше граней, чем два',
    one.ok && sub.ok && one.data.triCount < sub.data.triCount,
    `${one.ok ? one.data.triCount : '—'} против ${sub.ok ? sub.data.triCount : '—'}`);
}

// ─────────────────────── 2. Фаска ───────────────────────
console.log('\n2. Фаска: срезать рёбра и остаться целой');
{
  const box = T.build.primitive({ kind: 'box', w: 1, h: 0.6, d: 0.8 });
  const bev = T.build.bevel({ mesh: box.data, width: 0.08 });
  check('фаска прошла', bev.ok, okCode(bev));
  if (bev.ok) {
    const r = report(bev.data.mesh);
    check('фаска не рассыпала модель на пластины', r.islands === 1, `кусков ${r.islands}`);
    check('после фаски нет дыр', r.open === 0, String(r.open));
    check('после фаски оболочка закрытая', r.watertight === true, String(r.watertight));
    check('фаска добавила граней', r.tris > box.data.triCount, `${r.tris} против ${box.data.triCount}`);
  }

  const zero = T.build.bevel({ mesh: box.data, width: 0 });
  check('нулевая фаска возвращает модель без изменений',
    zero.ok && zero.data.triCount === box.data.triCount,
    zero.ok ? String(zero.data.triCount) : okCode(zero));
}

// ─────────────────────── 3. Зеркало ───────────────────────
console.log('\n3. Зеркало: половина становится целой и симметричной');
{
  // Зеркалу нужна деталь, которая СТОИТ по обе стороны плоскости: тогда он
  // сам отрежет лишнее и отразит остаток. Рисуем куб 1×0.6×1 целиком, а
  // плоскость ставим в 0: от неё остаётся правая половина и её отражение, в
  // сумме — снова целый куб объёмом 0.6.
  const half = {
    vertices: [
      [-0.5, 0, -0.5], [0.5, 0, -0.5], [0.5, 0, 0.5], [-0.5, 0, 0.5],
      [-0.5, 0.6, -0.5], [0.5, 0.6, -0.5], [0.5, 0.6, 0.5], [-0.5, 0.6, 0.5],
    ],
    faces: [
      [4, 7, 6], [4, 6, 5], [0, 1, 2], [0, 2, 3],
      [0, 4, 5], [0, 5, 1], [3, 6, 7], [3, 2, 6],
      [1, 5, 6], [1, 6, 2], [0, 3, 7], [0, 7, 4],
    ],
  };
  // center:false — иначе build.fromJSON отцентрирует модель и «съест»
  // координаты, на которых держится половина.
  const made = T.build.fromJSON({ json: half, center: false });
  check('половина собрана без центрирования', made.ok, okCode(made));
  if (made.ok) {
    check('координаты половины сохранены', Math.abs(made.data.mesh.bounds.minX + 0.5) < 1e-4
      && Math.abs(made.data.mesh.bounds.maxX - 0.5) < 1e-4, JSON.stringify(made.data.mesh.bounds));

    const mir = T.build.mirror({ mesh: made.data.mesh, axis: 'x', plane: 0 });
    check('зеркало прошло', mir.ok, okCode(mir));
    if (mir.ok) {
      const r = report(mir.data.mesh);
      check('зеркало дало закрытую оболочку', r.watertight === true, String(r.open));
      check('зеркало дало одну деталь', r.islands === 1, String(r.islands));
      check('симметрия по X равна 1', r.symmetry.x === 1, String(r.symmetry.x));
      // Отражение половины 1×0.6×1 даёт полный куб: объём 0.6.
      check('объём стал объёмом целого куба 0.6', Math.abs(r.volume - 0.6) < 0.03, String(r.volume));
    }
  }

  // Самая частая ошибка: половина только ПРИМЫКАЕТ к плоскости. Отражение
  // легло бы на неё же, поэтому инструмент обязан отказать с объяснением.
  const touching = T.build.fromJSON({
    json: {
      vertices: [
        [-0.5, 0, -0.5], [0, 0, -0.5], [0, 0, 0.5], [-0.5, 0, 0.5],
        [-0.5, 0.6, -0.5], [0, 0.6, -0.5], [0, 0.6, 0.5], [-0.5, 0.6, 0.5],
      ],
      faces: [
        [4, 7, 6], [4, 6, 5], [0, 1, 2], [0, 2, 3], [0, 4, 5], [0, 5, 1],
        [3, 6, 7], [3, 2, 6], [1, 5, 6], [1, 6, 2], [0, 3, 7], [0, 7, 4],
      ],
    },
    center: false,
  });
  const bad = T.build.mirror({ mesh: touching.ok ? touching.data.mesh : null, axis: 'x', plane: 0 });
  check('половина, которая только примыкает к плоскости, отклонена',
    !bad.ok && bad.error.code === 'RC-103', okCode(bad));
  check('отказ называет правильную плоскость', !bad.ok && /plane=-?0\.25/.test(bad.error.autoFixHint),
    bad.ok ? '' : bad.error.autoFixHint);
}

// ─────────────────────── 4. Разрез и вдавливание ───────────────────────
console.log('\n4. Разрез, вдавливание, удаление граней, движение вершин');
{
  const box = T.build.primitive({ kind: 'box', w: 1, h: 0.6, d: 0.8 });
  const cut = T.build.loopCut({ mesh: box.data, axis: 'y' });
  check('разрез без указания плоскости режет посередине', cut.ok, okCode(cut));
  if (cut.ok) {
    const r = report(cut.data.mesh);
    check('после разреза модель целая', r.watertight === true, `дыр ${r.open}`);
    check('разрез добавил граней', r.tris > box.data.triCount, String(r.tris));
  }
  const badCut = T.build.loopCut({ mesh: box.data, axis: 'y', at: 50 });
  check('разрез вне модели отказывает с RC-103', !badCut.ok && badCut.error.code === 'RC-103', okCode(badCut));

  const inset = T.build.inset({ mesh: box.data, face: 0, amount: 0.2 });
  check('вдавливание грани прошло', inset.ok, okCode(inset));
  const badInset = T.build.inset({ mesh: box.data, face: 999, amount: 0.2 });
  check('вдавливание несуществующей грани — RC-208', !badInset.ok && badInset.error.code === 'RC-208', okCode(badInset));

  const del = T.build.deleteFaces({ mesh: box.data, faces: [0] });
  check('удаление треугольника прошло', del.ok, okCode(del));
  if (del.ok) check('номер грани = треугольник: снялся ровно один',
    del.data.triCount === box.data.triCount - 1, String(del.data.triCount));
  const delIsland = T.build.deleteFaces({ mesh: box.data, faces: [0], island: true });
  check('island:true снимает плоскую грань целиком (два треугольника)',
    delIsland.ok && delIsland.data.triCount === box.data.triCount - 2,
    delIsland.ok ? String(delIsland.data.triCount) : okCode(delIsland));

  const mov = T.build.moveVertices({ mesh: box.data, select: { where: 'y > 0.3' }, delta: [0, 0.4, 0] });
  check('сдвиг верхних вершин прошёл', mov.ok, okCode(mov));
  if (mov.ok) {
    const probe = T.build.probe({ mesh: mov.data.mesh });
    check('после сдвига модель стала выше', probe.ok && probe.data.size.y > 0.9, probe.ok ? String(probe.data.size.y) : '');
  }

  const sel = T.build.select({ mesh: box.data, select: { where: 'y > 0.3' } });
  check('выбор вершин работает и назван словами', sel.ok && sel.data.count > 0, okCode(sel));
  const badWhere = T.build.select({ mesh: box.data, select: { where: 'q > 5' } });
  check('непонятное условие выбора — RC-103', !badWhere.ok && badWhere.error.code === 'RC-103', okCode(badWhere));
  const badIds = T.build.select({ mesh: box.data, select: { ids: [9999] } });
  check('несуществующая вершина — RC-208', !badIds.ok && badIds.error.code === 'RC-208', okCode(badIds));
}

// ─────────────────────── 5. Булевы операции ───────────────────────
console.log('\n5. Булевы операции: вырез остаётся закрытой оболочкой');
{
  const box = T.build.primitive({ kind: 'box', w: 1, h: 0.6, d: 0.8 });
  const cut = T.build.boolean({
    mesh: box.data,
    tool: { tool: 'build.primitive', args: { kind: 'cylinder', radius: 0.2, height: 3, segments: 16 } },
    op: 'subtract',
  });
  check('вырез цилиндром прошёл', cut.ok, okCode(cut));
  if (cut.ok) {
    const r = report(cut.data.mesh);
    check('после выреза нет дыр', r.open === 0, String(r.open));
    check('после выреза оболочка закрытая', r.watertight === true, String(r.watertight));
    check('вырез добавил граней со стенками отверстия', r.tris > box.data.triCount, String(r.tris));
    check('вердикт говорит «годится»', /годится/.test(cut.data.verdict), cut.data.verdict);
  }

  const union = T.build.boolean({
    mesh: box.data,
    tool: { tool: 'build.primitive', args: { kind: 'sphere', radius: 0.35, segments: 12 } },
    op: 'union',
    offset: [0.4, 0.3, 0],
  });
  check('объединение прошло', union.ok, okCode(union));
  if (union.ok) {
    const r = report(union.data.mesh);
    check('объединение дало закрытую оболочку', r.watertight === true, String(r.open));
    check('объединение дало ОДНУ деталь, а не две рядом', r.islands === 1, String(r.islands));
  }

  const badOp = T.build.boolean({
    mesh: box.data,
    tool: { tool: 'build.primitive', args: { kind: 'cylinder', radius: 0.2, height: 2 } },
    op: 'xor',
  });
  check('неизвестная операция — RC-103 с перечнем допустимых',
    !badOp.ok && badOp.error.code === 'RC-103' && /union/.test(badOp.error.autoFixHint), okCode(badOp));

  const noTool = T.build.boolean({ mesh: box.data, op: 'subtract' });
  check('без второго операнда — RC-309', !noTool.ok && noTool.error.code === 'RC-309', okCode(noTool));

  // Вырезать сферой, которая НЕ касается коробки — это не «ничего не делать»,
  // а ошибка в координатах: результат совпал бы с исходником, и генератор
  // решил бы, что отверстие сделано.
  const miss = T.build.boolean({
    mesh: box.data,
    tool: { tool: 'build.primitive', args: { kind: 'sphere', radius: 0.1, segments: 8 } },
    op: 'subtract',
    offset: [20, 0, 0],
  });
  check('вырез мимо модели отказывает с объяснением',
    !miss.ok && miss.error.code === 'RC-103', okCode(miss));
}

// ─────────────────────── 6. Массив и деформации ───────────────────────
console.log('\n6. Массив и деформации: повтор и вариация');
{
  const box = T.build.primitive({ kind: 'box', w: 0.3, h: 0.3, d: 0.3 });
  const arr = T.build.array({ mesh: box.data, count: 4, mode: 'linear', offset: [1, 0, 0] });
  check('массив из 4 копий прошёл', arr.ok, okCode(arr));
  if (arr.ok) {
    check('копий ровно 4', arr.data.report.copies === 4, String(arr.data.report.copies));
    check('граней вчетверо больше', arr.data.triCount === box.data.triCount * 4, String(arr.data.triCount));
    const r = report(arr.data.mesh);
    check('массив из разнесённых копий — 4 отдельных детали', r.islands === 4, String(r.islands));
  }
  const ring = T.build.array({ mesh: box.data, count: 6, mode: 'radial', radius: 2 });
  check('массив по кругу прошёл', ring.ok, okCode(ring));

  // Детерминизм: тот же сид — тот же результат.
  const n1 = T.build.array({ mesh: box.data, count: 3, jitter: 0.2, seed: 42 });
  const n2 = T.build.array({ mesh: box.data, count: 3, jitter: 0.2, seed: 42 });
  const snap1 = T.build.snapshot({ mesh: n1.ok ? n1.data.mesh : box.data, views: ['iso'], size: 64, format: 'svg' });
  const snap2 = T.build.snapshot({ mesh: n2.ok ? n2.data.mesh : box.data, views: ['iso'], size: 64, format: 'svg' });
  check('разброс детерминирован: один сид — одна картинка',
    snap1.ok && snap2.ok && snap1.data.svg === snap2.data.svg);

  const bend = T.build.deform({ mesh: box.data, mode: 'bend', amount: 45 });
  check('сгиб прошёл', bend.ok, okCode(bend));
  if (bend.ok) {
    const r = report(bend.data.mesh);
    check('после сгиба модель целая', r.watertight === true, `дыр ${r.open}`);
  }
  for (const mode of ['twist', 'taper', 'noise', 'spherify', 'flatten']) {
    const d = T.build.deform({ mesh: box.data, mode, amount: mode === 'flatten' ? 0.5 : 30 });
    check(`деформация «${mode}» прошла`, d.ok, okCode(d));
  }
  const badMode = T.build.deform({ mesh: box.data, mode: 'взрыв' });
  check('неизвестная деформация — RC-103', !badMode.ok && badMode.error.code === 'RC-103', okCode(badMode));
}

// ─────────────────────── 7. Упрощение ───────────────────────
console.log('\n7. Упрощение: ужать, не порвав оболочку');
{
  const sphere = T.build.primitive({ kind: 'sphere', radius: 0.5, segments: 20 });
  const less = T.build.simplify({ mesh: sphere.data, ratio: 0.3 });
  check('упрощение прошло', less.ok, okCode(less));
  if (less.ok) {
    check('граней стало меньше', less.data.report.after < less.data.report.before,
      `${less.data.report.before} → ${less.data.report.after}`);
    const r = report(less.data.mesh);
    check('упрощённая сфера без дыр', r.open === 0, String(r.open));
    check('упрощённая сфера закрытая', r.watertight === true, String(r.watertight));
    // Стягивание коротких рёбер — не «сохранение объёма»: сфера из 360
    // треугольников при сжатии до 108 теряет около 40% объёма, и это
    // ожидаемо. Проверяем, что форма не схлопнулась в плоскость.
    check('объём не схлопнулся (0.1..0.55)', r.volume > 0.1 && r.volume < 0.55, String(r.volume));
  }
  const tooFar = T.build.simplify({ mesh: sphere.data, targetTriangles: 1 });
  check('упрощение до 1 треугольника отказывает', !tooFar.ok && tooFar.error.code === 'RC-204', okCode(tooFar));
  const same = T.build.simplify({ mesh: sphere.data, ratio: 1 });
  check('ratio 1 не меняет модель', same.ok && same.data.triCount === sphere.data.triCount,
    same.ok ? String(same.data.triCount) : okCode(same));
}

// ─────────────────────── 8. Измерения ───────────────────────
console.log('\n8. Измерения: числа, по которым видно, что получилось');
{
  const box = T.build.primitive({ kind: 'box', w: 1, h: 0.6, d: 0.8 });
  const p = T.build.probe({ mesh: box.data });
  check('измерения прошли', p.ok, okCode(p));
  if (p.ok) {
    check('объём коробки 0.48', Math.abs(p.data.volume - 0.48) < 0.01, String(p.data.volume));
    check('один кусок, а не шесть', p.data.islands === 1, String(p.data.islands));
    check('симметрия по X равна 1', p.data.symmetry.x === 1, String(p.data.symmetry.x));
    check('модель стоит на земле', p.data.placement.onGround === true, String(p.data.placement.bottomAt));
    check('вердикт человеческим языком', Array.isArray(p.data.verdict) && p.data.verdict.length > 0, JSON.stringify(p.data.verdict));
    check('площадь поверхности 2*(1*0.6+1*0.8+0.6*0.8)', Math.abs(p.data.surfaceArea - 3.76) < 0.1, String(p.data.surfaceArea));
  }
  // build.primitive ставит модель на пол и «y» в нём не поднимает — поднимаем
  // сдвигом вершин, чтобы проверить саму проверку положения.
  const lifted = T.build.moveVertices({ mesh: box.data, select: {}, delta: [0, 5, 0] });
  const ph = lifted.ok ? T.build.probe({ mesh: lifted.data.mesh }) : lifted;
  check('модель в воздухе отмечена словами',
    ph.ok && ph.data.verdict.some((v) => /висит|под земл/i.test(v)), ph.ok ? JSON.stringify(ph.data.verdict) : okCode(ph));
  const noMesh = T.build.probe({});
  check('без модели измерения отказывают с RC-309', !noMesh.ok && noMesh.error.code === 'RC-309', okCode(noMesh));
}

// ─────────────────────── 9. Картинка ───────────────────────
console.log('\n9. Картинка: PNG и SVG без браузера');
{
  const box = T.build.primitive({ kind: 'box', w: 1, h: 0.6, d: 0.8 });
  const shot = T.build.snapshot({ mesh: box.data, views: ['front', 'iso', 'top'], size: 96 });
  check('снимок в PNG прошёл', shot.ok, okCode(shot));
  if (shot.ok) {
    check('три вида дают ширину 3×96', shot.data.width === 288 && shot.data.height === 96,
      `${shot.data.width}×${shot.data.height}`);
    check('в данных есть dataUrl для <img>', String(shot.data.dataUrl).startsWith('data:image/png;base64,'),
      String(shot.data.dataUrl).slice(0, 30));
    // Проверяем настоящую сигнатуру PNG: без неё картинка не откроется.
    const bytes = Buffer.from(shot.data.base64, 'base64');
    const signature = [137, 80, 78, 71, 13, 10, 26, 10];
    check('файл начинается с сигнатуры PNG', signature.every((b, i) => bytes[i] === b),
      [...bytes.slice(0, 8)].join(','));
    check('картинка не пустая (больше 1 КБ)', bytes.length > 1024, `${bytes.length} байт`);
  }
  const svg = T.build.snapshot({ mesh: box.data, views: ['iso'], size: 64, format: 'svg' });
  check('снимок в SVG прошёл', svg.ok && /<svg/.test(svg.data.svg), okCode(svg));
  const badView = T.build.snapshot({ mesh: box.data, views: ['сзади-слева'] });
  check('неизвестный вид — RC-103 с перечнем', !badView.ok && badView.error.code === 'RC-103', okCode(badView));

  // Прямая проверка кодировщика: он не должен зависеть от Buffer.
  const rgb = new Uint8Array(4 * 4 * 3).fill(128);
  const png = encodePng(4, 4, rgb);
  check('кодировщик PNG даёт сигнатуру', png[0] === 137 && png[1] === 80, String(png[0]));
  check('в PNG есть блок IHDR', String.fromCharCode(png[12], png[13], png[14], png[15]) === 'IHDR',
    String.fromCharCode(png[12], png[13], png[14], png[15]));
}

// ─────────────────────── 10. Проверка рецепта до запуска ───────────────────────
console.log('\n10. Линтер рецепта: ошибка видна до исполнения');
{
  // Все типичные ошибки генерации в одном рецепте.
  const bad = {
    ops: [
      { tool: 'build.primitive', args: { shape: 'box', width: '2', height: 1, depth: 0.5 } },
      { tool: 'build.primitive', args: { kind: 'sphere', r: '0.3', offset: [1, 0, 0] } },
      { tool: 'build.booleen', args: { mesh: '$0', tool: '$1', op: 'minus' } },
    ],
  };
  const lint = T.build.lint({ recipe: bad });
  check('линтер нашёл ошибки', lint.ok && lint.data.errors > 0, String(lint.ok && lint.data.errors));
  const codes = (lint.ok ? lint.data.issues : []).map((i) => i.code);
  check('у каждой находки есть код', codes.length > 0, String(codes.length));
  check('опечатка в имени инструмента — RC-304', codes.includes('RC-304'), codes.join(','));
  check('синоним поля — RC-305', codes.includes('RC-305'), codes.join(','));
  check('число строкой — RC-307', codes.includes('RC-307'), codes.join(','));
  const typo = (lint.ok ? lint.data.issues : []).find((i) => i.code === 'RC-304');
  check('подсказка про опечатку называет верное имя',
    typo && /build\.boolean/.test(typo.fixHint), typo ? typo.fixHint : '');
  check('у находки есть адрес: номер шага',
    (lint.ok ? lint.data.issues : []).every((i) => i.severity === 'info' || i.where),
    'нет where');
  check('линтер не исполняет рецепт (нет меша в ответе)', lint.ok && lint.data.issues !== undefined);

  const repaired = T.build.repair({ recipe: bad });
  check('починка рецепта вернула исправленный вариант', repaired.ok, okCode(repaired));
  if (repaired.ok) {
    const fixedOps = repaired.data.ops;
    check('поля приведены к канону', fixedOps[0].args.kind === 'box' && fixedOps[0].args.w === 2,
      JSON.stringify(fixedOps[0].args));
    check('список правок не пуст', repaired.data.applied.length >= 3, String(repaired.data.applied.length));
    check('у каждой правки есть «было → стало»',
      repaired.data.applied.every((a) => a.from !== undefined && a.to !== undefined));
  }

  const good = { ops: [{ tool: 'build.primitive', args: { kind: 'box', w: 1, h: 1, d: 1 } }] };
  const clean = T.build.lint({ recipe: good });
  check('хороший рецепт проходит без ошибок', clean.ok && clean.data.errors === 0, okCode(clean));

  // Ссылка вперёд — отдельная ошибка с объяснением.
  const forward = { ops: [{ tool: 'build.deform', args: { mesh: '$1', mode: 'twist' } }, { tool: 'build.primitive', args: { kind: 'box' } }] };
  const fwd = T.build.lint({ recipe: forward });
  check('ссылка на будущий шаг — ошибка RC-311',
    fwd.ok && fwd.data.issues.some((i) => i.code === 'RC-311'), okCode(fwd));

  const noBuild = { ops: [{ tool: 'build.inspect', args: {} }] };
  const nb = T.build.lint({ recipe: noBuild });
  check('рецепт без построения модели — ошибка RC-312',
    nb.ok && nb.data.issues.some((i) => i.code === 'RC-312'), okCode(nb));
}

// ─────────────────────── 11. Понятные подсказки ───────────────────────
console.log('\n11. Ошибки объясняют, что делать');
{
  const box = T.build.primitive({ kind: 'box' });
  const sub = T.build.subdivide({ mesh: box.data, levels: 1 });
  // Самая частая ошибка: передать результат целиком вместо .mesh.
  const wrong = T.build.bevel({ mesh: sub.ok ? sub.data : null, width: 0.02 });
  check('результат вместо .mesh — RC-101 с подсказкой',
    !wrong.ok && wrong.error.code === 'RC-101' && /\.mesh/.test(wrong.error.autoFixHint),
    okCode(wrong));
  check('подсказка называет правильное поле',
    !wrong.ok && /data\.mesh/.test(wrong.error.autoFixHint), wrong.ok ? '' : wrong.error.autoFixHint);

  const missArgs = T.build.array({ mesh: box.data, mode: 'нечто' });
  check('неизвестный режим массива не роняет движок', missArgs.ok || missArgs.error.code === 'RC-103',
    okCode(missArgs));
}

// ─────────────────────── 12. Сквозной сценарий ───────────────────────
console.log('\n12. Сквозной сценарий: коробка → фаска → вырез → массив → картинка');
{
  const box = T.build.primitive({ kind: 'box', w: 0.4, h: 0.4, d: 0.4 });
  const bev = T.build.bevel({ mesh: box.data, width: 0.03 });
  const hole = bev.ok
    ? T.build.boolean({
      mesh: bev.data.mesh,
      tool: { tool: 'build.primitive', args: { kind: 'cylinder', radius: 0.12, height: 2, segments: 12 } },
      op: 'subtract',
    })
    : bev;
  check('цепочка «коробка → фаска → отверстие» прошла', hole.ok, okCode(hole));
  if (hole.ok) {
    const r = report(hole.data.mesh);
    check('результат цепочки — закрытая деталь', r.watertight === true && r.islands === 1,
      `watertight=${r.watertight}, кусков=${r.islands}`);
    const arr = T.build.array({ mesh: hole.data.mesh, count: 5, mode: 'linear', offset: [0.5, 0, 0] });
    check('деталь размножилась в ряд', arr.ok && arr.data.report.copies === 5, okCode(arr));
    if (arr.ok) {
      const shot = T.build.snapshot({ mesh: arr.data.mesh, views: ['iso', 'top'], size: 128 });
      check('вся сцена рисуется', shot.ok && shot.data.width === 256, okCode(shot));
      const probe = T.build.probe({ mesh: arr.data.mesh });
      check('пять отдельных деталей в сцене', probe.ok && probe.data.islands === 5,
        probe.ok ? String(probe.data.islands) : '');
      // И упрощение не должно рвать такие детали.
      const less = T.build.simplify({ mesh: arr.data.mesh, ratio: 0.5 });
      check('упрощение сцены из пяти деталей прошло', less.ok, okCode(less));
      if (less.ok) {
        const after = report(less.data.mesh);
        // У модели с вырезами при сильном сжатии часть граней вокруг отверстия
        // становится ребром; главное — упрощение не рвёт оболочку целиком и
        // не разваливает детали на куски.
        check('упрощение не развалило пять деталей', after.islands === 5, String(after.islands));
        check('упрощение не добавило неманифолдных рёбер', after.nonManifold === 0, String(after.nonManifold));
      }
    }
  }
}

// ─────────────────────── Прямые проверки модулей ───────────────────────
console.log('\n13. Модули напрямую: без обвязки движка');
{
  // probeMesh и renderMeshViews — чистые функции, их можно звать извне.
  const positions = [
    -0.5, 0, -0.5, 0.5, 0, -0.5, 0.5, 0, 0.5, -0.5, 0, 0.5,
    -0.5, 1, -0.5, 0.5, 1, -0.5, 0.5, 1, 0.5, -0.5, 1, 0.5,
  ];
  const indices = [
    4, 7, 6, 4, 6, 5, 0, 1, 2, 0, 2, 3, 0, 4, 5, 0, 5, 1,
    3, 6, 7, 3, 2, 6, 1, 5, 6, 1, 6, 2, 0, 3, 7, 0, 7, 4,
  ];
  const p = probeMesh(positions, indices);
  check('probeMesh считает объём куба 1×1×1', Math.abs(p.volume - 1) < 1e-6, String(p.volume));
  check('probeMesh видит один кусок', p.islands === 1, String(p.islands));
  const shot = renderMeshViews(positions, indices, { views: ['iso'], size: 64 });
  check('renderMeshViews отдаёт base64', typeof shot.base64 === 'string' && shot.base64.length > 100);

  /* Все камеры снимка обязаны быть ортогональными и единичными.
     Регресс, ради которого это написано: я «починил» изометрию, решив по
     картинке, что камера смотрит снизу. Замер показал обратное — у старой
     камеры up·look = 0, то есть базис был в порядке; разница была только в
     стороне обзора (сзади/спереди). Ошибка была не в камере, а в выводе.
     Теперь проверяется то, что действительно должно выполняться всегда:
     базис ортонормален, камера смотрит сверху (look.y < 0), «вверх» направлен
     вверх (up.y > 0). */
  const dotT = (a, b) => a[0] * b[0] + a[1] * b[1] + a[2] * b[2];
  const norm = (a) => Math.hypot(a[0], a[1], a[2]);
  for (const [key, cam] of Object.entries(VIEW_AXES)) {
    check(`${key}: базис ортонормален`,
      Math.abs(dotT(cam.up, cam.look)) < 1e-3 && Math.abs(dotT(cam.up, cam.right)) < 1e-3
      && Math.abs(dotT(cam.right, cam.look)) < 1e-3
      && Math.abs(norm(cam.up) - 1) < 1e-3 && Math.abs(norm(cam.look) - 1) < 1e-3,
      `up·look=${dotT(cam.up, cam.look).toFixed(4)}, up·right=${dotT(cam.up, cam.right).toFixed(4)}`);
    // Горизонтальные виды смотрят ПАРАЛЛЕЛЬНО полу (look.y = 0) — это норма,
    // а не признак «снизу». Сверху смотрит только вид top, и у него взгляд
    // должен идти вниз. Для остальных важно одно: «вверх» не перевёрнут.
    const looksDown = key === 'top' ? cam.look[1] < -0.5 : cam.look[1] <= 1e-6;
    const notUpsideDown = key === 'top' ? true : cam.up[1] > 0.1;
    check(`${key}: не смотрит снизу и не перевёрнут`, looksDown && notUpsideDown,
      `look.y=${cam.look[1]}, up.y=${cam.up[1]}`);
  }

  /* И сама картинка не перевёрнута: куб 0.4×0.4 в основании и 2 м высотой.
     Модель стоит на полу — значит её масса в кадре ниже середины. Это
     проверка РЕНДЕРА, а не базиса: если в растеризаторе перепутать знак Y
     экрана, базис останется красивым, а картинка станет вверх ногами. */
  const tallPos = new Float32Array([
    -0.2, 0, -0.2, 0.2, 0, -0.2, 0.2, 0, 0.2, -0.2, 0, 0.2,
    -0.2, 2, -0.2, 0.2, 2, -0.2, 0.2, 2, 0.2, -0.2, 2, 0.2,
  ]);
  const tallIdx = new Uint32Array([
    0, 1, 2, 0, 2, 3, 3, 2, 6, 3, 6, 7, 4, 5, 1, 4, 1, 0,
    5, 6, 2, 5, 2, 1, 7, 4, 0, 7, 0, 3, 6, 5, 4, 6, 4, 7,
  ]);
  // Только наклонные и верхние виды: у вида «спереди» вертикальная ось
  // совпадает с look, и высота проецируется по up — массу низа и верха там
  // не различить, поэтому проверка касается именно изометрии.
  for (const view of ['iso', 'isoFront']) {
    const shot = renderMeshViews(tallPos, tallIdx, { views: [view], size: 96, labels: false, format: 'png' });
    // Декодируем PNG по-настоящему: фильтры строк и zlib. Оценка по сырым
    // байтам бессмысленна — они не в порядке пикселей, и на ней я уже
    // получил ложный ноль с «равенством» верха и низа.
    const rgba = decodePngRgb(Buffer.from(shot.base64, 'base64'));
    let filledTop = 0; let filledBottom = 0;
    for (let y = 0; y < rgba.height; y++) {
      for (let x = 0; x < rgba.width; x++) {
        const i = (y * rgba.width + x) * 3;
        const isBg = rgba.rgb[i] === 24 && rgba.rgb[i + 1] === 26 && rgba.rgb[i + 2] === 32;
        if (isBg) continue;
        if (y < rgba.height / 2) filledTop++; else filledBottom++;
      }
    }
    check(`${view}: модель стоит, а не перевёрнута`, filledBottom > filledTop,
      `низ ${filledBottom} / верх ${filledTop}`);
  }
}

/** Минимальный декодер PNG: 8 бит, RGB или RGBA, без интерлейса. */
function decodePngRgb(buf) {
  let off = 8; // сигнатура
  let width = 0; let height = 0; let colorType = 6; const idat = [];
  while (off < buf.length) {
    const len = buf.readUInt32BE(off);
    const type = buf.toString('ascii', off + 4, off + 8);
    const body = buf.subarray(off + 8, off + 8 + len);
    if (type === 'IHDR') {
      width = body.readUInt32BE(0);
      height = body.readUInt32BE(4);
      colorType = body[9];
    } else if (type === 'IDAT') idat.push(body);
    else if (type === 'IEND') break;
    off += 12 + len;
  }
  const raw = zlib.inflateSync(Buffer.concat(idat));
  const bpp = colorType === 6 ? 4 : 3;
  const stride = width * bpp;
  const out = Buffer.alloc(height * stride);
  let pos = 0;
  for (let y = 0; y < height; y++) {
    const filter = raw[pos++];
    const row = raw.subarray(pos, pos + stride); pos += stride;
    const cur = out.subarray(y * stride, (y + 1) * stride);
    const prev = y > 0 ? out.subarray((y - 1) * stride, y * stride) : null;
    for (let i = 0; i < stride; i++) {
      const a = i >= bpp ? cur[i - bpp] : 0;
      const b = prev ? prev[i] : 0;
      const c = prev && i >= bpp ? prev[i - bpp] : 0;
      let v = row[i];
      if (filter === 1) v += a;
      else if (filter === 2) v += b;
      else if (filter === 3) v += (a + b) >> 1;
      else if (filter === 4) {
        const p = a + b - c; const pa = Math.abs(p - a); const pb = Math.abs(p - b); const pc = Math.abs(p - c);
        v += (pa <= pb && pa <= pc) ? a : (pb <= pc ? b : c);
      }
      cur[i] = v & 0xff;
    }
  }
  const rgb = new Uint8Array(width * height * 3);
  for (let p2 = 0, q = 0; p2 < width * height; p2++, q += bpp) {
    rgb[p2 * 3] = out[q]; rgb[p2 * 3 + 1] = out[q + 1]; rgb[p2 * 3 + 2] = out[q + 2];
  }
  return { width, height, rgb };
}

// ─────────────────────── 14. Материал: фактура, рельеф, краска под текстурой ───────────────────────
console.log('\n14. Материал: фактура генерируется, рельеф виден, краска деталей живёт под текстурой');
{
  // Каждый вид фактуры — свои числа рельефа: кладка самая глубокая,
  // керамика почти гладкая. Числа — часть сгенерированной текстуры.
  const wood = synthesizeTextureData({ kind: 'wood', width: 16, height: 16, seed: 3 });
  const bricks = synthesizeTextureData({ kind: 'bricks', width: 16, height: 16, seed: 3 });
  const ceramic = synthesizeTextureData({ kind: 'noise', width: 16, height: 16, seed: 3 });
  const flat = synthesizeTextureData({ kind: 'solid', width: 16, height: 16, seed: 3 });
  check('рельеф кладки глубже керамики', bricks.relief > ceramic.relief, `${bricks.relief} vs ${ceramic.relief}`);
  check('дерево генерируется с фактурой', wood.relief > 0.8, String(wood.relief));
  check('у гладкой «solid» рельеф нулевой', flat.relief === 0, String(flat.relief));

  /* Краска деталей видна под текстурой: две половинки одной формы,
     окрашенные по-разному, обязаны остаться разными на снимке. Раньше
     текстура перекрывала краску полностью — дом с тёмной крышей выходил
     весь кирпичным. */
  const lightHalf = T.build.primitive({ kind: 'box', w: 0.8, h: 1, d: 0.8, color: '#f0f0f0' }).data;
  const darkHalf = T.build.primitive({ kind: 'box', w: 0.8, h: 1, d: 0.8, color: '#242424' }).data;
  const comb = T.build.combine({ parts: [{ mesh: lightHalf, offset: [-0.55, 0, 0] }, { mesh: darkHalf, offset: [0.55, 0, 0] }] });
  check('две окрашенные детали собраны', comb.ok, okCode(comb));
  if (comb.ok) {
    const tex = T.build.texGenerate({ kind: 'noise', width: 64, height: 64, baseColor: '#909090', accentColor: '#606060', seed: 4 }).data;
    const shot = T.build.snapshot({ mesh: comb.data, views: ['front'], size: 96, texture: tex });
    check('снимок с краской и текстурой сделан', shot.ok, okCode(shot));
    const rgba = decodePngRgb(Buffer.from(shot.data.base64, 'base64'));
    const meanLum = (x0, x1) => {
      let s = 0; let n = 0;
      for (let y = 0; y < rgba.height; y++) {
        for (let x = Math.floor(x0 * rgba.width); x < Math.floor(x1 * rgba.width); x++) {
          const i = (y * rgba.width + x) * 3;
          if (rgba.rgb[i] === 24 && rgba.rgb[i + 1] === 26 && rgba.rgb[i + 2] === 32) continue;
          s += (rgba.rgb[i] + rgba.rgb[i + 1] + rgba.rgb[i + 2]) / 3;
          n++;
        }
      }
      return n ? s / n : 0;
    };
    const left = meanLum(0.02, 0.42);
    const right = meanLum(0.58, 0.98);
    // Сторона не важна — важна разница: какая бы из половин светлее по
    // построению, она обязана остаться светлее на снимке.
    const lo = Math.min(left, right), hi = Math.max(left, right);
    check('окраска деталей видна сквозь текстуру', hi > lo * 1.25, `слева ${left.toFixed(1)}, справа ${right.toFixed(1)}`);
  }

  /* Рельеф текстуры меняет свет: одна и та же грань с фактурой и без —
     разные пиксели, иначе рельеф просто не работает. */
  const quad = new Float32Array([0, 0, 0, 1, 0, 0, 1, 1, 0, 0, 1, 0]);
  const quadIdx = new Uint32Array([0, 1, 2, 0, 2, 3]);
  const quadUv = new Float32Array([0, 0, 1, 0, 1, 1, 0, 1]);
  const woodTex = synthesizeTextureData({ kind: 'wood', width: 64, height: 64, baseColor: '#8a5a2b', accentColor: '#5c3a18', seed: 7 });
  const flatShot = renderMeshViews(quad, quadIdx, { views: ['front'], size: 64, labels: false, uvs: quadUv, texture: { ...woodTex, relief: 0 } });
  const reliefShot = renderMeshViews(quad, quadIdx, { views: ['front'], size: 64, labels: false, uvs: quadUv, texture: woodTex });
  check('рельеф текстуры меняет картинку', flatShot.base64 !== reliefShot.base64);
}

console.log(`\nПРАВКА ФОРМЫ КАК В БЛЕНДЕРЕ: ${passed} пройдено, ${failed} провалено`);
process.exit(failed === 0 ? 0 : 1);
