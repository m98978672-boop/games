import * as THREE from 'three';
import { OrbitControls } from 'three/addons/controls/OrbitControls.js';
import { FACTIONS, GROUP_IDS, RULES, teamLimit, trancheFor, type GroupId, type Team } from '../data/factions';
import { STR } from '../data/structures';
import type { VModel } from '../models/kit';
import { buildWorker } from '../models/buildings';
import { GameAudio } from './audio';
import { Sim, modelOf, newCtl, wrap, type FeedItem, type Unit, type Wish } from './sim';
import { Arsenal } from './view/arsenal';
import { Fx } from './view/fx';
import { Land, Scenery } from './view/land';
import { MAT, geosOf, palOf } from './view/mesh';
import { UnitView } from './view/unitview';
import { HALF, N, baseYaw, clamp, toWorld } from './world';

export type Mode = 'menu' | 'observe' | 'unit' | 'build';

export interface Snap {
  mode: Mode; arsenal: boolean; muted: boolean; pixel: number; fps: number;
  t: number; war: number; phase: 'war' | 'end'; winner: Team | null; restart: number;
  people: number; count: [number, number]; canJoin: [boolean, boolean]; team: Team | null;
  budget: [number, number]; got: [number, number]; kills: [number, number]; lost: [number, number];
  fundIn: number; fundSum: number; raidIn: number; land: number;
  hq: [number, number]; blocks: [boolean[], boolean[]];
  used: Record<GroupId, number>; lim: Record<GroupId, number>;
  me: null | { state: string; wait: number; total: number; wish: Wish | null; kills: number; deaths: number };
  unit: null | { key: string; name: string; hp: number; max: number; fm: string; speed: number; alt: number; wi: number; ws: { id: string; ammo: number; mag: number; rl: number }[]; taxi: boolean; cls?: string };
  lock: null | { name: string; hp: number; dist: number };
  feed: FeedItem[]; note: string; build: string | null; buildErr: string | null; structs: Record<string, number>;
}

const GROUND_COL = [0x72795a, 0x958d64, 0xc0c8c6, 0x73797a, 0x7d6a4d, 0x6c614e, 0x868a83, 0xa89668, 0x4f6b6c, 0x3f3a33, 0x747e65, 0x5f6461];
const DUST = GROUND_COL.map((h) => new THREE.Color(h).multiplyScalar(0.92));

export class Engine {
  sim = new Sim();
  audio = new GameAudio();
  arsenal: Arsenal;
  mode: Mode = 'menu';
  arsenalOn = false;
  stick = { x: 0, y: 0 };
  btn = { fire: false, up: false, down: false };
  touch = false;
  snap: Snap;
  private r: THREE.WebGLRenderer;
  private scene = new THREE.Scene();
  private cam = new THREE.PerspectiveCamera(50, 1, 0.5, 1700);
  private oc: OrbitControls;
  private sun = new THREE.DirectionalLight(0xffe6bf, 2.7);
  private land: Land;
  private scenery: Scenery;
  private fx = new Fx();
  private views = new Map<number, UnitView>();
  private workers: { u: Unit; v: UnitView }[] = [];
  private marks: THREE.Points;
  private keys = new Set<string>();
  private ptr = { x: 0, y: 0, down: false, sx: 0, sy: 0, drag: 0, over: false };
  private raf = 0;
  private last = 0;
  private T = 0;
  private own: Unit | null = null;
  private focus = new THREE.Vector3(0, 6, 0);
  private hot = new THREE.Vector3(0, 6, 20);
  private shakeV = new THREE.Vector3();
  private subs = new Set<() => void>();
  private snapT = 0; private churnT = 9; private lockT = 0; private fps = 60; private slow = 0;
  private lock: Unit | null = null;
  private note = ''; private noteT = 0;
  private buildId: string | null = null; private buildYaw = 0; private buildErr: string | null = null; private ghost: THREE.Group | null = null;
  private mini: HTMLCanvasElement | null = null; private miniBase: HTMLCanvasElement | null = null; private miniT = 0;
  private overlay: { cross: HTMLElement | null; lock: HTMLElement | null } = { cross: null, lock: null };
  private far = 660;
  private pixel = 1;
  private ratio = Math.min(devicePixelRatio || 1, 1.5);
  private fresh = false;
  private menuShift = 0;

  constructor(private canvas: HTMLCanvasElement) {
    this.r = new THREE.WebGLRenderer({ canvas, antialias: true, powerPreference: 'high-performance' });
    this.r.shadowMap.enabled = true;
    this.r.shadowMap.type = THREE.PCFShadowMap;
    this.scene.fog = new THREE.Fog(0xb9beb0, 150, this.far);
    this.scene.background = new THREE.Color(0xb9beb0);
    this.scene.add(new THREE.HemisphereLight(0xcfd8da, 0x857a62, 2.15), this.sun, this.sun.target, this.fx.group);
    this.sun.castShadow = true;
    this.sun.shadow.mapSize.set(2048, 2048);
    this.sun.shadow.bias = -0.0007;
    this.sun.shadow.normalBias = 0.5;
    this.sun.shadow.radius = 3.2;
    this.oc = new OrbitControls(this.cam, canvas);
    Object.assign(this.oc, { enableDamping: true, dampingFactor: 0.08, maxPolarAngle: 1.47, minDistance: 5, maxDistance: 420, autoRotateSpeed: 0.32 });
    this.cam.position.set(120, 74, 150);
    this.arsenal = new Arsenal(this.r, canvas);
    // к открытию меню бой уже идёт: полторы минуты войны проходят заранее
    for (let i = 0; i < 1700; i++) this.sim.step(0.05);
    const w0 = this.sim.units.filter((u) => !u.dead && this.sim.t - u.shotAt < 6 && u.fm !== 's');
    if (w0.length) this.hot.set(w0[0].x, 4, w0[0].z);
    this.oc.target.copy(this.hot);
    this.cam.position.set(this.hot.x + 74, 62, this.hot.z + 98);
    this.land = new Land(this.sim.world);
    this.scenery = new Scenery(this.sim.world);
    this.scene.add(this.land.group, this.scenery.group);
    const g = new THREE.BufferGeometry();
    g.setAttribute('position', new THREE.BufferAttribute(new Float32Array(600), 3));
    g.setAttribute('color', new THREE.BufferAttribute(new Float32Array(600), 3));
    this.marks = new THREE.Points(g, new THREE.PointsMaterial({ size: 7, sizeAttenuation: false, vertexColors: true, fog: false }));
    this.marks.frustumCulled = false;
    this.scene.add(this.marks);
    this.hook();
    this.placeWorkers();
    this.bakeMini();
    this.setMode('menu');
    this.snap = this.makeSnap();
    this.bind();
    this.resize();
  }

