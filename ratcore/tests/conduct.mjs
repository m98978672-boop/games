// Тест: протокол нарушений — движок замечает плохую работу и доводит до конца.
//
// Проверяем не «функция вернула объект», а поведение:
//
// 1. ПЛОХАЯ РАБОТА НАКАЗЫВАЕТСЯ. Один вызов и «готово» — финал не принят,
//    нарушение записано, уровень растёт.
// 2. ПЛОХАЯ РАБОТА ИМЕЕТ ПОСЛЕДСТВИЯ. На карантине нельзя начинать новую
//    форму — ровно то, чем подменяют работу. Но починка и измерения
//    разрешены всегда: иначе из карантина нет выхода.
// 3. СТАРАНИЕ ЗАСЧИТЫВАЕТСЯ. Шаги делом снимают долги и понижают уровень.
//    Доведённая работа закрывает финал, дырявая — нет.
// 4. ОБМАН НЕ ПРОХОДИТ. Повторное «готово» без шагов не принимается, а
//    обещание проверяется по журналу, а не по словам.
// 5. НАКАЗАНИЕ НЕЛЬЗЯ ОБОЙТИ. Себя простить нельзя, новую форму под чужим
//    карантином не начать, а честная доводка не получает ложных долгов.
//
// Это и есть «мотивация доделать»: единственный способ снять запрет — сделать.

import { createEngine } from '../ratcore.js';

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

// Каждый блок — на своём движке. Протокол считает уровень по всей сессии
// (карантин одной работы держит и остальные — так и задумано), поэтому общий
// движок делал бы блоки зависимыми друг от друга: проверка «стало легче»
// падала бы из-за долгов соседнего блока, а не из-за своей работы.
const mk = () => createEngine({ packs: ['pack:ai-team'] }).tools;
const T0 = mk();

// Коробка, которую переиспользуем как «текущую модель».
const boxMesh = (T) => T.build.primitive({ kind: 'box', w: 0.5, h: 0.5, d: 0.5 }).data;

console.log('1. Ветка conduct.* на месте');
{
  const T = mk();
  const status = T.conduct.status({});
  check('conduct.status отвечает', status.ok, status.ok ? '' : status.error.code);
  check('каталог нарушений с весами есть', status.ok && status.data.catalog.length >= 8,
    status.ok ? String(status.data.catalog.length) : '');
  check('уровни описаны', status.ok && status.data.levels.length === 4);
  check('проверка инструмента заранее работает', T.conduct.can({ tool: 'build.primitive' }).ok);
  check('видно, что разрешено прямо сейчас', status.ok && Array.isArray(status.data.can.allowed) && status.data.can.allowed.includes('build.inspect'));
  const rules = T.work.rules({});
  check('правила по-прежнему доступны', rules.ok && rules.data.rules.length >= 5);
}

console.log('\n2. «Один вызов и готово» — финал не принят');
{
  const T = mk();
  const id = T.work.start({ goal: 'сделай кресло' }).data.id;
  T.build.primitive({ kind: 'box', w: 0.5, h: 0.5, d: 0.5 }, { workId: id });
  const fin = T.work.finish({ id, claimedDone: true });
  check('финал НЕ принят', fin.ok && fin.data.accepted === false, fin.ok ? String(fin.data.accepted) : '');
  check('есть причина и первый шаг', fin.data.answer && fin.data.firstStep);
  check('уровень поднялся до карантина', fin.data.conduct.level === 'quarantine', fin.data.conduct.level);
  check('нарушение «готово без работы» записано',
    fin.data.conduct.debts.some((d) => d.kind === 'empty_claim'), JSON.stringify(fin.data.conduct.debts.map((d) => d.kind)));
  check('нарушение «форму не видели» записано',
    fin.data.conduct.debts.some((d) => d.kind === 'blind_build'));
  check('долги помечены как «делом, не словом»',
    fin.data.conduct.debts.filter((d) => d.kind === 'empty_claim').every((d) => d.manual === true));
}

