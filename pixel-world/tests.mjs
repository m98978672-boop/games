import {pixelItemGeometry} from './pixel-item-geometry.mjs';
import {damageForHit} from './combat.mjs';
import {treeChunkVisibility} from './tree-visibility.mjs';
import {makeCorpse,corpseExpired,restoreCorpses,nearestCorpse,CORPSE_LIFETIME_MS} from './corpse-state.mjs';
import { validBuiltPhrase, phraseBuilderCoverage, PHRASE_COMBINATIONS } from './phrase-builder.mjs';
// Проверка «Пиксельного мира»: все картинки — 16x16, ёлочка — из трёх файлов,
// страница подключена к движку RatCore. Запуск: node pixel-world/tests.mjs
import { readFileSync, existsSync } from 'node:fs';
import { inflateSync } from 'node:zlib';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { runInNewContext } from 'node:vm';
import { treeShape, treeFallPose } from './tree-shapes.mjs';
import { advanceWater, visibleWaterLevel } from './water-simulation.mjs';
import { planBucketFlow } from './runoff.mjs';
import { coastalWaterCells } from './waterways.mjs';
import { StreamingWorld, terrainColumn, planChunkWindow, naturalDecorAt } from './streaming-world.mjs';
import { hybridIndex, createHybridTiles } from './hybrid-world.mjs';
import { advanceRiverFlow } from './river-flow.mjs';
import { createSaveStore } from './save-store.mjs';
import { estimateChunkGrowth } from './background-simulation.mjs';
import { loadSettings, storeSettings, sanitizeSettings, detectLanguage, LANGUAGES } from './preferences.mjs';
import { translate, LABELS, localizationCoverage } from './localization.mjs';
import { itemName, itemTranslationCoverage } from './item-localization.mjs';
import { uiCoverage, extraCoverage, uiText } from './ui-localization.mjs';
import { chatCoverage, chatAlertCoverage, chatText } from './chat-localization.mjs';
import { chatServerURL, validJoin } from './chat-client.mjs';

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
  'grass-top-1', 'grass-top-2', 'grass-top-3', 'sand', 'sand-2', 'sand-3',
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

// Generated turf edges match across all variants and after quarter turns.
function turfEdges(name) {
  const b=readFileSync(join(HERE,'assets',name+'.png')); let at=8, chunks=[];
  while(at<b.length) { const len=b.readUInt32BE(at), type=b.toString('ascii',at+4,at+8); if(type==='IDAT')chunks.push(b.subarray(at+8,at+8+len)); at+=len+12; }
  const raw=inflateSync(Buffer.concat(chunks)), rows=[];
  for(let y=0;y<16;y++) { if(raw[y*65]!==0) throw Error('unexpected PNG filter'); rows.push(Array.from({length:16},(_,x)=>raw.subarray(y*65+1+x*4,y*65+5+x*4).toString('hex'))); }
  return [rows[0],rows[15],rows.map(r=>r[0]),rows.map(r=>r[15])];
}
for(const zone of ['', 'cold-', 'warm-']) {
  const all=[1,2,3].flatMap(v=>turfEdges(zone+'grass-top-'+v));
  ok(all.every(e=>JSON.stringify(e)===JSON.stringify(all[0]) && JSON.stringify(e)===JSON.stringify([...e].reverse())), zone+'трава стыкуется во всех вариантах и поворотах');
}
const treeQueueCode=js.slice(js.indexOf('function refreshTreeChunks('),js.indexOf('function materializeTree('));
const queued=runInNewContext(`(()=>{const CHUNK=16,chunkMeshes=new Map([['0,0',{}]]),pendingTreeChunkRefresh=new Set();let builds=0;function buildChunk(){builds++} ${treeQueueCode} refreshTreeChunks([{x:1,z:1}],true);return [builds,pendingTreeChunkRefresh.has('0,0')];})()`);
ok(JSON.stringify(queued)===JSON.stringify([0,true]), 'рост дерева откладывает тяжёлую пересборку чанка');
ok(!js.slice(js.indexOf('function animate(now)'),js.indexOf('requestAnimationFrame(animate);',js.indexOf('function animate(now)')+50)).includes('updateHorizon()'), 'приблизительный дальний рельеф не пересекает ближние деревья');
ok(js.includes("d.type + '-sapling'") && js.includes('treeShape(d.type, stage,'),
  'саженец — спрайт, взрослое дерево — блоки');
ok(js.includes('GamesEngine.rng'), 'сид мира берётся из GamesEngine.rng');


// A resting drop must not accumulate downward velocity or tunnel through the floor.
const dropUpdateCode=js.slice(js.indexOf('function updateDrops('),js.indexOf('// Corpses are persisted'));
const dropFloorCheck=runInNewContext(`(()=>{
  class V { constructor(x=0,y=0,z=0){this.x=x;this.y=y;this.z=z} set(x,y,z){this.x=x;this.y=y;this.z=z;return this} subVectors(a,b){return this.set(a.x-b.x,a.y-b.y,a.z-b.z)} length(){return Math.hypot(this.x,this.y,this.z)} addScaledVector(v,n){this.x+=v.x*n;this.y+=v.y*n;this.z+=v.z*n;return this} }
  const dropChest=new V(),dropToPlayer=new V(),player={pos:new V(1000,0,1000)},scene={remove(){}},inventoryStacks=[];
  const groundTopAt=(x,z,y)=>y>=20?21:1, scheduleSave=()=>{},reconcileStacks=()=>{},refreshAfterPickup=()=>{},playPickup=()=>{};
  const d={type:'stone',createdAt:Date.now(),pickupDelay:60,age:0,phase:0,vel:new V(),mesh:{position:new V(0,21.18,0),rotation:{y:0}}},drops=[d];
  ${dropUpdateCode}
  for(let i=0;i<1000;i++)updateDrops(.1,0);
  const resting=Math.abs(d.mesh.position.y-21.18)<1e-8 && d.vel.y===0;
  d.mesh.position.y=30; d.vel.y=-150;updateDrops(.1,0);
  return [resting,Math.abs(d.mesh.position.y-21.18)<1e-8,d.vel.y===0];
})()`);
ok(dropFloorCheck.every(Boolean), 'предмет не проваливается сквозь блоки после долгого покоя и большого скачка кадра');

// Keep the chat focused; configuration and security notices remain in settings.
const settingsMarkup=html.slice(html.indexOf('<div id="settings-overlay"'),html.indexOf('<div id="communication-overlay"'));
const chatMarkup=html.slice(html.indexOf('<div id="communication-overlay"'),html.indexOf('<div id="corpse-overlay"'));
ok(settingsMarkup.includes('globalSecurity') && !chatMarkup.includes('id="chat-server"') && ['communication-messages','chat-text','communication-phrases','builder-send'].every(id=>chatMarkup.includes('id="'+id+'"')), 'в чате переписка, ввод и быстрые фразы; подключение и предупреждения в настройках');
ok(LANGUAGES.every(lang=>['settingsHint','globalInfo','globalSecurity'].every(key=>chatText(lang,key) && chatText(lang,key)!==key)), 'подсказки общего чата переведены на все языки');
const heldCode=js.slice(js.indexOf('function buildHand()'),js.indexOf('/* ------------------------------------------------------------ игрок */'));
const heldItems=runInNewContext(`(()=>{
 const vec=()=>({x:0,y:0,z:0,set(x,y,z){this.x=x;this.y=y;this.z=z},setScalar(n){this.x=this.y=this.z=n}});class Group{constructor(){this.position=vec();this.rotation=vec();this.scale=vec();this.children=[]}add(...x){this.children.push(...x);x.forEach(child=>child.parent=this)}traverse(f){f(this);this.children.forEach(f)}}
 class Mesh{constructor(g,m){this.geometry=g;this.material=m;this.position=vec();this.rotation=vec();this.scale=vec()}}
 class Material{constructor(props){Object.assign(this,props)}}
 const THREE={Group,Mesh,BoxGeometry:class{},PlaneGeometry:class{},MeshBasicMaterial:Material,DoubleSide:2},images=new Proxy({}, {get:()=>({})}),texFromImage=x=>x,makeHeldTool=()=>null,handGroup=new Group();let playerHand=null,handObjects={};
 ${heldCode}
 buildHand();return Object.fromEntries(Object.entries(handObjects).map(([key,obj])=>[key,{order:obj.renderOrder,visible:obj.visible,gripped:obj.parent?.parent===playerHand,armAngle:playerHand.rotation.z,fistOrder:playerHand.children[1].renderOrder,pos:obj.position,depth:(Array.isArray(obj.material)?obj.material:[obj.material]).every(m=>m.depthTest===false)}]));
})()`);
const itemDefCode=js.slice(js.indexOf('const ITEM_DEFS = ['),js.indexOf('function itemDef('));
const itemTypes=[...itemDefCode.matchAll(/type:\s*'([^']+)'/g)].map(m=>m[1]);
ok(itemTypes.length>20 && itemTypes.every(type=>heldItems[type] && heldItems[type].order===110 && heldItems[type].depth && heldItems[type].gripped && !heldItems[type].visible), 'все предметы закреплены на руке и скрыты до выбора');
{const pixels=new Uint8Array(16*16*4);pixels.set([255,100,0,255],0);const one=pixelItemGeometry(pixels);pixels.set([255,100,0,255],4);const two=pixelItemGeometry(pixels);ok(one.indices.length===36 && two.indices.length===60 && Math.max(...one.positions)>0 && Math.min(...one.positions)<0,'инструменты объёмные, внутренние грани соседних пикселей удалены');}
ok(heldItems.stick.armAngle > 0 && heldItems.stick.fistOrder > heldItems.stick.order && heldItems.stick.pos.x===.15 && heldItems.stick.pos.y===.21 && heldItems.sword.pos.x===0, 'рука идёт справа снизу, а рукояти палки и меча закрыты кистью');

const handPositionCode=js.slice(js.indexOf('  const viewHalfHeight = .8 * Math.tan('),js.indexOf('\n\n  // цель и подсказка'));
const placements=runInNewContext(`(()=>[.48,1,2.4].map(aspect=>{const camera={aspect,fov:75},swing=0,player={grounded:false},hSpeed=0,handGroup={scale:{setScalar(){}},position:{}}; ${handPositionCode};const half=.8*Math.tan(75*Math.PI/360);return [handGroup.position.x/(half*aspect),handGroup.position.y/half]}))()`);
ok(placements.every(([x,y])=>x>.4 && x<.8 && y<-.6) && placements[0][0]<placements[2][0], 'рука остаётся справа внизу и отодвинута от сенсорных кнопок в портретном режиме');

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

// Звук: локальные сэмплы и тихие синтезированные эффекты, кнопка и клавиша M
ok(js.includes('AudioContext') && js.includes('playBreak') && js.includes('playPlace') && js.includes('playStep'),
  'звуки ломания/установки/шагов воспроизводятся через WebAudio');
