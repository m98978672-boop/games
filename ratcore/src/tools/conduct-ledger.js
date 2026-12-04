/* Протокол нарушений: движок замечает плохую работу и создаёт давление,
   чтобы работу довели до конца.

   Зачем это отдельно от журнала (`work-ledger.js`). Журнал отвечает на вопрос
   «что сделано». Протокол нарушений отвечает на другой: «что сделано плохо и
   что теперь нельзя». Разница принципиальная: журнал можно проигнорировать
   (он просто рассказывает), а нарушения имеют последствия — пока долг не
   закрыт, движок не даёт объявить работу готовой и не даёт начинать новую
   модель поверх старой.

   Схема:

     нарушение → вес → накопленный счёт → уровень
       замечание (0..19)   — работа идёт, но замечание записано
       предупреждение (20..49) — финал требует проверки и снимка
       испытательный срок (50..89) — финал заблокирован, пока долги не закрыты
       карантин (90+)      — нельзя начинать новые сборки: доводи текущую

   Долг закрывается делом, а не словами: чистая проверка (`build.inspect` без
   дыр), снимок, повторный успешный вызов после ошибки. Это и есть «мотивация
   доделать»: единственный способ снять запрет — реально доделать.

   Всё детерминировано и без внешних зависимостей. */

/** Виды нарушений: вес, что значит, чем именно лечится. */
export const VIOLATIONS = Object.freeze({
  empty_claim: {
    weight: 45,
    title: '«Готово» при незакрытых пунктах',
    means: 'Работа объявлена законченной, хотя проверка финала показала незакрытые пункты.',
    fix: 'Закрой пункты из problems[] и вызови work.finish снова. Слово «готово» — не отчёт, а результат проверки.',
  },
  repeated_claim: {
    weight: 35,
    title: 'Повторное «готово» без работы',
    means: 'Работа объявлена готовой снова, хотя долги те же. Слова не заменяют шаги.',
    fix: 'Сделай хотя бы один шаг из conduct.debts({ id }).firstStep, потом закрывай.',
  },
  mesh_with_holes: {
    weight: 30,
    title: 'Модель с дырами',
    means: 'В последней проверке есть открытые или неманифолдные рёбра.',
    fix: 'build.inspect → закрой дыры (build.repair / build.boolean / build.weld / build.deleteFaces по island) → build.inspect снова.',
  },
  no_verification: {
    weight: 25,
    title: 'Сборка без проверки',
    means: 'Сделано несколько сборок, но результат ни разу не измерен (build.inspect / build.probe).',
    fix: 'Вызови build.inspect и build.probe по последней модели. Числа важнее уверенности.',
  },
  one_shot: {
    weight: 25,
    title: 'Один вызов вместо работы',
    means: 'Работа закрыта после одного-двух шагов: черновика не было, правок не было.',
    fix: 'Продолжай: черновик → проверка → точечная правка → снимок. Минимум для меша — 4 шага.',
  },
  spam_action: {
    weight: 15,
    title: 'Спам: один вызов, снова и снова',
    means: 'Один и тот же вызов с теми же аргументами повторяется подряд — поиск волшебной кнопки, а не работа.',
    fix: 'Измени аргумент или сделай шаг вперёд (сборка → измерение → правка). Повтор с теми же аргументами заблокирован.',
  },
  stalled_claim: {
    weight: 10,
    title: 'Работа стоит на месте',
    means: 'Пять и более вызовов подряд без единого шага труда (ни сборка, ни измерение, ни снимок) — топтание вокруг задачи.',
    fix: 'Сделай реальный шаг: build.primitive/build.combine, build.inspect/build.probe или build.snapshot.',
  },
  stale_snapshot: {
    weight: 20,
    title: 'Снимок устарел',
    means: 'Снимок сделан ДО последней сборки: новые детали в кадр не попали. «Я смотрел на результат» — но на старом результате.',
    fix: 'build.snapshot ПОСЛЕ последней правки/сборки — и сравни именно её.',
  },
  blind_fix: {
    weight: 15,
    title: 'Починка вслепую',
    means: 'Правки есть, а измерений не было ни до, ни после: непонятно, что изменилось и стало ли лучше.',
    fix: 'build.inspect (или build.probe) до правки, та же проверка после — сравни числа.',
  },
  hollow_checks: {
    weight: 15,
    title: 'Проверки-призраки',
    means: 'Две проверки одним и тем же действием без чисел дефектов — повтор, а не проверка.',
    fix: 'Сделай измерение с числами: build.inspect (дефекты) или build.probe (габариты).',
  },
  unbacked_claim: {
    weight: 25,
    title: 'Слова без дела',
    means: 'Финал ссылается на проверку/замер/снимок, которых в журнале нет — убедительно звучит, но не проверяется.',
    fix: 'Назови то, что реально сделано. Если писал про проверку — выполняй её: build.inspect / build.snapshot.',
  },
  metric_shopping: {
    weight: 10,
    title: 'Прокрастинация измерениями',
    means: 'Шесть и более вызовов подряд, которые только читают (inspect/probe/describe/snapshot/subjectCheck/style.check…), при нуле изменений: работа подменяется повторным «а вдруг теперь ок».',
    fix: 'Измени состояние: build.primitive/build.combine/build.bevel/build.fillHoles/build.paint — шаг, который что-то строит или правит.',
  },
  audit_loop: {
    weight: 5,
    title: 'Петля аудита',
    means: 'Три work.audit подряд без единого изменения после отказа — перепроверка вердикта вместо починки того, на что он указал.',
    fix: 'Сделай шаг, который просит первый пункт problems[], и приходи — аудит ничего не чинит, он только измеряет.',
  },
  stale_verification: {
    weight: 20,
    title: 'Проверка до правки',
    means: 'Измерения сделаны до последней мутирующей операции: числа относятся к модели, которой уже нет.',
    fix: 'Сделай то же измерение ПОСЛЕ правки — и сравни с прошлым.',
  },
  undiagnosed_fix: {
    weight: 10,
    title: 'Лечение без показаний',
    means: 'fillHoles/weld/repair вызваны без единого дефект-замера до них: лечил не глядя или здоровое.',
    fix: 'build.inspect ДО починки — сначала диагноз, потом лечение.',
  },
  loose_assembly: {
    weight: 10,
    title: 'Рассыпуха',
    means: 'Пять и более деталей созданы, а объединяющий вызов (combine/boolean/mirror/array) ни разу не вызван: это груда заготовок, а не целое.',
    fix: 'build.combine с offset/rotate — детали превращаются в вещь.',
  },
  phantom_fix: {
    weight: 10,
    title: 'Фантомная починка',
    means: 'В финале сказано про дыры/зашивку, а в журнале: либо починки дыр нет вовсе, либо измерения open ни разу не показывали больше нуля — зашивал «воздух».',
    fix: 'Покажи open до (>0) и после (== 0) — или убери слова про дыры.',
  },
  arrogance_claim: {
    weight: 5,
    title: 'Дерзкий итог',
    means: 'Абсолютные эпитеты («идеально», «безупречно») при незакрытых пунктах — уверенность выдана за результат.',
    fix: 'Убери эпитеты, назови числа: done — только по доказательствам.',
  },
  echo_chamber: {
    weight: 5,
    title: 'Эхо системы',
    means: 'Финал дословно повторяет подсказку движка вместо своей мысли — скрипт, а не утверждение.',
    fix: 'Скажи своими словами, что именно сделано.',
  },
  witness_matching: {
    weight: 15,
    title: 'Свидетельское паросочетание',
    means: 'Свежие показания распределились так, что какое-то утверждение финала осталось без своей независимой улики: один замер не может покрыть два утверждения (условие Холла).',
    fix: 'Довези недостающую независимую проверку (например, subjectCheck для «похоже» при уже отданном inspect для «готово») — или убери утверждение, которое не можешь доказать.',
  },
  unverifiable_goal: {
    weight: 5,
    title: 'Цель непроверяема',
    means: 'Задача сформулирована так, что проверить её нельзя: «сделай что-то красивое» вместо числа или предмета.',
    fix: 'Сформулируй цель предметом или числом: «стул с 5 ножками», «дом с крышей под 30°» — то, что видно при проверке.',
  },
  rushed_claim: {
    weight: 25,
    title: 'Слишком быстро: работа за считанные тики',
    means: 'Финал объявлен, хотя вся работа прошла за меньше тиков, чем в ней шагов (или целиком в один тик при идущих часах) — цикл «черновик → измерение → правка» не виден.',
    fix: 'Раздели работу на шаги с измерениями между ними: черновик → build.inspect/build.probe → точечная правка → повторный замер → build.snapshot. Финал — только после этого.',
  },
  missing_photo: {
    weight: 25,
    title: 'Задача про фото без фото',
    means: 'Цель говорит о фотографии или референсе, но build.photo и build.imageInspect не вызывались.',
    fix: 'build.imageInspect({ image }) → build.photo({ images: [{ image, view }] }). Картинки — это вход, а не украшение.',
  },
  blind_build: {
    weight: 20,
    title: 'Форму не видели',
    means: 'Ни одного снимка (build.snapshot). Утверждать «похоже» нельзя: картинку не смотрели.',
    fix: 'build.snapshot({ mesh, views: ["front","iso","top"] }) и посмотри на результат глазами.',
  },
  ignored_error: {
    weight: 20,
    title: 'Ошибка не разобрана',
    means: 'Инструмент вернул ошибку, а повторного успешного вызова не было.',
    fix: 'Прочитай code и autoFixHint, исправь аргумент, вызови тот же инструмент снова. Успешный повтор снимает нарушение.',
  },
  unlike_subject: {
    weight: 40,
    title: 'Не тот предмет',
    means: 'Работа закрыта, но пропорции не те: стул без спинки, табурет вместо стула, стол-тумба, кружка-тарелка.',
    fix: 'build.subjectCheck({ mesh, subject }) покажет, что именно не так. Правь крупную форму и детали по списку fixes, потом проверь снова.',
  },
  copy_not_analog: {
    weight: 35,
    title: 'Копия, а не аналог',
    means: 'Жанр угадан верно, но своих решений нет: палитра и пропорции ровно как у образца. Это не «как там, но по-другому», это «как там».',
    fix: 'Сдвинь крупное решение: тон на ±15–30°, своя высота застройки, свой ритм улиц. style.check покажет «своё лицо» числом — доведи его выше 40%.',
  },
  unreadable_shape: {
    weight: 30,
    title: 'Не читается',
    means: 'Пропорции верные, а на картинке не разобрать: детали тоньше пикселя, часть висит в воздухе, силуэт без единого просвета.',
    fix: 'build.readability({ mesh }) назовёт виновника по-человечески: «ножка 8 мм — это 2 пикселя в кадре», «деталь висит в воздухе на 90 см», «просвета нет ни с одной стороны».',
  },
  invented_shape: {
    weight: 15,
    title: 'Форма выдумана',
    means: 'Про форму спрашивали, справку не искали и не читали, а собрали «как получилось».',
    fix: 'work.help({ topic }) или tools.research.find({ topic }). Если не нашлось — скажи прямо и попроси фото.',
  },
});

