// Реальный 3D-движок арены и роботов «ГЛАДИАТОРЫ 3D» на Three.js:
// Мгновенные процедурные DataTexture (< 2 мс без ожидания загрузки и без чёрных PBR-отражений!), яркий студийный свет, тени, лава и 3D-анимация всех узлов
import * as THREE from 'three';

function createPrng(seed = 2026) {
  let a = seed >>> 0;
  return function next() {
    a = (a + 0x6D2B79F5) >>> 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

// Мгновенная генерация текстуры бронеплит арены в чистом Uint8Array (< 1.2 мс, 0 DOM-холстов, 100% защита от чёрных текстур на любых GPU!)
let cachedDeckTex = null;
let cachedLavaTex = null;
let cachedArmorTex = null;
let cachedStadiumArmorTex = null;

function makeDeckTexture() {
  if (cachedDeckTex) return cachedDeckTex;
  const size = 256;
  const data = new Uint8Array(size * size * 4);
  const half = (size - 1) * 0.5;

  for (let y = 0; y < size; y++) {
    for (let x = 0; x < size; x++) {
      const dx = (x - half) / half;
      const dy = (y - half) / half;
      const rn = Math.hypot(dx, dy);

      // Светлая стальная бронеплита с фасками и заклёпками
      const tileX = x & 31;
      const tileY = y & 31;
      const checker = (((x >> 5) + (y >> 5)) & 1) ? 10 : 0;
      const grain = ((x * 17 + y * 31) & 7) - 3;
      let r = 82 + checker + grain;
      let g = 104 + checker + grain;
      let b = 136 + checker + grain;

      if (tileX === 0 || tileY === 0) {
        r = 48; g = 64; b = 88;
      } else if (tileX === 1 || tileY === 1) {
        r = 128; g = 156; b = 194;
      } else if ((tileX === 4 || tileX === 27) && (tileY === 4 || tileY === 27)) {
        r = 182; g = 206; b = 234;
      }

      // Неоновое голубое центральное кольцо Колизея
      if (Math.abs(rn - 0.14) < 0.016 || Math.abs(rn - 0.42) < 0.018) {
        r = 56; g = 212; b = 255;
      }

      // Пунктирное золотое тактическое кольцо
      if (Math.abs(rn - 0.72) < 0.016) {
        const ang = Math.atan2(dy, dx) + Math.PI;
        if (((ang / (Math.PI * 2)) * 28 | 0) % 2 === 0) {
          r = 254; g = 204; b = 48;
        }
      }

      // Яркая жёлто-графитовая полоса опасности у кромки обрыва!
      if (rn >= 0.87 && rn <= 1.02) {
        const ang = Math.atan2(dy, dx) + Math.PI;
        const stripe = (((ang / (Math.PI * 2)) * 40 + (rn - 0.87) * 14) | 0) & 1;
        if (stripe === 0) {
          r = 252; g = 188; b = 24;
        } else {
          r = 44; g = 56; b = 76;
        }
      }

      const idx = (y * size + x) * 4;
      data[idx] = r;
      data[idx + 1] = g;
      data[idx + 2] = b;
      data[idx + 3] = 255;
    }
  }

  const tex = new THREE.DataTexture(data, size, size, THREE.RGBAFormat);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.magFilter = THREE.LinearFilter;
  tex.minFilter = THREE.LinearFilter;
  tex.generateMipmaps = false;
  tex.needsUpdate = true;
  tex.userData.shared = true;
  cachedDeckTex = tex;
  return tex;
}

function makeLavaTexture() {
  if (cachedLavaTex) return cachedLavaTex;
  const size = 128;
  const data = new Uint8Array(size * size * 4);
  const tau = Math.PI * 2;

  for (let y = 0; y < size; y++) {
    const v = (y / size) * tau;
    for (let x = 0; x < size; x++) {
      const u = (x / size) * tau;
      // Бесшовные огненные потоки магмы
      const w1 = Math.sin(u * 2 + Math.cos(v * 2) * 1.4);
      const w2 = Math.cos(v * 3 - Math.sin(u * 2) * 1.3);
      const w3 = Math.sin((u + v) * 4);
      const heat = Math.max(0, Math.min(1, 0.52 + 0.24 * w1 + 0.18 * w2 + 0.12 * w3));

      let r, g, b;
      if (heat > 0.76) {
        const k = (heat - 0.76) / 0.24;
        r = 255;
        g = Math.round(168 + k * 78);
        b = Math.round(32 + k * 75);
      } else if (heat > 0.42) {
        const k = (heat - 0.42) / 0.34;
        r = Math.round(202 + k * 53);
        g = Math.round(58 + k * 110);
        b = Math.round(16 + k * 16);
      } else {
        const k = heat / 0.42;
        r = Math.round(112 + k * 90);
        g = Math.round(26 + k * 32);
        b = 18;
      }

      const idx = (y * size + x) * 4;
      data[idx] = r;
      data[idx + 1] = g;
      data[idx + 2] = b;
      data[idx + 3] = 255;
    }
  }

  const tex = new THREE.DataTexture(data, size, size, THREE.RGBAFormat);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.wrapS = THREE.RepeatWrapping;
  tex.wrapT = THREE.RepeatWrapping;
  tex.repeat.set(5, 5);
  tex.magFilter = THREE.LinearFilter;
  tex.minFilter = THREE.LinearFilter;
  tex.generateMipmaps = false;
  tex.needsUpdate = true;
  tex.userData.shared = true;
  cachedLavaTex = tex;
  return tex;
}

function buildArmorPlatePixels(size) {
  const data = new Uint8Array(size * size * 4);
  for (let y = 0; y < size; y++) {
    for (let x = 0; x < size; x++) {
      // Светлая шлифованная бронесталь со швами и заклёпками (умножается на цвет краски робота без затемнения!)
      const brushed = ((x * 7 + y * 3) & 7) - 3;
      let v = 240 + brushed;
      const bx = x & 31;
      const by = y & 31;
      if (bx === 0 || by === 0) v = 190;
      else if (bx === 1 || by === 1) v = 255;
      else if ((bx === 4 || bx === 27) && (by === 4 || by === 27)) v = 210;

      const c = Math.max(180, Math.min(255, v));
      const idx = (y * size + x) * 4;
      data[idx] = c;
      data[idx + 1] = c;
      data[idx + 2] = Math.min(255, c + 4);
      data[idx + 3] = 255;
    }
  }
  return data;
}

function makeArmorPlateTexture() {
  if (cachedArmorTex) return cachedArmorTex;
  const size = 64;
  const tex = new THREE.DataTexture(buildArmorPlatePixels(size), size, size, THREE.RGBAFormat);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.wrapS = THREE.RepeatWrapping;
  tex.wrapT = THREE.RepeatWrapping;
  tex.magFilter = THREE.LinearFilter;
  tex.minFilter = THREE.LinearFilter;
  tex.generateMipmaps = false;
  tex.needsUpdate = true;
  tex.userData.shared = true;
  cachedArmorTex = tex;
  return tex;
}

function makeStadiumArmorTexture() {
  if (cachedStadiumArmorTex) return cachedStadiumArmorTex;
  const size = 64;
  // Отдельный буфер DataTexture (без .clone()), чтобы WebGL2 гарантированно выделил texStorage2D!
  const tex = new THREE.DataTexture(buildArmorPlatePixels(size), size, size, THREE.RGBAFormat);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.wrapS = THREE.RepeatWrapping;
  tex.wrapT = THREE.RepeatWrapping;
  tex.repeat.set(12, 3);
  tex.magFilter = THREE.LinearFilter;
  tex.minFilter = THREE.LinearFilter;
  tex.generateMipmaps = false;
  tex.needsUpdate = true;
  tex.userData.shared = true;
  cachedStadiumArmorTex = tex;
  return tex;
}

// Сборка детализированного 3D-робота с подвижными узлами (яркие текстуры бронестали без зависимости от PBR-окружения!)
function buildRobot3D(loadout, paintHex = '#0ea5e9', isBoss = false) {
  const root = new THREE.Group();
  const scale = isBoss ? 1.24 : 1.0;
  root.scale.setScalar(scale);

  const armorTex = makeArmorPlateTexture();
  const mainMat = new THREE.MeshPhongMaterial({
    color: paintHex,
    map: armorTex,
    specular: '#e0f2fe',
    shininess: 78
  });
  const darkSteel = new THREE.MeshPhongMaterial({
    color: '#526580',
    map: armorTex,
    specular: '#cbd5e1',
    shininess: 64
  });
  const chromeMat = new THREE.MeshPhongMaterial({
    color: '#e2e8f0',
    map: armorTex,
    specular: '#ffffff',
    shininess: 115
  });
  const rubberMat = new THREE.MeshPhongMaterial({
    color: '#374458',
    specular: '#64748b',
    shininess: 18
  });
  const hazardMat = new THREE.MeshPhongMaterial({
    color: '#fbbf24',
    map: armorTex,
    specular: '#fef08a',
    shininess: 68
  });
  const neonMat = new THREE.MeshPhongMaterial({
    color: isBoss ? '#fb7185' : '#38bdf8',
    emissive: isBoss ? '#e11d48' : '#0284c7',
    emissiveIntensity: 1.45,
    shininess: 90
  });
  const reactorMat = new THREE.MeshPhongMaterial({
    color: '#38bdf8',
    emissive: '#0ea5e9',
    emissiveIntensity: 1.4,
    shininess: 90
  });

  const body = new THREE.Group();
  root.add(body);

  const addMesh = (parent, geo, mat, x, y, z, rx = 0, ry = 0, rz = 0, castSh = true) => {
    const m = new THREE.Mesh(geo, mat);
    m.position.set(x, y, z);
    if (rx || ry || rz) m.rotation.set(rx, ry, rz);
    m.castShadow = castSh;
    m.receiveShadow = castSh;
    parent.add(m);
    return m;
  };

  // ==================== 1. ХОДОВАЯ ЧАСТЬ (CHASSIS) С ПОЛНОЙ 3D-АНИМАЦИЕЙ ====================
  const wheels = [];
  const steerPivots = [];
  const trackPadsL = [];
  const trackPadsR = [];
  const spiderLegs = [];
  const hoverRings = [];
  let hoverGlow = null;

  if (loadout.chassis === 'wheels') {
    // Скошенный бронекорпус багги
    addMesh(body, new THREE.BoxGeometry(1.36, 0.46, 1.86), mainMat, 0, 0.50, 0);
    addMesh(body, new THREE.BoxGeometry(1.12, 0.26, 1.24), darkSteel, 0, 0.80, -0.10);
    // 4 широких внедорожных колеса с поворотными кулаками спереди, спицами и грунтозацепами!
    const wheelOffsets = [[-0.86, 0.42, 0.68, true], [0.86, 0.42, 0.68, true], [-0.86, 0.42, -0.68, false], [0.86, 0.42, -0.68, false]];
    for (const [wx, wy, wz, isFront] of wheelOffsets) {
      const steer = new THREE.Group();
      steer.position.set(wx, wy, wz);
      body.add(steer);
      if (isFront) steerPivots.push(steer);

      const wg = new THREE.Group();
      steer.add(wg);
      addMesh(wg, new THREE.CylinderGeometry(0.42, 0.42, 0.34, 18), rubberMat, 0, 0, 0, 0, 0, Math.PI / 2);
      addMesh(wg, new THREE.CylinderGeometry(0.25, 0.25, 0.36, 12), chromeMat, 0, 0, 0, 0, 0, Math.PI / 2);
      // Яркая спица диска + 8 грунтозацепов (мелкие детали без лишнего прохода shadowMap!)
      addMesh(wg, new THREE.BoxGeometry(0.38, 0.44, 0.08), hazardMat, 0, 0, 0, 0, 0, 0, false);
      for (let t = 0; t < 8; t++) {
        const a = (t / 8) * Math.PI * 2;
        addMesh(wg, new THREE.BoxGeometry(0.36, 0.07, 0.11), chromeMat, 0, Math.cos(a) * 0.42, Math.sin(a) * 0.42, a, 0, 0, false);
      }
      wheels.push(wg);
      // Пружина подвески
      addMesh(body, new THREE.CylinderGeometry(0.06, 0.06, 0.38, 8), hazardMat, wx * 0.78, 0.56, wz, 0, 0, wx > 0 ? 0.35 : -0.35, false);
    }
  } else if (loadout.chassis === 'tracks') {
    // Тяжёлый танковый корпус + 2 гусеничные ленты с бегущими 3D-траками и зубчатыми катками!
    addMesh(body, new THREE.BoxGeometry(1.48, 0.54, 2.04), mainMat, 0, 0.52, 0);
    addMesh(body, new THREE.BoxGeometry(1.24, 0.28, 1.46), darkSteel, 0, 0.86, -0.08);
    const sharedPadGeo = new THREE.BoxGeometry(0.40, 0.07, 0.18);
    for (const side of [-0.90, 0.90]) {
      addMesh(body, new THREE.BoxGeometry(0.32, 0.42, 1.92), rubberMat, side, 0.33, 0);
      addMesh(body, new THREE.BoxGeometry(0.42, 0.16, 2.14), mainMat, side, 0.60, 0);
      // 5 катков со спицами в отдельных Group (без блокировки осей Эйлера!)
      for (let k = -2; k <= 2; k++) {
        const wPivot = new THREE.Group();
        wPivot.position.set(side, 0.27, k * 0.44);
        body.add(wPivot);
        addMesh(wPivot, new THREE.CylinderGeometry(0.23, 0.23, 0.38, 12), darkSteel, 0, 0, 0, 0, 0, Math.PI / 2, false);
        addMesh(wPivot, new THREE.BoxGeometry(0.40, 0.36, 0.07), hazardMat, 0, 0, 0, 0, 0, 0, false);
        addMesh(wPivot, new THREE.BoxGeometry(0.40, 0.07, 0.36), chromeMat, 0, 0, 0, 0, 0, 0, false);
        wheels.push(wPivot);
      }
      // 14 подвижных стальных траков гусеницы (общая геометрия, без лишних теней!)
      const padArr = side < 0 ? trackPadsL : trackPadsR;
      for (let p = 0; p < 14; p++) {
        const pad = addMesh(
          body,
          sharedPadGeo,
          p % 2 === 0 ? chromeMat : hazardMat,
          side, 0.54, 0,
          0, 0, 0,
          false
        );
        padArr.push({ mesh: pad, baseU: p / 14, side });
      }
    }
  } else if (loadout.chassis === 'spider') {
    // Шестигранное ядро меха-паука + 4 суставчатые шагающие лапы с гидроприводами!
    addMesh(body, new THREE.CylinderGeometry(0.86, 0.96, 0.54, 8), mainMat, 0, 0.68, 0);
    addMesh(body, new THREE.CylinderGeometry(0.62, 0.74, 0.26, 8), darkSteel, 0, 0.98, 0);
    const legAngles = [Math.PI * 0.24, -Math.PI * 0.24, Math.PI * 0.76, -Math.PI * 0.76];
    legAngles.forEach((ang, idx) => {
      const hip = new THREE.Group();
      hip.position.set(Math.sin(ang) * 0.78, 0.62, Math.cos(ang) * 0.78);
      hip.rotation.y = ang;
      body.add(hip);

      addMesh(hip, new THREE.SphereGeometry(0.20, 10, 10), neonMat, 0, 0, 0);
      const thigh = new THREE.Group();
      hip.add(thigh);
      addMesh(thigh, new THREE.BoxGeometry(0.20, 0.20, 0.84), mainMat, 0, 0.16, 0.40, -0.35, 0, 0);
      addMesh(thigh, new THREE.CylinderGeometry(0.06, 0.06, 0.68, 8), hazardMat, 0, 0.28, 0.36, Math.PI * 0.36, 0, 0);

      const knee = new THREE.Group();
      knee.position.set(0, 0.30, 0.76);
      thigh.add(knee);
      addMesh(knee, new THREE.SphereGeometry(0.16, 10, 10), hazardMat, 0, 0, 0);
      addMesh(knee, new THREE.ConeGeometry(0.16, 0.94, 8), chromeMat, 0, -0.44, 0.18, Math.PI - 0.25, 0, 0);

      // Диагональная походка: левая передняя (0) шагает синхронно с правой задней (3)!
      const diagPhase = (idx === 0 || idx === 3) ? 0 : Math.PI;
      spiderLegs.push({ hip, thigh, knee, baseYaw: ang, phase: diagPhase });
    });
  } else {
    // Футуристичный магнитный ХОВЕР с 4 вращающимися турбинами-антигравами!
    addMesh(body, new THREE.CylinderGeometry(0.95, 1.18, 0.42, 8), mainMat, 0, 0.62, 0);
    addMesh(body, new THREE.BoxGeometry(1.16, 0.24, 1.68), darkSteel, 0, 0.84, -0.06);
    const thrusters = [[-0.72, 0.36, 0.70], [0.72, 0.36, 0.70], [-0.72, 0.36, -0.70], [0.72, 0.36, -0.70]];
    for (const [tx, ty, tz] of thrusters) {
      const fanGroup = new THREE.Group();
      fanGroup.position.set(tx, ty, tz);
      body.add(fanGroup);
      addMesh(fanGroup, new THREE.TorusGeometry(0.30, 0.07, 10, 18), darkSteel, 0, 0, 0, Math.PI / 2, 0, 0);
      addMesh(fanGroup, new THREE.BoxGeometry(0.52, 0.05, 0.10), hazardMat, 0, 0, 0);
      addMesh(fanGroup, new THREE.BoxGeometry(0.10, 0.05, 0.52), chromeMat, 0, 0, 0);
      addMesh(fanGroup, new THREE.CylinderGeometry(0.20, 0.20, 0.05, 14), neonMat, 0, -0.03, 0);
      hoverRings.push(fanGroup);
    }
    hoverGlow = new THREE.PointLight(isBoss ? 0xf43f5e : 0x38bdf8, 2.4, 5.0);
    hoverGlow.position.set(0, 0.25, 0);
    body.add(hoverGlow);
  }

  // Светящийся визор спереди (+Z) и энергетическое ядро реактора сзади (-Z)
  addMesh(body, new THREE.BoxGeometry(0.76, 0.11, 0.10), neonMat, 0, 0.84, 0.86);
  const reactorCore = addMesh(body, new THREE.CylinderGeometry(0.24, 0.24, 0.32, 14), reactorMat, 0, 0.78, -0.82, Math.PI / 2, 0, 0);

  // ==================== 2. НОСОВОЕ ОРУЖИЕ БЛИЖНЕГО БОЯ (+Z) С БОЕВОЙ АНИМАЦИЕЙ ====================
  const meleePivot = new THREE.Group();
  body.add(meleePivot);
  let sawBlade = null;
  let flipperPiston = null;
  let hammerFlame = null;
  let harpoonHead = null;
  let harpoonCable = null;

  if (loadout.melee === 'saw') {
    meleePivot.position.set(0, 0.46, 0.92);
    addMesh(meleePivot, new THREE.BoxGeometry(0.14, 0.14, 0.76), hazardMat, -0.34, 0, 0.26);
    addMesh(meleePivot, new THREE.BoxGeometry(0.14, 0.14, 0.76), hazardMat, 0.34, 0, 0.26);
    sawBlade = new THREE.Group();
    sawBlade.position.set(0, 0, 0.62);
    meleePivot.add(sawBlade);
    addMesh(sawBlade, new THREE.CylinderGeometry(0.72, 0.72, 0.07, 24), chromeMat, 0, 0, 0);
    addMesh(sawBlade, new THREE.CylinderGeometry(0.24, 0.24, 0.15, 14), hazardMat, 0, 0, 0);
    addMesh(sawBlade, new THREE.BoxGeometry(1.32, 0.10, 0.12), darkSteel, 0, 0, 0);
    for (let t = 0; t < 14; t++) {
      const a = (t / 14) * Math.PI * 2;
      addMesh(sawBlade, new THREE.ConeGeometry(0.12, 0.26, 4), hazardMat, Math.sin(a) * 0.72, 0, Math.cos(a) * 0.72, Math.PI / 2, 0, -a - 0.35);
    }
  } else if (loadout.melee === 'flipper') {
    meleePivot.position.set(0, 0.26, 0.88);
    const wedgeGeo = new THREE.ConeGeometry(0.98, 1.08, 4);
    wedgeGeo.rotateY(Math.PI / 4);
    wedgeGeo.scale(1.18, 0.38, 0.98);
    addMesh(meleePivot, wedgeGeo, hazardMat, 0, 0.14, 0.48, Math.PI / 2, 0, 0);
    addMesh(meleePivot, new THREE.BoxGeometry(1.40, 0.09, 0.78), chromeMat, 0, 0.02, 0.44, 0.14, 0, 0);
    // Двойной пневмо-цилиндр под ковшом, выстреливающий вверх при подбросе!
    flipperPiston = addMesh(body, new THREE.CylinderGeometry(0.10, 0.12, 0.46, 10), chromeMat, 0, 0.34, 1.05, 0.25, 0, 0);
  } else if (loadout.melee === 'hammer') {
    meleePivot.position.set(0, 0.94, 0.14);
    addMesh(meleePivot, new THREE.BoxGeometry(0.15, 0.15, 1.38), chromeMat, 0, 0.28, 0.58, -0.28, 0, 0);
    addMesh(meleePivot, new THREE.CylinderGeometry(0.30, 0.30, 0.84, 12), hazardMat, 0, 0.46, 1.18, 0, 0, Math.PI / 2);
    addMesh(meleePivot, new THREE.CylinderGeometry(0.33, 0.33, 0.15, 12), chromeMat, -0.43, 0.46, 1.18, 0, 0, Math.PI / 2);
    addMesh(meleePivot, new THREE.CylinderGeometry(0.33, 0.33, 0.15, 12), chromeMat, 0.43, 0.46, 1.18, 0, 0, Math.PI / 2);
    // Огненная струя реактивного ускорителя на обухе молота во время удара!
    const hFlameMat = new THREE.MeshBasicMaterial({ color: '#fb923c', transparent: true, opacity: 0.95 });
    hammerFlame = new THREE.Mesh(new THREE.ConeGeometry(0.24, 0.95, 10), hFlameMat);
    hammerFlame.position.set(0, 0.92, 1.18);
    hammerFlame.visible = false;
    meleePivot.add(hammerFlame);
  } else {
    // Выстреливающий магнитный гарпун с натяжным энергетическим тросом!
    meleePivot.position.set(0, 0.54, 0.88);
    addMesh(meleePivot, new THREE.BoxGeometry(0.48, 0.24, 0.58), darkSteel, 0, 0, 0.18);
    harpoonCable = addMesh(meleePivot, new THREE.CylinderGeometry(0.04, 0.04, 1.0, 8), neonMat, 0, 0, 0.55, Math.PI / 2, 0, 0);
    harpoonHead = new THREE.Group();
    harpoonHead.position.set(0, 0, 0.72);
    meleePivot.add(harpoonHead);
    addMesh(harpoonHead, new THREE.ConeGeometry(0.23, 0.72, 6), chromeMat, 0, 0, 0, Math.PI / 2, 0, 0);
    addMesh(harpoonHead, new THREE.BoxGeometry(0.44, 0.07, 0.18), hazardMat, 0, 0, -0.18);
  }

  // ==================== 3. ВЕРХНЯЯ ПОВОРОТНАЯ ТУРЕЛЬ + ДУЛЬНАЯ ВСПЫШКА ====================
  const turret = new THREE.Group();
  turret.position.set(0, 0.98, -0.06);
  body.add(turret);
  addMesh(turret, new THREE.CylinderGeometry(0.36, 0.44, 0.18, 14), darkSteel, 0, 0.06, 0);

  const barrelGroup = new THREE.Group();
  turret.add(barrelGroup);

  let muzzleTipZ = 0.95;
  let teslaOrb = null;

  if (loadout.ranged === 'shotgun') {
    addMesh(barrelGroup, new THREE.BoxGeometry(0.56, 0.26, 0.54), mainMat, 0, 0.22, 0);
    addMesh(barrelGroup, new THREE.CylinderGeometry(0.11, 0.11, 0.88, 12), darkSteel, -0.16, 0.22, 0.44, Math.PI / 2, 0, 0);
    addMesh(barrelGroup, new THREE.CylinderGeometry(0.11, 0.11, 0.88, 12), darkSteel, 0.16, 0.22, 0.44, Math.PI / 2, 0, 0);
    muzzleTipZ = 0.96;
  } else if (loadout.ranged === 'plasma') {
    addMesh(barrelGroup, new THREE.SphereGeometry(0.30, 14, 14), mainMat, 0, 0.24, -0.04);
    addMesh(barrelGroup, new THREE.CylinderGeometry(0.13, 0.16, 0.86, 14), darkSteel, 0, 0.24, 0.42, Math.PI / 2, 0, 0);
    addMesh(barrelGroup, new THREE.TorusGeometry(0.17, 0.04, 8, 16), neonMat, 0, 0.24, 0.36);
    addMesh(barrelGroup, new THREE.TorusGeometry(0.17, 0.04, 8, 16), neonMat, 0, 0.24, 0.62);
    muzzleTipZ = 0.94;
  } else if (loadout.ranged === 'railgun') {
    addMesh(barrelGroup, new THREE.BoxGeometry(0.44, 0.28, 0.68), darkSteel, 0, 0.24, -0.08);
    addMesh(barrelGroup, new THREE.BoxGeometry(0.08, 0.14, 1.54), chromeMat, -0.14, 0.24, 0.58);
    addMesh(barrelGroup, new THREE.BoxGeometry(0.08, 0.14, 1.54), chromeMat, 0.14, 0.24, 0.58);
    addMesh(barrelGroup, new THREE.BoxGeometry(0.10, 0.08, 1.38), neonMat, 0, 0.24, 0.52);
    muzzleTipZ = 1.42;
  } else {
    // ЭМИ-катушка Теслы с пульсирующей сферой разряда
    addMesh(barrelGroup, new THREE.CylinderGeometry(0.16, 0.24, 0.54, 12), chromeMat, 0, 0.32, 0);
    addMesh(barrelGroup, new THREE.TorusGeometry(0.34, 0.05, 8, 20), neonMat, 0, 0.38, 0, Math.PI / 2, 0, 0);
    teslaOrb = addMesh(barrelGroup, new THREE.SphereGeometry(0.20, 14, 14), neonMat, 0, 0.62, 0);
    muzzleTipZ = 0.35;
  }

  const muzzleMat = new THREE.MeshBasicMaterial({
    color: loadout.ranged === 'plasma' ? '#c084fc' : (loadout.ranged === 'railgun' ? '#38bdf8' : '#fde047'),
    transparent: true,
    opacity: 0.95
  });
  const muzzleFlash = new THREE.Mesh(new THREE.ConeGeometry(0.28, 0.78, 10), muzzleMat);
  muzzleFlash.rotation.x = Math.PI / 2;
  muzzleFlash.position.set(0, 0.24, muzzleTipZ + 0.32);
  muzzleFlash.visible = false;
  barrelGroup.add(muzzleFlash);

  // ==================== 4. НАВЕСНАЯ БРОНЯ И КУПОЛЬНЫЙ ЩИТ ====================
  const armorGroup = new THREE.Group();
  body.add(armorGroup);
  if (loadout.armor === 'front_wedge') {
    addMesh(armorGroup, new THREE.BoxGeometry(0.86, 0.42, 0.14), hazardMat, -0.36, 0.48, 1.02, 0, 0.28, 0);
    addMesh(armorGroup, new THREE.BoxGeometry(0.86, 0.42, 0.14), hazardMat, 0.36, 0.48, 1.02, 0, -0.28, 0);
  } else if (loadout.armor === 'side_skirts') {
    addMesh(armorGroup, new THREE.BoxGeometry(0.12, 0.44, 1.76), hazardMat, -0.96, 0.46, 0);
    addMesh(armorGroup, new THREE.BoxGeometry(0.12, 0.44, 1.76), hazardMat, 0.96, 0.46, 0);
  } else if (loadout.armor === 'carbon_frame') {
    addMesh(armorGroup, new THREE.BoxGeometry(1.42, 0.08, 0.32), hazardMat, 0, 1.08, -0.88, 0.24, 0, 0);
  }

  const shieldMat = new THREE.MeshPhongMaterial({
    color: '#38bdf8',
    emissive: '#0ea5e9',
    emissiveIntensity: 0.85,
    transparent: true,
    opacity: 0.24,
    shininess: 100
  });
  const shieldBubble = new THREE.Mesh(new THREE.IcosahedronGeometry(1.48, 2), shieldMat);
  shieldBubble.position.set(0, 0.68, 0);
  shieldBubble.visible = loadout.armor === 'dome_shield';
  root.add(shieldBubble);

  // ==================== 5. СПЕЦМОДУЛЬ (UTILITY) И 6. СЕНСОРЫ ИИ (SENSOR) В 3D! ====================
  let repairDrone = null;
  let lidarDish = null;

  if (loadout.utility === 'dash') {
    // Два массивных реактивных сопла ускорителя на корме
    addMesh(body, new THREE.CylinderGeometry(0.14, 0.19, 0.42, 10), chromeMat, -0.36, 0.56, -0.96, Math.PI / 2, 0, 0);
    addMesh(body, new THREE.CylinderGeometry(0.14, 0.19, 0.42, 10), chromeMat, 0.36, 0.56, -0.96, Math.PI / 2, 0, 0);
  } else if (loadout.utility === 'mine') {
    // Кормовой отсек миноукладчика со светящейся боевой миной
    addMesh(body, new THREE.BoxGeometry(0.62, 0.24, 0.32), darkSteel, 0, 0.44, -1.04);
    const mineGlow = new THREE.MeshBasicMaterial({ color: '#ef4444' });
    addMesh(body, new THREE.CylinderGeometry(0.20, 0.20, 0.08, 12), mineGlow, 0, 0.44, -1.20, Math.PI / 2, 0, 0);
  } else if (loadout.utility === 'repair') {
    // Парящий вокруг робота зелёный нано-дрон ремонтник!
    repairDrone = new THREE.Group();
    repairDrone.position.set(0.85, 1.45, -0.45);
    root.add(repairDrone);
    const healMat = new THREE.MeshBasicMaterial({ color: '#34d399' });
    addMesh(repairDrone, new THREE.OctahedronGeometry(0.18, 0), healMat, 0, 0, 0);
    addMesh(repairDrone, new THREE.TorusGeometry(0.28, 0.03, 8, 16), chromeMat, 0, 0, 0, Math.PI / 2, 0, 0);
  } else if (loadout.utility === 'overdrive') {
    // Огненные энергетические крылья-радиаторы форсажа
    const odMat = new THREE.MeshPhongMaterial({ color: '#fb923c', emissive: '#ea580c', emissiveIntensity: 1.3, shininess: 80 });
    addMesh(body, new THREE.BoxGeometry(0.08, 0.44, 0.62), odMat, -0.62, 0.88, -0.68, 0.35, -0.22, -0.35);
    addMesh(body, new THREE.BoxGeometry(0.08, 0.44, 0.62), odMat, 0.62, 0.88, -0.68, 0.35, 0.22, 0.35);
  }

  if (loadout.sensor === 'lidar360') {
    // Вращающаяся 360° тарелка боевого Лидара на макушке башни
    lidarDish = new THREE.Group();
    lidarDish.position.set(0, 0.48, -0.18);
    turret.add(lidarDish);
    addMesh(lidarDish, new THREE.CylinderGeometry(0.04, 0.05, 0.22, 8), chromeMat, 0, 0.08, 0);
    addMesh(lidarDish, new THREE.BoxGeometry(0.38, 0.09, 0.10), neonMat, 0, 0.20, 0);
  } else if (loadout.sensor === 'ballistic') {
    // Двойной лазерный целеуказатель сбоку от ствола турели
    const laserMat = new THREE.MeshBasicMaterial({ color: '#fb7185' });
    addMesh(barrelGroup, new THREE.BoxGeometry(0.14, 0.14, 0.36), darkSteel, 0.30, 0.26, 0.18);
    addMesh(barrelGroup, new THREE.CylinderGeometry(0.04, 0.04, 0.45, 8), laserMat, 0.30, 0.26, 0.44, Math.PI / 2, 0, 0);
  } else if (loadout.sensor === 'hazard_ai') {
    // Передние жёлтые датчики обрыва и пил
    addMesh(body, new THREE.CylinderGeometry(0.03, 0.03, 0.42, 8), chromeMat, -0.56, 0.92, 0.68, 0.32, 0, -0.2);
    addMesh(body, new THREE.CylinderGeometry(0.03, 0.03, 0.42, 8), chromeMat, 0.56, 0.92, 0.68, 0.32, 0, 0.2);
    addMesh(body, new THREE.SphereGeometry(0.07, 8, 8), hazardMat, -0.60, 1.12, 0.74);
    addMesh(body, new THREE.SphereGeometry(0.07, 8, 8), hazardMat, 0.60, 1.12, 0.74);
  }

  // Пламя реактивного рывка сзади
  const flameMat = new THREE.MeshBasicMaterial({ color: '#fde047', transparent: true, opacity: 0.9 });
  const flameL = new THREE.Mesh(new THREE.ConeGeometry(0.18, 0.85, 10), flameMat);
  const flameR = new THREE.Mesh(new THREE.ConeGeometry(0.18, 0.85, 10), flameMat);
  flameL.rotation.x = -Math.PI / 2;
  flameR.rotation.x = -Math.PI / 2;
  flameL.position.set(-0.36, 0.56, -1.32);
  flameR.position.set(0.36, 0.56, -1.32);
  flameL.visible = false;
  flameR.visible = false;
  body.add(flameL, flameR);

  const sig = JSON.stringify({ loadout, paintHex, isBoss });

  return {
    root,
    body,
    sig,
    mainMat,
    neonMat,
    smokeAccum: 0,
    wheels,
    steerPivots,
    trackPadsL,
    trackPadsR,
    spiderLegs,
    hoverRings,
    hoverGlow,
    sawBlade,
    flipperPiston,
    hammerFlame,
    harpoonHead,
    harpoonCable,
    meleePivot,
    turret,
    barrelGroup,
    muzzleFlash,
    teslaOrb,
    armorGroup,
    shieldBubble,
    shieldMat,
    reactorCore,
    reactorMat,
    repairDrone,
    lidarDish,
    flameL,
    flameR,
    meleeKind: loadout.melee,
    chassisKind: loadout.chassis,
    swingTimer: 0,
    recoilTimer: 0,
    hitJolt: 0,
    walkPhase: 0,
    trackPhaseL: 0,
    trackPhaseR: 0,
    animClock: 0,
    demoTimer: 1.1,
    prevHp: -1,
    prevMeleeCd: 0,
    prevVisSwingCd: 0,
    prevRangedCd: 0,
    prevYaw: 0,
    prevFwdSpeed: 0,
    smoothPitch: 0,
    smoothRoll: 0
  };
}

function disposeHierarchy(rootObj) {
  if (!rootObj) return;
  const disposedGeos = new Set();
  const disposedMats = new Set();
  rootObj.traverse((node) => {
    if (node.geometry && !node.geometry.userData?.shared && !disposedGeos.has(node.geometry)) {
      disposedGeos.add(node.geometry);
      node.geometry.dispose();
    }
    const mats = Array.isArray(node.material) ? node.material : (node.material ? [node.material] : []);
    for (const mat of mats) {
      if (mat && !mat.userData?.shared && !disposedMats.has(mat)) {
        disposedMats.add(mat);
        mat.dispose();
      }
    }
  });
}

export function createBattleStage3D(canvas) {
  if (
    !canvas ||
    typeof window === 'undefined' ||
    typeof window.WebGL2RenderingContext === 'undefined' ||
    typeof canvas.getContext !== 'function'
  ) {
    return createHeadlessStage(canvas);
  }

  // Предварительная проверка WebGL2 на временном 1×1 холсте, чтобы при отказе драйвера не испортить #scene3d для 2D-фолбэка!
  if (typeof document !== 'undefined' && typeof document.createElement === 'function') {
    try {
      const probe = document.createElement('canvas');
      probe.width = 1;
      probe.height = 1;
      const probeGl = probe.getContext && probe.getContext('webgl2');
      if (!probeGl) {
        return createHeadlessStage(canvas);
      }
    } catch (e) {
      return createHeadlessStage(canvas);
    }
  }

  let renderer = null;
  const isSmallScreen = (window.innerWidth || 960) <= 820 || (window.innerHeight || 540) <= 540;
  try {
    renderer = new THREE.WebGLRenderer({
      canvas,
      antialias: !isSmallScreen && (window.devicePixelRatio || 1) < 2,
      powerPreference: 'high-performance',
      alpha: false
    });
  } catch (e) {
    return createHeadlessStage(canvas);
  }

  let contextLostFallback = null;
  function activateSoftwareFallback() {
    if (contextLostFallback) return contextLostFallback;
    let targetCanvas = canvas;
    if (typeof document !== 'undefined' && canvas && canvas.parentNode && typeof document.createElement === 'function') {
      const swCanvas = document.createElement('canvas');
      swCanvas.style.cssText = 'position:absolute;inset:0;width:100%;height:100%;display:block;pointer-events:none;z-index:2;';
      canvas.parentNode.insertBefore(swCanvas, canvas.nextSibling);
      targetCanvas = swCanvas;
    }
    contextLostFallback = createHeadlessStage(targetCanvas);
    contextLostFallback.resize(camState.viewW, camState.viewH);
    return contextLostFallback;
  }

  if (canvas && typeof canvas.addEventListener === 'function') {
    canvas.addEventListener('webglcontextlost', (ev) => {
      if (ev && typeof ev.preventDefault === 'function') ev.preventDefault();
      activateSoftwareFallback();
    });
  }

  const nativeDpr = Math.min(2, window.devicePixelRatio || 1);
  let qualityMode = 'auto'; // 'auto' | 'perf' | 'high'
  let activeTier = isSmallScreen ? 'med' : 'high'; // 'low' | 'med' | 'high'
  let fpsEma = 60;
  let governorCooldown = 1.5;

  renderer.setPixelRatio(isSmallScreen ? Math.min(1.5, nativeDpr) : nativeDpr);
  renderer.outputColorSpace = THREE.SRGBColorSpace;
  renderer.toneMapping = THREE.NoToneMapping;
  renderer.shadowMap.enabled = true;
  renderer.shadowMap.type = THREE.PCFShadowMap;

  const scene = new THREE.Scene();
  scene.background = new THREE.Color('#0a1428');
  scene.fog = new THREE.FogExp2('#0d1a30', 0.0058);

  const camera = new THREE.PerspectiveCamera(44, 16 / 9, 0.2, 260);
  camera.position.set(0, 13.5, -18.5);
  camera.lookAt(0, 0.8, 0);

  // ===== КИНЕМАТОГРАФИЧНОЕ НЕБО: градиентный купол + звёзды + луна + облака (процедурно, 0 текстур!) =====
  const skyGroup = new THREE.Group();
  scene.add(skyGroup);
  {
    // Градиентный купол неба (вертикальный градиент через вершинные цвета)
    const skyGeo = new THREE.SphereGeometry(120, 24, 16);
    const skyPos = skyGeo.attributes.position;
    const skyCols = [];
    const cTop = new THREE.Color('#0b1e3f');
    const cMid = new THREE.Color('#1e3a5f');
    const cHor = new THREE.Color('#7c3f1d');
    for (let i = 0; i < skyPos.count; i++) {
      const y = skyPos.getY(i) / 120;
      let c;
      if (y > 0.25) c = cTop.clone().lerp(cMid, Math.max(0, 1 - (y - 0.25) * 2.2));
      else c = cMid.clone().lerp(cHor, Math.max(0, 0.35 - y) * 1.6);
      skyCols.push(c.r, c.g, c.b);
    }
    skyGeo.setAttribute('color', new THREE.Float32BufferAttribute(skyCols, 3));
    const skyMat = new THREE.MeshBasicMaterial({ vertexColors: true, side: THREE.BackSide, fog: false, depthWrite: false });
    skyMat.userData.shared = true;
    const skyDome = new THREE.Mesh(skyGeo, skyMat);
    skyDome.renderOrder = -10;
    skyGroup.add(skyDome);

    // Звёзды (точки, мерцающие через opacity)
    const starCount = isSmallScreen ? 220 : 420;
    const starPos = new Float32Array(starCount * 3);
    const starRng = createPrng(777);
    for (let i = 0; i < starCount; i++) {
      const th = starRng() * Math.PI * 2;
      const ph = Math.acos(1 - starRng() * 0.92);
      const rr = 112;
      starPos[i * 3] = Math.sin(ph) * Math.cos(th) * rr;
      starPos[i * 3 + 1] = Math.cos(ph) * rr * 0.9 + 6;
      starPos[i * 3 + 2] = Math.sin(ph) * Math.sin(th) * rr;
    }
    const starGeo = new THREE.BufferGeometry();
    starGeo.setAttribute('position', new THREE.BufferAttribute(starPos, 3));
    const starMat = new THREE.PointsMaterial({ color: '#e0f2fe', size: 0.55, sizeAttenuation: true, transparent: true, opacity: 0.85, fog: false, depthWrite: false });
    starMat.userData.shared = true;
    const stars = new THREE.Points(starGeo, starMat);
    stars.renderOrder = -9;
    skyGroup.add(stars);
    skyGroup.userData.stars = stars;

    // Луна с ореолом
    const moon = new THREE.Mesh(new THREE.SphereGeometry(4.2, 16, 16), new THREE.MeshBasicMaterial({ color: '#fef9c3', fog: false }));
    moon.position.set(-52, 48, -78);
    skyGroup.add(moon);
    const moonHalo = new THREE.Mesh(new THREE.SphereGeometry(6.4, 16, 16), new THREE.MeshBasicMaterial({ color: '#fef08a', transparent: true, opacity: 0.16, fog: false, depthWrite: false }));
    moonHalo.position.copy(moon.position);
    skyGroup.add(moonHalo);
    skyGroup.userData.moonHalo = moonHalo;

    // Дрейфующие облака (плоские тёмные диски с мягкой прозрачностью)
    const cloudMat = new THREE.MeshBasicMaterial({ color: '#1e293b', transparent: true, opacity: 0.55, fog: false, depthWrite: false });
    cloudMat.userData.shared = true;
    const clouds = [];
    const cloudRng = createPrng(4242);
    for (let i = 0; i < (isSmallScreen ? 5 : 9); i++) {
      const cl = new THREE.Mesh(new THREE.SphereGeometry(6 + cloudRng() * 9, 10, 8), cloudMat);
      cl.scale.y = 0.28;
      cl.position.set((cloudRng() - 0.5) * 150, 34 + cloudRng() * 22, (cloudRng() - 0.5) * 150);
      skyGroup.add(cl);
      clouds.push({ mesh: cl, speed: 0.35 + cloudRng() * 0.5 });
    }
    skyGroup.userData.clouds = clouds;
  }

  // Яркое трёхточечное освещение Колизея (без медленного PMREM-шейдера и без чёрных теней на металле!)
  const ambient = new THREE.AmbientLight(0xdbeafe, 1.05);
  scene.add(ambient);

  const hemi = new THREE.HemisphereLight(0xe0f2fe, 0xfb923c, 1.15);
  scene.add(hemi);

  const keyLight = new THREE.DirectionalLight(0xffffff, 2.15);
  keyLight.position.set(14, 24, -14);
  keyLight.castShadow = true;
  const shadowRes = isSmallScreen ? 1024 : 1536;
  keyLight.shadow.mapSize.set(shadowRes, shadowRes);
  keyLight.shadow.camera.left = -18;
  keyLight.shadow.camera.right = 18;
  keyLight.shadow.camera.top = 18;
  keyLight.shadow.camera.bottom = -18;
  keyLight.shadow.camera.near = 2;
  keyLight.shadow.camera.far = 56;
  keyLight.shadow.bias = -0.0005;
  scene.add(keyLight);

  const rimLight = new THREE.DirectionalLight(0x7dd3fc, 1.15);
  rimLight.position.set(-16, 15, 16);
  scene.add(rimLight);

  const lavaGlow = new THREE.PointLight(0xf97316, 3.2, 44);
  lavaGlow.position.set(0, -1.8, 0);
  scene.add(lavaGlow);

  // ===== КИНЕМАТОГРАФИЧНЫЙ СВЕТ ВЗРЫВОВ И ДУЛЬНЫХ ВСПЫШЕК (динамические вспышки без аллокаций!) =====
  const flashLight = new THREE.PointLight(0xffffff, 0, 26);
  flashLight.position.set(0, 2.5, 0);
  scene.add(flashLight);
  const flashState = { intensity: 0, decay: 9, color: new THREE.Color('#ffffff') };
  function triggerFlash(x, y, z, colorHex, intensity) {
    flashLight.position.set(x, y, z);
    flashLight.color.set(colorHex);
    flashLight.intensity = intensity;
    flashState.intensity = intensity;
  }

  // ===== ПЫЛЬ И ИСКРЫ ЛАВЫ В ВОЗДУХЕ (постоянный атмосферный слой) =====
  const dustGroup = new THREE.Group();
  scene.add(dustGroup);
  const dustMotes = [];
  const dustDummy = new THREE.Object3D();
  let dustMesh = null;
  {
    const dustCount = isSmallScreen ? 60 : 130;
    const dustGeo = new THREE.BoxGeometry(0.09, 0.09, 0.09);
    const dustMat = new THREE.MeshBasicMaterial({ color: '#fdba74', transparent: true, opacity: 0.55, depthWrite: false });
    dustMat.userData.shared = true;
    dustMesh = new THREE.InstancedMesh(dustGeo, dustMat, dustCount);
    dustMesh.instanceMatrix.setUsage(THREE.DynamicDrawUsage);
    dustMesh.frustumCulled = false;
    const dustRng = createPrng(2026);
    for (let i = 0; i < dustCount; i++) {
      const a = dustRng() * Math.PI * 2;
      const rr = 3 + dustRng() * 15;
      const mote = {
        x: Math.cos(a) * rr,
        baseY: 0.3 + dustRng() * 5.5,
        z: Math.sin(a) * rr,
        phase: dustRng() * Math.PI * 2,
        speed: 0.4 + dustRng() * 0.9,
        drift: (dustRng() - 0.5) * 0.5,
        rotX: dustRng() * Math.PI,
        rotY: dustRng() * Math.PI
      };
      dustMotes.push(mote);
      dustDummy.position.set(mote.x, mote.baseY, mote.z);
      dustDummy.rotation.set(mote.rotX, mote.rotY, 0);
      dustDummy.scale.set(1, 1, 1);
      dustDummy.updateMatrix();
      dustMesh.setMatrixAt(i, dustDummy.matrix);
    }
    dustGroup.add(dustMesh);
  }

  function applyQualityTier(tier) {
    if (tier === activeTier) return;
    activeTier = tier;
    if (tier === 'low') {
      renderer.setPixelRatio(Math.min(1.0, nativeDpr));
      renderer.shadowMap.enabled = false;
      keyLight.castShadow = false;
      lavaGlow.visible = false;
    } else if (tier === 'med') {
      renderer.setPixelRatio(Math.min(1.35, nativeDpr));
      renderer.shadowMap.enabled = true;
      keyLight.castShadow = true;
      lavaGlow.visible = true;
    } else {
      renderer.setPixelRatio(nativeDpr);
      renderer.shadowMap.enabled = true;
      keyLight.castShadow = true;
      lavaGlow.visible = true;
    }
    renderer.setSize(camState.viewW, camState.viewH, false);
  }

  // ==================== 3D КОЛИЗЕЙ И КИПЯЩАЯ ЛАВА (МГНОВЕННЫЕ ТЕКСТУРЫ) ====================
  const arenaGroup = new THREE.Group();
  scene.add(arenaGroup);

  const deckTex = makeDeckTexture();
  const lavaTex = makeLavaTexture();
  const stadiumArmorTex = makeStadiumArmorTexture();

  // Самоосвещённое море раскалённой лавы — ярко-оранжевое с первого же кадра на 100% видеокарт!
  const lavaMat = new THREE.MeshBasicMaterial({ map: lavaTex });
  lavaMat.userData.shared = true;
  const lavaSea = new THREE.Mesh(new THREE.CylinderGeometry(58, 58, 0.4, 48), lavaMat);
  lavaSea.position.set(0, -3.1, 0);
  scene.add(lavaSea);

  // Внешние трибуны и 8 прожекторных башен Колизея (светлая бронесталь, не уходящая в черноту!)
  const towerSteel = new THREE.MeshPhongMaterial({
    color: '#3b4e6b',
    map: makeArmorPlateTexture(),
    emissive: '#132038',
    emissiveIntensity: 0.35,
    specular: '#93c5fd',
    shininess: 50
  });
  towerSteel.userData.shared = true;
  const lampEmissive = new THREE.MeshBasicMaterial({ color: '#fef08a' });
  const stadiumWall = new THREE.Mesh(
    new THREE.CylinderGeometry(28, 24, 9, 20, 1, true),
    new THREE.MeshPhongMaterial({
      color: '#2c3d57',
      map: stadiumArmorTex,
      emissive: '#0f1c33',
      emissiveIntensity: 0.4,
      side: THREE.BackSide,
      shininess: 30
    })
  );
  stadiumWall.position.set(0, 1.5, 0);
  scene.add(stadiumWall);

  const searchBeams = [];
  const beamConeMat = new THREE.MeshBasicMaterial({
    color: '#fef08a',
    transparent: true,
    opacity: 0.08,
    side: THREE.DoubleSide,
    depthWrite: false
  });

  for (let i = 0; i < 8; i++) {
    const a = (i / 8) * Math.PI * 2 + Math.PI / 8;
    const tx = Math.sin(a) * 21.5;
    const tz = Math.cos(a) * 21.5;
    const pylon = new THREE.Mesh(new THREE.BoxGeometry(1.6, 13, 1.6), towerSteel);
    pylon.position.set(tx, 3.0, tz);
    pylon.lookAt(0, 3.0, 0);
    scene.add(pylon);

    const lampPivot = new THREE.Group();
    lampPivot.position.set(Math.sin(a) * 20.3, 8.8, Math.cos(a) * 20.3);
    lampPivot.lookAt(0, 0.5, 0);
    scene.add(lampPivot);

    const lampBox = new THREE.Mesh(new THREE.BoxGeometry(2.4, 0.8, 0.6), lampEmissive);
    lampPivot.add(lampBox);

    // Подвижный 3D-луч прожектора Колизея!
    const coneGeo = new THREE.ConeGeometry(2.8, 19, 12, 1, true);
    coneGeo.translate(0, -9.5, 0);
    coneGeo.rotateX(-Math.PI / 2);
    const beamCone = new THREE.Mesh(coneGeo, beamConeMat);
    lampPivot.add(beamCone);
    searchBeams.push({ pivot: lampPivot, baseA: a, phase: i * 0.9 });
  }

  // ===== ТРИБУНЫ С АНИМИРОВАННОЙ ТОЛПОЙ + ЗНАМЁНА КОЛИЗЕЯ (живая атмосфера стадиона!) =====
  const crowdGroup = new THREE.Group();
  scene.add(crowdGroup);
  const crowdFans = [];
  const crowdFanDummy = new THREE.Object3D();
  let crowdFanMesh = null;
  const bannerCloths = [];
  {
    // Кольцевые ярусы трибун
    const tierMat = new THREE.MeshPhongMaterial({ color: '#334155', map: stadiumArmorTex, emissive: '#0f1c33', emissiveIntensity: 0.35, shininess: 30 });
    tierMat.userData.shared = true;
    for (let tier = 0; tier < 3; tier++) {
      const tr = new THREE.Mesh(
        new THREE.CylinderGeometry(30 + tier * 3.2, 28.5 + tier * 3.2, 1.6, 28, 1, true),
        tierMat
      );
      tr.position.set(0, 4.2 + tier * 2.1, 0);
      crowdGroup.add(tr);
    }
    // Толпа: инстансированные силуэты фанатов, прыгающие в такт бою
    const fanCount = isSmallScreen ? 140 : 260;
    const fanGeo = new THREE.BoxGeometry(0.55, 1.05, 0.4);
    const fanPalette = ['#f59e0b', '#38bdf8', '#ef4444', '#10b981', '#a855f7', '#f8fafc', '#fde047'];
    const fanRng = createPrng(31337);
    const fanMat = new THREE.MeshBasicMaterial({ color: '#ffffff' });
    fanMat.userData.shared = true;
    crowdFanMesh = new THREE.InstancedMesh(fanGeo, fanMat, fanCount);
    crowdFanMesh.instanceMatrix.setUsage(THREE.DynamicDrawUsage);
    crowdFanMesh.frustumCulled = false;
    const fanColor = new THREE.Color();
    for (let i = 0; i < fanCount; i++) {
      const tier = Math.floor(fanRng() * 3);
      const a = fanRng() * Math.PI * 2;
      const rr = 29.2 + tier * 3.2 + fanRng() * 1.2;
      const fan = {
        x: Math.cos(a) * rr,
        z: Math.sin(a) * rr,
        baseY: 5.4 + tier * 2.1,
        phase: fanRng() * Math.PI * 2,
        speed: 2.2 + fanRng() * 2.4,
        amp: 0.14 + fanRng() * 0.22,
        yaw: a + Math.PI
      };
      crowdFans.push(fan);
      fanColor.set(fanPalette[Math.floor(fanRng() * fanPalette.length)]);
      crowdFanMesh.setColorAt(i, fanColor);
      crowdFanDummy.position.set(fan.x, fan.baseY, fan.z);
      crowdFanDummy.rotation.set(0, fan.yaw, 0);
      crowdFanDummy.scale.set(1, 1, 1);
      crowdFanDummy.updateMatrix();
      crowdFanMesh.setMatrixAt(i, crowdFanDummy.matrix);
    }
    if (crowdFanMesh.instanceColor) crowdFanMesh.instanceColor.needsUpdate = true;
    crowdGroup.add(crowdFanMesh);
    // Развевающиеся знамёна Колизея (плоскости с волной вершин)
    const bannerPalette = ['#dc2626', '#f59e0b', '#2563eb', '#7c3aed'];
    for (let i = 0; i < 8; i++) {
      const a = (i / 8) * Math.PI * 2;
      const pole = new THREE.Mesh(new THREE.CylinderGeometry(0.09, 0.09, 7.5, 8), towerSteel);
      pole.position.set(Math.sin(a) * 24.5, 5.2, Math.cos(a) * 24.5);
      crowdGroup.add(pole);
      const bGeo = new THREE.PlaneGeometry(2.6, 1.7, 8, 4);
      const bMat = new THREE.MeshPhongMaterial({ color: bannerPalette[i % bannerPalette.length], emissive: bannerPalette[i % bannerPalette.length], emissiveIntensity: 0.25, side: THREE.DoubleSide, shininess: 20 });
      bMat.userData.shared = true;
      const cloth = new THREE.Mesh(bGeo, bMat);
      cloth.position.set(Math.sin(a) * 24.5 + Math.cos(a) * 1.3, 7.6, Math.cos(a) * 24.5 - Math.sin(a) * 1.3);
      cloth.rotation.y = a + Math.PI / 2;
      cloth.userData = { basePos: cloth.position.clone(), phase: i * 0.8, geo: bGeo };
      crowdGroup.add(cloth);
      bannerCloths.push(cloth);
    }
  }

  // ===== ПУЗЫРИ ЛАВЫ: кипящие купола на море магмы =====
  const lavaBubbles = [];
  {
    const bubbleMat = new THREE.MeshPhongMaterial({ color: '#f97316', emissive: '#ea580c', emissiveIntensity: 1.6, shininess: 60 });
    bubbleMat.userData.shared = true;
    const bubbleRng = createPrng(999);
    for (let i = 0; i < (isSmallScreen ? 8 : 16); i++) {
      const b = new THREE.Mesh(new THREE.SphereGeometry(0.7 + bubbleRng() * 1.1, 10, 8), bubbleMat);
      const a = bubbleRng() * Math.PI * 2;
      const rr = 16 + bubbleRng() * 22;
      b.position.set(Math.cos(a) * rr, -2.85, Math.sin(a) * rr);
      b.scale.y = 0.35;
      b.userData = { phase: bubbleRng() * Math.PI * 2, speed: 0.7 + bubbleRng() * 1.1 };
      scene.add(b);
      lavaBubbles.push(b);
    }
  }

  let currentArenaKey = '';
  let arenaFloorMesh = null;
  let arenaWallRing = null;
  let empSpire = null;
  const sawMeshes = [];

  function rebuildArena(arenaSpec) {
    const key = `${arenaSpec.id}_${arenaSpec.radius}_${arenaSpec.openCliff}`;
    if (key === currentArenaKey) return;
    currentArenaKey = key;

    while (arenaGroup.children.length > 0) {
      const ch = arenaGroup.children[0];
      arenaGroup.remove(ch);
      disposeHierarchy(ch);
    }
    sawMeshes.length = 0;
    empSpire = null;

    const r = arenaSpec.radius || 12.0;
    // Боковой бронированный цоколь арены + верхний круглый настил с чёткой UV-разметкой (0 искажений!)
    const baseMat = new THREE.MeshPhongMaterial({
      color: '#475975',
      map: stadiumArmorTex,
      emissive: '#17253d',
      emissiveIntensity: 0.3,
      side: THREE.DoubleSide,
      shininess: 48
    });
    const arenaBaseCyl = new THREE.Mesh(new THREE.CylinderGeometry(r, r * 0.90, 2.2, 40, 1, true), baseMat);
    arenaBaseCyl.position.set(0, -1.1, 0);
    arenaGroup.add(arenaBaseCyl);

    const floorMat = new THREE.MeshPhongMaterial({
      color: '#ffffff',
      map: deckTex,
      emissiveMap: deckTex,
      emissive: '#334155',
      emissiveIntensity: 0.32,
      specular: '#bae6fd',
      shininess: 56
    });
    arenaFloorMesh = new THREE.Mesh(new THREE.CircleGeometry(r, 48), floorMat);
    arenaFloorMesh.rotation.x = -Math.PI / 2;
    arenaFloorMesh.position.set(0, 0.005, 0);
    arenaFloorMesh.receiveShadow = true;
    arenaGroup.add(arenaFloorMesh);

    // Ограждение (если нет открытого обрыва в лаву) или светящаяся кромка обрыва
    const rimMat = new THREE.MeshPhongMaterial({
      color: arenaSpec.openCliff ? '#fb923c' : '#fbbf24',
      emissive: arenaSpec.openCliff ? '#ea580c' : '#b45309',
      emissiveIntensity: arenaSpec.openCliff ? 1.15 : 0.45,
      specular: '#fef08a',
      shininess: 75
    });
    arenaWallRing = new THREE.Mesh(
      new THREE.TorusGeometry(r - 0.12, arenaSpec.openCliff ? 0.14 : 0.46, 12, 48),
      rimMat
    );
    arenaWallRing.rotation.x = Math.PI / 2;
    arenaWallRing.position.set(0, arenaSpec.openCliff ? 0.04 : 0.36, 0);
    arenaWallRing.castShadow = !arenaSpec.openCliff;
    arenaWallRing.userData.baseEmissive = arenaSpec.openCliff ? 1.15 : 0.45;
    arenaGroup.add(arenaWallRing);

    // Неоновое кольцо-маркер центра арены (пульсирует в такт бою!)
    const centerRingMat = new THREE.MeshBasicMaterial({ color: '#38bdf8', transparent: true, opacity: 0.55, depthWrite: false });
    centerRingMat.userData.shared = true;
    const centerRing = new THREE.Mesh(new THREE.RingGeometry(r * 0.30, r * 0.30 + 0.22, 40), centerRingMat);
    centerRing.rotation.x = -Math.PI / 2;
    centerRing.position.set(0, 0.02, 0);
    centerRing.userData.isCenterRing = true;
    arenaGroup.add(centerRing);

    // Гарь и масляные пятна от прошлых боёв (тёмные диски на настиле)
    const scorchMat = new THREE.MeshBasicMaterial({ color: '#0f172a', transparent: true, opacity: 0.38, depthWrite: false });
    scorchMat.userData.shared = true;
    const scorchRng = createPrng(555 + (arenaSpec.id || 0) * 100);
    for (let i = 0; i < 7; i++) {
      const sa = scorchRng() * Math.PI * 2;
      const sr = 2.5 + scorchRng() * (r - 4);
      const sc = new THREE.Mesh(new THREE.CircleGeometry(0.7 + scorchRng() * 1.3, 12), scorchMat);
      sc.rotation.x = -Math.PI / 2;
      sc.position.set(Math.cos(sa) * sr, 0.015, Math.sin(sa) * sr);
      arenaGroup.add(sc);
    }

    // Напольные вращающиеся 3D циркулярные пилы!
    const bladeMat = new THREE.MeshPhongMaterial({ color: '#e2e8f0', specular: '#ffffff', shininess: 120 });
    const hotEdgeMat = new THREE.MeshPhongMaterial({ color: '#fb923c', emissive: '#ea580c', emissiveIntensity: 1.4, shininess: 80 });
    for (const sw of (arenaSpec.saws || [])) {
      const sg = new THREE.Group();
      sg.position.set(sw.x, 0.06, sw.z);
      arenaGroup.add(sg);

      const disc = new THREE.Mesh(new THREE.CylinderGeometry(sw.r, sw.r, 0.09, 28), bladeMat);
      disc.castShadow = true;
      sg.add(disc);
      const hub = new THREE.Mesh(new THREE.CylinderGeometry(sw.r * 0.28, sw.r * 0.34, 0.22, 16), hotEdgeMat);
      sg.add(hub);
      for (let t = 0; t < 16; t++) {
        const a = (t / 16) * Math.PI * 2;
        const tooth = new THREE.Mesh(new THREE.ConeGeometry(0.16, 0.34, 4), hotEdgeMat);
        tooth.position.set(Math.sin(a) * sw.r, 0, Math.cos(a) * sw.r);
        tooth.rotation.set(Math.PI / 2, 0, -a - 0.35);
        sg.add(tooth);
      }
      sawMeshes.push(sg);
    }

    // Центральная башня ЭМИ
    if (arenaSpec.empCenter) {
      empSpire = new THREE.Group();
      empSpire.position.set(0, 0, 0);
      arenaGroup.add(empSpire);
      const col = new THREE.Mesh(new THREE.CylinderGeometry(0.45, 0.68, 2.8, 16), towerSteel);
      col.position.y = 1.4;
      col.castShadow = true;
      empSpire.add(col);
      const ringMat = new THREE.MeshBasicMaterial({ color: '#38bdf8' });
      for (const h of [1.1, 1.8, 2.5]) {
        const tr = new THREE.Mesh(new THREE.TorusGeometry(0.75, 0.06, 8, 24), ringMat);
        tr.rotation.x = Math.PI / 2;
        tr.position.y = h;
        empSpire.add(tr);
      }
    }
  }

  // ==================== 3D БОЙЦЫ, ПУЛ ОБЪЕКТОВ СПЕЦЭФФЕКТОВ (0 АЛЛОКАЦИЙ В БОЮ!) И 3D-ПРИЦЕЛ ====================
  let botRigA = null;
  let botRigB = null;
  const extraRigs = [null, null];

  const fxGroup = new THREE.Group();
  scene.add(fxGroup);

  // Светящийся 3D-прицел на полу арены для ручного управления на ПК и телефоне!
  const aimReticle = new THREE.Group();
  aimReticle.visible = false;
  const aimOuterMat = new THREE.MeshBasicMaterial({ color: '#38bdf8', transparent: true, opacity: 0.72, side: THREE.DoubleSide, depthWrite: false });
  const aimOuter = new THREE.Mesh(new THREE.RingGeometry(0.54, 0.68, 24), aimOuterMat);
  aimOuter.rotation.x = -Math.PI / 2;
  aimReticle.add(aimOuter);
  const aimDot = new THREE.Mesh(new THREE.RingGeometry(0.08, 0.19, 16), new THREE.MeshBasicMaterial({ color: '#fde047', side: THREE.DoubleSide, depthWrite: false }));
  aimDot.rotation.x = -Math.PI / 2;
  aimReticle.add(aimDot);
  aimReticle.position.y = 0.08;
  scene.add(aimReticle);

  const projPool = [];
  const minePool = [];
  const sparkPool = [];
  const chunkPool = [];
  const ringPool = [];
  const beamPool = [];
  const trailPool = [];
  const smokePool = [];
  const debrisList = []; // Активные искры/осколки из пула
  const beamList = [];   // Активные 3D-лучи из пула
  const ringList = [];   // Активные ударные волны из пула
  const trailList = [];  // Шлейфы снарядов (затухающие призраки)
  const smokeList = [];  // Дым повреждений при низком ХП

  const sparkGeo = new THREE.BoxGeometry(0.14, 0.14, 0.14);
  const armorChunkGeo = new THREE.BoxGeometry(0.42, 0.12, 0.34);
  const ringSharedGeo = new THREE.RingGeometry(0.35, 0.62, 24);
  const beamUnitGeo = new THREE.CylinderGeometry(0.11, 0.11, 1.0, 8);
  beamUnitGeo.rotateX(Math.PI / 2);
  const projSharedGeo = new THREE.SphereGeometry(0.22, 10, 10);
  const mineSharedGeo = new THREE.CylinderGeometry(0.36, 0.42, 0.16, 12);
  const mineSharedMat = new THREE.MeshPhongMaterial({ color: '#ef4444', emissive: '#dc2626', emissiveIntensity: 1.2, shininess: 60 });
  const sparkMatCache = new Map();
  const rng = createPrng(20261129);

  function getSparkMat(colorHex) {
    let mat = sparkMatCache.get(colorHex);
    if (!mat) {
      mat = new THREE.MeshBasicMaterial({ color: colorHex });
      sparkMatCache.set(colorHex, mat);
    }
    return mat;
  }

  function acquireDebrisMesh(isChunk, mat) {
    const pool = isChunk ? chunkPool : sparkPool;
    const m = pool.length > 0 ? pool.pop() : new THREE.Mesh(isChunk ? armorChunkGeo : sparkGeo, mat);
    m.material = mat;
    m.visible = true;
    if (!m.parent) fxGroup.add(m);
    return m;
  }

  function spawnSparks3D(x, y, z, colorHex = '#fde047', count = 14, isArmorBreak = false) {
    const cap = activeTier === 'low' ? Math.max(3, Math.ceil(count * 0.45)) : (activeTier === 'med' ? Math.ceil(count * 0.75) : count);
    if (debrisList.length > 150) return;
    const mat = getSparkMat(colorHex);
    for (let i = 0; i < cap; i++) {
      const isChunk = isArmorBreak && i < 4;
      const m = acquireDebrisMesh(isChunk, mat);
      m.position.set(x, y, z);
      const ang = rng() * Math.PI * 2;
      const spd = (isArmorBreak ? 4.5 : 3.2) + rng() * 7.5;
      debrisList.push({
        mesh: m,
        isChunk,
        vx: Math.cos(ang) * spd,
        vy: 3.0 + rng() * 6.5,
        vz: Math.sin(ang) * spd,
        rx: (rng() - 0.5) * 14,
        rz: (rng() - 0.5) * 14,
        ttl: isArmorBreak ? 1.35 : (0.35 + rng() * 0.35)
      });
    }
    // Вспышка света на крупных попаданиях и взрывах!
    if (count >= 14 || isArmorBreak) {
      triggerFlash(x, y + 0.6, z, colorHex, isArmorBreak ? 14 : 9);
    }
  }

  function spawnTrail3D(x, y, z, colorHex, scale) {
    if (trailList.length > 60) return;
    let entry = trailPool.pop();
    if (!entry) {
      const mat = new THREE.MeshBasicMaterial({ color: colorHex, transparent: true, opacity: 0.5, depthWrite: false });
      const mesh = new THREE.Mesh(projSharedGeo, mat);
      fxGroup.add(mesh);
      entry = { mesh, mat, ttl: 0.28, maxTtl: 0.28 };
    }
    entry.mat.color.set(colorHex);
    entry.mat.opacity = 0.5;
    entry.mesh.position.set(x, y, z);
    entry.mesh.scale.setScalar(scale || 0.7);
    entry.mesh.visible = true;
    entry.ttl = 0.28;
    entry.maxTtl = 0.28;
    trailList.push(entry);
  }

  function spawnSmoke3D(x, y, z) {
    if (smokeList.length > 40) return;
    let entry = smokePool.pop();
    if (!entry) {
      const mat = new THREE.MeshBasicMaterial({ color: '#475569', transparent: true, opacity: 0.45, depthWrite: false });
      const mesh = new THREE.Mesh(new THREE.SphereGeometry(0.32, 8, 8), mat);
      fxGroup.add(mesh);
      entry = { mesh, mat, ttl: 1.1, maxTtl: 1.1, vy: 1.6 };
    }
    entry.mesh.position.set(x + (rng() - 0.5) * 0.6, y, z + (rng() - 0.5) * 0.6);
    entry.mesh.scale.setScalar(0.7 + rng() * 0.5);
    entry.mesh.visible = true;
    entry.ttl = 1.1;
    entry.maxTtl = 1.1;
    smokeList.push(entry);
  }

  function spawnShockwave3D(x, z, colorHex = '#38bdf8', maxScale = 4.2) {
    if (ringList.length > 18) return;
    let entry = ringPool.pop();
    if (!entry) {
      const mat = new THREE.MeshBasicMaterial({ color: colorHex, transparent: true, opacity: 0.85, side: THREE.DoubleSide, depthWrite: false });
      const mesh = new THREE.Mesh(ringSharedGeo, mat);
      mesh.rotation.x = -Math.PI / 2;
      fxGroup.add(mesh);
      entry = { mesh, mat, scale: 1, maxScale, ttl: 0.36, maxTtl: 0.36 };
    }
    entry.mat.color.set(colorHex);
    entry.mat.opacity = 0.85;
    entry.mesh.scale.setScalar(1);
    entry.mesh.position.set(x, 0.14, z);
    entry.mesh.visible = true;
    entry.maxScale = maxScale;
    entry.ttl = 0.36;
    entry.maxTtl = 0.36;
    ringList.push(entry);
  }

  function spawnBeam3D(x1, z1, x2, z2, colorHex = '#38bdf8', ttl = 0.22) {
    if (beamList.length > 18) return;
    const dx = x2 - x1;
    const dz = z2 - z1;
    const len = Math.max(0.2, Math.hypot(dx, dz));
    let entry = beamPool.pop();
    if (!entry) {
      const mat = new THREE.MeshBasicMaterial({ color: colorHex, transparent: true, opacity: 0.95 });
      const mesh = new THREE.Mesh(beamUnitGeo, mat);
      fxGroup.add(mesh);
      entry = { mesh, mat, ttl, maxTtl: ttl };
    }
    entry.mat.color.set(colorHex);
    entry.mat.opacity = 0.95;
    entry.mesh.position.set((x1 + x2) * 0.5, 0.88, (z1 + z2) * 0.5);
    entry.mesh.scale.set(1, 1, len);
    entry.mesh.lookAt(x2, 0.88, z2);
    entry.mesh.visible = true;
    entry.ttl = ttl;
    entry.maxTtl = ttl;
    beamList.push(entry);
  }

  // Состояние камеры: автомасштаб под телефон/ПК, учёт свободной зоны экрана, щипок 2 пальцами и 3 ракурса
  const camState = {
    mode: 'broadcast', // 'broadcast' | 'chase' | 'top'
    baseFov: 44,
    fovKick: 0,
    userYawOffset: 0.32,
    userPitch: 0.58,
    userDistMul: 1.0,
    aspectDistMul: 1.0,
    viewW: 960,
    viewH: 540,
    safeTopPx: 48,
    safeBottomPx: 150,
    manualCombatMouse: false,
    dragging: false,
    lastX: 0,
    lastY: 0,
    pinchDist: 0,
    shake: 0,
    curPos: new THREE.Vector3(0, 12, -17),
    curLook: new THREE.Vector3(0, 0.8, 0)
  };

  const activePointers = new Map();

  function applyCameraProjection() {
    const cw = Math.max(320, camState.viewW);
    const ch = Math.max(220, camState.viewH);
    const aspect = cw / ch;
    camera.aspect = aspect;
    // Автомасштаб угла обзора (FOV) для вертикальных экранов телефонов, планшетов и широких мониторов ПК!
    if (aspect < 1.32) {
      camera.fov = Math.min(65, Math.max(44, 44 * Math.pow(1.32 / Math.max(0.42, aspect), 0.50)));
    } else {
      camera.fov = 43;
    }
    camState.baseFov = camera.fov;
    camState.aspectDistMul = aspect < 1.0 ? (1.10 + (1.0 - Math.max(0.42, aspect)) * 0.42) : 1.0;

    // Смещаем оптический центр 3D-камеры ровно в свободную область между верхней шапкой и нижним пультом!
    const offsetY = Math.round((camState.safeBottomPx - camState.safeTopPx) * 0.44);
    if (typeof camera.setViewOffset === 'function') {
      if (Math.abs(offsetY) > 4) {
        camera.setViewOffset(cw, ch, 0, offsetY, cw, ch);
      } else if (typeof camera.clearViewOffset === 'function') {
        camera.clearViewOffset();
      }
    }
    camera.updateProjectionMatrix();
  }

  // Вращение 3D-камеры мышью / пальцем + щипок двумя пальцами (Pinch-to-Zoom) + колесо мыши
  canvas.addEventListener('pointerdown', (e) => {
    activePointers.set(e.pointerId, { x: e.clientX, y: e.clientY });
    if (activePointers.size === 2) {
      const pts = Array.from(activePointers.values());
      camState.pinchDist = Math.hypot(pts[0].x - pts[1].x, pts[0].y - pts[1].y);
      camState.dragging = false;
      return;
    }
    // В ручном бою ЛКМ целит и атакует по арене (а правая/средняя кнопка мыши вращает камеру!)
    if (e.pointerType === 'mouse' && camState.manualCombatMouse && e.button === 0) return;
    if (e.pointerType === 'mouse' && e.button !== 0 && e.button !== 2 && e.button !== 1) return;
    camState.dragging = true;
    camState.lastX = e.clientX;
    camState.lastY = e.clientY;
  });

  window.addEventListener('pointermove', (e) => {
    if (activePointers.has(e.pointerId)) {
      activePointers.set(e.pointerId, { x: e.clientX, y: e.clientY });
    }
    if (activePointers.size === 2) {
      const pts = Array.from(activePointers.values());
      const d = Math.hypot(pts[0].x - pts[1].x, pts[0].y - pts[1].y);
      if (camState.pinchDist > 12 && d > 12) {
        const scale = camState.pinchDist / d;
        camState.userDistMul = Math.max(0.55, Math.min(1.75, camState.userDistMul * scale));
      }
      camState.pinchDist = d;
      return;
    }
    if (!camState.dragging) return;
    const dx = e.clientX - camState.lastX;
    const dy = e.clientY - camState.lastY;
    camState.lastX = e.clientX;
    camState.lastY = e.clientY;
    camState.userYawOffset -= dx * 0.007;
    camState.userPitch = Math.max(0.24, Math.min(1.22, camState.userPitch + dy * 0.005));
  });

  const endPtr = (e) => {
    if (e && e.pointerId !== undefined) activePointers.delete(e.pointerId);
    if (activePointers.size < 2) camState.pinchDist = 0;
    if (activePointers.size === 0) camState.dragging = false;
  };
  window.addEventListener('pointerup', endPtr);
  window.addEventListener('pointercancel', endPtr);

  canvas.addEventListener('wheel', (e) => {
    camState.userDistMul = Math.max(0.55, Math.min(1.75, camState.userDistMul + (e.deltaY > 0 ? 0.08 : -0.08)));
  }, { passive: true });

  function resize(w, h) {
    camState.viewW = Math.max(320, Math.floor(w));
    camState.viewH = Math.max(220, Math.floor(h));
    renderer.setSize(camState.viewW, camState.viewH, false);
    if (contextLostFallback) contextLostFallback.resize(camState.viewW, camState.viewH);
    applyCameraProjection();
  }

  function setSafeInsets(topPx, bottomPx) {
    const t = Math.max(0, Math.floor(topPx || 0));
    const b = Math.max(0, Math.floor(bottomPx || 0));
    if (Math.abs(t - camState.safeTopPx) > 3 || Math.abs(b - camState.safeBottomPx) > 3) {
      camState.safeTopPx = t;
      camState.safeBottomPx = b;
      applyCameraProjection();
    }
  }

  // Геометрия бегущей гусеничной ленты вокруг катков (верх -> передний полукруг -> низ -> задний полукруг)
  function positionTrackPad(padObj, phase) {
    const u = ((padObj.baseU + phase) % 1 + 1) % 1;
    let y = 0.53;
    let z = 0;
    let rx = 0;
    if (u < 0.36) {
      // Верхняя ветвь гусеницы (идёт вперёд +Z)
      const k = u / 0.36;
      z = -0.92 + k * 1.84;
      y = 0.53;
      rx = 0;
    } else if (u < 0.50) {
      // Переднее ведущее колесо
      const ang = ((u - 0.36) / 0.14) * Math.PI;
      z = 0.92 + Math.sin(ang) * 0.24;
      y = 0.30 + Math.cos(ang) * 0.23;
      rx = ang;
    } else if (u < 0.86) {
      // Нижняя опорная ветвь (идёт назад -Z по полу арены)
      const k = (u - 0.50) / 0.36;
      z = 0.92 - k * 1.84;
      y = 0.07;
      rx = Math.PI;
    } else {
      // Заднее колесо
      const ang = ((u - 0.86) / 0.14) * Math.PI;
      z = -0.92 - Math.sin(ang) * 0.24;
      y = 0.30 - Math.cos(ang) * 0.23;
      rx = Math.PI + ang;
    }
    padObj.mesh.position.set(padObj.side, y, z);
    padObj.mesh.rotation.x = rx;
  }

  function wrapAngleDelta(a) {
    while (a > Math.PI) a -= Math.PI * 2;
    while (a < -Math.PI) a += Math.PI * 2;
    return a;
  }

  function updateFighterRig(rig, botState, targetState, dt, paintHex, isBoss) {
    const L = botState.loadout || {};
    const sig = `${L.chassis}|${L.melee}|${L.ranged}|${L.armor}|${L.utility}|${L.sensor}|${paintHex}|${isBoss ? 1 : 0}`;
    if (!rig || rig.sig !== sig) {
      if (rig) {
        scene.remove(rig.root);
        disposeHierarchy(rig.root);
      }
      rig = buildRobot3D(botState.loadout, paintHex, isBoss);
      rig.sig = sig;
      rig.prevYaw = botState.yaw || 0;
      rig.prevHp = botState.hp !== undefined ? botState.hp : 100;
      scene.add(rig.root);
    }

    rig.animClock += dt;
    const isShowcase = Boolean(botState.isShowcase);

    // Позиция + параболический 3D-полёт в воздухе от подброса/мины + кувырок при падении в лаву!
    const airY = Math.max(0, botState.airY || 0);
    rig.root.position.x = botState.x;
    rig.root.position.z = botState.z;
    if (botState.fellOut) {
      rig.root.position.y += (-2.6 - rig.root.position.y) * Math.min(1, dt * 10);
      rig.root.rotation.x += dt * 4.2;
      rig.root.rotation.z += dt * 3.1;
    } else {
      rig.root.position.y = airY;
      if (airY > 0.12) {
        rig.root.rotation.x = -(botState.airVy || 0) * 0.055;
        rig.root.rotation.z = Math.sin(rig.animClock * 13) * 0.24;
      } else {
        rig.root.rotation.x = 0;
        rig.root.rotation.z = 0;
      }
    }
    rig.root.rotation.y = botState.yaw;

    // Честная знаковая продольная скорость и угловая скорость поворота
    const fx = Math.sin(botState.yaw || 0);
    const fz = Math.cos(botState.yaw || 0);
    const vx = botState.vx || 0;
    const vz = botState.vz || 0;
    const fwdSpeed = isShowcase ? 3.8 : (vx * fx + vz * fz);
    const speed = isShowcase ? 3.8 : Math.hypot(vx, vz);
    const yawRate = isShowcase
      ? Math.sin(rig.animClock * 1.7) * 1.4
      : Math.max(-6, Math.min(6, wrapAngleDelta((botState.yaw || 0) - rig.prevYaw) / Math.max(0.004, dt)));
    rig.prevYaw = botState.yaw || 0;

    const fwdAccel = Math.max(-25, Math.min(25, (fwdSpeed - rig.prevFwdSpeed) / Math.max(0.008, dt)));
    rig.prevFwdSpeed = fwdSpeed;

    // Автоматический запуск боевой анимации при КАЖДОМ взмахе оружия (включая холостой взмах руками!), выстреле и получении урона!
    const curMeleeCd = botState.meleeCd || 0;
    const curVisSwingCd = botState.visualSwingCd || 0;
    const curRangedCd = botState.rangedCd || 0;
    if (curMeleeCd > rig.prevMeleeCd + 0.06 || curVisSwingCd > rig.prevVisSwingCd + 0.06) {
      rig.swingTimer = 1.0;
    }
    if (curRangedCd > rig.prevRangedCd + 0.04) {
      rig.recoilTimer = 1.0;
    }
    rig.prevMeleeCd = curMeleeCd;
    rig.prevVisSwingCd = curVisSwingCd;
    rig.prevRangedCd = curRangedCd;

    // Вращение 360° Лидара и орбитального Нано-дрона ремонта!
    if (rig.lidarDish) {
      rig.lidarDish.rotation.y += dt * 9.5;
    }
    if (rig.repairDrone) {
      const dAng = rig.animClock * 2.6;
      rig.repairDrone.position.set(Math.cos(dAng) * 0.95, 1.42 + Math.sin(dAng * 2) * 0.12, Math.sin(dAng) * 0.95);
      rig.repairDrone.rotation.y = -dAng;
      rig.repairDrone.visible = (botState.repairsLeft === undefined) || botState.repairsLeft > 0;
    }

    // Отдача и раскалённая вспышка брони при каждом пропущенном ударе!
    if (botState.hp !== undefined && rig.prevHp >= 0 && botState.hp < rig.prevHp - 0.5) {
      rig.hitJolt = 1.0;
    }
    if (botState.hp !== undefined) rig.prevHp = botState.hp;
    if (rig.hitJolt > 0) {
      rig.hitJolt = Math.max(0, rig.hitJolt - dt * 4.5);
    }

    // На подиуме выбора ботов робот каждые 2.2 сек живьём демонстрирует свой коронный удар и выстрел!
    if (isShowcase) {
      rig.demoTimer -= dt;
      if (rig.demoTimer <= 0) {
        rig.demoTimer = 2.25;
        rig.swingTimer = 1.0;
        rig.recoilTimer = 1.0;
        spawnSparks3D(Math.sin(botState.yaw) * 1.5, 0.65, Math.cos(botState.yaw) * 1.5, '#fde047', 10, false);
        spawnShockwave3D(Math.sin(botState.yaw) * 1.4, Math.cos(botState.yaw) * 1.4, '#f97316', 2.4);
      }
    }

    // ==================== 1. АНИМАЦИЯ ХОДОВОЙ ЧАСТИ И ПОДВЕСКИ ====================
    rig.walkPhase += (Math.abs(speed) + 0.45) * dt * 3.4;

    // Поворот передних рулевых кулаков колёсного шасси
    const steerAng = Math.max(-0.48, Math.min(0.48, yawRate * 0.22));
    for (const sp of rig.steerPivots) {
      sp.rotation.y += (steerAng - sp.rotation.y) * Math.min(1, dt * 12);
    }

    // Вращение колёс и танковых катков (левый и правый борт крутятся раздельно при развороте на месте!)
    for (let wi = 0; wi < rig.wheels.length; wi++) {
      const w = rig.wheels[wi];
      const isLeft = w.position.x < 0 || (w.parent && w.parent.position.x < 0);
      const trackVel = fwdSpeed + (isLeft ? yawRate * 0.85 : -yawRate * 0.85);
      w.rotation.x += trackVel * dt * 2.8;
    }

    // Бегущие траки левой и правой гусениц!
    if (rig.trackPadsL.length > 0) {
      const vL = fwdSpeed + yawRate * 0.95;
      const vR = fwdSpeed - yawRate * 0.95;
      rig.trackPhaseL += vL * dt * 0.24;
      rig.trackPhaseR += vR * dt * 0.24;
      for (const pL of rig.trackPadsL) positionTrackPad(pL, rig.trackPhaseL);
      for (const pR of rig.trackPadsR) positionTrackPad(pR, rig.trackPhaseR);
    }

    // Высокий выразительный шаг 4 суставчатых лап меха-паука + боевое дыхание стоя!
    if (rig.spiderLegs.length > 0) {
      const moveBlend = Math.min(1, speed * 0.32 + (isShowcase ? 0.85 : 0.22));
      for (const leg of rig.spiderLegs) {
        const cyc = rig.walkPhase * 2.4 + leg.phase;
        const swing = Math.sin(cyc);
        const lift = Math.max(0, Math.cos(cyc));
        leg.hip.rotation.y = leg.baseYaw + swing * 0.54 * moveBlend;
        leg.thigh.rotation.x = -lift * 0.62 * moveBlend + Math.sin(rig.animClock * 3.2) * 0.06;
        leg.thigh.position.y = lift * 0.24 * moveBlend;
        leg.knee.rotation.x = -lift * 0.88 * moveBlend - 0.12 * Math.sin(rig.animClock * 3.2);
      }
    }

    // Вращающиеся турбины антиграва у Ховера
    for (const hr of rig.hoverRings) {
      hr.rotation.y += dt * (11 + Math.abs(speed) * 1.5);
    }

    // Живая работа подвески корпуса: клевок при разгоне/торможении, крен в вираже, рокот мотора и тряска от ударов/ЭМИ!
    const targetPitch = Math.max(-0.20, Math.min(0.20, -fwdAccel * 0.011))
      + (rig.hitJolt > 0 ? -Math.sin(rig.hitJolt * Math.PI) * 0.22 : 0);
    const targetRoll = Math.max(-0.24, Math.min(0.24, -yawRate * fwdSpeed * 0.016))
      + (rig.hitJolt > 0 ? Math.sin(rig.hitJolt * Math.PI * 3) * 0.16 : 0);
    rig.smoothPitch += (targetPitch - rig.smoothPitch) * Math.min(1, dt * 11);
    rig.smoothRoll += (targetRoll - rig.smoothRoll) * Math.min(1, dt * 11);

    const stunJitter = (botState.stunSec || 0) > 0.02 ? Math.sin(rig.animClock * 55) * 0.09 : 0;
    const engineVib = Math.sin(rig.animClock * 24) * 0.010;

    if (rig.chassisKind === 'hover') {
      rig.body.position.y = 0.15 + Math.sin(rig.animClock * 4.8) * 0.085;
      rig.body.rotation.x = rig.smoothPitch + Math.min(0.22, fwdSpeed * 0.022) + stunJitter;
      rig.body.rotation.z = rig.smoothRoll - Math.max(-0.24, Math.min(0.24, yawRate * 0.08));
    } else if (rig.chassisKind === 'spider') {
      rig.body.position.y = Math.abs(Math.sin(rig.walkPhase * 2.4)) * 0.11 + Math.sin(rig.animClock * 3.2) * 0.03;
      rig.body.rotation.x = rig.smoothPitch + stunJitter;
      rig.body.rotation.z = rig.smoothRoll + Math.cos(rig.walkPhase * 2.4) * 0.05;
    } else {
      const roadBounce = Math.abs(Math.sin(rig.walkPhase * 3.5)) * Math.min(0.045, speed * 0.006);
      rig.body.position.y = engineVib + roadBounce;
      rig.body.rotation.x = rig.smoothPitch + stunJitter;
      rig.body.rotation.z = rig.smoothRoll;
    }

    // ==================== 2. АНИМАЦИЯ БЛИЖНЕГО ОРУЖИЯ ====================
    if (rig.sawBlade) {
      rig.sawBlade.rotation.y += dt * (rig.swingTimer > 0 ? 58 : 34);
    }

    if (rig.swingTimer > 0) {
      rig.swingTimer = Math.max(0, rig.swingTimer - dt * 3.1);
      const t = 1 - rig.swingTimer; // 0 -> 1 по ходу удара
      if (rig.meleeKind === 'flipper') {
        // Резкий пневмо-выброс ковша на 72 градуса вверх + выдвижение штока поршня!
        const liftCurve = t < 0.28 ? (t / 0.28) : Math.max(0, 1 - (t - 0.28) / 0.72);
        rig.meleePivot.rotation.x = -liftCurve * 1.26;
        if (rig.flipperPiston) {
          rig.flipperPiston.position.y = 0.34 + liftCurve * 0.24;
          rig.flipperPiston.scale.y = 1 + liftCurve * 0.65;
        }
      } else if (rig.meleeKind === 'hammer') {
        // Замах молота назад с поджигом ракетного сопла -> сокрушительный удар об пол на 130°!
        let ang = 0;
        if (t < 0.24) {
          ang = -(t / 0.24) * 0.62;
        } else if (t < 0.52) {
          const k = (t - 0.24) / 0.28;
          ang = -0.62 + k * 2.28;
        } else {
          const k = (t - 0.52) / 0.48;
          ang = 1.66 * (1 - k);
        }
        rig.meleePivot.rotation.x = ang;
        if (rig.hammerFlame) {
          rig.hammerFlame.visible = t > 0.15 && t < 0.56;
          rig.hammerFlame.scale.setScalar(0.85 + Math.sin(rig.animClock * 60) * 0.25);
        }
      } else if (rig.meleeKind === 'saw') {
        // Выпад пилы вперёд на гидроштангах + поперечный распил!
        const lunge = Math.sin(t * Math.PI);
        rig.meleePivot.position.z = 0.92 + lunge * 0.46;
        rig.meleePivot.rotation.y = Math.sin(t * Math.PI * 4) * 0.18;
      } else if (rig.harpoonHead && rig.harpoonCable) {
        // Выстрел гарпуна вперёд на 2.1 метра с натяжением светящегося троса и возвратом на лебёдке!
        const ext = Math.sin(t * Math.PI) * 2.05;
        rig.harpoonHead.position.z = 0.72 + ext;
        rig.harpoonCable.scale.y = Math.max(0.2, 0.35 + ext);
        rig.harpoonCable.position.z = 0.35 + ext * 0.5;
      }
    } else {
      // Дыхание оружия наготове
      if (rig.meleeKind === 'flipper') {
        rig.meleePivot.rotation.x = -0.04 - Math.abs(Math.sin(rig.animClock * 3.0)) * 0.05;
        if (rig.flipperPiston) {
          rig.flipperPiston.position.y = 0.34;
          rig.flipperPiston.scale.y = 1;
        }
      } else if (rig.meleeKind === 'hammer') {
        rig.meleePivot.rotation.x = Math.sin(rig.animClock * 2.6) * 0.08;
        if (rig.hammerFlame) rig.hammerFlame.visible = false;
      } else if (rig.meleeKind === 'saw') {
        rig.meleePivot.position.z = 0.92;
        rig.meleePivot.rotation.y = Math.sin(rig.animClock * 5.0) * 0.05;
      } else if (rig.harpoonHead && rig.harpoonCable) {
        rig.harpoonHead.position.z = 0.72;
        rig.harpoonCable.scale.y = 0.4;
        rig.harpoonCable.position.z = 0.42;
      }
    }

    // ==================== 3. ПОВОРОТ ТУРЕЛИ, ОТДАЧА СТВОЛА И ДУЛЬНОЕ ПЛАМЯ ====================
    const desiredTurretYaw = targetState
      ? (Math.atan2(targetState.x - botState.x, targetState.z - botState.z) - (botState.yaw || 0))
      : (Math.sin(rig.animClock * 1.45) * 0.65);
    rig.turret.rotation.y += wrapAngleDelta(desiredTurretYaw - rig.turret.rotation.y) * Math.min(1, dt * 12) + stunJitter * 1.5;

    if (rig.teslaOrb) {
      rig.teslaOrb.scale.setScalar(1 + Math.sin(rig.animClock * 16) * 0.16 + rig.recoilTimer * 0.65);
    }

    if (rig.recoilTimer > 0) {
      rig.recoilTimer = Math.max(0, rig.recoilTimer - dt * 4.8);
      const kick = Math.sin(rig.recoilTimer * Math.PI);
      rig.barrelGroup.position.z = -kick * 0.38;
      rig.barrelGroup.rotation.x = -kick * 0.19;
      if (rig.muzzleFlash) {
        rig.muzzleFlash.visible = rig.recoilTimer > 0.52;
        rig.muzzleFlash.scale.setScalar(0.8 + rig.recoilTimer * 0.6);
        rig.muzzleFlash.rotation.z += dt * 25;
      }
    } else {
      rig.barrelGroup.position.z = 0;
      rig.barrelGroup.rotation.x = 0;
      if (rig.muzzleFlash) rig.muzzleFlash.visible = false;
    }

    // ==================== 4. СБИВАЕМАЯ БРОНЯ, ВСПЫШКА УРОНА, ЩИТ И ФОРСАЖ ====================
    rig.armorGroup.visible = botState.armorIntact !== false && !botState.armorBroken;

    if (rig.hitJolt > 0.15) {
      rig.mainMat.emissive.setHex(0xf97316);
      rig.mainMat.emissiveIntensity = rig.hitJolt * 1.35;
    } else if ((botState.stunSec || 0) > 0.05) {
      rig.mainMat.emissive.setHex(0xa855f7);
      rig.mainMat.emissiveIntensity = 0.55 + Math.sin(rig.animClock * 40) * 0.4;
    } else {
      rig.mainMat.emissive.setHex(0x000000);
      rig.mainMat.emissiveIntensity = 0;
    }

    if (botState.loadout.armor === 'dome_shield' && botState.shield > 1) {
      rig.shieldBubble.visible = true;
      rig.shieldMat.opacity = 0.13 + 0.22 * (botState.shield / Math.max(1, botState.maxShield)) + Math.sin(rig.animClock * 6) * 0.04;
      rig.shieldBubble.rotation.y += dt * 1.2;
      rig.shieldBubble.rotation.x += dt * 0.45;
      const shPulse = 1 + Math.sin(rig.animClock * 5.2) * 0.05;
      rig.shieldBubble.scale.setScalar(shPulse);
    } else {
      rig.shieldBubble.visible = false;
    }

    // Дым и искры повреждений при низком ХП (робот «горит»!)
    const hpRatio = botState.maxHp ? Math.max(0, botState.hp / botState.maxHp) : 1;
    if (hpRatio < 0.32 && !botState.fellOut && activeTier !== 'low') {
      rig.smokeAccum = (rig.smokeAccum || 0) + dt;
      if (rig.smokeAccum > 0.22) {
        rig.smokeAccum = 0;
        spawnSmoke3D(botState.x, 1.15, botState.z);
        if (hpRatio < 0.18 && rng() > 0.5) {
          spawnSparks3D(botState.x, 0.9, botState.z, '#fb923c', 2, false);
        }
      }
    }
    // Пульс неоновой окантовки при форсаже
    if (rig.neonMat) {
      const boostingGlow = (botState.overdriveSec || 0) > 0;
      rig.neonMat.emissiveIntensity = boostingGlow ? 2.2 + Math.sin(rig.animClock * 18) * 0.6 : 1.45;
    }

    const heatRatio = Math.min(1, (botState.heat || 0) / 100);
    rig.reactorMat.emissive.setHex(heatRatio > 0.65 ? 0xf97316 : 0x0ea5e9);
    rig.reactorMat.emissiveIntensity = 1.4 + heatRatio * 2.5 + Math.sin(rig.animClock * 10) * 0.3;

    const boosting = (botState.overdriveSec || 0) > 0 || speed > (botState.stats ? botState.stats.topSpeed * 1.08 : 11) || (isShowcase && rig.swingTimer > 0.4);
    rig.flameL.visible = boosting;
    rig.flameR.visible = boosting;
    if (boosting) {
      const fScale = 0.85 + Math.sin(rig.animClock * 48) * 0.28;
      rig.flameL.scale.set(1, fScale, 1);
      rig.flameR.scale.set(1, fScale, 1);
    }

    return rig;
  }

  function pushEvents(events, bout) {
    if (!events) return;
    // 1. Искры от попаданий, пил, мин и выстрелов (из arena-sim.js events.sparks)
    for (const sp of (events.sparks || [])) {
      spawnSparks3D(sp.x, 0.72, sp.z, sp.color || '#fde047', sp.count || 12, false);
      if ((sp.count || 0) >= 14) {
        spawnShockwave3D(sp.x, sp.z, sp.color || '#fde047', 3.6);
        camState.shake = Math.min(0.45, camState.shake + 0.16);
      }
    }
    // 2. Разлёт кусков сбитой навесной брони!
    for (const db of (events.debris || [])) {
      spawnSparks3D(db.x, 0.85, db.z, '#fb923c', 20, true);
      spawnShockwave3D(db.x, db.z, '#fbbf24', 4.2);
      camState.shake = Math.min(0.5, camState.shake + 0.28);
    }
    // 3. Звуковые/боевые триггеры: взмах молота/подъёмника, взрыв в лаве и ЭМИ-кольцо!
    for (const sfx of (events.sfx || [])) {
      if (sfx === 'explosion') {
        camState.shake = Math.min(0.55, camState.shake + 0.34);
        camState.fovKick = 1.0;
      }
      if (bout && (sfx === 'flipper' || sfx === 'hammer')) {
        if (botRigA && bout.botA.loadout.melee === sfx && bout.botA.meleeCd > 0.25) botRigA.swingTimer = 1.0;
        if (botRigB && bout.botB.loadout.melee === sfx && bout.botB.meleeCd > 0.25) botRigB.swingTimer = 1.0;
        for (let k = 0; k < extraRigs.length; k++) {
          const ex = bout.extraBots && bout.extraBots[k];
          if (extraRigs[k] && ex && ex.loadout.melee === sfx && ex.meleeCd > 0.25) extraRigs[k].swingTimer = 1.0;
        }
      }
    }
    // 4. Всплывающие события (ЭМИ, сброс в пропасть) -> 3D ударная волна!
    for (const pop of (events.pops || [])) {
      if (pop.text && (pop.text.indexOf('ЭМИ') !== -1 || pop.text.indexOf('ПРОПАСТЬ') !== -1 || pop.text.indexOf('ЛАВУ') !== -1 || pop.text.indexOf('ФОРСАЖ') !== -1)) {
        spawnShockwave3D(pop.x, pop.z, pop.color || '#38bdf8', 5.2);
        spawnSparks3D(pop.x, 0.6, pop.z, pop.color || '#fb923c', 18, false);
      }
    }
    // 5. 3D-лучи рельсотрона, трос гарпуна и ЭМИ-разряд + отдача турели!
    for (const b of (events.beams || [])) {
      spawnBeam3D(b.x1, b.z1, b.x2, b.z2, b.color || '#38bdf8', b.ttl || 0.22);
      if (bout && botRigA && Math.hypot(b.x1 - bout.botA.x, b.z1 - bout.botA.z) < 1.6) botRigA.recoilTimer = 1.0;
      if (bout && botRigB && Math.hypot(b.x1 - bout.botB.x, b.z1 - bout.botB.z) < 1.6) botRigB.recoilTimer = 1.0;
    }
  }

  function syncProjectilesAndMines(bout) {
    const projs = bout ? bout.projectiles : [];
    while (projPool.length < projs.length) {
      const m = new THREE.Mesh(
        projSharedGeo,
        new THREE.MeshBasicMaterial({ color: '#38bdf8' })
      );
      fxGroup.add(m);
      projPool.push(m);
    }
    for (let i = 0; i < projPool.length; i++) {
      if (i < projs.length) {
        projPool[i].visible = true;
        projPool[i].position.set(projs[i].x, 0.88, projs[i].z);
        projPool[i].material.color.set(projs[i].color || '#38bdf8');
        // Светящийся шлейф за снарядом (призраки затухают за 0.28с)
        if (activeTier !== 'low' && projs[i].ttl > 0.05) {
          spawnTrail3D(projs[i].x, 0.88, projs[i].z, projs[i].color || '#38bdf8', 0.65);
        }
      } else {
        projPool[i].visible = false;
      }
    }

    const mines = bout ? bout.mines : [];
    while (minePool.length < mines.length) {
      const m = new THREE.Mesh(mineSharedGeo, mineSharedMat);
      fxGroup.add(m);
      minePool.push(m);
    }
    for (let i = 0; i < minePool.length; i++) {
      if (i < mines.length) {
        minePool[i].visible = true;
        minePool[i].position.set(mines[i].x, 0.10, mines[i].z);
      } else {
        minePool[i].visible = false;
      }
    }
  }

  let arenaClock = 0;
  let emberAccum = 0;

  function stepFx(dt) {
    arenaClock += dt;
    if (lavaTex) {
      lavaTex.offset.x = (lavaTex.offset.x + dt * 0.05) % 1;
      lavaTex.offset.y = (lavaTex.offset.y + dt * 0.035) % 1;
    }
    // Дышащее море лавы + живое качание прожекторов Колизея!
    lavaSea.position.y = -3.1 + Math.sin(arenaClock * 2.1) * 0.14;
    lavaGlow.intensity = 3.9 + Math.sin(arenaClock * 4.3) * 0.7;

    // ===== КИНЕМАТОГРАФИЧНАЯ АТМОСФЕРА: небо, толпа, знамёна, пузыри, пыль, вспышки =====
    if (skyGroup.userData.stars) {
      skyGroup.userData.stars.material.opacity = 0.65 + Math.sin(arenaClock * 1.7) * 0.2;
    }
    if (skyGroup.userData.moonHalo) {
      skyGroup.userData.moonHalo.material.opacity = 0.13 + Math.sin(arenaClock * 0.9) * 0.04;
    }
    if (skyGroup.userData.clouds) {
      for (const cl of skyGroup.userData.clouds) {
        cl.mesh.position.x += dt * cl.speed;
        if (cl.mesh.position.x > 95) cl.mesh.position.x = -95;
      }
    }
    if (crowdFanMesh) {
      for (let fi = 0; fi < crowdFans.length; fi++) {
        const fan = crowdFans[fi];
        crowdFanDummy.position.set(fan.x, fan.baseY + Math.abs(Math.sin(arenaClock * fan.speed + fan.phase)) * fan.amp, fan.z);
        crowdFanDummy.rotation.set(0, fan.yaw, 0);
        crowdFanDummy.scale.set(1, 1, 1);
        crowdFanDummy.updateMatrix();
        crowdFanMesh.setMatrixAt(fi, crowdFanDummy.matrix);
      }
      crowdFanMesh.instanceMatrix.needsUpdate = true;
    }
    for (const cloth of bannerCloths) {
      const pos = cloth.geometry.attributes.position;
      const t = arenaClock * 3.2 + cloth.userData.phase;
      for (let vi = 0; vi < pos.count; vi++) {
        const vx = pos.getX(vi);
        const k = (vx + 1.3) / 2.6;
        pos.setZ(vi, Math.sin(t + vx * 2.2) * 0.22 * k);
      }
      pos.needsUpdate = true;
      cloth.geometry.computeVertexNormals();
    }
    for (const b of lavaBubbles) {
      const s = 1 + Math.sin(arenaClock * b.userData.speed + b.userData.phase) * 0.45;
      b.scale.set(s, 0.35 * s, s);
      b.position.y = -2.85 + Math.sin(arenaClock * b.userData.speed * 1.3 + b.userData.phase) * 0.18;
    }
    for (let di = 0; di < dustMotes.length; di++) {
      const mote = dustMotes[di];
      dustDummy.position.set(
        mote.x + Math.sin(arenaClock * 0.4 + mote.phase) * mote.drift * 1.8,
        mote.baseY + Math.sin(arenaClock * mote.speed + mote.phase) * 0.7,
        mote.z
      );
      dustDummy.rotation.set(mote.rotX + arenaClock * 0.5, mote.rotY + arenaClock * 0.8, 0);
      dustDummy.scale.set(1, 1, 1);
      dustDummy.updateMatrix();
      dustMesh.setMatrixAt(di, dustDummy.matrix);
    }
    if (dustMesh) dustMesh.instanceMatrix.needsUpdate = true;
    // Затухание вспышки взрыва
    if (flashState.intensity > 0.01) {
      flashState.intensity = Math.max(0, flashState.intensity - dt * flashState.decay * 8);
      flashLight.intensity = flashState.intensity;
    } else {
      flashLight.intensity = 0;
    }
    // Пульс неонового кольца арены и кромки обрыва
    if (arenaWallRing) {
      const base = arenaWallRing.userData.baseEmissive || 0.45;
      arenaWallRing.material.emissiveIntensity = base + Math.sin(arenaClock * 3.4) * 0.28;
    }
    for (const ch of arenaGroup.children) {
      if (ch.userData && ch.userData.isCenterRing) {
        ch.material.opacity = 0.42 + Math.sin(arenaClock * 2.6) * 0.18;
        ch.rotation.z += dt * 0.25;
      }
    }

    for (const sb of searchBeams) {
      const tx = Math.sin(arenaClock * 0.85 + sb.phase) * 7.5;
      const tz = Math.cos(arenaClock * 0.72 + sb.phase * 1.3) * 7.5;
      sb.pivot.lookAt(tx, 0.4, tz);
    }

    // Всплывающие огненные искры лавы вокруг кромки арены
    emberAccum += dt;
    if (emberAccum > 0.14 && debrisList.length < 70) {
      emberAccum = 0;
      const ea = rng() * Math.PI * 2;
      const er = 12.2 + rng() * 4.5;
      spawnSparks3D(Math.cos(ea) * er, -2.4, Math.sin(ea) * er, '#fb923c', 1, false);
    }

    for (const s of sawMeshes) {
      s.rotation.y += dt * 24;
    }
    if (empSpire) {
      empSpire.rotation.y += dt * 3.2;
      if (Math.sin(arenaClock * 17) > 0.92 && beamList.length < 10) {
        const za = rng() * Math.PI * 2;
        spawnBeam3D(0, 0, Math.cos(za) * 3.6, Math.sin(za) * 3.6, '#38bdf8', 0.12);
      }
    }

    for (let i = debrisList.length - 1; i >= 0; i--) {
      const d = debrisList[i];
      d.ttl -= dt;
      if (d.ttl <= 0) {
        d.mesh.visible = false;
        (d.isChunk ? chunkPool : sparkPool).push(d.mesh);
        debrisList.splice(i, 1);
        continue;
      }
      d.vy -= 18 * dt;
      d.mesh.position.x += d.vx * dt;
      d.mesh.position.y += d.vy * dt;
      d.mesh.position.z += d.vz * dt;
      if (d.mesh.position.y < 0.08 && Math.hypot(d.mesh.position.x, d.mesh.position.z) < 12) {
        d.mesh.position.y = 0.08;
        d.vy = Math.abs(d.vy) * 0.42;
      }
      d.mesh.rotation.x += d.rx * dt;
      d.mesh.rotation.z += d.rz * dt;
    }

    for (let i = ringList.length - 1; i >= 0; i--) {
      const r = ringList[i];
      r.ttl -= dt;
      if (r.ttl <= 0) {
        r.mesh.visible = false;
        ringPool.push(r);
        ringList.splice(i, 1);
        continue;
      }
      const k = 1 - r.ttl / r.maxTtl;
      const sc = 1 + k * r.maxScale;
      r.mesh.scale.setScalar(sc);
      r.mat.opacity = (1 - k) * 0.85;
    }

    for (let i = beamList.length - 1; i >= 0; i--) {
      const b = beamList[i];
      b.ttl -= dt;
      if (b.ttl <= 0) {
        b.mesh.visible = false;
        beamPool.push(b);
        beamList.splice(i, 1);
        continue;
      }
      b.mat.opacity = b.ttl / b.maxTtl;
    }
    for (let i = trailList.length - 1; i >= 0; i--) {
      const t = trailList[i];
      t.ttl -= dt;
      if (t.ttl <= 0) {
        t.mesh.visible = false;
        trailPool.push(t);
        trailList.splice(i, 1);
        continue;
      }
      t.mat.opacity = (t.ttl / t.maxTtl) * 0.5;
    }
    for (let i = smokeList.length - 1; i >= 0; i--) {
      const s = smokeList[i];
      s.ttl -= dt;
      if (s.ttl <= 0) {
        s.mesh.visible = false;
        smokePool.push(s);
        smokeList.splice(i, 1);
        continue;
      }
      s.mesh.position.y += s.vy * dt;
      s.mesh.scale.setScalar(s.mesh.scale.x + dt * 0.9);
      s.mat.opacity = (s.ttl / s.maxTtl) * 0.45;
    }
    if (aimReticle.visible) {
      aimReticle.rotation.y += dt * 3.0;
    }
  }

  const tmpTargetPos = new THREE.Vector3();
  const tmpTargetLook = new THREE.Vector3();
  const raycaster = new THREE.Raycaster();
  const ndcVec2 = new THREE.Vector2();
  const aimGroundPlane = new THREE.Plane(new THREE.Vector3(0, 1, 0), -0.5);
  const rayHitVec = new THREE.Vector3();

  function stepAutoQualityGovernor(dt) {
    if (dt > 0.001 && dt < 0.25) {
      const instFps = 1 / dt;
      fpsEma += (instFps - fpsEma) * 0.08;
    }
    if (qualityMode !== 'auto') return;
    governorCooldown -= dt;
    if (governorCooldown > 0) return;
    if (fpsEma < 42 && activeTier !== 'low') {
      applyQualityTier(activeTier === 'high' ? 'med' : 'low');
      governorCooldown = 2.5;
    } else if (fpsEma > 57 && activeTier === 'low' && !isSmallScreen) {
      applyQualityTier('med');
      governorCooldown = 3.5;
    }
  }

  function renderFrame(game, dt) {
    stepAutoQualityGovernor(dt);
    const bout = game.getActiveBout();
    const campaign = game.campaign;

    if (bout) {
      rebuildArena(bout.arena);
      const paintA = bout.botA.paint || campaign.paint || '#0ea5e9';
      const paintB = bout.botB.paint || (bout.opponent && bout.opponent.paint) || (bout.opponent && bout.opponent.isBoss ? '#e11d48' : '#ef4444');
      botRigA = updateFighterRig(botRigA, bout.botA, bout.botB, dt, paintA, false);
      botRigB = updateFighterRig(botRigB, bout.botB, bout.botA, dt, paintB, Boolean(bout.opponent && bout.opponent.isBoss));
      if (botRigB) botRigB.root.visible = true;

      // Доп. 3D-бойцы в режиме «Королевская свалка 4 ботов»!
      const exList = bout.extraBots || [];
      for (let ei = 0; ei < extraRigs.length; ei++) {
        if (ei < exList.length && exList[ei]) {
          const eb = exList[ei];
          extraRigs[ei] = updateFighterRig(extraRigs[ei], eb, bout.botA, dt, eb.paint || '#eab308', false);
          extraRigs[ei].root.visible = true;
        } else if (extraRigs[ei]) {
          extraRigs[ei].root.visible = false;
        }
      }
      syncProjectilesAndMines(bout);

      // Умная ТВ-камера с автомасштабом под портретный телефон и широкий монитор ПК (держит всех живых бойцов в кадре!)
      let minX = bout.botA.x, maxX = bout.botA.x;
      let minZ = bout.botA.z, maxZ = bout.botA.z;
      if (bout.botB && !(bout.botB.hp <= 0 && bout.botB.fellOut)) {
        if (bout.botB.x < minX) minX = bout.botB.x;
        if (bout.botB.x > maxX) maxX = bout.botB.x;
        if (bout.botB.z < minZ) minZ = bout.botB.z;
        if (bout.botB.z > maxZ) maxZ = bout.botB.z;
      }
      for (let ei = 0; ei < exList.length; ei++) {
        const tb = exList[ei];
        if (!tb || (tb.hp <= 0 && tb.fellOut)) continue;
        if (tb.x < minX) minX = tb.x;
        if (tb.x > maxX) maxX = tb.x;
        if (tb.z < minZ) minZ = tb.z;
        if (tb.z > maxZ) maxZ = tb.z;
      }
      const midX = (minX + maxX) * 0.5;
      const midZ = (minZ + maxZ) * 0.5;
      const sep = Math.hypot(maxX - minX, maxZ - minZ);
      const effZoom = camState.userDistMul * camState.aspectDistMul;
      const isKO = Boolean(bout.finished && (bout.botA.hp <= 0 || bout.botB.hp <= 0));
      const koWinner = bout.botA.hp > 0 ? bout.botA : bout.botB;

      if (isKO && camState.mode === 'broadcast' && !bout.isShowMatch) {
        const closeDist = 8.5 * effZoom;
        tmpTargetPos.set(
          koWinner.x + Math.sin(camState.userYawOffset) * closeDist,
          4.8,
          koWinner.z - Math.cos(camState.userYawOffset) * closeDist
        );
        tmpTargetLook.set(koWinner.x, 1.05, koWinner.z);
      } else if (camState.mode === 'chase' && !bout.isShowMatch) {
        const backDist = 6.8 * effZoom;
        tmpTargetPos.set(
          bout.botA.x - Math.sin(bout.botA.yaw) * backDist,
          3.9,
          bout.botA.z - Math.cos(bout.botA.yaw) * backDist
        );
        tmpTargetLook.set(
          bout.botA.x + Math.sin(bout.botA.yaw) * 5.0,
          1.0,
          bout.botA.z + Math.cos(bout.botA.yaw) * 5.0
        );
      } else if (camState.mode === 'top') {
        tmpTargetPos.set(midX * 0.35, 22.5 * effZoom, midZ * 0.35 - 3.5);
        tmpTargetLook.set(midX * 0.4, 0.5, midZ * 0.4);
      } else {
        if (bout.isShowMatch && !camState.dragging) {
          camState.userYawOffset += dt * 0.22;
        }
        const dist = Math.max(10.5, Math.min(22.0, 9.2 + sep * 0.74)) * effZoom;
        const h = Math.sin(camState.userPitch) * dist + 2.2;
        const rHoriz = Math.cos(camState.userPitch) * dist;
        tmpTargetPos.set(
          midX * 0.6 + Math.sin(camState.userYawOffset) * rHoriz,
          h,
          midZ * 0.6 - Math.cos(camState.userYawOffset) * rHoriz
        );
        tmpTargetLook.set(midX * 0.75, 0.85, midZ * 0.75);
      }

      camState.curPos.lerp(tmpTargetPos, Math.min(1, dt * 6.5));
      camState.curLook.lerp(tmpTargetLook, Math.min(1, dt * 8.5));
    } else {
      // Крупный план твоего 3D-робота на подиуме Колизея при сборке — с живой демонстрацией шасси и ударов!
      rebuildArena({ id: 0, radius: 11.5, openCliff: true, saws: [], empCenter: false });
      const previewState = {
        isShowcase: true,
        x: 0, z: 0, yaw: 0, vx: 0, vz: 3.6,
        fellOut: false, armorBroken: false, armorIntact: true,
        shield: campaign.loadout.armor === 'dome_shield' ? 58 : 0, maxShield: 58,
        heat: 20, overdriveSec: 0,
        loadout: campaign.loadout,
        stats: { topSpeed: 10 }
      };
      botRigA = updateFighterRig(botRigA, previewState, null, dt, campaign.paint || '#0ea5e9', false);
      if (botRigB) botRigB.root.visible = false;
      for (let ei = 0; ei < extraRigs.length; ei++) {
        if (extraRigs[ei]) extraRigs[ei].root.visible = false;
      }
      syncProjectilesAndMines(null);

      if (!camState.dragging) camState.userYawOffset += dt * 0.45;
      const dist = 6.1 * camState.userDistMul * Math.min(1.18, camState.aspectDistMul);
      tmpTargetPos.set(
        Math.sin(camState.userYawOffset) * dist,
        2.65,
        -Math.cos(camState.userYawOffset) * dist
      );
      tmpTargetLook.set(0, 0.78, 0);
      camState.curPos.lerp(tmpTargetPos, Math.min(1, dt * 7));
      camState.curLook.lerp(tmpTargetLook, Math.min(1, dt * 8));
    }

    stepFx(dt);

    // Кинематографичная камера: FOV-удар при взрывах + наезд при нокауте
    camState.fovKick = Math.max(0, (camState.fovKick || 0) - dt * 14);
    const baseFov = camState.baseFov || camera.fov;
    const targetFov = baseFov + camState.fovKick * 6;
    if (Math.abs(targetFov - camera.fov) > 0.05) {
      camera.fov = targetFov;
      camera.updateProjectionMatrix();
    }
    if (camState.shake > 0.001) {
      camState.shake = Math.max(0, camState.shake - dt * 1.8);
      camera.position.set(
        camState.curPos.x + (rng() - 0.5) * camState.shake,
        camState.curPos.y + (rng() - 0.5) * camState.shake,
        camState.curPos.z + (rng() - 0.5) * camState.shake
      );
    } else {
      camera.position.copy(camState.curPos);
    }
    camera.lookAt(camState.curLook);

    if (contextLostFallback) {
      contextLostFallback.renderFrame(game, dt);
      return;
    }

    renderer.render(scene, camera);

    // Однократная самодиагностика на 4-м кадре: если видеодрайвер устройства выдал полностью чёрный буфер — мгновенно включаем яркий 2.5D-рендер!
    camState.renderedCount = (camState.renderedCount || 0) + 1;
    if (camState.renderedCount === 4) {
      try {
        const gl = renderer.getContext && renderer.getContext();
        if (gl && typeof gl.readPixels === 'function' && gl.drawingBufferWidth > 8 && gl.drawingBufferHeight > 8) {
          const px = new Uint8Array(4);
          const cx = gl.drawingBufferWidth >> 1;
          const cy = gl.drawingBufferHeight >> 1;
          let maxLum = 0;
          const pts = [[cx, cy], [cx, Math.floor(cy * 0.65)], [Math.floor(cx * 0.7), cy]];
          for (let i = 0; i < pts.length; i++) {
            gl.readPixels(pts[i][0], pts[i][1], 1, 1, gl.RGBA, gl.UNSIGNED_BYTE, px);
            const lum = px[0] + px[1] + px[2];
            if (lum > maxLum) maxLum = lum;
          }
          if (maxLum < 12) {
            activateSoftwareFallback().renderFrame(game, dt);
          }
        }
      } catch (e) { void e; }
    }
  }

  function screenToArenaGround(clientX, clientY) {
    const rect = canvas.getBoundingClientRect();
    if (!rect.width || !rect.height) return null;
    ndcVec2.set(
      ((clientX - rect.left) / rect.width) * 2 - 1,
      -((clientY - rect.top) / rect.height) * 2 + 1
    );
    raycaster.setFromCamera(ndcVec2, camera);
    if (raycaster.ray.intersectPlane(aimGroundPlane, rayHitVec)) {
      return { x: rayHitVec.x, z: rayHitVec.z };
    }
    return null;
  }

  const projVec = new THREE.Vector3();
  function projectWorldToScreen(wx, wy, wz, viewW, viewH) {
    if (contextLostFallback) {
      return contextLostFallback.projectWorldToScreen(wx, wy, wz, viewW, viewH);
    }
    projVec.set(wx, wy, wz);
    projVec.project(camera);
    if (projVec.z > 1) return null;
    return {
      x: (projVec.x * 0.5 + 0.5) * viewW,
      y: (-projVec.y * 0.5 + 0.5) * viewH
    };
  }

  function cycleCameraMode() {
    const order = ['broadcast', 'chase', 'top'];
    camState.mode = order[(order.indexOf(camState.mode) + 1) % order.length];
    return camState.mode;
  }

  function focusShowcase() {
    camState.userDistMul = 0.88;
    camState.userPitch = 0.38;
  }

  function triggerDemoAttack() {
    if (botRigA) {
      botRigA.swingTimer = 1.0;
      botRigA.recoilTimer = 1.0;
      const yaw = botRigA.root.rotation.y || 0;
      const hx = botRigA.root.position.x + Math.sin(yaw) * 1.5;
      const hz = botRigA.root.position.z + Math.cos(yaw) * 1.5;
      spawnSparks3D(hx, 0.72, hz, '#fde047', 18, false);
      spawnShockwave3D(hx, hz, '#f97316', 3.4);
      spawnBeam3D(botRigA.root.position.x, botRigA.root.position.z, hx * 2.2, hz * 2.2, '#38bdf8', 0.24);
      camState.shake = 0.22;
    }
  }

  function zoomBy(step) {
    camState.userDistMul = Math.max(0.55, Math.min(1.75, camState.userDistMul + step));
    return camState.userDistMul;
  }

  function setManualCombatMouse(active) {
    camState.manualCombatMouse = Boolean(active);
  }

  function getCameraForwardYaw() {
    return Math.atan2(camState.curLook.x - camState.curPos.x, camState.curLook.z - camState.curPos.z);
  }

  function setAimReticle(x, z, visible) {
    aimReticle.visible = Boolean(visible);
    if (visible) {
      aimReticle.position.x = x;
      aimReticle.position.z = z;
    }
  }

  function setQualityMode(mode) {
    qualityMode = (mode === 'perf' || mode === 'high') ? mode : 'auto';
    if (qualityMode === 'perf') applyQualityTier('low');
    else if (qualityMode === 'high') applyQualityTier('high');
    else applyQualityTier(isSmallScreen ? 'med' : 'high');
    return qualityMode;
  }

  function cycleQualityMode() {
    const order = ['auto', 'perf', 'high'];
    return setQualityMode(order[(order.indexOf(qualityMode) + 1) % order.length]);
  }

  return {
    isWebGL: true,
    resize,
    setSafeInsets,
    zoomBy,
    setManualCombatMouse,
    getCameraForwardYaw,
    setAimReticle,
    setQualityMode,
    cycleQualityMode,
    getQualityMode: () => qualityMode,
    getFps: () => Math.round(fpsEma),
    renderFrame,
    pushEvents,
    screenToArenaGround,
    projectWorldToScreen,
    cycleCameraMode,
    focusShowcase,
    triggerDemoAttack,
    getCameraMode: () => camState.mode
  };
}

function createHeadlessStage(canvas) {
  let mode = 'broadcast';
  let swW = 960;
  let swH = 540;
  let camYaw = 0.35;
  let swClock = 0;
  let zoomMul = 1.0;
  const swBeams = [];
  const swSparks = [];

  function swProject(wx, wy, wz, w, h) {
    const cy = Math.cos(camYaw), sy = Math.sin(camYaw);
    const rx = wx * cy - wz * sy;
    const rz = wx * sy + wz * cy + 20.5 * zoomMul;
    if (rz < 1.5) return null;
    const fov = Math.min(w, h) * 0.96;
    return {
      x: w * 0.5 + (rx / rz) * fov,
      y: h * 0.54 - ((wy - 5.2 + rz * 0.23) / rz) * fov,
      scale: fov / rz,
      rz
    };
  }

  function pushEvents(events) {
    if (!events) return;
    for (const b of (events.beams || [])) {
      if (swBeams.length < 18) {
        swBeams.push({ x1: b.x1, z1: b.z1, x2: b.x2, z2: b.z2, color: b.color || '#38bdf8', ttl: b.ttl || 0.22 });
      }
    }
    for (const sp of (events.sparks || [])) {
      const cnt = Math.min(8, sp.count || 4);
      for (let i = 0; i < cnt && swSparks.length < 48; i++) {
        const a = (i / cnt) * Math.PI * 2 + swClock * 5;
        swSparks.push({ x: sp.x, y: 0.7, z: sp.z, vx: Math.cos(a) * 5, vy: 4.5, vz: Math.sin(a) * 5, color: sp.color || '#fde047', ttl: 0.36 });
      }
    }
  }

  function renderSoftwareFrame(game, dt) {
    const stepDt = dt || 0.016;
    swClock += stepDt;
    if (!canvas || typeof canvas.getContext !== 'function') return;
    const ctx = canvas.getContext('2d');
    if (!ctx || typeof ctx.fillRect !== 'function') return;
    const w = canvas.width || swW;
    const h = canvas.height || swH;

    const bout = game && game.getActiveBout ? game.getActiveBout() : null;
    if (!bout || bout.isShowMatch) camYaw += stepDt * 0.16;

    // Небо Колизея и раскалённое море лавы внизу
    ctx.fillStyle = '#132340';
    ctx.fillRect(0, 0, w, h);
    ctx.fillStyle = '#7c2d12';
    ctx.fillRect(0, Math.floor(h * 0.36), w, Math.ceil(h * 0.64));
    ctx.fillStyle = 'rgba(249, 115, 22, 0.42)';
    for (let ring = 0; ring < 3; ring++) {
      const lr = 14.5 + ring * 4.2 + Math.sin(swClock * 2.2 + ring) * 0.5;
      ctx.beginPath();
      for (let i = 0; i <= 36; i++) {
        const a = (i / 36) * Math.PI * 2;
        const p = swProject(Math.cos(a) * lr, -2.4, Math.sin(a) * lr, w, h);
        if (!p) continue;
        if (i === 0) ctx.moveTo(p.x, p.y);
        else ctx.lineTo(p.x, p.y);
      }
      ctx.lineWidth = 3;
      ctx.strokeStyle = ring === 0 ? '#fbbf24' : '#fb923c';
      if (typeof ctx.stroke === 'function') ctx.stroke();
    }

    const r = (bout && bout.arena && bout.arena.radius) || 12;

    // Цоколь и светлый стальной настил круглой арены
    ctx.beginPath();
    for (let i = 0; i <= 48; i++) {
      const a = (i / 48) * Math.PI * 2;
      const p = swProject(Math.cos(a) * r, 0, Math.sin(a) * r, w, h);
      if (!p) continue;
      if (i === 0) ctx.moveTo(p.x, p.y);
      else ctx.lineTo(p.x, p.y);
    }
    ctx.fillStyle = '#4e6587';
    ctx.fill();
    ctx.lineWidth = 7;
    ctx.strokeStyle = '#fbbf24';
    ctx.stroke();

    // Голубое тактическое кольцо в центре арены
    ctx.beginPath();
    for (let i = 0; i <= 40; i++) {
      const a = (i / 40) * Math.PI * 2;
      const p = swProject(Math.cos(a) * (r * 0.44), 0.02, Math.sin(a) * (r * 0.44), w, h);
      if (!p) continue;
      if (i === 0) ctx.moveTo(p.x, p.y);
      else ctx.lineTo(p.x, p.y);
    }
    ctx.lineWidth = 2.5;
    ctx.strokeStyle = '#38bdf8';
    ctx.stroke();

    // Напольные пилы арены
    for (const sw of ((bout && bout.arena && bout.arena.saws) || [])) {
      const ps = swProject(sw.x, 0.08, sw.z, w, h);
      if (!ps) continue;
      ctx.beginPath();
      ctx.arc(ps.x, ps.y, Math.max(8, ps.scale * sw.r), 0, Math.PI * 2);
      ctx.fillStyle = '#e2e8f0';
      ctx.fill();
      ctx.lineWidth = 3;
      ctx.strokeStyle = '#f97316';
      ctx.stroke();
    }

    // Боевые 3D-проекции роботов с корпусом, пушкой и энергощитом
    const bots = bout
      ? [
          Object.assign({}, bout.botA, { paint: bout.botA.paint || (game.campaign && game.campaign.paint) || '#0ea5e9' }),
          Object.assign({}, bout.botB, { paint: bout.botB.paint || (bout.opponent && bout.opponent.paint) || '#ef4444' })
        ].concat(bout.extraBots || [])
      : [{ x: 0, z: 0, yaw: camYaw * 2, hp: 100, maxHp: 100, paint: (game && game.campaign && game.campaign.paint) || '#0ea5e9' }];

    const projectedBots = [];
    for (const b of bots) {
      if (!b) continue;
      const by = b.fellOut ? -2.2 : (0.55 + (b.airY || 0));
      const p = swProject(b.x, by, b.z, w, h);
      if (p) projectedBots.push({ b, p, by });
    }
    projectedBots.sort((a, b) => b.p.rz - a.p.rz);

    for (const item of projectedBots) {
      const { b, p } = item;
      const rad = Math.max(13, p.scale * 1.05);
      const nose = swProject(b.x + Math.sin(b.yaw || 0) * 1.35, item.by, b.z + Math.cos(b.yaw || 0) * 1.35, w, h);

      // Тень под роботом
      if (!b.fellOut) {
        const sh = swProject(b.x, 0.02, b.z, w, h);
        if (sh) {
          ctx.fillStyle = 'rgba(7, 13, 25, 0.5)';
          ctx.beginPath();
          ctx.arc(sh.x, sh.y + rad * 0.25, rad * 0.95, 0, Math.PI * 2);
          ctx.fill();
        }
      }

      // Бронекорпус
      ctx.fillStyle = b.paint || '#0ea5e9';
      ctx.beginPath();
      ctx.arc(p.x, p.y, rad, 0, Math.PI * 2);
      ctx.fill();
      ctx.lineWidth = 2.5;
      ctx.strokeStyle = '#f8fafc';
      ctx.stroke();

      // Ствол оружия / направление атаки
      if (nose) {
        ctx.beginPath();
        ctx.moveTo(p.x, p.y - rad * 0.15);
        ctx.lineTo(nose.x, nose.y - rad * 0.1);
        ctx.lineWidth = Math.max(4, rad * 0.34);
        ctx.strokeStyle = '#fde047';
        ctx.stroke();
      }

      // Купольный энергощит
      if ((b.shield || 0) > 2) {
        ctx.beginPath();
        ctx.arc(p.x, p.y, rad * 1.32, 0, Math.PI * 2);
        ctx.lineWidth = 2;
        ctx.strokeStyle = 'rgba(56, 189, 248, 0.75)';
        ctx.stroke();
      }
    }

    // Снаряды, мины, лучи рельсотрона и искры
    for (const pr of ((bout && bout.projectiles) || [])) {
      const pp = swProject(pr.x, 0.85, pr.z, w, h);
      if (!pp) continue;
      ctx.fillStyle = pr.color || '#38bdf8';
      ctx.beginPath();
      ctx.arc(pp.x, pp.y, Math.max(4, pp.scale * 0.24), 0, Math.PI * 2);
      ctx.fill();
    }
    for (let i = swBeams.length - 1; i >= 0; i--) {
      const bm = swBeams[i];
      bm.ttl -= stepDt;
      if (bm.ttl <= 0) { swBeams.splice(i, 1); continue; }
      const p1 = swProject(bm.x1, 0.85, bm.z1, w, h);
      const p2 = swProject(bm.x2, 0.85, bm.z2, w, h);
      if (p1 && p2) {
        ctx.beginPath();
        ctx.moveTo(p1.x, p1.y);
        ctx.lineTo(p2.x, p2.y);
        ctx.lineWidth = 3.5;
        ctx.strokeStyle = bm.color;
        ctx.stroke();
      }
    }
    for (let i = swSparks.length - 1; i >= 0; i--) {
      const sp = swSparks[i];
      sp.ttl -= stepDt;
      if (sp.ttl <= 0) { swSparks.splice(i, 1); continue; }
      sp.vy -= 14 * stepDt;
      sp.x += sp.vx * stepDt; sp.y += sp.vy * stepDt; sp.z += sp.vz * stepDt;
      const ps = swProject(sp.x, Math.max(0.05, sp.y), sp.z, w, h);
      if (ps) {
        ctx.fillStyle = sp.color;
        ctx.fillRect(ps.x - 2, ps.y - 2, 4, 4);
      }
    }
  }

  return {
    isWebGL: false,
    resize(w, h) {
      swW = Math.max(320, Math.floor(w || 960));
      swH = Math.max(220, Math.floor(h || 540));
      if (canvas) { canvas.width = swW; canvas.height = swH; }
    },
    setSafeInsets() {},
    zoomBy(step) { zoomMul = Math.max(0.6, Math.min(1.7, zoomMul + (step || 0))); return zoomMul; },
    setManualCombatMouse() {},
    getCameraForwardYaw() { return camYaw; },
    setAimReticle() {},
    setQualityMode(m) { return m || 'auto'; },
    cycleQualityMode() { return 'auto'; },
    getQualityMode() { return 'auto'; },
    getFps() { return 60; },
    renderFrame: renderSoftwareFrame,
    pushEvents,
    screenToArenaGround() { return { x: 0, z: 5 }; },
    projectWorldToScreen(wx, wy, wz, w, h) {
      const p = swProject(wx, wy, wz, w || swW, h || swH);
      return p ? { x: p.x, y: p.y } : null;
    },
    cycleCameraMode() {
      const order = ['broadcast', 'chase', 'top'];
      mode = order[(order.indexOf(mode) + 1) % order.length];
      return mode;
    },
    focusShowcase() {},
    triggerDemoAttack() {},
    getCameraMode: () => mode
  };
}
