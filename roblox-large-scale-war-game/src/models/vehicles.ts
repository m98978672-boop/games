import type { Team } from '../data/factions';
import type { Shape, VehicleDef } from '../data/vehicles';
import { W, type GunShape } from '../data/weapons';
import { Kit, type VModel } from './kit';

/* ================= общие узлы ================= */

export function crew(k: Kit, x: number, y: number, z: number) {
  k.box(x, y, z, 0.44, 0.46, 0.3, 'u');
  k.box(x, y + 0.46, z, 0.26, 0.24, 0.26, 'n');
  k.box(x, y + 0.65, z, 0.36, 0.15, 0.36, 'h');
}

function wheel(k: Kit, i: number, z: number, x: number, r: number, w: number, y = r) {
  k.on(`wheel${i}`, [0, y, z]);
  for (const sx of x === 0 ? [0] : [x, -x]) {
    k.oct('x', sx, y, z, r, w, 'k');
    k.box(sx + Math.sign(sx) * 0.03, y - r * 0.55, z, w + 0.02, r * 1.1, r * 0.34, 'd');
  }
  k.on('hull');
}

/** Гусеничный корпус. Гранит гранёный с экранами, Степь с бочками и бревном. */
function tracked(k: Kit, f: Team, L: number, Wd: number, H: number, s: Shape) {
  const tw = Math.max(0.42, Wd * 0.17), tx = Wd / 2 - tw / 2, r = 0.36, n = s.rw ?? Math.max(4, Math.round(L / 1.45));
  k.on('hull');
  k.pair(tx, 0.02, 0, tw, 0.4, L * 0.74, 'k').pair(tx, 0.3, 0, tw, 0.6, L * 0.98, 'k');
  k.box(0, 0.38, -0.02 * L, Wd - tw * 2, 0.62, L * 0.92, 'd');
  k.box(0, 0.88, -0.04 * L, Wd, H - 0.88, L * 0.84, 'p');
  k.box(0, 0.6, L * 0.44, Wd - tw * 2, 0.42, L * 0.1, 'p');
  k.box(0, 0.92, L * 0.41, Wd * 0.98, (H - 0.92) * 0.55, L * 0.1, 'c');
  k.pair(tx, 0.9, 0, tw + 0.08, 0.08, L, 'd');
  k.box(0, H, -L * 0.32, Wd * 0.6, 0.07, L * 0.2, 'd');
  k.pair(Wd * 0.3, H - 0.3, L * 0.465, 0.22, 0.16, 0.08, 'l');
  k.pair(Wd * 0.26, 0.98, -L * 0.475, 0.36, 0.22, 0.12, 'm');
  if (s.sk) {
    for (let i = 0; i < 4; i++) k.pair(Wd / 2 + 0.06, 0.42, L * (-0.33 + 0.22 * i), 0.08, 0.56, L * 0.21, i % 2 ? 'c' : 'p');
  }
  if (s.era) for (const x of [0.17, 0.4]) k.pair(Wd * x, H - 0.14, L * 0.36, Wd * 0.19, 0.2, 0.42, 'l');
  if (f === 0) {
    k.pair(Wd / 2 + 0.03, H - 0.42, -L * 0.24, 0.05, 0.3, 0.6, 'a');
  } else {
    if (s.dr) k.oct('x', Wd * 0.23, H * 0.84, -L * 0.53, 0.29, Wd * 0.4, 's').oct('x', -Wd * 0.23, H * 0.84, -L * 0.53, 0.29, Wd * 0.4, 's');
    else k.box(0, H * 0.72, -L * 0.48, Wd * 0.84, 0.24, 0.24, 'w');
    k.pair(Wd / 2 + 0.03, H - 0.44, -L * 0.2, 0.05, 0.34, 0.34, 'a');
  }
  for (let i = 0; i < n; i++) wheel(k, i, L * (-0.36 + (0.72 * i) / (n - 1)), Wd / 2 - 0.05, r, 0.16, r + 0.03);
}

/** Колёсный бронекорпус */
function wheeled(k: Kit, f: Team, L: number, Wd: number, H: number, s: Shape) {
  const ax = s.x ?? 2, r = 0.52, ww = 0.36;
  k.on('hull');
  k.box(0, r * 0.75, 0, Wd - ww * 1.9, H * 0.5, L * 0.93, 'd');
  k.box(0, r * 1.75, -0.03 * L, Wd, H - r * 1.75, L * 0.8, 'p');
  k.box(0, r * 1.35, L * 0.42, Wd * 0.88, (H - r * 1.35) * 0.6, L * 0.13, 'p');
  k.box(0, r, L * 0.47, Wd * 0.7, 0.4, L * 0.07, 'c');
  k.box(0, H, -0.07 * L, Wd * 0.84, 0.14, L * 0.62, f ? 'p' : 'c');
  k.box(0, H - 0.36, L * 0.375, Wd * 0.72, 0.2, 0.08, 'g');
  k.pair(Wd / 2 + 0.01, H - 0.36, L * 0.25, 0.05, 0.18, L * 0.1, 'g');
  k.box(0, r * 1.6, -L * 0.435, Wd * 0.5, H - r * 2, 0.08, 'd');
  k.pair(Wd * 0.33, r * 1.5, L * 0.49, 0.2, 0.16, 0.08, 'l');
  k.pair(Wd / 2 + 0.03, H - 0.62, -L * 0.18, 0.05, f ? 0.34 : 0.26, f ? 0.34 : 0.62, 'a');
  if (f) k.box(0, H + 0.14, -L * 0.28, Wd * 0.62, 0.28, L * 0.18, 's');
  else k.pair(Wd * 0.45, H * 0.52, -L * 0.3, 0.2, 0.3, L * 0.16, 'd');
  for (let i = 0; i < ax; i++) wheel(k, i, L * (-0.35 + (0.7 * i) / (ax - 1)), Wd / 2 - ww / 2 + 0.06, r, ww);
}

/** Грузовое шасси, возвращает уровень платформы и её середину */
function truckBase(k: Kit, f: Team, L: number, Wd: number, ax: number): [number, number, number] {
  const r = 0.54;
  k.on('hull');
  k.box(0, 0.62, 0, Wd * 0.44, 0.34, L * 0.95, 'm');
  const cl = f ? 1.5 : 1.8, zc = f ? L * 0.5 - 1.95 : L * 0.5 - 0.95;
  k.box(0, 0.9, zc, Wd, f ? 1.4 : 1.55, cl, 'p');
  k.box(0, f ? 2.3 : 2.45, zc - 0.05, Wd * 0.9, 0.12, cl * 0.86, 'c');
  k.box(0, 1.55, zc + cl / 2, Wd * 0.84, 0.52, 0.08, 'g');
  k.pair(Wd / 2, 1.6, zc + 0.1, 0.05, 0.46, cl * 0.48, 'g');
  if (f) {
    k.box(0, 0.9, L * 0.5 - 0.66, Wd * 0.8, 0.72, 1.2, 'p');
    k.box(0, 1, L * 0.5 - 0.02, Wd * 0.6, 0.44, 0.1, 'm');
  } else k.box(0, 0.62, L * 0.5, Wd * 0.96, 0.36, 0.2, 'd');
  k.pair(Wd * 0.36, 0.98, L * 0.5 + 0.06, 0.24, 0.2, 0.08, 'l');
  k.pair(Wd / 2 + 0.02, 1.1, zc - 0.1, 0.05, 0.3, 0.5, 'a');
  const front = zc - cl / 2 - 0.1, back = -L * 0.5, bl = front - back, bz = (front + back) / 2;
  k.box(0, 0.96, bz, Wd, 0.16, bl, 'd');
  const za = [L * 0.5 - 0.95];
  for (let i = 1; i < ax; i++) za.push(back + 0.72 + (ax - 1 - i) * 1.18);
  za.forEach((z, i) => wheel(k, i, z, Wd / 2 - 0.2, r, 0.38));
  return [1.12, bz, bl];
}

/* ================= башни и установки ================= */

function barrels(k: Kit, y: number, z: number, b: number, cal: number, n: number, gap: number, c = 'm') {
  const spots = n === 1 ? [[0, 0]] : n === 2 ? [[-gap, 0], [gap, 0]] : [[-gap, -0.12], [gap, -0.12], [-gap, 0.14], [gap, 0.14]];
  for (const [x, dy] of spots) {
    k.box(x, y + dy - cal / 2, z + b / 2, cal, cal, b, c);
    k.muzzle(x, y + dy, z + b + 0.15);
  }
}

interface TurretOpt { y: number; z: number; tw: number; tl: number; th: number; g: GunShape; n: number }

