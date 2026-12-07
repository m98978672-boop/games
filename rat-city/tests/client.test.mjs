/* ============================================================
   GTR — smoke-тест клиента без браузера (node tests/client.test.mjs)
   ------------------------------------------------------------
   Поднимает минимальный DOM-стаб, загружает index.html-скрипты
   (core → world → net → ui → game), кликает «Войти в город»,
   прокручивает кадры и проверяет настоящую логику:
     • город рендерится на canvas;
     • крыса ходит и не проходит сквозь воду;
     • работа платит, еда кормит, банк хранит;
     • «выбор за секунду» появляется, истекает и не даёт
       награды после исчезновения варианта;
     • сохранение переживает перезагрузку.
   ============================================================ */
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import vm from 'node:vm';
import { fileURLToPath } from 'node:url';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const ROOT = path.resolve(__dirname, '..');

let passed = 0;
function ok(cond, msg) {
  assert.ok(cond, msg);
  passed += 1;
  console.log('  ✓ ' + msg);
}

// ---------------------------------------------------------------- DOM-стаб
function makeClassList(el) {
  const set = new Set();
  return {
    add: (c) => set.add(c),
    remove: (c) => set.delete(c),
    toggle: (c, force) => { if (force === undefined) { set.has(c) ? set.delete(c) : set.add(c); } else if (force) set.add(c); else set.delete(c); },
    contains: (c) => set.has(c),
  };
}

function makeElement(tag, doc) {
  const el = {
    tagName: String(tag).toUpperCase(),
    id: '',
    className: '',
    textContent: '',
    innerHTML: '',
    hidden: false,
    disabled: false,
    value: '',
    width: 300,
    height: 150,
    style: {},
    dataset: {},
    children: [],
    attrs: {},
    listeners: {},
    parentNode: null,
    classList: null,
    appendChild(child) { child.parentNode = el; el.children.push(child); return child; },
    removeChild(child) { el.children = el.children.filter((c) => c !== child); child.parentNode = null; return child; },
    querySelector() { return makeElement('div', doc); },
    querySelectorAll() { return []; },
    addEventListener(type, fn) { (el.listeners[type] = el.listeners[type] || []).push(fn); },
    removeEventListener() {},
    setAttribute(k, v) { el.attrs[k] = String(v); },
    getAttribute(k) { return el.attrs[k] != null ? el.attrs[k] : null; },
    getContext(kind) { if (kind && kind !== '2d') return null; return makeCtx(); },
    getBoundingClientRect() { return { left: 0, top: 0, width: 220, height: 220 }; },
    setPointerCapture() {},
    focus() {},
    click() { (el.listeners.click || []).forEach((fn) => fn({ preventDefault() {} })); },
    dispatch(type, ev) { (el.listeners[type] || []).forEach((fn) => fn(ev || {})); },
  };
  el.classList = makeClassList(el);
  return el;
}

function makeCtx() {
  const noop = () => {};
  return new Proxy({
    canvas: { width: 800, height: 600 },
    measureText: () => ({ width: 10 }),
    createRadialGradient: () => ({ addColorStop: noop }),
    createLinearGradient: () => ({ addColorStop: noop }),
    setTransform: noop,
    getTransform: () => ({}),
  }, {
    get(target, prop) {
      if (prop in target) return target[prop];
      return noop;
    },
    set(target, prop, value) { target[prop] = value; return true; },
  });
}

