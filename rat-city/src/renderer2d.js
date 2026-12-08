/* ============================================================
   GTR — рендерер 2D-города (src/renderer2d.js)
   ------------------------------------------------------------
   Основная сцена рисует векторную перерисовку Anywhere City, автоматически
   трассированную из исходного плана: кварталы, крыши, каналы и уличная сетка
   остаются отдельными масштабируемыми контурами; сверху идут игровые акторы.
   Процедурный blockout и старая боковая проекция оставлены как fallback
   и для регрессионных тестов.

   Все активные объекты используют общие координаты, сиды, POI и сеть.
   Масштаб карты постоянен во время движения; камера прокручивается
   за игроком по X и Y.
   ============================================================ */
(function (root) {
  'use strict';

  var CORE = root.RatCityCore;
  var AV = root.RatCityAvatar;

  function hexA(hex, a) {
    var h = String(hex || '#ffffff').replace('#', '');
    if (h.length === 3) h = h[0] + h[0] + h[1] + h[1] + h[2] + h[2];
    var n = parseInt(h, 16) || 0;
    return 'rgba(' + ((n >> 16) & 255) + ',' + ((n >> 8) & 255) + ',' + (n & 255) + ',' + a + ')';
  }

  function parseHex(c) {
    var n = parseInt(String(c || '#000000').replace('#', ''), 16) || 0;
    return [(n >> 16) & 255, (n >> 8) & 255, n & 255];
  }

  function rgbToHex(r, g, b) {
    return '#' + [r, g, b].map(function (v) {
      var s = Math.max(0, Math.min(255, Math.round(v))).toString(16);
      return s.length === 1 ? '0' + s : s;
    }).join('');
  }

  function mix(a, b, t) {
    var A = parseHex(a), B = parseHex(b);
    return rgbToHex(A[0] + (B[0] - A[0]) * t, A[1] + (B[1] - A[1]) * t, A[2] + (B[2] - A[2]) * t);
  }

  var SKY_NIGHT_TOP = '#050b14';
  var SKY_NIGHT_MID = '#0d2233';
  var SKY_DAY_TOP = '#4d93b8';
  var SKY_DAY_MID = '#c3dbe2';

  function create(opts) {
    var canvas = opts.canvas;
    var ctx = canvas.getContext('2d');
    var st = {
      w: 1280, h: 800, dpr: 1,
      camX: 0, camY: 0,
      hs: 0.42, ds: 0.14,
      ground: 0,
      time: 0,
      starSeed: 2026,
      depthMax: 7000,
    };
    var minimapBaseCache = new WeakMap();
    var gta2MapImage = null;
    var gta2MapFailed = false;
    var gta2GameplayMapImage = null;
    var gta2GameplayMapFailed = false;
    var gta2CollisionImage = null;
    var gta2CollisionFailed = false;
    var gta2MapCollision = null;
    var topDownTexturesRequested = false;
    var topDownTextureImages = Object.create(null);
    var topDownTextureTiles = Object.create(null);
    var topDownTexturePatterns = Object.create(null);
    var TOPDOWN_TEXTURES = {
      asphalt: 'assets/texture-asphalt.webp',
      grass: 'assets/texture-grass.webp',
      rooftop: 'assets/texture-rooftop.webp',
      sidewalk: 'assets/texture-sidewalk.webp',
    };

    function buildGta2CollisionMask(image) {
      var doc = root && root.document;
      if (!doc || typeof doc.createElement !== 'function') return;
      try {
        var raster = doc.createElement('canvas');
        var sourceWidth = image.naturalWidth || image.width;
        var sourceHeight = image.naturalHeight || image.height;
        // The source-aligned collision atlas uses reference dimensions; keep
        // collision tests at its native 1024x1027 footprint.
        var collisionScale = Math.min(1, 1027 / Math.max(sourceWidth, sourceHeight));
        raster.width = Math.max(1, Math.round(sourceWidth * collisionScale));
        raster.height = Math.max(1, Math.round(sourceHeight * collisionScale));
        var rasterCtx = raster.getContext('2d', { willReadFrequently: true });
        if (!rasterCtx || !raster.width || !raster.height) return;
        rasterCtx.drawImage(image, 0, 0, raster.width, raster.height);
        var pixels = rasterCtx.getImageData(0, 0, raster.width, raster.height).data;
        var blocked = new Uint8Array(raster.width * raster.height);
        var water = new Uint8Array(raster.width * raster.height);
        for (var i = 0, p = 0; i < pixels.length; i += 4, p++) {
          var red = pixels[i], green = pixels[i + 1], blue = pixels[i + 2];
          var luminance = red * 0.299 + green * 0.587 + blue * 0.114;
          // The traced gameplay atlas uses a dedicated blue palette only for
          // the reference waterways; the old overview's blue district wash is
          // deliberately not used as a collision signal.
          water[p] = red < 55 && green > 75 && blue > 130 && blue - red > 50 &&
            blue - green > 30 && luminance > 70 ? 1 : 0;
          blocked[p] = luminance < 55 && !water[p] ? 1 : 0;
        }
        var visited = new Uint8Array(water.length);
        var queue = new Int32Array(water.length);
        var minWaterRegion = 250;
        for (var start = 0; start < water.length; start++) {
          if (!water[start] || visited[start]) continue;
          var head = 0, tail = 0;
          queue[tail++] = start;
          visited[start] = 1;
          while (head < tail) {
            var current = queue[head++];
            var cx = current % raster.width;
            var cy = (current / raster.width) | 0;
            for (var oy = -1; oy <= 1; oy++) {
              for (var ox = -1; ox <= 1; ox++) {
                if (!ox && !oy) continue;
                var nx = cx + ox, ny = cy + oy;
                if (nx < 0 || ny < 0 || nx >= raster.width || ny >= raster.height) continue;
                var next = ny * raster.width + nx;
                if (water[next] && !visited[next]) {
                  visited[next] = 1;
                  queue[tail++] = next;
                }
              }
            }
          }
          if (tail < minWaterRegion) {
            for (var qi = 0; qi < tail; qi++) water[queue[qi]] = 0;
          }
        }
        gta2MapCollision = { width: raster.width, height: raster.height, blocked: blocked, water: water };
      } catch (err) {
        // Cross-origin or canvas-read restrictions must not prevent the city from loading.
        gta2MapCollision = null;
      }
    }

    function ensureGta2Map() {
      if (gta2MapImage || gta2MapFailed || !root || typeof root.Image !== 'function') return gta2MapImage;
      try {
        var image = new root.Image();
        gta2MapImage = image;
        image.decoding = 'async';
        image.onerror = function () { gta2MapFailed = true; };
        var source = 'assets/anywhere-city-map-reference.webp';
        if (root.document && root.document.baseURI && typeof URL !== 'undefined') {
          source = new URL(source, root.document.baseURI).href;
        }
        image.src = source;
      } catch (err) {
        gta2MapFailed = true;
      }
      return gta2MapImage;
    }

    function ensureGta2GameplayMap() {
      if (gta2GameplayMapImage || gta2GameplayMapFailed || !root || typeof root.Image !== 'function') return gta2GameplayMapImage;
      try {
        var image = new root.Image();
        gta2GameplayMapImage = image;
        image.decoding = 'async';
        image.onerror = function () { gta2GameplayMapFailed = true; };
        var source = 'assets/anywhere-city-gameplay.svg';
        if (root.document && root.document.baseURI && typeof URL !== 'undefined') {
          source = new URL(source, root.document.baseURI).href;
        }
        image.src = source;
      } catch (err) {
        gta2GameplayMapFailed = true;
      }
      return gta2GameplayMapImage;
    }

    function ensureGta2CollisionMap() {
      if (gta2CollisionImage || gta2CollisionFailed || !root || typeof root.Image !== 'function') return gta2CollisionImage;
      try {
        var image = new root.Image();
        gta2CollisionImage = image;
        image.decoding = 'async';
        image.onload = function () { buildGta2CollisionMask(image); };
        image.onerror = function () { gta2CollisionFailed = true; };
        var source = 'assets/anywhere-city-collision.webp';
        if (root.document && root.document.baseURI && typeof URL !== 'undefined') {
          source = new URL(source, root.document.baseURI).href;
        }
        image.src = source;
      } catch (err) {
        gta2CollisionFailed = true;
      }
      return gta2CollisionImage;
    }

    function ensureTopDownTextures() {
      if (topDownTexturesRequested || !root || typeof root.Image !== 'function') return;
      topDownTexturesRequested = true;
      Object.keys(TOPDOWN_TEXTURES).forEach(function (name) {
        try {
          var image = new root.Image();
          topDownTextureImages[name] = image;
          image.decoding = 'async';
          image.onload = function () {
            topDownTextureTiles[name] = null;
            topDownTexturePatterns[name] = null;
          };
          image.onerror = function () { topDownTextureImages[name] = null; };
          var source = TOPDOWN_TEXTURES[name];
          if (root.document && root.document.baseURI && typeof URL !== 'undefined') {
            source = new URL(source, root.document.baseURI).href;
          }
          image.src = source;
        } catch (err) {
          topDownTextureImages[name] = null;
        }
      });
    }

    function textureTile(name) {
      var image = topDownTextureImages[name];
      if (!image || !image.complete || !(image.naturalWidth || image.width)) return null;
      if (topDownTextureTiles[name]) return topDownTextureTiles[name];
      var doc = root && root.document;
      if (!doc || typeof doc.createElement !== 'function') return null;
      try {
        var tile = doc.createElement('canvas');
        tile.width = 256;
        tile.height = 256;
        var tileContext = tile.getContext('2d');
        if (!tileContext) return null;
        tileContext.imageSmoothingEnabled = true;
        tileContext.drawImage(image, 0, 0, tile.width, tile.height);
        topDownTextureTiles[name] = tile;
        return tile;
      } catch (err) {
        return null;
      }
    }

    function topDownTexturePattern(context, name, zoom, originX, originY) {
      var tile = textureTile(name);
      if (!tile || !context || typeof context.createPattern !== 'function') return null;
      var cached = topDownTexturePatterns[name];
      if (!cached || cached.context !== context) {
        try {
          cached = { context: context, pattern: context.createPattern(tile, 'repeat') };
          if (!cached.pattern) return null;
          topDownTexturePatterns[name] = cached;
        } catch (err) {
          return null;
        }
      }
      var pattern = cached.pattern;
      if (typeof pattern.setTransform === 'function') {
        var tilePixels = Math.max(44, Math.min(160, 420 * zoom));
        var scale = tilePixels / tile.width;
        try {
          pattern.setTransform({
            a: scale, b: 0, c: 0, d: scale,
            e: originX, f: originY,
          });
        } catch (err) {
          // Browsers without CanvasPattern.setTransform keep the crisp base art.
          return null;
        }
      } else {
        return null;
      }
      return pattern;
    }

    function topDownTextureStatus() {
      var status = {};
      Object.keys(TOPDOWN_TEXTURES).forEach(function (name) {
        var image = topDownTextureImages[name];
        status[name] = !!(image && image.complete && (image.naturalWidth || image.width));
      });
      return status;
    }

    function gameplayMapStatus() {
      var image = gta2GameplayMapImage;
      var collision = gta2CollisionImage;
      var loaded = !!(image && image.complete && (image.naturalWidth || image.width));
      return {
        loaded: loaded,
        vector: loaded && /\.svg(?:$|[?#])/i.test(image.currentSrc || image.src || ''),
        collisionAssetLoaded: !!(collision && collision.complete && (collision.naturalWidth || collision.width)),
        collisionReady: !!gta2MapCollision,
        width: gta2MapCollision ? gta2MapCollision.width : 0,
        height: gta2MapCollision ? gta2MapCollision.height : 0,
      };
    }

    function mapArtworkFor(world) {
      if (!world || world.mapArtworkId !== 'gta2-anywhere-city') return null;
      if (world.mapArtworkImage) return world.mapArtworkImage;
      var image = ensureGta2Map();
      return image && image.complete && (image.naturalWidth || image.width) > 0 ? image : null;
    }

    function gameplayArtworkFor(world) {
      if (!world || world.mapArtworkId !== 'gta2-anywhere-city') return null;
      if (world.gameplayMapImage) return world.gameplayMapImage;
      var image = ensureGta2GameplayMap();
      return image && image.complete && (image.naturalWidth || image.width) > 0 ? image : null;
    }

    function drawMapArtworkMarkers(sc, context, size) {
      var world = sc.world;
      var scale = size / world.size;
      (sc.remotes || []).forEach(function (remote) {
        context.fillStyle = '#45e0c8';
        context.beginPath();
        context.arc(remote.x * scale, remote.y * scale, Math.max(2, size / 240), 0, Math.PI * 2);
        context.fill();
      });
      if (sc.player) {
        var marker = Math.max(4, size / 120);
        var playerX = sc.player.x * scale, playerY = sc.player.y * scale;
        context.fillStyle = '#fff4be';
        context.beginPath(); context.arc(playerX, playerY, marker, 0, Math.PI * 2); context.fill();
        context.strokeStyle = 'rgba(255, 209, 102, 0.92)';
        context.lineWidth = Math.max(1.5, size / 450);
        context.beginPath(); context.arc(playerX, playerY, marker * 1.7, 0, Math.PI * 2); context.stroke();
      }
    }

    function isMapBlocked(world, x, y, radius) {
      if (!world || world.mapArtworkId !== 'gta2-anywhere-city' || world.gameplayMapMode === 'procedural') return null;
      var image = ensureGta2CollisionMap();
      if (gta2CollisionFailed) return null;
      if (!gta2MapCollision || !image || !image.complete) return null;
      var mask = gta2MapCollision;
      var size = world.size;
      if (x < 0 || y < 0 || x >= size || y >= size) return true;
      var cx = x / size * mask.width, cy = y / size * mask.height;
      var reach = Math.max(0.65, (Number(radius) || 0) / size * mask.width);
      var probes = [[0, 0], [1, 0], [-1, 0], [0, 1], [0, -1], [0.7, 0.7], [-0.7, 0.7], [0.7, -0.7], [-0.7, -0.7]];
      for (var i = 0; i < probes.length; i++) {
        var px = Math.floor(cx + probes[i][0] * reach);
        var py = Math.floor(cy + probes[i][1] * reach);
        if (px < 0 || py < 0 || px >= mask.width || py >= mask.height) return true;
        var index = py * mask.width + px;
        if (mask.blocked[index] || mask.water[index]) return true;
      }
      return false;
    }

    function resize(w, h, dpr) {
      st.w = w; st.h = h; st.dpr = dpr || 1;
      canvas.width = Math.max(1, Math.floor(w * st.dpr));
      canvas.height = Math.max(1, Math.floor(h * st.dpr));
      if (canvas.style) {
        canvas.style.width = w + 'px';
        canvas.style.height = h + 'px';
      }
      // Горизонтальный масштаб: на широком экране видно больше улицы.
      /* Масштаб улицы задаётся так, чтобы СВОЯ КРЫСА была крупной
         (≈ 74–86 CSS-px по высоте) на любом экране. Раньше формула
         зависела от ширины кадра: на телефоне 393 px выходило hs≈0.32
         и крыса ростом ~30 px — игрок не находил себя на экране.
         Рост крысы на экране = hs * 77.4 (высота стикмена 64 * 1.12 * 1.08),
         поэтому hs берём прямо из желаемого роста и только подрезаем
         сверху, чтобы на 4K не открылась вся карта целиком. */
      /* Масштаб улицы. Первая попытка «крыса крупнее» (hs до 0.92)
         превратила город в узкий коридор между гигантскими домами: на
         телефоне в кадр влезало ~420 м при домах по 300-500 м.
         Правильный обмен: держим широкую улицу (700+ м в кадре), а себя
         делаем читаемым масштабом и контрастом (см. drawRat), а не
         приближением камеры. */
      var wantPx = 40 + Math.max(0, Math.min(18, (w - 380) / 55));
      var pxPerMeter = wantPx / 77.4;
      var byWidth = w / 720;                  // на телефоне ≈0.55 → ~715 м улицы
      st.hs = Math.max(0.30, Math.min(0.62, Math.min(pxPerMeter, byWidth)));
      // Глубина сжимается сильнее, чем ширина — иначе «плоская стена».
      st.ds = st.hs * 0.34;
      // Земля — нижняя часть кадра, над ней видно дома.
      st.ground = Math.round(h * 0.78);
    }

    function toScreen(x, y) {
      return {
        x: (x - st.camX) * st.hs + st.w / 2,
        y: st.ground + (y - st.camY) * st.ds,
      };
    }

    /**
     * Экранная Y растёт вниз: отрицательная дельта уходит вдаль и должна
     * уменьшать объекты, положительная приближает их к камере и увеличивает.
     * Раньше знак был обратным: ближний план становился мельче, а дальний
     * — крупнее, из-за чего дома меняли масштаб не в ту сторону.
     */
    function depthScale(y) {
      var d = y - st.camY;
      var k = 1 + Math.max(-0.55, Math.min(0.85, d / st.depthMax));
      return Math.max(0.55, Math.min(1.15, k));
    }

    function selectVisible(items, x0, y0, x1, y1) {
      if (!Array.isArray(items) || !items.length) return [];
      var index = items.spatialIndex;
      if (!index || !index.cellSize || !index.buckets) return items;
      var size = index.cellSize;
      var gx0 = Math.floor(x0 / size), gx1 = Math.floor(x1 / size);
      var gy0 = Math.floor(y0 / size), gy1 = Math.floor(y1 / size);
      var seen = new Set(), visible = [];
      for (var gx = gx0; gx <= gx1; gx++) {
        for (var gy = gy0; gy <= gy1; gy++) {
          var bucket = index.buckets[gx + ':' + gy] || [];
          for (var i = 0; i < bucket.length; i++) {
            var item = bucket[i];
            if (seen.has(item)) continue;
            seen.add(item);
            visible.push(item);
          }
        }
      }
      return visible;
    }

    function render(sc) {
      var ctx2 = ctx;
      ctx2.setTransform(st.dpr, 0, 0, st.dpr, 0, 0);
      ctx2.clearRect(0, 0, st.w, st.h);

      var phase = sc.phase || CORE.sunPhase(sc.simSec || 0);
      var daylight = phase.daylight == null ? 0.3 : phase.daylight;
      var night = 1 - daylight;

      st.time = sc.simSec || 0;
      st.camX = sc.cam.x;
      st.camY = sc.cam.y;

      drawSky(sc, phase, daylight, night);
      drawBackdrop(sc, dayTint(phase, 0.55), night);
      drawGround(sc, night);
      drawDust(sc);
      drawTraffic(sc, night);
      drawScene(sc, phase, night);
      drawAtmosphere(sc, night, daylight);
    }

    function dayTint(phase, k) {
      return mix('#0b1a24', '#6f8b98', (phase.daylight || 0) * k);
    }

    // ---------------------------------------------------------------- небо
    function drawSky(sc, phase, daylight, night) {
      var g = ctx.createLinearGradient(0, 0, 0, st.ground + 40);
      g.addColorStop(0, mix(SKY_NIGHT_TOP, SKY_DAY_TOP, Math.min(1, daylight * 1.3)));
      g.addColorStop(0.58, mix(SKY_NIGHT_MID, SKY_DAY_MID, Math.min(1, daylight * 1.15)));
      g.addColorStop(1, mix(mix(SKY_NIGHT_MID, '#12202a', 0.5), mix(SKY_DAY_MID, '#b9b7a4', 0.5), daylight));
      ctx.fillStyle = g;
      ctx.fillRect(0, 0, st.w, st.ground + 50);

      if (night > 0.3) drawStars(night);

      var t = phase.t || 0;
      var arc = Math.sin(Math.PI * t);
      var cx = st.w * (0.12 + t * 0.76);
      var cy = st.ground * (0.72 - Math.max(0, arc) * 0.62);

      if (arc > -0.04) {
        var sunR = 30 + 16 * (1 - arc);
        var grad = ctx.createRadialGradient(cx, cy, 2, cx, cy, sunR * 4.2);
        grad.addColorStop(0, 'rgba(255, 228, 168, 0.9)');
        grad.addColorStop(0.18, 'rgba(255, 186, 112, 0.38)');
        grad.addColorStop(1, 'rgba(255, 150, 80, 0)');
        ctx.fillStyle = grad;
        ctx.beginPath(); ctx.arc(cx, cy, sunR * 4.2, 0, Math.PI * 2); ctx.fill();
        ctx.fillStyle = 'rgba(255, 246, 220, 0.95)';
        ctx.beginPath(); ctx.arc(cx, cy, sunR, 0, Math.PI * 2); ctx.fill();
      }

      if (night > 0.25) {
        var mx = st.w * (0.86 - t * 0.72);
        var my = st.ground * (0.16 + Math.max(0, -arc) * 0.3);
        ctx.globalAlpha = Math.min(1, (night - 0.2) * 1.5);
        ctx.fillStyle = 'rgba(228, 236, 246, 0.95)';
        ctx.beginPath(); ctx.arc(mx, my, 24, 0, Math.PI * 2); ctx.fill();
        ctx.fillStyle = mix(SKY_NIGHT_TOP, SKY_NIGHT_MID, 0.7);
        ctx.beginPath(); ctx.arc(mx + 9, my - 7, 20, 0, Math.PI * 2); ctx.fill();
        ctx.globalAlpha = 1;
      }

      // облака — полосы у горизонта
      ctx.fillStyle = 'rgba(226, 236, 242, ' + (0.05 + daylight * 0.12).toFixed(3) + ')';
      for (var i = 0; i < 6; i++) {
        var cw = 200 + i * 60;
        var cx2 = ((i * 340 + st.time * 4) % (st.w + cw)) - cw / 2;
        var cy2 = st.ground * (0.16 + (i % 3) * 0.12);
        ctx.beginPath();
        ctx.ellipse(cx2, cy2, cw, 14 + i * 2, 0, 0, Math.PI * 2);
        ctx.fill();
      }
      void sc;
    }

    function drawStars(night) {
      var alpha = Math.min(0.85, (night - 0.25) * 1.3);
      var r = CORE.rng(st.starSeed);
      for (var i = 0; i < 120; i++) {
        var x = r.next() * st.w;
        var y = r.next() * st.ground * 0.62;
        var a = alpha * (0.35 + r.next() * 0.65) * (0.7 + 0.3 * Math.sin(st.time * 1.4 + i));
        ctx.fillStyle = 'rgba(232, 240, 255, ' + a.toFixed(2) + ')';
        var s = r.next() < 0.85 ? 1 : 2;
        ctx.fillRect(x, y, s, s);
      }
    }

    // ---------------------------------------------------------------- дальний город
    //
    // Дымка домов в глубине: не участвует в геймплее, но создаёт
    // «объём» улицы. Три слоя с разной скоростью прокрутки.
    function drawBackdrop(sc, baseColor, night) {
      var layers = [
        { k: 0.12, hBase: 0.42, hi: 130, w: 70, alpha: 0.55 },
        { k: 0.24, hBase: 0.5, hi: 160, w: 60, alpha: 0.8 },
        { k: 0.4, hBase: 0.6, hi: 120, w: 52, alpha: 1 },
      ];
      var day = 1 - Math.min(1, Math.max(0, night));
      layers.forEach(function (L, li) {
        /* Днём дальние планы — не чёрные плиты, а светлеющие к горизонту
           дома: воздушная перспектива работает наоборот к привычной —
           дальний слой СВЕТЛЕЕ, потому что в дымке. Ночью — наоборот. */
        var color = day > 0.45
          ? mix(mix(baseColor, '#c3d2d8', 0.24 + li * 0.16), '#0a1218', (1 - day) * 0.5)
          : mix(baseColor, '#060d12', 0.35 + li * 0.1);
        var ox = sc.cam.x * L.k;
        var blockW = L.w;
        var start = Math.floor((ox - st.w) / blockW) * blockW;
        ctx.fillStyle = color;
        var r = CORE.rng(101 + li * 31);
        for (var bx = start; bx < ox + st.w + blockW; bx += blockW) {
          var h = st.ground * L.hBase * (0.55 + r.next() * 0.6) * (L.hi / 160 + 0.4);
          var w = blockW * (0.66 + r.next() * 0.28);
          var sx = bx - ox + st.w / 2 - blockW / 2;
          ctx.fillRect(sx, st.ground - h, w, h + 4);
          /* Днём — регулярная сетка окон, чтобы силуэт читался домом.
             Без неё три плана складывались в «серые плиты» на скриншоте. */
          if (day > 0.45) {
            ctx.fillStyle = hexA('#2b3d47', 0.20 * day);
            var gapX = 13, gapY = 17;
            for (var dy2 = st.ground - h + 12; dy2 < st.ground - 16; dy2 += gapY) {
              for (var dx2 = sx + 5; dx2 < sx + w - 7; dx2 += gapX) {
                ctx.fillRect(dx2, dy2, Math.max(2, gapX * 0.38), Math.max(2, gapY * 0.42));
              }
            }
            // светлая кромка крыши — верх дома не сливается с небом
            ctx.fillStyle = hexA('#e8f0f2', 0.16 * day);
            ctx.fillRect(sx, st.ground - h, w, Math.max(1, 2 * L.k + 1));
          }
          // редкие светящиеся окна
          if (night > 0.35) {
            var rw = CORE.rng(700 + li * 13 + Math.round(bx));
            for (var wy = st.ground - h + 10; wy < st.ground - 12; wy += 16) {
              for (var wx = sx + 6; wx < sx + w - 6; wx += 12) {
                if (rw.next() > 0.86) {
                  ctx.fillStyle = rw.next() < 0.5 ? 'rgba(255, 209, 102, ' + (0.35 * night).toFixed(2) + ')' : 'rgba(120, 220, 240, ' + (0.3 * night).toFixed(2) + ')';
                  ctx.fillRect(wx, wy, 3, 5);
                  ctx.fillStyle = color;
                }
              }
            }
          }
        }
        // слой дымки между планами
        var fogA = 0.2 + (1 - day) * 0.42;
        var fog = ctx.createLinearGradient(0, st.ground - st.ground * L.hBase * 0.8, 0, st.ground + 20);
        fog.addColorStop(0, 'rgba(10, 20, 28, 0)');
        fog.addColorStop(1, 'rgba(10, 20, 28, ' + fogA.toFixed(2) + ')');
        ctx.fillStyle = fog;
        ctx.fillRect(0, st.ground - st.ground * L.hBase, st.w, st.ground * L.hBase + 30);
      });
    }

    // ---------------------------------------------------------------- земля
    function drawGround(sc, night) {
      // Тротуар и мостовая уходят вверх — полосами по глубине.
      var g = ctx.createLinearGradient(0, st.ground - 90, 0, st.h);
      g.addColorStop(0, mix('#1a201d', '#6a6a55', 0.62 * (1 - night)));
      g.addColorStop(0.35, mix('#232823', '#7a7a62', 0.7 * (1 - night)));
      g.addColorStop(1, mix('#12160f', '#4e4e3e', 0.6 * (1 - night)));
      ctx.fillStyle = g;
      ctx.fillRect(0, st.ground - 90, st.w, st.h - st.ground + 90);

      // бордюр — линия, отделяющая дальний план от улицы
      ctx.fillStyle = 'rgba(220, 230, 220, 0.1)';
      ctx.fillRect(0, st.ground - 92, st.w, 2);

      /* Швы плит привязаны к координатам МИРА, а не к камере.
         Раньше в смещение шло camX: швы ехали с экраном, и вместе с ровной
         заливкой ниже бордюра это читалось как «земля движется за мной».
         Теперь шов стоит на своём месте в городе, и идущая камера его
         просто проезжает — как в любом 2D-скроллере. */
      var seam = 74 * st.hs + 20;
      var worldShift = (st.camX * st.hs - st.w / 2) % seam;
      var offset = ((-worldShift) % seam + seam) % seam;
      ctx.strokeStyle = 'rgba(0, 0, 0, 0.18)';
      ctx.lineWidth = 1;
      for (var x = -offset; x < st.w + seam; x += seam) {
        ctx.beginPath();
        ctx.moveTo(x, st.ground - 80);
        ctx.lineTo(x - 30, st.h);
        ctx.stroke();
      }
      /* Разметка улицы — независимая от камеры сетка. Раньше ниже бордюра
         была ровная заливка без единого ориентира: глаз цеплялся за швы
         плит (они едут с камерой), и казалось, будто текстура под ногами
         движется. Теперь точки привязаны к координатам мира, поэтому ясно:
         едет камера, а не земля. */
      var plate = 96 * st.hs;
      var camOff = st.camX * st.hs;
      var firstCol = Math.floor(camOff / plate);
      ctx.fillStyle = 'rgba(255, 255, 255, 0.028)';
      for (var col = firstCol - 1; col < firstCol + st.w / plate + 3; col++) {
        var px = col * plate - camOff + st.w / 2;
        // полосы ближе к бордюру — крупнее, к низу — мельче: так работает перспектива
        for (var row = 0; row < 5; row++) {
          var ry = st.ground + 6 + Math.pow(row, 1.45) * ((st.h - st.ground) / 12) + row * 8;
          var rw = Math.max(3, plate * 0.1 * (1 + row * 0.35));
          var rh = Math.max(1.5, 2 + row * 1.1);
          ctx.fillRect(px + (row % 2) * plate * 0.5, ry, rw, rh);
        }
      }

      // мокрая кромка у бордюра
      var edge = ctx.createLinearGradient(0, st.ground - 6, 0, st.ground + 26);
      edge.addColorStop(0, 'rgba(200, 220, 210, ' + (0.07 * (1 - night * 0.5)).toFixed(3) + ')');
      edge.addColorStop(1, 'rgba(200, 220, 210, 0)');
      ctx.fillStyle = edge;
      ctx.fillRect(0, st.ground - 6, st.w, 32);

      // влажные блики ночью
      if (night > 0.4) {
        ctx.fillStyle = 'rgba(120, 190, 220, ' + (0.03 * night).toFixed(3) + ')';
        ctx.fillRect(0, st.ground + 10, st.w, st.h - st.ground - 10);
      }

      // река в глубине сцены
      var waterTop = sc.world.water.top;
      var waterBottom = sc.world.water.bottom;
      var s1 = toScreen(0, waterTop);
      var s2 = toScreen(0, waterBottom);
      var top = Math.min(s1.y, s2.y), bottom = Math.max(s1.y, s2.y);
      if (bottom > 0 && top < st.h) {
        var wg = ctx.createLinearGradient(0, top, 0, bottom);
        wg.addColorStop(0, '#0b2a42');
        wg.addColorStop(0.5, '#0a2438');
        wg.addColorStop(1, '#081d2c');
        ctx.fillStyle = wg;
        ctx.fillRect(0, top, st.w, bottom - top);
        ctx.strokeStyle = 'rgba(120, 220, 255, 0.12)';
        ctx.lineWidth = 1.5;
        for (var i = 1; i < 5; i++) {
          var yy = top + (bottom - top) * i / 5;
          ctx.beginPath();
          for (var xx = -20; xx <= st.w + 20; xx += 18) {
            var off = Math.sin((xx + st.time * 25) * 0.03) * 2;
            if (xx === -20) ctx.moveTo(xx, yy + off); else ctx.lineTo(xx, yy + off);
          }
          ctx.stroke();
        }
        ctx.fillStyle = 'rgba(140, 215, 240, 0.2)';
        ctx.fillRect(0, top, st.w, 1.5);
      }

      // мосты (мира) — на средней глубине
      (sc.world.bridges || []).forEach(function (b) {
        var s = toScreen(b.x, waterTop);
        var sB = toScreen(b.x, waterBottom);
        if (s.x < -200 || s.x > st.w + 200) return;
        var depthK = depthScale((waterTop + waterBottom) / 2);
        var half = 52 * st.hs * depthK;
        var y0 = Math.min(s.y, sB.y);
        var hgt = Math.abs(sB.y - s.y);
        ctx.fillStyle = 'rgba(32, 38, 34, 0.95)';
        ctx.fillRect(s.x - half, y0, half * 2, hgt);
        ctx.strokeStyle = 'rgba(255, 209, 102, 0.3)';
        ctx.lineWidth = 2;
        ctx.strokeRect(s.x - half + 6, y0 + 4, half * 2 - 12, Math.max(4, hgt - 8));
        // дуги опор
        ctx.strokeStyle = 'rgba(12, 18, 20, 0.8)';
        ctx.lineWidth = 3;
        ctx.beginPath();
        ctx.moveTo(s.x - half * 0.5, y0 + hgt);
        ctx.quadraticCurveTo(s.x, y0 + hgt * 0.2, s.x + half * 0.5, y0 + hgt);
        ctx.stroke();
      });
    }

    // ---------------------------------------------------------------- уличная жизнь
    // Фонари, припаркованные машины, провода. Это фон, не геймплей.
    function drawTraffic(sc, night) {
      // фонари вдоль квартала: каждые ~620 единиц мира
      var step = 620;
      var start = Math.floor((sc.cam.x - st.w / st.hs) / step) * step;
      var end = sc.cam.x + st.w / st.hs;
      for (var x = start; x <= end; x += step) {
        var s = toScreen(x, sc.cam.y - 120);
        var k = st.hs * 1.05 * depthScale(sc.cam.y - 120);
        if (s.x < -80 || s.x > st.w + 80) continue;
        var h = 168 * k;
        ctx.strokeStyle = '#252b32';
        ctx.lineWidth = Math.max(1.4, 4.4 * k);
        ctx.beginPath();
        ctx.moveTo(s.x, s.y);
        ctx.lineTo(s.x, s.y - h);
        ctx.stroke();
        ctx.beginPath();
        ctx.moveTo(s.x, s.y - h);
        ctx.quadraticCurveTo(s.x + 14 * k, s.y - h - 6 * k, s.x + 26 * k, s.y - h + 2 * k);
        ctx.stroke();
        ctx.fillStyle = night > 0.35 ? '#ffe4ad' : '#9aa4ae';
        ctx.beginPath(); ctx.arc(s.x + 27 * k, s.y - h + 3 * k, Math.max(1.6, 4 * k), 0, Math.PI * 2); ctx.fill();
        if (night > 0.35) {
          var glow = ctx.createRadialGradient(s.x + 27 * k, s.y - h + 3 * k, 2, s.x + 27 * k, s.y - h + 3 * k, 130 * k);
          glow.addColorStop(0, 'rgba(255, 216, 150, 0.28)');
          glow.addColorStop(0.45, 'rgba(255, 200, 130, 0.09)');
          glow.addColorStop(1, 'rgba(255, 190, 120, 0)');
          ctx.fillStyle = glow;
          ctx.beginPath(); ctx.arc(s.x + 27 * k, s.y - h + 3 * k, 130 * k, 0, Math.PI * 2); ctx.fill();
          // пятно на земле
          ctx.fillStyle = 'rgba(255, 214, 150, 0.05)';
          ctx.beginPath();
          ctx.ellipse(s.x + 10 * k, s.y + 6 * k, 90 * k, 16 * k, 0, 0, Math.PI * 2);
          ctx.fill();
        }
      }

      // припаркованные машины у дальнего края
      var carSeed = CORE.rng(CORE.hashString('cars|' + Math.round(sc.cam.x / 1200)));
      for (var i = 0; i < 5; i++) {
        var wx = sc.cam.x + (i - 2) * 700 + carSeed.range(-200, 200);
        var wy = sc.cam.y - 260 + carSeed.range(-90, 90);
        var cs = toScreen(wx, wy);
        var kk = st.hs * 0.95 * depthScale(wy);
        if (cs.x < -140 || cs.x > st.w + 140) continue;
        drawCar(cs.x, cs.y, kk, carSeed.pick(['#7a3540', '#2f4d68', '#4a4f3a', '#5b4b63']), night);
      }
    }

    function drawCar(x, y, k, color, night) {
      ctx.fillStyle = 'rgba(0,0,0,0.35)';
      ctx.beginPath(); ctx.ellipse(x, y + 2, 52 * k, 7 * k, 0, 0, Math.PI * 2); ctx.fill();
      ctx.fillStyle = color;
      // корпус
      ctx.beginPath();
      ctx.moveTo(x - 48 * k, y - 10 * k);
      ctx.quadraticCurveTo(x - 44 * k, y - 26 * k, x - 26 * k, y - 27 * k);
      ctx.lineTo(x - 14 * k, y - 40 * k);
      ctx.lineTo(x + 14 * k, y - 40 * k);
      ctx.lineTo(x + 26 * k, y - 27 * k);
      ctx.quadraticCurveTo(x + 46 * k, y - 25 * k, x + 49 * k, y - 10 * k);
      ctx.closePath();
      ctx.fill();
      // окна
      ctx.fillStyle = night > 0.4 ? 'rgba(120, 190, 220, 0.3)' : 'rgba(200, 230, 240, 0.35)';
      ctx.beginPath();
      ctx.moveTo(x - 12 * k, y - 30 * k);
      ctx.lineTo(x - 6 * k, y - 38 * k);
      ctx.lineTo(x + 10 * k, y - 38 * k);
      ctx.lineTo(x + 15 * k, y - 30 * k);
      ctx.closePath();
      ctx.fill();
      // колёса
      ctx.fillStyle = '#0e1114';
      [-26, 28].forEach(function (dx) {
        ctx.beginPath(); ctx.arc(x + dx * k, y - 3 * k, 8.5 * k, 0, Math.PI * 2); ctx.fill();
        ctx.fillStyle = '#3a4048';
        ctx.beginPath(); ctx.arc(x + dx * k, y - 3 * k, 3.4 * k, 0, Math.PI * 2); ctx.fill();
        ctx.fillStyle = '#0e1114';
      });
      if (night > 0.45) {
        ctx.fillStyle = 'rgba(255, 225, 160, 0.75)';
        ctx.beginPath(); ctx.arc(x + 47 * k, y - 11 * k, 2.4 * k, 0, Math.PI * 2); ctx.fill();
        ctx.fillStyle = 'rgba(255, 90, 90, 0.6)';
        ctx.beginPath(); ctx.arc(x - 46 * k, y - 11 * k, 2 * k, 0, Math.PI * 2); ctx.fill();
      }
    }

    // ---------------------------------------------------------------- сцена
    /* Пыль из-под лап: рисуется на земле, до крыс и домов — иначе
       частицы висели бы поверх стен. */
    function drawDust(sc) {
      var list = sc.dust || [];
      for (var i = 0; i < list.length; i += 1) {
        var d = list[i];
        var a = Math.max(0, d.life / d.max);
        if (a <= 0) continue;
        var s = toScreen(d.x, d.y);
        var k = st.hs * depthScale(d.y);
        ctx.fillStyle = 'rgba(206, 198, 176, ' + (0.24 * a).toFixed(3) + ')';
        ctx.beginPath();
        ctx.ellipse(s.x, s.y, Math.max(1, d.r * k), Math.max(1, d.r * k * 0.45), 0, 0, Math.PI * 2);
        ctx.fill();
      }
    }

    function drawScene(sc, phase, night) {
      var tasks = [];
      var world = sc.world;

      var x0 = sc.cam.x - st.w / st.hs / 2 - 260;
      var x1 = sc.cam.x + st.w / st.hs / 2 + 260;
      var y0 = sc.cam.y - st.h / st.ds;
      var y1 = sc.cam.y + st.h / st.ds;

      (world.buildings || []).forEach(function (b) {
        if (b.x + b.w < x0 || b.x > x1) return;
        var base = b.y + b.h;
        if (base < y0 || base > y1) return;
        tasks.push({ kind: 'building', b: b, depth: base });
      });
      (world.trees || []).forEach(function (t) {
        if (t.x < x0 || t.x > x1 || t.y < y0 || t.y > y1) return;
        tasks.push({ kind: 'tree', t: t, depth: t.y });
      });
      (world.pois || []).forEach(function (p) {
        if (p.x < x0 || p.x > x1 || p.y < y0 || p.y > y1) return;
        tasks.push({ kind: 'poi', p: p, depth: p.y });
      });
      (sc.remotes || []).forEach(function (r) {
        if (r.x < x0 || r.x > x1 || r.y < y0 || r.y > y1) return;
        tasks.push({ kind: 'rat', r: r, depth: r.y });
      });
      if (sc.player) tasks.push({ kind: 'self', r: sc.player, depth: sc.player.y });

      tasks.sort(function (a, b) {
        if (a.depth !== b.depth) return a.depth - b.depth;
        return (a.b ? a.b.x : a.r ? a.r.x : a.t ? a.t.x : a.p ? a.p.x : 0)
          - (b.b ? b.b.x : b.r ? b.r.x : b.t ? b.t.x : b.p ? b.p.x : 0);
      });

      tasks.forEach(function (task) {
        if (task.kind === 'building') drawBuilding(task.b, phase, night);
        else if (task.kind === 'tree') drawTree(task.t, night);
        else if (task.kind === 'poi') drawPoi(sc, task.p, night);
        else if (task.kind === 'rat') drawRat(sc, task.r, false, night);
        else if (task.kind === 'self') drawRat(sc, task.r, true, night);
      });
    }

    var chromeCache = new WeakMap();

    function chromeFor(b) {
      var c = chromeCache.get(b);
      if (c) return c;
      var r = CORE.rng(CORE.hashString('bld|' + Math.round(b.x) + '|' + Math.round(b.y) + '|' + Math.round(b.w)));
      var rows = Math.max(2, Math.min(8, b.floors + 1));
      var cols = Math.max(2, Math.min(7, Math.round(b.w / 110)));
      var lit = [];
      for (var i = 0; i < rows * cols; i++) lit.push(r.next() < 0.55);
      var district = CORE.districtAt(b.x + b.w / 2, b.y + b.h / 2);
      c = {
        rows: rows, cols: cols, lit: lit,
        accent: district.accent,
        sign: r.next() < 0.55 ? r.pick(['RAT', 'PIZZA', 'BAR', '24/7', 'CLUB', 'DELI', 'BANK', 'SUSHI']) : null,
        signColor: r.pick(['#ff4d8d', '#45e0c8', '#ffd166', '#9b8cff', '#ff8a5c']),
        awning: r.next() < 0.45 ? r.pick(['#b8433d', '#36648f', '#2f7f60', '#8a5a2f']) : null,
        door: 0.16 + r.next() * 0.6,
        tone: ['#232b36', '#28313c', '#222a30', '#2a2b33'][b.tone || 0],
      };
      chromeCache.set(b, c);
      return c;
    }

    function drawBuilding(b, phase, night) {
      var depth = b.y + b.h;
      var base = toScreen(b.x, depth);
      var k = depthScale(depth);
      var w = Math.max(26, b.w * st.hs * k);
      // Фасады стоят на общей линии улицы. Мировая Y здесь — глубина,
      // а не высота точки опоры: если проецировать её прямо в экранную Y,
      // дома отрываются от земли или уходят под неё при движении камеры.
      // Глубина по-прежнему задаёт масштаб и сортировку фасадов.
      var yBase = st.ground;
      // Высоту ограничиваем: иначе ближний 12-этажный дом закрывает небо.
      var h = Math.min(st.ground * 1.02, Math.max(70, w * (0.82 + b.floors * 0.24)));
      var x = base.x;
      if (x + w < -40 || x > st.w + 40) return;

      var chrome = chromeFor(b);
      var daylight = Math.max(0, Math.min(1, 1 - night));
      // Днём стены светлеют к тёплому серому, ночью — уходят в синий.
      var wall = mix(mix(chrome.tone, '#0b1218', 0.25), '#9aa3a4', 0.58 * daylight);
      withFade(night, wall, function (paint) {
        // тень
        ctx.fillStyle = 'rgba(0,0,0,0.4)';
        ctx.beginPath();
        ctx.ellipse(x + w / 2, yBase + 3, w * 0.58, 6 * k, 0, 0, Math.PI * 2);
        ctx.fill();

        // фасад
        var g = ctx.createLinearGradient(0, yBase - h, 0, yBase);
        g.addColorStop(0, paint(mix(wall, '#060b0f', 0.42)));
        g.addColorStop(1, paint(wall));
        ctx.fillStyle = g;
        ctx.fillRect(x, yBase - h, w, h);

        /* Этажная разметка. Дом без горизонталей читается плоской
           тканью — именно так он выглядел на скриншоте игрока. */
        var floors = Math.max(2, b.floors + 1);
        var floorH = h / floors;
        ctx.strokeStyle = paint(mix(wall, '#04080b', 0.5));
        ctx.lineWidth = Math.max(1, k * 1.2);
        for (var fl = 1; fl < floors; fl++) {
          var fy = yBase - h + fl * floorH;
          ctx.beginPath();
          ctx.moveTo(x, fy);
          ctx.lineTo(x + w, fy);
          ctx.stroke();
        }
        // цоколь: тёмная полоса у земли — привязывает дом к улице
        ctx.fillStyle = paint(mix(wall, '#04080b', 0.62));
        ctx.fillRect(x, yBase - Math.max(6, 10 * k), w, Math.max(6, 10 * k));

        // карниз и крыша
        ctx.fillStyle = paint(mix(wall, '#3f4d5c', 0.28));
        ctx.fillRect(x - Math.max(2, 4 * k), yBase - h - Math.max(4, 9 * k), w + Math.max(4, 8 * k), Math.max(4, 9 * k));
        ctx.fillStyle = 'rgba(255,255,255,0.05)';
        ctx.fillRect(x - Math.max(2, 4 * k), yBase - h - Math.max(4, 9 * k), w + Math.max(4, 8 * k), 2);

        // неоновая кромка
        if (b.floors >= 4) {
          ctx.strokeStyle = hexA(chrome.accent, night > 0.3 ? 0.55 : 0.28);
          ctx.lineWidth = Math.max(1, 2 * k);
          ctx.strokeRect(x + 1, yBase - h - Math.max(4, 9 * k) + 1, w - 2, h + Math.max(4, 9 * k) - 2);
        }

        /* Первый этаж: дверь и витрина. Без них дом выглядит плоской
           тканью, и стена не читается стеной — крыса словно проходит
           сквозь декорацию. */
        var baseH = Math.max(16, h * 0.16);
        var doorW = Math.max(7, Math.min(w * 0.16, 26 * k));
        var doorX = x + w * 0.5 - doorW / 2;
        ctx.fillStyle = paint(mix(wall, '#05090c', 0.55));
        ctx.fillRect(doorX, yBase - baseH, doorW, baseH);
        ctx.fillStyle = hexA('#ffd166', night > 0.3 ? 0.5 : 0.22);
        ctx.fillRect(doorX + doorW * 0.68, yBase - baseH * 0.62, Math.max(1, doorW * 0.14), Math.max(1, baseH * 0.1));
        // витрины по бокам двери
        var shopW = Math.max(8, Math.min(w * 0.2, 34 * k));
        var shopH = Math.max(9, baseH * 0.55);
        [x + w * 0.22 - shopW / 2, x + w * 0.78 - shopW / 2].forEach(function (sx) {
          if (sx < x + 3 || sx + shopW > x + w - 3) return;
          var lit = night > 0.25;
          ctx.fillStyle = lit
            ? 'rgba(255, 209, 102, ' + (0.3 + (b.x + b.y) % 3 * 0.06).toFixed(2) + ')'
            : 'rgba(120, 150, 160, 0.28)';
          ctx.fillRect(sx, yBase - baseH + 3, shopW, shopH);
          ctx.strokeStyle = paint(mix(wall, '#060b0f', 0.35));
          ctx.lineWidth = Math.max(1, k);
          ctx.strokeRect(sx, yBase - baseH + 3, shopW, shopH);
        });
        // козырёк над дверью — читается как вход
        ctx.fillStyle = paint(mix(wall, '#1a2530', 0.4));
        ctx.fillRect(doorX - Math.max(2, 4 * k), yBase - baseH - Math.max(2, 5 * k), doorW + Math.max(4, 8 * k), Math.max(2, 4 * k));

        // окна
        var padX = Math.max(6, w * 0.08);
        var padY = Math.max(8, h * 0.06);
        var cellW = (w - padX * 2) / chrome.cols;
        var cellH = (h - padY * 2 - h * 0.14 - baseH) / chrome.rows;
        var winW = Math.max(3, cellW * 0.52);
        var winH = Math.max(4, cellH * 0.52);
        var idx = 0;
        for (var row = 0; row < chrome.rows; row++) {
          for (var col = 0; col < chrome.cols; col++) {
            var lit = chrome.lit[idx];
            idx += 1;
            if (lit && night > 0.28) {
              var warm = (idx % 5) !== 0;
              ctx.fillStyle = warm
                ? 'rgba(255, 209, 102, ' + (0.45 + (idx % 4) * 0.09).toFixed(2) + ')'
                : 'rgba(90, 220, 210, ' + (0.32 + (idx % 3) * 0.08).toFixed(2) + ')';
            } else {
              /* Днём окно — не чёрная дыра, а стекло: голубоватое,
                 чуть светлее стены, с бликом. Иначе фасад выглядит
                 бетонной плитой (так и было на скриншоте). */
              var glass = (idx % 4) * 0.04;
              ctx.fillStyle = night > 0.28
                ? 'rgba(12, 18, 24, 0.62)'
                : 'rgba(150, 186, 200, ' + (0.30 + glass).toFixed(2) + ')';
            }
            var wx = x + padX + col * cellW + (cellW - winW) / 2;
            var wy = yBase - h + padY + row * cellH + (cellH - winH) / 2;
            ctx.fillRect(wx, wy, winW, winH);
            if (night < 0.4 && winW > 4 && winH > 6) {
              // диагональный блик — стекло читается стеклом
              ctx.fillStyle = 'rgba(255, 255, 255, 0.16)';
              ctx.beginPath();
              ctx.moveTo(wx + winW * 0.15, wy + winH);
              ctx.lineTo(wx + winW * 0.55, wy);
              ctx.lineTo(wx + winW * 0.8, wy);
              ctx.lineTo(wx + winW * 0.4, wy + winH);
              ctx.closePath();
              ctx.fill();
            }
          }
        }

        // дверь
        var doorW = Math.max(9, Math.min(w * 0.22, 30 * k));
        var doorH = Math.max(16, 34 * k);
        var dx = x + w * chrome.door;
        ctx.fillStyle = '#080c0f';
        ctx.fillRect(dx, yBase - doorH, doorW, doorH);
        if (night > 0.3) {
          ctx.fillStyle = 'rgba(255, 200, 120, 0.5)';
          ctx.fillRect(dx + 1.5, yBase - doorH + 1.5, doorW - 3, 2.5);
        }

        // маркиза
        if (chrome.awning && w > 60) {
          var aw = w * 0.32;
          var ay = yBase - doorH - 6 * k;
          ctx.fillStyle = paint(chrome.awning);
          ctx.beginPath();
          ctx.moveTo(dx - aw * 0.45, ay);
          ctx.lineTo(dx + doorW + aw * 0.15, ay);
          ctx.lineTo(dx + doorW + aw * 0.05, ay + 10 * k);
          ctx.lineTo(dx - aw * 0.55, ay + 10 * k);
          ctx.closePath();
          ctx.fill();
        }

        // вывеска
        if (chrome.sign && w > 52) {
          var sw = Math.min(w * 0.4, 58 * k);
          var shh = Math.max(14, 24 * k);
          var sx = x + w * 0.14;
          var sy = yBase - h + Math.max(6, 10 * k);
          ctx.fillStyle = 'rgba(7, 10, 14, 0.92)';
          ctx.fillRect(sx, sy, sw, shh);
          ctx.strokeStyle = paint(chrome.signColor);
          ctx.lineWidth = Math.max(1.2, 1.8 * k);
          ctx.strokeRect(sx, sy, sw, shh);
          ctx.fillStyle = night > 0.25 ? 'rgba(255, 255, 255, 0.92)' : 'rgba(235, 240, 240, 0.85)';
          ctx.font = '800 ' + Math.round(shh * 0.52) + 'px system-ui, sans-serif';
          ctx.textAlign = 'center';
          ctx.textBaseline = 'middle';
          ctx.fillText(chrome.sign, sx + sw / 2, sy + shh / 2 + 1);
          if (night > 0.25) {
            var sheen = ctx.createLinearGradient(sx, sy, sx, sy + shh);
            sheen.addColorStop(0, hexA(chrome.signColor, 0.26));
            sheen.addColorStop(1, hexA(chrome.signColor, 0.04));
            ctx.fillStyle = sheen;
            ctx.fillRect(sx, sy, sw, shh);
          }
        }
      });
      void phase;
    }

    /** Тёмная «ночь» поверх объекта: один приём на все силуэты. */
    function withFade(night, wall, draw) {
      var tint = 1 - night * 0.42;
      draw(function (c) {
        if (typeof c !== 'string') return c;
        var p = parseHex(c);
        return rgbToHex(p[0] * tint, p[1] * tint, p[2] * tint + night * 6);
      });
      void wall;
    }

    function drawTree(t, night) {
      var s = toScreen(t.x, t.y);
      var k = st.hs * (t.s || 1) * depthScale(t.y);
      if (s.x < -80 || s.x > st.w + 80) return;
      var h = 92 * k;
      ctx.strokeStyle = '#2a1f17';
      ctx.lineWidth = Math.max(2, 6 * k);
      ctx.beginPath();
      ctx.moveTo(s.x, s.y);
      ctx.lineTo(s.x + 2 * k, s.y - h * 0.52);
      ctx.stroke();
      var blobs = [[0, -0.62, 26], [-15, -0.48, 18], [15, -0.5, 19], [0, -0.82, 17]];
      for (var j = 0; j < blobs.length; j++) {
        var bl = blobs[j];
        var cx = s.x + bl[0] * k;
        var cy = s.y + bl[1] * h;
        var rr = bl[2] * k;
        var g = ctx.createRadialGradient(cx - rr * 0.3, cy - rr * 0.3, 1, cx, cy, rr);
        g.addColorStop(0, night > 0.4 ? '#27603e' : '#3c8a56');
        g.addColorStop(1, night > 0.4 ? '#12321f' : '#1f5c35');
        ctx.fillStyle = g;
        ctx.beginPath(); ctx.arc(cx, cy, rr, 0, Math.PI * 2); ctx.fill();
      }
    }

    var POI_COLORS = {
      job: '#45e0c8', food: '#ffb85c', home: '#a78bfa', bank: '#ffd166',
      crime: '#ff4d6d', business: '#8af5a8', gang: '#ff8ad8',
    };
    var POI_GLYPHS = {
      job: '🛠', food: '🍕', home: '🛏', bank: '₽', crime: '⚠', business: '💼', gang: '🏴',
    };

    function drawPoi(sc, poi, night) {
      var s = toScreen(poi.x, poi.y);
      var k = st.hs * depthScale(poi.y);
      if (s.x < -120 || s.x > st.w + 120) return;
      var color = POI_COLORS[poi.type] || '#ffd166';
      var pulse = 0.72 + Math.sin((sc.simSec || 0) * 2.2 + poi.x * 0.01) * 0.14;
      var near = !!(sc.nearPoi && sc.nearPoi.id === poi.id);

      // пятно-подсветка на земле
      ctx.fillStyle = hexA(color, (near ? 0.2 : 0.1) * pulse);
      ctx.beginPath();
      ctx.ellipse(s.x, s.y, 46 * k, 10 * k, 0, 0, Math.PI * 2);
      ctx.fill();

      // уличная вывеска-указатель: столб + ромб с иконкой
      var poleH = 156 * k;
      ctx.strokeStyle = '#252c33';
      ctx.lineWidth = Math.max(1.6, 3.6 * k);
      ctx.beginPath();
      ctx.moveTo(s.x, s.y);
      ctx.lineTo(s.x, s.y - poleH);
      ctx.stroke();

      var signY = s.y - poleH - 16 * k;
      var bob = Math.sin((sc.simSec || 0) * 2.4 + poi.x * 0.02) * 3 * k;
      var r = 17 * k;

      // мягкое неоновое свечение
      var glow = ctx.createRadialGradient(s.x, signY + bob, 1, s.x, signY + bob, r * 4.2);
      glow.addColorStop(0, hexA(color, near ? 0.55 : 0.34));
      glow.addColorStop(0.5, hexA(color, 0.12));
      glow.addColorStop(1, hexA(color, 0));
      ctx.fillStyle = glow;
      ctx.beginPath(); ctx.arc(s.x, signY + bob, r * 4.2, 0, Math.PI * 2); ctx.fill();

      // рамка вывески
      ctx.save();
      ctx.translate(s.x, signY + bob);
      ctx.fillStyle = 'rgba(8, 13, 16, 0.94)';
      ctx.strokeStyle = color;
      ctx.lineWidth = Math.max(1.6, 2.6 * k);
      ctx.beginPath();
      var w2 = r * 1.32, h2 = r * 1.05;
      ctx.moveTo(-w2, -h2);
      ctx.lineTo(w2, -h2);
      ctx.lineTo(w2, h2);
      ctx.lineTo(-w2, h2);
      ctx.closePath();
      ctx.fill();
      ctx.stroke();
      // уголки-шпильки
      ctx.fillStyle = color;
      ctx.beginPath(); ctx.arc(-w2, -h2, 1.6 * k, 0, Math.PI * 2); ctx.fill();
      ctx.beginPath(); ctx.arc(w2, h2, 1.6 * k, 0, Math.PI * 2); ctx.fill();
      ctx.restore();

      // Иконки рисуем вектором: эмодзи в canvas выглядят по-разному
      // в разных ОС и легко превращаются в «квадратики».
      drawPoiIcon(poi.type, s.x, signY + bob + 1, r * 0.72, '#f6f3ea');

      // кольцо «можно взаимодействовать» + имя точки
      if (near) {
        ctx.strokeStyle = hexA(color, 0.9);
        ctx.lineWidth = Math.max(1.6, 2.4 * k);
        ctx.setLineDash([9, 8]);
        ctx.beginPath();
        ctx.ellipse(s.x, s.y, 54 * k, 13 * k, 0, 0, Math.PI * 2);
        ctx.stroke();
        ctx.setLineDash([]);

        var label = poi.name && poi.name !== poi.type ? poi.name : POI_LABELS[poi.type] || '';
        if (label) {
          var fs = Math.max(10, Math.round(12 * Math.min(1.3, st.hs * 1.7)));
          ctx.font = '700 ' + fs + 'px system-ui, sans-serif';
          var tw = ctx.measureText(label).width;
          var ly = signY + bob - 16 * k;
          ctx.fillStyle = 'rgba(5, 10, 14, 0.72)';
          roundRect(s.x - tw / 2 - 7, ly - fs * 0.8 - 3, tw + 14, fs * 1.6 + 6, 7);
          ctx.fill();
          ctx.fillStyle = '#ffe9b3';
          ctx.fillText(label, s.x, ly);
        }
      }
      void night;
    }

    /** Векторные иконки точек интереса (в тех же координатах, что и знак). */
    function drawPoiIcon(type, x, y, r, color) {
      var prevStroke = ctx.strokeStyle, prevFill = ctx.fillStyle, prevWidth = ctx.lineWidth;
      ctx.save();
      ctx.translate(x, y);
      ctx.strokeStyle = color;
      ctx.fillStyle = color;
      ctx.lineWidth = Math.max(1.4, r * 0.26);
      ctx.lineCap = 'round';
      ctx.lineJoin = 'round';
      var TAU = Math.PI * 2;
      if (type === 'job') {
        // гаечный ключ
        ctx.beginPath(); ctx.arc(-r * 0.28, r * 0.28, r * 0.42, -0.6, Math.PI * 1.4); ctx.stroke();
        ctx.beginPath(); ctx.moveTo(r * 0.12, -r * 0.12); ctx.lineTo(r * 0.72, -r * 0.72); ctx.stroke();
        ctx.beginPath(); ctx.arc(r * 0.72, -r * 0.72, r * 0.18, 0, TAU); ctx.fill();
      } else if (type === 'food') {
        // кусок пиццы
        ctx.beginPath();
        ctx.moveTo(-r * 0.6, -r * 0.7);
        ctx.lineTo(r * 0.8, -r * 0.06);
        ctx.lineTo(-r * 0.4, r * 0.84);
        ctx.closePath();
        ctx.fill();
        ctx.fillStyle = '#10161a';
        ctx.beginPath(); ctx.arc(r * 0.05, -r * 0.06, r * 0.13, 0, TAU); ctx.fill();
        ctx.beginPath(); ctx.arc(-r * 0.18, r * 0.4, r * 0.11, 0, TAU); ctx.fill();
      } else if (type === 'home') {
        // домик
        ctx.beginPath();
        ctx.moveTo(-r * 0.8, -r * 0.05);
        ctx.lineTo(0, -r * 0.85);
        ctx.lineTo(r * 0.8, -r * 0.05);
        ctx.stroke();
        ctx.strokeRect(-r * 0.55, -r * 0.1, r * 1.1, r * 0.85);
      } else if (type === 'bank') {
        // знак валюты
        ctx.font = '700 ' + Math.round(r * 1.7) + 'px system-ui, sans-serif';
        ctx.textAlign = 'center';
        ctx.textBaseline = 'middle';
        ctx.fillText('₽', 0, r * 0.06);
      } else if (type === 'crime') {
        // восклицательный знак
        ctx.beginPath();
        ctx.moveTo(0, -r * 0.85);
        ctx.lineTo(0, r * 0.18);
        ctx.stroke();
        ctx.beginPath(); ctx.arc(0, r * 0.6, r * 0.16, 0, TAU); ctx.fill();
      } else if (type === 'business') {
        // портфель
        ctx.strokeRect(-r * 0.78, -r * 0.28, r * 1.56, r * 0.98);
        ctx.beginPath();
        ctx.arc(0, -r * 0.28, r * 0.32, Math.PI, 0);
        ctx.stroke();
      } else if (type === 'gang') {
        // флаг
        ctx.beginPath(); ctx.moveTo(-r * 0.55, -r * 0.9); ctx.lineTo(-r * 0.55, r * 0.9); ctx.stroke();
        ctx.beginPath();
        ctx.moveTo(-r * 0.55, -r * 0.85);
        ctx.lineTo(r * 0.7, -r * 0.55);
        ctx.lineTo(-r * 0.55, -r * 0.12);
        ctx.closePath();
        ctx.fill();
      } else {
        ctx.beginPath(); ctx.arc(0, 0, r * 0.5, 0, TAU); ctx.fill();
      }
      ctx.restore();
      ctx.strokeStyle = prevStroke; ctx.fillStyle = prevFill; ctx.lineWidth = prevWidth;
    }

    var POI_LABELS = {
      job: 'Работа', food: 'Еда', home: 'Ночлежка', bank: 'Банк',
      crime: 'Тёмное дело', business: 'Бизнес', gang: 'Штаб',
    };

    /** Крыса-стикмен. Один и тот же код рисует нас, других и портрет. */
    function drawRat(sc, r, isSelf, night) {
      var s = toScreen(r.x, r.y);
      var k = st.hs * 1.02 * depthScale(r.y);
      // Своя крыса на 8% крупнее: на маленьком экране это заметно,
      // и глаз сразу находит себя среди прохожих.
      var scale = k * 1.12 * (r.scale || 1) * (isSelf ? 1.08 : 1);
      if (s.x < -120 || s.x > st.w + 120) return;

      // тень
      ctx.fillStyle = 'rgba(0,0,0,0.45)';
      ctx.beginPath();
      ctx.ellipse(s.x, s.y + 1, 26 * k, 6.5 * k, 0, 0, Math.PI * 2);
      ctx.fill();

      /* Своя крыса: тень плотнее и с чёткой границей. Без этого на
         пёстром фоне улицы силуэт сливается, и игрок «не видит себя». */
      if (isSelf) {
        ctx.save();
        ctx.globalAlpha = 0.5;
        ctx.fillStyle = '#000';
        ctx.beginPath();
        ctx.ellipse(s.x, s.y + 2, 30 * k, 8 * k, 0, 0, Math.PI * 2);
        ctx.fill();
        ctx.restore();
      }

      // подсветка своей крысы — цветом банды
      if (isSelf) {
        var gc = gangColor(r.gangId);
        var glow = ctx.createRadialGradient(s.x, s.y - 30 * k, 2, s.x, s.y - 30 * k, 96 * k);
        glow.addColorStop(0, hexA(gc, 0.26));
        glow.addColorStop(1, hexA(gc, 0));
        ctx.fillStyle = glow;
        ctx.beginPath(); ctx.arc(s.x, s.y - 30 * k, 96 * k, 0, Math.PI * 2); ctx.fill();
      }

      var look = r.look && r.look.hat !== undefined ? r.look : (AV ? AV.defaultLook() : null);
      if (AV) {
        AV.draw(ctx, s.x, s.y + 1, scale, look, {
          facing: r.facing === -1 ? -1 : 1,
          walk: r.walk || 0,
          phase: r.phase || 0,
          bob: (r.bob || 0) * k * 1.2,
        });
      }

      // ночью силуэт чуть темнее — но имя остаётся читаемым
      if (night > 0.5) {
        ctx.fillStyle = 'rgba(4, 10, 16, ' + ((night - 0.5) * 0.22).toFixed(3) + ')';
        ctx.beginPath();
        ctx.ellipse(s.x, s.y - 64 * scale, 34 * scale, 70 * scale, 0, 0, Math.PI * 2);
        ctx.fill();
      }

      /* Имя над головой. Раньше оно висело на 138 px выше ступней — прямо
         на макушке: подпись закрывала шляпу и морду, и игрок не видел ни
         себя, ни аксессуаров. Теперь имя уходит выше роста крысы. */
      if (r.name) {
        var headTop = s.y - 132 * scale + (r.bob || 0) * k;
        var ty = headTop - Math.max(10, 16 * k);
        var fs = Math.max(9, Math.round(11 * Math.min(1.2, st.hs * 1.5)));
        ctx.font = '600 ' + fs + 'px system-ui, sans-serif';
        ctx.textAlign = 'center';
        ctx.textBaseline = 'middle';
        var label = String(r.name).slice(0, 16);
        var tw = ctx.measureText(label).width;
        // своя подпись скромнее: чужие имена нужны для узнавания,
        // своё только мешает смотреть на себя
        ctx.globalAlpha = isSelf ? 0.7 : 1;
        ctx.fillStyle = 'rgba(5, 10, 14, 0.55)';
        roundRect(s.x - tw / 2 - 5, ty - fs * 0.7 - 2, tw + 10, fs * 1.4 + 4, 6);
        ctx.fill();
        ctx.fillStyle = isSelf ? 'rgba(255, 233, 179, 0.85)' : 'rgba(230, 240, 248, 0.92)';
        ctx.fillText(label, s.x, ty + 0.5);
        ctx.globalAlpha = 1;
        ctx.fillStyle = gangColor(r.gangId);
        ctx.beginPath(); ctx.arc(s.x - tw / 2 - 12, ty, 2.8, 0, Math.PI * 2); ctx.fill();
      }
    }

    function gangColor(gangId) {
      var g = (CORE.GANGS || []).filter(function (x) { return x.id === gangId; })[0];
      return g ? g.color : '#ffd166';
    }

    function roundRect(x, y, w, h, r) {
      var rr = Math.min(r, w / 2, h / 2);
      ctx.beginPath();
      ctx.moveTo(x + rr, y);
      ctx.lineTo(x + w - rr, y);
      ctx.quadraticCurveTo(x + w, y, x + w, y + rr);
      ctx.lineTo(x + w, y + h - rr);
      ctx.quadraticCurveTo(x + w, y + h, x + w - rr, y + h);
      ctx.lineTo(x + rr, y + h);
      ctx.quadraticCurveTo(x, y + h, x, y + h - rr);
      ctx.lineTo(x, y + rr);
      ctx.quadraticCurveTo(x, y, x + rr, y);
      ctx.closePath();
    }

    // ---------------------------------------------------------------- атмосфера
    function drawAtmosphere(sc, night, daylight) {
      // дождь мелкой штриховкой (лёгкий, чтобы не мешать читать сцену)
      if (night > 0.35) {
        ctx.strokeStyle = 'rgba(160, 210, 235, 0.055)';
        ctx.lineWidth = 1;
        var r = CORE.rng(4242);
        for (var i = 0; i < 90; i++) {
          var x = r.next() * st.w;
          var y = r.next() * st.h;
          var len = 12 + r.next() * 16;
          var drift = (st.time * 60) % 40;
          ctx.beginPath();
          ctx.moveTo(x + drift * 0.2, y + drift);
          ctx.lineTo(x + drift * 0.2 - 3, y + drift + len);
          ctx.stroke();
        }
      }

      // тёплый свет снизу + холод сверху
      var warm = ctx.createLinearGradient(0, st.ground, 0, st.h);
      warm.addColorStop(0, 'rgba(255, 170, 90, ' + (0.05 * night).toFixed(3) + ')');
      warm.addColorStop(1, 'rgba(255, 120, 60, 0)');
      ctx.fillStyle = warm;
      ctx.fillRect(0, st.ground, st.w, st.h - st.ground);

      var cool = ctx.createLinearGradient(0, 0, 0, st.ground);
      cool.addColorStop(0, 'rgba(8, 18, 34, ' + (0.34 * night).toFixed(3) + ')');
      cool.addColorStop(1, 'rgba(8, 18, 34, 0)');
      ctx.fillStyle = cool;
      ctx.fillRect(0, 0, st.w, st.ground);

      // дневной свет: мягкая тёплая вуаль поверх всей сцены
      if (daylight > 0.2) {
        var sun = ctx.createLinearGradient(0, 0, st.w * 0.35, st.h);
        sun.addColorStop(0, 'rgba(255, 246, 224, ' + (0.16 * daylight).toFixed(3) + ')');
        sun.addColorStop(0.45, 'rgba(255, 236, 205, ' + (0.09 * daylight).toFixed(3) + ')');
        sun.addColorStop(1, 'rgba(255, 226, 190, ' + (0.04 * daylight).toFixed(3) + ')');
        ctx.fillStyle = sun;
        ctx.fillRect(0, 0, st.w, st.h);
      }

      // днём — мягкая дымка у горизонта
      if (daylight > 0.35) {
        var haze = ctx.createLinearGradient(0, st.ground - 150, 0, st.ground + 40);
        haze.addColorStop(0, 'rgba(200, 214, 210, 0)');
        haze.addColorStop(1, 'rgba(200, 214, 210, ' + (0.12 * daylight).toFixed(3) + ')');
        ctx.fillStyle = haze;
        ctx.fillRect(0, st.ground - 150, st.w, 190);
      }
      void sc;
    }

    // ---------------------------------------------------------------- миникарта
    function renderMinimap(sc, mini) {
      if (!mini || !sc.world) return;
      var world = sc.world;
      var size = mini.width;
      var artwork = mapArtworkFor(world);
      if (artwork) {
        var artworkCtx = mini.getContext('2d');
        if (artworkCtx && typeof artworkCtx.drawImage === 'function') {
          artworkCtx.clearRect(0, 0, size, size);
          artworkCtx.imageSmoothingEnabled = true;
          artworkCtx.drawImage(artwork, 0, 0, size, size);
          drawMapArtworkMarkers(sc, artworkCtx, size);
          return;
        }
      }
      var cached = minimapBaseCache.get(world);
      var base = cached && cached[size];
      if (!base) {
        var doc = mini.ownerDocument || root.document;
        var offscreen = doc && typeof doc.createElement === 'function'
          ? doc.createElement('canvas')
          : (root.OffscreenCanvas ? new root.OffscreenCanvas(size, size) : null);
        if (!offscreen || !offscreen.getContext || !offscreen.getContext('2d')) {
          return renderMinimapDirect(sc, mini);
        }
        offscreen.width = size;
        offscreen.height = size;
        var staticState = Object.assign({}, sc, {
          territory: null, districtId: null, player: null, remotes: [],
        });
        renderMinimapDirect(staticState, offscreen);
        cached = cached || Object.create(null);
        cached[size] = offscreen;
        minimapBaseCache.set(world, cached);
        base = offscreen;
      }

      var m = mini.getContext('2d');
      if (!m || typeof m.drawImage !== 'function') return renderMinimapDirect(sc, mini);
      m.clearRect(0, 0, size, size);
      m.drawImage(base, 0, 0);

      // Текущий контроль районов — динамический слой поверх статической карты.
      // Геометрия зданий, дорог, подписей и районов больше не пересобирается
      // четыре раза в секунду на мини-карте.
      if (sc.territory && Array.isArray(world.blocks)) {
        var scale = size / world.size;
        var districts = {};
        (world.districts || []).forEach(function (district) { districts[district.id] = district; });
        world.blocks.forEach(function (block) {
          if (block.kind === 'water') return;
          var district = districts[block.districtId];
          var turf = district && sc.territory[district.id];
          if (!turf) return;
          var faction = CORE.GANGS.filter(function (g) { return g.id === turf.owner; })[0];
          if (!faction) return;
          var value = turf.influence && Number(turf.influence[turf.owner]);
          var control = Number.isFinite(value) ? Math.max(0, Math.min(100, value)) : 60;
          m.fillStyle = hexA(faction.color, 0.18 + control / 1000);
          m.fillRect(block.x * scale, block.y * scale,
            block.w * scale + 0.35, block.h * scale + 0.35);
        });
      }
      (sc.remotes || []).forEach(function (remote) {
        m.fillStyle = '#45e0c8';
        m.beginPath();
        m.arc(remote.x * size / world.size, remote.y * size / world.size, Math.max(2, size / 240), 0, Math.PI * 2);
        m.fill();
      });
      if (sc.player) {
        var marker = Math.max(4, size / 120);
        var playerX = sc.player.x * size / world.size;
        var playerY = sc.player.y * size / world.size;
        m.fillStyle = '#fff4be';
        m.beginPath(); m.arc(playerX, playerY, marker, 0, Math.PI * 2); m.fill();
        m.strokeStyle = 'rgba(255, 209, 102, 0.92)';
        m.lineWidth = Math.max(1.5, size / 450);
        m.beginPath(); m.arc(playerX, playerY, marker * 1.7, 0, Math.PI * 2); m.stroke();
      }
    }

    function renderMinimapDirect(sc, mini) {
      if (!mini || !sc.world) return;
      var m = mini.getContext('2d');
      var size = mini.width;
      var scale = size / sc.world.size;
      var world = sc.world;
      var artwork = mapArtworkFor(world);
      if (artwork && m && typeof m.drawImage === 'function') {
        m.clearRect(0, 0, size, size);
        m.imageSmoothingEnabled = true;
        m.drawImage(artwork, 0, 0, size, size);
        drawMapArtworkMarkers(sc, m, size);
        return;
      }
      var districts = world.districts || [];
      var districtById = {};
      districts.forEach(function (district) { districtById[district.id] = district; });
      m.clearRect(0, 0, size, size);
      m.fillStyle = '#101820';
      m.fillRect(0, 0, size, size);

      if (Array.isArray(world.blocks) && world.blocks.length) {
        var blockMap = {};
        world.blocks.forEach(function (block) {
          blockMap[block.col + ':' + block.row] = block;
        });
        world.blocks.forEach(function (block) {
          if (block.kind === 'water') return;
          var district = districtById[block.districtId];
          if (!district) return;
          var turf = sc.territory && sc.territory[district.id];
          var faction = turf ? CORE.GANGS.filter(function (g) { return g.id === turf.owner; })[0] : null;
          var control = faction && turf.influence ? Number(turf.influence[turf.owner]) : 0;
          var regionColor = faction ? faction.color : district.accent;
          var alpha = faction ? 0.18 + Math.max(0, Math.min(100, control || 60)) / 1000 : 0.16;
          m.fillStyle = hexA(regionColor, alpha);
          m.fillRect(block.x * scale, block.y * scale, block.w * scale + 0.35, block.h * scale + 0.35);
          if (block.kind === 'park') {
            m.fillStyle = 'rgba(45, 126, 74, 0.58)';
            m.fillRect(block.x * scale + 0.5, block.y * scale + 0.5,
              Math.max(1, block.w * scale - 1), Math.max(1, block.h * scale - 1));
          } else if (block.kind === 'yard' && size > 380) {
            m.fillStyle = 'rgba(166, 131, 74, 0.12)';
            m.fillRect(block.x * scale, block.y * scale, block.w * scale, block.h * scale);
          }
          if (size > 360) {
            var east = blockMap[(block.col + 1) + ':' + block.row];
            var south = blockMap[block.col + ':' + (block.row + 1)];
            m.strokeStyle = 'rgba(18, 24, 30, 0.82)';
            m.lineWidth = Math.max(1, size / 720);
            if (east && east.kind !== 'water' && east.districtId !== block.districtId) {
              m.beginPath(); m.moveTo((block.x + block.w) * scale, block.y * scale);
              m.lineTo((block.x + block.w) * scale, (block.y + block.h) * scale); m.stroke();
            }
            if (south && south.kind !== 'water' && south.districtId !== block.districtId) {
              m.beginPath(); m.moveTo(block.x * scale, (block.y + block.h) * scale);
              m.lineTo((block.x + block.w) * scale, (block.y + block.h) * scale); m.stroke();
            }
          }
        });
      } else {
        // Compatibility for legacy/small renderer fixtures without block metadata.
        districts.forEach(function (d) {
          var turf = sc.territory && sc.territory[d.id];
          var faction = turf ? CORE.GANGS.filter(function (g) { return g.id === turf.owner; })[0] : null;
          var influence = turf && turf.influence && Number(turf.influence[turf.owner]);
          var control = Number.isFinite(influence) ? Math.max(0, Math.min(100, influence)) : 60;
          var color = faction ? faction.color : d.accent;
          m.fillStyle = hexA(color, faction ? 0.14 + control / 700 : 0.14);
          m.beginPath(); m.arc(d.x * size, d.y * size, d.r * size, 0, Math.PI * 2); m.fill();
          m.strokeStyle = hexA(color, faction ? 0.36 + control / 250 : 0.22);
          m.lineWidth = sc.districtId === d.id ? Math.max(2, size / 100) : Math.max(1, size / 180);
          m.stroke();
          if (size >= 180 && faction) {
            m.font = Math.max(9, Math.round(size / 22)) + 'px system-ui, sans-serif';
            m.textAlign = 'center'; m.textBaseline = 'middle';
            m.fillStyle = faction.color; m.fillText(faction.emoji, d.x * size, d.y * size);
            m.textAlign = 'start';
          }
        });
      }

      // Hundreds of tiny roof footprints make the city plan legible at a glance.
      var materialColors = {
        concrete: '#a9b4b3', metal: '#adb6b2', warehouse: '#b4a78a',
        brick: '#bd8d78', tile: '#b5a17c', glass: '#7895a5', neon: '#a27ca9',
        paint: '#c0a176', panel: '#879ba3', rust: '#a5815b', scrap: '#99937d',
        monolith: '#e4c065',
      };
      (world.buildings || []).forEach(function (building) {
        var x = building.x * scale, y = building.y * scale;
        var w = Math.max(1, building.w * scale), h = Math.max(1, building.h * scale);
        if (x > size || y > size || x + w < 0 || y + h < 0) return;
        m.fillStyle = materialColors[building.material] || '#a8b0aa';
        m.globalAlpha = building.landmark ? 1 : (size > 380 ? 0.72 : 0.62);
        m.fillRect(x, y, w, h);
        m.globalAlpha = 1;
        if (size > 520) {
          m.strokeStyle = building.landmark ? '#fff0b2' : 'rgba(8, 14, 18, 0.82)';
          m.lineWidth = building.landmark ? 2 : 0.8;
          m.strokeRect(x + 0.5, y + 0.5, Math.max(0.5, w - 1), Math.max(0.5, h - 1));
        }
      });

      // Area tint stays visible over rooftops like a printed GTA-era city atlas.
      if (size > 380 && Array.isArray(world.blocks)) {
        world.blocks.forEach(function (block) {
          if (block.kind === 'water') return;
          var district = districtById[block.districtId];
          if (!district) return;
          var turf = sc.territory && sc.territory[district.id];
          var faction = turf ? CORE.GANGS.filter(function (g) { return g.id === turf.owner; })[0] : null;
          m.fillStyle = hexA(faction ? faction.color : district.accent, 0.12);
          m.fillRect(block.x * scale, block.y * scale, block.w * scale + 0.35, block.h * scale + 0.35);
        });
      }

      // River and shoreline are one continuous landmark; bridges reopen the grid.
      var waterY = world.water.top * scale;
      var waterH = (world.water.bottom - world.water.top) * scale;
      m.fillStyle = 'rgba(25, 102, 144, 0.94)';
      m.fillRect(0, waterY, size, waterH);
      m.strokeStyle = 'rgba(159, 220, 237, 0.5)';
      m.lineWidth = Math.max(1, size / 560);
      m.beginPath(); m.moveTo(0, waterY); m.lineTo(size, waterY); m.stroke();
      m.beginPath(); m.moveTo(0, waterY + waterH); m.lineTo(size, waterY + waterH); m.stroke();

      // Road hierarchy: arterials are broad, local streets form the fine grid.
      (world.roads || []).forEach(function (road) {
        var x1 = road.x1 * scale, y1 = road.y1 * scale;
        var x2 = road.x2 * scale, y2 = road.y2 * scale;
        var outer = Math.max(size > 380 ? 2 : 1, road.width * scale + (road.kind === 'bridge' ? 2 : 1));
        m.strokeStyle = road.kind === 'bridge' ? 'rgba(220, 199, 145, 0.95)' : 'rgba(15, 22, 27, 0.96)';
        m.lineWidth = outer;
        m.beginPath(); m.moveTo(x1, y1); m.lineTo(x2, y2); m.stroke();
        if (road.kind === 'bridge') {
          m.strokeStyle = 'rgba(240, 227, 184, 0.88)';
          m.lineWidth = Math.max(1, road.width * scale * 0.35);
          m.setLineDash([Math.max(2, size / 110), Math.max(2, size / 90)]);
          m.beginPath(); m.moveTo(x1, y1); m.lineTo(x2, y2); m.stroke();
          m.setLineDash([]);
        } else if (road.className === 'arterial' || (road.kind === 'avenue' && size < 380)) {
          m.strokeStyle = 'rgba(176, 181, 164, 0.8)';
          m.lineWidth = Math.max(1, road.width * scale * 0.34);
          m.beginPath(); m.moveTo(x1, y1); m.lineTo(x2, y2); m.stroke();
        }
      });

      (world.parks || []).forEach(function (park) {
        if (!park.w || !park.h) return;
        var x = (park.x - park.w / 2) * scale, y = (park.y - park.h / 2) * scale;
        m.fillStyle = 'rgba(54, 139, 81, 0.72)';
        m.fillRect(x, y, park.w * scale, park.h * scale);
      });

      (world.buildings || []).filter(function (building) { return building.landmark; }).forEach(function (building) {
        var lx = (building.x + building.w / 2) * scale;
        var ly = (building.y + building.h / 2) * scale;
        m.fillStyle = '#fff0ad';
        m.fillRect(lx - Math.max(2, size / 180), ly - Math.max(2, size / 180), Math.max(4, size / 90), Math.max(4, size / 90));
        m.strokeStyle = '#3b2e12';
        m.lineWidth = Math.max(1, size / 500);
        m.strokeRect(lx - Math.max(3, size / 160), ly - Math.max(3, size / 160), Math.max(6, size / 80), Math.max(6, size / 80));
      });

      (world.pois || []).forEach(function (poi) {
        var dot = Math.max(size > 380 ? 3 : 2, size / 260);
        m.fillStyle = POI_COLORS[poi.type] || '#fff';
        m.fillRect(poi.x * scale - dot / 2, poi.y * scale - dot / 2, dot, dot);
      });

      (sc.remotes || []).forEach(function (remote) {
        m.fillStyle = '#45e0c8';
        m.beginPath(); m.arc(remote.x * scale, remote.y * scale, Math.max(2, size / 240), 0, Math.PI * 2); m.fill();
      });

      // Full-screen map: 18 named localities and district-colored borders.
      if (size >= 380) {
        var areas = Array.isArray(world.neighborhoods) && world.neighborhoods.length
          ? world.neighborhoods
          : districts.map(function (district) {
            return { name: district.name.toUpperCase(), x: (district.x - district.r) * world.size,
              y: (district.y - district.r) * world.size, w: district.r * 2 * world.size,
              h: district.r * 2 * world.size, accent: district.accent };
          });
        areas.forEach(function (area) {
          var x = (area.x + area.w / 2) * scale, y = (area.y + area.h / 2) * scale;
          var areaW = area.w * scale, areaH = area.h * scale;
          m.strokeStyle = hexA(area.accent || '#d7dedb', 0.54);
          m.lineWidth = Math.max(1, size / 900);
          m.strokeRect(area.x * scale + 0.5, area.y * scale + 0.5,
            Math.max(1, areaW - 1), Math.max(1, areaH - 1));
          var fontSize = Math.max(8, Math.min(13, size / 78, areaW / Math.max(8, area.name.length * 0.66)));
          m.font = '800 ' + fontSize + 'px system-ui, sans-serif';
          m.textAlign = 'center'; m.textBaseline = 'middle';
          var textWidth = m.measureText(area.name).width;
          var padX = Math.max(5, size / 150), pillH = Math.max(15, size / 44);
          var pillW = Math.min(areaW - 8, textWidth + padX * 2);
          m.fillStyle = 'rgba(5, 9, 14, 0.84)';
          m.fillRect(x - pillW / 2, y - pillH / 2, pillW, pillH);
          m.strokeStyle = hexA(area.accent || '#d7dedb', 0.96);
          m.lineWidth = Math.max(1, size / 820);
          m.strokeRect(x - pillW / 2, y - pillH / 2, pillW, pillH);
          m.fillStyle = '#f5eee1';
          m.fillText(area.name, x, y);
        });
      } else if (size >= 180) {
        districts.forEach(function (district) {
          m.font = '11px system-ui, sans-serif';
          m.textAlign = 'center'; m.textBaseline = 'middle';
          m.fillStyle = district.accent;
          m.fillText(district.emoji, district.x * size, district.y * size);
        });
      }

      if (sc.player) {
        var playerX = sc.player.x * scale, playerY = sc.player.y * scale;
        var marker = Math.max(4, size / 120);
        m.fillStyle = '#fff4be';
        m.beginPath(); m.arc(playerX, playerY, marker, 0, Math.PI * 2); m.fill();
        m.strokeStyle = 'rgba(255, 209, 102, 0.92)';
        m.lineWidth = Math.max(1.5, size / 450);
        m.beginPath(); m.arc(playerX, playerY, marker * 1.7, 0, Math.PI * 2); m.stroke();
      }

      if (size >= 380) {
        m.fillStyle = 'rgba(245, 238, 225, 0.78)';
        m.font = '700 ' + Math.max(10, Math.round(size / 75)) + 'px system-ui, sans-serif';
        m.textAlign = 'left'; m.textBaseline = 'top';
        m.fillText('PORT RAT CITY  ·  ' + Math.round(world.size / 1000) + ' × ' + Math.round(world.size / 1000) +
          ' KM  ·  ' + (world.gridSize || 0) + ' × ' + (world.gridSize || 0) + ' BLOCKS',
          size * 0.025, size * 0.02);
      }
    }

    /* ---------------------------------------------------------------- вид сверху
       Полноценный режим карты: город сверху, своим масштабом и прокруткой.
       Камера следует за крысой, но видно гораздо больше, чем на мини-карте:
       кварталы, крыши с кондиционерами, дороги с осевой, машины, деревья,
       другие крысы. Управление то же — идёт по тем же координатам мира. */
    /* Машины — отдельные объекты движения, общие для отрисовки и звука.
       Направление хранится в координатах мира, так что кузов правильно
       повёрнут на север, юг, восток и запад, а мотор слышно там же, где едет авто. */
    function trafficCarsAt(world, time) {
      var cars = [];
      if (!world) return cars;
      var routes = world.gameplayMapMode === 'authored' && Array.isArray(world.trafficRoutes) && world.trafficRoutes.length
        ? world.trafficRoutes : world.roads;
      if (!Array.isArray(routes)) return cars;
      var t = Number(time) || 0;
      routes.forEach(function (road, ri) {
        if (road.kind !== 'avenue') return;
        var len = Math.hypot(road.x2 - road.x1, road.y2 - road.y1);
        if (len < 1) return;
        var carCount = Math.max(1, Math.min(5, Number(road.trafficCount) || 5));
        for (var c = 0; c < carCount; c++) {
          var speed = 26 + (ri % 3) * 9;
          var dir = (ri + c) % 2 ? 1 : -1;
          var travel = ((t * speed + c * 137 + ri * 311) % len + len) % len;
          var u = dir > 0 ? travel / len : 1 - travel / len;
          var dx = (road.x2 - road.x1) / len * dir;
          var dy = (road.y2 - road.y1) / len * dir;
          // Два направления занимают свои полосы, не едут бампер к бамперу.
          var x = road.x1 + (road.x2 - road.x1) * u - dy * 18;
          var y = road.y1 + (road.y2 - road.y1) * u + dx * 18;
          if (isMapBlocked(world, x, y, 24) === true) continue;
          cars.push({
            id: 'traffic-' + ri + '-' + c,
            x: x, y: y, dirX: dx, dirY: dy,
            angle: Math.atan2(dy, dx), speed: speed,
            color: ['#c95b5b', '#5b8ec9', '#c9b25b', '#d8dce0', '#6b6f78'][(ri + c) % 5],
          });
        }
      });
      return cars;
    }

    /** Вид сверху: узнаваемый автомобиль с капотом, кабиной, 4 колёсами,
        фарами и задними фонарями. Локальный нос кузова всегда смотрит вправо,
        затем поворачивается по настоящему вектору движения. */
    function drawTopDownCar(m, car, zoom, pixelRatio) {
      var pr = pixelRatio || 1;
      var L = Math.max(22 * pr, 68 * zoom);
      var W = Math.max(11 * pr, 36 * zoom);
      m.save();
      m.translate(car.x, car.y);
      m.rotate(car.angle || 0);

      // Мягкая тень и колёса видны по обеим сторонам кузова.
      m.fillStyle = 'rgba(0, 0, 0, 0.34)';
      m.beginPath(); m.ellipse(1, 1.5 * zoom, L * 0.54, W * 0.57, 0, 0, Math.PI * 2); m.fill();
      m.fillStyle = '#101519';
      var tireL = Math.max(3, L * 0.18), tireW = Math.max(2, W * 0.19);
      [-1, 1].forEach(function (side) {
        [-1, 1].forEach(function (axle) {
          m.fillRect(axle * L * 0.28 - tireL / 2, side * W * 0.43 - tireW / 2, tireL, tireW);
        });
      });

      // Силуэт кузова: округлый зад и суженный перед.
      m.beginPath();
      m.moveTo(-L * 0.48, -W * 0.29);
      m.quadraticCurveTo(-L * 0.46, -W * 0.48, -L * 0.28, -W * 0.49);
      m.lineTo(L * 0.22, -W * 0.49);
      m.quadraticCurveTo(L * 0.42, -W * 0.47, L * 0.49, -W * 0.25);
      m.lineTo(L * 0.5, W * 0.25);
      m.quadraticCurveTo(L * 0.42, W * 0.47, L * 0.22, W * 0.49);
      m.lineTo(-L * 0.28, W * 0.49);
      m.quadraticCurveTo(-L * 0.46, W * 0.48, -L * 0.48, W * 0.29);
      m.closePath();
      m.fillStyle = car.color;
      m.fill();
      m.strokeStyle = 'rgba(9, 14, 18, 0.9)';
      m.lineWidth = Math.max(1, 1.5 * zoom);
      m.stroke();

      // Капот и стеклянная кабина отличают нос от багажника.
      m.fillStyle = 'rgba(255, 255, 255, 0.17)';
      m.fillRect(L * 0.27, -W * 0.34, L * 0.14, W * 0.68);
      m.fillStyle = '#263f4d';
      m.beginPath();
      m.moveTo(-L * 0.19, -W * 0.35);
      m.lineTo(L * 0.12, -W * 0.35);
      m.lineTo(L * 0.23, -W * 0.22);
      m.lineTo(L * 0.23, W * 0.22);
      m.lineTo(L * 0.12, W * 0.35);
      m.lineTo(-L * 0.19, W * 0.35);
      m.quadraticCurveTo(-L * 0.25, 0, -L * 0.19, -W * 0.35);
      m.closePath();
      m.fill();
      m.strokeStyle = 'rgba(210, 235, 245, 0.32)';
      m.lineWidth = Math.max(0.8, zoom);
      m.stroke();
      // Переднее стекло: широкий блик ближе к носу.
      m.fillStyle = 'rgba(175, 220, 235, 0.55)';
      m.beginPath();
      m.moveTo(L * 0.08, -W * 0.31); m.lineTo(L * 0.19, -W * 0.2);
      m.lineTo(L * 0.19, W * 0.2); m.lineTo(L * 0.08, W * 0.31);
      m.closePath(); m.fill();
      // Разделение дверей и боковые стёкла.
      m.strokeStyle = 'rgba(8, 14, 18, 0.6)';
      m.lineWidth = Math.max(0.7, zoom);
      m.beginPath(); m.moveTo(-L * 0.02, -W * 0.34); m.lineTo(-L * 0.02, W * 0.34); m.stroke();
      m.beginPath(); m.moveTo(-L * 0.05, -W * 0.45); m.lineTo(L * 0.12, -W * 0.45); m.stroke();
      m.beginPath(); m.moveTo(-L * 0.05, W * 0.45); m.lineTo(L * 0.12, W * 0.45); m.stroke();

      // Тёплые фары спереди, красные стоп-сигналы сзади.
      m.fillStyle = '#fff0b8';
      m.fillRect(L * 0.455, -W * 0.29, Math.max(1.5, L * 0.045), Math.max(1.5, W * 0.16));
      m.fillRect(L * 0.455, W * 0.13, Math.max(1.5, L * 0.045), Math.max(1.5, W * 0.16));
      m.fillStyle = '#ff5d58';
      m.fillRect(-L * 0.48, -W * 0.3, Math.max(1.5, L * 0.045), Math.max(1.5, W * 0.17));
      m.fillRect(-L * 0.48, W * 0.13, Math.max(1.5, L * 0.045), Math.max(1.5, W * 0.17));
      if (car.police) {
        m.fillStyle = '#101923';
        m.fillRect(-L * 0.07, -W * 0.34, L * 0.19, W * 0.68);
        var flash = Math.floor((car.flash || 0) * 5) % 2;
        m.fillStyle = flash ? '#ff4458' : '#2c9eff';
        m.fillRect(-L * 0.04, -W * 0.31, L * 0.065, W * 0.62);
        m.fillStyle = flash ? '#36a8ff' : '#ff4458';
        m.fillRect(L * 0.025, -W * 0.31, L * 0.065, W * 0.62);
      }
      m.restore();
    }

    /** Крыса на карте рисуется сверху, не точкой: хвост, тело, голова,
        уши, морда, шарф и кепка поворачиваются вместе с направлением движения. */
    function drawTopDownRat(m, x, y, zoom, rat, isSelf, pixelRatio) {
      rat = rat || {};
      var dx = Number(rat.dirX);
      var dy = Number(rat.dirY);
      if (!Number.isFinite(dx) || !Number.isFinite(dy) || Math.hypot(dx, dy) < 0.1) {
        dx = rat.facing === -1 ? -1 : 1;
        dy = 0;
      }
      var angle = Math.atan2(dy, dx);
      var pr = pixelRatio || 1;
      var L = Math.max(20 * pr, 68 * zoom);
      var W = Math.max(11 * pr, 40 * zoom);
      m.save();
      m.translate(x, y);
      m.rotate(angle);

      if (isSelf) {
        m.fillStyle = 'rgba(255, 209, 102, 0.18)';
        m.beginPath(); m.arc(0, 0, L * 0.75, 0, Math.PI * 2); m.fill();
      }
      // Хвост тянется за телом; он виден, когда крыса разворачивается.
      m.strokeStyle = '#55433d';
      m.lineWidth = Math.max(1.3, 3 * zoom);
      m.lineCap = 'round';
      m.beginPath();
      m.moveTo(-L * 0.28, 0);
      m.bezierCurveTo(-L * 0.52, -W * 0.42, -L * 0.52, W * 0.72, -L * 0.76, W * 0.42);
      m.stroke();

      // Лапки и кремовое туловище.
      m.fillStyle = '#4a3e38';
      [-1, 1].forEach(function (side) {
        m.beginPath(); m.ellipse(-L * 0.02, side * W * 0.32, L * 0.12, W * 0.1, 0, 0, Math.PI * 2); m.fill();
      });
      m.fillStyle = '#fff1d6';
      m.strokeStyle = '#202328';
      m.lineWidth = Math.max(1.1, 2.2 * zoom);
      m.beginPath(); m.ellipse(-L * 0.1, 0, L * 0.32, W * 0.36, 0, 0, Math.PI * 2); m.fill(); m.stroke();

      // Шарф — цветная полоска вокруг шеи.
      m.fillStyle = '#3979b8';
      m.beginPath(); m.ellipse(L * 0.13, 0, L * 0.095, W * 0.38, 0, 0, Math.PI * 2); m.fill();
      m.fillStyle = '#fff1d6';
      m.beginPath(); m.ellipse(L * 0.13, 0, L * 0.055, W * 0.29, 0, 0, Math.PI * 2); m.fill();

      // Голова и круглые уши.
      m.fillStyle = '#fff1d6';
      m.strokeStyle = '#202328';
      m.lineWidth = Math.max(1, 1.8 * zoom);
      [-1, 1].forEach(function (side) {
        m.beginPath(); m.arc(L * 0.25, side * W * 0.31, W * 0.17, 0, Math.PI * 2); m.fill(); m.stroke();
        m.fillStyle = '#e98e91';
        m.beginPath(); m.arc(L * 0.25, side * W * 0.31, W * 0.09, 0, Math.PI * 2); m.fill();
        m.fillStyle = '#fff1d6';
      });
      m.beginPath(); m.ellipse(L * 0.29, 0, L * 0.23, W * 0.27, 0, 0, Math.PI * 2); m.fill(); m.stroke();
      // Морда, нос, усы и глаза — нос задаёт перед крысы.
      m.fillStyle = '#252329';
      [-1, 1].forEach(function (side) {
        m.beginPath(); m.arc(L * 0.34, side * W * 0.12, Math.max(0.8, W * 0.045), 0, Math.PI * 2); m.fill();
      });
      m.fillStyle = '#ec7774';
      m.beginPath(); m.arc(L * 0.49, 0, Math.max(1, W * 0.075), 0, Math.PI * 2); m.fill();
      m.strokeStyle = 'rgba(40, 35, 35, 0.7)';
      m.lineWidth = Math.max(0.7, zoom);
      [-1, 1].forEach(function (side) {
        m.beginPath(); m.moveTo(L * 0.4, side * W * 0.08); m.lineTo(L * 0.56, side * W * 0.18); m.stroke();
      });

      // Красная кепка сверху головы с козырьком в сторону носа.
      m.fillStyle = '#dc4b50';
      m.beginPath(); m.ellipse(L * 0.24, 0, L * 0.16, W * 0.2, 0, 0, Math.PI * 2); m.fill();
      m.strokeStyle = '#7e262c';
      m.lineWidth = Math.max(0.7, zoom);
      m.beginPath(); m.moveTo(L * 0.28, -W * 0.13); m.lineTo(L * 0.43, 0); m.lineTo(L * 0.28, W * 0.13); m.stroke();
      m.restore();

      if (rat.name) {
        m.font = '600 ' + Math.max(7, Math.round(10 * zoom)) + 'px system-ui, sans-serif';
        m.textAlign = 'center';
        m.textBaseline = 'middle';
        m.fillStyle = isSelf ? 'rgba(255, 233, 179, 0.9)' : 'rgba(225, 240, 246, 0.88)';
        m.fillText(String(rat.name).slice(0, 16), x, y - Math.max(8, W * 0.9));
        m.textAlign = 'start';
      }
    }

    function drawGeometricBuilding(m, building, x, y, w, h, zoom, textures) {
      var palettes = {
        concrete: ['#56636a', '#647078', '#45545c'],
        metal: ['#5a6468', '#758187', '#414c51'],
        warehouse: ['#66716f', '#817c69', '#4c5c5d'],
        brick: ['#80635b', '#936f63', '#71564d'],
        tile: ['#687363', '#8a8068', '#566356'],
        glass: ['#344e5c', '#416779', '#293f4d'],
        neon: ['#453c59', '#675073', '#3d425a'],
        paint: ['#766757', '#8b7657', '#5a5b57'],
        panel: ['#536167', '#687378', '#404e55'],
        rust: ['#786253', '#96714b', '#5c5147'],
        scrap: ['#62635d', '#82745d', '#4e5552'],
        monolith: ['#242b33', '#303943', '#1a2128'],
      };
      var palette = palettes[building.material] || palettes.concrete;
      var toneIndex = Math.abs(Math.round(Number(building.tone) || 0)) % palette.length;
      var base = palette[toneIndex];
      var accent = building.accent || '#d7dedb';
      var cube = building.form === 'landmark-cube';
      var texture = String(building.texture || 'grid');
      var depth = cube
        ? Math.max(6, Math.min(30, (building.cubeDepth || 80) * zoom))
        : Math.max(1, Math.min(7, (building.cubeDepth || 12) * zoom * 0.22));

      // Тень и два фасада дают каждому лоту постоянную «кубическую» грань.
      m.fillStyle = 'rgba(0, 0, 0, 0.34)';
      m.fillRect(x + depth, y + depth, w, h);
      if (cube) {
        m.fillStyle = mix(base, '#080d12', 0.42);
        m.beginPath();
        m.moveTo(x, y + h); m.lineTo(x + w, y + h);
        m.lineTo(x + w + depth, y + h + depth); m.lineTo(x + depth, y + h + depth);
        m.closePath(); m.fill();
        m.fillStyle = mix(base, '#080d12', 0.58);
        m.beginPath();
        m.moveTo(x + w, y); m.lineTo(x + w + depth, y + depth);
        m.lineTo(x + w + depth, y + h + depth); m.lineTo(x + w, y + h);
        m.closePath(); m.fill();
      } else {
        m.fillStyle = mix(base, '#0a1116', 0.35);
        m.fillRect(x + depth, y + h - depth, Math.max(0, w - depth), depth);
        m.fillRect(x + w - depth, y + depth, depth, Math.max(0, h - depth));
      }

      var roof = m.createLinearGradient(x, y, x + w, y + h);
      roof.addColorStop(0, mix(base, '#ffffff', cube ? 0.16 : 0.1));
      roof.addColorStop(1, mix(base, '#10171c', cube ? 0.32 : 0.26));
      m.fillStyle = roof;
      m.fillRect(x, y, w, h);

      // Небольшие тайловые материалы добавляют фактуру без потери читаемой
      // геометрии квартала: битум/кирпич на крышах, а стекло и сетки идут сверху.
      if (!cube && w > 10 && h > 10) {
        var material = building.material;
        var industrialRoof = material === 'brick' || material === 'warehouse' || material === 'rust' ||
          material === 'scrap' || material === 'tile';
        var roofTexture = industrialRoof ? textures.rooftop : textures.asphalt;
        if (roofTexture) {
          m.save();
          m.beginPath(); m.rect(x, y, w, h); m.clip();
          m.globalAlpha = building.material === 'glass' || building.material === 'neon' ? 0.30 : 0.48;
          m.fillStyle = roofTexture;
          m.fillRect(x, y, w, h);
          m.globalAlpha = 0.08;
          m.fillStyle = accent;
          m.fillRect(x, y, w, h);
          m.restore();
        }
      }

      // Процедурная текстура: повторяемые панели, кирпичная сетка,
      // стеклянные ячейки или графичный кубический каркас.
      var unit = Math.max(8, (cube ? 54 : 42) * zoom);
      var fine = Math.max(1, zoom * (cube ? 2 : 1.15));
      if (texture.indexOf('brick') >= 0) {
        m.strokeStyle = hexA(accent, 0.24);
        m.lineWidth = fine;
        var rowH = Math.max(7, unit * 0.52);
        for (var by = y + rowH; by < y + h; by += rowH) {
          m.beginPath(); m.moveTo(x + 1, by); m.lineTo(x + w - 1, by); m.stroke();
          var shift = Math.floor((by - y) / rowH) % 2 ? unit * 0.5 : 0;
          for (var bx = x + shift + unit; bx < x + w; bx += unit) {
            m.beginPath(); m.moveTo(bx, by - rowH); m.lineTo(bx, by); m.stroke();
          }
        }
      } else if (texture.indexOf('stripes') >= 0 || texture.indexOf('ribbed') >= 0 || texture.indexOf('rust') >= 0) {
        m.strokeStyle = hexA(accent, 0.22);
        m.lineWidth = fine;
        for (var sx = x + unit * 0.5; sx < x + w; sx += unit) {
          m.beginPath(); m.moveTo(sx, y + 2); m.lineTo(sx, y + h - 2); m.stroke();
        }
      } else if (texture.indexOf('checker') >= 0 || texture.indexOf('scrap') >= 0 || texture.indexOf('color-blocks') >= 0) {
        var row = 0;
        for (var cy = y + unit * 0.12; cy < y + h - unit * 0.12; cy += unit) {
          var col = 0;
          for (var cx = x + unit * 0.12; cx < x + w - unit * 0.12; cx += unit) {
            if ((row + col) % 2 === 0) {
              m.fillStyle = hexA(accent, cube ? 0.18 : 0.13);
              m.fillRect(cx, cy, Math.min(unit * 0.72, x + w - cx), Math.min(unit * 0.72, y + h - cy));
            }
            col += 1;
          }
          row += 1;
        }
      } else if (texture.indexOf('dots') >= 0) {
        m.fillStyle = hexA(accent, 0.34);
        var dot = Math.max(1.5, zoom * 3.2);
        for (var dy = y + unit * 0.5; dy < y + h - dot; dy += unit) {
          for (var dx = x + unit * 0.5; dx < x + w - dot; dx += unit) m.fillRect(dx, dy, dot, dot);
        }
      } else {
        m.strokeStyle = hexA(accent, texture.indexOf('glass') >= 0 || texture.indexOf('neon') >= 0 ? 0.34 : 0.21);
        m.lineWidth = fine;
        for (var gx = x + unit; gx < x + w; gx += unit) {
          m.beginPath(); m.moveTo(gx, y + 1); m.lineTo(gx, y + h - 1); m.stroke();
        }
        for (var gy = y + unit; gy < y + h; gy += unit) {
          m.beginPath(); m.moveTo(x + 1, gy); m.lineTo(x + w - 1, gy); m.stroke();
        }
        if (texture.indexOf('glass') >= 0) {
          m.fillStyle = 'rgba(175, 220, 235, 0.22)';
          for (var wx = x + unit * 0.18; wx < x + w - unit * 0.18; wx += unit) {
            m.fillRect(wx, y + unit * 0.16, Math.max(2, unit * 0.22), Math.max(2, unit * 0.44));
          }
        }
      }

      // HVAC boxes and roof hatches break up the flat footprints with
      // recognizable city-roof hardware; placement is stable for each lot.
      if (w > 26 && h > 26 && !cube) {
        var seed = Math.abs(Math.round(building.x * 7 + building.y * 13));
        var ventW = Math.max(5, Math.min(15, Math.min(w, h) * 0.12));
        var ventH = Math.max(5, Math.min(13, Math.min(w, h) * 0.10));
        var vents = 1 + seed % 2;
        for (var v = 0; v < vents; v++) {
          var cellX = 0.22 + ((seed + v * 3) % 5) * 0.13;
          var cellY = 0.20 + ((Math.floor(seed / 3) + v * 2) % 5) * 0.13;
          var vx = x + Math.max(3, (w - ventW) * cellX);
          var vy = y + Math.max(3, (h - ventH) * cellY);
          if (vx + ventW >= x + w - 2 || vy + ventH >= y + h - 2) continue;
          m.fillStyle = 'rgba(8, 13, 16, 0.38)';
          m.fillRect(vx + 1.5, vy + 2, ventW, ventH);
          m.fillStyle = building.material === 'rust' || building.material === 'scrap'
            ? 'rgba(160, 111, 69, 0.82)' : 'rgba(143, 153, 151, 0.84)';
          m.fillRect(vx, vy, ventW, ventH);
          m.strokeStyle = 'rgba(17, 24, 27, 0.72)';
          m.lineWidth = Math.max(1, zoom * 1.4);
          m.strokeRect(vx + 0.5, vy + 0.5, ventW - 1, ventH - 1);
          m.strokeStyle = 'rgba(20, 28, 31, 0.56)';
          m.lineWidth = Math.max(0.8, zoom);
          for (var rib = vx + ventW * 0.25; rib < vx + ventW; rib += ventW * 0.25) {
            m.beginPath(); m.moveTo(rib, vy + 2); m.lineTo(rib, vy + ventH - 2); m.stroke();
          }
        }
      }
      m.strokeStyle = cube ? hexA(accent, 0.74) : 'rgba(0, 0, 0, 0.48)';
      m.lineWidth = cube ? Math.max(1.5, zoom * 2.2) : Math.max(1, zoom);
      m.strokeRect(x + 0.5, y + 0.5, Math.max(0, w - 1), Math.max(0, h - 1));
      if (cube) {
        m.fillStyle = 'rgba(255, 255, 255, 0.82)';
        m.font = '800 ' + Math.max(12, Math.round(20 * zoom)) + 'px system-ui, sans-serif';
        m.textAlign = 'center'; m.textBaseline = 'middle';
        m.fillText('GTR', x + w / 2, y + h / 2);
        m.textAlign = 'start'; m.textBaseline = 'alphabetic';
      }
    }

    function renderTopDown(sc, canvas, opts) {
      if (!canvas || !sc.world) return;
      var m = canvas.getContext('2d');
      var o = opts || {};
      var W = canvas.width, H = canvas.height;
      var pixelRatio = canvas.clientWidth > 0 ? W / canvas.clientWidth : 1;
      /* Игровой цикл передаёт постоянный zoom, зависящий только от размера
         экрана. Fallback для отдельных рендер-тестов тоже фиксирован и не
         зависит от положения камеры или координаты Y. */
      var zoom = o.zoom || (W / 2000);
      var size = sc.world.size;
      var camX = o.camX != null ? o.camX : (sc.player ? sc.player.x : size / 2);
      var camY = o.camY != null ? o.camY : (sc.player ? sc.player.y : size / 2);
      var isAuthoredMap = sc.world.gameplayMapMode === 'authored';
      var artwork = isAuthoredMap
        ? gameplayArtworkFor(sc.world)
        : (sc.world.gameplayMapMode === 'procedural' ? null : mapArtworkFor(sc.world));
      var textureOriginX = W / 2 - camX * zoom;
      var textureOriginY = H / 2 - camY * zoom;
      var textures = isAuthoredMap ? Object.create(null) : {
        asphalt: topDownTexturePattern(m, 'asphalt', zoom, textureOriginX, textureOriginY),
        grass: topDownTexturePattern(m, 'grass', zoom, textureOriginX, textureOriginY),
        rooftop: topDownTexturePattern(m, 'rooftop', zoom, textureOriginX, textureOriginY),
        sidewalk: topDownTexturePattern(m, 'sidewalk', zoom, textureOriginX, textureOriginY),
      };

      function px(x) { return (x - camX) * zoom + W / 2; }
      function py(y) { return (y - camY) * zoom + H / 2; }
      var worldPad = 260;
      var viewLeft = camX - W / (2 * zoom) - worldPad;
      var viewRight = camX + W / (2 * zoom) + worldPad;
      var viewTop = camY - H / (2 * zoom) - worldPad;
      var viewBottom = camY + H / (2 * zoom) + worldPad;

      // асфальт с лёгкой зернистостью — тёмная плита читается как земля
      // асфальт — это и есть улицы: тёмная подложка, кварталы светлее
      m.fillStyle = '#1f272b';
      m.fillRect(0, 0, W, H);

      if (artwork) {
        // This SVG is traced into thousands of building, street and water
        // paths from the supplied plan; no raster plan is pasted into play.
        // Live actors and activities are layered over those vector contours.
        m.save();
        m.imageSmoothingEnabled = false;
        m.drawImage(artwork, px(0), py(0), size * zoom, size * zoom);
        m.restore();
      } else {
      // Подложка повторяет дробную 64x64 уличную сетку большого города.
      var blockStep = sc.world.blockSize || size / (sc.world.gridSize || 13);
      var blocks = sc.world.blocks || [];
      selectVisible(blocks, viewLeft, viewTop, viewRight, viewBottom).forEach(function (block) {
        if (block.kind === 'water') return;
        var X0 = px(block.x + 34), Y0 = py(block.y + 34);
        var bw2 = (block.w - 68) * zoom, bh2 = (block.h - 68) * zoom;
        if (X0 + bw2 < -10 || X0 > W + 10 || Y0 + bh2 < -10 || Y0 > H + 10) return;
        var blockColor = block.kind === 'park' ? '#315b46' : block.kind === 'yard' ? '#4b514a' : '#46525a';
        m.fillStyle = blockColor;
        m.fillRect(X0, Y0, bw2, bh2);
        if (block.kind === 'park') {
          if (textures.grass) {
            m.save();
            m.globalAlpha = 0.76;
            m.fillStyle = textures.grass;
            m.fillRect(X0, Y0, bw2, bh2);
            m.restore();
          }
          m.fillStyle = hexA(block.accent || '#7ee08a', 0.09);
          m.fillRect(X0, Y0, bw2, bh2);
        } else if (textures.asphalt) {
          m.save();
          m.globalAlpha = block.kind === 'yard' ? 0.24 : 0.16;
          m.fillStyle = textures.asphalt;
          m.fillRect(X0, Y0, bw2, bh2);
          m.restore();
        }
        m.strokeStyle = block.kind === 'park' ? 'rgba(160, 220, 165, 0.20)' : 'rgba(190, 205, 205, 0.10)';
        m.lineWidth = 1;
        m.strokeRect(X0 + 0.5, Y0 + 0.5, bw2 - 1, bh2 - 1);
      });
      if (!blocks.length) {
        var gx0 = Math.floor((camX - W / 2 / zoom) / blockStep) - 1;
        var gx1 = Math.ceil((camX + W / 2 / zoom) / blockStep) + 1;
        var gy0 = Math.floor((camY - H / 2 / zoom) / blockStep) - 1;
        var gy1 = Math.ceil((camY + H / 2 / zoom) / blockStep) + 1;
        for (var gx = gx0; gx <= gx1; gx++) {
          for (var gy = gy0; gy <= gy1; gy++) {
            var bx = gx * blockStep + 34, by = gy * blockStep + 34;
            var bw2 = (blockStep - 68) * zoom, bh2 = (blockStep - 68) * zoom;
            var X = px(bx), Y = py(by);
            m.fillStyle = '#46525a'; m.fillRect(X, Y, bw2, bh2);
            m.strokeStyle = 'rgba(190, 205, 205, 0.10)'; m.lineWidth = 1;
            m.strokeRect(X + 0.5, Y + 0.5, bw2 - 1, bh2 - 1);
          }
        }
      }

      // Влияние банд — полупрозрачные зоны, не меняющие геометрию кварталов.
      // Цвет и контроль те же, что на мини-карте и в районном HUD.
      (sc.world.districts || []).forEach(function (district) {
        var turf = sc.territory && sc.territory[district.id];
        if (!turf) return;
        var faction = CORE.GANGS.filter(function (g) { return g.id === turf.owner; })[0];
        if (!faction) return;
        var influence = turf.influence && Number(turf.influence[turf.owner]);
        var control = Number.isFinite(influence) ? Math.max(0, Math.min(100, influence)) : 60;
        var cx = px(district.x * size), cy = py(district.y * size);
        var radius = district.r * size * zoom;
        m.fillStyle = hexA(faction.color, 0.05 + control / 500);
        m.beginPath(); m.arc(cx, cy, radius, 0, Math.PI * 2); m.fill();
        m.strokeStyle = hexA(faction.color, 0.16 + control / 350);
        m.lineWidth = Math.max(1, 1.5 * zoom);
        if (sc.districtId === district.id) {
          m.strokeStyle = 'rgba(255, 209, 102, 0.78)';
          m.lineWidth = Math.max(2, 2.5 * zoom);
        }
        m.stroke();
      });

      // река
      m.fillStyle = '#0e3448';
      m.fillRect(0, py(sc.world.water.top), W, (sc.world.water.bottom - sc.world.water.top) * zoom);
      // блики на воде
      m.strokeStyle = 'rgba(120, 200, 230, 0.12)';
      m.lineWidth = 1;
      for (var wy = sc.world.water.top + 40; wy < sc.world.water.bottom; wy += 90) {
        m.beginPath();
        m.moveTo(0, py(wy));
        m.lineTo(W, py(wy + 12));
        m.stroke();
      }

      /* Дороги: полотно + тротуар по краям. Рисуются ПОВЕРХ кварталов:
         раньше квартал закрашивал обочину, и асфальт читался чёрной
         полосой без краёв. Тротуар — двумя тонкими линиями по бокам,
         а не широкой подложкой: подложка лезла на дома. */
      selectVisible(sc.world.roads || [], viewLeft, viewTop, viewRight, viewBottom).forEach(function (r) {
        var x1 = px(r.x1), y1 = py(r.y1), x2 = px(r.x2), y2 = py(r.y2);
        var roadW = Math.max(3, r.width * zoom);
        var roadPad = roadW + Math.max(3, 9 * zoom);
        if (Math.max(x1, x2) < -roadPad || Math.min(x1, x2) > W + roadPad ||
            Math.max(y1, y2) < -roadPad || Math.min(y1, y2) > H + roadPad) return;
        // Края улицы, бетонный тротуар и зернистое асфальтовое полотно.
        // Текстуры привязаны к мировым координатам, поэтому не скользят при движении камеры.
        m.save();
        m.lineCap = 'butt';
        m.lineJoin = 'bevel';
        m.strokeStyle = 'rgba(5, 9, 12, 0.78)';
        m.lineWidth = roadW + Math.max(5, 13 * zoom);
        m.beginPath(); m.moveTo(x1, y1); m.lineTo(x2, y2); m.stroke();
        m.globalAlpha = textures.sidewalk ? 0.72 : 1;
        m.strokeStyle = textures.sidewalk || '#7c8a90';
        m.lineWidth = roadW + Math.max(3, 9 * zoom);
        m.beginPath(); m.moveTo(x1, y1); m.lineTo(x2, y2); m.stroke();
        m.globalAlpha = textures.asphalt ? 0.92 : 1;
        m.strokeStyle = textures.asphalt || '#2a3237';
        m.lineWidth = roadW;
        m.beginPath(); m.moveTo(x1, y1); m.lineTo(x2, y2); m.stroke();
        m.restore();
        if (r.kind === 'avenue') {
          m.strokeStyle = 'rgba(240, 226, 170, 0.35)';
          m.lineWidth = 1;
          m.setLineDash([8, 10]);
          m.beginPath(); m.moveTo(x1, y1); m.lineTo(x2, y2); m.stroke();
          m.setLineDash([]);
        }
      });

      // мосты
      (sc.world.bridges || []).forEach(function (b) {
        m.fillStyle = '#3a444a';
        m.fillRect(px(b.x) - 40 * zoom, py(sc.world.water.top), 80 * zoom, (sc.world.water.bottom - sc.world.water.top) * zoom);
      });

      // Парки занимают целые городские кварталы: прямые края, аллеи и скверы.
      selectVisible(sc.world.parks || [], viewLeft, viewTop, viewRight, viewBottom).forEach(function (p) {
        if (p.shape === 'square' && p.w && p.h) {
          var parkX = px(p.x - p.w / 2), parkY = py(p.y - p.h / 2);
          var parkW = p.w * zoom, parkH = p.h * zoom;
          m.fillStyle = 'rgba(34, 93, 56, 0.82)';
          m.fillRect(parkX, parkY, parkW, parkH);
          if (textures.grass) {
            m.save();
            m.globalAlpha = 0.82;
            m.fillStyle = textures.grass;
            m.fillRect(parkX, parkY, parkW, parkH);
            m.restore();
          }
          m.strokeStyle = 'rgba(151, 207, 135, 0.42)'; m.lineWidth = Math.max(1, zoom);
          m.strokeRect(parkX + 0.5, parkY + 0.5, Math.max(0, parkW - 1), Math.max(0, parkH - 1));
          m.strokeStyle = 'rgba(194, 190, 143, 0.46)'; m.lineWidth = Math.max(1, 3 * zoom);
          m.beginPath(); m.moveTo(parkX + parkW * 0.12, parkY + parkH * 0.5); m.lineTo(parkX + parkW * 0.88, parkY + parkH * 0.5); m.stroke();
          m.beginPath(); m.moveTo(parkX + parkW * 0.5, parkY + parkH * 0.12); m.lineTo(parkX + parkW * 0.5, parkY + parkH * 0.88); m.stroke();
        } else {
          m.fillStyle = 'rgba(60, 110, 70, 0.5)';
          m.beginPath(); m.arc(px(p.x), py(p.y), p.r * zoom, 0, Math.PI * 2); m.fill();
        }
      });

      // Блочный город: кубические крыши с повторяемыми геометрическими текстурами.
      selectVisible(sc.world.buildings || [], viewLeft, viewTop, viewRight, viewBottom).forEach(function (building) {
        var x = px(building.x), y = py(building.y);
        var w = building.w * zoom, h = building.h * zoom;
        var cube = building.form === 'landmark-cube';
        var extra = cube ? Math.max(30, (building.cubeDepth || 80) * zoom) : Math.max(8, 8 * zoom);
        if (x + w + extra < -20 || x - extra > W + 20 || y + h + extra < -20 || y - extra > H + 20) return;
        drawGeometricBuilding(m, building, x, y, w, h, zoom, textures);
      });

      // деревья
      selectVisible(sc.world.trees || [], viewLeft, viewTop, viewRight, viewBottom).forEach(function (t) {
        var x = px(t.x), y = py(t.y);
        if (x < -10 || x > W + 10 || y < -10 || y > H + 10) return;
        var tr = Math.max(2.5, (t.r || 14) * zoom * 1.1);
        m.fillStyle = 'rgba(46, 104, 64, 0.9)';
        m.beginPath(); m.arc(x, y, tr, 0, Math.PI * 2); m.fill();
        m.fillStyle = 'rgba(68, 132, 82, 0.9)';
        m.beginPath(); m.arc(x - tr * 0.35, y - tr * 0.3, tr * 0.62, 0, Math.PI * 2); m.fill();
      });

      // точки интереса: иконки цветом типа
      selectVisible(sc.world.pois || [], viewLeft, viewTop, viewRight, viewBottom).forEach(function (p) {
        var x = px(p.x), y = py(p.y);
        if (x < -20 || x > W + 20 || y < -20 || y > H + 20) return;
        var c = POI_COLORS[p.type] || '#ffd166';
        var near = !!(sc.nearPoi && sc.nearPoi.id === p.id);
        if (isAuthoredMap && !near) return;
        m.fillStyle = hexA(c, near ? 0.4 : 0.2);
        m.beginPath(); m.arc(x, y, near ? 16 : 12, 0, Math.PI * 2); m.fill();
        m.fillStyle = c;
        m.beginPath(); m.arc(x, y, 4, 0, Math.PI * 2); m.fill();
        m.strokeStyle = hexA(c, 0.8);
        m.lineWidth = 1.5;
        m.beginPath(); m.arc(x, y, near ? 16 : 12, 0, Math.PI * 2); m.stroke();
        /* Подпись точки: без неё карта — набор цветных точек, и игрок не
           понимает, где работа, а где банк. Эмодзи рисуем шрифтом системы. */
        var poiIcon = { job: '🛠', food: '🍕', home: '🏠', bank: '🏦', crime: '⚠', business: '💼', gang: '🐀' }[p.type];
        if (poiIcon && (near || zoom > 0.3)) {
          m.font = Math.round(Math.max(9, 15 * zoom)) + 'px system-ui, sans-serif';
          m.textAlign = 'center';
          m.textBaseline = 'middle';
          m.fillText(poiIcon, x, y - (near ? 26 : 21));
          m.textAlign = 'start';
        }
      });
      }

      /* Процедурный трафик: один источник координат для карты и аудио. */
      var traffic = Array.isArray(sc.trafficCars) ? sc.trafficCars : trafficCarsAt(sc.world, sc.simSec || 0);
      traffic.forEach(function (car) {
        var X = px(car.x), Y = py(car.y);
        var carL = Math.max(22 * pixelRatio, 68 * zoom), carW = Math.max(11 * pixelRatio, 36 * zoom);
        if (X < -carL || X > W + carL || Y < -carL || Y > H + carL) return;
        drawTopDownCar(m, { x: X, y: Y, angle: car.angle, color: car.color }, zoom, pixelRatio);
      });
      (sc.parkedCars || []).forEach(function (car) {
        var X = px(car.x), Y = py(car.y);
        if (X < -80 * pixelRatio || X > W + 80 * pixelRatio || Y < -80 * pixelRatio || Y > H + 80 * pixelRatio) return;
        drawTopDownCar(m, { x: X, y: Y, angle: car.angle, color: car.color }, zoom, pixelRatio);
      });
      (sc.police || []).forEach(function (car) {
        var X = px(car.x), Y = py(car.y);
        if (X < -80 * pixelRatio || X > W + 80 * pixelRatio || Y < -80 * pixelRatio || Y > H + 80 * pixelRatio) return;
        drawTopDownCar(m, {
          x: X, y: Y, angle: car.angle, color: car.color,
          police: true, flash: sc.simSec || 0,
        }, zoom, pixelRatio);
      });
      if (sc.vehicle) {
        var ownX = px(sc.vehicle.x), ownY = py(sc.vehicle.y);
        drawTopDownCar(m, {
          x: ownX, y: ownY, angle: sc.vehicle.angle,
          color: sc.vehicle.color,
        }, zoom, pixelRatio);
      }
      if (sc.nearVehicle) {
        var nearX = px(sc.nearVehicle.x), nearY = py(sc.nearVehicle.y);
        m.strokeStyle = 'rgba(255, 209, 102, 0.9)';
        m.lineWidth = Math.max(1.5, 2 * zoom);
        m.beginPath(); m.arc(nearX, nearY, Math.max(20 * pixelRatio, 46 * zoom), 0, Math.PI * 2); m.stroke();
      }

      // Другие крысы: цельный top-down спрайт и имя вместо одинокой точки.
      (sc.remotes || []).forEach(function (r) {
        var x = px(r.x), y = py(r.y);
        if (x < -40 || x > W + 40 || y < -40 || y > H + 40) return;
        drawTopDownRat(m, x, y, zoom * 0.88, r, false, pixelRatio);
      });

      // Пешком — крыса; в машине — отдельный спрайт кузова.
      if (sc.player && !sc.vehicle) {
        drawTopDownRat(m, px(sc.player.x), py(sc.player.y), zoom, sc.player, true, pixelRatio);
      }

      /* Подпись района карты и ближайшей точки интереса; розыск и скорость
         выводятся отдельным доступным HUD-элементом поверх canvas. */
      m.fillStyle = 'rgba(255, 255, 255, 0.48)';
      m.font = '600 11px system-ui, sans-serif';
      m.fillText(artwork ? 'GTR · Anywhere City' : 'GTR · карта сверху', 10, 18);
      if (sc.nearPoi && sc.nearPoi.name) {
        m.fillStyle = 'rgba(255, 209, 102, 0.92)';
        m.font = '700 12px system-ui, sans-serif';
        m.fillText('Рядом: ' + String(sc.nearPoi.name).slice(0, 24), 10, 36);
      }
    }

    ensureTopDownTextures();

    return {
      state: st,
      resize: resize,
      render: render,
      renderTopDown: renderTopDown,
      trafficCars: trafficCarsAt,
      isMapBlocked: isMapBlocked,
      textureStatus: topDownTextureStatus,
      gameplayMapStatus: gameplayMapStatus,
      renderMinimap: renderMinimap,
      toScreen: toScreen,
      depthScale: depthScale,
      setTime: function (t) { st.time = t; },
      setCam: function (x, y) { st.camX = x; st.camY = y; },
    };
  }

  root.RatCityRender = { create: create, hexA: hexA, mix: mix };
})(typeof window !== 'undefined' ? window : globalThis);
