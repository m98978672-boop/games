import * as THREE from 'three';
import { OrbitControls } from 'three/addons/controls/OrbitControls.js';
import type { Team } from '../../data/factions';
import { STR } from '../../data/structures';
import { VEH } from '../../data/vehicles';
import { W } from '../../data/weapons';
import { buildWeapon } from '../../models/infantry';
import type { VModel } from '../../models/kit';
import { modelOf, type Shot, type Unit } from '../sim';
import { Fx } from './fx';
import { MAT, groundTex, palOf } from './mesh';
import { UnitView } from './unitview';

const weaponModels = new Map<string, VModel>();
const showModel = (key: string, team: Team) => {
  if (!key.startsWith('w:')) return modelOf(key, team);
  const k = key + team;
  let m = weaponModels.get(k);
  if (!m) weaponModels.set(k, (m = buildWeapon(W[key.slice(2)])));
  return m;
};

/** Экспонат: юнит вне войны, с теми же полями, что и настоящий */
function exhibit(key: string, team: Team): Unit {
  const v = VEH[key], s = STR[key], gun = key.startsWith('inf:') ? W[key.slice(4)] : key.startsWith('w:') ? W[key.slice(2)] : undefined;
  const f: Team = v ? v.f : gun?.f ?? team, model = showModel(key, f), ids = v ? v.w : s ? s.w : gun ? [gun.id] : [];
  return {
    id: 2, team: f, kind: v ? 'veh' : s ? 'str' : key.startsWith('inf:') ? 'inf' : 'bld', key, name: '', veh: v, str: s, gun,
    fm: v ? (v.dom === 'g' ? 'g' : v.dom === 'h' || v.s.k === 'quad' ? 'h' : 'p') : key.startsWith('inf:') ? 'w' : 's',
    x: 0, y: 0, z: 0, vx: 0, vy: 0, vz: 0, yaw: 0, pitch: 0, roll: 0, speed: 0, side: 0, alt: 0, hp: 1, max: v?.hp ?? 100, armor: 0, spd: v?.speed ?? 6, turn: 1, r: 1, h: model.h, hx: model.hx, hz: model.hz,
    ty: 0, tp: v && (v.group === 'arty' || v.cls === 'sam') ? 0.4 : 0.06, turret: !!model.piv.turret, tr: 1, gy: 1, ws: ids.map((id) => ({ d: W[id], ammo: W[id].mag, cd: 0, rl: 0 })), wi: 0, rg: 0, ra: 0, boost: 1, recoil: 0, shotAt: -9, mzI: 0,
    model, tgt: null, ai: null as unknown as Unit['ai'], ctl: null, who: null, dead: false, deadT: 0, falling: false, air: false, taxi: false, hitT: 0, flare: 0, built: 1, sup: 0, solid: null, gone: false, lastBy: null, raid: false, uk: 0, sq: 0,
  };
}

const lights = (s: THREE.Scene, shadow: boolean) => {
  s.add(new THREE.HemisphereLight(0xd6dcda, 0x7d7460, 2.3));
  const d = new THREE.DirectionalLight(0xffecc8, 2.7);
  d.position.set(9, 15, 11);
  if (shadow) { d.castShadow = true; d.shadow.mapSize.set(1024, 1024); const c = d.shadow.camera; c.left = c.bottom = -14; c.right = c.top = 14; c.far = 50; d.shadow.radius = 3; d.shadow.bias = -0.0006; }
  s.add(d);
};

/** Витрина: вращение камерой, выстрел, перезарядка, подрыв. Здесь же рисуются миниатюры. */
export class Arsenal {
  scene = new THREE.Scene();
  camera = new THREE.PerspectiveCamera(34, 1, 0.1, 200);
  controls: OrbitControls;
  key = '';
  private view: UnitView | null = null;
  private u: Unit | null = null;
  private fx = new Fx(false);
  private t = 0;
  private shots: Shot[] = [];
  private back = 0;
  private burst = 0;
  private stage: THREE.Mesh;
  private tScene = new THREE.Scene();
  private tCam = new THREE.PerspectiveCamera(26, 1, 0.1, 400);
  private rt = new THREE.WebGLRenderTarget(64, 64, { colorSpace: THREE.NoColorSpace });
  private thumbs = new Map<string, string>();
  private queue: { k: string; key: string; team: Team; size: number }[] = [];
  private subs = new Set<() => void>();

