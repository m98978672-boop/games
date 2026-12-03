/* Пропорции предметов: что такое «стул», «стол», «кружка» в числах.

   Зачем это отдельным модулем. Нейросеть умеет вызвать build.primitive и
   получить `ok: true`. Она не умеет того, что умеет человек с детства:
   посмотреть на силуэт и сказать «это не стул». В итоге модель «успешна»,
   а на картинке — коробка на ножках в метр высотой или кресло без спинки.

   Здесь лежит то, чего не хватало: ОРИЕНТИРЫ. Не догма и не «правильный
   ответ» — числовой коридор, в который попадает настоящий предмет. Сиденье
   стула 0.42–0.50 м над полом. Спинка поднимается ещё на 0.30–0.45. Кружка
   втрое выше ширины. Клинок меча в 5–14 раз длиннее рукояти.

   Значения — из обычной человеческой практики (мебель — эргономика, посуда и
   инструменты — бытовые размеры), округлены до сантиметра. Точность не нужна:
   нужна способность заметить грубую ошибку — «ножки вдвое короче», «спинки
   нет», «кружка плоская, как тарелка».

   Модуль чистый: только данные и функции над ними. Ни движка, ни состояния. */

export const SUBJECTS = Object.freeze([
  {
    id: 'chair',
    title: 'стул',
    keys: ['стул', 'табурет', 'chair', 'stool'],
    note: 'сиденье на высоте колена, спинка до поясницы, четыре ноги. Человек садится, а не залезает.',
    size: { w: 0.45, h: 0.85, d: 0.45 },
    checks: [
      { field: 'seatHeight', min: 0.42, max: 0.52, why: 'высота сиденья: на этой высоте садятся не подпрыгивая' },
      { field: 'seatDepth', min: 0.36, max: 0.52, why: 'глубина сиденья: меньше — съезжаешь, больше — не сгибаются колени' },
      // Верхняя граница 0.60: стулья с высокой спинкой (до плеч) — норма,
      // а не ошибка. Придирка к 48 см браковала честные модели.
      { field: 'backrestHeight', min: 0.28, max: 0.60, why: 'спинка выше сиденья — иначе это табурет' },
    ],
    parts: ['seat', 'backrest', 'legs'],
  },
  {
    id: 'armchair',
    title: 'кресло',
    keys: ['кресл', 'armchair'],
    note: 'глубже стула, с подлокотниками и мягкой спинкой. В него садятся «утонув», а не сидят ровно.',
    size: { w: 0.85, h: 1.05, d: 0.85 },
    checks: [
      { field: 'seatHeight', min: 0.36, max: 0.48, why: 'сиденье ниже стула: в кресле полулежат' },
      { field: 'seatDepth', min: 0.48, max: 0.68, why: 'глубина кресла больше стула — ноги вытягиваются' },
      { field: 'backrestHeight', min: 0.35, max: 0.75, why: 'спинка кресла доходит до плеч' },
    ],
    parts: ['seat', 'backrest', 'legs'],
  },
  {
    id: 'table',
    title: 'стол',
    keys: ['стол', 'table', 'столешниц'],
    note: 'плоская столешница на высоте, где удобно есть и работать, и пусто под ней. Сплошная тумба по всей площади — это не стол.',
    size: { w: 1.2, h: 0.75, d: 0.8 },
    checks: [
      { field: 'topHeight', min: 0.62, max: 0.82, why: 'высота столешницы: выше — не достать локтями, ниже — не подлезть коленями' },
      { field: 'legClearance', min: 0.50, max: 0.78, why: 'под столешницей пусто на высоту колена' },
    ],
    // Может быть только столешница: её просят отдельно и делают деталью
    // сборки. Тогда стол — это одна плита, и требовать ножки нельзя.
    allowPartial: { 'top': 'столешница без ножек — законная деталь, если её просили отдельно' },
    parts: ['top', 'legs'],
  },
  {
    id: 'mug',
    title: 'кружка',
    keys: ['кружк', 'чашк', 'mug', 'cup'],
    note: 'полый цилиндр с ручкой, высота примерно втрое больше ширины. Из неё пьют, а не едят с неё.',
    size: { w: 0.09, h: 0.10, d: 0.08 },
    checks: [
      { field: 'heightWidthRatio', min: 0.8, max: 1.8, why: 'кружка выше, чем шире: плоская посудина — это тарелка' },
      { field: 'wallHollow', min: 0.5, max: 0.95, why: 'внутри пусто: объём меньше габарита' },
    ],
    parts: ['body', 'handle'],
  },
  {
    id: 'sword',
    title: 'меч',
    keys: ['меч', 'sword', 'клинок', 'blade'],
    note: 'длинный плоский клинок, короткая рукоять, гарда между ними. Держат за рукоять — значит она по руке.',
    size: { w: 0.12, h: 1.0, d: 0.03 },
    checks: [
      { field: 'bladeToHandle', min: 4, max: 16, why: 'клинок в 4–16 раз длиннее рукояти' },
      { field: 'bladeThickness', min: 0.003, max: 0.03, why: 'клинок тонкий: толстый читается как доска' },
    ],
    parts: ['blade', 'guard', 'grip'],
  },
  {
    id: 'house',
    title: 'дом',
    keys: ['дом', 'house', 'здан', 'изб'],
    note: 'коробка с покатой крышей, окна на уровне глаз, вход с земли. Плоская плита сверху — это не крыша.',
    size: { w: 8, h: 6, d: 8 },
    checks: [
      { field: 'roofPitch', min: 0.12, max: 0.7, why: 'крыша поднята над стенами: плоская крыша — коробка' },
    ],
    parts: ['walls', 'roof'],
  },
  {
    id: 'car',
    title: 'машина',
    keys: ['машин', 'автомобил', 'car '],
    note: 'низкая и длинная: длина вдвое больше ширины, высота меньше ширины. Колёса по углам.',
    size: { w: 1.8, h: 1.5, d: 4.4 },
    checks: [
      { field: 'lengthToWidth', min: 1.9, max: 3.0, why: 'длина вдвое больше ширины — иначе это шкаф на колёсах' },
      { field: 'heightToWidth', min: 0.65, max: 1.05, why: 'машина ниже, чем шире' },
    ],
    parts: ['body', 'wheels'],
  },
  {
    id: 'bottle',
    title: 'бутылка',
    keys: ['бутылк', 'bottle', 'флакон'],
    note: 'тело, сужение и горлышко. Стоит на донышке, а не лежит.',
    size: { w: 0.08, h: 0.28, d: 0.08 },
    checks: [
      { field: 'heightWidthRatio', min: 2.2, max: 5.0, why: 'бутылка втрое-вчетверо выше своей ширины' },
      { field: 'wallHollow', min: 0.3, max: 0.95, why: 'внутри пусто: это сосуд, а не столбик' },
    ],
    parts: ['body', 'neck'],
  },
  {
    id: 'lamp',
    title: 'лампа',
    keys: ['ламп', 'lamp', 'светильник', 'торшер'],
    note: 'основание, стойка и абажур сверху. Светит вниз, на стол, а не в потолок.',
    size: { w: 0.3, h: 0.5, d: 0.3 },
    checks: [
      { field: 'baseRatio', min: 0.18, max: 0.5, why: 'основание шире стойки — иначе лампа падает' },
    ],
    parts: ['base', 'stem', 'shade'],
  },
]);

