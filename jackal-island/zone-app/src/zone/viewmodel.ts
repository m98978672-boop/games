import * as THREE from "three";
import { armGeometry } from "@/game/characters";
import { PX, SPX } from "@/game/constants";
import { buildCycle, buildReload } from "@/game/reloads";
import { WeaponModel } from "@/game/rig";
import { PROP_NAMES, eventsBetween, poseAt, type Pose, type TEvent, type Timeline } from "@/game/timeline";
import { voxelMesh, type Materials } from "@/game/voxel";
import { WEAPONS, type PartName, type WeaponDef } from "@/game/weapons";

/** self-loading guns whose slide visibly moves with every shot */
const RECIPROCATING: Record<string, number> = { pm: 3, glock: 3.2, deagle: 3.4, ak47: 3, svd: 2.8, scar: 2.6 };
const ARM = 10 * SPX;
const DOWN = new THREE.Vector3(0, -1, 0);

interface Slot {
  def: WeaponDef;
  model: WeaponModel;
  reload: Timeline;
  cycle: Timeline | null;
  ammo: number;
}

/**
 * The gun in the player's hands. It lives in its own little scene (drawn over the world)
 * and replays the same reload choreographies as the armoury.
 * Local axes: x forward, y up, z right.
 */
export class ViewModel {
  readonly scene = new THREE.Scene();
  readonly camera = new THREE.PerspectiveCamera(58, 1, 0.05, 40);
  private rig = new THREE.Group();
  private holder = new THREE.Group();
  private armR: THREE.Mesh;
  private armL: THREE.Mesh;
  private shoulderR = new THREE.Vector3(-0.75, -1.5, 1.05);
  private shoulderL = new THREE.Vector3(-0.5, -1.85, -0.95);
  private slots = new Map<number, Slot>();
  private slot!: Slot;
  private hemi = new THREE.HemisphereLight(0xf2f6ff, 0x8a7d66, 2.2);
  private sun = new THREE.DirectionalLight(0xfff0d8, 1.8);
  private flash = new THREE.Group();
  private flashT = 0;

  index = 0;
  private state: "idle" | "reload" | "cycle" = "idle";
  private t = 0;
  private cooldown = 0;
  private armed = true;
  private spinUp = 0;
  private spin = 0;
  private spinV = 0;
  private recoil = 0;
  private recoilV = 0;
  private slide = 0;
  private cyl = 0;
  private cylShown = 0;
  private raise = 0;
  private sway = new THREE.Vector2();
  private hold = new THREE.Vector3();
  private tmp = new THREE.Vector3();
  private dir = new THREE.Vector3();

  onShot: (def: WeaponDef) => void = () => {};
  onEvent: (e: TEvent) => void = () => {};
  onEmpty: () => void = () => {};

  constructor(private mats: Materials) {
    this.rig.rotation.y = Math.PI / 2;
    this.rig.add(this.holder);
    const arm = armGeometry("soldier");
    this.armR = voxelMesh(arm, mats.voxel, false);
    this.armL = voxelMesh(arm, mats.voxel, false);
    this.rig.add(this.armR, this.armL);
    this.sun.position.set(-3, 6, 4);

    const glow = new THREE.MeshBasicMaterial({ color: 0xffd060, transparent: true, blending: THREE.AdditiveBlending, depthWrite: false });
    for (const [x, y, z, s] of [[0.1, 0, 0, 0.42], [0.45, 0, 0, 0.28], [0.72, 0, 0, 0.16], [0.08, 0.3, 0, 0.18], [0.08, -0.3, 0, 0.18], [0.08, 0, 0.3, 0.18], [0.08, 0, -0.3, 0.18]]) {
      const m = new THREE.Mesh(new THREE.BoxGeometry(s, s, s), glow);
      m.position.set(x, y, z);
      this.flash.add(m);
    }
    this.flash.visible = false;
    this.scene.add(this.rig, this.hemi, this.sun);
    this.select(8);
  }

  get def() {
    return this.slot.def;
  }

  get ammo() {
    return this.slot.ammo;
  }

  /** 0 when not reloading, otherwise progress 0–1 */
  get reloading() {
    return this.state === "reload" ? Math.min(1, this.t / this.slot.reload.duration) : 0;
  }

