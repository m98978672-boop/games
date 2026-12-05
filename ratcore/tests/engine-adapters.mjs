// Мультитул: нативные адаптеры движков (OBJ / glTF / canvas2d / federation).
// Запуск: node tests/engine-adapters.mjs
import { createEngine } from '../ratcore.js';
import assert from 'node:assert/strict';

let failed = 0;
const ok = (cond, msg) => { if (cond) console.log('  ✓ ' + msg); else { console.error('  ✗ ' + msg); failed++; } };
const codeOf = (out) => (out && out.ok === false && out.error ? out.error.code : null);
const heights = [0, 1, 2, 3, 4, 5, 6, 9, 0, 2, 4, 6, 8, 1, 3, 5, 7, 9, 2, 4, 6, 8, 3, 7];
const mk = () => createEngine({
  packs: ['pack:ai-team'],
  seed: 1337,
  heightField: { width: 6, height: 4, cellSize: 2, originX: -6, originY: -4, data: heights },
}).tools;
const T = mk();

console.log('АДАПТЕРЫ — RatCore говорит на форматах других движков');

// --- общий меш для 3D-экспортов ---
const built = T.build.primitive({ kind: 'bevelBox', w: 1.7, h: 0.65, d: 3.35, bevel: 0.14 });
const mesh = built.ok ? built.data : built;
ok(Boolean(mesh), 'меш для экспорта построен');

// --- OBJ: экспорт → импорт обратно ---
const objOut = T.engine.call({ engine: 'threejs', op: 'exportObj', args: { mesh, name: 'adapter-probe' } });
ok(objOut.ok === true, 'threejs.exportObj: OBJ сгенерирован');
ok(typeof objOut.data.text === 'string' && objOut.data.text.includes('v ') && objOut.data.text.includes('f '), 'OBJ содержит вершины и грани');
ok(objOut.data.triCount > 0 && objOut.data.vertexCount > 0, 'OBJ: triCount/vertexCount проставлены');
const objIn = T.engine.call({ engine: 'threejs', op: 'importObj', args: { text: objOut.data.text, name: 'adapter-probe-back' } });
ok(objIn.ok === true, 'threejs.importObj: OBJ принят движком');
const objInspect = objIn.ok && T.build.inspect({ mesh: objIn.data.mesh }).data;
ok(objInspect && objInspect.defects.open === 0 && objInspect.defects.nonManifold === 0 && objInspect.defects.degen === 0 && objInspect.defects.watertight === true, 'OBJ round-trip: меш замкнут, 0 дефектов');
ok(objInspect && objInspect.defects.tris === objOut.data.triCount, 'OBJ round-trip: треугольников столько же');

// --- glTF: экспорт → импорт обратно (godot4 и threejs — общая геометрия) ---
const gltfOut = T.engine.call({ engine: 'godot4', op: 'exportGltf', args: { mesh, name: 'adapter-probe' } });
ok(gltfOut.ok === true && gltfOut.data.bytes > 0, 'godot4.exportGltf: .gltf (JSON) сгенерирован');
ok(gltfOut.data.text.includes('"version":"2.0"') && gltfOut.data.text.includes('"POSITION"'), 'glTF: asset 2.0 + аксессор POSITION');
ok(gltfOut.data.triCount === objOut.data.triCount, 'glTF: треугольников столько же, сколько в OBJ');
const gltfIn = T.engine.call({ engine: 'threejs', op: 'importGltf', args: { gltf: gltfOut.data.text, name: 'adapter-probe-gltf' } });
ok(gltfIn.ok === true, 'threejs.importGltf: .gltf принят движком');
const gltfInspect = gltfIn.ok && T.build.inspect({ mesh: gltfIn.data.mesh }).data;
ok(gltfInspect && gltfInspect.defects.open === 0 && gltfInspect.defects.nonManifold === 0 && gltfInspect.defects.watertight === true, 'glTF round-trip: меш замкнут, 0 дефектов');
ok(gltfInspect && gltfInspect.defects.tris === gltfOut.data.triCount, 'glTF round-trip: треугольников столько же');
// цепочка OBJ → glTF (два разных движка одного и того же моста)
const objToGltf = T.engine.call({ engine: 'threejs', op: 'importObj', args: { text: objOut.data.text } });
const gltf2 = objToGltf.ok && T.engine.call({ engine: 'godot4', op: 'exportGltf', args: { mesh: objToGltf.data.mesh, name: 'obj-to-gltf' } });
const back2 = gltf2 && gltf2.ok && T.engine.call({ engine: 'godot4', op: 'importGltf', args: { gltf: gltf2.data.text, name: 'obj-to-gltf-back' } });
ok(Boolean(back2 && back2.ok), 'OBJ → glTF → RatCore: цепочка через два адаптера сошлась');

// --- glTF: честные отказы на мусоре ---
ok(codeOf(T.engine.call({ engine: 'threejs', op: 'importGltf', args: { gltf: '{"hello":1}' } })) === 'RC-103', 'importGltf: не-glTF отказ (RC-103), а не меш-мусор');
ok(codeOf(T.engine.call({ engine: 'threejs', op: 'importObj', args: { text: 'definitely not an obj' } })) === 'RC-103', 'importObj: не-OBJ отказ (RC-103), а не меш-мусор');
ok(codeOf(T.engine.call({ engine: 'threejs', op: 'exportGltf', args: {} })) === 'RC-712', 'exportGltf без mesh: RC-712');

