/* ============================================================
   Phone Skins — моды внешности виртуального телефона.
   ------------------------------------------------------------
   Идея: телефон целиком описывается темой (PRESETS / JSON-мод):
   обои, форма и стиль иконок, вид папок, оформление и анимация
   окон, док, цвета, шрифт, сетка. Смена мода = смена темы.
   Мод — чистые данные (JSON): он не может выполнять код.
   Перед установкой автоматически сохраняется снимок прошлой
   внешности; откат по снимку — одной кнопкой (15 минут —
   окно «быстрого отката», позже снимок доступен в истории).
   ============================================================ */
'use strict';

/* ===THEME-CORE-BEGIN=== */
/* Чистое ядро темы: пресеты, валидация модов, диффы. Без DOM —
   этот блок вырезает и проверяет tests/smoke.mjs. */
var SKINS_FORMAT = 'phone-skins-mod/1';
var SNAPSHOT_TTL_MS = 15 * 60 * 1000; // окно быстрого отката — 15 минут

var ENUMS = {
  iconShape: ['squircle', 'circle', 'square', 'blob'],
  iconStyle: ['color', 'mono', 'outline'],
  folderStyle: ['grid', 'stack', 'bubbles', 'list', 'drawer'],
  windowAnim: ['pop', 'slide', 'fade', 'bounce', 'flip'],
  windowStyle: ['glass', 'flat', 'retro', 'paper', 'neon'],
  dockStyle: ['pill', 'bar', 'floating', 'hidden']
};

var FIELD_LABELS = {
  wallpaper: 'Обои', wallpaperImage: 'Обои-картинка', iconShape: 'Форма иконок',
  iconStyle: 'Стиль иконок', folderStyle: 'Вид папок', windowAnim: 'Анимация окон',
  windowStyle: 'Оформление окон', dockStyle: 'Док (панель внизу)', accent: 'Акцентный цвет',
  onWall: 'Текст на обоях', ink: 'Текст в окнах', surface: 'Фон окон',
  font: 'Шрифт', gridCols: 'Сетка рабочего экрана', widget: 'Виджет часов', radius: 'Скругление окон'
};

var FIELD_VALUES = {
  iconShape: { squircle: 'Скруглённый квадрат', circle: 'Круг', square: 'Квадрат', blob: 'Капля' },
  iconStyle: { color: 'Цветные', mono: 'Монохром', outline: 'Контур' },
  folderStyle: { grid: 'Сетка 3×3', stack: 'Стопка карточек', bubbles: 'Пузыри', list: 'Список', drawer: 'Весь экран списком' },
  windowAnim: { pop: 'Pop (выпрыгивает)', slide: 'Slide (снизу)', fade: 'Fade (растворяется)', bounce: 'Bounce (прыгает)', flip: 'Flip (переворот)' },
  windowStyle: { glass: 'Стекло', flat: 'Плоские', retro: 'Ретро-окна', paper: 'Бумага', neon: 'Неоновые' },
  dockStyle: { pill: 'Таблетка', bar: 'Полоса', floating: 'Парящий', hidden: 'Без дока' }
};

var PERM_DEFS = {
  wallpaper: { label: 'Обои рабочего экрана', desc: 'заменить фон телефона и цвет надписей на нём' },
  home: { label: 'Рабочий экран', desc: 'перестроить сетку иконок, форму/стиль значков и виджет часов' },
  folders: { label: 'Папки', desc: 'изменить вид папок на рабочем экране и то, как они открываются' },
  windows: { label: 'Окна приложений', desc: 'поменять оформление окон, их скругление и анимации открытия' },
  dock: { label: 'Док и статус-бар', desc: 'изменить нижнюю панель быстрого запуска' }
};
var PERM_ORDER = ['wallpaper', 'home', 'folders', 'windows', 'dock'];
var FIELD_TO_PERMS = {
  wallpaper: ['wallpaper'], wallpaperImage: ['wallpaper'], onWall: ['wallpaper'],
  iconShape: ['home'], iconStyle: ['home'], gridCols: ['home'], widget: ['home'],
  folderStyle: ['folders'], windowAnim: ['windows'], windowStyle: ['windows'], radius: ['windows'],
  dockStyle: ['dock'], accent: ['home', 'windows'], surface: ['windows'], ink: ['windows'], font: ['home', 'windows']
};

var STOCK_THEME = {
  id: 'stock', name: 'Заводская • Стекло', author: 'Phone Skins', version: '1.0', builtin: true, sizeKB: 412,
  desc: 'Стандартная внешность из коробки: синий градиент, стеклянные окна с анимацией pop и аккуратные папки-сетки.',
  wallpaper: 'linear-gradient(160deg,#2f6fd6 0%,#00a8e8 55%,#37d5c4 100%)', wallpaperImage: null,
  iconShape: 'squircle', iconStyle: 'color', folderStyle: 'grid', windowAnim: 'pop',
  windowStyle: 'glass', dockStyle: 'pill',
  accent: '#2f7bff', onWall: '#ffffff', ink: '#17202c', surface: '#ffffff',
  font: "system-ui,'Segoe UI',sans-serif", gridCols: 4, widget: true, radius: 18,
  permissions: ['wallpaper', 'home', 'folders', 'windows', 'dock']
};

function mkPreset(p) { return Object.assign({}, STOCK_THEME, p); }

var PRESETS = [
  STOCK_THEME,
  mkPreset({
    id: 'retro', name: 'Ретро 2007', author: 'Phone Skins', version: '1.0', sizeKB: 268,
    desc: 'Кнопочный телефон и классический рабочий стол в одном флаконе: зелёное поле, квадратные контурные иконки, папки-списки и окна с переворотом.',
    wallpaper: 'linear-gradient(180deg,#6db3e8 0%,#a8d8f0 45%,#5da244 46%,#3c7a26 100%)',
    iconShape: 'square', iconStyle: 'outline', folderStyle: 'list', windowAnim: 'flip',
    windowStyle: 'retro', dockStyle: 'bar',
    accent: '#5da244', onWall: '#ffffff', ink: '#1c1c1c', surface: '#d4d0c8',
    font: "Tahoma,'Segoe UI',sans-serif", gridCols: 3, widget: false, radius: 4
  }),
  mkPreset({
    id: 'neon', name: 'Неон Токио', author: 'Phone Skins', version: '1.2', sizeKB: 388,
    desc: 'Тёмная тема с розовым неоном: круглые иконки, папки-пузыри, прыгающие окна и парящий док.',
    wallpaper: 'radial-gradient(circle at 25% 18%,#3b1054 0%,#160826 55%,#07030f 100%)',
    iconShape: 'circle', iconStyle: 'color', folderStyle: 'bubbles', windowAnim: 'bounce',
    windowStyle: 'neon', dockStyle: 'floating',
    accent: '#ff2ea6', onWall: '#ffe9f8', ink: '#f2e9ff', surface: '#150826',
    font: "'Courier New',monospace", gridCols: 4, widget: true, radius: 24
  }),
  mkPreset({
    id: 'paper', name: 'Бумага и чернила', author: 'Phone Skins', version: '1.0', sizeKB: 196,
    desc: 'Тёплый бумажный лист: монохромные квадратные иконки, папки стопкой карточек, окна растворяются как чернила.',
    wallpaper: 'linear-gradient(170deg,#f7f0dd,#e9dfc6)',
    iconShape: 'square', iconStyle: 'mono', folderStyle: 'stack', windowAnim: 'fade',
    windowStyle: 'paper', dockStyle: 'bar',
    accent: '#b3541e', onWall: '#4a3a20', ink: '#3d2f16', surface: '#fdf7e7',
    font: "Georgia,'Times New Roman',serif", gridCols: 3, widget: true, radius: 6
  }),
  mkPreset({
    id: 'acid', name: 'Кислотный пиксель', author: 'Phone Skins', version: '2.0', sizeKB: 520,
    desc: 'Дерзкий лайм и фиолет: иконки-капли, папки на весь экран, окна выезжают снизу. Батарейку не жалеет.',
    wallpaper: 'linear-gradient(150deg,#b6ff00 0%,#37e0a0 45%,#7a3cff 100%)',
    iconShape: 'blob', iconStyle: 'color', folderStyle: 'drawer', windowAnim: 'slide',
    windowStyle: 'flat', dockStyle: 'pill',
    accent: '#5b21b6', onWall: '#14260a', ink: '#131313', surface: '#ffffff',
    font: "'Courier New',monospace", gridCols: 5, widget: false, radius: 10
  }),
  mkPreset({
    id: 'mono', name: 'Минимал • Монохром', author: 'Phone Skins', version: '1.1', sizeKB: 154,
    desc: 'Белый, серый и ничего лишнего: круглые монохромные иконки, папки списком, большие часы и ноль анимационного шума.',
    wallpaper: 'linear-gradient(180deg,#f4f5f7,#dfe3e8)',
    iconShape: 'circle', iconStyle: 'mono', folderStyle: 'list', windowAnim: 'fade',
    windowStyle: 'flat', dockStyle: 'hidden',
    accent: '#111418', onWall: '#22262c', ink: '#22262c', surface: '#ffffff',
    font: "system-ui,'Segoe UI',sans-serif", gridCols: 3, widget: true, radius: 2
  })
];

