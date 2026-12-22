// Модели из кубиков: персонажи, животные, оружие в руках и предметы.
import { TILE } from './textures.js';

const THREE = window.THREE;
const HUMAN = 1.8 / 32;
const ANIMAL = 1 / 16;

const FACE_SHADE = [0.74, 0.74, 1, 0.55, 0.88, 0.88]; // +x -x +y -y +z -z
const FACE_VERTS = [
  [[1, 0, 1], [1, 0, 0], [1, 1, 0], [1, 1, 1]],
  [[0, 0, 0], [0, 0, 1], [0, 1, 1], [0, 1, 0]],
  [[0, 1, 1], [1, 1, 1], [1, 1, 0], [0, 1, 0]],
  [[0, 0, 0], [1, 0, 0], [1, 0, 1], [0, 0, 1]],
  [[0, 0, 1], [1, 0, 1], [1, 1, 1], [0, 1, 1]],
  [[1, 0, 0], [0, 0, 0], [0, 1, 0], [1, 1, 0]],
];

// boxes: [x, y, z, w, h, d, '#rrggbb'] в пикселях модели, pivot вычитается.
export function boxesGeometry(boxes, scale, pivot = [0, 0, 0]) {
  const position = [];
  const color = [];
  const index = [];
  const c = new THREE.Color();
  let n = 0;
  for (const [x, y, z, w, h, d, hex] of boxes) {
    c.set(hex);
    for (let f = 0; f < 6; f++) {
      for (const [vx, vy, vz] of FACE_VERTS[f]) {
        position.push((x + vx * w - pivot[0]) * scale, (y + vy * h - pivot[1]) * scale, (z + vz * d - pivot[2]) * scale);
        color.push(c.r * FACE_SHADE[f], c.g * FACE_SHADE[f], c.b * FACE_SHADE[f]);
      }
      index.push(n, n + 1, n + 2, n, n + 2, n + 3);
      n += 4;
    }
  }
  const geo = new THREE.BufferGeometry();
  geo.setAttribute('position', new THREE.Float32BufferAttribute(position, 3));
  geo.setAttribute('color', new THREE.Float32BufferAttribute(color, 3));
  geo.setIndex(index);
  geo.computeBoundingSphere();
  return geo;
}

// Лицо смотрит в -z. Мелкие детали чуть выступают из кубика.
function face(boxes, { skin = '#d9a57a', eyes = '#2b1d14', brows = '#3a281a', mouth = '#8a4a36', patch = false } = {}) {
  boxes.push([-3, 27.4, -4.12, 2, 1.2, 0.2, '#f2f0ea'], [1, 27.4, -4.12, 2, 1.2, 0.2, '#f2f0ea']);
  boxes.push([-2, 27.4, -4.2, 1, 1.2, 0.2, eyes], [1, 27.4, -4.2, 1, 1.2, 0.2, eyes]);
  boxes.push([-3, 29, -4.18, 2.2, 0.7, 0.2, brows], [0.8, 29, -4.18, 2.2, 0.7, 0.2, brows]);
  boxes.push([-0.7, 25.8, -4.6, 1.4, 1.6, 0.8, skin]);
  boxes.push([-2, 24.9, -4.12, 4, 0.7, 0.2, mouth]);
  if (patch) boxes.push([0.6, 26.9, -4.35, 2.8, 2.2, 0.3, '#141414'], [-4.2, 28.6, -4.25, 8.4, 0.6, 0.2, '#141414']);
}

function hair(boxes, color, { long = false, top = true } = {}) {
  if (top) boxes.push([-4.3, 31, -4.3, 8.6, 1.5, 8.6, color]);
  boxes.push([-4.3, long ? 22 : 27, 3.4, 8.6, long ? 9 : 4.5, 1, color]);
  boxes.push([-4.35, 28, -1, 0.6, 3.5, 5, color], [3.75, 28, -1, 0.6, 3.5, 5, color]);
}

