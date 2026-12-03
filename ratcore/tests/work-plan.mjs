// Тест: движок РАСПИСЫВАЕТ работу так, что её можно выполнить.
//
// Жалоба: «ИИ не доделывают проекты, у них нет понимания, что им нужно
// сделать». Диагноз: план был советами («собери черновик», «посмотри»), а не
// инструкцией. Совет нельзя выполнить — непонятно, какой первый вызов, с
// какими числами и когда остановиться. Отсюда оба симптома: начинают с
// пустого места и бросают на середине.
//
// Здесь проверяется не «план красивый», а «лист исполним»: каждый шаг
// вызывается дословно с аргументами из листа, без догадок, и работа
// доходит до принятого финала.

import { createEngine } from '../ratcore.js';
import { buildWorksheet, VERIFIED_RECIPES } from '../src/tools/work-plan.js';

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

/** Исполнитель: делает ровно то, что написано в шаге. Никаких своих чисел. */
function runWorksheet(engine, start, { secondStyle = null } = {}) {
  const T = engine.tools;
  let last = null;
  let styleRuns = 0;
  const failedAt = [];
  for (const s of start.worksheet.steps) {
    let r = null;
    try {
      if (s.tool === 'build.proportions') r = T.build.proportions(s.args);
      else if (s.tool === 'build.primitive' && s.args.parts) {
        last = s.args.parts.map((p) => T.build.primitive(p.primitive).data);
        r = { ok: last.every(Boolean) };
      } else if (s.tool === 'build.primitive') { r = T.build.primitive({ kind: 'box', ...s.args }); last = r.data; }
      else if (s.tool === 'build.combine') {
        r = T.build.combine({
          parts: s.args.parts.map((p, i) => ({ mesh: last[i], offset: p.offset, ...(p.rotate ? { rotate: p.rotate } : {}) })),
        });
        last = r.data;
      } else if (s.tool === 'build.inspect') r = T.build.inspect({ mesh: last });
      else if (s.tool === 'build.snapshot') r = T.build.snapshot({ mesh: last, views: s.args.views });
      else if (s.tool === 'build.subjectCheck') r = T.build.subjectCheck({ mesh: last, subject: s.args.subject });
      else if (s.tool === 'build.bevel') { r = T.build.bevel({ mesh: last, width: s.args.width }); if (r.ok) last = r.data.mesh; }
      else if (s.tool === 'style.check') {
        styleRuns++;
        const useSecond = secondStyle && styleRuns > 1;
        r = T.style.check(useSecond ? secondStyle : s.args);
      } else if (s.tool === 'work.finish') r = T.work.finish({ id: start.id });
      else r = { ok: true, skipped: s.tool };
    } catch (err) {
      r = { ok: false, error: { code: 'THROW', message: err.message } };
    }
    engine.clock.advance(0.1);
    if (!r || r.ok === false) {
      failedAt.push({ n: s.n, tool: s.tool, code: r && r.error ? r.error.code : 'нет результата' });
      break;
    }
  }
  return { failedAt, styleRuns };
}

console.log('1. Лист отвечает на «что делать», а не «будь молодцом»');
{
  const engine = createEngine({ packs: ['pack:ai-team'] });
  const T = engine.tools;
  const start = T.work.start({ goal: 'сделай стул' }).data;
  const ws = start.worksheet;
  check('лист есть в ответе work.start', Boolean(ws) && Array.isArray(ws.steps));
  check('первый ход назван вызовом с аргументами',
    ws.firstMove && ws.firstMove.tool && ws.firstMove.args, JSON.stringify(ws.firstMove));
  check('каждый шаг — конкретный инструмент, а не совет',
    ws.steps.every((s) => /^[a-z]+\.[a-zA-Z]+$/.test(s.tool)), JSON.stringify(ws.steps.map((s) => s.tool)));
  check('у каждого шага есть аргументы', ws.steps.every((s) => s.args && typeof s.args === 'object'));
  check('есть критерий готовности числом', ws.done.length >= 3 && has(ws.done, 'open = 0'), JSON.stringify(ws.done));
  check('сказано, чего НЕ делать', ws.guard.length >= 2, JSON.stringify(ws.guard));
  check('work.start отдаёт лист наружу', start.doneWhen && start.doneWhen.length > 0);
}

