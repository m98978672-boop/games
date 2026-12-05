/* НЕЗАВИСИМЫЙ ПРОВЕРЯЛЬЩИК ЖУРНАЛА (journal-verifier).

   Двигатель-аудитор и этот модуль обязаны давать один ответ на один и тот
   же журнал — но написаны без общей кодовой базы: два независимо написанных
   исполнителя спецификации (см. FORMAL-MODEL.md). Совпадение результата —
   это и есть проверка, что «спецификация» не выдумана под один код.

   Покрывает: отпечаток (fingerprint), закон сохранения свежести, условие
   Холла + дефицит. НЕ покрывает: бюджеты, тиковую поспешность, дыры,
   субъектные эвристики — они остаются задачей движка. */

/* Тернарная каноническая форма measure: только примитивы, ключи по алфавиту. */
function stabMeasure(m) {
  if (!m || typeof m !== 'object') return 'null';
  const body = Object.keys(m).sort()
    .filter((k) => { const t = typeof m[k]; return t === 'number' || t === 'boolean' || t === 'string'; })
    .map((k) => `${JSON.stringify(k)}:${JSON.stringify(m[k])}`);
  return `{${body.join(',')}}`;
}

function stabStep(s) {
  return `{"errorCode":${JSON.stringify(s.errorCode || null)},"measure":${stabMeasure(s.measure)},"n":${JSON.stringify(s.n)},"ok":${Boolean(s.ok)},"tool":${JSON.stringify(s.tool)}}`;
}

function cyrb(str, seed) {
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

export function sealFingerprint(steps) {
  const src = `[${(steps || []).map(stabStep).join(',')}]`;
  const hi = cyrb(src, 0x89abcde).toString(16).padStart(14, '0');
  const lo = cyrb(src, 0x1234567).toString(16).padStart(14, '0');
  return `${hi}${lo}`.slice(-16);
}

const READONLY = new Set(['build.lint', 'build.repair', 'build.describe', 'build.snapshot',
  'build.imageInspect', 'build.imageViews', 'build.imageGrid', 'build.proportions', 'build.photo',
  'build.inspect', 'build.probe', 'build.subjectCheck', 'build.readability', 'build.select']);
const BITS = { 'build.inspect': 4, 'build.probe': 2, 'build.snapshot': 2, 'build.subjectCheck': 3,
  'build.readability': 2, 'build.describe': 1, 'build.lint': 1, 'style.check': 2,
  'build.imageInspect': 2, 'build.imageViews': 2, 'build.imageGrid': 2, 'build.photo': 2 };
const BASE_COST = 4, PER_PROBLEM = 1;

function verifiedSteps(steps) { return (steps || []).filter((s) => s && s.verified !== false); }

export function freshnessOf(steps, claimedDone, openProblems) {
  const list = verifiedSteps(steps);
  let cut = -1;
  list.forEach((s, i) => {
    if (s.ok && /^build\./.test(s.tool) && !READONLY.has(s.tool)) cut = i;
  });
  let bits = 0, redundant = 0;
  const seen = new Set();
  list.forEach((s, i) => {
    if (i <= cut || !s.ok) return;
    const w = BITS[s.tool];
    if (!w) return;
    if (s.measure && typeof s.measure === 'object') {
      const sig = `${s.tool}:${stabMeasure(s.measure)}`;
      if (seen.has(sig)) { redundant++; return; }
      seen.add(sig);
    }
    bits += w;
  });
  const cost = claimedDone ? BASE_COST + PER_PROBLEM * Math.max(0, openProblems | 0) : 0;
  return { freshBits: bits, claimCost: cost, balance: bits - cost, redundantRepeats: redundant };
}

export function atomsOf(claimedDone, note) {
  const atoms = [];
  const n = String(note || '').toLowerCase();
  if (claimedDone) atoms.push('done');
  if (/дыр|отверст|заплат|заделал|зашил|заварив/.test(n)) atoms.push('watertight');
  if (/пропорц|похож|аналог/.test(n)) atoms.push('likeness');
  if (/чита|видно|разборчив|разобрать/.test(n)) atoms.push('readability');
  if (/снимок|snapshot|кадр|визуал/.test(n)) atoms.push('visual');
  return atoms;
}

/* Отдельная реализация назначения — перебор (богато и независимо),
   вместо Хопкрофта–Карпа: на ошибку алгоритма не спишешь. */
function matchRoom(atoms, edges, idx = 0, used = new Set()) {
  if (idx === atoms.length) return true;
  for (const w of edges[idx]) {
    if (used.has(w)) continue;
    used.add(w);
    if (matchRoom(atoms, edges, idx + 1, used)) return true;
    used.delete(w);
  }
  return false;
}

export function hallOf(steps, claimedDone, note) {
  const list = verifiedSteps(steps);
  let cut = -1;
  list.forEach((s, i) => { if (s.ok && /^build\./.test(s.tool) && !READONLY.has(s.tool)) cut = i; });
  const provides = (s) => {
    const m = s.measure || null;
    const out = [];
    if (s.tool === 'build.inspect') {
      out.push('done');
      if (m && typeof m.open === 'number' && m.open === 0) out.push('watertight');
    } else if (s.tool === 'build.probe' || s.tool === 'build.describe') out.push('done');
    else if (s.tool === 'build.snapshot') out.push('done', 'readability', 'visual');
    else if (s.tool === 'build.subjectCheck') {
      out.push('done');
      if (!m || m.mismatch === false || m.subjectOk === true) out.push('likeness');
    } else if (s.tool === 'style.check') out.push('done', 'likeness');
    else if (s.tool === 'build.readability') out.push('done', 'readability');
    else if (['build.imageInspect', 'build.imageViews', 'build.imageGrid', 'build.photo'].includes(s.tool)) out.push('done', 'visual');
    return out;
  };
  const witnesses = list.filter((s, i) => i > cut && s.ok);
  const atoms = atomsOf(claimedDone, note);
  const edges = atoms.map((a) => witnesses.map((w, i) => (provides(w).includes(a) ? i : -1)).filter((i) => i >= 0));
  const hall = matchRoom(atoms, edges);
  return { atoms, hall, witnessCount: witnesses.length };
}
