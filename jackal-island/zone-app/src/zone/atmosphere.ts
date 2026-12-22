import * as THREE from "three";
import { mergeGeometries } from "three/examples/jsm/utils/BufferGeometryUtils.js";
import { glowTexture, mulberry32 } from "@/game/textures";
import { G, type Builder } from "./builder";
import { CORE } from "./plant";
import { RED_FOREST } from "./terrain";
import type { VoxelUniforms } from "./voxelMaterial";
import { D, W } from "./voxels";

export type Weather = "clear" | "fog" | "sunset" | "night" | "rain" | "storm";

interface Preset {
  top: string;
  horizon: string;
  hemiSky: string;
  hemiGround: string;
  hemi: number;
  sun: string;
  sunI: number;
  dir: [number, number, number];
  disc: string;
  /** strength of baked lamp light and of self-lit blocks */
  lamp: number;
  glow: number;
  dark: number;
  stars: number;
  cloud: string;
  /** fog range while walking */
  near: number;
  far: number;
  beam: number;
  /** 0…1 precipitation and wind strength */
  rain: number;
  wind: number;
}

const PRESETS: Record<Weather, Preset> = {
  clear: {
    top: "#5f95cf",
    horizon: "#cfdfe4",
    hemiSky: "#e6f0f8",
    hemiGround: "#857a62",
    hemi: 1.75,
    sun: "#fff0d2",
    sunI: 2.3,
    dir: [-0.52, 0.72, 0.46],
    disc: "#fff6c4",
    lamp: 0.5,
    glow: 0.75,
    dark: 0.13,
    stars: 0,
    cloud: "#ffffff",
    near: 70,
    far: 300,
    beam: 0.35,
    rain: 0,
    wind: 0.25,
  },
  fog: {
    top: "#a3aba9",
    horizon: "#b7bdb6",
    hemiSky: "#dfe5e2",
    hemiGround: "#8a8472",
    hemi: 1.95,
    sun: "#e9e6d8",
    sunI: 0.55,
    dir: [-0.4, 0.8, 0.45],
    disc: "#e8e6da",
    lamp: 0.9,
    glow: 0.9,
    dark: 0.13,
    stars: 0,
    cloud: "#c4c9c4",
    near: 6,
    far: 92,
    beam: 0.6,
    rain: 0,
    wind: 0.45,
  },
  sunset: {
    top: "#46507f",
    horizon: "#f0a060",
    hemiSky: "#f2c7a6",
    hemiGround: "#5a4a48",
    hemi: 1.45,
    sun: "#ffa75c",
    sunI: 2.4,
    dir: [-0.8, 0.34, 0.5],
    disc: "#ffd27a",
    lamp: 1,
    glow: 1,
    dark: 0.11,
    stars: 0.15,
    cloud: "#ffcdb4",
    near: 50,
    far: 270,
    beam: 0.7,
    rain: 0,
    wind: 0.35,
  },
  night: {
    top: "#050916",
    horizon: "#17233f",
    hemiSky: "#8ea6f0",
    hemiGround: "#262735",
    hemi: 0.75,
    sun: "#aebfff",
    sunI: 0.85,
    dir: [0.42, 0.68, 0.6],
    disc: "#dfe6ff",
    lamp: 1.5,
    glow: 1.35,
    dark: 0.09,
    stars: 1,
    cloud: "#3d4866",
    near: 24,
    far: 190,
    beam: 1,
    rain: 0,
    wind: 0.3,
  },
  rain: {
    top: "#46525d",
    horizon: "#77838a",
    hemiSky: "#b5c4ce",
    hemiGround: "#4c5150",
    hemi: 1.25,
    sun: "#c5d2dc",
    sunI: 0.65,
    dir: [-0.45, 0.72, 0.42],
    disc: "#c8d2d8",
    lamp: 1.1,
    glow: 1,
    dark: 0.18,
    stars: 0,
    cloud: "#8d989e",
    near: 24,
    far: 175,
    beam: 0.75,
    rain: 0.65,
    wind: 0.65,
  },
  storm: {
    top: "#202a38",
    horizon: "#4b5864",
    hemiSky: "#778899",
    hemiGround: "#303638",
    hemi: 0.85,
    sun: "#9fb2c8",
    sunI: 0.35,
    dir: [-0.35, 0.68, 0.5],
    disc: "#aab7c4",
    lamp: 1.35,
    glow: 1.15,
    dark: 0.26,
    stars: 0,
    cloud: "#4c5863",
    near: 12,
    far: 125,
    beam: 1,
    rain: 1,
    wind: 1,
  },
};

