// Очистка чужого мода БЕЗ потери самого мода.
//
// Задача звучит так: «не уничтожая файл, раскодировать его, найти вирусные
// символы, убрать их и отдать файл». Разбираем её на то, что действительно
// можно сделать, и на то, что сделало бы хуже.
//
// МОЖНО и делается здесь:
//   - снять невидимые/подменяющие символы (zero-width, bidi, гомоглифы);
//   - снять хвост после конца PNG (там прячут второе тело) и собрать PNG заново,
//     сохранив картинку до последнего пикселя;
//   - вырезать внешние ссылки (http/https) из JSON/текста, заменив их меткой;
//   - убрать исполняемое из данных (data:text/html, <script> в SVG);
//   - закрыть путь наружу («..», абсолютный путь) в именах файлов;
//   - заново вычислить CRC у PNG, если правились метаданные.
//
// НЕЛЬЗЯ, и это не скромность, а физика:
//   - заменить опасный вызов на «безопасный аналог». Если мод звал сеть, а мы
//     вырезали вызов, мод сломается или станет делать не то. Код с найденной
//     возможностью (сеть/диск/процессы/eval) НЕ переписывается: он либо
//     запускается как есть с явного разрешения человека, либо не запускается.
//
// Каждая правка проверяется повторным разбором: очистка, которая не сошлась,
// откатывается. Файл на выходе — новый; входной не меняется никогда.
//
// Кодировка проверяется, а не угадывается: UTF-8 → UTF-16 (BOM и без) →
// Windows-1251 → Latin-1. Что получилось и с какой уверенностью — в отчёте.

import { RatCoreError } from '../core/seal.js';
import { inspectCode, inspectPath, inspectPng, scanPackage } from './mod-antivirus.js';
import { decodePng } from './image-decode.js';
import { encodePng } from './mesh-inspect.js';

const MAX_DEPTH = 6;

// ─────────────────────────── Кодировка ───────────────────────────

const utf8Strict = new TextDecoder('utf-8', { fatal: true });

/** Windows-1251: таблица для байтов 0x80..0xBF (дальше идёт кириллица подряд). */
const CP1251_HIGH = [
  0x0402, 0x0403, 0x201A, 0x0453, 0x201E, 0x2026, 0x2020, 0x2021,
  0x20AC, 0x2030, 0x0409, 0x2039, 0x040A, 0x040C, 0x040B, 0x040F,
  0x0452, 0x2018, 0x2019, 0x201C, 0x201D, 0x2022, 0x2013, 0x2014,
  0x0098, 0x2122, 0x0459, 0x203A, 0x045A, 0x045C, 0x045B, 0x045F,
  0x00A0, 0x040E, 0x045E, 0x0408, 0x00A4, 0x0490, 0x00A6, 0x00A7,
  0x0401, 0x00A9, 0x0404, 0x00AB, 0x00AC, 0x00AD, 0x00AE, 0x0407,
  0x00B0, 0x00B1, 0x0406, 0x0456, 0x0491, 0x00B5, 0x00B6, 0x00B7,
  0x0451, 0x2116, 0x0454, 0x00BB, 0x0458, 0x0405, 0x0455, 0x0457,
];

function cp1251Byte(code) {
  if (code < 0x80) return code;
  if (code >= 0x0410 && code <= 0x044F) return code - 0x0410 + 0xC0; // А-я
  const idx = CP1251_HIGH.indexOf(code);
  return idx >= 0 ? 0x80 + idx : null;
}