  constructor(private r: THREE.WebGLRenderer, dom: HTMLElement) {
    this.scene.background = new THREE.Color(0x9fa695);
    this.scene.fog = new THREE.Fog(0x9fa695, 30, 74);
    lights(this.scene, true);
    lights(this.tScene, false);
    const tex = groundTex.clone();
    tex.repeat.set(1.4, 1.4);
    this.stage = new THREE.Mesh(new THREE.BoxGeometry(22, 1, 22), new THREE.MeshLambertMaterial({ color: 0x8a8d82, map: tex }));
    this.stage.position.y = -0.5;
    this.stage.receiveShadow = true;
    const floor = new THREE.Mesh(new THREE.PlaneGeometry(240, 240), new THREE.MeshLambertMaterial({ color: 0x929a86 }));
    floor.rotation.x = -Math.PI / 2; floor.position.y = -1;
    this.scene.add(this.stage, floor, this.fx.group);
    for (const [x, z] of [[-9.6, -9.6], [9.6, -9.6], [-9.6, 9.6], [9.6, 9.6]]) { const p = new THREE.Mesh(new THREE.BoxGeometry(1, 1.2, 1), new THREE.MeshLambertMaterial({ color: 0x6f7468, map: tex })); p.position.set(x, 0.6, z); p.castShadow = true; this.scene.add(p); }
    this.controls = new OrbitControls(this.camera, dom);
    Object.assign(this.controls, { enableDamping: true, dampingFactor: 0.07, enablePan: false, autoRotate: true, autoRotateSpeed: 1.1, maxPolarAngle: 1.5, minDistance: 1.2, maxDistance: 46, enabled: false });
  }

  show(key: string, team: Team) {
    this.key = key;
    this.view?.dispose();
    const u = (this.u = exhibit(key, team));
    this.view = new UnitView(u);
    this.scene.add(this.view.root);
    this.shots = []; this.back = 0; this.burst = 0;
    const box = new THREE.Box3().setFromObject(this.view.root), s = box.getSize(new THREE.Vector3()), c = box.getCenter(new THREE.Vector3());
    if (u.fm === 'h') u.y = 0.9;
    const size = Math.max(s.x * 0.72, s.y * 1.05, s.z), d = Math.max(1.5, size * 1.62);
    this.controls.target.set(0, c.y + u.y, 0);
    this.controls.minDistance = d * 0.35;
    this.controls.maxDistance = d * 2.4;
    this.camera.position.set(d * 0.72, c.y + d * 0.36, d * 0.72);
  }
  get weapon() { return this.u?.ws[0]?.d ?? null; }

  act(a: 'fire' | 'reload' | 'boom') {
    const u = this.u;
    if (!u || u.dead) return;
    const w = u.ws[u.wi];
    if (a === 'boom') { u.dead = true; u.deadT = 0; this.back = 3.4; this.fx.boom(0, u.y + u.h * 0.4, 0, Math.min(2, 0.5 + u.h * 0.35), 'he', 300); return; }
    if (!w) return;
    if (a === 'reload') { if (w.rl <= 0) { w.ammo = 0; w.rl = w.d.reload; } return; }
    if (w.rl > 0) return;
    this.burst = w.d.rpm > 150 ? 7 : 1;
  }

  private fire(u: Unit) {
    const w = u.ws[u.wi], m = u.model, p = m.mz[u.mzI++ % Math.max(1, m.mz.length)] ?? [0, 1, 1], pv = m.piv.gun ?? m.piv.turret, len = pv && u.fm !== 'p' ? p[2] - pv[2] : 0, tp = u.fm === 'p' ? 0 : u.tp;
    const y = u.y + p[1] + len * Math.sin(tp), z = p[2] - len * (1 - Math.cos(tp)), dy = Math.sin(tp), dz = Math.cos(tp), v = Math.max(26, Math.min(90, w.d.vel * 0.4));
    w.ammo--; w.cd = 60 / w.d.rpm;
    if (w.ammo <= 0) w.rl = w.d.reload;
    u.recoil = 1; u.shotAt = this.t;
    this.fx.shot(w.d, p[0], y, z, 0, dy, dz, 300);
    this.shots.push({ id: 0, w: w.d, x: p[0], y, z, vx: 0, vy: w.d.kind === 'd' ? -2 : dy * v, vz: w.d.kind === 'd' ? 4 : dz * v, t: 0, life: 0.7, team: u.team, by: u, tgt: null, aa: false });
  }