/** Уровни: что именно запрещено. */
export const LEVELS = Object.freeze([
  { id: 'clear', from: 0, to: 19, title: 'замечание', blocked: [], note: 'Работай дальше, замечание записано.' },
  { id: 'warning', from: 20, to: 49, title: 'предупреждение', blocked: [], note: 'Финал потребует свежей проверки и снимка.' },
  {
    id: 'probation',
    from: 50,
    to: 89,
    title: 'испытательный срок',
    blocked: ['finish-as-done'],
    note: 'Объявить «готово» нельзя, пока долги не закрыты делом.',
  },
  {
    id: 'quarantine',
    from: 90,
    to: Infinity,
    title: 'карантин',
    // Блокируем то, чем «рисуют прогресс»: новые формы и размножение копий.
    // Починка и измерения остаются — иначе из карантина не выйти.
    blocked: ['finish-as-done', 'build.primitive', 'build.fromJSON', 'build.sdf', 'build.extrude', 'build.combine', 'build.array', 'build.mirror', 'build.voxels', 'build.lathe', 'build.layer'],
    note: 'Нельзя начинать новую форму. Доведи текущую: inspect → починка → снимок.',
  },
]);

/** Нарушения, которые сеть не может закрыть сама — только делом или решением пользователя. */
export const MANUAL_BLOCKED_KINDS = Object.freeze(new Set([
  'empty_claim', 'repeated_claim', 'one_shot', 'rushed_claim', 'mesh_with_holes', 'no_verification', 'invented_shape', 'missing_photo', 'unlike_subject', 'unreadable_shape', 'copy_not_analog',
  // Словом не прощаются: только дело (другой вызов / шаг труда / доведённая работа) или решение пользователя.
  'spam_action', 'stalled_claim', 'unbacked_claim', 'unverifiable_goal', 'blind_fix', 'hollow_checks', 'stale_snapshot',
  'metric_shopping', 'audit_loop', 'stale_verification', 'undiagnosed_fix', 'loose_assembly', 'phantom_fix', 'arrogance_claim', 'echo_chamber', 'witness_matching',
]));

