// Все звуки синтезируются WebAudio — без файлов и чужих лицензий.
// Звуки оружия и перезарядки перенесены из пака оружейной.

// duration, gain, начальная частота фильтра, частота удара, громкость удара, доля эха
const SHOTS = {
  pistol: [0.16, 0.6, 4200, 180, 0.45, 0.25],
  magnum: [0.34, 0.85, 3000, 130, 0.8, 0.35],
  smg: [0.1, 0.45, 3800, 170, 0.3, 0.18],
  rifle: [0.2, 0.62, 3200, 140, 0.55, 0.3],
  heavy: [0.26, 0.72, 2600, 115, 0.65, 0.35],
  shotgun: [0.42, 0.95, 2000, 95, 0.85, 0.4],
  sniper: [0.7, 1.0, 2800, 100, 0.95, 0.55],
  mg: [0.13, 0.55, 2800, 120, 0.45, 0.2],
  rocket: [1.1, 0.9, 900, 70, 0.7, 0.4],
};
// Частота, добротность и тембр шагов и ударов по материалам.
const SURFACE = { grass: 850, stone: 2100, wood: 700, sand: 520, cloth: 420, metal: 2600, glass: 3000 };

const vary = (v, k = 0.12) => v * (1 + (Math.random() - 0.5) * k * 2);

export class GameAudio {
  constructor(settings) {
    this.settings = settings;
    this.ctx = null;
    this.listener = { x: 0, y: 0, z: 0, yaw: 0 };
    this.ambientTimer = 0;
    this.musicTimer = 1;
    this.beatTimer = 0;
    this.lastShot = 0;
    this.stepSide = 0;
  }

  // Звук можно включить только после действия пользователя.
  unlock() {
    if (this.ctx) {
      if (this.ctx.state === 'suspended') this.ctx.resume();
      return;
    }
    const Ctor = window.AudioContext || window.webkitAudioContext;
    if (!Ctor) return;
    const ctx = new Ctor();
    this.ctx = ctx;
    const comp = ctx.createDynamicsCompressor();
    comp.threshold.value = -16;
    comp.ratio.value = 6;
    comp.connect(ctx.destination);
    this.master = ctx.createGain();
    this.master.connect(comp);
    this.sfx = ctx.createGain();
    this.sfx.connect(this.master);
    this.music = ctx.createGain();
    this.music.connect(this.master);
    const length = ctx.sampleRate * 2;
    this.noiseBuffer = ctx.createBuffer(1, length, ctx.sampleRate);
    const data = this.noiseBuffer.getChannelData(0);
    for (let i = 0; i < length; i++) data[i] = Math.random() * 2 - 1;
    // Эхо для выстрелов и взрывов: синтетический импульс открытой местности.
    const tail = Math.floor(ctx.sampleRate * 1.6);
    const impulse = ctx.createBuffer(2, tail, ctx.sampleRate);
    for (let c = 0; c < 2; c++) {
      const out = impulse.getChannelData(c);
      for (let i = 0; i < tail; i++) out[i] = (Math.random() * 2 - 1) * (1 - i / tail) ** 3.2 * (i < ctx.sampleRate * 0.03 ? 0.3 : 1);
    }
    this.reverb = ctx.createConvolver();
    this.reverb.buffer = impulse;
    const wet = ctx.createGain();
    wet.gain.value = 0.35;
    this.reverb.connect(wet).connect(this.sfx);
    this.wind = this.loop(420, 'lowpass', 0);
    this.sea = this.loop(700, 'lowpass', 0);
    this.rain = this.loop(2600, 'bandpass', 0, 0.35);
    this.rainLow = this.loop(500, 'lowpass', 0);
    this.applySettings();
  }

  applySettings() {
    if (!this.ctx) return;
    this.master.gain.value = this.settings.volume ?? 0.7;
    this.music.gain.value = this.settings.music ?? 0.5;
  }

  loop(freq, type, gain, q = 0.7) {
    const src = this.ctx.createBufferSource();
    src.buffer = this.noiseBuffer;
    src.loop = true;
    const filter = this.ctx.createBiquadFilter();
    filter.type = type;
    filter.Q.value = q;
    filter.frequency.value = freq;
    const g = this.ctx.createGain();
    g.gain.value = gain;
    src.connect(filter).connect(g).connect(this.sfx);
    src.start(0, Math.random() * 1.5);
    return g;
  }

