import type { Model, PassengerModel } from "./catalog";
import { rng, shade, type Box } from "./voxel";

// Машина смотрит в +Z, начало координат - центр машины на земле.
export interface Wheel { x: number; y: number; z: number; r: number; w: number; t: 0 | 1 }
export interface Part { kind: "spin" | "tilt" | "sway" | "beacon"; pivot: [number, number, number]; boxes: Box[] }
export interface VehicleShape {
  body: Box[];
  trailer?: Box[]; // начало координат - шкворень
  hitch: number; // z шкворня на тягаче
  part?: Part;
  wheels: Wheel[];
}

const DARK = 0x23272a, GLASS = 0x35525f, CHROME = 0xb4babd, LAMP = 0xfff0c2, RED = 0xc8302a, AMBER = 0xf2a33a, WOOD = 0xa57a4c;

function wheels(out: Wheel[], W: number, r: number, zs: number[], t: 0 | 1, dual = true) {
  for (const z of zs) for (const s of [-1, 1]) {
    const w = dual ? r * 0.8 : r * 0.55;
    out.push({ x: s * (W / 2 - w / 2 + 0.02), y: r, z, r, w, t });
  }
}

function lights(o: Box[], W: number, z: number, y: number, grille: number, main: number, H: number) {
  const s = Math.max(0.16, W * 0.12);
  o.push([0, y - s * 0.15, z - 0.03, W * 0.97, s * 1.9, 0.1, DARK]); // корпус фар
  for (const k of [-1, 1]) {
    o.push([k * (W / 2 - s * 0.9), y, z + 0.03, s * 1.2, s * 0.85, 0.1, LAMP, 1]);
    o.push([k * (W / 2 - s * 0.35), y + s * 0.55, z + 0.02, s * 0.5, s * 0.4, 0.08, AMBER, 0.6]);
    o.push([k * (W / 2 - s * 0.9), y - s * 0.72, z + 0.04, s * 0.85, s * 0.55, 0.08, 0xdfeaf5, 0.5]); // противотуманка в корпусе фар
  }
  o.push([0, y + s * 1.0, z + 0.02, W * 0.82, 0.07, 0.06, 0xeaf2ff, 0.7]); // дневная ходовая лента на корпусе фар
  const gw = W * 0.52;
  if (grille === 0) for (let i = 0; i < 3; i++) o.push([0, y + i * H * 0.1, z + 0.02, gw, H * 0.055, 0.07, DARK]);
  if (grille === 1) o.push([0, y - 0.02, z + 0.02, gw, H * 0.3, 0.06, DARK], [0, y + H * 0.11, z + 0.05, gw * 0.9, 0.05, 0.06, CHROME]);
  if (grille === 2) o.push([0, y, z + 0.02, gw * 1.1, H * 0.13, 0.07, CHROME], [0, y + H * 0.17, z + 0.02, 0.24, 0.16, 0.07, CHROME]);
  if (grille === 3) for (let i = -2; i <= 2; i++) o.push([i * gw * 0.22, y, z + 0.02, gw * 0.1, H * 0.3, 0.07, CHROME]);
  o.push([0, y - 0.34, z + 0.02, W * 0.98, 0.24, 0.22, grille === 3 ? CHROME : shade(main, 0.55)]);
  o.push([0, y - 0.31, z + 0.13, 0.58, 0.2, 0.05, DARK]);
  o.push([0, y - 0.28, z + 0.15, 0.5, 0.12, 0.03, 0xf3f3ee]);
}

/** Кабина грузовика, возвращает z задней стенки */
function cab(o: Box[], m: Model, front: number, W: number, floor: number, H: number, big: boolean): number {
  const { cab: style, stripe, grille, roof, a } = m.brand;
  const c = m.color, w = W * 0.96;
  let D = big ? 2.05 : 1.55;
  const top = floor + H;
  let z1 = front;
  if (style === 2) {
    const hood = big ? 1.15 : 0.8;
    o.push([0, floor, front - hood / 2, w * 0.82, H * 0.46, hood, c]);
    o.push([0, floor + H * 0.46, front - hood / 2 - 0.05, w * 0.5, 0.08, hood * 0.85, shade(c, 0.88)]);
    for (const s of [-1, 1]) o.push([s * w * 0.43, floor, front - hood * 0.5, w * 0.13, H * 0.26, hood * 0.95, shade(c, 0.8)]);
    lights(o, w * 0.9, front, floor + 0.12, grille, c, H);
    z1 = front - hood;
    D = big ? 1.55 : 1.25;
  } else lights(o, w, front, floor + 0.12, grille, c, H);
  if (style === 4) D += 0.5;
  const zc = z1 - D / 2, wy = floor + H * 0.5, wh = H * 0.36;
  const stepZ = Math.max(front - (style === 2 ? 0.95 : 0.85) * (big ? 1.1 : 0.9) - (big ? 0.88 : 0.75), z1 - D + 0.36); // ступеньки за передним колесом
  o.push([0, floor, zc, w, H * 0.5, D, c]);
  const inset = style === 3 ? 0.22 : 0.06;
  // стойки и стекло
  o.push([0, wy, zc - inset / 2, w * 0.95, wh, D - inset, GLASS]);
  for (const s of [-1, 1]) {
    o.push([s * w * 0.455, wy, z1 - inset - 0.03, 0.12, wh, 0.13, c]);
    o.push([s * w * 0.45, wy, z1 - D * 0.62, 0.14, wh, D * 0.13, c]);
    o.push([s * w * 0.45, wy, z1 - D + 0.09, 0.14, wh, 0.2, c]);
    // зеркала, ручка, подножка
    o.push([s * (w / 2 + 0.14), wy + 0.02, z1 - 0.12, 0.14, wh * 0.75, 0.09, DARK]);
    o.push([s * (w / 2 + 0.01), wy - 0.18, z1 - D * 0.5, 0.05, 0.06, 0.2, DARK]);
    o.push([s * (w / 2 - 0.05), Math.max(floor - 0.14, 0.1), stepZ, 0.24, 0.14, 0.62, DARK]); // верхняя ступенька впритык к днищу кабины
  }
  o.push([0, wy + wh, zc - inset / 2, w, H * 0.14, D - inset, shade(c, 1.06)]);
  o.push([0, wy + wh * 0.84, z1 - inset + 0.07, w * 0.92, 0.07, 0.24, DARK]);
  // ливрея
  if (stripe === 1) o.push([0, floor + H * 0.3, zc, w + 0.03, H * 0.09, D + 0.02, a]);
  if (stripe === 2) o.push([0, floor, zc, w + 0.03, H * 0.16, D + 0.02, a]);
  if (stripe === 3) for (const s of [-1, 1]) o.push([s * w * 0.5, floor + 0.04, z1 - D * 0.72, 0.05, H * 0.44, D * 0.3, a]);
  const rt = top;
  if (style === 1 && big) {
    const rTop = wy + wh + H * 0.07;
      o.push([0, rTop, z1 - 0.5, w * 0.94, 0.18, 0.85, c], [0, rTop + 0.18, z1 - 0.82, w * 0.94, 0.18, 0.6, c], [0, rTop + 0.36, z1 - 1.08, w * 0.94, 0.16, 0.42, a]); // обтекатель клином на крыше
  } else {
    if (roof === 1) {
      o.push([0, wy + wh + H * 0.07 + 0.025, z1 - 0.45, w * 0.8, 0.05, 0.06, DARK]);
      for (let i = -2; i <= 2; i++) o.push([i * w * 0.18, wy + wh + H * 0.07 + 0.05, z1 - 0.4, 0.17, 0.16, 0.12, LAMP, 0.8]);
    }
    if (roof === 4) for (const s of [-1, 1]) o.push([s * w * 0.42, wy + wh + H * 0.07, zc, 0.07, 0.12, D * 0.8, CHROME]);
  }
  if (roof === 2 && big) for (const s of [-1, 1]) {
    o.push([s * w * 0.44, floor, z1 - D + 0.02, 0.17, H + 0.55, 0.17, CHROME], [s * w * 0.44, floor + H + 0.55, z1 - D + 0.02, 0.1, 0.12, 0.1, DARK]);
  }
  if (roof === 3) o.push([0, wy + wh + H * 0.07, z1 - 0.5, 0.5, 0.05, 0.2, DARK]);
  // детали кабины
  o.push([0, wy + wh + 0.03, z1 - 0.06, w * 0.9, 0.06, 0.3, shade(c, 0.82)]); // солнцезащитный козырёк
  for (const s of [-1, 1]) {
    o.push([s * w * 0.24, wy + 0.05, z1 - inset + 0.02, w * 0.42, 0.05, 0.05, DARK]); // дворники
    o.push([s * (w / 2 + 0.01), floor + 0.06, z1 - 0.1, 0.05, H * 0.82, 0.07, shade(c, 0.55)]); // швы двери
    o.push([s * (w / 2 + 0.01), floor + 0.06, z1 - D * 0.66, 0.05, H * 0.82, 0.07, shade(c, 0.55)]);
    o.push([s * (w / 2 + 0.04), floor + H * 0.5, z1 - D * 0.56, 0.06, 0.07, 0.3, CHROME]); // ручка
    o.push([s * (w / 2 + 0.07), wy + wh * 0.34, z1 - 0.12, 0.2, 0.06, 0.06, DARK]); // рука зеркала
    o.push([s * (w / 2 + 0.15), wy - wh * 0.28, z1 - 0.12, 0.12, 0.24, 0.08, DARK]); // нижнее зеркало
    o.push([s * (w / 2 + 0.15), wy - wh * 0.28, z1 - 0.12, 0.05, wh * 0.65, 0.05, DARK]); // стойка зеркала к руке
    o.push([s * (w / 2 + 0.06), Math.max(floor - 0.22, 0.03), stepZ, 0.26, 0.08, 0.56, CHROME]); // нижняя ступенька под верхней
  }
  for (let i = -1; i <= 1; i++) o.push([i * w * 0.26, wy + wh * 0.84 + 0.07, z1 - inset + 0.12, 0.15, 0.1, 0.07, AMBER, 0.8]); // габаритные огни на кромке крыши
  if (!(style === 1 && big)) for (const s of [-1, 1]) o.push([s * w * 0.22, wy + wh + H * 0.07, zc + 0.15, 0.09, 0.1, 0.75, CHROME]); // воздушные сигналы
  o.push([w * 0.4, wy + wh + H * 0.07, z1 - D + 0.12, 0.045, 0.55, 0.045, DARK]); // антенна
  return z1 - D;
}

