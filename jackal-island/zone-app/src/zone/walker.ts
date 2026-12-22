import * as THREE from "three";
import { B, COLLIDE } from "./blocks";
import { D, W, type Voxels } from "./voxels";
import { ModelCollision } from "./collision";

const RADIUS = 0.3;
const HEIGHT = 1.78;
const EYE = 1.62;

/** First-person body: gravity, collisions, automatic steps, swimming. */
export class Walker {
  /** centre of the feet */
  readonly pos = new THREE.Vector3();
  readonly vel = new THREE.Vector3();
  yaw = 0;
  pitch = 0;
  grounded = false;
  swimming = false;
  /** distance walked, drives footsteps and the view bob */
  travelled = 0;
  bob = 0;
  private lift = 0;

  constructor(
    private world: Voxels,
    private models = new ModelCollision(),
  ) {}

  spawn(x: number, z: number, heading: number) {
    let sx = x + 0.5;
    let sz = z + 0.5;
    let sy = this.world.floor(x, z);
    // A selected POI can be next to a vehicle. Find a nearby free footing
    // rather than spawning inside the model.
    for (const [ox, oz] of [[0, 0], [1, 0], [-1, 0], [0, 1], [0, -1], [2, 0], [-2, 0], [0, 2], [0, -2]]) {
      sx = x + 0.5 + ox;
      sz = z + 0.5 + oz;
      sy = this.world.floor(Math.floor(sx), Math.floor(sz));
      if (!this.blocked(sx, sy, sz)) break;
    }
    this.pos.set(sx, sy, sz);
    this.vel.set(0, 0, 0);
    this.yaw = (-heading * Math.PI) / 180;
    this.pitch = 0;
    this.lift = 0;
  }

  private blockedVoxels(x: number, y: number, z: number) {
    const { world } = this;
    for (let yy = Math.floor(y); yy <= Math.floor(y + HEIGHT); yy++) {
      for (let zz = Math.floor(z - RADIUS); zz <= Math.floor(z + RADIUS); zz++) {
        for (let xx = Math.floor(x - RADIUS); xx <= Math.floor(x + RADIUS); xx++) if (COLLIDE[world.get(xx, yy, zz)]) return true;
      }
    }
    return false;
  }

  private blocked(x: number, y: number, z: number) {
    return this.blockedVoxels(x, y, z) || this.models.hitsCylinder(x, y, z, RADIUS, HEIGHT);
  }

  /** `forward` / `side` are −1…1 in view space */
  update(dt: number, forward: number, side: number, jump: boolean, run: boolean) {
    const { pos, vel, world } = this;
    const feet = world.get(Math.floor(pos.x), Math.floor(pos.y + 0.4), Math.floor(pos.z));
    this.swimming = feet === B.water;
    const len = Math.max(1, Math.hypot(forward, side));
    const speed = (this.swimming ? 2.6 : run ? 8.6 : 4.7) / len;
    const sin = Math.sin(this.yaw);
    const cos = Math.cos(this.yaw);
    const wx = (-sin * forward + cos * side) * speed;
    const wz = (-cos * forward - sin * side) * speed;
    const grip = 1 - Math.exp(-dt * (this.grounded ? 14 : this.swimming ? 6 : 3.5));
    vel.x += (wx - vel.x) * grip;
    vel.z += (wz - vel.z) * grip;

    if (this.swimming) {
      vel.y += ((jump ? 3.6 : -1.1) - vel.y) * (1 - Math.exp(-dt * 5));
    } else {
      vel.y = Math.max(-42, vel.y - 27 * dt);
      if (jump && this.grounded) vel.y = 8.6;
    }

    // short sub-steps so fast falls never tunnel through a floor
    const n = Math.max(1, Math.ceil((vel.length() * dt) / 0.35));
    this.grounded = false;
    const before = pos.x + pos.z;
    for (let i = 0; i < n; i++) this.move((vel.x * dt) / n, (vel.y * dt) / n, (vel.z * dt) / n);
    pos.x = THREE.MathUtils.clamp(pos.x, 1.5, W - 1.5);
    pos.z = THREE.MathUtils.clamp(pos.z, 1.5, D - 1.5);
    if (pos.y < 1) this.spawn(Math.floor(pos.x), Math.floor(pos.z), (-this.yaw * 180) / Math.PI);

    const moving = this.grounded && before !== pos.x + pos.z ? Math.hypot(vel.x, vel.z) : 0;
    this.travelled += moving * dt;
    this.bob += ((moving > 0.5 ? Math.min(1, moving / 5) : 0) - this.bob) * Math.min(1, dt * 9);
    this.lift *= Math.exp(-dt * 13);
  }

  private move(dx: number, dy: number, dz: number) {
    const { pos, vel } = this;
    const nextY = pos.y + dy;
    const voxelHit = this.blockedVoxels(pos.x, nextY, pos.z);
    const modelHit = this.models.hitsCylinder(pos.x, nextY, pos.z, RADIUS, HEIGHT);
    if (!voxelHit && !modelHit) pos.y = nextY;
    else {
      if (dy < 0) {
        // Prefer a real model surface when falling onto a vehicle; otherwise
        // retain the voxel floor behaviour.
        const modelGround = this.models.surfaceBelow(pos.x, pos.z, RADIUS, pos.y, nextY);
        const voxelGround = Math.floor(nextY) + 1.001;
        const ground = modelGround !== null && (!voxelHit || modelGround >= voxelGround) ? modelGround + 0.001 : voxelGround;
        if (ground <= pos.y + 0.01) pos.y = ground;
        this.grounded = true;
      }
      vel.y = 0;
    }
    if (dx && !this.slide(dx, 0)) vel.x = 0;
    if (dz && !this.slide(0, dz)) vel.z = 0;
  }

  /** horizontal move that climbs one-block ledges by itself */
  private slide(dx: number, dz: number) {
    const { pos } = this;
    if (!this.blocked(pos.x + dx, pos.y, pos.z + dz)) {
      pos.x += dx;
      pos.z += dz;
      return true;
    }
    if (!this.grounded && !this.swimming) return false;
    const up = Math.floor(pos.y + 0.01) + 1.001;
    if (this.blocked(pos.x, up, pos.z) || this.blocked(pos.x + dx, up, pos.z + dz)) return false;
    this.lift += pos.y - up;
    pos.set(pos.x + dx, up, pos.z + dz);
    return true;
  }

  eye(out: THREE.Vector3) {
    const bob = Math.abs(Math.sin(this.travelled * 1.9)) * 0.06 * this.bob;
    return out.set(this.pos.x, this.pos.y + EYE + this.lift + bob, this.pos.z);
  }
}
