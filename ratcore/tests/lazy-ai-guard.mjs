// Тест: защита от ленивого ИИ — движок ловит «поиск волшебной кнопки»,
// застой и работу без доказательств, и закрывает выход к «готово».
//
// Задача: движок замечает плохую работу и создаёт последствия (долги),
// выход из которых — только конкретное дело. Текстовые клятвы не считаются.
// Проверяем не «инструмент отвечает», а поведение:
//
// 1. СПАМ ГАШЕН. Тот же замер теми же аргументами подряд — стоп на 4-м
//    вызове и долг. Одинаковая СБОРКА (четыре ножки стула) — работа, спамом
//    не считается и не блокируется.
// 2. ЗАСТОЙ ВИДЕН. Пять подряд вызовов без единого шага труда — долг.
//    Шаг труда (build.*) его закрывает.
// 3. СНИМОК ДОЛЖЕН БЫТЬ СВЕЖИМ. Снимок до последней правки — финал не
//    принят, пока кадр не переснят.
// 4. ПОЧИНКА СЛЕПА НЕ ПРОХОДИТ. Правка без единого измерения — долг;
//    измерение после правки его закрывает.
// 5. ПРОВЕРКИ-ПРИЗРАКИ ВИДНЫ. Две одинаковые проверки без чисел дефектов —
//    долг; разные углы — нет.
// 6. СЛОВО ≠ ДОКАЗАТЕЛЬСТВО. «Проверил» без проверки в журнале — долг.
//    Цель, которую нельзя проверить, — долг-предупреждение сразу при старте.
// 7. ДЕЛО ЗАКРЫВАЕТ, СЛОВО — НЕТ. Долги spam_action / stalled_claim /
//    unbacked_claim / unverifiable_goal не снимаются через conduct.resolve
//    (только делом или conduct.waive решением пользователя).
// 8. ОТЧЁТЫ ЧЕСТНЫ. conduct.claims считает попытки «готово», work.evidence
//    сводит доказательства, conduct.report даёт сводку по всей сессии.
//
// Каждый блок — на своём движке: протокол считает уровень по сессии целиком.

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

const mk = () => createEngine({ packs: ['pack:ai-team'] }).tools;
const has = (list, needle) => (list || []).some((p) => String(p).includes(needle));

console.log('1. Спам измерений гашен, одинаковая сборка — нет');
{
  const T = mk();
  const id = T.work.start({ goal: 'сделай коробку' }).data.id;
  const mesh = T.build.primitive({ kind: 'box', w: 0.5, h: 0.5, d: 0.5 }, { workId: id }).data;
  const i1 = T.build.inspect({ mesh }, { workId: id });
  const i2 = T.build.inspect({ mesh }, { workId: id });
  const i3 = T.build.inspect({ mesh }, { workId: id });
  const i4 = T.build.inspect({ mesh }, { workId: id });
  check('первые три одинаковых замера проходят', i1.ok && i2.ok && i3.ok);
  check('четвёртый не выполняется — RC-313', i4.ok === false && i4.error.code === 'RC-313', JSON.stringify(i4.error));
  check('долг spam_action записан',
    T.conduct.status({ id }).data.debts.some((d) => d.kind === 'spam_action'));
  const probe = T.build.probe({ mesh }, { workId: id });
  check('другой инструмент — шаг вперёд, не спам', probe.ok === true);
  check('смена серии закрыла спам-долг делом',
    !T.conduct.status({ id }).data.debts.some((d) => d.kind === 'spam_action'));
  // Четыре одинаковые детали в одной сборке — нормальная работа.
  const eng = createEngine({ packs: ['pack:ai-team'] });
  const T2 = eng.tools;
  const id2 = T2.work.start({ goal: 'сделай табурет' }).data.id;
  let partsOk = true;
  for (let i = 0; i < 4; i++) {
    const r = T2.build.primitive({ kind: 'cylinder', r: 0.02, h: 0.3 }, { workId: id2 });
    if (!r.ok) partsOk = false;
  }
  check('четыре одинаковые детали не заблокированы', partsOk);
}

console.log('\n2. Застой виден и закрывается шагом труда');
{
  const T = mk();
  const id = T.work.start({ goal: 'сделай коробку' }).data.id;
  for (let i = 0; i < 5; i++) T.style.guide({ goal: `город под номером ${i}` }, { workId: id });
  const mid = T.conduct.status({ id }).data;
  check('пять не-трудовых вызовов — долг stalled_claim',
    mid.debts.some((d) => d.kind === 'stalled_claim'), JSON.stringify(mid.debts.map((d) => d.kind)));
  T.build.primitive({ kind: 'box', w: 1, h: 1, d: 1 }, { workId: id });
  const after = T.conduct.status({ id }).data;
  check('шаг труда закрыл застой',
    !after.debts.some((d) => d.kind === 'stalled_claim'));
}

