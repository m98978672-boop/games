#!/usr/bin/env node
/* Проверка ai-modeller «нажми кнопку — движок работает» без браузера.

   Подсовываем странице минимальный DOM и настоящий ratcore.bundle.js:
   app.js — обычный скрипт, и он обязан после eval():
     1. загрузить движок (window.GamesEngine → RatCore),
     2. по кнопке «Сделать 3D» собрать «стул» через build.auto,
     3. отрисовать снимок (build.snapshot → slicing канвасом → img.src),
     4. скачать .glTF / .OBJ через engine.call(threejs, …).

   Этого нет в page-calls.mjs (там — контракт движка в Node), и без этого
   слоя браузерные опечатки (#id, classList, canvas) уехали бы в прод тихо.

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
    setAttribute(k, v) { this[k] = String(v); },
    getAttribute(k) { return this[k]; },
    appendChild(child) { this.children.push(child); child.parentElement = el; return child; },
    remove() { const p = el.parentElement; if (p) p.removeChild(el); },
    removeChild(child) { const i = el.children.indexOf(child); if (i >= 0) el.children.splice(i, 1); return child; },
    addEventListener(type, fn) { (listeners[type] ||= []).push(fn); },
    removeEventListener() {},
    dispatch(type, ev = {}) { for (const fn of listeners[type] || []) fn(ev); },
    click() { el.dispatch('click', { preventDefault() {} }); },
    getBoundingClientRect() { return { width: 100, height: 100, left: 0, top: 0 }; },
    getContext() {
      return {
        fillStyle: '#fff',
        drawImage() {},
        fillRect() {},
        clearRect() {},
      };
    },
    toDataURL() { return 'data:image/png;base64,QUJD'; },
  };
  return el;
}

const IDS = [
  'status', 'chips', 'tab-btn-text', 'tab-btn-photo', 'tab-text', 'tab-photo',
  'photo-slots', 'make-text', 'prompt', 'make-photo', 'resolution',
  'download-gltf', 'download-obj', 'download-stl', 'result',
  'stat-name', 'stat-source', 'stat-tris', 'stat-verts', 'stat-defects',
  'stat-watertight', 'view-front', 'view-iso', 'view-top',
  'gallery-grid', 'gallery-loading',
];
for (const id of IDS) elements.set(id, makeEl(id.startsWith('view-') ? 'img' : 'div', id));

elements.get('prompt').tagName = 'INPUT';
elements.get('resolution').tagName = 'SELECT';
elements.get('resolution').value = '48';
elements.get('make-text').className = 'btn-generate';
elements.get('make-photo').className = 'btn-generate';
elements.get('download-gltf').className = 'btn-generate btn-small';
elements.get('download-obj').className = 'btn-ghost btn-small';
elements.get('download-stl').className = 'btn-ghost btn-small';
elements.get('result').hidden = true;

const body = makeEl('body');
const primaryButtons = ['make-text', 'make-photo', 'download-gltf', 'download-obj', 'download-stl'].map((id) => elements.get(id));

global.window = global;
global.document = {
  readyState: 'complete',
  body,
  querySelector(sel) {
    if (sel.startsWith('#')) return elements.get(sel.slice(1)) || null;
    return null; // динамические селекты/спаны не нужны этому тесту
  },
  querySelectorAll(sel) {
    if (sel === '.btn-primary' || sel === '.btn-generate') return primaryButtons;
    return [];
  },
  createElement(tag) {
    const el = makeEl(tag);
    if (tag === 'a') {
      el.click = () => {
        if (!el.download) return;
        const blob = global.__lastBlob;
        downloads.push({ name: el.download, text: blob ? blob.text : '' });
      };
    }
    return el;
  },
  addEventListener() {},
  dispatchEvent() { return true; },
};

class FakeImage {
  constructor() { this._src = ''; this.onload = null; this.onerror = null; this.width = 960; this.height = 320; }
  set src(v) { this._src = v; setTimeout(() => { if (this.onload) this.onload(); }, 0); }
  get src() { return this._src; }
}
global.Image = FakeImage;
global.URL.createObjectURL = (blob) => { global.__lastBlob = blob; return 'blob:fake'; };
global.URL.revokeObjectURL = () => {};
class FakeBlob {
  constructor(parts, opts) { this.text = (parts || []).map(String).join(''); this.type = opts && opts.type; }
}
global.Blob = FakeBlob;

/* ---------- настоящая страница и движок ---------- */
const bundlePath = path.join(root, 'ratcore/ratcore.bundle.js');
check('бандл движка на месте', fs.existsSync(bundlePath), bundlePath);
eval(fs.readFileSync(bundlePath, 'utf8'));
check('бандл объявил window.RatCore', typeof global.RatCore === 'object' && typeof global.RatCore.createEngine === 'function');