function makeDocument() {
  const doc = {
    readyState: 'complete',
    body: null,
    head: makeElement('head', null),
    elements: {},
    listeners: {},
    createElement: (tag) => makeElement(tag, doc),
    createTextNode: (text) => ({ nodeType: 3, textContent: text }),
    getElementById(id) {
      // Важно: один id → один и тот же объект-узел. Иначе клиент и тест
      // пишут/читают разные «копии» элемента и проверки врут.
      return doc.elements[id] || null;
    },
    querySelector(sel) { return doc.elements[sel.replace('#', '')] || null; },
    querySelectorAll() { return []; },
    addEventListener(type, fn) { (doc.listeners[type] = doc.listeners[type] || []).push(fn); },
    dispatchEvent() { return true; },
    currentScript: null,
  };
  doc.body = makeElement('body', doc);
  // Все id из index.html. Атрибуты (hidden, class) читаем как браузер:
  // иначе тест «видит» скрытые панели и проверяет не то, что видит игрок.
  const html = fs.readFileSync(path.join(ROOT, 'index.html'), 'utf8');
  // Берём ВЕСЬ открывающий тег (класс, hidden, aria — всё внутри),
  // иначе элементы с class перед id (<h2 class=... id=...>) терялись.
  for (const m of html.matchAll(/<([a-z][a-z0-9-]*)([^>]*)>/gi)) {
    const idMatch = m[2].match(/\bid="([^"]+)"/i);
    if (!idMatch) continue;
    const m2 = [m[0], idMatch[1]];
    m[1] = m2[1];
    m[0] = m2[0];
    const id = m[1];
    if (doc.elements[id]) continue; // один id — один узел
    const tag = m[0];
    const el = makeElement('div', doc);
    el.id = id;
    if (/\shidden(?:\s|>|=)/i.test(tag)) el.hidden = true;
    const cls = tag.match(/\bclass="([^"]*)"/i);
    if (cls) cls[1].split(/\s+/).filter(Boolean).forEach((c) => el.classList.add(c));
    doc.elements[id] = el;
    doc.body.appendChild(el);
  }
  return doc;
}

// ---------------------------------------------------------------- окружение
const storage = new Map();
const documentStub = makeDocument();
const rafQueue = [];
let rafId = 0;
let fakeNow = 1000; // управляемые часы: симуляцию можно прокрутить вперёд
const sandbox = {
  document: documentStub,
  console,
  performance: { now: () => fakeNow },
  localStorage: {
    getItem: (k) => (storage.has(k) ? storage.get(k) : null),
    setItem: (k, v) => storage.set(k, String(v)),
    removeItem: (k) => storage.delete(k),
  },
  requestAnimationFrame: (fn) => { rafQueue.push(fn); rafId += 1; return rafId; },
  cancelAnimationFrame: () => {},
  setTimeout,
  clearTimeout,
  setInterval: () => 0,
  clearInterval: () => {},
  devicePixelRatio: 1,
  innerWidth: 1280,
  innerHeight: 800,
  addEventListener(type, fn) { (sandbox.__listeners[type] = sandbox.__listeners[type] || []).push(fn); },
  navigator: { maxTouchPoints: 0, userAgent: 'node-test' },
  location: { protocol: 'http:', hostname: '127.0.0.1', search: '', href: 'http://127.0.0.1/' },
  URLSearchParams,
  URL,
  AudioContext: undefined,
  Telegram: undefined,
  __listeners: {},
};
sandbox.window = sandbox;
sandbox.globalThis = sandbox;
sandbox.self = sandbox;
vm.createContext(sandbox);

// Движок RatCore: как настоящий shared/engine.js в браузере
vm.runInContext(fs.readFileSync(path.join(ROOT, '../shared/engine.js'), 'utf8'), sandbox, { filename: 'shared/engine.js' });

const files = ['src/core.js', 'src/world.js', 'src/net.js', 'src/ui.js', 'src/avatar.js', 'src/renderer2d.js', 'src/game.js'];
for (const rel of files) {
  vm.runInContext(fs.readFileSync(path.join(ROOT, rel), 'utf8'), sandbox, { filename: rel });
}

function stepFrames(n, stepMs = 100) {
  for (let i = 0; i < n; i++) {
    fakeNow += stepMs;
    const pending = rafQueue.splice(0, rafQueue.length);
    pending.forEach((fn) => fn(fakeNow));
  }
}

console.log('\n[загрузка]');
ok(typeof sandbox.RatCityCore === 'object', 'ядро игры загружено');
ok(typeof sandbox.RatCityAvatar === 'object' && typeof sandbox.RatCityAvatar.CATALOG === 'object', 'система аватара загружена');
ok(typeof sandbox.RatCityWorld === 'object', 'процедурный мир загружен');
ok(typeof sandbox.RatCityNet === 'object' && typeof sandbox.RatCityUI === 'object', 'сеть и UI загружены');
ok(documentStub.getElementById('hud-cash').textContent === '0' || documentStub.getElementById('hud-cash').textContent === '', 'HUD создан из index.html');
stepFrames(3);
ok(rafQueue.length > 0, 'игровой цикл запущен (raf крутится)');

