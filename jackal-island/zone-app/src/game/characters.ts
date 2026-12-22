import * as THREE from "three";
import { PX, SPX } from "./constants";
import type { PartName, WeaponDef } from "./weapons";
import type { Pose } from "./timeline";
import { PROP_NAMES } from "./timeline";
import { WeaponModel } from "./rig";
import { b, buildVoxelGeometry, voxelMesh, type Box, type Materials, type V3 } from "./voxel";
import { mulberry32 } from "./textures";

export type Skin = "steve" | "alex" | "soldier";

const SKINS = {
  steve: {
    skin: "#bb8764",
    hair: "#3d2918",
    shirt: "#13a7a2",
    pants: "#3d48aa",
    shoes: "#6b6b6b",
    face: ["HHHHHHHH", "HHHHHHHH", "HSSSSSSH", "SSSSSSSS", "SWESSEWS", "SSSNNSSS", "SSMBBMSS", "SSMMMMSS"],
    eye: "#4c3d9e",
  },
  alex: {
    skin: "#e2aa84",
    hair: "#d9742b",
    shirt: "#7ea45b",
    pants: "#6c513a",
    shoes: "#4a4a4a",
    face: ["HHHHHHHH", "HHHHHHSS", "HHSSSSSH", "HSSSSSSH", "HWESSEWH", "SSSSSSSS", "SSSMMSSS", "SSSSSSSS"],
    eye: "#4d8a38",
  },
  soldier: {
    skin: "#b07f5b",
    hair: "#4f5d2e",
    shirt: "#5a693c",
    pants: "#4c5834",
    shoes: "#29241e",
    face: ["HHHHHHHH", "HHHHHHHH", "HHHHHHHH", "SSSSSSSS", "SWESSEWS", "SSSNNSSS", "SSSMMSSS", "SBBBBBBS"],
    eye: "#2f2f2f",
  },
};

/** 8×8 pixel face painted onto the +X side of a head whose bottom sits at y0. */
export function faceBoxes(grid: string[], palette: Record<string, string>, y0: number): Box[] {
  const out: Box[] = [];
  grid.forEach((row, r) => {
    [...row].forEach((ch, c) => {
      const color = palette[ch];
      if (!color) return;
      out.push(b(4, y0 + 7 - r, 0.12, 1, 1, color, 3.5 - c));
    });
  });
  return out;
}

const geoCache = new Map<string, THREE.BufferGeometry>();
function cached(key: string, make: () => Box[], unit = SPX) {
  let g = geoCache.get(key);
  if (!g) {
    g = buildVoxelGeometry(make(), unit);
    geoCache.set(key, g);
  }
  return g;
}

export function clearCharacterCache() {
  geoCache.forEach((g) => g.dispose());
  geoCache.clear();
}

function bodyBoxes(skin: Skin): Box[] {
  const s = SKINS[skin];
  const boxes: Box[] = [
    b(-2, 2, 4, 10, 4, s.pants, -2),
    b(-2, 2, 4, 10, 3.95, s.pants, 2.02),
    b(-2.1, 0, 4.3, 2, 4.05, s.shoes, -2),
    b(-2.1, 0, 4.3, 2, 4.05, s.shoes, 2),
    b(-2, 12, 4, 12, 8, s.shirt),
    b(-2.05, 12, 4.1, 1.2, 8.1, "#2e2a24"),
  ];
  if (skin === "steve") boxes.push(b(2, 22.4, 0.1, 1.6, 2.4, s.skin));
  if (skin === "soldier") {
    boxes.push(
      b(-2.5, 15, 5, 7.5, 8.3, "#3f4a2a"),
      b(2.5, 15.5, 0.8, 2.8, 2, "#6b6f45", -2.2),
      b(2.5, 15.5, 0.8, 2.8, 2, "#6b6f45", 0),
      b(2.5, 15.5, 0.8, 2.8, 2, "#6b6f45", 2.2),
    );
  }
  return boxes;
}

