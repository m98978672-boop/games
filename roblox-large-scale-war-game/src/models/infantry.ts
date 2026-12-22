import type { Team } from '../data/factions';
import type { WeaponDef } from '../data/weapons';
import { Kit, type VModel } from './kit';

/** Ручное оружие. Рукоятка в точке (ox, oy, oz), ствол вперёд. */
export function handGun(k: Kit, w: WeaponDef, ox: number, oy: number, oz: number, q = 1) {
  const s = w.s, wood = w.f ? 'w' : 'd', B = (x: number, y: number, z: number, a: number, b: number, c: number, col: string) =>
    k.box(ox + x * q, oy + y * q, oz + z * q, a * q, b * q, c * q, col);
  if (w.cat === 'grenade') {
    k.oct('y', ox, oy + 0.02 * q, oz + 0.05 * q, 0.09 * q, 0.2 * q, w.f ? 's' : 'd');
    B(0, 0.12, 0.05, 0.07, 0.06, 0.07, 'm'); B(0.07, 0.02, 0.05, 0.03, 0.14, 0.05, 'l');
    k.muzzle(ox, oy, oz + 0.2 * q);
    return;
  }
  if (w.cat === 'pistol') {
    const b = s.b ?? 0.22, rev = b > 0.3;
    B(0, 0, 0.08, 0.06, 0.09, b + 0.12, 'm'); B(0, -0.15, -0.05, 0.055, 0.18, 0.09, rev ? 'w' : 'k'); B(0, 0.02, 0.16 + b * 0.7, 0.035, 0.04, b * 0.5, 'k');
    if (rev) k.oct('z', ox, oy + 0.03 * q, oz + 0.05 * q, 0.06 * q, 0.12 * q, 'd');
    k.muzzle(ox, oy + 0.04 * q, oz + (0.2 + b) * q);
    return;
  }
  if (s.tube) {
    const L = s.b ?? 1.1, r = s.tube / 2;
    k.oct('z', ox, oy, oz + 0.1 * q, r * q, L * q, w.f ? 's' : 'd');
    k.oct('z', ox, oy, oz + (0.1 - L / 2) * q, r * 1.3 * q, 0.12 * q, 'm');
    B(0, -r - 0.16, 0.05, 0.06, 0.16, 0.07, 'k'); B(0, -r - 0.14, 0.32, 0.05, 0.14, 0.06, 'k');
    if (s.sc) { B(-r - 0.06, -0.02, 0.2, 0.1, 0.14, 0.22, 'd'); B(-r - 0.06, 0.02, 0.32, 0.07, 0.08, 0.03, 'g'); }
    k.on('m0', [ox, oy, oz + (0.1 + L / 2) * q], 'arms');
    if (s.cal) { k.oct('z', ox, oy, oz + (0.18 + L / 2) * q, (s.cal / 2) * q, 0.24 * q, 'l'); k.oct('z', ox, oy, oz + (0.36 + L / 2) * q, (s.cal / 4) * q, 0.18 * q, 'r'); }
    else k.oct('z', ox, oy, oz + (0.12 + L / 2) * q, r * 0.72 * q, 0.1 * q, 'r');
    k.on('arms').muzzle(ox, oy, oz + (0.5 + L / 2) * q);
    return;
  }
  const b = s.b ?? 0.5, bp = s.bp ? -0.2 : 0;
  B(0, -0.04, 0.02 + bp / 2, 0.075, 0.13, 0.44 - bp, 'm');
  B(0, 0, 0.24 + b / 2, 0.036, 0.036, b, 'k');
  if (s.n === 2) B(0, -0.045, 0.24 + b / 2, 0.036, 0.036, b, 'k');
  B(0, -0.045, 0.24 + b * 0.27, 0.07, 0.085, b * 0.52, wood);
  B(0, -0.19, -0.09, 0.05, 0.16, 0.07, 'k');
  if (w.cat === 'launcher') k.oct('z', ox, oy + 0.01 * q, oz + (0.3 + b / 2) * q, 0.055 * q, b * q, 'k');
  if (s.st === 2) { B(0, -0.08, -0.36, 0.06, 0.15, 0.3, wood); B(0, -0.11, -0.52, 0.065, 0.2, 0.04, 'k'); }
  else if (s.st === 1) { B(0, 0, -0.32, 0.03, 0.04, 0.26, 'm'); B(0, -0.1, -0.45, 0.04, 0.16, 0.03, 'm'); }
  const mz = 0.1 + bp;
  if (s.mg === 'box') B(0, -0.26, mz, 0.05, 0.23, 0.11, 'k');
  if (s.mg === 'curve') { B(0, -0.17, mz, 0.05, 0.14, 0.11, 'k'); B(0, -0.29, mz + 0.045, 0.05, 0.13, 0.11, 'k'); }
  if (s.mg === 'drum') k.oct('x', ox, oy - 0.15 * q, oz + mz * q, 0.12 * q, 0.12 * q, 'k');
  if (s.mg === 'top') B(0, 0.09, mz, 0.05, 0.2, 0.1, 'k');
  if (s.sc === 1) { B(0, 0.09, 0, 0.05, 0.06, 0.14, 'd'); B(0, 0.1, 0.075, 0.035, 0.035, 0.02, 'g'); }
  if (s.sc === 2) { k.oct('z', ox, oy + 0.15 * q, oz + 0.02 * q, 0.04 * q, 0.34 * q, 'd'); k.oct('z', ox, oy + 0.15 * q, oz + 0.2 * q, 0.05 * q, 0.05 * q, 'g'); }
  if (s.bi) { B(0.06, -0.24, 0.2 + b * 0.75, 0.025, 0.24, 0.025, 'm'); B(-0.06, -0.24, 0.2 + b * 0.75, 0.025, 0.24, 0.025, 'm'); }
  k.muzzle(ox, oy + 0.02 * q, oz + (0.3 + b) * q);
}

