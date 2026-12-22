// Все текстуры 16×16 рисуются кодом: никаких чужих ассетов.
// Модуль не зависит от canvas, поэтому текстуры можно проверить в Node.
import { hash2, hash3 } from '../core/noise.js';

export const TILE = 16;

function hex(c) {
  const v = parseInt(c.slice(1), 16);
  return [(v >> 16) & 255, (v >> 8) & 255, v & 255];
}

const mix = (a, b, t) => [a[0] + (b[0] - a[0]) * t, a[1] + (b[1] - a[1]) * t, a[2] + (b[2] - a[2]) * t];

class Painter {
  constructor(seed) {
    this.seed = seed;
    this.data = new Uint8ClampedArray(TILE * TILE * 4);
  }

  px(x, y, color, alpha = 255) {
    if (x < 0 || y < 0 || x >= TILE || y >= TILE) return;
    const c = typeof color === 'string' ? hex(color) : color;
    const i = (y * TILE + x) * 4;
    this.data[i] = c[0];
    this.data[i + 1] = c[1];
    this.data[i + 2] = c[2];
    this.data[i + 3] = alpha;
  }

  get(x, y) {
    const i = (y * TILE + x) * 4;
    return [this.data[i], this.data[i + 1], this.data[i + 2]];
  }

  rnd(x, y, k = 0) {
    return hash3(x, y, k, this.seed);
  }

  noise(color, amp = 0.14, alpha = 255, k = 0) {
    const c = hex(color);
    for (let y = 0; y < TILE; y++) {
      for (let x = 0; x < TILE; x++) {
        const f = 1 + (this.rnd(x, y, k) - 0.5) * amp * 2;
        this.px(x, y, [c[0] * f, c[1] * f, c[2] * f], alpha);
      }
    }
    return this;
  }

  speckle(color, chance, k = 1, alpha = 255) {
    for (let y = 0; y < TILE; y++) {
      for (let x = 0; x < TILE; x++) if (this.rnd(x, y, k) < chance) this.px(x, y, color, alpha);
    }
    return this;
  }

  rect(x0, y0, w, h, color, amp = 0, alpha = 255) {
    const c = typeof color === 'string' ? hex(color) : color;
    for (let y = y0; y < y0 + h; y++) {
      for (let x = x0; x < x0 + w; x++) {
        const f = 1 + (this.rnd(x, y, 9) - 0.5) * amp * 2;
        this.px(x, y, [c[0] * f, c[1] * f, c[2] * f], alpha);
      }
    }
    return this;
  }

  blob(cx, cy, r, color, amp = 0.15) {
    const c = hex(color);
    for (let y = cy - r; y <= cy + r; y++) {
      for (let x = cx - r; x <= cx + r; x++) {
        if ((x - cx) ** 2 + (y - cy) ** 2 > r * r + this.rnd(x, y, 5) * r) continue;
        const f = 1 + (this.rnd(x, y, 6) - 0.5) * amp * 2;
        this.px(((x % TILE) + TILE) % TILE, ((y % TILE) + TILE) % TILE, [c[0] * f, c[1] * f, c[2] * f]);
      }
    }
    return this;
  }

  // Узор из строк: символы из palette, '.' — прозрачный/пропуск.
  art(rows, palette, ox = 0, oy = 0) {
    rows.forEach((row, y) => {
      [...row].forEach((ch, x) => {
        const c = palette[ch];
        if (c) this.px(x + ox, y + oy, c);
      });
    });
    return this;
  }

  darken(x, y, f) {
    const i = (y * TILE + x) * 4;
    this.data[i] *= f;
    this.data[i + 1] *= f;
    this.data[i + 2] *= f;
  }
}

// Ячейки булыжника: ближайшие центры на торе.
function cells(p, light, dark, border, points = 7, k = 2) {
  const centers = [];
  for (let i = 0; i < points; i++) centers.push([p.rnd(i, 0, k) * TILE, p.rnd(i, 1, k) * TILE, p.rnd(i, 2, k)]);
  const a = hex(light);
  const b = hex(dark);
  for (let y = 0; y < TILE; y++) {
    for (let x = 0; x < TILE; x++) {
      let d1 = 99;
      let d2 = 99;
      let tone = 0;
      for (const [cx, cy, t] of centers) {
        const dx = Math.min(Math.abs(x - cx), TILE - Math.abs(x - cx));
        const dy = Math.min(Math.abs(y - cy), TILE - Math.abs(y - cy));
        const d = Math.hypot(dx, dy);
        if (d < d1) { d2 = d1; d1 = d; tone = t; } else if (d < d2) d2 = d;
      }
      if (d2 - d1 < 1) p.px(x, y, border);
      else {
        const c = mix(b, a, tone);
        const f = 1 + (p.rnd(x, y, 3) - 0.5) * 0.16;
        p.px(x, y, [c[0] * f, c[1] * f, c[2] * f]);
      }
    }
  }
}

