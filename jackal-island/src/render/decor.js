// Декор и заготовки транспорта: лопасти мельницы, флаги, лодка и багги.
// Модели создаются кодом, поэтому будущий пак транспорта можно подключить без изменения мира.
const THREE = window.THREE;
import { boxesGeometry } from './boxes.js';
import { modelMaterial } from './materials.js';

const box = (x, y, z, w, h, d, color) => [x, y, z, w, h, d, color];

export class Decor {
  constructor(scene, uniforms, renderer) {
    this.scene = scene;
    this.uniforms = uniforms;
    this.renderer = renderer;
    this.group = new THREE.Group();
    scene.add(this.group);
    this.material = modelMaterial(uniforms);
    this.geometries = [];
    this.windmill = null;
    this.flags = [];
    this.vehicles = [];
    this.game = null;
  }

  mesh(boxes, position, yaw = 0) {
    const geometry = boxesGeometry(boxes, 1);
    this.geometries.push(geometry);
    const mesh = new THREE.Mesh(geometry, this.material);
    mesh.position.set(position.x, position.y, position.z);
    mesh.rotation.y = yaw;
    this.group.add(mesh);
    return mesh;
  }

  setGame(game) {
    this.clear();
    this.game = game;
    const f = game.features;
    if (f.windmill) this.makeWindmill(f.windmill);
    for (const flag of f.flags || []) this.makeFlag(flag);
    for (const vehicle of f.vehicles || []) this.makeVehicle(vehicle);
  }

  makeWindmill(p) {
    const hub = this.mesh([
      box(-0.22, -0.22, -0.22, 0.44, 0.44, 0.44, '#4b3525'),
      box(-0.1, -0.1, -0.1, 0.2, 0.2, 0.2, '#a58a62'),
    ], p);
    const blades = new THREE.Group();
    blades.position.set(p.x, p.y, p.z);
    this.group.add(blades);
    for (let i = 0; i < 4; i++) {
      const geometry = boxesGeometry([
        box(-0.09, 0.15, -0.09, 0.18, 3.1, 0.18, '#6b4a2a'),
        box(-0.28, 0.65, -0.12, 0.56, 2.1, 0.24, '#d8c59a'),
        box(-0.28, 0.65, 0.12, 0.56, 2.1, 0.04, '#8a6a42'),
      ], 1);
      this.geometries.push(geometry);
      const blade = new THREE.Mesh(geometry, this.material);
      blade.rotation.x = i * Math.PI / 2;
      blades.add(blade);
    }
    this.windmill = { hub, blades };
  }

  makeFlag(p) {
    const geometry = boxesGeometry([
      box(0, 0, -0.035, 1.25, 0.65, 0.07, p.color || '#b0231d'),
      box(0.82, 0.18, -0.04, 0.43, 0.29, 0.08, '#f0d28a'),
    ], 1);
    this.geometries.push(geometry);
    const cloth = new THREE.Mesh(geometry, this.material);
    cloth.position.set(p.x, p.y, p.z);
    this.group.add(cloth);
    this.flags.push({ cloth, phase: this.flags.length * 1.7, x: p.x, y: p.y, z: p.z });
  }

  makeVehicle(v) {
    let boxes;
    if (v.type === 'boat') {
      boxes = [
        box(-0.75, 0, -1.8, 1.5, 0.35, 3.6, '#6b4a2a'),
        box(-0.9, 0.25, -1.5, 0.18, 0.45, 3, '#8a6238'),
        box(0.72, 0.25, -1.5, 0.18, 0.45, 3, '#8a6238'),
        box(-0.65, 0.35, -1.4, 1.3, 0.18, 2.8, '#a57845'),
        box(-0.5, 0.53, -0.7, 1, 0.65, 1.1, '#4a5a62'),
        box(-0.42, 0.58, -0.78, 0.84, 0.35, 0.08, '#9fc4d0'),
        box(-0.06, 1.18, 0.3, 0.12, 2.1, 0.12, '#5a3b22'),
        box(-0.35, 2.7, 0.3, 0.7, 0.08, 0.08, '#c9ccd2'),
      ];
    } else {
      boxes = [
        box(-0.8, 0.25, -1.25, 1.6, 0.35, 2.5, '#4a4e56'),
        box(-0.65, 0.6, -0.65, 1.3, 0.65, 1.25, '#59634a'),
        box(-0.55, 0.68, -0.72, 1.1, 0.35, 0.08, '#9fc4d0'),
        box(-0.7, 1.25, -0.55, 1.4, 0.12, 1.1, '#2f3129'),
        box(-0.85, 0.05, -1.05, 0.22, 0.65, 0.65, '#1d1d20'),
        box(0.63, 0.05, -1.05, 0.22, 0.65, 0.65, '#1d1d20'),
        box(-0.85, 0.05, 0.65, 0.22, 0.65, 0.65, '#1d1d20'),
        box(0.63, 0.05, 0.65, 0.22, 0.65, 0.65, '#1d1d20'),
        box(-0.55, 0.65, 1.05, 1.1, 0.45, 0.35, '#6b4a2a'),
      ];
    }
    const mesh = this.mesh(boxes, v, v.yaw || 0);
    mesh.userData.placeholder = true;
    this.vehicles.push({ mesh, baseY: v.y, phase: this.vehicles.length * 2.1, type: v.type });
  }

  update(game, dt) {
    if (!this.game) return;
    const time = this.renderer.time;
    const wind = game.weather?.wind || 0.15;
    if (this.windmill) this.windmill.blades.rotation.x = time * (0.35 + wind * 0.8);
    for (const flag of this.flags) {
      flag.cloth.rotation.y = Math.sin(time * (1.4 + wind * 2) + flag.phase) * (0.08 + wind * 0.12);
      flag.cloth.scale.x = 0.92 + Math.sin(time * 2.2 + flag.phase) * 0.08;
    }
    for (const vehicle of this.vehicles) {
      if (vehicle.type === 'boat') vehicle.mesh.position.y = vehicle.baseY + Math.sin(time * 1.4 + vehicle.phase) * 0.06;
    }
    const [sky, glow] = this.renderer.lightAt(this.renderer.camera.position.x, this.renderer.camera.position.y, this.renderer.camera.position.z);
    this.material.uniforms.uSky.value = Math.max(0.25, sky);
    this.material.uniforms.uGlow.value = glow;
  }

  clear() {
    for (const child of [...this.group.children]) this.group.remove(child);
    for (const geometry of this.geometries) geometry.dispose();
    this.geometries.length = 0;
    this.windmill = null;
    this.flags.length = 0;
    this.vehicles.length = 0;
    this.game = null;
  }
}
