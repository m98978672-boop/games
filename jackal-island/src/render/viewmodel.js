// Всё, что игрок держит в руках: кулак, инструменты, блоки, оружие с руками,
// отдача, перезарядка по кадрам, передёргивание, гильзы и выпавшие магазины.
import { ITEMS } from '../game/items.js';
import { PLAYER } from '../core/constants.js';
import { lookVector } from '../game/combat.js';
import { cyclePlan } from '../game/gunanim.js';
import { poseAt } from '../data/timeline.js';
import { createViewModel, handMesh, extrudedIcon, boxesGeometry } from './models.js';
import { GunModel, toView, GUN_PX } from './guns.js';
import { flatIcon } from './icons.js';

const THREE = window.THREE;
const lerp = (a, b, t) => a + (b - a) * t;
const approach = (a, b, k, dt) => lerp(a, b, 1 - Math.exp(-k * dt));

export const FLAT_IN_HAND = new Set(['torch', 'lantern', 'ladder', 'flower_red', 'flower_yellow', 'mushroom', 'bed', 'wire']);

// Где держать оружие: позиция рукояти в камере, масштаб, глубина при прицеливании.
const HOLD = {
  pistol: { pos: [0.14, -0.15, -0.37], scale: 0.85, aimZ: -0.36 },
  rifle: { pos: [0.16, -0.17, -0.31], scale: 0.72, aimZ: -0.27 },
  long: { pos: [0.16, -0.175, -0.3], scale: 0.62, aimZ: -0.25 },
  heavy: { pos: [0.19, -0.25, -0.33], scale: 0.66, aimZ: -0.3 },
  rpg: { pos: [0.2, -0.17, -0.22], scale: 0.7, aimZ: -0.2 },
};
const CATEGORY = {
  pm: 'pistol', glock: 'pistol', deagle: 'pistol', python: 'pistol',
  r870: 'long', izh43: 'long', mosin: 'long', svd: 'long', awp: 'long',
  m249: 'heavy', m134: 'heavy', rpg7: 'rpg',
};
// Ход затвора за выстрел (пиксели пака).
const SLIDE = { pm: 3, glock: 3.2, deagle: 3.4, ak47: 3, svd: 2.8, scar: 2.6, uzi: 1.6, mp5: 1.6, m4a1: 0 };
// Импульс отдачи по классу оружия (пружина из пака).
const KICK = { pistol: 7, magnum: 13, smg: 3.4, rifle: 6, heavy: 8, shotgun: 15, sniper: 17, mg: 3.6, minigun: 1.4, rocket: 10 };
const SHOULDERS = [new THREE.Vector3(0.34, -0.5, 0.02), new THREE.Vector3(-0.3, -0.52, -0.04)];
const FORWARD = new THREE.Vector3(0, 0, 1);

export class ViewModel {
  constructor(renderer) {
    this.renderer = renderer;
    this.scene = renderer.viewScene;
    this.material = renderer.viewMaterial;
    this.glass = renderer.viewGlass;
    this.root = new THREE.Group();
    this.scene.add(this.root);
    this.item = null;
    this.key = null;
    this.kind = 'hand';
    this.gun = null;
    this.equip = 1;
    this.light = -1;
    this.sway = { x: 0, y: 0, yaw: 0, pitch: 0 };
    this.recoil = 0;
    this.recoilV = 0;
    this.slide = 0;
    this.cyl = 0;
    this.cylShown = 0;
    this.spinAngle = 0;
    this.cycle = null;
    this.anim = { plan: null, t: 0 };

    this.arms = [this.makeArm(0), this.makeArm(1)];
    this.flashSprite = null;
    this.flashTime = 0;
    this.debris = [];
    this.casingGeo = {
      brass: boxesGeometry([[-0.35, -0.35, -0.9, 0.7, 0.7, 1.8, '#d9a93a']], GUN_PX),
      big: boxesGeometry([[-0.45, -0.45, -1.4, 0.9, 0.9, 2.8, '#c99532']], GUN_PX),
      shell: boxesGeometry([[-0.55, -0.55, -1, 1.1, 1.1, 2, '#c23a2b'], [-0.6, -0.6, 0.6, 1.2, 1.2, 0.6, '#e2b341']], GUN_PX),
    };
  }

