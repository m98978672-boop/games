import * as THREE from 'three';
import { SCENERY, buildProp, buildStructure } from '../../models/buildings';
import type { Vox } from '../../models/kit';
import { BRIDGE_L, BRIDGE_W, CELL, DECK, HALF, LANE_X, N, WATER, hash, riverZ, type Prop, type Solid, type World } from '../world';
import { MAT, bake, groundTex, palOf, unitTex, waterTex } from './mesh';

/* цвета покрытий: порядок совпадает с перечислением G */
const TOP = [
  [0x727a58, 0x6c7453, 0x79805e], [0x958c63, 0x8e855c, 0x9c936a], [0xc0c8c6, 0xb7c0bf, 0xcad0ce], [0x73797a, 0x6a7071, 0x7c8282],
  [0x7d6a4d, 0x755f44, 0x857150], [0x6c614e, 0x665b49, 0x726751], [0x868a83, 0x80847d, 0x8b8f89], [0xa2936c, 0x9b8c66, 0xa89a74],
  [0x5d5d4f, 0x57574a, 0x646456], [0x3f3a33, 0x37322c, 0x47423a], [0x747e65, 0x6c7660, 0x7b846b], [0x5f6461, 0x595e5b, 0x656a67],
].map((r) => r.map((h) => new THREE.Color(h)));
const EARTH = new THREE.Color(0x6e5b43), STONE = new THREE.Color(0x676c6b), COLD = new THREE.Color(0x5f6362);
const CH = 30, NC = N / CH;

export class Land {
  group = new THREE.Group();
  private chunks: THREE.Mesh[] = [];
  private dirty = new Set<number>();
  private mat = new THREE.MeshLambertMaterial({ map: groundTex, vertexColors: true });

  constructor(private w: World) {
    for (let k = 0; k < NC * NC; k++) {
      const m = new THREE.Mesh(this.build(k % NC, Math.floor(k / NC)), this.mat);
      m.receiveShadow = true;
      this.chunks.push(m);
      this.group.add(m);
    }
  }

  private build(ci: number, cj: number) {
    const P: number[] = [], Nn: number[] = [], U: number[] = [], C: number[] = [], I: number[] = [], w = this.w, h = w.h;
    const at = (i: number, j: number) => (i < 0 || j < 0 || i >= N || j >= N ? -8 : h[j * N + i]);
    const quad = (v: number[][], n: number[], uv: number[][], c: THREE.Color, s: number[], flip = false) => {
      const o = P.length / 3;
      v.forEach((p, i) => { P.push(...p); Nn.push(...n); U.push(uv[i][0] / 16, uv[i][1] / 16); C.push(c.r * s[i], c.g * s[i], c.b * s[i]); });
      if (flip) I.push(o + 1, o + 2, o + 3, o + 1, o + 3, o); else I.push(o, o + 1, o + 2, o, o + 2, o + 3);
    };
    for (let j = cj * CH; j < (cj + 1) * CH; j++) for (let i = ci * CH; i < (ci + 1) * CH; i++) {
      const k = j * N + i, y = h[k], t = w.t[k], sh = w.shade[k], base = TOP[t][sh % 3], lum = 0.94 + (sh / 255) * 0.1;
      const x0 = i * CELL - HALF, z0 = j * CELL - HALF, x1 = x0 + CELL, z1 = z0 + CELL;
      // мягкие тени в углах у более высоких соседей
      const ao = (sx: number, sz: number) => { let n = 0; if (at(i + sx, j) > y) n += 1; if (at(i, j + sz) > y) n += 1; if (at(i + sx, j + sz) > y) n += 0.7; return lum * (1 - Math.min(2, n) * 0.13); };
      const a = ao(-1, 1), b = ao(1, 1), c = ao(1, -1), d = ao(-1, -1);
      quad([[x0, y, z1], [x1, y, z1], [x1, y, z0], [x0, y, z0]], [0, 1, 0], [[x0, z1], [x1, z1], [x1, z0], [x0, z0]], base, [a, b, c, d], a + c < b + d);
      const under = t === 2 || t === 10 ? COLD : t === 3 || t === 6 || t === 11 ? STONE : EARTH;
      const side = (n: number, p: (yy: number) => number[][], nr: number[], uv: (yy: number) => number[][]) => {
        if (n >= y) return;
        const m = Math.max(n, y - 1), q = p(y), r = p(m);
        quad([r[0], r[1], q[1], q[0]], nr, [uv(m)[0], uv(m)[1], uv(y)[1], uv(y)[0]], base, [0.84, 0.84, 0.95, 0.95]);
        if (n < m) { const e = p(n); quad([e[0], e[1], r[1], r[0]], nr, [uv(n)[0], uv(n)[1], uv(m)[1], uv(m)[0]], under, [0.7, 0.7, 0.95, 0.95]); }
      };
      side(at(i + 1, j), (yy) => [[x1, yy, z1], [x1, yy, z0]], [1, 0, 0], (yy) => [[z1, yy], [z0, yy]]);
      side(at(i - 1, j), (yy) => [[x0, yy, z0], [x0, yy, z1]], [-1, 0, 0], (yy) => [[z0, yy], [z1, yy]]);
      side(at(i, j + 1), (yy) => [[x0, yy, z1], [x1, yy, z1]], [0, 0, 1], (yy) => [[x0, yy], [x1, yy]]);
      side(at(i, j - 1), (yy) => [[x1, yy, z0], [x0, yy, z0]], [0, 0, -1], (yy) => [[x1, yy], [x0, yy]]);
    }
    const g = new THREE.BufferGeometry();
    g.setAttribute('position', new THREE.Float32BufferAttribute(P, 3));
    g.setAttribute('normal', new THREE.Float32BufferAttribute(Nn, 3));
    g.setAttribute('uv', new THREE.Float32BufferAttribute(U, 2));
    g.setAttribute('color', new THREE.Float32BufferAttribute(C, 3));
    g.setIndex(I);
    g.computeBoundingSphere();
    return g;
  }

