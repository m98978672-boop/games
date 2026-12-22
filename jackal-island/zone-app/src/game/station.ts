import * as THREE from "three";
import { Gunner, Mob, MOB_INFO, type MobKind, type Skin } from "./characters";
import { DISPLAY_X, MOB_X, PX, RELOAD_X, SHOOTER_X, stationOrigin } from "./constants";
import type { Effects } from "./effects";
import type { Sfx } from "./audio";
import { buildCycle, buildReload } from "./reloads";
import { WeaponModel } from "./rig";
import { eventsBetween, poseAt, stepIndex, type Pose, type TEvent, type Timeline } from "./timeline";
import type { Materials } from "./voxel";
import type { WeaponDef } from "./weapons";

export interface StationCtx {
  effects: Effects;
  sfx: Sfx;
  audible: (station: number, source: "demo" | "shooter") => boolean;
  flash: (station: number, pos: THREE.Vector3, power: number) => void;
  shake: (station: number, amount: number) => void;
}

type ShooterState = "wait" | "burst" | "cycle" | "reload";

const SKINS: Skin[] = ["steve", "soldier", "alex"];
const MOBS: MobKind[] = ["zombie", "skeleton", "creeper", "dummy"];
/** actions whose charging handle / slide moves with every shot */
const RECIPROCATING: Record<string, number> = { pm: 3, glock: 3.2, deagle: 3.4, ak47: 3, svd: 2.8, scar: 2.6 };

export interface StationHud {
  index: number;
  ammo: number;
  capacity: number;
  state: ShooterState;
  reloadProgress: number;
  demoPlaying: boolean;
  demoStep: number;
  demoProgress: number;
  steps: string[];
  mobName: string;
  mobHp: number;
  mobMax: number;
  kills: number;
}

export class Station {
  readonly group = new THREE.Group();
  readonly center: THREE.Vector3;
  readonly mob: Mob;
  private display: WeaponModel;
  private displayPivot = new THREE.Group();
  private demo: Gunner;
  private shooter: Gunner;
  private reloadTl: Timeline;
  private cycleTl: Timeline | null;

  private demoT = 0;
  private demoPlaying = false;
  private demoWait: number;

  private state: ShooterState = "wait";
  private timer: number;
  private tlT = 0;
  private shotsLeft = 0;
  private ammo: number;
  private recoil = 0;
  private recoilV = 0;
  private slideKick = 0;
  private cylAngle = 0;
  private cylShown = 0;
  private spin = 0;
  private spinV = 0;
  private rocketGone = false;
  private rocket: { mesh: THREE.Mesh; from: THREE.Vector3; to: THREE.Vector3; t: number; dur: number } | null = null;
  private visible = true;
  kills = 0;

