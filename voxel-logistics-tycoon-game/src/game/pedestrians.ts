import * as THREE from "three";
import { blockCenter, CITIES } from "./world";
import { rng, shade } from "./voxel";

// Боты-горожане: ходят по тротуарам вокруг кварталов всех трёх городов.
// Все части тел (торс, голова, волосы, ноги, руки) — один InstancedMesh
// из единичного бокса: 170 человечков = 1 draw call вместо сотен мешей.
// Матрицы дальних пешеходов обновляются реже (стаггер по кадрам).
const COUNT = 170;
const PARTS = 7; // torso, head, hair, legL, legR, armL, armR
const HALF = 24; // половина стороны квадратного тротуара вокруг квартала (м)
const PERIM = 8 * HALF;

const SHIRTS = [0xc94f42, 0x3f6fb5, 0x3f9160, 0xe0a52e, 0x7a4fa3, 0xd9732f, 0x2f8f83, 0xd8d3c3, 0x44546a, 0xb54f6e, 0xe8e3d8, 0x5b7a3a];
const PANTS = [0x2b3440, 0x3a4a63, 0x1d2024, 0x6b5a43, 0x4a4f55, 0x71453a];
const SKIN = [0xf2c89b, 0xe0ac83, 0xc68642, 0x8d5524, 0xffdbac];
const HAIR = [0x2b2118, 0x4a3220, 0xb08d57, 0xd9d9d9, 0x141414, 0x7a4a26];

interface Ped {
  cx: number;
  cz: number;
  s: number;
  dir: 1 | -1;
  speed: number;
  phase: number;
  amp: number; // 0 = стоит, 1 = идёт
  pauseLeft: number;
  nextPause: number;
}

/** Позиция и направление на квадратной петле тротуара */
function onSquare(cx: number, cz: number, s: number, dir: number): [number, number, number] {
  const per = ((s % PERIM) + PERIM) % PERIM;
  const seg = Math.floor(per / (2 * HALF)) % 4;
  const t = per % (2 * HALF) - HALF;
  let x = 0, z = 0, dx = 0, dz = 0;
  if (seg === 0) { x = t; z = -HALF; dx = 1; }
  else if (seg === 1) { x = HALF; z = t; dz = 1; }
  else if (seg === 2) { x = -t; z = HALF; dx = -1; }
  else { x = -HALF; z = -t; dz = -1; }
  return [cx + x, cz + z, Math.atan2(dx * dir, dz * dir)];
}

const M = new THREE.Matrix4(), Q = new THREE.Quaternion(), E = new THREE.Euler(), V = new THREE.Vector3(), SV = new THREE.Vector3();
const COL = new THREE.Color();

export class Pedestrians {
  readonly mesh: THREE.InstancedMesh;
  private peds: Ped[] = [];
  private frame = 0;

  constructor() {
    const r = rng(777001);
    const geo = new THREE.BoxGeometry(1, 1, 1);
    const mat = new THREE.MeshLambertMaterial({ color: 0xffffff });
    this.mesh = new THREE.InstancedMesh(geo, mat, COUNT * PARTS);
    this.mesh.instanceMatrix.setUsage(THREE.DynamicDrawUsage);
    this.mesh.castShadow = true;
    this.mesh.frustumCulled = false;
    const blocks: [number, number][] = [];
    CITIES.forEach((_, c) => {
      for (let i = 0; i < 5; i++) for (let j = 0; j < 5; j++) blocks.push(blockCenter(c, i, j));
    });
    for (let i = 0; i < COUNT; i++) {
      const b = blocks[Math.floor(r() * blocks.length)];
      const ped: Ped = {
        cx: b[0], cz: b[1], s: r() * PERIM, dir: r() < 0.5 ? 1 : -1,
        speed: 1.05 + r() * 0.65, phase: r() * 6.28, amp: 1, pauseLeft: 0, nextPause: 6 + r() * 22,
      };
      this.peds.push(ped);
      const shirt = SHIRTS[Math.floor(r() * SHIRTS.length)];
      const pants = PANTS[Math.floor(r() * PANTS.length)];
      const skin = SKIN[Math.floor(r() * SKIN.length)];
      const hair = HAIR[Math.floor(r() * HAIR.length)];
      const colors = [shirt, skin, hair, pants, pants, shade(shirt, 0.88), shade(shirt, 0.88)];
      for (let p = 0; p < PARTS; p++) {
        COL.setHex(colors[p]);
        this.mesh.setColorAt(i * PARTS + p, COL);
      }
      if (r() < 0.45) this.hairless(i);
    }
    if (this.mesh.instanceColor) this.mesh.instanceColor.needsUpdate = true;
  }

