import * as THREE from "three";
import { OrbitControls } from "three/examples/jsm/controls/OrbitControls.js";
import { MODELS, PASSENGER_MODELS, trafficSpec } from "./catalog";
import { baseBoxes, buildScenery, buildTerrain, type Solid } from "./city";
import { uNight, voxelGeometry, voxelMaterial, wheelGeometry } from "./geometry";
import { atFuel, atService, truckStats, type GameState, type Truck } from "./rules";
import { buildPassengerVehicle, buildVehicle, type VehicleShape } from "./vehicles";
import { Pedestrians } from "./pedestrians";
import { sfx } from "./sound";
import { type Box } from "./voxel";
import {
  BASE_D, BASE_W, BASE_X, BASE_Z, BOUND, CITIES, EDGES, LANE, LOOPS, NODES, PLACED, RAIL_Z, ROAD, SEAT_COLOR, SITES, STOPS,
  guidePath, heightAt, nearestEdge, sample, tripPath, type P2, type Path,
} from "./world";

export type Mode = "drive" | "base" | "map" | "watch";
export interface Pose { x: number; z: number; h: number; v: number }
export interface RemotePlayer {
  id: string; seat: number; online: boolean; pose: Pose | null;
  state: Pick<GameState, "company" | "base" | "fleet" | "active"> & { loaded: boolean };
}
export interface Hud {
  speed: number; x: number; z: number; h: number;
  dist: number | null; // метров до цели по дороге
  atStop: boolean; // стоим в зоне погрузки/разгрузки
  service: boolean; fuel: boolean; offroad: boolean;
}
export interface Pick3D { model: number; owner?: string; uid?: string; x: number; z: number }
export interface Callbacks {
  onHud: (h: Hud) => void;
  onPick: (p: Pick3D | null) => void;
  onHit: () => void;
  onInteract: () => void;
}
export interface MapDot { x: number; z: number; color: number; me?: boolean; big?: boolean }

interface Rig { model: number; body: number; trailer: number; part: number; th: number; spin: number; x: number; z: number; h: number; v: number; shift: number; steer: number; ph: number; lag: number }
interface Owner { id: string; seat: number; rigs: Map<string, Rig>; state: RemotePlayer["state"]; pose: Pose | null; me: boolean; online: boolean; label?: THREE.Sprite; labelText?: string }
interface Traffic { model: number; loop: number; s: number; v: number; base: number; rig: Rig; parked: boolean; pitch: number; yieldAt: number; accel: number; brake: number; off: number; placed: boolean; ovt: number; ovtCd: number }

const V = new THREE.Vector3(), Q = new THREE.Quaternion(), S1 = new THREE.Vector3(1, 1, 1), E = new THREE.Euler(), M = new THREE.Matrix4(), M2 = new THREE.Matrix4(), M3 = new THREE.Matrix4();
const lerp = (a: number, b: number, t: number) => a + (b - a) * t;
const clamp = (v: number, a: number, b: number) => Math.max(a, Math.min(b, v));
const wrap = (a: number) => Math.atan2(Math.sin(a), Math.cos(a));
const tick = () => new Promise<void>((r) => setTimeout(r, 0));

function signSprite(text: string, bg: string, fg = "#ffffff", sub?: string) {
  const c = document.createElement("canvas"), g = c.getContext("2d")!;
  const font = '700 44px "Golos Text Variable", sans-serif', f2 = '500 30px "Golos Text Variable", sans-serif';
  g.font = font;
  let w = g.measureText(text).width;
  if (sub) { g.font = f2; w = Math.max(w, g.measureText(sub).width); }
  c.width = Math.ceil(w) + 56;
  c.height = sub ? 118 : 80;
  g.fillStyle = bg; g.beginPath(); g.roundRect(0, 0, c.width, c.height, 14); g.fill();
  g.strokeStyle = fg; g.lineWidth = 4; g.beginPath(); g.roundRect(7, 7, c.width - 14, c.height - 14, 9); g.stroke();
  g.fillStyle = fg; g.textBaseline = "middle"; g.textAlign = "center";
  g.font = font; g.fillText(text, c.width / 2, sub ? 43 : 42);
  if (sub) { g.font = f2; g.fillText(sub, c.width / 2, 85); }
  const t = new THREE.CanvasTexture(c);
  t.colorSpace = THREE.SRGBColorSpace;
  const s = new THREE.Sprite(new THREE.SpriteMaterial({ map: t, depthTest: false, sizeAttenuation: false, transparent: true, fog: false, toneMapped: false }));
  const k = 0.00042;
  s.scale.set(c.width * k, c.height * k, 1);
  s.center.set(0.5, 0);
  s.renderOrder = 10;
  return s;
}
const hex = (c: number) => "#" + c.toString(16).padStart(6, "0");

export class Engine {
  renderer: THREE.WebGLRenderer;
  scene = new THREE.Scene();
  camera = new THREE.PerspectiveCamera(42, 1, 1, 4000);
  controls: OrbitControls;
  mode: Mode = "drive";
  input = { gas: 0, steer: 0, brake: false };
  meters = 0;
  hits = 0;
  timeOffset = 0;
  drive = { x: 0, z: 0, h: 0, v: 0, steer: 0, th: 0, pitch: 0, roll: 0 };
  ready = false;

  private keys = new Set<string>();
  private raf = 0;
  private last = 0;
  private time = 0;
  private sun = new THREE.DirectionalLight(0xffffff, 2.4);
  private hemi = new THREE.HemisphereLight(0xffffff, 0xffffff, 1.6);
  private batch!: THREE.BatchedMesh;
  private wheelMesh!: THREE.InstancedMesh;
  private wheelN = 0;
  private steerIdx: Set<number>[] = []; // индексы передних (рулевых) колёс по моделям
  private wheelbase: number[] = [];
  private shapes: VehicleShape[] = [];
  private geo: { body: number; trailer: number; part: number }[] = [];
  private pickInfo = new Map<number, { model: number; owner?: string; uid?: string; rig: Rig }>();
  private traffic: Traffic[] = [];
  private peds: Pedestrians | null = null;
  private frame = 0;
  private rings: Traffic[][] = [];
  private limits: Float32Array[] = [];
  private solids = new Map<string, Solid[]>();
  private owners = new Map<string, Owner>();
  private me: GameState | null = null;
  private baseMesh: (THREE.Mesh | null)[] = [null, null, null, null, null];
  private baseKey: string[] = ["", "", "", "", ""];
  private baseLabel: (THREE.Sprite | null)[] = [null, null, null, null, null];
  private mat = voxelMaterial();
  private movers: ((t: number, dt: number) => void)[] = [];
  private labels: { s: THREE.Sprite; kind: "city" | "site" }[] = [];
  private marker = new THREE.Group();
  private chevrons!: THREE.InstancedMesh;
  private guide: Path | null = null;
  private guideAt: P2 = [0, 0];
  private guideTo = "";
  private guideT = 0;
  private lastDrag = -10;
  private tween: { t: number; from: THREE.Vector3; ft: THREE.Vector3; to: THREE.Vector3; tt: THREE.Vector3 } | null = null;
  watchUid: string | null = null;
  private hudT = 0;
  private fx: { t: number; load: boolean; done: () => void } | null = null;
  private fxMesh!: THREE.InstancedMesh;
  private actors: { x: number; z: number }[] = [];
  private ro: ResizeObserver;
  private off: (() => void)[] = [];
  private disposed = false;

  constructor(private canvas: HTMLCanvasElement, private cb: Callbacks) {
    this.renderer = new THREE.WebGLRenderer({ canvas, antialias: true, powerPreference: "high-performance" });
    const small = Math.min(window.innerWidth, window.innerHeight) < 600;
    this.renderer.setPixelRatio(Math.min(window.devicePixelRatio, small ? 1.5 : 1.75));
    this.renderer.shadowMap.enabled = true;
    this.renderer.shadowMap.type = THREE.PCFShadowMap;
    this.renderer.toneMapping = THREE.NeutralToneMapping;
    this.renderer.toneMappingExposure = 1.02;
    this.controls = new OrbitControls(this.camera, canvas);
    Object.assign(this.controls, { enableDamping: true, dampingFactor: 0.08, maxPolarAngle: 1.46, minDistance: 9, maxDistance: 1500, rotateSpeed: 0.7, enablePan: false });
    this.controls.addEventListener("start", () => { this.lastDrag = this.time; this.tween = null; });
    this.controls.addEventListener("end", () => (this.lastDrag = this.time));
    this.sun.castShadow = true;
    this.sun.shadow.mapSize.setScalar(small ? 1024 : 2048);
    this.sun.shadow.bias = -0.0004;
    this.sun.shadow.normalBias = 0.12;
    this.sun.shadow.radius = 3;
    this.scene.add(this.sun, this.sun.target, this.hemi);
    this.scene.fog = new THREE.Fog(0xb9d8e2, 300, 1400);
    this.scene.background = new THREE.Color(0xb9d8e2);
    this.ro = new ResizeObserver(() => this.resize());
    this.ro.observe(canvas.parentElement!);
    this.resize();
    this.listen();
  }

  private listen() {
    const on = <K extends keyof WindowEventMap>(n: K, f: (e: WindowEventMap[K]) => void) => { window.addEventListener(n, f); this.off.push(() => window.removeEventListener(n, f)); };
    on("keydown", (e) => {
      const el = e.target as HTMLElement;
      if (el.tagName === "INPUT" || el.tagName === "SELECT") return;
      if (["ArrowUp", "ArrowDown", "ArrowLeft", "ArrowRight", "Space"].includes(e.code) && el.tagName !== "BUTTON") e.preventDefault();
      if (e.code === "KeyE" && !e.repeat) this.cb.onInteract();
      this.keys.add(e.code);
    });
    on("keyup", (e) => this.keys.delete(e.code));
    on("blur", () => this.keys.clear());
    let dx = 0, dy = 0;
    const down = (e: PointerEvent) => { dx = e.clientX; dy = e.clientY; };
    const up = (e: PointerEvent) => { if (Math.hypot(e.clientX - dx, e.clientY - dy) < 5) this.pick(e); };
    this.canvas.addEventListener("pointerdown", down);
    this.canvas.addEventListener("pointerup", up);
    this.off.push(() => { this.canvas.removeEventListener("pointerdown", down); this.canvas.removeEventListener("pointerup", up); });
  }

