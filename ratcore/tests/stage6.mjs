// Автотест Этапа 6 RatCore v2 — то, чего в v1 не было:
// 1. Скелеты прямо из мешей (без ручной разметки), веса, позы, скиннинг
// 2. Анимация по костям: клипы с каналами и сглаживанием
// 3. Магистрали мостов: энергия, тепло и доставка контента (pack:grid)
// 4. Быстрый помощник: правила за микросекунды, память, кэш модели
// 5. Запасные пути: каскад отката, автосейв с проверкой целостности, понятные ошибки

import assert from 'node:assert/strict';
import fs from 'node:fs';
import {
  createEngine,
  Rig,
  SkeletonPose,
  SkeletalAnimator,
  rigFromMesh,
  skin,
  isRig,
  BridgeGrid,
  FastAssistant,
  AssistantMemory,
  FallbackChain,
  AutoSave,
  explainError,
  guardCall,
} from '../ratcore.js';
import { buildPrimitiveGeometry } from '../src/assets/mesh-builder.js';

const manifest = JSON.parse(fs.readFileSync(new URL('../tools-manifest.json', import.meta.url), 'utf8'));

function main() {
  // ── 1. Скелет из меша ──────────────────────────────────────────────────
  const bar = buildPrimitiveGeometry({ kind: 'box', w: 1, h: 8, d: 1 });
  const rig = rigFromMesh(bar.buffers, { id: 'bar', boneCount: 6 });
  assert.equal(rig.bones.size, 6, 'шесть костей по длинной оси');
  assert.equal(rig.weights.length, bar.buffers.positions.length / 3);
  assert.ok(rig.weights.every((w) => w && w.pairs.length >= 1), 'у каждой вершины есть веса');
  // Сумма весов = 1: иначе модель «сжимается» при скиннинге
  for (const w of rig.weights) {
    const sum = w.pairs.reduce((acc, p) => acc + p.w, 0);
    assert.ok(Math.abs(sum - 1) < 1e-6, `сумма весов вершины ${w.vertex} равна 1`);
  }
  // Кости идут по высоте: первая у пола, последняя у верха
  const bones = rig.boneList();
  assert.ok(bones[0].head[1] < bones[bones.length - 1].head[1], 'кости уложены вдоль высоты');
  assert.ok(isRig(rig), 'скелет узнаётся по устройству');

  // Bind-поза не двигает вершины
  const bindProps = skin(bar.buffers, rig, new SkeletonPose(rig));
  let maxBind = 0;
  for (let i = 0; i < bindProps.positions.length; i++) {
    maxBind = Math.max(maxBind, Math.abs(bindProps.positions[i] - bar.buffers.positions[i]));
  }
  assert.ok(maxBind < 1e-6, `bind-поза не искажает модель (сдвиг ${maxBind})`);

  // Поворот верхней кости двигает верх и не трогает низ
  const pose = new SkeletonPose(rig);
  pose.setBoneRotation(bones[bones.length - 1].id, 0, 0.9, 0);
  const bent = skin(bar.buffers, rig, pose);
  let topShift = 0; let topCount = 0; let bottomShift = 0; let bottomCount = 0;
  for (let i = 0; i < bar.buffers.positions.length / 3; i++) {
    const y = bar.buffers.positions[i * 3 + 1];
    const d = Math.hypot(
      bent.positions[i * 3] - bindProps.positions[i * 3],
      bent.positions[i * 3 + 1] - bindProps.positions[i * 3 + 1],
      bent.positions[i * 3 + 2] - bindProps.positions[i * 3 + 2],
    );
    if (y > 7) { topShift += d; topCount += 1; }
    if (y < 1) { bottomShift += d; bottomCount += 1; }
  }
  assert.ok(topShift / topCount > 0.2, 'верх модели следует за костью');
  assert.ok(bottomShift / bottomCount < 1e-6, 'низ модели остаётся на месте');

  // ── 2. Клипы по костям ─────────────────────────────────────────────────
  const anim = new SkeletalAnimator();
  anim.defineClip({
    id: 'bend', durationSec: 1, loop: false,
    channels: [
      { bone: bones[bones.length - 1].id, kind: 'rot', keys: [{ t: 0, v: [0, 0, 0] }, { t: 1, v: [0.8, 0, 0], ease: 'ease' }] },
      { bone: bones[0].id, kind: 'offset', keys: [{ t: 0, v: [0, 0, 0] }, { t: 1, v: [0, 0.5, 0] }] },
    ],
  });
  assert.equal(anim.clipList().length, 1);
  const parts = [];
  for (const t of [0, 0.25, 0.5, 1]) {
    const p = new SkeletonPose(rig);
    anim.apply({ id: 'bend', timeSec: t, pose: p });
    parts.push(Math.abs(p.rot.get(bones[bones.length - 1].id)[0]));
  }
  assert.ok(parts[0] === 0, 'в начале клипа поворота нет');
  assert.ok(parts[1] < parts[2] && parts[2] < parts[3], 'поворот растёт по времени');
  assert.ok(Math.abs(parts[2] - 0.4) < 1e-6, 'сглаживание: середина клипа = 0.4, а не 0.4 без ease');
  // Зацикленный клип на границе возвращается в начало — это норма, но
  // проверяем, что не зацикленный держит конечное значение
  const pEnd = new SkeletonPose(rig);
  anim.apply({ id: 'bend', timeSec: 5, pose: pEnd });   // время за пределами
  assert.ok(Math.abs(pEnd.rot.get(bones[bones.length - 1].id)[0] - 0.8) < 1e-6, 'незацикленный клип держит конец');

  // ── 3. Магистрали: энергия, тепло, доставка ────────────────────────────
  const grid = new BridgeGrid({ seed: 7 });
  grid.addHub({ id: 'base', kind: 'power', capacity: 200, rechargePerSec: 10 });
  grid.addTrunk({ id: 'main', kind: 'power' });
  grid.trunk('main').addChannel({ id: 'fibre', capacity: 100, latencySec: 0.1 });
  grid.trunk('main').addChannel({ id: 'radio', capacity: 50, latencySec: 0.4 });

  // Балансировка: груз раскладывается по каналам, ничего не теряется
  const sent = grid.trunk('main').send(150, { now: 1 });
  assert.equal(sent.sent, 150, 'магистраль приняла весь груз');
  assert.equal(sent.channels, 2);
  grid.trunk('main').advance(2);
  const delivered = grid.trunk('main').status().channels.reduce((a, c) => a + c.delivered, 0);
  assert.ok(Math.abs(delivered - 150) < 1e-6, `доехало всё: ${delivered}`);

  // Отказ канала не валит линию: остаётся запасной путь
  grid.trunk('main').kill('radio');
  const afterKill = grid.trunk('main').send(60, { now: 3 });
  assert.equal(afterKill.channels, 1, 'работает единственный живой канал');
  assert.ok(afterKill.sent > 0, 'линия продолжает передавать');
  grid.trunk('main').revive('radio');
  assert.equal(grid.trunk('main').status().alive, 2, 'канал вернулся в строй');

  // Питание по приоритету: сначала critical, потом low
  grid.hub('base').charge(30);
  grid.hub('base').request({ id: 'render', amount: 20, priority: 'critical' });
  grid.hub('base').request({ id: 'decor', amount: 20, priority: 'low' });
  const step = grid.tick(0.001);
  const grants = step.energy[0].grants;
  assert.equal(grants[0].id, 'render', 'сначала критичное');
  assert.equal(grants[0].granted, 20);
  assert.ok(grants[1].granted < 20, 'на низкий приоритет энергии не хватило — честный отказ');

  // Доставка контента: конкретное время, а не «скоро»
  const item = grid.delivery.enqueue({ id: 'rat-model', kind: 'model', bytes: 300, priority: 'high', trunk: grid.trunk('main') });
  assert.ok(item.etaSec > 0, 'есть оценка времени');
  const when = grid.delivery.remaining('rat-model');
  assert.equal(when.done, false);
  assert.ok(Math.abs(when.waitSec - item.etaSec) < 0.01, 'ожидание совпадает с оценкой');
  grid.delivery.tick(item.etaSec + 0.01);
  assert.equal(grid.delivery.remaining('rat-model').done, true, 'контент доехал');

  // Тепло — такая же нагрузка, как энергия и данные
  grid.addTrunk({ id: 'cooling', kind: 'heat' });
  grid.trunk('cooling').addChannel({ id: 'pipe', capacity: 80 });
  assert.ok(grid.trunk('cooling').send(50, { now: 10 }).sent === 50, 'тепло отводится по магистрали');

  // ── 4. Быстрый помощник ────────────────────────────────────────────────
  const assistant = new FastAssistant({ maxAdvicePerSec: 5 });
  assistant.addRule({
    id: 'stuck', situation: 'stuck',
    when: (s) => s.stuckSec > 20, text: (s) => `Стоишь ${Math.round(s.stuckSec)} с — попробуй обойти.`,
    cooldownSec: 5,
  });
  const t0 = process.hrtime.bigint();
  const advice = assistant.advise({ stuckSec: 25 }, { dt: 0.016 });
  const micros = Number(process.hrtime.bigint() - t0) / 1000;
  assert.equal(advice.source, 'rules', 'правило отвечает сразу');
  assert.ok(advice.text.includes('обойти'));
  assert.ok(micros < 2000, `ответ за ${micros.toFixed(1)} мкс — быстрее кадра`);

  // Повтор в тот же момент гасится кулдауном
  const again = assistant.advise({ stuckSec: 25 }, { dt: 0.001 });
  assert.equal(again.source, 'nothing', 'кулдаун не даёт повторять подсказку');

  // Память: три игнора — правило замолкает
  for (let i = 0; i < 3; i++) assistant.feedback({ hintId: 'stuck', situation: 'stuck', outcome: 'ignored' });
  const muted = assistant.advise({ stuckSec: 40 }, { dt: 10 });
  assert.notEqual(muted.source, 'rules', 'навязчивое правило замолкает');

  // Кэш модели: один вызов на ситуацию, дальше мгновенно
  let modelCalls = 0;
  const withModel = new FastAssistant({ advisor: (situation) => { modelCalls += 1; return `Совет по ${situation}`; } });
  const first = withModel.advise({ goalId: 'door', energy: 50 }, { dt: 0.1 });
  assert.equal(first.source, 'model');
  const second = withModel.advise({ goalId: 'door', energy: 50 }, { dt: 0.1 });
  assert.equal(second.source, 'cache', 'повтор ситуации не зовёт модель снова');
  assert.equal(modelCalls, 1, 'модель вызвана ровно один раз');

  // Помощник работает и без модели вовсе (офлайн)
  const offline = new FastAssistant();
  assert.equal(offline.advise({}, { dt: 0.1 }).source, 'nothing', 'без правил и модели — честное «нечего сказать»');

  // ── 5. Запасные пути ───────────────────────────────────────────────────
  const chain = new FallbackChain({ name: 'render' });
  chain.add({ id: 'software', cost: 3, init: () => ({ backend: 'software' }) });
  chain.add({ id: 'webgl2', cost: 1, init: () => { throw new Error('нет контекста'); } });
  chain.add({ id: 'webgpu', cost: 0, probe: () => false, init: () => ({ backend: 'webgpu' }) });
  const started = chain.init();
  assert.equal(started.ok, true);
  assert.equal(started.id, 'software', 'сработал третий по счёту путь');
  assert.deepEqual(started.tried.map((t) => t.id), ['webgpu', 'webgl2', 'software'], 'попытки идут по дешёвизне');
  assert.equal(started.tried[0].skipped, true, 'недоступный путь пропущен, а не уронен');
  assert.equal(started.tried[1].ok, false, 'сбойный путь отмечен');

  const degraded = chain.degrade('контекст потерян');
  assert.equal(degraded.ok, false, 'после software запасных путей нет — честный отказ');

  // Автосейв: битый снимок не затирает хороший
  const store = new Map();
  const saver = new AutoSave({ everySec: 5, slots: 3, store });
  assert.equal(saver.tick(1, { hp: 1 }), null, 'рано сохранять ещё не пора');
  saver.save({ hp: 10 });
  saver.save({ hp: 7 });
  store.set('ratcore.autosave.0', '{это не json');
  const loaded = saver.load();
  assert.equal(loaded.restored, true);
  assert.equal(loaded.data.hp, 7, 'взят самый свежий ЦЕЛЫЙ снимок');
  assert.equal(loaded.skipped.length, 1, 'битый слот пропущен и посчитан');

  // Понятные ошибки: у каждого кода есть «что случилось» и «что делать»
  const explained = explainError('RC-204');
  assert.equal(explained.severity, 'recoverable');
  assert.ok(explained.what.length > 10 && explained.todo.length > 10);
  assert.ok(explained.playerMessage.includes('Что сделать'));
  assert.equal(explainError('RC-101').severity, 'critical');
  assert.equal(explainError('RC-999').severity, 'unknown', 'неизвестный код не притворяется понятым');

  // Охраняемый вызов не роняет кадр
  const guarded = guardCall(() => { const err = new Error('мелкий меш'); err.code = 'RC-201'; throw err; });
  const result = guarded();
  assert.equal(result.ok, false);
  assert.equal(result.error.code, 'RC-201');

  // ── 6. Всё это доступно через публичный API движка ─────────────────────
  const engine = createEngine({ preset: 'survival', packs: ['pack:grid', 'pack:assist'], manifest });
  const mesh = engine.tools.build.fromRecipe({
    modelId: 'rat', ops: [{ tool: 'build.primitive', args: { shape: 'box', w: 1, h: 4, d: 1 } }],
  }).data;
  const apiRig = engine.tools.anim.rigFromMesh({ mesh, id: 'api-rat', boneCount: 4 });
  assert.equal(apiRig.ok, true, 'скелет строится из запечатанного меша через API');
  assert.equal(apiRig.data.bones, 4);
  engine.tools.anim.createPose({ rigId: 'api-rat', poseId: 'p1' });
  engine.tools.anim.setPose({ poseId: 'p1', bone: 'bone_3', rot: [0.5, 0, 0] });
  const apiSkin = engine.tools.anim.skin({ mesh, poseId: 'p1' });
  assert.equal(apiSkin.ok, true);
  const widthBefore = 1;
  const widthAfter = apiSkin.data.bounds.maxZ - apiSkin.data.bounds.minZ;
  assert.ok(widthAfter > widthBefore, 'через API модель действительно сгибается');

  // Скелет не принимает сырые буферы: ToolGuard на месте
  const rawAttempt = engine.tools.anim.rigFromMesh({
    mesh: { __kind: 'raw', buffers: { positions: new Float32Array(9), indices: new Uint32Array([0, 1, 2]) } },
  });
  assert.equal(rawAttempt.ok, false, 'сырые буферы снаружи отклонены');
  assert.equal(rawAttempt.error.code, 'RC-101');

  // Магистрали и помощник — через API
  assert.equal(engine.tools.grid.addHub({ id: 'h', kind: 'power', capacity: 100 }).ok, true);
  assert.equal(engine.tools.grid.addTrunk({ id: 't', kind: 'data' }).ok, true);
  assert.equal(engine.tools.grid.addChannel({ trunkId: 't', id: 'c', capacity: 50 }).ok, true);
  const apiDelivery = engine.tools.grid.deliver({ id: 'tex', kind: 'texture', bytes: 100, trunkId: 't' });
  assert.equal(apiDelivery.ok, true);
  assert.ok(apiDelivery.data.etaSec > 0);
  engine.tools.assist.addRule({ id: 'lowhp', situation: 'hp', when: (s) => s.hp < 5, text: () => 'Ищи аптечку.' });
  const apiAdvice = engine.tools.assist.advise({ state: { hp: 2 }, dt: 0.016 });
  assert.equal(apiAdvice.ok, true);
  assert.equal(apiAdvice.data.source, 'rules');

  // Запасные пути — через API
  engine.tools.resilience.addPath({ id: 'soft', cost: 2, available: true, init: () => ({}) });
  engine.tools.resilience.addPath({ id: 'hard', cost: 1, available: false, init: () => ({}) });
  const apiChain = engine.tools.resilience.start();
  assert.equal(apiChain.ok, true);
  assert.equal(apiChain.data.id, 'soft');
  assert.equal(engine.tools.resilience.explain({ code: 'RC-106' }).data.code, 'RC-106');

  console.log('PASS ratcore/tests/stage6.mjs', {
    rig: { bones: rig.bones.size, weighted: rig.weights.length, bindShift: maxBind },
    animation: { clips: anim.clipList().length, bendAtEnd: parts[3] },
    grid: { delivered, channelsAlive: grid.trunk('main').status().alive, deliveryEta: item.etaSec },
    assistant: { micros: Number(micros.toFixed(1)), modelCalls, cachedAnswer: second.source },
    resilience: { fallback: started.id, restored: loaded.data.hp, skipped: loaded.skipped.length },
  });
}

main();
