#!/usr/bin/env node
/* Проверка ai-modeller «нажми кнопку — работает» без браузера.

   v3: страница общается с нейросетью Tripo3D напрямую из браузера.
   Здесь проверяем всю цепочку с моками:

     1. init без ключа → просит ключ, движок не нужен;
     2. сохранение ключа (localStorage-мок) → баланс через /account/balance;
     3. «Сгенерировать» → POST text-to-model → опрос tasks/{id} → GLB
        скачивается из CDN и уходит во вьюер (AI3DViewer мокается);
     4. «Скачать .GLB» → fetch(model_url) → blob → скачивание;
     5. офлайн-черновик (RatCore build.auto) → .glTF/.OBJ;
     6. вкладки переключаются.

   Движок RatCore загружается как и в проде (shared/engine.js + бандл).
   Сеть подменяется fetch-моком — в CI интернета нет и ключей нет.

   Запуск: node ai-modeller/tests/browser.mjs                            */

import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const here = path.dirname(fileURLToPath(import.meta.url));
const root = path.resolve(here, '../..');

let passed = 0;
let failed = 0;
function check(name, condition, detail = '') {
  if (condition) { passed++; console.log('  ✓', name); }
  else { failed++; console.log(`  ✗ ${name}${detail ? ' — ' + detail : ''}`); }
}

/* ---------- сеть: fetch-мок ---------- */
const fetchCalls = [];
let taskPolls = 0;
const CDN_MODEL = 'https://cdn.tripo3d.ai/cdn/model.glb';
const CDN_RENDER = 'https://cdn.tripo3d.ai/cdn/render.png';
const RELAY = 'https://cuhfnzgytndyntpbnbda.supabase.co/functions/v1/ai3d';
let directBlocked = false;

function jsonResponse(payload, status = 200) {
  return {
    ok: status >= 200 && status < 300,
    status,
    text: async () => JSON.stringify(payload),
    blob: async () => new Blob(['glb-bytes'], { type: 'model/gltf-binary' }),
    arrayBuffer: async () => new TextEncoder().encode('glb-bytes').buffer,
  };
}

async function fetchMock(url, init = {}) {
  const method = (init.method || 'GET').toUpperCase();
  fetchCalls.push(`${method} ${url}`);
  const u = String(url);
  if (directBlocked && u.startsWith('https://openapi.tripo3d.ai')) {
    throw new TypeError('Failed to fetch');
  }
  if (u.endsWith('/account/balance')) return jsonResponse({ code: 0, data: { balance: 250, frozen: 0 } });
  if (u.endsWith('/generation/text-to-model')) return jsonResponse({ code: 0, data: { task_id: 'task-1' } });
  if (u.endsWith('/generation/image-to-model')) return jsonResponse({ code: 0, data: { task_id: 'task-2' } });
  if (u.endsWith('/files')) return jsonResponse({ code: 0, data: { file_token: 'file_abc123' } });
  if (u.includes('/tasks/')) {
    taskPolls += 1;
    return jsonResponse({
      code: 0,
      data: {
        task_id: 'task-1',
        status: 'success',
        progress: 100,
        output: { model_url: CDN_MODEL, rendered_image_url: CDN_RENDER },
        consumed_credit: 20,
      },
    });
  }
  if (u === CDN_MODEL) {
    return { ok: true, status: 200, text: async () => 'glb', blob: async () => new Blob(['glb-bytes'], { type: 'model/gltf-binary' }), arrayBuffer: async () => new TextEncoder().encode('glb-bytes').buffer };
  }
  return jsonResponse({ code: 1, message: 'unexpected mock url: ' + u }, 500);
}
global.fetch = fetchMock;

/* ---------- localStorage-мок ---------- */
const store = new Map();
global.localStorage = {
  getItem: (k) => (store.has(k) ? store.get(k) : null),
  setItem: (k, v) => { store.set(k, String(v)); },
  removeItem: (k) => { store.delete(k); },
};

/* ---------- минимальный DOM ---------- */
const elements = new Map();
const downloads = [];