function humanParts(o) {
  const skin = o.skin || '#d9a57a';
  const head = [[-4, 24, -4, 8, 8, 8, skin]];
  face(head, { skin, patch: o.patch, eyes: o.eyes });
  if (o.hair) hair(head, o.hair, { long: o.longHair, top: !o.hat });
  if (o.beard) head.push([-4.25, 23.2, -4.35, 8.5, 3.2, 1.6, o.beard], [-3, 22.4, -4.35, 6, 1, 1.4, o.beard]);
  if (o.bandana) {
    head.push([-4.3, 24, -4.45, 8.6, 3, 2.6, o.bandana], [-4.3, 24.4, -2, 8.6, 1.6, 6.4, o.bandana]);
    head.push([-1, 23.6, 3.9, 2, 2.6, 1, o.bandana]);
  }
  if (o.hat) head.push(...o.hat);
  if (o.scar) head.push([1.6, 26, -4.22, 0.5, 5, 0.2, '#8e3a32'], [1.1, 27, -4.22, 1.5, 0.5, 0.2, '#8e3a32']);

  const body = [[-4, 12, -2, 8, 12, 4, o.shirt]];
  if (o.vest) body.push([-4.2, 13, -2.25, 3, 11.1, 4.5, o.vest], [1.2, 13, -2.25, 3, 11.1, 4.5, o.vest], [-4.2, 13, 1.6, 8.4, 11, 0.7, o.vest]);
  if (o.belt) body.push([-4.2, 12, -2.3, 8.4, 1.4, 4.6, o.belt], [-1, 12.1, -2.5, 2, 1.2, 0.3, '#c9a23c']);
  if (o.body) body.push(...o.body);

  const sleeve = o.sleeve || o.shirt;
  const arm = (x0, hook) => {
    const list = [[x0, 15, -2, 4, 9, 4, sleeve], [x0 + 0.1, 12, -1.9, 3.8, 3, 3.8, skin]];
    if (hook) {
      list.length = 1;
      list.push([x0 + 1, 13, -1, 2, 2, 2, '#5a3b22'], [x0 + 1.6, 9.5, -0.5, 0.8, 3.5, 1, '#c9ccd2'], [x0 + 1.6, 9.5, -2.5, 0.8, 1, 2, '#c9ccd2'], [x0 + 1.6, 10, -2.7, 0.8, 2, 0.6, '#c9ccd2']);
    }
    if (o.armband && x0 < 0) list.push([x0 - 0.15, 20, -2.15, 4.3, 1.8, 4.3, o.armband]);
    return list;
  };
  const leg = (x0) => [[x0, 3, -2, 4, 9, 4, o.pants], [x0 - 0.1, 0, -2.3, 4.2, 3.4, 4.6, o.boots || '#221d19']];
  return {
    head: { pivot: [0, 24, 0], boxes: head },
    body: { pivot: [0, 12, 0], boxes: body },
    armL: { pivot: [-6, 22, 0], boxes: arm(-8, o.hook) },
    armR: { pivot: [6, 22, 0], boxes: arm(4, false) },
    legL: { pivot: [-2, 12, 0], boxes: leg(-4) },
    legR: { pivot: [2, 12, 0], boxes: leg(0) },
  };
}

// Оружие в правой руке: вдоль руки (-y), рукоять в +z.
const HELD_GUNS = {
  pistol: [[5.3, 8.5, -1.4, 1.4, 5.5, 1.6, '#2b2d31'], [5.3, 12.6, 0, 1.4, 1.6, 2.4, '#3a2c20']],
  rifle: [[5.1, 5.5, -1.6, 1.8, 10, 2, '#2b2d31'], [5.6, -0.5, -1.2, 0.8, 6, 0.8, '#3b3d42'], [5.3, 8.5, 0.3, 1.4, 1.8, 3.6, '#202124'], [5.3, 15, -1.4, 1.4, 4, 2.4, '#6b4424'], [5.1, 7, -1.9, 1.8, 4, 0.6, '#6b4424']],
  shotgun: [[5.4, 0, -1.4, 1.2, 13, 1.2, '#3b3d42'], [5.2, 4.5, -0.5, 1.6, 4, 1.4, '#6b4424'], [5.3, 11, -1.6, 1.6, 5, 2, '#2b2d31'], [5.3, 15, -0.8, 1.4, 5, 2.2, '#6b4424']],
  sniper: [[5.6, -5, -1.3, 0.8, 14, 0.8, '#2b2d31'], [5.3, 8, -1.7, 1.4, 8, 1.8, '#4b5a34'], [5.4, 9.5, -3.2, 1.2, 5, 1.2, '#111114'], [5.3, 15, -1.4, 1.4, 5, 2.6, '#4b5a34']],
};

