// Тест: воксельный мост и профилировка.
//
// Просьба «движок внутри Minecraft, ультра-оптимизированный, многоядерный»
// состоит из проверяемого и непроверяемого. Непроверяемое: переписать чужую
// игру своим движком — так не бывает, мод это Java-код в JVM.
// Проверяемое, и от него вся реальная польза:
//   · поверхность из блоков должна быть КОМПАКТНОЙ (только видимые грани,
//     склейка одинаковых) и детерминированной;
//   · сцена должна уходить хосту компактным пакетом и возвращаться без потерь;
//   · «где тормозит» — это числа, а не ощущение.

import { createEngine } from '../ratcore.js';
import { voxelSurfaceReport, packScene, unpackScene } from '../src/assets/minecraft-bridge.js';
import { profileCalls, frameBudget, percentile, parallelReport } from '../src/tools/perf-profile.js';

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
const mk = () => createEngine({ packs: ['pack:ai-team'] }).tools;

const box = (n, mat = 1) => {
  const cells = [];
  for (let x = 0; x < n; x++) for (let y = 0; y < n; y++) for (let z = 0; z < n; z++) cells.push({ x, y, z, mat });
  return cells;
};
const wall = (w, h, t = 1) => {
  const cells = [];
  for (let x = 0; x < w; x++) for (let y = 0; y < h; y++) for (let z = 0; z < t; z++) cells.push({ x, y, z, mat: 1 });
  return cells;
};

console.log('1. Видимая поверхность, а не все блоки');
{
  const solid = voxelSurfaceReport(box(4));
  check('внутренние блоки спрятаны', solid.hiddenBlocks === 8, String(solid.hiddenBlocks));
  check('видны только наружные', solid.visibleBlocks === 64 - 8, String(solid.visibleBlocks));
  check('сплошной куб 4³ — 6 прямоугольников', solid.faces.afterMerge === 6, String(solid.faces.afterMerge));
  check('и это в 64 раза меньше граней', solid.faces.timesFewer >= 60, String(solid.faces.timesFewer));
  check('сказано словами, а не только числами', /в \d+ раз меньше/.test(solid.words), solid.words);
}

console.log('\n2. Склейка одинаковых граней');
{
  const w = voxelSurfaceReport(wall(32, 32));
  check('стена 32×32 — не 2048 квадратов', w.faces.afterMerge === 6, String(w.faces.afterMerge));
  check('отсечение убрало внутренние грани', w.faces.afterCull < w.faces.naive);
  check('склейка убрала остальное', w.faces.afterMerge < w.faces.afterCull);
  check('этапы названы отдельно, чтобы видеть, что дало выигрыш',
    w.faces.naive > w.faces.afterCull && w.faces.afterCull > w.faces.afterMerge);
  // Разные материалы не склеиваются: иначе на стене пропадёт узор.
  const mixed = [];
  for (let x = 0; x < 8; x++) mixed.push({ x, y: 0, z: 0, mat: x % 2 ? 1 : 2 });
  const m = voxelSurfaceReport(mixed);
  check('разные материалы — разные прямоугольники', m.faces.afterMerge >= 6, String(m.faces.afterMerge));
}

console.log('\n3. Детерминированный порядок: одинаковый вход — одинаковый выход');
{
  const a = voxelSurfaceReport(wall(6, 6));
  const shuffled = wall(6, 6).reverse();
  const b = voxelSurfaceReport(shuffled);
  check('перестановка входа не меняет число граней', a.faces.afterMerge === b.faces.afterMerge);
  check('и не меняет сами прямоугольники',
    JSON.stringify(a.quads) === JSON.stringify(b.quads));
}

console.log('\n4. Полый мир: внутренние блоки не нужны');
{
  const T = mk();
  const r = T.voxel.solids({ size: 8 }).data;
  check('сказано, сколько блоков не нужно', r.cellsSaved === 512 - 296, String(r.cellsSaved));
  check('и сколько граней осталось', r.faces.afterMerge === 12, String(r.faces.afterMerge));
  check('это описано по-человечески', /внутренних не нужны/.test(r.words), r.words);
  const tiny = T.voxel.solids({ size: 1 }).data;
  check('вырожденный размер не роняет', tiny !== null && typeof tiny.cellsSaved === 'number');
}