/* Что должно быть у предмета — человеческим языком, без чисел.
   Именно этого не хватает модели: не «сделай box 0.45», а «у стула есть
   спинка, иначе это табурет». */
export function subjectGuide(id) {
  const s = SUBJECTS.find((x) => x.id === id) || null;
  if (!s) return null;
  return {
    id: s.id,
    title: s.title,
    asPersonSeesIt: s.note,
    size: { ...s.size },
    mustHave: [...s.parts],
    checks: s.checks.map((c) => ({ field: c.field, what: c.why, range: [c.min, c.max] })),
  };
}

/** Узнать предмет по тексту задачи. Длинное совпадение важнее короткого. */
export function guessSubject(text) {
  const t = String(text || '').toLowerCase();
  if (!t.trim()) return null;
  let best = null;
  let bestLen = 0;
  for (const s of SUBJECTS) {
    for (const k of s.keys) {
      if (t.includes(k) && k.length > bestLen) {
        best = s.id;
        bestLen = k.length;
      }
    }
  }
  return best;
}

/** Размеры предмета как ориентир для build.primitive. */
export function subjectSize(id) {
  const s = SUBJECTS.find((x) => x.id === id);
  return s ? { ...s.size } : null;
}

/* ────────────────────────── Проверка по числам ──────────────────────────

   Здесь движок говорит то, что человек видит сразу: «это не стул».

   Проверка нарочно снисходительная: задача — поймать грубую ошибку (нет
   спинки, ножки вдвое короче, кружка плоская), а не спорить о сантиметрах.
   Строгая проверка мешала бы делать стилизованные и детские вещи.

   Что берём из probeMesh: габарит, объём, число кусков и профиль заполнения
   по высоте. Профиль — ключ ко всему: по нему видно, где сиденье, где
   столешница и есть ли спинка, — по массе, а не по догадке. */