  constructor(
    readonly index: number,
    readonly def: WeaponDef,
    mats: Materials,
    private scene: THREE.Scene,
    private ctx: StationCtx,
  ) {
    const [ox, oy, oz] = stationOrigin(index);
    this.group.position.set(ox, oy, oz);
    this.center = new THREE.Vector3(ox, oy + 3, oz);
    scene.add(this.group);

    // rotating showcase copy, like a dropped Minecraft item
    this.display = new WeaponModel(def, mats);
    const box = new THREE.Box3();
    for (const boxes of Object.values(def.parts)) {
      for (const [x, y, w, h, d, , z = 0] of boxes!) {
        box.expandByPoint(new THREE.Vector3(x, y, z - d / 2));
        box.expandByPoint(new THREE.Vector3(x + w, y + h, z + d / 2));
      }
    }
    const c = box.getCenter(new THREE.Vector3()).multiplyScalar(PX);
    this.display.group.position.set(-c.x, -c.y, -c.z);
    this.displayPivot.add(this.display.group);
    this.displayPivot.position.set(DISPLAY_X, 3.35, 0);
    const longest = (box.max.x - box.min.x) * PX;
    this.displayPivot.scale.setScalar(THREE.MathUtils.clamp(4.9 / longest, 1, 1.9));
    this.group.add(this.displayPivot);

    const skin = SKINS[index % SKINS.length];
    this.demo = new Gunner(skin, def, mats);
    this.demo.root.position.set(RELOAD_X, 0, -0.1);
    this.shooter = new Gunner(skin, def, mats);
    this.shooter.root.position.set(SHOOTER_X, 0, -0.1);
    this.group.add(this.demo.root, this.shooter.root);

    const kind: MobKind = def.fire.mode === "rocket" ? "creeper" : MOBS[index % MOBS.length];
    this.mob = new Mob(kind, mats, MOB_X);
    this.mob.onPoof = (p) => this.ctx.effects.poof(p);
    this.group.add(this.mob.group);

    this.reloadTl = buildReload(def);
    this.cycleTl = buildCycle(def);
    this.ammo = def.capacity;
    this.demoWait = 0.4 + ((index * 0.73) % 2.2);
    this.timer = 0.8 + ((index * 0.51) % 2.5);
    this.group.updateMatrixWorld(true);
    const rest = poseAt(null, 0);
    this.demo.apply(rest, 0, 0);
    this.shooter.apply(rest, 0, 0);
  }

  /* ───────── manual controls ───────── */

  fire() {
    if (this.state === "reload" || this.state === "cycle") return;
    if (this.ammo <= 0) {
      this.startReload();
      return;
    }
    if (this.state === "burst") {
      this.shotsLeft = Math.min(this.def.fire.burst * 2, this.shotsLeft + this.def.fire.burst);
      return;
    }
    this.startBurst();
  }

  reload() {
    if (this.state === "reload" || this.rocket) return;
    this.startReload();
  }

  restartDemo() {
    this.demoPlaying = true;
    this.demoT = 0;
  }

  hud(): StationHud {
    return {
      index: this.index,
      ammo: this.ammo,
      capacity: this.def.capacity,
      state: this.state,
      reloadProgress: this.state === "reload" ? this.tlT / this.reloadTl.duration : 0,
      demoPlaying: this.demoPlaying,
      demoStep: this.demoPlaying ? stepIndex(this.reloadTl, this.demoT) : -1,
      demoProgress: this.demoPlaying ? this.demoT / this.reloadTl.duration : 0,
      steps: this.reloadTl.steps.map((s) => s[1]),
      mobName: MOB_INFO[this.mob.kind].name,
      mobHp: this.mob.alive ? this.mob.hp : 0,
      mobMax: this.mob.maxHp,
      kills: this.kills,
    };
  }

  /* ───────── simulation ───────── */

  private startBurst() {
    this.state = "burst";
    this.shotsLeft = this.def.fire.burst;
    const spinUp = this.def.fire.mode === "minigun";
    this.timer = spinUp ? 0.7 : 0;
    if (spinUp && this.visible && this.ctx.audible(this.index, "shooter")) this.ctx.sfx.action("spin");
  }

  private startReload() {
    this.state = "reload";
    this.tlT = 0;
    this.shotsLeft = 0;
    this.rocketGone = false;
    this.spin = 0;
    this.spinV = 0;
    this.cylAngle = this.cylShown = 0;
  }

  private finishBurst() {
    if (this.cycleTl && this.ammo > 0) {
      this.state = "cycle";
      this.tlT = -0.22;
    } else {
      this.state = "wait";
      this.timer = this.ammo <= 0 ? (this.def.fire.mode === "rocket" ? 1.5 : 0.6) : this.def.fire.cooldown;
    }
  }