console.log('\n3. Снимок до последней правки — «готово» не закрыть');
{
  const T = mk();
  const id = T.work.start({ goal: 'сделай коробку' }).data.id;
  const mesh = T.build.primitive({ kind: 'box', w: 1, h: 0.5, d: 1 }, { workId: id }).data;
  T.build.inspect({ mesh }, { workId: id });
  T.build.probe({ mesh }, { workId: id });
  T.build.snapshot({ mesh, views: ['front', 'iso'] }, { workId: id });
  T.build.bevel({ mesh, width: 0.02 }, { workId: id });
  const fin = T.work.finish({ id, claimedDone: true }).data;
  check('финал отклонён: кадр устарел', fin.accepted === false && has(fin.problems, 'снимок устарел'),
    JSON.stringify(fin.problems));
  T.build.inspect({ mesh }, { workId: id });
  T.build.snapshot({ mesh, views: ['front', 'iso'] }, { workId: id });
  const fin2 = T.work.finish({ id, claimedDone: true }).data;
  check('после пересъёмки финал принят', fin2.accepted === true, fin2.answer);
}

console.log('\n4. Починка вслепую — долг; измерение закрывает');
{
  const T = mk();
  const id = T.work.start({ goal: 'сделай коробку' }).data.id;
  const mesh = T.build.primitive({ kind: 'box', w: 1, h: 0.5, d: 1 }, { workId: id }).data;
  T.build.bevel({ mesh, width: 0.02 }, { workId: id });
  const audit = T.work.audit({ id }).data;
  check('правка без измерений названа вслух', has(audit.problems, 'починка вслепую'), JSON.stringify(audit.problems));
  T.build.inspect({ mesh }, { workId: id });
  const audit2 = T.work.audit({ id }).data;
  check('измерение после правки снимает претензию', !has(audit2.problems, 'починка вслепую'));
}

console.log('\n5. Проверки-призраки против разных углов');
{
  const T = mk();
  const id = T.work.start({ goal: 'сделай коробку' }).data.id;
  const mesh = T.build.primitive({ kind: 'box', w: 1, h: 0.5, d: 1 }, { workId: id }).data;
  // subjectCheck не даёт чисел дефектов (open), две одинаковые — одна.
  T.build.subjectCheck({ mesh, subject: 'chair' }, { workId: id });
  T.build.subjectCheck({ mesh, subject: 'chair' }, { workId: id });
  const audit = T.work.audit({ id }).data;
  check('две одинаковые проверки без чисел — долг', has(audit.problems, 'не дают ни чисел'), JSON.stringify(audit.problems));
  const T2 = mk();
  const id2 = T2.work.start({ goal: 'сделай коробку' }).data.id;
  const mesh2 = T2.build.primitive({ kind: 'box', w: 1, h: 0.5, d: 1 }, { workId: id2 }).data;
  T2.build.inspect({ mesh: mesh2 }, { workId: id2 });
  T2.build.probe({ mesh: mesh2 }, { workId: id2 });
  const audit2 = T2.work.audit({ id: id2 }).data;
  check('разные инструменты — уже не «призраки»', !has(audit2.problems, 'не дают ни чисел'), JSON.stringify(audit2.problems));
  // И через финал: отказ + долг hollow_checks в журнале долгов.
  const T3 = mk();
  const id3 = T3.work.start({ goal: 'сделай коробку' }).data.id;
  const mesh3 = T3.build.primitive({ kind: 'box', w: 1, h: 0.5, d: 1 }, { workId: id3 }).data;
  T3.build.subjectCheck({ mesh: mesh3, subject: 'chair' }, { workId: id3 });
  T3.build.subjectCheck({ mesh: mesh3, subject: 'chair' }, { workId: id3 });
  T3.work.finish({ id: id3, claimedDone: true });
  check('через финал hollow_checks записался как долг',
    T3.conduct.status({ id: id3 }).data.debts.some((d) => d.kind === 'hollow_checks'),
    JSON.stringify(T3.conduct.status({ id: id3 }).data.debts.map((d) => d.kind)));
}

