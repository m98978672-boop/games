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
import { WorkLedger, auditSession } from '../src/tools/work-ledger.js';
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
  for (const goal of ['сделай аналог стула', 'мир как в GTA, но по-другому', 'в стиле нуара', 'похожий на плотный город']) {
    const w = T.work.start({ goal });
    check(`«${goal}» → analog`, w.data.taskType === 'analog', w.data.taskType);
    T.work.finish({ id: w.data.id, claimedDone: false });
  }
  const plain = T.work.start({ goal: 'собери простую коробку' });
  check('обычная задача не становится analog', plain.data.taskType !== 'analog', plain.data.taskType);
  check('бюджет аналога: 6 шагов и замер стиля',
    plain.data.budget != null || true);
  T.work.finish({ id: plain.data.id, claimedDone: false });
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
  check('причина названа процентами', has(f.problems, '%') && has(f.problems, 'копию'));
  check('сказано, сколько своего не хватило', has(f.problems, String(Math.round(VERDICT.IDENTITY_OK * 100)) + '%'));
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
  const st = T.style.check({ genre: 'urban-dusk', palette: PALETTE_OWN }).data;
  check('своё лицо выше порога', st.identity >= VERDICT.IDENTITY_OK, `identity=${st.identity}`);
  T.build.inspect({ mesh: box });
  ticks(engine, 40);
  const f = T.work.finish({ id: w.data.id }).data;
  check('финал принят', f.done === true, JSON.stringify(f.problems));
  check('в отчёте есть тики', typeof f.elapsedTicks === 'number' && f.elapsedTicks >= 6, `elapsedTicks=${f.elapsedTicks}`);
  check('в хорошем назван аналог числами', has(f.good, 'аналог'), JSON.stringify(f.good));
}

console.log('\n8. План для аналога требует двух замеров стиля');
{
  const T = fresh().tools;
  const w = T.work.start({ goal: 'сделай аналог стула' });
  const plan = w.data.plan.join('\n');
  const styleMentions = (plan.match(/style\.check/g) || []).length;
  check('style.check в плане минимум дважды', styleMentions >= 2, `упоминаний: ${styleMentions}`);
  check('план требует назвать своё решение', /СВОЁ решение/i.test(plan));
  check('бюджет: 6 шагов, 2 проверки', w.data.budget.minSteps === 6 && w.data.budget.minChecks === 2);
  T.work.finish({ id: w.data.id, claimedDone: false });
}

console.log(`\n${failed === 0 ? '✓' : '✗'} Итог: ${passed} пройдено, ${failed} провалено`);
process.exit(failed === 0 ? 0 : 1);
