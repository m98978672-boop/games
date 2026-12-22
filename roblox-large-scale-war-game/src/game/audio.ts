import type { WeaponDef } from '../data/weapons';

/** Звук целиком синтезируется: выстрелы, взрывы, моторы и восьмибитный марш */
const BASS = [38, 38, 34, 33, 38, 41, 43, 33];
const LEAD = [
  [62, 0, 65, 62, 69, 0, 67, 65], [64, 0, 62, 0, 57, 0, 0, 0], [62, 0, 65, 62, 70, 0, 69, 67], [69, 0, 67, 64, 61, 0, 0, 0],
  [62, 0, 65, 69, 74, 0, 72, 70], [69, 0, 65, 0, 72, 0, 0, 69], [70, 0, 69, 67, 65, 0, 67, 0], [64, 0, 61, 0, 69, 0, 0, 0],
];
const hz = (m: number) => 440 * 2 ** ((m - 69) / 12);

export class GameAudio {
  muted = false;
  battle = false;
  private c: AudioContext | null = null;
  private out!: GainNode;
  private mus!: GainNode;
  private noise!: AudioBuffer;
  private step = 0;
  private next = 0;
  private timer = 0;
  private voices = 0;
  private hum: { o: OscillatorNode; n: AudioBufferSourceNode; f: BiquadFilterNode; g: GainNode } | null = null;

  /** браузер разрешает звук только после первого нажатия */
  start() {
    if (this.c) { void this.c.resume(); return; }
    try { this.c = new AudioContext(); } catch { return; }
    const c = this.c;
    this.out = c.createGain();
    this.out.gain.value = this.muted ? 0 : 0.5;
    const comp = c.createDynamicsCompressor();
    this.out.connect(comp).connect(c.destination);
    this.mus = c.createGain();
    this.mus.gain.value = 0.34;
    this.mus.connect(this.out);
    this.noise = c.createBuffer(1, c.sampleRate * 2, c.sampleRate);
    const d = this.noise.getChannelData(0);
    for (let i = 0; i < d.length; i++) d[i] = Math.random() * 2 - 1;
    this.next = c.currentTime + 0.1;
    this.timer = window.setInterval(() => this.march(), 90);
  }
  setMuted(m: boolean) { this.muted = m; if (this.c) this.out.gain.setTargetAtTime(m ? 0 : 0.5, this.c.currentTime, 0.05); }
  stop() { clearInterval(this.timer); void this.c?.close(); this.c = null; }

  private burst(t: number, dur: number, f0: number, f1: number, gain: number, type: BiquadFilterType = 'lowpass', q = 0.8, to: AudioNode = this.out) {
    const c = this.c!, s = c.createBufferSource(), f = c.createBiquadFilter(), g = c.createGain();
    s.buffer = this.noise; s.loop = true;
    f.type = type; f.Q.value = q;
    f.frequency.setValueAtTime(f0, t); f.frequency.exponentialRampToValueAtTime(Math.max(30, f1), t + dur);
    g.gain.setValueAtTime(gain, t); g.gain.exponentialRampToValueAtTime(0.0008, t + dur);
    s.connect(f).connect(g).connect(to);
    s.start(t, Math.random()); s.stop(t + dur + 0.02);
    this.voices++;
    s.onended = () => { this.voices--; g.disconnect(); };
  }
  private tone(t: number, dur: number, f0: number, f1: number, gain: number, type: OscillatorType = 'sine', to: AudioNode = this.out) {
    const c = this.c!, o = c.createOscillator(), g = c.createGain();
    o.type = type;
    o.frequency.setValueAtTime(f0, t); if (f1 !== f0) o.frequency.exponentialRampToValueAtTime(Math.max(20, f1), t + dur);
    g.gain.setValueAtTime(gain, t); g.gain.exponentialRampToValueAtTime(0.0008, t + dur);
    o.connect(g).connect(to);
    o.start(t); o.stop(t + dur + 0.02);
    o.onended = () => g.disconnect();
  }

