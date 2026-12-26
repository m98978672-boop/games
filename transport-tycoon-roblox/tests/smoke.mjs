// Smoke-тесты каталога и артефактов Roblox.
// Запуск: node transport-tycoon-roblox/tests/smoke.mjs
import { readFileSync, existsSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { createRequire } from 'node:module';

const here = dirname(fileURLToPath(import.meta.url)); // .../tests
const root = join(here, '..'); // .../transport-tycoon-roblox
const require2 = createRequire(import.meta.url);
const C = require2(join(root, 'data.js'));

let failed = 0;
const ok = (cond, msg) => { console.log((cond ? '  ✓ ' : '  ✗ ') + msg); if (!cond) failed++; };

console.log('КАТАЛОГ (data.js)');
const byCls = {};
C.vehicles.forEach((v) => { byCls[v.cls] = (byCls[v.cls] || 0) + 1; });
for (const cls of ['truck', 'pickup', 'gazelle', 'car']) {
  ok((byCls[cls] || 0) >= 25, `${cls}: ${byCls[cls]} машин (минимум 25 по ТЗ)`);
}
ok(C.vehicles.length >= 100, `всего машин: ${C.vehicles.length}`);
ok(new Set(C.vehicles.map((v) => v.id)).size === C.vehicles.length, 'id машин уникальны');
ok(C.vehicles.every((v) => v.price > 0 && v.tank > 0 && v.cons > 0 && v.top > 0), 'у всех машин цена/бак/расход/скорость > 0');
ok(C.vehicles.some((v) => v.id === C.tuning.starterVehicleId), 'стартовая машина есть в каталоге');
ok(C.citizens.length >= 40, `граждан R15: ${C.citizens.length} (минимум 40)`);
ok(C.citizens.every((c) => c.skin && c.shirt && c.pants && c.name), 'у граждан есть внешность и имена');
ok(new Set(C.citizens.map((c) => c.id)).size === C.citizens.length, 'id граждан уникальны');
ok(C.cargo.length >= 20, `грузов: ${C.cargo.length}`);
ok(C.trailers.length >= 12, `прицепов: ${C.trailers.length}`);
ok(C.wheels.length >= 12, `колёс: ${C.wheels.length}`);
ok(C.accessories.length >= 16, `аксессуаров: ${C.accessories.length}`);
ok(C.office.length >= 6, `уровней офиса: ${C.office.length}`);
ok(C.cities.length >= 6, `городов: ${C.cities.length}`);
ok(C.roads.length >= 8, `дорог между городами: ${C.roads.length}`);
// стартовый баланс позволяет первый взнос/топливо, а не «голый» старт
ok(C.tuning.startMoney > 0 && C.tuning.fuelPricePerLitre > 0, 'экономика: стартовые деньги и цена топлива заданы');

console.log('АРТЕФАКТЫ ROBLOX');
for (const rel of [
  'roblox/src/shared/Catalog.luau',
  'roblox/src/server/modules/Builder.luau',
  'roblox/src/server/GameServer.server.luau',
  'roblox/src/client/Controller.client.luau',
  'roblox/src/server/templates/VehicleDrive.server.luau',
  'roblox/src/server/templates/CitizenAnim.server.luau',
  'roblox/src/server/templates/TrailerTow.server.luau',
  'roblox/default.project.json',
  'roblox/BUILD_IN_STUDIO.lua',
  'roblox/TransportTycoonBuilder.plugin.lua',
  'roblox/models/TransportTycoonPack.rbxmx',
  'roblox/TransportTycoon.rbxlx',
  'vendor/three.min.js',
  'cover.svg',
]) {
  ok(existsSync(join(root, rel)), 'есть ' + rel);
}
const catalogLua = readFileSync(join(root, 'roblox/src/shared/Catalog.luau'), 'utf8');
ok(catalogLua.includes('КАМАЗ-5320') && catalogLua.includes('Toyota Hilux'), 'Catalog.luau содержит машины из data.js');
ok((catalogLua.match(/КАМАЗ|Scania|Volvo|MAN/g) || []).length >= 10, 'Catalog.luau: грузовые марки на месте');
const buildLua = readFileSync(join(root, 'roblox/BUILD_IN_STUDIO.lua'), 'utf8');
ok(buildLua.includes('runBootstrap()') && buildLua.includes('TT_GameServer'), 'BUILD_IN_STUDIO.lua: бутстрап на месте');
ok(!buildLua.includes('loparts.Head') && !buildLua.includes('\nrn Builder'), 'BUILD_IN_STUDIO.lua без склеек Builder');
const pack = readFileSync(join(root, 'roblox/models/TransportTycoonPack.rbxmx'), 'utf8');
ok(pack.startsWith('<?xml') && pack.includes('TransportTycoon_Models'), 'rbxmx: заголовок и корень на месте');
for (const marker of ['КАМАЗ-5320', 'Citizens_R15', 'Cargo · 20', 'Trailers · 12', 'Vehicles · 112']) {
  ok(pack.includes(marker), 'rbxmx содержит: ' + marker);
}
const partCount = (pack.match(/class="Part"/g) || []).length;
ok(partCount > 2500, `rbxmx: ${partCount} частей (>2500)`);
const rbxlx = readFileSync(join(root, 'roblox/TransportTycoon.rbxlx'), 'utf8');
ok(rbxlx.startsWith('<?xml') && rbxlx.includes('TT_GameServer') && rbxlx.includes('TransportTycoon_Models') && rbxlx.includes('TT_PreviewMap'), 'rbxlx: готовое место со скриптами, модель-паком и превью карты в Workspace');
const builderLuaSmoke = readFileSync(join(root, 'roblox/src/server/modules/Builder.luau'), 'utf8');
ok(!builderLuaSmoke.includes('Enum.Material.Asphalt'), 'Builder: нет несуществующего Enum.Material.Asphalt (ломало BuildWorld)');
const obj = JSON.parse(readFileSync(join(root, 'roblox/default.project.json'), 'utf8'));
ok(obj.tree && obj.tree.$className === 'DataModel' && obj.tree.ServerScriptService, 'default.project.json: дерево Rojo валидно');

console.log(failed ? `\nПРОВАЛЕНО проверок: ${failed}` : '\nВСЕ ПРОВЕРКИ ПРОЙДЕНЫ');
process.exit(failed ? 1 : 0);
