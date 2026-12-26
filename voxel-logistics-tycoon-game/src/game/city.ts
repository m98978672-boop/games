import { rng, pick, shade, noise, hash2, type Box, type Chunk, type Rng } from "./voxel";
import {
  CITIES, EDGES, NODES, PITCH, ROAD, N, HALF, SITES, STATION_BLOCK, PARKING_BLOCK, PARK_BLOCK, HIGHWAYS, BASE_X, BASE_Z, BASE_W, BASE_D,
  blockCenter, clearance, heightAt, SEA_X, RAIL_Z, SEAT_COLOR, type P2, type Site,
} from "./world";

export interface Solid { x0: number; x1: number; z0: number; z1: number }
export interface Scenery {
  chunks: Map<string, Chunk>;
  solids: Solid[];
  smoke: [number, number, number][];
  mills: [number, number, number][];
  trees: number;
}

const GLASS = 0x4a6673, LITGLASS = 0xf3cf86, DARK = 0x2a2e31, STEEL = 0x8f989b, CONC = 0xb7b3a8, ASPH = 0x4b4e50, WALK = 0xb9b4a6;
const SIGNS = ["МАГАЗИН", "ХЛЕБ", "АПТЕКА", "КАФЕ"]; // цвета вывесок
const SIGN_COLORS = [0x2f7fb8, 0xd8452e, 0x3f9160, 0xe5a823];

class Builder {
  chunks = new Map<string, Chunk>();
  solids: Solid[] = [];
  smoke: [number, number, number][] = [];
  mills: [number, number, number][] = [];
  trees = 0;
  at(x: number, z: number): Chunk {
    const k = Math.floor(x / 160) + "," + Math.floor(z / 160);
    let c = this.chunks.get(k);
    if (!c) this.chunks.set(k, (c = { boxes: [], wins: [] }));
    return c;
  }
  b(x: number, y: number, z: number, w: number, h: number, d: number, c: number, g?: number) {
    this.at(x, z).boxes.push(g ? [x, y, z, w, h, d, c, g] : [x, y, z, w, h, d, c]);
  }
  solid(x: number, z: number, w: number, d: number) {
    this.solids.push({ x0: x - w / 2, x1: x + w / 2, z0: z - d / 2, z1: z + d / 2 });
  }
  /** окна на всех четырёх сторонах коробки */
  windows(x: number, y: number, z: number, w: number, d: number, floors: number, fh: number, color = GLASS, lit = 0.4, ww = 1.15, wh = 1.45, step = 2.6) {
    const c = this.at(x, z);
    for (let f = 0; f < floors; f++) {
      const yy = y + f * fh + fh * 0.3;
      const nx = Math.floor((w - 1) / step), nz = Math.floor((d - 1) / step);
      for (const s of [1, -1] as const) {
        if (nx > 0) c.wins.push({ x, y: yy, z: z + (s * d) / 2, axis: "z", dir: s, len: nx * step, n: nx, w: ww, h: wh, color, lit });
        if (nz > 0) c.wins.push({ x: x + (s * w) / 2, y: yy, z, axis: "x", dir: s, len: nz * step, n: nz, w: ww, h: wh, color, lit });
      }
    }
  }
  tree(x: number, z: number, s: number, r: Rng, y = 0, kind = r() < 0.5 ? 0 : 1) {
    this.trees++;
    const g = pick(r, [0x4f7a3f, 0x5f8a45, 0x446f45, 0x73964a, 0x3f6a4a]);
    if (kind === 1) {
      // ель
      this.b(x, y, z, 0.4 * s, 1.4 * s, 0.4 * s, 0x6b4a33);
      for (let i = 0; i < 4; i++) { const w = (3 - i * 0.72) * s; this.b(x, y + (1.1 + i * 1.15) * s, z, w, 1.2 * s, w, shade(0x3b6248, 0.9 + i * 0.09)); }
    } else if (kind === 2) {
      // берёза
      this.b(x, y, z, 0.3 * s, 3.4 * s, 0.3 * s, 0xe6e2d6);
      this.b(x, y + 1.2 * s, z, 0.33 * s, 0.2 * s, 0.33 * s, DARK);
      this.b(x, y + 2.7 * s, z, 1.9 * s, 2.4 * s, 1.9 * s, 0x8fae52);
      this.b(x + 0.3 * s, y + 4.9 * s, z - 0.2 * s, 1.2 * s, 1 * s, 1.2 * s, 0x9dbb5e);
    } else {
      this.b(x, y, z, 0.5 * s, 2 * s, 0.5 * s, 0x6f4e36);
      this.b(x, y + 1.7 * s, z, 3 * s, 1.7 * s, 3 * s, g);
      this.b(x + 0.3 * s, y + 3.2 * s, z - 0.2 * s, 2.1 * s, 1.2 * s, 2.2 * s, shade(g, 1.1));
      this.b(x - 1.2 * s, y + 2.4 * s, z + 0.9 * s, 1.3 * s, 1.2 * s, 1.3 * s, shade(g, 0.92));
    }
  }
  lamp(x: number, z: number, dx: number, dz: number) {
    this.b(x, 0.15, z, 0.36, 0.5, 0.36, DARK);
    this.b(x, 0.6, z, 0.16, 5.4, 0.16, 0x4d5558);
    this.b(x + dx * 0.9, 5.95, z + dz * 0.9, 0.14 + Math.abs(dx) * 1.9, 0.12, 0.14 + Math.abs(dz) * 1.9, 0x4d5558);
    this.b(x + dx * 1.7, 5.8, z + dz * 1.7, 0.6, 0.15, 0.6, 0xffe3a6, 1);
  }
  container(x: number, y: number, z: number, along: "x" | "z", c: number) {
    const [w, d] = along === "x" ? [6, 2.4] : [2.4, 6];
    this.b(x, y, z, w, 2.5, d, c);
    for (let i = 0; i < 6; i++) {
      const o = -2.5 + i;
      if (along === "x") this.b(x + o, y + 0.2, z, 0.35, 2.1, d + 0.1, shade(c, 0.85));
      else this.b(x, y + 0.2, z + o, w + 0.1, 2.1, 0.35, shade(c, 0.85));
    }
  }
}

const WALLS = [
  [0xb5573c, 0xc77a52, 0xd8bd94, 0x5a8285, 0xe3d8c2, 0x8f4436, 0xcfa56a],
  [0xa59c8d, 0x8f9698, 0xc0a878, 0x75837f, 0xb0694a, 0xcbc4b2, 0x6a7378],
  [0xe8dcc0, 0xd6bd90, 0xbccaa6, 0xdfae88, 0xf0ead8, 0xc98f66, 0xa9bcbb],
  [0x9db08a, 0x7d9a72, 0xc4b294, 0x5f7d6b, 0xdccdb2, 0x8a6a4a, 0xb8c4bb],
  [0xb08a6a, 0x96806a, 0xcbb79a, 0x6f7d82, 0xd8c8ae, 0x7a5a44, 0xa89478],
];
const ROOFS = [[0x6b4a40, 0x565b5e, 0x7d8a86], [0x55595b, 0x6d665c, 0x4a4f53], [0xa8482f, 0x4f7a5b, 0x7d4a35, 0x3f6f86], [0x4a6b4a, 0x5b4a40, 0x6b7d72, 0x3f5a4a], [0x6b5a44, 0x565b5e, 0x7d6a52, 0x4f5a63]];

function rooftop(B: Builder, r: Rng, x: number, y: number, z: number, w: number, d: number) {
  const n = 1 + Math.floor(r() * 3);
  for (let i = 0; i < n; i++) {
    const px = x + (r() - 0.5) * (w - 3), pz = z + (r() - 0.5) * (d - 3), t = r();
    if (t < 0.4) { B.b(px, y, pz, 1.5, 0.9, 1.2, 0xc6c9c6); B.b(px, y + 0.9, pz, 0.9, 0.12, 0.9, DARK); }
    else if (t < 0.6) {
      for (const a of [-1, 1]) for (const b of [-1, 1]) B.b(px + a * 0.7, y, pz + b * 0.7, 0.14, 1.6, 0.14, DARK);
      B.b(px, y + 1.6, pz, 2, 1.8, 2, 0x9b6d45); B.b(px, y + 3.4, pz, 1.4, 0.4, 1.4, 0x6b4a33);
    } else if (t < 0.8) { B.b(px, y, pz, 0.12, 4, 0.12, STEEL); B.b(px, y + 3, pz, 1.4, 0.08, 0.08, STEEL); B.b(px, y + 3.6, pz, 0.9, 0.08, 0.08, STEEL); B.b(px, y + 4, pz, 0.16, 0.16, 0.16, 0xd8452e, 1); }
    else { B.b(px, y, pz, 2.4, 2.1, 2, CONC); B.b(px, y, pz + 1.02, 0.8, 1.7, 0.06, DARK); }
  }
}

