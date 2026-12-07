/*
 * Регрессии районных территорий: контроль банд, захват, сохранение и очистка сейва.
 * Запуск: node rat-city/tests/territory.test.mjs
 */
import assert from 'node:assert/strict';
import { createRequire } from 'node:module';
import { fileURLToPath } from 'node:url';
import path from 'node:path';

const require = createRequire(import.meta.url);
const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const CORE = require(path.join(ROOT, 'src/core.js'));
const TERRITORY = require(path.join(ROOT, 'src/territory.js'));
let passed = 0;
function ok(condition, message) {
  assert.ok(condition, message);
  passed += 1;
  console.log('  ✓ ' + message);
}

console.log('\n[карта контроля]');
const initial = TERRITORY.create();
assert.equal(Object.keys(initial).length, CORE.MAP.districts.length);
for (const gang of CORE.GANGS) {
  ok(TERRITORY.countOwned(initial, gang.id) === 2, `${gang.name} начинает с двух районов`);
}
for (const district of CORE.MAP.districts) {
  const status = TERRITORY.get(initial, district.id);
  ok(CORE.GANGS.some((gang) => gang.id === status.owner), `${district.name}: у района есть действующий хозяин`);
  ok(status.control === 60 && Object.keys(status.influence).length === CORE.GANGS.length,
    `${district.name}: в карте есть контроль и влияние всех банд`);
}

console.log('\n[борьба за район]');
const contested = TERRITORY.create();
const before = TERRITORY.get(contested, 'clubland');
assert.equal(before.owner, 'neon');
const firstAction = TERRITORY.addInfluence(contested, 'clubland', 'tail', 14);
ok(firstAction.ok && !firstAction.captured, 'первая работа повышает влияние, но ещё не переворачивает район');
ok(TERRITORY.get(contested, 'clubland').influence.tail > before.influence.tail,
  'влияние своей банды записано в район');
let capture = firstAction;
for (let i = 0; i < 6 && !capture.captured; i += 1) {
  capture = TERRITORY.addInfluence(contested, 'clubland', 'tail', 14);
}
ok(capture.captured && capture.previousOwner === 'neon' && capture.owner === 'tail',
  'несколько активностей передают район от Неоновых Хвостатым');
ok(TERRITORY.countOwned(contested, 'tail') === 3 && TERRITORY.countOwned(contested, 'neon') === 1,
  'захват обновляет территориальный баланс города');

const friendly = TERRITORY.get(contested, 'clubland');
const strengthened = TERRITORY.addInfluence(contested, 'clubland', 'tail', 10);
ok(!strengthened.captured && strengthened.owner === 'tail' && strengthened.control > friendly.control,
  'работа на своей территории укрепляет контроль без повторного захвата');

console.log('\n[сохранение и валидация]');
const restored = TERRITORY.normalize(JSON.parse(JSON.stringify(contested)));
ok(JSON.stringify(restored) === JSON.stringify(contested), 'состояние районов переживает JSON-сохранение без потерь');
const dirty = TERRITORY.normalize({
  clubland: { owner: 'unknown-gang', influence: { tail: 999, neon: -4, dock: 'bad', injected: 100 } },
  unknownDistrict: { owner: 'tail', influence: { tail: 100 } },
});
ok(dirty.clubland.owner === 'tail' && dirty.clubland.influence.tail === 100 && dirty.clubland.influence.neon === 0,
  'недопустимые значения ограничиваются, а лидерство вычисляется по влиянию');
ok(!Object.hasOwn(dirty, 'unknownDistrict') && !Object.hasOwn(dirty.clubland.influence, 'injected'),
  'неизвестные районы и банды из сейва отбрасываются');
ok(!TERRITORY.addInfluence(dirty, 'missing', 'tail', 10).ok &&
   !TERRITORY.addInfluence(dirty, 'docks', 'unknown-gang', 10).ok,
  'нельзя менять карту неизвестным районом или выдуманной бандой');

console.log(`\n✓ Проверки контроля районов пройдены (${passed}).`);