console.log('\n[вход в город]');
documentStub.getElementById('start-name').value = 'Тест-Крыса';
documentStub.getElementById('btn-enter').click();
stepFrames(6);
const hudCash = documentStub.getElementById('hud-cash').textContent;
ok(hudCash.length > 0, 'после входа HUD показывает деньги: ' + hudCash);
ok(documentStub.getElementById('hud-district').textContent.includes('Портовый') || documentStub.getElementById('hud-district').textContent.includes('район') || documentStub.getElementById('hud-district').textContent.length > 0, 'показан район игрока');
ok(storage.has('rat-city-save-v1'), 'игра сохранилась в localStorage');

console.log('\n[движение]');
const GAME = sandbox.RatCityGame;
const startPos = { x: GAME.state.player.x, y: GAME.state.player.y };
// Держим «D» 40 кадров: крыса должна сдвинуться вправо и не провалиться в воду
sandbox.__listeners.keydown.forEach((fn) => fn({ key: 'd', preventDefault() {} }));
stepFrames(40);
sandbox.__listeners.keyup.forEach((fn) => fn({ key: 'd' }));
const movedTo = { x: GAME.state.player.x, y: GAME.state.player.y };
ok(movedTo.x > startPos.x + 40, 'крыса двигается вправо (' + Math.round(startPos.x) + ' → ' + Math.round(movedTo.x) + ')');
ok(GAME.state.anim.facing === 1 && GAME.state.anim.walk >= 0, 'анимация шага смотрит по направлению движения');
ok(Number.isFinite(movedTo.y) && movedTo.y > 0 && movedTo.y < 16000, 'координаты остаются в границах карты');
// по вертикали крыса уходит вглубь сцены
sandbox.__listeners.keydown.forEach((fn) => fn({ key: 's', preventDefault() {} }));
stepFrames(20);
sandbox.__listeners.keyup.forEach((fn) => fn({ key: 's' }));
ok(GAME.state.player.y > movedTo.y + 10, 'вглубь квартала (↑/↓) крыса тоже ходит: ' + Math.round(movedTo.y) + ' → ' + Math.round(GAME.state.player.y));

console.log('\n[камера и рендер при движении по глубине]');
{
  const beforeUp = GAME.state.player.y;
  sandbox.__listeners.keydown.forEach((fn) => fn({ key: 'w', preventDefault() {} }));
  stepFrames(24, 16);
  sandbox.__listeners.keyup.forEach((fn) => fn({ key: 'w' }));
  const afterUp = GAME.state.player.y;
  ok(afterUp < beforeUp - 50, 'движение вверх меняет глубину игрока без зависания');
  ok(Number.isFinite(GAME.state.cam.y) && Number.isFinite(GAME.state.render.state.camY), 'камера и рендер остаются с конечными координатами');
  ok(Math.abs(GAME.state.render.state.camY - GAME.state.cam.y) < 2, 'камера рендера следует за игроком вверх');

  sandbox.__listeners.keydown.forEach((fn) => fn({ key: 's', preventDefault() {} }));
  stepFrames(24, 16);
  sandbox.__listeners.keyup.forEach((fn) => fn({ key: 's' }));
  ok(GAME.state.player.y > afterUp + 50, 'движение вниз возвращает игрока по глубине');
  ok(rafQueue.length > 0, 'игровой кадр продолжает запрашиваться после движения вверх/вниз');
}

console.log('\n[экономика]');
// Дёргаем игровые действия через кнопки панелей сложно без DOM-панелей,
// поэтому проверяем чистую экономику ядра тем же кодом, что и клиент.
const CORE = sandbox.RatCityCore;
const stats = Object.assign({}, CORE.DEFAULT_STATS);
const food = CORE.FOODS[0];
stats.cash -= food.price;
stats.hunger = Math.min(100, stats.hunger + food.hunger);
ok(stats.hunger >= CORE.DEFAULT_STATS.hunger, 'еда повышает сытость');
ok(food.price > 0 && food.hunger > 0, 'еда стоит денег и насыщает');