function planks(p, base, seam) {
  p.noise(base, 0.07);
  for (let row = 0; row < 4; row++) {
    const y0 = row * 4;
    for (let x = 0; x < TILE; x++) p.px(x, y0 + 3, seam);
    const joint = (row * 7 + 3) % TILE;
    for (let y = y0; y < y0 + 3; y++) p.px(joint, y, seam);
    for (let x = 0; x < TILE; x++) if (p.rnd(x >> 2, row, 4) < 0.35) p.darken(x, y0 + 1, 0.9);
  }
}

function bricks(p, brick, mortar, hBrick = 4, wBrick = 8) {
  p.noise(brick, 0.1);
  for (let y = 0; y < TILE; y++) {
    const row = Math.floor(y / hBrick);
    for (let x = 0; x < TILE; x++) {
      const shift = row % 2 ? wBrick / 2 : 0;
      if (y % hBrick === hBrick - 1 || (x + shift) % wBrick === wBrick - 1) p.px(x, y, mortar);
      else if (y % hBrick === 0) p.darken(x, y, 1.1);
    }
  }
}

function ore(p, color, light) {
  p.noise('#8a8a8e', 0.08);
  p.speckle('#6e6e72', 0.12);
  for (let i = 0; i < 4; i++) {
    const x = 2 + Math.floor(p.rnd(i, 0, 7) * 11);
    const y = 2 + Math.floor(p.rnd(i, 1, 7) * 11);
    p.rect(x, y, 3, 2, color, 0.12);
    p.rect(x + 1, y + 2, 2, 1, color, 0.12);
    p.px(x, y, light);
  }
}

function stone(p) {
  p.noise('#8a8a8e', 0.07);
  for (let i = 0; i < 7; i++) {
    const x = Math.floor(p.rnd(i, 0, 8) * TILE);
    const y = Math.floor(p.rnd(i, 1, 8) * TILE);
    for (let k = 0; k < 4; k++) p.px((x + k) % TILE, y, '#77777c');
  }
  p.speckle('#9c9ca0', 0.06, 2);
}

function dirt(p) {
  p.noise('#86603e', 0.12);
  p.speckle('#5f4128', 0.12, 2);
  p.speckle('#a17c55', 0.05, 3);
}

// Язычки пламени: четыре кадра, непрозрачные пиксели — сам огонь.
function flame(p, frame) {
  for (let x = 0; x < TILE; x++) {
    const center = 1 - Math.abs(x - 7.5) / 8;
    const wave = Math.sin(x * 1.7 + frame * 2.1) * 2 + Math.sin(x * 0.6 - frame * 1.3) * 1.5;
    const height = Math.max(0, Math.round(center * 11 + wave + p.rnd(x, frame, 51) * 2 - 1));
    for (let i = 0; i < height; i++) {
      const y = TILE - 1 - i;
      const t = i / Math.max(1, height);
      const color = t < 0.3 && center > 0.45 ? '#fff0a8' : t < 0.6 ? '#ffb52e' : '#f0641c';
      p.px(x, y, color);
    }
    if (p.rnd(x, frame, 52) < 0.09) p.px(x, Math.max(0, TILE - height - 3), '#ff9a2e');
  }
}

