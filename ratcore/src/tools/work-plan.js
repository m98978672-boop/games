/* Рабочий лист: что ИИ должен сделать, по шагам, с готовыми аргументами.

   Жалоба владельца: «ИИ не доделывают проекты, у них нет понимания, что им
   нужно сделать». Диагноз оказался точнее, чем звучал: движок выдавал ПЛАН
   СОВЕТАМИ — «собери черновик», «посмотри на результат». Совет нельзя
   выполнить: непонятно, какой первый вызов, с какими числами и когда
   остановиться. Отсюда две беды сразу — сеть начинает с пустого места и
   бросает на середине, потому что «готово» ничем не определено.

   Здесь другое: каждый шаг — конкретный вызов с аргументами, а у задачи есть
   критерий готовности, который можно проверить, а не обсудить.

   Принцип: числа берём из уже существующего знания движка (канон предмета,
   коридоры жанра), а не выдумываем. Рецепт — стартовая точка, а не догма:
   после мержей с ним сверяются, а не копируют вслепую. */

import { subjectGuide } from '../assets/proportions.js';
import { genreGuide } from '../assets/style-profile.js';

/** Форма записи шага: номер, что сделать, каким вызовом и зачем. */
function step(n, title, tool, args, why) {
  return { n, title, tool, args, why };
}

/* Рецепты предметов: детали, размеры и смещения в метрах.
   Проверены прогоном build.combine → build.subjectCheck: этот стул проходит
   сверку («похоже на стул»), поэтому его можно смело давать как стартовую
   точку. Если рецепта нет, честно говорим «собирай из примитивов», а не
   делаем вид, что знаем. */