function makeEl(tag = 'div', id = '') {
  const listeners = {};
  const el = {
    tagName: String(tag).toUpperCase(),
    id,
    className: '',
    children: [],
    dataset: {},
    style: {},
    hidden: false,
    disabled: false,
    value: '',
    type: '',
    download: '',
    href: '',
    width: 0,
    height: 0,
    textContent: '',
    innerHTML: '',
    files: null,
    focus() {},
    scrollIntoView() {},
    classList: {
      add(...cs) { for (const c of cs) if (!el.className.split(' ').includes(c)) el.className = `${el.className} ${c}`.trim(); },
      remove(...cs) { const set = new Set(el.className.split(' ').filter(Boolean)); for (const c of cs) set.delete(c); el.className = [...set].join(' '); },
      toggle(c, force) {
        const has = el.className.split(' ').includes(c);
        const want = force === undefined ? !has : Boolean(force);
        if (want) this.add(c); else this.remove(c);
        return want;
      },
      contains(c) { return el.className.split(' ').includes(c); },
    },
    setAttribute(k, v) { el[k] = String(v); },
    getAttribute(k) { return el[k]; },
    appendChild(child) { this.children.push(child); child.parentElement = el; return child; },
    remove() { const p = el.parentElement; if (p) p.removeChild(el); },
    removeChild(child) { const i = el.children.indexOf(child); if (i >= 0) el.children.splice(i, 1); return child; },
    addEventListener(type, fn) { (listeners[type] ||= []).push(fn); },
    removeEventListener() {},
    dispatch(type, ev = {}) { for (const fn of listeners[type] || []) fn(ev); },
    click() { el.dispatch('click', { preventDefault() {} }); },
    getBoundingClientRect() { return { width: 100, height: 100, left: 0, top: 0 }; },
    getContext() {
      return { fillStyle: '#fff', drawImage() {}, fillRect() {}, clearRect() {} };
    },
    toDataURL() { return 'data:image/png;base64,QUJD'; },
  };
  return el;
}

const IDS = [
  'status', 'conn-pill', 'conn-balance', 'key-check', 'key-toggle',
  'key-form', 'key-input', 'key-save', 'key-clear', 'key-error', 'proxy-input',
  'tab-btn-text', 'tab-btn-photo', 'tab-btn-free', 'tab-text', 'tab-photo', 'tab-free',
  'prompt', 'quality-text', 'make-text',
  'photo-input', 'photo-name', 'photo-drop-text', 'quality-photo', 'make-photo',
  'progress', 'progress-stage', 'progress-bar', 'progress-time',
  'result', 'viewer-wrap', 'stat-name', 'stat-source', 'stat-tris', 'stat-credits',
  'download-render', 'download-glb', 'btn-reset-view',
  'off-prompt', 'off-make', 'off-status', 'off-downloads', 'off-gltf', 'off-obj',
];
for (const id of IDS) elements.set(id, makeEl(id.startsWith('view-') || id === 'photo-input' ? 'div' : 'div', id));

elements.get('prompt').tagName = 'INPUT';
elements.get('off-prompt').tagName = 'INPUT';
elements.get('key-input').tagName = 'INPUT';
elements.get('proxy-input').tagName = 'INPUT';
elements.get('photo-input').tagName = 'INPUT';
elements.get('quality-text').tagName = 'SELECT';
elements.get('quality-photo').tagName = 'SELECT';
elements.get('quality-text').value = 'standard';
elements.get('quality-photo').value = 'standard';
elements.get('result').hidden = true;
elements.get('progress').hidden = true;
// в проде текст зашит в index.html — в моке задаём его здесь
elements.get('status').textContent = 'Жду ключ Tripo3D — ниже всё объяснено.';
elements.get('download-render').tagName = 'A';

const body = makeEl('body');

global.window = global;
global.self = global;
global.document = {
  readyState: 'complete',
  body,
  querySelector(sel) {
    if (sel.startsWith('#')) return elements.get(sel.slice(1)) || null;
    return null;
  },
  querySelectorAll() { return []; },
  createElement(tag) {
    const el = makeEl(tag);
    if (String(tag).toLowerCase() === 'a') {
      el.click = () => {
        if (!el.download) return;
        downloads.push({ name: el.download, blob: global.__lastBlob || null });
      };
    }
    return el;
  },
  addEventListener() {},
  dispatchEvent() { return true; },
};

global.URL.createObjectURL = (blob) => { global.__lastBlob = blob; return 'blob:fake'; };
global.URL.revokeObjectURL = () => {};

/* ---------- настоящая страница и движок ---------- */
const bundlePath = path.join(root, 'ratcore/ratcore.bundle.js');
check('бандл движка на месте', fs.existsSync(bundlePath), bundlePath);
eval(fs.readFileSync(bundlePath, 'utf8'));
check('бандл объявил window.RatCore', typeof global.RatCore === 'object' && typeof global.RatCore.createEngine === 'function');

eval(fs.readFileSync(path.join(root, 'shared/engine.js'), 'utf8'));
check('shared/engine.js объявил window.GamesEngine', typeof global.GamesEngine === 'object' && typeof global.GamesEngine.ready === 'function');

/* ---------- ai.js и вьюер-мок ---------- */
eval(fs.readFileSync(path.join(root, 'ai-modeller/ai.js'), 'utf8'));
check('ai.js объявил window.AI3D', typeof global.AI3D === 'object' && typeof global.AI3D.createTripoClient === 'function');

