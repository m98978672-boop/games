#!/usr/bin/env node
/* «Хранилище открытых ассетов» — протокол прямой честной атрибуции.
   Проверяет assets-vault/registry.json и сами файлы: байты на диске обязаны
   совпадать с sha256 в реестре, лицензии — быть в белом списке (SPDX),
   у BY-лицензий обязана быть атрибуция. Чужие «дырявые» лицензии не ищет:
   их сюда не пускают по списку.

   Использование:
     node assets-vault/tools/check.mjs [--write-notice]
   Коды: 0 — реестр цел, 1 — проблемы, 2 — не могу прочитать реестр. */

import { readFileSync, readdirSync, statSync, writeFileSync, existsSync } from 'node:fs';
import { join, relative, normalize, extname } from 'node:path';
import { createHash } from 'node:crypto';
import { pathToFileURL } from 'node:url';

export const ALLOWED_LICENSES = [
  'CC0-1.0',
  'CC-BY-2.0', 'CC-BY-3.0', 'CC-BY-4.0',
  'CC-BY-SA-2.0', 'CC-BY-SA-3.0', 'CC-BY-SA-4.0',
  'MIT', 'Apache-2.0',
];
// «Дыра» — это выполненное условие: NC допустима, ТОЛЬКО если проект
// некоммерческий и это явно задекларировано (useCase) + есть атрибуция.
export const NC_LICENSES = ['CC-BY-NC-4.0', 'CC-BY-NC-SA-4.0'];
export const REJECTED_WHY = (license) => {
  const l = String(license || '').toLowerCase();
  if (/\bnd\b|-nd-/.test(l)) return 'ND запрещает производные — «прямой аналог» с изменением ассета невозможен никогда';
  if (/all.?rights|proprietary/.test(l)) return 'все права защищены — нужен письменный договор, не лицензия «по умолчанию»';
  return `лицензия вне белого списка: ${[...ALLOWED_LICENSES, ...NC_LICENSES].join(', ')}`;
};

const sha256 = (buf) => createHash('sha256').update(buf).digest('hex');
const kebab = /^[a-z0-9]+(-[a-z0-9]+)*$/;

function walk(dir) {
  const out = [];
  const rec = (d) => {
    let entries;
    try { entries = readdirSync(d, { withFileTypes: true }); } catch { return; }
    for (const e of entries) {
      if (e.name.startsWith('.') || e.name === 'node_modules') continue;
      const full = join(d, e.name);
      if (e.isDirectory()) rec(full);
      else if (e.isFile()) out.push(full);
    }
  };
  rec(dir);
  return out;
}