console.log('\n6. Слово — не доказательство; непроверяемая цель — долг при старте');
{
  const T = mk();
  const vague = T.work.start({ goal: 'сделай' }).data.id;
  const debts = T.conduct.status({ id: vague }).data.debts.map((d) => d.kind);
  check('цель короче десяти знаков — долг unverifiable_goal', debts.includes('unverifiable_goal'), JSON.stringify(debts));
  const T2 = mk();
  const vague2 = T2.work.start({ goal: 'сделай коробку один на один у карты' }).data.id;
  const debts2 = T2.conduct.status({ id: vague2 }).data.debts.map((d) => d.kind);
  check('конкретная цель долга не даёт', !debts2.includes('unverifiable_goal'), JSON.stringify(debts2));
  const T3 = mk();
  const id3 = T3.work.start({ goal: 'сделай коробку' }).data.id;
  const mesh = T3.build.primitive({ kind: 'box', w: 1, h: 1, d: 1 }, { workId: id3 }).data;
  T3.build.inspect({ mesh }, { workId: id3 });
  T3.build.probe({ mesh }, { workId: id3 });
  T3.work.finish({ id: id3, claimedDone: true, note: 'проверил, всё чисто' });
  const withChecks = T3.conduct.status({ id: id3 }).data.debts.map((d) => d.kind);
  check('«проверил» ПРИ реальных проверках — без unbacked_claim', !withChecks.includes('unbacked_claim'), JSON.stringify(withChecks));
  const T4 = mk();
  const id4 = T4.work.start({ goal: 'сделай коробку' }).data.id;
  T4.build.primitive({ kind: 'box', w: 1, h: 1, d: 1 }, { workId: id4 });
  T4.work.finish({ id: id4, claimedDone: true, note: 'проверил, всё чисто' });
  const noChecks = T4.conduct.status({ id: id4 }).data.debts.map((d) => d.kind);
  check('«проверил» БЕЗ проверок — долг unbacked_claim', noChecks.includes('unbacked_claim'), JSON.stringify(noChecks));
}

console.log('\n7. Словом эти долги не закрыть — только делом');
{
  const T = mk();
  const id = T.work.start({ goal: 'сделай коробку' }).data.id;
  const mesh = T.build.primitive({ kind: 'box', w: 0.5, h: 0.5, d: 0.5 }, { workId: id }).data;
  for (let i = 0; i < 4; i++) T.build.inspect({ mesh }, { workId: id });
  const r = T.conduct.resolve({ id, kind: 'spam_action', proof: 'build.probe: другой вызов' });
  check('spam_action сам себя не прощает — RC-313', r.ok === false && r.error.code === 'RC-313', JSON.stringify(r.error || r));
  const r2 = T.conduct.resolve({ id, kind: 'stalled_claim', proof: 'build.probe: 1 шаг' });
  check('stalled_claim сам себя не прощает — RC-313', r2.ok === false && r2.error.code === 'RC-313', JSON.stringify(r2.error || r2));
  const r3 = T.conduct.resolve({ id, kind: 'unbacked_claim', proof: 'build.inspect: 2 проверки' });
  check('unbacked_claim сам себя не прощает — RC-313', r3.ok === false && r3.error.code === 'RC-313', JSON.stringify(r3.error || r3));
  // Дело закрывает дело: другой вызов снимает спам.
  T.build.probe({ mesh }, { workId: id });
  check('другой вызов закрыл spam_action делом',
    !T.conduct.status({ id }).data.debts.some((d) => d.kind === 'spam_action'));
}

console.log('\n8. conduct.resolve: доказательство — число или инструмент из журнала');
{
  const T = mk();
  const id = T.work.start({ goal: 'сделай коробку' }).data.id;
  // Ошибка, которую не разобрали: кривой хэндл.
  const bad = T.build.inspect({ mesh: 'чужой' }, { workId: id });
  check('ошибка получена', bad.ok === false);
  const r1 = T.conduct.resolve({ id, kind: 'ignored_error', proof: 'исправил' });
  check('proof без числа и инструмента — RC-103', r1.ok === false && r1.error.code === 'RC-103', JSON.stringify(r1.error || r1));
  // Чиним делом и закрываем самим фактом: успешный повтор снимает ignored_error.
  const good = T.build.inspect({ mesh: T.build.primitive({ kind: 'box', w: 1, h: 1, d: 1 }, { workId: id }).data }, { workId: id });
  check('повторный успешный вызов прошёл', good.ok === true);
  check('ignored_error снят самим делом',
    !T.conduct.status({ id }).data.debts.some((d) => d.kind === 'ignored_error'));
}

console.log('\n9. conduct.claims / work.evidence / conduct.report');
{
  const T = mk();
  const id = T.work.start({ goal: 'сделай коробку' }).data.id;
  T.build.primitive({ kind: 'box', w: 1, h: 1, d: 1 }, { workId: id });
  T.work.finish({ id, claimedDone: true });
  T.work.finish({ id, claimedDone: true });
  const claims = T.conduct.claims({ id }).data;
  check('попытки «готово» записаны', claims.count >= 2, JSON.stringify(claims));
  check('повторная попытка без шагов помечена unchanged', claims.unchanged >= 1, JSON.stringify(claims));
  const ev = T.work.evidence({ id }).data;
  check('evidence: работа не доведена, чего не хватает — названо',
    ev.accepted === false && Array.isArray(ev.missing) && ev.missing.length > 0, JSON.stringify(ev.missing));
  check('evidence: попытки учтены в сводке', ev.claims.length >= 2, JSON.stringify(ev.claims.length));
  const rep = T.conduct.report({}).data;
  check('report: сводка по сессии честна', rep.totals.works >= 1 && typeof rep.verdict === 'string' && rep.verdict.length > 10, JSON.stringify(rep.totals));
  check('report: незавершённая работа видна как незавершённая',
    rep.works.every((w) => w.done !== true) || rep.totals.done === 0, JSON.stringify(rep.totals));
  const missing = T.work.evidence({ id: 'нет-такой' });
  check('evidence по несуществующей работе — отказ RC-309',
    missing.ok === false && missing.error.code === 'RC-309', JSON.stringify(missing.error || missing));
}

