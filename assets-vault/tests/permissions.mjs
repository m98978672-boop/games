// Тесты «автоспрашивания»: permissions/ + перенос permission в реестр.
// Запуск: node assets-vault/tests/permissions.mjs
import { needsPermission, validPermission } from '../tools/ask-permissions.mjs';
import { checkVault } from '../tools/check.mjs';
import { execFileSync } from 'node:child_process';
import { mkdtempSync, mkdirSync, writeFileSync, readFileSync, rmSync, existsSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { createHash } from 'node:crypto';

const tmp = mkdtempSync(join(tmpdir(), 'askperm-'));
const sha = (s) => createHash('sha256').update(s).digest('hex');
const bytes = Buffer.from([1, 2, 3, 4, 5]);
let failed = 0;
const ok = (c, m) => { if (c) console.log('  ✓ ' + m); else { console.error('  ✗ ' + m); failed++; } };

console.log('ASSETS-VAULT — автоспрашивание разрешений');

// --- логика «кому нужно писать» ---
ok(!needsPermission({ license: 'CC0-1.0' }), 'CC0 — письмо не нужно');
ok(!needsPermission({ license: 'CC-BY-4.0' }), 'CC-BY — письмо не нужно (условие выполнимо)');
ok(!needsPermission({ license: 'CC-BY-NC-4.0', useCase: 'non-commercial' }), 'NC + некоммерция — письмо не нужно');
ok(needsPermission({ license: 'CC-BY-NC-4.0' }), 'NC без useCase — письмо нужно (или другой ассет)');
ok(needsPermission({ license: 'all-rights-reserved' }), '«все права» — письмо нужно');
ok(!needsPermission({ license: 'all-rights-reserved', permission: { from: 'Автор', received: '2026-12-06', scope: 'коммерческое использование в игре X', where: 'письмо №1' } }), 'с оформленным разрешением — письмо не нужно');
ok(!validPermission({ from: 'A' }), 'криво оформленное permission не считается');

// --- полный цикл на фикстуре: registry → draft → mark-sent → mark-approved → check зелёный ---
// CLI на копии хранилища
function cliOn(mini, args) {
  try { execFileSync(process.execPath, [join(mini, 'tools', 'ask-permissions.mjs'), ...args], { encoding: 'utf8', stdio: 'pipe' }); return { code: 0 }; }
  catch (e) { return { code: e.status ?? 2, out: String(e.stdout || '') + String(e.stderr || '') }; }
}
const mini = mkdtempSync(join(tmp, 'cli-'));
for (const d of ['packs', 'incoming', 'permissions', 'tools']) mkdirSync(join(mini, d), { recursive: true });
writeFileSync(join(mini, 'packs', 'crate.png'), bytes);
writeFileSync(join(mini, 'registry.json'), JSON.stringify([{
  id: 'arr-crate', title: 'Crate', author: 'SomeStudio', license: 'all-rights-reserved',
  attribution: 'SomeStudio, crate.png', path: 'packs/crate.png', sha256: sha(bytes), fetchedAt: '2026-12-06',
}], null, 2));
const here = join(new URL('.', import.meta.url).pathname, '..', 'tools');
writeFileSync(join(mini, 'tools', 'ask-permissions.mjs'), readFileSync(join(here, 'ask-permissions.mjs'), 'utf8'));
writeFileSync(join(mini, 'tools', 'check.mjs'), readFileSync(join(here, 'check.mjs'), 'utf8'));

let r = cliOn(mini, ['--game', 'Неоновый отскок', '--commercial', 'yes']);
ok(r.code === 0, 'черновики созданы (exit 0)');
ok(existsSync(join(mini, 'permissions', 'arr-crate.md')), 'черновик письма записан в permissions/arr-crate.md');
const draft = readFileSync(join(mini, 'permissions', 'arr-crate.md'), 'utf8');
ok(draft.includes('SomeStudio') && draft.includes('Неоновый отскок') && draft.includes('Subject:'), 'черновик персональный: автор, игра, EN-версия');
ok(checkVault(mini).ok === false, 'до ответа автора check всё ещё красный');

r = cliOn(mini, ['--mark-sent', 'arr-crate', '--channel', 'gmail', '--to', 'studio@example.com', '--date', '2026-12-06']);
ok(r.code === 0, 'отправка зафиксирована');
const ledger = JSON.parse(readFileSync(join(mini, 'permissions', 'arr-crate.json'), 'utf8'));
ok(ledger.status === 'pending' && ledger.channel === 'gmail', 'реестр запросов: pending, канал gmail');

r = cliOn(mini, ['--mark-approved', 'arr-crate', '--date', '2026-12-07', '--scope', 'коммерческое использование в игре Неоновый отскок, указание авторства в титрах', '--where', 'письмо от 07.12.2026 SomeStudio']);
ok(r.code === 0, 'разрешение зафиксировано');
const reg = JSON.parse(readFileSync(join(mini, 'registry.json'), 'utf8'));
ok(reg[0].permission && reg[0].permission.received === '2026-12-07', 'permission перенесён в registry.json');
ok(checkVault(mini).ok, 'после разрешения владельца check зелёный');

// отказ: ассет остаётся недоступным
const mini2 = mkdtempSync(join(tmp, 'cli2-'));
for (const d of ['packs', 'incoming', 'permissions', 'tools']) mkdirSync(join(mini2, d), { recursive: true });
writeFileSync(join(mini2, 'packs', 'crate.png'), bytes);
writeFileSync(join(mini2, 'registry.json'), JSON.stringify([{
  id: 'arr-crate2', title: 'Crate2', author: 'OtherStudio', license: 'all-rights-reserved',
  attribution: 'OtherStudio, crate.png', path: 'packs/crate.png', sha256: sha(bytes), fetchedAt: '2026-12-06',
}], null, 2));
writeFileSync(join(mini2, 'tools', 'ask-permissions.mjs'), readFileSync(join(here, 'ask-permissions.mjs'), 'utf8'));
writeFileSync(join(mini2, 'tools', 'check.mjs'), readFileSync(join(here, 'check.mjs'), 'utf8'));
r = cliOn(mini2, ['--mark-denied', 'arr-crate2', '--date', '2026-12-07', '--where', 'ответ: "нет"']);
ok(r.code === 0, 'отказ зафиксирован');
ok(!checkVault(mini2).ok, 'после отказа ассет недоступен');

try { rmSync(tmp, { recursive: true, force: true }); } catch { /* tmp */ }

if (failed) { console.error(`\n✗ Провалено проверок: ${failed}`); process.exit(1); }
console.log('\n✓ Автоспрашивание работает: черновики → отправка → ответ → легальность');
