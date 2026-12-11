export const FLOOR_HEIGHT = 3.15;
export const floorCount = height => Math.max(1, Math.floor((height - .2) / FLOOR_HEIGHT));
export const floorElevation = floor => (floor - 1) * FLOOR_HEIGHT;
export const FLOOR_SPAWN = Object.freeze({ x: 0, y: -5.85, yaw: 0, pitch: 0, bob: 0, stride: 0 });
// Two rooms per side, joined by cutouts in a central corridor. Dimensions
// and doorless openings are identical on every floor; materials may vary.
export const FLOOR_WALLS = Object.freeze([
  [-7.1, 0, .22, 14.4], [7.1, 0, .22, 14.4], [0, -7.1, 14.4, .22], [0, 7.1, 14.4, .22],
  ...[-1, 1].flatMap(s => [[s * 2, 0, .18, 2.9], [s * 2, -6.2, .18, 1.8], [s * 2, 6.2, .18, 1.8], [s * 4.55, 0, 5, .20],
    ]),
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

const THEMES = Object.freeze([
  { name: 'Жилой дом', rooms: ['bed','lounge','table','shelf'], wall: '#c5bba3', floor: '#a89d83', accent: '#7a9a7f' },
  { name: 'Проектное бюро', rooms: ['desk','shelf','desk','table'], wall: '#aebcc3', floor: '#939fa2', accent: '#637f99' },
  { name: 'Мастерская', rooms: ['bench','shelf','table','bench'], wall: '#b4b2a2', floor: '#999d92', accent: '#a58566' },
  { name: 'Книжный дом', rooms: ['shelf','lounge','shelf','desk'], wall: '#b5ab99', floor: '#a1937c', accent: '#806d89' },
  { name: 'Студия', rooms: ['desk','table','lounge','bench'], wall: '#c0a69c', floor: '#b1a196', accent: '#995f57' },
  { name: 'Гостевой дом', rooms: ['bed','bed','lounge','table'], wall: '#b1baa7', floor: '#9eaa99', accent: '#718b71' },
]);
export function buildingInterior(id) {
  const theme = THEMES[(id - 1) % THEMES.length];
  // The facade number also deterministically controls which side each room
  // is furnished on, the depth and the dimensions of each furniture group.
  const order = id % 4;
  const furniture = Array.from({ length: 4 }, (_, room) => {
    const kind = theme.rooms[(room + order) % 4];
    const side = room < 2 ? -1 : 1, end = room % 2 ? 1 : -1;
    const w = (kind === 'bed' ? 1.35 : 1.46) + (id % 5) * .055;
    const d = kind === 'bed' ? 1.84 : kind === 'shelf' ? .48 : .84;
    return { kind, x: side * (4.8 + ((id + room * 3) % 5) * .18), y: end * (4.83 + ((id + room) % 4) * .12), w, d };
  });
  return { ...theme, furniture };
}
export function furnitureBlocked(layout, x, y, radius = .33) {
  return floorBlocked(x,y,radius) || layout.furniture.some(p => Math.abs(x-p.x) < p.w/2+radius && Math.abs(y-p.y) < p.d/2+radius);
}