  private resize() {
    const p = this.canvas.parentElement!;
    const w = p.clientWidth || 1, h = p.clientHeight || 1;
    this.renderer.setSize(w, h, false);
    this.camera.aspect = w / h;
    this.camera.fov = w < h ? 56 : 42;
    this.camera.updateProjectionMatrix();
  }

  // ---------- построение ----------
  async build(progress: (p: number, text: string) => void) {
    progress(0.05, "Прокладываем дороги");
    await tick();
    const terrain = new THREE.Mesh(voxelGeometry(buildTerrain()), this.mat);
    terrain.position.y = -0.08;
    terrain.receiveShadow = true;
    this.scene.add(terrain);
    progress(0.2, "Строим три города");
    await tick();
    const sc = buildScenery();
    for (const s of sc.solids)
      for (let i = Math.floor(s.x0 / 32); i <= Math.floor(s.x1 / 32); i++)
        for (let j = Math.floor(s.z0 / 32); j <= Math.floor(s.z1 / 32); j++) {
          const k = i + "," + j;
          const a = this.solids.get(k);
          if (a) a.push(s);
          else this.solids.set(k, [s]);
        }
    let n = 0;
    for (const c of sc.chunks.values()) {
      const m = new THREE.Mesh(voxelGeometry(c.boxes, c.wins, { ao: true }), this.mat);
      m.castShadow = m.receiveShadow = true;
      m.matrixAutoUpdate = false;
      this.scene.add(m);
      if (++n % 20 === 0) { progress(0.2 + (0.3 * n) / sc.chunks.size, "Строим три города"); await tick(); if (this.disposed) return; }
    }
    progress(0.55, "Собираем машины");
    await tick();
    await this.buildVehicles(progress);
    if (this.disposed) return;
    progress(0.92, "Запускаем порт и поезда");
    await tick();
    this.buildMovers(sc.smoke, sc.mills);
    this.buildMarkers();
    this.ready = true;
    this.last = performance.now();
    this.loop();
    progress(1, "Готово");
  }

  private async buildVehicles(progress: (p: number, t: string) => void) {
    this.shapes = [...MODELS.map(buildVehicle), ...PASSENGER_MODELS.map(buildPassengerVehicle)];
    this.steerIdx = this.shapes.map((s) => {
      const own = s.wheels.map((w, i) => ({ w, i })).filter((x) => x.w.t === 0);
      const fz = Math.max(...own.map((x) => x.w.z));
      const set = new Set<number>();
      for (const x of own) if (x.w.z === fz) set.add(x.i);
      return set;
    });
    this.wheelbase = this.shapes.map((s) => {
      const zs = s.wheels.filter((w) => w.t === 0).map((w) => w.z);
      return Math.max(1.2, Math.max(...zs) - Math.min(...zs));
    });
    let verts = 0;
    for (const s of this.shapes) verts += (s.body.length + (s.trailer?.length ?? 0)) * 20 + (s.part?.boxes.length ?? 0) * 24;
    this.batch = new THREE.BatchedMesh(4096, Math.ceil(verts * 1.25), Math.ceil(verts * 1.25 * 1.5), this.mat);
    this.batch.castShadow = this.batch.receiveShadow = true;
    this.batch.sortObjects = false;
    this.batch.frustumCulled = false;
    for (let i = 0; i < this.shapes.length; i++) {
      const s = this.shapes[i];
      const add = (b: Box[], bottom = false) => { const g = voxelGeometry(b, [], { bottom }); const id = this.batch.addGeometry(g); g.dispose(); return id; };
      this.geo.push({ body: add(s.body), trailer: s.trailer ? add(s.trailer) : -1, part: s.part ? add(s.part.boxes, true) : -1 });
      if (i % 70 === 69) { progress(0.55 + (0.35 * i) / this.shapes.length, `Собираем машины: ${i + 1} из ${this.shapes.length}`); await tick(); if (this.disposed) return; }
    }
    this.scene.add(this.batch);
    this.wheelMesh = new THREE.InstancedMesh(wheelGeometry(), this.mat, 7000);
    this.wheelMesh.frustumCulled = false;
    this.wheelMesh.castShadow = true;
    this.scene.add(this.wheelMesh);
    this.rings = LOOPS.map(() => []);
    PLACED.forEach((p, i) => {
      const rig = this.makeRig(p.model, {});
      const block = p.loop >= 0 && LOOPS[p.loop].kind === "block";
      const spec = trafficSpec(p.model);
      const cruise = spec.kind === "car" ? (block ? 8.5 + (i % 5) * 0.7 : 16 + (i % 7) * 0.9)
        : spec.kind === "utility" ? (block ? 7.5 + (i % 5) * 0.5 : 13.5 + (i % 6) * 0.7)
        : (block ? 6.8 + (i % 5) * 0.5 : 11 + (i % 7) * 0.6);
      const t: Traffic = { model: p.model, loop: p.loop, s: p.s, v: 5, base: Math.min(cruise, (spec.kmh / 3.6) * 0.8), rig, parked: p.loop < 0, pitch: 0, yieldAt: -9, accel: spec.accel, brake: spec.brake, off: (((i * 37) % 11) / 10 - 0.5) * 1.4, placed: false, ovt: 0, ovtCd: 0 };
      if (t.parked) { rig.x = p.x; rig.z = p.z; rig.h = p.h; }
      else this.rings[p.loop].push(t);
      this.traffic.push(t);
    });
    this.rings.forEach((r) => r.sort((a, b) => a.s - b.s));
    this.peds = new Pedestrians();
    this.scene.add(this.peds.mesh);
    // ограничения скорости в поворотах
    this.limits = LOOPS.map(({ path }) => {
      const m = Math.ceil(path.len / 2), a = new Float32Array(m);
      const at = (s: number) => sample(path, ((s % path.len) + path.len) % path.len);
      for (let i = 0; i < m; i++) {
        const p0 = at(i * 2 - 3), p1 = at(i * 2), p2 = at(i * 2 + 3);
        const d = Math.abs(wrap(Math.atan2(p2[0] - p1[0], p2[1] - p1[1]) - Math.atan2(p1[0] - p0[0], p1[1] - p0[1])));
        a[i] = d > 0.12 ? 5.2 : 25;
      }
      for (let k = 0; k < 2 * m; k++) { const i = m - 1 - (k % m), nx = a[(i + 1) % m]; a[i] = Math.min(a[i], Math.sqrt(nx * nx + 9)); }
      return a;
    });
  }

  private makeRig(model: number, info: { owner?: string; uid?: string }): Rig {
    const g = this.geo[model];
    const rig: Rig = { model, body: this.batch.addInstance(g.body), trailer: g.trailer >= 0 ? this.batch.addInstance(g.trailer) : -1, part: g.part >= 0 ? this.batch.addInstance(g.part) : -1, th: 0, spin: 0, x: 0, z: 0, h: 0, v: 0, shift: 0, steer: 0, ph: NaN, lag: 0 };
    for (const id of [rig.body, rig.trailer, rig.part]) if (id >= 0) this.pickInfo.set(id, { model, ...info, rig });
    return rig;
  }
  private freeRig(r: Rig) {
    for (const id of [r.body, r.trailer, r.part]) if (id >= 0) { this.batch.deleteInstance(id); this.pickInfo.delete(id); }
  }

  /** Ставит машину и её детали в мир. partA - фаза подвижной детали */
  private placeRig(r: Rig, y: number, pitch: number, roll: number, partA: number, dt: number) {
    const s = this.shapes[r.model];
    E.set(pitch, r.h, roll, "YXZ");
    M.compose(V.set(r.x, y, r.z), Q.setFromEuler(E), S1);
    this.batch.setMatrixAt(r.body, M);
    r.spin += (r.v * dt) / trafficSpec(r.model).r;
    let trailerM: THREE.Matrix4 | null = null;
    if (r.trailer >= 0) {
      const hx = r.x + Math.sin(r.h) * s.hitch, hz = r.z + Math.cos(r.h) * s.hitch;
      E.set(0, r.th, roll * 0.5, "YXZ");
      M2.compose(V.set(hx, y, hz), Q.setFromEuler(E), S1);
      this.batch.setMatrixAt(r.trailer, M2);
      trailerM = M2;
    }
    if (r.part >= 0) {
      const p = s.part!;
      if (p.kind === "spin") E.set(0, 0, this.time * 0.9 + r.model);
      else if (p.kind === "beacon") E.set(0, this.time * 5 + r.model, 0);
      else if (p.kind === "tilt") E.set(-0.75 * partA, 0, 0);
      else E.set(0, partA * 1.3 * Math.sin(this.time * 0.5 + r.model), 0);
      M3.compose(V.set(...p.pivot), Q.setFromEuler(E), S1).premultiply(M);
      this.batch.setMatrixAt(r.part, M3);
    }
    // руль передних колёс по изменению курса (модель велосипеда)
    if (!Number.isFinite(r.ph)) { r.ph = r.h; r.steer = 0; }
    const dh = wrap(r.h - r.ph);
    r.ph = r.h;
    let steerT = 0;
    if (dt > 0 && Math.abs(dh) < 0.6 && Math.abs(r.v) > 0.4) steerT = clamp(Math.atan(((this.wheelbase[r.model] ?? 3) * dh) / Math.max(dt, 0.001) / r.v), -0.55, 0.55);
    r.steer += clamp(steerT - r.steer, -2.5 * dt, 2.5 * dt);
    const c = this.camera.position, d2 = (c.x - r.x) ** 2 + (c.z - r.z) ** 2 + c.y * c.y;
    if (d2 < 420 * 420 && this.wheelN < 6980) {
      const si = this.steerIdx[r.model];
      for (let wi = 0; wi < s.wheels.length; wi++) {
        const w = s.wheels[wi];
        if (si && si.has(wi)) E.set(r.spin, r.steer, 0, "YXZ"); else E.set(r.spin, 0, 0);
        M3.compose(V.set(w.x, w.y, w.z), Q.setFromEuler(E), S1);
        M3.scale(V.set(w.w, w.r, w.r)).premultiply(w.t && trailerM ? trailerM : M);
        this.wheelMesh.setMatrixAt(this.wheelN++, M3);
      }
    }
  }

