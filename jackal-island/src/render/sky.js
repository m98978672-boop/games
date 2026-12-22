// Небо: градиент, солнце, луна, звёзды и облака. Следит за временем суток.
import { fbm2 } from '../core/noise.js';
import { smoothstep } from '../core/noise.js';

const THREE = window.THREE;

const mixColor = (target, a, b, t) => target.setRGB(a[0] + (b[0] - a[0]) * t, a[1] + (b[1] - a[1]) * t, a[2] + (b[2] - a[2]) * t);

const DAY = { top: [0.33, 0.56, 0.93], horizon: [0.68, 0.82, 0.97], tint: [1, 0.98, 0.95] };
const NIGHT = { top: [0.01, 0.02, 0.07], horizon: [0.05, 0.08, 0.17], tint: [0.55, 0.66, 1] };
const DUSK = { top: [0.24, 0.27, 0.52], horizon: [0.93, 0.55, 0.36], tint: [1, 0.74, 0.55] };

export class Sky {
  constructor(scene, shared) {
    this.shared = shared;
    this.group = new THREE.Group();
    scene.add(this.group);
    this.top = new THREE.Color();
    this.horizon = new THREE.Color();
    this.duskCloudColor = new THREE.Color(1, 0.7, 0.55);
    this.cloudSkyColor = new THREE.Color(0.24, 0.28, 0.35);
    this.cloudHorizonColor = new THREE.Color(0.32, 0.37, 0.44);
    this.weatherFogColor = new THREE.Color();

    const dome = new THREE.Mesh(new THREE.SphereGeometry(400, 24, 16), new THREE.ShaderMaterial({
      uniforms: {
        uTop: { value: this.top },
        uHorizon: { value: this.horizon },
        uSun: { value: new THREE.Vector3(0, 1, 0) },
        uGlow: { value: new THREE.Color(1, 0.6, 0.3) },
        uGlowAmount: { value: 0 },
      },
      vertexShader: 'varying vec3 vDir; void main() { vDir = normalize(position); gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0); }',
      fragmentShader: `
        uniform vec3 uTop, uHorizon, uSun, uGlow; uniform float uGlowAmount; varying vec3 vDir;
        void main() {
          float h = clamp(vDir.y * 1.8, 0.0, 1.0);
          vec3 c = mix(uHorizon, uTop, pow(h, 0.7));
          float s = max(dot(normalize(vDir), uSun), 0.0);
          c += uGlow * (pow(s, 8.0) * 0.45) * uGlowAmount * (1.0 - h * 0.6);
          gl_FragColor = vec4(c, 1.0);
        }`,
      side: THREE.BackSide,
      depthWrite: false,
    }));
    dome.renderOrder = -10;
    dome.frustumCulled = false;
    this.dome = dome;
    this.group.add(dome);

    this.sun = this.disc('#fff7d6', '#ffd966', 46);
    this.moon = this.disc('#e8eef8', '#9fb0d0', 30, true);

    const stars = new Float32Array(900 * 3);
    let seed = 9;
    const rnd = () => { seed = (seed * 16807) % 2147483647; return seed / 2147483647; };
    for (let i = 0; i < 900; i++) {
      const u = rnd() * 2 - 1;
      const a = rnd() * Math.PI * 2;
      const r = Math.sqrt(1 - u * u);
      stars.set([Math.cos(a) * r * 380, Math.abs(u) * 380, Math.sin(a) * r * 380], i * 3);
    }
    const starGeo = new THREE.BufferGeometry();
    starGeo.setAttribute('position', new THREE.BufferAttribute(stars, 3));
    this.stars = new THREE.Points(starGeo, new THREE.PointsMaterial({ color: 0xffffff, size: 1.6, sizeAttenuation: false, transparent: true, depthWrite: false }));
    this.stars.renderOrder = -9;
    this.stars.frustumCulled = false;
    this.group.add(this.stars);

    this.clouds = this.makeClouds();
    scene.add(this.clouds);
  }