/** Боец. Гранит: шинель, глухой шлем с очками. Степь: панама, шарф, скатка. */
export function buildSoldier(f: Team, w: WeaponDef | null): VModel {
  const k = new Kit();
  for (const [role, x] of [['legL', -0.15], ['legR', 0.15]] as const) {
    k.on(role, [x, 0.86, 0]);
    k.box(x, 0.14, 0, 0.25, 0.72, 0.27, 't').box(x, 0, 0.04, 0.27, 0.2, 0.36, 'b');
    if (f) k.box(x, 0.4, 0.14, 0.2, 0.16, 0.05, 's');
  }
  k.on('hull');
  k.box(0, 0.82, 0, 0.56, 0.68, 0.32, 'u').box(0, 0.96, 0, 0.61, 0.42, 0.38, 'v').box(0, 1.5, 0, 0.33, 0.3, 0.33, 'n');
  if (f === 0) {
    k.box(0, 0.6, 0, 0.6, 0.26, 0.36, 'u').box(0, 1.45, 0, 0.52, 0.12, 0.44, 'q');
    k.box(0, 1.62, -0.02, 0.43, 0.27, 0.45, 'h').box(0, 1.58, 0.18, 0.37, 0.11, 0.09, 'g').box(0, 1.5, 0.16, 0.3, 0.1, 0.06, 'v');
    k.box(0, 0.98, -0.28, 0.46, 0.5, 0.2, 'j').pair(0.31, 1.28, 0, 0.05, 0.14, 0.16, 'a');
  } else {
    k.box(0, 1.72, 0, 0.62, 0.05, 0.62, 'h').box(0, 1.77, 0, 0.4, 0.15, 0.4, 'h').box(0, 1.41, 0.02, 0.44, 0.14, 0.42, 'q').box(0.1, 1.22, 0.2, 0.12, 0.22, 0.06, 'q');
    k.oct('x', 0, 1.44, -0.27, 0.1, 0.62, 's').box(0, 0.96, -0.26, 0.42, 0.38, 0.18, 's').pair(0.15, 0.98, 0.21, 0.17, 0.2, 0.1, 's');
  }
  const tube = w && w.s.tube;
  k.on('arms', [0, 1.34, 0]);
  const sleeve = f ? 'n' : 'u';
  k.box(0.35, 1.18, 0.06, 0.17, 0.22, 0.3, 'u').box(0.28, 1.14, 0.3, 0.14, 0.15, 0.28, sleeve).box(0.18, 1.12, 0.42, 0.13, 0.13, 0.13, 'n');
  k.box(-0.35, 1.18, 0.08, 0.17, 0.22, 0.32, 'u').box(-0.22, 1.14, 0.38, 0.14, 0.15, 0.36, sleeve).box(-0.06, 1.1, 0.58, 0.14, 0.13, 0.14, 'n');
  if (w) handGun(k, w, tube ? 0.3 : 0.12, tube ? 1.55 : 1.26, tube ? 0.12 : 0.4, 1.05);
  return k.done();
}

