// Постройки острова. Каждая функция возвращает точки для персонажей и сюжета.
import { SEA, ORIGIN_X, ORIGIN_Z } from '../core/constants.js';
import { hash2, hash3 } from '../core/noise.js';
import { B, BLOCKS } from './blocks.js';
import { LAYOUT } from './sites.js';
import { vein } from './ores.js';

// Постройки задаются в проектных координатах; мир получает их со сдвигом.
function designView(world) {
  return {
    get: (x, y, z) => world.get(x + ORIGIN_X, y, z + ORIGIN_Z),
    place: (x, y, z, id) => world.place(x + ORIGIN_X, y, z + ORIGIN_Z, id),
    isSolid: (x, y, z) => world.isSolid(x + ORIGIN_X, y, z + ORIGIN_Z),
    container: (x, y, z, key) => world.containers.set(world.index(x + ORIGIN_X, y, z + ORIGIN_Z), key),
  };
}

const STONY = new Set([B.stone, B.cobblestone, B.mossy_cobblestone, B.stone_bricks, B.fort_stone, B.bricks]);
const loose = (id) => id === B.air || id === B.water || id === B.leaves || !BLOCKS[id].solid;

function createBuilder(world) {
  const view = designView(world);
  const anchors = new Map(); // 'x,z' -> { x, y, z, ground }
  const b = {
    world: view,
    ground: null, // уровень земли текущей постройки (для фундаментов)
    set(x, y, z, id) {
      view.place(x, y, z, id);
      const g = b.ground;
      if (g !== null && y >= g && y <= g + 1 && BLOCKS[id].solid) {
        const key = `${x},${z}`;
        const old = anchors.get(key);
        if (!old || y < old.y) anchors.set(key, { x, y, z, ground: g });
      }
    },
    fill(x0, y0, z0, x1, y1, z1, id) {
      for (let y = y0; y <= y1; y++) for (let z = z0; z <= z1; z++) for (let x = x0; x <= x1; x++) b.set(x, y, z, id);
    },
    ring(x0, y, z0, x1, z1, id) {
      for (let x = x0; x <= x1; x++) { b.set(x, y, z0, id); b.set(x, y, z1, id); }
      for (let z = z0; z <= z1; z++) { b.set(x0, y, z, id); b.set(x1, y, z, id); }
    },
    get: (x, y, z) => view.get(x, y, z),
    clear(x0, y0, z0, x1, y1, z1) { b.fill(x0, y0, z0, x1, y1, z1, B.air); },
    chest(x, y, z, key, features) {
      b.set(x, y, z, B.chest);
      view.container(x, y, z, key);
      features.chests[key] = { x, y, z };
    },
    // Фундаменты: всё, что стоит на уровне земли, не должно висеть в воздухе.
    foundations() {
      for (const a of anchors.values()) {
        const top = view.get(a.x, a.y, a.z);
        if (loose(top)) continue;
        let fill = B.dirt;
        if (top === B.log || top === B.pole) fill = top;
        else if (STONY.has(top)) fill = top === B.fort_stone || top === B.stone_bricks ? B.stone_bricks : B.cobblestone;
        else if (a.y === a.ground) fill = B.cobblestone;
        for (let y = a.y - 1; y > a.y - 16 && y > 0; y--) {
          if (!loose(view.get(a.x, y, a.z))) break;
          view.place(a.x, y, a.z, fill);
        }
      }
    },
  };
  return b;
}

// Переводит все точки построек из проектных координат в мировые.
function toWorld(f) {
  const point = (p) => { if (p) { p.x += ORIGIN_X; p.z += ORIGIN_Z; } };
  const triple = (p) => { p[0] += ORIGIN_X; p[2] += ORIGIN_Z; };
  const pair = (p) => { p[0] += ORIGIN_X; p[1] += ORIGIN_Z; };
  Object.values(f.npcs).forEach(point);
  for (const g of f.guards) { point(g); g.patrol?.forEach(pair); }
  f.wolves.forEach(point);
  [...f.cage, ...f.gate, ...f.campfires, ...f.beds].forEach(triple);
  Object.values(f.chests).forEach(point);
  [f.spawn, f.villageCenter, f.dock, f.boat, f.mineEntrance, f.mineHall, f.fortGate, f.fortCourt, f.radio, f.towerBase, f.windmill].forEach(point);
  f.dock.coast += ORIGIN_Z;
  [f.taxSpawn, ...f.raidSpawns, ...f.reinforcements].forEach(pair);
  f.flags.forEach(point);
  f.vehicles.forEach(point);
  return f;
}

const at = (x, y, z, yaw = 0) => ({ x: x + 0.5, y, z: z + 0.5, yaw });
const facing = (fromX, fromZ, toX, toZ) => Math.atan2(-(toX - fromX), -(toZ - fromZ));

// Дом с дверью, окнами и шатровой крышей.
function house(b, x0, z0, w, d, door, g, { wall = B.planks, roof = B.thatch, floor = B.dark_planks, corner = B.log } = {}) {
  const x1 = x0 + w - 1;
  const z1 = z0 + d - 1;
  const sy = g + 1;
  b.fill(x0, g, z0, x1, g, z1, floor);
  b.clear(x0, sy, z0, x1, sy + 8, z1);
  for (let y = sy; y <= sy + 3; y++) {
    b.ring(x0, y, z0, x1, z1, wall);
    for (const [x, z] of [[x0, z0], [x1, z0], [x0, z1], [x1, z1]]) b.set(x, y, z, corner);
  }
  const mx = Math.floor((x0 + x1) / 2);
  const mz = Math.floor((z0 + z1) / 2);
  const windows = { n: [[mx, z0], [mx + 1, z0]], s: [[mx, z1], [mx + 1, z1]], w: [[x0, mz]], e: [[x1, mz]] };
  for (const side of ['n', 's', 'w', 'e']) {
    if (side === door) continue;
    for (const [x, z] of windows[side]) b.set(x, sy + 1, z, B.glass);
  }
  const doorPos = { n: [mx, z0], s: [mx, z1], w: [x0, mz], e: [x1, mz] }[door];
  b.set(doorPos[0], sy, doorPos[1], B.air);
  b.set(doorPos[0], sy + 1, doorPos[1], B.air);
  for (let i = 0; i < 10; i++) {
    const ax = x0 - 1 + i;
    const az = z0 - 1 + i;
    const bx = x1 + 1 - i;
    const bz = z1 + 1 - i;
    if (ax > bx || az > bz) break;
    b.ring(ax, sy + 3 + i, az, bx, bz, roof);
    if (bx - ax <= 1 || bz - az <= 1) {
      b.fill(ax, sy + 3 + i, az, bx, sy + 3 + i, bz, roof);
      break;
    }
  }
  // Торцевые стены под крышей уже закрыты кольцами; фонарь внутри.
  b.set(x1 - 1, sy, z0 + 1, B.torch);
}

