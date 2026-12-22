// Воксельные модели оружия из пака: от первого лица, в руках у бандитов и на земле.
// Пиксель пака = 1/40 м, ствол в пространстве вида смотрит в -z.
import { ARSENAL, PROPS } from '../data/arsenal.js';
import { boxesGeometry } from './boxes.js';

const THREE = window.THREE;
export const GUN_PX = 1 / 40;
const PACK_UNIT = 0.09; // единицы сцены пака на пиксель

// Точка пака (x — к дулу, y — вверх, z — вправо) → пространство вида.
export const toView = ([x, y, z = 0]) => [z, y, -x];

// Каждый следующий куб чуть больше предыдущих, чтобы грани не мерцали.
function viewBox([x, y, w, h, d, color, z = 0], i) {
  const e = i * 0.0035;
  return [z - d / 2 - e / 2, y - e / 2, -(x + w) - e / 2, d + e, h + e, w + e, color];
}

const cache = new Map();
function cached(key, build) {
  let geo = cache.get(key);
  if (!geo) {
    geo = build();
    cache.set(key, geo);
  }
  return geo;
}

const partGeometry = (id, name) => cached(`${id}:${name}`, () => {
  const def = ARSENAL[id];
  return boxesGeometry(def.parts[name].map(viewBox), GUN_PX, toView(def.pivots?.[name] || [0, 0, 0]));
});

const propGeometry = (name) => cached(`prop:${name}`, () => boxesGeometry(PROPS[name].map(viewBox), GUN_PX));

// Куб пака → куб в пикселях руки персонажа: ствол вдоль руки (-y), верх в -z.
export function heldBoxes(id, hand, scale) {
  const def = ARSENAL[id];
  const [gx, gy] = def.grip;
  const out = [];
  let i = 0;
  for (const [name, boxes] of Object.entries(def.parts)) {
    if (name === 'magInner') continue;
    for (const [x, y, w, h, d, color, z = 0] of boxes) {
      const e = (i++) * 0.002;
      out.push([
        hand[0] + (z - d / 2) * scale - e / 2,
        hand[1] - (x + w - gx) * scale - e / 2,
        hand[2] - (y + h - gy) * scale - e / 2,
        d * scale + e, w * scale + e, h * scale + e, color,
      ]);
    }
  }
  return out;
}

// Габариты модели в пикселях пака.
export function gunBounds(id) {
  const box = { x0: Infinity, y0: Infinity, x1: -Infinity, y1: -Infinity };
  for (const boxes of Object.values(ARSENAL[id].parts)) {
    for (const [x, y, w, h] of boxes) {
      box.x0 = Math.min(box.x0, x);
      box.y0 = Math.min(box.y0, y);
      box.x1 = Math.max(box.x1, x + w);
      box.y1 = Math.max(box.y1, y + h);
    }
  }
  return box;
}

// Слитая модель для лежащего на земле оружия (начало координат — в центре).
export function droppedGunGeometry(id) {
  return cached(`drop:${id}`, () => {
    const b = gunBounds(id);
    const boxes = Object.entries(ARSENAL[id].parts)
      .filter(([name]) => name !== 'magInner')
      .flatMap(([, list]) => list)
      .map(viewBox);
    return boxesGeometry(boxes, GUN_PX, [0, (b.y0 + b.y1) / 2, -(b.x0 + b.x1) / 2]);
  });
}

// Граната РПГ в полёте (начало координат — на оси).
export const rocketGeometry = () => partGeometry('rpg7', 'rocket');

// Модель из подвижных частей. group — начало координат пака, holder вращается вокруг рукояти.
export class GunModel {
  constructor(id, material, glass) {
    this.def = ARSENAL[id];
    this.root = new THREE.Group();
    this.holder = new THREE.Group();
    this.group = new THREE.Group();
    this.grip = new THREE.Vector3(...toView(this.def.grip)).multiplyScalar(GUN_PX);
    this.holder.position.copy(this.grip);
    this.group.position.copy(this.grip).negate();
    this.holder.add(this.group);
    this.root.add(this.holder);
    this.parts = {};
    this.rest = {};
    const names = Object.keys(this.def.parts);
    for (const name of names) {
      const see = this.def.glass?.includes(name);
      this.parts[name] = new THREE.Mesh(partGeometry(id, name), see ? glass : material);
    }
    for (const name of names) {
      const pivot = this.def.pivots?.[name] || [0, 0, 0];
      const parent = this.def.parents?.[name];
      const base = (parent && this.def.pivots?.[parent]) || [0, 0, 0];
      const rest = new THREE.Vector3(...toView(pivot)).sub(new THREE.Vector3(...toView(base))).multiplyScalar(GUN_PX);
      this.rest[name] = rest;
      this.parts[name].position.copy(rest);
      (parent ? this.parts[parent] : this.group).add(this.parts[name]);
    }
    this.props = {};
    this.material = material;
    const b = gunBounds(id);
    this.top = 0;
    for (const name of ['body', 'slide', 'cover']) {
      for (const [x, y, w, h] of this.def.parts[name] || []) if (x + w / 2 > b.x0 + 1) this.top = Math.max(this.top, y + h);
    }
  }

  // part: [dx, dy, dz, rx, ry, rz, видимость] в осях пака.
  setPart(name, v) {
    const mesh = this.parts[name];
    if (!mesh) return;
    const rest = this.rest[name];
    if (!v) {
      mesh.position.copy(rest);
      mesh.rotation.set(0, 0, 0);
      mesh.visible = true;
      return;
    }
    mesh.position.set(rest.x + v[2] * GUN_PX, rest.y + v[1] * GUN_PX, rest.z - v[0] * GUN_PX);
    mesh.rotation.set(v[5], v[4], -v[3], 'ZYX');
    mesh.visible = v[6] > 0.5;
  }

  // prop: [x, y, z, поворот вокруг оси вбок, видимость]
  setProp(name, v) {
    let mesh = this.props[name];
    if (!v || v[4] < 0.5) {
      if (mesh) mesh.visible = false;
      return;
    }
    if (!mesh) {
      mesh = new THREE.Mesh(propGeometry(name), this.material);
      this.props[name] = mesh;
      this.group.add(mesh);
    }
    mesh.visible = true;
    mesh.position.set(v[2] * GUN_PX, v[1] * GUN_PX, -v[0] * GUN_PX);
    mesh.rotation.set(v[3], 0, 0);
  }

  // Поза всей модели: [dx, dy, dz (в единицах пака), rx, ry, rz] плюс отдача.
  setGun(g, kick = 0) {
    const k = GUN_PX / PACK_UNIT;
    this.holder.position.set(this.grip.x + g[2] * k, this.grip.y + g[1] * k + kick * 0.012, this.grip.z - g[0] * k + kick * 0.07);
    this.holder.rotation.set(g[5] + kick * 0.2, g[4], -g[3], 'ZYX');
  }

  // Точка в пикселях пака → координаты сцены, где лежит root.
  point(p, out = new THREE.Vector3()) {
    this.root.updateMatrix();
    this.holder.updateMatrix();
    this.group.updateMatrix();
    return out.set(p[2] || 0, p[1], -p[0]).multiplyScalar(GUN_PX)
      .applyMatrix4(this.group.matrix).applyMatrix4(this.holder.matrix).applyMatrix4(this.root.matrix);
  }
}
