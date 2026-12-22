import { B } from "./blocks";
import { G, noise, type Builder } from "./builder";
import { panelHouse } from "./city";
import { RED_FOREST, SWAMP, ellipse } from "./terrain";
import { ARTIFACT } from "./story";
import { D, W } from "./voxels";

/** over-the-horizon radar: a wall of masts, trusses and cage dipoles */
function antenna(b: Builder, x0: number, bays: number, height: number, z: number) {
  const step = 9;
  const x1 = x0 + bays * step;
  b.reserve(x0 - 2, z - 6, x1 + 2, z + 5);
  b.mix(x0 - 1, G, z - 5, x1 + 1, G, z + 4, [B.gravel, B.concrete, B.dead, B.concrete]);
  for (let i = 0; i <= bays; i++) {
    const x = x0 + i * step;
    b.box(x, G + 1, z, x, G + height, z, B.latticeGray);
    b.box(x, G + 1, z - 4, x, G + height - 6, z - 4, B.latticeGray);
    for (let y = G + 5; y < G + height - 6; y += 7) b.line(x, y, z - 4, x, y + 4, z, B.latticeGray);
    b.box(x, G + height + 1, z, x, G + height + 3, z, B.pole);
    if (i % 3 === 0) b.beacons.push([x + 0.5, G + height + 4.4, z + 0.5]);
  }
  for (let y = G + 6; y <= G + height; y += 6) {
    b.box(x0, y, z, x1, y, z, B.latticeGray);
    if (y < G + height - 6) b.box(x0, y, z - 4, x1, y, z - 4, B.latticeGray);
  }
  // cage dipoles hanging on the southern side
  for (let y = G + 9; y < G + height - 1; y += 6) {
    for (let i = 0; i < bays; i++) {
      const x = x0 + i * step;
      for (const [a, c] of [[2, 3], [6, 7]]) {
        if (b.chance(0.08)) continue;
        b.box(x + a, y, z + 1, x + c, y, z + 1, B.pole);
        b.box(x + a, y, z + 2, x + c, y, z + 2, B.latticeRust);
      }
    }
  }
}

function radar(b: Builder) {
  antenna(b, 22, 10, 46, 261);
  antenna(b, 122, 4, 27, 262);
  // military town
  panelHouse(b, { x: 30, z: 272, len: 30, dep: 11, floors: 3, axis: "x", face: 1, wall: B.brickWhite, seam: B.seamBeige, accent: B.brickWhite, doors: [9] });
  panelHouse(b, { x: 74, z: 272, len: 26, dep: 11, floors: 2, axis: "x", face: 1, wall: B.panelBeige, seam: B.seamBeige, accent: B.mosaic, doors: [9], ribbon: true });
  b.reserve(108, 272, 130, 284);
  b.walls(108, G + 1, 272, 130, G + 5, 283, B.brickWhite);
  b.box(108, G + 6, 272, 130, G + 6, 283, B.roofSlate);
  b.box(109, G + 1, 273, 129, G + 5, 282, 0);
  for (let x = 110; x < 129; x += 5) b.box(x, G + 1, 283, x + 3, G + 4, 283, b.chance(0.6) ? B.gate : 0);
  b.prop("truck", 121, 278, Math.PI / 2);
  b.prop("btr", 100, 288, 0.2);
  b.prop("van", 66, 289, Math.PI);
  for (let x = 30; x < 150; x += 22) b.lampPost(x, 286, b.chance(0.4), 6);
}

