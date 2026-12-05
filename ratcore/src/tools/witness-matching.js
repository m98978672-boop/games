/* СВИДЕТЕЛЬСКОЕ ПАРОСОЧЕТАНИЕ (Witness Matching).

   Теорема Холла о свадьбах (1935): множество левых узлов C можно всех
   поженить с РАЗНЫМИ правыми узлами тогда и только тогда, когда для любого
   подмножества S ⊆ C выполнено |N(S)| ≥ |S|. Здесь левые узлы —
   утверждения финала («готово», «дыры зашил», «пропорции те», …), правые —
   СВЕЖИЕ (после последней правки) измеренные шаги. Один замер не может
   покрыть два утверждения: inspect не свидетельствует похожесть, а
   subjectCheck — водонепроницаемость.

   Зачем не «проверить по списку»: список говорит «замер был». Условие
   Холла отвечает, ЧЕМУ именно этот замер отдан, и называет дефицит поимённо,
   если не сходится: «для X нет независимой свежей улики». Это не «плохо
   старался», а нет назначения — как несжимаемый файл не станет меньше его
   истинной сложности.

   Алгоритм — Хопкрофт–Карп O(E√V). Детерминированно: порядок обхода —
   порядок журнала, без случайности. Модуль ничего не знает о наружном мире:
   только session из work-ledger. */

const READ_ONLY = new Set([
  'build.lint', 'build.repair', 'build.describe', 'build.snapshot',
  'build.imageInspect', 'build.imageViews', 'build.imageGrid', 'build.proportions',
  'build.photo', 'build.inspect', 'build.probe', 'build.subjectCheck',
  'build.readability', 'build.select',
]);
const MESH_TOOLS = /^build\./;

/* Что умеет свидетельствовать каждый инструмент. Улик ≠ инструментов:
   улика — это УСПЕШНЫЙ свежий вызов, удовлетворяющий условию инструмента. */
function provides(step) {
  const t = step.tool;
  const m = step.measure && typeof step.measure === 'object' ? step.measure : null;
  const out = [];
  if (t === 'build.inspect') {
    out.push('done');
    // Водонепроницаемость засвидетельствована только чистым замером: 0 открытых.
    if (m && typeof m.open === 'number' && m.open === 0) out.push('watertight');
  } else if (t === 'build.probe' || t === 'build.describe') {
    out.push('done');
  } else if (t === 'build.snapshot') {
    out.push('done', 'readability', 'visual');
  } else if (t === 'build.subjectCheck') {
    out.push('done');
    // Похожесть — только если проверка сама сказала «не расхождение».
    if (!m || m.mismatch === false || m.subjectOk === true) out.push('likeness');
  } else if (t === 'style.check') {
    out.push('done', 'likeness');
  } else if (t === 'build.readability') {
    out.push('done', 'readability');
  } else if (t === 'build.imageInspect' || t === 'build.imageViews' || t === 'build.imageGrid' || t === 'build.photo') {
    out.push('done', 'visual');
  }
  return out;
}

/* Природа утверждений: откуда они берутся. claimedDone → done; слова финала
   размечают остальные. Намеренно узкие регексы: «форм» само по себе слишком
   широко и рождало бы утверждения из любого текста. */
export function claimAtoms(session) {
  const oc = session.outcome || null;
  if (!oc) return [];
  const atoms = [];
  const note = String(oc.note || '').toLowerCase();
  if (oc.claimedDone) atoms.push({ id: 'done', label: 'заявка «готово»' });
  if (/дыр|отверст|заплат|заделал|зашил|заварив/.test(note)) atoms.push({ id: 'watertight', label: 'починка дыр' });
  if (/пропорц|похож|аналог/.test(note)) atoms.push({ id: 'likeness', label: 'похожесть предмета' });
  if (/чита|видно|разборчив|разобрать/.test(note)) atoms.push({ id: 'readability', label: 'читаемость' });
  if (/снимок|snapshot|кадр|визуал/.test(note)) atoms.push({ id: 'visual', label: 'визуальное свидетельство' });
  return atoms;
}

function freshWitnesses(session) {
  const steps = session.steps || [];
  const idx = steps.map((s, i) => ({ s, i }));
  const lastMutate = idx
    .filter(({ s }) => s.ok && MESH_TOOLS.test(s.tool) && !READ_ONLY.has(s.tool))
    .pop();
  const cut = lastMutate ? lastMutate.i : -1;
  const out = [];
  for (const { s, i } of idx) {
    if (i <= cut || !s.ok) continue;
    const p = provides(s);
    if (p.length) out.push({ index: i, n: s.n, tool: s.tool, provides: p });
  }
  return out;
}

/* Сертификат дефицита (Татта–Берж в форме Кёнига): из максимального
   паросочетания восстанавливается множество утверждений S с |N(S)| < |S| —
   то есть не просто «не сошлось», а ИМЕННО ЧЕМУ и НА СКОЛЬКО не хватает
   улик. Строится альтернирующими путями из неназначенных левых узлов:
   S — все достижимые левые, N(S) — все достижимые правые; |S| − |N(S)| = d. */
