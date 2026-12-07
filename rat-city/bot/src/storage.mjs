/* ============================================================
   RAT CITY — хранилище профилей (bot/src/storage.mjs)
   ------------------------------------------------------------
   Фундамент: JSON-файл на диске (bot/data/profiles.json).
   Контракт специально минимален, чтобы позже заменить его
   на Supabase/Redis без переписывания бота:
     get(userId) · save(profile) · top(n) · all()
   Файлы данных не попадают в git (см. rat-city/.gitignore).
   ============================================================ */
import { readFileSync, writeFileSync, mkdirSync, existsSync, renameSync } from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const DATA_DIR = path.resolve(__dirname, '../data');
const DATA_FILE = path.join(DATA_DIR, 'profiles.json');

export function createMemoryStore(seed = {}) {
  const map = new Map(Object.entries(seed));
  return {
    get: (id) => map.get(String(id)) || null,
    save(profile) { map.set(String(profile.id), profile); return profile; },
    all: () => [...map.values()],
    top: (n = 10) => [...map.values()]
      .sort((a, b) => (b.respect + b.choicesRight * 3) - (a.respect + a.choicesRight * 3))
      .slice(0, n),
    size: () => map.size,
  };
}

export function createFileStore(file = DATA_FILE) {
  let data = {};
  try {
    if (existsSync(file)) data = JSON.parse(readFileSync(file, 'utf8')) || {};
  } catch { data = {}; }
  const api = createMemoryStore(data);
  const flush = () => {
    try {
      mkdirSync(path.dirname(file), { recursive: true });
      const tmp = file + '.tmp';
      writeFileSync(tmp, JSON.stringify(Object.fromEntries(api.all().map((p) => [p.id, p])), null, 2), 'utf8');
      renameSync(tmp, file);
    } catch (err) {
      console.warn('[storage] не удалось сохранить профили:', err && err.message);
    }
  };
  const save = api.save;
  api.save = (profile) => { const res = save(profile); flush(); return res; };
  api.file = file;
  return api;
}
