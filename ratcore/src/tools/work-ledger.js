/* Честный протокол работы нейросети в движке.

   Проблема, которую решает модуль: сеть получает задачу «сделай кресло»,
   делает один вызов, видит `ok: true` и пишет «готово». Модели нет, форма
   ни на что не похожа, дефектов сотни — но по журналу всё «успешно».

   Здесь журнал устроен так, что «успешно» и «доведено до конца» — разные
   вещи. Каждый шаг записывается; в конце движок сам говорит, что осталось
   несделанным, и требует либо доделать, либо честно сказать «не смог».

   Никаких внешних зависимостей и никакого Math.random: всё по тикам. */

/* Успешный вызов инструмента снимает ПОСЛЕДНЮЮ ошибку ЭТОГО ЖЕ инструмента.
   Проверка идёт по самому журналу, а не по флагу «уже видел этот инструмент»:
   флаг ломался, если тот же инструмент вызывался раньше успешно — тогда
   повтор после правки не снимал ошибку, и вердикт оставался «не обработана».
   Журнал — единственный источник правды. */
function resolveFailureFor(session, toolName) {
  if (!Array.isArray(session.failures) || !session.failures.length) return false;
  for (let i = session.failures.length - 1; i >= 0; i--) {
    if (session.failures[i].tool !== toolName) continue;
    session.failures.splice(i, 1);
    return true;
  }
  return false;
}

/* Отпечаток журнала (печать свежести). Два хэша cyrb53 с разными сидами,
   склеенные в 16 hex. Чистая арифметика, без node:crypto и без сети — бандл
   собирается для браузера, внешние модули туда не доедут. Это не подпись и
   не защита от злого умысла: это fingerprint того, ЧТО было измерено и
   поправлено к моменту финала. Одинаковый журнал — одинаковая печать. */
function cyrb53(str, seed) {
  let h1 = 0xdeadbeef ^ seed, h2 = 0x41c6ce57 ^ seed;
  for (let i = 0; i < str.length; i++) {
    const ch = str.charCodeAt(i);
    h1 = Math.imul(h1 ^ ch, 2654435761);
    h2 = Math.imul(h2 ^ ch, 1597334677);
  }
  h1 = Math.imul(h1 ^ (h1 >>> 16), 2246822507);
  h1 ^= Math.imul(h2 ^ (h2 >>> 13), 3266489909);
  h2 = Math.imul(h2 ^ (h2 >>> 16), 2246822507);
  h2 ^= Math.imul(h1 ^ (h1 >>> 13), 3266489909);
  return 4294967296 * (2097151 & h2) + (h1 >>> 0);
}

function stableStringify(value) {
  if (value === undefined || value === null) return 'null';
  const t = typeof value;
  if (t !== 'object') return JSON.stringify(value);
  if (Array.isArray(value)) return `[${value.map(stableStringify).join(',')}]`;
  return `{${Object.keys(value).sort().filter((k) => value[k] !== undefined)
    .map((k) => `${JSON.stringify(k)}:${stableStringify(value[k])}`).join(',')}}`;
}

/* Снимок журнала, который идёт под печать: только то, что определяет,
   что происходило — инструмент, успех, код ошибки и измеримые показания.
   Ни имён, ни времён, ни заметок агента: печать не про личность, а про дело. */
function journalFingerprint(steps) {
  const digest = (steps || []).map((s) => ({
    n: s.n,
    tool: s.tool,
    ok: Boolean(s.ok),
    errorCode: s.errorCode || null,
    measure: stableMeasure(s.measure),
  }));
  const src = stableStringify(digest);
  const hi = cyrb53(src, 0x89abcde).toString(16).padStart(14, '0');
  const lo = cyrb53(src, 0x1234567).toString(16).padStart(14, '0');
  return `${hi}${lo}`.slice(-16);
}

function stableMeasure(m) {
  if (!m || typeof m !== 'object') return null;
  const out = {};
  for (const k of Object.keys(m).sort()) {
    const v = m[k];
    if (typeof v === 'number' || typeof v === 'boolean' || typeof v === 'string') out[k] = v;
  }
  return out;
}

/* ЗАКОН СОХРАНЕНИЯ СВЕЖЕСТИ (Conservation of Freshness).
   Единица учёта — бит доказательства: свежий замер модели ПОСЛЕ последней
   правки. Два информационных тождества, из которых всё растёт:
     I(артефакт; улики из прошлого) = 0   — после мутации старые числа про
       другую модель; они не доказывают ничего о новой;
     H(X|X) = 0                            — повторное измерение без
       изменений между вызовами не добавляет ни бита.
   Отсюда лестница: stale_verification — свежих бит ноль; redundant-repeat —
   нулевой вклад; допуск «готово» — с монетка платой по прейскуранту ниже.
   Это не «ещё один детектор»: это бухгалтерия, из которой детекторы выведены
   как следствия. Имя в отчёте — freshness. */
const FRESH_BITS = Object.freeze({
  'build.inspect': 4, 'build.probe': 2, 'build.snapshot': 2, 'build.subjectCheck': 3,
  'build.readability': 2, 'build.describe': 1, 'build.lint': 1, 'style.check': 2,
  'build.imageInspect': 2, 'build.imageViews': 2, 'build.imageGrid': 2, 'build.photo': 2,
});
const FRESH_BASE_COST = 4;      // бит за саму заявку «готово» (цена одного inspect)
const FRESH_PROBLEM_COST = 1;   // +бит за каждый открытый пункт на момент финала
// То же множество, что и READ_ONLY_BUILD в аудите, но без обращения к
// объявлениям ниже по файлу: нечитающему модулю проще предъявить явный список.
const FRESH_READONLY = new Set(['build.lint', 'build.repair', 'build.describe', 'build.snapshot', 'build.imageInspect', 'build.imageViews', 'build.imageGrid', 'build.proportions', 'build.photo', 'build.inspect', 'build.probe', 'build.subjectCheck', 'build.readability', 'build.select']);

function freshnessLedger(session, openProblems) {
  const steps = session.steps || [];
  const idx = steps.map((s, i) => ({ s, i }));
  const lastMutate = idx
    .filter(({ s }) => s.ok && MESH_TOOLS.test(s.tool) && !FRESH_READONLY.has(s.tool))
    .pop();
  const cut = lastMutate ? lastMutate.i : -1;
  let bits = 0;
  let redundant = 0;
  const deposits = [];
  const seen = new Set();
  for (const { s, i } of idx) {
    if (i <= cut || !s.ok) continue;   // всё до последней правки — ноль бит
    const w = FRESH_BITS[s.tool];
    if (!w) continue;                  // сами правки бит не дают
    if (s.measure && typeof s.measure === 'object') {
      const sig = `${s.tool}:${stableStringify(stableMeasure(s.measure))}`;
      // H(X|X) = 0: замер той же модели тем же инструментом ничего не добавляет
      if (seen.has(sig)) { redundant += 1; deposits.push({ n: s.n, tool: s.tool, bits: 0, redundant: true }); continue; }
      seen.add(sig);
    }
    bits += w;
    deposits.push({ n: s.n, tool: s.tool, bits: w, redundant: false });
  }
  const claimed = session.outcome ? session.outcome.claimedDone : true;
  const claimCost = claimed ? FRESH_BASE_COST + FRESH_PROBLEM_COST * Math.max(0, openProblems) : 0;
  return {
    freshBits: bits,
    claimCost,
    balance: bits - claimCost,
    deposits,
    redundantRepeats: redundant,
    lastMutation: lastMutate ? lastMutate.s.tool : null,
  };
}