/** wooden village house: log walls, gable roof, stove inside */
function hut(b: Builder, x: number, z: number, face: 1 | -1, wall: number, roof: number, ruined: boolean) {
  const [L, V] = [9, 7];
  const put = (u: number, y: number, v: number, id: number) => b.v.set(x + u, y, z + (face === 1 ? V - 1 - v : v), id);
  b.reserve(x - 3, z - 4, x + L + 2, z + V + 3, 2);
  for (let u = 0; u < L; u++) {
    for (let v = 0; v < V; v++) {
      const edge = u === 0 || v === 0 || u === L - 1 || v === V - 1;
      const corner = (u === 0 || u === L - 1) && (v === 0 || v === V - 1);
      put(u, G, v, B.planksOld);
      for (let y = 1; y <= 3; y++) {
        const pane = y === 2 && ((v === 0 && (u === 2 || u === 6)) || (v === V - 1 && u === 4) || ((u === 0 || u === L - 1) && v === 3));
        put(u, G + y, v, corner ? B.oakLog : pane ? (b.chance(0.5) ? B.win : B.winBroken) : edge ? (ruined && y === 3 && b.chance(0.3) ? 0 : wall) : 0);
      }
    }
  }
  // blue shutters, door and porch
  for (const u of [1, 3, 5, 7]) if (u !== 4) put(u, G + 2, 0, u === 3 || u === 5 || b.chance(0.7) ? B.planksBlue : wall);
  put(4, G + 1, 0, 0);
  put(4, G + 2, 0, 0);
  put(4, G, -1, B.planksDark);
  for (let k = 0; k <= 4; k++) {
    for (let u = -1; u <= L; u++) {
      for (const v of k === 4 ? [3] : [k - 1, V - k]) if (!ruined || b.chance(0.62)) put(u, G + 3 + k, v, roof);
    }
    if (k > 0 && k < 4) for (let v = k; v < V - k; v++) for (const u of [0, L - 1]) put(u, G + 3 + k, v, B.planksDark);
  }
  for (let y = 1; y <= 9; y++) put(6, G + y, 4, y < 4 ? B.whitewash : B.brick);
  put(7, G + 1, 4, B.whitewash);
  put(2, G + 1, 4, B.crate);
  // yard with a picket fence and a gate
  const south = face === 1;
  const front = south ? z + V + 3 : z - 4;
  for (let i = x - 3; i <= x + L + 2; i++) if (i !== x + 4 && i !== x + 5 && b.chance(0.9)) b.add(i, G + 1, front, B.picket);
  for (let k = z - 3; k <= z + V + 2; k++) for (const i of [x - 3, x + L + 2]) if (b.chance(0.85)) b.add(i, G + 1, k, B.picket);
}

function church(b: Builder, x: number, z: number) {
  b.reserve(x - 4, z - 3, x + 12, z + 21, 2);
  const [L, W] = [13, 9];
  b.box(x, G, z, x + W - 1, G, z + L + 4, B.planksOld);
  b.walls(x, G + 1, z, x + W - 1, G + 6, z + L - 1, B.planksBlue);
  for (let k = 0; k <= 4; k++) {
    for (let i = z - 1; i <= z + L; i++) for (const u of k === 4 ? [4] : [k, W - 1 - k]) b.v.set(x + u, G + 7 + k, i, B.roofGreen);
    for (let u = k + 1; u < W - 1 - k; u++) for (const i of [z, z + L - 1]) b.v.set(x + u, G + 7 + k, i, B.planksBlue);
  }
  for (let i = z + 2; i < z + L - 1; i += 3) for (const u of [0, W - 1]) b.box(x + u, G + 3, i, x + u, G + 4, i, B.win);
  // bell tower over the entrance
  b.walls(x + 2, G + 1, z + L, x + 6, G + 13, z + L + 4, B.planksBlue);
  b.walls(x + 2, G + 10, z + L, x + 6, G + 12, z + L + 4, 0);
  for (const u of [2, 6]) for (const i of [0, 4]) b.box(x + u, G + 10, z + L + i, x + u, G + 12, z + L + i, B.brickWhite);
  b.v.set(x + 4, G + 12, z + L + 2, B.gold);
  b.box(x + 1, G + 14, z + L - 1, x + 7, G + 14, z + L + 5, B.roofGreen);
  b.box(x + 4, G + 1, z + L - 1, x + 4, G + 3, z + L + 4, 0);
  const dome = (cx: number, y: number, cz: number, radii: number[]) => {
    radii.forEach((r, i) => b.disc(cx, y + i, cz, r, B.gold));
    const top = y + radii.length;
    b.box(cx, top, cz, cx, top + 3, cz, B.gold);
    b.box(cx - 1, top + 2, cz, cx + 1, top + 2, cz, B.gold);
  };
  dome(x + 4, G + 15, z + L + 2, [1.4, 2.3, 2.3, 1.4, 0.4]);
  dome(x + 4, G + 12, z + 5, [1.2, 1.9, 1.4, 0.4]);
  // old graveyard
  for (let i = 0; i < 12; i++) {
    const cx = x + 11 + (i % 3) * 3;
    const cz = z + 1 + Math.floor(i / 3) * 4;
    b.reserve(cx - 1, cz - 1, cx + 1, cz + 1, 2);
    b.add(cx, G + 1, cz, B.picket);
    b.v.set(cx, G, cz, B.dirt);
  }
}

