// Дальний прямой отрезок для автоматической поездки. Ручные стрелки
// по-прежнему перемещают машину на один участок за нажатие.
export function highwayCruiseTarget(city, position, target, direction) {
  if (!city.isRoute || !city.network || !target || (direction !== -1 && direction !== 1)) return null;
  const threshold = city.network.roadWidth / 2 - .25;
  if (Math.abs(position.z - city.network.gateZ) >= threshold) return null;
  if (target.remote && target.edge === city.edge && Number.isFinite(target.x)) {
    return direction * (target.x - position.x) > threshold ? target.x : null;
  }
  if (target.gate && target.direction === direction) {
    const end = direction * (city.size / 2 - 3);
    return direction * (end - position.x) > .001 ? end : null;
  }
  return null;
}

// Автоматически держим дистанцию; ручной режим по-прежнему не управляет за игрока.
export function trafficSpeedLimit(position, heading, length, width, traffic, selfSpeed = 0) {
  const fx = Math.cos(heading), fz = Math.sin(heading);
  let limit = Infinity;
  for (const other of traffic) {
    const dx = other.pos.x - position.x, dz = other.pos.z - position.z;
    const ahead = dx * fx + dz * fz;
    const side = Math.abs(-dx * fz + dz * fx);
    const otherWidth = other.v.category === 'truck' || other.v.kind === 'bus' ? 2.3 : 1.9;
    if (ahead <= 0 || ahead > 100 || side > (width + otherWidth) / 2 + .5) continue;
    const gap = Math.max(0, ahead - (length + other.v.length) / 2 - 1.5);
    const relativeHeadingSpeed = other.speed * Math.cos(other.heading - heading);
    const leadSpeed = Math.max(0, relativeHeadingSpeed), closing = Math.max(0, -relativeHeadingSpeed);
    // При движущейся впереди машине учитываем её скорость, а не тормозим
    // так, будто перед нами неподвижная стена. Запас — около секунды пути.
    const braking = closing ? Math.sqrt(closing * closing + 16 * gap) - closing : Math.sqrt(leadSpeed * leadSpeed + 16 * gap);
    const headway = Math.max(0, leadSpeed - closing + (gap - 3 - Math.max(0, selfSpeed) * .8) * 1.2);
    limit = Math.min(limit, braking, headway);
  }
  return limit;
}
