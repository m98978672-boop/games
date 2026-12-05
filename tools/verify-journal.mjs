#!/usr/bin/env node
/* Независимая проверка журнала RatCore ВНЕ движка (см. FORMAL-MODEL.md §3).
   Вход — JSON вида, который отдаёт work.journal:
     { "steps": [{n, tool, ok, errorCode, measure, verified}],
       "outcome": { "claimedDone": true, "note": "…" } }
   Печатает отпечаток, закон свежести и условие Холла; код выхода 0/1 —
   пригоден как внешний гейт для экспортированных журналов.

   Использование:
     node tools/verify-journal.mjs journal.json
     work.journal({ id }) → сохранить в journal.json → запустить этот файл */

import { readFileSync } from 'node:fs';
import { sealFingerprint, freshnessOf, hallOf, atomsOf } from '../ratcore/src/tools/journal-verifier.js';

const path = process.argv[2];
if (!path) {
  console.error('укажи путь к journal.json (экспорт work.journal)');
  process.exit(2);
}

let j;
try {
  j = JSON.parse(readFileSync(path, 'utf8'));
} catch (e) {
  console.error(`журнал не читается: ${e.message}`);
  process.exit(2);
}

const steps = Array.isArray(j.steps) ? j.steps : [];
const claimedDone = !j.outcome || j.outcome.claimedDone !== false;
const note = (j.outcome && j.outcome.note) || '';
const fp = sealFingerprint(steps);
const f = freshnessOf(steps, claimedDone, 0);
const h = hallOf(steps, claimedDone, note);
const atoms = atomsOf(claimedDone, note);
const sealed = j.seal && j.seal.id;
const sealMatches = sealed ? sealed === fp : null;

console.log(`отпечаток (cyrb53x2)   ${fp}`);
if (sealMatches === null) console.log('печать в журнале отсутствует (seal не сравнивали)');
else console.log(`печать в журнале       ${sealed} → ${sealMatches ? 'СОВПАДАЕТ — журнал подлинный' : 'НЕ совпадает: журнал изменён или не тот'}`);
console.log(`заявка                 ${claimedDone ? '«готово»' : 'честное «не смог»'}`);
console.log(`закон сохранения свежести`);
console.log(`  свежих бит           ${f.freshBits}`);
console.log(`  цена допуска         ${f.claimCost}`);
console.log(`  баланс               ${f.balance}${f.balance >= 0 ? '' : ` — НЕ ХВАТАЕТ ${-f.balance} БИТ`}`);
console.log(`  повторов-пустышек    ${f.redundantRepeats}`);
console.log(`условие Холла          атомов: ${atoms.length} (${atoms.join(', ') || '—'}), улик свежих: ${h.witnessCount} → ${h.hall ? 'СХОДИТСЯ' : 'НЕ СХОДИТСЯ'}`);

const ok = claimedDone
  ? f.balance >= 0 && h.hall && (sealMatches !== false)
  : sealMatches !== false;   // честное «не смог» не покупается, но журнал всё равно должен быть подлинным
process.exit(ok ? 0 : 1);