function barn(b: Builder, x0: number, z0: number, x1: number, z1: number) {
  b.reserve(x0 - 2, z0 - 2, x1 + 2, z1 + 2);
  b.mix(x0, G, z0, x1, G, z1, [B.dirt, B.path, B.concrete]);
  b.walls(x0, G + 1, z0, x1, G + 4, z1, B.brickWhite);
  for (let x = x0 + 2; x < x1; x += 3) for (const z of [z0, z1]) b.v.set(x, G + 3, z, b.chance(0.4) ? B.win : B.winBroken);
  const half = (z1 - z0) >> 1;
  for (let k = 0; k <= half + 1; k++) {
    const y = G + 4 + Math.ceil(k * 0.7);
    for (let x = x0 - 1; x <= x1 + 1; x++) for (const z of [z0 - 1 + k, z1 + 1 - k]) if (b.chance(0.86)) b.v.set(x, y, z, B.roofSlate);
  }
  const mid = z0 + half;
  for (const x of [x0, x1]) b.box(x, G + 1, mid - 1, x, G + 4, mid + 1, 0);
  for (let x = x0 + 4; x < x1 - 2; x += 4) {
    b.box(x, G + 1, z0 + 1, x, G + 1, z0 + 2, B.picket);
    b.box(x, G + 1, z1 - 2, x, G + 1, z1 - 1, B.picket);
    if (b.chance(0.6)) b.box(x + 1, G + 1, z0 + 1, x + 2, G + 1, z0 + 1, B.hay);
  }
}

function village(b: Builder) {
  const walls = [B.planksOld, B.oakLog, B.planksDark, B.planks];
  const roofs = [B.roofSlate, B.planksDark, B.roofRed, B.roofSlate];
  [208, 224, 270, 286].forEach((x, i) => hut(b, x, 312, 1, walls[i], roofs[i], i === 1));
  [208, 224, 240, 256, 272].forEach((x, i) => hut(b, x, 333, -1, walls[(i + 2) % 4], roofs[(i + 1) % 4], i === 3));
  church(b, 244, 304);
  // wells
  for (const [x, z] of [[238, 320], [266, 330]]) {
    b.walls(x, G + 1, z, x + 2, G + 1, z + 2, B.oakLog);
    b.v.set(x + 1, G, z + 1, B.water);
    b.box(x, G + 2, z + 1, x, G + 3, z + 1, B.pole);
    b.box(x + 2, G + 2, z + 1, x + 2, G + 3, z + 1, B.pole);
    b.box(x, G + 4, z, x + 2, G + 4, z + 2, B.planksDark);
    b.reserve(x - 1, z - 1, x + 3, z + 3);
  }
  // collective farm
  barn(b, 310, 304, 338, 314);
  barn(b, 310, 334, 338, 344);
  for (const x of [344, 351]) {
    b.reserve(x - 4, 304, x + 4, 312);
    b.cylinder(x, 308, 3, G + 1, G + 13, x === 344 ? B.metal : B.metalRust, 1);
    b.disc(x, G + 14, 308, 2.4, B.metal);
  }
  b.reserve(342, 334, 350, 342);
  b.cylinder(346, 338, 1, G + 1, G + 12, B.rust);
  b.cylinder(346, 338, 2.4, G + 13, G + 18, B.metalRust);
  b.disc(346, G + 19, 338, 1.4, B.metalRust);
  b.prop("tractor", 324, 322, 0.4);
  b.prop("tractor", 160, 331, -0.7);
  b.prop("carC", 233, 328, 0.1);
  b.prop("truck", 300, 336, Math.PI / 2);
}

