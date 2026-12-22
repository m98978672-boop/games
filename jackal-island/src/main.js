// Точка входа: меню, сохранения, настройки и главный цикл.
import { Game, upgradeSave } from './game/game.js';
import { heldItem } from './game/player.js';
import { Renderer } from './render/renderer.js';
import { GameAudio } from './audio/audio.js';
import { UI } from './ui/ui.js';
import { Input } from './ui/input.js';
import { BLOCKS } from './world/blocks.js';
import { SAVE_KEY, SETTINGS_KEY } from './core/constants.js';
import { createClock } from './core/clock.js';

const DEFAULTS = {
  volume: 0.7, music: 0.5, sensitivity: 1, fov: 75, viewDistance: 8, brightness: 0.5,
  autoJump: true, bobbing: true, lowQuality: false, showFps: false,
};
const AUTOSAVE_SECONDS = 30;

const readJSON = (key) => {
  try {
    return JSON.parse(localStorage.getItem(key));
  } catch {
    return null;
  }
};
const writeJSON = (key, value) => {
  try {
    localStorage.setItem(key, JSON.stringify(value));
    return true;
  } catch {
    return false;
  }
};
const nextFrame = () => new Promise((resolve) => requestAnimationFrame(() => setTimeout(resolve, 0)));

class App {
  constructor() {
    this.settings = { ...DEFAULTS, ...(readJSON(SETTINGS_KEY) || {}) };
    this.settings.quality = this.settings.lowQuality ? 'low' : 'normal';
    this.canvas = document.getElementById('view');
    this.renderer = new Renderer(this.canvas, this.settings);
    this.audio = new GameAudio(this.settings);
    this.ui = new UI(this);
    this.input = new Input(this.canvas);
    this.blockSounds = BLOCKS.map((b) => b.sound);
    this.state = 'loading';
    this.paused = false;
    this.game = null;
    this.backTo = 'menu';
    this.autosave = 0;
    this.fpsTimer = 0;
    this.frames = 0;
    this.clock = createClock();
    this.ui.fillSettings(this.settings);
    this.bindWindow();
    this.renderer.resize();
  }

  bindWindow() {
    window.addEventListener('resize', () => this.renderer.resize());
    window.addEventListener('keydown', (e) => this.keydown(e));
    this.canvas.addEventListener('mousedown', () => {
      this.audio.unlock();
      if (this.state === 'playing' && !this.paused && !this.input.locked) this.input.lock();
    });
    document.addEventListener('pointerlockchange', () => {
      if (!this.input.locked && this.state === 'playing' && !this.paused) this.pause();
    });
    // Firefox не возвращает Promise из requestPointerLock — отказ виден только по событию.
    document.addEventListener('pointerlockerror', () => {
      if (this.state === 'playing' && !this.paused && !this.input.locked) this.openScreen(() => this.ui.show('click'));
    });
    document.addEventListener('visibilitychange', () => {
      if (document.hidden && this.state === 'playing') {
        this.save();
        if (!this.paused) this.pause();
      }
    });
    window.addEventListener('pagehide', () => this.save());
    window.addEventListener('beforeunload', () => this.save());
  }

  async boot() {
    this.ui.show('loading');
    try {
      await Promise.race([
        document.fonts.load('20px "Tiny5"', 'Остров 123'),
        new Promise((resolve) => setTimeout(resolve, 1500)),
      ]);
    } catch {
      // Шрифт необязателен.
    }
    await nextFrame();
    await this.toMenu();
    this.last = performance.now();
    requestAnimationFrame((t) => this.loop(t));
  }

  createGame(difficulty, save) {
    const game = new Game({ difficulty, settings: { autoJump: this.settings.autoJump } });
    this.audio.bind(game);
    this.audio.blockSounds = this.blockSounds;
    this.renderer.setGame(game);
    this.ui.bind(game);
    this.listen(game);
    game.start(save);
    return game;
  }

  listen(game) {
    game.on('dialog', (data) => this.openScreen(() => this.ui.openDialog(data)));
    game.on('trade', () => this.openScreen(() => this.ui.openTrade()));
    game.on('openInventory', () => this.openScreen(() => this.ui.openInventory()));
    game.on('death', (data) => { this.deathTimer = 1.1; this.deathData = data; });
    game.on('finale', (data) => {
      this.openScreen(() => this.ui.showFinale(data));
      setTimeout(() => this.save(), 0);
    });
    for (const type of ['chapter', 'sleep', 'unlock', 'chest']) game.on(type, () => { this.autosave = Math.min(this.autosave, 1.5); });
  }