function tent(b, x, z, g, color) {
  const sy = g + 1;
  for (let dz = 0; dz < 5; dz++) {
    for (const [dx, dy] of [[-2, 0], [-2, 1], [-1, 2], [0, 3], [1, 2], [2, 1], [2, 0]]) b.set(x + dx, sy + dy, z + dz, color);
  }
  for (let dx = -1; dx <= 1; dx++) for (let dy = 0; dy <= 1; dy++) b.set(x + dx, sy + dy, z, color);
  b.set(x, sy + 2, z, color);
  b.set(x - 1, sy, z + 3, B.bed);
}

function watchtower(b, x, z, g, height = 5) {
  const sy = g + 1;
  const top = sy + height;
  for (const [dx, dz] of [[-2, -2], [2, -2], [-2, 2], [2, 2]]) b.fill(x + dx, sy, z + dz, x + dx, top + 2, z + dz, B.log);
  b.fill(x - 2, top, z - 2, x + 2, top, z + 2, B.planks);
  b.ring(x - 2, top + 1, z - 2, x + 2, z + 2, B.air);
  for (const [dx, dz] of [[-2, -2], [2, -2], [-2, 2], [2, 2]]) b.set(x + dx, top + 1, z + dz, B.log);
  for (let dx = -1; dx <= 1; dx++) {
    b.set(x + dx, top + 1, z - 2, B.sandbag);
    b.set(x + dx, top + 1, z + 2, B.sandbag);
  }
  b.set(x - 2, top + 1, z - 1, B.sandbag);
  b.set(x + 2, top + 1, z - 1, B.sandbag);
  // Лестница у южной опоры.
  b.fill(x + 2, sy, z + 1, x + 2, top - 1, z + 1, B.log);
  for (let y = sy; y <= top; y++) b.set(x + 1, y, z + 1, B.ladder_e);
  b.set(x + 1, top + 1, z + 1, B.air);
}

function sandbags(b, x0, z0, x1, z1, g, rows = 1) {
  const len = Math.max(Math.abs(x1 - x0), Math.abs(z1 - z0));
  for (let t = 0; t <= len; t++) {
    const x = Math.round(x0 + ((x1 - x0) * t) / (len || 1));
    const z = Math.round(z0 + ((z1 - z0) * t) / (len || 1));
    for (let r = 0; r < rows; r++) b.set(x, g + 1 + r, z, B.sandbag);
  }
}

function lanternPost(b, x, z, g) {
  b.fill(x, g + 1, z, x, g + 2, z, B.log);
  b.set(x, g + 3, z, B.lantern);
}

// ——— Крушение катера ———
function wreck(b, f) {
  const g = LAYOUT.spawn.y;
  b.ground = g;
  const sy = g + 1;
  for (let x = 186; x <= 197; x++) {
    const half = x >= 197 ? 0 : x >= 195 ? 1 : x <= 186 ? 1 : 2;
    for (let dz = -half; dz <= half; dz++) {
      const z = 351 + dz;
      b.set(x, sy, z, B.dark_planks);
      const edge = Math.abs(dz) === half || x === 186;
      const gap = dz < 0 && x >= 190 && x <= 192;
      if (edge && !gap && hash2(x, z, 7) > 0.12) b.set(x, sy + 1, z, B.planks);
    }
  }
  b.fill(189, sy + 1, 351, 189, sy + 5, 351, B.log);
  b.fill(189, sy + 3, 352, 189, sy + 5, 353, B.wool_white);
  b.set(189, sy + 4, 353, B.air);
  b.set(194, sy + 1, 351, B.campfire);
  b.set(196, sy, 346, B.fuel_barrel);
  b.set(197, sy, 347, B.barrel);
  b.set(184, sy, 348, B.barrel);
  b.set(185, sy, 345, B.planks);
  b.set(199, sy, 350, B.dark_planks);
  b.set(198, sy, 350, B.fuel_barrel);
  b.set(190, sy, 344, B.wire);
  b.set(191, sy, 344, B.wire);
  b.chest(192, sy, 347, 'wreck', f);
  f.spawn = { x: 189.5, y: sy, z: 343.5, yaw: facing(189.5, 343.5, 192.5, 347.5) };
  f.campfires.push([194, sy + 1, 351]);
}

