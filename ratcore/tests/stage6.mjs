// Автотест Этапа 6 RatCore v2 — то, чего в v1 не было:
// 1. Скелеты прямо из мешей (без ручной разметки), веса, позы, скиннинг
// 2. Анимация по костям: клипы с каналами и сглаживанием
// 3. Мост: полезная нагрузка + служебный трафик — рукопожатие, подтверждения,
//    отказ, отмена, heartbeat, окно (backpressure), таймауты, учёт накладных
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
  BridgeLink,
  InProcTransport,
  CountingTransport,
  Transport,
  FRAME_KINDS,
  FastAssistant,
  AssistantMemory,
  FallbackChain,
  AutoSave,
  explainError,
  guardCall,
} from '../ratcore.js';
import { buildPrimitiveGeometry, combineGeometries } from '../src/assets/mesh-builder.js';
import { RatCoreError } from '../src/core/seal.js';

const manifest = JSON.parse(fs.readFileSync(new URL('../tools-manifest.json', import.meta.url), 'utf8'));

// Транспорт-приёмник: принимает кадры и ни на что не отвечает.
// Нужен, чтобы честно упереться в окно и предел очереди.
class FakeSinkTransport extends Transport {
  constructor() { super({ id: 'fake-sink' }); this.texts = []; }
  send(text) { this.texts.push(String(text)); return String(text).length; }
}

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

  // 1.5 Гуманоидная раскладка: руки и ноги отдельными ветвями
  const body = buildPrimitiveGeometry({ kind: 'box', w: 2, h: 6, d: 1 });
  const biped = rigFromMesh(body.buffers, { layout: 'biped' });
  assert.equal(biped.bones.size, 15, 'гуманоид: таз, позвоночник, голова, две ноги, две руки');
  for (const id of ['hips', 'spine', 'head', 'legL_upper', 'legR_foot', 'armL_hand', 'armR_hand']) {
    assert.ok(biped.bones.has(id), `есть кость ${id}`);
  }
  const armPose = new SkeletonPose(biped);
  armPose.setBoneRotation('armL_upper', 0, 0, -1.2);
  const armSkinned = skin(body.buffers, biped, armPose);
  assert.ok(armSkinned.bounds.maxX - armSkinned.bounds.minX > 2.2, 'поднятая рука выходит за габарит тела');
  const legPose = new SkeletonPose(biped);
  legPose.setBoneRotation('legR_upper', 0.9, 0, 0);
  const legSkinned = skin(body.buffers, biped, legPose);
  assert.ok(legSkinned.bounds.maxZ - legSkinned.bounds.minZ > 1.5, 'шаг бедром уводит ногу вперёд');
  // Веса не перетекают на чужую сторону: левые кости не тянут правые вершины
  const rightFoot = [...Array(body.buffers.positions.length / 3).keys()]
    .find((i) => body.buffers.positions[i * 3] > 0.9 && body.buffers.positions[i * 3 + 1] < 0.01);
  assert.ok(biped.weightOf(rightFoot).pairs.every((pr) => pr.bone.includes('R')),
    'правая ступня привязана только к правым костям');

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

  // ── 3. Мост: данные + служебный трафик ─────────────────────────────────
  // Проверяем ровно то, чего в v1 не было: мост передаёт не только файлы,
  // но и служебные кадры, без которых канал разваливается.
  const [sideA, sideB] = InProcTransport.pair({ latencyMs: 20 });
  const delivered = [];
  const linkA = new BridgeLink({ id: 'game', transport: sideA, peer: 'engine', capabilities: ['mesh', 'texture'] });
  const linkB = new BridgeLink({ id: 'engine', transport: sideB, peer: 'game', onPayload: (p, meta) => delivered.push({ p, meta }) });

  // 3.1 Рукопожатие: обе стороны узнают версию протокола и возможности
  linkA.hello();
  sideA.pump(30); sideB.pump(30); sideA.pump(30);
  assert.equal(linkA.state, 'open', 'отправитель открыл канал');
  assert.equal(linkB.state, 'open', 'получатель ответил hello-ack');
  assert.deepEqual(linkB.stats().capabilities, ['mesh', 'texture'], 'возможности доехали');

  // 3.2 Полезная нагрузка доезжает и подтверждается
  const sentOne = linkA.send({ model: 'rat.glb', bytes: 4096 }, { id: 'asset-1' });
  assert.equal(sentOne.sent, true);
  sideA.pump(30); sideB.pump(30); sideA.pump(30);
  assert.equal(delivered.length, 1, 'получатель принял кадр');
  assert.equal(linkA.inflight.size, 0, 'подтверждение сняло кадр из полёта');

  // 3.3 Служебный трафик учтён отдельно от полезного
  const traffic = linkA.stats();
  assert.ok(traffic.controlBytes > 0, 'служебные кадры посчитаны');
  assert.ok(traffic.payloadBytes > traffic.controlBytes, 'полезного больше, чем служебного');
  assert.ok(traffic.overheadPct > 0 && traffic.overheadPct < 100, 'доля накладных в разумных пределах');
  assert.ok(FRAME_KINDS.includes('heartbeat') && FRAME_KINDS.includes('cancel') && FRAME_KINDS.includes('window'));

  // 3.4 Окно (backpressure): при переполнении кадр ждёт, а не теряется
  linkA.windowSize = 2;
  linkA.send({ chunk: 1 }, { id: 'c1' });
  linkA.send({ chunk: 2 }, { id: 'c2' });
  const blocked = linkA.send({ chunk: 3 }, { id: 'c3' });
  assert.equal(blocked.sent, false, 'третий кадр не ушёл в переполненное окно');
  assert.ok(blocked.reason.includes('окно'), 'причина названа честно');
  assert.equal(linkA.queue.length, 1, 'кадр ждёт в очереди, а не потерян');
  // Подтверждения рассасывают очередь
  sideA.pump(30); sideB.pump(30); sideA.pump(30);
  sideA.pump(30); sideB.pump(30); sideA.pump(30);
  assert.ok(delivered.some((d) => d.meta.id === 'c3'), 'отложенный кадр всё-таки доехал');
  linkA.windowSize = 8;

  // 3.5 Отмена: отправитель передумал — кадр снимается с полёта
  linkA.send({ huge: 'model' }, { id: 'to-cancel' });
  const cancelled = linkA.cancel('to-cancel');
  assert.equal(cancelled.cancelled, true, 'кадр отменён');
  assert.equal(linkA.cancel('нет-такого').cancelled, false, 'отмена несуществующего — честный отказ');

  // 3.6 Повтор по отказу получателя (nack) и сдача после лимита
  const retryLink = new BridgeLink({ id: 'r', transport: new CountingTransport(), maxRetries: 2 });
  retryLink.send({ x: 1 });
  const retried = retryLink.nack(0, 'битый кадр');
  assert.equal(retried.retried, true, 'после nack кадр отправлен снова');
  // maxRetries = 2: первая отправка + один повтор, дальше честная сдача
  const giveUp = retryLink.nack(0, 'опять битый');
  assert.equal(giveUp.gaveUp, true, 'после лимита повторов — честная сдача');
  assert.equal(giveUp.attempts, 2, 'сдались ровно на лимите');
  assert.ok(retryLink.stats().frames.error >= 1, 'получателю ушёл кадр ошибки');

  // 3.7 Heartbeat и обнаружение мёртвого канала по молчанию
  let fakeClock = 1000;
  const deadTransport = new CountingTransport();
  const deadA = new BridgeLink({
    id: 'dead', transport: deadTransport, clock: () => fakeClock,
    heartbeatSec: 0.5, timeoutSec: 2,
  });
  deadA.hello();
  // Вторая сторона отвечает: канал открыт и «слышал» её
  deadTransport.reply(0, JSON.stringify({ k: 'hello-ack', v: 1, from: 'peer', caps: [], t: fakeClock }));
  assert.equal(deadA.state, 'open');
  fakeClock = 1600;
  assert.equal(deadA.tick(0.6).heartbeats, 1, 'heartbeat ушёл по расписанию');
  // Теперь собеседник молчит дольше таймаута
  fakeClock = 9000;
  assert.equal(deadA.tick(0).dead, true, 'молчание дольше таймаута — канал мёртв');
  assert.equal(deadA.state, 'dead');
  assert.ok(deadA.log(5).some((e) => e.kind === 'timeout'), 'смерть канала записана в журнал');

  // 3.8 Просроченный кадр не доставляется, вместо него уходит отмена
  const expiryTransport = new CountingTransport();
  const expiryB = new BridgeLink({ id: 'exp', transport: expiryTransport, clock: () => 5000 });
  const expired = expiryB.receive(JSON.stringify({ k: 'data', seq: 1, t: 1000, deadlineSec: 1, payload: { x: 1 } }));
  assert.equal(expired.expired, true, 'просроченный кадр отброшен');
  assert.equal(expiryTransport.kindCounts().cancel, 1, 'отправителю ушла отмена');

  // 3.9 Дубли не отдаются дважды (надёжность при повторе)
  const dupTransport = new CountingTransport();
  const dupB = new BridgeLink({ id: 'dup', transport: dupTransport });
  let dupCount = 0;
  dupB.onPayload = () => { dupCount += 1; };
  const frameText = JSON.stringify({ k: 'data', seq: 7, t: 0, payload: { once: true } });
  dupB.receive(frameText);
  dupB.receive(frameText);
  assert.equal(dupCount, 1, 'повторный кадр не отдан второй раз');
  assert.equal(dupTransport.kindCounts().ack, 2, 'на дубль всё равно отвечаем подтверждением');

  // 3.10 Прощание закрывает канал
  assert.equal(linkA.close('работа окончена').state, 'closed');
  assert.ok(linkA.stats().frames.bye >= 1, 'был кадр прощания');

  // ── 3.11–3.15 Регрессии аудита: ошибки не должны выходить наружу ───────
  // 3.11 Круговая ссылка в payload: понятная ошибка RC-104, а не TypeError
  const cyclicLink = new BridgeLink({ id: 'cyc', transport: new CountingTransport() });
  const cyclic = { name: 'rat' };
  cyclic.self = cyclic;
  let cyclicErr = null;
  try {
    cyclicLink.send(cyclic);
  } catch (err) {
    cyclicErr = err;
  }
  assert.ok(cyclicErr instanceof RatCoreError, 'круговая ссылка даёт RatCoreError');
  assert.equal(cyclicErr.code, 'RC-104', 'код ошибки — RC-104');
  assert.ok(cyclicErr.hint.length > 10, 'у ошибки есть подсказка, что делать');
  assert.ok(cyclicLink.log(10).some((e) => e.kind === 'encode-failed'), 'сбой кодирования записан в журнал');

  // 3.12 Упавший транспорт: кадр не остаётся в полёте навсегда
  const brokenTransport = new CountingTransport();
  brokenTransport.send = () => { throw new Error('канал оборван'); };
  const brokenLink = new BridgeLink({ id: 'broken', transport: brokenTransport });
  brokenLink.state = 'open';   // канал уже установлен, падает именно транспорт
  const brokenSend = brokenLink.send({ model: 'rat.glb' }, { id: 'br-1' });
  assert.equal(brokenSend.sent, false, 'отправитель видит честный отказ');
  assert.ok(brokenSend.reason.includes('транспорт'), 'причина названа');
  assert.equal(brokenLink.inflight.size, 0, 'кадр не завис в полёте');
  assert.equal(brokenLink.state, 'degraded', 'канал помечен как деградировавший');
  assert.equal(brokenLink.stats().transportFailed, 'канал оборван', 'сбой виден в статистике');
  assert.ok(brokenLink.log(10).some((e) => e.kind === 'transport-error'), 'сбой транспорта записан');

  // 3.13 Предел очереди: переполнение — отказ dropped, а не рост без конца
  const floodTransport = new FakeSinkTransport();   // никого не подтверждает
  const flooded = new BridgeLink({ id: 'flood', transport: floodTransport, windowSize: 1, maxQueue: 5 });
  flooded.state = 'open';
  const floodResults = [];
  for (let i = 0; i < 20; i++) floodResults.push(flooded.send({ i }));
  const dropped = floodResults.filter((r) => r.dropped).length;
  assert.equal(flooded.queue.length, 5, 'очередь уперлась в предел');
  assert.ok(dropped >= 14, `лишние кадры отклонены (${dropped})`);
  assert.equal(flooded.stats().maxQueue, 5, 'предел виден в статистике');
  assert.ok(flooded.log(50).some((e) => e.kind === 'queue-full'), 'переполнение записано в журнал');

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

  // ── 4.1–4.4 Регрессии аудита помощника ────────────────────────────────
  // 4.1 advise(null) не роняет кадр
  const nullSafe = new FastAssistant({ advisor: () => 'Совет' });
  assert.equal(nullSafe.advise(null, { dt: 0.1 }).source, 'nothing', 'advise(null) — «нечего сказать», а не TypeError');
  assert.equal(nullSafe.advise(undefined, { dt: 0.1 }).source, 'nothing', 'advise(undefined) тоже безопасен');

  // 4.2 Потолок частоты не залипает: подсказка, погашенная троттлингом,
  // не должна отбрасывать кулдаун на все следующие
  let clock = 0;
  const throttled = new FastAssistant({ maxAdvicePerSec: 1, clock: () => clock });
  throttled.addRule({
    id: 'hint', situation: 'hint', when: () => true, text: () => 'Смотри налево.', cooldownSec: 0.5,
  });
  throttled.time = 0;
  const r1 = throttled.advise({}, { dt: 0.016 });
  const r2 = throttled.advise({}, { dt: 0.016 });
  clock += 1100;
  throttled.time = clock / 1000;
  const r3 = throttled.advise({}, { dt: 0.016 });
  assert.equal(r1.source, 'rules', 'первая подсказка проходит');
  assert.notEqual(r2.source, 'rules', 'вторая в ту же секунду погашена бюджетом');
  assert.equal(r3.source, 'rules', 'через секунду подсказки снова идут — кулдаун не залип');

  // 4.3 Кулдаун считается от момента ПОКАЗА, а не от попытки
  const cd = new FastAssistant({ maxAdvicePerSec: 10, clock: () => clock });
  cd.addRule({ id: 'slow', situation: 'slow', when: () => true, text: () => 'Погоди.', cooldownSec: 2 });
  cd.time = 0;
  clock = 0;
  assert.equal(cd.advise({}, { dt: 0.016 }).source, 'rules');
  clock = 600; cd.time = 0.6;
  assert.equal(cd.advise({}, { dt: 0.016 }).source, 'nothing', 'внутри кулдауна — молчим');
  clock = 2100; cd.time = 2.1;
  assert.equal(cd.advise({}, { dt: 0.016 }).source, 'rules', 'после кулдауна — снова говорим');

  // 4.4 Ноль в бюджете не отключает защиту от спама
  const zeroBudget = new FastAssistant({ maxAdvicePerSec: 0 });
  zeroBudget.addRule({ id: 'z', situation: 'z', when: () => true, text: () => 'Эй.', cooldownSec: 0 });
  assert.ok(zeroBudget.maxAdvicePerSec >= 1, 'maxAdvicePerSec поднят минимум до 1');
  assert.equal(zeroBudget.advise({}, { dt: 0.016 }).source, 'rules', 'подсказки продолжают работать');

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

  // addPath без init — понятная RC-104 с подсказкой, а не голый Error
  let addPathErr = null;
  try {
    new FallbackChain({ name: 'x' }).add({ id: 'пусто' });
  } catch (err) {
    addPathErr = err;
  }
  assert.ok(addPathErr instanceof RatCoreError, 'addPath кидает RatCoreError');
  assert.equal(addPathErr.code, 'RC-104');
  assert.ok(addPathErr.hint.includes('init'), 'подсказка говорит про init()');

  // Охраняемый вызов не роняет кадр
  const guarded = guardCall(() => { const err = new Error('мелкий меш'); err.code = 'RC-201'; throw err; });
  const result = guarded();
  assert.equal(result.ok, false);
  assert.equal(result.error.code, 'RC-201');

  // ── 5.5 Геометрия: нормали и UV — без них модель не рисуется правильно ──
  // У каждого примитива нормали единичные, а UV лежат в 0..1. Раньше UV были
  // нулевыми (текстура не ложилась), а нормали на швах сферы расходились.
  for (const kind of ['box', 'roof', 'cylinder', 'cone', 'torus', 'plane', 'sphere']) {
    const geom = buildPrimitiveGeometry({ kind, w: 2, h: 2, d: 2, radius: 1, segments: 16 });
    const { positions, normals, uvs, indices } = geom.buffers;
    assert.ok(uvs && uvs.length === (positions.length / 3) * 2, `${kind}: UV на каждую вершину`);
    for (let i = 0; i < normals.length; i += 3) {
      const len = Math.hypot(normals[i], normals[i + 1], normals[i + 2]);
      assert.ok(Number.isFinite(len) && Math.abs(len - 1) < 1e-3, `${kind}: нормаль единичная (${len})`);
    }
    for (const t of uvs) assert.ok(Number.isFinite(t) && t >= -1e-6 && t <= 1 + 1e-6, `${kind}: UV в 0..1`);
    for (const i of indices) assert.ok(i >= 0 && i < positions.length / 3, `${kind}: индексы в границах`);
  }
  // Плоскость — классический 0..1 по углам
  const planeUV = buildPrimitiveGeometry({ kind: 'plane', w: 1, d: 1 }).buffers.uvs;
  assert.deepEqual(Array.from(planeUV).map((v) => Number(v.toFixed(3))), [0, 0, 1, 0, 1, 1, 0, 1],
    'плоскость: UV ровно по углам 0..1');
  // Куб: рёбра остаются жёсткими — нормали строго по осям
  const cubeNormals = buildPrimitiveGeometry({ kind: 'box', w: 2, h: 2, d: 2 }).buffers.normals;
  let axisAligned = 0;
  for (let i = 0; i < cubeNormals.length; i += 3) {
    const n = [cubeNormals[i], cubeNormals[i + 1], cubeNormals[i + 2]];
    if (Math.max(...n.map(Math.abs)) > 1 - 1e-3 && n.filter((v) => Math.abs(v) > 1e-3).length === 1) axisAligned++;
  }
  assert.equal(axisAligned, cubeNormals.length / 3, 'у куба все нормали осевые — грани не зализаны');
  // Сфера: нормаль смотрит наружу от центра, шва не видно (склейка по позиции)
  const sphere = buildPrimitiveGeometry({ kind: 'sphere', radius: 1, segments: 16 });
  const sP = sphere.buffers.positions;
  const sN = sphere.buffers.normals;
  let outward = 0;
  for (let i = 0; i < sN.length; i += 3) {
    const dy = sP[i + 1] - 1;
    const len = Math.hypot(sP[i], dy, sP[i + 2]) || 1;
    if ((sN[i] * sP[i] + sN[i + 1] * dy + sN[i + 2] * sP[i + 2]) / len > 0.99) outward++;
  }
  assert.equal(outward, sN.length / 3, 'сфера: ВСЕ нормали смотрят наружу от центра');
  // Вырожденных треугольников быть не должно: на полюсах кольцо слипается
  // в точку, и квад давал 32 треугольника нулевой площади (их не видно,
  // но они жгут растеризатор и ломают нормали).
  let degenerate = 0;
  for (const kind of ['box', 'roof', 'cylinder', 'cone', 'torus', 'plane', 'sphere']) {
    const g = buildPrimitiveGeometry({ kind, w: 2, h: 2, d: 2, radius: 1, segments: 16 });
    const P = g.buffers.positions;
    const I = g.buffers.indices;
    for (let f = 0; f < I.length / 3; f++) {
      const a = I[f * 3] * 3;
      const b = I[f * 3 + 1] * 3;
      const c = I[f * 3 + 2] * 3;
      const ux = P[b] - P[a], uy = P[b + 1] - P[a + 1], uz = P[b + 2] - P[a + 2];
      const vx = P[c] - P[a], vy = P[c + 1] - P[a + 1], vz = P[c + 2] - P[a + 2];
      const nx = uy * vz - uz * vy, ny = uz * vx - ux * vz, nz = ux * vy - uy * vx;
      if (Math.hypot(nx, ny, nz) < 1e-9) degenerate++;
    }
  }
  assert.equal(degenerate, 0, 'ни одного треугольника нулевой площади');

  // Сборка из деталей: нормали и UV частей сохраняются, а не пересчитываются
  // по всей сборке — иначе у стоящих вплотную деталей «заливается» стык.
  const boxPart = buildPrimitiveGeometry({ kind: 'box', w: 2, h: 2, d: 2 });
  const ballPart = buildPrimitiveGeometry({ kind: 'sphere', radius: 0.5, segments: 16 });
  const assembled = combineGeometries([
    { buffers: boxPart.buffers },
    { buffers: ballPart.buffers, offset: [3, 0, 0] },
  ]);
  const aN = assembled.buffers.normals;
  let boxAxisAligned = 0;
  for (let i = 0; i < 24 * 3; i += 3) {
    const n = [aN[i], aN[i + 1], aN[i + 2]];
    if (Math.max(...n.map(Math.abs)) > 1 - 1e-3 && n.filter((v) => Math.abs(v) > 1e-3).length === 1) boxAxisAligned++;
  }
  assert.equal(boxAxisAligned, 24, 'в сборке рёбра куба остались жёсткими');
  assert.equal(assembled.buffers.uvs.length, (assembled.buffers.positions.length / 3) * 2, 'UV есть у каждой вершины сборки');
  assert.ok(assembled.bounds.maxX >= 3, 'смещение детали учтено в габаритах');

  // ── 6. Всё это доступно через публичный API движка ─────────────────────
  // pack:ai-team включает ветку bridge — у моста свой набор инструментов
  const engine = createEngine({ preset: 'survival', packs: ['pack:ai-team', 'pack:assist'], manifest });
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

  // Мост и помощник — через API
  const apiConnect = engine.tools.bridge.connect({ id: 'api-link', peer: 'other', capabilities: ['mesh'] });
  assert.equal(apiConnect.ok, true, 'мост открывается через API');
  const apiSend = engine.tools.bridge.send({ payload: { texture: 'stone.png' }, id: 'tex-1' });
  assert.equal(apiSend.ok, true);
  assert.equal(apiSend.data.sent, true);
  const apiStats = engine.tools.bridge.stats();
  assert.equal(apiStats.ok, true);
  assert.ok(apiStats.data.controlBytes > 0, 'через API видно служебный трафик отдельно');
  assert.ok(engine.tools.bridge.log({ n: 3 }).ok, 'журнал событий моста доступен');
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
    biped: { bones: biped.bones.size, armReach: Number((armSkinned.bounds.maxX - armSkinned.bounds.minX).toFixed(2)) },
    animation: { clips: anim.clipList().length, bendAtEnd: parts[3] },
    bridge: {
      state: linkB.state, delivered: delivered.length,
      overheadPct: traffic.overheadPct, controlBytes: traffic.controlBytes,
      queuedThenSent: delivered.some((d) => d.meta.id === 'c3'),
      cancelled: cancelled.cancelled, expiredCaught: expired.expired,
    },
    assistant: { micros: Number(micros.toFixed(1)), modelCalls, cachedAnswer: second.source },
    resilience: { fallback: started.id, restored: loaded.data.hp, skipped: loaded.skipped.length },
  });
}

main();
