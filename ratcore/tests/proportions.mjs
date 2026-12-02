// Тест: движок знает, КАК предмет должен выглядеть, и говорит это сети.
//
// Проблема, которую решаем. Нейросеть умеет вызвать build.primitive и получить
// `ok: true`. Она не умеет того, что умеет человек с детства: посмотреть на
// силуэт и сказать «это не стул». Отсюда — «успешные» модели, на которые
// больно смотреть: табурет вместо стула, стол-тумба, кружка-тарелка.
//
// Что проверяем:
//   1. План работы сразу говорит, из чего предмет состоит и каких высот
//      держаться — знание приходит ДО первой сборки, а не после провала.
//   2. Проверка по числам отличает настоящий предмет от похожего мусора.
//   3. Проверка не придирается: деталь предмета, стилизация и правильная
//      вещь проходят, ложных обвинений нет.
//   4. Несовпадение — это последствие: финал не принимается, появляется долг.

import { createEngine } from '../ratcore.js';
import { SUBJECTS, guessSubject, subjectGuide, checkSubject } from '../src/assets/proportions.js';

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
// Детали собираем на своём движке, чтобы счёт нарушений не мешал.
const parts = () => {
  const T = mk();
  const P = (kind, args) => T.build.primitive({ kind, ...args }).data;
  return { T, P };
};

console.log('1. Движок знает предметы и их числа');
{
  check('каталог предметов не пуст', SUBJECTS.length >= 6, String(SUBJECTS.length));
  check('у каждого есть габарит, детали и проверки',
    SUBJECTS.every((s) => s.size && s.parts.length && s.checks.length));
  check('русские слова узнаются', guessSubject('сделай стул из дерева') === 'chair');
  check('английские тоже', guessSubject('build a wooden table') === 'table');
  check('неизвестное не выдумывается', guessSubject('сделай штуку') === null);
  const guide = subjectGuide('chair');
  check('подсказка говорит, что у стула есть спинка',
    guide.mustHave.includes('backrest'));
  check('подсказка говорит, как это видит человек',
    /спинка/i.test(guide.asPersonSeesIt), guide.asPersonSeesIt);
}

console.log('\n2. Знание приходит в плане — до первой сборки');
{
  const T = mk();
  const st = T.work.start({ goal: 'сделай стул' }).data;
  check('предмет опознан в плане', st.subject && st.subject.id === 'chair');
  check('план называет габарит', Boolean(st.startWith && /0\.45/.test(st.startWith.hint)), JSON.stringify(st.startWith));
  check('план называет, что важно', Array.isArray(st.whatMatters) && st.whatMatters.some((w) => /сидень/i.test(w)),
    JSON.stringify(st.whatMatters));
  check('план говорит, что спинка обязательна', st.whatMatters.some((w) => /спинк/i.test(w)));
  check('в шагах есть сверка с предметом', st.plan.some((p) => /subjectCheck/.test(p)));
  check('в шагах есть ориентиры', st.plan.some((p) => /proportions/.test(p)));

  const unknown = T.work.start({ goal: 'сделай непонятное' }).data;
  check('незнакомый предмет — честно сказано, что ориентиров нет',
    unknown.subject === null && /не опознан/i.test(unknown.note), unknown.note);
  const props = T.build.proportions({ subject: 'chair' });
  check('ориентиры доступны отдельным инструментом', props.ok && props.data.mustHave.length >= 2);
}

console.log('\n3. Настоящий стул проходит, табурет — нет');
{
  const { T, P } = parts();
  const seat = () => P('box', { w: 0.45, h: 0.04, d: 0.45 });
  const leg = () => P('cylinder', { r: 0.022, h: 0.45 });
  const legs = () => {
    const out = [];
    for (const x of [-0.19, 0.19]) for (const z of [-0.19, 0.19]) out.push({ mesh: leg(), offset: [x, 0, z] });
    return out;
  };
  const realChair = T.build.combine({ parts: [{ mesh: seat(), offset: [0, 0.45, 0] }, { mesh: P('box', { w: 0.45, h: 0.42, d: 0.04 }), offset: [0, 0.47, -0.205] }, ...legs()] }).data;
  const stool = T.build.combine({ parts: [{ mesh: seat(), offset: [0, 0.45, 0] }, ...legs()] }).data;

  const ok = checkSubject('chair', T.build.probe({ mesh: realChair }).data);
  check('настоящий стул признан стулом', ok.mismatch === false, ok.verdict);
  const bad = checkSubject('chair', T.build.probe({ mesh: stool }).data);
  check('табурет не признан стулом', bad.mismatch === true, bad.verdict);
  check('и сказано, чего не хватает — спинки',
    bad.fixes.some((f) => /спинк/i.test(f)), JSON.stringify(bad.fixes));
}

