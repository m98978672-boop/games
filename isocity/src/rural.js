import { forestBranch, routeBiomes, SECTIONS_PER_BIOME, routeSectionAt, routeSectionTarget, citySectionTarget } from './world.js?v=rural-network-2';
import { nearestRoadLine, intersectionAnchor } from './lanes.js?v=rural-network-2';

// Три поперечные дороги в каждом биоме и две продольные дороги через все биомы.
export const RURAL_SPAN = 60;
export function ruralNetwork(edge, size, roadWidth, gateZ) {
  const half = (size - roadWidth) / 2;
  const biomeCount = routeBiomes(edge).length;
  const sectionWidth = (size - roadWidth) / (biomeCount * SECTIONS_PER_BIOME);
  const junctions = Array.from({ length: biomeCount * 3 }, (_, n) => {
    const section = Math.floor(n / 3) * SECTIONS_PER_BIOME + [1, 4, 7][n % 3];
    return { index: n, section, x: -half + (section + .5) * sectionWidth };
  });
  const stopsAt = offsets => offsets.map(offset => gateZ + offset);
  return {
    edge, gateZ, size, roadWidth, junctions, xs: junctions.map(n => n.x),
    rows: [gateZ - RURAL_SPAN, gateZ, gateZ + RURAL_SPAN],
    crossStops: stopsAt([-RURAL_SPAN, -40, -20, 0, 20, 40, RURAL_SPAN]),
    // Старые остановки лесного съезда сохраняют координаты старых сохранений.
    forestStops: stopsAt([-RURAL_SPAN, -42, -28, -14, 0, 14, 28, 42, RURAL_SPAN]),
    branch: forestBranch(edge, size, roadWidth, gateZ),
  };
}
export function ruralSitePosition(site, network) {
  if (site.node !== undefined) return { x: network.junctions[site.node].x, z: network.gateZ + site.side * RURAL_SPAN };
  return { x: network.branch.x, z: network.branch.stops.at(-1) };
}
export function ruralOnRoad(network, x, z, margin = .25) {
  const w = network.roadWidth / 2 - margin, { xs, rows, gateZ } = network;
  if (Math.abs(z - gateZ) < w) return true;
  if (x >= xs[0] - w && x <= xs.at(-1) + w && rows.some(row => Math.abs(z - row) < w)) return true;
  return z >= rows[0] - w && z <= rows[2] + w && xs.some(line => Math.abs(x - line) < w);
}
// Куда переместит одна стрелка: по основной трассе, боковой дороге или съезду.
export function ruralStep(network, position, axis, direction) {
  if (direction !== -1 && direction !== 1) return null;
  const threshold = network.roadWidth / 2 - .25;
  const xLine = nearestRoadLine(network.xs, position.x), zLine = nearestRoadLine(network.rows, position.z);
  if (axis === 'x') {
    if (Math.abs(position.z - zLine) >= threshold) return null;
    if (zLine === network.gateZ) {
      // После восстановления сохранения машина может стоять до развязки
      // внутри её участка. Сначала доезжаем до неё, не перескакивая съезд.
      const section = routeSectionAt(network.edge, position.x, network.size, network.roadWidth);
      const junction = network.junctions.find(item => item.section === section.index);
      if (junction && direction * (junction.x - position.x) >= threshold) return junction.x;
      return routeSectionTarget(network.edge, position.x, direction, network.size, network.roadWidth);
    }
    const anchor = intersectionAnchor(position, 'x', network.xs, network.rows, network.roadWidth);
    return citySectionTarget(anchor, network.xs, direction);
  }
  if (axis === 'z') {
    if (Math.abs(position.x - xLine) >= threshold) return null;
    const isForest = Math.abs(xLine - network.branch.x) < .01;
    const stops = isForest ? network.forestStops : network.crossStops;
    const anchor = intersectionAnchor(position, 'z', network.xs, stops, network.roadWidth);
    return citySectionTarget(anchor, stops, direction);
  }
  return null;
}
export function ruralGuide(network, position, target) {
  if (!target) return null;
  const result = (axis, direction) => ({ axis, direction, id: axis === 'x' ? direction > 0 ? 'sectionEast' : 'sectionWest' : direction > 0 ? 'sectionSouth' : 'sectionNorth' });
  const threshold = network.roadWidth / 2 - .25;
  const nearestX = nearestRoadLine(network.xs, position.x), nearestRow = nearestRoadLine(network.rows, position.z);
  const onJunction = Math.abs(position.x - nearestX) < threshold;
  const onRow = Math.abs(position.z - nearestRow) < threshold;
  const remote = target.remote && target.edge === network.edge;
  if (remote && Math.hypot(position.x - target.x, position.z - target.z) < 5.5) return null;
  if (onRow && nearestRow === network.gateZ) {
    if (!remote) return result('x', target.direction);
    const now = routeSectionAt(network.edge, position.x, network.size, network.roadWidth).index;
    const dest = routeSectionAt(network.edge, target.x, network.size, network.roadWidth).index;
    if (now !== dest) return result('x', Math.sign(dest - now));
    if (!onJunction || Math.abs(nearestX - target.x) >= threshold) return result('x', Math.sign(target.x - position.x));
    return result('z', Math.sign(target.z - network.gateZ));
  }
  if (onRow && nearestRow !== network.gateZ) {
    if (!onJunction) {
      const goalX = remote ? target.x : nearestX;
      return result('x', Math.sign(goalX - position.x) || Math.sign(nearestX - position.x) || 1);
    }
    if (remote && Math.abs(nearestX - target.x) > threshold) return result('x', Math.sign(target.x - nearestX));
    return result('z', Math.sign((remote ? target.z : network.gateZ) - position.z));
  }
  // На поперечной дороге: к целевой точке на ней, иначе — к удобной продольной дороге.
  if (!onJunction) return null;
  if (remote && Math.abs(nearestX - target.x) < threshold) return result('z', Math.sign(target.z - position.z));
  const sameSide = remote && Math.sign(target.z - network.gateZ) === Math.sign(position.z - network.gateZ);
  const row = sameSide && Math.abs(position.z - network.gateZ) > RURAL_SPAN / 2 ? network.gateZ + Math.sign(position.z - network.gateZ) * RURAL_SPAN : network.gateZ;
  return result('z', Math.sign(row - position.z));
}
