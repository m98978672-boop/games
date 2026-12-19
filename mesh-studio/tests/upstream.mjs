/* Проверка локальных ресурсов адаптированного three.js editor. */
import assert from 'node:assert/strict';
import { readFile, access } from 'node:fs/promises';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const vendor = path.join(root, 'vendor/three');
const html = await readFile(path.join(vendor, 'editor/index.html'), 'utf8');
const landing = await readFile(path.join(root, 'index.html'), 'utf8');
assert.match(landing, /vendor\/three\/editor\/index\.html/);
assert.match(landing, /classic\.html/);
for (const file of ['THREE-LICENSE','packages/PATHTRACER-LICENSE','packages/BVH-LICENSE','runtime/three.module.js','examples/jsm/controls/FlyControls.js','examples/jsm/exporters/GLTFExporter.js','editor/games-adapter.js','editor/games-adapter.css']) await access(path.join(vendor,file));
assert.ok(!html.includes('cdn.jsdelivr.net'), 'runtime dependencies should be local');
for (const match of html.matchAll(/(?:src|href)="(?!https?:|#)([^"?#]+\.(?:js|css))"/g)) {
  await access(path.resolve(vendor, 'editor', match[1]));
}
const adapter = await readFile(path.join(vendor,'editor/games-adapter.js'),'utf8');
for (const token of ['AddObjectCommand','SetMaterialColorCommand','GLTFExporter','data-flight','classic.html']) assert.ok(adapter.includes(token), `missing ${token}`);
console.log('three.js editor: вход, локальные ресурсы, лицензии и основные команды проверены');
