// Клавиатура и мышь с захватом курсора. Физические коды клавиш —
// управление работает в любой раскладке, в том числе русской.
const DOUBLE_TAP = 0.28;
// Режим без захвата мыши: взгляд поворачивается в сторону курсора, в центре экрана стоит.
const DEADZONE = 0.04; // в долях половины высоты окна
const STEER_SPEED = [1100, 660]; // «пикселей мыши» в секунду на расстоянии в полвысоты, по X и Y

export class Input {
  constructor(canvas) {
    this.canvas = canvas;
    this.down = new Set();
    this.buttons = [false, false, false];
    this.pressed = new Set();
    this.clicked = [false, false, false];
    this.wheel = 0;
    this.lookX = 0;
    this.lookY = 0;
    this.lastW = -10;
    this.dash = false;
    this.active = false;
    this.virtualLock = false; // для автотестов без Pointer Lock
    this.freeLook = false; // браузер не даёт захватить мышь (например, во встроенном окне)
    this.pointer = null; // где курсор в режиме без захвата

    window.addEventListener('keydown', (e) => this.keydown(e));
    window.addEventListener('keyup', (e) => {
      this.down.delete(e.code);
      if (e.code === 'KeyW') this.dash = false;
    });
    window.addEventListener('blur', () => this.reset());
    canvas.addEventListener('mousedown', (e) => {
      if (!this.locked) return;
      e.preventDefault();
      this.buttons[e.button] = true;
      this.clicked[e.button] = true;
    });
    window.addEventListener('mouseup', (e) => { this.buttons[e.button] = false; });
    document.addEventListener('mouseout', (e) => { if (!e.relatedTarget) this.pointer = null; });
    window.addEventListener('mousemove', (e) => {
      if (!this.locked) return;
      if (this.freeLook) {
        this.pointer = [e.clientX, e.clientY];
        return;
      }
      // Некоторые браузеры изредка присылают огромные скачки — отсекаем.
      if (Math.abs(e.movementX) > 400 || Math.abs(e.movementY) > 400) return;
      this.lookX += e.movementX;
      this.lookY += e.movementY;
    });
    window.addEventListener('wheel', (e) => {
      if (!this.locked) return;
      this.wheel += Math.sign(e.deltaY);
    }, { passive: true });
    window.addEventListener('contextmenu', (e) => e.preventDefault());
  }

  get locked() {
    return this.virtualLock || this.freeLook || document.pointerLockElement === this.canvas;
  }

  lock() {
    if (this.locked) return Promise.resolve(true);
    let result;
    try {
      result = this.canvas.requestPointerLock();
    } catch {
      return Promise.resolve(false);
    }
    return Promise.resolve(result).then(() => true, () => false);
  }

  unlock() {
    if (document.pointerLockElement) document.exitPointerLock();
  }

  keydown(e) {
    if (!this.active) return;
    // Пробел и стрелки не должны прокручивать страницу.
    if (['Space', 'Tab', 'ArrowUp', 'ArrowDown', 'ArrowLeft', 'ArrowRight'].includes(e.code)) e.preventDefault();
    if (e.repeat) return;
    this.down.add(e.code);
    this.pressed.add(e.code);
    if (e.code === 'KeyW') {
      const now = e.timeStamp / 1000;
      if (now - this.lastW < DOUBLE_TAP) this.dash = true;
      this.lastW = now;
    }
  }

  // Сколько повернуть камеру с прошлого кадра.
  takeLook(dt = 0) {
    if (this.freeLook) {
      if (!this.pointer) return [0, 0];
      const half = window.innerHeight / 2;
      return this.pointer.map((v, axis) => {
        const offset = (v - (axis ? half : window.innerWidth / 2)) / half;
        const depth = Math.min(1.2, Math.max(0, Math.abs(offset) - DEADZONE));
        return Math.sign(offset) * depth ** 1.5 * STEER_SPEED[axis] * dt;
      });
    }
    const out = [this.lookX, this.lookY];
    this.lookX = 0;
    this.lookY = 0;
    return out;
  }

  sample() {
    const d = this.down;
    const has = (...codes) => codes.some((c) => d.has(c));
    const hit = (...codes) => codes.some((c) => this.pressed.has(c));
    let slot = null;
    for (let i = 1; i <= 9; i++) if (hit(`Digit${i}`, `Numpad${i}`)) slot = i - 1;
    return {
      mx: (has('KeyD', 'ArrowRight') ? 1 : 0) - (has('KeyA', 'ArrowLeft') ? 1 : 0),
      mz: (has('KeyW', 'ArrowUp') ? 1 : 0) - (has('KeyS', 'ArrowDown') ? 1 : 0),
      jump: has('Space'),
      sneak: has('KeyC'),
      sprint: has('ShiftLeft', 'ShiftRight') || this.dash,
      attack: this.buttons[0],
      attackPressed: this.clicked[0],
      use: this.buttons[2],
      usePressed: this.clicked[2],
      interactPressed: hit('KeyF'),
      reloadPressed: hit('KeyR'),
      grenadePressed: hit('KeyG'),
      meleePressed: hit('KeyV') || this.clicked[1],
      dropPressed: hit('KeyQ'),
      slot,
      wheel: this.wheel,
    };
  }

  // Однократные нажатия сбрасываются после шага симуляции.
  consume() {
    this.pressed.clear();
    this.clicked = [false, false, false];
    this.wheel = 0;
  }

  reset() {
    this.pointer = null;
    this.lookX = 0;
    this.lookY = 0;
    this.down.clear();
    this.buttons = [false, false, false];
    this.dash = false;
    this.consume();
  }
}
