// Проверка «Пиксельного мира»: все картинки — 16x16, ёлочка — из трёх файлов,
// страница подключена к движку RatCore. Запуск: node pixel-world/tests.mjs
import { readFileSync, existsSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { runInNewContext } from 'node:vm';
import { treeShape, treeFallPose } from './tree-shapes.mjs';

const HERE = dirname(fileURLToPath(import.meta.url));
let failed = 0;
const ok = (cond, msg) => { console.log((cond ? '  ✓ ' : '  ✗ ') + msg); if (!cond) failed++; };

function pngSize(path) {
  const buf = readFileSync(path);
  const isPng = buf.length > 24 && buf[0] === 0x89 && buf[1] === 0x50 && buf[2] === 0x4e && buf[3] === 0x47;
  if (!isPng) return null;
  return { w: buf.readUInt32BE(16), h: buf.readUInt32BE(20) };
}

const SPRITES = [
  'grass-block-1', 'grass-block-2', 'grass-block-3',
  'grass-top-1', 'grass-top-2', 'grass-top-3',
  'stone-block-1', 'stone-block-2', 'stone-block-3', 'bedrock',
  'crack-1', 'crack-2', 'crack-3',
  'dirt-block-1', 'dirt-block-2', 'dirt-block-3',
  'tuft-1', 'tuft-2', 'tuft-3',
  'flower-1', 'flower-2', 'flower-3',
  'log', 'log-top', 'planks', 'stonebrick',
  'stick', 'wood-pick', 'stone-pick',
  'oak-1-top', 'oak-1-mid', 'oak-1-bottom',
  'birch-1-top', 'birch-1-mid', 'birch-1-bottom',
  'pine-1-top', 'pine-1-mid', 'pine-1-bottom',
  'mob-pig-face', 'mob-pig-side', 'mob-cow-face', 'mob-cow-side',
  'mob-sheep-face', 'mob-sheep-wool', 'mob-chicken-face', 'mob-chicken-side',
  'player', 'player-step',
];
for (const name of SPRITES) {
  const p = join(HERE, 'assets', name + '.png');
  const size = existsSync(p) ? pngSize(p) : null;
  ok(size && size.w === 16 && size.h === 16, `assets/${name}.png — 16x16`);
}

// Новые спрайты: руды, сундук, мечи и опасный моб (все 16x16)
const EXT = [
  'coal-block-1', 'coal-block-2', 'coal-block-3',
  'iron-block-1', 'iron-block-2', 'iron-block-3',
  'chest', 'sword-wood', 'sword-iron',
  'mob-monster-face', 'mob-monster-side',
];
for (const name of EXT) {
  const p = join(HERE, 'assets', name + '.png');
  const size = existsSync(p) ? pngSize(p) : null;
  ok(size && size.w === 16 && size.h === 16, `assets/${name}.png — 16x16`);
}

// Ёлочка из трёх картинок: у каждого из трёх вариантов есть top/mid/bottom 16x16
for (const v of [1, 2, 3]) {
  for (const part of ['top', 'mid', 'bottom']) {
    const name = `spruce-${v}-${part}`;
    const p = join(HERE, 'assets', name + '.png');
    const size = existsSync(p) ? pngSize(p) : null;
    ok(size && size.w === 16 && size.h === 16, `assets/${name}.png — картинка ёлочки ${part}, 16x16`);
  }
}

const cover = pngSize(join(HERE, 'cover.png'));
ok(cover && cover.w === 512 && cover.h === 288, 'cover.png — 512x288');

const html = readFileSync(join(HERE, 'index.html'), 'utf8');
ok(html.includes('<script src="../shared/engine.js"></script>'), 'движок подключён до игры');
ok(html.includes('shared/engine-bootstrap.js'), 'engine-bootstrap подключён');
ok(html.includes('data-engine-badge'), 'плашка движка в HUD');
ok(['top', 'mid', 'bottom'].every(part => existsSync(join(HERE, 'assets', 'spruce-1-' + part + '.png'))), 'три картинки ёлочки доступны игре');

const js = readFileSync(join(HERE, 'game.js'), 'utf8');
ok(js.includes("d.type + '-' + d.variant + '-bottom'") && js.includes('treeShape(d.type, stage)'),
  'саженец — спрайт, взрослое дерево — блоки');
ok(js.includes('GamesEngine.rng'), 'сид мира берётся из GamesEngine.rng');

// 3D от первого лица: Three.js из вендора игры, pointer lock, рейкаст по вокселям
for (const name of ['vendor/three.module.js', 'vendor/three.core.js', 'vendor/THREE-LICENSE.txt']) {
  const p = join(HERE, name);
  ok(existsSync(p) && readFileSync(p).length > 1000, `${name} — локальная копия Three.js`);
}
ok(js.includes("from './vendor/three.module.js'"), 'game.js импортирует Three.js из vendor/ игры');
ok(js.includes('requestPointerLock'), 'обзор мышью от первого лица (pointer lock)');
ok(js.includes('raycastVoxel'), 'ломание/установка блоков по рейкасту из камеры');
ok(js.includes("face.kind === 'top' ? 'grass-top-'"), 'верхняя грань блока травы — полностью зелёная grass-top');
ok(js.includes("'grass-block-' + v"), 'бок блока травы — grass-block с зелёной кромкой как в Minecraft');
ok(js.includes('camera.rotation.order') && js.includes('player.yaw') && js.includes('player.pitch'),
  'камера от первого лица: yaw/pitch игрока');
ok(js.includes('isTreeType') && js.includes('materializeTree(d, 2') && js.includes('pushCrossQuadScaled'),
  'деревья переходят от саженца к блокам');
ok(js.includes("'oak'") && js.includes("'birch'") && js.includes("'pine'"),
  'деревья разнообразны: ёлочка, дуб, берёза и сосна');
ok(js.includes('WORLD_W = 512') && js.includes('WORLD_D = 512'), 'карта ещё больше: 512×512 блоков');
ok(js.includes('T.LOG') && js.includes('T.PLANKS') && js.includes('T.STONEBRICK'),
  'блоки крафта: бревно, доски и каменные кирпичи');
ok(js.includes('RECIPES') && js.includes('doCraft') && js.includes('pickFactor'),
  'крафт: рецепты, скрафтить и ускорение добычи кирками');
ok(js.includes('spawnMobs') && js.includes('updateMobs') && js.includes('Свинья') && js.includes('Корова'),
  'мобы: спавн и поведение свиньи, коровы, овцы и курицы');
ok(js.includes('dist / 20') && js.includes('smooth') && !js.includes('dist < 6'), 'спавн без кратера: мягкое сглаживание рельефа у центра');
ok(html.includes('crosshair') && html.includes('id="hotbar"') && html.includes('id="start-overlay"'),
  'на странице: прицел, хотбар и стартовый экран 3D');

// Звук: синтез WebAudio без файлов, кнопка и клавиша M
ok(js.includes('AudioContext') && js.includes('playBreak') && js.includes('playPlace') && js.includes('playStep'),
  'звуки ломания/установки/шагов синтезируются WebAudio');
ok(html.includes('id="btn-sound"'), 'кнопка звука в шапке');
const genSource = readFileSync(join(HERE, 'generate-assets.py'), 'utf8');
ok(!genSource.includes('lean'), 'пучки травы без наклона (не «смотрят» вбок)');
ok(genSource.includes('(2, 8), (13, 8)') || genSource.includes('(2,8),(13,8)'),
  'пучки травы зеркально симметричны');
ok(genSource.includes('make_stone_block') && genSource.includes('make_bedrock'),
  'генератор рисует камень и бедрок (слои мира)');
ok(genSource.includes('[4, 5, 3, 6, 4, 3, 5, 4, 2, 5, 4, 3, 6, 4, 5, 3]'),
  'кромка сбоку зубчатая: потёки травы разной длины (2–6 px)');
ok(genSource.includes('make_log') && genSource.includes('make_planks') && genSource.includes('make_pickaxe'),
  'генератор рисует бревно, доски и кирки для крафта');
ok(genSource.includes('tree_layer') && genSource.includes('MOB_TEXTURE_BUILDERS'),
  'генератор рисует новые деревья и текстуры мобов');
ok(js.includes('T.STONE') && js.includes('T.BEDROCK'), 'в мире есть слои камня и бедрока');
ok(js.includes('mineTick') && js.includes('crack-') && js.includes('hardnessOf'),
  'добыча удержанием: прочность блоков и трещины');
ok(js.includes('updateInventoryUI') && js.includes('inv[tool]--') && js.includes('spawnDrop'),
  'инвентарь: добыча выпадает предметом, строительство тратит инвентарь');
ok(html.includes('id="inventory"') && html.includes('id="minebar"') && html.includes('id="craft-list"'),
  'на странице: инвентарь, полоса добычи и панель крафта');
ok(js.includes('class=\"count\"') && js.includes('buildHotbar'),
  'хотбар собирает JS: счётчики предметов в слотах');

// Подземный мир: пещеры, руды и данжи среди камня
ok(js.includes('carveCaves') && js.includes('placeOres') && js.includes('placeDungeons') && js.includes('buildDungeonRoom'),
  'подземелье: пещеры, руды и данжи генерируются под землёй');
ok(js.includes('T.COAL') && js.includes('T.IRON') && js.includes('T.CHEST'),
  'в мире есть руды (уголь, железо) и блок сундука');
ok(js.includes('dungeonSpawns') && js.includes('mob-monster'),
  'данжи оставляют сундуки и спавнят опасных мобов');

// Оружие: мечи бьют мобов
ok(js.includes("'sword'") && js.includes("'isword'") && js.includes('attackMob') && js.includes('killMob'),
  'оружие: деревянный и железный меч атакуют мобов');
ok(js.includes("id: 'sword'") && js.includes("id: 'isword'"),
  'крафт мечей: рецепты деревянного и железного меча');

// Опасные мобы
ok(js.includes('monster: {') && js.includes("name: 'Зелёный монстр'") && js.includes('hostile: true'),
  'опасный моб: зелёный монстр с флагом hostile');
ok(js.includes('updateMonster') && js.includes('damagePlayer'),
  'опасный моб преследует и наносит урон игроку');

// Солнце статичное (не следует за камерой) + день и ночь
ok(js.includes('DAY_LENGTH') && js.includes('sunDir.set(') && !js.includes('camera.getWorldDirection(sunDir)'),
  'солнце статично: не следует за камерой, а медленно ходит по небу');
ok(js.includes('dayTime') && js.includes('night-overlay') && js.includes('scene.background.copy'),
  'день и ночь: цикл времени суток и затемнение ночью');
ok(js.includes("'☀ День'") && js.includes("'🌙 Ночь'"),
  'на экране показывается время суток (День/Ночь)');

// Здоровье и анимация получения урона
ok(js.includes('const health') || js.includes('let health') || js.includes('health = 100'),
  'здоровье игрока: переменная health');
ok(js.includes('updateHealthHUD') && js.includes('hurt-flash') && js.includes('hurtFlashT'),
  'анимация урона: красная вспышка и полоска здоровья');
ok(js.includes('spawnChestLoot'),
  'лут из сундука попадает в инвентарь');

// Чанковый меш: постройка/ломка не пересобирает весь мир (нет лагов)
ok(js.includes('markBlockDirty') && js.includes('buildChunk') && !js.includes('rebuildBlocks('),
  'лагов нет: пересобирается только чанк вокруг изменённого блока');

// Лобби, пустой хотбар и верстак.
ok(html.includes('id="lobby-content"') && html.includes('id="loading-content"') && js.includes('await lobbyChoice'), 'лобби и загрузка перед созданием мира');
ok(js.includes('Array(9).fill(null)') && !js.includes('⌫'), 'девять пустых ячеек и нет кнопки удаления');
ok(js.includes('discardItem') && js.includes('pickupDelay'), 'выбрасывание из инвентаря с задержкой подбора');
ok(js.includes('T.WORKBENCH') && js.includes("id: 'workbench'") && js.includes('craftingAtWorkbench'), 'верстак крафтится, ставится и открывает сложные рецепты');
ok(pngSize(join(HERE, 'assets/workbench.png'))?.w === 16, 'текстура верстака 16×16');
ok(js.includes('encodeTilesRle') && js.includes('decodeTilesRle') && js.includes('data.tilesB64'), 'сжатые сохранения и совместимость со старыми мирами');

// Исполняем код сохранения на тестовом мире, включая некорректные данные.
const codec = js.slice(js.indexOf('function encodeTilesRle()'), js.indexOf('function serialize()'));
const sample = Uint8Array.from({ length: 16 * 16 * 4 }, (_, i) => i < 520 ? 3 : (i % 7 === 0 ? 20 : 12));
const context = { WORLD_W: 16, WORLD_D: 16, WORLD_H: 4, T: { WORKBENCH: 11, CLAY: 13, SPRUCE_LEAVES: 20 }, tiles: sample,
  Uint8Array, String, Error, btoa: value => Buffer.from(value, 'binary').toString('base64') };
runInNewContext(codec, context);
const encoded = context.encodeTilesRle();
const decoded = context.decodeTilesRle(Buffer.from(encoded, 'base64').toString('binary'));
ok(Buffer.from(decoded).equals(Buffer.from(sample)), 'сжатие и восстановление блоков, включая песок и глину');
let corruptRejected = false;
try { context.decodeTilesRle('\x00\x03'); } catch { corruptRejected = true; }
ok(corruptRejected, 'повреждённое сохранение отклоняется');
let unknownTileRejected = false;
try { context.decodeTilesRle(String.fromCharCode(1, 21)); } catch (err) { unknownTileRejected = err.message === 'Invalid world'; }
ok(unknownTileRejected, 'неизвестный тип блока отклоняется');

// Проверяем реальные фигуры крафта и доступность верстака.
const craftCode = js.slice(js.indexOf('const RECIPES = ['), js.indexOf('function buildCraftUI()'));
const craftChecks = runInNewContext(craftCode + `
  inv = { log: 1, planks: 4, stick: 2, stone: 3, iron: 2 };
  craftCells = ['log', null, null, null];
  const planks = currentCraftRecipe()?.id;
  craftCells = ['planks', 'planks', 'planks', 'planks'];
  const table = currentCraftRecipe()?.id;
  craftCells = ['planks', 'planks', 'planks', null, 'stick', null, null, 'stick', null];
  const locked = currentCraftRecipe();
  craftingAtWorkbench = true;
  const pick = currentCraftRecipe()?.id;
  inv.planks = 2;
  const insufficient = currentCraftRecipe();
  [planks, table, locked, pick, insufficient];`, { inv: {} });
ok(craftChecks[0] === 'planks' && craftChecks[1] === 'workbench', 'сетка 2×2 распознаёт доски и верстак');
ok(craftChecks[2] === null && craftChecks[3] === 'wpick' && craftChecks[4] === null, 'сетка 3×3 требует верстак и достаточные материалы');
ok(html.includes('id="inventory-hotbar"') && html.includes('id="craft-grid"') && html.includes('id="craft-result"'), 'инвентарь содержит хотбар, сетку и результат крафта');
ok(js.includes('requestFullscreen') && js.includes("'fullscreenchange'"), 'полный экран запрашивается по действию игрока и отслеживается');

const css = readFileSync(join(HERE, 'style.css'), 'utf8');
ok(html.includes('data-station="inventory"') && js.includes("dataset.station = craftingAtWorkbench ? 'workbench' : 'inventory'"), 'отдельные компоновки инвентаря и верстака');
ok(html.includes('id="recipe-toggle"') && html.includes('id="recipe-panel"') && js.includes("setAttribute('aria-expanded'"), 'книга рецептов открывается и закрывается');
ok(css.includes('[data-station="workbench"] .mc-player-side') && css.includes('.mc-recipe-panel[hidden]'), 'окно верстака без персонажа и скрываемая панель рецептов');

// Перемещение стопок: проверяем реальные функции, включая расход и обмен.
const stackCode = js.slice(js.indexOf('function reconcileStacks()'), js.indexOf('function selectSlot(i)'));
const stackTest = runInNewContext(`
  const ITEM_DEFS = [{type:'stone'}, {type:'dirt'}], STACK_LIMIT = 64;
  let inv = {stone:7, dirt:3}, inventoryStacks = Array(36).fill(null), hotbarSlots = [], selectedFrom = null, selectedSlot = 0;
  ${stackCode}
  reconcileStacks();
  const start = inventoryStacks[0].count === 7 && inventoryStacks[1].count === 3;
  moveStack(0, 9, true);
  const one = inventoryStacks[0].count === 6 && inventoryStacks[9].count === 1;
  moveStack(0, 10, false);
  const all = inventoryStacks[0] === null && inventoryStacks[10].count === 6;
  moveStack(1, 10, false);
  const swap = inventoryStacks[1].type === 'stone' && inventoryStacks[10].type === 'dirt';
  inv.stone--; selectedFrom = 9; reconcileStacks();
  const consume = inventoryStacks[9] === null && inventoryStacks[1].count === 6;
  [start, one, all, swap, consume];`);
ok(stackTest.every(Boolean), 'ячейки: перенос одного и всей стопки, обмен и учёт расхода без потери');
ok(js.includes('inventoryStacks, selectedSlot') && js.includes('Array.isArray(data.inventoryStacks)') && js.includes('Array.isArray(data.hotbarSlots)'), 'сохранение ячеек и перенос старых хотбаров');
const harvestCode = js.slice(js.indexOf('function canHarvest('), js.indexOf('function setMineBar('));
const harvestTest = runInNewContext(harvestCode + `
  [canHarvest(T.STONE, null), canHarvest(T.STONE, 'wpick'), canHarvest(T.IRON, 'wpick'),
   canHarvest(T.IRON, 'spick'), canHarvest(T.DIRT, null)];`, { T: {STONE:3, STONEBRICK:7, COAL:8, IRON:9, DIRT:2} });
ok(!harvestTest[0] && harvestTest[1] && !harvestTest[2] && harvestTest[3] && harvestTest[4], 'подходящая кирка нужна для дропа камня и железной руды');
const growCode = js.slice(js.indexOf('function growGrassAt('), js.indexOf('function spreadGrass('));
const growContext = { WORLD_H: 56, T: { DIRT: 2, GRASS: 1 }, tiles: new Uint8Array([2]), inWorld: () => true,
  tileAt: () => growContext.tiles[0], idx: () => 0, groundTopAt: () => 2 };
runInNewContext(growCode, growContext);
ok(growContext.growGrassAt(0, 1, 0) && growContext.tiles[0] === 1, 'открытая земля зарастает травой');
growContext.tiles[0] = 2; growContext.groundTopAt = () => 4;
ok(!growContext.growGrassAt(0, 1, 0) && growContext.tiles[0] === 2, 'закрытая сверху земля не зарастает');
ok(js.includes('materializeTree') && js.includes('T.OAK_LEAVES'), 'выросший дуб создаётся из блоков древесины и листвы');
for (const name of ['iron-pick', 'wood-axe', 'stone-axe', 'wood-shovel', 'stone-shovel'])
  ok(pngSize(join(HERE, 'assets', name + '.png'))?.w === 16, `новый инструмент ${name} — 16×16`);
ok(['ipick', 'waxe', 'saxe', 'wshovel', 'sshovel'].every(id => js.includes("id: '" + id + "'")), 'новые рецепты кирки, топоров и лопат');

const boostCode = js.slice(js.indexOf('function pickFactor('), js.indexOf('function setMineBar('));
const boostContext = { T: {STONE:3, STONEBRICK:7, COAL:8, IRON:9, LOG:5, BIRCH_LOG:14, PINE_LOG:15, SPRUCE_LOG:16, PLANKS:6, WORKBENCH:11, CHEST:10, DIRT:2, GRASS:1, SAND:12, CLAY:13},
  tool: null, isTreeType: type => type === 'oak' };
runInNewContext(boostCode, boostContext);
const boost = (tool, tile) => { boostContext.tool = tool; return boostContext.pickFactor({type:'block', tile}); };
ok(boost('wpick', 3) === 1.8 && boost('spick', 8) === 2.8 && boost('ipick', 9) === 4, 'кирки ускоряют камень и руды по уровню');
ok(boost('waxe', 5) === 1.8 && boost('saxe', 6) === 2.8 && boost('saxe', 14) === 2.8 && boost('saxe', 15) === 2.8 && boost('saxe', 16) === 2.8 && boost('saxe', 3) === 1, 'топоры ускоряют дерево, но не камень');
ok(boost('wshovel', 12) === 1.8 && boost('sshovel', 13) === 2.8 && boost('sshovel', 2) === 2.8 && boost('sshovel', 5) === 1, 'лопаты ускоряют песок, глину и землю, но не дерево');
ok(['sand', 'clay'].every(name => pngSize(join(HERE, 'assets', name + '.png'))?.w === 16) && js.includes('T.SAND') && js.includes('T.CLAY'), 'песок и глина: текстуры и блоки');
ok(js.includes('spawnBreakParticles(hit, 12)') && js.includes('spawnBreakParticles(hit, 3)') && js.includes('updateBreakParticles(dt)') && js.includes('MAX_BREAK_PARTICLES'), 'частицы ударов и разрушения ограничены и обновляются');
let iconFaces = 0, iconEncodes = 0;
const fakeContext = {save(){}, restore(){}, transform(){}, drawImage(){iconFaces++}, beginPath(){}, moveTo(){}, lineTo(){}, closePath(){}, fill(){}};
const iconCode = js.slice(js.indexOf('const BLOCK_ICON_TEXTURES'), js.indexOf('let hotbarSlots'));
const iconContext = { document: {createElement: () => ({getContext: () => fakeContext, toDataURL: () => {iconEncodes++; return 'data:image/png;base64,a';}})},
  itemDef: type => ({img: type + '.png'}), images: {'grass-top-1': {}, 'grass-block-1': {}} };
runInNewContext(iconCode, iconContext);
const firstIcon = iconContext.itemIcon('grass'); const secondIcon = iconContext.itemIcon('grass');
ok(firstIcon === secondIcon && iconFaces === 3 && iconEncodes === 1 && iconContext.itemIcon('wpick') === 'wpick.png', 'иконки блоков из трёх граней кэшируются, инструменты остаются пиксельными');

// Геометрия деревьев и настоящая миграция вокселей на маленьком тестовом мире.
for (const type of ['oak', 'birch', 'pine', 'spruce']) {
  const a = treeShape(type, 2), b = treeShape(type, 3);
  ok(a.some(p => p.kind === 'log' && p.x === 0 && p.y === 0 && p.z === 0) && a.some(p => p.kind === 'leaves') && Math.max(...b.map(p => p.y)) > Math.max(...a.map(p => p.y)), `${type}: блочный ствол и крона растут от 2 к 3 стадии`);
}
const treeCode = js.slice(js.indexOf('const TREE_BLOCKS ='), js.indexOf('function pruneDecor()'));
const treeTest = runInNewContext(`
  const T = { AIR:0, GRASS:1, LOG:5, BIRCH_LOG:14, PINE_LOG:15, SPRUCE_LOG:16, OAK_LEAVES:17, BIRCH_LEAVES:18, PINE_LEAVES:19, SPRUCE_LEAVES:20 };
  const W=24, H=24, tiles=new Uint8Array(W*W*H);
  const idx=(x,y,z)=>(y*W+z)*W+x, inWorld=(x,y,z)=>x>=0&&z>=0&&y>=0&&x<W&&z<W&&y<H;
  const tileAt=(x,y,z)=>inWorld(x,y,z)?tiles[idx(x,y,z)]:0;
  let voxelTrees=new Map(), treeBlockOwners=new Map(), decorByKey=new Map();
  const isTreeType=t=>['oak','birch','pine','spruce'].includes(t);
  let animalInTree=true;
  const decorAtCell=()=>null, cellOverlapsPlayer=()=>false, cellOverlapsMob=(x,y,z)=>animalInTree && x===10 && y===3 && z===10;
  ${treeCode}
  const d={x:10,z:10,gy:2,type:'birch',stage:1}; tiles[idx(10,2,10)]=T.GRASS;
  const blockedByMob=!materializeTree(d,2,true,true); animalInTree=false;
  const built=materializeTree(d,2,true,true), root=idx(10,3,10);
  const base=built && tiles[root]===T.BIRCH_LOG && treeBlockOwners.get(root)==='10,10';
  const tree=voxelTrees.get('10,10');
  const removed=treeCells(tree).find(p=>p.kind==='leaves'), removedId=idx(removed.x,removed.y,removed.z);
  forgetTreeBlock(removedId); tiles[removedId]=0;
  const extra=treeCells(tree,3).find(p=>tiles[idx(p.x,p.y,p.z)]===0 && idx(p.x,p.y,p.z)!==removedId);
  const obstacleId=idx(extra.x,extra.y,extra.z); tiles[obstacleId]=13;
  const blocked=!materializeTree(tree,3,true,true) && tiles[obstacleId]===13 && voxelTrees.get('10,10').stage===2;
  tiles[obstacleId]=0;
  const grew=materializeTree(tree,3,true,true) && tiles[removedId]===0 && voxelTrees.get('10,10').stage===3;
  const saved=Array.from(voxelTrees.values()); voxelTrees=new Map(); treeBlockOwners=new Map(); restoreVoxelTrees(saved);
  const restored=treeBlockOwners.get(root)==='10,10' && !treeBlockOwners.has(removedId);
  [blockedByMob,base,blocked,grew,restored];`, { treeShape });
ok(treeTest.every(Boolean), 'рост не затрагивает животных и постройки и сохраняет срубленные блоки');
for (const name of ['birch-log', 'birch-log-top', 'pine-log', 'pine-log-top', 'spruce-log', 'spruce-log-top', 'oak-leaves', 'birch-leaves', 'pine-leaves', 'spruce-leaves'])
  ok(pngSize(join(HERE, 'assets', name + '.png'))?.w === 16, `${name}: текстура 16×16`);
ok(js.includes('startVoxelTreeFall(ownerKey)') && js.includes('updateFallingVoxelTrees(dt)') && js.includes('voxelTrees: Array.from(voxelTrees.values())'), 'блочное дерево падает целиком и сохраняет рост');

const fallCode = js.slice(js.indexOf('const fallingVoxelTrees ='), js.indexOf('function startTreeFall(d)'));
const fakeThree = {
  BoxGeometry: class {}, MeshBasicMaterial: class {},
  Group: class { constructor(){this.children=[]; this.position={set(){}}; this.rotation={z:0}; this.scale={y:1};} add(child){this.children.push(child);} },
  Mesh: class { constructor(){this.position={set(){}};} },
};
const fallTest = runInNewContext(`
  const T = { AIR:0, GRASS:1, LOG:5, BIRCH_LOG:14, PINE_LOG:15, SPRUCE_LOG:16, OAK_LEAVES:17, BIRCH_LEAVES:18, PINE_LEAVES:19, SPRUCE_LEAVES:20 };
  const W=24,H=24,tiles=new Uint8Array(W*W*H), idx=(x,y,z)=>(y*W+z)*W+x;
  const inWorld=(x,y,z)=>x>=0&&z>=0&&y>=0&&x<W&&z<W&&y<H;
  const tileAt=(x,y,z)=>inWorld(x,y,z)?tiles[idx(x,y,z)]:0;
  let voxelTrees=new Map(),treeBlockOwners=new Map(),decorByKey=new Map();
  const isTreeType=t=>['oak','birch','pine','spruce'].includes(t), decorAtCell=()=>null, cellOverlapsPlayer=()=>false, cellOverlapsMob=()=>false;
  const scene={add(){},remove(){}}, images={}, blockTexName=()=>'', texFromImage=()=>null;
  const WORLD_W=24,WORLD_D=24,WORLD_H=24, player={pos:{x:10.5,z:8}}, groundTopAt=()=>3;
  const spawnBreakParticles=()=>{}, playBreak=()=>{};
  let dropped=[]; const spawnDrop=(t,x,y,z)=>dropped.push({t,x,y,z});
  ${treeCode}
  ${fallCode}
  refreshTreeChunks=()=>{};
  const d={x:10,z:10,gy:2,type:'birch',stage:1}; tiles[idx(10,2,10)]=T.GRASS; materializeTree(d,2,true,true);
  const tree=voxelTrees.get('10,10');
  const leaf=treeCells(tree).find(p=>p.kind==='leaves'), leafId=idx(leaf.x,leaf.y,leaf.z);
  forgetTreeBlock(leafId); tiles[leafId]=13;
  const fell=startVoxelTreeFall('10,10'); const fall = fallingVoxelTrees[0];
  const direction = fall.direction.x === 0 && fall.direction.z === 1;
  updateFallingVoxelTrees(.6); const stillVisible = fallingVoxelTrees.length === 1 && fall.group.rotation.z > 0 && fall.group.rotation.z < Math.PI/2;
  updateFallingVoxelTrees(1.1); const impacted = fall.impacted && fallingVoxelTrees.length === 1;
  updateFallingVoxelTrees(.7);
  [fell, direction, stillVisible, impacted, tiles[idx(10,3,10)]===0,tiles[leafId]===13,voxelTrees.size===0, dropped.filter(o=>o.t==='birch_log').length===5,dropped.some(o=>o.t==='birch'), dropped.some(o=>o.z>11)];`, {treeShape, treeFallPose, THREE: fakeThree});
ok(fallTest.every(Boolean), 'рубка основания валит дерево, выдаёт правильные брёвна и не трогает заменённые блоки');

const p0 = treeFallPose(.25), p1 = treeFallPose(.6), p2 = treeFallPose(1.1), impactPose = treeFallPose(1.7), restPose = treeFallPose(2.4);
ok(p0.angle < p1.angle && p1.angle < p2.angle && impactPose.impact && !impactPose.done && restPose.done, 'плавное ускорение, удар и пауза до исчезновения дерева');
const growSchedulingCode = js.slice(js.indexOf('let treeGrowCheckAt ='), js.indexOf('// Upgrade only pre-existing natural saplings'));
const prioritized = runInNewContext(`
  let player={pos:{x:0,z:0}}, decorByKey=new Map(), voxelTrees=new Map(), calls=[];
  const isTreeType=()=>true, materializeTree=(d,stage)=>{ calls.push([d.x,stage]); return true; };
  const Date={now:()=>20000};
  for (let i=0;i<1000;i++) decorByKey.set('far'+i,{x:200+i,z:200,type:'oak',stage:1,nextGrowAt:1});
  decorByKey.set('near',{x:5,z:0,type:'oak',stage:1,nextGrowAt:1});
  voxelTrees.set('grown',{x:6,z:0,type:'oak',stage:2,nextGrowAt:1});
  ${growSchedulingCode}
  growPlantedTrees(); calls;`);
ok(prioritized.length === 2 && prioritized[0][0] === 5 && prioritized[0][1] === 2 && prioritized[1][0] === 6 && prioritized[1][1] === 3, 'близкие деревья растут без ожидания тысяч далёких');
ok(js.includes("return y === d.gy + 1 ? d : null") && js.includes("d.variant + '-bottom'"), 'первую стадию видно как небольшой саженец в один блок');

const promoteCode = js.slice(js.indexOf('function promoteNearbyNaturalTrees('), js.indexOf('function saveWorld('));
const promoted = runInNewContext(`
  const player={pos:{x:0,z:0},yaw:0};
  let decorByKey=new Map([
    ['natural',{x:0,z:-10,type:'oak',stage:1}],
    ['planted',{x:1,z:-9,type:'birch',stage:1,planted:true}],
    ['behind',{x:0,z:10,type:'spruce',stage:1}]
  ]), voxelTrees=new Map(), converted=[];
  const isTreeType=()=>true, materializeTree=d=>{converted.push(d.type);return true;};
  ${promoteCode}
  promoteNearbyNaturalTrees(false); converted;`);
ok(promoted.length === 1 && promoted[0] === 'oak', 'в старом мире рядом показывается выросшее природное дерево, посаженное игроком не заменяется');

// Run the actual world generator at reduced dimensions, including spawn visibility.
let worldCode = js.slice(js.indexOf('const WORLD_W ='), js.indexOf('/* ------------------------------------------------------------ Three.js сцена */'));
worldCode = worldCode.replace('WORLD_W = 512, WORLD_H = 56, WORLD_D = 512', 'WORLD_W = 64, WORLD_H = 56, WORLD_D = 64');
const worldSmoke = runInNewContext(`
  const grassCandidates=new Map(); let grassClock=0, hotbarSlots=[],inventoryStacks=[],selectedSlot=0,tool=null;
  const player={pos:{x:32.5,y:27,z:32.5},yaw:.7};
  const respawn=()=>{player.pos.x=32.5; player.pos.z=32.5;};
  ${worldCode}
  const groundTopAt=(x,z,fromY)=>{for(let y=Math.min(WORLD_H-1,Math.floor(fromY));y>=0;y--) if(isSolid(x,y,z))return y+1;return 1;};
  const cellOverlapsPlayer=()=>false, cellOverlapsMob=()=>false;
  ${promoteCode}
  generateWorld(20261219);
  const fx=-Math.sin(player.yaw),fz=-Math.cos(player.yaw);
  let visible=0;
  for (const d of voxelTrees.values()) { const x=d.x+.5-player.pos.x,z=d.z+.5-player.pos.z,l=Math.hypot(x,z); if(l>=6&&l<=30&&(x*fx+z*fz)/l>.4)visible++; }
  [voxelTrees.size,visible];`, {treeShape, window:{}, document:{getElementById:()=>null}}, {timeout:30000});
ok(worldSmoke[0] > 0 && worldSmoke[1] >= 2, 'генерация создаёт взрослые деревья рядом перед игроком');

// Actual collision helpers in a tiny world with a canopy and an ordinary step.
const mobCode = js.slice(js.indexOf('function isLeafTile('), js.indexOf('function updateMobs('));
const mobChecks = runInNewContext(`
  const T={AIR:0,GRASS:1,LOG:5,OAK_LEAVES:17,BIRCH_LEAVES:18,PINE_LEAVES:19,SPRUCE_LEAVES:20}, WORLD_H=12;
  const blocks=new Map(), key=(x,y,z)=>x+','+y+','+z;
  for(let x=0;x<9;x++)for(let z=0;z<9;z++)blocks.set(key(x,1,z),T.GRASS);
  const tileAt=(x,y,z)=>blocks.get(key(x,y,z))||0;
  const inWorld=(x,y,z)=>x>=0&&x<9&&z>=0&&z<9&&y>=0&&y<WORLD_H;
  const isSolid=(x,y,z)=>!inWorld(x,y,z)||tileAt(x,y,z)!==0;
  const groundTopAt=(x,z,fromY)=>{for(let y=Math.min(WORLD_H-1,Math.floor(fromY));y>=0;y--)if(isSolid(x,y,z))return y+1;return 1;};
  const m={type:'cow',group:{position:{x:3.5,y:2,z:3.5}},grounded:true,vy:0}, mobs=[m];
  ${mobCode}
  blocks.set(key(3,6,3),T.OAK_LEAVES);
  advanceMobVertical(m,.1);
  const noTeleport=m.group.position.y===2 && m.grounded;
  blocks.set(key(4,2,3),T.OAK_LEAVES);
  const noLeafJump=!tryMobMove(m,4.5,3.5) && m.vy===0;
  blocks.set(key(4,2,3),T.LOG);
  const jumpStart=!tryMobMove(m,4.5,3.5) && m.vy===8.4;
  for(let i=0;i<6;i++) advanceMobVertical(m,.05);
  const step=tryMobMove(m,4.5,3.5);
  for(let i=0;i<16;i++) advanceMobVertical(m,.05);
  const landed=step && m.group.position.y===3 && m.grounded;
  m.group.position.x=3.5; m.group.position.y=7; m.group.position.z=3.5; m.grounded=true;
  const recovered=recoverMobFromLeaves(m) && m.group.position.y===2;
  const overlap=cellOverlapsMob(3,2,3) && !cellOverlapsMob(8,8,8);
  [noTeleport,noLeafJump,jumpStart,landed,recovered,overlap];`);
ok(mobChecks.every(Boolean), 'животные не прыгают на листву, не телепортируются на крону и могут преодолевать обычные ступеньки');

// Оставляем выбранные текстуры 16×16 и их превью доступными после регенерации.
for (const name of ['log', 'oak-leaves']) {
  const size = pngSize(join(HERE, 'assets', name + '.png'));
  ok(size && size.w === 16 && size.h === 16, `выбранная текстура ${name} остаётся 16×16`);
}
for (const name of ['oak-bark', 'oak-leaves'])
  ok(existsSync(join(HERE, 'texture-previews', name + '.png')), `превью выбранной текстуры ${name}`);
ok(genSource.includes('SELECTED_OAK_BARK_ROWS') && genSource.includes('SELECTED_OAK_LEAVES_ROWS'),
  'выбранные текстуры не теряются при повторной генерации');
for (const name of ['birch-log', 'birch-leaves']) {
  const size = pngSize(join(HERE, 'assets', name + '.png'));
  ok(size && size.w === 16 && size.h === 16, `выбранная текстура ${name} остаётся 16×16`);
}
for (const name of ['birch-bark', 'birch-leaves'])
  ok(existsSync(join(HERE, 'texture-previews', name + '.png')), `превью выбранной текстуры ${name}`);
ok(genSource.includes('SELECTED_BIRCH_BARK_ROWS') && genSource.includes('SELECTED_BIRCH_LEAVES_ROWS'),
  'выбранные текстуры берёзы не теряются при повторной генерации');

for (const name of ['pine-log', 'pine-leaves']) {
  const size = pngSize(join(HERE, 'assets', name + '.png'));
  ok(size && size.w === 16 && size.h === 16, `выбранная текстура ${name} остаётся 16×16`);
}
for (const name of ['pine-bark', 'pine-leaves'])
  ok(existsSync(join(HERE, 'texture-previews', name + '.png')), `превью выбранной текстуры ${name}`);
ok(genSource.includes('SELECTED_PINE_BARK_ROWS') && genSource.includes('SELECTED_PINE_LEAVES_ROWS'),
  'выбранные текстуры сосны не теряются при повторной генерации');

// У каждой породы — три 16×16 рисунка, выбранные по координатам блока.
const treeTextureNames = ['log', 'birch-log', 'pine-log', 'spruce-log', 'oak-leaves', 'birch-leaves', 'pine-leaves', 'spruce-leaves'];
for (const name of treeTextureNames) {
  const files = [name, name + '-2', name + '-3'].map(n => join(HERE, 'assets', n + '.png'));
  ok(files.every(p => existsSync(p) && pngSize(p).w === 16 && pngSize(p).h === 16), `варианты ${name} — 16×16`);
  ok(new Set(files.map(p => readFileSync(p).toString('base64'))).size === 3, `варианты ${name} различаются`);
}
const texFns = js.slice(js.indexOf('function treeTextureVariant('), js.indexOf('function buildChunk('));
const texTest = runInNewContext(`(() => { const T = {LOG:5,BIRCH_LOG:14,PINE_LOG:15,SPRUCE_LOG:16,OAK_LEAVES:17,BIRCH_LEAVES:18,PINE_LEAVES:19,SPRUCE_LEAVES:20}; ${texFns}; return [blockTexName(5, {kind:'side'}, 1),blockTexName(5,{kind:'side'},2),blockTexName(5,{kind:'top'},3),blockTexName(20,{kind:'top'},3)]; })()`);
ok(JSON.stringify(texTest) === JSON.stringify(['log','log','log-top','spruce-leaves']), 'оригинальные текстуры одинаковы на гранях блоков, торцы брёвен сохранены');

const minecraftTextures = {
  'log': 'log_oak', 'log-top': 'log_oak_top', 'oak-leaves': 'leaves_oak_opaque',
  'birch-log': 'log_birch', 'birch-log-top': 'log_birch_top', 'birch-leaves': 'leaves_birch_opaque',
  'spruce-log': 'log_spruce', 'spruce-log-top': 'log_spruce_top', 'spruce-leaves': 'leaves_spruce_opaque',
};
for (const [target, source] of Object.entries(minecraftTextures)) {
  const asset = readFileSync(join(HERE, 'assets', target + '.png'));
  const original = readFileSync(join(HERE, 'minecraft-textures', source + '.png'));
  ok(asset.equals(original), `оригинальная текстура ${target} сохранена без изменений`);
}
ok(js.includes('foliageTint') && genSource.includes('shutil.copyfile(HERE / "minecraft-textures"'), 'окраска листвы и сохранение оригинальных текстур при генерации');

process.exit(failed ? 1 : 0);