  disc(inner, outer, size, crater = false) {
    const canvas = document.createElement('canvas');
    canvas.width = 32;
    canvas.height = 32;
    const g = canvas.getContext('2d');
    g.fillStyle = outer;
    g.fillRect(6, 6, 20, 20);
    g.fillStyle = inner;
    g.fillRect(8, 8, 16, 16);
    if (crater) {
      g.fillStyle = outer;
      g.fillRect(11, 11, 4, 4);
      g.fillRect(18, 16, 3, 3);
      g.fillRect(12, 19, 2, 2);
    }
    const tex = new THREE.CanvasTexture(canvas);
    tex.magFilter = THREE.NearestFilter;
    const sprite = new THREE.Sprite(new THREE.SpriteMaterial({ map: tex, transparent: true, depthWrite: false, fog: false }));
    sprite.scale.set(size, size, 1);
    sprite.renderOrder = -8;
    this.group.add(sprite);
    return sprite;
  }

  makeClouds() {
    const n = 256;
    const data = new Uint8Array(n * n * 4);
    for (let y = 0; y < n; y++) {
      for (let x = 0; x < n; x++) {
        // Периодический шум, чтобы облака бесшовно повторялись.
        const u = (x / n) * Math.PI * 2;
        const v = (y / n) * Math.PI * 2;
        const value = fbm2(Math.cos(u) * 3 + Math.sin(v) * 2 + 10, Math.sin(u) * 3 + Math.cos(v) * 2 + 20, 4242, 4);
        data.set([Math.round(value * 255), Math.round(value * 255), Math.round(value * 255), 255], (y * n + x) * 4);
      }
    }
    const tex = new THREE.DataTexture(data, n, n, THREE.RGBAFormat);
    tex.wrapS = THREE.RepeatWrapping;
    tex.wrapT = THREE.RepeatWrapping;
    tex.magFilter = THREE.LinearFilter;
    tex.minFilter = THREE.LinearFilter;
    tex.needsUpdate = true;
    const mat = new THREE.ShaderMaterial({
      uniforms: { map: { value: tex }, uOffset: { value: new THREE.Vector2() }, uColor: { value: new THREE.Color(1, 1, 1) }, uOpacity: { value: 0.75 }, uCoverage: { value: 0.35 } },
      vertexShader: 'varying vec2 vPos; void main() { vec4 w = modelMatrix * vec4(position, 1.0); vPos = w.xz; gl_Position = projectionMatrix * viewMatrix * w; }',
      fragmentShader: `
        uniform sampler2D map; uniform vec2 uOffset; uniform vec3 uColor; uniform float uOpacity; uniform float uCoverage; varying vec2 vPos;
        void main() {
          vec4 t = texture2D(map, vPos / 1100.0 + uOffset);
          float coverage = mix(0.68, 0.24, uCoverage);
          float density = smoothstep(coverage - 0.04, coverage + 0.12, t.r);
          if (density < 0.015) discard;
          gl_FragColor = vec4(uColor, uOpacity * density);
        }`,
      transparent: true,
      depthWrite: false,
      side: THREE.DoubleSide,
    });
    const mesh = new THREE.Mesh(new THREE.PlaneGeometry(1000, 1000), mat);
    mesh.rotation.x = -Math.PI / 2;
    mesh.position.y = 92;
    mesh.frustumCulled = false;
    return mesh;
  }

