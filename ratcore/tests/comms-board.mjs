// Тест: файловая доска задач не даёт закрыть «готово» без дела.
// Доска пишет в RATCORE_COMMS_DIR (временный каталог), боевые comms/ не трогает.

import { mkdtempSync, existsSync, readFileSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';

const tmp = mkdtempSync(join(tmpdir(), 'ratcore-board-'));
process.env.RATCORE_COMMS_DIR = tmp;   // до импорта движка

const { createEngine } = await import('../ratcore.js');
const engine = createEngine({ packs: ['pack:ai-team'] });
const T = engine.tools;

let passed = 0;
let failed = 0;
const check = (name, cond, detail = '') => {
  if (cond) { passed++; console.log(`  ✓ ${name}`); }
  else { failed++; console.log(`  ✗ ${name}${detail ? ` — ${detail}` : ''}`); }
};

console.log('\n1. Задача с отвлечённой спецификацией не создаётся');
{
  const vague = T.comm.createTask({ title: 'x', spec: 'коротко' }).data;
  check('отклонена неконкретная задача', vague.refused === true);
  const real = T.comm.createTask({ title: 'Перевести циклы на часы движка', spec: 'транспорт, погода и войны идут через GamesEngine.clock; слепок мира совпадает до символа', role: 'game-integration' }).data;
  check('конкретная задача создалась', real.created === true && existsSync(real.path));
  var taskId = real.taskId;
}

console.log('\n2. Чужая задача не закрывается «готово»');
{
  // Закрыть чужую задачу нельзя ни без слов, ни чужим workId.
  const premature = T.comm.completeTask({ taskId, agentId: 'ai-1' }).data;
  check('до claimTask — отказ', premature.refused === true && /claimTask/.test(premature.reason), premature.reason);
  const claimed = T.comm.claimTask({ taskId, agentId: 'ai-1' }).data;
  check('задача занята за ai-1', claimed.claimed === true);
  const taken = T.comm.claimTask({ taskId, agentId: 'ai-2' }).data;
  check('вторая попытка занять — RC-501', taken.refused === true && taken.code === 'RC-501', JSON.stringify(taken));
  const noEvidence = T.comm.completeTask({ taskId, agentId: 'ai-1' }).data;
  check('«готово» без доказательств отклонено', noEvidence.refused === true);
  check('задача осталась в claimed/', existsSync(join(tmp, 'tasks', 'claimed', `${taskId}.json`)));
  const notOwner = T.comm.completeTask({ taskId, agentId: 'ai-2', proof: 'я посмотрел глазами и всё вроде работает нормально' }).data;
  check('не-владелец не закрывает', notOwner.refused === true && /закреплена за ai-1/.test(notOwner.reason), notOwner.reason);
  const thin = T.comm.completeTask({ taskId, agentId: 'ai-1', proof: 'готово' }).data;
  check('отписка в две буквы отклонена', thin.refused === true);
}

console.log('\n3. done через честную работу: workId с аудитом');
{
  const w = T.work.start({ goal: 'сделай коробку' });
  const fake = T.comm.completeTask({ taskId, agentId: 'ai-1', workId: w.data.id }).data;
  check('ноль шагов — работа не доведена, задача стоит', fake.refused === true && existsSync(join(tmp, 'tasks', 'claimed', `${taskId}.json`)));
  const box = T.build.primitive({ kind: 'box', size: [1, 1, 1] }).data;
  T.build.inspect({ mesh: box });
  engine.clock.advance(0.1);
  T.build.snapshot({ mesh: box, views: ['front', 'iso'] });
  engine.clock.advance(0.1);
  T.build.bevel({ mesh: box, width: 0.02 });
  T.build.inspect({ mesh: box });
  T.build.snapshot({ mesh: box, views: ['front', 'iso'] });
  const f = T.work.finish({ id: w.data.id }).data;
  check('работа доведена', f.done === true, JSON.stringify(f.problems));
  const done = T.comm.completeTask({ taskId, agentId: 'ai-1', workId: w.data.id }).data;
  check('доведённая работа закрывает задачу', done.completed === true && done.evidence.kind === 'work-audit');
  check('done/ содержит метаданные с evidence', (() => {
    const j = JSON.parse(readFileSync(join(tmp, 'tasks', 'done', `${taskId}.json`), 'utf8'));
    return j.status === 'done' && j.evidence && j.evidence.workId === w.data.id;
  })());
  const again = T.comm.completeTask({ taskId, agentId: 'ai-1' }).data;
  check('повторное закрытие — отказ (уже в done/)', again.refused === true);
}

console.log('\n4. listTasks видит перемещения');
{
  const open = T.comm.listTasks({ status: 'open' }).data;
  check('открытая доска не содержит закрытую задачу', !open.tasks.some((t) => t.id === taskId));
  const doneList = T.comm.listTasks({ status: 'done' }).data;
  check('закрытая задача в done/', doneList.tasks.some((t) => t.id === taskId));
}

rmSync(tmp, { recursive: true, force: true });
console.log(`\n${failed === 0 ? '✓' : '✗'} Итог: ${passed} пройдено, ${failed} провалено`);
process.exit(failed === 0 ? 0 : 1);