function field(b: Builder, x0: number, z0: number, x1: number, z1: number, crop: number, density: number, soil: number) {
  for (let z = z0; z <= z1; z++) {
    for (let x = x0; x <= x1; x++) {
      if (b.isReserved(x, z) || b.v.top(x, z) !== G) continue;
      const bald = noise(x * 0.12, z * 0.12);
      const edge = Math.min(x - x0, x1 - x, z - z0, z1 - z) + noise(x * 0.3, z * 0.3) * 3;
      if (edge < 1.6) continue;
      const wild = bald > 0.74;
      b.v.set(x, G, z, wild ? B.dead : soil);
      b.reserve(x, z, x, z);
      if (wild ? b.chance(0.5) : b.chance(density)) b.add(x, G + 1, z, wild ? b.pick([B.dryGrass, B.wormwood, B.tallGrass]) : crop);
    }
  }
}

function fields(b: Builder) {
  field(b, 116, 302, 182, 352, B.wheat, 0.86, B.farm);
  field(b, 232, 347, 292, 363, B.sunflower, 0.42, B.farm);
  field(b, 298, 348, 372, 363, B.wheat, 0.55, B.dead);
  // Farmland outside the city: north fields and a narrow western field.
  field(b, 30, 8, 172, 20, B.wheat, 0.78, B.farm);
  field(b, 8, 38, 22, 146, B.sunflower, 0.58, B.farm);
  field(b, 184, 216, 214, 286, B.wheat, 0.52, B.dead);
  // The old map ends at 384; these fields are outside it and walkable.
  field(b, 240, 400, 330, 435, B.wheat, 0.82, B.farm);
  field(b, 340, 400, 430, 435, B.sunflower, 0.52, B.farm);
  // hay bales on the mown strip
  for (let i = 0; i < 16; i++) {
    const x = 300 + (i % 8) * 9 + b.int(0, 3);
    const z = 351 + Math.floor(i / 8) * 7;
    b.box(x, G + 1, z, x + 1, G + 2, z + 1, B.hay);
  }
  // scarecrow
  b.box(146, G + 1, 322, 146, G + 2, 322, B.oakLog);
  b.box(145, G + 3, 322, 147, G + 3, 322, B.planksOld);
  b.v.set(146, G + 4, 322, B.hay);
}

function watchtower(b: Builder, x: number, z: number, light = true) {
  const y = b.v.top(x, z);
  if (y < 0 || b.v.get(x, y, z) === B.water) return;
  b.reserve(x - 1, z - 1, x + 5, z + 5);
  for (const dx of [0, 4]) for (const dz of [0, 4]) b.box(x + dx, y - 1, z + dz, x + dx, y + 13, z + dz, B.planksDark);
  for (const k of [4, 8]) b.walls(x, y + k, z, x + 4, y + k, z + 4, B.latticeRust);
  b.box(x, y + 9, z, x + 4, y + 9, z + 4, B.planksOld);
  b.walls(x, y + 10, z, x + 4, y + 10, z + 4, B.planksOld);
  b.box(x - 1, y + 14, z - 1, x + 5, y + 14, z + 5, B.roofSlate);
  if (light) {
    b.v.set(x + 2, y + 15, z + 2, B.lamp);
    b.searchlights.push([x + 2.5, y + 15.6, z + 2.5]);
  }
}