  /* ---------------- связь с симуляцией ---------------- */

  private near(x: number, y: number, z: number) { const c = this.cam.position; return Math.hypot(c.x - x, c.y - y, c.z - z); }

  private hook() {
    this.sim.on = {
      shot: (u, w, x, y, z, dx, dy, dz) => {
        const d = this.near(x, y, z);
        if (u.fm !== 's' || Math.random() < 0.3) this.hot.lerp(new THREE.Vector3(x, 4, z), 0.012);
        if (d < this.far) this.fx.shot(w, x, y, z, dx, dy, dz, d);
        this.audio.shot(w, d);
        const s = u.ws[u.wi];
        if (u === this.own && s && s.rl > 0) this.audio.reload(s.d.reload);
      },
      boom: (x, y, z, size, kind) => { const d = this.near(x, y, z); this.fx.boom(x, y, z, size, kind, d); this.audio.boom(size, d); if (size > 1) this.hot.lerp(new THREE.Vector3(x, 4, z), 0.02); },
      hit: (x, y, z, k) => this.fx.hit(x, y, z, k, this.near(x, y, z)),
      remove: (u) => { this.views.get(u.id)?.dispose(); this.views.delete(u.id); },
      solid: (s) => this.scenery.solidGone(s),
      terrain: (r) => this.land.mark(r),
      fund: () => { if (this.mode !== 'menu') this.audio.coin(); },
      reset: () => { this.fresh = true; for (const v of this.views.values()) v.dispose(); this.views.clear(); this.fx.clear(); this.own = null; },
      end: () => { this.audio.alarm(); },
    };
  }

  private rebuild() {
    this.fresh = false;
    this.land.dispose(); this.scenery.dispose();
    this.land = new Land(this.sim.world);
    this.scenery = new Scenery(this.sim.world);
    this.scene.add(this.land.group, this.scenery.group);
    this.placeWorkers();
    this.bakeMini();
  }

  /** рабочие стучат молотками у заводов: они и собирают заказы */
  private placeWorkers() {
    for (const w of this.workers) w.v.dispose();
    this.workers = [];
    for (const t of [0, 1] as Team[]) {
      const model: VModel = buildWorker(t);
      for (const [lx, lz, a] of [[-64, -10, 0.4], [-60, -9, -0.6], [-44, -10, 0.5], [-40, -8, 2.4], [-70, 6, 1.3], [104, 20, 1.2], [-106, -70, 2]]) {
        const [x, z] = toWorld(t, lx, lz), u = { ...(this.sim.teams[t].hq as Unit), id: 9000 + this.workers.length, key: 'worker', kind: 'veh', fm: 's', model, x, z, y: this.sim.world.ground(x, z), yaw: baseYaw(t) + a, ws: [], tp: 0, speed: 0, dead: false, built: 1 } as Unit;
        const v = new UnitView(u);
        this.scene.add(v.root);
        this.workers.push({ u, v });
      }
    }
  }

  /* ---------------- команды интерфейса ---------------- */

  subscribe = (f: () => void) => { this.subs.add(f); return () => { this.subs.delete(f); }; };
  getSnap = () => this.snap;
  private push() { this.snap = this.makeSnap(); this.subs.forEach((f) => f()); }

  say(n: string) { this.note = n; this.noteT = 3.2; this.push(); }
  setPeople(n: number) { this.sim.setPeople(n); this.push(); }
  join(t: Team) {
    if (!this.sim.join(t)) { this.audio.deny(); this.say('Там больше людей. Подождите или идите к соседям'); return false; }
    this.audio.click(); this.audio.battle = true;
    const [x, z] = toWorld(t, 0, 10);
    this.setMode('observe');
    this.lookAt(x, z, 150, baseYaw(t));
    this.push();
    return true;
  }
  leave() { this.sim.leave(); this.own = null; this.audio.battle = false; this.setMode('menu'); this.push(); }
  deploy(w: Omit<Wish, 'cost'>) {
    const me = this.sim.me;
    if (!me || me.state === 'alive' || me.state === 'dead') return 'no';
    const r = this.sim.request(me, w);
    if (r === 'limit') { this.audio.deny(); this.say('Лимит этой техники исчерпан'); } else { this.audio.click(); if (r === 'money') this.say('Денег не хватает: ждём транша'); }
    this.push();
    return r;
  }
  cancel() { if (this.sim.me) this.sim.cancel(this.sim.me); this.push(); }
  /** вернуться к выбору: своя машина остаётся под управлением бота, пока жива */
  quitUnit() { const u = this.own; if (u && this.sim.me) { u.ctl = null; this.sim.kill(u, null); this.sim.me.t = 0.2; } this.own = null; this.setMode('observe'); this.push(); }