  private buildMarkers() {
    const mk = (b: Box[]) => new THREE.Mesh(voxelGeometry(b, [], { bottom: true }), new THREE.MeshBasicMaterial({ vertexColors: true, toneMapped: false }));
    const Y = 0xffcc1f, f: Box[] = [];
    for (const s of [-1, 1]) for (const k of [-1, 1]) f.push([s * 5.6, 0.1, k * 6.6, 2.6, 0.3, 0.5, Y], [s * 6.65, 0.1, k * 5.6, 0.5, 0.3, 2.5, Y]);
    const frame = mk(f), arrow = mk([[0, 1.4, 0, 1.2, 3, 1.2, Y], [0, 0.7, 0, 3.2, 0.8, 1.2, Y], [0, 0, 0, 1.4, 0.8, 1.2, Y]]);
    const beam = new THREE.Mesh(new THREE.BoxGeometry(2.4, 60, 2.4), new THREE.MeshBasicMaterial({ color: Y, transparent: true, opacity: 0.16, depthWrite: false, fog: false }));
    beam.position.y = 38;
    this.marker.add(frame, arrow, beam);
    this.marker.visible = false;
    this.scene.add(this.marker);
    this.movers.push((t) => { arrow.position.y = 6.5 + Math.sin(t * 2.4) * 0.6; arrow.rotation.y = t * 1.2; const s = 1 + Math.sin(t * 2.4) * 0.03; frame.scale.set(s, 1, s); });
    const ch = voxelGeometry([[-0.55, 0, 0, 0.5, 0.06, 1, 0xffcc1f], [0.55, 0, 0, 0.5, 0.06, 1, 0xffcc1f], [0, 0, 0.7, 0.8, 0.06, 0.8, 0xffcc1f]]);
    this.chevrons = new THREE.InstancedMesh(ch, new THREE.MeshBasicMaterial({ vertexColors: true, toneMapped: false }), 90);
    this.chevrons.frustumCulled = false;
    this.chevrons.count = 0;
    this.scene.add(this.chevrons);
    this.fxMesh = new THREE.InstancedMesh(voxelGeometry([[0, -0.5, 0, 1, 1, 1, 0xc79a5f], [0, -0.1, 0, 1.03, 0.2, 1.03, 0x8a6238]], [], { bottom: true }), this.mat, 8);
    this.fxMesh.castShadow = true;
    this.fxMesh.frustumCulled = false;
    this.fxMesh.count = 0;
    this.scene.add(this.fxMesh);
    for (const s of SITES) {
      const l = signSprite(s.name, "#1f5f9c");
      l.position.set(STOPS[s.id].x, 24, STOPS[s.id].z - 14);
      this.labels.push({ s: l, kind: "site" });
      this.scene.add(l);
    }
    for (let i = 0; i < 3; i++) {
      const l = signSprite("АЗС", "#c8362a");
      l.position.set(STOPS["f" + i].x, 13, STOPS["f" + i].z);
      this.labels.push({ s: l, kind: "site" });
      this.scene.add(l);
    }
    for (const c of CITIES) {
      const l = signSprite(c.name, "#1f6b4a", "#ffffff", c.about);
      l.position.set(c.x, 58, c.z);
      this.labels.push({ s: l, kind: "city" });
      this.scene.add(l);
    }
  }

  private buildMovers(smoke: [number, number, number][], mills: [number, number, number][]) {
    const add = (b: Box[], x = 0, y = 0, z = 0, shadow = true) => {
      const m = new THREE.Mesh(voxelGeometry(b, [], { bottom: true }), this.mat);
      m.position.set(x, y, z);
      m.castShadow = m.receiveShadow = shadow;
      this.scene.add(m);
      return m;
    };
    // вода: крупные ступенчатые волны на GPU
    const wg = new THREE.PlaneGeometry(1300, 2200, 130, 220);
    wg.rotateX(-Math.PI / 2);
    const wm = new THREE.MeshLambertMaterial({ color: 0x3f8ea3, flatShading: true });
    const uT = { value: 0 };
    wm.onBeforeCompile = (s) => {
      s.uniforms.uT = uT;
      s.vertexShader = s.vertexShader.replace("#include <common>", "#include <common>\nuniform float uT;").replace("#include <begin_vertex>",
        "#include <begin_vertex>\ntransformed.y += floor((sin(position.x*.06+uT*.8)+sin(position.z*.085+uT*.6+position.x*.03))*2.5)*.22;");
    };
    const water = new THREE.Mesh(wg, wm);
    water.position.set(-1290, -2.6, 0);
    water.receiveShadow = true;
    this.scene.add(water);
    this.movers.push((t) => (uT.value = t));
    // суда
    const ship = (l: number, hull: number, load: boolean): Box[] => {
      const b: Box[] = [[0, -2, 0, 11, 3, l * 0.9, 0x9c3a2c], [0, 1, 0, 13, 4, l, hull], [0, 1, l * 0.52, 8, 4.4, l * 0.06, hull], [0, 1, l * 0.56, 4, 4.8, l * 0.04, hull], [0, 5, 0, 12.4, 0.3, l * 0.98, 0x8c6f56], [0, 4.6, 0, 13.3, 0.5, l * 1.002, 0xf1ece0]];
      const z = -l * 0.38;
      b.push([0, 5, z, 11, 7, 8, 0xf1ece0], [0, 12, z, 12.6, 2.6, 6, 0xe6e2d6], [0, 12.6, z + 3.05, 11.6, 1.3, 0.1, 0x35525f, 0.6], [0, 14.6, z, 9, 0.4, 5, 0xd8452e], [0, 14.6, z - 2, 3, 4, 2.4, 0xd8452e], [0, 17, z - 2, 3.1, 0.9, 2.5, 0x2a2e31], [0, 15, z + 2, 0.3, 6, 0.3, 0x8f989b]);
      for (let k = 0; k < 2; k++) b.push([0, 6.4 + k * 2.4, z + 4.05, 9.6, 1.1, 0.1, 0x35525f, 0.8]);
      const cc = [0x2f6f8f, 0xb5482e, 0x3e7a57, 0xd8a13a, 0x7d858a, 0x8a3b3b];
      if (load) for (let i = 0; i < Math.floor((l * 0.76) / 6.5); i++) for (let j = 0; j < 4; j++) for (let k = 0; k < 2 + ((i * 7 + j * 3) % 3); k++) b.push([-4.4 + j * 2.95, 5.3 + k * 2.5, -l * 0.26 + i * 6.5, 2.7, 2.4, 6, cc[(i * 5 + j * 3 + k) % 6]]);
      return b;
    };
    const s1 = add(ship(104, 0x26465a, true), -668, -1.2, 318), s2 = add(ship(78, 0x2f6b56, true), -860, -1.2, 0), s3 = add(ship(24, 0xd8a13a, false), -720, -1.4, 180);
    s1.rotation.y = 0;
    this.movers.push((t) => {
      s1.position.y = -1.2 + Math.sin(t * 0.7) * 0.25; s1.rotation.z = Math.sin(t * 0.5) * 0.012;
      s2.position.z = ((t * 5) % 1500) - 750; s2.rotation.z = Math.sin(t * 0.6) * 0.02;
      const a = t * 0.05; s3.scale.setScalar(0.55); s3.position.set(-790 + Math.cos(a) * 70, -1.4 + Math.sin(t * 1.3) * 0.25, 180 + Math.sin(a) * 90); s3.rotation.y = -a;
    });
    // тележки портовых кранов с контейнером
    [240, 300, 390].forEach((z, i) => {
      const cc = [0x2f6f8f, 0xd8a13a, 0xb5482e][i];
      const m = add([[0, 0, 0, 3.4, 1, 5, 0x2a2e31], [0, -9.4, 0, 0.12, 9.4, 0.12, 0x2a2e31], [1, -9.4, 1.6, 0.1, 9.4, 0.1, 0x2a2e31], [-1, -9.4, -1.6, 0.1, 9.4, 0.1, 0x2a2e31], [0, -9.8, 0, 2.5, 0.4, 5.6, 0xe5a823], [0, -12.3, 0, 2.4, 2.5, 6, cc]], -640, 21, z);
      this.movers.push((t) => { const k = 0.5 + 0.5 * Math.sin(t * 0.22 + i * 2); m.position.x = lerp(-664, -630, k * k * (3 - 2 * k)); });
    });
    // поезд
    const cars: THREE.Mesh[] = [];
    for (let i = 0; i < 14; i++) {
      const b: Box[] = [[0, 0.9, 0, 12.6, 0.4, 2.6, 0x2a2e31]];
      for (const k of [-4.4, -3, 3, 4.4]) b.push([k, 0.7 - 0.1, 0, 0.9, 0.9, 2.2, 0x3a3f42]);
      if (i === 0) b.push([0, 1.3, 0, 12.4, 2.4, 2.8, 0xc8362a], [0, 2.1, 0, 12.5, 0.5, 2.9, 0xf1ece0], [2.6, 3.7, 0, 4.6, 1.5, 2.7, 0xc8362a], [4.95, 4, 0, 0.1, 0.9, 2.3, 0x35525f], [-2.6, 3.7, 0, 4.6, 0.8, 1.9, 0x5c6468], [6.25, 2, 0.9, 0.1, 0.4, 0.4, 0xfff0c2, 1], [6.25, 2, -0.9, 0.1, 0.4, 0.4, 0xfff0c2, 1], [2.6, 5.2, 0, 4.8, 0.2, 2.8, 0x4a4f53]);
      else if (i % 3 === 0) { b.push([0, 1.3, 0, 12, 0.3, 2.8, 0x7a5a48]); for (const s of [-1, 1]) b.push([0, 1.6, s * 1.32, 12, 1.7, 0.16, 0x7a5a48]); for (const s of [-1, 1]) b.push([s * 5.9, 1.6, 0, 0.16, 1.7, 2.8, 0x7a5a48]); b.push([0, 1.6, 0, 11.6, 1.5, 2.4, 0x33363a], [0, 3.1, 0, 8, 0.5, 1.6, 0x3b3e42]); }
      else if (i % 3 === 1) b.push([-3.1, 1.3, 0, 6, 2.6, 2.6, 0x2f6f8f], [3.1, 1.3, 0, 6, 2.6, 2.6, 0xd8a13a], [3.1, 3.95, 0, 6, 2.4, 2.6, 0x3e7a57]);
      else b.push([0, 1.5, 0, 11.6, 1.7, 2.8, 0xd9d9d2], [0, 1.4, 0, 11.6, 2.4, 1.8, 0xd9d9d2], [0, 2.1, 0, 11.7, 0.5, 2.86, 0xc8362a], [0, 3.8, 0, 1.2, 0.4, 1.2, 0x5c6468]);
      cars.push(add(b, 0, 0, RAIL_Z));
    }
    this.movers.push((t) => cars.forEach((c, i) => { const x = ((t * 14 - i * 13.4) % 2000 + 2000) % 2000 - 1000; c.position.x = x; c.visible = Math.abs(x) < 890; }));
    // ветряки
    mills.forEach(([x, y, z], i) => {
      const b: Box[] = [[0, -0.9, 0, 1.8, 1.8, 1.2, 0xe4e2da]];
      const m = add(b, x, y, z);
      for (let k = 0; k < 3; k++) {
        const g = new THREE.Group(), bl = new THREE.Mesh(voxelGeometry([[0, 0.8, 0, 1.3, 5, 0.3, 0xf4f2ea], [0, 5.8, 0, 1, 5, 0.26, 0xf4f2ea], [0, 10.8, 0, 0.7, 3, 0.22, 0xf4f2ea], [0, 13.8, 0, 0.6, 1.2, 0.22, 0xd8452e]], [], { bottom: true }), this.mat);
        bl.castShadow = true;
        g.rotation.z = (k * Math.PI * 2) / 3;
        g.add(bl);
        m.add(g);
      }
      this.movers.push((t) => (m.rotation.z = t * 0.8 + i));
    });
    // дым
    const PUFF = 7, sm = new THREE.InstancedMesh(voxelGeometry([[0, -0.5, 0, 1, 1, 1, 0xf0efe9]], [], { bottom: true }), voxelMaterial({ transparent: true, opacity: 0.55, depthWrite: false }), smoke.length * PUFF);
    sm.frustumCulled = false;
    this.scene.add(sm);
    this.movers.push((t) => {
      let k = 0;
      smoke.forEach(([x, y, z], i) => {
        const big = y > 15 ? 1.6 : 0.6;
        for (let p = 0; p < PUFF; p++) {
          const a = (t * 0.13 + p / PUFF + i * 0.37) % 1, s = (0.8 + a * 3.4) * big * Math.min(1, (1 - a) * 3);
          M.compose(V.set(x + a * 9 * big + Math.sin(p * 9 + i) * a * 2, y + a * 14 * big, z + a * 4 * big), Q.setFromEuler(E.set(0, p + a, 0)), S1.set(s, s, s));
          sm.setMatrixAt(k++, M);
        }
      });
      S1.set(1, 1, 1);
      sm.instanceMatrix.needsUpdate = true;
    });
    // облака
    const cl: Box[][] = [0, 1, 2].map((k) => [[0, 0, 0, 40 + k * 10, 6, 22, 0xffffff], [6, 5, 2, 24, 6, 15, 0xffffff], [-14, 2, -6, 20, 6, 16, 0xffffff], [16, -1, 7, 22, 5, 14, 0xffffff]]);
    for (let i = 0; i < 16; i++) {
      const c = new THREE.Mesh(voxelGeometry(cl[i % 3], [], { bottom: true }), new THREE.MeshLambertMaterial({ vertexColors: true, transparent: true, opacity: 0.82, fog: true, emissive: 0x8a959a, emissiveIntensity: 0.35 }));
      const x0 = -1000 + i * 137, z0 = Math.sin(i * 4.7) * 780, sp = 2 + (i % 4) * 0.6;
      c.position.set(x0, 175 + (i % 5) * 16, z0);
      this.scene.add(c);
      this.movers.push((t) => { c.position.x = ((x0 + 1100 + t * sp) % 2200) - 1100; c.visible = this.camera.position.y < 165; });
    }
    // чайки над портом и птицы над полями
    const N = 26, bird = new THREE.InstancedMesh(voxelGeometry([[0, 0, 0, 0.3, 0.25, 1, 0xf4f2ea], [0, 0.1, 0.5, 0.2, 0.16, 0.25, 0xe8a13a]], [], { bottom: true }), this.mat, N * 3);
    const wing = voxelGeometry([[0.6, 0, 0, 1.2, 0.08, 0.5, 0xf4f2ea], [1.3, 0, -0.05, 0.4, 0.07, 0.35, 0x3a4046]], [], { bottom: true });
    const wings = new THREE.InstancedMesh(wing, voxelMaterial({ side: THREE.DoubleSide }), N * 2);
    bird.count = N;
    bird.frustumCulled = wings.frustumCulled = false;
    this.scene.add(bird, wings);
    this.movers.push((t) => {
      for (let i = 0; i < N; i++) {
        const port = i < 16, a = t * (0.22 + (i % 5) * 0.03) + i * 1.7, R = 24 + (i % 6) * 9;
        const x = (port ? -650 : 40) + Math.cos(a) * R, z = (port ? 320 : -230) + Math.sin(a) * R * 1.4, y = 26 + (i % 7) * 3 + Math.sin(t + i) * 1.5;
        M.compose(V.set(x, y, z), Q.setFromEuler(E.set(0, -a, 0)), S1);
        bird.setMatrixAt(i, M);
        const fl = Math.sin(t * 7 + i * 2) * 0.5 * (Math.sin(t * 0.7 + i) > -0.3 ? 1 : 0.15);
        for (const s of [0, 1]) { M2.makeRotationZ(s ? -fl : fl); if (s) M2.premultiply(M3.makeScale(-1, 1, 1)); wings.setMatrixAt(i * 2 + s, M2.premultiply(M)); }
      }
      bird.instanceMatrix.needsUpdate = wings.instanceMatrix.needsUpdate = true;
    });
  }