/** merges boxes into one cloud with bright tops and darker sides */
function cloudGeometry(boxes: THREE.BoxGeometry[]) {
  for (const g of boxes) {
    const normal = g.attributes.normal;
    const colors = new Float32Array(normal.count * 3);
    for (let i = 0; i < normal.count; i++) colors.fill(normal.getY(i) > 0.5 ? 1 : normal.getY(i) < -0.5 ? 0.8 : 0.9, i * 3, i * 3 + 3);
    g.setAttribute("color", new THREE.BufferAttribute(colors, 3));
  }
  const merged = mergeGeometries(boxes)!;
  boxes.forEach((g) => g.dispose());
  return merged;
}

export class Atmosphere {
  readonly sun = new THREE.DirectionalLight();
  private hemi = new THREE.HemisphereLight();
  private fog = new THREE.Fog(0xcfdfe4, 100, 300);
  private sky: THREE.Mesh;
  private skyColors = { top: { value: new THREE.Color() }, horizon: { value: new THREE.Color() } };
  private disc: THREE.Mesh;
  private discMat = new THREE.MeshBasicMaterial({ fog: false });
  private stars: THREE.Points;
  private clouds: THREE.Mesh[] = [];
  private cloudMat = new THREE.MeshBasicMaterial({ vertexColors: true, fog: false });
  private sea: THREE.Mesh;
  private rain: THREE.LineSegments;
  private rainDrops: { x: number; y: number; z: number; speed: number }[] = [];
  private rainAmount = 0;
  private wind = 0.25;
  private sunDir = new THREE.Vector3(...PRESETS.clear.dir).normalize();
  private shadowCenter = new THREE.Vector3(W / 2, G, D / 2);
  private preset = PRESETS.clear;
  private settle = 0;
  private walking = false;
  private tmp = new THREE.Color();
  beam = 0;
  /** 0 by day, 1 at night: drives searchlights and beacons */
  darkness = 0;