  setMode(m: Mode) {
    if (m === 'unit' && !this.own) return;
    if (this.mode === 'build' && m !== 'build') this.dropGhost();
    this.mode = m;
    const M = THREE.MOUSE, oc = this.oc;
    oc.autoRotate = m === 'menu';
    oc.enablePan = m !== 'menu' && m !== 'unit';
    oc.mouseButtons = m === 'unit' ? { LEFT: null, MIDDLE: M.ROTATE, RIGHT: M.ROTATE } : { LEFT: M.ROTATE, MIDDLE: M.DOLLY, RIGHT: M.PAN };
    oc.touches = { ONE: THREE.TOUCH.ROTATE, TWO: m === 'unit' ? THREE.TOUCH.DOLLY_ROTATE : THREE.TOUCH.DOLLY_PAN };
    oc.minDistance = m === 'unit' ? 4 : 14;
    if (this.own) this.own.ctl = m === 'unit' ? this.own.ctl ?? newCtl() : null;
    if (m === 'unit') this.frameUnit();
    this.audio.motor(null, 0);
    this.push?.call(this);
  }
  toggleObserve() { this.setMode(this.mode === 'unit' ? 'observe' : this.own ? 'unit' : 'observe'); }
  /** Быстрый чат: сообщение + команда стороне */
  quickChat(n: number) { this.sim.quickChat(n); this.audio.click(); }
  /** Сесть в технику / выйти; за рулём своей машины — выйти бойцом */
  toggleRide() {
    const u = this.own;
    if (!u) return;
    if (u.fm !== 'w' && u.who === this.sim.me) this.sim.exitVehicle(u);
    else this.sim.toggleRide(u);
    this.audio.click();
  }

  openArsenal(on: boolean) {
    this.arsenalOn = on;
    this.arsenal.controls.enabled = on;
    this.oc.enabled = !on;
    this.resize();
    this.push();
  }
  setMuted(m: boolean) { this.audio.setMuted(m); this.push(); }
  setPixel(p: number) { this.pixel = p; this.resize(); this.push(); }
  selectWeapon(i: number) { if (this.own && this.own.ws[i]) { this.own.wi = i; this.push(); } }
  setMini(c: HTMLCanvasElement | null) { this.mini = c; this.miniT = 0; }
  setOverlay(cross: HTMLElement | null, lock: HTMLElement | null) { this.overlay = { cross, lock }; }
  setMenuShift(px: number) { this.menuShift = px; this.resize(); }

  selectBuild(id: string | null) {
    this.dropGhost();
    this.buildId = id;
    if (!id) { this.setMode(this.own ? 'unit' : 'observe'); return; }
    if (this.mode !== 'build') { this.setMode('build'); if (this.own) { this.focus.set(this.own.x, this.own.y, this.own.z); } this.lookAt(this.focus.x, this.focus.z, Math.max(46, this.cam.position.distanceTo(this.oc.target)), null); }
    const team = this.sim.me!.team, g = new THREE.Group();
    this.buildYaw = baseYaw(team);
    const m = modelOf(id, team);
    for (const [r, geo] of geosOf(m, palOf(team))) { const q = new THREE.Mesh(geo, MAT.ghostOk); q.position.fromArray(m.piv[r] ?? [0, 0, 0]); g.add(q); }
    this.ghost = g;
    this.scene.add(g);
    this.push();
  }
  private dropGhost() { this.ghost?.removeFromParent(); this.ghost = null; this.buildId = null; this.buildErr = null; }

  /* ---------------- ввод ---------------- */

  private onKey = (e: KeyboardEvent) => {
    if (e.target instanceof HTMLInputElement) return;
    const down = e.type === 'keydown';
    if (down) this.keys.add(e.code); else this.keys.delete(e.code);
    if (['Space', 'ArrowUp', 'ArrowDown', 'ArrowLeft', 'ArrowRight'].includes(e.code) && this.mode !== 'menu') e.preventDefault();
    if (!down || e.repeat || this.mode === 'menu' || this.arsenalOn) return;
    if (/^Digit[1-3]$/.test(e.code)) this.selectWeapon(+e.code[5] - 1);
    if (e.code === 'KeyR') { if (this.mode === 'build') this.buildYaw += Math.PI / 2; else if (this.own) { this.sim.reload(this.own); this.audio.reload(this.own.ws[this.own.wi]?.d.reload ?? 1); } }
    if (e.code === 'KeyC') this.toggleObserve();
    if (e.code === 'KeyV' && this.mode === 'unit' && this.own && !this.own.ride) this.fpv = !this.fpv; // вид от первого лица (в технике — нет)
    if (e.code === 'KeyF' && this.mode === 'unit' && this.own) this.toggleRide(); // сесть/выйти из техники
  };
  private ndc(e: PointerEvent) { const b = this.canvas.getBoundingClientRect(); this.ptr.x = ((e.clientX - b.left) / b.width) * 2 - 1; this.ptr.y = 1 - ((e.clientY - b.top) / b.height) * 2; this.ptr.over = true; this.touch = e.pointerType === 'touch'; }
  private onDown = (e: PointerEvent) => { this.audio.start(); this.ndc(e); this.ptr.sx = e.clientX; this.ptr.sy = e.clientY; if (e.button === 0 && !this.touch) this.ptr.down = true; if (e.button === 2 || this.touch) this.ptr.drag = this.T; };
  private onMove = (e: PointerEvent) => { this.ndc(e); if (e.buttons & 2 || (this.touch && e.buttons)) this.ptr.drag = this.T; };
  private onUp = (e: PointerEvent) => {
    const click = Math.hypot(e.clientX - this.ptr.sx, e.clientY - this.ptr.sy) < 7;
    if (e.button === 0) this.ptr.down = false;
    if (!click || e.button !== 0 || this.arsenalOn || e.target !== this.canvas) return;
    if (this.mode === 'build' && this.buildId && this.ghost) {
      const p = this.ghost.position, err = this.sim.build(this.sim.me!.team, this.buildId, p.x, p.z, this.buildYaw);
      if (err) { this.audio.deny(); this.say(err); } else { this.audio.click(); this.say(`${STR[this.buildId].name}: строится`); }
    }
  };
  private onBlur = () => { this.keys.clear(); this.ptr.down = false; };
  private noMenu = (e: Event) => e.preventDefault();
  private onResize = () => this.resize();
  private bind() {
    addEventListener('keydown', this.onKey); addEventListener('keyup', this.onKey); addEventListener('blur', this.onBlur); addEventListener('resize', this.onResize);
    addEventListener('pointermove', this.onMove); addEventListener('pointerup', this.onUp);
    this.canvas.addEventListener('pointerdown', this.onDown); this.canvas.addEventListener('contextmenu', this.noMenu);
  }