function checkpoint(b: Builder) {
  // canopy over the road, booths, barriers
  b.reserve(182, 354, 212, 374);
  for (const x of [185, 191, 201, 207]) for (const z of [358, 366]) b.box(x, G + 1, z, x, G + 6, z, B.concrete);
  b.box(183, G + 7, 356, 209, G + 7, 368, B.metal);
  b.walls(183, G + 8, 356, 209, G + 9, 368, B.panelWhite);
  b.text("ЗОНА ОТЧУЖДЕНИЯ", 196.5, G + 10.2, 368.6, 0.27, "#e8b21c");
  b.v.set(196, G + 6, 362, B.lamp);
  // A real loot/cache point at the starting checkpoint.
  b.v.set(196, G + 1, 372, B.chest);
  b.v.set(194, G + 1, 370, B.campfire);
  for (const x of [186, 203]) {
    b.box(x, G, 360, x + 4, G, 364, B.concrete);
    b.walls(x, G + 1, 360, x + 4, G + 3, 364, B.panelWhite);
    b.walls(x + 1, G + 2, 360, x + 3, G + 2, 364, B.win);
    b.box(x, G + 4, 360, x + 4, G + 4, 364, B.roofTar);
    b.v.set(x + 2, G + 1, 364, 0);
    b.v.set(x + 2, G + 2, 364, 0);
  }
  // barracks, tents, sandbags
  panelHouse(b, { x: 212, z: 353, len: 16, dep: 9, floors: 1, axis: "x", face: -1, wall: B.brick, seam: B.concrete, accent: B.brick, doors: [] });
  b.box(219, G + 1, 353, 220, G + 2, 353, 0);
  for (const x of [168, 176]) {
    b.reserve(x - 1, 354, x + 6, 363);
    for (let k = 0; k < 4; k++) for (let z = 355; z <= 362; z++) for (const i of [k, 6 - k]) b.v.set(x + i, G + 1 + k, z, B.camo);
    b.box(x + 1, G + 1, 355, x + 5, G + 3, 355, B.camo);
    b.v.set(x + 3, G + 4, 355, B.camo);
  }
  for (const [x, z] of [[188, 370], [203, 370]]) {
    b.walls(x, G + 1, z, x + 3, G + 1, z + 2, B.sandbag);
    b.v.set(x + 1, G + 1, z, 0);
  }
  for (const [x, z] of [[184, 352], [185, 352], [184, 353], [210, 366]]) b.v.set(x, G + 1, z, B.barrel);
  b.v.set(191, G + 1, 374, B.signStop);
  b.v.set(201, G + 1, 374, B.signRad);
  b.prop("van", 206, 350, 0.2);
  b.prop("btr", 183, 348, Math.PI / 2 - 0.4);
  b.prop("bus", 202, 379, Math.PI / 2 + 0.06);
  // Dubrava stands in the open centre of the checkpoint canopy.
  b.v.set(196, G + 1, 366, 0);
  b.text("ДУБРАВА", 196.5, G + 4, 366.5, 0.18, "#ffff55", Math.PI);
  watchtower(b, 176, 369);
  watchtower(b, 212, 369);
}

function perimeter(b: Builder) {
  const edgeX = W - 5;
  const edgeZ = D - 5;
  // Two open gates connect the supplied map with the new outer ring.
  const gap = (x: number, z: number) =>
    b.isReserved(x, z) === 1 ||
    (z >= edgeZ - 1 && Math.abs(x - 196) <= 6) ||
    (x >= edgeX - 1 && Math.abs(z - 250) <= 6);
  b.fence(5, edgeZ, edgeX, edgeZ, gap);
  b.fence(5, 5, 5, edgeZ, gap);
  b.fence(edgeX, 5, edgeX, edgeZ, gap);
  b.fence(5, 5, edgeX, 5, gap);
  for (const [x, z] of [[8, 8], [180, 8], [8, 120], [8, 226], [8, 360], [110, edgeZ - 8], [290, edgeZ - 8], [edgeX - 8, edgeZ - 8], [edgeX - 8, 228], [edgeX - 8, 30], [280, 8]]) {
    watchtower(b, x, Math.min(z, edgeZ - 8), x < 200 && z > 100);
  }
}