const HAT_HOOK = [
  [-6, 30.6, -6, 12, 1, 12, '#161418'], [-4.2, 31.4, -4.2, 8.4, 3.6, 8.4, '#1d1a20'],
  [-1.6, 32, -4.4, 3.2, 2.2, 0.3, '#e8e2d2'], [-4.3, 31.4, -4.3, 8.6, 0.8, 8.6, '#8e1f1f'],
  [3.8, 33, 0, 1, 4, 1, '#d8423a'],
];
const HAT_CAPTAIN = [[-4.5, 31, -4.5, 9, 2.2, 9, '#eef0f2'], [-4, 30.6, -6, 8, 0.8, 2.4, '#1c2440'], [-1, 31.4, -4.7, 2, 1.4, 0.3, '#d8b23f']];
const HOOD = (c) => [[-4.6, 30, -4.6, 9.2, 3, 9.2, c], [-4.6, 24, 2.4, 9.2, 7, 2.4, c], [-4.6, 24, -3, 1, 7, 6, c], [3.6, 24, -3, 1, 7, 6, c]];
const BERET = [[-4.4, 31, -4.4, 8.8, 1.8, 8.8, '#1f1f22'], [1, 32.6, -1, 2, 1, 2, '#1f1f22']];

const HUMANS = {
  thug: { skin: '#cf9a70', shirt: '#6a5843', vest: '#3d2f24', pants: '#403e37', belt: '#2a1f17', hair: '#2b1c12', bandana: '#a8261d', gun: 'pistol' },
  gunner: { skin: '#c48c63', shirt: '#56643b', pants: '#2f3129', belt: '#1d1b17', vest: '#3a4128', hat: BERET, bandana: '#1f1f22', gun: 'rifle' },
  brute: { skin: '#c99068', shirt: '#4a2e26', sleeve: '#c99068', pants: '#2b2a30', belt: '#141214', vest: '#1f1b1a', beard: '#4a2f1d', bandana: null, gun: 'shotgun', scale: 1.15 },
  sniper: { skin: '#cf9a70', shirt: '#3f4a32', pants: '#38422c', hat: HOOD('#4a5a36'), bandana: '#3f4a32', gun: 'sniper' },
  scar: { skin: '#c48c63', shirt: '#2f2b2c', vest: '#59301f', pants: '#1f1e22', belt: '#141214', hair: '#141010', scar: true, armband: '#b3261e', gun: 'rifle', scale: 1.08 },
  hook: { skin: '#c48c63', shirt: '#8e1f1f', vest: '#6a1414', pants: '#232026', belt: '#d8b23f', beard: '#19120d', patch: true, hat: HAT_HOOK, hook: false, gun: 'rifle', scale: 1.2, hookHand: true },
  matvey: { shirt: '#2f4a6b', pants: '#3b3630', belt: '#2a1f17', hair: '#b8b8b4', beard: '#c8c8c2' },
  stepan: { skin: '#c99870', shirt: '#7a7a74', pants: '#323a4a', body: [[-3.6, 6, -2.4, 7.2, 13, 0.5, '#6b4a2c'], [-4.15, 19, -2.35, 8.3, 0.8, 0.3, '#6b4a2c']], beard: '#5a3b22', hat: [[-4.4, 30, -4.6, 8.8, 1, 0.5, '#2a2a2a'], [-3.2, 29.6, -4.9, 2.4, 2, 0.4, '#8a6a2a'], [0.8, 29.6, -4.9, 2.4, 2, 0.4, '#8a6a2a'], [-4.3, 31.2, -4.3, 8.6, 0.8, 8.6, '#5a3b22']] },
  marfa: { shirt: '#7a3b4a', pants: '#5a2b38', hair: '#4a2a18', longHair: true, hat: [[-4.5, 30, -4.5, 9, 2.6, 9, '#c8372d'], [-4.5, 26, 2.6, 9, 4.2, 2.2, '#c8372d']], body: [[-5, 2, -3, 10, 11, 6, '#8a4a5a'], [-4.2, 13, -2.35, 8.4, 7, 0.3, '#e8dcc0']] },
  anna: { skin: '#e2b08a', shirt: '#eef0f2', pants: '#4a5266', hair: '#7a4a24', longHair: true, body: [[-4.2, 6, -2.2, 8.4, 6, 4.4, '#eef0f2'], [-3, 18, -2.4, 2, 0.8, 0.3, '#c0392b'], [-2.4, 17.4, -2.4, 0.8, 2, 0.3, '#c0392b']] },
  prisoner: { skin: '#cf9a70', shirt: '#8a8478', pants: '#4a463e', hair: '#3a2a1a', beard: '#4a3626', body: [[-4.3, 17, -2.3, 8.6, 1, 4.6, '#a58a5a'], [-4.3, 19, -2.3, 8.6, 1, 4.6, '#a58a5a']] },
  captain: { shirt: '#1c2a4a', pants: '#1c2440', belt: '#111114', beard: '#d8d8d4', hat: HAT_CAPTAIN, body: [[-1, 22, -2.3, 2, 1, 0.3, '#d8b23f'], [-1, 19, -2.3, 2, 1, 0.3, '#d8b23f'], [-1, 16, -2.3, 2, 1, 0.3, '#d8b23f']] },
};