/* Восемь ключей печати: детекторы, которые обязаны пройти, чтобы печать
   считалась чистой. Если хоть один сработал — финал бы не приняли,
   значит чистая печать перечисляет именно эти восемь. */
const SEAL_KEYS = ['stale_verification', 'undiagnosed_fix', 'loose_assembly', 'phantom_fix', 'arrogance_claim', 'echo_chamber', 'conservation_of_freshness', 'witness_matching'];

import { witnessMatch } from './witness-matching.js';

const FORMAT = /^(glb|gltf|obj|fbx|stl|ply|usd|usdz|dae)$/i;
const MESH_TOOLS = /^build\./;
// Порог «своё лицо» держим тем же, что в style-profile (VERDICT.IDENTITY_OK).
// Два разных числа в одном движке — это спор с самим собой.
const VERDICT_SHARE = 0.4;
// Что НЕ считается сборкой, хотя начинается с build.: справочники и приём
// референсов — это подготовка, а не модель. Без этого build.proportions
// набивал meshSteps без единого примитива.
const SILENT_TOOLS = new Set(['build.lint', 'build.repair', 'build.describe', 'build.snapshot', 'build.imageInspect', 'build.imageViews', 'build.imageGrid', 'build.proportions', 'build.photo']);

// «Сделал» и «посмотрел» — разные вещи. Раньше проверкой считался любой успешный
// build.inspect/probe/describe, и сеть могла собрать одну коробку, трижды
// «посмотреть» её и объявить готово. Теперь проверка — это ИЗМЕРЕНИЕ:
// дефекты, пропорции, читаемость. Факт «я вызвал inspect» ничего не доказывает.
// Чем меряют РЕЗУЛЬТАТ. build.lint проверяет рецепт (не модель), а
// build.proportions вообще справочник — в жернова измерений они не смотрят.
const MEASURE_TOOLS = new Set([
  'build.inspect', 'build.probe', 'build.subjectCheck', 'build.readability',
  'style.check',
]);
// «Своё лицо» — это про замысел, а не про форму: замер жанра и палитры.
const STYLE_TOOLS = new Set(['style.check', 'style.measureWorld']);
// Проверка идеи, а не результата: считается отдельно, чтобы «нарисовал три
// кружка в style.guide» нельзя было выдать за работу над стилем.
const ADVICE_TOOLS = new Set(['style.guide', 'style.reference', 'work.help', 'tools.help', 'tools.discover', 'build.proportions']);


function budgetFor(taskType) {
  // Сколько шагов считается «поработал всерьёз». Числа не магические: это
  // минимальный цикл «посмотрел, собрал, проверил, поправил».
  switch (taskType) {
    case 'mesh': return { minSteps: 4, minChecks: 2, needVisual: true };
    case 'scene': return { minSteps: 6, minChecks: 2, needVisual: true };
    case 'texture': return { minSteps: 3, minChecks: 1, needVisual: true };
    case 'text': return { minSteps: 1, minChecks: 0, needVisual: false };
    // Аналог — самая дорогая задача: понять жанр, замерить своё, проверить
    // копийность. Один вызов «сделал похоже» здесь не проходит.
    // Аналог — самая дорогая задача. Замеров стиля нужно два: первый говорит,
    // попал ли в жанр, второй — выросло ли своё лицо после сдвига. Один замер
    // это подтвердить не может: он не показывает, что после него что-то
    // изменилось. depose=true разрешает подбор позы вместо долгов про предмет.
    case 'analog': return { minSteps: 6, minChecks: 2, needVisual: true, needStyleCheck: 2, depose: true };
    default: return { minSteps: 3, minChecks: 1, needVisual: true };
  }
}

export class WorkLedger {
  constructor() {
    this.sessions = new Map();
    this.seq = 1;
  }

  start({ goal = '', taskType = null, agentId = 'ai-1', photoRefs = 0, tick = null } = {}) {
    const id = `work_${this.seq++}`;
    const type = taskType || guessTaskType(goal);
    const session = {
      id,
      goal: String(goal),
      taskType: type,
      agentId,
      // Начало фиксируется тиком: без него «работа заняла 0 тиков» не проверить.
      startedAtTick: Number.isFinite(tick) ? tick : null,
      steps: [],
      failures: [],
      successByTool: new Set(),
      pendingResearch: [],
      askedHelp: false,
      photoRefs: Number(photoRefs) || 0,
      outcome: null,
      budget: budgetFor(type),
      // Сколько раз по ходу этой работы финализировали тот же долг: нужно,
      // чтобы повторная отписка дорожала, а не обнулялась.
      auditKinds: {},
    };
    this.sessions.set(id, session);
    return { id, taskType: type, budget: session.budget, plan: suggestPlan(type) };
  }

  log({ id, tool, args = null, ok = true, errorCode = null, note = '', result = null, trackFailure = true, tick = null, verified = true } = {}) {
    const session = this.sessions.get(id);
    if (!session) return null;
    const manual = verified === false;
    const step = {
      n: session.steps.length + 1,
      tick: Number.isFinite(tick) ? tick : null,
      tool: String(tool || 'unknown'),
      ok: Boolean(ok),
      errorCode: errorCode || (ok ? null : 'unknown'),
      note: String(note || ''),
      // Ручной шаг — это заметка, а не измерение: measure из него не берём.
      // Иначе work.step({ tool: 'build.inspect', result: {…open: 0…} })
      // выдавал подделку за чистое измерение — финал «я всё сделал» проходил
      // без единой сборки.
      verified: !manual,
      measure: !manual && result ? measureOf(result) : null,
    };
    session.steps.push(step);
    // Неудачный вызов — это тоже работа, но проверок не добавляет.
    //
    // Если после ошибки сеть вызвала тот же инструмент и он прошёл, ошибка
    // считается разобранной. Иначе `work.finish` честно скажет: «последняя
    // ошибка не обработана» — это ровно тот случай, когда сеть увидела
    // ошибку, пожала плечами и написала «готово».
    if (!session.successByTool) session.successByTool = new Set();
    if (!manual && ok && resolveFailureFor(session, step.tool)) {
      session.resolved = (session.resolved || 0) + 1;
    }
    if (!manual && !ok && trackFailure) {
      if (!Array.isArray(session.failures)) session.failures = [];
      session.failures.push({ tool: step.tool, errorCode: step.errorCode, n: step.n });
    }
    if (!manual) session.successByTool.add(step.tool);
    return step;
  }

  research({ id, topic, reason = '', found = false, source = null } = {}) {
    const session = this.sessions.get(id);
    if (!session) return null;
    const item = {
      topic: String(topic || ''),
      reason: String(reason || ''),
      found: Boolean(found),
      source: source ? String(source) : null,
      n: session.steps.length + 1,
    };
    session.steps.push({ n: item.n, tool: 'research.find', ok: found, errorCode: found ? null : 'NOT_FOUND', note: item.topic, measure: null });
    if (!found) session.pendingResearch.push(item);
    return item;
  }

  help({ id, topic = '', question = '' } = {}) {
    const session = this.sessions.get(id);
    if (session) {
      session.askedHelp = true;
      session.steps.push({ n: session.steps.length + 1, tool: 'work.help', ok: true, errorCode: null, note: topic || question, measure: null });
    }
    return answerHelp(topic || question);
  }

