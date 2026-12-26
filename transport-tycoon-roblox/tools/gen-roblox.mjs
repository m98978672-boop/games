#!/usr/bin/env node
// ============================================================
// gen-roblox.mjs — генератор Roblox-артефактов из data.js
// ------------------------------------------------------------
// Выход:
//   roblox/src/shared/Catalog.luau            (модуль каталога)
//   roblox/BUILD_IN_STUDIO.lua                (один файл: вставить в Command Bar)
//   roblox/TransportTycoonBuilder.plugin.lua  (плагин Studio)
//   roblox/models/TransportTycoonPack.rbxmx   (пак моделей: машины, граждане R15, грузы, прицепы, колёса, аксессуары, офисы)
// Запуск: node transport-tycoon-roblox/tools/gen-roblox.mjs
// ============================================================
import { readFileSync, writeFileSync, mkdirSync } from 'node:fs';
import { dirname, join, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import { createRequire } from 'node:module';

const here = dirname(fileURLToPath(import.meta.url)); // .../transport-tycoon-roblox/tools
const gameDir = resolve(here, '..');
const robloxDir = join(gameDir, 'roblox');
const require2 = createRequire(import.meta.url);
const C = require2(join(gameDir, 'data.js'));

const S = 3.4;
const U = (x) => x * S;
const r4 = (n) => Math.round(n * 10000) / 10000;
const escXml = (s) => String(s).replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;');

/* ---------------- Lua сериализация каталога ---------------- */
function luaStr(s) {
  return '"' + String(s).replace(/\\/g, '\\\\').replace(/"/g, '\\"').replace(/\n/g, '\\n') + '"';
}
function luaVal(v) {
  if (v === null || v === undefined) return 'nil';
  if (typeof v === 'boolean') return v ? 'true' : 'false';
  if (typeof v === 'number') return Number.isInteger(v) ? String(v) : String(r4(v));
  if (typeof v === 'string') return luaStr(v);
  if (Array.isArray(v)) return '{' + v.map(luaVal).join(',') + '}';
  if (typeof v === 'object') {
    return '{' + Object.keys(v).map((k) => (/^[A-Za-z_][A-Za-z0-9_]*$/.test(k) ? k : '[' + luaStr(k) + ']') + '=' + luaVal(v[k])).join(',') + '}';
  }
  return 'nil';
}
function catalogLuau() {
  let out = '-- Catalog (СГЕНЕРИРОВАНО tools/gen-roblox.mjs из data.js — не править вручную).\n';
  out += '-- 112 машин (по 28 каждого типа), 48 граждан R15, 20 грузов, 12 прицепов,\n';
  out += '-- 12 колёс, 16 аксессуаров, 6 уровней офиса, 6 городов. Цвета — hex-числа.\n';
  out += 'local Catalog = ' + luaVal(C) + '\n';
  out += 'Catalog.vehiclesById = {}\nfor _, v in ipairs(Catalog.vehicles) do Catalog.vehiclesById[v.id] = v end\n';
  out += 'Catalog.wheelsById = {}\nfor _, w in ipairs(Catalog.wheels) do Catalog.wheelsById[w.id] = w end\n';
  out += 'Catalog.citiesById = {}\nfor _, c in ipairs(Catalog.cities) do Catalog.citiesById[c.id] = c end\n';
  out += 'return Catalog\n';
  return out;
}

/* ---------------- Встраивание исходников в один файл ---------------- */
function longBracket(src, name) {
  const level = 10;
  const open = '[' + '='.repeat(level) + '[';
  const close = ']' + '='.repeat(level) + ']';
  if (src.includes(close)) throw new Error(name + ' содержит закрывающую скобку уровня ' + level);
  return open + '\n' + src + '\n' + close;
}
function readRobloxSrc(rel) {
  return readFileSync(join(robloxDir, rel), 'utf8');
}
function bootstrapCore(catalogSrc, builderSrc, gameServerSrc, tplVeh, tplCit, tplTrl) {
  return [
    'local CATALOG_SRC = ' + longBracket(catalogSrc, 'Catalog.luau'),
    'local BUILDER_SRC = ' + longBracket(builderSrc, 'Builder.luau'),
    'local GAMESERVER_SRC = ' + longBracket(gameServerSrc, 'GameServer.server.luau'),
    'local TPL_VEHICLE = ' + longBracket(tplVeh, 'VehicleDrive'),
    'local TPL_CITIZEN = ' + longBracket(tplCit, 'CitizenAnim'),
    'local TPL_TRAILER = ' + longBracket(tplTrl, 'TrailerTow'),
    '',
    'local function runBootstrap()',
    '\tlocal RS = game:GetService("ReplicatedStorage")',
    '\tlocal SSS = game:GetService("ServerScriptService")',
    '\tlocal function destroyNamed(parent, name) local o = parent:FindFirstChild(name) if o then o:Destroy() end end',
    '\tdestroyNamed(RS, "TT_Shared"); destroyNamed(SSS, "TT_Modules"); destroyNamed(SSS, "TT_Templates"); destroyNamed(SSS, "TT_GameServer")',
    '\tlocal shared = Instance.new("Folder"); shared.Name = "TT_Shared"; shared.Parent = RS',
    '\tlocal cat = Instance.new("ModuleScript"); cat.Name = "Catalog"; cat.Source = CATALOG_SRC; cat.Parent = shared',
    '\tlocal mods = Instance.new("Folder"); mods.Name = "TT_Modules"; mods.Parent = SSS',
    '\tlocal bld = Instance.new("ModuleScript"); bld.Name = "Builder"; bld.Source = BUILDER_SRC; bld.Parent = mods',
    '\tlocal tpls = Instance.new("Folder"); tpls.Name = "TT_Templates"; tpls.Parent = SSS',
    '\tlocal function tpl(name, src) local s = Instance.new("Script"); s.Name = name; s.Source = src; s.Parent = tpls end',
    '\ttpl("VehicleDrive", TPL_VEHICLE); tpl("CitizenAnim", TPL_CITIZEN); tpl("TrailerTow", TPL_TRAILER)',
    '\tlocal gs = Instance.new("Script"); gs.Name = "TT_GameServer"; gs.Source = GAMESERVER_SRC; gs.Parent = SSS',
    '\tprint("[TT] Установка завершена: карта, выставка 112 машин / 48 граждан / грузы / прицепы построены, сервер игры запущен (ServerScriptService > TT_GameServer).")',
    '\tprint("[TT] Нажмите Play — играйте! Включите DataStore: Game Settings -> Security -> Enable Studio Access to API Services.")',
    'end',
  ].join('\n');
}
function buildStudioLua(catalogSrc) {
  const parts = [
    '-- ============================================================',
    '-- ТРАНСПОРТНЫЙ ТАЙКУН — BUILD_IN_STUDIO.lua (СГЕНЕРИРОВАН)',
    '-- Как собрать игру в Roblox Studio без Rojo:',
    '--   1) Откройте Roblox Studio, вкладка View -> Command Bar.',
    '--   2) Вставьте ВЕСЬ этот файл и нажмите Enter.',
    '--   3) Скрипт сам создаст модули (Catalog, Builder), шаблоны езды',
    '--      и сервер игры TT_GameServer, построит карту, города, дороги,',
    '--      выставку техники (112 машин, 48 граждан R15, грузы, прицепы,',
    '--      колёса, аксессуары) — отдельным комплексом от игровой карты.',
    '--   4) Нажмите Play. Для сохранения прогресса: Game Settings ->',
    '--      Security -> Enable Studio Access to API Services.',
    '-- ============================================================',
    '',
    bootstrapCore(catalogSrc,
      readRobloxSrc('src/server/modules/Builder.luau'),
      readRobloxSrc('src/server/GameServer.server.luau'),
      readRobloxSrc('src/server/templates/VehicleDrive.server.luau'),
      readRobloxSrc('src/server/templates/CitizenAnim.server.luau'),
      readRobloxSrc('src/server/templates/TrailerTow.server.luau')),
    '',
    'runBootstrap()',
    '',
  ];
  return parts.join('\n');
}
function pluginLua(catalogSrc) {
  const parts = [
    '-- ============================================================',
    '-- ТРАНСПОРТНЫЙ ТАЙКУН — плагин для Roblox Studio (СГЕНЕРИРОВАН)',
    '-- Установка: скопируйте этот файл в папку Plugins Studio',
    '-- (Windows: %localappdata%\\Roblox\\Plugins, macOS: ~/Documents/Roblox/Plugins),',
    '-- перезапустите Studio и нажмите кнопку «Build» на панели.',
    '-- ============================================================',
    '',
    bootstrapCore(catalogSrc,
      readRobloxSrc('src/server/modules/Builder.luau'),
      readRobloxSrc('src/server/GameServer.server.luau'),
      readRobloxSrc('src/server/templates/VehicleDrive.server.luau'),
      readRobloxSrc('src/server/templates/CitizenAnim.server.luau'),
      readRobloxSrc('src/server/templates/TrailerTow.server.luau')),
    '',
    'local toolbar = plugin:CreateToolbar("Транспортный Тайкун")',
    'local button = toolbar:CreateButton("Build", "Построить карту, выставку техники и сервер игры", "rbxassetid://4458901886")',
    'button.Click:Connect(function()',
    '\trunBootstrap()',
    'end)',
    '',
  ];
  return parts.join('\n');
}

/* ---------------- .rbxmx пак моделей ---------------- */
let refCounter = 0;
function ref() { return 'RBX' + (refCounter++); }
const ROT_I = [1, 0, 0, 0, 1, 0, 0, 0, 1];
const ROT_Y90 = [0, 0, 1, 0, 1, 0, -1, 0, 0];
const ROT_Z90 = [0, -1, 0, 1, 0, 0, 0, 0, 1];
function cfXml(x, y, z, R) {
  R = R || ROT_I;
  return '<CoordinateFrame><X>' + r4(x) + '</X><Y>' + r4(y) + '</Y><Z>' + r4(z) + '</Z>' +
    R.map((v, i) => '<R' + (Math.floor(i / 3)) + (i % 3) + '>' + v + '</R' + (Math.floor(i / 3)) + (i % 3) + '>').join('') +
    '</CoordinateFrame>';
}
function rgbInner(hex) {
  return '<R>' + r4(((hex >> 16) & 255) / 255) + '</R><G>' + r4(((hex >> 8) & 255) / 255) + '</G><B>' + r4((hex & 255) / 255) + '</B>';
}
function partXml(name, sx, sy, sz, x, y, z, hexColor, shape, R, transp) {
  return '<Item class="Part" referent="' + ref() + '"><Properties>' +
    '<string name="Name">' + escXml(name) + '</string>' +
    cfXml(x, y, z, R) +
    '<Vector3 name="Size"><X>' + r4(sx) + '</X><Y>' + r4(sy) + '</Y><Z>' + r4(sz) + '</Z></Vector3>' +
    '<Color3 name="Color">' + rgbInner(hexColor) + '</Color3>' +
    '<bool name="Anchored">true</bool><bool name="CanCollide">true</bool>' +
    '<float name="Transparency">' + (transp || 0) + '</float>' +
    '<int name="Shape">' + (shape || 0) + '</int>' +
    '</Properties></Item>';
}
function modelXml(name, parts) {
  return '<Item class="Model" referent="' + ref() + '"><Properties><string name="Name">' + escXml(name) + '</string></Properties>' + parts.join('') + '</Item>';
}
function folderXml(name, children) {
  return '<Item class="Folder" referent="' + ref() + '"><Properties><string name="Name">' + escXml(name) + '</string></Properties>' + children.join('') + '</Item>';
}

function vehiclePackParts(spec, page) {
  // page = {ox, oz} — смещение модели на выставке; нос модели смотрит на -Z
  const parts = [];
  const L = U(spec.len), W = U(spec.wid), H = U(spec.hgt);
  const paint = spec.paint;
  const rU = spec.cls === 'truck' ? 0.55 : spec.cls === 'gazelle' ? 0.42 : 0.37;
  const r = U(rU), tw = U(spec.cls === 'truck' ? 0.42 : 0.3);
  const ox = page.ox, oz = page.oz;
  const P = (name, sx, sy, sz, x, y, z, hex, shape, R, tr) => parts.push(partXml(name, sx, sy, sz, ox + x, y, oz + z, hex, shape, R, tr));
  P('Chassis', W * 0.86, U(0.5), L * 0.98, 0, U(rU + 0.28), 0, 0x2b2f34);
  P('BodyLow', W, U(0.55), L, 0, U(rU + 0.6), 0, paint);
  P('BumperF', W * 0.96, U(0.42), U(0.22), 0, U(rU + 0.35), -L / 2 - U(0.02), 0x1d1f22);
  P('BumperR', W * 0.96, U(0.35), U(0.2), 0, U(rU + 0.32), L / 2 + U(0.02), 0x1d1f22);
  P('LightFL', U(0.5), U(0.22), U(0.1), -W * 0.32, U(rU + 0.62), -L / 2 - U(0.06), 0xfff6cf, 0, ROT_I, 0);
  P('LightFR', U(0.5), U(0.22), U(0.1), W * 0.32, U(rU + 0.62), -L / 2 - U(0.06), 0xfff6cf, 0, ROT_I, 0);
  const axleF = -(L / 2 - (L * 0.2 + U(0.7))), axleR = L / 2 - (L * 0.24 + U(0.7));
  const wheelAt = (x, z, nm) => {
    P('Wheel' + nm, tw, r * 2, r * 2, x, r, z, 0x17181a, 2);
    P('Rim' + nm, tw + U(0.07), r * 1.1, r * 1.1, x, r, z, 0x9aa0a8, 2);
  };
  wheelAt(-W / 2 - U(0.05), axleF, 'FL'); wheelAt(W / 2 + U(0.05), axleF, 'FR');
  wheelAt(-W / 2 - U(0.05), axleR, 'RL'); wheelAt(W / 2 + U(0.05), axleR, 'RR');
  if (spec.cls === 'truck') { wheelAt(-W / 2 - U(0.05), axleR + U(1.7), 'R2L'); wheelAt(W / 2 + U(0.05), axleR + U(1.7), 'R2R'); }
  if (spec.cls === 'car') {
    P('BodyUp', W * 0.92, U(0.5), L * 0.42, 0, U(rU + 0.85), L * 0.04, paint);
    P('CabinGlass', W * 0.86, U(0.42), L * 0.36, 0, U(rU + 1.28), L * 0.05, 0x22303e, 0, ROT_I, 0.25);
    P('Roof', W * 0.88, U(0.09), L * 0.34, 0, U(rU + 1.53), L * 0.05, paint);
  } else if (spec.cls === 'pickup') {
    P('Cab', W * 0.94, U(0.95), L * 0.44, 0, U(rU + 1.0), -L * 0.24, paint);
    P('CabGlass', W * 0.88, U(0.5), L * 0.34, 0, U(rU + 1.45), -L * 0.26, 0x22303e, 0, ROT_I, 0.25);
    P('CabRoof', W * 0.9, U(0.09), L * 0.32, 0, U(rU + 1.74), -L * 0.26, paint);
    P('BedFloor', W * 0.92, U(0.14), L * 0.42, 0, U(rU + 0.62), L * 0.26, 0x1d1f22);
    P('BedWallL', U(0.12), U(0.55), L * 0.42, -W * 0.46, U(rU + 0.9), L * 0.26, paint);
    P('BedWallR', U(0.12), U(0.55), L * 0.42, W * 0.46, U(rU + 0.9), L * 0.26, paint);
    P('Tailgate', W * 0.92, U(0.55), U(0.12), 0, U(rU + 0.9), L * 0.47, paint);
  } else if (spec.cls === 'gazelle') {
    P('Cab', W * 0.94, U(1.0), L * 0.3, 0, U(rU + 1.05), -L * 0.33, paint);
    P('CabGlass', W * 0.88, U(0.55), L * 0.2, 0, U(rU + 1.62), -L * 0.37, 0x22303e, 0, ROT_I, 0.25);
    P('CabRoof', W * 0.92, U(0.1), L * 0.26, 0, U(rU + 1.92), -L * 0.33, paint);
    const idx = parseInt(spec.id.split('_')[1], 10);
    if (idx % 2 === 1) {
      P('VanBox', W * 0.98, U(spec.hgt - 0.4), L * 0.6, 0, U(rU + 0.6) + U(spec.hgt - 0.4) / 2, L * 0.16, paint);
      P('VanStripe', W, U(0.3), L * 0.6, 0, U(rU + 0.85), L * 0.16, 0xf2f3f4);
    } else {
      P('Deck', W * 0.94, U(0.16), L * 0.56, 0, U(rU + 0.66), L * 0.18, 0x2b2f34);
      [-1, 1].forEach((s) => { for (let i = 0; i < 3; i++) P('BoardSide', U(0.1), U(0.22), L * 0.54, s * W * 0.47, U(rU + 0.95) + i * U(0.3), L * 0.18, paint); });
    }
  } else {
    const cabZ = -(L / 2 - U(1.35));
    P('Cab', W * 0.96, U(1.65), U(2.1), 0, U(rU + 1.25), cabZ, paint);
    P('CabGlass', W * 0.9, U(0.62), U(0.9), 0, U(rU + 1.72), cabZ - U(0.75), 0x22303e, 0, ROT_I, 0.25);
    P('Grille', W * 0.9, U(0.55), U(1.0), 0, U(rU + 0.72), cabZ - U(1.06), 0xd8dde2);
    P('CabRoof', W * 0.92, U(0.12), U(1.7), 0, U(rU + 2.12), cabZ, paint);
    P('FuelTank', U(1.8), U(0.84), U(0.84), -W / 2 + U(0.35), U(rU + 0.45), cabZ + U(1.6), 0xd8dde2, 2, ROT_Y90);
    P('Exhaust', U(2.6), U(0.22), U(0.22), W / 2 - U(0.2), U(rU + 1.9), cabZ + U(1.15), 0xd8dde2, 2, ROT_Z90);
    const idx = parseInt(spec.id.split('_')[1], 10);
    const deckZ = L * 0.2, deckLen = L * 0.52;
    if (idx % 3 === 0) {
      P('Deck', W * 0.96, U(0.18), deckLen, 0, U(rU + 0.85), deckZ, 0x2b2f34);
      [-1, 1].forEach((s) => { for (let i = 0; i < 3; i++) P('DeckBoard', U(0.1), U(0.22), deckLen, s * W * 0.48, U(rU + 1.2) + i * U(0.32), deckZ, paint); });
    } else if (idx % 3 === 1) {
      P('Box', W * 0.98, U(2.1), deckLen, 0, U(rU + 1.95), deckZ, paint);
      P('BoxStripe', W, U(0.35), deckLen, 0, U(rU + 1.15), deckZ, 0xf2f3f4);
    } else {
      P('Tipper', W * 0.94, U(1.15), deckLen, 0, U(rU + 1.5), deckZ, 0xe07b39);
    }
  }
  return parts;
}

function citizenPackParts(cs, ox, oz) {
  const parts = [];
  const hs = cs.height || 1;
  const P = (name, sx, sy, sz, x, y, z, hex, shape, tr) =>
    parts.push(partXml(name, sx * hs, sy * hs, sz * hs, ox + x * hs, y * hs, oz + z * hs, hex, shape || 0, ROT_I, tr || 0));
  P('HumanoidRootPart', 2, 2, 1, 0, 3.1, 0, 0xffffff, 0, 1);
  for (const [nm, sgn] of [['Left', -1], ['Right', 1]]) {
    P(nm + 'Foot', 1, 0.6, 1.4, sgn * 0.5, 0.3, -0.15, cs.shoes);
    P(nm + 'LowerLeg', 1, 1, 1, sgn * 0.5, 1.1, 0, cs.pants);
    P(nm + 'UpperLeg', 1, 1, 1, sgn * 0.5, 2.1, 0, cs.pants);
    P(nm + 'UpperArm', 1, 1, 1, sgn * 1.5, 4.1, 0, cs.shirt);
    P(nm + 'LowerArm', 1, 1, 1, sgn * 1.5, 3.1, 0, cs.skin);
    P(nm + 'Hand', 1, 1, 1, sgn * 1.5, 2.1, 0, cs.skin);
  }
  P('LowerTorso', 2, 1, 1, 0, 3.1, 0, cs.pants);
  P('UpperTorso', 2, 1, 1, 0, 4.1, 0, cs.shirt);
  P('Head', 1.2, 1.2, 1.2, 0, 5.3, 0, cs.skin);
  if (cs.hairStyle === 'hair' || cs.hairStyle === 'bun') {
    P('Hair', 1.3, 0.4, 1.3, 0, 5.95, 0.05, cs.hairColor);
    P('HairBack', 1.3, 0.8, 0.25, 0, 5.6, 0.55, cs.hairColor);
    if (cs.hairStyle === 'bun') P('Bun', 0.45, 0.45, 0.45, 0, 6.25, 0.45, cs.hairColor, 1);
  }
  if (cs.hat === 'cap') {
    parts.push(partXml('Cap', 0.5 * hs, 1.35 * hs, 1.35 * hs, ox, 6.0 * hs, oz, cs.role === 'Полицейский' ? 0x27435e : cs.shirt, 2, ROT_Z90));
    P('CapBrim', 0.9, 0.12, 0.7, 0, 5.88, -0.85, cs.role === 'Полицейский' ? 0x27435e : cs.shirt);
  } else if (cs.hat === 'hardhat') {
    P('Hardhat', 1.5, 0.85, 1.5, 0, 5.95, 0, 0xf2b544, 1);
    parts.push(partXml('HardhatBrim', 0.14 * hs, 1.7 * hs, 1.7 * hs, ox, 5.82 * hs, oz, 0xf2b544, 2, ROT_Z90));
  }
  return parts;
}

function cargoPackParts(cargo, ox, oz) {
  const parts = [];
  const P = (name, sx, sy, sz, x, y, z, hex, shape, R, tr) => parts.push(partXml(name, sx, sy, sz, ox + x, y, oz + z, hex, shape, R, tr));
  P('CargoRoot', U(2.3), U(0.3), U(3.6), 0, U(0.15), 0, 0x8a6b45);
  const kind = cargo.kind;
  if (kind === 'container') {
    P('Cont', U(2.3), U(2.3), U(4.6), 0, U(1.45), 0, cargo.color);
  } else if (kind === 'crates' || kind === 'furniture' || kind === 'food' || kind === 'electronics') {
    const base = kind === 'electronics' ? 0x2e3a46 : kind === 'food' ? 0xeef2ee : 0xc8a165;
    for (let i = 0; i < 6; i++) P('Crate', U(0.95), U(0.8), U(0.95), U(-0.55 + (i % 2) * 1.1), U(0.7 + Math.floor(i / 2) * 0.82), U(-0.9 + (i % 3) * 0.9), i % 2 ? cargo.color : base);
  } else if (kind === 'barrels') {
    for (let i = 0; i < 6; i++) P('Barrel', U(1.15), U(0.84), U(0.84), U(-0.7 + (i % 3) * 0.7), U(0.88), U(-0.9 + Math.floor(i / 3) * 1.5), i % 2 ? 0x2b5fb3 : cargo.color, 2, ROT_Z90);
  } else if (kind === 'pipes') {
    for (let i = 0; i < 5; i++) P('Pipe', U(4.4), U(0.6), U(0.6), U(-0.7 + (i % 3) * 0.7), U(0.6 + Math.floor(i / 3) * 0.55), 0, 0xd8dde2, 2, ROT_Y90);
  } else if (kind === 'logs') {
    for (let i = 0; i < 5; i++) P('Log', U(4.6), U(0.68), U(0.68), U(-0.75 + (i % 3) * 0.75), U(0.64 + Math.floor(i / 3) * 0.6), 0, 0x8a6b45, 2, ROT_Y90);
  } else if (kind === 'blocks' || kind === 'concrete') {
    for (let i = 0; i < 8; i++) P('Block', U(1.0), U(0.5), U(1.6), U(-0.55 + (i % 2) * 1.1), U(0.55 + Math.floor(i / 2) * 0.52), U(-0.9 + (i % 4) * 0.55), 0xb8bcc0);
    if (kind === 'concrete') P('Slab', U(2.2), U(0.25), U(3.4), 0, U(2.4), 0, 0xc4c8cc);
  } else if (kind === 'boards') {
    for (let i = 0; i < 6; i++) P('Board', U(2.2), U(0.22), U(3.8), 0, U(0.42 + i * 0.24), 0, i % 2 ? 0xc8a165 : 0xd8b078);
  } else if (kind === 'tanks' || kind === 'fuel') {
    P('Tank', U(3.8), U(1.9), U(1.9), 0, U(1.4), 0, kind === 'fuel' ? 0xd8432b : 0xf2f3f4, 2, ROT_Y90);
    P('TankBase', U(2.0), U(0.5), U(3.4), 0, U(0.55), 0, 0x2b2f34);
  } else if (kind === 'car') {
    P('MiniBody', U(1.9), U(0.62), U(4.4), 0, U(0.85), 0, cargo.color);
    P('MiniCabin', U(1.7), U(0.5), U(2.0), 0, U(1.4), U(0.2), 0x22303e, 0, ROT_I, 0.25);
    [-1, 1].forEach((px) => [-1, 1].forEach((pz) => P('MiniWheel', U(0.28), U(0.66), U(0.66), px * U(0.95), U(0.33), pz * U(1.45), 0x17181a, 2)));
  } else if (kind === 'grain') {
    P('Bunker', U(2.3), U(0.9), U(4.2), 0, U(0.75), 0, cargo.color);
    P('Mound', U(2.2), U(1.0), U(3.6), 0, U(1.5), 0, 0xe3c878, 1);
  } else if (kind === 'metal') {
    P('MetalBase', U(2.2), U(0.4), U(3.6), 0, U(0.5), 0, 0x2b2f34);
    P('Roll1', U(1.8), U(1.7), U(1.7), U(-0.4), U(1.35), U(-0.8), 0xd8dde2, 2);
    P('Roll2', U(1.8), U(1.7), U(1.7), U(-0.4), U(1.35), U(1.1), 0xd8dde2, 2);
  } else if (kind === 'tires') {
    for (let i = 0; i < 5; i++) {
      const x = U(-0.55 + (i % 2) * 1.1), y = U(0.55 + Math.floor(i / 2) * 0.55);
      P('Tire', U(0.5), U(1.1), U(1.1), x, y, 0, 0x17181a, 2, ROT_Z90);
      P('TireHole', U(0.54), U(0.55), U(0.55), x, y, 0, 0x2b2f34, 2, ROT_Z90);
    }
  } else if (kind === 'glass') {
    P('GlassPane', U(2.2), U(2.0), U(0.18), 0, U(1.3), 0, 0xa8d8e8, 0, ROT_I, 0.45);
    P('GlassFrameB', U(2.4), U(0.25), U(0.5), 0, U(0.42), 0, 0x6b4a2f);
    P('GlassFrameT', U(2.4), U(0.25), U(0.5), 0, U(2.25), 0, 0x6b4a2f);
  } else if (kind === 'machinery') {
    P('Machine', U(2.1), U(1.7), U(3.2), 0, U(1.15), 0, cargo.color);
    P('MachineTop', U(2.4), U(0.8), U(0.8), 0, U(2.3), 0, 0xd8dde2, 2, ROT_Y90);
  } else {
    P('Small1', U(1.5), U(0.9), U(2.2), 0, U(0.75), 0, cargo.color);
    P('Small2', U(1.1), U(0.7), U(1.4), U(0.15), U(1.55), U(-0.2), 0xd8d3c5);
  }
  return parts;
}

function trailerPackParts(tr, ox, oz) {
  const parts = [];
  const L = U(tr.len), W = U(2.5);
  const r = U(0.48);
  const P = (name, sx, sy, sz, x, y, z, hex, shape, R) => parts.push(partXml(name, sx, sy, sz, ox + x, y, oz + z, hex, shape, R));
  P('TrailerRoot', W, U(0.35), L, 0, U(0.65), 0, 0x2b2f34);
  const wheelAt = (x, z, nm) => { P('Wheel' + nm, U(0.4), r * 2, r * 2, x, r, z, 0x17181a, 2); P('Rim' + nm, U(0.47), r * 1.1, r * 1.1, x, r, z, 0x9aa0a8, 2); };
  wheelAt(-W / 2 - U(0.1), L * 0.22, 'L1'); wheelAt(W / 2 + U(0.1), L * 0.22, 'R1');
  wheelAt(-W / 2 - U(0.1), L * 0.38, 'L2'); wheelAt(W / 2 + U(0.1), L * 0.38, 'R2');
  P('Drawbar', U(0.4), U(0.25), U(2.4), 0, U(0.75), -L / 2 - U(1.0), 0x2b2f34);
  let bedY = U(0.85);
  if (tr.id === 'tr_tent') { P('Tent', W, U(2.3), L * 0.82, 0, U(2.0), L * 0.05, tr.color); P('TentTop', L * 0.82, U(2.5), U(2.5), 0, U(3.0), L * 0.05, tr.color, 2, ROT_Y90); }
  else if (tr.id === 'tr_fridge') { P('Fridge', W, U(2.5), L * 0.84, 0, U(2.05), L * 0.05, 0xf2f3f4); P('FridgeUnit', U(1.6), U(1.2), U(0.5), 0, U(2.1), -L * 0.42, 0x9fd8e8); }
  else if (tr.id === 'tr_tank') { P('Tank', L * 0.8, U(2.5), U(2.5), 0, U(2.0), L * 0.05, tr.color, 2, ROT_Y90); }
  else if (tr.id === 'tr_cont') { P('Container', U(2.45), U(2.5), L * 0.9, 0, U(2.05), L * 0.05, 0xc7512c); }
  else if (tr.id === 'tr_logs') { P('StakeL', U(0.18), U(1.6), L * 0.85, -W / 2 + U(0.15), U(1.6), L * 0.05, 0x2b2f34); P('StakeR', U(0.18), U(1.6), L * 0.85, W / 2 - U(0.15), U(1.6), L * 0.05, 0x2b2f34); }
  else if (tr.id === 'tr_car') { P('DeckLow', W, U(0.25), L * 0.9, 0, U(1.1), L * 0.05, tr.color); P('DeckUp', W, U(0.25), L * 0.9, 0, U(2.3), L * 0.05, tr.color); bedY = U(2.45); }
  else if (tr.id === 'tr_lowbed') { P('LowDeck', W, U(0.3), L * 0.92, 0, U(0.55), L * 0.05, 0x22252a); bedY = U(0.75); }
  else if (tr.id === 'tr_dump') { P('DumpBox', W, U(1.5), L * 0.84, 0, U(1.6), L * 0.05, tr.color); }
  else if (tr.id === 'tr_grain') { P('GrainBox', W, U(1.7), L * 0.84, 0, U(1.7), L * 0.05, tr.color); P('GrainTop', W * 0.8, U(0.2), L * 0.7, 0, U(2.6), L * 0.05, 0x1d1f22); }
  else if (tr.id === 'tr_panel') { P('FrameL', U(0.2), U(2.4), L * 0.8, -U(0.7), U(1.9), L * 0.05, 0x2b2f34); P('FrameR', U(0.2), U(2.4), L * 0.8, U(0.7), U(1.9), L * 0.05, 0x2b2f34); }
  else if (tr.id === 'tr_pipes') { P('CradleL', U(0.18), U(1.1), L * 0.85, -W / 2 + U(0.15), U(1.4), L * 0.05, 0x2b2f34); P('CradleR', U(0.18), U(1.1), L * 0.85, W / 2 - U(0.15), U(1.4), L * 0.05, 0x2b2f34); }
  else { P('FlatBox', W, U(1.1), L * 0.84, 0, U(1.4), L * 0.05, tr.color); }
  return parts;
}

function buildPack() {
  refCounter = 0;
  const vehModels = [];
  const rows = [
    { cls: 'truck', z: -900 }, { cls: 'pickup', z: -620 }, { cls: 'gazelle', z: -340 }, { cls: 'car', z: -60 },
  ];
  for (const row of rows) {
    const list = C.vehicles.filter((v) => v.cls === row.cls);
    list.forEach((spec, i) => {
      const ox = -1100 + i * 80;
      vehModels.push(modelXml(spec.id + ' · ' + spec.name, vehiclePackParts(spec, { ox, oz: row.z })));
    });
  }
  const citModels = C.citizens.map((cs, i) => {
    const ox = -700 + (i % 24) * 60, oz = i < 24 ? 260 : 340;
    return modelXml(cs.id + ' · ' + cs.name + ' · ' + cs.role, citizenPackParts(cs, ox, oz));
  });
  const cargoModels = C.cargo.map((cargo, i) => {
    const ox = 900 + (i % 5) * 130, oz = -500 + Math.floor(i / 5) * 140;
    return modelXml('Cargo · ' + cargo.name, cargoPackParts(cargo, ox, oz));
  });
  const trModels = C.trailers.map((tr, i) => {
    const ox = 850 + (i % 6) * 150, oz = 200 + Math.floor(i / 6) * 170;
    return modelXml('Trailer · ' + tr.name, trailerPackParts(tr, ox, oz));
  });
  const wheelParts = [partXml('WheelWall', U(150), U(10), 3, 0, U(5) + 6, -1050, 0x2b2f34)];
  C.wheels.forEach((wh, i) => {
    const r = U(Math.max(0.34, Math.min(0.64, 0.22 + wh.size * 0.016)));
    const x = -650 + i * 115;
    wheelParts.push(partXml('Wheel_' + wh.id, U(0.34), r * 2, r * 2, x, U(6.5), -1045, 0x17181a, 2));
    wheelParts.push(partXml('Rim_' + wh.id, U(0.4), r * 1.1, r * 1.1, x, U(6.5), -1045, wh.color, 2));
  });
  const wheelModel = modelXml('Wheels_Rack · 12 моделей колёс', wheelParts);
  const accCols = [0xf2b544, 0x2b5fb3, 0xd8432b, 0x57d977, 0xe8e8e6];
  const accParts = [];
  C.accessories.forEach((a, i) => {
    const x = -650 + (i % 8) * 180, z = 520 + Math.floor(i / 8) * 80;
    accParts.push(partXml('Pedestal_' + a.id, U(6), U(3), U(2), x, U(2) + Math.floor(i / 8) * U(4), z, accCols[i % accCols.length]));
  });
  const accModel = modelXml('Accessories · 16 аксессуаров', accParts);
  const officeParts = [];
  C.office.forEach((o, i) => {
    const x = -650 + i * 320, h = U(8 + (i + 1) * 5);
    officeParts.push(partXml('Office_L' + o.level + '_' + o.name, U(16), h, U(12), x, h / 2 + 1.4, -1250, 0xcfc8ba));
  });
  const officeModel = modelXml('OfficeUpgrades · 6 уровней офиса', officeParts);

  const root = folderXml('TransportTycoon_Models', [
    folderXml('Vehicles · 112 (28×4)', vehModels),
    folderXml('Citizens_R15 · 48', citModels),
    folderXml('Cargo · 20', cargoModels),
    folderXml('Trailers · 12', trModels),
    folderXml('WheelsAccessoriesOffice', [wheelModel, accModel, officeModel]),
  ]);
  return '<?xml version="1.0" encoding="utf-8"?>\n<roblox xmlns:xmime="http://www.w3.org/2005/05/xmlmime" xmlns:xsi="http://www.w3.org/2001/XMLSchema-instance" xsi:noNamespaceSchemaLocation="http://www.roblox.com/roblox.xsd" version="4">\n<External>null</External>\n<External>nil</External>\n' + root + '\n</roblox>\n';
}

/* ---------------- Запуск ---------------- */
mkdirSync(join(robloxDir, 'src/shared'), { recursive: true });
mkdirSync(join(robloxDir, 'models'), { recursive: true });
const catSrc = catalogLuau();
writeFileSync(join(robloxDir, 'src/shared/Catalog.luau'), catSrc);
console.log('Catalog.luau:', catSrc.length, 'байт');

const studio = buildStudioLua(catSrc);
writeFileSync(join(robloxDir, 'BUILD_IN_STUDIO.lua'), studio);
console.log('BUILD_IN_STUDIO.lua:', studio.length, 'байт');

const plugin = pluginLua(catSrc);
writeFileSync(join(robloxDir, 'TransportTycoonBuilder.plugin.lua'), plugin);
console.log('TransportTycoonBuilder.plugin.lua:', plugin.length, 'байт');

const pack = buildPack();
writeFileSync(join(robloxDir, 'models/TransportTycoonPack.rbxmx'), pack);
console.log('TransportTycoonPack.rbxmx:', pack.length, 'байт, частей:', (pack.match(/class="Part"/g) || []).length);
const byCls = {};
C.vehicles.forEach((v) => { byCls[v.cls] = (byCls[v.cls] || 0) + 1; });
console.log('Машин:', C.vehicles.length, byCls, '| Граждан:', C.citizens.length, '| Грузов:', C.cargo.length, '| Прицепов:', C.trailers.length);