  mark([i0, i1, j0, j1]: [number, number, number, number]) {
    for (let j = Math.floor((j0 - 1) / CH); j <= Math.floor((j1 + 1) / CH); j++) for (let i = Math.floor((i0 - 1) / CH); i <= Math.floor((i1 + 1) / CH); i++) if (i >= 0 && j >= 0 && i < NC && j < NC) this.dirty.add(j * NC + i);
  }

  /** перестраивает не больше одного куска за кадр и прячет дальние */
  update(cam: THREE.Vector3, far: number) {
    for (const k of this.dirty) {
      this.dirty.delete(k);
      const m = this.chunks[k];
      m.geometry.dispose();
      m.geometry = this.build(k % NC, Math.floor(k / NC));
      break;
    }
    const lim = far + 100;
    for (const m of this.chunks) { const s = m.geometry.boundingSphere!; m.visible = Math.hypot(s.center.x - cam.x, s.center.z - cam.z) - s.radius < lim; }
  }
  dispose() { for (const m of this.chunks) m.geometry.dispose(); this.mat.dispose(); this.group.removeFromParent(); }
}

const TREES = new Set(['spruce', 'fir', 'birch', 'oak', 'dry', 'bush']);
interface Slot { mesh: THREE.InstancedMesh; i: number; p: Prop }

/** Деревья, дома, мосты, вода, небо. Всё инстансами, сектора режутся по дальности. */
export class Scenery {
  group = new THREE.Group();
  time = { value: 0 };
  private slots = new Map<Prop, Slot>();
  private trees = new Map<number, Slot[]>();
  private falling: { s: Slot; t: number; dir: number }[] = [];
  private sectors: { m: THREE.InstancedMesh; x: number; z: number; tree: boolean }[] = [];
  private water: THREE.Mesh;
  private sky: THREE.Group;
  private clouds: THREE.InstancedMesh;
  private cl: { x: number; y: number; z: number; w: number; h: number; d: number; v: number }[] = [];
  private treeMat: THREE.MeshLambertMaterial;
  readonly sunDir = new THREE.Vector3(0.62, 0.62, 0.3).normalize();