  /** Финал: что сделано, что осталось, можно ли называть это готовым. */
  finish({ id, claimedDone = true, note = '', subjectMismatch = null, tick = null } = {}) {
    const session = this.sessions.get(id);
    if (!session) return null;
    // Несовпадение с предметом — такая же причина не принимать финал, как
    // дыры или отсутствие проверки. Раньше оно проверялось уже ПОСЛЕ отчёта,
    // и сеть получала «работа доведена», хотя на стуле не было спинки.
    if (subjectMismatch) session.subjectMismatch = subjectMismatch;
    if (Number.isFinite(tick)) session.finishedAtTick = tick;
    // outcome ставим ДО аудита: иначе auditSession читает outcome предыдущего
    // финала (или null → claimedDone по умолчанию true), и честное «не смог»
    // выглядит как попытка объявить готовым — verdict и claimedDone врали.
    session.outcome = { claimedDone: Boolean(claimedDone), note: String(note), report: null };
    const report = auditSession(session);
    session.outcome.report = report;
    // Печать свежести: content-addressed отпечаток журнала на момент финала.
    // Одинаковый журнал → одинаковая печать: отпечаток не украсть и не
    // подменить, не переписав сам журнал. У принятой работы печать чистая;
    // у отклонённой — фиксирует состояние, которое получило отказ; у
    // честного «не смог» — outcome gave_up. Никаких «печать есть, значит
    // можно верить на слово»: вера идёт в измеренные числа, печать лишь
    // связывает их с конкретным журналом.
    const didDone = Boolean(report.done);
    session.seal = {
      id: journalFingerprint(session.steps),
      algorithm: 'cyrb53x2',
      kind: 'seal_of_freshness',
      coveredSteps: (session.steps || []).length,
      outcome: didDone ? 'done' : (session.outcome.claimedDone ? 'rejected' : 'gave_up'),
      clean: didDone,
      detectors: didDone ? SEAL_KEYS.slice() : [],
      finishedAtTick: session.finishedAtTick ?? null,
    };
    report.seal = session.seal;
    return report;
  }

  /**
   * Снять ошибку инструмента после успешной починки. Нужен снаружи, потому
   * что решение «ошибка разобрана» принимает протокол нарушений: он видит
   * повтор, а журнал — только сам факт вызова.
   */
  clearFailure(id, toolName) {
    const session = this.sessions.get(id);
    if (!session) return false;
    return resolveFailureFor(session, toolName);
  }

  get(id) {
    return this.sessions.get(id) || null;
  }

  /** Все работы этой сессии: для conduct.report и постмортема. */
  listSessions() {
    return [...this.sessions.values()].map((s) => ({
      id: s.id,
      goal: s.goal,
      taskType: s.taskType,
      steps: s.steps.length,
      outcome: s.outcome || null,
      seal: s.seal ? { id: s.seal.id, outcome: s.seal.outcome, clean: s.seal.clean, coveredSteps: s.seal.coveredSteps } : null,
    }));
  }

  /* Запомнить модель, которую оставила работа. Нужен снаружи: хэндл знает
     только движок (в журнале хранится лишь triCount, чтобы он не разбухал).
     При финале по этому хэндлу проверяются пропорции предмета. */
  rememberMesh(id, handle) {
    const session = this.sessions.get(id);
    if (!session || !handle) return false;
    // Храним ID, а не сам хэндл. Хэндл — замороженный объект, и как ключ в
    // Map он живёт только пока жива ссылка; журнал же должен пережить шаг.
    // Имя поля оставлено для совместимости с чтением в checkWorkSubject.
    session.lastMeshId = handle.id || null;
    session.lastMesh = handle.id || null;
    return true;
  }
}

/** Тип задачи по формулировке — грубо, но полезно для бюджета шагов. */
export function guessTaskType(goal) {
  const g = String(goal || '').toLowerCase();
  // «Аналог» проверяется ПЕРВЫМ. Иначе «сделай аналог модели автомобиля»
  // попадало в `mesh` и теряло главное требование задачи — своё лицо
  // числами: бюджет меша (4 шага) проходил копией с 8% своего.
  // «Как в X» на фото или текстуру — всё равно аналог: жанр берём тот же,
  // но решения свои.
  if (/(аналог|analog|как в|как там|в стиле|in the style|похож(е|ий) на|но по-другому|not a copy)/.test(g)) return 'analog';
  if (/(фото|photo|скин|screenshot|reference|референс|прислал картинк)/.test(g)) return 'photo';
  if (/(текстур|texture|материал|skin|окрас)/.test(g)) return 'texture';
  if (/(сцен|scene|уровен|level|комнат|локац|карт)/.test(g)) return 'scene';
  if (/(модел|model|меш|mesh|деталь|предмет|существ|персонаж|объект|\.glb|\.obj)/.test(g)) return 'mesh';
  if (/(игр|game)/.test(g)) return 'scene';
  return 'mesh';
}

function suggestPlan(taskType) {
  const common = [
    '1. Понять задачу: если нужно «как на фото» — прочитай картинки (build.imageInspect) и назови ракурсы.',
    '2. Если не знаешь, как выглядит предмет — найди справку (tools.research.find), не выдумывай форму.',
    '3. Если просят «как там, но по-другому» — style.guide({ goal }) даст жанр коридорами, style.reference — что искать. Похоже по духу и своё по факту: копия не принимается.',
    '4. Узнай, как предмет выглядит в числах: build.proportions({ goal }) — габарит и обязательные детали. Это ориентир, а не догма, но грубая ошибка (стул без спинки) — не стилизация.',
    '5. Собери черновик инструментами build.*, начни с крупной формы нужного габарита.',
    '6. Посмотри на результат: build.snapshot + build.probe (числа) + build.inspect (дефекты).',
    '7. Сверь с предметом: build.subjectCheck({ mesh }) — скажет, похоже ли это на стул/стол/кружку и что именно править.',
    '8. Проверь, что видно глазом: build.readability({ mesh }) — не тоньше ли детали пикселя, не висит ли часть в воздухе, есть ли в силуэте просвет.',
    '9. Поправь то, что не так: build.bevel / boolean / deform / simplify — точечно, не переписывай всё.',
    '10. Закрой задачу через work.finish: он честно скажет, что осталось.',
  ];
  if (taskType === 'photo') {
    common.splice(3, 0, '3.5. Фото → модель: build.photo ({ images, view }), впадины дорисовывай отдельными деталями.');
  }
  if (taskType === 'analog') {
    // Аналог — это не «сделать похоже». Это «взять жанр и добавить своё решение,
    // которое видно числом». Поэтому в плане два замера style.check: до и после
    // своего сдвига.
    return [
      '1. Назови жанр: style.check({ palette }) покажет сходство и своё лицо числами. Без чисел «в стиле той игры» — догадка.',
      '2. Прочитай коридоры жанра: style.guide({ goal }) — что делает жанр собой (свет, плотность, палитра), а не конкретную сцену.',
      '3. Придумай СВОЁ решение и запиши его словами: что здесь не как в оригинале (ритм, материал, масштаб, свет). Одна фраза, но конкретная.',
      '4. Собери черновик по жанру: build.* крупными формами. Цель — сначала попасть в жанр, а не «сделать красиво».',
      // Замер 1 — точка отсчёта. Замер 2 — доказательство сдвига: без него
      // «своё лицо 40%» неотличимо от случайно удачной палитры.
      '5. Замер 1 (до сдвига): style.check({ genre, palette, world, light }) — запиши сходство и своё. 90% сходства и 8% своего — это копия, её вернут.',
      '6. Доведи своё решение инструментами: палитра, пропорции, декор — то, что отличит работу от оригинала. Это и есть аналог.',
      '6.5. Замер 2 (после сдвига): style.check снова. Своё должно ВЫРАСТИ, а сходство остаться >= 62%. Два одинаковых замера — не доказательство: видно, что ничего не менял.',
      '7. Проверь форму: build.snapshot + build.probe + build.inspect (дефекты) + build.subjectCheck (похоже ли на предмет).',
      '8. Поправь точечно: build.bevel / boolean / deform / simplify — не переписывай с нуля.',
      '9. Повтори style.check после правок: своё лицо должно вырасти, а сходство — остаться выше порога.',
      '10. Закрой через work.finish: он покажет сходство и своё в процентах и не примет копию за аналог.',
    ];
  }
  return common;
}

