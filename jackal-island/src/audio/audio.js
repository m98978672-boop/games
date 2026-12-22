// Все звуки синтезируются WebAudio — без файлов и чужих лицензий.
export class GameAudio {
  constructor(settings) {
    this.settings = settings;
    this.ctx = null;
    this.listener = { x: 0, y: 0, z: 0, yaw: 0 };
    this.ambientTimer = 0;
    this.musicTimer = 1;
    this.beatTimer = 0;
  }

  // Звук можно включить только после действия пользователя.
  unlock() {
    if (this.ctx) {
      if (this.ctx.state === 'suspended') this.ctx.resume();
      return;
    }
    const Ctor = window.AudioContext || window.webkitAudioContext;
    if (!Ctor) return;
    this.ctx = new Ctor();
    this.master = this.ctx.createGain();
    this.master.connect(this.ctx.destination);
    this.sfx = this.ctx.createGain();
    this.sfx.connect(this.master);
    this.music = this.ctx.createGain();
    this.music.connect(this.master);
    const length = this.ctx.sampleRate * 2;
    this.noiseBuffer = this.ctx.createBuffer(1, length, this.ctx.sampleRate);
    const data = this.noiseBuffer.getChannelData(0);
    for (let i = 0; i < length; i++) data[i] = Math.random() * 2 - 1;
    this.wind = this.loop(420, 'lowpass', 0);
    this.sea = this.loop(700, 'lowpass', 0);
    this.applySettings();
  }

  applySettings() {
    if (!this.ctx) return;
    this.master.gain.value = this.settings.volume ?? 0.7;
    this.music.gain.value = this.settings.music ?? 0.5;
  }

  loop(freq, type, gain) {
    const src = this.ctx.createBufferSource();
    src.buffer = this.noiseBuffer;
    src.loop = true;
    const filter = this.ctx.createBiquadFilter();
    filter.type = type;
    filter.frequency.value = freq;
    const g = this.ctx.createGain();
    g.gain.value = gain;
    src.connect(filter).connect(g).connect(this.sfx);
    src.start();
    return g;
  }

  out(pan, dest) {
    if (!pan || !this.ctx.createStereoPanner) return dest;
    const p = this.ctx.createStereoPanner();
    p.pan.value = Math.max(-1, Math.min(1, pan));
    p.connect(dest);
    return p;
  }

  tone(freq, dur, { type = 'square', vol = 0.2, to = null, delay = 0, pan = 0, attack = 0.005, dest = null } = {}) {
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
    osc.connect(g).connect(this.out(pan, dest || this.sfx));
    osc.start(t);
    osc.stop(t + dur + 0.05);
  }