  makeArm(side) {
    const arm = new THREE.Group();
    const hand = new THREE.Mesh(boxesGeometry([[-1.7, -1.6, -1.6, 3.4, 3.2, 4.2, '#d9a57a']], GUN_PX), this.material);
    const sleeve = new THREE.Mesh(boxesGeometry([[-1.95, -1.9, 0, 3.9, 3.8, 1, side ? '#35505f' : '#3f5a6b']], GUN_PX), this.material);
    sleeve.position.z = 2.6 * GUN_PX;
    arm.add(hand, sleeve);
    arm.userData.sleeve = sleeve;
    arm.visible = false;
    this.scene.add(arm);
    return arm;
  }

  placeArm(index, target) {
    const arm = this.arms[index];
    const dir = this.tmpDir ||= new THREE.Vector3();
    dir.copy(SHOULDERS[index]).sub(target);
    const len = dir.length() || 1;
    arm.position.copy(target);
    arm.quaternion.setFromUnitVectors(FORWARD, dir.divideScalar(len));
    arm.userData.sleeve.scale.z = Math.max(2, len / GUN_PX - 2.6);
    arm.visible = true;
  }

  reset() {
    this.key = null;
    this.cycle = null;
    this.recoil = 0;
    this.recoilV = 0;
    for (const d of this.debris) this.scene.remove(d.mesh);
    this.debris.length = 0;
  }

  setItem(key) {
    if (this.group) {
      this.root.remove(this.group);
      if (!this.gun) this.group.traverse((o) => o.geometry?.dispose());
    }
    const info = ITEMS[key];
    const group = new THREE.Group();
    this.gun = null;
    this.kind = 'hand';
    let mesh = info?.type === 'gun' ? null : createViewModel(key, this.material);
    if (info?.type === 'gun') {
      this.kind = 'gun';
      this.gun = new GunModel(info.model, this.material, this.glass);
      this.hold = HOLD[CATEGORY[info.model] || 'rifle'];
      group.scale.setScalar(this.hold.scale);
      group.add(this.gun.root);
    } else if (mesh) {
      this.kind = key === 'hand' ? 'hand' : info?.type === 'throwable' ? 'throwable' : 'tool';
      group.add(mesh);
    } else if (info?.type === 'block' && !FLAT_IN_HAND.has(key)) {
      this.kind = 'block';
      mesh = this.renderer.blockMesh(info.block, 0.12);
      mesh.rotation.y = Math.PI / 4;
      group.add(mesh);
      this.blockMesh = mesh;
      const hand = handMesh(this.material);
      hand.position.set(0.03, -0.1, 0.08);
      hand.scale.setScalar(0.8);
      group.add(hand);
    } else if (info) {
      this.kind = 'icon';
      mesh = extrudedIcon(flatIcon(key) || flatIcon('coin'), this.material, 0.2);
      mesh.rotation.y = -0.4;
      group.add(mesh);
      const hand = handMesh(this.material);
      hand.position.set(0.05, -0.08, 0.09);
      hand.scale.setScalar(0.8);
      group.add(hand);
    } else {
      group.add(handMesh(this.material));
    }
    this.group = group;
    this.item = info || null;
    this.root.add(group);
    this.key = key;
    this.equip = 0;
    this.light = -1;
    this.cycle = null;
    this.slide = 0;
    this.anim.plan = null;
    for (const arm of this.arms) arm.visible = false;
  }

  // Выстрел игрока: отдача, вспышка, гильзы, затвор, барабан.
  onShot(game) {
    if (!this.gun) return;
    const item = this.item;
    const mode = item.mode;
    this.recoilV += KICK[item.sound] ?? 5;
    this.slide = 1;
    if (mode === 'revolver') this.cyl += Math.PI / 3;
    this.flash(item);
    const slot = game.player.inventory.slots[game.player.selected];
    if (mode === 'semi' || mode === 'auto' || mode === 'minigun') {
      const def = this.gun.def;
      const down = item.model === 'p90' || item.model === 'm249';
      const kind = item.sound === 'sniper' || item.sound === 'heavy' ? 'big' : item.sound === 'shotgun' ? 'shell' : 'brass';
      this.casing(def.eject, [-0.9, down ? -1.2 : 3.4, down ? 1.6 : 3], kind);
    }
    if ((mode === 'pump' || mode === 'bolt') && slot?.ammo > 0) {
      const tl = cyclePlan(item);
      if (tl) {
        const speed = Math.max(1, (0.22 + tl.duration) * item.rate);
        this.cycle = { tl, t: -0.22, speed };
      }
    }
    if (mode === 'rocket') {
      const back = this.gun.point(this.gun.def.eject);
      this.group.localToWorld(back);
      this.backblast = back;
    }
  }