function headBoxes(skin: Skin): Box[] {
  const s = SKINS[skin];
  const palette = { H: s.hair, W: "#f4f4f4", E: s.eye, N: "#8d5b3e", M: "#6b3f2e", B: "#77523a" };
  const boxes: Box[] = [b(-4, 0, 8, 8, 8, s.skin), ...faceBoxes(s.face, palette, 0)];
  if (skin === "soldier") {
    boxes.push(
      b(-4.6, 5.2, 9.2, 3.4, 9.2, "#55632f"),
      b(-4.7, 5.1, 9.4, 0.7, 9.4, "#3c4722"),
      b(-2, 8.6, 3, 0.2, 3, "#76834a", -2),
      b(1, 8.6, 2.5, 0.2, 2.5, "#3c4722", 2),
      b(-4.6, 1, 0.8, 4.4, 8.4, "#3c4722"),
    );
  } else {
    boxes.push(
      b(-4.15, 7, 8.3, 1.2, 8.3, s.hair),
      b(-4.2, skin === "alex" ? -1 : 1.5, 1.4, skin === "alex" ? 9 : 6.5, 8.4, s.hair),
      b(-4.15, 4.5, 5.5, 3.6, 0.3, s.hair, 4.05),
      b(-4.15, 4.5, 5.5, 3.6, 0.3, s.hair, -4.05),
    );
  }
  return boxes;
}

function armBoxes(skin: Skin): Box[] {
  const s = SKINS[skin];
  if (skin === "soldier") {
    return [b(-1.6, -8, 3.2, 9.5, 3.2, s.shirt), b(-1.65, -10.6, 3.3, 2.6, 3.3, "#8a6238")];
  }
  return [b(-1.6, -3.2, 3.2, 4.7, 3.2, s.shirt), b(-1.55, -10.6, 3.1, 7.4, 3.1, s.skin)];
}

/** a single blocky arm, pivot at the shoulder (first-person view) */
export function armGeometry(skin: Skin) {
  return cached(`arm:${skin}`, () => armBoxes(skin));
}

const BODY_YAW = -0.55;
const ARM_LEN = 10 * SPX;
const DOWN = new THREE.Vector3(0, -1, 0);

export function holdPosition(def: WeaponDef): V3 {
  if (def.hold) return def.hold;
  let minX = 0;
  for (const boxes of Object.values(def.parts)) for (const box of boxes!) minX = Math.min(minX, box[0]);
  const stock = def.grip[0] - minX;
  if (stock > 9) return [THREE.MathUtils.clamp(-0.15 + stock * PX, 1.05, 1.85), 3.02, 0.45];
  return [1.75, 3.15, 0.18];
}

/** A blocky soldier holding one weapon; hands follow targets expressed in gun pixel space. */
export class Gunner {
  readonly root = new THREE.Group();
  readonly weapon: WeaponModel;
  private holder = new THREE.Group();
  private head: THREE.Mesh;
  private armR: THREE.Mesh;
  private armL: THREE.Mesh;
  private shoulderR = new THREE.Vector3();
  private shoulderL = new THREE.Vector3();
  private hold: V3;
  private tmp = new THREE.Vector3();
  private dir = new THREE.Vector3();

  constructor(skin: Skin, def: WeaponDef, mats: Materials) {
    const body = voxelMesh(cached(`body:${skin}`, () => bodyBoxes(skin)), mats.voxel);
    body.rotation.y = BODY_YAW;
    this.root.add(body);

    this.head = voxelMesh(cached(`head:${skin}`, () => headBoxes(skin)), mats.voxel);
    this.head.position.set(0, 24 * SPX, 0);
    this.head.rotation.y = -0.16;
    this.root.add(this.head);

    const armGeo = cached(`arm:${skin}`, () => armBoxes(skin));
    this.armR = voxelMesh(armGeo, mats.voxel);
    this.armL = voxelMesh(armGeo, mats.voxel);
    const q = new THREE.Quaternion().setFromAxisAngle(new THREE.Vector3(0, 1, 0), BODY_YAW);
    this.shoulderR.set(0, 22.2 * SPX, 5.6 * SPX).applyQuaternion(q);
    this.shoulderL.set(0, 22.2 * SPX, -5.6 * SPX).applyQuaternion(q);
    this.armR.position.copy(this.shoulderR);
    this.armL.position.copy(this.shoulderL);
    this.root.add(this.armR, this.armL);

    this.weapon = new WeaponModel(def, mats, PROP_NAMES);
    this.weapon.group.position.set(-def.grip[0] * PX, -def.grip[1] * PX, -def.grip[2] * PX);
    this.holder.add(this.weapon.group);
    this.root.add(this.holder);
    this.hold = holdPosition(def);
  }

