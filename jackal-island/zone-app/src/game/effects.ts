import * as THREE from "three";

interface Particle {
  pos: THREE.Vector3;
  vel: THREE.Vector3;
  rot: THREE.Euler;
  quat: THREE.Quaternion | null;
  spin: THREE.Vector3;
  size: THREE.Vector3;
  color: THREE.Color;
  age: number;
  life: number;
  gravity: number;
  drag: number;
  floor: number;
  shrink: boolean;
  grow: number;
}

type Spawn = {
  pos: THREE.Vector3;
  vel?: THREE.Vector3;
  size: number | THREE.Vector3;
  color: THREE.ColorRepresentation;
  life: number;
  gravity?: number;
  drag?: number;
  floor?: number;
  shrink?: boolean;
  grow?: number;
  spin?: number;
  quat?: THREE.Quaternion;
};

const rand = (a: number, b: number) => a + Math.random() * (b - a);
const pickOne = <T>(list: T[]) => list[Math.floor(Math.random() * list.length)];

class Pool {
  readonly mesh: THREE.InstancedMesh;
  private items: Particle[] = [];
  private m = new THREE.Matrix4();
  private q = new THREE.Quaternion();
  private s = new THREE.Vector3();

  constructor(scene: THREE.Scene, mat: THREE.Material, private max: number, cast = false) {
    const geo = new THREE.BoxGeometry(1, 1, 1);
    this.mesh = new THREE.InstancedMesh(geo, mat, max);
    this.mesh.frustumCulled = false;
    this.mesh.castShadow = cast;
    const white = new THREE.Color(1, 1, 1);
    for (let i = 0; i < max; i++) this.mesh.setColorAt(i, white);
    this.mesh.count = 0;
    this.mesh.instanceMatrix.setUsage(THREE.DynamicDrawUsage);
    scene.add(this.mesh);
  }

  spawn(o: Spawn) {
    if (this.items.length >= this.max) this.items.shift();
    const size = typeof o.size === "number" ? new THREE.Vector3(o.size, o.size, o.size) : o.size.clone();
    const spin = o.spin ?? 0;
    this.items.push({
      pos: o.pos.clone(),
      vel: o.vel?.clone() ?? new THREE.Vector3(),
      rot: new THREE.Euler(),
      quat: o.quat?.clone() ?? null,
      spin: new THREE.Vector3(rand(-spin, spin), rand(-spin, spin), rand(-spin, spin)),
      size,
      color: new THREE.Color(o.color),
      age: 0,
      life: o.life,
      gravity: o.gravity ?? 0,
      drag: o.drag ?? 0,
      floor: o.floor ?? -1e9,
      shrink: o.shrink ?? true,
      grow: o.grow ?? 0,
    });
  }

  update(dt: number) {
    let n = 0;
    const alive: Particle[] = [];
    for (const p of this.items) {
      p.age += dt;
      if (p.age >= p.life) continue;
      alive.push(p);
      p.vel.y -= p.gravity * dt;
      if (p.drag) p.vel.multiplyScalar(Math.exp(-p.drag * dt));
      p.pos.addScaledVector(p.vel, dt);
      if (p.pos.y < p.floor) {
        p.pos.y = p.floor;
        p.vel.y *= -0.3;
        p.vel.x *= 0.55;
        p.vel.z *= 0.55;
        p.spin.multiplyScalar(0.4);
        if (Math.abs(p.vel.y) < 0.3) {
          p.vel.set(0, 0, 0);
          p.spin.set(0, 0, 0);
          p.gravity = 0;
        }
      }
      p.rot.x += p.spin.x * dt;
      p.rot.y += p.spin.y * dt;
      p.rot.z += p.spin.z * dt;
      let k = 1 + p.grow * p.age;
      if (p.shrink) k *= Math.min(1, (1 - p.age / p.life) * 2);
      this.s.copy(p.size).multiplyScalar(k);
      if (p.quat) this.q.copy(p.quat);
      else this.q.setFromEuler(p.rot);
      this.m.compose(p.pos, this.q, this.s);
      this.mesh.setMatrixAt(n, this.m);
      this.mesh.setColorAt(n, p.color);
      n++;
    }
    this.items = alive;
    this.mesh.count = n;
    this.mesh.instanceMatrix.needsUpdate = true;
    if (this.mesh.instanceColor) this.mesh.instanceColor.needsUpdate = true;
  }
}

interface Dropped {
  mesh: THREE.Mesh;
  vel: THREE.Vector3;
  spin: THREE.Vector3;
  life: number;
  floor: number;
}

export class Effects {
  private solid: Pool;
  private glow: Pool;
  private tracers: Pool;
  private casings: Pool;
  private dropped: Dropped[] = [];
  private xAxis = new THREE.Vector3(1, 0, 0);

