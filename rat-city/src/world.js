/* ============================================================
   GTR — игровой мир (src/world.js)
   ------------------------------------------------------------
   Координатный мир 32000 × 32000. Игровая сцена привязана к трассированной
   карте Anywhere City; процедурные данные остаются fallback и поддерживают
   механику территорий, POI, трафика и объектов.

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
  var MAP_DATA = root && root.RatCityMapData ? root.RatCityMapData : null;

  var SIZE = MAP.size;
  var WATER_TOP = SIZE * MAP.waterLine;
  var WATER_BOTTOM = SIZE * (MAP.waterLine + (MAP.waterDepth || 0.075));
  var GRID_SIZE = 64;
  var BLOCK_SIZE = SIZE / GRID_SIZE;
  var BRIDGE_COLUMNS = [8, 20, 32, 44, 56];
  var BRIDGES = BRIDGE_COLUMNS.map(function (column) { return column / GRID_SIZE; });
  var MAJOR_VERTICAL = BRIDGE_COLUMNS.slice();
  var SECONDARY_VERTICAL = [14, 26, 38, 50];
  var MAJOR_HORIZONTAL = [8, 20, 30, 42, 54];
  var SECONDARY_HORIZONTAL = [14, 26, 48, 60];

  /**
   * Неидеальная сетка: магистрали держат направление, второстепенные улицы
   * чуть плавают, а локальные оси смещаются до 22% ширины блока. Границы
   * кварталов используют те же координаты, что улицы и игровая карта.
   */
  function buildGridLayout(r) {
    var x = [0], y = [0];
    for (var i = 1; i < GRID_SIZE; i++) {
      var majorX = MAJOR_VERTICAL.indexOf(i) >= 0;
      var majorY = MAJOR_HORIZONTAL.indexOf(i) >= 0;
      var secondaryX = SECONDARY_VERTICAL.indexOf(i) >= 0;
      var secondaryY = SECONDARY_HORIZONTAL.indexOf(i) >= 0;
      // Большие проспекты удерживают понятный каркас города. Второстепенные
      // оси слегка плавают, а местные улицы заметно меняют длину квартала —
      // сетка остаётся читаемой, но перестаёт выглядеть как клетчатая бумага.
      var jitterX = majorX ? 0 : r.range(-BLOCK_SIZE * (secondaryX ? 0.07 : 0.22), BLOCK_SIZE * (secondaryX ? 0.07 : 0.22));
      var jitterY = majorY ? 0 : r.range(-BLOCK_SIZE * (secondaryY ? 0.07 : 0.22), BLOCK_SIZE * (secondaryY ? 0.07 : 0.22));
      var xMin = x[i - 1] + BLOCK_SIZE * 0.66;
      var yMin = y[i - 1] + BLOCK_SIZE * 0.66;
      var xMax = SIZE - (GRID_SIZE - i) * BLOCK_SIZE * 0.66;
      var yMax = SIZE - (GRID_SIZE - i) * BLOCK_SIZE * 0.66;
      x.push(Math.max(xMin, Math.min(xMax, i * BLOCK_SIZE + jitterX)));
      y.push(Math.max(yMin, Math.min(yMax, i * BLOCK_SIZE + jitterY)));
    }
    x.push(SIZE); y.push(SIZE);
    return { x: x, y: y };
  }

  /**
   * Улицы не нарисованы одним идеальным клетчатым слоем: магистрали длинные,
   * а локальные проезды собраны из коротких отрезков, иногда перекрытых
   * кварталом. Это даёт перекрёстки, тупики и суперблоки как на референсе.
   */
  function buildRoads(r, grid) {
    var roads = [];
    var bridgeColumns = {};
    BRIDGE_COLUMNS.forEach(function (column) { bridgeColumns[column] = true; });

    function localGapChance(x, y) {
      var district = CORE.districtAt(x, y, SIZE);
      if (district.id === 'docks') return 0.28;
      if (district.id === 'spillway') return 0.32;
      if (district.id === 'hood') return 0.18;
      return 0.08; // рынок, клубная полоса и центр остаются плотнее
    }

    for (var i = 1; i < GRID_SIZE; i++) {
      var x = grid.x[i];
      var major = MAJOR_VERTICAL.indexOf(i) >= 0;
      var secondary = SECONDARY_VERTICAL.indexOf(i) >= 0;
      var kind = major || secondary ? 'avenue' : 'lane';
      var width = major ? 104 : secondary ? 70 : 26;
      var name = major ? 'arterial' : secondary ? 'boulevard' : 'street';
      if (bridgeColumns[i]) {
        roads.push({ id: name + '-v' + i, kind: kind, className: name,
          x1: x, y1: 0, x2: x, y2: SIZE, width: width });
      } else if (kind === 'avenue') {
        roads.push({ id: name + '-v' + i + '-north', kind: kind, className: name,
          x1: x, y1: 0, x2: x, y2: WATER_TOP, width: width });
        roads.push({ id: name + '-v' + i + '-south', kind: kind, className: name,
          x1: x, y1: WATER_BOTTOM, x2: x, y2: SIZE, width: width });
      } else {
        for (var row = 0; row < GRID_SIZE; row++) {
          var y1 = grid.y[row], y2 = grid.y[row + 1];
          if (y1 < WATER_BOTTOM && y2 > WATER_TOP) continue;
          if (r.next() < localGapChance(x, (y1 + y2) / 2)) continue; // короткие закрытые проезды
          roads.push({ id: 'street-v' + i + '-r' + row, kind: 'lane', className: 'street',
            x1: x, y1: y1, x2: x, y2: y2, width: width });
        }
      }
    }

    for (var j = 1; j < GRID_SIZE; j++) {
      var y = grid.y[j];
      if (y > WATER_TOP - 80 && y < WATER_BOTTOM + 80) continue;
      var horizontalMajor = MAJOR_HORIZONTAL.indexOf(j) >= 0;
      var horizontalSecondary = SECONDARY_HORIZONTAL.indexOf(j) >= 0;
      var horizontalKind = horizontalMajor || horizontalSecondary ? 'avenue' : 'lane';
      var horizontalWidth = horizontalMajor ? 104 : horizontalSecondary ? 70 : 26;
      var horizontalName = horizontalMajor ? 'arterial' : horizontalSecondary ? 'boulevard' : 'street';
      if (horizontalKind === 'avenue') {
        roads.push({ id: horizontalName + '-h' + j, kind: 'avenue', className: horizontalName,
          x1: 0, y1: y, x2: SIZE, y2: y, width: horizontalWidth });
      } else {
        for (var col = 0; col < GRID_SIZE; col++) {
          var x1 = grid.x[col], x2 = grid.x[col + 1];
          if (r.next() < localGapChance((x1 + x2) / 2, y)) continue;
          roads.push({ id: 'street-h' + j + '-c' + col, kind: 'lane', className: 'street',
            x1: grid.x[col], y1: y, x2: grid.x[col + 1], y2: y, width: horizontalWidth });
        }
      }
    }

    BRIDGE_COLUMNS.forEach(function (column, idx) {
      var x = grid.x[column];
      roads.push({ id: 'bridge-' + (idx + 1), kind: 'bridge', className: 'river-crossing',
        x1: x, y1: WATER_TOP - 42, x2: x, y2: WATER_BOTTOM + 42, width: 132 });
    });
    return roads;
  }

  var MATERIALS_BY_DISTRICT = {
    docks: ['metal', 'concrete', 'warehouse'],
    hood: ['brick', 'tile', 'concrete'],
    clubland: ['glass', 'neon', 'metal'],
    market: ['paint', 'brick', 'metal'],
    downtown: ['glass', 'concrete', 'panel'],
    spillway: ['rust', 'scrap', 'concrete'],
  };
  var TEXTURES_BY_MATERIAL = {
    metal: ['panels', 'stripes', 'grid'],
    concrete: ['grid', 'slab', 'dots'],
    warehouse: ['ribbed', 'panels', 'stripes'],
    brick: ['brick', 'checker', 'slab'],
    tile: ['checker', 'grid', 'dots'],
    glass: ['glass-grid', 'grid', 'panels'],
    neon: ['neon-grid', 'stripes', 'checker'],
    paint: ['color-blocks', 'stripes', 'checker'],
    panel: ['panels', 'glass-grid', 'grid'],
    rust: ['rust-grid', 'ribbed', 'dots'],
    scrap: ['scrap', 'checker', 'panels'],
  };

  /** Collect only objects in spatial-index cells touched by an axis-aligned query. */
  function querySpatialIndex(index, left, top, right, bottom) {
    if (!index || !index.cellSize || !index.buckets) return null;
    var size = index.cellSize;
    var gx0 = Math.floor(left / size), gx1 = Math.floor(right / size);
    var gy0 = Math.floor(top / size), gy1 = Math.floor(bottom / size);
    var seen = new Set(), found = [];
    for (var gx = gx0; gx <= gx1; gx++) {
      for (var gy = gy0; gy <= gy1; gy++) {
        var bucket = index.buckets[gx + ':' + gy] || [];
        for (var i = 0; i < bucket.length; i++) {
          var item = bucket[i];
          if (seen.has(item)) continue;
          seen.add(item);
          found.push(item);
        }
      }
    }
    return found;
  }

  function roadCutsLot(x, y, w, h, roads, pad) {
    var margin = pad == null ? 22 : pad;
    // The road index includes each road's half-width; extending the query by
    // the remaining lot margin preserves collisions without scanning every
    // street thousands of times during city generation.
    var candidates = querySpatialIndex(roads.spatialIndex,
      x - margin, y - margin, x + w + margin, y + h + margin) || roads;
    for (var i = 0; i < candidates.length; i++) {
      var road = candidates[i];
      var half = road.width / 2 + (road.className === 'alley' ? Math.min(margin, 8) : margin);
      if (Math.abs(road.x2 - road.x1) < 1) {
        var rx = road.x1;
        var top = Math.min(road.y1, road.y2), bottom = Math.max(road.y1, road.y2);
        if (x < rx + half && x + w > rx - half && y < bottom && y + h > top) return true;
      } else if (Math.abs(road.y2 - road.y1) < 1) {
        var ry = road.y1;
        var left = Math.min(road.x1, road.x2), right = Math.max(road.x1, road.x2);
        if (y < ry + half && y + h > ry - half && x < right && x + w > left) return true;
      }
    }
    return false;
  }

  function overlapsLot(a, b, pad) {
    var gap = pad == null ? 30 : pad;
    return a.x < b.x + b.w + gap && a.x + a.w + gap > b.x &&
      a.y < b.y + b.h + gap && a.y + a.h + gap > b.y;
  }

  function buildNeighborhoods(grid) {
    // Базовые районы заданы в 32-ячейковой карте и разделены со смещением:
    // границы районов не складываются в идеальные вертикальные полосы.
    var areas = [
      ['СЕВЕРНЫЙ ПОРТ', 0, 0, 7, 8], ['СКЛАДСКОЙ ПОЯС', 7, 0, 9, 8],
      ['СТАРЫЙ КВАРТАЛ', 16, 0, 8, 8], ['ВОСТОЧНАЯ СТАНЦИЯ', 24, 0, 8, 8],
      ['МОБИЛЬНЫЙ ПАРК', 0, 8, 9, 7], ['СЕВЕРНЫЙ ЖИЛОЙ', 9, 8, 8, 7],
      ['КЛИНИЧЕСКИЙ СКВЕР', 17, 8, 7, 7], ['НОЧНАЯ МИЛЯ', 24, 8, 8, 7],
      ['ЗАПАДНАЯ НАБЕРЕЖНАЯ', 0, 15, 10, 2], ['ВОСТОЧНАЯ НАБЕРЕЖНАЯ', 22, 20, 10, 2],
      ['ШУМНЫЙ РЫНОК', 0, 22, 7, 4], ['КОНТЕЙНЕРНЫЙ ДВОР', 7, 22, 9, 4],
      ['ДАУНТАУН', 16, 22, 8, 4], ['КЛУБНЫЙ ВОСТОК', 24, 22, 8, 4],
      ['РАБОЧИЙ ПОСЁЛОК', 0, 26, 8, 6], ['СБОРОЧНЫЕ ЦЕХА', 8, 26, 8, 6],
      ['ЮЖНЫЙ ПРОМУЗЕЛ', 16, 26, 7, 6], ['СВАЛОЧНЫЙ КРАЙ', 23, 26, 9, 6],
    ];
    var factor = GRID_SIZE / 32;
    return areas.map(function (area, index) {
      var col = area[1] * factor, row = area[2] * factor;
      var columns = area[3] * factor, rows = area[4] * factor;
      var x = grid.x[col], y = grid.y[row];
      var w = grid.x[col + columns] - x;
      var h = grid.y[row + rows] - y;
      var district = CORE.districtAt(x + w / 2, y + h / 2, SIZE);
      return {
        id: 'neighborhood-' + (index + 1), name: area[0],
        col: col, row: row, columns: columns, rows: rows,
        x: x, y: y, w: w, h: h,
        districtId: district.id, accent: district.accent,
      };
    });
  }

  /**
   * У каждой клетки есть район, назначение и своя плотность. Это даёт
   * читаемую карту города целиком: плотный центр, складской порт,
   * жилые кварталы, рынок, ночная полоса и промышленная окраина.
   */
  function buildCityBlocks(r, grid) {
    var blocks = [];
    var parkChance = { docks: 0.035, hood: 0.22, clubland: 0.055, market: 0.045, downtown: 0.025, spillway: 0.12 };
    var yardChance = { docks: 0.21, hood: 0.035, clubland: 0.025, market: 0.055, downtown: 0.02, spillway: 0.24 };
    for (var row = 0; row < GRID_SIZE; row++) {
      for (var col = 0; col < GRID_SIZE; col++) {
        var x = grid.x[col], y = grid.y[row];
        var cellW = grid.x[col + 1] - x, cellH = grid.y[row + 1] - y;
        var crossesRiver = y < WATER_BOTTOM && y + cellH > WATER_TOP;
        if (crossesRiver) {
          blocks.push({ id: 'water-' + col + '-' + row, col: col, row: row,
            x: x, y: y, w: cellW, h: cellH, kind: 'water', districtId: null });
          continue;
        }
        var landmarkCol = Math.floor(GRID_SIZE / 2);
        var landmarkRow = Math.round(GRID_SIZE * 0.69);
        var landmarkSite = col >= landmarkCol && col < landmarkCol + 2 &&
          row >= landmarkRow && row < landmarkRow + 2;
        var district = landmarkSite
          ? MAP.districts.filter(function (d) { return d.id === 'downtown'; })[0]
          : CORE.districtAt(x + cellW / 2, y + cellH / 2, SIZE);
        var roll = r.next();
        var kind = landmarkSite ? 'urban'
          : roll < (parkChance[district.id] || 0) ? 'park'
            : roll < (parkChance[district.id] || 0) + (yardChance[district.id] || 0) ? 'yard' : 'urban';
        blocks.push({
          id: 'block-' + col + '-' + row,
          col: col, row: row, x: x, y: y, w: cellW, h: cellH,
          kind: kind, districtId: district.id,
          accent: district.accent,
        });
      }
    }
    return blocks;
  }

  /** Short service alleys cut selected blocks into non-repeating street shapes. */
  function buildAlleys(r, blocks, roads) {
    var chanceByDistrict = {
      docks: 0.05, hood: 0.09, clubland: 0.10,
      market: 0.12, downtown: 0.12, spillway: 0.05,
    };
    var landmarkCol = Math.floor(GRID_SIZE / 2);
    var landmarkRow = Math.round(GRID_SIZE * 0.69);
    blocks.forEach(function (block) {
      if (block.kind !== 'urban' && block.kind !== 'yard') return;
      if (block.col >= landmarkCol && block.col < landmarkCol + 2 &&
          block.row >= landmarkRow && block.row < landmarkRow + 2) return;
      if (r.next() >= (chanceByDistrict[block.districtId] || 0.1)) return;
      var horizontal = r.next() < 0.54;
      var width = Math.min(block.w, block.h) * 0.032;
      if (horizontal) {
        var y = block.y + block.h * r.range(0.36, 0.64);
        roads.push({ id: 'alley-h-' + block.col + '-' + block.row,
          kind: 'lane', className: 'alley',
          x1: block.x + 12, y1: y, x2: block.x + block.w - 12, y2: y, width: width });
      } else {
        var x = block.x + block.w * r.range(0.36, 0.64);
        roads.push({ id: 'alley-v-' + block.col + '-' + block.row,
          kind: 'lane', className: 'alley',
          x1: x, y1: block.y + 12, x2: x, y2: block.y + block.h - 12, width: width });
      }
    });
    return roads;
  }

  function districtBlockPattern(id, r) {
    var roll = r.int(0, 99);
    if (id === 'docks') return roll < 58 ? 0 : roll < 78 ? 4 : 1;
    if (id === 'hood') return roll < 45 ? 1 : roll < 73 ? 2 : 4;
    if (id === 'clubland') return roll < 35 ? 3 : roll < 68 ? 2 : 1;
    if (id === 'market') return roll < 36 ? 1 : roll < 67 ? 2 : roll < 83 ? 0 : 4;
    if (id === 'downtown') return roll < 48 ? 3 : roll < 75 ? 2 : 1;
    return roll < 42 ? 0 : roll < 70 ? 4 : 1;
  }

  /**
   * Dense 64 × 64 blockout. Building footprints are cut to the lot interior;
   * archetypes change by district instead of repeating one generic mega-cube.
   */
  function buildBuildings(r, roads, blocks) {
    var buildings = [];
    var currentBlockBuildings = [];
    var landmarkCol = Math.floor(GRID_SIZE / 2);
    var landmarkRow = Math.round(GRID_SIZE * 0.69);
    var landmarkBlock = blocks.find(function (block) {
      return block.col === landmarkCol && block.row === landmarkRow;
    });
    var landmarkEast = blocks.find(function (block) {
      return block.col === landmarkCol + 1 && block.row === landmarkRow;
    });
    var landmarkSouth = blocks.find(function (block) {
      return block.col === landmarkCol && block.row === landmarkRow + 1;
    });
    var cubeInset = Math.max(66, BLOCK_SIZE * 0.15);
    var cubeRight = landmarkEast ? landmarkEast.x + landmarkEast.w : landmarkBlock && landmarkBlock.x + landmarkBlock.w;
    var cubeBottom = landmarkSouth ? landmarkSouth.y + landmarkSouth.h : landmarkBlock && landmarkBlock.y + landmarkBlock.h;
    var cube = {
      id: 'downtown-mega-cube',
      x: landmarkBlock ? landmarkBlock.x + cubeInset : SIZE / 2 + cubeInset,
      y: landmarkBlock ? landmarkBlock.y + cubeInset : SIZE * 0.69 + cubeInset,
      w: landmarkBlock ? cubeRight - landmarkBlock.x - cubeInset * 2 : BLOCK_SIZE * 2 - cubeInset * 2,
      h: landmarkBlock ? cubeBottom - landmarkBlock.y - cubeInset * 2 : BLOCK_SIZE * 2 - cubeInset * 2,
      floors: 18, tone: 0, districtId: 'downtown',
      material: 'monolith', texture: 'cube-grid', form: 'landmark-cube',
      cubeDepth: 96, accent: '#ffd166', landmark: true, name: 'GTR Central Tower',
    };

    function addLot(x, y, w, h, district, form) {
      var minLot = Math.max(50, BLOCK_SIZE * 0.1);
      if (w < minLot || h < minLot || CORE.isWater(x + w / 2, y + h / 2, SIZE)) return;
      var lot = { x: x, y: y, w: w, h: h };
      if (roadCutsLot(x, y, w, h, roads, 20) || overlapsLot(lot, cube, 60)) return;
      if (currentBlockBuildings.some(function (other) { return overlapsLot(lot, other, 18); })) return;
      var materials = MATERIALS_BY_DISTRICT[district.id] || ['concrete', 'metal'];
      var material = materials[r.int(0, materials.length - 1)];
      var textures = TEXTURES_BY_MATERIAL[material] || ['grid', 'panels'];
      var towerDistrict = district.id === 'downtown' || district.id === 'clubland';
      var floors = towerDistrict ? r.int(4, 12) : r.int(1, district.id === 'hood' ? 3 : 5);
      if (district.id === 'docks' || district.id === 'spillway') floors = r.int(1, 2);
      var building = {
        id: 'lot-' + buildings.length,
        x: x, y: y, w: w, h: h, floors: floors,
        tone: r.int(0, 2), districtId: district.id,
        material: material,
        texture: textures[r.int(0, textures.length - 1)],
        form: form || 'cube',
        cubeDepth: r.int(8, 24),
        accent: district.accent,
      };
      buildings.push(building);
      currentBlockBuildings.push(building);
    }

    blocks.forEach(function (block) {
      if (block.kind === 'water' || block.kind === 'park') return;
      var district = MAP.districts.filter(function (d) { return d.id === block.districtId; })[0];
      if (!district) return;
      currentBlockBuildings = [];
      var cellX = block.x, cellY = block.y;
      var inset = Math.max(66, BLOCK_SIZE * 0.15);
      var x0 = cellX + inset, y0 = cellY + inset;
      var cellW = block.w - inset * 2, cellH = block.h - inset * 2;
      var marginX = cellW * 0.065, marginY = cellH * 0.065;
      var innerX = x0 + marginX, innerY = y0 + marginY;
      var innerW = cellW - marginX * 2, innerH = cellH - marginY * 2;
      var type = districtBlockPattern(district.id, r);
      if (block.kind === 'yard') type = district.id === 'spillway' ? 4 : 0;

      if (type === 0) {
        // Портовые ангары/заводы: корпус и отдельная погрузочная пристройка,
        // разделённые сервисным проездом, а не слитые в один силуэт.
        addLot(innerX + innerW * 0.04, innerY + innerH * 0.10,
          innerW * 0.61, innerH * 0.76, district, 'warehouse-cube');
        addLot(innerX + innerW * 0.71, innerY + innerH * 0.61,
          innerW * 0.25, innerH * 0.28, district, 'service-block');
      } else if (type === 1) {
        // Длинные фасадные корпуса с проходом во внутренний двор.
        addLot(innerX, innerY + innerH * 0.05, innerW * 0.43, innerH * 0.86, district, 'row-block');
        addLot(innerX + innerW * 0.54, innerY + innerH * 0.05, innerW * 0.43, innerH * 0.86, district, 'row-block');
      } else if (type === 2) {
        // Четыре дома образуют закрытый двор, как в плотных жилых районах.
        addLot(innerX, innerY, innerW * 0.46, innerH * 0.43, district, 'corner-block');
        addLot(innerX + innerW * 0.54, innerY, innerW * 0.46, innerH * 0.43, district, 'corner-block');
        addLot(innerX, innerY + innerH * 0.57, innerW * 0.46, innerH * 0.43, district, 'corner-block');
        addLot(innerX + innerW * 0.54, innerY + innerH * 0.57, innerW * 0.46, innerH * 0.43, district, 'corner-block');
      } else if (type === 3) {
        // Даунтаун и клубы: башня и два самостоятельных низких корпуса.
        // Отступы оставляют проходы между объёмами, а не сливают их в пятно.
        addLot(innerX + innerW * 0.33, innerY + innerH * 0.12,
          innerW * 0.34, innerH * 0.62, district, 'tower-block');
        addLot(innerX + innerW * 0.04, innerY + innerH * 0.60,
          innerW * 0.25, innerH * 0.31, district, 'annex');
        addLot(innerX + innerW * 0.71, innerY + innerH * 0.60,
          innerW * 0.25, innerH * 0.31, district, 'annex');
      } else {
        // Разрозненные корпуса и пустая площадка для свалки/заднего двора.
        addLot(innerX + innerW * 0.04, innerY + innerH * 0.22,
          innerW * 0.42, innerH * 0.64, district, 'yard-block');
        addLot(innerX + innerW * 0.55, innerY + innerH * 0.08,
          innerW * 0.40, innerH * 0.36, district, 'yard-block');
        addLot(innerX + innerW * 0.55, innerY + innerH * 0.54,
          innerW * 0.40, innerH * 0.34, district, 'yard-block');
      }
    });

    // Landmark uses one complete cell, leaving its four surrounding streets clear.
    buildings.push(cube);
    return buildings;
  }

  function buildParks(blocks, r) {
    var parks = [];
    blocks.forEach(function (block) {
      if (block.kind !== 'park') return;
      var padX = block.w * 0.11, padY = block.h * 0.11;
      parks.push({
        id: 'park-' + block.col + '-' + block.row,
        districtId: block.districtId,
        x: block.x + block.w / 2,
        y: block.y + block.h / 2,
        w: block.w - padX * 2,
        h: block.h - padY * 2,
        r: Math.min(block.w, block.h) * 0.38,
        shape: 'square',
        tone: r.int(0, 3),
      });
    });
    return parks;
  }

  /** Trees live in parks and selected residential yards, not in road lanes. */
  function buildProps(r, buildings, parks) {
    var trees = [], lamps = [];
    parks.forEach(function (park) {
      var count = r.int(4, 8);
      for (var i = 0; i < count; i++) {
        var x = park.x + r.range(-park.w * 0.4, park.w * 0.4);
        var y = park.y + r.range(-park.h * 0.4, park.h * 0.4);
        if (!insideAny(buildings, x, y, 26)) trees.push({ x: x, y: y, s: r.range(0.8, 1.5), r: r.range(12, 22) });
      }
    });
    for (var j = 0; j < GRID_SIZE * 24; j++) {
      var lx = r.range(160, SIZE - 160), ly = r.range(160, SIZE - 160);
      if (CORE.isWater(lx, ly, SIZE)) continue;
      lamps.push({ x: lx, y: ly });
    }
    return { trees: trees, lamps: lamps };
  }

  function insideAny(buildings, x, y, pad) {
    var candidates = querySpatialIndex(buildings.spatialIndex,
      x - pad, y - pad, x + pad, y + pad) || buildings;
    for (var i = 0; i < candidates.length; i++) {
      var b = candidates[i];
      if (x > b.x - pad && x < b.x + b.w + pad && y > b.y - pad && y < b.y + b.h + pad) return true;
    }
    return false;
  }

  /** Spatial hashes keep camera and collision queries local in the dense city. */
  function attachSpatialIndex(items, getBounds, cellSize) {
    var buckets = Object.create(null);
    items.forEach(function (item) {
      var bounds = getBounds(item);
      if (!bounds) return;
      var left = Math.floor(bounds.left / cellSize);
      var right = Math.floor(bounds.right / cellSize);
      var top = Math.floor(bounds.top / cellSize);
      var bottom = Math.floor(bounds.bottom / cellSize);
      for (var gx = left; gx <= right; gx++) {
        for (var gy = top; gy <= bottom; gy++) {
          var key = gx + ':' + gy;
          if (!buckets[key]) buckets[key] = [];
          buckets[key].push(item);
        }
      }
    });
    var index = { cellSize: cellSize, buckets: buckets };
    Object.defineProperty(items, 'spatialIndex', { value: index, enumerable: false });
    return index;
  }

  function buildBuildingIndex(buildings) {
    return attachSpatialIndex(buildings, function (building) {
      return { left: building.x, top: building.y,
        right: building.x + building.w, bottom: building.y + building.h };
    }, Math.max(128, BLOCK_SIZE * 0.5));
  }

  /** Точки интереса: играбельные объекты карты. */
  function buildPois(r, buildings, blocks) {
    var pois = [];
    var byDistrict = {};
    var blocksByDistrict = {};
    MAP.districts.forEach(function (d) { byDistrict[d.id] = []; blocksByDistrict[d.id] = []; });
    blocks.forEach(function (block) {
      if (block.districtId && block.kind !== 'water') blocksByDistrict[block.districtId].push(block);
    });

    function addPoi(type, districtId, count, meta) {
      var spawn = byDistrict[districtId];
      for (var i = 0; i < count; i++) {
        var p = findFreePoint(r, buildings, spawn, blocksByDistrict[districtId]);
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

    // Больше игровых точек распределено по всему городу, не только у спавна.
    MAP.districts.forEach(function (d) {
      addPoi('job', d.id, d.id === 'docks' || d.id === 'market' ? 4 : 3,
        { r: 170, name: d.id === 'docks' ? 'Склад вакансий' : 'Работа района' });
    });
    MAP.districts.forEach(function (d) {
      addPoi('food', d.id, d.id === 'market' ? 7 : 5, { r: 140, name: 'Еда' });
      addPoi('home', d.id, 2, { r: 150, name: 'Ночлежка' });
    });
    addPoi('bank', 'downtown', 2, { r: 160, name: 'Банк «Сытый хвост»' });
    addPoi('bank', 'clubland', 1, { r: 150, name: 'Обменник' });
    addPoi('bank', 'market', 1, { r: 150, name: 'Касса рынка' });
    addPoi('bank', 'docks', 1, { r: 150, name: 'Портовая касса' });
    MAP.districts.forEach(function (d) {
      addPoi('crime', d.id, d.id === 'downtown' ? 5 : 4, { r: 150, name: 'Тёмное дело' });
      addPoi('business', d.id, 3, { r: 160, name: 'Помещение под бизнес' });
      addPoi('gang', d.id, 2, { r: 170, name: 'Штаб банды' });
    });

    return pois;
  }

  function findFreePoint(r, buildings, avoid, districtBlocks) {
    var candidates = districtBlocks || [];
    for (var attempt = 0; attempt < 100; attempt++) {
      var x, y;
      if (candidates.length) {
        var block = candidates[r.int(0, candidates.length - 1)];
        x = block.x + r.range(90, block.w - 90);
        y = block.y + r.range(90, block.h - 90);
      } else {
        var pick = MAP.districts[r.int(0, MAP.districts.length - 1)];
        x = SIZE * pick.x + r.range(-SIZE * 0.09, SIZE * 0.09);
        y = SIZE * pick.y + r.range(-SIZE * 0.09, SIZE * 0.09);
      }
      if (x < 160 || y < 160 || x > SIZE - 160 || y > SIZE - 160) continue;
      if (CORE.isWater(x, y, SIZE)) continue;
      if (insideAny(buildings, x, y, 72)) continue;
      if (avoid.some(function (p) { return Math.hypot(p.x - x, p.y - y) < 310; })) continue;
      return { x: x, y: y };
    }
    return null;
  }

  function authoredWorldPoint(point) {
    if (!MAP_DATA || !Array.isArray(point) || point.length < 2) return null;
    var mapWidth = Number(MAP_DATA.width) || 1024;
    var mapHeight = Number(MAP_DATA.height) || 1024;
    return {
      x: CORE.clamp(Number(point[0]) / mapWidth * SIZE, 0, SIZE),
      y: CORE.clamp(Number(point[1]) / mapHeight * SIZE, 0, SIZE),
    };
  }

  function placePoisOnAuthoredMap(pois) {
    if (!MAP_DATA || !Array.isArray(MAP_DATA.poiAnchors) || !MAP_DATA.poiAnchors.length) return;
    var anchors = MAP_DATA.poiAnchors.map(function (point, index) {
      var pos = authoredWorldPoint(point);
      if (!pos) return null;
      pos.anchorIndex = index;
      pos.districtId = CORE.districtAt(pos.x, pos.y, SIZE).id;
      return pos;
    }).filter(Boolean);
    var queues = {};
    anchors.forEach(function (anchor) {
      (queues[anchor.districtId] || (queues[anchor.districtId] = [])).push(anchor);
    });
    var preferred = authoredWorldPoint(MAP_DATA.spawn) || { x: SIZE * 0.205, y: SIZE * 0.205 };
    Object.keys(queues).forEach(function (districtId) {
      queues[districtId].sort(function (a, b) {
        var da = Math.hypot(a.x - preferred.x, a.y - preferred.y);
        var db = Math.hypot(b.x - preferred.x, b.y - preferred.y);
        return da - db || a.anchorIndex - b.anchorIndex;
      });
    });
    var fallback = anchors.slice().sort(function (a, b) {
      return a.anchorIndex - b.anchorIndex;
    });
    var used = Object.create(null);
    function take(queue) {
      while (queue && queue.length) {
        var anchor = queue.shift();
        if (used[anchor.anchorIndex]) continue;
        used[anchor.anchorIndex] = true;
        return anchor;
      }
      return null;
    }
    pois.forEach(function (poi) {
      var anchor = take(queues[poi.districtId]);
      if (!anchor) anchor = take(fallback);
      if (!anchor) return;
      poi.x = anchor.x;
      poi.y = anchor.y;
      poi.districtId = anchor.districtId;
    });
  }

  function buildAuthoredTrafficRoutes() {
    if (!MAP_DATA || !Array.isArray(MAP_DATA.trafficRoutes)) return [];
    var scaleX = SIZE / (Number(MAP_DATA.width) || 1024);
    var scaleY = SIZE / (Number(MAP_DATA.height) || 1024);
    return MAP_DATA.trafficRoutes.map(function (route, index) {
      return {
        id: 'traced-route-' + index,
        kind: 'avenue',
        className: 'traced-road',
        x1: Number(route[0]) * scaleX,
        y1: Number(route[1]) * scaleY,
        x2: Number(route[2]) * scaleX,
        y2: Number(route[3]) * scaleY,
        trafficCount: Math.max(1, Math.min(5, Number(route[4]) || 2)),
        width: 72,
      };
    }).filter(function (route) {
      return Math.hypot(route.x2 - route.x1, route.y2 - route.y1) >= SIZE / 1024 * 24;
    });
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

    var grid = buildGridLayout(r);
    var roads = buildRoads(r, grid);
    var blocks = buildCityBlocks(r, grid);
    buildAlleys(r, blocks, roads);
    var neighborhoods = buildNeighborhoods(grid);
    var spatialCellSize = Math.max(128, BLOCK_SIZE * 0.5);
    // Build this once before placing footprints; roadCutsLot uses it to avoid
    // doing a full-city scan for every lot. The same index is used by renderer.
    attachSpatialIndex(roads, function (road) {
      var pad = road.width / 2;
      return { left: Math.min(road.x1, road.x2) - pad, top: Math.min(road.y1, road.y2) - pad,
        right: Math.max(road.x1, road.x2) + pad, bottom: Math.max(road.y1, road.y2) + pad };
    }, spatialCellSize);
    var buildings = buildBuildings(r, roads, blocks);
    // Props and POI placement repeatedly test clear points. Index buildings
    // now, before those searches, rather than after the expensive work is done.
    buildBuildingIndex(buildings);
    var parks = buildParks(blocks, r);
    var props = buildProps(r, buildings, parks);
    var pois = buildPois(r, buildings, blocks);
    placePoisOnAuthoredMap(pois);
    var trafficRoutes = buildAuthoredTrafficRoutes();
    attachSpatialIndex(blocks, function (block) {
      return { left: block.x, top: block.y, right: block.x + block.w, bottom: block.y + block.h };
    }, spatialCellSize);
    attachSpatialIndex(parks, function (park) {
      return { left: park.x - park.w / 2, top: park.y - park.h / 2,
        right: park.x + park.w / 2, bottom: park.y + park.h / 2 };
    }, spatialCellSize);
    attachSpatialIndex(props.trees, function (tree) {
      var radius = tree.r || 22;
      return { left: tree.x - radius, top: tree.y - radius,
        right: tree.x + radius, bottom: tree.y + radius };
    }, spatialCellSize);
    attachSpatialIndex(pois, function (poi) {
      return { left: poi.x - poi.r, top: poi.y - poi.r,
        right: poi.x + poi.r, bottom: poi.y + poi.r };
    }, spatialCellSize);
    var world = {
      schema: 'rat-city-world/3',
      mapArtworkId: 'gta2-anywhere-city',
      gameplayMapMode: MAP_DATA ? 'authored' : 'procedural',
      seed: s,
      size: SIZE,
      gridSize: GRID_SIZE,
      blockSize: BLOCK_SIZE,
      gridX: grid.x,
      gridY: grid.y,
      water: { top: WATER_TOP, bottom: WATER_BOTTOM },
      bridges: BRIDGES.map(function (fraction, idx) {
        return { id: 'bridge-' + (idx + 1), x: SIZE * fraction };
      }),
      districts: MAP.districts,
      neighborhoods: neighborhoods,
      blocks: blocks,
      roads: roads,
      trafficRoutes: trafficRoutes,
      buildings: buildings,
      trees: props.trees,
      lamps: props.lamps,
      parks: parks,
      pois: pois,
      spawn: findSpawn(),
      summary: function () {
        return {
          size: SIZE,
          gridSize: GRID_SIZE,
          blocks: blocks.length,
          landBlocks: blocks.filter(function (b) { return b.kind !== 'water'; }).length,
          districts: MAP.districts.length,
          neighborhoods: neighborhoods.length,
          bridges: BRIDGES.length,
          roads: roads.length,
          avenues: roads.filter(function (road) { return road.kind === 'avenue'; }).length,
          gameplayMapMode: MAP_DATA ? 'authored' : 'procedural',
          trafficRoutes: trafficRoutes.length,
          buildings: buildings.length,
          texturedBuildings: buildings.filter(function (b) { return !!b.texture; }).length,
          largeCubes: buildings.filter(function (b) { return b.form === 'landmark-cube'; }).length,
          parks: parks.length,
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

  function findSpawn() {
    // The asset-build tracer selects the nearest clear point to the chosen
    // northwest starting block, using the same mask as gameplay collision.
    var authoredSpawn = MAP_DATA && authoredWorldPoint(MAP_DATA.spawn);
    if (authoredSpawn) return { x: authoredSpawn.x, y: authoredSpawn.y };
    return { x: SIZE * (210.5 / 1024), y: SIZE * (210.5 / 1027) };
  }

  function clearCache() {
    var n = Object.keys(cache).length;
    cache = {};
    return n;
  }

  return {
    VERSION: '0.3.0',
    SIZE: SIZE,
    GRID_SIZE: GRID_SIZE,
    BLOCK_SIZE: BLOCK_SIZE,
    WATER_TOP: WATER_TOP,
    WATER_BOTTOM: WATER_BOTTOM,
    BRIDGES: BRIDGES,
    generate: generate,
    clearCache: clearCache,
  };
});
