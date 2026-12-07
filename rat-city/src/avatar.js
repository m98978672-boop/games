/* ============================================================
   GTR — аватар и аксессуары (src/avatar.js)
   ------------------------------------------------------------
   Один файл на всё:
   • каталог одежды и аксессуаров (шляпы, очки, шея, спина, руки);
   • нормализация «внешнего вида» (одинаково на клиенте, сервере
     и в тестах — сервер не верит клиенту и чистит поля);
   • отрисовка крысы-стикмена в профиль: чистый чёрный контур,
     белая заливка, тонкие конечности, длинный хвост.

   Стиль рисунка: плоский стикер, без теней и градиентов на теле.
   Поэтому любую часть можно перекрасить одной заливкой — это и
   есть система аксессуаров.

   Работает в браузере (window.RatCityAvatar) и в Node.
   ============================================================ */
(function (root, factory) {
  'use strict';
  var mod = factory(root);
  if (typeof module === 'object' && module.exports) module.exports = mod;
  if (root) root.RatCityAvatar = mod;
})(typeof window !== 'undefined' ? window : (typeof globalThis !== 'undefined' ? globalThis : this), function (root) {
  'use strict';

  var VERSION = '1.0.0';
  var SCHEMA = 'rat-city-look/1';

  // ---------------------------------------------------------------- палитра
  var INK = '#151515';
  var COLORS = {
    ink: INK,
    pearl: '#f7f2e8',
    snow: '#ffffff',
    ash: '#d9d2c6',
    cocoa: '#c3a58f',
    rose: '#ecc3cb',
    gold: '#ffd166',
    red: '#e4534b',
    blue: '#3f6fd8',
    teal: '#3bc9b6',
    pink: '#ff7aa8',
    green: '#4caf6e',
    purple: '#8f7bd8',
    orange: '#f08a3c',
  };
  var FURS = ['pearl', 'snow', 'ash', 'cocoa', 'rose'];
  var ACCENTS = ['gold', 'red', 'blue', 'teal', 'pink', 'green', 'purple', 'orange', 'white', 'ink'];

  function color(id, fallback) {
    return COLORS[id] || COLORS[fallback] || INK;
  }

  // ---------------------------------------------------------------- каталог
  var SLOTS = ['hat', 'glasses', 'neck', 'back', 'hand'];

  var CATALOG = [
    // шляпы
    { id: 'feather', slot: 'hat', name: 'Родовое перо', emoji: '🪶', price: 0, colors: ['gold', 'red', 'teal', 'purple'], note: 'Перо индейца — с ним тебя знают в порту', layer: 30 },
    { id: 'cap', slot: 'hat', name: 'Кепка', emoji: '🧢', price: 180, colors: ['red', 'blue', 'green', 'ink'], note: 'Классика улиц', layer: 30 },
    { id: 'beanie', slot: 'hat', name: 'Шапка-бини', emoji: '🧶', price: 150, colors: ['teal', 'pink', 'gold', 'ink'], note: 'Тёплые уши зимой', layer: 30 },
    { id: 'bucket', slot: 'hat', name: 'Панама', emoji: '👒', price: 220, colors: ['ash', 'gold', 'teal'], note: 'Для тех, кто умеет ждать', layer: 30 },
    { id: 'fedora', slot: 'hat', name: 'Федора', emoji: '🎩', price: 420, colors: ['ink', 'cocoa', 'purple'], note: 'Уважение +1 к шляпе', layer: 30 },
    { id: 'helm', slot: 'hat', name: 'Мотошлем', emoji: '🪖', price: 650, colors: ['red', 'ink', 'teal'], note: 'Не для драк, для понта', layer: 34 },
    { id: 'crown', slot: 'hat', name: 'Корона', emoji: '👑', price: 2500, colors: ['gold'], note: 'Крысиный король района', layer: 30 },

    // очки
    { id: 'round', slot: 'glasses', name: 'Круглые очки', emoji: '👓', price: 200, colors: ['ink', 'gold', 'red'], note: 'Умный вид', layer: 24 },
    { id: 'shades', slot: 'glasses', name: 'Тёмные очки', emoji: '🕶️', price: 260, colors: ['ink', 'teal', 'purple'], note: 'Ночью тоже в них', layer: 24 },
    { id: 'goggles', slot: 'glasses', name: 'Очки гонщика', emoji: '🥽', price: 480, colors: ['gold', 'teal', 'pink'], note: 'Для ночных заездов', layer: 24 },
    { id: 'monocle', slot: 'glasses', name: 'Монокль', emoji: '🧐', price: 900, colors: ['gold', 'ink'], note: 'Сразу видно — с деньгами', layer: 24 },

    // шея
    { id: 'scarf', slot: 'neck', name: 'Шарф', emoji: '🧣', price: 140, colors: ['blue', 'red', 'teal', 'gold'], note: 'Первый шаг к стилю', layer: 20 },
    { id: 'bandana', slot: 'neck', name: 'Бандана', emoji: '🟥', price: 160, colors: ['red', 'ink', 'purple'], note: 'Цвет банды на шее', layer: 20 },
    { id: 'bowtie', slot: 'neck', name: 'Бабочка', emoji: '🎀', price: 240, colors: ['red', 'ink', 'gold'], note: 'В клуб и на дело', layer: 20 },
    { id: 'headphones', slot: 'neck', name: 'Наушники', emoji: '🎧', price: 380, colors: ['pink', 'ink', 'teal'], note: 'Свой саундтрек к городу', layer: 27 },
    { id: 'chain', slot: 'neck', name: 'Цепь', emoji: '📿', price: 600, colors: ['gold', 'ash'], note: 'Тяжёлая, как репутация', layer: 20 },

    // спина
    { id: 'backpack', slot: 'back', name: 'Рюкзак', emoji: '🎒', price: 320, colors: ['gold', 'ink', 'green'], note: 'Для находок с улицы', layer: 6 },
    { id: 'board', slot: 'back', name: 'Скейт за спиной', emoji: '🛹', price: 450, colors: ['pink', 'teal', 'gold'], note: 'Город — твой скейтпарк', layer: 6 },
    { id: 'guitar', slot: 'back', name: 'Гитара', emoji: '🎸', price: 700, colors: ['cocoa', 'red', 'ink'], note: 'Играть в подземке', layer: 6 },

    // руки
    { id: 'balloon', slot: 'hand', name: 'Шарик', emoji: '🎈', price: 80, colors: ['pink', 'red', 'teal'], note: 'Крысы тоже мечтают', layer: 28 },
    { id: 'pizza', slot: 'hand', name: 'Кусок пиццы', emoji: '🍕', price: 120, colors: ['gold'], note: 'Не отдавать', layer: 28 },
    { id: 'rose', slot: 'hand', name: 'Роза', emoji: '🌹', price: 150, colors: ['red', 'pink'], note: 'Для особого случая', layer: 28 },
    { id: 'phone', slot: 'hand', name: 'Телефон', emoji: '📱', price: 300, colors: ['ink', 'teal'], note: 'Дела не ждут', layer: 28 },
    { id: 'bat', slot: 'hand', name: 'Бита', emoji: '🏏', price: 550, colors: ['cocoa', 'ink'], note: 'Аргумент в разговоре', layer: 28 },
  ];

  var BY_ID = {};
  CATALOG.forEach(function (item) { BY_ID[item.id] = item; });

  function item(id) { return BY_ID[id] || null; }
  function itemsBySlot(slot) {
    return CATALOG.filter(function (x) { return x.slot === slot; });
  }
  function priceOf(id) {
    var it = item(id);
    return it ? it.price : 0;
  }
  function slotOf(id) {
    var it = item(id);
    return it ? it.slot : null;
  }

  // ---------------------------------------------------------------- внешний вид
  function defaultLook() {
    return {
      v: 1,
      schema: SCHEMA,
      fur: 'pearl',
      hat: 'feather',
      glasses: null,
      neck: null,
      back: null,
      hand: null,
      colors: { hat: 'gold', glasses: 'ink', neck: 'blue', back: 'gold', hand: 'red' },
    };
  }

  function emptyColors() {
    return { hat: 'gold', glasses: 'ink', neck: 'blue', back: 'gold', hand: 'red' };
  }

  /**
   * Нормализация: неизвестные предметы и цвета выбрасываются.
   * Сервер обязан вызывать это для каждого входящего look —
   * клиент не может прислать произвольный id или CSS-цвет.
   */
  function normalize(raw) {
    var look = defaultLook();
    if (!raw || typeof raw !== 'object') return look;
    var fur = String(raw.fur || '');
    look.fur = FURS.indexOf(fur) >= 0 ? fur : 'pearl';
    SLOTS.forEach(function (slot) {
      var id = raw[slot];
      var it = typeof id === 'string' ? item(id) : null;
      if (it && it.slot === slot) look[slot] = it.id;
      else look[slot] = null;
    });
    // перо бесплатное и не может быть «пустым» по умолчанию:
    // если игрок снял шляпу — так тому и быть.
    if (raw.hat === undefined) look.hat = 'feather';
    var colors = raw.colors && typeof raw.colors === 'object' ? raw.colors : {};
    SLOTS.forEach(function (slot) {
      var chosen = String(colors[slot] || '');
      var it = look[slot] ? item(look[slot]) : null;
      look.colors[slot] = it && it.colors.indexOf(chosen) >= 0 ? chosen : (it ? it.colors[0] : emptyColors()[slot]);
    });
    return look;
  }

  /** Надеть предмет на копию внешнего вида (не покупает — только надевает). */
  function equip(look, id) {
    var it = item(id);
    var base = normalize(look);
    if (!it) return base;
    base[it.slot] = it.id;
    if (it.colors.indexOf(base.colors[it.slot]) < 0) base.colors[it.slot] = it.colors[0];
    return base;
  }

  /** Снять предмет со слота. */
  function unequip(look, slot) {
    var base = normalize(look);
    if (SLOTS.indexOf(slot) >= 0) {
      base[slot] = null;
      base.colors[slot] = emptyColors()[slot];
    }
    return base;
  }

  /** Сменить цвет надетой вещи. */
  function recolor(look, slot, colorId) {
    var base = normalize(look);
    var it = base[slot] ? item(base[slot]) : null;
    if (!it || it.colors.indexOf(colorId) < 0) return base;
    base.colors[slot] = colorId;
    return base;
  }

  /** Компактная строка для сети и сохранения: только различия. */
  function serialize(look) {
    var l = normalize(look);
    var out = { schema: SCHEMA, fur: l.fur };
    SLOTS.forEach(function (slot) {
      out[slot] = l[slot];
      if (l[slot]) out.colors = out.colors || {};
      if (l[slot]) out.colors[slot] = l.colors[slot];
    });
    if (!out.colors) out.colors = {};
    return out;
  }

  function describe(look) {
    var l = normalize(look);
    var worn = SLOTS.map(function (s) { return l[s] ? item(l[s]).name : null; }).filter(Boolean);
    return worn.length ? worn.join(' · ') : 'чистая шкура без аксессуаров';
  }

  /** Стартовый набор: перо бесплатно, всё остальное покупается. */
  // Что есть у новичка сразу: перо (бесплатно), кепка и шарф — стартовый образ.
  function starterOwned() { return ['feather', 'cap', 'scarf']; }

  // ---------------------------------------------------------------- рисование
  /*
     Рисуем в системе координат, где (0,0) — ступни, крыса смотрит
     вправо, рост ~140 единиц. Масштаб задаёт caller.
     Приём «чёрный силуэт + белая вставка» даёт ровный толстый
     контур, как у стикера, без подбора кривых.
  */
  var BODY = '#f7f2e8';
  var PINK = '#ffa3b8';

  function draw(ctx, x, y, scale, look, opts) {
    var o = opts || {};
    var s = scale || 1;
    var l = normalize(look);
    var fur = color(l.fur, 'pearl');
    var facing = o.facing === -1 ? -1 : 1;
    var walk = o.walk == null ? 0 : Math.max(-1, Math.min(1, o.walk));
    var phase = o.phase == null ? 0 : o.phase;
    var bob = o.bob || 0;

    ctx.save();
    ctx.translate(x, y + bob);
    ctx.scale(s * facing, s);
    ctx.lineJoin = 'round';
    ctx.lineCap = 'round';

    var tailSwing = Math.sin(phase) * (4 + Math.abs(walk) * 7);

    // ---- предмет за спиной
    drawBack(ctx, l, phase);

    // ---- хвост
    ctx.strokeStyle = INK;
    ctx.lineWidth = 5;
    ctx.beginPath();
    ctx.moveTo(-14, -28);
    ctx.bezierCurveTo(-46, -20, -66 - tailSwing, -52, -48 - tailSwing, -86);
    ctx.stroke();
    // кисточка на кончике
    ctx.beginPath();
    ctx.arc(-48 - tailSwing, -86, 3.2, 0, Math.PI * 2);
    ctx.fillStyle = INK;
    ctx.fill();

    // ---- дальняя нога
    var swing = walk * 12; // шаг: нога уходит вперёд, руки в противофазе
    drawLeg(ctx, -3, -12 + Math.sin(phase) * 4 * Math.abs(walk), fur);
    // ---- ближняя нога
    drawLeg(ctx, 8, 14 - swing, fur);

    // ---- дальняя рука (плечо на краю тела)
    ctx.strokeStyle = INK;
    ctx.lineWidth = 4.5;
    ctx.beginPath();
    ctx.moveTo(14, -68);
    ctx.quadraticCurveTo(2, -58, -6 + swing * 0.4, -48);
    ctx.stroke();
    ctx.fillStyle = fur;
    ctx.beginPath(); ctx.arc(-6 + swing * 0.4, -48, 4.6, 0, Math.PI * 2); ctx.fill();
    ctx.strokeStyle = INK; ctx.lineWidth = 2.5; ctx.stroke();

    // ---- тело (силуэт + вставка)
    filledEllipse(ctx, 0, -52, 26, 30, INK);
    filledEllipse(ctx, 0, -52, 21, 25, fur);

    // ---- дальнее ухо (под головой)
    drawFarEar(ctx, fur, phase);

    // ---- голова и морда
    ctx.fillStyle = INK;
    ctx.beginPath(); ctx.arc(15, -100, 25, 0, Math.PI * 2); ctx.fill();
    ctx.beginPath(); ctx.ellipse(37, -96, 13, 10, -0.12, 0, Math.PI * 2); ctx.fill();
    ctx.fillStyle = fur;
    ctx.beginPath(); ctx.arc(15, -100, 20.4, 0, Math.PI * 2); ctx.fill();
    ctx.beginPath(); ctx.ellipse(35, -96, 8.6, 6.2, -0.12, 0, Math.PI * 2); ctx.fill();

    // ---- глаз
    ctx.fillStyle = INK;
    ctx.beginPath(); ctx.arc(26, -107, 3.6, 0, Math.PI * 2); ctx.fill();
    ctx.fillStyle = '#ffffff';
    ctx.beginPath(); ctx.arc(27.2, -108.2, 1.2, 0, Math.PI * 2); ctx.fill();

    // ---- нос и улыбка
    ctx.fillStyle = PINK;
    ctx.beginPath(); ctx.arc(47, -98, 3.1, 0, Math.PI * 2); ctx.fill();
    ctx.strokeStyle = INK;
    ctx.lineWidth = 2.4;
    ctx.beginPath();
    ctx.moveTo(42, -92);
    ctx.quadraticCurveTo(35, -87, 27, -91);
    ctx.stroke();

    // ---- усы
    ctx.lineWidth = 1.8;
    whisker(ctx, 42, -101, 58, -104);
    whisker(ctx, 43, -97, 60, -97);
    whisker(ctx, 41, -93, 56, -89);

    // ---- аксессуары на голове: очки, шляпа, ближнее ухо поверх
    drawGlasses(ctx, l);
    /* Шляпы, которые накрывают макушку, рисуем ПОСЛЕ уха — иначе ухо
       торчит поверх купола, и кепка читается как две белые кляксы. */
    var hatCover = l.hat && ['cap', 'beanie', 'bucket', 'fedora', 'helm', 'crown'].indexOf(l.hat) >= 0;
    if (hatCover) drawNearEar(ctx, fur, phase);
    drawHat(ctx, l, phase);
    if (!hatCover) drawNearEar(ctx, fur, phase);

    // ---- ближняя рука и предмет в ней
    ctx.strokeStyle = INK;
    ctx.lineWidth = 4.5;
    ctx.beginPath();
    ctx.moveTo(18, -66);
    ctx.quadraticCurveTo(32, -62, 34 + swing * 0.5, -50);
    ctx.stroke();
    ctx.fillStyle = fur;
    ctx.beginPath(); ctx.arc(34 + swing * 0.5, -50, 4.6, 0, Math.PI * 2); ctx.fill();
    ctx.strokeStyle = INK; ctx.lineWidth = 2.5; ctx.stroke();
    drawHand(ctx, l, 34 + swing * 0.5, -50);

    // ---- шея поверх тела
    drawNeck(ctx, l);

    ctx.restore();
  }

  function whisker(ctx, x1, y1, x2, y2) {
    ctx.beginPath();
    ctx.moveTo(x1, y1);
    ctx.quadraticCurveTo((x1 + x2) / 2, (y1 + y2) / 2 - 1.5, x2, y2);
    ctx.stroke();
  }

  function filledEllipse(ctx, cx, cy, rx, ry, fill) {
    ctx.fillStyle = fill;
    ctx.beginPath();
    ctx.ellipse(cx, cy, rx, ry, 0, 0, Math.PI * 2);
    ctx.fill();
  }

  function drawLeg(ctx, hipX, footX, fur) {
    ctx.strokeStyle = INK;
    ctx.lineWidth = 5;
    ctx.beginPath();
    ctx.moveTo(hipX, -30);
    ctx.quadraticCurveTo((hipX + footX) / 2 - 2, -14, footX, -4);
    ctx.stroke();
    // ступня
    ctx.fillStyle = INK;
    ctx.beginPath();
    ctx.ellipse(footX + 2, -2.5, 8, 4, 0, 0, Math.PI * 2);
    ctx.fill();
    ctx.fillStyle = fur;
    ctx.beginPath();
    ctx.ellipse(footX + 2, -2.5, 5, 2, 0, 0, Math.PI * 2);
    ctx.fill();
  }

  /**
   * Уши рисуются в два прохода: дальнее — под головой,
   * ближнее — поверх шляпы. Так кепка/федора «сидят» между ушами,
   * как на референсном стикере, и не закрывают морду.
   */
  function drawFarEar(ctx, fur, phase) {
    var twitch = Math.sin(phase * 0.6) * 1.6;
    ctx.fillStyle = INK;
    ctx.beginPath(); ctx.arc(-2, -124 + twitch, 15.5, 0, Math.PI * 2); ctx.fill();
    ctx.fillStyle = fur;
    ctx.beginPath(); ctx.arc(-2, -124 + twitch, 10.8, 0, Math.PI * 2); ctx.fill();
    ctx.strokeStyle = 'rgba(21,21,21,0.22)';
    ctx.lineWidth = 1.8;
    ctx.beginPath(); ctx.arc(-2, -124 + twitch, 5.4, 0, Math.PI * 2); ctx.stroke();
  }

  function drawNearEar(ctx, fur, phase) {
    var twitch = Math.sin(phase * 0.6 + 0.4) * 1.6;
    ctx.fillStyle = INK;
    ctx.beginPath(); ctx.arc(19, -131 + twitch, 16.5, 0, Math.PI * 2); ctx.fill();
    ctx.fillStyle = fur;
    ctx.beginPath(); ctx.arc(19, -131 + twitch, 11.8, 0, Math.PI * 2); ctx.fill();
    ctx.strokeStyle = 'rgba(21,21,21,0.35)';
    ctx.lineWidth = 2.2;
    ctx.beginPath(); ctx.arc(19, -131 + twitch, 6.4, 0, Math.PI * 2); ctx.stroke();
  }

  function drawGlasses(ctx, l) {
    if (!l.glasses) return;
    var c = color(l.colors.glasses, 'ink');
    if (l.glasses === 'shades') {
      ctx.fillStyle = c;
      ctx.strokeStyle = INK;
      ctx.lineWidth = 2.5;
      roundRect(ctx, 16, -111.5, 22, 9, 3);
      ctx.fill();
      ctx.stroke();
      // дужка к уху
      ctx.beginPath(); ctx.moveTo(16, -108); ctx.lineTo(4, -112); ctx.stroke();
      ctx.strokeStyle = 'rgba(255,255,255,0.4)';
      ctx.lineWidth = 1.4;
      ctx.beginPath(); ctx.moveTo(20, -109.5); ctx.lineTo(30, -109.5); ctx.stroke();
    } else if (l.glasses === 'round') {
      ctx.strokeStyle = c;
      ctx.lineWidth = 2.6;
      ctx.fillStyle = 'rgba(255,255,255,0.18)';
      ctx.beginPath(); ctx.arc(24, -106, 6.4, 0, Math.PI * 2); ctx.fill(); ctx.stroke();
      ctx.beginPath(); ctx.arc(37, -99, 4.4, 0, Math.PI * 2); ctx.stroke();
      ctx.beginPath(); ctx.moveTo(30, -105); ctx.lineTo(33, -101); ctx.stroke();
      ctx.beginPath(); ctx.moveTo(17.5, -107); ctx.lineTo(7, -110); ctx.stroke();
    } else if (l.glasses === 'goggles') {
      ctx.strokeStyle = INK;
      ctx.lineWidth = 3;
      ctx.fillStyle = c;
      ctx.beginPath(); ctx.arc(25, -106, 7.4, 0, Math.PI * 2); ctx.fill(); ctx.stroke();
      ctx.fillStyle = 'rgba(255,255,255,0.38)';
      ctx.beginPath(); ctx.arc(27, -108, 2.4, 0, Math.PI * 2); ctx.fill();
      ctx.strokeStyle = INK;
      ctx.lineWidth = 5;
      ctx.beginPath(); ctx.moveTo(8, -112); ctx.lineTo(-2, -118); ctx.stroke();
    } else if (l.glasses === 'monocle') {
      ctx.strokeStyle = c;
      ctx.lineWidth = 2.6;
      ctx.beginPath(); ctx.arc(24, -106, 6.8, 0, Math.PI * 2); ctx.stroke();
      ctx.lineWidth = 1.4;
      ctx.beginPath();
      ctx.moveTo(30, -101);
      ctx.quadraticCurveTo(24, -84, 14, -80);
      ctx.stroke();
      ctx.fillStyle = 'rgba(255,255,255,0.22)';
      ctx.beginPath(); ctx.arc(24, -106, 5.6, 0, Math.PI * 2); ctx.fill();
    }
  }

  function drawHat(ctx, l, phase) {
    var hat = l.hat;
    if (!hat) return;
    var c = color(l.colors.hat, 'gold');
    ctx.strokeStyle = INK;
    ctx.lineWidth = 3.6;
    ctx.lineJoin = 'round';

    if (hat === 'feather') {
      // лента на голове
      ctx.strokeStyle = c;
      ctx.lineWidth = 5;
      ctx.beginPath();
      ctx.moveTo(-8, -110);
      ctx.quadraticCurveTo(15, -124, 38, -108);
      ctx.stroke();
      // перо
      var fl = Math.sin(phase * 0.8) * 2;
      ctx.save();
      ctx.translate(-2, -113);
      ctx.rotate(-0.35 + fl * 0.01);
      ctx.strokeStyle = INK;
      ctx.lineWidth = 2.2;
      ctx.beginPath(); ctx.moveTo(0, 4); ctx.lineTo(-6, -34); ctx.stroke();
      ctx.fillStyle = c;
      ctx.beginPath();
      ctx.moveTo(-6, -34);
      ctx.quadraticCurveTo(-20, -26, -16, -8);
      ctx.quadraticCurveTo(-6, -14, -2, -24);
      ctx.closePath();
      ctx.fill();
      ctx.stroke();
      ctx.restore();
    } else if (hat === 'cap') {
      /* Кепка куполом, а не тонкой дугой. Раньше это был серп радиусом 27:
         он прятался за ухом, и на экране голова оставалась «пустой». */
      ctx.fillStyle = c;
      ctx.beginPath();
      ctx.moveTo(-10, -104);
      ctx.quadraticCurveTo(-9, -128, 15, -129);
      ctx.quadraticCurveTo(39, -128, 41, -104);
      ctx.closePath();
      ctx.fill();
      ctx.stroke();
      // козырёк вправо
      ctx.beginPath();
      ctx.moveTo(30, -105);
      ctx.quadraticCurveTo(49, -107, 55, -100);
      ctx.quadraticCurveTo(46, -99, 31, -97);
      ctx.closePath();
      ctx.fill();
      ctx.stroke();
      // пуговка
      ctx.fillStyle = INK;
      ctx.beginPath(); ctx.arc(15, -129, 2.4, 0, Math.PI * 2); ctx.fill();
    } else if (hat === 'beanie') {
      ctx.fillStyle = c;
      ctx.beginPath();
      ctx.arc(15, -100, 28, Math.PI * 1.18, Math.PI * 1.82);
      ctx.closePath();
      ctx.fill();
      ctx.stroke();
      // отворот
      ctx.fillStyle = color(l.colors.hat, 'teal');
      roundRect(ctx, -12, -119, 56, 8, 4);
      ctx.fill();
      ctx.stroke();
      ctx.beginPath(); ctx.moveTo(15, -127); ctx.lineTo(15, -134); ctx.stroke();
    } else if (hat === 'bucket') {
      ctx.fillStyle = c;
      ctx.beginPath(); ctx.arc(15, -101, 27, Math.PI * 1.12, Math.PI * 1.88); ctx.closePath(); ctx.fill(); ctx.stroke();
      ctx.beginPath();
      ctx.ellipse(18, -117, 40, 6.8, 0.04, 0, Math.PI * 2);
      ctx.fill(); ctx.stroke();
    } else if (hat === 'fedora') {
      ctx.fillStyle = c;
      // тулья
      ctx.beginPath();
      ctx.moveTo(0, -117);
      ctx.quadraticCurveTo(6, -135, 24, -133);
      ctx.quadraticCurveTo(38, -131, 36, -116);
      ctx.closePath();
      ctx.fill(); ctx.stroke();
      // поля
      ctx.beginPath();
      ctx.ellipse(18, -117, 40, 6.6, 0.03, 0, Math.PI * 2);
      ctx.fill(); ctx.stroke();
      // лента
      ctx.strokeStyle = color('ink', 'ink');
      ctx.lineWidth = 4;
      ctx.beginPath(); ctx.moveTo(-1, -119); ctx.quadraticCurveTo(17, -124, 37, -118); ctx.stroke();
    } else if (hat === 'helm') {
      ctx.fillStyle = c;
      ctx.beginPath(); ctx.arc(16, -100, 29, Math.PI * 1.12, Math.PI * 1.88); ctx.closePath(); ctx.fill(); ctx.stroke();
      // визор
      ctx.fillStyle = '#1d2330';
      roundRect(ctx, 22, -123, 26, 12, 5);
      ctx.fill(); ctx.stroke();
      ctx.fillStyle = 'rgba(140, 220, 255, 0.4)';
      roundRect(ctx, 25.5, -121, 10, 4, 2);
      ctx.fill();
      ctx.strokeStyle = INK;
      ctx.lineWidth = 3;
      ctx.beginPath(); ctx.moveTo(-11, -104); ctx.lineTo(-16, -94); ctx.stroke();
    } else if (hat === 'crown') {
      ctx.fillStyle = c;
      ctx.beginPath();
      ctx.moveTo(-3, -117);
      ctx.lineTo(2, -133);
      ctx.lineTo(10, -122);
      ctx.lineTo(16, -137);
      ctx.lineTo(23, -122);
      ctx.lineTo(31, -133);
      ctx.lineTo(33, -116);
      ctx.closePath();
      ctx.fill(); ctx.stroke();
      ctx.fillStyle = '#ff4d6d';
      ctx.beginPath(); ctx.arc(15, -124, 2, 0, Math.PI * 2); ctx.fill();
    }
  }

  function drawNeck(ctx, l) {
    var neck = l.neck;
    if (!neck) return;
    var c = color(l.colors.neck, 'blue');
    ctx.strokeStyle = INK;
    ctx.lineWidth = 3.2;

    if (neck === 'scarf') {
      ctx.fillStyle = c;
      roundRect(ctx, -2, -84, 30, 9, 4.5);
      ctx.save();
      ctx.translate(5, -80);
      ctx.rotate(-0.18);
      roundRect(ctx, 0, 0, 9, 26, 4);
      ctx.fill(); ctx.stroke();
      ctx.restore();
      roundRect(ctx, -2, -84, 30, 9, 4.5);
      ctx.fill(); ctx.stroke();
      ctx.strokeStyle = 'rgba(255,255,255,0.35)';
      ctx.lineWidth = 1.6;
      ctx.beginPath(); ctx.moveTo(2, -82); ctx.lineTo(24, -82); ctx.stroke();
    } else if (neck === 'bandana') {
      ctx.fillStyle = c;
      ctx.beginPath();
      ctx.moveTo(-2, -84);
      ctx.lineTo(26, -84);
      ctx.lineTo(12, -60);
      ctx.closePath();
      ctx.fill(); ctx.stroke();
      ctx.strokeStyle = 'rgba(255,255,255,0.4)';
      ctx.lineWidth = 1.5;
      ctx.beginPath(); ctx.moveTo(5, -81); ctx.lineTo(19, -81); ctx.stroke();
    } else if (neck === 'bowtie') {
      ctx.fillStyle = c;
      ctx.beginPath();
      ctx.moveTo(9, -78);
      ctx.lineTo(0, -83);
      ctx.lineTo(0, -72);
      ctx.closePath();
      ctx.fill(); ctx.stroke();
      ctx.beginPath();
      ctx.moveTo(12, -78);
      ctx.lineTo(21, -83);
      ctx.lineTo(21, -72);
      ctx.closePath();
      ctx.fill(); ctx.stroke();
      ctx.fillStyle = INK;
      ctx.beginPath(); ctx.arc(10.5, -77.5, 2.2, 0, Math.PI * 2); ctx.fill();
    } else if (neck === 'chain') {
      ctx.strokeStyle = c;
      ctx.lineWidth = 3.2;
      ctx.beginPath();
      ctx.moveTo(0, -82);
      ctx.quadraticCurveTo(12, -70, 24, -82);
      ctx.stroke();
      ctx.fillStyle = c;
      ctx.beginPath(); ctx.arc(12, -73, 3.4, 0, Math.PI * 2); ctx.fill();
      ctx.strokeStyle = INK;
      ctx.lineWidth = 1.6;
      ctx.stroke();
    } else if (neck === 'headphones') {
      ctx.strokeStyle = c;
      ctx.lineWidth = 4.5;
      ctx.beginPath();
      ctx.arc(15, -99, 33, Math.PI * 1.16, Math.PI * 1.84);
      ctx.stroke();
      ctx.fillStyle = c;
      ctx.strokeStyle = INK;
      ctx.lineWidth = 2.6;
      ctx.beginPath(); ctx.arc(-4, -104, 8.2, 0, Math.PI * 2); ctx.fill(); ctx.stroke();
      ctx.fillStyle = 'rgba(255,255,255,0.3)';
      ctx.beginPath(); ctx.arc(-5.5, -106, 2.4, 0, Math.PI * 2); ctx.fill();
    }
  }

  function drawBack(ctx, l, phase) {
    var back = l.back;
    if (!back) return;
    var c = color(l.colors.back, 'gold');
    ctx.strokeStyle = INK;
    ctx.lineWidth = 3.4;

    if (back === 'backpack') {
      ctx.fillStyle = c;
      roundRect(ctx, -32, -76, 22, 34, 8);
      ctx.fill(); ctx.stroke();
      roundRect(ctx, -29, -66, 16, 11, 4);
      ctx.fill(); ctx.stroke();
      ctx.strokeStyle = INK;
      ctx.lineWidth = 2.6;
      ctx.beginPath(); ctx.moveTo(-14, -72); ctx.quadraticCurveTo(-6, -70, -6, -62); ctx.stroke();
      ctx.beginPath(); ctx.moveTo(-14, -60); ctx.quadraticCurveTo(-7, -58, -6, -52); ctx.stroke();
    } else if (back === 'board') {
      ctx.save();
      ctx.translate(-30, -55);
      ctx.rotate(-0.22);
      ctx.fillStyle = c;
      roundRect(ctx, 0, -24, 12, 48, 6);
      ctx.fill(); ctx.stroke();
      ctx.fillStyle = INK;
      ctx.beginPath(); ctx.arc(3, -19, 2, 0, Math.PI * 2); ctx.fill();
      ctx.beginPath(); ctx.arc(9, 19, 2, 0, Math.PI * 2); ctx.fill();
      ctx.restore();
    } else if (back === 'guitar') {
      ctx.save();
      ctx.translate(-24, -54);
      ctx.rotate(0.35 + Math.sin(phase * 0.7) * 0.01);
      ctx.fillStyle = c;
      ctx.beginPath(); ctx.ellipse(0, 10, 12, 15, 0, 0, Math.PI * 2); ctx.fill(); ctx.stroke();
      ctx.fillStyle = '#2b1d18';
      ctx.beginPath(); ctx.arc(0, 8, 3.6, 0, Math.PI * 2); ctx.fill();
      ctx.strokeStyle = INK;
      ctx.lineWidth = 4;
      ctx.beginPath(); ctx.moveTo(0, -4); ctx.lineTo(6, -44); ctx.stroke();
      ctx.fillStyle = c;
      ctx.beginPath(); ctx.ellipse(7, -46, 5.5, 3.2, -0.2, 0, Math.PI * 2); ctx.fill(); ctx.stroke();
      ctx.restore();
    }
  }

  function drawHand(ctx, l, hx, hy) {
    var hand = l.hand;
    if (!hand) return;
    var c = color(l.colors.hand, 'red');
    ctx.strokeStyle = INK;
    ctx.lineWidth = 2.6;

    if (hand === 'pizza') {
      ctx.save();
      ctx.translate(hx + 2, hy - 2);
      ctx.rotate(0.25);
      ctx.fillStyle = c;
      ctx.beginPath();
      ctx.moveTo(-4, 0);
      ctx.lineTo(12, -6);
      ctx.lineTo(10, 10);
      ctx.closePath();
      ctx.fill(); ctx.stroke();
      ctx.strokeStyle = '#c9843c';
      ctx.lineWidth = 3;
      ctx.beginPath(); ctx.moveTo(-4, 0); ctx.lineTo(12, -6); ctx.stroke();
      ctx.fillStyle = '#e4534b';
      ctx.beginPath(); ctx.arc(4, 1, 1.7, 0, Math.PI * 2); ctx.fill();
      ctx.beginPath(); ctx.arc(7, 5, 1.5, 0, Math.PI * 2); ctx.fill();
      ctx.restore();
    } else if (hand === 'phone') {
      ctx.fillStyle = c;
      roundRect(ctx, hx, hy - 12, 8, 15, 2.4);
      ctx.fill(); ctx.stroke();
      ctx.fillStyle = 'rgba(120, 230, 255, 0.7)';
      roundRect(ctx, hx + 1.6, hy - 10, 4.8, 8, 1.2);
      ctx.fill();
    } else if (hand === 'rose') {
      ctx.strokeStyle = '#3f8f4f';
      ctx.lineWidth = 2.4;
      ctx.beginPath(); ctx.moveTo(hx, hy); ctx.lineTo(hx + 6, hy - 24); ctx.stroke();
      ctx.fillStyle = c;
      ctx.strokeStyle = INK;
      ctx.lineWidth = 2.2;
      ctx.beginPath(); ctx.arc(hx + 6, hy - 27, 5, 0, Math.PI * 2); ctx.fill(); ctx.stroke();
      ctx.fillStyle = '#3f8f4f';
      ctx.beginPath(); ctx.ellipse(hx + 1, hy - 14, 5, 2.2, -0.5, 0, Math.PI * 2); ctx.fill();
    } else if (hand === 'balloon') {
      ctx.strokeStyle = 'rgba(21,21,21,0.8)';
      ctx.lineWidth = 1.4;
      ctx.beginPath(); ctx.moveTo(hx, hy); ctx.quadraticCurveTo(hx + 12, hy - 40, hx + 6, hy - 70); ctx.stroke();
      ctx.fillStyle = c;
      ctx.strokeStyle = INK;
      ctx.lineWidth = 2.4;
      ctx.beginPath(); ctx.ellipse(hx + 6, hy - 78, 10, 12, 0.1, 0, Math.PI * 2); ctx.fill(); ctx.stroke();
      ctx.fillStyle = 'rgba(255,255,255,0.5)';
      ctx.beginPath(); ctx.ellipse(hx + 2, hy - 82, 3, 4, 0.3, 0, Math.PI * 2); ctx.fill();
    } else if (hand === 'bat') {
      ctx.save();
      ctx.translate(hx, hy);
      ctx.rotate(-0.75);
      ctx.strokeStyle = c;
      ctx.lineWidth = 6;
      ctx.beginPath(); ctx.moveTo(0, 0); ctx.lineTo(0, -34); ctx.stroke();
      ctx.strokeStyle = INK;
      ctx.lineWidth = 2.4;
      ctx.stroke();
      ctx.restore();
    }
  }

  function roundRect(ctx, x, y, w, h, r) {
    var rr = Math.min(r, w / 2, h / 2);
    ctx.beginPath();
    ctx.moveTo(x + rr, y);
    ctx.lineTo(x + w - rr, y);
    ctx.quadraticCurveTo(x + w, y, x + w, y + rr);
    ctx.lineTo(x + w, y + h - rr);
    ctx.quadraticCurveTo(x + w, y + h, x + w - rr, y + h);
    ctx.lineTo(x + rr, y + h);
    ctx.quadraticCurveTo(x, y + h, x, y + h - rr);
    ctx.lineTo(x, y + rr);
    ctx.quadraticCurveTo(x, y, x + rr, y);
    ctx.closePath();
  }

  /** Портрет для HUD/превью: канвас уже имеет размер, рисуем по центру. */
  function drawPortrait(canvas, look, opts) {
    if (!canvas || !canvas.getContext) return;
    var ctx = canvas.getContext('2d');
    var w = canvas.width || 160;
    var h = canvas.height || 160;
    var dpr = (opts && opts.dpr) || 1;
    ctx.setTransform(1, 0, 0, 1, 0, 0);
    ctx.clearRect(0, 0, w, h);
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    var cw = w / dpr, chh = h / dpr;
    var scale = Math.min(cw / 165, chh / 205) * 0.94;
    draw(ctx, cw / 2 - 4 * scale, chh * 0.9, scale, look, { walk: 0, phase: 0 });
  }

  return {
    VERSION: VERSION,
    SCHEMA: SCHEMA,
    SLOTS: SLOTS,
    COLORS: COLORS,
    FURS: FURS,
    ACCENTS: ACCENTS,
    CATALOG: CATALOG,
    item: item,
    itemsBySlot: itemsBySlot,
    priceOf: priceOf,
    slotOf: slotOf,
    color: color,
    defaultLook: defaultLook,
    normalize: normalize,
    equip: equip,
    unequip: unequip,
    recolor: recolor,
    serialize: serialize,
    describe: describe,
    starterOwned: starterOwned,
    draw: draw,
    drawPortrait: drawPortrait,
  };
});
