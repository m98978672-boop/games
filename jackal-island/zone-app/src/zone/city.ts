import { B } from "./blocks";
import { G, type Builder } from "./builder";

interface House {
  x: number;
  z: number;
  /** size along the main axis and across it */
  len: number;
  dep: number;
  floors: number;
  axis: "x" | "z";
  /** which long side has the entrances: −1 low coordinate, 1 high coordinate */
  face: 1 | -1;
  wall: number;
  seam: number;
  accent: number;
  /** position of every stairwell along the main axis */
  doors: number[];
  /** continuous window bands instead of paired windows */
  ribbon?: boolean;
  balconies?: boolean;
  /** vertical fins on the entrance side */
  fins?: boolean;
}

const RED = "#b3261c";

/**
 * Soviet panel block with real floors, rooms and dog-leg stairs up to the roof.
 * Local coordinates: u along the building, v across it (v = 0 is the entrance side).
 */
export function panelHouse(b: Builder, h: House) {
  const { len: L, dep: V, floors: F } = h;
  const X = (u: number, v: number) => (h.axis === "x" ? h.x + u : h.x + (h.face === 1 ? V - 1 - v : v));
  const Z = (u: number, v: number) => (h.axis === "x" ? h.z + (h.face === 1 ? V - 1 - v : v) : h.z + u);
  const put = (u: number, y: number, v: number, id: number) => b.v.set(X(u, v), y, Z(u, v), id);
  const window = () => {
    const t = b.rnd();
    return t < 0.52 ? B.win : t < 0.94 ? B.winBroken : t < 0.965 ? B.winLit : B.planksOld;
  };
  const isWindow = (u: number) => u > 0 && u < L - 1 && (h.ribbon ? u % 5 !== 0 : u % 4 === 1 || u % 4 === 2);

  b.reserve(Math.min(X(0, 0), X(L - 1, V - 1)) - 2, Math.min(Z(0, 0), Z(L - 1, V - 1)) - 2, Math.max(X(0, 0), X(L - 1, V - 1)) + 2, Math.max(Z(0, 0), Z(L - 1, V - 1)) + 2, 2);

  for (let f = 0; f <= F; f++) {
    const y = G + f * 3;
    for (let u = 0; u < L; u++) {
      for (let v = 0; v < V; v++) {
        const long = v === 0 || v === V - 1;
        const end = u === 0 || u === L - 1;
        const wall = long || end;
        put(u, y, v, wall ? h.seam : f === F ? B.roofTar : f === 0 ? B.concrete : B.slab);
        if (f === F) {
          if (wall) put(u, y + 1, v, B.concrete);
          continue;
        }
        for (let k = 1; k <= 2; k++) {
          let id = 0;
          if (long && k === 2 && isWindow(u)) id = window();
          else if (wall) id = end && v > 2 && v < V - 3 ? h.accent : h.wall;
          else if (v === 6 && V > 9) id = u % 6 === 3 ? 0 : k === 1 ? B.paintGreen : B.whitewash;
          else if (u % 6 === 0) id = v === 3 || v === V - 3 || b.chance(0.03) ? 0 : k === 1 ? B.paintBlue : B.whitewash;
          else if (k === 1 && b.chance(0.012)) id = b.pick([B.rubble, B.crate, B.planksOld]);
          put(u, y + k, v, id);
        }
      }
    }
  }

  for (const e of h.doors) {
    for (let f = 0; f < F; f++) {
      const y = G + f * 3;
      const even = f % 2 === 0;
      for (let k = 1; k <= 2; k++) {
        for (let v = 1; v <= 5; v++) {
          const passage = v === (even ? 1 : 5);
          put(e, y + k, v, 0);
          put(e + 1, y + k, v, 0);
          put(e - 1, y + k, v, passage ? 0 : B.paintBlue);
          put(e + 2, y + k, v, passage ? 0 : B.paintBlue);
        }
        if (V > 9) {
          put(e, y + k, 6, B.paintGreen);
          put(e + 1, y + k, 6, B.paintGreen);
        }
      }
      // two steps plus the edge of the next slab make one flight
      const u = even ? e : e + 1;
      put(u, y + 1, even ? 2 : 4, B.concrete);
      put(u, y + 1, 3, B.concrete);
      put(u, y + 2, 3, B.concrete);
      for (const v of even ? [1, 2, 3] : [3, 4, 5]) put(u, y + 3, v, 0);
    }
    // roof hatch
    const y = G + F * 3;
    for (let u = e - 1; u <= e + 2; u++) {
      for (let v = 0; v <= 6; v++) {
        const wall = u === e - 1 || u === e + 2 || v === 0 || v === 6;
        for (let k = 1; k <= 2; k++) put(u, y + k, v, wall ? h.wall : 0);
        put(u, y + 3, v, B.roofTar);
      }
    }
    put(e, y + 1, 6, 0);
    put(e, y + 2, 6, 0);
    // front door with a canopy
    put(e, G + 1, 0, 0);
    put(e, G + 2, 0, 0);
    for (let u = e - 1; u <= e + 2; u++) put(u, G + 3, -1, B.concrete);
    for (let v = -3; v < 0; v++) for (const u of [e, e + 1]) put(u, G, v, B.tile);
  }

  if (h.balconies) {
    for (let u = 1; u < L - 1; u++) {
      if (!isWindow(u) || Math.floor(u / 4) % 3 !== 1) continue;
      for (let f = 1; f < F; f++) {
        for (const v of [-1, V]) {
          put(u, G + f * 3, v, B.concrete);
          put(u, G + f * 3 + 1, v, h.accent);
        }
      }
    }
  }
  if (h.fins) for (let u = 0; u < L; u += 4) for (let y = G + 1; y <= G + F * 3 + 1; y++) put(u, y, -1, B.panelWhite);

  // roof clutter and ivy
  for (let i = 0; i < L / 8; i++) {
    const u = b.int(2, L - 3);
    if (h.doors.some((e) => Math.abs(u - e) < 4)) continue;
    put(u, G + F * 3 + 1, V - 4, B.brick);
    put(u, G + F * 3 + 2, V - 4, b.chance(0.5) ? B.brick : B.pole);
  }
  for (let u = 0; u < L; u++) {
    for (const v of [-1, V]) {
      if (!b.chance(0.2)) continue;
      const top = G + b.int(2, 5) * b.int(1, 3);
      for (let y = G + 1; y <= top; y++) b.add(X(u, v), y, Z(u, v), B.vine);
    }
  }
}