  noise(dur, { vol = 0.3, type = 'lowpass', freq = 1500, to = null, q = 0.7, delay = 0, pan = 0, attack = 0.002 } = {}) {
    if (!this.ctx || vol <= 0.001) return;
    const t = this.ctx.currentTime + delay;
    const src = this.ctx.createBufferSource();
    src.buffer = this.noiseBuffer;
    const filter = this.ctx.createBiquadFilter();
    filter.type = type;
    filter.Q.value = q;
    filter.frequency.setValueAtTime(freq, t);
    if (to) filter.frequency.exponentialRampToValueAtTime(to, t + dur);
    const g = this.ctx.createGain();
    g.gain.setValueAtTime(0.0001, t);
    g.gain.exponentialRampToValueAtTime(vol, t + attack);
    g.gain.exponentialRampToValueAtTime(0.0001, t + dur);
    src.connect(filter).connect(g).connect(this.out(pan, this.sfx));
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

  shot(weapon, vol = 1, pan = 0) {
    switch (weapon) {
      case 'shotgun':
        this.noise(0.42, { vol: 0.75 * vol, freq: 2400, to: 180, pan });
        this.tone(110, 0.22, { type: 'sine', vol: 0.55 * vol, to: 38, pan });
        break;
      case 'rifle':
        this.noise(0.14, { vol: 0.45 * vol, freq: 3600, to: 500, pan });
        this.tone(170, 0.09, { type: 'square', vol: 0.18 * vol, to: 60, pan });
        break;
      case 'sniper':
        this.noise(0.75, { vol: 0.7 * vol, freq: 5000, to: 150, pan });
        this.tone(130, 0.3, { type: 'sine', vol: 0.5 * vol, to: 34, pan });
        this.noise(0.35, { vol: 0.14 * vol, freq: 900, delay: 0.22, pan: -pan });
        break;
      default:
        this.noise(0.17, { vol: 0.45 * vol, freq: 2800, to: 420, pan });
        this.tone(220, 0.08, { type: 'square', vol: 0.16 * vol, to: 70, pan });
    }
  }

  step(material, vol = 1) {
    const f = { grass: 850, stone: 2000, wood: 700, sand: 500, cloth: 420, metal: 2600, glass: 3000 }[material] || 900;
    this.noise(0.08, { vol: 0.11 * vol, freq: f, type: 'bandpass', q: 1.1 });
    if (material === 'wood') this.tone(140, 0.05, { type: 'triangle', vol: 0.05 * vol });
    if (material === 'metal') this.tone(520, 0.08, { type: 'triangle', vol: 0.03 * vol });
  }

  dig(material, vol = 1, pan = 0) {
    const f = { grass: 700, stone: 1600, wood: 500, sand: 420, cloth: 350, metal: 2400, glass: 3200 }[material] || 900;
    this.noise(0.1, { vol: 0.22 * vol, freq: f, type: 'bandpass', q: 0.9, pan });
    if (material === 'wood') this.tone(160, 0.07, { type: 'triangle', vol: 0.12 * vol, to: 90, pan });
    if (material === 'stone') this.tone(240, 0.04, { type: 'square', vol: 0.03 * vol, pan });
    if (material === 'metal') this.tone(880, 0.16, { type: 'triangle', vol: 0.08 * vol, pan });
  }

  breakSound(material) {
    this.dig(material, 1.4);
    this.noise(0.22, { vol: 0.2, freq: material === 'glass' ? 5000 : 900, type: material === 'glass' ? 'highpass' : 'lowpass', delay: 0.04 });
    if (material === 'glass') for (let i = 0; i < 4; i++) this.tone(2200 + Math.random() * 2000, 0.08, { vol: 0.05, type: 'sine', delay: i * 0.03 });
  }

  explosion(vol, pan) {
    this.noise(1.5, { vol: 0.95 * vol, freq: 1400, to: 60, pan });
    this.tone(70, 0.9, { type: 'sine', vol: 0.8 * vol, to: 24, pan });
    this.noise(0.5, { vol: 0.3 * vol, freq: 3000, type: 'highpass', pan });
  }

  reload(time) {
    this.noise(0.05, { vol: 0.15, freq: 2500, type: 'bandpass' });
    this.tone(900, 0.04, { vol: 0.05, delay: 0.03 });
    this.noise(0.07, { vol: 0.2, freq: 1800, type: 'bandpass', delay: time * 0.55 });
    this.noise(0.05, { vol: 0.22, freq: 3200, type: 'bandpass', delay: Math.max(0.1, time - 0.18) });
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
        if (by === 'player') this.shot(weapon, 0.85);
        else { const s = at(origin, 90); this.shot(weapon, Math.max(0.06, s.vol) * 0.8, s.pan); }
      }),
      game.on('impact', (e) => { if (e.kind !== 'flesh') { const s = at(e, 30); if (Math.random() < 0.6) this.noise(0.05, { vol: 0.18 * s.vol, freq: 3500, type: 'highpass', pan: s.pan }); } }),
      game.on('hitmarker', ({ head, killed }) => {
        this.tone(head ? 1700 : 1150, 0.05, { type: 'square', vol: 0.09 });
        if (killed) this.tone(520, 0.14, { type: 'square', vol: 0.08, delay: 0.05, to: 300 });
      }),
      game.on('reload', ({ time }) => this.reload(time)),
      game.on('empty', () => this.tone(1400, 0.03, { vol: 0.08 })),
      game.on('switch', () => this.noise(0.06, { vol: 0.1, freq: 2000, type: 'bandpass' })),
      game.on('swing', () => this.noise(0.14, { vol: 0.14, freq: 900, to: 300, type: 'bandpass', attack: 0.04 })),
      game.on('dig', ({ x, y, z, id }) => { const s = at({ x, y, z }, 20); this.dig(this.material(id), s.vol, s.pan); }),
      game.on('break', ({ id }) => this.breakSound(this.material(id))),
      game.on('place', ({ id }) => this.dig(this.material(id), 1.2)),
      game.on('step', ({ sound, sneaking }) => this.step(sound, sneaking ? 0.35 : 1)),
      game.on('splash', () => this.noise(0.5, { vol: 0.25, freq: 1200, to: 300 })),
      game.on('playerHurt', ({ type }) => {
        this.tone(190, 0.18, { type: 'sawtooth', vol: 0.18, to: 90 });
        if (type === 'fall') this.noise(0.15, { vol: 0.3, freq: 500 });
      }),
      game.on('death', () => this.jingle([330, 262, 196, 131], { delay: 0.22, type: 'sawtooth', vol: 0.12 })),
      game.on('pickup', ({ key }) => {
        if (key === 'coin') this.jingle([988, 1319], { delay: 0.07, type: 'square', vol: 0.06 });
        else this.tone(520, 0.07, { type: 'sine', vol: 0.14, to: 880 });
      }),
      game.on('chest', () => { this.noise(0.25, { vol: 0.2, freq: 500, type: 'bandpass' }); this.jingle([523, 659, 784], { delay: 0.08 }); }),
      game.on('unlock', () => { this.tone(300, 0.1, { vol: 0.1 }); this.noise(0.4, { vol: 0.25, freq: 2500, type: 'bandpass', delay: 0.1 }); }),
      game.on('crafted', () => { this.dig('wood', 1); this.tone(700, 0.1, { type: 'triangle', vol: 0.1, delay: 0.08 }); }),
      game.on('traded', () => this.jingle([784, 1047], { delay: 0.08, type: 'square', vol: 0.06 })),
      game.on('consume', ({ type }) => this.noise(0.09, { vol: 0.14, freq: type === 'medical' ? 2600 : 900, type: 'bandpass' })),
      game.on('consumed', () => this.tone(440, 0.2, { type: 'sine', vol: 0.12, to: 660 })),
      game.on('explosion', ({ x, y, z }) => { const s = at({ x, y, z }, 110); this.explosion(Math.max(0.12, s.vol), s.pan); }),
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
    ];
    this.blocks = null;
  }

  material(id) {
    return this.blockSounds?.[id] || 'stone';
  }

  // Ветер, волны, птицы, сверчки и музыка.
  update(dt, game, mode) {
    if (!this.ctx || this.ctx.state !== 'running') return;
    const night = game ? game.isNight() : false;
    let combat = false;
    if (game && mode === 'play') {
      const p = game.player;
      Object.assign(this.listener, { x: p.x, y: p.y + 1.6, z: p.z, yaw: p.yaw });
      combat = game.entities.some((e) => e.kind === 'bandit' && !e.dead && e.ai.state === 'combat' && Math.hypot(e.x - p.x, e.z - p.z) < 45);
    }
    const p = game?.player;
    let seaNear = 0;
    let high = 0;
    if (p && mode === 'play') {
      const h = game.features.heights;
      for (const [dx, dz] of [[0, 0], [10, 0], [-10, 0], [0, 10], [0, -10], [22, 0], [-22, 0], [0, 22], [0, -22]]) {
        const x = Math.floor(p.x + dx);
        const z = Math.floor(p.z + dz);
        if (x < 0 || z < 0 || x >= game.world.w || z >= game.world.d || h[x + z * game.world.w] < 20) seaNear += 0.11;
      }
      high = Math.max(0, (p.y - 30) / 20);
    } else {
      seaNear = 0.3;
    }
    const t = this.ctx.currentTime;
    this.wind.gain.setTargetAtTime(0.018 + high * 0.08 + (night ? 0.008 : 0), t, 0.8);
    this.sea.gain.setTargetAtTime(seaNear * (0.05 + 0.035 * Math.sin(t * 0.7)), t, 0.4);

    this.ambientTimer -= dt;
    if (this.ambientTimer <= 0) {
      if (night) {
        this.ambientTimer = 0.9 + Math.random() * 1.5;
        const pan = Math.random() * 2 - 1;
        for (let i = 0; i < 4; i++) this.tone(4300, 0.035, { type: 'sine', vol: 0.012, delay: i * 0.055, pan });
      } else {
        this.ambientTimer = 3 + Math.random() * 7;
        if (mode !== 'menu' && !combat && high < 0.5) {
          const pan = Math.random() * 2 - 1;
          const base = 2000 + Math.random() * 1500;
          for (let i = 0; i < 2 + Math.floor(Math.random() * 3); i++) this.tone(base, 0.08, { type: 'sine', vol: 0.022, to: base * (1.2 + Math.random() * 0.3), delay: i * 0.11, pan });
        }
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
