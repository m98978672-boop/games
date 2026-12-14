import { APP_SOURCE_FILES } from '../generated/app-source-data.mjs';

const MAX_RETURN_CHARS = 24_000;

export function listAppSourceFiles() {
  const files = Object.entries(APP_SOURCE_FILES).map(([path, text]) => ({
    path,
    bytes: typeof Buffer !== 'undefined' && typeof Buffer.byteLength === 'function' ? Buffer.byteLength(text, 'utf8') : text.length * 2,
    lines: text.split('\n').length,
  }));
  return files.sort((a, b) => a.path.localeCompare(b.path));
}

export function readAppSourceFile(path) {
  const key = String(path ?? '').trim().replace(/^\.?\//, '');
  const text = APP_SOURCE_FILES[key];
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
