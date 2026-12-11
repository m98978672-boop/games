#!/usr/bin/env node
// Тест полного прохождения Карьеры «ГЛАДИАТОРЫ: ЖЕЛЕЗО И РАЗУМ 3D»:
// Обучение ИИ -> прохождение всех 5 Лиг (15 боёв) -> победа над боссом «АРХИТЕКТОР ОМЕГА» -> титул Чемпиона (victory) и Бесконечный Колизей
import { createRequire } from 'node:module';
import { createEngine, createRng } from '../../ratcore/ratcore.js';

const require = createRequire(import.meta.url);
globalThis.RatCore = { createEngine, createRng };
require('../src/parts.js');
require('../src/brain.js');
const Arena = require('../src/arena-sim.js');

let passed = 0;
let failed = 0;
function check(name, cond, extra = '') {
  if (cond) { passed++; console.log('  ✓', name); }
  else { failed++; console.error('  ✗', name, extra); }
}

console.log('BOT GLADIATORS 3D — тест прохождения всех 5 Лиг, Босса Омега и экрана Чемпиона');

const game = Arena.createBotGladiatorsGame({ seed: 2026, viewport: { width: 128, height: 72 } });
game.applyBlueprint('toreador'); // Гусеницы + Пневмо-клин + Плазма + Сканер обрывов
game.trainEvolutionBurst(8);
game.campaign.controlMode = 'ropes';

let boutsPlayed = 0;
let foughtFinalBoss = false;

while (game.campaign.status !== 'victory' && boutsPlayed < 40) {
  boutsPlayed++;
  const bout = game.startBout();
  if (bout.opponent.isBoss) foughtFinalBoss = true;

  for (let t = 0; t < 1100 && game.campaign.status === 'fighting'; t++) {
    game.step(0.05, {});
  }

  if (game.campaign.status === 'bout_lost') {
    game.setPart('ranged', 'railgun');
    game.setPart('armor', 'front_wedge');
    game.setPart('utility', 'overdrive');
    game.trainEvolutionBurst(5);
  }
}

const sum = game.getSummary();
check('игрок дошёл до 5-й Лиги и сразился с финальным боссом АРХИТЕКТОР ОМЕГА', foughtFinalBoss === true);
check('кампания завершилась честным титулом Чемпиона (status === victory)', sum.status === 'victory', `status=${sum.status}, bouts=${boutsPlayed}`);
check('выставлен флаг финала finalDone === true и присвоен ранг Чемпиона', sum.finalDone === true && ['S+', 'S', 'A', 'B'].includes(sum.rank));

// Переход в послефинальный режим Бесконечного Колизея
game.enterEndlessColosseum();
const afterSum = game.getSummary();
check('после Победы открывается Бесконечный Колизей', afterSum.endless === true && afterSum.status === 'fighting');

console.log(`\n${passed} пройдено, ${failed} провалено`);
if (failed > 0) process.exit(1);
