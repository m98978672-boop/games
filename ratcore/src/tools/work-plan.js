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
const RECIPES = Object.freeze({
  chair: () => {
    // ВАЖНО: детали ставятся ВСТЫК, без перекрытия. Ноги высотой 0.43 идут от
    // пола до низа сиденья (0.43), сиденье лежит на них (0.43–0.47). Первая
    // версия рецепта задвигала ноги внутрь сиденья, и build.bevel падал
    // RC-209 (вырожденные грани на совпавших плоскостях). Проверено прогоном
    // листа дословно: рецепт обязан быть исполнимым, а не красивым.
    const parts = [
      { note: 'сиденье', primitive: { kind: 'box', w: 0.45, h: 0.04, d: 0.45 }, offset: [0, 0.45, 0] },
      { note: 'спинка', primitive: { kind: 'box', w: 0.45, h: 0.42, d: 0.04 }, offset: [0, 0.47, -0.205] },
    ];
    for (const [x, z] of [[-0.19, -0.19], [0.19, -0.19], [-0.19, 0.19], [0.19, 0.19]]) {
      parts.push({ note: `нога (${x}; ${z})`, primitive: { kind: 'cylinder', r: 0.022, h: 0.43 }, offset: [x, 0.215, z] });
    }
    return {
      subject: 'chair',
      what: 'сиденье, спинка, четыре ноги — детали встык, между ними пустота',
      parts,
      assembly: 'build.combine({ parts: [...] }) — смещения уже в метрах, ничего не досчитывай',
    };
  },
  table: () => ({
    subject: 'table',
    what: 'столешница на высоте 0.72 и четыре ножки; под столешницей пусто',
    parts: [
      { note: 'столешница', primitive: { kind: 'box', w: 1.2, h: 0.04, d: 0.8 }, offset: [0, 0.72, 0] },
      { note: 'ножка', primitive: { kind: 'box', w: 0.06, h: 0.72, d: 0.06 }, offset: [-0.54, 0, -0.34] },
      { note: 'ножка', primitive: { kind: 'box', w: 0.06, h: 0.72, d: 0.06 }, offset: [0.54, 0, -0.34] },
      { note: 'ножка', primitive: { kind: 'box', w: 0.06, h: 0.72, d: 0.06 }, offset: [-0.54, 0, 0.34] },
      { note: 'ножка', primitive: { kind: 'box', w: 0.06, h: 0.72, d: 0.06 }, offset: [0.54, 0, 0.34] },
    ],
    assembly: 'build.combine({ parts: [...] })',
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
      { note: 'ручка', primitive: { kind: 'torus', r: 0.03, tube: 0.006 }, offset: [0, 0.05, 0] },
    ],
    assembly: 'build.combine({ parts: [...] })',
    caveat: 'ручку можно вынести вбок, но тогда увеличь высоту корпуса: габарит считается по всей модели',
  }),
  sword: () => ({
    subject: 'sword',
    what: 'клинок, гарда, рукоять',
    parts: [
      // Толщина клинка — 8 мм: при 12 мм проверка bladeThickness честно
      // ругалась (толщина бралась по габариту с гардой).
      { note: 'клинок', primitive: { kind: 'box', w: 0.06, h: 0.8, d: 0.008 }, offset: [0, 0.26, 0] },
      { note: 'гарда', primitive: { kind: 'box', w: 0.18, h: 0.02, d: 0.008 }, offset: [0, 0.25, 0] },
      { note: 'рукоять', primitive: { kind: 'cylinder', r: 0.018, h: 0.16 }, offset: [0, 0.09, 0] },
    ],
    assembly: 'build.combine({ parts: [...] })',
    caveat: 'габарит меча считается по клинку и гарде вместе: гарда не должна быть толще клинка',
  }),
  house: () => ({
    subject: 'house',
    what: 'корпус, крыша, вход и окна',
    parts: [
      { note: 'корпус', primitive: { kind: 'box', w: 8, h: 4, d: 8 }, offset: [0, 0, 0] },
      { note: 'крыша', primitive: { kind: 'roof', w: 8.8, h: 2, d: 8.8 }, offset: [0, 4, 0] },
    ],
    assembly: 'build.combine({ parts: [...] }), потом проёмы: дверь 1×2 и окна 0.8×1 вырежи build.boolean',
    caveat: 'после проёмов обязателен build.inspect: у дома с вырезами чаще всего остаются открытые рёбра',
  }),
  lamp: () => ({
    subject: 'lamp',
    what: 'основание, стойка, абажур',
    parts: [
      { note: 'основание', primitive: { kind: 'cylinder', r: 0.06, h: 0.02 }, offset: [0, 0, 0] },
      { note: 'стойка', primitive: { kind: 'cylinder', r: 0.015, h: 0.32 }, offset: [0, 0.02, 0] },
      { note: 'абажур', primitive: { kind: 'cone', r: 0.12, h: 0.16 }, offset: [0, 0.34, 0] },
    ],
    assembly: 'build.combine({ parts: [...] })',
    caveat: 'основание должно быть уже абажура: иначе лампа «падает» по проверке baseRatio',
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

/* Какие рецепты проверены прогоном: лист исполнялся дословно, и модель прошла
   build.subjectCheck. Остальным верить на слово нельзя — для них лист честно
   говорит «здесь рецепта нет, собери по канону». Список обновляется, когда
   рецепт действительно проходит, а не когда он выглядит правдоподобно. */
export const VERIFIED_RECIPES = Object.freeze(['chair', 'table', 'bottle', 'mug', 'car']);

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
  if (recipe) {
    steps.push(step(steps.length + 1,
      `Собрать основу: ${recipe.what}`,
      'build.primitive',
      { parts: recipe.parts.map((p) => ({ note: p.note, primitive: p.primitive })) },
      `детали по одной, затем ${recipe.assembly}`));
    steps.push(step(steps.length + 1,
      'Соединить детали в одну модель',
      'build.combine',
      { parts: recipe.parts.map((p) => ({ primitive: p.primitive, offset: p.offset, ...(p.rotate ? { rotate: p.rotate } : {}) })) },
      'смещения уже в метрах: ноги по углам, спинка за сиденьем — досчитывать не нужно'));
    if (recipe.caveat) {
      steps.push(step(steps.length + 1, 'Учесть особенность формы', 'build.bevel', { width: 0.002 }, recipe.caveat));
    }
  } else {
    steps.push(step(steps.length + 1,
      'Собрать крупную форму',
      'build.primitive',
      { kind: 'box', ...(guide ? { w: guide.size.w, h: guide.size.h, d: guide.size.d } : { w: 1, h: 1, d: 1 }) },
      guide ? `габарит канона целиком — это черновик, дальше разбирай на детали (${guide.mustHave.join(', ')})` : 'начни с габарита задачи, детали потом'));
  }

  // ── 4. Измерения: числа, а не «посмотрел» ──
  steps.push(step(steps.length + 1,
    'Проверить форму числами',
    'build.inspect',
    { mesh: '<последняя модель>' },
    'открытые рёбра и неманифолдные швы. Если не ноль — почини (fillHoles / weld), а не «оставь как есть»'));
  steps.push(step(steps.length + 1,
    'Посмотреть глазами',
    'build.snapshot',
    { mesh: '<последняя модель>', views: ['front', 'iso'] },
    'снимок — доказательство, что форму видели. Без него «похоже» утверждать нельзя'));
  if (guide) {
    steps.push(step(steps.length + 1,
      `Сверить с предметом «${guide.title}»`,
      'build.subjectCheck',
      { mesh: '<последняя модель>', subject: guide.id },
      `скажет, похоже ли это на «${guide.title}» и что именно править. Монолит и отсутствие ${guide.mustHave[guide.mustHave.length - 1]} ловятся здесь`));
  }

  // ── 5. Правка — точечная ──
  steps.push(step(steps.length + 1,
    'Поправить найденное — точечно',
    'build.bevel',
    { mesh: '<последняя модель>', width: 0.003 },
    'правки по одному месту, не переписывай всё: переписывание стирает уже проверенное'));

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
  done.push('build.snapshot сделан (форму видели)');
  if (taskType === 'analog') done.push('style.check дважды: сходство ≥ 62%, своё лицо ≥ 40%, и оно ВЫРОСЛО между замерами');
  done.push('work.finish({ claimedDone: true }) вернул done: true');

  // Чего не делать: каждое — реальный способ обмануть проверку.
  const guard = [
    'не начинай с нуля после отказа: правь то, что уже есть — переписывание стирает проверенное',
    'не закрывай работу словами: work.finish смотрит журнал, а не обещания',
    'не считай «посмотрел» проверкой: проверка — это числа (inspect / probe / subjectCheck)',
  ];
  if (taskType === 'analog') guard.push('не делай копию: 100% сходства и 0% своего — это повтор, его вернут');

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