function slugify(s) {
  return String(s || '').toLowerCase().replace(/[^a-z0-9а-яё]+/gi, '-')
    .replace(/^-+|-+$/g, '').slice(0, 40);
}

function isSafeCssText(v) {
  // Мод — только данные: никаких url(), javascript:, кавычек и разметки.
  return typeof v === 'string' && v.length <= 400 && !/[<>"']/.test(v) &&
    !/javascript:|expression\s*\(|url\s*\(/i.test(v);
}

/* Проверяет JSON мода и собирает полную тему поверх базовой
   (неуказанные поля наследуются от текущей темы — можно менять
   только обои, только папки и т.д.). */
function validateMod(raw, baseTheme, sourceName) {
  var errors = [];
  if (!raw || typeof raw !== 'object' || Array.isArray(raw)) {
    return { ok: false, errors: ['Файл мода должен быть JSON-объектом темы.'] };
  }
  if (raw.format && raw.format !== SKINS_FORMAT) {
    errors.push('Неизвестный формат «' + raw.format + '» (ожидается ' + SKINS_FORMAT + ').');
  }
  var src = (raw.theme && typeof raw.theme === 'object' && !Array.isArray(raw.theme)) ? raw.theme : raw;
  var allowed = ['id', 'name', 'author', 'version', 'desc', 'sizeKB', 'wallpaper', 'wallpaperImage',
    'iconShape', 'iconStyle', 'folderStyle', 'windowAnim', 'windowStyle', 'dockStyle',
    'accent', 'onWall', 'ink', 'surface', 'font', 'gridCols', 'widget', 'radius', 'permissions'];
  var theme = {};
  allowed.forEach(function (k) { if (src[k] !== undefined) theme[k] = src[k]; });

  if (typeof theme.name !== 'string' || !theme.name.trim()) {
    theme.name = sourceName ? sourceName.replace(/\.[^.]+$/, '') : 'Мой мод';
  }
  theme.name = String(theme.name).slice(0, 60);

  Object.keys(ENUMS).forEach(function (f) {
    if (theme[f] !== undefined && ENUMS[f].indexOf(theme[f]) === -1) {
      errors.push('Поле «' + f + '»: значение «' + theme[f] + '» не разрешено (можно: ' + ENUMS[f].join(', ') + ').');
    }
  });
  ['accent', 'onWall', 'ink', 'surface'].forEach(function (f) {
    if (theme[f] !== undefined && !/^#[0-9a-fA-F]{3,8}$/.test(String(theme[f]))) {
      errors.push('Поле «' + f + '» должно быть цветом вида #rrggbb.');
    }
  });
  if (theme.wallpaper !== undefined && !isSafeCssText(theme.wallpaper)) {
    errors.push('Поле «wallpaper»: только градиент или цвет без url() и кавычек (картинку — кнопкой «Мод из картинки»).');
  }
  if (theme.wallpaperImage !== undefined && theme.wallpaperImage !== null) {
    if (typeof theme.wallpaperImage !== 'string' || theme.wallpaperImage.indexOf('data:image/') !== 0 || theme.wallpaperImage.length > 1500000) {
      errors.push('Поле «wallpaperImage»: только data:image/... и не тяжелее ~1 МБ.');
    }
  }
  if (theme.font !== undefined && (typeof theme.font !== 'string' || theme.font.length > 90 || /[<>;{}]/.test(theme.font))) {
    errors.push('Поле «font»: недопустимое значение шрифта.');
  }
  if (theme.gridCols !== undefined && (!Number.isInteger(theme.gridCols) || theme.gridCols < 3 || theme.gridCols > 5)) {
    errors.push('Поле «gridCols»: целое число от 3 до 5.');
  }
  if (theme.radius !== undefined && (typeof theme.radius !== 'number' || theme.radius < 0 || theme.radius > 40)) {
    errors.push('Поле «radius»: число от 0 до 40.');
  }
  if (theme.widget !== undefined && typeof theme.widget !== 'boolean') {
    errors.push('Поле «widget»: true или false.');
  }
  if (theme.permissions !== undefined) {
    if (!Array.isArray(theme.permissions) || theme.permissions.some(function (p) { return PERM_ORDER.indexOf(p) === -1; })) {
      errors.push('Поле «permissions»: только ' + PERM_ORDER.join(', ') + '.');
    }
  }
  if (errors.length) return { ok: false, errors: errors };

  var merged = Object.assign({}, STOCK_THEME, baseTheme || STOCK_THEME, theme);
  merged.id = theme.id ? (slugify(theme.id) || slugify(merged.name) || 'custom-mod') : (slugify(merged.name) || 'custom-mod');
  merged.author = (typeof theme.author === 'string' && theme.author.trim()) ? theme.author.slice(0, 40) : 'Вы';
  merged.version = String(theme.version || '1.0').slice(0, 20);
  merged.desc = (typeof merged.desc === 'string' && merged.desc.trim()) ? merged.desc.slice(0, 240) : 'Ваш мод внешности.';
  merged.sizeKB = Number.isFinite(theme.sizeKB) ? theme.sizeKB : Math.round(merged.wallpaperImage ? merged.wallpaperImage.length / 1024 + 120 : 180 + Math.random() * 380);
  merged.builtin = false;
  if (!Array.isArray(merged.permissions) || !merged.permissions.length) merged.permissions = PERM_ORDER.slice();
  return { ok: true, theme: merged };
}

function formatVal(field, theme) {
  if (!theme) return '—';
  var v = theme[field];
  if (field === 'wallpaper') return theme.wallpaperImage ? 'Картинка-обои' : 'Градиентные обои';
  if (field === 'wallpaperImage') return v ? 'Картинка-обои' : 'Без картинки';
  if (field === 'font') return String(v || '').split(',')[0];
  if (field === 'gridCols') return v + ' колонки';
  if (field === 'radius') return v + ' px';
  if (field === 'widget') return v ? 'Виджет есть' : 'Виджета нет';
  if (FIELD_VALUES[field]) return FIELD_VALUES[field][v] || String(v);
  return String(v);
}

function diffThemes(a, b) {
  var fields = ['wallpaper', 'wallpaperImage', 'iconShape', 'iconStyle', 'folderStyle', 'windowAnim',
    'windowStyle', 'dockStyle', 'accent', 'onWall', 'ink', 'surface', 'font', 'gridCols', 'widget', 'radius'];
  var out = [];
  fields.forEach(function (f) {
    if (a[f] !== b[f]) out.push({ field: f, label: FIELD_LABELS[f], from: formatVal(f, a), to: formatVal(f, b) });
  });
  return out;
}

/* Доступы мода = части телефона, которые реально изменятся
   (плюс явно объявленные в моде), в фиксированном порядке. */
function permissionsForDiff(diff, declared) {
  var set = {};
  (diff || []).forEach(function (d) { (FIELD_TO_PERMS[d.field] || []).forEach(function (p) { set[p] = true; }); });
  (declared || []).forEach(function (p) { if (PERM_ORDER.indexOf(p) !== -1) set[p] = true; });
  return PERM_ORDER.filter(function (p) { return set[p]; }).map(function (p) {
    return { key: p, label: PERM_DEFS[p].label, desc: PERM_DEFS[p].desc };
  });
}

function iconRadius(shape) {
  return { squircle: '28%', circle: '50%', square: '10%', blob: '58% 42% 55% 45% / 55% 48% 52% 45%' }[shape] || '28%';
}

function wallpaperCss(theme) {
  if (theme.wallpaperImage) return 'url("' + theme.wallpaperImage + '") center / cover no-repeat';
  return theme.wallpaper;
}

function snapshotCountdown(at, now) {
  var left = SNAPSHOT_TTL_MS - ((now || Date.now()) - at);
  if (left <= 0) return '15 минут вышло — снимок в истории';
  var m = Math.floor(left / 60000), s = Math.floor((left % 60000) / 1000);
  return 'быстрый откат: ' + m + ':' + (s < 10 ? '0' : '') + s + ' из 15:00';
}
/* ===THEME-CORE-END=== */

if (typeof window !== 'undefined') {
  window.PhoneSkins = {
    PRESETS: PRESETS, STOCK_THEME: STOCK_THEME, validateMod: validateMod,
    diffThemes: diffThemes, permissionsForDiff: permissionsForDiff, snapshotCountdown: snapshotCountdown
  };
}

/* ============================================================
   DOM-приложение: телефон, каталог, модалка установки, откат.
   ============================================================ */
if (typeof document !== 'undefined') (function () {
  var $ = function (s, r) { return (r || document).querySelector(s); };
  var esc = function (s) {
    return String(s == null ? '' : s).replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;');
  };

  var APPS = [
    { id: 'chat', name: 'Сообщения', icon: '💬', h: 160, badge: 3 },
    { id: 'photos', name: 'Фото', icon: '🖼️', h: 265 },
    { id: 'camera', name: 'Камера', icon: '📷', h: 205 },
    { id: 'music', name: 'Музыка', icon: '🎵', h: 330 },
    { id: 'notes', name: 'Заметки', icon: '📝', h: 45 },
    { id: 'maps', name: 'Карты', icon: '🗺️', h: 140 },
    { id: 'clock', name: 'Часы', icon: '🕐', h: 220 },
    { id: 'settings', name: 'Настройки', icon: '⚙️', h: 230 }
  ];
  var EXTRA_APPS = [
    { id: 'arcade', name: 'Аркады', icon: '🕹️', h: 280 },
    { id: 'races', name: 'Гонки', icon: '🏎️', h: 20 },
    { id: 'puzzle', name: 'Головоломки', icon: '🧩', h: 90 },
    { id: 'mail', name: 'Почта', icon: '✉️', h: 200 },
    { id: 'docs', name: 'Документы', icon: '📄', h: 210 },
    { id: 'files', name: 'Файлы', icon: '📁', h: 45 }
  ];
  var ALL_APPS = APPS.concat(EXTRA_APPS);
  var FOLDERS = [
    { id: 'folder-games', name: 'Игры', apps: ['arcade', 'races', 'puzzle'] },
    { id: 'folder-work', name: 'Работа', apps: ['mail', 'docs', 'files'] }
  ];
  var HOME_ORDER = ['chat', 'photos', 'folder-games', 'camera', 'music', 'notes', 'folder-work', 'maps', 'clock', 'settings'];
  var DOCK_APPS = ['chat', 'camera', 'music', 'photos'];
  function appById(id) { return ALL_APPS.find(function (a) { return a.id === id; }); }

  /* ---------- состояние ---------- */
  var LS_KEY = 'phone-skins:v1';
  var state = { currentId: 'stock', customMods: {}, snapshots: [] };
  try {
    var saved = JSON.parse(localStorage.getItem(LS_KEY) || 'null');
    if (saved && typeof saved === 'object') state = Object.assign(state, saved);
  } catch (e) { /* стартуем с заводской */ }
  if (!state.customMods || typeof state.customMods !== 'object') state.customMods = {};
  if (!Array.isArray(state.snapshots)) state.snapshots = [];

  /* Мост к нативному слою APK (window.AndroidSkin). В браузере его нет. */
  var nativeBridge = (typeof window !== 'undefined' && window.AndroidSkin) ? window.AndroidSkin : null;
  if (nativeBridge && nativeBridge.getStateJson && !localStorage.getItem(LS_KEY)) {
    try {
      var bs = JSON.parse(nativeBridge.getStateJson() || 'null');
      if (bs && typeof bs === 'object') {
        if (typeof bs.currentId === 'string') state.currentId = bs.currentId;
        if (bs.customMods && typeof bs.customMods === 'object') state.customMods = bs.customMods;
        if (Array.isArray(bs.snapshots)) state.snapshots = bs.snapshots;
      }
    } catch (e) { /* стартуем как обычно */ }
  }

  function saveState() {
    try { localStorage.setItem(LS_KEY, JSON.stringify(state)); }
    catch (e) { toast('Браузер не сохранил состояние: хранилище переполнено (тяжёлые обои?).', 'err'); }
    /* В APK то же состояние дублируется в файлы приложения — часть снимка. */
    if (nativeBridge && nativeBridge.saveStateJson) {
      try { nativeBridge.saveStateJson(JSON.stringify(state)); } catch (e) { /* ignore */ }
    }
  }
  function getThemeById(id) { return PRESETS.find(function (p) { return p.id === id; }) || state.customMods[id] || null; }
  function currentTheme() { return getThemeById(state.currentId) || STOCK_THEME; }
  function allMods() { return PRESETS.concat(Object.values(state.customMods)); }
  function ensureThemeKnown(theme) {
    if (!PRESETS.some(function (p) { return p.id === theme.id; })) state.customMods[theme.id] = theme;
  }
  function registerCustom(theme) {
    var base = theme.id, i = 2;
    while (getThemeById(theme.id)) theme.id = base + '-' + (i++);
    state.customMods[theme.id] = theme;
    saveState();
    return theme;
  }

  /* ---------- элементы ---------- */
  var phoneEl = $('#phone'), homeGrid = $('#home-grid'), dockEl = $('#dock'),
    sheetEl = $('#folder-sheet'), winsEl = $('#wins'), widgetEl = $('#widget'),
    overlayEl = $('#phone-overlay'), catalogEl = $('#catalog'), snapshotsEl = $('#snapshots'),
    modalBack = $('#modal-back'), modalBody = $('#modal-body');

  /* ---------- тосты ---------- */
  function toast(msg, type) {
    var t = document.createElement('div');
    t.className = 'toast' + (type ? ' ' + type : '');
    t.textContent = msg;
    $('#toasts').appendChild(t);
    setTimeout(function () { t.remove(); }, 4600);
  }

  /* ---------- рендер телефона ---------- */
  function folderTiles(f) {
    return f.apps.slice(0, 4).map(function (aid) {
      var a = appById(aid);
      return '<span style="--h:' + a.h + '">' + a.icon + '</span>';
    }).join('');
  }
  function renderHome() {
    homeGrid.innerHTML = HOME_ORDER.map(function (id) {
      var f = FOLDERS.find(function (x) { return x.id === id; });
      if (f) {
        return '<button class="h-item" data-kind="folder" data-folder="' + f.id + '" type="button">' +
          '<span class="h-ic f-ic"><span class="f-tiles">' + folderTiles(f) + '</span></span>' + esc(f.name) + '</button>';
      }
      var a = appById(id);
      return '<button class="h-item" data-app="' + a.id + '" type="button">' +
        '<span class="h-ic app" style="--h:' + a.h + '">' + a.icon +
        (a.badge ? '<span class="h-badge">' + a.badge + '</span>' : '') + '</span>' + esc(a.name) + '</button>';
    }).join('');
  }
  function renderDock() {
    dockEl.innerHTML = DOCK_APPS.map(function (id) {
      var a = appById(id);
      return '<button class="d-ic" data-app="' + a.id + '" type="button" style="--h:' + a.h + '" aria-label="' + esc(a.name) + '">' + a.icon + '</button>';
    }).join('');
  }
  var openWins = new Map(), zTop = 100;
  function closeAllWindows() { winsEl.innerHTML = ''; openWins.clear(); }
  function closeFolder() { sheetEl.hidden = true; sheetEl.innerHTML = ''; }

  function applyTheme(theme, animate) {
    var p = phoneEl;
    p.style.setProperty('--wall', wallpaperCss(theme));
    p.style.setProperty('--accent', theme.accent);
    p.style.setProperty('--surface', theme.surface);
    p.style.setProperty('--ink', theme.ink);
    p.style.setProperty('--onwall', theme.onWall);
    p.style.setProperty('--icon-r', iconRadius(theme.iconShape));
    p.style.setProperty('--win-r', theme.radius + 'px');
    p.style.setProperty('--phone-font', theme.font);
    p.style.setProperty('--cols', String(theme.gridCols));
    p.dataset.iconstyle = theme.iconStyle;
    p.dataset.folder = theme.folderStyle;
    p.dataset.winstyle = theme.windowStyle;
    p.dataset.dock = theme.dockStyle;
    widgetEl.hidden = !theme.widget;
    renderHome(); renderDock(); closeFolder(); closeAllWindows();
    $('#cur-name').textContent = theme.name;
    $('#cur-meta').textContent = '— ' + theme.author + ' v' + theme.version;
    if (animate) {
      p.classList.remove('switching'); void p.offsetWidth; p.classList.add('switching');
      setTimeout(function () { p.classList.remove('switching'); }, 600);
    }
  }

  /* ---------- папки ---------- */
  function openFolder(id) {
    var f = FOLDERS.find(function (x) { return x.id === id; });
    if (!f) return;
    var theme = currentTheme();
    var full = theme.folderStyle === 'drawer';
    sheetEl.className = 'folder-sheet ' + (full ? 'full' : 'inside') + ' win-anim-' + theme.windowAnim;
    sheetEl.innerHTML =
      '<div class="fs-head"><span class="fs-title">' + esc(f.name) + '</span>' +
      '<button class="fs-x" data-close-folder type="button" aria-label="Закрыть папку">✕</button></div>' +
      '<div class="fs-grid">' + f.apps.map(function (aid) {
        var a = appById(aid);
        return '<button class="fs-app" data-app="' + a.id + '" type="button">' +
          '<span class="fs-ic" style="--h:' + a.h + '">' + a.icon + '</span>' + esc(a.name) + '</button>';
      }).join('') + '</div>';
    sheetEl.hidden = false;
  }
  sheetEl.addEventListener('click', function (e) {
    if (e.target.closest('[data-close-folder]')) { closeFolder(); return; }
    var b = e.target.closest('[data-app]');
    if (b) { closeFolder(); openApp(b.getAttribute('data-app')); }
  });

  /* ---------- окна приложений ---------- */
  function photoTiles() {
    var rand = null;
    try { if (window.GamesEngine && window.GamesEngine.rng) rand = window.GamesEngine.rng('phone-skins-photos'); } catch (e) { /* hues ниже */ }
    var out = '';
    for (var i = 0; i < 12; i++) {
      var h = rand ? Math.floor(rand.next() * 360) : (i * 30 + 15) % 360;
      out += '<div style="background:linear-gradient(140deg,hsl(' + h + ' 75% 62%),hsl(' + ((h + 50) % 360) + ' 80% 42%))"></div>';
    }
    return out;
  }
  function appBodyHTML(app) {
    var theme = currentTheme();
    switch (app.id) {
      case 'camera':
        return '<div class="cam-view"><button class="cam-btn" data-cam type="button" aria-label="Сделать фото">📷</button></div>' +
          '<p class="center dim" data-cam-cap style="margin-top:10px">Нажмите на кнопку — вспышка и снимок в Фото.</p>';
      case 'photos':
        return '<div class="app-photo-grid">' + photoTiles() + '</div><p class="dim" data-photo-cap style="margin-top:10px">12 фото из поездки.</p>';
      case 'music':
        return '<p><b>Неоновый город</b> — Synthwave Band</p><div class="eq"><span></span><span></span><span></span><span></span><span></span></div>' +
          '<button class="mini-btn" data-play type="button">▶ Играть</button> <span class="dim" style="margin-left:8px">3:24</span>';
      case 'notes': {
        var savedNote = '';
        try { savedNote = localStorage.getItem('phone-skins:note') || ''; } catch (e) { /* пусто */ }
        return '<textarea class="notes-area" data-note placeholder="Пишите заметку… она сохранится в этом браузере.">' + esc(savedNote) + '</textarea>' +
          '<p class="dim" style="margin-top:6px">Автосохранение при вводе.</p>';
      }
      case 'chat':
        return '<div class="chat-msgs" data-msgs>' +
          '<div class="bubble">Привет! Поставил новый мод внешности 📱</div>' +
          '<div class="bubble me">Вау, папки вообще другие стали!</div></div>' +
          '<form class="chat-form" data-chat><input data-chat-in placeholder="Сообщение…" autocomplete="off"><button type="submit">➤</button></form>';
      case 'clock':
        return '<div class="big-time win-clock">--:--</div><p class="center dim">Текущее время телефона</p>';
      case 'maps':
        return '<div class="map-sim"><span class="map-pin">📍</span></div><p style="margin-top:10px">Вы здесь. До дома — 12 минут пешком.</p>';
      case 'settings':
        return '<div class="set-row"><span>Тема сейчас</span><b>' + esc(theme.name) + '</b></div>' +
          '<div class="set-row"><span>Снимков для отката</span><b>' + state.snapshots.length + '</b></div>' +
          '<div class="set-row"><span>Откатить установку</span><button class="mini-btn" data-set-rollback type="button" ' + (state.snapshots.length ? '' : 'disabled') + '>↩ Откатить</button></div>' +
          '<div class="set-row"><span>Сбросить внешность</span><button class="mini-btn" data-set-factory type="button">К заводской</button></div>';
      default:
        return '<p class="center" style="font-size:40px;margin-top:30px">' + app.icon + '</p><p class="center">«' + esc(app.name) + '» — приложение этого мода.</p>';
    }
  }
  var CHAT_REPLIES = ['Понял тебя!', 'Смотри, какой мод теперь стоит — красота?', 'Откат работает отлично, проверял 👍', 'Ок, принято!', 'Давай попробуем другой мод из каталога'];
  function wireAppBody(win, app) {
    var body = win.querySelector('.win-body');
    var cam = body.querySelector('[data-cam]');
    if (cam) cam.addEventListener('click', function () {
      body.classList.remove('cam-flash'); void body.offsetWidth; body.classList.add('cam-flash');
      var cap = body.querySelector('[data-cam-cap]'); if (cap) cap.textContent = '📸 Снимок сохранён в Фото (вкладка рядом).';
    });
    var grid = body.querySelector('.app-photo-grid');
    if (grid) grid.addEventListener('click', function (e) {
      if (!e.target.closest('div')) return;
      var cap = body.querySelector('[data-photo-cap]'); if (cap) cap.textContent = 'Открыли фото крупным планом (почти).';
    });
    var play = body.querySelector('[data-play]');
    if (play) play.addEventListener('click', function () {
      var eq = body.querySelector('.eq');
      var on = eq.classList.toggle('playing');
      play.textContent = on ? '⏸ Пауза' : '▶ Играть';
    });
    var note = body.querySelector('[data-note]');
    if (note) note.addEventListener('input', function () {
      try { localStorage.setItem('phone-skins:note', note.value); } catch (e) { /* ignore */ }
    });
    var form = body.querySelector('[data-chat]');
    if (form) form.addEventListener('submit', function (e) {
      e.preventDefault();
      var input = body.querySelector('[data-chat-in]');
      var text = input.value.trim(); if (!text) return;
      var msgs = body.querySelector('[data-msgs]');
      var b = document.createElement('div'); b.className = 'bubble me'; b.textContent = text; msgs.appendChild(b);
      input.value = '';
      body.scrollTop = body.scrollHeight;
      setTimeout(function () {
        if (!document.body.contains(msgs)) return;
        var r = document.createElement('div'); r.className = 'bubble';
        r.textContent = CHAT_REPLIES[(msgs.children.length + 1) % CHAT_REPLIES.length];
        msgs.appendChild(r); body.scrollTop = body.scrollHeight;
      }, 750);
    });
    var rb = body.querySelector('[data-set-rollback]');
    if (rb) rb.addEventListener('click', function () {
      if (state.snapshots.length) rollbackTo(state.snapshots[0].id);
    });
    var fac = body.querySelector('[data-set-factory]');
    if (fac) fac.addEventListener('click', function () {
      installWithOverlay(STOCK_THEME, 'Перед сбросом к заводской', function () { toast('Вернули заводскую внешность. Откат доступен по кнопке выше.'); });
    });
  }
  function bringToFront(win) { win.style.zIndex = ++zTop; }
  function openApp(id) {
    var app = appById(id); if (!app) return;
    var existing = openWins.get(id);
    if (existing) { bringToFront(existing); return; }
    var theme = currentTheme();
    var win = document.createElement('div');
    win.className = 'win win-anim-' + theme.windowAnim;
    win.style.zIndex = ++zTop;
    win.innerHTML =
      '<div class="win-bar"><span class="win-ic">' + app.icon + '</span>' +
      '<span class="win-title">' + esc(app.name) + '</span>' +
      '<button class="win-btn" data-act="max" type="button" aria-label="Развернуть окно">▢</button>' +
      '<button class="win-btn" data-act="close" type="button" aria-label="Закрыть окно">✕</button></div>' +
      '<div class="win-body">' + appBodyHTML(app) + '</div>';
    winsEl.appendChild(win);
    openWins.set(id, win);
    wireAppBody(win, app);

    win.addEventListener('pointerdown', function () { bringToFront(win); });
    win.querySelector('[data-act="close"]').addEventListener('click', function () {
      win.remove(); openWins.delete(id);
    });
    win.querySelector('[data-act="max"]').addEventListener('click', function () { win.classList.toggle('max'); });
    /* перетаскивание за заголовок */
    var bar = win.querySelector('.win-bar');
    bar.addEventListener('pointerdown', function (e) {
      if (e.target.closest('.win-btn') || win.classList.contains('max')) return;
      var phoneRect = phoneEl.getBoundingClientRect();
      var startX = e.clientX, startY = e.clientY, origL = win.offsetLeft, origT = win.offsetTop;
      bar.setPointerCapture(e.pointerId);
      function move(ev) {
        var maxL = phoneRect.width - win.offsetWidth, maxT = phoneRect.height - win.offsetHeight;
        win.style.left = Math.max(0, Math.min(maxL, origL + (ev.clientX - startX))) + 'px';
        win.style.top = Math.max(36, Math.min(maxT, origT + (ev.clientY - startY))) + 'px';
      }
      function up() { bar.removeEventListener('pointermove', move); bar.removeEventListener('pointerup', up); }
      bar.addEventListener('pointermove', move);
      bar.addEventListener('pointerup', up);
    });
  }
  function phoneTap(e) {
    var appBtn = e.target.closest('[data-app]');
    if (appBtn && phoneEl.contains(appBtn)) { openApp(appBtn.getAttribute('data-app')); return; }
    var folderBtn = e.target.closest('[data-kind="folder"]');
    if (folderBtn) openFolder(folderBtn.getAttribute('data-folder'));
  }
  homeGrid.addEventListener('click', phoneTap);
  dockEl.addEventListener('click', phoneTap);

  /* ---------- мини-превью для каталога и модалки ---------- */
  function miniHTML(theme) {
    var bg = theme.wallpaperImage
      ? "background-image:url('" + theme.wallpaperImage + "');background-size:cover;background-position:center;"
      : 'background:' + theme.wallpaper + ';';
    var style = bg + '--onwall:' + theme.onWall + ';--surface:' + theme.surface + ';--accent:' + theme.accent +
      ';--icon-r:' + iconRadius(theme.iconShape) + ';--win-r:' + theme.radius + 'px;--phone-font:' + theme.font + ';--mcols:' + theme.gridCols + ';';
    var minis = APPS.slice(0, 8).map(function (a) {
      return '<div class="m-ic" style="--h:' + a.h + '">' + a.icon + '</div>';
    }).join('');
    return '<div class="mini" data-iconstyle="' + theme.iconStyle + '" data-winstyle="' + theme.windowStyle +
      '" data-dock="' + theme.dockStyle + '" style="' + style + '">' +
      '<div class="m-status"><span>9:41</span><span>📶 🔋</span></div>' +
      (theme.widget ? '<div class="m-widget"></div>' : '') +
      '<div class="m-grid">' + minis + '</div>' +
      '<div class="m-win"><div class="m-winbar"></div></div>' +
      (theme.dockStyle !== 'hidden' ? '<div class="m-dock"><span></span><span></span><span></span><span></span></div>' : '') +
      '</div>';
  }

  /* ---------- каталог ---------- */
  function chip(txt) { return '<span class="chip">' + esc(txt) + '</span>'; }
  function renderCatalog() {
    var cur = currentTheme();
    catalogEl.innerHTML = allMods().map(function (t) {
      var active = t.id === cur.id;
      return '<article class="mod-card' + (active ? ' active' : '') + '">' +
        miniHTML(t) +
        '<h3>' + esc(t.name) + '</h3>' +
        '<div class="mod-meta">' + esc(t.author) + ' • v' + esc(t.version) + ' • ~' + t.sizeKB + ' КБ' + (t.builtin ? '' : ' • ваш мод') + '</div>' +
        '<p class="mod-desc">' + esc(t.desc) + '</p>' +
        '<div class="chips">' +
        chip(FIELD_VALUES.folderStyle[t.folderStyle]) +
        chip(FIELD_VALUES.windowAnim[t.windowAnim]) +
        chip(FIELD_VALUES.iconShape[t.iconShape]) +
        '</div>' +
        '<div class="mod-foot">' +
        (active
          ? '<span class="badge-on">● Сейчас активен</span>'
          : '<button class="btn primary" data-preview="' + t.id + '" type="button">Превью и установка</button>') +
        (t.builtin ? '' : '<button class="icon-btn" data-delmod="' + t.id + '" type="button" title="Удалить мод" aria-label="Удалить мод">✕</button>') +
        '</div></article>';
    }).join('');
  }
  catalogEl.addEventListener('click', function (e) {
    var prev = e.target.closest('[data-preview]');
    if (prev) { var t = getThemeById(prev.getAttribute('data-preview')); if (t) openPreview(t); return; }
    var del = e.target.closest('[data-delmod]');
    if (del) {
      delete state.customMods[del.getAttribute('data-delmod')];
      saveState(); renderCatalog();
      toast('Мод удалён из каталога. Снимки с ним в истории остались — откат на него всё ещё возможен.');
    }
  });

  /* ---------- снимки и откат ---------- */
  function pushSnapshot(theme, label) {
    state.snapshots.unshift({
      id: 'snap-' + Date.now().toString(36) + '-' + Math.floor(Math.random() * 999),
      at: Date.now(),
      label: label || ('Перед «' + theme.name + '»'),
      theme: JSON.parse(JSON.stringify(theme))
    });
    if (state.snapshots.length > 10) state.snapshots.length = 10;
    saveState();
  }
  function updateCountdowns() {
    document.querySelectorAll('[data-cd]').forEach(function (el) {
      el.textContent = snapshotCountdown(Number(el.getAttribute('data-cd')));
    });
    var bar = $('#rollback-bar');
    if (state.snapshots.length && !bar.hidden) {
      $('#rb-count').textContent = snapshotCountdown(state.snapshots[0].at);
    }
  }
  function renderSnapshots() {
    if (!state.snapshots.length) {
      snapshotsEl.innerHTML = '<p class="empty">Снимков пока нет. Перед каждой установкой модов мы автоматически сохраняем снимок текущей внешности — вернуться можно в один тап.</p>';
    } else {
      snapshotsEl.innerHTML = state.snapshots.map(function (s) {
        var time = new Date(s.at).toLocaleTimeString('ru-RU', { hour: '2-digit', minute: '2-digit' });
        return '<div class="snapshot"><div class="s-main"><b>↩ Вернуть: ' + esc(s.theme.name) + '</b>' +
          '<span class="s-sub">' + esc(s.label) + ' • ' + time + ' • <span class="hot" data-cd="' + s.at + '"></span></span></div>' +
          '<button class="btn" data-restore="' + s.id + '" type="button">Вернуть</button>' +
          '<button class="icon-btn" data-delsnap="' + s.id + '" type="button" aria-label="Удалить снимок">✕</button></div>';
      }).join('');
    }
    updateRollbackBar();
    updateCountdowns();
  }
  function updateRollbackBar() {
    var bar = $('#rollback-bar');
    if (!state.snapshots.length) { bar.hidden = true; return; }
    bar.hidden = false;
    $('#rb-text').textContent = 'Снимок внешности «' + state.snapshots[0].theme.name + '» сохранён.';
    updateCountdowns();
  }
  snapshotsEl.addEventListener('click', function (e) {
    var r = e.target.closest('[data-restore]');
    if (r) { rollbackTo(r.getAttribute('data-restore')); return; }
    var d = e.target.closest('[data-delsnap]');
    if (d) {
      state.snapshots = state.snapshots.filter(function (s) { return s.id !== d.getAttribute('data-delsnap'); });
      saveState(); renderSnapshots();
      toast('Снимок удалён.');
    }
  });
  function rollbackTo(snapId) {
    var snap = state.snapshots.find(function (s) { return s.id === snapId; });
    if (!snap) return;
    var target = JSON.parse(JSON.stringify(snap.theme));
    /* APK: сначала нативно восстанавливаем всю папку снимка (код, текстуры,
       изображения — всё как было в момент снимка), потом тему из снимка. */
    if (nativeBridge && snap.nativeId && nativeBridge.restoreDir) {
      try { nativeBridge.restoreDir(snap.nativeId); } catch (e) { /* ignore */ }
    }
    installWithOverlay(target, 'Перед откатом на «' + target.name + '»', function () {
      toast('Откат выполнен: вернули внешность «' + target.name + '». Сам откат тоже сохранился снимком — можно передумать обратно.');
    });
  }
  $('#btn-rollback').addEventListener('click', function () {
    if (state.snapshots.length) rollbackTo(state.snapshots[0].id);
  });

  /* Возврат к заводской внешности — НЕ сброс телефона: в вебе это снимок +
     заводская тема, в APK нативный слой ещё и переписывает всю рабочую
     папку из эталонной копии в APK (код, текстуры, картинки — байт-в-байт),
     а сама заводская копия внутри APK никогда не меняется модами. */
  function resetToFactory() {
    if (nativeBridge && nativeBridge.factoryReset) {
      pushSnapshot(currentTheme(), 'Перед возвратом к заводской внешности');
      state.currentId = 'stock';
      state.customMods = {};
      saveState();
      try { nativeBridge.factoryReset(); } catch (e) { /* ignore */ }
      toast('Возвращаем заводскую внешность целиком из APK…');
      setTimeout(function () { location.reload(); }, 700);
      return;
    }
    installWithOverlay(STOCK_THEME, 'Перед возвратом к заводской', function () {
      toast('Заводская внешность возвращена. Снимок прошлого мода сохранён — можно откатиться обратно.');
    });
  }
  var btnFactory = $('#btn-factory');
  if (btnFactory) btnFactory.addEventListener('click', resetToFactory);

  /* ---------- установка с оверлеем на телефоне ---------- */
  function installTheme(theme, label) {
    pushSnapshot(currentTheme(), label || ('Перед «' + theme.name + '»'));
    ensureThemeKnown(theme);
    state.currentId = theme.id;
    saveState();
    applyTheme(theme, true);
    renderCatalog(); renderSnapshots();
  }
  var overlayTimer = null;
  function installWithOverlay(theme, label, done) {
    overlayEl.hidden = false;
    $('#po-title').textContent = 'Устанавливаем «' + theme.name + '»';
    var steps = [
      'Сохраняем снимок текущей внешности…',
      'Распаковываем мод (' + theme.sizeKB + ' КБ)…',
      'Меняем обои и рабочий экран…',
      'Перестраиваем папки…',
      'Настраиваем механику окон…',
      'Фиксируем снимок и проверяем откат…'
    ];
    var i = 0, fill = $('#po-fill'), stepEl = $('#po-step');
    function tick() {
      stepEl.textContent = steps[i];
      fill.style.width = Math.round(((i + 1) / steps.length) * 100) + '%';
      if (i === 2) applyTheme(theme, false);
      i++;
      if (i < steps.length) { overlayTimer = setTimeout(tick, 380); return; }
      overlayTimer = setTimeout(function () {
        overlayEl.hidden = true;
        installTheme(theme, label);
        if (done) done();
      }, 380);
    }
    tick();
  }

  /* ---------- модалка: превью → скачивание → доступы ---------- */
  var dlTimer = null;
  function openModal(html) { modalBody.innerHTML = html; modalBack.hidden = false; }
  function closeModal() {
    modalBack.hidden = true;
    if (dlTimer) { clearInterval(dlTimer); dlTimer = null; }
  }
  $('#modal-x').addEventListener('click', closeModal);
  modalBack.addEventListener('click', function (e) { if (e.target === modalBack) closeModal(); });
  document.addEventListener('keydown', function (e) {
    if (e.key === 'Escape') { closeModal(); closeFolder(); }
  });

  function bindCancel() {
    var c = modalBody.querySelector('[data-m="cancel"]');
    if (c) c.addEventListener('click', closeModal);
  }
  function openPreview(theme) {
    var cur = currentTheme();
    var isCurrent = cur.id === theme.id;
    var diff = diffThemes(cur, theme);
    var diffHtml;
    if (isCurrent) {
      diffHtml = '<p class="no-changes">Этот мод уже активен на телефоне справа. Выберите другой мод, чтобы увидеть изменения.</p>';
    } else if (diff.length) {
      diffHtml = '<ul class="diff-list">' + diff.map(function (d) {
        return '<li><b>' + esc(d.label) + ':</b> <span class="from">' + esc(d.from) + '</span> → <span class="to">' + esc(d.to) + '</span></li>';
      }).join('') + '</ul>';
    } else {
      diffHtml = '<p class="no-changes">Мод совпадает с текущей внешностью по всем полям — менять нечего.</p>';
    }
    openModal(
      '<h2 id="modal-title">Превью: ' + esc(theme.name) + '</h2>' +
      '<div class="sub">' + esc(theme.author) + ' • v' + esc(theme.version) + ' • ~' + theme.sizeKB + ' КБ</div>' +
      '<p style="line-height:1.55;margin-bottom:14px">' + esc(theme.desc) + '</p>' +
      '<div class="preview-layout"><div>' + miniHTML(theme) + '</div><div>' +
      '<p style="font-weight:800;margin-bottom:8px">Что изменится на телефоне:</p>' + diffHtml +
      '</div></div>' +
      '<div class="modal-actions">' +
      (isCurrent
        ? '<button class="btn" data-m="cancel" type="button">Понятно</button>'
        : '<button class="btn ghost" data-m="cancel" type="button">Отмена</button>' +
          '<button class="btn primary" data-m="download" type="button">⬇ Скачать и установить мод</button>') +
      '</div>' +
      '<p class="modal-note">Сейчас на телефоне ничего не меняется. Дальше: скачивание, затем список доступов, которые просит мод. Перед установкой снимем слепок текущей внешности — откат в течение 15 минут (и позже из истории).</p>'
    );
    bindCancel();
    var dl = modalBody.querySelector('[data-m="download"]');
    if (dl) dl.addEventListener('click', function () { startDownload(theme); });
  }
  function startDownload(theme) {
    openModal(
      '<h2 id="modal-title">Скачиваем «' + esc(theme.name) + '»</h2>' +
      '<div class="sub">Примерно так настоящий телефон качал бы мод (~' + theme.sizeKB + ' КБ).</div>' +
      '<div class="dl-bar"><div class="dl-fill" id="dl-fill"></div></div>' +
      '<div class="dl-text" id="dl-text">Подключение…</div>' +
      '<div class="modal-actions"><button class="btn ghost" data-m="cancel" type="button">Отмена загрузки</button></div>'
    );
    bindCancel();
    var fill = $('#dl-fill'), txt = $('#dl-text');
    var total = Math.max(60, theme.sizeKB), doneKB = 0;
    if (dlTimer) clearInterval(dlTimer);
    dlTimer = setInterval(function () {
      doneKB = Math.min(total, doneKB + total / 26 + Math.random() * 8);
      var pct = Math.round((doneKB / total) * 100);
      fill.style.width = pct + '%';
      txt.textContent = 'Скачано ' + Math.round(doneKB) + ' / ' + total + ' КБ (' + pct + '%)';
      if (doneKB >= total) {
        clearInterval(dlTimer); dlTimer = null;
        txt.textContent = 'Скачивание завершено, проверяем мод…';
        setTimeout(function () { openPermissions(theme); }, 450);
      }
    }, 90);
  }
  function openPermissions(theme) {
    var cur = currentTheme();
    var diff = diffThemes(cur, theme);
    var perms = permissionsForDiff(diff, theme.permissions);
    openModal(
      '<h2 id="modal-title">Подтвердите доступы мода</h2>' +
      '<div class="sub">«' + esc(theme.name) + '» собирается изменить на телефоне:</div>' +
      (perms.length
        ? '<div class="perm-list">' + perms.map(function (p) {
            return '<label class="perm"><input type="checkbox" class="perm-check" data-perm="' + p.key + '">' +
              '<span><b>' + esc(p.label) + '</b><small>' + esc(p.desc) + '</small></span></label>';
          }).join('') + '</div>'
        : '<p class="no-changes" style="margin-bottom:14px">Изменений по сравнению с текущим модом нет — доступы не требуются.</p>') +
      '<div class="modal-actions">' +
      '<button class="btn ghost" data-m="cancel" type="button">Не устанавливаю</button>' +
      '<button class="btn primary" data-m="install" type="button" ' + (perms.length ? 'disabled' : '') + '>Подтверждаю доступ и устанавливаю</button>' +
      '</div>' +
      '<p class="modal-note">Мод — только данные темы (JSON): выполнять код он не может, это просто список частей телефона, которые перекрасятся. Перед установкой сохраним снимок текущей внешности: откат одной кнопкой в течение 15 минут, дальше — из истории снимков справа.</p>'
    );
    bindCancel();
    var checks = Array.prototype.slice.call(modalBody.querySelectorAll('.perm-check'));
    var btn = modalBody.querySelector('[data-m="install"]');
    checks.forEach(function (c) {
      c.addEventListener('change', function () {
        btn.disabled = !checks.every(function (x) { return x.checked; });
      });
    });
    btn.addEventListener('click', function () {
      closeModal();
      installWithOverlay(theme, 'Перед «' + theme.name + '»', function () {
        toast('Мод «' + theme.name + '» установлен! Внешность телефона полностью сменилась. Не понравилось — «Откатить» под телефоном.');
      });
    });
  }

  /* ---------- загрузка своих модов ---------- */
  var fileMod = $('#file-mod'), fileImg = $('#file-img');
  function showUploadError(errors) {
    var box = $('#upload-error');
    if (!errors || !errors.length) { box.hidden = true; box.innerHTML = ''; return; }
    box.innerHTML = '<b>Мод не принят:</b><br>• ' + errors.map(esc).join('<br>• ');
    box.hidden = false;
  }
  function downloadJSON(obj, filename) {
    var blob = new Blob([JSON.stringify(obj, null, 2)], { type: 'application/json' });
    var a = document.createElement('a');
    a.href = URL.createObjectURL(blob); a.download = filename;
    document.body.appendChild(a); a.click(); a.remove();
    setTimeout(function () { URL.revokeObjectURL(a.href); }, 2000);
  }
  function handleModText(text, sourceName) {
    var raw;
    try { raw = JSON.parse(text); }
    catch (e) { showUploadError(['Не удалось прочитать JSON: ' + e.message]); return; }
    var res = validateMod(raw, currentTheme(), sourceName);
    if (!res.ok) { showUploadError(res.errors); return; }
    registerCustom(res.theme);
    renderCatalog();
    toast('Мод «' + res.theme.name + '» добавлен в каталог. Показываем превью…');
    openPreview(res.theme);
  }
  function handleModFile(file) {
    if (!file) return;
    showUploadError([]);
    file.text().then(function (text) { handleModText(text, file.name); })
      .catch(function () { showUploadError(['Файл не прочитался. Попробуйте ещё раз.']); });
  }
  function fetchModByLink() {
    var input = $('#mod-url');
    var url = input.value.trim();
    if (!url) { showUploadError(['Вставьте ссылку на JSON-мод.']); return; }
    showUploadError([]);
    toast('Скачиваем мод по ссылке…');
    fetch(url).then(function (r) {
      if (!r.ok) throw new Error('HTTP ' + r.status);
      return r.text();
    }).then(function (text) {
      handleModText(text, url.split('/').pop().split('?')[0] || 'mod.json');
    }).catch(function (e) {
      showUploadError(['Не удалось скачать мод по ссылке: ' + e.message + ' (нужен прямой URL на JSON, например raw.githubusercontent.com)']);
    });
  }
  var btnFetchMod = $('#btn-fetch-mod');
  if (btnFetchMod) btnFetchMod.addEventListener('click', fetchModByLink);
  var modUrlInput = $('#mod-url');
  if (modUrlInput) modUrlInput.addEventListener('keydown', function (e) { if (e.key === 'Enter') fetchModByLink(); });
  function handleImageFile(file) {
    if (!file || file.type.indexOf('image/') !== 0) { showUploadError(['Нужен файл картинки (png/jpg/webp).']); return; }
    showUploadError([]);
    var url = URL.createObjectURL(file);
    var img = new Image();
    img.onload = function () {
      URL.revokeObjectURL(url);
      var scale = Math.min(1, 720 / img.width);
      var c = document.createElement('canvas');
      c.width = Math.max(1, Math.round(img.width * scale));
      c.height = Math.max(1, Math.round(img.height * scale));
      c.getContext('2d').drawImage(img, 0, 0, c.width, c.height);
      var dataUrl = c.toDataURL('image/jpeg', 0.82);
      if (dataUrl.length > 1500000) { showUploadError(['Картинка даже после сжатия слишком тяжёлая для браузера.']); return; }
      var res = validateMod({
        name: 'Обои: ' + file.name.replace(/\.[^.]+$/, ''),
        wallpaperImage: dataUrl, desc: 'Мод из вашей картинки-обоев: остальные настройки наследуются от текущей темы.'
      }, currentTheme(), file.name);
      if (!res.ok) { showUploadError(res.errors); return; }
      registerCustom(res.theme);
      renderCatalog();
      toast('Мод из картинки готов — смотрим превью.');
      openPreview(res.theme);
    };
    img.onerror = function () { URL.revokeObjectURL(url); showUploadError(['Не получилось открыть картинку.']); };
    img.src = url;
  }
  $('#btn-upload').addEventListener('click', function () { fileMod.click(); });
  $('#btn-upload-img').addEventListener('click', function () { fileImg.click(); });
  fileMod.addEventListener('change', function () { handleModFile(fileMod.files[0]); fileMod.value = ''; });
  fileImg.addEventListener('change', function () { handleImageFile(fileImg.files[0]); fileImg.value = ''; });
  $('#btn-template').addEventListener('click', function () {
    var exp = Object.assign({}, currentTheme());
    delete exp.builtin;
    downloadJSON({ format: SKINS_FORMAT, comment: 'Мод внешности Phone Skins. Поправьте значения полей темы и загрузите файл кнопкой «Добавить мод». Неуказанные поля наследуются от текущей темы.', theme: exp }, 'phone-mod-template.json');
    toast('Шаблон скачан: это текущий мод в JSON. Поправьте поля и загрузите обратно кнопкой «Добавить мод».');
  });
  var panel = $('#panel');
  ['dragenter', 'dragover'].forEach(function (ev) {
    panel.addEventListener(ev, function (e) { e.preventDefault(); panel.classList.add('drag'); });
  });
  ['dragleave', 'drop'].forEach(function (ev) {
    panel.addEventListener(ev, function (e) { e.preventDefault(); panel.classList.remove('drag'); });
  });
  panel.addEventListener('drop', function (e) {
    var f = e.dataTransfer && e.dataTransfer.files && e.dataTransfer.files[0];
    if (!f) return;
    if (f.type.indexOf('image/') === 0) handleImageFile(f); else handleModFile(f);
  });

  /* ---------- часы и обратный отсчёт ---------- */
  function tickClock() {
    var d = new Date();
    var t = d.getHours() + ':' + (d.getMinutes() < 10 ? '0' : '') + d.getMinutes();
    $('#sb-time').textContent = t;
    $('#widget-time').textContent = t;
    $('#widget-date').textContent = d.toLocaleDateString('ru-RU', { weekday: 'long', day: 'numeric', month: 'long' });
    document.querySelectorAll('.win-clock').forEach(function (el) { el.textContent = t; });
  }
  setInterval(tickClock, 1000);
  setInterval(updateCountdowns, 1000);

  /* ---------- старт ---------- */
  /* APK сам при входе скачивает с GitHub пак модов (packs/catalog.json) —
     подмешиваем новые моды в каталог, не трогая уже установленные. */
  if (nativeBridge && nativeBridge.getPacksJson) {
    try {
      var packs = JSON.parse(nativeBridge.getPacksJson() || 'null');
      var packMods = packs && Array.isArray(packs.mods) ? packs.mods : [];
      packMods.forEach(function (m) {
        var r = validateMod(m, STOCK_THEME, null);
        if (r.ok && !getThemeById(r.theme.id)) registerCustom(r.theme);
      });
    } catch (e) { /* паки с GitHub не скачались — каталог как был */ }
  }
  applyTheme(currentTheme(), false);
  renderCatalog();
  renderSnapshots();
  tickClock();
})();
