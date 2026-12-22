// Фиксированный шаг симуляции. Берём часы общего движка (window.GamesEngine),
// а если папку игры скопировали отдельно от репозитория — считаем сами.

export function createClock({ tickHz = 60, maxSubsteps = 6 } = {}) {
  const engine = typeof window !== 'undefined' ? window.GamesEngine : null;
  if (engine && typeof engine.clock === 'function') return engine.clock({ tickHz, maxSubsteps });
  const step = 1 / tickHz;
  let accumulator = 0;
  return {
    advance(dt, onStep) {
      if (!Number.isFinite(dt) || dt <= 0) return;
      accumulator = Math.min(accumulator + Math.min(dt, 0.1), step * maxSubsteps);
      while (accumulator + 1e-9 >= step) {
        accumulator -= step;
        onStep(step);
      }
    },
  };
}