function tail(o: Box[], W: number, z: number, y: number) {
  for (const s of [-1, 1]) {
    o.push([s * W * 0.33, y - 0.12, z + 0.03, W * 0.26, 0.52, 0.09, DARK]); // корпус фонарей
    o.push([s * W * 0.4, y, z - 0.03, W * 0.13, 0.15, 0.08, RED, 0.7], [s * W * 0.27, y, z - 0.03, W * 0.08, 0.15, 0.08, AMBER, 0.3]);
    o.push([s * W * 0.15, y, z - 0.03, W * 0.09, 0.13, 0.07, 0xe8f0e8, 0.35]); // задний ход
    o.push([s * W * 0.36, y - 0.38, z - 0.04, W * 0.2, 0.12, 0.06, RED, 0.3]); // светоотражатель на бампере
    if (y > 0.72) o.push([s * W * 0.4, Math.max(y - 0.85, 0.04), z + 0.08, W * 0.17, 0.45, 0.06, DARK]); // брызговик
  }
  o.push([0, y - 0.05, z + 0.03, 0.58, 0.2, 0.05, DARK]);
  o.push([0, y - 0.02, z - 0.02, 0.5, 0.12, 0.04, 0xf3f3ee]);
  o.push([0, Math.max(y - 0.42, 0.04), z + 0.04, W * 0.98, Math.max(0.18, y - 0.12 - Math.max(y - 0.42, 0.04) + 0.06), 0.14, DARK]); // бампер до корпусов фонарей
}

