// Проверка цепных взрывов топливных бочек и добычи из взорванных ящиков.
// node jackal-island/tests/explosions.mjs
import assert from 'node:assert/strict';
import { Game } from '../src/game/game.js';
import { B } from '../src/world/blocks.js';
import { explode } from '../src/game/combat.js';
import { LOOT } from '../src/game/loot.js';

const boot = () => {
  const game = new Game({ difficulty: 'normal' });
  game.start();
  return game;
};

// Сканируем мир в поисках блока нужного id.
function findBlock(game, id) {
  const w = game.world;
  for (let y = 0; y < w.h; y++)
    for (let z = 0; z < w.d; z++)
      for (let x = 0; x < w.w; x++)
        if (w.get(x, y, z) === id) return { x, y, z };
  return null;
}

let checked = 0;
const check = (name, cond) => {
  checked++;
  assert.ok(cond, name);
  console.log(`✓ ${name}`);
};

// ——— 1. Топливная бочка взрывается цепочкой ———
{
  const game = boot();
  const barrel = findBlock(game, B.fuel_barrel);
  check('в мире есть бочка с топливом', !!barrel);
  const before = game.world.get(barrel.x, barrel.y, barrel.z);
  check('бочка на месте до взрыва', before === B.fuel_barrel);
  let booms = 0;
  game.on('explosion', () => booms++);
  // Граната у самой бочки.
  explode(game, barrel.x + 0.5, barrel.y + 0.5, barrel.z + 0.5, { radius: 3.8, damage: 40, power: 1.6, owner: 'player' });
  check('бочка уничтожена взрывом', game.world.get(barrel.x, barrel.y, barrel.z) === B.air);
  // Бочка — взрывоопасна, значит должен сработать минимум один цепной взрыв.
  check('сработал цепной взрыв бочки', booms >= 2);
}

// ——— 2. Взорванный ящик выбрасывает добычу, не исчезающую, и отмечается ———
{
  const game = boot();
  const key = Object.keys(game.features.chests)[0];
  const c = game.features.chests[key];
  check('найден ящик в локации', !!c && game.world.get(c.x, c.y, c.z) === B.chest);
  const before = game.items.length;
  explode(game, c.x + 0.5, c.y + 0.5, c.z + 0.5, { radius: 2.4, power: 2, damage: 30, owner: 'player' });
  check('ящик уничтожен взрывом', game.world.get(c.x, c.y, c.z) === B.air);
  check('ящик отмечен как вскрытый', game.opened.has(key));
  const dropped = game.items.slice(before);
  const loot = LOOT[key] || [];
  check('добыча выпала из ящика', dropped.length > 0);
  // Вся добыча ящика помечена noDespawn (не исчезает), и каждый предмет добычи присутствует.
  const byKey = new Map(dropped.map((i) => [i.key, i]));
  for (const [item] of loot) {
    const it = byKey.get(item);
    check(`добыча «${item}» выпала и не исчезает`, it && it.noDespawn);
  }
}

console.log(`\n✓ взрывы: проверено ${checked}`);
