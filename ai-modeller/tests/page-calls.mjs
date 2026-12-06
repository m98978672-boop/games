// Тест: ровно те вызовы, которые делает ai-modeller/index.html (ai-modeller/app.js).
//
// Зачем: страница работает на живом движке без браузера (CI-окружению нечем
// нажать «Скачать»). Поэтому проверяем цепочку целиком на настоящем
// ratcore/ratcore.bundle.js-эквиваленте — та же createEngine, те же упаковки
// и тот же порядок вызовов, что в браузере:
//
//   «по тексту»:  build.auto({ name })          → запечатанный меш
//                 build.snapshot({ mesh, views: ['front','iso','top'], size: 384 })
//                 engine.call(threejs, exportGltf | exportObj)
//
//   «по фото»:    build.photo({ images: [{ image: dataURL PNG, view }], resolution })
//                 build.snapshot(…)              → PNG data-URL
//                 engine.call(threejs, exportGltf)
//
// Снимок обязан быть PNG 8-бит (его режем в браузере канвасом по 384px), glTF —
// валидный glTF 2.0 c embedded data-URI, OBJ — текстом с гранями.
//
//   Запуск: node ai-modeller/tests/page-calls.mjs

import { createEngine } from '../../ratcore/ratcore.js';
import { encodePngRaw } from '../../ratcore/tests/test-images.mjs';

let passed = 0;
let failed = 0;
function check(name, condition, detail = '') {
  if (condition) { passed++; console.log('  ✓', name); }
  else { failed++; console.log(`  ✗ ${name}${detail ? ' — ' + detail : ''}`); }
}

const engine = createEngine({ packs: ['pack:ai-team'], seed: 2026 });
const T = engine.tools;

// ---------- маленький PNG «силуэт» для фото-пути ----------
function makeScenePng(project) {
  const W = 64, H = 64;
  const pixels = new Uint32Array(W * H).fill(0xffffffff);
  for (let y = 0; y < H; y++) {
    for (let x = 0; x < W; x++) {
      const u = (x + 0.5) / W - 0.5;
      const v = 1 - (y + 0.5) / H;
      const w = (x + 0.5) / W - 0.5;
      let inside;
      if (project === 'top') {
        inside = (u / 0.22) ** 2 + (w / 0.18) ** 2 <= 1 || (u / 0.13) ** 2 + (w / 0.13) ** 2 <= 1;
      } else {
        const body = (u / 0.22) ** 2 + ((v - 0.3) / 0.3) ** 2 <= 1;
        const head = (u / 0.13) ** 2 + ((v - 0.72) / 0.13) ** 2 <= 1;
        inside = body || head;
      }
      if (inside) pixels[y * W + x] = 0xff5060a0;
    }
  }
  const rgb = new Uint8Array(W * H * 3);
  for (let i = 0; i < pixels.length; i++) {
    const p = pixels[i];
    rgb[i * 3] = p & 255; rgb[i * 3 + 1] = (p >> 8) & 255; rgb[i * 3 + 2] = (p >> 16) & 255;
  }
  const png = encodePngRaw(W, H, rgb);
  return `data:image/png;base64,${Buffer.from(png).toString('base64')}`;
}

console.log('\n1. По тексту: «стул»');
const auto = T.build.auto({ name: 'стул' });
check('build.auto ответил', auto && auto.ok, auto && auto.error ? `${auto.error.code}: ${auto.error.message}` : '');
const tris = auto.data && auto.data.triCount;
check('меш не пустой', Number.isFinite(tris) && tris > 50, String(tris));
check('хэндл несёт triCount/vertexCount', Number.isFinite(auto.data.vertexCount) && Number.isFinite(auto.data.triCount));
check('origin.auto сказал, откуда форма', auto.data.origin && auto.data.origin.auto === true && typeof auto.data.origin.source === 'string',
  JSON.stringify(auto.data.origin));
check('авто-проверка дефектов пришла в конверте', auto.defects && typeof auto.defects.open === 'number',
  JSON.stringify(auto.defects));

