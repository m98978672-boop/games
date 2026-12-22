/** Tiny procedural sound engine — every shot and click is synthesised with WebAudio. */
import type { SfxName } from "./timeline";
import type { ShotSound } from "./weapons";

export type Burst = {
  dur: number;
  gain: number;
  freq: number;
  to?: number;
  q?: number;
  type?: BiquadFilterType;
  delay?: number;
  attack?: number;
};

export type Tone = { freq: number; to?: number; dur: number; gain: number; type?: OscillatorType; delay?: number };

export class Sfx {
  protected ctx: AudioContext | null = null;
  protected master!: GainNode;
  protected noise!: AudioBuffer;
  enabled = true;
  private lastShot = 0;

  unlock() {
    if (!this.ctx) {
      const Ctx = window.AudioContext ?? (window as unknown as { webkitAudioContext: typeof AudioContext }).webkitAudioContext;
      if (!Ctx) return;
      this.ctx = new Ctx();
      const comp = this.ctx.createDynamicsCompressor();
      comp.threshold.value = -16;
      comp.ratio.value = 6;
      this.master = this.ctx.createGain();
      this.master.gain.value = 0.55;
      this.master.connect(comp);
      comp.connect(this.ctx.destination);
      const len = this.ctx.sampleRate * 2;
      this.noise = this.ctx.createBuffer(1, len, this.ctx.sampleRate);
      const data = this.noise.getChannelData(0);
      for (let i = 0; i < len; i++) data[i] = Math.random() * 2 - 1;
    }
    if (this.ctx.state === "suspended") void this.ctx.resume();
  }

  dispose() {
    void this.ctx?.close();
    this.ctx = null;
  }

  protected get ready() {
    return this.enabled && this.ctx && this.ctx.state === "running";
  }

  protected burst({ dur, gain, freq, to, q = 0.8, type = "lowpass", delay = 0, attack = 0.002 }: Burst) {
    const ctx = this.ctx!;
    const t = ctx.currentTime + delay;
    const src = ctx.createBufferSource();
    src.buffer = this.noise;
    src.loop = true;
    const filter = ctx.createBiquadFilter();
    filter.type = type;
    filter.Q.value = q;
    filter.frequency.setValueAtTime(freq, t);
    if (to) filter.frequency.exponentialRampToValueAtTime(to, t + dur);
    const g = ctx.createGain();
    g.gain.setValueAtTime(0.0001, t);
    g.gain.exponentialRampToValueAtTime(gain, t + attack);
    g.gain.exponentialRampToValueAtTime(0.0001, t + dur);
    src.connect(filter).connect(g).connect(this.master);
    src.start(t, Math.random());
    src.stop(t + dur + 0.05);
  }

  protected tone({ freq, to, dur, gain, type = "sine", delay = 0 }: Tone) {
    const ctx = this.ctx!;
    const t = ctx.currentTime + delay;
    const osc = ctx.createOscillator();
    osc.type = type;
    osc.frequency.setValueAtTime(freq, t);
    if (to) osc.frequency.exponentialRampToValueAtTime(to, t + dur);
    const g = ctx.createGain();
    g.gain.setValueAtTime(gain, t);
    g.gain.exponentialRampToValueAtTime(0.0001, t + dur);
    osc.connect(g).connect(this.master);
    osc.start(t);
    osc.stop(t + dur + 0.02);
  }

