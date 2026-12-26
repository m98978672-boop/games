// Базовые типы воксельной геометрии. Без зависимостей от Three.js:
// этот же код использует экспорт в Roblox.

/** центр по x/z, низ по y, размеры, цвет, свечение (0..1) */
export type Box = [number, number, number, number, number, number, number, number?];

/** Ряд окон: центр ряда, нормаль по оси, длина ряда, число окон */
export interface Win {
  x: number;
  y: number;
  z: number;
  axis: "x" | "z";
  dir: 1 | -1;
  len: number;
  n: number;
  w: number;
  h: number;
  color: number;
  lit: number; // доля светящихся вечером
}

export interface Chunk {
  boxes: Box[];
  wins: Win[];
}

export type Rng = () => number;
export function rng(seed: number): Rng {
  let s = seed >>> 0;
  return () => {
    s = (s + 0x6d2b79f5) >>> 0;
    let t = s;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}
export const pick = <T,>(r: Rng, a: readonly T[]): T => a[Math.floor(r() * a.length)];
export const hash2 = (x: number, z: number) => {
  const s = Math.sin(x * 127.1 + z * 311.7) * 43758.5453;
  return s - Math.floor(s);
};
/** плавный шум 0..1 */
export function noise(x: number, z: number) {
  const xi = Math.floor(x), zi = Math.floor(z);
  const f = (t: number) => t * t * (3 - 2 * t);
  const u = f(x - xi), v = f(z - zi);
  const a = hash2(xi, zi), b = hash2(xi + 1, zi), c = hash2(xi, zi + 1), d = hash2(xi + 1, zi + 1);
  return a + (b - a) * u + (c - a) * v + (a - b - c + d) * u * v;
}
export function shade(c: number, k: number) {
  const f = (v: number) => Math.max(0, Math.min(255, Math.round(v * k)));
  return (f((c >> 16) & 255) << 16) | (f((c >> 8) & 255) << 8) | f(c & 255);
}