/** Городское здание; front - сторона с входом */
function building(B: Builder, r: Rng, city: number, x: number, z: number, w: number, d: number, floors: number, front: P2) {
  const wall = pick(r, WALLS[city]), roof = pick(r, ROOFS[city]), fh = 3.1, trim = shade(wall, r() < 0.5 ? 1.18 : 0.76);
  const y0 = 0.16;
  B.solid(x, z, w, d);
  const shop = r() < 0.55 && floors > 1;
  const gf = shop ? 3.9 : fh;
  B.b(x, y0, z, w + 0.3, 0.5, d + 0.3, shade(wall, 0.55));
  const tower = floors > 7;
  const pod = tower ? 2 + Math.floor(r() * 2) : floors;
  const ph = gf + (pod - 1) * fh;
  B.b(x, y0, z, w, ph, d, wall);
  if (shop) {
    B.b(x, y0 + 0.45, z, w + 0.12, 2.5, d + 0.12, 0x3b5560, 0.25);
    const nx = Math.max(2, Math.floor(w / 3)), nz = Math.max(2, Math.floor(d / 3));
    for (let i = 0; i <= nx; i++) B.b(x - w / 2 + (i * w) / nx, y0, z, 0.4, 3, d + 0.26, trim);
    for (let i = 0; i <= nz; i++) B.b(x, y0, z - d / 2 + (i * d) / nz, w + 0.26, 3, 0.4, trim);
    B.b(x, y0 + 3, z, w + 0.4, 0.5, d + 0.4, trim);
    const sc = pick(r, SIGN_COLORS), px = x + (front[0] * w) / 2, pz = z + (front[1] * d) / 2;
    const sw = Math.min(6, (front[0] ? d : w) * 0.6);
    B.b(px + front[0] * 0.25, y0 + 3.05, pz + front[1] * 0.25, front[0] ? 0.25 : sw, 0.75, front[1] ? 0.25 : sw, sc, 0.5);
    // полосатый навес
    const st = Math.floor(sw / 0.8);
    for (let i = 0; i < st; i++) {
      const o = -sw / 2 + 0.4 + i * 0.8;
      B.b(px + front[0] * 0.75 + (front[0] ? 0 : o), y0 + 2.6, pz + front[1] * 0.75 + (front[1] ? 0 : o), front[0] ? 1.1 : 0.8, 0.16, front[1] ? 1.1 : 0.8, i % 2 ? sc : 0xf1ece0);
    }
  } else {
    const px = x + (front[0] * w) / 2, pz = z + (front[1] * d) / 2;
    B.b(px + front[0] * 0.1, y0 + 0.2, pz + front[1] * 0.1, front[0] ? 0.3 : 1.5, 2.3, front[1] ? 0.3 : 1.5, shade(roof, 0.8));
    B.b(px + front[0] * 0.6, y0 + 2.6, pz + front[1] * 0.6, front[0] ? 1.3 : 2.2, 0.16, front[1] ? 1.3 : 2.2, trim);
    B.b(px + front[0] * 0.5, y0, pz + front[1] * 0.5, front[0] ? 1.1 : 2, 0.22, front[1] ? 1.1 : 2, CONC);
    B.windows(x, y0, z, w, d, 1, fh);
  }
  if (pod > 1) B.windows(x, y0 + gf, z, w, d, pod - 1, fh, GLASS, 0.45);
  for (let f = 1; f < pod; f += 2) B.b(x, y0 + gf + (f - 1) * fh - 0.08, z, w + 0.16, 0.2, d + 0.16, trim);
  // балконы
  if (floors > 2 && r() < 0.6) {
    const side = front, cols = 1 + Math.floor(r() * 2);
    for (let f = 1; f < pod; f++) for (let k = 0; k < cols; k++) {
      const o = (k - (cols - 1) / 2) * 5.2, px = x + side[0] * (w / 2 + 0.6) + (side[0] ? 0 : o), pz = z + side[1] * (d / 2 + 0.6) + (side[1] ? 0 : o);
      const yy = y0 + gf + (f - 1) * fh;
      B.b(px, yy + 0.1, pz, side[0] ? 1.2 : 2.6, 0.16, side[1] ? 1.2 : 2.6, CONC);
      B.b(px + side[0] * 0.52, yy + 0.26, pz + side[1] * 0.52, side[0] ? 0.12 : 2.6, 0.85, side[1] ? 0.12 : 2.6, trim);
    }
  }
  let top = y0 + ph, tw = w, td = d;
  if (tower) {
    B.b(x, top, z, w + 0.3, 0.6, d + 0.3, trim);
    tw = w * 0.72; td = d * 0.72;
    const tf = floors - pod, th = tf * fh, glass = r() < 0.5;
    const col = glass ? 0x5f7f8a : shade(wall, 1.08);
    B.b(x, top, z, tw, th, td, col);
    B.windows(x, top, z, tw, td, tf, fh, glass ? 0x86a9b3 : GLASS, 0.5, glass ? 1.9 : 1.15, glass ? 2.2 : 1.5, glass ? 2.2 : 2.6);
    for (const a of [-1, 1]) for (const b of [-1, 1]) B.b(x + (a * tw) / 2, top, z + (b * td) / 2, 0.6, th, 0.6, trim);
    top += th;
  }
  if (city === 2 && floors <= 3) {
    // ступенчатая двускатная крыша
    const alongX = tw > td, span = alongX ? td : tw, steps = Math.ceil(span / 2 / 0.95);
    for (let i = 0; i < steps; i++) {
      const s = span + 0.9 - i * 1.9;
      if (s <= 0) break;
      B.b(x, top + i * 0.72, z, alongX ? tw + 0.7 : s, 0.74, alongX ? s : td + 0.7, i % 2 ? roof : shade(roof, 1.07));
    }
    B.b(x + tw * 0.25, top, z + td * 0.2, 0.9, steps * 0.72 + 1.1, 0.9, 0x9a5540);
    if (r() < 0.35) B.smoke.push([x + tw * 0.25, top + steps * 0.72 + 1.2, z + td * 0.2]);
  } else {
    B.b(x, top, z, tw + 0.5, 0.35, td + 0.5, trim);
    B.b(x, top + 0.35, z, tw - 0.2, 0.06, td - 0.2, roof);
    for (const s of [-1, 1]) { B.b(x + (s * tw) / 2, top + 0.3, z, 0.3, 0.7, td + 0.3, wall); B.b(x, top + 0.3, z + (s * td) / 2, tw, 0.7, 0.3, wall); }
    rooftop(B, r, x, top + 0.4, z, tw, td);
  }
}

function fence(B: Builder, x: number, z: number, w: number, d: number, c: number, gate = 16) {
  const seg = (cx: number, cz: number, sw: number, sd: number) => {
    B.b(cx, 0, cz, sw, 0.4, sd, CONC);
    B.b(cx, 0.4, cz, Math.max(0.08, sw - 0.12), 1.3, Math.max(0.08, sd - 0.12), c);
    B.solid(cx, cz, sw, sd);
  };
  seg(x, z - d / 2, w, 0.24);
  seg(x - w / 2, z, 0.24, d);
  seg(x + w / 2, z, 0.24, d);
  const s = (w - gate) / 2;
  seg(x - gate / 2 - s / 2, z + d / 2, s, 0.24);
  seg(x + gate / 2 + s / 2, z + d / 2, s, 0.24);
  for (const k of [-1, 1]) { B.b(x + (k * gate) / 2, 0, z + d / 2, 0.7, 2.6, 0.7, 0xe5a823); B.b(x + (k * gate) / 2, 2.6, z + d / 2, 0.5, 0.3, 0.5, 0xffe3a6, 1); }
}

function hall(B: Builder, x: number, z: number, w: number, d: number, h: number, wall: number, roof: number, doors = 3) {
  B.solid(x, z, w, d);
  B.b(x, 0, z, w + 0.2, 0.8, d + 0.2, shade(wall, 0.55));
  B.b(x, 0, z, w, h, d, wall);
  for (let i = 0; i <= Math.floor(w / 2.2); i++) B.b(x - w / 2 + 0.1 + i * ((w - 0.2) / Math.floor(w / 2.2)), 0.5, z, 0.22, h - 0.5, d + 0.18, shade(wall, 0.88));
  B.b(x, h, z, w + 0.6, 0.4, d + 0.6, shade(roof, 0.8));
  const n = Math.max(2, Math.round(w / 6));
  for (let i = 0; i < n; i++) { const cx = x - w / 2 + ((i + 0.5) * w) / n; B.b(cx, h + 0.4, z, w / n - 0.3, 0.8, d - 0.4, roof); B.b(cx - w / n / 4, h + 1.2, z, w / n / 2, 0.8, d - 0.6, shade(roof, 1.1)); B.b(cx + w / n / 4, h + 1.2, z, 0.2, 0.7, d - 1, 0x9fc0c8, 0.5); }
  for (let i = 0; i < doors; i++) {
    const cx = x - w / 2 + ((i + 0.5) * w) / doors, dw = Math.min(4, w / doors - 0.8);
    B.b(cx, 0, z + d / 2 + 0.06, dw + 0.5, 4, 0.2, DARK);
    B.b(cx, 0, z + d / 2 + 0.12, dw, 3.7, 0.2, 0xcfcabc);
    for (let k = 1; k < 5; k++) B.b(cx, k * 0.74, z + d / 2 + 0.2, dw, 0.08, 0.1, 0x9b978b);
    B.b(cx, 4.3, z + d / 2 + 0.3, 0.6, 0.2, 0.5, 0xffe3a6, 1);
  }
  B.windows(x, h - 2.2, z, w, d, 1, 2, GLASS, 0.6, 1.6, 0.9, 2.4);
}