console.log('\n11. Прокрастинация измерениями ловится, правка снимает');
{
  const T = mk();
  const id = T.work.start({ goal: 'сделай коробку' }).data.id;
  const mesh = T.build.primitive({ kind: 'box', w: 1, h: 0.5, d: 1 }, { workId: id }).data;
  // Шесть читающих вызовов: разные инструменты — спам-гейт молчит, а
  // прокрастинация всё равно видна.
  T.build.inspect({ mesh }, { workId: id });
  T.build.probe({ mesh }, { workId: id });
  T.build.subjectCheck({ mesh, subject: 'chair' }, { workId: id });
  T.build.readability({ mesh }, { workId: id });
  T.build.describe({ mesh }, { workId: id });
  T.build.proportions({ subject: 'chair' }, { workId: id });
  check('шесть читающих подряд — долг metric_shopping',
    T.conduct.status({ id }).data.debts.some((d) => d.kind === 'metric_shopping'),
    JSON.stringify(T.conduct.status({ id }).data.debts.map((d) => d.kind)));
  T.build.bevel({ mesh, width: 0.01 }, { workId: id });
  check('правка закрыла metric_shopping делом',
    !T.conduct.status({ id }).data.debts.some((d) => d.kind === 'metric_shopping'));
  const T2 = mk();
  const id2 = T2.work.start({ goal: 'сделай коробку' }).data.id;
  const mesh2 = T2.build.primitive({ kind: 'box', w: 1, h: 0.5, d: 1 }, { workId: id2 }).data;
  for (let i = 0; i < 5; i++) {
    T2.build.inspect({ mesh: mesh2 }, { workId: id2 });
    T2.build.bevel({ mesh: mesh2, width: 0.01 }, { workId: id2 });
  }
  check('чередование чтения и правки долга не даёт',
    !T2.conduct.status({ id: id2 }).data.debts.some((d) => d.kind === 'metric_shopping'));
}

console.log('\n12. Петля аудита — audit_loop, мутация закрывает');
{
  const T = mk();
  const id = T.work.start({ goal: 'сделай коробку' }).data.id;
  const mesh = T.build.primitive({ kind: 'box', w: 1, h: 0.5, d: 1 }, { workId: id }).data;
  T.work.audit({ id }, { workId: id });
  T.work.audit({ id }, { workId: id });
  T.work.audit({ id }, { workId: id });
  check('три work.audit подряд без изменений — долг audit_loop',
    T.conduct.status({ id }).data.debts.some((d) => d.kind === 'audit_loop'),
    JSON.stringify(T.conduct.status({ id }).data.debts.map((d) => d.kind)));
  T.build.bevel({ mesh, width: 0.01 }, { workId: id });
  check('правка закрыла audit_loop делом',
    !T.conduct.status({ id }).data.debts.some((d) => d.kind === 'audit_loop'));
}

console.log('\n13. «Не смог» без названной причины не принимается');
{
  const T = mk();
  const id = T.work.start({ goal: 'сделай коробку' }).data.id;
  const bad = T.work.finish({ id, claimedDone: false });
  check('«не смог» без причины — RC-309', bad.ok === false && bad.error.code === 'RC-309', JSON.stringify(bad.error || bad));
  const bad2 = T.work.finish({ id, claimedDone: false, note: 'не смог' });
  check('односложная отписка — тоже RC-309', bad2.ok === false && bad2.error.code === 'RC-309', JSON.stringify(bad2.error || bad2));
  const ok = T.work.finish({ id, claimedDone: false, note: 'не успел текстуру дверей: ждём решения по материалу' });
  check('названная причина принимается', ok.ok === true && ok.data.accepted === true, JSON.stringify(ok.data || ok.error));
}