function quadruped({ bodyBoxes, headBoxes, headPivot, legs, legColor, legW, legH, tail }) {
  const parts = {
    body: { pivot: [0, 0, 0], boxes: bodyBoxes },
    head: { pivot: headPivot, boxes: headBoxes },
  };
  legs.forEach(([x, z], i) => {
    parts[`leg${i}`] = { pivot: [x + legW / 2, legH, z + legW / 2], boxes: [[x, 0, z, legW, legH, legW, legColor]] };
  });
  if (tail) parts.tail = tail;
  return parts;
}

const ANIMALS = {
  pig: () => quadruped({
    bodyBoxes: [[-5, 6, -7, 10, 8, 15, '#e79a94']],
    headBoxes: [[-4, 7, -13, 8, 8, 7, '#e8a29c'], [-2, 8, -14.2, 4, 3, 1.4, '#d87c78'], [-1.3, 9, -14.4, 0.8, 1, 0.3, '#6a3a38'], [0.5, 9, -14.4, 0.8, 1, 0.3, '#6a3a38'], [-3, 11.5, -13.2, 1.4, 1.4, 0.3, '#1d1412'], [1.6, 11.5, -13.2, 1.4, 1.4, 0.3, '#1d1412'], [-4.2, 14, -11, 2, 2, 2, '#d8857f'], [2.2, 14, -11, 2, 2, 2, '#d8857f']],
    headPivot: [0, 11, -7], legs: [[-5, -7], [1, -7], [-5, 4], [1, 4]], legColor: '#d88a84', legW: 4, legH: 6,
    tail: { pivot: [0, 12, 8], boxes: [[-0.5, 11, 8, 1, 1, 2, '#d87c78']] },
  }),
  cow: () => quadruped({
    bodyBoxes: [[-6, 10, -9, 12, 10, 18, '#4a3426'], [-6.1, 13, -5, 12.2, 5, 6, '#e8e2d6'], [-4, 19.9, 1, 8, 0.2, 6, '#e8e2d6'], [-2, 8.5, 3, 4, 1.6, 4, '#e0a0a0']],
    headBoxes: [[-4, 15, -15, 8, 8, 6, '#4a3426'], [-2.6, 15, -15.3, 5.2, 3.2, 0.4, '#c9a48a'], [-1.6, 16, -15.5, 1, 1, 0.3, '#3a2418'], [0.6, 16, -15.5, 1, 1, 0.3, '#3a2418'], [-3.2, 19.4, -15.2, 1.6, 1.4, 0.3, '#0e0b0a'], [1.6, 19.4, -15.2, 1.6, 1.4, 0.3, '#0e0b0a'], [-1.2, 18, -15.2, 2.4, 5, 0.3, '#e8e2d6'], [-5.4, 21, -13, 1.6, 3, 1.4, '#e8dcc0'], [3.8, 21, -13, 1.6, 3, 1.4, '#e8dcc0']],
    headPivot: [0, 18, -9], legs: [[-6, -9], [2, -9], [-6, 5], [2, 5]], legColor: '#3a281c', legW: 4, legH: 10,
    tail: { pivot: [0, 19, 9], boxes: [[-0.5, 9, 9, 1, 10, 1, '#3a281c']] },
  }),
  chicken: () => ({
    body: { pivot: [0, 0, 0], boxes: [[-3, 5, -4, 6, 6, 8, '#f0ede6'], [-2, 8, 3.5, 4, 4, 2, '#e3ded2']] },
    head: { pivot: [0, 10, -3], boxes: [[-2, 9, -6, 4, 6, 3, '#f4f1ea'], [-2, 11, -8, 4, 2, 2, '#e79a1e'], [-1, 9.4, -7, 2, 1.6, 1, '#c0392b'], [-0.6, 15, -5.5, 1.2, 1.6, 2, '#d5332a'], [-2.2, 13, -5.6, 0.3, 1, 1, '#141414'], [1.9, 13, -5.6, 0.3, 1, 1, '#141414']] },
    leg0: { pivot: [-1.5, 5, 0], boxes: [[-2, 0, -0.5, 1, 5, 1, '#d8901e'], [-2.5, 0, -2, 2, 0.5, 2, '#d8901e']] },
    leg1: { pivot: [1.5, 5, 0], boxes: [[1, 0, -0.5, 1, 5, 1, '#d8901e'], [0.5, 0, -2, 2, 0.5, 2, '#d8901e']] },
    wingL: { pivot: [-3, 10, 0], boxes: [[-4, 6, -3, 1, 4, 6, '#e8e4da']] },
    wingR: { pivot: [3, 10, 0], boxes: [[3, 6, -3, 1, 4, 6, '#e8e4da']] },
  }),
  wolf: () => quadruped({
    bodyBoxes: [[-3, 7, -2, 6, 6, 10, '#7d7f86'], [-4, 7.5, -6, 8, 7.5, 5, '#8f9198'], [-2.6, 6.8, -5.6, 5.2, 1, 4, '#b8b9be']],
    headBoxes: [[-3, 9, -11, 6, 6, 5, '#8a8c93'], [-1.6, 9, -14, 3.2, 3, 3, '#a9aab0'], [-0.8, 11, -14.3, 1.6, 1, 0.4, '#141414'], [-2.4, 12.4, -11.2, 1.4, 1, 0.3, '#f2c230'], [1, 12.4, -11.2, 1.4, 1, 0.3, '#f2c230'], [-3, 15, -9, 2, 2.4, 1.4, '#6e7078'], [1, 15, -9, 2, 2.4, 1.4, '#6e7078']],
    headPivot: [0, 11, -6], legs: [[-3, -5], [1, -5], [-3, 5], [1, 5]], legColor: '#6e7078', legW: 2, legH: 8,
    tail: { pivot: [0, 12, 8], boxes: [[-1.2, 10.5, 8, 2.4, 2.4, 8, '#7d7f86'], [-1, 10.7, 15.6, 2, 2, 1, '#e8e8ea']] },
  }),
};

