import * as THREE from "three";
import { OrbitControls } from "three/examples/jsm/controls/OrbitControls.js";
import { mergeGeometries } from "three/examples/jsm/utils/BufferGeometryUtils.js";
import { MODELS, PASSENGER_MODELS, trafficSpec } from "./catalog";
import { baseBoxes, buildScenery, buildTerrain, type Solid } from "./city";
import { uNight, voxelGeometry, voxelMaterial, wheelGeometry } from "./geometry";
import { atFuel, atService, truckStats, type GameState, type Truck } from "./rules";
import { buildPassengerVehicle, buildVehicle, type VehicleShape } from "./vehicles";
import { Pedestrians } from "./pedestrians";
import { sfx } from "./sound";
import { type Box } from "./voxel";
import {
  BASE_D, BASE_W, BASE_X, BASE_Z, BOUND, CITIES, EDGES, HIGHWAY_Z, LANE, LOOPS, NODES, PLACED, RAIL_Z, ROAD, SEAT_COLOR, SITES, STOPS,
  guidePath, heightAt, lanePath, nearestEdge, sample, tripPath, type P2, type Path,
} from "./world";

export type Mode = "follow" | "base" | "map";
export interface Pose { x: number; z: number; h: number; v: number }
export interface RemotePlayer {
  id: string; seat: number; online: boolean; pose: Pose | null;
  state: Pick<GameState, "company" | "base" | "fleet" | "active"> & { loaded: boolean };
}
export interface Hud {
  speed: number; x: number; z: number; h: number;
  dist: number | null; // метров до цели по дороге (машина заказа)
  atStop: boolean; // машина заказа стоит в зоне погрузки/разгрузки
  loading: boolean; // идёт погрузка/разгрузка (машина стоит у точки)
  service: boolean; fuel: boolean; offroad: boolean;
}
export interface IncidentInfo { sev: number; mine: boolean; dist: number }
export interface Pick3D { model: number; owner?: string; uid?: string; x: number; z: number }
export interface Callbacks {
  onHud: (h: Hud) => void;
  onPick: (p: Pick3D | null) => void;
  onHit: () => void;
  onInteract: () => void;
  onIncident: (i: IncidentInfo) => void;
}
export interface MapDot { x: number; z: number; color: number; me?: boolean; big?: boolean }

interface Rig { model: number; body: number; trailer: number; part: number; th: number; spin: number; x: number; z: number; h: number; v: number; shift: number; steer: number; ph: number; lag: number; brake: number; ind: number; yawK: number; rollK: number; crashed: number; tripStart: number; prevV: number; prevGap: number; loading: boolean; loadEdge: boolean; avX: number; avZ: number; depT: number }
interface LampAnchor { w: number; fz: number; bz: number; tw: number; tbz: number }
interface IncVeh { rig: Rig; t?: Traffic; uid?: string; me: boolean; fault: boolean }
interface Incident { x: number; z: number; h: number; sev: number; t0: number; state: number; dispatchAt: number; onsceneAt: number; vehs: IncVeh[]; smokeT: number; unit: DpsUnit | null }
interface DpsUnit { g: THREE.Group; red: THREE.Mesh; blue: THREE.Mesh; light: THREE.PointLight; officer: THREE.Group; cones: THREE.Group; wheels: THREE.Mesh[]; mode: string; path: Path | null; s: number; v: number; x: number; z: number; h: number; parkX: number; parkZ: number; parkH: number; spin: number }
interface Owner { id: string; seat: number; rigs: Map<string, Rig>; state: RemotePlayer["state"]; pose: Pose | null; me: boolean; online: boolean; label?: THREE.Sprite; labelText?: string }
interface Traffic { model: number; loop: number; s: number; v: number; base: number; rig: Rig; parked: boolean; pitch: number; yieldAt: number; accel: number; brake: number; off: number; placed: boolean; ovt: number; ovtCd: number; crashed: number; ind: number; brakeLamp: number; yawK: number; rollK: number; sigT: number; skidAcc: number }

const V = new THREE.Vector3(), Q = new THREE.Quaternion(), S1 = new THREE.Vector3(1, 1, 1), E = new THREE.Euler(), M = new THREE.Matrix4(), M2 = new THREE.Matrix4(), M3 = new THREE.Matrix4();
const lerp = (a: number, b: number, t: number) => a + (b - a) * t;
const clamp = (v: number, a: number, b: number) => Math.max(a, Math.min(b, v));
const wrap = (a: number) => Math.atan2(Math.sin(a), Math.cos(a));
const tick = () => new Promise<void>((r) => setTimeout(r, 0));

