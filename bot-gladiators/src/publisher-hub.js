/* Единый Пульт публикации «ГЛАДИАТОРЫ: ЖЕЛЕЗО И РАЗУМ 3D»:
   - Сборка готовых автономных ZIP-архивов (PKZIP + CRC32 без внешних библиотек) для Яндекс Игр и мировых порталов
   - Генерация всех 7 обязательных PNG-обложек и скриншотов в точных пикселях модерации
   - Копирование готовых анкет RU/EN в 1 клик */
(function (global) {
  'use strict';

  var CHECK_KEY = 'botGladiators.publishChecks.v1';

  var crcTable = (function () {
    var table = new Uint32Array(256);
    for (var n = 0; n < 256; n++) {
      var c = n;
      for (var k = 0; k < 8; k++) c = (c & 1) ? (0xEDB88320 ^ (c >>> 1)) : (c >>> 1);
      table[n] = c >>> 0;
    }
    return table;
  })();

  function crc32(bytes) {
    var crc = 0xFFFFFFFF;
    for (var i = 0; i < bytes.length; i++) crc = crcTable[(crc ^ bytes[i]) & 0xFF] ^ (crc >>> 8);
    return (crc ^ 0xFFFFFFFF) >>> 0;
  }

  function buildZipBlob(files) {
    var enc = new TextEncoder();
    var localParts = [];
    var centralParts = [];
    var offset = 0;

    for (var i = 0; i < files.length; i++) {
      var nameBytes = enc.encode(files[i].name);
      var dataBytes = files[i].bytes instanceof Uint8Array ? files[i].bytes : enc.encode(String(files[i].content || ''));
      var sum = crc32(dataBytes);
      var size = dataBytes.length;

      var lfh = new Uint8Array(30 + nameBytes.length);
      var ldv = new DataView(lfh.buffer);
      ldv.setUint32(0, 0x04034b50, true);
      ldv.setUint16(4, 20, true);
      ldv.setUint16(6, 0x0800, true);
      ldv.setUint16(8, 0, true);
      ldv.setUint16(10, 0x6000, true);
      ldv.setUint16(12, 0x597D, true);
      ldv.setUint32(14, sum, true);
      ldv.setUint32(18, size, true);
      ldv.setUint32(22, size, true);
      ldv.setUint16(26, nameBytes.length, true);
      ldv.setUint16(28, 0, true);
      lfh.set(nameBytes, 30);
      localParts.push(lfh, dataBytes);

      var cdh = new Uint8Array(46 + nameBytes.length);
      var cdv = new DataView(cdh.buffer);
      cdv.setUint32(0, 0x02014b50, true);
      cdv.setUint16(4, 20, true);
      cdv.setUint16(6, 20, true);
      cdv.setUint16(8, 0x0800, true);
      cdv.setUint16(10, 0, true);
      cdv.setUint16(12, 0x6000, true);
      cdv.setUint16(14, 0x597D, true);
      cdv.setUint32(16, sum, true);
      cdv.setUint32(20, size, true);
      cdv.setUint32(24, size, true);
      cdv.setUint16(28, nameBytes.length, true);
      cdv.setUint32(42, offset, true);
      cdh.set(nameBytes, 46);
      centralParts.push(cdh);
      offset += lfh.length + size;
    }

    var centralSize = 0;
    for (var c = 0; c < centralParts.length; c++) centralSize += centralParts[c].length;

    var eocd = new Uint8Array(22);
    var edv = new DataView(eocd.buffer);
    edv.setUint32(0, 0x06054b50, true);
    edv.setUint16(8, files.length, true);
    edv.setUint16(10, files.length, true);
    edv.setUint32(12, centralSize, true);
    edv.setUint32(16, offset, true);

    return new Blob(localParts.concat(centralParts, [eocd]), { type: 'application/zip' });
  }

  function triggerDownload(blob, filename) {
    var url = URL.createObjectURL(blob);
    var a = document.createElement('a');
    a.href = url;
    a.download = filename;
    document.body.appendChild(a);
    a.click();
    document.body.removeChild(a);
    setTimeout(function () { URL.revokeObjectURL(url); }, 1500);
  }

  function escapeCloseScript(code) {
    var closeTag = '</' + 'script>';
    var safeTag = '<\\/' + 'script>';
    return String(code || '').split(closeTag).join(safeTag);
  }

  function fetchText(path) {
    return fetch(path, { cache: 'no-store' }).then(function (r) {
      if (!r.ok) throw new Error('Ошибка чтения ' + path);
      return r.text();
    });
  }

  function assembleStandalone(mode) {
    return Promise.all([
      fetchText('./index.html'),
      fetchText('../shared/tokens.css'),
      fetchText('./style.css'),
      fetchText('../ratcore/ratcore.bundle.js'),
      fetchText('./src/i18n.js'),
      fetchText('./src/platform-sdk.js'),
      fetchText('./src/parts.js'),
      fetchText('./src/brain.js'),
      fetchText('./src/arena-sim.js'),
      fetchText('./src/rope-board-ui.js'),
      fetchText('./src/stage3d.bundle.js'),
      fetchText('./src/main.js'),
      fetchText('./cover.svg')
    ]).then(function (arr) {
      var html = arr[0];
      var tokensCss = arr[1];
      var appCss = arr[2].replace(/@import\s+url\([^)]+\)\s*;?/g, '');
      var ratcoreJs = arr[3];
      var i18nJs = arr[4];
      var sdkJs = arr[5];
      var partsJs = arr[6];
      var brainJs = arr[7];
      var arenaJs = arr[8];
      var ropeUiJs = arr[9];
      var stage3dJs = arr[10];
      var mainJs = arr[11];
      var coverSvg = arr[12];

      var oSc = '<' + 'script>';
      var cSc = '</' + 'script>';

      var yandexHead = mode === 'yandex'
        ? ('<' + 'script src="/sdk.js" onerror="void 0">' + cSc + '\n' +
           oSc + 'window.__BG_FORCE_PORTAL__ = "yandex";' + cSc + '\n')
        : (mode === 'portals' ? (oSc + 'window.__BG_FORCE_PORTAL__ = "portal";' + cSc + '\n') : '');

      var inlineBridge =
        'window.GamesEngine = {\n' +
        '  ready: function () { return Promise.resolve(window.RatCore); },\n' +
        '  rng: function (s) { return window.RatCore.createRng(s === undefined ? 2026 : s); },\n' +
        '  clock: function (o) { return window.RatCore.createClock(o || {}); },\n' +
        '  badge: function () { return "RatCore v1.0.0"; }\n' +
        '};\n';

      html = html.replace(/<link\s+rel="stylesheet"\s+href="style\.css(?:\?[^\"]*)?"\s*\/?>/i, '<style>\n' + tokensCss + '\n' + appCss + '\n</style>\n' + yandexHead);
      html = html
        .replace(/<script\s+src="\.\.\/ratcore\/ratcore\.bundle\.js(?:\?[^\"]*)?"><\/script>/g, '')
        .replace(/<script\s+src="\.\.\/shared\/engine\.js(?:\?[^\"]*)?"><\/script>/g, '')
        .replace(/<script\s+src="src\/i18n\.js(?:\?[^\"]*)?"><\/script>/g, '')
        .replace(/<script\s+src="src\/platform-sdk\.js(?:\?[^\"]*)?"><\/script>/g, '')
        .replace(/<script\s+src="src\/parts\.js(?:\?[^\"]*)?"><\/script>/g, '')
        .replace(/<script\s+src="src\/brain\.js(?:\?[^\"]*)?"><\/script>/g, '')
        .replace(/<script\s+src="src\/arena-sim\.js(?:\?[^\"]*)?"><\/script>/g, '')
        .replace(/<script\s+src="src\/rope-board-ui\.js(?:\?[^\"]*)?"><\/script>/g, '')
        .replace(/<script\s+src="src\/stage3d\.bundle\.js(?:\?[^\"]*)?"><\/script>/g, '')
        .replace(/<script\s+src="src\/main\.js(?:\?[^\"]*)?"><\/script>/g, '')
        .replace(/<script\s+src="\.\.\/shared\/engine-bootstrap\.js(?:\?[^\"]*)?"\s+defer><\/script>/g, '');

      if (mode === 'yandex' || mode === 'portals') {
        html = html.replace(/data-hide-in-portal/g, 'data-hide-in-portal hidden');
      }

      var scriptsJoined = [ratcoreJs, inlineBridge, i18nJs, sdkJs, partsJs, brainJs, arenaJs, ropeUiJs, stage3dJs, mainJs]
        .map(function (code) { return oSc + '\n' + escapeCloseScript(code) + '\n' + cSc; })
        .join('\n');

      html = html.replace('</body>', scriptsJoined + '\n</body>');
      return { html: html, coverSvg: coverSvg };
    });
  }

  // Генератор промо-обложек точных размеров (PNG) с 3D-гладиаторами, пилами и рельсотроном
  function drawGladiatorArtwork(ctx, w, h, o) {
    var opts = o || {};
    var bg = ctx.createRadialGradient(w * 0.5, h * 0.45, w * 0.05, w * 0.5, h * 0.5, Math.max(w, h) * 0.75);
    bg.addColorStop(0, '#1e293b');
    bg.addColorStop(0.6, '#0b1120');
    bg.addColorStop(1, '#04070f');
    ctx.fillStyle = bg;
    ctx.fillRect(0, 0, w, h);

    var cx = w * 0.52;
    var cy = h * 0.68;
    var sc = Math.min(w, h) / 520;

    // Кольцо раскалённой арены
    ctx.fillStyle = '#111827';
    ctx.strokeStyle = '#f59e0b';
    ctx.lineWidth = 5 * sc;
    ctx.beginPath();
    ctx.ellipse(cx, cy, 225 * sc, 66 * sc, 0, 0, Math.PI * 2);
    ctx.fill();
    ctx.stroke();

    // Синий робот-гладиатор (Гусеницы + Циркулярная пила + Рельсотрон)
    var bx = cx - 95 * sc, by = cy - 16 * sc;
    ctx.fillStyle = '#0284c7';
    ctx.strokeStyle = '#7dd3fc';
    ctx.lineWidth = 3 * sc;
    ctx.fillRect(bx - 52 * sc, by - 36 * sc, 104 * sc, 42 * sc);
    ctx.strokeRect(bx - 52 * sc, by - 36 * sc, 104 * sc, 42 * sc);

    ctx.fillStyle = '#0f172a';
    ctx.fillRect(bx - 62 * sc, by - 4 * sc, 124 * sc, 24 * sc);

    // Плазмо-пила спереди
    ctx.strokeStyle = '#38bdf8';
    ctx.lineWidth = 4.5 * sc;
    ctx.beginPath();
    ctx.arc(bx + 76 * sc, by - 6 * sc, 25 * sc, 0, Math.PI * 2);
    ctx.stroke();

    // Красный робот-соперник справа
    var rx = cx + 102 * sc, ry = cy - 18 * sc;
    ctx.fillStyle = '#b91c1c';
    ctx.strokeStyle = '#fca5a5';
    ctx.lineWidth = 3 * sc;
    ctx.fillRect(rx - 50 * sc, ry - 40 * sc, 100 * sc, 46 * sc);
    ctx.strokeRect(rx - 50 * sc, ry - 40 * sc, 100 * sc, 46 * sc);

    // Луч рельсотрона и искры удара!
    ctx.strokeStyle = '#38bdf8';
    ctx.lineWidth = 8 * sc;
    ctx.beginPath();
    ctx.moveTo(bx + 20 * sc, by - 44 * sc);
    ctx.lineTo(rx - 20 * sc, ry - 26 * sc);
    ctx.stroke();

    ctx.strokeStyle = '#fde047';
    ctx.lineWidth = 3.5 * sc;
    ctx.beginPath();
    ctx.moveTo(cx, cy - 26 * sc); ctx.lineTo(cx - 28 * sc, cy - 68 * sc);
    ctx.moveTo(cx, cy - 26 * sc); ctx.lineTo(cx + 32 * sc, cy - 62 * sc);
    ctx.moveTo(cx, cy - 26 * sc); ctx.lineTo(cx + 18 * sc, cy + 12 * sc);
    ctx.stroke();

    if (opts.hud) {
      ctx.fillStyle = 'rgba(9, 15, 29, 0.88)';
      ctx.fillRect(24, 22, Math.min(w - 48, 620), 54);
      ctx.strokeStyle = '#38bdf8';
      ctx.lineWidth = 2;
      ctx.strokeRect(24, 22, Math.min(w - 48, 620), 54);
      ctx.fillStyle = '#fde047';
      ctx.font = '800 22px system-ui, sans-serif';
      ctx.fillText(opts.hudText, 42, 56);
    }

    if (opts.title) {
      ctx.fillStyle = 'rgba(7, 12, 24, 0.86)';
      ctx.fillRect(26 * sc, 24 * sc, Math.min(w - 52 * sc, 450 * sc), 124 * sc);
      ctx.strokeStyle = '#f59e0b';
      ctx.lineWidth = 2.5 * sc;
      ctx.strokeRect(26 * sc, 24 * sc, Math.min(w - 52 * sc, 450 * sc), 124 * sc);

      ctx.fillStyle = '#38bdf8';
      ctx.font = '800 ' + Math.round(14 * sc) + 'px system-ui, sans-serif';
      ctx.fillText(opts.kicker, 42 * sc, 54 * sc);

      ctx.fillStyle = '#ffffff';
      ctx.font = '900 ' + Math.round(35 * sc) + 'px system-ui, sans-serif';
      ctx.fillText(opts.title, 42 * sc, 98 * sc);

      ctx.fillStyle = '#fde047';
      ctx.font = '700 ' + Math.round(16 * sc) + 'px system-ui, sans-serif';
      ctx.fillText(opts.sub, 42 * sc, 130 * sc);
    }
  }

  var PROMOS = {
    icon512: { w: 512, h: 512, file: 'icon-512x512-no-text.png', opts: {} },
    yaRu:    { w: 800, h: 470, file: 'cover-yandex-800x470-ru.png', opts: { kicker: '3D РОБОТЫ · АЛГОРИТМЫ · НЕЙРОСЕТЬ', title: 'ГЛАДИАТОРЫ 3D', sub: 'Собери робота · Свяжи верёвочки · Обучи ИИ' } },
    yaEn:    { w: 800, h: 470, file: 'cover-portal-800x470-en.png', opts: { kicker: '3D ROBOT BUILDER · ROPE LOGIC · AI', title: 'BOT GLADIATORS', sub: 'Build Mechs · Wire Logic · Train Neural AI' } },
    itch:    { w: 630, h: 500, file: 'cover-itch-630x500.png',      opts: { kicker: 'RATCORE 3D · NEURAL ARENA', title: 'BOT GLADIATORS', sub: 'Manual + Rope Cards + Self-Learning AI' } },
    shot1:   { w: 1920, h: 1080, file: 'screenshot-1-1920x1080.png', opts: { hud: true, hudText: '⚔️ ЛИГА 3 · СБРОС В ЯМУ!   ·   🧵 КРАЙ < 3.6м ──► РЫВОК' } },
    shot2:   { w: 1920, h: 1080, file: 'screenshot-2-1920x1080.png', opts: { hud: true, hudText: '🧠 ИИ ПОКОЛЕНИЕ 24 (WINRATE 91%)   ·   БОСС: АРХИТЕКТОР ОМЕГА' } },
    shotMob: { w: 1080, h: 1920, file: 'screenshot-mobile-1080x1920.png', opts: { hud: true, hudText: '⚔️ ГЛАДИАТОРЫ 3D · ИИ 91%' } }
  };

  function dlPromo(key) {
    var p = PROMOS[key];
    if (!p) return;
    var c = document.createElement('canvas');
    c.width = p.w; c.height = p.h;
    drawGladiatorArtwork(c.getContext('2d'), p.w, p.h, p.opts);
    c.toBlob(function (b) { if (b) triggerDownload(b, p.file); }, 'image/png');
  }

  function setStatus(txt, ok) {
    var el = document.getElementById('hub-status');
    if (el) {
      el.textContent = txt;
      el.style.color = ok === false ? '#f87171' : '#34d399';
    }
  }

  function boot() {
    if (typeof document === 'undefined') return;

    document.getElementById('dl-ya-zip').addEventListener('click', function () {
      setStatus('⏳ Собираю bot-gladiators-yandex-games.zip…', true);
      assembleStandalone('yandex').then(function (res) {
        var zip = buildZipBlob([{ name: 'index.html', content: res.html }, { name: 'cover.svg', content: res.coverSvg }]);
        triggerDownload(zip, 'bot-gladiators-yandex-games.zip');
        setStatus('✅ Скачан bot-gladiators-yandex-games.zip (' + Math.round(zip.size / 1024) + ' КБ) — готов для Консоли Яндекс Игр!', true);
      }).catch(function (e) { setStatus(e.message, false); });
    });

    document.getElementById('dl-portal-zip').addEventListener('click', function () {
      setStatus('⏳ Собираю bot-gladiators-web-portals.zip…', true);
      assembleStandalone('portals').then(function (res) {
        var zip = buildZipBlob([{ name: 'index.html', content: res.html }, { name: 'cover.svg', content: res.coverSvg }]);
        triggerDownload(zip, 'bot-gladiators-web-portals.zip');
        setStatus('✅ Скачан bot-gladiators-web-portals.zip (' + Math.round(zip.size / 1024) + ' КБ) — готов для itch.io, CrazyGames, VK Play и Y8!', true);
      }).catch(function (e) { setStatus(e.message, false); });
    });

    document.getElementById('dl-one-html').addEventListener('click', function () {
      assembleStandalone('standalone').then(function (res) {
        triggerDownload(new Blob([res.html], { type: 'text/html;charset=utf-8' }), 'bot-gladiators-standalone.html');
        setStatus('✅ Скачан единый файл bot-gladiators-standalone.html — можно кидать прямо в Telegram!', true);
      }).catch(function (e) { setStatus(e.message, false); });
    });

    document.getElementById('dl-all-png').addEventListener('click', function () {
      Object.keys(PROMOS).forEach(function (k, i) { setTimeout(function () { dlPromo(k); }, i * 240); });
      setStatus('✅ Скачиваю все 7 иконок, обложек и скриншотов подряд!', true);
    });

    var pBtns = document.querySelectorAll('[data-promo]');
    for (var i = 0; i < pBtns.length; i++) {
      (function (b) {
        b.addEventListener('click', function () { dlPromo(b.getAttribute('data-promo')); });
      })(pBtns[i]);
    }

    var cBtns = document.querySelectorAll('[data-copy]');
    for (var c = 0; c < cBtns.length; c++) {
      (function (btn) {
        btn.addEventListener('click', function () {
          var el = document.getElementById(btn.getAttribute('data-copy'));
          if (!el) return;
          var orig = btn.textContent;
          navigator.clipboard.writeText(el.value).then(function () {
            btn.textContent = '✓ Скопировано';
            setTimeout(function () { btn.textContent = orig; }, 1400);
          });
        });
      })(cBtns[c]);
    }

    var saved = {};
    try { saved = JSON.parse(localStorage.getItem(CHECK_KEY) || '{}') || {}; } catch (e) { saved = {}; }
    var chks = document.querySelectorAll('input[data-step]');
    for (var k = 0; k < chks.length; k++) {
      (function (box) {
        var id = box.getAttribute('data-step');
        box.checked = Boolean(saved[id]);
        box.addEventListener('change', function () {
          saved[id] = box.checked;
          try { localStorage.setItem(CHECK_KEY, JSON.stringify(saved)); } catch (e) { void e; }
        });
      })(chks[k]);
    }
  }

  if (typeof document !== 'undefined') {
    if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', boot);
    else boot();
  }
})(typeof window !== 'undefined' ? window : globalThis);
