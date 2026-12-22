import { B } from "./blocks";
import { G, noise, type Builder } from "./builder";
import { panelHouse } from "./city";
import { CHANNEL } from "./terrain";

/** centre of the destroyed reactor, shared with the light beam and the radiation map */
export const CORE = { x: 233, y: G + 4, z: 135 };

const DEBRIS = [B.rubble, B.rubble, B.rubble, B.concreteDark, B.graphite, B.rust];

function turbineHall(b: Builder) {
  const [x0, x1, z0, z1] = [222, 332, 150, 166];
  b.reserve(x0 - 2, z0 - 2, x1 + 2, z1 + 3);
  b.box(x0, G, z0, x1, G, z1, B.concreteDark);
  b.walls(x0, G + 1, z0, x1, G + 14, z1, B.panelWhite);
  for (let x = x0; x <= x1; x++) {
    if ((x - x0) % 6 === 0) {
      b.box(x, G + 1, z1 + 1, x, G + 14, z1 + 1, B.concrete);
      continue;
    }
    for (let y = G + 8; y <= G + 11; y++) b.v.set(x, y, z1, b.chance(0.62) ? B.glass : B.glassBroken);
    if (x % 3 === 0) b.v.set(x, G + 3, z1, B.win);
  }
  b.box(x0, G + 15, z0, x1, G + 15, z1, B.roofTar);
  for (let x = x0 + 26; x < x1 - 2; x++) b.box(x, G + 16, 156, x, G + 16, 160, x % 5 ? B.glass : B.metal);
  // the roof fell in next to the destroyed unit
  for (let x = x0; x < x0 + 34; x++) {
    for (let z = z0; z <= z1; z++) {
      if (noise(x * 0.21, z * 0.21) > (x - x0) / 30) {
        b.box(x, G + 9 + ((x * 7 + z) % 5), z, x, G + 15, z, 0);
        if (z > z0 && z < z1 && b.chance(0.35)) b.v.set(x, G + 1, z, b.pick(DEBRIS));
      }
    }
  }
  b.box(x1, G + 1, 156, x1, G + 4, 160, 0);
  // turbine sets, gantry crane and the few lamps that still burn
  for (const x of [240, 266, 292]) {
    b.box(x, G + 1, 155, x + 17, G + 2, 161, B.concrete);
    b.box(x + 1, G + 3, 156, x + 12, G + 5, 160, B.metalGreen);
    b.box(x + 2, G + 6, 157, x + 11, G + 6, 159, B.metalGreen);
    b.box(x + 13, G + 3, 157, x + 17, G + 5, 159, B.metalRed);
  }
  b.box(282, G + 13, z0 + 1, 284, G + 13, z1 - 1, B.metalYellow);
  for (const x of [262, 288, 314]) b.v.set(x, G + 14, 158, B.lamp);
  b.text("ПОЛЫНСКАЯ АЭС", 292, G + 16, z1 + 0.6, 0.62, "#b3261c");
}

/** intact power units 1–3 */
function reactor(b: Builder, x0: number) {
  const [x1, z0, z1] = [x0 + 21, 122, 145];
  b.reserve(x0 - 2, z0 - 2, x1 + 2, z1 + 2);
  b.box(x0, G, z0, x1, G + 21, z1, B.concrete);
  b.walls(x0, G + 1, z0, x1, G + 21, z1, B.panelWhite);
  for (const y of [G + 6, G + 12, G + 18]) b.walls(x0, y, z0, x1, y, z1, B.seamWhite);
  b.box(x0, G + 22, z0, x1, G + 22, z1, B.roofTar);
  // reactor hall on top
  b.box(x0 + 3, G + 23, z0 + 3, x1 - 3, G + 33, z1 - 3, B.panelWhite);
  b.box(x0 + 3, G + 34, z0 + 3, x1 - 3, G + 34, z1 - 3, B.roofTar);
  b.walls(x0 + 3, G + 28, z0 + 3, x1 - 3, G + 28, z1 - 3, B.panelBlue);
  for (let x = x0; x <= x1; x += 7) b.box(x, G + 1, z0 - 1, x, G + 21, z0 - 1, B.concrete);
  for (let x = x0 + 2; x < x1; x += 3) for (const y of [G + 4, G + 10, G + 16]) b.v.set(x, y, z0, b.chance(0.85) ? B.win : B.winLit);
  // ventilation pipes
  b.box(x0 + 1, G + 1, z0 - 3, x0 + 2, G + 24, z0 - 2, B.metal);
  b.box(x0 + 1, G + 24, z0 - 2, x0 + 2, G + 25, z0 + 3, B.metal);
}

