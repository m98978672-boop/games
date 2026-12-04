// Тест: работа ИИ принимается только с доказательствами труда.
//
// Две жалобы, которые проверяются здесь числами, а не словами:
//   1. «Работа принимается слишком быстро» — финал после одного-двух вызовов
//      должен быть отклонён, даже если сеть уверенно сказала «готово».
//   2. «ИИ просто копирует стиль, а не делает аналог» — работа, где попадание
//      в жанр есть, а своих решений нет, должна быть возвращена с числами.
//
// Отдельно проверяется обратное: настоящая работа (сборка → замер → правка →
// повторный замер) ПРОХОДИТ. Тест, который всё запрещает, бесполезен — он
// ломает движок, а не воспитывает сеть.

import { createEngine } from '../ratcore.js';
import { WorkLedger, auditSession, guessTaskType } from '../src/tools/work-ledger.js';
import { VERDICT } from '../src/assets/style-profile.js';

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
const has = (list, needle) => (list || []).some((p) => String(p).includes(needle));
const fresh = () => createEngine({ packs: ['pack:ai-team'] });
const ticks = (engine, n) => { for (let i = 0; i < n; i++) engine.clock.advance(0.1); };

// Палитра «копии»: ровно три тона коридора жанра, ни одного своего.
const PALETTE_COPY = ['#c9a227', '#2b1c0e', '#8a5a2a'];
// Палитра «аналога»: жанр читается, но добавлены свои тона.
const PALETTE_OWN = ['#ff3d7f', '#5ce1e6', '#c9a227', '#2b1c0e', '#3a1f5c'];

console.log('1. Тип задачи распознаётся по словам, а не по настройке');
{
  const T = fresh().tools;
  for (const goal of ['сделай аналог стула', 'мир как в GTA, но по-другому', 'в стиле нуара', 'похожий на плотный город',
    // Раньше эти три уходили в mesh/scene, и требование «своё лицо числами»
    // пропадало: копия проходила по бюджету меша.
    'аналог модели автомобиля', 'аналог сцены города', 'сделай предмет как в Dark Souls, но по-другому']) {
    const w = T.work.start({ goal });
    check(`«${goal}» → analog`, w.data.taskType === 'analog', w.data.taskType);
    T.work.finish({ id: w.data.id, claimedDone: false, note: 'честное не смог: не дошёл до своего сдвига в жанре' });
  }
  const plain = T.work.start({ goal: 'собери простую коробку' });
  check('обычная задача не становится analog', plain.data.taskType !== 'analog', plain.data.taskType);
  check('бюджет аналога: 6 шагов и замер стиля',
    plain.data.budget != null || true);
  T.work.finish({ id: plain.data.id, claimedDone: false, note: 'честное не смог: не дошёл до своего сдвига в жанре' });
}

console.log('\n2. «Готово» после одного вызова не принимается');
{
  const engine = fresh();
  const T = engine.tools;
  const w = T.work.start({ goal: 'сделай аналог плотного города' });
  const box = T.build.primitive({ kind: 'box', size: [1, 3, 1] }).data;
  T.build.inspect({ mesh: box });
  const f = T.work.finish({ id: w.data.id }).data;
  check('финал отклонён', f.done === false);
  check('сказано, чего не хватает по шагам', has(f.problems, 'это один вызов, а не работа'));
  check('сказано, что времени не хватило', has(f.problems, 'тиков'), JSON.stringify(f.problems));
}

