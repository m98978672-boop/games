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
ok(js.includes("t === T.GRASS && face.kind === 'top'"), 'трава только сверху: сбоку у блока травы — земля, не зелень');
ok(js.includes('camera.rotation.order') && js.includes('player.yaw') && js.includes('player.pitch'),
  'камера от первого лица: yaw/pitch игрока');
ok((js.match(/pushCrossQuad\(pos, uv, col, ind, d\.x, d\.gy \+ \d, d\.z, 'spruce-/g) || []).length === 3,
  'ёлочка в 3D — три крестовых слоя из трёх картинок');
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
ok(js.includes('T.STONE') && js.includes('T.BEDROCK'), 'в мире есть слои камня и бедрока');
ok(js.includes('mineTick') && js.includes('crack-') && js.includes('hardnessOf'),
  'добыча удержанием: прочность блоков и трещины');
ok(js.includes('updateInventoryUI') && js.includes('inv[tool]--') && js.includes('spawnDrop'),
  'инвентарь: добыча выпадает предметом, строительство тратит инвентарь');
ok(html.includes('id="inventory"') && html.includes('id="minebar"') && html.includes('data-count="stone"'),
  'на странице: инвентарь, полоса добычи и счётчик камня в хотбаре');

process.exit(failed ? 1 : 0);