  out(node, pan, dest, wet) {
    let last = node;
    if (pan && this.ctx.createStereoPanner) {
      const p = this.ctx.createStereoPanner();
      p.pan.value = Math.max(-1, Math.min(1, pan));
      last.connect(p);
      last = p;
    }
    last.connect(dest);
    if (wet > 0) {
      const send = this.ctx.createGain();
      send.gain.value = wet;
      last.connect(send).connect(this.reverb);
    }
  }

  tone(freq, dur, { type = 'square', vol = 0.2, to = null, delay = 0, pan = 0, attack = 0.005, dest = null, wet = 0 } = {}) {
    if (!this.ctx || vol <= 0.001) return;
    const t = this.ctx.currentTime + delay;
    const osc = this.ctx.createOscillator();
    osc.type = type;
    osc.frequency.setValueAtTime(freq, t);
    if (to) osc.frequency.exponentialRampToValueAtTime(Math.max(20, to), t + dur);
    const g = this.ctx.createGain();
    g.gain.setValueAtTime(0.0001, t);
    g.gain.exponentialRampToValueAtTime(vol, t + attack);
    g.gain.exponentialRampToValueAtTime(0.0001, t + dur);
    osc.connect(g);
    this.out(g, pan, dest || this.sfx, wet);
    osc.start(t);
    osc.stop(t + dur + 0.05);
  }

  noise(dur, { vol = 0.3, type = 'lowpass', freq = 1500, to = null, q = 0.7, delay = 0, pan = 0, attack = 0.002, wet = 0 } = {}) {
    if (!this.ctx || vol <= 0.001) return;
    const t = this.ctx.currentTime + delay;
    const src = this.ctx.createBufferSource();
    src.buffer = this.noiseBuffer;
    src.loop = true;
    const filter = this.ctx.createBiquadFilter();
    filter.type = type;
    filter.Q.value = q;
    filter.frequency.setValueAtTime(freq, t);
    if (to) filter.frequency.exponentialRampToValueAtTime(to, t + dur);
    const g = this.ctx.createGain();
    g.gain.setValueAtTime(0.0001, t);
    g.gain.exponentialRampToValueAtTime(vol, t + attack);
    g.gain.exponentialRampToValueAtTime(0.0001, t + dur);
    src.connect(filter).connect(g);
    this.out(g, pan, this.sfx, wet);
    src.start(t, Math.random() * 1.5);
    src.stop(t + dur + 0.05);
  }

  // Громкость и панорама для звука в мире.
  spatial(pos, range = 40) {
    const l = this.listener;
    const dx = pos.x - l.x;
    const dz = pos.z - l.z;
    const d = Math.hypot(dx, pos.y - l.y, dz);
    const vol = Math.max(0, 1 - d / range) ** 1.6;
    const pan = d > 0.5 ? (dx * Math.cos(l.yaw) - dz * Math.sin(l.yaw)) / d : 0;
    return { vol, pan: pan * 0.8, d };
  }

  // Выстрел: удар, шум и хвост эха. far — расстояние в блоках (дальние глуше).
  shot(kind, vol = 1, pan = 0, far = 0) {
    if (!this.ctx) return;
    const muffle = 1 / (1 + far / 25);
    if (kind === 'minigun') {
      const now = this.ctx.currentTime;
      if (now - this.lastShot < 0.055) return;
      this.lastShot = now;
      this.noise(0.09, { vol: 0.4 * vol, freq: 2600 * muffle, to: 500 * muffle, pan });
      this.tone(130, 0.07, { vol: 0.24 * vol, to: 60, pan });
      return;
    }
    const [dur, gain, freq, thump, tg, wet] = SHOTS[kind] || SHOTS.pistol;
    this.noise(dur, { vol: gain * vol * 0.75, freq: vary(freq * muffle), to: freq * muffle * 0.12, pan, wet });
    if (far < 30) this.noise(0.03, { vol: gain * vol * 0.4, freq: 5000, type: 'highpass', pan });
    this.tone(vary(thump), Math.min(0.3, dur), { type: 'sine', vol: tg * vol * 0.8, to: thump * 0.35, pan });
    if (kind === 'sniper') this.noise(0.8, { vol: 0.16 * vol, freq: 900, to: 200, delay: 0.14, pan: -pan, wet: 0.5 });
    if (kind === 'rocket') this.noise(0.9, { vol: 0.35 * vol, freq: 300, to: 2600, type: 'bandpass', q: 1.2, pan });
  }