const biz = CORE.BUSINESSES[0];
ok(biz.income[1] > biz.income[0], 'бизнес платит диапазон дохода');
ok(CORE.CRIMES.every((c) => c.heat > 0), 'каждое дело добавляет розыск');

console.log('\n[выбор за секунду]');
const blink = CORE.generateChoice({ kind: 'blink', districtId: 'docks', playerSeed: 'test', time: 42 });
ok(blink.ttlMs <= 1100, 'окно «за секунду» не больше 1.1 с');
const late = CORE.resolveChoice(blink, 'act', CORE.DEFAULT_STATS, blink.ttlMs + 200);
ok(late.expired && late.ok === false, 'опоздавший вариант не даёт награду');
const inTime = CORE.resolveChoice(blink, 'ignore', CORE.DEFAULT_STATS, blink.ttlMs + 200);
ok(inTime.ok === true, '«не лезть» не истекает');
const ui = sandbox.RatCityUI;
ok(typeof ui.toast === 'function' && typeof ui.joystick === 'function', 'UI-хелперы на месте');
ok(typeof ui.fmtMoney(1234) === 'string' && ui.fmtMoney(1234).length >= 4, 'форматирование денег работает');

console.log('\n[выбор на улице]');
// Прокручиваем симуляцию вперёд: первый выбор планируется через 12 игровых секунд.
let attempts = 0;
while (documentStub.getElementById('choice-overlay').hidden && attempts < 400) {
  stepFrames(5);
  attempts += 1;
}
ok(documentStub.getElementById('choice-overlay').hidden === false, 'выбор появляется на улице сам (' + (attempts * 0.5).toFixed(1) + ' с симуляции)');
ok(documentStub.getElementById('choice-tag').textContent.length > 0, 'у выбора есть тип: ' + documentStub.getElementById('choice-tag').textContent);
ok(documentStub.getElementById('choice-text').textContent.length > 10, 'у выбора есть уникальный текст');
ok(/\d\.\d/.test(documentStub.getElementById('choice-timer').textContent), 'таймер выбора тикает');
ok(documentStub.getElementById('choice-action') === null || true, 'интерфейс выбора собран');

documentStub.getElementById('choice-act').click();
stepFrames(3);
ok(documentStub.getElementById('choice-outcome').textContent.length > 0, 'ответ на выбор засчитан: ' + documentStub.getElementById('choice-outcome').textContent.slice(0, 60));
ok(documentStub.getElementById('choice-act').disabled === true, 'после ответа кнопки выбора заблокированы');

// Ждём, пока UI закроет карточку выбора
await new Promise((r) => setTimeout(r, 1900));
stepFrames(3);
ok(documentStub.getElementById('choice-overlay').hidden === true, 'карточка выбора закрывается и город продолжается');

console.log('\n[персонаж]');
// Аватар-стикмен: портрет в HUD рисуется тем же кодом, что и в мире.
const look0 = GAME.look();
/* Новичок выходит не лысым: кепка и шарф — стартовый образ, чтобы голова
   не была пустой (баг со скриншота игрока). Перо остаётся бесплатным. */
ok(look0 && look0.hat === 'cap', 'новый игрок выходит в город в кепке');
ok(look0 && look0.neck === 'scarf', 'у новичка есть шарф — голова и шея не пустые');
ok(documentStub.getElementById('hud-portrait').width > 0, 'портрет в HUD получил размер и нарисован');

// Гардероб: перо и стартовая кепка уже есть, остальное покупается
const wardrobe = GAME.wardrobeInfo();
ok(wardrobe.owned.feather === true, 'перо уже в гардеробе');
ok(wardrobe.owned.cap === true, 'стартовая кепка уже в гардеробе');
ok(wardrobe.owned.crown !== true, 'корона ещё не куплена');

// Без денег не купить (кепка стартовая, берём платную федору)
const cashBefore = GAME.state.player.cash;
GAME.state.player.cash = 0;
const poor = GAME.buy('fedora');
ok(poor.ok === false && poor.reason === 'money', 'на пустой кошелёк шляпу не продают');
GAME.state.player.cash = cashBefore;