  select(i: number) {
    const n = WEAPONS.length;
    this.index = ((i % n) + n) % n;
    let slot = this.slots.get(this.index);
    if (!slot) {
      const def = WEAPONS[this.index];
      const model = new WeaponModel(def, this.mats, PROP_NAMES, false);
      model.group.position.set(-def.grip[0] * PX, -def.grip[1] * PX, -def.grip[2] * PX);
      slot = { def, model, reload: buildReload(def), cycle: buildCycle(def), ammo: def.capacity };
      this.slots.set(this.index, slot);
    }
    if (this.slot) this.holder.remove(this.slot.model.group);
    this.slot = slot;
    this.holder.add(slot.model.group);
    this.flash.position.set(slot.def.muzzle[0] * PX, slot.def.muzzle[1] * PX, slot.def.muzzle[2] * PX);
    slot.model.group.add(this.flash);
    this.state = "idle";
    this.raise = 1;
    this.cooldown = 0.25;
    this.spinUp = this.spinV = this.cyl = this.cylShown = 0;

    const { def } = slot;
    let back = 0;
    for (const boxes of Object.values(def.parts)) for (const box of boxes!) back = Math.min(back, box[0]);
    const stock = def.grip[0] - back > 9;
    if (def.fire.mode === "rocket") this.hold.set(1.15, -0.5, 0.72);
    else if (def.fire.mode === "minigun") this.hold.set(1.5, -1.3, 0.75);
    else if (stock) this.hold.set(1.3, -0.84, 0.6);
    else this.hold.set(1.95, -0.72, 0.5);
  }

  reload() {
    if (this.state !== "idle" || this.slot.ammo >= this.slot.def.capacity) return;
    this.state = "reload";
    this.t = 0;
    this.spinUp = 0;
    this.cyl = this.cylShown = 0;
  }

  private shoot() {
    const { def } = this.slot;
    this.slot.ammo = Math.max(0, this.slot.ammo - (def.fire.ammoStep ?? 1));
    const heavy = { magnum: 12, shotgun: 14, sniper: 16, heavy: 7, rifle: 5, pistol: 7, smg: 3, mg: 3.2, minigun: 1.2, rocket: 11 }[def.sound];
    this.recoilV += heavy;
    this.slide = 1;
    if (def.fire.mode === "revolver") this.cyl += Math.PI / 3;
    if (def.fire.mode !== "rocket") {
      this.flashT = 0.05;
      this.flash.rotation.x = Math.random() * 6;
      this.flash.scale.setScalar(0.7 + Math.random() * 0.5 + Math.min(1, heavy / 14) * 0.7);
    }
    this.onShot(def);
  }

