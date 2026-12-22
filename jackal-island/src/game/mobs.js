// Характеристики существ. Оружие бандитов: cooldown — пауза между очередями,
// spread — разброс в радианах, telegraph — задержка прицеливания (снайпер).

const bandit = (name, extra) => ({
  name, kind: 'bandit', width: 0.6, height: 1.8, speed: 3.3, view: 28, ...extra,
});
const npc = (name) => ({ name, kind: 'npc', width: 0.6, height: 1.8, hp: 100, speed: 0 });

export const MOBS = {
  pig: { name: 'Свинья', kind: 'animal', width: 0.8, height: 0.9, hp: 12, speed: 1.3, drops: [['meat_raw', 1, 2], ['leather', 0, 1]] },
  cow: { name: 'Корова', kind: 'animal', width: 0.9, height: 1.35, hp: 16, speed: 1.1, drops: [['meat_raw', 2, 3], ['leather', 1, 2]] },
  chicken: { name: 'Курица', kind: 'animal', width: 0.45, height: 0.7, hp: 5, speed: 1.2, drops: [['meat_raw', 1, 1]] },
  wolf: { name: 'Волк', kind: 'wolf', width: 0.7, height: 0.85, hp: 18, speed: 4.6, damage: 3, drops: [['leather', 0, 1], ['meat_raw', 0, 1]] },

  thug: bandit('Шакал', {
    hp: 30,
    weapon: { item: 'pistol', damage: 3, cooldown: 1.05, burst: 1, gap: 0, range: 30, spread: 0.045, pellets: 1 },
    drops: [['ammo_9mm', 5, 10]], coins: [2, 5],
  }),
  gunner: bandit('Шакал-автоматчик', {
    hp: 42,
    weapon: { item: 'rifle', damage: 2, cooldown: 1.7, burst: 4, gap: 0.12, range: 40, spread: 0.055, pellets: 1 },
    drops: [['ammo_rifle', 8, 14]], coins: [3, 7],
  }),
  brute: bandit('Громила', {
    hp: 75, speed: 3.9, width: 0.7,
    weapon: { item: 'shotgun', damage: 1.5, cooldown: 1.6, burst: 1, gap: 0, range: 13, spread: 0.085, pellets: 7 },
    drops: [['ammo_shell', 4, 7], ['bandage', 0, 1]], coins: [4, 9],
  }),
  sniper: bandit('Снайпер', {
    hp: 30, view: 60,
    weapon: { item: 'sniper', damage: 9, cooldown: 3.4, burst: 1, gap: 0, range: 70, spread: 0.014, pellets: 1, telegraph: 1.2 },
    drops: [['ammo_rifle', 5, 8]], coins: [6, 10],
  }),
  scar: bandit('Шрам', {
    hp: 140,
    weapon: { item: 'rifle', damage: 2.5, cooldown: 1.5, burst: 4, gap: 0.13, range: 40, spread: 0.05, pellets: 1 },
    drops: [['ammo_rifle', 20, 24], ['medkit', 1, 1]], coins: [18, 22],
  }),
  hook: bandit('Атаман Крюк', {
    hp: 420, speed: 3.0, width: 0.7, view: 36, boss: true,
    weapon: { item: 'rifle', damage: 2.5, cooldown: 1.35, burst: 6, gap: 0.1, range: 40, spread: 0.05, pellets: 1 },
    drops: [['medkit', 1, 1]], coins: [30, 40],
  }),

  matvey: npc('Матвей'),
  stepan: npc('Степан'),
  anna: npc('Доктор Анна'),
  marfa: npc('Марфа'),
  prisoner: npc('Пленный'),
  captain: npc('Капитан'),
};

// shooters — сколько бандитов могут вести огонь одновременно (остальные ждут).
export const DIFFICULTY = {
  easy: { name: 'Лёгкий', damage: 0.4, spread: 1.6, reaction: 1.2, shooters: 2 },
  normal: { name: 'Нормальный', damage: 0.65, spread: 1.25, reaction: 0.85, shooters: 3 },
  hard: { name: 'Сложный', damage: 1.0, spread: 0.95, reaction: 0.55, shooters: 5 },
};

let nextId = 1;

export function createMob(type, x, y, z, extra = {}) {
  const def = MOBS[type];
  if (!def) throw new Error(`Неизвестное существо: ${type}`);
  return {
    id: nextId++,
    type,
    def,
    kind: def.kind,
    name: def.name,
    x, y, z,
    vx: 0, vy: 0, vz: 0,
    yaw: 0,
    pitch: 0,
    width: def.width,
    height: def.height,
    hp: def.hp,
    maxHp: def.hp,
    onGround: false,
    dead: false,
    deadTime: 0,
    hurtTime: 0,
    walk: 0,
    moveSpeed: 0,
    aimTime: 0,
    recoil: 0,
    remove: false,
    tag: null,
    ai: {},
    ...extra,
  };
}

export function nextEntityId() {
  return nextId++;
}
