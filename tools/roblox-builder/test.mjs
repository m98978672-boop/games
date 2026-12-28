#!/usr/bin/env node
/* Самопроверка сборщика: node tools/roblox-builder/test.mjs
   Проверяет классификацию файлов, извлечение Part-ов и — если в корне
   репозитория лежит roblox-large-scale-war-game.zip — полную сборку. */
import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { buildFromZip, buildPlaceXml, classifyFile, extractPartsFromText } from './build.mjs';

const HERE = path.dirname(fileURLToPath(import.meta.url));

// --- классификация ---
assert.equal(classifyFile('src/server/main.lua').className, 'Script');
assert.equal(classifyFile('src/client/hud.lua').className, 'LocalScript');
assert.equal(classifyFile('shared/util.lua').className, 'ModuleScript');
// .luau + суффиксы Rojo + папки-сервисы (как в vietnamese-tunnel-horror-project)
assert.equal(classifyFile('ServerScriptService/EquipmentSystem.server.luau').className, 'Script');
assert.equal(classifyFile('ServerScriptService/EquipmentSystem.server.luau').service, 'ServerScriptService');
assert.equal(classifyFile('StarterPlayer/StarterPlayerScripts/EquipmentClient.client.luau').className, 'LocalScript');
assert.equal(classifyFile('StarterPlayer/StarterPlayerScripts/EquipmentClient.client.luau').service, 'StarterPlayer');
assert.equal(classifyFile('ReplicatedStorage/GameConfig.luau').className, 'ModuleScript');
assert.equal(classifyFile('ReplicatedStorage/GameConfig.luau').service, 'ReplicatedStorage');
// ZIP, обёрнутый в папку проекта: сервис ищем не только в первом сегменте
assert.equal(classifyFile('my-project/ReplicatedStorage/GameConfig.luau').service, 'ReplicatedStorage');
assert.equal(classifyFile('my-project/ServerScriptService/MapGenerator.luau').service, 'ServerScriptService');
assert.equal(classifyFile('my-project/ServerScriptService/MapGenerator.luau').className, 'ModuleScript');
assert.equal(classifyFile('my-project/StarterPlayer/StarterPlayerScripts/LobbyClient.client.luau').service, 'StarterPlayer');
assert.equal(classifyFile('01_CommandBar_Build.luau').kind, 'commandbar');
assert.equal(classifyFile('.shots/menu.png').kind, 'skip');
assert.equal(classifyFile('package-lock.json').kind, 'skip');
// Command Bar строитель (01_*) превращается в авто-сборку мира при Play
{
  const xml = buildPlaceXml({
    placeName: 'Test',
    files: [
      { name: 'game/01_CommandBar_Build.luau', kind: 'commandbar', text: 'print("builder")' },
      { name: 'game/ServerScriptService/MapGenerator.luau', kind: 'script', className: 'ModuleScript', service: 'ServerScriptService', text: 'return {}' },
    ],
    parts: [],
    stats: { total: 2, scripts: 1, parts: 0, zipName: 't.zip' },
  });
  assert.ok(xml.includes('>WorldBuilder<') || xml.includes('WorldBuilder"'), 'нет WorldBuilder');
  assert.ok(xml.includes('WorldBootstrap'), 'нет WorldBootstrap');
  assert.ok(xml.includes('MapGenerator'), 'нет MapGenerator в корне SSS');
}
assert.equal(classifyFile('node_modules/react/index.js').kind, 'skip');
assert.equal(classifyFile('src/App.tsx').kind, 'text');
assert.equal(classifyFile('tex/grass.png').kind, 'binary');
console.log('✓ классификация файлов');

// --- извлечение Part-ов: placed vs catalog ---
const sample = `
export const BUILDINGS = [
  { id: 'hq', name: 'Штаб', x: 0, z: -58, yaw: 0, hx: 15, hz: 11, h: 17 },
];
export const STRUCTS = [
  { id: 'wall', name: 'Стена', hx: 3, hz: 0.6, h: 3 },
];
`;
const parts = extractPartsFromText(sample, 'src/data/structures.ts');
const hq = parts.find((p) => p.id === 'hq');
const wall = parts.find((p) => p.id === 'wall');
assert.ok(hq && hq.placed && hq.sx === 30 && hq.sz === 22 && hq.sy === 17);
assert.ok(wall && !wall.placed && wall.sx === 6);
console.log('✓ placed/catalog');

// --- полная сборка настоящего ZIP, если он есть ---
const repoZip = path.join(HERE, '..', '..', 'roblox-large-scale-war-game.zip');
if (fs.existsSync(repoZip)) {
  const tmp = fs.mkdtempSync(path.join(os.tmpdir(), 'rbx-builder-test-'));
  const res = buildFromZip(repoZip, { outDir: tmp });
  const xml = fs.readFileSync(res.rbxlxPath, 'utf8');

  assert.ok(xml.startsWith('<roblox '), 'файл должен начинаться сразу с <roblox');
  assert.ok(xml.endsWith('</roblox>'), 'файл должен заканчиваться ровно </roblox>');
  assert.ok(!xml.includes('class="DataModel"'), 'обёртки DataModel в файле быть не должно');
  for (const svc of ['Workspace', 'ServerScriptService', 'ReplicatedStorage', 'ServerStorage', 'StarterGui', 'Lighting']) {
    assert.ok(xml.includes(`class="${svc}"`), `нет сервиса ${svc}`);
  }
  // имя — из <title> «Два штаба: воксельная война»
  assert.equal(res.placeName, 'Два штаба');
  assert.ok(path.basename(res.rbxlxPath) === 'dva-shtaba.rbxlx');
  // обе базы зеркально: Штаб север z=-468, юг z=468
  assert.ok(xml.includes('Штаб · север'));
  assert.ok(xml.includes('Штаб · юг'));
  // каталог без координат не в origin, а в PrefabCatalog
  assert.ok(xml.includes('PrefabCatalog'));
  assert.ok(xml.includes('class="Part"'));
  // скриншоты и lockfile не попали в место (именно путь .shots/, а не this.shots в коде)
  assert.ok(!xml.includes('.shots/'));
  assert.ok(res.stats.skipped >= 6, `пропущено мусора: ${res.stats.skipped}`);
  assert.ok(res.stats.mirrored >= 6, 'должны зеркалиться постройки базы');
  console.log(`✓ сборка ${path.basename(repoZip)} → ${path.basename(res.rbxlxPath)} (${res.stats.parts} блоков, зеркалировано баз: ${res.stats.mirrored})`);
  fs.rmSync(tmp, { recursive: true, force: true });
} else {
  console.log('… roblox-large-scale-war-game.zip в корне нет — полная сборка пропущена');
}

console.log('PASS');