  shot(w: WeaponDef, dist: number) {
    if (!this.c || this.muted || dist > 420 || this.voices > 26) return;
    const t = this.c.currentTime + Math.min(0.5, dist / 700), k = 1 / (1 + dist / 34);
    if (w.kind === 'f') { this.burst(t, 0.3, 900, 400, 0.12 * k); return; }
    if (w.cat === 'cannon' || w.cat === 'howitzer') { this.burst(t, 0.75, 1500 - dist * 2, 90, 1 * k); this.tone(t, 0.5, 105, 34, 0.9 * k); return; }
    if (w.kind === 'm' || w.kind === 'r' || w.kind === 'k') { this.burst(t, 0.85, 700, 2400, 0.42 * k, 'bandpass', 0.7); return; }
    if (w.kind === 'd') { this.tone(t, 0.8, 1300, 420, 0.05 * k, 'triangle'); return; }
    const cal = Math.min(1, w.dmg / 70);
    this.burst(t, 0.09 + cal * 0.12, 3600 - cal * 2300, 260, (0.24 + cal * 0.4) * k);
    this.tone(t, 0.07 + cal * 0.05, 190 - cal * 70, 60, (0.2 + cal * 0.3) * k);
  }
  boom(size: number, dist: number) {
    if (!this.c || this.muted || dist > 700 || this.voices > 30) return;
    const t = this.c.currentTime + Math.min(0.9, dist / 600), k = Math.min(1.3, (0.35 + size * 0.3) / (1 + dist / 60)), d = 0.4 + size * 0.42;
    this.burst(t, d, 900 / (1 + dist / 160), 45, k);
    this.tone(t, d * 0.7, 76, 26, k * 0.9);
  }
  click() { if (this.c && !this.muted) { const t = this.c.currentTime; this.tone(t, 0.05, 620, 480, 0.09, 'square'); } }
  deny() { if (this.c && !this.muted) { const t = this.c.currentTime; this.tone(t, 0.1, 180, 140, 0.12, 'square'); this.tone(t + 0.11, 0.12, 150, 110, 0.12, 'square'); } }
  reload(d: number) { if (!this.c || this.muted) return; const t = this.c.currentTime; for (const [q, f] of [[0.05, 1500], [0.45, 900], [0.9, 2100]]) this.burst(t + d * q, 0.07, f, f * 0.5, 0.16, 'bandpass', 3); }
  alarm() { if (!this.c || this.muted) return; const t = this.c.currentTime; for (let i = 0; i < 3; i++) { this.tone(t + i * 0.62, 0.3, 392, 392, 0.07, 'square'); this.tone(t + i * 0.62 + 0.3, 0.3, 294, 294, 0.07, 'square'); } }
  coin() { if (!this.c || this.muted) return; const t = this.c.currentTime; this.tone(t, 0.09, 740, 740, 0.07, 'square'); this.tone(t + 0.09, 0.22, 988, 988, 0.07, 'square'); }

  /** мотор своей машины */
  motor(kind: 'g' | 'h' | 'p' | null, load: number) {
    if (!this.c) return;
    const t = this.c.currentTime;
    if (!kind) { if (this.hum) { const h = this.hum; h.g.gain.setTargetAtTime(0, t, 0.1); h.o.stop(t + 0.5); h.n.stop(t + 0.5); this.hum = null; } return; }
    if (!this.hum) {
      const c = this.c, o = c.createOscillator(), n = c.createBufferSource(), f = c.createBiquadFilter(), g = c.createGain(), og = c.createGain(), ng = c.createGain();
      o.type = 'sawtooth'; og.gain.value = kind === 'p' ? 0.1 : 0.3; ng.gain.value = kind === 'g' ? 0.18 : 0.8;
      n.buffer = this.noise; n.loop = true; f.type = 'lowpass'; f.frequency.value = 200; g.gain.value = 0;
      o.connect(og).connect(f); n.connect(ng).connect(f); f.connect(g).connect(this.out); o.start(); n.start();
      this.hum = { o, n, f, g };
    }
    const h = this.hum, chop = kind === 'h' ? 0.75 + 0.25 * Math.sin(t * 62) : 1;
    h.o.frequency.setTargetAtTime(kind === 'g' ? 34 + load * 46 : kind === 'h' ? 24 : 70 + load * 60, t, 0.12);
    h.f.frequency.setTargetAtTime(kind === 'p' ? 500 + load * 700 : 170 + load * 260, t, 0.12);
    h.g.gain.setTargetAtTime((0.1 + load * 0.1) * chop, t, 0.05);
  }

  private march() {
    const c = this.c;
    if (!c || this.muted) { if (c) this.next = c.currentTime + 0.1; return; }
    const spb = 60 / 92 / 2;
    while (this.next < c.currentTime + 0.3) {
      const i = this.step % 8, bar = Math.floor(this.step / 8) % 8, t = this.next, b = BASS[bar], loud = this.battle ? 1 : 0.55;
      if (i % 4 === 0 || i === 6) this.tone(t, spb * 1.7, hz(b), hz(b), 0.32 * loud, 'triangle', this.mus);
      if (i === 0) for (const n of [12, 15 + (bar === 3 || bar === 7 ? 1 : 0), 19]) this.tone(t, spb * 7, hz(b + n), hz(b + n), 0.05, 'triangle', this.mus);
      const m = LEAD[bar][i];
      if (m && (this.battle || Math.floor(this.step / 64) % 2)) this.tone(t, spb * 1.5, hz(m), hz(m), 0.075 * loud, 'square', this.mus);
      if (this.battle) {
        if (i === 0 || i === 4 || i === 5) this.tone(t, 0.16, 120, 42, 0.5, 'sine', this.mus);
        if (i === 2 || i === 6 || i === 7 || (bar % 4 === 3 && i > 3)) this.burst(t, 0.11, 2600, 1300, 0.17, 'highpass', 0.6, this.mus);
      }
      this.next += spb;
      this.step++;
    }
  }
}
