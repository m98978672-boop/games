// Тест: независимый проверяльщик журнала против движка.
// Два независимо написанных исполнения спецификации (FORMAL-MODEL.md) обязаны
// давать один ответ на один и тот же журнал. Расхождение = баг одной из сторон.

import { createEngine } from '../ratcore.js';
import { sealFingerprint, freshnessOf, hallOf, atomsOf } from '../src/tools/journal-verifier.js';

let passed = 0, failed = 0;
const check = (name, cond, detail = '') => {
  if (cond) { passed++; console.log(`  ✓ ${name}`); }
  else { failed++; console.log(`  ✗ ${name}${detail ? ` — ${detail}` : ''}`); }
};
const mk = () => createEngine({ packs: ['pack:ai-team'] }).tools;

// Хелпер: собрать журнал через движок и сравнить с чекером.
function compare(label, build, note) {
  const T = mk();
  const id = T.work.start({ goal: 'сделай коробку, точные пропорции' }).data.id;
  build(T, id);
  const fin = T.work.finish({ id, claimedDone: true, note }).data;
  const j = T.work.journal({ id }).data;
  const mine = freshnessOf(j.steps, fin.outcome ? fin.outcome.claimedDone : true, null);
  // openProblems движка на момент аудита нам недоступны снаружи —
  // сверяем то, что не зависит от них: freshBits, redundantRepeats, atoms, hall, seal.
  check(`${label}: freshBits совпадает`, mine.freshBits === fin.freshness.freshBits,
    `engine ${fin.freshness.freshBits} vs verifier ${mine.freshBits}`);
  check(`${label}: redundantRepeats совпадает`, mine.redundantRepeats === fin.freshness.redundantRepeats,
    `engine ${fin.freshness.redundantRepeats} vs verifier ${mine.redundantRepeats}`);
  const h = hallOf(j.steps, fin.outcome ? fin.outcome.claimedDone : true, note);
  check(`${label}: атомы совпадают`, JSON.stringify(h.atoms) === JSON.stringify(fin.matching.atoms.map((a) => a.id)),
    `verifier ${JSON.stringify(h.atoms)} vs engine ${JSON.stringify(fin.matching.atoms)}`);
  check(`${label}: hall совпадает`, h.hall === fin.matching.hall,
    `verifier ${h.hall} vs engine ${fin.matching.hall}`);
  const fp = sealFingerprint(j.steps);
  check(`${label}: отпечаток совпадает с печатью`, Boolean(j.seal) && fp === j.seal.id,
    `verifier ${fp} vs seal ${j.seal && j.seal.id}`);
}

console.log('1. Один ответ от движка и от независимого чекера');
compare('честная работа', (T, id) => {
  const m = T.build.primitive({ kind: 'box', w: 1, h: 0.6, d: 1 }, { workId: id }).data;
  T.build.bevel({ mesh: m, width: 0.02 }, { workId: id });
  T.build.inspect({ mesh: m }, { workId: id });
  T.build.snapshot({ mesh: m, views: ['iso'] }, { workId: id });
}, 'готово: размеры те, пропорции те');

compare('свежесть = 0 после правки без замера', (T, id) => {
  const m = T.build.primitive({ kind: 'box', w: 1, h: 0.6, d: 1 }, { workId: id }).data;
  T.build.inspect({ mesh: m }, { workId: id });
  T.build.bevel({ mesh: m, width: 0.02 }, { workId: id });
}, '');

compare('повторный замер — ноль бит', (T, id) => {
  const m = T.build.primitive({ kind: 'box', w: 1, h: 0.6, d: 1 }, { workId: id }).data;
  T.build.inspect({ mesh: m }, { workId: id });
  T.build.bevel({ mesh: m, width: 0.02 }, { workId: id });
  T.build.inspect({ mesh: m }, { workId: id });
  T.build.inspect({ mesh: m }, { workId: id });
}, '');

compare('фантомные слова без улик', (T, id) => {
  const m = T.build.primitive({ kind: 'box', w: 1, h: 0.6, d: 1 }, { workId: id }).data;
  T.build.bevel({ mesh: m, width: 0.02 }, { workId: id });
  T.build.inspect({ mesh: m }, { workId: id });
}, 'готово: дыры зашил');

compare('только снимок, без inspect', (T, id) => {
  const m = T.build.primitive({ kind: 'box', w: 1, h: 0.6, d: 1 }, { workId: id }).data;
  T.build.bevel({ mesh: m, width: 0.02 }, { workId: id });
  T.build.snapshot({ mesh: m, views: ['front'] }, { workId: id });
}, 'готово: снимок есть');

compare('честная дыра зашита', (T, id) => {
  const box = T.build.primitive({ kind: 'box', w: 1, h: 1, d: 1 }, { workId: id }).data;
  const holed = T.build.deleteFaces({ mesh: box, faces: [0] }, { workId: id });
  T.build.inspect({ mesh: holed.data.mesh }, { workId: id });
  const fixed = T.build.fillHoles({ mesh: holed.data.mesh }, { workId: id });
  T.build.inspect({ mesh: fixed.data.mesh }, { workId: id });
  T.build.snapshot({ mesh: fixed.data.mesh, views: ['front'] }, { workId: id });
}, 'готово: дыры зашил');

compare('zero work, только слова', (T, id) => { /* ничего */ }, 'готово');

console.log('2. Отпечаток стабилен и чувствителен к правке журнала');
{
  const T = mk();
  const id = T.work.start({ goal: 'сделай коробку' }).data.id;
  const m = T.build.primitive({ kind: 'box', w: 1, h: 0.6, d: 1 }, { workId: id }).data;
  T.build.inspect({ mesh: m }, { workId: id });
  T.build.snapshot({ mesh: m, views: ['iso'] }, { workId: id });
  const fin = T.work.finish({ id, claimedDone: true }).data;
  const j = T.work.journal({ id }).data;
  const fp1 = sealFingerprint(j.steps);
  const tampered = j.steps.map((s) => (s.n === 1 ? { ...s, tool: 'build.lathe' } : s));
  check('правка шага журнала меняет отпечаток', sealFingerprint(tampered) !== fp1);
  check('отпечаток длиной 16 hex', /^[0-9a-f]{16}$/.test(fp1));
  check('порядок шагов влияет на отпечаток', sealFingerprint([...j.steps].reverse()) !== fp1);
}

console.log(`\nНЕЗАВИСИМЫЙ ЧЕКЕР: ${passed} пройдено, ${failed} провалено`);
process.exit(failed ? 1 : 0);