  // Звуки действий с оружием по кадрам перезарядки.
  action(name) {
    const tick = (delay, freq, gain, dur = 0.035) => this.noise(dur, { vol: gain * 0.45, freq: vary(freq, 0.06), q: 3, type: 'bandpass', delay, wet: 0.08 });
    switch (name) {
      case 'click': tick(0, 3200, 0.5); break;
      case 'magOut':
        tick(0, 2000, 0.45);
        this.noise(0.14, { vol: 0.09, freq: 1400, to: 600, type: 'bandpass', q: 2, delay: 0.02 });
        break;
      case 'magIn':
        tick(0, 1100, 0.7, 0.07);
        tick(0.055, 2900, 0.55);
        this.tone(190, 0.08, { type: 'sine', vol: 0.14, to: 90 });
        break;
      case 'rack': case 'boltBack': case 'pumpBack':
        tick(0, 1600, 0.6, 0.06);
        this.noise(0.12, { vol: 0.12, freq: 2500, to: 1200, type: 'bandpass', q: 2, delay: 0.03 });
        break;
      case 'slam': case 'pumpFwd': case 'boltFwd':
        tick(0, 2400, 0.8, 0.045);
        tick(0.028, 900, 0.6, 0.06);
        break;
      case 'boltUp': case 'boltDown': tick(0, 2100, 0.5); break;
      case 'slap':
        this.noise(0.09, { vol: 0.3, freq: 1100, to: 300 });
        tick(0.015, 3300, 0.6);
        break;
      case 'shell':
        tick(0, 1300, 0.45, 0.05);
        tick(0.07, 2600, 0.35);
        break;
      case 'cover': case 'coverClose':
        tick(0, 800, 0.75, 0.08);
        tick(0.05, 2200, 0.45);
        break;
      case 'cylOpen': case 'hinge':
        tick(0, 2500, 0.45);
        tick(0.09, 1500, 0.35);
        break;
      case 'cylClose': case 'snap':
        tick(0, 3000, 0.7);
        this.tone(240, 0.07, { type: 'sine', vol: 0.14, to: 110 });
        break;
      case 'rocketIn':
        this.noise(0.22, { vol: 0.14, freq: 700, to: 1600, type: 'bandpass', q: 2 });
        tick(0.2, 1000, 0.6, 0.06);
        break;
      case 'spin': this.tone(60, 0.9, { type: 'sawtooth', vol: 0.07, to: 520 }); break;
      case 'casing': this.casing(); break;
      default: break;
    }
  }

  casing() {
    const delay = 0.35 + Math.random() * 0.12;
    this.tone(4200 + Math.random() * 1400, 0.09, { type: 'triangle', vol: 0.025, to: 3000, delay });
    this.tone(3600 + Math.random() * 1200, 0.06, { type: 'triangle', vol: 0.012, to: 2600, delay: delay + 0.09 });
  }

  step(material, vol = 1) {
    this.stepSide = 1 - this.stepSide;
    const pan = this.stepSide ? 0.12 : -0.12;
    if (material === 'water') {
      this.noise(0.16, { vol: 0.12 * vol, freq: vary(1400), to: 500, type: 'bandpass', pan });
      return;
    }
    const f = SURFACE[material] || 900;
    this.noise(0.07, { vol: 0.1 * vol, freq: vary(f), type: 'bandpass', q: 1.1, pan });
    this.noise(0.05, { vol: 0.07 * vol, freq: vary(f * 0.45), delay: 0.025, pan });
    if (material === 'wood') this.tone(vary(140), 0.06, { type: 'triangle', vol: 0.06 * vol, pan });
    if (material === 'metal') this.tone(vary(520), 0.1, { type: 'triangle', vol: 0.035 * vol, pan, wet: 0.2 });
    if (material === 'stone') this.tone(vary(90), 0.04, { type: 'sine', vol: 0.05 * vol, pan });
  }

