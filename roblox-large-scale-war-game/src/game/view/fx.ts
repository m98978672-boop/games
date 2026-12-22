import * as THREE from 'three';
import type { WeaponDef } from '../../data/weapons';
import type { Shot } from '../sim';

const rr = (a: number, b: number) => a + Math.random() * (b - a);
const pick = <T,>(a: T[]) => a[Math.floor(Math.random() * a.length)];
const cols = (...h: number[]) => h.map((x) => new THREE.Color(x));
const FIRE = cols(0xfff0c8, 0xf6cf7c, 0xe39a45, 0xb65f2c), SMOKE = cols(0x57524b, 0x48443f, 0x6a655d, 0x3a3733), DIRT = cols(0x6e5b43, 0x5d4c38, 0x7c6a4e), PALE = cols(0xb9b7a8, 0xa5a294, 0xc8c6b8), METAL = cols(0x3a3d3e, 0x54585a, 0x2c2c2b), WET = cols(0xa9bcbc, 0x8fa6a7, 0xc3d0cf);
const SPARK = cols(0xffe2a0, 0xf2bd72), BLOOD = cols(0x7a4a3c, 0x6a3f33);

/** Кубики-частицы одной партии: один вызов отрисовки на всю войну */
class Pool {
  mesh: THREE.InstancedMesh;
  private n = 0;
  private a: Float32Array;
  constructor(private cap: number, mat: THREE.Material) {
    this.mesh = new THREE.InstancedMesh(new THREE.BoxGeometry(1, 1, 1), mat, cap);
    this.mesh.setColorAt(0, new THREE.Color(1, 1, 1));
    this.mesh.frustumCulled = false;
    this.mesh.count = 0;
    this.a = new Float32Array(cap * 16);
  }
  add(x: number, y: number, z: number, vx: number, vy: number, vz: number, life: number, s0: number, s1: number, c: THREE.Color, g = 0, drag = 0, floor = -99) {
    const i = this.n < this.cap ? this.n++ : Math.floor(Math.random() * this.cap);
    this.a.set([x, y, z, vx, vy, vz, life, life, s0, s1, c.r, c.g, c.b, g, drag, floor], i * 16);
  }
  update(dt: number) {
    const a = this.a, m = this.mesh.instanceMatrix.array as Float32Array, c = this.mesh.instanceColor!.array as Float32Array;
    let i = 0;
    while (i < this.n) {
      const o = i * 16;
      a[o + 6] -= dt;
      if (a[o + 6] <= 0) { this.n--; a.copyWithin(o, this.n * 16, this.n * 16 + 16); continue; }
      a[o + 4] -= a[o + 13] * dt;
      const k = 1 - Math.min(1, a[o + 14] * dt);
      a[o + 3] *= k; a[o + 5] *= k; if (a[o + 13] <= 0) a[o + 4] *= k;
      a[o] += a[o + 3] * dt; a[o + 1] += a[o + 4] * dt; a[o + 2] += a[o + 5] * dt;
      if (a[o + 1] < a[o + 15]) { a[o + 1] = a[o + 15]; a[o + 4] *= -0.35; a[o + 3] *= 0.6; a[o + 5] *= 0.6; }
      const t = 1 - a[o + 6] / a[o + 7], s = (a[o + 8] + (a[o + 9] - a[o + 8]) * t) * (t > 0.82 ? (1 - t) / 0.18 : 1), q = i * 16;
      m[q] = m[q + 5] = m[q + 10] = s; m[q + 15] = 1; m[q + 12] = a[o]; m[q + 13] = a[o + 1]; m[q + 14] = a[o + 2];
      c[i * 3] = a[o + 10]; c[i * 3 + 1] = a[o + 11]; c[i * 3 + 2] = a[o + 12];
      i++;
    }
    this.mesh.count = this.n;
    this.mesh.instanceMatrix.needsUpdate = true;
    this.mesh.instanceColor!.needsUpdate = true;
  }
}

const mkShots = (cap: number, w: number, l: number, mat: THREE.Material) => {
  const m = new THREE.InstancedMesh(new THREE.BoxGeometry(w, w, l), mat, cap);
  m.setColorAt(0, new THREE.Color(1, 1, 1));
  m.frustumCulled = false;
  m.count = 0;
  return m;
};