/* Где сиденье и где верх спинки — по ТОЧНЫМ горизонтальным площадкам.
 *
 * Почему не по слоям. Слой — это 6–7 см, и сиденье толщиной 4 см в него не
 * влезает аккуратно: верх уезжает на полслоя, и настоящий стул показывает
 * сиденье на 53 см вместо 49. А площадка — это конкретная грань на конкретной
 * высоте: у стула видно и низ сиденья (0.45), и верх (0.49), и верх спинки
 * (1.065). Точность получается сантиметровая, и проверка перестаёт врать.
 *
 * Слои остаются для формы профиля (есть ли масса над сиденьем, пусто ли под
 * столешницей), площадки — для высот. */
function estimateSeat(probe) {
  const prof = probe.profile || {};
  const platforms = Array.isArray(prof.platforms) ? prof.platforms.slice() : [];
  const flat = Array.isArray(prof.flat) ? prof.flat : null;
  const side = Array.isArray(prof.side) ? prof.side : null;
  const h = Number(probe.profileHeight) || Number(probe.size && probe.size.y) || 0;
  if (!platforms.length || !h) return null;
  const maxArea = Math.max(...platforms.map((p) => p.area));
  if (maxArea <= 0) return null;
  // Сиденье/столешница — крупная площадка ниже 78% высоты. Выше — крыша.
  // Граница «ниже 78% высоты» отсекает крышу и абажур, но она же отсекала
  // столешницу у высокого стола (0.79H при ножках до пола) и сиденье у
  // табурета. Поэтому площадка считается опорной, если она либо ниже 78%,
  // либо просто крупная: крыша и абажур по площади заметно меньше столешницы,
  // а настоящая рабочая поверхность — самая большая грань предмета.
  const candidates = platforms.filter((p) => p.area >= maxArea * 0.3 && (p.y <= h * 0.78 || p.area >= maxArea * 0.6));
  if (!candidates.length) return null;
  const seat = candidates.reduce((a, b) => (b.area > a.area ? b : a));
  // Где именно садится человек: у стула видно и низ сиденья (0.45), и верх
  // (0.49). Сиденьем считается ВЕРХ площадки — та грань, на которую садятся.
  // Берём самую высокую из площадок той же толщины, что и найденная: у
  // столешницы толщиной 8 см их две, и обе — одна поверхность.
  const sameSlab = platforms.filter((p) => p.y >= seat.y && p.y <= seat.y + 0.10 && p.area >= seat.area * 0.8);
  const seatTop = sameSlab.length ? sameSlab.reduce((a, b) => (b.y > a.y ? b : a)) : seat;
  const seatHeight = seatTop.y;
  const above = platforms.filter((p) => p.y > seatHeight + 0.03);
  const topPlatform = above.length ? above.reduce((a, b) => (b.y > a.y ? b : a)) : null;
  // Масса над сиденьем по слоям — нужна как признак «это не табурет».
  const n = flat ? flat.length : 0;
  const bandH = n ? h / n : 0;
  let aboveMass = 0;
  let allMass = 0;
  if (side && side.length === n) {
    for (let i = 0; i < n; i++) {
      allMass += side[i];
      if ((i + 1) * bandH > seatHeight + 0.03) aboveMass += side[i];
    }
  }
  return {
    seatHeight: Number(seatHeight.toFixed(4)),
    seatArea: Number(seat.area.toFixed(5)),
    // Спинка считается от ВЕРХА сиденья: сиденье может быть толстым, и его
    // низ — не то место, от которого человек меряет спинку.
    backrestHeight: topPlatform ? Number((topPlatform.y - seatHeight).toFixed(4)) : 0,
    hasSomethingAbove: above.length > 0,
    aboveShare: allMass > 0 ? Number((aboveMass / allMass).toFixed(4)) : 0,
    topY: topPlatform ? Number(topPlatform.y.toFixed(4)) : null,
  };
}

