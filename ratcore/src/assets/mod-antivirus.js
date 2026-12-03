/* Антивирус для того, что приходит снаружи.

   Зачем это нужно именно здесь. Мод — это код и данные от чужого человека.
   Обычный антивирус ищет сигнатуры известных вирусов. Здесь другая задача:
   ДО запуска не дать опасному сработать. Поэтому проверка идёт по тому, что
   мод МОЖЕТ, а не по тому, как он назван.

   Что проверяется:
     1. КОД. Сеть, файлы, процессы, eval, скрытые данные. Мод, который лезет в
        интернет или пишет файлы, — не «мод», а чужая программа.
     2. ДАННЫЕ. Пути с `..`, абсолютные пути, слишком большие файлы, битые
        картинки, PNG с неверной контрольной суммой.
     3. МАНИФЕСТ. Куда мод просит доступ и совпадает ли это с тем, что в коде.
        Просить «чтение» и делать запись — это ложь в заявке.
     4. СКРЫТОЕ. Невидимые символы, подмена букв (hоmе с русской «о»), длинные
        base64-строки — обычные приёмы маскировки.

   Чего этот антивирус НЕ делает и не будет, хотя очень просят:
     · не «удаляет вирусы и дописывает удалённый код». Если код удалён, он
       неизвестен; дописать можно что угодно, но это уже другой мод, и
       запускать его — значит доверять тому, кто дописал. Вместо этого мод
       отправляется в карантин БЕЗ ПРАВ ПО ЗАПИСИ, и игра продолжается;
     · не «лечит» заражённый мод: лечить чужой код — значит взять за него
       ответственность. Правильный ответ — не запускать;
     · не обещает поймать всё: это оборонительный фильтр по возможностям, а не
       гарантия. Так честнее, и это написано в каждом отчёте.

   Модуль чистый: вход — пакет (манифест + файлы + код), выход — вердикт. */

import { RatCoreError } from '../core/seal.js';
import { inflateRaw } from './image-decode.js';

export const SEVERITY = Object.freeze({ clean: 0, low: 1, medium: 2, high: 3, critical: 4 });

const RULES = Object.freeze({
  // Код, который явно лезет наружу. Не «подозрительно», а прямо.
  net_connect: { severity: 'critical', what: 'сеть: fetch, XMLHttpRequest, WebSocket, http-запросы', why: 'мод не должен ходить в интернет: это уже не мод, а чужая программа на твоей машине' },
  fs_access: { severity: 'critical', what: 'файлы: require("fs"), чтение и запись на диск', why: 'мод играет внутри движка; доступ к диску позволяет украсть или испортить что угодно' },
  process_access: { severity: 'critical', what: 'процессы и оболочка: child_process, exec, spawn', why: 'запуск чужих программ обходит любые ограничения движка' },
  eval_like: { severity: 'critical', what: 'исполнение строки как кода: eval, new Function', why: 'так прячут код от проверки: то, что не видно в тексте, исполняется в рантайме' },
  dynamic_import: { severity: 'high', what: 'подгрузка кода извне: import() по строке, script src', why: 'код приезжает после проверки и уже никем не проверен' },
  hidden_unicode: { severity: 'high', what: 'невидимые или подменяющие символы в тексте (zero-width, кириллица в латинском слове)', why: 'ими маскируют имена и обходят сравнение строк' },
  long_base64: { severity: 'medium', what: 'длинная строка base64/hex внутри кода', why: 'так прячут второе тело кода или содержимое файла' },
  obfuscated: { severity: 'medium', what: 'плотная обфускация: много коротких имён и \u005cx-эскейпов подряд', why: 'в обфусцированном коде невозможно понять, что он делает' },
  path_traversal: { severity: 'critical', what: 'путь с ".." или абсолютный путь', why: 'так выходят за пределы папки мода и пишут в чужие файлы' },
  oversized: { severity: 'high', what: 'файл больше допустимого', why: 'огромный файл — способ переполнить память и уронить игру' },
  bad_png: { severity: 'medium', what: 'битый PNG: контрольная сумма или размеры не сходятся', why: 'повреждённая картинка роняет декодер; иногда так прячут данные' },
  permission_lie: { severity: 'critical', what: 'манифест просит меньше, чем делает код', why: 'ложная заявка — первый признак вредоносного мода' },
  undeclared_file: { severity: 'medium', what: 'файл, не указанный в манифесте', why: 'скрытый файл обходит проверку того, что мод приносит' },
  embedded_page: { severity: 'high', what: 'страница или скрипт внутри данных: data:text/html, javascript:, SVG с <script>', why: 'картинка или JSON с исполняемым содержимым — способ занести код мимо проверки файлов' },
});

