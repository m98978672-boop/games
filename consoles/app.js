/* ============================================================
   Консоли Games — рендер каталога эмуляторов и бесплатных игр.
   Ни одной строки HTML из данных: только createElement/textContent.
   Случайность и часы не нужны — движок подключён ради единого
   HUD-стандарта раздела (shared/engine.js + engine-bootstrap.js).
   ============================================================ */
(function () {
  'use strict';

  var DATA = window.CONSOLES_DATA;
  if (!DATA) return;

  var LANG_KEY = 'games:consoles:lang';
  var FAV_KEY = 'games:consoles:favs';

  var I18N = {
    ru: {
      title: 'Консольные игры и открытые эмуляторы',
      lede: 'Здесь собраны открытые проекты с GitHub, которые запускают игры PlayStation и Xbox, и отдельно — бесплатные игры, которые уже лежат внутри проектов и скачиваются легально. Образов коммерческих игр в этом разделе нет и не будет.',
      search: 'Поиск: PS2, Xbox, DuckStation…',
      searchAria: 'Поиск по эмуляторам',
      sort: 'Сортировка',
      sortStars: 'По звёздам на GitHub',
      sortName: 'По названию',
      sortSystem: 'По платформе',
      favOnly: 'Избранное',
      projects: 'эмуляторов',
      stars: 'звёзд на GitHub',
      systems: 'платформ',
      updated: 'данные GitHub на',
      emuHeading: 'Эмуляторы: PS1–PS4, Xbox, Xbox 360',
      emuNote: 'Проект — это программа, а не библиотека игр. Игры в неё не входят: свои диски игрок снимает сам, homebrew берётся из блока ниже.',
      freeHeading: 'Где игры уже есть',
      freeNote: 'Эти проекты и архивы содержат сами игры — автор или правообладатель разрешил их распространять. Это не пиратские ROM-сайты.',
      howHeading: 'Как начать за четыре шага',
      step1: 'Выберите консоль и скачайте эмулятор со страницы релизов на GitHub.',
      step2: 'Снимите образ игры со своего диска или скачайте бесплатную homebrew-игру.',
      step3: 'Снимите BIOS или прошивку со своей консоли, если эмулятор её требует.',
      step4: 'Запустите образ в эмуляторе и настройте геймпад — мышь и клавиатура подходят только для меню.',
      legalHeading: 'Что здесь можно, а что нет',
      legalOkTitle: 'Можно',
      legalOk: ['Скачивать и собирать эмуляторы из исходников.', 'Снимать образы со своих дисков и картриджей.', 'Играть в homebrew, freeware и игры с открытой лицензией.', 'Скачивать прошивку PS3 с официального сайта Sony.'],
      legalNoTitle: 'Нельзя',
      legalNo: ['Скачивать коммерческие ROM/ISO с чужих сайтов — это нарушение авторских прав.', 'Класть образы игр в репозиторий или на сайт.', 'Скачивать BIOS у посторонних: только дамп со своей консоли.'],
      bios: { bios: 'нужен BIOS', firmware: 'нужна прошивка', optional: 'BIOS по желанию', none: 'без BIOS' },
      license: 'Лицензия',
      language: 'Язык',
      starsLabel: 'Звёзды',
      github: 'GitHub',
      releases: 'Релизы',
      open: 'Открыть',
      empty: 'Ничего не нашлось. Попробуйте «PS4», «Xbox» или «DuckStation».',
      favAdded: 'Добавлено в избранное',
      favRemoved: 'Убрано из избранного',
      kinds: { console: 'консоль', archive: 'архив', store: 'магазин', game: 'игра', engine: 'движок' },
      footerNote: 'Каталог — справочник ссылок на открытые проекты. Права на игры принадлежат их авторам и правообладателям.'
    },
    en: {
      title: 'Console games and open emulators',
      lede: 'Open GitHub projects that run PlayStation and Xbox games, plus a separate block for free games that already ship inside projects and download legally. There are no commercial game images in this section and there never will be.',
      search: 'Search: PS2, Xbox, DuckStation…',
      searchAria: 'Search emulators',
      sort: 'Sort',
      sortStars: 'By GitHub stars',
      sortName: 'By name',
      sortSystem: 'By platform',
      favOnly: 'Favourites',
      projects: 'emulators',
      stars: 'GitHub stars',
      systems: 'platforms',
      updated: 'GitHub data as of',
      emuHeading: 'Emulators: PS1–PS4, Xbox, Xbox 360',
      emuNote: 'A project is a program, not a game library. Games are not included: players dump their own discs, and homebrew comes from the block below.',
      freeHeading: 'Where games are already included',
      freeNote: 'These projects and archives contain the games themselves — the author or rights holder allows distribution. These are not pirate ROM sites.',
      howHeading: 'Start in four steps',
      step1: 'Pick a console and download the emulator from its GitHub releases page.',
      step2: 'Dump an image from your own disc, or download a free homebrew game.',
      step3: 'Dump the BIOS or firmware from your own console if the emulator needs it.',
      step4: 'Load the image in the emulator and set up a gamepad — a keyboard only gets you through menus.',
      legalHeading: 'What is fine here and what is not',
      legalOkTitle: 'Fine',
      legalOk: ['Downloading and building emulators from source.', 'Dumping images from your own discs and cartridges.', 'Playing homebrew, freeware and openly licensed games.', 'Downloading PS3 firmware from Sony’s official site.'],
      legalNoTitle: 'Not fine',
      legalNo: ['Downloading commercial ROM/ISO files from third-party sites — that is copyright infringement.', 'Putting game images into the repo or onto this site.', 'Downloading a BIOS from strangers: dump it from your own console.'],
      bios: { bios: 'needs BIOS', firmware: 'needs firmware', optional: 'BIOS optional', none: 'no BIOS' },
      license: 'License',
      language: 'Language',
      starsLabel: 'Stars',
      github: 'GitHub',
      releases: 'Releases',
      open: 'Open',
      empty: 'Nothing found. Try “PS4”, “Xbox” or “DuckStation”.',
      favAdded: 'Added to favourites',
      favRemoved: 'Removed from favourites',
      kinds: { console: 'console', archive: 'archive', store: 'store', game: 'game', engine: 'engine' },
      footerNote: 'This catalog is an index of links to open projects. Game rights belong to their authors and rights holders.'
    }
  };

  var state = {
    lang: 'ru',
    filter: 'all',
    sort: 'stars',
    query: '',
    favOnly: false,
    favs: []
  };

  function readStore(key, fallback) {
    try {
      var raw = window.localStorage.getItem(key);
      return raw ? JSON.parse(raw) : fallback;
    } catch (err) {
      return fallback;
    }
  }

  function writeStore(key, value) {
    try {
      window.localStorage.setItem(key, JSON.stringify(value));
    } catch (err) {
      /* приватный режим — молча живём без сохранения */
    }
  }

  function t() {
    return I18N[state.lang];
  }

  function el(tag, className, text) {
    var node = document.createElement(tag);
    if (className) node.className = className;
    if (text != null) node.textContent = text;
    return node;
  }

  function formatStars(value) {
    if (!value) return '—';
    if (state.lang === 'ru') {
      if (value >= 1000) return (value / 1000).toFixed(1).replace('.', ',') + ' тыс.';
      return String(value);
    }
    if (value >= 1000) return (value / 1000).toFixed(1) + 'k';
    return String(value);
  }

  function pluralize(n, one, few, many) {
    if (state.lang === 'en') return n === 1 ? one : many;
    var mod10 = n % 10;
    var mod100 = n % 100;
    if (mod10 === 1 && mod100 !== 11) return one;
    if (mod10 >= 2 && mod10 <= 4 && (mod100 < 12 || mod100 > 14)) return few;
    return many;
  }

  /* ---------------------------------------------------------- статика */

  function applyStaticText() {
    var dict = t();
    document.documentElement.lang = state.lang;
    var nodes = document.querySelectorAll('[data-i18n]');
    for (var i = 0; i < nodes.length; i++) {
      var key = nodes[i].getAttribute('data-i18n');
      if (dict[key] != null) nodes[i].textContent = dict[key];
    }
    var search = document.getElementById('console-search');
    if (search) {
      search.setAttribute('placeholder', dict.search);
      search.setAttribute('aria-label', dict.searchAria);
    }
    var langButton = document.getElementById('lang-toggle');
    if (langButton) {
      langButton.textContent = state.lang === 'ru' ? 'EN' : 'RU';
      langButton.setAttribute('aria-label', dict.language);
    }
    var sort = document.getElementById('console-sort');
    if (sort) {
      sort.setAttribute('aria-label', dict.sort);
      var options = [
        { value: 'stars', label: dict.sortStars },
        { value: 'name', label: dict.sortName },
        { value: 'system', label: dict.sortSystem }
      ];
      while (sort.firstChild) sort.removeChild(sort.firstChild);
      options.forEach(function (item) {
        var option = document.createElement('option');
        option.value = item.value;
        option.textContent = item.label;
        sort.appendChild(option);
      });
      sort.value = state.sort;
    }
    renderSteps();
    renderLegal();
  }

  function renderSteps() {
    var dict = t();
    var list = document.getElementById('steps-list');
    if (!list) return;
    list.textContent = '';
    ['step1', 'step2', 'step3', 'step4'].forEach(function (key, index) {
      var li = el('li', 'step');
      li.appendChild(el('span', 'step-number', String(index + 1).padStart(2, '0')));
      li.appendChild(el('span', 'step-text', dict[key]));
      list.appendChild(li);
    });
  }

  function renderLegal() {
    var dict = t();
    var ok = document.getElementById('legal-ok');
    var no = document.getElementById('legal-no');
    if (!ok || !no) return;
    ok.textContent = '';
    no.textContent = '';
    dict.legalOk.forEach(function (text) {
      ok.appendChild(el('li', null, text));
    });
    dict.legalNo.forEach(function (text) {
      no.appendChild(el('li', null, text));
    });
  }

  /* ---------------------------------------------------------- чипы */

  function renderChips() {
    var host = document.getElementById('console-chips');
    if (!host) return;
    host.textContent = '';
    var favCount = state.favs.length;
    DATA.platforms.forEach(function (platform) {
      var button = el('button', 'chip', platform.label[state.lang]);
      button.type = 'button';
      button.dataset.filter = platform.id;
      var count = platform.id === 'all'
        ? DATA.emulators.length
        : DATA.emulators.filter(function (item) { return item.group === platform.id; }).length;
      if (count) button.appendChild(el('span', 'chip-count', String(count)));
      if (state.filter === platform.id) button.classList.add('is-active');
      button.setAttribute('aria-pressed', String(state.filter === platform.id));
      host.appendChild(button);
    });
    var fav = el('button', 'chip chip-fav', '★ ' + t().favOnly);
    fav.type = 'button';
    fav.dataset.filter = '__fav';
    if (favCount) fav.appendChild(el('span', 'chip-count', String(favCount)));
    if (state.favOnly) fav.classList.add('is-active');
    fav.setAttribute('aria-pressed', String(state.favOnly));
    host.appendChild(fav);
  }

  /* ---------------------------------------------------------- карточки */

  function matches(item) {
    if (state.favOnly && state.favs.indexOf(item.id) === -1) return false;
    if (state.filter !== 'all' && item.group !== state.filter) return false;
    if (!state.query) return true;
    var haystack = [item.name, item.system, item.repo, item.license, item.language, item.desc.ru, item.desc.en]
      .join(' ').toLowerCase();
    return haystack.indexOf(state.query) !== -1;
  }

  function sorted(list) {
    var copy = list.slice();
    copy.sort(function (a, b) {
      if (state.sort === 'name') return a.name.localeCompare(b.name);
      if (state.sort === 'system') return a.system.localeCompare(b.system) || b.stars - a.stars;
      return b.stars - a.stars;
    });
    return copy;
  }

  function buildEmulatorCard(item) {
    var dict = t();
    var card = el('article', 'emu-card');
    card.dataset.id = item.id;

    var head = el('div', 'emu-head');
    head.appendChild(el('span', 'emu-system', item.system));
    var fav = el('button', 'fav-button', state.favs.indexOf(item.id) === -1 ? '☆' : '★');
    fav.type = 'button';
    fav.dataset.fav = item.id;
    fav.setAttribute('aria-pressed', String(state.favs.indexOf(item.id) !== -1));
    fav.setAttribute('aria-label', item.name);
    fav.title = state.favs.indexOf(item.id) === -1 ? dict.favAdded : dict.favRemoved;
    head.appendChild(fav);
    card.appendChild(head);

    card.appendChild(el('h3', 'emu-name', item.name));
    card.appendChild(el('p', 'emu-desc', item.desc[state.lang]));

    var meta = el('dl', 'emu-meta');
    [
      [dict.license, item.license],
      ['★', formatStars(item.stars)],
  [dict.language, item.language],
      ['BIOS', dict.bios[item.bios] || item.bios]
    ].forEach(function (pair) {
      var row = el('div');
      row.appendChild(el('dt', null, pair[0]));
      row.appendChild(el('dd', null, pair[1]));
      meta.appendChild(row);
    });
    card.appendChild(meta);

    var tags = el('ul', 'emu-tags');
    item.systems.forEach(function (system) {
      tags.appendChild(el('li', null, system));
    });
    card.appendChild(tags);

    var actions = el('div', 'emu-actions');
    var link = el('a', 'btn btn-primary', dict.github + ' ↗');
    link.href = item.url;
    link.target = '_blank';
    link.rel = 'noopener noreferrer';
    actions.appendChild(link);
    var releases = el('a', 'btn', dict.releases + ' ↗');
    releases.href = item.url + '/releases';
    releases.target = '_blank';
    releases.rel = 'noopener noreferrer';
    actions.appendChild(releases);
    card.appendChild(actions);

    return card;
  }

  function renderEmulators() {
    var grid = document.getElementById('console-grid');
    var empty = document.getElementById('console-empty');
    if (!grid) return;
    grid.textContent = '';
    var list = sorted(DATA.emulators.filter(matches));
    list.forEach(function (item) { grid.appendChild(buildEmulatorCard(item)); });
    if (empty) empty.hidden = list.length > 0;
    renderChips();
  }

  function buildFreeCard(item) {
    var dict = t();
    var card = el('article', 'free-card');
    var head = el('div', 'free-head');
    head.appendChild(el('span', 'free-kind', dict.kinds[item.kind] || item.kind));
    var title = el('h3', 'free-name', item.name);
    head.appendChild(title);
    card.appendChild(head);
    card.appendChild(el('p', 'free-desc', item.desc[state.lang]));

    var meta = el('p', 'free-meta');
    var bits = [item.license];
    if (item.stars) bits.push('★ ' + formatStars(item.stars));
    meta.textContent = bits.join(' · ');
    card.appendChild(meta);

    var actions = el('div', 'free-actions');
    var open = el('a', 'btn btn-primary', dict.open + ' ↗');
    open.href = item.play;
    open.target = '_blank';
    open.rel = 'noopener noreferrer';
    actions.appendChild(open);
    if (item.play.indexOf(item.url) !== 0) {
      var source = el('a', 'btn', item.url.indexOf('github.com') === 0 ? dict.github + ' ↗' : 'Сайт ↗');
      source.textContent = item.url.indexOf('github.com') === 0 ? dict.github + ' ↗' : (state.lang === 'ru' ? 'Сайт ↗' : 'Site ↗');
      source.href = item.url;
      source.target = '_blank';
      source.rel = 'noopener noreferrer';
      actions.appendChild(source);
    }
    card.appendChild(actions);
    return card;
  }

  function renderFreeGames() {
    var grid = document.getElementById('free-grid');
    if (!grid) return;
    grid.textContent = '';
    DATA.freeGames.forEach(function (item) { grid.appendChild(buildFreeCard(item)); });
  }

  function renderStats() {
    var dict = t();
    var totalStars = DATA.emulators.reduce(function (sum, item) { return sum + item.stars; }, 0);
    var systems = new Set(DATA.emulators.map(function (item) { return item.system; }));
    var projects = document.getElementById('stat-projects');
    if (projects) projects.textContent = String(DATA.emulators.length);
    var labels = {
      'stat-projects-label': dict.projects,
      'stat-stars-label': dict.stars,
      'stat-systems-label': dict.systems,
      'stat-updated-label': dict.updated
    };
    Object.keys(labels).forEach(function (id) {
      var node = document.getElementById(id);
      if (node) node.textContent = labels[id];
    });
    var stars = document.getElementById('stat-stars');
    if (stars) stars.textContent = formatStars(totalStars);
    var sys = document.getElementById('stat-systems');
    if (sys) sys.textContent = String(systems.size);
    var upd = document.getElementById('stat-updated');
    if (upd) upd.textContent = DATA.updated;
    var freeCount = document.getElementById('free-count');
    if (freeCount) {
      freeCount.textContent = String(DATA.freeGames.length) + ' ' +
        (state.lang === 'ru'
          ? pluralize(DATA.freeGames.length, 'источник', 'источника', 'источников')
          : (DATA.freeGames.length === 1 ? 'source' : 'sources'));
    }
    var footer = document.getElementById('footer-note');
    if (footer) footer.textContent = dict.footerNote;
  }

  /* ---------------------------------------------------------- события */

  function toggleFav(id) {
    var index = state.favs.indexOf(id);
    if (index === -1) state.favs.push(id);
    else state.favs.splice(index, 1);
    writeStore(FAV_KEY, state.favs);
    renderEmulators();
  }

  function bindEvents() {
    var search = document.getElementById('console-search');
    if (search) {
      search.addEventListener('input', function () {
        state.query = search.value.trim().toLowerCase();
        renderEmulators();
      });
    }

    var chips = document.getElementById('console-chips');
    if (chips) {
      chips.addEventListener('click', function (event) {
        var button = event.target.closest('.chip');
        if (!button) return;
        var filter = button.dataset.filter;
        if (filter === '__fav') {
          state.favOnly = !state.favOnly;
        } else {
          state.filter = filter;
        }
        renderEmulators();
      });
    }

    var grid = document.getElementById('console-grid');
    if (grid) {
      grid.addEventListener('click', function (event) {
        var button = event.target.closest('[data-fav]');
        if (!button) return;
        toggleFav(button.dataset.fav);
      });
    }

    var sort = document.getElementById('console-sort');
    if (sort) {
      sort.addEventListener('change', function () {
        state.sort = sort.value;
        renderEmulators();
      });
    }

    var lang = document.getElementById('lang-toggle');
    if (lang) {
      lang.addEventListener('click', function () {
        state.lang = state.lang === 'ru' ? 'en' : 'ru';
        writeStore(LANG_KEY, state.lang);
        applyStaticText();
        renderStats();
        renderFreeGames();
        renderEmulators();
      });
    }

    document.addEventListener('keydown', function (event) {
      if (event.key === '/' && document.activeElement !== search) {
        event.preventDefault();
        if (search) search.focus();
      }
      if (event.key === 'Escape' && search && document.activeElement === search) {
        search.value = '';
        state.query = '';
        renderEmulators();
      }
    });
  }

  function init() {
    var savedLang = readStore(LANG_KEY, null);
    if (savedLang !== 'ru' && savedLang !== 'en') {
      savedLang = (navigator.language || 'ru').toLowerCase().indexOf('ru') === 0 ? 'ru' : 'en';
    }
    state.lang = savedLang;
    var favs = readStore(FAV_KEY, []);
    state.favs = Array.isArray(favs) ? favs.filter(function (id) { return typeof id === 'string'; }) : [];

    applyStaticText();
    renderStats();
    renderFreeGames();
    renderEmulators();
    bindEvents();
  }

  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', init);
  else init();
})();
