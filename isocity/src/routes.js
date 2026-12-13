import { CITY_SIZE, ROAD } from './city.js?v=steady-cruise-1';
import { forestBranch } from './world.js?v=steady-cruise-1';
// 45 протяжённых участков с местом для разгона, а не один сжатый экран.
export const ROUTE_SIZE = (CITY_SIZE - ROAD) * 8 + ROAD;
export function migrateRoutePosition(position, oldSize, edge, gateZ) {
  if (!position || !Number.isFinite(position.x) || !Number.isFinite(position.z)) return position;
  const from = Number.isFinite(oldSize) && oldSize > ROAD ? oldSize : CITY_SIZE;
  if (from === ROUTE_SIZE) return { ...position };
  const oldBranch = forestBranch(edge, from, ROAD, gateZ);
  const newBranch = forestBranch(edge, ROUTE_SIZE, ROAD, gateZ);
  const inBranch = Math.abs(position.z - gateZ) > ROAD / 2 - 0.25 && Math.abs(position.x - oldBranch.x) < ROAD / 2;
  return { x: inBranch ? newBranch.x + position.x - oldBranch.x : position.x * (ROUTE_SIZE - ROAD) / (from - ROAD), z: position.z };
}
