// Покрытие назначается сегментам, перекрёстки всегда остаются городскими.
export const ROAD_TYPES = {
  street: { name: 'Городская дорога', limit: 13, fuelFactor: 1 },
  highway: { name: 'Шоссе', limit: 16, fuelFactor: 0.85 },
  gravel: { name: 'Грунтовая дорога', limit: 7, fuelFactor: 1.4 },
  bridge: { name: 'Мост', limit: 9, fuelFactor: 1.1 },
};
export function segmentType(axis, row, segment) {
  if (axis !== 'horizontal') return 'street';
  if (row === 5 && segment === 6) return 'bridge';
  if (row === 2) return 'gravel';
  if (row === 8) return 'highway';
  return 'street';
}
export function roadTypeAt(x, z, roadX, roadZ, roadWidth) {
  const row = roadZ.findIndex(v => Math.abs(v - z) < roadWidth / 2);
  if (row < 0 || roadX.some(v => Math.abs(v - x) < roadWidth / 2)) return 'street';
  const segment = roadX.findIndex((v, i) => i < roadX.length - 1 && x > v && x < roadX[i + 1]);
  return segment < 0 ? 'street' : segmentType('horizontal', row, segment);
}