function houses(b: Builder) {
  const beige = { wall: B.panelBeige, seam: B.seamBeige };
  const white = { wall: B.panelWhite, seam: B.seamWhite };
  const blue = { wall: B.panelBlue, seam: B.seamBlue };
  const ochre = { wall: B.panelOchre, seam: B.seamOchre };

  // western district
  panelHouse(b, { x: 30, z: 28, len: 36, dep: 12, floors: 9, axis: "z", face: 1, ...beige, accent: B.panelBlue, doors: [9, 21], balconies: true });
  panelHouse(b, { x: 30, z: 67, len: 34, dep: 12, floors: 9, axis: "z", face: 1, ...blue, accent: B.panelWhite, doors: [9, 21], balconies: true });
  panelHouse(b, { x: 46, z: 70, len: 30, dep: 10, floors: 5, axis: "z", face: -1, ...ochre, accent: B.panelWhite, doors: [9, 21], balconies: true });
  // school No. 3: a main building with two wings
  panelHouse(b, { x: 29, z: 126, len: 15, dep: 10, floors: 2, axis: "z", face: 1, ...white, accent: B.mosaic, doors: [], ribbon: true });
  panelHouse(b, { x: 46, z: 126, len: 15, dep: 10, floors: 2, axis: "z", face: -1, ...white, accent: B.mosaic, doors: [], ribbon: true });
  panelHouse(b, { x: 29, z: 116, len: 27, dep: 10, floors: 3, axis: "x", face: -1, ...white, accent: B.mosaic, doors: [9], ribbon: true });
  b.text("ШКОЛА 3", 42.5, G + 10.4, 126.4, 0.16, RED);
  // south of the square
  panelHouse(b, { x: 70, z: 115, len: 26, dep: 11, floors: 5, axis: "z", face: 1, ...beige, accent: B.panelOchre, doors: [9], balconies: true });
  panelHouse(b, { x: 89, z: 115, len: 14, dep: 14, floors: 14, axis: "x", face: -1, ...white, accent: B.panelBlue, doors: [5], balconies: true });
  panelHouse(b, { x: 118, z: 115, len: 14, dep: 14, floors: 14, axis: "x", face: -1, ...white, accent: B.panelBlue, doors: [5], balconies: true });
  panelHouse(b, { x: 117, z: 130, len: 34, dep: 11, floors: 9, axis: "x", face: -1, ...beige, accent: B.panelOchre, doors: [9, 21], balconies: true });
  b.text("МИРНЫЙ АТОМ", 134, G + 29, 139.5, 0.42, RED);
  panelHouse(b, { x: 165, z: 114, len: 28, dep: 11, floors: 9, axis: "z", face: -1, ...blue, accent: B.panelBeige, doors: [9, 21], balconies: true });
  // hospital
  panelHouse(b, { x: 165, z: 70, len: 32, dep: 11, floors: 5, axis: "z", face: -1, ...white, accent: B.tileBlue, doors: [9, 21], ribbon: true });
  // hotel on the square
  panelHouse(b, { x: 69, z: 81, len: 22, dep: 14, floors: 8, axis: "z", face: 1, ...white, accent: B.panelOchre, doors: [9], ribbon: true, fins: true });
  b.text("ПОЛЫНЬ", 76, G + 26, 101.4, 0.34, RED);
}