  apply(pose: Pose, recoil: number, time: number) {
    const g = pose.gun;
    const breathe = Math.sin(time * 1.7) * 0.025;
    this.holder.position.set(
      this.hold[0] + g[0] - recoil * 0.26,
      this.hold[1] + g[1] + breathe + recoil * 0.04,
      this.hold[2] + g[2],
    );
    this.holder.rotation.set(g[3], g[4], g[5] + recoil * 0.13);

    const def = this.weapon.def;
    for (const name of this.weapon.parts.keys()) this.weapon.setPart(name as PartName, pose.parts[name]);
    for (const name of PROP_NAMES) this.weapon.setProp(name, pose.props[name]);

    this.holder.updateMatrix();
    this.weapon.group.updateMatrix();
    this.reach(this.armR, this.shoulderR, pose.rh ?? def.grip);
    this.reach(this.armL, this.shoulderL, pose.lh ?? def.support);

    this.head.rotation.z = -0.07 + Math.sin(time * 1.3) * 0.015;
    this.head.position.y = 24 * SPX + breathe * 0.5;
  }

  private reach(arm: THREE.Mesh, shoulder: THREE.Vector3, px: number[]) {
    this.tmp
      .set(px[0] * PX, px[1] * PX, px[2] * PX)
      .applyMatrix4(this.weapon.group.matrix)
      .applyMatrix4(this.holder.matrix);
    this.dir.copy(this.tmp).sub(shoulder);
    const len = this.dir.length();
    arm.quaternion.setFromUnitVectors(DOWN, this.dir.divideScalar(len || 1));
    arm.scale.set(1, THREE.MathUtils.clamp(len / ARM_LEN, 0.55, 1.6), 1);
  }
}

/* ───────────────────────── MOB TARGETS ───────────────────────── */

export type MobKind = "zombie" | "creeper" | "skeleton" | "dummy";

export const MOB_INFO: Record<MobKind, { name: string; hp: number; colors: string[]; chest: number }> = {
  zombie: { name: "Зомби", hp: 20, colors: ["#5d8f4c", "#2f8b87", "#3d3b7b"], chest: 18 },
  creeper: { name: "Крипер", hp: 20, colors: ["#47b33f", "#2e7d2a", "#8fd683"], chest: 13 },
  skeleton: { name: "Скелет", hp: 20, colors: ["#c4c4c4", "#8d8d8d", "#e6e6e6"], chest: 18 },
  dummy: { name: "Чучело", hp: 30, colors: ["#d9b43a", "#a4602e", "#c23a2b"], chest: 17 },
};

