// Проверка «Пиксельного мира»: все картинки — 16x16, ёлочка — из трёх файлов,
// страница подключена к движку RatCore. Запуск: node pixel-world/tests.mjs
import { readFileSync, existsSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';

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
ok(html.includes('assets/spruce-1-top.png') && html.includes('assets/spruce-1-mid.png') &&
   html.includes('assets/spruce-1-bottom.png'), 'на странице показаны три картинки ёлочки');

const js = readFileSync(join(HERE, 'game.js'), 'utf8');
ok(js.includes("'-bottom'") && js.includes("'-mid'") && js.includes("'-top'"),
  'game.js рисует ёлочку тремя картинками bottom/mid/top');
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
ok(js.includes('isTreeType') && js.includes("d.type + '-' + d.variant + parts[i]"),
  'каждое дерево в 3D — три крестовых слоя из трёх картинок (bottom/mid/top)');
ok(js.includes("'oak'") && js.includes("'birch'") && js.includes("'pine'"),
  'деревья разнообразны: ёлочка, дуб, берёза и сосна');
ok(js.includes('WORLD_W = 200') && js.includes('WORLD_D = 200'), 'карта в 10 раз больше: 200×200 блоков');
ok(js.includes('T.LOG') && js.includes('T.PLANKS') && js.includes('T.STONEBRICK'),
  'блоки крафта: бревно, доски и каменные кирпичи');
ok(js.includes('RECIPES') && js.includes('doCraft') && js.includes('pickFactor'),
  'крафт: рецепты, скрафтить и ускорение добычи кирками');
ok(js.includes('spawnMobs') && js.includes('updateMobs') && js.includes('Свинья') && js.includes('Корова'),
  'мобы: спавн и поведение свиньи, коровы, овцы и курицы');
ok(js.includes('dist / 16') && !js.includes('dist < 6'), 'спавн без кратера: мягкое сглаживание рельефа у центра');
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
ok(js.includes('data-count=') && js.includes('buildHotbar'),
  'хотбар собирает JS: счётчики предметов в слотах');

process.exit(failed ? 1 : 0);