export class Fx {
  group = new THREE.Group();
  shake = 0;
  private hot = new Pool(700, new THREE.MeshBasicMaterial());
  private cold = new Pool(1500, new THREE.MeshLambertMaterial());
  private trace = mkShots(300, 0.09, 2.6, new THREE.MeshBasicMaterial());
  private shell = mkShots(120, 0.22, 1.3, new THREE.MeshBasicMaterial());
  private miss = mkShots(80, 0.26, 1.7, new THREE.MeshLambertMaterial());
  private flash: THREE.PointLight;
  private tc = [new THREE.Color(0xe6ece8), new THREE.Color(0xf0c274)];
  private body = new THREE.Color(0x9a9c90);
  private later: { t: number; f: () => void }[] = [];
  private puff = 0;

  constructor(lights = true) {
    this.flash = new THREE.PointLight(0xffc37a, 0, 70, 1.6);
    this.group.add(this.hot.mesh, this.cold.mesh, this.trace, this.shell, this.miss);
    if (lights) this.group.add(this.flash);
  }

  private burst(n: number, x: number, y: number, z: number, v: number, up: number, life: number, s0: number, s1: number, c: THREE.Color[], hot: boolean, g = 0, drag = 0, floor = -99) {
    const p = hot ? this.hot : this.cold;
    for (let i = 0; i < n; i++) {
      const a = Math.random() * 6.283, e = Math.random() * 1.5, r = v * rr(0.3, 1), ce = Math.cos(e);
      p.add(x + Math.cos(a) * s0 * 0.4, y + rr(0, s0 * 0.5), z + Math.sin(a) * s0 * 0.4, Math.cos(a) * ce * r, Math.sin(e) * r + up * rr(0.4, 1), Math.sin(a) * ce * r, life * rr(0.6, 1), s0 * rr(0.6, 1.2), s1 * rr(0.7, 1.2), pick(c), g, drag, floor);
    }
  }

  boom(x: number, y: number, z: number, size: number, kind: 'he' | 'dirt' | 'air' | 'base' | 'water', near: number) {
    const q = near > 320 ? 0.5 : 1, s = size;
    if (kind === 'water') { this.burst(16 * s * q, x, 0, z, 3 * s, 13 + 5 * s, 1.1, 0.5 * s, 0.1, WET, false, 22); return; }
    if (s < 0.6) { this.burst(4, x, y, z, 5, 2, 0.22, 0.5, 0, FIRE, true); this.burst(4, x, y, z, 5, 5, 0.6, 0.22, 0.1, kind === 'dirt' ? DIRT : METAL, false, 18, 0, y - 0.4); return; }
    this.burst((8 + 7 * s) * q, x, y + 0.3 * s, z, 6 + 5.5 * s, 3, 0.34 + 0.11 * s, 0.9 + 0.7 * s, 0, FIRE, true, 0, 3.4);
    this.burst((5 + 6 * s) * q, x, y + 0.5 * s, z, 2.2 + 2 * s, 3 + 1.1 * s, 1.5 + 0.5 * s, 0.8 + 0.55 * s, 1.2 + 0.75 * s, SMOKE, false, 0, 1.6);
    if (kind !== 'air') {
      this.burst((6 + 6 * s) * q, x, y + 0.2, z, 5 + 3.4 * s, 9 + 3 * s, 1.5, 0.26 + 0.12 * s, 0.2, kind === 'dirt' ? DIRT : kind === 'base' ? PALE : METAL, false, 21, 0, y - 0.2);
      for (let i = 0; i < 9 * q; i++) { const a = Math.random() * 6.283, v = 9 + 4 * s; this.cold.add(x, y + 0.4, z, Math.cos(a) * v, 0.6, Math.sin(a) * v, 0.7 + 0.12 * s, 0.7 + 0.3 * s, 1 + 0.5 * s, pick(DIRT), 0, 3); }
    }
    if (near < 260) this.shake = Math.min(1.5, this.shake + (s * 16) / (near + 22));
    if (s * 150 > near && this.flash.parent) { this.flash.position.set(x, y + 3, z); this.flash.intensity = 260 * s; this.flash.distance = 40 + 22 * s; }
    if (kind === 'base' && s > 5) this.mushroom(x, y, z);
  }

