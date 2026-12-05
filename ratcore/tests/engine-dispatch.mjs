// Мультитул: каталог, возможности, диспетчер. Запуск: node tests/engine-dispatch.mjs
import { createEngine } from '../ratcore.js';

let failed = 0;
const ok = (c, m) => { if (c) console.log('  ✓ ' + m); else { console.error('  ✗ ' + m); failed++; } };
const T = createEngine({ packs: ['pack:ai-team'] }).tools;

console.log('МУЛЬТИТУЛ — движки через один вход');

// --- каталог ---
const cat = T.engine.engines().data;
ok(Array.isArray(cat.engines) && cat.engines.length === 7, 'каталог: 7 движков');
const byId = Object.fromEntries(cat.engines.map((e) => [e.id, e]));
ok(byId.ratcore.status === 'live' && byId['route-engine'].status === 'module' && byId.godot4.status === 'live' && byId.threejs.status === 'live' && byId.canvas2d.status === 'live' && byId.federation.status === 'live', 'статусы честные: ratcore + 4 адаптера live, route-engine module');
ok(cat.engines.filter((e) => e.status === 'live').length === 5 && cat.engines.filter((e) => e.status === 'spec').length === 0, 'пять live-движков, спек-движков нет');
for (const e of cat.engines) {
  ok(e.id && e.title && e.status && e.transport && e.ops && e.notes, `движок ${e.id}: полная запись каталога`);
}

// --- возможности ---
const caps = T.engine.capabilities({ engine: 'ratcore' }).data;
ok(caps.live === true && caps.toolCount > 100 && caps.branches.build && caps.branches.build.includes('primitive'), `capabilities(ratcore): ${caps.toolCount} инструментов, build.primitive на месте`);
const capsGodot = T.engine.capabilities({ engine: 'godot4' }).data;
ok(capsGodot.status === 'live' && Array.isArray(capsGodot.ops) && capsGodot.ops.includes('exportGltf'), 'capabilities(godot4): live + ops адаптера');
const capsThree = T.engine.capabilities({ engine: 'threejs' }).data;
ok(capsThree.status === 'live' && capsThree.ops.includes('importObj'), 'capabilities(threejs): live + ops адаптера');
const capsFed = T.engine.capabilities({ engine: 'federation' }).data;
ok(capsFed.status === 'live' && capsFed.ops.includes('stateHash') && capsFed.ops.includes('verifyPeer'), 'capabilities(federation): live + stateHash/verifyPeer');

// --- вызов: строим меш через диспетчер ---
const built = T.engine.call({ engine: 'ratcore', op: 'build.primitive', args: { kind: 'box', w: 1, h: 1, d: 1 } });
ok(built.ok === true && built.data && built.data.__kind === 'RatCoreMeshHandle', 'engine.call(build.primitive): меш построен через диспетчер, data = хэндл как при прямом вызове');

// --- ошибки честные ---
const rc713 = T.engine.call({ engine: 'unreal', op: 'build.primitive', args: {} });
ok(rc713.ok === false && rc713.error.code === 'RC-713', 'неизвестный движок → RC-713');
const rc710 = T.engine.call({ engine: 'route-engine', op: 'snapshotFromRatCoreExport', args: {} });
ok(rc710.ok === false && rc710.error.code === 'RC-710', 'module-движок → RC-710, а не фейковый успех');
const rc714 = T.engine.call({ engine: 'ratcore', op: 'engine.call', args: {} });
ok(rc714.ok === false && rc714.error.code === 'RC-714', 'рекурсия engine.* → RC-714');
const rc715 = T.engine.call({ engine: 'ratcore', op: 'build.no-such-tool', args: {} });
ok(rc715.ok === false && (rc715.error.code === 'RC-715' || rc715.error.code === 'RC-104'), 'несуществующий op → честный отказ');
const rc712 = T.engine.call({ op: 'build.primitive' });
ok(rc712.ok === false && rc712.error.code === 'RC-712', 'без engine → RC-712');
const badShape = T.engine.call({ engine: 'ratcore', op: 'primitive', args: {} });
ok(badShape.ok === false && badShape.error.code === 'RC-715', 'op без точки → RC-715');

// --- бухгалтерия честная: шаг журнала под именем реального инструмента ---
{
  const T2 = createEngine({ packs: ['pack:ai-team'] }).tools;
  const id = T2.work.start({ goal: 'коробка через мультитул' }).data.id;
  T2.engine.call({ engine: 'ratcore', op: 'build.primitive', args: { kind: 'box', w: 1, h: 1, d: 1 } }, { workId: id });
  const j = T2.work.journal({ id }).data;
  const callStep = j.steps.find((s) => s.tool === 'engine.call');
  const primStep = j.steps.find((s) => s.tool === 'build.primitive');
  ok(Boolean(primStep), 'в журнале «build.primitive»');
  ok(primStep && primStep.verified === true, 'build.primitive — честный рабочий шаг (verified=true)');
  // мета-обёртка обязана быть помечена как мета и не накручивать работу:
  ok(!callStep || callStep.verified === false, 'engine.call помечен мета (verified=false), работа засчитана реальному инструменту');
}

if (failed) { console.error(`\n✗ Провалено проверок: ${failed}`); process.exit(1); }
console.log('\n✓ Мультитул работает честно');