// ——— Рыбачий посёлок ———
function village(b, f) {
  const g = LAYOUT.village.y;
  b.ground = g;
  const sy = g + 1;
  house(b, 134, 270, 8, 7, 's', g); // дом старосты
  b.set(135, sy, 271, B.bed);
  b.set(135, sy, 272, B.bed);
  b.set(137, sy, 271, B.planks);
  b.set(137, sy + 1, 271, B.lantern);
  f.beds.push([135, sy, 271]);

  house(b, 158, 270, 8, 7, 's', g, { wall: B.stone_bricks, corner: B.log, roof: B.dark_planks, floor: B.cobblestone }); // мастерская
  b.set(159, sy, 271, B.crafting_table);
  b.set(160, sy, 271, B.furnace);
  b.set(162, sy, 271, B.iron_block);
  b.set(163, sy, 271, B.barrel);

  house(b, 129, 287, 7, 7, 'e', g); // дом доктора
  b.set(130, sy, 288, B.bed);
  b.set(130, sy, 290, B.bed);
  b.set(132, sy, 292, B.wool_white);
  f.beds.push([130, sy, 288]);

  house(b, 141, 297, 7, 6, 'n', g);
  b.chest(142, sy, 301, 'house', f);
  b.set(146, sy, 300, B.bed);
  f.beds.push([146, sy, 300]);

  house(b, 154, 297, 7, 6, 'n', g, { wall: B.mossy_cobblestone, roof: B.thatch });
  b.set(155, sy, 300, B.bed);

  // Торговый прилавок Марфы.
  for (const [x, z] of [[163, 285], [168, 285], [163, 291], [168, 291]]) b.fill(x, sy, z, x, sy + 2, z, B.log);
  for (let x = 163; x <= 168; x++) for (let z = 285; z <= 291; z++) b.set(x, sy + 3, z, x % 2 ? B.wool_red : B.wool_white);
  for (let z = 286; z <= 290; z++) b.set(164, sy, z, B.planks);
  b.set(167, sy, 286, B.barrel);
  b.set(167, sy + 1, 286, B.lantern);
  b.set(167, sy, 290, B.hay);
  b.set(164, sy + 1, 290, B.lantern);

  // Колодец.
  b.fill(149, g, 281, 151, g, 283, B.cobblestone);
  b.ring(149, sy, 281, 151, 283, B.cobblestone);
  b.set(150, sy, 282, B.air);
  b.set(150, g, 282, B.water);
  b.set(150, g - 1, 282, B.water);
  b.fill(149, sy + 1, 282, 149, sy + 2, 282, B.log);
  b.fill(151, sy + 1, 282, 151, sy + 2, 282, B.log);
  b.fill(148, sy + 3, 281, 152, sy + 3, 283, B.dark_planks);

  b.set(145, sy, 287, B.campfire);
  f.campfires.push([145, sy, 287]);
  b.set(147, sy, 289, B.log);
  b.set(143, sy, 289, B.log);
  lanternPost(b, 143, 280, g);
  lanternPost(b, 156, 291, g);
  lanternPost(b, 156, 277, g);
  lanternPost(b, 139, 286, g);
  for (const [x, z] of [[170, 270], [171, 271], [170, 272]]) b.set(x, sy, z, B.hay);
  b.set(127, sy, 297, B.barrel);
  b.set(128, sy, 297, B.barrel);

  f.npcs.matvey = at(139, sy, 279, facing(139, 279, 150, 283));
  f.npcs.stepan = at(163, sy, 279, facing(163, 279, 150, 283));
  f.npcs.marfa = at(166, sy, 288, Math.PI / 2);
  f.npcs.annaHome = at(138, sy, 291, facing(138, 291, 150, 283));
  f.npcs.prisoner = at(153, sy, 290, facing(153, 290, 150, 283));
  f.villageCenter = { x: 150.5, y: sy, z: 286.5 };
  f.taxSpawn = [186, 279];
  f.raidSpawns = [[150, 250], [186, 283], [116, 284]];

  // Причал на юго-западе (без фундаментов — под настилом вода).
  b.ground = null;
  let coast = 300;
  while (coast < 372 && !(b.get(127, SEA, coast) === B.water && b.get(127, SEA, coast + 2) === B.water)) coast++;
  const deck = SEA + 1;
  for (let z = coast - 3; z <= coast + 10; z++) {
    for (let x = 126; x <= 128; x++) {
      b.set(x, deck, z, B.planks);
      b.clear(x, deck + 1, z, x, deck + 4, z);
      if ((z - coast) % 4 === 0 && (x === 126 || x === 128)) {
        for (let y = deck - 1; y > 1 && (b.get(x, y, z) === B.water || b.get(x, y, z) === B.air); y--) b.set(x, y, z, B.log);
      }
    }
  }
  lanternPost(b, 128, coast + 10, deck);
  for (let z = 299; z < coast - 3; z++) {
    const x = Math.round(132 - ((z - 299) * 5) / Math.max(1, coast - 3 - 299));
    let y = SEA + 12;
    while (y > 1 && !b.world.isSolid(x, y, z)) y--;
    if (b.get(x, y, z) === B.grass || b.get(x, y, z) === B.dirt) b.set(x, y, z, B.path);
  }
  f.dock = { x: 127.5, y: deck + 1, z: coast + 7.5, coast };
  f.boat = { x: 129, y: SEA, z: coast + 4 };
  f.vehicles.push({ type: 'boat', x: 131.5, y: SEA + 1, z: coast + 3.5, yaw: Math.PI });
  f.vehicles.push({ type: 'buggy', x: 174.5, y: g + 1, z: 285.5, yaw: -Math.PI / 2 });
}

// ——— Аванпост у старой мельницы ———
function mill(b, f) {
  const g = LAYOUT.mill.y;
  b.ground = g;
  const sy = g + 1;
  // Мельница.
  for (let y = sy; y <= sy + 9; y++) {
    b.ring(256, y, 266, 260, 270, y < sy + 3 ? B.mossy_cobblestone : B.stone_bricks);
  }
  b.fill(257, g, 267, 259, g, 269, B.planks);
  b.clear(256, sy, 268, 256, sy + 1, 268);
  b.set(258, sy + 5, 266, B.glass);
  b.set(258, sy + 5, 270, B.glass);
  for (let i = 0; i < 3; i++) b.fill(255 + i, sy + 10 + i, 265 + i, 261 - i, sy + 10 + i, 271 - i, B.dark_planks);
  b.set(259, sy, 267, B.barrel);
  b.set(257, sy, 269, B.hay);
  b.set(258, sy + 1, 268, B.lantern);
  // Лопасти крутятся на западной стороне (анимированная модель в render/decor.js).
  const cy = sy + 7;
  const cz = 268;
  b.set(255, cy, cz, B.log);
  f.windmill = { x: 254.7, y: cy + 0.5, z: cz + 0.5 };

  tent(b, 242, 253, g, B.wool_green);
  tent(b, 247, 271, g, B.wool_red);
  tent(b, 259, 246, g, B.wool_green);
  b.set(250, sy, 260, B.campfire);
  f.campfires.push([250, sy, 260]);
  b.set(248, sy, 261, B.log);
  b.set(252, sy, 261, B.log);
  watchtower(b, 243, 246, g, 5);

  // Клетка с доктором.
  b.fill(261, g, 254, 265, g, 258, B.planks);
  b.clear(261, sy, 254, 265, sy + 4, 258);
  for (let y = sy; y <= sy + 2; y++) {
    for (let x = 261; x <= 265; x++) {
      for (let z = 254; z <= 258; z++) {
        if (x === 261 || x === 265 || z === 254 || z === 258) {
          b.set(x, y, z, B.bars);
          f.cage.push([x, y, z]);
        }
      }
    }
  }
  for (let x = 261; x <= 265; x++) {
    for (let z = 254; z <= 258; z++) {
      b.set(x, sy + 3, z, B.bars);
      f.cage.push([x, sy + 3, z]);
    }
  }
  f.npcs.annaCage = at(263, sy, 256, facing(263, 256, 250, 260));

  sandbags(b, 238, 256, 238, 259, g, 1);
  sandbags(b, 238, 264, 238, 267, g, 1);
  sandbags(b, 250, 248, 253, 248, g, 1);
  b.set(254, sy, 252, B.barrel);
  b.set(255, sy, 252, B.barrel);
  b.chest(256, sy, 257, 'mill', f);
  lanternPost(b, 240, 262, g);

  const guard = (type, x, z, extra = {}) => f.guards.push({ tag: `mill:${f.guards.length}`, camp: 'mill', type, x: x + 0.5, y: sy, z: z + 0.5, yaw: facing(x, z, 230, 270), ...extra });
  guard('scar', 259, 260);
  guard('thug', 249, 258);
  guard('thug', 252, 263);
  guard('gunner', 243, 246, { y: sy + 6, post: true });
  guard('thug', 241, 263, { patrol: [[241, 263], [241, 274], [252, 274]] });
  guard('brute', 253, 268);
}