ok(html.includes('id="btn-sound"'), 'кнопка звука в шапке');
const soundFiles=['mobs_pig','mobs_cow','mobs_sheep','mobs_chicken.1','mobs_chicken.2','default_dig_choppy.1','default_dig_choppy.2','default_dig_choppy.3','default_gravel_dig.1','default_gravel_dig.2','default_gravel_dug.1','default_gravel_dug.2','default_sand_footstep.1','default_sand_footstep.2','default_dig_snappy'];
ok(soundFiles.every(name=>{const f=join(HERE,'assets','sounds',name+'.ogg');return existsSync(f)&&readFileSync(f).subarray(0,4).toString()==='OggS';}), 'локальные записи животных и материалов имеются и имеют формат Ogg');
ok(new Set(['sand','sand-2','sand-3'].map(n=>readFileSync(join(HERE,'assets',n+'.png')).toString('base64'))).size===3 && js.includes("v === 1 ? 'sand' : 'sand-' + v"), 'три разные фактуры песка выбираются по стабильной вариации блока');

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
ok(js.includes("uiText(settings.language,'day')") && js.includes("uiText(settings.language,'night')"),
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
const sample = Uint8Array.from({ length: 16 * 16 * 4 }, (_, i) => i < 520 ? 3 : (i % 13 === 0 ? 23 : i % 11 === 0 ? 22 : i % 7 === 0 ? 21 : 12));
const context = { WORLD_W: 16, WORLD_D: 16, WORLD_H: 4, T: { WORKBENCH: 11, CLAY: 13, SPRUCE_LEAVES: 20, WATER: 21, WET_SOIL: 22, ICE: 23, SNOW: 24 }, tiles: sample,
  Uint8Array, String, Error, btoa: value => Buffer.from(value, 'binary').toString('base64') };
runInNewContext(codec, context);
const encoded = context.encodeTilesRle();
const decoded = context.decodeTilesRle(Buffer.from(encoded, 'base64').toString('binary'));
ok(Buffer.from(decoded).equals(Buffer.from(sample)), 'сжатие и восстановление блоков, включая песок и глину');
let corruptRejected = false;
try { context.decodeTilesRle('\x00\x03'); } catch { corruptRejected = true; }
ok(corruptRejected, 'повреждённое сохранение отклоняется');
let unknownTileRejected = false;
try { context.decodeTilesRle(String.fromCharCode(1, 25)); } catch (err) { unknownTileRejected = err.message === 'Invalid world'; }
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
const growContext = { WORLD_H: 56, T: { AIR: 0, DIRT: 2, GRASS: 1 }, tiles: new Uint8Array([2]), inWorld: () => true,
  tileAt: (x,y,z) => y === 2 ? 0 : growContext.tiles[0], idx: () => 0, groundTopAt: () => 2 };
runInNewContext(growCode, growContext);
ok(growContext.growGrassAt(0, 1, 0) && growContext.tiles[0] === 1, 'открытая земля зарастает травой');
growContext.tiles[0] = 2; growContext.tileAt = () => 2;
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
{
 const newOak=treeShape('oak',3,false,3),oldOak=treeShape('oak',3,false,2);
 const layers=[...new Set(newOak.filter(p=>p.kind==='leaves').map(p=>p.y))].sort((a,b)=>a-b).map(y=>Math.max(...newOak.filter(p=>p.kind==='leaves'&&p.y===y).map(p=>Math.max(Math.abs(p.x),Math.abs(p.z)))));
 ok(JSON.stringify(layers)==='[2,3,2,1]' && JSON.stringify(newOak)!==JSON.stringify(oldOak), 'крона дуба имеет единый округлый силуэт, старая форма сохранена для миграции');
 const migration=runInNewContext(`(() => {
  const T={AIR:0,GRASS:1,LOG:5,BIRCH_LOG:14,PINE_LOG:15,SPRUCE_LOG:16,OAK_LEAVES:17,BIRCH_LEAVES:18,PINE_LEAVES:19,SPRUCE_LEAVES:20};
  const W=24,H=24,tiles=new Uint8Array(W*W*H),idx=(x,y,z)=>(y*W+z)*W+x,inWorld=(x,y,z)=>x>=0&&z>=0&&y>=0&&x<W&&z<W&&y<H,tileAt=(x,y,z)=>inWorld(x,y,z)?tiles[idx(x,y,z)]:0;
  let voxelTrees=new Map(),treeBlockOwners=new Map(),decorByKey=new Map();
  const isTreeType=t=>['oak','birch','pine','spruce'].includes(t),decorAtCell=()=>null,cellOverlapsPlayer=()=>false,cellOverlapsMob=()=>false;
  ${treeCode}
  const d={x:10,z:10,gy:2,type:'oak',stage:3,shapeVersion:2,missing:[]};tiles[idx(10,2,10)]=T.GRASS;
  for(const p of treeCells(d)){const id=idx(p.x,p.y,p.z);tiles[id]=p.tile;treeBlockOwners.set(id,'10,10');}voxelTrees.set('10,10',d);
  const damaged=treeCells(d).find(p=>p.kind==='leaves'&&treeCells(d,3,true).some(q=>q.x===p.x&&q.y===p.y&&q.z===p.z));
  const damageId=idx(damaged.x,damaged.y,damaged.z);forgetTreeBlock(damageId);tiles[damageId]=T.AIR;
  const newer=new Set(treeCells(d,3,true).map(p=>idx(p.x,p.y,p.z))),removedInNew=treeCells(d).find(p=>p.kind==='leaves'&&!newer.has(idx(p.x,p.y,p.z))),protectedId=idx(removedInNew.x,removedInNew.y,removedInNew.z);
  tiles[protectedId]=13;
  const guarded=treeCells(d,3,true).find(p=>p.kind==='leaves'&&idx(p.x,p.y,p.z)!==damageId),obstacle=idx(guarded.x,guarded.y,guarded.z);
  tiles[obstacle]=13;const blocked=!materializeTree(d,3,true,false)&&tiles[obstacle]===13&&voxelTrees.get('10,10').shapeVersion===2;
  tiles[obstacle]=T.OAK_LEAVES;const migrated=materializeTree(d,3,true,false)&&voxelTrees.get('10,10').shapeVersion===3&&tiles[damageId]===0&&tiles[protectedId]===13;
  const current=voxelTrees.get('10,10'),before=treeCells(current).map(p=>tiles[idx(p.x,p.y,p.z)]);voxelTrees=new Map();treeBlockOwners=new Map();restoreVoxelTrees([current]);
  const restored=treeCells(voxelTrees.get('10,10')).every((p,i)=>tiles[idx(p.x,p.y,p.z)]===before[i])&&!treeBlockOwners.has(damageId);
  return [blocked,migrated,restored];
 })()`,{treeShape});
 ok(migration.every(Boolean),'безопасное обновление старого дуба не удаляет постройки и сохраняет повреждённые блоки');
}
{
 const cells=[{x:-1,y:2,z:0},{x:0,y:2,z:0}],idx=(x,y,z)=>x+','+y+','+z;
 const hidden=treeChunkVisibility(cells,new Set(),idx,16,'-1,0',new Set(['-1,0']));
 const ready=treeChunkVisibility(cells,new Set(),idx,16,'-1,0',new Set(['-1,0','0,0']));
 const cut=treeChunkVisibility(cells,new Set(['0,2,0']),idx,16,'-1,0',new Set(['-1,0']));
 ok(!hidden.visible&&hidden.dependencies.has('0,0')&&ready.visible&&cut.visible, 'дерево на отрицательной границе ждёт соседний чанк, а удалённые игроком блоки не восстанавливаются');
}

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
  const WORLD_W=24,WORLD_D=24,WORLD_H=24,WORLD_LIMIT=1000000, player={pos:{x:10.5,z:8}}, groundTopAt=()=>3;
  const spawnBreakParticles=()=>{}, playBreak=()=>{}, queueRestoration=()=>{}, scheduleSave=()=>{};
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
ok(js.includes("return y === d.gy + 1 ? d : null") && js.includes("d.type + '-sapling'"), 'первую стадию видно как небольшой саженец в один блок');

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
  tiles[idx(-1,25,0)]=T.PLANKS;
  streamWorld.unload(-1,0);
  const outside=tileAt(-1,25,0)===T.PLANKS && inWorld(-1,25,0) && !isSolid(-1,WORLD_H,0);
  [voxelTrees.size,visible,outside];`, {treeShape, coastalWaterCells, hybridIndex, createHybridTiles, terrainColumn, createSaveStore, pendingCatchup:new Map(), resetHorizon:()=>{}, loadSettings, window:{}, document:{getElementById:()=>null}}, {timeout:30000});
ok(worldSmoke[0] > 0 && worldSmoke[1] >= 2, 'генерация создаёт взрослые деревья рядом перед игроком');
ok(worldSmoke[2], 'игровое хранилище доступно за границей старой карты и сохраняет изменение после выгрузки');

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
ok(JSON.stringify(texTest) === JSON.stringify(['log','log','log-top','spruce-leaves']), 'одинаковая текстура листвы и оригинальные торцы брёвен');

const leafVariants = runInNewContext(`(()=>{const T={OAK_LEAVES:17,BIRCH_LEAVES:18,PINE_LEAVES:19,SPRUCE_LEAVES:20}; ${texFns};return [17,18,19,20].map(t=>[1,2,3].map(v=>blockTexName(t,{kind:'top'},v)));})()`);
ok(leafVariants.every(row=>row.every(name=>name===row[0])), 'все блоки кроны одной породы используют одну исходную текстуру');
const audioSettingsCode=js.slice(js.indexOf('function applyAudioSettings()'),js.indexOf('let musicClock='));
const gains=runInNewContext(`(()=>{let audioCtx={}, masterGain={gain:{}}, musicGain={gain:{}},soundOn=true,settings={master:50,effects:40,music:30}; ${audioSettingsCode} applyAudioSettings();const active=[masterGain.gain.value,musicGain.gain.value];soundOn=false;applyAudioSettings();return [active,masterGain.gain.value,musicGain.gain.value]})()`);
ok(Math.abs(gains[0][0]-.27)<1e-9 && Math.abs(gains[0][1]-.099)<1e-9 && gains[1]===0 && gains[2]===0, 'усиленные звук и музыка учитывают настройки и отключение');

// Hits animate even when empty-handed, but damage must not pass through blocks.
const attackCode=js.slice(js.indexOf('function attackMob('),js.indexOf('function killMob('));
const attackChecks=runInNewContext(`(()=>{
 let now=1000,lastAttackAt=0,swingT=0,tool=null,wall=null,aim=null,impacts=0;
 const performance={now:()=>now},player={pos:{x:0,z:0}},mob={health:12,type:'pig',group:{position:{x:1,z:0}}};
 let markers=0; const aimMob=()=>aim,raycastVoxel=()=>wall,playSwing=()=>{},playImpact=()=>impacts++,playMobSound=()=>{},showHitMarker=()=>markers++,tryMobMove=()=>{},killMob=()=>{},flashMob=()=>{},damageForHit=(base)=>base;
 ${attackCode}
 const missed=!attackMob() && swingT===1 && impacts===0 && markers===0;
 now+=400;aim={mob,dist:3};wall={dist:1};const blocked=!attackMob() && mob.health===12 && markers===0;
 now+=400;wall=null;const hit=attackMob() && mob.health===11 && impacts===1 && markers===1;
 const cooldown=!attackMob() && mob.health===11;
 now+=400;tool='sword';const sword=attackMob() && mob.health===5;
 return [missed,blocked,hit,cooldown,sword];
})()`);
ok(attackChecks.every(Boolean), 'удар рукой и мечом: замах, урон, задержка и защита от удара сквозь блок');
ok(damageForHit(10,'head')===15 && damageForHit(10,'body')===10 && damageForHit(10,'head',{head:.4})===9 && damageForHit(10,'body',{head:.8})===10 && damageForHit(10,'leg',{legs:.4})===4.5, 'урон различается по частям тела и защита учитывается только в нужной зоне');

const minecraftTextures = {
  'log': 'log_oak', 'log-top': 'log_oak_top', 'oak-leaves': 'leaves_oak_opaque',
  'birch-log': 'log_birch', 'birch-log-top': 'log_birch_top', 'birch-leaves': 'leaves_birch_opaque',
  'spruce-log': 'log_spruce', 'spruce-log-top': 'log_spruce_top', 'spruce-leaves': 'leaves_spruce_opaque',
  'pine-log': 'log_spruce', 'pine-log-top': 'log_spruce_top', 'pine-leaves': 'leaves_spruce_opaque',
};
for (const [target, source] of Object.entries(minecraftTextures)) {
  const asset = readFileSync(join(HERE, 'assets', target + '.png'));
  const original = readFileSync(join(HERE, 'minecraft-textures', source + '.png'));
  ok(asset.equals(original), `оригинальная текстура ${target} сохранена без изменений`);
}
ok(js.includes("name.replace(/-[23]$/, '')") && genSource.includes('shutil.copyfile(HERE / "minecraft-textures"'), 'окраска листвы и сохранение оригинальных текстур при генерации');

// Пространственный поиск сохраняет прежнее расстояние между деревьями.
const siteCode = js.slice(js.indexOf('function treeSiteClear('), js.indexOf('function generateWorld('));
const siteCheck = runInNewContext(`(() => { ${siteCode} const t = new Set(['5,5']); return [treeSiteClear(t,5,8),treeSiteClear(t,5,9),treeSiteClear(t,7,7)]; })()`);
ok(JSON.stringify(siteCheck) === JSON.stringify([false,true,true]), 'проверка расстояния деревьев без перебора всех деревьев');
// Исполняем worker и сверяем RLE с исходными данными, включая серии длиннее 255.
const workerSource = readFileSync(join(HERE, 'save-worker.js'), 'utf8');
const workerSelf = {postMessage(value) { this.result = value; }};
runInNewContext(workerSource, {self: workerSelf, btoa: value => Buffer.from(value, 'binary').toString('base64')});
const workerTiles = Uint8Array.from([...new Array(300).fill(5), ...new Array(12).fill(0), 3, 2]);
workerSelf.onmessage({data: {tiles: workerTiles, state: {seed: 123}}});
const savedWorker = JSON.parse(workerSelf.result), packed = Buffer.from(savedWorker.tilesRleB64, 'base64');
const expanded = [];
for (let i = 0; i < packed.length; i += 2) for (let j = 0; j < packed[i]; j++) expanded.push(packed[i + 1]);
ok(savedWorker.seed === 123 && Buffer.from(expanded).equals(Buffer.from(workerTiles)), 'фоновое сохранение корректно кодирует блоки');
ok(js.includes('rebuildDecorAt([d, ...removeDecor.values()])') && js.includes('rebuildDecorChunk(cx, cz)'), 'декор при росте перестраивается только в затронутых чанках');

for (const kind of ['oak','birch','pine','spruce']) {
  const path = join(HERE, 'assets', kind + '-sapling.png');
  ok(existsSync(path) && pngSize(path).w === 16 && pngSize(path).h === 16, `саженец ${kind} — отдельный спрайт 16×16`);
}
for (const kind of ['pine','spruce']) {
  const leaves = treeShape(kind,3).filter(p => p.kind === 'leaves');
  const radii = [...new Set(leaves.map(p => p.y))].sort((a,b)=>a-b).map(y => Math.max(...leaves.filter(p=>p.y===y).map(p=>Math.max(Math.abs(p.x),Math.abs(p.z)))));
  ok(radii.every((v,i)=>i===0||v<=radii[i-1]), `${kind}: единая сужающаяся крона`);
}
ok(js.includes("was === TREE_BLOCKS[owner.type].log") && !js.includes("y === owner.gy + 1 && was === TREE_BLOCKS[owner.type].log"), 'рубка любого блока природного ствола запускает падение');
const regenCode = js.slice(js.indexOf('function queueRestoration('), js.indexOf('/* ------------------------------------------------------------ мобы:'));
const regenResult = runInNewContext(`(() => {
 let restorationJobs=[], saved=0, dirty=0;
 const T={AIR:0,GRASS:1,DIRT:2,COAL:8}, WORLD_H=8, tiles=new Uint8Array(512);
 const idx=(x,y,z)=>(y*8+z)*8+x, tileAt=(x,y,z)=>tiles[idx(x,y,z)], inWorld=(x,y,z)=>x>=0&&z>=0&&x<8&&z<8&&y>=0&&y<8;
 const cellOverlapsPlayer=()=>false,cellOverlapsMob=()=>false,decorAtCell=()=>null,markBlockDirty=()=>dirty++,scheduleSave=()=>saved++;
 const decorByKey=new Map(), rebuildDecorAt=()=>{},isTreeType=t=>t==='oak',groundTopAt=()=>2;
 ${regenCode}
 tiles[idx(3,1,3)]=T.GRASS;
 queueRestoration({kind:'block',x:2,y:2,z:2,tile:T.COAL}, -1);
 queueRestoration({kind:'seed',x:3,y:1,z:3,type:'oak'}, -1);
 updateRestoration();
 return [tiles[idx(2,2,2)]===T.COAL,decorByKey.get('3,3')?.type==='oak',restorationJobs.length===0,dirty===1,saved===1];
})()`);
ok(regenResult.every(Boolean), 'восстановление руды и прорастание семян выполняются и сохраняются');

const lakeCode = js.slice(js.indexOf('function createNaturalLakes('), js.indexOf('function generateWorld('));
const lakeResult = runInNewContext(`(() => {
  const WORLD_W=64,WORLD_D=64,WORLD_H=56, T={AIR:0,DIRT:2,GRASS:1,SAND:12,CLAY:13,WATER:21,WET_SOIL:22,ICE:23};
  const idx=(x,y,z)=>(y*WORLD_D+z)*WORLD_W+x, tiles=new Uint8Array(WORLD_W*WORLD_D*WORLD_H);
  const tileAt=(x,y,z)=>tiles[idx(x,y,z)];
  const heights=new Int32Array(WORLD_W*WORLD_D).fill(26);
  for(let z=0;z<WORLD_D;z++)for(let x=0;x<WORLD_W;x++){tiles[idx(x,25,z)]=T.DIRT;tiles[idx(x,26,z)]=T.GRASS;}
  let lakes=[], waterLevels=new Map(), dayTime=.5, saves=0, builds=0, blocked=null;
  const climate={elapsed:0,precip:false,untilChange:45}, scheduleSave=()=>saves++, refreshTreeChunks=c=>builds+=c.length, queueWaterChunks=refreshTreeChunks;
  const cellOverlapsPlayer=(x,y,z)=>blocked===x+','+y+','+z, cellOverlapsMob=()=>false, decorAtCell=()=>null;
  ${lakeCode}
  let n=0; const random=()=> ((++n * 7919) % 10007)/10007;
  createNaturalLakes(random, heights);
  const lake=lakes[0], c=lake.cells[0];
  const initial=lakes.length>0 && tileAt(c.x,c.y,c.z)===T.WATER && lake.level===.7;
  for(let i=0;i<40;i++) updateLakes(2);
  const neutral=tileAt(c.x,c.y,c.z)===T.WATER && lake.level===.7;
  climate.elapsed=450; dayTime=0; blocked=c.x+','+c.y+','+c.z;
  for(let i=0;i<10;i++) updateLakes(2);
  const froze=lake.cells.some(q=>tileAt(q.x,q.y,q.z)===T.ICE) && tileAt(c.x,c.y,c.z)===T.WATER;
  blocked=null; for(let i=0;i<10;i++) updateLakes(2);
  const freezeAll=lake.cells.every(q=>tileAt(q.x,q.y,q.z)===T.ICE);
  climate.elapsed=0; dayTime=.5; for(let i=0;i<10;i++) updateLakes(2);
  const thawed=lake.cells.every(q=>tileAt(q.x,q.y,q.z)===T.WATER);
  climate.elapsed=150; for(let i=0;i<1100;i++) updateLakes(2);
  const dried=lake.dried && lake.cells.every(q=>tileAt(q.x,q.y,q.z)===T.AIR);
  const wet=lake.cells.every(q=>tileAt(q.x,q.y-1,q.z)!==T.WET_SOIL);
  const occupied=lake.cells[1]; tiles[idx(occupied.x,occupied.y,occupied.z)]=T.DIRT;
  climate.precip=true; for(let i=0;i<80;i++) updateLakes(2);
  const protectedCell=tileAt(occupied.x,occupied.y,occupied.z)===T.DIRT;
  const levels=lake.cells.filter(q=>tileAt(q.x,q.y,q.z)===T.WATER).map(q=>waterLevels.get(idx(q.x,q.y,q.z)));
  const uniform=levels.length>0 && levels.every(v=>v===levels[0]) && levels[0]>0 && levels[0]<1;
  const beforeSnow=lake.snow; climate.elapsed=450; dayTime=0; for(let i=0;i<10;i++) updateLakes(2);
  const snowAccumulated=lake.snow>beforeSnow;
  const oldSnow=lake.snow, oldLevel=lake.level; climate.elapsed=0; dayTime=.5; climate.precip=false;
  for(let i=0;i<10;i++) updateLakes(2);
  const melt=lake.snow<oldSnow && lake.level>oldLevel;
  return [initial,neutral,froze,freezeAll,thawed,dried,wet,protectedCell,uniform,snowAccumulated,melt,saves>0,builds>0];
})()`, {advanceWater, visibleWaterLevel});
ok(lakeResult.every(Boolean), 'одинаковый дробный уровень, дождь, испарение, лёд и тающий снег для озера');
const bodyLake=advanceWater({kind:'lake',level:.5,snow:0},200,15,true);
const bodySea=advanceWater({kind:'sea',level:.5,snow:0},200,15,true);
ok(Math.abs(bodySea.level-.6)<1e-9 && bodyLake.level>bodySea.level && visibleWaterLevel(.56)===.6, 'море поднимается медленнее и уровень виден с точностью 0.1');
const snowed=advanceWater({kind:'lake',level:.3,snow:0},30,-3,true);
const melted=advanceWater({kind:'lake',...snowed},30,8,false);
ok(snowed.snow>0 && Math.abs(melted.level-snowed.level-snowed.snow)<1e-9 && melted.snow<1e-9, 'снег при оттепели превращается в воду');
const full=advanceWater({kind:'lake',level:.99,snow:0},30,10,true);
ok(full.level===1 && full.overflow>0, 'модель явно учитывает превышение объёма текущей чаши');
ok(js.includes('waterLevels.get(idx(x,y,z))') && js.includes('level: Number.isFinite(l.level)') && js.includes('snow: Number.isFinite(l.snow)'), 'дробный уровень используется геометрией и сохраняется вместе со снегом');
for (const n of ['water','wet-soil','ice']) {
  const p=join(HERE,'assets',n+'.png');
  ok(existsSync(p) && pngSize(p).w===16 && pngSize(p).h===16, `${n}: текстура 16×16`);
}
ok(js.includes('lakes, dayTime, climate') && js.includes('data.lakes') && js.includes('value > T.SNOW'), 'климат, озёра и новые блоки сохраняются вместе со старыми мирами');
const climateCode = js.slice(js.indexOf('function biomeAt('), js.indexOf('function rainCanReach('));
const climateResult = runInNewContext(`(() => {
 const WORLD_W=512, WORLD_D=512, seed=42; let climate={elapsed:0,precip:false,untilChange:1}, dayTime=.5, saves=0;
 const scheduleSave=()=>saves++;
 ${climateCode}
 const neutral=worldTemperature(); updateClimate(2);
 return [neutral>0 && neutral<25, climate.elapsed===2, climate.precip, climate.untilChange>0, saves===1];
})()`, {Math: Object.assign(Object.create(Math),{random:()=>0})});
ok(climateResult.every(Boolean), 'температура и смена осадков обновляются и сохраняются');

// Bucket runoff: nearest reachable slope, wall avoidance, radius and finite volume.
const terrain = (x,y,z) => Math.abs(x)>12 || Math.abs(z)>12 ? null : {y: x===3 && z===0 ? 4 : 5};
const slopePlan = planBucketFlow({x:0,y:5,z:0},9,terrain);
ok(slopePlan.hasSlope && slopePlan.cells.some(c=>c.x===3&&c.z===0&&c.y===4) && slopePlan.cells.length<=10 && slopePlan.cells.every(c=>Math.abs(c.x)+Math.abs(c.z)<=9), 'ведро ищет ближайший склон и остаётся в радиусе 9');
const wallPlan=planBucketFlow({x:0,y:5,z:0},9,(x,y,z)=> x===1 && z===0 ? null : terrain(x,y,z));
ok(wallPlan.hasSlope && !wallPlan.cells.some(c=>c.x===1&&c.z===0), 'сток обходит стены');
const flatPlan=planBucketFlow({x:0,y:5,z:0},9,(x,y,z)=> ({y:5}));
ok(!flatPlan.hasSlope && flatPlan.cells.length===10 && Math.abs(flatPlan.cells.length*(1/flatPlan.cells.length)-1)<1e-9, 'ведро на ровной поверхности сохраняет объём и не ищет склон дальше 9');
const farPlan=planBucketFlow({x:0,y:5,z:0},9,(x,y,z)=>({y:x===10 && z===0 ? 4 : 5}));
ok(!farPlan.hasSlope, 'склон дальше девяти блоков не используется');
const puddleEarly=advanceWater({kind:'puddle',level:.5,snow:0,drySeconds:119},20,30,false);
const puddleLate=advanceWater({kind:'puddle',level:.5,snow:0,drySeconds:121},20,30,false);
const puddleRain=advanceWater({kind:'puddle',level:.5,snow:0,drySeconds:200},20,30,true);
ok(puddleEarly.level===.5 && puddleLate.level<.5 && puddleRain.level>.5, 'природные лужи сохнут в жару только после долгой засухи, дождь их пополняет');
const bucketCode=js.slice(js.indexOf('function waterBodyAt('),js.indexOf('function doPlace()'));
const bucketResult=runInNewContext(`(() => {
  const T={AIR:0,GRASS:1,DIRT:2,STONE:3,WATER:21}, WORLD_W=32,WORLD_D=32,WORLD_H=16;
  const idx=(x,y,z)=>(y*WORLD_D+z)*WORLD_W+x, tiles=new Uint8Array(WORLD_W*WORLD_D*WORLD_H);
  const inWorld=(x,y,z)=>x>=0&&z>=0&&y>=0&&x<WORLD_W&&z<WORLD_D&&y<WORLD_H;
  const tileAt=(x,y,z)=>inWorld(x,y,z)?tiles[idx(x,y,z)]:0;
  for(let x=0;x<32;x++)for(let z=0;z<32;z++)tiles[idx(x,1,z)]=T.GRASS;
  let lakes=[], inv={bucket:0,water_bucket:1}, tool='water_bucket', sync=0;
  const groundTopAt=()=>2,decorAtCell=()=>null,updateInventoryUI=()=>{},playPlace=()=>{},scheduleSave=()=>{},toast=()=>{};
  const updateLakes=()=>{sync++; for(const l of lakes)for(const c of l.cells)tiles[idx(c.x,c.y,c.z)]=l.level>0?T.WATER:T.AIR;};
  ${bucketCode}
  const poured=useBucket({type:'block',tile:T.GRASS,cell:[16,1,16],normal:[0,1,0]});
  const spill=lakes[0], volume=spill.level*spill.cells.length, state=inv.bucket===1&&inv.water_bucket===0;
  tool='bucket'; const c=spill.cells[0];
  const scooped=useBucket({type:'block',tile:T.WATER,cell:[c.x,c.y,c.z]});
  return [poured, state, Math.abs(volume-1)<1e-8, scooped, inv.bucket===0,inv.water_bucket===1,spill.level===0,sync===2];
})()`,{planBucketFlow});
ok(bucketResult.every(Boolean), 'ведро выливает и набирает воду без потери объёма');
const spillResult=runInNewContext(`(() => {
 const WORLD_W=16,WORLD_D=16,WORLD_H=8,DAY_LENGTH=200;
 const T={AIR:0,DIRT:2,GRASS:1,SAND:12,CLAY:13,STONE:3,WATER:21,WET_SOIL:22,ICE:23};
 const idx=(x,y,z)=>(y*WORLD_D+z)*WORLD_W+x, tiles=new Uint8Array(WORLD_W*WORLD_D*WORLD_H);
 const tileAt=(x,y,z)=>tiles[idx(x,y,z)]; tiles[idx(3,1,3)]=T.DIRT; tiles[idx(3,2,3)]=T.WATER;
 let lakes=[{kind:'spill',cells:[{x:3,y:2,z:3}],level:1,snow:0,spillAge:0}], waterLevels=new Map([[idx(3,2,3),1]]),dayTime=.5;
 const climate={elapsed:0,precip:false,untilChange:45},scheduleSave=()=>{},refreshTreeChunks=()=>{},queueWaterChunks=refreshTreeChunks,cellOverlapsPlayer=()=>false,cellOverlapsMob=()=>false,decorAtCell=()=>null;
 ${lakeCode}
 for(let i=0;i<99;i++)updateLakes(2);
 const before=tileAt(3,2,3)===T.WATER;
 updateLakes(2);
 return [before,tileAt(3,2,3)===T.AIR,lakes.length===0];
})()`,{advanceWater,visibleWaterLevel});
ok(spillResult.every(Boolean), 'вода из ведра без приёма водоёмом высыхает за игровой день');
const shorelineCode=js.slice(js.indexOf('function shorelinePositions('),js.indexOf('function generateWorld('));
const shore=runInNewContext(`(() => {const WORLD_W=32,WORLD_D=32; ${shorelineCode} const s=shorelinePositions([{cells:[{x:10,z:10}]}]);return [s.has('10,10'),s.has('14,10'),!s.has('15,10')];})()`);
ok(shore.every(Boolean) && js.includes('const tuftChance = nearWater'), 'растительность при генерации гуще вблизи водоёмов');
ok(js.includes("id: 'bucket'") && js.includes('useBucket(hit)') && pngSize(join(HERE,'assets/bucket.png')).w===16 && pngSize(join(HERE,'assets/water-bucket.png')).w===16, 'ведро крафтится и доступно в инвентаре');

// Real bucket action and real lake updater together, including a stone floor.
const bucketIntegration=runInNewContext(`(() => {
 const WORLD_W=32,WORLD_D=32,WORLD_H=16,DAY_LENGTH=200;
 const T={AIR:0,GRASS:1,DIRT:2,STONE:3,SAND:12,CLAY:13,WATER:21,WET_SOIL:22,ICE:23};
 const idx=(x,y,z)=>(y*WORLD_D+z)*WORLD_W+x,tiles=new Uint8Array(WORLD_W*WORLD_D*WORLD_H);
 const inWorld=(x,y,z)=>x>=0&&z>=0&&y>=0&&x<WORLD_W&&z<WORLD_D&&y<WORLD_H;
 const tileAt=(x,y,z)=>inWorld(x,y,z)?tiles[idx(x,y,z)]:0;
 const isSolid=(x,y,z)=>tileAt(x,y,z)!==T.AIR && tileAt(x,y,z)!==T.WATER;
 for(let z=0;z<32;z++)for(let x=0;x<32;x++)tiles[idx(x,1,z)]=T.STONE;
 let lakes=[],waterLevels=new Map(),dayTime=.5,inv={bucket:0,water_bucket:1},tool='water_bucket';
 const climate={elapsed:0,precip:false,untilChange:45},scheduleSave=()=>{},refreshTreeChunks=()=>{},queueWaterChunks=refreshTreeChunks,cellOverlapsPlayer=()=>false,cellOverlapsMob=()=>false,decorAtCell=()=>null;
 const groundTopAt=()=>2,updateInventoryUI=()=>{},playPlace=()=>{},toast=()=>{};
 ${lakeCode}
 ${bucketCode}
 const poured=useBucket({type:'block',tile:T.STONE,cell:[16,1,16],normal:[0,1,0]});
 const cells=lakes[0].cells, created=cells.length===10 && cells.every(c=>tileAt(c.x,c.y,c.z)===T.WATER);
 for(let i=0;i<99;i++)updateLakes(2);
 const present=cells.every(c=>tileAt(c.x,c.y,c.z)===T.WATER);
 updateLakes(2);
 const gone=cells.every(c=>tileAt(c.x,c.y,c.z)===T.AIR) && lakes.length===0;
 return [poured,created,present,gone,inv.bucket===1 && inv.water_bucket===0];
})()`,{planBucketFlow,advanceWater,visibleWaterLevel});
ok(bucketIntegration.every(Boolean), 'ведро создаёт воду на камне и она действительно исчезает через день');

const downhillIntegration=runInNewContext(`(() => {
 const WORLD_W=32,WORLD_D=32,WORLD_H=16,DAY_LENGTH=200;
 const T={AIR:0,GRASS:1,DIRT:2,STONE:3,SAND:12,CLAY:13,WATER:21,WET_SOIL:22,ICE:23};
 const idx=(x,y,z)=>(y*WORLD_D+z)*WORLD_W+x,tiles=new Uint8Array(WORLD_W*WORLD_D*WORLD_H);
 const inWorld=(x,y,z)=>x>=0&&z>=0&&y>=0&&x<WORLD_W&&z<WORLD_D&&y<WORLD_H;
 const tileAt=(x,y,z)=>inWorld(x,y,z)?tiles[idx(x,y,z)]:0;
 const isSolid=(x,y,z)=>tileAt(x,y,z)!==T.AIR && tileAt(x,y,z)!==T.WATER;
 for(let z=0;z<32;z++)for(let x=0;x<32;x++){const top=x<7?2:x<10?1:0;for(let y=0;y<=top;y++)tiles[idx(x,y,z)]=T.STONE;}
 let lakes=[],waterLevels=new Map(),dayTime=.5,inv={bucket:0,water_bucket:1},tool='water_bucket';
 const climate={elapsed:0,precip:false,untilChange:45},scheduleSave=()=>{},refreshTreeChunks=()=>{},queueWaterChunks=refreshTreeChunks,cellOverlapsPlayer=()=>false,cellOverlapsMob=()=>false,decorAtCell=()=>null;
 const groundTopAt=(x,z,fromY)=>{for(let y=Math.min(fromY,WORLD_H-1);y>=0;y--)if(isSolid(x,y,z))return y+1;return 1;};
 const updateInventoryUI=()=>{},playPlace=()=>{},toast=()=>{};
 ${lakeCode}
 ${bucketCode}
 const poured=useBucket({type:'block',tile:T.STONE,cell:[5,2,16],normal:[0,1,0]});
 const spill=lakes[0], first=Math.min(...spill.cells.map(c=>c.y));
 updateRunoff(10);
 const second=Math.min(...spill.cells.map(c=>c.y));
 const flows=spill.flowing && second<first && Math.abs(spill.level*spill.cells.length-1)<1e-9;
 updateRunoff(10); const stopped=!spill.flowing;
 for(let i=0;i<100;i++)updateLakes(2);
 return [poured,first===2,second===1,flows,stopped,lakes.length===0];
})()`,{planBucketFlow,advanceWater,visibleWaterLevel});
ok(downhillIntegration.every(Boolean), 'вылитая вода продолжает стекать вниз, сохраняет объём и высыхает после остановки');

const regionCode = js.slice(js.indexOf('function biomeAt('), js.indexOf('function rainCanReach('));
const regionResult = runInNewContext(`(() => {
 const WORLD_W=512,WORLD_D=512,seed=42;
 let climate={elapsed:0,precip:false,untilChange:45,event:0},dayTime=.5;
 const scheduleSave=()=>{};
 ${regionCode}
 const zones=[biomeAt(128,10),biomeAt(128,256),biomeAt(128,500)];
 const cold=worldTemperature(128,10), middle=worldTemperature(128,256), warm=worldTemperature(128,500);
 const noRain=!localPrecipitation(128,256); climate.precip=true;
 let wet=0,dry=0; for(let e=0;e<100;e++){climate.event=e; if(localPrecipitation(128,256))wet++;else dry++;}
 const stable=localPrecipitation(128,256)===localPrecipitation(128,256);
 return [zones.join(',')==='cold,temperate,warm',cold<middle && middle<warm,noRain,wet>0,dry>0,stable];
})()`);
ok(regionResult.every(Boolean), 'холодная, умеренная и тёплая зоны имеют разную температуру и локальные осадки');
const shallowDry=advanceWater({kind:'puddle',level:.8,snow:0,drySeconds:200},100,30,false);
const lakeDry=advanceWater({kind:'lake',level:.8,snow:0,drySeconds:200},100,30,false);
ok(shallowDry.level < lakeDry.level && lakeDry.level < .8, 'озеро тоже испаряется в жару, но медленнее лужи');
for (const zone of ['cold','warm']) for (const face of ['top','block']) for (const v of [1,2,3]) {
 const p=join(HERE,'assets',`${zone}-grass-${face}-${v}.png`);
 ok(existsSync(p) && pngSize(p).w===16 && pngSize(p).h===16, `${zone}: текстура ${face} ${v} — 16×16`);
}
const biomeTextureCode=js.slice(js.indexOf('function treeTextureVariant('),js.indexOf('function buildChunk('));
const biomeTextureTest=runInNewContext(`(() => {const T={GRASS:1}; ${biomeTextureCode} return [blockTexName(1,{kind:'top'},2,'cold'),blockTexName(1,{kind:'side'},1,'warm'),blockTexName(1,{kind:'bottom'},3,'cold')];})()`);
ok(JSON.stringify(biomeTextureTest)===JSON.stringify(['cold-grass-top-2','warm-grass-block-1','dirt-block-3']), 'чанки выбирают фактуру по климатической зоне и сохраняют землю снизу');


// The generated coastline is one four-connected body and fits the save loader.
{
  const cells = coastalWaterCells(512,512);
  const remaining = new Set(cells.map(c => c.x + ',' + c.z));
  const queue = [cells[0]]; remaining.delete(cells[0].x + ',' + cells[0].z);
  for (let i=0; i<queue.length; i++) {
    const {x,z}=queue[i];
    for (const [dx,dz] of [[1,0],[-1,0],[0,1],[0,-1]]) {
      const key=(x+dx)+','+(z+dz);
      if (remaining.delete(key)) queue.push({x:x+dx,z:z+dz});
    }
  }
  ok(remaining.size === 0 && cells.length > 10000 && cells.length <= 25000, 'река соединена с морем и целиком помещается в сохранение');
  ok(cells.some(c => c.x < 400) && cells.some(c => c.x > 500), 'море и речное русло проходят через карту');
}

// Exercise actual overflow routing with a wall, an opening, and a lower surface.
const overflowIntegration=runInNewContext(`(() => {
 const WORLD_W=16,WORLD_D=16,WORLD_H=12,DAY_LENGTH=200;
 const T={AIR:0,GRASS:1,DIRT:2,STONE:3,SAND:12,CLAY:13,WATER:21,WET_SOIL:22,ICE:23};
 const idx=(x,y,z)=>(y*WORLD_D+z)*WORLD_W+x, tiles=new Uint8Array(WORLD_W*WORLD_D*WORLD_H);
 const inWorld=(x,y,z)=>x>=0&&z>=0&&y>=0&&x<WORLD_W&&z<WORLD_D&&y<WORLD_H;
 const tileAt=(x,y,z)=>inWorld(x,y,z)?tiles[idx(x,y,z)]:0;
 const isSolid=(x,y,z)=>tileAt(x,y,z)!==T.AIR && tileAt(x,y,z)!==T.WATER;
 const groundTopAt=(x,z,fromY)=>{for(let y=fromY;y>=0;y--)if(isSolid(x,y,z))return y+1;return 1;};
 for(let z=0;z<16;z++)for(let x=0;x<16;x++)tiles[idx(x,1,z)]=T.DIRT;
 tiles[idx(8,2,8)]=T.DIRT; tiles[idx(8,3,8)]=T.WATER;
 for(const [x,z] of [[7,8],[9,8],[8,7],[8,9]])tiles[idx(x,3,z)]=T.STONE;
 let lakes=[{kind:'lake',cells:[{x:8,y:3,z:8}],level:1,snow:0,overflowVolume:1.5}],waterLevels=new Map(),dayTime=.5;
 const climate={elapsed:0,precip:false,untilChange:45},scheduleSave=()=>{},refreshTreeChunks=()=>{},queueWaterChunks=()=>{},cellOverlapsPlayer=()=>false,cellOverlapsMob=()=>false,decorAtCell=()=>null;
 ${lakeCode}
 ${bucketCode}
 climate.precip=true; updateLakes(2); climate.precip=false;
 const accumulated=lakes[0].overflowVolume>1.5, total=lakes[0].overflowVolume;
 updateNaturalOverflow(10);
 const blocked=lakes.length===1 && lakes[0].overflowVolume===total;
 tiles[idx(9,3,8)]=T.AIR;
 updateNaturalOverflow(10);
 const out=lakes[1], conservation=out && Math.abs(out.level + lakes[0].overflowVolume - total)<1e-9;
 const flowed=out && out.kind==='puddle' && out.naturalRunoff && out.cells[0].y===2 && tileAt(9,2,8)===T.WATER;
 const persisted=JSON.parse(JSON.stringify(lakes))[0].overflowVolume===lakes[0].overflowVolume;
 return [accumulated,blocked,conservation,flowed,persisted];
})()`,{advanceWater,visibleWaterLevel,planBucketFlow});
ok(overflowIntegration.every(Boolean), 'природный перелив удерживается стеной, выходит на склон и сохраняет объём');

// Chunk generation is order-independent, supports negative coordinates and
// reapplies edits after unloading and restoring a saved snapshot.
{
 const T={AIR:0,GRASS:1,DIRT:2,STONE:3,BEDROCK:4,SAND:12,COAL:8,IRON:9,WATER:21};
 const a=new StreamingWorld(712,T), b=new StreamingWorld(712,T);
 const left=a.chunk(-1,0).slice(), right=a.chunk(0,0).slice();
 const rightOther=b.chunk(0,0), leftOther=b.chunk(-1,0);
 ok(left.every((v,i)=>v===leftOther[i]) && right.every((v,i)=>v===rightOther[i]), 'генерация чанков не зависит от порядка и работает при отрицательных координатах');
 const original=a.get(-1,25,0); a.set(-1,25,0,6); a.unload(-1,0);
 const restoredAfterUnload=a.get(-1,25,0)===6;
 const saved=JSON.parse(JSON.stringify(a.snapshot())), c=new StreamingWorld(712,T); c.restore(saved);
 ok(restoredAfterUnload && c.get(-1,25,0)===6 && b.get(-1,25,0)===original, 'изменённый блок сохраняется после выгрузки и загрузки чанка');
 const different=new StreamingWorld(713,T);
 ok(JSON.stringify(terrainColumn(712,-16,35))===JSON.stringify(terrainColumn(712,-16,35)) &&
    Array.from({length:64},(_,i)=>terrainColumn(712,i*73,50).height).some((h,i)=>h!==terrainColumn(713,i*73,50).height), 'ландшафт воспроизводим и зависит от сида');
 ok(!a.set(0,-1,0,4) && !a.set(0,56,0,4) && a.get(0,-1,0)===T.BEDROCK && a.get(0,56,0)===T.AIR, 'вертикальные границы чанкового мира соблюдаются');
}

{
 const p=planChunkWindow(-2,3,1,['-2,3','100,100']);
 ok(p.load.length===8 && p.unload.length===1 && p.unload[0]==='100,100' && p.load[0].distance===1, 'окно чанков загружается от игрока и выгружает дальние');
 const sample=[]; for(let z=-30;z<=30;z++)for(let x=-30;x<=30;x++){const d=naturalDecorAt(55,x,z); if(d)sample.push(d);}
 ok(sample.length>0 && sample.every(d=>d.gy===terrainColumn(55,d.x,d.z).height && JSON.stringify(d)===JSON.stringify(naturalDecorAt(55,d.x,d.z))), 'растительность воспроизводится по глобальным координатам');
}

// Exercise the game's actual render-window scheduler with a movable player.
{
 const code=js.slice(js.indexOf('function updateChunkWindow('),js.indexOf('function rebuildWorld('));
 const check=runInNewContext(`(() => {
  const CHUNK=16,NCX=32,NCZ=32,WORLD_LIMIT=1000000,player={pos:{x:128,z:128}},streamWorld=null;
  const chunkMeshes=new Map(),decorMeshes=new Map(),dirtyWaterChunks=new Set(),pendingCatchup=new Map(),chunkLastSimulation=new Map(),worldSimulationSeconds=100;
  let disposed=0;
  const chunkGroup={remove(){}},decorGroup={remove(){}};
  const mesh=()=>({geometry:{dispose(){disposed++;}}});
  const buildChunk=(x,z)=>chunkMeshes.set(x+','+z,mesh());
  const ensureStreamDecor=()=>{},ensureStreamWater=()=>{},requestChunkCatchup=()=>{},queueTreeDependencyRefresh=()=>{},unregisterTreeChunkDependencies=()=>{},pendingTreeChunkRefresh=new Set();
  const rebuildDecorChunk=(x,z)=>decorMeshes.set(x+','+z,mesh());
  ${code}
  updateChunkWindow(9);
  const initial=chunkMeshes.size===9 && chunkMeshes.has('8,8');
  player.pos.x=480; player.pos.z=480; updateChunkWindow(2);
  const moved=chunkMeshes.size===2 && disposed===18 && chunkMeshes.has('30,30');
  for(let i=0;i<80;i++)updateChunkWindow(2);
  const within=[...chunkMeshes.keys()].every(k=>{const [x,z]=k.split(',').map(Number);return Math.abs(x-30)<=6 && Math.abs(z-30)<=6;});
  return [initial,moved,within,chunkMeshes.size===162,decorMeshes.size===162];
 })()`,{planChunkWindow});
 ok(check.every(Boolean),'игра поэтапно строит видимые меши и освобождает удалённые');
}

{
 const T={AIR:0,GRASS:1,DIRT:2,STONE:3,BEDROCK:4,SAND:12,COAL:8,IRON:9,WATER:21};
 const base=new Uint8Array(16*16*56), a=createHybridTiles(base,33,T,56);
 const inner=hybridIndex(0,3,0,16,16), outer=hybridIndex(-1,3,0,16,16);
 a.view[inner]=6; a.view[outer]=7; const snapshot=JSON.parse(JSON.stringify(a.chunks.snapshot()));
 a.chunks.unload(-1,0); const b=createHybridTiles(base.slice(),33,T,56,snapshot);
 ok(a.view[inner]===6 && a.view[outer]===7 && b.view[outer]===7 && b.view.slice()[inner]===6, 'адаптер объединяет старый массив и внешние чанки, сохраняя отрицательные координаты');
}

{
 const code=js.slice(js.indexOf('function ensureStreamWater('),js.indexOf('function ensureStreamDecor('));
 const result=runInNewContext(`(() => {
  const NCX=32,NCZ=32,CHUNK=16,seed=42,T={WATER:21},streamWorld=null;
  const streamWaterChunks=new Set(),waterLevels=new Map(),lakes=[];
  const idx=(x,y,z)=>x+','+y+','+z;
  const tileAt=(x,y,z)=>y===24 && z===0 && (x===-17 || x===-16)?21:0;
  const terrainColumn=()=>({water:'sea',waterY:24});
  ${code}
  ensureStreamWater(-2,0); ensureStreamWater(-1,0); ensureStreamWater(-1,0);
  return [lakes.length===1,lakes[0].cells.length===2,lakes[0].kind==='sea',waterLevels.size===2,streamWaterChunks.size===2];
 })()`,{visibleWaterLevel});
 ok(result.every(Boolean),'водоёмы соседних генерируемых чанков соединяются без повторной регистрации');
}

{
 const T={AIR:0,GRASS:1,DIRT:2,STONE:3,BEDROCK:4,SAND:12,COAL:8,IRON:9,WATER:21};
 const w=new StreamingWorld(123,T,56,2);
 w.set(-1,5,0,6); w.get(16,5,0); w.get(32,5,0);
 const bounded=w.loaded.size===2 && !w.loaded.has('-1,0');
 ok(bounded && w.get(-1,5,0)===6 && w.loaded.size===2, 'кэш чанков ограничен и не теряет изменения при автоматической выгрузке');
}

{
 const upstream={kind:'river',cells:[{x:0,y:25,z:0},{x:0,y:25,z:1}],level:.9,overflowVolume:.25};
 const downstream={kind:'sea',cells:[{x:1,y:24,z:0},{x:1,y:24,z:1}],level:.3,overflowVolume:0};
 const volume=()=>upstream.level*2+upstream.overflowVolume+downstream.level*2+downstream.overflowVolume;
 const before=volume(), moved=advanceRiverFlow([upstream,downstream],100);
 ok(moved>0 && downstream.level>.3 && upstream.level<.9 && Math.abs(volume()-before)<1e-9, 'вода течёт вниз к морю с сохранением объёма');
 const unchanged=volume(), blocked=advanceRiverFlow([upstream,downstream],100,()=>false);
 ok(blocked===0 && volume()===unchanged, 'стена или лёд перекрывают течение');
 downstream.level=1; const stopped=advanceRiverFlow([upstream,downstream],100);
 ok(stopped===0, 'при заполненном нижнем водоёме лишняя вода не исчезает');
}
{
 const high=terrainColumn(42,-5675,265), low=terrainColumn(42,-5674,265);
 const old=terrainColumn(42,-5675,265,1);
 const T={AIR:0,GRASS:1,DIRT:2,STONE:3,BEDROCK:4,SAND:12,COAL:8,IRON:9,WATER:21};
 const w=new StreamingWorld(42,T), previous=new StreamingWorld(42,T,56,256,1);
 ok(high.water==='river' && low.water && high.waterY===low.waterY+1 && w.get(-5675,high.waterY,265)===T.WATER,
    'генератор создаёт соединённые речные ступени в соседних колонках');
 ok(old.waterY===24 && previous.get(-5675,24,265)===T.WATER && previous.get(-5675,high.waterY,265)!==T.WATER,
    'прежняя версия генератора остаётся доступной при загрузке старого мира');
}
{
 const code=js.slice(js.indexOf('let riverFlowTick ='),js.indexOf('function doPlace()'));
 const result=runInNewContext(`(() => {
  const T={AIR:0,WATER:21}, high={kind:'river',cells:[{x:0,y:25,z:0}],level:.9}, low={kind:'sea',cells:[{x:1,y:24,z:0}],level:.3};
  let wall=false,sync=0,saved=0; const lakes=[high,low];
  const tileAt=(x,y,z)=>x===0&&y===25?21:x===1&&y===24?21:x===1&&y===25&&wall?3:0;
  const updateLakes=()=>sync++,scheduleSave=()=>saved++;
  ${code}
  updateRiverFlow(10); const first=high.level<.9 && low.level>.3 && sync===1 && saved===1;
  const before=high.level; wall=true;updateRiverFlow(10);
  return [first,high.level===before,sync===1];
 })()`,{advanceRiverFlow});
 ok(result.every(Boolean),'игровой тик запускает речной сток и учитывает поставленную стену');
}

{
 const map=new Map([['save','legacy']]);
 const storage={getItem:k=>map.has(k)?map.get(k):null,setItem:(k,v)=>map.set(k,v),removeItem:k=>map.delete(k)};
 const store=createSaveStore(null,storage,'save');
 ok(await store.read()==='legacy', 'старое сохранение читается без IndexedDB');
 ok(await store.write('new')==='local' && await store.read()==='new' && map.get('save-backend')==='local', 'при недоступном IndexedDB сохранение записывается в резервное хранилище');
 const failing={...storage,setItem:(k,v)=>{if(k==='save')throw Error('quota');map.set(k,v);}};
 map.set('save-backend','indexeddb');
 let failed=false; try {await createSaveStore(null,failing,'save').write('too large');} catch (_) {failed=true;}
 ok(failed && map.get('save-backend')==='indexeddb' && map.get('save')==='new', 'ошибка записи не уничтожает предыдущее сохранение и маркер');
 map.delete('save'); let unavailable=false;
 try {await createSaveStore(null,storage,'save').read();} catch (_) {unavailable=true;}
 ok(unavailable, 'временно недоступная база не принимается за отсутствие мира');
}

{
 const code=js.slice(js.indexOf('function buildChunk('),js.indexOf('function rebuildAllChunks('));
 const positions=runInNewContext(`(() => {
  const CHUNK=1,WORLD_H=4,T={AIR:0,WATER:21,GRASS:1};
  const idx=(x,y,z)=>x+','+y+','+z,waterLevels=new Map([[idx(0,2,0),.7],[idx(1,1,0),.3]]);
  const tileAt=(x,y,z)=>x===0&&y===2&&z===0||x===1&&y===1&&z===0?21:0;
  const hash3=()=>0,biomeAt=()=>'',blockTexName=()=>'',uvOf=()=>[0,0];
  const FACES=[{dir:[1,0,0],kind:'side',shade:1,corners:[[1,0,0],[1,1,0],[1,0,1],[1,1,1]]}];
  class Geometry {setAttribute(k,v){this[k]=v;} setIndex(){} dispose(){}}
  const THREE={BufferGeometry:Geometry,Float32BufferAttribute:class {constructor(a){this.array=a;}},Mesh:class {constructor(g){this.geometry=g;}}};
  const chunkMeshes=new Map(),chunkGroup={add(){}},blockMaterial={},TREE_TILE_ITEMS={};
  const registerTreeChunkDependencies=()=>{},unregisterTreeChunkDependencies=()=>{};
  ${code}
  buildChunk(0,0);return chunkMeshes.get('0,0').geometry.position.array;
 })()`);
 ok(positions.length===24 && positions.slice(12).filter((_,i)=>i%3===1).some(y=>Math.abs(y-1.3)<1e-9), 'меш заполняет перепад между верхней и нижней водой');
}


{
 const code=js.slice(js.indexOf('function buildChunk('),js.indexOf('function rebuildAllChunks('));
 const depCode=js.slice(js.indexOf('const treeChunkDependents='),js.indexOf('const dirtyWaterChunks'));
 const result=runInNewContext(`(() => {
  const CHUNK=4,WORLD_H=4,T={AIR:0,GRASS:1,WATER:21},TREE_TILE_ITEMS={17:'oak_leaves'};
  const idx=(x,y,z)=>x+','+y+','+z,waterLevels=new Map();
  const tiles=new Map([[idx(3,1,1),17],[idx(4,1,1),17]]),tileAt=(x,y,z)=>tiles.get(idx(x,y,z))||0;
  const record={x:3,z:1,gy:0,type:'oak',stage:2,shapeVersion:3,missing:[]},voxelTrees=new Map([['3,1',record]]);
  const treeBlockOwners=new Map([[idx(3,1,1),'3,1'],[idx(4,1,1),'3,1']]);
  const treeCells=()=>[{x:3,y:1,z:1},{x:4,y:1,z:1}],hash3=()=>0,biomeAt=()=>'',blockTexName=()=>'',uvOf=()=>[0,0];
  const FACES=[{dir:[0,1,0],kind:'top',shade:1,corners:[[0,1,0],[1,1,0],[0,1,1],[1,1,1]]}];
  class Geometry{setAttribute(k,v){this[k]=v;}setIndex(){}dispose(){}}
  const THREE={BufferGeometry:Geometry,Float32BufferAttribute:class{constructor(a){this.array=a;}},Mesh:class{constructor(g){this.geometry=g;this.userData={};}}};
  const chunkMeshes=new Map(),chunkGroup={add(){}},blockMaterial={};
  ${depCode}
  ${code}
  buildChunk(0,0);const hidden=chunkMeshes.get('0,0').geometry.position.array.length===0;
  buildChunk(1,0);queueTreeDependencyRefresh('1,0');const queued=pendingTreeChunkRefresh.has('0,0');
  buildChunk(0,0);const ready=chunkMeshes.get('0,0').geometry.position.array.length>0&&chunkMeshes.get('1,0').geometry.position.array.length>0;
  for(let dz=-1;dz<=1;dz++)for(let dx=-1;dx<=1;dx++)if((dx||dz)&&!chunkMeshes.has(dx+','+dz))chunkMeshes.set(dx+','+dz,new THREE.Mesh(new Geometry()));
  buildChunk(0,0);const fastDependency=chunkMeshes.get('0,0').userData.treeDeps.has('1,0');
  pendingTreeChunkRefresh.clear();unregisterTreeChunkDependencies('1,0',chunkMeshes.get('1,0'));chunkMeshes.delete('1,0');queueTreeDependencyRefresh('1,0');const requeued=pendingTreeChunkRefresh.has('0,0');
  buildChunk(0,0);return [hidden,queued,ready,fastDependency,requeued,chunkMeshes.get('0,0').geometry.position.array.length===0];
 })()`,{treeChunkVisibility});
 ok(result.every(Boolean),'меши показывают приграничное дерево целиком, обновляются при загрузке и выгрузке соседнего чанка');
}
{
 const fn=js.slice(js.indexOf('function isHorizonSurface('),js.indexOf('function updateHorizon('));
 const result=runInNewContext(`(()=>{const T={GRASS:1,DIRT:2,STONE:3,BEDROCK:4,SAND:12,CLAY:13,WATER:21,WET_SOIL:22,ICE:23,SNOW:24};${fn};return [isHorizonSurface(1),isHorizonSurface(21),isHorizonSurface(5),isHorizonSurface(17),isHorizonSurface(20)];})()`);
 ok(JSON.stringify(result)==='[true,true,false,false,false]','дальний рельеф не создаёт ложную поверхность из стволов и крон');
}
{
 const code=js.slice(js.indexOf('function updateSnowpack('),js.indexOf('function doPlace()'));
 const checks=runInNewContext(`(() => {
  const T={AIR:0,GRASS:1,DIRT:2,STONE:3,WATER:21,ICE:23,SNOW:24};
  const WORLD_H=16, player={pos:{x:5,z:5}},idx=(x,y,z)=>x+','+y+','+z;
  const tiles={}, tileAt=(x,y,z)=>tiles[idx(x,y,z)]??0;
  const inWorld=(x,y,z)=>x>=0&&x<10&&z>=0&&z<10&&y>=0&&y<WORLD_H;
  const groundTopAt=(x,z,fromY)=>{for(let y=fromY;y>=0;y--)if(![T.AIR,T.WATER].includes(tileAt(x,y,z)))return y+1;return 1;};
  let snowCells=new Map(),snowTick=0,snowCursor=0,lakes=[],temp=-5,rain=true,saved=0;
  const worldTemperature=()=>temp,localPrecipitation=()=>rain,rainCanReach=()=>true,isLeafTile=()=>false,decorAtCell=()=>null,cellOverlapsPlayer=()=>false,cellOverlapsMob=()=>false;
  const waterBodyAt=(x,y,z)=>lakes.find(l=>l.cells.some(c=>c.x===x&&c.y===y&&c.z===z))||null;
  const queueWaterChunks=()=>{},scheduleSave=()=>saved++;
  const updateLakes=()=>{for(const l of lakes)for(const c of l.cells)if(l.level>0&&tileAt(c.x,c.y,c.z)===T.AIR)tiles[idx(c.x,c.y,c.z)]=T.WATER;};
  const Math=Object.assign(Object.create(globalThis.Math),{random:()=>.5});
  tiles[idx(5,1,5)]=T.GRASS;
  ${code}
  updateSnowpack(2); const snow=tileAt(5,2,5)===T.SNOW&&snowCells.size===1;
  updateSnowpack(2); const noStack=tileAt(5,3,5)===T.AIR&&snowCells.size===1;
  temp=8;rain=false;updateSnowpack(2);
  const melt=tileAt(5,2,5)===T.WATER&&snowCells.size===0&&lakes.length===1&&lakes[0].kind==='puddle'&&lakes[0].level===1;
  const c={x:5,y:3,z:5};tiles[idx(5,2,5)]=T.GRASS;tiles[idx(5,3,5)]=T.SNOW;snowCells.set(idx(5,3,5),c);
  lakes=[{kind:'lake',cells:[{x:5,y:3,z:5}],level:.5,overflowVolume:0}];
  updateSnowpack(2);const joined=lakes[0].level===1 && lakes[0].overflowVolume===.5;
  return [snow,noStack,melt,joined,saved>0];
 })()`);
 ok(checks.every(Boolean), 'снег на земле при оттепели превращается в природную воду и пополняет водоём');
 ok(pngSize(join(HERE,'assets/snow.png'))?.w===16,'текстура снега — 16×16');
}

{
 const code=js.slice(js.indexOf('function ensureStreamWater('),js.indexOf('function ensureStreamDecor('));
 const result=runInNewContext(`(() => {
  const NCX=32,NCZ=32,CHUNK=16,seed=42,T={WATER:21},streamWorld=null;
  const streamWaterChunks=new Set(),waterLevels=new Map(),idx=(x,y,z)=>x+','+y+','+z;
  const cells=Array.from({length:25001},(_,i)=>({x:i+1000,y:24,z:500}));
  cells.push({x:-16,y:24,z:0});
  const lakes=[{kind:'sea',cells,level:.6,snow:0}];
  const tileAt=(x,y,z)=>x===-17&&y===24&&z===0?21:0;
  const terrainColumn=()=>({water:'sea',waterY:24});
  ${code}
  ensureStreamWater(-2,0);
  return [lakes.length===1,lakes[0].cells.length===25003,lakes[0].level===.6];
 })()`,{visibleWaterLevel});
 ok(result.every(Boolean), 'большое связанное море не делится на независимые уровни при генерации');
}

{
 const wildCode=js.slice(js.indexOf('let wildGrowthTick ='),js.indexOf('// Мелкие, ограниченные'));
 const pruneCode=js.slice(js.indexOf('function pruneDecor('),js.indexOf('function decorAtCell('));
 const result=runInNewContext(`(() => {
  const T={AIR:0,GRASS:1,DIRT:2,WET_SOIL:22,SAND:12,CLAY:13,STONE:3,PLANKS:6,STONEBRICK:7},WORLD_H=32;
  const player={pos:{x:5,y:2,z:5}},decorByKey=new Map();let saves=0,rebuild=0;
  const inWorld=()=>true,groundTopAt=()=>2,tileAt=(x,y,z)=>y===1?T.PLANKS:T.AIR,isSolid=(x,y,z)=>tileAt(x,y,z)!==T.AIR;
  const cellOverlapsPlayer=()=>false,cellOverlapsMob=()=>false,rebuildDecorAt=()=>rebuild++,scheduleSave=()=>saves++;
  const Math=Object.assign(Object.create(globalThis.Math),{random:()=>.5});
  ${wildCode}
  ${pruneCode}
  updateWildGrowth(8);const d=decorByKey.get('5,5');pruneDecor();
  return [d?.wild===true,d?.gy===1,d?.type==='tuft',decorByKey.has('5,5'),saves===1,rebuild===1];
 })()`);
 ok(result.every(Boolean), 'дикие растения появляются и сохраняются на полу постройки или шахты');
}
{
 const result=runInNewContext(`(() => {
  let restorationJobs=[]; const T={AIR:0,GRASS:1,PLANKS:6},WORLD_H=16;
  const tiles={},idx=(x,y,z)=>x+','+y+','+z,tileAt=(x,y,z)=>tiles[idx(x,y,z)]||0;
  const inWorld=()=>true,isSolid=(x,y,z)=>tileAt(x,y,z)!==0,groundTopAt=()=>12,decorByKey=new Map();
  const cellOverlapsPlayer=()=>false,cellOverlapsMob=()=>false,decorAtCell=()=>null,markBlockDirty=()=>{},scheduleSave=()=>{},rebuildDecorAt=()=>{},isTreeType=()=>false;
  ${regenCode}
  tiles[idx(3,1,3)]=T.PLANKS;
  queueRestoration({kind:'plant',x:3,y:1,z:3,type:'tuft',variant:1,wild:true},-1);
  updateRestoration();const d=decorByKey.get('3,3');
  for(let i=0;i<2100;i++)queueRestoration({kind:'block',x:i,y:2,z:0,tile:3},60);
  return [d?.wild===true,d?.gy===1,restorationJobs.length===2100];
 })()`);
 ok(result.every(Boolean), 'зарастание восстанавливается на исходной высоте и очередь не отбрасывает старые задачи');
}

{
 const code=js.slice(js.indexOf('let wildlifeTick ='),js.indexOf('function updateMobs('));
 const result=runInNewContext(`(() => {
  const T={AIR:0,GRASS:1,OAK_LEAVES:17},WORLD_H=56,player={pos:{x:0,z:0}},mobMats={};
  let disposed=0,added=0,removed=0,ground=T.GRASS;
  const group=(x=0,z=0)=>({position:{x,z,set(a,b,c){this.x=a;this.y=b;this.z=c;}},userData:{},traverse(fn){fn({geometry:{dispose(){disposed++;}}});}});
  const mobs=[{def:{hostile:false},group:group(200,0)},{def:{hostile:true},group:group(200,0)}];
  const mobRoot={remove(){removed++;},add(){added++;}},inWorld=()=>true,groundTopAt=()=>2;
  const tileAt=(x,y,z)=>y===1?ground:T.AIR,decorAtCell=()=>null,mobCanEnter=()=>true,mobHeight=()=>1;
  const MOB_DEFS={pig:{},cow:{},sheep:{},chicken:{}},buildMobMesh=()=>({group:group(),parts:{}});
  const Math=Object.assign(Object.create(globalThis.Math),{random:()=>.5});
  ${code}
  updateWildlife(4);const first=added===1&&removed===1&&disposed===1&&mobs.some(m=>m.type==='sheep')&&mobs.some(m=>m.def.hostile);
  ground=T.OAK_LEAVES;updateWildlife(4);
  return [first,added===1,mobs.length===2];
 })()`);
 ok(result.every(Boolean), 'животные появляются рядом с исследователем, не на листве, и дальние меши освобождаются');
}

{
 const offsets=[[3,0],[-3,0],[0,3],[0,-3],[2,2],[2,-2],[-2,2],[-2,-2]];
 let near=0,far=0,nearPlants=0,farPlants=0;
 for(let x=-5800;x< -5600;x++)for(let z=240;z<300;z++) {
  const col=terrainColumn(42,x,z);if(col.surface!=='grass'||col.water)continue;
  const wet=offsets.some(([dx,dz])=>terrainColumn(42,x+dx,z+dz).water);
  if(wet){near++;if(naturalDecorAt(42,x,z))nearPlants++;}
  else {far++;if(naturalDecorAt(42,x,z))farPlants++;}
 }
 ok(near>100 && far>100 && nearPlants/near>farPlants/far*1.5, 'в генерируемых чанках у воды растёт больше растений');
}

{
 const T={AIR:0,GRASS:1,DIRT:2,STONE:3,BEDROCK:4,SAND:12,COAL:8,IRON:9,WATER:21};
 const w=new StreamingWorld(123,T,56,2), workerCopy=w.generate(-1,0);
 w.set(-1,5,0,6); w.unload(-1,0);
 const adopted=w.acceptGenerated(-1,0,workerCopy);
 const kept=adopted && w.get(-1,5,0)===6;
 const rejected=!w.acceptGenerated(-1,0,new Uint8Array(workerCopy.length)) && w.get(-1,5,0)===6;
 ok(kept && rejected && !w.acceptGenerated(3,3,new Uint8Array(1)), 'фоновая генерация учитывает новые изменения и не заменяет уже загруженный чанк');
}

{
 const args={seed:123,cx:-3,cz:4,from:0,to:800000,neighborPlants:0,wetNeighbors:0,temperature:10};
 const a=estimateChunkGrowth(args), b=estimateChunkGrowth(args);
 ok(JSON.stringify(a)===JSON.stringify(b) && a.length<=16 && a.every(p=>Math.floor(p.x/16)===args.cx && Math.floor(p.z/16)===args.cz), 'фоновый рост детерминирован, ограничен и не выходит за чанк');
 ok(estimateChunkGrowth({...args,from:args.to}).length===0 && JSON.stringify(a)===JSON.stringify(estimateChunkGrowth({...args,from:args.to-32*80})), 'прошедшее время учитывается с фиксированным пределом работы');
 let dry=0,wet=0;
 for(let cx=0;cx<200;cx++) { dry+=estimateChunkGrowth({...args,cx,neighborPlants:0,wetNeighbors:0}).length; wet+=estimateChunkGrowth({...args,cx,neighborPlants:24,wetNeighbors:4}).length; }
 ok(wet>dry, 'соседние растения и влажность влияют на оценку роста');
}

{
 // The asynchronous result must never alter a different world, an unloaded
 // chunk or an occupied cell, and stale jobs must not advance its clock.
 const source=js.slice(js.indexOf('function applyChunkCatchup('),js.indexOf('function failChunkWorker('));
 const world={}, objects=new Map([['1,1',{type:'existing'}]]), times=new Map([['0,0',0]]);
 const ctx={streamWorld:world,chunkMeshes:new Map([['0,0',{}]]),chunkLastSimulation:times,CHUNK:16,WORLD_H:56,
  decorByKey:objects,T:{GRASS:1,DIRT:2,WET_SOIL:3,SAND:4,CLAY:5,STONE:6,PLANKS:7,STONEBRICK:8,AIR:0},
  inWorld:()=>true,groundTopAt:()=>2,tileAt:(x,y)=>y===1?1:0,cellOverlapsPlayer:()=>false,cellOverlapsMob:()=>false,
  rebuildDecorAt:()=>{},scheduleSave:()=>{}};
 runInNewContext(source,ctx);
 const job={world,key:'0,0',cx:0,cz:0,from:0,to:80,playerY:5};
 const proposals=[{x:1,z:1,type:'tuft',variant:1},{x:2,z:2,type:'flower',variant:1},{x:17,z:2,type:'tuft',variant:1}];
 ctx.applyChunkCatchup({...job,world:{}},proposals);
 const wrongWorld=objects.size===1 && times.get('0,0')===0;
 ctx.chunkMeshes.clear();ctx.applyChunkCatchup(job,proposals);
 const unloaded=objects.size===1 && times.get('0,0')===0;
 ctx.chunkMeshes.set('0,0',{});ctx.applyChunkCatchup(job,proposals);
 const applied=objects.size===2 && objects.get('1,1').type==='existing' && objects.get('2,2').type==='flower' && times.get('0,0')===80;
 ctx.applyChunkCatchup(job,[{x:3,z:3,type:'tuft',variant:1}]);
 ok(wrongWorld && unloaded && applied && !objects.has('3,3'), 'запоздавший фоновый результат не меняет постройки, чужой или выгруженный чанк');
}

{
 const source=js.slice(js.indexOf('function surveyMapChunk('),js.indexOf('function updateMapSurvey('));
 const observed=new Map(), meshes=new Map([['-1,0',{}]]);let saves=0;
 const ctx={mapExplored:observed,chunkMeshes:meshes,CHUNK:16,WORLD_H:4,T:{AIR:0},tileAt:(x,y,z)=>y===2?(x<0?12:1):0,scheduleSave:()=>saves++};
 runInNewContext(source,ctx);ctx.surveyMapChunk(-1,0);ctx.surveyMapChunk(4,4);
 ok(observed.size===1 && observed.get('-1,0').length===16 && observed.get('-1,0').every(v=>v===12) && saves===1, 'карта записывает реальные блоки только загруженного чанка, включая отрицательные координаты');
 ok(js.includes('mapExplored: [...mapExplored], mapMarkers') && js.includes('data.mapExplored') && js.includes('data.mapMarkers'), 'исследованные участки и метки входят в оба пути сохранения и загрузку');
}
{
 const source=readFileSync(join(HERE,'landscape-worker.mjs'),'utf8').replace("import { terrainColumn } from './streaming-world.mjs';",'');
 let result; const self={postMessage(value){result=value;}};
 runInNewContext(source,{self,terrainColumn,Float32Array,Uint8Array});
 const n=15,h=new Float32Array(n*n).fill(-1),t=new Uint8Array(n*n);h[0]=42;t[0]=12;
 const data={id:1,seed:456,version:2,originX:-56,originZ:-56,step:8,n,observedHeight:h,observedTile:t};
 self.onmessage({data});const first=Array.from(result.vertices),colors=Array.from(result.vertexColors);
 self.onmessage({data});
 ok(!result.error && first.length>0 && first.length===colors.length && first.every(Number.isFinite) && first[1]===41.650001525878906 && JSON.stringify(first)===JSON.stringify(Array.from(result.vertices)), 'дальний рельеф ограничен, детерминирован и учитывает наблюдённую высоту');
}

{
 const malicious=sanitizeSettings({language:'xx',master:999,effects:-1,music:'bad',fov:999,quality:0,sensitivity:-3,invertY:'true',buttonSize:999,buttons:{forward:{x:-3,y:9},wrong:{x:1,y:1}}});
 ok(malicious.language==='ru' && malicious.master===100 && malicious.effects===0 && malicious.music===30 && malicious.fov===100 && malicious.quality===.5 && malicious.sensitivity===30 && !malicious.invertY && malicious.buttonSize===150 && malicious.buttons.forward.x===0 && malicious.buttons.forward.y===1 && !malicious.buttons.wrong, 'настройки проверяются, ограничиваются и не принимают неизвестные кнопки');
 const data=new Map(),storage={getItem:k=>data.get(k),setItem:(k,v)=>data.set(k,v)};
 const original=sanitizeSettings({language:'en-US',fov:90,music:0,buttons:{jump:{x:.2,y:.7}}});
 ok(storeSettings(storage,original) && JSON.stringify(loadSettings(storage))===JSON.stringify(original) && loadSettings({getItem(){throw Error('blocked')}}).fov===75, 'настройки и позиции сохраняются отдельно и безопасно работают без localStorage');
 ok(LANGUAGES.every(localizationCoverage) && LANGUAGES.every(lang=>LABELS.every(key=>typeof translate(lang,key)==='string' && !!translate(lang,key))), 'новые настройки и быстрые фразы переведены на десять языков');
 ok(LANGUAGES.filter(l=>l!=='ru').every(itemTranslationCoverage) && itemName('en-US','map')==='Map' && itemName('zh-CN','water_bucket')==='水桶', 'названия предметов переведены и не меняют сохранённые ID');
}

{
 ok(PHRASE_COMBINATIONS===1600 && LANGUAGES.every(phraseBuilderCoverage), 'конструктор фраз имеет 1600 комбинаций на десяти языках');
 ok(LANGUAGES.every(l=>uiCoverage(l)&&extraCoverage(l)&&chatCoverage(l)&&chatAlertCoverage(l)), 'основной интерфейс, погода и сетевой чат имеют строки для всех десяти языков');
 ok(detectLanguage(['xx-YY','pt-PT'])==='pt-BR' && detectLanguage(['en-GB'])==='en-US' && loadSettings(null,['ja-JP']).language==='ja', 'начальный язык выбирается из языковых предпочтений браузера без геолокации');
 const stored={getItem:()=>JSON.stringify({language:'ru'})}; ok(loadSettings(stored,['en-US']).language==='ru', 'выбранный пользователем язык важнее языка браузера');
 ok(uiText('en-US','night')==='Night' && uiText('ja','craft')==='作成' && chatText('es','connect')==='Conectar', 'динамические строки и сетевые кнопки переводятся по языку');
 const page='https://example.com/pixel-world/';
 ok(chatServerURL('/chat',page)==='wss://example.com/chat' && chatServerURL('wss://chat.example/chat',page)==='wss://chat.example/chat' && chatServerURL('ws://chat.example/chat',page)===null && chatServerURL('wss://user:pass@chat.example/chat',page)===null && chatServerURL('javascript:alert(1)',page)===null, 'чат принимает WSS без учётных данных и не допускает смешанный контент');
 ok(validJoin('room_123','Игрок') && !validJoin('../oops','Alice') && !validJoin('room','') && !validJoin('room','a\nb'), 'серверная комната и имя проверяются до подключения');
}



{
 const inventory={wood:17,stone:3},body=makeCorpse({x:2,y:3,z:4},inventory,1000);inventory.wood=0;
 ok(body.items.wood===17 && !corpseExpired(body,body.expiresAt-1) && corpseExpired(body,body.expiresAt), 'останки копируют вещи и разлагаются по времени независимо от видимости');
 const farther=makeCorpse({x:8,y:3,z:4},{},1000),expired=makeCorpse({x:3,y:3,z:4},{},0);expired.expiresAt=1000;ok(nearestCorpse([farther,expired,body],{x:0,y:3,z:4},1001)===body && nearestCorpse([body],{x:0,y:9,z:4},1001)===null,'волк выбирает ближайшее доступное тело без сортировки и игнорирует разложившееся');
 const valid=t=>['wood','stone'].includes(t),inside=(x,y,z)=>x>=0&&y>=0&&z>=0;
 ok(restoreCorpses([body],valid,inside,body.expiresAt-1)[0]?.items.wood===17 && restoreCorpses([body],valid,inside,body.expiresAt).length===0, 'останки восстанавливаются до срока и удаляются после разложения даже после перезапуска');
 ok(restoreCorpses([{...body,expiresAt:body.createdAt+CORPSE_LIFETIME_MS+1},{...body,items:{wood:-4,stone:3,evil:1}}],valid,inside,1001).length===1 && Object.keys(restoreCorpses([{...body,items:{wood:-4,stone:3,evil:1}}],valid,inside,1001)[0].items).join()==='stone', 'сохранённые останки и содержимое проверяются');
}

process.exit(failed ? 1 : 0);