  constructor(
    private scene: THREE.Scene,
    private uniforms: VoxelUniforms,
    shadowSize: number,
  ) {
    scene.fog = this.fog;
    this.sun.castShadow = true;
    this.sun.shadow.mapSize.set(shadowSize, shadowSize);
    this.sun.shadow.bias = -0.0006;
    this.sun.shadow.radius = 1.6;
    scene.add(this.sun, this.sun.target, this.hemi);

    this.sky = new THREE.Mesh(
      new THREE.SphereGeometry(1300, 32, 20),
      new THREE.ShaderMaterial({
        side: THREE.BackSide,
        depthWrite: false,
        uniforms: this.skyColors,
        vertexShader: `varying vec3 vDir; void main(){ vDir = position; gl_Position = projectionMatrix * modelViewMatrix * vec4(position,1.0); }`,
        fragmentShader: `uniform vec3 top; uniform vec3 horizon; varying vec3 vDir;
          void main(){ float h = normalize(vDir).y;
          vec3 c = mix(horizon, top, pow(clamp(h*1.7,0.0,1.0),0.65));
          if(h<0.0) c = mix(horizon, mix(horizon, top, 0.55)*0.72, clamp(-h*1.6,0.0,1.0));
          gl_FragColor = vec4(c,1.0);
          #include <colorspace_fragment>
          }`,
      }),
    );
    this.sky.renderOrder = -10;
    this.disc = new THREE.Mesh(new THREE.PlaneGeometry(80, 80), this.discMat);
    this.disc.renderOrder = -9;

    const rnd = mulberry32(5);
    const starPos: number[] = [];
    for (let i = 0; i < 900; i++) {
      const a = rnd() * Math.PI * 2;
      const y = 0.04 + rnd() * 0.96;
      const r = Math.sqrt(1 - y * y);
      starPos.push(Math.cos(a) * r * 1200, y * 1200, Math.sin(a) * r * 1200);
    }
    const starGeo = new THREE.BufferGeometry();
    starGeo.setAttribute("position", new THREE.Float32BufferAttribute(starPos, 3));
    this.stars = new THREE.Points(
      starGeo,
      new THREE.PointsMaterial({ size: 2.2, sizeAttenuation: false, transparent: true, opacity: 0, fog: false, depthWrite: false }),
    );

    // drifting block clouds
    for (let i = 0; i < 30; i++) {
      const parts = Array.from({ length: 2 + Math.floor(rnd() * 4) }, (_, k) => {
        const g = new THREE.BoxGeometry(12 * (1 + Math.floor(rnd() * 3)), 4, 12 * (1 + Math.floor(rnd() * 2)));
        g.translate((Math.floor(rnd() * 4) - 2) * 12, k * 0.03, (Math.floor(rnd() * 3) - 1) * 12);
        return g;
      });
      const cloud = new THREE.Mesh(cloudGeometry(parts), this.cloudMat);
      cloud.position.set((rnd() - 0.5) * 1100 + W / 2, 146 + rnd() * 26, (rnd() - 0.5) * 1000 + D / 2);
      this.clouds.push(cloud);
      scene.add(cloud);
    }
    // a sea of clouds below the floating map
    const low = Array.from({ length: 210 }, () => {
      const g = new THREE.BoxGeometry(24 * (1 + Math.floor(rnd() * 4)), 10, 24 * (1 + Math.floor(rnd() * 3)));
      const a = rnd() * Math.PI * 2;
      const r = Math.sqrt(rnd()) * 900;
      g.translate(W / 2 + Math.round((Math.cos(a) * r) / 12) * 12, -96 - rnd() * 46, D / 2 + Math.round((Math.sin(a) * r) / 12) * 12);
      return g;
    });
    this.sea = new THREE.Mesh(cloudGeometry(low), this.cloudMat);

    // A single draw call for rain. Drops are wrapped around the camera, so the
    // effect stays dense without allocating geometry during gameplay.
    const rainPositions = new Float32Array(650 * 6);
    for (let i = 0; i < 650; i++) {
      const drop = { x: (rnd() - 0.5) * 100, y: rnd() * 70, z: (rnd() - 0.5) * 100, speed: 20 + rnd() * 18 };
      this.rainDrops.push(drop);
      const o = i * 6;
      rainPositions[o] = drop.x;
      rainPositions[o + 1] = drop.y;
      rainPositions[o + 2] = drop.z;
      rainPositions[o + 3] = drop.x - 0.08;
      rainPositions[o + 4] = drop.y - 0.75;
      rainPositions[o + 5] = drop.z + 0.04;
    }
    const rainGeometry = new THREE.BufferGeometry();
    rainGeometry.setAttribute("position", new THREE.BufferAttribute(rainPositions, 3));
    this.rain = new THREE.LineSegments(
      rainGeometry,
      new THREE.LineBasicMaterial({ color: 0xb8d2e8, transparent: true, opacity: 0, depthWrite: false }),
    );
    this.rain.frustumCulled = false;
    scene.add(this.sky, this.disc, this.stars, this.sea, this.rain);
    this.blend(1);
  }

  setWeather(w: Weather) {
    this.preset = PRESETS[w];
    this.settle = 2.2;
  }

  setWalking(on: boolean) {
    this.walking = on;
    this.sea.visible = !on;
    this.blend(1);
  }

  /** distance beyond which nothing is visible */
  get range() {
    return this.fog.far;
  }

  get precipitation() {
    return this.rainAmount;
  }

  focusShadow(x: number, z: number, half: number) {
    this.shadowCenter.set(x, G, z);
    const cam = this.sun.shadow.camera;
    cam.left = cam.bottom = -half;
    cam.right = cam.top = half;
    cam.near = 1;
    cam.far = 760;
    cam.updateProjectionMatrix();
    this.sun.shadow.normalBias = half > 150 ? 0.22 : 0.07;
    this.placeSun();
  }

  private placeSun() {
    this.sun.target.position.copy(this.shadowCenter);
    this.sun.position.copy(this.shadowCenter).addScaledVector(this.sunDir, 380);
    this.sun.target.updateMatrixWorld();
  }