/** Кузов под груз. zf - передняя стенка, len - длина, y - пол, H - высота борта */
function cargo(o: Box[], kind: string, m: Model, zf: number, len: number, y: number, W: number, H: number): Part | undefined {
  const z = zf - len / 2, a = m.brand.a, c = m.color, r = rng(m.id * 97 + 5);
  const pale = [0xe9e8e1, 0xdcdcd4, 0xf1eee4, 0xcfd8d8][Math.floor(r() * 4)];
  const zb = zf - len;
  switch (kind) {
    case "box": {
      const col = r() < 0.35 ? c : pale;
      o.push([0, y, z, W, H, len, col], [0, y + H, z, W * 0.96, 0.06, len * 0.98, shade(col, 0.9)]);
      const st = m.brand.stripe;
      const band = col === c ? a : c;
      if (st === 0) o.push([0, y + H * 0.42, z, W + 0.04, H * 0.18, len * 0.7, band]);
      if (st === 1) o.push([0, y + H * 0.12, z, W + 0.04, H * 0.12, len - 0.02, band]);
      if (st === 2) for (let i = 0; i < 4; i++) o.push([0, y + H * (0.2 + i * 0.15), zf - len * (0.2 + i * 0.16), W + 0.04, H * 0.15, len * 0.2, band]);
      if (st === 3) o.push([0, y + H * 0.3, zf - len * 0.28, W + 0.04, H * 0.42, len * 0.26, band], [0, y + H * 0.42, zf - len * 0.28, W + 0.06, H * 0.18, len * 0.12, a]);
      o.push([0, y + 0.08, zb - 0.02, 0.05, H * 0.88, 0.05, DARK]);
      for (const s of [-1, 1]) o.push([s * W * 0.2, y + 0.1, zb - 0.03, 0.05, H * 0.8, 0.05, CHROME]);
      o.push([0, y - 0.08, z, W + 0.04, 0.1, len + 0.03, DARK]);
      for (const s of [-1, 1]) for (const zz of [zf - 0.05, zb + 0.05]) o.push([s * (W / 2 - 0.04), y, zz, 0.1, H, 0.1, shade(col, 0.72)]);
      const ribsN = Math.min(11, Math.max(2, Math.round(len / 1.15)));
      for (let i = 1; i < ribsN; i++) o.push([0, y + H + 0.03, zf - (len * i) / ribsN, W * 0.94, 0.05, 0.09, shade(col, 0.78)]);
      const seamsN = Math.min(6, Math.max(2, Math.round(len / 1.6)));
      for (let i = 1; i < seamsN; i++) o.push([0, y + H * 0.12, zf - (len * i) / seamsN, W + 0.02, H * 0.76, 0.05, shade(col, 0.88)]);
      for (const s of [-1, 1]) {
        for (const fy of [0.22, 0.55, 0.85]) o.push([s * (W / 2 - 0.1), y + H * fy, zb - 0.04, 0.16, 0.12, 0.06, CHROME]);
        o.push([s * W * 0.2, y + H * 0.48, zb + 0.03, 0.3, 0.07, 0.06, DARK]);
        for (let i = 0; i < 3; i++) o.push([s * W * (0.14 + i * 0.14), y + 0.02, zb - 0.04, W * 0.12, 0.12, 0.05, i % 2 ? 0xf0eee6 : RED]);
      }
      return;
    }
    case "tent": {
      const col = r() < 0.6 ? c : a;
      o.push([0, y, z, W, H * 0.22, len, shade(col, 0.6)], [0, y + H * 0.22, z, W * 0.98, H * 0.72, len * 0.99, col], [0, y + H * 0.94, z, W * 0.8, H * 0.08, len * 0.97, shade(col, 1.1)]);
      const n = Math.round(len / 1.1);
      for (let i = 0; i <= n; i++) o.push([0, y + H * 0.2, zf - 0.06 - (i * (len - 0.12)) / n, W + 0.03, H * 0.72, 0.07, shade(col, 0.82)]);
      o.push([0, y + H * 0.48, z, W + 0.05, H * 0.24, len * 0.36, m.brand.c[2]]);
      for (const s of [-1, 1]) o.push([s * (W / 2 - 0.04), y + H * 0.22, zb + 0.03, 0.1, H * 0.72, 0.1, shade(col, 0.7)]);
      o.push([0, y + H * 0.22, zb - 0.02, 0.06, H * 0.72, 0.06, shade(col, 0.65)]);
      for (const fy of [0.38, 0.62]) o.push([0, y + H * fy, zb - 0.02, W * 0.9, 0.07, 0.05, shade(col, 0.7)]);
      for (let i = 0; i < 4; i++) o.push([-W * 0.36 + i * W * 0.24, y + H * 0.24, zb + 0.02, W * 0.18, 0.13, 0.05, i % 2 ? 0xf0eee6 : RED]);
      return;
    }
    case "fridge": {
      o.push([0, y, z, W, H, len, 0xeef0ec], [0, y + H * 0.06, z, W + 0.04, H * 0.13, len - 0.02, c]);
      o.push([0, y + H * 0.42, zf - len * 0.45, W + 0.04, H * 0.2, len * 0.3, 0x3f8fb0], [0, y + H * 0.48, zf - len * 0.45, W + 0.06, H * 0.08, len * 0.16, 0xffffff]);
      o.push([0, y + H * 0.58, zf + 0.2, W * 0.8, H * 0.36, 0.4, 0xd5dad8]);
      for (let i = 0; i < 3; i++) o.push([0, y + H * (0.63 + i * 0.09), zf + 0.41, W * 0.6, H * 0.045, 0.04, DARK]);
      o.push([0, y + 0.06, zb - 0.02, 0.05, H * 0.9, 0.05, 0x8a9294]);
      const seamsN = Math.min(6, Math.max(2, Math.round(len / 1.6)));
      for (let i = 1; i < seamsN; i++) o.push([0, y + H * 0.14, zf - (len * i) / seamsN, W + 0.02, H * 0.72, 0.05, 0xdfe5e2]);
      for (const s of [-1, 1]) {
        for (const fy of [0.25, 0.6]) o.push([s * (W / 2 - 0.1), y + H * fy, zb - 0.04, 0.16, 0.12, 0.06, CHROME]);
        o.push([s * W * 0.2, y + H * 0.45, zb + 0.03, 0.3, 0.07, 0.06, DARK]);
        for (let i = 0; i < 3; i++) o.push([s * W * (0.14 + i * 0.14), y + 0.02, zb - 0.04, W * 0.12, 0.12, 0.05, i % 2 ? 0xf0eee6 : RED]);
      }
      return;
    }
    case "flat": {
      o.push([0, y, z, W, 0.14, len, WOOD]);
      for (const s of [-1, 1]) {
        o.push([s * (W / 2 - 0.04), y + 0.14, z, 0.08, H * 0.2, len, c], [s * (W / 2 - 0.03), y + 0.14 + H * 0.06, z, 0.1, H * 0.05, len * 0.98, a]);
        for (let i = 0; i <= 3; i++) o.push([s * (W / 2 - 0.02), y, zf - 0.06 - (i * (len - 0.12)) / 3, 0.1, H * 0.28, 0.08, DARK]);
      }
      o.push([0, y + 0.14, zb + 0.04, W, H * 0.2, 0.08, c], [0, y + 0.14, zf - 0.05, W, H * 0.52, 0.1, shade(c, 0.8)]);
      const load = Math.floor(r() * 4), n = Math.max(1, Math.floor(len / 1.25));
      for (let i = 0; i < n; i++) {
        const zz = zf - 0.65 - i * ((len - 0.3) / n);
        if (load === 0) o.push([0, y + 0.14, zz, W * 0.72, H * (0.24 + r() * 0.2), 0.95, [0xc79a5f, 0xb98a50, 0xd3aa70][i % 3]], [0, y + 0.2, zz, W * 0.74, H * 0.05, 0.97, 0x8a6238]);
        if (load === 1) for (const s of [-1, 1]) o.push([s * W * 0.2, y + 0.14, zz, W * 0.32, H * 0.32, 0.75, [0x3f7f8c, 0xc0532f, 0x5c6a72][(i + (s > 0 ? 1 : 0)) % 3]]);
        if (load === 2) o.push([0, y + 0.14, zz, W * 0.78, H * 0.26, 1.05, 0xb5654a], [0, y + 0.14 + H * 0.26, zz, W * 0.6, H * 0.1, 0.9, 0xc47a5d]);
      }
      if (load === 3) for (let i = -2; i <= 2; i++) o.push([i * W * 0.16, y + 0.14, z, W * 0.12, H * 0.14, len * 0.9, i % 2 ? 0x8f989c : 0xa9b1b3]);
      for (const s of [-1, 1]) o.push([s * (W / 2 - 0.02), y + 0.14 + H * 0.22, z, 0.09, 0.06, len, CHROME]);
      for (let i = -2; i <= 2; i++) o.push([i * W * 0.19, y + 0.18, zf + 0.03, W * 0.07, H * 0.44, 0.05, DARK]);
      o.push([0, y - 0.02, zb - 0.05, W * 0.96, 0.16, 0.1, DARK]);
      for (let i = 0; i < 4; i++) o.push([-W * 0.36 + i * W * 0.24, y - 0.01, zb - 0.11, W * 0.18, 0.1, 0.05, i % 2 ? 0xf0eee6 : RED]);
      return;
    }
    case "logs": {
      o.push([0, y - 0.05, z, W * 0.5, 0.16, len, DARK]);
      for (let i = 0; i < 3; i++) for (const s of [-1, 1]) o.push([s * (W / 2 - 0.06), y, zf - 0.5 - (i * (len - 1)) / 2, 0.12, H * 0.92, 0.14, a]);
      o.push([0, y, zf - 0.06, W, H * 0.8, 0.12, shade(c, 0.7)]);
      const rows = 4;
      for (let k = 0; k < rows; k++) for (let i = 0; i < 4; i++) {
        const lw = (W - 0.3) / 4, off = k % 2 ? 0.06 : -0.06, L2 = len * (0.88 + r() * 0.1);
        const col = [0x8b5f3a, 0x7a5232, 0x9b6d45, 0xa87b50][Math.floor(r() * 4)];
        const x = -W / 2 + 0.15 + lw * (i + 0.5) + off, yy = y + 0.12 + k * H * 0.21;
        o.push([x, yy, z, lw * 0.92, H * 0.19, L2, col], [x, yy + H * 0.03, z, lw * 0.6, H * 0.13, L2 + 0.05, 0xd9b27c]);
      }
      for (const f of [0.32, 0.68]) o.push([0, y + H * 0.1, zf - len * f, W * 0.94, H * 0.62, 0.07, DARK]);
      for (let i = 0; i < 4; i++) o.push([-W * 0.36 + i * W * 0.24, y + 0.02, zb - 0.04, W * 0.18, 0.13, 0.05, i % 2 ? 0xf0eee6 : RED]);
      return;
    }
    case "bulk": case "tilt": {
      const b: Box[] = [];
      const col = m.brand.stripe % 2 ? a : c, load = [0xc2a266, 0x3a3a3c, 0x8f8a80, 0xb77b45][Math.floor(r() * 4)];
      const half = len / 2;
      // координаты от задней петли
      b.push([0, 0, half, W, 0.12, len, shade(col, 0.6)], [0, 0, len - 0.05, W, H, 0.12, col], [0, H * 0.94, len + 0.32, W * 0.94, 0.09, 0.75, shade(col, 0.85)]);
      b.push([0, 0.05, 0.05, W * 0.97, H * 0.86, 0.1, shade(col, 0.78)]);
      const ribs = Math.max(3, Math.round(len / 0.95));
      for (const s of [-1, 1]) {
        b.push([s * (W / 2 - 0.05), 0, half, 0.1, H, len, col], [s * (W / 2 - 0.03), H, half, 0.14, 0.08, len, shade(col, 1.12)]);
        for (let i = 0; i <= ribs; i++) b.push([s * (W / 2 + 0.01), 0.04, 0.1 + (i * (len - 0.2)) / ribs, 0.08, H * 0.94, 0.1, shade(col, 0.82)]);
      }
      b.push([0, H * 0.3, half, W - 0.22, H * 0.4, len - 0.25, load], [0, H * 0.7, half + 0.1, W * 0.62, H * 0.16, len * 0.62, shade(load, 1.12)], [0, H * 0.86, half + 0.2, W * 0.3, H * 0.1, len * 0.3, shade(load, 1.2)]);
      for (const s of [-1, 1]) {
        for (const fy of [0.25, 0.6]) b.push([s * (W / 2 - 0.12), H * fy, len - 0.02, 0.14, 0.12, 0.08, CHROME]);
        b.push([s * W * 0.22, H * 0.45, len - 0.03, 0.07, H * 0.5, 0.06, DARK]);
        for (let i = 0; i < 3; i++) b.push([s * W * (0.13 + i * 0.14), 0.06, len - 0.03, W * 0.11, 0.13, 0.06, i % 2 ? 0xf0eee6 : RED]);
      }
      b.push([-W / 2 + 0.28, 0, len + 0.02, 0.06, H * 0.8, 0.06, CHROME], [-W / 2 + 0.5, 0, len + 0.02, 0.06, H * 0.8, 0.06, CHROME]);
      for (let i = 0; i < 4; i++) b.push([-W / 2 + 0.39, H * (0.12 + i * 0.2), len + 0.02, 0.28, 0.05, 0.05, CHROME]);
      if (kind === "tilt") {
        o.push([0, y - 0.14, zf - len * 0.5, 0.3, 0.12, len * 0.6, CHROME]);
        return { kind: "tilt", pivot: [0, y, zb], boxes: b };
      }
      for (const q of b) o.push([q[0], q[1] + y, q[2] + zb, q[3], q[4], q[5], q[6], q[7]]);
      return;
    }
    case "tank": {
      const col = r() < 0.5 ? pale : r() < 0.5 ? c : a;
      o.push([0, y, z, W * 0.55, H * 0.12, len * 0.96, DARK]);
      o.push([0, y + H * 0.1, z, W * 0.6, H * 0.86, len * 0.97, col], [0, y + H * 0.22, z, W * 0.98, H * 0.6, len * 0.97, col], [0, y + H * 0.15, z, W * 0.82, H * 0.76, len, shade(col, 0.95)]);
      o.push([0, y + H * 0.44, z, W + 0.02, H * 0.14, len * 0.94, c === col ? a : c]);
      const n = Math.max(2, Math.round(len / 2.6));
      for (let i = 0; i < n; i++) {
        const zz = zf - len * ((i + 0.5) / n);
        o.push([0, y + H * 0.95, zz, 0.6, 0.13, 0.6, CHROME], [0, y + H * 0.13, zz, W * 0.86, H * 0.8, 0.09, shade(col, 0.72)]);
      }
      for (const s of [-1, 1]) o.push([s * W * 0.28, y + H * 0.91, z, 0.05, 0.06, len * 0.9, CHROME]); // поручни на крыше бака
      o.push([0, y + H * 0.2, zb + 0.12, 0.16, H * 0.8, 0.1, CHROME], [W * 0.3, y + H * 0.4, zb + 0.08, 0.4, 0.4, 0.05, AMBER]);
      o.push([0, y + H * 0.99, z, W * 0.3, 0.05, len * 0.88, DARK]);
      for (const zz of [zf - 0.12, zb + 0.12]) o.push([0, y + H * 0.18, zz, W * 0.84, H * 0.72, 0.12, shade(col, 0.78)]);
      for (const s of [-1, 1]) o.push([s * W * 0.34, y + H * 0.16, z, 0.07, 0.07, len * 0.8, CHROME]);
      for (let i = 0; i < 3; i++) o.push([-W * 0.3 + i * W * 0.3, y + H * 0.2, zb + 0.1, W * 0.18, 0.12, 0.05, i % 2 ? 0xf0eee6 : RED]);
      return;
    }
    case "cont": {
      const col = [0x2f6f8f, 0xb5482e, 0x3e7a57, 0xd8a13a, 0x7d858a, 0x8a3b3b][Math.floor(r() * 6)];
      o.push([0, y - 0.1, z, W * 0.7, 0.14, len, DARK], [0, y + 0.04, z, W * 0.96, H, len, col]);
      const n = Math.round(len / 0.55);
      for (let i = 0; i <= n; i++) o.push([0, y + 0.14, zf - 0.08 - (i * (len - 0.16)) / n, W, H * 0.88, 0.14, shade(col, i % 2 ? 0.9 : 1.05)]);
      for (const s of [-1, 1]) for (const e of [0.06, len - 0.06]) o.push([s * W * 0.47, y + 0.04, zf - e, 0.16, H + 0.03, 0.16, shade(col, 0.7)]);
      o.push([0, y + H * 0.55, z, W + 0.04, H * 0.18, len * 0.3, 0xf0eee6]);
      for (const s of [-1, 1]) o.push([s * W * 0.18, y + 0.15, zb - 0.04, 0.06, H * 0.86, 0.06, CHROME]);
      o.push([0, y + H + 0.05, z, W + 0.03, 0.09, len, shade(col, 0.72)], [0, y - 0.02, z, W + 0.03, 0.1, len, shade(col, 0.72)]);
      o.push([W * 0.24, y + H * 0.62, zb - 0.05, 0.5, 0.34, 0.05, 0xf0eee6]);
      for (const s of [-1, 1]) o.push([s * W * 0.18, y + H * 0.42, zb - 0.07, 0.3, 0.08, 0.06, DARK]);
      for (let i = 0; i < 4; i++) o.push([-W * 0.36 + i * W * 0.24, y + 0.03, zb - 0.05, W * 0.18, 0.12, 0.05, i % 2 ? 0xf0eee6 : RED]);
      return;
    }
    case "cars": {
      const n = Math.max(1, Math.floor(len / 4.1)), decks = len > 7 ? 2 : 1;
      for (let d = 0; d < decks; d++) {
        const dy = y + d * H * 0.52;
        o.push([0, dy, z, W, 0.12, len, d ? a : 0x5c6468]);
        for (let i = 0; i < n; i++) {
          const zz = zf - (len * (i + 0.5)) / n, cc = [0xb8322c, 0x2f6ea3, 0xe9e4d8, 0x3a4046, 0xd8a13a, 0x4d7d5f][Math.floor(r() * 6)], cw = W * 0.72;
          o.push([0, dy + 0.3, zz, cw, 0.42, 3.5, cc], [0, dy + 0.72, zz - 0.15, cw * 0.88, 0.4, 1.8, GLASS], [0, dy + 1.1, zz - 0.15, cw * 0.84, 0.06, 1.6, cc]);
          for (const s of [-1, 1]) for (const e of [-1.1, 1.1]) o.push([s * cw * 0.45, dy + 0.12, zz + e, 0.2, 0.5, 0.55, DARK]);
          o.push([0, dy + 0.45, zz + 1.76, cw * 0.9, 0.12, 0.05, LAMP]);
          o.push([0, dy + 0.45, zz - 1.76, cw * 0.9, 0.12, 0.05, RED, 0.4], [cw * 0.3, dy + 1.16, zz - 0.7, 0.08, 0.12, 0.2, DARK]);
        }
      }
      if (decks > 1) for (const s of [-1, 1]) for (let i = 0; i <= 3; i++) o.push([s * (W / 2 - 0.05), y, zf - 0.1 - (i * (len - 0.2)) / 3, 0.1, H * 0.62, 0.14, c]);
      else o.push([0, y + 0.12, zf - 0.1, W, H * 0.5, 0.12, a]);
      for (const s of [-1, 1]) for (let d = 0; d < decks; d++) o.push([s * (W / 2 - 0.03), y + d * H * 0.52 + 0.2, z, 0.07, 0.07, len, CHROME]);
      o.push([0, y + 0.12, zb - 0.12, 0.22, H * 0.55, 0.24, CHROME]); // стойка лебёдки на задней кромке платформы
      for (const s of [-1, 1]) o.push([s * W * 0.38, y + 0.18, zb - 0.03, W * 0.16, 0.2, 0.08, RED, 0.5]);
      return;
    }
    case "heavy": {
      o.push([0, y, z, W * 1.08, 0.32, len, a], [0, y + 0.32, z, W, 0.05, len * 0.98, WOOD]);
      for (let i = 0; i < 6; i++) o.push([W * 0.55, y + 0.06, zf - (len * (i + 0.5)) / 6, 0.05, 0.2, len / 12, DARK], [-W * 0.55, y + 0.06, zf - (len * (i + 0.5)) / 6, 0.05, 0.2, len / 12, DARK]);
      const k = m.brand.stripe, q = y + 0.37;
      if (k === 0) { // экскаватор
        for (const s of [-1, 1]) o.push([s * W * 0.36, q, z, W * 0.22, 0.65, len * 0.34, DARK]);
        o.push([0, q + 0.6, z - 0.3, W * 0.8, 0.9, len * 0.28, 0xe2a52e], [W * 0.18, q + 1.5, z + 0.3, W * 0.4, 0.8, 1.3, GLASS], [W * 0.18, q + 2.3, z + 0.3, W * 0.42, 0.08, 1.4, 0xe2a52e]);
        o.push([-W * 0.15, q + 1.1, z + 2, 0.35, 0.4, 2.6, 0xe2a52e], [-W * 0.15, q + 0.5, z + 3.4, 0.35, 0.9, 0.4, 0xc88f22], [-W * 0.15, q, z + 3.6, 0.9, 0.55, 0.7, 0x5c6468]);
      } else if (k === 1) { // трансформатор
        o.push([0, q, z, W * 0.8, 1.7, len * 0.4, 0x7d8c8f]);
        for (let i = 0; i < 8; i++) o.push([0, q + 0.15, z - len * 0.18 + i * len * 0.052, W * 1.02, 1.3, 0.12, 0x64757a]);
        for (let i = -1; i <= 1; i++) o.push([i * 0.6, q + 1.7, z, 0.24, 0.6, 0.24, 0xa5532f], [i * 0.6, q + 2.3, z, 0.12, 0.2, 0.12, CHROME]);
      } else if (k === 2) { // лопасть ветряка / балки
        for (let i = 0; i < 6; i++) o.push([0, q + i * 0.24, z, W * (0.9 - i * 0.12), 0.24, len * (0.95 - i * 0.1), i % 2 ? 0xe9ebe6 : 0xdadfdb]);
      } else { // турбина
        o.push([0, q, z, W * 0.6, 0.4, len * 0.6, WOOD]);
        for (let i = 0; i < 5; i++) { const s = [1.1, 1.6, 2, 1.7, 1.2][i]; o.push([0, q + 0.35 - s / 2, z + (i - 2) * len * 0.11, W * 0.42 * s, s, len * 0.09, i % 2 ? 0x9fa9ab : 0xc3c9c8]); } // кольца в ложементе
      }
      for (const s of [-1, 1]) for (let i = 0; i < 8; i++) o.push([s * W * 0.55, y + 0.08, zf - (len * (i + 0.5)) / 8, 0.06, 0.2, len / 16, i % 2 ? 0xf2c230 : DARK]);
      for (let i = 0; i < 6; i++) o.push([-W * 0.45 + i * W * 0.18, y + 0.08, zb - 0.03, W * 0.14, 0.2, 0.06, i % 2 ? 0xf2c230 : RED]);
      return;
    }
  }
}

