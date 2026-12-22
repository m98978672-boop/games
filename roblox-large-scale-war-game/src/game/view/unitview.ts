import * as THREE from 'three';
import type { Unit } from '../sim';
import { MAT, geosOf, palOf } from './mesh';

const TOSS = new Set(['lt', 'mbt', 'ht', 'spg', 'ifv', 'spaag']);

/** Живая модель: колёса, башня, откат, перезарядка, винты, ракеты на направляющих, гибель */
export class UnitView {
  root = new THREE.Group();
  private p = new Map<string, THREE.Mesh>();
  private base = new Map<string, THREE.Vector3>();
  private wheels: THREE.Mesh[] = [];
  private spin = 0;
  private walk = Math.random() * 6;
  private miss: THREE.Mesh[] = [];
  private flames: THREE.Mesh[] = [];
  private burnt = false;
  private missWs = -1;
  private wheelR = 0.4;

  constructor(u: Unit, shadow = true) {
    const m = u.model, pal = palOf(u.team), geos = geosOf(m, pal);
    for (const r of new Set(['hull', ...geos.keys()])) {
      const g = geos.get(r), mesh = new THREE.Mesh(g ?? new THREE.BufferGeometry(), r.startsWith('flame') ? MAT.glow : MAT.unit);
      mesh.castShadow = shadow && !/^(wheel|m\d|flame|leg)/.test(r);
      mesh.receiveShadow = shadow;
      this.p.set(r, mesh);
    }
    for (const [r, mesh] of this.p) {
      const piv = m.piv[r] ?? [0, 0, 0];
      if (r === 'hull') { this.root.add(mesh); this.base.set(r, new THREE.Vector3()); continue; }
      const par = m.par[r] ?? 'hull', pp = m.piv[par] ?? [0, 0, 0];
      (this.p.get(par) ?? this.p.get('hull')!).add(mesh);
      const pos = new THREE.Vector3(piv[0] - pp[0], piv[1] - pp[1], piv[2] - pp[2]);
      mesh.position.copy(pos);
      this.base.set(r, pos);
      if (r.startsWith('wheel')) { this.wheels.push(mesh); this.wheelR = Math.max(0.3, piv[1]); }
      if (/^m\d/.test(r)) this.miss.push(mesh);
      if (r.startsWith('flame')) this.flames.push(mesh);
    }
    this.missWs = u.ws.findIndex((w) => ['m', 'k', 'd', 'x'].includes(w.d.kind) || w.d.id === 'nar' || !!w.d.s.tube);
    this.root.rotation.order = 'YXZ';
  }

  private set(r: string, f: (o: THREE.Mesh) => void) { const o = this.p.get(r); if (o) f(o); }