  // ---------- состояние игры ----------
  now() { return Date.now() + this.timeOffset; }

  setMe(id: string, s: GameState, pose?: Pose | null) {
    const first = !this.me, changed = this.me && this.me.active !== s.active, moved = this.me && this.me.seat !== s.seat;
    this.me = s;
    this.updateOwner({ id, seat: s.seat, online: true, pose: null, state: { company: s.company, base: s.base, fleet: s.fleet, active: s.active, loaded: s.job?.stage === "deliver" } }, true);
    if (first && pose && Math.abs(pose.x) + Math.abs(pose.z) > 0) { this.drive.x = pose.x; this.drive.z = pose.z; this.drive.h = this.drive.th = pose.h; this.snap(); }
    else if (first || changed || moved) this.toBase();
  }
  toBase() {
    const b = STOPS["b" + (this.me?.seat ?? 0)];
    Object.assign(this.drive, { x: b.x, z: b.z - 4, h: 0, v: 0, th: 0, steer: 0 });
    this.snap();
  }
  /** Вытащить машину на ближайшую полосу */
  unstick() {
    const d = this.drive, { e, p } = nearestEdge(d.x, d.z), [a, b] = EDGES[e], dx = NODES[b][0] - NODES[a][0], dz = NODES[b][1] - NODES[a][1], l = Math.hypot(dx, dz);
    const h = Math.atan2(dx, dz);
    Object.assign(d, { x: p[0] - (dz / l) * LANE, z: p[1] + (dx / l) * LANE, h, th: h, v: 0, steer: 0 });
    this.snap();
  }
  private snap() {
    if (this.mode === "drive") {
      const d = this.drive;
      this.controls.target.set(d.x, 2, d.z);
      this.camera.position.set(d.x - Math.sin(d.h + 0.35) * 25, 12, d.z - Math.cos(d.h + 0.35) * 25);
    }
  }
  setPlayers(list: RemotePlayer[]) {
    const keep = new Set(list.map((p) => p.id));
    for (const [id, o] of this.owners) if (!o.me && !keep.has(id)) { o.rigs.forEach((r) => this.freeRig(r)); if (o.label) this.scene.remove(o.label); this.owners.delete(id); }
    list.forEach((p) => this.updateOwner(p, false));
    const taken = new Set([...this.owners.values()].map((o) => o.seat));
    for (let i = 0; i < 5; i++) if (!taken.has(i)) this.setBase(i, null, "Свободный участок");
  }
  private updateOwner(p: RemotePlayer, me: boolean) {
    let o = this.owners.get(p.id);
    if (!o) this.owners.set(p.id, (o = { id: p.id, seat: p.seat, rigs: new Map(), state: p.state, pose: p.pose, me, online: true }));
    Object.assign(o, { seat: p.seat, state: p.state, online: p.online, pose: p.pose });
    const ids = new Set(p.state.fleet.map((t) => t.uid));
    for (const [uid, r] of o.rigs) if (!ids.has(uid)) { this.freeRig(r); o.rigs.delete(uid); }
    for (const t of p.state.fleet) if (!o.rigs.has(t.uid)) o.rigs.set(t.uid, this.makeRig(t.model, { owner: p.state.company, uid: me ? t.uid : undefined }));
    if (!me && o.labelText !== p.state.company) {
      if (o.label) this.scene.remove(o.label);
      o.label = signSprite(p.state.company, hex(SEAT_COLOR[p.seat]));
      o.labelText = p.state.company;
      this.scene.add(o.label);
    }
    this.setBase(p.seat, p.state.base, p.state.company);
  }
  private setBase(i: number, lv: GameState["base"] | null, name: string) {
    const key = JSON.stringify(lv) + name;
    if (this.baseKey[i] === key) return;
    this.baseKey[i] = key;
    const old = this.baseMesh[i];
    if (old) { this.scene.remove(old); old.geometry.dispose(); }
    const oldL = this.baseLabel[i];
    if (oldL) this.scene.remove(oldL);
    const c = lv ? baseBoxes(lv, SEAT_COLOR[i]) : {
      boxes: [[0, 0, 0, BASE_W, 0.05, BASE_D, 0x9a9468], [0, 0, 20, 0.4, 4, 0.4, 0x8a6238], [0, 2.6, 20.3, 7, 2.6, 0.2, 0xf1ece0], [0, 3, 20.45, 5, 0.4, 0.1, 0x1f6b4a], [0, 4, 20.45, 6, 0.5, 0.1, 0x1f6b4a],
        ...[-30, -12, 9, 27].map((x, k) => [x, 0, -16 + k * 5, 4, 1.4 + (k % 2), 3, 0xa57a4c] as Box)] as Box[], wins: [],
    };
    const m = new THREE.Mesh(voxelGeometry(c.boxes, c.wins, { ao: true }), this.mat);
    m.position.set(BASE_X[i], 0, BASE_Z);
    m.castShadow = m.receiveShadow = true;
    this.scene.add(m);
    this.baseMesh[i] = m;
    const l = signSprite(name, lv ? hex(SEAT_COLOR[i]) : "#6b6f6c");
    l.position.set(BASE_X[i], 28, BASE_Z - 10);
    this.scene.add(l);
    this.baseLabel[i] = l;
  }