  /** `trigger` is the held state of the fire button */
  update(dt: number, trigger: boolean, look: THREE.Vector2, bob: number, travelled: number, aim: number, light: number) {
    const { slot } = this;
    const { def } = slot;
    const f = def.fire;
    const automatic = f.mode === "auto" || f.mode === "minigun";

    this.cooldown -= dt;
    if (!trigger) this.armed = true;
    if (f.mode === "minigun") this.spinUp = trigger && this.state === "idle" ? Math.min(1, this.spinUp + dt / 0.55) : Math.max(0, this.spinUp - dt);
    if (this.state === "idle" && trigger && (automatic || this.armed)) {
      if (slot.ammo <= 0) {
        if (this.armed) this.onEmpty();
        this.armed = false;
        this.reload();
      } else if (f.mode !== "minigun" || this.spinUp >= 1) {
        let guard = 0;
        while (this.cooldown <= 0 && slot.ammo > 0 && guard++ < 3) {
          this.shoot();
          this.armed = false;
          this.cooldown = Math.max(this.cooldown, -dt) + (automatic ? f.interval : Math.max(0.12, f.interval * 0.6));
          if (slot.cycle && slot.ammo > 0) {
            this.state = "cycle";
            this.t = -0.18;
            break;
          }
        }
      }
    }

    let pose: Pose = poseAt(null, 0);
    if (this.state !== "idle") {
      const tl = this.state === "reload" ? slot.reload : slot.cycle!;
      const from = this.t;
      this.t += dt;
      for (const e of eventsBetween(tl, from, this.t)) {
        this.onEvent(e);
        if (e.ammo && this.state === "reload") slot.ammo = Math.min(def.capacity, slot.ammo + e.ammo);
      }
      if (this.t >= 0) pose = poseAt(tl, this.t);
      if (this.t >= tl.duration) {
        if (this.state === "reload") slot.ammo = def.capacity;
        this.state = "idle";
        this.cooldown = 0.05;
      }
    }
    if (this.state !== "reload") this.moveParts(pose, dt);

    // springs
    const n = Math.max(1, Math.ceil(dt * 90));
    for (let i = 0; i < n; i++) {
      this.recoilV += (-190 * this.recoil - 20 * this.recoilV) * (dt / n);
      this.recoil += this.recoilV * (dt / n);
    }
    this.slide = Math.max(0, this.slide - dt / 0.085);
    this.raise *= Math.exp(-dt * 9);
    this.sway.x += (THREE.MathUtils.clamp(-look.x * 0.004, -0.14, 0.14) - this.sway.x) * Math.min(1, dt * 9);
    this.sway.y += (THREE.MathUtils.clamp(look.y * 0.004, -0.12, 0.12) - this.sway.y) * Math.min(1, dt * 9);

    const recoil = Math.min(1.5, this.recoil);
    const quiet = 1 - aim * 0.8;
    const swing = Math.sin(travelled * 1.9) * 0.05 * bob * quiet;
    const drop = Math.abs(Math.cos(travelled * 1.9)) * 0.05 * bob * quiet;
    const g = pose.gun;
    // Only optical weapons use the full centred sight pose. Iron sights stay
    // low and to the side so they never hide the target or block firing.
    const optic = def.optic === true;
    const sightAim = optic ? aim : aim * 0.22;
    const sight = optic ? -(def.muzzle[1] + 3.2 - def.grip[1]) * PX : this.hold.y + 0.16;
    const centre = optic ? 0 : aim * 0.18;
    this.holder.position.set(
      this.hold.x + g[0] * 0.7 - recoil * 0.2 * quiet - centre,
      THREE.MathUtils.lerp(this.hold.y, sight, sightAim) + g[1] - drop - this.raise * 1.4 + this.sway.y,
      this.hold.z * (1 - sightAim) + g[2] + swing + this.sway.x,
    );
    this.holder.rotation.set(g[3] * 0.8 + this.sway.x * 0.6, g[4] + this.sway.x * 0.5, g[5] + recoil * 0.12 * quiet - this.raise * 0.8);

    for (const name of slot.model.parts.keys()) slot.model.setPart(name as PartName, pose.parts[name]);
    for (const name of PROP_NAMES) slot.model.setProp(name, pose.props[name]);
    this.holder.updateMatrix();
    slot.model.group.updateMatrix();
    this.reach(this.armR, this.shoulderR, pose.rh ?? def.grip);
    this.reach(this.armL, this.shoulderL, pose.lh ?? def.support);

    this.flashT -= dt;
    this.flash.visible = this.flashT > 0;
    const bright = 0.16 + 0.84 * light;
    this.hemi.intensity = 2.2 * bright + (this.flash.visible ? 1.2 : 0);
    this.sun.intensity = 1.8 * bright * bright;
  }

  private moveParts(pose: Pose, dt: number) {
    const { def, ammo } = this.slot;
    const travel = RECIPROCATING[def.id];
    if (travel) {
      const x = def.reload === "pistol" && ammo <= 0 ? -travel : -travel * this.slide;
      if (x) pose.parts.slide = [x, 0, 0, 0, 0, 0, 1];
    }
    if (def.fire.mode === "revolver") {
      this.cylShown += (this.cyl - this.cylShown) * Math.min(1, dt * 18);
      pose.parts.cyl = [0, 0, 0, this.cylShown, 0, 0, 1];
      pose.parts.hammer = [0, 0, 0, 0, 0, 0.7 * this.slide, 1];
    }
    if (def.fire.mode === "minigun") {
      this.spinV += (this.spinUp * 26 - this.spinV) * Math.min(1, dt * 5);
      this.spin += this.spinV * dt;
      pose.parts.barrels = [0, 0, 0, this.spin, 0, 0, 1];
    }
    if (def.fire.mode === "rocket" && ammo <= 0) pose.parts.rocket = [0, 0, 0, 0, 0, 0, 0];
  }

  private reach(arm: THREE.Mesh, shoulder: THREE.Vector3, p: number[]) {
    this.tmp
      .set(p[0] * PX, p[1] * PX, p[2] * PX)
      .applyMatrix4(this.slot.model.group.matrix)
      .applyMatrix4(this.holder.matrix);
    this.dir.copy(this.tmp).sub(shoulder);
    const len = this.dir.length() || 1;
    arm.position.copy(shoulder);
    arm.quaternion.setFromUnitVectors(DOWN, this.dir.divideScalar(len));
    arm.scale.set(1, THREE.MathUtils.clamp(len / ARM, 0.5, 1.9), 1);
  }
}