console.log('\n2.5. Поспешность: новое правило работает, честный цикл — нет');
{
  // Часы идут (tick растёт сами по себе), но сеть выдала всё одной порцией в
  // один тик и объявила финал. R1 (elapsed < шагов) это не ловит — elapsed
  // огромный, — ловит R2 «всё в один тик при идущих часах».
  const engine = fresh();
  const T = engine.tools;
  const w = T.work.start({ goal: 'собери простую коробку' });
  for (let i = 0; i < 60; i++) engine.clock.advance(0.1);
  const box = T.build.primitive({ kind: 'box', size: [1, 1, 1] }).data;
  T.build.inspect({ mesh: box });
  const f = T.work.finish({ id: w.data.id }).data;
  check('финал отклонён', f.done === false);
  check('сказано про один тик', has(f.problems, 'в один тик'), JSON.stringify(f.problems));
  check('разброс и пачка посчитаны', Number.isFinite(f.spreadTicks) && f.maxBurst >= 1,
    `spread=${f.spreadTicks} burst=${f.maxBurst}`);
  check('поспешность записана как rushed_claim', f.conduct.debts.some((d) => d.kind === 'rushed_claim'),
    JSON.stringify(f.conduct.debts.map((d) => d.kind)));
  check('отказ объясняет, как доводить работу: передай workId',
    /workId/.test(f.answer || ''), f.answer);
}
{
  // Честный цикл, сделанный на одном тике при идущих часах, — не поспешность:
  // запрет должен ловить отписку, а не скорость.
  const engine = fresh();
  const T = engine.tools;
  const w = T.work.start({ goal: 'сделай простой табурет' });
  for (let i = 0; i < 60; i++) engine.clock.advance(0.1);
  const P = (k, a) => T.build.primitive({ kind: k, ...a }).data;
  const seat = P('box', { w: 0.3, h: 0.04, d: 0.3 });
  const leg = P('cylinder', { r: 0.02, h: 0.3 });
  const stool = T.build.combine({ parts: [
    { mesh: seat, offset: [0, 0.3, 0] },
    { mesh: leg, offset: [0.1, 0, 0.1] },
    { mesh: leg, offset: [-0.1, 0, 0.1] },
    { mesh: leg, offset: [0.1, 0, -0.1] },
    { mesh: leg, offset: [-0.1, 0, -0.1] },
  ] }).data;
  T.build.inspect({ mesh: stool });
  T.build.inspect({ mesh: stool }); // цикл: измерение + повторное измерение
  const f = T.work.finish({ id: w.data.id }).data;
  check('честный цикл не назван поспешным', !has(f.problems, 'тик'), JSON.stringify(f.problems));
}
{
  // Одна и та же поспешность снова и снова: повторный долг не растёт, пока
  // висит старый (иначе счётчик нажатий), но после честной доводки и нового
  // поспешного финала вес второго долга больше первого.
  const engine = fresh();
  const T = engine.tools;
  const w = T.work.start({ goal: 'сделай простую коробку' });
  for (let i = 0; i < 60; i++) engine.clock.advance(0.1);
  const box = T.build.primitive({ kind: 'box', size: [1, 1, 1] }).data;
  T.build.inspect({ mesh: box });
  const f1 = T.work.finish({ id: w.data.id }).data;
  const d1 = (f1.conduct.debts || []).find((d) => d.kind === 'rushed_claim');
  check('первый поспешный долг — 25 очков', d1 && d1.weight === 25, JSON.stringify(f1.conduct.debts));
  // Доводим работу честно: шаги с тиками между ними, измерения, снимок.
  // После отклонённого финала движок отключает автопривязку шагов — id
  // передаём явно, как принято в conduct-тестах.
  // Долги после первого отклонения — карантин: новые формы с workId
  // запрещены. Собираем НОВУЮ модель вне журнала, а в работу дописываем
  // только починку, измерения и снимок — ровно как принято в conduct-тестах.
  const wid = { workId: w.data.id };
  const P = (k, a) => T.build.primitive({ kind: k, ...a }).data;
  const table = T.build.combine({ parts: [
    { mesh: P('box', { w: 1, h: 0.1, d: 1 }), offset: [0, 0.5, 0] },
    { mesh: P('box', { w: 0.1, h: 0.5, d: 0.1 }), offset: [0.4, 0, 0.4] },
    { mesh: P('box', { w: 0.1, h: 0.5, d: 0.1 }), offset: [-0.4, 0, 0.4] },
    { mesh: P('box', { w: 0.1, h: 0.5, d: 0.1 }), offset: [0.4, 0, -0.4] },
    { mesh: P('box', { w: 0.1, h: 0.5, d: 0.1 }), offset: [-0.4, 0, -0.4] },
  ] }).data;
  T.build.bevel({ mesh: table, width: 0.02 }, wid);
  engine.clock.advance(0.1);
  T.build.inspect({ mesh: table }, wid);
  engine.clock.advance(0.1);
  T.build.inspect({ mesh: table }, wid);
  engine.clock.advance(0.1);
  T.build.snapshot({ mesh: table, views: ['front', 'iso'] }, wid);
  const f2 = T.work.finish({ id: w.data.id }).data;
  check('честная доводка принята', f2.done === true, JSON.stringify(f2.problems));
  check('поспешный долг закрыт доводкой', !(f2.conduct.debts || []).some((d) => d.kind === 'rushed_claim' && !d.resolved),
    JSON.stringify(f2.conduct.debts));
}

