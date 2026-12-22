// Прохождение всего сюжета без графики: node jackal-island/tests/story.mjs
import assert from 'node:assert/strict';
import { Game } from '../src/game/game.js';
import { B } from '../src/world/blocks.js';
import { SITES } from '../src/world/sites.js';

const DT = 1 / 60;
const idle = () => ({ mx: 0, mz: 0, jump: false, sneak: false, sprint: false, attack: false, use: false, slot: null, wheel: 0 });

let dialog = null;
let finale = null;
let deaths = 0;

function boot(save = null) {
  const game = new Game({ difficulty: 'normal' });
  game.on('dialog', (d) => { dialog = d; });
  game.on('finale', (f) => { finale = f; });
  game.on('death', () => { deaths++; });
  game.start(save);
  return game;
}

const run = (game, seconds, input = idle) => {
  for (let i = 0; i < seconds / DT; i++) {
    if (game.player.dead) game.respawn();
    game.player.invuln = 1; // в тесте сюжета игрок бессмертен
    game.update(DT, input());
  }
};

function choose(label) {
  assert.ok(dialog, `нет диалога для выбора «${label}»`);
  const choice = dialog.choices.find((c) => c.label === label);
  assert.ok(choice, `нет варианта «${label}», есть: ${dialog.choices.map((c) => c.label).join(' | ')}`);
  dialog = null;
  choice.action();
}

function talk(game, type) {
  const npc = game.entities.find((e) => e.type === type && (e.kind === 'npc'));
  assert.ok(npc, `нет персонажа ${type}`);
  Object.assign(game.player, { x: npc.x + 1.2, y: npc.y, z: npc.z, fallFrom: npc.y });
  dialog = null;
  game.talk(npc);
}

let checked = 0;
const step = (game, expected) => {
  checked++;
  assert.equal(game.story.step, expected, `ожидался шаг ${expected}, а сейчас ${game.story.step}`);
};

function killWaves(game, limit = 120) {
  for (let t = 0; t < limit && game.story.wave; t++) {
    for (const e of game.entities) {
      if (game.story.wave?.ids.has(e.id)) game.damageEntity(e, 1000, { source: 'player' });
    }
    run(game, 1);
  }
  assert.equal(game.story.wave, null, 'волна не закончилась');
}

const t0 = Date.now();
let game = boot();
console.log(`мир создан за ${Date.now() - t0} мс, существ: ${game.entities.length}`);
step(game, 'wreck');
run(game, 1);

game.openChest('wreck');
step(game, 'village');
assert.equal(game.player.inventory.count('pistol'), 1);
assert.equal(game.player.inventory.count('ammo_9mm'), 36);

talk(game, 'matvey');
choose('Как отсюда выбраться?');
choose('Сделаю');
step(game, 'workbench');

game.giveItem('log', 2);
assert.ok(game.craft('planks'), 'доски не крафтятся');
assert.ok(game.craft('crafting_table'), 'верстак не крафтится');
talk(game, 'matvey');
choose('Спасибо');
step(game, 'tax');

Object.assign(game.player, { x: SITES.village.x + 0.5, y: 24, z: SITES.village.z + 4.5, fallFrom: 24 });
run(game, 8);
assert.ok(game.story.wave, 'сборщики не появились');
const taxStart = game.story.waveLeft();
run(game, 12);
assert.ok(game.entities.some((e) => e.wave === 'tax' && e.ai.state !== 'march'), 'бандиты не заметили игрока');
killWaves(game);
console.log(`дань: волна из ${taxStart} отбита`);
step(game, 'taxReport');

talk(game, 'matvey');
choose('Приведу её');
step(game, 'anna');

const scar = game.entities.find((e) => e.type === 'scar');
assert.ok(scar, 'нет Шрама');
game.damageEntity(scar, 1000, { source: 'player' });
const key = game.items.find((i) => i.key === 'key');
assert.ok(key, 'Шрам не выронил ключ');
run(game, 1.5);
Object.assign(game.player, { x: key.x, y: key.y, z: key.z, fallFrom: key.y });
run(game, 1.5);
assert.equal(game.player.inventory.count('key'), 1, 'ключ не подобран');
game.useCage();
run(game, 4);
step(game, 'annaHome');
const anna = game.entities.find((e) => e.type === 'anna');
assert.ok(Math.hypot(anna.x - (SITES.village.x - 11.5), anna.z - (SITES.village.z + 9.5)) < 2, 'Анна не дома');