  setMode(m: Mode) {
    this.mode = m;
    if (m !== "watch") this.watchUid = null;
    this.controls.enablePan = m !== "drive" && m !== "watch";
    this.controls.autoRotate = m === "base";
    this.controls.autoRotateSpeed = 0.35;
    const seat = this.me?.seat ?? 0;
    const tt = new THREE.Vector3(), to = new THREE.Vector3();
    if (m === "base") { tt.set(BASE_X[seat], 3, BASE_Z); to.set(BASE_X[seat] + 42, 46, BASE_Z + 74); }
    else if (m === "map") { tt.set(0, 0, -20); const k = this.camera.aspect < 1 ? 1.6 : 1; to.set(0, 820 * k, 560 * k); }
    else if (m === "watch") { const r = this.watchedRig(); if (r) { tt.set(r.x, 2, r.z); to.set(r.x - Math.sin(r.h + 0.6) * 26, 13, r.z - Math.cos(r.h + 0.6) * 26); } else { const d = this.drive; tt.set(d.x, 2, d.z); to.set(d.x - Math.sin(d.h + 0.35) * 25, 12, d.z - Math.cos(d.h + 0.35) * 25); } }
    else { const d = this.drive; tt.set(d.x, 2, d.z); to.set(d.x - Math.sin(d.h + 0.35) * 25, 12, d.z - Math.cos(d.h + 0.35) * 25); }
    this.tween = { t: 0, from: this.camera.position.clone(), ft: this.controls.target.clone(), to, tt };
  }
  /** Реестр наблюдаемой машины (слежка за водителем) */
  watchedRig() {
    if (!this.watchUid || !this.me) return null;
    const o = [...this.owners.values()].find((q) => q.me);
    return o?.rigs.get(this.watchUid) ?? null;
  }
  /** Включить слежку за машиной водителя: камера следует за ней, руль отключён */
  watchTruck(uid: string) {
    this.watchUid = uid;
    this.setMode("watch");
    this.watchUid = uid; // setMode чистит watchUid только для других режимов
  }
  setWatch(uid: string | null) {
    this.watchUid = uid;
    if (!uid && this.mode === "watch") this.mode = "drive";
  }
  /** Показать точку на карте */
  focus(x: number, z: number, d = 60) {
    this.watchUid = null;
    this.mode = "map";
    this.controls.enablePan = true;
    this.controls.autoRotate = false;
    this.tween = { t: 0, from: this.camera.position.clone(), ft: this.controls.target.clone(), to: new THREE.Vector3(x + d * 0.6, d * 0.7, z + d), tt: new THREE.Vector3(x, 2, z) };
  }
  focusTruck(uid: string) {
    for (const o of this.owners.values()) if (o.me) { const r = o.rigs.get(uid); if (r) this.focus(r.x, r.z, 45); }
  }

  targetStop(): string | null {
    const j = this.me?.job;
    return j ? (j.stage === "pickup" ? j.offer.from : j.offer.to) : null;
  }
  playLoad(load: boolean, done: () => void) { if (!this.fx) this.fx = { t: 0, load, done }; }
  get busy() { return !!this.fx; }

  dots(): MapDot[] {
    const out: MapDot[] = [];
    for (const o of this.owners.values()) for (const t of o.state.fleet) {
      const r = o.rigs.get(t.uid);
      if (!r) continue;
      const act = t.uid === o.state.active;
      if (act || t.trip) out.push({ x: r.x, z: r.z, color: SEAT_COLOR[o.seat], big: act, me: act && o.me });
    }
    return out;
  }
  guidePts() { return this.guide?.pts ?? null; }

  // ---------- кадр ----------
  private loop = () => {
    if (this.disposed) return;
    this.raf = requestAnimationFrame(this.loop);
    const t = performance.now(), dt = Math.min(0.1, (t - this.last) / 1000);
    this.last = t;
    this.time += dt;
    this.step(dt);
    this.renderer.render(this.scene, this.camera);
    this.adapt(t);
  };

  private perf = { from: 0, n: 0, level: 0 };
  /** На слабых устройствах снижает разрешение и качество теней */
  private adapt(t: number) {
    const p = this.perf;
    if (!p.from || document.hidden) { p.from = t; p.n = 0; return; }
    p.n++;
    if (t - p.from < 3000) return;
    const ms = (t - p.from) / p.n;
    p.from = t; p.n = 0;
    if (ms < 30 || p.level >= 3) return;
    p.level++;
    const sh = this.sun.shadow;
    if (p.level === 1) this.renderer.setPixelRatio(Math.min(1, window.devicePixelRatio));
    if (p.level === 2) { sh.mapSize.setScalar(1024); sh.map?.dispose(); sh.map = null; }
    if (p.level === 3) this.renderer.setPixelRatio(0.75);
    this.resize();
  }

  private step(dt: number) {
    this.frame++;
    this.wheelN = 0;
    this.actors.length = 0;
    if (this.me && !this.activeTruck()?.driver) this.physics(dt); // активная машина у водителя — ведёт он, не локальная физика
    this.updateOwners(dt);
    this.updateTraffic(dt);
    this.peds?.update(dt, this.camera.position.x, this.camera.position.z);
    this.wheelMesh.count = this.wheelN;
    this.wheelMesh.instanceMatrix.needsUpdate = true;
    for (const f of this.movers) f(this.time, dt);
    this.updateGuide(dt);
    this.updateFx(dt);
    this.updateCamera(dt);
    this.updateLight();
    // звук: гул двигателя, клаксон (B), сигнал заднего хода
    const drv = this.mode === "drive" && !!this.me && !this.fx;
    const thr = drv && (this.keys.has("KeyW") || this.keys.has("ArrowUp") || this.input.gas > 0) ? 1 : drv && this.drive.v > 0.5 ? 0.4 : 0;
    sfx.engine(drv ? this.drive.v : 0, thr, drv);
    sfx.horn(drv && this.keys.has("KeyB"));
    if (drv && this.drive.v < -0.5) { this.revT -= dt; if (this.revT <= 0) { this.revT = 0.75; sfx.reverseBeep(); } } else this.revT = 0.4;
    if ((this.hudT -= dt) <= 0) { this.hudT = 0.12; this.emitHud(); }
  }

  private blocked(x: number, z: number, r: number) {
    if (Math.abs(x) > BOUND || Math.abs(z) > BOUND || heightAt(Math.floor(x / 20) * 20 + 10, Math.floor(z / 20) * 20 + 10) !== 0 || x < -640) return true;
    const a = this.solids.get(Math.floor(x / 32) + "," + Math.floor(z / 32));
    return !!a?.some((s) => x > s.x0 - r && x < s.x1 + r && z > s.z0 - r && z < s.z1 + r);
  }

  private activeTruck(): Truck | undefined { return this.me?.fleet.find((t) => t.uid === this.me!.active); }
  private offroad = false;
  private revT = 0;

  private physics(dt: number) {
    const d = this.drive, t = this.activeTruck();
    if (!t) return;
    const m = MODELS[t.model], st = truckStats(t), L = m.body.l;
    const k = this.keys, driving = this.mode === "drive" && !this.fx;
    const has = (...c: string[]) => c.some((q) => k.has(q));
    let gas = driving ? (has("KeyW", "ArrowUp") ? 1 : 0) - (has("KeyS", "ArrowDown") ? 1 : 0) || this.input.gas : 0;
    const steer = driving ? (has("KeyA", "ArrowLeft") ? 1 : 0) - (has("KeyD", "ArrowRight") ? 1 : 0) || this.input.steer : 0;
    const brake = has("Space") || this.input.brake || !driving;
    this.offroad = nearestEdge(d.x, d.z).d > ROAD / 2 + 2 && !this.paved(d.x, d.z);
    const loaded = this.me?.job?.stage === "deliver";
    let max = st.speed * (this.offroad ? 0.45 : 1);
    if (t.fuel <= 0) max = Math.min(max, 6);
    if (brake) gas = 0;
    const v0 = d.v;
    if (brake) d.v -= Math.sign(d.v) * Math.min(Math.abs(d.v), 14 * dt);
    else if (gas > 0) d.v += d.v < 0 ? 12 * dt : st.accel * (loaded ? 0.75 : 1) * Math.max(0, 1 - (d.v / max) ** 2) * dt * gas;
    else if (gas < 0) d.v = d.v > 0.5 ? d.v - 13 * dt : Math.max(-6, d.v - 4 * dt);
    else d.v -= Math.sign(d.v) * Math.min(Math.abs(d.v), 1.4 * dt);
    if (d.v > max) d.v = Math.max(max, d.v - 9 * dt);
    d.steer += clamp(steer - d.steer, -4 * dt, 4 * dt);
    const yaw = (d.v * Math.tan((d.steer * 0.62) / (1 + Math.abs(d.v) * 0.075))) / (L * 0.6);
    const nh = d.h + yaw * dt, nx = d.x + Math.sin(nh) * d.v * dt, nz = d.z + Math.cos(nh) * d.v * dt;
    const f = L / 2 - 0.4, r = m.body.w * 0.42;
    let hit = false;
    for (const q of [f, 0, -f]) if (this.blocked(nx + Math.sin(nh) * q, nz + Math.cos(nh) * q, r) && !this.blocked(d.x + Math.sin(d.h) * q, d.z + Math.cos(d.h) * q, r)) hit = true;
    // столкновения с трафиком
    for (const a of this.traffic) {
      const R = a.rig, dx = R.x - nx, dz = R.z - nz;
      if (dx * dx + dz * dz > 400) continue;
      const bs = trafficSpec(a.model), s = Math.sin(R.h), c = Math.cos(R.h);
      for (const q of [f, -f]) {
        const px = nx + Math.sin(nh) * q - R.x, pz = nz + Math.cos(nh) * q - R.z;
        const lz = px * s + pz * c, lx = px * c - pz * s;
        const inside = Math.abs(lz) < bs.len / 2 + 0.2 && Math.abs(lx) < bs.w / 2 + r;
        const away = (q > 0 ? 1 : -1) * d.v <= 0;
        if (inside && !away) { hit = true; a.v = 0; }
      }
    }
    // столкновения с грузовиками компании и других игроков
    for (const o of this.owners.values()) for (const [uid, R] of o.rigs) {
      if (o.me && uid === this.me!.active) continue;
      const dx = R.x - nx, dz = R.z - nz;
      if (dx * dx + dz * dz > 500) continue;
      const bs = trafficSpec(R.model), s2 = Math.sin(R.h), c2 = Math.cos(R.h);
      for (const q of [f, -f]) {
        const px = nx + Math.sin(nh) * q - R.x, pz = nz + Math.cos(nh) * q - R.z;
        const lz = px * s2 + pz * c2, lx = px * c2 - pz * s2;
        const inside = Math.abs(lz) < bs.len / 2 + 0.2 && Math.abs(lx) < bs.w / 2 + r;
        const away = (q > 0 ? 1 : -1) * d.v <= 0;
        if (inside && !away) hit = true;
      }
    }
    if (hit) {
      const hard = Math.abs(d.v) > 3.5;
      d.v = Math.abs(d.v) > 0.6 ? -Math.sign(d.v) * Math.min(3, Math.abs(d.v) * 0.35) : 0;
      if (hard) { this.hits++; this.cb.onHit(); sfx.hit(); }
    } else {
      this.meters += Math.hypot(nx - d.x, nz - d.z);
      d.x = nx; d.z = nz; d.h = nh;
    }
    if (m.body.trailer) {
      d.th += ((d.v * Math.sin(d.h - d.th)) / (m.body.trailer - 2.4)) * dt;
      d.th = d.h - clamp(wrap(d.h - d.th), -1.15, 1.15);
    } else d.th = d.h;
    d.pitch = lerp(d.pitch, clamp(-(d.v - v0) / Math.max(dt, 0.001) * 0.0035, -0.03, 0.04), Math.min(1, dt * 6));
    d.roll = lerp(d.roll, clamp(yaw * d.v * 0.006, -0.05, 0.05), Math.min(1, dt * 5));
  }