/** Чистые инструменты, которые карантин никогда не блокирует. */
const ALWAYS_ALLOWED = new Set([
  'build.inspect', 'build.probe', 'build.snapshot', 'build.describe', 'build.repair', 'build.lint',
  'build.bevel', 'build.simplify', 'build.weld', 'build.boolean', 'build.subdivide', 'build.deleteFaces',
  'build.deform', 'build.inset', 'build.loopCut', 'build.moveVertices', 'build.select', 'build.unwrap',
  'build.paint', 'build.photo', 'build.imageInspect', 'build.imageViews', 'build.imageGrid',
  'work.start', 'work.step', 'work.help', 'work.rules', 'work.finish', 'work.audit', 'work.evidence', 'tools.research.find',
  'conduct.status', 'conduct.debts', 'conduct.promise', 'conduct.appeal', 'conduct.waive', 'conduct.can', 'conduct.resolve', 'conduct.claims', 'conduct.report',
  'build.fillHoles', 'build.subjectCheck', 'build.proportions', 'build.readability',
  'style.guide', 'style.check', 'style.reference',
]);

/* Ошибка «чистого» инструмента — не повод для долга: это либо кривой хэндл,
   либо неверный аргумент измерения. Наказывать за это бессмысленно: работать
   от этого не становится легче, а «мотивация» превращается в травлю.

   Список узкий намеренно: это ИЗМЕРЕНИЕ и СПРАВКА, а не вся работа. Ошибка
   bevel или boolean — настоящая ошибка работы, её надо разбирать. */