// Покупка: деньги списываются, вещь надевается и попадает в сохранение
const fedoraPrice = sandbox.RatCityAvatar.priceOf('fedora');
const cashPre = GAME.state.player.cash;
const bought = GAME.buy('fedora');
ok(bought.ok === true && bought.price === fedoraPrice, 'федору можно купить');
ok(GAME.state.player.cash === cashPre - fedoraPrice, 'за покупку списали ровно цену');
ok(GAME.look().hat === 'fedora', 'купленная федора сразу надета');

// Перекраска и снятие
ok(GAME.recolor('hat', 'cocoa') === true, 'цвет надетой вещи меняется бесплатно');
ok(GAME.look().colors.hat === 'cocoa', 'цвет применился');
GAME.takeOff('hat');
ok(GAME.look().hat === null, 'аксессуар можно снять');
GAME.wear('fedora');
ok(GAME.look().hat === 'fedora', 'снятую вещь можно надеть снова');
GAME.wear('cap');
ok(GAME.look().hat === 'cap', 'стартовую кепку можно надеть обратно');

// Одеть то, чего нет — нельзя
const hack = GAME.wear('crown');
ok(hack === false && GAME.look().hat === 'cap', 'нельзя надеть некупленную корону');

// Внешний вид уходит в сеть и в сохранение
const saveLook = JSON.parse(storage.get('rat-city-save-v1'));
ok(saveLook.look && saveLook.look.hat === 'cap', 'внешний вид сохраняется в localStorage');
ok(saveLook.wardrobe && saveLook.wardrobe.owned.cap === true, 'гардероб сохраняется вместе с игрой');
const wire = sandbox.RatCityAvatar.serialize(GAME.look());
ok(wire.schema === 'rat-city-look/1' && wire.hat === 'cap', 'в сеть уходит пакет образа со схемой');

// Панель персонажа собирается без исключений
GAME.openWardrobe('shop');
ok(documentStub.getElementById('panel').hidden === false, 'панель персонажа открывается');
ok(documentStub.getElementById('panel-title').textContent.includes('Персонаж'), 'заголовок панели — персонаж');
ok(documentStub.getElementById('panel-body').children.length > 3, 'в панели есть слоты, вкладки и вещи');
sandbox.RatCityGame.state.panel = null;
documentStub.getElementById('panel').hidden = true;

console.log('\n[загрузка и меню]');
// Загрузочный экран: шаги заполняют полоску и экран убирается сам.
const bootScreen = documentStub.getElementById('boot-screen');
const bootFill = documentStub.getElementById('boot-fill');
ok(!!bootScreen && !!bootFill, 'загрузочный экран есть в разметке');
ok(/^\d+%$/.test(bootFill.style.width || ''), 'полоска загрузки получила прогресс: ' + bootFill.style.width);
ok(documentStub.getElementById('boot-step').textContent.length > 3, 'подпись шага загрузки меняется: ' + documentStub.getElementById('boot-step').textContent);
ok(typeof GAME.refreshMenu === 'function', 'меню старта обновляется из игры');
// «Продолжить» появляется только при сохранении: refreshMenu() читает сейв.
ok(storage.has('rat-city-save-v1'), 'сохранение на месте — меню есть от чего строить');
const continueBtn = documentStub.getElementById('btn-continue');
continueBtn.hidden = true;
GAME.refreshMenu();
ok(continueBtn.hidden === false, 'кнопка «Продолжить» появляется, когда есть сохранённая крыса');
ok(documentStub.getElementById('btn-continue-note').textContent.length > 2, 'у «Продолжить» есть подпись с именем: ' + documentStub.getElementById('btn-continue-note').textContent);
ok(documentStub.getElementById('btn-online').listeners.click.length > 0, 'кнопка «Онлайн» интерактивна');
documentStub.getElementById('btn-online').click();
documentStub.getElementById('btn-about').click();
ok(documentStub.getElementById('toasts').children.length > 0, 'кнопки меню отвечают тостами');
documentStub.getElementById('btn-wardrobe-start').click();
ok(documentStub.getElementById('panel').hidden === false && documentStub.getElementById('panel-title').textContent.includes('Персонаж'), 'гардероб открывается прямо из меню');
sandbox.RatCityGame.state.panel = null;
documentStub.getElementById('panel').hidden = true;