  private paved(x: number, z: number) {
    if (Math.abs(z - BASE_Z) < 34 && BASE_X.some((b) => Math.abs(x - b) < BASE_W / 2)) return true;
    return Object.values(STOPS).some((s) => Math.abs(x - s.x) < 25 && Math.abs(z - s.z) < 40) || CITIES.some((c) => Math.abs(x - c.x) < 170 && Math.abs(z - c.z) < 170);
  }

  private updateOwners(dt: number) {
    const now = this.now();
    for (const o of this.owners.values()) {
      let slot = 0;
      const b = STOPS["b" + o.seat];
      for (const t of o.state.fleet) {
        const r = o.rigs.get(t.uid)!, B = MODELS[t.model].body, L = B.l;
        const active = t.uid === o.state.active;
        let pitch = 0, roll = 0, part = 0, y = 0.05;
        this.batch.setVisibleAt(r.body, true);
        if (active && o.me && !t.driver) {
          const d = this.drive;
          Object.assign(r, { x: d.x, z: d.z, h: d.h, th: d.th, v: d.v });
          pitch = d.pitch; roll = d.roll;
          y += Math.sin(this.time * 31) * 0.006 + (this.offroad ? Math.abs(d.v) * 0.004 * Math.sin(this.time * 17) : 0);
          if (this.fx) part = this.fx.load ? 0.12 : Math.sin(Math.min(1, this.fx.t / 2.2) * Math.PI);
          this.actors.push({ x: d.x, z: d.z });
        } else if (active && o.pose && (o.pose.x || o.pose.z) && !t.driver) {
          const p = o.pose, k = Math.min(1, dt * 3.2);
          const px = p.x + Math.sin(p.h) * p.v * 0.5, pz = p.z + Math.cos(p.h) * p.v * 0.5;
          if (Math.hypot(px - r.x, pz - r.z) > 60) { r.x = px; r.z = pz; r.h = r.th = p.h; }
          const ox = r.x, oz = r.z;
          r.x = lerp(r.x, px, k); r.z = lerp(r.z, pz, k); r.h += wrap(p.h - r.h) * k;
          r.v = (Math.hypot(r.x - ox, r.z - oz) / Math.max(dt, 0.001)) * (p.v < 0 ? -1 : 1);
          r.th = r.h - clamp(wrap(r.h - (r.th + ((r.v * Math.sin(r.h - r.th)) / ((B.trailer ?? 6) - 2)) * dt)), -1.1, 1.1);
          this.actors.push({ x: r.x, z: r.z });
        } else if (t.trip) {
          // рейс водителя: позиция по времени сервера, одинаковая у всех игроков
          const tr = t.trip, path = tripPath(tr.from, tr.to), u = clamp((now - tr.start - r.lag * 1000) / tr.dur, 0, 1);
          const e = 0.04, w = u < e ? (u * u) / (2 * e) : u > 1 - e ? 1 - e - ((1 - u) * (1 - u)) / (2 * e) : u - e / 2;
          const s = (w / (1 - e)) * path.len;
          const A = sample(path, s + L * 0.33), C = sample(path, s - L * 0.33);
          const h = Math.atan2(A[0] - C[0], A[1] - C[1]);
          if (s + L * 0.33 < path.len) r.h = Math.hypot(A[0] - C[0], A[1] - C[1]) > 0.5 ? h : r.h;
          // объезд попутного трафика
          let want = 0, blocked = false;
          const fx = Math.sin(r.h), fz = Math.cos(r.h);
          for (const a of this.traffic) { const dx = a.rig.x - r.x, dz = a.rig.z - r.z; if (dx * dx + dz * dz < 1200) { const lo = dx * fx + dz * fz, la = -dx * fz + dz * fx - r.shift; if (Math.cos(a.rig.h - r.h) > 0.7 && Math.abs(la) < 3.4 && lo > -4 && lo < L + 9) { want = 2.1; a.yieldAt = this.time; if (lo < L * 0.5 + 7 && Math.abs(la) < 2.4) blocked = true; } } }
          // не проезжаем сквозь трафик: копим локальную задержку, пока впереди тесно
          r.lag = clamp(r.lag + (blocked ? dt * 0.85 : -dt * 0.7), 0, tr.dur * 0.3);
          r.shift = lerp(r.shift, want, Math.min(1, dt * 1.6));
          const nx = (A[0] + C[0]) / 2 + fz * r.shift, nz = (A[1] + C[1]) / 2 - fx * r.shift;
          r.v = Math.min(30, Math.hypot(nx - r.x, nz - r.z) / Math.max(dt, 0.001));
          r.x = nx; r.z = nz;
          // створки открыты в начале и в конце рейса (погрузка/разгрузка)
          const dw = Math.min(0.05, 7000 / tr.dur);
          if (u < dw) part = Math.sin((u / dw) * Math.PI);
          else if (u > 1 - dw) part = Math.sin(((1 - u) / dw) * Math.PI);
          if (B.trailer) { const hx = r.x + fx * this.shapes[t.model].hitch, hz = r.z + fz * this.shapes[t.model].hitch, T = sample(path, s - L / 2 - B.trailer + 2); r.th = Math.atan2(hx - T[0] - fz * r.shift, hz - T[1] + fx * r.shift); }
          this.actors.push({ x: r.x, z: r.z });
        } else {
          // стоит на базе
          const col = slot % 9, row = Math.floor(slot / 9);
          const back = B.trailer ? 7 : 0;
          r.x = b.x - 36 + col * 9; r.z = b.z - 9 + back - row * 7; r.h = r.th = 0; r.v = 0;
          if (col === 4) { r.x += 0; r.z -= 5; }
          this.batch.setVisibleAt(r.body, slot < 18);
          slot++;
        }
        this.placeRig(r, y, pitch, roll, part, dt);
      }
      if (o.label) { const r = o.rigs.get(o.state.active); o.label.visible = !!r && o.online && this.mode !== "map"; if (r) o.label.position.set(r.x, 6, r.z); }
    }
  }