export const RECIPES = Object.freeze({
  chair: () => {
    // ВАЖНО: offset — это НИЗ детали, а не центр. Примитивы рождаются низом
    // на ноль (box 0.45×0.85×0.45 занимает y 0..0.85), поэтому сиденье на
    // высоте 43 см — это offset 0.43, а не 0.45. Первая версия рецепта
    // писала смещения как для центрированных деталей, и стул ВИСЕЛ В
    // ВОЗДУХЕ (низ 21 см над полом), при этом числа сходились: seatHeight
    // 0.49 читался как норма. Теперь финал проверяет заземление, а рецепт
    // считает от пола. Детали ставятся ВСТЫК: на совпавших плоскостях
    // build.bevel падает RC-209 (вырожденные грани).
    const parts = [
      { note: 'сиденье', primitive: { kind: 'box', w: 0.45, h: 0.04, d: 0.45 }, offset: [0, 0.43, 0] },
      { note: 'спинка', primitive: { kind: 'box', w: 0.45, h: 0.42, d: 0.04 }, offset: [0, 0.47, -0.205] },
    ];
    for (const [x, z] of [[-0.19, -0.19], [0.19, -0.19], [-0.19, 0.19], [0.19, 0.19]]) {
      parts.push({ note: `нога (${x}; ${z})`, primitive: { kind: 'cylinder', r: 0.022, h: 0.43 }, offset: [x, 0, z] });
    }
    return {
      subject: 'chair',
      what: 'сиденье, спинка, четыре ноги — детали встык, ножки стоят на полу',
      parts,
      assembly: 'build.combine({ parts: [...] }) — смещения уже в метрах от НИЗА детали, ничего не досчитывай',
    };
  },
  table: () => ({
    subject: 'table',
    what: 'столешница на высоте 0.72 и четыре ножки; под столешницей пусто',
    // Столешница: низ на 0.72 (это её рабочая высота), ножки от пола 0 до 0.72.
    parts: [
      { note: 'столешница', primitive: { kind: 'box', w: 1.2, h: 0.04, d: 0.8 }, offset: [0, 0.72, 0] },
      { note: 'ножка', primitive: { kind: 'box', w: 0.06, h: 0.72, d: 0.06 }, offset: [-0.54, 0, -0.34] },
      { note: 'ножка', primitive: { kind: 'box', w: 0.06, h: 0.72, d: 0.06 }, offset: [0.54, 0, -0.34] },
      { note: 'ножка', primitive: { kind: 'box', w: 0.06, h: 0.72, d: 0.06 }, offset: [-0.54, 0, 0.34] },
      { note: 'ножка', primitive: { kind: 'box', w: 0.06, h: 0.72, d: 0.06 }, offset: [0.54, 0, 0.34] },
    ],
    assembly: 'build.combine({ parts: [...] }) — ножки от пола до столешницы, столешница лежит на них',
  }),
  bottle: () => ({
    subject: 'bottle',
    what: 'пустое тело и горлышко сверху',
    parts: [
      // Тело — труба: она и даёт «внутри пусто» (wallHollow), без boolean.
      { note: 'тело (внутри пусто)', primitive: { kind: 'tube', w: 0.08, h: 0.20, wall: 0.006 }, offset: [0, 0, 0] },
      { note: 'горлышко', primitive: { kind: 'cylinder', r: 0.02, h: 0.06 }, offset: [0, 0.20, 0] },
    ],
    assembly: 'build.combine({ parts: [...] })',
  }),
  mug: () => ({
    subject: 'mug',
    what: 'пустой корпус и ручка',
    parts: [
      { note: 'корпус (внутри пусто)', primitive: { kind: 'tube', w: 0.09, h: 0.10, wall: 0.007 }, offset: [0, 0, 0] },
      // Ручка ВНУТРИ габарита по X: если вынести её за корпус, габарит
      // становится шириной с ручкой, и проверка «выше, чем шире» справедливо
      // ругается. Проверено: со смещением 0.055 кружка переставала быть кружкой.
      // Торус тоже рождается низом на ноль: смещение 0.05 — это его низ, а
      // сам он занимает всего 2 см по высоте. Ручка должна стоять на
      // середине корпуса, поэтому её низ — 0.04.
      { note: 'ручка', primitive: { kind: 'torus', r: 0.03, tube: 0.006 }, offset: [0, 0.04, 0] },
    ],
    assembly: 'build.combine({ parts: [...] })',
    caveat: 'ручку можно вынести вбок, но тогда увеличь высоту корпуса: габарит считается по всей модели',
  }),
  sword: () => ({
    subject: 'sword',
    what: 'клинок, гарда, рукоять',
    // Рукоять — не цилиндр: у цилиндра диаметр 36 мм, и проверка толщины
    // клинка (min(w,d) по габариту) справедливо называла это доской.
    // Плоские детали одной толщины — и меч читается мечом.
    parts: [
      { note: 'рукоять (от пола)', primitive: { kind: 'box', w: 0.034, h: 0.18, d: 0.007 }, offset: [0, 0, 0] },
      { note: 'гарда', primitive: { kind: 'box', w: 0.18, h: 0.025, d: 0.008 }, offset: [0, 0.17, 0] },
      { note: 'клинок', primitive: { kind: 'box', w: 0.055, h: 0.78, d: 0.008 }, offset: [0, 0.19, 0] },
    ],
    assembly: 'build.combine({ parts: [...] }) — рукоять на полу, гарда над ней, клинок выше',
  }),
  house: () => ({
    subject: 'house',
    what: 'корпус, крыша, вход и окна',
    // Крыша шире стен на 40 см: свес даёт тень и читаемый силуэт. Скат
    // поднят на 0.3 от края к коньку — плоская плита сверху крышей не
    // считается (это ловит roofPitch).
    parts: [
      { note: 'корпус (стены)', primitive: { kind: 'box', w: 8, h: 4, d: 8 }, offset: [0, 0, 0] },
      { note: 'крыша со свесом', primitive: { kind: 'roof', w: 8.8, h: 2.8, d: 8.8 }, offset: [0, 4, 0] },
    ],
    assembly: 'build.combine({ parts: [...] }), потом проёмы: дверь 1×2 и окна 0.8×1 вырежи build.boolean',
    caveat: 'после проёмов обязателен build.inspect: у дома с вырезами чаще всего остаются открытые рёбра',
  }),
  lamp: () => ({
    subject: 'lamp',
    what: 'основание, стойка, абажур',
    // Основание 17 см при высоте 58 см: baseRatio 0.29 (коридор 0.18–0.5).
    // Стойка тоньше 2% габарита не читается в кадре — 2.4 см это предел.
    parts: [
      { note: 'основание', primitive: { kind: 'cylinder', r: 0.085, h: 0.02 }, offset: [0, 0, 0] },
      { note: 'стойка', primitive: { kind: 'cylinder', r: 0.012, h: 0.4 }, offset: [0, 0.02, 0] },
      { note: 'абажур', primitive: { kind: 'cone', r: 0.14, h: 0.16 }, offset: [0, 0.42, 0] },
    ],
    assembly: 'build.combine({ parts: [...] }) — всё от пола вверх, абажур шире стойки',
    caveat: 'основание должно быть уже абажура, иначе лампа «падает» по проверке baseRatio',
  }),
  car: () => ({
    subject: 'car',
    what: 'кузов, кабина, четыре колеса',
    parts: [
      { note: 'кузов', primitive: { kind: 'box', w: 1.8, h: 0.7, d: 4.4 }, offset: [0, 0.55, 0] },
      { note: 'кабина', primitive: { kind: 'box', w: 1.6, h: 0.6, d: 2.0 }, offset: [0, 1.2, -0.2] },
      ...[[-0.85, 1.45], [0.85, 1.45], [-0.85, -1.45], [0.85, -1.45]]
        .map(([x, z]) => ({ note: `колесо (${x}; ${z})`, primitive: { kind: 'cylinder', r: 0.34, h: 0.22 }, offset: [x, 0.34, z], rotate: [0, 0, Math.PI / 2] })),
    ],
    assembly: 'build.combine({ parts: [...] }) — у колёс rotate: [0, 0, Math.PI/2]: без него колесо стоит вертикальным блином и габарит машины не сходится',
  }),
});