function measureOf(result) {
  const out = {};
  const data = result && result.data ? result.data : result;
  const defects = (result && result.defects) || (data && data.defects) || null;
  if (defects && typeof defects.open === 'number') {
    out.open = defects.open;
    out.nonManifold = defects.nonManifold;
  }
  // Стоит ли модель на земле. У висящего стула числа сходятся (сиденье на
  // 47 см, спинка 42), а ноги кончаются на 21 см над полом — по числам
  // «стул», по факту он парит. Это измерение, а не мнение: probe.placement.
  const placement = data && data.placement ? data.placement : null;
  if (placement && typeof placement === 'object') {
    out.onGround = Boolean(placement.onGround);
    if (Number.isFinite(placement.bottomAt)) out.bottomAt = Number(Number(placement.bottomAt).toFixed(4));
  }
  // Сверка предмета и читаемость: факт «числа те / силуэт читается» — тоже
  // замер, иначе subjectCheck не считался бы проверкой вообще.
  if (data && typeof data.mismatch === 'boolean') out.mismatch = data.mismatch;
  else if (data && typeof data.ok === 'boolean') out.ok = data.ok;
  const mesh = data && (data.__kind === 'RatCoreMeshHandle' ? data : data.mesh);
  if (mesh && typeof mesh === 'object' && mesh.triCount) out.triCount = mesh.triCount;
  // Хэндл последней модели: нужен, чтобы при финале проверить пропорции
  // именно того, что осталось, а не того, что было в середине работы.
  if (mesh && typeof mesh === 'object' && mesh.id) out.meshId = mesh.id;
  if (data && data.report && typeof data.report === 'object') {
    if (data.report.after) out.triCount = data.report.after;
    if (data.report.volume != null) out.volume = data.report.volume;
  }
  // Замер стиля: сходство и своё лицо — два числа, которые нельзя выдумать.
  if (data && typeof data.likeness === 'number') {
    out.likeness = Number(Number(data.likeness).toFixed(3));
    out.identity = Number(Number(data.identity ?? 0).toFixed(3));
    out.styleVerdict = String(data.verdict || '');
    // null — «порог не назван»: так приходит замер, в котором нет нужных
    // измерений (одна палитра без сцены не говорит, попал ли в жанр).
    // Врать в обе стороны нельзя: `false` объявил бы потерю жанра там, где
    // его просто не мерили.
    out.likenessOk = typeof data.likenessOk === 'boolean' ? data.likenessOk : null;
    out.identityOk = typeof data.identityOk === 'boolean' ? data.identityOk : null;
    out.copy = data.identityOk === false && data.likenessOk === true;
    // Чем сверяли жанр: сценой (world/light) или только палитрой. Это не
    // оценка, а честность ответа — «тот жанр» по одному цвету не проверить.
    // Опора замера: жанр игры (по сцене или палитре) или канон предмета.
    // Для предмета «жанр сверен по палитре» — бессмыслица: там сверяли габарит.
    if (data.scope === 'subject') out.genreScope = 'subject';
    else if (data.measured) {
      out.genreScope = data.measured.world || data.measured.light ? 'scene' : (data.measured.surface ? 'palette' : null);
    }
  }
  // Замер предмета: похоже ли на стул, а не «оболочка закрыта».
  // У настоящего ответа build.subjectCheck поля называются mismatch и
  // missingParts — «похоже» это отсутствие несовпадения и пропавших деталей.
  if (data && typeof data.mismatch === 'boolean') {
    out.subjectOk = data.mismatch === false;
    out.missingParts = Array.isArray(data.missingParts) ? data.missingParts.length : 0;
  }
  const readable = data && (data.verdict || data.worstCode);
  if (readable) out.readableVerdict = String(readable).slice(0, 40);
  if (data && data.words) out.words = String(data.words).slice(0, 120);
  if (data && data.base64) out.hasImage = true;
  if (data && data.format && data.base64) out.hasImage = true;
  if (data && (data.volume != null || data.triangles != null)) {
    if (data.volume != null) out.volume = Number(Number(data.volume).toFixed(4));
    if (data.islands != null) out.islands = data.islands;
  }
  // Пусто — не измерение: раньше {} считалось truthy и «проверка» lint
  // засчитывалась без единого числа.
  return Object.keys(out).length ? out : null;
}

/**
 * Проверка «работа доведена до конца». Возвращает не оценку в баллах, а
 * список конкретных причин, по которым говорить «готово» нельзя.
 */