  async toMenu() {
    this.state = 'loading';
    this.paused = false;
    this.ui.showHud(false);
    this.ui.show('loading');
    this.input.active = false;
    this.input.unlock();
    await nextFrame();
    this.game = this.createGame('normal', null);
    // В меню показываем посёлок при дневном свете.
    this.game.setClock(10);
    this.state = 'menu';
    this.backTo = 'menu';
    document.getElementById('btn-continue').classList.toggle('hidden', !this.savedGame());
    this.ui.show('menu');
  }

  savedGame() {
    const save = readJSON(SAVE_KEY);
    return upgradeSave(save);
  }

  async startGame(difficulty, save = null) {
    this.state = 'loading';
    this.ui.show('loading');
    await nextFrame();
    this.game = this.createGame(save?.difficulty || difficulty, save);
    this.state = 'playing';
    this.deathTimer = 0;
    this.autosave = AUTOSAVE_SECONDS;
    this.clock.advance(1, () => {});
    this.input.active = true;
    this.input.reset();
    this.ui.showHud(true);
    this.resume();
    if (!save) {
      this.ui.banner('Остров Шакалов');
      this.ui.addMessage('Шторм выбросил катер на скалы. Обыщите ящик рядом — клавиша F.');
    }
  }

  // ——— Пауза и окна ———
  openScreen(open) {
    this.paused = true;
    this.input.reset();
    this.input.unlock();
    open();
  }

  pause() {
    if (this.state !== 'playing' || this.game.player.dead) return;
    this.pausedAt = performance.now();
    this.save();
    this.openScreen(() => this.ui.show('pause'));
  }

  resume() {
    if (this.state !== 'playing') return;
    if (this.ui.current === 'inventory') this.ui.closeInventory();
    this.ui.hideAll();
    this.paused = false;
    this.input.reset();
    this.input.lock().then((ok) => {
      if (!ok && this.state === 'playing' && !this.paused) this.openScreen(() => this.ui.show('click'));
    });
  }

  dialogChoice(choice) {
    this.ui.hideAll();
    choice.action?.();
    if (this.ui.current === null) this.resume();
  }

  save() {
    if (this.state !== 'playing' || !this.game || this.game.player.dead) return false;
    return writeJSON(SAVE_KEY, this.game.serialize());
  }

  setSetting(key, value) {
    this.settings[key] = value;
    this.settings.quality = this.settings.lowQuality ? 'low' : 'normal';
    writeJSON(SETTINGS_KEY, { ...this.settings, quality: undefined });
    this.audio.applySettings();
    if (key === 'lowQuality') this.renderer.resize();
    if (key === 'autoJump' && this.game) this.game.settings.autoJump = value;
    if (key === 'showFps') document.getElementById('fps').classList.toggle('hidden', !value);
  }

  action(name, value) {
    switch (name) {
      case 'continue': {
        const save = this.savedGame();
        if (save) this.startGame(save.difficulty, save);
        break;
      }
      case 'new':
        document.getElementById('overwrite-hint').classList.toggle('hidden', !this.savedGame());
        this.ui.show('difficulty');
        break;
      case 'start':
        this.startGame(value);
        break;
      case 'controls':
        this.backTo = this.ui.current;
        this.ui.show('controls');
        break;
      case 'settings':
        this.backTo = this.ui.current;
        this.ui.fillSettings(this.settings);
        this.ui.show('settings');
        break;
      case 'back':
        this.ui.show(this.backTo === 'pause' ? 'pause' : 'menu');
        this.backTo = 'menu';
        break;
      case 'resume':
        this.resume();
        break;
      case 'freelook':
        this.input.freeLook = true;
        this.resume();
        this.ui.addMessage('Обзор без захвата: взгляд поворачивается в сторону курсора, в центре экрана — стоит. Esc — пауза.');
        break;
      case 'map':
        this.openMap();
        break;
      case 'save':
        document.getElementById('save-hint').textContent = this.save() ? 'Игра сохранена.' : 'Не удалось сохранить (хранилище браузера недоступно).';
        break;
      case 'quit':
        this.save();
        this.toMenu();
        break;
      case 'respawn':
        this.game.respawn();
        this.resume();
        break;
      default:
        break;
    }
  }

  openMap() {
    this.openScreen(() => {
      this.ui.show('map');
      this.ui.drawMap(this.game, this.game.story.objective());
    });
  }