function deficiencyCertificate(adj, pairL, pairR, atoms) {
  const reachL = new Set();
  const reachR = new Set();
  const stack = [];
  for (let u = 0; u < adj.length; u++) if (pairL[u] === -1) stack.push(u);
  while (stack.length) {
    const u = stack.pop();
    if (reachL.has(u)) continue;
    reachL.add(u);
    for (const v of adj[u]) {
      if (reachR.has(v)) continue;
      reachR.add(v);
      const pu = pairR.get(v);
      if (pu !== undefined && !reachL.has(pu)) stack.push(pu);
    }
  }
  const members = [...reachL].map((i) => atoms[i].label);
  return {
    atoms: [...reachL].map((i) => atoms[i].id),
    labels: members,
    size: reachL.size,
    neighborhood: reachR.size,
    d: reachL.size - reachR.size,
  };
}

/* Прейскурант недостающего: за какой инструмент можно купить каждую
   отсутствующую улику — и сколько он стоит в битах (те же цены, что в
   законе сохранения свежести). Не «max flow с весами» в полном смысле,
   а честная релаксация: цена САМОГО ДЕШЁВОГО свидетеля атома. */
const SUGGEST = {
  done: { tool: 'build.inspect', cost: 4, why: 'любой свежий замер результата' },
  watertight: { tool: 'build.inspect', cost: 4, why: 'open == 0 измерением после починки' },
  likeness: { tool: 'build.subjectCheck', cost: 3, why: 'mismatch === false' },
  readability: { tool: 'build.readability', cost: 2, why: 'читаемость силуэта' },
  visual: { tool: 'build.snapshot', cost: 2, why: 'свежий кадр после правки' },
};

/* Хопкрофт–Карп: максимальное паросочетание в двудольном графе.
   Левые — утверждения (в порядке исхода), правые — свежие улики (в порядке журнала). */
function hopcroftKarp(adj) {
  const nL = adj.length;
  const pairL = new Array(nL).fill(-1);
  const pairR = new Map();   // rightIndex -> leftIndex
  const dist = new Array(nL);
  const bfs = () => {
    const q = [];
    for (let u = 0; u < nL; u++) {
      if (pairL[u] === -1) { dist[u] = 0; q.push(u); } else { dist[u] = Infinity; }
    }
    let reachable = false;
    while (q.length) {
      const u = q.shift();
      for (const v of adj[u]) {
        const pu = pairR.get(v);
        if (pu === undefined) reachable = true;
        else if (dist[pu] === Infinity) { dist[pu] = dist[u] + 1; q.push(pu); }
      }
    }
    return reachable;
  };
  const dfs = (u, ptr) => {
    for (let k = ptr[u]; k < adj[u].length; k++) {
      ptr[u] = k;
      const v = adj[u][k];
      const pu = pairR.get(v);
      if (pu === undefined || (dist[pu] === dist[u] + 1 && dfs(pu, ptr))) {
        pairL[u] = v;
        pairR.set(v, u);
        return true;
      }
    }
    dist[u] = Infinity;
    return false;
  };
  let matching = 0;
  while (bfs()) {
    const ptr = new Array(nL).fill(0);
    for (let u = 0; u < nL; u++) if (pairL[u] === -1 && dfs(u, ptr)) matching++;
  }
  return { matching, pairL };
}

/* Итоговая сверка финала. Не кидает исключений: пустой набор утверждений —
   законный тривиальный случай (no atoms, hall: true). */
export function witnessMatch(session) {
  const atoms = claimAtoms(session);
  const fresh = freshWitnesses(session);
  // adj[left] = [rightIndex...] — какие свежие улики способны покрыть утверждение
  const adj = atoms.map((a) => fresh
    .map((w, i) => ({ w, i }))
    .filter(({ w }) => w.provides.includes(a.id))
    .map(({ i }) => i));
  const { matching, pairL } = hopcroftKarp(adj);
  const pairR = new Map();   // восстановим соответствие right -> left для сертификата
  pairL.forEach((v, u) => { if (v !== -1) pairR.set(v, u); });
  const unmatched = atoms.filter((_, i) => pairL[i] === -1).map((a) => ({ id: a.id, label: a.label }));
  const assignments = atoms
    .map((a, i) => (pairL[i] === -1 ? null : { atom: a.id, step: fresh[pairL[i]].n, tool: fresh[pairL[i]].tool }))
    .filter(Boolean);
  const deficiency = unmatched.length
    ? deficiencyCertificate(adj, pairL, pairR, atoms)
    : { atoms: [], labels: [], size: 0, neighborhood: 0, d: 0 };
  const suggestions = unmatched.map((a) => ({ atom: a.id, label: a.label, ...(SUGGEST[a.id] || {}) }));
  return {
    atoms: atoms.map((a) => ({ id: a.id, label: a.label })),
    freshWitnesses: fresh.length,
    matched: matching,
    assignments,
    unmatched,
    deficiency,
    suggestions,
    hall: unmatched.length === 0,
  };
}
