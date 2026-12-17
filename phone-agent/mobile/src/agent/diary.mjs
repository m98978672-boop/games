const DIARY_KEY = 'phone-agent.diary.v1';
const MAX_ENTRIES = 200;
const MAX_TEXT_CHARS = 2_000;
const LIST_LIMIT_DEFAULT = 50;
const CONTEXT_MAX_ENTRIES = 12;
const CONTEXT_MAX_CHARS = 1_200;
const ID_PATTERN = /^diary-[0-9]{10,20}-[a-z0-9]{6,12}$/;

function nowIso() {
  return new Date().toISOString();
}

function makeId() {
  return `diary-${Date.now()}-${Math.random().toString(36).slice(2, 10)}`;
}

function validateText(text) {
  if (typeof text !== 'string') throw new TypeError('diary entry text must be a string');
  const trimmed = text.trim();
  if (!trimmed) throw new Error('diary entry text must not be empty');
  if (trimmed.length > MAX_TEXT_CHARS) {
    throw new RangeError(`diary entry text must be at most ${MAX_TEXT_CHARS} characters`);
  }
  return trimmed;
}

function normalizeEntry(raw, index) {
  if (!raw || typeof raw !== 'object') {
    throw new Error(`Saved diary entry #${index} is invalid; refusing to replace the diary.`);
  }
  if (typeof raw.id !== 'string' || !ID_PATTERN.test(raw.id)) {
    throw new Error(`Saved diary entry #${index} has an invalid id; refusing to replace the diary.`);
  }
  if (typeof raw.text !== 'string' || !raw.text.trim() || raw.text.length > MAX_TEXT_CHARS) {
    throw new Error(`Saved diary entry #${index} has invalid text; refusing to replace the diary.`);
  }
  if (typeof raw.createdAt !== 'string' || Number.isNaN(Date.parse(raw.createdAt))) {
    throw new Error(`Saved diary entry #${index} has an invalid date; refusing to replace the diary.`);
  }
  return { id: raw.id, text: raw.text.trim(), createdAt: raw.createdAt };
}

function parseDiary(raw) {
  if (raw === null || raw === undefined) return [];
  let parsed;
  try {
    parsed = JSON.parse(raw);
  } catch {
    throw new Error('Saved diary data is invalid; refusing to replace it.');
  }
  if (!parsed || !Array.isArray(parsed.entries)) {
    throw new Error('Saved diary data is invalid; refusing to replace it.');
  }
  return parsed.entries.map(normalizeEntry);
}

/**
 * The user's private memory diary: durable facts and notes the assistant
 * remembers between conversations. Entries live in the app's encrypted
 * SQLCipher key-value storage only — they never leave the device and the
 * cloud route never receives them. Every entry is visible in the app and
 * can be deleted individually or together.
 */
export function createDiary({ storage, idFactory = makeId, now = nowIso } = {}) {
  if (!storage || typeof storage.getItem !== 'function' || typeof storage.setItem !== 'function') {
    throw new TypeError('diary storage must implement getItem() and setItem()');
  }
  if (typeof idFactory !== 'function') throw new TypeError('idFactory must be a function');
  if (typeof now !== 'function') throw new TypeError('now must be a function');

  // Serialize loads and saves so a read-modify-write can never lose an entry.
  let queue = Promise.resolve();
  const exclusive = (task) => {
    const run = queue.then(task, task);
    queue = run.then(() => {}, () => {});
    return run;
  };

  const load = async () => parseDiary(await storage.getItem(DIARY_KEY));

  const save = async (entries) => {
    await storage.setItem(DIARY_KEY, JSON.stringify({ version: 1, entries }));
  };

  return {
    async add(text) {
      const entry = { id: idFactory(), text: validateText(text), createdAt: now() };
      return exclusive(async () => {
        const entries = await load();
        entries.push(entry);
        if (entries.length > MAX_ENTRIES) entries.splice(0, entries.length - MAX_ENTRIES);
        await save(entries);
        return { ...entry };
      });
    },

    async list({ limit = LIST_LIMIT_DEFAULT, query = '' } = {}) {
      const max = Number.isInteger(limit) && limit > 0 ? Math.min(limit, MAX_ENTRIES) : LIST_LIMIT_DEFAULT;
      const needle = typeof query === 'string' ? query.trim().toLowerCase() : '';
      return exclusive(async () => {
        const entries = await load();
        const filtered = needle
          ? entries.filter((entry) => entry.text.toLowerCase().includes(needle))
          : entries.slice();
        filtered.reverse();
        return filtered.slice(0, max).map((entry) => ({ ...entry }));
      });
    },

    async remove(id) {
      if (typeof id !== 'string' || !ID_PATTERN.test(id)) throw new TypeError('entry id is invalid');
      return exclusive(async () => {
        const entries = await load();
        const remaining = entries.filter((entry) => entry.id !== id);
        if (remaining.length === entries.length) return false;
        await save(remaining);
        return true;
      });
    },

    async clear() {
      return exclusive(async () => {
        if (typeof storage.removeItem === 'function') {
          await storage.removeItem(DIARY_KEY);
        } else {
          await storage.setItem(DIARY_KEY, JSON.stringify({ version: 1, entries: [] }));
        }
        return true;
      });
    },

    /**
     * Compact excerpt of the diary for the local model's system prompt.
     * Returns '' when the diary is empty so callers can skip the section.
     */
    async formatSystemBlock() {
      const entries = await exclusive(async () => (await load()).slice());
      if (!entries.length) return '';
      const lines = [];
      let used = 0;
      for (const entry of entries.slice(-CONTEXT_MAX_ENTRIES).reverse()) {
        const date = entry.createdAt.slice(0, 10);
        const text = entry.text.length > 160 ? `${entry.text.slice(0, 157)}…` : entry.text;
        const line = `- ${date}: ${text}`;
        if (used + line.length + 1 > CONTEXT_MAX_CHARS) break;
        lines.push(line);
        used += line.length + 1;
      }
      if (!lines.length) return '';
      return `ДНЕВНИК (личные запомненные факты пользователя, хранятся только на устройстве; не выдумывай ничего сверх этого):\n${lines.join('\n')}`;
    },

    async count() {
      return exclusive(async () => (await load()).length);
    },
  };
}

export const DIARY_LIMITS = Object.freeze({
  MAX_ENTRIES,
  MAX_TEXT_CHARS,
  LIST_LIMIT_DEFAULT,
  CONTEXT_MAX_ENTRIES,
  CONTEXT_MAX_CHARS,
});