talk(game, 'anna');
choose('Зайду');
step(game, 'iron');

game.giveItem('iron_ore', 3);
game.giveItem('sulfur', 2);
talk(game, 'stepan');
choose('Отличный дробовик!');
step(game, 'prepare');
assert.equal(game.player.inventory.count('shotgun'), 1);
assert.ok(game.recipes().some((r) => r.id === 'ammo_9mm'));

talk(game, 'matvey');
choose('Готов. Пусть идут');
step(game, 'raid');
assert.ok(game.isNight(), 'налёт должен быть ночью');
run(game, 6);
killWaves(game);
step(game, 'prisoner');

talk(game, 'prisoner');
choose('Живи пока');
step(game, 'dynamite');

game.openChest('quarry');
step(game, 'gate');
assert.ok(game.player.inventory.count('dynamite') >= 4);

const [gx, gy, gz] = game.features.gate[2];
Object.assign(game.player, { x: gx + 0.5, y: gy, z: gz + 12, fallFrom: gy });
assert.ok(game.setBlock(gx, gy, gz + 2, B.dynamite), 'динамит не ставится');
game.lightFuse(gx, gy, gz + 2, 0.5);
run(game, 2);
const gateLeft = game.features.gate.filter(([x, y, z]) => game.world.get(x, y, z) === B.gate).length;
console.log(`ворота: осталось ${gateLeft} из ${game.features.gate.length} блоков`);
step(game, 'hook');

const hook = game.entities.find((e) => e.type === 'hook');
assert.ok(hook, 'нет Крюка');
let guard = 0;
while (!hook.surrendered && guard++ < 200) game.damageEntity(hook, 30, { source: 'player' });
assert.ok(hook.surrendered, 'Крюк не сдался');
run(game, 3);
step(game, 'judge');
talk(game, 'hook');
choose('Пощадить');
step(game, 'crystal');

game.openChest('keep');
step(game, 'radio');
assert.equal(game.player.inventory.count('crystal'), 1);

const radio = game.features.radio;
Object.assign(game.player, { x: radio.x + 0.5, y: radio.y, z: radio.z + 1.5, fallFrom: radio.y });
game.useRadio();
choose('Приготовиться к бою');
step(game, 'defend');
assert.ok(game.story.wave, 'нет засады у вышки');

// Сохранение посреди обороны и загрузка.
const save = JSON.parse(JSON.stringify(game.serialize()));
console.log(`сохранение: ${JSON.stringify(save).length} байт, изменений блоков: ${save.mods.length / 2}`);
game = boot(save);
step(game, 'defend');
assert.ok(game.story.wave, 'после загрузки засада не восстановилась');
assert.equal(game.player.inventory.count('shotgun'), 1);
assert.ok(!game.entities.some((e) => e.camp === 'fort'), 'форт должен быть пуст');
assert.equal(game.features.gate.filter(([x, y, z]) => game.world.get(x, y, z) === B.gate).length, gateLeft);

Object.assign(game.player, { x: game.features.towerBase.x, y: game.features.towerBase.y, z: game.features.towerBase.z, fallFrom: game.features.towerBase.y });
run(game, 101);
step(game, 'boat');
talk(game, 'captain');
choose('Остаться на острове');
assert.ok(finale, 'нет финального экрана');
assert.equal(finale.ending, 'stay');
step(game, 'free');
console.log('финал:', finale.title, '—', finale.subtitle, JSON.stringify(finale.stats));

const save2 = JSON.parse(JSON.stringify(game.serialize()));
game = boot(save2);
step(game, 'free');
assert.ok(game.entities.some((e) => e.type === 'captain'), 'капитан пропал после загрузки');
run(game, 2);

console.log(`✓ пройдено проверок шагов сюжета: ${checked} за ${((Date.now() - t0) / 1000).toFixed(1)} с, смертей в тесте: ${deaths}`);