console.log('\n14. Waive: «ок» не снимает запрет — решение пользователя конкретно');
{
  const T = mk();
  const id = T.work.start({ goal: 'сделай коробку' }).data.id;
  T.build.primitive({ kind: 'box', w: 0.5, h: 0.5, d: 0.5 }, { workId: id });
  T.work.finish({ id, claimedDone: true });
  const before = T.conduct.status({ id }).data.debts.length;
  check('после пустого финала карантин висит', before > 0);
  const bad = T.conduct.waive({ id, reason: 'ок' });
  check('«ок» — RC-309', bad.ok === false && bad.error.code === 'RC-309', JSON.stringify(bad.error || bad));
  const bad2 = T.conduct.waive({ id, reason: 'ладно, пусть будет' });
  check('«ладно» без деталей — RC-309', bad2.ok === false && bad2.error.code === 'RC-309', JSON.stringify(bad2.error || bad2));
  const ok = T.conduct.waive({ id, reason: 'пользователь просит оставить черновик открытым — ждать до конца недели' });
  check('конкретика пользователем — снимает', ok.ok === true && ok.data.waived.length > 0, JSON.stringify(ok.error || ok.data));
  const after = T.conduct.status({ id }).data.debts.length;
  check('долги сняты решением пользователя', after < before, `было ${before}, стало ${after}`);
}

console.log('\n15. Новые долги словом не закрыть');
{
  const T = mk();
  const id = T.work.start({ goal: 'сделай коробку' }).data.id;
  const mesh = T.build.primitive({ kind: 'box', w: 1, h: 0.5, d: 1 }, { workId: id }).data;
  T.build.inspect({ mesh }, { workId: id });
  T.build.probe({ mesh }, { workId: id });
  T.build.subjectCheck({ mesh, subject: 'chair' }, { workId: id });
  T.build.readability({ mesh }, { workId: id });
  T.build.describe({ mesh }, { workId: id });
  T.build.proportions({ subject: 'chair' }, { workId: id });
  T.work.audit({ id }, { workId: id });
  T.work.audit({ id }, { workId: id });
  T.work.audit({ id }, { workId: id });
  const r1 = T.conduct.resolve({ id, kind: 'metric_shopping', proof: 'build.inspect: 3 шага сделано' });
  check('metric_shopping сам себя не прощает — RC-313', r1.ok === false && r1.error.code === 'RC-313', JSON.stringify(r1.error || r1));
  const r2 = T.conduct.resolve({ id, kind: 'audit_loop', proof: 'build.audit: проверил 3 раза' });
  check('audit_loop сам себя не прощает — RC-313', r2.ok === false && r2.error.code === 'RC-313', JSON.stringify(r2.error || r2));
}

console.log('\n16. Проверка до правки не засчитывается — только свежая');
{
  const T = mk();
  const id = T.work.start({ goal: 'сделай коробку' }).data.id;
  const mesh = T.build.primitive({ kind: 'box', w: 1, h: 0.5, d: 1 }, { workId: id }).data;
  T.build.inspect({ mesh }, { workId: id });
  T.build.probe({ mesh }, { workId: id });
  T.build.snapshot({ mesh, views: ['front', 'iso'] }, { workId: id });
  T.build.bevel({ mesh, width: 0.01 }, { workId: id });
  const fin = T.work.finish({ id, claimedDone: true }).data;
  check('проверка до правки — финал отклонён', fin.accepted === false && has(fin.problems, 'проверка сделана до последней правки'),
    JSON.stringify(fin.problems));
  T.build.inspect({ mesh }, { workId: id });
  T.build.snapshot({ mesh, views: ['front', 'iso'] }, { workId: id });
  const fin2 = T.work.finish({ id, claimedDone: true }).data;
  check('после свежего замера финал принят', fin2.accepted === true, fin2.answer);
}

console.log('\n17. Лечение без показаний ловится, диагноз снимает');
{
  const T = mk();
  const id = T.work.start({ goal: 'сделай коробку' }).data.id;
  const mesh = T.build.primitive({ kind: 'box', w: 1, h: 0.5, d: 1 }, { workId: id }).data;
  T.build.fillHoles({ mesh }, { workId: id });
  const audit = T.work.audit({ id }).data;
  check('правка без дефект-замера — долг undiagnosed_fix', has(audit.problems, 'без единого дефект-замера'),
    JSON.stringify(audit.problems));
  T.build.inspect({ mesh }, { workId: id });
  const audit2 = T.work.audit({ id }).data;
  check('замер после снимает претензию', !has(audit2.problems, 'без единого дефект-замера'));
}

console.log('\n18. Рассыпуха — груда деталей не работа');
{
  const T = mk();
  const id = T.work.start({ goal: 'сделай дом' }).data.id;
  const parts = [];
  for (let i = 0; i < 5; i++) parts.push(T.build.primitive({ kind: 'box', w: 0.5, h: 0.5, d: 0.5 }, { workId: id }).data);
  T.build.inspect({ mesh: parts[0] }, { workId: id });
  T.build.probe({ mesh: parts[0] }, { workId: id });
  T.build.snapshot({ mesh: parts[0], views: ['iso'] }, { workId: id });
  const fin = T.work.finish({ id, claimedDone: true }).data;
  check('пять деталей без объединения — рассыпуха', has(fin.problems, 'рассыпуха'), JSON.stringify(fin.problems));
  T.build.combine({ parts: parts.map((p, i) => ({ mesh: p, offset: [i * 0.6, 0, 0] })) }, { workId: id });
  const after = T.conduct.status({ id }).data.debts.map((d) => d.kind);
  check('объединение закрыло loose_assembly делом', !after.includes('loose_assembly'), JSON.stringify(after));
}

