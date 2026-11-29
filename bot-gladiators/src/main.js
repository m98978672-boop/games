/* Главный браузерный цикл «ГЛАДИАТОРЫ: ЖЕЛЕЗО И РАЗУМ 3D»:
   - Рендер 3D-сцены через RatCore v1.0.0 (WebGL2 + автоматический Software 3D фолбэк)
   - Сочные 2D спецэффекты поверх сцены (искры пил, лучи рельсотрона/ЭМИ/гарпуна, всплывающие удары)
   - Управление WASD + Мышь + Тач + переключение на лету [Руками / Верёвочки / Нейросеть]
   - Процедурный синтез боевого звука WebAudio (0 КБ файлов) + сохранение прогресса */
(function (global) {
  'use strict';

  var SAVE_KEY = 'botGladiators.save.v1';

  var app = {
    game: null,
    ropeUI: null,
    selectedSlot: 'chassis',
    activeWbTab: 'garage',
    liveTraining: false,
    liveTrainAccum: 0,
    soundEnabled: true,
    visibilityMuted: false,
    audioCtx: null,
    glCtx: null,
    useSoftware3D: false,
    swCanvas: null,
    swCtx: null,
    keys: {},
    holds: {},
    pointerAimWorld: { x: 0, z: 6 },
    fxBeams: [],
    fxSparks: [],
    fxPops: [],
    rng: null,
    lastFrameMs: NaN,
    toastTimer: null
  };

  function byId(id) {
    return typeof document !== 'undefined' ? document.getElementById(id) : null;
  }

  function showToast(msg) {
    var el = byId('toast');
    if (!el) return;
    el.textContent = msg;
    el.removeAttribute('hidden');
    if (app.toastTimer) clearTimeout(app.toastTimer);
    app.toastTimer = setTimeout(function () {
      el.setAttribute('hidden', '');
    }, 2200);
  }

  // ==================== СИНТЕЗАТОР БОЕВЫХ ЗВУКОВ (0 КБ ФАЙЛОВ) ====================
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
      osc.frequency.setValueAtTime(220, now);
      osc.frequency.linearRampToValueAtTime(420, now + 0.08);
      gain.gain.setValueAtTime(0.06, now);
      gain.gain.exponentialRampToValueAtTime(0.001, now + 0.09);
      osc.start(now); osc.stop(now + 0.09);
    } else if (kind === 'railgun' || kind === 'emp') {
      osc.type = kind === 'emp' ? 'square' : 'sawtooth';
      osc.frequency.setValueAtTime(920, now);
      osc.frequency.exponentialRampToValueAtTime(110, now + 0.24);
      gain.gain.setValueAtTime(0.11, now);
      gain.gain.exponentialRampToValueAtTime(0.001, now + 0.25);
      osc.start(now); osc.stop(now + 0.25);
    } else if (kind === 'hammer' || kind === 'flipper' || kind === 'explosion' || kind === 'clash') {
      osc.type = 'triangle';
      osc.frequency.setValueAtTime(155, now);
      osc.frequency.exponentialRampToValueAtTime(38, now + 0.20);
      gain.gain.setValueAtTime(0.14, now);
      gain.gain.exponentialRampToValueAtTime(0.001, now + 0.21);
      osc.start(now); osc.stop(now + 0.21);
    } else if (kind === 'victory') {
      osc.type = 'triangle';
      osc.frequency.setValueAtTime(440, now);
      osc.frequency.setValueAtTime(554.37, now + 0.12);
      osc.frequency.setValueAtTime(659.25, now + 0.24);
      osc.frequency.setValueAtTime(880, now + 0.36);
      gain.gain.setValueAtTime(0.12, now);
      gain.gain.exponentialRampToValueAtTime(0.001, now + 0.65);
      osc.start(now); osc.stop(now + 0.66);
    } else {
      osc.type = 'sine';
      osc.frequency.setValueAtTime(520, now);
      osc.frequency.exponentialRampToValueAtTime(240, now + 0.11);
      gain.gain.setValueAtTime(0.07, now);
      gain.gain.exponentialRampToValueAtTime(0.001, now + 0.12);
      osc.start(now); osc.stop(now + 0.12);
    }
  }

  // ==================== ИНИЦИАЛИЗАЦИЯ 3D РЕНДЕРА RATCORE ====================
  function initRenderer() {
    var glCanvas = byId('gl-canvas');
    var swCanvas = byId('sw-canvas');
    if (!glCanvas || !swCanvas || !app.game) return;

    app.useSoftware3D = true;
    try {
      var sw = app.game.engine.tools.look.setBackend({
        backend: 'webgl2',
        canvas: glCanvas,
        width: 960,
        height: 540
      });
      if (sw && sw.ok && sw.data && sw.data.available) {
        app.useSoftware3D = false;
        swCanvas.setAttribute('hidden', '');
        glCanvas.removeAttribute('hidden');
      }
    } catch (e) {
      app.useSoftware3D = true;
    }

    if (app.useSoftware3D) {
      glCanvas.setAttribute('hidden', '');
      swCanvas.removeAttribute('hidden');
    }
    resizeStage();
  }

  function resizeStage() {
    var stage = byId('arena-stage');
    var glCanvas = byId('gl-canvas');
    var swCanvas = byId('sw-canvas');
    var fxCanvas = byId('fx-canvas');
    if (!stage || !fxCanvas || !app.game) return;
    var rect = stage.getBoundingClientRect();
    var w = Math.max(320, Math.floor(rect.width));
    var h = Math.max(220, Math.floor(rect.height));

    if (!app.useSoftware3D && glCanvas) {
      var dpr = Math.min(2, global.devicePixelRatio || 1);
      var gw = Math.floor(w * dpr);
      var gh = Math.floor(h * dpr);
      glCanvas.width = gw;
      glCanvas.height = gh;
      try {
        app.game.engine.tools.look.setBackend({ backend: 'webgl2', canvas: glCanvas, width: gw, height: gh });
      } catch (e) { void e; }
    } else if (swCanvas) {
      swCanvas.width = 384;
      swCanvas.height = 216;
    }
    fxCanvas.width = w;
    fxCanvas.height = h;
  }

  function render3DScene() {
    if (!app.game) return;
    if (!app.useSoftware3D) {
      app.game.engine.tools.look.shaderPrewarm({});
      app.game.engine.tools.look.renderWebGL2({ objectIdPass: false });
      return;
    }
    var swCanvas = byId('sw-canvas');
    if (!swCanvas) return;
    var cap = app.game.engine.tools.look.capture({ includePixels: true });
    if (!cap || !cap.ok || !cap.data || !cap.data.pixels) return;
    var w = cap.data.width || 384;
    var h = cap.data.height || 216;
    if (swCanvas.width !== w) swCanvas.width = w;
    if (swCanvas.height !== h) swCanvas.height = h;
    var ctx2d = swCanvas.getContext('2d');
    if (!ctx2d) return;
    var img = ctx2d.createImageData(w, h);
    img.data.set(new Uint8ClampedArray(cap.data.pixels.buffer));
    ctx2d.putImageData(img, 0, 0);
  }

  // Проекция точки арены (wx, wy=z_арены, wh=высота) на экран для рисования лучей, искр и всплывающего урона
  function projectArenaPoint(wx, wh, wz, viewW, viewH) {
    var camYaw = app.game.campaign.cameraYaw || 0;
    var dist = app.game.campaign.cameraDist || 21.5;
    // В координатах RatCore: x — вправо, h — вверх, y(wz) — глубина арены
    var px = Math.sin(camYaw) * dist * 0.72;
    var py = 15.2;
    var pz = -Math.cos(camYaw) * dist * 0.72;
    var tx = 0, ty = 1.1, tz = 0;

    var fx = tx - px, fy = ty - py, fz = tz - pz;
    var fl = Math.hypot(fx, fy, fz) || 1;
    fx /= fl; fy /= fl; fz /= fl;

    var rx = fz, ry = 0, rz = -fx;
    var rl = Math.hypot(rx, rz) || 1;
    rx /= rl; rz /= rl;

    var ux = ry * fz - rz * fy;
    var uy = rz * fx - rx * fz;
    var uz = rx * fy - ry * fx;

    var dx = wx - px, dy = (wh + 1.0) - py, dz = wz - pz;
    var cz = dx * fx + dy * fy + dz * fz;
    if (cz <= 0.2) return null;
    var cx = dx * rx + dy * ry + dz * rz;
    var cy = dx * ux + dy * uy + dz * uz;

    var f = 1 / Math.tan((52 * Math.PI) / 360);
    var aspect = viewW / Math.max(1, viewH);

    var ndcX = (cx / cz) * (f / aspect);
    var ndcY = (cy / cz) * f;
    return {
      x: (ndcX * 0.5 + 0.5) * viewW,
      y: (-ndcY * 0.5 + 0.5) * viewH
    };
  }

  function render2DFx(dt) {
    var fxCanvas = byId('fx-canvas');
    if (!fxCanvas || !app.game) return;
    var ctx = fxCanvas.getContext('2d');
    var w = fxCanvas.width;
    var h = fxCanvas.height;
    ctx.clearRect(0, 0, w, h);

    var bout = app.game.getActiveBout();
    if (bout) {
      // Рисуем снаряды и мины яркими сгустками поверх 3D
      for (var p = 0; p < bout.projectiles.length; p++) {
        var pr = bout.projectiles[p];
        var sp = projectArenaPoint(pr.x, 0.75, pr.z, w, h);
        if (sp) {
          ctx.fillStyle = pr.color;
          ctx.beginPath();
          ctx.arc(sp.x, sp.y, 5.5, 0, Math.PI * 2);
          ctx.fill();
        }
      }
      for (var m = 0; m < bout.mines.length; m++) {
        var mn = bout.mines[m];
        var mp = projectArenaPoint(mn.x, 0.25, mn.z, w, h);
        if (mp) {
          ctx.fillStyle = '#ef4444';
          ctx.strokeStyle = '#fde047';
          ctx.lineWidth = 2;
          ctx.beginPath();
          ctx.arc(mp.x, mp.y, 7, 0, Math.PI * 2);
          ctx.fill();
          ctx.stroke();
        }
      }
    }

    // Лучи рельсотрона, ЭМИ и трос гарпуна
    for (var b = app.fxBeams.length - 1; b >= 0; b--) {
      var bm = app.fxBeams[b];
      bm.ttl -= dt;
      if (bm.ttl <= 0) { app.fxBeams.splice(b, 1); continue; }
      var p1 = projectArenaPoint(bm.x1, 0.85, bm.z1, w, h);
      var p2 = projectArenaPoint(bm.x2, 0.85, bm.z2, w, h);
      if (p1 && p2) {
        ctx.strokeStyle = bm.color;
        ctx.lineWidth = Math.max(2, bm.ttl * 28);
        ctx.lineCap = 'round';
        ctx.beginPath();
        ctx.moveTo(p1.x, p1.y);
        ctx.lineTo(p2.x, p2.y);
        ctx.stroke();
      }
    }

    // Искры ударов
    for (var s = app.fxSparks.length - 1; s >= 0; s--) {
      var sk = app.fxSparks[s];
      sk.ttl -= dt;
      sk.x += sk.vx * dt;
      sk.y += sk.vy * dt;
      if (sk.ttl <= 0) { app.fxSparks.splice(s, 1); continue; }
      ctx.fillStyle = sk.color;
      ctx.fillRect(sk.x - 2, sk.y - 2, 4, 4);
    }

    // Всплывающие надписи («БРОНЯ СБИТА!», «🪝 ЗАХВАТ!», «🔥 СБРОС В ПРОПАСТЬ!»)
    for (var t = app.fxPops.length - 1; t >= 0; t--) {
      var pp = app.fxPops[t];
      pp.ttl -= dt;
      pp.y -= 26 * dt;
      if (pp.ttl <= 0) { app.fxPops.splice(t, 1); continue; }
      ctx.font = '900 14px system-ui, sans-serif';
      ctx.fillStyle = pp.color;
      ctx.textAlign = 'center';
      ctx.fillText(pp.text, pp.x, pp.y);
      ctx.textAlign = 'left';
    }
  }

  function pushBoutEvents(events) {
    if (!events) return;
    var fxCanvas = byId('fx-canvas');
    var w = fxCanvas ? fxCanvas.width : 800;
    var h = fxCanvas ? fxCanvas.height : 450;

    for (var i = 0; i < events.beams.length; i++) {
      app.fxBeams.push(Object.assign({}, events.beams[i]));
    }
    for (var s = 0; s < events.sparks.length; s++) {
      var sp = events.sparks[s];
      var pt = projectArenaPoint(sp.x, 0.7, sp.z, w, h);
      if (pt) {
        var cnt = sp.count || 6;
        for (var c = 0; c < cnt; c++) {
          var ang = app.rng() * Math.PI * 2;
          var spd = 45 + app.rng() * 110;
          app.fxSparks.push({
            x: pt.x, y: pt.y,
            vx: Math.cos(ang) * spd, vy: Math.sin(ang) * spd,
            color: sp.color || '#fde047',
            ttl: 0.28 + app.rng() * 0.22
          });
        }
      }
    }
    for (var p = 0; p < events.pops.length; p++) {
      var pop = events.pops[p];
      var ppt = projectArenaPoint(pop.x, 1.35, pop.z, w, h);
      if (ppt) {
        app.fxPops.push({ x: ppt.x, y: ppt.y, text: pop.text, color: pop.color || '#fff', ttl: 0.95 });
      }
    }
    if (events.sfx && events.sfx.length) {
      playSfx(events.sfx[0]);
    }
  }

  // ==================== ОБНОВЛЕНИЕ ИНТЕРФЕЙСА И ГАРАЖА ====================
  function saveProgress() {
    try {
      if (!global.localStorage || !app.game) return;
      var payload = {
        rosterIndex: app.game.campaign.rosterIndex,
        credits: app.game.campaign.credits,
        unlockedParts: app.game.campaign.unlockedParts,
        loadout: app.game.campaign.loadout,
        ropeBoard: app.game.campaign.ropeBoard,
        controlMode: app.game.campaign.controlMode,
        neural: app.game.playerNeural.serialize(),
        finalDone: app.game.campaign.finalDone,
        endless: app.game.campaign.endless
      };
      global.localStorage.setItem(SAVE_KEY, JSON.stringify(payload));
    } catch (e) { void e; }
  }

  function loadProgress() {
    try {
      if (!global.localStorage || !app.game) return;
      var raw = global.localStorage.getItem(SAVE_KEY);
      if (!raw) return;
      var data = JSON.parse(raw);
      if (!data) return;
      if (Number.isFinite(data.rosterIndex)) app.game.campaign.rosterIndex = data.rosterIndex;
      if (Number.isFinite(data.credits)) app.game.campaign.credits = data.credits;
      if (data.unlockedParts) Object.assign(app.game.campaign.unlockedParts, data.unlockedParts);
      if (data.loadout) app.game.campaign.loadout = global.BGParts.normalizeLoadout(data.loadout);
      if (data.ropeBoard && Array.isArray(data.ropeBoard.nodes)) app.game.campaign.ropeBoard = data.ropeBoard;
      if (data.controlMode) app.game.campaign.controlMode = data.controlMode;
      if (data.neural) app.game.playerNeural.deserialize(data.neural);
      if (data.finalDone) app.game.campaign.finalDone = true;
      app.game.enterHangar();
    } catch (e) { void e; }
  }

  function renderGarageUI() {
    if (!app.game) return;
    var lang = global.BG_I18N.getLang();
    var sum = app.game.getSummary();
    var st = sum.stats;

    byId('st-hp').textContent = st.maxHp + (st.maxShield ? '+' + st.maxShield : '');
    byId('st-spd').textContent = st.topSpeed;
    var pwrEl = byId('st-pwr');
    pwrEl.textContent = st.powerUsed + '/' + st.powerMax;
    pwrEl.style.color = st.powerUsed <= st.powerMax ? '#34d399' : '#fb923c';
    byId('st-cool').textContent = st.coolingRate + '/c';

    // Чертежи
    var bpBox = byId('blueprints-box');
    bpBox.innerHTML = '';
    global.BGParts.PRESET_BLUEPRINTS.forEach(function (bp) {
      var b = document.createElement('button');
      b.type = 'button';
      b.className = 'bg-btn';
      b.textContent = lang === 'en' ? bp.en : bp.ru;
      b.addEventListener('click', function () {
        app.game.applyBlueprint(bp.id);
        saveProgress();
        renderGarageUI();
        renderAiUI();
        showToast((lang === 'en' ? 'Loaded blueprint: ' : 'Собран чертёж: ') + b.textContent);
      });
      bpBox.appendChild(b);
    });

    // Вкладки слотов
    var slotStrip = byId('slot-tabs');
    slotStrip.innerHTML = '';
    global.BGParts.SLOTS_ORDER.forEach(function (slotKey) {
      var meta = global.BGParts.SLOT_META[slotKey];
      var btn = document.createElement('button');
      btn.type = 'button';
      btn.className = 'bg-btn' + (app.selectedSlot === slotKey ? ' active' : '');
      btn.textContent = lang === 'en' ? meta.en : meta.ru;
      btn.addEventListener('click', function () {
        app.selectedSlot = slotKey;
        renderGarageUI();
      });
      slotStrip.appendChild(btn);
    });

    // Карточки деталей выбранного узла
    var list = byId('parts-list');
    list.innerHTML = '';
    var slotParts = global.BGParts.PARTS[app.selectedSlot] || {};
    Object.keys(slotParts).forEach(function (partId) {
      var p = slotParts[partId];
      var unlocked = Boolean(app.game.campaign.unlockedParts[partId]) || p.cost === 0;
      var equipped = app.game.campaign.loadout[app.selectedSlot] === partId;

      var card = document.createElement('button');
      card.type = 'button';
      card.className = 'bg-part-card' + (equipped ? ' selected' : '');
      var priceTag = unlocked ? '✓' : ('🔩 ' + p.cost);
      card.innerHTML =
        '<div class="bg-part-title"><span>' + p.icon + ' ' + (lang === 'en' ? p.en : p.ru) + '</span>' +
        '<span style="color:' + (unlocked ? '#34d399' : '#fde047') + '">' + priceTag + '</span></div>' +
        '<div class="bg-part-desc">' + (lang === 'en' ? p.descEn : p.descRu) + '</div>';

      card.addEventListener('click', function () {
        var res = app.game.setPart(app.selectedSlot, partId);
        if (!res.ok && res.reason === 'no_credits') {
          showToast(lang === 'en' ? 'Need ' + res.cost + ' Scrap (win bouts!)' : 'Нужно ' + res.cost + ' 🔩 деталей (побеждай на арене!)');
          return;
        }
        playSfx('click');
        saveProgress();
        renderGarageUI();
        updateTopStats();
      });
      list.appendChild(card);
    });
  }

  function renderAiChart() {
    var c = byId('ai-chart-canvas');
    if (!c || !app.game) return;
    var ctx = c.getContext('2d');
    var w = c.width, h = c.height;
    ctx.fillStyle = '#070c18';
    ctx.fillRect(0, 0, w, h);

    var hist = app.game.getSummary().history || [34];
    ctx.strokeStyle = 'rgba(148,163,184,0.16)';
    ctx.beginPath();
    ctx.moveTo(0, h * 0.5);
    ctx.lineTo(w, h * 0.5);
    ctx.stroke();

    ctx.strokeStyle = '#c084fc';
    ctx.lineWidth = 3;
    ctx.beginPath();
    for (var i = 0; i < hist.length; i++) {
      var x = hist.length === 1 ? w * 0.5 : (i / (hist.length - 1)) * (w - 24) + 12;
      var y = h - 10 - (hist[i] / 100) * (h - 22);
      if (i === 0) ctx.moveTo(x, y); else ctx.lineTo(x, y);
    }
    ctx.stroke();
  }

  function renderAiUI() {
    if (!app.game) return;
    var sum = app.game.getSummary();
    var lang = global.BG_I18N.getLang();
    byId('ai-meta-line').textContent = lang === 'en'
      ? ('Generation: ' + sum.generation + ' · Sparring Winrate: ' + sum.winrate + '% · Recorded Hand Moves: ' + sum.demosCount)
      : ('Поколение: ' + sum.generation + ' · Сила на спаррингах: ' + sum.winrate + '% · Записано ходов с рук: ' + sum.demosCount);

    var skillsBox = byId('ai-skills-box');
    skillsBox.innerHTML = '';
    if (!sum.skills.length) {
      var empty = document.createElement('span');
      empty.className = 'bg-skill-chip';
      empty.textContent = lang === 'en' ? 'Click "Turbo Train AI" to evolve combat tactics!' : 'Нажми «Прокачать ИИ», чтобы нейросеть выучила приёмы!';
      skillsBox.appendChild(empty);
    } else {
      sum.skills.forEach(function (sk) {
        var chip = document.createElement('span');
        chip.className = 'bg-skill-chip';
        chip.textContent = sk;
        skillsBox.appendChild(chip);
      });
    }
    renderAiChart();
  }

  function updateTopStats() {
    if (!app.game) return;
    var sum = app.game.getSummary();
    var lang = global.BG_I18N.getLang();
    byId('stat-league').textContent = sum.endless
      ? ('♾️ #' + (sum.endlessStreak + 1))
      : (sum.league + '/5 · ' + (lang === 'en' ? 'Bout ' : 'Бой ') + sum.boutInLeague + '/3');
    byId('stat-credits').textContent = String(sum.credits);
    byId('stat-winrate').textContent = sum.winrate + '% (G' + sum.generation + ')';

    // Подсветка активной кнопки режима управления
    var mBtns = document.querySelectorAll('[data-mode-btn]');
    for (var i = 0; i < mBtns.length; i++) {
      mBtns[i].classList.toggle('active', mBtns[i].getAttribute('data-mode-btn') === app.game.campaign.controlMode);
    }
    var touchBox = byId('touch-controls');
    if (touchBox) {
      if (app.game.campaign.status === 'fighting' && app.game.campaign.controlMode === 'manual') {
        touchBox.removeAttribute('hidden');
      } else {
        touchBox.setAttribute('hidden', '');
      }
    }
  }

  function populateNewCardSelect() {
    var sel = byId('sel-new-card');
    if (!sel) return;
    var lang = global.BG_I18N.getLang();
    sel.innerHTML = '';
    var tpls = global.BGBrain.CARD_TEMPLATES;
    Object.keys(tpls).forEach(function (k) {
      var opt = document.createElement('option');
      opt.value = k;
      opt.textContent = lang === 'en' ? tpls[k].en : tpls[k].ru;
      sel.appendChild(opt);
    });
  }

  function applyLanguageUI() {
    var t = global.BG_I18N.t;
    var lang = global.BG_I18N.getLang();
    byId('btn-lang').textContent = lang.toUpperCase();
    byId('ui-brand-title').textContent = t('brandTitle');
    byId('ui-brand-sub').textContent = t('brandSub');
    byId('btn-fight-top').textContent = t('btnFightNow');
    byId('tab-btn-garage').textContent = t('tabGarage');
    byId('tab-btn-ropes').textContent = t('tabRopes');
    byId('tab-btn-ai').textContent = t('tabAi');
    byId('lbl-rec-demo').textContent = t('recDemo');
    populateNewCardSelect();
    renderGarageUI();
    renderAiUI();
    updateTopStats();
  }

  // ==================== ЗАПУСК БОЯ И ПОКАЗ ПОБЕДЫ (showVictory) ====================
  function launchArenaBout(dnaCode) {
    if (!app.game) return;
    byId('modal-result').setAttribute('hidden', '');
    byId('modal-dna').setAttribute('hidden', '');

    app.game.startBout(dnaCode);
    byId('workspace').classList.add('is-fighting');
    byId('combat-hud').removeAttribute('hidden');
    byId('btn-fight-top').setAttribute('hidden', '');
    resizeStage();
    updateTopStats();

    if (global.BGPlatform) global.BGPlatform.gameplayStart();
  }

  function returnToWorkbench() {
    if (!app.game) return;
    byId('modal-result').setAttribute('hidden', '');
    app.game.enterHangar();
    byId('workspace').classList.remove('is-fighting');
    byId('combat-hud').setAttribute('hidden', '');
    byId('touch-controls').setAttribute('hidden', '');
    byId('btn-fight-top').removeAttribute('hidden');
    resizeStage();
    renderGarageUI();
    renderAiUI();
    updateTopStats();
    if (global.BGPlatform) global.BGPlatform.gameplayStop();
  }

  function showVictory(isGrandChampion) {
    var modal = byId('modal-result');
    var sum = app.game.getSummary();
    var lang = global.BG_I18N.getLang();
    var t = global.BG_I18N.t;

    if (global.BGPlatform) global.BGPlatform.gameplayStop();
    playSfx('victory');

    if (isGrandChampion) {
      byId('res-title').textContent = t('victoryTitle');
      byId('res-desc').textContent = lang === 'en'
        ? ('ARCHITECT OMEGA DEFEATED! You conquered all 5 Leagues! Champion Rank: ' + sum.rank + ' · Total Wins: ' + sum.winsTotal + ' · AI Brain Power: ' + sum.winrate + '%')
        : ('БОСС «АРХИТЕКТОР ОМЕГА» ПОВЕРЖЕН! Все 5 Лиг Колизея пройдены! Ранг Чемпиона: ' + sum.rank + ' · Побед: ' + sum.winsTotal + ' · Сила ИИ: ' + sum.winrate + '%');
      byId('btn-next-bout').setAttribute('hidden', '');
      byId('btn-endless-mode').removeAttribute('hidden');
      byId('btn-card-png').removeAttribute('hidden');
      byId('btn-export-html').removeAttribute('hidden');
    } else {
      byId('res-title').textContent = t('roundWinTitle');
      byId('res-desc').textContent = lang === 'en'
        ? ('Scrap earned! Next opponent: ' + sum.opponentNameEn + ' (Total Scrap: ' + sum.credits + ' 🔩)')
        : ('Награда получена! Следующий соперник: ' + sum.opponentNameRu + ' (Деталей в ангаре: ' + sum.credits + ' 🔩)');
      byId('btn-next-bout').removeAttribute('hidden');
      byId('btn-endless-mode').setAttribute('hidden', '');
      byId('btn-card-png').setAttribute('hidden', '');
      byId('btn-export-html').removeAttribute('hidden');
    }

    saveProgress();
    modal.removeAttribute('hidden');
  }

  function showDefeatModal() {
    var modal = byId('modal-result');
    var sum = app.game.getSummary();
    var lang = global.BG_I18N.getLang();
    if (global.BGPlatform) global.BGPlatform.gameplayStop();

    byId('res-title').textContent = global.BG_I18N.t('defeatTitle');
    byId('res-desc').textContent = lang === 'en'
      ? ('Consolation +12 🔩 Scrap awarded. Tweak your robot armor/weapons, connect safety ropes, or run Turbo AI Training!')
      : ('Начислено +12 🔩 утешительных деталей (всего: ' + sum.credits + ' 🔩). Поменяй обвес в ангаре, поправь верёвочки или прокачай ИИ!');
    byId('btn-next-bout').removeAttribute('hidden');
    byId('btn-next-bout').textContent = lang === 'en' ? '↻ Rematch Now!' : '↻ Реванш сразу!';
    byId('btn-endless-mode').setAttribute('hidden', '');
    byId('btn-card-png').setAttribute('hidden', '');
    byId('btn-export-html').setAttribute('hidden', '');
    saveProgress();
    modal.removeAttribute('hidden');
  }

  function downloadChampionCardPng() {
    var sum = app.game.getSummary();
    var c = document.createElement('canvas');
    c.width = 1200; c.height = 630;
    var ctx = c.getContext('2d');
    var g = ctx.createLinearGradient(0, 0, 1200, 630);
    g.addColorStop(0, '#091124');
    g.addColorStop(1, '#1e1b4b');
    ctx.fillStyle = g;
    ctx.fillRect(0, 0, 1200, 630);
    ctx.strokeStyle = '#fbbf24';
    ctx.lineWidth = 6;
    ctx.strokeRect(24, 24, 1152, 582);

    ctx.fillStyle = '#38bdf8';
    ctx.font = '800 26px system-ui, sans-serif';
    ctx.fillText('RATCORE 3D · ГЛАДИАТОРЫ: ЖЕЛЕЗО И РАЗУМ', 64, 96);
    ctx.fillStyle = '#ffffff';
    ctx.font = '900 58px system-ui, sans-serif';
    ctx.fillText('🏆 ЧЕМПИОН КОЛИЗЕЯ — РАНГ ' + sum.rank, 64, 184);
    ctx.fillStyle = '#fde047';
    ctx.font = '700 32px system-ui, sans-serif';
    ctx.fillText('Побед: ' + sum.winsTotal + '   ·   Поколение ИИ: ' + sum.generation + '   ·   Сила мозга: ' + sum.winrate + '%', 64, 258);
    ctx.fillStyle = '#cbd5e1';
    ctx.font = '600 24px system-ui, sans-serif';
    ctx.fillText('Сборка: ' + Object.values(app.game.campaign.loadout).join(' + '), 64, 330);

    c.toBlob(function (blob) {
      if (!blob) return;
      var url = URL.createObjectURL(blob);
      var a = document.createElement('a');
      a.href = url;
      a.download = 'bot-gladiator-champion.png';
      a.click();
      setTimeout(function () { URL.revokeObjectURL(url); }, 1000);
    });
  }

  // ==================== СБОР ВВОДА И ГЛАВНЫЙ КАДРОВЫЙ ЦИКЛ (С ЗАЩИТОЙ Number.isFinite) ====================
  function gatherManualInput() {
    var k = app.keys;
    var h = app.holds;
    var throttle = 0;
    var turn = 0;
    var strafe = 0;

    if (k.KeyW || k.ArrowUp || h.up) throttle += 1;
    if (k.KeyS || k.ArrowDown || h.down) throttle -= 1;
    if (k.KeyA || k.ArrowLeft || h.left) turn -= 1;
    if (k.KeyD || k.ArrowRight || h.right) turn += 1;
    if (k.KeyQ) strafe -= 1;
    if (k.KeyE) strafe += 1;

    return {
      throttle: throttle,
      turn: turn,
      strafe: strafe,
      aimWorldX: app.pointerAimWorld.x,
      aimWorldZ: app.pointerAimWorld.z,
      fireMelee: Boolean(k.Space || h.melee || h.mouseLeft),
      fireRanged: Boolean(k.KeyF || h.ranged || h.mouseRight || h.mouseLeft),
      useUtility: Boolean(k.ShiftLeft || k.ShiftRight || h.util)
    };
  }

  function updateCombatHud(bout) {
    if (!bout) return;
    var p = bout.botA;
    var e = bout.botB;
    var lang = global.BG_I18N.getLang();

    byId('hud-player-name').textContent = '🟦 ' + app.game.campaign.botName;
    byId('hud-player-hp-txt').textContent = Math.ceil(p.hp) + ' HP';
    byId('bar-p-hp').style.width = Math.max(0, (p.hp / p.maxHp) * 100) + '%';
    byId('bar-p-shield').style.width = p.maxShield ? Math.max(0, (p.shield / p.maxShield) * 100) + '%' : '0%';
    byId('bar-p-heat').style.width = Math.min(100, p.heat) + '%';

    byId('hud-enemy-name').textContent = '🟥 ' + (lang === 'en' ? bout.opponent.en : bout.opponent.ru);
    byId('hud-enemy-hp-txt').textContent = Math.ceil(e.hp) + ' HP';
    byId('bar-e-hp').style.width = Math.max(0, (e.hp / e.maxHp) * 100) + '%';
    byId('bar-e-shield').style.width = e.maxShield ? Math.max(0, (e.shield / e.maxShield) * 100) + '%' : '0%';
    byId('bar-e-heat').style.width = Math.min(100, e.heat) + '%';

    byId('hud-timer').textContent = Math.max(0, Math.ceil(48 - bout.timeSec)) + 's';

    var ruleTxt = '';
    if (app.game.campaign.controlMode === 'manual') {
      ruleTxt = lang === 'en' ? '🕹️ MANUAL PILOT (WASD + Mouse)' : '🕹️ РУЧНОЙ ПИЛОТ (WASD + Мышь)';
    } else if (app.game.campaign.controlMode === 'neural') {
      ruleTxt = '🧠 ИИ G' + app.game.getSummary().generation;
    } else {
      var tpl = global.BGBrain.CARD_TEMPLATES[p.winningRule];
      ruleTxt = tpl ? (lang === 'en' ? tpl.en : tpl.ru) : '🧵 Схема';
    }
    byId('hud-active-rule').textContent = ruleTxt;

    if (app.ropeUI) {
      app.ropeUI.setHighlights(p.activeNodeIds, p.activeRopeIds);
    }
  }

  function frameLoop(now) {
    global.requestAnimationFrame(frameLoop);

    // Обязательная защита от NaN первого кадра (правило frame-dt.mjs репозитория!)
    if (!Number.isFinite(now)) return;
    if (!Number.isFinite(app.lastFrameMs)) {
      app.lastFrameMs = now;
      return;
    }
    var dt = (now - app.lastFrameMs) / 1000;
    app.lastFrameMs = now;
    if (!Number.isFinite(dt) || dt <= 0) dt = 1 / 60;
    if (dt > 0.05) dt = 0.05;

    if (!app.game) return;

    // Непрерывная живая авто-эволюция ИИ в фоновом режиме (по 1 поколению каждые 0.25 сек без фризов!)
    if (app.liveTraining && app.game.campaign.status === 'hangar') {
      app.liveTrainAccum += dt;
      if (app.liveTrainAccum >= 0.22) {
        app.liveTrainAccum = 0;
        app.game.trainEvolutionBurst(1);
        renderAiUI();
        updateTopStats();
      }
    }

    var prevStatus = app.game.campaign.status;
    var stepOut = app.game.step(dt, gatherManualInput());

    if (stepOut.events) pushBoutEvents(stepOut.events);
    if (stepOut.bout) updateCombatHud(stepOut.bout);

    if (prevStatus === 'fighting' && stepOut.status !== 'fighting') {
      if (stepOut.status === 'victory') {
        showVictory(true);
      } else if (stepOut.status === 'bout_won') {
        byId('btn-next-bout').textContent = global.BG_I18N.t('btnNextBout');
        showVictory(false);
      } else if (stepOut.status === 'bout_lost') {
        showDefeatModal();
      }
      updateTopStats();
    }

    render3DScene();
    render2DFx(dt);
    if (app.ropeUI && app.activeWbTab === 'ropes' && app.game.campaign.status === 'hangar') {
      app.ropeUI.render(dt);
    }
  }

  // ==================== ПОДПИСКА НА СОБЫТИЯ И СТАРТ ====================
  function bindEvents() {
    global.addEventListener('resize', resizeStage);

    global.addEventListener('keydown', function (e) {
      if (e.target && (e.target.tagName === 'INPUT' || e.target.tagName === 'TEXTAREA')) return;
      app.keys[e.code] = true;
      if (e.code === 'Digit1') setControlMode('manual');
      if (e.code === 'Digit2') setControlMode('ropes');
      if (e.code === 'Digit3') setControlMode('neural');
      if (e.code === 'KeyM') toggleSound();
    });

    global.addEventListener('keyup', function (e) {
      app.keys[e.code] = false;
    });

    var stage = byId('arena-stage');
    stage.addEventListener('mousedown', function (e) {
      if (e.target && e.target.closest('button, label, input')) return;
      ensureAudio();
      if (e.button === 2) app.holds.mouseRight = true;
      else app.holds.mouseLeft = true;
    });
    global.addEventListener('mouseup', function () {
      app.holds.mouseLeft = false;
      app.holds.mouseRight = false;
    });
    stage.addEventListener('mousemove', function (e) {
      var rect = stage.getBoundingClientRect();
      var nx = ((e.clientX - rect.left) / Math.max(1, rect.width)) * 2 - 1;
      var nz = 1 - ((e.clientY - rect.top) / Math.max(1, rect.height)) * 2;
      app.pointerAimWorld.x = -nx * 12.5;
      app.pointerAimWorld.z = nz * 12.5;
    });

    // Сенсорные кнопки для смартфонов
    // Сенсорное удержание и клики вкладок/режимов/пресетов через делегирование
    var clearAllHolds = function () {
      app.holds.melee = false;
      app.holds.ranged = false;
      app.holds.utility = false;
    };
    document.addEventListener('mousedown', function (ev) {
      var holdBtn = ev.target && ev.target.closest ? ev.target.closest('[data-hold]') : null;
      if (!holdBtn) return;
      ev.preventDefault();
      ensureAudio();
      app.holds[holdBtn.getAttribute('data-hold')] = true;
    });
    document.addEventListener('mouseup', clearAllHolds);
    document.addEventListener('touchstart', function (ev) {
      var holdBtn = ev.target && ev.target.closest ? ev.target.closest('[data-hold]') : null;
      if (!holdBtn) return;
      ev.preventDefault();
      ensureAudio();
      app.holds[holdBtn.getAttribute('data-hold')] = true;
    }, { passive: false });
    document.addEventListener('touchend', clearAllHolds);
    document.addEventListener('touchcancel', clearAllHolds);

    document.addEventListener('click', function (ev) {
      var target = ev.target && ev.target.closest ? ev.target : null;
      if (!target) return;

      var wbBtn = target.closest('[data-wb-tab]');
      if (wbBtn) {
        app.activeWbTab = wbBtn.getAttribute('data-wb-tab');
        var wbBtns = document.querySelectorAll('[data-wb-tab]');
        for (var j = 0; j < wbBtns.length; j++) wbBtns[j].classList.toggle('active', wbBtns[j] === wbBtn);
        byId('pane-garage').toggleAttribute('hidden', app.activeWbTab !== 'garage');
        byId('pane-ropes').toggleAttribute('hidden', app.activeWbTab !== 'ropes');
        byId('pane-ai').toggleAttribute('hidden', app.activeWbTab !== 'ai');
        if (app.activeWbTab === 'ai') renderAiUI();
        return;
      }

      var modeBtn = target.closest('[data-mode-btn]');
      if (modeBtn) {
        setControlMode(modeBtn.getAttribute('data-mode-btn'));
        return;
      }

      var rpBtn = target.closest('[data-rope-preset]');
      if (rpBtn) {
        var pid = rpBtn.getAttribute('data-rope-preset');
        app.game.campaign.ropeBoard = global.BGBrain.createDefaultRopeBoard(pid);
        saveProgress();
        showToast('Схема верёвочек обновлена!');
      }
    });

    byId('chk-rec-demo').addEventListener('change', function (e) {
      app.game.campaign.recordDemos = Boolean(e.target.checked);
    });

    byId('btn-add-card').addEventListener('click', function () {
      var type = byId('sel-new-card').value;
      var tpl = global.BGBrain.CARD_TEMPLATES[type];
      if (!tpl) return;
      var b = app.game.campaign.ropeBoard;
      b.nextId = (b.nextId || 20) + 1;
      var defaultX = tpl.kind === 'sensor' ? 36 : (tpl.kind === 'gate' ? 200 : 356);
      var defaultY = 28 + ((b.nodes.length * 46) % 260);
      b.nodes.push({ id: 'n' + b.nextId, type: type, x: defaultX, y: defaultY });
      saveProgress();
    });

    // Кнопки тренировки ИИ
    byId('btn-quick-train').addEventListener('click', function () {
      syncRewardSliders();
      var out = app.game.trainEvolutionBurst(12);
      saveProgress();
      renderAiUI();
      updateTopStats();
      playSfx('click');
      showToast('🧠 ИИ прошёл 12 поколений боёв! Сила мозга: ' + out.winrate + '%');
    });

    byId('btn-live-train').addEventListener('click', function () {
      syncRewardSliders();
      app.liveTraining = !app.liveTraining;
      byId('btn-live-train').textContent = app.liveTraining ? '🔥 Авто-эволюция: ВКЛ' : '🔥 Авто-эволюция: ВЫКЛ';
      byId('btn-live-train').classList.toggle('active', app.liveTraining);
    });

    byId('btn-train-demos').addEventListener('click', function () {
      var res = app.game.trainFromPlayerDemos();
      if (!res.ok) {
        showToast('Сначала проведи хотя бы 5 сек боя в режиме «🕹️ Руками», чтобы ИИ увидел твои приёмы!');
        return;
      }
      saveProgress();
      renderAiUI();
      updateTopStats();
      showToast('🎯 ИИ прошил твои приёмы в нейросеть (ошибка loss=' + res.loss + ')!');
    });

    byId('btn-reset-ai').addEventListener('click', function () {
      app.game.playerNeural.resetBrain();
      saveProgress();
      renderAiUI();
      updateTopStats();
      showToast('Веса нейросети сброшены с чистого листа');
    });

    ['sl-agg', 'sl-ring', 'sl-kite', 'sl-surv'].forEach(function (id) {
      byId(id).addEventListener('input', syncRewardSliders);
    });

    // Бой и модалки
    byId('btn-fight-top').addEventListener('click', function () { launchArenaBout(null); });
    byId('btn-retreat-hangar').addEventListener('click', returnToWorkbench);
    byId('btn-next-bout').addEventListener('click', function () { launchArenaBout(null); });
    byId('btn-back-garage').addEventListener('click', returnToWorkbench);
    byId('btn-endless-mode').addEventListener('click', function () {
      byId('modal-result').setAttribute('hidden', '');
      app.game.enterEndlessColosseum();
      byId('workspace').classList.add('is-fighting');
      byId('combat-hud').removeAttribute('hidden');
      resizeStage();
      updateTopStats();
    });
    byId('btn-card-png').addEventListener('click', downloadChampionCardPng);
    byId('btn-export-html').addEventListener('click', function () {
      var exp = app.game.exportArenaHtml();
      if (exp && exp.html) {
        var blob = new Blob([exp.html], { type: 'text/html;charset=utf-8' });
        var url = URL.createObjectURL(blob);
        var a = document.createElement('a');
        a.href = url;
        a.download = 'gladiator-arena-3d.html';
        a.click();
        setTimeout(function () { URL.revokeObjectURL(url); }, 1000);
      }
    });

    // Модалка ДНК
    byId('btn-dna-modal').addEventListener('click', function () {
      byId('dna-textarea').value = app.game.exportBotDNA();
      byId('modal-dna').removeAttribute('hidden');
    });
    byId('btn-close-dna').addEventListener('click', function () {
      byId('modal-dna').setAttribute('hidden', '');
    });
    byId('btn-copy-dna').addEventListener('click', function () {
      var val = byId('dna-textarea').value;
      if (navigator.clipboard && navigator.clipboard.writeText) {
        navigator.clipboard.writeText(val).then(function () { showToast('✓ Код ДНК скопирован!'); });
      }
    });
    byId('btn-fight-dna').addEventListener('click', function () {
      try {
        launchArenaBout(byId('dna-textarea').value);
      } catch (err) {
        showToast('Ошибка ДНК: ' + err.message);
      }
    });
    byId('btn-import-dna').addEventListener('click', function () {
      try {
        var dec = global.BGBrain.decodeBotDNA(byId('dna-textarea').value);
        app.game.campaign.loadout = global.BGParts.normalizeLoadout(dec.l);
        Object.values(app.game.campaign.loadout).forEach(function (pid) { app.game.campaign.unlockedParts[pid] = true; });
        if (dec.b) app.game.campaign.ropeBoard = dec.b;
        if (dec.n) app.game.playerNeural.deserialize(dec.n);
        app.game.enterHangar();
        saveProgress();
        renderGarageUI();
        renderAiUI();
        updateTopStats();
        byId('modal-dna').setAttribute('hidden', '');
        showToast('✓ Чужой робот загружен в твой ангар!');
      } catch (err) {
        showToast('Ошибка ДНК: ' + err.message);
      }
    });

    // Звук и язык
    byId('btn-sound').addEventListener('click', toggleSound);
    byId('btn-lang').addEventListener('click', function () {
      var next = global.BG_I18N.getLang() === 'ru' ? 'en' : 'ru';
      global.BG_I18N.setLang(next);
      applyLanguageUI();
    });
  }

  function setControlMode(mode) {
    if (!app.game) return;
    app.game.campaign.controlMode = mode;
    saveProgress();
    updateTopStats();
  }

  function toggleSound() {
    app.soundEnabled = !app.soundEnabled;
    byId('btn-sound').textContent = app.soundEnabled ? '🔊' : '🔇';
  }

  function syncRewardSliders() {
    if (!app.game) return;
    app.game.playerNeural.setRewardWeights({
      aggression: Number(byId('sl-agg').value) / 100,
      ringOut: Number(byId('sl-ring').value) / 100,
      kiting: Number(byId('sl-kite').value) / 100,
      survival: Number(byId('sl-surv').value) / 100
    });
  }

  function startApp() {
    if (typeof document === 'undefined') return;

    var engineReady = (global.GamesEngine && typeof global.GamesEngine.ready === 'function')
      ? global.GamesEngine.ready()
      : Promise.resolve(global.RatCore);

    Promise.all([
      global.BGPlatform ? global.BGPlatform.init() : Promise.resolve(),
      engineReady
    ]).then(function () {
      var rawRng = (global.GamesEngine && global.GamesEngine.rng) ? global.GamesEngine.rng(2026) : global.RatCore.createRng(2026);
      app.rng = typeof rawRng === 'function' ? rawRng : function () { return rawRng.next(); };
      app.game = global.BGArena.createBotGladiatorsGame({ seed: 20261129 });
      loadProgress();

      initRenderer();

      app.ropeUI = global.BGRopeUI.createRopeBoardUI(byId('rope-canvas'), {
        getBoard: function () { return app.game.campaign.ropeBoard; },
        onChange: function () { saveProgress(); },
        getLang: function () { return global.BG_I18N.getLang(); }
      });

      if (global.BGPlatform) {
        global.BGPlatform.onVisibilityChange(function (hidden) {
          app.visibilityMuted = hidden;
          if (hidden && app.audioCtx && app.audioCtx.state === 'running') {
            app.audioCtx.suspend().catch(function () {});
          }
        });
      }

      bindEvents();
      applyLanguageUI();
      render3DScene();

      if (global.BGPlatform) global.BGPlatform.notifyGameReady();
      global.requestAnimationFrame(frameLoop);
    });
  }

  if (typeof document !== 'undefined') {
    if (document.readyState === 'loading') {
      document.addEventListener('DOMContentLoaded', startApp);
    } else {
      startApp();
    }
  }
})(typeof window !== 'undefined' ? window : globalThis);