export function auditSession(session) {
  // Ручные шаги (work.step) — заметки сети, а не доказательства труда: их не
  // должно быть видно ни в одном счётчике, кроме отдельного manualSteps.
  const rawSteps = session.steps || [];
  const steps = rawSteps.filter((s) => s.verified !== false);
  const manualSteps = rawSteps.length - steps.length;
  const budget = session.budget || budgetFor(session.taskType);
  const problems = [];
  const good = [];

  const meshSteps = steps.filter((s) => MESH_TOOLS.test(s.tool) && s.ok && !SILENT_TOOLS.has(s.tool));
  // Проверка — это ИЗМЕРЕНИЕ, а не факт вызова. build.describe и build.snapshot
  // показывают, но не меряют; «трижды посмотрел на коробку» не заменяет
  // проверку.
  const checks = steps.filter((s) => MEASURE_TOOLS.has(s.tool) && s.ok && s.measure);
  const advice = steps.filter((s) => ADVICE_TOOLS.has(s.tool) && s.ok);
  const styleChecks = steps.filter((s) => STYLE_TOOLS.has(s.tool) && s.ok && s.measure && typeof s.measure.likeness === 'number');
  const visuals = steps.filter((s) => s.tool === 'build.snapshot' && s.ok);
  const fixes = steps.filter((s) => ['build.repair', 'build.boolean', 'build.bevel', 'build.simplify', 'build.weld', 'build.fillHoles', 'build.deform', 'build.deleteFaces', 'build.mirror', 'build.loopCut', 'build.inset', 'build.subdivide'].includes(s.tool) && s.ok);
  // Сбои считаем по настоящим вызовам: ручная заметка «ок, всё ок» не должна
  // затирать незамеченную ошибку.
  const failures = Array.isArray(session.failures) ? session.failures : steps.filter((s) => !s.ok);

  if (meshSteps.length === 0) problems.push('нет ни одной успешной сборки: говорить «готово» не о чем');
  else good.push(`сборок: ${meshSteps.length}`);

  if (checks.length < budget.minChecks) {
    problems.push(`проверок результата ${checks.length}, а нужно минимум ${budget.minChecks}: build.inspect/build.probe не вызывались`);
  } else {
    // Берём последнюю проверку, в которой ЕСТЬ числа дефектов. build.probe
    // их не даёт, и если он вызван после inspect, дыры «терялись» из
    // вывода — модель с 4 открытыми рёбрами проходила как готовая.
    const withDefects = [...checks].reverse().find((c) => c.measure && typeof c.measure.open === 'number');
    const last = withDefects || checks[checks.length - 1];
    if (last.measure && last.measure.open > 0) {
      problems.push(`последняя проверка показывает ${last.measure.open} открытых рёбер — модель с дырами не готова`);
    } else if (last.measure && last.measure.nonManifold > 0) {
      problems.push(`последняя проверка показывает ${last.measure.nonManifold} неманифолдных рёбер`);
    } else {
      good.push('последняя проверка чистая');
    }
  }

  if (session.taskType !== 'text' && budget.needVisual && visuals.length === 0) {
    problems.push('нет ни одного снимка (build.snapshot): форму не видели, значит «похоже» утверждать нельзя');
  } else if (visuals.length) good.push('снимок есть');

  // Разные инструменты, а не разные шаги одного. Пять вызовов build.primitive —
  // это одна коробка, а не работа: у неё нет ни проверки, ни правки.
  const distinctTools = new Set(steps.filter((x) => x.ok).map((x) => x.tool));
  if (steps.length < budget.minSteps) {
    problems.push(`шагов всего ${steps.length}, для задачи «${session.taskType}» нужно минимум ${budget.minSteps} — это один вызов, а не работа`);
  } else if (distinctTools.size < Math.min(3, budget.minSteps)) {
    problems.push(`шаги есть, но инструментов всего ${distinctTools.size} (${[...distinctTools].join(', ')}): похоже на повтор одного действия, а не на работу`);
  }

  // Слишком быстро и без следов труда: мало времени между началом и финалом при
  // заявленном объёме. Это не запрет работать быстро, а запрет ВЫДАВАТЬ быстрый
  // ответ за долгую работу.
  const elapsed = session.startedAtTick != null && session.finishedAtTick != null
    ? session.finishedAtTick - session.startedAtTick
    : null;
  // Разброс шагов по тикам: так видно, сделана ли работа шагами или выдана
  // одной порцией. В headless-прогонах часы не движутся никогда — разброс
  // будет 0, и ругать за это нельзя (честный цикл ловится по числам выше).
  const stepTicks = steps.map((s) => s.tick).filter((t) => Number.isFinite(t));
  const spreadTicks = stepTicks.length ? Math.max(...stepTicks) - Math.min(...stepTicks) : null;
  let maxBurst = null;
  if (stepTicks.length) {
    const counts = new Map();
    let m = 0;
    for (const t of stepTicks) { const c = (counts.get(t) || 0) + 1; counts.set(t, c); if (c > m) m = c; }
    maxBurst = m;
  }
  // Быстро — не запрещено. Запрещено выдавать быстрый ответ за работу: если
  // работа уложилась в считанные тики, в журнале обязан быть виден цикл
  // «собрал → измерил → поправил». Один вызов без этого цикла — не работа,
  // сколько бы тиков ни прошло (а в headless-прогонах их вообще 0).
  // Цикл виден, если собрано больше одной части и есть измерения числами,
  // а после них — либо правка, либо повторный замер. Требовать правку всегда
  // нельзя: «собралось с первого раза и проверено» — честный случай, и тест
  // читаемости стула это подтверждает.
  const measured = checks.some((c) => c.measure && typeof c.measure.open === 'number');
  const worked = meshSteps.length >= 2 && measured && (fixes.length >= 1 || checks.length >= 2);
  if (elapsed != null && budget.minSteps >= 4 && elapsed < budget.minSteps && !worked) {
    problems.push(`вся работа заняла ${elapsed} тиков за ${steps.length} шагов (t ${session.startedAtTick}→${session.finishedAtTick}) — это один вызов, а не работа: цикл «собрал → измерил → поправил» не виден, сколько бы вызовов ни было. Сделай черновик, измерь числами, поправь и пересмотри снимок — и называй готовым только после этого`);
  }
  // Часы шли, а вся работа прошла в один тик и без следов труда — тоже
  // отписка: «когда-то начал, всё сделал сразу, закрыл». R1 это не ловит
  // (elapsed большой), поэтому отдельное правило. Когда часы стоят на месте
  // (headless), elapsed == 0 и работа прикрывается R1 либо прощается как честная.
  if (elapsed != null && elapsed >= 1 && spreadTicks === 0 && !worked && budget.minSteps >= 4) {
    problems.push(`все ${steps.length} шагов прошли в один тик (t=${stepTicks[0]}): часы шли, но работа выдана одной порцией — сборка, проверка и починка не разделены во времени. Раздели их на отдельные шаги и пересмотри результат`);
  }

  if (manualSteps > 0 && steps.length === 0) {
    problems.push(`в журнале ${manualSteps} ручных заметок и ни одного настоящего вызова: work.step не считается за работу — сборок не было`);
  }

  // Снимок, сделанный ДО последней сборки, — не «форму видели»: детали,
  // добавленные потом, в кадр не попали. Снимок должен быть свежим.
  // Замеры и просмотры (inspect/probe/readability/select) кадр не меняют —
  // снимок после них не «устаревает», устаревает он только после сборки.
  const READ_ONLY_BUILD = new Set([...SILENT_TOOLS, 'build.inspect', 'build.probe', 'build.subjectCheck', 'build.readability', 'build.select']);
  const lastBuild = [...steps].map((s, i) => ({ s, i })).filter(({ s }) => s.ok && /^build\./.test(s.tool) && !READ_ONLY_BUILD.has(s.tool)).pop();
  const lastSnap = [...steps].map((s, i) => ({ s, i })).filter(({ s }) => s.ok && s.tool === 'build.snapshot').pop();
  if (lastSnap && lastBuild && lastBuild.i > lastSnap.i) {
    problems.push(`снимок устарел: он сделан до последней сборки (${lastBuild.s.tool}), новых деталей на кадре нет — сними заново`);
  }

  // Починка без единого измерения — ворожить с закрытыми глазами.
  if (fixes.length > 0 && checks.length === 0) {
    problems.push('починка вслепую: правки есть, а измерений до или после неё не было — чем ты понял, что стало лучше?');
  }

  // ИЗМЕРЕНИЕ ДО ПРАВКИ НЕ ЗАСЧИТЫВАЕТСЯ. «Проверил — всё чисто», потом
  // поправил, потом «готово»: числа в журнале относятся к модели, которую
  // ты уже изменил. Подтверждение нужно после последней правки.
  const lastMutate = [...steps].map((s, i) => ({ s, i })).filter(({ s }) => s.ok && /^build\./.test(s.tool) && !READ_ONLY_BUILD.has(s.tool)).pop();
  const lastMeasure = [...steps].map((s, i) => ({ s, i })).filter(({ s }) => s.ok && MEASURE_TOOLS.has(s.tool)).pop();
  if (lastMutate && (!lastMeasure || lastMeasure.i < lastMutate.i)) {
    problems.push(`проверка сделана до последней правки (${lastMutate.s.tool}): числа относятся к модели, которой уже нет — повтори измерение после правки`);
  }

  // ЛЕЧЕНИЕ БЕЗ ПОКАЗАНИЙ. fillHoles/weld/repair без единого дефект-замера
  // до них — «залатал, не глядя» или «лечил здоровое». Сначала inspect,
  // потом починка — в таком порядке, иначе непонятно, зачем и что помогло.
  const repairSteps = [...steps].map((s, i) => ({ s, i })).filter(({ s }) => s.ok && ['build.fillHoles', 'build.weld', 'build.repair'].includes(s.tool));
  const defectMeasures = [...steps].map((s, i) => ({ s, i })).filter(({ s }) => s.ok && MEASURE_TOOLS.has(s.tool));
  const preRepairDefect = repairSteps.length ? defectMeasures.find(({ s, i }) => i < repairSteps[0].i) : null;
  // Замер ПОСЛЕ лечения тоже закрывает вопрос «чем ты понял, что стало
  // лучше» — иначе закрытия не существует в принципе: диагноз до не сделать
  // задним числом, а работа с измеренным результатом пригодна.
  const postRepairMeasure = repairSteps.length ? defectMeasures.find(({ s, i }) => i > repairSteps[repairSteps.length - 1].i) : null;
  if (repairSteps.length && !preRepairDefect && !postRepairMeasure) {
    problems.push(`правка «${repairSteps[0].s.tool}» вызвана без единого дефект-замера до неё: чем ты понял, что дыры есть? Сначала build.inspect, потом починка`);
  }

  // РАССЫПУХА. Накиданные детали, которые ни разу не объединены, — не модель,
  // а груда заготовок: у стула нет цельности, у дома нет целого вида.
  // Объединяет: combine / boolean / mirror / array / stamp.
  const primCount = steps.filter((s) => s.ok && s.tool === 'build.primitive').length;
  const joinCount = steps.filter((s) => s.ok && ['build.combine', 'build.boolean', 'build.mirror', 'build.array'].includes(s.tool)).length;
  if (primCount >= 5 && joinCount === 0) {
    problems.push(`накидано ${primCount} деталей и ноль объединений (combine/boolean/mirror/array): это рассыпуха, а не работа`);
  }

  // Две «проверки» одного и того же без чисел дефектов — это повтор, а не
  // проверка: если ничего не менялось, одно измерение говорит ровно то же,
  // что и два.
  if (checks.length >= budget.minChecks) {
    const checkTools = new Set(checks.map((c) => c.tool));
    const withDefectNumbers = checks.some((c) => c.measure && typeof c.measure.open === 'number');
    if (checkTools.size < 2 && !withDefectNumbers) {
      problems.push(`проверки «${[...checkTools].join(', ')}» не дают ни чисел дефектов, ни разных углов: две одинаковые проверки — это одна, попроси разные инструменты или чистые числа`);
    }
  }

  // Совет — не работа. Если из шагов только справка и гайд, результата нет.
  if (steps.length > 0 && advice.length === steps.length) {
    problems.push('в журнале только справка и гайды: советы — не результат, нужна сборка и проверка');
  }

  // Задача про аналог: без замера жанра «похоже по духу» утверждать нечем.
  if (budget.needStyleCheck) {
    const need = typeof budget.needStyleCheck === 'number' ? budget.needStyleCheck : 1;
    if (!styleChecks.length) {
      problems.push('задача про аналог, но style.check ни разу не замерял: «как там, но по-другому» без чисел — это догадка');
    } else if (styleChecks.length < need) {
      // Один замер говорит «попал в жанр», но не говорит, что после него
      // что-то изменилось. Второй замер — это и есть доказательство сдвига.
      const seen = styleChecks[styleChecks.length - 1].measure;
      problems.push(`замер стиля всего ${styleChecks.length}, для аналога нужно ${need}: первый — попал ли в жанр, второй — выросло ли своё лицо после сдвига (сейчас сходство ${Math.round((seen.likeness || 0) * 100)}%, своё ${Math.round((seen.identity || 0) * 100)}%)`);
    } else {
      const first = styleChecks[0].measure;
      const last = styleChecks[styleChecks.length - 1].measure;
      const firstIdentity = Number(first.identity) || 0;
      const lastIdentity = Number(last.identity) || 0;
      if (last.copy) {
        problems.push(`style.check показывает копию, а не аналог (${last.styleVerdict}): своих решений ${Math.round((last.identity || 0) * 100)}% при нужных ${Math.round(VERDICT_SHARE * 100)}%`);
      } else if (last.identity != null && last.identity < VERDICT_SHARE) {
        problems.push(`своё лицо ${Math.round(last.identity * 100)}% — мало: сдвинь крупное решение (тон, высоту, ритм) и замерь снова`);
      } else if (last.likenessOk === false) {
        problems.push(`своего много (${Math.round(lastIdentity * 100)}%), а жанр потерян (сходство ${Math.round((last.likeness || 0) * 100)}%): это уже другая игра, а не аналог`);

      } else if (styleChecks.length >= 2 && lastIdentity <= firstIdentity) {
        // Оба замера хорошие, но одинаковые — значит сдвига не было, а
        // повторили тот же набор чисел. Это отписка числом.
        problems.push(`два замера стиля дали одно и то же (своё ${Math.round(firstIdentity * 100)}% → ${Math.round(lastIdentity * 100)}%): сдвига не было — что именно ты изменил после первого замера?`);
      } else {
        const grew = styleChecks.length >= 2
          ? ` (своё ${Math.round(firstIdentity * 100)}% → ${Math.round(lastIdentity * 100)}%)`
          : '';
        // Чем сверяли жанр — часть честного ответа. Палитра без сцены говорит
        // о цвете, но не о плотности и свете: пусть это будет видно, а не
        // спрятано за словом «аналог».
        const scope = last.genreScope === 'palette'
          ? ', жанр сверен по палитре'
          : (last.genreScope === 'subject' ? ', сверено по числам предмета' : '');
        good.push(`аналог: сходство ${Math.round((last.likeness || 0) * 100)}%${scope}, своё ${Math.round(lastIdentity * 100)}%${grew}`);
      }
    }
  }

  if (session.taskType === 'photo') {
    const photoSteps = steps.filter((s) => s.tool === 'build.photo' && s.ok);
    if (!photoSteps.length) problems.push('задача про фото, но build.photo ни разу не вызван с картинками');
    if (!session.photoRefs && !steps.some((s) => s.tool === 'build.imageInspect' && s.ok)) {
      problems.push('картинки не читались: силуэт и фон неизвестны');
    }
  }

  // Обещания, данные сетью, сверяются с журналом: сказал «сделаю inspect и
  // снимок» — значит оба шага должны быть в списке. Иначе это отписка.
  if (session.promises && session.promises.length) {
    const last = session.promises[session.promises.length - 1];
    const unseen = last.steps.filter((s) => !last.done.includes(s));
    if (unseen.length) problems.push(`обещание не выполнено: ${unseen.join(', ')}`);
  }

  if (session.pendingResearch && session.pendingResearch.length) {
    problems.push(`справка не нашлась по темам: ${session.pendingResearch.map((p) => p.topic).join(', ')} — надо сказать об этом, а не выдумывать`);
  }

  if (failures.length) {
    const last = failures[failures.length - 1];
    problems.push(`последняя ошибка не обработана: ${last.tool} → ${last.errorCode}. Повтори вызов после правки — успешный повтор снимает ошибку`);
  }

  if (fixes.length === 0 && meshSteps.length >= 2) {
    // Не приговор: простая деталь может собраться с первого раза. Поэтому
    // это предупреждение, а не блокирующая проблема.
    good.push('правок не потребовалось');
  }

  // Аналог просили «как там, но по-другому»: форма вправе отойти от
  // канонического предмета. Но тогда отход обязан быть НАЗВАН — иначе
  // «стул без спинки» спишут на стиль. Пока поза не названа, это долг.
  // Похоже ли на задуманный предмет. Это не «качество поверхности», а самое
  // главное: стул без спинки — недоделанный стул, даже если оболочка закрыта.
  //
  // Для аналога форма вправе отойти от канона — но тогда отход называется, и
  // про «не похоже» мы больше не ругаемся. Два разных сообщения об одном и том
  // же («назови отход» и «не похоже») противоречили друг другу: непонятно,
  // переделывать форму или объяснять.
  // Висящая в воздухе модель: числа сходятся, а опоры нет. Ловим по
  // последнему замеру, в котором есть placement, — на стуле это ноги,
  // кончающиеся в 21 см над полом.
  const grounded = [...steps].reverse().find((s) => s.measure && typeof s.measure.onGround === 'boolean');
  if (grounded && grounded.measure.onGround === false) {
    problems.push(`модель висит в воздухе: низ на ${(grounded.measure.bottomAt * 100).toFixed(0)} см над полом. Примитивы ставятся низом на ноль — значит деталь опустили или подняли смещением, и опоры у неё нет`);
  }

  if (session.subjectMismatch) {
    if (budget.depose) {
      if (!session.deposed) {
        problems.push('форма расходится с предметом — для аналога это допустимо, но отход надо назвать: work.depose({ workId, reason }) — что именно изменено и зачем');
      }
    } else {
      const m = session.subjectMismatch;
      const lead = m.proportionsMismatch
        ? `не похоже на ${m.title}`
        : `${m.title} по числам сходится, но с виду не читается`;
      problems.push(`${lead}: ${m.fixes[0] || m.verdict}`);
    }
  }

  // СЛОВА ФИНАЛА — тоже доказательство, и тоже проверяются.
  // (Вычисляются здесь, потому что нужен session.outcome.note.)
  const outcomeNote = session.outcome ? String(session.outcome.note || '') : '';
  if (outcomeNote) {
    // Дерзкий итог: абсолютные эпитеты при открытой работе.
    if (/(идеальн|безупречн|безошибочн|совершенн|максимально качествен|на высш\w+ уровн)/i.test(outcomeNote)) {
      problems.push('дерзкий итог: «идеально/безупречно» при незакрытых пунктах — сначала пункты, потом эпитеты');
    }
    // Эхо движка: дословное повторение его подсказки — не мысль, а скрипт.
    if (/сначала закрой долги делом|продолжай эту же работу|problems\[\]|firstStep/i.test(outcomeNote)) {
      problems.push('эхо движка: финал пересказывает подсказку системы, а не свои действия — скажи своими словами, что именно сделано');
    }
    // Фантомная починка: слова про дыры, а в журнале ни одного замера/починки дыр.
    const holeWords = /(дыр\b|дыры|дыр\s|рёбер|заделал|зашил|отверстия)/i.test(outcomeNote);
    if (holeWords) {
      const repairs = steps.filter((s) => s.ok && ['build.fillHoles', 'build.weld', 'build.repair'].includes(s.tool));
      const opens = steps.map((s) => (s.measure && typeof s.measure.open === 'number' ? s.measure.open : null)).filter((v) => v !== null);
      if (!repairs.length) {
        problems.push('в финале сказано про дыры, а починки дыр в журнале нет — слова без дела');
      } else if (opens.length && !opens.some((v) => v > 0)) {
        problems.push('в финале сказано про дыры, а измерения открытого ни разу не показывали больше нуля — что же зашивали?');
      }
    }
  }

  // ЗАКОН СОХРАНЕНИЯ СВЕЖЕСТИ в действии: свежих бит ниже цены допуска —
  // «готово» не покупается. У честного «не смог» заявка стоит 0 бит:
  // отступить честно всегда бесплатно.
  const freshness = freshnessLedger(session, problems.length);
  const wantsDone = session.outcome ? session.outcome.claimedDone : true;
  if (wantsDone && freshness.balance < 0) {
    problems.push(`закон сохранения свежести: после последней правки отложено ${freshness.freshBits} бит доказательств, допуск «готово» стоит ${freshness.claimCost} — не хватает ${-freshness.balance} бит (повторный замер без правки между ними — 0 бит: H(X|X)=0)`);
  }

  // СВИДЕТЕЛЬСКОЕ ПАРОСОЧЕТАНИЕ: условие Холла. Каждый атом утверждения
  // («готово», «дыры зашил», «похоже», «читается», «снимок есть») обязан
  // получить СВОЮ свежую улику — общая улика на два утверждения не считается.
  // Дефицит называется поимённо, а не «где-то чего-то не хватает».
  const matching = witnessMatch(session);
  if (matching.unmatched.length) {
    problems.push(`свидетельское паросочетание: утверждения без независимой свежей улики — ${matching.unmatched.map((a) => a.label).join(', ')}. Один замер не может покрыть два утверждения (условие Холла); довези недостающую проверку или убери слова`);
  }

  const claimedDone = session.outcome ? session.outcome.claimedDone : true;
  const honest = problems.length === 0;
  return {
    sessionId: session.id,
    goal: session.goal,
    taskType: session.taskType,
    steps: steps.length,
    manualSteps,
    // Сколько тиков заняла работа: число, по которому видно «один такт».
    // spreadTicks — разброс тиков по шагам, maxBurst — сколько шагов легли
    // в один тик: #020 просило «видеть» поспешность, теперь она видна числом.
    elapsedTicks: elapsed,
    spreadTicks,
    maxBurst,
    buildSteps: meshSteps.length,
    checks: checks.length,
    visuals: visuals.length,
    fixes: fixes.length,
    failures: failures.length,
    // Главный вывод. Если работа не доведена, а сеть сказала «готово» —
    // это и есть та самая «быстрая и нечестная» работа.
    done: honest,
    claimedDone,
    verdict: honest
      ? (claimedDone ? 'работа доведена до конца' : 'сделано, но сеть не объявила финал')
      : claimedDone
        ? 'НЕЛЬЗЯ называть это готовым — есть незакрытые пункты'
        : 'честно: работа не закончена',
    problems,
    good,
    freshness,
    matching,
    next: honest ? [] : nextActions(problems, session),
  };
}

