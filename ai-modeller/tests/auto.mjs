#!/usr/bin/env node
/* Проверка «одна кнопка» (hf-auto.js) без браузера и сети.

   Мокаем: document/окно, fetch (Hugging Face Space API), скачивание.
   Проверяем:
     1. до предупреждения сеть НЕ трогается;
     2. конвейер: upload → call/preprocess_image → call/generate_glb → SSE → .GLB скачан;
     3. ошибка upload → понятное сообщение + ссылка на запасной путь;
     4. «Отмена» в диалоге тоже не ходит в сеть.

   Запуск: node ai-modeller/tests/auto.mjs                            */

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

/* ---------- сеть: мок Hugging Face Space ---------- */
const SPACE = 'https://microsoft-trellis-2.hf.space'; // живой Space TRELLIS.2 (Microsoft, MIT)
const RELAY = 'https://cuhfnzgytndyntpbnbda.supabase.co/functions/v1/hf3d';
const CDN_GLB = 'https://cdn.test/hunyuan3d.glb';
const fetchCalls = [];
let failUpload = false;
let directBlocked = false;   // «в этой сети HF закрыт» — любой fetch к SPACE кидает TypeError
let directNotFound = false;  // Space отвечает 404 на upload (как было на huggingface.co)
let failRelay = false;       // ретранслятор тоже недоступен/сломан

function jsonResponse(payload, status = 200) {
  return {
    ok: status >= 200 && status < 300,
    status,
    json: async () => payload,
    text: async () => JSON.stringify(payload),
    blob: async () => new Blob(['glb-bytes'], { type: 'model/gltf-binary' }),
  };
}

async function fetchMock(url, init = {}) {
  const method = (init.method || 'GET').toUpperCase();
  const u = String(url);
  fetchCalls.push(`${method} ${u}`);
  if (directBlocked && u.startsWith(SPACE)) throw new TypeError('Failed to fetch');
  if (failRelay && u === RELAY) return jsonResponse({ ok: false, error: 'relay down' }, 500);
  if (u === RELAY) {
    const body = JSON.parse(init.body || '{}');
    if (body.action === 'generate') return jsonResponse({ ok: true, event_id: 'evt-r1', upstream: SPACE, api: 'generate_glb', fileIndex: 0 });
    if (body.action === 'wait') {
      const outputs = [
        { path: '/tmp/g/white_mesh.glb', url: '/tmp/g/white_mesh.glb' },
        '<html></html>',
        { faces: 10000 },
        123456,
      ];
      return jsonResponse({ ok: true, done: true, outputs });
    }
    if (body.action === 'file') return { ok: true, status: 200, blob: async () => new Blob(['glb-bytes'], { type: 'model/gltf-binary' }) };
    return jsonResponse({ ok: false, error: 'unknown action' }, 400);
  }
  if (directNotFound && u === `${SPACE}/gradio_api/upload`) return jsonResponse({ error: 'not found' }, 404);
  if (failUpload && u === `${SPACE}/gradio_api/upload`) return jsonResponse({ error: 'busy' }, 503);
  if (u === `${SPACE}/gradio_api/upload`) return jsonResponse(['/tmp/gradio/abc/photo.png']);
  if (u === `${SPACE}/gradio_api/call/preprocess_image`) return jsonResponse({ event_id: 'evt-pre' });
  if (u === `${SPACE}/gradio_api/call/preprocess_image/evt-pre`) {
    const pre = [{ path: '/tmp/gradio/p/image.png', url: 'https://microsoft-trellis-2.hf.space/gradio_api/file=/tmp/gradio/p/image.png', meta: { _type: 'gradio.FileData' } }];
    return { ok: true, status: 200, text: async () => `event: complete\ndata: ${JSON.stringify(pre)}\n\n` };
  }
  if (u === `${SPACE}/gradio_api/call/generate_glb`) return jsonResponse({ event_id: 'evt-1' });
  if (u === `${SPACE}/gradio_api/call/generate_glb/evt-1`) {
    const outputs = [
      { path: '/tmp/g/trellis2.glb', url: CDN_GLB },
    ];
    return { ok: true, status: 200, text: async () => `event: complete\ndata: ${JSON.stringify(outputs)}\n\n` };
  }
  if (u === CDN_GLB) return { ok: true, status: 200, blob: async () => new Blob(['glb-bytes'], { type: 'model/gltf-binary' }) };
  return jsonResponse({ error: 'unexpected url: ' + u }, 500);
}
global.fetch = fetchMock;

