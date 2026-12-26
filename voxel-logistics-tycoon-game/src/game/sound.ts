// Синтезированные звуки на WebAudio: двигатель, клаксон, касса, удары.
// Без аудиофайлов: осцилляторы + шум. Контекст создаётся по первому жесту.

class SoundEngine {
  private ctx: AudioContext | null = null;
  private master: GainNode | null = null;
  private engOsc: OscillatorNode | null = null;
  private engSub: OscillatorNode | null = null;
  private engGain: GainNode | null = null;
  private engFilter: BiquadFilterNode | null = null;
  private hornNodes: OscillatorNode[] = [];
  private lastEngine = -1;
  muted = false;

  constructor() {
    if (typeof window === "undefined") return; // SSR: звука нет
    try { this.muted = localStorage.getItem("ct-muted") === "1"; } catch { /* noop */ }
    const unlock = () => this.ensure();
    window.addEventListener("pointerdown", unlock, { once: true });
    window.addEventListener("keydown", unlock, { once: true });
  }

  setMuted(m: boolean) {
    this.muted = m;
    try { localStorage.setItem("ct-muted", m ? "1" : "0"); } catch { /* noop */ }
    if (this.master && this.ctx) this.master.gain.setTargetAtTime(m ? 0 : 0.9, this.ctx.currentTime, 0.03);
    if (m) this.horn(false);
  }

  private ensure(): AudioContext | null {
    if (this.ctx) { if (this.ctx.state === "suspended") void this.ctx.resume(); return this.ctx; }
    try {
      const AC = window.AudioContext || (window as unknown as { webkitAudioContext: typeof AudioContext }).webkitAudioContext;
      this.ctx = new AC();
      this.master = this.ctx.createGain();
      this.master.gain.value = this.muted ? 0 : 0.9;
      this.master.connect(this.ctx.destination);
      return this.ctx;
    } catch { return null; }
  }

  private tone(freq: number, dur: number, type: OscillatorType = "sine", gain = 0.15, delay = 0, slideTo?: number) {
    const ctx = this.ensure(); if (!ctx || !this.master || this.muted) return;
    const t0 = ctx.currentTime + delay;
    const o = ctx.createOscillator(), g = ctx.createGain();
    o.type = type; o.frequency.setValueAtTime(freq, t0);
    if (slideTo) o.frequency.exponentialRampToValueAtTime(Math.max(20, slideTo), t0 + dur);
    g.gain.setValueAtTime(gain, t0);
    g.gain.exponentialRampToValueAtTime(0.001, t0 + dur);
    o.connect(g); g.connect(this.master);
    o.start(t0); o.stop(t0 + dur + 0.02);
  }

  private noise(dur: number, cutoff: number, gain = 0.2, delay = 0) {
    const ctx = this.ensure(); if (!ctx || !this.master || this.muted) return;
    const t0 = ctx.currentTime + delay;
    const len = Math.max(1, Math.floor(ctx.sampleRate * dur));
    const buf = ctx.createBuffer(1, len, ctx.sampleRate);
    const d = buf.getChannelData(0);
    for (let i = 0; i < len; i++) d[i] = Math.random() * 2 - 1;
    const src = ctx.createBufferSource(); src.buffer = buf;
    const f = ctx.createBiquadFilter(); f.type = "lowpass"; f.frequency.value = cutoff;
    const g = ctx.createGain();
    g.gain.setValueAtTime(gain, t0);
    g.gain.exponentialRampToValueAtTime(0.001, t0 + dur);
    src.connect(f); f.connect(g); g.connect(this.master);
    src.start(t0);
  }

  /** Гул двигателя: speed — м/с, rpm — нагрузка газом 0..1, on — за рулём */
  engine(speed: number, rpm: number, on: boolean) {
    const ctx = this.ensure(); if (!ctx || !this.master) return;
    const t = ctx.currentTime;
    if (!on || this.muted) {
      if (this.engGain) this.engGain.gain.setTargetAtTime(0, t, 0.1);
      return;
    }
    if (!this.engOsc) {
      this.engOsc = ctx.createOscillator(); this.engOsc.type = "sawtooth";
      this.engSub = ctx.createOscillator(); this.engSub.type = "square";
      this.engFilter = ctx.createBiquadFilter(); this.engFilter.type = "lowpass"; this.engFilter.frequency.value = 380; this.engFilter.Q.value = 2;
      this.engGain = ctx.createGain(); this.engGain.gain.value = 0;
      this.engOsc.connect(this.engFilter); this.engSub.connect(this.engFilter);
      this.engFilter.connect(this.engGain); this.engGain.connect(this.master);
      this.engOsc.start(); this.engSub.start();
    }
    const f = 42 + Math.abs(speed) * 5.5 + rpm * 26;
    if (Math.abs(f - this.lastEngine) > 1.5) {
      this.lastEngine = f;
      this.engOsc!.frequency.setTargetAtTime(f, t, 0.08);
      this.engSub!.frequency.setTargetAtTime(f / 2, t, 0.08);
      this.engFilter!.frequency.setTargetAtTime(280 + Math.abs(speed) * 22 + rpm * 260, t, 0.1);
    }
    this.engGain!.gain.setTargetAtTime(0.028 + rpm * 0.03 + Math.min(0.03, Math.abs(speed) * 0.001), t, 0.1);
  }

  horn(on: boolean) {
    const ctx = this.ensure(); if (!ctx || !this.master) return;
    const t = ctx.currentTime;
    if (on && !this.muted) {
      if (this.hornNodes.length) return;
      for (const fq of [370, 466]) {
        const o = ctx.createOscillator(), g = ctx.createGain();
        o.type = "square"; o.frequency.value = fq;
        g.gain.setValueAtTime(0.0001, t);
        g.gain.exponentialRampToValueAtTime(0.055, t + 0.03);
        o.connect(g); g.connect(this.master); o.start();
        this.hornNodes.push(o);
      }
    } else if (this.hornNodes.length) {
      for (const o of this.hornNodes) { try { o.stop(t + 0.05); } catch { /* noop */ } }
      this.hornNodes = [];
    }
  }

  click() { this.tone(840, 0.05, "square", 0.06); }
  confirm() { this.tone(660, 0.09, "triangle", 0.14); this.tone(990, 0.12, "triangle", 0.14, 0.08); }
  pickup() { this.tone(520, 0.1, "triangle", 0.16); this.tone(780, 0.16, "triangle", 0.16, 0.09); this.noise(0.12, 1800, 0.05, 0.02); }
  cash() {
    this.tone(880, 0.09, "square", 0.08);
    this.tone(1175, 0.09, "square", 0.08, 0.07);
    this.tone(1568, 0.18, "square", 0.09, 0.14);
    this.noise(0.25, 5200, 0.05, 0.1);
  }
  buy() { this.tone(740, 0.1, "triangle", 0.15); this.tone(1108, 0.2, "triangle", 0.15, 0.09); }
  denied() { this.tone(196, 0.18, "sawtooth", 0.1, 0, 140); }
  hit() {
    this.noise(0.22, 420, 0.32);
    this.tone(95, 0.25, "sine", 0.3, 0, 42);
    this.tone(210, 0.1, "square", 0.08, 0, 90);
  }
  scrape() { this.noise(0.1, 1400, 0.07); }
  reverseBeep() { this.tone(1250, 0.09, "square", 0.05); }
  levelup() { [523, 659, 784, 1047].forEach((f, i) => this.tone(f, 0.16, "triangle", 0.13, i * 0.09)); }
}

export const sfx = new SoundEngine();
