/* ============================================================
   GTR — процедурный мир (src/world.js)
   ------------------------------------------------------------
   Большая карта 16000 × 16000 «метров» (округ Порт-Крыс):
   районы, река Мутная, мосты, проспекты и переулки, парки,
   дома, фонари, POI (работа, еда, банк, дела, бизнесы, жильё).

   Всё детерминировано: один и тот же seed → одна и та же карта
   на сервере, в браузере и в тестах.

   Файл работает и в браузере (window.RatCityWorld), и в Node.
   ============================================================ */
(function (root, factory) {
  'use strict';
  var mod = factory(root);
  if (typeof module === 'object' && module.exports) module.exports = mod;
  if (root) root.RatCityWorld = mod;
})(typeof window !== 'undefined' ? window : (typeof globalThis !== 'undefined' ? globalThis : this), function (root) {
  'use strict';

  var CORE = root && root.RatCityCore ? root.RatCityCore : (typeof require === 'function' ? require('./core.js') : null);
  var rng = CORE.rng;
  var MAP = CORE.MAP;

  var SIZE = MAP.size;
  var WATER_TOP = SIZE * MAP.waterLine;
  var WATER_BOTTOM = SIZE * (MAP.waterLine + (MAP.waterDepth || 0.075));
  var BRIDGES = [0.18, 0.5, 0.82]; // доли ширины карты, где реку пересекают мосты

  /** Дороги: сетка проспектов + переулки между ними. */
  function buildRoads(r) {
    var roads = [];
    // Проспекты: 6 вертикальных и 6 горизонтальных. Через реку можно
    // проехать только по мостам, поэтому обычные проспекты рвутся у воды.
    var bridgeX = BRIDGES.map(function (f) { return SIZE * f; });
    var isBridgeX = function (x) { return bridgeX.some(function (bx) { return Math.abs(bx - x) < 12; }); };
    for (var i = 0; i < 6; i++) {
      var vx = SIZE * (0.1 + i * 0.16);
      if (isBridgeX(vx)) {
        roads.push({ id: 'v' + i, kind: 'avenue', x1: vx, y1: 0, x2: vx, y2: SIZE, width: 74 });
      } else {
        roads.push({ id: 'v' + i + 'n', kind: 'avenue', x1: vx, y1: 0, x2: vx, y2: WATER_TOP, width: 74 });
        roads.push({ id: 'v' + i + 's', kind: 'avenue', x1: vx, y1: WATER_BOTTOM, x2: vx, y2: SIZE, width: 74 });
      }
      var hy = SIZE * (0.1 + i * 0.16);
      if (hy > WATER_TOP - 40 && hy < WATER_BOTTOM + 40) hy = WATER_BOTTOM + 60;
      roads.push({ id: 'h' + i, kind: 'avenue', x1: 0, y1: hy, x2: SIZE, y2: hy, width: 74 });
    }
    // Мосты через реку: только по трём проспектам, остальные «уходят» в воду.
    bridgeX.forEach(function (x, idx) {
      roads.push({ id: 'bridge' + idx, kind: 'bridge', x1: x, y1: WATER_TOP - 40, x2: x, y2: WATER_BOTTOM + 40, width: 96 });
    });
    // Переулки: 14 случайных вертикальных и горизонтальных линий в кварталах.
    for (var k = 0; k < 14; k++) {
      var lx = r.range(SIZE * 0.03, SIZE * 0.97);
      roads.push({ id: 'lane-v' + k, kind: 'lane', x1: lx, y1: 0, x2: lx, y2: WATER_TOP, width: 30 });
      var ly = r.range(SIZE * 0.03, SIZE * 0.97);
      if (ly > WATER_TOP && ly < WATER_BOTTOM) ly = WATER_TOP - 120;
      roads.push({ id: 'lane-h' + k, kind: 'lane', x1: 0, y1: ly, x2: SIZE, y2: ly, width: 30 });
    }
    return roads;
  }

  /* Дороги и проспекты: те же координаты нужны при расстановке домов,
     чтобы здание не вставало посреди улицы. */
  var AVENUES_V = [0.1, 0.26, 0.42, 0.58, 0.74, 0.9];
  var AVENUES_H = [0.1, 0.26, 0.42, 0.58, 0.74, 0.9];
  var AVENUE_HALF = 74 / 2 + 26;   // полуширина проспекта + тротуар

  function onAvenue(x, y, halfW, halfH) {
    var hw = halfW == null ? AVENUE_HALF : halfW;
    var hh = halfH == null ? AVENUE_HALF : halfH;
    for (var i = 0; i < AVENUES_V.length; i++) {
      if (Math.abs(x - SIZE * AVENUES_V[i]) < hw) return true;
    }
    for (var j = 0; j < AVENUES_H.length; j++) {
      var hy = SIZE * AVENUES_H[j];
      // горизонтальный проспект у воды сдвинут — учитываем как в buildRoads
      if (hy > WATER_TOP - 40 && hy < WATER_BOTTOM + 40) hy = WATER_BOTTOM + 60;
      if (Math.abs(y - hy) < hh) return true;
    }
    return false;
  }

  /** Здания: лоты в кварталах, только на суше и не на проезжей части. */
  function buildBuildings(r) {
    var buildings = [];
    var step = SIZE / 13;
    for (var gx = 0; gx < 13; gx++) {
      for (var gy = 0; gy < 13; gy++) {
        var x0 = gx * step + 60, y0 = gy * step + 60;
        var w = step - 120, h = step - 120;
        if (y0 + h > WATER_TOP - 80 && y0 < WATER_BOTTOM + 80) continue; // только полоса реки
        if (y0 + h > WATER_TOP - 80 && y0 < WATER_TOP) continue;
        if (r.next() < 0.12) continue;          // пустырь/парк
        var count = r.int(1, 3);
        for (var b = 0; b < count; b++) {
          var bw = w * r.range(0.3, 0.62), bh = h * r.range(0.3, 0.62);
          var bx = x0 + r.range(0, w - bw), by = y0 + r.range(0, h - bh);
          // Дом не должен перекрывать проспект: проверяем все четыре угла
          // с запасом на тротуар. Иначе улица пропадает под фасадом,
          // и город читается как сплошная стена.
          var cx = bx + bw / 2, cy = by + bh / 2;
          if (onAvenue(bx - 18, by - 18) || onAvenue(bx + bw + 18, by - 18) ||
              onAvenue(bx - 18, by + bh + 18) || onAvenue(bx + bw + 18, by + bh + 18) ||
              onAvenue(cx, cy)) {
            continue;
          }
          var district = CORE.districtAt(bx + bw / 2, by + bh / 2);
          var tall = district.id === 'downtown' || district.id === 'clubland';
          buildings.push({
            x: bx, y: by, w: bw, h: bh,
            floors: tall ? r.int(4, 12) : r.int(1, 4),
            tone: r.int(0, 3),
            districtId: district.id,
          });
        }
      }
    }
    // Пригородные сараи у свалки и склады у порта — по краям реки.
    for (var s = 0; s < 40; s++) {
      var sx = r.range(0, SIZE), sy = r.range(WATER_BOTTOM + 120, SIZE - 300);
      if (r.next() < 0.5) continue;
      buildings.push({ x: sx, y: sy, w: r.range(200, 420), h: r.range(160, 360), floors: 1, tone: 2, districtId: CORE.districtAt(sx, sy).id });
    }
    return buildings;
  }

  /** Деревья и фонари: только точки на суше вне зданий. */
  function buildProps(r, buildings) {
    var trees = [], lamps = [];
    for (var i = 0; i < 130; i++) {
      var x = r.range(200, SIZE - 200), y = r.range(200, SIZE - 200);
      if (CORE.isWater(x, y)) continue;
      if (insideAny(buildings, x, y, 40)) continue;
      trees.push({ x: x, y: y, s: r.range(0.8, 1.5) });
    }
    for (var j = 0; j < 90; j++) {
      var lx = r.range(200, SIZE - 200), ly = r.range(200, SIZE - 200);
      if (CORE.isWater(lx, ly)) continue;
      lamps.push({ x: lx, y: ly });
    }
    return { trees: trees, lamps: lamps };
  }

  function insideAny(buildings, x, y, pad) {
    for (var i = 0; i < buildings.length; i++) {
      var b = buildings[i];
      if (x > b.x - pad && x < b.x + b.w + pad && y > b.y - pad && y < b.y + b.h + pad) return true;
    }
    return false;
  }

  /** Точки интереса: играбельные объекты карты. */
  function buildPois(r, buildings) {
    var pois = [];
    var byDistrict = {};
    MAP.districts.forEach(function (d) { byDistrict[d.id] = []; });

    function addPoi(type, districtId, count, meta) {
      var spawn = byDistrict[districtId];
      for (var i = 0; i < count; i++) {
        var p = findFreePoint(r, buildings, spawn);
        if (!p) continue;
        var poi = {
          id: type + '-' + districtId + '-' + i,
          type: type,
          districtId: districtId,
          x: p.x, y: p.y, r: (meta && meta.r) || 150,
          name: (meta && meta.name) || type,
        };
        if (meta && meta.build) Object.assign(poi, meta.build(poi, r));
        pois.push(poi);
        spawn.push(poi);
      }
    }

    // Работа: 2 точки на район.
    addPoi('job', 'docks', 2, { r: 170, name: 'Склад вакансий' });
    addPoi('job', 'market', 2, { r: 160, name: 'Биржа подработок' });
    addPoi('job', 'downtown', 1, { r: 150, name: 'Агентство «Хвост в деле»' });
    addPoi('job', 'clubland', 1, { r: 150, name: 'Служба такси «Ночной хвост»' });
    addPoi('job', 'hood', 1, { r: 150, name: 'Дворник сквера' });
    addPoi('job', 'spillway', 1, { r: 150, name: 'Свалка-подработка' });
    // Еда: 2-3 точки на район.
    MAP.districts.forEach(function (d) {
      addPoi('food', d.id, d.id === 'market' ? 3 : 2, { r: 140, name: 'Еда' });
      addPoi('home', d.id, 1, { r: 150, name: 'Ночлежка' });
    });
    // Банк: 2 в даунтауне, 1 в клэбленде.
    addPoi('bank', 'downtown', 2, { r: 160, name: 'Банк «Сытый хвост»' });
    addPoi('bank', 'clubland', 1, { r: 150, name: 'Обменник' });
    // Дела (криминал): по 2-3 на район.
    MAP.districts.forEach(function (d) {
      addPoi('crime', d.id, d.id === 'downtown' ? 3 : 2, { r: 150, name: 'Тёмное дело' });
    });
    // Бизнесы: по 2 площадки под бизнес на район.
    MAP.districts.forEach(function (d) {
      addPoi('business', d.id, 2, { r: 160, name: 'Помещение под бизнес' });
    });
    // Гаражи/прилавки фракций: 1 на район.
    MAP.districts.forEach(function (d) {
      addPoi('gang', d.id, 1, { r: 170, name: 'Штаб банды' });
    });

    return pois;
  }

  function findFreePoint(r, buildings, avoid) {
    for (var attempt = 0; attempt < 60; attempt++) {
      var d = CORE.districtAt(r.range(0, SIZE), r.range(0, SIZE));
      var x, y;
      if (avoid.length > 0 && r.next() < 0.75) {
        var center = avoid[r.int(0, avoid.length - 1)];
        x = center.x + r.range(-520, 520);
        y = center.y + r.range(-520, 520);
      } else {
        // Берём точку в окрестности случайного района.
        var pick = MAP.districts[r.int(0, MAP.districts.length - 1)];
        x = SIZE * pick.x + r.range(-SIZE * 0.09, SIZE * 0.09);
        y = SIZE * pick.y + r.range(-SIZE * 0.09, SIZE * 0.09);
      }
      void d;
      if (x < 160 || y < 160 || x > SIZE - 160 || y > SIZE - 160) continue;
      if (CORE.isWater(x, y)) continue;
      if (insideAny(buildings, x, y, 130)) continue;
      if (avoid.some(function (p) { return Math.hypot(p.x - x, p.y - y) < 380; })) continue;
      return { x: x, y: y };
    }
    return null;
  }

  var cache = {};

  /**
   * Собрать мир по seed. Возвращает объект со всеми слоями карты.
   * world.summary() — краткая сводка для HUD и тестов.
   */
  function generate(seed) {
    var s = (seed >>> 0) || 1337;
    if (cache[s]) return cache[s];
    var r = rng(s);

    var roads = buildRoads(r);
    var buildings = buildBuildings(r);
    var props = buildProps(r, buildings);
    var pois = buildPois(r, buildings);
    var parks = [];
    for (var i = 0; i < 8; i++) {
      var d = MAP.districts[r.int(0, MAP.districts.length - 1)];
      parks.push({
        x: SIZE * d.x + r.range(-SIZE * 0.08, SIZE * 0.08),
        y: SIZE * d.y + r.range(-SIZE * 0.08, SIZE * 0.08),
        r: r.range(260, 620),
      });
    }

    var world = {
      schema: 'rat-city-world/1',
      seed: s,
      size: SIZE,
      water: { top: WATER_TOP, bottom: WATER_BOTTOM },
      bridges: BRIDGES.map(function (f, idx) { return { id: 'bridge' + idx, x: SIZE * f }; }),
      districts: MAP.districts,
      roads: roads,
      buildings: buildings,
      trees: props.trees,
      lamps: props.lamps,
      parks: parks,
      pois: pois,
      spawn: findSpawn(buildings, r),
      summary: function () {
        return {
          size: SIZE,
          districts: MAP.districts.length,
          roads: roads.length,
          buildings: buildings.length,
          trees: props.trees.length,
          pois: pois.length,
          jobs: pois.filter(function (p) { return p.type === 'job'; }).length,
          food: pois.filter(function (p) { return p.type === 'food'; }).length,
          crimes: pois.filter(function (p) { return p.type === 'crime'; }).length,
          businesses: pois.filter(function (p) { return p.type === 'business'; }).length,
        };
      },
    };
    cache[s] = world;
    return world;
  }

  function findSpawn(buildings, r) {
    var hub = { x: SIZE * 0.18, y: SIZE * 0.2 };
    for (var i = 0; i < 40; i++) {
      var x = hub.x + r.range(-400, 400), y = hub.y + r.range(-400, 400);
      if (!CORE.isWater(x, y) && !insideAny(buildings, x, y, 80)) return { x: x, y: y };
    }
    return { x: SIZE * 0.2, y: SIZE * 0.2 };
  }

  function clearCache() {
    var n = Object.keys(cache).length;
    cache = {};
    return n;
  }

  return {
    VERSION: '0.1.0',
    SIZE: SIZE,
    WATER_TOP: WATER_TOP,
    WATER_BOTTOM: WATER_BOTTOM,
    BRIDGES: BRIDGES,
    generate: generate,
    clearCache: clearCache,
  };
});