function tankTurret(k: Kit, f: Team, o: TurretOpt, s: Shape) {
  const { y, z, tw, tl, th, g, n } = o;
  k.on('turret', [0, y, z]);
  if (f === 0) {
    k.box(0, y, z, tw, th * 0.56, tl, 'p');
    k.box(0, y + th * 0.56, z - tl * 0.06, tw * 0.8, th * 0.44, tl * 0.76, 'p');
    k.pair(tw * 0.33, y + 0.05, z + tl * 0.55, tw * 0.3, th * 0.62, tl * 0.2, 'c');
    k.pair(tw / 2 + 0.02, y + th * 0.12, z - tl * 0.18, 0.05, th * 0.3, tl * 0.3, 'a');
    if (s.rk) k.box(0, y + 0.1, z - tl * 0.63, tw * 0.86, th * 0.62, tl * 0.3, 'd');
    k.pair(tw * 0.46, y + th * 0.4, z + tl * 0.22, 0.24, 0.16, 0.36, 'm');
  } else {
    k.box(0, y, z, tw * 0.98, th * 0.46, tl * 0.74, 'p');
    k.box(0, y, z, tw * 0.7, th * 0.46, tl * 1.04, 'p');
    k.box(0, y + th * 0.46, z - 0.04, tw * 0.74, th * 0.32, tl * 0.76, 'p');
    k.box(0, y + th * 0.78, z - 0.08, tw * 0.46, th * 0.22, tl * 0.46, 'c');
    k.box(0, y + 0.1, z - tl * 0.6, tw * 0.62, th * 0.5, tl * 0.2, 's');
    k.pair(tw * 0.38, y + th * 0.46, z - tl * 0.12, 0.05, th * 0.24, 0.32, 'a');
  }
  if (s.era) k.pair(tw * 0.3, y + th * 0.18, z + tl * (f ? 0.5 : 0.68), tw * 0.3, th * 0.44, 0.16, 'l');
  k.box(-tw * 0.2, y + th, z - tl * 0.08, 0.56, 0.1, 0.56, 'd');
  k.box(tw * 0.36, y + th, z - tl * 0.36, 0.05, 1.3, 0.05, 'k');
  if (s.cp) {
    k.box(tw * 0.2, y + th, z, 0.3, 0.26, 0.42, 'd');
    k.box(tw * 0.2, y + th + 0.14, z + 0.62, 0.08, 0.08, 0.95, 'm');
  }
  if (s.am) k.pair(tw / 2 + 0.2, y + th * 0.3, z - 0.1, 0.3, s.am > 2 ? 0.62 : 0.32, 1.35, 'd');
  const gy = y + th * 0.44, gz = z + tl * 0.5, bore = g.cal ?? 0.3, len = g.b ?? 4;
  k.on('gun', [0, gy, gz - 0.15], 'turret');
  k.box(0, gy - th * 0.22, gz + 0.16, tw * (n > 1 ? 0.5 : 0.28), th * 0.46, 0.44, 'd');
  const xs = n > 1 ? [-tw * 0.15, tw * 0.15] : [0];
  for (const x of xs) {
    k.box(x, gy - bore / 2, gz + 0.3 + len / 2, bore, bore, len, 'p');
    k.box(x, gy - bore * 0.72, gz + 0.3 + len * 0.42, bore * 1.44, bore * 1.44, len * 0.14, 'd');
    if (s.br) k.box(x, gy - bore * 0.8, gz + 0.3 + len - 0.12, bore * 1.9, bore * 1.6, 0.4, 'd');
    else k.box(x, gy - bore * 0.58, gz + 0.3 + len - 0.05, bore * 1.16, bore * 1.16, 0.14, 'k');
    k.muzzle(x, gy, gz + 0.5 + len);
  }
}

function autoTurret(k: Kit, f: Team, y: number, z: number, tw: number, g: GunShape, n: number, am: number) {
  const tl = tw * 1.15, th = 0.58, cal = g.cal ?? 0.18, len = g.b ?? 2;
  k.on('turret', [0, y, z]);
  if (f === 0) {
    k.box(0, y, z, tw, th * 0.6, tl, 'p').box(0, y + th * 0.6, z - 0.1, tw * 0.7, th * 0.4, tl * 0.68, 'c');
    k.box(0, y + 0.05, z + tl * 0.55, tw * 0.62, th * 0.5, tl * 0.16, 'd');
  } else {
    k.box(0, y, z, tw, th * 0.56, tl * 0.7, 'p').box(0, y, z, tw * 0.7, th * 0.56, tl, 'p');
    k.box(0, y + th * 0.56, z, tw * 0.6, th * 0.44, tl * 0.54, 'c');
  }
  k.box(tw * 0.28, y + th, z + tl * 0.12, 0.26, 0.24, 0.26, 'd').box(tw * 0.28, y + th + 0.05, z + tl * 0.12 + 0.14, 0.18, 0.14, 0.04, 'g');
  if (am >= 2) k.pair(tw / 2 + 0.2, y + 0.08, z, 0.28, am > 2 ? 0.6 : 0.3, 1.2, 'd').pair(tw / 2 + 0.2, y + 0.12, z + 0.61, 0.2, am > 2 ? 0.5 : 0.2, 0.04, 'r');
  else if (am) k.box(-tw * 0.2, y + th + 0.08, z, 0.26, 0.26, 1.2, 'd');
  const gy = y + th * 0.42, gz = z + tl * 0.42;
  k.on('gun', [0, gy, gz], 'turret');
  k.box(0, gy - 0.15, gz + 0.22, n > 1 ? 0.7 : 0.32, 0.3, 0.5, 'd');
  barrels(k, gy, gz + 0.3, len, cal, n, 0.2);
}

function station(k: Kit, y: number, z: number, g: GunShape, open: boolean) {
  const n = g.n ?? 1;
  k.on('turret', [0, y, z]);
  k.box(0, y, z, 0.82, 0.12, 0.82, 'd').box(0, y + 0.1, z + 0.08, 0.16, 0.34, 0.16, 'm');
  if (open) crew(k, 0, y - 0.12, z - 0.42);
  k.on('gun', [0, y + 0.52, z + 0.08], 'turret');
  k.box(0, y + 0.4, z + 0.18, 0.24, 0.24, 0.66, 'm').box(-0.22, y + 0.38, z + 0.16, 0.2, 0.22, 0.3, 's');
  k.pair(0.33, y + 0.28, z + 0.46, 0.34, 0.6, 0.06, 'p');
  barrels(k, y + 0.52, z + 0.46, g.b ?? 1, g.cal ?? 0.1, n, 0.08);
}

/** Открытая пусковая с видимыми ракетами m0…mN */
function rails(k: Kit, f: Team, y: number, z: number, n: number, g: GunShape, big = 0) {
  const cal = g.cal ?? 0.2, len = g.b ?? 1.4, step = big ? 0.72 : 0.4;
  k.on('turret', [0, y, z]);
  k.box(0, y, z, big ? 1.5 : 1, 0.26, big ? 1.5 : 1, 'd').pair(big ? 0.5 : 0.3, y + 0.2, z, 0.16, 0.6, 0.5, 'd');
  const gy = y + 0.8;
  k.on('gun', [0, gy, z], 'turret');
  k.box(0, gy - 0.1, z + 0.1, step * (n - 1) + 0.4, 0.12, len * 0.6, 'm');
  for (let i = 0; i < n; i++) {
    const x = (i - (n - 1) / 2) * step, cy = gy + 0.12 + cal / 2;
    k.on(`m${i}`, [x, cy, z], 'gun');
    k.box(x, cy - cal / 2, z + 0.1, cal, cal, len, f ? 's' : 'l');
    k.box(x, cy - cal * 0.3, z + 0.1 + len / 2 + cal * 0.5, cal * 0.6, cal * 0.6, cal, 'r');
    k.box(x, cy - 0.03, z + 0.2 - len / 2, cal * 2.6, 0.05, cal * 1.3, 'd').box(x, cy - cal * 1.3, z + 0.2 - len / 2, 0.05, cal * 2.6, cal * 1.3, 'd');
    k.muzzle(x, cy, z + 0.2 + len / 2);
  }
}

/** Контейнеры ПТУР: крышка исчезает после пуска */
function tubes(k: Kit, y: number, z: number, n: number, g: GunShape) {
  const len = g.b ?? 1.3;
  k.on('turret', [0, y, z]);
  k.box(0, y, z, 0.7, 0.22, 0.7, 'd').box(0, y + 0.2, z, 0.2, 0.42, 0.24, 'm').box(0.3, y + 0.42, z + 0.25, 0.24, 0.24, 0.3, 'd');
  const gy = y + 0.72;
  k.on('gun', [0, gy, z], 'turret');
  k.box(0, gy - 0.1, z, n * 0.32, 0.1, 0.5, 'm');
  for (let i = 0; i < n; i++) {
    const x = (i - (n - 1) / 2) * 0.34;
    k.on('gun').box(x, gy, z + 0.05, 0.28, 0.28, len, 'd');
    k.on(`m${i}`, [x, gy + 0.14, z + len / 2], 'gun').box(x, gy + 0.03, z + 0.05 + len / 2, 0.2, 0.2, 0.06, 'r');
    k.muzzle(x, gy + 0.14, z + len / 2 + 0.2);
  }
}

export function dish(k: Kit, x: number, y: number, z: number, s: number, parent = 'hull') {
  k.on(parent);
  k.box(x, y, z, 0.2 * s, 0.5 * s, 0.2 * s, 'm');
  k.on('radar', [x, y + 0.5 * s, z], parent);
  k.box(x, y + 0.5 * s, z, 1.7 * s, 0.62 * s, 0.12 * s, 'c').box(x, y + 0.42 * s, z - 0.16 * s, 0.7 * s, 0.4 * s, 0.24 * s, 'd');
  k.pair(x + 0.92 * s, y + 0.58 * s, z + 0.06 * s, 0.18 * s, 0.44 * s, 0.14 * s, 'l');
  k.on('hull');
}

