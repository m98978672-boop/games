// Тест: «сделай как там, но по-другому» — аналог, а не копия.
//
// Требование пользователя звучит как одно, а на деле это два:
//   · ПОХОЖЕ ПО ДУХУ — тот же жанр (плотный город, тёплый закат, грязь);
//   · ДРУГОЕ ПО ФАКТУ — ни одна деталь не копия (своя палитра, свои пропорции).
// Сеть сама этого не удержит: она либо повторяет образец, либо уходит из жанра.
// Поэтому оба требования — числа, и здесь проверяется, что движок их различает.

import { createEngine } from '../ratcore.js';
import { GENRES, guessGenre, measureSurface, measurePalette, analogyVerdict } from '../src/assets/style-profile.js';
import { synthesizeTextureData } from '../src/assets/textures.js';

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
const mk = () => createEngine({ packs: ['pack:ai-team'] }).tools;

// Эталоны для «плотного города на закате»: тёплая грязная палитра.
const WARM = ['#5a3a22', '#7a5230', '#3d2a1a', '#8a6a4a'];
const COLD = ['#2a4a6a', '#8ab8d8', '#4a6a8a', '#6a8aaa'];

console.log('1. Жанр опознаётся по словам, а не по названию игры');
{
  check('«мир как в GTA III» → плотный город', guessGenre('сделай мир как в GTA III') === 'urban-dusk', String(guessGenre('мир как в GTA III')));
  check('«тёмное фэнтези с замком» → фэнтези', guessGenre('тёмное фэнтези с замком') === 'dark-fantasy');
  check('«яркий платформер» → платформер', guessGenre('яркий платформер') === 'bright-platformer');
  check('пустой запрос — честный null, а не догадка', guessGenre('') === null);
  check('жанров достаточно', GENRES.length >= 5, String(GENRES.length));
  check('у жанра есть коридоры и слова, как он выглядит',
    GENRES.every((g) => g.world && g.light && g.surface && g.camera && g.note));
  const g = GENRES.find((x) => x.id === 'urban-dusk');
  check('коридоры, а не значения: у каждого поля есть min и max',
    Object.values(g.world).every(([a, b]) => b > a) && Object.values(g.surface).every(([a, b]) => b > a));
}

console.log('\n2. Тот же жанр — узнаётся');
{
  const T = mk();
  const r = T.style.check({ genre: 'urban-dusk', palette: WARM });
  check('тёплая грязная палитра — это город на закате', r.data.likenessOk === true, String(r.data.likeness));
  check('и сказано, что совпало', /тот жанр/.test(r.data.verdict), r.data.verdict);
  check('своё лицо тоже оценено отдельным числом', typeof r.data.identity === 'number', String(r.data.identity));
}

console.log('\n3. Другой жанр — не принимается, и сказано почему');
{
  const T = mk();
  const r = T.style.check({
    genre: 'urban-dusk',
    world: { blockDensity: 0.12, heightToBlock: 1.1, streetShare: 0.02, propsPerBlock: 2 },
    light: { kelvin: 6500, contrast: 0.35, shadowSoftness: 0.85 },
    palette: COLD,
  });
  check('не тот жанр', r.data.likenessOk === false, String(r.data.likeness));
  check('вердикт говорит прямо', /не тот жанр/.test(r.data.verdict), r.data.verdict);
  check('и названы конкретные расхождения с числами',
    r.data.fixes.some((f) => /blockDensity/.test(f) && /0\.45–0\.75/.test(f)), JSON.stringify(r.data.fixes.slice(0, 2)));
  check('с числом, которое получилось', r.data.fixes.some((f) => /сейчас 0\.12/.test(f)));
}

console.log('\n4. Копия — это не аналог, и разница видна');
{
  // Всё ровно в середине коридоров жанра: так выглядит повтор образца.
  const T = mk();
  const mid = {
    world: { blockDensity: 0.6, heightToBlock: 0.35, streetShare: 0.22, propsPerBlock: 7 },
    light: { kelvin: 3100, contrast: 0.65, shadowSoftness: 0.3 },
    palette: ['#52371f', '#52371f', '#52371f'],
  };
  const r = T.style.check({ genre: 'urban-dusk', ...mid });
  check('жанр при этом угадан верно', r.data.likenessOk === true, String(r.data.likeness));
  check('но своих решений нет', r.data.identityOk === false, String(r.data.identity));
  check('и это названо копией, а не аналогом', /копия, а не аналог/.test(r.data.verdict), r.data.verdict);
  check('совет — сдвинуть к краю коридора', r.data.fixes.some((f) => /краю коридора/.test(f)));
}

console.log('\n5. Своё лицо не путается с «просто другимоттенком»');
{
  const T = mk();
  // На краю коридора по всем полям — своя работа, но всё ещё тот жанр.
  const edge = {
    world: { blockDensity: 0.74, heightToBlock: 0.53, streetShare: 0.29, propsPerBlock: 11 },
    light: { kelvin: 3560, contrast: 0.79, shadowSoftness: 0.43 },
    palette: WARM,
  };
  const r = T.style.check({ genre: 'urban-dusk', ...edge });
  check('на краю коридора — всё ещё тот жанр', r.data.likenessOk === true, String(r.data.likeness));
  check('и это уже своё', r.data.identityOk === true, String(r.data.identity));
  check('вердикт: аналог', /^аналог/.test(r.data.verdict), r.data.verdict);
}