/** Отдельная модель оружия для арсенала и инструментов Roblox */
export function buildWeapon(w: WeaponDef): VModel {
  const k = new Kit(), s = w.s;
  if (w.f !== undefined) {
    k.par.arms = 'hull';
    k.on('arms', [0, 0, 0]);
    handGun(k, w, 0, 0, 0);
    return k.done();
  }
  const b = s.b ?? 1.6, cal = s.cal ?? 0.2, n = s.n ?? 1, y = 0.7;
  const stand = (l: number) => k.on('hull').box(0, 0, 0, 1.1, 0.12, l, 'w').box(0, 0.12, l * 0.3, 0.8, y - cal / 2 - 0.12, 0.16, 'w').box(0, 0.12, -l * 0.3, 0.8, y - cal / 2 - 0.12, 0.16, 'w');
  if (w.cat === 'mlrs') {
    stand(b * 0.9);
    const cols = Math.min(4, Math.ceil(Math.sqrt(n))), rows = Math.min(3, Math.ceil(n / cols)), c = cal + 0.06;
    k.on('gun', [0, y, 0]);
    for (let i = 0; i < rows; i++) for (let j = 0; j < cols; j++) k.oct('z', (j - (cols - 1) / 2) * c, y + i * c, 0, cal / 2, b, i % 2 === j % 2 ? 'p' : 'c');
    k.box(0, y - c / 2, b * 0.25, cols * c + 0.08, rows * c, 0.14, 'd').box(0, y - c / 2, -b * 0.25, cols * c + 0.08, rows * c, 0.14, 'd').muzzle(0, y, b / 2 + 0.3);
  } else if (w.kind === 'm' || w.kind === 'd' || w.kind === 'x' || w.id === 'nar') {
    stand(b * 0.8);
    k.on('m0', [0, y, 0]);
    k.oct('z', 0, y, 0, cal / 2, b * 0.8, w.kind === 'd' ? 's' : 'l').oct('z', 0, y, b * 0.46, cal * 0.34, b * 0.14, 'r').oct('z', 0, y, -b * 0.42, cal * 0.36, b * 0.08, 'm');
    k.box(0, y - 0.02, -b * 0.34, cal * 2.6, 0.05, b * 0.16, 'd').box(0, y - cal * 1.3, -b * 0.34, 0.05, cal * 2.6, b * 0.16, 'd');
    if (w.kind === 'm') k.box(0, y - 0.02, b * 0.06, cal * 2.2, 0.05, b * 0.12, 'd').box(0, y - cal * 1.1, b * 0.06, 0.05, cal * 2.2, b * 0.12, 'd');
    if (w.id === 'bgl') k.box(0, y + cal * 0.3, 0, b * 0.9, 0.07, b * 0.2, 'c');
    k.muzzle(0, y, b * 0.6);
  } else {
    stand(b * 0.7);
    k.on('gun', [0, y, 0]);
    k.box(0, y - cal, -b * 0.36, cal * 2.4 + (n > 1 ? 0.3 : 0), cal * 2.2, b * 0.3, 'd').box(cal * 1.4 + 0.1, y - cal * 0.6, -b * 0.34, cal, cal * 1.4, b * 0.14, 's');
    const spots = n === 1 ? [[0, 0]] : n === 2 ? [[-0.16, 0], [0.16, 0]] : [[-0.12, -0.1], [0.12, -0.1], [-0.12, 0.12], [0.12, 0.12]];
    for (const [x, dy] of spots) {
      k.oct('z', x, y + dy, b * 0.28, cal / 2, b, 'p').oct('z', x, y + dy, b * 0.75, cal * 0.66, b * 0.09, 'k');
      k.muzzle(x, y + dy, b * 0.82);
    }
    if (w.cat === 'cannon' || w.cat === 'howitzer') k.oct('z', 0, y, b * 0.24, cal * 0.72, b * 0.16, 'd').box(0, y + cal * 0.5, 0, cal * 0.7, cal * 0.5, b * 0.4, 'd');
  }
  return k.done();
}
