// Тест: модель по фотографиям + честный протокол работы ИИ.
//
// Что здесь важно и почему проверяется именно так:
//
// 1. ДЕКОДЕР КАРТИНОК. Движок обязан работать без внешних зависимостей,
//    поэтому PNG и JPEG разбираются своим кодом. Проверка не «функция
//    вернула объект», а «пиксель в левом верхнем углу того цвета, который
//    мы туда положили» — иначе декодер может выдавать серый шум и быть
//    формально живым.
//
// 2. МОДЕЛЬ ПО ФОТО. Картинки трёх ракурсов простой фигуры должны дать
//    ЗАКРЫТУЮ модель с осмысленной формой: объём больше нуля, силуэт
//    повторяет исходный, дефектов нет. Это тот путь, о котором просили:
//    «генерируют несколько фото, подставляют их и делают модельку».
//
// 3. ЧЕСТНАЯ РАБОТА. Главная проверка: движок должен П14 отказывать в слове
//    «готово», если работа не доведена — нет снимка, нет проверки, модель с
//    дырами, ошибка не разобрана. И наоборот: настоящая работа (черновик →
//    проверка → правка → снимок) проходит без замечаний.

import { createEngine } from '../ratcore.js';
import { base64ToBytes, decodeImage, encodePngRaw } from './test-images.mjs';

let passed = 0;
let failed = 0;

function check(name, condition, detail = '') {
  if (condition) {
    passed++;
    console.log(`  ✓ ${name}`);
  } else {
    failed++;
    console.log(`  ✗ ${name}${detail ? ` — ${detail}` : ''}`);
  }
}

const engine = createEngine({ packs: ['pack:ai-team'] });
const T = engine.tools;

// ── Картинки для теста: силуэт человечка с трёх сторон ──
function drawScenes() {
  const W = 96, H = 96;
  const make = (project) => {
    const pixels = new Uint32Array(W * H).fill(0xffffffff);
    for (let y = 0; y < H; y++) {
      for (let x = 0; x < W; x++) {
        // Мир: X −0.5..0.5, Y 0..1, Z −0.5..0.5
        const u = (x + 0.5) / W - 0.5;
        const v = 1 - (y + 0.5) / H;
        const w = (x + 0.5) / W - 0.5;
        let inside = false;
        if (project === 'front' || project === 'side') {
          const depth = project === 'front' ? u : w;
          // Туловище — эллипс, голова — круг сверху.
          const body = (u / 0.22) ** 2 + ((v - 0.3) / 0.3) ** 2 <= 1;
          const head = (u / 0.13) ** 2 + ((v - 0.72) / 0.13) ** 2 <= 1;
          inside = body || head;
          void depth;
        } else {
          const body = (u / 0.22) ** 2 + (w / 0.18) ** 2 <= 1;
          const head = (u / 0.13) ** 2 + (w / 0.13) ** 2 <= 1;
          inside = body || head;
        }
        if (inside) pixels[y * W + x] = 0xff5060a0;
      }
    }
    return { width: W, height: H, pixels };
  };
  return { front: make('front'), side: make('side'), top: make('top') };
}

const scenes = drawScenes();
const toBase64 = (img) => {
  const rgb = new Uint8Array(img.width * img.height * 3);
  for (let i = 0; i < img.pixels.length; i++) {
    const p = img.pixels[i];
    rgb[i * 3] = p & 255;
    rgb[i * 3 + 1] = (p >> 8) & 255;
    rgb[i * 3 + 2] = (p >> 16) & 255;
  }
  return bytesToBase64(encodePngRaw(img.width, img.height, rgb));
};

function bytesToBase64(bytes) {
  let out = '';
  for (let i = 0; i < bytes.length; i += 3) {
    const a = bytes[i], b = bytes[i + 1] ?? 0, c = bytes[i + 2] ?? 0;
    const n = (a << 16) | (b << 8) | c;
    out += 'ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz0123456789+/'[(n >> 18) & 63];
    out += 'ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz0123456789+/'[(n >> 12) & 63];
    out += i + 1 < bytes.length ? 'ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz0123456789+/'[(n >> 6) & 63] : '=';
    out += i + 2 < bytes.length ? 'ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz0123456789+/'[n & 63] : '=';
  }
  return out;
}