  update(u: Unit, dt: number, t: number, far = false) {
    const R = this.root;
    R.position.set(u.x, u.y, u.z);
    R.rotation.set(-u.pitch, u.yaw, u.roll);
    if (u.dead) { this.dying(u); if (!u.falling) return; }
    if (u.kind === 'str') R.scale.y = Math.max(0.05, u.built);
    if (!far && this.wheels.length) {
      this.spin += (u.speed * dt) / this.wheelR;
      for (const w of this.wheels) w.rotation.x = this.spin;
    }
    const w = u.ws[u.wi], rl = w && w.rl > 0 ? 1 - w.rl / w.d.reload : 0, dip = rl > 0 ? Math.sin(rl * Math.PI) : 0;
    this.set('turret', (o) => { o.rotation.y = u.ty; });
    this.set('gun', (o) => {
      const b = this.base.get('gun')!, heavy = w && (w.d.cat === 'cannon' || w.d.cat === 'howitzer');
      const pose = this.miss.length && w?.d.kind === 'k' ? -dip * u.tp : heavy ? dip * 0.1 : -dip * 0.16;
      o.rotation.x = -(u.tp + pose);
      const k = u.recoil * (heavy ? 0.62 : 0.14);
      o.position.set(b.x, b.y + Math.sin(u.tp) * -k, b.z - Math.cos(u.tp) * k);
    });
    // раскачка корпуса от выстрела
    if (u.recoil > 0 && w && w.d.dmg > 200 && u.fm === 'g') R.rotation.x -= u.recoil * 0.045;
    for (const r of ['rotor', 'rotor2', 'rotor0', 'rotor1', 'rotor3']) this.set(r, (o) => { o.rotation.y += (r === 'rotor2' || r === 'rotor1' ? -1 : 1) * 24 * dt * (u.dead ? 0.4 : 1); });
    this.set('tail', (o) => { o.rotation.x += 34 * dt; });
    for (const r of ['prop0', 'prop1', 'prop2', 'prop3']) this.set(r, (o) => { o.rotation.z += (8 + u.speed * 0.6) * dt; });
    this.set('radar', (o) => { o.rotation.y = t * (u.kind === 'bld' ? 0.5 : 1.3) + u.id; });
    this.set('flag', (o) => { o.rotation.y = Math.sin(t * 1.4 + u.id) * 0.28; o.scale.x = 0.96 + Math.sin(t * 2.3 + u.id) * 0.04; });
    this.set('gear', (o) => { const s = u.taxi || (u.fm === 'p' && !u.air && u.speed < 5) ? 1 : 0; o.scale.y += (s - o.scale.y) * Math.min(1, dt * 2); o.visible = o.scale.y > 0.05; });
    for (const f of this.flames) { f.scale.z = (0.4 + 0.8 * Math.min(1, u.speed / (u.spd || 1))) * (0.8 + Math.random() * 0.4); f.visible = u.speed > 8; }
    if (this.miss.length && this.missWs >= 0) {
      const s = u.ws[this.missWs], n = this.miss.length, have = s.rl > 0 ? Math.floor((1 - s.rl / s.d.reload) * (n + 0.99)) : Math.ceil((s.ammo / s.d.mag) * n);
      this.miss.forEach((o, i) => {
        const on = i < have;
        if (on && !o.visible) o.scale.set(1, 1, 0.1);
        o.visible = on;
        if (o.scale.z < 1) o.scale.z = Math.min(1, o.scale.z + dt * 3);
      });
    }
    if (u.fm === 'w') {
      this.walk += u.speed * dt * 1.75;
      const a = Math.sin(this.walk) * Math.min(0.8, u.speed * 0.14), idle = Math.sin(t * 1.7 + u.id) * 0.02;
      this.set('legL', (o) => { o.rotation.x = u.alt > 0 ? 0.5 : a; });
      this.set('legR', (o) => { o.rotation.x = u.alt > 0 ? -0.3 : -a; });
      const tense = t - u.shotAt < 1.6 || u.ctl ? 0 : 0.34;
      this.set('arms', (o) => {
        o.rotation.x = -u.tp + tense + idle + dip * 0.75 - u.recoil * 0.07;
        o.rotation.z = dip * 0.24;
        o.position.z = -u.recoil * 0.07;
      });
      R.position.y += Math.abs(Math.sin(this.walk)) * Math.min(0.09, u.speed * 0.013);
    }
    if (u.key === 'worker') this.set('gun', (o) => { o.rotation.x = -0.5 - Math.abs(Math.sin(t * 3.1 + u.id)) * 0.9; });
  }

  private dying(u: Unit) {
    const R = this.root, d = u.deadT;
    if (!this.burnt && u.kind !== 'inf') {
      this.burnt = true;
      for (const [r, o] of this.p) { if (r.startsWith('flame')) o.visible = false; else o.material = MAT.burnt; }
    }
    if (u.kind === 'inf') {
      const k = Math.min(1, d / 0.45), e = k * k * (3 - 2 * k), side = u.id % 2 ? 1 : -1;
      R.rotation.set(-1.52 * e, u.yaw, side * 0.3 * e);
      R.position.y = u.y + 0.2 * e - Math.max(0, d - 5) * 0.5;
      this.set('arms', (o) => { o.rotation.x = -1.2 * e; });
      this.set('legL', (o) => { o.rotation.x = 0.35 * e; });
      return;
    }
    if (u.kind === 'bld' || u.kind === 'str') {
      const k = Math.min(1, d / 1.6);
      R.scale.set(1 + 0.05 * k, 1 - 0.76 * k * k, 1 + 0.05 * k);
      R.rotation.z = Math.sin(d * 40) * 0.012 * (1 - k);
      if (u.kind === 'str') R.position.y -= Math.max(0, d - 9) * 0.4;
      return;
    }
    if (u.falling) return;
    if (u.veh && TOSS.has(u.veh.cls)) {
      const T = Math.min(d, 0.94), b = this.base.get('turret');
      if (b) this.set('turret', (o) => { o.position.set(b.x + T * 1.9 * (u.id % 2 ? 1 : -1), b.y + 9.2 * T - 10.6 * T * T, b.z - T * 1.4); o.rotation.set(T * 1.1, u.ty + T * 2.4, T * 0.5 * (u.id % 2 ? 1 : -1)); });
    } else if (u.veh?.cls === 'moto') R.rotation.z = Math.min(1.35, d * 5);
    this.set('gun', (o) => { o.rotation.x = Math.min(0.24, d * 0.6); });
    R.position.y = u.y - Math.max(0, d - 9.5) * 0.7;
  }

  dispose() { this.root.removeFromParent(); }
}
