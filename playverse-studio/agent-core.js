import { parseGitHubRepository } from './prompt-builder.js';

export const AGENT_PROJECT_CODE = /^PV-[A-HJ-NP-Z2-9]{6}-[A-HJ-NP-Z2-9]{6}$/;
export const MAX_AGENT_IDEA_LENGTH = 1200;
export const MAX_AGENT_HTML_LENGTH = 180_000;

export function normalizeAgentRepository(value) {
  return parseGitHubRepository(value);
}

export function createAgentShareUrl(pageUrl, projectCode) {
  if (!AGENT_PROJECT_CODE.test(String(projectCode || ''))) throw new Error('Некорректный код проекта.');
  const url = new URL(pageUrl);
  url.search = '';
  url.hash = '';
  url.searchParams.set('code', projectCode);
  return url.toString();
}

export function validateGeneratedHtml(value) {
  if (typeof value !== 'string' || value.length < 80 || value.length > MAX_AGENT_HTML_LENGTH) {
    return { ok: false, error: `HTML должен содержать от 80 до ${MAX_AGENT_HTML_LENGTH} символов.` };
  }
  if (!/<!doctype\s+html/i.test(value) || !/<html\b/i.test(value) || !/<body\b/i.test(value) || !/<\/html\s*>/i.test(value)) {
    return { ok: false, error: 'Ожидался полный HTML-документ с DOCTYPE, html и body.' };
  }
  const forbidden = [
    [/<\s*(?:iframe|frame|object|embed|form|base)\b/i, 'Встроенные фреймы, формы и внешние объекты запрещены.'],
    [/<\s*meta\b[^>]*http-equiv\s*=\s*["']?refresh\b/i, 'Автоматические перенаправления запрещены.'],
    [/\b(?:src|href|action|poster)\s*=\s*["']\s*(?:https?:)?\/\//i, 'Внешние ресурсы запрещены: HTML должен быть самодостаточным.'],
    [/@import\s+(?:url\s*\()?\s*["']?\s*(?:https?:)?\/\//i, 'Внешние CSS-импорты запрещены.'],
    [/url\(\s*["']?\s*(?:https?:)?\/\//i, 'Внешние CSS-ресурсы запрещены.'],
    [/\b(?:fetch|XMLHttpRequest|WebSocket|EventSource|importScripts|eval|Function)\s*\(/i, 'Сетевой доступ и динамическое выполнение кода запрещены.'],
    [/\b(?:localStorage|sessionStorage|indexedDB|serviceWorker)\b/i, 'Доступ к хранилищу браузера запрещён в игровой песочнице.'],
  ];
  for (const [pattern, error] of forbidden) {
    if (pattern.test(value)) return { ok: false, error };
  }
  return { ok: true, html: value };
}

export function sandboxDocument(value) {
  const checked = validateGeneratedHtml(value);
  if (!checked.ok) throw new Error(checked.error);
  const policy = '<meta http-equiv="Content-Security-Policy" content="default-src \'none\'; script-src \'unsafe-inline\'; style-src \'unsafe-inline\'; img-src data: blob:; font-src data:; media-src data: blob:; connect-src \'none\'; form-action \'none\'; frame-src \'none\'; object-src \'none\'; base-uri \'none\'">';
  if (/<head\b[^>]*>/i.test(checked.html)) return checked.html.replace(/(<head\b[^>]*>)/i, `$1${policy}`);
  return checked.html.replace(/(<html\b[^>]*>)/i, `$1<head>${policy}</head>`);
}

export function createProjectCode(randomBytes = globalThis.crypto?.getRandomValues?.bind(globalThis.crypto)) {
  if (typeof randomBytes !== 'function') throw new Error('Для кода проекта нужен криптографический генератор случайных чисел.');
  const alphabet = 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789';
  const bytes = randomBytes(new Uint8Array(12));
  const symbols = [...bytes].map((byte) => alphabet[byte % alphabet.length]);
  return `PV-${symbols.slice(0, 6).join('')}-${symbols.slice(6).join('')}`;
}