  shot(kind: ShotSound) {
    if (!this.ready) return;
    const now = this.ctx!.currentTime;
    if (kind === "minigun") {
      if (now - this.lastShot < 0.055) return;
      this.lastShot = now;
      this.burst({ dur: 0.09, gain: 0.45, freq: 2600, to: 500 });
      this.tone({ freq: 130, to: 60, dur: 0.07, gain: 0.3, type: "square" });
      return;
    }
    const table: Record<Exclude<ShotSound, "minigun">, [number, number, number, number, number]> = {
      // duration, gain, filter start, thump freq, thump gain
      pistol: [0.16, 0.6, 4200, 180, 0.45],
      magnum: [0.34, 0.85, 3000, 130, 0.8],
      smg: [0.1, 0.45, 3800, 170, 0.3],
      rifle: [0.2, 0.62, 3200, 140, 0.55],
      heavy: [0.26, 0.72, 2600, 115, 0.65],
      shotgun: [0.42, 0.95, 2000, 95, 0.85],
      sniper: [0.7, 1.0, 2800, 100, 0.95],
      mg: [0.13, 0.55, 2800, 120, 0.45],
      rocket: [1.1, 0.9, 900, 70, 0.7],
    };
    const [dur, gain, freq, thump, tg] = table[kind];
    this.burst({ dur, gain, freq, to: freq * 0.12 });
    this.burst({ dur: 0.03, gain: gain * 0.5, freq: 5000, type: "highpass" });
    this.tone({ freq: thump, to: thump * 0.35, dur: Math.min(0.3, dur), gain: tg });
    if (kind === "sniper") this.burst({ dur: 0.8, gain: 0.18, freq: 900, to: 200, delay: 0.14 });
    if (kind === "rocket") this.burst({ dur: 0.9, gain: 0.4, freq: 300, to: 2600, type: "bandpass", q: 1.2 });
  }

  action(name: SfxName) {
    if (!this.ready) return;
    const tick = (delay: number, freq: number, gain: number, dur = 0.035) =>
      this.burst({ dur, gain, freq, q: 3, type: "bandpass", delay });
    switch (name) {
      case "click":
        tick(0, 3200, 0.5);
        break;
      case "magOut":
        tick(0, 2000, 0.45);
        this.burst({ dur: 0.14, gain: 0.18, freq: 1400, to: 600, type: "bandpass", q: 2, delay: 0.02 });
        break;
      case "magIn":
        tick(0, 1100, 0.7, 0.07);
        tick(0.055, 2900, 0.55);
        this.tone({ freq: 190, to: 90, dur: 0.08, gain: 0.3 });
        break;
      case "rack":
      case "boltBack":
      case "pumpBack":
        tick(0, 1600, 0.6, 0.06);
        this.burst({ dur: 0.12, gain: 0.25, freq: 2500, to: 1200, type: "bandpass", q: 2, delay: 0.03 });
        break;
      case "slam":
      case "pumpFwd":
      case "boltFwd":
        tick(0, 2400, 0.8, 0.045);
        tick(0.028, 900, 0.6, 0.06);
        break;
      case "boltUp":
      case "boltDown":
        tick(0, 2100, 0.5);
        break;
      case "slap":
        this.burst({ dur: 0.09, gain: 0.7, freq: 1100, to: 300 });
        tick(0.015, 3300, 0.6);
        break;
      case "shell":
        tick(0, 1300, 0.45, 0.05);
        tick(0.07, 2600, 0.35);
        break;
      case "cover":
      case "coverClose":
        tick(0, 800, 0.75, 0.08);
        tick(0.05, 2200, 0.45);
        break;
      case "cylOpen":
      case "hinge":
        tick(0, 2500, 0.45);
        tick(0.09, 1500, 0.35);
        break;
      case "cylClose":
      case "snap":
        tick(0, 3000, 0.7);
        this.tone({ freq: 240, to: 110, dur: 0.07, gain: 0.3 });
        break;
      case "rocketIn":
        this.burst({ dur: 0.22, gain: 0.3, freq: 700, to: 1600, type: "bandpass", q: 2 });
        tick(0.2, 1000, 0.6, 0.06);
        break;
      case "spin":
        this.tone({ freq: 60, to: 520, dur: 0.9, gain: 0.14, type: "sawtooth" });
        break;
    }
  }

  casing() {
    if (!this.ready) return;
    this.tone({ freq: 4200 + Math.random() * 1400, to: 3000, dur: 0.09, gain: 0.05, delay: 0.38 + Math.random() * 0.1, type: "triangle" });
  }

  explosion() {
    if (!this.ready) return;
    this.burst({ dur: 1.4, gain: 1.1, freq: 1400, to: 60 });
    this.tone({ freq: 90, to: 28, dur: 0.8, gain: 1.0 });
  }

  hurt(killed: boolean) {
    if (!this.ready) return;
    this.tone({ freq: killed ? 260 : 420, to: killed ? 80 : 200, dur: killed ? 0.35 : 0.12, gain: 0.12, type: "square", delay: 0.03 });
  }
}
