/*
 * Safe Script Guard v1
 *
 * This is deliberately NOT a JavaScript interpreter. Scripts are parsed as
 * newline-delimited, allow-listed commands and can only mutate named scene
 * objects through the functions in studio.js. No eval/new Function/import,
 * browser globals, file APIs, storage APIs or network APIs are exposed.
 */

export const MAX_SCRIPT_LENGTH = 12_000;
export const MAX_SCRIPT_LINES = 100;
export const MAX_COMMAND_LENGTH = 300;
export const MAX_OBJECT_NAME_LENGTH = 60;

const THREAT_RULES = [
  { label: 'динамическое выполнение кода', pattern: /\b(?:eval|Function|AsyncFunction|GeneratorFunction)\b/i },
  { label: 'загрузка модулей или кода', pattern: /\b(?:import|require|export)\b/i },
  { label: 'сетевой доступ', pattern: /\b(?:fetch|XMLHttpRequest|WebSocket|EventSource|sendBeacon)\b/i },
  { label: 'доступ к странице или окну', pattern: /\b(?:window|document|globalThis|self|parent|top|location|navigator)\b/i },
  { label: 'доступ к браузерному хранилищу', pattern: /\b(?:localStorage|sessionStorage|indexedDB|cookie|serviceWorker)\b/i },
  { label: 'встраивание HTML или внешнего скрипта', pattern: /<\s*\/?\s*(?:script|iframe|object|embed)\b|javascript\s*:|data\s*:\s*text\/html/i },
  { label: 'обфускация или побочный канал', pattern: /\b(?:atob|btoa|fromCharCode|postMessage|open)\s*\(/i },
];

const ALLOWED_COMMANDS = new Set(['move', 'rotate', 'scale', 'color', 'spin', 'log']);
const SAFE_NAME = (value) => typeof value === 'string'
  && value.trim().length > 0
  && value.length <= MAX_OBJECT_NAME_LENGTH
  && !/[\u0000-\u001f\u007f]/.test(value);
const SAFE_NUMBER = (value) => typeof value === 'number' && Number.isFinite(value) && Math.abs(value) <= 10_000;

function error(line, message, code = 'SCRIPT_INVALID') {
  return { line, message, code };
}

function validateCommand(name, args, line) {
  if (!ALLOWED_COMMANDS.has(name)) return error(line, `Команда «${name}» не разрешена.`, 'SCRIPT_COMMAND');

  if (name === 'log') {
    if (args.length !== 1 || typeof args[0] !== 'string' || args[0].length > 160) {
      return error(line, 'log ожидает одну строку длиной до 160 символов.', 'SCRIPT_ARGS');
    }
    return null;
  }

  if (name === 'color') {
    if (args.length !== 2 || !SAFE_NAME(args[0]) || typeof args[1] !== 'string' || !/^#[0-9a-f]{6}$/i.test(args[1])) {
      return error(line, 'color ожидает имя объекта и цвет вида #RRGGBB.', 'SCRIPT_ARGS');
    }
    return null;
  }

  if (name === 'scale') {
    if (args.length !== 2 || !SAFE_NAME(args[0]) || !SAFE_NUMBER(args[1]) || args[1] < 0.01 || args[1] > 100) {
      return error(line, 'scale ожидает имя объекта и размер от 0.01 до 100.', 'SCRIPT_ARGS');
    }
    return null;
  }

  if (name === 'move' || name === 'rotate' || name === 'spin') {
    if (args.length !== 4 || !SAFE_NAME(args[0]) || !args.slice(1).every(SAFE_NUMBER)) {
      return error(line, `${name} ожидает имя объекта и три конечных числа.`, 'SCRIPT_ARGS');
    }
    return null;
  }

  return error(line, 'Неизвестная команда.', 'SCRIPT_COMMAND');
}

/** Parse and safety-scan the limited Studio command language. */
export function scanSafeScript(source) {
  const text = typeof source === 'string' ? source : '';
  const errors = [];
  const commands = [];

  if (text.length > MAX_SCRIPT_LENGTH) {
    errors.push(error(0, `Скрипт длиннее лимита ${MAX_SCRIPT_LENGTH} символов.`, 'SCRIPT_SIZE'));
    return { ok: false, errors, commands: [] };
  }

  const lines = text.split(/\r?\n/);
  if (lines.length > MAX_SCRIPT_LINES) {
    errors.push(error(0, `В скрипте больше ${MAX_SCRIPT_LINES} строк.`, 'SCRIPT_LINES'));
    return { ok: false, errors, commands: [] };
  }

  for (let index = 0; index < lines.length; index += 1) {
    const lineNo = index + 1;
    const raw = lines[index];
    const line = raw.trim();
    if (!line || line.startsWith('#')) continue;

    for (const rule of THREAT_RULES) {
      if (rule.pattern.test(line)) {
        errors.push(error(lineNo, `Заблокировано: ${rule.label}.`, 'SCRIPT_THREAT'));
        break;
      }
    }
    if (errors.some((entry) => entry.line === lineNo)) continue;

    if (line.length > MAX_COMMAND_LENGTH) {
      errors.push(error(lineNo, `Строка длиннее лимита ${MAX_COMMAND_LENGTH} символов.`, 'SCRIPT_SIZE'));
      continue;
    }

    // Strict syntax: command name + one JSON argument list. Chaining, blocks,
    // member access, operators and JavaScript syntax are rejected by design.
    const match = line.match(/^([A-Za-z][A-Za-z0-9]*)\s*\((.*)\)\s*;?$/);
    if (!match) {
      errors.push(error(lineNo, 'Ожидается одна команда из списка ниже; выражения и цепочки запрещены.', 'SCRIPT_SYNTAX'));
      continue;
    }

    const [, name, argumentText] = match;
    let args;
    try {
      args = JSON.parse(`[${argumentText}]`);
    } catch {
      errors.push(error(lineNo, 'Аргументы должны быть корректным JSON: строки — в двойных кавычках.', 'SCRIPT_ARGS'));
      continue;
    }

    const invalid = validateCommand(name, args, lineNo);
    if (invalid) {
      errors.push(invalid);
      continue;
    }
    commands.push({ name, args, line: lineNo });
  }

  return { ok: errors.length === 0, errors, commands: errors.length ? [] : commands };
}

export function scriptSafetySummary(source) {
  const result = scanSafeScript(source);
  if (result.ok) return { ...result, summary: `${result.commands.length} безопасных команд` };
  return { ...result, summary: result.errors[0]?.message || 'Скрипт заблокирован' };
}

/** Safely retarget allow-listed commands when an object is renamed. */
export function replaceScriptObjectName(source, oldName, newName) {
  const result = scanSafeScript(source);
  if (!result.ok || oldName === newName) return source;
  const lines = source.split(/\r?\n/);
  for (const command of result.commands) {
    if (command.name === 'log' || command.args[0] !== oldName) continue;
    const args = [newName, ...command.args.slice(1)].map((value) => JSON.stringify(value)).join(', ');
    lines[command.line - 1] = `${command.name}(${args})`;
  }
  return lines.join('\n');
}

/** Drop commands referencing a deleted object, keeping comments and blank lines. */
export function removeScriptObjectCommands(source, objectName) {
  const result = scanSafeScript(source);
  if (!result.ok) return source;
  const lines = source.split(/\r?\n/);
  for (const command of result.commands) {
    if (command.name !== 'log' && command.args[0] === objectName) lines[command.line - 1] = '';
  }
  return lines.join('\n');
}
