/* Главный браузерный цикл «ГЛАДИАТОРЫ 3D» v3.0:
   - Полноэкранная 3D-арена Three.js PBR (+ программный 3D-фоллбэк) + физическое ядро RatCore v1.0.0
   - Плавающие полоски ХП, щитов и цифры урона в 3D-проекции над каждым роботом + слоу-мо нокаута!
   - 6 готовых обученных 3D-ботов, Свалка 4 ботов, смена всех 6 узлов и цвета, Верёвочки и Школа ИИ */
(function (global) {
  'use strict';

  var SAVE_KEY = 'botGladiators.save.v2';

  var PAINT_PALETTE = [
    { hex: '#0ea5e9', label: 'Кобальт' },
    { hex: '#f59e0b', label: 'Титан-Золото' },
    { hex: '#ef4444', label: 'Алый Рубин' },
    { hex: '#10b981', label: 'Изумруд' },
    { hex: '#a855f7', label: 'Плазма' },
    { hex: '#ec4899', label: 'Неон-Фуксия' },
    { hex: '#eab308', label: 'Шмель' },
    { hex: '#e2e8f0', label: 'Белый Хром' }
  ];

  var AI_DOCTRINES = {
    brawler:  { aggression: 0.95, ringOut: 0.55, kiting: 0.15, survival: 0.55 },
    sumo:     { aggression: 0.70, ringOut: 1.00, kiting: 0.20, survival: 0.75 },
    sniper:   { aggression: 0.45, ringOut: 0.35, kiting: 0.95, survival: 0.80 },
    survivor: { aggression: 0.50, ringOut: 0.60, kiting: 0.55, survival: 1.00 }
  };

  var app = {
    game: null,
    stage3d: null,
    ropeUI: null,
    uiRng: null,
    simSpeed: 1,
    soundEnabled: true,
    visibilityMuted: false,
    dockCollapsed: false,
    aiDoctrine: 'brawler',
    koSlowMoTimer: 0,
    floatingPops: [],
    hudW: 960,
    hudH: 540,
    audioCtx: null,
    keys: {},
    holds: { up: false, down: false, left: false, right: false, attack: false, utility: false },
    pointerAttack: false,
    pointerAimWorld: { x: 0, z: 5 },
    lastFrameMs: NaN,
    toastTimer: null
  };

  function byId(id) {
    return typeof document !== 'undefined' ? document.getElementById(id) : null;
  }

  function setHidden(id, hide) {
    var el = byId(id);
    if (!el) return;
    if (hide) el.setAttribute('hidden', '');
    else el.removeAttribute('hidden');
  }

  function setClassActive(el, active) {
    if (!el || !el.classList) return;
    if (active) el.classList.add('active');
    else el.classList.remove('active');
  }

  function showToast(msg) {
    var el = byId('toast');
    if (!el) return;
    el.textContent = msg;
    el.removeAttribute('hidden');
    if (app.toastTimer) clearTimeout(app.toastTimer);
    app.toastTimer = setTimeout(function () {
      el.setAttribute('hidden', '');
    }, 2300);
  }

  // ==================== ПРОЦЕДУРНЫЙ БОЕВОЙ ЗВУК (0 КБ ФАЙЛОВ) ====================
  function ensureAudio() {
    if (!app.soundEnabled || app.visibilityMuted) return null;
    var AC = global.AudioContext || global.webkitAudioContext;
    if (!AC) return null;
    if (!app.audioCtx) {
      try { app.audioCtx = new AC(); } catch (e) { return null; }
    }
    if (app.audioCtx && app.audioCtx.state === 'suspended') {
      app.audioCtx.resume().catch(function () {});
    }
    return app.audioCtx;
  }

  function playSfx(kind) {
    var ctx = ensureAudio();
    if (!ctx) return;
    var now = ctx.currentTime;
    var osc = ctx.createOscillator();
    var gain = ctx.createGain();
    osc.connect(gain);
    gain.connect(ctx.destination);

    if (kind === 'saw') {
      osc.type = 'sawtooth';
      osc.frequency.setValueAtTime(210, now);
      osc.frequency.linearRampToValueAtTime(410, now + 0.08);
      gain.gain.setValueAtTime(0.045, now);
      gain.gain.exponentialRampToValueAtTime(0.001, now + 0.09);
      osc.start(now); osc.stop(now + 0.09);
    } else if (kind === 'railgun' || kind === 'emp') {
      osc.type = kind === 'emp' ? 'square' : 'sawtooth';
      osc.frequency.setValueAtTime(880, now);
      osc.frequency.exponentialRampToValueAtTime(110, now + 0.22);
      gain.gain.setValueAtTime(0.09, now);
      gain.gain.exponentialRampToValueAtTime(0.001, now + 0.24);
      osc.start(now); osc.stop(now + 0.24);
    } else if (kind === 'explosion') {
      osc.type = 'sawtooth';
      osc.frequency.setValueAtTime(140, now);
      osc.frequency.exponentialRampToValueAtTime(28, now + 0.42);
      gain.gain.setValueAtTime(0.16, now);
      gain.gain.exponentialRampToValueAtTime(0.001, now + 0.44);
      osc.start(now); osc.stop(now + 0.45);
    } else if (kind === 'hammer' || kind === 'flipper' || kind === 'clash') {
      osc.type = 'triangle';
      osc.frequency.setValueAtTime(150, now);
      osc.frequency.exponentialRampToValueAtTime(36, now + 0.20);
      gain.gain.setValueAtTime(0.12, now);
      gain.gain.exponentialRampToValueAtTime(0.001, now + 0.21);
      osc.start(now); osc.stop(now + 0.21);
    } else if (kind === 'victory') {
      osc.type = 'triangle';
      osc.frequency.setValueAtTime(440, now);
      osc.frequency.setValueAtTime(554.37, now + 0.11);
      osc.frequency.setValueAtTime(659.25, now + 0.22);
      osc.frequency.setValueAtTime(880, now + 0.34);
      gain.gain.setValueAtTime(0.11, now);
      gain.gain.exponentialRampToValueAtTime(0.001, now + 0.62);
      osc.start(now); osc.stop(now + 0.64);
    } else {
      osc.type = 'sine';
      osc.frequency.setValueAtTime(480, now);
      osc.frequency.exponentialRampToValueAtTime(220, now + 0.10);
      gain.gain.setValueAtTime(0.06, now);
      gain.gain.exponentialRampToValueAtTime(0.001, now + 0.11);
      osc.start(now); osc.stop(now + 0.11);
    }
  }

  // ==================== СОХРАНЕНИЕ ПРОГРЕССА ====================
  function saveProgress() {
    if (!app.game) return;
    try {
      var c = app.game.campaign;
      var payload = {
        rosterIndex: c.rosterIndex,
        finalDone: c.finalDone,
        endless: c.endless,
        endlessStreak: c.endlessStreak,
        activeBlueprint: c.activeBlueprint,
        paint: c.paint,
        botName: c.botName,
        loadout: c.loadout,
        ropeBoard: c.ropeBoard,
        controlMode: c.controlMode,
        aiDoctrine: app.aiDoctrine,
        neural: app.game.playerNeural.serialize()
      };
      global.localStorage.setItem(SAVE_KEY, JSON.stringify(payload));
    } catch (e) { void e; }
  }

  function loadProgress() {
    if (!app.game) return false;
    try {
      var raw = global.localStorage.getItem(SAVE_KEY);
      if (!raw) return false;
      var s = JSON.parse(raw);
      var c = app.game.campaign;
      if (Number.isFinite(s.rosterIndex)) c.rosterIndex = s.rosterIndex;
      c.finalDone = Boolean(s.finalDone);
      c.endless = Boolean(s.endless);
      if (Number.isFinite(s.endlessStreak)) c.endlessStreak = s.endlessStreak;
      if (s.activeBlueprint) c.activeBlueprint = s.activeBlueprint;
      if (s.paint) c.paint = s.paint;
      if (s.botName) c.botName = s.botName;
      if (s.loadout) c.loadout = global.BGParts.normalizeLoadout(s.loadout);
      if (s.ropeBoard && Array.isArray(s.ropeBoard.nodes)) c.ropeBoard = s.ropeBoard;
      if (s.controlMode) c.controlMode = s.controlMode;
      if (s.aiDoctrine && AI_DOCTRINES[s.aiDoctrine]) app.aiDoctrine = s.aiDoctrine;
      if (s.neural) app.game.playerNeural.deserialize(s.neural);
      return true;
    } catch (e) { return false; }
  }

  // ==================== ОТРИСОВКА ГОТОВЫХ БОТОВ И ОКОН ====================
  function renderReadyBotsStrip() {
    var strip = byId('ready-bots-strip');
    if (!strip || !app.game) return;
    var bps = global.BGParts.PRESET_BLUEPRINTS;
    var cur = app.game.campaign.activeBlueprint;
    var html = '';
    for (var i = 0; i < bps.length; i++) {
      var bp = bps[i];
      var isAct = bp.id === cur;
      html += '<button type="button" class="bg-bot-card' + (isAct ? ' active' : '') + '" data-pick-bot="' + bp.id + '">' +
        '<div class="bg-bot-card-top">' +
          '<span>' + bp.ru + '</span>' +
          '<span class="bg-bot-dot" style="background:' + bp.paint + '"></span>' +
        '</div>' +
        '<div class="bg-bot-card-role">' + bp.roleRu + '</div>' +
      '</button>';
    }
    strip.innerHTML = html;
  }

  function renderPartsDrawer() {
    var container = byId('parts-grid-simple');
    if (!container || !app.game) return;

    // 1. Живая сводка ТТХ текущей сборки
    var st = global.BGParts.computeRobotStats(app.game.campaign.loadout);
    var statsBar = byId('parts-stats-bar');
    if (statsBar) {
      statsBar.innerHTML =
        '<div class="bg-stat-chip">🛡️ Прочность:<b>' + Math.round(st.maxHp) + ' HP</b></div>' +
        '<div class="bg-stat-chip">💠 Энергощит:<b>' + Math.round(st.maxShield) + '</b></div>' +
        '<div class="bg-stat-chip">💨 Скорость:<b>' + st.topSpeed.toFixed(1) + ' м/с</b></div>' +
        '<div class="bg-stat-chip">🪚 Удар вблизи:<b>' + st.melee.damage + ' ур.</b></div>' +
        '<div class="bg-stat-chip">🔫 Залп пушки:<b>' + st.ranged.damage + ' ур.</b></div>';
    }

    // 2. Палитра окраски брони (8 цветов)
    var paintBar = byId('paint-picker-bar');
    if (paintBar) {
      var curPaint = (app.game.campaign.paint || '#0ea5e9').toLowerCase();
      var pHtml = '<span>🎨 Цвет брони:</span>';
      for (var c = 0; c < PAINT_PALETTE.length; c++) {
        var sw = PAINT_PALETTE[c];
        var isCur = sw.hex.toLowerCase() === curPaint;
        pHtml += '<button type="button" class="bg-swatch' + (isCur ? ' active' : '') + '" ' +
          'data-paint="' + sw.hex + '" title="' + sw.label + '" style="background:' + sw.hex + '"></button>';
      }
      paintBar.innerHTML = pHtml;
    }

    // 3. Все 6 модульных слотов робота
    var rows = [
      { slot: 'chassis', title: '1. Ходовая часть (колёса / паучьи лапы / ховер / гусеницы)' },
      { slot: 'melee',   title: '2. Оружие ближнего боя (спереди)' },
      { slot: 'ranged',  title: '3. Поворотная пушка (сверху)' },
      { slot: 'armor',   title: '4. Навесная броня и энергетический купол' },
      { slot: 'core',    title: '5. Реактор и охлаждение' },
      { slot: 'utility', title: '6. Спецприём (клавиша Shift / кнопка СПЕЦ)' }
    ];
    var loadout = app.game.campaign.loadout;
    var html = '';
    for (var r = 0; r < rows.length; r++) {
      var row = rows[r];
      var group = global.BGParts.PARTS[row.slot];
      if (!group) continue;
      var keys = Object.keys(group);
      html += '<div><div class="bg-part-row-title">' + row.title + '</div><div class="bg-part-cards">';
      for (var k = 0; k < keys.length; k++) {
        var p = group[keys[k]];
        var sel = loadout[row.slot] === p.id;
        html += '<button type="button" class="bg-part-item' + (sel ? ' selected' : '') + '" data-slot="' + row.slot + '" data-part="' + p.id + '">' +
          '<b>' + p.icon + ' ' + p.ru + '</b>' +
          '<span>' + p.descRu + '</span>' +
        '</button>';
      }
      html += '</div></div>';
    }
    container.innerHTML = html;
  }

  function renderAiSchoolDrawer() {
    if (!app.game) return;
    var sum = app.game.getSummary();
    var demoCount = app.game.campaign.demoBuffer ? app.game.campaign.demoBuffer.length : 0;
    var bar = byId('ai-school-stats');
    if (bar) {
      bar.innerHTML =
        '<div class="bg-stat-chip">🤖 Твой бот:<b>' + app.game.campaign.botName + '</b></div>' +
        '<div class="bg-stat-chip">📈 Сила ИИ:<b>' + sum.winrate + '%</b></div>' +
        '<div class="bg-stat-chip">🧬 Поколение нейросети:<b>' + sum.generation + '</b></div>' +
        '<div class="bg-stat-chip">🕹️ Записано твоих приёмов:<b>' + demoCount + ' тактов</b></div>';
    }
    var styleBtns = document.querySelectorAll('[data-ai-style]');
    for (var i = 0; i < styleBtns.length; i++) {
      var isSel = styleBtns[i].getAttribute('data-ai-style') === app.aiDoctrine;
      if (isSel) styleBtns[i].classList.add('selected');
      else styleBtns[i].classList.remove('selected');
    }
  }

  function renderDuelOpponents() {
    var grid = byId('duel-opponents-grid');
    if (!grid) return;
    var bps = global.BGParts.PRESET_BLUEPRINTS;
    var html = '';
    for (var i = 0; i < bps.length; i++) {
      var bp = bps[i];
      html += '<button type="button" class="bg-part-item" data-duel-bot="' + bp.id + '">' +
        '<b>⚔️ Против: ' + bp.ru + '</b>' +
        '<span>' + bp.roleRu + '</span>' +
      '</button>';
    }
    grid.innerHTML = html;
    var inp = byId('inp-dna');
    if (inp && app.game) inp.value = app.game.exportBotDNA();
  }

  function syncTopAndDockUI() {
    if (!app.game) return;
    var sum = app.game.getSummary();
    var leagueEl = byId('stat-league');
    if (leagueEl) {
      leagueEl.textContent = sum.endless
        ? ('Колизей · Побед: ' + sum.endlessStreak)
        : ('Лига ' + sum.league + '/5 · Бой ' + sum.boutInLeague);
    }
    var aiEl = byId('stat-ai-power');
    if (aiEl) {
      aiEl.textContent = sum.winrate + '% (Опыт ' + sum.generation + ')';
    }
    var cta = byId('btn-fight-main');
    if (cta) {
      cta.textContent = sum.isBossBout ? '👑 БОЙ С БОССОМ!' : '⚔️ В БОЙ!';
    }

    var modeBtns = document.querySelectorAll('[data-mode]');
    for (var i = 0; i < modeBtns.length; i++) {
      setClassActive(modeBtns[i], modeBtns[i].getAttribute('data-mode') === app.game.campaign.controlMode);
    }
  }

  function setControlMode(mode) {
    if (!app.game) return;
    app.game.campaign.controlMode = mode;
    syncTopAndDockUI();
    saveProgress();

    var bout = app.game.getActiveBout();
    var isPlayerBout = Boolean(bout && !bout.isShowMatch && app.game.campaign.status === 'fighting');
    var isTouch = ('ontouchstart' in global) || (global.navigator && global.navigator.maxTouchPoints > 0);
    setHidden('manual-hint', !(isPlayerBout && mode === 'manual' && !isTouch));
    setHidden('touch-controls', !(isPlayerBout && mode === 'manual' && isTouch));
  }

  function closeAllDrawers() {
    setHidden('drawer-parts', true);
    setHidden('drawer-ropes', true);
    setHidden('drawer-ai', true);
    setHidden('drawer-duel', true);
    setHidden('modal-result', true);
  }

  // ==================== ЗАПУСК БОЯ (1×1, ДНК ИЛИ СВАЛКА 4 БОТОВ) ====================
  function beginPlayerFight(customDuelBotId, customDnaStr, isRumble4) {
    if (!app.game) return;
    ensureAudio();
    closeAllDrawers();
    app.koSlowMoTimer = 0;
    app.floatingPops.length = 0;

    if (isRumble4 && typeof app.game.startRumble4 === 'function') {
      app.game.startRumble4();
    } else if (customDuelBotId) {
      app.game.startQuickDuel(customDuelBotId);
    } else if (customDnaStr) {
      app.game.startBout(customDnaStr);
    } else {
      app.game.campaign.customDnaOpponent = null;
      app.game.startBout();
    }

    setHidden('lobby-dock', true);
    setHidden('combat-hud', false);
    var sub = byId('top-subtitle');
    if (sub) {
      sub.textContent = isRumble4
        ? '🔥 Свалка 4 роботов на обрыве в лаву! Победи всех троих!'
        : 'Идёт бой на 3D-арене! Крути камеру мышью или жми 🎥 Арена';
    }

    setControlMode(app.game.campaign.controlMode);
    if (global.PlatformSDK) global.PlatformSDK.gameplayStart();
  }

  function returnToLobby(startBackgroundShow) {
    if (!app.game) return;
    app.koSlowMoTimer = 0;
    app.floatingPops.length = 0;
    closeAllDrawers();
    setHidden('combat-hud', true);
    setHidden('manual-hint', true);
    setHidden('touch-controls', true);
    setHidden('lobby-dock', false);

    if (startBackgroundShow) {
      var curId = app.game.campaign.activeBlueprint || 'toreador';
      var rivalId = curId === 'harvester' ? 'crusher' : 'harvester';
      app.game.startShowMatch(curId, rivalId);
      var sub = byId('top-subtitle');
      if (sub) sub.textContent = '🔴 Живой 3D-бой на арене · Выбери готового бота внизу и жми «В БОЙ!»';
    } else {
      app.game.enterHangar();
      if (app.stage3d) app.stage3d.focusShowcase();
      var sub2 = byId('top-subtitle');
      if (sub2) sub2.textContent = 'Осмотр 3D-робота (' + app.game.campaign.botName + ') · Покрути мышью со всех сторон!';
    }

    renderReadyBotsStrip();
    syncTopAndDockUI();
    if (global.PlatformSDK) global.PlatformSDK.gameplayStop();
  }

  function onBoutFinished() {
    var st = app.game.campaign.status;
    var bout = app.game.getActiveBout();
    var icon = byId('res-icon');
    var title = byId('res-title');
    var desc = byId('res-desc');

    if (global.PlatformSDK) global.PlatformSDK.gameplayStop();

    // Если игрок управлял руками — автоматически дообучаем ИИ его приёмам!
    if (app.game.campaign.demoBuffer && app.game.campaign.demoBuffer.length >= 10) {
      app.game.trainFromPlayerDemos();
    }
    saveProgress();
    syncTopAndDockUI();

    if (st === 'victory') {
      playSfx('victory');
      if (global.PlatformSDK) global.PlatformSDK.happyTime();
      if (icon) icon.textContent = '👑';
      if (title) title.textContent = 'ТЫ ЧЕМПИОН КОЛИЗЕЯ!';
      if (desc) desc.textContent = 'Финальный босс АРХИТЕКТОР ОМЕГА повержен! Все 5 Лиг пройдены. Теперь открыт Бесконечный Колизей!';
      setHidden('btn-endless-mode', false);
    } else if (st === 'bout_won') {
      playSfx('victory');
      var ringOut = bout && bout.botA && bout.botA.ringOutWin;
      var wasRumble = bout && bout.isRumble;
      if (icon) icon.textContent = wasRumble ? '🔥' : (ringOut ? '🌋' : '🏆');
      if (title) title.textContent = wasRumble ? 'ПОБЕДА В СВАЛКЕ 4 БОТОВ!' : (ringOut ? 'НОКАУТ СБРОСОМ В ЛАВУ!' : 'ЧИСТАЯ ПОБЕДА!');
      if (desc) desc.textContent = wasRumble
        ? 'Ты остался последним выжившим гладиатором на лавовом обрыве!'
        : 'Вражеский бот уничтожен! Готов следующий соперник на арене.';
      setHidden('btn-endless-mode', !app.game.campaign.finalDone);
    } else {
      playSfx('clash');
      if (icon) icon.textContent = '💥';
      if (title) title.textContent = 'ТВОЙ БОТ ПОДБИТ';
      if (desc) desc.textContent = 'Совет: выбери другого готового бота в 1 клик или прокачай мозг в «🧠 Школе ИИ»!';
      setHidden('btn-endless-mode', true);
    }

    setHidden('modal-result', false);
  }

  // ==================== ОБНОВЛЕНИЕ HUD И ПЛАВАЮЩИХ 3D-ПОЛОСОК НАД РОБОТАМИ ====================
  function describeActiveRope(botA) {
    if (!botA || !botA.winningRule) return '🧶 Ожидание сигнала датчиков';
    var tpls = global.BGBrain && global.BGBrain.CARD_TEMPLATES;
    var tpl = tpls && tpls[botA.winningRule];
    if (tpl) {
      return '🧶 Сработало: ' + tpl.icon + ' ' + tpl.ru;
    }
    return '🧶 Схема верёвочек';
  }

  function updateCombatHud(bout) {
    if (!bout || bout.isShowMatch) return;
    var p = bout.botA;
    var e = bout.botB;

    byId('hud-p-name').textContent = '🟦 ' + app.game.campaign.botName;
    byId('hud-p-hp').textContent = Math.max(0, Math.ceil(p.hp)) + ' HP';
    byId('bar-p-hp').style.width = Math.max(0, Math.min(100, (p.hp / p.maxHp) * 100)).toFixed(1) + '%';
    byId('bar-p-shield').style.width = p.maxShield > 0 ? Math.max(0, (p.shield / p.maxShield) * 100).toFixed(1) + '%' : '0%';

    var modeLabel = app.game.campaign.controlMode === 'manual'
      ? '🕹️ Ты за рулём'
      : (app.game.campaign.controlMode === 'ropes' ? describeActiveRope(p) : '🤖 Умный ИИ');
    byId('hud-p-mode').textContent = modeLabel;

    var eTitle = bout.isRumble
      ? ('🔥 Цель: ' + (e.nameRu || 'Соперник'))
      : ('🟥 ' + bout.opponent.ru);
    byId('hud-e-name').textContent = eTitle;
    byId('hud-e-hp').textContent = Math.max(0, Math.ceil(e.hp)) + ' HP';
    byId('bar-e-hp').style.width = Math.max(0, Math.min(100, (e.hp / e.maxHp) * 100)).toFixed(1) + '%';
    byId('bar-e-shield').style.width = e.maxShield > 0 ? Math.max(0, (e.shield / e.maxShield) * 100).toFixed(1) + '%' : '0%';

    var timeLimit = bout.isRumble ? 55 : 48;
    byId('hud-arena-name').textContent = bout.arena.ru;
    byId('hud-timer').textContent = Math.max(0, Math.ceil(timeLimit - bout.timeSec)) + 'с';
  }

  function resizeCanvases() {
    var w = Math.max(320, global.innerWidth || 960);
    var h = Math.max(220, global.innerHeight || 540);
    app.hudW = w;
    app.hudH = h;
    if (app.stage3d) app.stage3d.resize(w, h);
    var hud = byId('hud2d');
    if (hud) {
      var dpr = Math.min(2, global.devicePixelRatio || 1);
      hud.width = Math.floor(w * dpr);
      hud.height = Math.floor(h * dpr);
    }
  }

  function drawFloating3DHud(dt) {
    var hud = byId('hud2d');
    if (!hud || typeof hud.getContext !== 'function' || !app.stage3d || typeof app.stage3d.projectWorldToScreen !== 'function') return;
    var ctx = hud.getContext('2d');
    if (!ctx || typeof ctx.clearRect !== 'function' || typeof ctx.fillText !== 'function') return;

    var dpr = Math.min(2, global.devicePixelRatio || 1);
    if (typeof ctx.setTransform === 'function') ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    ctx.clearRect(0, 0, app.hudW, app.hudH);

    var bout = app.game ? app.game.getActiveBout() : null;
    if (bout) {
      var fighters = [
        { bot: bout.botA, label: bout.isShowMatch ? (bout.showNameA || 'БОТ 1') : app.game.campaign.botName, color: '#38bdf8' },
        { bot: bout.botB, label: bout.isShowMatch ? (bout.showNameB || 'БОТ 2') : (bout.botB.nameRu || bout.opponent.ru), color: '#fb7185' }
      ];
      var extras = bout.extraBots || [];
      for (var ei = 0; ei < extras.length; ei++) {
        if (extras[ei] && extras[ei].hp > 0) {
          fighters.push({ bot: extras[ei], label: extras[ei].nameRu || ('Бот ' + (ei + 3)), color: '#fbbf24' });
        }
      }

      ctx.textAlign = 'center';
      for (var i = 0; i < fighters.length; i++) {
        var f = fighters[i];
        if (!f.bot || (f.bot.hp <= 0 && f.bot.fellOut)) continue;
        var pt = app.stage3d.projectWorldToScreen(f.bot.x, 2.25, f.bot.z, app.hudW, app.hudH);
        if (!pt || pt.x < -80 || pt.x > app.hudW + 80 || pt.y < 36 || pt.y > app.hudH - 20) continue;

        var bw = 88;
        var bx = pt.x - bw * 0.5;
        var by = pt.y;

        // Подпись имени + статус оглушения/форсажа
        var statusPrefix = f.bot.stunSec > 0.05 ? '⚡ ОГЛУШЁН · ' : (f.bot.overdriveSec > 0.05 ? '🔥 ФОРСАЖ · ' : '');
        ctx.font = '800 11.5px system-ui, sans-serif';
        ctx.fillStyle = 'rgba(7, 13, 25, 0.82)';
        ctx.fillRect(bx - 8, by - 17, bw + 16, 30);

        ctx.fillStyle = f.bot.stunSec > 0.05 ? '#e879f9' : '#f8fafc';
        ctx.fillText(statusPrefix + f.label, pt.x, by - 5);

        // Полоска здоровья прямо над 3D-роботом
        var hpRatio = Math.max(0, Math.min(1, f.bot.hp / Math.max(1, f.bot.maxHp)));
        ctx.fillStyle = '#1e293b';
        ctx.fillRect(bx, by + 1, bw, 6);
        ctx.fillStyle = f.color;
        ctx.fillRect(bx, by + 1, bw * hpRatio, 6);

        // Тонкая голубая полоска щита
        if (f.bot.shield > 1 && f.bot.maxShield > 0) {
          var shRatio = Math.max(0, Math.min(1, f.bot.shield / f.bot.maxShield));
          ctx.fillStyle = '#22d3ee';
          ctx.fillRect(bx, by + 8, bw * shRatio, 3);
        }
      }
    }

    // Плавающие цифры урона и яркие боевые возгласы («БРОНЯ СБИТА!», «СБРОС В ПРОПАСТЬ!», «-34»)
    for (var pIdx = app.floatingPops.length - 1; pIdx >= 0; pIdx--) {
      var pop = app.floatingPops[pIdx];
      pop.age += dt;
      if (pop.age >= pop.ttl) {
        app.floatingPops.splice(pIdx, 1);
        continue;
      }
      var scr = app.stage3d.projectWorldToScreen(pop.x, 1.9 + pop.age * 1.9, pop.z, app.hudW, app.hudH);
      if (!scr) continue;
      var alpha = Math.max(0, Math.min(1, 1 - pop.age / pop.ttl));
      ctx.globalAlpha = alpha;
      ctx.font = pop.big ? '900 16px system-ui, sans-serif' : '800 13px system-ui, sans-serif';
      ctx.strokeStyle = 'rgba(0, 0, 0, 0.85)';
      ctx.lineWidth = 3;
      ctx.strokeText(pop.text, scr.x, scr.y);
      ctx.fillStyle = pop.color || '#fde047';
      ctx.fillText(pop.text, scr.x, scr.y);
      ctx.globalAlpha = 1;
    }

    // Кинематографичная плашка «НОКАУТ!» во время слоу-мо добивания
    if (app.koSlowMoTimer > 0) {
      ctx.font = '900 28px system-ui, sans-serif';
      ctx.textAlign = 'center';
      ctx.strokeStyle = 'rgba(0, 0, 0, 0.85)';
      ctx.lineWidth = 5;
      ctx.strokeText('💥 НОКАУТ!', app.hudW * 0.5, app.hudH * 0.28);
      ctx.fillStyle = '#fde047';
      ctx.fillText('💥 НОКАУТ!', app.hudW * 0.5, app.hudH * 0.28);
    }
  }

  function pushHudPops(events) {
    if (!events || !events.pops) return;
    for (var i = 0; i < events.pops.length; i++) {
      var p = events.pops[i];
      var isBig = p.text && p.text.charAt(0) !== '-' && p.text.charAt(0) !== '+';
      if (app.floatingPops.length < 26) {
        var jx = app.uiRng ? (app.uiRng.next() - 0.5) * 0.5 : 0;
        var jz = app.uiRng ? (app.uiRng.next() - 0.5) * 0.5 : 0;
        app.floatingPops.push({
          x: p.x + jx,
          z: p.z + jz,
          text: p.text,
          color: p.color || '#fde047',
          big: isBig,
          age: 0,
          ttl: isBig ? 1.35 : 0.85
        });
      }
    }
  }

  function readManualInput() {
    var up = app.keys.KeyW || app.keys.ArrowUp || app.holds.up ? 1 : 0;
    var dn = app.keys.KeyS || app.keys.ArrowDown || app.holds.down ? 1 : 0;
    var lf = app.keys.KeyA || app.keys.ArrowLeft || app.holds.left ? 1 : 0;
    var rt = app.keys.KeyD || app.keys.ArrowRight || app.holds.right ? 1 : 0;
    var atk = Boolean(app.keys.Space || app.holds.attack || app.pointerAttack);
    return {
      throttle: up - dn,
      turn: rt - lf,
      strafe: (app.keys.KeyE ? 1 : 0) - (app.keys.KeyQ ? 1 : 0),
      fireMelee: atk,
      fireRanged: atk,
      useUtility: Boolean(app.keys.ShiftLeft || app.keys.ShiftRight || app.holds.utility),
      aimWorldX: app.pointerAimWorld.x,
      aimWorldZ: app.pointerAimWorld.z
    };
  }

  // ==================== ГЛАВНЫЙ ЦИКЛ КАДРОВ (С ЗАЩИТОЙ Number.isFinite И СЛОУ-МО НОКАУТА) ====================
  function frame(now) {
    global.requestAnimationFrame(frame);
    if (!Number.isFinite(now)) return;
    if (!Number.isFinite(app.lastFrameMs)) app.lastFrameMs = now;
    var dt = Math.min(0.05, Math.max(0.001, (now - app.lastFrameMs) / 1000));
    app.lastFrameMs = now;

    if (!app.game) return;

    // Если только что случился нокаут — 1 секунду крутим драматичное 3D слоу-мо (разлёт искр / падение в лаву)!
    if (app.koSlowMoTimer > 0) {
      app.koSlowMoTimer -= dt;
      if (app.stage3d) app.stage3d.renderFrame(app.game, dt * 0.32);
      drawFloating3DHud(dt * 0.5);
      if (app.koSlowMoTimer <= 0) {
        onBoutFinished();
      }
      return;
    }

    var prevStatus = app.game.campaign.status;
    var steps = (prevStatus === 'fighting' && app.simSpeed === 2) ? 2 : 1;

    for (var s = 0; s < steps; s++) {
      var res = app.game.step(dt, readManualInput());
      if (res && res.events) {
        if (app.stage3d) app.stage3d.pushEvents(res.events, app.game.getActiveBout());
        pushHudPops(res.events);
        if (res.events.sfx && res.events.sfx.length > 0 && (prevStatus === 'fighting' || s === 0)) {
          playSfx(res.events.sfx[0]);
        }
      }
      if (prevStatus === 'fighting' && app.game.campaign.status !== 'fighting') {
        updateCombatHud(app.game.getActiveBout());
        playSfx('explosion');
        app.koSlowMoTimer = 1.02;
        break;
      }
    }

    var bout = app.game.getActiveBout();
    if (bout && !bout.isShowMatch && app.game.campaign.status === 'fighting') {
      updateCombatHud(bout);
    }

    if (app.stage3d) {
      app.stage3d.renderFrame(app.game, dt);
    }
    drawFloating3DHud(dt);

    var ropeDrawer = byId('drawer-ropes');
    if (app.ropeUI && ropeDrawer && !ropeDrawer.hasAttribute('hidden')) {
      var botForRopes = bout && bout.botA;
      app.ropeUI.render(
        (botForRopes && botForRopes.activeNodeIds) || [],
        (botForRopes && botForRopes.activeRopeIds) || []
      );
    }
  }

  // ==================== ЕДИНОЕ ДЕЛЕГИРОВАНИЕ СОБЫТИЙ ====================
  function bindEvents() {
    var canvas = byId('scene3d');

    global.addEventListener('resize', resizeCanvases);

    global.addEventListener('keydown', function (e) {
      if (e.target && (e.target.tagName === 'INPUT' || e.target.tagName === 'SELECT')) return;
      app.keys[e.code] = true;
      if (e.code === 'Space') e.preventDefault();
      if (e.code === 'KeyC' && app.stage3d) {
        var m = app.stage3d.cycleCameraMode();
        var names = { broadcast: 'Арена', chase: 'Сзади', top: 'Сверху' };
        byId('btn-cam').textContent = '🎥 ' + (names[m] || 'Арена');
      } else if (e.code === 'KeyM') {
        byId('btn-sound').click();
      }
    });

    global.addEventListener('keyup', function (e) {
      app.keys[e.code] = false;
    });

    if (canvas) {
      canvas.addEventListener('pointermove', function (e) {
        if (!app.stage3d) return;
        var pt = app.stage3d.screenToArenaGround(e.clientX, e.clientY);
        if (pt) app.pointerAimWorld = pt;
      });
      canvas.addEventListener('pointerdown', function (e) {
        if (app.game && app.game.campaign.status === 'fighting' && app.game.campaign.controlMode === 'manual') {
          app.pointerAttack = true;
          var pt = app.stage3d ? app.stage3d.screenToArenaGround(e.clientX, e.clientY) : null;
          if (pt) app.pointerAimWorld = pt;
        }
      });
    }
    global.addEventListener('pointerup', function () {
      app.pointerAttack = false;
    });

    // Сенсорные кнопки удержания
    var clearHolds = function () {
      app.holds.up = false; app.holds.down = false; app.holds.left = false; app.holds.right = false;
      app.holds.attack = false; app.holds.utility = false;
    };
    document.addEventListener('touchstart', function (ev) {
      var hb = ev.target && ev.target.closest ? ev.target.closest('[data-hold]') : null;
      if (!hb) return;
      ev.preventDefault();
      ensureAudio();
      app.holds[hb.getAttribute('data-hold')] = true;
    }, { passive: false });
    document.addEventListener('touchend', clearHolds);
    document.addEventListener('touchcancel', clearHolds);

    // Делегирование всех кликов интерфейса
    document.addEventListener('click', function (ev) {
      var t = ev.target && ev.target.closest ? ev.target : null;
      if (!t || !app.game) return;

      // 1. Выбор готового 3D-бота в 1 клик!
      var botCard = t.closest('[data-pick-bot]');
      if (botCard) {
        ensureAudio();
        var bpId = botCard.getAttribute('data-pick-bot');
        var res = app.game.applyBlueprint(bpId);
        if (res.ok) {
          playSfx(res.blueprint.loadout.melee || 'hammer');
          returnToLobby(false);
          if (app.stage3d && typeof app.stage3d.triggerDemoAttack === 'function') {
            app.stage3d.triggerDemoAttack();
          }
          saveProgress();
          showToast('Готовый 3D-бот выбран: ' + res.blueprint.ru);
        }
        return;
      }

      // 2. Переключатель [Сам / ИИ бота / Верёвочки]
      var modeBtn = t.closest('[data-mode]');
      if (modeBtn) {
        var m = modeBtn.getAttribute('data-mode');
        setControlMode(m);
        if (m === 'ropes' && app.game.campaign.status !== 'fighting') {
          setHidden('drawer-ropes', false);
        }
        return;
      }

      // 3. Смена детали в простом конструкторе (сразу перестраивает 3D-робота!)
      var partBtn = t.closest('[data-part]');
      if (partBtn) {
        var slot = partBtn.getAttribute('data-slot');
        var partId = partBtn.getAttribute('data-part');
        app.game.setPart(slot, partId);
        app.game.campaign.activeBlueprint = 'custom';
        playSfx(slot === 'melee' ? partId : 'shot');
        renderPartsDrawer();
        renderReadyBotsStrip();
        returnToLobby(false);
        if (app.stage3d && typeof app.stage3d.triggerDemoAttack === 'function') {
          app.stage3d.triggerDemoAttack();
        }
        setHidden('drawer-parts', false);
        saveProgress();
        return;
      }

      // 4. Смена цвета брони 3D-робота
      var paintBtn = t.closest('[data-paint]');
      if (paintBtn) {
        app.game.campaign.paint = paintBtn.getAttribute('data-paint');
        playSfx('shot');
        renderPartsDrawer();
        returnToLobby(false);
        setHidden('drawer-parts', false);
        saveProgress();
        return;
      }

      // 5. Выбор доктрины ИИ в Школе ИИ
      var aiStyleBtn = t.closest('[data-ai-style]');
      if (aiStyleBtn) {
        var stKey = aiStyleBtn.getAttribute('data-ai-style');
        if (AI_DOCTRINES[stKey]) {
          app.aiDoctrine = stKey;
          app.game.playerNeural.rewardWeights = Object.assign({}, AI_DOCTRINES[stKey]);
          app.game.campaign.controlMode = 'neural';
          playSfx('shot');
          renderAiSchoolDrawer();
          syncTopAndDockUI();
          saveProgress();
        }
        return;
      }

      // 6. Быстрая дуэль против любого выбранного бота
      var duelBtn = t.closest('[data-duel-bot]');
      if (duelBtn) {
        beginPlayerFight(duelBtn.getAttribute('data-duel-bot'), null, false);
        return;
      }

      // 7. Готовые схемы верёвочек в 1 клик
      var presetBtn = t.closest('[data-rope-preset]');
      if (presetBtn) {
        var pid = presetBtn.getAttribute('data-rope-preset');
        app.game.campaign.ropeBoard = global.BGBrain.createDefaultRopeBoard(pid);
        app.game.campaign.controlMode = 'ropes';
        syncTopAndDockUI();
        saveProgress();
        showToast('Схема верёвочек подключена!');
        return;
      }

      // 8. Кнопки закрытия всплывающих окон
      var closeBtn = t.closest('[data-close]');
      if (closeBtn) {
        setHidden(closeBtn.getAttribute('data-close'), true);
      }
    });

    // Главные именованные кнопки
    byId('btn-fight-main').addEventListener('click', function () {
      beginPlayerFight(null, null, false);
    });

    byId('btn-rumble4').addEventListener('click', function () {
      beginPlayerFight(null, null, true);
    });

    byId('btn-rematch-rumble').addEventListener('click', function () {
      beginPlayerFight(null, null, true);
    });

    byId('btn-next-fight').addEventListener('click', function () {
      beginPlayerFight(null, null, false);
    });

    byId('btn-endless-mode').addEventListener('click', function () {
      app.game.enterEndlessColosseum();
      closeAllDrawers();
      setHidden('lobby-dock', true);
      setHidden('combat-hud', false);
    });

    byId('btn-back-lobby').addEventListener('click', function () {
      returnToLobby(true);
    });

    byId('btn-stop-fight').addEventListener('click', function () {
      returnToLobby(false);
    });

    byId('btn-showmatch').addEventListener('click', function () {
      returnToLobby(true);
      showToast('🍿 Запущен живой 3D шоу-бой готовых ботов!');
    });

    byId('btn-demo-strike').addEventListener('click', function () {
      ensureAudio();
      returnToLobby(false);
      if (app.stage3d && typeof app.stage3d.triggerDemoAttack === 'function') {
        app.stage3d.triggerDemoAttack();
      }
      playSfx(app.game.campaign.loadout.melee || 'hammer');
    });

    byId('btn-toggle-dock').addEventListener('click', function () {
      app.dockCollapsed = !app.dockCollapsed;
      var dock = byId('lobby-dock');
      if (dock && dock.classList) {
        if (app.dockCollapsed) dock.classList.add('collapsed');
        else dock.classList.remove('collapsed');
      }
      setHidden('dock-body', app.dockCollapsed);
      byId('btn-toggle-dock').textContent = app.dockCollapsed ? '▴ Развернуть ботов' : '▾ Свернуть';
    });

    byId('btn-cam').addEventListener('click', function () {
      if (!app.stage3d) return;
      var m = app.stage3d.cycleCameraMode();
      var names = { broadcast: 'Арена', chase: 'Сзади', top: 'Сверху' };
      byId('btn-cam').textContent = '🎥 ' + (names[m] || 'Арена');
    });

    byId('btn-speed').addEventListener('click', function () {
      app.simSpeed = app.simSpeed === 1 ? 2 : 1;
      byId('btn-speed').textContent = '⏩ ' + app.simSpeed + '×';
    });

    byId('btn-sound').addEventListener('click', function () {
      app.soundEnabled = !app.soundEnabled;
      byId('btn-sound').textContent = app.soundEnabled ? '🔊' : '🔇';
    });

    byId('btn-open-parts').addEventListener('click', function () {
      returnToLobby(false);
      renderPartsDrawer();
      setHidden('drawer-parts', false);
    });

    byId('btn-open-ropes').addEventListener('click', function () {
      app.game.campaign.controlMode = 'ropes';
      syncTopAndDockUI();
      setHidden('drawer-ropes', false);
    });

    byId('btn-open-ai').addEventListener('click', function () {
      app.game.campaign.controlMode = 'neural';
      syncTopAndDockUI();
      renderAiSchoolDrawer();
      setHidden('drawer-ai', false);
    });

    byId('btn-open-duel').addEventListener('click', function () {
      renderDuelOpponents();
      setHidden('drawer-duel', false);
    });

    byId('btn-quick-ai').addEventListener('click', function () {
      ensureAudio();
      app.game.playerNeural.rewardWeights = Object.assign({}, AI_DOCTRINES[app.aiDoctrine] || AI_DOCTRINES.brawler);
      var out = app.game.trainEvolutionBurst(15);
      playSfx('victory');
      renderAiSchoolDrawer();
      syncTopAndDockUI();
      saveProgress();
      showToast('🧠 ИИ прокачан (+15 поколений)! Сила: ' + out.winrate + '%');
    });

    byId('btn-turbo-ai').addEventListener('click', function () {
      ensureAudio();
      app.game.playerNeural.rewardWeights = Object.assign({}, AI_DOCTRINES[app.aiDoctrine] || AI_DOCTRINES.brawler);
      var out = app.game.trainEvolutionBurst(35);
      playSfx('victory');
      renderAiSchoolDrawer();
      syncTopAndDockUI();
      saveProgress();
      showToast('🔥 Турбо-лагерь пройден (+35 поколений)! Сила ИИ: ' + out.winrate + '%');
    });

    byId('btn-demo-ai').addEventListener('click', function () {
      ensureAudio();
      var demoLen = app.game.campaign.demoBuffer ? app.game.campaign.demoBuffer.length : 0;
      if (demoLen < 8) {
        showToast('Сначала проведи хотя бы полбоя в режиме «🕹️ Сам», чтобы ИИ записал твои приёмы!');
        return;
      }
      app.game.trainFromPlayerDemos();
      playSfx('victory');
      renderAiSchoolDrawer();
      syncTopAndDockUI();
      saveProgress();
      showToast('🕹️ Нейросеть успешно переняла твои ручные приёмы!');
    });

    byId('btn-add-card').addEventListener('click', function () {
      var type = byId('sel-new-card').value;
      var tpl = global.BGBrain.CARD_TEMPLATES[type];
      if (!tpl) return;
      var b = app.game.campaign.ropeBoard;
      b.nextId = (b.nextId || 20) + 1;
      var dx = tpl.kind === 'sensor' ? 40 : (tpl.kind === 'gate' ? 230 : 410);
      var dy = 26 + ((b.nodes.length * 48) % 250);
      b.nodes.push({ id: 'n' + b.nextId, type: type, x: dx, y: dy });
      saveProgress();
    });

    byId('btn-copy-dna').addEventListener('click', function () {
      var code = app.game.exportBotDNA();
      byId('inp-dna').value = code;
      if (global.navigator && global.navigator.clipboard) {
        global.navigator.clipboard.writeText(code).catch(function () {});
      }
      showToast('📋 Код ДНК твоего 3D-бота скопирован!');
    });

    byId('btn-fight-dna').addEventListener('click', function () {
      var raw = (byId('inp-dna').value || '').trim();
      if (!raw) return;
      beginPlayerFight(null, raw, false);
    });
  }

  // ==================== СТАРТ ИГРЫ ====================
  function boot() {
    if (!global.RatCore || !global.BGArena) return;

    app.uiRng = global.RatCore.createRng(20261130);
    app.game = global.BGArena.createBotGladiatorsGame({ seed: 20261129 });
    var hadSave = loadProgress();
    if (!hadSave) {
      app.game.applyBlueprint('toreador');
      app.game.campaign.controlMode = 'neural';
      app.game.trainEvolutionBurst(5);
    }

    var canvas = byId('scene3d');
    if (global.BGStage3D && typeof global.BGStage3D.createBattleStage3D === 'function') {
      app.stage3d = global.BGStage3D.createBattleStage3D(canvas);
    }
    resizeCanvases();

    if (global.BGRopeUI) {
      app.ropeUI = global.BGRopeUI.createRopeBoardUI(
        byId('rope-canvas'),
        {
          getBoard: function () { return app.game.campaign.ropeBoard; },
          onChange: function () { saveProgress(); }
        }
      );
    }

    bindEvents();
    renderReadyBotsStrip();
    syncTopAndDockUI();

    // С ПЕРВОЙ ЖЕ СЕКУНДЫ запускаем на 3D-арене живой бой двух готовых 3D-ботов!
    app.game.startShowMatch(app.game.campaign.activeBlueprint || 'toreador', 'harvester');

    if (global.PlatformSDK) {
      global.PlatformSDK.init({
        onMuteChange: function (muted) { app.visibilityMuted = Boolean(muted); }
      });
    }

    global.requestAnimationFrame(frame);
  }

  if (document.readyState === 'loading') {
    document.addEventListener('DOMContentLoaded', boot);
  } else {
    boot();
  }
})(typeof window !== 'undefined' ? window : globalThis);