  // hour: 0..24. Возвращает «дневной» коэффициент 0..1.
  update(hour, camera, time, underwater, weather = null) {
    const day = smoothstep(4.8, 6.8, hour) * (1 - smoothstep(19, 21, hour));
    const dusk = Math.max(
      smoothstep(4.5, 5.8, hour) * (1 - smoothstep(6, 7.4, hour)),
      smoothstep(18, 19.6, hour) * (1 - smoothstep(20, 21.2, hour)),
    );
    const top = [];
    const horizon = [];
    const tint = [];
    for (let i = 0; i < 3; i++) {
      top[i] = NIGHT.top[i] + (DAY.top[i] - NIGHT.top[i]) * day;
      horizon[i] = NIGHT.horizon[i] + (DAY.horizon[i] - NIGHT.horizon[i]) * day;
      tint[i] = NIGHT.tint[i] + (DAY.tint[i] - NIGHT.tint[i]) * day;
    }
    mixColor(this.top, top, DUSK.top, dusk * 0.7);
    mixColor(this.horizon, horizon, DUSK.horizon, dusk * 0.8);
    mixColor(this.shared.uSkyTint.value, tint, DUSK.tint, dusk * 0.7);

    // Погода затемняет небо, а не только добавляет дождь поверх ясного дня.
    const cloud = Math.max(0, Math.min(1, weather?.cloud || 0));
    const rain = Math.max(0, Math.min(1, weather?.rain || 0));
    const fog = Math.max(0, Math.min(1, weather?.fog || 0));
    const storm = Math.max(0, (cloud - 0.35) / 0.65);
    const gloom = Math.max(cloud * 0.35, storm * 0.75, rain * 0.25);
    this.top.lerp(this.cloudSkyColor, gloom);
    this.horizon.lerp(this.cloudHorizonColor, gloom);
    this.shared.uDay.value = (0.22 + 0.78 * day) * (1 - gloom * 0.45);
    this.shared.uFogColor.value.copy(this.horizon);
    if (fog > 0) {
      const grey = 0.34 + day * 0.18;
      this.weatherFogColor.setRGB(grey * 0.9, grey, grey * 1.08);
      this.shared.uFogColor.value.lerp(this.weatherFogColor, fog * 0.72);
    }

    // Солнце восходит на востоке (+x) около 5:30 и садится около 20:30.
    const a = ((hour - 5.5) / 15) * Math.PI;
    const sun = new THREE.Vector3(Math.cos(a), Math.sin(a), 0.25).normalize();
    this.dome.material.uniforms.uSun.value.copy(sun);
    this.dome.material.uniforms.uGlowAmount.value = dusk * (1 - cloud * 0.8);
    this.sun.position.copy(sun).multiplyScalar(360);
    this.sun.visible = sun.y > -0.08 && cloud < 0.72;
    this.moon.position.copy(sun).multiplyScalar(-360);
    this.moon.visible = sun.y < 0.15 && cloud < 0.78;
    this.stars.material.opacity = (1 - day) * 0.9 * (1 - cloud * 0.75);
    this.stars.visible = day < 0.95 && cloud < 0.7;
    this.group.position.copy(camera.position);
    this.stars.rotation.z = time * 0.002;

    const clouds = this.clouds.material.uniforms;
    const wind = weather?.wind || 0.15;
    clouds.uOffset.value.set(time * (0.0008 + wind * 0.0018), time * 0.00035);
    clouds.uCoverage.value = cloud;
    clouds.uOpacity.value = 0.42 + cloud * 0.5;
    const cloudDay = 0.15 + day * 0.65;
    const cloudDark = Math.max(cloud * 0.65, rain * 0.4);
    clouds.uColor.value.setRGB(
      (0.16 + 0.84 * cloudDay) * (1 - cloudDark * 0.55),
      (0.18 + 0.82 * cloudDay) * (1 - cloudDark * 0.52),
      (0.26 + 0.74 * cloudDay) * (1 - cloudDark * 0.45),
    );
    if (dusk > 0.1) clouds.uColor.value.lerp(this.duskCloudColor, dusk * 0.45);
    this.clouds.position.x = camera.position.x;
    this.clouds.position.z = camera.position.z;
    this.group.visible = !underwater;
    this.clouds.visible = !underwater;
    return day;
  }
}