// Создаёт группу частей для существа. material — общий для всех частей.
export function createEntityModel(type, material) {
  const human = HUMANS[type];
  const parts = human ? humanParts({ ...human, hook: !!human.hookHand }) : (ANIMALS[type] || ANIMALS.pig)();
  const scale = human ? HUMAN * (human.scale || 1) : ANIMAL;
  if (human?.gun) parts.armR.boxes.push(...HELD_GUNS[human.gun]);
  const root = new THREE.Group();
  const inner = new THREE.Group();
  root.add(inner);
  const out = {};
  for (const [name, part] of Object.entries(parts)) {
    const mesh = new THREE.Mesh(boxesGeometry(part.boxes, scale, part.pivot), material);
    mesh.position.set(part.pivot[0] * scale, part.pivot[1] * scale, part.pivot[2] * scale);
    inner.add(mesh);
    out[name] = mesh;
  }
  return { root, inner, parts: out, human: !!human, armed: !!human?.gun };
}

export const headTop = (type) => (HUMANS[type] ? 1.8 * (HUMANS[type].scale || 1) : 1);

// ——— Оружие от первого лица (пиксель = 1/40 м), ствол в -z ———
const SKIN = '#d9a57a';
const SLEEVE = '#3f5a6b';
const rightArm = (x, y, z) => [[x, y, z, 3.4, 3.4, 4, SKIN], [x + 0.1, y - 0.5, z + 3.6, 3.6, 4, 9, SLEEVE]];
const leftArm = (x, y, z) => [[x, y, z, 3, 3, 4, SKIN], [x - 1.2, y - 1.5, z + 3, 3.4, 3.6, 8, SLEEVE]];