console.log('\n2. Лист выполним дословно: 4 предмета доходят до принятого финала');
{
  for (const [goal, subject] of [['сделай стул', 'chair'], ['сделай стол', 'table'], ['сделай кружку', 'mug'], ['сделай машину', 'car']]) {
    const engine = createEngine({ packs: ['pack:ai-team'] });
    const start = engine.tools.work.start({ goal }).data;
    const res = runWorksheet(engine, start);
    const fin = engine.tools.work.audit({ id: start.id }).data;
    check(`${goal}: ни один шаг не упал`, res.failedAt.length === 0, JSON.stringify(res.failedAt));
    check(`${goal}: финал принят (done)`, fin.done === true, JSON.stringify(fin.problems));
    void subject;
  }
}

console.log('\n3. Аналог: лист ведёт через два замера, без них финал не принимается');
{
  const engine = createEngine({ packs: ['pack:ai-team'] });
  const T = engine.tools;
  const start = T.work.start({ goal: 'мир как в GTA, но по-другому' }).data;
  const ws = start.worksheet;
  const styleSteps = ws.steps.filter((s) => s.tool === 'style.check');
  check('в листе два замера стиля', styleSteps.length === 2, String(styleSteps.length));
  check('первый замер — до работы', ws.steps.findIndex((s) => s.tool === 'style.check') < ws.steps.findIndex((s) => s.tool === 'build.primitive')
    || ws.steps.filter((s) => s.tool === 'style.check')[0].n === 1);
  const res = runWorksheet(engine, start, {
    secondStyle: { genre: 'urban-dusk', palette: ['#ff3d7f', '#5ce1e6', '#c9a227', '#2b1c0e', '#3a1f5c'] },
  });
  const fin = T.work.audit({ id: start.id }).data;
  check('все шаги прошли', res.failedAt.length === 0, JSON.stringify(res.failedAt));
  check('два замера выполнены', res.styleRuns === 2, String(res.styleRuns));
  check('финал принят', fin.done === true, JSON.stringify(fin.problems));
  check('в хорошем виден рост своего лица', has(fin.good, '→'), JSON.stringify(fin.good));
}

console.log('\n4. Непроверенный рецепт не выдаётся за проверенный');
{
  // Рецепты, которые НЕ проходят сверку с предметом (меч, дом, лампа),
  // помечены как непроверенные: сеть получает честное «собери по канону»,
  // а не числа, за которые движок не отвечает.
  check('список проверенных не пуст', VERIFIED_RECIPES.length >= 3, JSON.stringify(VERIFIED_RECIPES));
  check('меч/дом/лампа не в списке проверенных',
    !VERIFIED_RECIPES.includes('sword') && !VERIFIED_RECIPES.includes('house') && !VERIFIED_RECIPES.includes('lamp'));
  const ws = buildWorksheet({ taskType: 'mesh', goal: 'сделай меч', subject: 'sword' });
  check('для непроверенного — честное слово', /Проверенного рецепта/.test(ws.honesty), ws.honesty);
  check('и всё равно есть канон числами', /×/.test(ws.honesty), ws.honesty);
  const noRecipe = ws.steps.filter((s) => s.tool === 'build.combine');
  check('выдуманного рецепта нет', noRecipe.length === 0);
}

console.log('\n5. Лист знает, чем предмет отличается: детали и коридоры');
{
  const ws = buildWorksheet({ taskType: 'mesh', goal: 'сделай стул', subject: 'chair' });
  const first = ws.steps[0];
  check('первый шаг — канон предмета', first.tool === 'build.proportions' && first.args.subject === 'chair');
  const text = ws.steps.map((s) => s.why).join(' ');
  check('названы обязательные детали', /сиденье/.test(text) && /спинк/.test(text) && /ног/.test(text), text.slice(0, 120));
  check('названы коридоры числами', /seatHeight|backrestHeight|0\.\d+–0\.\d+/.test(text), text.slice(0, 200));
}

console.log(`\n${failed === 0 ? '✓' : '✗'} Итог: ${passed} пройдено, ${failed} провалено`);
process.exit(failed === 0 ? 0 : 1);