let viewerTris = 4321;
global.window.AI3DViewer = {
  createViewer() {
    return {
      loadFromArrayBuffer: async () => viewerTris,
      resetView() {},
      dispose() {},
    };
  },
};

const flush = async (rounds = 40) => {
  for (let i = 0; i < rounds; i++) await new Promise((resolve) => setTimeout(resolve, 0));
};

/* ---------- eval страницы ---------- */
eval(fs.readFileSync(path.join(root, 'ai-modeller/app.js'), 'utf8'));
await flush();
check('без ключа просит ключ', /ключ/i.test(elements.get('status').textContent), JSON.stringify(elements.get('status').textContent));
check('пилюля показывает «Ключ не подключён»', elements.get('conn-pill').textContent === 'Ключ не подключён');

/* ---------- сохранение ключа ---------- */
console.log('\n1. Сохраняем ключ и проверяем баланс');
elements.get('key-input').value = 'tsk_test1234567890abcdef';
elements.get('proxy-input').value = '';
elements.get('key-form').dispatch('submit', { preventDefault() {} });
await flush();
check('ключ сохранён в localStorage', store.get('ai3d.tripo.key') === 'tsk_test1234567890abcdef');
check('пилюля «Ключ подключён»', elements.get('conn-pill').textContent === 'Ключ подключён', elements.get('conn-pill').textContent);
check('баланс показан', /250/.test(elements.get('conn-balance').textContent), elements.get('conn-balance').textContent);

/* ---------- генерация по тексту ---------- */
console.log('\n2. «Сгенерировать» по тексту');
elements.get('prompt').value = 'стул';
elements.get('make-text').click();
await flush(60);
check('задача ушла в Tripo', fetchCalls.some((c) => c.includes('POST') && c.includes('/generation/text-to-model')), fetchCalls.join(' | '));
check('опрос tasks/task-1 прошёл', taskPolls >= 1);
check('результат раскрыт', elements.get('result').hidden === false);
check('треугольники из вьюера', elements.get('stat-tris').textContent === '4321', elements.get('stat-tris').textContent);
check('кредиты списаны показаны', elements.get('stat-credits').textContent === '20', elements.get('stat-credits').textContent);
check('PNG-рендер подключён', elements.get('download-render').href === CDN_RENDER, elements.get('download-render').href);

/* ---------- скачивание .GLB ---------- */
console.log('\n3. Скачиваем .GLB');
elements.get('download-glb').click();
await flush();
check('.GLB ушёл в скачивание', downloads.length === 1 && downloads[0].name === 'stul.glb', downloads.map((d) => d.name).join(','));

/* ---------- вкладки ---------- */
console.log('\n4. Вкладки');
elements.get('tab-btn-photo').click();
check('вкладка «Фото» открыта', elements.get('tab-photo').hidden === false && elements.get('tab-text').hidden === true);
elements.get('tab-btn-free').click();
check('вкладка «Без ключа» открыта, остальные скрыты', elements.get('tab-free').hidden === false && elements.get('tab-text').hidden === true && elements.get('tab-photo').hidden === true);
check('кнопка «Без ключа» активна', elements.get('tab-btn-free').classList.contains('is-active'));
elements.get('tab-btn-text').click();
check('вкладка «Текст» вернулась', elements.get('tab-text').hidden === false && elements.get('tab-photo').hidden === true && elements.get('tab-free').hidden === true);

/* ---------- офлайн-черновик ---------- */
console.log('\n5. Офлайн-черновик (RatCore)');
elements.get('off-prompt').value = 'стул';
elements.get('off-make').click();
await flush(80);
check('черновик собран', /Черновик/.test(elements.get('off-status').textContent), elements.get('off-status').textContent);
check('кнопки скачивания открылись', elements.get('off-downloads').hidden === false);
elements.get('off-gltf').click();
check('.glTF ушёл в скачивание', downloads.some((d) => d.name === 'stul.gltf'), downloads.map((d) => d.name).join(','));
elements.get('off-obj').click();
check('.OBJ ушёл в скачивание', downloads.some((d) => d.name === 'stul.obj'), downloads.map((d) => d.name).join(','));

/* ---------- авто-ретранслятор при закрытом прямом доступе ---------- */
console.log('\n6. Авто-ретранслятор (прямой fetch падает)');
directBlocked = true;
elements.get('key-check').click();
await flush();
check('ушли на ретранслятор', fetchCalls.some((c) => c.includes(RELAY)), fetchCalls.slice(-4).join(' | '));
check('ключ снова подключён через ретранслятор', elements.get('conn-pill').textContent === 'Ключ подключён', elements.get('conn-pill').textContent);

console.log(`\n════ ИИ-МОДЕЛЕР · v3 (браузерный стенд): ${passed} прошло, ${failed} упало ════`);
process.exit(failed ? 1 : 0);