  private updateTraffic(dt: number) {
    let gi = this.frame;
    this.rings.forEach((ring, li) => {
      const path = LOOPS[li].path, lim = this.limits[li];
      for (let i = 0; i < ring.length; i++, gi++) {
        const a = ring[i], spec = trafficSpec(a.model), r = a.rig, lead = ring[(i + 1) % ring.length], leadLen = trafficSpec(lead.model).len;
        let gap = lead === a ? 999 : ((lead.s - a.s + path.len) % path.len) - leadLen;
        const f1 = Math.sin(r.h), f2 = Math.cos(r.h);
        let agap = 999;
        for (const q of this.actors) {
          const dx = q.x - r.x, dz = q.z - r.z, ah = dx * f1 + dz * f2 - spec.len / 2, sd = Math.abs(-dx * f2 + dz * f1);
          if (ah > -1 && ah < 22 && sd < 3) agap = Math.min(agap, ah - 4);
        }
        // обгон: быстрый уходит влево, когда полоса свободна и нет встречных
        a.ovtCd -= dt;
        if (!a.ovt && LOOPS[li].kind === "tour" && a.ovtCd <= 0 && lead !== a && gap < 18 && gap > 0.5 && a.v > lead.v + 0.7 && this.laneClear(r, -3.2)) a.ovt = 1;
        if (a.ovt === 1 && !this.laneClear(r, -3.2, 24)) a.ovt = 3;
        let effGap = gap;
        if (a.ovt === 1 || a.ovt === 2) {
          effGap = 999;
          const ahead = (a.s - lead.s + path.len) % path.len;
          if (a.ovt === 1 && ahead > leadLen + 5 && ahead < path.len / 2) a.ovt = 2;
          if (a.ovt === 2 && ahead > leadLen + 10 && ahead < path.len / 2) a.ovt = 3;
        } else if (a.ovt === 3) effGap = gap > 2 ? gap : 999;
        let want = Math.min(a.base * (a.ovt ? 1.12 : 1), lim[Math.floor(a.s / 2) % lim.length]);
        // дистанция зависит от скорости: чем быстрее едем, тем раньше тормозим
        want = Math.min(want, Math.max(0, (effGap - (2 + a.v * 0.45)) * 0.6));
        want = Math.min(want, Math.max(0, (agap - (2 + a.v * 0.45)) * 0.6));
        const ac = clamp(want - a.v, -a.brake * dt, a.accel * dt);
        a.v = Math.max(0, a.v + ac);
        a.s = (a.s + a.v * dt) % path.len;
        a.pitch = lerp(a.pitch, clamp((-ac / dt) * 0.004, -0.02, 0.03), Math.min(1, dt * 5));
        const at = (s: number) => sample(path, ((s % path.len) + path.len) % path.len);
        const A = at(a.s - spec.len * 0.17), C = at(a.s - spec.len * 0.83);
        r.x = (A[0] + C[0]) / 2; r.z = (A[1] + C[1]) / 2; r.v = a.v;
        r.h = Math.atan2(A[0] - C[0], A[1] - C[1]);
        if (spec.kind === "truck" && MODELS[a.model].body.trailer) {
          const hs = this.shapes[a.model].hitch, tr = MODELS[a.model].body.trailer!;
          const T = at(a.s - MODELS[a.model].body.l - tr + 2.6);
          r.th = Math.atan2(r.x + Math.sin(r.h) * hs - T[0], r.z + Math.cos(r.h) * hs - T[1]);
        }
        // прижимаемся к обочине, пропуская грузовик компании; плюс личное смещение в полосе
        let wantShift = this.time - a.yieldAt < 0.4 ? 1.6 : 0;
        if (a.ovt === 1 || a.ovt === 2) wantShift = -3.1;
        if (a.ovt === 3) { wantShift = 0; if (Math.abs(r.shift) < 0.35) { a.ovt = 0; a.ovtCd = 3 + (i % 4); } }
        r.shift = lerp(r.shift, wantShift, Math.min(1, dt * 1.7));
        const lat = a.off + r.shift;
        r.x -= Math.cos(r.h) * lat;
        r.z += Math.sin(r.h) * lat;
        // LOD: матрицы дальних машин обновляем раз в 5 кадров по очереди (хотя бы раз — всегда)
        const dxc = this.camera.position.x - r.x, dzc = this.camera.position.z - r.z;
        if (dxc * dxc + dzc * dzc <= 850 * 850 || !a.placed || gi % 5 === 0) {
          this.placeRig(r, 0.05 + Math.sin(this.time * 23 + i) * 0.006 * Math.min(1, a.v), a.pitch, 0, 0, dt);
          a.placed = true;
        }
      }
    });
    // Столкновения между кольцами (перекрёстки): пространственная сетка, задний тормозит, встречные останавливаются
    {
      const mv = this.traffic.filter((t) => !t.parked);
      const grid = new Map<string, number[]>();
      const ckey = (x: number, z: number) => Math.floor(x / 12) + "," + Math.floor(z / 12);
      const circles = (t: Traffic) => { const R = t.rig, sp = trafficSpec(t.model), fx = Math.sin(R.h), fz = Math.cos(R.h), o = sp.len * 0.24; return [[R.x + fx * o, R.z + fz * o], [R.x - fx * o, R.z - fz * o]] as [number, number][]; };
      mv.forEach((t, idx) => { for (const [cx, cz] of circles(t)) { const k = ckey(cx, cz); let arr = grid.get(k); if (!arr) grid.set(k, (arr = [])); arr.push(idx); } });
      const done = new Set<number>();
      for (let i = 0; i < mv.length; i++) {
        const a = mv[i], A = a.rig, ra = Math.max(1.15, trafficSpec(a.model).w * 0.62);
        for (const [cx, cz] of circles(a)) {
          const gx = Math.floor(cx / 12), gz = Math.floor(cz / 12);
          for (let ox = -1; ox <= 1; ox++) for (let oz = -1; oz <= 1; oz++) {
            const arr = grid.get((gx + ox) + "," + (gz + oz)); if (!arr) continue;
            for (const j of arr) {
              if (j <= i || done.has(i * 8192 + j)) continue;
              done.add(i * 8192 + j);
              const b = mv[j], B = b.rig, rb = Math.max(1.15, trafficSpec(b.model).w * 0.62);
              let ov = 0;
              for (const [ax2, az2] of circles(a)) for (const [bx2, bz2] of circles(b)) { const dx = bx2 - ax2, dz = bz2 - az2, rr = ra + rb - 0.1, d2 = dx * dx + dz * dz; if (d2 < rr * rr) ov = Math.max(ov, rr - Math.sqrt(d2)); }
              if (!ov) continue;
              const dx = B.x - A.x, dz = B.z - A.z;
              if (Math.cos(A.h - B.h) > 0.6) {
                const trail = dx * Math.sin(A.h) + dz * Math.cos(A.h) > 0 ? a : b;
                const other = trail === a ? b : a;
                trail.v = Math.min(trail.v, other.v * 0.92);
                const pl = LOOPS[trail.loop].path.len;
                trail.s = (((trail.s - ov * 0.7) % pl) + pl) % pl;
                if (trail.ovt === 1) trail.ovt = 3;
              } else {
                for (const t of [a, b]) { t.v *= 0.35; if (t.ovt) t.ovt = 3; const pl = LOOPS[t.loop].path.len; t.s = (((t.s - ov * 0.4) % pl) + pl) % pl; }
              }
            }
          }
        }
      }
    }
    for (const a of this.traffic) if (a.parked) {
      const p = 0.5 - 0.5 * Math.cos(this.time * 0.45 + a.model);
      this.placeRig(a.rig, 0.07 + Math.sin(this.time * 27 + a.model) * 0.007, 0, 0, clamp(p * 1.6 - 0.4, 0, 1), dt);
    }
  }
  /** Свободна ли полоса со смещением lat впереди: нет машин в коридоре (своих и встречных) */
  private laneClear(r: Rig, lat: number, ahead = 30) {
    const fx = Math.sin(r.h), fz = Math.cos(r.h);
    const blocked = (x: number, z: number) => {
      const dx = x - r.x, dz = z - r.z, lo = dx * fx + dz * fz;
      if (lo < -8 || lo > ahead) return false;
      const la = -dx * fz + dz * fx;
      return Math.abs(la - lat) < 2.7;
    };
    for (const b of this.traffic) {
      if (b.parked || b.rig === r) continue;
      if (blocked(b.rig.x, b.rig.z)) return false;
    }
    for (const q of this.actors) if (blocked(q.x, q.z)) return false;
    return true;
  }

  private updateGuide(dt: number) {
    const to = this.targetStop(), d = this.drive;
    this.marker.visible = !!to;
    if (!to) { this.guide = null; this.guideTo = ""; this.chevrons.count = 0; return; }
    const st = STOPS[to];
    this.marker.position.set(st.x, 0, st.z);
    this.guideT -= dt;
    if (this.guideTo !== to || (this.guideT <= 0 && Math.hypot(d.x - this.guideAt[0], d.z - this.guideAt[1]) > 7)) {
      this.guide = guidePath(d.x, d.z, to);
      this.guideTo = to; this.guideAt = [d.x, d.z]; this.guideT = 0.4;
    }
    const g = this.guide!, step = this.mode === "map" ? Math.max(9, g.len / 85) : 9, big = this.mode === "map" ? 5 : 1;
    let n = 0;
    for (let s = 12 + ((this.time * 6) % step) - Math.hypot(d.x - this.guideAt[0], d.z - this.guideAt[1]) * 0; s < g.len - 4 && n < 90; s += step) {
      const p = sample(g, s), q = sample(g, s + 1);
      M.compose(V.set(p[0], 0.11, p[1]), Q.setFromEuler(E.set(0, Math.atan2(q[0] - p[0], q[1] - p[1]), 0)), S1.set(big, 1, big));
      this.chevrons.setMatrixAt(n++, M);
    }
    S1.set(1, 1, 1);
    this.chevrons.count = n;
    this.chevrons.instanceMatrix.needsUpdate = true;
  }

  private updateFx(dt: number) {
    const f = this.fx;
    if (!f) { this.fxMesh.count = 0; return; }
    f.t += dt;
    const d = this.drive, t = this.activeTruck(), B = MODELS[t?.model ?? 0].body;
    const back = -B.l / 2 - (B.trailer ? B.trailer - 1.8 : 0);
    const h = B.trailer ? d.th : d.h, bx = d.x + Math.sin(h) * back, bz = d.z + Math.cos(h) * back;
    this.fxMesh.count = 8;
    for (let i = 0; i < 8; i++) {
      const u = clamp((f.t - i * 0.17) / 0.9, 0, 1), k = f.load ? u : 1 - u;
      const px = bx - Math.sin(h) * 6 + Math.cos(h) * ((i % 4) - 1.5) * 1.6, pz = bz - Math.cos(h) * 6 - Math.sin(h) * ((i % 4) - 1.5) * 1.6;
      const s = k >= 1 || (!f.load && u <= 0) ? 0.001 : 0.95;
      M.compose(V.set(lerp(px, bx, k), 0.6 + (i > 3 ? 1 : 0) * (1 - k) + Math.sin(k * Math.PI) * 2.6 + k * 1.3, lerp(pz, bz, k)), Q.setFromEuler(E.set(k * 3, h, 0)), S1.set(s, s, s));
      this.fxMesh.setMatrixAt(i, M);
    }
    S1.set(1, 1, 1);
    this.fxMesh.instanceMatrix.needsUpdate = true;
    if (f.t > 2.3) { this.fx = null; f.done(); }
  }

