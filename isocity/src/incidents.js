// Упрощённая игровая модель, не реконструкция реальных ДТП.
export const MASSES = { pickup: 2300, box: 4500, dump: 9000, semi: 13000, bus: 8500, fire: 9000, tanker: 10000, van: 2500 };
export function massOf(kind) { return MASSES[kind] || 1600; }
export function impactEnergy(massA, massB, relativeSpeed) {
  if (!(massA > 0) || !(relativeSpeed > 0)) return 0;
  const effectiveMass = Number.isFinite(massB) && massB > 0 ? massA * massB / (massA + massB) : massA;
  return 0.5 * effectiveMass * relativeSpeed * relativeSpeed;
}
export function accidentKind(headingA, headingB) {
  const dot = Math.cos(headingA - headingB);
  return dot < -0.5 ? 'Лобовое столкновение' : dot > 0.5 ? 'Попутное столкновение' : 'Боковое столкновение';
}
export function severity(joules) {
  const kj = joules / 1000;
  if (kj < 25) return { label: 'лёгкое', damage: Math.max(1, Math.round(kj / 4)), penalty: 150, reputation: 1 };
  if (kj < 90) return { label: 'среднее', damage: Math.min(25, Math.round(kj / 4)), penalty: 500, reputation: 3 };
  return { label: 'тяжёлое', damage: Math.min(60, Math.round(kj / 5)), penalty: 1200, reputation: 6 };
}
// SAT в плоскости дороги: длина направлена вдоль heading, без ложных ударов по соседней полосе.
export function rectanglesOverlap(a, b) {
  const axes = [a.heading, a.heading + Math.PI / 2, b.heading, b.heading + Math.PI / 2];
  const dx = b.x - a.x, dz = b.z - a.z;
  return axes.every(angle => {
    const ux = Math.cos(angle), uz = Math.sin(angle);
    const radius = r => Math.abs(Math.cos(r.heading) * ux + Math.sin(r.heading) * uz) * r.length / 2 +
      Math.abs(-Math.sin(r.heading) * ux + Math.cos(r.heading) * uz) * r.width / 2;
    return Math.abs(dx * ux + dz * uz) < radius(a) + radius(b);
  });
}