const MAX_FILE_BYTES = 8 * 1024 * 1024;
const MAX_FILES = 512;

const PATTERNS = [
  [/fetch\s*\(|XMLHttpRequest|WebSocket\s*\(|https?:\/\/[^\s'"`]+/i, 'net_connect'],
  [/require\s*\(\s*['"]fs['"]\s*\)|from\s+['"]fs['"]|readFileSync|writeFileSync|node:fs/i, 'fs_access'],
  [/child_process|execSync|\bexec\s*\(|\bspawn\s*\(/i, 'process_access'],
  [/\beval\s*\(|new\s+Function\s*\(/i, 'eval_like'],
  [/import\s*\(\s*[^'"`]/i, 'dynamic_import'],
];

// Код, спрятанный внутри «данных»: страница в data:, javascript: в ссылке,
// <script> в SVG. Сам по себе текст безобиден — опасен его запуск.
const EMBEDDED = [
  [/data:text\/html/i, 'страница data:text/html'],
  [/javascript\s*:/i, 'ссылка javascript:'],
  [/<script[\s>]/i, 'тег <script> в данных'],
];

const HIDDEN_UNICODE = /[\u200B-\u200F\u202A-\u202E\u2060-\u2064\uFEFF]/;
const CONFUSABLE = /[а-яё]/i;

/** Найти в тексте кода то, по чему видно его возможности. */
export function inspectCode(code, { file = 'script' } = {}) {
  const text = String(code || '');
  const findings = [];
  for (const [re, rule] of PATTERNS) {
    const m = re.exec(text);
    if (m) {
      findings.push({
        rule,
        file,
        severity: RULES[rule].severity,
        what: RULES[rule].what,
        why: RULES[rule].why,
        // Показываем место, а не «где-то есть»: без адреса нельзя проверить.
        at: locate(text, m.index, m[0]),
      });
    }
  }
  if (HIDDEN_UNICODE.test(text)) {
    const idx = text.search(HIDDEN_UNICODE);
    findings.push({ rule: 'hidden_unicode', file, severity: RULES.hidden_unicode.severity, what: RULES.hidden_unicode.what, why: RULES.hidden_unicode.why, at: locate(text, idx, '') });
  }
  // Кириллица внутри латинского идентификатора — подмена буквы.
  const mixed = /\b[а-яё]+[a-z]+[а-яё]*\b/i.exec(text) || /\b[a-z]+[а-яё]+[a-z]*\b/i.exec(text);
  if (mixed && CONFUSABLE.test(mixed[0]) && /[a-z]/i.test(mixed[0])) {
    findings.push({ rule: 'hidden_unicode', file, severity: RULES.hidden_unicode.severity, what: `подмена букв в имени: «${mixed[0]}»`, why: RULES.hidden_unicode.why, at: locate(text, mixed.index, mixed[0]) });
  }
  const b64 = /[A-Za-z0-9+/]{200,}={0,2}/.exec(text);
  if (b64) {
    findings.push({ rule: 'long_base64', file, severity: RULES.long_base64.severity, what: `длинная строка base64 (${b64[0].length} символов)`, why: RULES.long_base64.why, at: locate(text, b64.index, '') });
  }
  // В документации и обычном тексте код не исполняется — там <script>
  // в примере это просто буквы, и обвинять за них нельзя.
  const isDoc = /\.(md|txt|log)$/i.test(file) || /readme/i.test(file);
  if (!isDoc) {
    for (const [re, what] of EMBEDDED) {
      const m = re.exec(text);
      if (m) findings.push({ rule: 'embedded_page', file, severity: RULES.embedded_page.severity, what, why: RULES.embedded_page.why, at: locate(text, m.index, '') });
    }
  }
  const escapes = (text.match(/\\x[0-9a-f]{2}/gi) || []).length;
  if (escapes > 40) {
    findings.push({ rule: 'obfuscated', file, severity: RULES.obfuscated.severity, what: `${escapes} \u005cx-эскейпов в одном файле`, why: RULES.obfuscated.why, at: null });
  }
  return findings;
}

/** Строка и столбец — чтобы можно было открыть и посмотреть. */
function locate(text, index, needle) {
  if (!Number.isFinite(index) || index < 0) return null;
  const before = text.slice(0, index);
  const line = before.split('\n').length;
  const col = index - before.lastIndexOf('\n');
  return { line, column: col, snippet: String(needle || '').slice(0, 60) };
}

/** Проверка пути: выход наружу, абсолютные пути, слишком длинные имена. */
export function inspectPath(path) {
  const p = String(path || '');
  const out = [];
  if (!p) out.push({ rule: 'path_traversal', severity: 'critical', what: 'пустой путь', why: 'файл без имени нельзя проверить' });
  if (p.includes('..')) out.push({ rule: 'path_traversal', severity: 'critical', what: `путь наружу: «${p}»`, why: RULES.path_traversal.why });
  if (/^([a-zA-Z]:[\\/]|\/)/.test(p)) out.push({ rule: 'path_traversal', severity: 'critical', what: `абсолютный путь: «${p}»`, why: RULES.path_traversal.why });
  if (/[\u0000-\u001f]/.test(p)) out.push({ rule: 'path_traversal', severity: 'critical', what: 'управляющие символы в пути', why: 'так обходят проверки имён файлов' });
  if (p.length > 240) out.push({ rule: 'oversized', severity: 'high', what: `путь из ${p.length} символов`, why: 'длинные пути ломают распаковку и обходят фильтры' });
  return out;
}

/** Проверка PNG: сигнатура, размеры, CRC каждого блока. */
export function inspectPng(bytes) {
  const d = bytes instanceof Uint8Array ? bytes : new Uint8Array(bytes);
  const sig = [137, 80, 78, 71, 13, 10, 26, 10];
  for (let i = 0; i < 8; i++) if (d[i] !== sig[i]) return [{ rule: 'bad_png', severity: 'medium', what: 'это не PNG', why: 'сигнатура файла не совпала' }];
  let at = 8;
  let width = 0;
  let height = 0;
  const problems = [];
  let sawEnd = false;
  while (at + 12 <= d.length) {
    const len = (d[at] << 24 | d[at + 1] << 16 | d[at + 2] << 8 | d[at + 3]) >>> 0;
    const type = String.fromCharCode(d[at + 4], d[at + 5], d[at + 6], d[at + 7]);
    if (len > d.length - at - 12) {
      problems.push({ rule: 'bad_png', severity: 'medium', what: `блок ${type} длиннее файла`, why: 'файл обрезан: так прячут данные за концом картинки' });
      break;
    }
    const data = d.subarray(at + 8, at + 8 + len);
    const crcGiven = ((d[at + 8 + len] << 24 | d[at + 9 + len] << 16 | d[at + 10 + len] << 8 | d[at + 11 + len]) >>> 0);
    if (crc32(type, data) !== crcGiven) {
      problems.push({ rule: 'bad_png', severity: 'medium', what: `контрольная сумма блока ${type} не сходится`, why: RULES.bad_png.why });
    }
    if (type === 'IHDR' && len >= 8) {
      width = (data[0] << 24 | data[1] << 16 | data[2] << 8 | data[3]) >>> 0;
      height = (data[4] << 24 | data[5] << 16 | data[6] << 8 | data[7]) >>> 0;
      if (!width || !height || width > 8192 || height > 8192) {
        problems.push({ rule: 'oversized', severity: 'high', what: `картинка ${width}×${height}`, why: 'такой размер не рисуется, но съедает память' });
      }
    }
    at += 12 + len;
    if (type === 'IEND') { sawEnd = true; break; }
  }
  // Данные после IEND — классический способ спрятать файл в картинке.
  // Допуска нет: любой лишний байт после конца картинки подозрителен.
  if (sawEnd && at < d.length) {
    problems.push({ rule: 'bad_png', severity: 'high', what: `${d.length - at} байт после конца PNG`, why: 'в хвосте картинки прячут посторонние данные' });
  }
  // Картинка без IEND обрезана: часть данных потеряна или дописана снизу.
  if (!sawEnd) problems.push({ rule: 'bad_png', severity: 'medium', what: 'PNG без блока IEND', why: 'файл обрезан или собран с ошибкой' });
  return problems;
}

const CRC_TABLE = (() => {
  const table = new Uint32Array(256);
  for (let n = 0; n < 256; n++) {
    let c = n;
    for (let k = 0; k < 8; k++) c = c & 1 ? 0xEDB88320 ^ (c >>> 1) : c >>> 1;
    table[n] = c >>> 0;
  }
  return table;
})();

function crc32(type, data) {
  let c = 0xFFFFFFFF;
  for (let i = 0; i < type.length; i++) c = CRC_TABLE[(c ^ type.charCodeAt(i)) & 0xff] ^ (c >>> 8);
  for (let i = 0; i < data.length; i++) c = CRC_TABLE[(c ^ data[i]) & 0xff] ^ (c >>> 8);
  return (c ^ 0xFFFFFFFF) >>> 0;
}

/**
 * Главный вход: проверка пакета до запуска.
 * package: { manifest, files: [{ path, content | bytes }], scripts: [string] }
 */
export function scanPackage(pkg, { maxFiles = MAX_FILES, maxFileBytes = MAX_FILE_BYTES } = {}) {
  const files = Array.isArray(pkg && pkg.files) ? pkg.files : [];
  const scripts = Array.isArray(pkg && pkg.scripts) ? pkg.scripts.map(String) : [];
  const manifest = (pkg && pkg.manifest) || {};
  const findings = [];
  const declared = new Set([
    ...(Array.isArray(manifest.files) ? manifest.files.map(String) : []),
    ...(Array.isArray(manifest.assets) ? manifest.assets.map(String) : []),
  ]);

  if (!files.length && !scripts.length) {
    return result([{ rule: 'empty', severity: 'low', what: 'пакет пуст: ни файлов, ни кода', why: 'проверять нечего — вероятно, это ошибка сборки' }], { files: 0, scripts: 0 });
  }
  if (files.length > maxFiles) {
    findings.push({ rule: 'oversized', severity: 'high', what: `файлов ${files.length}, а допустимо ${maxFiles}`, why: RULES.oversized.why });
  }

  for (const f of files) {
    const path = String(f.path || '');
    findings.push(...inspectPath(path));
    const bytes = f.bytes || f.content;
    const size = typeof bytes === 'string' ? new TextEncoder().encode(bytes).length : (bytes && bytes.length) || 0;
    if (size > maxFileBytes) {
      findings.push({ rule: 'oversized', severity: 'high', what: `«${path}» ${(size / 1048576).toFixed(1)} МБ`, why: RULES.oversized.why, file: path });
    }
    // Код внутри файлов проверяем так же, как scripts.
    if (/\.(m?js|mcfunction|json|sh|bat|py)$/i.test(path) || typeof bytes === 'string') {
      const text = typeof bytes === 'string' ? bytes : '';
      if (text) findings.push(...inspectCode(text, { file: path }));
    }
    if (/\.png$/i.test(path) && bytes && typeof bytes !== 'string') {
      findings.push(...inspectPng(bytes).map((p) => ({ ...p, file: path })));
    }
    // Скрытый файл: он есть, но в манифесте его нет.
    if (declared.size && path && !declared.has(path)) {
      findings.push({ rule: 'undeclared_file', severity: 'medium', what: `«${path}» не указан в манифесте`, why: RULES.undeclared_file.why, file: path });
    }
  }
  for (const script of scripts) findings.push(...inspectCode(script, { file: 'scripts[]' }));

  // Ложь в заявке: код умеет больше, чем просит манифест.
  const perms = Array.isArray(manifest.permissions) ? manifest.permissions.map(String) : [];
  const wants = new Set(perms);
  const needs = {
    net_connect: ['network', 'net', 'http'],
    fs_access: ['files', 'fs', 'storage'],
    process_access: ['process', 'exec'],
    eval_like: ['eval', 'code'],
  };
  for (const f of findings) {
    const allows = needs[f.rule];
    if (!allows) continue;
    if (!allows.some((a) => wants.has(a))) {
      findings.push({
        rule: 'permission_lie',
        severity: 'critical',
        what: `код требует «${f.rule}», а манифест этого не просит`,
        why: RULES.permission_lie.why,
        file: f.file,
      });
    }
  }

  return result(findings, { files: files.length, scripts: scripts.length, permissions: perms });
}

function result(findings, stats) {
  // Одинаковые находки схлопываем: 20 раз «сеть» — это одна проблема.
  const seen = new Map();
  for (const f of findings) {
    const key = `${f.rule}|${f.file || ''}|${f.what}`;
    if (!seen.has(key)) seen.set(key, f);
  }
  const list = [...seen.values()];
  const worst = list.reduce((acc, f) => Math.max(acc, SEVERITY[f.severity] ?? 0), 0);
  const verdictByWorst = ['clean', 'low', 'medium', 'high', 'critical'][worst];
  const rules = [...new Set(list.map((f) => f.rule))];
  return {
    verdict: verdictByWorst,
    // Запускать можно только чистое и мелочи. Всё остальное — в карантин.
    allowed: worst <= SEVERITY.low,
    blocked: worst > SEVERITY.low,
    findings: list,
    rules,
    stats,
    summary: list.length
      ? `${list.length} находок, худшая — ${verdictByWorst}: ${rules.join(', ')}`
      : `чисто: ни одного признака опасного поведения (проверено файлов ${stats.files}, скриптов ${stats.scripts})`,
    // Предел честно: это фильтр по возможностям, а не гарантия.
    limits: 'Комментарии не вырезаются перед проверкой намеренно: спрятать вызов в комментарии и «оживить» его сборкой — известный приём, поэтому упоминание require(\"fs\") в комментарии тоже считается находкой. Это оборонительный фильтр по возможностям кода и данным, а не обещание поймать всё. Настоящий антивирус ищет сигнатуры известных злоумышленников; здесь важно другое — опасное не запускается. Удалять чужой код и «дописывать пропавшее» движок не будет: непонятный мод отправляется в карантин без прав, и игра продолжается.',
  };
}

/**
 * Карантин: мод не запускается, но и не теряется.
 * Файлы остаются на месте с правами «только чтение» (в модели движка: без
 * монтирования), а в отчёте — что именно нашлось и что с этим делать.
 */
export function quarantine(modId, scan, { reason = '' } = {}) {
  const critical = scan.findings.filter((f) => f.severity === 'critical');
  const fixes = [];
  if (critical.some((f) => f.rule === 'net_connect')) fixes.push('замени сетевой вызов на данные внутри мода: мод не должен ходить в интернет');
  if (critical.some((f) => f.rule === 'fs_access' || f.rule === 'process_access')) fixes.push('убери доступ к файлам и процессам: движок даёт свои инструменты (build.*, save.*) — их и используй');
  if (critical.some((f) => f.rule === 'eval_like')) fixes.push('замени eval на обычные функции: код должен быть виден и проверяем');
  if (critical.some((f) => f.rule === 'permission_lie')) fixes.push('укажи в манифесте настоящие разрешения — или убери из кода то, чего не заявил');
  if (!fixes.length) fixes.push('попроси автора мода исправить находки или не запускай его: игра продолжится без него');
  return {
    modId,
    status: 'quarantined',
    reason: reason || scan.summary,
    mounted: false,
    writable: false,
    // Важно: игра не падает и не ждёт. Мод просто не участвует.
    gameContinues: true,
    fixes,
    findings: scan.findings,
    honesty: 'Мод не «вылечен» и код не «дописан»: понять, что было удалено, невозможно, а дописанный код — это уже другой мод, которому нельзя доверять. Правильное действие — не запускать и играть дальше.',
  };
}

/** Быстрая проверка одиночного кода (для инструментов и тестов). */
export function scanCode(code) {
  if (typeof code !== 'string' || !code.trim()) {
    throw new RatCoreError('RC-309', 'Нечего проверять', 'Передай code: строку кода мода.');
  }
  const findings = inspectCode(code, { file: 'code' });
  return result(findings, { files: 0, scripts: 1 });
}