const PAINTERS = {
  grass_top: (p) => { p.noise('#5c9c3a', 0.12); p.speckle('#4b832f', 0.18); p.speckle('#73b348', 0.1, 2); },
  grass_side: (p) => {
    dirt(p);
    for (let x = 0; x < TILE; x++) {
      const h = 3 + (p.rnd(x, 0, 11) < 0.35 ? 1 : 0) + (p.rnd(x, 1, 11) < 0.1 ? 2 : 0);
      for (let y = 0; y < h; y++) p.px(x, y, p.rnd(x, y, 12) < 0.3 ? '#4b832f' : '#5c9c3a');
    }
  },
  dirt,
  stone,
  cobblestone: (p) => cells(p, '#a3a3a6', '#77777b', '#55555a'),
  mossy_cobblestone: (p) => {
    cells(p, '#9a9a9c', '#737376', '#4f5054');
    for (let i = 0; i < 6; i++) p.blob(Math.floor(p.rnd(i, 0, 13) * TILE), Math.floor(p.rnd(i, 1, 13) * TILE), 2, i % 2 ? '#4f7a32' : '#63923d');
  },
  planks: (p) => planks(p, '#b08750', '#7a5a31'),
  dark_planks: (p) => planks(p, '#6f4d2f', '#4a3220'),
  log_side: (p) => {
    p.noise('#6b4a2a', 0.1);
    for (let x = 0; x < TILE; x++) {
      if (p.rnd(x, 0, 14) < 0.4) for (let y = 0; y < TILE; y++) if (p.rnd(x, y >> 2, 15) < 0.7) p.px(x, y, '#4d331c');
    }
    p.speckle('#86623b', 0.05);
  },
  log_top: (p) => {
    p.noise('#b08a55', 0.06);
    for (let y = 0; y < TILE; y++) {
      for (let x = 0; x < TILE; x++) {
        const d = Math.max(Math.abs(x - 7.5), Math.abs(y - 7.5));
        if (d > 6.6) p.px(x, y, '#6b4a2a');
        else if (Math.floor(d) % 2 === 0) p.px(x, y, '#8e6b3f');
      }
    }
  },
  leaves: (p) => {
    p.noise('#3f7a2c', 0.18);
    p.speckle('#2f5f22', 0.2, 2);
    p.speckle('#5a9a3a', 0.12, 3);
    for (let y = 0; y < TILE; y++) for (let x = 0; x < TILE; x++) if (p.rnd(x, y, 16) < 0.14) p.px(x, y, '#000000', 0);
  },
  sand: (p) => { p.noise('#dbc98f', 0.06); p.speckle('#c7b277', 0.08); },
  red_sand: (p) => { p.noise('#c07240', 0.08); p.speckle('#a35b30', 0.1); },
  red_rock: (p) => {
    p.noise('#9c5232', 0.08);
    for (let y = 2; y < TILE; y += 5) for (let x = 0; x < TILE; x++) if (p.rnd(x, y, 17) < 0.8) p.px(x, y, '#7d3f27');
    p.speckle('#b7653f', 0.07);
  },
  gravel: (p) => cells(p, '#a9a29a', '#6c6661', '#55514d', 14, 18),
  water: (p) => {
    p.noise('#2f64b8', 0.07, 170);
    for (let y = 1; y < TILE; y += 4) {
      for (let x = 0; x < TILE; x++) if (p.rnd(x >> 1, y, 19) < 0.45) p.px(x, (y + (x >> 3)) % TILE, '#4f87d6', 185);
    }
  },
  glass: (p) => {
    for (let i = 0; i < TILE; i++) {
      p.px(i, 0, '#d6eef2'); p.px(i, 15, '#a9cdd3'); p.px(0, i, '#d6eef2'); p.px(15, i, '#a9cdd3');
    }
    for (let i = 0; i < 4; i++) { p.px(3 + i, 6 - i, '#eaf8fa'); p.px(8 + i, 13 - i, '#eaf8fa'); }
  },
  bricks: (p) => bricks(p, '#a5503c', '#c9bcae'),
  stone_bricks: (p) => bricks(p, '#8f8f93', '#5c5c61', 8, 16),
  coal_ore: (p) => ore(p, '#2e2e31', '#56565b'),
  iron_ore: (p) => ore(p, '#c79a73', '#efd0b0'),
  sulfur_ore: (p) => ore(p, '#d8c436', '#fff08a'),
  gold_ore: (p) => ore(p, '#f2c230', '#fff6b0'),
  bedrock: (p) => cells(p, '#6b6b6b', '#2b2b2b', '#1c1c1c', 11, 20),
  snow: (p) => { p.noise('#eef4f8', 0.04); p.speckle('#d9e6ef', 0.08); },
  snow_side: (p) => {
    dirt(p);
    for (let x = 0; x < TILE; x++) {
      const h = 4 + (p.rnd(x, 0, 21) < 0.3 ? 1 : 0);
      for (let y = 0; y < h; y++) p.px(x, y, y === h - 1 ? '#cfdde8' : '#eef4f8');
    }
  },
  torch: (p) => {
    p.rect(7, 6, 2, 10, '#8a6237', 0.1);
    p.art(['.YY.', 'YWWY', 'OWWO', '.OO.'], { Y: '#ffd23c', W: '#fff3b0', O: '#ff8a1e' }, 6, 2);
    p.px(7, 6, '#4a3520'); p.px(8, 6, '#4a3520');
  },
  table_top: (p) => {
    planks(p, '#b88f55', '#7a5a31');
    for (let i = 0; i < TILE; i++) { p.px(i, 0, '#5d4224'); p.px(i, 15, '#5d4224'); p.px(0, i, '#5d4224'); p.px(15, i, '#5d4224'); }
    for (let i = 3; i < 13; i++) { p.px(i, 5, '#6a4a28'); p.px(i, 10, '#6a4a28'); p.px(5, i, '#6a4a28'); p.px(10, i, '#6a4a28'); }
  },
  table_side: (p) => {
    planks(p, '#a57e48', '#6e502c');
    p.rect(0, 0, 16, 3, '#6a4a28', 0.08);
    p.art(['..SS..', '.SSSS.', '..W...', '..W...', '..W...'], { S: '#b7bcc4', W: '#5a3d20' }, 1, 5);
    p.art(['WWWWW', 'GGGGG', '..W..', '..W..', '..W..', '..W..'], { W: '#5a3d20', G: '#9aa0a8' }, 9, 5);
  },
  furnace_front: (p) => {
    cells(p, '#9a9a9d', '#76767a', '#55555a');
    p.rect(3, 7, 10, 7, '#2a2a2d');
    for (let x = 4; x < 12; x += 2) p.rect(x, 9, 1, 5, '#55555a');
    p.rect(4, 12, 8, 2, '#c8621c', 0.3);
    p.rect(3, 6, 10, 1, '#bdbdc0');
  },
  chest_top: (p) => {
    planks(p, '#9d7038', '#654621');
    for (let i = 0; i < TILE; i++) { p.px(i, 0, '#4a3218'); p.px(i, 15, '#4a3218'); p.px(0, i, '#4a3218'); p.px(15, i, '#4a3218'); }
    p.rect(2, 0, 2, 16, '#55565c', 0.1); p.rect(12, 0, 2, 16, '#55565c', 0.1);
  },
  chest_side: (p) => {
    planks(p, '#9d7038', '#654621');
    for (let i = 0; i < TILE; i++) { p.px(i, 0, '#4a3218'); p.px(i, 15, '#4a3218'); p.px(0, i, '#4a3218'); p.px(15, i, '#4a3218'); p.px(i, 5, '#3d2814'); }
    p.rect(2, 0, 2, 16, '#55565c', 0.1); p.rect(12, 0, 2, 16, '#55565c', 0.1);
    p.rect(6, 4, 4, 4, '#d9b23f'); p.rect(7, 6, 2, 1, '#3d2814');
  },
  barrel_top: (p) => {
    p.noise('#8f6a3c', 0.08);
    for (let y = 0; y < TILE; y++) for (let x = 0; x < TILE; x++) {
      const d = Math.hypot(x - 7.5, y - 7.5);
      if (d > 7.5) p.px(x, y, '#3e3f44');
      else if (d > 6.2) p.px(x, y, '#6a6b72');
      else if (x % 4 === 0) p.px(x, y, '#6b4c29');
    }
  },
  barrel_side: (p) => {
    p.noise('#8f6a3c', 0.08);
    for (let x = 0; x < TILE; x += 4) for (let y = 0; y < TILE; y++) p.px(x, y, '#5f431f');
    for (const y of [2, 13]) p.rect(0, y, 16, 2, '#54555c', 0.12);
  },
  dynamite_side: (p) => {
    for (let x = 0; x < TILE; x++) {
      const k = x % 4;
      for (let y = 0; y < TILE; y++) p.px(x, y, k === 0 ? '#7b1d16' : k === 1 ? '#d8423a' : k === 2 ? '#c2332b' : '#9d251f');
    }
    p.rect(0, 6, 16, 4, '#1e1e20', 0.05);
    p.art(['Y.Y.Y.Y.Y.Y.Y.'], { Y: '#e8c84a' }, 1, 7);
  },
  dynamite_top: (p) => {
    p.noise('#8a2019', 0.08);
    for (let y = 2; y < TILE; y += 4) for (let x = 2; x < TILE; x += 4) { p.rect(x - 1, y - 1, 3, 3, '#d8423a', 0.08); p.px(x, y, '#2a2a2a'); }
    p.px(8, 8, '#f2d45a'); p.px(9, 7, '#f2d45a'); p.px(10, 6, '#ff9d2e');
  },
  bed_top: (p) => {
    p.noise('#a32f2a', 0.06);
    p.rect(1, 1, 14, 5, '#e9e4d8', 0.04);
    p.rect(1, 6, 14, 1, '#7a1f1c');
    for (let x = 2; x < 14; x += 4) p.rect(x, 9, 2, 5, '#b93a33', 0.05);
  },
  bed_side: (p) => {
    planks(p, '#8a6136', '#573b1f');
    p.rect(0, 7, 16, 4, '#a32f2a', 0.06);
    p.rect(0, 7, 5, 3, '#e9e4d8', 0.04);
  },
  campfire_top: (p) => {
    p.noise('#3a2a1c', 0.2);
    p.speckle('#1d140c', 0.25, 21);
    p.blob(8, 8, 4, '#c8461a', 0.25);
    p.blob(8, 8, 2, '#ff9a22', 0.2);
    p.speckle('#8a8a8e', 0.04, 22);
  },
  campfire_side: (p) => {
    p.noise('#5a3e23', 0.15);
    p.speckle('#3a2616', 0.2, 23);
    p.rect(0, 12, 16, 4, '#2a1a0e', 0.2);
    p.speckle('#e8661c', 0.05, 24);
  },
  ember: (p) => {
    p.noise('#4a1c0c', 0.3);
    p.speckle('#e8601a', 0.28, 42);
    p.speckle('#ffc23a', 0.12, 43);
    p.speckle('#1a0c06', 0.2, 44);
  },
  flame_0: (p) => flame(p, 0),
  flame_1: (p) => flame(p, 1),
  flame_2: (p) => flame(p, 2),
  flame_3: (p) => flame(p, 3),
  fuel_side: (p) => {
    p.noise('#b4342a', 0.07);
    for (const y of [1, 14]) { p.rect(0, y - 1, 16, 2, '#6e2018', 0.1); p.rect(0, y, 16, 1, '#e06a52', 0.05); }
    p.rect(0, 7, 16, 2, '#8a281f', 0.08);
    p.art(['..YY..', '.YKKY.', 'YYKKYY', 'YYKKYY', 'YYYYYY', '.YKKY.'], { Y: '#f2c230', K: '#22201c' }, 5, 5);
    p.speckle('#7a2a20', 0.06, 45);
  },
  fuel_top: (p) => {
    p.noise('#a83026', 0.07);
    for (let y = 0; y < TILE; y++) for (let x = 0; x < TILE; x++) {
      const d = Math.hypot(x - 7.5, y - 7.5);
      if (d > 6 && d < 7.4) p.px(x, y, '#e06a52');
      if (d >= 7.4) p.px(x, y, '#6e2018');
    }
    p.blob(10, 6, 2, '#3a3c42', 0.1);
    p.px(10, 6, '#c9ccd2');
  },
  wire: (p) => {
    for (let x = 0; x < TILE; x++) {
      for (const [base, amp, phase] of [[4, 2, 0], [9, 3, 2], [13, 2, 4]]) {
        const y = Math.round(base + Math.sin((x + phase) * 0.9) * amp);
        p.px(x, y, '#8d9199');
        if ((x + phase) % 4 === 0) { p.px(x, y - 1, '#d8dce4'); p.px(x, y + 1, '#d8dce4'); p.px(x - 1, y, '#d8dce4'); }
      }
    }
    for (const x of [2, 13]) for (let y = 2; y < TILE; y++) p.px(x, y, '#5a3a20');
  },
  thatch: (p) => {
    p.noise('#c9a94e', 0.1);
    for (let i = 0; i < 46; i++) {
      const x = Math.floor(p.rnd(i, 0, 25) * TILE);
      const y = Math.floor(p.rnd(i, 1, 25) * TILE);
      const c = p.rnd(i, 2, 25) < 0.5 ? '#a5873a' : '#dcc066';
      for (let k = 0; k < 4; k++) p.px((x + k) % TILE, (y + (k >> 1)) % TILE, c);
    }
  },
  wool_red: (p) => { p.noise('#b03a32', 0.08); p.speckle('#942c26', 0.15); },
  wool_white: (p) => { p.noise('#e8e4da', 0.05); p.speckle('#d4cfc3', 0.15); },
  wool_green: (p) => { p.noise('#57793a', 0.08); p.speckle('#46632e', 0.15); },
  wool_black: (p) => { p.noise('#2a282a', 0.1); p.speckle('#1b1a1c', 0.15); p.art(['.WWWW.', 'WKWWKW', 'WWWWWW', '.WWWW.', '.W.W..'], { W: '#d9d4c8', K: '#1b1a1c' }, 5, 5); },
  iron_block: (p) => {
    p.noise('#d4d6da', 0.03);
    for (let i = 0; i < TILE; i++) { p.px(i, 0, '#f0f2f5'); p.px(0, i, '#f0f2f5'); p.px(i, 15, '#9a9da3'); p.px(15, i, '#9a9da3'); }
    for (const [x, y] of [[2, 2], [13, 2], [2, 13], [13, 13]]) p.px(x, y, '#83868c');
    p.rect(0, 7, 16, 1, '#b3b6bc'); p.rect(0, 8, 16, 1, '#e7e9ec');
  },
  ladder: (p) => {
    for (const x of [2, 3, 12, 13]) for (let y = 0; y < TILE; y++) p.px(x, y, x % 2 ? '#7b5630' : '#94693b');
    for (let y = 2; y < TILE; y += 4) p.rect(4, y, 8, 2, '#a57845', 0.08);
  },
  flower_red: (p) => {
    p.rect(7, 8, 1, 8, '#3f7a2c'); p.px(6, 11, '#4e9136'); p.px(8, 13, '#4e9136'); p.px(5, 10, '#4e9136');
    p.art(['.RR.RR.', 'RRRRRRR', 'RRKKRRR', '.RKKRR.', '..RRR..'], { R: '#d5332a', K: '#2a1a12' }, 4, 3);
  },
  flower_yellow: (p) => {
    p.rect(7, 9, 1, 7, '#3f7a2c'); p.px(8, 12, '#4e9136'); p.px(6, 14, '#4e9136');
    p.art(['..Y..', '.YYY.', 'YYOYY', '.YYY.', '..Y..'], { Y: '#f6d33c', O: '#e79a1e' }, 5, 4);
  },
  tall_grass: (p) => {
    for (let i = 0; i < 11; i++) {
      const x = 1 + Math.floor(p.rnd(i, 0, 26) * 14);
      const h = 5 + Math.floor(p.rnd(i, 1, 26) * 8);
      const lean = p.rnd(i, 2, 26) < 0.5 ? -1 : 1;
      for (let k = 0; k < h; k++) p.px(x + (k > h * 0.6 ? lean : 0), 15 - k, k > h - 3 ? '#7cbc4c' : '#55903a');
    }
  },
  mushroom: (p) => {
    p.rect(7, 10, 2, 6, '#e3d8c3');
    p.art(['..RRRR..', '.RWRRRR.', 'RRRRRWRR', 'RRWRRRRR', 'KKKKKKKK'], { R: '#c0392b', W: '#f2ecdf', K: '#8a2a20' }, 4, 5);
  },
  berry_bush: (p) => {
    for (let y = 5; y < TILE; y++) {
      for (let x = 1; x < 15; x++) {
        const d = Math.hypot((x - 7.5) / 7, (y - 11) / 6);
        if (d < 1 && p.rnd(x, y, 27) < 0.85) p.px(x, y, p.rnd(x, y, 28) < 0.4 ? '#2f5f22' : '#3f7a2c');
      }
    }
    for (const [x, y] of [[4, 9], [9, 7], [11, 11], [6, 13], [8, 10]]) { p.rect(x, y, 2, 2, '#b0234a'); p.px(x, y, '#e8628a'); }
  },
  dead_bush: (p) => {
    p.art([
      '................', '...B.......B....', '....B.....B.....', '.B...B...B...B..', '..B...B.B...B...', '...BB..B...B....',
      '.....B.B.BB.....', '......BBB.......', '.......B........', '.......B........', '.......B........',
    ], { B: '#8a6236' }, 0, 5);
  },
  cactus_side: (p) => {
    // Боковина в духе Minecraft: рёбра, складки и колючки, по краям — прозрачно.
    const shades = ['#2f5e24', '#4c8a35', '#5ea043', '#6fb04c', '#5ea043', '#4c8a35', '#3b7029'];
    for (let y = 0; y < TILE; y++) {
      for (let x = 1; x < 15; x++) {
        const c = hex(shades[(x - 1) % 7]);
        const f = 1 + (p.rnd(x, y, 41) - 0.5) * 0.12;
        p.px(x, y, [c[0] * f, c[1] * f, c[2] * f]);
      }
    }
    for (const x of [1, 14]) for (let y = 0; y < TILE; y++) p.darken(x, y, 0.82);
    for (const [x, y] of [[4, 2], [11, 5], [4, 9], [11, 12], [8, 0], [8, 7], [8, 14]]) {
      p.px(x, y, '#f4efd0');
      p.px(x - 1, y + 1, '#c9c39a');
      p.px(x + 1, y + 1, '#c9c39a');
      p.px(x, y + 1, '#2f5e24');
    }
    for (const [x, y] of [[0, 3], [0, 11], [15, 7], [15, 14]]) p.px(x, y, '#e9e3bd');
  },
  cactus_top: (p) => {
    p.noise('#6fae4e', 0.07);
    for (let i = 0; i < TILE; i++) { p.px(i, 0, '#2f5e24'); p.px(i, 15, '#2f5e24'); p.px(0, i, '#2f5e24'); p.px(15, i, '#2f5e24'); }
    for (let i = 2; i < 14; i++) { p.px(i, 2, '#4c8a35'); p.px(i, 13, '#4c8a35'); p.px(2, i, '#4c8a35'); p.px(13, i, '#4c8a35'); }
    p.blob(8, 8, 3, '#9ccc6a', 0.08);
    for (const [x, y] of [[5, 5], [10, 5], [5, 10], [10, 10], [8, 8]]) p.px(x, y, '#f4efd0');
  },
  sandbag_side: (p) => {
    p.noise('#b89c6a', 0.08);
    for (let row = 0; row < 3; row++) {
      const y0 = row * 5;
      p.rect(0, y0 + 4, 16, 1, '#7d6642');
      const shift = row % 2 ? 4 : 0;
      for (let y = y0; y < y0 + 4; y++) { p.px((shift + 7) % 16, y, '#7d6642'); p.px((shift + 15) % 16, y, '#7d6642'); }
      for (let x = 0; x < TILE; x++) p.darken(x, y0, 1.12);
    }
    p.rect(0, 15, 16, 1, '#7d6642');
  },
  sandbag_top: (p) => {
    p.noise('#bfa472', 0.08);
    for (let i = 0; i < TILE; i++) { p.px(i, 7, '#7d6642'); p.px(7, i, '#7d6642'); p.px(i, 15, '#8a7350'); p.px(15, i, '#8a7350'); }
  },
  metal_sheet: (p) => {
    p.noise('#8d6a55', 0.08);
    for (let x = 0; x < TILE; x += 3) for (let y = 0; y < TILE; y++) { p.darken(x, y, 0.72); p.darken((x + 1) % TILE, y, 1.15); }
    p.speckle('#a5522b', 0.14, 29);
    p.speckle('#6f7378', 0.08, 30);
  },
  fort_stone: (p) => {
    bricks(p, '#6c625c', '#3d3632', 8, 8);
    p.speckle('#7f756d', 0.08, 31);
    p.speckle('#584f4a', 0.1, 32);
  },
  gate: (p) => {
    p.noise('#5c3f25', 0.08);
    for (let x = 0; x < TILE; x += 4) for (let y = 0; y < TILE; y++) p.px(x, y, '#3a2614');
    for (const y of [2, 12]) { p.rect(0, y, 16, 2, '#4b4d54', 0.1); for (let x = 2; x < TILE; x += 4) p.px(x, y, '#c9ccd2'); }
  },
  lantern: (p) => {
    p.art([
      '..KK..', '.KKKK.', 'KKKKKK', 'KYWWYK', 'KYWWYK', 'KYYYYK', 'KKKKKK',
    ], { K: '#3b3c42', Y: '#ffb52e', W: '#fff2b8' }, 5, 9);
  },
  bars: (p) => {
    for (const x of [1, 5, 9, 13]) for (let y = 0; y < TILE; y++) { p.px(x, y, '#5b5e66'); p.px(x + 1, y, '#3b3d44'); }
    p.rect(0, 1, 16, 2, '#4a4d55', 0.08); p.rect(0, 13, 16, 2, '#4a4d55', 0.08);
  },
  path_top: (p) => { p.noise('#a48a62', 0.1); p.speckle('#86704e', 0.18); p.speckle('#b7a57f', 0.08, 2); },
  hay_top: (p) => {
    p.noise('#d4ae3e', 0.08);
    for (let y = 0; y < TILE; y++) for (let x = 0; x < TILE; x++) {
      const d = Math.floor(Math.hypot(x - 7.5, y - 7.5));
      if (d % 3 === 2) p.px(x, y, '#a98a2c');
    }
  },
  hay_side: (p) => {
    p.noise('#d4ae3e', 0.1);
    for (let x = 0; x < TILE; x++) if (p.rnd(x, 0, 33) < 0.5) for (let y = 0; y < TILE; y++) p.darken(x, y, 0.85);
    p.rect(0, 3, 16, 2, '#8a3a22', 0.08); p.rect(0, 11, 16, 2, '#8a3a22', 0.08);
  },
  radio: (p) => {
    p.noise('#56605a', 0.05);
    for (let i = 0; i < TILE; i++) { p.px(i, 0, '#8a948e'); p.px(0, i, '#8a948e'); p.px(i, 15, '#2d332f'); p.px(15, i, '#2d332f'); }
    p.rect(2, 3, 7, 5, '#1d2a1f');
    p.art(['.G...G.', 'G.G.G.G', '...G...'], { G: '#6cf08a' }, 2, 4);
    for (const x of [11, 13]) p.rect(x, 4, 1, 2, '#c9ccd2');
    p.rect(11, 8, 3, 3, '#222428'); p.px(12, 9, '#ff4236');
    for (let x = 3; x < 13; x += 2) p.rect(x, 11, 1, 3, '#2d332f');
  },
  steel: (p) => {
    p.noise('#77797f', 0.05);
    for (let i = 0; i < TILE; i++) { p.px(i, i, '#a7a9af'); p.px(i, 15 - i, '#55575d'); p.px(0, i, '#a7a9af'); p.px(15, i, '#55575d'); }
  },
};

