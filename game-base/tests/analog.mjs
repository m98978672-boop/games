// БАЗА — тесты проверяльщика «аналог игры» (tools/analog-check.mjs).
// Запуск: node tests/analog.mjs
import { checkAnalog } from '../tools/analog-check.mjs';
import { execFileSync } from 'node:child_process';
import { fileURLToPath } from 'node:url';
import { dirname, join } from 'node:path';

const root = join(dirname(fileURLToPath(import.meta.url)), '..');
let failed = 0;
const ok = (c, m) => { if (c) console.log('  ✓ ' + m); else { console.error('  ✗ ' + m); failed++; } };

console.log('БАЗА — проверка аналога игры');

const good1to1 = {
  name: 'Морской бой Ретро',
  source: { name: 'Some Open Fleet Game', url: 'https://example.invalid/repo', license: 'MIT' },
  scale: '1:1',
  covered: ['расстановка кораблей', 'залп по клеткам', 'повторный выстрел по попаданию', 'подсчёт очков', 'ИИ-противник', 'звуки выстрела'],
  omitted: [],
  ownArt: true,
  assetsCopied: [],
  reusedWithLicense: [],
  attribution: 'По мотивам Some Open Fleet Game (MIT), автор Example; лицензия в LICENSE.txt',
};

const good1to2 = {
  name: 'Средневековый штурм',
  source: { name: 'Stronghold (жанр)', url: '', license: 'proprietary-genre' },
  scale: '1:2',
  covered: ['стены и башни', 'производство еды', 'тренажёр лука', 'осада ворот'],
  omitted: [
    { name: 'дипломатия', why: 'вне ядра осады, второй жанр в одной игре не нужен' },
    { name: 'кампания 40 миссий', why: '1:2, не 1:1: половина без полного производства нечестна' },
    { name: 'рынок', why: 'дублировал бы производство еды решений не добавил вовсе' },
    { name: 'мультиплеер', why: 'нет сервера и баланса честнее оставить за бортом' },
  ],
  ownArt: true,
  assetsCopied: [],
  attribution: '',
};

ok(checkAnalog(good1to1).ok, 'честный 1:1 (MIT + атрибуция) принят');
ok(checkAnalog(good1to2).ok, 'честный 1:2 (50%, пропуски с причинами) принят');
ok(checkAnalog({ ...good1to2, license: undefined, source: { name: 'X', url: '', license: 'proprietary-genre' } }).ok, 'proprietary-genre принимается без атрибуции');

// --- масштаб обязан быть правдой ---
const bad11withOmissions = { ...good1to1, omitted: [{ name: 'мультиплеер', why: 'сервер не делаем совсем' }] };
ok(!checkAnalog(bad11withOmissions).ok, '1:1 с выброшенными механиками отклонён');

const bad12FullCoverage = { ...good1to2, omitted: [] };
ok(!checkAnalog(bad12FullCoverage).ok, '1:2 без единого пропуска отклонён (это 1:1)');

const bad12Thin = { ...good1to2, omitted: good1to2.omitted.slice(0, 1), covered: ['стены', 'еда', 'лук', 'осада', 'экономика', 'армия', 'герои', 'климат'] };
// 8 покрыто, 1 отрезано → охват 89% — вне 1:2
ok(!checkAnalog(bad12Thin).ok, '1:2 с охватом 89% отклонён — это почти 1:1');

const bad12Why = { ...good1to2, omitted: good1to2.omitted.map((o) => ({ ...o, why: 'не надо' })) };
ok(!checkAnalog(bad12Why).ok, 'пропуск с отпиской «не надо» отклонён');

// --- ассеты не копируются ---
ok(!checkAnalog({ ...good1to2, assetsCopied: ['assets/ship.png'] }).ok, 'скопированный ассет отклонён');
ok(!checkAnalog({ ...good1to2, ownArt: false }).ok, 'чужой арт (ownArt=false) отклонён');

// --- лицензия обязана сходиться ---
const mitNoAttr = { ...good1to1, attribution: '' };
ok(!checkAnalog(mitNoAttr).ok, 'MIT без атрибуции отклонён');
const reusedNoLicense = { ...good1to1, reusedWithLicense: [{ path: 'src/ai.js' }] };
ok(!checkAnalog(reusedNoLicense).ok, 'чужой код без лицензии отклонён');
const reusedNoAttr = { ...good1to1, reusedWithLicense: [{ path: 'src/ai.js', license: 'MIT', attribution: 'коротко' }] };
ok(!checkAnalog(reusedNoAttr).ok, 'чужой код с отпиской вместо атрибуции отклонён');
const reusedOk = { ...good1to1, reusedWithLicense: [{ path: 'src/ai.js', license: 'MIT', attribution: 'astar.js из FleetGame, MIT, автор Example' }] };
ok(checkAnalog(reusedOk).ok, 'чужой код с лицензией и атрибуцией принят');

// --- имя и масштаб ---
ok(!checkAnalog({ ...good1to2, name: 'STRONGHOLD' }).ok, 'совпадающее имя (клон бренда) отклонено');
ok(!checkAnalog({ ...good1to2, scale: '2:1' }).ok, 'scale «2:1» отклонён — только 1:1 и 1:2');
ok(!checkAnalog({ ...good1to2, covered: [] }).ok, '1:2 без покрытых механик отклонён');
ok(!checkAnalog(null).ok, 'не объект отклонён');

// --- пример из --example обязан проходить сам себя ---
const example = execFileSync(process.execPath, [join(root, 'tools/analog-check.mjs'), '--example'], { encoding: 'utf8' });
const parsed = JSON.parse(example);
ok(checkAnalog(parsed).ok, '--example выдает проходящую декларацию');

if (failed) { console.error(`\n✗ Провалено проверок: ${failed}`); process.exit(1); }
console.log('\n✓ Аналог игры проверяется честно');