// ——— Стоянка бандитов на дороге ———
function camp(b, f) {
  const { x, z, y: g } = LAYOUT.camp;
  b.ground = g;
  const sy = g + 1;
  tent(b, x - 4, z - 4, g, B.wool_green);
  tent(b, x + 4, z - 2, g, B.wool_red);
  b.set(x, sy, z, B.campfire);
  f.campfires.push([x, sy, z]);
  b.set(x - 2, sy, z + 1, B.log);
  sandbags(b, x - 4, z + 5, x + 1, z + 5, g, 1);
  b.chest(x + 2, sy, z - 3, 'camp', f);
  b.set(x + 3, sy, z + 3, B.barrel);
  const guard = (type, gx, gz, extra = {}) => f.guards.push({ tag: `camp:${f.guards.filter((q) => q.camp === 'camp').length}`, camp: 'camp', type, x: gx + 0.5, y: sy, z: gz + 0.5, yaw: facing(gx, gz, x, z), ...extra });
  guard('thug', x - 1, z + 2);
  guard('thug', x + 1, z - 1);
  guard('gunner', x + 5, z + 4, { patrol: [[x + 5, z + 4], [x - 5, z + 8], [x - 6, z - 2]] });
}

// ——— Старый рудник ———
function mine(b, f) {
  const g = LAYOUT.mine.y;
  b.ground = g;
  const sy = g + 1;
  // Скалистый холм над входом.
  for (let dz = -11; dz <= 9; dz++) {
    for (let dx = -12; dx <= 12; dx++) {
      const x = 104 + dx;
      const z = 180 + dz;
      const r = Math.hypot(dx / 12, dz / 10);
      if (r >= 1 || z > 189) continue;
      const height = Math.round(9 * (1 - r * r) + hash2(x, z, 91) * 2);
      for (let y = sy; y < sy + height; y++) {
        const k = hash3(x, y, z, 92);
        b.set(x, y, z, k < 0.12 ? B.mossy_cobblestone : k < 0.3 ? B.cobblestone : B.stone);
      }
    }
  }
  const shell = (x0, y0, z0, x1, y1, z1) => {
    for (let y = y0 - 1; y <= y1 + 1; y++) {
      for (let z = z0 - 1; z <= z1 + 1; z++) {
        for (let x = x0 - 1; x <= x1 + 1; x++) {
          const id = b.get(x, y, z);
          if (id === B.air || id === B.water || id === B.grass || id === B.path) b.set(x, y, z, B.stone);
        }
      }
    }
  };
  // Наклонный ствол на север, главный зал, штрек и склад.
  // Сначала все стенки (shell), потом все пустоты — иначе стенки перекрывают проходы.
  const floorAt = (i) => Math.max(17, sy - Math.floor(Math.max(0, i - 3) / 1.4));
  const low = 17;
  for (let i = 3; i <= 16; i++) shell(103, floorAt(i), 190 - i, 105, floorAt(i) + 2, 190 - i);
  shell(97, low, 162, 111, low + 3, 173);
  shell(112, low, 166, 118, low + 2, 168);
  shell(119, low, 163, 125, low + 3, 171);
  for (let i = 0; i <= 16; i++) {
    const z = 190 - i;
    const fy = floorAt(i);
    b.fill(103, fy - 1, z, 105, fy - 1, z, hash2(i, 1, 5) < 0.5 ? B.gravel : B.cobblestone);
    b.clear(103, fy, z, 105, fy + 2, z);
    if (i % 4 === 1) {
      b.fill(102, fy, z, 102, fy + 2, z, B.log);
      b.fill(106, fy, z, 106, fy + 2, z, B.log);
      b.fill(102, fy + 3, z, 106, fy + 3, z, B.log);
      b.set(103, fy + 1, z, B.torch);
    }
  }
  b.clear(97, low, 162, 111, low + 3, 173);
  b.fill(97, low - 1, 162, 111, low - 1, 173, B.cobblestone);
  for (const [x, z] of [[100, 165], [108, 165], [100, 170], [108, 170]]) {
    b.fill(x, low, z, x, low + 3, z, B.log);
    b.set(x + 1, low, z, B.torch);
  }
  b.clear(112, low, 166, 118, low + 2, 168);
  b.fill(112, low - 1, 166, 118, low - 1, 168, B.gravel);
  b.clear(119, low, 163, 125, low + 3, 171);
  b.fill(119, low - 1, 163, 125, low - 1, 171, B.cobblestone);
  b.set(120, low, 164, B.torch);
  b.set(124, low, 170, B.torch);
  b.set(120, low, 170, B.barrel);
  b.chest(124, low, 164, 'mine', f);

  // Видимая руда в стенах.
  for (let x = 98; x <= 110; x += 2) {
    b.set(x, low + 1, 161, B.iron_ore);
    b.set(x + 1, low + 2, 161, x % 4 === 0 ? B.sulfur_ore : B.coal_ore);
    if (x < 102 || x > 106) b.set(x, low + 1, 174, B.coal_ore);
  }
  for (let z = 163; z <= 172; z += 2) {
    b.set(96, low + 1, z, B.iron_ore);
    b.set(96, low, z + 1, B.coal_ore);
    b.set(126, low + 1, z, B.iron_ore);
    b.set(126, low + 2, z, B.sulfur_ore);
  }
  b.set(101, low + 3, 174, B.gold_ore);
  b.set(126, low + 1, 170, B.gold_ore);
  for (let n = 0; n < 24; n++) {
    const x = 95 + Math.floor(hash2(n, 1, 93) * 32);
    const z = 160 + Math.floor(hash2(n, 2, 94) * 16);
    const id = n % 3 === 0 ? B.iron_ore : n % 3 === 1 ? B.coal_ore : B.sulfur_ore;
    vein(b.world, x, low + Math.floor(hash2(n, 3, 95) * 4), z, id, 4, 96 + n);
  }
  // Рама входа.
  b.fill(102, sy, 190, 102, sy + 2, 190, B.log);
  b.fill(106, sy, 190, 106, sy + 2, 190, B.log);
  b.fill(102, sy + 3, 190, 106, sy + 3, 190, B.log);
  lanternPost(b, 100, 193, g);
  lanternPost(b, 108, 193, g);
  b.set(110, sy, 195, B.barrel);
  b.set(98, sy, 194, B.crafting_table);

  f.guards.push({ tag: 'mine:0', camp: 'mine', type: 'thug', x: 103.5, y: low, z: 170.5, yaw: Math.PI });
  f.guards.push({ tag: 'mine:1', camp: 'mine', type: 'thug', x: 121.5, y: low, z: 168.5, yaw: Math.PI / 2 });
  f.wolves.push({ tag: 'wolf:0', x: 100.5, y: low, z: 167.5 }, { tag: 'wolf:1', x: 108.5, y: low, z: 168.5 }, { tag: 'wolf:2', x: 122.5, y: low, z: 166.5 });
  f.mineEntrance = { x: 104.5, y: sy, z: 193.5 };
  f.mineHall = { x: 104.5, y: low, z: 168.5 };
}