  dig(material, vol = 1, pan = 0) {
    const f = { grass: 700, stone: 1600, wood: 500, sand: 420, cloth: 350, metal: 2400, glass: 3200 }[material] || 900;
    this.noise(0.1, { vol: 0.22 * vol, freq: vary(f), type: 'bandpass', q: 0.9, pan });
    if (material === 'wood') this.tone(vary(160), 0.07, { type: 'triangle', vol: 0.12 * vol, to: 90, pan });
    if (material === 'stone') this.tone(vary(240), 0.04, { type: 'square', vol: 0.03 * vol, pan });
    if (material === 'metal') this.tone(vary(880), 0.16, { type: 'triangle', vol: 0.08 * vol, pan, wet: 0.2 });
  }

  // Пуля в преграду: по камню звенит, по дереву глухо, по металлу — рикошет.
  impact(material, vol, pan) {
    if (material === 'metal' || (material === 'stone' && Math.random() < 0.18)) {
      this.tone(vary(2400, 0.3), 0.18, { type: 'sine', vol: 0.05 * vol, to: 900, pan, wet: 0.2 });
    }
    this.noise(0.06, { vol: 0.2 * vol, freq: vary(material === 'wood' ? 900 : material === 'sand' || material === 'grass' ? 600 : 3200), type: material === 'wood' || material === 'grass' ? 'lowpass' : 'bandpass', pan });
  }

  breakSound(material) {
    this.dig(material, 1.4);
    this.noise(0.22, { vol: 0.2, freq: material === 'glass' ? 5000 : 900, type: material === 'glass' ? 'highpass' : 'lowpass', delay: 0.04 });
    if (material === 'glass') for (let i = 0; i < 5; i++) this.tone(2200 + Math.random() * 2000, 0.09, { vol: 0.04, type: 'sine', delay: i * 0.028 });
  }

  explosion(vol, pan) {
    this.noise(1.5, { vol: 0.95 * vol, freq: 1400, to: 60, pan, wet: 0.5 });
    this.tone(90, 0.9, { type: 'sine', vol: 0.85 * vol, to: 26, pan });
    this.noise(0.5, { vol: 0.3 * vol, freq: 3000, type: 'highpass', pan });
    for (let i = 0; i < 6; i++) this.noise(0.08, { vol: 0.12 * vol * Math.random(), freq: 700 + Math.random() * 900, type: 'bandpass', delay: 0.35 + Math.random() * 0.8, pan: pan + Math.random() - 0.5 });
  }

  // Гром: низкий раскат после вспышки молнии.
  thunder(delay = 0.6, vol = 1) {
    this.noise(2.8, { vol: 0.6 * vol, freq: 220, to: 50, delay, attack: 0.05, wet: 0.6 });
    this.noise(1.2, { vol: 0.35 * vol, freq: 900, to: 150, delay: delay + 0.02, wet: 0.4 });
    this.tone(46, 2.2, { type: 'sine', vol: 0.4 * vol, to: 30, delay: delay + 0.1 });
  }

  ui(kind = 'click') {
    if (kind === 'click') this.tone(660, 0.06, { type: 'square', vol: 0.05 });
    else if (kind === 'open') this.tone(330, 0.12, { type: 'triangle', vol: 0.1, to: 660 });
    else if (kind === 'error') this.tone(160, 0.15, { type: 'square', vol: 0.06 });
    else if (kind === 'talk') { this.tone(420 + Math.random() * 90, 0.07, { type: 'triangle', vol: 0.08 }); this.tone(520 + Math.random() * 90, 0.07, { type: 'triangle', vol: 0.06, delay: 0.09 }); }
  }

  jingle(notes, { delay = 0.12, type = 'triangle', vol = 0.14 } = {}) {
    notes.forEach((n, i) => this.tone(n, 0.35, { type, vol, delay: i * delay }));
  }