  private handleEvents(actor: Gunner, events: TEvent[], source: "demo" | "shooter") {
    const audible = this.visible && this.ctx.audible(this.index, source);
    for (const e of events) {
      if (e.sfx && audible) this.ctx.sfx.action(e.sfx);
      if (e.ammo && source === "shooter") this.ammo = Math.min(this.def.capacity, this.ammo + e.ammo);
      if (!this.visible) continue;
      const floor = this.group.position.y;
      if (e.dropMag) {
        const m = actor.weapon.partWorld("mag");
        if (m) {
          this.ctx.effects.drop(
            m.geometry,
            m.material,
            m.pos,
            m.quat,
            new THREE.Vector3(-0.5 + Math.random(), -0.5, 1 + Math.random()),
            floor,
          );
        }
      }
      if (e.casings) {
        const at = actor.weapon.pointWorld(e.casings.at);
        const q = actor.weapon.group.getWorldQuaternion(new THREE.Quaternion());
        for (let i = 0; i < e.casings.count; i++) {
          const vel = new THREE.Vector3(...e.casings.vel).applyQuaternion(q);
          vel.x += (Math.random() - 0.5) * 1.2;
          vel.z += (Math.random() - 0.5) * 1.2;
          this.ctx.effects.casing(at, vel, floor, e.casings.kind);
        }
        if (audible) this.ctx.sfx.casing();
      }
    }
  }

  private fireShot() {
    const f = this.def.fire;
    this.ammo = Math.max(0, this.ammo - (f.ammoStep ?? 1));
    const kick: Partial<Record<WeaponDef["sound"], number>> = {
      magnum: 13,
      shotgun: 15,
      sniper: 17,
      heavy: 8,
      rifle: 6,
      pistol: 7,
      smg: 3.4,
      mg: 3.6,
      minigun: 1.4,
      rocket: 10,
    };
    this.recoilV += kick[this.def.sound] ?? 5;
    this.slideKick = 1;
    if (f.mode === "revolver") this.cylAngle += Math.PI / 3;
    if (!this.visible) {
      this.mob.hit(f.damage * (f.pellets ?? 1), 0.6);
      return;
    }

    const fx = this.ctx.effects;
    const weapon = this.shooter.weapon;
    const audible = this.ctx.audible(this.index, "shooter");
    const floor = this.group.position.y;
    const muzzle = weapon.pointWorld(this.def.muzzle);
    const quat = weapon.group.getWorldQuaternion(new THREE.Quaternion());
    const dir = new THREE.Vector3(1, 0, 0).applyQuaternion(quat);
    if (audible) this.ctx.sfx.shot(this.def.sound);

    if (f.mode === "rocket") {
      this.rocketGone = true;
      const src = weapon.partWorld("rocket");
      if (src) {
        const mesh = new THREE.Mesh(src.geometry, src.material);
        mesh.position.copy(src.pos);
        mesh.quaternion.copy(src.quat);
        this.scene.add(mesh);
        const to = this.mob.center();
        this.rocket = { mesh, from: src.pos.clone(), to, t: 0, dur: src.pos.distanceTo(to) / 11 };
      }
      const back = weapon.pointWorld(this.def.eject);
      fx.flame(back, dir.clone().negate(), 40, 9);
      fx.smoke(back, 18, 2.2, dir.clone().negate());
      fx.muzzleFlash(muzzle, dir, 1.3);
      this.ctx.flash(this.index, muzzle, 40);
      this.ctx.shake(this.index, 0.12);
      return;
    }

    const power =
      this.def.sound === "shotgun" || this.def.sound === "sniper"
        ? 1.55
        : this.def.sound === "magnum" || this.def.sound === "heavy"
          ? 1.25
          : this.def.sound === "smg" || this.def.sound === "pistol"
            ? 0.8
            : 1;
    fx.muzzleFlash(muzzle, dir, power);
    this.ctx.flash(this.index, muzzle, 14 * power);
    if (f.mode !== "auto" && f.mode !== "minigun") fx.smoke(muzzle, 4, power, dir);
    else if (Math.random() < 0.3) fx.smoke(muzzle, 1, 1, dir);

    // eject brass right away for self-loading actions
    if (f.mode === "semi" || f.mode === "auto" || f.mode === "minigun") {
      const at = weapon.pointWorld(this.def.eject);
      const down = this.def.id === "p90" || this.def.id === "m249";
      const vel = new THREE.Vector3(-0.9, down ? -1.2 : 3.4, down ? 1.6 : 3).applyQuaternion(quat);
      const kind = this.def.sound === "shotgun" ? "shell" : this.def.sound === "sniper" || this.def.sound === "heavy" ? "big" : "brass";
      fx.casing(at, vel, floor, kind);
      if (audible && Math.random() < 0.35) this.ctx.sfx.casing();
    }

    const aim = this.mob.center();
    const alive = this.mob.alive;
    const pellets = f.pellets ?? 1;
    const spread = () =>
      new THREE.Vector3((Math.random() - 0.5) * 0.3, (Math.random() - 0.5) * f.spread * 2, (Math.random() - 0.5) * f.spread);
    for (let i = 0; i < pellets; i++) {
      const end = aim.clone().add(spread());
      if (!alive) end.addScaledVector(dir, 3);
      fx.tracer(muzzle, end, pellets > 1 ? 0xffd27a : 0xffe39a, pellets > 1 ? 0.035 : this.def.sound === "sniper" ? 0.08 : 0.05);
      if (alive && (pellets === 1 || i % 2 === 0)) {
        fx.impact(end, MOB_INFO[this.mob.kind].colors, pellets > 1 ? 2 : f.mode === "minigun" ? 2 : 5, floor);
      }
    }
    if (this.def.sound === "sniper") fx.beam(muzzle, aim);
    if (alive) {
      const killed = this.mob.hit(f.damage * pellets, f.mode === "minigun" || f.mode === "auto" ? 0.45 : 1);
      if (killed) this.kills++;
      if (audible && (killed || Math.random() < 0.5)) this.ctx.sfx.hurt(killed);
    }
  }