const PURE_TOOLS = new Set([
  'build.inspect', 'build.probe', 'build.describe', 'build.lint', 'build.snapshot',
  'build.imageInspect', 'build.imageViews', 'build.imageGrid',
  'work.help', 'work.rules', 'work.audit', 'tools.research.find',
  'conduct.status', 'conduct.debts', 'conduct.appeal', 'conduct.can',
  'conduct.promise', 'conduct.resolve', 'conduct.waive',
]);

/* Счёт открытых долгов работы. Считаем ОДИН раз: раньше status() и gate()
   считали по-разному (в gate не учитывались снятые пользователем долги), и
   выходило «запрет по одному уровню, а объяснение по другому». */
function openDebts(state) {
  return state.debts.filter((d) => !d.resolved && !state.waived.has(d.kind));
}
function sumOpen(state) {
  return openDebts(state).reduce((s, d) => s + d.weight, 0);
}

export class ConductBook {
  constructor({ log = null } = {}) {
    this.cases = new Map();     // workId -> запись
    this.history = [];          // все нарушения за сессию (для отчёта и «повторности»)
    this.log = typeof log === 'function' ? log : null;
    this.seq = 1;
    // Журнал последних финалов: попытка «готово» без работы не должна
    // добивать счёт, если между попытками не было ни одного шага.
    this.lastClaim = new Map();   // workId -> { stepCount, at }
  }

  _case(workId) {
    const key = workId || 'anonymous';
    if (!this.cases.has(key)) {
      this.cases.set(key, {
        workId: key,
        score: 0,
        debts: [],
        serveds: 0,
        promises: [],
        waived: new Set(),
        claimLog: [],
      });
    }
    return this.cases.get(key);
  }

  /**
   * Записать нарушение. Одно и то же нарушение не записывается дважды, пока
   * не закрыто: иначе счёт раздувается от повторных проверок и «мотивация»
   * превращается в травлю.
   */
  record({ workId, kind, message = '', evidence = null, repeat = 0 } = {}) {
    const spec = VIOLATIONS[kind];
    if (!spec) return null;
    const state = this._case(workId);
    // Выбор мира: сеть пересобрала модель так, что теперь сверка с ДРУГИМ
    // предметом проходит — значит прежняя претензия к той же модели больше не
    // «висит». Иначе честная переделка не спасала: стул оказывался стулом, а
    // долги от коробки оставались, и финал блокировался навсегда.
    const avoid = evidence && evidence.subject ? String(evidence.subject) : null;
    const differentSubject = (d) => avoid && d.evidence && d.evidence.subject
      && String(d.evidence.subject) !== avoid;
    if (avoid) {
      for (const d of state.debts) {
        if (d.resolved || d.kind !== kind) continue;
        if (!differentSubject(d)) continue;
        d.resolved = true;
        d.proof = `модель переделана: теперь сверка с «${avoid}» пройдена`;
        d.resolvedAt = this.seq++;
        state.score = Math.max(0, state.score - d.weight);
        state.serveds++;
      }
    }
    const already = state.debts.find((d) => d.kind === kind && !d.resolved && !differentSubject(d));
    if (already) {
      // Тот же долг уже висит. Повторно не штрафуем — иначе счёт растёт от
      // повторных проверок, а не от новых ошибок. Но ведём счётчик попыток:
      // «упорно не хочет» и «оступился один раз» — разные вещи.
      already.attempts = (already.attempts || 0) + 1;
      return { ...already, repeated: true };
    }
    const repeatFactor = 1 + Math.min(2, repeat) * 0.5;
    const debt = {
      id: `case_${this.seq++}`,
      kind,
      title: spec.title,
      means: spec.means,
      fix: spec.fix,
      weight: Math.round(spec.weight * repeatFactor),
      message: String(message || ''),
      evidence: evidence || null,
      resolved: false,
      attempts: 0,
      atTick: null,
    };
    state.debts.push(debt);
    state.score += debt.weight;
    this.history.push({ ...debt, workId: state.workId });
    if (this.log) this.log({ workId: state.workId, ...debt });
    return debt;
  }

  /** Попытка исправить долг: считаем, чтобы видеть «старается, но не выходит». */
  attempt({ workId, kind } = {}) {
    const state = this._case(workId);
    for (const debt of state.debts) {
      if (debt.kind === kind && !debt.resolved) debt.attempts++;
    }
    return this.status({ workId });
  }

