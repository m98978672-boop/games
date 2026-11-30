/* Интерактивный холст «Таблички на верёвочках»:
   - Перетаскивание табличек мышью и пальцем (выше на доске = выше приоритет срабатывания!)
   - Протягивание физических провисающих верёвочек между разъёмами (Drag-and-Drop + Tap-to-Tap для телефонов)
   - Разрезание верёвочки кликом по значку ножниц ✂ по центру провода
   - Живые бегущие огоньки по активным верёвочкам в бою! */
(function (global) {
  'use strict';

  var CARD_W = 224;
  var CARD_H = 52;
  var SOCKET_R = 11;

  function createRopeBoardUI(canvas, opts) {
    if (!canvas) return null;
    var ctx = canvas.getContext('2d');
    var options = opts || {};
    var getBoard = options.getBoard;
    var onChange = options.onChange || function () {};
    var getLang = options.getLang || function () { return 'ru'; };

    var dragCard = null;
    var dragOffsetX = 0;
    var dragOffsetY = 0;

    var wiringFromNode = null;
    var pointerX = 0;
    var pointerY = 0;
    var isDraggingWire = false;

    var activeNodeSet = {};
    var activeRopeSet = {};
    var animPhase = 0;

    var LOGICAL_W = 760;
    var LOGICAL_H = 360;

    function toBoardCoords(clientX, clientY) {
      var rect = canvas.getBoundingClientRect ? canvas.getBoundingClientRect() : { left: 0, top: 0, width: LOGICAL_W, height: LOGICAL_H };
      var scaleX = LOGICAL_W / Math.max(1, rect.width);
      var scaleY = LOGICAL_H / Math.max(1, rect.height);
      return {
        x: (clientX - rect.left) * scaleX,
        y: (clientY - rect.top) * scaleY
      };
    }

    function getOutSocket(node) {
      return { x: node.x + CARD_W, y: node.y + CARD_H * 0.5 };
    }

    function getInSocket(node) {
      return { x: node.x, y: node.y + CARD_H * 0.5 };
    }

    function hasOutput(tpl) {
      return tpl && (tpl.kind === 'sensor' || tpl.kind === 'gate');
    }

    function hasInput(tpl) {
      return tpl && (tpl.kind === 'gate' || tpl.kind === 'action');
    }

    function ropeMidpoint(p1, p2) {
      var sag = Math.min(44, 14 + Math.hypot(p2.x - p1.x, p2.y - p1.y) * 0.11);
      return {
        x: (p1.x + p2.x) * 0.5,
        y: (p1.y + p2.y) * 0.5 + sag * 0.52
      };
    }

    function addRopeSafe(board, fromId, toId) {
      if (!fromId || !toId || fromId === toId) return false;
      var templates = global.BGBrain.CARD_TEMPLATES;
      var nFrom = null, nTo = null;
      for (var i = 0; i < board.nodes.length; i++) {
        if (board.nodes[i].id === fromId) nFrom = board.nodes[i];
        if (board.nodes[i].id === toId) nTo = board.nodes[i];
      }
      if (!nFrom || !nTo) return false;
      if (!hasOutput(templates[nFrom.type]) || !hasInput(templates[nTo.type])) return false;

      for (var r = 0; r < board.ropes.length; r++) {
        if (board.ropes[r].from === fromId && board.ropes[r].to === toId) return false;
      }
      board.nextId = (board.nextId || 20) + 1;
      board.ropes.push({ id: 'r' + board.nextId, from: fromId, to: toId });
      onChange(board);
      return true;
    }

    function handlePointerDown(clientX, clientY) {
      var board = getBoard();
      if (!board) return;
      var pt = toBoardCoords(clientX, clientY);
      pointerX = pt.x;
      pointerY = pt.y;
      var templates = global.BGBrain.CARD_TEMPLATES;

      // 1. Проверка клика по ножницам ✂ на середине верёвочки (разрезать верёвочку!)
      for (var r = board.ropes.length - 1; r >= 0; r--) {
        var rp = board.ropes[r];
        var nf = null, nt = null;
        for (var k = 0; k < board.nodes.length; k++) {
          if (board.nodes[k].id === rp.from) nf = board.nodes[k];
          if (board.nodes[k].id === rp.to) nt = board.nodes[k];
        }
        if (nf && nt) {
          var mid = ropeMidpoint(getOutSocket(nf), getInSocket(nt));
          if (Math.hypot(pt.x - mid.x, pt.y - mid.y) < 14) {
            board.ropes.splice(r, 1);
            onChange(board);
            return;
          }
        }
      }

      // 2. Проверка клика по выходному колечку ● справа от таблички (начать тянуть верёвочку)
      for (var i = board.nodes.length - 1; i >= 0; i--) {
        var nd = board.nodes[i];
        var tpl = templates[nd.type];
        if (hasOutput(tpl)) {
          var outP = getOutSocket(nd);
          if (Math.hypot(pt.x - outP.x, pt.y - outP.y) < SOCKET_R + 13) {
            wiringFromNode = nd;
            isDraggingWire = true;
            return;
          }
        }
      }

      // 3. Проверка клика по входному колечку ● ИЛИ прямо по целевой табличке (удобный режим 2 нажатий для телефона и ПК!)
      if (wiringFromNode) {
        for (var j = board.nodes.length - 1; j >= 0; j--) {
          var inNd = board.nodes[j];
          var inTpl = templates[inNd.type];
          if (hasInput(inTpl) && inNd.id !== wiringFromNode.id) {
            var inP = getInSocket(inNd);
            var onSock = Math.hypot(pt.x - inP.x, pt.y - inP.y) < SOCKET_R + 15;
            var onBody = pt.x >= inNd.x && pt.x <= inNd.x + CARD_W && pt.y >= inNd.y && pt.y <= inNd.y + CARD_H;
            if (onSock || onBody) {
              addRopeSafe(board, wiringFromNode.id, inNd.id);
              wiringFromNode = null;
              isDraggingWire = false;
              return;
            }
          }
        }
      }

      // 4. Кнопка удаления таблички [✕] или перетаскивание самой таблички
      for (var c = board.nodes.length - 1; c >= 0; c--) {
        var card = board.nodes[c];
        if (pt.x >= card.x && pt.x <= card.x + CARD_W && pt.y >= card.y && pt.y <= card.y + CARD_H) {
          if (pt.x >= card.x + CARD_W - 26 && pt.y <= card.y + 24 && board.nodes.length > 2) {
            var delId = card.id;
            board.nodes.splice(c, 1);
            board.ropes = board.ropes.filter(function (x) { return x.from !== delId && x.to !== delId; });
            onChange(board);
            return;
          }
          dragCard = card;
          dragOffsetX = pt.x - card.x;
          dragOffsetY = pt.y - card.y;
          wiringFromNode = null;
          return;
        }
      }

      wiringFromNode = null;
      isDraggingWire = false;
    }

    function handlePointerMove(clientX, clientY) {
      var pt = toBoardCoords(clientX, clientY);
      pointerX = pt.x;
      pointerY = pt.y;
      if (dragCard) {
        dragCard.x = Math.max(16, Math.min(LOGICAL_W - CARD_W - 16, pt.x - dragOffsetX));
        dragCard.y = Math.max(14, Math.min(LOGICAL_H - CARD_H - 14, pt.y - dragOffsetY));
      }
    }

    function handlePointerUp(clientX, clientY) {
      var board = getBoard();
      if (dragCard) {
        dragCard = null;
        if (board) onChange(board);
        return;
      }
      if (isDraggingWire && wiringFromNode && board) {
        var pt = toBoardCoords(clientX, clientY);
        var templates = global.BGBrain.CARD_TEMPLATES;
        for (var i = board.nodes.length - 1; i >= 0; i--) {
          var nd = board.nodes[i];
          var tpl = templates[nd.type];
          if (hasInput(tpl)) {
            var inP = getInSocket(nd);
            // Можно бросить верёвочку прямо на разъём ИЛИ на левую половину целевой таблички!
            var hitSocket = Math.hypot(pt.x - inP.x, pt.y - inP.y) < SOCKET_R + 14;
            var hitCardBody = pt.x >= nd.x && pt.x <= nd.x + CARD_W && pt.y >= nd.y && pt.y <= nd.y + CARD_H;
            if (hitSocket || hitCardBody) {
              addRopeSafe(board, wiringFromNode.id, nd.id);
              wiringFromNode = null;
              isDraggingWire = false;
              return;
            }
          }
        }
        // Оставляем выбранный узел подсвеченным, чтобы на телефоне можно было просто вторым тапом ткнуть в цель!
        isDraggingWire = false;
      }
    }

    canvas.addEventListener('mousedown', function (e) { handlePointerDown(e.clientX, e.clientY); });
    global.addEventListener('mousemove', function (e) { handlePointerMove(e.clientX, e.clientY); });
    global.addEventListener('mouseup', function (e) { handlePointerUp(e.clientX, e.clientY); });

    canvas.addEventListener('touchstart', function (e) {
      if (e.touches.length > 0) {
        e.preventDefault();
        handlePointerDown(e.touches[0].clientX, e.touches[0].clientY);
      }
    }, { passive: false });
    canvas.addEventListener('touchmove', function (e) {
      if (e.touches.length > 0) {
        e.preventDefault();
        handlePointerMove(e.touches[0].clientX, e.touches[0].clientY);
      }
    }, { passive: false });
    canvas.addEventListener('touchend', function (e) {
      var t = e.changedTouches && e.changedTouches[0];
      if (t) handlePointerUp(t.clientX, t.clientY);
    });

    function drawSaggingRope(p1, p2, color, isActive) {
      var sag = Math.min(44, 14 + Math.hypot(p2.x - p1.x, p2.y - p1.y) * 0.11);
      var cx1 = p1.x + Math.max(36, (p2.x - p1.x) * 0.42);
      var cy1 = p1.y + sag;
      var cx2 = p2.x - Math.max(36, (p2.x - p1.x) * 0.42);
      var cy2 = p2.y + sag;

      // Тень верёвочки
      ctx.strokeStyle = 'rgba(2, 6, 14, 0.72)';
      ctx.lineWidth = isActive ? 9 : 7;
      ctx.lineCap = 'round';
      ctx.beginPath();
      ctx.moveTo(p1.x, p1.y + 4);
      ctx.bezierCurveTo(cx1, cy1 + 4, cx2, cy2 + 4, p2.x, p2.y + 4);
      ctx.stroke();

      // Сама плетёная верёвочка
      ctx.strokeStyle = isActive ? '#fde047' : color;
      ctx.lineWidth = isActive ? 5.5 : 4;
      ctx.beginPath();
      ctx.moveTo(p1.x, p1.y);
      ctx.bezierCurveTo(cx1, cy1, cx2, cy2, p2.x, p2.y);
      ctx.stroke();

      // Текстура плетения каната
      ctx.save();
      ctx.strokeStyle = 'rgba(255,255,255,0.28)';
      ctx.lineWidth = 1.6;
      ctx.setLineDash([5, 7]);
      ctx.lineDashOffset = isActive ? -animPhase * 42 : 0;
      ctx.beginPath();
      ctx.moveTo(p1.x, p1.y);
      ctx.bezierCurveTo(cx1, cy1, cx2, cy2, p2.x, p2.y);
      ctx.stroke();
      ctx.restore();

      // Бегущий световой импульс по активной верёвочке
      if (isActive) {
        var t = (animPhase * 1.4) % 1;
        var mt = 1 - t;
        var bx = mt * mt * mt * p1.x + 3 * mt * mt * t * cx1 + 3 * mt * t * t * cx2 + t * t * t * p2.x;
        var by = mt * mt * mt * p1.y + 3 * mt * mt * t * cy1 + 3 * mt * t * t * cy2 + t * t * t * p2.y;
        ctx.fillStyle = '#ffffff';
        ctx.beginPath();
        ctx.arc(bx, by, 5.5, 0, Math.PI * 2);
        ctx.fill();
      }
    }

    function render(dtOrNodes, maybeRopes, maybeDt) {
      if (Array.isArray(dtOrNodes)) {
        setHighlights(dtOrNodes, maybeRopes || []);
        animPhase += (typeof maybeDt === 'number' && Number.isFinite(maybeDt)) ? maybeDt : 0.016;
      } else {
        animPhase += (typeof dtOrNodes === 'number' && Number.isFinite(dtOrNodes)) ? dtOrNodes : 0.016;
      }
      var dpr = Math.min(2, (typeof global.devicePixelRatio === 'number' && global.devicePixelRatio > 0) ? global.devicePixelRatio : 1);
      var targetW = Math.round(LOGICAL_W * dpr);
      var targetH = Math.round(LOGICAL_H * dpr);
      if (canvas.width !== targetW || canvas.height !== targetH) {
        canvas.width = targetW;
        canvas.height = targetH;
      }
      if (ctx && typeof ctx.setTransform === 'function') {
        ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
      }
      var w = LOGICAL_W;
      var h = LOGICAL_H;

      // Перфорированная инженерная доска
      ctx.fillStyle = '#09101f';
      ctx.fillRect(0, 0, w, h);

      ctx.fillStyle = 'rgba(148, 163, 184, 0.13)';
      for (var gx = 20; gx < w; gx += 28) {
        for (var gy = 20; gy < h; gy += 28) {
          ctx.fillRect(gx, gy, 2, 2);
        }
      }

      // Подсказка приоритета (или активная подсказка привязки верёвочки)
      ctx.fillStyle = wiringFromNode ? '#fde047' : 'rgba(56, 189, 248, 0.72)';
      ctx.font = '700 12px system-ui, sans-serif';
      var lang = getLang();
      var tipRu = wiringFromNode
        ? '👉 Теперь нажми на любую правую табличку действия, чтобы привязать верёвочку!'
        : '▲ ВЫШЕ = ВЫШЕ ПРИОРИТЕТ · Нажми ● у датчика, затем на табличку справа · ✂ разрезать';
      var tipEn = wiringFromNode
        ? '👉 Now tap any Action card on the right to tie the rope!'
        : '▲ TOP = HIGHER PRIORITY · Tap ● on sensor, then tap an Action card · ✂ cut';
      ctx.fillText(lang === 'en' ? tipEn : tipRu, 16, h - 10);

      var board = getBoard();
      if (!board) return;
      var templates = global.BGBrain.CARD_TEMPLATES;
      var nodeMap = {};
      for (var i = 0; i < board.nodes.length; i++) {
        nodeMap[board.nodes[i].id] = board.nodes[i];
      }

      // 1. Рисуем верёвочки
      for (var r = 0; r < board.ropes.length; r++) {
        var rp = board.ropes[r];
        var nf = nodeMap[rp.from];
        var nt = nodeMap[rp.to];
        if (!nf || !nt) continue;
        var p1 = getOutSocket(nf);
        var p2 = getInSocket(nt);
        var fTpl = templates[nf.type];
        var isAct = Boolean(activeRopeSet[rp.id]);
        drawSaggingRope(p1, p2, (fTpl && fTpl.color) || '#38bdf8', isAct);

        // Значок перерезания верёвочки ✂
        var mid = ropeMidpoint(p1, p2);
        ctx.fillStyle = 'rgba(15, 23, 42, 0.92)';
        ctx.strokeStyle = 'rgba(148, 163, 184, 0.45)';
        ctx.lineWidth = 1.2;
        ctx.beginPath();
        ctx.arc(mid.x, mid.y, 10, 0, Math.PI * 2);
        ctx.fill();
        ctx.stroke();
        ctx.fillStyle = '#cbd5e1';
        ctx.font = '11px system-ui, sans-serif';
        ctx.textAlign = 'center';
        ctx.fillText('✂', mid.x, mid.y + 4);
        ctx.textAlign = 'left';
      }

      // Тянущаяся сейчас верёвочка
      if (wiringFromNode) {
        var startSock = getOutSocket(wiringFromNode);
        drawSaggingRope(startSock, { x: pointerX, y: pointerY }, '#fde047', true);
      }

      // 2. Рисуем таблички
      for (var n = 0; n < board.nodes.length; n++) {
        var nd = board.nodes[n];
        var tpl = templates[nd.type];
        if (!tpl) continue;
        var active = Boolean(activeNodeSet[nd.id]);

        ctx.fillStyle = active ? '#172554' : '#111c33';
        ctx.strokeStyle = active ? '#fde047' : tpl.color;
        ctx.lineWidth = active ? 3 : 2;
        ctx.beginPath();
        if (ctx.roundRect) {
          ctx.roundRect(nd.x, nd.y, CARD_W, CARD_H, 10);
        } else {
          ctx.rect(nd.x, nd.y, CARD_W, CARD_H);
        }
        ctx.fill();
        ctx.stroke();

        // Цветной корешок слева
        ctx.fillStyle = tpl.color;
        ctx.fillRect(nd.x + 3, nd.y + 6, 5, CARD_H - 12);

        // Текст таблички
        ctx.fillStyle = '#f8fafc';
        ctx.font = '700 13px system-ui, sans-serif';
        var label = lang === 'en' ? tpl.en : tpl.ru;
        ctx.fillText(label, nd.x + 15, nd.y + 31);

        // Кнопка удаления таблички [✕]
        if (board.nodes.length > 2) {
          ctx.fillStyle = 'rgba(148, 163, 184, 0.65)';
          ctx.font = '700 12px system-ui, sans-serif';
          ctx.fillText('✕', nd.x + CARD_W - 18, nd.y + 16);
        }

        // Разъёмы-колечки под верёвочку
        if (hasInput(tpl)) {
          var inP = getInSocket(nd);
          ctx.fillStyle = wiringFromNode ? '#fde047' : '#0f172a';
          ctx.strokeStyle = tpl.color;
          ctx.lineWidth = 3;
          ctx.beginPath();
          ctx.arc(inP.x, inP.y, SOCKET_R - 2, 0, Math.PI * 2);
          ctx.fill();
          ctx.stroke();
        }
        if (hasOutput(tpl)) {
          var outP = getOutSocket(nd);
          var selected = wiringFromNode && wiringFromNode.id === nd.id;
          ctx.fillStyle = selected ? '#fde047' : tpl.color;
          ctx.strokeStyle = '#f8fafc';
          ctx.lineWidth = 2.5;
          ctx.beginPath();
          ctx.arc(outP.x, outP.y, SOCKET_R - 2, 0, Math.PI * 2);
          ctx.fill();
          ctx.stroke();
        }
      }
    }

    function setHighlights(nodeIds, ropeIds) {
      activeNodeSet = {};
      activeRopeSet = {};
      if (Array.isArray(nodeIds)) {
        for (var i = 0; i < nodeIds.length; i++) activeNodeSet[nodeIds[i]] = true;
      }
      if (Array.isArray(ropeIds)) {
        for (var r = 0; r < ropeIds.length; r++) activeRopeSet[ropeIds[r]] = true;
      }
    }

    return {
      render: render,
      setHighlights: setHighlights
    };
  }

  global.BGRopeUI = { createRopeBoardUI: createRopeBoardUI };
})(typeof window !== 'undefined' ? window : globalThis);