function mobBoxes(kind: MobKind): Box[] {
  switch (kind) {
    case "zombie": {
      const skin = "#5d8f4c";
      const face = ["GGGGGGGG", "GGGGGGGG", "SSSSSSSS", "SSSSSSSS", "SKKSSKKS", "SSSNNSSS", "SSMMMMSS", "SSSSSSSS"];
      return [
        b(-2, 0, 4, 12, 4, "#3d3b7b", -2),
        b(-2, 0, 4, 12, 3.9, "#36346e", 2),
        b(-2, 12, 4, 12, 8, "#2f8b87"),
        b(-4, 24, 8, 8, 8, skin),
        ...faceBoxes(face, { G: "#3f6a33", K: "#151a12", N: "#4a7a3c", M: "#34542a" }, 24),
        b(-1.5, 20.2, 5, 3.4, 3.4, "#2f8b87", 5.8),
        b(-1.5, 20.2, 5, 3.4, 3.4, "#2f8b87", -5.8),
        b(3.5, 20.3, 8.5, 3.2, 3.2, skin, 5.8),
        b(3.5, 20.3, 8.5, 3.2, 3.2, skin, -5.8),
      ];
    }
    case "skeleton": {
      const bone = "#c4c4c4";
      const face = ["SSSSSSSS", "SSSSSSSS", "SSSSSSSS", "SSSSSSSS", "SKKSSKKS", "SSSKKSSS", "SSSSSSSS", "SMMMMMMS"];
      return [
        b(-1, 0, 2, 12, 2, bone, -2),
        b(-1, 0, 2, 12, 2, bone, 2),
        b(-1.5, 12, 3, 1.6, 6.4, "#a9a9a9"),
        b(-1, 13, 2, 10, 1.6, "#a9a9a9"),
        ...[15, 17.3, 19.6].map((y) => b(-1.7, y, 3.4, 1.1, 8, bone)),
        b(-1.6, 22, 3.2, 2, 8.4, bone),
        b(-4, 24, 8, 8, 8, "#cdcdcd"),
        ...faceBoxes(face, { K: "#2a2a2a", M: "#5a5a5a" }, 24),
        b(-1, 21, 12.5, 2, 2, bone, 5),
        b(-1, 21, 12.5, 2, 2, bone, -5),
        // bow
        b(11.5, 15, 1, 4, 1, "#7a5128", -5),
        b(12.3, 18.5, 1, 7, 1, "#7a5128", -5),
        b(11.5, 25, 1, 4, 1, "#7a5128", -5),
        b(11, 15, 0.3, 14, 0.3, "#e8e8e8", -5),
      ];
    }
    case "creeper": {
      const boxes: Box[] = [];
      for (const x of [-6, 2]) for (const z of [-2, 2]) boxes.push(b(x, 0, 4, 6, 3.9, "#369a31", z));
      boxes.push(b(-2.2, 6, 4.4, 12, 8, "#47b33f"), b(-4, 18, 8, 8, 8, "#4cbb43"));
      const rnd = mulberry32(99);
      const greens = ["#2f8a2a", "#6dce62", "#3a9c34", "#8fd683", "#2a7326"];
      const patch = () => greens[Math.floor(rnd() * greens.length)];
      for (let i = 0; i < 34; i++) {
        const y = 18 + Math.floor(rnd() * 8);
        const t = Math.floor(rnd() * 8) - 4;
        const side = i % 3;
        if (side === 0) boxes.push(b(t, y, 1, 1, 0.12, patch(), 4));
        else if (side === 1) boxes.push(b(t, 26, 1, 0.12, 1, patch(), Math.floor(rnd() * 8) - 3.5));
        else boxes.push(b(t, y, 1, 1, 0.12, patch(), -4));
      }
      for (let i = 0; i < 16; i++) {
        const y = 6 + Math.floor(rnd() * 12);
        boxes.push(b(2.2, y, 0.12, 1, 1, patch(), Math.floor(rnd() * 8) - 3.5));
        boxes.push(b(Math.floor(rnd() * 4) - 2, y, 1, 1, 0.12, patch(), 4));
      }
      const face = ["SSSSSSSS", "SSSSSSSS", "SKKSSKKS", "SKKSSKKS", "SSSKKSSS", "SSKKKKSS", "SSKKKKSS", "SSKSSKSS"];
      boxes.push(...faceBoxes(face, { K: "#10200e" }, 18));
      return boxes;
    }
    case "dummy": {
      const face = ["SSSSSSSS", "SSSSSSSS", "SKSSSSKS", "SKKSSKKS", "SSSKKSSS", "SKSSSSKS", "SKKKKKKS", "SSKSSKSS"];
      return [
        b(-1.2, 0, 2.4, 11, 2.4, "#7c5530"),
        b(-4, 0, 8, 1.2, 8, "#6b6b6b"),
        b(-2.8, 10, 5.6, 14, 10, "#d9b43a"),
        b(-2.9, 12, 5.8, 1, 10.2, "#a4602e"),
        b(-2.9, 21.5, 5.8, 1, 10.2, "#a4602e"),
        b(-1, 19, 2, 2.2, 19, "#8a5a2c"),
        b(2.8, 13.5, 0.2, 9, 9, "#f2f2f2"),
        b(3, 14.5, 0.15, 7, 7, "#c23a2b"),
        b(3.15, 16, 0.15, 4, 4, "#f2f2f2"),
        b(3.3, 17, 0.15, 2, 2, "#c23a2b"),
        b(-4, 24, 8, 8, 8, "#e0861e"),
        b(-1, 32, 2, 1.5, 2, "#5d7a2a"),
        ...faceBoxes(face, { K: "#ffd23f" }, 24),
      ];
    }
  }
}