console.log('\n4. Стол: ножки и столешница проходят, тумба — нет');
{
  const { T, P } = parts();
  const top = () => P('box', { w: 1.2, h: 0.04, d: 0.8 });
  const leg = () => P('box', { w: 0.06, h: 0.73, d: 0.06 });
  const tlegs = () => {
    const out = [];
    for (const x of [-0.54, 0.54]) for (const z of [-0.34, 0.34]) out.push({ mesh: leg(), offset: [x, 0.365, z] });
    return out;
  };
  const table = T.build.combine({ parts: [{ mesh: top(), offset: [0, 0.75, 0] }, ...tlegs()] }).data;
  const boxTable = T.build.combine({ parts: [{ mesh: P('box', { w: 1.2, h: 0.75, d: 0.8 }), offset: [0, 0.375, 0] }] }).data;
  const slab = P('box', { w: 1.2, h: 0.06, d: 0.8 });

  check('настоящий стол признан столом',
    checkSubject('table', T.build.probe({ mesh: table }).data).mismatch === false);
  const bad = checkSubject('table', T.build.probe({ mesh: boxTable }).data);
  check('сплошная тумба — не стол', bad.mismatch === true, bad.verdict);
  check('и подсказка говорит про пустоту под столешницей',
    bad.fixes.some((f) => /ножк|пустот|тумб|монолит/i.test(f)), JSON.stringify(bad.fixes));
  // Столешницу просят и отдельно, как деталь мебели: за это не наказываем.
  const partOnly = checkSubject('table', T.build.probe({ mesh: slab }).data);
  check('столешница без ножек — законная деталь', partOnly.mismatch === false && partOnly.isPart === true, partOnly.verdict);
}

console.log('\n5. Монолит не выдаётся за предмет');
{
  const { T, P } = parts();
  const cube = P('box', { w: 1, h: 1, d: 1 });
  const r = checkSubject('table', T.build.probe({ mesh: cube }).data);
  check('куб — не стол', r.mismatch === true, r.verdict);
  check('и причина названа прямо: монолит', r.fixes.some((f) => /монолит/i.test(f)), JSON.stringify(r.fixes));
  const chairCube = checkSubject('chair', T.build.probe({ mesh: P('box', { w: 0.45, h: 0.85, d: 0.45 }) }).data);
  check('куб — не стул', chairCube.mismatch === true);
}

console.log('\n6. Проверка не придирается к мелочам');
{
  const { T, P } = parts();
  // Стилизованный, но честный стул: спинка выше, сиденье чуть шире.
  const seat = P('box', { w: 0.5, h: 0.05, d: 0.46 });
  const leg = P('cylinder', { r: 0.03, h: 0.44 });
  const legs = [];
  for (const x of [-0.2, 0.2]) for (const z of [-0.18, 0.18]) legs.push({ mesh: leg, offset: [x, 0, z] });
  const stylized = T.build.combine({ parts: [{ mesh: seat, offset: [0, 0.44, 0] }, { mesh: P('box', { w: 0.5, h: 0.5, d: 0.05 }), offset: [0, 0.51, -0.2] }, ...legs] }).data;
  const r = checkSubject('chair', T.build.probe({ mesh: stylized }).data);
  check('стилизованный стул проходит', r.mismatch === false, r.verdict);
  check('и проверка честно говорит, что не мерила',
    typeof r.honest === 'string' && r.honest.length > 10, r.honest);
}

