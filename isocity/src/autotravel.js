// Дальний прямой отрезок для автоматической поездки. Ручные стрелки
// по-прежнему перемещают машину на один участок за нажатие.
export function highwayCruiseTarget(city, position, target, direction) {
  if (!city.isRoute || !city.network || !target || (direction !== -1 && direction !== 1)) return null;
  const threshold = city.network.roadWidth / 2 - .25;
  if (Math.abs(position.z - city.network.gateZ) >= threshold) return null;
  if (target.remote && target.edge === city.edge && Number.isFinite(target.x)) {
    return direction * (target.x - position.x) > threshold ? target.x : null;
  }
  if (target.gate && target.direction === direction) return direction * (city.size / 2 - 3);
  return null;
}

// Автоматически держим дистанцию; ручной режим по-прежнему не управляет за игрока.
export function trafficSpeedLimit(position, heading, length, width, traffic) {
  const fx = Math.cos(heading), fz = Math.sin(heading);
  let limit = Infinity;
  for (const other of traffic) {
    const dx = other.pos.x - position.x, dz = other.pos.z - position.z;
    const ahead = dx * fx + dz * fz;
    const side = Math.abs(-dx * fz + dz * fx);
    const otherWidth = other.v.category === 'truck' || other.v.kind === 'bus' ? 2.3 : 1.9;
    if (ahead <= 0 || ahead > 32 || side > (width + otherWidth) / 2 + .5) continue;
    const gap = Math.max(0, ahead - (length + other.v.length) / 2 - 1.5);
    const leadSpeed = Math.max(0, other.speed * Math.cos(other.heading - heading));
    limit = Math.min(limit, Math.sqrt(16 * gap), Math.max(0, leadSpeed + (gap - 3) * 1.2));
  }
  return limit;
}