function silo(B: Builder, x: number, z: number, s: number, h: number, c: number, cap = shade(c, 0.8)) {
  B.solid(x, z, s, s);
  B.b(x, 0, z, s * 0.62, h, s, c); B.b(x, 0, z, s, h, s * 0.62, c); B.b(x, 0, z, s * 0.86, h, s * 0.86, shade(c, 0.96));
  for (let y = 2; y < h; y += 2.4) B.b(x, y, z, s * 0.9, 0.16, s * 0.9, shade(c, 0.74));
  B.b(x, h, z, s * 0.8, 0.6, s * 0.8, cap); B.b(x, h + 0.6, z, s * 0.45, 0.6, s * 0.45, cap);
  B.b(x + s * 0.47, 0, z + s * 0.2, 0.12, h + 1, 0.5, STEEL);
}
function chimney(B: Builder, x: number, z: number, h: number, c = 0xa55a43) {
  B.solid(x, z, 2.6, 2.6);
  for (let i = 0; i < 4; i++) B.b(x, (h / 4) * i, z, 2.8 - i * 0.35, h / 4, 2.8 - i * 0.35, i === 3 ? 0xe9e4d8 : i % 2 ? c : shade(c, 0.9));
  B.b(x, h, z, 2.1, 0.4, 2.1, DARK);
  B.smoke.push([x, h + 0.8, z]);
}

