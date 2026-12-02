// Тест: видно ли, ЧТО это, с одного взгляда.
//
// Пропорции (tests/proportions.mjs) отвечают «стул ли это по числам».
// Здесь — второй слой: «видно ли, что это стул». Модель может пройти все
// числа и выглядеть плохо: ножки 8 мм в кадре исчезают, деталь висит в
// воздухе, силуэт слился в блок.
//
// Главное в этом тесте — не столько ловить плохое, сколько НЕ браковать
// хорошее: ложное обвинение хуже пропущенной мелочи, потому что сеть начнёт
// править то, что и так в порядке.

import { createEngine } from '../ratcore.js';
import { readabilityReport, silhouetteMask, widestGap } from '../src/assets/mesh-readability.js';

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
const codes = (r) => r.issues.map((i) => i.code);

// Своя сборка на каждый случай: счёт нарушений не должен влиять на вердикт.
function chairWith(T, { r = 0.022, extra = null, noLegs = false } = {}) {
  const P = (k, a) => T.build.primitive({ kind: k, ...a }).data;
  const list = [{ mesh: P('box', { w: 0.45, h: 0.04, d: 0.45 }), offset: [0, 0.45, 0] },
    { mesh: P('box', { w: 0.45, h: 0.42, d: 0.04 }), offset: [0, 0.47, -0.205] }];
  if (!noLegs) {
    for (const x of [-0.19, 0.19]) for (const z of [-0.19, 0.19]) {
      list.push({ mesh: P('cylinder', { r: r, h: 0.45 }), offset: [x, 0, z] });
    }
  }
  if (extra) list.push(extra(P));
  return T.build.combine({ parts: list }).data;
}
const report = (T, mesh, subject) => T.build.readability({ mesh, subject }).data;

console.log('1. Нормальный стул читается');
{
  const T = mk();
  const r = report(T, chairWith(T), 'chair');
  check('никаких замечаний', r.ok === true, codes(r).join(','));
  check('вердикт человеческий', /читается/.test(r.verdict), r.verdict);
  check('есть числа по каждому виду',
    r.views.front && r.views.side && r.views.top && typeof r.views.front.solidity === 'number');
  check('сказано, чего оценка НЕ делает', /вкус/i.test(r.honest), r.honest.slice(0, 60));
}

console.log('\n2. Проволока вместо ножек — не видно');
{
  const T = mk();
  const r = report(T, chairWith(T, { r: 0.004 }), 'chair');
  check('поймано', codes(r).includes('invisible_detail'), codes(r).join(','));
  check('названа толщина в сантиметрах', /см/.test(r.issues[0].fix), r.issues[0].fix);
  check('и в пикселях кадра', /пиксел/.test(r.issues[0].what), r.issues[0].what);
  check('сказано, какой толщины достаточно', /не тоньше/.test(r.issues[0].fix), r.issues[0].fix);
}

console.log('\n3. Деталь висит в воздухе');
{
  const T = mk();
  const mesh = chairWith(T, { extra: (P) => ({ mesh: P('box', { w: 0.06, h: 0.06, d: 0.06 }), offset: [0.5, 0.9, 0] }) });
  const r = report(T, mesh, 'chair');
  check('поймано', codes(r).includes('floating_part'), codes(r).join(','));
  check('сказано, на какой высоте зазор', /высоте/.test(r.issues[0].fix), r.issues[0].fix);
  check('и что делать', /сдвинь|убери/.test(r.issues[0].fix), r.issues[0].fix);
}

console.log('\n4. Блок вместо предмета');
{
  const T = mk();
  const cube = T.build.primitive({ kind: 'box', w: 0.45, h: 0.85, d: 0.45 }).data;
  const r = report(T, cube, 'chair');
  check('коробка не читается как стул', r.ok === false && codes(r).includes('blocky_silhouette'), codes(r).join(','));
  check('сказано, что нет просвета ни с одной стороны', /просвет/i.test(r.issues[0].what), r.issues[0].what);
}

console.log('\n5. Законные вещи не бракуются');
{
  const T = mk();
  // Плоская столешница: тонкая, просвета нет — но это деталь, а не блок.
  const slab = T.build.primitive({ kind: 'box', w: 1.2, h: 0.06, d: 0.8 }).data;
  check('столешница не «блок»', report(T, slab, 'table').ok === true,
    codes(report(T, slab, 'table')).join(','));

  // Меч законно тонкий: клинок 2 см при длине метр.
  const P = (k, a) => T.build.primitive({ kind: k, ...a }).data;
  const sword = T.build.combine({ parts: [
    { mesh: P('box', { w: 0.02, h: 0.9, d: 0.006 }), offset: [0, 0.05, 0] },
    { mesh: P('box', { w: 0.05, h: 0.15, d: 0.03 }), offset: [0, -0.05, 0] },
    { mesh: P('box', { w: 0.2, h: 0.02, d: 0.03 }), offset: [0, 0.03, 0] },
  ] }).data;
  const sr = report(T, sword, 'sword');
  check('тонкий клинок меча — норма', !codes(sr).includes('invisible_detail'), codes(sr).join(','));
}