function aaTurret(k: Kit, f: Team, y: number, z: number, tw: number, g: GunShape, n: number, am: number) {
  const th = 0.95, tl = 2.1, cal = g.cal ?? 0.18, len = g.b ?? 2;
  k.on('turret', [0, y, z]);
  k.box(0, y, z, tw, th * 0.62, tl, 'p').box(0, y + th * 0.62, z - 0.1, tw * 0.74, th * 0.38, tl * 0.76, f ? 'p' : 'c');
  k.box(0, y + 0.16, z + tl / 2 + 0.06, tw * 0.44, 0.5, 0.14, 'd').box(0, y + 0.28, z + tl / 2 + 0.16, 0.36, 0.3, 0.1, 'l');
  k.pair(tw / 2 + 0.02, y + 0.12, z - 0.5, 0.05, 0.3, 0.5, 'a');
  dish(k, 0, y + th, z - tl * 0.34, 0.85, 'turret');
  k.on('gun', [0, y + 0.52, z + 0.2], 'turret');
  if (n === 1) {
    k.box(0, y + 0.3, z + tl / 2 + 0.2, 0.5, 0.44, 0.6, 'd');
    barrels(k, y + 0.52, z + tl / 2 + 0.3, len, cal, 1, 0);
  } else {
    k.pair(tw / 2 + 0.2, y + 0.26, z + 0.15, 0.36, 0.52, 1.1, 'd');
    barrels(k, y + 0.52, z + 0.65, len, cal, n, tw / 2 + 0.2);
  }
  if (am) k.pair(tw / 2 + 0.2, y + 0.82, z + 0.1, 0.42, 0.24, 1.6, 's');
}

function rocketPack(k: Kit, y: number, z: number, rows: number, cols: number, cell: number, b: number) {
  const pw = cols * cell + 0.1, ph = rows * cell + 0.1;
  k.on('turret', [0, y, z]);
  k.box(0, y, z, Math.min(1.7, pw), 0.26, 1.5, 'd').pair(Math.min(0.7, pw * 0.4), y + 0.2, z - 0.2, 0.16, 0.5, 0.7, 'd');
  const gy = y + 0.42, zf = z + b / 2;
  k.on('gun', [0, gy, z - b * 0.24], 'turret');
  k.box(0, gy, z, pw, ph, b, 'p').box(0, gy + ph * 0.1, z + b * 0.2, pw + 0.08, ph * 0.8, 0.2, 'd').box(0, gy + ph * 0.1, z - b * 0.3, pw + 0.08, ph * 0.8, 0.2, 'd');
  k.box(0, gy + 0.04, zf + 0.02, pw - 0.08, ph - 0.08, 0.06, 'k');
  for (let i = 1; i < cols; i++) k.box(-pw / 2 + 0.05 + i * cell, gy + 0.02, zf + 0.05, 0.06, ph - 0.04, 0.06, 'p');
  for (let i = 1; i < rows; i++) k.box(0, gy + 0.05 + i * cell - 0.03, zf + 0.05, pw - 0.04, 0.06, 0.06, 'p');
  for (let i = 0; i < 4; i++) {
    const x = (i % 2 ? 1 : -1) * pw * 0.245, yy = gy + (i < 2 ? ph * 0.52 : 0.04);
    k.on(`m${i}`, [x, yy, zf], 'gun').box(x, yy, zf + 0.04, pw * 0.45, ph * 0.43, 0.04, 'c');
  }
  k.muzzle(-pw * 0.25, gy + ph * 0.3, zf + 0.4).muzzle(pw * 0.25, gy + ph * 0.7, zf + 0.4);
}

/* ================= классы машин ================= */

function bike(k: Kit, f: Team, s: Shape, g: GunShape, wid: string) {
  const L = s.L ?? 2.3, kind = s.k ?? 'solo', r = 0.36, z = L * 0.36;
  if (kind === 'quad') { wheel(k, 0, z, 0.5, r, 0.26); wheel(k, 1, -z, 0.5, r, 0.26); }
  else if (kind === 'trike') { wheel(k, 0, z, 0, r, 0.18); wheel(k, 1, -z, 0.52, r, 0.26); }
  else { wheel(k, 0, z, 0, r, 0.18); wheel(k, 1, -z, 0, r, 0.2); }
  k.on('hull');
  k.box(0, 0.4, 0, kind === 'quad' ? 0.6 : 0.24, 0.3, L * 0.58, 'd').box(0, 0.7, 0.16, 0.36, 0.26, 0.6, 'p').box(0, 0.68, -0.36, 0.34, 0.12, 0.7, 'k');
  k.box(0, 0.42, L * 0.33, 0.1, 0.62, 0.1, 'm').box(0, 1.03, L * 0.24, 0.82, 0.07, 0.07, 'm').box(0, 0.86, L * 0.37, 0.22, 0.2, 0.1, 'l');
  k.box(0, 0.74, L * 0.36, kind === 'quad' ? 1.1 : 0.26, 0.07, 0.6, 'c').box(0, 0.76, -L * 0.38, kind === 'solo' ? 0.26 : 1.1, 0.07, 0.6, 'c').box(0.17, 0.32, -0.5, 0.1, 0.1, 0.8, 'm');
  k.pair(0.22, 0.5, -0.05, 0.16, 0.36, 0.56, 't').box(0, 0.8, -0.3, 0.46, 0.55, 0.3, 'u').pair(0.27, 1.1, 0.06, 0.13, 0.14, 0.6, 'u');
  k.box(0, 1.35, -0.26, 0.27, 0.27, 0.27, 'n').box(0, 1.5, -0.27, 0.37, 0.2, 0.37, 'h');
  if (f) k.oct('x', 0, 0.92, -L * 0.44, 0.13, 0.62, 's').pair(0.26, 0.5, -0.62, 0.14, 0.34, 0.4, 's');
  else k.box(0, 0.98, L * 0.31, 0.5, 0.4, 0.05, 'g').pair(0.28, 0.52, -0.66, 0.2, 0.34, 0.46, 'd');
  if (kind === 'side') {
    k.box(0.92, 0.34, -0.1, 0.72, 0.42, 1.6, 'p').box(0.92, 0.42, 0.78, 0.5, 0.26, 0.3, 'c').box(0.5, 0.4, -0.2, 0.3, 0.1, 0.1, 'm');
    k.on('wheel2', [1.4, r, -0.3]).oct('x', 1.4, r, -0.3, r, 0.18, 'k').box(1.42, 0.16, -0.3, 0.2, 0.4, 0.12, 'd');
    k.on('hull');
    crew(k, 0.92, 0.55, -0.36);
  }
  const gx = kind === 'side' ? 0.92 : 0, gy = kind === 'side' ? 0.98 : kind === 'solo' ? 1.2 : 1.42, gz = kind === 'side' ? 0.3 : kind === 'solo' ? L * 0.2 : -0.7;
  if (kind === 'trike' || kind === 'quad') k.box(0, 0.8, -0.72, 0.12, 0.6, 0.12, 'm');
  k.on('turret', [gx, gy - 0.1, gz]).box(gx, gy - 0.2, gz, 0.16, 0.18, 0.16, 'm');
  k.on('gun', [gx, gy, gz], 'turret');
  if (s.at || wid === 'atl') {
    k.box(gx, gy - 0.02, gz + 0.1, 0.24, 0.24, 1.25, 'd');
    k.on('m0', [gx, gy + 0.1, gz], 'gun').box(gx, gy + 0.02, gz + 0.74, 0.16, 0.16, 0.05, 'r');
    k.muzzle(gx, gy + 0.1, gz + 0.9);
  } else {
    k.box(gx, gy - 0.02, gz + 0.12, 0.2, 0.2, 0.5, 'm').box(gx - 0.18, gy - 0.04, gz + 0.1, 0.16, 0.18, 0.24, 's');
    barrels(k, gy + 0.08, gz + 0.36, (g.b ?? 0.8) * 0.9, g.cal ?? 0.1, 1, 0);
  }
}

