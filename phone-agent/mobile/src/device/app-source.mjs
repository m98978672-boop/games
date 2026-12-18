import { APP_SOURCE_FILES } from '../generated/app-source-data.mjs';

const MAX_RETURN_CHARS = 24_000;

const overrides = new Map(); // path -> patched working copy (self-edits)
let persistOverride = null; // async (path, text) => void — wired to encrypted storage

export function configureAppSourceStore({ persist } = {}) {
  persistOverride = typeof persist === 'function' ? persist : null;
}

export function applyAppSourceOverride(path, text) {
  overrides.set(normalizeKey(path), text);
}

export function writeAppSourceFile(path, text) {
  const key = normalizeKey(path);
  if (typeof text !== 'string' || !text.trim()) throw new Error('writeAppSourceFile requires non-empty source text.');
  if (text.length > 30_000) throw new Error('writeAppSourceFile text exceeds 30,000 characters.');
  if (!(key in APP_SOURCE_FILES) && !overrides.has(key)) {
    const available = listAppSourceFiles().map((f) => f.path);
    throw new Error(`Unknown source file "${key.slice(0, 120)}". Available: ${available.slice(0, 30).join(', ')}`);
  }
  overrides.set(key, text);
  if (persistOverride) void persistOverride(key, text);
  return { path: key, text };
}

export function getAppSourceOverrides() {
  return Object.fromEntries(overrides);
}

function normalizeKey(path) {
  return String(path ?? '').trim().replace(/^\.?\//, '');
}

export function listAppSourceFiles() {
  const merged = { ...APP_SOURCE_FILES, ...Object.fromEntries(overrides) };
  const files = Object.entries(merged).map(([path, text]) => ({
    path,
    bytes: typeof Buffer !== 'undefined' && typeof Buffer.byteLength === 'function' ? Buffer.byteLength(text, 'utf8') : text.length * 2,
    lines: text.split('\n').length,
  }));
  return files.sort((a, b) => a.path.localeCompare(b.path));
}

export function readAppSourceFile(path) {
  const key = normalizeKey(path);
  const text = overrides.has(key) ? overrides.get(key) : APP_SOURCE_FILES[key];
  if (typeof text !== 'string') {
    const available = listAppSourceFiles().map((f) => f.path);
    throw new Error(`Unknown source file "${key.slice(0, 120)}". Available: ${available.slice(0, 30).join(', ')}`);
  }
  const clipped = text.length > MAX_RETURN_CHARS
    ? `${text.slice(0, MAX_RETURN_CHARS)}\n… [truncated for the chat; ask for a specific line range or another file]`
    : text;
  return { path: key, text: clipped, truncated: clipped !== text, totalChars: text.length };
}

export function describeAppSourceCatalog() {
  const files = listAppSourceFiles();
  return `${files.length} файлов исходного кода приложения доступны для просмотра. Запросите конкретный файл действием read_app_source.\n${files.map((f) => `${f.path} (${f.lines} строк)`).join('\n')}`;
}