  // Подписки на события игры.
  bind(game) {
    this.unbind?.forEach((off) => off());
    const at = (pos, range) => this.spatial(pos, range);
    this.unbind = [
      game.on('shot', ({ by, weapon, origin }) => {
        if (by === 'player') {
          this.shot(weapon, 0.85);
          if (weapon !== 'rocket' && weapon !== 'shotgun' && weapon !== 'sniper' && Math.random() < 0.3) this.casing();
        } else {
          const s = at(origin, 110);
          this.shot(weapon, Math.max(0.05, s.vol) * 0.8, s.pan, s.d);
        }
      }),
      game.on('gunsfx', ({ name }) => this.action(name)),
      game.on('spinup', () => this.action('spin')),
      game.on('impact', (e) => {
        if (e.kind === 'flesh') { const s = at(e, 30); this.noise(0.07, { vol: 0.18 * s.vol, freq: 700, pan: s.pan }); return; }
        const s = at(e, 40);
        if (Math.random() < 0.7) this.impact(this.material(e.block), s.vol, s.pan);
      }),
      game.on('hitmarker', ({ head, killed }) => {
        this.tone(head ? 1700 : 1150, 0.05, { type: 'square', vol: 0.09 });
        if (killed) this.tone(520, 0.14, { type: 'square', vol: 0.08, delay: 0.05, to: 300 });
      }),
      game.on('empty', () => this.action('click')),
      game.on('switch', () => { this.noise(0.06, { vol: 0.1, freq: 2000, type: 'bandpass' }); this.action('click'); }),
      game.on('swing', () => this.noise(0.14, { vol: 0.14, freq: 900, to: 300, type: 'bandpass', attack: 0.04 })),
      game.on('dig', ({ x, y, z, id }) => { const s = at({ x, y, z }, 20); this.dig(this.material(id), s.vol, s.pan); }),
      game.on('break', ({ id }) => this.breakSound(this.material(id))),
      game.on('place', ({ id }) => this.dig(this.material(id), 1.2)),
      game.on('step', ({ sound, sneaking }) => this.step(sound, sneaking ? 0.35 : 1)),
      game.on('splash', () => { this.noise(0.5, { vol: 0.25, freq: 1200, to: 300 }); this.noise(0.3, { vol: 0.12, freq: 3000, type: 'highpass', delay: 0.08 }); }),
      game.on('playerHurt', ({ type }) => {
        this.tone(vary(190), 0.18, { type: 'sawtooth', vol: 0.16, to: 90 });
        this.noise(0.08, { vol: 0.15, freq: 800, type: 'bandpass' });
        if (type === 'fall') this.noise(0.15, { vol: 0.3, freq: 500 });
      }),
      game.on('death', () => this.jingle([330, 262, 196, 131], { delay: 0.22, type: 'sawtooth', vol: 0.12 })),
      game.on('pickup', ({ key }) => {
        if (key === 'coin') this.jingle([988, 1319], { delay: 0.07, type: 'square', vol: 0.06 });
        else this.tone(520, 0.07, { type: 'sine', vol: 0.14, to: 880 });
      }),
      game.on('chest', () => { this.noise(0.25, { vol: 0.2, freq: 500, type: 'bandpass' }); this.tone(130, 0.2, { type: 'triangle', vol: 0.08, to: 90 }); this.jingle([523, 659, 784], { delay: 0.08 }); }),
      game.on('unlock', () => { this.tone(300, 0.1, { vol: 0.1 }); this.noise(0.4, { vol: 0.25, freq: 2500, type: 'bandpass', delay: 0.1 }); }),
      game.on('crafted', () => { this.dig('wood', 1); this.tone(700, 0.1, { type: 'triangle', vol: 0.1, delay: 0.08 }); this.action('click'); }),
      game.on('traded', () => this.jingle([784, 1047], { delay: 0.08, type: 'square', vol: 0.06 })),
      game.on('consume', ({ type }) => this.noise(0.09, { vol: 0.14, freq: vary(type === 'medical' ? 2600 : 900), type: 'bandpass' })),
      game.on('consumed', () => this.tone(440, 0.2, { type: 'sine', vol: 0.12, to: 660 })),
      game.on('cook', () => this.noise(1.2, { vol: 0.14, freq: 4800, type: 'highpass', attack: 0.1 })),
      game.on('explosion', ({ x, y, z }) => { const s = at({ x, y, z }, 130); this.explosion(Math.max(0.12, s.vol), s.pan); }),
      game.on('fuse', ({ x, y, z, t }) => { const s = at({ x, y, z }, 30); this.noise(Math.max(0.2, t), { vol: 0.12 * s.vol, freq: 6000, type: 'highpass', pan: s.pan, attack: 0.05 }); }),
      game.on('bounce', (p) => { const s = at(p, 30); this.tone(700, 0.05, { type: 'triangle', vol: 0.1 * s.vol, pan: s.pan }); }),
      game.on('throw', () => this.noise(0.2, { vol: 0.15, freq: 700, to: 1800, type: 'bandpass', attack: 0.05 })),
      game.on('growl', (p) => { const s = at(p, 40); this.tone(95, 0.6, { type: 'sawtooth', vol: 0.2 * s.vol, to: 70, pan: s.pan }); this.noise(0.5, { vol: 0.1 * s.vol, freq: 400, pan: s.pan }); }),
      game.on('bark', ({ entity }) => { const s = at(entity, 30); this.tone(150 + Math.random() * 60, 0.16, { type: 'sawtooth', vol: 0.07 * s.vol, pan: s.pan }); this.tone(190 + Math.random() * 60, 0.12, { type: 'sawtooth', vol: 0.06 * s.vol, delay: 0.18, pan: s.pan }); }),
      game.on('talk', () => this.ui('talk')),
      game.on('chapter', () => this.jingle([392, 494, 587, 784], { delay: 0.16 })),
      game.on('wave', () => { this.tone(146, 0.9, { type: 'sawtooth', vol: 0.12, to: 110 }); this.tone(220, 0.9, { type: 'sawtooth', vol: 0.08, delay: 0.05 }); }),
      game.on('toast', () => this.jingle([587, 880], { delay: 0.14 })),
      game.on('finale', () => this.jingle([523, 659, 784, 1047, 784, 1047, 1319], { delay: 0.18, vol: 0.16 })),
      game.on('sleep', () => this.jingle([392, 330, 262], { delay: 0.3, type: 'sine' })),
      game.on('laser', ({ from, t }) => { if (t < 0.05) { const s = at(from, 80); this.tone(1800, 1.1, { type: 'sine', vol: 0.05 * Math.max(0.3, s.vol), to: 2600, pan: s.pan }); } }),
      game.on('thunder', ({ delay, vol }) => this.thunder(delay, vol)),
    ];
    this.blocks = null;
  }

