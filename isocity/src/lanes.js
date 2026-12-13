// Правостороннее движение: каждая ось имеет две независимые полосы.
export const PLAYER_LANE = 1.7;
export function nearestRoadLine(lines, value) {
  return lines.reduce((best, line) => Math.abs(line - value) < Math.abs(best - value) ? line : best, lines[0]);
}
export function laneCenter(axis, direction, roadLine) {
  return roadLine + (axis === 'x' ? direction : -direction) * PLAYER_LANE;
}
// Старые сохранения могли находиться посередине дороги или на другой полосе.
export function alignSavedPosition(position, heading, city) {
  const p = { x: position.x, z: position.z };
  // Совместимость со старыми описаниями трасс без местной дорожной сети.
  if (city.isRoute && !city.network) {
    if (city.branch && Math.abs(p.z - city.branch.gateZ) > 3.25 && Math.abs(p.x - city.branch.x) < 3.5) {
      p.x = laneCenter('z', Math.sin(heading) < 0 ? -1 : 1, city.branch.x);
    } else {
      p.z = laneCenter('x', Math.cos(heading) < 0 ? -1 : 1, city.roadZ[0]);
    }
    return p;
  }
  const roadX = city.network?.xs ?? city.roadX, roadZ = city.network?.rows ?? city.roadZ;
  const xLine = nearestRoadLine(roadX, p.x), zLine = nearestRoadLine(roadZ, p.z);
  const dx = Math.abs(p.x - xLine), dz = Math.abs(p.z - zLine);
  // На перекрёстке выбираем направление по сохранённому курсу.
  const horizontal = dx < 3.25 && dz < 3.25 ? Math.abs(Math.cos(heading)) >= Math.abs(Math.sin(heading)) : dz <= dx;
  if (horizontal) p.z = laneCenter('x', Math.cos(heading) < 0 ? -1 : 1, zLine);
  else p.x = laneCenter('z', Math.sin(heading) < 0 ? -1 : 1, xLine);
  return p;
}
// При повороте пересекаем центр перекрёстка и плавно входим в нужную полосу.
// На прямых уже занятая полоса не меняется ни на сантиметр.
export function lanePoint(move, coordinate) {
  const along = Math.abs(coordinate - move.start);
  const merge = Math.min(6, move.distance);
  const t = merge ? Math.min(1, along / merge) : 1;
  const eased = t * t * (3 - 2 * t);
  const across = move.crossStart + (move.lane - move.crossStart) * eased;
  return move.axis === 'x' ? { x: coordinate, z: across } : { x: across, z: coordinate };
}
// В пределах перекрёстка текущая ось может быть смещена на ширину полосы.
export function intersectionAnchor(position, axis, roadX, roadZ, roadWidth) {
  const crossAxis = axis === 'x' ? 'z' : 'x';
  const alongLines = axis === 'x' ? roadX : roadZ;
  const crossLines = axis === 'x' ? roadZ : roadX;
  const along = nearestRoadLine(alongLines, position[axis]);
  const across = nearestRoadLine(crossLines, position[crossAxis]);
  const threshold = roadWidth / 2 - 0.25;
  return Math.abs(position[axis] - along) < threshold && Math.abs(position[crossAxis] - across) < threshold ? along : position[axis];
}
