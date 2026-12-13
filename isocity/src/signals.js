// Отступ перед перекрёстком до видимой стоп-линии; координата машины — центр модели.
export const STOP_LINE_OFFSET = 4.4;
export function stopCenter(intersection, direction, vehicleLength) {
  return intersection - direction * (STOP_LINE_OFFSET + vehicleLength / 2 + 0.15);
}
// Возвращает координату следующего кадра и состояние пересечения линии.
// Начав проезд на разрешающий сигнал, не останавливаемся посреди перекрёстка.
export function signalStep(move, current, proposed, phase, length) {
  if (!move.signal) return { coordinate: proposed, waiting: false, crossed: false };
  const d = move.direction, stop = stopCenter(move.target, d, length);
  const crossed = move.crossedStop || d * (move.start - stop) > 0.01;
  if (crossed) return { coordinate: proposed, waiting: false, crossed: true };
  const allowed = phase === (move.axis === 'x' ? 'EW' : 'NS');
  if (!allowed && d * (proposed - stop) >= 0) return { coordinate: stop, waiting: true, crossed: false };
  return { coordinate: proposed, waiting: false, crossed: allowed && d * (proposed - stop) > 0 };
}