  /** гибель штаба: серия подрывов и столб дыма с шапкой */
  private mushroom(x: number, y: number, z: number) {
    for (let i = 0; i < 15; i++) this.later.push({ t: i * 0.26 + 0.2, f: () => this.boom(x + rr(-17, 17), y + rr(0, 9), z + rr(-14, 14), rr(2.4, 4.4), 'he', 60) });
    for (let i = 0; i < 26; i++) this.later.push({ t: 0.3 + i * 0.12, f: () => {
      const h = i * 2.6;
      this.burst(4, x, y + h, z, 2.4, 9, 7, 6, 8, SMOKE, false, 0, 0.5);
      if (i > 15) this.burst(9, x, y + 46, z, 15, 3, 8, 8, 11, SMOKE, false, 0, 0.7);
      if (i < 14) this.burst(5, x, y + h * 0.7, z, 5, 8, 1.1, 5, 1, FIRE, true, 0, 1);
    } });
  }

  shot(w: WeaponDef, x: number, y: number, z: number, dx: number, dy: number, dz: number, near: number) {
    const big = w.cat === 'cannon' || w.cat === 'howitzer';
    if (w.kind === 'f') { for (let i = 0; i < 2; i++) this.hot.add(x, y, z, dx * 30 + rr(-3, 3), dy * 30 + rr(-1, 3), dz * 30 + rr(-3, 3), rr(0.5, 0.95), 0.4, 2, pick(FIRE), 3, 1); return; }
    if (w.kind === 'd') return;
    const n = big ? 9 : near > 160 ? 1 : 2, k = big ? 1 + w.dmg / 700 : 0.32 + Math.min(0.5, w.dmg / 160);
    for (let i = 0; i < n; i++) { const v = rr(2, big ? 15 : 8); this.hot.add(x + dx * 0.4, y + dy * 0.4, z + dz * 0.4, dx * v + rr(-2, 2) * k, dy * v + rr(-1, 2) * k, dz * v + rr(-2, 2) * k, big ? 0.16 : 0.06, k * 0.9, 0.05, pick(FIRE)); }
    if (big || w.kind === 'm' || w.kind === 'r' || w.kind === 'k') {
      for (let i = 0; i < (big ? 10 : 5); i++) this.cold.add(x, y, z, dx * rr(3, 13) + rr(-2, 2), dy * 5 + rr(0.4, 2), dz * rr(3, 13) + rr(-2, 2), rr(0.7, 1.5), 0.6 * k, 1.5 * k, pick(PALE), 0, 2.6);
      if (w.kind !== 's') for (let i = 0; i < 4; i++) this.cold.add(x - dx * 2, y - dy * 2, z - dz * 2, -dx * rr(4, 12) + rr(-1, 1), rr(0, 1), -dz * rr(4, 12) + rr(-1, 1), rr(0.5, 1), 0.5, 1.4, pick(PALE), 0, 3);
      if (big && near < 200) { this.shake = Math.min(1.2, this.shake + 6 / (near + 16)); if (this.flash.parent && near < 90) { this.flash.position.set(x, y + 1, z); this.flash.intensity = 180; this.flash.distance = 34; } }
    }
  }

  hit(x: number, y: number, z: number, kind: 'metal' | 'dirt' | 'flesh' | 'stone', near: number) {
    if (near > 210) return;
    if (kind === 'metal') this.burst(3, x, y, z, 7, 3, 0.22, 0.16, 0, SPARK, true, 12);
    else if (kind === 'flesh') this.burst(3, x, y, z, 2.6, 2, 0.4, 0.15, 0.08, BLOOD, false, 14);
    else this.burst(2, x, y, z, 2.6, 4, 0.45, 0.2, 0.3, kind === 'stone' ? PALE : DIRT, false, 10);
  }

