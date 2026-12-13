// Одиннадцать городов соединены кольцевой трассой с восточным и западным выездами.
export const CITIES = ['Изосити', 'Сосновск', 'Речной', 'Луговой', 'Горный', 'Солнечный', 'Озерск', 'Берёзов', 'Новый порт', 'Заречье', 'Каменск'];
export const CITY_COUNT = CITIES.length;
export const GATE_ROW = 5;
export const CITY_EXIT_LENGTH = 60;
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
export function exitDirection(x, z, deltaX, gateZ, citySize, roadWidth, approach = 0) {
  if (Math.abs(z - gateZ) >= roadWidth / 2 - 0.25) return 0;
  const exit = citySize / 2 - 3.5 + approach;
  return x >= exit && deltaX > 0.1 ? 1 : x <= -exit && deltaX < -0.1 ? -1 : 0;
}

// Ребро i соединяет город i с его восточным соседом, в обоих направлениях.
export function savedLocation(data) {
  return data?.location?.type === 'route' && validCity(data.location.edge)
    ? { type: 'route', edge: data.location.edge }
    : { type: 'city', id: savedCity(data) };
}
export function nextLocation(location, direction) {
  if (direction !== -1 && direction !== 1) return null;
  if (location.type === 'city' && validCity(location.id))
    return { type: 'route', edge: direction > 0 ? location.id : neighbour(location.id, -1) };
  if (location.type === 'route' && validCity(location.edge))
    return { type: 'city', id: direction > 0 ? neighbour(location.edge, 1) : location.edge };
  return null;
}
export function routeDirection(edge, destination, x, length) {
  const hops = (a, b) => Math.min((b - a + CITY_COUNT) % CITY_COUNT, (a - b + CITY_COUNT) % CITY_COUNT);
  const west = Math.max(0, x + length / 2) + hops(edge, destination) * length;
  const east = Math.max(0, length / 2 - x) + hops(neighbour(edge, 1), destination) * length;
  return east <= west ? 1 : -1;
}
export const BIOME_NAMES = { field: 'Поля', forest: 'Лес', river: 'Река', mountain: 'Горы', village: 'Деревня' };
export function routeBiomes(edge) {
  // Каждая трасса узнаваема; всего две деревни на одиннадцать участков.
  const biomes = ['field', 'forest', 'river', 'mountain', 'field'];
  if (edge === 2 || edge === 7) biomes[4] = 'village';
  const offset = edge % biomes.length;
  return biomes.slice(offset).concat(biomes.slice(0, offset));
}
// Каждый биом разбит на 3² = 9 последовательных проезжих участков.
export const SECTIONS_PER_BIOME = 9;
export function routeSectionAt(edge, x, size, roadWidth = 7) {
  const zones = routeBiomes(edge);
  const total = zones.length * SECTIONS_PER_BIOME;
  const half = (size - roadWidth) / 2;
  const index = Math.min(total - 1, Math.max(0, Math.floor((x + half) / (2 * half) * total)));
  const biomeIndex = Math.floor(index / SECTIONS_PER_BIOME);
  return { index, total, biomeIndex, biome: zones[biomeIndex], inBiome: index % SECTIONS_PER_BIOME + 1 };
}
export function routeBiomeAt(edge, x, size, roadWidth = 7) {
  return routeSectionAt(edge, x, size, roadWidth).biome;
}
// Центр следующего участка либо граница, ведущая в соседний город.
export function routeSectionTarget(edge, x, direction, size, roadWidth = 7) {
  if (direction !== -1 && direction !== 1) return null;
  const section = routeSectionAt(edge, x, size, roadWidth);
  const target = section.index + direction;
  const half = (size - roadWidth) / 2;
  if (target < 0 || target >= section.total) return direction * (size / 2 - 3);
  return -half + (target + 0.5) * (2 * half / section.total);
}
// При движении по городу — следующий перекрёсток на соответствующей оси.
export function citySectionTarget(coordinate, lines, direction) {
  if (direction !== -1 && direction !== 1) return null;
  const ordered = direction > 0 ? lines : [...lines].reverse();
  return ordered.find(value => direction * (value - coordinate) > 0.2) ?? null;
}

// Одна лесная просека на каждой трассе: примыкает к центру участка в лесном биоме.
export function forestBranch(edge, size, roadWidth, gateZ) {
  const section = routeBiomes(edge).indexOf('forest') * SECTIONS_PER_BIOME + 4;
  const total = routeBiomes(edge).length * SECTIONS_PER_BIOME;
  const half = (size - roadWidth) / 2;
  const x = -half + (section + 0.5) * (2 * half / total);
  const side = edge % 2 ? 1 : -1;
  return { x, gateZ, side, section, stops: [gateZ, gateZ + side * 14, gateZ + side * 28, gateZ + side * 42] };
}