function lightCar(k: Kit, f: Team, s: Shape, g: GunShape, wid: string) {
  const kind = s.k ?? 'jeep', L = s.L ?? 3.9, Wd = s.W ?? 1.9, r = kind === 'buggy' ? 0.5 : 0.44;
  k.on('hull');
  k.box(0, 0.4, 0, Wd * 0.8, 0.34, L * 0.94, 'd');
  if (kind === 'buggy') {
    k.box(0, 0.62, L * 0.32, Wd * 0.62, 0.3, L * 0.3, 'p').box(0, 0.62, -L * 0.3, Wd * 0.7, 0.44, L * 0.3, 'd');
    k.pair(Wd * 0.42, 0.7, 0, 0.08, 0.08, L * 0.8, 'm').pair(Wd * 0.4, 0.7, L * 0.12, 0.08, 1.05, 0.08, 'm').pair(Wd * 0.4, 0.7, -L * 0.16, 0.08, 1.05, 0.08, 'm');
    k.pair(Wd * 0.4, 1.7, -L * 0.02, 0.08, 0.08, L * 0.32, 'm').box(0, 1.7, L * 0.12, Wd * 0.8, 0.08, 0.08, 'm').box(0, 1.7, -L * 0.16, Wd * 0.8, 0.08, 0.08, 'm');
  } else {
    k.box(0, 0.6, L * 0.31, Wd, 0.44, L * 0.36, 'p').box(0, 0.98, L * 0.3, Wd * 0.7, 0.08, L * 0.28, 'c');
    k.box(0, 0.6, -L * 0.2, Wd, 0.42, L * 0.56, 'p').box(0, 0.7, L * 0.495, Wd * 0.62, 0.3, 0.06, 'k');
    k.box(0, 1.04, L * 0.11, Wd * 0.94, 0.5, 0.07, 'g').box(0, 1.52, L * 0.11, Wd * 0.98, 0.08, 0.1, 'd');
  }
  if (kind === 'amph') k.box(0, 0.36, L * 0.5, Wd * 0.8, 0.5, 0.3, 'c').pair(Wd / 2 + 0.06, 0.5, 0, 0.14, 0.3, L * 0.8, 'c');
  if (s.roof) k.box(0, 1.02, -L * 0.12, Wd * 0.94, 0.56, L * 0.4, 'p').pair(Wd / 2 - 0.04, 1.12, -L * 0.1, 0.05, 0.32, L * 0.3, 'g').box(0, 1.58, -L * 0.12, Wd * 0.96, 0.08, L * 0.42, 'c');
  else { k.pair(0.45, 0.92, -0.05, 0.5, 0.5, 0.12, 's'); crew(k, -0.45, 0.86, 0.12); }
  k.pair(Wd * 0.36, 0.76, L * 0.5, 0.2, 0.18, 0.06, 'l').box(0, 0.44, L * 0.52, Wd * 0.96, 0.18, 0.12, 'm');
  k.pair(Wd / 2 + 0.02, 0.68, -L * 0.18, 0.05, 0.26, 0.34, 'a');
  if (f) k.oct('z', 0, 1, -L * 0.52, 0.36, 0.2, 'k');
  else k.pair(Wd * 0.3, 0.66, -L * 0.52, 0.34, 0.42, 0.16, 's');
  wheel(k, 0, L * 0.31, Wd / 2 - 0.1, r, 0.3);
  wheel(k, 1, -L * 0.31, Wd / 2 - 0.1, r, 0.3);
  const gz = kind === 'pickup' ? -L * 0.27 : -L * 0.2, gy = s.roof ? 1.66 : kind === 'buggy' ? 1.78 : 1.24;
  if (!s.roof && kind !== 'buggy') k.box(0, 0.98, gz, 0.2, 0.3, 0.2, 'm');
  if (s.t === 'mlrs') rocketPack(k, 1.02, gz, 3, 4, 0.26, 1.4);
  else if (wid === 'atl') tubes(k, gy, gz, 2, g);
  else station(k, gy, gz, g, kind !== 'buggy' && !s.roof);
}

function supply(k: Kit, f: Team, s: Shape, g: GunShape) {
  const L = s.L ?? 6.8, Wd = 2.4, [y, z, bl] = truckBase(k, f, L, Wd, s.x ?? 3);
  k.on('hull');
  if (s.c === 'canvas') {
    k.box(0, y, z, Wd * 0.96, 0.6, bl * 0.96, 'p').box(0, y + 0.6, z, Wd * 0.94, 0.7, bl * 0.94, 's').box(0, y + 1.3, z, Wd * 0.7, 0.18, bl * 0.94, 's');
    for (const d of [-0.32, 0, 0.32]) k.box(0, y + 0.6, z + bl * d, Wd * 0.98, 0.74, 0.08, 'd');
  } else if (s.c === 'crates') {
    k.pair(Wd * 0.46, y, z, 0.08, 0.5, bl * 0.96, 'p');
    k.box(-0.5, y, z + bl * 0.26, 0.9, 0.8, bl * 0.36, 'w').box(0.52, y, z + bl * 0.2, 0.8, 0.62, bl * 0.46, 's').box(-0.1, y, z - bl * 0.22, 1.7, 0.7, bl * 0.4, 'w').box(0.2, y + 0.7, z - bl * 0.2, 1, 0.5, bl * 0.28, 's');
  } else if (s.c === 'fuel') {
    k.oct('z', 0, y + 0.72, z, 0.78, bl * 0.92, f ? 's' : 'c');
    for (const d of [-0.3, 0.1, 0.38]) k.oct('z', 0, y + 0.72, z + bl * d, 0.82, 0.1, 'd');
    k.box(0, y + 1.5, z, 0.5, 0.16, 0.5, 'm').box(0, y + 0.3, z - bl * 0.47, 0.8, 0.5, 0.14, 'r');
  } else if (s.c === 'crane') {
    k.box(0, y, z + bl * 0.24, Wd * 0.9, 1, bl * 0.36, 'p').pair(Wd * 0.4, y, z - bl * 0.3, 0.3, 0.4, bl * 0.3, 'd').box(0, y + 0.4, z + bl * 0.05, 1.1, 0.7, 0.9, 'c');
    k.on('turret', [0, y + 1, z]).box(0, y + 1, z, 0.6, 0.5, 0.6, 'm').box(0, y + 1.3, z - bl * 0.32, 0.26, 0.26, bl * 0.7, 'a').box(0, y + 0.5, z - bl * 0.66, 0.06, 0.8, 0.06, 'k').box(0, y + 0.36, z - bl * 0.66, 0.24, 0.2, 0.24, 'm');
    k.on('hull');
  } else {
    k.box(0, y, z, Wd * 0.96, 1.5, bl * 0.96, 'p').box(0, y + 1.5, z, Wd * 0.8, 0.14, bl * 0.8, 'c');
    k.pair(Wd * 0.49, y + 0.45, z, 0.05, 0.7, 0.24, 'l').pair(Wd * 0.49, y + 0.68, z, 0.05, 0.24, 0.7, 'l').box(0, y + 0.2, z - bl * 0.49, 1.2, 1.1, 0.05, 'd');
  }
  // пулемёт над кабиной
  const cy = f ? 2.42 : 2.57, cz = f ? L * 0.5 - 1.95 : L * 0.5 - 1.1;
  if (s.c !== 'crane') station(k, cy, cz, g, false);
  else {
    k.on('gun', [0, cy + 0.2, cz]).box(0, cy, cz, 0.2, 0.26, 0.6, 'm');
    barrels(k, cy + 0.18, cz + 0.3, g.b ?? 1, g.cal ?? 0.1, 1, 0);
  }
}

function engineer(k: Kit, f: Team, s: Shape, g: GunShape) {
  const L = s.L ?? 6.4, Wd = 3.2, H = 1.45;
  tracked(k, f, L, Wd, H, { ...s, sk: 1 });
  k.on('hull').box(0, H, -0.1, Wd * 0.6, 0.6, L * 0.34, 'p').box(0, H + 0.3, L * 0.13, Wd * 0.4, 0.2, 0.08, 'g');
  if (s.t === 'plow') {
    k.pair(1, 0.4, L * 0.56, 0.24, 0.3, 1, 'd').box(0, 0.12, L * 0.64, Wd * 1.12, 0.9, 0.2, 'c').box(0, 0.05, L * 0.69, Wd * 1.12, 0.3, 0.18, 'm').pair(Wd * 0.5, 0.2, L * 0.68, 0.2, 0.9, 0.4, 'c');
    k.box(0, H, -L * 0.36, 0.4, 1.2, 0.4, 'd').box(0, H + 1.1, -L * 0.26, 0.24, 0.24, 1.8, 'a');
  } else if (s.t === 'bridge') {
    k.pair(0.95, H + 0.78, -0.1, 0.9, 0.24, L * 1.12, 'c').pair(0.95, H + 0.62, -0.1, 0.2, 0.18, L, 'd').box(0, H + 0.5, L * 0.36, 0.6, 0.4, 0.4, 'd');
    for (const d of [-0.4, -0.13, 0.13, 0.4]) k.box(0, H + 0.84, L * d, 2.7, 0.08, 0.2, 'm');
  } else {
    k.pair(1.05, 0.5, L * 0.6, 0.16, 0.2, 1.4, 'd');
    k.on('wheel90', [0, 0.45, L * 0.72]).oct('x', 1.05, 0.45, L * 0.72, 0.45, 0.9, 'm').oct('x', -1.05, 0.45, L * 0.72, 0.45, 0.9, 'm').pair(1.05, 0.36, L * 0.72, 0.94, 0.18, 1.06, 'k');
    k.on('hull').pair(1, H, -L * 0.34, 0.7, 0.6, 0.9, 's');
  }
  station(k, H + (s.t === 'bridge' ? 1 : 0.6), -0.3, g, false);
}