console.log('\n3. Последствия: новую форму делать нельзя, починку — можно');
{
  const T = mk();
  const id = T.work.start({ goal: 'сделай кресло' }).data.id;
  T.build.primitive({ kind: 'box', w: 0.5, h: 0.5, d: 0.5 }, { workId: id });
  T.work.finish({ id, claimedDone: true });

  const stepsBefore = T.work.audit({ id }).data.steps;
  const blocked = T.build.fromJSON({
    json: { vertices: [[0, 0, 0], [1, 0, 0], [0, 1, 0]], faces: [[0, 1, 2]] },
  }, { workId: id });
  check('новая геометрия заблокирована', blocked.ok === false && blocked.error.code === 'RC-313',
    blocked.ok ? 'прошло' : blocked.error.code);
  check('ошибка объясняет уровень', /карантин/.test(blocked.error.message), blocked.error.message);
  check('ошибка называет, что открывает выход', typeof blocked.error.extra.unlock === 'string' && blocked.error.extra.unlock.length > 10);
  check('в ошибке есть состояние долгов', blocked.error.extra.conduct.debts.length > 0);
  check('ошибка называет первый шаг', Boolean(blocked.error.extra.conduct.firstStep));
  check('отказ протокола не считается шагом работы',
    T.work.audit({ id }).data.steps === stepsBefore,
    `${stepsBefore} → ${T.work.audit({ id }).data.steps}`);
  check('отказ протокола не записан как ошибка инструмента',
    !T.work.audit({ id }).data.problems.some((p) => /не обработана/.test(p)),
    JSON.stringify(T.work.audit({ id }).data.problems));
  check('в отказе есть карта разрешённого', Array.isArray(blocked.error.extra.can.allowed));

  const mesh = boxMesh(T);
  const inspect = T.build.inspect({ mesh }, { workId: id });
  check('измерение разрешено (иначе не выйти)', inspect.ok, inspect.ok ? '' : inspect.error.code);
  const snapshot = T.build.snapshot({ mesh, size: 48 }, { workId: id });
  check('снимок разрешён', snapshot.ok, snapshot.ok ? '' : snapshot.error.code);
  const repair = T.build.bevel({ mesh, width: 0.01 }, { workId: id });
  check('починка формы разрешена', repair.ok, repair.ok ? '' : repair.error.code);

  const levelNow = T.conduct.status({ id }).data.level;
  const blocked2 = T.build.primitive({ kind: 'sphere' }, { workId: id });
  const mustBlock = levelNow === 'quarantine';
  check('запрет согласован с уровнем после починки',
    mustBlock ? blocked2.ok === false : blocked2.ok === true,
    `уровень ${levelNow}, вызов ${blocked2.ok ? 'прошёл' : 'заблокирован'}`);
}

console.log('\n4. Старание засчитывается: долги закрываются делом');
{
  const T = mk();
  const id = T.work.start({ goal: 'сделай деталь' }).data.id;
  T.build.primitive({ kind: 'box', w: 0.5, h: 0.5, d: 0.5 }, { workId: id });
  T.work.finish({ id, claimedDone: true });
  const before = T.conduct.status({ id });
  check('до работы был карантин', before.data.level === 'quarantine', before.data.level);

  // Своя модель: голый куб объёмом 1×1×1 движок справедливо считает монолитом
  // («это не стол и не стул»), а здесь проверяется закрытие долгов делом.
  const mesh = T.build.primitive({ kind: 'box', w: 1, h: 0.5, d: 1 }).data;
  T.build.bevel({ mesh, width: 0.01 }, { workId: id });
  T.build.inspect({ mesh }, { workId: id });
  T.build.probe({ mesh }, { workId: id });
  const shot = T.build.snapshot({ mesh, size: 48 }, { workId: id });
  check('снимок снял долг «форму не видели»',
    shot.violations && shot.violations.some((v) => v.resolved && v.kind === 'blind_build'),
    JSON.stringify(shot.violations || []));

  const mid = T.conduct.status({ id });
  check('уровень понизился', mid.data.level !== 'quarantine', `${before.data.level} → ${mid.data.level}`);
  check('счёт упал', mid.data.score < before.data.score, `${before.data.score} → ${mid.data.score}`);
  check('выполненные шаги закрыли «один вызов вместо работы»',
    !mid.data.debts.some((d) => d.kind === 'one_shot'), JSON.stringify(mid.data.debts.map((d) => d.kind)));
  check('измерение закрыло «сборка без проверки»',
    !mid.data.debts.some((d) => d.kind === 'no_verification'), JSON.stringify(mid.data.debts.map((d) => d.kind)));

  const fin = T.work.finish({ id, claimedDone: true });
  check('теперь финал принят', fin.data.accepted === true, fin.data.answer);
  check('работа признана доведённой', fin.data.done === true);
  check('в ответе о приёме нет устаревших долгов',
    fin.data.conduct.debts.length === 0 && fin.data.conduct.score === 0,
    `score ${fin.data.conduct.score}, долгов ${fin.data.conduct.debts.length}`);
}

