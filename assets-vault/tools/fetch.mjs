#!/usr/bin/env node
/* Загрузка открытого ассета в assets-vault/incoming/ (карантин).

   ПРАВИЛА:
   · лицензия объявляется ВРУЧНУЮ (SPDX) и видна сразу — угадывания нет;
   · разрешённые хосты: github.com, codeload.github.com, registry.npmjs.org;
     всё остальное — отказ (добавление хоста — осознанное решение владельца);
   · файл попадает в карантин: им НЕЛЬЗЯ пользоваться в играх, пока он не
     в реестре (см. README.md) и check.mjs не вернул 0;
   · байты рассматриваются как данные, код НИКОГДА не исполняется.

   Использование:
     node assets-vault/tools/fetch.mjs <url> \
       --id kenney-crate-01 --license CC0-1.0 --author "Kenney" \
       [--title "Platformer Pack — crate"] [--usage "аналог своей игры"]
   Коды: 0 — скачано в карантин, 1 — отказ (хост/лицензия/аргументы),
         2 — сеть/запись. */

import { createWriteStream, existsSync, mkdirSync, readFileSync, writeFileSync } from 'node:fs';
import { join, basename, extname } from 'node:path';
import { createHash } from 'node:crypto';

const ALLOWED_HOSTS = new Set(['github.com', 'codeload.github.com', 'registry.npmjs.org']);
const ALLOWED_LICENSES = new Set([
  'CC0-1.0', 'CC-BY-2.0', 'CC-BY-3.0', 'CC-BY-4.0',
  'CC-BY-SA-2.0', 'CC-BY-SA-3.0', 'CC-BY-SA-4.0', 'MIT', 'Apache-2.0',
  // NC — только если проект некоммерческий и это заявлено useCase при переносе в packs/
  'CC-BY-NC-4.0', 'CC-BY-NC-SA-4.0',
]);
const MAX_BYTES = 25 * 1024 * 1024;

const args = process.argv.slice(2);
const url = args.find((a) => !a.startsWith('--'));
const opt = (name) => {
  const i = args.indexOf('--' + name);
  return i !== -1 && args[i + 1] && !args[i + 1].startsWith('--') ? args[i + 1] : undefined;
};
const die = (code, msg) => { console.error(msg); process.exit(code); };

if (!url) die(1, 'нужен URL');
const license = opt('license');
const author = opt('author');
const id = opt('id');
if (!license || !ALLOWED_LICENSES.has(license)) {
  die(1, `без корректного --license (${[...ALLOWED_LICENSES].join(', ')}) не качаю: лицензию не угадываю`);
}
if (!author || author.trim().length < 2) die(1, 'нужен --author "Кто автор" — иначе нечего атрибутировать');
if (!id || !/^[a-z0-9]+(-[a-z0-9]+)*$/.test(id)) die(1, 'нужен --id kebab-case');

let host;
try { host = new URL(url).hostname.toLowerCase(); } catch { die(1, 'URL не читается'); }
if (!ALLOWED_HOSTS.has(host)) {
  die(1, `хост «${host}» вне белого списка (${[...ALLOWED_HOSTS].join(', ')}). Добавление хоста — решение владельца репозитория, не агента.`);
}

const vaultRoot = join(new URL('.', import.meta.url).pathname, '..');
const destDir = join(vaultRoot, 'incoming', id);
mkdirSync(destDir, { recursive: true });
const destFile = join(destDir, basename(new URL(url).pathname) || id);

const res = await fetch(url, { redirect: 'follow' });
if (!res.ok) die(2, `HTTP ${res.status} ${res.statusText}`);
const len = Number(res.headers.get('content-length') || 0);
if (len > MAX_BYTES) die(2, `файл больше ${MAX_BYTES / 1024 / 1024} МБ — не качаю`);

const hash = createHash('sha256');
const chunks = [];
let total = 0;
const reader = res.body.getReader();
for (;;) {
  const { done, value } = await reader.read();
  if (done) break;
  total += value.byteLength;
  if (total > MAX_BYTES) die(2, `файл разросся больше ${MAX_BYTES / 1024 / 1024} МБ во время загрузки`);
  hash.update(value);
  chunks.push(Buffer.from(value));
}
writeFileSync(destFile, Buffer.concat(chunks));
const sha = hash.digest('hex');

// реестр: добавляем запись в карантинный (ещё НЕ одобренный) вид
const registryPath = join(vaultRoot, 'registry.json');
let registry = [];
try { registry = JSON.parse(readFileSync(registryPath, 'utf8')); } catch { registry = []; }
if (registry.some((e) => e.id === id)) die(2, `id «${id}» уже есть в реестре — не перезаписываю`);
const today = new Date().toISOString().slice(0, 10);
registry.push({
  id,
  title: opt('title') || id,
  source: { url, publisher: author },
  author,
  license,
  attribution: opt('attribution') || '',
  path: `incoming/${id}/${basename(destFile)}`,
  sha256: sha,
  fetchedAt: today,
  usage: opt('usage') || '',
  status: 'quarantine',
});
writeFileSync(registryPath, JSON.stringify(registry, null, 2) + '\n');

console.log(`скачано в карантин: ${destFile}`);
console.log(`  sha256: ${sha}`);
console.log(`  лицензия: ${license} · автор: ${author}`);
console.log('Карантин — это НЕ одобрение. Дальше:');
console.log('  1. Проверь ассет глазами и по лицензии (см. README.md).');
console.log('  2. Допиши attribution в registry.json (обязательна для всех, кроме CC0).');
console.log('  3. Перенеси из incoming/ в packs/<pack>/, поправь path.');
console.log(`  4. node assets-vault/tools/check.mjs  →  ВЕРДИКТ: реестр цел`);