function graveyard(b: Builder) {
  b.fence(24, 308, 104, 308, (x) => Math.abs(x - 60) < 4);
  b.fence(24, 354, 104, 354);
  b.fence(24, 308, 24, 354);
  b.fence(104, 308, 104, 354);
  b.reserve(25, 309, 103, 353, 2);
  for (let z = 309; z < 354; z++) for (let x = 25; x < 104; x++) if (noise(x * 0.13, z * 0.13) > 0.42) b.v.set(x, G, z, b.pick([B.dead, B.dirt, B.gravel, B.dead]));
  const rows: ("truck" | "btr" | "bus" | "van" | "carA" | "carB")[][] = [
    ["truck", "truck", "truck", "bus", "truck", "truck", "bus"],
    ["btr", "btr", "btr", "btr", "truck", "btr", "btr"],
    ["van", "carA", "truck", "van", "carB", "bus", "truck"],
  ];
  rows.forEach((row, r) =>
    row.forEach((type, i) => {
      if (b.chance(0.08)) return;
      b.prop(type, 33 + i * 10.4, 318 + r * 9, (b.chance(0.5) ? 0 : Math.PI) + (b.rnd() - 0.5) * 0.3);
    }),
  );
  b.prop("helicopter", 42, 346.5, 0.25);
  b.prop("helicopter", 70, 346, -0.12);
  b.prop("helicopter", 94, 345, 0.6);
  for (let i = 0; i < 26; i++) b.add(b.int(26, 102), G + 1, b.int(312, 352), b.pick([B.barrel, B.rust, B.metalRust, B.barrel, B.latticeRust]));
}

function station(b: Builder) {
  b.reserve(18, 154, 122, 169);
  b.box(24, G + 1, 167, 74, G + 1, 169, B.tile);
  b.box(24, G + 1, 167, 74, G + 1, 167, B.concrete);
  b.reserve(28, 170, 52, 179);
  b.box(30, G, 171, 50, G, 178, B.tileWhite);
  b.walls(30, G + 1, 171, 50, G + 5, 178, B.brick);
  b.box(30, G + 6, 171, 50, G + 6, 178, B.roofTar);
  b.walls(36, G + 7, 171, 44, G + 9, 178, B.brickWhite);
  b.box(36, G + 10, 171, 44, G + 10, 178, B.roofRed);
  for (let x = 32; x < 50; x += 3) for (const z of [171, 178]) b.box(x, G + 2, z, x, G + 3, z, b.chance(0.5) ? B.win : B.winBroken);
  for (const z of [171, 178]) b.box(40, G + 1, z, 41, G + 3, z, 0);
  b.v.set(40, G + 8, 178, B.whitewash);
  b.v.set(40, G + 8, 171, B.whitewash);
  b.text("ЯНТАРНОЕ", 40.5, G + 11.2, 178.6, 0.24, "#d9d4c4");
  b.text("ЯНТАРНОЕ", 40.5, G + 7.4, 170.7, 0.17, "#d9d4c4", Math.PI);
  for (const x of [28, 52, 72]) b.lampPost(x, 169, b.chance(0.6), 6);
  for (const x of [34, 46, 58, 66]) b.prop("bench", x, 168.6, -Math.PI / 2, G + 2);
  // trains that never left
  b.prop("locomotive", 88, 158.5);
  for (const x of [32, 46, 60, 74]) b.prop("wagon", x, 158.5);
  b.prop("coach", 40, 163.5);
  b.prop("coach", 55, 163.5);
  b.prop("tank", 134, 158.5);
  b.prop("tank", 148, 158.5);
  b.prop("wagon", 162, 158.5);
  // level crossing
  for (const [x, z] of [[104, 153], [116, 168]]) {
    b.box(x, G + 1, z, x, G + 3, z, B.pole);
    b.v.set(x, G + 4, z, B.redLamp);
  }
}