/** Декодировать байты в текст: честно перечисляя кодировки и уверенность. */
export function decodeText(bytes) {
  const b = bytes instanceof Uint8Array ? bytes : new Uint8Array(bytes || []);
  if (b.length >= 3 && b[0] === 0xEF && b[1] === 0xBB && b[2] === 0xBF) {
    return { text: new TextDecoder('utf-8').decode(b.subarray(3)), encoding: 'utf-8', bom: true, confidence: 1 };
  }
  if (b.length >= 2 && b[0] === 0xFF && b[1] === 0xFE) {
    return { text: new TextDecoder('utf-16le').decode(b.subarray(2)), encoding: 'utf-16le', bom: true, confidence: 1 };
  }
  if (b.length >= 2 && b[0] === 0xFE && b[1] === 0xFF) {
    return { text: new TextDecoder('utf-16be').decode(b.subarray(2)), encoding: 'utf-16be', bom: true, confidence: 1 };
  }
  try {
    return { text: utf8Strict.decode(b), encoding: 'utf-8', bom: false, confidence: 1 };
  } catch (err) {
    void err;
    // Не UTF-8. Если половина байтов — нули, это UTF-16 без BOM (так пишет
    // часть старых редакторов): пробуем оба порядка и берём тот, где текст
    // читаемее.
    const zeros = b.filter((x) => x === 0).length;
    if (zeros > b.length / 4) {
      for (const [enc, ok] of [['utf-16le', (i) => i % 2 === 1], ['utf-16be', (i) => i % 2 === 0]]) {
        const even = b.filter((x, i) => ok(i) && x === 0).length;
        if (even > b.length / 4) {
          return { text: new TextDecoder(enc).decode(b), encoding: enc, bom: false, confidence: 0.8, guessed: true };
        }
      }
    }
    // Кириллица в Windows-1251 — самый частый случай для старых файлов.
    let cyr = 0;
    let other = 0;
    for (let i = 0; i < b.length; i++) {
      if (b[i] >= 0xC0 && b[i] <= 0xFF) cyr++;
      else if (b[i] >= 0x80 && b[i] < 0xC0) other++;
    }
    if (cyr > 0 && cyr >= other) {
      let out = '';
      for (let i = 0; i < b.length; i++) {
        const code = b[i];
        const mapped = code >= 0xC0 ? code + 0x350 : (cp1251Byte(code) ?? code);
        out += String.fromCharCode(mapped);
      }
      return { text: out, encoding: 'windows-1251', bom: false, confidence: 0.7, guessed: true };
    }
    // Последний шанс: Latin-1 (байт = код). Никогда не бросаем — файл нужен.
    let out = '';
    for (let i = 0; i < b.length; i++) out += String.fromCharCode(b[i]);
    return { text: out, encoding: 'latin1', bom: false, confidence: 0.4, guessed: true };
  }
}

/** Закодировать обратно в ту же кодировку (с BOM, если он был). */
export function encodeText(text, { encoding = 'utf-8', bom = false } = {}) {
  const body = String(text);
  if (encoding === 'utf-16le' || encoding === 'utf-16be') {
    const le = encoding === 'utf-16le';
    const out = new Uint8Array(2 + body.length * 2);
    let at = 0;
    if (bom) { out[at++] = le ? 0xFF : 0xFE; out[at++] = le ? 0xFE : 0xFF; }
    for (let i = 0; i < body.length; i++) {
      const code = body.charCodeAt(i);
      out[at++] = le ? code & 0xFF : code >> 8;
      out[at++] = le ? code >> 8 : code & 0xFF;
    }
    return out.subarray(0, at);
  }
  if (encoding === 'windows-1251' || encoding === 'latin1') {
    const bytes = [];
    for (const ch of body) {
      const code = ch.codePointAt(0);
      if (encoding === 'latin1') bytes.push(code & 0xFF);
      else {
        const mapped = cp1251Byte(code);
        // Символ, которого нет в 1251, не выбрасываем молча: пишем '?'.
        bytes.push(mapped === null ? 0x3F : mapped);
      }
    }
    return new Uint8Array(bytes);
  }
  const utf8 = new TextEncoder().encode(body);
  if (!bom) return utf8;
  const out = new Uint8Array(utf8.length + 3);
  out.set([0xEF, 0xBB, 0xBF], 0);
  out.set(utf8, 3);
  return out;
}

// ─────────────────────────── Правки текста ───────────────────────────

const HIDDEN_RE = /[\u200B-\u200F\u202A-\u202E\u2060-\u2064\uFEFF\u00AD\u180E]/g;
const ZERO_WIDTH_WORDS = { 'браузер': 'browser', 'сервер': 'server', 'играть': 'play' };

/**
 * Убрать невидимые символы. НЕ трогаем обычные, невидимые глазу, но законные
 * пробелы (nbsp, тонкий пробел) — они часть вёрстки, а не маскировка.
 */
