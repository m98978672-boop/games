/* ============================================================
   GTR — UI-хелперы (src/ui.js)
   ------------------------------------------------------------
   Тонкий слой над DOM: элементы, тосты, нижние панели, джойстик.
   Вся игровая логика — в src/game.js, здесь только интерфейс.
   ============================================================ */
(function (root) {
  'use strict';

  function $(id) { return document.getElementById(id); }
  function el(tag, attrs, children) {
    var node = document.createElement(tag);
    if (attrs) {
      Object.keys(attrs).forEach(function (k) {
        if (k === 'class') node.className = attrs[k];
        else if (k === 'html') node.innerHTML = attrs[k];
        else if (k === 'text') node.textContent = attrs[k];
        else if (k.slice(0, 2) === 'on' && typeof attrs[k] === 'function') node.addEventListener(k.slice(2), attrs[k]);
        else if (attrs[k] != null) node.setAttribute(k, attrs[k]);
      });
    }
    (children || []).forEach(function (c) {
      if (c == null) return;
      node.appendChild(typeof c === 'string' ? document.createTextNode(c) : c);
    });
    return node;
  }

  function toast(host, text, tone) {
    if (!host) return;
    var node = el('div', { class: 'toast ' + (tone || ''), text: text });
    host.appendChild(node);
    if (host.children.length > 3) host.removeChild(host.firstChild);
    setTimeout(function () {
      node.style.transition = 'opacity .3s ease, transform .3s ease';
      node.style.opacity = '0';
      node.style.transform = 'translateY(-6px)';
      setTimeout(function () { if (node.parentNode) node.parentNode.removeChild(node); }, 320);
    }, 2600);
  }

  function fmtMoney(v) {
    var n = Math.round(Number(v) || 0);
    return n.toLocaleString('ru-RU').replace(/,/g, ' ');
  }

  function pad2(n) { return (n < 10 ? '0' : '') + n; }

  /** Игровые часы: 16 минут реального времени = сутки. */
  function clockLabel(phase) {
    var hours = phase.t * 24;
    var h = Math.floor(hours), m = Math.floor((hours - h) * 60);
    var label = phase.isNight ? 'ночь' : (hours < 9 ? 'утро' : (hours < 18 ? 'день' : 'вечер'));
    return pad2(h) + ':' + pad2(m) + ' · ' + label;
  }

  /** Виртуальный джойстик. Возвращает объект с вектором -1..1 и destroy(). */
  /* Джойстик. На телефоне крутить маленький стик неудобно: палец
     перекрывает точку опоры. Поэтому касание «нащупывает» центр —
     можно поставить палец где угодно в левой половине экрана. */
  function joystick(host, onChange, opts) {
    if (!host) return { vector: { x: 0, y: 0 }, destroy: function () {} };
    var free = opts && opts.freeOrigin;
    var knob = host.querySelector('.knob') || host;
    var active = false;
    var id = null;
    var vector = { x: 0, y: 0 };
    var radius = 1;
    var origin = null;   // точка опоры в координатах экрана (для свободного хвата)

    function setKnob(dx, dy) {
      knob.style.transform = 'translate(' + dx + 'px,' + dy + 'px)';
    }
    function reset() {
      active = false; id = null; vector.x = 0; vector.y = 0;
      origin = null;
      setKnob(0, 0);
      if (free) { host.style.left = ''; host.style.top = ''; host.style.bottom = ''; }
      onChange(vector);
    }
    function move(e) {
      if (!active) return;
      var rect = host.getBoundingClientRect();
      radius = rect.width / 2;
      var cx = origin ? origin.x : rect.left + radius;
      var cy = origin ? origin.y : rect.top + radius;
      var dx = e.clientX - cx;
      var dy = e.clientY - cy;
      var len = Math.hypot(dx, dy) || 1;
      var max = radius * 0.62;
      var k = len > max ? max / len : 1;
      dx *= k; dy *= k;
      setKnob(dx, dy);
      vector.x = dx / max;
      vector.y = dy / max;
      onChange(vector);
    }

    host.addEventListener('pointerdown', function (e) {
      active = true; id = e.pointerId;
      if (free) {
        // Центр — под пальцем: стик «переезжает» туда, куда нажали.
        origin = { x: e.clientX, y: e.clientY };
        var r = host.getBoundingClientRect();
        host.style.left = (e.clientX - r.width / 2) + 'px';
        host.style.top = (e.clientY - r.height / 2) + 'px';
        host.style.bottom = 'auto';
      }
      host.setPointerCapture && host.setPointerCapture(e.pointerId);
      move(e);
    });
    host.addEventListener('pointermove', function (e) {
      if (!active || (id != null && e.pointerId !== id)) return;
      move(e);
    });
    host.addEventListener('pointerup', reset);
    host.addEventListener('pointercancel', reset);

    return {
      vector: vector,
      destroy: reset,
    };
  }

  root.RatCityUI = { $: $, el: el, toast: toast, fmtMoney: fmtMoney, clockLabel: clockLabel, joystick: joystick };
})(typeof window !== 'undefined' ? window : globalThis);
