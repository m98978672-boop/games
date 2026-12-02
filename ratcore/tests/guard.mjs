// Тест: протокол антибаг и протокол антиошибка.
//
// Движок обещает «не бросать исключений и всегда отвечать честно». У обещания
// две дыры:
//   · АНТИОШИБКА — вызов падает: NaN, пустой массив, чужой хэндл, тупик.
//     Пользователь получает стектрейс вместо «не хватает mesh».
//   · АНТИБАГ — вызов НЕ падает, но врёт: успех без данных, NaN в ответе.
//     Это хуже: сеть получает ok:true и строит на этом дальше.
//
// Здесь проверяется, что оба случая превращаются в понятный отказ.

import { createEngine } from '../ratcore.js';
import { findRotten, sanitizeResult, toHonestFailure, preflight, LIMITS } from '../src/tools/guard-protocol.js';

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

console.log('1. Порча находится в глубине');
{
  check('NaN в корне', findRotten(NaN).length === 1);
  check('Infinity в корне', findRotten(Infinity).length === 1);
  check('NaN в глубине назван путём', /data\.list\[1\]/.test(findRotten({ data: { list: [1, NaN] } })[0].path),
    findRotten({ data: { list: [1, NaN] } })[0].path);
  check('чистые данные не трогает', findRotten({ a: 1, b: [2, 3], c: 'ок' }).length === 0);
  check('-0 не считается порчей', findRotten({ a: -0 }).length === 0);
  check('функция в данных — порча', findRotten({ f: () => 1 }).length === 1);
  check('тайпированный массив проверяется', findRotten({ buf: new Float32Array([1, NaN, 3]) }).length === 1);
  check('хэндл не разбирается вглубь', findRotten({ mesh: { __kind: 'RatCoreMeshHandle', id: 'm1' } }).length === 0);
}

console.log('\n2. Успех без данных — это не успех');
{
  check('undefined → отказ', sanitizeResult(undefined, { tool: 'x' }).ok === false);
  check('код не выдуман, а объяснён', sanitizeResult(undefined, { tool: 'x' }).error.code === 'RC-999');
  check('и сказано, что это баг движка', /баг движка/i.test(sanitizeResult(undefined, { tool: 'x' }).error.hint),
    sanitizeResult(undefined, { tool: 'x' }).error.hint);
  check('пустой объект — законный ответ', sanitizeResult({}, { tool: 'x' }).ok !== false);
}

console.log('\n3. Падение превращается в диагноз');
{
  const rat = Object.assign(new Error('нет меша'), { code: 'RC-201', hint: 'передай mesh' });
  const a = toHonestFailure(rat, { tool: 'build.probe' });
  check('свой код сохраняется', a.error.code === 'RC-201');
  check('подсказка сохраняется', a.error.hint === 'передай mesh');
  check('это ожидаемая ошибка, а не баг', a.failureKind === 'expected');

  const crash = toHonestFailure(new TypeError("Cannot read properties of undefined (reading 'x')"), { tool: 'build.probe' });
  check('падение помечается как внутреннее', crash.failureKind === 'internal');
  check('и получает подсказку про аргументы', /аргумент/i.test(crash.error.hint), crash.error.hint);
  const stack = toHonestFailure(new Error('x'), { tool: 't', includeStack: true });
  check('стек необязателен', typeof stack.error.stack === 'string');
}

console.log('\n4. Аргументы проверяются заранее');
{
  check('NaN число — поймано', preflight('t', { w: NaN }, { w: { type: 'number' } }).ok === false);
  check('Infinity — поймано', preflight('t', { w: Infinity }, { w: { type: 'number' } }).ok === false);
  check('строка вместо числа — поймано', preflight('t', { w: '10' }, { w: { type: 'number' } }).ok === false);
  check('границы соблюдаются', preflight('t', { w: 0 }, { w: { type: 'number', min: 1 } }).ok === false);
  check('целое требуется по делу', preflight('t', { n: 1.5 }, { n: { type: 'number', integer: true } }).ok === false);
  check('массив требуется по делу', preflight('t', { a: 'x' }, { a: { type: 'array' } }).ok === false);
  check('нормальные аргументы проходят', preflight('t', { w: 0.5 }, { w: { type: 'number', min: 0, max: 1 } }).ok === true);
  check('отсутствующий аргумент не ошибка', preflight('t', {}, { w: { type: 'number' } }).ok === true);
  check('лимиты объявлены', LIMITS.maxVertices > 0 && LIMITS.maxTextureSide > 0);
}