console.log('\n6. Отчёт как инструмент: числа, а не «мне не нравится»');
{
  const T = mk();
  const idle = T.build.primitive({ kind: 'box', w: 1, h: 1, d: 1 }).data;
  const r = report(T, idle);
  // Без предмета «сплошной блок» — не приговор: кирпич, ящик, тумба тоже
  // сплошные. Движок не придумывает требование, которого не знает.
  check('без предмета сплошную форму не бракует', r.ok === true, codes(r).join(','));
  const asChair = report(T, idle, 'chair');
  check('а как стул — бракует', codes(asChair).includes('blocky_silhouette'), codes(asChair).join(','));
  check('есть код первой беды для машинной обработки', asChair.worstCode === 'blocky_silhouette', asChair.worstCode);
  check('силуэт измерен пикселями, а не на глаз',
    typeof r.views.front.filled === 'number' && r.views.front.filled > 0 && r.views.front.filled < 1);
}

console.log('\n7. Последствие: нечитаемое не принимается');
{
  const T = mk();
  const id = T.work.start({ goal: 'сделай стул' }).data.id;
  const P = (k, a) => T.build.primitive({ kind: k, ...a }, { workId: id }).data;
  const legs = [];
  for (const x of [-0.19, 0.19]) for (const z of [-0.19, 0.19]) legs.push({ mesh: P('cylinder', { r: 0.004, h: 0.45 }), offset: [x, 0, z] });
  const mesh = T.build.combine({ parts: [
    { mesh: P('box', { w: 0.45, h: 0.04, d: 0.45 }), offset: [0, 0.45, 0] },
    { mesh: P('box', { w: 0.45, h: 0.42, d: 0.04 }), offset: [0, 0.47, -0.205] },
    ...legs,
  ] }, { workId: id }).data;
  T.build.inspect({ mesh }, { workId: id });
  T.build.probe({ mesh }, { workId: id });
  T.build.snapshot({ mesh, size: 48 }, { workId: id });
  const fin = T.work.finish({ id });
  check('финал не принят', fin.data.accepted === false, fin.data.answer);
  check('и сказано, что числа верные, а картинка — нет',
    fin.data.problems.some((p) => /по числам сходится, но с виду не читается/i.test(p)),
    JSON.stringify(fin.data.problems));
  const chk = T.build.subjectCheck({ mesh, subject: 'chair' }, { workId: id });
  check('subjectCheck различает две беды',
    chk.data.proportionsMismatch === false && chk.data.readability.ok === false,
    `proportions=${chk.data.proportionsMismatch} readable=${chk.data.readability.ok}`);
  check('и записывает свой долг',
    T.conduct.status({ id }).data.debts.some((d) => d.kind === 'unreadable_shape'),
    JSON.stringify(T.conduct.status({ id }).data.debts.map((d) => d.kind)));
}

console.log('\n8. Правильный стул по-прежнему принимается');
{
  const T = mk();
  const id = T.work.start({ goal: 'сделай стул' }).data.id;
  const P = (k, a) => T.build.primitive({ kind: k, ...a }, { workId: id }).data;
  const legs = [];
  for (const x of [-0.19, 0.19]) for (const z of [-0.19, 0.19]) legs.push({ mesh: P('cylinder', { r: 0.022, h: 0.45 }), offset: [x, 0, z] });
  const mesh = T.build.combine({ parts: [
    { mesh: P('box', { w: 0.45, h: 0.04, d: 0.45 }), offset: [0, 0.45, 0] },
    { mesh: P('box', { w: 0.45, h: 0.42, d: 0.04 }), offset: [0, 0.47, -0.205] },
    ...legs,
  ] }, { workId: id }).data;
  T.build.inspect({ mesh }, { workId: id });
  T.build.probe({ mesh }, { workId: id });
  T.build.snapshot({ mesh, size: 48 }, { workId: id });
  const fin = T.work.finish({ id });
  check('принят', fin.data.accepted === true, JSON.stringify(fin.data.problems));
  check('нет долгов про форму',
    !T.conduct.status({ id }).data.debts.some((d) => d.kind === 'unreadable_shape' || d.kind === 'unlike_subject'));
}

console.log('\n9. Силуэт считается честно');
{
  const T = mk();
  const r = report(T, chairWith(T), 'chair');
  // У стула сбоку обязан быть просвет между ног — это и есть «видно, что стул».
  check('сбоку просвет между ног есть', r.views.side.widestGap > 0.1, String(r.views.side.widestGap));
  check('сверху стул сплошной — так и должно быть', r.views.top.widestGap === 0, String(r.views.top.widestGap));
  check('сплошность сбоку заметно ниже, чем сверху',
    r.views.side.solidity < r.views.top.solidity,
    `${r.views.side.solidity} vs ${r.views.top.solidity}`);
}

console.log(`\nЧИТАЕМОСТЬ СИЛУЭТА: ${passed} пройдено, ${failed} провалено`);
if (failed > 0) process.exitCode = 1;