function site(B: Builder, s: Site, r: Rng) {
  const [x, z] = blockCenter(s.city, s.i, s.j);
  const yard = s.kind === "saw" || s.kind === "grain" ? 0x8f7f62 : 0x6a6b69;
  B.b(x, 0, z, 51, 0.07, 51, yard);
  B.b(x, 0, z + 28.5, 12, 0.071, 6.2, ASPH);
  fence(B, x, z, 50, 50, { port: 0x2f7fb8, fish: 0x4f9aa0, yard: 0xb5573c, oil: 0xd9d2c0, steel: 0x7a5a48, coal: 0x5c6468, auto: 0x31506e, chem: 0x6d8f4e, grain: 0xa57a4c, milk: 0x5f9ac0, saw: 0x7a5232, market: 0xc77a52 }[s.kind]!);
  // разметка площадки погрузки
  for (const k of [-1, 1]) { B.b(x + k * 6, 0.07, z + 14, 0.25, 0.02, 12, 0xe5a823); B.b(x, 0.07, z + 14 + k * 6, 12, 0.02, 0.25, 0xe5a823); }
  const crates = (cx: number, cz: number, n: number) => { for (let i = 0; i < n; i++) { const q = 1 + r() * 0.5; B.b(cx + (i % 3) * 1.8, Math.floor(i / 6) * 1.3 + 0.07, cz + Math.floor((i % 6) / 3) * 1.8, q, 1.2, q, pick(r, [0xb98a50, 0xc79a5f, 0x8a6238])); } };
  switch (s.kind) {
    case "port": {
      const cc = [0x2f6f8f, 0xb5482e, 0x3e7a57, 0xd8a13a, 0x7d858a, 0x8a3b3b];
      for (let i = 0; i < 6; i++) for (let k = 0; k < 4; k++) { const h = 1 + Math.floor(r() * 4); for (let y = 0; y < h; y++) B.container(x - 19 + i * 7, 0.07 + y * 2.55, z - 20 + k * 4.2, "x", pick(r, cc)); }
      B.solid(x - 1.5, z - 13.5, 42, 16);
      for (const k of [-1, 1]) for (let i = 0; i < 2; i++) for (let y = 0; y < 2 + i; y++) { B.container(x + k * 18, 0.07 + y * 2.55, z + 2 + i * 8, "z", pick(r, cc)); B.solid(x + k * 18, z + 2 + i * 8, 2.6, 6); }
      break;
    }
    case "fish": {
      hall(B, x - 4, z - 13, 36, 16, 6.5, 0x5f9aa0, 0xd9e2e0, 4);
      hall(B, x + 19, z - 8, 9, 22, 5, 0xe3d8c2, 0xb5573c, 1);
      for (let i = 0; i < 3; i++) { B.b(x - 18, 0.07, z + 4 + i * 4, 3, 1, 2.4, 0x3f7f8c); B.b(x - 18, 1.07, z + 4 + i * 4, 2.6, 0.3, 2, 0xdfe9ec); }
      crates(x + 16, z + 9, 9);
      break;
    }
    case "yard": {
      // судно на стапеле
      const hull = [[30, 0xa33b2e, 3, 2], [32, 0xa33b2e, 5, 3.4], [34, 0x31444f, 7, 5], [35, 0x31444f, 8, 6.4]];
      hull.forEach(([l, c, w], i) => B.b(x - 1, 1.6 + i * 1.6, z - 12, l, 1.62, w, c));
      B.b(x - 1, 8, z - 12, 33, 0.3, 7, 0xa57a4c); B.b(x - 12, 8.3, z - 12, 7, 5, 6, 0xeceae2); B.windows(x - 12, 9.4, z - 12, 7, 6, 1, 3); B.b(x - 13, 13.3, z - 12, 2, 2.4, 2, 0xd8452e);
      for (let i = 0; i < 7; i++) for (const k of [-1, 1]) B.b(x - 15 + i * 5, 0, z - 12 + k * 4.6, 0.35, 9.5, 0.35, 0xd8a13a);
      for (const k of [-1, 1]) { B.b(x - 1, 4.5, z - 12 + k * 4.6, 32, 0.2, 0.8, 0xa57a4c); B.b(x - 1, 8.6, z - 12 + k * 4.6, 32, 0.2, 0.8, 0xa57a4c); }
      B.solid(x - 1, z - 12, 36, 10);
      hall(B, x + 19, z + 4, 8, 18, 5, 0x8f9698, 0x55595b, 1);
      for (let i = 0; i < 5; i++) B.b(x - 19, 0.07 + i * 0.35, z + 8, 4.5 - i * 0.4, 0.3, 12, i % 2 ? STEEL : 0x757f83);
      B.solid(x - 19, z + 8, 4.5, 12);
      break;
    }
    case "oil": {
      for (const [a, b, q] of [[-15, -14, 11], [0, -15, 11], [15, -14, 11], [-18, 4, 7], [18, 4, 7]]) { silo(B, x + a, z + b, q, q === 11 ? 9 : 6, 0xe6e4da, 0xc9c6ba); B.b(x + a, 4, z + b, q * 0.92, 1.2, q * 0.92, 0xd8452e); }
      // магистрали: стояки от крыш цистерн -> верхние трубы -> насосная -> наливная стойка у площадки погрузки
      B.b(x, 11, z - 14.5, 34, 0.35, 0.35, STEEL);
      for (const a of [-15, 0, 15]) B.b(x + a, 9.2, z - 14.5, 0.35, 1.9, 0.35, 0xe5a823);
      for (const a of [-7.5, 7.5]) B.b(x + a, 0, z - 14.5, 0.35, 11, 0.35, STEEL);
      B.b(x + 17, 4.6, z - 14.5, 0.4, 6.6, 0.4, STEEL);
      B.b(x + 17, 4.6, z - 12.5, 0.35, 0.35, 4.4, 0x3f9160);
      B.b(x, 8, z + 4, 38, 0.35, 0.35, STEEL);
      for (const a of [-18, 18]) B.b(x + a, 6.2, z + 4, 0.35, 2, 0.35, 0x3f9160);
      for (const a of [-9, 9]) B.b(x + a, 0, z + 4, 0.35, 8, 0.35, STEEL);
      B.b(x + 17, 4.6, z + 4, 0.4, 3.6, 0.35, STEEL);
      B.b(x + 17, 4.6, z - 2.5, 0.35, 0.35, 13, 0xe5a823);
      for (const a of [-12, -3, 6]) B.b(x + a, 0, z - 2.5, 0.35, 4.6, 0.35, STEEL);
      B.b(x + 17, 0, z - 11, 5, 5, 4, 0x8f9698); B.solid(x + 17, z - 11, 5, 4);
      B.b(x + 17, 5, z - 11, 5.4, 0.35, 4.4, 0x55595b);
      B.b(x - 10.5, 0.3, z + 4, 0.35, 7.8, 0.35, STEEL);
      B.b(x - 10.5, 0.14, z + 7.5, 0.3, 0.28, 7.5, STEEL);
      B.b(x - 10.5, 0, z + 11, 0.4, 4.6, 0.4, 0xd8452e);
      B.b(x - 8.5, 4.6, z + 11, 4.4, 0.35, 0.35, 0xd8452e);
      B.b(x - 6.5, 3.5, z + 11, 0.3, 1.2, 0.3, STEEL);
      B.b(x - 9, 0.07, z + 11, 7, 0.14, 5, CONC);
      break;
    }
    case "steel": {
      hall(B, x - 6, z - 14, 34, 18, 11, 0x7d6a5c, 0x4a4f53, 3);
      B.b(x + 17, 0, z - 13, 9, 17, 9, 0x5a4c44); B.solid(x + 17, z - 13, 9, 9);
      B.b(x + 17, 17, z - 13, 6, 5, 6, 0x6d5a4e); B.b(x + 17, 3, z - 8.4, 4, 3, 0.4, 0xff9a3a, 1); B.b(x + 17, 9, z - 13, 9.3, 0.8, 9.3, 0xe5a823);
      B.b(x + 14.5, 4.8, z - 8.4, 5, 0.35, 0.35, STEEL);
      B.b(x + 12, 4.8, z - 6.3, 0.35, 0.35, 4.6, STEEL);
      B.b(x - 3.5, 4.8, z - 4.2, 31, 0.35, 0.35, STEEL);
      for (const a of [-10, 0]) B.b(x + a, 0, z - 4.2, 0.35, 4.8, 0.35, STEEL);
      B.b(x - 19, 0, z - 4.2, 3, 1.4, 3, 0x5a4c44); B.solid(x - 19, z - 4.2, 3, 3);
      B.b(x - 19, 1.4, z - 4.2, 0.4, 3.5, 0.4, STEEL);
      B.b(x - 1.5, 21, z - 13, 37, 0.4, 0.4, 0x8c4a35);
      B.b(x - 20, 21, z - 16.5, 0.4, 0.4, 7, 0x8c4a35);
      B.b(x - 2, 10, z - 13, 0.4, 11, 0.4, STEEL);
      for (let i = 0; i < 5; i++) B.b(x + 9, 11 + i * 1.6, z - 13 + 0, 8 - i, 0.6, 1.2, 0x8c4a35);
      chimney(B, x - 20, z - 20, 26); chimney(B, x - 14, z - 21, 22);
      for (let i = 0; i < 4; i++) for (let k = 0; k < 3; k++) B.b(x - 19 + i * 1.6, 0.07 + k * 0.6, z + 8, 1.2, 0.5, 12, k % 2 ? 0x8f989c : 0xa9b1b3);
      B.solid(x - 16.6, z + 8, 6.5, 12);
      for (let i = 0; i < 6; i++) B.b(x + 18, 0.07 + (i % 2) * 1.6, z + 3 + i * 2.2, 3, 1.5, 1.8, 0x9b9d9a);
      B.solid(x + 18, z + 8.5, 3.4, 13);
      break;
    }
    case "coal": {
      const pile = (cx: number, cz: number, q: number, c: number) => { B.solid(cx, cz, q, q); for (let i = 0; i < 6; i++) { const w = q * (1 - i * 0.15); B.b(cx + (r() - 0.5) * 0.8, i * 1.1, cz + (r() - 0.5) * 0.8, w, 1.15, w, shade(c, 0.9 + r() * 0.35)); } };
      pile(x - 15, z - 14, 15, 0x33363a); pile(x + 2, z - 16, 13, 0x3b3e42); pile(x + 17, z + 2, 10, 0x8f8a80); pile(x - 18, z + 6, 9, 0x2e3034);
      for (let i = 0; i < 12; i++) B.b(x + 20 - i * 1.7, 3 + i * 0.85, z - 17, 1.9, 0.5, 2, i % 2 ? 0xe5a823 : 0xc88f22);
      for (const k of [0, 6, 11]) B.b(x + 20 - k * 1.7, 0, z - 17, 0.5, 3 + k * 0.85, 0.5, STEEL);
      B.b(x + 20, 0, z - 17, 5, 4.4, 5, 0x7a5a48); B.solid(x + 20, z - 17, 5, 5);
      break;
    }
    case "auto": {
      hall(B, x, z - 14, 44, 17, 7.5, 0xe6e6e0, 0x31506e, 5);
      B.b(x, 5.2, z - 5.3, 14, 1.3, 0.3, 0x2f7fb8, 0.6);
      for (const k of [-1, 1]) for (let i = 0; i < 4; i++) for (let q = 0; q < 2; q++) {
        const cx = x + k * (11.5 + q * 6), cz = z + 4 + i * 4.4, c = pick(r, [0xb8322c, 0x2f6ea3, 0xe9e4d8, 0x3a4046, 0xd8a13a, 0x4d7d5f]);
        B.b(cx, 0.3, cz, 4.2, 0.65, 1.8, c); B.b(cx - 0.2, 0.95, cz, 2.2, 0.55, 1.6, GLASS); B.b(cx - 0.2, 1.5, cz, 1.9, 0.08, 1.5, c);
        for (const a of [-1.3, 1.3]) B.b(cx + a, 0.07, cz, 0.6, 0.55, 1.9, DARK);
      }
      for (const k of [-1, 1]) B.solid(x + k * 14.5, z + 10.5, 11, 16);
      break;
    }
    case "chem": {
      for (let i = 0; i < 4; i++) { silo(B, x - 19 + i * 7.5, z - 17, 5.6, 9 + (i % 2) * 5, [0xd9ddd6, 0x9fb58a][i % 2]); B.b(x - 15.2 + i * 7.5, 6.5, z - 17, 3, 0.4, 0.4, 0xe5a823); }
      hall(B, x + 16, z - 12, 14, 22, 7, 0xb9c2a8, 0x6d8f4e, 2);
      // верхняя магистраль: стояки от крыш силосов -> труба на восток -> опуск в крышу цеха
      B.b(x - 7.75, 15.5, z - 17, 22.5, 0.35, 0.35, STEEL);
      [-19, -11.5, -4, 3.5].forEach((a, i) => { const top = 8.6 + (i % 2) * 5; B.b(x + a, top, z - 17, 0.35, 15.9 - top, 0.35, 0xe5a823); });
      B.b(x + 9.75, 15.5, z - 17, 12.5, 0.35, 0.35, STEEL);
      B.b(x + 16, 7.2, z - 17, 0.4, 8.4, 0.4, STEEL);
      // нижний коллектор: от оснований силосов к насосному блоку и стене цеха, опоры до грунта
      for (let i = 0; i < 3; i++) B.b(x - 5, 2.4 + i * 0.55, z - 13.5, 28, 0.32, 0.32, [0xd8452e, 0x3f9160, 0xe5a823][i]);
      for (const a of [-19, -11.5, -4, 3.5]) {
        B.b(x + a, 0.3, z - 15.2, 0.3, 0.3, 3.6, STEEL);
        B.b(x + a, 0, z - 13.5, 0.35, 2.4, 0.35, STEEL);
      }
      B.b(x - 21, 0, z - 13.5, 5, 0.7, 2.4, 0x6d8f4e); B.solid(x - 21, z - 13.5, 5, 2.4);
      // грунтовая труба коллектора на юг к наливной стойке у площадки погрузки
      B.b(x - 16, 0.14, z - 1.25, 0.3, 0.28, 24.5, STEEL);
      B.b(x - 16, 0, z + 11, 0.4, 4.6, 0.4, 0x3f9160);
      B.b(x - 14, 4.6, z + 11, 4.4, 0.35, 0.35, 0x3f9160);
      B.b(x - 12, 3.5, z + 11, 0.3, 1.2, 0.3, STEEL);
      B.b(x - 14.5, 0.07, z + 11, 7, 0.14, 5, CONC);
      chimney(B, x + 4, z - 20, 20, 0x8f9698);
      crates(x - 20, z + 6, 8);
      break;
    }
    case "grain": {
      for (let i = 0; i < 5; i++) for (let k = 0; k < 2; k++) silo(B, x - 18 + i * 7, z - 20 + k * 7, 6.6, 18, k ? 0xe0d6be : 0xd2c7ac);
      B.b(x - 4, 19, z - 16.5, 38, 4, 5, 0xc9bfa6); B.windows(x - 4, 19.6, z - 16.5, 38, 5, 1, 3);
      for (const px of [-21, 13]) B.b(x + px, 0, z - 16.5, 1, 19.1, 1, 0xb8a888);
      B.b(x + 19, 0, z - 16, 9, 28, 10, 0xd9ceb4); B.solid(x + 19, z - 16, 9, 10); B.windows(x + 19, 2, z - 16, 9, 10, 8, 3.1); B.b(x + 19, 28, z - 16, 10, 0.7, 11, 0xa8482f);
      for (let i = 0; i < 3; i++) B.b(x - 18, i * 0.9, z + 7, 7 - i * 2, 0.95, 8 - i * 2, shade(0xd8b04a, 1 + i * 0.07));
      B.solid(x - 18, z + 7, 7, 8);
      break;
    }
    case "milk": {
      hall(B, x - 5, z - 13, 34, 17, 7, 0xf0ede2, 0x5f9ac0, 4);
      for (let i = 0; i < 3; i++) silo(B, x + 19, z - 18 + i * 7, 5, 11, 0xf1f1ec, 0x5f9ac0);
      B.b(x + 12.3, 6, z - 13, 0.6, 3.5, 2, 0x5f9ac0);
      B.b(x + 15.5, 9.5, z - 13, 7, 0.35, 0.35, STEEL);
      B.b(x - 5, 9.2, z - 13, 3.4, 4.6, 3.4, 0xffffff); B.b(x - 5, 13.8, z - 13, 2, 1.2, 2, 0xffffff); B.b(x - 5, 10.5, z - 13, 3.5, 1.6, 3.5, 0x2f7fb8);
      crates(x - 21, z + 5, 9);
      break;
    }
    case "saw": {
      hall(B, x + 8, z - 14, 26, 15, 6, 0xa57a4c, 0x4f7a5b, 3);
      const logs = (cx: number, cz: number) => { B.solid(cx, cz, 5, 11); for (let k = 0; k < 4; k++) for (let i = 0; i < 5 - k; i++) { const px = cx - 2 + k * 0.5 + i; B.b(px, 0.07 + k * 0.9, cz, 0.92, 0.88, 10 + r(), pick(r, [0x8b5f3a, 0x7a5232, 0x9b6d45])); B.b(px, 0.27 + k * 0.9, cz, 0.55, 0.5, 11.2, 0xd9b27c); } };
      logs(x - 18, z - 16); logs(x - 11, z - 16); logs(x - 18, z + 2);
      for (let i = 0; i < 4; i++) for (let k = 0; k < 5; k++) B.b(x + 16 + (i % 2) * 3.4, 0.07 + k * 0.5, z + 4 + Math.floor(i / 2) * 6, 2.8, 0.42, 5, k % 2 ? 0xd9b27c : 0xc79a5f);
      B.solid(x + 17.7, z + 7, 7, 12);
      break;
    }
    case "market": {
      hall(B, x, z - 15, 44, 14, 6.5, 0xd6bd90, 0xa8482f, 6);
      for (const k of [-1, 1]) for (let i = 0; i < 4; i++) {
        const cx = x + k * 18, cz = z - 3 + i * 5.4, c = pick(r, SIGN_COLORS);
        for (const a of [-1, 1]) for (const b of [-1, 1]) B.b(cx + a * 2, 0, cz + b * 1.6, 0.16, 2.5, 0.16, 0xe9e4d8);
        for (let q = 0; q < 6; q++) B.b(cx - 2.1 + q * 0.84, 2.5, cz, 0.84, 0.2, 4, q % 2 ? c : 0xf1ece0);
        for (let q = 0; q < 4; q++) B.b(cx - 1.5 + q, 0.07, cz, 0.85, 0.9, 1.6, pick(r, [0xb98a50, 0xc9483b, 0x6d8f4e, 0xe5a823]));
        B.solid(cx, cz, 4.4, 3.6);
      }
      break;
    }
  }
}