function shareOfTop(bands, share = 0.15) {
  const n = bands.length;
  if (!n) return 0;
  const from = Math.floor(n * (1 - share));
  let sum = 0;
  let all = 0;
  for (let i = 0; i < n; i++) {
    all += bands[i];
    if (i >= from) sum += bands[i];
  }
  return all > 0 ? sum / all : 0;
}

/** Где «сиденье»: граница, выше которой масса резко падает. */
function estimateSeatHeight(probe) {
  const bands = Array.isArray(probe.heightProfile) ? probe.heightProfile : null;
  const h = Number(probe.size && probe.size.y) || 0;
  if (!bands || !bands.length || !h) return null;
  const max = Math.max(...bands);
  if (max <= 0) return null;
  // Идём снизу: пока слой загружен хотя бы на 35% от самого плотного, это
  // «тело» предмета. Первый слой ниже порога — над ним начинается спинка или
  // пустота. Так находится верх сиденья у стула и столешница у стола.
  const limit = max * 0.35;
  let lastLoaded = -1;
  for (let i = 0; i < bands.length; i++) if (bands[i] >= limit) lastLoaded = i;
  if (lastLoaded < 0) return null;
  return { seatHeight: Number(((lastLoaded + 1) / bands.length * h).toFixed(4)), height: h, topShare: shareOfTop(bands) };
}

/**
 * Сверить модель с предметом.
 *
 * @param {string} subjectId — из guessSubject()
 * @param {object} probe — ответ build.probe (size, volume, islands, heightProfile)
 * @param {object} [extras] — { partCount, materials } из других инструментов
 */
