#!/usr/bin/env node
/* ============================================================
   Phone Skins — экспорт пака модов для автообновления с GitHub.

   Приложение (APK) при каждом входе скачивает
   phone-skins/packs/catalog.json с GitHub и подмешивает новые
   моды в каталог телефона — без переустановки приложения.
   Этот скрипт собирает catalog.json из пресетов app.js.

   Запуск: node phone-skins/tools/export-packs.mjs
   ============================================================ */
import { readFileSync, mkdirSync, writeFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import vm from 'node:vm';

const here = dirname(fileURLToPath(import.meta.url));
const root = join(here, '..');
const js = readFileSync(join(root, 'app.js'), 'utf8');
const core = js.match(/\/\* ===THEME-CORE-BEGIN=== \*\/([\s\S]*?)\/\* ===THEME-CORE-END=== \*\//);
if (!core) { console.error('Не найден блок THEME-CORE в app.js'); process.exit(1); }
const sandbox = { console };
sandbox.window = sandbox; sandbox.globalThis = sandbox;
vm.createContext(sandbox);
vm.runInContext(core[1], sandbox, { filename: 'theme-core.js' });

const mods = sandbox.PRESETS.map((p) => {
  const t = Object.assign({}, p);
  delete t.builtin;
  return t;
});
const catalog = {
  format: 'phone-skins-packs/1',
  updated: new Date().toISOString().slice(0, 10),
  comment: 'Моды Phone Skins, раздаваемые с GitHub. Приложение подмешивает их в каталог при входе; установленные пользователем моды не трогаются.',
  mods
};
mkdirSync(join(root, 'packs'), { recursive: true });
writeFileSync(join(root, 'packs', 'catalog.json'), JSON.stringify(catalog, null, 2) + '\n');
console.log('packs/catalog.json: модов ' + mods.length + ' (' + mods.map((m) => m.id).join(', ') + ')');