function armour(k: Kit, f: Team, v: VehicleDef) {
  const s = v.s, w0 = v.w[0], g = W[w0].s, onTracks = v.cls === 'ifv' || !!s.tr, L = s.L ?? (v.cls === 'car' ? 5 : 6.6);
  const Wd = s.W ?? (onTracks ? 2.95 : 2.55), H = onTracks ? 1.72 : v.cls === 'car' ? 1.7 : 1.95;
  if (onTracks) tracked(k, f, L, Wd, H, s); else wheeled(k, f, L, Wd, H, s);
  k.on('hull');
  if (onTracks) k.pair(Wd * 0.3, 0.95, -L * 0.47, 0.8, H - 1.05, 0.08, 'd');
  const t = s.t ?? 'ac', top = onTracks ? H : H + 0.14, z = onTracks ? 0.2 : v.cls === 'car' ? -0.1 : 0.3;
  if (t === 'mg') station(k, top, z, g, true);
  else if (t === 'atgm') tubes(k, top, z, 4, g);
  else if (t === 'dish') {
    k.box(0, top, -L * 0.14, Wd * 0.7, 0.55, L * 0.36, 'p').pair(Wd * 0.34, top, -L * 0.36, 0.06, 2.2, 0.06, 'k');
    dish(k, 0, top + 0.55, -L * 0.16, 0.9);
    station(k, top, L * 0.2, g, false);
  } else if (t === 'gun') tankTurret(k, f, { y: top, z, tw: s.tw ?? 1.8, tl: 2, th: 0.66, g: { ...g, b: (g.b ?? 3) * 0.9 }, n: 1 }, s);
  else autoTurret(k, f, top, z, s.tw ?? 1.65, g, s.n ?? 1, s.am ?? 0);
}

function tank(k: Kit, f: Team, v: VehicleDef) {
  const s = v.s, big = v.cls === 'ht', lt = v.cls === 'lt', L = s.L ?? 7, Wd = s.W ?? (lt ? 2.9 : 3.4), H = lt ? 1.3 : big ? 1.62 : 1.45;
  tracked(k, f, L, Wd, H, s);
  const g = W[v.w[0]].s;
  tankTurret(k, f, {
    y: H, z: s.tz ?? (f ? 0.15 : -0.1),
    tw: s.tw ?? (lt ? 1.9 : big ? 2.75 : 2.35), tl: lt ? 2.05 : big ? 3.1 : 2.6, th: s.th ?? (lt ? 0.74 : big ? 1.02 : 0.84),
    g: v.w[0] === 'flm' ? { b: 2.2, cal: 0.42 } : g, n: s.n ?? 1,
  }, s);
}

function spg(k: Kit, f: Team, v: VehicleDef) {
  const s = v.s, L = s.L ?? 7, g = W[v.w[0]].s, Wd = s.tr ? 3.2 : 2.7;
  let top: number;
  if (s.tr) { tracked(k, f, L, Wd, 1.4, s); top = 1.4; } else { wheeled(k, f, L, Wd, 1.7, s); top = 1.84; }
  const len = g.b ?? 3.5, cal = g.cal ?? 0.35, z = -L * 0.14;
  k.on('turret', [0, top, z]);
  if (s.k === 'open') {
    k.box(0, top, z, 2, 0.3, 2.2, 'd').pair(0.55, top + 0.2, z + 0.1, 0.24, 1, 1.2, 'd').box(-1, top + 0.2, z - 0.6, 0.6, 0.6, 0.6, 's');
    k.on('hull').pair(1, 0.3, -L * 0.58, 0.3, 0.3, 1.1, 'd').box(0, 0.1, -L * 0.66, Wd * 0.8, 0.8, 0.2, 'c');
  } else {
    const tw = Wd * 0.86, th = 1.2, tl = L * 0.44;
    if (f === 0) k.box(0, top, z, tw, th * 0.7, tl, 'p').box(0, top + th * 0.7, z - 0.1, tw * 0.84, th * 0.3, tl * 0.84, 'c').pair(tw * 0.34, top + 0.1, z + tl * 0.54, tw * 0.26, th * 0.55, 0.3, 'c');
    else k.box(0, top, z, tw * 0.98, th * 0.6, tl * 0.8, 'p').box(0, top, z, tw * 0.76, th * 0.6, tl * 1.04, 'p').box(0, top + th * 0.6, z, tw * 0.76, th * 0.4, tl * 0.72, 'p');
    k.box(tw * 0.22, top + th, z - 0.3, 0.6, 0.14, 0.6, 'd').pair(tw / 2 + 0.02, top + 0.3, z - 0.4, 0.05, 0.4, 0.7, 'a').box(0, top + 0.2, z - tl * 0.53, tw * 0.6, 0.6, 0.1, 'd');
  }
  const gy = top + 0.66, gz = z + (s.k === 'open' ? 0.3 : L * 0.2);
  k.on('gun', [0, gy, gz], 'turret');
  k.box(0, gy - cal * 0.9, gz + 0.3, cal * 2, cal * 1.9, 0.8, 'd').box(0, gy - cal / 2, gz + 0.5 + len / 2, cal, cal, len, 'p').box(0, gy + cal * 0.5, gz + 0.6 + len * 0.2, cal * 0.7, cal * 0.5, len * 0.45, 'd');
  if (s.br || s.k === 'open') k.box(0, gy - cal * 0.75, gz + 0.45 + len, cal * 1.9, cal * 1.5, 0.45, 'd');
  k.muzzle(0, gy, gz + 0.9 + len);
}

function mlrs(k: Kit, f: Team, v: VehicleDef) {
  const s = v.s, L = s.L ?? 7, g = W[v.w[0]].s, cell = (g.cal ?? 0.2) + 0.12;
  if (s.tr) { tracked(k, f, L, 3, 1.35, s); k.box(0, 1.35, L * 0.28, 2.6, 0.7, 1.5, 'p').box(0, 1.6, L * 0.4, 2, 0.28, 0.1, 'g'); rocketPack(k, 1.35, -L * 0.16, s.rows ?? 4, s.cols ?? 5, cell, g.b ?? 2.6); }
  else { const [y, z] = truckBase(k, f, L, 2.5, s.x ?? 3); rocketPack(k, y, z - 0.2, s.rows ?? 4, s.cols ?? 6, cell, g.b ?? 2.6); }
}

function towed(k: Kit, f: Team, v: VehicleDef) {
  const s = v.s, g = W[v.w[0]].s, big = v.w[0] === 'aa88' ? 1.35 : v.w[0] === 'aa57' ? 1.15 : 1, n = s.n ?? 2;
  k.on('hull');
  k.box(0, 0.26, 0, 0.5 * big, 0.2, 3.4 * big, 'd').box(0, 0.26, 0, 2.9 * big, 0.2, 0.5 * big, 'd').pair(1.4 * big, 0, 0, 0.5, 0.26, 0.5, 'm').box(0, 0, 1.6 * big, 0.5, 0.26, 0.5, 'm').box(0, 0, -1.6 * big, 0.5, 0.26, 0.5, 'm');
  k.pair(0.95 * big, 0.18, 1.2 * big, 0.8, 0.5, 0.5, 's');
  wheel(k, 0, -1 * big, 1.02 * big, 0.42, 0.24);
  k.on('turret', [0, 0.46, 0]);
  k.box(0, 0.46, 0, 1.3 * big, 0.22, 1.3 * big, 'p').pair(0.42 * big, 0.66, 0.05, 0.14, 0.7 * big, 0.6, 'd').pair(0.62 * big, 0.68, -0.6 * big, 0.42, 0.12, 0.42, 's');
  crew(k, 0.62 * big, 0.78, -0.6 * big);
  crew(k, -0.62 * big, 0.78, -0.6 * big);
  if (s.roof || big > 1.2) k.pair(0.72 * big, 0.66, 0.55 * big, 0.72 * big, 1.05 * big, 0.08, 'p').pair(0.72 * big, 0.8, 0.6 * big, 0.3, 0.5, 0.06, 'c');
  if (f) { k.box(0, 1.86 * big, -0.5 * big, 1.9 * big, 0.08, 1.3 * big, 's').pair(0.86 * big, 0.68, -1.05 * big, 0.07, 1.2 * big, 0.07, 'w'); k.on('hull').pair(1.5 * big, 0.26, 0.5, 0.36, 0.3, 0.8, 'l').on('turret'); }
  else { k.box(0.95 * big, 0.68, 0.1, 0.24, 0.8, 0.3, 'd').box(0.95 * big, 1.4 * big, 0.12, 0.3, 0.3, 0.34, 'c'); k.on('hull').pair(1.5 * big, 0.26, 0.5, 0.42, 0.42, 0.6, 'w').on('turret'); }
  const gy = 0.72 + 0.56 * big, len = s.b ?? g.b ?? 2, cal = s.bc ?? g.cal ?? 0.16;
  k.on('gun', [0, gy, 0], 'turret');
  k.box(0, gy - 0.2 * big, 0.05, 0.62 * big, 0.4 * big, 1 * big, 'd').pair(0.5 * big, gy - 0.12, 0, 0.22, 0.32, 0.5, 's');
  barrels(k, gy, 0.5 * big, len, cal, n, 0.18 * big);
  if (n === 1) k.box(0, gy + cal * 0.5, 0.5 * big + len * 0.25, cal * 0.8, cal * 0.6, len * 0.5, 'd').box(0, gy - cal * 0.75, 0.45 * big + len, cal * 1.6, cal * 1.5, 0.3, 'k');
}