const KIND: Record<string, string> = {
  moto: "box", caddy: "box", minivan: "box", van: "box", bread: "box", post: "box", box_m: "box", tent: "tent", pickup: "flat", flat_s: "flat", flat_m: "flat",
  fridge_s: "fridge", fridge_m: "fridge", dump_s: "tilt", dump_m: "tilt", dump_xl: "tilt", grain: "bulk", milk: "tank", fuel: "tank", gas: "tank", garbage: "garbage",
  crane: "flat", tow: "cars", log: "logs", cont_r: "cont", mixer: "mixer", semi_tent: "tent", semi_fridge: "fridge", semi_tank: "tank", semi_cont: "cont",
  semi_cars: "cars", semi_log: "logs", semi_dump: "bulk", semi_low: "heavy", semi_mod: "heavy",
};

export function buildVehicle(m: Model): VehicleShape {
  const { body: B, brand } = m;
  const o: Box[] = [], wh: Wheel[] = [];
  const W = B.w, L = B.l, r = B.r, front = L / 2, back = -L / 2, big = B.cap >= 4;
  const kind = KIND[B.id];
  const c = m.color, a = brand.a;
  const floor = r * 1.25;
  const hitch = back + 1.2;
  let part: Part | undefined;
  let trailer: Box[] | undefined;

  if (B.id === "moto") {
    // трёхколёсный мотогрузовик
    o.push([0, floor * 0.8, 0.8, 0.7, 0.5, 1.4, c], [0, floor + 0.3, 1.2, 0.95, 0.5, 0.1, GLASS], [0, floor + 0.1, 1.28, 0.95, 0.24, 0.12, c]);
    o.push([0, floor + 0.05, 1.4, 0.24, 0.24, 0.12, LAMP, 1], [0, floor + 0.32, 0.95, 1.1, 0.07, 0.07, DARK], [0, floor + 0.12, 0.45, 0.6, 0.16, 0.55, DARK]);
    if (brand.cab % 2) o.push([0, floor + 1.12, 0.75, 1.15, 0.07, 1.2, a], [-0.5, floor + 0.3, 1.2, 0.06, 0.82, 0.06, DARK], [0.5, floor + 0.3, 1.2, 0.06, 0.82, 0.06, DARK]);
    cargo(o, brand.grille > 1 ? "flat" : "box", m, 0.1, 1.7, floor, W, 0.95 + brand.stripe * 0.06);
    tail(o, W, back, floor);
    wh.push({ x: 0, y: r, z: 1.2, r, w: 0.2, t: 0 });
    wheels(wh, W, r, [-0.95], 0, false);
  } else if (B.id === "caddy" || B.id === "minivan" || B.id === "van" || B.id === "pickup") {
    // легковое основание: капот + салон
    const H = B.h - r * 0.9, y = r * 0.9, hood = brand.cab === 0 ? L * 0.12 : L * (0.16 + (brand.cab % 3) * 0.02);
    const pick = B.id === "pickup";
    o.push([0, y, 0, W, H * 0.42, L, c]);
    lights(o, W, front, y + 0.22, brand.grille, c, H);
    const cabL = pick ? L * (brand.cab === 4 ? 0.42 : 0.32) : L - hood - 0.05;
    const zc = front - hood - cabL / 2 - (pick ? 0.25 : 0);
    if (pick) {
      o.push([0, y + H * 0.42, front - hood * 0.9, W * 0.92, H * 0.1, hood * 1.7, shade(c, 0.94)]);
      o.push([0, y + H * 0.42, zc, W * 0.92, H * 0.42, cabL, GLASS], [0, y + H * 0.84, zc, W * 0.9, H * 0.12, cabL * 0.94, c]);
      for (const s of [-1, 1]) for (const e of [-0.47, 0, 0.47]) o.push([s * W * 0.44, y + H * 0.42, zc + e * cabL, 0.12, H * 0.44, 0.11, c]);
      const zf = zc - cabL / 2 - 0.05, len = zf - back;
      o.push([0, y + H * 0.43, zf - len / 2, W * 0.8, 0.04, len * 0.94, DARK]);
      for (const s of [-1, 1]) o.push([s * W * 0.46, y + H * 0.42, zf - len / 2, W * 0.08, H * 0.16, len, c]);
      o.push([0, y + H * 0.42, back + 0.05, W, H * 0.16, 0.1, c]);
      const q = rng(m.id);
      for (let i = 0; i < 2 + brand.stripe; i++) o.push([(q() - 0.5) * W * 0.4, y + H * 0.46, zf - 0.4 - q() * (len - 0.8), 0.6, 0.3 + q() * 0.35, 0.55, [WOOD, 0x4f7f86, 0xc79a5f, 0xb5654a][i % 4]]);
    } else {
      const col = c;
      o.push([0, y + H * 0.42, zc - 0.05, W * 0.96, H * 0.58, cabL - 0.1, col]);
      o.push([0, y + H * 0.45, zc + cabL / 2 - 0.35, W * 0.985, H * 0.33, 0.78, GLASS], [0, y + H * 0.46, zc + cabL / 2 - 0.08, W * 0.86, H * 0.36, 0.14, GLASS]);
      for (const s of [-1, 1]) {
        o.push([s * W * 0.455, y + H * 0.42, zc + cabL / 2 - 0.1, 0.12, H * 0.42, 0.18, col]);
        o.push([s * W * 0.485, y + 0.1, zc + cabL / 2 - 0.95, 0.04, H * 0.8, 0.04, shade(col, 0.6)], [s * W * 0.49, y + H * 0.36, zc - cabL * 0.1, 0.05, 0.07, cabL * 0.5, shade(col, 0.6)]);
        o.push([s * (W / 2 + 0.11), y + H * 0.45, zc + cabL / 2 - 0.2, 0.16, 0.24, 0.1, DARK]);
      }
      if (B.id === "minivan") o.push([0, y + H * 0.48, zc - cabL * 0.18, W * 0.98, H * 0.28, cabL * 0.36, GLASS]);
      const st = brand.stripe;
      if (st === 0) o.push([0, y + H * 0.5, zc - cabL * 0.18, W * 0.99, H * 0.3, cabL * 0.32, a]);
      if (st === 1) o.push([0, y + H * 0.22, 0, W + 0.03, H * 0.09, L * 0.98, a]);
      if (st === 2) o.push([0, y, 0, W + 0.03, H * 0.14, L * 0.98, a]);
      if (st === 3) o.push([0, y + H * 0.42, zc - cabL * 0.3, W * 0.99, H * 0.58, cabL * 0.2, a]);
      if (brand.roof === 4 || brand.roof === 1) {
        for (const e of [-0.3, 0, 0.3]) o.push([0, y + H, zc + e * cabL, W * 0.8, 0.07, 0.08, CHROME]);
        if (brand.roof === 1) o.push([0, y + H + 0.06, zc - 0.1, W * 0.5, 0.2, cabL * 0.6, WOOD]);
      }
      o.push([0, y + H * 0.45, back + 0.02, W * 0.82, H * 0.34, 0.08, GLASS], [0, y + 0.1, back - 0.02, 0.05, H * 0.78, 0.05, DARK]);
    }
    // детали лёгкой ветки
    o.push([0, y + 0.02, front - 0.03, W * 0.98, 0.24, 0.14, DARK]);
    for (const s of [-1, 1]) {
      o.push([s * (W / 2 + 0.01), y + 0.02, 0, 0.05, 0.15, L * 0.66, DARK]);
      for (const zz of [front - hood - 0.12, zc - cabL * 0.08]) o.push([s * (W / 2 + 0.01), y + 0.1, zz, 0.05, H * 0.8, 0.07, shade(c, 0.55)]);
      o.push([s * (W * 0.48 + 0.01), y + H * 0.52, zc + cabL * 0.18, 0.08, 0.07, 0.28, CHROME]);
      o.push([s * W * 0.24, y + H * 0.47, zc + cabL / 2 + 0.05, W * 0.4, 0.05, 0.05, DARK]);
    }
    if (B.id !== "pickup") o.push([0, y + H + 0.02, zc - cabL * 0.32, 0.05, 0.13, 0.3, DARK]);
    tail(o, W, back, y + 0.3);
    o.push([0, y - 0.04, back - 0.02, W * 0.98, 0.18, 0.14, DARK]);
    for (const s of [-1, 1]) for (const e of [1, -1]) o.push([s * (W / 2 - 0.03), y - 0.02, e * L * 0.31, 0.12, r * 1.2, r * 2.4, DARK]);
    wheels(wh, W + 0.06, r, [L * 0.31, -L * 0.31], 0, false);
  } else {
    // грузовое шасси
    for (const s of [-1, 1]) o.push([s * W * 0.17, floor - 0.2, 0, 0.16, 0.24, L * 0.97, DARK]);
    o.push([0, floor - 0.18, 0, W * 0.3, 0.1, L * 0.9, 0x31363a]);
    const semi = !!B.trailer;
    const cabH = semi ? B.h - floor - (brand.cab === 1 ? 0.65 : 0.15) : Math.min(B.h - floor, big ? 2.35 : 1.75) * (0.94 + (brand.cab % 3) * 0.03);
    const zr = cab(o, m, front, W, floor - 0.1, cabH, big);
    // баки, аккумуляторы, брызговики
    const midZ = semi ? zr - 0.75 : (zr + back) / 2 + 0.4;
    o.push([W * 0.32, Math.max(floor - 0.42, 0.03), midZ, W * 0.24, 0.46, semi ? 1 : 1.3, brand.grille > 1 ? CHROME : DARK], [-W * 0.32, Math.max(floor - 0.36, 0.03), midZ, W * 0.24, 0.4, 0.8, 0x3a4044]);
    if (!semi && brand.cab !== 1) o.push([W / 2 + 0.04, floor, B.id === "crane" ? zr - 0.02 : zr - 0.28, 0.15, cabH + 0.55, 0.15, CHROME], [W / 2 + 0.04, floor + cabH + 0.5, B.id === "crane" ? zr - 0.02 : zr - 0.28, 0.17, 0.12, 0.17, DARK]); // выхлоп за кабиной
    const len = zr - 0.12 - back, H = B.h - floor;
    const axF = front - (brand.cab === 2 ? 0.95 : 0.85) * (big ? 1.1 : 0.9);
    const zs = [axF];
    if (B.axles === 4 && !semi) zs.push(axF - r * 2.3);
    const rear = B.axles === 2 ? [back + L * 0.2] : [back + r * 1.5, back + r * 3.7];
    zs.push(...rear);
    if (B.axles === 4 && semi) zs.push(back + r * 5.9);
    wheels(wh, W, r, zs, 0);
    for (const z of zs) if (kind !== "tilt" || z > zr) for (const s of [-1, 1]) { o.push([s * W * 0.33, r * 2.06, z - r * 0.25, W * 0.36, 0.08, r * 2.7, DARK]); if (r * 2.06 > floor + 0.3) o.push([s * W * 0.2, floor + 0.2, z, 0.08, r * 2.06 - floor - 0.2, 0.1, DARK]); } // брызговик с креплением к раме
    o.push([W * 0.32, Math.max(floor - 0.44, 0.03), midZ - 0.35, W * 0.26, 0.5, 0.09, DARK], [W * 0.32, Math.max(floor - 0.44, 0.03), midZ + 0.35, W * 0.26, 0.5, 0.09, DARK]); // ремни бака
    const barZ0 = axF - 0.9, barZ1 = rear[0] + 0.9;
    if (barZ1 > barZ0 + 0.6 && !semi) for (const s of [-1, 1]) o.push([s * (W / 2 - 0.04), Math.max(floor - 0.3, 0.02), (barZ0 + barZ1) / 2, 0.08, 0.12, barZ1 - barZ0, CHROME]); // боковая защита
    o.push([0, Math.max(floor - 0.52, 0.2), back + 1.1, r * 1.6, 0.34, r * 1.6, DARK]); // запасное колесо
    o.push([0, Math.max(floor - 0.35, 0.05), back + 0.02, W * 0.85, 0.13, 0.09, CHROME]); // задний бампер
    for (const s of [-1, 1]) o.push([s * W * 0.42, 0.03, rear[rear.length - 1] - r * 1.45, W * 0.17, Math.max(r * 1.15, floor + 0.02, r * 2.03), 0.06, DARK]); // брызговики до платформы/брызговика-крыла

    if (semi) {
      const T = B.trailer!, t: Box[] = [];
      trailer = t;
      o.push([0, floor, hitch, 1.1, 0.14, 1.2, 0x3a4044], [0, floor + 0.05, zr - 0.2, W * 0.7, 0.9, 0.08, 0x4a5055]);
      o.push([0.3, floor + 0.7, zr - 0.35, 0.07, 0.07, 0.6, RED], [-0.3, floor + 0.7, zr - 0.35, 0.07, 0.07, 0.6, 0x2f6ea3]);
      tail(o, W, back, floor - 0.1);
      const low = kind === "heavy", ty = low ? 0.72 : floor + 0.2, tH = 3.95 - ty;
      if (low) {
        t.push([0, floor + 0.14, -0.5, W * 0.6, 0.35, 2.3, a], [0, ty, -1.7, W * 0.6, floor + 0.5 - ty, 0.4, a]);
        cargo(t, "heavy", m, -1.8, T - 2.4, ty, W, tH);
      } else {
        for (const s of [-1, 1]) t.push([s * W * 0.18, ty - 0.24, 0.6 - T / 2, 0.14, 0.24, T * 0.96, DARK]);
        cargo(t, kind, m, 0.55, T, ty, W + 0.05, Math.min(tH, kind === "bulk" ? 1.7 : kind === "logs" ? 2.4 : 2.75));
        for (const s of [-1, 1]) t.push([s * W * 0.21, 0.25, -2.4, 0.18, ty - 0.4, 0.16, CHROME], [s * W * 0.42, ty - 0.55, -T * 0.42, 0.08, 1.3, T * 0.3, 0x4a5055]);
      }
      tail(t, W, 0.6 - T, ty + 0.16);
      const n = B.id === "semi_mod" ? 7 : 3, tr = low ? 0.34 : r * 0.94;
      const zt = Array.from({ length: n }, (_, i) => 0.6 - T + tr * 1.6 + i * tr * (low ? 2.6 : 2.3));
      wheels(wh, W, tr, zt, 1);
    } else if (kind === "mixer") {
      o.push([0, floor, zr - len / 2, W * 0.7, 0.2, len, shade(c, 0.7)], [0, floor + 0.2, zr - 0.5, W * 0.7, 1.2, 0.4, a]);
      o.push([0, floor + 0.2, back + 0.14, W * 0.5, 2.1, 0.2, a], [0, floor + 2, back + 0.2, 0.9, 0.5, 0.7, shade(a, 0.8)], [0, floor + 0.7, back - 0.05, 0.4, 0.12, 1, CHROME]);
      o.push([-W * 0.42, floor - 0.15, zr - len * 0.4, 0.35, 0.55, len * 0.5, CHROME]); // водяной бак
      o.push([0, floor + 1.35, back + 0.32, W * 0.44, 0.35, 0.5, shade(a, 0.85)]); // загрузочный лоток
      for (const s of [-1, 1]) o.push([s * (W * 0.27), floor + 0.2, back + 0.14, 0.1, 1.9, 0.1, DARK]);
      const b: Box[] = [], n = 7, dl = len - 1.5;
      for (let i = 0; i < n; i++) {
        const s = [0.75, 1.25, 1.6, 1.75, 1.6, 1.25, 0.85][i], z = dl / 2 - (dl * (i + 0.5)) / n, cc = i % 2 ? c : 0xeceae2;
        b.push([0, 0, z, s * 0.62, s, dl / n, cc], [0, 0, z, s, s * 0.62, dl / n, cc], [0, 0, z, s * 0.86, s * 0.86, dl / n - 0.02, shade(cc, 0.95)]); // барабан центрирован на оси вращения
        b.push([s * 0.45, 0, z, 0.2, 0.2, dl / n, a]);
      }
      part = { kind: "spin", pivot: [0, floor + 1.45, zr - len / 2 - 0.05], boxes: b };
      tail(o, W, back, floor - 0.1);
    } else if (kind === "garbage") {
      o.push([0, floor, zr - 0.1 - (len - 1.6) / 2, W, H * 0.92, len - 1.6, c], [0, floor + H * 0.92, zr - 0.1 - (len - 1.6) / 2, W * 0.8, 0.1, len - 1.9, shade(c, 0.85)]);
      for (let i = 0; i < 5; i++) o.push([0, floor + 0.1, zr - 0.35 - i * ((len - 2) / 4.4), W + 0.05, H * 0.8, 0.12, shade(c, 0.8)]);
      o.push([0, floor + 0.3, back + 0.85, W * 0.96, H * 0.72, 1.4, a], [0, floor + 0.35, back + 0.12, W * 0.8, H * 0.4, 0.2, DARK]);
      for (const s of [-1, 1]) o.push([s * W * 0.44, floor + 0.1, back + 0.05, 0.12, H * 0.55, 0.14, CHROME], [s * W * 0.25, floor - 0.15, back - 0.35, 0.7, 0.95, 0.6, 0x4d7d5f], [s * W * 0.25, floor + 0.8, back - 0.35, 0.76, 0.1, 0.66, 0x2f5a44]);
      for (const s of [-1, 1]) o.push([s * W * 0.44, floor + 0.25, back + 0.75, 0.1, 1.1, 0.5, a]);
      o.push([0, floor + 0.35, back + 0.12, W * 0.9, 0.14, 0.06, RED]);
      tail(o, W, back, floor - 0.1);
    } else {
      let zf = zr - 0.12, l2 = len;
      if (B.id === "crane") {
        zf -= 1.1; l2 -= 1.1;
        o.push([0, floor, zf + 0.55, 0.9, 0.9, 0.8, a], [0, floor - 0.2, zf + 0.5, W * 1.02, 0.2, 0.3, DARK]);
        for (const s of [-1, 1]) o.push([s * (W / 2 + 0.14), floor - 0.18, zf + 0.55, 0.5, 0.16, 0.34, a], [s * (W / 2 + 0.34), Math.max(floor - 0.3, 0.06), zf + 0.55, 0.26, 0.12, 0.3, DARK]);
        part = { kind: "sway", pivot: [0, floor + 0.9, zf + 0.55], boxes: [[0, 0, 0, 0.45, 1.5, 0.45, a], [0, 1.4, -1.7, 0.3, 0.34, 3.8, a], [0, 1.44, -4.2, 0.2, 0.24, 1.6, CHROME], [0, 0.5, -4.8, 0.05, 1, 0.05, DARK], [0, 0.25, -4.8, 0.28, 0.28, 0.28, AMBER]] };
      }
      const p = cargo(o, kind, m, zf, l2, floor + 0.05, W, kind === "logs" ? 2.3 : kind === "tilt" ? Math.min(H * 0.62, 2) : kind === "bulk" ? 1.7 : H - 0.05);
      part = part ?? p;
      tail(o, W, back, floor - 0.1);
    }
    if (!part && brand.roof === 3) {
      const zTop = front - (brand.cab === 2 ? 1.7 : 0.5);
      const yt = o.filter((q) => Math.abs(q[2] - zTop) < q[5] / 2 && Math.abs(q[0]) < 0.2).reduce((s, q) => Math.max(s, q[1] + q[4]), 0);
      part = { kind: "beacon", pivot: [0, yt, zTop], boxes: [[0, 0, 0, 0.22, 0.2, 0.22, AMBER, 1], [0, 0.05, 0.12, 0.12, 0.1, 0.05, 0xfff0c2, 1], [0, 0.2, 0, 0.26, 0.05, 0.26, DARK]] };
    }
  }
  return { body: o, trailer, hitch, part, wheels: wh };
}