/** house of culture on the main square */
function palace(b: Builder) {
  const [x0, x1, z0, z1] = [92, 128, 60, 77];
  b.reserve(x0 - 2, z0 - 2, x1 + 2, z1 + 5);
  b.box(x0, G, z0, x1, G, z1 + 4, B.tile);
  b.box(x0, G + 1, z0, x1, G + 14, z1 + 4, 0);
  b.walls(x0, G + 1, z0, x1, G + 11, z1, B.panelWhite);
  b.box(x0, G + 12, z0, x1, G + 12, z1 + 4, B.roofTar);
  b.walls(x0, G + 13, z0, x1, G + 13, z1 + 4, B.panelWhite);
  b.box(x0, G + 12, z1 + 4, x1, G + 13, z1 + 4, B.panelWhite);
  for (let x = x0 + 1; x < x1; x++) {
    if ((x - x0) % 4 === 0) {
      b.box(x, G + 1, z1 + 4, x, G + 11, z1 + 4, B.panelWhite);
      continue;
    }
    for (let y = G + 1; y <= G + 8; y++) b.v.set(x, y, z1, b.chance(0.5) ? B.glass : B.glassBroken);
  }
  b.box(108, G + 1, z1, 111, G + 3, z1, 0);
  // foyer with a mosaic wall, behind it the auditorium with a stage
  b.box(x0 + 1, G + 1, 69, x1 - 1, G + 11, 69, B.whitewash);
  b.box(x0 + 5, G + 3, 70, x1 - 5, G + 7, 70, B.mosaic);
  b.box(100, G + 1, 69, 101, G + 3, 70, 0);
  b.box(119, G + 1, 69, 120, G + 3, 70, 0);
  b.box(x0 + 8, G + 1, z0 + 1, x1 - 8, G + 1, z0 + 3, B.planksDark);
  for (let z = 65; z <= 67; z += 2) for (let x = x0 + 5; x <= x1 - 5; x++) if (x % 9 && b.chance(0.8)) b.v.set(x, G + 1, z, B.metalRed);
  for (let x = 98; x < x1; x += 10) b.v.set(x, G + 11, 73, B.lampOff);
  b.v.set(110, G + 11, 63, B.lamp);
  b.text("ДК АТОМЩИК", 110, G + 14.2, z1 + 4.4, 0.32, RED);
}

