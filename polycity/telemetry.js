// Opt-in, bounded frame interval sampling. Nothing is sent over the network.
// Frame intervals are requestAnimationFrame timestamps, not GPU timings.
export function createFrameTelemetry(capacity = 600) {
  if (!Number.isInteger(capacity) || capacity < 1 || capacity > 10000) throw new RangeError('Invalid sample capacity');
  const samples = new Float64Array(capacity);
  let enabled = false, count = 0, next = 0, previous = null;
  function reset() { count = 0; next = 0; previous = null; }
  return {
    setEnabled(value) { enabled = Boolean(value); reset(); },
    reset,
    sample(timestamp, active = true) {
      if (!enabled || !active || !Number.isFinite(timestamp)) { previous = null; return; }
      if (previous !== null && timestamp > previous) {
        samples[next] = timestamp - previous;
        next = (next + 1) % capacity;
        count = Math.min(count + 1, capacity);
      }
      previous = timestamp;
    },
    snapshot() {
      const raw = Array.from({length:count}, (_,i) => samples[(next-count+i+capacity)%capacity]);
      if (!raw.length) return { enabled, raw, fps: null, p50: null, p95: null, p99: null };
      const sorted = [...raw].sort((a,b)=>a-b), quantile = p => sorted[Math.ceil(p*sorted.length)-1];
      return {enabled, raw, fps: 1000*raw.length/raw.reduce((a,b)=>a+b,0), p50:quantile(.5), p95:quantile(.95), p99:quantile(.99)};
    }
  };
}