  keydown(e) {
    if (e.repeat) return;
    const screen = this.ui.current;
    const code = e.code;
    if (screen === 'dialog') {
      const n = Number(code.replace(/^(Digit|Numpad)/, ''));
      if (n >= 1 && n <= 9) this.ui.choose(n - 1);
      else if (['Space', 'Enter', 'KeyF'].includes(code)) {
        e.preventDefault();
        if (!this.ui.revealDialog() && this.ui.dialogState?.choices.length === 1) this.ui.choose(0);
      } else if (code === 'Escape') {
        this.ui.dialogState = null;
        this.resume();
      }
      return;
    }
    if (this.state === 'menu') {
      if (code === 'Escape' && screen !== 'menu') this.action('back');
      return;
    }
    if (this.state !== 'playing') return;
    if (screen === null) {
      if (code === 'KeyE' || code === 'KeyI') this.openScreen(() => this.ui.openInventory());
      else if (code === 'KeyM' || code === 'Tab') this.openMap();
      else if (code === 'Escape' || code === 'KeyP') this.pause();
      return;
    }
    const close = {
      inventory: ['KeyE', 'KeyI', 'Escape'],
      trade: ['KeyE', 'Escape'],
      map: ['KeyM', 'Tab', 'Escape'],
      finale: ['Escape'],
      click: ['Escape', 'KeyP'],
      pause: ['KeyP'],
    }[screen];
    if (close?.includes(code)) {
      e.preventDefault();
      this.resume();
    } else if (code === 'Escape' && (screen === 'settings' || screen === 'controls')) {
      this.action('back');
    } else if (code === 'Escape' && screen === 'pause' && performance.now() - (this.pausedAt || 0) > 400) {
      this.resume();
    }
  }

  look(dx, dy) {
    const p = this.game.player;
    if (p.dead) return;
    const item = heldItem(p);
    const zoom = item?.zoom ? 1 + (item.zoom - 1) * p.aim : 1;
    const s = (0.0022 * this.settings.sensitivity) / zoom;
    p.yaw -= dx * s;
    p.pitch = Math.max(-1.55, Math.min(1.55, p.pitch - dy * s));
  }

  loop(now) {
    // Пустая отметка времени (вкладка спала) не должна превратить dt в NaN.
    if (!Number.isFinite(now)) now = performance.now();
    const dt = Math.max(0, Math.min(0.1, (now - this.last) / 1000));
    this.last = now;
    const game = this.game;
    if (this.state === 'menu') {
      this.clock.advance(dt, (step) => game.update(step, null));
      this.renderer.updateMenu(game, dt);
    } else if (this.state === 'playing') {
      const running = !this.paused;
      if (running) {
        const [dx, dy] = this.input.takeLook(dt);
        this.look(dx, dy);
        this.clock.advance(dt, (step) => {
          if (this.paused) return;
          game.update(step, this.input.sample());
          this.input.consume();
        });
        this.autosave -= dt;
        if (this.autosave <= 0) {
          this.autosave = AUTOSAVE_SECONDS;
          this.save();
        }
      }
      if (this.deathTimer > 0 && (this.deathTimer -= dt) <= 0) this.openScreen(() => this.ui.showDeath(this.deathData));
      const objective = game.story.objective();
      this.renderer.update(game, this.paused ? 0 : dt, objective);
      this.ui.update(dt, game, objective);
      this.ui.updateDialog(dt);
    }
    if (this.state !== 'loading') {
      this.audio.update(dt, game, this.state === 'playing' && !this.paused ? 'play' : this.state, game?.weather || null);
      this.renderer.render();
    }
    this.frames++;
    this.fpsTimer += dt;
    if (this.fpsTimer >= 1) {
      this.fps = Math.round(this.frames / this.fpsTimer);
      this.frames = 0;
      this.fpsTimer = 0;
      if (this.settings.showFps) document.getElementById('fps').textContent = `${this.fps} FPS`;
    }
    requestAnimationFrame((t) => this.loop(t));
  }
}

function fail(message) {
  const section = document.getElementById('screen-loading');
  section.classList.add('on');
  (section.querySelector('.loading') || section).textContent = message;
}

if (!window.THREE) {
  fail('Не загрузились файлы игры. Обновите страницу.');
} else {
  try {
    const app = new App();
    window.JackalApp = app;
    document.getElementById('fps').classList.toggle('hidden', !app.settings.showFps);
    app.boot().catch((error) => {
      console.error(error);
      fail(`Ошибка запуска: ${error.message}`);
    });
  } catch (error) {
    console.error(error);
    fail(/WebGL/i.test(error.message) ? 'Нужен браузер с поддержкой WebGL 2 (свежий Chrome, Edge или Firefox).' : `Ошибка запуска: ${error.message}`);
  }
}