function station(B: Builder, c: number, i: number, j: number) {
  const [x, z] = blockCenter(c, i, j);
  B.b(x, 0, z, 51, 0.07, 51, 0x767774);
  B.b(x, 0, z + 28.5, 14, 0.071, 6.2, ASPH);
  hall(B, x, z - 14, 26, 11, 4.6, 0xeceae2, 0x2f7fb8, 1);
  B.b(x, 5.2, z + 6, 26, 0.8, 15, 0xf1ece0); B.b(x, 5.4, z + 6, 26.4, 0.4, 15.4, 0xd8452e); B.b(x, 5.14, z + 6, 20, 0.08, 9, 0xfff0c8, 1);
  for (const k of [-1, 1]) for (const q of [-1, 1]) {
    const px = x + k * 8, pz = z + 6 + q * 4.5;
    B.b(px, 0, pz, 1.6, 0.25, 3, CONC); B.b(px, 0.25, pz, 0.8, 1.9, 1.1, 0xd8452e); B.b(px, 1.3, pz, 0.9, 0.5, 0.8, DARK); B.b(px, 0, pz, 0.35, 5.3, 0.35, 0xd9d9d4); B.solid(px, pz, 1.6, 3);
  }
  B.b(x + 21, 0, z + 21, 0.5, 9, 0.5, STEEL); B.b(x + 21, 6, z + 21, 3.4, 4, 0.5, 0xd8452e, 0.5); B.b(x + 21, 6.5, z + 21.02, 2.6, 1.2, 0.52, 0xf6f3e8, 0.8);
  const r = rng(c + 90);
  for (let k = 0; k < 6; k++) B.tree(x - 21 + k * 2.4 * (k % 2 ? 1 : 1.6), z - 22, 0.8 + r() * 0.3, r);
}

function park(B: Builder, c: number) {
  const [x, z] = blockCenter(c, ...PARK_BLOCK), r = rng(c * 31 + 7);
  B.b(x, 0, z, 51, 0.16, 51, WALK); B.b(x, 0.16, z, 46, 0.1, 46, 0x7f9f57);
  B.b(x, 0.26, z, 5, 0.05, 46, 0xcbb98f); B.b(x, 0.265, z, 46, 0.05, 5, 0xcbb98f); B.b(x, 0.26, z, 15, 0.1, 15, 0xd4c8a8);
  if (c === 0) { // маяк-памятник
    for (let i = 0; i < 6; i++) { const w = 4.4 - i * 0.4; B.b(x, 0.3 + i * 3, z, w, 3, w, i % 2 ? 0xd8452e : 0xf1ece0); }
    B.b(x, 18.3, z, 3.6, 0.4, 3.6, DARK); B.b(x, 18.7, z, 1.8, 1.8, 1.8, 0xffe3a6, 1); B.b(x, 20.5, z, 2.6, 0.7, 2.6, 0xd8452e); B.solid(x, z, 5, 5);
  } else if (c === 1) { // шестерня
    B.b(x, 0.3, z, 6, 1.4, 6, 0x6a7378); B.b(x, 1.7, z, 3.4, 2, 3.4, 0x8f9698);
    for (let i = 0; i < 16; i++) { const a = (i / 16) * Math.PI * 2; B.b(x + Math.cos(a) * 3.4, 6.9 + Math.sin(a) * 3.4, z, 1.5, 1.5, 1.2, 0xc88f22); if (i % 2) B.b(x + Math.cos(a) * 4.5, 6.9 + Math.sin(a) * 4.5, z, 1, 1, 1, 0xd8a13a); }
    B.solid(x, z, 6, 6);
  } else if (c === 3) { // северная ёлка
    B.b(x, 0.8, z, 1.6, 1.6, 1.6, 0x6a4a2c);
    for (let i = 0; i < 5; i++) { const w = 9 - i * 1.5; B.b(x, 2.2 + i * 2.2, z, w, 2.4, w, i % 2 ? 0x2e6b3a : 0x357a42); }
    B.b(x, 14.4, z, 1.4, 1.4, 1.4, 0xffe3a6, 1);
    B.solid(x, z, 7, 7);
  } else if (c === 4) { // шахтный копёр
    B.b(x, 0.6, z, 5, 1.2, 5, 0x8f9698);
    for (let i = 0; i < 4; i++) B.b(x, 2.4 + i * 2.8, z, 4.4 - i * 0.5, 2.8, 4.4 - i * 0.5, i % 2 ? 0xa33b2e : 0xd8452e);
    B.b(x, 14.2, z, 2.4, 1.6, 2.4, 0x31444f);
    B.solid(x, z, 6, 6);
  } else { // фонтан и часовня с часами
    B.b(x, 0.3, z, 8, 0.7, 8, 0xd9ceb4); B.b(x, 0.6, z, 7, 0.5, 7, 0x7fb4c4); B.b(x, 0.6, z, 1.4, 2.6, 1.4, 0xd9ceb4); B.b(x, 3.2, z, 3, 0.4, 3, 0xd9ceb4); B.b(x, 3.6, z, 0.6, 1.4, 0.6, 0xbfe0ea); B.solid(x, z, 8, 8);
  }
  for (let i = 0; i < 26; i++) {
    const px = x + (r() - 0.5) * 42, pz = z + (r() - 0.5) * 42;
    if (Math.abs(px - x) < 4.5 || Math.abs(pz - z) < 4.5 || Math.hypot(px - x, pz - z) < 11) continue;
    B.tree(px, pz, 0.9 + r() * 0.6, r, 0.2, Math.floor(r() * 3));
  }
  for (const a of [-1, 1]) for (const b of [-1, 1]) {
    B.b(x + a * 9, 0.26, z + b * 3.4, 2.2, 0.45, 0.6, 0xa57a4c); B.b(x + a * 9, 0.7, z + b * 3.7, 2.2, 0.5, 0.12, 0xa57a4c);
    B.lamp(x + a * 9, z + b * 9, 0, 0);
    for (let k = 0; k < 5; k++) B.b(x + a * (12 + k * 1.2), 0.26, z + b * 3.6, 0.8, 0.5, 0.8, pick(r, [0xd8452e, 0xe5a823, 0xf1ece0, 0xb0588a]));
  }
}