  private hairless(i: number) {
    // волосы спрячем нулевым масштабом при первом обновлении (флаг в s не храним — просто scale 0 в put)
    (this.peds[i] as Ped & { noHair?: boolean }).noHair = true;
  }

  private put(idx: number, x: number, y: number, z: number, heading: number, swing: number, sx: number, sy: number, sz: number) {
    E.set(swing, heading, 0, "YXZ");
    Q.setFromEuler(E);
    M.compose(V.set(x, y, z), Q, SV.set(sx, sy, sz));
    this.mesh.setMatrixAt(idx, M);
  }

  update(dt: number, camX: number, camZ: number) {
    this.frame++;
    const peds = this.peds;
    for (let i = 0; i < peds.length; i++) {
      const p = peds[i];
      if (p.pauseLeft > 0) {
        p.pauseLeft -= dt;
        p.amp = Math.max(0, p.amp - dt * 3);
      } else {
        p.amp = Math.min(1, p.amp + dt * 3);
        p.s += p.dir * p.speed * dt;
        p.phase += dt * p.speed * 4.4;
        p.nextPause -= dt;
        if (p.nextPause <= 0) {
          p.pauseLeft = 1.5 + Math.random() * 3.5;
          p.nextPause = 7 + Math.random() * 24;
        }
      }
      const [x, z, h] = onSquare(p.cx, p.cz, p.s, p.dir);
      const dx = x - camX, dz = z - camZ;
      const far = dx * dx + dz * dz > 650 * 650;
      if (far && (this.frame + i) % 3 !== 0) continue; // дальних обновляем раз в 3 кадра
      const rx = Math.cos(h), rz = -Math.sin(h); // правый вектор (вправо от направления взгляда)
      const swing = Math.sin(p.phase) * 0.62 * p.amp;
      const bob = Math.abs(Math.sin(p.phase)) * 0.05 * p.amp;
      const base = i * PARTS;
      // торс и голова чуть качаются при ходьбе
      this.put(base, x, 1.11 + bob, z, h, 0, 0.52, 0.62, 0.28);
      this.put(base + 1, x, 1.58 + bob, z, h, 0, 0.3, 0.32, 0.3);
      const noHair = (p as Ped & { noHair?: boolean }).noHair;
      this.put(base + 2, x - Math.sin(h) * 0.02, 1.76 + bob, z - Math.cos(h) * 0.02, h, 0, noHair ? 0.001 : 0.34, noHair ? 0.001 : 0.1, noHair ? 0.001 : 0.34);
      // ноги: центр = бедро + повёрнутый вниз вектор длины 0.4
      for (let k = 0; k < 2; k++) {
        const sgn = k === 0 ? 1 : -1;
        const sw = (k === 0 ? swing : -swing);
        const hx = x + rx * 0.11 * sgn, hz = z + rz * 0.11 * sgn;
        const cy = 0.8 - 0.4 * Math.cos(sw), cx2 = hx - 0.4 * Math.sin(sw) * Math.sin(h), cz2 = hz - 0.4 * Math.sin(sw) * Math.cos(h);
        this.put(base + 3 + k, cx2, cy + bob * 0.4, cz2, h, sw, 0.16, 0.8, 0.18);
        // руки в противофазе одноимённой ноге
        const ax = x + rx * 0.36 * sgn, az = z + rz * 0.36 * sgn;
        const acy = 1.36 - 0.31 * Math.cos(-sw), acx = ax - 0.31 * Math.sin(-sw) * Math.sin(h), acz = az - 0.31 * Math.sin(-sw) * Math.cos(h);
        this.put(base + 5 + k, acx, acy + bob, acz, h, -sw, 0.13, 0.62, 0.15);
      }
    }
    this.mesh.instanceMatrix.needsUpdate = true;
  }
}