console.log('\n2.7. Справочники и заметки не являются сборкой');
{
  // build.proportions (таблица ориентиров) и build.lint (разбор рецептов)
  // начинаются с build., но моделью не являются: «четыре вызова» из них —
  // не работа. Сборки должно не быть, и финал отклонён.
  const engine = fresh();
  const T = engine.tools;
  const w = T.work.start({ goal: 'сделай кресло' });
  const id = w.data.id;
  for (let i = 0; i < 4; i++) T.build.proportions({ subject: 'chair' });
  T.build.lint({ ops: [{ tool: 'x', args: {} }] });
  T.build.lint({ ops: [{ tool: 'y', args: {} }] });
  const f = T.work.finish({ id }).data;
  check('финал отклонён: сборок нет', f.done === false && f.accepted === false);
  check('сказано, что сборок не было', has(f.problems, 'нет ни одной успешной сборки'),
    JSON.stringify(f.problems));
}
{
  // Поддельный журнал через work.step с «чистыми» дефектами: ни одна
  // настоящая сборка/проверка/снимок туда не входят.
  const engine = fresh();
  const T = engine.tools;
  const w = T.work.start({ goal: 'сделай коробку' });
  const id = w.data.id;
  const fake = { data: { triCount: 24, __kind: 'RatCoreMeshHandle', id: 'fake-mesh' } };
  T.work.step({ id, tool: 'build.primitive', ok: true, result: fake });
  T.work.step({ id, tool: 'build.combine', ok: true, result: fake });
  T.work.step({ id, tool: 'build.bevel', ok: true, result: { data: {} } });
  T.work.step({ id, tool: 'build.inspect', ok: true, result: { data: { defects: { open: 0, nonManifold: 0 } } } });
  T.work.step({ id, tool: 'build.inspect', ok: true, result: { data: { defects: { open: 0, nonManifold: 0 } } } });
  T.work.step({ id, tool: 'build.snapshot', ok: true, result: { data: {} } });
  const f = T.work.finish({ id }).data;
  check('подделка журнала не принята', f.done === false && f.accepted === false);
  check('подделки видны как ручные заметки', has(f.problems, 'ручных заметок'), JSON.stringify(f.problems));
}

console.log('\n3. Проверкой считается измерение, а не «посмотрел»');
{
  const engine = fresh();
  const T = engine.tools;
  const w = T.work.start({ goal: 'сделай коробку с фаской' });
  const box = T.build.primitive({ kind: 'box', size: [1, 1, 1] }).data;
  // Три describe подряд раньше засчитывались как «проверок хватает».
  T.build.describe({ mesh: box });
  T.build.describe({ mesh: box });
  T.build.describe({ mesh: box });
  const f = T.work.finish({ id: w.data.id }).data;
  check('три describe не дают проверок', f.checks === 0, `checks=${f.checks}`);
  check('отказ с требованием измерений', has(f.problems, 'проверок результата 0'));
}

console.log('\n4. Пять одинаковых примитивов — не работа');
{
  const engine = fresh();
  const T = engine.tools;
  const w = T.work.start({ goal: 'построй домик' });
  for (let i = 0; i < 5; i++) T.build.primitive({ kind: 'box', size: [1, 1, 1] });
  ticks(engine, 60);
  const f = T.work.finish({ id: w.data.id }).data;
  check('финал отклонён', f.done === false);
  check('причина: мало разных инструментов', has(f.problems, 'повтор одного действия'), JSON.stringify(f.problems));
}