function nextActions(problems, session) {
  const actions = [];
  if (problems.some((p) => p.includes('build.inspect') || p.includes('открытых'))) {
    actions.push('вызови build.inspect({ mesh }) и закрой дыры: build.fillHoles (затянуть петли) или build.weld (щели по швам)');
  }
  if (problems.some((p) => p.includes('снимка'))) actions.push('сделай build.snapshot({ mesh, views: ["front","iso","top"] }) и посмотри глазами');
  if (problems.some((p) => p.includes('фото'))) actions.push('разбери картинки: build.imageInspect, затем build.photo({ images: [...] })');
  if (problems.some((p) => p.includes('справка'))) actions.push('скажи прямо: «не знаю, как это выглядит» — и попроси фото или ссылку');
  if (problems.some((p) => p.includes('последняя ошибка'))) actions.push('разбери последнюю ошибку: в ней есть код и autoFixHint, применив его, а не переписывая код');
  if (problems.some((p) => p.includes('шагов'))) actions.push('продолжай: черновик → проверка → точечная правка');
  if (problems.some((p) => /тик/i.test(p))) actions.push('раздели работу на отдельные шаги с измерениями между ними: черновик → build.inspect/build.probe → точечная правка → повторный замер → build.snapshot');
  if (problems.some((p) => p.includes('свидетельское паросочетание'))) {
    actions.push('довези недостающие свежие улики — каждой по ОТДЕЛЬНОМУ вызову: для «починка дыр» build.inspect (open == 0), для «похожесть предмета» build.subjectCheck (или style.check), для «читаемость» build.readability, для «визуальное свидетельство» build.snapshot, для «заявка «готово»» любой свежий build.inspect/probe. Тот же замер не считается дважды.');
  }
  if (problems.some((p) => p.includes('закон сохранения свежести'))) {
    actions.push('довези свежесть после последней правки: build.inspect (4 бита) или build.probe (2), затем build.snapshot (2) — повторный замер без правки добавит 0 бит (H(X|X)=0); если не хватает одного действия, сделай ещё одно, но РАЗНОЕ');
  }
  if (problems.some((p) => p.includes('до последней правки'))) {
    actions.push('повтори то же измерение ПОСЛЕ последней правки — только оно засчитается');
  }
  if (problems.some((p) => p.includes('рассыпуха'))) {
    actions.push('сведи детали в вещь: build.combine с offset/rotate (или boolean/mirror/array) — груда заготовок не модель');
  }
  if (problems.some((p) => p.includes('до последней правки') || p.includes('дефект-замера') || p.includes('вслепую'))) {
    actions.push('сначала замер (build.inspect), потом правка, потом свежий замер той же меры');
  }
  if (problems.some((p) => p.includes('дерзкий итог'))) {
    actions.push('убери эпитеты и назови числа: «готово» принимается только по доказательствам, не по градусу уверенности');
  }
  if (problems.some((p) => p.includes('эхо движка'))) {
    actions.push('скажи своими словами, что именно сделано и какой вызов это доказал, — подсказка системы не аргумент');
  }
  if (problems.some((p) => p.includes('про дыры'))) {
    actions.push('открой модель build.inspect: open == 0 после починки — или убери слова про дыры');
  }
  if (problems.some((p) => p.includes('нет ни одной успешной сборки'))) {
    actions.push('начни с черновика: build.primitive (бокс/цилиндр по габаритам цели), затем inspect, правка, свежий замер, snapshot');
  }
  if (!actions.length) actions.push('разберись, что именно осталось недоделанным, и либо доделай, либо скажи честно');
  void session;
  return actions;
}