// ——— Лагерь на карьере ———
function quarry(b, f) {
  const g = LAYOUT.quarry.y;
  b.ground = g;
  const sy = g + 1;
  const px = 148;
  const pz = 104;
  for (let dz = -11; dz <= 11; dz++) {
    for (let dx = -11; dx <= 11; dx++) {
      const r = Math.hypot(dx, dz);
      const depth = Math.max(0, Math.min(6, Math.floor((11 - r) * 0.75)));
      if (depth <= 0) continue;
      const x = px + dx;
      const z = pz + dz;
      b.clear(x, g - depth + 1, z, x, g + 3, z);
      b.set(x, g - depth, z, hash2(x, z, 3) < 0.45 ? B.gravel : B.stone);
    }
  }
  for (let n = 0; n < 40; n++) {
    const a = (n / 40) * Math.PI * 2;
    const x = Math.round(px + Math.cos(a) * (5 + (n % 4)));
    const z = Math.round(pz + Math.sin(a) * (5 + (n % 4)));
    const id = n % 4 === 0 ? B.sulfur_ore : n % 4 === 1 ? B.iron_ore : B.coal_ore;
    vein(b.world, x, g - 1 - (n % 4), z, id, 5, 200 + n, [B.stone, B.dirt, B.gravel]);
  }
  // Штабели камня и вагонетка.
  b.fill(160, sy, 100, 162, sy, 101, B.stone_bricks);
  b.set(161, sy + 1, 100, B.stone_bricks);
  b.fill(136, sy, 106, 137, sy, 108, B.cobblestone);

  tent(b, 140, 122, g, B.wool_green);
  tent(b, 158, 124, g, B.wool_red);
  b.set(150, sy, 124, B.campfire);
  f.campfires.push([150, sy, 124]);
  b.set(148, sy, 125, B.log);
  b.set(152, sy, 125, B.log);
  watchtower(b, 164, 114, g, 6);
  sandbags(b, 144, 130, 147, 130, g, 1);
  sandbags(b, 154, 130, 157, 130, g, 1);
  b.fill(133, sy, 118, 135, sy + 1, 120, B.hay);
  b.set(134, sy + 1, 119, B.air);
  b.chest(143, sy, 118, 'quarry', f);
  b.set(144, sy, 117, B.barrel);
  b.set(144, sy, 119, B.barrel);
  lanternPost(b, 150, 132, g);

  const guard = (type, x, z, extra = {}) => f.guards.push({ tag: `quarry:${f.guards.filter((q) => q.camp === 'quarry').length}`, camp: 'quarry', type, x: x + 0.5, y: sy, z: z + 0.5, yaw: facing(x, z, 150, 150), ...extra });
  guard('sniper', 164, 114, { y: sy + 7, post: true });
  guard('thug', 148, 126);
  guard('thug', 146, 120);
  guard('gunner', 156, 119);
  guard('gunner', 140, 113, { patrol: [[134, 112], [134, 128], [150, 134]] });
  guard('brute', 141, 119);
}