eval(fs.readFileSync(path.join(root, 'shared/engine.js'), 'utf8'));
check('shared/engine.js объявил window.GamesEngine', typeof global.GamesEngine === 'object' && typeof global.GamesEngine.ready === 'function');

const flush = async (rounds = 40) => {
  for (let i = 0; i < rounds; i++) {
    await new Promise((resolve) => setTimeout(resolve, 0));
  }
};

/* ---------- eval страницы ---------- */
eval(fs.readFileSync(path.join(root, 'ai-modeller/app.js'), 'utf8'));
await flush();
check('движок отметился готовым в статусной строке', /Движок готов/.test(elements.get('status').textContent), elements.get('status').textContent);
check('12 чипов-подсказок создано', elements.get('chips').children.length === 12);

/* ---------- «по тексту»: стул ---------- */
elements.get('prompt').value = 'стул';
console.log('\n2. Жмём «Сделать 3D»');
elements.get('make-text').click();
await flush();
check('результат раскрыт', elements.get('result').hidden === false);
check('в статистике — реальное число треугольников', /^[0-9]+$/.test(elements.get('stat-tris').textContent) && Number(elements.get('stat-tris').textContent) > 50, elements.get('stat-tris').textContent);
check('оболочка помечена закрытой', /закрытая/.test(elements.get('stat-watertight').textContent), elements.get('stat-watertight').textContent);
check('снимок лёг в картинку изометрии', String(elements.get('view-iso').src || '').startsWith('data:image/png'), String(elements.get('view-iso').src).slice(0, 40));

/* ---------- скачивание ---------- */
console.log('\n3. Скачиваем .glTF и .OBJ');
elements.get('download-gltf').click();
check('.glTF ушёл в скачивание', downloads.length === 1 && downloads[0].name === 'stul.gltf', downloads.map((d) => d.name).join(','));
if (downloads[0]) {
  let parsed = null;
  try { parsed = JSON.parse(downloads[0].text); } catch { /* оставляем null */ }
  check('это glTF 2.0', parsed && parsed.asset && parsed.asset.version === '2.0', downloads[0].text.slice(0, 60));
}
elements.get('download-obj').click();
check('.OBJ ушёл в скачивание', downloads.length === 2 && downloads[1].name === 'stul.obj', downloads.map((d) => d.name).join(','));
check('OBJ несёт грани', downloads[1] && /^f /m.test(downloads[1].text), '');
elements.get('download-stl').click();
check('.STL ушёл в скачивание', downloads.length === 3 && downloads[2].name === 'stul.stl', downloads.map((d) => d.name).join(','));
check('STL — solid c гранями', downloads[2] && /^solid /.test(downloads[2].text) && /facet normal/.test(downloads[2].text), '');

console.log('\n4. Галерея: 12 живых карточек после загрузки');
await flush(120);
check('12 карточек в сетке', elements.get('gallery-grid').children.length === 12, String(elements.get('gallery-grid').children.length));

console.log(`\n════ ИИ-МОДЕЛЕР (браузерный стенд): ${passed} прошло, ${failed} упало ════`);
process.exit(failed ? 1 : 0);