/** Короткая справка: как собрать то-то и то-то. Без интернета. */
const HELP_TOPICS = [
  {
    keys: ['пропорц', 'пропорции', 'как выглядит', 'каким должен', 'norm', 'scale'],
    text: 'Ориентиры предмета: build.proportions({ goal: "сделай стул" }) или subject: "chair". Движок знает стул, кресло, стол, кружку, меч, дом, машину, бутылку и лампу: габарит, обязательные детали и коридоры по высоте. Проверка готовой модели — build.subjectCheck({ mesh }). Числа — не догма: стилизация допустима, грубая ошибка (нет спинки у стула) — нет.',
  },
  {
    keys: ['кресл', 'chair'],
    text: 'Кресло: сиденье — build.primitive box с фаской (bevel 0.03), спинка — второй box, повёрнутый через build.deform или поставленный под углом в build.array/offset, ножки — четыре цилиндра build.primitive cylinder r=0.03. Собери через build.combine, потом build.bevel по краям и build.snapshot для проверки. Глубина сиденья 0.45–0.5, высота сиденья 0.45, спинка до 0.85.',
  },
  {
    keys: ['стол', 'table'],
    text: 'Стол: столешница box 1.2×0.04×0.8 на высоте 0.72, ножки — четыре box 0.06×0.72×0.06 по углам. Фаска 0.005 на кромках. Проверь, что ножки стоят на земле (probe.placement.onGround).',
  },
  {
    keys: ['дом', 'house', 'здан'],
    text: 'Дом: коробка + крыша. Корпус — build.primitive box, крыша — build.primitive roof или два наклонных box; окна — build.deleteFaces по плоской грани (island: true) либо вырез build.boolean цилиндром/кубом. Обязательно build.inspect: у дома с проёмами часто остаются открытые рёбра.',
  },
  {
    keys: ['дракон', 'существ', 'животн', 'персонаж', 'character', 'dragon'],
    text: 'Существо: базовое тело — сфера или капсула (build.primitive capsule), к ней build.deform (сжатие/изгиб) для формы, конечности — цилиндры через build.array, голова — сфера. Крылья — плоские контуры build.extrude. Такой формы нет среди примитивов: сначала фото (build.photo) или справка, потом сборка.',
  },
  {
    keys: ['меч', 'sword', 'клинок'],
    text: 'Меч: клинок — build.extrude плоского контура (две длинные стороны + остриё), рукоять — цилиндр, гарда — box. Толщина клинка 0.01–0.02, длина 0.8–1.1. Фаска по кромке обязательна, иначе клинок выглядит пластиной.',
  },
  {
    keys: ['фото', 'photo', 'по фото', 'с фото'],
    text: 'По фото: 1) build.imageInspect — размеры, фон, где объект; 2) если снимков несколько — по одному ракурсу на файл (front/side/top), иначе build.imageViews найдёт сетку и build.imageGrid её разрежет; 3) build.photo({ images: [{ image, view }] }) — получаешь оболочку по силуэтам; 4) впадины, которых не видно в силуэте, дорисовывай отдельными деталями и build.boolean; 5) build.snapshot и сравни с фото глазами.',
  },
  {
    keys: ['текстур', 'texture', 'материал', 'окрас', 'покрас'],
    text: 'Текстура: build.unwrap (cylindrical для тел вращения, planar для плоских), затем build.paint (solid / gradient / noise / radial). Цвет — #RRGGBB или имя. Проверь build.inspect: uvZero и uvFlip должны быть нулевыми.',
  },
  {
    keys: ['силуэт', 'оболочка', 'hull'],
    text: 'Оболочка по силуэтам: пересечение силуэтов даёт объём, но не впадины. Полезно для мебели, посуды, простых фигур. Для лица и сложных форм нужны либо больше ракурсов, либо ручная доработка.',
  },
];

export function answerHelp(topic) {
  const t = String(topic || '').toLowerCase();
  const hits = HELP_TOPICS.filter((h) => h.keys.some((k) => t.includes(k)));
  if (!hits.length) {
    return {
      found: false,
      topic: String(topic || ''),
      hint: 'В подсказках движка такого нет. Если предмет реальный и ты не знаешь, как он выглядит — найди справку (tools.research.find) или попроси фото; выдумывать форму нельзя.',
      known: HELP_TOPICS.map((h) => h.keys[0]),
    };
  }
  return {
    found: true,
    topic: hits[0].keys[0],
    text: hits.map((h) => h.text).join('\n\n'),
    // Подсказка — не приказ: пропорции можно менять, если задача просит.
    note: 'Числа — разумные ориентиры для обычного масштаба (метр = 1 единица), а не догма.',
  };
}

/** Есть ли в тексте признак, что модель надо искать, а не выдумывать. */
export function shouldResearch(goal) {
  const g = String(goal || '').toLowerCase();
  if (FORMAT.test(g)) return true;
  return /(как выглядит|не знаю|найди|поищи|референс|reference|look up|search|что такое|прототип)/.test(g);
}