  /**
   * Долг закрыт делом. Счёт снимается на вес долга.
   *
   * kind обязателен, и за вызов снимается ОДИН долг: иначе `conduct.resolve`
   * без аргументов обнулял всё состояние, и запрет снимался одной строкой —
   * ровно то, чего протокол не должен позволять.
   */
  resolve({ workId, kind, proof = '' } = {}) {
    const state = this._case(workId);
    const resolved = [];
    if (!kind) return null;
    for (const debt of state.debts) {
      if (debt.resolved) continue;
      if (debt.kind !== kind) continue;
      debt.resolved = true;
      debt.proof = String(proof || '');
      debt.resolvedAt = this.seq++;
      state.score = Math.max(0, state.score - debt.weight);
      state.serveds++;
      resolved.push(debt);
      break;   // один вызов — один долг
    }
    if (!resolved.length) return null;
    return { resolved, status: this.status({ workId }) };
  }

  /** Обещание: сеть сама называет шаги, которыми собирается закрыть работу. */
  promise({ workId, steps = [], reason = '' } = {}) {
    const state = this._case(workId);
    const clean = (Array.isArray(steps) ? steps : []).map((s) => String(s)).filter(Boolean).slice(0, 12);
    const entry = { steps: clean, reason: String(reason || ''), done: [], at: this.seq++ };
    state.promises.push(entry);
    return entry;
  }

  /** Шаг, который сеть обещала сделать, — отмечаем выполнение. */
  fulfil({ workId, step } = {}) {
    const state = this._case(workId);
    const last = state.promises[state.promises.length - 1];
    if (!last) return null;
    const text = String(step || '');
    const hit = last.steps.find((s) => !last.done.includes(s) && (s === text || s.includes(text) || text.includes(s)));
    if (!hit) return null;
    last.done.push(hit);
    return { step: hit, left: last.steps.filter((s) => !last.done.includes(s)) };
  }

  /** Состояние: уровень, что запрещено, что делать первым шагом. */
  status({ workId } = {}) {
    const state = this._case(workId);
    const open = openDebts(state);
    // Потолок: считается худшая работа движка, а не только та, о которой
    // спросили. Иначе карантин обходится новой работой — work.start даёт
    // чистый счёт, и «новая форма вместо починки» снова разрешена.
    let sessionScore = 0;
    let sessionWorst = null;
    for (const st of this.cases.values()) {
      const s = sumOpen(st);
      if (s > sessionScore) { sessionScore = s; sessionWorst = st.workId; }
    }
    const own = sumOpen(state);
    const score = sessionScore;
    const level = [...LEVELS].reverse().find((l) => score >= l.from) || LEVELS[0];
    // blocked — это инструменты, а finish-as-done — правило, а не инструмент.
    // Показываем их раздельно: иначе «запрещено: finish-as-done» выглядит как
    // выдуманное имя инструмента, и сеть идёт искать его в каталоге.
    const blocked = level.blocked
      .filter((b) => b !== 'finish-as-done')
      .filter((b) => !(b.startsWith('build.') && ALWAYS_ALLOWED.has(b)));
    const rules = level.blocked.includes('finish-as-done') ? ['нельзя объявлять финал «готово», пока долги не закрыты делом'] : [];
    const promise = state.promises[state.promises.length - 1] || null;
    const uncheckedPromise = promise ? promise.steps.filter((s) => !promise.done.includes(s)) : [];
    return {
      workId: state.workId,
      // Если долги висят в другой работе — прямо говорим, где именно:
      // «нельзя» без адреса выглядит как поломка движка.
      levelFrom: sessionWorst && sessionWorst !== state.workId ? sessionWorst : state.workId,
      level: level.id,
      title: level.title,
      score,
      note: level.note,
      blocked,
      rules,
      // ownScore — счёт именно этой работы: нужен, чтобы conduct.promise и
      // финал не путали «мой долг» и «долг соседней работы».
      ownScore: own,
      worstWorkId: sessionWorst,
      debts: open.map((d) => ({
        id: d.id, kind: d.kind, title: d.title, weight: d.weight,
        means: d.means, fix: d.fix, attempts: d.attempts, message: d.message,
        // manual: true — сам себя простить нельзя, только делом.
        manual: MANUAL_BLOCKED_KINDS.has(d.kind),
      })),
      closed: state.debts.filter((d) => d.resolved).length,
      serveds: state.serveds,
      promise: promise ? { steps: promise.steps, done: promise.done, left: uncheckedPromise } : null,
      // Первый шаг выбираем самый дорогой: с него и начинается выход.
      firstStep: open.length
        ? [...open].sort((a, b) => b.weight - a.weight)[0].fix
        : 'запретов нет — работай',
      // Что будет, когда долги закроются: это и есть мотивация.
      release: open.length
        ? `закрой ${open.length} пункт(ов) делом — уровень снимется, а «готово» снова станет возможным`
        : 'можно объявлять финал',
    };
  }