// ——— Форт Крюка ———
function fort(b, f) {
  const g = LAYOUT.fort.y;
  b.ground = g;
  const sy = g + 1;
  const x0 = 252;
  const x1 = 292;
  const z0 = 112;
  const z1 = 148;
  b.fill(x0, g, z0, x1, g, z1, B.red_sand);
  for (let z = 120; z <= 146; z++) b.fill(271, g, z, 273, g, z, B.path);
  // Стены в два блока с зубцами.
  for (let y = sy; y <= sy + 4; y++) {
    b.ring(x0, y, z0, x1, z1, B.fort_stone);
    b.ring(x0 + 1, y, z0 + 1, x1 - 1, z1 - 1, B.fort_stone);
  }
  for (let x = x0; x <= x1; x += 2) { b.set(x, sy + 5, z0, B.fort_stone); b.set(x, sy + 5, z1, B.fort_stone); }
  for (let z = z0; z <= z1; z += 2) { b.set(x0, sy + 5, z, B.fort_stone); b.set(x1, sy + 5, z, B.fort_stone); }
  // Ворота.
  for (let z = z1 - 1; z <= z1; z++) {
    for (let x = 270; x <= 274; x++) {
      for (let y = sy; y <= sy + 3; y++) {
        b.set(x, y, z, B.gate);
        f.gate.push([x, y, z]);
      }
    }
  }
  b.fill(269, sy + 5, z1 - 1, 275, sy + 5, z1, B.fort_stone);
  b.set(272, sy + 6, z1, B.pole);
  b.set(272, sy + 7, z1, B.pole);
  f.flags.push({ x: 272.5, y: sy + 8, z: z1 + 0.5, color: '#b0231d' });
  b.set(269, sy + 4, z1 + 1, B.wool_black);
  b.set(275, sy + 4, z1 + 1, B.wool_black);
  // Угловые башни.
  const towers = [[250, 110], [289, 110], [250, 145], [289, 145]];
  for (const [tx, tz] of towers) {
    for (let y = sy; y <= sy + 7; y++) b.ring(tx, y, tz, tx + 5, tz + 5, B.fort_stone);
    b.fill(tx + 1, g, tz + 1, tx + 4, g, tz + 4, B.cobblestone);
    b.clear(tx + 1, sy, tz + 1, tx + 4, sy + 6, tz + 4);
    b.fill(tx, sy + 8, tz, tx + 5, sy + 8, tz + 5, B.fort_stone);
    for (let x = tx; x <= tx + 5; x += 2) { b.set(x, sy + 9, tz, B.fort_stone); b.set(x + 1, sy + 9, tz + 5, B.fort_stone); }
    for (let z = tz; z <= tz + 5; z += 2) { b.set(tx, sy + 9, z + 1, B.fort_stone); b.set(tx + 5, sy + 9, z, B.fort_stone); }
    // Вход со двора и лестница наверх.
    const doorX = tx < 272 ? tx + 5 : tx;
    const inZ = tz < 130 ? tz + 4 : tz + 1;
    b.clear(doorX, sy, inZ, doorX, sy + 1, inZ);
    const ladderX = tx < 272 ? tx + 1 : tx + 4;
    for (let y = sy; y <= sy + 8; y++) b.set(ladderX, y, tz + 2, tx < 272 ? B.ladder_w : B.ladder_e);
  }
  for (let y = sy; y <= sy + 4; y++) {
    b.set(x0 + 2, y, 130, B.ladder_w);
    b.set(x1 - 2, y, 130, B.ladder_e);
  }
  b.set(x0 + 1, sy + 5, 130, B.air);
  b.set(x1 - 1, sy + 5, 130, B.air);
  // Цитадель атамана.
  b.fill(264, g, 116, 280, g, 126, B.dark_planks);
  for (let y = sy; y <= sy + 4; y++) b.ring(264, y, 116, 280, 126, B.stone_bricks);
  b.clear(265, sy, 117, 279, sy + 4, 125);
  b.fill(264, sy + 5, 116, 280, sy + 5, 126, B.dark_planks);
  b.ring(264, sy + 6, 116, 280, 126, B.stone_bricks);
  b.clear(271, sy, 126, 273, sy + 2, 126);
  for (const x of [267, 269, 275, 277]) { b.set(x, sy + 1, 126, B.bars); b.set(x, sy + 2, 126, B.bars); }
  for (const x of [266, 278]) b.fill(x, sy + 2, 127, x, sy + 4, 127, B.wool_red);
  b.fill(271, g, 119, 273, g, 126, B.wool_red);
  b.chest(272, sy, 117, 'keep', f);
  b.set(266, sy, 118, B.bed);
  b.set(266, sy, 119, B.bed);
  b.set(278, sy, 118, B.barrel);
  b.set(277, sy, 118, B.barrel);
  b.set(279, sy, 119, B.fuel_barrel);
  b.set(266, sy, 124, B.lantern);
  b.set(278, sy, 124, B.lantern);
  b.set(268, sy + 4, 121, B.lantern);
  b.set(276, sy + 4, 121, B.lantern);
  // Казарма.
  house(b, 256, 128, 7, 9, 'e', g, { wall: B.dark_planks, roof: B.dark_planks, floor: B.planks });
  b.set(257, sy, 129, B.bed);
  b.set(257, sy, 131, B.bed);
  b.chest(257, sy, 135, 'barracks', f);
  // Укрытия.
  sandbags(b, 265, 140, 268, 140, g, 1);
  sandbags(b, 276, 140, 279, 140, g, 1);
  sandbags(b, 264, 132, 266, 132, g, 1);
  sandbags(b, 278, 132, 280, 132, g, 1);
  sandbags(b, 270, 135, 271, 135, g, 1);
  b.set(283, sy, 137, B.campfire);
  f.campfires.push([283, sy, 137]);
  b.set(285, sy, 122, B.barrel);
  b.set(286, sy, 122, B.barrel);
  b.fill(284, sy, 118, 286, sy, 120, B.hay);
  lanternPost(b, 268, 145, g);
  lanternPost(b, 276, 145, g);
  lanternPost(b, 268, 130, g);
  lanternPost(b, 276, 130, g);

  const guard = (type, x, z, extra = {}) => f.guards.push({ tag: `fort:${f.guards.filter((q) => q.camp === 'fort').length}`, camp: 'fort', type, x: x + 0.5, y: sy, z: z + 0.5, yaw: facing(x, z, 272, 160), ...extra });
  guard('sniper', 252, 147, { y: sy + 9, post: true });
  guard('sniper', 292, 147, { y: sy + 9, post: true });
  guard('gunner', 267, 138);
  guard('gunner', 277, 138);
  guard('thug', 272, 142);
  guard('thug', 258, 142, { patrol: [[258, 142], [258, 122], [262, 140]] });
  guard('thug', 286, 125, { patrol: [[286, 125], [286, 142], [280, 135]] });
  guard('brute', 272, 132);
  guard('gunner', 260, 139);
  guard('gunner', 282, 128);
  guard('hook', 272, 122);
  f.reinforcements = [[259, 141], [285, 141], [283, 116]];
  f.fortGate = { x: 272.5, y: sy, z: 150.5 };
  f.fortCourt = { x: 272.5, y: sy, z: 140.5 };
}