console.log('\n5. Повторное «готово» без шагов — отказ без накрутки счёта');
{
  const T = mk();
  const id = T.work.start({ goal: 'сделай кресло' }).data.id;
  T.build.primitive({ kind: 'box', w: 0.3, h: 0.3, d: 0.3 }, { workId: id });
  const first = T.work.finish({ id, claimedDone: true });
  check('первая попытка отклонена с empty_claim',
    first.data.violation && first.data.violation.kind === 'empty_claim', JSON.stringify(first.data.violation));
  const second = T.work.finish({ id, claimedDone: true });
  check('вторая попытка тоже не принята', second.data.accepted === false);
  check('вторая попытка названа повтором, а не новой ошибкой',
    second.data.unchanged === true, JSON.stringify({ unchanged: second.data.unchanged, answer: second.data.answer }));
  check('счёт не вырос от повторного нажатия',
    second.data.conduct.score === first.data.conduct.score,
    `${first.data.conduct.score} → ${second.data.conduct.score}`);
  check('ответ говорит прямо, что делать', /firstStep|шаг/i.test(second.data.answer), second.data.answer);
  const third = T.work.finish({ id, claimedDone: true });
  check('и третья попытка счёт не двигает', third.data.conduct.score === first.data.conduct.score);
}

console.log('\n6. Дырявая модель не прощается');
{
  const T = mk();
  const id = T.work.start({ goal: 'сделай лист' }).data.id;
  const flat = { vertices: [[0, 0, 0], [1, 0, 0], [1, 0, 1], [0, 0, 1]], faces: [[0, 1, 2], [0, 2, 3]] };
  T.build.fromJSON({ json: flat }, { workId: id });
  T.build.inspect({ json: flat }, { workId: id });
  T.build.snapshot({ json: flat, size: 48 }, { workId: id });
  T.build.probe({ json: flat }, { workId: id });
  const fin = T.work.finish({ id, claimedDone: true });
  check('финал не принят: есть дыры', fin.data.accepted === false, fin.data.answer);
  check('долг «модель с дырами» висит', fin.data.conduct.debts.some((d) => d.kind === 'mesh_with_holes'),
    JSON.stringify(fin.data.conduct.debts.map((d) => d.kind)));
  check('честная проверка не снимает долг по дырам', fin.data.conduct.level !== 'clear', fin.data.conduct.level);
  check('текст про открытые рёбра не выдаётся за «нет проверки»',
    !fin.data.conduct.debts.some((d) => d.kind === 'no_verification'),
    JSON.stringify(fin.data.conduct.debts.map((d) => d.kind)));
}