  private updateCamera(dt: number) {
    const c = this.controls, d = this.drive;
    if (this.tween) {
      const w = this.tween;
      w.t = Math.min(1, w.t + dt / 1.3);
      const k = w.t * w.t * (3 - 2 * w.t);
      c.target.lerpVectors(w.ft, w.tt, k);
      this.camera.position.lerpVectors(w.from, w.to, k);
      if (w.t >= 1) this.tween = null;
    } else if (this.mode === "watch") {
      const r = this.watchedRig();
      if (r) {
        const dx = r.x - c.target.x, dz = r.z - c.target.z;
        c.target.x += dx; c.target.z += dz;
        this.camera.position.x += dx; this.camera.position.z += dz;
        if (this.time - this.lastDrag > 2.5 && Math.abs(r.v) > 2) {
          const ox = this.camera.position.x - r.x, oz = this.camera.position.z - r.z;
          const a = wrap(r.h + Math.PI - Math.atan2(ox, oz)) * Math.min(1, dt * 1.2), s = Math.sin(a), k = Math.cos(a);
          this.camera.position.x = r.x + ox * k + oz * s;
          this.camera.position.z = r.z + oz * k - ox * s;
        }
      }
    } else if (this.mode === "drive" && this.me) {
      const dx = d.x - c.target.x, dz = d.z - c.target.z;
      c.target.x += dx; c.target.z += dz;
      this.camera.position.x += dx; this.camera.position.z += dz;
      if (this.time - this.lastDrag > 2.5 && Math.abs(d.v) > 2) {
        // мягко заходим за машину
        const ox = this.camera.position.x - d.x, oz = this.camera.position.z - d.z;
        const a = wrap((d.v < 0 ? d.h : d.h) + Math.PI - Math.atan2(ox, oz)) * Math.min(1, dt * 1.5), s = Math.sin(a), k = Math.cos(a);
        this.camera.position.x = d.x + ox * k + oz * s;
        this.camera.position.z = d.z + oz * k - ox * s;
      }
    }
    c.target.y = clamp(c.target.y, 0, 60);
    c.update(dt);
    if (this.camera.position.y < 1.6) this.camera.position.y = 1.6;
    const dist = this.camera.position.distanceTo(c.target);
    const near = clamp(dist * 0.03, 0.5, 20);
    if (Math.abs(this.camera.near - near) > near * 0.1) { this.camera.near = near; this.camera.updateProjectionMatrix(); }
    const fog = this.scene.fog as THREE.Fog;
    fog.near = 260 + dist * 1.1; fog.far = 1150 + dist * 2.4;
    const cx = this.camera.position.x, cz = this.camera.position.z;
    for (const l of this.labels) {
      const dd = Math.hypot(l.s.position.x - cx, l.s.position.z - cz, this.camera.position.y);
      l.s.visible = l.kind === "city" ? dd > 420 : dd < 230 && dd > 30;
    }
    this.baseLabel.forEach((l) => { if (l) { const dd = Math.hypot(l.position.x - cx, l.position.z - cz, this.camera.position.y); l.visible = dd < 330 && dd > 45; } });
  }

  // цвета: небо, солнце, небо-подсветка, земля-подсветка
  private static KEYS: [number, number[], number, number][] = [
    [0, [0xf0cfae, 0xffc796, 0xe8d3c6, 0x9a8672], 1.9, 0.35], [0.08, [0xb7d9e4, 0xfff0d8, 0xd6e9f0, 0xa39a80], 2.7, 0], [0.62, [0xaed4e2, 0xfff4e2, 0xd6e9f0, 0xa39a80], 2.8, 0],
    [0.76, [0xecb98f, 0xffb273, 0xe2c5b8, 0x94806c], 2.1, 0.45], [0.83, [0x7f8fa8, 0xc3d0f0, 0xb3c0d8, 0x8a8790], 1.5, 1], [0.93, [0x7587a3, 0xb9c8ee, 0xa9b8d4, 0x85838d], 1.4, 1], [1, [0xf0cfae, 0xffc796, 0xe8d3c6, 0x9a8672], 1.9, 0.35],
  ];
  /** сдвиг времени суток, доля от 0 до 1 */
  dayShift = 0;
  private updateLight() {
    // сутки идут 12 минут и совпадают у всех игроков
    const day = ((this.now() / 720_000 + this.dayShift) % 1 + 1) % 1, K = Engine.KEYS;
    let i = 0;
    while (i < K.length - 2 && day > K[i + 1][0]) i++;
    const k = (day - K[i][0]) / (K[i + 1][0] - K[i][0]);
    const mix = (n: number, out: THREE.Color) => out.set(K[i][1][n]).lerp(tmpC.set(K[i + 1][1][n]), k);
    mix(0, this.scene.background as THREE.Color);
    (this.scene.fog as THREE.Fog).color.copy(this.scene.background as THREE.Color);
    mix(1, this.sun.color); mix(2, this.hemi.color); mix(3, this.hemi.groundColor);
    this.sun.intensity = lerp(K[i][2], K[i + 1][2], k);
    const night = lerp(K[i][3], K[i + 1][3], k);
    uNight.value = 0.1 + night * 0.9;
    this.hemi.intensity = 1.8 + night * 0.5;
    const a = day < 0.8 ? (day / 0.8) * Math.PI : ((day - 0.8) / 0.2) * Math.PI;
    const el = 0.42 + Math.sin(a) * 0.55, az = lerp(-1.1, 1.3, a / Math.PI) + 0.5;
    const t = this.controls.target, dist = this.camera.position.distanceTo(t), half = clamp(dist * 0.95, 55, 520);
    const cam = this.sun.shadow.camera;
    if (Math.abs(cam.right - half) > half * 0.12) { cam.left = cam.bottom = -half; cam.right = cam.top = half; cam.near = 10; cam.far = 1500; cam.updateProjectionMatrix(); this.sun.shadow.normalBias = 0.05 + half * 0.0016; }
    const tx = (cam.right * 2) / this.sun.shadow.mapSize.x, fx = Math.round(t.x / tx / 8) * tx * 8, fz = Math.round(t.z / tx / 8) * tx * 8;
    this.sun.target.position.set(fx, 0, fz);
    this.sun.position.set(fx + Math.sin(az) * Math.cos(el) * 650, Math.sin(el) * 650, fz + Math.cos(az) * Math.cos(el) * 650);
  }

  private emitHud() {
    const d = this.drive, to = this.targetStop(), s = to ? STOPS[to] : null, me = this.me;
    this.cb.onHud({
      speed: Math.abs(d.v) * 3.6, x: d.x, z: d.z, h: d.h, offroad: this.offroad,
      dist: s && this.guide ? Math.max(0, this.guide.len - Math.hypot(d.x - this.guideAt[0], d.z - this.guideAt[1])) : null,
      atStop: !!s && Math.hypot(s.x - d.x, s.z - d.z) < 14 && Math.abs(d.v) < 1.2,
      service: !!me && atService(me, d.x, d.z), fuel: !!me && atFuel(me, d.x, d.z),
    });
  }

  private pick(e: PointerEvent) {
    if (!this.ready) return;
    const b = this.canvas.getBoundingClientRect();
    const rc = new THREE.Raycaster();
    rc.setFromCamera(new THREE.Vector2(((e.clientX - b.left) / b.width) * 2 - 1, -((e.clientY - b.top) / b.height) * 2 + 1), this.camera);
    rc.far = 700;
    const hit = rc.intersectObject(this.batch, false)[0] as (THREE.Intersection & { batchId?: number }) | undefined;
    const i = hit?.batchId !== undefined ? this.pickInfo.get(hit.batchId) : undefined;
    this.cb.onPick(i ? { model: i.model, owner: i.owner, uid: i.uid, x: i.rig.x, z: i.rig.z } : null);
  }

  dispose() {
    this.disposed = true;
    cancelAnimationFrame(this.raf);
    this.off.forEach((f) => f());
    this.ro.disconnect();
    this.controls.dispose();
    this.scene.traverse((o) => { if (o instanceof THREE.Mesh) o.geometry.dispose(); });
    this.renderer.dispose();
  }
}
const tmpC = new THREE.Color();

/** Небольшая сцена для карточки машины */
export class Preview {
  private r: THREE.WebGLRenderer;
  private scene = new THREE.Scene();
  private cam = new THREE.PerspectiveCamera(30, 1, 0.1, 200);
  private ctl: OrbitControls;
  private group: THREE.Group | null = null;
  private part: THREE.Mesh | null = null;
  private kind = "";
  private raf = 0;
  private mat = voxelMaterial();
  private wheel = wheelGeometry();
  constructor(private canvas: HTMLCanvasElement) {
    this.r = new THREE.WebGLRenderer({ canvas, antialias: true, alpha: true });
    this.r.setPixelRatio(Math.min(2, window.devicePixelRatio));
    this.r.toneMapping = THREE.NeutralToneMapping;
    const sun = new THREE.DirectionalLight(0xfff1da, 2.8);
    sun.position.set(6, 9, 5);
    this.scene.add(sun, new THREE.HemisphereLight(0xe4f0f5, 0x9a9078, 1.9));
    this.ctl = new OrbitControls(this.cam, canvas);
    Object.assign(this.ctl, { enablePan: false, enableZoom: false, autoRotate: true, autoRotateSpeed: 1.6, enableDamping: true, maxPolarAngle: 1.5 });
    const loop = () => {
      this.raf = requestAnimationFrame(loop);
      const w = canvas.clientWidth, h = canvas.clientHeight;
      const px = this.r.getPixelRatio();
      if (canvas.width !== Math.floor(w * px) || canvas.height !== Math.floor(h * px)) { this.r.setSize(w, h, false); this.cam.aspect = w / Math.max(1, h); this.cam.updateProjectionMatrix(); }
      const t = performance.now() / 1000;
      if (this.part) {
        if (this.kind === "spin") this.part.rotation.z = t;
        if (this.kind === "beacon") this.part.rotation.y = t * 5;
        if (this.kind === "tilt") this.part.rotation.x = -0.35 * (1 - Math.cos(t * 0.8));
        if (this.kind === "sway") this.part.rotation.y = Math.sin(t * 0.6);
      }
      this.ctl.update();
      this.r.render(this.scene, this.cam);
    };
    loop();
  }
  show(id: number) {
    if (this.group) { this.group.traverse((o) => { if (o instanceof THREE.Mesh && o.geometry !== this.wheel) o.geometry.dispose(); }); this.scene.remove(this.group); }
    const m = MODELS[id], s = buildVehicle(m), g = new THREE.Group();
    const add = (b: Box[], z = 0) => { const q = new THREE.Mesh(voxelGeometry(b, [], { bottom: true }), this.mat); q.position.z = z; g.add(q); return q; };
    add(s.body);
    if (s.trailer) add(s.trailer, s.hitch);
    this.part = null;
    if (s.part) { this.part = add(s.part.boxes); this.part.position.set(...s.part.pivot); this.kind = s.part.kind; }
    for (const w of s.wheels) { const q = new THREE.Mesh(this.wheel, this.mat); q.position.set(w.x, w.y, w.z + (w.t ? s.hitch : 0)); q.scale.set(w.w, w.r, w.r); g.add(q); }
    const box = new THREE.Box3().setFromObject(g), c = box.getCenter(new THREE.Vector3()), size = box.getSize(new THREE.Vector3());
    g.position.sub(c);
    this.group = g;
    this.scene.add(g);
    const d = Math.max(size.y * 3.3, size.z * 1.4);
    this.cam.position.set(d * 0.72, d * 0.34, d * 0.72);
  }
  dispose() {
    cancelAnimationFrame(this.raf);
    this.ctl.dispose();
    this.r.dispose();
  }
}