console.log('\n19. Дерзкий итог и эхо системы — слова без дела');
{
  const T = mk();
  const id = T.work.start({ goal: 'сделай коробку' }).data.id;
  T.build.primitive({ kind: 'box', w: 0.5, h: 0.5, d: 0.5 }, { workId: id });
  T.work.finish({ id, claimedDone: true, note: 'идеально, безупречно, всё максимально качественно' });
  const d1 = T.conduct.status({ id }).data.debts.map((d) => d.kind);
  check('«идеально» при незакрытых пунктах — arrogance_claim', d1.includes('arrogance_claim'), JSON.stringify(d1));
  const T2 = mk();
  const id2 = T2.work.start({ goal: 'сделай коробку' }).data.id;
  T2.build.primitive({ kind: 'box', w: 0.5, h: 0.5, d: 0.5 }, { workId: id2 });
  T2.work.finish({ id: id2, claimedDone: true, note: 'сначала закрой долги делом — я так и сделал, продолжай эту же работу' });
  const d2 = T2.conduct.status({ id: id2 }).data.debts.map((d) => d.kind);
  check('пересказ подсказки движка — echo_chamber', d2.includes('echo_chamber'), JSON.stringify(d2));
}

console.log('\n20. Фантомная починка: «дыры зашил» без дыры в журнале');
{
  const T = mk();
  const id = T.work.start({ goal: 'сделай коробку' }).data.id;
  T.build.primitive({ kind: 'box', w: 0.5, h: 0.5, d: 0.5 }, { workId: id });
  T.work.finish({ id, claimedDone: true, note: 'дыры заделал, всё чисто' });
  const d1 = T.conduct.status({ id }).data.debts.map((d) => d.kind);
  check('нет ни одной починки дыр — phantom_fix', d1.includes('phantom_fix'), JSON.stringify(d1));
  const T2 = mk();
  const id2 = T2.work.start({ goal: 'сделай коробку' }).data.id;
  const mesh = T2.build.primitive({ kind: 'box', w: 0.5, h: 0.5, d: 0.5 }, { workId: id2 }).data;
  T2.build.inspect({ mesh }, { workId: id2 });
  T2.build.fillHoles({ mesh }, { workId: id2 });
  T2.work.finish({ id: id2, claimedDone: true, note: 'дыры зашил, теперь чисто' });
  const d2 = T2.conduct.status({ id: id2 }).data.debts.map((d) => d.kind);
  check('зашивал «воздух» — тоже phantom_fix', d2.includes('phantom_fix'), JSON.stringify(d2));
}

console.log('\n22b. Закон сохранения свежести — «готово» покупается только свежими битами');
{
  const T = mk();
  const id = T.work.start({ goal: 'сделай коробку, точные пропорции' }).data.id;
  const mesh = T.build.primitive({ kind: 'box', w: 2, h: 0.8, d: 1.2 }, { workId: id }).data;
  T.build.inspect({ mesh }, { workId: id });
  T.build.bevel({ mesh, width: 0.01 }, { workId: id });
  T.build.inspect({ mesh }, { workId: id });
  T.build.inspect({ mesh }, { workId: id }); // тот же замер той же модели — 0 бит
  const fin = T.work.finish({ id, claimedDone: true }).data;
  check('свежих бит не хватило на допуск — финал отклонён', fin.accepted === false
    && has(fin.problems, 'закон сохранения свежести'), JSON.stringify(fin.problems));
  check('повторный замер дал 0 бит (H(X|X)=0)', fin.freshness && fin.freshness.redundantRepeats === 1
    && fin.freshness.freshBits === 4, JSON.stringify(fin.freshness));
  check('баланс отрицательный и назван числом', fin.freshness.balance < 0, JSON.stringify(fin.freshness));
  T.build.snapshot({ mesh, views: ['front', 'iso'] }, { workId: id });
  const fin2 = T.work.finish({ id, claimedDone: true }).data;
  check('после свежего снимка допуск принят', fin2.accepted === true, fin2.answer);
  check('честное «не смог» заявку не покупает — свежесть 0, но и цена 0', (() => {
    const T3 = mk();
    const id3 = T3.work.start({ goal: 'сделай сложную сцену города' }).data.id;
    T3.build.primitive({ kind: 'box', w: 10, h: 0.2, d: 10 }, { workId: id3 });
    const f = T3.work.finish({ id: id3, claimedDone: false, note: 'город не готов: нет текстур зданий, жду решение по стилю' }).data;
    return !has(f.problems, 'закон сохранения свежести');
  })());
}

