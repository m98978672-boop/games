/* ============================================================
   GTR — рендерер «город сбоку» (src/renderer2d.js)
   ------------------------------------------------------------
   Мир 16 000 × 16 000 остаётся тем же (сиды, POI, сеть не
   меняются), но камера смотрит СБОКУ, как в уличном боевике:

     экран X = (мир X − камера X) · HS
     экран Y = земля + (мир Y − камера Y) · DS

   HS — горизонтальный масштаб, DS — «сжатие» глубины: кварталы
   уходят вглубь вверх и становятся меньше. Именно из-за DS
   сцена читается как улица, а не как вид сверху.

   Порядок отрисовки: небо → дальний город → земля → дома/крысы
   по глубине (кто дальше, тот выше и рисуется раньше) → погода.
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
      var m = mini.getContext('2d');
      var size = mini.width;
      var scale = size / sc.world.size;
      m.clearRect(0, 0, size, size);
      m.fillStyle = '#08131a';
      m.fillRect(0, 0, size, size);
      (sc.world.districts || []).forEach(function (d) {
        m.fillStyle = hexA(d.accent, 0.14);
        m.beginPath();
        m.arc(d.x * size, d.y * size, d.r * size, 0, Math.PI * 2);
        m.fill();
      });
      m.fillStyle = 'rgba(20, 70, 110, 0.9)';
      m.fillRect(0, sc.world.water.top * scale, size, (sc.world.water.bottom - sc.world.water.top) * scale);
      m.strokeStyle = 'rgba(200, 220, 210, 0.16)';
      m.lineWidth = 1;
      (sc.world.roads || []).forEach(function (r) {
        m.beginPath(); m.moveTo(r.x1 * scale, r.y1 * scale); m.lineTo(r.x2 * scale, r.y2 * scale); m.stroke();
      });
      (sc.world.pois || []).forEach(function (p) {
        m.fillStyle = POI_COLORS[p.type] || '#fff';
        m.fillRect(p.x * scale - 2, p.y * scale - 2, 4, 4);
      });
      (sc.remotes || []).forEach(function (r) {
        m.fillStyle = '#45e0c8';
        m.beginPath(); m.arc(r.x * scale, r.y * scale, 3, 0, Math.PI * 2); m.fill();
      });
      if (sc.player) {
        var px = sc.player.x * scale, py = sc.player.y * scale;
        m.fillStyle = '#ffd166';
        m.beginPath(); m.arc(px, py, 5, 0, Math.PI * 2); m.fill();
        m.strokeStyle = 'rgba(255, 209, 102, 0.5)';
        m.lineWidth = 2;
        m.beginPath(); m.arc(px, py, 10, 0, Math.PI * 2); m.stroke();
      }
    }

    /* ---------------------------------------------------------------- вид сверху
       Полноценный режим карты: город сверху, своим масштабом и прокруткой.
       Камера следует за крысой, но видно гораздо больше, чем на мини-карте:
       кварталы, крыши с кондиционерами, дороги с осевой, машины, деревья,
       другие крысы. Управление то же — идёт по тем же координатам мира. */
    function renderTopDown(sc, canvas, opts) {
      if (!canvas || !sc.world) return;
      var m = canvas.getContext('2d');
      var o = opts || {};
      var W = canvas.width, H = canvas.height;
      /* Масштаб вида сверху. Первый вариант (0.42 px/м на device-px)
         показывал 1400 м — кварталы читались пустыми плитами. Теперь
         видно ~600 м: дома, дороги и крысы различимы. */
      var zoom = o.zoom || (W / 620);
      var size = sc.world.size;
      var camX = o.camX != null ? o.camX : (sc.player ? sc.player.x : size / 2);
      var camY = o.camY != null ? o.camY : (sc.player ? sc.player.y : size / 2);

      function px(x) { return (x - camX) * zoom + W / 2; }
      function py(y) { return (y - camY) * zoom + H / 2; }

      // асфальт с лёгкой зернистостью — тёмная плита читается как земля
      // асфальт — это и есть улицы: тёмная подложка, кварталы светлее
      m.fillStyle = '#1f272b';
      m.fillRect(0, 0, W, H);

      // кварталы: подложка под дома — сразу читается сетка города
      var blockStep = size / 13;
      var gx0 = Math.floor((camX - W / 2 / zoom) / blockStep) - 1;
      var gx1 = Math.ceil((camX + W / 2 / zoom) / blockStep) + 1;
      var gy0 = Math.floor((camY - H / 2 / zoom) / blockStep) - 1;
      var gy1 = Math.ceil((camY + H / 2 / zoom) / blockStep) + 1;
      for (var gx = gx0; gx <= gx1; gx++) {
        for (var gy = gy0; gy <= gy1; gy++) {
          var bx = gx * blockStep + 60, by = gy * blockStep + 60;
          var bw2 = (blockStep - 120) * zoom, bh2 = (blockStep - 120) * zoom;
          var X0 = px(bx), Y0 = py(by);
          m.fillStyle = '#46525a';
          m.fillRect(X0, Y0, bw2, bh2);
          // тротуарная кромка квартала — сетка читается как улицы, а не пустота
          m.strokeStyle = 'rgba(190, 205, 205, 0.10)';
          m.lineWidth = 1;
          m.strokeRect(X0 + 0.5, Y0 + 0.5, bw2 - 1, bh2 - 1);
        }
      }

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
      (sc.world.roads || []).forEach(function (r) {
        var x1 = px(r.x1), y1 = py(r.y1), x2 = px(r.x2), y2 = py(r.y2);
        var roadW = Math.max(3, r.width * zoom);
        // тротуары
        m.strokeStyle = '#7c8a90';
        m.lineWidth = roadW + Math.max(3, 9 * zoom);
        m.beginPath(); m.moveTo(x1, y1); m.lineTo(x2, y2); m.stroke();
        // полотно
        m.strokeStyle = '#2a3237';
        m.lineWidth = roadW;
        m.lineCap = 'butt';
        m.beginPath(); m.moveTo(x1, y1); m.lineTo(x2, y2); m.stroke();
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

      // парки
      (sc.world.parks || []).forEach(function (p) {
        m.fillStyle = 'rgba(60, 110, 70, 0.5)';
        m.beginPath(); m.arc(px(p.x), py(p.y), p.r * zoom, 0, Math.PI * 2); m.fill();
      });

      // дома: крыша + тень + кондиционеры
      (sc.world.buildings || []).forEach(function (b) {
        var x = px(b.x), y = py(b.y), w = b.w * zoom, h = b.h * zoom;
        if (x + w < -20 || x > W + 20 || y + h < -20 || y > H + 20) return;
        m.fillStyle = 'rgba(0, 0, 0, 0.28)';
        m.fillRect(x + 3 * zoom, y + 3 * zoom, w, h);
        var tone = ['#8a8f86', '#9a9c90', '#7d857f', '#a5a89a'][Math.abs(Math.round(b.x + b.y)) % 4];
        var roof = m.createLinearGradient(x, y, x + w, y + h);
        roof.addColorStop(0, tone);
        roof.addColorStop(1, mix(tone, '#1e2a30', 0.45));
        m.fillStyle = roof;
        m.fillRect(x, y, w, h);
        // скат крыши: диагональ по светлой кромке
        m.strokeStyle = 'rgba(255, 255, 255, 0.12)';
        m.lineWidth = Math.max(1, 2 * zoom);
        m.beginPath();
        m.moveTo(x + 2, y + h * 0.5);
        m.lineTo(x + w * 0.5, y + 2);
        m.stroke();
        m.strokeStyle = 'rgba(0, 0, 0, 0.35)';
        m.lineWidth = 1;
        m.strokeRect(x + 0.5, y + 0.5, w - 1, h - 1);
        // кондиционеры на крыше — признак жилого дома
        if (w > 8 && h > 8) {
          m.fillStyle = 'rgba(200, 210, 210, 0.22)';
          var step = Math.max(14, 34 * zoom);
          for (var ax = x + step * 0.5; ax < x + w - 4; ax += step) {
            m.fillRect(ax, y + h * 0.3, Math.max(2, 5 * zoom), Math.max(2, 5 * zoom));
          }
        }
        /* Пристройки: во дворе у каждого дома — склад или гараж. Один
           дом на квартал выглядел одинокой плитой; два-три объёма дают
           «город», а не набор коробок. */
        var rnd = CORE.rng(Math.round(b.x * 7 + b.y * 13));
        var annexes = rnd.next() > 0.35 ? 1 : 2;
        for (var an = 0; an < annexes; an++) {
          var aw = (0.22 + rnd.next() * 0.22) * w;
          var ah = (0.22 + rnd.next() * 0.26) * h;
          var side = rnd.next() > 0.5;
          var ax2 = side ? x + w + Math.max(1, 3 * zoom) : x - aw - Math.max(1, 3 * zoom);
          var ay2 = y + (0.2 + rnd.next() * 0.55) * (h - ah);
          if (ax2 + aw < x - w || ax2 > x + w * 2) { /* не улетаем далеко */ }
          m.fillStyle = 'rgba(0, 0, 0, 0.2)';
          m.fillRect(ax2 + 2 * zoom, ay2 + 2 * zoom, aw, ah);
          m.fillStyle = mix(tone, '#2a3438', 0.35);
          m.fillRect(ax2, ay2, aw, ah);
          m.strokeStyle = 'rgba(0, 0, 0, 0.3)';
          m.lineWidth = 1;
          m.strokeRect(ax2 + 0.5, ay2 + 0.5, aw - 1, ah - 1);
        }
        // номер дома у входа
        if (w > 40 && h > 40) {
          m.fillStyle = 'rgba(255, 209, 102, 0.7)';
          m.font = '700 ' + Math.max(8, Math.round(9 * zoom * 2)) + 'px system-ui, sans-serif';
          m.fillText(String(Math.abs(Math.round(b.x / 10)) % 900 + 1), x + 4, y + h - 5);
        }
      });

      // деревья
      (sc.world.trees || []).forEach(function (t) {
        var x = px(t.x), y = py(t.y);
        if (x < -10 || x > W + 10 || y < -10 || y > H + 10) return;
        var tr = Math.max(2.5, (t.r || 14) * zoom * 1.1);
        m.fillStyle = 'rgba(46, 104, 64, 0.9)';
        m.beginPath(); m.arc(x, y, tr, 0, Math.PI * 2); m.fill();
        m.fillStyle = 'rgba(68, 132, 82, 0.9)';
        m.beginPath(); m.arc(x - tr * 0.35, y - tr * 0.3, tr * 0.62, 0, Math.PI * 2); m.fill();
      });

      // точки интереса: иконки цветом типа
      (sc.world.pois || []).forEach(function (p) {
        var x = px(p.x), y = py(p.y);
        if (x < -20 || x > W + 20 || y < -20 || y > H + 20) return;
        var c = POI_COLORS[p.type] || '#ffd166';
        var near = !!(sc.nearPoi && sc.nearPoi.id === p.id);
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

      /* Машины на проспектах и пешеходы на тротуарах. Без них город
         сверху выглядит пустой схемой. Всё считается от времени и
         координаты дороги — состояние не хранится, жизнь бесплатна. */
      var t = sc.simSec || 0;
      (sc.world.roads || []).forEach(function (road, ri) {
        if (road.kind !== 'avenue') return;
        var carsOnRoad = 5;
        for (var c = 0; c < carsOnRoad; c++) {
          var speed = 26 + (ri % 3) * 9;
          var dir = (ri + c) % 2 ? 1 : -1;
          var len = Math.hypot(road.x2 - road.x1, road.y2 - road.y1);
          var travel = ((t * speed + c * 137 + ri * 311) % len + len) % len;
          var u = dir > 0 ? travel / len : 1 - travel / len;
          var cx2 = road.x1 + (road.x2 - road.x1) * u;
          var cy2 = road.y1 + (road.y2 - road.y1) * u;
          // сдвиг в полосу: вправо от направления движения
          var nx = -(road.y2 - road.y1) / (len || 1);
          var ny = (road.x2 - road.x1) / (len || 1);
          cx2 += nx * 14 * dir; cy2 += ny * 14 * dir;
          var X = px(cx2), Y = py(cy2);
          if (X < -20 || X > W + 20 || Y < -20 || Y > H + 20) continue;
          var carCol = ['#c95b5b', '#5b8ec9', '#c9b25b', '#d8dce0', '#6b6f78'][(ri + c) % 5];
          var cw = Math.max(5, 34 * zoom), chh = Math.max(4, 16 * zoom);
          var vertical = Math.abs(road.x2 - road.x1) < 1;
          m.save();
          m.translate(X, Y);
          if (!vertical) m.rotate(Math.PI / 2);
          m.fillStyle = carCol;
          m.strokeStyle = 'rgba(10, 16, 20, 0.55)';
          m.lineWidth = Math.max(1, 1.5 * zoom);
          m.beginPath();
          var rr = 2 * zoom;
          m.moveTo(-cw / 2 + rr, -chh / 2);
          m.lineTo(cw / 2 - rr, -chh / 2);
          m.quadraticCurveTo(cw / 2, -chh / 2, cw / 2, -chh / 2 + rr);
          m.lineTo(cw / 2, chh / 2 - rr);
          m.quadraticCurveTo(cw / 2, chh / 2, cw / 2 - rr, chh / 2);
          m.lineTo(-cw / 2 + rr, chh / 2);
          m.quadraticCurveTo(-cw / 2, chh / 2, -cw / 2, chh / 2 - rr);
          m.lineTo(-cw / 2, -chh / 2 + rr);
          m.quadraticCurveTo(-cw / 2, -chh / 2, -cw / 2 + rr, -chh / 2);
          m.fill();
          m.stroke();
          // фары-точки
          m.fillStyle = 'rgba(255, 240, 190, 0.85)';
          m.fillRect(cw / 2 - 1.5, -chh / 2 + 1, 1.5, 1.5);
          m.fillRect(cw / 2 - 1.5, chh / 2 - 2.5, 1.5, 1.5);
          m.restore();
        }
      });

      // чужие крысы
      (sc.remotes || []).forEach(function (r) {
        var x = px(r.x), y = py(r.y);
        m.fillStyle = '#45e0c8';
        m.beginPath(); m.arc(x, y, 4, 0, Math.PI * 2); m.fill();
        m.strokeStyle = 'rgba(69, 224, 200, 0.5)';
        m.lineWidth = 1;
        m.beginPath(); m.arc(x, y, 7, 0, Math.PI * 2); m.stroke();
      });

      // своя крыса: светящаяся точка с направлением
      if (sc.player) {
        var x = px(sc.player.x), y = py(sc.player.y);
        var g = m.createRadialGradient(x, y, 0, x, y, 26);
        g.addColorStop(0, 'rgba(255, 209, 102, 0.55)');
        g.addColorStop(1, 'rgba(255, 209, 102, 0)');
        m.fillStyle = g;
        m.beginPath(); m.arc(x, y, 26, 0, Math.PI * 2); m.fill();
        m.fillStyle = '#ffd166';
        m.beginPath(); m.arc(x, y, 5, 0, Math.PI * 2); m.fill();
        m.strokeStyle = 'rgba(255, 233, 179, 0.9)';
        m.lineWidth = 2;
        m.beginPath(); m.arc(x, y, 9, 0, Math.PI * 2); m.stroke();
        // морда — куда смотрит крыса
        var fx = (sc.player.facing === -1 ? -1 : 1) * 11;
        m.fillStyle = '#fff6dc';
        m.beginPath(); m.moveTo(x + fx, y); m.lineTo(x + fx * 0.45, y - 4); m.lineTo(x + fx * 0.45, y + 4); m.closePath(); m.fill();
      }

      /* Верхняя строка кадра: масштаб и — если стоим у двери — что это
         за дверь. В виде сверху у игрока нет подписей вокруг POI, и
         единственная зацепка «куда идти» — вот эта строка. */
      m.fillStyle = 'rgba(255, 255, 255, 0.35)';
      m.font = '600 11px system-ui, sans-serif';
      m.fillText('Вид сверху · ' + Math.round(1 / zoom) + ' м/px', 10, 18);
      if (sc.nearPoi && sc.nearPoi.name) {
        m.fillStyle = 'rgba(255, 209, 102, 0.92)';
        m.font = '700 12px system-ui, sans-serif';
        m.fillText('Рядом: ' + String(sc.nearPoi.name).slice(0, 24), 10, 36);
      }
    }

    return {
      state: st,
      resize: resize,
      render: render,
      renderTopDown: renderTopDown,
      renderMinimap: renderMinimap,
      toScreen: toScreen,
      depthScale: depthScale,
      setTime: function (t) { st.time = t; },
      setCam: function (x, y) { st.camX = x; st.camY = y; },
    };
  }

  root.RatCityRender = { create: create, hexA: hexA, mix: mix };
})(typeof window !== 'undefined' ? window : globalThis);