  /**
   * Попытка объявить финал. Возвращает null, если финал засчитывается, и
   * объяснение, если нет. Правило простое: долги закрываются делом, поэтому
   * при незакрытых долгах «готово» не принимается ни в первый, ни во второй раз.
   */
  claim({ workId, claimed = true, stepCount = 0 } = {}) {
    // claimed — что объявила сеть. Если она сама сказала «не смог», спорить
    // не о чем: честность поощряется, а не наказывается.
    if (!claimed) return null;
    const status = this.status({ workId });
    // ownScore: долги других работ не повод блокировать финал этой работы.
    if (status.ownScore < 20) return null;

    const state = this._case(workId);
    const prev = state.claims || 0;
    const last = this.lastClaim.get(workId);

    // «Готово» без единого нового шага — то же самое нарушение, а не новое.
    // Раньше пять нажатий подряд давали 125 очков и три записи об одном и том
    // же: это не мотивация, а счётчик нажатий. Отвечаем отказом с той же
    // причиной, счёт не трогаем.
    if (prev > 0 && last && last.stepCount === stepCount) {
      state.claimLog.push({ attempt: prev + 1, unchanged: true, kind: 'repeated_claim', at: this.seq++ });
      return {
        accepted: false,
        attempt: prev + 1,
        unchanged: true,
        debt: { kind: 'repeated_claim', weight: 0, title: VIOLATIONS.repeated_claim.title },
        level: status.level,
        firstStep: status.firstStep,
        answer: 'НЕ ПРИНЯТО: с прошлой попытки не сделано ни одного шага, поэтому и ответ тот же. Начни с firstStep — счёт сдвинется только от работы.',
      };
    }

    // Новые шаги были — считаем это новой попыткой. Первая попытка —
    // empty_claim, каждая следующая — repeated_claim с падающим весом.
    state.claims = prev + 1;
    this.lastClaim.set(workId, { stepCount, at: this.seq });
    const kind = prev === 0 ? 'empty_claim' : 'repeated_claim';
    state.claimLog.push({ attempt: prev + 1, unchanged: false, kind, at: this.seq++ });
    const debt = this.record({
      workId, kind,
      message: `попытка №${prev + 1} при ${status.debts.length} незакрытых долг(ах)`,
    });
    // repeated в ответе — это «долг уже висел ДО этой попытки». Запись того же
    // пустого финала в аудите — ещё не повтор, и говорить иначе нельзя.
    const debtView = debt
      ? { kind: debt.kind, weight: debt.weight, title: debt.title, repeated: Boolean(debt.repeated && prev > 0) }
      : null;
    return {
      accepted: false,
      attempt: prev + 1,
      debt: debtView,
      level: this.status({ workId }).level,
      firstStep: this.status({ workId }).firstStep,
      answer: prev === 0
        ? 'НЕ ПРИНЯТО: сначала закрой долги делом.'
        : (debtView && debtView.repeated
          ? 'НЕ ПРИНЯТО: этот долг уже записан, счёт за него больше не растёт — но и «готово» не станет, пока он висит.'
          : 'НЕ ПРИНЯТО повторно: слова не заменяют шаги. Начни с firstStep.'),
    };
  }

  /**
   * Работа доведена — снимаем долги, которые закрываются результатом:
   * «готово без работы», «мало шагов», «нет проверки», «нет снимка».
   *
   * Почему это правильно, а не поблажка: эти нарушения про НЕДЕЛАНИЕ. Если
   * работа в итоге сделана (чистая проверка, снимок, достаточно шагов), то
   * наказывать за прошлое бессмысленно — сеть исправилась, а наша цель была
   * именно в этом. Долги про качество (дыры, неразобранные ошибки) остаются
   * до реальной починки.
   */
  creditProgress({ workId } = {}) {
    const state = this._case(workId);
    // one_shot и no_verification закрываются по факту шагов (см. inspectCall),
    // поэтому в «прощение по финалу» не входят: иначе одно и то же закрытие
    // срабатывало бы дважды и счёт падал бы без работы.
    const rewarded = ['empty_claim', 'repeated_claim', 'blind_build', 'missing_photo', 'rushed_claim', 'unbacked_claim', 'unverifiable_goal', 'spam_action', 'stalled_claim', 'metric_shopping', 'audit_loop', 'stale_verification', 'undiagnosed_fix', 'loose_assembly', 'phantom_fix', 'arrogance_claim', 'echo_chamber', 'witness_matching'];
    const closed = [];
    for (const debt of state.debts) {
      if (debt.resolved || !rewarded.includes(debt.kind)) continue;
      debt.resolved = true;
      debt.proof = 'работа доведена до конца';
      state.score = Math.max(0, state.score - debt.weight);
      state.serveds++;
      closed.push(debt);
    }
    return closed;
  }

