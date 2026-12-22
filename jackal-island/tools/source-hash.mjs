// Отпечаток исходников игры. Сборка пишет его в первую строку game.bundle.js,
// а tests/bundle.mjs сверяет — так бандл не может тихо отстать от src/.
import { createHash } from 'node:crypto';
import { readdirSync, readFileSync } from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

export const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');

export function sourceHash() {
  const src = path.join(root, 'src');
  const files = readdirSync(src, { recursive: true })
    .map((file) => file.split(path.sep).join('/'))
    .filter((file) => file.endsWith('.js'))
    .sort();
  const hash = createHash('sha256');
  for (const file of files) {
    // На Windows git может выдать CRLF — отпечаток от этого не меняется.
    hash.update(`${file}\n${readFileSync(path.join(src, file), 'utf8').replace(/\r\n/g, '\n')}\n`);
  }
  return hash.digest('hex').slice(0, 16);
}