const MOB_UNIT = SPX * 0.92;

export class Mob {
  readonly group = new THREE.Group();
  private tilt = new THREE.Group();
  private mesh: THREE.Mesh;
  private mats: Materials;
  readonly kind: MobKind;
  hp: number;
  readonly maxHp: number;
  private flash = 0;
  private knock = 0;
  private knockV = 0;
  private state: "alive" | "dying" | "gone" | "spawning" = "alive";
  private timer = 0;
  private base = new THREE.Vector3();
  /** called when the corpse disappears (poof particles) */
  onPoof: (p: THREE.Vector3) => void = () => {};

  constructor(kind: MobKind, mats: Materials, x: number) {
    this.kind = kind;
    this.mats = mats;
    this.mesh = voxelMesh(cached(`mob:${kind}`, () => mobBoxes(kind), MOB_UNIT), mats.voxel);
    this.tilt.add(this.mesh);
    this.group.add(this.tilt);
    this.group.position.set(x, 0, 0.1);
    this.base.copy(this.group.position);
    this.group.rotation.y = Math.PI + 0.42;
    this.maxHp = MOB_INFO[kind].hp;
    this.hp = this.maxHp;
  }

  get alive() {
    return this.state === "alive";
  }

  center(out = new THREE.Vector3()) {
    this.group.updateWorldMatrix(true, false);
    return this.group.localToWorld(out.set(0, MOB_INFO[this.kind].chest * MOB_UNIT, 0));
  }

  hit(damage: number, push = 1) {
    if (this.state !== "alive") return false;
    this.hp = Math.max(0, this.hp - damage);
    this.flash = 0.2;
    this.knockV += Math.min(2.6, 0.35 + damage * 0.12) * push;
    if (this.hp <= 0) {
      this.state = "dying";
      this.timer = 0;
      return true;
    }
    return false;
  }

  update(dt: number, time: number) {
    this.flash = Math.max(0, this.flash - dt);
    this.knockV += (-60 * this.knock - 11 * this.knockV) * dt;
    this.knock += this.knockV * dt;
    this.group.position.x = this.base.x + Math.min(0.7, this.knock * 0.6);

    let hurt = this.flash > 0;
    if (this.state === "alive") {
      this.tilt.rotation.set(Math.sin(time * 1.6 + this.base.x) * 0.025, Math.sin(time * 0.7) * 0.08, 0);
    } else if (this.state === "dying") {
      this.timer += dt;
      const k = Math.min(1, this.timer / 0.45);
      this.tilt.rotation.z = k * k * (Math.PI / 2);
      hurt = true;
      if (this.timer > 0.95) {
        this.state = "gone";
        this.timer = 0;
        this.group.visible = false;
        this.onPoof(this.center());
      }
    } else if (this.state === "gone") {
      this.timer += dt;
      if (this.timer > 1.3) {
        this.state = "spawning";
        this.timer = 0;
        this.group.visible = true;
        this.tilt.rotation.set(0, 0, 0);
        this.knock = this.knockV = 0;
        this.hp = this.maxHp;
      }
    } else {
      this.timer += dt;
      const k = Math.min(1, this.timer / 0.4);
      this.tilt.scale.setScalar(0.2 + 0.8 * (1 - (1 - k) * (1 - k)));
      this.tilt.rotation.y = (1 - k) * Math.PI;
      if (k >= 1) this.state = "alive";
    }
    this.mesh.material = hurt ? this.mats.hurt : this.mats.voxel;
  }
}
