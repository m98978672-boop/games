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
    paused: false,
    qualityMode: 'auto',
    soundEnabled: true,
    visibilityMuted: false,
    tabHidden: false,
    dockCollapsed: false,
    aiDoctrine: 'brawler',
    customSlots: [null, null, null],
    lastFightSpec: { duelBotId: null, dnaStr: null, isRumble4: false, rosterIdxBefore: 0 },
    koSlowMoTimer: 0,
    floatingPops: [],
    hudCache: {},
    hud2dCtx: null,
    hud2dHadContent: true,
    hudW: 960,
    hudH: 540,
    audioCtx: null,
    keys: {},
    holds: { up: false, down: false, left: false, right: false, attack: false, utility: false },
    stick: { active: false, pointerId: null, x: 0, y: 0 },
    pointerAttack: false,
    pointerUtilityPulse: 0,
    mouseAimFreshSec: 0,
    pointerAimWorld: { x: 0, z: 5 },
    uiScale: 1,
    insetsDirty: true,
    lastSafeTop: -1,
    lastSafeBottom: -1,
    lastFrameMs: NaN,
    toastTimer: null,
    // ===== СОЧНОСТЬ БОЯ: хит-стоп, комбо, виньетка, лента убийств =====
    hitStopTimer: 0,
    damageFlash: 0,
    killFeed: [],
    maxComboShown: 0
  };

  function byId(id) {
    return typeof document !== 'undefined' ? document.getElementById(id) : null;
  }

  function setTextIfChanged(id, val) {
    var str = String(val);
    if (app.hudCache['t_' + id] === str) return;
    app.hudCache['t_' + id] = str;
    var el = byId(id);
    if (el) el.textContent = str;
  }

  function setWidthIfChanged(id, pctStr) {
    if (app.hudCache['w_' + id] === pctStr) return;
    app.hudCache['w_' + id] = pctStr;
    var el = byId(id);
    if (el && el.style) el.style.width = pctStr;
  }

  function setHidden(id, hide) {
    var el = byId(id);
    if (!el) return;
    var already = el.hasAttribute('hidden');
    if (Boolean(hide) === already) return;
    if (hide) el.setAttribute('hidden', '');
    else el.removeAttribute('hidden');
    app.insetsDirty = true;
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

  function ensureNoiseBuffer(ctx) {
    if (app.noiseBuf) return app.noiseBuf;
    try {
      var len = Math.floor(ctx.sampleRate * 0.45);
      var buf = ctx.createBuffer(1, len, ctx.sampleRate);
      var data = buf.getChannelData(0);
      for (var i = 0; i < len; i++) {
        var rv = app.uiRng ? app.uiRng.next() : ((i * 16807) % 2147483647) / 2147483647;
        data[i] = rv * 2 - 1;
      }
      app.noiseBuf = buf;
      return buf;
    } catch (e) { return null; }
  }

  function playNoiseBurst(ctx, now, dur, freq, gainVal) {
    var nBuf = ensureNoiseBuffer(ctx);
    if (!nBuf || typeof ctx.createBufferSource !== 'function') return;
    try {
      var src = ctx.createBufferSource();
      src.buffer = nBuf;
      var flt = ctx.createBiquadFilter();
      flt.type = 'bandpass';
      flt.frequency.setValueAtTime(freq, now);
      var ng = ctx.createGain();
      ng.gain.setValueAtTime(gainVal, now);
      ng.gain.exponentialRampToValueAtTime(0.001, now + dur);
      src.connect(flt);
      flt.connect(ng);
      ng.connect(ctx.destination);
      src.start(now);
      src.stop(now + dur + 0.01);
    } catch (e) { void e; }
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
      osc.frequency.setValueAtTime(220, now);
      osc.frequency.linearRampToValueAtTime(460, now + 0.09);
      gain.gain.setValueAtTime(0.05, now);
      gain.gain.exponentialRampToValueAtTime(0.001, now + 0.10);
      osc.start(now); osc.stop(now + 0.10);
      playNoiseBurst(ctx, now, 0.08, 1800, 0.05);
    } else if (kind === 'railgun' || kind === 'emp') {
      osc.type = kind === 'emp' ? 'square' : 'sawtooth';
      osc.frequency.setValueAtTime(960, now);
      osc.frequency.exponentialRampToValueAtTime(95, now + 0.24);
      gain.gain.setValueAtTime(0.095, now);
      gain.gain.exponentialRampToValueAtTime(0.001, now + 0.25);
      osc.start(now); osc.stop(now + 0.25);
      playNoiseBurst(ctx, now, 0.16, 2400, 0.08);
    } else if (kind === 'explosion') {
      osc.type = 'sawtooth';
      osc.frequency.setValueAtTime(135, now);
      osc.frequency.exponentialRampToValueAtTime(26, now + 0.44);
      gain.gain.setValueAtTime(0.17, now);
      gain.gain.exponentialRampToValueAtTime(0.001, now + 0.46);
      osc.start(now); osc.stop(now + 0.47);
      playNoiseBurst(ctx, now, 0.40, 380, 0.18);
    } else if (kind === 'hammer' || kind === 'flipper' || kind === 'clash') {
      osc.type = 'triangle';
      osc.frequency.setValueAtTime(175, now);
      osc.frequency.exponentialRampToValueAtTime(34, now + 0.22);
      gain.gain.setValueAtTime(0.14, now);
      gain.gain.exponentialRampToValueAtTime(0.001, now + 0.23);
      osc.start(now); osc.stop(now + 0.23);
      playNoiseBurst(ctx, now, 0.14, 750, 0.12);
    } else if (kind === 'dash' || kind === 'overdrive' || kind === 'harpoon') {
      osc.type = 'sawtooth';
      osc.frequency.setValueAtTime(260, now);
      osc.frequency.exponentialRampToValueAtTime(640, now + 0.15);
      gain.gain.setValueAtTime(0.075, now);
      gain.gain.exponentialRampToValueAtTime(0.001, now + 0.17);
      osc.start(now); osc.stop(now + 0.17);
      playNoiseBurst(ctx, now, 0.15, 1100, 0.07);
    } else if (kind === 'repair') {
      osc.type = 'sine';
      osc.frequency.setValueAtTime(520, now);
      osc.frequency.linearRampToValueAtTime(880, now + 0.22);
      gain.gain.setValueAtTime(0.08, now);
      gain.gain.exponentialRampToValueAtTime(0.001, now + 0.24);
      osc.start(now); osc.stop(now + 0.24);
    } else if (kind === 'victory') {
      osc.type = 'triangle';
      osc.frequency.setValueAtTime(440, now);
      osc.frequency.setValueAtTime(554.37, now + 0.11);
      osc.frequency.setValueAtTime(659.25, now + 0.22);
      osc.frequency.setValueAtTime(880, now + 0.34);
      gain.gain.setValueAtTime(0.12, now);
      gain.gain.exponentialRampToValueAtTime(0.001, now + 0.62);
      osc.start(now); osc.stop(now + 0.64);
    } else {
      osc.type = 'sine';
      osc.frequency.setValueAtTime(480, now);
      osc.frequency.exponentialRampToValueAtTime(210, now + 0.10);
      gain.gain.setValueAtTime(0.065, now);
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
        qualityMode: app.qualityMode,
        customSlots: app.customSlots,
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
      if (s.qualityMode) app.qualityMode = s.qualityMode;
      if (Array.isArray(s.customSlots) && s.customSlots.length === 3) app.customSlots = s.customSlots;
      if (s.neural) app.game.playerNeural.deserialize(s.neural);
      return true;
    } catch (e) { return false; }
  }

  // ==================== ОТРИСОВКА ГОТОВЫХ БОТОВ И ОКОН ====================
  function renderReadyBotsStrip() {
    var strip = byId('ready-bots-strip');
    if (!strip || !app.game) return;
    var isEn = global.BG_I18N && global.BG_I18N.getLang() === 'en';
    var bps = global.BGParts.PRESET_BLUEPRINTS;
    var cur = app.game.campaign.activeBlueprint;
    var html = '';
    for (var i = 0; i < bps.length; i++) {
      var bp = bps[i];
      var isAct = bp.id === cur;
      var goHint = isAct
        ? ('<div class="bg-bot-go-tag">' + (isEn ? '⚔️ Tap again — FIGHT!' : '⚔️ Ещё клик — сразу В БОЙ!') + '</div>')
        : '';
      html += '<button type="button" class="bg-bot-card' + (isAct ? ' active' : '') + '" data-pick-bot="' + bp.id + '">' +
        '<div class="bg-bot-card-top">' +
          '<span>' + (isEn ? bp.en : bp.ru) + '</span>' +
          '<span class="bg-bot-dot" style="background:' + bp.paint + '"></span>' +
        '</div>' +
        '<div class="bg-bot-card-role">' + (isEn ? bp.roleEn : bp.roleRu) + '</div>' +
        goHint +
      '</button>';
    }
    strip.innerHTML = html;
  }

  function renderPartsDrawer() {
    var container = byId('parts-grid-simple');
    if (!container || !app.game) return;

    // 1. Живая сводка ТТХ текущей сборки + имя бота
    var st = global.BGParts.computeRobotStats(app.game.campaign.loadout);
    var statsBar = byId('parts-stats-bar');
    if (statsBar) {
      statsBar.innerHTML =
        '<div class="bg-stat-chip">🛡️ Прочность:<b>' + Math.round(st.maxHp) + ' HP</b></div>' +
        '<div class="bg-stat-chip">💠 Энергощит:<b>' + Math.round(st.maxShield) + '</b></div>' +
        '<div class="bg-stat-chip">💨 Скорость:<b>' + st.topSpeed.toFixed(1) + ' м/с</b></div>' +
        '<div class="bg-stat-chip">🪚 Вблизи:<b>' + st.melee.damage + ' ур.</b></div>' +
        '<div class="bg-stat-chip">🔫 Турель:<b>' + st.ranged.damage + ' ур.</b></div>' +
        '<div class="bg-stat-chip">⚡ Реактор:<b>' + st.powerUsed + '/' + st.maxPower + ' МВт</b></div>';
    }
    var nameInp = byId('inp-bot-name');
    if (nameInp && document.activeElement !== nameInp) {
      nameInp.value = app.game.campaign.botName || 'БУЛЬДОЗЕР';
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

    // 3. Все 6 настоящих модульных слотов робота (включая Спецмодуль и Сенсоры ИИ — каждый виден в 3D!)
    var rows = [
      { slot: 'chassis', title: '1. Ходовая часть (колёса / гусеницы / паучьи лапы / магнитный ховер)' },
      { slot: 'melee',   title: '2. Носовое оружие ближнего боя (пила / пневмо-клин / сейсмо-молот / гарпун)' },
      { slot: 'ranged',  title: '3. Поворотная башня дальнего боя (картечь / плазма / рельсотрон / ЭМИ)' },
      { slot: 'armor',   title: '4. Навесная броня и купольный энергощит' },
      { slot: 'utility', title: '5. Спецприём [Shift / СПЕЦ] (реактивный рывок / мина / нано-дрон / форсаж)' },
      { slot: 'sensor',  title: '6. Сенсоры ИИ и наведение (лидар 360° / баллистический визор / сканер обрыва)' }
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

  function isTouchViewport() {
    var hasTouch = ('ontouchstart' in global) || Boolean(global.navigator && global.navigator.maxTouchPoints > 0);
    var w = global.innerWidth || 960;
    var h = global.innerHeight || 540;
    return hasTouch && (w <= 1024 || h <= 600);
  }

  function syncSafeCameraInsets() {
    if (!app.insetsDirty) return;
    app.insetsDirty = false;
    if (!app.stage3d || typeof app.stage3d.setSafeInsets !== 'function') return;
    var topEl = typeof document !== 'undefined' && document.querySelector ? document.querySelector('.bg-topbar') : null;
    var topPx = topEl && topEl.getBoundingClientRect ? Math.max(0, topEl.getBoundingClientRect().height) : 48;
    var combatHud = byId('combat-hud');
    if (combatHud && !combatHud.hasAttribute('hidden') && combatHud.getBoundingClientRect) {
      topPx = Math.max(topPx, combatHud.getBoundingClientRect().bottom);
    }

    var bottomPx = 12;
    var dock = byId('lobby-dock');
    var abil = byId('combat-ability-bar');
    var touch = byId('touch-controls');
    if (dock && !dock.hasAttribute('hidden') && dock.getBoundingClientRect) {
      var dr = dock.getBoundingClientRect();
      bottomPx = Math.max(bottomPx, (app.hudH || 540) - dr.top);
    } else if (abil && !abil.hasAttribute('hidden') && abil.getBoundingClientRect) {
      var ar = abil.getBoundingClientRect();
      bottomPx = Math.max(bottomPx, (app.hudH || 540) - ar.top);
    } else if (touch && !touch.hasAttribute('hidden')) {
      bottomPx = Math.max(bottomPx, 110);
    }

    if (Math.abs(topPx - app.lastSafeTop) > 2 || Math.abs(bottomPx - app.lastSafeBottom) > 2) {
      app.lastSafeTop = topPx;
      app.lastSafeBottom = bottomPx;
      app.stage3d.setSafeInsets(topPx, bottomPx);
    }
  }

  function setControlMode(mode) {
    if (!app.game) return;
    app.game.campaign.controlMode = mode;
    syncTopAndDockUI();
    saveProgress();

    var bout = app.game.getActiveBout();
    var isPlayerBout = Boolean(bout && !bout.isShowMatch && app.game.campaign.status === 'fighting');
    var isTouch = isTouchViewport();
    var manualActive = Boolean(isPlayerBout && mode === 'manual');

    setHidden('manual-hint', !(manualActive && !isTouch));
    setHidden('combat-ability-bar', !(manualActive && !isTouch));
    setHidden('touch-controls', !(manualActive && isTouch));

    var sceneCanvas = byId('scene3d');
    if (sceneCanvas && sceneCanvas.classList) {
      if (manualActive) sceneCanvas.classList.add('manual-aim');
      else sceneCanvas.classList.remove('manual-aim');
    }
    if (app.stage3d && typeof app.stage3d.setManualCombatMouse === 'function') {
      app.stage3d.setManualCombatMouse(manualActive);
    }
    syncSafeCameraInsets();
  }

  function renderLadderDrawer() {
    var listEl = byId('ladder-leagues-list');
    var sumEl = byId('ladder-summary-bar');
    if (!listEl || !app.game) return;
    var sum = app.game.getSummary();
    if (sumEl) {
      sumEl.innerHTML =
        '<div class="bg-stat-chip">🏅 Титул:<b>' + (sum.rank && sum.rank.ru ? sum.rank.ru : 'Гладиатор') + '</b></div>' +
        '<div class="bg-stat-chip">⚔️ Побед всего:<b>' + sum.winsTotal + '</b></div>' +
        '<div class="bg-stat-chip">🌋 Сбросов в лаву:<b>' + sum.ringOutsTotal + '</b></div>' +
        '<div class="bg-stat-chip">👑 Финал Колизея:<b>' + (app.game.campaign.finalDone ? 'ПРОЙДЕН!' : (app.game.campaign.rosterIndex + '/15')) + '</b></div>';
    }

    var roster = global.BGArena.TOURNAMENT_ROSTER || [];
    var arenas = global.BGArena.ARENAS || [];
    var curIdx = app.game.campaign.rosterIndex;
    var finalDone = app.game.campaign.finalDone;
    var html = '';

    for (var lg = 1; lg <= 5; lg++) {
      var ar = arenas[lg - 1];
      html += '<div><div class="bg-part-row-title">' + (ar ? ar.ru : ('Лига ' + lg)) + '</div><div class="bg-part-cards">';
      for (var i = 0; i < roster.length; i++) {
        if (roster[i].league !== lg) continue;
        var r = roster[i];
        var beaten = finalDone || i < curIdx;
        var isCurrent = !finalDone && i === curIdx;
        var badge = beaten ? '✅ Повержен' : (isCurrent ? '⚔️ НАЖМИ — В БОЙ!' : '🔒 Впереди');
        html += '<button type="button" class="bg-part-item' + (isCurrent ? ' selected' : '') + '" ' +
          (isCurrent ? 'data-start-ladder="1"' : '') + '>' +
          '<b>' + (beaten ? '✅ ' : (isCurrent ? '⚔️ ' : '')) + r.ru + '</b>' +
          '<span>' + badge + ' · Сила ИИ ' + Math.round(r.skill * 100) + '%</span>' +
        '</button>';
      }
      html += '</div></div>';
    }
    listEl.innerHTML = html;
  }

  function downloadBotCardPng() {
    if (!app.game || typeof document === 'undefined') return;
    var cnv = document.createElement('canvas');
    cnv.width = 1200;
    cnv.height = 630;
    var ctx = cnv.getContext('2d');
    if (!ctx) return;

    var sum = app.game.getSummary();
    var c = app.game.campaign;
    var st = global.BGParts.computeRobotStats(c.loadout);

    var g = ctx.createLinearGradient(0, 0, 1200, 630);
    g.addColorStop(0, '#070d19');
    g.addColorStop(0.55, '#111c35');
    g.addColorStop(1, '#1e1b4b');
    ctx.fillStyle = g;
    ctx.fillRect(0, 0, 1200, 630);

    ctx.strokeStyle = c.paint || '#f59e0b';
    ctx.lineWidth = 8;
    ctx.strokeRect(22, 22, 1156, 586);

    ctx.fillStyle = '#fde047';
    ctx.font = '900 24px system-ui, sans-serif';
    ctx.fillText('⚔️ ГЛАДИАТОРЫ 3D · КАРТОЧКА БОЕВОГО РОБОТА', 58, 78);

    ctx.fillStyle = '#ffffff';
    ctx.font = '900 64px system-ui, sans-serif';
    ctx.fillText(c.botName || 'БУЛЬДОЗЕР', 58, 158);

    ctx.fillStyle = c.paint || '#38bdf8';
    ctx.font = '800 28px system-ui, sans-serif';
    ctx.fillText((sum.rank && sum.rank.ru ? sum.rank.ru : 'Чемпион Арены') + ' · Побед: ' + sum.winsTotal + ' · Сбросов в лаву: ' + sum.ringOutsTotal, 58, 208);

    var slots = ['chassis', 'melee', 'ranged', 'armor', 'utility', 'sensor'];
    ctx.font = '700 23px system-ui, sans-serif';
    for (var i = 0; i < slots.length; i++) {
      var sl = slots[i];
      var part = global.BGParts.PARTS[sl] && global.BGParts.PARTS[sl][c.loadout[sl]];
      var colX = i < 3 ? 58 : 620;
      var rowY = 278 + (i % 3) * 56;
      ctx.fillStyle = '#94a3b8';
      ctx.fillText((i + 1) + '.', colX, rowY);
      ctx.fillStyle = '#f8fafc';
      ctx.fillText(part ? (part.icon + ' ' + part.ru) : c.loadout[sl], colX + 34, rowY);
    }

    ctx.fillStyle = '#38bdf8';
    ctx.font = '800 25px system-ui, sans-serif';
    ctx.fillText(
      '🛡️ ' + Math.round(st.maxHp) + ' HP   💠 Щит ' + Math.round(st.maxShield) +
      '   💨 ' + st.topSpeed.toFixed(1) + ' м/с   🧠 Сила ИИ: ' + sum.winrate + '% (Поколение ' + sum.generation + ')',
      58, 488
    );

    var dna = app.game.exportBotDNA();
    ctx.fillStyle = '#cbd5e1';
    ctx.font = '600 17px monospace';
    ctx.fillText('ДНК: ' + dna.slice(0, 82) + (dna.length > 82 ? '...' : ''), 58, 552);

    try {
      var url = cnv.toDataURL('image/png');
      var a = document.createElement('a');
      a.href = url;
      a.download = 'gladiator-3d-' + (c.botName || 'bot').toLowerCase() + '.png';
      document.body.appendChild(a);
      a.click();
      document.body.removeChild(a);
      showToast('📸 Карточка твоего 3D-бота сохранена (.png)!');
    } catch (e) { void e; }
  }

  function applyLanguageUI() {
    var lang = global.BG_I18N ? global.BG_I18N.getLang() : 'ru';
    var isEn = lang === 'en';
    var langBtn = byId('btn-lang');
    if (langBtn) langBtn.textContent = isEn ? '🌐 EN' : '🌐 RU';
    var titleEl = document.querySelector('.bg-title');
    if (titleEl) titleEl.textContent = isEn ? 'BOT GLADIATORS 3D' : 'ГЛАДИАТОРЫ 3D';
    var dockLbl = document.querySelector('.bg-dock-label');
    if (dockLbl) {
      dockLbl.textContent = isEn
        ? '🤖 PICK A READY-MADE 3D BOT (ALL UNLOCKED & AI-TRAINED):'
        : '🤖 ВЫБЕРИ ГОТОВОГО 3D-БОТА (ВСЕ ОТКРЫТЫ И ОБУЧЕНЫ):';
    }
    var rumbleBtn = byId('btn-rumble4');
    if (rumbleBtn) rumbleBtn.textContent = isEn ? '🔥 4-Bot Rumble' : '🔥 Свалка 4 ботов';
    var statLabels = document.querySelectorAll('[data-stat-label]');
    var statWords = isEn
      ? { damage: 'DAMAGE', hits: 'HITS', combo: 'BEST COMBO', crits: 'CRITS', time: 'FIGHT TIME' }
      : { damage: 'УРОН', hits: 'ПОПАДАНИЯ', combo: 'ЛУЧШЕЕ КОМБО', crits: 'КРИТЫ', time: 'ВРЕМЯ БОЯ' };
    for (var sl = 0; sl < statLabels.length; sl++) {
      var statKey = statLabels[sl].getAttribute('data-stat-label');
      if (statWords[statKey]) statLabels[sl].textContent = statWords[statKey];
    }
    var resultStats = byId('res-stats');
    if (resultStats) resultStats.setAttribute('aria-label', isEn ? 'Fight statistics' : 'Статистика боя');
    var feed = byId('kill-feed');
    if (feed) feed.setAttribute('aria-label', isEn ? 'Fight event feed' : 'Лента событий боя');
    renderReadyBotsStrip();
    syncTopAndDockUI();
  }

  function closeAllDrawers() {
    setHidden('drawer-parts', true);
    setHidden('drawer-ropes', true);
    setHidden('drawer-ai', true);
    setHidden('drawer-duel', true);
    setHidden('drawer-ladder', true);
    setHidden('modal-result', true);
  }

  // ==================== ЗАПУСК БОЯ (1×1, ДНК ИЛИ СВАЛКА 4 БОТОВ) ====================
  function beginPlayerFight(customDuelBotId, customDnaStr, isRumble4) {
    if (!app.game) return;
    ensureAudio();
    closeAllDrawers();
    app.koSlowMoTimer = 0;
    app.paused = false;
    var btnPause = byId('btn-pause');
    if (btnPause) btnPause.textContent = '⏸';
    app.floatingPops.length = 0;
    app.hudCache = {};
    app.hitStopTimer = 0;
    app.damageFlash = 0;
    app.killFeed = [];
    app.maxComboShown = 0;
    renderKillFeed();

    app.lastFightSpec = {
      duelBotId: customDuelBotId || null,
      dnaStr: customDnaStr || null,
      isRumble4: Boolean(isRumble4),
      rosterIdxBefore: app.game.campaign.rosterIndex
    };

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

    app.insetsDirty = true;
    setControlMode(app.game.campaign.controlMode);
    if (global.BGPlatform) global.BGPlatform.gameplayStart();
  }

  function returnToLobby(startBackgroundShow) {
    if (!app.game) return;
    app.koSlowMoTimer = 0;
    app.paused = false;
    app.floatingPops.length = 0;
    app.hitStopTimer = 0;
    app.damageFlash = 0;
    app.killFeed = [];
    renderKillFeed();
    closeAllDrawers();
    setHidden('combat-hud', true);
    setHidden('manual-hint', true);
    setHidden('combat-ability-bar', true);
    setHidden('touch-controls', true);
    setHidden('lobby-dock', false);
    app.pointerAttack = false;
    app.stick.active = false;
    app.stick.x = 0;
    app.stick.y = 0;
    var sceneCanvas = byId('scene3d');
    if (sceneCanvas && sceneCanvas.classList) sceneCanvas.classList.remove('manual-aim');
    if (app.stage3d) {
      if (typeof app.stage3d.setManualCombatMouse === 'function') app.stage3d.setManualCombatMouse(false);
      if (typeof app.stage3d.setAimReticle === 'function') app.stage3d.setAimReticle(0, 0, false);
    }
    app.insetsDirty = true;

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
    if (global.BGPlatform) global.BGPlatform.gameplayStop();
  }

  function updateResultStats(bout) {
    var player = bout && bout.botA;
    var damage = player && Number.isFinite(player.damageDealt) ? Math.max(0, Math.round(player.damageDealt)) : 0;
    var hits = player && Number.isFinite(player.hitsLanded) ? Math.max(0, Math.round(player.hitsLanded)) : 0;
    var combo = player && Number.isFinite(player.maxCombo) ? Math.max(player.maxCombo, app.maxComboShown || 0) : (app.maxComboShown || 0);
    var crits = player && Number.isFinite(player.crits) ? Math.max(0, Math.round(player.crits)) : 0;
    var elapsed = bout && Number.isFinite(bout.timeSec) ? Math.max(0, Math.floor(bout.timeSec)) : 0;
    var timeText = Math.floor(elapsed / 60) + ':' + String(elapsed % 60).padStart(2, '0');
    setTextIfChanged('res-stat-damage', damage.toLocaleString('ru-RU'));
    setTextIfChanged('res-stat-hits', String(hits));
    setTextIfChanged('res-stat-combo', '×' + Math.max(0, Math.round(combo)));
    setTextIfChanged('res-stat-crits', String(crits));
    setTextIfChanged('res-stat-time', timeText);
  }

  function onBoutFinished() {
    var st = app.game.campaign.status;
    var bout = app.game.getActiveBout();
    var icon = byId('res-icon');
    var title = byId('res-title');
    var desc = byId('res-desc');
    updateResultStats(bout);

    if (global.BGPlatform) global.BGPlatform.gameplayStop();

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

    addKillFeed(st === 'bout_lost' ? '💥 БОЙ ЗАВЕРШЁН' : '🏆 ПОБЕДА ЗАСЧИТАНА', st === 'bout_lost' ? '#fb7185' : '#fbbf24');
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

    setTextIfChanged('hud-p-name', '🟦 ' + app.game.campaign.botName);
    setTextIfChanged('hud-p-hp', Math.max(0, Math.ceil(p.hp)) + ' HP');
    setWidthIfChanged('bar-p-hp', Math.max(0, Math.min(100, (p.hp / p.maxHp) * 100)).toFixed(1) + '%');
    setWidthIfChanged('bar-p-shield', p.maxShield > 0 ? Math.max(0, (p.shield / p.maxShield) * 100).toFixed(1) + '%' : '0%');
    setWidthIfChanged('bar-p-heat', Math.max(0, Math.min(100, p.heat || 0)).toFixed(1) + '%');

    var modeLabel = app.game.campaign.controlMode === 'manual'
      ? '🕹️ Ты за рулём'
      : (app.game.campaign.controlMode === 'ropes' ? describeActiveRope(p) : '🤖 Умный ИИ');
    setTextIfChanged('hud-p-mode', modeLabel);

    var eTitle = bout.isRumble
      ? ('🔥 Цель: ' + (e.nameRu || 'Соперник'))
      : ('🟥 ' + bout.opponent.ru);
    setTextIfChanged('hud-e-name', eTitle);
    setTextIfChanged('hud-e-hp', Math.max(0, Math.ceil(e.hp)) + ' HP');
    setWidthIfChanged('bar-e-hp', Math.max(0, Math.min(100, (e.hp / e.maxHp) * 100)).toFixed(1) + '%');
    setWidthIfChanged('bar-e-shield', e.maxShield > 0 ? Math.max(0, (e.shield / e.maxShield) * 100).toFixed(1) + '%' : '0%');

    var timeLimit = bout.isRumble ? 55 : 48;
    setTextIfChanged('hud-arena-name', bout.arena.ru);
    setTextIfChanged('hud-timer', app.paused ? 'ПАУЗА' : (Math.max(0, Math.ceil(timeLimit - bout.timeSec)) + 'с'));

    // Живая индикация оружия и спецприёма (с таймером отката в секундах и проверкой изменений) для ПК и телефона!
    var utSlotId = p.stats && p.stats.loadout && p.stats.loadout.utility;
    var utPart = global.BGParts && global.BGParts.PARTS.utility && global.BGParts.PARTS.utility[utSlotId];
    var utIcon = utPart ? utPart.icon : '⚡';
    var utName = utPart ? utPart.ru.toUpperCase() : 'СПЕЦПРИЁМ';
    var utCd = Math.max(0, p.utilCd || 0);
    var fireCd = Math.min(Math.max(0, p.meleeCd || 0), Math.max(0, p.rangedCd || 0));

    setTextIfChanged('ico-act-util', utIcon);
    setTextIfChanged('lbl-act-util', utName);
    setTextIfChanged('cd-act-util', utCd > 0.05 ? ('Перезарядка: ' + utCd.toFixed(1) + 'с') : 'ГОТОВ · ПКМ / Shift');
    var btnUtil = byId('btn-act-util');
    var isCooling = utCd > 0.05;
    if (btnUtil && btnUtil.classList && app.hudCache.utilCooling !== isCooling) {
      app.hudCache.utilCooling = isCooling;
      if (isCooling) btnUtil.classList.add('cooling');
      else btnUtil.classList.remove('cooling');
    }

    setTextIfChanged('cd-act-fire', p.overheatedSec > 0.05
      ? ('ОХЛАЖДЕНИЕ ' + p.overheatedSec.toFixed(1) + 'с')
      : (fireCd > 0.08 ? ('Заряд: ' + fireCd.toFixed(1) + 'с') : 'ГОТОВО · ЛКМ / Пробел'));

    setTextIfChanged('touch-util-ico', utIcon);
    setTextIfChanged('touch-util-cd', utCd > 0.05 ? (utCd.toFixed(1) + 'с') : 'СПЕЦ');
  }

  function computeAutoUiScale(w, h) {
    // Автомасштаб интерфейса от компактных телефонов и ноутбуков до 2K / 4K мониторов ПК
    if (w <= 760 || h <= 540) return 1;
    var scaleW = w / 1380;
    var scaleH = h / 820;
    var raw = Math.min(scaleW, scaleH);
    return Math.max(0.86, Math.min(1.26, raw));
  }

  function resizeCanvases() {
    var w = Math.max(320, global.innerWidth || 960);
    var h = Math.max(220, global.innerHeight || 540);
    app.hudW = w;
    app.hudH = h;
    app.uiScale = computeAutoUiScale(w, h);
    if (typeof document !== 'undefined' && document.documentElement && document.documentElement.style) {
      document.documentElement.style.setProperty('--ui-scale', app.uiScale.toFixed(3));
    }
    if (app.stage3d) app.stage3d.resize(w, h);
    var hud = byId('hud2d');
    if (hud) {
      var dpr = Math.min(2, global.devicePixelRatio || 1);
      hud.width = Math.floor(w * dpr);
      hud.height = Math.floor(h * dpr);
      app.hud2dCtx = typeof hud.getContext === 'function' ? hud.getContext('2d') : null;
      app.hud2dHadContent = true;
    }
    app.insetsDirty = true;
    syncSafeCameraInsets();
  }

  function drawFloating3DHud(dt) {
    if (!app.stage3d || typeof app.stage3d.projectWorldToScreen !== 'function') return;
    if (!app.hud2dCtx) {
      var hud = byId('hud2d');
      if (!hud || typeof hud.getContext !== 'function') return;
      app.hud2dCtx = hud.getContext('2d');
    }
    var ctx = app.hud2dCtx;
    if (!ctx || typeof ctx.clearRect !== 'function' || typeof ctx.fillText !== 'function') return;

    var bout = app.game ? app.game.getActiveBout() : null;
    if (!bout && app.floatingPops.length === 0 && app.koSlowMoTimer <= 0) {
      if (app.hud2dHadContent) {
        var dpr0 = Math.min(2, global.devicePixelRatio || 1);
        if (typeof ctx.setTransform === 'function') ctx.setTransform(dpr0, 0, 0, dpr0, 0, 0);
        ctx.clearRect(0, 0, app.hudW, app.hudH);
        app.hud2dHadContent = false;
      }
      return;
    }
    app.hud2dHadContent = true;

    var dpr = Math.min(2, global.devicePixelRatio || 1);
    if (typeof ctx.setTransform === 'function') ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    ctx.clearRect(0, 0, app.hudW, app.hudH);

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
        var pt = app.stage3d.projectWorldToScreen(f.bot.x, 2.25 + (f.bot.airY || 0), f.bot.z, app.hudW, app.hudH);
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

    // ===== КОМБО-МЕТЕР: серия попаданий игрока (справа по центру) =====
    if (bout && !bout.isShowMatch && bout.botA && (bout.botA.combo || 0) >= 2 && bout.botA.hp > 0) {
      var combo = bout.botA.combo;
      var comboT = bout.botA.comboTimer || 0;
      var comboRatio = Math.max(0, Math.min(1, comboT / 2.2));
      var cx = app.hudW - 92;
      var cy = app.hudH * 0.42;
      var pulse = 1 + Math.sin((comboT * 10)) * 0.06;
      ctx.save();
      ctx.translate(cx, cy);
      ctx.scale(pulse, pulse);
      ctx.font = '900 26px system-ui, sans-serif';
      ctx.textAlign = 'center';
      ctx.strokeStyle = 'rgba(0,0,0,0.85)';
      ctx.lineWidth = 5;
      ctx.strokeText('×' + combo, 0, 0);
      ctx.fillStyle = combo >= 6 ? '#fb7185' : (combo >= 4 ? '#fb923c' : '#fbbf24');
      ctx.fillText('×' + combo, 0, 0);
      ctx.font = '800 10px system-ui, sans-serif';
      ctx.fillStyle = '#f8fafc';
      ctx.fillText('КОМБО', 0, 14);
      // Полоса времени комбо
      ctx.fillStyle = 'rgba(30,41,59,0.85)';
      ctx.fillRect(-28, 20, 56, 5);
      ctx.fillStyle = '#f59e0b';
      ctx.fillRect(-28, 20, 56 * comboRatio, 5);
      ctx.restore();
      app.maxComboShown = Math.max(app.maxComboShown || 0, combo);
    }

    // ===== ВИНЬЕТКА УРОНА + НИЗКОЕ ХП (красные края экрана) =====
    var playerLowHp = bout && !bout.isShowMatch && bout.botA && bout.botA.hp > 0 && (bout.botA.hp / Math.max(1, bout.botA.maxHp)) < 0.3;
    var vignette = Math.max(bout && !bout.isShowMatch ? (app.damageFlash || 0) : 0, playerLowHp ? 0.35 + Math.sin(Date.now() / 280) * 0.15 : 0);
    if (vignette > 0.02) {
      var vg = ctx.createRadialGradient(app.hudW * 0.5, app.hudH * 0.5, Math.min(app.hudW, app.hudH) * 0.32, app.hudW * 0.5, app.hudH * 0.5, Math.max(app.hudW, app.hudH) * 0.72);
      vg.addColorStop(0, 'rgba(220,38,38,0)');
      vg.addColorStop(1, 'rgba(220,38,38,' + (vignette * 0.55).toFixed(3) + ')');
      ctx.fillStyle = vg;
      ctx.fillRect(0, 0, app.hudW, app.hudH);
    }
    // Форсаж — золотая рамка по краям
    if (bout && !bout.isShowMatch && bout.botA && (bout.botA.overdriveSec || 0) > 0) {
      var og = ctx.createRadialGradient(app.hudW * 0.5, app.hudH * 0.5, Math.min(app.hudW, app.hudH) * 0.38, app.hudW * 0.5, app.hudH * 0.5, Math.max(app.hudW, app.hudH) * 0.7);
      og.addColorStop(0, 'rgba(245,158,11,0)');
      og.addColorStop(1, 'rgba(245,158,11,0.28)');
      ctx.fillStyle = og;
      ctx.fillRect(0, 0, app.hudW, app.hudH);
    }

    // Старение ленты убийств
    if (app.killFeed && app.killFeed.length > 0) {
      var changed = false;
      for (var kfIdx = app.killFeed.length - 1; kfIdx >= 0; kfIdx--) {
        app.killFeed[kfIdx].age += dt;
        if (app.killFeed[kfIdx].age >= app.killFeed[kfIdx].ttl) {
          app.killFeed.splice(kfIdx, 1);
          changed = true;
        }
      }
      if (changed) renderKillFeed();
    }
  }

  function pushHudPops(events) {
    if (!events || !events.pops) return;
    var bout = app.game ? app.game.getActiveBout() : null;
    var isPlayerFight = Boolean(bout && !bout.isShowMatch);
    for (var i = 0; i < events.pops.length; i++) {
      var p = events.pops[i];
      var isBig = p.text && p.text.charAt(0) !== '-' && p.text.charAt(0) !== '+';
      if (app.floatingPops.length < 32) {
        var jx = app.uiRng ? (app.uiRng.next() - 0.5) * 0.5 : 0;
        var jz = app.uiRng ? (app.uiRng.next() - 0.5) * 0.5 : 0;
        app.floatingPops.push({
          x: p.x + jx,
          z: p.z + jz,
          text: p.text,
          color: p.color || '#fde047',
          big: isBig || Boolean(p.crit) || (p.combo || 0) >= 4,
          crit: Boolean(p.crit),
          combo: p.combo || 0,
          age: 0,
          ttl: (isBig || p.crit) ? 1.35 : 0.85
        });
      }
      // Красная вспышка только когда тяжёлый/критический удар прилетел именно по роботу игрока.
      if (isPlayerFight && p.victimId === 'player' && (p.crit || p.color === '#fb7185')) {
        app.damageFlash = Math.min(1, app.damageFlash + (p.crit ? 0.45 : 0.3));
      }
    }
    // Лента событий: сброс в лаву и завершение боя игрока, не фонового шоу-матча.
    if (isPlayerFight) {
      for (var k = 0; k < events.pops.length; k++) {
        var kp = events.pops[k];
        if (kp.text && (kp.text.indexOf('ПРОПАСТЬ') !== -1 || kp.text.indexOf('ЛАВУ') !== -1)) {
          addKillFeed('🌋 СБРОС В ЛАВУ!', kp.color || '#fbbf24');
        }
      }
    }
  }

  function renderKillFeed() {
    var el = byId('kill-feed');
    if (!el || typeof document === 'undefined') return;
    while (el.firstChild) el.removeChild(el.firstChild);
    for (var i = 0; i < app.killFeed.length; i++) {
      var entry = app.killFeed[i];
      var item = document.createElement('div');
      item.className = 'bg-kill-item';
      item.textContent = String(entry.text || '');
      item.style.borderColor = /^#[0-9a-f]{3,8}$/i.test(entry.color || '') ? entry.color : '#fde047';
      el.appendChild(item);
    }
  }

  function addKillFeed(text, color) {
    app.killFeed.push({ text: text, color: color || '#fde047', age: 0, ttl: 3.2 });
    if (app.killFeed.length > 4) app.killFeed.shift();
    renderKillFeed();
  }

  function wrapAnglePi(a) {
    while (a > Math.PI) a -= Math.PI * 2;
    while (a < -Math.PI) a += Math.PI * 2;
    return a;
  }

  function findNearestLiveFoe(bout, me) {
    if (!bout || !me) return null;
    var best = null;
    var bestD = 999999;
    var cands = [bout.botB];
    var ex = bout.extraBots || [];
    for (var i = 0; i < ex.length; i++) cands.push(ex[i]);
    for (var j = 0; j < cands.length; j++) {
      var foe = cands[j];
      if (!foe || (foe.hp <= 0 && foe.fellOut)) continue;
      var d = Math.hypot(foe.x - me.x, foe.z - me.z);
      if (d < bestD) { bestD = d; best = foe; }
    }
    return best;
  }

  var manualCmdOut = {
    throttle: 0, turn: 0, strafe: 0,
    fireMelee: false, fireRanged: false, useUtility: false,
    aimWorldX: 0, aimWorldZ: 5
  };

  function readManualInput() {
    var keyX = (app.keys.KeyD || app.keys.ArrowRight || app.holds.right ? 1 : 0) -
               (app.keys.KeyA || app.keys.ArrowLeft  || app.holds.left  ? 1 : 0);
    var keyY = (app.keys.KeyW || app.keys.ArrowUp    || app.holds.up    ? 1 : 0) -
               (app.keys.KeyS || app.keys.ArrowDown  || app.holds.down  ? 1 : 0);

    var sx = app.stick.active ? app.stick.x : keyX;
    var sy = app.stick.active ? app.stick.y : keyY;
    var mag = Math.hypot(sx, sy);

    var throttle = 0;
    var turn = 0;
    var bout = app.game ? app.game.getActiveBout() : null;
    var me = bout && bout.botA;

    // Умный автоприцел турели с упреждением на телефоне и при игре только с клавиатуры (а если двигаешь мышь — по курсору!)
    var aimX = app.pointerAimWorld.x;
    var aimZ = app.pointerAimWorld.z;
    if (bout && me && app.mouseAimFreshSec <= 0 && !app.pointerAttack) {
      var foe = findNearestLiveFoe(bout, me);
      if (foe) {
        aimX = foe.x + (foe.vx || 0) * 0.22;
        aimZ = foe.z + (foe.vz || 0) * 0.22;
      }
    }
    if (app.stage3d && typeof app.stage3d.setAimReticle === 'function') {
      var showRet = Boolean(bout && !bout.isShowMatch && app.game.campaign.status === 'fighting' && app.game.campaign.controlMode === 'manual');
      app.stage3d.setAimReticle(aimX, aimZ, showRet);
    }

    if (me && mag > 0.12) {
      // Умное экранное управление относительно 3D-камеры: куда нажал (на стике или WASD), туда робот и едет!
      var normX = sx / Math.max(1, mag);
      var normY = sy / Math.max(1, mag);
      var speedFactor = Math.min(1, mag);
      var camYaw = (app.stage3d && typeof app.stage3d.getCameraForwardYaw === 'function')
        ? app.stage3d.getCameraForwardYaw()
        : Math.PI;
      var fwdX = Math.sin(camYaw);
      var fwdZ = Math.cos(camYaw);
      var rightX = -fwdZ;
      var rightZ = fwdX;

      var wantX = fwdX * normY + rightX * normX;
      var wantZ = fwdZ * normY + rightZ * normX;
      var wantYaw = Math.atan2(wantX, wantZ);
      var diff = wrapAnglePi(wantYaw - me.yaw);

      turn = Math.max(-1, Math.min(1, diff * 2.8));
      throttle = speedFactor * Math.max(-0.45, Math.min(1, Math.cos(diff) + 0.42));
    } else if (me && app.pointerAttack) {
      // Режим игры одной рукой на ПК: зажал ЛКМ по арене — робот сам мчится к курсору и бьёт!
      var dx = app.pointerAimWorld.x - me.x;
      var dz = app.pointerAimWorld.z - me.z;
      var dist = Math.hypot(dx, dz);
      if (dist > 0.9) {
        var aimYaw = Math.atan2(dx, dz);
        var aimDiff = wrapAnglePi(aimYaw - me.yaw);
        turn = Math.max(-1, Math.min(1, aimDiff * 2.8));
        throttle = dist > 1.7 ? Math.max(0.25, Math.cos(aimDiff) + 0.35) : 0.15;
      }
    }

    var atk = Boolean(app.keys.Space || app.holds.attack || app.pointerAttack);
    var useUtil = Boolean(
      app.keys.ShiftLeft || app.keys.ShiftRight || app.keys.KeyE ||
      app.holds.utility || app.pointerUtilityPulse > 0
    );

    manualCmdOut.throttle = throttle;
    manualCmdOut.turn = turn;
    manualCmdOut.strafe = app.keys.KeyQ ? -1 : 0;
    manualCmdOut.fireMelee = atk;
    manualCmdOut.fireRanged = atk;
    manualCmdOut.useUtility = useUtil;
    manualCmdOut.aimWorldX = aimX;
    manualCmdOut.aimWorldZ = aimZ;
    return manualCmdOut;
  }

  // ==================== ГЛАВНЫЙ ЦИКЛ КАДРОВ (С ЗАЩИТОЙ Number.isFinite, СНОМ В ФОНЕ И СЛОУ-МО НОКАУТА) ====================
  function frame(now) {
    global.requestAnimationFrame(frame);
    if (!Number.isFinite(now)) return;
    if (!Number.isFinite(app.lastFrameMs)) app.lastFrameMs = now;
    var dt = Math.min(0.05, Math.max(0.001, (now - app.lastFrameMs) / 1000));
    app.lastFrameMs = now;

    if (!app.game) return;
    app.renderedFrames = (app.renderedFrames || 0) + 1;
    // Экономия батареи только при реально свёрнутой вкладке (document.hidden), но НИКОГДА не стопорим рендер при blur окна/iframe!
    if (app.tabHidden && app.renderedFrames > 2) return;

    if (app.pointerUtilityPulse > 0) app.pointerUtilityPulse = Math.max(0, app.pointerUtilityPulse - dt);
    if (app.mouseAimFreshSec > 0) app.mouseAimFreshSec = Math.max(0, app.mouseAimFreshSec - dt);
    if (app.damageFlash > 0) app.damageFlash = Math.max(0, app.damageFlash - dt * 2.2);

    // ХИТ-СТОП: короткая заморозка симуляции на тяжёлых попаданиях (кадр всё равно рендерится!)
    if (app.hitStopTimer > 0) {
      app.hitStopTimer -= dt;
      if (app.stage3d) app.stage3d.renderFrame(app.game, 0.001);
      drawFloating3DHud(0);
      return;
    }

    syncSafeCameraInsets();

    // Если включена пауза в бою — физика стоит, но 3D-камеру можно свободно крутить вокруг роботов!
    if (app.paused && app.game.campaign.status === 'fighting') {
      updateCombatHud(app.game.getActiveBout());
      if (app.stage3d) app.stage3d.renderFrame(app.game, 0.001);
      drawFloating3DHud(0);
      return;
    }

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
    var steps = prevStatus === 'fighting' ? app.simSpeed : 1;

    for (var s = 0; s < steps; s++) {
      var res = app.game.step(dt, readManualInput());
      if (res && res.events) {
        if (app.stage3d) app.stage3d.pushEvents(res.events, app.game.getActiveBout());
        pushHudPops(res.events);
        // Хит-стоп на критах и тяжёлых ударах!
        if (res.events.sfx && res.events.sfx.indexOf('hitstop') !== -1) {
          app.hitStopTimer = 0.045;
        }
        if (res.events.sfx && res.events.sfx.length > 0 && (prevStatus === 'fighting' || s === 0)) {
          var firstSfx = res.events.sfx[0];
          if (firstSfx !== 'hitstop') playSfx(firstSfx);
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
        (botForRopes && botForRopes.activeRopeIds) || [],
        dt
      );
    }
  }

  function toggleFullscreen() {
    if (typeof document === 'undefined') return;
    try {
      if (!document.fullscreenElement && document.documentElement && document.documentElement.requestFullscreen) {
        document.documentElement.requestFullscreen().catch(function () {});
      } else if (document.exitFullscreen) {
        document.exitFullscreen().catch(function () {});
      }
    } catch (e) { void e; }
  }

  function pickRandomReadyBot() {
    if (!app.game || !global.BGParts) return;
    ensureAudio();
    var bps = global.BGParts.PRESET_BLUEPRINTS;
    var cur = app.game.campaign.activeBlueprint;
    var pool = [];
    for (var i = 0; i < bps.length; i++) {
      if (bps[i].id !== cur) pool.push(bps[i]);
    }
    var list = pool.length ? pool : bps;
    var rVal = app.uiRng ? app.uiRng.next() : 0.35;
    var chosen = list[Math.floor(rVal * list.length) % list.length];
    var res = app.game.applyBlueprint(chosen.id);
    if (res.ok) {
      playSfx(res.blueprint.loadout.melee || 'hammer');
      returnToLobby(false);
      if (app.stage3d && typeof app.stage3d.triggerDemoAttack === 'function') {
        app.stage3d.triggerDemoAttack();
      }
      saveProgress();
      showToast('🎲 Случайный 3D-бот: ' + res.blueprint.ru);
    }
  }

  function randomizeAllParts() {
    if (!app.game || !global.BGParts) return;
    ensureAudio();
    var slots = global.BGParts.SLOTS_ORDER || ['chassis', 'melee', 'ranged', 'armor', 'utility', 'sensor'];
    for (var i = 0; i < slots.length; i++) {
      var sl = slots[i];
      var keys = Object.keys(global.BGParts.PARTS[sl] || {});
      if (keys.length > 0) {
        var r = app.uiRng ? app.uiRng.next() : 0.4;
        app.game.setPart(sl, keys[Math.floor(r * keys.length) % keys.length]);
      }
    }
    var pr = app.uiRng ? app.uiRng.next() : 0.3;
    app.game.campaign.paint = PAINT_PALETTE[Math.floor(pr * PAINT_PALETTE.length) % PAINT_PALETTE.length].hex;
    app.game.campaign.activeBlueprint = 'custom';
    playSfx(app.game.campaign.loadout.melee || 'hammer');
    renderPartsDrawer();
    renderReadyBotsStrip();
    returnToLobby(false);
    if (app.stage3d && typeof app.stage3d.triggerDemoAttack === 'function') app.stage3d.triggerDemoAttack();
    setHidden('drawer-parts', false);
    saveProgress();
    showToast('🎲 Собрана случайная комбинация из 6 боевых модулей!');
  }

  function tidyRopeBoard() {
    if (!app.game || !app.game.campaign.ropeBoard || !global.BGBrain) return;
    var nodes = app.game.campaign.ropeBoard.nodes || [];
    var tpls = global.BGBrain.CARD_TEMPLATES;
    var sY = 24, gY = 34, aY = 24;
    for (var i = 0; i < nodes.length; i++) {
      var nd = nodes[i];
      var tpl = tpls[nd.type];
      if (!tpl) continue;
      if (tpl.kind === 'sensor') {
        nd.x = 28; nd.y = Math.min(290, sY); sY += 64;
      } else if (tpl.kind === 'gate') {
        nd.x = 268; nd.y = Math.min(290, gY); gY += 68;
      } else {
        nd.x = 504; nd.y = Math.min(290, aY); aY += 64;
      }
    }
    saveProgress();
    showToast('✨ Таблички аккуратно разложены по колонкам!');
  }

  function applyQualityButtonLabel() {
    var btn = byId('btn-quality');
    if (!btn) return;
    var labels = { auto: '⚡ Авто', perf: '⚡ 60 FPS', high: '⚡ Макс 3D' };
    btn.textContent = labels[app.qualityMode] || '⚡ Авто';
  }

  function togglePauseFight() {
    if (!app.game || app.game.campaign.status !== 'fighting') return;
    app.paused = !app.paused;
    var btn = byId('btn-pause');
    if (btn) btn.textContent = app.paused ? '▶' : '⏸';
    showToast(app.paused ? '⏸ Пауза — можешь крутить 3D-камеру вокруг арены!' : '▶ Бой продолжается!');
  }

  // ==================== ЕДИНОЕ ДЕЛЕГИРОВАНИЕ СОБЫТИЙ ====================
  function bindEvents() {
    var canvas = byId('scene3d');

    global.addEventListener('resize', resizeCanvases);
    global.addEventListener('orientationchange', function () {
      setTimeout(resizeCanvases, 80);
    });
    if (typeof document !== 'undefined') {
      document.addEventListener('visibilitychange', function () {
        app.tabHidden = Boolean(document.hidden);
        app.lastFrameMs = NaN;
      });
    }

    global.addEventListener('keydown', function (e) {
      if (e.target && (e.target.tagName === 'INPUT' || e.target.tagName === 'SELECT')) return;
      app.keys[e.code] = true;
      var modalRes = byId('modal-result');
      if (modalRes && !modalRes.hasAttribute('hidden') && (e.code === 'Enter' || e.code === 'Space')) {
        e.preventDefault();
        beginPlayerFight(null, null, false);
        return;
      }
      if (e.code === 'Space') e.preventDefault();
      if (e.code === 'Digit1') setControlMode('manual');
      else if (e.code === 'Digit2') setControlMode('neural');
      else if (e.code === 'Digit3') setControlMode('ropes');
      else if (e.code === 'KeyP') togglePauseFight();
      else if (e.code === 'KeyG' && byId('btn-quality')) byId('btn-quality').click();
      else if (e.code === 'KeyC' && app.stage3d) {
        var m = app.stage3d.cycleCameraMode();
        var names = { broadcast: 'Арена', chase: 'Сзади', top: 'Сверху' };
        byId('btn-cam').textContent = '🎥 ' + (names[m] || 'Арена');
      } else if (e.code === 'KeyF') {
        toggleFullscreen();
      } else if (e.code === 'KeyR' && app.game && app.game.campaign.status !== 'fighting') {
        pickRandomReadyBot();
      } else if ((e.code === 'Equal' || e.code === 'NumpadAdd') && app.stage3d && app.stage3d.zoomBy) {
        app.stage3d.zoomBy(-0.14);
      } else if ((e.code === 'Minus' || e.code === 'NumpadSubtract') && app.stage3d && app.stage3d.zoomBy) {
        app.stage3d.zoomBy(0.14);
      } else if (e.code === 'KeyM') {
        byId('btn-sound').click();
      } else if (e.code === 'Escape') {
        closeAllDrawers();
      }
    });

    global.addEventListener('keyup', function (e) {
      app.keys[e.code] = false;
    });

    if (canvas) {
      canvas.addEventListener('contextmenu', function (e) {
        if (app.game && app.game.campaign.status === 'fighting' && app.game.campaign.controlMode === 'manual') {
          e.preventDefault();
          app.pointerUtilityPulse = 0.20;
        }
      });
      canvas.addEventListener('pointermove', function (e) {
        if (!app.stage3d) return;
        if (!e.pointerType || e.pointerType === 'mouse') {
          app.mouseAimFreshSec = 2.8;
        }
        var pt = app.stage3d.screenToArenaGround(e.clientX, e.clientY);
        if (pt) app.pointerAimWorld = pt;
      });
      canvas.addEventListener('pointerdown', function (e) {
        if (app.game && app.game.campaign.status === 'fighting' && app.game.campaign.controlMode === 'manual') {
          if (e.button === 2) {
            app.pointerUtilityPulse = 0.22;
            return;
          }
          app.pointerAttack = true;
          app.mouseAimFreshSec = 2.8;
          var pt = app.stage3d ? app.stage3d.screenToArenaGround(e.clientX, e.clientY) : null;
          if (pt) app.pointerAimWorld = pt;
        }
      });
    }
    global.addEventListener('pointerup', function () {
      app.pointerAttack = false;
    });

    // Аналоговый 360° джойстик на телефоне и планшете
    var stickZone = byId('touch-stick');
    var stickKnob = byId('touch-stick-knob');
    var updateStickFromEvent = function (ev) {
      if (!stickZone || !stickZone.getBoundingClientRect) return;
      var r = stickZone.getBoundingClientRect();
      var cx = r.left + r.width * 0.5;
      var cy = r.top + r.height * 0.5;
      var maxR = Math.max(28, r.width * 0.38);
      var dx = ev.clientX - cx;
      var dy = ev.clientY - cy;
      var dist = Math.hypot(dx, dy);
      if (dist > maxR) {
        dx = (dx / dist) * maxR;
        dy = (dy / dist) * maxR;
      }
      app.stick.x = dx / maxR;
      app.stick.y = -dy / maxR; // вверх на экране = +1
      if (stickKnob && stickKnob.style) {
        stickKnob.style.transform = 'translate(' + dx.toFixed(1) + 'px, ' + dy.toFixed(1) + 'px)';
      }
    };
    var resetStick = function () {
      app.stick.active = false;
      app.stick.pointerId = null;
      app.stick.x = 0;
      app.stick.y = 0;
      if (stickKnob && stickKnob.style) {
        stickKnob.style.transform = 'translate(0px, 0px)';
      }
    };
    if (stickZone) {
      stickZone.addEventListener('pointerdown', function (ev) {
        ev.preventDefault();
        ensureAudio();
        app.stick.active = true;
        app.stick.pointerId = ev.pointerId;
        if (stickZone.setPointerCapture) {
          try { stickZone.setPointerCapture(ev.pointerId); } catch (err) { void err; }
        }
        updateStickFromEvent(ev);
      });
      stickZone.addEventListener('pointermove', function (ev) {
        if (!app.stick.active || (app.stick.pointerId !== null && ev.pointerId !== app.stick.pointerId)) return;
        updateStickFromEvent(ev);
      });
      stickZone.addEventListener('pointerup', resetStick);
      stickZone.addEventListener('pointercancel', resetStick);
    }

    // Кнопки удержания [data-hold] (работают и пальцем на телефоне, и мышью по панели способностей на ПК!)
    var clearHolds = function () {
      app.holds.up = false; app.holds.down = false; app.holds.left = false; app.holds.right = false;
      app.holds.attack = false; app.holds.utility = false;
    };
    document.addEventListener('pointerdown', function (ev) {
      var hb = ev.target && ev.target.closest ? ev.target.closest('[data-hold]') : null;
      if (!hb) return;
      ev.preventDefault();
      ensureAudio();
      app.holds[hb.getAttribute('data-hold')] = true;
    });
    document.addEventListener('pointerup', clearHolds);
    document.addEventListener('pointercancel', clearHolds);

    // Делегирование всех кликов интерфейса
    document.addEventListener('click', function (ev) {
      var t = ev.target && ev.target.closest ? ev.target : null;
      if (!t || !app.game) return;

      // 1. Выбор готового 3D-бота в 1 клик (сразу выводит его в живой 3D-бой на арене, а повторный клик — твой турнирный БОЙ!)
      var botCard = t.closest('[data-pick-bot]');
      if (botCard) {
        ensureAudio();
        var bpId = botCard.getAttribute('data-pick-bot');
        if (bpId === app.game.campaign.activeBlueprint) {
          beginPlayerFight(null, null, false);
          return;
        }
        var res = app.game.applyBlueprint(bpId);
        if (res.ok) {
          playSfx(res.blueprint.loadout.melee || 'hammer');
          returnToLobby(true);
          saveProgress();
          showToast('В бою на арене: ' + res.blueprint.ru + ' · Кликни ещё раз или жми «⚔️ В БОЙ!»');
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

      // 8. Старт турнирного боя прямо из карты 5 Лиг или Конструктора
      var ladderBtn = t.closest('[data-start-ladder]');
      if (ladderBtn) {
        beginPlayerFight(null, null, false);
        return;
      }

      // 8б. Сохранение и загрузка 3 пользовательских слотов сборок в Конструкторе
      var saveSlotBtn = t.closest('[data-save-slot]');
      if (saveSlotBtn) {
        var si = Number(saveSlotBtn.getAttribute('data-save-slot')) || 0;
        app.customSlots[si] = {
          loadout: Object.assign({}, app.game.campaign.loadout),
          paint: app.game.campaign.paint,
          botName: app.game.campaign.botName
        };
        playSfx('repair');
        saveProgress();
        showToast('💾 Твоя сборка сохранена в Слот ' + (si + 1) + '!');
        return;
      }

      var loadSlotBtn = t.closest('[data-load-slot]');
      if (loadSlotBtn) {
        var li = Number(loadSlotBtn.getAttribute('data-load-slot')) || 0;
        var saved = app.customSlots[li];
        if (!saved || !saved.loadout) {
          showToast('Слот ' + (li + 1) + ' пока пуст — нажми «📥 Сохр. ' + (li + 1) + '»!');
          return;
        }
        app.game.campaign.loadout = global.BGParts.normalizeLoadout(saved.loadout);
        if (saved.paint) app.game.campaign.paint = saved.paint;
        if (saved.botName) app.game.campaign.botName = saved.botName;
        app.game.campaign.activeBlueprint = 'custom';
        playSfx(app.game.campaign.loadout.melee || 'hammer');
        renderPartsDrawer();
        renderReadyBotsStrip();
        returnToLobby(false);
        setHidden('drawer-parts', false);
        saveProgress();
        showToast('✅ Загружена сборка из Слота ' + (li + 1) + ' (' + app.game.campaign.botName + ')!');
        return;
      }

      // 9. Кнопки закрытия всплывающих окон + клик по затемнённому фону вокруг карточки
      var closeBtn = t.closest('[data-close]');
      if (closeBtn) {
        setHidden(closeBtn.getAttribute('data-close'), true);
        return;
      }
      if (t.classList && t.classList.contains('bg-drawer') && t.id) {
        setHidden(t.id, true);
      }
    });

    var nameInput = byId('inp-bot-name');
    if (nameInput) {
      nameInput.addEventListener('input', function () {
        var clean = (nameInput.value || '').trim().slice(0, 18);
        if (clean) {
          app.game.campaign.botName = clean;
          saveProgress();
        }
      });
    }

    byId('btn-open-ladder').addEventListener('click', function () {
      renderLadderDrawer();
      setHidden('drawer-ladder', false);
    });

    byId('btn-card-png').addEventListener('click', function () {
      downloadBotCardPng();
    });

    byId('btn-lang').addEventListener('click', function () {
      if (!global.BG_I18N) return;
      var next = global.BG_I18N.getLang() === 'ru' ? 'en' : 'ru';
      global.BG_I18N.setLang(next);
      applyLanguageUI();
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

    var btnRematchSame = byId('btn-rematch-same');
    if (btnRematchSame) {
      btnRematchSame.addEventListener('click', function () {
        var lf = app.lastFightSpec || {};
        if (!lf.isRumble4 && !lf.duelBotId && !lf.dnaStr && Number.isFinite(lf.rosterIdxBefore)) {
          app.game.campaign.rosterIndex = lf.rosterIdxBefore;
        }
        beginPlayerFight(lf.duelBotId, lf.dnaStr, lf.isRumble4);
      });
    }

    var btnResParts = byId('btn-result-parts');
    if (btnResParts) {
      btnResParts.addEventListener('click', function () {
        returnToLobby(false);
        renderPartsDrawer();
        setHidden('drawer-parts', false);
      });
    }

    byId('btn-next-fight').addEventListener('click', function () {
      beginPlayerFight(null, null, false);
    });

    byId('btn-endless-mode').addEventListener('click', function () {
      app.game.campaign.endless = true;
      beginPlayerFight(null, null, false);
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

    var btnFs = byId('btn-fullscreen');
    if (btnFs) btnFs.addEventListener('click', toggleFullscreen);

    var btnZoomIn = byId('btn-zoom-in');
    if (btnZoomIn) {
      btnZoomIn.addEventListener('click', function () {
        if (app.stage3d && app.stage3d.zoomBy) app.stage3d.zoomBy(-0.14);
      });
    }

    var btnZoomOut = byId('btn-zoom-out');
    if (btnZoomOut) {
      btnZoomOut.addEventListener('click', function () {
        if (app.stage3d && app.stage3d.zoomBy) app.stage3d.zoomBy(0.14);
      });
    }

    var btnRnd = byId('btn-random-bot');
    if (btnRnd) btnRnd.addEventListener('click', pickRandomReadyBot);

    var btnRndLoad = byId('btn-random-loadout');
    if (btnRndLoad) btnRndLoad.addEventListener('click', randomizeAllParts);

    var btnTidy = byId('btn-tidy-ropes');
    if (btnTidy) btnTidy.addEventListener('click', tidyRopeBoard);

    var btnPause = byId('btn-pause');
    if (btnPause) btnPause.addEventListener('click', togglePauseFight);

    var btnQual = byId('btn-quality');
    if (btnQual) {
      btnQual.addEventListener('click', function () {
        if (app.stage3d && typeof app.stage3d.cycleQualityMode === 'function') {
          app.qualityMode = app.stage3d.cycleQualityMode();
        } else {
          var order = ['auto', 'perf', 'high'];
          app.qualityMode = order[(order.indexOf(app.qualityMode) + 1) % order.length];
        }
        applyQualityButtonLabel();
        saveProgress();
        var fpsStr = (app.stage3d && typeof app.stage3d.getFps === 'function') ? (' · ~' + app.stage3d.getFps() + ' FPS') : '';
        var descMap = {
          auto: '⚡ Авто-оптимизация 3D включена' + fpsStr,
          perf: '⚡ Режим 60 FPS и экономии батареи включён' + fpsStr,
          high: '⚡ Максимальное 3D PBR качество включено' + fpsStr
        };
        showToast(descMap[app.qualityMode] || '⚡ Оптимизация обновлена');
      });
    }

    byId('btn-toggle-dock').addEventListener('click', function () {
      app.dockCollapsed = !app.dockCollapsed;
      var dock = byId('lobby-dock');
      if (dock && dock.classList) {
        if (app.dockCollapsed) dock.classList.add('collapsed');
        else dock.classList.remove('collapsed');
      }
      setHidden('dock-body', app.dockCollapsed);
      byId('btn-toggle-dock').textContent = app.dockCollapsed ? '▴ Развернуть ботов' : '▾ Свернуть';
      app.insetsDirty = true;
      syncSafeCameraInsets();
    });

    byId('btn-cam').addEventListener('click', function () {
      if (!app.stage3d) return;
      var m = app.stage3d.cycleCameraMode();
      var names = { broadcast: 'Арена', chase: 'Сзади', top: 'Сверху' };
      byId('btn-cam').textContent = '🎥 ' + (names[m] || 'Арена');
    });

    byId('btn-speed').addEventListener('click', function () {
      app.simSpeed = app.simSpeed === 1 ? 2 : (app.simSpeed === 2 ? 4 : 1);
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
      if (app.stage3d && typeof app.stage3d.setQualityMode === 'function') {
        app.stage3d.setQualityMode(app.qualityMode);
      }
    }
    applyQualityButtonLabel();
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

    // С ПЕРВОЙ ЖЕ МИЛЛИСЕКУНДЫ запускаем и отрисовываем на 3D-арене живой бой двух готовых 3D-ботов!
    app.game.startShowMatch(app.game.campaign.activeBlueprint || 'toreador', 'harvester');
    if (app.stage3d) {
      app.stage3d.renderFrame(app.game, 0.016);
    }
    drawFloating3DHud(0.016);

    if (global.BGPlatform) {
      global.BGPlatform.onVisibilityChange(function (muted) {
        app.visibilityMuted = Boolean(muted);
      });
      global.BGPlatform.init().then(function () {
        global.BGPlatform.notifyGameReady();
        applyLanguageUI();
      });
    } else {
      applyLanguageUI();
    }

    global.requestAnimationFrame(frame);
  }

  if (document.readyState === 'loading') {
    document.addEventListener('DOMContentLoaded', boot);
  } else {
    boot();
  }
})(typeof window !== 'undefined' ? window : globalThis);