function cityBlock(B: Builder, c: number, i: number, j: number) {
  const [x, z] = blockCenter(c, i, j), r = rng(c * 1000 + i * 37 + j * 101 + 11);
  B.b(x, 0, z, 51, 0.16, 51, WALK);
  B.b(x, 0.16, z, 43, 0.05, 43, c === 2 ? 0x86a05c : pick(r, [0x9a968a, 0x7f9a5c, 0x8c8a82]));
  const cd = Math.max(Math.abs(i - 2), Math.abs(j - 2));
  const hmax = [[13, 8, 5], [12, 7, 5], [5, 3, 2], [6, 4, 2], [10, 6, 4]][c][cd];
  const cols = r() < 0.5 ? 2 : 3, rows = cols === 3 ? 2 : r() < 0.5 ? 2 : 3;
  const cw = 43 / cols, cr = 43 / rows;
  for (let a = 0; a < cols; a++) for (let b = 0; b < rows; b++) {
    const px = x - 21.5 + cw * (a + 0.5), pz = z - 21.5 + cr * (b + 0.5);
    const front: P2 = b === 0 ? [0, -1] : b === rows - 1 ? [0, 1] : a === 0 ? [-1, 0] : [1, 0];
    if (r() < 0.1) { // скверик или парковка
      for (let k = 0; k < 4; k++) B.tree(px + (r() - 0.5) * cw * 0.7, pz + (r() - 0.5) * cr * 0.7, 0.8 + r() * 0.5, r, 0.16, Math.floor(r() * 3));
      B.b(px, 0.2, pz, 2.2, 0.45, 0.6, 0xa57a4c);
      continue;
    }
    const fl = Math.max(1, Math.round(hmax * (0.45 + r() * 0.65)));
    const w = Math.min(cw - 2.4, 9 + r() * 9), d = Math.min(cr - 2.4, 9 + r() * 8);
    building(B, r, c, px + front[0] * (cw - w - 1.6) * 0.42, pz + front[1] * (cr - d - 1.6) * 0.42, w, d, fl, front);
  }
  // тротуар: деревья, фонари, мелочи
  for (const s of [-1, 1]) {
    for (let k = -1; k <= 1; k++) {
      if (r() < 0.75) { B.b(x + k * 15 + 4, 0.16, z + s * 23.4, 1.5, 0.06, 1.5, 0x6b5a42); B.tree(x + k * 15 + 4, z + s * 23.4, 0.62 + r() * 0.2, r, 0.16, r() < 0.3 ? 2 : 0); }
      if (r() < 0.75) { B.b(x + s * 23.4, 0.16, z + k * 15 + 4, 1.5, 0.06, 1.5, 0x6b5a42); B.tree(x + s * 23.4, z + k * 15 + 4, 0.62 + r() * 0.2, r, 0.16, r() < 0.3 ? 2 : 0); }
    }
    B.lamp(x - 6, z + s * 24.6, 0, s); B.lamp(x + s * 24.6, z - 6, s, 0);
    const q = r();
    if (q < 0.4) { B.b(x + 11, 0.16, z + s * 23.6, 0.8, 1, 0.8, 0x3f6f5a); B.b(x + 11, 1.16, z + s * 23.6, 0.9, 0.14, 0.9, DARK); }
    else if (q < 0.7) { // остановка
      B.b(x + 11, 0.16, z + s * 22.8, 4.6, 0.1, 1.8, CONC); B.b(x + 11, 2.5, z + s * 22.8, 4.8, 0.16, 2, 0x2f7fb8); B.b(x + 11, 0.3, z + s * 22, 4.4, 2.2, 0.1, 0x9fc0c8);
      for (const k of [-1, 1]) B.b(x + 11 + k * 2.2, 0.16, z + s * 22.8, 0.12, 2.4, 0.12, DARK); B.b(x + 11, 0.5, z + s * 22.5, 3, 0.14, 0.6, 0xa57a4c);
    } else { B.b(x + 11, 0.16, z + s * 24.4, 0.35, 0.7, 0.35, 0xd8452e); B.b(x + 11, 0.86, z + s * 24.4, 0.45, 0.15, 0.45, 0xd8452e); }
  }
}

function roads(B: Builder) {
  for (const [a, b] of EDGES) {
    const A = NODES[a], C = NODES[b], hor = A[1] === C[1], len = Math.hypot(A[0] - C[0], A[1] - C[1]), hw = len > 65;
    const cx = (A[0] + C[0]) / 2, cz = (A[1] + C[1]) / 2;
    const seg = Math.ceil((len - ROAD) / 64), sl = (len - ROAD) / seg;
    for (let i = 0; i < seg; i++) {
      const o = -(len - ROAD) / 2 + sl * (i + 0.5), px = hor ? cx + o : cx, pz = hor ? cz : cz + o;
      B.b(px, 0, pz, hor ? sl : ROAD, 0.05, hor ? ROAD : sl, hw ? 0x505355 : ASPH);
      for (const s of [-1, 1]) {
        const e = s * (ROAD / 2 - 0.55);
        B.b(hor ? px : px + e, 0.05, hor ? pz + e : pz, hor ? sl : 0.16, 0.015, hor ? 0.16 : sl, 0xdcd8ca);
      }
    }
    const step = 6, n = Math.floor((len - ROAD - 6) / step);
    for (let i = 0; i < n; i++) {
      const o = -((n - 1) * step) / 2 + i * step;
      B.b(hor ? cx + o : cx, 0.05, hor ? cz : cz + o, hor ? 2.6 : 0.17, 0.015, hor ? 0.17 : 2.6, 0xdcd8ca);
      if (hw && i % 4 === 0) for (const s of [-1, 1]) { // сигнальные столбики
        const e = s * (ROAD / 2 + 0.7), px = hor ? cx + o : cx + e, pz = hor ? cz + e : cz + o;
        B.b(px, 0, pz, 0.18, 1, 0.18, 0xf1ece0); B.b(px, 0.65, pz, 0.2, 0.18, 0.2, 0xd8452e, 0.6);
      }
    }
    // переходы у перекрёстков в городе
    if (!hw) for (const s of [-1, 1]) for (let k = -4; k <= 4; k++) {
      const o = s * (len / 2 - ROAD / 2 - 2);
      B.b(hor ? cx + o : cx + k * 1.25, 0.05, hor ? cz + k * 1.25 : cz + o, hor ? 2.4 : 0.62, 0.014, hor ? 0.62 : 2.4, 0xd3cfc1);
    }
  }
  NODES.forEach(([x, z]) => B.b(x, 0, z, ROAD, 0.05, ROAD, ASPH));
}

function gantry(B: Builder, x: number, z: number) {
  for (const a of [-1, 1]) for (const b of [-1, 1]) { B.b(x + a * 7, 0, z + b * 5, 1, 22, 1, 0xd8452e); B.b(x + a * 7, 0, z + b * 5, 1.8, 1, 2.2, DARK); }
  for (const b of [-1, 1]) { B.b(x - 9, 22, z + b * 3, 46, 1.4, 0.9, 0xd8452e); B.b(x, 9, z + b * 5, 14, 0.8, 0.8, 0xc13c28); }
  for (let i = 0; i < 9; i++) B.b(x - 30 + i * 5.4, 22.3, z, 0.4, 0.4, 6, 0xc13c28);
  B.b(x + 2, 23.4, z, 6, 3, 5, 0xeceae2); B.b(x, 26, z, 0.8, 8, 0.8, 0xd8452e); B.b(x, 34, z, 0.4, 0.4, 0.4, 0xff5a3a, 1);
  for (let i = 0; i < 7; i++) B.b(x - 3 - i * 3.6, 33 - i * 1.5, z, 3.8, 0.35, 0.35, 0xc13c28);
}

