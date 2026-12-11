// БАЗА — тесты независимого диффа «исходник ↔ аналог» (tools/analog-diff.mjs).
// Запуск: node tests/analog-diff.mjs
import { diffGames } from '../tools/analog-diff.mjs';
import { mkdtempSync, mkdirSync, writeFileSync, readFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { dirname } from 'node:path';
import { execFileSync } from 'node:child_process';

const readBytes = (path) => readFileSync(path);

const here = dirname(fileURLToPath(import.meta.url));
const root = join(here, '..');
let failed = 0;
const ok = (c, m) => { if (c) console.log('  ✓ ' + m); else { console.error('  ✗ ' + m); failed++; } };

const tmp = mkdtempSync(join(tmpdir(), 'analog-diff-'));
const srcDir = join(tmp, 'source');
const anDir = (name) => { const d = join(tmp, name); mkdirSync(d, { recursive: true }); return d; };

function makeSource(dir) {
  mkdirSync(join(dir, 'src'), { recursive: true });
  mkdirSync(join(dir, 'assets'), { recursive: true });
  writeFileSync(join(dir, 'index.html'), '<!doctype html><html lang="ru"><title>Крепость Ветров</title><p>Стены из гранита сопротивляются тарану орков степного клана</p><script src="src/game.js"></script></html>');
  writeFileSync(join(dir, 'src/game.js'), `// уникальная сигнализация крестоносцев\nconst WHITE_BANNER = 'знамёна рыцарей белого ордена восходят над холмом';\nfunction besiege() { return WHITE_BANNER.length * 7 + 3; }\nexport default besiege;\n`);
  writeFileSync(join(dir, 'README.md'), 'Крепость Ветров: осаждай стены гранита, корми гарнизон ячменём, держи темп 60 кадров, следи за водою и порохом трижды перечёт.\n');
  writeFileSync(join(dir, 'assets/theme.wav'), Buffer.from([0x52, 0x49, 0x46, 0x46, 1, 2, 3, 4, 0x57, 0x41, 0x56, 0x45, 99, 88, 77]));
}
mkdirSync(srcDir, { recursive: true });
makeSource(srcDir);

// --- честный аналог: всё своими словами ---
{
  const d = anDir('good');
  mkdirSync(join(d, 'src'), { recursive: true });
  mkdirSync(join(d, 'assets'), { recursive: true });
  writeFileSync(join(d, 'index.html'), '<!doctype html><html lang="ru"><title>Северный рубеж</title><p>Деревянный острог против набегов кочевников с жаркого юга</p><script src="src/game.js"></script></html>');
  writeFileSync(join(d, 'src/game.js'), `const LOG = ['искры от таранного бревна', 'стук дубовых щитов'];\nfunction defend() { return LOG.reduce((a, w) => a + w.length, 0) % 13; }\nexport default defend;\n`);
  writeFileSync(join(d, 'README.md'), 'Северный рубеж: строй частокол, копти рыбу, следи за луной и дорогами купцов, береги смолу и стрелы.\n');
  writeFileSync(join(d, 'assets/theme.wav'), Buffer.from([0x52, 0x49, 0x46, 0x46, 9, 8, 7, 6, 0x57, 0x41, 0x56, 0x45, 55]));
  const r = diffGames(srcDir, d);
  ok(r.ok, 'честный аналог: копипаста не видно');
  ok(r.findings.length === 0, 'честный аналог: ноль находок');
}

// --- скопированный ассет (другой код, тот же .wav) ---
{
  const d = anDir('copied-asset');
  mkdirSync(join(d, 'assets'), { recursive: true });
  writeFileSync(join(d, 'assets/theme.wav'), readBytes(join(srcDir, 'assets/theme.wav')));
  writeFileSync(join(d, 'README.md'), 'совсем другой текст без единого общего слова с оригиналом крепости\n');
  const r = diffGames(srcDir, d);
  ok(!r.ok, 'байт-в-байт ассет: отклонено');
  ok(r.findings.some((f) => f.kind === 'identical-asset'), 'ассет опознан как identical-asset');
}

// --- скопированный код ---
{
  const d = anDir('copied-code');
  mkdirSync(join(d, 'src'), { recursive: true });
  writeFileSync(join(d, 'src/game.js'), readBytes(join(srcDir, 'src/game.js')));
  const r = diffGames(srcDir, d);
  ok(!r.ok, 'байт-в-байт код: отклонено');
  ok(r.findings.some((f) => f.kind === 'identical-code'), 'код опознан как identical-code');
}

// --- vendored MIT-файл под reusedWithLicense: разрешено ---
{
  const d = anDir('vendored');
  mkdirSync(join(d, 'lib'), { recursive: true });
  writeFileSync(join(d, 'lib/vendor.js'), readBytes(join(srcDir, 'src/game.js')));
  const r = diffGames(srcDir, d, { allowed: ['lib/vendor.js'] });
  ok(r.ok, 'файл под reusedWithLicense допущен');
  ok(r.findings.some((f) => f.kind === 'reused-with-license'), 'повтор под лицензией отражён в находках');
}

// --- перенесённая проза (та же README, своими словами код) ---
{
  const d = anDir('copied-prose');
  mkdirSync(join(d, 'src'), { recursive: true });
  writeFileSync(join(d, 'README.md'), readBytes(join(srcDir, 'README.md')));
  writeFileSync(join(d, 'src/game.js'), 'const x = 1 + 1;\nexport default x;\n');
  const r = diffGames(srcDir, d);
  ok(!r.ok, 'копия прозы исходника: отклонено');
}

// --- CLI: коды выхода ---
function cli(args) {
  try { execFileSync(process.execPath, [join(root, 'tools/analog-diff.mjs'), ...args], { encoding: 'utf8', stdio: 'pipe' }); return 0; }
  catch (e) { return e.status ?? 2; }
}
const goodDir = join(tmp, 'good');
ok(cli([srcDir, goodDir]) === 0, 'CLI: чистый аналог → exit 0');
ok(cli([srcDir, join(tmp, 'copied-asset')]) === 1, 'CLI: копия ассета → exit 1');
ok(cli([]) === 2, 'CLI: без аргументов → exit 2');


console.log(failed ? `\n✗ Провалено проверок: ${failed}` : '\n✓ Дифф аналога работает');
process.exit(failed ? 1 : 0);
