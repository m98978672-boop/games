// Покрытие назначается сегментам, перекрёстки всегда остаются городскими.
export const ROAD_TYPES = {
  street: { name: 'Городская дорога', limit: 60 / 3.6, fuelFactor: 1 },
  highway: { name: 'Шоссе', limit: 90 / 3.6, fuelFactor: 0.85 },
  gravel: { name: 'Грунтовая дорога', limit: 40 / 3.6, fuelFactor: 1.4 },
  bridge: { name: 'Городской мост', limit: 60 / 3.6, fuelFactor: 1.1 },
  highwayBridge: { name: 'Мост на трассе', limit: 90 / 3.6, fuelFactor: 1.1 },
};
export function segmentType(axis, row, segment) {
  if (axis !== 'horizontal') return 'street';
  if (row === 5 && segment === 6) return 'bridge';
  if (row === 8) return 'highway';
  return 'street';
}
export function roadTypeAt(x, z, roadX, roadZ, roadWidth) {
  const row = roadZ.findIndex(v => Math.abs(v - z) < roadWidth / 2);
  if (row < 0 || roadX.some(v => Math.abs(v - x) < roadWidth / 2)) return 'street';
  const segment = roadX.findIndex((v, i) => i < roadX.length - 1 && x > v && x < roadX[i + 1]);
  return segment < 0 ? 'street' : segmentType('horizontal', row, segment);
}

// Скорости хранятся в метрах в секунду; ограничение повреждений не
// превращает исправно едущую технику в 21 км/ч на открытой трассе.
export function permittedSpeed(vehicleMax, condition, roadLimit) {
  const health = Math.max(0, Math.min(100, Number.isFinite(condition) ? condition : 100));
  return Math.min(roadLimit, vehicleMax * (.70 + .30 * health / 100));
}