function chimney(b: Builder, cx: number, cz: number, y0: number, y1: number, r: number) {
  for (let y = y0; y <= y1; y++) {
    const band = y > y1 - 32 ? (Math.floor((y1 - y) / 5) % 2 ? B.metalWhite : B.metalRed) : B.concrete;
    b.disc(cx, y, cz, r, band, 1);
  }
  // lattice brace around the lower half
  const top = Math.round(y0 + (y1 - y0) * 0.55);
  for (const dx of [-4, 4]) for (const dz of [-4, 4]) b.box(cx + dx, y0, cz + dz, cx + dx, top, cz + dz, B.latticeGray);
  for (let y = y0 + 6; y <= top; y += 8) b.walls(cx - 4, y, cz - 4, cx + 4, y, cz + 4, B.latticeGray);
  b.beacons.push([cx + 0.5, y1 + 1.6, cz + 0.5], [cx + 4.5, top + 1.6, cz + 4.5]);
}

function unitFour(b: Builder) {
  const [x0, x1, z0, z1] = [222, 243, 124, 145];
  b.reserve(x0 - 4, z0 - 8, x1 + 3, z1 + 4);
  b.box(x0, G, z0, x1, G, z1, B.concreteDark);
  // torn outer walls, highest at the back
  for (let x = x0; x <= x1; x++) {
    for (let z = z0; z <= z1; z++) {
      if (x > x0 && x < x1 && z > z0 && z < z1) continue;
      const h = 5 + noise(x * 0.33 + 3, z * 0.33) * 13 + ((z - z0) / 21) * 9 + ((x - x0) / 21) * 5;
      for (let y = G + 1; y <= G + h; y++) b.v.set(x, y, z, y % 6 === 0 ? B.seamWhite : b.chance(0.12) ? B.concreteDark : B.panelWhite);
    }
  }
  // crater: a rubble slope around the glowing shaft
  for (let x = x0 + 1; x < x1; x++) {
    for (let z = z0 + 1; z < z1; z++) {
      const d = Math.hypot(x - CORE.x, z - CORE.z);
      if (d < 4.6) {
        b.v.set(x, G + 1, z, B.corium);
        if (d < 2) b.v.set(x, G + 2, z, B.corium);
        continue;
      }
      const h = Math.round(2.5 + (d - 4.6) * 0.62 + noise(x * 0.5, z * 0.5) * 4.5);
      for (let y = G + 1; y <= G + h; y++) b.v.set(x, y, z, b.chance(0.03) ? B.corium : b.pick(DEBRIS));
    }
  }
  // «Elena», the reactor lid, thrown on its edge
  const tilt = 0.27;
  for (let a = -5; a <= 5; a += 0.5) {
    for (let c = -5; c <= 5; c += 0.5) {
      if (Math.hypot(a, c) > 5.1) continue;
      for (const w of [0, 0.9]) b.set(CORE.x + 2 + c * Math.sin(tilt) + w, G + 9 + c * Math.cos(tilt), CORE.z + a, (Math.round(a) + Math.round(c)) % 2 ? B.metalRust : B.rust);
    }
  }
  for (let i = 0; i < 9; i++) b.line(CORE.x + 3, G + 5 + i, CORE.z - 4 + i, CORE.x + 7, G + 4 + i * 0.6, CORE.z - 5 + i, B.latticeRust);
  // stepped retaining wall of the old shelter
  [[121, 15], [118, 9], [115, 4]].forEach(([z, h]) => {
    b.box(x0 - 1, G + 1, z, x1 + 1, G + h, z + 2, B.concreteDark);
    b.box(x0 - 1, G + h, z, x1 + 1, G + h, z + 2, B.metalRust);
  });
  // graphite and debris thrown around the unit
  for (let i = 0; i < 260; i++) {
    const a = b.rnd() * Math.PI * 2;
    const r = 12 + b.rnd() * 20;
    const x = Math.round(CORE.x + Math.cos(a) * r);
    const z = Math.round(CORE.z + Math.sin(a) * r);
    const y = b.v.top(x, z);
    if (y > G + 16) continue;
    b.v.set(x, y + 1, z, b.chance(0.05) ? B.corium : b.pick([B.graphite, B.graphite, ...DEBRIS]));
  }
}