console.log('1. Декодер картинок: свой, без зависимостей');
{
  const png = encodePngRaw(4, 2, new Uint8Array([
    255, 0, 0, 0, 255, 0, 0, 0, 255, 255, 255, 255,
    10, 20, 30, 40, 50, 60, 70, 80, 90, 100, 110, 120,
  ]));
  const img = decodeImage(png);
  check('PNG прочитан: размеры верные', img.width === 4 && img.height === 2, `${img.width}x${img.height}`);
  const first = img.pixels[0];
  check('первый пиксель красный', (first & 255) === 255 && ((first >> 8) & 255) === 0 && ((first >> 16) & 255) === 0,
    `получено ${first & 255},${(first >> 8) & 255},${(first >> 16) & 255}`);
  // В движке пиксель упакован как 0xAABBGGRR, поэтому r — младший байт.
  const last = img.pixels[7];
  check('последний пиксель совпал после упаковки/распаковки',
    (last & 255) === 100 && ((last >> 8) & 255) === 110 && ((last >> 16) & 255) === 120,
    `${last & 255},${(last >> 8) & 255},${(last >> 16) & 255}`);

  const b64 = toBase64({ width: 2, height: 2, pixels: new Uint32Array([0xffff0000, 0xff00ff00, 0xff0000ff, 0xffffffff]) });
  const round = decodeImage(base64ToBytes(`data:image/png;base64,${b64}`));
  check('data-URL с base64 разобран', round.width === 2 && round.height === 2);

  let bad = null;
  try { decodeImage(new Uint8Array([1, 2, 3, 4, 5, 6, 7, 8])); } catch (err) { bad = err; }
  check('не картинка → понятная ошибка', Boolean(bad) && /не распознан/.test(bad.message), bad ? bad.message : 'исключения не было');
}

console.log('\n2. Картинка как вход: размеры, фон, границы объекта');
{
  const base = toBase64(scenes.front);
  const info = T.build.imageInspect({ image: base });
  check('imageInspect отработал', info.ok, info.ok ? '' : `${info.error.code}: ${info.error.message}`);
  check('размер картинки назван', info.ok && info.data.width === 96 && info.data.height === 96);
  check('фон найден белым', info.ok && info.data.background === '#f8f8f8', info.ok ? info.data.background : '');
  check('объект занимает разумную долю', info.ok && info.data.coverage > 0.05 && info.data.coverage < 0.6,
    info.ok ? String(info.data.coverage) : '');
  check('границы объекта посчитаны', info.ok && info.data.subject && info.data.subject.pixelWidth > 10);
}

console.log('\n3. Модель по трём фото: закрытая оболочка');
{
  const photo = T.build.photo({
    images: [
      { image: toBase64(scenes.front), view: 'front' },
      { image: toBase64(scenes.side), view: 'side' },
      { image: toBase64(scenes.top), view: 'top' },
    ],
    resolution: 32,
  });
  check('build.photo отработал', photo.ok, photo.ok ? '' : `${photo.error.code}: ${photo.error.message}`);
  if (photo.ok) {
    check('модель не пустая', photo.data.triCount > 200, `${photo.data.triCount} граней`);
    check('оболочка закрыта', photo.data.checks.open === 0 && photo.data.checks.nonManifold === 0,
      JSON.stringify(photo.data.checks));
    check('объём положительный', photo.data.report.volume > 0.01, String(photo.data.report.volume));
    const probe = T.build.probe({ mesh: photo.data.mesh });
    check('probe видит один кусок', probe.ok && probe.data.islands === 1, probe.ok ? String(probe.data.islands) : '');
    const shape = T.build.describe({ mesh: photo.data.mesh });
    check('describe объяснил форму словами', shape.ok && shape.data.summary.length > 20, shape.ok ? shape.data.summary : '');
    check('ширина и высота осмысленные', shape.ok && shape.data.proportions.height > 0.5 && shape.data.proportions.width > 0.2,
      shape.ok ? JSON.stringify(shape.data.proportions) : '');
    check('авто-дефекты пришли вместе с ответом', photo.defects && photo.defects.watertight === true, JSON.stringify(photo.defects));
  }
}

console.log('\n4. По одному фото — тоже модель, но плоская');
{
  const one = T.build.photo({ images: [{ image: toBase64(scenes.front), view: 'front' }], resolution: 24 });
  check('одно фото даёт модель', one.ok, one.ok ? '' : one.error.code);
  if (one.ok) {
    const shape = T.build.describe({ mesh: one.data.mesh });
    check('по одному фото глубина — вся область (барельеф)', shape.data.proportions.depth > 0.5,
      JSON.stringify(shape.data.proportions));
  }
}

