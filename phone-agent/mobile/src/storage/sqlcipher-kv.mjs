const ENCRYPTION_KEY_NAME = 'phone-agent.database-key.v1';
const DATABASE_NAME = 'phone-agent.db';
const DEFAULT_MAX_VALUE_BYTES = 2 * 1024 * 1024;
const SECURE_KEY_OPTIONS = Object.freeze({
  keychainAccessible: 'WHEN_UNLOCKED',
});

function utf8ByteLength(value) {
  if (typeof TextEncoder === 'function') return new TextEncoder().encode(value).byteLength;
  // Conservative upper bound for UTF-8 when a runtime has no TextEncoder.
  return value.length * 3;
}

function bytesToHex(bytes) {
  return Array.from(bytes, (byte) => byte.toString(16).padStart(2, '0')).join('');
}

function validateHexKey(key) {
  if (typeof key !== 'string' || !/^[0-9a-f]{64}$/i.test(key)) {
    throw new Error('The protected database key is invalid; refusing to create a replacement.');
  }
  return key.toLowerCase();
}

async function openProtectedDatabase({ sqlite, secureStore, crypto, maxValueBytes }) {
  if (typeof sqlite?.openDatabaseAsync !== 'function') throw new TypeError('expo-sqlite openDatabaseAsync is required');
  if (typeof secureStore?.getItemAsync !== 'function' || typeof secureStore?.setItemAsync !== 'function') {
    throw new TypeError('expo-secure-store async methods are required');
  }
  if (typeof crypto?.getRandomBytesAsync !== 'function') throw new TypeError('expo-crypto getRandomBytesAsync is required');
  if (!Number.isInteger(maxValueBytes) || maxValueBytes < 1) throw new TypeError('maxValueBytes must be a positive integer');

  const secureOptions = {
    keychainAccessible: secureStore.WHEN_UNLOCKED ?? SECURE_KEY_OPTIONS.keychainAccessible,
  };
  let key = await secureStore.getItemAsync(ENCRYPTION_KEY_NAME, secureOptions);
  if (key === null || key === undefined) {
    const bytes = await crypto.getRandomBytesAsync(32);
    if (!(bytes instanceof Uint8Array) || bytes.byteLength !== 32) {
      throw new Error('The platform did not provide a 256-bit database key.');
    }
    key = bytesToHex(bytes);
    await secureStore.setItemAsync(ENCRYPTION_KEY_NAME, key, secureOptions);
  }
  key = validateHexKey(key);

  const database = await sqlite.openDatabaseAsync(DATABASE_NAME);
  try {
    // The key is generated locally, never included in SQL logs, URLs or app source.
    await database.execAsync(`PRAGMA key = "x'${key}'";`);
    const cipher = await database.getFirstAsync('PRAGMA cipher_version;');
    if (typeof cipher?.cipher_version !== 'string' || !cipher.cipher_version.trim()) {
      throw new Error('SQLCipher is unavailable; refusing to store the task queue in plaintext.');
    }
    await database.execAsync('PRAGMA cipher_memory_security = ON;');
    await database.execAsync(
      'CREATE TABLE IF NOT EXISTS phone_agent_kv (key TEXT PRIMARY KEY NOT NULL, value TEXT NOT NULL, updated_at INTEGER NOT NULL);',
    );
    await database.execAsync('PRAGMA journal_mode = WAL;');
  } catch (error) {
    try { await database.closeAsync(); } catch { /* preserve the initialization error */ }
    throw error;
  }

  return {
    async getItem(keyName) {
      if (typeof keyName !== 'string' || !keyName) throw new TypeError('key must be a non-empty string');
      const row = await database.getFirstAsync(
        'SELECT value FROM phone_agent_kv WHERE key = ?;',
        keyName,
      );
      return typeof row?.value === 'string' ? row.value : null;
    },

    async setItem(keyName, value) {
      if (typeof keyName !== 'string' || !keyName) throw new TypeError('key must be a non-empty string');
      if (typeof value !== 'string') throw new TypeError('value must be a string');
      if (utf8ByteLength(value) > maxValueBytes) throw new RangeError('Stored value exceeds the configured encrypted-storage limit.');
      await database.runAsync(
        'INSERT INTO phone_agent_kv (key, value, updated_at) VALUES (?, ?, ?) ON CONFLICT(key) DO UPDATE SET value = excluded.value, updated_at = excluded.updated_at;',
        keyName,
        value,
        Date.now(),
      );
    },

    async removeItem(keyName) {
      if (typeof keyName !== 'string' || !keyName) throw new TypeError('key must be a non-empty string');
      await database.runAsync('DELETE FROM phone_agent_kv WHERE key = ?;', keyName);
    },

    async close() {
      await database.closeAsync();
    },
  };
}

/**
 * SQLCipher-backed key/value storage for JsonTaskStore and small app metadata.
 * The encryption key lives in Android Keystore / iOS Keychain. Database loss of
 * that key is an error: this adapter intentionally never rotates or recreates it.
 */
export async function createSqlCipherKeyValueStorage(options = {}) {
  if (options.sqlite && options.secureStore && options.crypto) {
    return openProtectedDatabase({
      ...options,
      maxValueBytes: options.maxValueBytes ?? DEFAULT_MAX_VALUE_BYTES,
    });
  }

  const [sqlite, secureStore, crypto] = await Promise.all([
    import('expo-sqlite'),
    import('expo-secure-store'),
    import('expo-crypto'),
  ]);
  return openProtectedDatabase({
    ...options,
    sqlite,
    secureStore,
    crypto,
    maxValueBytes: options.maxValueBytes ?? DEFAULT_MAX_VALUE_BYTES,
  });
}

export const STORAGE_LIMIT_BYTES = DEFAULT_MAX_VALUE_BYTES;