console.log('\n5. Пакет сцены: компактно и без потерь');
{
  const T = mk();
  T.build.mapGenerate({ seed: 3, width: 32, height: 32 });
  const mesh = T.build.primitive({ kind: 'box', w: 2, h: 6, d: 2 }).data;
  for (let i = 0; i < 5; i++) T.build.placeEntity({ mesh, x: i * 2, y: 0, h: 6, scale: 2 });
  const packed = T.voxel.packScene({}).data;
  check('формат назван и версионирован', packed.format === 'ratcore.scene/1');
  check('сущности посчитаны верно, а не по числу чисел', packed.count === packed.rows.length / 6, `${packed.count} vs ${packed.rows.length}`);
  check('это плоский массив чисел, а не объекты', Array.isArray(packed.rows) && typeof packed.rows[0] === 'number');
  check('палитра вместо повторов строк', Array.isArray(packed.palette) && packed.palette.length < packed.count);
  const back = T.voxel.unpackScene({ pack: packed }).data;
  check('разбор возвращает столько же сущностей', back.count === packed.count, `${back.count} vs ${packed.count}`);
  check('и поля на месте', back.entities.every((e) => 'x' in e && 'h' in e && 'scale' in e));
  const packedBytes = JSON.stringify(packed.rows).length;
  const objBytes = JSON.stringify(back.entities).length;
  check('пакет меньше, чем объекты', packedBytes < objBytes, `${packedBytes} vs ${objBytes}`);
}

console.log('\n6. Профилировка находит, что жрёт время');
{
  const log = [
    { tool: 'build.combine', costMs: 120 }, { tool: 'build.combine', costMs: 130 },
    { tool: 'build.probe', costMs: 1 }, { tool: 'build.probe', costMs: 2 },
    { tool: 'build.snapshot', costMs: 30 },
  ];
  const p = profileCalls(log);
  check('самый дорогой назван первым', p.tools[0].tool === 'build.combine', p.tools[0].tool);
  check('доля посчитана', p.tools[0].share > 0.8, String(p.tools[0].share));
  check('горячие точки — коротким списком', p.hot.includes('build.combine') && p.hot.length <= 3, JSON.stringify(p.hot));
  check('виден худший одиночный вызов', p.tools[0].maxMs === 130);
  check('совет конкретный, а не «оптимизируйте»', /меньше деталей|объединяй|проверяй/.test(p.fixes[0]), p.fixes[0]);
  check('пустой журнал — честный ответ', profileCalls([]).verdict.startsWith('журнал пуст'));
  check('процентиль не врёт', percentile([1, 2, 3, 4, 100], 95) === 100);
}

console.log('\n7. Кадр и многоядерность — числами, а не обещаниями');
{
  check('уложилось в 60 fps', frameBudget(10).fits === true);
  check('не уложилось — сказано прямо', frameBudget(25).fits === false);
  check('и на сколько именно', /теряется/.test(frameBudget(25).verdict), frameBudget(25).verdict);
  const par = parallelReport({ poolStats: { workers: 0, runtime: 'node' }, governor: { targetWorkers: 0 }, calls: [] });
  check('если потоков нет — говорим, а не делаем вид', /потоков сейчас 0/.test(par.notes.join(' ')), par.notes.join(' '));
  const par2 = parallelReport({ poolStats: { workers: 4, runtime: 'node' }, governor: { targetWorkers: 4 }, calls: [{ costMs: 20 }] });
  check('если есть — тоже говорим', /потоков 4/.test(par2.notes.join(' ')), par2.notes.join(' '));
}

console.log('\n8. Живой движок: профиль снимается с реальной работы');
{
  const T = mk();
  T.perf.reset({});
  const m = T.build.primitive({ kind: 'box', w: 1, h: 1, d: 1 }).data;
  T.build.probe({ mesh: m });
  T.build.inspect({ mesh: m });
  const p = T.perf.profile({}).data;
  check('вызовы записаны', p.calls >= 3, String(p.calls));
  check('время измерено', p.totalMs > 0);
  check('вердикт по кадру есть', typeof p.frame.fits === 'boolean');
  const status = T.perf.status({}).data;
  check('состояние профилировщика видно', status.perfSamples > 0);
  check('сброс очищает журнал', T.perf.profile({}).data.calls > 0 && T.perf.reset({}).data.cleared > 0);
}