console.log('\n7. Дыры можно закрыть делом — build.fillHoles');
{
  const T = mk();
  const id = T.work.start({ goal: 'закрой оболочку' }).data.id;
  const box = T.build.primitive({ kind: 'box', w: 1, h: 1, d: 1 }, { workId: id });
  const holed = T.build.deleteFaces({ mesh: box.data, faces: [0] }, { workId: id });
  const bad = T.build.inspect({ mesh: holed.data.mesh }, { workId: id });
  check('куб без грани даёт открытые рёбра', bad.data.defects.open > 0, String(bad.data.defects.open));
  check('долг по дырам записан', T.conduct.status({ id }).data.debts.some((d) => d.kind === 'mesh_with_holes'));

  const fixed = T.build.fillHoles({ mesh: holed.data.mesh }, { workId: id });
  check('затяжка дыр работает', fixed.ok, fixed.ok ? '' : fixed.error.code);
  check('затяжка сообщает, сколько граней добавлено', fixed.ok && fixed.data.report.added > 0, JSON.stringify(fixed.data && fixed.data.report));
  const good = T.build.inspect({ mesh: fixed.data.mesh }, { workId: id });
  check('после затяжки открытых рёбер нет', good.data.defects.open === 0, String(good.data.defects.open));
  check('чистая проверка сняла долг по дырам',
    !T.conduct.status({ id }).data.debts.some((d) => d.kind === 'mesh_with_holes'),
    JSON.stringify(T.conduct.status({ id }).data.debts.map((d) => d.kind)));
}

console.log('\n7a. Плоский лист честно говорит, что затяжка не поможет');
{
  const T = mk();
  const id = T.work.start({ goal: 'лист' }).data.id;
  const flat = { vertices: [[0, 0, 0], [1, 0, 0], [1, 0, 1], [0, 0, 1]], faces: [[0, 1, 2], [0, 2, 3]] };
  T.build.fromJSON({ json: flat }, { workId: id });
  const r = T.build.fillHoles({ mesh: T.build.fromJSON({ json: flat }).data.mesh }, { workId: id });
  check('затяжка не врёт про успех на плоском листе', r.ok && r.data.report.added === 0, JSON.stringify(r.data && r.data.report));
  check('подсказка ведёт к толщине, а не по кругу', /толщину|extrude|boolean/i.test(r.data.report.note), r.data.report.note);
}

console.log('\n8. Ошибка не разобрана — нарушение; повтор снимает');
{
  const T = mk();
  const id = T.work.start({ goal: 'фаска' }).data.id;
  const bad = T.build.bevel({ mesh: 'чужой', width: 0.02 }, { workId: id });
  check('ошибка получена', bad.ok === false && bad.error.code === 'RC-101');
  check('ошибка пришла с состоянием долгов', Boolean(bad.error.extra && bad.error.extra.conduct));
  check('нарушение «ошибка не разобрана» записано',
    bad.error.extra.violations.some((v) => v.kind === 'ignored_error'),
    JSON.stringify(bad.error.extra.violations || []));

  const good = T.build.bevel({ mesh: boxMesh(T), width: 0.02 }, { workId: id });
  check('повторный успешный вызов прошёл', good.ok);
  const status = T.conduct.status({ id });
  check('долг снят повтором', !status.data.debts.some((d) => d.kind === 'ignored_error'),
    JSON.stringify(status.data.debts.map((d) => d.kind)));
  check('журнал тоже считает ошибку разобранной',
    !T.work.audit({ id }).data.problems.some((p) => /не обработана/.test(p)),
    JSON.stringify(T.work.audit({ id }).data.problems));
}

console.log('\n8a. Ошибка одного инструмента не прощается успехом другого');
{
  const T = mk();
  const id = T.work.start({ goal: 'правка' }).data.id;
  T.build.primitive({ kind: 'box' }, { workId: id });
  T.build.bevel({ mesh: 'мусор', width: 0.1 }, { workId: id });
  T.build.deform({ mesh: 'мусор-2', bend: 1 }, { workId: id });
  T.build.primitive({ kind: 'box', w: 1, h: 1, d: 1 }, { workId: id });
  const debts = T.conduct.status({ id }).data.debts.filter((d) => d.kind === 'ignored_error');
  check('обе неразобранные ошибки остаются', debts.length >= 1, JSON.stringify(T.conduct.status({ id }).data.debts.map((d) => d.kind)));
  T.build.bevel({ mesh: boxMesh(T), width: 0.01 }, { workId: id });
  const after = T.conduct.status({ id }).data.debts.filter((d) => d.kind === 'ignored_error');
  check('успех bevel снял долг именно bevel', after.length < debts.length, `было ${debts.length}, стало ${after.length}`);
}

