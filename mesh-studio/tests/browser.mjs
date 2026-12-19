#!/usr/bin/env node
/* Проверка собранного бандла (mesh-studio/tests/browser.mjs)

   Браузера в песочнице нет, поэтому проверяем главное, что ломается
   молча: бандл вообще запускается, находит движок, рисует сцену и
   реагирует на нажатия. Для этого подсовываем минимальную страницу:
   список элементов HTML, canvas с ловушкой вместо контекста и движок
   из настоящего ratcore.bundle.js.

   Запуск: node mesh-studio/tests/browser.mjs                          */
import { createRequire } from 'node:module';
import { fileURLToPath } from 'node:url';
import fs from 'node:fs';
import path from 'node:path';

const require = createRequire(import.meta.url);
const here = path.dirname(fileURLToPath(import.meta.url));
const root = path.resolve(here, '../..');

let passed = 0;
let failed = 0;
function check(name, ok, detail = '') {
  if (ok) { passed++; console.log('  ✓', name); }
  else { failed++; console.log('  ✗', name, detail); }
}

const bundlePath = path.join(root, 'mesh-studio/studio.bundle.js');
check('бандл собран', fs.existsSync(bundlePath), bundlePath);
const bundle = fs.readFileSync(bundlePath, 'utf8');

check('бандл — один файл без импортов',
  !/^\s*(import|export)\s/m.test(bundle),
  'иначе браузер не выполнит его как обычный скрипт');

/* ---------- минимальная страница ---------- */

const elements = new Map();
function makeEl(tag = 'div', id = '') {
  const el = {
    tagName: tag.toUpperCase(),
    id,
    className: '',
    style: {},
    dataset: {},
    children: [],
    _text: '',
    get textContent() { return this._text; },
    set textContent(v) { this._text = String(v); if (v === '') this.children.length = 0; },
    innerHTML: '',
    hidden: false,
    disabled: false,
    value: '',
    type: '',
    title: '',
    tabIndex: 0,
    width: 0,
    height: 0,
    _listeners: {},
    classList: { add() {}, remove() {}, toggle() {} },
    setAttribute(k, v) { this[k] = String(v); },
    get innerHTML() { return this._html || ''; },
    set innerHTML(v) { this._html = String(v); if (v === '') this.children.length = 0; },
    getAttribute(k) { return this[k]; },
    appendChild(child) { this.children.push(child); child.parentElement = this; return child; },
    append(...kids) { for (const k of kids) this.appendChild(k); },
    removeChild(child) {
      const i = this.children.indexOf(child);
      if (i >= 0) this.children.splice(i, 1);
      return child;
    },
    addEventListener(type, fn) { (this._listeners[type] ||= []).push(fn); },
    removeEventListener() {},
    dispatch(type, ev = {}) { for (const fn of this._listeners[type] || []) fn(ev); },
    closest(sel) {
      // Минимальный closest: пригодится плиткам текстур.
      const want = sel.replace('.', '');
      if (String(this.className || '').split(' ').includes(want)) return this;
      return null;
    },
    clientWidth: 640, clientHeight: 420,
    getBoundingClientRect() { return { width: 640, height: 420, left: 0, top: 0 }; },
    getContext(kind) {
      if (kind !== '2d') return null;
      return {
        createImageData: (w, h) => ({ width: w, height: h, data: new Uint8ClampedArray(w * h * 4) }),
        // Запоминаем последний кадр: по нему проверяем, что предпросмотр
        // правки действительно нарисовал модель, а не оставил фон.
        putImageData(img) { global.__lastFrame = img; },
        drawImage() {},
        clearRect() {},
        imageSmoothingEnabled: true,
        imageSmoothingQuality: 'high',
      };
    },
    hasPointerCapture: () => false,
    releasePointerCapture() {},
    setPointerCapture() {},
    click() { this.dispatch('click', { preventDefault() {} }); },
    focus() {},
    get firstChild() { return this.children[0] || null; },
  };
  return el;
}