function samLauncher(k: Kit, f: Team, v: VehicleDef) {
  const s = v.s, L = s.L ?? 6.4, kind = v.w[0], g = W[kind].s, n = s.n ?? 4;
  let y: number, z: number;
  if (s.tr) { tracked(k, f, L, 3, 1.42, s); y = 1.42; z = -0.5; } else if (kind === 'sams') { wheeled(k, f, L, 2.4, 1.6, s); y = 1.74; z = -0.3; } else { const t = truckBase(k, f, L, 2.5, s.x ?? 3); y = t[0]; z = t[1]; }
  if (kind === 'sams') {
    k.on('turret', [0, y, z]);
    k.box(0, y, z, 1.3, 0.8, 1.6, 'p').box(0, y + 0.8, z + 0.1, 0.9, 0.24, 1, 'c').box(0, y + 0.3, z + 0.84, 0.6, 0.4, 0.1, 'g');
    dish(k, 0, y + 1, z - 0.55, 0.75, 'turret');
    const gy = y + 0.62;
    k.on('gun', [0, gy, z], 'turret');
    for (let i = 0; i < 4; i++) {
      const x = (i % 2 ? 1 : -1) * 0.92, yy = gy + (i < 2 ? 0.02 : -0.34);
      k.on('gun').box(x, yy, z + 0.1, 0.3, 0.3, 1.7, 'd');
      k.on(`m${i}`, [x, yy + 0.15, z + 0.95], 'gun').box(x, yy + 0.05, z + 0.96, 0.2, 0.2, 0.08, 'r');
      k.muzzle(x, yy + 0.15, z + 1.2);
    }
  } else if (kind === 'samm') {
    rails(k, f, y, z, n, g, 1);
    if (s.tr) dish(k, 0, 1.42, L * 0.3, 0.8); else dish(k, 0, f ? 2.42 : 2.57, f ? L * 0.5 - 1.95 : L * 0.5 - 1.1, 0.7);
  } else {
    const len = g.b ?? 4.6;
    k.on('turret', [0, y, z]).box(0, y, z, 1.8, 0.3, 1.8, 'd').pair(0.95, y + 0.2, z - 0.6, 0.2, 0.7, 0.8, 'd');
    const gy = y + 0.5;
    k.on('gun', [0, gy, z - len * 0.36], 'turret');
    for (const [i, x] of [-0.56, 0.56].entries()) {
      k.on('gun').box(x, gy, z, 1, 1, len, 'p').box(x, gy - 0.03, z + len * 0.3, 1.08, 1.06, 0.2, 'd').box(x, gy - 0.03, z - len * 0.3, 1.08, 1.06, 0.2, 'd');
      k.on(`m${i}`, [x, gy + 0.5, z + len / 2], 'gun').box(x, gy + 0.08, z + len / 2 + 0.05, 0.84, 0.84, 0.1, 'c');
      k.muzzle(x, gy + 0.5, z + len / 2 + 0.4);
    }
    dish(k, 0, f ? 2.42 : 2.57, f ? L * 0.5 - 1.95 : L * 0.5 - 1.1, 0.8);
  }
}

function heli(k: Kit, f: Team, v: VehicleDef) {
  const s = v.s, L = s.L ?? 9.6, kind = s.k ?? 'gun', g = W[v.w[0]].s, am = s.am ?? 0;
  const blade = (role: string, x: number, y: number, z: number, len: number) => {
    k.on('hull').box(x, y - 0.4, z, 0.24, 0.42, 0.24, 'm');
    k.on(role, [x, y, z]).box(x, y, z, 0.4, 0.14, 0.4, 'd').box(x, y + 0.04, z, len, 0.06, 0.34, 'k').box(x, y + 0.04, z, 0.34, 0.06, len, 'k');
    k.on('hull');
  };
  const tailRotor = (y: number, z: number) => k.on('tail', [0.2, y, z]).box(0.2, y - 0.8, z, 0.07, 1.6, 0.18, 'k').box(0.2, y - 0.09, z, 0.07, 0.18, 1.6, 'k').on('hull');
  k.on('hull');
  let gunAt: [number, number, number];
  if (kind === 'heavy') {
    k.box(0, 0.9, 0, 2.3, 2, L * 0.72, 'p').box(0, 1.1, L * 0.4, 2, 1.3, L * 0.12, 'p').box(0, 1.7, L * 0.44, 1.7, 0.7, L * 0.07, 'g').box(0, 0.8, 0, 1.9, 0.2, L * 0.66, 'd');
    k.box(0, 2.9, L * 0.3, 1.1, 0.7, 2, 'c').box(0, 2.9, -L * 0.3, 1.3, 1.5, 2.6, 'c').box(0, 1.2, -L * 0.4, 2, 1.4, L * 0.1, 'd').pair(1.17, 1.9, 0, 0.05, 0.42, L * 0.4, 'g').pair(1.18, 1.3, -L * 0.2, 0.05, 0.4, 0.8, 'a');
    k.pair(1.3, 0.8, 0, 0.5, 0.6, L * 0.4, 'd').pair(1, 0, L * 0.24, 0.3, 0.6, 0.6, 'k').pair(1, 0, -L * 0.24, 0.3, 0.6, 0.6, 'k');
    blade('rotor', 0, 4.1, L * 0.3, L * 0.82);
    blade('rotor2', 0, 4.9, -L * 0.32, L * 0.82);
    gunAt = [0, 1, L * 0.42];
  } else if (kind === 'util' || kind === 'scout') {
    const u = kind === 'util', cw = u ? 2 : 1.35, ch = u ? 1.55 : 1.2, cl = L * (u ? 0.4 : 0.34);
    k.box(0, 0.75, L * 0.1, cw, ch, cl, 'p').box(0, 0.85, L * 0.34, cw * 0.84, ch * 0.62, L * 0.12, u ? 'p' : 'g').box(0, 0.75 + ch * 0.45, L * 0.335, cw * 0.76, ch * 0.5, L * 0.08, 'g');
    k.pair(cw / 2 + 0.01, 0.75 + ch * 0.4, L * 0.12, 0.05, ch * 0.44, cl * 0.6, 'g').box(0, 0.75 + ch, L * 0.04, cw * 0.6, 0.5, cl * 0.8, 'd').pair(cw * 0.34, 0.8 + ch, -L * 0.12, 0.26, 0.3, 0.4, 'm');
    k.box(0, 0.75 + ch * 0.55, -L * 0.3, 0.4, 0.46, L * 0.44, 'p').box(0, 0.75 + ch * 0.6, -L * 0.52, 0.12, 1.4, 0.7, 'c').pair(0.55, 0.85 + ch * 0.7, -L * 0.45, 0.8, 0.08, 0.4, 'c').pair(cw / 2 + 0.02, 0.95, -L * 0.04, 0.05, 0.36, 0.5, 'a');
    k.pair(cw * 0.5, 0, L * 0.08, 0.12, 0.1, L * 0.42, 'm').pair(cw * 0.48, 0.05, L * 0.2, 0.1, 0.75, 0.1, 'm').pair(cw * 0.48, 0.05, -L * 0.04, 0.1, 0.75, 0.1, 'm');
    tailRotor(1.6 + ch * 0.6, -L * 0.53);
    blade('rotor', 0, 1.7 + ch, L * 0.06, L * 0.94);
    gunAt = [u ? 0 : cw * 0.6, 0.72, L * (u ? 0.32 : 0.16)];
  } else {
    k.box(0, 1.1, 0, 1.24, 1.4, L * 0.32, 'p').box(0, 1.15, L * 0.26, 1, 0.85, L * 0.24, 'p').box(0, 1.25, L * 0.4, 0.7, 0.5, L * 0.08, 'd');
    k.box(0, 1.95, L * 0.28, 0.82, 0.4, L * 0.13, 'g').box(0, 2.1, L * 0.14, 0.9, 0.55, L * 0.12, 'g').box(0, 2.5, L * 0.14, 0.94, 0.1, L * 0.1, 'c');
    k.pair(0.78, 1.95, -L * 0.05, 0.52, 0.62, L * 0.24, 'd').pair(0.78, 2.05, -L * 0.19, 0.4, 0.36, 0.3, 'm').box(0, 1.8, -L * 0.33, 0.46, 0.56, L * 0.4, 'p').box(0, 1.8, -L * 0.54, 0.14, 1.6, 0.8, 'c').pair(0.6, 1.9, -L * 0.5, 0.9, 0.08, 0.5, 'c');
    k.pair(1.3, 1.6, -0.1, 1.5, 0.14, 0.8, 'd').pair(0.64, 1.35, -0.8, 0.05, 0.4, 0.5, 'a').pair(0.72, 0, L * 0.12, 0.24, 0.5, 0.5, 'k').pair(0.62, 0.4, L * 0.12, 0.12, 0.8, 0.14, 'm').box(0, 0, -L * 0.4, 0.22, 0.44, 0.44, 'k').box(0, 0.4, -L * 0.4, 0.1, 1.45, 0.12, 'm');
    blade('rotor', 0, 3.15, -0.1, L * (s.co ? 0.84 : 0.98));
    if (s.co) blade('rotor2', 0, 3.75, -0.1, L * 0.84); else tailRotor(3.1, -L * 0.55);
    if (s.roof) dish(k, 0, s.co ? 3.8 : 3.2, -0.1, 0.4);
    gunAt = [0, 1, L * 0.34];
  }
  if (am) {
    const px = kind === 'gun' ? 1.75 : kind === 'util' ? 1.5 : 1.75, py = kind === 'gun' ? 1.12 : 1;
    if (kind !== 'gun') k.pair(px - 0.3, py + 0.44, 0.2, 0.9, 0.1, 0.5, 'd');
    k.oct('z', px, py + 0.18, 0, 0.24, 1.3, 'd').oct('z', -px, py + 0.18, 0, 0.24, 1.3, 'd').pair(px, py + 0.06, 0.66, 0.26, 0.24, 0.04, 'k');
    if (am >= 4) for (let i = 0; i < 4; i++) {
      const x = (i % 2 ? 1 : -1) * (i < 2 ? 1.05 : 1.32);
      k.on(`m${i}`, [x, 1.4, 0]).box(x, 1.3, 0.05, 0.2, 0.2, 1.5, 'l').box(x, 1.35, 0.86, 0.12, 0.12, 0.16, 'r').on('hull');
    }
  }
  const tz = -L * (kind === 'gun' ? 0.55 : 0.53);
  if (f === 0 && !s.co && kind !== 'heavy') { const ty = kind === 'gun' ? 3.1 : 1.6 + (kind === 'util' ? 1.55 : 1.2) * 0.6; k.on('hull').box(0.1, ty + 0.85, tz, 0.34, 0.2, 1.9, 'c').box(0.1, ty - 1.05, tz, 0.34, 0.2, 1.9, 'c').box(0.1, ty - 0.9, tz - 0.9, 0.34, 1.8, 0.2, 'c'); }
  if (f === 1) k.on('hull').box(0, 0.62, L * 0.38, 0.36, 0.3, 0.36, 'g').pair(0.5, kind === 'gun' ? 2.5 : 2.4, -L * 0.1, 0.3, 0.34, 1.1, 's');
  const [gx, gy, gz] = gunAt;
  k.on('turret', [gx, gy + 0.1, gz]).box(gx, gy - 0.12, gz, 0.44, 0.26, 0.44, 'd');
  k.on('gun', [gx, gy, gz], 'turret').box(gx, gy - 0.12, gz + 0.2, 0.22, 0.22, 0.4, 'm');
  barrels(k, gy, gz + 0.3, Math.min(1.7, g.b ?? 1.2), g.cal ?? 0.14, g.n && g.n > 2 ? 4 : 1, 0.06);
}