console.log('\n2. Снимок: три вида в одном PNG (страница режет его по 384px)');
const snap = T.build.snapshot({ mesh: auto.data, views: ['front', 'iso', 'top'], size: 384 });
check('snapshot ответил', snap && snap.ok && snap.data, snap && snap.error ? `${snap.error.code}: ${snap.error.message}` : '');
check('формат png и три вида', snap.data && snap.data.format === 'png' && snap.data.views.length === 3, JSON.stringify(snap.data && snap.data.views));
check('размер кадра = size × видов', snap.data && snap.data.width === 384 * 3 && snap.data.height === 384, snap.data && `${snap.data.width}x${snap.data.height}`);
if (snap.data && snap.data.dataUrl) {
  check('dataUrl — png base64', /^data:image\/png;base64,[A-Za-z0-9+/=]+/.test(snap.data.dataUrl), '');
  const pngBytes = Buffer.from(snap.data.dataUrl.split(',')[1], 'base64');
  check('это валидный PNG с сигнатурой', pngBytes.length > 100 && pngBytes[0] === 0x89 && pngBytes[1] === 0x50, `${pngBytes.length} байт`);
} else {
  check('dataUrl пришёл', false, 'нет dataUrl');
}

console.log('\n3. Выгрузка: engine.call threejs → exportGltf / exportObj (как кнопки на странице)');
const gltfRes = T.engine.call({ engine: 'threejs', op: 'exportGltf', args: { mesh: auto.data, name: 'stul' } });
check('exportGltf ответил', gltfRes && gltfRes.ok, gltfRes && gltfRes.error ? `${gltfRes.error.code}: ${gltfRes.error.message}` : '');
if (gltfRes && gltfRes.ok) {
  const out = gltfRes.data || {};
  let parsed = null;
  try { parsed = JSON.parse(out.text); } catch { /* оставляем null */ }
  check('это glTF 2.0 JSON', parsed && parsed.asset && parsed.asset.version === '2.0', String(parsed && parsed.asset));
  check('буфер embedded data-URI', parsed && parsed.buffers && /^data:application\/octet-stream;base64,/.test(parsed.buffers[0].uri), '');
  check('один меш, POSITION есть', parsed && parsed.meshes && parsed.meshes[0].primitives[0].attributes.POSITION !== undefined, '');
  check('имя ASCII-безопасное', out.name === 'stul' && /^[\w.-]+$/.test(out.name), String(out.name));
}
const objRes = T.engine.call({ engine: 'threejs', op: 'exportObj', args: { mesh: auto.data, name: 'stul' } });
check('exportObj ответил', objRes && objRes.ok, objRes && objRes.error ? `${objRes.error.code}: ${objRes.error.message}` : '');
if (objRes && objRes.ok) {
  const text = (objRes.data && objRes.data.text) || '';
  check('OBJ с вершинами и гранями', /^v /m.test(text) && /^f /m.test(text), `строк ${text.split('\n').length}`);
}

console.log('\n4. По фото: три ракурса PNG data-URL');
const photo = T.build.photo({
  images: [
    { image: makeScenePng('front'), view: 'front' },
    { image: makeScenePng('side'), view: 'side' },
    { image: makeScenePng('top'), view: 'top' },
  ],
  resolution: 32,
});
check('build.photo ответил', photo && photo.ok, photo && photo.error ? `${photo.error.code}: ${photo.error.message}` : '');
check('оболочка закрыта, неманифолдных рёбер нет', photo && photo.defects && photo.defects.watertight === true,
  photo && photo.defects ? JSON.stringify(photo.defects) : 'нет defects');
const photoMesh = photo && photo.ok && (photo.data.mesh || photo.data);
check('меш из фото собран', !!photoMesh && Number.isFinite(photoMesh.triCount) && photoMesh.triCount > 100,
  photoMesh && String(photoMesh.triCount));

console.log('\n5. Снимок меша из фото (то же, что увидит страница)');
if (photoMesh) {
  const snap2 = T.build.snapshot({ mesh: photoMesh, views: ['front', 'iso', 'top'], size: 384 });
  check('snapshot фото-модели ответил', snap2 && snap2.ok && snap2.data && snap2.data.dataUrl,
    snap2 && snap2.error ? `${snap2.error.code}: ${snap2.error.message}` : '');
} else {
  check('snapshot фото-модели ответил', false, 'нет меша');
}

console.log(`\n════ ИИ-МОДЕЛЕР: ${passed} прошло, ${failed} упало ════`);
process.exit(failed ? 1 : 0);