console.log('\n5. Живые инструменты: движок не врёт');
{
  const T = mk();
  const m = T.build.primitive({ kind: 'box', w: 1, h: 1, d: 1 }).data;
  const p = T.build.probe({ mesh: m });
  check('probe отдаёт конечные числа', p.ok && Number.isFinite(p.data.volume));
  check('нигде в ответе нет NaN', findRotten(p.data).length === 0, JSON.stringify(findRotten(p.data).slice(0, 2)));

  const bad = T.build.probe({ mesh: { __kind: 'RatCoreMeshHandle', id: 'чужой' } });
  check('чужой хэндл — понятный отказ, а не стектрейс', bad.ok === false && /RC-10\d/.test(bad.error.code), bad.error && bad.error.code);
  check('и у отказа есть подсказка', typeof bad.error.autoFixHint === 'string' && bad.error.autoFixHint.length > 10);

  const insane = T.build.primitive({ kind: 'box', w: NaN, h: 1, d: 1 });
  check('NaN в геометрии — отказ с кодом', insane.ok === false, JSON.stringify(insane.data && insane.data.size));
  check('код объясняет именно геометрию', /RC-20\d/.test(insane.error.code), insane.error && insane.error.code);

  const snapshot = T.build.snapshot({ mesh: m, size: 32 });
  check('base64-картинка не принята за порчу', snapshot.ok === true, snapshot.error && snapshot.error.message);
}

console.log('\n6. Сломанный инструмент не роняет движок');
{
  // Худший случай: инструмент возвращает мусор. Протокол обязан это поймать,
  // а не пропустить наружу как успех.
  const rotten = sanitizeResult({ size: { x: NaN } }, { tool: 'dev.rotten' });
  check('мусор в ответе — отказ', rotten.ok === false && rotten.guarded === 'rotten_data');
  check('и назван адрес порчи', /size\.x/.test(rotten.error.message), rotten.error.message);
  check('и не советует «используй результат»', /Не используй/.test(rotten.error.hint), rotten.error.hint);

  const T = mk();
  // Реальный вызов с мусором внутри: combine с NaN-сдвигом.
  const box = T.build.primitive({ kind: 'box', w: 1, h: 1, d: 1 }).data;
  const combined = T.build.combine({ parts: [{ mesh: box, offset: [NaN, 0, 0] }] });
  check('NaN в сборке не проходит молча', combined.ok === false, combined.ok ? JSON.stringify(combined.data && combined.data.bounds) : '');
  check('и объясняет, что не так', /NaN|конечн/i.test(combined.error.message), combined.error && combined.error.message);
}

console.log('\n7. Успех остаётся успехом');
{
  const T = mk();
  const m = T.build.primitive({ kind: 'box', w: 1, h: 1, d: 1 }).data;
  const r = T.build.inspect({ mesh: m });
  check('обычный вызов не тронут', r.ok === true && !r.guarded);
  check('и данных столько же, сколько было', r.data && typeof r.data.defects.open === 'number', JSON.stringify(r.data && Object.keys(r.data)));
  const desc = T.build.describe({ mesh: m });
  check('строковые ответы проходят', desc.ok === true && typeof desc.data === 'object');
}

console.log(`\nПРОТОКОЛЫ УСТОЙЧИВОСТИ: ${passed} пройдено, ${failed} провалено`);
if (failed > 0) process.exitCode = 1;
