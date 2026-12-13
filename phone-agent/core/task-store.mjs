function copyJson(value) {
  const encoded = JSON.stringify(value);
  if (encoded === undefined) throw new TypeError('task records must be JSON-serializable');
  return JSON.parse(encoded);
}

/**
 * Small queue store over an async key-value adapter (`getItem`/`setItem`).
 * The adapter can be backed by a native encrypted database on Android/iOS.
 * Mutations are serialized within this JS runtime; multi-process writers need
 * a transactional native store implementation instead.
 */
export class JsonTaskStore {
  #storage;
  #key;
  #tail = Promise.resolve();

  constructor(storage, { key = 'phone-agent.queue.v1' } = {}) {
    if (!storage || typeof storage.getItem !== 'function' || typeof storage.setItem !== 'function') {
      throw new TypeError('storage must implement async getItem(key) and setItem(key, value)');
    }
    if (typeof key !== 'string' || !key.trim()) throw new TypeError('storage key is required');
    this.#storage = storage;
    this.#key = key;
  }

  #exclusive(operation) {
    const result = this.#tail.then(operation, operation);
    this.#tail = result.then(() => undefined, () => undefined);
    return result;
  }

  async #readUnlocked() {
    const raw = await this.#storage.getItem(this.#key);
    if (raw === null || raw === undefined) return [];
    let records;
    try {
      records = JSON.parse(raw);
    } catch {
      throw new Error('Stored task queue is invalid JSON; refusing to overwrite it.');
    }
    if (!Array.isArray(records)) throw new Error('Stored task queue must be a JSON array.');
    const ids = new Set();
    for (const record of records) {
      if (!record || typeof record.id !== 'string' || !record.id.trim()) {
        throw new Error('Stored task queue contains a record without an id.');
      }
      if (ids.has(record.id)) throw new Error(`Stored task queue has duplicate id: ${record.id}`);
      ids.add(record.id);
    }
    return records;
  }

  async #writeUnlocked(records) {
    await this.#storage.setItem(this.#key, JSON.stringify(records));
  }

  list() {
    return this.#exclusive(async () => copyJson(await this.#readUnlocked()));
  }

  get(id) {
    return this.#exclusive(async () => {
      const record = (await this.#readUnlocked()).find((item) => item.id === id);
      return record ? copyJson(record) : null;
    });
  }

  insert(record) {
    const copy = copyJson(record);
    if (!copy || typeof copy.id !== 'string' || !copy.id.trim()) throw new TypeError('record.id is required');
    return this.#exclusive(async () => {
      const records = await this.#readUnlocked();
      if (records.some((item) => item.id === copy.id)) throw new Error(`task already exists: ${copy.id}`);
      records.push(copy);
      await this.#writeUnlocked(records);
      return copyJson(copy);
    });
  }

  update(id, patch) {
    return this.#update(id, null, patch);
  }

  updateIfState(id, expectedStates, patch) {
    if (!Array.isArray(expectedStates) || expectedStates.length === 0 || expectedStates.some((state) => typeof state !== 'string')) {
      throw new TypeError('expectedStates must be a non-empty array of state names');
    }
    return this.#update(id, new Set(expectedStates), patch);
  }

  #update(id, expectedStates, patch) {
    const safePatch = copyJson(patch);
    if (!safePatch || typeof safePatch !== 'object' || Array.isArray(safePatch)) {
      throw new TypeError('patch must be an object');
    }
    if (safePatch.id !== undefined && safePatch.id !== id) throw new TypeError('task id cannot be changed');
    return this.#exclusive(async () => {
      const records = await this.#readUnlocked();
      const index = records.findIndex((item) => item.id === id);
      if (index < 0) return null;
      const current = records[index];
      if (expectedStates && !expectedStates.has(current.state)) return null;
      const updated = { ...current, ...safePatch, id };
      records[index] = updated;
      await this.#writeUnlocked(records);
      return copyJson(updated);
    });
  }

  remove(id) {
    return this.#exclusive(async () => {
      const records = await this.#readUnlocked();
      const index = records.findIndex((item) => item.id === id);
      if (index < 0) return false;
      records.splice(index, 1);
      await this.#writeUnlocked(records);
      return true;
    });
  }
}
