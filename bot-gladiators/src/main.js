/* Главный браузерный цикл «ГЛАДИАТОРЫ 3D»:
   - Полноэкранная 3D-арена Three.js PBR + физическое ядро RatCore v1.0.0
   - 6 готовых обученных 3D-ботов на главном экране + живой фоновый 3D-бой с первой секунды
   - Простое переключение [Играю сам / Бот дерётся сам (ИИ) / По верёвочкам] и смена деталей в 1 клик */
(function (global) {
  'use strict';

  var SAVE_KEY = 'botGladiators.save.v2';

  var app = {
    game: null,
    stage3d: null,
    ropeUI: null,
    simSpeed: 1,
    soundEnabled: true,
    visibilityMuted: false,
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
      if (s.neural) app.game.playerNeural.deserialize(s.neural);
      return true;
    } catch (e) { return false; }
  }

  // ==================== ОТРИСОВКА ГОТОВЫХ БОТОВ И ПРОСТЫХ ОКОН ====================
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
    var rows = [
      { slot: 'chassis', title: '1. Ходовая часть (как двигается робот)' },
      { slot: 'melee',   title: '2. Оружие ближнего боя (спереди)' },
      { slot: 'ranged',  title: '3. Поворотная пушка (сверху)' },
      { slot: 'armor',   title: '4. Броня и энергетический щит' },
      { slot: 'utility', title: '5. Спецприём (Shift в ручном бою)' }
    ];
    var loadout = app.game.campaign.loadout;
    var html = '';
    for (var r = 0; r < rows.length; r++) {
      var row = rows[r];
      var group = global.BGParts.PARTS[row.slot];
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
        ? ('Бесконечный Колизей · Побед: ' + sum.endlessStreak)
        : ('Лига ' + sum.league + '/5 · Бой ' + sum.boutInLeague + ' (' + sum.opponentNameRu + ')');
    }
    var aiEl = byId('stat-ai-power');
    if (aiEl) {
      aiEl.textContent = sum.winrate + '% (Опыт ' + sum.generation + ')';
    }
    var cta = byId('btn-fight-main');
    if (cta) {
      cta.textContent = sum.isBossBout ? '👑 БОЙ С БОССОМ ОМЕГА!' : '⚔️ В БОЙ!';
    }

    var modeBtns = document.querySelectorAll('[data-mode]');
    for (var i = 0; i < modeBtns.length; i++) {
      modeBtns[i].classList.toggle('active', modeBtns[i].getAttribute('data-mode') === app.game.campaign.controlMode);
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

  // ==================== ЗАПУСК БОЯ И ВОЗВРАТ В МЕНЮ ====================
  function beginPlayerFight(customDuelBotId, customDnaStr) {
    if (!app.game) return;
    ensureAudio();
    byId('drawer-parts').setAttribute('hidden', '');
    byId('drawer-ropes').setAttribute('hidden', '');
    byId('drawer-duel').setAttribute('hidden', '');
    byId('modal-result').setAttribute('hidden', '');

    if (customDuelBotId) {
      app.game.startQuickDuel(customDuelBotId);
    } else if (customDnaStr) {
      app.game.startBout(customDnaStr);
    } else {
      app.game.campaign.customDnaOpponent = null;
      app.game.startBout();
    }

    byId('lobby-dock').setAttribute('hidden', '');
    byId('combat-hud').removeAttribute('hidden');
    var sub = byId('top-subtitle');
    if (sub) sub.textContent = 'Идёт бой на 3D-арене! Крути камеру мышью или жми 🎥 Камера';

    setControlMode(app.game.campaign.controlMode);
    if (global.PlatformSDK) global.PlatformSDK.gameplayStart();
  }

  function returnToLobby(startBackgroundShow) {
    if (!app.game) return;
    byId('modal-result').setAttribute('hidden', '');
    byId('combat-hud').setAttribute('hidden', '');
    byId('manual-hint').setAttribute('hidden', '');
    byId('touch-controls').setAttribute('hidden', '');
    byId('lobby-dock').removeAttribute('hidden');

    if (startBackgroundShow) {
      var bps = global.BGParts.PRESET_BLUEPRINTS;
      var curId = app.game.campaign.activeBlueprint || 'toreador';
      var rivalId = curId === 'harvester' ? 'crusher' : 'harvester';
      void bps;
      app.game.startShowMatch(curId, rivalId);
      var sub = byId('top-subtitle');
      if (sub) sub.textContent = '🔴 Живой 3D-показ на арене · Выбери готового бота внизу и жми «В БОЙ!»';
    } else {
      app.game.enterHangar();
      if (app.stage3d) app.stage3d.focusShowcase();
      var sub2 = byId('top-subtitle');
      if (sub2) sub2.textContent = 'Осмотр твоего 3D-робота (' + app.game.campaign.botName + ') · Покрути мышью со всех сторон!';
    }

    renderReadyBotsStrip();
    syncTopAndDockUI();
    if (global.PlatformSDK) global.PlatformSDK.gameplayStop();
  }

  function onBoutFinished() {
    var st = app.game.campaign.status;
    var bout = app.game.getActiveBout();
    var modal = byId('modal-result');
    var icon = byId('res-icon');
    var title = byId('res-title');
    var desc = byId('res-desc');
    var btnEndless = byId('btn-endless-mode');

    if (global.PlatformSDK) global.PlatformSDK.gameplayStop();

    // Если игрок управлял руками — автоматически дообучаем ИИ его приёмам!
    if (app.game.campaign.demoBuffer.length >= 10) {
      app.game.trainFromPlayerDemos();
    }
    saveProgress();
    syncTopAndDockUI();

    if (st === 'victory') {
      playSfx('victory');
      if (global.PlatformSDK) global.PlatformSDK.happyTime();
      icon.textContent = '👑';
      title.textContent = 'ТЫ ЧЕМПИОН КОЛИЗЕЯ!';
      desc.textContent = 'Финальный босс АРХИТЕКТОР ОМЕГА повержен! Все 5 Лиг пройдены. Теперь открыт Бесконечный Колизей!';
      btnEndless.removeAttribute('hidden');
    } else if (st === 'bout_won') {
      playSfx('victory');
      var ringOut = bout && bout.botA && bout.botA.ringOutWin;
      icon.textContent = ringOut ? '🌋' : '🏆';
      title.textContent = ringOut ? 'НОКАУТ СБРОСОМ В ЛАВУ!' : 'ЧИСТАЯ ПОБЕДА!';
      desc.textContent = 'Вражеский бот уничтожен! Готов следующий соперник на арене.';
      setHidden('btn-endless-mode', !app.game.campaign.finalDone);
    } else {
      playSfx('clash');
      icon.textContent = '💥';
      title.textContent = 'ТВОЙ БОТ ПОДБИТ';
      desc.textContent = 'Совет: попробуй другого готового бота в 1 клик или нажми «⚡ Усилить ИИ»!';
      btnEndless.setAttribute('hidden', '');
    }

    modal.removeAttribute('hidden');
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
      : (app.game.campaign.controlMode === 'ropes' ? '🧶 Схема верёвочек' : '🤖 Умный ИИ');
    byId('hud-p-mode').textContent = modeLabel;

    byId('hud-e-name').textContent = '🟥 ' + bout.opponent.ru;
    byId('hud-e-hp').textContent = Math.max(0, Math.ceil(e.hp)) + ' HP';
    byId('bar-e-hp').style.width = Math.max(0, Math.min(100, (e.hp / e.maxHp) * 100)).toFixed(1) + '%';
    byId('bar-e-shield').style.width = e.maxShield > 0 ? Math.max(0, (e.shield / e.maxShield) * 100).toFixed(1) + '%' : '0%';

    byId('hud-arena-name').textContent = bout.arena.ru;
    byId('hud-timer').textContent = Math.max(0, Math.ceil(48 - bout.timeSec)) + 'с';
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

  // ==================== ГЛАВНЫЙ ЦИКЛ КАДРОВ (С ЗАЩИТОЙ Number.isFinite) ====================
  function frame(now) {
    global.requestAnimationFrame(frame);
    if (!Number.isFinite(now)) return;
    if (!Number.isFinite(app.lastFrameMs)) app.lastFrameMs = now;
    var dt = Math.min(0.05, Math.max(0.001, (now - app.lastFrameMs) / 1000));
    app.lastFrameMs = now;

    if (!app.game) return;

    var prevStatus = app.game.campaign.status;
    var steps = (prevStatus === 'fighting' && app.simSpeed === 2) ? 2 : 1;

    for (var s = 0; s < steps; s++) {
      var res = app.game.step(dt, readManualInput());
      if (res && res.events) {
        if (app.stage3d) app.stage3d.pushEvents(res.events, app.game.getActiveBout());
        if (res.events.sfx && res.events.sfx.length > 0 && (prevStatus === 'fighting' || s === 0)) {
          playSfx(res.events.sfx[0]);
        }
      }
      if (prevStatus === 'fighting' && app.game.campaign.status !== 'fighting') {
        onBoutFinished();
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

    if (app.ropeUI && !byId('drawer-ropes').hasAttribute('hidden')) {
      app.ropeUI.render([], []);
    }
  }

  // ==================== ЕДИНОЕ ДЕЛЕГИРОВАНИЕ СОБЫТИЙ ====================
  function bindEvents() {
    var canvas = byId('scene3d');

    global.addEventListener('resize', function () {
      if (app.stage3d) app.stage3d.resize(global.innerWidth || 960, global.innerHeight || 540);
    });

    global.addEventListener('keydown', function (e) {
      if (e.target && (e.target.tagName === 'INPUT' || e.target.tagName === 'SELECT')) return;
      app.keys[e.code] = true;
      if (e.code === 'Space') e.preventDefault();
      if (e.code === 'KeyC' && app.stage3d) {
        var m = app.stage3d.cycleCameraMode();
        var names = { broadcast: 'Арена', chase: 'За спиной', top: 'Сверху' };
        byId('btn-cam').textContent = '🎥 Камера: ' + (names[m] || 'Арена');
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
          playSfx('shot');
          returnToLobby(false); // Крупно показываем выбранного 3D-робота на подиуме!
          saveProgress();
          showToast('Готовый 3D-бот выбран: ' + res.blueprint.ru);
        }
        return;
      }

      // 2. Переключатель [Играю сам / Бот дерётся сам / По верёвочкам]
      var modeBtn = t.closest('[data-mode]');
      if (modeBtn) {
        var m = modeBtn.getAttribute('data-mode');
        setControlMode(m);
        if (m === 'ropes' && app.game.campaign.status !== 'fighting') {
          byId('drawer-ropes').removeAttribute('hidden');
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
        playSfx('shot');
        renderPartsDrawer();
        renderReadyBotsStrip();
        returnToLobby(false);
        saveProgress();
        return;
      }

      // 4. Быстрая дуэль против любого выбранного бота
      var duelBtn = t.closest('[data-duel-bot]');
      if (duelBtn) {
        beginPlayerFight(duelBtn.getAttribute('data-duel-bot'), null);
        return;
      }

      // 5. Готовые схемы верёвочек в 1 клик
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

      // 6. Кнопки закрытия всплывающих окон
      var closeBtn = t.closest('[data-close]');
      if (closeBtn) {
        byId(closeBtn.getAttribute('data-close')).setAttribute('hidden', '');
      }
    });

    // Главные именованные кнопки
    byId('btn-fight-main').addEventListener('click', function () {
      beginPlayerFight(null, null);
    });

    byId('btn-next-fight').addEventListener('click', function () {
      beginPlayerFight(null, null);
    });

    byId('btn-endless-mode').addEventListener('click', function () {
      app.game.enterEndlessColosseum();
      byId('modal-result').setAttribute('hidden', '');
      byId('lobby-dock').setAttribute('hidden', '');
      byId('combat-hud').removeAttribute('hidden');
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

    byId('btn-cam').addEventListener('click', function () {
      if (!app.stage3d) return;
      var m = app.stage3d.cycleCameraMode();
      var names = { broadcast: 'Арена', chase: 'За спиной', top: 'Сверху' };
      byId('btn-cam').textContent = '🎥 Камера: ' + (names[m] || 'Арена');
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
      returnToLobby(false); // Показываем своего робота крупным планом на фоне!
      renderPartsDrawer();
      byId('drawer-parts').removeAttribute('hidden');
    });

    byId('btn-open-ropes').addEventListener('click', function () {
      app.game.campaign.controlMode = 'ropes';
      syncTopAndDockUI();
      byId('drawer-ropes').removeAttribute('hidden');
    });

    byId('btn-open-duel').addEventListener('click', function () {
      renderDuelOpponents();
      byId('drawer-duel').removeAttribute('hidden');
    });

    byId('btn-quick-ai').addEventListener('click', function () {
      ensureAudio();
      var out = app.game.trainEvolutionBurst(10);
      playSfx('victory');
      syncTopAndDockUI();
      saveProgress();
      showToast('🧠 Мозг твоего бота прокачан в спаррингах! Сила: ' + out.winrate + '%');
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
      beginPlayerFight(null, raw);
    });
  }

  // ==================== СТАРТ ИГРЫ ====================
  function boot() {
    if (!global.RatCore || !global.BGArena) return;

    app.game = global.BGArena.createBotGladiatorsGame({ seed: 20261129 });
    var hadSave = loadProgress();
    if (!hadSave) {
      // По умолчанию ставим готового бота «Бульдозер» и сразу предобучаем его мозг ИИ, чтобы игрок не ждал!
      app.game.applyBlueprint('toreador');
      app.game.campaign.controlMode = 'neural';
      app.game.trainEvolutionBurst(5);
    }

    var canvas = byId('scene3d');
    if (global.BGStage3D && typeof global.BGStage3D.createBattleStage3D === 'function') {
      app.stage3d = global.BGStage3D.createBattleStage3D(canvas);
      app.stage3d.resize(global.innerWidth || 960, global.innerHeight || 540);
    }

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
