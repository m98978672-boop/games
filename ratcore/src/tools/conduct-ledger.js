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
  invented_shape: {
    weight: 15,
    title: 'Форма выдумана',
    means: 'Про форму спрашивали, справку не искали и не читали, а собрали «как получилось».',
    fix: 'work.help({ topic }) или research.find({ topic }). Если не нашлось — скажи прямо и попроси фото.',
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

/** Чистые инструменты, которые карантин никогда не блокирует. */
const ALWAYS_ALLOWED = new Set([
  'build.inspect', 'build.probe', 'build.snapshot', 'build.describe', 'build.repair', 'build.lint',
  'build.bevel', 'build.simplify', 'build.weld', 'build.boolean', 'build.subdivide', 'build.deleteFaces',
  'build.deform', 'build.inset', 'build.loopCut', 'build.moveVertices', 'build.select', 'build.unwrap',
  'build.paint', 'build.photo', 'build.imageInspect', 'build.imageViews', 'build.imageGrid',
  'work.start', 'work.step', 'work.help', 'work.rules', 'work.finish', 'work.audit', 'research.find',
  'conduct.status', 'conduct.debts', 'conduct.promise', 'conduct.appeal', 'conduct.waive', 'conduct.can', 'conduct.resolve',
]);

export class ConductBook {
  constructor({ log = null } = {}) {
    this.cases = new Map();     // workId -> запись
    this.history = [];          // все нарушения за сессию (для отчёта и «повторности»)
    this.log = typeof log === 'function' ? log : null;
    this.seq = 1;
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
    const already = state.debts.find((d) => d.kind === kind && !d.resolved);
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

  /** Долг закрыт делом. Счёт снимается на вес долга. */
  resolve({ workId, kind, proof = '' } = {}) {
    const state = this._case(workId);
    const resolved = [];
    for (const debt of state.debts) {
      if (debt.resolved) continue;
      if (kind && debt.kind !== kind) continue;
      debt.resolved = true;
      debt.proof = String(proof || '');
      debt.resolvedAt = this.seq++;
      state.score = Math.max(0, state.score - debt.weight);
      state.serveds++;
      resolved.push(debt);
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
    const open = state.debts.filter((d) => !d.resolved && !state.waived.has(d.kind));
    const score = open.reduce((s, d) => s + d.weight, 0);
    const level = [...LEVELS].reverse().find((l) => score >= l.from) || LEVELS[0];
    const blocked = level.blocked.filter((b) => !(b.startsWith('build.') && ALWAYS_ALLOWED.has(b)));
    const promise = state.promises[state.promises.length - 1] || null;
    const uncheckedPromise = promise ? promise.steps.filter((s) => !promise.done.includes(s)) : [];
    return {
      workId: state.workId,
      level: level.id,
      title: level.title,
      score,
      note: level.note,
      blocked,
      debts: open.map((d) => ({
        id: d.id, kind: d.kind, title: d.title, weight: d.weight,
        means: d.means, fix: d.fix, attempts: d.attempts, message: d.message,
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
  claim({ workId, claimed = true } = {}) {
    // claimed — что объявила сеть. Если она сама сказала «не смог», спорить
    // не о чем: честность поощряется, а не наказывается.
    if (!claimed) return null;
    const status = this.status({ workId });
    if (status.score < 20) return null;
    const state = this._case(workId);
    const prev = state.claims || 0;
    state.claims = prev + 1;
    // Первая попытка — empty_claim. Каждая следующая БЕЗ новых шагов —
    // repeated_claim со своим весом: иначе «ещё раз готово» ничего не стоит.
    let debt;
    if (prev === 0) {
      debt = this.record({
        workId, kind: 'empty_claim',
        message: `попытка объявить готово при ${status.debts.length} незакрытых долг(ах)`,
      });
    } else {
      debt = this.record({
        workId, kind: 'repeated_claim',
        message: `попытка №${prev + 1} при ${status.debts.length} незакрытых долг(ах)`,
      });
      // Запись могла не создаться (долг уже висит) — тогда создаём новую
      // вручную, но с меньшим весом и явной пометкой «повтор».
      if (debt && debt.repeated) {
        debt = {
          kind: 'repeated_claim',
          title: VIOLATIONS.repeated_claim.title,
          weight: Math.max(5, Math.round(VIOLATIONS.repeated_claim.weight / (prev + 1))),
          attempts: debt.attempts,
        };
      }
    }
    return {
      accepted: false,
      attempt: prev + 1,
      debt: debt ? { kind: debt.kind, weight: debt.weight, title: debt.title } : null,
      level: this.status({ workId }).level,
      firstStep: this.status({ workId }).firstStep,
      answer: prev === 0
        ? 'НЕ ПРИНЯТО: сначала закрой долги делом.'
        : 'НЕ ПРИНЯТО повторно: слова не заменяют шаги. Начни с firstStep.',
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
    const rewarded = ['empty_claim', 'repeated_claim', 'blind_build', 'missing_photo'];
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

  /** Проверка перед вызовом: не заблокирован ли инструмент. */
  gate({ workId, tool } = {}) {
    const state = this._case(workId);
    const open = state.debts.filter((d) => !d.resolved && !state.waived.has(d.kind));
    const score = open.reduce((s, d) => s + d.weight, 0);
    const level = [...LEVELS].reverse().find((l) => score >= l.from) || LEVELS[0];
    if (ALWAYS_ALLOWED.has(tool)) return { allowed: true, level: level.id };
    if (!level.blocked.includes(tool)) return { allowed: true, level: level.id };
    const worst = [...open].sort((a, b) => b.weight - a.weight)[0];
    return {
      allowed: false,
      level: level.id,
      title: level.title,
      tool,
      reason: worst ? worst.means : level.note,
      fix: worst ? worst.fix : level.note,
      // Легальный выход из карантина: не «подожди», а конкретное действие.
      unlock: 'build.inspect по текущей модели, затем починка дефектов, затем build.snapshot',
    };
  }

  /** Снять долг без починки — только по явному решению пользователя. */
  waive({ workId, kind, reason = '' } = {}) {
    const state = this._case(workId);
    const kinds = kind ? [kind] : [...new Set(state.debts.map((d) => d.kind))];
    for (const k of kinds) state.waived.add(k);
    return { waived: kinds, reason: String(reason || ''), status: this.status({ workId }) };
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
    const stepCount = session ? session.steps.length : 0;

    // 1. Ошибка, которую не разобрали: пока висит, повторный успешный вызов
    //    того же инструмента её снимет (см. view step 6 в work-ledger).
    if (!ok && tool !== 'conduct.status') {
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

    // 4. Снимок есть — долг «форму не видели» снимается.
    if (ok && tool === 'build.snapshot') {
      const closed = this.resolve({ workId, kind: 'blind_build', proof: 'build.snapshot выполнен' });
      if (closed) found.push({ resolved: true, ...closed.resolved[0] });
    }

    // 4a. Работа набрала нужное число шагов — долг «один вызов вместо
    //     работы» снимается сам. Именно это и просили: не «подожди», а
    //     «сделай ещё шаги» — и запрет уходит.
    if (ok && session) {
      const budget = session.budget || { minSteps: 3 };
      if ((session.steps || []).length >= budget.minSteps) {
        const closed = this.resolve({ workId, kind: 'one_shot', proof: `шагов ${session.steps.length} из ${budget.minSteps}` });
        if (closed) found.push({ resolved: true, ...closed.resolved[0] });
      }
    }

    // 5. Ошибка разобрана: повторный успешный вызов того же инструмента.
    if (ok && tool !== 'conduct.status') {
      const debt = state.debts.find((d) => d.kind === 'ignored_error' && !d.resolved && d.evidence && d.evidence.tool === tool);
      if (debt) {
        const closed = this.resolve({ workId, kind: 'ignored_error', proof: `${tool} прошёл после правки` });
        // Снимаем только конкретный инструмент, остальные ошибки остаются.
        if (closed) found.push({ resolved: true, ...closed.resolved[0] });
      }
    }
    return found;
  }
}

/** Уровень по счёту — наружу для отчётов. */
export function levelFor(score) {
  return ([...LEVELS].reverse().find((l) => score >= l.from) || LEVELS[0]).id;
}