// --- canvas2d: растр карты + worldToScreen ---
// Движок заполняет heightField единицей; реальную гипсометрию собирает build.mapGenerate — прогоняем её.
const flatMap = T.engine.call({ engine: 'canvas2d', op: 'exportMap', args: {} });
ok(flatMap.ok === true && flatMap.data.width === 6 && flatMap.data.height === 4, 'exportMap: растр 6×4');
const flatRgba = Buffer.from(flatMap.data.rgbaBase64, 'base64');
ok(flatRgba.length === 6 * 4 * 4, 'exportMap: RGBA ровно width·height·4 байта');
T.build.mapGenerate({ seed: 42, width: 8, height: 6, cellSize: 3, settlements: 2 });
const mapOut = T.engine.call({ engine: 'canvas2d', op: 'exportMap', args: {} });
ok(mapOut.ok === true, 'exportMap: генерация после mapGenerate отдаёт растр');
const rgba = Buffer.from(mapOut.data.rgbaBase64, 'base64');
const uniqueColors = new Set();
for (let i = 0; i < rgba.length; i += 4) uniqueColors.add(`${rgba[i]},${rgba[i + 1]},${rgba[i + 2]}`);
ok(uniqueColors.size >= 4, `exportMap: гипсометрия раскрасила ${uniqueColors.size} цветов (не одна заливка)`);
ok(mapOut.data.minHeight < mapOut.data.maxHeight, 'exportMap: min < max по высотам мира');
const cx = mapOut.data.originX + mapOut.data.cellSize * 1.5, cy = mapOut.data.originY + mapOut.data.cellSize * 1.5;
const ws = T.engine.call({ engine: 'canvas2d', op: 'worldToScreen', args: { x: cx, y: cy } });
ok(ws.ok === true && ws.data.px === 1.5 && ws.data.py === mapOut.data.height - 2.5 && ws.data.inside === true, 'worldToScreen: px/py и «внутри карты»');
const wOut = T.engine.call({ engine: 'canvas2d', op: 'worldToScreen', args: { x: mapOut.data.originX + 9999, y: mapOut.data.originY } });
ok(wOut.ok === true && wOut.data.inside === false, 'worldToScreen: точка вне карты честно «снаружи»');
const dl = T.engine.call({ engine: 'canvas2d', op: 'exportDrawList', args: {} });
ok(dl.ok === true && dl.data && dl.data.format === 'canvas-2d', 'exportDrawList: список команд для 2D-игры');

// --- federation: два экземпляра RatCore, lockstep по stateHash ---
const A = mk(), B = mk();
const meshA = A.build.primitive({ kind: 'box', w: 1, h: 1, d: 1 }).data;
const meshB = B.build.primitive({ kind: 'box', w: 1, h: 1, d: 1 }).data;
A.build.placeEntity({ id: 'house', mesh: meshA, x: 1, y: 1, h: 2 });
B.build.placeEntity({ id: 'house', mesh: meshB, x: 1, y: 1, h: 2 });
const hashA = A.engine.call({ engine: 'federation', op: 'stateHash', args: {} });
const hashB = B.engine.call({ engine: 'federation', op: 'stateHash', args: {} });
ok(hashA.data.stateHash === hashB.data.stateHash, 'federation: одинаковые миры — одинаковые stateHash');
const meshA2 = A.build.primitive({ kind: 'box', w: 1, h: 1, d: 1 }).data;
A.build.placeEntity({ id: 'house-2', mesh: meshA2, x: 3, y: 0, h: 1 });
const hashA2 = A.engine.call({ engine: 'federation', op: 'stateHash', args: {} });
ok(hashA2.data.stateHash !== hashB.data.stateHash, 'federation: рассинхрон детектируется хэшем');
const inSync = A.engine.call({ engine: 'federation', op: 'syncTick', args: { peerStateHash: hashB.data.stateHash } });
ok(inSync.ok === true && inSync.data.inSync === false, 'federation.syncTick: inSync=false при чужом мире');
const vp = A.engine.call({ engine: 'federation', op: 'verifyPeer', args: { peerTick: hashA2.data.tick, peerStateHash: hashB.data.stateHash } });
ok(vp.ok === false && vp.error.code === 'RC-604', 'federation.verifyPeer: рассинхрон → RC-604, а не «вроде сошлось»');
const vpSame = B.engine.call({ engine: 'federation', op: 'verifyPeer', args: { peerTick: hashB.data.tick, peerStateHash: hashB.data.stateHash } });
ok(vpSame.ok === true && vpSame.data.inSync === true, 'federation.verifyPeer: честный мир проходит');
const pi = A.engine.call({ engine: 'federation', op: 'peerInfo', args: {} });
ok(pi.ok === true && pi.data.protocol === 'ratcore-bridge/1' && pi.data.entities === 2, 'federation.peerInfo: протокол и счётчик сущностей');

// --- неизвестный op у адаптерного движка ---
const bad = T.engine.call({ engine: 'threejs', op: 'exportTexture', args: {} });
ok(bad.ok === false && bad.error.code === 'RC-715', 'threejs: чужой op → RC-715 с подсказкой списка');

console.log('');
if (failed) { console.error(`✗ Адаптеры: провалено ${failed} проверок`); process.exit(1); }
console.log('✓ Движки бывают трёх видов, и нашего — пять live: ratcore + три 3D-адаптера + canvas2d-растр + federation');
