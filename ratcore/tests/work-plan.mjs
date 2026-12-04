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
//
// Соглашение листа: шаг build.primitive с parts[] создаёт ДЕТАЛИ и держит на
// них ссылки. Дальше шаг может ссылаться на деталь номером (`part: 0`) —
// исполнитель подставляет хэндл сам.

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
  let last = null; // последняя модель ИЛИ массив деталей
  let parts = null; // детали, созданные в шаге build.primitive с parts[]
  let texture = null; // материал, сделанный шагом build.texGenerate
  const textures = []; // все материалы по порядку (для атласа: <texGenerate N>)
  let styleRuns = 0;
  const failedAt = [];
  for (const s of start.worksheet.steps) {
    let r = null;
    try {
      if (s.tool === 'build.proportions') r = T.build.proportions(s.args);
      else if (s.tool === 'build.primitive' && s.args.parts) {
        // Цвет детали ставится здесь же: build.paint запекает материал в
        // текстуру и меш не перекрашивает.
        parts = s.args.parts.map((p) => T.build.primitive(p.primitive).data);
        last = parts;
        r = { ok: parts.every(Boolean) };
      } else if (s.tool === 'build.primitive') { r = T.build.primitive({ kind: 'box', ...s.args }); last = r.data; }
      else if (s.tool === 'build.texGenerate') {
        // Материал делает движок: лист даёт kind/цвета, а картинку рисует
        // texGenerate. Пропускать этот шаг нельзя — именно он и есть ответ
        // на «модель без текстуры = недоделка».
        r = T.build.texGenerate(s.args);
        texture = r.ok ? r.data : null;
        if (r.ok) textures.push(r.data);
      } else if (s.tool === 'build.paint') {
        // Красим КАЖДУЮ деталь до сборки: своя краска у детали, пока её
        // вершины не сварены с соседями.
        let painted = 0;
        for (let i = 0; i < (parts ? parts.length : 0); i++) {
          const pr = T.build.paint({ mesh: parts[i], color: s.args.color, color2: s.args.color2, size: 64, pattern: s.args.pattern, seed: 7 });
          if (pr.ok) painted++;
        }
        r = { ok: painted > 0 && painted === (parts ? parts.length : 0), painted };
      } else if (s.tool === 'build.bevel' && Number.isInteger(s.args.part)) {
        // Фаска ОДНОЙ детали до сборки: ссылка по номеру, как написано в листе.
        r = T.build.bevel({ mesh: parts[s.args.part], width: s.args.width });
        if (r.ok) parts[s.args.part] = r.data.mesh;
      } else if (s.tool === 'build.combine') {
        // Подставляем фактуры деталей: <texGenerate N> → N-я по счёту текстура.
        const texOf = (ref) => {
          const m = /^<texGenerate (\d+)>$/.exec(String(ref || ''));
          return m ? textures[Number(m[1]) - 1] || null : null;
        };
        r = T.build.combine({
          parts: s.args.parts.map((p, i) => {
            const t = texOf(p.texture);
            return {
              mesh: parts ? parts[i] : last[i],
              offset: p.offset,
              ...(p.rotate ? { rotate: p.rotate } : {}),
              ...(t ? { texture: t } : {}),
            };
          }),
        });
        last = r.data;
      } else if (s.tool === 'build.inspect') r = T.build.inspect({ mesh: last });
      else if (s.tool === 'build.probe') r = T.build.probe({ mesh: last });
      else if (s.tool === 'build.fillHoles') { r = T.build.fillHoles({ mesh: last }); if (r.ok) last = r.data.mesh; }
      else if (s.tool === 'build.snapshot') r = T.build.snapshot({ mesh: last, views: s.args.views, ...(s.args.texture && texture ? { texture } : {}) });
      else if (s.tool === 'build.subjectCheck') r = T.build.subjectCheck({ mesh: last, subject: s.args.subject });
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
  return { failedAt, styleRuns, texture, last };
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

console.log('\n2. Лист выполним дословно: предметы доходят до принятого финала');
{
  for (const goal of ['сделай стул', 'сделай стол', 'сделай кружку', 'сделай машину', 'сделай меч', 'сделай дом', 'сделай лампу']) {
    const engine = createEngine({ packs: ['pack:ai-team'] });
    const start = engine.tools.work.start({ goal }).data;
    const res = runWorksheet(engine, start);
    const fin = engine.tools.work.audit({ id: start.id }).data;
    check(`${goal}: ни один шаг не упал`, res.failedAt.length === 0, JSON.stringify(res.failedAt));
    check(`${goal}: финал принят (done)`, fin.done === true, JSON.stringify(fin.problems));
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
  check('первый замер — до работы', styleSteps[0].n === 1);
  const res = runWorksheet(engine, start, {
    secondStyle: { genre: 'urban-dusk', palette: ['#ff3d7f', '#5ce1e6', '#c9a227', '#2b1c0e', '#3a1f5c'] },
  });
  const fin = T.work.audit({ id: start.id }).data;
  check('все шаги прошли', res.failedAt.length === 0, JSON.stringify(res.failedAt));
  check('два замера выполнены', res.styleRuns === 2, String(res.styleRuns));
  check('финал принят', fin.done === true, JSON.stringify(fin.problems));
  check('в хорошем виден рост своего лица', has(fin.good, '→'), JSON.stringify(fin.good));
}

console.log('\n4. Рецепт проверен прогоном, а не на вид');
{
  // В списке проверенных — только те, чьи листы исполнялись дословно и
  // прошли ВСЕ проверки: пропорции, читаемость и «стоит на полу». Стул сюда
  // не попал бы, если бы висел в воздухе (первые версии рецепта висели на
  // 21 см, и числа при этом сходились).
  check('список проверенных не пуст', VERIFIED_RECIPES.length >= 5, JSON.stringify(VERIFIED_RECIPES));
  check('в проверенных все восемь предметов движка',
    ['chair', 'table', 'bottle', 'mug', 'car', 'sword', 'house', 'lamp'].every((s) => VERIFIED_RECIPES.includes(s)),
    JSON.stringify(VERIFIED_RECIPES));

  // Для предмета БЕЗ проверенного рецепта (кресло) лист обязан сказать это
  // прямо, а не выдать правдоподобные числа, за которые движок не отвечает.
  const ws = buildWorksheet({ taskType: 'mesh', goal: 'сделай кресло', subject: 'armchair' });
  check('для непроверенного — честное слово', /Проверенного рецепта/.test(ws.honesty), ws.honesty.slice(0, 80));
  check('и канон числами всё равно дан', /×/.test(ws.honesty), ws.honesty.slice(0, 120));
  check('выдуманного рецепта нет', ws.steps.filter((s) => s.tool === 'build.combine').length === 0);
}

console.log('\n5. Лист знает порядок: фаска до сборки, земля проверяется');
{
  const ws = buildWorksheet({ taskType: 'mesh', goal: 'сделай стул', subject: 'chair' });
  const bevelSteps = ws.steps.filter((s) => s.tool === 'build.bevel');
  const combineStep = ws.steps.find((s) => s.tool === 'build.combine');
  check('фаска есть и идёт ДО сборки',
    bevelSteps.length > 0 && bevelSteps[0].n < combineStep.n,
    JSON.stringify(bevelSteps.map((s) => s.n)));
  check('фаска ссылается на конкретную деталь, а не на всю модель',
    bevelSteps.every((s) => Number.isInteger(s.args.part)), JSON.stringify(bevelSteps.map((s) => s.args)));
  // Лишний шаг фаски без ссылки на деталь = фаска всей модели, а она рвёт
  // стыки (RC-211). Такой шаг нельзя выдавать: он гарантированно падает.
  check('нет шага фаски «по всей модели»',
    ws.steps.filter((s) => s.tool === 'build.bevel').every((s) => Number.isInteger(s.args.part)),
    JSON.stringify(ws.steps.filter((s) => s.tool === 'build.bevel').map((s) => s.args)));
  check('есть шаг проверки «стоит на полу»',
    ws.steps.some((s) => s.tool === 'build.probe'), JSON.stringify(ws.steps.map((s) => s.tool)));
  check('земля есть в критерии готовности', has(ws.done, 'onGround'), JSON.stringify(ws.done));

  const text = ws.steps.map((s) => s.why).join(' ');
  check('названы обязательные детали', /сиденье/.test(text) && /спинк/.test(text) && /ног/.test(text), text.slice(0, 120));
  check('названы коридоры числами', /seatHeight|backrestHeight|0\.\d+–0\.\d+/.test(text), text.slice(0, 200));
}

console.log('\n6. Висящая модель не принимается, даже если числа сошлись');
{
  // Ровно тот баг, который был: примитивы ставятся низом на ноль, а рецепт
  // писал смещения как для центрированных — стул висел в воздухе на 21 см и
  // проходил все проверки пропорций.
  const engine = createEngine({ packs: ['pack:ai-team'] });
  const T = engine.tools;
  const id = T.work.start({ goal: 'сделай стул' }).data.id;
  const P = (k, a) => T.build.primitive({ kind: k, ...a }, { workId: id }).data;
  const legs = [];
  for (const x of [-0.19, 0.19]) for (const z of [-0.19, 0.19]) legs.push({ mesh: P('cylinder', { r: 0.022, h: 0.43 }), offset: [x, 0.215, z] });
  const mesh = T.build.combine({ parts: [
    { mesh: P('box', { w: 0.45, h: 0.04, d: 0.45 }), offset: [0, 0.45, 0] },
    { mesh: P('box', { w: 0.45, h: 0.42, d: 0.04 }), offset: [0, 0.47, -0.205] },
    ...legs,
  ] }, { workId: id }).data;
  T.build.inspect({ mesh }, { workId: id });
  T.build.probe({ mesh }, { workId: id });
  T.build.snapshot({ mesh, size: 48 }, { workId: id });
  const fin = T.work.finish({ id }).data;
  check('финал не принят', fin.accepted === false, JSON.stringify(fin.problems));
  check('и сказано, что модель висит', has(fin.problems, 'висит в воздухе'), JSON.stringify(fin.problems));
}

console.log('\n7. Материал: модель без текстуры — недоделка, и это видно в картинке');
{
  const engine = createEngine({ packs: ['pack:ai-team'] });
  const T = engine.tools;
  const start = T.work.start({ goal: 'сделай стул' }).data;
  const ws = start.worksheet;

  // В листе есть шаг материала и шаг покраски — ДО сборки.
  const texStep = ws.steps.find((s) => s.tool === 'build.texGenerate');
  const combineIdx = ws.steps.findIndex((s) => s.tool === 'build.combine');
  check('лист требует материал', Boolean(texStep), JSON.stringify(ws.steps.map((s) => s.tool)));
  check('материал делается ДО сборки, а не после',
    ws.steps.indexOf(texStep) < combineIdx,
    `tex=${ws.steps.indexOf(texStep)} combine=${combineIdx}`);

  // Цвет детали — часть примитива. Проверяем, что лист его РЕАЛЬНО передаёт:
  // пока он этого не делал, «материал» существовал только в тексте шага, а
  // модель оставалась залитой одним цветом (ровно та недоделка).
  const partsStep = ws.steps.find((s) => s.tool === 'build.primitive' && s.args.parts);
  const colorEverywhere = partsStep && partsStep.args.parts.every((p) => /^#[0-9a-f]{6}$/i.test(p.primitive.color || ''));
  check('цвет задан у КАЖДОЙ детали', Boolean(colorEverywhere),
    JSON.stringify(partsStep && partsStep.args.parts.map((p) => p.primitive.color)));
  check('детали окрашены по-разному (не заливка)', partsStep
    && new Set(partsStep.args.parts.map((p) => p.primitive.color)).size > 1,
    JSON.stringify([...new Set(partsStep ? partsStep.args.parts.map((p) => p.primitive.color) : [])]));
  check('цвета материала — числа, а не «красиво»',
    /^#[0-9a-f]{6}$/i.test(texStep.args.baseColor) && /^#[0-9a-f]{6}$/i.test(texStep.args.accentColor),
    JSON.stringify(texStep.args));
  check('критерий готовности требует видимую текстуру',
    has(ws.done, 'текстура'), JSON.stringify(ws.done));
  check('и запрещает сдавать голую геометрию', has(ws.guard, 'голую геометрию'), JSON.stringify(ws.guard));

  // Текстура реально попадает в картинку: считаем РАЗНЫЕ цвета на снимке.
  T.work.start({ goal: 'сделай стул' });
  const run = runWorksheet(engine, start);
  check('лист прошёл дословно', run.failedAt.length === 0, JSON.stringify(run.failedAt));
  check('материал создан', Boolean(run.texture));

  const shotPlain = T.build.snapshot({ mesh: run.last, views: ['iso'], size: 64 });
  const shotTex = T.build.snapshot({ mesh: run.last, views: ['iso'], size: 64, texture: run.texture });
  const countColors = (base64) => {
    const png = Buffer.from(base64, 'base64');
    const set = new Set();
    for (let i = 0; i < png.length; i += 7) set.add(png[i]);
    return set.size;
  };
  const plain = countColors(shotPlain.data.base64);
  const tex = countColors(shotTex.data.base64);
  check('снимок с текстурой богаче однотонного', tex > plain + 2, `без: ${plain}, с текстурой: ${tex}`);
  check('снимок не пустой', shotTex.data.bytes > 1000, String(shotTex.data.bytes));

  // И главное: материал ВИДЕН в самом меше, а не только в шаге листа.
  const mat = T.build.inspect({ mesh: run.last }).data.material;
  check('после листа модель окрашена в несколько цветов', mat.painted === true && mat.colors > 1, JSON.stringify(mat));
  check('и у неё есть развёртка под текстуру', mat.uvs === true && mat.uvSpan > 0.5, JSON.stringify(mat));
}

console.log('\n8. Материал измеряется числом, а не обещанием');
{
  const engine = createEngine({ packs: ['pack:ai-team'] });
  const T = engine.tools;
  const gray = T.build.combine({ parts: [
    { mesh: T.build.primitive({ kind: 'box', w: 1, h: 1, d: 1 }).data, offset: [0, 0, 0] },
  ] }).data;
  const grayMat = T.build.inspect({ mesh: gray }).data.material;
  check('голая модель: один материал', grayMat.colors === 1 && grayMat.painted === false, JSON.stringify(grayMat));

  const two = T.build.combine({ parts: [
    { mesh: T.build.primitive({ kind: 'box', w: 1, h: 0.1, d: 1, color: '#8a5a2b' }).data, offset: [0, 0.5, 0] },
    { mesh: T.build.primitive({ kind: 'cylinder', r: 0.05, h: 0.5, color: '#3a2415' }).data, offset: [0.3, 0, 0.3] },
  ] }).data;
  const twoMat = T.build.inspect({ mesh: two }).data.material;
  check('цвета деталей пережили сборку', twoMat.colors === 2 && twoMat.painted === true, JSON.stringify(twoMat));
  check('развёртка есть у собранной модели', twoMat.uvs === true && twoMat.uvSpan > 0.5, JSON.stringify(twoMat));
}

console.log(`\n${failed === 0 ? '✓' : '✗'} Итог: ${passed} пройдено, ${failed} провалено`);
process.exit(failed === 0 ? 0 : 1);