/* Какие рецепты проверены прогоном: лист исполнялся дословно, и модель
   прошла build.subjectCheck ВМЕСТЕ с читаемостью И стояла на полу.
   Список обновляется, когда рецепт действительно проходит, а не когда он
   выглядит правдоподобно. История: сначала в нём было 5 «проходящих» из 8;
   потом выяснилось, что проходили они потому, что примитивы ставились низом
   на ноль, а смещения в рецептах были «как для центрированных» — и стул
   ВИСЕЛ В ВОЗДУХЕ на 21 см, проходя все проверки. После починки привязки и
   проверки заземления рецепты пришлось пересчитать, а у дома и лампы
   вскрылись баги самой проверки (крыша «отсутствовала» у любой модели). */
export const VERIFIED_RECIPES = Object.freeze(['chair', 'table', 'bottle', 'mug', 'car', 'sword', 'house', 'lamp']);

/* Материал: какая текстура и какой цвет — часть рецепта, а не «потом покрашу».
   Раньше рецепт заканчивался сборкой, и работа сдавалась голой геометрией:
   снимок стула содержал ДВА цвета — фон и подпись ракурса. Краски нет, значит
   модель недоделана, и заказчик справедливо называл это недоделкой.

   Значения подобраны под предмет, а не «по вкусу»: дерево для мебели, металл
   для машины и меча, ткань для абажура. Это ДЕФОЛТ — своё решение поверх
   приветствуется, поэтому шаг текстуры идёт с этими числами, но их можно
   заменить. */