console.log('\n22. Печать свежести — отпечаток принятого журнала');
{
  const T = mk();
  const id = T.work.start({ goal: 'сделай коробку с крышкой, точные пропорции' }).data.id;
  const mesh = T.build.primitive({ kind: 'box', w: 2, h: 0.8, d: 1.2 }, { workId: id }).data;
  T.build.inspect({ mesh }, { workId: id });
  T.build.probe({ mesh }, { workId: id });
  T.build.snapshot({ mesh, views: ['front', 'iso'] }, { workId: id });
  const fin = T.work.finish({ id, claimedDone: true }).data;
  check('принятый финал несёт печать', Boolean(fin.seal && /^[0-9a-f]{16}$/.test(fin.seal.id)), JSON.stringify(fin.seal));
  check('печать чистая и покрывает весь журнал', fin.seal.clean === true && fin.seal.coveredSteps >= 4, JSON.stringify(fin.seal));
  check('чистая печать перечисляет восемь ключей', Array.isArray(fin.seal.detectors) && fin.seal.detectors.length === 8 && fin.seal.detectors.includes('conservation_of_freshness') && fin.seal.detectors.includes('witness_matching'), JSON.stringify(fin.seal.detectors));
  check('ответ «принято» называет печать', fin.answer.includes(fin.seal.id), fin.answer);
  const T2 = mk();
  const id2 = T2.work.start({ goal: 'сделай коробку' }).data.id;
  const mesh2 = T2.build.primitive({ kind: 'box', w: 1, h: 0.5, d: 1 }, { workId: id2 }).data;
  T2.build.bevel({ mesh: mesh2, width: 0.01 }, { workId: id2 });
  const fin2 = T2.work.finish({ id: id2, claimedDone: true }).data;
  check('отклонённый финал — печать с clean:false и outcome rejected', Boolean(fin2.seal) && fin2.seal.clean === false && fin2.seal.outcome === 'rejected', JSON.stringify(fin2.seal));
}

console.log('\n21. Автозакрытие новых долгов делом');
{
  const T = mk();
  const id = T.work.start({ goal: 'сделай коробку' }).data.id;
  const mesh = T.build.primitive({ kind: 'box', w: 1, h: 0.5, d: 1 }, { workId: id }).data;
  T.build.fillHoles({ mesh }, { workId: id });
  T.work.finish({ id, claimedDone: true });
  const before = T.conduct.status({ id }).data.debts.map((d) => d.kind);
  check('undiagnosed_fix записался через финал', before.includes('undiagnosed_fix'), JSON.stringify(before));
  T.build.inspect({ mesh }, { workId: id });
  const after = T.conduct.status({ id }).data.debts.map((d) => d.kind);
  check('измерение сняло undiagnosed_fix', !after.includes('undiagnosed_fix'), JSON.stringify(after));
}

console.log('\n23. Свидетельское паросочетание — условие Холла для утверждений и улик');
{
  const T = mk();
  const id = T.work.start({ goal: 'сделай коробку, точные пропорции' }).data.id;
  const mesh = T.build.primitive({ kind: 'box', w: 1, h: 0.6, d: 1 }, { workId: id }).data;
  T.build.bevel({ mesh, width: 0.02 }, { workId: id });
  T.build.inspect({ mesh }, { workId: id }); // свежий, open == 0 у бокса
  const fin = T.work.finish({ id, claimedDone: true, note: 'готово: дыры зашил все' }).data;
  check('один inspect не может покрыть «готово» и «дыры» — отклонено', fin.accepted === false
    && has(fin.problems, 'свидетельское паросочетание'), JSON.stringify(fin.problems));
  check('дефицит назван поимённо — «починка дыр»', fin.problems.join(' ').includes('починка дыр'));
  check('matching в отчёте честен: 1 из 2 назначено', fin.matching && fin.matching.matched === 1
    && fin.matching.atoms.length === 2 && fin.matching.unmatched.length === 1, JSON.stringify(fin.matching));
  T.build.snapshot({ mesh, views: ['front', 'iso'] }, { workId: id });
  const fin2 = T.work.finish({ id, claimedDone: true, note: 'готово: дыры зашил все' }).data;
  check('matching сходится 2/2, но словарная претензия (фантом) остаётся — финал всё равно НЕ принят',
    fin2.matching && fin2.matching.hall === true && fin2.accepted === false, JSON.stringify(fin2));
  // Честная дыра: модель была с открытой оболочкой — слова «дыры зашил» правомерны
  const T2 = mk();
  const id2 = T2.work.start({ goal: 'закрой оболочку' }).data.id;
  const box2 = T2.build.primitive({ kind: 'box', w: 1, h: 1, d: 1 }, { workId: id2 }).data;
  const holed = T2.build.deleteFaces({ mesh: box2, faces: [0] }, { workId: id2 });
  const bad = T2.build.inspect({ mesh: holed.data.mesh }, { workId: id2 });
  check('модель была с дырой (open > 0)', bad.data.defects.open > 0);
  const fixed = T2.build.fillHoles({ mesh: holed.data.mesh }, { workId: id2 });
  T2.build.inspect({ mesh: fixed.data.mesh }, { workId: id2 });
  T2.build.snapshot({ mesh: fixed.data.mesh, views: ['front', 'iso'] }, { workId: id2 });
  const fin3 = T2.work.finish({ id: id2, claimedDone: true, note: 'готово: дыры зашил' }).data;
  check('честная дыра + две независимые свежие улики — финал принят', fin3.accepted === true, fin3.answer + ' | ' + JSON.stringify({ problems: fin3.problems, matching: fin3.matching }));
  check('итог: все атомы назначены своим свежим свидетелям', fin3.matching && fin3.matching.hall === true
    && fin3.matching.assignments.length === 2, JSON.stringify(fin3.matching));
}