console.log('\n9. Обещание проверяется по журналу, а не по словам');
{
  const T = mk();
  const id = T.work.start({ goal: 'сделай деталь' }).data.id;
  const promise = T.conduct.promise({
    id,
    steps: ['build.inspect', 'build.snapshot'],
    reason: 'закрою проверкой и снимком',
  });
  check('обещание записано', promise.ok && promise.data.steps.length === 2);
  check('пустое обещание не принимается',
    (() => { const r = T.conduct.promise({ id }); return r.ok === false && r.error.code === 'RC-309'; })(),
    '');
  check('обещание по чужой работе не принимается',
    (() => { const r = T.conduct.promise({ id: 'нет-такой', steps: ['build.inspect'] }); return r.ok === false; })(), '');

  const mesh = boxMesh(T);
  T.build.inspect({ mesh }, { workId: id });
  const fin = T.work.finish({ id, claimedDone: true });
  check('невыполненный шаг обещания назван',
    fin.data.problems.some((p) => /обещание не выполнено/.test(p)),
    JSON.stringify(fin.data.problems));

  const T2 = mk();
  const id2 = T2.work.start({ goal: 'сделай деталь' }).data.id;
  T2.conduct.promise({ id: id2, steps: ['build.snapshot'] });
  T2.build.snapshot({ mesh: boxMesh(T2), size: 48 }, { workId: id2 });
  const fin2 = T2.work.finish({ id: id2 });
  check('выполненное обещание не висит',
    !fin2.data.problems.some((p) => /обещание не выполнено/.test(p)),
    JSON.stringify(fin2.data.problems));
}

console.log('\n10. Объяснение и снятие по решению пользователя');
{
  const T = mk();
  const id = T.work.start({ goal: 'сделай кресло' }).data.id;
  T.build.primitive({ kind: 'box', w: 0.4, h: 0.4, d: 0.4 }, { workId: id });
  T.work.finish({ id, claimedDone: true });

  const appeal = T.conduct.appeal({ id });
  check('объяснение отвечает «почему»', appeal.ok && appeal.data.why.length > 0);
  check('объяснение говорит «что делать»', appeal.ok && appeal.data.whatToDo.every((x) => x.fix.length > 10));
  check('честная оговорка на месте', appeal.ok && /только делом/.test(appeal.data.honest));

  const debtList = T.conduct.debts({ id });
  check('список долгов с весами', debtList.ok && debtList.data.count > 0 && debtList.data.debts[0].weight > 0);
  check('первый шаг назван', debtList.ok && debtList.data.firstStep.length > 10);

  const noReason = T.conduct.waive({ id });
  check('снятие без причины не работает', noReason.ok === false, noReason.ok ? 'прошло' : '');
  check('запрет остался на месте', T.conduct.status({ id }).data.level === 'quarantine');

  const waived = T.conduct.waive({ id, reason: 'пользователь разрешил оставить как есть — договорились так до релиза' });
  check('снятие по решению пользователя работает', waived.ok && waived.data.waived.length > 0);
  const after = T.conduct.status({ id });
  check('после снятия запретов нет', after.data.blocked.length === 0, JSON.stringify(after.data.blocked));
  check('и счёт тоже чист', after.data.score === 0 && after.data.debts.length === 0,
    `score ${after.data.score}, долгов ${after.data.debts.length}`);
}