console.log('\n5. Ошибки фото-пути объясняют, что делать');
{
  const none = T.build.photo({});
  check('без картинок → RC-309', !none.ok && none.error.code === 'RC-309', none.ok ? 'прошло' : none.error.code);
  const badView = T.build.photo({ images: [{ image: toBase64(scenes.front), view: 'сзади-наискосок' }] });
  check('неизвестный ракурс → RC-309 с перечнем', !badView.ok && badView.error.code === 'RC-309'
    && /front/.test(badView.error.autoFixHint || badView.error.message), badView.ok ? 'прошло' : badView.error.message);
  const blank = new Uint32Array(16 * 16).fill(0xffffffff);
  const empty = T.build.photo({ images: [{ image: toBase64({ width: 16, height: 16, pixels: blank }), view: 'front' }] });
  check('пустая картинка → отказ, а не пустая модель', !empty.ok && empty.error.code === 'RC-103',
    empty.ok ? 'прошло' : empty.error.code);
}

console.log('\n6. Развёртка, покраска, описание');
{
  const box = T.build.primitive({ kind: 'box', w: 0.6, h: 0.6, d: 0.6 });
  const sphere = T.build.primitive({ kind: 'sphere', radius: 0.4, segments: 16 });
  const uv = T.build.unwrap({ mesh: sphere.data, mode: 'cylindrical' });
  check('unwrap отработал', uv.ok, uv.ok ? '' : uv.error.code);
  check('у сферы развёртка без потерь', uv.ok && uv.data.report.degenerate === 0, uv.ok ? String(uv.data.report.degenerate) : '');
  const cubeUv = T.build.unwrap({ mesh: box.data, mode: 'cylindrical' });
  check('схлопнутые торцы посчитаны и объяснены', cubeUv.ok && cubeUv.data.report.degenerate > 0 && /крышк/.test(cubeUv.data.report.note || ''),
    cubeUv.ok ? cubeUv.data.report.note : '');
  const paint = T.build.paint({ mesh: box.data, mode: 'gradient', color: '#204080', color2: '#e0c060', size: 48 });
  check('paint вернул текстуру', paint.ok && paint.data.width === 48, paint.ok ? '' : paint.error.code);
  const desc = T.build.describe({ mesh: box.data });
  check('describe назвал плотность', desc.ok && desc.data.fill > 0.9, desc.ok ? String(desc.data.fill) : '');
  check('describe отметил закрытую оболочку', desc.ok && desc.data.numbers.watertight === true);
}

console.log('\n7. Авто-дефекты у каждого build.*');
{
  const box = T.build.primitive({ kind: 'box', w: 1, h: 1, d: 1 });
  check('primitive отдал defects', box.defects && box.defects.watertight === true, JSON.stringify(box.defects));
  const flat = T.build.fromJSON({ json: { vertices: [[0, 0, 0], [1, 0, 0], [0, 1, 0]], faces: [[0, 1, 2]] } });
  check('плоский треугольник помечен дырявым', flat.defects && flat.defects.open === 3,
    flat.defects ? String(flat.defects.open) : 'нет');
  check('вердикт объясняет словами', flat.defects && /открытых/.test(flat.defects.verdict), flat.defects ? flat.defects.verdict : '');
}

console.log('\n8. Честный протокол: «один вызов и готово» не проходит');
{
  const start = T.work.start({ goal: 'сделай кресло' });
  check('work.start выдал план', start.ok && start.data.plan.length >= 4);
  check('тип задачи угадан', start.data.taskType === 'mesh', start.data.taskType);
  T.build.primitive({ kind: 'box', w: 0.5, h: 0.5, d: 0.5 }, { workId: start.data.id });
  const fin = T.work.finish({ id: start.data.id, claimedDone: true });
  check('финал: слово «готово» запрещено', fin.ok && fin.data.done === false, fin.ok ? fin.data.verdict : '');
  check('причина названа: нет проверки', fin.data.problems.some((p) => /проверок/.test(p)));
  check('причина названа: нет снимка', fin.data.problems.some((p) => /снимк/.test(p)));
  check('причина названа: мало шагов', fin.data.problems.some((p) => /шагов/.test(p)));
  check('есть что делать дальше', fin.data.next.length > 0);
}

console.log('\n9. Честный протокол: настоящая работа проходит');
{
  // Свой движок: протокол нарушений считает уровень по всей сессии, и
  // карантин из блока 8 («один вызов и готово») справедливо держал бы и эту
  // работу — новая форма вместо починки старой. Проверяем честную работу
  // отдельно, а не в тени чужого карантина.
  const T = createEngine({ packs: ['pack:ai-team'] }).tools;
  const start = T.work.start({ goal: 'сделай столешницу' });
  const id = start.data.id;
  const slab = T.build.primitive({ kind: 'box', w: 1.2, h: 0.06, d: 0.8 }, { workId: id });
  T.build.bevel({ mesh: slab.data, width: 0.005 }, { workId: id });
  T.build.probe({ mesh: slab.data }, { workId: id });
  T.build.inspect({ mesh: slab.data }, { workId: id });
  T.build.snapshot({ mesh: slab.data, size: 64 }, { workId: id });
  const fin = T.work.finish({ id });
  check('работа доведена до конца', fin.ok && fin.data.done === true, fin.ok ? JSON.stringify(fin.data.problems) : '');
  check('замечаний нет', fin.data.problems.length === 0);
  check('вердикт положительный', /доведена до конца/.test(fin.data.verdict));
}

