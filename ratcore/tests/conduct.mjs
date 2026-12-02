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
// 4. ОБМАН НЕ ПРОХОДИТ. Повторное «готово» без шагов — отдельное нарушение,
//    а обещание проверяется по журналу, а не по словам.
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

const engine = createEngine({ packs: ['pack:ai-team'] });
const T = engine.tools;

// Коробка, которую переиспользуем как «текущую модель».
const boxMesh = () => T.build.primitive({ kind: 'box', w: 0.5, h: 0.5, d: 0.5 }).data;

console.log('1. Ветка conduct.* на месте');
{
  const status = T.conduct.status({});
  check('conduct.status отвечает', status.ok, status.ok ? '' : status.error.code);
  check('каталог нарушений с весами есть', status.ok && status.data.catalog.length >= 8,
    status.ok ? String(status.data.catalog.length) : '');
  check('уровни описаны', status.ok && status.data.levels.length === 4);
  check('проверка инструмента заранее работает', T.conduct.can({ tool: 'build.primitive' }).ok);
  const rules = T.work.rules({});
  check('правила по-прежнему доступны', rules.ok && rules.data.rules.length >= 5);
}

console.log('\n2. «Один вызов и готово» — финал не принят');
{
  const work = T.work.start({ goal: 'сделай кресло' });
  const id = work.data.id;
  T.build.primitive({ kind: 'box', w: 0.5, h: 0.5, d: 0.5 }, { workId: id });
  const fin = T.work.finish({ id, claimedDone: true });
  check('финал НЕ принят', fin.ok && fin.data.accepted === false, fin.ok ? String(fin.data.accepted) : '');
  check('есть причина и первый шаг', fin.data.answer && fin.data.firstStep);
  check('уровень поднялся до карантина', fin.data.conduct.level === 'quarantine', fin.data.conduct.level);
  check('нарушение «готово без работы» записано',
    fin.data.conduct.debts.some((d) => d.kind === 'empty_claim'), JSON.stringify(fin.data.conduct.debts.map((d) => d.kind)));
  check('нарушение «форму не видели» записано',
    fin.data.conduct.debts.some((d) => d.kind === 'blind_build'));
}

console.log('\n3. Последствия: новую форму делать нельзя, починку — можно');
{
  const work = T.work.start({ goal: 'сделай кресло' });
  const id = work.data.id;
  T.build.primitive({ kind: 'box', w: 0.5, h: 0.5, d: 0.5 }, { workId: id });
  T.work.finish({ id, claimedDone: true });

  const blocked = T.build.fromJSON({
    json: { vertices: [[0, 0, 0], [1, 0, 0], [0, 1, 0]], faces: [[0, 1, 2]] },
  }, { workId: id });
  check('новая геометрия заблокирована', blocked.ok === false && blocked.error.code === 'RC-313',
    blocked.ok ? 'прошло' : blocked.error.code);
  check('ошибка объясняет уровень', /карантин/.test(blocked.error.message), blocked.error.message);
  check('ошибка называет, что открывает выход', typeof blocked.error.extra.unlock === 'string' && blocked.error.extra.unlock.length > 10);
  check('в ошибке есть состояние долгов', blocked.error.extra.conduct.debts.length > 0);
  check('ошибка называет первый шаг', Boolean(blocked.error.extra.conduct.firstStep));

  const mesh = boxMesh();
  const inspect = T.build.inspect({ mesh }, { workId: id });
  check('измерение разрешено (иначе не выйти)', inspect.ok, inspect.ok ? '' : inspect.error.code);
  const snapshot = T.build.snapshot({ mesh, size: 48 }, { workId: id });
  check('снимок разрешён', snapshot.ok, snapshot.ok ? '' : snapshot.error.code);
  const repair = T.build.bevel({ mesh, width: 0.01 }, { workId: id });
  check('починка формы разрешена', repair.ok, repair.ok ? '' : repair.error.code);

  // После трёх разрешённых шагов счёт падает, и если уровень опустился до
  // «предупреждения», запрет снимается сам — это и есть мотивация. Проверяем
  // не «всё ещё заблокировано», а согласованность: заблокировано ровно тогда,
  // когда уровень это предписывает.
  const levelNow = T.conduct.status({ id }).data.level;
  const blocked2 = T.build.primitive({ kind: 'sphere' }, { workId: id });
  const mustBlock = ['quarantine'].includes(levelNow);
  check('запрет согласован с уровнем после починки',
    mustBlock ? blocked2.ok === false : blocked2.ok === true,
    `уровень ${levelNow}, вызов ${blocked2.ok ? 'прошёл' : 'заблокирован'}`);
}

console.log('\n4. Старание засчитывается: долги закрываются делом');
{
  const work = T.work.start({ goal: 'сделай столешницу' });
  const id = work.data.id;
  T.build.primitive({ kind: 'box', w: 0.5, h: 0.5, d: 0.5 }, { workId: id });
  T.work.finish({ id, claimedDone: true });
  const before = T.conduct.status({ id });
  check('до работы был карантин', before.data.level === 'quarantine', before.data.level);

  const mesh = boxMesh();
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

  const fin = T.work.finish({ id, claimedDone: true });
  check('теперь финал принят', fin.data.accepted === true, fin.data.answer);
  check('работа признана доведённой', fin.data.done === true);
}