function port(b: Builder) {
  b.reserve(200, 36, 234, 62);
  for (let z = 36; z <= 62; z++) {
    for (let x = 204; x <= 232; x++) {
      for (let y = 14; y < G; y++) if (x > 228 || b.v.get(x, y, z) === B.water || b.v.get(x, y, z) === 0) b.v.set(x, y, z, B.concreteDark);
      b.v.set(x, G, z, b.chance(0.12) ? B.moss : x > 230 ? B.metalRust : B.concrete);
      for (let y = G + 1; y < G + 8; y++) b.v.set(x, y, z, 0);
    }
  }
  const portal = (x: number, z: number, reach: number) => {
    for (const dx of [0, 7]) for (const dz of [0, 7]) b.box(x + dx, G + 1, z + dz, x + dx, G + 10, z + dz, B.metalYellow);
    b.walls(x, G + 11, z, x + 7, G + 11, z + 7, B.metalYellow);
    b.box(x + 1, G + 12, z + 1, x + 6, G + 15, z + 6, B.metalYellow);
    b.box(x + 5, G + 13, z + 2, x + 6, G + 14, z + 5, B.win);
    b.line(x + 6, G + 14, z + 3, x + 6 + reach, G + 32, z + 3, B.latticeYellow);
    b.line(x + 6, G + 14, z + 4, x + 6 + reach, G + 32, z + 4, B.latticeYellow);
    b.line(x + 3, G + 16, z + 3, x + 3, G + 26, z + 3, B.latticeYellow);
    for (const dz of [3.2, 3.8]) b.wires.push({ from: [x + 3.5, G + 26.6, z + dz], to: [x + 6.5 + reach * 0.75, G + 27.8, z + dz], sag: 0.3 });
    b.box(x + 6 + reach, G + 18, z + 3, x + 6 + reach, G + 31, z + 3, B.pole);
    b.beacons.push([x + 6.5 + reach, G + 34, z + 3.5]);
  };
  portal(222, 38, 14);
  portal(221, 52, 9);
  // river terminal
  b.walls(206, G + 1, 42, 215, G + 8, 56, B.panelWhite);
  b.box(206, G + 4, 42, 215, G + 4, 56, B.slab);
  b.box(204, G + 9, 40, 217, G + 9, 58, B.roofTar);
  for (let z = 43; z < 56; z++) for (const y of [2, 3, 5, 6, 7]) if (z % 4) b.v.set(215, G + y, z, b.chance(0.4) ? B.glass : B.glassBroken);
  b.box(210, G + 1, 56, 211, G + 3, 56, 0);
  b.text("РЕЧНОЙ ПОРТ", 210.5, G + 10.2, 58.6, 0.22, "#dfe7ea");
  for (let i = 0; i < 12; i++) b.box(b.int(217, 228), G + 1, b.int(47, 50), b.int(217, 228), G + 1 + b.int(0, 1), b.int(47, 50), B.crate);
  // half-sunken barge
  for (let z = 42; z <= 63; z++) {
    const w = z < 45 ? z - 41 : 4;
    for (let x = 240 - w; x <= 240 + w; x++) {
      const rim = Math.abs(x - 240) === w || z === 63 || z === 42;
      const sink = Math.floor((z - 42) / 9);
      b.box(x, 18, z, x, 22 - sink, z, B.rust);
      if (rim) b.v.set(x, 24 - sink, z, B.metalRust);
      if (rim) b.v.set(x, 23 - sink, z, B.metalRust);
    }
  }
  b.box(237, 21, 58, 243, 26, 61, B.metalWhite);
  b.walls(237, 25, 58, 243, 25, 61, B.win);
  b.prop("boat", 233.6, 66, 1.2, 22.7);
  b.prop("boat", 252, 268, 0.6, 22.7);
  b.prop("boat", 330, 238, -0.4, 22.7);
}