console.log('\n7. Не тот предмет — последствие, а не запись в лог');
{
  const T = mk();
  const id = T.work.start({ goal: 'сделай стул' }).data.id;
  const seat = T.build.primitive({ kind: 'box', w: 0.45, h: 0.04, d: 0.45 }, { workId: id }).data;
  const leg = T.build.primitive({ kind: 'cylinder', r: 0.022, h: 0.45 }, { workId: id }).data;
  const list = [{ mesh: seat, offset: [0, 0.45, 0] }];
  for (const x of [-0.19, 0.19]) for (const z of [-0.19, 0.19]) list.push({ mesh: leg, offset: [x, 0, z] });
  const stool = T.build.combine({ parts: list }, { workId: id }).data;
  T.build.inspect({ mesh: stool }, { workId: id });
  T.build.probe({ mesh: stool }, { workId: id });
  T.build.snapshot({ mesh: stool, size: 48 }, { workId: id });
  const before = T.work.audit({ id }).data;
  check('технически работа выглядит сделанной', before.checks >= 2 && before.visuals >= 1);
  const fin = T.work.finish({ id, claimedDone: true });
  check('но финал не принят', fin.data.accepted === false, fin.data.answer);
  check('причина названа по-человечески',
    fin.data.problems.some((p) => /не похоже на стул/i.test(p)), JSON.stringify(fin.data.problems));
  check('и сказано, что именно править',
    fin.data.problems.some((p) => /спинк/i.test(p)), JSON.stringify(fin.data.problems));

  const chk = T.build.subjectCheck({ mesh: stool, subject: 'chair' }, { workId: id });
  check('subjectCheck показывает расхождения списком',
    chk.ok && Array.isArray(chk.data.fixes) && chk.data.fixes.length > 0);
  check('и оставляет долг протокола',
    T.conduct.status({ id }).data.debts.some((d) => d.kind === 'unlike_subject'),
    JSON.stringify(T.conduct.status({ id }).data.debts.map((d) => d.kind)));
}

console.log('\n8. Правильная работа проходит и принимается');
{
  const T = mk();
  const id = T.work.start({ goal: 'сделай стул' }).data.id;
  const P = (kind, args) => T.build.primitive({ kind, ...args }, { workId: id }).data;
  const seat = P('box', { w: 0.45, h: 0.04, d: 0.45 });
  const back = P('box', { w: 0.45, h: 0.42, d: 0.04 });
  const leg = P('cylinder', { r: 0.022, h: 0.45 });
  const list = [{ mesh: seat, offset: [0, 0.45, 0] }, { mesh: back, offset: [0, 0.47, -0.205] }];
  for (const x of [-0.19, 0.19]) for (const z of [-0.19, 0.19]) list.push({ mesh: leg, offset: [x, 0, z] });
  const chair = T.build.combine({ parts: list }, { workId: id }).data;
  T.build.inspect({ mesh: chair }, { workId: id });
  T.build.probe({ mesh: chair }, { workId: id });
  T.build.snapshot({ mesh: chair, size: 48 }, { workId: id });
  // Предмет называем явно: работа уже была начата с целью, но инструмент не
  // обязан угадывать по чужому состоянию — пусть скажет прямо, если не понял.
  const chk = T.build.subjectCheck({ mesh: chair, subject: 'chair' }, { workId: id });
  check('сверка с предметом говорит «похоже»',
    chk.ok && chk.data && chk.data.mismatch === false,
    chk.ok ? (chk.data && chk.data.verdict) : chk.error.code);
  const noSubject = T.build.subjectCheck({ mesh: chair });
  check('без предмета инструмент честно отказывается угадывать',
    noSubject.ok === false && noSubject.error.code === 'RC-309', noSubject.ok ? 'прошло' : noSubject.error.code);
  const fin = T.work.finish({ id });
  check('финал принят', fin.data.accepted === true, fin.data.answer);
  check('в ответе есть вердикт по предмету',
    fin.data.subject && fin.data.subject.mismatch === false, JSON.stringify(fin.data.subject && fin.data.subject.verdict));
}

console.log(`\nЗНАНИЕ О ПРЕДМЕТАХ: ${passed} пройдено, ${failed} провалено`);
if (failed > 0) process.exitCode = 1;