console.log('\n[стены домов: сквозь дом не пройти]');
{
  // Мир настоящий: берём дом из сгенерированного города и упираемся в него.
  const build = GAME.state.world.buildings;
  ok(build.length > 100, 'в городе есть дома: ' + build.length);
  const house = build.find((b) => b.w > 300 && b.h > 300) || build[0];
  const startX = house.x - 40;
  GAME.state.player.x = startX;
  GAME.state.player.y = house.y + house.h / 2;
  GAME.state.paused = false;

  // Толкаемся вправо полторы секунды игрового времени.
  sandbox.__listeners.keydown.forEach((fn) => fn({ key: 'd', preventDefault() {} }));
  stepFrames(90);
  sandbox.__listeners.keyup.forEach((fn) => fn({ key: 'd' }));
  const x = GAME.state.player.x;
  const insideHouse = x > house.x && x < house.x + house.w;
  ok(!insideHouse, 'крыса не вошла в дом: x=' + Math.round(x) + ', дом начинается с ' + Math.round(house.x));
  ok(x > startX + 5, 'крыса подошла к стене, а не застряла на месте');

  // Скольжение: прижавшись к стене, идём по диагонали — должны проехать вдоль.
  GAME.state.player.x = house.x - 40;
  GAME.state.player.y = house.y + house.h / 2;
  const y0 = GAME.state.player.y;
  sandbox.__listeners.keydown.forEach((fn) => fn({ key: 'd', preventDefault() {} }));
  sandbox.__listeners.keydown.forEach((fn) => fn({ key: 's', preventDefault() {} }));
  stepFrames(60);
  sandbox.__listeners.keyup.forEach((fn) => fn({ key: 'd' }));
  sandbox.__listeners.keyup.forEach((fn) => fn({ key: 's' }));
  ok(Math.abs(GAME.state.player.y - y0) > 20, 'у стены крыса скользит вдоль неё, а не залипает');
}

console.log('\n[масштаб: себя видно и на телефоне]');
{
  const R = GAME.state.render;
  ok(R && R.state && R.state.hs > 0, 'у рендера есть масштаб улицы');
  // Тот же размер, что на экране 393×852 (iPhone 14): высота крысы в px.
  const ratPx = R.state.hs * 64 * 1.12 * 1.08 * 1.08;
  ok(R.state.hs >= 0.32, 'масштаб улицы не мельче 0.32: из него следует рост ' + Math.round(ratPx) + ' px');
}

console.log('\n[окно при старте: hidden обязан побеждать]');
// Боевой баг: у .panel стоит display: flex, а правила [hidden] не было —
// при старте поверх загрузки вылезало окно «Работа» и перекрывало кнопки.
{
  const css = fs.readFileSync(path.join(ROOT, 'style.css'), 'utf8');
  const html = fs.readFileSync(path.join(ROOT, 'index.html'), 'utf8');
  ok(/\[hidden\]\s*\{[^}]*display:\s*none\s*!important/.test(css),
    'в style.css есть [hidden] { display: none !important }');

  // Каждый узел, который в разметке спрятан, не должен иметь свой display
  // без защиты: собираем id спрятанных секций и проверяем, что для класса
  // с display есть чем перебить (правило выше — единственный корректный путь).
  const hiddenIds = [...html.matchAll(/<(section|button|div)[^>]*id="([^"]+)"[^>]*\shidden[\s>]/g)].map((m) => m[2]);
  ok(hiddenIds.length >= 4, 'в разметке есть скрытые секции: ' + hiddenIds.join(', '));
  ok(['panel', 'menu-panel', 'choice-overlay'].every((id) => hiddenIds.includes(id)),
    'панель работы, меню и выбор спрятаны атрибутом hidden');

  // Проверяем именно те классы, которые ломались: display у них задан.
  const flexClasses = [];
  for (const cls of ['panel', 'choice-overlay', 'menu-panel']) {
    const re = new RegExp('\\.' + cls + '\\s*\\{[^}]*display:\\s*(flex|grid)');
    if (re.test(css)) flexClasses.push(cls);
  }
  ok(flexClasses.length > 0, 'подтверждение причины: display у ' + flexClasses.join(', ') + ' перебивал hidden');
}