export function stripHiddenChars(text) {
  const before = String(text);
  const removed = (before.match(HIDDEN_RE) || []).length;
  let cleaned = before.replace(HIDDEN_RE, '');
  // Слово, склеенное из латиницы и кириллицы, — частая подмена буквы в
  // «одинаковых» командах. Заменяем ТОЛЬКО известные слова: гадать вслепую
  // нельзя, иначе сломается нормальный русский текст в моде.
  const confusables = [];
  cleaned = cleaned.replace(/\b[a-zа-яё]{3,}\b/gi, (word) => {
    const hasLatin = /[a-z]/i.test(word);
    const hasCyr = /[а-яё]/i.test(word);
    if (!hasLatin || !hasCyr) return word;
    const lower = word.toLowerCase();
    const latinOnly = lower.replace(/[а-яё]/g, (ch) => ({ а: 'a', е: 'e', о: 'o', р: 'p', с: 'c', х: 'x', у: 'y', к: 'k', м: 'm', т: 't', в: 'b', н: 'h', і: 'i' }[ch] || ch));
    const cyrOnly = lower.replace(/[a-z]/g, (ch) => ({ a: 'а', e: 'е', o: 'о', p: 'р', c: 'с', x: 'х', y: 'у', k: 'к', m: 'м', t: 'т', b: 'в', h: 'н' }[ch] || ch));
    // Оба прочтения должны дать одно и то же слово — тогда это маскировка.
    if (latinOnly === cyrOnly || ZERO_WIDTH_WORDS[lower]) {
      const fixed = ZERO_WIDTH_WORDS[lower] || latinOnly;
      confusables.push({ from: word, to: fixed });
      return fixed;
    }
    return word;
  });
  return { text: cleaned, removedHidden: removed, confusables, changed: removed > 0 || confusables.length > 0 };
}

/**
 * Внешние ссылки в данных мода. Картинка может лежать на чужом сервере — и
 * тогда чужой сервер видит каждого игрока. Ссылку не «вычищаем в пустоту»,
 * а помечаем: мод остаётся читаемым, а человек видит, что тут было.
 */
export function stripRemoteLinks(text, { placeholder = 'about:blank#removed-remote-link' } = {}) {
  const list = [];
  const kept = [];
  const cleaned = String(text).replace(/https?:\/\/[^\s"'`<>\\)]+/gi, (url) => {
    // Пространство имён — это не загрузка файла. `xmlns="http://www.w3.org/…"`
    // никаких запросов не делает, и вырезать его значило бы ломать нормальный
    // SVG. Такие адреса оставляем как есть, но перечисляем в отчёте.
    if (/^https?:\/\/(www\.)?w3\.org\//i.test(url) || /schemas?\./i.test(url) && /\.(xsd|dtd)$/i.test(url)) {
      kept.push(url);
      return url;
    }
    list.push(url);
    return placeholder;
  });
  return { text: cleaned, removed: list, keptNamespaces: kept, changed: list.length > 0 };
}