/** Легковая машина или автобус для городского трафика. Смотрит в +Z, как buildVehicle. */
export function buildPassengerVehicle(pm: PassengerModel): VehicleShape {
  const A = pm.arch, c = pm.color, W = A.w, L = A.l, r = A.r, front = L / 2, back = -L / 2;
  const o: Box[] = [], wh: Wheel[] = [];
  const y = r * 0.85, bodyH = A.h - y;
  let tailY = y + 0.3, roofY = y + bodyH;
  const glassBand = (yc: number, zc: number, len: number, hgt: number) => {
    o.push([0, yc, zc, W * 0.94, hgt, len, GLASS]);
    for (const s of [-1, 1]) for (const f of [-0.5, 0.5]) o.push([s * (W / 2 - 0.02), yc, zc + f * (len - 0.14), 0.08, hgt, 0.14, c]); // угловые стойки
  };
  const pillars = (yc: number, zA: number, zB: number, hgt: number) => {
    for (const s of [-1, 1]) for (const z of [zA, (zA + zB) / 2, zB]) o.push([s * (W / 2 - 0.05), yc, z, 0.12, hgt, 0.14, c]);
  };
  const mirrors = (yc: number, z: number) => {
    for (const s of [-1, 1]) o.push([s * (W / 2 + 0.05), yc, z, 0.12, 0.16, 0.07, DARK]);
  };
  switch (A.id) {
    case "sedan": {
      o.push([0, y, 0, W, bodyH * 0.62, L * 0.98, c]);
      lights(o, W, front, y + 0.18, 1, c, A.h);
      const cabZ = 0.25, cabL = L * 0.46;
      o.push([0, y + bodyH * 0.62, front - 0.85, W * 0.9, 0.14, 1.15, shade(c, 0.94)]); // капот
      glassBand(y + bodyH * 0.62, cabZ, cabL, bodyH * 0.42);
      pillars(y + bodyH * 0.62, cabZ + cabL / 2 - 0.08, cabZ - cabL / 2 + 0.08, bodyH * 0.42);
      o.push([0, y + bodyH * 0.62, front - 1.02, W * 0.88, bodyH * 0.3, 0.16, GLASS]); // лобовое (ступенька)
      o.push([0, y + bodyH * 1.04, cabZ, W * 0.92, 0.09, cabL * 0.94, c]); // крыша
      o.push([0, y + bodyH * 0.62, back + 0.5, W * 0.94, 0.12, 0.95, shade(c, 0.92)]); // крышка багажника
      roofY = y + bodyH * 1.13;
      mirrors(y + bodyH * 0.78, front - 1.15);
      break;
    }
    case "coupe": {
      o.push([0, y, 0, W, bodyH * 0.6, L * 0.98, c]);
      lights(o, W, front, y + 0.18, 1, c, A.h);
      o.push([0, y + bodyH * 0.6, front - 0.8, W * 0.9, 0.12, 1.0, shade(c, 0.94)]);
      glassBand(y + bodyH * 0.6, 0.35, L * 0.36, bodyH * 0.34);
      o.push([0, y + bodyH * 0.94, 0.35, W * 0.92, 0.09, L * 0.34, c]);
      o.push([0, y + bodyH * 0.6, back + 0.55, W * 0.94, 0.1, 0.9, shade(c, 0.92)]);
      roofY = y + bodyH * 1.03;
      mirrors(y + bodyH * 0.72, front - 1.05);
      break;
    }
    case "hatch": {
      o.push([0, y, 0, W, bodyH * 0.62, L * 0.98, c]);
      lights(o, W, front, y + 0.18, 1, c, A.h);
      const cabL = L * 0.58;
      glassBand(y + bodyH * 0.62, -0.25, cabL, bodyH * 0.44);
      pillars(y + bodyH * 0.62, front - 1.05, -0.25 - cabL / 2 + 0.08, bodyH * 0.44);
      o.push([0, y + bodyH * 0.62, front - 1.0, W * 0.88, bodyH * 0.3, 0.16, GLASS]);
      o.push([0, y + bodyH * 1.06, front - 1.25, W * 0.92, 0.09, cabL * 0.9, c]);
      o.push([0, y + bodyH * 0.78, -0.25 - cabL / 2 + 0.05, W * 0.9, bodyH * 0.3, 0.1, GLASS]); // заднее стекло
      roofY = y + bodyH * 1.15;
      mirrors(y + bodyH * 0.8, front - 1.15);
      break;
    }
    case "wagon": {
      o.push([0, y, 0, W, bodyH * 0.62, L * 0.98, c]);
      lights(o, W, front, y + 0.18, 1, c, A.h);
      const cabL = L * 0.62;
      glassBand(y + bodyH * 0.62, -0.3, cabL, bodyH * 0.44);
      pillars(y + bodyH * 0.62, front - 1.05, -0.3 - cabL / 2 + 0.08, bodyH * 0.44);
      o.push([0, y + bodyH * 1.06, -0.3, W * 0.92, 0.09, cabL * 0.92, c]);
      o.push([0, y + bodyH * 0.68, -0.3 - cabL / 2 + 0.04, W * 0.86, bodyH * 0.36, 0.08, GLASS]);
      roofY = y + bodyH * 1.15;
      mirrors(y + bodyH * 0.8, front - 1.15);
      break;
    }
    case "suv":
    case "cross": {
      const tall = A.id === "suv";
      o.push([0, y, 0, W, bodyH * 0.52, L * 0.98, c]);
      lights(o, W, front, y + 0.2, 1, c, A.h);
      o.push([0, y + bodyH * 0.52, front - 0.75, W * 0.92, 0.12, 1.0, shade(c, 0.94)]);
      const cabL = L * (tall ? 0.66 : 0.6);
      glassBand(y + bodyH * 0.52, -0.3, cabL, bodyH * 0.4);
      pillars(y + bodyH * 0.52, front - 1.15, -0.3 - cabL / 2 + 0.08, bodyH * 0.4);
      o.push([0, y + bodyH * 0.92, -0.3, W * 0.94, 0.1, cabL * 0.94, c]);
      for (const s of [-1, 1]) {
        o.push([s * (W / 2 - 0.06), y + bodyH * 0.98, -0.3, 0.08, 0.08, cabL * 0.9, DARK]); // рейлинги
        o.push([s * (W / 2 - 0.02), y + 0.08, 0, 0.14, 0.12, L * 0.44, DARK]); // подножка между колёсами
      }
      if (tall) o.push([0, y + bodyH * 0.45, back - 0.1, 0.72, 0.72, 0.2, DARK]); // запаска
      tailY = y + 0.38;
      roofY = y + bodyH * 1.02;
      mirrors(y + bodyH * 0.68, front - 1.3);
      break;
    }
    case "minivan": {
      o.push([0, y, 0, W, bodyH * 0.5, L * 0.98, c]);
      lights(o, W, front, y + 0.2, 1, c, A.h);
      const cabL = L * 0.72;
      o.push([0, y + bodyH * 0.5, front - 0.7, W * 0.92, 0.14, 0.9, shade(c, 0.94)]);
      glassBand(y + bodyH * 0.5, -0.55, cabL, bodyH * 0.42);
      pillars(y + bodyH * 0.5, front - 1.1, -0.55 - cabL / 2 + 0.1, bodyH * 0.42);
      o.push([0, y + bodyH * 0.92, -0.45, W * 0.94, 0.1, cabL * 0.95, c]);
      o.push([0, y + bodyH * 0.6, -0.55 - cabL / 2 + 0.04, W * 0.88, bodyH * 0.34, 0.08, GLASS]);
      tailY = y + 0.36;
      roofY = y + bodyH * 1.02;
      mirrors(y + bodyH * 0.66, front - 1.25);
      break;
    }
    case "pickupP": {
      o.push([0, y, 0, W, bodyH * 0.48, L * 0.98, c]);
      lights(o, W, front, y + 0.2, 1, c, A.h);
      const cabL = L * 0.4, cabZ = front - 1.35 - cabL / 2;
      o.push([0, y + bodyH * 0.48, front - 0.95, W * 0.92, 0.14, 1.1, shade(c, 0.94)]);
      glassBand(y + bodyH * 0.48, cabZ, cabL, bodyH * 0.4);
      o.push([0, y + bodyH * 0.88, cabZ, W * 0.94, 0.1, cabL * 0.95, c]);
      const zf = cabZ - cabL / 2 - 0.05, blen = zf - back;
      o.push([0, y + bodyH * 0.3, zf - blen / 2, W * 0.82, 0.08, blen * 0.94, DARK]); // пол кузова
      for (const s of [-1, 1]) o.push([s * (W / 2 - 0.08), y + bodyH * 0.42, zf - blen / 2, 0.14, bodyH * 0.3, blen, c]);
      o.push([0, y + bodyH * 0.42, back + 0.07, W, bodyH * 0.3, 0.12, c]);
      roofY = y + bodyH * 0.98;
      mirrors(y + bodyH * 0.66, front - 1.45);
      break;
    }
    case "vanP": {
      o.push([0, y, front - 0.55, W, bodyH * 0.42, 1.1, c]); // капот
      lights(o, W, front, y + 0.2, 1, c, A.h);
      const zf = front - 1.1, bx = (zf + back) / 2, blen = zf - back;
      o.push([0, y, bx, W, bodyH * 0.92, blen, shade(c, 0.96)]);
      o.push([0, y + bodyH * 0.6, zf - 0.35, W * 0.9, bodyH * 0.3, 0.6, GLASS]); // лобовое + передние окна
      for (const s of [-1, 1]) for (let i = 0; i < 3; i++) o.push([s * (W / 2 - 0.02), y + bodyH * 0.62, zf - 1.1 - i * 1.3, 0.08, bodyH * 0.26, 0.95, GLASS]);
      o.push([0, y + bodyH * 0.25, bx, W + 0.03, 0.16, blen * 0.96, shade(c, 0.7)]); // поясная полоса
      tailY = y + 0.36;
      roofY = y + bodyH * 0.92;
      mirrors(y + bodyH * 0.68, zf - 0.2);
      break;
    }
    case "bus":
    case "coach": {
      const coach = A.id === "coach";
      o.push([0, y, 0, W, bodyH * 0.42, L * 0.99, c]);
      lights(o, W, front, y + 0.28, 1, c, A.h);
      const winY = y + bodyH * 0.46, winH = bodyH * (coach ? 0.34 : 0.3);
      o.push([0, y + bodyH * 0.42, 0, W * 0.98, bodyH * 0.5, L * 0.99, shade(c, 1.02)]);
      // полоса окон: сегменты со стойками между ними
      const seg = L / 9;
      for (let i = 0; i < 9; i++) {
        const z = front - seg * (i + 0.5);
        for (const s of [-1, 1]) o.push([s * (W / 2 - 0.03), winY, z, 0.1, winH, seg * 0.78, GLASS]);
      }
      o.push([0, winY, front - 0.04, W * 0.9, winH * 1.15, 0.1, GLASS]); // лобовое
      o.push([0, winY + winH * 0.85, front - 0.04, W * 0.46, 0.3, 0.12, DARK, 0.5]); // табло
      o.push([0, y + bodyH * 0.2, 0, W + 0.03, 0.3, L * 0.99, shade(c, 0.72)]); // юбка
      for (const s of [-1, 1]) o.push([s * (W / 2 - 0.03), y + bodyH * 0.2, 0, 0.08, 0.14, L * 0.96, CHROME]);
      // двери справа
      o.push([W / 2 - 0.02, y + 0.05, front - 1.5, 0.08, bodyH * 0.78, 1.2, DARK]);
      if (!coach) o.push([W / 2 - 0.02, y + 0.05, 0.4, 0.08, bodyH * 0.78, 1.2, DARK]);
      o.push([0, y + bodyH * 0.92, -0.5, W * 0.5, 0.16, L * 0.42, shade(c, 0.88)]);
      for (let i = 0; i < 4; i++) o.push([0, y + 0.55 + i * 0.22, back + 0.02, W * 0.66, 0.1, 0.07, DARK]);
      o.push([W / 2 + 0.01, winY + winH * 0.62, front - 1.5, 0.06, 0.3, 1.1, DARK, 0.4]);
      for (const s of [-1, 1]) o.push([s * W * 0.24, winY + 0.08, front + 0.03, 0.62, 0.06, 0.05, DARK]);
      tailY = y + 0.42;
      roofY = y + bodyH * 0.92;
      mirrors(winY + 0.1, front - 0.3);
      break;
    }
  }
  // общие детали: бамперы, порог, кромки арок, швы дверей и ручки, выхлоп
  o.push([0, y + 0.04, front - 0.05, W * 0.98, 0.26, 0.16, DARK]);
  o.push([0, y + 0.04, back - 0.11, W * 0.98, 0.26, 0.16, DARK]);
  o.push([0, y - 0.02, 0, W * 1.0, 0.14, L * 0.6, DARK]);
  const busLike0 = A.id === "bus" || A.id === "coach";
  for (const s of [-1, 1]) {
    for (const e of [1, -1]) o.push([s * (W / 2 + 0.01), y + r * 1.18, e * L * (busLike0 ? 0.33 : 0.31), 0.06, 0.14, r * 2.3, DARK]);
    if (!busLike0 && A.id !== "vanP") {
      for (const zz of [L * 0.16, -L * 0.24]) o.push([s * (W / 2 + 0.005), y + 0.12, zz, 0.04, bodyH * 0.52, 0.06, shade(c, 0.55)]);
      for (const zz of [L * 0.24, -L * 0.16]) o.push([s * (W / 2 + 0.03), y + bodyH * 0.4, zz, 0.06, 0.07, 0.26, CHROME]);
    }
  }
  if (busLike0) for (const s of [-1, 1]) o.push([s * W * 0.34, y - 0.02, back - 0.16, 0.18, 0.13, 0.24, CHROME]);
  else o.push([W * 0.32, y - 0.02, back - 0.14, 0.16, 0.12, 0.22, CHROME]);
  if (!busLike0 && A.id !== "vanP" && A.id !== "minivan") o.push([0, roofY - 0.05, -L * 0.05, 0.05, 0.16, 0.34, DARK]);
  if (pm.taxi) for (const s of [-1, 1]) for (let i = 0; i < 8; i++) o.push([s * (W / 2 + 0.01), y + 0.3, front - 1.15 - i * 0.42, 0.05, 0.18, 0.24, 0x23272a]);
  if (pm.taxi) o.push([0, roofY, front - L * 0.22, 0.52, 0.2, 0.3, 0xffd34d, 1]); // шашка такси
  tail(o, W, back, tailY);
  for (const s of [-1, 1]) for (const e of [1, -1]) o.push([s * (W / 2 - 0.03), y - 0.02, e * L * 0.31, 0.12, r * 1.25, r * 2.3, DARK]);
  const busLike = A.id === "bus" || A.id === "coach";
  wheels(wh, W + 0.06, r, [busLike ? L * 0.33 : L * 0.31, busLike ? -L * 0.33 : -L * 0.31], 0, busLike);
  return { body: o, hitch: 0, wheels: wh };
}