export const CRACK_STAGES = 8;
for (let stage = 0; stage < CRACK_STAGES; stage++) {
  PAINTERS[`crack_${stage}`] = (p) => {
    // Трещины расходятся от центра, длина растёт со стадией.
    const branches = 3 + stage;
    for (let b = 0; b < branches; b++) {
      let x = 7 + (hash2(b, 1, 77) < 0.5 ? 0 : 1);
      let y = 7 + (hash2(b, 2, 77) < 0.5 ? 0 : 1);
      let angle = (b / branches) * Math.PI * 2 + hash2(b, 3, 77);
      const len = 2 + stage + Math.floor(hash2(b, 4, 77) * 3);
      for (let k = 0; k < len; k++) {
        angle += (hash3(b, k, stage, 78) - 0.5) * 1.4;
        x += Math.round(Math.cos(angle));
        y += Math.round(Math.sin(angle));
        p.px(x, y, '#000000', 190);
      }
    }
  };
}

export const TEXTURE_NAMES = Object.keys(PAINTERS);
export const textureIndex = (name) => TEXTURE_NAMES.indexOf(name);

export function paintTexture(name) {
  const p = new Painter(textureIndex(name) * 31 + 5);
  PAINTERS[name]?.(p);
  return p.data;
}

// Все тайлы подряд для DataArrayTexture.
export function buildTextureArray() {
  const n = TEXTURE_NAMES.length;
  const data = new Uint8Array(TILE * TILE * 4 * n);
  TEXTURE_NAMES.forEach((name, i) => data.set(paintTexture(name), i * TILE * TILE * 4));
  return { data, layers: n };
}

// Средний цвет текстуры (для частиц и карты).
export function averageColor(name) {
  const data = paintTexture(name);
  let r = 0;
  let g = 0;
  let b = 0;
  let n = 0;
  for (let i = 0; i < data.length; i += 4) {
    if (data[i + 3] < 128) continue;
    r += data[i]; g += data[i + 1]; b += data[i + 2]; n++;
  }
  n ||= 1;
  return [r / n, g / n, b / n];
}