console.log('\n6. Поверхности меряются по пикселям, честно');
{
  const warm = synthesizeTextureData({ kind: 'bricks', width: 32, height: 32, baseColor: '#8a5a2a', accentColor: '#5a3518' });
  const m = measureSurface(warm.pixels, 32, 32);
  check('тёплый кирпич — тёплый тон', m.hue > 15 && m.hue < 45, String(m.hue));
  check('есть гистограмма тона, а не только среднее', Array.isArray(m.hueBuckets) && m.hueBuckets.length === 12);
  check('доли складываются в единицу',
    Math.abs(m.hueBuckets.reduce((a, b) => a + b, 0) - 1) < 0.01, String(m.hueBuckets.reduce((a, b) => a + b, 0)));
  // Смесь тёплого и холодного: средний тон бессмысленен (даёт зелёный),
  // поэтому решение принимается по доле поверхностей в коридоре.
  const cold = synthesizeTextureData({ kind: 'panels', width: 32, height: 32, baseColor: '#2a4a6a', accentColor: '#8ab8d8' });
  const mixed = measureSurface(new Uint32Array([...warm.pixels, ...cold.pixels]), 32, 64);
  const warmShare = mixed.hueBuckets[0] + mixed.hueBuckets[1];
  check('в смеси видно долю тёплого', warmShare > 0.3 && warmShare < 0.7, String(warmShare));
  const verdict = analogyVerdict({ genre: 'urban-dusk', measure: { surface: mixed } });
  check('смесь тёплого и холодного не отвергается как чужой жанр', verdict.likenessOk === true, String(verdict.likeness));
}

console.log('\n7. Палитра — тоже поверхность');
{
  const warm = measurePalette(WARM);
  check('тёплая палитра тёплая', warm.hue > 10 && warm.hue < 50, String(warm.hue));
  check('и грязная, а не кислотная', warm.saturation < 0.6, String(warm.saturation));
  const cold = measurePalette(COLD);
  check('холодная — холодная', cold.hue > 150 && cold.hue < 260, String(cold.hue));
}

console.log('\n8. Мир мерится по сцене, а не на слово');
{
  const T = mk();
  const empty = T.style.measureWorld({});
  check('пустая сцена — честно сказано, что мерить нечего', empty.data.world === null && /пуст/i.test(empty.data.hint));
  T.build.mapGenerate({ seed: 5, width: 32, height: 32, settlements: 3 });
  const mesh = T.build.primitive({ kind: 'box', w: 4, h: 12, d: 4 }).data;
  for (let i = 0; i < 6; i++) T.build.placeEntity({ mesh, x: i * 6, y: 0, h: 12, scale: 4 });
  const w = T.style.measureWorld({}).data;
  check('плотность посчитана', w.world && w.world.blockDensity > 0, JSON.stringify(w.world));
  check('и сказано словами', /занято/.test(w.words), w.words);
  check('и честно про точность', /приблизительно/.test(w.accuracy), w.accuracy);
  const r = T.style.check({ genre: 'urban-dusk', fromScene: true, palette: WARM });
  check('сверка по сцене работает', r.ok === true && r.data.likeness > 0, String(r.data.likeness));
}

console.log('\n9. Референс из интернета: что искать, без чужих файлов');
{
  const T = mk();
  const r = T.style.reference({ goal: 'мир как в GTA III, но по-другому' }).data;
  check('жанр опознан', r.genre === 'urban-dusk', String(r.genre));
  check('даны запросы для поиска', Array.isArray(r.queries) && r.queries.length >= 2);
  check('в запросах — анализ, а не «скачать ассеты»',
    r.queries.every((q) => !/download|free|asset pack|rip/i.test(q)), JSON.stringify(r.queries));
  check('сказано, что брать числа, а не файлы',
    r.howToUse.some((h) => /ЧИСЛА/i.test(h)) && r.howToUse.some((h) => /не скачивай/i.test(h)));
  check('и что движок сам в сеть не ходит', /не ходит/.test(r.honesty), r.honesty);
  const guide = T.style.guide({ goal: 'мир как в GTA III' }).data;
  check('guide объясняет, как не скопировать', guide.howToNotCopy.length >= 3);
}

console.log('\n10. Копия — последствие, а не замечание');
{
  const T = mk();
  const id = T.work.start({ goal: 'сделай мир как в GTA III, но по-другому' }).data.id;
  const r = T.style.check({
    genre: 'urban-dusk',
    world: { blockDensity: 0.6, heightToBlock: 0.35, streetShare: 0.22, propsPerBlock: 7 },
    light: { kelvin: 3100, contrast: 0.65, shadowSoftness: 0.3 },
    palette: ['#52371f', '#52371f', '#52371f'],
  }, { workId: id });
  check('оценка получена', r.ok === true);
  check('и оставлен долг протокола',
    T.conduct.status({ id }).data.debts.some((d) => d.kind === 'copy_not_analog'),
    JSON.stringify(T.conduct.status({ id }).data.debts.map((d) => d.kind)));
}

console.log(`\nАНАЛОГ, А НЕ КОПИЯ: ${passed} пройдено, ${failed} провалено`);
if (failed > 0) process.exitCode = 1;