  resize() {
    const w = this.canvas.clientWidth || innerWidth, h = this.canvas.clientHeight || innerHeight, q = this.arsenalOn ? 1 : this.pixel;
    this.r.setPixelRatio(q > 1 ? 1 / q : this.ratio);
    this.r.setSize(w, h, false);
    this.canvas.style.imageRendering = q > 1 ? 'pixelated' : 'auto';
    this.cam.aspect = w / h;
    this.cam.fov = w < h ? 62 : 50;
    if (this.mode === 'menu' && this.menuShift) this.cam.setViewOffset(w, h, 0, this.menuShift, w, h); else this.cam.clearViewOffset();
    this.cam.updateProjectionMatrix();
    const wide = w >= 1024;
    this.arsenal.resize(w, h, wide ? -w * 0.03 : 0, wide ? 0 : h * 0.2);
  }

  start() { this.last = performance.now(); const f = (n: number) => { this.raf = requestAnimationFrame(f); this.frame(n); }; this.raf = requestAnimationFrame(f); }
  dispose() {
    cancelAnimationFrame(this.raf);
    removeEventListener('keydown', this.onKey); removeEventListener('keyup', this.onKey); removeEventListener('blur', this.onBlur); removeEventListener('resize', this.onResize);
    removeEventListener('pointermove', this.onMove); removeEventListener('pointerup', this.onUp);
    this.canvas.removeEventListener('pointerdown', this.onDown); this.canvas.removeEventListener('contextmenu', this.noMenu);
    this.oc.dispose(); this.arsenal.controls.dispose(); this.audio.stop(); this.r.dispose();
  }

  /* ---------------- камера ---------------- */

  lookAt(x: number, z: number, dist: number, yaw: number | null) {
    const y = this.sim.world.ground(x, z) + 2, t = this.oc.target;
    let a = Math.atan2(this.cam.position.x - t.x, this.cam.position.z - t.z);
    if (yaw !== null) a = yaw + Math.PI;
    this.focus.set(x, y, z); t.copy(this.focus);
    this.cam.position.set(x + Math.sin(a) * dist * 0.82, y + dist * 0.5, z + Math.cos(a) * dist * 0.82);
  }
  private unitTarget(u: Unit, o: THREE.Vector3) { return o.set(u.x, u.y + (u.fm === 'w' ? 1.7 : u.fm === 'p' ? 3.4 : u.h + 0.6), u.z); }
  private frameUnit() {
    const u = this.own!, d = u.fm === 'w' ? 8.5 : u.fm === 'p' ? 25 : Math.max(13, u.hz * 4.4), a = u.yaw + Math.PI;
    this.unitTarget(u, this.focus);
    this.oc.target.copy(this.focus);
    this.cam.position.set(this.focus.x + Math.sin(a) * d * 0.93, this.focus.y + d * (u.fm === 'p' ? 0.16 : 0.34), this.focus.z + Math.cos(a) * d * 0.93);
  }