function pool(b: Builder) {
  const [x0, x1, z0, z1] = [69, 84, 59, 76];
  b.reserve(x0 - 2, z0 - 2, x1 + 2, z1 + 2);
  b.box(x0, G, z0, x1, G, z1, B.tileWhite);
  b.box(x0, G + 1, z0, x1, G + 12, z1, 0);
  b.walls(x0, G + 1, z0, x1, G + 8, z1, B.panelBlue);
  for (let y = G + 2; y <= G + 7; y++) {
    for (let x = x0 + 1; x < x1; x++) if (x % 5) b.v.set(x, y, z1, b.chance(0.45) ? B.glass : B.glassBroken);
    for (let z = z0 + 1; z < z1; z++) if (z % 5) b.v.set(x0, y, z, b.chance(0.45) ? B.glass : B.glassBroken);
  }
  b.box(75, G + 1, z1, 77, G + 3, z1, 0);
  b.box(x0, G + 9, z0, x1, G + 9, z1, B.roofTar);
  for (let i = 0; i < 9; i++) b.box(b.int(x0 + 2, x1 - 3), G + 9, b.int(z0 + 2, z1 - 3), b.int(x0 + 4, x1 - 2), G + 9, b.int(z0 + 4, z1 - 2), 0);
  for (let z = z0 + 3; z < z1; z += 4) b.box(x0 + 1, G + 8, z, x1 - 1, G + 8, z, B.latticeGray);
  // the empty basin with a diving tower
  b.box(71, G - 3, 62, 81, G, 72, B.tileBlue);
  b.box(72, G - 2, 63, 80, G, 71, 0);
  for (const [x, y] of [[79, G], [80, G - 1]]) b.box(x, G - 2, 63, x, y - 1, 63, B.tileBlue);
  b.box(76, G + 1, 61, 76, G + 3, 61, B.concrete);
  b.box(75, G + 4, 61, 77, G + 4, 63, B.concrete);
  b.text("БАССЕЙН", 76.5, G + 10, z1 + 0.4, 0.22, "#d8e6ea");
}

function shops(b: Builder) {
  const shop = (x0: number, z0: number, x1: number, z1: number, height: number, wall: number, front: "south" | "west") => {
    b.reserve(x0 - 1, z0 - 1, x1 + 1, z1 + 1);
    b.box(x0, G, z0, x1, G, z1, B.tileWhite);
    b.box(x0, G + 1, z0, x1, G + height + 2, z1, 0);
    b.walls(x0, G + 1, z0, x1, G + height, z1, wall);
    b.box(x0, G + height + 1, z0, x1, G + height + 1, z1, B.roofTar);
    b.walls(x0, G + height + 2, z0, x1, G + height + 2, z1, wall);
    const glass = () => (b.chance(0.42) ? B.glass : B.glassBroken);
    for (let y = G + 1; y < G + height; y++) {
      if (front === "west") for (let z = z0 + 1; z < z1; z++) if (z % 4) b.v.set(x0, y, z, glass());
      if (front === "south") for (let x = x0 + 1; x < x1; x++) if (x % 4) b.v.set(x, y, z1, glass());
    }
    const mx = (x0 + x1) >> 1;
    const mz = (z0 + z1) >> 1;
    if (front === "west") b.box(x0, G + 1, mz, x0, G + 2, mz + 1, 0);
    else b.box(mx, G + 1, z1, mx + 1, G + 2, z1, 0);
    // shelves
    for (let x = x0 + 3; x < x1 - 2; x += 3) for (let z = z0 + 3; z < z1 - 3; z++) if (z !== mz && b.chance(0.7)) b.v.set(x, G + 1, z, b.pick([B.planksOld, B.metal, B.crate]));
  };
  shop(137, 81, 150, 101, 6, B.panelOchre, "west");
  b.text("УНИВЕРСАМ", 143.5, G + 8.2, 101.5, 0.2, RED);
  b.text("УНИВЕРСАМ", 136.6, G + 8.2, 91, 0.3, RED, -Math.PI / 2);
  shop(137, 66, 150, 77, 8, B.panelWhite, "west");
  b.box(137, G + 3, 68, 137, G + 7, 75, B.mosaic);
  b.text("КИНО", 136.6, G + 10.2, 71.5, 0.4, RED, -Math.PI / 2);
  shop(86, 132, 102, 140, 4, B.brickWhite, "south");
  b.text("ГАСТРОНОМ", 94.5, G + 6.2, 140.5, 0.22, RED);

  // fire station with a hose tower
  b.reserve(135, 114, 151, 127);
  b.box(136, G, 115, 150, G, 126, B.concrete);
  b.box(136, G + 1, 115, 150, G + 7, 126, 0);
  b.walls(136, G + 1, 115, 150, G + 6, 126, B.brick);
  b.box(136, G + 7, 115, 150, G + 7, 126, B.roofTar);
  for (const x of [138, 142, 146]) b.box(x, G + 1, 115, x + 2, G + 4, 115, x === 142 ? 0 : B.metalRed);
  b.box(147, G + 1, 123, 150, G + 15, 126, B.brick);
  b.walls(147, G + 13, 123, 150, G + 14, 126, B.winBroken);
  b.box(147, G + 16, 123, 150, G + 16, 126, B.roofRed);
  b.prop("truck", 143.5, 120, Math.PI / 2);
}