  private updateRocket(dt: number) {
    const r = this.rocket;
    if (!r) return;
    r.t += dt;
    const k = Math.min(1, r.t / r.dur);
    const ease = k * (0.55 + 0.45 * k);
    r.mesh.position.lerpVectors(r.from, r.to, ease);
    r.mesh.rotation.x += dt * 9;
    const tail = r.mesh.position.clone();
    tail.x -= 0.9;
    this.ctx.effects.flame(tail, new THREE.Vector3(-1, 0, 0), 3, 4);
    if (Math.random() < 0.8) this.ctx.effects.smoke(tail, 1, 2);
    if (k >= 1) {
      this.scene.remove(r.mesh);
      this.rocket = null;
      const floor = this.group.position.y;
      this.ctx.effects.explosion(r.to, floor);
      this.ctx.flash(this.index, r.to, 60);
      this.ctx.shake(this.index, 0.35);
      if (this.ctx.audible(this.index, "shooter")) this.ctx.sfx.explosion();
      if (this.mob.hit(this.def.fire.damage, 1.6)) this.kills++;
    }
  }

  private shooterPose(): Pose {
    if (this.state === "reload") return poseAt(this.reloadTl, this.tlT);
    const pose = this.state === "cycle" && this.tlT >= 0 ? poseAt(this.cycleTl, this.tlT) : poseAt(null, 0);
    const def = this.def;
    const travel = RECIPROCATING[def.id];
    if (travel) {
      const locked = def.reload === "pistol" && this.ammo <= 0;
      const x = locked ? -travel : -travel * this.slideKick;
      if (x !== 0) pose.parts.slide = [x, 0, 0, 0, 0, 0, 1];
    }
    if (def.fire.mode === "revolver") {
      pose.parts.cyl = [0, 0, 0, this.cylShown, 0, 0, 1];
      pose.parts.hammer = [0, 0, 0, 0, 0, 0.7 * this.slideKick, 1];
    }
    if (def.fire.mode === "minigun") pose.parts.barrels = [0, 0, 0, this.spin, 0, 0, 1];
    if (this.rocketGone) pose.parts.rocket = [0, 0, 0, 0, 0, 0, 0];
    return pose;
  }

