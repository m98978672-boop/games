#!/usr/bin/env node
// Проверка инженерии роботов, доски «Таблички на верёвочках», обучения нейросети (Backprop + CEM), ДНК и ToolGuard
import { createRequire } from 'node:module';
import { createEngine, createRng } from '../../ratcore/ratcore.js';

const require = createRequire(import.meta.url);
globalThis.RatCore = { createEngine, createRng };
const Parts = require('../src/parts.js');
const Brain = require('../src/brain.js');
const Arena = require('../src/arena-sim.js');

let passed = 0;
let failed = 0;
function check(name, cond, extra = '') {
  if (cond) { passed++; console.log('  ✓', name); }
  else { failed++; console.error('  ✗', name, extra); }
}

console.log('BOT GLADIATORS 3D — проверка сборки роботов, верёвочек, обучения ИИ и RatCore ToolGuard');

const game = Arena.createBotGladiatorsGame({ seed: 20261129, viewport: { width: 160, height: 90 } });
check('игра стартует в 3D-ангаре с кредитами на детали', game.campaign.status === 'hangar' && game.campaign.credits >= 40);

// 1. Проверка смены чертежей и перестройки 3D-модели робота
const bpRes = game.applyBlueprint('harvester'); // spider + harpoon + emp + dome_shield
const stats = Parts.computeRobotStats(game.campaign.loadout);
check('чертёж Охотника меняет шасси на паучьи лапы, гарпун, ЭМИ и купольный щит',
  bpRes.ok && stats.loadout.chassis === 'spider' && stats.loadout.melee === 'harpoon' && stats.maxShield === 58);

const capHangar = game.engine.tools.look.capture({ includePixels: true });
check('3D-робот честно рендерится на подиуме ангара в RatCore', capHangar.ok && capHangar.data.pixels.length === 160 * 90);

// 2. Проверка доски «Таблички на верёвочках» (включая вентиль И и гибрид с нейросетью)
const board = Brain.createDefaultRopeBoard('hybrid');
const edgeObs = new Float32Array(16);
edgeObs[5] = 0.85; // edgeDanger > 0.58 -> должна сработать верхняя верёвочка спасения от края!
edgeObs[7] = 0.9;
const ropeOutEdge = Brain.evaluateRopeBoard(board, edgeObs, game.playerNeural, stats);
check('верёвочка от датчика края перехватывает управление на уход к центру',
  ropeOutEdge.winningType === 'act_escape_edge' && ropeOutEdge.activeRopeIds.includes('r1'));

const safeObs = new Float32Array(16);
safeObs[0] = 0.4; safeObs[2] = 0.95; safeObs[12] = 0.9;
const ropeOutNeural = Brain.evaluateRopeBoard(board, safeObs, game.playerNeural, stats);
check('в штатной ситуации по верёвочке включается гибридный блок Нейросети',
  ropeOutNeural.winningType === 'act_neural_pilot');

// 3. Проверка обучения нейросети с рук игрока (Backpropagation + Momentum)
game.campaign.controlMode = 'manual';
game.startBout();
for (let i = 0; i < 40; i++) {
  game.step(0.05, { throttle: 1, turn: 0, strafe: 0.2, fireMelee: true, fireRanged: true, useUtility: false });
}
check('ручной бой записывает демонстрации приёмов игрока', game.campaign.demoBuffer.length >= 6);
const demoRes = game.trainFromPlayerDemos();
check('Backpropagation успешно обучает нейросеть по рукам игрока', demoRes.ok === true && Number.isFinite(demoRes.loss));

// 4. Проверка Турбо-Эволюции CEM на физике спаррингов с чистого мозга
game.playerNeural.resetBrain(2026);
const evoOut = game.trainEvolutionBurst(8);
check('Турбо-эволюция CEM растит поколение и силу мозга ИИ', evoOut.generation >= 8 && evoOut.winrate >= 50, `wr=${evoOut.winrate}`);

