/* ============================================================
   Канал Бориса — видеотека на движке RatCore (shared/engine.js)
   Данные: videos.js (window.VIDEO_CATALOG).
   Движок: GamesEngine.rng — детерминированный «случайный эпизод»,
           GamesEngine.clock — тик autoplay-отсчёта и hover-превью,
           плашка версии монтируется shared/engine-bootstrap.js.
   Хранилище полки: localStorage (автосохранение + #save-indicator).
   ============================================================ */
(function () {
  'use strict';

  var LS = 'boris.shelf.v3';
  var state = {
    view: 'home',
    search: '',
    shelf: load(),
    current: null,          // id открытого в плеере
    nextTimer: null,
  };
  var videos = [];
  var rng = (window.GamesEngine && GamesEngine.rng) ? GamesEngine.rng(20260101) : null;
  var clockNext = (window.GamesEngine && GamesEngine.clock) ? GamesEngine.clock({ tickHz: 4 }) : null;

  function load() {
    try {
      var raw = localStorage.getItem(LS);
      if (raw) return JSON.parse(raw);
    } catch (e) { void e; }
    return { liked: [], later: [], history: [], progress: {} };
  }
  var saveQueued = false;
  function save() {
    if (saveQueued) return;
    saveQueued = true;
    setTimeout(function () {
      saveQueued = false;
      try { localStorage.setItem(LS, JSON.stringify(state.shelf)); } catch (e) { void e; }
      var ind = document.getElementById('save-indicator');
      if (ind) { ind.classList.add('is-visible'); setTimeout(function () { ind.classList.remove('is-visible'); }, 900); }
    }, 250);
  }

  function esc(s) {
    return String(s == null ? '' : s).replace(/[&<>"']/g, function (c) {
      return { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c];
    });
  }
  function byId(id) { return videos.find(function (v) { return v.id === id; }); }
  function fmtTime(sec) {
    sec = Math.max(0, Math.round(sec || 0));
    var m = Math.floor(sec / 60), s = sec % 60;
    return m + ':' + String(s).padStart(2, '0');
  }
  function partsOf(v) {
    return videos.filter(function (x) { return x.series === v.series && x.part; })
      .sort(function (a, b) { return a.part - b.part; });
  }
  function sorted() { return videos.slice().sort(function (a, b) { return a.order - b.order; }); }
  function filtered(list) {
    var q = state.search.trim().toLowerCase();
    if (!q) return list;
    return list.filter(function (v) {
      return (v.title + ' ' + v.description + ' ' + v.channel + ' ' + (v.series || '')).toLowerCase().indexOf(q) >= 0;
    });
  }

  function toast(msg, kind) {
    var host = document.getElementById('toasts');
    var el = document.createElement('div');
    el.className = 'toast' + (kind ? ' ' + kind : '');
    el.textContent = msg;
    host.appendChild(el);
    setTimeout(function () { el.remove(); }, 3200);
  }

  /* ---------- шапка: сводка ---------- */
  function renderStats() {
    var total = videos.reduce(function (a, v) { return a + (v.duration || 0); }, 0);
    var eps = new Set(videos.filter(function (v) { return v.series && v.series.indexOf('ep') === 0; })
      .map(function (v) { return v.series; })).size;
    var done = Object.keys(state.shelf.progress).length;
    document.getElementById('topStats').innerHTML =
      '<div class="stat"><b>' + videos.length + '</b><span>видео</span></div>' +
      '<div class="stat"><b>' + eps + '</b><span>эпизодов</span></div>' +
      '<div class="stat"><b>' + fmtTime(total) + '</b><span>хронометраж</span></div>' +
      '<div class="stat"><b>' + done + '</b><span>начато</span></div>';
    var news = sorted()[0];
    document.getElementById('chipNews').textContent = news ? ('Новое: ' + news.title) : '';
  }

  /* ---------- чипы разделов ---------- */
  var VIEWS = [
    ['home', 'Главная'],
    ['shorts', 'Shorts 9:16'],
    ['series', 'Полные серии'],
    ['continue', 'Продолжить'],
    ['later', 'Смотреть позже'],
    ['liked', 'Понравилось'],
    ['history', 'История'],
  ];
  function renderChips() {
    var bar = document.getElementById('chipBar');
    bar.innerHTML = VIEWS.map(function (v) {
      return '<button class="chipbtn' + (state.view === v[0] ? ' is-active' : '') + '" data-view="' + v[0] + '">' + v[1] + '</button>';
    }).join('');
  }

  /* ---------- карточка ---------- */
  function card(v, opts) {
    opts = opts || {};
    var pr = state.shelf.progress[v.id];
    var pct = pr && pr.dur ? Math.min(100, Math.round((pr.t / pr.dur) * 100)) : 0;
    var liked = state.shelf.liked.indexOf(v.id) >= 0;
    var later = state.shelf.later.indexOf(v.id) >= 0;
    return '' +
      '<article class="card' + (v.format === '9:16' ? ' is-vertical' : '') + '" data-id="' + v.id + '" tabindex="0">' +
        '<div class="thumb">' +
          '<img loading="lazy" src="' + esc(v.poster) + '" alt="' + esc(v.title) + '">' +
          (v.badge ? '<span class="badge">' + esc(v.badge) + '</span>' : '') +
          '<span class="dur">' + fmtTime(v.duration) + '</span>' +
          (pct > 2 && pct < 98 ? '<span class="progress"><i style="width:' + pct + '%"></i></span>' : '') +
        '</div>' +
        '<div class="card-body">' +
          '<h3>' + esc(v.title) + '</h3>' +
          '<p>' + esc(v.description) + '</p>' +
          '<div class="card-meta">' +
            '<span>' + esc(v.channel) + '</span><span class="dot"></span>' +
            '<span>' + (v.part ? 'часть ' + v.part + ' из ' + v.parts : esc(v.format)) + '</span>' +
          '</div>' +
        '</div>' +
        '<div class="card-actions">' +
          '<button class="mini-btn' + (later ? ' is-on' : '') + '" data-act="later" title="Смотреть позже (S)" aria-label="Смотреть позже"><svg viewBox="0 0 24 24"><path d="M6 4.5h12v16l-6-4-6 4z"/></svg></button>' +
          '<button class="mini-btn' + (liked ? ' is-on' : '') + '" data-act="like" title="Понравилось (L)" aria-label="Понравилось"><svg viewBox="0 0 24 24"><path d="M7.5 10.5 11 4a1.9 1.9 0 0 1 3.5 1.2l-.6 3.8h4.3a2 2 0 0 1 1.9 2.6l-2 7a2 2 0 0 1-1.9 1.4H8.5M4 10h3.5v10H4z"/></svg></button>' +
        '</div>' +
      '</article>';
  }

  function section(title, note, inner) {
    return '<section><div class="section-head"><h2>' + title + '</h2><span>' + (note || '') + '</span></div>' + inner + '</section>';
  }

  /* ---------- виды ---------- */
  function viewHome() {
    var list = sorted();
    var hero = list.find(function (v) { return v.badge === 'НОВОЕ'; }) || list[0];
    var out = '';
    if (hero) {
      var parts = partsOf(hero);
      out += '<div class="hero">' +
        '<img class="hero-bg" src="' + esc(hero.poster) + '" alt="">' +
        '<div class="hero-body">' +
          '<span class="hero-badge">' + esc(hero.badge || 'канал Бориса') + '</span>' +
          '<h1>' + esc(hero.title) + '</h1>' +
          '<p>' + esc(hero.description) + '</p>' +
          '<div class="hero-actions">' +
            '<button class="btn btn-primary" data-play="' + hero.id + '"><svg viewBox="0 0 24 24"><path d="M9 6.8v10.4L18 12z"/></svg>Смотреть</button>' +
            (parts.length ? parts.map(function (p) {
              return '<button class="part-chip" data-play="' + p.id + '">Часть ' + p.part + '</button>';
            }).join('') : '') +
          '</div>' +
        '</div></div>';
    }
    var cont = list.filter(function (v) {
      var pr = state.shelf.progress[v.id];
      return pr && pr.t > 5 && pr.t < (pr.dur || 1) - 5;
    });
    if (cont.length) out += section('Продолжить просмотр', 'полка помнит место', '<div class="row">' + cont.map(function (v) { return card(v); }).join('') + '</div>');
    var shorts = list.filter(function (v) { return v.category === 'shorts'; });
    out += section('Shorts · вертикальные истории', shorts.length + ' шт.', '<div class="grid">' + shorts.map(function (v) { return card(v); }).join('') + '</div>');
    var wide = list.filter(function (v) { return v.category !== 'shorts'; });
    if (wide.length) out += section('Полные выпуски и другие каналы', '', '<div class="grid">' + wide.map(function (v) { return card(v); }).join('') + '</div>');
    return out;
  }

  function viewList(filter, title, emptyText) {
    var list = filtered(sorted().filter(filter));
    if (!list.length) return '<div class="empty">' + emptyText + '</div>';
    return section(title, list.length + ' шт.', '<div class="grid">' + list.map(function (v) { return card(v); }).join('') + '</div>');
  }

  function render() {
    renderChips();
    renderStats();
    var page = document.getElementById('page');
    var q = state.search.trim();
    if (q) {
      page.innerHTML = viewList(function () { return true; }, 'Поиск: «' + esc(q) + '»', 'Ничего не нашлось — попробуй другое слово.');
      return;
    }
    switch (state.view) {
      case 'shorts': page.innerHTML = viewList(function (v) { return v.category === 'shorts'; }, 'Shorts 9:16', 'Пусто.'); break;
      case 'series': page.innerHTML = viewList(function (v) { return v.category !== 'shorts'; }, 'Полные выпуски', 'Пусто.'); break;
      case 'continue': page.innerHTML = viewList(function (v) { var p = state.shelf.progress[v.id]; return p && p.t > 5; }, 'Продолжить просмотр', 'Пока нечего продолжать — начни с главной.'); break;
      case 'later': page.innerHTML = viewList(function (v) { return state.shelf.later.indexOf(v.id) >= 0; }, 'Смотреть позже', 'Полка пуста. Нажми на карточке значок закладки.'); break;
      case 'liked': page.innerHTML = viewList(function (v) { return state.shelf.liked.indexOf(v.id) >= 0; }, 'Понравившиеся', 'Пока ничего не лайкнуто.'); break;
      case 'history': page.innerHTML = viewList(function (v) { return state.shelf.history.indexOf(v.id) >= 0; }, 'История просмотров', 'История пуста.'); break;
      default: page.innerHTML = viewHome();
    }
  }

  /* ---------- плеер ---------- */
  function openPlayer(id) {
    var v = byId(id);
    if (!v) return;
    state.current = id;
    if (state.shelf.history.indexOf(id) < 0) state.shelf.history.unshift(id);
    state.shelf.history = state.shelf.history.slice(0, 60);
    save();
    var parts = partsOf(v);
    var root = document.getElementById('modalRoot');
    root.innerHTML =
      '<div class="modal-backdrop" data-close></div>' +
      '<div class="player' + (v.format !== '9:16' ? ' is-wide' : '') + '" role="dialog" aria-modal="true" aria-label="' + esc(v.title) + '">' +
        '<div class="player-head">' +
          '<h3>' + esc(v.title) + '</h3>' +
          (parts.length ? parts.map(function (p) {
            return '<button class="part-chip' + (p.id === id ? ' is-current' : '') + '" data-play="' + p.id + '">' + p.part + '</button>';
          }).join('') : '') +
          '<button class="mini-btn' + (state.shelf.later.indexOf(id) >= 0 ? ' is-on' : '') + '" data-act="later" title="Смотреть позже (S)"><svg viewBox="0 0 24 24"><path d="M6 4.5h12v16l-6-4-6 4z"/></svg></button>' +
          '<button class="mini-btn' + (state.shelf.liked.indexOf(id) >= 0 ? ' is-on' : '') + '" data-act="like" title="Понравилось (L)"><svg viewBox="0 0 24 24"><path d="M7.5 10.5 11 4a1.9 1.9 0 0 1 3.5 1.2l-.6 3.8h4.3a2 2 0 0 1 1.9 2.6l-2 7a2 2 0 0 1-1.9 1.4H8.5M4 10h3.5v10H4z"/></svg></button>' +
          '<button class="mini-btn" data-close title="Закрыть (Esc)"><svg viewBox="0 0 24 24"><path d="m6 6 12 12M18 6 6 18"/></svg></button>' +
        '</div>' +
        '<video id="video" src="' + esc(v.file) + '" playsinline preload="metadata"></video>' +
        '<div class="player-foot">' +
          '<div class="seekrow"><input type="range" id="seek" min="0" max="1000" value="0" aria-label="Перемотка"><span class="t" id="tcur">0:00 / 0:00</span></div>' +
          '<div class="ctlrow">' +
            '<button class="btn btn-primary" id="btnPlay"><svg viewBox="0 0 24 24"><path d="M9 6.8v10.4L18 12z"/></svg><span>Смотреть</span></button>' +
            '<button class="btn" id="btnBack10" title="−10 с">−10</button>' +
            '<button class="btn" id="btnFwd10" title="+10 с">+10</button>' +
            '<button class="btn" id="btnMute" title="Звук (M)">звук</button>' +
            '<button class="btn" id="btnSpeed" title="Скорость">1×</button>' +
            '<span class="spacer"></span>' +
            '<button class="btn" id="btnFs" title="Во весь экран (F)">экран</button>' +
          '</div>' +
          '<div class="next-note" id="nextNote"></div>' +
        '</div>' +
      '</div>';
    root.classList.add('open');
    bindPlayer(v);
  }

  function closePlayer() {
    cancelNext();
    var root = document.getElementById('modalRoot');
    var vid = document.getElementById('video');
    if (vid) { remember(vid); vid.pause(); }
    root.classList.remove('open');
    root.innerHTML = '';
    state.current = null;
    render();
  }

  function remember(vid) {
    if (!state.current || !vid.duration) return;
    state.shelf.progress[state.current] = { t: Math.round(vid.currentTime), dur: Math.round(vid.duration) };
    save();
  }

  function cancelNext() {
    if (state.nextTimer) { clearTimeout(state.nextTimer); clearInterval(state.nextTimer); state.nextTimer = null; }
    var note = document.getElementById('nextNote');
    if (note) note.textContent = '';
  }

  function scheduleNext(v) {
    var parts = partsOf(v);
    var next = parts.find(function (p) { return p.part === v.part + 1; });
    var note = document.getElementById('nextNote');
    if (!next) { note.textContent = 'Это была последняя часть эпизода.'; return; }
    var left = 5;
    note.textContent = 'Следующая часть через ' + left + ' с… (клик — отмена)';
    note.onclick = cancelNext;
    // тикаем через GamesEngine.clock: фиксированный шаг ядра
    if (clockNext) {
      var acc = 0;
      var iv = setInterval(function () {
        if (!document.getElementById('nextNote')) { clearInterval(iv); return; }
        var res = clockNext.advance(0.25, function () { acc += 1; });
        void res;
        if (acc >= 4) {
          acc = 0; left -= 1;
          if (left <= 0) { clearInterval(iv); openPlayer(next.id); toast('Часть ' + next.part + ' — продолжаем', 'good'); }
          else note.textContent = 'Следующая часть через ' + left + ' с… (клик — отмена)';
        }
      }, 250);
      state.nextTimer = iv;
    } else {
      state.nextTimer = setTimeout(function () { openPlayer(next.id); }, 5000);
    }
  }

  function bindPlayer(v) {
    var vid = document.getElementById('video');
    var seek = document.getElementById('seek');
    var tcur = document.getElementById('tcur');
    var btnPlay = document.getElementById('btnPlay');
    var speeds = [1, 1.25, 1.5, 0.75];
    var si = 0;

    var pr = state.shelf.progress[v.id];
    vid.addEventListener('loadedmetadata', function () {
      if (pr && pr.t > 5 && pr.t < vid.duration - 8) {
        vid.currentTime = pr.t;
        toast('Продолжаем с ' + fmtTime(pr.t));
      }
      tcur.textContent = fmtTime(vid.currentTime) + ' / ' + fmtTime(vid.duration);
    });
    vid.addEventListener('timeupdate', function () {
      if (vid.duration) seek.value = Math.round((vid.currentTime / vid.duration) * 1000);
      tcur.textContent = fmtTime(vid.currentTime) + ' / ' + fmtTime(vid.duration);
    });
    var saveIv = setInterval(function () { if (document.getElementById('video')) remember(vid); else clearInterval(saveIv); }, 4000);
    vid.addEventListener('ended', function () {
      remember(vid);
      scheduleNext(v);
    });
    function toggle() {
      if (vid.paused) { cancelNext(); vid.play(); btnPlay.querySelector('span').textContent = 'Пауза'; }
      else { vid.pause(); btnPlay.querySelector('span').textContent = 'Смотреть'; }
    }
    btnPlay.onclick = toggle;
    vid.onclick = toggle;
    seek.oninput = function () { if (vid.duration) vid.currentTime = (seek.value / 1000) * vid.duration; };
    document.getElementById('btnBack10').onclick = function () { vid.currentTime = Math.max(0, vid.currentTime - 10); };
    document.getElementById('btnFwd10').onclick = function () { vid.currentTime = Math.min(vid.duration || 0, vid.currentTime + 10); };
    document.getElementById('btnMute').onclick = function (e) {
      vid.muted = !vid.muted;
      e.currentTarget.textContent = vid.muted ? 'тихо' : 'звук';
    };
    document.getElementById('btnSpeed').onclick = function (e) {
      si = (si + 1) % speeds.length;
      vid.playbackRate = speeds[si];
      e.currentTarget.textContent = speeds[si] + '×';
    };
    document.getElementById('btnFs').onclick = function () {
      var p = document.querySelector('.player');
      if (document.fullscreenElement) document.exitFullscreen();
      else if (p.requestFullscreen) p.requestFullscreen();
    };
    vid.addEventListener('keydown', function (e) { void e; });
    setTimeout(function () { vid.play().catch(function () { }); btnPlay.querySelector('span').textContent = 'Пауза'; }, 60);
  }

  /* ---------- помощник ---------- */
  function openHelp() {
    var root = document.getElementById('modalRoot');
    root.innerHTML =
      '<div class="modal-backdrop" data-close></div>' +
      '<div class="modal" role="dialog" aria-modal="true">' +
        '<h2>Как устроена видеотека</h2>' +
        '<p>Полка хранится локально в браузере: история, «понравилось», «смотреть позже» и место остановки каждого ролика. Плеер сам предложит следующую часть эпизода.</p>' +
        '<table>' +
          '<tr><td>Space / K</td><td>пауза / продолжить</td></tr>' +
          '<tr><td>← / →</td><td>перемотка ±10 секунд</td></tr>' +
          '<tr><td>M</td><td>звук выкл/вкл</td></tr>' +
          '<tr><td>F</td><td>во весь экран</td></tr>' +
          '<tr><td>L / S</td><td>понравилось / смотреть позже</td></tr>' +
          '<tr><td>Esc</td><td>закрыть плеер или окно</td></tr>' +
          '<tr><td>H</td><td>эта справка</td></tr>' +
        '</table>' +
        '<p>Сайт работает на едином движке репозитория — <b>RatCore</b> (плашка версии внизу). Детали: <code>../ratcore/README.md</code>.</p>' +
      '</div>';
    root.classList.add('open');
  }

  /* ---------- события ---------- */
  function toggleShelf(act, id) {
    var arr = act === 'like' ? state.shelf.liked : state.shelf.later;
    var i = arr.indexOf(id);
    if (i >= 0) { arr.splice(i, 1); toast(act === 'like' ? 'Убрано из понравившихся' : 'Убрано из «смотреть позже»'); }
    else { arr.push(id); toast(act === 'like' ? 'Добавлено в понравившиеся' : 'Отложено на потом', 'good'); }
    save();
    render();
  }

  document.addEventListener('click', function (e) {
    var play = e.target.closest('[data-play]');
    if (play) { openPlayer(play.getAttribute('data-play')); return; }
    var close = e.target.closest('[data-close]');
    if (close) { closePlayerOrModal(); return; }
    var act = e.target.closest('[data-act]');
    if (act) {
      var hostCard = act.closest('[data-id]');
      var id = hostCard ? hostCard.getAttribute('data-id') : state.current;
      if (id) { toggleShelf(act.getAttribute('data-act'), id); refreshPlayerButtons(id); }
      e.stopPropagation();
      return;
    }
    var chip = e.target.closest('.chipbtn');
    if (chip) { state.view = chip.getAttribute('data-view'); render(); return; }
    var cardEl = e.target.closest('.card');
    if (cardEl) { openPlayer(cardEl.getAttribute('data-id')); return; }
  });

  function refreshPlayerButtons(id) {
    var root = document.getElementById('modalRoot');
    if (!root.classList.contains('open') || state.current !== id) return;
    var btns = root.querySelectorAll('.player-head [data-act]');
    btns.forEach(function (b) {
      var act = b.getAttribute('data-act');
      var arr = act === 'like' ? state.shelf.liked : state.shelf.later;
      b.classList.toggle('is-on', arr.indexOf(id) >= 0);
    });
  }

  function closePlayerOrModal() {
    var root = document.getElementById('modalRoot');
    if (root.querySelector('.player')) closePlayer();
    else { root.classList.remove('open'); root.innerHTML = ''; }
  }

  document.addEventListener('keydown', function (e) {
    var tag = (e.target.tagName || '').toLowerCase();
    if (tag === 'input' || tag === 'textarea') {
      if (e.key === 'Escape') e.target.blur();
      return;
    }
    var root = document.getElementById('modalRoot');
    var vid = document.getElementById('video');
    if (e.key === 'Escape') { closePlayerOrModal(); return; }
    if (e.key.toLowerCase() === 'h') { openHelp(); return; }
    if (!vid) return;
    switch (e.key) {
      case ' ': case 'k': e.preventDefault(); document.getElementById('btnPlay').click(); break;
      case 'ArrowLeft': vid.currentTime = Math.max(0, vid.currentTime - 10); break;
      case 'ArrowRight': vid.currentTime = Math.min(vid.duration || 0, vid.currentTime + 10); break;
      case 'm': document.getElementById('btnMute').click(); break;
      case 'f': document.getElementById('btnFs').click(); break;
      case 'l': toggleShelf('like', state.current); refreshPlayerButtons(state.current); break;
      case 's': toggleShelf('later', state.current); refreshPlayerButtons(state.current); break;
    }
  });

  var searchInput = document.getElementById('searchInput');
  searchInput.addEventListener('input', function () { state.search = searchInput.value; render(); });
  document.getElementById('btnHistory').onclick = function () { state.view = 'history'; render(); };
  document.getElementById('btnHelp').onclick = openHelp;
  document.getElementById('btnRandom').onclick = function () {
    var pool = sorted();
    if (!pool.length) return;
    var pick = rng ? pool[rng.int(0, pool.length - 1)] : pool[Math.floor(Math.random() * pool.length)];
    toast('Случайный выбор ядра: ' + pick.title);
    openPlayer(pick.id);
  };
  document.getElementById('brandHome').onclick = function (e) { e.preventDefault(); state.view = 'home'; state.search = ''; searchInput.value = ''; render(); };

  /* hover-превью карточек: muted-видео через ~0.9 c наведения */
  function initHoverPreviews() {
    document.addEventListener('mouseover', function (e) {
      var c = e.target.closest('.card');
      if (!c || c.__hovT || c.querySelector('video')) return;
      c.__hovT = setTimeout(function () { startHoverVideo(c.getAttribute('data-id')); }, 900);
    });
    document.addEventListener('mouseout', function (e) {
      var c = e.target.closest('.card');
      if (!c) return;
      if (c.__hovT) { clearTimeout(c.__hovT); c.__hovT = null; }
      stopHoverVideo(c);
    });
  }
  function startHoverVideo(id) {
    var cEl = document.querySelector('.card[data-id="' + id + '"] .thumb');
    var v = byId(id);
    if (!cEl || !v || cEl.querySelector('video')) return;
    var vid = document.createElement('video');
    vid.src = v.file; vid.muted = true; vid.loop = true; vid.playsInline = true; vid.preload = 'metadata';
    cEl.appendChild(vid);
    hoverVideo = vid;
    vid.play().catch(function () { vid.remove(); });
  }
  function stopHoverVideo(cEl) {
    var vid = cEl.querySelector('video');
    if (vid) { vid.pause(); vid.remove(); }
  }

  /* ---------- старт ---------- */
  function boot() {
    videos = (window.VIDEO_CATALOG || []).slice();
    render();
    initHoverPreviews();
    if (window.GamesEngine && GamesEngine.create) {
      GamesEngine.create({ preset: 'balanced', packs: [], seed: 2026 }).onReady(function (holder) {
        if (holder && holder.version) {
          toast('RatCore v' + holder.version + ': движок подключён, модулей ' + holder.moduleCount, 'good');
        }
      });
    }
  }
  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', boot);
  else boot();
})();