  private blend(k: number) {
    const p = this.preset;
    const color = (c: THREE.Color, hex: string) => c.lerp(this.tmp.set(hex), k);
    const num = (a: number, b: number) => a + (b - a) * k;
    color(this.skyColors.top.value, p.top);
    color(this.skyColors.horizon.value, p.horizon);
    this.fog.color.copy(this.skyColors.horizon.value);
    const wet = p === PRESETS.fog || p === PRESETS.rain || p === PRESETS.storm;
    this.fog.near = this.walking ? num(this.fog.near, p.near) : wet ? 330 : 620;
    this.fog.far = this.walking ? num(this.fog.far, p.far) : wet ? 900 : 1900;
    this.rainAmount = num(this.rainAmount, p.rain);
    this.wind = num(this.wind, p.wind);
    color(this.hemi.color, p.hemiSky);
    color(this.hemi.groundColor, p.hemiGround);
    this.hemi.intensity = num(this.hemi.intensity, p.hemi);
    color(this.sun.color, p.sun);
    this.sun.intensity = num(this.sun.intensity, p.sunI);
    color(this.discMat.color, p.disc);
    color(this.cloudMat.color, p.cloud);
    this.sunDir.lerp(new THREE.Vector3(...p.dir).normalize(), k).normalize();
    const u = this.uniforms;
    u.uLamp.value.lerp(this.tmp.setRGB(1, 0.68, 0.36).multiplyScalar(p.lamp), k);
    u.uGlow.value = num(u.uGlow.value, p.glow);
    u.uDark.value = num(u.uDark.value, p.dark);
    this.beam = num(this.beam, p.beam);
    const night = p.stars > 0.5 ? 1 : p === PRESETS.clear ? 0 : p === PRESETS.storm ? 0.65 : p === PRESETS.rain ? 0.45 : 0.35;
    this.darkness = num(this.darkness, night);
    const stars = this.stars.material as THREE.PointsMaterial;
    stars.opacity = num(stars.opacity, p.stars);
    this.stars.visible = stars.opacity > 0.01;
    this.placeSun();
  }

  /** returns true while the light is changing, i.e. shadows must be redrawn */
  update(dt: number, camera: THREE.Camera) {
    this.sky.position.copy(camera.position);
    this.stars.position.copy(camera.position);
    this.disc.position.copy(camera.position).addScaledVector(this.sunDir, 1100);
    this.disc.lookAt(camera.position);
    const high = camera.position.y < 150;
    for (const c of this.clouds) {
      c.visible = high;
      c.position.x += dt * (1.6 + this.wind * 3);
      if (c.position.x > W / 2 + 560) c.position.x -= 1120;
    }
    const rainMaterial = this.rain.material as THREE.LineBasicMaterial;
    rainMaterial.opacity = this.rainAmount * 0.58;
    this.rain.visible = this.rainAmount > 0.01;
    if (this.rain.visible) this.updateRain(dt, camera);
    if (this.settle <= 0) return false;
    this.settle -= dt;
    this.blend(this.settle <= 0 ? 1 : 1 - Math.exp(-dt * 2.8));
    return true;
  }

  private updateRain(dt: number, camera: THREE.Camera) {
    const attr = this.rain.geometry.getAttribute("position") as THREE.BufferAttribute;
    const range = 50;
    for (let i = 0; i < this.rainDrops.length; i++) {
      const d = this.rainDrops[i];
      d.x += dt * this.wind * 8;
      d.y -= dt * d.speed;
      if (d.x < camera.position.x - range) d.x += range * 2;
      else if (d.x > camera.position.x + range) d.x -= range * 2;
      if (d.y < camera.position.y - 25 || Math.abs(d.z - camera.position.z) > range) {
        d.x = camera.position.x + (Math.random() - 0.5) * range * 2;
        d.y = camera.position.y + 20 + Math.random() * 30;
        d.z = camera.position.z + (Math.random() - 0.5) * range * 2;
      }
      const o = i * 6;
      attr.array[o] = d.x;
      attr.array[o + 1] = d.y;
      attr.array[o + 2] = d.z;
      attr.array[o + 3] = d.x - 0.08 - this.wind * 0.08;
      attr.array[o + 4] = d.y - 0.75;
      attr.array[o + 5] = d.z + 0.04;
    }
    attr.needsUpdate = true;
  }

  dispose() {
    this.scene.fog = null;
    this.sun.shadow.dispose();
  }
}

const additive = { transparent: true, depthWrite: false, blending: THREE.AdditiveBlending } as const;

/** Light beam, blinking beacons, searchlights, anomalies, bonfire and falling ash. */
export class Ambience {
  readonly group = new THREE.Group();
  private beamMat: THREE.ShaderMaterial;
  private beaconMat: THREE.PointsMaterial;
  private cones: { mesh: THREE.Mesh; phase: number }[] = [];
  private coneMat: THREE.MeshBasicMaterial;
  private ashMat: THREE.ShaderMaterial;
  private ash: THREE.Points;
  private sparks: THREE.Points;
  private readonly spots: { x: number; y: number; z: number; kind: "vortex" | "electro" | "fire"; from: number; n: number }[] = [];