  update(dt: number, time: number, visible: boolean) {
    this.visible = visible;

    /* showcase */
    if (visible) {
      // slow turntable that lingers on the side profile and hurries past the end-on angle
      const turn = time * 0.55 + this.index * 0.9;
      this.displayPivot.rotation.y = turn - 0.42 * Math.sin(2 * turn);
      this.displayPivot.rotation.z = Math.sin(time * 0.8 + this.index) * 0.06;
      this.displayPivot.position.y = 3.35 + Math.sin(time * 1.5 + this.index) * 0.16;
    }

    /* reload demonstration loop */
    if (this.demoPlaying) {
      const prev = this.demoT;
      this.demoT += dt;
      this.handleEvents(this.demo, eventsBetween(this.reloadTl, prev, this.demoT), "demo");
      if (this.demoT >= this.reloadTl.duration) {
        this.demoPlaying = false;
        this.demoWait = 1.5;
        this.demoT = 0;
      }
    } else {
      this.demoWait -= dt;
      if (this.demoWait <= 0) {
        this.demoPlaying = true;
        this.demoT = 0;
      }
    }

    /* shooter state machine */
    const f = this.def.fire;
    switch (this.state) {
      case "wait":
        this.timer -= dt;
        if (this.timer <= 0 && !this.rocket) {
          if (this.ammo <= 0) this.startReload();
          else this.startBurst();
        }
        break;
      case "burst": {
        this.timer -= dt;
        let guard = 0;
        while (this.timer <= 0 && this.shotsLeft > 0 && this.ammo > 0 && guard++ < 3) {
          this.fireShot();
          this.shotsLeft--;
          this.timer += f.interval;
        }
        if (this.timer <= 0) this.finishBurst();
        break;
      }
      case "cycle": {
        const prev = this.tlT;
        this.tlT += dt;
        this.handleEvents(this.shooter, eventsBetween(this.cycleTl!, prev, this.tlT), "shooter");
        if (this.tlT >= this.cycleTl!.duration) {
          this.state = "wait";
          this.timer = f.cooldown;
        }
        break;
      }
      case "reload": {
        const prev = this.tlT;
        this.tlT += dt;
        this.handleEvents(this.shooter, eventsBetween(this.reloadTl, prev, this.tlT), "shooter");
        if (this.tlT >= this.reloadTl.duration) {
          this.ammo = this.def.capacity;
          this.state = "wait";
          this.timer = 0.6;
        }
        break;
      }
    }

    /* springs */
    const step = Math.min(dt, 1 / 60);
    for (let t = 0; t < dt - 1e-6; t += step) {
      this.recoilV += (-190 * this.recoil - 20 * this.recoilV) * step;
      this.recoil += this.recoilV * step;
    }
    this.slideKick = Math.max(0, this.slideKick - dt / 0.085);
    this.cylShown += (this.cylAngle - this.cylShown) * Math.min(1, dt * 18);
    const spinTarget = this.state === "burst" && f.mode === "minigun" ? 26 : 0;
    this.spinV += (spinTarget - this.spinV) * Math.min(1, dt * (spinTarget ? 4 : 1.6));
    this.spin += this.spinV * dt;

    this.updateRocket(dt);
    this.mob.update(dt, time);

    if (visible) {
      const demoPose = this.demoPlaying ? poseAt(this.reloadTl, this.demoT) : poseAt(null, 0);
      this.demo.apply(demoPose, 0, time + this.index);
      this.shooter.apply(this.shooterPose(), Math.min(1.6, this.recoil), time + this.index * 1.7);
    }
  }
}
