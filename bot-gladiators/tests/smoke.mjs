#!/usr/bin/env node
// Смоук-проверка структуры, токенов темы, движка RatCore и чистоты кода bot-gladiators
import { readFileSync, existsSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';

const dir = join(dirname(fileURLToPath(import.meta.url)), '..');
let passed = 0;
let failed = 0;

function check(name, cond) {
  if (cond) { passed++; console.log('  ✓', name); }
  else { failed++; console.error('  ✗', name); }
}

console.log('BOT GLADIATORS 3D — смоук-проверка структуры и правил репозитория');

const required = [
  'index.html',
  'publish.html',
  'style.css',
  'cover.svg',
  'README.md',
  'PLAN.md',
  'LICENSE.md',
  'src/i18n.js',
  'src/platform-sdk.js',
  'src/parts.js',
  'src/brain.js',
  'src/arena-sim.js',
  'src/rope-board-ui.js',
  'src/main.js',
  'src/publisher-hub.js'
];

for (const f of required) check(`файл на месте: ${f}`, existsSync(join(dir, f)));

const html = readFileSync(join(dir, 'index.html'), 'utf8');
const css = readFileSync(join(dir, 'style.css'), 'utf8');

check('style.css импортирует ../shared/tokens.css первой строкой', css.trimStart().startsWith('@import url("../shared/tokens.css");'));
check('style.css защищает атрибут [hidden]', /\[hidden\]\s*\{\s*display\s*:\s*none\s*!important/.test(css));
check('index.html подключает ../shared/engine.js до игровых скриптов',
  html.indexOf('../shared/engine.js') > 0 && html.indexOf('../shared/engine.js') < html.indexOf('src/arena-sim.js'));
check('index.html подключает ../shared/engine-bootstrap.js', html.includes('../shared/engine-bootstrap.js'));
check('index.html содержит слот плашки data-engine-badge', html.includes('data-engine-badge'));
check('index.html включает viewport-fit=cover и эргономичные элементы (стик 360°, панель способностей, полный экран, случайный бот)',
  html.includes('viewport-fit=cover') &&
  html.includes('id="touch-stick"') &&
  html.includes('id="combat-ability-bar"') &&
  html.includes('id="btn-fullscreen"') &&
  html.includes('id="btn-random-bot"'));
check('style.css реализует автомасштаб (--ui-scale, 100dvh, landscape mobile @media (max-height: 540px))',
  css.includes('--ui-scale') && css.includes('100dvh') && css.includes('max-height: 540px'));
check('нет внешних CDN', !/https?:\/\/cdn\./i.test(html));

const stageCode = readFileSync(join(dir, 'src/stage3d-entry.mjs'), 'utf8');
check('stage3d-entry.mjs поддерживает setSafeInsets, getCameraForwardYaw и zoomBy',
  stageCode.includes('setSafeInsets') && stageCode.includes('getCameraForwardYaw') && stageCode.includes('zoomBy'));
check('stage3d-entry.mjs включает пулы объектов FX, disposeHierarchy, авто-FPS губернатор и 3D-прицел',
  stageCode.includes('disposeHierarchy') &&
  stageCode.includes('sparkPool') &&
  stageCode.includes('setQualityMode') &&
  stageCode.includes('setAimReticle'));
check('stage3d-entry.mjs использует мгновенные DataTexture и MeshPhongMaterial без медленного PMREM/RoomEnvironment/CanvasTexture (защита от чёрных текстур)',
  stageCode.includes('THREE.DataTexture') &&
  stageCode.includes('MeshPhongMaterial') &&
  !stageCode.includes('PMREMGenerator') &&
  !stageCode.includes('RoomEnvironment') &&
  !stageCode.includes('MeshStandardMaterial') &&
  !stageCode.includes('CanvasTexture'));
const mainCode = readFileSync(join(dir, 'src/main.js'), 'utf8');
check('main.js не блокирует рендер боя при blur окна/iframe (visibilityMuted только для звука) и stage3d имеет авто-фолбэк readPixels',
  !mainCode.includes('app.tabHidden || app.visibilityMuted') &&
  stageCode.includes('activateSoftwareFallback') &&
  stageCode.includes('readPixels'));
check('боевой HUD показывает ленту событий, а экран результата — статистику боя',
  html.includes('id="kill-feed"') && html.includes('id="res-stats"') &&
  mainCode.includes('renderKillFeed') && mainCode.includes('updateResultStats') &&
  css.includes('.bg-kill-feed') && css.includes('.bg-res-stats'));
check('рендер толпы и лавовой пыли использует instancing, а камера гасит FOV-импульс от базового значения',
  stageCode.includes('new THREE.InstancedMesh') && stageCode.includes('camState.baseFov'));
const publisherCode = readFileSync(join(dir, 'src/publisher-hub.js'), 'utf8');
check('экспорт публикации встраивает CSS и JS даже с cache-bust query-параметрами',
  publisherCode.includes('style\\.css(?:\\?') && publisherCode.includes('stage3d\\.bundle\\.js(?:\\?'));
check('index.html содержит кнопку качества 3D, паузу, реванш, 3 слота сборок и авто-порядок верёвочек',
  html.includes('id="btn-quality"') &&
  html.includes('id="btn-pause"') &&
  html.includes('id="btn-rematch-same"') &&
  html.includes('id="custom-slots-bar"') &&
  html.includes('id="btn-tidy-ropes"'));

const brainCode = readFileSync(join(dir, 'src/brain.js'), 'utf8');
const optMatches = [...html.matchAll(/<option\s+value="([^"]+)"/g)].map(m => m[1]);
check('все карточки в #sel-new-card существуют в BGBrain.CARD_TEMPLATES',
  optMatches.length >= 15 && optMatches.every(k => brainCode.includes(`${k}:`)));

for (const js of ['src/parts.js', 'src/brain.js', 'src/arena-sim.js', 'src/rope-board-ui.js', 'src/main.js']) {
  const code = readFileSync(join(dir, js), 'utf8');
  check(`${js} не вызывает Math.random()`, !/Math\.random\s*\(/.test(code));
}

console.log(`\n${passed} пройдено, ${failed} провалено`);
if (failed > 0) process.exit(1);