  smoke(x: number, y: number, z: number, s: number, dark = true) { this.cold.add(x + rr(-0.4, 0.4), y, z + rr(-0.4, 0.4), rr(-0.5, 0.9), rr(2, 3.6), rr(-0.5, 0.5), rr(1.6, 3.2), 0.45 * s, 1.7 * s, pick(dark ? SMOKE : PALE), 0, 0.3); }
  fire(x: number, y: number, z: number, s: number) { this.hot.add(x + rr(-0.6, 0.6) * s, y, z + rr(-0.6, 0.6) * s, rr(-0.4, 0.4), rr(2, 4), rr(-0.4, 0.4), rr(0.3, 0.7), 0.7 * s, 0.1, pick(FIRE)); }
  dust(x: number, y: number, z: number, c: THREE.Color, s = 1) { this.cold.add(x + rr(-0.5, 0.5), y + 0.2, z + rr(-0.5, 0.5), rr(-1, 1), rr(0.6, 1.5), rr(-1, 1), rr(0.6, 1.3), 0.3 * s, 0.95 * s, c, 0, 1); }
  spark(x: number, y: number, z: number) { this.burst(4, x, y, z, 3, 3, 0.4, 0.13, 0, SPARK, true, 12); }
  flares(x: number, y: number, z: number, vx: number, vz: number) { for (let i = 0; i < 8; i++) this.hot.add(x, y, z, vx * 0.5 + rr(-14, 14), rr(-2, 5), vz * 0.5 + rr(-14, 14), rr(1, 1.8), 0.6, 0.15, pick(SPARK), 7); }

  private o = new THREE.Object3D();
  private z = new THREE.Vector3(0, 0, 1);
  private d = new THREE.Vector3();
  shots(list: Shot[], dt: number, lift: number) {
    let a = 0, b = 0, c = 0;
    const o = this.o, puff = (this.puff += dt) > 0.028;
    if (puff) this.puff = 0;
    for (const s of list) {
      const k = s.w.kind;
      if (k === 'f') continue;
      this.d.set(s.vx, s.vy, s.vz).normalize();
      o.position.set(s.x, s.y, s.z);
      o.quaternion.setFromUnitVectors(this.z, this.d);
      const fat = k === 'd' ? 1.4 + s.w.dmg / 900 : k === 'm' ? 0.7 + (s.w.s.cal ?? 0.2) * 1.8 : 1;
      if (k === 'b') { if (a >= 300) continue; o.scale.set(lift * (s.w.dmg > 40 ? 1.7 : 1), lift * (s.w.dmg > 40 ? 1.7 : 1), 1); o.updateMatrix(); this.trace.setMatrixAt(a, o.matrix); this.trace.setColorAt(a++, this.tc[s.team]); }
      else if (k === 's' || k === 'a') { if (b >= 120) continue; o.scale.set(lift, lift, 1); o.updateMatrix(); this.shell.setMatrixAt(b, o.matrix); this.shell.setColorAt(b++, FIRE[1]); }
      else {
        if (c >= 80) continue;
        o.scale.set(fat, fat, fat); o.updateMatrix(); this.miss.setMatrixAt(c, o.matrix); this.miss.setColorAt(c++, this.body);
        if (puff && k !== 'd') { this.hot.add(s.x - this.d.x * fat, s.y - this.d.y * fat, s.z - this.d.z * fat, 0, 0, 0, 0.09, 0.5 * fat, 0.2, FIRE[1]); this.cold.add(s.x - this.d.x * 1.6 * fat, s.y - this.d.y * 1.6 * fat, s.z - this.d.z * 1.6 * fat, rr(-0.4, 0.4), rr(0, 0.7), rr(-0.4, 0.4), rr(0.7, 1.4), 0.36 * fat, 0.85 * fat, pick(PALE)); }
      }
    }
    for (const [m, n] of [[this.trace, a], [this.shell, b], [this.miss, c]] as [THREE.InstancedMesh, number][]) { m.count = n; m.instanceMatrix.needsUpdate = true; m.instanceColor!.needsUpdate = true; }
  }

  update(dt: number) {
    for (let i = this.later.length - 1; i >= 0; i--) if ((this.later[i].t -= dt) <= 0) { const f = this.later[i].f; this.later.splice(i, 1); f(); }
    this.hot.update(dt);
    this.cold.update(dt);
    this.flash.intensity *= Math.max(0, 1 - dt * 9);
    this.shake *= Math.max(0, 1 - dt * 5);
  }
  clear() { this.later = []; }
}