export const MATERIALS = Object.freeze({
  chair: { kind: 'wood', baseColor: '#8a5a2b', accentColor: '#5c3a18', pattern: 'grain', partColors: ['#8a5a2b', '#7a4f26', '#4a2e18'], why: 'дерево: сиденье и спинка из массива, ноги темнее' },
  table: { kind: 'wood', baseColor: '#7d5233', accentColor: '#4d301c', pattern: 'grain', partColors: ['#7d5233', '#4d301c'], why: 'дерево: столешница и ножки' },
  bottle: { kind: 'panels', baseColor: '#9fd6c8', accentColor: '#4f8f84', pattern: 'glassy', partColors: ['#9fd6c8', '#7fc0b2', '#4f8f84'], why: 'стекло: зелёное, с бликом по граням' },
  mug: { kind: 'noise', baseColor: '#d8d2c4', accentColor: '#a89f8e', pattern: 'ceramic', partColors: ['#d8d2c4', '#c9c2b2', '#a89f8e'], why: 'керамика: тёплый светлый тон' },
  car: { kind: 'panels', baseColor: '#9c2f2f', accentColor: '#4f1414', pattern: 'paint', partColors: ['#9c2f2f', '#7e2424', '#2b2b2b'], why: 'краска по металлу' },
  sword: { kind: 'metal', baseColor: '#b9c2cc', accentColor: '#5e6a76', pattern: 'steel', partColors: ['#5e3a20', '#8d98a4', '#b9c2cc'], why: 'сталь: клинок светлее рукояти' },
  // Крыша — отдельная фактура (фальцевый металл, тёмный), стены — кладка:
  // сборка складывает обе в атлас, и он едет с мешем.
  house: { kind: 'bricks', baseColor: '#b06a4a', accentColor: '#7d4630', pattern: 'masonry', partColors: ['#b06a4a', '#523d2e', '#5c4438'],
    partTextures: [
      { part: 0, kind: 'bricks', baseColor: '#b06a4a', accentColor: '#7d4630', why: 'стены — кладка, своя текстура' },
      { part: 1, kind: 'panels', baseColor: '#523d2e', accentColor: '#241a12', why: 'крыша — тёмный фальц, отдельная фактура' },
    ],
    why: 'кладка стен + фальцевая крыша: два материала, атлас собирает движок' },
  lamp: { kind: 'noise', baseColor: '#e8d9a8', accentColor: '#b89b5e', pattern: 'fabric', partColors: ['#8a7a4a', '#c9b877', '#e8d9a8'], why: 'ткань абажура: тёплый свет' },
});

/** Примитив, в котором нет таких параметров — не повод падать: оставляем как есть и предупреждаем. */
function recipeFor(subjectId) {
  if (!VERIFIED_RECIPES.includes(subjectId)) return null;
  const make = RECIPES[subjectId];
  if (!make) return null;
  try { return make(); } catch { return null; }
}

/**
 * Рабочий лист на задачу. Возвращает:
 *   steps[]  — по шагам: что сделать, каким вызовом, с какими аргументами, зачем
 *   done     — критерий готовности числом (что считается «сделал»)
 *   firstMove — ровно один вызов, с которого начинать
 *   guard    — чего не делать (типичные способы «закрыть» работу без работы)
 *
 * Это не «план вдохновляющий», а рабочая инструкция: её можно выполнять
 * сверху вниз, не додумывая.
 */