/** Пересечение ориентированных прямоугольников (SAT): габариты машин при проверке следующей позиции */
function obbHit(ax: number, az: number, ah: number, al: number, aw: number, bx: number, bz: number, bh: number, bl: number, bw: number, pad = 0) {
  const dx = bx - ax, dz = bz - az;
  const fa = [Math.sin(ah), Math.cos(ah)], la = [Math.cos(ah), -Math.sin(ah)], fb = [Math.sin(bh), Math.cos(bh)], lb = [Math.cos(bh), -Math.sin(bh)];
  for (const [ux, uz] of [fa, la, fb, lb]) {
    const dist = Math.abs(dx * ux + dz * uz);
    const ra = (al / 2) * Math.abs(fa[0] * ux + fa[1] * uz) + (aw / 2) * Math.abs(la[0] * ux + la[1] * uz);
    const rb = (bl / 2) * Math.abs(fb[0] * ux + fb[1] * uz) + (bw / 2) * Math.abs(lb[0] * ux + lb[1] * uz);
    if (dist > ra + rb + pad) return false;
  }
  return true;
}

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
  mode: Mode = "follow";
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
  followUid: string | null = null;
  private anchors: LampAnchor[] = [];
  private lampMesh!: THREE.InstancedMesh;
  private lampN = 0;
  private beamMesh!: THREE.InstancedMesh;
  private beamN = 0;
  private nightF = 0;
  private incidents: Incident[] = [];
  private dpsPool: DpsUnit[] = [];
  private pendingInc: { uid: string; sev: number; fault: boolean }[] = [];
  private ownerSnap: { rig: Rig; x: number; z: number; h: number; len: number; w: number; loading: boolean; atStart: boolean; uid?: string; me: boolean }[] = [];
  private smokeMesh!: THREE.InstancedMesh;
  private smokeP: { life: number; max: number; x: number; y: number; z: number; vx: number; vy: number; vz: number; size: number; flame: boolean }[] = [];
  private smokeCur = 0;
  private skidMesh!: THREE.InstancedMesh;
  private skidP: { life: number; x: number; z: number; h: number }[] = [];
  private skidCur = 0;
  private screechT = 0;
  private hudT = 0;
  private fx: { t: number; load: boolean; done: () => void } | null = null;
  private fxMesh!: THREE.InstancedMesh;
  private actors: { x: number; z: number }[] = [];
  private loaders: { g: THREE.Group; forks: THREE.Group; box: THREE.Mesh; x: number; z: number; pileX: number; pileZ: number; phase: number }[] = [];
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
    this.buildLoaders();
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
      const t: Traffic = { model: p.model, loop: p.loop, s: p.s, v: 5, base: Math.min(cruise, (spec.kmh / 3.6) * 0.8), rig, parked: p.loop < 0, pitch: 0, yieldAt: -9, accel: spec.accel, brake: spec.brake, off: (((i * 37) % 11) / 10 - 0.5) * 1.4, placed: false, ovt: 0, ovtCd: 0, crashed: 0, ind: 0, brakeLamp: 0, yawK: 0, rollK: 0, sigT: 0, skidAcc: 0 };
      if (t.parked) { rig.x = p.x; rig.z = p.z; rig.h = p.h; }
      else this.rings[p.loop].push(t);
      this.traffic.push(t);
    });
    this.rings.forEach((r) => r.sort((a, b) => a.s - b.s));
    this.anchors = this.shapes.map((s) => {
      let fz = -Infinity, bz = Infinity, hw = 0;
      for (const b of s.body) { fz = Math.max(fz, b[2] + b[5] / 2); bz = Math.min(bz, b[2] - b[5] / 2); hw = Math.max(hw, Math.abs(b[0]) + b[3] / 2); }
      let tw = hw, tbz = 0;
      if (s.trailer) { tbz = Infinity; for (const b of s.trailer) { tbz = Math.min(tbz, b[2] - b[5] / 2); tw = Math.max(tw, Math.abs(b[0]) + b[3] / 2); } }
      return { w: hw * 2, fz, bz, tw: tw * 2, tbz };
    });
    this.buildFxPools();
    this.buildPolice();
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
    const rig: Rig = { model, body: this.batch.addInstance(g.body), trailer: g.trailer >= 0 ? this.batch.addInstance(g.trailer) : -1, part: g.part >= 0 ? this.batch.addInstance(g.part) : -1, th: 0, spin: 0, x: 0, z: 0, h: 0, v: 0, shift: 0, steer: 0, ph: NaN, lag: 0, brake: 0, ind: 0, yawK: 0, rollK: 0, crashed: 0, tripStart: -1, prevV: 0, prevGap: 999, loading: false, loadEdge: false, avX: 0, avZ: 0, depT: 0 };
    for (const id of [rig.body, rig.trailer, rig.part]) if (id >= 0) this.pickInfo.set(id, { model, ...info, rig });
    return rig;
  }
  private freeRig(r: Rig) {
    for (const id of [r.body, r.trailer, r.part]) if (id >= 0) { this.batch.deleteInstance(id); this.pickInfo.delete(id); }
  }

  /** Ставит машину и её детали в мир. partA - фаза подвижной детали */
  private placeRig(r: Rig, y: number, pitch: number, roll: number, partA: number, dt: number) {
    const s = this.shapes[r.model];
    if (dt > 0) { const dk = Math.max(0, 1 - dt * 2.2); r.yawK *= dk; r.rollK *= Math.max(0, 1 - dt * 3); }
    E.set(pitch, r.h + r.yawK, roll + r.rollK, "YXZ");
    M.compose(V.set(r.x, y, r.z), Q.setFromEuler(E), S1);
    this.batch.setMatrixAt(r.body, M);
    r.spin += (r.v * dt) / trafficSpec(r.model).r;
    let trailerM: THREE.Matrix4 | null = null;
    if (r.trailer >= 0) {
      const hx = r.x + Math.sin(r.h) * s.hitch, hz = r.z + Math.cos(r.h) * s.hitch;
      E.set(0, r.th + r.yawK * 0.5, roll * 0.5 + r.rollK * 0.5, "YXZ");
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
    this.emitLamps(r);
  }

  private static C_HEAD = new THREE.Color(1.9, 1.65, 1.05);
  private static C_HEAD_DAY = new THREE.Color(0.62, 0.58, 0.45);
  private static C_BRAKE = new THREE.Color(2.6, 0.16, 0.1);
  private static C_TAIL = new THREE.Color(0.5, 0.06, 0.05);
  private static C_IND = new THREE.Color(2.1, 0.95, 0.08);
  private static C_IND_OFF = new THREE.Color(0.3, 0.15, 0.02);
  private tmpCol = new THREE.Color();
  /** Фары, стоп-сигналы, поворотники и лучи света ближайших машин (инстансинг) */
  private emitLamps(r: Rig) {
    const a = this.anchors[r.model];
    if (!a || this.lampN > 2500) return;
    const c = this.camera.position, dx = r.x - c.x, dz = r.z - c.z;
    if (dx * dx + dz * dz > 340 * 340) return;
    const hh = r.h + r.yawK, sh = Math.sin(hh), ch = Math.cos(hh);
    // локальная точка (lx,lz) -> мировая; правая сторона машины = -X локально
    const put = (lx: number, y: number, lz: number, col: THREE.Color, sx: number, sy: number) => {
      if (this.lampN >= 2600) return;
      E.set(0, hh, 0); Q.setFromEuler(E);
      M.compose(V.set(r.x + lx * ch + lz * sh, y, r.z - lx * sh + lz * ch), Q, S1.set(sx, sy, 0.1));
      this.lampMesh.setMatrixAt(this.lampN, M);
      this.lampMesh.setColorAt(this.lampN, col);
      this.lampN++;
    };
    const head = this.tmpCol.copy(Engine.C_HEAD_DAY).lerp(Engine.C_HEAD, r.v > 0.3 ? this.nightF : this.nightF * 0.35);
    const brake = Engine.C_TAIL.clone().lerp(Engine.C_BRAKE, Math.min(1, r.brake));
    const blink = (this.time * 1.45 + (r.model % 7) * 0.13 + (r.body % 5) * 0.07) % 1 < 0.45;
    const indL = r.ind === 2 ? blink : r.ind === -1 ? blink : false; // -1: поворот налево (локально -X — сторона встречного потока при обгоне)
    const indR = r.ind === 2 ? blink : r.ind === 1 ? blink : false;
    const indCol = blink ? Engine.C_IND : Engine.C_IND_OFF;
    const x1 = a.w * 0.34, x2 = a.tw * 0.36;
    put(-x1, 0.92, a.fz + 0.07, head, 0.4, 0.26); put(x1, 0.92, a.fz + 0.07, head, 0.4, 0.26);
    put(-x1, 0.95, a.bz - 0.07, brake, 0.42, 0.24); put(x1, 0.95, a.bz - 0.07, brake, 0.42, 0.24);
    put(-x1 - 0.22, 0.92, a.fz + 0.05, r.ind < 0 || r.ind === 2 ? indCol : Engine.C_IND_OFF, 0.3, 0.22);
    put(x1 + 0.22, 0.92, a.fz + 0.05, r.ind > 0 || r.ind === 2 ? indCol : Engine.C_IND_OFF, 0.3, 0.22);
    put(-x1 - 0.22, 0.95, a.bz - 0.05, r.ind < 0 || r.ind === 2 ? indCol : Engine.C_IND_OFF, 0.3, 0.22);
    put(x1 + 0.22, 0.95, a.bz - 0.05, r.ind > 0 || r.ind === 2 ? indCol : Engine.C_IND_OFF, 0.3, 0.22);
    void indL; void indR;
    if (r.trailer >= 0) {
      const s2 = this.shapes[r.model];
      const hx = r.x + sh * s2.hitch, hz = r.z + ch * s2.hitch, sth = Math.sin(r.th), cth = Math.cos(r.th);
      const tput = (lx: number, col: THREE.Color, side: number) => {
        if (this.lampN >= 2600) return;
        E.set(0, r.th, 0); Q.setFromEuler(E);
        M.compose(V.set(hx + lx * cth + a.tbz * sth, 0.95, hz - lx * sth + a.tbz * cth), Q, S1.set(0.42, 0.24, 0.1));
        this.lampMesh.setMatrixAt(this.lampN, M);
        this.lampMesh.setColorAt(this.lampN, col);
        this.lampN++;
        void side;
      };
      tput(-x2, brake, -1); tput(x2, brake, 1);
    }
    // луч света фар ночью
    if (this.nightF > 0.22 && r.v > 0.3 && this.beamN < 680) {
      E.set(0, hh, 0); Q.setFromEuler(E);
      M.compose(V.set(r.x + sh * 9.5, 0.85, r.z + ch * 9.5), Q, S1.set(1, 1, 1));
      this.beamMesh.setMatrixAt(this.beamN++, M);
    }
    S1.set(1, 1, 1);
  }

  /** Пулы дыма от ДТП и следов шин */
  private buildFxPools() {
    this.lampMesh = new THREE.InstancedMesh(new THREE.BoxGeometry(1, 1, 1), new THREE.MeshBasicMaterial({ toneMapped: false }), 2600);
    this.lampMesh.frustumCulled = false;
    this.lampMesh.count = 0;
    this.scene.add(this.lampMesh);
    const cone = new THREE.CylinderGeometry(2.7, 0.35, 17, 12, 1, true);
    cone.rotateX(Math.PI / 2);
    cone.translate(0, 0, 8.5);
    this.beamMesh = new THREE.InstancedMesh(cone, new THREE.MeshBasicMaterial({ color: 0xffe9b0, transparent: true, opacity: 0.07, blending: THREE.AdditiveBlending, depthWrite: false, side: THREE.DoubleSide, fog: false, toneMapped: false }), 680);
    this.beamMesh.frustumCulled = false;
    this.beamMesh.count = 0;
    this.scene.add(this.beamMesh);
    this.smokeMesh = new THREE.InstancedMesh(voxelGeometry([[0, -0.5, 0, 1, 1, 1, 0xffffff]], [], { bottom: true }), voxelMaterial({ transparent: true, opacity: 0.5, depthWrite: false }), 260);
    this.smokeMesh.frustumCulled = false;
    this.smokeMesh.count = 260;
    for (let i = 0; i < 260; i++) { this.smokeP.push({ life: 0, max: 1, x: 0, y: -10, z: 0, vx: 0, vy: 0, vz: 0, size: 1, flame: false }); this.smokeMesh.setColorAt(i, new THREE.Color(0x555a5e)); }
    this.scene.add(this.smokeMesh);
    this.skidMesh = new THREE.InstancedMesh(new THREE.BoxGeometry(0.55, 0.04, 3.2), new THREE.MeshBasicMaterial({ color: 0x141414, transparent: true, opacity: 0.32, depthWrite: false }), 320);
    this.skidMesh.frustumCulled = false;
    this.skidMesh.count = 320;
    for (let i = 0; i < 320; i++) { this.skidP.push({ life: 0, x: 0, z: 0, h: 0 }); M.compose(V.set(0, -10, 0), Q.identity(), S1.set(0.001, 0.001, 0.001)); this.skidMesh.setMatrixAt(i, M); }
    S1.set(1, 1, 1);
    this.scene.add(this.skidMesh);
  }
  private spawnSmoke(x: number, y: number, z: number, flame: boolean) {
    const p = this.smokeP[this.smokeCur];
    this.smokeCur = (this.smokeCur + 1) % this.smokeP.length;
    p.x = x; p.y = y; p.z = z; p.flame = flame;
    p.vx = (Math.sin(this.time * 13 + this.smokeCur * 7) * 0.5); p.vz = Math.cos(this.time * 11 + this.smokeCur * 5) * 0.5;
    p.vy = flame ? 3.2 : 1.6;
    p.max = p.life = flame ? 0.7 : 2.6;
    p.size = flame ? 0.8 : 1.1;
    this.smokeMesh.setColorAt(this.smokeCur, flame ? new THREE.Color(2.2, 0.75, 0.12) : new THREE.Color(0.32, 0.33, 0.35));
  }
  private spawnSkid(x: number, z: number, h: number) {
    const p = this.skidP[this.skidCur];
    this.skidCur = (this.skidCur + 1) % this.skidP.length;
    p.life = 26; p.x = x; p.z = z; p.h = h;
  }
  private updateFxPools(dt: number) {
    for (let i = 0; i < this.smokeP.length; i++) {
      const p = this.smokeP[i];
      let sc = 0.001;
      if (p.life > 0) {
        p.life -= dt;
        p.x += p.vx * dt; p.y += p.vy * dt; p.z += p.vz * dt;
        const u = 1 - Math.max(0, p.life) / p.max;
        sc = p.size * (0.6 + u * 2.4) * Math.min(1, Math.max(0, p.life) / p.max * 2.5);
        E.set(0, this.time + i, 0); Q.setFromEuler(E);
        M.compose(V.set(p.x, p.y, p.z), Q, S1.set(sc, sc, sc));
      } else { M.compose(V.set(0, -20, 0), Q.identity(), S1.set(0.001, 0.001, 0.001)); }
      this.smokeMesh.setMatrixAt(i, M);
    }
    S1.set(1, 1, 1);
    if (this.smokeMesh.instanceColor) this.smokeMesh.instanceColor.needsUpdate = true;
    this.smokeMesh.instanceMatrix.needsUpdate = true;
    for (let i = 0; i < this.skidP.length; i++) {
      const p = this.skidP[i];
      if (p.life > 0) {
        p.life -= dt;
        E.set(0, p.h, 0); Q.setFromEuler(E);
        M.compose(V.set(p.x, 0.07, p.z), Q, S1.set(1, 1, 1));
      } else M.compose(V.set(0, -20, 0), Q.identity(), S1.set(0.001, 0.001, 0.001));
      this.skidMesh.setMatrixAt(i, M);
    }
    S1.set(1, 1, 1);
    this.skidMesh.instanceMatrix.needsUpdate = true;
  }

  /** Машины ДПС с мигалками, инспектор и конусы */
  private buildPolice() {
    for (let k = 0; k < 2; k++) this.dpsPool.push(this.makeDpsUnit());
    // стационарные посты ДПС на шоссе у каждой базы: машина с мигалками, инспектор и конусы
    const postAt = (x: number, z: number, h: number) => {
      const u = this.makeDpsUnit();
      u.mode = "post";
      u.x = x; u.z = z; u.h = h; u.parkX = x; u.parkZ = z; u.parkH = h; u.v = 0;
      u.g.visible = true; u.officer.visible = true; u.cones.visible = true;
      u.g.position.set(x, 0.05, z); u.g.rotation.y = h;
      const fx = Math.sin(h), fz = Math.cos(h), rx = Math.cos(h), rz = -Math.sin(h);
      u.officer.position.set(x + rx * 2.2 + fx * 1.2, 0, z + rz * 2.2 + fz * 1.2);
      u.officer.rotation.y = h + Math.PI;
      const offs: [number, number][] = [[-8, 0], [-4, 3.2], [5, 2.6]];
      u.cones.children.forEach((cm2, ci) => cm2.position.set(x + fx * offs[ci][0] + rx * offs[ci][1], 0, z + fz * offs[ci][0] + rz * offs[ci][1]));
      this.dpsPool.push(u);
    };
    BASE_X.forEach((bx, i) => postAt(bx + (i % 2 ? 58 : -58), HIGHWAY_Z - 10, i % 2 ? -Math.PI / 2 : Math.PI / 2));
  }

  private makeDpsUnit(): DpsUnit {
    const g = new THREE.Group();
    const body: Box[] = [
      [0, 0.55, 0, 1.85, 0.75, 4.5, 0xf2f2ee], [0, 0.95, 1.7, 1.8, 0.35, 1.1, 0xf2f2ee],
      [0, 1.28, -0.1, 1.72, 0.52, 2.0, 0x35525f], [0, 1.62, -0.1, 1.66, 0.16, 1.9, 0xf2f2ee],
      [-0.94, 0.62, 0, 0.06, 0.3, 4.4, 0x2456c8], [0.94, 0.62, 0, 0.06, 0.3, 4.4, 0x2456c8],
      [0, 0.7, 2.26, 1.85, 0.3, 0.06, 0x2456c8], [0, 0.7, -2.26, 1.85, 0.3, 0.06, 0x2456c8],
      [0, 1.78, -0.1, 1.3, 0.12, 0.5, 0x23272a],
      [-0.62, 0.72, 2.26, 0.42, 0.24, 0.06, 0xfff0c2, 1], [0.62, 0.72, 2.26, 0.42, 0.24, 0.06, 0xfff0c2, 1],
      [-0.62, 0.75, -2.26, 0.42, 0.22, 0.06, 0xc8302a, 0.7], [0.62, 0.75, -2.26, 0.42, 0.22, 0.06, 0xc8302a, 0.7],
      [0, 0.28, 2.28, 1.9, 0.22, 0.1, 0x23272a], [0, 0.28, -2.28, 1.9, 0.22, 0.1, 0x23272a],
      [0, 0.62, 2.3, 0.5, 0.16, 0.04, 0xf3f3ee],
    ];
    const bm = new THREE.Mesh(voxelGeometry(body, [], { bottom: true }), this.mat);
    bm.castShadow = bm.receiveShadow = true;
    g.add(bm);
    const wheels: THREE.Mesh[] = [];
    const wgeo = new THREE.CylinderGeometry(0.34, 0.34, 0.24, 10);
    wgeo.rotateZ(Math.PI / 2);
    const wmat = new THREE.MeshLambertMaterial({ color: 0x23272a });
    for (const [wx, wz] of [[-0.85, 1.45], [0.85, 1.45], [-0.85, -1.45], [0.85, -1.45]] as [number, number][]) {
      const w = new THREE.Mesh(wgeo, wmat);
      w.position.set(wx, 0.34, wz);
      w.castShadow = true;
      g.add(w); wheels.push(w);
    }
    const mkLamp = (color: number, x: number) => {
      const m = new THREE.Mesh(new THREE.BoxGeometry(0.62, 0.24, 0.44), new THREE.MeshBasicMaterial({ color, toneMapped: false }));
      m.position.set(x, 1.95, -0.1);
      g.add(m);
      return m;
    };
    const red = mkLamp(0xff2222, -0.34), blue = mkLamp(0x2244ff, 0.34);
    const light = new THREE.PointLight(0xff3344, 0, 70, 1.8);
    light.position.set(0, 2.6, 0);
    g.add(light);
    // инспектор в светоотражающем жилете
    const officer = new THREE.Group();
    const ob: Box[] = [
      [-0.11, 0.45, 0, 0.18, 0.9, 0.24, 0x1f2a44], [0.11, 0.45, 0, 0.18, 0.9, 0.24, 0x1f2a44],
      [0, 1.18, 0, 0.54, 0.62, 0.32, 0xd8e021], [0, 1.22, 0.18, 0.5, 0.1, 0.04, 0xd8dde2],
      [-0.36, 1.12, 0, 0.14, 0.58, 0.2, 0xc8cf1e], [0.36, 1.12, 0, 0.14, 0.58, 0.2, 0xc8cf1e],
      [0, 1.7, 0, 0.34, 0.36, 0.34, 0xe8b48c], [0, 1.93, 0, 0.4, 0.13, 0.4, 0x2456c8], [0, 1.88, 0.24, 0.36, 0.05, 0.18, 0x2456c8],
      [0, 1.45, 0.2, 0.2, 0.12, 0.06, 0x23272a],
    ];
    const om = new THREE.Mesh(voxelGeometry(ob, [], { bottom: true }), this.mat);
    om.castShadow = true;
    officer.add(om);
    officer.visible = false;
    this.scene.add(officer);
    const cones = new THREE.Group();
    const coneB: Box[] = [[0, 0.25, 0, 0.34, 0.5, 0.34, 0xe2641e], [0, 0.12, 0, 0.5, 0.1, 0.5, 0xe2641e], [0, 0.38, 0, 0.36, 0.1, 0.36, 0xf2f2ee]];
    for (let i = 0; i < 3; i++) { const cm2 = new THREE.Mesh(voxelGeometry(coneB, [], { bottom: true }), this.mat); cm2.castShadow = true; cones.add(cm2); }
    cones.visible = false;
    this.scene.add(cones);
    g.visible = false;
    this.scene.add(g);
    return { g, red, blue, light, officer, cones, wheels, mode: "idle", path: null, s: 0, v: 0, x: 0, z: 0, h: 0, parkX: 0, parkZ: 0, parkH: 0, spin: 0 };
  }

  private sevOf(closing: number) { return closing > 15 ? 4 : closing > 10 ? 3 : closing > 6.5 ? 2 : 1; }

  /** Регистрация ДТП: дым, звук по расстоянию, событие для штрафов, выезд ДПС */
  private registerCrash(vehs: IncVeh[], x: number, z: number, h: number, sev: number) {
    for (const v of vehs) if (v.me && v.uid) this.pendingInc.push({ uid: v.uid, sev, fault: v.fault });
    const dc = Math.hypot(x - this.camera.position.x, z - this.camera.position.z);
    if (dc < 260) sfx.crash((1 - dc / 260) * (0.5 + sev * 0.16));
    this.cb.onIncident({ sev, mine: vehs.some((v) => v.me), dist: dc });
    for (const v of vehs) if (v.rig.crashed > 0) {
      const fx = v.rig.x + Math.sin(v.rig.h) * 2, fz = v.rig.z + Math.cos(v.rig.h) * 2;
      for (let i = 0; i < 5; i++) this.spawnSmoke(fx, 1.2, fz, sev >= 3);
    }
    const near = this.incidents.find((i) => Math.hypot(i.x - x, i.z - z) < 20);
    if (near) { near.vehs.push(...vehs); near.sev = Math.max(near.sev, sev); return; }
    if (this.incidents.length >= 3) return;
    this.incidents.push({ x, z, h, sev, t0: this.time, state: 0, dispatchAt: this.time + 4 + sev * 1.5 + ((Math.abs(x * 13 + z * 7) | 0) % 5), onsceneAt: 0, vehs: [...vehs], smokeT: 0, unit: null });
  }

  /** Столкновение двух машин трафика */
  private crashPair(a: Traffic, b: Traffic, sev: number) {
    const dur = 20 + sev * 9 + ((a.model * 3 + b.model) % 9);
    for (const [t, sgn] of [[a, 1], [b, -1]] as [Traffic, number][]) {
      t.crashed = dur; t.v = 0; t.ovt = 0;
      t.yawK = sgn * (0.14 + sev * 0.11); t.rollK = (0.03 + sev * 0.018) * sgn;
      t.rig.yawK = t.yawK; t.rig.rollK = t.rollK; t.rig.crashed = dur; t.rig.ind = 2; t.rig.brake = 1;
    }
    const A = a.rig, B = b.rig;
    this.registerCrash([
      { rig: A, t: a, me: false, fault: false }, { rig: B, t: b, me: false, fault: false },
    ], (A.x + B.x) / 2, (A.z + B.z) / 2, Math.atan2(Math.sin(A.h) + Math.sin(B.h), Math.cos(A.h) + Math.cos(B.h)), sev);
  }

  /** Столкновение машины компании: виновник — тот, кто сзади (догнал) */
  private ownerCrash(self: Rig, selfUid: string | undefined, selfMe: boolean, other: { rig: Rig; t?: Traffic; uid?: string; me: boolean }, speed: number) {
    const sev = this.sevOf(speed * 1.4);
    const dur = 18 + sev * 9;
    const sgn = (self.model % 2 ? 1 : -1);
    self.crashed = dur; self.yawK = sgn * (0.12 + sev * 0.1); self.rollK = 0.035 + sev * 0.02; self.ind = 2; self.brake = 1;
    const vehs: IncVeh[] = [{ rig: self, uid: selfUid, me: selfMe, fault: true }];
    if (other.t) {
      other.t.crashed = dur; other.t.v = 0; other.t.yawK = -self.yawK; other.t.rollK = -self.rollK;
      other.rig.yawK = other.t.yawK; other.rig.rollK = other.t.rollK; other.rig.crashed = dur; other.rig.ind = 2;
      vehs.push({ rig: other.rig, t: other.t, me: false, fault: false });
    } else {
      other.rig.crashed = dur; other.rig.yawK = -self.yawK; other.rig.rollK = -self.rollK; other.rig.ind = 2;
      vehs.push({ rig: other.rig, uid: other.uid, me: other.me, fault: false });
    }
    const mx = (self.x + other.rig.x) / 2, mz = (self.z + other.rig.z) / 2;
    this.registerCrash(vehs, mx, mz, self.h, sev);
  }

  /** ДПС: выезд, мигалки, инспектор, конусы; потом уезд и возобновление движения */
  private updateIncidents(dt: number) {
    // дым/пламя из разбитых машин
    for (const inc of this.incidents) {
      inc.smokeT -= dt;
      if (inc.smokeT <= 0 && inc.state < 3) {
        inc.smokeT = inc.sev >= 3 && this.time - inc.t0 < 12 ? 0.09 : 0.22;
        for (const v of inc.vehs) {
          if (v.rig.crashed <= 0) continue;
          const sp = trafficSpec(v.rig.model);
          const fx = v.rig.x + Math.sin(v.rig.h) * sp.len * 0.28, fz = v.rig.z + Math.cos(v.rig.h) * sp.len * 0.28;
          this.spawnSmoke(fx, 1.1, fz, inc.sev >= 3 && this.time - inc.t0 < 12);
        }
      }
    }
    for (let i = this.incidents.length - 1; i >= 0; i--) {
      const inc = this.incidents[i];
      if (inc.state === 0 && this.time >= inc.dispatchAt) {
        const u = this.dpsPool.find((q) => q.mode === "idle");
        if (!u) continue;
        const bh = inc.h, bx = -Math.sin(bh), bz = -Math.cos(bh);
        const sx = inc.x + bx * 115, sz = inc.z + bz * 115;
        const ep = nearestEdge(inc.x, inc.z).p;
        u.path = lanePath([[sx, sz], ep, [inc.x + bx * 10, inc.z + bz * 10]], false);
        u.parkX = inc.x + bx * 10; u.parkZ = inc.z + bz * 10; u.parkH = bh;
        u.s = 0; u.v = 6; u.mode = "arrive";
        u.x = sx; u.z = sz; u.h = bh;
        u.g.visible = true;
        u.officer.visible = false; u.cones.visible = false;
        inc.unit = u; inc.state = 1;
      } else if (inc.state === 1 && inc.unit) {
        const u = inc.unit, path = u.path!;
        const left = path.len - u.s;
        u.v += Math.min(10 * dt, (Math.min(26, 3 + left * 0.4) - u.v));
        if (u.v < 0) u.v = 0;
        u.s += u.v * dt;
        u.spin += (u.v * dt) / 0.34;
        const p = sample(path, u.s), p2 = sample(path, Math.min(path.len, u.s + 2)), p0 = sample(path, Math.max(0, u.s - 2));
        u.x = p[0]; u.z = p[1];
        if (Math.abs(p2[0] - p0[0]) + Math.abs(p2[1] - p0[1]) > 0.01) u.h = Math.atan2(p2[0] - p0[0], p2[1] - p0[1]);
        if (u.s >= path.len - 1.2) {
          u.x = u.parkX; u.z = u.parkZ; u.h = u.parkH; u.v = 0;
          inc.state = 2; inc.onsceneAt = this.time;
          const rh = inc.h, rx = Math.cos(rh), rz = -Math.sin(rh);
          u.officer.position.set(inc.x + rx * 3.2, 0, inc.z + rz * 3.2);
          u.officer.rotation.y = rh + Math.PI;
          u.officer.visible = true;
          u.cones.children.forEach((cm2, ci) => {
            const fx = Math.sin(rh), fz = Math.cos(rh), offs: [number, number][] = [[7, 0], [3, 3.4], [-6, 2.4]];
            cm2.position.set(inc.x + fx * offs[ci][0] + rx * offs[ci][1], 0, inc.z + fz * offs[ci][0] + rz * offs[ci][1]);
          });
          u.cones.visible = true;
        }
        u.g.position.set(u.x, 0.05, u.z);
        u.g.rotation.y = u.h;
        for (const w of u.wheels) w.rotation.x = u.spin;
      } else if (inc.state === 2 && inc.unit) {
        if (this.time - inc.onsceneAt > 16 + inc.sev * 7) {
          inc.state = 3;
          const u = inc.unit;
          u.mode = "leave"; u.v = 4;
          u.officer.visible = false; u.cones.visible = false;
          for (const v of inc.vehs) { if (v.t) v.t.crashed = Math.max(0, Math.min(v.t.crashed, 4)); }
          inc.unit = null;
          // машина ДПС доезжает и прячется через служебный таймер ниже
          this.retireDps.push({ u, until: this.time + 14 });
        }
      }
      if (inc.state === 3) this.incidents.splice(i, 1);
    }
    // уезжающие машины ДПС
    for (let i = this.retireDps.length - 1; i >= 0; i--) {
      const r = this.retireDps[i], u = r.u;
      u.v = Math.min(20, u.v + 6 * dt);
      u.x += Math.sin(u.h) * u.v * dt; u.z += Math.cos(u.h) * u.v * dt;
      u.spin += (u.v * dt) / 0.34;
      u.g.position.set(u.x, 0.05, u.z);
      u.g.rotation.y = u.h;
      for (const w of u.wheels) w.rotation.x = u.spin;
      if (this.time >= r.until || Math.abs(u.x) > BOUND || Math.abs(u.z) > BOUND) {
        u.g.visible = false; u.mode = "idle"; u.light.intensity = 0;
        this.retireDps.splice(i, 1);
      }
    }
    // мигалки и сирена по ближайшей активной машине ДПС
    let sirenL = 0;
    for (const u of this.dpsPool) {
      const on = u.mode === "arrive" || u.mode === "park" || u.mode === "leave" || u.mode === "post";
      if (!on) { u.light.intensity = 0; continue; }
      const phase = (this.time * 2.4) % 1 < 0.5;
      (u.red.material as THREE.MeshBasicMaterial).color.setRGB(phase ? 3.2 : 0.3, phase ? 0.25 : 0.06, phase ? 0.2 : 0.1);
      (u.blue.material as THREE.MeshBasicMaterial).color.setRGB(phase ? 0.15 : 0.3, phase ? 0.3 : 0.35, phase ? 0.7 : 3.0);
      u.light.color.setHex(phase ? 0xff3344 : 0x3355ff);
      u.light.intensity = 130;
      const d = Math.hypot(u.x - this.camera.position.x, u.z - this.camera.position.z);
      if (u.mode !== "post") sirenL = Math.max(sirenL, Math.max(0, 1 - d / 230));
      u.mode = u.mode === "arrive" && u.v < 0.1 ? "park" : u.mode;
    }
    sfx.siren(sirenL);
  }
  private retireDps: { u: DpsUnit; until: number }[] = [];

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
    const first = !this.me, moved = this.me && this.me.seat !== s.seat;
    const jobChanged = !!s.job && this.me?.job?.uid !== s.job.uid;
    this.me = s;
    this.updateOwner({ id, seat: s.seat, online: true, pose: null, state: { company: s.company, base: s.base, fleet: s.fleet, active: s.active, loaded: s.job?.stage === "deliver" } }, true);
    if (s.job && !this.followUid) this.followUid = s.job.uid;
    if (moved) this.followUid = s.job?.uid ?? s.active;
    if (first && pose && Math.abs(pose.x) + Math.abs(pose.z) > 0) { this.drive.x = pose.x; this.drive.z = pose.z; this.drive.h = this.drive.th = pose.h; }
    if (first || moved) this.snapFollow();
    else if (jobChanged && this.mode === "follow" && !this.followUid) this.snapFollow();
  }
  private snapFollow() {
    if (this.mode !== "follow") return;
    const r = this.followRig();
    const b = STOPS["b" + (this.me?.seat ?? 0)];
    const x = r && (r.x || r.z) ? r.x : b.x, z = r && (r.x || r.z) ? r.z : b.z - 4, h = r ? r.h : 0;
    this.controls.target.set(x, 2, z);
    this.camera.position.set(x - Math.sin(h + 0.35) * 25, 12, z - Math.cos(h + 0.35) * 25);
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
    this.controls.enablePan = m !== "follow";
    this.controls.autoRotate = m === "base";
    this.controls.autoRotateSpeed = 0.35;
    const seat = this.me?.seat ?? 0;
    const tt = new THREE.Vector3(), to = new THREE.Vector3();
    if (m === "base") { tt.set(BASE_X[seat], 3, BASE_Z); to.set(BASE_X[seat] + 42, 46, BASE_Z + 74); }
    else if (m === "map") { tt.set(0, 0, -20); const k = this.camera.aspect < 1 ? 1.6 : 1; to.set(0, 820 * k, 560 * k); }
    else {
      const r = this.followRig();
      const b = STOPS["b" + seat];
      const x = r && (r.x || r.z) ? r.x : b.x, z = r && (r.x || r.z) ? r.z : b.z - 4, h = r ? r.h : 0;
      tt.set(x, 2, z); to.set(x - Math.sin(h + 0.5) * 26, 12.5, z - Math.cos(h + 0.5) * 26);
    }
    this.tween = { t: 0, from: this.camera.position.clone(), ft: this.controls.target.clone(), to, tt };
  }
  private meOwner() { return [...this.owners.values()].find((q) => q.me) ?? null; }
  /** Машина под наблюдением: выбранная следящая, иначе машина заказа, иначе активная */
  followRig(): Rig | null {
    const o = this.meOwner();
    if (!o || !this.me) return null;
    const uid = this.followUid ?? this.me.job?.uid ?? this.me.active;
    return o.rigs.get(uid) ?? o.rigs.get(this.me.active) ?? null;
  }
  /** Включить следящую камеру за машиной */
  followTruck(uid: string) {
    this.followUid = uid;
    this.setMode("follow");
  }
  /** Машина вашего текущего заказа (ведёт бот) */
  jobRig(): Rig | null {
    if (!this.me?.job) return null;
    return this.meOwner()?.rigs.get(this.me.job.uid) ?? null;
  }
  /** Задержка рейса бота из-за пробок/ДТП, мс — уходит на сервер для честного расчёта сроков */
  jobLagMs() { const r = this.jobRig(); return r ? Math.round(r.lag * 1000) : 0; }
  /** События ДТП с моими машинами для сервера (штрафы/повреждения) */
  takeIncidents() { const out = this.pendingInc; this.pendingInc = []; return out; }
  /** Поза наблюдаемой машины для синка/мини-карты */
  followPose() { const r = this.followRig(); return r ? { x: r.x, z: r.z, h: r.h, v: r.v } : { x: this.drive.x, z: this.drive.z, h: this.drive.h, v: 0 }; }
  /** Показать точку на карте */
  focus(x: number, z: number, d = 60) {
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
      const act = t.uid === o.state.active, job = o.me && this.me?.job?.uid === t.uid;
      if (act || t.trip || job) out.push({ x: r.x, z: r.z, color: SEAT_COLOR[o.seat], big: act || job, me: (act || job) && o.me });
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
    this.lampN = 0;
    this.beamN = 0;
    this.actors.length = 0;
    this.updateOwners(dt);
    this.updateTraffic(dt);
    this.updateIncidents(dt);
    this.updateFxPools(dt);
    this.peds?.update(dt, this.camera.position.x, this.camera.position.z);
    this.wheelMesh.count = this.wheelN;
    this.wheelMesh.instanceMatrix.needsUpdate = true;
    this.lampMesh.count = this.lampN;
    this.lampMesh.instanceMatrix.needsUpdate = true;
    if (this.lampMesh.instanceColor) this.lampMesh.instanceColor.needsUpdate = true;
    this.beamMesh.count = this.beamN;
    this.beamMesh.instanceMatrix.needsUpdate = true;
    (this.beamMesh.material as THREE.MeshBasicMaterial).opacity = 0.09 * this.nightF;
    for (const f of this.movers) f(this.time, dt);
    this.updateGuide(dt);
    this.updateFx(dt);
    this.updateLoaders(dt);
    this.updateCamera(dt);
    this.updateLight();
    // поза наблюдаемой машины: общий снимок для HUD, мини-карты и автосейва
    const fr = this.followRig();
    if (fr) Object.assign(this.drive, { x: fr.x, z: fr.z, h: fr.h, th: fr.th, v: fr.v, steer: fr.steer });
    // звук: двигатель наблюдаемой машины, клаксон (B)
    const drv = this.mode === "follow" && !!fr && !this.fx;
    sfx.horn(drv && this.keys.has("KeyB"));
    if ((this.hudT -= dt) <= 0) { this.hudT = 0.12; this.emitHud(); }
  }

  private offroad = false;

  /** Точка внутри твёрдого объёма (здания/заборы/цистерны) с запасом r */
  private solidHit(x: number, z: number, r: number) {
    const ci = Math.floor(x / 32), cj = Math.floor(z / 32);
    for (let i = ci - 1; i <= ci + 1; i++) for (let j = cj - 1; j <= cj + 1; j++) {
      const arr = this.solids.get(i + "," + j);
      if (!arr) continue;
      for (const s of arr) if (x > s.x0 - r && x < s.x1 + r && z > s.z0 - r && z < s.z1 + r) return true;
    }
    return false;
  }
  /** Габариты машины (центр, углы, середины сторон) пересекаются со зданиями */
  private rigSolid(x: number, z: number, h: number, len: number, w: number) {
    const fx = Math.sin(h), fz = Math.cos(h), hl = len / 2, hw = w / 2;
    const pts = [[x, z], [x + fx * hl + fz * hw, z + fz * hl - fx * hw], [x + fx * hl - fz * hw, z + fz * hl + fx * hw], [x - fx * hl + fz * hw, z - fz * hl - fx * hw], [x - fx * hl - fz * hw, z - fz * hl + fx * hw], [x + fx * hl, z + fz * hl], [x - fx * hl, z - fz * hl], [x + fz * hw, z - fx * hw], [x - fz * hw, z + fx * hw]];
    for (const [px, pz] of pts) if (this.solidHit(px, pz, 0.12)) return true;
    return false;
  }

  /** Погрузчики у каждой точки погрузки/базы: ездят между штабелем груза и задней частью фуры, пока идёт погрузка/разгрузка */
  private buildLoaders() {
    const colored = (list: [number, number, number, number, number, number, number][]) => {
      const geos = list.map(([x, y, z, w, h, d, c]) => {
        const g = new THREE.BoxGeometry(w, h, d);
        g.translate(x, y, z);
        const col = new THREE.Color(c), n = g.attributes.position.count, arr = new Float32Array(n * 3);
        for (let i = 0; i < n; i++) { arr[i * 3] = col.r; arr[i * 3 + 1] = col.g; arr[i * 3 + 2] = col.b; }
        g.setAttribute("color", new THREE.BufferAttribute(arr, 3));
        return g;
      });
      return mergeGeometries(geos)!;
    };
    const mat = new THREE.MeshLambertMaterial({ vertexColors: true });
    const bodyGeo = colored([
      [0, 0.65, -0.2, 1.5, 0.9, 2.7, 0xe5a823],
      [0, 1.45, -0.95, 1.4, 0.7, 0.7, 0x2f3336],
      [-0.62, 1.5, 1.25, 0.14, 2.9, 0.14, 0x2f3336], [0.62, 1.5, 1.25, 0.14, 2.9, 0.14, 0x2f3336],
      [0, 2.95, 1.25, 1.4, 0.14, 0.14, 0x2f3336],
      [-0.55, 1.6, -1.15, 0.1, 1.1, 0.1, 0x2f3336], [0.55, 1.6, -1.15, 0.1, 1.1, 0.1, 0x2f3336], [0, 2.15, -1.15, 1.2, 0.1, 0.1, 0x2f3336],
      [-0.72, 0.32, 0.85, 0.22, 0.64, 0.64, 0x1d1f20], [0.72, 0.32, 0.85, 0.22, 0.64, 0.64, 0x1d1f20],
      [-0.72, 0.24, -0.95, 0.22, 0.48, 0.48, 0x1d1f20], [0.72, 0.24, -0.95, 0.22, 0.48, 0.48, 0x1d1f20],
    ]);
    const forkGeo = colored([
      [-0.4, 0.04, 0.55, 0.12, 0.08, 1.3, 0x8f9698], [0.4, 0.04, 0.55, 0.12, 0.08, 1.3, 0x8f9698],
      [0, 0.55, -0.05, 1.1, 1.1, 0.1, 0x8f9698],
    ]);
    const crateGeo = colored([[0, 0.45, 0.15, 1.05, 0.9, 1.0, 0xb98a50]]);
    let idx = 0;
    for (const [id, st] of Object.entries(STOPS)) {
      if (id[0] !== "s" && id[0] !== "b") continue;
      const g = new THREE.Group();
      const body = new THREE.Mesh(bodyGeo, mat); body.castShadow = true; g.add(body);
      const forks = new THREE.Group(); forks.position.set(0, 0.12, 1.35);
      const fm = new THREE.Mesh(forkGeo, mat); fm.castShadow = true; forks.add(fm);
      const box = new THREE.Mesh(crateGeo, mat); box.castShadow = true; forks.add(box);
      g.add(forks);
      const pileX = st.x + 7, pileZ = st.z - 5;
      g.position.set(pileX, 0, pileZ);
      this.scene.add(g);
      this.loaders.push({ g, forks, box, x: st.x, z: st.z, pileX, pileZ, phase: idx++ * 1.37 });
    }
  }

  private updateLoaders(_dt: number) {
    const cam = this.camera.position;
    for (const L of this.loaders) {
      const dc = Math.hypot(cam.x - L.x, cam.z - L.z);
      let rig: (typeof this.ownerSnap)[number] | undefined, best = 400;
      if (dc < 520) for (const q of this.ownerSnap) {
        if (!q.loading) continue;
        const d = Math.hypot(q.x - L.x, q.z - L.z);
        if (d < best) { best = d; rig = q; }
      }
      if (!rig) { L.g.position.set(L.pileX, 0, L.pileZ); L.g.rotation.y = 0; L.forks.position.y = 0.12; L.box.visible = true; continue; }
      const B = MODELS[rig.rig.model].body;
      const bh = B.trailer ? rig.rig.th : rig.h;
      const back = (B.trailer ? B.trailer : B.l * 0.5) + 2.2;
      const bx = rig.x - Math.sin(bh) * back, bz = rig.z - Math.cos(bh) * back;
      const load = rig.atStart;
      const p0x = load ? L.pileX : bx, p0z = load ? L.pileZ : bz;
      const p1x = load ? bx : L.pileX, p1z = load ? bz : L.pileZ;
      const T = 7, ph = ((this.time + L.phase) % T) / T;
      const ss = (t: number) => t * t * (3 - 2 * t);
      let x = p0x, z = p0z, lift = 0.12, carry = true, dirx = p1x - p0x, dirz = p1z - p0z;
      if (ph < 0.4) { const k = ss(ph / 0.4); x = lerp(p0x, p1x, k); z = lerp(p0z, p1z, k); lift = 0.5; }
      else if (ph < 0.52) { x = p1x; z = p1z; const k = (ph - 0.4) / 0.12; lift = lerp(0.5, 1.7, k); carry = k < 0.7; dirx = Math.sin(rig.h); dirz = Math.cos(rig.h); }
      else if (ph < 0.92) { const k = ss((ph - 0.52) / 0.4); x = lerp(p1x, p0x, k); z = lerp(p1z, p0z, k); lift = 0.12; carry = false; dirx = p0x - p1x; dirz = p0z - p1z; }
      else { x = p0x; z = p0z; const k = (ph - 0.92) / 0.08; lift = lerp(0.12, 0.5, k); carry = k > 0.3; dirx = p1x - p0x; dirz = p1z - p0z; }
      L.g.position.set(x, 0, z);
      if (Math.hypot(dirx, dirz) > 0.05) L.g.rotation.y = Math.atan2(dirx, dirz);
      L.forks.position.y = lift;
      L.box.visible = carry;
    }
  }

  private updateOwners(dt: number) {
    const now = this.now();
    const snap: { rig: Rig; x: number; z: number; h: number; len: number; w: number; loading: boolean; atStart: boolean; uid?: string; me: boolean }[] = [];
    for (const o of this.owners.values()) {
      let slot = 0;
      const b = STOPS["b" + o.seat];
      for (const t of o.state.fleet) {
        const r = o.rigs.get(t.uid)!, B = MODELS[t.model].body, L = B.l;
        let pitch = 0, roll = 0, part = 0, y = 0.05, atStart = true;
        this.batch.setVisibleAt(r.body, true);
        if (t.trip) {
          // рейс бота: позиция по времени сервера, одинаковая у всех игроков
          const tr = t.trip, path = tripPath(tr.from, tr.to);
          if (tr.start !== r.tripStart) { r.tripStart = tr.start; r.lag = 0; r.prevGap = 999; r.prevV = 0; r.avX = 0; r.avZ = 0; r.depT = this.time; }
          const u = clamp((now - tr.start - r.lag * 1000) / tr.dur, 0, 1);
          atStart = u < 0.5;
          const e = 0.04, w = u < e ? (u * u) / (2 * e) : u > 1 - e ? 1 - e - ((1 - u) * (1 - u)) / (2 * e) : u - e / 2;
          const s = (w / (1 - e)) * path.len;
          const A = sample(path, s + L * 0.33), C = sample(path, s - L * 0.33);
          const h = Math.atan2(A[0] - C[0], A[1] - C[1]);
          if (s + L * 0.33 < path.len) r.h = Math.hypot(A[0] - C[0], A[1] - C[1]) > 0.5 ? h : r.h;
          const fx = Math.sin(r.h), fz = Math.cos(r.h);
          // препятствие впереди: трафик, машины компаний (снимок прошлого кадра), ДПС
          // умный водитель: дистанция по скорости, безопасная полоса обгона, уступка на перекрёстках,
          // жёсткий запрет наезда по габаритам (SAT) и на здания (solids) — иначе полный стоп через лаг
          let gapMin = 999, minLa = 0, obsT: Traffic | undefined, obsRig: Rig | undefined, obsUid: string | undefined, obsMe = false;
          let crossRate = 1;
          const consider = (x: number, z: number, hh: number, len: number, ow: number) => {
            const dx = x - r.x, dz = z - r.z;
            if (Math.cos(hh - r.h) < 0.55) return;
            const lo = dx * fx + dz * fz, la = -dx * fz + dz * fx - r.shift;
            if (Math.abs(la) > B.w / 2 + ow / 2 + 0.5) return;
            const g = lo - (L * 0.5 + len * 0.5);
            if (g < gapMin) { gapMin = g; minLa = la; }
          };
          const crossCheck = (x: number, z: number, hh: number) => {
            if (Math.abs(Math.cos(hh - r.h)) > 0.5) return;
            const dx = x - r.x, dz = z - r.z, lo = dx * fx + dz * fz, la = -dx * fz + dz * fx;
            if (lo > 3 && lo < 30 && Math.abs(la) < 7 && Math.abs(la) < lo) crossRate = Math.min(crossRate, 0.12);
          };
          for (const a of this.traffic) {
            const dx = a.rig.x - r.x, dz = a.rig.z - r.z;
            if (dx * dx + dz * dz > 2500) continue;
            const sp = trafficSpec(a.model);
            const g0 = gapMin; consider(a.rig.x, a.rig.z, a.rig.h, sp.len, sp.w);
            if (gapMin < g0) { obsT = a; obsRig = a.rig; obsUid = undefined; obsMe = false; }
            crossCheck(a.rig.x, a.rig.z, a.rig.h);
          }
          for (const q of this.ownerSnap) {
            if (q.rig === r) continue;
            const dx = q.x - r.x, dz = q.z - r.z;
            if (dx * dx + dz * dz > 2500) continue;
            const g0 = gapMin; consider(q.x, q.z, q.h, q.len, q.w);
            if (gapMin < g0) { obsT = undefined; obsRig = q.rig; obsUid = q.uid; obsMe = q.me; }
            crossCheck(q.x, q.z, q.h);
          }
          for (const du of this.dpsPool) {
            if (du.mode === "idle") continue;
            const dx = du.x - r.x, dz = du.z - r.z;
            if (dx * dx + dz * dz > 2500) continue;
            consider(du.x, du.z, du.h, 4.6, 1.9);
          }
          // объезд: смещаемся только если впереди попутная машина и полоса свободна (нет встречных)
          let want = 0;
          if (gapMin > 2.5 && gapMin < L * 0.5 + 12 && Math.abs(minLa) < B.w / 2 + 1.6) want = 2.1;
          if (want > 0) {
            const chk = (x: number, z: number, hh: number, ow: number) => {
              const dx = x - r.x, dz = z - r.z, lo = dx * fx + dz * fz, la = -dx * fz + dz * fx - r.shift;
              if (lo < -6 || lo > 36) return true;
              if (Math.abs(la - want) < B.w / 2 + ow / 2 + 0.4) return false;
              if (Math.cos(hh - r.h) < -0.5 && lo > 0 && lo < 58 && Math.abs(la - want) < B.w / 2 + ow / 2 + 1.6) return false;
              return true;
            };
            let free = true;
            for (const a of this.traffic) { if (a.parked) continue; const dx = a.rig.x - r.x, dz = a.rig.z - r.z; if (dx * dx + dz * dz > 3600) continue; if (!chk(a.rig.x, a.rig.z, a.rig.h, trafficSpec(a.model).w)) { free = false; break; } }
            if (free) for (const q of this.ownerSnap) { if (q.rig === r) continue; const dx = q.x - r.x, dz = q.z - r.z; if (dx * dx + dz * dz > 3600) continue; if (!chk(q.x, q.z, q.h, q.w)) { free = false; break; } }
            if (!free) want = 0;
          }
          if (r.crashed > 0) r.crashed -= dt;
          const prevV = r.prevV;
          // скорость продвижения по маршруту: плавное торможение по дистанции и уступка на перекрёстке
          let rate = crossRate;
          if (gapMin < 999) { const dg = 2.2 + prevV * 0.5; if (gapMin < dg) rate = Math.min(rate, clamp((gapMin - 0.7) / Math.max(dg - 0.7, 0.4), 0, 1)); }
          if (r.crashed <= 0 && gapMin < 1.1 && r.prevGap >= 1.1 && prevV > 6.5 && obsRig) {
            this.ownerCrash(r, t.uid, o.me, { rig: obsRig, t: obsT, uid: obsUid, me: obsMe }, prevV);
            r.brake = 1;
          }
          r.shift = lerp(r.shift, want, Math.min(1, dt * 1.6));
          r.ind = r.crashed > 0 ? 2 : want - r.shift > 0.3 ? 1 : want - r.shift < -0.3 ? -1 : 0;
          const nx = (A[0] + C[0]) / 2 + fz * r.shift, nz = (A[1] + C[1]) / 2 - fx * r.shift;
          // жёсткая проверка: следующая позиция не должна быть внутри зданий или других машин
          const fullLen = L + (B.trailer ?? 0);
          const pad = u < 0.04 || u > 0.96 || this.time - r.depT < 2.5 ? -0.9 : 0.05;
          const tryPos = (ox: number, oz: number) => {
            const px = nx + ox, pz = nz + oz;
            if (this.rigSolid(px, pz, r.h, fullLen, B.w)) return false;
            for (const a of this.traffic) {
              const dx = a.rig.x - px, dz = a.rig.z - pz;
              if (dx * dx + dz * dz > 2500) continue;
              const sp = trafficSpec(a.model);
              if (obbHit(px, pz, r.h, fullLen, B.w, a.rig.x, a.rig.z, a.rig.h, sp.len, sp.w, pad)) return false;
            }
            for (const q of this.ownerSnap) {
              if (q.rig === r) continue;
              const dx = q.x - px, dz = q.z - pz;
              if (dx * dx + dz * dz > 2500) continue;
              if (obbHit(px, pz, r.h, fullLen, B.w, q.x, q.z, q.h, q.len, q.w, pad)) return false;
            }
            return true;
          };
          let hardBlock = false;
          if (Math.hypot(r.avX, r.avZ) < 0.05 && tryPos(0, 0)) {
            // свободно
          } else {
            let ok = false;
            const cands: [number, number][] = [[r.avX, r.avZ], [fz * 1.4, -fx * 1.4], [-fz * 1.4, fx * 1.4], [fz * 2.8, -fx * 2.8], [-fz * 2.8, fx * 2.8], [fz * 4.2, -fx * 4.2], [-fz * 4.2, fx * 4.2]];
            for (const [ox, oz] of cands) if (tryPos(ox, oz)) { r.avX = ox; r.avZ = oz; ok = true; break; }
            if (!ok) hardBlock = true;
            else if (tryPos(0, 0)) { r.avX *= 0.75; r.avZ *= 0.75; if (Math.hypot(r.avX, r.avZ) < 0.2) { r.avX = 0; r.avZ = 0; } }
          }
          if (r.crashed > 0 || hardBlock) r.lag += dt;
          else if (rate < 1) r.lag += dt * (1 - rate);
          else r.lag -= dt * 0.7;
          if (t.fuel <= 0 && r.crashed <= 0) r.lag += dt * 0.45; // бак пуст: едва ползёт
          const lagCap = tr.dur * ((r.crashed > 0 || t.fuel <= 0) ? 0.95 : 0.4);
          r.lag = clamp(r.lag, 0, lagCap);
          const bx0 = r.x, bz0 = r.z;
          if (!hardBlock) { r.x = nx + r.avX; r.z = nz + r.avZ; }
          r.v = Math.min(30, Math.hypot(r.x - bx0, r.z - bz0) / Math.max(dt, 0.001));
          const dec = (prevV - r.v) / Math.max(dt, 0.001);
          r.brake = lerp(r.brake, r.crashed > 0 || hardBlock ? 1 : rate < 0.6 ? Math.max(0.7, clamp(dec / 6, 0, 1)) : clamp(dec / 6, 0, 1), Math.min(1, dt * 9));
          r.prevV = r.v; r.prevGap = gapMin;
          y += Math.sin(this.time * 31) * 0.004 * Math.min(1, r.v / 10);
          // створки открыты в начале и в конце рейса (погрузка/разгрузка)
          const dw = Math.min(0.05, 7000 / tr.dur);
          if (u < dw) part = Math.sin((u / dw) * Math.PI);
          else if (u > 1 - dw) part = Math.sin(((1 - u) / dw) * Math.PI);
          r.loading = r.v < 1.2 && (u < dw || u > 1 - dw) && r.crashed <= 0;
          if (r.loading && !r.loadEdge && o.me && this.me?.job?.uid === t.uid && !this.fx) this.playLoad(this.me.job.stage === "pickup", () => {});
          r.loadEdge = r.loading;
          if (B.trailer) { const hx = r.x + fx * this.shapes[t.model].hitch, hz = r.z + fz * this.shapes[t.model].hitch, T = sample(path, s - L / 2 - B.trailer + 2); r.th = Math.atan2(hx - T[0] - fz * r.shift, hz - T[1] + fx * r.shift); }
        } else {
          // стоит на базе
          const col = slot % 9, row = Math.floor(slot / 9);
          const back = B.trailer ? 7 : 0;
          r.x = b.x - 36 + col * 9; r.z = b.z - 9 + back - row * 7; r.h = r.th = 0; r.v = 0;
          if (col === 4) { r.x += 0; r.z -= 5; }
          this.batch.setVisibleAt(r.body, slot < 18);
          slot++;
          r.brake = 0; r.ind = 0; r.crashed = 0; r.yawK = 0; r.rollK = 0; r.loading = false; r.shift = 0; r.lag = 0;
        }
        this.placeRig(r, y, pitch, roll, part, dt);
        this.actors.push({ x: r.x, z: r.z });
        snap.push({ rig: r, x: r.x, z: r.z, h: r.h, len: L + (B.trailer ?? 0), w: B.w, loading: r.loading, atStart, uid: o.me ? t.uid : undefined, me: o.me });
      }
      if (o.label) {
        const lr = o.rigs.get(o.state.fleet.find((q) => q.trip)?.uid ?? o.state.active);
        o.label.visible = !!lr && o.online && this.mode !== "map";
        if (lr) o.label.position.set(lr.x, 6, lr.z);
      }
    }
    this.ownerSnap = snap;
  }

  private updateTraffic(dt: number) {
    let gi = this.frame;
    this.rings.forEach((ring, li) => {
      const path = LOOPS[li].path, lim = this.limits[li];
      for (let i = 0; i < ring.length; i++, gi++) {
        const a = ring[i], spec = trafficSpec(a.model), r = a.rig, lead = ring[(i + 1) % ring.length], leadLen = trafficSpec(lead.model).len;
        if (a.crashed > 0) {
          a.crashed -= dt; a.v = 0; a.ind = 2; a.brakeLamp = 1;
          r.ind = 2; r.brake = 1; r.v = 0;
          a.pitch = lerp(a.pitch, 0, Math.min(1, dt * 4));
          this.placeRig(r, 0.05 + Math.sin(this.time * 23 + i) * 0.006, a.pitch, 0, 0, dt);
          continue;
        }
        let gap = lead === a ? 999 : ((lead.s - a.s + path.len) % path.len) - leadLen;
        const f1 = Math.sin(r.h), f2 = Math.cos(r.h);
        let agap = 999;
        for (const q of this.actors) {
          const dx = q.x - r.x, dz = q.z - r.z, ah = dx * f1 + dz * f2 - spec.len / 2, sd = Math.abs(-dx * f2 + dz * f1);
          if (ah > -1 && ah < 22 && sd < 3) agap = Math.min(agap, ah - 4);
        }
        // обгон: быстрый уходит влево, когда полоса свободна и нет встречных
        a.ovtCd -= dt;
        if (!a.ovt && LOOPS[li].kind === "tour" && a.ovtCd <= 0 && lead !== a && gap < 18 && gap > 0.5 && a.v > lead.v + 0.7 && this.laneClear(r, -3.2) && !this.oncomingClose(r)) { a.ovt = 1; a.sigT = 0.5; }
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
        for (const inc of this.incidents) {
          if (inc.state >= 3) continue;
          const dx = inc.x - r.x, dz = inc.z - r.z, ahead = dx * f1 + dz * f2, lat = -dx * f2 + dz * f1;
          if (ahead > -2 && ahead < 38 && Math.abs(lat) < 4.4) want = Math.min(want, Math.max(0, (ahead - 10) * 0.45));
        }
        const ac = clamp(want - a.v, -a.brake * dt, a.accel * dt);
        const dec = -ac / Math.max(dt, 0.001);
        a.brakeLamp = lerp(a.brakeLamp, clamp(dec / 5, 0, 1), Math.min(1, dt * 10));
        if (a.v < 0.08 && gap < 7) a.brakeLamp = 1;
        if (dec > 4.4 && a.v > 9 && this.time > this.screechT && Math.hypot(r.x - this.camera.position.x, r.z - this.camera.position.z) < 175) { sfx.screech(); this.screechT = this.time + 0.45; }
        if (dec > 4 && a.v > 7) { a.skidAcc += a.v * dt; while (a.skidAcc > 3) { a.skidAcc -= 3; this.spawnSkid(r.x - Math.sin(r.h) * spec.len * 0.3, r.z - Math.cos(r.h) * spec.len * 0.3, r.h); } } else a.skidAcc = 0;
        a.v = Math.max(0, a.v + ac);
        a.s = (a.s + a.v * dt) % path.len;
        if (gap < 0.2 && lead !== a && a.crashed <= 0 && lead.crashed <= 0 && a.v - lead.v > 3.2) this.crashPair(a, lead, this.sevOf(a.v - lead.v));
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
        if (a.ovt === 1 && a.sigT > 0) { a.sigT -= dt; wantShift = 0; }
        if (a.ovt === 1 && a.sigT <= 0 && this.oncomingClose(r)) a.ovt = 3;
        r.shift = lerp(r.shift, wantShift, Math.min(1, dt * 1.45));
        a.ind = a.sigT > 0 && a.ovt === 1 ? -1 : wantShift - r.shift > 0.3 ? 1 : wantShift - r.shift < -0.3 ? -1 : 0;
        r.ind = a.ind; r.brake = a.brakeLamp;
        const lat = a.off + r.shift;
        r.x -= Math.cos(r.h) * lat;
        r.z += Math.sin(r.h) * lat;
        if (this.rigSolid(r.x, r.z, r.h, spec.len, spec.w)) { r.x += Math.cos(r.h) * lat; r.z -= Math.sin(r.h) * lat; r.shift = 0; }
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
              } else if (a.crashed > 0 || b.crashed > 0) {
                const mov = a.crashed > 0 ? b : a;
                mov.v = 0; if (mov.ovt) mov.ovt = 3;
                const pl = LOOPS[mov.loop].path.len; mov.s = (((mov.s - ov) % pl) + pl) % pl;
              } else {
                const cosd = Math.cos(A.h - B.h);
                const closing = cosd < -0.6 ? a.v + b.v : Math.max(a.v, b.v) * 0.75;
                if (closing > 4.5) this.crashPair(a, b, this.sevOf(closing));
                else for (const t of [a, b]) { t.v *= 0.35; if (t.ovt) t.ovt = 3; const pl = LOOPS[t.loop].path.len; t.s = (((t.s - ov * 0.4) % pl) + pl) % pl; }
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
  /** Есть ли встречная машина в полосе обгона на опасной дистанции */
  private oncomingClose(r: Rig) {
    const fx = Math.sin(r.h), fz = Math.cos(r.h);
    for (const b of this.traffic) {
      if (b.parked || b.rig === r) continue;
      const dx = b.rig.x - r.x, dz = b.rig.z - r.z;
      if (dx * dx + dz * dz > 3600) continue;
      if (Math.cos(b.rig.h - r.h) > -0.55) continue;
      const lo = dx * fx + dz * fz, la = -dx * fz + dz * fx;
      if (lo > -6 && lo < 58 && Math.abs(la + 3.2) < 5.4) return true;
    }
    for (const q of this.actors) {
      const dx = q.x - r.x, dz = q.z - r.z;
      if (dx * dx + dz * dz > 3600) continue;
      const lo = dx * fx + dz * fz, la = -dx * fz + dz * fx;
      if (lo > -6 && lo < 58 && Math.abs(la + 3.2) < 5.4) return true;
    }
    return false;
  }

  private updateGuide(dt: number) {
    const to = this.targetStop();
    const d = this.jobRig() ?? this.followRig();
    this.marker.visible = !!to && !!d;
    if (!to || !d) { this.guide = null; this.guideTo = ""; this.chevrons.count = 0; return; }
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
    const d = this.jobRig() ?? this.followRig();
    if (!d) { this.fxMesh.count = 0; return; }
    const t = this.me?.fleet.find((q) => q.uid === (this.me?.job?.uid ?? this.me?.active)), B = MODELS[t?.model ?? d.model].body;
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
    const c = this.controls;
    if (this.tween) {
      const w = this.tween;
      w.t = Math.min(1, w.t + dt / 1.3);
      const k = w.t * w.t * (3 - 2 * w.t);
      c.target.lerpVectors(w.ft, w.tt, k);
      this.camera.position.lerpVectors(w.from, w.to, k);
      if (w.t >= 1) this.tween = null;
    } else if (this.mode === "follow") {
      const r = this.followRig();
      if (r) {
        const dx = r.x - c.target.x, dz = r.z - c.target.z;
        c.target.x += dx; c.target.z += dz;
        this.camera.position.x += dx; this.camera.position.z += dz;
        if (this.time - this.lastDrag > 2.5 && Math.abs(r.v) > 2) {
          const ox = this.camera.position.x - r.x, oz = this.camera.position.z - r.z;
          const a = wrap(r.h + Math.PI - Math.atan2(ox, oz)) * Math.min(1, dt * 1.3), s = Math.sin(a), k = Math.cos(a);
          this.camera.position.x = r.x + ox * k + oz * s;
          this.camera.position.z = r.z + oz * k - ox * s;
        }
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
    this.nightF = night;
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
    const fr = this.followRig(), jr = this.jobRig(), me = this.me;
    const to = this.targetStop(), s = to ? STOPS[to] : null;
    this.cb.onHud({
      speed: Math.abs(fr?.v ?? 0) * 3.6, x: fr?.x ?? 0, z: fr?.z ?? 0, h: fr?.h ?? 0, offroad: false,
      dist: s && jr && this.guide ? Math.max(0, this.guide.len - Math.hypot(jr.x - this.guideAt[0], jr.z - this.guideAt[1])) : null,
      atStop: !!s && !!jr && Math.hypot(s.x - jr.x, s.z - jr.z) < 14 && Math.abs(jr.v) < 1.2,
      loading: !!jr?.loading,
      service: !!me && !!jr && atService(me, jr.x, jr.z), fuel: !!me && !!jr && atFuel(me, jr.x, jr.z),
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