/** the new shelter: in our world it stopped halfway and never covered the reactor */
function arch(b: Builder) {
  const [x0, x1, cz, half, height] = [184, 217, 145, 26, 40];
  b.reserve(x0 - 2, cz - half - 3, x1 + 2, cz + half + 3);
  for (let y = G + 1; y <= G + height + 1; y++) {
    for (let z = cz - half - 1; z <= cz + half + 1; z++) {
      const e = Math.hypot((z - cz) / half, (y - G - 1) / height);
      if (e > 1) continue;
      for (let x = x0; x <= x1; x++) {
        if (e > 0.955) b.v.set(x, y, z, B.arch);
        else if (e > 0.905 && (x - x0) % 6 === 0) b.v.set(x, y, z, B.archRib);
        else if (x === x0) b.v.set(x, y, z, y < G + 12 && Math.abs(z - cz) < 6 ? B.gate : B.metal);
        else if (x === x1 && y > G + 26) b.v.set(x, y, z, B.arch);
        else if (y < G + 6) b.v.set(x, y, z, 0);
      }
    }
  }
  b.box(x0, G, cz - half, x1, G, cz + half, B.concrete);
  for (const z of [cz - half, cz + half]) b.box(x0 - 3, G, z - 1, 262, G, z + 1, B.concreteDark);
  for (const z of [cz - half, cz + half]) b.box(x0 - 3, G, z, 262, G, z, B.metalRust);
  for (let x = x0 + 6; x < x1; x += 9) b.v.set(x, G + height - 3, cz, B.lamp);
  b.box(x0 + 5, G + 34, cz - 12, x0 + 6, G + 34, cz + 12, B.metalYellow);
  for (const x of [x0 + 0.5, x1 + 0.5]) b.beacons.push([x, G + height + 2.4, cz + 0.5]);
}

function coolingTower(b: Builder, cx: number, cz: number, height: number, finished: boolean) {
  b.reserve(cx - 17, cz - 17, cx + 17, cz + 17);
  const radius = (y: number) => 10.2 * Math.sqrt(1 + ((y - 31) / 26) ** 2);
  b.disc(cx, G, cz, 16, B.concrete);
  for (let a = 0; a < 24; a++) {
    const t = (a / 24) * Math.PI * 2;
    b.line(cx + Math.cos(t) * 15.8, G + 1, cz + Math.sin(t) * 15.8, cx + Math.cos(t + 0.13) * 15, G + 5, cz + Math.sin(t + 0.13) * 15, B.concrete);
  }
  for (let y = 5; y <= height; y++) {
    const r = radius(y);
    for (let z = Math.floor(cz - r - 1); z <= cz + r + 1; z++) {
      for (let x = Math.floor(cx - r - 1); x <= cx + r + 1; x++) {
        const d = Math.hypot(x - cx, z - cz);
        if (Math.abs(d - r) > 0.72) continue;
        if (!finished && y > height - 7 && noise(x * 0.4, z * 0.4) * 9 < y - height + 7) continue;
        const band = finished && y > height - 8 ? (y > height - 4 ? B.metalRed : B.metalWhite) : y % 9 === 0 ? B.concreteDark : B.concrete;
        b.v.set(x, G + y, z, band);
      }
    }
  }
}