  update(dt: number) {
    this.t += dt;
    const u = this.u;
    if (!u || !this.view) return;
    if (u.dead) { u.deadT += dt; if (Math.random() < dt * 14) this.fx.smoke(0, u.y + 0.8, 0, 0.8); if (Math.random() < dt * 9) this.fx.fire(0, u.y + 0.7, 0, 0.6); if ((this.back -= dt) <= 0) { this.show(this.key, u.team); return; } }
    else {
      if (u.recoil > 0) u.recoil = Math.max(0, u.recoil - dt * (u.ws[0]?.d.rpm > 200 ? 14 : 3.2));
      for (const w of u.ws) { if (w.cd > 0) w.cd -= dt; if (w.rl > 0) { w.rl -= dt; if (w.rl <= 0) { w.rl = 0; w.ammo = w.d.mag; } } }
      if (this.burst > 0 && u.ws[0] && u.ws[0].cd <= 0 && u.ws[0].rl <= 0) { this.fire(u); this.burst--; }
      if (u.turret && u.kind !== 'bld') u.ty = Math.sin(this.t * 0.5) * 0.34;
      if (u.fm === 'h') u.y = 0.9 + Math.sin(this.t * 1.2) * 0.14;
      if (u.fm === 'g') u.speed = 1.6;
    }
    this.view.update(u, dt, this.t);
    for (const s of this.shots) { s.t += dt; if (s.w.kind === 'a' || s.w.kind === 'k' || s.w.kind === 'd') s.vy -= 9 * dt; s.x += s.vx * dt; s.y += s.vy * dt; s.z += s.vz * dt; }
    this.shots = this.shots.filter((s) => s.t < s.life && s.y > 0);
    this.fx.shots(this.shots, dt, 0.8);
    this.fx.update(dt);
    this.controls.update();
  }

  /** Освобождает правую и левую панели: сдвигает центр кадра */
  resize(w: number, h: number, ox: number, oy: number) { this.camera.aspect = w / h; this.camera.fov = w < h ? 46 : 34; this.camera.setViewOffset(w, h, ox, oy, w, h); this.camera.updateProjectionMatrix(); }

  /* ---------- миниатюры ---------- */

  thumb(key: string, team: Team, size = 64): string | undefined {
    const k = `${key}|${team}|${size}`, have = this.thumbs.get(k);
    if (have) return have;
    if (!this.queue.some((q) => q.k === k)) this.queue.push({ k, key, team, size });
    return undefined;
  }
  subscribe = (f: () => void) => { this.subs.add(f); return () => { this.subs.delete(f); }; };

  /** рисует по несколько миниатюр за кадр, чтобы не ронять частоту */
  pump(n: number) {
    if (!this.queue.length) return;
    for (let i = 0; i < n && this.queue.length; i++) { const q = this.queue.pop()!; this.thumbs.set(q.k, this.draw(q.key, q.team, q.size)); }
    this.subs.forEach((f) => f());
  }
  private draw(key: string, team: Team, size: number) {
    const u = exhibit(key, team), v = new UnitView(u, false), g = v.root;
    g.traverse((o) => { if (o instanceof THREE.Mesh && o.material === MAT.glow) o.visible = false; });
    this.tScene.add(g);
    const box = new THREE.Box3().setFromObject(g), s = box.getSize(new THREE.Vector3()), c = box.getCenter(new THREE.Vector3()), foot = u.fm === 'w';
    const big = foot ? 1.95 : key.startsWith('w:') ? Math.max(s.z * 0.92, s.y * 1.3) : Math.max(s.z * 0.86, s.x * 0.86, s.y * 1.2), d = big / (2 * Math.tan((26 * Math.PI) / 360)) + big * 0.32;
    this.tCam.position.set(c.x + d * (foot ? 0.5 : 0.76), c.y + d * (foot ? 0.16 : 0.42), c.z + d * (foot ? 0.85 : 0.52));
    this.tCam.lookAt(c.x, c.y, c.z);
    this.rt.setSize(size, size);
    const r = this.r, old = r.getClearAlpha(), oc = r.getClearColor(new THREE.Color());
    r.setRenderTarget(this.rt); r.setClearColor(0x000000, 0); r.clear(); r.render(this.tScene, this.tCam);
    const px = new Uint8Array(size * size * 4);
    r.readRenderTargetPixels(this.rt, 0, 0, size, size, px);
    r.setRenderTarget(null); r.setClearColor(oc, old);
    g.removeFromParent();
    const cv = document.createElement('canvas'); cv.width = cv.height = size;
    const x = cv.getContext('2d')!, im = x.createImageData(size, size);
    for (let y = 0; y < size; y++) for (let i = 0; i < size; i++) {
      const a = ((size - 1 - y) * size + i) * 4, b = (y * size + i) * 4;
      for (let k = 0; k < 3; k++) im.data[b + k] = 255 * (px[a + k] / 255) ** (1 / 2.2);
      im.data[b + 3] = px[a + 3];
    }
    x.putImageData(im, 0, 0);
    void palOf;
    return cv.toDataURL();
  }
}