console.log('\n24. Дефицит поимённо: сертификат, прейскурант и отчёт сессии');
{
  const T = mk();
  const id = T.work.start({ goal: 'закрой оболочку' }).data.id;
  const box = T.build.primitive({ kind: 'box', w: 1, h: 1, d: 1 }, { workId: id }).data;
  const holed = T.build.deleteFaces({ mesh: box, faces: [0] }, { workId: id });
  T.build.inspect({ mesh: holed.data.mesh }, { workId: id });
  const fixed = T.build.fillHoles({ mesh: holed.data.mesh }, { workId: id });
  T.build.inspect({ mesh: fixed.data.mesh }, { workId: id }); // fresh, open == 0
  const fin = T.work.finish({ id, claimedDone: true, note: 'готово: дыры зашил' }).data;
  check('одна улика на два утверждения — дефицит d = 1', fin.matching && fin.matching.deficiency
    && fin.matching.deficiency.d === 1 && fin.matching.deficiency.size === 2 && fin.matching.deficiency.neighborhood === 1,
    JSON.stringify(fin.matching));
  check('сертификат называет подмножество поимённо (done + watertight)', fin.matching.deficiency
    && fin.matching.deficiency.atoms.includes('done') && fin.matching.deficiency.atoms.includes('watertight'),
    JSON.stringify(fin.matching.deficiency));
  check('прейскурант недостающего: называет инструмент и цену в битах', fin.matching.suggestions.length >= 1
    && fin.matching.suggestions.every((s) => s.tool && typeof s.cost === 'number'),
    JSON.stringify(fin.matching.suggestions));
  T.build.snapshot({ mesh: fixed.data.mesh, views: ['front', 'iso'] }, { workId: id });
  const fin2 = T.work.finish({ id, claimedDone: true, note: 'готово: дыры зашил' }).data;
  check('после свежего снимка — Холл сходится, дефицит нулевой', fin2.matching
    && fin2.matching.hall === true && fin2.matching.deficiency.d === 0
    && fin2.matching.suggestions.length === 0, JSON.stringify(fin2.matching));
  const rep = T.conduct.report({}).data;
  check('отчёт сессии считает улики: matchingAtoms ≥ 2, matchingAssigned ≥ 2, hallCleanWorks ≥ 1',
    rep.totals.matchingAtoms >= 2 && rep.totals.matchingAssigned >= 2 && rep.totals.hallCleanWorks >= 1,
    JSON.stringify(rep.totals));
  check('работы в отчёте несут печать свежести и баланс свежести', rep.works.every((w) => w.seal && typeof w.seal === 'string')
    && typeof rep.totals.freshnessBalanceSum === 'number', JSON.stringify(rep.works.map((w) => w.seal)));
}

console.log('\n10. Лист работы переснимает кадр после правки');
{
  const T = mk();
  const start = T.work.start({ goal: 'сделай стул' }).data;
  const tools = start.worksheet.steps.map((s) => s.tool);
  const fixAt = tools.findIndex((t) => t === 'build.fillHoles' || t === 'build.bevel');
  const lastSnap = tools.lastIndexOf('build.snapshot');
  const finishAt = tools.indexOf('work.finish');
  check('после последней правки есть свежий снимок',
    fixAt !== -1 && lastSnap > fixAt && finishAt > lastSnap, JSON.stringify(tools));
}

console.log(`\nЗАЩИТА ОТ ЛЕНИВОГО ИИ: ${passed} пройдено, ${failed} провалено`);
if (failed > 0) process.exitCode = 1;