/* ---------- минимальный DOM ---------- */
const downloads = [];
const elements = new Map();

function makeEl(tag = 'div', id = '') {
  const listeners = {};
  const el = {
    tagName: String(tag).toUpperCase(),
    id, className: '', children: [], dataset: {}, style: {}, hidden: false, disabled: false,
    value: '', type: '', download: '', href: '', target: '', rel: '', files: null,
    textContent: '', innerHTML: '',
    focus() {},
    addEventListener(type, fn) { (listeners[type] ||= []).push(fn); },
    removeEventListener() {},
    dispatch(type, ev = {}) { for (const fn of listeners[type] || []) fn(ev); },
    click() { el.dispatch('click', { preventDefault() {}, target: el }); },
    appendChild(child) { this.children.push(child); child.parentElement = el; return child; },
    remove() {},
    classList: {
      add(c) { if (!el.className.split(' ').includes(c)) el.className = (el.className + ' ' + c).trim(); },
      remove(c) { el.className = el.className.split(' ').filter((x) => x && x !== c).join(' '); },
      toggle(c, force) {
        const has = el.className.split(' ').includes(c);
        const want = force === undefined ? !has : Boolean(force);
        if (want) this.add(c); else this.remove(c);
        return want;
      },
      contains(c) { return el.className.split(' ').includes(c); },
    },
  };
  return el;
}

const IDS = [
  'auto-make', 'auto-status', 'auto-progress', 'auto-stage', 'auto-time', 'auto-bar',
  'auto-modal', 'auto-cancel', 'auto-confirm', 'auto-photo',
];
for (const id of IDS) elements.set(id, makeEl(id === 'auto-photo' ? 'input' : 'div', id));

const body = makeEl('body');

global.window = global;
global.self = global;
global.document = {
  readyState: 'complete',
  body,
  getElementById(id) { return elements.get(id) || null; },
  createElement(tag) {
    const el = makeEl(String(tag).toLowerCase() === 'a' ? 'a' : tag);
    if (String(tag).toLowerCase() === 'a') {
      el.click = () => { if (el.download) downloads.push({ name: el.download, blob: global.__lastBlob || null, href: el.href }); };
    }
    return el;
  },
  addEventListener() {},
};

global.URL.createObjectURL = (blob) => { global.__lastBlob = blob; return 'blob:fake'; };
global.URL.revokeObjectURL = () => {};

const flush = async (rounds = 30) => {
  for (let i = 0; i < rounds; i++) await new Promise((r) => setTimeout(r, 0));
};

/* ---------- загружаем скрипт ---------- */
eval(fs.readFileSync(path.join(root, 'ai-modeller/hf-auto.js'), 'utf8'));

/* ---------- 1. до предупреждения сеть пуста ---------- */
console.log('\n1. Сначала предупреждение');
check('скрипт объявил window.AI3DAuto', typeof global.AI3DAuto === 'object' && typeof global.AI3DAuto.boot === 'function');
elements.get('auto-make').click();
check('диалог предупреждения показан', elements.get('auto-modal').hidden === false);
check('до согласия сеть НЕ трогалась', fetchCalls.length === 0, fetchCalls.join(' | '));

/* ---------- 2. отмена не ходит в сеть ---------- */
console.log('\n2. «Отмена»');
elements.get('auto-cancel').click();
check('диалог закрыт', elements.get('auto-modal').hidden === true);
check('сеть по-прежнему пуста', fetchCalls.length === 0);

/* ---------- 3. подтверждаем, выбираем фото — всё само ---------- */
console.log('\n3. Конвейер upload → preprocess_image → generate_glb → .GLB');
elements.get('auto-make').click();
elements.get('auto-confirm').click();
check('диалог скрыт после «Начать»', elements.get('auto-modal').hidden === true);