export function buildWorksheet({ taskType = 'mesh', goal = '', subject = null, genre = null } = {}) {
  const steps = [];
  const done = [];
  const guide = subject ? subjectGuide(subject) : null;
  const recipe = subject ? recipeFor(subject) : null;

  // ── 1. Понять предмет: числа, обязательные детали ──
  if (guide) {
    steps.push(step(steps.length + 1,
      `Узнать канон «${guide.title}»`,
      'build.proportions',
      { subject: guide.id },
      `габарит ${guide.size.w}×${guide.size.h}×${guide.size.d} м и коридоры: ${guide.checks.map((c) => `${c.field} ${c.range[0]}–${c.range[1]}`).join(', ')}`));
  }

  // ── 2. Жанр: коридоры света и плотности (для сцены и аналога) ──
  if (genre) {
    const g = genreGuide(genre);
    steps.push(step(steps.length + 1,
      `Понять жанр «${g ? g.title : genre}»`,
      'style.check',
      { genre, ...(guide ? { subject: guide.id } : {}) },
      'замер ДО работы: сходство с жанром и своё лицо числами. Копия не принимается'));
  }

  // ── 3. Сборка: рецепт с готовыми числами ──
  if (recipe && taskType !== 'analog') {
    // Цвет — ЧАСТЬ детали, а не отдельная операция поверх. build.paint
    // запекает материал детали в текстуру (и отдаёт текстуру), но сам меш не
    // перекрашивает: цвет задаётся при создании примитива. Пока лист обещал
    // «наложить материал» шагом paint, работа выглядела сделанной, а модель
    // оставалась однотонной — ровно та недоделка, о которой шла речь.
    const material = MATERIALS[guide ? guide.id : null] || null;
    const partColor = (i) => (material ? material.partColors[Math.min(i, material.partColors.length - 1)] : undefined);
    steps.push(step(steps.length + 1,
      `Собрать основу: ${recipe.what}`,
      'build.primitive',
      { parts: recipe.parts.map((p, i) => ({ note: p.note, primitive: { ...p.primitive, ...(partColor(i) ? { color: partColor(i) } : {}) } })) },
      `детали по одной, затем ${recipe.assembly}. Цвет — в каждом примитиве: он переживёт сборку, потому что combine сохраняет цвета деталей`));
    // Фаска КАЖДОЙ ДЕТАЛИ ДО сборки, а не после — это порядок, в котором
    // работает человек: сначала скруглил деталь, потом собрал.
    //
    // Почему не после сборки. Детали стоят встык, при сборке их вершины
    // свариваются, и «уголок» между двумя деталями — не ребро формы, а стык
    // двух тел: замкнуть его фаска не может. Прогон по восьми рецептам:
    // фаска на СОБРАННОЙ модели даёт у стула 43 открытых ребра, у лампы 224,
    // у дома 8; фаска по каждой детали до сборки — 0 дефектов у всех восьми.
    for (let i = 0; i < recipe.parts.length; i++) {
      steps.push(step(steps.length + 1,
        `Скруглить рёбра: ${recipe.parts[i].note}`,
        'build.bevel',
        { part: i, width: 0.003 },
        'фаска по ОДНОЙ детали, до сборки. На собранной модели этого делать нельзя: детали стоят встык, их вершины общие, и фаска рвёт стык (RC-211)'));
    }
    if (material) {
      // Два режима: одна фактура на модель (обычные предметы) или у каждой
      // детали своя (partTextures) — тогда сборка сложит их в АТЛАС, и
      // фактур у модели будет столько, сколько материалов.
      const specs = Array.isArray(material.partTextures) ? material.partTextures : null;
      if (specs) {
        specs.forEach((spec, i) => steps.push(step(steps.length + 1,
          `Сделать материал ${i + 1} из ${specs.length}: ${spec.why}`,
          'build.texGenerate',
          { kind: spec.kind, width: 128, height: 128, baseColor: spec.baseColor, accentColor: spec.accentColor, seed: 7 + i },
          'текстура генерируется движком из чисел; фактуры деталей соберутся в один атлас внутри сборки')));
      } else {
        steps.push(step(steps.length + 1,
          `Сделать материал: ${material.why}`,
          'build.texGenerate',
          { kind: material.kind, width: 128, height: 128, baseColor: material.baseColor, accentColor: material.accentColor, seed: 7 },
          'текстура генерируется движком из чисел и попадает в снимок: без неё картинка однотонная'));
      }
    }
    const texIndexOf = (partIndex) => {
      if (!material || !Array.isArray(material.partTextures)) return -1;
      return material.partTextures.findIndex((s) => s.part === partIndex);
    };
    steps.push(step(steps.length + 1,
      'Соединить детали в одну модель',
      'build.combine',
      { parts: recipe.parts.map((p, i) => {
        const ti = texIndexOf(i);
        // Часть с фактурой ссылается на СВОЙ шаг texGenerate: сборка сложит
        // все фактуры в один атлас, и он поедет с мешем.
        return { primitive: p.primitive, offset: p.offset, ...(p.rotate ? { rotate: p.rotate } : {}), ...(ti >= 0 ? { texture: `<texGenerate ${ti + 1}>` } : {}) };
      }) },
      Array.isArray(material && material.partTextures)
        ? 'смещения уже в метрах; у частей с фактурой есть ссылка на свой материал — сборка сложит их в атлас, и он поедет с мешем'
        : 'смещения уже в метрах: ноги по углам, спинка за сиденьем — досчитывать не нужно'));
    // «Особенность формы» раньше добавлялась отдельным шагом фаски без
    // ссылки на деталь — исполнитель получал фаску всей модели, а она рвёт
    // стыки (RC-211). Теперь это не шаг, а предупреждение в шаге сборки:
    // шаг без аргументов, который нельзя выполнить, — хуже, чем его
    // отсутствие.
    if (recipe.caveat) {
      const combineStep = steps.find((st) => st.tool === 'build.combine');
      if (combineStep) combineStep.why += `. Учти: ${recipe.caveat}`;
    }
  } else {
    if (taskType === 'analog') {
      // Аналог — не предмет: рецепта «города как в GTA» быть не может, и
      // выдавать за него рецепт стула нельзя. Зато порядок работы тот же:
      // крупная форма → измерения → свой сдвиг → второй замер.
      steps.push(step(steps.length + 1,
        'Собрать крупную форму мира',
        'build.primitive',
        { kind: 'box', ...(guide ? { w: guide.size.w, h: guide.size.h, d: guide.size.d } : { w: 12, h: 4, d: 12 }) },
        'габарит крупной формы: для аналога важна не деталь, а плотность и ритм. Детали — после того, как форма читается'));
    }
    steps.push(step(steps.length + 1,
      'Собрать крупную форму',
      'build.primitive',
      { kind: 'box', ...(guide ? { w: guide.size.w, h: guide.size.h, d: guide.size.d } : { w: 1, h: 1, d: 1 }) },
      guide ? `габарит канона целиком — это черновик, дальше разбирай на детали (${guide.parts ? guide.parts.join(', ') : ''})` : 'начни с габарита задачи, детали потом'));
  }

  // ── 4. Измерения: числа, а не «посмотрел» ──
  steps.push(step(steps.length + 1,
    'Проверить форму числами',
    'build.inspect',
    { mesh: '<последняя модель>' },
    'открытые рёбра и неманифолдные швы. Если не ноль — почини (fillHoles / weld), а не «оставь как есть»'));
  // Если фактур несколько (partTextures), в снимке texture не передаётся:
  // атлас материалов собран в build.combine и едет с мешем.
  const hasPartTextures = Boolean(guide && MATERIALS[guide.id] && Array.isArray(MATERIALS[guide.id].partTextures));
  steps.push(step(steps.length + 1,
    'Посмотреть глазами',
    'build.snapshot',
    { mesh: '<последняя модель>', views: ['front', 'iso'], ...(guide && MATERIALS[guide.id] && !hasPartTextures ? { texture: '<материал из шага texGenerate>' } : {}) },
    hasPartTextures
      ? 'снимок — доказательство: texture не передаём, атлас материалов уже собран в build.combine и едет с мешем. Без фактур на деталях картинка однотонная'
      : 'снимок — доказательство, что форму видели. Передай texture: без него картинка однотонная, и по ней не видно, наложен ли материал'));
  if (guide) {
    // Опоры: висящий стул проходит все числа и всё равно не стул. Примитивы
    // рождаются низом на ноль, поэтому «низ модели на нуле» — это проверка
    // того, что рецепт собран по правилу, а не сдвинут на глазок.
    steps.push(step(steps.length + 1,
      'Проверить, что модель стоит на полу',
      'build.probe',
      { mesh: '<последняя модель>' },
      'placement.onGround должен быть true. Примитив рождается низом на ноль: если низ модели висит над полом, значит деталь подняли смещением и у неё нет опоры'));
    steps.push(step(steps.length + 1,
      `Сверить с предметом «${guide.title}»`,
      'build.subjectCheck',
      { mesh: '<последняя модель>', subject: guide.id },
      `скажет, похоже ли это на «${guide.title}» и что именно править. Монолит и отсутствие ${guide.mustHave[guide.mustHave.length - 1]} ловятся здесь`));
  }

  // ── 5. Правка — точечная ──
  steps.push(step(steps.length + 1,
    'Поправить найденное — точечно',
    recipe ? 'build.fillHoles' : 'build.bevel',
    recipe ? { mesh: '<последняя модель>' } : { mesh: '<последняя модель>', width: 0.003 },
    recipe
      ? 'если inspect нашёл открытые рёбра — зашей их. Фаску на собранной модели НЕ повторяй: она рвёт стыки деталей (RC-211)'
      : 'правки по одному месту, не переписывай всё: переписывание стирает уже проверенное'));

  // ── 6. Второй замер — для аналога ──
  if (taskType === 'analog') {
    steps.push(step(steps.length + 1,
      'Добавить СВОЁ решение и замерить рост',
      'style.check',
      genre ? { genre } : { subject: guide ? guide.id : undefined },
      'свой сдвиг: палитра от трёх тонов, другое соотношение габаритов (10–25%). Второй замер должен показать РОСТ своего лица, а не то же число'));
  }

  // ── 7. Финал ──
  steps.push(step(steps.length + 1,
    'Закрыть работу',
    'work.finish',
    { id: '<id из work.start>' },
    'финал сам проверит: шаги, измерения, снимок, предмет и своё лицо. Если откажет — скажет, какой шаг пропущен'));

  // Критерий готовности: числа, а не ощущение.
  if (guide) done.push(`форма проходит build.subjectCheck (mismatch: false)`);
  done.push('build.inspect: open = 0 и nonManifold = 0');
  done.push('build.probe: placement.onGround = true (модель стоит на полу)');
  done.push('build.snapshot сделан и на нём ВИДНА текстура (не один цвет)');
  if (MATERIALS[guide ? guide.id : null]) {
    if (Array.isArray(MATERIALS[guide.id].partTextures)) {
      done.push('у каждой фактурной детали свой материал (build.texGenerate), и атлас собран в build.combine');
    } else {
      done.push('материал создан build.texGenerate и наложен на детали до сборки');
    }
  }
  if (taskType === 'analog') done.push('style.check дважды: сходство ≥ 62%, своё лицо ≥ 40%, и оно ВЫРОСЛО между замерами');
  done.push('work.finish({ claimedDone: true }) вернул done: true');

  // Чего не делать: каждое — реальный способ обмануть проверку.
  const guard = [
    'не начинай с нуля после отказа: правь то, что уже есть — переписывание стирает проверенное',
    'не закрывай работу словами: work.finish смотрит журнал, а не обещания',
    'не считай «посмотрел» проверкой: проверка — это числа (inspect / probe / subjectCheck)',
  ];
  if (taskType === 'analog') guard.push('не делай копию: 100% сходства и 0% своего — это повтор, его вернут');
  guard.push('не сдавай голую геометрию: модель без материала — недоделка, даже если все числа сошлись');

  const firstMove = steps[0] || null;
  return {
    taskType,
    goal: String(goal || ''),
    subject: guide ? { id: guide.id, title: guide.title, size: guide.size } : null,
    genre: genre || null,
    steps,
    done,
    firstMove: firstMove ? { tool: firstMove.tool, args: firstMove.args } : null,
    guard,
    honesty: recipe
      ? 'Рецепт — проверенная стартовая точка (проходит сверку с предметом), а не догма: своё решение добавляй поверх.'
      : (guide
        ? `Проверенного рецепта для «${guide.title}» в движке нет: собери по канону (${guide.size.w}×${guide.size.h}×${guide.size.d} м) из деталей ${guide.mustHave.join(', ')}. Выдумывать числа вместо канона нельзя — потом их проверит subjectCheck.`
        : 'Предмет не назван: начни с габарита задачи и опиши, из каких деталей он состоит, ДО сборки.'),
  };
}
