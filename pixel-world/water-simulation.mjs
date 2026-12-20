// Shared water surface for one connected basin. Levels are fractions of a block.
// This model intentionally caps the current one-block-deep basins; overflow is
// returned to the caller rather than silently treated as stored water.
export function visibleWaterLevel(level) {
  const value = Math.max(0, Math.min(1, Number.isFinite(level) ? level : 0));
  return value === 0 ? 0 : Math.max(.1, Math.ceil(value * 10 - 1e-9) / 10);
}

export function advanceWater(body, seconds, temperature, precipitation, exposed = 1) {
  const dt = Math.max(0, Number.isFinite(seconds) ? seconds : 0);
  const fraction = Math.max(0, Math.min(1, Number.isFinite(exposed) ? exposed : 0));
  const rates = { puddle: 0.004, river: 0.0015, lake: 0.002, sea: 0.0005, ocean: 0.0005 };
  const rate = rates[body.kind] ?? rates.lake;
  let level = Math.max(0, Math.min(1, Number.isFinite(body.level) ? body.level : 0));
  let snow = Math.max(0, Number.isFinite(body.snow) ? body.snow : 0);
  if (precipitation && temperature <= 0) snow += rate * dt * fraction;
  if (precipitation && temperature > 0) level += rate * dt * fraction;
  if (temperature > 2 && snow > 0) {
    const melt = Math.min(snow, rate * dt);
    snow -= melt; level += melt;
  }
  const evaporation = {puddle: 0.0015, lake: 0.00035, river: 0.0004, sea: 0.00008, ocean: 0.00008}[body.kind] ?? 0.00035;
  if (!precipitation && temperature >= 25 && (body.kind !== 'puddle' || (body.drySeconds || 0) >= 120)) level -= evaporation * dt * fraction;
  const overflow = Math.max(0, level - 1);
  return {level: Math.max(0, Math.min(1, level)), snow, overflow};
}