  /** вид от первого лица (клавиша V), пока игрок в машине */
  private fpv = false;
  private camera(dt: number) {
    const t = this.oc.target, c = this.cam.position, u = this.own, w = this.sim.world;
    c.sub(this.shakeV);
    if (this.mode === 'unit' && u && this.fpv) {
      // вид от первого лица: камера на уровне глаз, взгляд идёт за курсором
      const eh = u.fm === 'w' ? 1.58 : u.kind === 'veh' ? u.h + 0.45 : 0.9;
      const pitch = clamp(this.ptr.y * 0.55, -0.55, 0.5), ce = new THREE.Vector3(u.x, u.y + eh, u.z);
      const dir = new THREE.Vector3(Math.sin(u.yaw) * Math.cos(pitch), Math.sin(pitch), Math.cos(u.yaw) * Math.cos(pitch));
      c.copy(ce); t.copy(ce).addScaledVector(dir, 46);
      const fl = Math.max(w.ground(c.x, c.z), 0) + 0.35;
      if (c.y < fl) c.y = fl;
      const s2 = this.fx.shake;
      this.shakeV.set((Math.random() - 0.5) * s2, (Math.random() - 0.5) * s2, (Math.random() - 0.5) * s2);
      c.add(this.shakeV);
      this.cam.lookAt(t);
      return;
    }
    if (this.mode === 'unit' && u) {
      const p = this.unitTarget(u, new THREE.Vector3()), mv = p.clone().sub(t);
      c.add(mv); t.copy(p);
      let turn = (this.keys.has('KeyQ') ? 1 : 0) - (this.keys.has('KeyE') ? 1 : 0);
      turn *= 1.9 * dt;
      if (this.T - this.ptr.drag > 1.3 && u.fm !== 'w') {
        const off = wrap(u.yaw + Math.PI - Math.atan2(c.x - t.x, c.z - t.z)), k = u.fm === 'p' ? 3.4 : Math.abs(u.speed) > 2 && this.T - u.shotAt > 1.5 ? 0.85 : 0;
        turn += off * Math.min(1, dt * k);
      }
      if (turn) { const o = c.clone().sub(t).applyAxisAngle(new THREE.Vector3(0, 1, 0), turn); c.copy(t).add(o); }
    } else if (this.mode === 'menu') {
      const k = Math.min(1, dt * 0.35), g = new THREE.Vector3(this.hot.x, w.ground(this.hot.x, this.hot.z) + 6, this.hot.z), mv = g.sub(t).multiplyScalar(k);
      t.add(mv); c.add(mv);
    } else {
      const f = new THREE.Vector3(t.x - c.x, 0, t.z - c.z).normalize(), k = this.keys, sp = Math.max(24, c.distanceTo(t) * 0.75) * dt * (k.has('ShiftLeft') ? 2 : 1);
      const a = (k.has('KeyW') || k.has('ArrowUp') ? 1 : 0) - (k.has('KeyS') || k.has('ArrowDown') ? 1 : 0) - this.stick.y, b = (k.has('KeyD') || k.has('ArrowRight') ? 1 : 0) - (k.has('KeyA') || k.has('ArrowLeft') ? 1 : 0) + this.stick.x;
      const mv = new THREE.Vector3(f.x * a - f.z * b, 0, f.z * a + f.x * b).multiplyScalar(sp);
      mv.x = clamp(t.x + mv.x, -HALF + 20, HALF - 20) - t.x; mv.z = clamp(t.z + mv.z, -HALF + 20, HALF - 20) - t.z;
      mv.y = (Math.max(0, w.ground(t.x, t.z)) + 2 - t.y) * Math.min(1, dt * 5);
      t.add(mv); c.add(mv);
    }
    if (!this.arsenalOn) this.oc.update();
    const floor = Math.max(w.ground(c.x, c.z), 0) + 1.6;
    if (c.y < floor) c.y = floor;
    const s = this.fx.shake * (this.mode === 'unit' ? 1 : 0.5);
    this.shakeV.set((Math.random() - 0.5) * s, (Math.random() - 0.5) * s, (Math.random() - 0.5) * s);
    c.add(this.shakeV);
    if (s > 0.01) this.cam.lookAt(t);
  }

  /* ---------------- прицел и управление ---------------- */

  private ray = new THREE.Raycaster();
  private groundHit(x: number, y: number, max = 620): THREE.Vector3 {
    this.ray.setFromCamera(new THREE.Vector2(x, y), this.cam);
    const o = this.ray.ray.origin, d = this.ray.ray.direction, w = this.sim.world, p = new THREE.Vector3();
    let t = 2;
    for (; t < max; t += 2 + t * 0.012) { p.copy(o).addScaledVector(d, t); if (p.y < Math.max(w.ground(p.x, p.z), -0.4)) { for (let i = 0; i < 6; i++) { t -= 0.5 + t * 0.002; p.copy(o).addScaledVector(d, t); if (p.y > w.ground(p.x, p.z)) break; } break; } }
    return p.copy(o).addScaledVector(d, Math.min(t, max));
  }

  private findLock(u: Unit) {
    const w = u.ws[u.wi]?.d, v = new THREE.Vector3(), cx = this.touch ? 0 : this.ptr.x, cy = this.touch ? 0.08 : this.ptr.y, asp = this.cam.aspect;
    let best: Unit | null = null, bs = this.touch ? 0.42 : w?.kind === 'm' ? 0.24 : 0.13;
    if (w) for (const e of this.sim.units) {
      if (e.team === u.team || e.dead || e.str?.mine) continue;
      if (e.air ? w.tgt === 'g' : w.tgt === 'a') continue;
      const d = Math.hypot(e.x - u.x, e.z - u.z);
      if (d > w.range * 1.15 + e.r) continue;
      v.set(e.x, e.y + e.h * 0.5, e.z).project(this.cam);
      if (v.z > 1) continue;
      const q = Math.hypot((v.x - cx) * asp, v.y - cy);
      if (q < bs && (e.air || this.sim.world.los(u.x, u.y + 2, u.z, e.x, e.y + e.h * 0.8, e.z))) { bs = q; best = e; }
    }
    this.lock = best;
  }

