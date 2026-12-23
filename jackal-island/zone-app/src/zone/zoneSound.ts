import { Sfx } from "@/game/audio";
import { VOICE_URI } from "./voice";

/** The armoury's sound engine plus everything you hear in the Zone. */
export class ZoneSfx extends Sfx {
  private wind: { gain: GainNode; filter: BiquadFilterNode; source: AudioBufferSourceNode } | null = null;
  private rain: { gain: GainNode; filter: BiquadFilterNode; source: AudioBufferSourceNode } | null = null;
  private voice: AudioBuffer | null = null;
  private voiceLoading = false;

  /** голос стражи декодируется один раз после первого unlock */
  private loadVoice() {
    if (this.voice || this.voiceLoading || !this.ctx || !VOICE_URI) return;
    this.voiceLoading = true;
    fetch(VOICE_URI)
      .then((r) => r.arrayBuffer())
      .then((ab) => this.ctx!.decodeAudioData(ab))
      .then((buf) => {
        this.voice = buf;
      })
      .catch(() => undefined);
  }

  override unlock() {
    super.unlock();
    this.loadVoice();
  }

  /** окрик «Прекрати огонь!»: громкость падает с дистанцией до игрока */
  ceasefire(dist: number) {
    if (!this.ready || !this.ctx) return;
    this.loadVoice();
    const gain = Math.max(0, 1 - dist / 45) * 1.15;
    if (!this.voice || gain < 0.02) return;
    const src = this.ctx.createBufferSource();
    src.buffer = this.voice;
    src.playbackRate.value = 0.97 + Math.random() * 0.06;
    const g = this.ctx.createGain();
    g.gain.value = gain;
    src.connect(g).connect(this.master);
    src.start();
  }

  private startWind() {
    if (this.wind || !this.ctx) return;
    const source = this.ctx.createBufferSource();
    source.buffer = this.noise;
    source.loop = true;
    const filter = this.ctx.createBiquadFilter();
    filter.type = "bandpass";
    filter.Q.value = 0.7;
    filter.frequency.value = 260;
    const gain = this.ctx.createGain();
    gain.gain.value = 0;
    source.connect(filter).connect(gain).connect(this.master);
    source.start();
    this.wind = { gain, filter, source };
  }

  private startRain() {
    if (this.rain || !this.ctx) return;
    const source = this.ctx.createBufferSource();
    source.buffer = this.noise;
    source.loop = true;
    const filter = this.ctx.createBiquadFilter();
    filter.type = "highpass";
    filter.frequency.value = 1800;
    const gain = this.ctx.createGain();
    gain.gain.value = 0;
    source.connect(filter).connect(gain).connect(this.master);
    source.start();
    this.rain = { gain, filter, source };
  }

  /** slow gusts and a separate rain layer; `level` 0 mutes ambience */
  ambience(time: number, level: number, rain = 0) {
    if (!this.ctx || this.ctx.state !== "running") return;
    this.startWind();
    this.startRain();
    const gust = 0.5 + 0.5 * Math.sin(time * 0.31) * Math.sin(time * 0.13 + 1);
    const now = this.ctx.currentTime;
    this.wind!.gain.gain.setTargetAtTime(this.enabled ? level * (0.05 + gust * 0.09 + rain * 0.04) : 0, now, 0.4);
    this.wind!.filter.frequency.setTargetAtTime(190 + gust * 330, now, 0.6);
    this.rain!.gain.gain.setTargetAtTime(this.enabled ? level * rain * 0.13 : 0, now, 0.35);
    this.rain!.filter.frequency.setTargetAtTime(1500 + rain * 1300, now, 0.5);
  }

  geiger() {
    if (!this.ready) return;
    this.burst({ dur: 0.012, gain: 0.26, freq: 3400, type: "bandpass", q: 2.4, attack: 0.001 });
  }

  step(soft: boolean) {
    if (!this.ready) return;
    this.burst({ dur: 0.075, gain: soft ? 0.09 : 0.13, freq: soft ? 520 : 1100, to: 260, q: 0.9 });
  }

  growl() {
    if (!this.ready) return;
    this.tone({ freq: 95 + Math.random() * 40, to: 58, dur: 0.7, gain: 0.13, type: "sawtooth" });
  }

  caw() {
    if (!this.ready) return;
    for (let i = 0; i < 2; i++) this.tone({ freq: 720 + Math.random() * 80, to: 460, dur: 0.17, gain: 0.03, type: "sawtooth", delay: i * 0.26 });
  }

  ouch() {
    if (!this.ready) return;
    this.tone({ freq: 210, to: 120, dur: 0.2, gain: 0.3, type: "square" });
  }

  glass() {
    if (!this.ready) return;
    for (let i = 0; i < 4; i++) this.tone({ freq: 2600 + Math.random() * 2600, to: 1800, dur: 0.12, gain: 0.05, type: "triangle", delay: i * 0.028 });
  }
}