  constructor(private scene: THREE.Scene) {
    this.solid = new Pool(scene, new THREE.MeshLambertMaterial(), 1400);
    this.casings = new Pool(scene, new THREE.MeshLambertMaterial({ emissive: 0x221500 }), 260);
    this.glow = new Pool(
      scene,
      new THREE.MeshBasicMaterial({ transparent: true, blending: THREE.AdditiveBlending, depthWrite: false }),
      700,
    );
    this.tracers = new Pool(
      scene,
      new THREE.MeshBasicMaterial({ transparent: true, blending: THREE.AdditiveBlending, depthWrite: false }),
      220,
    );
  }

  muzzleFlash(pos: THREE.Vector3, dir: THREE.Vector3, scale = 1) {
    const up = new THREE.Vector3(0, 1, 0);
    const side = new THREE.Vector3().crossVectors(dir, up).normalize();
    this.glow.spawn({ pos: pos.clone().addScaledVector(dir, 0.14 * scale), size: 0.3 * scale, color: 0xfff1a0, life: 0.07, shrink: false });
    for (const [v, s] of [
      [up, 1],
      [up, -1],
      [side, 1],
      [side, -1],
    ] as const) {
      this.glow.spawn({
        pos: pos.clone().addScaledVector(v, s * 0.2 * scale).addScaledVector(dir, 0.08),
        size: rand(0.1, 0.18) * scale,
        color: 0xff9a20,
        life: 0.06,
      });
    }
    this.glow.spawn({ pos: pos.clone().addScaledVector(dir, 0.42 * scale), size: 0.2 * scale, color: 0xffb030, life: 0.05 });
    this.glow.spawn({ pos: pos.clone().addScaledVector(dir, 0.62 * scale), size: 0.11 * scale, color: 0xff7010, life: 0.05 });
  }

  smoke(pos: THREE.Vector3, count: number, scale = 1, dir?: THREE.Vector3) {
    for (let i = 0; i < count; i++) {
      const vel = new THREE.Vector3(rand(-0.3, 0.3), rand(0.3, 0.9), rand(-0.3, 0.3));
      if (dir) vel.addScaledVector(dir, rand(0.6, 2.2));
      this.solid.spawn({
        pos,
        vel,
        size: rand(0.08, 0.16) * scale,
        color: pickOne([0xd8d8d8, 0xbcbcbc, 0xeeeeee]),
        life: rand(0.45, 0.95),
        drag: 1.8,
        gravity: -0.35,
        grow: 0.9,
        spin: 1.5,
      });
    }
  }

  casing(pos: THREE.Vector3, vel: THREE.Vector3, floor: number, kind: "brass" | "shell" | "big", scale = 1) {
    const size =
      kind === "shell"
        ? new THREE.Vector3(0.27, 0.12, 0.12)
        : kind === "big"
          ? new THREE.Vector3(0.24, 0.085, 0.085)
          : new THREE.Vector3(0.14, 0.06, 0.06);
    size.multiplyScalar(scale);
    this.casings.spawn({
      pos,
      vel: vel.clone().add(new THREE.Vector3(rand(-0.4, 0.4), rand(-0.3, 0.5), rand(-0.3, 0.3))),
      size,
      color: kind === "shell" ? 0xc0392b : 0xe6b642,
      life: 2.6,
      gravity: 14,
      floor: floor + size.y / 2,
      spin: 14,
      shrink: true,
    });
  }

  tracer(from: THREE.Vector3, to: THREE.Vector3, color: THREE.ColorRepresentation, thickness = 0.05, speed = 70) {
    const dir = to.clone().sub(from);
    const dist = dir.length();
    dir.normalize();
    const len = Math.min(1.4, dist * 0.5);
    const q = new THREE.Quaternion().setFromUnitVectors(this.xAxis, dir);
    this.tracers.spawn({
      pos: from.clone().addScaledVector(dir, len / 2),
      vel: dir.clone().multiplyScalar(speed),
      size: new THREE.Vector3(len, thickness, thickness),
      color,
      life: Math.max(0.02, (dist - len) / speed),
      quat: q,
      shrink: false,
    });
  }

  beam(from: THREE.Vector3, to: THREE.Vector3) {
    const dir = to.clone().sub(from);
    const dist = dir.length();
    dir.normalize();
    const q = new THREE.Quaternion().setFromUnitVectors(this.xAxis, dir);
    this.tracers.spawn({
      pos: from.clone().addScaledVector(dir, dist / 2),
      size: new THREE.Vector3(dist, 0.035, 0.035),
      color: 0x8fdcff,
      life: 0.22,
      quat: q,
    });
  }

  impact(pos: THREE.Vector3, colors: string[], count: number, floor: number) {
    for (let i = 0; i < count; i++) {
      this.solid.spawn({
        pos,
        vel: new THREE.Vector3(rand(-2.2, 1.2), rand(0.5, 3.4), rand(-1.8, 1.8)),
        size: rand(0.07, 0.15),
        color: pickOne(colors),
        life: rand(0.5, 1.1),
        gravity: 11,
        floor,
        spin: 9,
      });
    }
    this.glow.spawn({ pos, size: 0.24, color: 0xfff6c0, life: 0.07 });
  }