console.log('\n9. Мост честен про границы');
{
  const T = mk();
  const st = T.voxel.status({}).data;
  check('сказано, что это не мод внутри JVM', /не запускается внутри JVM/.test(st.honest), st.honest);
  check('но данные для хоста готовы', st.voxelReady === true);
  const r = voxelSurfaceReport(wall(4, 4));
  check('и в отчёте тоже про границу', /не мод/.test(r.honest), r.honest);
}

console.log(`\nВОКСЕЛИ И ПРОИЗВОДИТЕЛЬНОСТЬ: ${passed} пройдено, ${failed} провалено`);
if (failed > 0) process.exitCode = 1;

console.log('\n10. Модели в формате Minecraft');
{
  const T = mk();
  const model = { elements: [
    { from: [0, 0, 0], to: [16, 4, 16] },
    { from: [2, 4, 2], to: [4, 20, 4] },
  ] };
  const r = T.voxel.importModel({ model });
  check('модель принята', r.ok === true, r.error && r.error.message);
  check('коробки посчитаны', r.data.elements === 2, String(r.data.elements));
  check('выдан обычный хэндл движка', Boolean(r.data.mesh && r.data.mesh.__kind === 'RatCoreMeshHandle'));
  const p = T.build.probe({ mesh: r.data.mesh }).data;
  check('16 px = 1 м: габарит 1×1.25', Math.abs(p.size.x - 1) < 1e-6 && Math.abs(p.size.y - 1.25) < 1e-6, JSON.stringify(p.size));
  // Геометрия закрыта: иначе проверки формы дадут мусор.
  const d = T.build.inspect({ mesh: r.data.mesh }).data;
  check('геометрия закрыта (watertight)', d.watertight === true, JSON.stringify(d.defects));

  const bad = T.voxel.importModel({ model: { textures: { a: 'x' } } });
  check('не модель — сказано, что именно не так', bad.ok === false && /elements/.test(bad.error.message), bad.error && bad.error.message);
  const broken = T.voxel.importModel({ model: '{ "elements": [ }' });
  check('сломанный JSON объяснён по-человечески', broken.ok === false && /JSON/.test(broken.error.message));
  const empty = T.voxel.importModel({ model: { elements: [{ from: [0, 0, 0], to: [0, 0, 0] }] } });
  check('нулевая коробка не проходит молча', empty.ok === false && /ни одной коробки/.test(empty.error.message), empty.error && empty.error.message);

  const inherited = T.voxel.importModel({ model: { parent: 'block/block', textures: { a: 'x' }, elements: [{ from: [0, 0, 0], to: [8, 8, 8] }] } });
  check('наследование и текстуры честно названы неподдержанными', inherited.data.unsupported.length === 2, JSON.stringify(inherited.data.unsupported));

  const blocks = T.voxel.toBlocks({ mesh: r.data.mesh, resolution: 16 }).data;
  check('обратный путь считает блоки', blocks.blocks.y === 16, JSON.stringify(blocks.blocks));
  check('и предупреждает про лестницу', /лестниц/.test(blocks.advice), blocks.advice);

  const fit = T.voxel.minecraftFit({}).data;
  check('отчёт о совместимости честен: есть и «умеет», и «не умеет»', fit.works.length > 0 && fit.doesNot.length > 0);
  check('чужие ассеты названы прямо', fit.doesNot.some((x) => /чуж/i.test(x.what)));
  check('и про JVM сказано', fit.doesNot.some((x) => /JVM/.test(x.what)));
  check('про «легче ли в Майне» есть ответ по существу', /Блочное — да/.test(fit.easierInMinecraft), fit.easierInMinecraft);
}

console.log(`\nВОКСЕЛИ И ПРОИЗВОДИТЕЛЬНОСТЬ (с моделями): ${passed} пройдено, ${failed} провалено`);
if (failed > 0) process.exitCode = 1;