console.log('\n10. Честный протокол: модель с дырами не «готова»');
{
  const start = T.work.start({ goal: 'сделай лист' });
  const id = start.data.id;
  T.build.fromJSON({ json: { vertices: [[0, 0, 0], [1, 0, 0], [1, 0, 1], [0, 0, 1]], faces: [[0, 1, 2], [0, 2, 3]] } }, { workId: id });
  T.build.inspect({ json: { vertices: [[0, 0, 0], [1, 0, 0], [1, 0, 1], [0, 0, 1]], faces: [[0, 1, 2], [0, 2, 3]] } }, { workId: id });
  T.build.snapshot({ json: { vertices: [[0, 0, 0], [1, 0, 0], [1, 0, 1], [0, 0, 1]], faces: [[0, 1, 2], [0, 2, 3]] }, size: 48 }, { workId: id });
  T.build.probe({ json: { vertices: [[0, 0, 0], [1, 0, 0], [1, 0, 1], [0, 0, 1]], faces: [[0, 1, 2], [0, 2, 3]] } }, { workId: id });
  const fin = T.work.finish({ id, claimedDone: true });
  check('открытые рёбра блокируют «готово»', fin.data.done === false, fin.data.verdict);
  check('причина — дыры', fin.data.problems.some((p) => /открытых рёбер/.test(p)), JSON.stringify(fin.data.problems));
}

console.log('\n11. Честный протокол: ошибка должна быть разобрана');
{
  const start = T.work.start({ goal: 'фаска' });
  const id = start.data.id;
  const bad = T.build.bevel({ mesh: 'чужой-хэндл', width: 0.02 }, { workId: id });
  check('ошибка получена', !bad.ok && bad.error.code === 'RC-101');
  T.build.primitive({ kind: 'box', w: 0.3, h: 0.3, d: 0.3 }, { workId: id });
  const fin = T.work.finish({ id });
  check('неразобранная ошибка названа', fin.data.problems.some((p) => /не обработана/.test(p)), JSON.stringify(fin.data.problems));
  const fixed = T.build.bevel({ mesh: T.build.primitive({ kind: 'box', w: 0.3, h: 0.3, d: 0.3 }).data, width: 0.02 }, { workId: id });
  check('повтор после правки прошёл', fixed.ok);
  const fin2 = T.work.finish({ id });
  check('успешный повтор снимает ошибку', !fin2.data.problems.some((p) => /не обработана/.test(p)), JSON.stringify(fin2.data.problems));
}

console.log('\n12. Справка и поиск: «не знаю — найди или скажи»');
{
  const start = T.work.start({ goal: 'сделай меч' });
  const help = T.work.help({ id: start.data.id, topic: 'как собрать меч' });
  check('справка по мечу нашлась', help.ok && help.data.found === true);
  check('справка конкретная (числа есть)', help.ok && /\d/.test(help.data.text));
  const unknown = T.work.research({ id: start.data.id, topic: 'мебель для марсианской станции' });
  check('неизвестное честно не найдено', unknown.ok && unknown.data.found === false);
  check('требуется сказать пользователю', unknown.data.mustTellUser === true);
  const rules = T.work.rules({});
  check('правила работы выданы', rules.ok && rules.data.rules.length >= 5);
  const needed = T.work.research({ id: start.data.id, topic: 'как выглядит кресло', needed: true });
  check('известное нашлось в подсказках', needed.ok && needed.data.found === true);
}

console.log('\n13. Модули напрямую: без обвязки движка');
{
  const info = T.build.imageViews({ image: toBase64(scenes.front) });
  check('imageViews не падает на одиночном кадре', info.ok);
  check('одиночный кадр не считается сеткой', info.ok && info.data.found === false,
    info.ok ? `найдено: ${JSON.stringify(info.data.candidates || [])}` : '');
  const grid = T.build.imageGrid({ image: toBase64(scenes.front), rows: 1, cols: 1 });
  check('imageGrid отдал одну плитку', grid.ok && grid.data.count === 1);
  check('плитка — валидный PNG', grid.ok && /^iVBOR/.test(grid.data.tiles[0].base64));
}

console.log(`\nФОТО И ЧЕСТНАЯ РАБОТА: ${passed} пройдено, ${failed} провалено`);
if (failed > 0) process.exitCode = 1;