export function checkVault(vaultRoot) {
  const problems = [];
  const notes = [];
  const registryPath = join(vaultRoot, 'registry.json');
  if (!existsSync(registryPath)) {
    return { ok: false, problems: [`нет ${registryPath}`], notes, stats: null, notice: '' };
  }
  let entries;
  try { entries = JSON.parse(readFileSync(registryPath, 'utf8')); }
  catch (e) { return { ok: false, problems: [`registry.json не читается: ${e.message}`], notes, stats: null, notice: '' }; }
  if (!Array.isArray(entries)) return { ok: false, problems: ['registry.json должен быть массивом'], notes, stats: null, notice: '' };

  const seen = new Set();
  const registered = new Set();
  for (const [i, e] of entries.entries()) {
    const tag = e && e.id ? e.id : `запись #${i}`;
    const need = (cond, msg) => { if (!cond) problems.push(`${tag}: ${msg}`); };
    need(e && typeof e === 'object' && !Array.isArray(e), 'запись должна быть объектом');
    if (!e || typeof e !== 'object') continue;
    need(typeof e.id === 'string' && kebab.test(e.id), 'id: kebab-case (латиница/цифры через дефис)');
    if (seen.has(e.id)) problems.push(`${tag}: повтор id`);
    seen.add(e.id);
    need(typeof e.title === 'string' && e.title.trim(), 'title пуст');
    need(typeof e.author === 'string' && e.author.trim(), 'author пуст — без автора нет атрибуции');
    need(typeof e.license === 'string' && e.license.trim(), 'license пуст');
    // разрешение владельца легализует ассет любой лицензии (это и есть «дыра»: слово владельца)
    const permissionOk = !!e.permission && typeof e.permission === 'object'
      && typeof e.permission.from === 'string' && e.permission.from.trim().length >= 2
      && typeof e.permission.received === 'string' && /^\d{4}-\d{2}-\d{2}$/.test(e.permission.received)
      && typeof e.permission.scope === 'string' && e.permission.scope.trim().length >= 10
      && typeof e.permission.where === 'string' && e.permission.where.trim().length >= 4;
    if (e.permission && !permissionOk) {
      problems.push(`${tag}: permission оформлен криво — нужны from, received (YYYY-MM-DD), scope (≥10 символов), where`);
    }
    const isNC = NC_LICENSES.includes(e.license);
    const licenseBlocked = e.license && !ALLOWED_LICENSES.includes(e.license) && !isNC;
    if (licenseBlocked && !permissionOk) problems.push(`${tag}: ${REJECTED_WHY(e.license)} — либо разрешение владельца (tools/ask-permissions.mjs --mark-approved)`);
    if (licenseBlocked && permissionOk) {
      notes.push(`${tag}: используется по разрешению владельца от ${e.permission.received} (${e.permission.scope.trim().slice(0, 80)})`);
    }
    if (isNC) {
      if (e.useCase !== 'non-commercial' && !permissionOk) {
        problems.push(`${tag}: ${e.license} допустима только при useCase: "non-commercial" — проект обязан быть некоммерческим и это обязано быть заявлено в реестре (или нужно разрешение владельца)`);
      } else if (e.useCase === 'non-commercial' && !permissionOk) {
        notes.push(`${tag}: NC + useCase=non-commercial — условие лицензии выполнено (не обход, а соблюдение); атрибуция обязательна`);
      }
    }
    const isCC0 = e.license === 'CC0-1.0';
    const attr = String(e.attribution || '').trim();
    if (!isCC0 && attr.length < 10) problems.push(`${tag}: license ${e.license} требует attribution (кто автор, что взято, где лицензия; ≥ 10 символов)`);
    if (e.license && e.license.startsWith('CC-BY-SA')) notes.push(`${tag}: CC-BY-SA — производные этого ассета обязаны распространяться под той же лицензией`);
    if (isCC0 && attr.length === 0) notes.push(`${tag}: атрибуции нет — для CC0 не обязательна, но вежлива`);
    need(typeof e.path === 'string' && e.path.trim(), 'path пуст');
    need(typeof e.sha256 === 'string' && /^[0-9a-f]{64}$/i.test(e.sha256), 'sha256: 64 hex');
    need(typeof e.fetchedAt === 'string' && /^\d{4}-\d{2}-\d{2}$/.test(e.fetchedAt), 'fetchedAt: YYYY-MM-DD');
    need(e.usage === undefined || typeof e.usage === 'string', 'usage: строка');

    if (typeof e.path === 'string' && e.path.trim()) {
      const rel = normalize(e.path).replace(/\\/g, '/');
      if (rel.startsWith('../') || rel.startsWith('/') || rel === '..') {
        problems.push(`${tag}: path выходит за пределы хранилища`);
      } else {
        registered.add(rel);
        const full = join(vaultRoot, rel);
        if (!existsSync(full)) problems.push(`${tag}: файла нет: ${rel}`);
        else if (/^[0-9a-f]{64}$/i.test(String(e.sha256 || ''))) {
          const actual = sha256(readFileSync(full));
          if (actual !== String(e.sha256).toLowerCase()) problems.push(`${tag}: sha256 не совпадает — файл менялся после записи в реестр (${rel})`);
        }
      }
    }
  }

  // --- неучтённые файлы: всё в хранилище, чего нет в реестре, — невидимка ---
  for (const f of walk(vaultRoot)) {
    const rel = relative(vaultRoot, f).split('\\').join('/');
    if (rel === 'registry.json' || rel === 'NOTICE.md' || rel === 'README.md') continue;
    // документация хранилища в корне — не ассеты
    if (!rel.includes('/') && extname(rel).toLowerCase() === '.md') continue;
    if (rel.startsWith('tests/') || rel.startsWith('tools/')) continue;
    // реестр запросов разрешений — учёт, не ассеты
    if (rel.startsWith('permissions/')) continue;
    if (rel.startsWith('incoming/')) { notes.push(`карантин (не используется, не одобрен): ${rel}`); continue; }
    if (!registered.has(rel)) problems.push(`неучтённый файл вне реестра: ${rel} — добавь в registry.json или удали`);
  }

  // --- NOTICE.md: машинная атрибуция для всех игр ---
  const lines = ['# Атрибуция сторонних ассетов (сгенерировано tools/check.mjs)', ''];
  const byLicense = new Map();
  for (const e of entries) {
    if (!e || typeof e !== 'object') continue;
    const l = e.license || '???';
    byLicense.set(l, byLicense.get(l) || []);
    byLicense.get(l).push(e);
  }
  for (const [license, list] of [...byLicense].sort()) {
    lines.push(`## ${license}`, '');
    for (const e of list) {
      lines.push(`- **${e.title}** — ${e.author} (${e.id})`);
      lines.push(`  ${String(e.attribution || 'атрибуция не требуется (CC0)').trim()}`);
      if (e.source && e.source.url) lines.push(`  ${e.source.url}`);
      if (e.license.startsWith('CC-BY-SA')) lines.push('  Поделись под той же лицензией: производные — CC-BY-SA.');
    }
    lines.push('');
  }
  const notice = lines.join('\n');

  return {
    ok: problems.length === 0,
    problems,
    notes,
    notice,
    stats: { assets: entries.length, licenses: byLicense.size, notes: notes.length },
  };
}

function main() {
  const vaultRoot = join(new URL('.', import.meta.url).pathname, '..');
  const r = checkVault(vaultRoot);
  if (r.stats) console.log(`ассетов в реестре: ${r.stats.assets} · лицензий: ${r.stats.licenses}`);
  for (const n of r.notes) console.log(`  · заметка: ${n}`);
  if (process.argv.includes('--write-notice')) {
    writeFileSync(join(vaultRoot, 'NOTICE.md'), r.notice + '\n');
    console.log('NOTICE.md записан');
  }
  if (r.ok) { console.log('ВЕРДИКТ: реестр цел — ассеты можно использовать'); process.exit(0); }
  console.log('ВЕРДИКТ: НЕЧИСТО:');
  for (const p of r.problems) console.log('  · ' + p);
  process.exit(1);
}

if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) main();