function plane(k: Kit, f: Team, v: VehicleDef) {
  const s = v.s, L = s.L ?? 11, S = s.S ?? 8, fw = s.fw ?? 1.3, fh = fw * 0.94, y = 1.05, bomber = v.cls === 'bomber', wing = s.dl && bomber;
  k.on('hull');
  k.box(0, y, 0, fw, fh, L * 0.6, 'p').box(0, y + fh * 0.12, L * 0.36, fw * 0.8, fh * 0.76, L * 0.16, 'p').box(0, y + fh * 0.22, L * 0.47, fw * 0.52, fh * 0.5, L * 0.1, 'd');
  if (!wing) k.box(0, y + fh * 0.12, -L * 0.38, fw * 0.78, fh * 0.76, L * 0.22, 'p');
  k.box(0, y + fh * 0.86, L * 0.25, fw * 0.56, fh * 0.42, L * 0.13, 'g').box(0, y + fh, L * 0.12, fw * 0.4, fh * 0.2, L * 0.16, 'c');
  k.pair(fw / 2 + 0.02, y + fh * 0.4, L * 0.1, 0.05, fh * 0.34, L * 0.06, 'a');
  // крыло ступенями: стреловидность, дельта или прямое
  const c0 = s.dl ? L * 0.44 : bomber ? L * 0.2 : L * 0.27, half = S / 2 - fw / 2, wy = y + (s.pr ? fh * 0.7 : fh * 0.42), st = 4;
  for (let i = 0; i < st; i++) {
    const ch = c0 * (1 - (s.dl ? 0.24 : 0.13) * i);
    const z = (s.dl ? -L * 0.1 - (c0 - ch) * 0.35 : L * 0.03) - (s.sw ?? 0.3) * (half / st) * i;
    k.pair(fw / 2 + (half / st) * (i + 0.5), wy, z, half / st + 0.03, bomber ? 0.24 : 0.15, ch, i === 3 ? 'c' : 'p');
  }
  if (s.can) k.pair(fw * 0.5 + 0.7, y + fh * 0.6, L * 0.27, 1.4, 0.1, L * 0.08, 'c');
  if (!s.dl) k.pair(fw * 0.4 + S * 0.09, y + fh * 0.5, -L * 0.43, S * 0.2, 0.12, L * 0.11, 'c');
  const fin = bomber ? 2.4 : 1.55;
  if (s.tail === 1) k.box(0, y + fh * 0.8, -L * 0.4, 0.16, fin, L * 0.14, 'p').box(0, y + fh * 0.8 + fin, -L * 0.42, 0.18, 0.22, L * 0.11, 'a');
  if (s.tail === 2) k.pair(fw * 0.46, y + fh * 0.8, -L * 0.4, 0.13, fin * 0.86, L * 0.13, 'p').pair(fw * 0.46, y + fh * 0.8 + fin * 0.86, -L * 0.42, 0.15, 0.2, L * 0.1, 'a');
  if (bomber && !s.tail) {
    // «Лавина» и другие бомбардировщики: классическое оперение хвоста
    k.box(0, y + fh * 0.72, -L * 0.43, 0.2, fin, L * 0.17, 'p')
      .box(0, y + fh * 0.72 + fin, -L * 0.45, 0.22, 0.26, L * 0.1, 'a')
      .pair(fw * 0.4, y + fh * 0.74, -L * 0.45, fw * 0.62, 0.16, L * 0.12, 'p');
    // кормовая турель — бомбардировщик не беззащитен сзади
    k.on('hull').oct('z', 0, y + fh * 0.42, -L * 0.47, 0.34, 0.3, 'c').pair(0.13, y + fh * 0.44, -L * 0.5, 0.07, 0.07, 0.55, 'm');
  }
  // двигатели
  if (s.pr) {
    const spots = s.pr === 1 ? [0] : s.pr === 2 ? [S * 0.2, -S * 0.2] : [S * 0.15, -S * 0.15, S * 0.31, -S * 0.31];
    spots.forEach((x, i) => {
      const z = x === 0 ? L * 0.52 : L * 0.17, py = x === 0 ? y + fh * 0.46 : wy + 0.1;
      if (x !== 0) k.on('hull').box(x, py - 0.36, z - L * 0.1, 0.72, 0.72, L * 0.2, 'd');
      k.on(`prop${i}`, [x, py, z + 0.1]).box(x, py - 0.14, z + 0.12, 0.28, 0.28, 0.3, 'm').box(x, py - 1.05, z + 0.12, 0.2, 2.1, 0.07, 'k').box(x, py - 0.1, z + 0.12, 2.1, 0.2, 0.07, 'k');
    });
  }
  if (s.e) {
    const xs = bomber ? (s.e === 4 ? [S * 0.12, S * 0.24] : [fw * 0.56]) : s.e === 2 ? [fw * 0.3] : [0];
    for (const x of xs) {
      const place = (sx: number) => {
        if (bomber) k.on('hull').box(sx, wing ? wy + 0.16 : wy - 0.8, -L * 0.02, 0.86, 0.76, L * 0.2, 'd').box(sx, wing ? wy + 0.24 : wy - 0.7, L * 0.085, 0.62, 0.54, 0.1, 'k');
        const ez = bomber ? -L * 0.125 : -L * 0.5, ey = bomber ? (wing ? wy + 0.52 : wy - 0.42) : y + fh * 0.5, er = bomber ? 0.3 : s.e === 2 ? fw * 0.24 : fw * 0.32;
        k.on('hull').oct('z', sx, ey, ez, er, 0.5, 'm');
        k.on(`flame${k.v.length}`, [sx, ey, ez - 0.24]).box(sx, ey - er * 0.6, ez - 0.7, er * 1.2, er * 1.2, 0.95, 'f');
      };
      if (x === 0) place(0); else { place(x); place(-x); }
    }
    if (!bomber) k.on('hull').pair(fw * 0.56, y + fh * 0.1, L * 0.14, fw * 0.24, fh * 0.6, L * 0.2, 'd').pair(fw * 0.56, y + fh * 0.16, L * 0.245, fw * 0.18, fh * 0.46, 0.08, 'k');
  }
  // шасси убирается в полёте
  k.on('gear', [0, y, 0]).box(0, 0.4, L * 0.3, 0.12, 0.7, 0.12, 'm').oct('x', 0, 0.28, L * 0.3, 0.28, 0.2, 'k').pair(fw * 0.7, 0.4, -L * 0.06, 0.14, 0.7, 0.14, 'm').oct('x', fw * 0.7, 0.3, -L * 0.06, 0.3, 0.24, 'k').oct('x', -fw * 0.7, 0.3, -L * 0.06, 0.3, 0.24, 'k');
  // подвеска
  const load = v.w.map((w) => W[w]).find((w) => w.kind === 'm' || w.kind === 'd' || w.id === 'nar');
  if (load) {
    const bl = Math.min(3, load.s.b ?? 1.6), bc = load.s.cal ?? 0.2, n = bomber ? s.nb ?? 2 : 4;
    for (let i = 0; i < n; i++) {
      const x = bomber ? (n === 1 ? 0 : (i - (n - 1) / 2) * 0.62) : (i % 2 ? 1 : -1) * (S * (i < 2 ? 0.2 : 0.32)), py = (bomber ? y - 0.12 : wy - 0.2) - bc / 2, z = bomber ? 0 : -L * 0.02 - (i < 2 ? 0 : (s.sw ?? 0.3) * 0.8);
      k.on(`m${i}`, [x, py, z]);
      if (load.id === 'nar') k.oct('z', x, py, z, 0.22, 1.3, 'd').box(x, py - 0.12, z + 0.66, 0.26, 0.24, 0.04, 'k');
      else k.box(x, py - bc / 2, z, bc, bc, bl, load.kind === 'd' ? 's' : 'l').box(x, py - bc * 0.32, z + bl / 2 + bc * 0.3, bc * 0.64, bc * 0.64, bc * 0.6, 'r').box(x, py - 0.03, z - bl * 0.42, bc * 2.3, 0.05, bl * 0.16, 'd').box(x, py - bc * 1.1, z - bl * 0.42, 0.05, bc * 2.2, bl * 0.16, 'd');
    }
  }
  k.on('gun', [0, y + fh * 0.2, L * 0.4]).pair(fw * 0.32, y + fh * 0.16, L * 0.44, 0.12, 0.12, L * 0.09, 'm');
  k.muzzle(fw * 0.32, y + fh * 0.2, L * 0.5).muzzle(-fw * 0.32, y + fh * 0.2, L * 0.5);
  k.on('hull');
  if (f) k.box(0, y + fh * 0.98, -L * 0.12, fw * 0.3, fh * 0.16, L * 0.4, 's').pair(S * 0.36, wy + 0.02, -(s.sw ?? 0.3) * 1.6 - (s.dl ? L * 0.12 : 0), 0.4, bomber ? 0.26 : 0.17, L * 0.12, 'a');
  else k.box(0, y - 0.05, 0, fw * 0.8, 0.08, L * 0.56, 'c').pair(S / 2, wy - 0.02, -(s.sw ?? 0.3) * 2 - (s.dl ? L * 0.12 : 0), 0.16, 0.2, L * 0.16, 'd');
}