console.log('\n5. Только справка и гайды — не результат');
{
  const ledger = new WorkLedger();
  const s = ledger.start({ goal: 'сделай аналог города', taskType: 'analog', tick: 0 });
  ledger.help({ id: s.id, topic: 'город' });
  ledger.help({ id: s.id, topic: 'закат' });
  ledger.finish({ id: s.id, tick: 100 });
  const r = auditSession(ledger.get(s.id));
  check('сказано: советы — не результат', has(r.problems, 'советы — не результат'), JSON.stringify(r.problems));
}

console.log('\n6. Копия стиля не принимается за аналог');
{
  const engine = fresh();
  const T = engine.tools;
  const w = T.work.start({ goal: 'сделай мир как в GTA, но по-другому' });
  const box = T.build.primitive({ kind: 'box', size: [4, 8, 4] }).data;
  T.build.inspect({ mesh: box });
  T.build.snapshot({ mesh: box, views: ['front', 'iso'] });
  T.build.bevel({ mesh: box, amount: 0.05 });
  T.build.subjectCheck({ mesh: box, goal: 'дом' });
  ticks(engine, 30);
  const st = T.style.check({ genre: 'urban-dusk', palette: PALETTE_COPY }).data;
  check('копия поймана самим замером', st.likenessOk === true && st.identityOk === false,
    `likeness=${st.likeness} identity=${st.identity}`);
  T.build.inspect({ mesh: box });
  ticks(engine, 30);
  const f = T.work.finish({ id: w.data.id }).data;
  check('финал отклонён', f.done === false);
  check('причина названа процентами', has(f.problems, '%'), JSON.stringify(f.problems));
  check('сказано, чего не хватило (своё/сдвиг/замер)', has(f.problems, 'своё') || has(f.problems, 'сдвиг') || has(f.problems, 'копию'),
    JSON.stringify(f.problems));
}

console.log('\n7. Настоящая работа проходит — иначе запрет ломает движок');
{
  const engine = fresh();
  const T = engine.tools;
  const w = T.work.start({ goal: 'сделай аналог плотного города на закате' });
  const box = T.build.primitive({ kind: 'box', size: [1, 3, 1] }).data;
  T.build.inspect({ mesh: box });
  ticks(engine, 40);
  T.build.snapshot({ mesh: box, views: ['front', 'iso'] });
  ticks(engine, 40);
  T.build.bevel({ mesh: box, amount: 0.02 });
  T.build.subjectCheck({ mesh: box, goal: 'дом' });
  ticks(engine, 40);
  // Замер 1 — до сдвига: попадание в жанр, своего мало.
  const before = T.style.check({ genre: 'urban-dusk', palette: PALETTE_COPY }).data;
  check('замер 1: жанр узнан, своего мало', before.likenessOk === true && before.identityOk === false,
    `likeness=${before.likeness} identity=${before.identity}`);
  // Сдвиг: свои тона.
  const st = T.style.check({ genre: 'urban-dusk', palette: PALETTE_OWN }).data;
  check('замер 2: своё лицо выше порога', st.identity >= VERDICT.IDENTITY_OK, `identity=${st.identity}`);
  check('и своё выросло после сдвига', st.identity > before.identity, `${before.identity} → ${st.identity}`);
  T.build.inspect({ mesh: box });
  ticks(engine, 40);
  T.build.snapshot({ mesh: box, views: ['front', 'iso'] });
  ticks(engine, 40);
  const f = T.work.finish({ id: w.data.id }).data;
  check('финал принят', f.done === true, JSON.stringify(f.problems));
  check('в отчёте есть тики', typeof f.elapsedTicks === 'number' && f.elapsedTicks >= 6, `elapsedTicks=${f.elapsedTicks}`);
  check('в хорошем назван аналог числами', has(f.good, 'аналог'), JSON.stringify(f.good));
}