export function checkSubject(subjectId, probe = {}, extras = {}) {
  const s = SUBJECTS.find((x) => x.id === subjectId);
  if (!s) return null;
  const size = probe.size || {};
  const w = Number(size.x) || 0;
  const h = Number(size.y) || 0;
  const d = Number(size.z) || 0;
  const volume = Number(probe.volume) || 0;
  const boxVolume = Math.max(1e-9, w * h * d);
  const fill = volume / boxVolume;
  const bands = Array.isArray(probe.heightProfile) ? probe.heightProfile : null;
  const exact = Boolean(probe.profile && (probe.profile.flat || probe.profile.side));
  const checks = [];
  const fixes = [];

  const add = (field, ok, what, got, range, unknownReason = '') => {
    checks.push({
      field,
      ok: ok === null ? null : Boolean(ok),
      what,
      got: Number.isFinite(got) ? Number(got.toFixed(3)) : null,
      range,
      ...(unknownReason ? { unknownReason } : {}),
    });
    return ok;
  };

  for (const c of s.checks) {
    switch (c.field) {
      case 'heightWidthRatio': {
        const ratio = w > 0 ? h / w : 0;
        const ok = add(c.field, ratio >= c.min && ratio <= c.max, c.why, ratio, [c.min, c.max]);
        if (!ok) {
          fixes.push(ratio < c.min
            ? `слишком приплюснуто: высота ${(h * 100).toFixed(0)} см при ширине ${(w * 100).toFixed(0)} см. Вытяни по высоте примерно до ${(w * c.min).toFixed(2)} м`
            : `слишком вытянуто: высота ${(h * 100).toFixed(0)} см при ширине ${(w * 100).toFixed(0)} см. Сожми до ${(w * c.max).toFixed(2)} м или расширь`);
        }
        break;
      }
      case 'lengthToWidth': {
        const ratio = w > 0 ? d / w : 0;
        const ok = add(c.field, ratio >= c.min && ratio <= c.max, c.why, ratio, [c.min, c.max]);
        if (!ok) fixes.push(`длина ${d.toFixed(2)} м при ширине ${w.toFixed(2)} м — это не ${s.title}: настоящий длиннее ширины в ${c.min}–${c.max} раза`);
        break;
      }
      case 'heightToWidth': {
        const ratio = w > 0 ? h / w : 0;
        const ok = add(c.field, ratio >= c.min && ratio <= c.max, c.why, ratio, [c.min, c.max]);
        if (!ok) fixes.push(`высота ${h.toFixed(2)} м при ширине ${w.toFixed(2)} м: настоящий ${s.title} ниже, чем шире`);
        break;
      }
      case 'wallHollow': {
        const hollow = 1 - fill;
        const ok = add(c.field, hollow >= c.min && hollow <= c.max, c.why, hollow, [c.min, c.max]);
        if (!ok) {
          fixes.push(hollow < c.min
            ? `внутри монолит (заполнено ${(fill * 100).toFixed(0)}% габарита). Выдолби полость: build.boolean вычитанием внутреннего объёма`
            : 'стены почти нулевой толщины: такая посуда не держит форму, оставь 2–5 мм');
        }
        break;
      }
      case 'seatHeight':
      case 'topHeight': {
        const est = estimateSeat(probe);
        if (!est) {
          // Площадки не нашлось — это не «не смогли измерить», а «сиденья
          // нет»: у стула, стола, кресла оно есть всегда, это плоская грань.
          add(c.field, false, c.why, NaN, [c.min, c.max]);
          fixes.push(`сиденья/столешницы не нашлось: нет ни одной горизонтальной площадки. У ${s.title} она есть — это то, на что садятся или ставят`);
          break;
        }
        const ok = add(c.field, est.seatHeight >= c.min && est.seatHeight <= c.max, c.why, est.seatHeight, [c.min, c.max]);
        if (!ok) {
          fixes.push(est.seatHeight < c.min
            ? `сиденье/верх на ${(est.seatHeight * 100).toFixed(0)} см — низко. Подними до ${(c.min * 100).toFixed(0)}–${(c.max * 100).toFixed(0)} см`
            : `сиденье/верх на ${(est.seatHeight * 100).toFixed(0)} см — высоко. Опусти до ${(c.min * 100).toFixed(0)}–${(c.max * 100).toFixed(0)} см`);
        }
        break;
      }
      case 'seatDepth': {
        // Глубина сиденья — это глубина модели, если сиденье и есть основной
        // объём. У стула со спинкой глубина чуть больше сиденья — это нормально.
        const ok = add(c.field, d >= c.min && d <= c.max, c.why, d, [c.min, c.max]);
        if (!ok) fixes.push(d < c.min ? `глубина ${(d * 100).toFixed(0)} см — узко: человек съедет` : `глубина ${(d * 100).toFixed(0)} см — ноги не согнуть, уменьши`);
        break;
      }
      case 'backrestHeight': {
        // Спинка = то, что выше сиденья. Считаем по профилю.
        const est = estimateSeat(probe);
        if (!est) {
          add(c.field, false, c.why, NaN, [c.min, c.max]);
          fixes.push('не видно ни сиденья, ни спинки: модель без горизонтальных площадок — это не мебель');
          break;
        }
        // Высота того, что стоит над сиденьем. Меряем по САМОЙ ВЫСОКОЙ точке:
        // у стула это верх спинки на 0.88, у табурета — ничего.
        const back = est.backrestHeight || 0;
        const hasMassUp = Boolean(est.hasSomethingAbove);
        const ok = add(c.field, hasMassUp && back >= c.min && back <= c.max, c.why, back, [c.min, c.max]);
        if (!ok) {
          fixes.push(back < c.min
            ? `над сиденьем всего ${(back * 100).toFixed(0)} см — это табурет, а не ${s.title}. Добавь спинку высотой ${(c.min * 100).toFixed(0)}–${(c.max * 100).toFixed(0)} см от сиденья`
            : `над сиденьем ${(back * 100).toFixed(0)} см — это уже не спинка, а перегородка. Срежь до ${(c.max * 100).toFixed(0)} см от сиденья`);
        }
        break;
      }
      case 'legClearance': {
        // Пустота под столешницей: в нижней половине материала должно быть
        // мало (ножки), а не сплошная тумба. Меряем по горизонтальным
        // площадкам: у тумбы внизу есть дно, у стола — нет.
        const prof = probe.profile || {};
        const flatBands = Array.isArray(prof.flat) ? prof.flat : null;
        if (!flatBands || !flatBands.length) {
          add(c.field, null, c.why, NaN, [c.min, c.max], 'пустоту под столешницей не измерили: нет профиля по высоте');
          break;
        }
        const half = Math.max(1, Math.floor(flatBands.length * 0.5));
        let underArea = 0;
        let allArea = 0;
        for (let i = 0; i < flatBands.length; i++) {
          allArea += flatBands[i];
          if (i < half) underArea += flatBands[i];
        }
        const under = allArea > 0 ? underArea / allArea : 0;
        const ok = add(c.field, under <= 0.4, c.why, under, [0, 0.4]);
        if (!ok) fixes.push(`под столешницей сплошная масса (${(under * 100).toFixed(0)}% веса) — это тумба. Оставь четыре ножки, иначе за ${s.title} не сесть`);
        break;
      }
      case 'bladeToHandle': {
        const ratio = w > 0 ? h / w : 0;
        const ok = add(c.field, ratio >= c.min && ratio <= c.max, c.why, ratio, [c.min, c.max]);
        if (!ok) fixes.push(`высота ${(h * 100).toFixed(0)} см при ширине ${(w * 100).toFixed(0)} см — пропорции не меча. Клинок длинный и узкий, рукоять короткая`);
        break;
      }
      case 'bladeThickness': {
        const t = Math.min(w, d);
        const ok = add(c.field, t >= c.min && t <= c.max, c.why, t, [c.min, c.max]);
        if (!ok) fixes.push(t > c.max ? `толщина ${(t * 1000).toFixed(0)} мм — это доска. Клинок 4–20 мм` : 'клинок тоньше 3 мм — при печати развалится');
        break;
      }
      case 'roofPitch': {
        const prof = probe.profile || {};
        const sideBands = Array.isArray(prof.side) ? prof.side : null;
        if (!sideBands || !sideBands.length) {
          add(c.field, null, c.why, NaN, [c.min, c.max], 'крышу не измерили: нет профиля по высоте');
          break;
        }
        const widest = Math.max(...sideBands);
        const n = sideBands.length;
        // «Крыша» — это часть высоты ВЫШЕ самой широкой полосы: у ската над
        // стенами остаётся заметная доля высоты (0.4), у плиты, положенной на
        // стены, — тонкая кромка (0.07). Плюс силуэт кверху обязан сужаться,
        // иначе это коробка. Раньше хватало 2% любой неровности, и плита
        // проходила как скат; а до этого профиль брали не тот, и не проходил
        // НИ ОДИН дом.
        const peakFirst = sideBands.indexOf(widest);
        const roofShare = n > 1 ? (n - 1 - peakFirst) / (n - 1) : 0;
        const narrows = sideBands[n - 1] < widest * 0.6;
        const slope = narrows ? roofShare : 0;
        const ok = add(c.field, slope >= c.min && slope <= c.max, c.why, Number(slope.toFixed(3)), [c.min, c.max]);
        if (!ok) fixes.push(narrows
          ? `крыша занимает ${(roofShare * 100).toFixed(0)}% высоты: подними скаты над стенами примерно до ${(c.min * 100).toFixed(0)}–${(c.max * 100).toFixed(0)}% высоты дома`
          : 'сверху сплошная плита: это не скат. Подними центр крыши над краями — build.primitive roof или два наклонных box');
        break;
      }
      case 'baseRatio': {
        const ratio = h > 0 ? Math.min(w, d) / h : 0;
        const ok = add(c.field, ratio >= c.min && ratio <= c.max, c.why, ratio, [c.min, c.max]);
        if (!ok) fixes.push('основание узкое для такой высоты — лампа упадёт. Расширь подставку');
        break;
      }
      default:
        break;
    }
  }

  // Детали, которых не видно числами: говорим честно «не проверили».
  const missingParts = [];
  const unverified = [];
  const seat = estimateSeat(probe);
  // Деталь, которую разрешено делать отдельно (столешница без ножек), не
  // считается отсутствующей: за неё не наказываем.
  const allowedPartial = s.allowPartial || {};
  for (const part of s.parts) {
    if (allowedPartial[part]) {
      unverified.push(part);
      continue;
    }
    if (part === 'backrest' && seat) {
      const hasUp = (seat.aboveShare ?? 0) > 0.10 && (seat.backrestHeight || 0) > 0.06;
      if (!hasUp) missingParts.push(part);
    } else if (part === 'roof' && exact) {
      // Крыша есть, если верх силуэта СХОДИТСЯ к коньку: у ската верхняя
      // полоса заметно уже самой широкой, у коробки или плиты сверху — такая
      // же, как посередине. Раньше здесь брали probe.heightProfile, поля с
      // таким именем в отчёте нет вовсе, поэтому bands всегда был пустым и
      // ЛЮБОЙ дом объявлялся «без крыши» — даже правильный. Теперь берём
      // настоящий профиль сбоку и смотрим на сужение вверх: 0.44 у ската
      // против 1.0 у плиты.
      // Полоса ровно под коньком: у ската она уже самой широкой, у плиты,
      // положенной на стены, — такая же. Берём именно НИЗ верхней полосы, а
      // не конёк: конёк тонкий у любой крыши, и по нему плита выглядит как
      // скат (проверено: плита 0.4 м проходила как «крыша»).
      const side = probe.profile && Array.isArray(probe.profile.side) ? probe.profile.side : null;
      const widest = side ? Math.max(...side) : 0;
      const near = side && side.length > 1 ? side[Math.ceil(side.length * 0.8)] : 0;
      // Крыша есть, если в верхней половине силуэт где-то сужается: у ската
      // это сбег от карниза к коньку, у плиты — её тонкая кромка над стенами.
      // А вот СКОС (roofPitch) требует, чтобы сужалась вся верхняя часть.
      const narrows = widest > 0 && near > 0.01 && near / widest < 0.6;
      if (!narrows) missingParts.push(part);
    } else if (['handle', 'guard', 'grip', 'wheels', 'neck', 'armrests', 'shade', 'stem', 'base'].includes(part)) {
      unverified.push(part);
    }
  }
  if (missingParts.includes('backrest') && !fixes.some((f) => /спинк/.test(f))) {
    fixes.push('наверху нет массы: спинки нет. Вертикальная панель от сиденья вверх — и это уже стул');
  }
  if (missingParts.includes('roof') && !fixes.some((f) => /крыш/.test(f))) {
    fixes.push('сверху нет массы: крыши нет. Дом без крыши — коробка');
  }

  // Монолит. Сплошная коробка во весь габарит — это не стул и не стол: у них
  // есть пустота между деталями (под сиденьем, под столешницей). Без этой
  // проверки куб 1×1×1 объявлялся «столом с сиденьем на 0 см»: у него и впрямь
  // есть горизонтальная площадка — только это его дно, а не столешница.
  const SOLID = new Set(['chair', 'armchair', 'table', 'mug', 'bottle', 'lamp', 'sword']);
  const solidMass = SOLID.has(s.id) && fill > 0.85 && w > 0 && h > 0 && d > 0;
  if (solidMass) {
    checks.push({
      field: 'solidMass',
      ok: false,
      what: 'сплошной объём без пустоты: у предмета должны быть отдельные детали и промежутки',
      got: Number(fill.toFixed(3)),
      range: [0, 0.85],
    });
    fixes.unshift(`это монолит (заполнено ${(fill * 100).toFixed(0)}% габарита), а не ${s.title}. Собери из деталей: ${s.parts.join(', ')} — между ними должна быть пустота`);
  }

  const failed = checks.filter((c) => c.ok === false);
  // Проверки делятся на две породы. «Форма» — свойство самой детали (кружка
  // выше, чем шире; клинок тонкий). «Сборка» — свойство целого предмета
  // (сиденье на 45 см, пусто под столешницей): они меряются относительно
  // пола, и у отдельной детали, лежащей в начале координат, смысла не имеют.
  // Столешницу просят отдельно — и объявлять её «не тем столом» нельзя.
  const FORM_FIELDS = new Set(['heightWidthRatio', 'lengthToWidth', 'heightToWidth', 'wallHollow', 'bladeThickness']);
  const formFailed = failed.filter((c) => FORM_FIELDS.has(c.field));
  const assemblyFailed = failed.filter((c) => !FORM_FIELDS.has(c.field));
  // Деталь это или провал сборки, решает САМА МОДЕЛЬ, а не доброта проверки.
  // Столешница, которую просят отдельно, — тонкая плита: высота 6–12 см при
  // ширине метра. Стол-тумба — плита во всю высоту стола: это уже попытка
  // сделать целый стол и провал, а не деталь.
  const looksLikeSlab = h > 0 && h <= Math.min(0.18, h * 0.25 + 0.12) && h < w * 0.4;
  const isPart = Boolean(s.allowPartial) && formFailed.length === 0 && assemblyFailed.length > 0
    && missingParts.length === 0 && looksLikeSlab;
  if (isPart) {
    // Это деталь, а не недоделанный предмет: говорим прямо, что именно.
    const allowed = Object.values(s.allowPartial).join('; ');
    return {
      subject: s.id,
      title: s.title,
      asPersonSeesIt: s.note,
      size: { ...s.size },
      mismatch: false,
      isPart: true,
      verdict: `похоже на деталь предмета «${s.title}»: ${allowed}`,
      checks: checks.map((c) => (c.ok === false ? { ...c, note: 'к детали не относится: это мера целого предмета' } : c)),
      missingParts,
      unverifiedParts: unverified,
      measured: {
        width: Number(w.toFixed(3)),
        height: Number(h.toFixed(3)),
        depth: Number(d.toFixed(3)),
        fill: Number(fill.toFixed(3)),
        volume: Number(volume.toFixed(4)),
      },
      fixes: [],
      honest: 'Модель проверена как деталь, а не как целый предмет: высоты относительно пола здесь не проверяются.',
    };
  }
  const mismatch = failed.length > 0 || missingParts.length > 0;
  const verdict = mismatch
    ? `не похоже на ${s.title}: ${[...failed.map((c) => c.what), ...missingParts.map((p) => `нет детали ${p}`)].join('; ')}`
    : `похоже на ${s.title}: ${checks.filter((c) => c.ok === true).map((c) => c.what).join('; ') || 'грубых расхождений нет'}`;

  return {
    subject: s.id,
    title: s.title,
    asPersonSeesIt: s.note,
    size: { ...s.size },
    mismatch,
    verdict,
    checks,
    missingParts,
    unverifiedParts: unverified,
    measured: {
      width: Number(w.toFixed(3)),
      height: Number(h.toFixed(3)),
      depth: Number(d.toFixed(3)),
      fill: Number(fill.toFixed(3)),
      volume: Number(volume.toFixed(4)),
    },
    // Что сделать, чтобы стало похоже. По одной правке на пункт, без воды.
    fixes,
    honest: unverified.length
      ? `числами не проверяется: ${unverified.join(', ')} — на это нужен снимок и взгляд человека`
      : 'всё, что можно было измерить, измерено',
  };
}