  private drive(dt: number) {
    const u = this.own, me = this.sim.me;
    if (me?.unit && me.unit !== this.own) { this.own = me.unit; this.own.ctl = newCtl(); this.lock = null; this.setMode('unit'); this.audio.click(); }
    if (u && (u.dead || u.gone)) { this.own = null; this.audio.motor(null, 0); this.lock = null; if (this.mode === 'unit') { this.setMode('observe'); this.lookAt(u.x, u.z, 60, null); } return; }
    if (!u || this.mode !== 'unit' || !u.ctl) return;
    const k = this.keys, c = u.ctl, has = (...a: string[]) => a.some((x) => k.has(x));
    const f = clamp((has('KeyW', 'ArrowUp') ? 1 : 0) - (has('KeyS', 'ArrowDown') ? 1 : 0) - this.stick.y, -1, 1), s = clamp((has('KeyD', 'ArrowRight') ? 1 : 0) - (has('KeyA', 'ArrowLeft') ? 1 : 0) + this.stick.x, -1, 1);
    const up = has('Space') || this.btn.up, dn = has('ShiftLeft', 'ShiftRight', 'ControlLeft') || this.btn.down;
    if ((this.lockT -= dt) <= 0) { this.lockT = 0.09; this.findLock(u); }
    const w = u.ws[u.wi]?.d, l = this.lock && !this.lock.dead ? this.lock : null;
    c.fire = this.ptr.down || this.btn.fire; c.lock = l;
    const p = this.groundHit(this.touch ? 0 : this.ptr.x, this.touch ? 0.12 : this.ptr.y);
    c.ax = p.x; c.ay = p.y + (u.fm === 'w' ? 0.7 : 0.4); c.az = p.z;
    if (l && w) {
      const v = new THREE.Vector3(l.x, l.y + l.h * 0.5, l.z).project(this.cam), q = Math.hypot((v.x - this.ptr.x) * this.cam.aspect, v.y - this.ptr.y);
      if (q < 0.085 || this.touch || w.kind === 'm') { const d = Math.hypot(l.x - u.x, l.z - u.z), L = w.kind === 'm' || !w.vel ? 0 : d / w.vel; c.ax = l.x + l.vx * L; c.ay = l.y + l.h * (l.kind === 'inf' ? 0.65 : 0.5) + l.vy * L; c.az = l.z + l.vz * L; }
    }
    if (u.fm === 'w') {
      const d = new THREE.Vector3(this.oc.target.x - this.cam.position.x, 0, this.oc.target.z - this.cam.position.z).normalize();
      c.mx = d.x * f - d.z * s; c.mz = d.z * f + d.x * s; c.sprint = dn; c.jump = up;
    } else if (u.fm === 'p') {
      const x = this.touch ? this.stick.x * 0.7 : clamp(this.ptr.x + s * 0.7, -1, 1), y = this.touch ? -this.stick.y * 0.7 : this.ptr.y;
      this.ray.setFromCamera(new THREE.Vector2(x, y), this.cam);
      const d = this.ray.ray.direction;
      c.mx = d.x; c.mz = d.z; c.climb = d.y + 0.2 + (up ? 0.5 : 0) - (dn ? 0.5 : 0);
      c.thr = u.taxi ? (this.touch || f >= 0 ? 1 : f) : f; c.jump = up;
    } else { c.thr = f; c.turn = -s; c.climb = (up ? 1 : 0) - (dn ? 1 : 0); c.jump = up; }
    this.audio.motor(u.fm === 'w' ? null : (u.fm as 'g'), Math.min(1, Math.abs(u.speed) / (u.spd || 1)));
  }

  private marksAndLock() {
    const p = this.marks.geometry.attributes.position as THREE.BufferAttribute, c = this.marks.geometry.attributes.color as THREE.BufferAttribute, v = new THREE.Vector3();
    let n = 0;
    const cols = [[0.36, 0.55, 0.66], [0.72, 0.46, 0.12]];
    for (const u of this.sim.units) {
      if (u.dead || u.kind === 'bld' || u.str || u === this.own || n > 198) continue;
      const d = this.near(u.x, u.y, u.z);
      if (d > 520 || (u.kind === 'inf' && d > 260)) continue;
      p.setXYZ(n, u.x, u.y + u.h + (u.kind === 'inf' ? 0.7 : 1.3), u.z);
      c.setXYZ(n++, cols[u.team][0], cols[u.team][1], cols[u.team][2]);
    }
    this.marks.geometry.setDrawRange(0, n);
    p.needsUpdate = c.needsUpdate = true;
    const { cross, lock } = this.overlay, w = this.canvas.clientWidth, h = this.canvas.clientHeight, on = this.mode === 'unit' && !!this.own;
    if (cross) { const o = this.own, x = this.touch ? 0 : this.ptr.x, y = this.touch ? 0.1 : this.ptr.y; cross.style.opacity = on ? '1' : '0'; cross.style.transform = `translate(${((x + 1) / 2) * w}px, ${((1 - y) / 2) * h}px)`; const s = o?.ws[o.wi]; cross.style.setProperty('--rl', s && s.rl > 0 ? String(1 - s.rl / s.d.reload) : '1'); }
    if (lock) {
      const l = this.lock;
      if (on && l && !l.dead) { v.set(l.x, l.y + l.h * 0.5, l.z).project(this.cam); const q = clamp((Math.max(l.hz, l.h) * 2 * h) / (this.near(l.x, l.y, l.z) * 1.1), 26, 190); lock.style.opacity = v.z < 1 ? '1' : '0'; lock.style.transform = `translate(${((v.x + 1) / 2) * w}px, ${((1 - v.y) / 2) * h}px)`; lock.style.setProperty('--s', `${q}px`); lock.style.setProperty('--hp', String(l.hp / l.max)); }
      else lock.style.opacity = '0';
    }
  }

  /* ---------------- кадр ---------------- */

  private frame(now: number) {
    const raw = (now - this.last) / 1000, dt = Math.min(0.05, raw);
    this.last = now;
    if (dt <= 0) return;
    this.T += dt;
    this.fps += (1 / Math.max(0.001, raw) - this.fps) * 0.05;
    if (this.T > 6 && this.fps < 30) { this.slow += dt; if (this.slow > 3 && this.ratio > 0.8) { this.slow = 0; this.ratio *= 0.8; this.far = Math.max(420, this.far - 70); this.resize(); } } else this.slow = 0;
    this.drive(dt);
    this.sim.step(dt);
    if (this.fresh) this.rebuild();
    if (this.mode === 'menu' && (this.churnT -= dt) <= 0) { this.churnT = 11 + Math.random() * 6; this.sim.churn(); }
    if ((this.noteT -= dt) <= 0 && this.note) this.note = '';
    if (this.arsenalOn) { this.arsenal.update(dt); this.arsenal.pump(4); this.r.render(this.arsenal.scene, this.arsenal.camera); }
    else { this.arsenal.pump(3); this.world(dt); this.r.render(this.scene, this.cam); }
    if ((this.snapT -= dt) <= 0) { this.snapT = 0.16; this.push(); }
    if (this.mini && (this.miniT -= dt) <= 0) { this.miniT = 0.12; this.drawMini(); }
  }