console.log('\n11. Себя простить нельзя');
{
  const T = mk();
  const id = T.work.start({ goal: 'сделай кресло' }).data.id;
  T.build.primitive({ kind: 'box' }, { workId: id });
  T.work.finish({ id, claimedDone: true });
  const before = T.conduct.status({ id }).data.score;

  const all = T.conduct.resolve({ id });
  check('снять всё разом нельзя', all.ok === false && all.error.code === 'RC-103', all.ok ? 'прошло' : all.error.code);
  const selfProof = T.conduct.resolve({ id, kind: 'empty_claim', proof: 'я всё понял' });
  check('долг про неделание по слову не снимается',
    selfProof.ok === false && selfProof.error.code === 'RC-313', selfProof.ok ? 'прошло' : selfProof.error.code);
  const noProof = T.conduct.resolve({ id, kind: 'ignored_error' });
  check('без доказательства не снимается', noProof.ok === false);
  check('счёт не изменился', T.conduct.status({ id }).data.score === before, String(T.conduct.status({ id }).data.score));
}

console.log('\n12. Карантин одной работы держит и остальные');
{
  const T = mk();
  const a = T.work.start({ goal: 'первая форма' }).data.id;
  T.build.primitive({ kind: 'box' }, { workId: a });
  T.work.finish({ id: a, claimedDone: true });
  check('первая работа в карантине', T.conduct.status({ id: a }).data.level === 'quarantine');

  const b = T.work.start({ goal: 'вторая форма' }).data.id;
  const fresh = T.build.primitive({ kind: 'sphere' }, { workId: b });
  check('новой работой карантин не обходится', fresh.ok === false && fresh.error.code === 'RC-313',
    fresh.ok ? 'прошло' : fresh.error.code);
  check('отказ называет, где висят долги',
    fresh.ok === false && /work_/.test(String(fresh.error.extra.originWorkId || fresh.error.autoFixHint)),
    JSON.stringify(fresh.error && fresh.error.extra && fresh.error.extra.originWorkId));
  const st = T.conduct.status({ id: b }).data;
  check('свой счёт работы остаётся нулевым', st.ownScore === 0, String(st.ownScore));
  check('уровень честно показывает, откуда он', st.levelFrom === a, String(st.levelFrom));
}

console.log('\n13. Честная работа не получает ложных долгов');
{
  const T = mk();
  // Не «кресло»: кресло требует подлокотников и спинки, а здесь проверяется
  // совсем другое — что честная работа не получает ложных долгов.
  const id = T.work.start({ goal: 'сделай деталь' }).data.id;
  const m = T.build.primitive({ kind: 'box', w: 1, h: 0.5, d: 1 }, { workId: id }).data;
  T.build.inspect({ mesh: m }, { workId: id });
  T.build.probe({ mesh: m }, { workId: id });
  T.build.snapshot({ mesh: m, views: ['front', 'iso', 'top'] }, { workId: id });
  T.build.bevel({ mesh: m, width: 0.02 }, { workId: id });
  T.build.inspect({ mesh: m }, { workId: id });
  T.build.snapshot({ mesh: m, views: ['front', 'iso'] }, { workId: id });
  const fin = T.work.finish({ id, claimedDone: true });
  check('сборки без проверки никто не приписал', !fin.data.conduct.debts.some((d) => d.kind === 'no_verification'),
    JSON.stringify(fin.data.conduct.debts.map((d) => d.kind)));
  check('финал принят', fin.data.accepted === true, fin.data.answer);
}

console.log('\n14. Работа без workId не приписывается чужой');
{
  const T = mk();
  const id = T.work.start({ goal: 'сделай кресло' }).data.id;
  const free = T.build.primitive({ kind: 'box' });
  check('вызов без workId проходит', free.ok);
  check('и не заводит долгов у работы', T.conduct.status({ id }).data.debts.length === 0,
    JSON.stringify(T.conduct.status({ id }).data.debts.map((d) => d.kind)));
}

console.log(`\nПРОТОКОЛ НАРУШЕНИЙ: ${passed} пройдено, ${failed} провалено`);
if (failed > 0) process.exitCode = 1;