  material(id) {
    return this.blockSounds?.[id] || 'stone';
  }

  chirp(pan) {
    const base = 2000 + Math.random() * 1800;
    const kind = Math.random();
    if (kind < 0.5) {
      for (let i = 0; i < 2 + Math.floor(Math.random() * 3); i++) this.tone(base, 0.08, { type: 'sine', vol: 0.02, to: base * (1.2 + Math.random() * 0.3), delay: i * 0.11, pan, wet: 0.3 });
    } else if (kind < 0.8) {
      this.tone(base * 1.2, 0.35, { type: 'sine', vol: 0.016, to: base * 0.8, pan, wet: 0.3 });
      this.tone(base * 0.9, 0.25, { type: 'sine', vol: 0.014, to: base * 1.1, delay: 0.42, pan, wet: 0.3 });
    } else {
      for (let i = 0; i < 6; i++) this.tone(base * (i % 2 ? 1.15 : 1), 0.04, { type: 'sine', vol: 0.014, delay: i * 0.05, pan, wet: 0.2 });
    }
  }

  // Ветер, волны, дождь, птицы, сверчки и музыка.
  update(dt, game, mode, weather = null) {
    if (!this.ctx || this.ctx.state !== 'running') return;
    const night = game ? game.isNight() : false;
    const rain = weather?.rain || 0;
    let combat = false;
    if (game && mode === 'play') {
      const p = game.player;
      Object.assign(this.listener, { x: p.x, y: p.y + 1.6, z: p.z, yaw: p.yaw });
      combat = game.entities.some((e) => e.kind === 'bandit' && !e.dead && e.ai.state === 'combat' && Math.hypot(e.x - p.x, e.z - p.z) < 45);
    }
    const p = game?.player;
    let seaNear = 0;
    let high = 0;
    let indoors = false;
    if (p && mode === 'play') {
      const w = game.world;
      const h = game.features.heights;
      for (const [dx, dz] of [[0, 0], [10, 0], [-10, 0], [0, 10], [0, -10], [22, 0], [-22, 0], [0, 22], [0, -22]]) {
        const x = Math.floor(p.x + dx);
        const z = Math.floor(p.z + dz);
        if (x < 0 || z < 0 || x >= w.w || z >= w.d || h[x + z * w.w] < 20) seaNear += 0.11;
      }
      high = Math.max(0, (p.y - 30) / 20);
      const x = Math.floor(p.x);
      const y = Math.floor(p.y + 1.6);
      const z = Math.floor(p.z);
      indoors = w.inside(x, y, z) && w.sky[w.index(x, y, z)] < 8;
    } else {
      seaNear = 0.3;
    }
    const t = this.ctx.currentTime;
    const wind = 0.018 + high * 0.08 + (night ? 0.008 : 0) + (weather?.wind || 0) * 0.05;
    this.wind.gain.setTargetAtTime(wind * (indoors ? 0.3 : 1) * (1 + 0.35 * Math.sin(t * 0.23) * (weather?.wind || 0)), t, 0.8);
    this.sea.gain.setTargetAtTime(seaNear * (0.05 + 0.035 * Math.sin(t * 0.7)), t, 0.4);
    this.rain.gain.setTargetAtTime(rain * (indoors ? 0.02 : 0.11), t, 0.5);
    this.rainLow.gain.setTargetAtTime(rain * (indoors ? 0.1 : 0.05), t, 0.5);

    this.ambientTimer -= dt;
    if (this.ambientTimer <= 0) {
      if (night) {
        this.ambientTimer = 0.9 + Math.random() * 1.5;
        const pan = Math.random() * 2 - 1;
        if (rain < 0.3) for (let i = 0; i < 4; i++) this.tone(4300, 0.035, { type: 'sine', vol: 0.012, delay: i * 0.055, pan });
        if (Math.random() < 0.04 && rain < 0.3) { this.tone(420, 0.5, { type: 'sine', vol: 0.03, to: 380, pan: -pan, wet: 0.5, delay: 0.4 }); this.tone(380, 0.7, { type: 'sine', vol: 0.03, to: 350, pan: -pan, wet: 0.5, delay: 1.1 }); }
      } else {
        this.ambientTimer = 2.5 + Math.random() * 6;
        if (mode !== 'menu' && !combat && high < 0.5 && rain < 0.2 && !indoors) this.chirp(Math.random() * 2 - 1);
      }
    }

    if (combat) {
      this.beatTimer -= dt;
      if (this.beatTimer <= 0) {
        this.beatTimer = 0.42;
        this.beat = ((this.beat || 0) + 1) % 8;
        this.tone(this.beat % 4 === 0 ? 70 : 55, 0.2, { type: 'sine', vol: this.beat % 2 ? 0.09 : 0.18, to: 35, dest: this.music });
        if (this.beat % 4 === 2) this.tone([220, 233, 196, 208][Math.floor(Math.random() * 4)], 0.38, { type: 'sawtooth', vol: 0.025, dest: this.music });
      }
      return;
    }
    this.musicTimer -= dt;
    if (this.musicTimer <= 0) {
      this.musicTimer = 2.2 + Math.random() * 2.6;
      const scale = night ? [110, 131, 147, 165, 196, 220, 262] : [147, 165, 196, 220, 247, 294, 330, 392];
      const root = scale[Math.floor(Math.random() * scale.length)];
      this.tone(root, 3.4, { type: 'triangle', vol: 0.045, attack: 0.8, dest: this.music });
      this.tone(root * 1.5, 3.2, { type: 'sine', vol: 0.022, attack: 1, delay: 0.2, dest: this.music });
      if (Math.random() < 0.55) this.tone(scale[Math.floor(Math.random() * scale.length)] * 4, 1.4, { type: 'sine', vol: 0.02, attack: 0.02, delay: 0.6 + Math.random(), dest: this.music });
    }
  }
}