  flash(item) {
    if (!this.flashSprite) {
      this.flashSprite = new THREE.Sprite(new THREE.SpriteMaterial({ map: this.renderer.effects.flashTexture, transparent: true, depthWrite: false, depthTest: false, blending: THREE.AdditiveBlending }));
    }
    const sprite = this.flashSprite;
    sprite.position.set(...toView(this.gun.def.muzzle)).multiplyScalar(GUN_PX);
    const size = item.sound === 'shotgun' || item.sound === 'rocket' ? 0.42 : item.sound === 'sniper' ? 0.36 : item.sound === 'pistol' || item.sound === 'smg' ? 0.2 : 0.28;
    sprite.scale.set(size, size, 1);
    sprite.material.rotation = Math.random() * 3;
    sprite.visible = true;
    this.gun.group.add(sprite);
    this.flashTime = 0.05;
  }

  // Точка гильзы и скорость заданы в пикселях оружия.
  casing(at, vel, kind, count = 1) {
    this.root.updateMatrixWorld(true);
    const origin = this.gun.point(at).applyMatrix4(this.group.matrixWorld);
    const quat = this.gun.holder.getWorldQuaternion(new THREE.Quaternion());
    for (let i = 0; i < count; i++) {
      const v = new THREE.Vector3(...toView(vel)).applyQuaternion(quat).multiplyScalar(0.22);
      v.x += (Math.random() - 0.5) * 0.3;
      v.y += (Math.random() - 0.5) * 0.2;
      const mesh = new THREE.Mesh(this.casingGeo[kind] || this.casingGeo.brass, this.material);
      mesh.position.copy(origin);
      mesh.quaternion.copy(quat);
      this.spawnDebris(mesh, v, 0.9, -3.2);
    }
  }

  dropMag() {
    const mag = this.gun.parts.mag;
    if (!mag) return;
    this.root.updateMatrixWorld(true);
    const mesh = new THREE.Mesh(mag.geometry, mag.material);
    mag.getWorldPosition(mesh.position);
    mag.getWorldQuaternion(mesh.quaternion);
    mag.getWorldScale(mesh.scale);
    this.spawnDebris(mesh, new THREE.Vector3(0, -0.15, 0), 0.9, -2.6);
  }

  spawnDebris(mesh, v, life, gravity) {
    if (this.debris.length > 24) this.scene.remove(this.debris.shift().mesh);
    this.scene.add(mesh);
    this.debris.push({ mesh, v, life, gravity, spin: (Math.random() - 0.5) * 12 });
  }

  updateDebris(dt) {
    let n = 0;
    for (const d of this.debris) {
      d.life -= dt;
      if (d.life <= 0) {
        this.scene.remove(d.mesh);
        continue;
      }
      d.v.y += d.gravity * dt;
      d.mesh.position.addScaledVector(d.v, dt);
      d.mesh.rotateX(d.spin * dt);
      this.debris[n++] = d;
    }
    this.debris.length = n;
    if (this.flashTime > 0) {
      this.flashTime -= dt;
      if (this.flashTime <= 0 && this.flashSprite) this.flashSprite.visible = false;
    }
  }

  // Точка дула в мире — для трассеров и дымка.
  muzzleWorld(game) {
    const p = game.player;
    const dir = lookVector(p.yaw, p.pitch);
    const right = { x: Math.cos(p.yaw), z: -Math.sin(p.yaw) };
    const side = 0.18 * (1 - p.aim);
    const cam = this.renderer.camera.position;
    const def = this.gun?.def;
    const reach = def ? 0.3 + (def.muzzle[0] - def.grip[0]) * GUN_PX * 0.8 : 0.7;
    return {
      x: cam.x + dir.x * reach + right.x * side,
      y: cam.y + dir.y * reach - 0.12 * (1 - p.aim * 0.6),
      z: cam.z + dir.z * reach + right.z * side,
    };
  }

