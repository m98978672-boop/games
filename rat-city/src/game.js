/* ============================================================
   GTR — игровой клиент (src/game.js)
   ------------------------------------------------------------
   Большая карта, свободное перемещение, работа/еда/банк/дела,
   бизнесы, банды, розыск, суточный цикл и главная фишка —
   «выбор, который мог не существовать за секунду».

   Случайность и часы — из движка RatCore (GamesEngine.rng/clock),
   ГПСЧ бит-в-бит совпадает с ядром (см. src/core.js).
   ============================================================ */
(function (root) {
  'use strict';

  var CORE = root.RatCityCore;
  var WORLD = root.RatCityWorld;
  var NET = root.RatCityNet;
  var UI = root.RatCityUI;
  var AV = root.RatCityAvatar;
  var RENDER = root.RatCityRender;
  var $ = UI.$;

  // ---------------------------------------------------------------- состояние
  var S = {
    player: null,
    world: null,
    render: null,
    look: null,
    wardrobe: null,
    anim: { walk: 0, phase: 0, facing: 1, bob: 0 },
    canvas: null, ctx: null,
    mini: null, mctx: null,
    dpr: 1,
    vw: 0, vh: 0,
    cam: { x: 0, y: 0, zoom: 0.09 },
    keys: {},
    joy: { x: 0, y: 0 },
    simSec: 18 * 3600, // игровые секунды с начала суток; старт вечером
    paused: true,
    nearPoi: null,
    panel: null,
    choice: null,
    choiceStartedAt: 0,
    choiceRaf: 0,
    choiceExpired: false,
    net: null,
    remote: {},
    nextChoiceAt: 0,
    choiceAttempts: 0,
    choiceStreak: 0,
    choiceBest: 0,
    remoteTrail: {},
    // Пыль из-под лап: маленькие частицы, живут меньше секунды.
    // На телефоне без них движение читается хуже — крыса «скользит».
    dust: [],
    // Вид: 'side' — улица сбоку, 'top' — город сверху. Мир и крыса одни и те же.
    view: 'side',
    stats: { choices: 0, right: 0, earned: 0, spent: 0, crimes: 0, jobs: 0 },
    spawnT: 0,
    timeAccum: 0,
    lastFrame: 0,
    minimapTimer: 0,
    sound: true,
    audioCtx: null,
    questStep: 0,
    seenPois: {},
    visited: {},
  };

  var QUEST_KEY = 'ratcity.quest.collapsed';
  var SAVE_KEY = 'rat-city-save-v1';
  var TICK_HZ = 30;

  // ---------------------------------------------------------------- сохранение
  function saveGame() {
    if (!S.player) return;
    try {
      var data = CORE.serializePlayer(S.player);
      data.stats = S.stats;
      data.questStep = S.questStep;
      data.simSec = S.simSec;
      data.seenPois = Object.keys(S.seenPois);
      data.look = AV ? AV.serialize(S.look) : undefined;
      data.wardrobe = S.wardrobe || null;
      data.view = S.view || 'side';
      localStorage.setItem(SAVE_KEY, JSON.stringify(data));
    } catch (err) { void err; }
  }

  function loadGame() {
    try {
      var raw = localStorage.getItem(SAVE_KEY);
      if (!raw) return null;
      var data = JSON.parse(raw);
      if (!data || data.schema !== 'rat-city-player/1') return null;
      if (data.look) data.look = AV.normalize(data.look);
      if (data.wardrobe) data.wardrobe = normalizeWardrobe(data.wardrobe);
      return data;
    } catch (err) { return null; }
  }

  // ---------------------------------------------------------------- звук
  function beep(freq, durMs, type, gainVal) {
    if (!S.sound) return;
    try {
      if (!S.audioCtx) {
        var AC = root.AudioContext || root.webkitAudioContext;
        if (!AC) return;
        S.audioCtx = new AC();
      }
      var ctx = S.audioCtx;
      var osc = ctx.createOscillator();
      var gain = ctx.createGain();
      osc.type = type || 'sine';
      osc.frequency.value = freq;
      gain.gain.value = gainVal == null ? 0.05 : gainVal;
      osc.connect(gain); gain.connect(ctx.destination);
      var now = ctx.currentTime;
      gain.gain.setValueAtTime(gain.gain.value, now);
      gain.gain.exponentialRampToValueAtTime(0.0001, now + (durMs || 160) / 1000);
      osc.start(now);
      osc.stop(now + (durMs || 160) / 1000);
    } catch (err) { void err; }
  }
  function sfx(kind) {
    if (kind === 'cash') { beep(880, 90, 'square', 0.03); setTimeout(function () { beep(1320, 110, 'square', 0.03); }, 70); }
    else if (kind === 'bad') beep(140, 260, 'sawtooth', 0.05);
    else if (kind === 'tick') beep(1200, 40, 'sine', 0.02);
    else if (kind === 'choice') beep(660, 120, 'triangle', 0.045);
    else if (kind === 'ding') beep(1560, 120, 'sine', 0.035);
  }

  // ---------------------------------------------------------------- персонаж
  /** Гардероб: купленные вещи. Перо — бесплатно и уже надето. */
  function starterWardrobe() {
    /* Стартовая крыса одета сразу: красная кепка и синий шарф — тот
       самый образ со скриншота. Раньше новичок входил лысым-белым и видел
       пустую голову: себя не за что зацепить глазом, и «я плохо вижу себя». */
    var owned = { feather: true, cap: true, scarf: true };
    var colors = { feather: 'gold', cap: 'red', neck: 'blue' };
    (AV.starterOwned() || []).forEach(function (id) { owned[id] = true; });
    return { owned: owned, colors: colors };
  }

  function normalizeWardrobe(raw) {
    var base = starterWardrobe();
    if (!raw || typeof raw !== 'object' || !raw.owned) return base;
    Object.keys(raw.owned).forEach(function (id) {
      if (raw.owned[id] && AV.item(id)) base.owned[id] = true;
      if (raw.owned[id] && !AV.item(id)) delete base.owned[id];
    });
    base.owned.feather = true; // базовое перо не отбираем
    if (raw.colors && typeof raw.colors === 'object') {
      Object.keys(raw.colors).forEach(function (id) {
        var it = AV.item(id);
        if (it && it.colors.indexOf(raw.colors[id]) >= 0) base.colors[id] = raw.colors[id];
      });
    }
    return base;
  }

  function newPlayer(name, gangId) {
    var spawn = S.world.spawn;
    var p = Object.assign({}, CORE.DEFAULT_STATS, {
      name: name || 'Крыс',
      color: '#ffd166',
      gangId: gangId || 'tail',
      districtId: 'docks',
      x: spawn.x,
      y: spawn.y,
      businesses: [],
      choicesSolved: 0,
      choicesRight: 0,
    });
    return p;
  }

  function gang() {
    return (CORE.GANGS.filter(function (g) { return g.id === S.player.gangId; })[0]) || CORE.GANGS[0];
  }

  function perkValue(type) {
    var g = gang();
    return (g.perk && g.perk.type === type) ? g.perk.value : 0;
  }

  // ---------------------------------------------------------------- персонаж
  /* ============================================================
     Кастомизация: внешний вид, гардероб, магазин одежды.
     Всё живёт в одном месте, чтобы меню/панель/HUD и сеть
     использовали одни и те же данные.
     ============================================================ */
  function loadLook(saved) {
    S.look = saved && saved.look ? AV.normalize(saved.look) : AV.defaultLook();
    // Новичку — сразу узнаваемый образ: кепка на голове, шарф на шее.
    if (!saved) {
      S.look.hat = 'cap';
      S.look.neck = 'scarf';
      S.look.colors = Object.assign({}, S.look.colors, { hat: 'red', neck: 'blue' });
    }
    S.wardrobe = saved && saved.wardrobe ? normalizeWardrobe(saved.wardrobe) : starterWardrobe();
    // надето может быть только то, что куплено (перо — бесплатно)
    AV.SLOTS.forEach(function (slot) {
      var id = S.look[slot];
      if (id && !S.wardrobe.owned[id]) S.look[slot] = slot === 'hat' ? 'feather' : null;
    });
    if (!S.look.hat) S.look.hat = 'feather';
    paintAvatar();
  }

  function owns(id) { return !!(S.wardrobe && S.wardrobe.owned[id]); }
  function wearColor(id) {
    var it = AV.item(id);
    if (!it) return 'gold';
    return (S.look && S.look.colors && S.look.colors[it.slot]) || it.colors[0];
  }

  /** Надеть вещь (только из гардероба) и перекрасить, если куплен цвет. */
  function wear(id) {
    if (!owns(id)) return false;
    var it = AV.item(id);
    S.look = AV.equip(S.look, id);
    S.look.colors[it.slot] = wearColor(id);
    afterLookChange();
    return true;
  }

  /** Купить и сразу надеть. Деньги списываются только при успехе. */
  // Деньги игрока или 0 у гостя из стартового меню.
  function cashOf() {
    return S.player && typeof S.player.cash === 'number' ? S.player.cash : 0;
  }

  function buyItem(id, colorId) {
    var it = AV.item(id);
    if (!it) return { ok: false, reason: 'unknown' };
    if (owns(id)) return { ok: false, reason: 'owned' };
    if (!S.player) return { ok: false, reason: 'guest' };
    if (S.player.cash < it.price) return { ok: false, reason: 'money' };
    S.player.cash -= it.price;
    S.stats.spent += it.price;
    S.wardrobe.owned[id] = true;
    if (colorId && it.colors.indexOf(colorId) >= 0) S.wardrobe.colors[id] = colorId;
    S.look = AV.equip(S.look, id);
    S.look.colors[it.slot] = wearColor(id);
    sfx('cash');
    afterLookChange();
    return { ok: true, price: it.price, name: it.name };
  }

  /** Сменить цвет надетой вещи: бесплатно, если вещь куплена. */
  function recolorItem(slot, colorId) {
    var id = S.look ? S.look[slot] : null;
    if (!id) return false;
    var it = AV.item(id);
    if (!it || it.colors.indexOf(colorId) < 0) return false;
    S.look = AV.recolor(S.look, slot, colorId);
    S.wardrobe.colors[id] = colorId;
    afterLookChange();
    return true;
  }

  function takeOff(slot) {
    S.look = AV.unequip(S.look, slot);
    afterLookChange();
  }

  function afterLookChange() {
    paintAvatar();
    saveGame();
    if (S.net) S.net.send({ t: 'look', look: AV.serialize(S.look), facing: S.anim.facing });
    renderWardrobeIfOpen();
  }

  /** Портреты в HUD и на стартовом экране — рисуются тем же кодом, что и в мире. */
  function paintAvatar() {
    // CSS задаёт размер рамки (42 / 76 px), здесь — только буфер пикселей.
    // Раньше сюда же писали inline width/height, и портрет вырастал вдвое.
    [['hud-portrait', 42], ['start-portrait', 76], ['menu-portrait', 96]].forEach(function (pair) {
      var node = $(pair[0]);
      if (!node || !node.getContext) return;
      var dpr = Math.min(2, root.devicePixelRatio || 1);
      var size = pair[1];
      node.width = Math.round(size * dpr);
      node.height = Math.round(size * dpr);
      node.style.width = '';
      node.style.height = '';
      AV.drawPortrait(node, S.look, { dpr: dpr });
    });
  }

  /** Панель персонажа: слоты, магазин по слотам, смена цвета. */
  function openWardrobe(tab) {
    S.panel = { title: 'Персонаж', wardrobe: true };
    var body = $('panel-body');
    var foot = $('panel-foot');
    if (!body || !foot) return;
    // Гардероб открывается и из стартового меню, до входа в город:
    // тогда игрока ещё нет, и любой S.player.* ронял игру.
    var guest = !S.player;
    if (guest) S.guestCash = 0;
    $('panel-title').textContent = guest
      ? 'Персонаж · до входа в город'
      : 'Персонаж · ' + S.player.name;
    body.innerHTML = '';
    foot.innerHTML = '';

    // превью слева + слоты справа
    var top = UI.el('div', { class: 'wardrobe-top' }, []);
    var canvas = document.createElement('canvas');
    canvas.className = 'wardrobe-stage';
    var dpr = Math.min(2, root.devicePixelRatio || 1);
    canvas.width = 220 * dpr; canvas.height = 260 * dpr;
    canvas.style.width = '220px'; canvas.style.height = '260px';
    top.appendChild(canvas);
    AV.drawPortrait(canvas, S.look, { dpr: dpr });
    var slotBox = UI.el('div', { class: 'wardrobe-slots' }, []);
    var SLOT_NAMES = { hat: 'Голова', glasses: 'Глаза', neck: 'Шея', back: 'Спина', hand: 'В руке' };
    AV.SLOTS.forEach(function (slot) {
      var id = S.look[slot];
      var it = id ? AV.item(id) : null;
      var btn = UI.el('button', { class: 'slot-chip' + (it ? ' on' : ''), type: 'button' }, [
        UI.el('b', { text: attrsDot(it ? it.slot : slot) }),
        UI.el('span', { text: it ? it.name : SLOT_NAMES[slot] }),
      ]);
      btn.addEventListener('click', function () { openWardrobe(slot); });
      slotBox.appendChild(btn);
    });
    top.appendChild(slotBox);
    body.appendChild(top);

    // вкладки
    var tabs = UI.el('div', { class: 'wardrobe-tabs' }, []);
    var TABS = [{ id: 'shop', label: 'Гардероб' }, { id: 'face', label: 'Шкура' }, { id: 'worn', label: 'Надето' }];
    TABS.forEach(function (t) {
      var b = UI.el('button', {
        class: 'tab-btn' + ((tab === t.id || (!tab && t.id === 'shop')) ? ' active' : ''),
        type: 'button', text: t.label,
      });
      b.addEventListener('click', function () { openWardrobe(t.id); });
      tabs.appendChild(b);
    });
    body.appendChild(tabs);

    if (tab === 'face') {
      // шкура: цвет меха
      var furRow = UI.el('div', { class: 'swatch-row' }, []);
      AV.FURS.forEach(function (furId) {
        var sw = UI.el('button', { type: 'button', class: 'swatch' + (S.look.fur === furId ? ' active' : '') });
        sw.style.background = AV.color(furId, 'pearl');
        sw.setAttribute('aria-label', furId);
        sw.addEventListener('click', function () {
          S.look.fur = furId;
          afterLookChange();
          openWardrobe('face');
        });
        furRow.appendChild(sw);
      });
      body.appendChild(UI.el('p', { class: 'wardrobe-hint', text: 'Цвет шкуры — бесплатно. Он виден всем в городе.' }));
      body.appendChild(furRow);
    } else if (tab === 'worn') {
      var any = false;
      AV.SLOTS.forEach(function (slot) {
        var id = S.look[slot];
        if (!id) return;
        any = true;
        var it = AV.item(id);
        var row = UI.el('div', { class: 'worn-row' }, [
          UI.el('span', { class: 'worn-emoji', text: it.emoji }),
          UI.el('b', { text: it.name }),
        ]);
        var colors = UI.el('div', { class: 'swatch-row small' }, []);
        it.colors.forEach(function (c) {
          var sw = UI.el('button', { type: 'button', class: 'swatch' + (S.look.colors[slot] === c ? ' active' : '') });
          sw.style.background = AV.color(c, 'gold');
          sw.addEventListener('click', function () { if (recolorItem(slot, c)) openWardrobe('worn'); });
          colors.appendChild(sw);
        });
        row.appendChild(colors);
        var off = UI.el('button', { class: 'btn ghost mini', type: 'button', text: 'Снять' });
        off.addEventListener('click', function () { takeOff(slot); openWardrobe('worn'); });
        row.appendChild(off);
        body.appendChild(row);
      });
      if (!any) body.appendChild(UI.el('p', { class: 'wardrobe-hint', text: 'Пока надето только перо. Загляни в гардероб.' }));
    } else {
      // магазин: по всем аксессуарам
      var filterSlot = tab && AV.SLOTS.indexOf(tab) >= 0 ? tab : null;
      AV.CATALOG.forEach(function (it) {
        if (filterSlot && it.slot !== filterSlot) return;
        if (!filterSlot && it.price === 0) return; // бесплатное перо не продаём
        var have = owns(it.id);
        var wornNow = S.look[it.slot] === it.id;
        var priceLabel = have ? (wornNow ? 'надето' : 'надеть') : UI.fmtMoney(it.price) + ' ₽';
        var row = UI.el('div', { class: 'shop-row' + (have ? ' owned' : '') + (wornNow ? ' worn' : '') }, []);
        row.appendChild(UI.el('span', { class: 'shop-emoji', text: it.emoji }));
        row.appendChild(UI.el('div', { class: 'shop-main' }, [
          UI.el('b', { text: it.name }),
          UI.el('small', { text: it.note }),
        ]));
        var sw = UI.el('div', { class: 'swatch-row small' }, []);
        it.colors.forEach(function (c) {
          var dot = UI.el('span', { class: 'swatch-dot' });
          dot.style.background = AV.color(c, 'gold');
          sw.appendChild(dot);
        });
        row.appendChild(sw);
        var action = UI.el('button', { class: 'btn mini' + (have ? ' ghost' : ' primary'), type: 'button', text: priceLabel });
        action.disabled = !have && cashOf() < it.price;
        action.addEventListener('click', function () {
          if (owns(it.id)) {
            wear(it.id);
            openWardrobe(filterSlot || it.slot);
            return;
          }
          var res = buyItem(it.id);
          if (res.ok) {
            UI.toast($('toasts'), 'Куплено: ' + res.name + ' (−' + UI.fmtMoney(res.price) + ' ₽)', 'gold');
            openWardrobe(filterSlot || it.slot);
          } else if (res.reason === 'money') {
            UI.toast($('toasts'), 'Не хватает ' + UI.fmtMoney(it.price - cashOf()) + ' ₽. Работай или рискуй.', 'bad');
          }
        });
        row.appendChild(action);
        body.appendChild(row);
      });
      if (!cashOf() && !AV.CATALOG.some(function (x) { return owns(x.id); })) {
        body.appendChild(UI.el('p', { class: 'wardrobe-hint', text: 'Пока денег нет — перо уже твоё.' }));
      }
    }

    foot.appendChild(UI.el('p', { class: 'panel-hint', text: 'Твой образ виден всем в комнате: одежда, шляпа и аксессуар в руке передаются на сервер и приходят другим крысам.' }));
    $('panel').hidden = false;
    updateHud();
  }

  /** Перерисовать открытую панель персонажа после покупки/смены цвета. */
  function renderWardrobeIfOpen() {
    if (!S.panel || !S.panel.wardrobe) return;
    var body = $('panel-body');
    if (!body) return;
    // Самая дешёвая и надёжная перерисовка — заново собрать панель,
    // сохранив активную вкладку по её кнопке.
    var active = body.querySelector('.tab-btn.active');
    var label = active ? active.textContent : 'Гардероб';
    var map = { 'Гардероб': 'shop', 'Шкура': 'face', 'Надето': 'worn' };
    openWardrobe(map[label] || 'shop');
  }

  function attrsDot(slot) {
    return ({ hat: '🎩', glasses: '🕶', neck: '🧣', back: '🎒', hand: '🎈' })[slot] || '•';
  }

  // ---------------------------------------------------------------- симуляция
  function simStep(dt) {
    if (!S.player) return;
    var p = S.player;

    // Время суток
    var prevSec = S.simSec;
    S.simSec += dt;
    var phase = CORE.sunPhase(S.simSec);
    // Финал смены: ночь прожита — с 18:00 до 04:00. Экран итогов показывается
    // один раз, его можно закрыть и начать новый день (или гулять дальше).
    var prevDay = prevSec % 86400;
    var nowDay = S.simSec % 86400;
    var prevWasNight = prevDay >= 18 * 3600 || prevDay < 4 * 3600;
    var crossedDawn = nowDay >= 4 * 3600 && nowDay < 18 * 3600 && prevWasNight;
    if (crossedDawn && !S.finaleShown) {
      S.finaleShown = true;
      showFinale();
    }
    if (nowDay < 4 * 3600) S.finaleShown = false;
    document.body.classList.toggle('rain-off', !phase.isNight && phase.daylight > 0.7);

    // Движимое перемещение. Мир стал видом сбоку, но правило прежнее:
    // X — влево/вправо по улице, Y — вглубь сцены (по ней же идёт
    // сортировка домов и крыс).
    var ax = 0, ay = 0;
    if (S.keys['w'] || S.keys['arrowup']) ay -= 1;
    if (S.keys['s'] || S.keys['arrowdown']) ay += 1;
    if (S.keys['a'] || S.keys['arrowleft']) ax -= 1;
    if (S.keys['d'] || S.keys['arrowright']) ax += 1;
    ax += S.joy.x; ay += S.joy.y;
    var len = Math.hypot(ax, ay);
    if (len > 1) { ax /= len; ay /= len; }
    var moved = len > 0.05;
    if (moved) {
      var tired = p.energy <= 0 ? 0.45 : 1;
      var speed = 560 * tired * (1 + perkValue('lootBonus') * 0.1);
      var buildings = S.world.buildings || [];
      // Свободно ли место с учётом воды и стен. Радиус тела — 16: крыса
      // не влезает в стену и не цепляется за угол памятника.
      function free(x, y) {
        return !CORE.isWater(x, y) && !CORE.blockedByBuilding(x, y, buildings, 16);
      }
      var stepX = ax * speed * dt;
      var stepY = ay * speed * dt * 0.72; // вглубь сцены — чуть медленнее, иначе дома «прыгают»
      // Скольжение по стене: если по X нельзя, но по диагонали можно —
      // идём вдоль дома, а не залипаем. Так же ведёт себя и вода.
      if (free(p.x + stepX, p.y)) p.x = CORE.clamp(p.x + stepX, 80, S.world.size - 80);
      if (free(p.x, p.y + stepY)) p.y = CORE.clamp(p.y + stepY, 80, S.world.size - 80);
      if ((Math.abs(stepX) > 0.01 || Math.abs(stepY) > 0.01) && !free(p.x + stepX, p.y + stepY)) S.blockedAt = S.simSec;
      S.visited[CORE.districtAt(p.x, p.y).id] = true;
      if (Math.abs(ax) > 0.12) S.anim.facing = ax < 0 ? -1 : 1;
    }
    /* Пыль из-под лап. Раз в ~0.09 с при движении добавляем пятнышко
       у ног; живёт 0.6 с и поднимается вверх. Больше 40 частиц не держим,
       чтобы не грузить слабые телефоны. */
    S.dustTimer = (S.dustTimer || 0) - dt;
    if (moved && S.dustTimer <= 0 && S.dust.length < 40) {
      S.dustTimer = 0.09;
      S.dust.push({
        x: p.x + (Math.random() - 0.5) * 22,
        y: p.y + (Math.random() - 0.5) * 10,
        life: 0.6,
        max: 0.6,
        r: 3 + Math.random() * 4,
        drift: (Math.random() - 0.5) * 30,
      });
    }
    for (var di = S.dust.length - 1; di >= 0; di -= 1) {
      var d = S.dust[di];
      d.life -= dt;
      d.y -= dt * 18;
      d.x += d.drift * dt;
      if (d.life <= 0) S.dust.splice(di, 1);
    }

    // Анимация шага: фаза крутится только при движении, иначе плавно гаснет.
    // Сглаживание привязано к dt: на телефоне кадры рваные, и шаг не должен
    // дёргаться сильнее, чем на большом экране.
    var smooth = 1 - Math.pow(0.0001, dt);
    S.anim.walk = CORE.lerp(S.anim.walk, moved ? Math.min(1, len) : 0, Math.min(1, smooth * 1.15));
    S.anim.phase += dt * (2 + S.anim.walk * 9);
    S.anim.bob = Math.sin(S.anim.phase * 2) * 1.6 * S.anim.walk;

    // Голод/энергия/розыск
    p.hunger = Math.max(0, p.hunger - dt * 0.12);
    p.energy = Math.max(0, p.energy - dt * 0.055);
    if (p.hunger <= 0) {
      p.health = Math.max(0, p.health - dt * 0.55);
      if (p.health <= 0) knockedOut();
    } else if (p.health < 100) {
      p.health = Math.min(100, p.health + dt * 0.05);
    }
    p.heat = Math.max(0, p.heat - dt * 0.035);

    // Позиция в сеть
    if (S.net && S.net.state.online) {
      S.net.pushPos(p.x, p.y, {
        districtId: CORE.districtAt(p.x, p.y).id, gangId: p.gangId, heat: Math.round(p.heat),
        facing: S.anim.facing, phase: Math.round(S.anim.phase * 100) / 100, walk: Math.round(S.anim.walk * 100) / 100,
      });
    }

    // Плановая генерация выбора
    if (S.simSec >= S.nextChoiceAt && !S.choice && !S.panel && !S.paused) {
      S.choiceAttempts += 1;
      openChoice();
    }
  }

  function knockedOut() {
    var p = S.player;
    var lost = Math.round(p.cash * 0.2);
    p.cash = Math.max(0, p.cash - lost);
    p.health = 55;
    p.energy = 60;
    p.hunger = 30;
    p.heat = Math.min(100, p.heat + 10);
    var spawn = S.world.spawn;
    p.x = spawn.x; p.y = spawn.y;
    UI.toast($('toasts'), 'Ты отрубился от голода. Скорая крыса высадила тебя у порта (−' + UI.fmtMoney(lost) + ' ₽).', 'bad');
    saveGame();
    updateHud(true);
  }

  // ---------------------------------------------------------------- рендер
  function resize() {
    /* Плотность пикселей. Телефон с dpr 3 и canvas на весь экран — это
       9x пикселей на кадр: на средней модели игра проседает до 20 FPS.
       Держим не больше ~2.2 мегапикселя кадра, остальное — вверх. */
    var rawDpr = Math.max(1, root.devicePixelRatio || 1);
    var screenPx = (root.innerWidth || 1024) * (root.innerHeight || 768);
    var budget = 2200000;
    var maxDpr = Math.sqrt(budget / Math.max(1, screenPx));
    S.dpr = Math.min(2, rawDpr, Math.max(1, maxDpr));
    S.vw = root.innerWidth;
    S.vh = root.innerHeight;
    if (S.render) S.render.resize(S.vw, S.vh, S.dpr);
    else {
      S.canvas.width = Math.floor(S.vw * S.dpr);
      S.canvas.height = Math.floor(S.vh * S.dpr);
    }
    S.mini.width = 220 * Math.min(2, S.dpr);
    S.mini.height = 220 * Math.min(2, S.dpr);
    // canvas вида сверху живёт в тех же пикселях, что и мир сбоку
    if (S.topCanvas) {
      S.topCanvas.width = Math.floor(S.vw * Math.min(S.dpr, 2));
      S.topCanvas.height = Math.floor(S.vh * Math.min(S.dpr, 2));
      /* Масштаб вида сверху считаем от РАЗМЕРА CANVAS в пикселях, а не от
         CSS-ширины: canvas умножен на dpr, и смешение единиц давало вдвое
         больше метров, чем задумано. Квартал в мире ≈ 1230 м, дом внутри
         до 760 м, поэтому кадр должен покрывать ~2200 м: тогда в поле
         зрения 4-6 кварталов, а дом занимает разумную долю экрана. */
      S.topZoom = Math.max(0.12, Math.min(0.9, S.topCanvas.width / 2200));
    }
  }

  function cameraFollow() {
    if (!S.player) return;
    /* Сглаживание привязано к dt, чтобы на телефоне (рваные кадры)
       камера не отставала и не дёргалась: 0.14 за кадр при 60 FPS —
       это примерно 1 - 0.86^(dt*60). */
    var k = 1 - Math.pow(1 - 0.14, Math.max(0.2, Math.min(3, S.lastDt * 60 || 1)));
    // Камера сбоку: по X ведём игрока в центр. На телефоне кадр низкий,
    // поэтому по Y опускаем крысу ближе к центру — иначе её срезает край.
    var portrait = S.vh > S.vw * 1.05;
    var targetX = S.player.x;
    var targetY = S.player.y - (portrait ? 10 : 40);
    S.cam.x = CORE.lerp(S.cam.x, targetX, k);
    S.cam.y = CORE.lerp(S.cam.y, targetY, k);
  }

  /* Вид сверху: тот же мир, своя камера и масштаб. Крыса идёт по тем же
     координатам, поэтому переключение вида ничего не ломает. */
  function drawTopDown() {
    if (!S.render || !S.world || !S.player || !S.topCanvas) return;
    // Камера с опережением: чуть впереди крысы по направлению движения,
    // чтобы было видно, куда идёшь.
    S.topCam = S.topCam || { x: S.player.x, y: S.player.y };
    var lookAhead = 90;
    var tx = S.player.x + (S.anim.facing || 1) * lookAhead;
    var ty = S.player.y;
    var k = 1 - Math.pow(1 - 0.12, Math.max(0.2, Math.min(3, (S.lastDt || 0.016) * 60)));
    S.topCam.x = CORE.lerp(S.topCam.x, tx, k);
    S.topCam.y = CORE.lerp(S.topCam.y, ty, k);
    var dpr = S.dpr || 1;
    S.render.renderTopDown({
      world: S.world,
      player: {
        x: S.player.x, y: S.player.y,
        facing: S.anim.facing || 1, name: S.player.name,
      },
      remotes: Object.keys(S.remote).map(function (id) { return S.remote[id]; }).filter(Boolean),
      nearPoi: S.nearPoi,
      simSec: S.simSec,
    }, S.topCanvas, { zoom: S.topZoom || 0.42, camX: S.topCam.x, camY: S.topCam.y });
    void dpr;
  }

  function drawCity() {
    if (!S.render || !S.world || !S.player) return;
    var p = S.player;
    var remotes = [];
    Object.keys(S.remote).forEach(function (id) {
      var r = S.remote[id];
      if (!r) return;
      remotes.push({
        id: id, x: r.x, y: r.y, name: r.name, gangId: r.gangId,
        look: r.look || { fur: 'pearl' },
        facing: r.facing || 1, walk: r.walk || 0, phase: r.phase || 0,
        heat: r.heat || 0,
      });
    });
    S.render.setTime(S.simSec);
    S.render.render({
      world: S.world,
      player: {
        x: p.x, y: p.y, name: p.name, gangId: p.gangId, look: S.look,
        facing: S.anim.facing, walk: S.anim.walk, phase: S.anim.phase, bob: S.anim.bob,
      },
      remotes: remotes,
      cam: S.cam,
      simSec: S.simSec,
      phase: CORE.sunPhase(S.simSec),
      nearPoi: S.nearPoi,
      dust: S.dust,
      shake: S.shake || 0,
    });
    if (S.shake > 0) S.shake = Math.max(0, S.shake - 0.05);
  }

  // ---------------------------------------------------------------- мини-карта
  function drawMinimap() {
    if (!S.render || !S.world) return;
    if (!S.world || !S.player) return;
    S.render.renderMinimap({
      world: S.world,
      player: S.player,
      remotes: Object.keys(S.remote).map(function (id) { return S.remote[id]; }).filter(Boolean),
    }, S.mini);
  }

  // ---------------------------------------------------------------- HUD
  function updateHud(force) {
    if (!S.player) return;
    var p = S.player;
    // HUD может ещё не быть в DOM (вызов до boot()) или его элемента нет в
    // разметке — это не повод ронять игру: пишем во что есть.
    function put(id, value) {
      var node = $(id);
      if (node) node.textContent = value;
    }
    function width(id, value) {
      var node = $(id);
      if (node && node.style) node.style.width = value;
    }
    put('hud-name', p.name);
    put('hud-cash', UI.fmtMoney(p.cash));
    put('hud-bank', UI.fmtMoney(p.bank));
    width('hud-hunger', p.hunger + '%');
    width('hud-energy', p.energy + '%');
    width('hud-heat', p.heat + '%');
    var d = CORE.districtAt(p.x, p.y);
    put('hud-district', d.emoji + ' ' + d.name);
    put('hud-clock', UI.clockLabel(CORE.sunPhase(S.simSec)));
    if (force && $('hud-cash')) $('hud-cash').classList.remove('pulse');
    // кнопка действия
    var btn = $('btn-action');
    if (!btn) { updateQuest(); return; }
    if (S.nearPoi && !S.panel && !S.choice && !S.paused) {
      btn.hidden = false;
      var label = btn.querySelector('.label');
      if (label) label.textContent = poiActionLabel(S.nearPoi);
    } else {
      btn.hidden = true;
    }
    // квест
    updateQuest();
  }

  /* Управление на телефоне: на кнопке действия не должно быть «E»,
     в подсказках квеста — «нажми E», а стик должен быть заметным. */
  function isTouchDevice() {
    return ('ontouchstart' in root) || (root.navigator && root.navigator.maxTouchPoints > 0) ||
      (root.matchMedia && root.matchMedia('(pointer: coarse)').matches);
  }

  function poiActionLabel(poi) {
    var map = {
      job: 'Работать', food: 'Поесть', home: 'Отдохнуть', bank: 'Банк',
      crime: 'Дело', business: 'Бизнес', gang: 'Штаб банды',
    };
    return map[poi.type] || 'Действовать';
  }

  function updateQuest() {
    var step = S.questStep;
    var line = $('quest-line');
    if (step === 0) {
      var how = isTouchDevice() ? 'и нажми кнопку внизу' : 'и нажми E';
      line.textContent = S.stats.jobs > 0
        ? 'Отлично! Теперь поешь — загляни в закусочную (🍕) или на рынок.'
        : 'Найди значок 🛠 (работа) — он есть на мини-карте — ' + how + '.';
    } else if (step === 1) {
      line.textContent = 'Теперь открой свой первый бизнес (💼) или положи деньги в банк.';
    } else if (step === 2) {
      line.textContent = 'Пройди выбор за секунду: значок ⚠ на улице. Не успел — вариант исчез.';
    } else {
      line.textContent = 'Ты в деле. Работай, копи, покупай бизнесы и поднимай уважение района.';
    }
  }

  // ---------------------------------------------------------------- панели POI
  function closePanel() {
    S.panel = null;
    $('panel').hidden = true;
    $('howto-panel').hidden = true;
    // Панель ставила паузу (финал ночи). Закрыли — город идёт дальше.
    S.paused = false;
    updateHud();
  }

  function openPanel(title, buildRows, footNodes) {
    closePanel();
    S.panel = { title: title };
    $('panel-title').textContent = title;
    var body = $('panel-body');
    var foot = $('panel-foot');
    body.innerHTML = '';
    foot.innerHTML = '';
    buildRows(body);
    (footNodes || []).forEach(function (n) { foot.appendChild(n); });
    $('panel').hidden = false;
    updateHud();
  }

  function rowNode(opts) {
    var btn = UI.el('button', { class: 'row', type: 'button' }, [
      UI.el('span', { class: 'row-emoji', text: opts.emoji || '•' }),
      UI.el('span', { class: 'row-main' }, [
        UI.el('b', { text: opts.title }),
        UI.el('small', { text: opts.note || '' }),
      ]),
      opts.price != null ? UI.el('span', { class: 'row-price', text: opts.priceLabel || (UI.fmtMoney(opts.price) + ' ₽') }) : null,
    ]);
    btn.addEventListener('click', opts.onClick);
    if (opts.disabled) btn.disabled = true;
    return btn;
  }

  function openPoiPanel(poi) {
    var p = S.player;
    S.seenPois[poi.id] = true;
    if (poi.type === 'job') panelJobs();
    else if (poi.type === 'food') panelFood(poi);
    else if (poi.type === 'home') panelHome(poi);
    else if (poi.type === 'bank') panelBank(poi);
    else if (poi.type === 'crime') panelCrime(poi);
    else if (poi.type === 'business') panelBusiness(poi);
    else if (poi.type === 'gang') panelGang(poi);
    void p;
  }

  function panelJobs() {
    openPanel('Биржа труда · ' + CORE.districtAt(S.player.x, S.player.y).name, function (body) {
      CORE.JOBS.forEach(function (job) {
        var pay = Math.round(CORE.lerp(job.pay[0], job.pay[1], 0.5));
        body.appendChild(rowNode({
          emoji: job.emoji, title: job.name,
          note: job.note + ' · ~' + job.seconds + ' с · энергия ' + job.energy + (job.heat ? ' · розыск +' + job.heat : ''),
          price: null, priceLabel: '≈' + UI.fmtMoney(pay) + ' ₽',
          disabled: S.player.energy < job.energy,
          onClick: function () { doJob(job); },
        }));
      });
    }, [noteNode('Плата зависит от энергии и удачи дня. Голодный работает хуже.')]);
  }

  function panelFood(poi) {
    openPanel('Поесть · ' + poi.name, function (body) {
      CORE.FOODS.forEach(function (food) {
        var discount = perkValue('foodDiscount');
        var price = Math.round(food.price * (1 - discount));
        body.appendChild(rowNode({
          emoji: food.emoji, title: food.name,
          note: 'Сытость +' + food.hunger + ' · энергия +' + food.energy + (discount ? ' · скидка банды ' + Math.round(discount * 100) + '%' : ''),
          price: price,
          disabled: S.player.cash < price,
          onClick: function () { buyFood(food, price, poi); },
        }));
      });
    });
  }

  function panelHome(poi) {
    openPanel('Ночлежка · ' + poi.name, function (body) {
      body.appendChild(rowNode({
        emoji: '😴', title: 'Поспать час', note: 'Энергия +28, розыск −18, время идёт вперёд',
        price: 15, disabled: S.player.cash < 15,
        onClick: function () { sleep(60, 15, 28, 18, poi); },
      }));
      body.appendChild(rowNode({
        emoji: '🛌', title: 'Переночевать до утра', note: 'Энергия +70, сытость −12, розыск за ночь падает',
        price: 40, disabled: S.player.cash < 40,
        onClick: function () { sleep(480, 40, 70, 45, poi); },
      }));
      body.appendChild(rowNode({
        emoji: '🏚️', title: 'Двор, бесплатно', note: 'Энергия +14, риск простыть (здоровье −4)',
        price: null, priceLabel: '0 ₽',
        onClick: function () { sleep(45, 0, 14, 0, poi, true); },
      }));
    });
  }

  function panelBank(poi) {
    openPanel('Банк · ' + poi.name, function (body) {
      body.appendChild(rowNode({
        emoji: '📥', title: 'Положить в банк', note: 'Деньги в банке не отберут при обыске',
        priceLabel: '50% нал.', onClick: function () { bankDeposit(poi); },
      }));
      body.appendChild(rowNode({
        emoji: '📤', title: 'Снять из банка', note: 'Снятие — налог 3%',
        priceLabel: '', onClick: function () { bankWithdraw(poi); },
      }));
      body.appendChild(rowNode({
        emoji: '🧾', title: 'Погасить розыск', note: 'Штраф: 40 ₽ за единицу розыска',
        price: Math.round(S.player.heat * 40), priceLabel: Math.round(S.player.heat * 40) + ' ₽',
        disabled: S.player.heat < 1,
        onClick: function () { payHeat(poi); },
      }));
    });
  }

  function panelCrime(poi) {
    openPanel('Тёмные дела · ' + poi.name, function (body) {
      CORE.CRIMES.forEach(function (crime) {
        var loot = Math.round(CORE.lerp(crime.loot[0], crime.loot[1], 0.5) * (1 + perkValue('lootBonus')));
        body.appendChild(rowNode({
          emoji: crime.emoji, title: crime.name,
          note: crime.note + ' · риск ' + Math.round(crime.risk * 100) + '% · розыск +' + crime.heat,
          priceLabel: '+≈' + UI.fmtMoney(loot) + ' ₽',
          disabled: S.player.energy < crime.energy,
          onClick: function () { doCrime(crime, poi); },
        }));
      });
    }, [noteNode('Розыск растёт — полиция может вмешаться. Уходить с места дела лучше в другую точку.')]);
  }

  function panelBusiness(poi) {
    openPanel('Бизнес · ' + poi.name, function (body) {
      var owned = S.player.businesses || [];
      if (owned.length >= 3) {
        body.appendChild(noteNode('Пока доступно максимум 3 бизнеса — расширение в следующих версиях.'));
      }
      CORE.BUSINESSES.forEach(function (biz) {
        var have = owned.filter(function (b) { return b.id === biz.id; }).length;
        var cost = Math.round(biz.cost * (1 + have * 0.6));
        var income = Math.round(CORE.lerp(biz.income[0], biz.income[1], 0.5));
        body.appendChild(rowNode({
          emoji: biz.emoji, title: biz.name,
          note: biz.note + ' · доход ≈' + UI.fmtMoney(income) + ' ₽ / ' + Math.round(biz.intervalSec / 60) + ' мин' + (have ? ' · уже есть ×' + have : ''),
          price: cost,
          disabled: S.player.cash < cost || owned.length >= 3,
          onClick: function () { buyBusiness(biz, cost, poi, have); },
        }));
      });
      if (owned.length) {
        body.appendChild(noteNode('У тебя: ' + owned.map(function (b) { return b.emoji + ' ' + b.name; }).join(', ')));
      }
    }, [noteNode('Бизнес платит сам, пока ты гуляешь. Доход собирается автоматически каждые 2–3 минуты.')]);
  }

  function panelGang(poi) {
    openPanel('Штаб банды · ' + poi.name, function (body) {
      CORE.GANGS.forEach(function (g) {
        body.appendChild(rowNode({
          emoji: g.emoji, title: g.name,
          note: g.bonus + (S.player.gangId === g.id ? ' · твоя банда' : ''),
          priceLabel: S.player.gangId === g.id ? 'выбрана' : 'вступить',
          disabled: S.player.gangId === g.id,
          onClick: function () { joinGang(g); },
        }));
      });
      body.appendChild(noteNode('Смена банды бесплатна в фундаменте; в онлайне будет стоить уважение.'));
    });
  }

  function noteNode(text) {
    return UI.el('p', { class: 'menu-hint', text: text });
  }

  // ---------------------------------------------------------------- действия
  function doJob(job) {
    var p = S.player;
    if (p.energy < job.energy) { UI.toast($('toasts'), 'Слишком устал. Отдохни в ночлежке.', 'bad'); return; }
    var r = CORE.rng(CORE.hashString(p.name + job.id + Math.floor(S.simSec)) >>> 0);
    var base = r.range(job.pay[0], job.pay[1]);
    var bonus = 1 + Math.min(0.35, p.respect / 400);
    var pay = Math.round(base * bonus);
    p.cash += pay;
    p.energy -= job.energy;
    p.hunger = Math.max(0, p.hunger - 4);
    p.heat = Math.max(0, p.heat + job.heat);
    S.stats.jobs += 1;
    S.stats.earned += pay;
    S.questStep = Math.max(S.questStep, 1);
    CORE.clampStats(p);
    sfx('cash');
    UI.toast($('toasts'), job.emoji + ' ' + job.name + ': +' + UI.fmtMoney(pay) + ' ₽', 'good');
    S.simSec += job.seconds;
    closePanel();
    saveGame();
    updateHud();
  }

  function buyFood(food, price, poi) {
    var p = S.player;
    if (p.cash < price) return;
    p.cash -= price;
    p.hunger = Math.min(100, p.hunger + food.hunger);
    p.energy = Math.min(100, p.energy + food.energy);
    p.health = Math.min(100, p.health + 2);
    S.stats.spent += price;
    S.questStep = Math.max(S.questStep, 2);
    sfx('ding');
    UI.toast($('toasts'), food.emoji + ' ' + food.name + ' — сытость ' + Math.round(p.hunger) + '%', 'good');
    CORE.clampStats(p);
    closePanel();
    saveGame();
    updateHud();
    void poi;
  }

  function sleep(minutes, cost, energyGain, heatDrop, poi, risky) {
    var p = S.player;
    if (p.cash < cost) return;
    p.cash -= cost;
    p.energy = Math.min(100, p.energy + energyGain);
    p.heat = Math.max(0, p.heat - heatDrop);
    p.hunger = Math.max(0, p.hunger - (minutes > 300 ? 12 : 3));
    if (risky) p.health = Math.max(1, p.health - 4);
    S.simSec += minutes * 60;
    CORE.clampStats(p);
    sfx('ding');
    UI.toast($('toasts'), '😴 ' + minutes + ' мин сна. Энергия ' + Math.round(p.energy) + '%', 'good');
    closePanel();
    saveGame();
    updateHud();
    void poi;
  }

  function bankDeposit(poi) {
    var p = S.player;
    if (p.cash <= 0) return;
    var sum = Math.floor(p.cash * 0.5);
    p.cash -= sum;
    p.bank += Math.round(sum * 0.95);
    S.stats.spent += sum - Math.round(sum * 0.95);
    S.questStep = Math.max(S.questStep, 2);
    sfx('cash');
    UI.toast($('toasts'), '📥 В банк: ' + UI.fmtMoney(sum) + ' ₽ (налог 5%)', 'good');
    closePanel(); saveGame(); updateHud(); void poi;
  }

  function bankWithdraw(poi) {
    var p = S.player;
    if (p.bank <= 0) return;
    var sum = Math.floor(p.bank * 0.5);
    p.bank -= sum;
    p.cash += Math.round(sum * 0.97);
    sfx('cash');
    UI.toast($('toasts'), '📤 Со счёта: ' + UI.fmtMoney(Math.round(sum * 0.97)) + ' ₽ (налог 3%)', 'good');
    closePanel(); saveGame(); updateHud(); void poi;
  }

  function payHeat(poi) {
    var p = S.player;
    var cost = Math.round(p.heat * 40);
    if (p.heat < 1 || p.cash < cost) return;
    p.cash -= cost;
    p.heat = 0;
    sfx('cash');
    UI.toast($('toasts'), '🧾 Розыск погашен за ' + UI.fmtMoney(cost) + ' ₽', 'gold');
    closePanel(); saveGame(); updateHud(); void poi;
  }

  function doCrime(crime, poi) {
    var p = S.player;
    if (p.energy < crime.energy) { UI.toast($('toasts'), 'Не хватает энергии на такое дело.', 'bad'); return; }
    p.energy -= crime.energy;
    S.stats.crimes += 1;
    var r = CORE.rng(CORE.hashString(p.name + crime.id + Math.floor(S.simSec) + poi.id) >>> 0);
    var success = r.next() > crime.risk;
    if (success) {
      var loot = Math.round(r.range(crime.loot[0], crime.loot[1]) * (1 + perkValue('lootBonus')));
      p.cash += loot;
      p.heat = Math.min(100, p.heat + crime.heat);
      p.respect = Math.min(999, p.respect + Math.round(loot / 60));
      S.stats.earned += loot;
      sfx('cash');
      UI.toast($('toasts'), crime.emoji + ' ' + crime.name + ': +' + UI.fmtMoney(loot) + ' ₽ · розыск ' + Math.round(p.heat) + '%', 'gold');
    } else {
      var fine = Math.min(p.cash, Math.round(r.range(60, 260)));
      p.cash -= fine;
      p.heat = Math.min(100, p.heat + crime.heat + 12);
      sfx('bad');
      UI.toast($('toasts'), '🚨 Провал: −' + UI.fmtMoney(fine) + ' ₽, розыск ' + Math.round(p.heat) + '%', 'bad');
    }
    CORE.clampStats(p);
    closePanel(); saveGame(); updateHud();
    checkHeat();
  }

  function buyBusiness(biz, cost, poi, have) {
    var p = S.player;
    if (p.cash < cost) return;
    p.cash -= cost;
    S.stats.spent += cost;
    p.businesses.push({
      id: biz.id, name: biz.name, emoji: biz.emoji,
      income: Math.round(CORE.lerp(biz.income[0], biz.income[1], 0.5)),
      intervalSec: biz.intervalSec, paidAt: S.simSec,
    });
    S.questStep = Math.max(S.questStep, 3);
    p.respect += 6;
    CORE.clampStats(p);
    sfx('cash');
    UI.toast($('toasts'), biz.emoji + ' Бизнес открыт: ' + biz.name, 'gold');
    closePanel(); saveGame(); updateHud();
    void poi; void have;
  }

  function joinGang(g) {
    S.player.gangId = g.id;
    S.player.respect += 3;
    sfx('ding');
    UI.toast($('toasts'), g.emoji + ' Теперь ты с бандой «' + g.name + '»', 'gold');
    closePanel(); saveGame(); updateHud();
  }

  function checkHeat() {
    var p = S.player;
    // Случайность — из ядра движка (без Math.random в симуляции).
    var r = CORE.rng(CORE.hashString('heat|' + p.name + '|' + Math.floor(S.simSec / 9)) >>> 0);
    if (p.heat >= 85 && r.next() < 0.14) {
      // Полиция: штраф и телепорт в участок (порт)
      var fine = Math.round(p.cash * 0.25);
      p.cash -= fine;
      p.heat = Math.max(20, p.heat - 40);
      p.x = S.world.spawn.x; p.y = S.world.spawn.y;
      sfx('bad');
      UI.toast($('toasts'), '🚨 Полиция крысоловок! Штраф ' + UI.fmtMoney(fine) + ' ₽, тебя вернули в порт.', 'bad');
      CORE.clampStats(p);
    }
  }

  // ---------------------------------------------------------------- ВЫБОР
  function openChoice() {
    if (S.choice || S.paused) return;
    var p = S.player;
    var district = CORE.districtAt(p.x, p.y);
    var kinds = ['quick', 'blink', 'heist', 'moral'];
    var kind = kinds[Math.floor((S.simSec / 37) % kinds.length)];
    var choice = CORE.generateChoice({
      kind: kind,
      districtId: district.id,
      playerSeed: p.name + '|' + (p.gangId || ''),
      player: p,
      time: Math.floor(S.simSec / 7),
    });
    S.choice = choice;
    S.choiceStartedAt = performance.now();
    S.choiceExpired = false;

    var tag = choice.kind === 'blink' ? 'ВЫБОР ЗА 1 СЕКУНДУ' : choice.kind === 'heist' ? 'ВЫБОР В ДЕЛЕ' : choice.kind === 'moral' ? 'МОРАЛЬНЫЙ ВЫБОР' : 'БЫСТРЫЙ ВЫБОР';
    $('choice-tag').textContent = tag;
    $('choice-text').textContent = choice.text;
    $('choice-topic').textContent = 'Район: ' + choice.districtName + ' · ' + choice.topic;
    $('choice-act-label').textContent = choice.action.label;
    $('choice-act-hint').textContent = choice.kind === 'blink' ? 'исчезнет через секунду' : 'доступно ' + choice.seconds.toFixed(1) + ' с';
    $('choice-outcome').textContent = '';
    $('choice-outcome').className = 'choice-note';
    $('choice-act').disabled = false;
    $('choice-ignore').disabled = false;
    $('choice-act').classList.remove('urgent');
    $('choice-ring').style.strokeDashoffset = '0';
    $('choice-timer').textContent = choice.seconds.toFixed(1);
    $('choice-overlay').hidden = false;
    sfx('choice');
    animateChoice();
  }

  function animateChoice() {
    if (!S.choice) return;
    var choice = S.choice;
    var elapsed = performance.now() - S.choiceStartedAt;
    var left = Math.max(0, choice.ttlMs - elapsed);
    $('choice-timer').textContent = (left / 1000).toFixed(1);
    var frac = left / choice.ttlMs;
    $('choice-ring').style.strokeDashoffset = String(213.6 * (1 - frac));
    if (frac < 0.34) $('choice-act').classList.add('urgent');
    if (left <= 0 && !S.choiceExpired) {
      // Вариант растворился, как будто его не было
      S.choiceExpired = true;
      $('choice-act').disabled = true;
      $('choice-act-hint').textContent = 'вариант исчез';
      $('choice-act').classList.remove('urgent');
      sfx('bad');
      var outcome = $('choice-outcome');
      outcome.textContent = 'Вариант растворился. Осталась только кнопка «Не лезть».';
      outcome.className = 'choice-note bad';
      // Даём 1.2 секунды на «не лезть», иначе засчитываем провал
      setTimeout(function () {
        if (S.choice && S.choiceExpired && !$('choice-ignore').disabled) {
          chooseIgnore();
        }
      }, 1300);
    }
    if (S.choice && !S.choiceExpired) S.choiceRaf = requestAnimationFrame(animateChoice);
    else if (S.choice) {
      // продолжаем тикать только для авто-провала
      if (!$('choice-ignore').disabled) S.choiceRaf = requestAnimationFrame(animateChoice);
    }
    void choice;
  }

  function pickChoice(pickId) {
    if (!S.choice) return;
    var taken = performance.now() - S.choiceStartedAt;
    var result = CORE.resolveChoice(S.choice, pickId, S.player, taken);
    var p = S.player;
    p.cash = result.stats.cash;
    p.heat = result.stats.heat;
    p.respect = result.stats.respect;
    S.stats.choices += 1;
    if (result.correct) { S.stats.right += 1; S.choiceStreak += 1; S.choiceBest = Math.max(S.choiceBest, S.choiceStreak); }
    else S.choiceStreak = 0;
    p.choicesSolved += 1;
    if (result.correct) p.choicesRight += 1;
    CORE.clampStats(p);

    var outcome = $('choice-outcome');
    outcome.textContent = (result.expired ? '⏳ ' : (result.correct ? '✅ ' : '❌ ')) + (result.lines || []).join(' ');
    outcome.className = 'choice-note ' + (result.correct ? 'good' : 'bad');
    $('choice-act').disabled = true;
    $('choice-ignore').disabled = true;
    if (result.effect.cash > 0) sfx('cash');
    else if (result.effect.heat > 0) sfx('bad');
    else sfx('ding');

    setTimeout(function () { closeChoice(); }, 1700);
    saveGame();
    updateHud();
  }

  function chooseAct() {
    if (!S.choice || S.choiceExpired) return;
    pickChoice('act');
  }
  function chooseIgnore() {
    if (!S.choice) return;
    pickChoice('ignore');
  }

  function closeChoice() {
    if (S.choiceRaf) cancelAnimationFrame(S.choiceRaf);
    S.choiceRaf = 0;
    S.choice = null;
    S.choiceExpired = false;
    $('choice-overlay').hidden = true;
    // Следующий выбор — через 25–55 игровых секунд
    var r = CORE.rng(CORE.hashString('next-' + Math.floor(S.simSec)) >>> 0);
    S.nextChoiceAt = S.simSec + r.range(25, 55);
    updateHud();
  }

  // ---------------------------------------------------------------- основной цикл
  function initEngine() {
    var GE = root.GamesEngine;
    if (GE && GE.clock) return GE.clock({ tickHz: TICK_HZ });
    return null;
  }

  function frame(now) {
    var dt = Math.min(0.1, (now - S.lastFrame) / 1000 || 0);
    S.lastFrame = now;
    S.lastDt = dt;
    if (!S.paused && S.player) {
      S.primTick = S.primTick || 0;
      if (S.clock) {
        S.clock.advance(dt, function (stepDt) {
          simStep(stepDt);
          S.primTick += 1;
        });
      } else {
        simStep(dt);
      }
    }
    if (!S.paused) {
      cameraFollow();
      updateBusinessIncome(dt);
    }
    if (S.player) S.nearPoi = S.panel ? null : findNearestPoi();
    if (S.view === 'top') drawTopDown();
    else drawCity();
    S.minimapTimer += dt;
    if (S.minimapTimer > 0.25) { S.minimapTimer = 0; drawMinimap(); }
    updateHud();
    if (S.net) S.net.tickRetry();
    requestAnimationFrame(frame);
  }

  function updateBusinessIncome(dt) {
    // До входа в город игрока ещё нет: кадр идёт, а бизнесов не бывает.
    var p = S.player;
    if (!p || !p.businesses || !p.businesses.length) return;
    p.businesses.forEach(function (b) {
      if (S.simSec - b.paidAt >= b.intervalSec) {
        b.paidAt = S.simSec;
        p.cash += b.income;
        S.stats.earned += b.income;
        sfx('cash');
        UI.toast($('toasts'), b.emoji + ' ' + b.name + ': +' + UI.fmtMoney(b.income) + ' ₽', 'gold');
      }
    });
    void dt;
  }

  // ---------------------------------------------------------------- взаимодействие
  function findNearestPoi() {
    var p = S.player;
    var best = null, bestD = 1e9;
    S.world.pois.forEach(function (poi) {
      var d = Math.hypot(poi.x - p.x, poi.y - p.y);
      if (d < poi.r + 40 && d < bestD) { bestD = d; best = poi; }
    });
    return best;
  }

  /* Переключение вида. На телефоне кнопка под большим пальцем справа;
     вид запоминается в сохранении, чтобы не выбирать каждый раз. */
  function setView(view, silent) {
    S.view = view === 'top' ? 'top' : 'side';
    document.body.classList.toggle('topdown', S.view === 'top');
    var btn = $('btn-view');
    if (btn) {
      var ico = btn.querySelector('.view-ico');
      var lbl = btn.querySelector('.view-label');
      if (ico) ico.textContent = S.view === 'top' ? '🧍' : '🗺';
      if (lbl) lbl.textContent = S.view === 'top' ? 'Вид сбоку' : 'Вид сверху';
      btn.setAttribute('aria-label', S.view === 'top' ? 'Вернуться к виду сбоку' : 'Открыть вид сверху');
    }
    if (!silent) {
      UI.toast($('toasts'), S.view === 'top'
        ? 'Вид сверху: город целиком, идёшь теми же кнопками.'
        : 'Вид сбоку: улица, крыши над головой.', 'gold');
    }
    saveGame();
  }

  function interact() {
    if (S.choice || S.panel) return;
    if (S.nearPoi) openPoiPanel(S.nearPoi);
    else UI.toast($('toasts'), 'Подойди к значку на карте: 🛠 работа, 🍕 еда, ⚠ дела, 💼 бизнес.', '');
  }

  // ---------------------------------------------------------------- ввод
  function bindInput() {
    root.addEventListener('keydown', function (e) {
      var k = e.key.toLowerCase();
      if (k === 'e' || k === 'у') { e.preventDefault(); interact(); return; }
      if (k === 'escape') { closePanel(); $('menu-panel').hidden = true; return; }
      if (k === '1' && S.choice) { chooseAct(); return; }
      if (k === '2' && S.choice) { chooseIgnore(); return; }
      S.keys[k] = true;
    });
    root.addEventListener('keyup', function (e) { S.keys[e.key.toLowerCase()] = false; });
    root.addEventListener('blur', function () { S.keys = {}; });

    $('btn-action').addEventListener('click', interact);
    var viewBtn = $('btn-view');
    if (viewBtn) viewBtn.addEventListener('click', function () { setView(S.view === 'top' ? 'side' : 'top'); });
    // Клавиша M — привычный хоткей карты.
    root.addEventListener('keydown', function (e) {
      if (e.key && e.key.toLowerCase() === 'm' && !S.choice) setView(S.view === 'top' ? 'side' : 'top');
    });
    $('choice-act').addEventListener('click', chooseAct);
    $('choice-ignore').addEventListener('click', chooseIgnore);
    $('panel-close').addEventListener('click', closePanel);
    $('howto-close').addEventListener('click', function () { $('howto-panel').hidden = true; });

    $('btn-sound').addEventListener('click', function () {
      S.sound = !S.sound;
      $('btn-sound').textContent = S.sound ? '🔊' : '🔇';
    });

    /* Квест-плашка сворачивается: на телефоне развёрнутый текст занимал
       пол-экрана и накрывал крысу. Выбор запоминаем — кто свернул, тот
       не хочет видеть простыню каждый запуск. */
    (function bindQuestToggle() {
      var card = $('quest-card');
      var head = $('quest-head');
      if (!card || !head) return;
      function setCollapsed(flag) {
        card.classList.toggle('collapsed', !!flag);
        head.setAttribute('aria-expanded', flag ? 'false' : 'true');
      }
      var savedFlag = false;
      try { savedFlag = localStorage.getItem(QUEST_KEY) === '1'; } catch (err) { void err; }
      /* Новичку подсказка нужна раскрытой, опытному — свёрнутой. */
      setCollapsed(savedFlag && (S.stats.jobs || 0) > 0);
      head.addEventListener('click', function () {
        var next = !card.classList.contains('collapsed');
        setCollapsed(next);
        try { localStorage.setItem(QUEST_KEY, next ? '1' : '0'); } catch (err) { void err; }
      });
    })();

    var btnChar = $('btn-char');
    if (btnChar) btnChar.addEventListener('click', function () { openWardrobe('shop'); });
    var menuChar = $('menu-char');
    if (menuChar) menuChar.addEventListener('click', function () { $('menu-panel').hidden = true; openWardrobe('shop'); });

    $('btn-menu').addEventListener('click', function () {
      $('menu-panel').hidden = !$('menu-panel').hidden;
      $('menu-online').textContent = S.net ? Object.keys(S.net.state.players).length + (S.net.state.online ? '' : ' (офлайн)') : '0';
      $('menu-net-state').textContent = 'Сеть: ' + (S.net && S.net.state.online ? 'онлайн · ' + S.net.state.url : 'офлайн-город');
    });
    $('menu-close').addEventListener('click', function () { $('menu-panel').hidden = true; });
    document.querySelectorAll('[data-menu]').forEach(function (btn) {
      btn.addEventListener('click', function () {
        var what = btn.getAttribute('data-menu');
        if (what === 'howto') { $('howto-panel').hidden = false; }
        else if (what === 'reset') resetGame();
        else if (what === 'save') { saveGame(); UI.toast($('toasts'), '💾 Прогресс сохранён в этом браузере.', 'good'); }
        else if (what === 'players') {
          var names = Object.keys(S.net ? S.net.state.players : {}).map(function (id) { return S.net.state.players[id].name; });
          UI.toast($('toasts'), names.length ? 'В городе: ' + names.join(', ') : 'Ты пока один в городе. Позови друзей!', '');
        } else if (what === 'about') {
          UI.toast($('toasts'), 'GTR · Grand Theft Rat — онлайн-город крыс. Движок RatCore, генератор выборов и сервер комнат уже в репозитории.', '');
        }
        if (what !== 'players') $('menu-panel').hidden = true;
      });
    });

    // выбор банды на старте
    var gangHost = $('gang-pick');
    CORE.GANGS.forEach(function (g, idx) {
      var b = UI.el('button', { type: 'button' }, [
        UI.el('b', { text: g.emoji }),
        UI.el('span', { text: g.name }),
      ]);
      b.setAttribute('data-gang', g.id);
      if (idx === 0) b.classList.add('active');
      b.addEventListener('click', function () {
        gangHost.querySelectorAll('button').forEach(function (x) { x.classList.remove('active'); });
        b.classList.add('active');
        S.startGang = g.id;
      });
      gangHost.appendChild(b);
    });

    $('btn-enter').addEventListener('click', enterGame);
    $('btn-howto').addEventListener('click', function () { $('howto-panel').hidden = false; });

    // тач: показываем джойстик на сенсорных
    if (isTouchDevice()) {
      document.body.classList.add('touch');
      // Клавиши E на телефоне нет: на кнопке действия — глагол, не буква.
      var keyEl = $('action-key');
      if (keyEl) keyEl.textContent = '▶';
      var stick = $('touch-stick');
      if (stick) {
        /* Свободный хват: палец ставится в любое место левой половины
           экрана, кружок стика переезжает под него. Слепая зона маленьких
           экранов — точку опоры не видно под ладонью — так исчезает. */
        UI.joystick(stick, function (v) { S.joy.x = v.x; S.joy.y = v.y; }, { freeOrigin: true });

      }
    }
  }

  function enterGame() {
    var name = ($('start-name').value || '').trim().slice(0, 20) || 'Крыс';
    var saved = loadGame();
    if (saved && saved.name === name) {
      S.player = Object.assign({}, saved);
      S.player.businesses = saved.businesses || [];
      S.stats = saved.stats || S.stats;
      S.questStep = saved.questStep || 0;
      S.simSec = saved.simSec || S.simSec;
      if (saved.view === 'top') setView('top', true);
      (saved.seenPois || []).forEach(function (id) { S.seenPois[id] = true; });
      loadLook(saved);
    } else {
      S.player = newPlayer(name, S.startGang || 'tail');
      loadLook(null);
    }
    CORE.clampStats(S.player);
    S.paused = false;
    S.nextChoiceAt = S.simSec + 12; // первый выбор — через 12 игровых секунд
    $('start-screen').classList.add('hidden');
    S.cam.x = S.player.x; S.cam.y = S.player.y;
    updateHud(true);
    saveGame();
    UI.toast($('toasts'), 'Добро пожаловать в GTR, ' + S.player.name + '!', 'gold');

    // сеть (необязательна): имя, банда и внешний вид — всем в комнате
    if (S.net) {
      S.net.send({ t: 'hello', name: S.player.name, gangId: S.player.gangId, color: '#ffd166', look: AV.serialize(S.look) });
    }
    setInterval(saveGame, 20000);
  }

  function resetGame() {
    try { localStorage.removeItem(SAVE_KEY); } catch (err) { void err; }
    S.stats = { choices: 0, right: 0, earned: 0, spent: 0, crimes: 0, jobs: 0 };
    S.questStep = 0;
    S.player = newPlayer(S.player ? S.player.name : 'Крыс', S.player ? S.player.gangId : 'tail');
    if (!S.look) loadLook(null);
    S.simSec = 18 * 3600;
    S.nextChoiceAt = S.simSec + 12;
    S.cam.x = S.player.x; S.cam.y = S.player.y;
    UI.toast($('toasts'), 'Новый день. Город начинается с порта.', 'gold');
    $('menu-panel').hidden = true;
    saveGame();
    updateHud(true);
  }

  // ---------------------------------------------------------------- сеть
  function initNet() {
    // В городе из Telegram страница статическая (GitHub Pages), поэтому
    // сервер комнат на :8787 недоступен. Берём кооп-транспорт на Supabase
    // Realtime — протокол тот же, меняется только доставка сообщений.
    // Явно указанный ?server= или start_param по-прежнему главнее:
    // так можно подключиться к своему серверу комнат.
    var COOP = root.RatCityCoop;
    var tg = root.Telegram && root.Telegram.WebApp;
    var queryUrl = null;
    try {
      var params = new URLSearchParams(root.location.search);
      queryUrl = params.get('server');
      if (tg && tg.initDataUnsafe && tg.initDataUnsafe.start_param && /^ws/.test(tg.initDataUnsafe.start_param)) queryUrl = tg.initDataUnsafe.start_param;
    } catch (err) { void err; }
    if (!queryUrl && COOP && typeof COOP.create === 'function') {
      S.net = COOP.create({
        name: S.player ? S.player.name : 'Крыс',
        gangId: S.player ? S.player.gangId : 'tail',
        look: AV && S.look ? AV.serialize(S.look) : null,
      });
    } else if (NET) {
      S.net = NET.create({
        url: queryUrl || null,
        name: S.player ? S.player.name : 'Крыс',
        gangId: S.player ? S.player.gangId : 'tail',
      });
    } else {
      return;
    }
    S.net.on('status', function (st) {
      var node = $('start-net');
      if (node) node.textContent = st.online ? 'онлайн: ' + st.url : 'офлайн-режим: город на карте уже живой';
      var menu = $('menu-net-state');
      if (menu) menu.textContent = 'Сеть: ' + (st.online ? 'онлайн · ' + st.url : 'офлайн-город');
    });
    S.net.on('welcome', function (msg) {
      S.remote = {};
      (msg.players || []).forEach(function (p) { S.remote[p.id] = p; });
      if (S.player) {
        S.net.pushPos(S.player.x, S.player.y);
        S.net.send({ t: 'hello', name: S.player.name, gangId: S.player.gangId, look: AV.serialize(S.look) });
      }
      UI.toast($('toasts'), 'Онлайн: в городе ещё ' + Math.max(0, msg.players.length - 1) + ' крыс.', 'good');
    });
    S.net.on('look', function (msg) {
      S.remote[msg.id] = Object.assign(S.remote[msg.id] || {}, msg);
    });
    S.net.on('pos', function (msg) {
      var prev = S.remote[msg.id];
      // поворот: если крыса идёт влево — она смотрит влево
      if (prev && prev.x != null && msg.x != null && Math.abs(msg.x - prev.x) > 0.5) {
        msg.facing = msg.x < prev.x ? -1 : 1;
      }
      S.remote[msg.id] = Object.assign(prev || {}, msg);
    });
    S.net.on('left', function (msg) { delete S.remote[msg.id]; });
    S.net.on('event', function (msg) {
      if (msg.kind === 'choice') UI.toast($('toasts'), '⚠ В городе появился выбор: ' + (msg.text || ''), 'gold');
      if (msg.kind === 'choice-result') UI.toast($('toasts'), '🐀 ' + (msg.name || 'Кто-то') + ': ' + (msg.text || ''), '');
    });
    S.net.connect();
    $('start-net').textContent = 'офлайн-режим: город на карте уже живой';
  }

  // ---------------------------------------------------------------- финал
  // «Ночь прожита» — итог смены. Это настоящий финал: и мир, и бот говорят
  // игроку, что он прошёл, и предлагают новый день.
  function showFinale() {
    var p = S.player;
    if (!p) return;
    var body = $('panel-body');
    var foot = $('panel-foot');
    var panel = $('panel');
    if (!body || !foot || !panel) return;
    S.panel = { title: 'Ночь прожита', finale: true };
    $('panel-title').textContent = 'Ночь прожита';
    body.innerHTML = '';
    foot.innerHTML = '';
    var perfect = p.heat < 15 && p.health > 60 && p.hunger > 40;
    body.appendChild(UI.el('p', { class: 'finale-lead', text: perfect
      ? 'Іdeal! Город не заметил, как ты прошёл сквозь ночь.'.replace('І', 'И')
      : 'Рассвет. Город выдохнул, и ты вместе с ним.' }));
    var rows = [
      ['₽ на руках', UI.fmtMoney(p.cash)],
      ['₽ в банке', UI.fmtMoney(p.bank)],
      ['🏆 уважение', String(p.respect || 0)],
      ['🚨 розыск', (p.heat || 0) + '%'],
      ['⏳ выборов пройдено', String(S.stats.choices || 0)],
      ['✅ угадано', String(S.stats.right || 0)],
      ['🛠 смен отработано', String(S.stats.jobs || 0)],
    ];
    var table = UI.el('div', { class: 'finale-score' }, []);
    rows.forEach(function (r) {
      table.appendChild(UI.el('div', { class: 'finale-row' }, [
        UI.el('span', { text: r[0] }),
        UI.el('b', { text: r[1] }),
      ]));
    });
    body.appendChild(table);
    var next = UI.el('button', { class: 'btn primary', type: 'button', text: 'Начать новый день' });
    next.addEventListener('click', function () {
      closePanel();
      S.simSec = 18 * 3600;
      S.finaleShown = false;
      S.player.heat = Math.max(0, (S.player.heat || 0) - 10);
      S.nextChoiceAt = S.simSec + 8;
      UI.toast($('toasts'), 'Новый день. Город снова твой.', 'gold');
      saveGame();
    });
    var walk = UI.el('button', { class: 'btn ghost', type: 'button', text: 'Ещё погулять' });
    walk.addEventListener('click', closePanel);
    foot.appendChild(next);
    foot.appendChild(walk);
    panel.hidden = false;
    S.paused = true;
  }

  // ---------------------------------------------------------------- загрузка
  // Загрузочный экран: показывает честные шаги инициализации, а не фейковый
  // прогресс. Если шаг тяжёлый (генерация мира), полоска доходит до него и
  // ждёт кадр, чтобы браузер успел перерисовать подпись.
  var BOOT_STEPS = [
    { at: 8, text: 'Подключаем движок' },
    { at: 26, text: 'Строим город: 276 домов, 61 точка' },
    { at: 52, text: 'Расселяем крыс по бандам' },
    { at: 72, text: 'Готовим гардероб и неон' },
    { at: 90, text: 'Проверяем связь с комнатой' },
    { at: 100, text: 'Погнали' },
  ];
  var BOOT_MIN_MS = 1500; // экран не мелькает: минимум полторы секунды

  function bootScreen() {
    var screen = $('boot-screen');
    var fill = $('boot-fill');
    var step = $('boot-step');
    var bar = $('boot-bar');
    var started = Date.now();
    var index = 0;
    var stopped = false;
    var timer = 0;

    function paint() {
      var item = BOOT_STEPS[Math.min(index, BOOT_STEPS.length - 1)];
      if (fill) fill.style.width = item.at + '%';
      if (step) step.textContent = item.text;
      if (bar) bar.setAttribute('aria-valuenow', String(item.at));
    }

    // Одна цепочка шагов. Раньше сюда можно было вклиниться вторым таймером,
    // и полоска откатывалась назад после «100%» — теперь цепочка одна и
    // останавливается, как только экран начал закрываться.
    function tick() {
      if (stopped) return;
      index += 1;
      if (index >= BOOT_STEPS.length) return;
      paint();
      timer = setTimeout(tick, 240);
    }

    return {
      start: function () {
        paint();
        timer = setTimeout(tick, 240);
      },
      finish: function (done) {
        stopped = true;
        clearTimeout(timer);
        index = BOOT_STEPS.length - 1;
        paint();
        var wait = Math.max(0, BOOT_MIN_MS - (Date.now() - started));
        setTimeout(function () {
          if (screen) screen.classList.add('done');
          setTimeout(function () {
            if (screen && screen.parentNode) screen.parentNode.removeChild(screen);
            if (typeof done === 'function') done();
          }, 650);
        }, wait);
      },
    };
  }

  // ---------------------------------------------------------------- меню
  function refreshStartMenu() {
    var saved = null;
    try { saved = loadGame(); } catch (err) { void err; }
    var cont = $('btn-continue');
    if (cont) {
      if (saved && saved.name) {
        cont.hidden = false;
        var note = $('btn-continue-note');
        if (note) note.textContent = saved.name + ' · ур. ' + (saved.respect != null ? Math.floor(saved.respect / 10) + 1 : 1);
      } else {
        cont.hidden = true;
      }
    }
    var online = $('btn-online-note');
    if (online) online.textContent = S.net && S.net.state && S.net.state.online ? 'ты в комнате' : 'офлайн-город';
  }

  function bindStartMenu() {
    var cont = $('btn-continue');
    if (cont) cont.addEventListener('click', function () {
      var saved = loadGame();
      if (saved && saved.name) {
        $('start-name').value = saved.name;
        S.startGang = saved.gangId || 'tail';
        var host = $('gang-pick');
        if (host) host.querySelectorAll('button').forEach(function (b) {
          b.classList.toggle('active', b.getAttribute('data-gang') === S.startGang);
        });
      }
      enterGame();
    });

    var wardrobe = $('btn-wardrobe-start');
    if (wardrobe) wardrobe.addEventListener('click', function () { openWardrobe('shop'); });

    var online = $('btn-online');
    if (online) online.addEventListener('click', function () {
      var st = S.net && S.net.state;
      var count = st && st.players ? Object.keys(st.players).length : 0;
      var msg = st && st.online
        ? 'Ты в комнате. Рядом крыс: ' + count + '. Образ и кличку видят все.'
        : 'Ты один в офлайн-городе. Прогресс сохраняется здесь же, в браузере.';
      UI.toast($('toasts'), msg, st && st.online ? 'good' : '');
    });

    var about = $('btn-about');
    if (about) about.addEventListener('click', function () {
      UI.toast($('toasts'), 'GTR · Grand Theft Rat. Крысы против времени: выбор живёт одну секунду.', 'gold');
    });
  }

  // ---------------------------------------------------------------- старт
  function boot() {
    var booter = bootScreen();
    if (booter) booter.start();

    S.canvas = $('game');
    S.ctx = S.canvas.getContext('2d');
    S.topCanvas = $('topdown');
    S.topCtx = S.topCanvas ? S.topCanvas.getContext('2d') : null;
    S.topCam = null;
    S.mini = $('minimap');
    S.mctx = S.mini.getContext('2d');
    S.world = WORLD.generate(2026);
    S.render = RENDER ? RENDER.create({ canvas: S.canvas }) : null;
    loadLook(loadGame());
    S.clock = initEngine();
    resize();
    root.addEventListener('resize', resize);
    bindInput();

    // стартовые настройки выбора
    S.nextChoiceAt = Infinity; // до входа в игру выборов нет
    S.startGang = 'tail';

    // Telegram Mini App: раскрываем на весь экран и подхватываем имя
    var tg = root.Telegram && root.Telegram.WebApp;
    if (tg) {
      try { tg.ready(); tg.expand(); } catch (err) { void err; }
      var uname = tg.initDataUnsafe && tg.initDataUnsafe.user && tg.initDataUnsafe.user.username;
      if (uname) $('start-name').value = uname;
      document.body.classList.add('tg');
    }

    var saved = loadGame();
    if (saved) {
      $('start-name').value = saved.name || '';
      $('start-net').textContent = 'Сеть: пробуем подключить город…';
    }

    initNet();
    bindStartMenu();
    refreshStartMenu();
    requestAnimationFrame(function (t) { S.lastFrame = t; requestAnimationFrame(frame); });
    S.drawLoop = setInterval(function () { if (!S.paused) updateHud(); }, 250);
    if (booter) {
      setTimeout(function () {
        if (S.net && S.net.state && S.net.state.online) refreshStartMenu();
      }, 900);
      // Пауза нужна меню: пока игрок не вошёл в город, симуляция стоит.
      // Но экран загрузки закрывается через 1.5 с, а нажать «Войти» можно
      // раньше — и тогда этот колбэк ставил паузу уже начатой игре:
      // время замирало на 18:00, голод не падал, крыса не шла. Поэтому
      // паузу ставим только если игрок всё ещё в меню.
      booter.finish(function () {
        if (S.player) { S.paused = false; return; }
        S.paused = true;
      });
    }
  }

  // Небольшой мост для тестов и отладки: сам игровой цикл его не использует.
  root.RatCityGame = {
    state: S,
    look: function () { return S.look; },
    wardrobeInfo: function () { return S.wardrobe; },
    wear: function (id) { return wear(id); },
    buy: function (id, color) { return buyItem(id, color); },
    recolor: function (slot, color) { return recolorItem(slot, color); },
    takeOff: takeOff,
    openWardrobe: openWardrobe,
    save: saveGame,
    refreshMenu: refreshStartMenu,
    showFinale: showFinale,
    closePanel: closePanel,
    version: '0.3.0',
  };

  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', boot);
  else boot();
})(typeof window !== 'undefined' ? window : globalThis);