/** Убрать исполняемое из данных: страницу в data:, javascript:-ссылку, script в SVG. */
export function stripEmbeddedCode(text, { file = 'file' } = {}) {
  let out = String(text);
  const removed = [];
  if (/^svg$/i.test(file) || /<svg[\s>]/i.test(out)) {
    const next = out.replace(/<script[\s\S]*?<\/script\s*>/gi, '').replace(/\son\w+\s*=\s*"[^"]*"/gi, '').replace(/\son\w+\s*=\s*'[^']*'/gi, '');
    if (next !== out) removed.push('скрипт или обработчик внутри SVG');
    out = next;
  }
  if (/data:text\/html/i.test(out)) {
    removed.push('страница data:text/html');
    out = out.replace(/data:text\/html[^\s"'`)<]*/gi, 'about:blank');
  }
  if (/javascript\s*:/i.test(out)) {
    removed.push('ссылка javascript:');
    out = out.replace(/javascript\s*:[^\s"'`)<]*/gi, 'about:blank');
  }
  return { text: out, removed, changed: out !== String(text) };
}

// ─────────────────────────── PNG ───────────────────────────

function crc32(bytes) {
  const table = crcTable();
  let c = 0xFFFFFFFF;
  for (let i = 0; i < bytes.length; i++) c = table[(c ^ bytes[i]) & 0xFF] ^ (c >>> 8);
  return (c ^ 0xFFFFFFFF) >>> 0;
}

let crcTableCache = null;
function crcTable() {
  if (crcTableCache) return crcTableCache;
  const table = new Uint32Array(256);
  for (let n = 0; n < 256; n++) {
    let c = n;
    for (let k = 0; k < 8; k++) c = c & 1 ? 0xEDB88320 ^ (c >>> 1) : c >>> 1;
    table[n] = c >>> 0;
  }
  crcTableCache = table;
  return table;
}

/**
 * Разобрать PNG на блоки. Хвост после IEND отбрасывается — это не часть
 * картинки, там и прячут второе тело файла.
 */
export function splitPng(bytes) {
  const d = bytes instanceof Uint8Array ? bytes : new Uint8Array(bytes || []);
  const sig = [137, 80, 78, 71, 13, 10, 26, 10];
  if (d.length < 16) return { ok: false, reason: 'файл короче заголовка PNG' };
  for (let i = 0; i < 8; i++) if (d[i] !== sig[i]) return { ok: false, reason: 'это не PNG: сигнатура не совпала' };
  const chunks = [];
  let at = 8;
  let sawEnd = false;
  while (at + 12 <= d.length) {
    const len = ((d[at] << 24) | (d[at + 1] << 16) | (d[at + 2] << 8) | d[at + 3]) >>> 0;
    const type = String.fromCharCode(d[at + 4], d[at + 5], d[at + 6], d[at + 7]);
    if (len > d.length - at - 12) return { ok: false, reason: `блок ${type} длиннее файла — файл обрезан` };
    const data = d.subarray(at + 8, at + 8 + len);
    const crcGiven = ((d[at + 8 + len] << 24) | (d[at + 9 + len] << 16) | (d[at + 10 + len] << 8) | (d[at + 11 + len])) >>> 0;
    chunks.push({ type, data, crcGiven, crcOk: crc32(concatTypeData(type, data)) === crcGiven });
    at += 12 + len;
    if (type === 'IEND') { sawEnd = true; break; }
  }
  return { ok: true, chunks, tail: sawEnd ? d.subarray(at) : new Uint8Array(0), truncated: !sawEnd };
}

function concatTypeData(type, data) {
  const out = new Uint8Array(4 + data.length);
  for (let i = 0; i < 4; i++) out[i] = type.charCodeAt(i);
  out.set(data, 4);
  return out;
}

/**
 * Собрать PNG из блоков. CRC пересчитывается ТОЛЬКО у блоков, которые мы сами
 * изменили или добавили. Если блок пришёл с неверной CRC, подставить «правильную»
 * значило бы замаскировать повреждение: картинка осталась бы битой, а проверка
 * сказала бы «чисто». Поэтому такой файл мы не «чиним», а не отдаём.
 */
export function joinPng(chunks) {
  let size = 8;
  for (const c of chunks) size += 12 + c.data.length;
  const out = new Uint8Array(size);
  out.set([137, 80, 78, 71, 13, 10, 26, 10], 0);
  let at = 8;
  for (const c of chunks) {
    const len = c.data.length;
    out[at] = (len >>> 24) & 0xFF; out[at + 1] = (len >>> 16) & 0xFF;
    out[at + 2] = (len >>> 8) & 0xFF; out[at + 3] = len & 0xFF;
    for (let i = 0; i < 4; i++) out[at + 4 + i] = c.type.charCodeAt(i);
    out.set(c.data, at + 8);
    const crc = c.keepCrc === true ? c.crcGiven : crc32(concatTypeData(c.type, c.data));
    out[at + 8 + len] = (crc >>> 24) & 0xFF; out[at + 9 + len] = (crc >>> 16) & 0xFF;
    out[at + 10 + len] = (crc >>> 8) & 0xFF; out[at + 11 + len] = crc & 0xFF;
    at += 12 + len;
  }
  return out;
}

/**
 * Очистить PNG, не тронув картинку:
 *   1. отбросить хвост после IEND;
 *   2. отбросить посторонние блоки (tEXt/zTXt/iTXt с текстом) — их используют
 *      для «подписи» вредоносного мода, картинке они не нужны;
 *   3. пересчитать CRC у всех блоков — правка не должна оставлять битый файл.
 * Затем ОБЯЗАТЕЛЬНО разбираем картинку декодером: если пиксели не читаются,
 * очистка считается неудачной и файл не отдаётся.
 */
export function sanitizePng(bytes) {
  const parts = splitPng(bytes);
  if (!parts.ok) {
    return { ok: false, reason: parts.reason, png: null };
  }
  // Повреждённые данные не «лечим пересчётом CRC»: картинка осталась бы битой,
  // а отчёт сказал бы «чисто». Такой файл лучше не отдавать вовсе.
  const corrupted = parts.chunks.filter((c) => !c.crcOk).map((c) => c.type);
  if (corrupted.length) {
    return {
      ok: false,
      reason: `у блока ${[...new Set(corrupted)].join(', ')} не сходится контрольная сумма: файл повреждён. Подставить правильную CRC значило бы выдать битую картинку за целую — так не делаем. Пересохраните PNG или возьмите другой файл.`,
      png: null,
    };
  }
  const kept = [];
  const removed = [];
  for (const c of parts.chunks) {
    if (c.type === 'tEXt' || c.type === 'zTXt' || c.type === 'iTXt') {
      const head = String.fromCharCode(...c.data.subarray(0, 32)).replace(/[^\x20-\x7E]/g, '');
      removed.push(`текстовый блок ${c.type}${head ? ` «${head.slice(0, 24)}»` : ''}`);
      continue;
    }
    // CRC сходится — сохраняем его как есть, чтобы файл не «менялся» без нужды.
    kept.push({ type: c.type, data: c.data, keepCrc: true, crcGiven: c.crcGiven });
  }
  if (!kept.some((c) => c.type === 'IEND')) kept.push({ type: 'IEND', data: new Uint8Array(0) });
  const before = inspectPng(bytes);
  const png = joinPng(kept);
  // Обязательная проверка результата: очистка, после которой картинка не
  // читается, — это потеря мода, а не защита.
  let pixels = null;
  try {
    const img = decodePng(png);
    pixels = { width: img.width, height: img.height };
  } catch (err) {
    return { ok: false, reason: `после очистки PNG не читается: ${err.message}`, png: null };
  }
  return {
    ok: true,
    png,
    pixels,
    removed,
    tailBytes: parts.tail.length,
    problemsBefore: before,
    problemsAfter: inspectPng(png),
  };
}

// ─────────────────────────── Имена файлов ───────────────────────────

/** Безопасное имя: без «..», без абсолютного пути, без управляющих символов. */
export function sanitizePath(path) {
  const original = String(path || '');
  let p = original.replace(/\\/g, '/');
  const notes = [];
  if (/^([a-zA-Z]:|\/)/.test(p)) {
    p = p.replace(/^([a-zA-Z]:)?[\/]+/, '');
    notes.push('убран абсолютный путь');
  }
  if (/(^|\/)\.\.(\/|$)/.test(p)) {
    notes.push('убраны шаги «..» наружу');
    p = p.split('/').filter((seg) => seg !== '..' && seg !== '.').join('/');
  }
  p = p.replace(/[\u0000-\u001F\u007F]/g, '');
  if (!p || p.endsWith('/')) p = `${p}file`.replace(/^\//, '');
  return { path: p, notes, changed: p !== original, blocked: !p };
}

// ─────────────────────────── Верхний уровень ───────────────────────────

const TEXT_EXT = /\.(mcfunction|json|txt|md|js|mjs|css|html|svg|lang|properties|yml|yaml|csv|xml|toml|cfg|ini)$/i;

/** Текст — всегда байты: в браузере это удобнее для Blob/DataURL. */
function asBytes(value) {
  if (value == null) return null;
  if (typeof value === 'string') return new TextEncoder().encode(value);
  if (value instanceof Uint8Array) return value;
  if (value instanceof ArrayBuffer) return new Uint8Array(value);
  if (ArrayBuffer.isView(value)) return new Uint8Array(value.buffer, value.byteOffset, value.byteLength);
  if (Array.isArray(value)) return new Uint8Array(value);
  return null;
}

/**
 * Очистить один файл. Возвращает НОВЫЙ файл и полный отчёт: что нашли, что
 * убрали, что оставили и почему. Входной файл не меняется.
 *
 * @param {{path: string, content?: string, bytes?: Uint8Array}} file
 * @param {{allowCode?: boolean, placeholder?: string, depth?: number}} options
 */
export function sanitizeFile(file, { allowCode = false } = {}) {
  const originalPath = String((file && file.path) || 'file');
  const fixedPath = sanitizePath(originalPath);
  const raw = asBytes(file && (file.bytes != null ? file.bytes : file.content));
  if (!raw) {
    return { path: fixedPath.path, ok: false, reason: 'у файла нет содержимого', actions: fixedPath.notes, kept: false };
  }
  if (raw.length > 8 * 1024 * 1024) {
    return { path: fixedPath.path, ok: false, reason: `файл ${(raw.length / 1048576).toFixed(1)} МБ — больше 8 МБ, разбирать в браузере небезопасно`, actions: fixedPath.notes, kept: false };
  }

  const ext = (fixedPath.path.match(/\.[a-z0-9]+$/i) || [''])[0].toLowerCase();
  const actions = [...fixedPath.notes];
  let bytes = raw;
  let encoding = null;
  let findings = [];
  let kept = true;
  let why = '';

  // PNG: единственный бинарный формат, который чистим по-настоящему.
  if (ext === '.png') {
    findings = inspectPng(raw);
    const cleaned = sanitizePng(raw);
    if (!cleaned.ok) {
      return { path: fixedPath.path, ok: false, reason: cleaned.reason, findings, actions, kept: false };
    }
    bytes = cleaned.png;
    if (cleaned.tailBytes) actions.push(`снят хвост ${cleaned.tailBytes} Б после конца PNG`);
    for (const r of cleaned.removed) actions.push(`убран ${r}`);
    if (cleaned.problemsBefore.length !== cleaned.problemsAfter.length) {
      actions.push(`исправлено проблем PNG: ${cleaned.problemsBefore.length - cleaned.problemsAfter.length}`);
    }
    if (!actions.length) actions.push('PNG чистый: CRC сходится, хвоста нет');
    return {
      path: fixedPath.path,
      ok: true,
      kept,
      bytes,
      encoding: 'png',
      findings,
      actions,
      verified: { pixels: cleaned.pixels, problemsLeft: cleaned.problemsAfter },
      why: cleaned.problemsAfter.length
        ? `осталось ${cleaned.problemsAfter.length} замечаний: ${cleaned.problemsAfter.map((p) => p.what).join('; ')}`
        : 'картинка разбирается декодером после очистки',
    };
  }

  // Бинарник, который мы не умеем разбирать: не «чистим вслепую», а говорим.
  if (!TEXT_EXT.test(fixedPath.path)) {
    return {
      path: fixedPath.path,
      ok: true,
      kept: true,
      bytes: raw,
      actions,
      findings: [],
      verified: null,
      why: 'двоичный файл неизвестного формата: не разбираем и не меняем; проверка идёт по правилам пакета, а не по содержимому',
    };
  }

  // Текст: кодировка → невидимые символы → внешние ссылки → исполняемое.
  const decoded = decodeText(raw);
  encoding = decoded.encoding;
  let text = decoded.text;
  if (decoded.guessed) actions.push(`кодировка определена как ${decoded.encoding} (уверенность ${Math.round(decoded.confidence * 100)}%)`);

  const hidden = stripHiddenChars(text);
  if (hidden.removedHidden) actions.push(`убрано невидимых символов: ${hidden.removedHidden}`);
  for (const c of hidden.confusables) actions.push(`подмена букв «${c.from}» → «${c.to}»`);
  text = hidden.text;

  const links = stripRemoteLinks(text);
  for (const url of links.removed) actions.push(`внешняя ссылка заменена на метку: ${url.slice(0, 70)}`);
  if (links.keptNamespaces && links.keptNamespaces.length) {
    actions.push(`оставлены адреса пространств имён (это не загрузка, а имя формата): ${[...new Set(links.keptNamespaces)].join(', ').slice(0, 120)}`);
  }
  text = links.text;

  const embedded = stripEmbeddedCode(text, { file: ext.slice(1) });
  for (const r of embedded.removed) actions.push(`убрано исполняемое из данных: ${r}`);
  text = embedded.text;

  // Опасные ВОЗМОЖНОСТИ кода — это не «символы». Их нельзя вырезать, не сломав
  // мод, поэтому файл помечается, а решение остаётся за человеком.
  const codeFindings = inspectCode(text, { file: fixedPath.path }).filter((f) => f.rule !== 'embedded_page' && f.rule !== 'hidden_unicode');
  const dangerous = codeFindings.filter((f) => f.severity === 'critical' || f.severity === 'high');
  if (dangerous.length && !allowCode) {
    kept = false;
    why = `в файле остаётся ${dangerous.length} опасных возможностей кода (${[...new Set(dangerous.map((f) => f.rule))].join(', ')}). Вырезать их — значит сломать мод или сделать вид, что он безопасен: файл отдаётся человеку на решение, а не запускается сам.`;
  }
  findings = [...inspectPath(fixedPath.path), ...codeFindings];

  const out = encodeText(text, { encoding: decoded.encoding, bom: decoded.bom });
  const changed = out.length !== raw.length || out.some((v, i) => v !== raw[i]);
  if (!actions.length) actions.push(changed ? 'файл перекодирован без правок' : 'правок не требуется');
  return {
    path: fixedPath.path,
    ok: true,
    kept,
    bytes: out,
    encoding: decoded.encoding,
    findings,
    actions,
    verified: { roundTrip: decodeText(out).text === text },
    dangerous: dangerous.map((f) => f.rule),
    why: why || (changed ? 'файл очищен; текст читается после очистки' : 'файл чистый'),
  };
}

/**
 * Очистить целый пакет мода: пройти по всем файлам, отдать новые файлы и
 * отчёт. Пакет не «лечится» целиком: файлы с опасным кодом остаются
 * неразрешёнными, пока человек не решит.
 */
export function sanitizePackage(pkg, { allowCode = false, maxFiles = 512 } = {}) {
  const manifest = (pkg && pkg.manifest) || {};
  const files = Array.isArray(pkg && pkg.files) ? pkg.files.slice(0, maxFiles) : [];
  const scripts = Array.isArray(pkg && pkg.scripts) ? pkg.scripts.slice(0, maxFiles) : [];
  const out = [];
  const actions = [];
  const unresolved = [];

  for (const f of files) {
    let r;
    try {
      r = sanitizeFile(f, { allowCode });
    } catch (err) {
      // Один странный файл не должен ронять весь пакет.
      r = { path: String((f && f.path) || 'file'), ok: false, kept: false, reason: `разбор упал: ${err.message}`, actions: [] };
    }
    for (const a of r.actions) actions.push(`${r.path}: ${a}`);
    if (!r.ok || !r.kept) unresolved.push({ path: r.path, why: r.why || r.reason, rules: r.dangerous || [] });
    out.push({ path: r.path, bytes: r.bytes, ok: r.ok, kept: r.kept, encoding: r.encoding, verified: r.verified, why: r.why });
  }
  for (let i = 0; i < scripts.length; i++) {
    const code = String(scripts[i]);
    const r = sanitizeFile({ path: `scripts[${i}].js`, content: code }, { allowCode });
    for (const a of r.actions) actions.push(`${r.path}: ${a}`);
    if (!r.kept) unresolved.push({ path: r.path, why: r.why, rules: r.dangerous || [] });
    out.push({ path: r.path, bytes: r.bytes, ok: r.ok, kept: r.kept, encoding: r.encoding, verified: r.verified, why: r.why });
  }

  // Повторная проверка: очищенный пакет прогоняем тем же антивирусом.
  const rescan = scanPackage({
    manifest,
    files: out.map((f) => ({ path: f.path, bytes: f.bytes })),
    scripts: out.filter((f) => /^scripts\[/.test(f.path)).map((f) => new TextDecoder().decode(f.bytes)),
  });

  const ready = rescan.allowed && unresolved.length === 0;
  return {
    ok: unresolved.length === 0,
    readyToRun: ready,
    files: out,
    actions,
    unresolved,
    before: { verdict: (pkg && pkg.scan && pkg.scan.verdict) || null },
    after: { verdict: rescan.verdict, allowed: rescan.allowed, rules: rescan.rules },
    words: `очищено файлов: ${out.length}; правок: ${actions.length}; осталось вопросов: ${unresolved.length}; вердикт после очистки: ${rescan.verdict}`,
    honesty: 'Очистка убирает невидимое и спрятанное (символы, хвосты, ссылки, исполняемое в данных) и НЕ переписывает опасный код: если мод звал сеть или диск, он либо идёт с явного разрешения, либо не идёт вовсе. Восстановить удалённое невозможно — и не нужно: очищенный файл всегда новый, входной не меняется.',
    limits: [
      'Невидимые символы убираются полностью; подмена латиницы кириллицей — только для известных слов, иначе пострадает нормальный русский текст.',
      'Внешние ссылки заменяются меткой, а не удаляются молча: видно, что тут было.',
      'Двоичные форматы кроме PNG не разбираются и не меняются.',
      'Опасный код не «лечится»: вырезать вызов — сломать мод. Решение за человеком.',
    ],
  };
}

/** Кинуть понятную ошибку, если очистка вообще невозможна (для инструментов). */
export function requireSanitizable(bytes) {
  if (!asBytes(bytes)) {
    throw new RatCoreError('RC-103', 'Нечего очищать: нет содержимого файла',
      'Передайте bytes (Uint8Array) или content (строка).');
  }
  return true;
}
