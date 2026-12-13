#!/usr/bin/env node
/* ============================================================
   Phone Skins (Android) — синхронизация заводских ассетов.

   Заводская копия внутри APK обязана быть байт-в-байт веб-кодом:
   именно из неё нативный слой восстанавливает внешность при
   откате «к заводской». Скрипт копирует index.html/style.css/app.js
   в app/src/main/assets/factory/, у index.html вырезает только
   теги движка RatCore (в APK веб-оболочки shared/ нет).
   Запускается локально и в CI-workflow перед сборкой APK.

   Запуск: node phone-skins/android/tools/sync-factory-assets.mjs
   ============================================================ */
import { readFileSync, mkdirSync, writeFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';

const toolsDir = dirname(fileURLToPath(import.meta.url));
const webRoot = join(toolsDir, '..', '..');              // phone-skins/
const factoryDir = join(toolsDir, '..', 'app', 'src', 'main', 'assets', 'factory');
mkdirSync(factoryDir, { recursive: true });

let index = readFileSync(join(webRoot, 'index.html'), 'utf8');
const before = index.length;
index = index.replace(/<script src="\.\.\/shared\/engine\.js"><\/script>\n/g, '');
index = index.replace(/<script src="\.\.\/shared\/engine-bootstrap\.js" defer><\/script>\n/g, '');
index = index.replace(/<!-- Движок RatCore[^\n]*-->\n/g, '');
writeFileSync(join(factoryDir, 'index.html'), index);
console.log('factory/index.html: ' + before + ' → ' + index.length + ' байт (без тегов движка)');

for (const f of ['style.css', 'app.js']) {
  const data = readFileSync(join(webRoot, f));
  writeFileSync(join(factoryDir, f), data);
  console.log('factory/' + f + ': ' + data.length + ' байт (копия веба байт-в-байт)');
}
console.log('Готово: ' + factoryDir);