// ——— Радиовышка ———
function tower(b, f) {
  const g = LAYOUT.tower.y;
  b.ground = g;
  const sy = g + 1;
  const top = sy + 14;
  b.fill(79, g, 83, 85, g, 89, B.stone_bricks);
  b.clear(78, sy, 82, 86, top + 4, 90);
  for (const [x, z] of [[80, 84], [84, 84], [80, 88], [84, 88]]) b.fill(x, sy, z, x, top - 1, z, B.pole);
  for (const y of [sy + 4, sy + 9]) b.ring(80, y, 84, 84, 88, B.pole);
  b.fill(80, top, 84, 84, top, 88, B.planks);
  b.fill(82, sy, 88, 82, top - 1, 88, B.pole);
  for (let y = sy; y <= top + 1; y++) b.set(82, y, 87, B.ladder_s);
  for (const [x, z] of [[80, 84], [84, 84], [80, 88], [84, 88]]) b.set(x, top + 1, z, B.lantern);
  b.set(82, top + 1, 85, B.radio);
  b.fill(82, top + 2, 84, 82, top + 5, 84, B.pole);
  b.set(82, top + 6, 84, B.lantern);
  f.radio = { x: 82, y: top + 1, z: 85 };
  house(b, 73, 90, 6, 6, 'e', g, { wall: B.planks, roof: B.dark_planks });
  b.chest(74, sy, 91, 'tower', f);
  f.towerBase = { x: 82.5, y: sy, z: 93.5 };
}

// Охрана новых мест: не входит в сюжет, стоит насмерть у своей добычи.
function outer(f, camp, type, x, z, y, extra = {}) {
  const tag = `${camp}:${f.guards.filter((q) => q.camp === camp).length}`;
  f.guards.push({ tag, camp, type, x: x + 0.5, y, z: z + 0.5, yaw: extra.yaw ?? 0, ...extra });
}

// ——— Упавший вертолёт на севере ———
function crash(b, f) {
  const { x: cx, z: cz, y: g } = LAYOUT.crash;
  b.ground = g;
  const sy = g + 1;
  // Выжженная земля и борозда от падения.
  for (let dz = -6; dz <= 6; dz++) {
    for (let dx = -12; dx <= 8; dx++) {
      const r = Math.hypot((dx + 2) / 10, dz / 5);
      if (r > 1 || hash2(cx + dx, cz + dz, 71) > 1.15 - r) continue;
      b.set(cx + dx, g, cz + dz, hash2(dx, dz, 72) < 0.5 ? B.gravel : B.dirt);
    }
  }
  // Фюзеляж с кабиной, лежит на боку носом на восток.
  for (let dx = -4; dx <= 3; dx++) {
    for (let dz = -1; dz <= 1; dz++) {
      b.set(cx + dx, sy, cz + dz, B.metal_sheet);
      if (dz !== 0 || dx === -4) b.set(cx + dx, sy + 1, cz + dz, hash2(dx, dz, 73) < 0.25 ? B.iron_block : B.metal_sheet);
      if (dx >= -3 && dx <= 2) b.set(cx + dx, sy + 2, cz + dz, B.metal_sheet);
    }
  }
  b.clear(cx - 3, sy + 1, cz, cx + 3, sy + 1, cz);
  b.clear(cx - 1, sy + 1, cz - 1, cx, sy + 1, cz - 1); // пролом в борту
  b.fill(cx + 4, sy, cz - 1, cx + 5, sy, cz + 1, B.iron_block);
  b.fill(cx + 4, sy + 1, cz - 1, cx + 4, sy + 1, cz + 1, B.glass);
  b.set(cx + 5, sy + 1, cz, B.glass);
  // Хвостовая балка с отломанным винтом и лопасти.
  for (let dx = -10; dx <= -5; dx++) b.set(cx + dx, sy + (dx > -8 ? 1 : 0), cz, B.metal_sheet);
  b.fill(cx - 11, sy, cz, cx - 11, sy + 2, cz, B.metal_sheet);
  b.set(cx - 12, sy, cz - 1, B.pole);
  b.set(cx - 12, sy, cz + 1, B.pole);
  b.set(cx, sy + 3, cz, B.pole);
  for (let i = 1; i <= 6; i++) {
    b.set(cx + i, sy + 3, cz, B.pole);
    if (i <= 3) b.set(cx - i, sy + 3, cz, B.pole);
    b.set(cx - 2 + i, sy, cz + 4 + (i % 2), B.pole);
  }
  for (const [dx, dz] of [[-6, 3], [7, -3], [6, 4]]) b.set(cx + dx, sy, cz + dz, B.campfire);
  f.campfires.push([cx - 6, sy, cz + 3], [cx + 7, sy, cz - 3], [cx + 6, sy, cz + 4]);
  b.set(cx - 2, sy, cz - 3, B.barrel);
  b.set(cx - 1, sy, cz - 3, B.barrel);
  b.set(cx + 2, sy, cz + 3, B.fuel_barrel);
  b.set(cx + 3, sy, cz - 2, B.fuel_barrel);
  b.chest(cx, sy + 1, cz, 'crash', f);
  sandbags(b, cx - 6, cz - 7, cx - 2, cz - 7, g, 1);
  sandbags(b, cx + 8, cz - 1, cx + 8, cz + 2, g, 1);
  outer(f, 'crash', 'gunner', cx - 4, cz - 5, sy);
  outer(f, 'crash', 'gunner', cx + 9, cz + 2, sy, { yaw: -Math.PI / 2 });
  outer(f, 'crash', 'brute', cx + 2, cz + 5, sy, { yaw: Math.PI });
  outer(f, 'crash', 'thug', cx - 9, cz - 4, sy, { patrol: [[cx - 9, cz - 4], [cx - 9, cz + 7], [cx + 6, cz + 9]] });
}