  constructor(b: Builder) {
    /* the reactor lights up the sky */
    const beamGeo = new THREE.CylinderGeometry(7, 2.4, 190, 20, 1, true);
    beamGeo.translate(0, 95, 0);
    this.beamMat = new THREE.ShaderMaterial({
      ...additive,
      side: THREE.DoubleSide,
      uniforms: { uTime: { value: 0 }, uPower: { value: 0.4 } },
      vertexShader: `varying vec2 vUv; varying vec3 vN; varying vec3 vV; void main(){ vUv = uv; vec4 p = modelViewMatrix * vec4(position,1.0);
        vN = normalize(normalMatrix * normal); vV = normalize(-p.xyz); gl_Position = projectionMatrix * p; }`,
      fragmentShader: `uniform float uTime; uniform float uPower; varying vec2 vUv; varying vec3 vN; varying vec3 vV;
        void main(){ float core = pow(abs(dot(normalize(vN), normalize(vV))), 1.6);
        float fade = pow(1.0 - vUv.y, 1.5);
        float flow = 0.8 + 0.2 * sin(vUv.y * 46.0 - uTime * 3.4) * sin(uTime * 0.9 + vUv.y * 9.0);
        gl_FragColor = vec4(vec3(0.34, 0.86, 1.0) * core * fade * flow * uPower, 1.0); }`,
    });
    const beam = new THREE.Mesh(beamGeo, this.beamMat);
    beam.position.set(CORE.x + 0.5, G + 2, CORE.z + 0.5);
    beam.renderOrder = 5;
    this.group.add(beam);

    /* aviation lights */
    const beacons = new THREE.BufferGeometry();
    beacons.setAttribute("position", new THREE.Float32BufferAttribute(b.beacons.flat(), 3));
    this.beaconMat = new THREE.PointsMaterial({ map: glowTexture(), color: 0xff2a1c, size: 5.5, ...additive });
    const lights = new THREE.Points(beacons, this.beaconMat);
    lights.frustumCulled = false;
    this.group.add(lights);

    /* searchlights */
    this.coneMat = new THREE.MeshBasicMaterial({ color: 0xfff2c8, opacity: 0, side: THREE.DoubleSide, vertexColors: true, ...additive });
    const cone = new THREE.CylinderGeometry(0.3, 5.5, 58, 18, 1, true);
    cone.translate(0, -29, 0);
    const shade = new Float32Array(cone.attributes.position.count * 3);
    for (let i = 0; i < cone.attributes.position.count; i++) shade.fill(cone.attributes.position.getY(i) > -1 ? 1 : 0, i * 3, i * 3 + 3);
    cone.setAttribute("color", new THREE.BufferAttribute(shade, 3));
    b.searchlights.forEach(([x, y, z], i) => {
      const mesh = new THREE.Mesh(cone, this.coneMat);
      mesh.position.set(x, y, z);
      mesh.rotation.order = "YXZ";
      this.cones.push({ mesh, phase: i * 1.7 });
      this.group.add(mesh);
    });

    /* anomalies and the bonfire */
    const add = (x: number, z: number, kind: "vortex" | "electro" | "fire", n: number) => {
      const from = this.spots.reduce((s, p) => s + p.n, 0);
      this.spots.push({ x: x + 0.5, y: Math.max(G, b.v.floor(x, z, G + 9)), z: z + 0.5, kind, from, n });
    };
    add(RED_FOREST.x - 8, RED_FOREST.z - 6, "vortex", 90);
    add(RED_FOREST.x + 15, RED_FOREST.z + 10, "vortex", 90);
    add(RED_FOREST.x - 16, RED_FOREST.z + 14, "electro", 60);
    add(209, 190, "electro", 60);
    add(73, 107, "electro", 60);
    add(128, 158, "fire", 60);
    add(222, 190, "vortex", 80);
    add(150, 251, "fire", 70);
    const total = this.spots.reduce((s, p) => s + p.n, 0);
    const geo = new THREE.BufferGeometry();
    geo.setAttribute("position", new THREE.BufferAttribute(new Float32Array(total * 3), 3));
    const colors = new Float32Array(total * 3);
    const c = new THREE.Color();
    const palette = { vortex: ["#b8d8c0", "#8a6a4a", "#d8e8d0"], electro: ["#7fd4ff", "#ffffff", "#4a8cff"], fire: ["#ffb02a", "#ff6a10", "#ffe07a"] };
    for (const s of this.spots) for (let i = 0; i < s.n; i++) c.set(palette[s.kind][i % 3]).toArray(colors, (s.from + i) * 3);
    geo.setAttribute("color", new THREE.BufferAttribute(colors, 3));
    this.sparks = new THREE.Points(geo, new THREE.PointsMaterial({ size: 0.17, vertexColors: true, transparent: true, opacity: 0.95, depthWrite: false }));
    this.sparks.frustumCulled = false;
    this.group.add(this.sparks);

    /* ash drifting around the walker */
    const rnd = mulberry32(77);
    const seeds = new Float32Array(620 * 3).map(() => rnd());
    const ashGeo = new THREE.BufferGeometry();
    ashGeo.setAttribute("position", new THREE.BufferAttribute(seeds, 3));
    this.ashMat = new THREE.ShaderMaterial({
      transparent: true,
      depthWrite: false,
      uniforms: { uTime: { value: 0 }, uCam: { value: new THREE.Vector3() }, uScale: { value: 400 } },
      vertexShader: `uniform float uTime; uniform vec3 uCam; uniform float uScale; varying float vA;
        void main(){ vec3 size = vec3(44.0, 22.0, 44.0);
        vec3 p = position * size + vec3(uTime * 0.5 + sin(uTime * 0.6 + position.z * 40.0), -uTime * (0.35 + position.x * 0.4), sin(uTime * 0.4 + position.x * 50.0) * 1.4);
        p = mod(p - uCam, size) - size * 0.5 + uCam;
        vec4 v = viewMatrix * vec4(p, 1.0); gl_Position = projectionMatrix * v;
        gl_PointSize = clamp(uScale * 0.05 / -v.z, 1.0, 5.0); vA = smoothstep(22.0, 8.0, -v.z) * 0.6; }`,
      fragmentShader: `varying float vA; void main(){ gl_FragColor = vec4(vec3(0.78), vA); }`,
    });
    this.ash = new THREE.Points(ashGeo, this.ashMat);
    this.ash.frustumCulled = false;
    this.ash.visible = false;
    this.group.add(this.ash);
  }

