// Оружие без графики: стрельба, перезарядка по кадрам, миниган, дробовик, РПГ.
// node jackal-island/tests/weapons.mjs
import assert from 'node:assert/strict';
import { Game } from '../src/game/game.js';
import { ITEMS } from '../src/game/items.js';
import { GUNS } from '../src/game/weapons.js';
import { ARSENAL } from '../src/data/arsenal.js';
import { reloadPlan } from '../src/game/gunanim.js';

const DT = 1 / 60;
const idle = (extra) => ({ mx: 0, mz: 0, jump: false, sneak: false, sprint: false, attack: false, use: false, slot: null, wheel: 0, ...extra });

const game = new Game({ difficulty: 'normal' });
game.start();
const p = game.player;
const home = { x: p.x, y: p.y, z: p.z };
const events = [];
game.on('shot', (e) => events.push(['shot', e.weapon, e.by]));
game.on('reload', (e) => events.push(['reload', e.weapon]));
game.on('explosion', () => events.push(['explosion']));

function run(seconds, input = {}) {
  for (let i = 0; i < Math.round(seconds / DT); i++) {
    p.invuln = 1;
    p.hp = p.maxHp;
    game.update(DT, idle(typeof input === 'function' ? input(i) : input));
  }
}

function arm(key, ammo = 0, reserve = 300) {
  p.inventory.slots.fill(null);
  p.inventory.add(key, 1);
  p.selected = p.inventory.slots.findIndex((s) => s?.id === key);
  const slot = p.inventory.slots[p.selected];
  slot.ammo = ammo;
  if (reserve) p.inventory.add(ITEMS[key].ammo, reserve);
  p.reloading = 0;
  p.cooldown = 0;
  p.spin = 0;
  p.pitch = 0.4;
  events.length = 0;
  return slot;
}

const shots = () => events.filter((e) => e[0] === 'shot' && e[2] === 'player').length;

for (const [key, gun] of Object.entries(GUNS)) {
  assert.ok(ARSENAL[gun.model], `нет модели для ${key}`);
  // Пустое оружие само перезаряжается и получает полную обойму.
  let slot = arm(key, 0);
  const reserve = p.inventory.count(ITEMS[key].ammo);
  run(0.1);
  assert.ok(p.reloading > 0, `${key}: перезарядка не началась`);
  const plan = reloadPlan(ITEMS[key], ITEMS[key].clip);
  run(plan.time + 0.3);
  assert.equal(slot.ammo, ITEMS[key].clip, `${key}: после перезарядки ${slot.ammo}/${ITEMS[key].clip}`);
  assert.equal(p.inventory.count(ITEMS[key].ammo), reserve - ITEMS[key].clip, `${key}: списано не столько патронов`);
  // Стрельба расходует патроны.
  events.length = 0;
  run(1.6, (i) => ({ attack: true, attackPressed: i % 12 === 0 }));
  assert.ok(shots() > 0, `${key}: нет выстрелов`);
  if (gun.spinUp) assert.ok(shots() < 1.6 * gun.rate, `${key}: раскрутка не задерживает огонь`);
}

// Дробовик заряжается по одному патрону и прерывается выстрелом.
let slot = arm('shotgun', 1);
run(0.02, { reloadPressed: true });
const plan = reloadPlan(ITEMS.shotgun, ITEMS.shotgun.clip - 1);
run(plan.time * 0.6);
assert.ok(slot.ammo > 1 && slot.ammo < ITEMS.shotgun.clip, `дробовик: заряжено ${slot.ammo}`);
const before = slot.ammo;
run(0.6, (i) => ({ attack: i === 0, attackPressed: i === 0 }));
assert.equal(p.reloading, 0, 'дробовик: выстрел не прервал перезарядку');
run(0.1, (i) => ({ attack: i === 0, attackPressed: i === 0 }));
assert.ok(slot.ammo < before, 'дробовик: после прерывания нет выстрела');

// РПГ пускает летящую гранату, и она взрывается.
slot = arm('rpg', 1, 0);
p.pitch = -0.6;
run(0.02, { attack: true, attackPressed: true });
assert.ok(game.projectiles.some((g) => g.kind === 'rocket'), 'РПГ: нет гранаты в полёте');
run(3);
assert.ok(events.some((e) => e[0] === 'explosion'), 'РПГ: граната не взорвалась');
assert.equal(game.projectiles.length, 0, 'РПГ: граната осталась в мире');

// Тяжёлое оружие замедляет.
const speed = (key) => {
  arm(key, 0, 0);
  Object.assign(p, home, { yaw: 0, vx: 0, vy: 0, vz: 0, fallFrom: home.y });
  run(0.5, { mz: 1 });
  return Math.hypot(p.x - home.x, p.z - home.z);
};
const fast = speed('pistol');
const slow = speed('minigun');
assert.ok(fast > 0.3 && slow < fast * 0.85, `миниган не замедляет: ${slow} / ${fast}`);

console.log(`✓ оружие: ${Object.keys(GUNS).length} стволов стреляют и перезаряжаются`);