function square(b: Builder) {
  for (let z = 82; z <= 102; z++) {
    for (let x = 85; x <= 134; x++) {
      const bed = Math.abs(Math.abs(x - 110) - 15) < 6 && Math.abs(z - 92) < 6;
      b.v.set(x, G, z, bed ? (b.chance(0.3) ? B.dead : B.grass) : b.chance(0.13) ? B.moss : b.chance(0.05) ? B.grass : B.tile);
      b.reserve(x, z, x, z, bed ? 2 : 1);
      if (bed && b.chance(0.35)) b.add(x, G + 1, z, b.pick([B.tallGrass, B.wormwood, B.flowerRed, B.dryGrass]));
    }
  }
  // plinth of the atom monument (the rings themselves are animated)
  b.cylinder(110, 92, 5, G + 1, G + 1, B.concrete);
  b.cylinder(110, 92, 4, G + 1, G + 1, B.toxic, 1.4);
  b.cylinder(110, 92, 1.6, G + 1, G + 3, B.concreteDark);
  for (const [x, z] of [[96, 84], [124, 84], [96, 100], [124, 100]]) b.lampPost(x, z, b.chance(0.5), 6);
  for (const x of [90, 104, 116, 130]) b.prop("bench", x, 100.5, Math.PI / 2);
}

function park(b: Builder) {
  b.reserve(88, 27, 121, 50, 2);
  for (let z = 28; z <= 56; z++) {
    for (let x = 72; x <= 134; x++) {
      const way = Math.abs(z - 52) < 2 || Math.abs(x - 104) < 2 || Math.hypot(x - 104, z - 40) < 9;
      if (!way || b.v.get(x, G, z) !== B.grass) continue;
      b.v.set(x, G, z, b.chance(0.2) ? B.moss : B.tile);
      b.reserve(x, z, x, z);
    }
  }
  // bumper cars under a rusty canopy
  b.reserve(74, 34, 90, 48);
  b.box(75, G, 35, 89, G, 47, B.metal);
  for (const x of [75, 82, 89]) for (const z of [35, 47]) b.box(x, G + 1, z, x, G + 5, z, B.metalRust);
  for (let x = 75; x <= 89; x++) for (let z = 35; z <= 47; z++) if ((x + z) % 4 === 0 || x === 75 || x === 89 || z === 35 || z === 47) b.v.set(x, G + 6, z, B.latticeRust);
  for (let i = 0; i < 8; i++) b.prop("bumper", 77 + (i % 4) * 3.3 + b.rnd(), 38 + Math.floor(i / 4) * 5 + b.rnd() * 2, b.rnd() * 6.3);
  // ticket booth, benches, lamps
  b.box(96, G + 1, 49, 98, G + 3, 51, B.planksBlue);
  b.box(97, G + 2, 51, 97, G + 2, 51, B.win);
  b.box(95, G + 4, 48, 99, G + 4, 52, B.roofRed);
  for (const x of [90, 112, 120, 130]) b.prop("bench", x, 54.5, Math.PI / 2);
  for (const x of [80, 100, 116, 128]) b.lampPost(x, 55, b.chance(0.35));
}

function stadium(b: Builder) {
  const [x0, x1, z0, z1] = [138, 168, 27, 59];
  b.reserve(x0, z0, 175, z1);
  for (let z = z0; z <= z1; z++) {
    for (let x = x0; x <= x1; x++) {
      const track = x < x0 + 4 || x > x1 - 4 || z < z0 + 4 || z > z1 - 4;
      const line =
        !track && (x === x0 + 5 || x === x1 - 5 || z === z0 + 5 || z === z1 - 5 || z === 43 || Math.abs(Math.hypot(x - 153, z - 43) - 5) < 0.5);
      b.v.set(x, G, z, track ? (b.chance(0.2) ? B.moss : B.podzol) : line && b.chance(0.75) ? B.zebra : b.chance(0.12) ? B.dead : B.grass);
      if (!track && !line && b.chance(0.24)) b.v.set(x, G + 1, z, b.pick([B.tallGrass, B.dryGrass, B.wormwood]));
    }
  }
  for (const z of [z0 + 5, z1 - 5]) {
    b.box(150, G + 1, z, 150, G + 2, z, B.pole);
    b.box(156, G + 1, z, 156, G + 2, z, B.pole);
    b.box(150, G + 3, z, 156, G + 3, z, B.railing);
  }
  for (let k = 0; k < 6; k++) {
    b.box(169 + k, G + 1, z0 + 2, 169 + k, G + 1 + k, z1 - 2, B.concrete);
    for (let z = z0 + 2; z <= z1 - 2; z++) if (z % 8 && b.chance(0.72)) b.v.set(169 + k, G + 1 + k, z, k % 2 ? B.metalBlue : B.metalRed);
  }
  for (const [x, z] of [[136, 26], [136, 60], [176, 26]]) {
    b.box(x, G + 1, z, x, G + 17, z, B.latticeGray);
    b.box(x - 1, G + 18, z, x + 1, G + 19, z, B.lampOff);
    b.v.set(x, G + 19, z, B.lamp);
  }
}