  private world(dt: number) {
    const w = this.sim.world, c = this.cam.position;
    this.camera(dt);
    const wide = this.mode === 'menu' ? 760 : clamp(this.far, 420, 760);
    (this.scene.fog as THREE.Fog).far = wide; (this.scene.fog as THREE.Fog).near = wide * 0.24;
    for (const u of this.sim.units) {
      let v = this.views.get(u.id);
      if (!v) { v = new UnitView(u); this.views.set(u.id, v); this.scene.add(v.root); }
      const d = this.near(u.x, u.y, u.z);
      v.root.visible = (u !== this.own || !this.fpv) && !u.ride && d < wide + 60; // в FPV своя модель не закрывает обзор; пассажир не рисуется
      if (!v.root.visible) continue;
      v.update(u, dt, this.sim.t, d > 260);
      if (d > 330) continue;
      if (u.dead) { if (u.kind !== 'inf' && u.deadT < (u.kind === 'bld' ? 60 : 9)) { const s = u.kind === 'bld' ? 3 : 1; if (Math.random() < dt * 9) this.fx.smoke(u.x + (Math.random() - 0.5) * u.hx, u.y + 1, u.z + (Math.random() - 0.5) * u.hz, s); if (Math.random() < dt * 6 && (u.deadT < 7 || u.kind === 'bld')) this.fx.fire(u.x + (Math.random() - 0.5) * u.hx, u.y + 0.8, u.z + (Math.random() - 0.5) * u.hz, s); } continue; }
      if (u.kind === 'veh' && u.hp < u.max * 0.42 && Math.random() < dt * 7) this.fx.smoke(u.x, u.y + u.h * 0.7, u.z, 0.8);
      if (u.fm === 'g' && Math.abs(u.speed) > 3.4) {
        if (Math.random() < dt * Math.min(13, Math.abs(u.speed))) { const b = -Math.sign(u.speed) * u.hz * 0.85; this.fx.dust(u.x + Math.sin(u.yaw) * b, u.y, u.z + Math.cos(u.yaw) * b, DUST[w.typeAt(u.x, u.z)], u.hx * 0.75); }
        if (u.max > 300) this.scenery.crush(u.x + Math.sin(u.yaw) * u.hz * 0.7, u.z + Math.cos(u.yaw) * u.hz * 0.7, u.hx + 0.6, u.yaw);
      }
      if (u.fm === 'h' && u.veh?.dom === 'h' && u.y - w.ground(u.x, u.z) < 16 && Math.random() < dt * 14) this.fx.dust(u.x + (Math.random() - 0.5) * 9, w.ground(u.x, u.z), u.z + (Math.random() - 0.5) * 9, DUST[w.typeAt(u.x, u.z)], 1.4);
      if (u.flare > 10.9) { u.flare = 10.8; this.fx.flares(u.x, u.y, u.z, u.vx, u.vz); }
      if (u.kind === 'bld' && u.key === 'plant' && Math.random() < dt * 3) { const s = u.team ? -1 : 1; this.fx.smoke(u.x + 10 * s, u.y + 18, u.z - 7 * s, 2.4, false); }
    }
    for (const q of this.workers) { const d = this.near(q.u.x, q.u.y, q.u.z); q.v.root.visible = d < 300; if (d < 300) { q.v.update(q.u, dt, this.sim.t); if (d < 120 && Math.random() < dt * 0.8) this.fx.spark(q.u.x + Math.sin(q.u.yaw) * 0.8, q.u.y + 0.7, q.u.z + Math.cos(q.u.yaw) * 0.8); } }
    this.fx.shots(this.sim.shots, dt, clamp(c.distanceTo(this.oc.target) / 60, 1, 3.2));
    this.fx.update(dt);
    this.land.update(c, wide);
    this.scenery.update(dt, c, this.oc.target, wide);
    if (this.ghost && this.buildId) {
      const p = this.groundHit(this.touch ? 0 : this.ptr.x, this.touch ? 0 : this.ptr.y), x = Math.round(p.x), z = Math.round(p.z);
      this.ghost.position.set(x, w.cellH(x, z), z); this.ghost.rotation.y = this.buildYaw;
      this.buildErr = this.sim.canBuild(this.sim.me!.team, this.buildId, x, z);
      const m = this.buildErr ? MAT.ghostBad : MAT.ghostOk;
      this.ghost.children.forEach((o) => { (o as THREE.Mesh).material = m; });
    }
    // мягкий свет: тени идут за точкой обзора, шаг привязан к пикселю карты теней
    const S = clamp(c.distanceTo(this.oc.target) * 1.5, 60, 190), sc = this.sun.shadow.camera, q = (S * 2) / 2048, t = this.oc.target;
    if (Math.abs(sc.right - S) > S * 0.12) { sc.left = sc.bottom = -S; sc.right = sc.top = S; sc.near = 1; sc.far = 520; sc.updateProjectionMatrix(); }
    this.sun.target.position.set(Math.round(t.x / q) * q, 4, Math.round(t.z / q) * q);
    this.sun.position.copy(this.sun.target.position).addScaledVector(this.scenery.sunDir, 260);
    this.marksAndLock();
  }

