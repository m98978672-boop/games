// Синтезированные звуки на WebAudio: двигатель, клаксон, касса, удары.
// Без аудиофайлов: осцилляторы + шум. Контекст создаётся по первому жесту.

class SoundEngine {
  private ctx: AudioContext | null = null;
  private master: GainNode | null = null;
  private engOsc: OscillatorNode | null = null;
  private engOsc2: OscillatorNode | null = null;
  private engSub: OscillatorNode | null = null;
  private engShaper: WaveShaperNode | null = null;
  private engGain: GainNode | null = null;
  private engFilter: BiquadFilterNode | null = null;
  private engNoiseGain: GainNode | null = null;
  private engNoiseFilter: BiquadFilterNode | null = null;
  private engTurbo: OscillatorNode | null = null;
  private engTurboGain: GainNode | null = null;
  private engLfo: OscillatorNode | null = null;
  private engLfoGain: GainNode | null = null;
  private engPulseGain: GainNode | null = null;
  private engWindFilter: BiquadFilterNode | null = null;
  private engWindGain: GainNode | null = null;
  private engGear = 1;
  private engRpm = 700;
  private engThr = 0;
  private engShift = 0;
  private engLastT = 0;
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
      const comp = this.ctx.createDynamicsCompressor();
      comp.threshold.value = -18; comp.knee.value = 18; comp.ratio.value = 6;
      comp.attack.value = 0.004; comp.release.value = 0.24;
      this.master.connect(comp); comp.connect(this.ctx.destination);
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