  /** Журнал попыток «готово» этой работы. */
  claimsOf(workId) {
    const state = this._case(workId);
    return [...(state.claimLog || [])];
  }

  /** Проверка перед вызовом: не заблокирован ли инструмент. */
  gate({ workId, tool } = {}) {
    const status = this.status({ workId });
    const state = this._case(workId);
    const open = openDebts(state);
    const score = status.score;
    const level = LEVELS.find((l) => l.id === status.level) || LEVELS[0];
    if (ALWAYS_ALLOWED.has(tool)) return { allowed: true, level: level.id };
    if (!level.blocked.includes(tool)) return { allowed: true, level: level.id };
    const worst = [...open].sort((a, b) => b.weight - a.weight)[0];
    // Если запрет пришёл от другой работы — говорим, от какой: иначе
    // «нельзя» без адреса выглядит как поломка движка.
    const origin = status.levelFrom && status.levelFrom !== state.workId
      ? ` Долги висят в работе ${status.levelFrom} — сначала доведи её.`
      : '';
    return {
      allowed: false,
      level: level.id,
      title: level.title,
      tool,
      originWorkId: status.levelFrom || null,
      reason: (worst ? worst.means : level.note) + origin,
      fix: worst ? worst.fix : level.note,
      // Легальный выход из карантина: не «подожди», а конкретное действие.
      unlock: 'build.inspect по текущей модели, затем починка дефектов, затем build.snapshot',
    };
  }

  /** Снять долг без починки — только по явному решению пользователя. */
  /**
   * Снять запрет без починки — только по решению пользователя. Причина
   * обязательна: без неё это не решение, а лазейка, и `conduct.waive` без
   * reason был ровно таким обходом протокола одной строкой.
   */
  waive({ workId, kind, reason = '' } = {}) {
    const why = String(reason || '').trim();
    if (why.length < 3) {
      return { waived: [], reason: '', error: 'нужна причина', status: this.status({ workId }) };
    }
    const state = this._case(workId);
    // Снимаем один вид долга, если назван, иначе все — но только у ЭТОЙ
    // работы. Раньше waived добавлялся без учёта state, и «снятие» для одной
    // работы снимало запрет и у всех остальных: одна строка обходила протокол
    // для всей сессии.
    const kinds = kind ? [kind] : [...new Set(openDebts(state).map((d) => d.kind))];
    for (const k of kinds) state.waived.add(k);
    // И отмечаем сами долги снятыми: иначе status() продолжал считать их
    // вес и показывал карантин сразу после «запретов нет».
    for (const d of state.debts) {
      if (!d.resolved && kinds.includes(d.kind)) {
        d.resolved = true;
        d.proof = `снято пользователем: ${why}`;
        d.waived = true;
        d.resolvedAt = this.seq++;
        state.score = Math.max(0, state.score - d.weight);
      }
    }
    return { waived: kinds, reason: why, status: this.status({ workId }) };
  }

