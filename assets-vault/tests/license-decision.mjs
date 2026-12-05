// Тесты «читателя лицензий»: assets-vault/tools/license-decision.mjs
// Запуск: node assets-vault/tests/license-decision.mjs
import { decide } from '../tools/license-decision.mjs';

let failed = 0;
const ok = (c, m) => { if (c) console.log('  ✓ ' + m); else { console.error('  ✗ ' + m); failed++; } };

console.log('ASSETS-VAULT — читатель лицензий');
const base = { commercial: true, distributed: true, modified: false, attribution: true };

// --- где «дыра» = выполненное условие ---
ok(decide({ ...base, license: 'CC-BY-NC-4.0', commercial: false }).verdict === 'allowed', 'NC + бесплатный проект → можно (условие выполнено, не обход)');
ok(decide({ ...base, license: 'CC-BY-NC-4.0', commercial: true }).verdict === 'denied', 'NC + коммерческая витрина → нельзя');
ok(decide({ ...base, license: 'CC-BY-NC-SA-4.0', commercial: false, modified: true }).verdict === 'allowed', 'NC-SA + некоммерческий + правки → можно, с ShareAlike');

// --- ND: изменять нельзя, дословно можно ---
ok(decide({ ...base, license: 'CC-BY-ND-4.0', modified: true }).verdict === 'denied', 'ND + правки → нельзя');
ok(decide({ ...base, license: 'CC-BY-ND-4.0', modified: false }).verdict === 'allowed', 'ND + дословно + атрибуция → можно');

// --- BY: атрибуция — условие, без неё нельзя ---
ok(decide({ ...base, license: 'CC-BY-4.0', attribution: false }).verdict === 'denied', 'BY без атрибуции → нельзя');
ok(decide({ ...base, license: 'CC-BY-4.0', attribution: true }).verdict === 'allowed', 'BY с атрибуцией → можно');

// --- SA: изменения включают ShareAlike ---
const sa = decide({ ...base, license: 'CC-BY-SA-4.0', modified: true, attribution: true });
ok(sa.verdict === 'allowed' && sa.obligations.some((o) => o.includes('ShareAlike')), 'SA + правки → обязанность ShareAlike');
const saCopy = decide({ ...base, license: 'CC-BY-SA-4.0', modified: false, attribution: true });
ok(saCopy.obligations.some((o) => o.includes('дословно')), 'SA без правок → ShareAlike не включается');

// --- CC0 и permissive code ---
ok(decide({ ...base, license: 'CC0-1.0', attribution: false }).verdict === 'allowed', 'CC0 без атрибуции → можно');
ok(decide({ ...base, license: 'MIT', attribution: true }).verdict === 'allowed', 'MIT с notice → можно');
ok(decide({ ...base, license: 'MIT', attribution: false }).verdict === 'denied', 'MIT без notice → нельзя');
ok(decide({ ...base, license: 'Apache-2.0', attribution: true }).verdict === 'allowed', 'Apache-2.0 с notice → можно');

// --- «в лицензии не сказано» = прав нет, а не «можно» ---
const nonePrivate = decide({ license: '', commercial: false, distributed: false, modified: false, attribution: false });
ok(nonePrivate.verdict === 'uncertain', 'тишина + строго личное, не распространяется → «неясно», не «можно»');
const nonePublic = decide({ license: 'all-rights-reserved', commercial: false, distributed: true, modified: false, attribution: false });
ok(nonePublic.verdict === 'denied', 'тишина + распространение → нельзя');
ok(decide({ ...base, license: 'WTFPL-bruh' }).verdict === 'denied', 'незнакомая лицензия → по умолчанию нельзя');

if (failed) { console.error(`\n✗ Провалено проверок: ${failed}`); process.exit(1); }
console.log('\n✓ Читатель лицензий работает честно');
