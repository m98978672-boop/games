/* Конфигурация бота: всё из окружения, ничего не хардкодим.
   Токен приходит позже и кладётся в rat-city/.env (не в git). */
import { readFileSync, existsSync } from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const ENV_PATH = path.resolve(__dirname, '../../.env');

/** Простой парсер .env (KEY=VALUE, # комментарии, кавычки по краям). */
export function parseEnv(text) {
  const out = {};
  for (const raw of String(text || '').split(/\r?\n/)) {
    const line = raw.trim();
    if (!line || line.startsWith('#')) continue;
    const eq = line.indexOf('=');
    if (eq < 0) continue;
    const key = line.slice(0, eq).trim();
    let value = line.slice(eq + 1).trim();
    if ((value.startsWith('"') && value.endsWith('"')) || (value.startsWith("'") && value.endsWith("'"))) {
      value = value.slice(1, -1);
    }
    out[key] = value;
  }
  return out;
}

// Игра уже опубликована на GitHub Pages (ветка main). Это разумное значение
// по умолчанию: если PUBLIC_URL/GAME_URL не заданы, бот всё равно даст
// рабочую кнопку Mini App, а не заглушку. Свой хост перекрывает это значение.
export const DEFAULT_GAME_URL = 'https://m98978672-boop.github.io/games/rat-city/index.html';

export function loadConfig(env = process.env) {
  let fileEnv = {};
  if (existsSync(ENV_PATH)) {
    try { fileEnv = parseEnv(readFileSync(ENV_PATH, 'utf8')); } catch { /* пустой .env */ }
  }
  const merged = { ...fileEnv, ...env };
  const token = merged.BOT_TOKEN || '';
  const publicUrl = (merged.PUBLIC_URL || '').replace(/\/$/, '');
  return {
    token,
    hasToken: /^\d+:[A-Za-z0-9_-]{20,}$/.test(token),
    envPath: ENV_PATH,
    publicUrl,
    gameUrl: merged.GAME_URL || (publicUrl ? `${publicUrl}/index.html` : DEFAULT_GAME_URL),
    gameUrlFromDefault: !merged.GAME_URL && !publicUrl,
    roomUrl: merged.ROOM_URL || '',
    adminIds: String(merged.ADMIN_IDS || '').split(',').map((x) => x.trim()).filter(Boolean).map(Number),
    logLevel: merged.LOG_LEVEL || 'info',
  };
}