function crane(b: Builder, x: number, z: number, height: number, jib: number, dir: 1 | -1) {
  b.reserve(x - 2, z - 2, x + 2, z + 2);
  b.box(x - 1, G, z - 1, x + 1, G + 1, z + 1, B.concrete);
  b.box(x, G + 2, z, x, G + height, z, B.latticeYellow);
  b.box(x, G + height, z, x + dir * 2, G + height + 1, z, B.metalYellow);
  b.line(x, G + height + 2, z, x + dir * jib, G + height + 2, z, B.latticeYellow);
  b.line(x, G + height + 2, z, x - dir * 8, G + height + 2, z, B.latticeYellow);
  b.box(Math.min(x - dir * 8, x - dir * 6), G + height, z, Math.max(x - dir * 8, x - dir * 6), G + height + 1, z, B.concreteDark);
  b.box(x, G + height + 3, z, x, G + height + 6, z, B.latticeYellow);
  b.box(x + dir * (jib - 4), G + height - 9, z, x + dir * (jib - 4), G + height + 1, z, B.pole);
  b.beacons.push([x + 0.5, G + height + 7.6, z + 0.5]);
}

function switchyard(b: Builder) {
  const frames = [238, 252, 266, 280, 294];
  b.reserve(234, 184, 300, 203);
  b.mix(234, G, 185, 299, G, 203, [B.gravel, B.gravel, B.gravel, B.dead]);
  for (const x of frames) {
    for (const z of [187, 201]) b.box(x, G + 1, z, x, G + 10, z, B.latticeGray);
    b.box(x, G + 11, 187, x, G + 11, 201, B.latticeGray);
    if (x < 290) {
      b.box(x + 5, G + 1, 191, x + 8, G + 3, 197, B.metalGreen);
      b.box(x + 4, G + 1, 192, x + 9, G + 2, 196, B.metalGreen);
      for (const z of [192, 194, 196]) b.box(x + 6, G + 4, z, x + 6, G + 5, z, B.pole);
    }
  }
  for (let i = 0; i < frames.length - 1; i++) {
    for (const z of [190, 194, 198]) b.wires.push({ from: [frames[i] + 0.5, G + 11, z], to: [frames[i + 1] + 0.5, G + 11, z], sag: 1.4 });
  }
}

/** transmission line running west over the red forest */
function powerLine(b: Builder) {
  const xs = [212, 162, 116, 74, 30];
  const zs = [208, 206, 203, 200, 199];
  xs.forEach((x, i) => {
    const z = zs[i];
    const y = b.v.top(x, z) + 1;
    b.reserve(x - 3, z - 3, x + 3, z + 3, 2);
    for (let k = 0; k <= 26; k++) {
      const r = Math.round(2.4 * (1 - k / 26));
      const ring = k % 6 === 0;
      for (const dx of [-r, r]) for (const dz of [-r, r]) b.v.set(x + dx, y + k, z + dz, B.latticeGray);
      if (ring) b.walls(x - r, y + k, z - r, x + r, y + k, z + r, B.latticeGray);
    }
    b.box(x, y + 16, z - 6, x, y + 16, z + 6, B.latticeGray);
    b.box(x, y + 22, z - 4, x, y + 22, z + 4, B.latticeGray);
    b.beacons.push([x + 0.5, y + 28, z + 0.5]);
    const next = xs[i + 1];
    const arms: [number, number][] = [[-6, 16], [6, 16], [-4, 22], [4, 22]];
    for (const [dz, dy] of arms) {
      const from: [number, number, number] = [x + 0.5, y + dy, z + dz + 0.5];
      if (next !== undefined) b.wires.push({ from, to: [next + 0.5, b.v.top(next, zs[i + 1]) + 1 + dy, zs[i + 1] + dz + 0.5], sag: 6 });
      else b.wires.push({ from, to: [0, y + dy - 2, z + dz + 0.5], sag: 4 });
      if (i === 0) b.wires.push({ from, to: [238.5, G + 11, 194 + dz * 0.6], sag: 3 });
    }
  });
}

