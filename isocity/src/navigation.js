import { routeSectionAt, directionTo, neighbour, CITY_COUNT } from './world.js?v=realism-speed-1';
import { ruralGuide } from './rural.js?v=realism-speed-1';
import { nearestRoadLine } from './lanes.js?v=realism-speed-1';

// На какой конец трассы выгоднее сначала попасть из города.
export function remoteExit(cityId, edge) {
  const hops = (a, b) => Math.min((b - a + CITY_COUNT) % CITY_COUNT, (a - b + CITY_COUNT) % CITY_COUNT);
  const eastEnd = neighbour(edge, 1);
  if (cityId === edge) return 1;
  if (cityId === eastEnd) return -1;
  const end = hops(cityId, edge) <= hops(cityId, eastEnd) ? edge : eastEnd;
  return directionTo(cityId, end);
}
// Следующий разрешённый шаг по сетке, а не стрелка напрямик сквозь здания.
export function guidance(city, position, target, size, roadWidth) {
  if (!target) return null;
  const pick = (axis, direction) => ({ axis, direction, id: axis === 'x' ? (direction > 0 ? 'sectionEast' : 'sectionWest') : (direction > 0 ? 'sectionSouth' : 'sectionNorth') });
  if (city.isRoute) {
    if (city.network) return ruralGuide(city.network, position, target);
    const b = city.branch;
    if (b && Math.abs(position.z - b.gateZ) > roadWidth / 2 - 0.25) {
      if (target.remote && target.edge === city.edge && Math.abs(position.z - b.stops.at(-1)) > 3) return pick('z', b.side);
      if (target.remote && target.edge === city.edge) return null;
      return pick('z', -b.side);
    }
    if (target.remote && target.edge === city.edge) {
      const current = routeSectionAt(city.edge, position.x, size, roadWidth).index;
      if (current !== b.section) return pick('x', Math.sign(b.section - current));
      return pick('z', b.side);
    }
    return pick('x', target.direction);
  }
  if (target.gate && Math.abs(position.x) > size/2 - 3.5 && Math.abs(position.z-city.roadZ[5]) < roadWidth/2 - .25)
    return pick('x', target.direction);
  const x = nearestRoadLine(city.roadX, position.x), z = nearestRoadLine(city.roadZ, position.z);
  // После старого сохранения или ДТП грузовик может стоять между перекрёстками.
  // Сначала доводим его до ближайшего перекрёстка по текущей дороге.
  const threshold = roadWidth / 2 - 0.25;
  if (Math.abs(position.x - x) >= threshold && Math.abs(position.z - z) < threshold) return pick('x', Math.sign(x - position.x));
  if (Math.abs(position.z - z) >= threshold && Math.abs(position.x - x) < threshold) return pick('z', Math.sign(z - position.z));
  const dx = target.x - x, dz = target.z - z;
  if (Math.abs(dz) > 0.2) return pick('z', Math.sign(dz));
  if (Math.abs(dx) > 0.2) return pick('x', Math.sign(dx));
  return target.gate ? pick('x', target.direction) : null;
}