function drone(k: Kit, f: Team, v: VehicleDef) {
  const s = v.s, kind = s.k ?? 'quad';
  k.on('hull');
  if (f) k.box(0, kind === 'quad' ? 0.78 : kind === 'wing' ? 0.84 : 1.48, 0.1, 0.24, 0.1, 0.4, 's');
  else k.pair(kind === 'fixed' ? 0.34 : 0.27, kind === 'fixed' ? 1.05 : 0.54, 0.1, 0.06, 0.16, 0.5, 'l');
  if (kind === 'quad') {
    const a = s.S ?? 1.1;
    k.box(0, 0.5, 0, 0.5, 0.2, 0.8, 'p').box(0, 0.7, -0.05, 0.34, 0.1, 0.5, 'c').box(0, 0.48, 0.42, 0.22, 0.18, 0.12, 'g').box(0, 0.56, a * 0.5, a * 1.1, 0.08, 0.1, 'd').box(0, 0.56, -a * 0.5, a * 1.1, 0.08, 0.1, 'd').pair(0.28, 0, 0, 0.06, 0.5, 0.06, 'm').pair(0.28, 0, 0, 0.06, 0.06, 0.8, 'm').box(0, 0.62, -0.42, 0.2, 0.06, 0.05, 'a');
    ([[1, 1], [-1, 1], [1, -1], [-1, -1]] as const).forEach(([sx, sz], i) => {
      const x = sx * a * 0.55, z = sz * a * 0.5;
      k.on('hull').box(x, 0.56, z, 0.14, 0.18, 0.14, 'm');
      k.on(`rotor${i}`, [x, 0.76, z]).box(x, 0.76, z, a * 0.72, 0.03, 0.1, 'k');
    });
    k.on('m0', [0, 0.36, 0.05]).box(0, 0.26, 0.05, 0.2, 0.2, 0.6, 's').box(0, 0.29, 0.4, 0.13, 0.13, 0.14, 'r');
    k.muzzle(0, 0.2, 0.1);
  } else if (kind === 'wing') {
    const S = s.S ?? 3.2;
    k.box(0, 0.5, 0.1, 0.42, 0.36, 2.2, 'p').box(0, 0.54, 1.3, 0.28, 0.26, 0.3, 'r');
    for (let i = 0; i < 3; i++) k.pair(0.2 + (S / 6) * (i + 0.5), 0.58, -0.25 - 0.32 * i, S / 6 + 0.02, 0.1, 1.5 - 0.34 * i, i === 2 ? 'c' : 'p');
    k.pair(S * 0.49, 0.5, -0.95, 0.07, 0.6, 0.5, 'a').box(0, 0.86, -0.4, 0.2, 0.14, 0.5, 'd');
    k.on('prop0', [0, 0.68, -1.12]).box(0, 0.24, -1.14, 0.14, 0.88, 0.05, 'k').box(0, 0.61, -1.14, 0.2, 0.14, 0.14, 'm');
    k.muzzle(0, 0.6, 1.5);
  } else {
    const S = s.S ?? 9;
    k.box(0, 0.9, 0, 0.62, 0.6, 3.6, 'p').box(0, 1, 2, 0.66, 0.66, 0.8, 'c').box(0, 0.7, 1.9, 0.36, 0.3, 0.36, 'g').box(0, 1.05, -2.1, 0.34, 0.34, 1.2, 'p').pair(S * 0.14, 1.32, 0.1, S * 0.26, 0.1, 0.9, 'p').pair(S * 0.38, 1.32, 0.02, S * 0.24, 0.09, 0.7, 'c').pair(0.5, 1.2, -2.4, 0.9, 0.08, 0.5, 'c').pair(0.9, 1.2, -2.4, 0.08, 0.8, 0.5, 'a');
    k.on('prop0', [0, 1.2, -2.75]).box(0, 0.5, -2.78, 0.18, 1.4, 0.06, 'k').box(0, 1.1, -2.78, 0.24, 0.2, 0.18, 'm');
    k.on('gear', [0, 0.9, 0]).box(0, 0.3, 1.5, 0.08, 0.7, 0.08, 'm').pair(0.5, 0.3, -0.4, 0.08, 0.7, 0.08, 'm').oct('x', 0, 0.18, 1.5, 0.18, 0.12, 'k').oct('x', 0.5, 0.18, -0.4, 0.18, 0.12, 'k').oct('x', -0.5, 0.18, -0.4, 0.18, 0.12, 'k');
    for (let i = 0; i < 2; i++) { const x = (i ? 1 : -1) * S * 0.2; k.on(`m${i}`, [x, 1.1, 0.1]).box(x, 1.02, 0.15, 0.18, 0.18, 1.3, 'l').box(x, 1.06, 0.85, 0.11, 0.11, 0.14, 'r').box(x, 1.09, -0.4, 0.5, 0.04, 0.24, 'd'); }
    k.muzzle(-S * 0.2, 1.1, 1).muzzle(S * 0.2, 1.1, 1);
  }
}

export function buildVehicle(v: VehicleDef): VModel {
  const k = new Kit(), s = v.s, g = W[v.w[0]].s;
  switch (v.cls) {
    case 'moto': bike(k, v.f, s, g, v.w[0]); break;
    case 'light': lightCar(k, v.f, s, g, v.w[0]); break;
    case 'truck': supply(k, v.f, s, g); break;
    case 'eng': engineer(k, v.f, s, g); break;
    case 'car': case 'apc': case 'ifv': armour(k, v.f, v); break;
    case 'lt': case 'mbt': case 'ht': tank(k, v.f, v); break;
    case 'spg': spg(k, v.f, v); break;
    case 'mlrs': mlrs(k, v.f, v); break;
    case 'aag': towed(k, v.f, v); break;
    case 'sam': samLauncher(k, v.f, v); break;
    case 'spaag': { const L = s.L ?? 6.6; tracked(k, v.f, L, 3, 1.4, s); aaTurret(k, v.f, 1.4, -0.1, 1.9, g, s.n ?? 2, s.am ?? 0); break; }
    case 'heli': heli(k, v.f, v); break;
    case 'drone': drone(k, v.f, v); break;
    default: plane(k, v.f, v);
  }
  return k.done();
}

export { tubes, rails, station, aaTurret, tankTurret, rocketPack };
