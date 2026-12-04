// Тест: в общем реестре задач ИИ нельзя объявить «готово» без доказательств.
//
// Жалоба владельца: «я выполнил всё» — и ничего не выполнено. Движок умеет
// ловить это через work.finish, но оркестраторы живут в реестре задач:
// агент помечал задачу done одним словом, и команда опиралась на пустую
// галочку. Здесь проверяется единственное: done требует дела.

import { createEngine } from '../ratcore.js';
import { AiTeamSuite } from '../src/packs/ai-team.js';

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

console.log('\n1. done без единого доказательства не принимается');
{
  const suite = new AiTeamSuite({ verifyWork: () => ({ done: false, reason: 'аудит не пройден' }) });
  const r = suite.commUpsertTask({ id: 't1', title: 'сделай коробку', status: 'done' });
  check('отказ без workId и proof', r.refused === true && r.merged === false);
  check('задача не записана', !suite.tasks.has('t1'));

  const short = suite.commUpsertTask({ id: 't1', title: 'сделай коробку', status: 'done', proof: 'готово' });
  check('короткая отписка отклоняется', short.refused === true, short.reason);

  const ok = suite.commUpsertTask({ id: 't1', title: 'сделай коробку', status: 'done', proof: 'собрала коробку, проверила inspect, сделала снимок — всё чистое' });
  check('конкретное доказательство принимается', ok.merged === true && ok.task.evidence.kind === 'proof');
}

console.log('\n2. done по workId проверяется аудитом');
{
  const calls = [];
  const suite = new AiTeamSuite({
    verifyWork: (id) => { calls.push(id); return { done: false, reason: 'проверок результата 0' }; },
  });
  const r = suite.commUpsertTask({ id: 't2', title: 'стул', status: 'done', workId: 'work_99' });
  check('недоведённая работа не закрывает задачу', r.refused === true && r.merged === false);
  check('отказ называет причину аудита', /проверок результата 0/.test(r.reason), r.reason);
  check('верификатор был вызван', calls.length === 1);
  check('задача осталась не записанной', !suite.tasks.has('t2'));

  const suite2 = new AiTeamSuite({ verifyWork: () => ({ done: true }) });
  const r2 = suite2.commUpsertTask({ id: 't2', title: 'стул', status: 'done', workId: 'work_1' });
  check('доведённая работа закрывает задачу', r2.merged === true && r2.task.evidence.kind === 'work-audit');
}

console.log('\n3. Движок: done по реальной работе сквозь comm.upsertTask');
{
  const engine = createEngine({ packs: ['pack:ai-team'] });
  const T = engine.tools;
  const w = T.work.start({ goal: 'сделай коробку' });
  const id = w.data.id;
  // Незавершённая работа: ноль шагов — аудит отказывает.
  const early = T.comm.upsertTask({ title: 'коробка', status: 'done', workId: id }).data;
  check('незавершённая работа не закрывает задачу', early && early.refused === true, JSON.stringify(early));

  // Честный цикл: сборка, проверка, снимок, правка, повторная проверка, свежий снимок.
  const box = T.build.primitive({ kind: 'box', size: [1, 1, 1] }).data;
  T.build.inspect({ mesh: box });
  engine.clock.advance(0.1);
  T.build.snapshot({ mesh: box, views: ['front', 'iso'] });
  engine.clock.advance(0.1);
  T.build.bevel({ mesh: box, width: 0.02 });
  T.build.inspect({ mesh: box });
  T.build.snapshot({ mesh: box, views: ['front', 'iso'] });
  const f = T.work.finish({ id }).data;
  check('работа доведена', f.done === true, JSON.stringify(f.problems));
  const late = T.comm.upsertTask({ title: 'коробка', status: 'done', workId: id }).data;
  check('доведённая работа закрывает задачу', late && late.merged === true, JSON.stringify(late));
  check('в задаче видно, чем подтверждено', late.task.evidence.kind === 'work-audit' && late.task.evidence.workId === id);
}

console.log(`\n${failed === 0 ? '✓' : '✗'} Итог: ${passed} пройдено, ${failed} провалено`);
process.exit(failed === 0 ? 0 : 1);