// 5. Проверка упаковки / распаковки кода ДНК робота и дуэли против ДНК
const dna = game.exportBotDNA();
const decoded = Brain.decodeBotDNA(dna);
check('Код ДНК упаковывает сборку, верёвочки и квантованные веса ИИ',
  dna.startsWith('BG1:') && decoded.l.melee === 'harpoon' && Array.isArray(decoded.n.q));

game.startBout(dna);
for (let i = 0; i < 30; i++) game.step(0.04, {});
check('Дуэль на 3D-арене против чужого ДНК-бота работает без ошибок', game.campaign.status === 'fighting' || game.campaign.status.startsWith('bout_'));

// 5б. Проверка режима «Королевская свалка 4 ботов» (startRumble4)
const rumbleBout = game.startRumble4();
check('Королевская свалка создаёт 4 гладиаторов на открытом лавовом обрыве',
  Boolean(rumbleBout && rumbleBout.isRumble && Array.isArray(rumbleBout.extraBots) && rumbleBout.extraBots.length === 2));
for (let i = 0; i < 80; i++) game.step(0.04, {});
check('Физика свалки 4 роботов отрабатывает 80 тактов без NaN и ошибок',
  Number.isFinite(rumbleBout.botA.x) && Number.isFinite(rumbleBout.botA.hp));

// 5в. Проверка вертикального 3D-подброса пневмо-клином (airVy / airY)
game.applyBlueprint('toreador'); // flipper
const duelBout = game.startQuickDuel('ripper');
duelBout.botA.x = 0; duelBout.botA.z = 0; duelBout.botA.yaw = 0;
duelBout.botB.x = 0; duelBout.botB.z = 2.2; duelBout.botB.yaw = Math.PI;
game.campaign.controlMode = 'manual';
game.step(0.04, { throttle: 1, turn: 0, strafe: 0, fireMelee: true, fireRanged: false, useUtility: false });
check('Пневмо-клин подбрасывает врага вверх по оси Y в 3D (airY > 0)',
  duelBout.botB.airVy > 0 && duelBout.botB.airY > 0, `airY=${duelBout.botB.airY}`);
check('попадание начисляет серию комбо и сохраняет индивидуальный сид критов бойца',
  duelBout.botA.hitsLanded >= 1 && duelBout.botA.maxCombo >= 1 && Number.isFinite(duelBout.botA.critRngState));

function playCritReplay() {
  const replayGame = Arena.createBotGladiatorsGame({ seed: 6062026, viewport: { width: 160, height: 90 } });
  replayGame.applyBlueprint('toreador');
  replayGame.campaign.controlMode = 'manual';
  const bout = replayGame.startQuickDuel('ripper');
  bout.botA.x = 0; bout.botA.z = 0; bout.botA.yaw = 0;
  bout.botB.x = 0; bout.botB.z = 2.2; bout.botB.yaw = Math.PI;
  for (let i = 0; i < 26 && replayGame.campaign.status === 'fighting'; i++) {
    replayGame.step(0.04, { throttle: 0, turn: 0, strafe: 0, fireMelee: true, fireRanged: true, useUtility: false });
  }
  return [bout.botA.hitsLanded, bout.botA.crits, bout.botA.maxCombo, Math.round(bout.botA.damageDealt * 1000)];
}
const replayOne = playCritReplay();
const replayTwo = playCritReplay();
check('криты и комбо воспроизводятся детерминированно в двух идентичных боях',
  replayOne.join(',') === replayTwo.join(','), `${replayOne} vs ${replayTwo}`);

// 6. Чистота журнала ToolGuard
const audit = game.engine.tools.watch.auditLog();
check('Журнал RatCore ToolGuard чист (0 нарушений)', audit.ok && (audit.data.violations || []).length === 0);

console.log(`\n${passed} пройдено, ${failed} провалено`);
if (failed > 0) process.exit(1);