const file = new File([new Uint8Array([137, 80, 78, 71])], 'chair.png', { type: 'image/png' });
const photo = elements.get('auto-photo');
photo.files = [file];
photo.dispatch('change');
await flush(60);

check('фото ушло в upload', fetchCalls.some((c) => c.startsWith('POST') && c.endsWith('/gradio_api/upload')), fetchCalls.join(' | '));
check('запущена подготовка (preprocess_image)', fetchCalls.some((c) => c === `POST ${SPACE}/gradio_api/call/preprocess_image`), fetchCalls.join(' | '));
check('запущена generate_glb', fetchCalls.some((c) => c === `POST ${SPACE}/gradio_api/call/generate_glb`), fetchCalls.join(' | '));
check('получен SSE-поток результата', fetchCalls.some((c) => c.endsWith('/call/generate_glb/evt-1')), fetchCalls.join(' | '));
check('.GLB скачан', downloads.length === 1 && downloads[0].name === 'trellis2.glb', JSON.stringify(downloads));
check('статус «Готово»', /Готово/.test(elements.get('auto-status').textContent), elements.get('auto-status').textContent);
check('прогресс скрыт в конце', elements.get('auto-progress').hidden === true);
check('при рабочем прямом пути ретранслятор НЕ вызывался', !fetchCalls.some((c) => c.includes('supabase.co')), fetchCalls.join(' | '));

/* ---------- 3b. прямой путь ответил 404 → автоматически через ретранслятор ---------- */
console.log('\n3b. Прямой путь HTTP 404 → .GLB приходит через ретранслятор');
directNotFound = true;
downloads.length = 0;
fetchCalls.length = 0;
elements.get('auto-status').hidden = true;

elements.get('auto-make').click();
elements.get('auto-confirm').click();
photo.files = [file];
photo.dispatch('change');
await flush(80);

check('прямой upload пробовался первым', fetchCalls[0] && fetchCalls[0].includes('hf.space'), fetchCalls.join(' | '));
check('ретранслятор вызван после 404', fetchCalls.some((c) => c === `POST ${RELAY}`), fetchCalls.join(' | '));
check('.GLB скачан через ретранслятор', downloads.length === 1 && downloads[0].name === 'trellis2.glb', JSON.stringify(downloads));
check('статус «Готово»', /Готово/.test(elements.get('auto-status').textContent), elements.get('auto-status').textContent);
directNotFound = false;

/* ---------- 4. HF закрыт в сети → ретранслятор спасает ---------- */
console.log('\n4. Сеть к Hugging Face закрыта → .GLB приходит через ретранслятор');
directBlocked = true;
downloads.length = 0;
fetchCalls.length = 0;
elements.get('auto-status').hidden = true;

elements.get('auto-make').click();
elements.get('auto-confirm').click();
photo.files = [file];
photo.dispatch('change');
await flush(80);

check('ретранслятор вызван', fetchCalls.some((c) => c === `POST ${RELAY}`), fetchCalls.join(' | '));
check('.GLB скачан через ретранслятор', downloads.length === 1 && downloads[0].name === 'trellis2.glb', JSON.stringify(downloads));
check('статус «Готово»', /Готово/.test(elements.get('auto-status').textContent), elements.get('auto-status').textContent);

/* ---------- 5. и прямой путь, и ретранслятор недоступны → честный текст ---------- */
console.log('\n5. И HF, и ретранслятор недоступны → честный текст с запасным путём');
failRelay = true;
downloads.length = 0;
fetchCalls.length = 0;
elements.get('auto-status').hidden = true;

elements.get('auto-make').click();
elements.get('auto-confirm').click();
photo.files = [file];
photo.dispatch('change');
await flush(80);

check('ошибка показана пользователю', /Не получилось/.test(elements.get('auto-status').textContent), elements.get('auto-status').textContent);
check('запасной путь упомянут (ключ Tripo3D)', /Tripo3D|ключ/i.test(elements.get('auto-status').textContent), elements.get('auto-status').textContent);
check('.GLB НЕ скачан', downloads.length === 0);

console.log(`\n════ ИИ-МОДЕЛЕР · одна кнопка: ${passed} прошло, ${failed} упало ════`);
process.exit(failed ? 1 : 0);
