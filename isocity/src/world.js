// Одиннадцать городов соединены кольцевой трассой с восточным и западным выездами.
export const CITIES = ['Изосити', 'Сосновск', 'Речной', 'Луговой', 'Горный', 'Солнечный', 'Озерск', 'Берёзов', 'Новый порт', 'Заречье', 'Каменск'];
export const CITY_COUNT = CITIES.length;
export const GATE_ROW = 5;
export function validCity(id) { return Number.isInteger(id) && id >= 0 && id < CITY_COUNT; }
export function neighbour(id, direction) { return (id + direction + CITY_COUNT) % CITY_COUNT; }
export function directionTo(from, to) {
  if (from === to) return 0;
  const east = (to - from + CITY_COUNT) % CITY_COUNT;
  const west = (from - to + CITY_COUNT) % CITY_COUNT;
  return east <= west ? 1 : -1;
}
// Неровный замкнутый контур: край всегда за пределами всей сетки дорог.
export function terrainBoundary(id, size) {
  const outer = size / 2 + 8;
  const points = [];
  for (let side = 0; side < 4; side++) for (let k = 0; k <= 4; k++) {
    const t = -outer + k * outer / 2;
    const wobble = 3 + ((id * 13 + side * 17 + k * 11) % 19);
    if (side === 0) points.push([t, -outer - wobble]);
    if (side === 1) points.push([outer + wobble, t]);
    if (side === 2) points.push([-t, outer + wobble]);
    if (side === 3) points.push([-outer - wobble, -t]);
  }
  return points;
}
// Нерегулярная застройка с пустошами вокруг дорог и плотным центром.
export function urbanCell(id, x, z, blocks) {
  if (id === 0) return true;
  const c = (blocks - 1) / 2;
  const dx = Math.abs(x - c), dz = Math.abs(z - c);
  const limit = 6 + ((id * 7 + x * 3 + z * 5) % 3);
  return dx + dz <= limit;
}
export function savedCity(data) { return validCity(data?.city) ? data.city : 0; }
// Переход разрешён только у края и только при движении по соединительной дороге.
export function exitDirection(x, z, deltaX, gateZ, citySize, roadWidth) {
  if (Math.abs(z - gateZ) >= roadWidth / 2 - 0.25) return 0;
  const exit = citySize / 2 - 3.5;
  return x >= exit && deltaX > 0.1 ? 1 : x <= -exit && deltaX < -0.1 ? -1 : 0;
}