// ——— Военный блокпост на востоке ———
function outpost(b, f) {
  const { x: cx, z: cz, y: g } = LAYOUT.outpost;
  b.ground = g;
  const sy = g + 1;
  b.fill(cx - 8, g, cz - 8, cx + 8, g, cz + 8, B.gravel);
  // Бункер с бойницами.
  for (let y = sy; y <= sy + 2; y++) b.ring(cx + 1, y, cz - 6, cx + 7, cz - 1, B.stone_bricks);
  b.clear(cx + 2, sy, cz - 5, cx + 6, sy + 2, cz - 2);
  b.fill(cx + 1, sy + 3, cz - 6, cx + 7, sy + 3, cz - 1, B.stone_bricks);
  b.clear(cx + 1, sy, cz - 3, cx + 1, sy + 1, cz - 3); // вход с запада
  b.clear(cx + 3, sy + 1, cz - 1, cx + 5, sy + 1, cz - 1); // бойница на юг
  b.set(cx + 6, sy, cz - 5, B.barrel);
  b.set(cx + 7, sy, cz - 3, B.fuel_barrel);
  b.set(cx + 6, sy, cz - 2, B.crafting_table);
  b.set(cx + 5, sy, cz - 5, B.lantern);
  b.chest(cx + 4, sy, cz - 5, 'outpost', f);
  // Шлагбаум на дороге и контейнеры.
  b.fill(cx - 7, sy, cz + 1, cx - 7, sy + 1, cz + 1, B.log);
  for (let i = 0; i < 6; i++) b.set(cx - 7, sy + 1, cz + 2 + i, i % 2 ? B.wool_white : B.wool_red);
  b.fill(cx - 2, sy, cz + 5, cx + 4, sy + 2, cz + 7, B.metal_sheet);
  b.clear(cx - 1, sy, cz + 6, cx + 3, sy + 1, cz + 6);
  b.clear(cx - 2, sy, cz + 6, cx - 2, sy + 1, cz + 6);
  b.fill(cx + 6, sy, cz + 4, cx + 7, sy + 1, cz + 5, B.hay);
  watchtower(b, cx - 5, cz - 5, g, 6);
  sandbags(b, cx - 4, cz + 2, cx - 1, cz + 2, g, 1);
  sandbags(b, cx + 3, cz + 2, cx + 6, cz + 2, g, 1);
  sandbags(b, cx - 8, cz - 2, cx - 8, cz, g, 2);
  b.set(cx, sy, cz + 1, B.campfire);
  f.campfires.push([cx, sy, cz + 1]);
  lanternPost(b, cx - 8, cz + 9, g);
  lanternPost(b, cx + 8, cz + 9, g);
  b.set(cx + 8, sy, cz - 8, B.pole);
  b.fill(cx + 8, sy + 1, cz - 8, cx + 8, sy + 6, cz - 8, B.pole);
  f.flags.push({ x: cx + 8.5, y: sy + 7, z: cz - 7.5, color: '#2f5a32' });
  outer(f, 'outpost', 'sniper', cx - 5, cz - 5, sy + 7, { post: true, yaw: Math.PI / 2 });
  outer(f, 'outpost', 'gunner', cx - 3, cz + 1, sy, { yaw: Math.PI / 2 });
  outer(f, 'outpost', 'gunner', cx + 5, cz + 1, sy, { yaw: Math.PI });
  outer(f, 'outpost', 'brute', cx + 3, cz - 3, sy, { yaw: Math.PI / 2 });
  outer(f, 'outpost', 'thug', cx - 7, cz + 7, sy, { patrol: [[cx - 7, cz + 8], [cx + 9, cz + 8], [cx + 9, cz - 8]] });
  f.vehicles.push({ type: 'buggy', x: cx - 3.5, y: sy, z: cz + 3.5, yaw: Math.PI });
}

// ——— Старый маяк на западе ———
function lighthouse(b, f) {
  const { x: cx, z: cz, y: g } = LAYOUT.lighthouse;
  b.ground = g;
  const sy = g + 1;
  const height = 16;
  for (let dz = -3; dz <= 3; dz++) {
    for (let dx = -3; dx <= 3; dx++) {
      const d = Math.hypot(dx, dz);
      if (d > 3.4) continue;
      b.set(cx + dx, g, cz + dz, B.stone_bricks);
      for (let y = sy; y < sy + height; y++) {
        const wall = d > 2.3;
        const band = Math.floor((y - sy) / 4) % 2 ? B.wool_red : B.stone_bricks;
        b.set(cx + dx, y, cz + dz, wall ? band : B.air);
      }
      b.set(cx + dx, sy + height, cz + dz, B.dark_planks);
    }
  }
  b.clear(cx + 3, sy, cz, cx + 3, sy + 1, cz); // дверь на восток
  for (let y = sy + 3; y < sy + height; y += 5) b.set(cx, y, cz - 3, B.glass);
  for (let y = sy; y <= sy + height; y++) b.set(cx - 2, y, cz, B.ladder_w);
  // Фонарная комната наверху.
  const top = sy + height + 1;
  for (let dz = -2; dz <= 2; dz++) {
    for (let dx = -2; dx <= 2; dx++) {
      const edge = Math.max(Math.abs(dx), Math.abs(dz)) === 2;
      if (!edge) continue;
      b.set(cx + dx, top, cz + dz, Math.abs(dx) === Math.abs(dz) ? B.pole : B.glass);
      b.set(cx + dx, top + 1, cz + dz, Math.abs(dx) === Math.abs(dz) ? B.pole : B.glass);
    }
  }
  b.fill(cx - 2, top + 2, cz - 2, cx + 2, top + 2, cz + 2, B.wool_red);
  b.set(cx + 1, top, cz, B.lantern);
  b.set(cx, top + 3, cz, B.lantern);
  b.chest(cx, top, cz - 1, 'lighthouse', f);
  b.set(cx - 2, sy, cz + 3, B.fuel_barrel);
  b.set(cx + 4, sy, cz + 5, B.wire);
  b.set(cx + 5, sy, cz + 5, B.wire);
  house(b, cx + 5, cz - 8, 6, 6, 'w', g, { wall: B.stone_bricks, roof: B.dark_planks });
  b.set(cx + 9, sy, cz - 7, B.bed);
  f.beds.push([cx + 9, sy, cz - 7]);
  b.set(cx + 7, sy, cz + 4, B.campfire);
  f.campfires.push([cx + 7, sy, cz + 4]);
  lanternPost(b, cx + 5, cz + 1, g);
  outer(f, 'lighthouse', 'sniper', cx + 1, cz + 1, top, { post: true, yaw: -Math.PI / 2 });
  outer(f, 'lighthouse', 'thug', cx + 6, cz + 3, sy, { yaw: -Math.PI / 2 });
  outer(f, 'lighthouse', 'gunner', cx + 8, cz - 1, sy, { patrol: [[cx + 8, cz - 1], [cx + 8, cz + 7], [cx - 1, cz + 7]] });
}

export function buildStructures(world) {
  const b = createBuilder(world);
  const f = { npcs: {}, guards: [], wolves: [], cage: [], gate: [], chests: {}, campfires: [], beds: [], flags: [], vehicles: [] };
  wreck(b, f);
  village(b, f);
  mill(b, f);
  camp(b, f);
  mine(b, f);
  quarry(b, f);
  fort(b, f);
  tower(b, f);
  crash(b, f);
  outpost(b, f);
  lighthouse(b, f);
  b.foundations();
  return toWorld(f);
}