/** glowing puddles and burial mounds of the red forest */
function redForest(b: Builder) {
  for (let i = 0; i < 9; i++) {
    const a = (i / 9) * Math.PI * 2 + 0.4;
    const k = 0.35 + 0.5 * b.rnd();
    const cx = Math.round(RED_FOREST.x + Math.cos(a) * RED_FOREST.rx * k);
    const cz = Math.round(RED_FOREST.z + Math.sin(a) * RED_FOREST.rz * k);
    if (b.isReserved(cx, cz)) continue;
    const y = b.v.top(cx, cz);
    const r = 1.5 + b.rnd() * 1.6;
    for (let z = cz - 4; z <= cz + 4; z++) {
      for (let x = cx - 4; x <= cx + 4; x++) {
        const d = Math.hypot(x - cx, z - cz);
        if (d > r + 1.2) continue;
        for (let t = b.v.top(x, z); t > y; t--) b.v.set(x, t, z, 0);
        b.v.set(x, y, z, d <= r ? B.toxic : B.mud);
      }
    }
    b.reserve(cx - 3, cz - 3, cx + 3, cz + 3);
    b.v.set(cx + 4, b.v.top(cx + 4, cz) + 1, cz, B.signRad);
  }
  for (const [x, z] of [[166, 196], [166, 214], [166, 232], [150, 184], [128, 184]]) {
    const y = b.v.top(x, z);
    b.v.set(x, y + 1, z, x === 166 ? B.signRadX : B.signRad);
    b.reserve(x - 1, z - 1, x + 1, z + 1, 2);
  }
  // A fixed, interactable artifact makes the campaign objective findable.
  const ax = ARTIFACT.x;
  const az = ARTIFACT.z;
  const ay = b.v.top(ax, az);
  for (let y = ay + 1; y <= ay + 5; y++) b.v.set(ax, y, az, 0);
  b.v.set(ax, ay, az, B.podzol);
  b.v.set(ax, ay + 1, az, B.corium);
  b.reserve(ax - 1, az - 1, ax + 1, az + 1, 2);
  b.v.set(ax + 2, b.v.top(ax + 2, az) + 1, az, B.signRad);

  // A small safe clearing for the second quest giver, Sosna.
  const nx = 158;
  const nz = 214;
  b.reserve(nx - 4, nz - 4, nx + 4, nz + 4, 2);
  for (let z = nz - 4; z <= nz + 4; z++) {
    for (let x = nx - 4; x <= nx + 4; x++) {
      const y = b.v.top(x, z);
      for (let yy = y + 1; yy <= G + 8; yy++) b.v.set(x, yy, z, 0);
      if (y >= 0) b.v.set(x, y, z, B.podzol);
    }
  }
  b.text("СОСНА", nx + 0.5, G + 4, nz + 0.5, 0.18, "#ffff55", 0);
}

function swamp(b: Builder) {
  for (let z = SWAMP.z - SWAMP.rz; z <= SWAMP.z + SWAMP.rz; z++) {
    for (let x = SWAMP.x - SWAMP.rx; x <= SWAMP.x + SWAMP.rx; x++) {
      if (ellipse(SWAMP, x, z) > 1.1 || b.isReserved(x, z)) continue;
      const y = b.v.top(x, z);
      const id = b.v.get(x, y, z);
      if (id === B.water) {
        if (b.chance(0.09)) b.v.set(x, y + 1, z, B.lily);
      } else if (id === B.moss || id === B.mud) {
        if (b.chance(0.3)) b.v.set(x, y + 1, z, b.pick([B.reed, B.reed, B.tallGrass]));
      }
    }
  }
}

/** stalkers' bonfire in the woods by the radar road */
function camp(b: Builder) {
  b.reserve(143, 246, 160, 257);
  b.v.set(150, G + 1, 251, B.campfire);
  b.v.set(151, G + 1, 251, B.embers);
  for (const [x, z] of [[147, 250], [147, 251], [153, 252], [153, 253], [150, 248], [151, 248]]) b.v.set(x, G + 1, z, B.oakLog);
  for (let k = 0; k < 3; k++) for (let z = 247; z <= 250; z++) for (const i of [k, 4 - k]) b.v.set(155 + i, G + 1 + k, z, B.camo);
  b.v.set(146, G + 1, 254, B.crafting);
  b.v.set(147, G + 1, 254, B.barrel);
  b.v.set(148, G + 1, 254, B.chest);
}

export function buildOutskirts(b: Builder) {
  radar(b);
  village(b);
  checkpoint(b);
  graveyard(b);
  station(b);
  port(b);
  redForest(b);
  swamp(b);
  camp(b);
  fields(b);
  perimeter(b);
}