  constructor(world: World) {
    const T = this.time;
    this.treeMat = new THREE.MeshLambertMaterial({ map: unitTex, vertexColors: true });
    this.treeMat.onBeforeCompile = (s) => {
      s.uniforms.uT = T;
      s.vertexShader = 'uniform float uT;\n' + s.vertexShader.replace('#include <begin_vertex>', `#include <begin_vertex>
        #ifdef USE_INSTANCING
          float kk = max(0., position.y - 1.4), ph = instanceMatrix[3][0] * .13 + instanceMatrix[3][2] * .11;
          transformed.x += sin(uT * 1.15 + ph) * kk * kk * .0065;
          transformed.z += cos(uT * .92 + ph * 1.3) * kk * kk * .0055;
        #endif`);
    };
    const by = new Map<string, Prop[]>();
    for (const p of world.props) { const k = `${p.id}|${Math.floor((p.x + HALF) / 200)}|${Math.floor((p.z + HALF) / 200)}`, a = by.get(k); if (a) a.push(p); else by.set(k, [p]); }
    const geo = new Map<string, THREE.BufferGeometry>(), M = new THREE.Matrix4(), Q = new THREE.Quaternion(), Y = new THREE.Vector3(0, 1, 0);
    for (const [k, list] of by) {
      const id = k.split('|')[0], team = list[0].z < 0 ? 0 : 1, gk = ['wall', 'bag', 'hog'].includes(id) ? id + team : id;
      if (!geo.has(gk)) geo.set(gk, gk === id ? bake(buildProp(id).v, SCENERY) : bake(buildStructure(id, team).v, palOf(team)));
      const tree = TREES.has(id), m = new THREE.InstancedMesh(geo.get(gk)!, tree ? this.treeMat : MAT.unit, list.length);
      list.forEach((p, i) => {
        m.setMatrixAt(i, M.compose(new THREE.Vector3(p.x, p.y - 0.05, p.z), Q.setFromAxisAngle(Y, p.yaw), new THREE.Vector3(p.s, p.s, p.s)));
        const s = { mesh: m, i, p };
        this.slots.set(p, s);
        if (tree && id !== 'bush') { const c = this.cell(p.x, p.z), a = this.trees.get(c); if (a) a.push(s); else this.trees.set(c, [s]); }
      });
      m.receiveShadow = true;
      m.computeBoundingSphere();
      this.group.add(m);
      this.sectors.push({ m, x: m.boundingSphere!.center.x, z: m.boundingSphere!.center.z, tree });
    }
    // мосты
    for (const [n, bx] of LANE_X.entries()) {
      const bz = riverZ(bx), v: Vox[] = [];
      const add = (x: number, y: number, z: number, w: number, h: number, d: number, c: string) => v.push({ r: 'hull', x, y: y + h / 2, z, w, h, d, c });
      for (let i = -6; i <= 6; i++) add(0, DECK - 0.5, i * (BRIDGE_L / 6.4), BRIDGE_W * 2, 0.5, BRIDGE_L / 6.5, n === 1 ? (i % 2 ? 'co' : 'c2') : i % 2 ? 'wd' : 'w2');
      for (const s of [-1, 1]) { add(s * BRIDGE_W, DECK, 0, 0.4, 1, BRIDGE_L * 2, n === 1 ? 'co' : 'wd'); for (let i = -3; i <= 3; i++) add(s * (BRIDGE_W - 1.4), -4, i * 7.6, 1.3, DECK + 3.6, 1.3, n === 1 ? 'c2' : 'tk'); }
      const m = new THREE.Mesh(bake(v, SCENERY), MAT.unit);
      m.position.set(bx, 0, bz); m.castShadow = m.receiveShadow = true;
      this.group.add(m);
    }
    this.water = new THREE.Mesh(new THREE.PlaneGeometry(HALF * 2, 170), new THREE.MeshLambertMaterial({ map: waterTex, color: 0x5c7a7a, transparent: true, opacity: 0.84 }));
    this.water.rotation.x = -Math.PI / 2;
    this.water.position.y = WATER - 0.3;
    this.water.receiveShadow = true;
    waterTex.repeat.set(HALF * 2 / 16, 170 / 16);
    this.group.add(this.water);

    // небо: градиент, квадратное солнце, кубические облака
    this.sky = new THREE.Group();
    const dome = new THREE.SphereGeometry(1500, 24, 14), pos = dome.attributes.position, c = new Float32Array(pos.count * 3), lo = new THREE.Color(0xc2c5b6), mid = new THREE.Color(0xa9b7b8), hi = new THREE.Color(0x8299a4), q = new THREE.Color();
    for (let i = 0; i < pos.count; i++) { const y = pos.getY(i) / 1500; if (y < 0.18) q.lerpColors(lo, mid, Math.max(0, y) / 0.18); else q.lerpColors(mid, hi, Math.min(1, (y - 0.18) / 0.6)); c.set([q.r, q.g, q.b], i * 3); }
    dome.setAttribute('color', new THREE.BufferAttribute(c, 3));
    this.sky.add(new THREE.Mesh(dome, new THREE.MeshBasicMaterial({ vertexColors: true, side: THREE.BackSide, fog: false, depthWrite: false })));
    for (const [s, o] of [[330, 0.1], [220, 0.16], [120, 0.95]]) {
      const sun = new THREE.Mesh(new THREE.PlaneGeometry(s, s), new THREE.MeshBasicMaterial({ color: 0xf6e8c4, transparent: true, opacity: o, fog: false, depthWrite: false }));
      sun.position.copy(this.sunDir).multiplyScalar(1380 - s * 0.05);
      sun.lookAt(0, 0, 0);
      this.sky.add(sun);
    }
    this.sky.renderOrder = -10;
    this.group.add(this.sky);
    for (let i = 0; i < 46; i++) {
      const x = (hash(i, 1, 200) - 0.5) * 2200, z = (hash(i, 2, 200) - 0.5) * 2200, y = 215 + hash(i, 3, 200) * 60, v = 1.6 + hash(i, 4, 200) * 2;
      for (let j = 0; j < 4; j++) this.cl.push({ x: x + (hash(i, j, 201) - 0.5) * 90, y: y + j * 3, z: z + (hash(i, j, 202) - 0.5) * 60, w: 40 + hash(i, j, 203) * 70, h: 9, d: 30 + hash(i, j, 204) * 40, v });
    }
    this.clouds = new THREE.InstancedMesh(new THREE.BoxGeometry(1, 1, 1), new THREE.MeshLambertMaterial({ color: 0xdadcd2, transparent: true, opacity: 0.78, fog: false, depthWrite: false }), this.cl.length);
    this.clouds.frustumCulled = false;
    this.group.add(this.clouds);
  }

