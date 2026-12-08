/* ============================================================
   GTR — игровой клиент (src/game.js)
   ------------------------------------------------------------
   Большая карта, борьба за территории, угон и управление машинами,
   полицейские погони, работа/еда/банк/дела, бизнесы, банды и
   «выбор, который мог не существовать за секунду».

   Случайность и часы — из движка RatCore (GamesEngine.rng/clock),
   ГПСЧ бит-в-бит совпадает с ядром (см. src/core.js).
   ============================================================ */
(function (root) {
  'use strict';

  var CORE = root.RatCityCore;
  var TERRITORY = root.RatCityTerritory;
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
    anim: { walk: 0, phase: 0, facing: 1, dirX: 1, dirY: 0, bob: 0 },
    canvas: null, ctx: null,
    mini: null, mctx: null,
    mapCanvas: null,
    mapOpen: false,
    dpr: 1,
    vw: 0, vh: 0,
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
    blockedAt: null,
    blockedHinted: false,
    // Камера сверху — отдельный слой; транспорт и розыск работают как игровые системы.
    view: 'top',
    stats: { choices: 0, right: 0, earned: 0, spent: 0, crimes: 0, jobs: 0 },
    spawnT: 0,
    timeAccum: 0,
    lastFrame: 0,
    minimapTimer: 0,
    sound: true,
    audioCtx: null,
    trafficAudio: null,
    vehicle: null,
    parkedCars: [],
    stolenTrafficIds: {},
    police: [],
    nearVehicle: null,
    nextVehicleId: 1,
    nextPoliceAt: 0,
    policeEvadedUntil: 0,
    nextPoliceId: 1,
    territory: null,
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
      data.view = 'top';
      data.vehicle = S.vehicle ? packVehicle(S.vehicle) : null;
      data.parkedCars = S.parkedCars.slice(0, 24).map(packVehicle);
      data.stolenTrafficIds = Object.keys(S.stolenTrafficIds).slice(0, 120);
      data.territory = TERRITORY.normalize(S.territory);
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

  // ---------------------------------------------------------------- машины: угон, управление и сохранение
  var CAR_PALETTE = ['#c95b5b', '#5b8ec9', '#c9b25b', '#d8dce0', '#6b6f78'];

  function packVehicle(car) {
    if (!car) return null;
    return {
      id: String(car.id || '').slice(0, 48),
      trafficId: /^traffic-\d+-\d+$/.test(String(car.trafficId || '')) ? car.trafficId : null,
      x: Number(car.x), y: Number(car.y), angle: Number(car.angle) || 0,
      speed: Number(car.speed) || 0,
      color: CAR_PALETTE.indexOf(car.color) >= 0 ? car.color : CAR_PALETTE[1],
    };
  }

  function normalizeVehicle(raw) {
    if (!raw || typeof raw !== 'object') return null;
    var x = Number(raw.x), y = Number(raw.y), angle = Number(raw.angle);
    if (!Number.isFinite(x) || !Number.isFinite(y) || !Number.isFinite(angle)) return null;
    var car = packVehicle({
      id: raw.id || 'parked-car', trafficId: raw.trafficId,
      x: x, y: y, angle: angle,
      speed: Math.max(-220, Math.min(720, Number(raw.speed) || 0)),
      color: raw.color,
    });
    if (!car.id) car.id = 'parked-car';
    return car;
  }

  function resetVehicleState() {
    S.vehicle = null;
    S.parkedCars = [];
    S.stolenTrafficIds = {};
    S.police = [];
    S.nearVehicle = null;
    S.nextVehicleId = 1;
    S.nextPoliceId = 1;
    S.nextPoliceAt = S.simSec + 5;
    S.policeEvadedUntil = 0;
  }

  function restoreVehicleState(saved) {
    resetVehicleState();
    (Array.isArray(saved && saved.stolenTrafficIds) ? saved.stolenTrafficIds : []).slice(0, 120).forEach(function (id) {
      if (/^traffic-\d+-\d+$/.test(String(id))) S.stolenTrafficIds[id] = true;
    });
    S.parkedCars = (Array.isArray(saved && saved.parkedCars) ? saved.parkedCars : [])
      .slice(0, 24).map(normalizeVehicle).filter(function (car) {
        return car && vehicleCanOccupy(car.x, car.y, 36);
      });
    S.parkedCars.forEach(function (car) {
      var match = /^car-(\d+)$/.exec(car.id);
      if (match) S.nextVehicleId = Math.max(S.nextVehicleId, Number(match[1]) + 1);
    });
    S.vehicle = normalizeVehicle(saved && saved.vehicle);
    if (S.vehicle && !vehicleCanOccupy(S.vehicle.x, S.vehicle.y, 36)) S.vehicle = null;
    if (S.vehicle) {
      if (S.vehicle.trafficId) S.stolenTrafficIds[S.vehicle.trafficId] = true;
      var activeMatch = /^car-(\d+)$/.exec(S.vehicle.id);
      if (activeMatch) S.nextVehicleId = Math.max(S.nextVehicleId, Number(activeMatch[1]) + 1);
      S.player.x = S.vehicle.x;
      S.player.y = S.vehicle.y;
    }
  }

  function generatedTraffic() {
    if (!S.render || !S.render.trafficCars || !S.world) return [];
    return S.render.trafficCars(S.world, S.simSec).filter(function (car) {
      return !S.stolenTrafficIds[car.id];
    });
  }

  function nearbyVehicle(maxDistance) {
    if (!S.player || S.vehicle) return null;
    var best = null, bestDistance = maxDistance == null ? 120 : maxDistance;
    generatedTraffic().forEach(function (car) {
      var d = Math.hypot(car.x - S.player.x, car.y - S.player.y);
      if (d < bestDistance) { bestDistance = d; best = Object.assign({}, car, { parked: false }); }
    });
    S.parkedCars.forEach(function (car) {
      var d = Math.hypot(car.x - S.player.x, car.y - S.player.y);
      if (d < bestDistance) { bestDistance = d; best = Object.assign({}, car, { parked: true }); }
    });
    if (best) best.distance = bestDistance;
    return best;
  }

  function mapArtworkBlocked(x, y, radius) {
    if (!S.world || !S.render || typeof S.render.isMapBlocked !== 'function') return null;
    return S.render.isMapBlocked(S.world, x, y, radius);
  }

  function waterBlocked(x, y, clearance) {
    var authoredMapBlocked = mapArtworkBlocked(x, y, clearance || 0);
    if (authoredMapBlocked != null) return authoredMapBlocked;
    if (!CORE.isWater(x, y, S.world.size)) return false;
    var halfDeck = 40 + (clearance || 0);
    return !(S.world.bridges || []).some(function (bridge) {
      return Math.abs(x - bridge.x) <= halfDeck;
    });
  }

  function vehicleCanOccupy(x, y, radius) {
    if (!S.world || !Number.isFinite(x) || !Number.isFinite(y)) return false;
    var bodyRadius = radius == null ? 24 : radius;
    if (x < 80 || y < 80 || x > S.world.size - 80 || y > S.world.size - 80) return false;
    var authoredMapBlocked = mapArtworkBlocked(x, y, bodyRadius);
    if (authoredMapBlocked != null) return !authoredMapBlocked;
    return !waterBlocked(x, y, bodyRadius) &&
      !CORE.blockedByBuilding(x, y, S.world.buildings || [], bodyRadius);
  }

  function carPathClear(car, x, y, traffic) {
    // Огибающий радиус 35 учитывает длину кузова при любом угле.
    if (!vehicleCanOccupy(x, y, 35)) return false;
    var obstacles = S.parkedCars.slice();
    if (S.vehicle && S.vehicle !== car) obstacles.push(S.vehicle);
    S.police.forEach(function (unit) { if (unit !== car) obstacles.push(unit); });
    if (Array.isArray(traffic)) obstacles = obstacles.concat(traffic);
    for (var i = 0; i < obstacles.length; i += 1) {
      var other = obstacles[i];
      if (!other || other.id === car.id) continue;
      // Соседние полосы трафика разделены на 36 единиц: не считать их аварией.
      if (Math.hypot(other.x - x, other.y - y) < 35) return false;
    }
    return true;
  }

  function playerCanExitAt(x, y, ownCar) {
    if (!vehicleCanOccupy(x, y, 16)) return false;
    var obstacles = S.parkedCars.concat(S.police, generatedTraffic());
    return !obstacles.some(function (other) {
      return other.id !== ownCar.id && Math.hypot(other.x - x, other.y - y) < 34;
    });
  }

  function enterVehicle(target) {
    if (!target || !S.player || S.vehicle) return false;
    var trafficId = target.parked ? target.trafficId : target.id;
    var id = target.parked ? target.id : 'car-' + S.nextVehicleId++;
    if (target.parked) S.parkedCars = S.parkedCars.filter(function (car) { return car.id !== target.id; });
    else if (trafficId) S.stolenTrafficIds[trafficId] = true;
    S.vehicle = {
      id: id, trafficId: trafficId || null,
      x: target.x, y: target.y, angle: target.angle || 0,
      speed: 0, color: CAR_PALETTE.indexOf(target.color) >= 0 ? target.color : CAR_PALETTE[1],
    };
    S.player.x = S.vehicle.x;
    S.player.y = S.vehicle.y;
    if (!target.parked) {
      var heatPenalty = 20 * (1 - perkValue('heatDiscount'));
      S.player.heat = Math.min(100, (S.player.heat || 0) + heatPenalty);
      S.nextPoliceAt = Math.min(S.nextPoliceAt > S.simSec ? S.nextPoliceAt : Infinity, S.simSec + 2.5);
    }
    S.nearVehicle = null;
    S.topCam = { x: S.vehicle.x, y: S.vehicle.y };
    UI.toast($('toasts'), target.parked
      ? '🚗 Ты вернулся в свою машину. ↑ газ, ←/→ руль, ↓ тормоз/назад, E — выйти.'
      : '🔑 Угон! ↑ газ, ←/→ руль, ↓ тормоз/задний ход, E — выйти. Уходи от полиции.', 'gold');
    saveGame();
    updateHud(true);
    return true;
  }

  function exitVehicle() {
    if (!S.vehicle || !S.player) return false;
    var car = S.vehicle;
    var sideX = -Math.sin(car.angle), sideY = Math.cos(car.angle);
    var forwardX = Math.cos(car.angle), forwardY = Math.sin(car.angle);
    var exits = [
      { x: car.x + sideX * 46, y: car.y + sideY * 46 },
      { x: car.x - sideX * 46, y: car.y - sideY * 46 },
      { x: car.x - forwardX * 50, y: car.y - forwardY * 50 },
      { x: car.x + forwardX * 50, y: car.y + forwardY * 50 },
    ];
    var exit = exits.find(function (point) { return playerCanExitAt(point.x, point.y, car); });
    if (!exit) {
      UI.toast($('toasts'), '🚗 Здесь тесно — отъедь, чтобы выйти.', '');
      return false;
    }
    S.parkedCars.push({
      id: car.id, trafficId: car.trafficId,
      x: car.x, y: car.y, angle: car.angle, speed: 0, color: car.color,
    });
    S.parkedCars = S.parkedCars.slice(-24);
    S.vehicle = null;
    S.nearVehicle = null;
    S.player.x = exit.x; S.player.y = exit.y;
    S.anim.dirX = forwardX; S.anim.dirY = forwardY;
    S.topCam = { x: exit.x, y: exit.y };
    saveGame();
    updateHud(true);
    UI.toast($('toasts'), 'Ты вышел из машины.', '');
    return true;
  }

  function clampInput(value) { return Math.max(-1, Math.min(1, value)); }

  function updateVehicleControls(dt, ax, ay) {
    var car = S.vehicle;
    if (!car) return false;
    var throttle = clampInput(-ay);
    var steer = clampInput(ax);
    var speed = car.speed;

    // Газ, тормоз и задний ход. Отпущенная педаль даёт инерцию, а не стоп.
    if (throttle > 0.05) {
      if (speed < 0) car.speed = Math.min(0, speed + 900 * dt);
      else car.speed = Math.min(720, speed + 520 * dt);
    } else if (throttle < -0.05) {
      if (speed > 0) car.speed = Math.max(0, speed - 900 * dt);
      else car.speed = Math.max(-220, speed - 350 * dt);
    } else if (speed > 0) {
      car.speed = Math.max(0, speed - 135 * dt);
    } else if (speed < 0) {
      car.speed = Math.min(0, speed + 135 * dt);
    }
    if (Math.abs(car.speed) < 2) car.speed = 0;

    // Чем быстрее едем, тем охотнее машина поворачивает; задний ход инвертирует руль.
    var turnGrip = Math.min(1, Math.abs(car.speed) / 180);
    if (Math.abs(steer) > 0.05 && turnGrip > 0) {
      car.angle += steer * 1.65 * turnGrip * (car.speed < 0 ? -1 : 1) * dt;
      car.angle = Math.atan2(Math.sin(car.angle), Math.cos(car.angle));
    }

    var distance = car.speed * dt;
    var steps = Math.max(1, Math.ceil(Math.abs(distance) / 24));
    var step = distance / steps;
    var dx = Math.cos(car.angle) * step;
    var dy = Math.sin(car.angle) * step;
    var traffic = generatedTraffic();
    var crashedIntoCar = false;
    for (var i = 0; i < steps; i += 1) {
      var nx = car.x + dx, ny = car.y + dy;
      if (carPathClear(car, nx, ny, traffic)) {
        car.x = nx; car.y = ny;
        continue;
      }
      // Стены и вода останавливают кузов; встречная машина гасит скорость и шумит.
      var hitBuildingOrEdge = !vehicleCanOccupy(nx, ny, 35);
      if (!hitBuildingOrEdge) {
        var obstacles = S.parkedCars.concat(S.police, traffic);
        crashedIntoCar = obstacles.some(function (other) {
          return other.id !== car.id && Math.hypot(other.x - nx, other.y - ny) < 35;
        });
      }
      car.speed = 0;
      if (crashedIntoCar && Math.abs(speed) > 360 && S.simSec - (S.lastCrashAt || 0) > 2) {
        S.lastCrashAt = S.simSec;
        S.player.heat = Math.min(100, S.player.heat + 4);
        S.nextPoliceAt = Math.min(S.nextPoliceAt > S.simSec ? S.nextPoliceAt : Infinity, S.simSec + 2);
        UI.toast($('toasts'), '💥 Столкновение! Полиция заметила аварию: розыск +4.', 'bad');
      }
      break;
    }

    S.player.x = car.x; S.player.y = car.y;
    S.anim.dirX = Math.cos(car.angle); S.anim.dirY = Math.sin(car.angle);
    if (Math.abs(S.anim.dirX) > 0.12) S.anim.facing = S.anim.dirX < 0 ? -1 : 1;
    S.visited[CORE.districtAt(car.x, car.y).id] = true;
    return Math.abs(car.speed) > 10;
  }

  function wantedLevel(heat) {
    if (heat >= 80) return 3;
    if (heat >= 50) return 2;
    if (heat >= 15) return 1;
    return 0;
  }

  function spawnPolice(target) {
    var id = 'police-' + S.nextPoliceId++;
    var base = ((S.nextPoliceId * 2.399 + Math.floor(S.simSec)) % (Math.PI * 2));
    var spawn = null;
    for (var i = 0; i < 24; i += 1) {
      var angle = base + i * Math.PI * 2 / 24;
      var radius = 720 + (i % 4) * 110;
      var x = CORE.clamp(target.x + Math.cos(angle) * radius, 120, S.world.size - 120);
      var y = CORE.clamp(target.y + Math.sin(angle) * radius, 120, S.world.size - 120);
      if (vehicleCanOccupy(x, y, 36) && S.police.every(function (unit) {
        return Math.hypot(unit.x - x, unit.y - y) > 100;
      })) { spawn = { x: x, y: y }; break; }
    }
    if (!spawn) {
      var fallback = [
        { x: target.x + 90, y: target.y + 90 }, { x: target.x - 90, y: target.y + 90 },
        { x: target.x + 90, y: target.y - 90 }, { x: target.x - 90, y: target.y - 90 },
      ];
      spawn = fallback.find(function (point) { return vehicleCanOccupy(point.x, point.y, 30); });
    }
    if (!spawn) return false;
    S.police.push({
      id: id, police: true, x: spawn.x, y: spawn.y,
      angle: Math.atan2(target.y - spawn.y, target.x - spawn.x), speed: 0,
      color: '#31517c',
    });
    return true;
  }

  function arrestPlayer() {
    var p = S.player;
    var fine = Math.round(Math.max(0, p.cash) * 0.2);
    p.cash = Math.max(0, p.cash - fine);
    S.stats.spent = (S.stats.spent || 0) + fine;
    p.heat = 0;
    p.health = Math.max(35, p.health - 5);
    // Текущая машина конфискована; игрок остаётся на улице, розыск сброшен.
    S.vehicle = null;
    S.police = [];
    S.nearVehicle = null;
    S.policeEvadedUntil = 0;
    S.nextPoliceAt = S.simSec + 10;
    S.player.x = CORE.clamp(S.player.x, 100, S.world.size - 100);
    S.player.y = CORE.clamp(S.player.y, 100, S.world.size - 100);
    S.topCam = { x: S.player.x, y: S.player.y };
    saveGame();
    updateHud(true);
    UI.toast($('toasts'), '🚔 Поймали! Штраф −' + UI.fmtMoney(fine) + ' ₽, машина конфискована, розыск снят.', 'bad');
  }

  function updatePolice(dt) {
    var p = S.player;
    var level = wantedLevel(p.heat || 0);
    if (!level) {
      S.police = [];
      S.policeEvadedUntil = 0;
      return;
    }
    if (!S.police.length && S.simSec < S.policeEvadedUntil) return;

    var wantedCount = level >= 3 ? 3 : (level >= 2 ? 2 : 1);
    if (S.police.length < wantedCount && S.simSec >= S.nextPoliceAt) {
      var wasEmpty = S.police.length === 0;
      if (spawnPolice(S.vehicle || p)) {
        S.nextPoliceAt = S.simSec + (level >= 3 ? 7 : 10);
        if (wasEmpty) UI.toast($('toasts'), '🚓 Розыск! Патруль преследует тебя — оторвись и спрячься.', 'bad');
      } else {
        S.nextPoliceAt = S.simSec + 3;
      }
    }

    var traffic = generatedTraffic();
    var target = S.vehicle || p;
    var lostAny = false;
    for (var i = S.police.length - 1; i >= 0; i -= 1) {
      var unit = S.police[i];
      var dx = target.x - unit.x, dy = target.y - unit.y;
      var distance = Math.hypot(dx, dy);
      if (distance <= 58) { arrestPlayer(); return; }
      if (distance > 2600) {
        S.police.splice(i, 1);
        lostAny = true;
        continue;
      }
      var desired = Math.atan2(dy, dx);
      var diff = Math.atan2(Math.sin(desired - unit.angle), Math.cos(desired - unit.angle));
      unit.angle += Math.max(-1.35 * dt, Math.min(1.35 * dt, diff));
      unit.speed = Math.min(590, unit.speed + 420 * dt);
      var move = unit.speed * dt;
      var steps = Math.max(1, Math.ceil(move / 28));
      var step = move / steps;
      var moved = false;
      for (var j = 0; j < steps; j += 1) {
        var nx = unit.x + Math.cos(unit.angle) * step;
        var ny = unit.y + Math.sin(unit.angle) * step;
        if (Math.hypot(target.x - nx, target.y - ny) <= 58) {
          arrestPlayer(); return;
        }
        if (carPathClear(unit, nx, ny, traffic)) {
          unit.x = nx; unit.y = ny; moved = true;
          continue;
        }
        // Патруль объезжает квартал: пробует короткий поворот в обе стороны.
        var turn = diff < 0 ? -0.95 : 0.95;
        var alternatives = [unit.angle + turn, unit.angle - turn];
        for (var a = 0; a < alternatives.length; a += 1) {
          var alt = alternatives[a];
          var ax = unit.x + Math.cos(alt) * step;
          var ay = unit.y + Math.sin(alt) * step;
          if (carPathClear(unit, ax, ay, traffic)) {
            unit.angle = alt; unit.x = ax; unit.y = ay; moved = true; break;
          }
        }
        if (!moved) unit.speed *= 0.55;
        break;
      }
      if (Math.hypot(target.x - unit.x, target.y - unit.y) > 2600) {
        S.police.splice(i, 1);
        lostAny = true;
      }
    }
    if (lostAny && !S.police.length) {
      S.policeEvadedUntil = S.simSec + 14;
      S.nextPoliceAt = S.policeEvadedUntil;
      UI.toast($('toasts'), '🏁 Ты оторвался от патруля. Не шуми, пока розыск не исчез.', 'good');
    }
  }

  // ---------------------------------------------------------------- звук
  function getAudioContext() {
    if (!S.sound) return null;
    try {
      if (!S.audioCtx) {
        var AC = root.AudioContext || root.webkitAudioContext;
        if (!AC) return null;
        S.audioCtx = new AC();
      }
      return S.audioCtx;
    } catch (err) { return null; }
  }

  function audioTarget(param, value, ctx, timeConstant) {
    if (!param || !ctx) return;
    try {
      param.cancelScheduledValues(ctx.currentTime);
      param.setTargetAtTime(value, ctx.currentTime, timeConstant || 0.08);
    } catch (err) {
      try { param.value = value; } catch (ignored) { void ignored; }
    }
  }

  /* Компактный Web Audio-мотор: импульсы четырёхцилиндрового двигателя,
     низкий блок и отфильтрованный шум выхлопа. Частота зависит от скорости
     ближайшей машины; громкость и панорама — от её расстояния и стороны.
     Буфера с тяжёлыми аудиофайлами нет, звук работает и офлайн на телефоне. */
  function ensureTrafficAudio() {
    if (!S.sound) return null;
    var ctx = getAudioContext();
    if (!ctx) return null;
    try {
      if (ctx.state === 'suspended' && typeof ctx.resume === 'function') {
        var resumed = ctx.resume();
        if (resumed && typeof resumed.catch === 'function') resumed.catch(function () {});
      }
      if (S.trafficAudio && S.trafficAudio.ctx === ctx) return S.trafficAudio;

      var output = ctx.createGain();
      output.gain.value = 0;
      var panner = typeof ctx.createStereoPanner === 'function' ? ctx.createStereoPanner() : null;
      if (panner) { output.connect(panner); panner.connect(ctx.destination); }
      else output.connect(ctx.destination);

      var pulse = ctx.createOscillator();
      pulse.type = 'sawtooth';
      pulse.frequency.value = 52;
      var exhaustFilter = ctx.createBiquadFilter();
      exhaustFilter.type = 'lowpass';
      exhaustFilter.frequency.value = 340;
      exhaustFilter.Q.value = 0.8;
      var exhaustGain = ctx.createGain();
      exhaustGain.gain.value = 0.32;
      pulse.connect(exhaustFilter); exhaustFilter.connect(exhaustGain); exhaustGain.connect(output);

      var rumble = ctx.createOscillator();
      rumble.type = 'triangle';
      rumble.frequency.value = 26;
      var rumbleFilter = ctx.createBiquadFilter();
      rumbleFilter.type = 'lowpass';
      rumbleFilter.frequency.value = 130;
      var rumbleGain = ctx.createGain();
      rumbleGain.gain.value = 0.55;
      rumble.connect(rumbleFilter); rumbleFilter.connect(rumbleGain); rumbleGain.connect(output);

      var hissSource = ctx.createBufferSource();
      var noiseBuffer = ctx.createBuffer(1, Math.max(1, Math.floor(ctx.sampleRate * 0.25)), ctx.sampleRate);
      var noiseData = noiseBuffer.getChannelData(0);
      for (var i = 0; i < noiseData.length; i += 1) noiseData[i] = (Math.random() * 2 - 1) * 0.35;
      hissSource.buffer = noiseBuffer;
      hissSource.loop = true;
      var hissFilter = ctx.createBiquadFilter();
      hissFilter.type = 'lowpass';
      hissFilter.frequency.value = 850;
      var hissGain = ctx.createGain();
      hissGain.gain.value = 0.1;
      hissSource.connect(hissFilter); hissFilter.connect(hissGain); hissGain.connect(output);

      pulse.start(); rumble.start(); hissSource.start();
      S.trafficAudio = {
        ctx: ctx, output: output, panner: panner,
        pulse: pulse, rumble: rumble, hissFilter: hissFilter,
        lastCarId: null, lastDistance: null,
      };
      return S.trafficAudio;
    } catch (err) {
      S.trafficAudio = null;
      return null;
    }
  }

  function updateTrafficAudio(cars, dt) {
    var audio = S.trafficAudio;
    if (!audio || !audio.ctx) return;
    var ctx = audio.ctx;
    var volume = 0;
    var pan = 0;
    var rpm = 850;
    var closest = null;
    var distance = Infinity;
    var p = S.player;

    if (S.sound && p && !document.hidden && Array.isArray(cars)) {
      for (var i = 0; i < cars.length; i += 1) {
        var car = cars[i];
        var d = Math.hypot(car.x - p.x, car.y - p.y);
        if (d < distance) { distance = d; closest = car; }
      }
    }

    if (closest && distance < 1500) {
      var falloff = 1 - distance / 1500;
      volume = 0.11 * falloff * falloff;
      pan = Math.max(-1, Math.min(1, (closest.x - p.x) / 900));
      var radialSpeed = 0;
      if (audio.lastCarId === closest.id && audio.lastDistance != null && dt > 0.001 && dt < 0.15) {
        radialSpeed = Math.max(-24, Math.min(24, (audio.lastDistance - distance) / dt));
      }
      var carIndex = Number(String(closest.id).split('-').pop()) || 0;
      var throttle = Math.sin((S.simSec || 0) * 0.75 + carIndex * 0.13);
      rpm = Math.max(750, Math.min(3800, 900 + closest.speed * 25 + radialSpeed * 9 + throttle * 95));
      audio.lastCarId = closest.id;
      audio.lastDistance = distance;
    } else {
      audio.lastCarId = null;
      audio.lastDistance = null;
    }

    audioTarget(audio.output.gain, volume, ctx, 0.12);
    if (audio.panner) audioTarget(audio.panner.pan, pan, ctx, 0.12);
    audioTarget(audio.pulse.frequency, rpm / 30, ctx, 0.09);
    audioTarget(audio.rumble.frequency, rpm / 60, ctx, 0.09);
    audioTarget(audio.hissFilter.frequency, 500 + rpm * 0.12, ctx, 0.12);
  }

  function setSoundEnabled(enabled) {
    S.sound = !!enabled;
    var hudButton = $('btn-sound');
    if (hudButton) {
      hudButton.textContent = S.sound ? '🔊' : '🔇';
      hudButton.setAttribute('aria-pressed', S.sound ? 'true' : 'false');
    }
    var menuButton = $('menu-sound');
    if (menuButton) menuButton.setAttribute('aria-pressed', S.sound ? 'true' : 'false');
    var menuLabel = $('menu-sound-label');
    if (menuLabel) menuLabel.textContent = (S.sound ? '🔊' : '🔇') + ' Звук двигателя';
    var menuState = $('menu-sound-state');
    if (menuState) menuState.textContent = S.sound ? 'вкл' : 'выкл';
    if (S.sound) ensureTrafficAudio();
    else updateTrafficAudio([], 0.016);
    return S.sound;
  }

  function beep(freq, durMs, type, gainVal) {
    if (!S.sound) return;
    try {
      var ctx = getAudioContext();
      if (!ctx) return;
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

  function districtControl(districtId) {
    return TERRITORY && S.territory ? TERRITORY.get(S.territory, districtId) : null;
  }

  function ownsDistrict(districtId) {
    var control = districtControl(districtId);
    return !!(control && S.player && control.owner === S.player.gangId);
  }

  function localCrimeRisk(crime, districtId) {
    return CORE.clamp(crime.risk + (ownsDistrict(districtId) ? -0.06 : 0.06), 0.05, 0.85);
  }

  function localCrimeHeatMultiplier(districtId) {
    return ownsDistrict(districtId) ? 0.8 : 1.15;
  }

  function gainDistrictInfluence(districtId, points, activity) {
    if (!S.player || !TERRITORY || !S.territory) return null;
    var id = districtId || CORE.districtAt(S.player.x, S.player.y).id;
    var result = TERRITORY.addInfluence(S.territory, id, S.player.gangId, points);
    if (!result.ok) return result;
    if (result.captured) {
      var district = CORE.MAP.districts.filter(function (d) { return d.id === id; })[0];
      var faction = gang();
      var reward = 250;
      S.player.cash += reward;
      S.player.respect = Math.min(999, (S.player.respect || 0) + 12);
      S.stats.earned = (S.stats.earned || 0) + reward;
      CORE.clampStats(S.player);
      sfx('cash');
      UI.toast($('toasts'), '🏁 «' + faction.name + '» захватили район «' + (district ? district.name : id) + '»! +' + UI.fmtMoney(reward) + ' ₽ и уважение.', 'gold');
      saveGame();
    }
    updateHud(true);
    void activity;
    return result;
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

    // Пешком: WASD/стрелки или стик дают свободное движение по X/Y.
    // За рулём: вертикаль — газ/тормоз, горизонталь — руль.
    var ax = 0, ay = 0;
    if (S.keys['w'] || S.keys['arrowup']) ay -= 1;
    if (S.keys['s'] || S.keys['arrowdown']) ay += 1;
    if (S.keys['a'] || S.keys['arrowleft']) ax -= 1;
    if (S.keys['d'] || S.keys['arrowright']) ax += 1;
    ax += S.joy.x; ay += S.joy.y;
    var len = Math.hypot(ax, ay);
    var moved = false;
    if (!S.vehicle && len > 1) { ax /= len; ay /= len; }
    if (S.vehicle) {
      moved = updateVehicleControls(dt, ax, ay);
      len = Math.min(1, Math.abs(S.vehicle.speed) / 500);
    } else {
      moved = len > 0.05;
      if (moved) {
        var tired = p.energy <= 0 ? 0.45 : 1;
        var speed = 560 * tired * (1 + perkValue('lootBonus') * 0.1);
        var buildings = S.world.buildings || [];
        // Радиус тела — 16: крыса не влезает в стену и может скользить вдоль неё.
        function free(x, y) {
          var authoredMapBlocked = mapArtworkBlocked(x, y, 16);
          if (authoredMapBlocked != null) return !authoredMapBlocked;
          return !waterBlocked(x, y, 16) && !CORE.blockedByBuilding(x, y, buildings, 16);
        }
        var stepX = ax * speed * dt;
        var stepY = ay * speed * dt;
        var beforeX = p.x, beforeY = p.y;
        if (free(p.x + stepX, p.y)) p.x = CORE.clamp(p.x + stepX, 80, S.world.size - 80);
        if (free(p.x, p.y + stepY)) p.y = CORE.clamp(p.y + stepY, 80, S.world.size - 80);
        var hitWall = (Math.abs(stepX) > 0.01 || Math.abs(stepY) > 0.01) && !free(p.x + stepX, p.y + stepY);
        if (hitWall) {
          S.blockedAt = S.simSec;
          if (!S.blockedHinted && Math.hypot(p.x - beforeX, p.y - beforeY) < 0.01) {
            S.blockedHinted = true;
            UI.toast($('toasts'), '🧱 Стена: обойди здание или двигайся вдоль него.', '');
          }
        }
        S.visited[CORE.districtAt(p.x, p.y).id] = true;
        S.anim.dirX = ax;
        S.anim.dirY = ay;
        if (Math.abs(ax) > 0.12) S.anim.facing = ax < 0 ? -1 : 1;
      }
    }
    if (!moved) S.blockedHinted = false;
    /* Пыль из-под лап. Раз в ~0.09 с при движении добавляем пятнышко
       у ног; живёт 0.6 с и поднимается вверх. Больше 40 частиц не держим,
       чтобы не грузить слабые телефоны. */
    S.dustTimer = (S.dustTimer || 0) - dt;
    if (!S.vehicle && moved && S.dustTimer <= 0 && S.dust.length < 40) {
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
    var currentDistrict = CORE.districtAt(p.x, p.y).id;
    // Своя территория помогает залечь на дно, но не отменяет активную погоню.
    var heatDecay = S.simSec < S.policeEvadedUntil ? 2.2 : (ownsDistrict(currentDistrict) ? 0.08 : 0.035);
    p.heat = Math.max(0, p.heat - dt * heatDecay);
    updatePolice(dt);

    // Позиция в сеть
    if (S.net && S.net.state.online) {
      S.net.pushPos(p.x, p.y, {
        districtId: CORE.districtAt(p.x, p.y).id, gangId: p.gangId, heat: Math.round(p.heat),
        facing: S.anim.facing, dirX: S.anim.dirX, dirY: S.anim.dirY,
        phase: Math.round(S.anim.phase * 100) / 100, walk: Math.round(S.anim.walk * 100) / 100,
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
    S.vehicle = null;
    S.police = [];
    S.nearVehicle = null;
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
    if (S.mapCanvas) {
      var mapSide = Math.max(1, Math.min(820, Math.min(S.vw, S.vh) * 0.78));
      S.mapCanvas.width = Math.floor(mapSide * Math.min(2, S.dpr));
      S.mapCanvas.height = Math.floor(mapSide * Math.min(2, S.dpr));
    }
    // Оба игровых canvas получают одинаковое разрешение экрана.
    if (S.topCanvas) {
      S.topCanvas.width = Math.floor(S.vw * Math.min(S.dpr, 2));
      S.topCanvas.height = Math.floor(S.vh * Math.min(S.dpr, 2));
      /* Фиксированный городской охват: около 2 000 единиц мира по ширине.
         Кварталы остаются крупными и читаемыми, но камера показывает улицы
         по обе стороны, а размер объектов не зависит от движения игрока. */
      S.topZoom = Math.max(0.15, S.topCanvas.width / 2000);
    }
  }

  /* Постоянный вид сверху: весь мир и игрок используют одну сетку координат;
     камера прокручивает карту, не меняя перспективу или размер зданий. */
  function drawTopDown() {
    if (!S.render || !S.world || !S.player || !S.topCanvas) return;
    // Камера следует за игроком без смены масштаба: карта едет под ним,
    // пока отдельные игровые системы отвечают за транспорт и преследование.
    S.topCam = S.topCam || { x: S.player.x, y: S.player.y };
    var k = 1 - Math.pow(1 - 0.38, Math.max(0.2, Math.min(3, (S.lastDt || 0.016) * 60)));
    S.topCam.x = CORE.lerp(S.topCam.x, S.player.x, k);
    S.topCam.y = CORE.lerp(S.topCam.y, S.player.y, k);
    var traffic = generatedTraffic();
    // Show a wider slice of the supplied 1024px atlas instead of magnifying its source texels.
    var gameplayZoom = S.world.gameplayMapMode === 'authored'
      ? Math.max(0.12, S.topCanvas.width / 3400)
      : (S.world.gameplayMapMode === 'procedural'
        ? Math.max(0.15, S.topCanvas.width / 2000)
        : (S.world.mapArtworkId
          ? Math.max(0.11, S.topCanvas.width / 6000)
          : (S.topZoom || 0.42)));
    S.render.renderTopDown({
      world: S.world,
      territory: S.territory,
      districtId: CORE.districtAt(S.player.x, S.player.y).id,
      gangId: S.player.gangId,
      player: {
        x: S.player.x, y: S.player.y,
        facing: S.anim.facing || 1, dirX: S.anim.dirX, dirY: S.anim.dirY,
        name: S.player.name, look: S.look,
      },
      vehicle: S.vehicle,
      parkedCars: S.parkedCars,
      police: S.police,
      nearVehicle: S.nearVehicle,
      heat: S.player.heat,
      remotes: Object.keys(S.remote).map(function (id) { return S.remote[id]; }).filter(Boolean),
      nearPoi: S.nearPoi,
      trafficCars: traffic,
      simSec: S.simSec,
    }, S.topCanvas, { zoom: gameplayZoom, camX: S.topCam.x, camY: S.topCam.y });
    var audioCars = traffic.slice();
    if (S.vehicle) audioCars.push({
      id: S.vehicle.id, x: S.vehicle.x, y: S.vehicle.y, speed: Math.abs(S.vehicle.speed),
    });
    updateTrafficAudio(audioCars, S.lastDt || 0.016);
  }

  // ---------------------------------------------------------------- карта города
  function drawMinimap() {
    if (!S.render || !S.world) return;
    var mapState = {
      world: S.world,
      territory: S.territory,
      districtId: S.player ? CORE.districtAt(S.player.x, S.player.y).id : null,
      player: S.player,
      remotes: Object.keys(S.remote).map(function (id) { return S.remote[id]; }).filter(Boolean),
    };
    if (S.player && S.mini) S.render.renderMinimap(mapState, S.mini);
    if (S.mapOpen && S.mapCanvas) S.render.renderMinimap(mapState, S.mapCanvas);
  }

  function setCityMap(open) {
    var overlay = $('city-map-overlay');
    if (!overlay) return;
    var next = open == null ? !!overlay.hidden : !!open;
    overlay.hidden = !next;
    S.mapOpen = next;
    if (next) {
      S.keys = {};
      $('menu-panel').hidden = true;
      closePanel();
      drawMinimap();
    }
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
    var turf = districtControl(d.id);
    var ownerGang = CORE.GANGS.filter(function (g) { return turf && g.id === turf.owner; })[0];
    var turfLabel = $('hud-territory');
    if (turfLabel) {
      turfLabel.textContent = ownerGang
        ? d.name + ' · ' + ownerGang.emoji + ' ' + ownerGang.name + '\n' + (ownerGang.id === p.gangId
          ? 'Контроль ' + turf.control + '%'
          : 'Твоё влияние ' + (turf.influence[p.gangId] || 0) + '%')
        : d.name + ' · контроль не определён';
      turfLabel.style.color = ownerGang ? ownerGang.color : '';
      turfLabel.setAttribute('aria-label', ownerGang
        ? 'Район ' + d.name + ' под контролем банды ' + ownerGang.name + ', контроль ' + turf.control + ' процентов; твоё влияние ' + (turf.influence[p.gangId] || 0) + ' процентов'
        : 'Район ' + d.name + ', контроль не определён');
    }
    var driveHud = $('drive-status');
    var driveWanted = $('drive-wanted');
    var driveSpeed = $('drive-speed');
    var stars = wantedLevel(p.heat || 0);
    if (driveHud) driveHud.hidden = !stars && !S.vehicle;
    if (driveWanted) {
      driveWanted.hidden = !stars;
      driveWanted.textContent = stars ? 'РОЗЫСК ' + '★'.repeat(stars) : '';
    }
    if (driveSpeed) {
      driveSpeed.hidden = !S.vehicle;
      driveSpeed.textContent = S.vehicle
        ? 'СКОРОСТЬ ' + Math.round(Math.min(1, Math.abs(S.vehicle.speed) / 720) * 100) + '%'
        : '';
    }
    if (force && $('hud-cash')) $('hud-cash').classList.remove('pulse');
    // Одна контекстная кнопка: выйти из авто, угнать/сесть или действовать у POI.
    var btn = $('btn-action');
    if (!btn) { updateQuest(); return; }
    var actionText = null;
    if (S.vehicle) actionText = 'Выйти из машины';
    else if (S.nearVehicle) actionText = S.nearVehicle.parked ? 'Сесть в машину' : 'Угнать машину';
    else if (S.nearPoi) actionText = poiActionLabel(S.nearPoi);
    if (actionText && !S.panel && !S.choice && !S.paused) {
      btn.hidden = false;
      var label = btn.querySelector('.label');
      if (label) label.textContent = actionText;
      btn.setAttribute('aria-label', actionText);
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
    if (poi.type === 'job') panelJobs(poi);
    else if (poi.type === 'food') panelFood(poi);
    else if (poi.type === 'home') panelHome(poi);
    else if (poi.type === 'bank') panelBank(poi);
    else if (poi.type === 'crime') panelCrime(poi);
    else if (poi.type === 'business') panelBusiness(poi);
    else if (poi.type === 'gang') panelGang(poi);
    void p;
  }

  function panelJobs(poi) {
    var districtId = poi && poi.districtId || CORE.districtAt(S.player.x, S.player.y).id;
    var district = CORE.MAP.districts.filter(function (d) { return d.id === districtId; })[0];
    var control = districtControl(districtId);
    var owner = CORE.GANGS.filter(function (g) { return control && g.id === control.owner; })[0];
    var territoryNote = owner
      ? ' · район держат «' + owner.name + '»' + (owner.id === S.player.gangId ? ' — своя территория, +12% к оплате' : ' — заработай влияние для захвата')
      : '';
    openPanel('Биржа труда · ' + (district ? district.name : 'город'), function (body) {
      CORE.JOBS.forEach(function (job) {
        var pay = Math.round(CORE.lerp(job.pay[0], job.pay[1], 0.5));
        body.appendChild(rowNode({
          emoji: job.emoji, title: job.name,
          note: job.note + ' · ~' + job.seconds + ' с · энергия ' + job.energy + (job.heat ? ' · розыск +' + job.heat : ''),
          price: null, priceLabel: '≈' + UI.fmtMoney(pay) + ' ₽',
          disabled: S.player.energy < job.energy,
          onClick: function () { doJob(job, poi); },
        }));
      });
    }, [noteNode('Плата зависит от энергии и удачи дня. Голодный работает хуже.' + territoryNote)]);
  }

  function panelFood(poi) {
    openPanel('Поесть · ' + poi.name, function (body) {
      CORE.FOODS.forEach(function (food) {
        var gangDiscount = perkValue('foodDiscount');
        var turfDiscount = ownsDistrict(poi.districtId) ? 0.1 : 0;
        var discount = Math.min(0.35, gangDiscount + turfDiscount);
        var price = Math.round(food.price * (1 - discount));
        body.appendChild(rowNode({
          emoji: food.emoji, title: food.name,
          note: 'Сытость +' + food.hunger + ' · энергия +' + food.energy + (discount ? ' · местная скидка ' + Math.round(discount * 100) + '%' : ''),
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
        var isCarjack = crime.id === 'carjack';
        var loot = Math.round(CORE.lerp(crime.loot[0], crime.loot[1], 0.5) * (1 + perkValue('lootBonus')));
        var risk = localCrimeRisk(crime, poi.districtId);
        var heatMultiplier = localCrimeHeatMultiplier(poi.districtId);
        body.appendChild(rowNode({
          emoji: crime.emoji, title: crime.name,
          note: isCarjack
            ? 'Подойди к движущейся машине: угон запускает настоящую погоню полиции.'
            : crime.note + ' · риск ' + Math.round(risk * 100) + '% · розыск +' + Math.round(crime.heat * heatMultiplier),
          priceLabel: isCarjack ? 'Угнать' : '+≈' + UI.fmtMoney(loot) + ' ₽',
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
      var turf = districtControl(poi.districtId);
      var turfOwner = CORE.GANGS.filter(function (g) { return turf && g.id === turf.owner; })[0];
      var ownScore = turf && turf.influence[S.player.gangId] || 0;
      body.appendChild(noteNode('Этот район: ' + (turfOwner ? turfOwner.emoji + ' «' + turfOwner.name + '», контроль ' + turf.control + '%' : 'без хозяина') + '. Твоё влияние: ' + ownScore + '%. Работы, удачные дела и бизнес меняют контроль; своя территория даёт скидку на еду, +12% к работе и ускоряет спад розыска.'));
      body.appendChild(noteNode('Смена банды бесплатна в фундаменте; в онлайне будет стоить уважение.'));
    });
  }

  function noteNode(text) {
    return UI.el('p', { class: 'menu-hint', text: text });
  }

  // ---------------------------------------------------------------- действия
  function doJob(job, poi) {
    var p = S.player;
    if (p.energy < job.energy) { UI.toast($('toasts'), 'Слишком устал. Отдохни в ночлежке.', 'bad'); return; }
    var districtId = poi && poi.districtId || CORE.districtAt(p.x, p.y).id;
    var r = CORE.rng(CORE.hashString(p.name + job.id + Math.floor(S.simSec)) >>> 0);
    var base = r.range(job.pay[0], job.pay[1]);
    var bonus = 1 + Math.min(0.35, p.respect / 400) + (ownsDistrict(districtId) ? 0.12 : 0);
    var pay = Math.round(base * bonus);
    p.cash += pay;
    p.energy -= job.energy;
    p.hunger = Math.max(0, p.hunger - 4);
    p.heat = Math.max(0, p.heat + job.heat);
    S.stats.jobs += 1;
    S.stats.earned += pay;
    S.questStep = Math.max(S.questStep, 1);
    gainDistrictInfluence(districtId, 14, 'job');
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
    if (crime.id === 'carjack') {
      var targetCar = nearbyVehicle(112);
      if (!targetCar) {
        UI.toast($('toasts'), '🚗 Сначала подойди к машине на проспекте — тогда можно будет её угнать.', '');
        return;
      }
      if (targetCar.parked) {
        UI.toast($('toasts'), 'Эта машина уже твоя. Нажми E, чтобы снова сесть за руль.', '');
        return;
      }
      if (p.energy < crime.energy) { UI.toast($('toasts'), 'Не хватает энергии на такое дело.', 'bad'); return; }
      p.energy -= crime.energy;
      S.stats.crimes += 1;
      CORE.clampStats(p);
      closePanel();
      enterVehicle(targetCar);
      gainDistrictInfluence(poi && poi.districtId, 12, 'carjack');
      saveGame();
      updateHud(true);
      return;
    }
    if (p.energy < crime.energy) { UI.toast($('toasts'), 'Не хватает энергии на такое дело.', 'bad'); return; }
    p.energy -= crime.energy;
    S.stats.crimes += 1;
    var districtId = poi && poi.districtId || CORE.districtAt(p.x, p.y).id;
    var risk = localCrimeRisk(crime, districtId);
    var heatMultiplier = localCrimeHeatMultiplier(districtId);
    var r = CORE.rng(CORE.hashString(p.name + crime.id + Math.floor(S.simSec) + poi.id) >>> 0);
    var success = r.next() > risk;
    if (success) {
      var loot = Math.round(r.range(crime.loot[0], crime.loot[1]) * (1 + perkValue('lootBonus')));
      p.cash += loot;
      p.heat = Math.min(100, p.heat + Math.round(crime.heat * heatMultiplier));
      gainDistrictInfluence(districtId, 22, 'crime');
      p.respect = Math.min(999, p.respect + Math.round(loot / 60));
      S.stats.earned += loot;
      sfx('cash');
      UI.toast($('toasts'), crime.emoji + ' ' + crime.name + ': +' + UI.fmtMoney(loot) + ' ₽ · розыск ' + Math.round(p.heat) + '%', 'gold');
    } else {
      var fine = Math.min(p.cash, Math.round(r.range(60, 260)));
      p.cash -= fine;
      p.heat = Math.min(100, p.heat + Math.round((crime.heat + 12) * heatMultiplier));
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
    gainDistrictInfluence(poi && poi.districtId, 24, 'business');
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
    if (!S.paused && !S.mapOpen && S.player) {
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
    if (!S.paused && !S.mapOpen) updateBusinessIncome(dt);
    if (S.player) {
      S.nearPoi = S.panel ? null : findNearestPoi();
      S.nearVehicle = S.panel || S.choice ? null : nearbyVehicle(112);
    }
    drawTopDown();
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

  /* Камера всегда сверху; это подача карты, а не замена механик. Старую
     боковую проекцию нельзя включить: она масштабировала здания по глубине. */
  function activateTopDown() {
    S.view = 'top';
    document.body.classList.add('topdown');
  }

  function interact() {
    if (S.choice || S.panel || !S.player) return;
    if (S.vehicle) { exitVehicle(); return; }
    var car = nearbyVehicle(112);
    if (car) { enterVehicle(car); return; }
    if (S.nearPoi) openPoiPanel(S.nearPoi);
    else UI.toast($('toasts'), 'Подойди к машине, чтобы угнать её, или к значку на карте, чтобы действовать.', '');
  }

  // ---------------------------------------------------------------- ввод
  function bindInput() {
    root.addEventListener('keydown', function (e) {
      var k = e.key.toLowerCase();
      if (k === 'm' || k === 'ь') { e.preventDefault(); setCityMap(); return; }
      if (k === 'escape') {
        if (S.mapOpen) { setCityMap(false); return; }
        closePanel(); $('menu-panel').hidden = true; return;
      }
      if (S.mapOpen) return;
      if (k === 'e' || k === 'у') { e.preventDefault(); interact(); return; }
      if (k === '1' && S.choice) { chooseAct(); return; }
      if (k === '2' && S.choice) { chooseIgnore(); return; }
      S.keys[k] = true;
    });
    root.addEventListener('keyup', function (e) { S.keys[e.key.toLowerCase()] = false; });
    root.addEventListener('blur', function () { S.keys = {}; });

    $('btn-action').addEventListener('click', interact);
    var mapButton = $('btn-city-map');
    if (mapButton) mapButton.addEventListener('click', function () { setCityMap(); });
    if (S.mini) S.mini.addEventListener('click', function () { setCityMap(true); });
    var mapClose = $('city-map-close');
    if (mapClose) mapClose.addEventListener('click', function () { setCityMap(false); });
    var mapShade = $('city-map-shade');
    if (mapShade) mapShade.addEventListener('click', function () { setCityMap(false); });
    $('choice-act').addEventListener('click', chooseAct);
    $('choice-ignore').addEventListener('click', chooseIgnore);
    $('panel-close').addEventListener('click', closePanel);
    $('howto-close').addEventListener('click', function () { $('howto-panel').hidden = true; });

    $('btn-sound').addEventListener('click', function () { setSoundEnabled(!S.sound); });
    var menuSound = $('menu-sound');
    if (menuSound) menuSound.addEventListener('click', function () { setSoundEnabled(!S.sound); });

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
    ensureTrafficAudio();
    var name = ($('start-name').value || '').trim().slice(0, 20) || 'Крыс';
    var saved = loadGame();
    if (saved && saved.name === name) {
      S.player = Object.assign({}, saved);
      S.player.businesses = saved.businesses || [];
      S.territory = TERRITORY.normalize(saved.territory);
      S.stats = saved.stats || S.stats;
      S.questStep = saved.questStep || 0;
      S.simSec = saved.simSec || S.simSec;
      restoreVehicleState(saved);
      // Старые сохранения могли содержать боковой режим; используем единую
      // постоянную проекцию, не меняя координаты мира или профиль игрока.
      activateTopDown();
      (saved.seenPois || []).forEach(function (id) { S.seenPois[id] = true; });
      loadLook(saved);
    } else {
      resetVehicleState();
      S.territory = TERRITORY.create();
      S.player = newPlayer(name, S.startGang || 'tail');
      loadLook(null);
    }
    CORE.clampStats(S.player);
    S.paused = false;
    S.nextChoiceAt = S.simSec + 12; // первый выбор — через 12 игровых секунд
    $('start-screen').classList.add('hidden');
    S.topCam = null;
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
    S.territory = TERRITORY.create();
    if (!S.look) loadLook(null);
    S.simSec = 18 * 3600;
    resetVehicleState();
    S.nextChoiceAt = S.simSec + 12;
    S.topCam = null;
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
      // Для вида сверху направление выводим из обеих координат, включая ↑/↓.
      if (prev && prev.x != null && prev.y != null && msg.x != null && msg.y != null) {
        var dx = msg.x - prev.x, dy = msg.y - prev.y;
        var dist = Math.hypot(dx, dy);
        if (dist > 0.5) {
          msg.dirX = dx / dist;
          msg.dirY = dy / dist;
          if (Math.abs(dx) > 0.5) msg.facing = dx < 0 ? -1 : 1;
        }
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
    { at: 26, text: 'Строим город: 2 000+ зданий, 120+ точек' },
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
    S.mapCanvas = $('city-map');
    S.world = WORLD.generate(2026);
    S.render = RENDER ? RENDER.create({ canvas: S.canvas }) : null;
    loadLook(loadGame());
    S.clock = initEngine();
    resize();
    root.addEventListener('resize', resize);
    bindInput();
    activateTopDown();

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
    interact: interact,
    version: '0.5.0',
  };

  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', boot);
  else boot();
})(typeof window !== 'undefined' ? window : globalThis);