console.log('\n5. Повторное «готово» — отдельное нарушение');
{
  const work = T.work.start({ goal: 'сделай кресло' });
  const id = work.data.id;
  T.build.primitive({ kind: 'box', w: 0.3, h: 0.3, d: 0.3 }, { workId: id });
  const first = T.work.finish({ id, claimedDone: true });
  check('первая попытка отклонена с empty_claim',
    first.data.violation && first.data.violation.kind === 'empty_claim', JSON.stringify(first.data.violation));
  const second = T.work.finish({ id, claimedDone: true });
  check('вторая попытка отклонена с repeated_claim',
    second.data.violation && second.data.violation.kind === 'repeated_claim', JSON.stringify(second.data.violation));
  check('счёт вырос', second.data.conduct.score > first.data.conduct.score,
    `${first.data.conduct.score} → ${second.data.conduct.score}`);
  check('ответ говорит прямо', /слова не заменяют шаги|закрой/i.test(second.data.answer), second.data.answer);
}

console.log('\n6. Дырявая модель не прощается');
{
  const work = T.work.start({ goal: 'сделай лист' });
  const id = work.data.id;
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
}

console.log('\n7. Дыры закрыты делом — долг снят');
{
  const work = T.work.start({ goal: 'закрой оболочку' });
  const id = work.data.id;
  const flat = { vertices: [[0, 0, 0], [1, 0, 0], [1, 0, 1], [0, 0, 1]], faces: [[0, 1, 2], [0, 2, 3]] };
  T.build.fromJSON({ json: flat }, { workId: id });
  const bad = T.build.inspect({ json: flat }, { workId: id });
  check('плоский лист даёт дефекты', bad.ok && bad.data.defects.open > 0);
  const statusAfterBad = T.conduct.status({ id });
  check('долг по дырам записан', statusAfterBad.data.debts.some((d) => d.kind === 'mesh_with_holes'));

  // Настоящая починка: собираем закрытую коробку и проверяем её.
  const closed = T.build.primitive({ kind: 'box', w: 1, h: 1, d: 1 });
  const good = T.build.inspect({ mesh: closed.data }, { workId: id });
  check('чистая проверка прошла', good.ok && good.data.defects.open === 0);
  const cleared = T.conduct.status({ id });
  check('долг по дырам снят', !cleared.data.debts.some((d) => d.kind === 'mesh_with_holes'),
    JSON.stringify(cleared.data.debts.map((d) => d.kind)));
}

console.log('\n8. Ошибка не разобрана — нарушение; повтор снимает');
{
  const work = T.work.start({ goal: 'фаска' });
  const id = work.data.id;
  const bad = T.build.bevel({ mesh: 'чужой', width: 0.02 }, { workId: id });
  check('ошибка получена', bad.ok === false && bad.error.code === 'RC-101');
  check('ошибка пришла с состоянием долгов', Boolean(bad.error.extra && bad.error.extra.conduct));
  check('нарушение «ошибка не разобрана» записано',
    bad.error.extra.violations.some((v) => v.kind === 'ignored_error'),
    JSON.stringify(bad.error.extra.violations || []));

  const good = T.build.bevel({ mesh: boxMesh(), width: 0.02 }, { workId: id });
  check('повторный успешный вызов прошёл', good.ok);
  const status = T.conduct.status({ id });
  check('долг снят повтором', !status.data.debts.some((d) => d.kind === 'ignored_error'),
    JSON.stringify(status.data.debts.map((d) => d.kind)));
}

console.log('\n9. Обещание проверяется по журналу, а не по словам');
{
  const work = T.work.start({ goal: 'сделай деталь' });
  const id = work.data.id;
  const promise = T.conduct.promise({
    id,
    steps: ['build.inspect', 'build.snapshot'],
    reason: 'закрою проверкой и снимком',
  });
  check('обещание записано', promise.ok && promise.data.steps.length === 2);

  const mesh = boxMesh();
  T.build.inspect({ mesh }, { workId: id });
  const fin = T.work.finish({ id, claimedDone: true });
  check('невыполненный шаг обещания назван',
    fin.data.problems.some((p) => /обещание не выполнено/.test(p)),
    JSON.stringify(fin.data.problems));

  const work2 = T.work.start({ goal: 'сделай деталь' });
  T.conduct.promise({ id: work2.data.id, steps: ['build.snapshot'] });
  T.build.snapshot({ mesh: boxMesh(), size: 48 }, { workId: work2.data.id });
  const fin2 = T.work.finish({ id: work2.data.id });
  check('выполненное обещание не висит',
    !fin2.data.problems.some((p) => /обещание не выполнено/.test(p)),
    JSON.stringify(fin2.data.problems));
}

console.log('\n10. Объяснение и снятие по решению пользователя');
{
  const work = T.work.start({ goal: 'сделай кресло' });
  const id = work.data.id;
  T.build.primitive({ kind: 'box', w: 0.4, h: 0.4, d: 0.4 }, { workId: id });
  T.work.finish({ id, claimedDone: true });

  const appeal = T.conduct.appeal({ id });
  check('объяснение отвечает «почему»', appeal.ok && appeal.data.why.length > 0);
  check('объяснение говорит «что делать»', appeal.ok && appeal.data.whatToDo.every((x) => x.fix.length > 10));
  check('честная оговорка на месте', appeal.ok && /только делом/.test(appeal.data.honest));

  const debtList = T.conduct.debts({ id });
  check('список долгов с весами', debtList.ok && debtList.data.count > 0 && debtList.data.debts[0].weight > 0);
  check('первый шаг назван', debtList.ok && debtList.data.firstStep.length > 10);

  const waived = T.conduct.waive({ id, reason: 'пользователь разрешил' });
  check('снятие по решению пользователя работает', waived.ok && waived.data.waived.length > 0);
  const after = T.conduct.status({ id });
  check('после снятия запретов нет', after.data.blocked.length === 0, JSON.stringify(after.data.blocked));
}

console.log(`\nПРОТОКОЛ НАРУШЕНИЙ: ${passed} пройдено, ${failed} провалено`);
if (failed > 0) process.exitCode = 1;