  /* ---------------- миникарта ---------------- */

  private bakeMini() {
    const c = document.createElement('canvas'); c.width = c.height = N;
    const g = c.getContext('2d')!, d = g.createImageData(N, N), w = this.sim.world;
    for (let k = 0; k < N * N; k++) { const h = GROUND_COL[w.t[k]], s = 0.74 + Math.max(-4, w.h[k]) * 0.011; d.data[k * 4] = ((h >> 16) & 255) * s; d.data[k * 4 + 1] = ((h >> 8) & 255) * s; d.data[k * 4 + 2] = (h & 255) * s; d.data[k * 4 + 3] = 255; }
    g.putImageData(d, 0, 0);
    this.miniBase = c;
  }
  private drawMini() {
    const c = this.mini!, g = c.getContext('2d')!, S = c.width, team = this.sim.me?.team ?? 0, k = S / (HALF * 2);
    g.imageSmoothingEnabled = false;
    g.save();
    if (team === 0) { g.translate(S, S); g.rotate(Math.PI); }
    g.drawImage(this.miniBase!, 0, 0, S, S);
    const P = (x: number, z: number) => [(x + HALF) * k, (z + HALF) * k] as const;
    g.strokeStyle = '#1f2420'; g.lineWidth = 2; g.setLineDash([4, 3]); g.beginPath();
    const F = this.sim.front; g.moveTo(...P(-HALF, F[0])); g.lineTo(...P(-300, F[0])); g.lineTo(...P(0, F[1])); g.lineTo(...P(300, F[2])); g.lineTo(...P(HALF, F[2])); g.stroke(); g.setLineDash([]);
    const dot = (x: number, z: number, s: number, col: string) => { const [a, b] = P(x, z); g.fillStyle = '#1f2420'; g.fillRect(Math.round(a - s / 2) - 1, Math.round(b - s / 2) - 1, s + 2, s + 2); g.fillStyle = col; g.fillRect(Math.round(a - s / 2), Math.round(b - s / 2), s, s); };
    const col = ['#a9c0cc', '#e0b765'];
    for (const u of this.sim.units) if (!u.dead) { if (u.key === 'hq') dot(u.x, u.z, 7, col[u.team]); else if (u.kind === 'veh') dot(u.x, u.z, 3, col[u.team]); else if (u.kind === 'inf') { const [a, b] = P(u.x, u.z); g.fillStyle = col[u.team]; g.fillRect(a - 1, b - 1, 2, 2); } }
    const o = this.own ?? { x: this.oc.target.x, z: this.oc.target.z }; dot(o.x, o.z, 5, '#f4f1e2');
    g.restore();
  }

  /* ---------------- снимок для интерфейса ---------------- */

  private makeSnap(): Snap {
    const s = this.sim, [a, b] = s.teams, me = s.me, u = this.own, tm: Team = me?.team ?? 0, d = this.snap as Snap | undefined;
    const used = {} as Record<GroupId, number>, lim = {} as Record<GroupId, number>, structs: Record<string, number> = {};
    for (const g of GROUP_IDS) { used[g] = s.teams[tm].used[g]; lim[g] = teamLimit(g, s.people); }
    if (this.mode === 'build' || !d) for (const id of Object.keys(STR)) structs[id] = s.structCount(tm, id); else Object.assign(structs, d.structs);
    return {
      mode: this.mode, arsenal: this.arsenalOn, muted: this.audio.muted, pixel: this.pixel, fps: Math.round(this.fps),
      t: s.t, war: s.warN, phase: s.phase, winner: s.winner, restart: Math.max(0, Math.ceil(20 - s.endT)),
      people: s.people, count: [s.count(0), s.count(1)], canJoin: [s.canJoin(0), s.canJoin(1)], team: me?.team ?? null,
      budget: [a.budget, b.budget], got: [a.got, b.got], kills: [a.kills, b.kills], lost: [a.lost, b.lost],
      fundIn: Math.ceil(s.fundT), fundSum: Math.round((trancheFor(s.people, s.fundN) * (0.75 + 0.5 * s.land(tm))) / 1000) * 1000, raidIn: Math.ceil(s.raidT), land: s.land(0),
      hq: [a.hq.hp / a.hq.max, b.hq.hp / b.hq.max], blocks: [a.bld.slice(1).map((x) => !x.dead), b.bld.slice(1).map((x) => !x.dead)],
      used, lim,
      me: me ? { state: me.state, wait: me.t, total: me.total, wish: me.wish, kills: me.kills, deaths: me.deaths } : null,
      unit: u && !u.dead ? { key: u.key, name: u.kind === 'inf' ? u.gun!.name : u.name, hp: u.hp, max: u.max, fm: u.fm, speed: Math.abs(u.speed) * 3.6, alt: Math.max(0, u.y - s.world.ground(u.x, u.z)), wi: u.wi, ws: u.ws.map((q) => ({ id: q.d.id, ammo: q.ammo, mag: q.d.mag, rl: q.rl > 0 ? 1 - q.rl / q.d.reload : 1 })), taxi: u.taxi, cls: u.veh?.cls } : null,
      lock: this.lock && u && !this.lock.dead ? { name: this.lock.name, hp: this.lock.hp / this.lock.max, dist: Math.round(Math.hypot(this.lock.x - u.x, this.lock.z - u.z)) } : null,
      feed: s.feed.slice(-6), note: this.note, build: this.buildId, buildErr: this.buildErr, structs,
    };
  }
}

export { FACTIONS, RULES };