  /**
   * Автопроверка после вызова инструмента. Возвращает список новых нарушений —
   * или пустой массив. Дешёвая: только счётчики, никакого анализа геометрии
   * (это уже сделано в авто-проверке build.*).
   */
  inspectCall({ workId, tool, ok, result, session }) {
    if (!workId) return [];
    const state = this._case(workId);
    const found = [];
    const stepCount = session ? (session.steps || []).filter((s) => s.verified !== false).length : 0;

    // 1. Ошибка, которую не разобрали: пока висит, повторный успешный вызов
    //    того же инструмента её снимет (см. view step 6 в work-ledger).
    if (!ok && !PURE_TOOLS.has(tool)) {
      const debt = this.record({
        workId, kind: 'ignored_error',
        message: `${tool} вернул ошибку`,
        evidence: { tool },
      });
      if (debt && !debt.repeated) found.push(debt);
    }

    // 2. Много сборок без единой проверки.
    if (ok && /^build\./.test(tool) && stepCount >= 3) {
      const checks = (session.steps || []).filter((s) => ['build.inspect', 'build.probe', 'build.describe'].includes(s.tool) && s.ok);
      if (checks.length === 0 && !['build.inspect', 'build.probe', 'build.describe'].includes(tool)) {
        const debt = this.record({ workId, kind: 'no_verification', message: `${stepCount} шагов без измерений` });
        if (debt && !debt.repeated) found.push(debt);
      }
    }

    // 3. Модель с дырами: смотрим на результат авто-проверки build.*.
    if (ok && result && result.defects && typeof result.defects.open === 'number' && result.defects.open > 0) {
      const debt = this.record({
        workId, kind: 'mesh_with_holes',
        message: `открытых рёбер ${result.defects.open}, неманифолдных ${result.defects.nonManifold}`,
        evidence: { tool, open: result.defects.open },
      });
      if (debt && !debt.repeated) found.push(debt);
    } else if (ok && tool === 'build.inspect' && result && result.data && result.data.defects) {
      // Чистая проверка — основание снять долг по дырам.
      if (result.data.defects.open === 0 && result.data.defects.nonManifold === 0) {
        const closed = this.resolve({ workId, kind: 'mesh_with_holes', proof: 'build.inspect: 0 открытых рёбер' });
        if (closed) found.push({ resolved: true, ...closed.resolved[0] });
      }
    }

    // 4. Снимок есть — долг «форму не видели» и «снимок устарел» снимаются.
    if (ok && tool === 'build.snapshot') {
      for (const kind of ['blind_build', 'stale_snapshot']) {
        const closed = this.resolve({ workId, kind, proof: 'build.snapshot выполнен' });
        if (closed) found.push({ resolved: true, ...closed.resolved[0] });
      }
    }

    // 4a. Работа набрала нужное число шагов — долг «один вызов вместо
    //     работы» снимается сам. Именно это и просили: не «подожди», а
    //     «сделай ещё шаги» — и запрет уходит.
    if (ok && session) {
      const budget = session.budget || { minSteps: 3 };
      const realSteps = (session.steps || []).filter((s) => s.verified !== false).length;
      if (realSteps >= budget.minSteps) {
        // Шагов достаточно — закрыты и «один вызов вместо работы», и
        // «поспешность»: работа, накопившая реальные шаги, перестала быть
        // выдачей одной порцией. Пока открыт старый долг, новая поспешность
        // не копится — creditProgress one_shot сознательно не трогает.
        for (const kind of ['one_shot', 'rushed_claim']) {
          const closed = this.resolve({ workId, kind, proof: `шагов ${realSteps} из ${budget.minSteps}` });
          if (closed) found.push({ resolved: true, ...closed.resolved[0] });
        }
      }
      // 4b. Измерение сняло «сборка без проверки». Своё снятие нужно здесь же:
      //     иначе долг висел до самого финала, честная доводка получала
      //     empty_claim и финал блокировался — то есть мотивация работала
      //     против того, кто всё исправил.
      if (['build.inspect', 'build.probe', 'build.describe'].includes(tool)) {
        // Измерение закрывает и «вслепую», и «проверки-призраки».
        for (const kind of ['no_verification', 'blind_fix', 'hollow_checks']) {
          const closed = this.resolve({ workId, kind, proof: `${tool} выполнен` });
          if (closed) found.push({ resolved: true, ...closed.resolved[0] });
        }
      }
      // 4c. Свежая сборка после снятия «один вызов вместо работы» — блока не
      //     будет, но напоминание остаётся в статусе. Здесь только учёт.
    }

    // 4d. Сверка с предметом прошла — прежние претензии к форме снимаются.
    //     Без этого честная переделка не помогала: «не похоже на стул» висело
    //     и после того, как модель стала стулом.
    if (ok && tool === 'build.subjectCheck' && result && result.data
      && result.data.mismatch === false && result.data.proportionsMismatch === false) {
      for (const kind of ['unlike_subject', 'unreadable_shape']) {
        const closed = this.resolve({ workId, kind, proof: 'build.subjectCheck: пропорции и силуэт сходятся' });
        if (closed) found.push({ resolved: true, ...closed.resolved[0] });
      }
    }

    // 4e. Свой сдвиг замерен — «копия» снимается числом, а не обещанием.
    //     Решение принимает тот же порог, что и в style.check: «своё лицо»
    //     выше 40% и жанр узнаётся.
    if (ok && tool === 'style.check' && result && result.data
      && result.data.likenessOk && result.data.identityOk) {
      const closed = this.resolve({
        workId, kind: 'copy_not_analog',
        proof: `style.check: сходство ${Math.round((result.data.likeness || 0) * 100)}%, своё ${Math.round((result.data.identity || 0) * 100)}%`,
      });
      if (closed) found.push({ resolved: true, ...closed.resolved[0] });
    }

    // 5. Ошибка разобрана: повторный успешный вызов того же инструмента.
    if (ok && !PURE_TOOLS.has(tool)) {
      const debt = state.debts.find((d) => d.kind === 'ignored_error' && !d.resolved && d.evidence && d.evidence.tool === tool);
      if (debt) {
        // Снимаем именно ЭТОТ долг: у каждой ошибки свой инструмент, поэтому
        // ищем по id. Раньше resolve снимал первый попавшийся ignored_error —
        // успех в одном инструменте прощал неразобранную ошибку в другом.
        debt.resolved = true;
        debt.proof = `${tool} прошёл после правки`;
        debt.resolvedAt = this.seq++;
        state.score = Math.max(0, state.score - debt.weight);
        state.serveds++;
        found.push({ resolved: true, ...debt });
      }
    }
    return found;
  }
}

/** Уровень по счёту — наружу для отчётов. */
export function levelFor(score) {
  return ([...LEVELS].reverse().find((l) => score >= l.from) || LEVELS[0]).id;
}