function rural(B: Builder) {
  const r = rng(4242);
  // причал и порт
  for (let k = 0; k < 6; k++) { B.b(-638, -5, 190 + k * 44, 26, 5.05, 44, k % 2 ? 0x8f8c83 : 0x96938a); B.b(-650.6, -0.4, 190 + k * 44, 0.8, 0.9, 40, 0xe5a823); for (let i = 0; i < 4; i++) B.b(-651.3, -2.4, 175 + k * 44 + i * 10, 0.8, 2.2, 1.4, DARK); }
  gantry(B, -636, 240); gantry(B, -636, 300); gantry(B, -636, 390);
  // маяк
  B.b(-690, -5, 470, 18, 6, 18, 0x7d8285); B.b(-690, 1, 470, 11, 1, 11, 0x8d9294);
  for (let i = 0; i < 7; i++) { const w = 6 - i * 0.45; B.b(-690, 2 + i * 3, 470, w, 3, w, i % 2 ? 0xd8452e : 0xf1ece0); }
  B.b(-690, 23, 470, 5, 0.5, 5, DARK); B.b(-690, 23.5, 470, 2.4, 2.4, 2.4, 0xffe3a6, 1); B.b(-690, 25.9, 470, 3.4, 1, 3.4, 0xd8452e);
  // железная дорога
  for (let x = -900; x < 900; x += 60) {
    const sea = x + 30 < SEA_X;
    B.b(x + 30, sea ? 0 : 0, RAIL_Z, 60, 0.4, 5, sea ? 0x8f8c83 : 0x8a8378);
    if (sea) for (const k of [10, 40]) B.b(x + k, -6, RAIL_Z, 2, 6, 4, 0x7d7a72);
    for (const s of [-1, 1]) B.b(x + 30, 0.55, RAIL_Z + s * 0.85, 60, 0.18, 0.16, 0x9a8f86);
    for (let i = 0; i < 24; i++) B.b(x + 1.2 + i * 2.5, 0.4, RAIL_Z, 0.5, 0.15, 3, 0x5f4a38);
  }
  // ЛЭП вдоль трасс
  for (let x = -250; x <= 250; x += 62) {
    const z = 306;
    B.b(x, 0, z, 0.5, 12, 0.5, 0x6b5a48); B.b(x, 10.4, z, 0.3, 0.3, 5, 0x6b5a48); B.b(x, 11.5, z, 0.3, 0.3, 3.4, 0x6b5a48);
    for (const s of [-1, 1]) { B.b(x, 10.7, z + s * 2.2, 0.25, 0.5, 0.25, 0xe9e4d8); if (x < 240) for (let k = 0; k < 4; k++) B.b(x + 7.75 + k * 15.5, 10.9 - [0.35, 0.8, 0.8, 0.35][k], z + s * 2.2, 15.5, 0.06, 0.06, DARK); }
  }
  // дорожные щиты
  const board = (x: number, z: number, hor: boolean) => { for (const s of [-1, 1]) B.b(x + (hor ? 0 : s * 3), 0, z + (hor ? s * 3 : 0), 0.3, 6, 0.3, STEEL); B.b(x, 3.2, z, hor ? 0.3 : 8, 3.2, hor ? 8 : 0.3, 0x1f6b4a); B.b(x, 3.35, z, hor ? 0.34 : 7.6, 2.9, hor ? 7.6 : 0.34, 0xf1ece0); B.b(x, 3.45, z, hor ? 0.38 : 7.4, 2.7, hor ? 7.4 : 0.38, 0x1f6b4a); for (let i = 0; i < 2; i++) B.b(x, 4 + i, z, hor ? 0.42 : 4.4 - i, 0.45, hor ? 4.4 - i : 0.42, 0xf1ece0, 0.3); };
  board(-270, 299, true); board(270, 299, true); board(-428, 130, false); board(428, 130, false); board(-190, -396, true); board(190, -396, true);
  // поля вокруг Зернограда
  const field = (x: number, z: number, w: number, d: number, k: number) => {
    const cc = [[0xd8b659, 0xc9a548], [0x8a6a48, 0x7a5c3e], [0x8fae52, 0x7f9f48], [0xe2c86a, 0xd3b552]][k];
    const n = Math.floor(w / 3);
    for (let i = 0; i < n; i++) B.b(x - w / 2 + 1.5 + i * 3, 0, z, 3, k === 1 ? 0.12 + (i % 2) * 0.14 : 0.35 + (i % 2) * 0.18, d, cc[i % 2]);
    if (k === 0 || k === 3) for (let i = 0; i < 9; i++) B.b(x + (r() - 0.5) * w * 0.85, 0.4, z + (r() - 0.5) * d * 0.85, 1.5, 1.4, 2, 0xe6c56a);
  };
  [[-230, -470, 90, 46, 0], [-235, -530, 96, 50, 3], [-120, -600, 110, 40, 2], [10, -625, 120, 46, 0], [140, -605, 100, 42, 1], [240, -520, 100, 60, 3], [235, -450, 90, 50, 2], [-250, -330, 80, 60, 1], [-250, -260, 90, 50, 0], [255, -330, 80, 56, 0], [250, -262, 86, 50, 2], [0, -215, 130, 40, 3]].forEach((f) => field(...(f as [number, number, number, number, number])));
  // фермы
  for (const [x, z] of [[-150, -205], [140, -190], [-300, -205], [310, -200], [-70, -560], [330, -470]] as P2[]) {
    building(B, r, 2, x, z, 10, 8, 1, [0, 1]);
    B.b(x + 16, 0, z, 9, 5, 13, 0xa8482f); B.solid(x + 16, z, 9, 13);
    for (let i = 0; i < 5; i++) B.b(x + 16, 5 + i * 0.8, z, 9.8 - i * 2, 0.82, 13.8, i % 2 ? 0x5c4a42 : 0x6b574d);
    B.b(x + 16, 0, z + 6.55, 3.4, 3.4, 0.1, 0xf1ece0); silo(B, x + 24, z - 4, 3.6, 9, 0xc6c9c6);
    B.b(x + 5, 0, z + 9, 24, 0.7, 0.14, 0xa57a4c);
  }
  // ветряки
  for (const [x, z] of [[-330, -300], [-345, -200], [340, -290], [350, -380], [-330, -470], [90, -170], [-60, -160]] as P2[]) {
    const y = heightAt(x, z);
    for (let i = 0; i < 6; i++) { const w = 2.4 - i * 0.25; B.b(x, y + i * 5, z, w, 5, w, i % 2 ? 0xeceae2 : 0xf4f2ea); }
    B.b(x, y + 30, z, 2, 2, 4.4, 0xe4e2da); B.mills.push([x, y + 31, z + 2.6]);
    B.solid(x, z, 3, 3);
  }
  // лес и камни
  for (let gx = -640; gx < 860; gx += 9) for (let gz = -780; gz < 860; gz += 9) {
    const x = gx + hash2(gx, gz) * 7, z = gz + hash2(gz, gx) * 7, d = clearance(x, z);
    if (d < 12 || x < SEA_X + 10) continue;
    const agr = z < -160 && Math.abs(x) < 320 && z > -660;
    const f = noise(x / 70 + 20, z / 70);
    if (agr ? f < 0.78 : f < 0.55) { if (hash2(gx + 3, gz) > 0.985) { const y = heightAt(x, z); B.b(x, y, z, 2.2, 1.2, 1.8, 0x8a8c88); B.b(x + 0.6, y, z + 0.9, 1.2, 0.7, 1.2, 0x7d807d); } continue; }
    if (hash2(gx, gz + 9) < 0.42) B.tree(x, z, 1.1 + hash2(x, z) * 1.1, r, heightAt(Math.round(x / 20) * 20, Math.round(z / 20) * 20), x < 0 ? (r() < 0.75 ? 1 : 2) : Math.floor(r() * 3));
  }
}

export interface BaseLevels { garage: number; warehouse: number; fuel: number; workshop: number; office: number; training: number }

