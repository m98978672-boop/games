// Игровая случайность: в браузере берём ГПСЧ общего движка (window.GamesEngine),
// в тестах и без него — небольшой sfc32.

function sfc32(seed) {
  let a = 0x9e3779b9;
  let b = 0x243f6a88;
  let c = 0xb7e15162;
  let d = (seed | 0) ^ 0xdeadbeef;
  const next = () => {
    a |= 0; b |= 0; c |= 0; d |= 0;
    const t = (((a + b) | 0) + d) | 0;
    d = (d + 1) | 0;
    a = b ^ (b >>> 9);
    b = (c + (c << 3)) | 0;
    c = (c << 21) | (c >>> 11);
    c = (c + t) | 0;
    return (t >>> 0) / 4294967296;
  };
  for (let i = 0; i < 12; i++) next();
  return next;
}

export function createRandom(seed = 1) {
  const engine = typeof window !== 'undefined' ? window.GamesEngine : null;
  const source = engine && typeof engine.rng === 'function' ? engine.rng(seed) : null;
  const next = source ? () => source.next() : sfc32(seed);
  const api = {
    next,
    range: (min, max) => min + (max - min) * next(),
    int: (min, max) => min + Math.floor(next() * (max - min + 1)),
    pick: (list) => list[Math.floor(next() * list.length)],
    chance: (p) => next() < p,
  };
  return api;
}