const VIEW_MODELS = {
  hand: [[-1.5, -3.5, -7, 3.2, 3.2, 8, SKIN], [-1.3, -3.9, 0.6, 3.6, 3.8, 10, SLEEVE]],
  pistol: [
    [-1, 0, -11, 2, 2.6, 13, '#2b2d31'], [-0.9, -1.2, -9, 1.8, 1.3, 10, '#3f424a'], [-0.35, 2.6, -10.5, 0.7, 0.7, 1, '#111'],
    [-0.8, 2.6, 0.5, 1.6, 0.8, 1, '#111'], [-0.95, -6.5, -0.8, 1.9, 6, 3, '#4a3424'], [-0.5, -2.6, -3.5, 1, 0.5, 3, '#2b2d31'],
    ...rightArm(-1.6, -7.6, -1.2),
  ],
  shotgun: [
    [-0.7, 0.8, -26, 1.4, 1.4, 24, '#3b3d42'], [-0.6, -0.8, -22, 1.2, 1.3, 18, '#2b2d31'], [-1.2, -1.3, -16, 2.4, 2.2, 6, '#7a4e28'],
    [-1.3, -1.4, -3, 2.6, 4, 8, '#34363c'], [-1.1, -3, 5, 2.2, 3.8, 9, '#6b4424'], [-0.3, 2.2, -25, 0.6, 0.6, 0.8, '#c9a23c'],
    ...rightArm(-1.4, -5.6, 2), ...leftArm(-2.8, -3.4, -15),
  ],
  rifle: [
    [-1.3, -1, -8, 2.6, 3.4, 13, '#2b2d31'], [-0.45, 0.3, -22, 0.9, 0.9, 14, '#3b3d42'], [-1.2, -0.8, -16, 2.4, 2.5, 8, '#7a4e28'],
    [-0.9, -4.6, -5, 1.8, 4, 2.8, '#1f2023'], [-0.9, -7.4, -6, 1.8, 3.2, 2.8, '#26272b'], [-1.1, -2, 5, 2.2, 3.6, 7.5, '#7a4e28'],
    [-0.35, 2.4, -1, 0.7, 1.3, 1.2, '#111'], [-0.3, 1.2, -20.5, 0.6, 2, 0.8, '#111'], [-1, -4.6, 1, 2, 3.8, 2.2, '#5a3a20'],
    ...rightArm(-1.4, -5.4, 1), ...leftArm(-2.8, -3.6, -14),
  ],
  sniper: [
    [-0.45, 0.2, -32, 0.9, 0.9, 24, '#2b2d31'], [-0.7, 0, -34, 1.4, 1.3, 2.4, '#1b1c1f'], [-1.2, -1.4, -9, 2.4, 3, 15, '#4b5a34'],
    [-1, 2.2, -8, 2, 2, 11, '#141418'], [-1.2, 2, -9.5, 2.4, 2.4, 1.6, '#1d1f24'], [-0.8, 2.4, -9.7, 1.6, 1.6, 0.3, '#6fd8ff'],
    [-1.1, -3, 6, 2.2, 4.4, 9, '#4b5a34'], [-0.8, -4.2, -1.5, 1.6, 3, 2.4, '#1f2023'],
    ...rightArm(-1.4, -5.6, 1), ...leftArm(-2.8, -3.6, -13),
  ],
  grenade: [[-2, -2, -5, 4, 5, 4, '#4a6b2a'], [-2.2, -0.2, -5.2, 4.4, 0.8, 4.4, '#34501d'], [-0.8, 3, -3.8, 1.6, 1, 1.6, '#8a8c93'], [0, 3.6, -3.2, 3, 0.6, 0.6, '#c9ccd2'], ...rightArm(-1.6, -5, -4)],
};