/** База игрока: набор коробок в местных координатах (центр участка) */
export function baseBoxes(lv: BaseLevels, color: number): Chunk {
  const B = new Builder();
  const all: Chunk = { boxes: [], wins: [] };
  B.at = () => all;
  const w = BASE_W, d = BASE_D;
  B.b(0, 0, 0, w, 0.06, d, 0x7b7c79);
  B.b(0, 0, d / 2 + 1.4, 14, 0.062, 4, ASPH);
  // забор
  for (const [x, z, a, b] of [[0, -d / 2, w, 0.3], [-w / 2, 0, 0.3, d], [w / 2, 0, 0.3, d], [-w / 4 - 4, d / 2, w / 2 - 8, 0.3], [w / 4 + 4, d / 2, w / 2 - 8, 0.3]]) { B.b(x, 0, z, a, 0.5, b, CONC); B.b(x, 0.5, z, Math.max(0.1, a - 0.1), 1.1, Math.max(0.1, b - 0.1), color); }
  for (const s of [-1, 1]) { B.b(s * 8, 0, d / 2, 0.9, 5, 0.9, 0xf1ece0); B.b(s * 8, 5, d / 2, 0.7, 0.4, 0.7, 0xffe3a6, 1); }
  B.b(0, 4.4, d / 2, 16, 1.5, 0.5, color); B.b(0, 4.6, d / 2, 11, 0.9, 0.56, 0xf1ece0, 0.5);
  // стоянка
  for (let i = 0; i <= 9; i++) B.b(-40.5 + i * 9, 0.06, 6, 0.16, 0.02, 15, 0xe9e4d8);
  // гараж
  const g = lv.garage, gw = 10 + g * 3;
  const gx = -w / 2 + 3 + gw / 2;
  hall(B, gx, -19, gw, 14, 5 + g * 0.5, 0xdcd6c6, color, 1 + g);
  if (g >= 4) B.b(gx, 5 + g * 0.5 + 2, -19, 6, 1.2, 6, 0xe5a823, 0.4);
  // офис растёт этажами
  const ox = 2, of = lv.office;
  const y0 = 0.06;
  B.b(ox, y0, -20, 11, of * 3.1 + 0.4, 10, 0xe6dcc6); B.windows(ox, y0, -20, 11, 10, of, 3.1, GLASS, 0.7);
  for (let f = 1; f <= of; f++) B.b(ox, y0 + f * 3.1, -20, 11.3, 0.25, 10.3, color);
  B.b(ox, y0 + of * 3.1 + 0.4, -20, 8, 0.6, 7, 0x565b5e); B.b(ox + 3, y0 + of * 3.1 + 1, -20, 0.2, 3 + of, 0.2, STEEL); B.b(ox + 3, y0 + of * 3.1 + 3.4 + of, -20, 1.8, 1, 0.1, color);
  B.b(ox, y0, -14.9, 1.8, 2.4, 0.2, DARK); B.b(ox, 2.7, -14.3, 3, 0.2, 1.6, color);
  // склад
  const wl = lv.warehouse, ww = 7 + wl * 2;
  hall(B, 9.5 + ww / 2, -20, ww, 11, 4 + wl * 0.6, 0xb98f66, 0x6b574d, Math.ceil(wl / 2));
  const r = rng(77);
  for (let i = 0; i < wl * 3; i++) B.b(10.5 + (i % 6) * 1.7, 0.06 + Math.floor(i / 12) * 1.25, -11.6 + Math.floor((i % 12) / 6) * 1.6, 1.2, 1.2, 1.2, pick(r, [0xb98a50, 0xc79a5f, 0x8a6238]));
  // топливо
  for (let i = 0; i < lv.fuel; i++) { const x = 42 - Math.floor(i / 3) * 5, z = -24 + (i % 3) * 5; B.b(x, 0, z, 2.6, 4.6, 4, 0xeceae2); B.b(x, 0, z, 4, 4.6, 2.6, 0xeceae2); B.b(x, 1.6, z, 3.7, 0.9, 3.7, 0xd8452e); B.b(x, 4.6, z, 1, 0.4, 1, STEEL); }
  B.b(42, 0, -6, 1, 2, 1.2, 0xd8452e); B.b(42, 1.2, -6, 1.1, 0.5, 0.8, DARK);
  // мастерская
  const wk = lv.workshop;
  B.b(-41, 0.06, 20, 6, 0.3, 9, 0xe5a823); for (const s of [-1, 1]) for (const q of [-1, 1]) B.b(-41 + s * 2.6, 0.3, 20 + q * 4, 0.4, 3 + wk * 0.4, 0.4, 0xd8a13a);
  B.b(-41, 3.3 + wk * 0.4, 20, 6.4, 0.4, 9.4, color);
  for (let i = 0; i < wk * 2; i++) B.b(-36 + (i % 4) * 1.1, 0.06 + Math.floor(i / 4) * 0.45, 25, 0.95, 0.42, 0.95, DARK);
  // учебная площадка
  const tr = lv.training;
  for (let i = 0; i < tr * 3; i++) { const x = 28 + (i % 6) * 2.6, z = 17 + Math.floor(i / 6) * 3; B.b(x, 0.06, z, 0.6, 0.08, 0.6, DARK); B.b(x, 0.14, z, 0.36, 0.7, 0.36, i % 2 ? 0xe8652e : 0xf1ece0); }
  if (tr > 2) { B.b(40, 0, 24, 0.2, 7, 0.2, STEEL); B.b(41.4, 5.4, 24, 2.6, 1.5, 0.08, color); }
  for (const s of [-1, 1]) B.lamp(s * 30, d / 2 - 1.2, 0, -1);
  return all;
}
/** Препятствия базы в мировых координатах */
export function baseSolids(i: number): Solid[] {
  const x = BASE_X[i], z = BASE_Z, w = BASE_W / 2, d = BASE_D / 2;
  const q = (x0: number, x1: number, z0: number, z1: number) => ({ x0: x + x0, x1: x + x1, z0: z + z0, z1: z + z1 });
  return [q(-w, w, -d - 0.2, -d + 0.4), q(-w - 0.2, -w + 0.2, -d, d), q(w - 0.2, w + 0.2, -d, d), q(-w, -8, d - 0.2, d + 0.2), q(8, w, d - 0.2, d + 0.2), q(-w, w, -d, -13)];
}

export function buildScenery(): Scenery {
  const B = new Builder();
  roads(B);
  for (const c of CITIES)
    for (let i = 0; i < N; i++)
      for (let j = 0; j < N; j++) {
        const s = SITES.find((q) => q.city === c.id && q.i === i && q.j === j);
        const is = (p: P2) => p[0] === i && p[1] === j;
        if (s) site(B, s, rng(c.id * 77 + i * 5 + j));
        else if (is(STATION_BLOCK[c.id])) station(B, c.id, i, j);
        else if (is(PARK_BLOCK)) park(B, c.id);
        else if (is(PARKING_BLOCK[c.id])) {
          const [x, z] = blockCenter(c.id, i, j);
          B.b(x, 0, z, 51, 0.07, 51, 0x5c5f60);
          for (const row of [-18, -6, 6, 18]) for (let k = 0; k <= 10; k++) B.b(x - 23 + k * 4.6, 0.07, z + row, 0.14, 0.015, 9, 0xdcd8ca);
          for (const s of [-1, 1]) { B.lamp(x + s * 24.6, z, -s, 0); B.lamp(x, z + s * 24.6, 0, -s); }
          B.solid(x, z - 12, 46, 20); B.solid(x, z + 12, 46, 20);
        } else cityBlock(B, c.id, i, j);
      }
  rural(B);
  for (let i = 0; i < 5; i++) B.solids.push(...baseSolids(i));
  return { chunks: B.chunks, solids: B.solids, smoke: B.smoke, mills: B.mills, trees: B.trees };
}

/** Рельеф ступенями: клетки 20 м, соседние одинаковые клетки ряда склеены */
export function buildTerrain(cell = 20, merge = false): Box[] {
  const out: Box[] = [], S = 900;
  for (let z = -S; z < S; z += cell) {
    let run: { x0: number; h: number; c: number } | null = null;
    const flush = (x1: number) => {
      if (!run) return;
      out.push([(run.x0 + x1) / 2, -8, z + cell / 2, x1 - run.x0, 8 + run.h, cell, run.c]);
      run = null;
    };
    for (let x = -S; x < S; x += cell) {
      const cx = x + cell / 2, cz = z + cell / 2;
      if (cx < SEA_X) { flush(x); continue; }
      const h = heightAt(cx, cz);
      let c: number;
      const n = noise(cx / 60, cz / 60);
      if (h > 15) c = 0xb9b6a6;
      else if (cz > 100 && cx > 230) c = n > 0.5 ? 0x9c9a63 : 0xa8a06a;
      else if (cz < -120 && Math.abs(cx) < 340) c = n > 0.5 ? 0xa3ab5c : 0xb3b064;
      else c = n > 0.55 ? 0x7c9a55 : n > 0.3 ? 0x88a35b : 0x94ab62;
      if (cx < SEA_X + 24) c = 0xd9c897;
      if (!merge) c = shade(c, 0.96 + hash2(cx, cz) * 0.08 + Math.min(0.1, h * 0.008));
      if (merge && run && run.h === h && run.c === c) continue;
      flush(x);
      run = { x0: x, h, c };
    }
    flush(S);
  }
  return out;
}
export { LITGLASS, SIGNS, SEAT_COLOR, HALF };