  private cell(x: number, z: number) { return Math.floor((x + HALF) / 8) * 1000 + Math.floor((z + HALF) / 8); }

  /** машина валит дерево */
  crush(x: number, z: number, r: number, yaw: number): boolean {
    let hit = false;
    for (let a = -1; a <= 1; a++) for (let b = -1; b <= 1; b++) {
      const l = this.trees.get(this.cell(x + a * 8, z + b * 8));
      if (!l) continue;
      for (let i = l.length - 1; i >= 0; i--) if (Math.hypot(l[i].p.x - x, l[i].p.z - z) < r) { this.falling.push({ s: l[i], t: 0, dir: yaw }); l.splice(i, 1); hit = true; }
    }
    return hit;
  }

  solidGone(s: Solid) {
    const o = s.prop && this.slots.get(s.prop);
    if (!o) return;
    o.mesh.setMatrixAt(o.i, new THREE.Matrix4().makeScale(0, 0, 0));
    o.mesh.instanceMatrix.needsUpdate = true;
    if (s.kind === 'house') {
      const m = new THREE.Mesh(bake(buildProp('ruin').v, SCENERY), MAT.unit);
      m.position.set(s.x, s.y, s.z); m.rotation.y = s.prop!.yaw; m.receiveShadow = true; m.castShadow = true;
      this.group.add(m);
    }
  }

  update(dt: number, cam: THREE.Vector3, focus: THREE.Vector3, far: number) {
    this.time.value += dt;
    const t = this.time.value;
    waterTex.offset.set(t * 0.012, Math.sin(t * 0.2) * 0.04);
    this.water.position.y = WATER - 0.3 + Math.sin(t * 0.6) * 0.06;
    this.sky.position.set(cam.x, 0, cam.z);
    const M = new THREE.Matrix4();
    this.cl.forEach((c, i) => { c.x += c.v * dt; if (c.x > 1200) c.x -= 2400; this.clouds.setMatrixAt(i, M.makeScale(c.w, c.h, c.d).setPosition(c.x, c.y, c.z)); });
    this.clouds.instanceMatrix.needsUpdate = true;
    for (const s of this.sectors) {
      const d = Math.hypot(s.x - cam.x, s.z - cam.z);
      s.m.visible = d < far + 150;
      s.m.castShadow = Math.hypot(s.x - focus.x, s.z - focus.z) < 250;
    }
    const Q = new THREE.Quaternion(), Q2 = new THREE.Quaternion(), Y = new THREE.Vector3(0, 1, 0);
    for (let i = this.falling.length - 1; i >= 0; i--) {
      const f = this.falling[i], p = f.s.p;
      f.t += dt;
      const k = Math.min(1, f.t / 0.75), a = 1.5 * k * k;
      Q.setFromAxisAngle(new THREE.Vector3(Math.cos(f.dir), 0, -Math.sin(f.dir)), a).multiply(Q2.setFromAxisAngle(Y, p.yaw));
      f.s.mesh.setMatrixAt(f.s.i, M.compose(new THREE.Vector3(p.x, p.y - Math.max(0, f.t - 6) * 0.6, p.z), Q, new THREE.Vector3(p.s, p.s, p.s)));
      f.s.mesh.instanceMatrix.needsUpdate = true;
      if (f.t > 11) this.falling.splice(i, 1);
    }
  }
  dispose() { this.group.traverse((o) => { if (o instanceof THREE.InstancedMesh) o.dispose(); }); this.group.removeFromParent(); }
}
