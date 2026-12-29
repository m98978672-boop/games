/* ============================================================
   Пискля — 3D-крыска для Poco X6 5G 🐀
   Крыска бегает по «рабочему столу» телефона, играет с сыром,
   клубком, шариком с колокольчиком и наступает на иконки.
   Выключить можно тремя способами (страховка для шторки):
     1) красная кнопка в уведомлении сверху;
     2) красная кнопка «⏻ Выключить» в правом верхнем углу;
     3) кнопка Esc на клавиатуре.
   После выключения останавливается всё: рендер, звук, вибрация.
   ============================================================ */
(function () {
  'use strict';
  var $ = function (id) { return document.getElementById(id); };

  /* --- случайность из движка RatCore (правило репозитория) --- */
  var engineRng = null;
  try {
    if (window.GamesEngine && window.GamesEngine.rng) engineRng = window.GamesEngine.rng('poco-rat-1');
  } catch (e) { engineRng = null; }
  function rnd() { return engineRng ? engineRng.next() : Math.random(); }
  function rr(a, b) { return a + rnd() * (b - a); }
  function pick(arr) { return arr[Math.floor(rnd() * arr.length) % arr.length]; }
  function clamp(v, a, b) { return Math.max(a, Math.min(b, v)); }

  /* --- счётчики в localStorage --- */
  var store = {
    get: function (k, d) { try { var v = localStorage.getItem('pocorat_' + k); return v == null ? d : parseInt(v, 10) || 0; } catch (e) { return d; } },
    set: function (k, v) { try { localStorage.setItem('pocorat_' + k, String(v)); } catch (e) {} }
  };
  var cheeseStat = store.get('cheese', 0), playStat = store.get('play', 0);
  function syncStats() { $('statCheese').textContent = cheeseStat; $('statPlay').textContent = playStat; }
  syncStats();

  /* --- звук: писк синтезируется WebAudio, файлов не надо --- */
  var soundOn = true, audioCtx = null;
  function ensureAudio() {
    if (!soundOn) return null;
    try {
      if (!audioCtx) audioCtx = new (window.AudioContext || window.webkitAudioContext)();
      if (audioCtx.state === 'suspended') audioCtx.resume();
      return audioCtx;
    } catch (e) { return null; }
  }
  function tone(f0, f1, dur, type, vol, delay) {
    var ctx = ensureAudio(); if (!ctx) return;
    var t = ctx.currentTime + (delay || 0);
    var o = ctx.createOscillator(), g = ctx.createGain();
    o.type = type || 'sine';
    o.frequency.setValueAtTime(f0, t);
    o.frequency.exponentialRampToValueAtTime(Math.max(f1, 1), t + dur);
    g.gain.setValueAtTime(0.0001, t);
    g.gain.exponentialRampToValueAtTime(vol || 0.12, t + 0.02);
    g.gain.exponentialRampToValueAtTime(0.0001, t + dur);
    o.connect(g); g.connect(ctx.destination);
    o.start(t); o.stop(t + dur + 0.05);
  }
  function squeak() { tone(1900, 2700, 0.14, 'sine', 0.10); tone(2300, 3000, 0.10, 'sine', 0.06, 0.09); }
  function nibbleSound() { tone(300, 140, 0.07, 'square', 0.05); }
  function bellSound() { tone(2600, 2400, 0.22, 'triangle', 0.12); tone(3900, 3600, 0.12, 'triangle', 0.05, 0.02); }
  function thud() { tone(180, 70, 0.12, 'sine', 0.14); }
  function buzz(ms) { try { if (navigator.vibrate) navigator.vibrate(ms); } catch (e) {} }

  /* ================= сцена ================= */
  var canvas = $('gl');
  var renderer = new THREE.WebGLRenderer({ canvas: canvas, antialias: true });
  /* Poco X6 5G: экран 1220×2712, DPR≈2.8 — режем до 2, иначе Adreno 710 греется */
  var pixelRatio = Math.min(window.devicePixelRatio || 1, 2);
  renderer.setPixelRatio(pixelRatio);
  renderer.setSize(window.innerWidth, window.innerHeight);
  renderer.shadowMap.enabled = true;
  renderer.shadowMap.type = THREE.PCFSoftShadowMap;
  renderer.outputColorSpace = THREE.SRGBColorSpace;

  var scene = new THREE.Scene();
  scene.background = new THREE.Color(0x1b1035);
  scene.fog = new THREE.Fog(0x1b1035, 26, 46);

  var camera = new THREE.PerspectiveCamera(55, window.innerWidth / window.innerHeight, 0.1, 100);
  camera.position.set(0, 11.5, 9.2);
  camera.lookAt(0, 0, -0.6);

  var hemi = new THREE.HemisphereLight(0xfff2e0, 0x3b2a6b, 0.95);
  scene.add(hemi);
  var sun = new THREE.DirectionalLight(0xffffff, 1.9);
  sun.position.set(6, 12, 5);
  sun.castShadow = true;
  sun.shadow.mapSize.set(1024, 1024);
  sun.shadow.camera.left = -8; sun.shadow.camera.right = 8;
  sun.shadow.camera.top = 10; sun.shadow.camera.bottom = -10;
  sun.shadow.camera.far = 30;
  scene.add(sun);
  var fill = new THREE.PointLight(0xff9ad5, 12, 30);
  fill.position.set(-6, 4, 6);
  scene.add(fill);

  /* Пол = экран телефона: обои, часы-виджет и сетка иконок */
  var FLOOR_Y = 0.32, BX = 4.35, BZ = 6.7; /* границы, шире — стена */
  function wallpaperTexture() {
    var c = document.createElement('canvas'); c.width = 512; c.height = 768;
    var x = c.getContext('2d');
    var g = x.createLinearGradient(0, 0, 0, 768);
    g.addColorStop(0, '#2a1a5e'); g.addColorStop(0.55, '#173d6b'); g.addColorStop(1, '#0d5b63');
    x.fillStyle = g; x.fillRect(0, 0, 512, 768);
    var cols = ['#ffd76a', '#ff9ad5', '#7cf2ff', '#b7ff9a', '#ffffff'];
    for (var i = 0; i < 90; i++) {
      x.globalAlpha = rr(0.05, 0.22); x.fillStyle = pick(cols);
      x.beginPath(); x.arc(rnd() * 512, rnd() * 768, rr(2, 16), 0, 7); x.fill();
    }
    x.globalAlpha = 0.92; x.fillStyle = '#ffffff'; x.textAlign = 'center';
    x.font = '800 64px system-ui, sans-serif'; x.fillText('12:45', 256, 104);
    x.globalAlpha = 0.75; x.font = '600 24px system-ui, sans-serif';
    x.fillText('вт, 29 декабря · 🐀 крыска дома', 256, 142);
    /* точки-индикаторы страниц рабочего стола */
    for (var d = 0; d < 5; d++) {
      x.globalAlpha = d === 2 ? 0.95 : 0.35; x.fillStyle = '#fff';
      x.beginPath(); x.arc(226 + d * 15, 726, 4, 0, 7); x.fill();
    }
    var t = new THREE.CanvasTexture(c);
    t.colorSpace = THREE.SRGBColorSpace;
    return t;
  }
  var bezel = new THREE.Mesh(
    new THREE.BoxGeometry(BX * 2 + 0.7, FLOOR_Y, BZ * 2 + 0.7),
    new THREE.MeshStandardMaterial({ color: 0x14101f, roughness: 0.45, metalness: 0.35 })
  );
  bezel.position.y = FLOOR_Y / 2;
  bezel.receiveShadow = true;
  scene.add(bezel);
  var screen = new THREE.Mesh(
    new THREE.PlaneGeometry(BX * 2, BZ * 2),
    new THREE.MeshStandardMaterial({ map: wallpaperTexture(), roughness: 0.9 })
  );
  screen.rotation.x = -Math.PI / 2;
  screen.position.y = FLOOR_Y + 0.002;
  screen.receiveShadow = true;
  scene.add(screen);

  /* --- иконки приложений: крыска по ним бегает и играет --- */
  var ICON_DEFS = [
    ['💬', 'Чаты', '#2fbf71'], ['📷', 'Фото', '#ff8a5c'], ['🎵', 'Музыка', '#e84f9a'], ['🎮', 'Игры', '#7b61ff'],
    ['🌤️', 'Погода', '#3aa0ff'], ['⏰', 'Будильник', '#ffb300'], ['📺', 'Видео', '#ff5252'], ['🗺️', 'Карты', '#37c8a3'],
    ['🛍️', 'Магазин', '#ff70a6'], ['📚', 'Книги', '#9a6bff'], ['🎨', 'Рисование', '#54d1ff'], ['🧮', 'Цифры', '#ffd166'],
    ['📝', 'Заметки', '#ffe9a8'], ['🌐', 'Браузер', '#4fc3f7'], ['✉️', 'Почта', '#90a4ae'], ['🐱', 'Котики', '#ffb37a'],
    ['🍕', 'Еда', '#ffab40'], ['🚀', 'Космос', '#7986ff'], ['⭐', 'Лучшее', '#ffd54f'], ['🧀', 'Сыр!', '#ffc400']
  ];
  function iconTexture(emoji, label, color) {
    var c = document.createElement('canvas'); c.width = c.height = 256;
    var x = c.getContext('2d');
    x.fillStyle = color;
    x.beginPath();
    if (x.roundRect) x.roundRect(14, 14, 228, 228, 52); else x.rect(14, 14, 228, 228);
    x.fill();
    var g = x.createLinearGradient(0, 0, 0, 256);
    g.addColorStop(0, 'rgba(255,255,255,0.35)'); g.addColorStop(0.5, 'rgba(255,255,255,0)');
    x.fillStyle = g; x.fill();
    x.textAlign = 'center';
    x.font = '118px system-ui, sans-serif';
    x.fillText(emoji, 128, 150);
    x.font = '800 34px system-ui, sans-serif';
    x.fillStyle = 'rgba(255,255,255,0.97)';
    x.shadowColor = 'rgba(0,0,0,0.45)'; x.shadowBlur = 6;
    x.fillText(label, 128, 222);
    var t = new THREE.CanvasTexture(c);
    t.colorSpace = THREE.SRGBColorSpace;
    return t;
  }
  var icons = [];
  (function buildIcons() {
    var boxGeo = new THREE.BoxGeometry(1.18, 0.16, 1.18);
    var topGeo = new THREE.PlaneGeometry(1.18, 1.18);
    var xs = [-3.3, -1.1, 1.1, 3.3], zs = [-5.5, -3.25, -1.0, 1.25, 3.5];
    var k = 0;
    for (var r = 0; r < zs.length; r++) for (var q = 0; q < xs.length; q++) {
      if (k >= ICON_DEFS.length) break;
      var def = ICON_DEFS[k++];
      var grp = new THREE.Group();
      var box = new THREE.Mesh(boxGeo, new THREE.MeshStandardMaterial({ color: new THREE.Color(def[2]), roughness: 0.55 }));
      box.castShadow = true; box.receiveShadow = true;
      box.position.y = 0.08;
      var top = new THREE.Mesh(topGeo, new THREE.MeshBasicMaterial({ map: iconTexture(def[0], def[1], def[2]), transparent: true }));
      top.rotation.x = -Math.PI / 2;
      top.position.y = 0.165;
      grp.add(box); grp.add(top);
      grp.position.set(xs[q], FLOOR_Y, zs[r]);
      scene.add(grp);
      icons.push({ grp: grp, x: xs[q], z: zs[r], emoji: def[0], wiggle: 0, cool: 0 });
    }
  })();

  /* ================= крыска (вся из примитивов Three.js) ================= */
  var FURS = [
    { name: 'серая', fur: 0x9aa3ad, belly: 0xdfe6ec },
    { name: 'белая', fur: 0xefe7da, belly: 0xffffff },
    { name: 'рыжая', fur: 0xc47b4a, belly: 0xf2cf9f },
    { name: 'шоколад', fur: 0x6f4b34, belly: 0xb08a68 },
    { name: 'розовая', fur: 0xe8a7b8, belly: 0xfbdbe4 }
  ];
  var furMat = new THREE.MeshStandardMaterial({ color: FURS[0].fur, roughness: 0.92 });
  var bellyMat = new THREE.MeshStandardMaterial({ color: FURS[0].belly, roughness: 0.95 });
  var pinkMat = new THREE.MeshStandardMaterial({ color: 0xf49bb4, roughness: 0.55 });
  var darkMat = new THREE.MeshStandardMaterial({ color: 0x191314, roughness: 0.25 });

  function ball(r, mat, sx, sy, sz, x, y, z) {
    var m = new THREE.Mesh(new THREE.SphereGeometry(r, 24, 18), mat);
    m.scale.set(sx || 1, sy || 1, sz || 1);
    m.position.set(x || 0, y || 0, z || 0);
    m.castShadow = true;
    return m;
  }

  var rat = new THREE.Group();        /* позиция + поворот по курсу */
  var bodyG = new THREE.Group();      /* боб, прыжки, сидение */
  rat.add(bodyG);
  scene.add(rat);

  var body = ball(0.5, furMat, 1.3, 0.74, 0.86, 0, 0.5, 0);
  var belly = ball(0.44, bellyMat, 1.18, 0.6, 0.68, 0.06, 0.4, 0);
  bodyG.add(body); bodyG.add(belly);

  /* голова (смотрит по +X) */
  var headG = new THREE.Group();
  headG.position.set(0.64, 0.6, 0);
  bodyG.add(headG);
  headG.add(ball(0.34, furMat, 1.08, 0.9, 0.92));
  headG.add(ball(0.22, bellyMat, 1.35, 0.62, 0.66, 0.3, -0.07, 0)); /* мордочка */
  var nose = ball(0.085, pinkMat, 1, 0.85, 1, 0.55, -0.03, 0);
  headG.add(nose);
  var eyeL = ball(0.06, darkMat, 1, 1.15, 1, 0.24, 0.11, 0.2);
  var eyeR = ball(0.06, darkMat, 1, 1.15, 1, 0.24, 0.11, -0.2);
  headG.add(eyeL); headG.add(eyeR);
  var glintMat = new THREE.MeshBasicMaterial({ color: 0xffffff });
  [eyeL, eyeR].forEach(function (e) {
    var s = new THREE.Mesh(new THREE.SphereGeometry(0.02, 8, 8), glintMat);
    s.position.set(0.035, 0.025, e === eyeL ? 0.04 : -0.04);
    e.add(s);
  });
  /* уши-«микки» */
  function ear(side) {
    var g = new THREE.Group();
    g.position.set(-0.1, 0.3, side * 0.2);
    var outer = ball(0.185, furMat, 1, 1, 0.42, 0, 0, side * 0.03);
    var inner = ball(0.12, pinkMat, 1, 1, 0.3, 0, 0, side * 0.09);
    g.add(outer); g.add(inner);
    headG.add(g);
    return g;
  }
  var earL = ear(1), earR = ear(-1);
  /* усы */
  var whiskerMat = new THREE.LineBasicMaterial({ color: 0xffffff, transparent: true, opacity: 0.65 });
  [1, -1].forEach(function (side) {
    for (var i = -1; i <= 1; i++) {
      var pts = [new THREE.Vector3(0.42, -0.05, side * 0.12),
                 new THREE.Vector3(0.78, -0.05 + i * 0.07, side * (0.34 + Math.abs(i) * 0.04))];
      var line = new THREE.Line(new THREE.BufferGeometry().setFromPoints(pts), whiskerMat);
      headG.add(line);
    }
  });
  /* лапки: пивоты для бега */
  var legs = [];
  [[0.34, 0.3], [0.34, -0.3], [-0.36, 0.3], [-0.36, -0.3]].forEach(function (xz) {
    var pivot = new THREE.Group();
    pivot.position.set(xz[0], 0.32, xz[1]);
    var leg = new THREE.Mesh(new THREE.CapsuleGeometry(0.07, 0.16, 4, 10), furMat);
    leg.position.y = -0.14; leg.castShadow = true;
    var paw = ball(0.075, pinkMat, 1.35, 0.6, 1, 0.05, -0.27, 0);
    pivot.add(leg); pivot.add(paw);
    bodyG.add(pivot);
    legs.push(pivot);
  });

  /* хвост — цепочка из шариков, следует за попой */
  var tailSegs = [], TAIL_N = 14, TAIL_D = 0.19;
  var tailMat = new THREE.MeshStandardMaterial({ color: 0xd8a2a8, roughness: 0.6 });
  for (var ti = 0; ti < TAIL_N; ti++) {
    var ts = new THREE.Mesh(new THREE.SphereGeometry(0.085 - ti * 0.0038, 12, 10), tailMat);
    ts.castShadow = true;
    scene.add(ts);
    tailSegs.push(ts);
  }

  /* ================= игрушки ================= */
  function makeCheese() {
    var grp = new THREE.Group();
    var shape = new THREE.Shape();
    shape.moveTo(-0.55, 0); shape.lineTo(0.65, 0); shape.lineTo(-0.55, 0.62); shape.closePath();
    var geo = new THREE.ExtrudeGeometry(shape, { depth: 0.5, bevelEnabled: true, bevelSize: 0.04, bevelThickness: 0.04 });
    var mat = new THREE.MeshStandardMaterial({ color: 0xffc83d, roughness: 0.55 });
    var wedge = new THREE.Mesh(geo, mat);
    wedge.rotation.x = -Math.PI / 2;
    wedge.position.set(0, 0.62, 0.25);
    wedge.castShadow = true; wedge.receiveShadow = true;
    grp.add(wedge);
    var holeMat = new THREE.MeshStandardMaterial({ color: 0xe09a17, roughness: 0.8 });
    [[-0.28, 0.3], [0.1, 0.18], [-0.08, 0.48]].forEach(function (p) {
      var h = new THREE.Mesh(new THREE.CylinderGeometry(0.1, 0.1, 0.06, 16), holeMat);
      h.rotation.x = Math.PI / 2;
      h.position.set(p[0], p[1], 0.56);
      grp.add(h);
    });
    grp.position.set(0, FLOOR_Y, 0);
    scene.add(grp);
    return { grp: grp, vel: new THREE.Vector3(), type: 'cheese', radius: 0.62, cool: 0, hiddenT: 0, biteT: 0 };
  }
  function makeYarn() {
    var grp = new THREE.Group();
    var mat = new THREE.MeshStandardMaterial({ color: 0xe84f7a, roughness: 0.85 });
    var core = ball(0.34, mat, 1, 1, 1);
    grp.add(core);
    var wrapMat = new THREE.MeshStandardMaterial({ color: 0xc22e5c, roughness: 0.9 });
    for (var i = 0; i < 4; i++) {
      var t = new THREE.Mesh(new THREE.TorusGeometry(0.335, 0.045, 10, 28), wrapMat);
      t.rotation.set(rnd() * 3, rnd() * 3, rnd() * 3);
      t.castShadow = true;
      grp.add(t);
    }
    grp.position.set(0, FLOOR_Y + 0.34, 0);
    scene.add(grp);
    /* нитка тянется по полу следом */
    var pts = new Float32Array(26 * 3);
    var geo2 = new THREE.BufferGeometry();
    geo2.setAttribute('position', new THREE.BufferAttribute(pts, 3));
    var line = new THREE.Line(geo2, new THREE.LineBasicMaterial({ color: 0xe84f7a }));
    scene.add(line);
    var trail = [];
    for (var j = 0; j < 26; j++) trail.push(new THREE.Vector3());
    return { grp: grp, vel: new THREE.Vector3(), type: 'yarn', radius: 0.4, cool: 0, line: line, trail: trail, yOff: 0.34 };
  }
  function makeBell() {
    var grp = new THREE.Group();
    var mat = new THREE.MeshStandardMaterial({ color: 0xffc400, metalness: 0.85, roughness: 0.28 });
    grp.add(ball(0.3, mat, 1, 1, 1));
    var band = new THREE.Mesh(new THREE.TorusGeometry(0.3, 0.035, 10, 28),
      new THREE.MeshStandardMaterial({ color: 0xd81f2e, roughness: 0.6 }));
    band.rotation.x = Math.PI / 2.3;
    grp.add(band);
    var top = new THREE.Mesh(new THREE.SphereGeometry(0.09, 12, 10), mat);
    top.position.set(0, 0.3, 0); top.castShadow = true;
    grp.add(top);
    grp.position.set(0, FLOOR_Y + 0.3, 0);
    scene.add(grp);
    return { grp: grp, vel: new THREE.Vector3(), type: 'bell', radius: 0.38, cool: 0, yOff: 0.3 };
  }
  var cheese = makeCheese(), yarn = makeYarn(), bell = makeBell();
  var toys = [cheese, yarn, bell];
  function placeToy(toy, x, z) { toy.grp.position.set(x, FLOOR_Y + (toy.yOff || 0), z); toy.vel.set(0, 0, 0); }
  cheese.grp.position.set(1.8, FLOOR_Y, 0.8);
  placeToy(yarn, -2.4, 2.6);
  placeToy(bell, 2.6, -2.2);

  function throwToy(toy, power) {
    var x = rr(-BX + 1, BX - 1), z = rr(-BZ + 1.2, BZ - 1.2);
    placeToy(toy, x, z);
    if (toy.type !== 'cheese') {
      var a = Math.atan2(-z, -x) + rr(-0.5, 0.5);
      toy.vel.set(Math.cos(a) * power, 0, Math.sin(a) * power);
    }
    toy.cool = 0.8;
    if (toy.type === 'bell') bellSound(); else if (toy.type === 'yarn') squeak();
    sayToy(toy);
  }

  /* ================= сердечки ================= */
  var heartTex = (function () {
    var c = document.createElement('canvas'); c.width = c.height = 64;
    var x = c.getContext('2d');
    x.font = '52px system-ui, sans-serif'; x.textAlign = 'center';
    x.fillText('❤️', 32, 50);
    var t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace;
    return t;
  })();
  var hearts = [];
  (function () {
    var mat = new THREE.SpriteMaterial({ map: heartTex, transparent: true, depthWrite: false });
    for (var i = 0; i < 22; i++) {
      var s = new THREE.Sprite(mat.clone());
      s.scale.set(0.55, 0.55, 1); s.visible = false;
      scene.add(s);
      hearts.push({ s: s, vel: new THREE.Vector3(), life: 0 });
    }
  })();
  function spawnHearts(pos, n) {
    var made = 0;
    for (var i = 0; i < hearts.length && made < n; i++) {
      var h = hearts[i];
      if (h.life > 0) continue;
      h.life = rr(0.8, 1.3);
      h.s.visible = true;
      h.s.material.opacity = 1;
      h.s.position.set(pos.x + rr(-0.3, 0.3), pos.y + rr(0.8, 1.3), pos.z + rr(-0.3, 0.3));
      h.vel.set(rr(-0.3, 0.3), rr(1.1, 1.7), rr(-0.3, 0.3));
      made++;
    }
  }

  /* ================= поведение крыски ================= */
  rat.position.set(-1.5, FLOOR_Y, 3.2);
  var heading = 0.6, speed = 0, runPhase = 0;
  var state = 'chase', stateT = 0, idleT = 0, hopT = 0, blinkT = 2, nextBlink = 2.4;
  var targetToy = cheese, moveTarget = new THREE.Vector3(1.8, FLOOR_Y, 0.8);
  var pointerHeld = false, pointerPoint = new THREE.Vector3(), hasPointer = false;

  var fxEl = $('fx'), fxUntil = 0;
  var _proj = new THREE.Vector3();
  function say(text) {
    fxEl.textContent = text;
    fxEl.classList.remove('pop'); void fxEl.offsetWidth; fxEl.classList.add('pop');
    fxUntil = performance.now() + 1500;
  }
  function sayToy(toy) {
    if (toy.type === 'cheese') say('🧀 Сыр!');
    else if (toy.type === 'yarn') say('🧶 Клубок!');
    else say('🔔 Шарик!');
  }
  function pickWander() {
    state = 'wander';
    moveTarget.set(rr(-BX + 0.7, BX - 0.7), FLOOR_Y, rr(-BZ + 0.8, BZ - 0.8));
  }
  function pickIdle() {
    var r = rnd();
    if (idleT > 26 || r < 0.07) { state = 'sleep'; stateT = rr(5, 8); say('💤'); }
    else if (r < 0.42) { state = 'sniff'; stateT = rr(1.1, 1.9); }
    else if (r < 0.72) { state = 'groom'; stateT = rr(2.2, 3.2); say('🐹 Умываюсь'); }
    else pickWander();
  }
  function angleLerp(a, b, t) {
    var d = (b - a) % (Math.PI * 2);
    if (d > Math.PI) d -= Math.PI * 2;
    if (d < -Math.PI) d += Math.PI * 2;
    return a + d * t;
  }
  /* бег к точке; возвращает true если дошли */
  function runTo(p, wantSpeed, arriveR, dt) {
    var dx = p.x - rat.position.x, dz = p.z - rat.position.z;
    var dist = Math.hypot(dx, dz);
    if (dist < arriveR) { speed = Math.max(0, speed - dt * 14); return true; }
    var desired = Math.atan2(-dz, dx); /* локальная +X = курс */
    var turn = clamp((p.x - rat.position.x) * 0 + 1, 0, 1);
    heading = angleLerp(heading, desired, clamp(dt * 7 * turn, 0, 1));
    var sp = wantSpeed * (dist < 1.4 ? clamp(dist / 1.4, 0.35, 1) : 1);
    speed += clamp(sp - speed, -dt * 16, dt * 10);
    rat.position.x += Math.cos(heading) * speed * dt;
    rat.position.z += -Math.sin(heading) * speed * dt;
    return false;
  }
  function pounce(toy) {
    hopT = 0.0001;
    var dx = toy.grp.position.x - rat.position.x, dz = toy.grp.position.z - rat.position.z;
    var len = Math.hypot(dx, dz) || 1;
    var pow = rr(3.4, 5.2);
    toy.vel.set(dx / len * pow + rr(-1, 1), 0, dz / len * pow + rr(-1, 1));
    toy.cool = 1.1;
    playStat++; store.set('play', playStat); syncStats();
    if (toy.type === 'bell') { bellSound(); say('🔔 Дзынь!'); }
    else if (toy.type === 'yarn') { squeak(); say('🧶 Поймала!'); }
    buzz(25);
    spawnHearts(rat.position, 3);
    thud();
  }

  function updateRat(dt, t) {
    stateT -= dt; idleT += dt;
    var wantHeadPitch = 0, wantSit = 0, headBob = 0;

    if (hopT > 0) hopT += dt;

    if (state === 'chase') {
      var toy = targetToy;
      if (toy.hiddenT > 0) { pickWander(); }
      else {
        moveTarget.copy(toy.grp.position);
        var sp = toy.type === 'cheese' ? 2.4 : 4.4;
        if (runTo(moveTarget, sp, toy.radius + 0.42, dt)) {
          if (toy.type === 'cheese') { state = 'nibble'; stateT = 3.0; toy.grp.rotation.y = heading; say('🧀 Ням-ням!'); }
          else { pounce(toy); pickWander(); if (rnd() < 0.45) { state = 'chase'; targetToy = toy; } }
        }
      }
    } else if (state === 'wander') {
      if (runTo(moveTarget, rr(2.6, 3.4), 0.45, dt)) {
        /* иногда после пробежки — сразу играть с ближайшей игрушкой */
        if (rnd() < 0.4) {
          var near = toys.filter(function (x) { return x.hiddenT <= 0 && x.cool <= 0; });
          if (near.length) { targetToy = pick(near); state = 'chase'; }
          else pickIdle();
        } else pickIdle();
      }
    } else if (state === 'toPointer') {
      if (hasPointer && runTo(pointerPoint, 4.8, pointerHeld ? 0.55 : 0.4, dt)) {
        if (!pointerHeld) { state = 'sniff'; stateT = 1.2; }
      }
    } else if (state === 'nibble') {
      speed = Math.max(0, speed - dt * 20);
      wantSit = 0.55; wantHeadPitch = -0.35; headBob = Math.sin(t * 11) * 0.16;
      cheese.biteT += dt;
      if (cheese.biteT > 0.62) {
        cheese.biteT = 0;
        var s = Math.max(0.3, cheese.grp.scale.x * 0.84);
        cheese.grp.scale.set(s, s, s);
        nibbleSound();
        cheeseStat++; store.set('cheese', cheeseStat); syncStats();
        spawnHearts(cheese.grp.position, 1);
        if (s <= 0.31) {
          cheese.hiddenT = 1.6;
          cheese.grp.visible = false;
          say('🧀😋 Съела весь сыр!');
          squeak(); buzz(35);
          spawnHearts(rat.position, 5);
          state = 'sniff'; stateT = 1.0;
        }
      }
      if (stateT <= 0 && state === 'nibble') pickWander();
    } else if (state === 'sniff') {
      speed = Math.max(0, speed - dt * 20);
      wantHeadPitch = -0.42; headBob = Math.sin(t * 9) * 0.07;
      nose.scale.setScalar(1 + Math.sin(t * 14) * 0.12);
      if (stateT <= 0) pickIdle();
    } else if (state === 'groom') {
      speed = 0;
      wantSit = 0.62; wantHeadPitch = 0.25; headBob = Math.sin(t * 6) * 0.12;
      if (stateT <= 0) pickIdle();
    } else if (state === 'sleep') {
      speed = 0;
      wantHeadPitch = -0.55;
      if (stateT <= 0) { pickWander(); idleT = 0; }
    }

    if (state !== 'sleep' && state !== 'nibble') idleT = Math.min(idleT, 26.5);
    if (state === 'sleep' || state === 'groom' || state === 'sniff' || state === 'nibble') { /* стоим */ }
    else if (speed > 0.4) idleT = 0;

    /* --- столкновения с границами --- */
    rat.position.x = clamp(rat.position.x, -BX + 0.5, BX - 0.5);
    rat.position.z = clamp(rat.position.z, -BZ + 0.5, BZ - 0.5);

    /* поза тела */
    bodyG.rotation.z += ((wantSit > 0 ? wantSit : Math.sin(runPhase) * 0.05 * clamp(speed / 3, 0, 1)) - bodyG.rotation.z) * clamp(dt * 8, 0, 1);
    headG.rotation.z += ((wantHeadPitch + headBob) - headG.rotation.z) * clamp(dt * 10, 0, 1);
    if (state === 'sleep') {
      var br = 1 + Math.sin(t * 2.1) * 0.045;
      bodyG.scale.set(1, br, 1);
      bodyG.position.y = 0.02;
    } else {
      bodyG.scale.set(1, 1, 1);
      bodyG.position.y = 0;
    }
    /* прыжок-прыжок (pounce) */
    var hopY = 0;
    if (hopT > 0 && hopT < 0.45) {
      var hp = hopT / 0.45;
      hopY = Math.sin(hp * Math.PI) * 0.55;
      if (hp >= 1) hopT = 0;
    }
    bodyG.position.y += hopY + Math.abs(Math.sin(runPhase)) * 0.05 * clamp(speed / 3, 0, 1);
    rat.rotation.y = heading;

    /* ноги */
    runPhase += dt * (2 + speed * 3.2);
    var amp = clamp(speed / 3.2, 0, 1) * 0.75;
    var sitPaw = state === 'groom' || state === 'nibble' ? -1.15 : 0;
    legs[0].rotation.z = sitPaw || Math.sin(runPhase) * amp;
    legs[1].rotation.z = sitPaw || Math.sin(runPhase) * amp;
    legs[2].rotation.z = Math.sin(runPhase + Math.PI) * amp - (state === 'groom' ? 0.3 : 0);
    legs[3].rotation.z = Math.sin(runPhase + Math.PI) * amp - (state === 'groom' ? 0.3 : 0);

    /* уши, моргание, нос */
    var flap = state === 'sleep' ? 0.5 : Math.sin(t * (speed > 1 ? 11 : 3)) * (speed > 1 ? 0.22 : 0.1);
    earL.rotation.x = flap; earR.rotation.x = -flap;
    blinkT += dt;
    var blink = (blinkT > nextBlink);
    if (blink && blinkT > nextBlink + 0.13) { blinkT = 0; nextBlink = rr(2.2, 4.2); }
    eyeL.scale.y = eyeR.scale.y = blink ? 0.15 : 1.15;
    if (state !== 'sniff') nose.scale.setScalar(1);

    /* хвост следует за попой (минус локальное X) */
    var back = new THREE.Vector3(-0.62, 0.42 + hopY, 0).applyAxisAngle(new THREE.Vector3(0, 1, 0), heading);
    var anchor = new THREE.Vector3(rat.position.x + back.x, FLOOR_Y + back.y, rat.position.z + back.z);
    var prev = anchor;
    for (var i = 0; i < tailSegs.length; i++) {
      var seg = tailSegs[i];
      var dx2 = seg.position.x - prev.x, dz2 = seg.position.z - prev.z;
      var d = Math.hypot(dx2, dz2) || 0.001;
      var want = prev.clone().add(new THREE.Vector3(dx2 / d * TAIL_D, 0, dz2 / d * TAIL_D));
      var wave = Math.sin(t * 6 - i * 0.7) * 0.05;
      var perpX = -(prev.z - anchor.z), perpZ = (prev.x - anchor.x);
      var pl = Math.hypot(perpX, perpZ) || 1;
      seg.position.x += (want.x + perpX / pl * wave - seg.position.x) * clamp(dt * 22, 0, 1);
      seg.position.z += (want.z + perpZ / pl * wave - seg.position.z) * clamp(dt * 22, 0, 1);
      seg.position.y = FLOOR_Y + 0.34 - i * 0.012 + Math.sin(t * 5 - i) * 0.03 + hopY * (1 - i / TAIL_N);
      prev = seg.position.clone();
    }

    /* наступила на иконку — иконка подпрыгнула */
    icons.forEach(function (ic) {
      if (ic.cool > 0) ic.cool -= dt;
      if (ic.wiggle > 0) {
        ic.wiggle = Math.max(0, ic.wiggle - dt * 1.6);
        ic.grp.rotation.z = Math.sin(t * 26) * 0.16 * ic.wiggle;
        ic.grp.position.y = FLOOR_Y + Math.abs(Math.sin(t * 20)) * 0.12 * ic.wiggle;
      } else { ic.grp.rotation.z = 0; ic.grp.position.y = FLOOR_Y; }
      if (ic.cool <= 0 && speed > 0.8) {
        var ddx = rat.position.x - ic.x, ddz = rat.position.z - ic.z;
        if (Math.hypot(ddx, ddz) < 0.72) {
          ic.wiggle = 1; ic.cool = 2.6;
          if (rnd() < 0.55) say(ic.emoji);
          if (rnd() < 0.22) { squeak(); buzz(12); }
        }
      }
    });
  }

  function updateToy(toy, dt, t) {
    if (toy.cool > 0) toy.cool -= dt;
    if (toy.type === 'cheese') {
      if (toy.hiddenT > 0) {
        toy.hiddenT -= dt;
        if (toy.hiddenT <= 0) {
          toy.grp.visible = true;
          cheese.grp.scale.set(0.05, 0.05, 0.05);
          toy.grp.position.set(rr(-BX + 1.2, BX - 1.2), FLOOR_Y, rr(-BZ + 1.5, BZ - 1.5));
          say('🧀 Новый сыр!');
        }
        return;
      }
      if (toy.grp.scale.x < 1) {
        var s = Math.min(1, toy.grp.scale.x + dt * 1.4);
        toy.grp.scale.set(s, s, s);
      }
      return;
    }
    var p = toy.grp.position;
    p.x += toy.vel.x * dt; p.z += toy.vel.z * dt;
    var friction = Math.pow(0.42, dt); /* плавное торможение */
    toy.vel.multiplyScalar(friction);
    if (toy.vel.lengthSq() < 0.0004) toy.vel.set(0, 0, 0);
    if (p.x < -BX + toy.radius) { p.x = -BX + toy.radius; toy.vel.x = Math.abs(toy.vel.x) * 0.82; if (Math.abs(toy.vel.x) > 0.7) thud(); }
    if (p.x > BX - toy.radius) { p.x = BX - toy.radius; toy.vel.x = -Math.abs(toy.vel.x) * 0.82; if (Math.abs(toy.vel.x) > 0.7) thud(); }
    if (p.z < -BZ + toy.radius) { p.z = -BZ + toy.radius; toy.vel.z = Math.abs(toy.vel.z) * 0.82; if (Math.abs(toy.vel.z) > 0.7) thud(); }
    if (p.z > BZ - toy.radius) { p.z = BZ - toy.radius; toy.vel.z = -Math.abs(toy.vel.z) * 0.82; if (Math.abs(toy.vel.z) > 0.7) thud(); }
    p.y = FLOOR_Y + toy.yOff;
    /* качение */
    var sp = toy.vel.length();
    if (sp > 0.05) {
      var axis = new THREE.Vector3(toy.vel.z / sp, 0, -toy.vel.x / sp);
      toy.grp.rotateOnWorldAxis(axis, sp * dt / Math.max(toy.radius, 0.1));
    }
    if (toy.type === 'yarn') {
      toy.trail.pop();
      toy.trail.unshift(new THREE.Vector3(p.x, FLOOR_Y + 0.06, p.z));
      var attr = toy.line.geometry.getAttribute('position');
      for (var i = 0; i < toy.trail.length; i++) attr.setXYZ(i, toy.trail[i].x, toy.trail[i].y, toy.trail[i].z);
      attr.needsUpdate = true;
      toy.line.geometry.setDrawRange(0, toy.trail.length);
    }
  }

  /* ================= указатель (палец / мышь) ================= */
  var raycaster = new THREE.Raycaster();
  var floorPlane = new THREE.Plane(new THREE.Vector3(0, 1, 0), -FLOOR_Y);
  function pointerToFloor(ev) {
    var r = canvas.getBoundingClientRect();
    var ndc = new THREE.Vector2(((ev.clientX - r.left) / r.width) * 2 - 1, -((ev.clientY - r.top) / r.height) * 2 + 1);
    raycaster.setFromCamera(ndc, camera);
    var out = new THREE.Vector3();
    if (raycaster.ray.intersectPlane(floorPlane, out)) {
      out.x = clamp(out.x, -BX + 0.5, BX - 0.5);
      out.z = clamp(out.z, -BZ + 0.5, BZ - 0.5);
      return out;
    }
    return null;
  }
  canvas.addEventListener('pointerdown', function (ev) {
    ensureAudio();
    $('hint').classList.add('gone');
    var p = pointerToFloor(ev); if (!p) return;
    pointerHeld = true; hasPointer = true; pointerPoint.copy(p);
    canvas.setPointerCapture(ev.pointerId);
    /* ткнули в игрушку — крыска играет с ней */
    for (var i = 0; i < toys.length; i++) {
      var toy = toys[i];
      if (toy.hiddenT > 0) continue;
      if (Math.hypot(toy.grp.position.x - p.x, toy.grp.position.z - p.z) < 0.85) {
        targetToy = toy; state = 'chase'; sayToy(toy); return;
      }
    }
    /* ткнули в саму крыску — она счастливо подпрыгивает */
    if (Math.hypot(rat.position.x - p.x, rat.position.z - p.z) < 0.95) {
      hopT = 0.0001; squeak(); buzz(20);
      spawnHearts(rat.position, 4);
      say(pick(['🐀 Писк!', '❤️ Щекотно!', '🐀 Ещё!']));
      return;
    }
    state = 'toPointer';
    say('🐀 Бегу!');
  });
  canvas.addEventListener('pointermove', function (ev) {
    if (!pointerHeld) return;
    var p = pointerToFloor(ev); if (!p) return;
    hasPointer = true; pointerPoint.copy(p);
    if (state !== 'chase' && state !== 'nibble') state = 'toPointer';
  });
  function pointerUp() { pointerHeld = false; }
  canvas.addEventListener('pointerup', pointerUp);
  canvas.addEventListener('pointercancel', pointerUp);

  /* ================= кнопки ================= */
  var paused = false, killed = false;
  function setPaused(v, silent) {
    paused = v;
    $('pauseBadge').classList.toggle('hidden', !v);
    $('btnPause').innerHTML = v ? '▶<small>Играть</small>' : '⏸<small>Пауза</small>';
    $('btnPause').classList.toggle('on', v);
    $('btnNotifPause').textContent = v ? '▶ Играть' : '⏸ Пауза';
    if (!silent) { if (v) say('⏸ Отдыхаю'); else { say('🐀 Снова бегу!'); squeakToneResume(); } }
  }
  function squeakToneResume() { tone(1700, 2500, 0.12, 'sine', 0.08); }
  $('btnPause').addEventListener('click', function () { ensureAudio(); setPaused(!paused); });
  $('btnNotifPause').addEventListener('click', function () { ensureAudio(); setPaused(!paused); });

  $('btnCheese').addEventListener('click', function () {
    ensureAudio();
    cheese.hiddenT = 0; cheese.grp.visible = true;
    cheese.grp.scale.set(1, 1, 1); cheese.biteT = 0;
    var a = heading + rr(-0.7, 0.7);
    var nx = clamp(rat.position.x + Math.cos(a) * 2.2, -BX + 1, BX - 1);
    var nz = clamp(rat.position.z - Math.sin(a) * 2.2, -BZ + 1.2, BZ - 1.2);
    cheese.grp.position.set(nx, FLOOR_Y, nz);
    targetToy = cheese; state = 'chase';
    say('🧀 Сыр!');
  });
  $('btnNotifCheese').addEventListener('click', function () { $('btnCheese').click(); });
  $('btnYarn').addEventListener('click', function () { ensureAudio(); throwToy(yarn, 4.6); targetToy = yarn; state = 'chase'; });
  $('btnBell').addEventListener('click', function () { ensureAudio(); throwToy(bell, 4.2); targetToy = bell; state = 'chase'; });

  var furIdx = 0;
  $('btnColor').addEventListener('click', function () {
    furIdx = (furIdx + 1) % FURS.length;
    furMat.color.setHex(FURS[furIdx].fur);
    bellyMat.color.setHex(FURS[furIdx].belly);
    say('🎨 Я теперь ' + pick(['серая 🩶', 'белая 🤍', 'рыжая 🧡', 'тёмная 🤎', 'розовая 🩷']).split(' ')[0] + '!');
    squeak(); spawnHearts(rat.position, 2);
  });
  $('btnSound').addEventListener('click', function () {
    soundOn = !soundOn;
    this.innerHTML = soundOn ? '🔊<small>Писк</small>' : '🔇<small>Тихо</small>';
    if (soundOn) squeak();
  });

  /* уведомление: показать/спрятать (на телефоне с APK оно настоящее, из шторки) */
  function showNotif() { $('notifCard').classList.remove('hidden'); }
  function hideNotif() { $('notifCard').classList.add('hidden'); }
  $('btnNotif').addEventListener('click', showNotif);
  $('btnNotifClose').addEventListener('click', hideNotif);
  setTimeout(showNotif, 1400);

  /* ======= ВЫКЛЮЧЕНИЕ КРЫСКИ (главная кнопка пользователя) ======= */
  function killRat() {
    if (killed) return;
    killed = true;
    try { if (audioCtx) audioCtx.suspend(); } catch (e) {}
    buzz(40);
    renderer.setAnimationLoop(null);
    rat.visible = false;
    tailSegs.forEach(function (s) { s.visible = false; });
    hearts.forEach(function (h) { h.s.visible = false; h.life = 0; });
    hideNotif();
    $('offScreen').classList.remove('hidden');
    $('pauseBadge').classList.add('hidden');
  }
  function wakeRat() {
    killed = false;
    rat.visible = true;
    tailSegs.forEach(function (s) { s.visible = true; });
    $('offScreen').classList.add('hidden');
    lastT = performance.now();
    renderer.setAnimationLoop(loop);
    ensureAudio(); squeak();
    say('🐀 Проснулась!');
    if (state === 'nibble') state = 'wander';
  }
  $('btnKillTop').addEventListener('click', killRat);
  $('btnNotifKill').addEventListener('click', killRat);
  $('btnWake').addEventListener('click', wakeRat);
  window.addEventListener('keydown', function (ev) {
    if (ev.key === 'Escape') { if (killed) wakeRat(); else killRat(); }
    if (ev.key === ' ' && !killed) { ev.preventDefault(); setPaused(!paused); }
  });

  /* ================= цикл ================= */
  var lastT = performance.now(), fpsFrames = 0, fpsTime = 0;
  function loop(nowMs) {
    var dt = clamp((nowMs - lastT) / 1000, 0, 0.05);
    lastT = nowMs;
    var t = nowMs / 1000;
    if (!paused && !killed) {
      updateRat(dt, t);
      toys.forEach(function (toy) { updateToy(toy, dt, t); });
      hearts.forEach(function (h) {
        if (h.life <= 0) return;
        h.life -= dt;
        h.s.position.addScaledVector(h.vel, dt);
        h.s.material.opacity = clamp(h.life, 0, 1);
        if (h.life <= 0) h.s.visible = false;
      });
    }
    /* мысль крыски висит над её головой в 3D */
    if (nowMs < fxUntil) {
      _proj.copy(rat.position); _proj.y += 1.9;
      _proj.project(camera);
      fxEl.style.left = ((_proj.x * 0.5 + 0.5) * window.innerWidth) + 'px';
      fxEl.style.top = ((-_proj.y * 0.5 + 0.5) * window.innerHeight) + 'px';
    }
    renderer.render(scene, camera);

    /* FPS + автоснижение разрешения, если телефон греется/тормозит */
    fpsFrames++; fpsTime += dt;
    if (fpsTime >= 0.75) {
      var fps = Math.round(fpsFrames / fpsTime);
      $('statFps').textContent = fps + ' fps';
      if (fps < 42 && pixelRatio > 1.01) {
        pixelRatio = Math.max(1, pixelRatio - 0.25);
        renderer.setPixelRatio(pixelRatio);
      }
      fpsFrames = 0; fpsTime = 0;
    }
  }
  renderer.setAnimationLoop(loop);

  window.addEventListener('resize', function () {
    camera.aspect = window.innerWidth / window.innerHeight;
    camera.updateProjectionMatrix();
    renderer.setSize(window.innerWidth, window.innerHeight);
  });

  /* первый визит — сразу побежали за сыром */
  setTimeout(function () { say('🐀 Привет! Я Пискля!'); }, 600);
})();