  update(game, dt) {
    const p = game.player;
    const slot = p.inventory.slots[p.selected];
    let key = slot ? slot.id : 'hand';
    if (p.meleeSwing > 0) key = p.inventory.has('machete') ? 'machete' : p.inventory.has('knife') ? 'knife' : 'hand';
    if (key !== this.key) this.setItem(key);
    this.equip = Math.min(1, this.equip + dt * 5.5);

    const dyaw = Math.atan2(Math.sin(p.yaw - this.sway.yaw), Math.cos(p.yaw - this.sway.yaw));
    const dpitch = p.pitch - this.sway.pitch;
    this.sway.yaw = p.yaw;
    this.sway.pitch = p.pitch;
    this.sway.x = approach(this.sway.x, Math.max(-0.05, Math.min(0.05, dyaw * 0.8)), 9, dt);
    this.sway.y = approach(this.sway.y, Math.max(-0.05, Math.min(0.05, -dpitch * 0.8)), 9, dt);
    // Пружина отдачи.
    this.recoilV += (-190 * this.recoil - 20 * this.recoilV) * Math.min(dt, 1 / 30);
    this.recoil += this.recoilV * Math.min(dt, 1 / 30);
    this.slide = Math.max(0, this.slide - dt * 11);

    const aim = p.aim;
    const root = this.root;
    const pos = root.position;
    const rot = root.rotation;
    rot.set(0, 0, 0);
    switch (this.kind) {
      case 'gun': {
        const { pos: hip, scale, aimZ } = this.hold;
        const g = this.gun.grip;
        const hx = hip[0] - g.x * scale;
        const hy = hip[1] - g.y * scale;
        const hz = hip[2] - g.z * scale;
        const ay = -(this.gun.top + 0.25) * GUN_PX * scale;
        const az = aimZ - g.z * scale;
        pos.set(lerp(hx, 0, aim), lerp(hy, ay, aim), lerp(hz, az, aim));
        rot.y = lerp(0.04, 0, aim);
        break;
      }
      case 'tool':
        pos.set(0.34, -0.23, -0.5);
        rot.set(-0.45, -0.35, 0.05);
        break;
      case 'throwable':
        pos.set(0.24, -0.2, -0.42);
        break;
      case 'block':
        pos.set(0.29, -0.22, -0.5);
        break;
      case 'icon':
        pos.set(0.24, -0.16, -0.44);
        break;
      default:
        pos.set(0.34, -0.32, -0.52);
        rot.set(0.35, 0.35, 0);
    }
    const swing = p.meleeSwing > 0 ? 1 - p.meleeSwing / 0.35 : p.swing > 0 ? 1 - p.swing : 0;
    if (swing > 0 && this.kind !== 'gun') {
      const k = Math.sin(swing * Math.PI);
      // Голая рука бьёт вперёд и вверх, чтобы не уходить за панель.
      const hand = this.kind === 'hand';
      rot.x -= k * (this.kind === 'tool' ? 0.95 : hand ? 0.25 : 0.6);
      rot.z += k * 0.3;
      pos.x -= k * 0.1;
      pos.y += hand ? k * 0.07 : 0;
      pos.z -= k * 0.08;
    }
    if (p.using) {
      const t = Math.min(1, p.using.t * 4);
      pos.x = lerp(pos.x, 0.04, t);
      pos.y = lerp(pos.y, -0.14, t) + Math.sin(this.renderer.time * 22) * 0.012;
      pos.z = lerp(pos.z, -0.3, t);
    }
    pos.x += Math.sin(this.renderer.bobTime) * 0.012 * this.renderer.bobAmp * (1 - aim * 0.85) + this.sway.x * (1 - aim * 0.7);
    pos.y += -Math.abs(Math.cos(this.renderer.bobTime)) * 0.012 * this.renderer.bobAmp * (1 - aim * 0.85) + this.sway.y * (1 - aim * 0.7);
    pos.y -= (1 - this.equip) * 0.3;
    if (p.sneaking) pos.y -= 0.012;

    if (this.kind === 'gun') this.animateGun(game, dt);
    this.updateDebris(dt);
    this.updateLight(game);
  }