  /** Дизельный двигатель: speed — м/с со знаком, thr — газ 0..1, on — за рулём.
   *  Модель: обороты с передачами и переключениями, основная частота вспышек
   *  6-цилиндрового 4-тактного дизеля (rpm/60*3), гармоники через waveshaper+ФНЧ,
   *  шум выхлопа/воздуха и слабый свист турбины под нагрузкой. */
  engine(speed: number, thr: number, on: boolean) {
    const ctx = this.ensure(); if (!ctx || !this.master) return;
    const t = ctx.currentTime;
    if (!on || this.muted) {
      if (this.engGain) this.engGain.gain.setTargetAtTime(0, t, 0.09);
      this.engLastT = t;
      return;
    }
    if (!this.engOsc) {
      // периодическая волна с затухающими гармониками — мягче голой пилы
      const re = new Float32Array(18), im = new Float32Array(18);
      for (let k = 1; k < 18; k++) { const a = 1 / Math.pow(k, 0.85); re[k] = 0; im[k] = -a; }
      const wave = ctx.createPeriodicWave(re, im);
      const g1 = ctx.createGain(); g1.gain.value = 0.55;
      const g2 = ctx.createGain(); g2.gain.value = 0.16;
      const gSub = ctx.createGain(); gSub.gain.value = 0.5;
      this.engOsc = ctx.createOscillator(); this.engOsc.setPeriodicWave(wave);
      this.engOsc2 = ctx.createOscillator(); this.engOsc2.type = "sawtooth";
      this.engSub = ctx.createOscillator(); this.engSub.type = "sine";
      this.engShaper = ctx.createWaveShaper();
      const curve = new Float32Array(256);
      for (let i = 0; i < 256; i++) { const x = i / 127.5 - 1; curve[i] = Math.tanh(2.1 * x) / Math.tanh(2.1 * 0.72); }
      this.engShaper.curve = curve;
      this.engFilter = ctx.createBiquadFilter(); this.engFilter.type = "lowpass"; this.engFilter.frequency.value = 320; this.engFilter.Q.value = 0.7;
      this.engGain = ctx.createGain(); this.engGain.gain.value = 0;
      this.engOsc.connect(g1); g1.connect(this.engShaper);
      this.engOsc2.connect(g2); g2.connect(this.engShaper);
      this.engSub.connect(gSub); gSub.connect(this.engShaper);
      this.engShaper.connect(this.engFilter); this.engFilter.connect(this.engGain); this.engGain.connect(this.master);
      // шум выхлопа/воздуха — зацикленный буфер через полосовой фильтр
      const nlen = ctx.sampleRate * 2;
      const nbuf = ctx.createBuffer(1, nlen, ctx.sampleRate);
      const nd = nbuf.getChannelData(0);
      for (let i = 0; i < nlen; i++) nd[i] = Math.random() * 2 - 1;
      const nsrc = ctx.createBufferSource(); nsrc.buffer = nbuf; nsrc.loop = true;
      this.engNoiseFilter = ctx.createBiquadFilter(); this.engNoiseFilter.type = "bandpass"; this.engNoiseFilter.frequency.value = 420; this.engNoiseFilter.Q.value = 0.8;
      this.engNoiseGain = ctx.createGain(); this.engNoiseGain.gain.value = 0.015;
      // вспышки выхлопа: шум режется прямоугольным LFO на частоте вспышек (putt-putt дизеля)
      this.engPulseGain = ctx.createGain(); this.engPulseGain.gain.value = 0.68;
      this.engLfo = ctx.createOscillator(); this.engLfo.type = "square"; this.engLfo.frequency.value = 35;
      this.engLfoGain = ctx.createGain(); this.engLfoGain.gain.value = 0.3;
      this.engLfo.connect(this.engLfoGain); this.engLfoGain.connect(this.engPulseGain.gain);
      nsrc.connect(this.engNoiseFilter); this.engNoiseFilter.connect(this.engPulseGain); this.engPulseGain.connect(this.engNoiseGain); this.engNoiseGain.connect(this.engGain);
      nsrc.start(); this.engLfo.start();
      // ветер/набегающий поток: второй источник того же шума через НЧ, громкость от скорости
      const wsrc = ctx.createBufferSource(); wsrc.buffer = nbuf; wsrc.loop = true;
      this.engWindFilter = ctx.createBiquadFilter(); this.engWindFilter.type = "lowpass"; this.engWindFilter.frequency.value = 500;
      this.engWindGain = ctx.createGain(); this.engWindGain.gain.value = 0;
      wsrc.connect(this.engWindFilter); this.engWindFilter.connect(this.engWindGain); this.engWindGain.connect(this.engGain);
      wsrc.start();
      // турбина: тонкий свист только под нагрузкой на высоких оборотах
      this.engTurbo = ctx.createOscillator(); this.engTurbo.type = "sine"; this.engTurbo.frequency.value = 1400;
      this.engTurboGain = ctx.createGain(); this.engTurboGain.gain.value = 0;
      this.engTurbo.connect(this.engTurboGain); this.engTurboGain.connect(this.engGain);
      this.engOsc.start(); this.engOsc2.start(); this.engSub.start(); this.engTurbo.start();
      this.engGear = 1; this.engRpm = 640; this.engThr = 0; this.engShift = 0; this.engLastT = t; this.lastEngine = -1;
    }
    const dt = Math.min(0.05, Math.max(0.004, this.engLastT ? t - this.engLastT : 0.016));
    this.engLastT = t;
    const thrC = Math.max(0, Math.min(1, thr));
    this.engThr += (thrC - this.engThr) * (1 - Math.exp(-dt * 7));
    // передачи по скорости (верхние границы, м/с) с гистерезисом на понижение
    const tops = [3.2, 6.8, 11.5, 16.5, 22.5, 29.5, 38];
    const sp = Math.min(Math.abs(speed), 42);
    const reverse = speed < -0.3;
    let gear = this.engGear;
    while (gear < 7 && sp > tops[gear - 1]) gear++;
    while (gear > 1 && sp < tops[gear - 2] * 0.62) gear--;
    if (reverse) gear = Math.min(gear, 2);
    if (gear !== this.engGear) { this.engGear = gear; this.engShift = 0.18; }
    this.engShift = Math.max(0, this.engShift - dt);
    const prevTop = gear === 1 ? 0 : tops[gear - 2];
    const frac = Math.max(0, Math.min(1, (sp - prevTop) / Math.max(0.1, tops[gear - 1] - prevTop)));
    let target: number;
    if (sp < 0.35) target = 700 + this.engThr * 260; // холостые + подгазовка на месте
    else target = 1220 + frac * 1280 + this.engThr * 160 * (1 - frac);
    if (reverse) target = Math.min(target, 1900);
    const rate = target > this.engRpm ? 3.0 : 2.4;
    this.engRpm += (target - this.engRpm) * (1 - Math.exp(-dt * rate));
    const rpmNorm = Math.max(0, Math.min(1, (this.engRpm - 700) / 1900));
    const wobble = Math.sin(t * 9.1) * 13 * (1 - rpmNorm) + Math.sin(t * 23.7) * 4; // лёгкая «лохматость» холостых
    const f = Math.max(18, (this.engRpm + wobble) * 0.05); // 6 цил., 4 такта: вспышек 3 за оборот
    if (Math.abs(f - this.lastEngine) > 0.6) {
      this.lastEngine = f;
      this.engOsc!.frequency.setTargetAtTime(f, t, 0.045);
      this.engOsc2!.frequency.setTargetAtTime(f * 1.005, t, 0.045);
      this.engSub!.frequency.setTargetAtTime(f / 2, t, 0.045);
      this.engFilter!.frequency.setTargetAtTime(260 + rpmNorm * 950 + this.engThr * 420, t, 0.07);
      this.engNoiseFilter!.frequency.setTargetAtTime(380 + rpmNorm * 1100 + this.engThr * 450, t, 0.07);
      this.engTurbo!.frequency.setTargetAtTime(900 + rpmNorm * 2600 + this.engThr * 600, t, 0.09);
      this.engLfo!.frequency.setTargetAtTime(f, t, 0.045);
      this.engLfoGain!.gain.setTargetAtTime(0.2 + this.engThr * 0.24, t, 0.1);
      this.engWindFilter!.frequency.setTargetAtTime(450 + sp * 30, t, 0.12);
    }
    const dip = this.engShift > 0 ? 0.55 + 0.45 * (1 - this.engShift / 0.18) : 1; // провал при переключении
    this.engGain!.gain.setTargetAtTime((0.034 + this.engThr * 0.07 + rpmNorm * 0.042) * dip, t, 0.08);
    this.engNoiseGain!.gain.setTargetAtTime((0.012 + this.engThr * 0.045 + rpmNorm * 0.024) * dip, t, 0.1);
    const turbo = this.engThr > 0.7 && rpmNorm > 0.55 ? (rpmNorm - 0.55) * 0.02 * this.engThr : 0;
    this.engTurboGain!.gain.setTargetAtTime(turbo * dip, t, 0.12);
    this.engWindGain!.gain.setTargetAtTime(Math.pow(Math.min(1, sp / 38), 2) * 0.05, t, 0.15);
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
  /** Визг шин при экстренном торможении */
  screech() {
    const ctx = this.ensure(); if (!ctx || !this.master || this.muted) return;
    const t = ctx.currentTime;
    const src = ctx.createBufferSource();
    const len = Math.floor(ctx.sampleRate * 0.55);
    const buf = ctx.createBuffer(1, len, ctx.sampleRate), d = buf.getChannelData(0);
    for (let i = 0; i < len; i++) d[i] = Math.random() * 2 - 1;
    src.buffer = buf;
    const f = ctx.createBiquadFilter(); f.type = "bandpass"; f.frequency.value = 2400; f.Q.value = 7;
    const g = ctx.createGain();
    g.gain.setValueAtTime(0.0001, t);
    g.gain.exponentialRampToValueAtTime(0.13, t + 0.06);
    g.gain.exponentialRampToValueAtTime(0.0001, t + 0.5);
    src.connect(f); f.connect(g); g.connect(this.master);
    src.start(t); src.stop(t + 0.55);
  }
  /** Сильный удар: vol 0..1 по расстоянию до камеры */
  crash(vol: number) {
    const ctx = this.ensure(); if (!ctx || !this.master || this.muted || vol <= 0.02) return;
    const t = ctx.currentTime, v = Math.min(1, vol);
    const src = ctx.createBufferSource();
    const len = Math.floor(ctx.sampleRate * 0.4);
    const buf = ctx.createBuffer(1, len, ctx.sampleRate), d = buf.getChannelData(0);
    for (let i = 0; i < len; i++) d[i] = (Math.random() * 2 - 1) * (1 - i / len);
    src.buffer = buf;
    const f = ctx.createBiquadFilter(); f.type = "lowpass"; f.frequency.value = 900;
    const g = ctx.createGain(); g.gain.value = 0.5 * v;
    src.connect(f); f.connect(g); g.connect(this.master);
    src.start(t);
    this.tone(70, 0.4, "sine", 0.45 * v, 0, 34);
    this.noise(0.08, 3200, 0.12 * v, 0.01);
  }
  private sirenNodes: { o: OscillatorNode; g: GainNode } | null = null;
  /** Сирена ДПС: level 0..1 (близость), 0 — выключить */
  siren(level: number) {
    const ctx = this.ensure(); if (!ctx || !this.master) return;
    const t = ctx.currentTime;
    if (level <= 0.01 || this.muted) {
      if (this.sirenNodes) {
        this.sirenNodes.g.gain.setTargetAtTime(0.0001, t, 0.15);
        const n = this.sirenNodes; this.sirenNodes = null;
        setTimeout(() => { try { n.o.stop(); } catch { /* noop */ } }, 600);
      }
      return;
    }
    if (!this.sirenNodes) {
      const o = ctx.createOscillator(), g = ctx.createGain();
      o.type = "triangle";
      o.frequency.setValueAtTime(880, t);
      o.frequency.linearRampToValueAtTime(1330, t + 0.7);
      o.frequency.linearRampToValueAtTime(880, t + 1.4);
      g.gain.value = 0.0001;
      o.connect(g); g.connect(this.master); o.start();
      o.onended = () => { /* повтор через setInterval ниже не нужен: LFO */ };
      this.sirenNodes = { o, g };
      // двухтональное покачивание частоты
      const lfo = ctx.createOscillator(), lg = ctx.createGain();
      lfo.frequency.value = 0.72; lg.gain.value = 225;
      lfo.connect(lg); lg.connect(o.frequency); lfo.start();
      this.sirenLfo = lfo;
    }
    this.sirenNodes.g.gain.setTargetAtTime(Math.min(0.075, level * 0.075), t, 0.25);
  }
  private sirenLfo: OscillatorNode | null = null;
  reverseBeep() { this.tone(1250, 0.09, "square", 0.05); }
  levelup() { [523, 659, 784, 1047].forEach((f, i) => this.tone(f, 0.16, "triangle", 0.13, i * 0.09)); }
}

export const sfx = new SoundEngine();
