// Разгон и торможение перед концом участка; ограничения покрытия и техники соблюдаются.
export function sectionSpeed(speed, maxSpeed, remaining, dt) {
  if (!(dt > 0) || !(remaining > 0)) return 0;
  return Math.min(maxSpeed, Math.max(0, speed) + 6 * dt, Math.sqrt(18 * remaining), remaining / dt);
}

// Сквозной проезд разрешён только когда следующий манёвр — та же полоса.
export function continueStraight(move, nextStep, automatic) {
  return !!automatic && !!move && !!nextStep && move.axis === nextStep.axis && move.direction === nextStep.direction;
}