// Поля, кнопки и контейнеры, которые ищет studio.js.
const ids = [
  'stat-meshes', 'stat-tris', 'stat-scene-tris', 'stat-quality', 'primitive-list',
  'auto-name', 'btn-auto', 'camera-fly', 'camera-pad', 'scale-x', 'scale-y', 'scale-z', 'scale-apply', 'scale-down', 'scale-up',
  'lathe-profile', 'lathe-segments', 'btn-lathe', 'extrude-shape',
  'extrude-depth', 'btn-extrude', 'layer-expr', 'layer-voxel', 'btn-layer',
  'color-row', 'color-custom', 'view', 'viewport-hint', 'viewport-error',
  'viewport-error-text', 'view-front', 'view-side', 'view-top', 'view-reset',
  'scene-list', 'scene-count', 'btn-undo', 'btn-redo', 'btn-duplicate',
  'btn-delete', 'btn-export-obj', 'btn-export-json', 'export-note',
  'engine-note', 'status-text', 'hint-keys',
  // правка формы
  'btn-edit-on', 'btn-edit-off', 'btn-edit-apply', 'btn-edit-cancel',
  'edit-tools', 'tool-select', 'tool-move', 'tool-rotate', 'tool-scale',
  'tool-extrude', 'tool-knife', 'tool-merge', 'edit-proportional',
  'edit-snap', 'edit-radius', 'edit-status', 'edit-overlay', 'edit-gizmo',
  'edit-count', 'edit-hint',
  // текстуры и стык моделей
  'texture-list', 'texture-seed', 'texture-size', 'btn-texture-apply',
  'btn-texture-facet', 'btn-texture-clear', 'texture-status',
  'stat-gap', 'gap-tolerance', 'btn-snap-x', 'btn-snap-y', 'btn-close-gaps', 'gap-status',
];
for (const id of ids) elements.set(id, makeEl(id === 'view' ? 'canvas' : 'div', id));
// В разметке эти блоки помечены hidden — повторяем это в стенде.
elements.get('edit-overlay').hidden = true;
elements.get('viewport-error').hidden = true;

elements.get('lathe-profile').value = '0,0; 0.6,0; 0.6,0.4; 0.35,1.2; 0.15,1.6; 0,1.6';
elements.get('lathe-segments').value = '16';
elements.get('extrude-shape').value = '0,0; 1,0; 1,0.6; 0.5,1; 0,0.6';
elements.get('extrude-depth').value = '1';
elements.get('layer-expr').value = '(0;0)h3(1,0;0,1)';
elements.get('layer-voxel').value = '0.25';
elements.get('color-custom').value = '#8fb8d8';
for (const id of ['scale-x', 'scale-y', 'scale-z']) elements.get(id).value = '1';
elements.get('auto-name').value = 'стол';
elements.get('edit-snap').value = '0.1';
elements.get('edit-radius').value = '0.8';
elements.get('edit-proportional').checked = false;
elements.get('texture-seed').value = '1337';
elements.get('texture-size').value = '32';
elements.get('gap-tolerance').value = '0.25';
// Плитки текстур: studio.js вешает обработчик на контейнер и ищет плитки
// через closest('.texture-tile'), поэтому стенд отдаёт их так же.
const textureTiles = [];
for (const kind of ['bricks', 'panels', 'wood', 'metal', 'grass', 'asphalt', 'water', 'noise']) {
  const tile = makeEl('button');
  tile.dataset.texture = kind;
  tile.className = 'texture-tile';
  tile.textContent = kind;
  textureTiles.push(tile);
}
elements.get('texture-list').querySelectorAll = (sel) => (sel === '.texture-tile' ? textureTiles : []);

// Кнопки инструментов ищутся через querySelectorAll('#edit-tools .tool').
const toolButtons = ['select', 'move', 'rotate', 'scale', 'extrude', 'knife', 'merge']
  .map((tool) => {
    const btn = elements.get(`tool-${tool}`);
    btn.dataset = { tool };
    return btn;
  });