  setWalking(on: boolean, pixelHeight: number) {
    this.ash.visible = on;
    this.ashMat.uniforms.uScale.value = pixelHeight;
  }

  update(time: number, atmosphere: Atmosphere, camera: THREE.Camera) {
    this.beamMat.uniforms.uTime.value = time;
    this.beamMat.uniforms.uPower.value = atmosphere.beam;
    this.ashMat.uniforms.uTime.value = time;
    (this.ashMat.uniforms.uCam.value as THREE.Vector3).copy(camera.position);
    const blink = Math.max(0, Math.sin(time * 2.1)) ** 3;
    this.beaconMat.opacity = (0.35 + 0.65 * atmosphere.darkness) * blink;
    this.coneMat.opacity = atmosphere.darkness > 0.4 ? atmosphere.darkness * 0.3 : 0;
    for (const { mesh, phase } of this.cones) {
      mesh.visible = this.coneMat.opacity > 0;
      mesh.rotation.y = Math.sin(time * 0.25 + phase) * 1.5 + phase;
      mesh.rotation.x = 1.12;
    }

    const pos = this.sparks.geometry.attributes.position as THREE.BufferAttribute;
    for (const s of this.spots) {
      for (let i = 0; i < s.n; i++) {
        const h = ((i * 0.618) % 1) as number;
        const j = ((i * 0.377) % 1) as number;
        let x = 0;
        let y = 0;
        let z = 0;
        if (s.kind === "vortex") {
          const k = (h + time * 0.22) % 1;
          const a = i * 2.4 + time * (1.6 + k * 2.4);
          const r = 0.4 + (1 - k) * 2.4;
          x = Math.cos(a) * r;
          y = k * 4.6 + 0.1;
          z = Math.sin(a) * r;
        } else if (s.kind === "electro") {
          const beat = Math.floor(time * 9 + h * 9);
          const a = (beat * 1.7 + i * 0.9) % (Math.PI * 2);
          const r = ((beat * 0.31 + j) % 1) * 2.4;
          x = Math.cos(a) * r;
          y = 0.1 + ((beat * 0.73 + h) % 1) * (1.4 - r * 0.45);
          z = Math.sin(a) * r;
        } else {
          const k = (h + time * (0.7 + j * 0.5)) % 1;
          x = Math.sin(i * 7.1 + time * 2) * 0.42 * (1 - k);
          y = 0.1 + k * 1.9;
          z = Math.cos(i * 5.3 + time * 2) * 0.42 * (1 - k);
        }
        pos.setXYZ(s.from + i, s.x + x, s.y + y, s.z + z);
      }
    }
    pos.needsUpdate = true;
  }
}