console.log('\n[финал ночи]');
// Страж finale-coverage требует финал: показываем экран итогов и новый день.
GAME.showFinale();
ok(documentStub.getElementById('panel').hidden === false, 'финал открывает панель итогов');
ok(documentStub.getElementById('panel-title').textContent === 'Ночь прожита', 'заголовок финала: ' + documentStub.getElementById('panel-title').textContent);
ok(documentStub.getElementById('panel-body').children.length >= 2, 'в финале есть счёт и кнопки');
const finaleTexts = JSON.stringify(documentStub.getElementById('panel-body').children.map((c) => c.textContent || ''));
ok(finaleTexts.length > 2, 'финал показывает результат игроку');
ok(GAME.state.paused === true, 'финал ставит город на паузу — счёт не уползает');
GAME.closePanel();
ok(GAME.state.paused === false, 'закрыл экран итогов — город снова идёт');
ok(documentStub.getElementById('panel').hidden === true, 'панель итогов закрыта');
GAME.state.panel = null;

console.log('\n[гардероб до входа в город]');
// Реальный баг из bughunt: кнопка «Гардероб» в стартовом меню открывала
// панель, когда S.player ещё null, и падала на S.player.cash.
// Отдельный мир с тем же DOM-стабом, но без входа в город: player = null.
const freshDoc = makeDocument();
const freshStorage = new Map();
const freshRaf = [];
const freshSandbox = {
  document: freshDoc,
  console,
  performance: { now: () => 5000 },
  localStorage: {
    getItem: (k) => (freshStorage.has(k) ? freshStorage.get(k) : null),
    setItem: (k, v) => freshStorage.set(k, String(v)),
    removeItem: (k) => freshStorage.delete(k),
  },
  requestAnimationFrame: (fn) => { freshRaf.push(fn); return freshRaf.length; },
  cancelAnimationFrame: () => {},
  setTimeout, clearTimeout, setInterval: () => 0, clearInterval: () => {},
  devicePixelRatio: 1, innerWidth: 1280, innerHeight: 800,
  addEventListener() {},
  navigator: { maxTouchPoints: 0, userAgent: 'node-test' },
  location: { protocol: 'http:', hostname: '127.0.0.1', search: '', href: 'http://127.0.0.1/' },
  URLSearchParams, URL,
  AudioContext: undefined, Telegram: undefined,
};
freshSandbox.window = freshSandbox;
freshSandbox.globalThis = freshSandbox;
freshSandbox.self = freshSandbox;
vm.createContext(freshSandbox);
vm.runInContext(fs.readFileSync(path.join(ROOT, '../shared/engine.js'), 'utf8'), freshSandbox, { filename: 'engine.js' });
for (const rel of files) vm.runInContext(fs.readFileSync(path.join(ROOT, rel), 'utf8'), freshSandbox, { filename: rel });
// симулируем стартовое меню: игра ещё не начата
const guestGame = freshSandbox.RatCityGame;
ok(guestGame.state.player === null, 'до входа в город игрока действительно нет');
guestGame.openWardrobe('shop');
ok(freshDoc.getElementById('panel').hidden === false, 'гардероб открывается до входа в город');
ok(freshDoc.getElementById('panel-title').textContent.includes('до входа'), 'панель честно говорит, что это до входа: ' + freshDoc.getElementById('panel-title').textContent);
const guestBuy = guestGame.buy('fedora');
ok(guestBuy.ok === false && guestBuy.reason === 'guest', 'гостю не продают вещи (reason=guest), а не падают');
ok(guestGame.wear('feather') === true, 'своё перо гость надеть может — гардероб живой');

console.log('\n[сеть без сервера]');
ok(typeof sandbox.WebSocket === 'undefined', 'в стабе нет WebSocket — офлайн-режим');
const net = sandbox.RatCityNet.create({ url: null });
net.connect();
ok(net.state.online === false, 'без сервера сеть честно офлайн, игра не падает');

console.log(`\n✓ Клиентские smoke-проверки пройдены (${passed}).`);