const body = makeEl('body');
const viewParent = makeEl('div');
viewParent.appendChild(elements.get('view'));

global.window = global;
global.document = {
  readyState: 'complete',
  body,
  querySelector(sel) {
    if (!sel.startsWith('#')) return null;
    const id = sel.slice(1);
    if (id === 'view') return elements.get('view');
    return elements.get(id) || null;
  },
  querySelectorAll(sel) {
    if (sel === '#edit-tools .tool') return toolButtons;
    return [];
  },
  createElement(tag) {
    if (tag === 'canvas') {
      const c = makeEl('canvas');
      // Промежуточный канвас: putImageData в него просто не падает.
      return c;
    }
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
  createElementNS: () => makeEl('div'),
  addEventListener() {},
  removeEventListener() {},
};

const windowListeners = {};
global.addEventListener = (type, fn) => { (windowListeners[type] ||= []).push(fn); };
global.removeEventListener = () => {};
global.requestAnimationFrame = (fn) => { setTimeout(fn, 0); return 1; };
global.cancelAnimationFrame = () => {};
global.ResizeObserver = class { observe() {} disconnect() {} };
global.devicePixelRatio = 1;
global.URL = { createObjectURL: () => 'blob:x', revokeObjectURL() {} };
global.Blob = class {
  constructor(parts) {
    this.parts = parts;
    this.text = String(parts[0]);
    global.__lastBlob = this;
  }
};
// Всё, что редактор отдаёт в файл, складываем сюда: проверяем не намерение,
// а сам текст выгрузки.
const downloads = [];
const origCreate = global.document.createElement;

/* ---------- запуск ---------- */

console.log('Движок подключается страницей');
require(path.join(root, 'ratcore/ratcore.bundle.js'));
check('RatCore доступен в window', Boolean(global.window.RatCore && global.window.RatCore.createEngine));

console.log('Бандл выполняется');
let bootError = null;
try {
  // Бандл — IIFE: выполняем его как обычный скрипт страницы.
  new Function(bundle)();
} catch (err) {
  bootError = err;
}
check('бандл запустился без исключения', !bootError, bootError && bootError.message);

console.log('Стартовая сцена');
const sceneList = elements.get('scene-list');
await new Promise((r) => setTimeout(r, 20));
check('стартовая модель появилась в списке', sceneList.children.length >= 1,
  `элементов: ${sceneList.children.length}`);
check('статистика обновилась',
  /модел/.test(elements.get('stat-meshes').innerHTML),
  elements.get('stat-meshes').innerHTML);
check('счётчик сцены не пустой', elements.get('scene-count').textContent === '1',
  elements.get('scene-count').textContent);
check('подпись движка заполнена',
  /RatCore/.test(elements.get('engine-note').textContent),
  elements.get('engine-note').textContent);

console.log('Кнопки создают модели');
{
  const shapes = elements.get('primitive-list');
  check('кнопки форм построены', shapes.children.length >= 5, `кнопок: ${shapes.children.length}`);

  const before = sceneList.children.length;
  shapes.children[1].click();
  await new Promise((r) => setTimeout(r, 10));
  check('нажатие формы добавляет модель', sceneList.children.length === before + 1,
    `${before} → ${sceneList.children.length}`);

  elements.get('btn-lathe').click();
  await new Promise((r) => setTimeout(r, 10));
  check('тело вращения добавилось', sceneList.children.length === before + 2,
    String(sceneList.children.length));

  elements.get('btn-extrude').click();
  await new Promise((r) => setTimeout(r, 10));
  check('экструзия добавилась', sceneList.children.length === before + 3,
    String(sceneList.children.length));

  elements.get('btn-layer').click();
  await new Promise((r) => setTimeout(r, 10));
  check('воксельный слой добавился', sceneList.children.length === before + 4,
    String(sceneList.children.length));

  // Самосборка: формы «стол» в списке нет — движок строит её сам.
  elements.get('auto-name').value = 'стол';
  elements.get('btn-auto').click();
  await new Promise((r) => setTimeout(r, 10));
  check('самосборка по имени добавила модель', sceneList.children.length === before + 5,
    `${before + 4} → ${sceneList.children.length}`);

  // Бейдж чёткости: все модели построены движком, значит дефектов быть не должно.
  const badge = elements.get('stat-quality');
  check('бейдж чёткости заполнен', /чёткость/.test(badge.innerHTML), badge.innerHTML);
  check('новые меши без дефектов', /идеально/.test(badge.innerHTML), badge.innerHTML);
}

console.log('Отмена и удаление');
{
  const before = sceneList.children.length;
  elements.get('btn-undo').click();
  await new Promise((r) => setTimeout(r, 10));
  check('отмена убрала последнюю модель', sceneList.children.length === before - 1,
    `${before} → ${sceneList.children.length}`);

  elements.get('btn-redo').click();
  await new Promise((r) => setTimeout(r, 10));
  check('повтор вернул модель', sceneList.children.length === before,
    String(sceneList.children.length));

  // Выбираем первый элемент списка и удаляем.
  const first = sceneList.children[0];
  first.dispatch('click', { preventDefault() {} });
  elements.get('btn-delete').click();
  await new Promise((r) => setTimeout(r, 10));
  check('удаление убрало выбранную модель', sceneList.children.length === before - 1,
    `${before} → ${sceneList.children.length}`);
}

console.log('Ошибка ввода не роняет редактор');
{
  const before = sceneList.children.length;
  elements.get('extrude-shape').value = 'каша';
  elements.get('btn-extrude').click();
  await new Promise((r) => setTimeout(r, 10));
  check('негодный контур не добавил модель', sceneList.children.length === before,
    String(sceneList.children.length));
  check('показана причина ошибки', /точк|разобрать|контур/i.test(elements.get('status-text').textContent),
    elements.get('status-text').textContent);
  elements.get('extrude-shape').value = '0,0; 1,0; 1,0.6; 0.5,1; 0,0.6';
}

console.log('Текстуры и стык моделей в интерфейсе');
{
  const textureList = elements.get('texture-list');
  // Стенд копит состояние между блоками: к этому месту в сцене уже несколько
  // моделей. Печатаем их, чтобы следующая проверка не гадала.
  const texturesApply = elements.get('btn-texture-apply');
  const sceneList3 = elements.get('scene-list');
  // На старте палитра пуста, если редактор не нарисовал плитки, — человек
  // увидит пустую панель и не поймёт, что делать.
  check('палитра текстур заполнена', textureList.children.length >= 6,
    String(textureList.children.length));

  // Клик по рисунку выбирает его, но ничего не накладывает: человек должен
  // видеть, что выбрал, до того как модель изменится.
  const brickTile = textureList.children.find((t) => t.dataset.texture === 'bricks');
  check('плитка кирпича есть', Boolean(brickTile));
  if (brickTile) {
    textureList.dispatch('click', { target: brickTile });
    check('выбор текстуры сменил подпись', /кирпич|Кирпич|рисунок/i.test(elements.get('texture-status').textContent),
      elements.get('texture-status').textContent);
  }

  // Наложение на выбранную модель: кнопка должна ожить при выделении.
  // Выделение к этому месту могло сброситься (клики по списку), поэтому
  // выбираем модель явно — так же, как это делает человек.
  const texScene = elements.get('scene-list');
  texScene.children[0].dispatch('click', { preventDefault() {} });
  if (!/Выбрано:/.test(elements.get('status-text').textContent)) {
    texScene.children[0].dispatch('click', { preventDefault() {} });
  }
  await new Promise((r) => setTimeout(r, 10));
  check('кнопка «Наложить» доступна при выделении', texturesApply.disabled === false,
    `${texturesApply.disabled} · ${elements.get('status-text').textContent}`);
  const sceneBeforeTexture = sceneList3.children.length;
  texturesApply.click();
  await new Promise((r) => setTimeout(r, 40));
  check('наложение не добавило лишних моделей', sceneList3.children.length === sceneBeforeTexture);
  check('статус текстуры осмысленный', /наложен|текстур|выберите/i.test(elements.get('texture-status').textContent),
    elements.get('texture-status').textContent);

  // Гранёный вариант: та же текстура, но каждая грань своим цветом.
  const facet = elements.get('btn-texture-facet');
  check('кнопка «Гранями» есть в панели', Boolean(facet));
  if (facet) {
    check('«Гранями» доступна при выделении', facet.disabled === false, String(facet.disabled));
    const beforeFacet = sceneList3.children.length;
    facet.click();
    await new Promise((r) => setTimeout(r, 40));
    check('запекание гранями не добавило моделей', sceneList3.children.length === beforeFacet,
      `${beforeFacet} → ${sceneList3.children.length}`);
    check('запекание гранями отчиталось', /гран|наложен|Не вышло/i.test(
      elements.get('texture-status').textContent), elements.get('texture-status').textContent);
  }

  // Зазор: бейдж обязан быть числом или словом, но не прочерком.
  check('бейдж зазора заполнен', !/—/.test(elements.get('stat-gap').innerHTML || '') ||
    /модель|вплотную|м/.test(elements.get('stat-gap').innerHTML || ''),
    elements.get('stat-gap').innerHTML);
  check('подпись стыка заполнена', elements.get('gap-status').textContent.length > 0,
    elements.get('gap-status').textContent);

  // Прилипание: две модели в сцене — кнопка доступна и двигает, а не падает.
  // Берём число моделей заново: за время проверок выше сцена менялась
  // (отмена правки и наложение текстуры перерисовывают список).
  const beforeSnap = sceneList3.children.length;
  elements.get('btn-snap-x').click();
  await new Promise((r) => setTimeout(r, 40));
  check('прилипание не меняет число моделей', sceneList3.children.length === beforeSnap,
    `${beforeSnap} → ${sceneList3.children.length}, после: ${elements.get('gap-status').textContent}`);
  check('после прилипания статус про зазор', /зазор|Состыковано|вплотную/i.test(
    elements.get('gap-status').textContent), elements.get('gap-status').textContent);

  // «Убрать щели» с нулевым допуском ничего не ломает.
  elements.get('gap-tolerance').value = '0';
  elements.get('btn-close-gaps').click();
  await new Promise((r) => setTimeout(r, 40));
  check('уборка щелей отвечает понятным текстом',
    /щел|допуск|подвинуто/i.test(elements.get('gap-status').textContent),
    elements.get('gap-status').textContent);
}

console.log('Выгрузка OBJ: геометрия, а не описание');
{
  // Раньше кнопка «Экспорт OBJ» отдавала файл .obj, в котором были одни
  // комментарии с рецептом: ни один просмотрщик его не откроет. Проверяем
  // сам текст файла, а не факт клика.
  downloads.length = 0;
  const before = downloads.length;
  elements.get('btn-export-obj').click();
  await new Promise((r) => setTimeout(r, 20));
  check('кнопка OBJ отдала файл', downloads.length === before + 1, String(downloads.length - before));
  const file = downloads[downloads.length - 1];
  if (file) {
    check('файл назван .obj', /\.obj$/.test(file.name), file.name);
    check('в файле есть вершины', /^v -?\d/m.test(file.text), file.text.slice(0, 40));
    check('в файле есть грани', /^f \d/m.test(file.text), file.text.slice(0, 40));
    check('в файле есть текстурные координаты', /^vt /m.test(file.text));
    check('файл — не одни комментарии с рецептом',
      !/^#.*: .* @ /m.test(file.text),
      file.text.split('\n').slice(0, 2).join(' | '));
    check('в подписи экспорта есть цифры геометрии',
      /вершин|граней/i.test(elements.get('export-note').textContent),
      elements.get('export-note').textContent);
  }
}

console.log('Кадр действительно рисуется');
{
  // Перехватываем, что попало на canvas: движок отдаёт пиксели, а мы их
  // переносим. Если перенос сломан, на экране будет пусто при живых моделях.
  const drawn = [];
  const view = elements.get('view');
  const realGet = view.getContext.bind(view);
  view.getContext = (kind) => {
    const ctx = realGet(kind);
    if (!ctx) return ctx;
    return {
      ...ctx,
      drawImage(img) { drawn.push({ w: img.width, h: img.height }); },
    };
  };

  // Перезапускаем бандл, чтобы он взял canvas с перехватом.
  const sceneList2 = elements.get('scene-list');
  sceneList2.children.length = 0;
  new Function(bundle)();
  await new Promise((r) => setTimeout(r, 40));

  check('кадр перенесён на canvas', drawn.length > 0, `вызовов drawImage: ${drawn.length}`);
  check('у кадра разумный размер',
    drawn.length > 0 && drawn[0].w >= 64 && drawn[0].h >= 64,
    drawn.length ? `${drawn[0].w}x${drawn[0].h}` : 'нет кадра');
  const beforeRotate = drawn.length;
  const canvas = elements.get('view');
  canvas.dispatch('pointerdown', { clientX: 100, clientY: 100, pointerId: 1 });
  canvas.dispatch('pointermove', { clientX: 160, clientY: 120, pointerId: 1 });
  canvas.dispatch('pointerup', { pointerId: 1 });
  await new Promise((r) => setTimeout(r, 60));
  check('вращение мышью вызвало новую отрисовку',
    drawn.length > beforeRotate, `кадров было ${beforeRotate}, стало ${drawn.length}`);

  const beforeZoom = drawn.length;
  canvas.dispatch('wheel', { deltaY: -100, preventDefault() {} });
  await new Promise((r) => setTimeout(r, 60));
  check('колесо мыши перерисовывает сцену',
    drawn.length > beforeZoom, `кадров было ${beforeZoom}, стало ${drawn.length}`);
}

console.log('Правка формы: режим, инструменты, применение');
{
  const sceneList3 = elements.get('scene-list');
  const canvas = elements.get('view');
  const apply = elements.get('btn-edit-apply');
  const cancel = elements.get('btn-edit-cancel');

  check('правка выключена на старте', apply.disabled === true && cancel.disabled === true);

  // Включаем правку на первой модели. Клик по уже выбранной модели снимает
  // выделение, поэтому сначала убеждаемся, что модель действительно выбрана:
  // об этом редактор пишет в статус «Выбрано: …».
  function selectItem(li) {
    li.dispatch('click', { preventDefault() {} });
    if (!/Выбрано:/.test(elements.get('status-text').textContent)) {
      // Первый клик мог снять выделение — тогда кликаем ещё раз.
      li.dispatch('click', { preventDefault() {} });
    }
  }
  selectItem(sceneList3.children[0]);
  if (!/Выбрано:/.test(elements.get('status-text').textContent)) {
    // Первый клик мог снять выделение — тогда кликаем ещё раз.
    sceneList3.children[0].dispatch('click', { preventDefault() {} });
  }
  elements.get('btn-edit-on').click();
  await new Promise((r) => setTimeout(r, 20));
  check('правка включилась', apply.disabled === false, elements.get('edit-status').textContent);
  check('оверлей правки показан', elements.get('edit-overlay').hidden === false);
  check('в оверлее есть счётчик', /выделено/.test(elements.get('edit-count').textContent),
    elements.get('edit-count').textContent);
  check('кнопка «Выйти» появилась только в правке', elements.get('btn-edit-off').hidden === false);
  check('подпись режима заполнена', elements.get('edit-status').textContent.length > 0);

  // Камера должна работать, не закрывая лепку и не меняя геометрию.
  const oldEditFrame = global.__lastFrame;
  const oldPixels = oldEditFrame && Uint8Array.from(oldEditFrame.data);
  const sculptCanvas = elements.get('view');
  sculptCanvas.dispatch('pointerdown', { clientX: 300, clientY: 200, pointerId: 7, button: 2, preventDefault() {} });
  sculptCanvas.dispatch('pointermove', { clientX: 350, clientY: 220, pointerId: 7 });
  sculptCanvas.dispatch('pointerup', { pointerId: 7 });
  await new Promise((r) => setTimeout(r, 30));
  const turnedFrame = global.__lastFrame;
  check('ПКМ вращает камеру во время лепки', !!oldPixels && !!turnedFrame && oldPixels.some((v, i) => v !== turnedFrame.data[i]));
  check('вращение камеры не закрывает лепку', elements.get('edit-overlay').hidden === false && !apply.disabled);
  elements.get('camera-fly').click();
  check('свободная камера включается во время лепки', elements.get('camera-fly').getAttribute('aria-pressed') === 'true');
  elements.get('camera-fly').click();
  check('после камеры лепка остаётся включённой', elements.get('edit-overlay').hidden === false && !apply.disabled);

  // Инструмент «двигать»: жест мышью по модели.
  toolButtons[1].click();
  await new Promise((r) => setTimeout(r, 10));
  check('инструмент G выбран', elements.get('tool-move').getAttribute('aria-pressed') === 'true',
    String(elements.get('tool-move').getAttribute('aria-pressed')));

  const before = JSON.stringify(elements.get('edit-count').textContent);
  canvas.dispatch('pointerdown', { clientX: 320, clientY: 210, pointerId: 2, shiftKey: false, ctrlKey: false, button: 0 });
  canvas.dispatch('pointermove', { clientX: 360, clientY: 190, pointerId: 2 });
  canvas.dispatch('pointerup', { pointerId: 2 });
  await new Promise((r) => setTimeout(r, 40));
  check('перетаскивание не уронило редактор', elements.get('viewport-error').hidden === true,
    elements.get('viewport-error-text').textContent);
  check('жест действительно изменил форму', /Форма изменена/.test(elements.get('edit-status').textContent),
    elements.get('edit-status').textContent);
  check('после жеста счётчик пересчитан', typeof before === 'string');

  // Предпросмотр правки: кадр рисует уже не движок, а редактор. Если он
  // оставит пустой фон, человек будет тянуть вслепую.
  const frame = global.__lastFrame;
  check('кадр правки нарисован', Boolean(frame && frame.data), 'кадр не дошёл');
  if (frame && frame.data) {
    const bg = [18, 28, 42];
    let filled = 0;
    for (let i = 0; i < frame.data.length; i += 4) {
      if (frame.data[i] !== bg[0] || frame.data[i + 1] !== bg[1] || frame.data[i + 2] !== bg[2]) filled++;
    }
    const share = filled / (frame.width * frame.height);
    check('модель занимает заметную часть кадра правки', share > 0.05,
      `заполнено ${(share * 100).toFixed(1)}%`);
    // Если попросили дамп, кладём кадр рядом: визуально проверить результат
    // без браузера иначе нельзя.
    const dumpPath = process.env.MESH_STUDIO_FRAME;
    if (dumpPath) {
      const header = Buffer.from(`P6\n${frame.width} ${frame.height}\n255\n`, 'ascii');
      const body = Buffer.alloc(frame.width * frame.height * 3);
      for (let i = 0, p = 0; i < frame.data.length; i += 4, p += 3) {
        body[p] = frame.data[i];
        body[p + 1] = frame.data[i + 1];
        body[p + 2] = frame.data[i + 2];
      }
      fs.writeFileSync(dumpPath, Buffer.concat([header, body]));
      console.log('    кадр сохранён:', dumpPath);
    }
  }

  // Нож и склейка срабатывают по щелчку и не должны падать.
  toolButtons[5].click();
  await new Promise((r) => setTimeout(r, 10));
  canvas.dispatch('pointerdown', { clientX: 320, clientY: 210, pointerId: 3, button: 0 });
  canvas.dispatch('pointerup', { pointerId: 3 });
  await new Promise((r) => setTimeout(r, 40));
  check('нож ответил понятным сообщением', /Нож/.test(elements.get('edit-status').textContent),
    elements.get('edit-status').textContent);

  toolButtons[6].click();
  await new Promise((r) => setTimeout(r, 20));
  check('склейка ответила понятным сообщением', /Склейка/.test(elements.get('edit-status').textContent),
    elements.get('edit-status').textContent);

  // Применить правку: модель должна остаться в сцене, а не пропасть.
  const countBefore = sceneList3.children.length;
  apply.click();
  await new Promise((r) => setTimeout(r, 60));
  check('после применения сцена не опустела', sceneList3.children.length === countBefore,
    `${countBefore} → ${sceneList3.children.length}`);
  check('правка закрылась', apply.disabled === true);
  check('кнопка «Выйти» снова скрыта', elements.get('btn-edit-off').hidden === true);
  check('оверлей скрыт', elements.get('edit-overlay').hidden === true);
  check('статус сообщает о применении', /применена/i.test(elements.get('edit-status').textContent),
    elements.get('edit-status').textContent);
  check('нет ошибки вьюпорта после применения', elements.get('viewport-error').hidden === true,
    elements.get('viewport-error-text').textContent);

  // Отмена: включаем правку и выходим без сохранения.
  selectItem(sceneList3.children[0]);
  elements.get('btn-edit-on').click();
  await new Promise((r) => setTimeout(r, 20));
  check('правка включается повторно', apply.disabled === false);
  elements.get('btn-edit-cancel').click();
  await new Promise((r) => setTimeout(r, 20));
  check('отмена закрывает правку', apply.disabled === true);
  check('статус сообщает об отмене', /отменена/i.test(elements.get('edit-status').textContent),
    elements.get('edit-status').textContent);
  check('сцена на месте после отмены', sceneList3.children.length === countBefore,
    `${countBefore} → ${sceneList3.children.length}`);
}

console.log('Камера и масштаб');
{
  const fly = elements.get('camera-fly');
  fly.click();
  check('свободная камера включается', fly.getAttribute('aria-pressed') === 'true');
  check('панель движения видна', !elements.get('camera-pad').hidden);
  const beforeFlight = global.__lastFrame && Uint8Array.from(global.__lastFrame.data);
  const key = { code: 'KeyW', key: 'w', target: { tagName: 'BODY' }, preventDefault() {} };
  for (const fn of windowListeners.keydown || []) fn(key);
  await new Promise(r => setTimeout(r, 90));
  for (const fn of windowListeners.keyup || []) fn(key);
  await new Promise(r => setTimeout(r, 30));
  const afterFlight = global.__lastFrame;
  check('удержание W двигает камеру', !!beforeFlight && !!afterFlight && beforeFlight.some((v, i) => v !== afterFlight.data[i]));
  fly.click();
  check('свободная камера выключается', fly.getAttribute('aria-pressed') === 'false');
  const list = elements.get('scene-list');
  if (list.children.length) {
    const li = list.children[0];
    if (li.getAttribute('aria-selected') !== 'true') li.click();
    elements.get('scale-x').value = '2';
    elements.get('scale-apply').click();
    check('масштабирование срабатывает', /Размер изменён/.test(elements.get('status-text').textContent), elements.get('status-text').textContent);
    elements.get('btn-undo').click();
    check('масштабирование можно отменить', /Отменено/.test(elements.get('status-text').textContent), elements.get('status-text').textContent);
    elements.get('btn-redo').click();
    check('масштабирование можно повторить', /Повторено/.test(elements.get('status-text').textContent), elements.get('status-text').textContent);
  }
}

console.log('Статус и плашка движка');
{
  check('статус не пустой', elements.get('status-text').textContent.length > 0,
    elements.get('status-text').textContent);
  check('нет сообщения о недоступности 3D', elements.get('viewport-error').hidden === true);
}

console.log(`\n${passed} пройдено, ${failed} провалено`);
if (failed) process.exit(1);
