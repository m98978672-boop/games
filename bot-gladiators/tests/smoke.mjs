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
check('нет внешних CDN', !/https?:\/\/cdn\./i.test(html));

for (const js of ['src/parts.js', 'src/brain.js', 'src/arena-sim.js', 'src/main.js']) {
  const code = readFileSync(join(dir, js), 'utf8');
  check(`${js} не вызывает Math.random()`, !/Math\.random\s*\(/.test(code));
}

console.log(`\n${passed} пройдено, ${failed} провалено`);
if (failed > 0) process.exit(1);