function yards(b: Builder) {
  // playground
  b.box(45, G, 36, 50, G, 41, B.sand);
  b.walls(44, G + 1, 35, 51, G + 1, 42, B.planksOld);
  b.box(47, G + 1, 35, 48, G + 1, 35, 0);
  b.reserve(43, 34, 52, 58);
  for (let k = 0; k < 4; k++) b.v.set(46, G + 1 + k, 48 + k, B.metalYellow);
  b.box(46, G + 1, 52, 46, G + 4, 52, B.metalBlue);
  b.box(49, G + 1, 50, 49, G + 3, 50, B.pole);
  b.box(53, G + 1, 50, 53, G + 3, 50, B.pole);
  b.box(49, G + 4, 50, 53, G + 4, 50, B.railing);
  // garages
  for (let i = 0; i < 3; i++) {
    const z = 115 + i * 5;
    b.box(83, G + 1, z, 86, G + 3, z + 3, i % 2 ? B.metalRust : B.gate);
    b.box(83, G + 4, z, 86, G + 4, z + 3, B.roofSlate);
    b.reserve(82, z - 1, 87, z + 4);
  }
  // bus stop with mosaic
  b.box(98, G + 1, 113, 103, G + 3, 113, B.mosaic);
  b.box(98, G + 4, 112, 103, G + 4, 114, B.concrete);
  b.reserve(97, 112, 104, 114);

  // street furniture
  for (let x = 34; x < 172; x += 16) {
    b.lampPost(x, 103, b.chance(0.3));
    b.lampPost(x + 8, 142, b.chance(0.3));
  }
  for (let z = 116; z < 176; z += 14) {
    b.lampPost(105, z, b.chance(0.4));
    b.lampPost(115, z + 6, b.chance(0.4));
  }
  for (let z = 32; z < 100; z += 16) b.lampPost(67, z, b.chance(0.3));

  // abandoned vehicles
  b.prop("bus", 96, 110.4, 0.03);
  b.prop("bus", 60, 134, Math.PI / 2 + 0.05);
  b.prop("carA", 44, 106, Math.PI);
  b.prop("carB", 129, 110.5, 0.08);
  b.prop("carC", 141, 106.2, Math.PI - 0.1);
  b.prop("carB", 112.3, 128, Math.PI / 2);
  b.prop("carA", 107.6, 152, -Math.PI / 2 + 0.2);
  b.prop("carC", 64, 84, Math.PI / 2 - 0.1);
  b.prop("carA", 155, 88, Math.PI / 2);
  b.prop("van", 159.4, 98, -Math.PI / 2);
  b.prop("van", 159.2, 80, -Math.PI / 2 + 0.1);
  b.prop("carB", 84, 145.2, 0.05);
  b.prop("truck", 134, 149, Math.PI);
  b.prop("btr", 110, 114, Math.PI / 2 + 0.3);
}

export function buildCity(b: Builder) {
  square(b);
  houses(b);
  palace(b);
  pool(b);
  shops(b);
  park(b);
  stadium(b);
  yards(b);

  // town sign by the junction: huge concrete letters, like at the entrance of the real city
  b.reserve(118, 167, 168, 173);
  b.box(121, G + 1, 170, 165, G + 1, 171, B.concreteDark);
  b.text("ПОЛЫНСК 1970", 143, G + 2, 170.6, 0.52, "#e4e0d2");
}
