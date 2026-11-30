export const FLOOR_HEIGHT = 3.15;
export const floorCount = height => Math.max(1, Math.floor((height - .2) / FLOOR_HEIGHT));
export const floorElevation = floor => (floor - 1) * FLOOR_HEIGHT;
export const FLOOR_SPAWN = Object.freeze({ x: 0, y: -5.85, yaw: 0, pitch: 0, bob: 0, stride: 0 });
// Two rooms per side, joined by cutouts in a central corridor. Dimensions
// and doorless openings are identical on every floor; materials may vary.
export const FLOOR_WALLS = Object.freeze([
  [-7.1, 0, .22, 14.4], [7.1, 0, .22, 14.4], [0, -7.1, 14.4, .22], [0, 7.1, 14.4, .22],
  ...[-1, 1].flatMap(s => [[s * 2, 0, .18, 2.9], [s * 2, -6.2, .18, 1.8], [s * 2, 6.2, .18, 1.8], [s * 4.55, 0, 5, .20],
    [s * 5.35, -5.3, 1.5, .78], [s * 5.35, 5.3, 1.5, .78]]),
].map(Object.freeze));
export function floorBlocked(x, y, r = .33) {
  return FLOOR_WALLS.some(([a, b, w, d]) => Math.abs(x - a) < w / 2 + r && Math.abs(y - b) < d / 2 + r);
}
export function dayLighting(time, mode = 0) {
  const minutes = mode === 1 ? 12 * 60 : mode === 2 ? 0 : ((8 * 60 + time * 6) % 1440 + 1440) % 1440;
  const angle = (minutes / 1440 - .25) * Math.PI * 2;
  const transit = Math.min(1, Math.max(0, (Math.sin(angle) + .16) / .60));
  const sun = transit * transit * (3 - 2 * transit);
  return { minutes, sun, direction: [Math.cos(angle) * .76, .32 + .52 * sun, .48] };
}