  poof(pos: THREE.Vector3) {
    for (let i = 0; i < 26; i++) {
      this.solid.spawn({
        pos: pos.clone().add(new THREE.Vector3(rand(-0.8, 0.8), rand(-1.4, 0.8), rand(-0.6, 0.6))),
        vel: new THREE.Vector3(rand(-0.7, 0.7), rand(0.2, 1.4), rand(-0.7, 0.7)),
        size: rand(0.14, 0.34),
        color: pickOne([0xffffff, 0xdddddd, 0xc4c4c4]),
        life: rand(0.5, 1.0),
        drag: 1.4,
        gravity: -0.4,
        spin: 2,
      });
    }
  }

  explosion(center: THREE.Vector3, floor: number) {
    // pushed towards the viewer so the fireball isn't hidden inside the target
    const pos = center.clone();
    pos.z += 0.7;
    this.glow.spawn({ pos, size: 1.8, color: 0xffc458, life: 0.14 });
    for (let i = 0; i < 64; i++) {
      const dir = new THREE.Vector3(rand(-1, 1), rand(-0.6, 1), rand(-1, 1)).normalize();
      this.glow.spawn({
        pos: pos.clone().addScaledVector(dir, rand(0.3, 1.1)),
        vel: dir.multiplyScalar(rand(3, 8)),
        size: rand(0.3, 0.75),
        color: pickOne([0xd89a10, 0xd85a08, 0xb8340a, 0xe8d070]),
        life: rand(0.25, 0.7),
        drag: 5,
        spin: 4,
      });
    }
    for (let i = 0; i < 40; i++) {
      this.solid.spawn({
        pos: pos.clone().add(new THREE.Vector3(rand(-0.5, 0.5), rand(-0.5, 0.5), rand(-0.5, 0.5))),
        vel: new THREE.Vector3(rand(-2.4, 2.4), rand(0.3, 3), rand(-2.4, 2.4)),
        size: rand(0.22, 0.55),
        color: pickOne([0x4a4a4a, 0x6a6a6a, 0x8a8a8a, 0x333333]),
        life: rand(0.8, 1.9),
        drag: 2.4,
        gravity: -0.6,
        grow: 0.4,
        spin: 1.5,
      });
    }
    for (let i = 0; i < 30; i++) {
      this.solid.spawn({
        pos,
        vel: new THREE.Vector3(rand(-5, 5), rand(2, 7.5), rand(-4, 4)),
        size: rand(0.1, 0.22),
        color: pickOne([0x866043, 0x6b6b6b, 0x5f9f35, 0x9a7b4f]),
        life: rand(0.9, 1.8),
        gravity: 13,
        floor,
        spin: 10,
      });
    }
  }

  flame(pos: THREE.Vector3, dir: THREE.Vector3, count: number, speed: number) {
    for (let i = 0; i < count; i++) {
      this.glow.spawn({
        pos,
        vel: dir
          .clone()
          .multiplyScalar(rand(speed * 0.4, speed))
          .add(new THREE.Vector3(rand(-0.8, 0.8), rand(-0.8, 0.8), rand(-0.8, 0.8))),
        size: rand(0.12, 0.3),
        color: pickOne([0xffd23a, 0xff8a1a, 0xff5a10]),
        life: rand(0.1, 0.3),
        drag: 4,
      });
    }
  }

  drop(
    geometry: THREE.BufferGeometry,
    material: THREE.Material,
    pos: THREE.Vector3,
    quat: THREE.Quaternion,
    vel: THREE.Vector3,
    floor: number,
  ) {
    const mesh = new THREE.Mesh(geometry, material);
    mesh.position.copy(pos);
    mesh.quaternion.copy(quat);
    mesh.castShadow = true;
    this.scene.add(mesh);
    this.dropped.push({ mesh, vel, spin: new THREE.Vector3(rand(-3, 3), rand(-2, 2), rand(-4, 4)), life: 2.8, floor });
    if (this.dropped.length > 40) this.scene.remove(this.dropped.shift()!.mesh);
  }

  update(dt: number) {
    this.solid.update(dt);
    this.glow.update(dt);
    this.tracers.update(dt);
    this.casings.update(dt);
    this.dropped = this.dropped.filter((d) => {
      d.life -= dt;
      if (d.life <= 0) {
        this.scene.remove(d.mesh);
        return false;
      }
      d.vel.y -= 14 * dt;
      d.mesh.position.addScaledVector(d.vel, dt);
      d.mesh.rotation.x += d.spin.x * dt;
      d.mesh.rotation.y += d.spin.y * dt;
      d.mesh.rotation.z += d.spin.z * dt;
      if (d.mesh.position.y < d.floor + 0.25) {
        d.mesh.position.y = d.floor + 0.25;
        d.vel.set(d.vel.x * 0.4, -d.vel.y * 0.25, d.vel.z * 0.4);
        d.spin.multiplyScalar(0.3);
      }
      if (d.life < 0.4) d.mesh.scale.setScalar(Math.max(0.01, d.life / 0.4));
      return true;
    });
  }
}
