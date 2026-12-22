// Погода живёт в логике игры, а не в рендере: рендер и звук только читают её состояние.
import { createRandom } from '../core/random.js';

export const WEATHER_TYPES = {
  clear: { label: 'Ясно', rain: 0, wind: 0.15, cloud: 0.35, fog: 0.04 },
  rain: { label: 'Дождь', rain: 0.65, wind: 0.35, cloud: 0.78, fog: 0.18 },
  storm: { label: 'Гроза', rain: 1, wind: 0.85, cloud: 1, fog: 0.32 },
  fog: { label: 'Туман', rain: 0.04, wind: 0.08, cloud: 0.55, fog: 0.82 },
};

const FIELDS = ['rain', 'wind', 'cloud', 'fog'];
const NEXT = ['clear', 'rain', 'fog', 'storm', 'clear', 'rain'];

export class Weather {
  constructor(seed = 1) {
    this.random = createRandom(seed);
    this.kind = 'clear';
    this.label = WEATHER_TYPES.clear.label;
    this.timer = 75 + this.random.next() * 75;
    this.thunderTimer = 8 + this.random.next() * 10;
    const base = WEATHER_TYPES.clear;
    for (const field of FIELDS) this[field] = base[field];
    this.target = { ...base };
  }

  set(kind, immediate = false) {
    const next = WEATHER_TYPES[kind] ? kind : 'clear';
    const changed = this.kind !== next;
    this.kind = next;
    this.label = WEATHER_TYPES[next].label;
    this.target = { ...WEATHER_TYPES[next] };
    if (immediate) for (const field of FIELDS) this[field] = this.target[field];
    this.timer = 75 + this.random.next() * 90;
    if (next === 'storm') this.thunderTimer = Math.min(this.thunderTimer, 2 + this.random.next() * 5);
    return changed;
  }

  update(dt, game) {
    const blend = Math.min(1, dt * 0.32);
    for (const field of FIELDS) this[field] += (this.target[field] - this[field]) * blend;
    this.timer -= dt;
    if (this.timer <= 0) {
      let next = this.random.pick(NEXT);
      if (next === this.kind) next = next === 'clear' ? 'rain' : 'clear';
      this.set(next);
      game.emit('weather', { kind: this.kind, label: this.label });
      game.message(`Погода: ${this.label.toLowerCase()}.`);
    }
    if (this.kind === 'storm') {
      this.thunderTimer -= dt;
      if (this.thunderTimer <= 0) {
        const delay = 0.35 + this.random.next() * 1.1;
        const vol = 0.55 + this.random.next() * 0.45;
        game.emit('lightning', { delay, vol });
        game.emit('thunder', { delay, vol });
        this.thunderTimer = 9 + this.random.next() * 16;
      }
    }
  }

  serialize() {
    return { kind: this.kind, timer: this.timer, thunderTimer: this.thunderTimer };
  }

  restore(data) {
    if (!data || !WEATHER_TYPES[data.kind]) return;
    this.set(data.kind, true);
    if (Number.isFinite(data.timer)) this.timer = Math.max(1, data.timer);
    if (Number.isFinite(data.thunderTimer)) this.thunderTimer = Math.max(0.1, data.thunderTimer);
  }
}