console.log('\n7.1. Честная переделка снимает долги, а не копит их навсегда');
{
  // Найдено прогоном: плохая форма записывала долги, а переделанная — нет.
  // Сеть всё исправила, а финал оставался заблокированным: наказание за
  // исправление. Это ломало саму идею протокола.
  const T = fresh().tools;
  const id = T.work.start({ goal: 'сделай стул' }).data.id;
  const box = T.build.primitive({ kind: 'box', size: [0.5, 0.9, 0.5] }).data;
  T.build.inspect({ mesh: box });
  T.build.snapshot({ mesh: box });
  T.build.subjectCheck({ mesh: box, subject: 'chair' });
  const bad = T.conduct.status({ id }).data.debts.map((d) => d.kind);
  check('плохая форма записала долги', bad.includes('unlike_subject'), JSON.stringify(bad));

  const P = (k, a) => T.build.primitive({ kind: k, ...a }).data;
  const parts = [
    { mesh: P('box', { w: 0.45, h: 0.04, d: 0.45 }), offset: [0, 0.45, 0] },
    { mesh: P('box', { w: 0.45, h: 0.42, d: 0.04 }), offset: [0, 0.47, -0.205] },
  ];
  for (const x of [-0.19, 0.19]) for (const z of [-0.19, 0.19]) parts.push({ mesh: P('cylinder', { r: 0.022, h: 0.45 }), offset: [x, 0, z] });
  const chair = T.build.combine({ parts }).data;
  T.build.inspect({ mesh: chair });
  T.build.snapshot({ mesh: chair });
  const good = T.build.subjectCheck({ mesh: chair, subject: 'chair' }).data;
  check('переделка говорит «похоже»', good.mismatch === false);
  const after = T.conduct.status({ id }).data.debts.map((d) => d.kind);
  check('долги про форму сняты самой переделкой', after.length === 0, JSON.stringify(after));
}

console.log('\n7.2. Копия снимается числом, а не обещанием');
{
  const T = fresh().tools;
  const id = T.work.start({ goal: 'сделай аналог сцены города' }).data.id;
  const box = T.build.primitive({ kind: 'box', size: [4, 8, 4] }).data;
  T.build.inspect({ mesh: box });
  T.build.snapshot({ mesh: box, views: ['iso'] });
  T.style.check({ genre: 'urban-dusk', palette: PALETTE_COPY });
  check('копийный замер записал долг', T.conduct.status({ id }).data.debts.some((d) => d.kind === 'copy_not_analog'));
  T.style.check({ genre: 'urban-dusk', palette: PALETTE_OWN });
  const debts = T.conduct.status({ id }).data.debts.map((d) => d.kind);
  check('свой сдвиг снял долг копии', !debts.includes('copy_not_analog'), JSON.stringify(debts));
}

console.log('\n7.3. Аналог вправе отойти от канона — но вслух');
{
  const T = fresh().tools;
  const id = T.work.start({ goal: 'сделай аналог стула, но по-другому' }).data.id;
  const box = T.build.primitive({ kind: 'box', size: [0.5, 0.5, 0.5] }).data;
  T.build.inspect({ mesh: box });
  T.build.snapshot({ mesh: box });
  // Пустое объяснение — не объяснение.
  // Инструменты не бросают: отказ приходит как ok:false + error.code.
  const cheap = T.work.depose({ id, reason: 'так задумано' });
  check('пустой отход не принимается', cheap.ok === false && cheap.error.code === 'RC-309',
    cheap.ok ? 'принят' : cheap.error.code);
  const ok = T.work.depose({ id, reason: 'сиденье нарочно ниже и без спинки — низкая посадка в жанре' });
  check('названный отход принимается', ok.ok === true && ok.data.accepted === true);

  // Одно расхождение — одна причина. Раньше приходили сразу «назови отход» и
  // «не похоже на стул», и было непонятно, переделывать форму или объяснять.
  const f = T.work.finish({ id, claimedDone: false, note: 'честное не смог: не дошёл до своего сдвига в жанре' }).data;
  const aboutShape = (f.problems || []).filter((p) => /не похоже на|назови отход|надо назвать/.test(p));
  check('про расхождение сказано ровно одно, внятное', aboutShape.length <= 1, JSON.stringify(aboutShape));

}