const TOOL_HEAD = { wood_pickaxe: '#b98a4f', stone_pickaxe: '#8e9098', iron_pickaxe: '#e4e6ea' };

function toolBoxes(key) {
  const handle = [[-0.7, -8, -0.7, 1.4, 17, 1.4, '#7a5328']];
  const hand = rightArm(-1.7, -9, -1.8);
  if (TOOL_HEAD[key]) {
    const c = TOOL_HEAD[key];
    return [...handle, [-0.8, 8, -6, 1.6, 2, 12, c], [-0.8, 7, -7, 1.6, 1.4, 2, c], [-0.8, 7, 5, 1.6, 1.4, 2, c], ...hand];
  }
  if (key === 'axe') return [...handle, [-0.8, 5.5, -5, 1.6, 4.5, 4.4, '#8e9098'], [-0.8, 4.8, -5.6, 1.6, 5.8, 0.8, '#c9ccd2'], ...hand];
  if (key === 'shovel') return [...handle, [-2, 9, -0.6, 4, 5, 1.2, '#9a9ea8'], [-1.4, 14, -0.5, 2.8, 1, 1, '#9a9ea8'], ...hand];
  if (key === 'knife') return [[-0.6, -4, -0.8, 1.2, 4.6, 1.6, '#4a3424'], [-1.2, 0.4, -0.9, 2.4, 0.8, 1.8, '#1c1c20'], [-0.3, 1.2, -0.9, 0.6, 7, 1.6, '#c9ccd2'], [-0.3, 8.2, -0.5, 0.6, 1.4, 0.9, '#e8e8ee'], ...rightArm(-1.7, -5.4, -1.8)];
  return [[-0.7, -5, -1, 1.4, 5.6, 2, '#4a3424'], [-1.4, 0.4, -1.1, 2.8, 0.9, 2.2, '#1c1c20'], [-0.35, 1.3, -1.6, 0.7, 13, 2.6, '#c9ccd2'], [-0.35, 14.3, -1, 0.7, 1.6, 2, '#e8e8ee'], ...rightArm(-1.7, -6.4, -1.8)];
}

export function createViewModel(key, material) {
  const boxes = VIEW_MODELS[key] || (TOOL_HEAD[key] || ['axe', 'shovel', 'knife', 'machete'].includes(key) ? toolBoxes(key) : null);
  if (!boxes) return null;
  return new THREE.Mesh(boxesGeometry(boxes, 1 / 40), material);
}

export const handMesh = (material) => new THREE.Mesh(boxesGeometry(VIEW_MODELS.hand, 1 / 40), material);

// Предмет из значка: каждый непрозрачный пиксель — кубик (как в Minecraft).
export function extrudedIcon(data, material, size = 0.4) {
  const boxes = [];
  for (let y = 0; y < TILE; y++) {
    for (let x = 0; x < TILE; x++) {
      const i = (y * TILE + x) * 4;
      if (data[i + 3] < 128) continue;
      const hex = `#${((data[i] << 16) | (data[i + 1] << 8) | data[i + 2]).toString(16).padStart(6, '0')}`;
      boxes.push([x - 8, 7 - y, -0.5, 1, 1, 1, hex]);
    }
  }
  return new THREE.Mesh(boxesGeometry(boxes, size / TILE), material);
}