  animateGun(game, dt) {
    const p = game.player;
    const item = this.item;
    const gun = this.gun;
    const def = gun.def;
    const slot = p.inventory.slots[p.selected];
    let pose = null;
    const state = p.reloading > 0 && p.reload?.key === item.key ? p.reload : null;
    if (state) {
      const t = (1 - p.reloading / p.reloadTotal) * state.tl.duration;
      if (this.anim.plan !== state) {
        this.anim.plan = state;
        this.anim.t = 0;
      }
      this.events(game, state.tl, this.anim.t, t);
      this.anim.t = t;
      pose = poseAt(state.tl, t);
      this.cycle = null;
    } else {
      this.anim.plan = null;
      if (this.cycle) {
        const c = this.cycle;
        const prev = c.t;
        c.t += dt * c.speed;
        this.events(game, c.tl, prev, c.t);
        if (c.t >= c.tl.duration) this.cycle = null;
        else if (c.t >= 0) pose = poseAt(c.tl, c.t);
      }
    }
    pose ||= poseAt(null, 0);
    const travel = SLIDE[item.model];
    if (!state && travel) {
      const locked = def.reload === 'pistol' && slot && slot.ammo <= 0;
      const x = locked ? -travel : -travel * this.slide;
      if (x !== 0) pose.parts.slide = [x, 0, 0, 0, 0, 0, 1];
    }
    if (item.mode === 'revolver') {
      this.cylShown = approach(this.cylShown, this.cyl, 18, dt);
      if (!state) {
        pose.parts.cyl = [0, 0, 0, this.cylShown, 0, 0, 1];
        pose.parts.hammer = [0, 0, 0, 0, 0, 0.7 * this.slide, 1];
      }
    }
    if (item.mode === 'minigun') {
      this.spinAngle += dt * 26 * p.spin;
      if (!state) pose.parts.barrels = [0, 0, 0, this.spinAngle, 0, 0, 1];
    }
    if (item.mode === 'rocket' && !state && slot && slot.ammo <= 0) pose.parts.rocket = [0, 0, 0, 0, 0, 0, 0];

    gun.setGun(pose.gun, this.recoil);
    for (const name in gun.parts) gun.setPart(name, pose.parts[name]);
    for (const name of ['speedloader', 'shell1', 'shell2', 'clip', 'rounds']) gun.setProp(name, pose.props[name]);

    // Руки тянутся за точками из анимации (или держат рукоять и цевьё).
    this.root.updateMatrix();
    this.group.updateMatrix();
    const right = this.handPoint(pose.rh || def.grip);
    this.placeArm(0, right);
    const left = this.handPoint(pose.lh || def.support);
    this.placeArm(1, left);
    if (p.using) for (const arm of this.arms) arm.visible = false;
  }

  handPoint(px) {
    const v = this.gun.point(px);
    return v.applyMatrix4(this.group.matrix).applyMatrix4(this.root.matrix);
  }

  events(game, tl, from, to) {
    for (const e of tl.events) {
      if (e.t <= from || e.t > to) continue;
      if (e.sfx) game.emit('gunsfx', { name: e.sfx });
      if (e.dropMag) this.dropMag();
      if (e.casings) this.casing(e.casings.at, e.casings.vel, e.casings.kind, Math.min(6, e.casings.count));
    }
  }

  updateLight(game) {
    const p = game.player;
    const [sky, glow] = this.renderer.lightAt(p.x, p.y + PLAYER.eye - 0.2, p.z);
    this.material.uniforms.uSky.value = Math.max(sky, 0.18);
    this.material.uniforms.uGlow.value = Math.max(glow, this.flashTime > 0 ? 0.85 : 0);
    this.glass.uniforms.uSky.value = this.material.uniforms.uSky.value;
    this.glass.uniforms.uGlow.value = this.material.uniforms.uGlow.value;
    if (this.kind === 'block') {
      const code = Math.round(sky * 15) * 16 + Math.round(glow * 15);
      if (code !== this.light) {
        this.renderer.setMeshLight(this.blockMesh, Math.max(sky, 0.18), glow);
        this.light = code;
      }
    }
    for (const arm of this.arms) if (this.kind !== 'gun') arm.visible = false;
  }

  get visible() {
    return this.root.visible;
  }

  set visible(v) {
    this.root.visible = v;
    if (!v) for (const arm of this.arms) arm.visible = false;
  }
}
