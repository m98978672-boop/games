// Тесты хранилища открытых ассетов: assets-vault/tools/check.mjs
// Запуск: node assets-vault/tests/assets-vault.mjs
import { checkVault } from '../tools/check.mjs';
import { mkdtempSync, mkdirSync, writeFileSync, rmSync, existsSync, readFileSync, cpSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { createHash } from 'node:crypto';
import { execFileSync } from 'node:child_process';

const sha = (s) => createHash('sha256').update(s).digest('hex');
const tmp = mkdtempSync(join(tmpdir(), 'assets-vault-'));
let failed = 0;
const ok = (c, m) => { if (c) console.log('  ✓ ' + m); else { console.error('  ✗ ' + m); failed++; } };

function makeVault(registry, files = {}) {
  const dir = mkdtempSync(join(tmp, 'vault-'));
  mkdirSync(join(dir, 'packs'), { recursive: true });
  mkdirSync(join(dir, 'incoming'), { recursive: true });
  for (const [rel, content] of Object.entries(files)) {
    mkdirSync(join(dir, rel.split('/').slice(0, -1).join('/')), { recursive: true });
    writeFileSync(join(dir, rel), content);
  }
  writeFileSync(join(dir, 'registry.json'), JSON.stringify(registry, null, 2));
  return dir;
}
const file = { path: 'packs/crate.png' };
const bytes = Buffer.from([0x89, 0x50, 0x4e, 0x47, 1, 2, 3]);

// 1. пустой реестр — чисто
{
  const d = makeVault([]);
  ok(checkVault(d).ok, 'пустой реестр: чисто');
}
// 2. корректная запись CC0
{
  const d = makeVault([{ id: 'kenney-crate', title: 'Crate', author: 'Kenney', license: 'CC0-1.0', attribution: '', path: 'packs/crate.png', sha256: sha(bytes), fetchedAt: '2026-12-06' }], { 'packs/crate.png': bytes });
  ok(checkVault(d).ok, 'CC0-запись с верным sha256: чисто');
}
// 3. sha256 не совпал
{
  const d = makeVault([{ id: 'x', title: 'x', author: 'a', license: 'CC0-1.0', attribution: '', path: 'packs/crate.png', sha256: '0'.repeat(64), fetchedAt: '2026-12-06' }], { 'packs/crate.png': bytes });
  ok(!checkVault(d).ok, 'несовпавший sha256: отказ');
}
// 4. выход за пределы хранилища
{
  const d = makeVault([{ id: 'x', title: 'x', author: 'a', license: 'CC0-1.0', attribution: '', path: '../secret.png', sha256: '0'.repeat(64), fetchedAt: '2026-12-06' }]);
  ok(!checkVault(d).ok, 'path вне хранилища: отказ');
}
// 5. CC-BY без атрибуции
{
  const d = makeVault([{ id: 'x', title: 'x', author: 'a', license: 'CC-BY-4.0', attribution: '', path: 'packs/crate.png', sha256: sha(bytes), fetchedAt: '2026-12-06' }], { 'packs/crate.png': bytes });
  ok(!checkVault(d).ok, 'CC-BY без атрибуции: отказ');
}
// 6. NC «дыра = выполненному условию»: без useCase — отказ; с — можно
{
  const reg = (useCase) => [{ id: 'x', title: 'x', author: 'a', license: 'CC-BY-NC-4.0', attribution: 'Автор: a, CC-BY-NC-4.0, ссылка', path: 'packs/crate.png', sha256: sha(bytes), fetchedAt: '2026-12-06', ...(useCase ? { useCase } : {}) }];
  const d1 = makeVault(reg(null), { 'packs/crate.png': bytes });
  ok(!checkVault(d1).ok, 'NC без useCase=non-commercial: отказ');
  const d2 = makeVault(reg('non-commercial'), { 'packs/crate.png': bytes });
  const r = checkVault(d2);
  ok(r.ok, 'NC + useCase=non-commercial + атрибуция: допущен (условие выполнено)');
  ok(r.notice.includes('CC-BY-NC-4.0'), 'NC-ассет попадает в NOTICE со своей лицензией');
}
// 7. ND — никогда
{
  const d = makeVault([{ id: 'x', title: 'x', author: 'a', license: 'CC-BY-ND-4.0', attribution: 'Автор: a, CC-BY-ND-4.0', path: 'packs/crate.png', sha256: sha(bytes), fetchedAt: '2026-12-06' }], { 'packs/crate.png': bytes });
  ok(!checkVault(d).ok, 'ND: отказ всегда');
}
// 8. неучтённый файл в packs/ — отказ; в incoming/ — карантин, не ошибка
{
  const d = makeVault([], { 'packs/mystery.png': bytes });
  ok(!checkVault(d).ok, 'неучтённый файл в packs/: отказ');
  const d2 = makeVault([], { 'incoming/tmp/mystery.dae': 'x' });
  ok(checkVault(d2).ok, 'файл в incoming/: карантин, не ошибка');
}
// 9. дубликат id
{
  const e = { id: 'dup', title: 'x', author: 'a', license: 'CC0-1.0', attribution: '', path: 'packs/crate.png', sha256: sha(bytes), fetchedAt: '2026-12-06' };
  const d = makeVault([e, e], { 'packs/crate.png': bytes });
  ok(!checkVault(d).ok, 'дубликат id: отказ');
}
// 10. NOTICE генерируется с атрибуцией
{
  const d = makeVault([{ id: 'x', title: 'Crate', author: 'Kenney', license: 'CC-BY-4.0', attribution: 'Kenney, Platformer Pack, CC-BY-4.0, kenney.nl', path: 'packs/crate.png', sha256: sha(bytes), fetchedAt: '2026-12-06' }], { 'packs/crate.png': bytes });
  const r = checkVault(d);
  ok(r.notice.includes('Kenney, Platformer Pack'), 'NOTICE содержит атрибуцию');
}
// 11. CLI: коды выхода на копии проверяльщика
{
  const mini = mkdtempSync(join(tmp, 'cli-'));
  mkdirSync(join(mini, 'tools'), { recursive: true });
  cpSync(join(new URL('.', import.meta.url).pathname, '..', 'tools', 'check.mjs'), join(mini, 'tools', 'check.mjs'));
  writeFileSync(join(mini, 'registry.json'), '[]');
  const run = (args) => { try { execFileSync(process.execPath, [join(mini, 'tools', 'check.mjs'), ...args], { stdio: 'pipe' }); return 0; } catch (e) { return e.status ?? 2; } };
  ok(run([]) === 0, 'CLI пустой реестр → exit 0');
  writeFileSync(join(mini, 'registry.json'), '{не json');
  ok(run([]) === 1, 'CLI битый реестр → exit 1');
}
try { rmSync(tmp, { recursive: true, force: true }); } catch { /* тесты в tmp */ }

if (failed) { console.error(`\n✗ Провалено проверок: ${failed}`); process.exit(1); }
console.log('\n✓ Хранилище ассетов проверяется честно');
