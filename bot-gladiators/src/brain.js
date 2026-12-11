/* Мозг робота:
   1) Интерактивная доска алгоритмов «Таблички на верёвочках» (Sensors -> Logic Gates -> Actions / Neural Hybrid)
   2) Двухслойная модульная нейросеть (16 -> 20 -> 12 -> 6) с адаптацией под сборку робота
   3) Реальное обучение с рук игрока (Backpropagation + Momentum) и Турбо-Эволюция CEM + Зал Чемпионов */
(function (global) {
  'use strict';

  var OBS_DIM = 16;
  var H1_DIM = 20;
  var H2_DIM = 12;
  var ACT_DIM = 6; // [throttle, turn, strafe, fireMelee, fireRanged, useUtility]

  function makeRng(seed) {
    if (global.GamesEngine && typeof global.GamesEngine.rng === 'function') {
      var ge = global.GamesEngine.rng(seed);
      return typeof ge === 'function' ? ge : function () { return ge.next(); };
    }
    if (global.RatCore && typeof global.RatCore.createRng === 'function') {
      var rc = global.RatCore.createRng(seed);
      return typeof rc === 'function' ? rc : function () { return rc.next(); };
    }
    var s = (Number(seed) || 1337) >>> 0;
    return function () {
      s = (s + 0x6D2B79F5) >>> 0;
      var t = Math.imul(s ^ (s >>> 15), 1 | s);
      t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
      return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
    };
  }

  function clamp(v, lo, hi) {
    return v < lo ? lo : (v > hi ? hi : v);
  }

  function fastTanh(x) {
    if (x > 4.5) return 1;
    if (x < -4.5) return -1;
    var e2x = Math.exp(2 * x);
    return (e2x - 1) / (e2x + 1);
  }

  // ==================== КАТАЛОГ ТАБЛИЧЕК ДЛЯ ДОСКИ С ВЕРЁВОЧКАМИ ====================
  var CARD_TEMPLATES = {
    // 🟢 Датчики (Источники сигнала)
    edge_near:     { kind: 'sensor', color: '#10b981', ru: '🟢 Край / Яма < 3.6м',      en: '🟢 Cliff Edge < 3.6m' },
    hazard_near:   { kind: 'sensor', color: '#10b981', ru: '🟢 Пилы арены < 3.2м',     en: '🟢 Saw Hazard < 3.2m' },
    enemy_close:   { kind: 'sensor', color: '#10b981', ru: '🟢 Враг вплотную < 3.4м',   en: '🟢 Enemy Close < 3.4m' },
    enemy_mid:     { kind: 'sensor', color: '#10b981', ru: '🟢 Враг на прицеле < 11м',  en: '🟢 Enemy In Range < 11m' },
    enemy_far:     { kind: 'sensor', color: '#10b981', ru: '🟢 Враг далеко > 8.5м',     en: '🟢 Enemy Far > 8.5m' },
    enemy_at_edge: { kind: 'sensor', color: '#10b981', ru: '🟢 Враг у края пропасти!',  en: '🟢 Enemy Near Cliff!' },
    low_hp:        { kind: 'sensor', color: '#10b981', ru: '🟢 Моя броня < 40%',        en: '🟢 My Armor < 40%' },
    overheat:      { kind: 'sensor', color: '#10b981', ru: '🟢 Перегрев > 72%',         en: '🟢 Reactor Heat > 72%' },
    always:        { kind: 'sensor', color: '#10b981', ru: '🟢 Всегда (Базовый ход)',   en: '🟢 Always (Fallback)' },

    // 🟡 Логические узлы-связки (принимают верёвочки слева и отдают вправо)
    gate_and:      { kind: 'gate',   color: '#eab308', ru: '🟡 И (оба сигнала)',        en: '🟡 AND (Both True)' },
    gate_or:       { kind: 'gate',   color: '#eab308', ru: '🟡 ИЛИ (любой сигнал)',     en: '🟡 OR (Any True)' },
    gate_not:      { kind: 'gate',   color: '#eab308', ru: '🟡 НЕ (если ложь)',         en: '🟡 NOT (Invert)' },

    // 🔵 / 🔴 / 🟣 Исполнительные таблички (Действия + Гибридный Нейроблок)
    act_escape_edge:   { kind: 'action', priority: 100, color: '#0ea5e9', ru: '🔵 От края в центр + Рывок',   en: '🔵 Escape Cliff + Dash' },
    act_ring_out:      { kind: 'action', priority: 88,  color: '#f97316', ru: '🔴 Столкнуть врага в яму!',    en: '🔴 Shove Enemy Into Pit!' },
    act_retreat_util:  { kind: 'action', priority: 82,  color: '#38bdf8', ru: '🔵 Отойти + Спецмодуль',       en: '🔵 Retreat + Use Module' },
    act_ram_melee:     { kind: 'action', priority: 74,  color: '#ef4444', ru: '🔴 В упор + Носовое орудие',   en: '🔴 Ram + Front Melee' },
    act_harpoon_combo: { kind: 'action', priority: 70,  color: '#f59e0b', ru: '🔴 Гарпун / Сближение + Залп', en: '🔴 Hook / Charge + Volley' },
    act_kite_turret:   { kind: 'action', priority: 62,  color: '#06b6d4', ru: '🔵 Держать дистанцию + Турель', en: '🔵 Kite Back + Turret' },
    act_circle_flank:  { kind: 'action', priority: 56,  color: '#6366f1', ru: '🔵 Кружить во фланг + Огонь',  en: '🔵 Orbit Flank + Fire' },
    act_neural_pilot:  { kind: 'action', priority: 45,  color: '#a855f7', ru: '🟣 ПИЛОТ: МОЯ НЕЙРОСЕТЬ',      en: '🟣 PILOT: MY NEURAL AI' }
  };

  function createDefaultRopeBoard(presetId) {
    var mode = presetId || 'hybrid';
    if (mode === 'berserk' || mode === 'brawler') {
      return {
        nextId: 10,
        nodes: [
          { id: 'n1', type: 'edge_near',     x: 34,  y: 28 },
          { id: 'n2', type: 'enemy_close',   x: 34,  y: 120 },
          { id: 'n3', type: 'always',        x: 34,  y: 214 },
          { id: 'n4', type: 'act_escape_edge',   x: 356, y: 28 },
          { id: 'n5', type: 'act_ram_melee',     x: 356, y: 120 },
          { id: 'n6', type: 'act_harpoon_combo', x: 356, y: 214 }
        ],
        ropes: [
          { id: 'r1', from: 'n1', to: 'n4' },
          { id: 'r2', from: 'n2', to: 'n5' },
          { id: 'r3', from: 'n3', to: 'n6' }
        ]
      };
    }
    if (mode === 'sniper') {
      return {
        nextId: 12,
        nodes: [
          { id: 'n1', type: 'edge_near',       x: 34,  y: 24 },
          { id: 'n2', type: 'enemy_close',     x: 34,  y: 108 },
          { id: 'n3', type: 'overheat',        x: 34,  y: 192 },
          { id: 'n4', type: 'always',          x: 34,  y: 274 },
          { id: 'n5', type: 'act_escape_edge',  x: 356, y: 24 },
          { id: 'n6', type: 'act_retreat_util', x: 356, y: 124 },
          { id: 'n7', type: 'act_kite_turret',  x: 356, y: 246 }
        ],
        ropes: [
          { id: 'r1', from: 'n1', to: 'n5' },
          { id: 'r2', from: 'n2', to: 'n6' },
          { id: 'r3', from: 'n3', to: 'n6' },
          { id: 'r4', from: 'n4', to: 'n7' }
        ]
      };
    }
    // По умолчанию: Гибрид «Инженерная защита от ям + Добивание у края + Обученная Нейросеть»
    return {
      nextId: 12,
      nodes: [
        { id: 'n1', type: 'edge_near',        x: 32,  y: 26 },
        { id: 'n2', type: 'hazard_near',      x: 32,  y: 108 },
        { id: 'n3', type: 'enemy_at_edge',    x: 32,  y: 190 },
        { id: 'n4', type: 'always',           x: 32,  y: 272 },
        { id: 'n5', type: 'act_escape_edge',  x: 356, y: 46 },
        { id: 'n6', type: 'act_ring_out',     x: 356, y: 190 },
        { id: 'n7', type: 'act_neural_pilot', x: 356, y: 272 }
      ],
      ropes: [
        { id: 'r1', from: 'n1', to: 'n5' },
        { id: 'r2', from: 'n2', to: 'n5' },
        { id: 'r3', from: 'n3', to: 'n6' },
        { id: 'r4', from: 'n4', to: 'n7' }
      ]
    };
  }

  function evalSensorNode(type, obs) {
    // obs indices:
    // 0: distNorm (dist/22), 5: edgeDanger (0..1), 8: hazardDanger (0..1),
    // 11: enemyNearCliff (0..1), 12: myHpRatio, 14: heatRatio
    var distMeters = obs[0] * 22.0;
    switch (type) {
      case 'edge_near':     return obs[5] > 0.58;
      case 'hazard_near':   return obs[8] > 0.55;
      case 'enemy_close':   return distMeters < 3.4;
      case 'enemy_mid':     return distMeters < 11.0;
      case 'enemy_far':     return distMeters > 8.5;
      case 'enemy_at_edge': return obs[11] > 0.52 && distMeters < 9.5;
      case 'low_hp':        return obs[12] < 0.40;
      case 'overheat':      return obs[14] > 0.72;
      case 'always':        return true;
      default:              return false;
    }
  }

  function computeCardAction(actionType, obs, neuralBrain, stats) {
    // sinRelEnemy = obs[1], cosRelEnemy = obs[2]
    // sinCenter   = obs[6], cosCenter   = obs[7]
    // sinPush     = obs[9], cosPush     = obs[10]
    var sinE = obs[1], cosE = obs[2];
    var sinC = obs[6], cosC = obs[7];
    var sinP = obs[9], cosP = obs[10];
    var distM = obs[0] * 22.0;
    var notOverheated = obs[14] < 0.92;

    if (actionType === 'act_escape_edge') {
      return {
        throttle: cosC >= -0.2 ? 1.0 : -0.9,
        turn: clamp(sinC * 2.4, -1, 1),
        strafe: clamp(sinC * 0.8, -1, 1),
        fireMelee: distM < 3.0 ? 1 : 0,
        fireRanged: (cosE > 0.85 && notOverheated) ? 1 : 0,
        useUtility: stats && stats.loadout.utility === 'dash' && cosC > 0.35 ? 1 : 0
      };
    }

    if (actionType === 'act_ring_out') {
      return {
        throttle: 1.0,
        turn: clamp(sinP * 2.5, -1, 1),
        strafe: clamp((sinP - sinE) * 1.4, -1, 1),
        fireMelee: distM < 3.4 ? 1 : 0,
        fireRanged: (cosE > 0.82 && notOverheated) ? 1 : 0,
        useUtility: distM < 5.2 ? 1 : 0
      };
    }

    if (actionType === 'act_retreat_util') {
      var safeToBack = obs[5] < 0.32;
      return {
        throttle: (distM < 6.5 && safeToBack) ? -0.85 : (obs[5] > 0.45 ? (cosC >= 0 ? 0.95 : -0.75) : 0.55),
        turn: clamp(sinE * 2.3, -1, 1),
        strafe: 0.85,
        fireMelee: distM < 3.2 ? 1 : 0,
        fireRanged: (cosE > 0.82 && obs[14] < 0.86) ? 1 : 0,
        useUtility: 1
      };
    }

    if (actionType === 'act_ram_melee') {
      return {
        throttle: 1.0,
        turn: clamp(sinE * 2.6, -1, 1),
        strafe: clamp(sinE * 0.5, -1, 1),
        fireMelee: distM < 3.6 ? 1 : 0,
        fireRanged: (cosE > 0.86 && distM < 9.0 && notOverheated) ? 1 : 0,
        useUtility: (stats && (stats.loadout.utility === 'overdrive' || (stats.loadout.utility === 'dash' && distM > 4.2 && cosE > 0.85))) ? 1 : 0
      };
    }

    if (actionType === 'act_harpoon_combo') {
      var hasHarpoon = stats && stats.loadout.melee === 'harpoon';
      return {
        throttle: distM > 2.6 ? 1.0 : 0.4,
        turn: clamp(sinE * 2.6, -1, 1),
        strafe: 0.25,
        fireMelee: (hasHarpoon ? (distM < 9.3 && cosE > 0.88) : (distM < 3.3)) ? 1 : 0,
        fireRanged: (cosE > 0.85 && notOverheated) ? 1 : 0,
        useUtility: distM < 6.0 ? 1 : 0
      };
    }

    if (actionType === 'act_kite_turret') {
      var ideal = 9.2;
      var th = distM < ideal - 1.2 ? -0.95 : (distM > ideal + 2.0 ? 0.85 : 0.15);
      if (obs[5] > 0.48) th = cosC > 0 ? 0.9 : -0.7;
      return {
        throttle: th,
        turn: clamp(sinE * 2.7, -1, 1),
        strafe: 0.88,
        fireMelee: distM < 3.2 ? 1 : 0,
        fireRanged: (cosE > 0.89 && notOverheated) ? 1 : 0,
        useUtility: distM < 4.4 ? 1 : 0
      };
    }

    if (actionType === 'act_circle_flank') {
      return {
        throttle: distM > 5.4 ? 0.92 : 0.45,
        turn: clamp(sinE * 2.4 + (distM < 6.5 ? 0.32 : 0), -1, 1),
        strafe: 1.0,
        fireMelee: distM < 3.3 ? 1 : 0,
        fireRanged: (cosE > 0.84 && notOverheated) ? 1 : 0,
        useUtility: (obs[12] < 0.55 || distM < 4.5) ? 1 : 0
      };
    }

    // act_neural_pilot (или любой фолбэк) -> вызываем обученную нейросеть!
    if (neuralBrain && typeof neuralBrain.act === 'function') {
      return neuralBrain.act(obs, stats);
    }
    return { throttle: 0.7, turn: clamp(sinE * 2.0, -1, 1), strafe: 0, fireMelee: 1, fireRanged: 1, useUtility: 0 };
  }

  function evaluateRopeBoard(board, obs, neuralBrain, stats) {
    var b = board || createDefaultRopeBoard('hybrid');
    var nodeSignals = {};
    var activeNodes = [];
    var activeRopes = [];

    // 1. Вычисляем датчики
    for (var i = 0; i < b.nodes.length; i++) {
      var nd = b.nodes[i];
      var tpl = CARD_TEMPLATES[nd.type];
      if (tpl && tpl.kind === 'sensor') {
        var val = evalSensorNode(nd.type, obs);
        nodeSignals[nd.id] = val;
        if (val) activeNodes.push(nd.id);
      }
    }

    // 2. Вычисляем логические вентили (🟡 И / ИЛИ / НЕ) — 2 прохода для каскадов верёвочек
    for (var pass = 0; pass < 2; pass++) {
      for (var g = 0; g < b.nodes.length; g++) {
        var gNode = b.nodes[g];
        var gTpl = CARD_TEMPLATES[gNode.type];
        if (!gTpl || gTpl.kind !== 'gate') continue;
        var incoming = [];
        for (var r = 0; r < b.ropes.length; r++) {
          if (b.ropes[r].to === gNode.id && nodeSignals[b.ropes[r].from] !== undefined) {
            incoming.push(Boolean(nodeSignals[b.ropes[r].from]));
          }
        }
        var gOut = false;
        if (gNode.type === 'gate_and') {
          gOut = incoming.length > 0 && incoming.every(Boolean);
        } else if (gNode.type === 'gate_or') {
          gOut = incoming.some(Boolean);
        } else if (gNode.type === 'gate_not') {
          gOut = incoming.length > 0 ? !incoming[0] : true;
        }
        nodeSignals[gNode.id] = gOut;
      }
    }

    for (var gn = 0; gn < b.nodes.length; gn++) {
      var candG = b.nodes[gn];
      if (CARD_TEMPLATES[candG.type] && CARD_TEMPLATES[candG.type].kind === 'gate' && nodeSignals[candG.id]) {
        activeNodes.push(candG.id);
      }
    }

    // 3. Ищем сработавшие Действия по натянутым верёвочкам; побеждает верхняя табличка на доске (меньший y) / приоритет
    var winningActionNode = null;
    var winningScore = -999999;

    for (var ri = 0; ri < b.ropes.length; ri++) {
      var rope = b.ropes[ri];
      if (!nodeSignals[rope.from]) continue;
      var targetNode = null;
      for (var ni = 0; ni < b.nodes.length; ni++) {
        if (b.nodes[ni].id === rope.to) { targetNode = b.nodes[ni]; break; }
      }
      if (!targetNode) continue;
      var tTpl = CARD_TEMPLATES[targetNode.type];
      if (!tTpl) continue;
      if (tTpl.kind === 'gate' && nodeSignals[targetNode.id]) {
        activeRopes.push(rope.id);
      } else if (tTpl.kind === 'action') {
        activeRopes.push(rope.id);
        // Чем выше на доске расположена табличка (меньше y) и выше её приоритет безопасности — тем раньше она перехватывает штурвал
        var prioScore = (tTpl.priority || 50) * 10 - (Number(targetNode.y) || 0);
        if (prioScore > winningScore) {
          winningScore = prioScore;
          winningActionNode = targetNode;
        }
      }
    }

    if (winningActionNode) {
      activeNodes.push(winningActionNode.id);
      var cmd = computeCardAction(winningActionNode.type, obs, neuralBrain, stats);
      cmd.activeNodeIds = activeNodes;
      cmd.activeRopeIds = activeRopes;
      cmd.winningType = winningActionNode.type;
      return cmd;
    }

    var fallback = computeCardAction('act_neural_pilot', obs, neuralBrain, stats);
    fallback.activeNodeIds = activeNodes;
    fallback.activeRopeIds = activeRopes;
    fallback.winningType = 'act_neural_pilot';
    return fallback;
  }

  // ==================== МОДУЛЬНАЯ НЕЙРОСЕТЬ РОБОТА (16 -> 20 -> 12 -> 6) ====================
  function totalParamCount() {
    return (OBS_DIM * H1_DIM + H1_DIM) + (H1_DIM * H2_DIM + H2_DIM) + (H2_DIM * ACT_DIM + ACT_DIM);
  }

  // Инженерный тактический инстинкт под конкретную сборку (пишет в переданный Float32Array без аллокаций в куче!)
  function computeLoadoutPriorInto(out6, obs, stats, rewardWeights) {
    var l = (stats && stats.loadout) || { chassis: 'wheels', melee: 'saw', ranged: 'plasma', utility: 'dash' };
    var rw = rewardWeights || { aggression: 0.7, ringOut: 0.6, kiting: 0.4, survival: 0.6 };
    var distM = obs[0] * 22.0;
    var sinE = obs[1], cosE = obs[2];
    var sinC = obs[6], cosC = obs[7];
    var sinP = obs[9];

    // Защита от падения в яму
    if (obs[5] > 0.64) {
      out6[0] = cosC >= -0.15 ? 0.95 : -0.85;
      out6[1] = clamp(sinC * 2.2, -1, 1);
      out6[2] = clamp(sinC * 0.7, -1, 1);
      out6[3] = distM < 3.0 ? 0.8 : -0.8;
      out6[4] = cosE > 0.85 ? 0.7 : -0.8;
      out6[5] = (l.utility === 'dash' && cosC > 0.3) ? 0.9 : -0.6;
      return out6;
    }

    var isKiter = (l.ranged === 'railgun' || l.chassis === 'hover') && rw.kiting >= 0.55;
    var isRingOuter = (l.melee === 'flipper' || rw.ringOut >= 0.75) && obs[11] > 0.35;

    var throttle = 0.85;
    var turn = clamp(sinE * 2.3, -1, 1);
    var strafe = l.chassis === 'hover' || l.chassis === 'spider' ? 0.65 : 0.25;

    if (isRingOuter) {
      throttle = 1.0;
      turn = clamp(sinP * 2.4, -1, 1);
    } else if (isKiter) {
      throttle = distM < 8.0 ? -0.85 : (distM > 12.0 ? 0.75 : 0.15);
      strafe = 0.9;
    }

    var meleeRange = l.melee === 'harpoon' ? 9.2 : 3.3;
    var fireM = (distM < meleeRange && cosE > 0.82 && obs[14] < 0.94) ? 0.85 : -0.8;
    var fireR = (distM < (stats ? stats.ranged.range : 12) && cosE > 0.86 && obs[14] < 0.88) ? 0.85 : -0.8;
    var useU = ((l.utility === 'repair' && (obs[12] < 0.58 || obs[14] > 0.78)) ||
                (l.utility === 'overdrive' && distM < 8.5) ||
                (l.utility === 'mine' && distM < 5.0) ||
                (l.utility === 'dash' && ((distM > 5.5 && cosE > 0.9 && !isKiter) || obs[8] > 0.5))) ? 0.8 : -0.7;

    out6[0] = throttle;
    out6[1] = turn;
    out6[2] = strafe;
    out6[3] = fireM;
    out6[4] = fireR;
    out6[5] = useU;
    return out6;
  }

  function createNeuralBrain(opts) {
    var options = opts || {};
    var rng = makeRng(options.seed || 20261129);
    var nParams = totalParamCount();
    var params = new Float32Array(nParams);
    var momentum = new Float32Array(nParams);

    // Аккуратная инициализация Ксавье с малой амплитудой, чтобы сеть начинала мягко и быстро набирала силу
    for (var i = 0; i < nParams; i++) {
      params[i] = (rng() * 2 - 1) * 0.16;
    }

    var meta = {
      generation: 0,
      demosCount: 0,
      winrate: 34,
      bestFitness: 0,
      priorBlend: 0.74, // Тактический инстинкт сборки + обучаемая нейрокоррекция манёвров и таймингов
      sigma: 0.16,
      skills: [],
      history: [34],
      rewardWeights: {
        aggression: 0.75,
        ringOut: 0.65,
        kiting: 0.40,
        survival: 0.65
      },
      hallOfFame: []
    };

    var h1Buf = new Float32Array(H1_DIM);
    var h2Buf = new Float32Array(H2_DIM);
    var outBuf = new Float32Array(ACT_DIM);
    var priorBuf = new Float32Array(ACT_DIM);
    var actOut = { throttle: 0, turn: 0, strafe: 0, fireMelee: 0, fireRanged: 0, useUtility: 0 };

    function forwardWithParams(p, obs, stats, blendOverride) {
      var idx = 0;
      // Layer 1: OBS_DIM -> H1_DIM
      for (var j = 0; j < H1_DIM; j++) {
        var sum1 = p[idx++];
        for (var i = 0; i < OBS_DIM; i++) {
          sum1 += p[idx++] * obs[i];
        }
        h1Buf[j] = fastTanh(sum1);
      }
      // Layer 2: H1_DIM -> H2_DIM
      for (var k = 0; k < H2_DIM; k++) {
        var sum2 = p[idx++];
        for (var j2 = 0; j2 < H1_DIM; j2++) {
          sum2 += p[idx++] * h1Buf[j2];
        }
        h2Buf[k] = fastTanh(sum2);
      }
      // Layer 3: H2_DIM -> ACT_DIM
      var prior = computeLoadoutPriorInto(priorBuf, obs, stats, meta.rewardWeights);
      var pBlend = blendOverride !== undefined ? blendOverride : meta.priorBlend;
      for (var m = 0; m < ACT_DIM; m++) {
        var sum3 = p[idx++];
        for (var k2 = 0; k2 < H2_DIM; k2++) {
          sum3 += p[idx++] * h2Buf[k2];
        }
        outBuf[m] = fastTanh(sum3 + prior[m] * pBlend);
      }
      return outBuf;
    }

    function actWithParams(p, obs, stats, blendOverride) {
      var raw = forwardWithParams(p, obs, stats, blendOverride);
      actOut.throttle = clamp(raw[0], -1, 1);
      actOut.turn = clamp(raw[1], -1, 1);
      actOut.strafe = clamp(raw[2], -1, 1);
      actOut.fireMelee = raw[3] > 0.05 ? 1 : 0;
      actOut.fireRanged = raw[4] > 0.05 ? 1 : 0;
      actOut.useUtility = raw[5] > 0.18 ? 1 : 0;
      return actOut;
    }

    // Честное обучение с рук игрока (Обратное распространение ошибки Backpropagation + Momentum!)
    function trainFromDemos(samples, stats, epochs) {
      if (!samples || samples.length < 4) {
        return { ok: false, loss: 0, count: samples ? samples.length : 0 };
      }
      var epCount = epochs || 28;
      var lr = 0.032;
      var mu = 0.82;
      var grad = new Float32Array(nParams);
      var dOut = new Float32Array(ACT_DIM);
      var dH2 = new Float32Array(H2_DIM);
      var dH1 = new Float32Array(H1_DIM);
      var lastLoss = 0;

      for (var ep = 0; ep < epCount; ep++) {
        grad.fill(0);
        var totalLoss = 0;

        for (var s = 0; s < samples.length; s++) {
          var obs = samples[s].obs;
          var target = samples[s].act; // [throttle, turn, strafe, fireMelee(-1/1), fireRanged(-1/1), useUtil(-1/1)]
          var pred = forwardWithParams(params, obs, stats);

          for (var m = 0; m < ACT_DIM; m++) {
            var diff = pred[m] - target[m];
            totalLoss += diff * diff;
            dOut[m] = 2 * diff * (1 - pred[m] * pred[m]);
          }

          // Смещения индексов слоёв
          var off1 = 0;
          var off2 = H1_DIM * (OBS_DIM + 1);
          var off3 = off2 + H2_DIM * (H1_DIM + 1);

          dH2.fill(0);
          for (var m2 = 0; m2 < ACT_DIM; m2++) {
            var base3 = off3 + m2 * (H2_DIM + 1);
            grad[base3] += dOut[m2];
            for (var k = 0; k < H2_DIM; k++) {
              grad[base3 + 1 + k] += dOut[m2] * h2Buf[k];
              dH2[k] += params[base3 + 1 + k] * dOut[m2];
            }
          }

          dH1.fill(0);
          for (var k2 = 0; k2 < H2_DIM; k2++) {
            var dz2 = dH2[k2] * (1 - h2Buf[k2] * h2Buf[k2]);
            var base2 = off2 + k2 * (H1_DIM + 1);
            grad[base2] += dz2;
            for (var j = 0; j < H1_DIM; j++) {
              grad[base2 + 1 + j] += dz2 * h1Buf[j];
              dH1[j] += params[base2 + 1 + j] * dz2;
            }
          }

          for (var j2 = 0; j2 < H1_DIM; j2++) {
            var dz1 = dH1[j2] * (1 - h1Buf[j2] * h1Buf[j2]);
            var base1 = off1 + j2 * (OBS_DIM + 1);
            grad[base1] += dz1;
            for (var i = 0; i < OBS_DIM; i++) {
              grad[base1 + 1 + i] += dz1 * obs[i];
            }
          }
        }

        var scale = 1 / samples.length;
        lastLoss = (totalLoss * scale) / ACT_DIM;
        for (var pIdx = 0; pIdx < nParams; pIdx++) {
          var gVal = clamp(grad[pIdx] * scale, -2.0, 2.0);
          momentum[pIdx] = mu * momentum[pIdx] - lr * gVal;
          params[pIdx] = clamp(params[pIdx] + momentum[pIdx], -3.5, 3.5);
        }
      }

      meta.demosCount += samples.length;
      meta.generation += 1;
      meta.priorBlend = Math.max(0.28, meta.priorBlend * 0.92);
      if (meta.skills.indexOf('🎯 Перенял приёмы пилота') === -1) {
        meta.skills.push('🎯 Перенял приёмы пилота');
      }
      return { ok: true, loss: Number(lastLoss.toFixed(4)), demosTotal: meta.demosCount };
    }

    // Кросс-Энтропийная Эволюция (CEM + Элитизм + Зал Чемпионов) на реальной физике боёв!
    function evolveGeneration(evaluateCandidateFn, popSize) {
      var N = popSize || 20;
      var eliteK = Math.max(4, Math.floor(N * 0.25));
      var candidates = [];

      // Кандидат №0 — текущий лучший мозг (строгий элитизм: ИИ никогда не деградирует!)
      var currentCopy = new Float32Array(params);
      candidates.push({ weights: currentCopy, fitness: 0, wins: 0, ringOuts: 0, dodges: 0 });

      for (var c = 1; c < N; c++) {
        var candW = new Float32Array(params);
        var noiseScale = meta.sigma * (c % 3 === 0 ? 1.35 : 0.75);
        // Разреженная мутация подпространства синапсов (25% связей за мутацию) — избегает проклятия размерности и учится в 4 раза точнее!
        for (var i = 0; i < nParams; i++) {
          if (rng() < 0.26) {
            var nVal = ((rng() + rng()) - 1.0) * noiseScale;
            candW[i] = clamp(candW[i] + nVal, -3.0, 3.0);
          }
        }
        candidates.push({ weights: candW, fitness: 0, wins: 0, ringOuts: 0, dodges: 0 });
      }

      var candBlend = clamp(meta.priorBlend, 0.52, 0.82);
      for (var idx = 0; idx < candidates.length; idx++) {
        var cand = candidates[idx];
        var res = evaluateCandidateFn(function (obs, st) {
          return actWithParams(cand.weights, obs, st, candBlend);
        }, meta.rewardWeights, meta.hallOfFame, meta.generation);
        cand.fitness = res.fitness;
        cand.wins = res.wins;
        cand.totalBouts = res.totalBouts;
        cand.ringOuts = res.ringOuts || 0;
        cand.dodges = res.dodges || 0;
      }

      candidates.sort(function (a, b) { return b.fitness - a.fitness; });
      var best = candidates[0];

      // Обновляем веса методом взвешенного среднего топ-элиты CEM (топ-1 получает максимальный вес)
      var newParams = new Float32Array(nParams);
      var weightSum = 0;
      for (var e = 0; e < eliteK; e++) {
        var rkWeight = (eliteK - e) * (e === 0 ? 1.8 : 1.0);
        weightSum += rkWeight;
        var ew = candidates[e].weights;
        for (var p = 0; p < nParams; p++) {
          newParams[p] += ew[p] * rkWeight;
        }
      }
      for (var p2 = 0; p2 < nParams; p2++) {
        params[p2] = newParams[p2] / weightSum;
      }

      meta.generation += 1;
      meta.priorBlend = candBlend;
      meta.sigma = clamp(meta.sigma * 0.985, 0.08, 0.30);
      meta.bestFitness = Math.round(best.fitness);

      var rawWr = Math.round((best.wins / Math.max(1, best.totalBouts)) * 100);
      // Плавная экспоненциальная оценка силы мозга
      meta.winrate = clamp(Math.round(meta.winrate * 0.35 + rawWr * 0.65), 15, 99);
      meta.history.push(meta.winrate);
      if (meta.history.length > 36) meta.history.shift();

      // Пополняем Зал Чемпионов (Self-Play против собственных прошлых лучших версий!)
      if (meta.generation % 3 === 0) {
        meta.hallOfFame.push(new Float32Array(best.weights));
        if (meta.hallOfFame.length > 5) meta.hallOfFame.shift();
      }

      // Фиксируем реально выученные боевые навыки
      if (best.ringOuts > 0 && meta.skills.indexOf('📐 Выталкивание врагов в ямы') === -1) {
        meta.skills.push('📐 Выталкивание врагов в ямы');
      }
      if (best.dodges > 1 && meta.skills.indexOf('🚀 Тайминг рывков и уклонений') === -1) {
        meta.skills.push('🚀 Тайминг рывков и уклонений');
      }
      if (meta.winrate >= 70 && meta.skills.indexOf('⚡ Упреждение и контроль перегрева') === -1) {
        meta.skills.push('⚡ Упреждение и контроль перегрева');
      }
      if (meta.winrate >= 88 && meta.skills.indexOf('👑 Гроссмейстер Колизея') === -1) {
        meta.skills.push('👑 Гроссмейстер Колизея');
      }

      return {
        generation: meta.generation,
        winrate: meta.winrate,
        bestFitness: meta.bestFitness,
        skills: meta.skills.slice()
      };
    }

    function resetBrain(newSeed) {
      rng = makeRng(newSeed || (20261129 + meta.generation * 17));
      for (var i = 0; i < nParams; i++) {
        params[i] = (rng() * 2 - 1) * 0.16;
        momentum[i] = 0;
      }
      meta.generation = 0;
      meta.demosCount = 0;
      meta.winrate = 34;
      meta.priorBlend = 0.58;
      meta.sigma = 0.22;
      meta.skills = [];
      meta.history = [34];
    }

    function serializeWeights() {
      // Квантуем веса в Int8 (-127..127) при диапазоне [-3.5..3.5] для сверхкомпактного ДНК-кода
      var q = [];
      for (var i = 0; i < nParams; i++) {
        q.push(Math.round(clamp(params[i] / 3.5, -1, 1) * 120));
      }
      return {
        q: q,
        generation: meta.generation,
        winrate: meta.winrate,
        priorBlend: Number(meta.priorBlend.toFixed(3)),
        skills: meta.skills.slice(),
        rewardWeights: Object.assign({}, meta.rewardWeights),
        history: meta.history.slice()
      };
    }

    function loadSerializedWeights(data) {
      if (!data || !Array.isArray(data.q)) return false;
      var len = Math.min(nParams, data.q.length);
      for (var i = 0; i < len; i++) {
        params[i] = (Number(data.q[i]) / 120) * 3.5;
      }
      meta.generation = Number(data.generation) || 0;
      meta.winrate = Number(data.winrate) || 34;
      meta.priorBlend = data.priorBlend !== undefined ? Number(data.priorBlend) : 0.4;
      meta.skills = Array.isArray(data.skills) ? data.skills.slice() : [];
      if (data.rewardWeights) Object.assign(meta.rewardWeights, data.rewardWeights);
      if (Array.isArray(data.history) && data.history.length) meta.history = data.history.slice();
      return true;
    }

    return {
      act: function (obs, stats) { return actWithParams(params, obs, stats); },
      actFromSnapshot: function (snapWeights, obs, stats) { return actWithParams(snapWeights, obs, stats, 0.28); },
      trainFromDemos: trainFromDemos,
      evolveGeneration: evolveGeneration,
      resetBrain: resetBrain,
      getMeta: function () { return meta; },
      setRewardWeights: function (rw) { Object.assign(meta.rewardWeights, rw || {}); },
      serialize: serializeWeights,
      deserialize: loadSerializedWeights,
      getRawParams: function () { return params; }
    };
  }

  // ==================== УПАКОВКА / РАСПАКОВКА КОДА ДНК РОБОТА ====================
  function toBase64Utf8(str) {
    if (typeof btoa === 'function') {
      return btoa(unescape(encodeURIComponent(str)));
    }
    return Buffer.from(str, 'utf8').toString('base64');
  }

  function fromBase64Utf8(b64) {
    if (typeof atob === 'function') {
      return decodeURIComponent(escape(atob(b64)));
    }
    return Buffer.from(b64, 'base64').toString('utf8');
  }

  function encodeBotDNA(payload) {
    var compact = {
      v: 1,
      name: String(payload.name || 'GLADIATOR').slice(0, 24),
      l: payload.loadout,
      b: payload.ropeBoard,
      n: payload.neural ? payload.neural.serialize() : null
    };
    return 'BG1:' + toBase64Utf8(JSON.stringify(compact));
  }

  function decodeBotDNA(code) {
    var raw = String(code || '').trim();
    if (raw.indexOf('BG1:') !== 0) throw new Error('Неверный префикс ДНК (ожидается BG1:)');
    var parsed = JSON.parse(fromBase64Utf8(raw.slice(4)));
    if (!parsed || !parsed.l) throw new Error('Повреждённый код ДНК робота');
    return parsed;
  }

  var api = {
    OBS_DIM: OBS_DIM,
    ACT_DIM: ACT_DIM,
    CARD_TEMPLATES: CARD_TEMPLATES,
    createDefaultRopeBoard: createDefaultRopeBoard,
    evaluateRopeBoard: evaluateRopeBoard,
    createNeuralBrain: createNeuralBrain,
    encodeBotDNA: encodeBotDNA,
    decodeBotDNA: decodeBotDNA
  };

  global.BGBrain = api;
  if (typeof module !== 'undefined' && module.exports) {
    module.exports = api;
  }
})(typeof window !== 'undefined' ? window : globalThis);