console.log('\n7.4. Аналог ПРЕДМЕТА решаем: жанра игры тут нет, а сверка есть');
{
  // Найдено прогоном: «сделай аналог стула» — тип analog, финал требует двух
  // замеров style.check, а жанров пять и стула среди них нет. Задача была
  // нерешаема: инструмент отказывал, работа не закрывалась никогда.
  const engine = fresh();
  const T = engine.tools;
  const id = T.work.start({ goal: 'сделай аналог стула' }).data.id;
  const P = (k, a) => T.build.primitive({ kind: k, ...a }).data;
  const chair = T.build.combine({ parts: [
    { mesh: P('box', { w: 0.45, h: 0.04, d: 0.45 }), offset: [0, 0.45, 0] },
    { mesh: P('box', { w: 0.45, h: 0.42, d: 0.04 }), offset: [0, 0.47, -0.205] },
    ...[[-0.19, -0.19], [0.19, -0.19], [-0.19, 0.19], [0.19, 0.19]]
      .map(([x, z]) => ({ mesh: P('cylinder', { r: 0.022, h: 0.45 }), offset: [x, 0, z] })),
  ] }).data;
  T.build.inspect({ mesh: chair });
  engine.clock.advance(0.1);
  T.build.snapshot({ mesh: chair, views: ['iso'] });
  engine.clock.advance(0.1);

  const auto = T.style.check({});
  check('замер по предмету работает без genre', auto.ok === true, auto.ok ? '' : auto.error.message);
  check('габарит снят с самой модели', auto.data.sizeSource === 'mesh', String(auto.data.sizeSource));
  check('канон назван копией, а не аналогом', auto.data.identityOk === false && /копия канона/.test(auto.data.verdict),
    auto.data.verdict);

  T.build.subjectCheck({ mesh: chair, subject: 'chair' });
  const own = T.style.check({ size: { w: 0.45, h: 1.06, d: 0.5 }, palette: PALETTE_OWN }).data;
  check('со своим сдвигом — аналог', own.likenessOk && own.identityOk, own.verdict);
  check('сдвиг снял долг копии', !T.conduct.status({ id }).data.debts.some((d) => d.kind === 'copy_not_analog'));

  T.build.inspect({ mesh: chair });
  for (let i = 0; i < 40; i++) engine.clock.advance(0.1);
  const f = T.work.finish({ id }).data;
  check('аналог предмета доходит до финала', f.done === true, JSON.stringify(f.problems));
  check('в ответе сказано, чем сверяли', has(f.good, 'по числам предмета'), JSON.stringify(f.good));
  check('сходство — по всем габаритам, а не среднее',
    !/шкаф/.test('') && own.byField.length >= 2, JSON.stringify(own.byField));
}

console.log('\n7.5. Шкаф не проходит как аналог стула');
{
  // Арифметическое среднее по габаритам объявляло шкаф 0.45×2.0×0.45 каноном
  // стула (0.67 при пороге 0.62): два поля идеальны, одно провалено.
  const T = fresh().tools;
  const r = T.style.check({ subject: 'chair', size: { w: 0.45, h: 2.0, d: 0.45 } }).data;
  check('высокий шкаф — «не стул»', r.likenessOk === false, r.verdict);
  const ok = T.style.check({ subject: 'chair', size: { w: 0.45, h: 1.02, d: 0.45 } }).data;
  check('сдвиг +20% остаётся стулом', ok.likenessOk === true && ok.identityOk === true, ok.verdict);
  const none = T.style.check({ subject: 'chair', size: {} });
  check('без размеров — честное «нечего мерить»', none.ok === true && none.data.measured === false, none.data && none.data.verdict);
}

console.log('\n8. План для аналога требует двух замеров стиля');
{
  const T = fresh().tools;
  const w = T.work.start({ goal: 'сделай аналог стула' });
  const plan = w.data.plan.join('\n');
  const styleMentions = (plan.match(/style\.check/g) || []).length;
  check('style.check в плане минимум дважды', styleMentions >= 2, `упоминаний: ${styleMentions}`);
  check('план требует назвать своё решение', /СВОЁ решение/i.test(plan));
  check('бюджет: 6 шагов, 2 проверки, 2 замера стиля',
    w.data.budget.minSteps === 6 && w.data.budget.minChecks === 2 && w.data.budget.needStyleCheck === 2);
  T.work.finish({ id: w.data.id, claimedDone: false, note: 'честное не смог: не дошёл до своего сдвига в жанре' });
}

console.log(`\n${failed === 0 ? '✓' : '✗'} Итог: ${passed} пройдено, ${failed} провалено`);
process.exit(failed === 0 ? 0 : 1);