function auxiliary(b: Builder) {
  // tanks and pipelines
  for (const x of [262, 274, 286]) {
    b.reserve(x - 5, 101, x + 5, 112);
    b.cylinder(x, 106, 4, G + 1, G + 8, x === 274 ? B.metalRust : B.metalWhite, 1);
    b.disc(x, G + 9, 106, 4, B.metal);
  }
  b.box(250, G + 2, 114, 334, G + 2, 114, B.metal);
  b.box(250, G + 3, 115, 334, G + 3, 115, B.metalRust);
  for (let x = 252; x < 334; x += 8) b.box(x, G + 1, 114, x, G + 1, 115, B.concreteDark);
  b.reserve(248, 113, 336, 116);
  // administrative block with ribbon windows
  panelHouse(b, { x: 300, z: 100, len: 32, dep: 11, floors: 5, axis: "x", face: 1, wall: B.panelWhite, seam: B.seamWhite, accent: B.panelOchre, doors: [9, 21], ribbon: true });
  // pump station on the intake channel and the road bridge railings
  b.box(312, G, 168, 332, G, 172, B.concrete);
  b.walls(312, G + 1, 168, 332, G + 4, 172, B.brick);
  b.box(312, G + 5, 168, 332, G + 5, 172, B.roofTar);
  for (let x = 314; x < 331; x += 4) b.v.set(x, G + 3, 172, B.win);
  b.reserve(311, 167, 333, 173);
  for (const z of [173, 183]) b.box(CHANNEL.x0 - 2, G + 1, z, CHANNEL.x1 + 2, G + 1, z, B.railing);
  for (const x of [CHANNEL.x0 - 1, CHANNEL.x1 + 1]) b.box(x, G + 1, 184, x, G + 1, 212, B.railing);
  b.reserve(CHANNEL.x0 - 2, 173, CHANNEL.x1 + 2, 216);

  for (let x = 190; x < 340; x += 18) b.lampPost(x, 184, b.chance(0.5), 6);
  for (const [x, z] of [[258, 118], [259, 118], [259, 119], [300, 118], [226, 176], [227, 176], [226, 175]]) b.add(x, G + 1, z, B.barrel);

  // liquidators' machines left where they stopped
  b.prop("btr", 208, 176.4, 0.1);
  b.prop("truck", 236, 180, Math.PI);
  b.prop("truck", 247, 180.2, Math.PI + 0.06);
  b.prop("van", 292, 176.6, 0);
  b.prop("bus", 306, 118.4, 0);
  b.prop("carB", 322, 117.6, 0.2);
}

export function buildPlant(b: Builder) {
  arch(b);
  turbineHall(b);
  // deaerator stack between the turbine hall and the units
  b.box(246, G, 146, 332, G + 20, 149, B.concrete);
  b.box(246, G + 21, 146, 332, G + 21, 149, B.roofTar);
  for (let x = 246; x <= 332; x++) for (const y of [G + 18, G + 19]) b.v.set(x, y, 149, x % 4 ? B.glass : B.panelWhite);
  reactor(b, 252);
  reactor(b, 282);
  reactor(b, 311);
  // vent blocks with the striped chimneys
  b.box(244, G, 126, 251, G + 26, 145, B.panelWhite);
  b.box(244, G + 27, 126, 251, G + 27, 145, B.roofTar);
  chimney(b, 247, 136, G + 28, G + 68, 2);
  b.box(304, G, 126, 310, G + 22, 145, B.panelWhite);
  b.box(304, G + 23, 126, 310, G + 23, 145, B.roofTar);
  chimney(b, 307, 136, G + 24, G + 62, 2);
  unitFour(b);
  coolingTower(b, 363, 126, 44, true);
  coolingTower(b, 363, 165, 27, false);
  crane(b, 344, 158, 42, 26, 1);
  crane(b, 206, 110, 47, 30, 1);
  switchyard(b);
  powerLine(b);
  auxiliary(b);

  // fenced perimeter with a gate on the road
  const gap = (x: number, z: number) => b.isReserved(x, z) === 1 || (z > 206 && x >= CHANNEL.x0 - 1 && x <= CHANNEL.x1 + 1);
  b.fence(180, 97, 345, 97, gap);
  b.fence(180, 206, 345, 206, gap);
  b.fence(180, 97, 180, 206, gap);
  b.fence(345, 97, 345, 206, gap);
  for (const z of [173, 183]) b.box(180, G + 1, z, 180, G + 4, z, B.concreteDark);
  b.add(180, G + 1, 172, B.signStop);
  b.set(181, G + 5, 173, B.lamp);
}
