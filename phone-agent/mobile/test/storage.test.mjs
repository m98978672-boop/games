import test from 'node:test';
import assert from 'node:assert/strict';
import { createSqlCipherKeyValueStorage } from '../src/storage/sqlcipher-kv.mjs';

function createTestModules({ savedKey = null, maxValueBytes = 64, cipherAvailable = true } = {}) {
  const secureValues = new Map(savedKey ? [['phone-agent.database-key.v1', savedKey]] : []);
  const statements = [];
  const values = new Map();
  const calls = { open: [], random: 0, closed: false };
  const database = {
    async execAsync(sql) { statements.push(sql); },
    async getFirstAsync(sql, key) {
      statements.push(sql);
      if (sql.includes('PRAGMA cipher_version')) return cipherAvailable ? { cipher_version: '4.7.0' } : null;
      return values.has(key) ? { value: values.get(key) } : null;
    },
    async runAsync(sql, key, value) {
      statements.push(sql);
      if (sql.startsWith('INSERT')) values.set(key, value);
      else if (sql.startsWith('DELETE')) values.delete(key);
    },
    async closeAsync() { calls.closed = true; },
  };
  const sqlite = {
    async openDatabaseAsync(name) { calls.open.push(name); return database; },
  };
  const secureStore = {
    WHEN_UNLOCKED: 'unlocked-only-when-device-open',
    async getItemAsync(key, options) { calls.getOptions = options; return secureValues.get(key) ?? null; },
    async setItemAsync(key, value, options) { calls.setOptions = options; secureValues.set(key, value); },
  };
  const crypto = {
    async getRandomBytesAsync(length) {
      calls.random++;
      return Uint8Array.from({ length }, (_value, index) => index);
    },
  };
  return { sqlite, secureStore, crypto, secureValues, statements, values, calls, maxValueBytes };
}

test('SQLCipher adapter stores its random key in protected storage and persists values in the encrypted database', async () => {
  const modules = createTestModules();
  const storage = await createSqlCipherKeyValueStorage({ ...modules, maxValueBytes: 64 });

  assert.deepEqual(modules.calls.open, ['phone-agent.db']);
  assert.equal(modules.calls.random, 1);
  assert.equal(modules.secureValues.get('phone-agent.database-key.v1'), [...Array(32).keys()].map((byte) => byte.toString(16).padStart(2, '0')).join(''));
  assert.equal(modules.calls.setOptions.keychainAccessible, 'unlocked-only-when-device-open');
  assert.ok(modules.statements.some((sql) => sql.includes('PRAGMA key = "x\'')));
  assert.ok(modules.statements.some((sql) => sql.includes('CREATE TABLE IF NOT EXISTS phone_agent_kv')));

  await storage.setItem('queue', '[{"id":"task"}]');
  assert.equal(await storage.getItem('queue'), '[{"id":"task"}]');
  await assert.rejects(storage.setItem('too-large', 'x'.repeat(65)), /configured encrypted-storage limit/);
  await storage.removeItem('queue');
  assert.equal(await storage.getItem('queue'), null);
  await storage.close();
  assert.equal(modules.calls.closed, true);
});

test('a non-SQLCipher build is rejected before creating the task table', async () => {
  const modules = createTestModules({ cipherAvailable: false });
  await assert.rejects(createSqlCipherKeyValueStorage({ ...modules, maxValueBytes: 64 }), /refusing to store.*plaintext/);
  assert.ok(modules.calls.open.length === 1);
  assert.ok(!modules.statements.some((sql) => sql.includes('CREATE TABLE IF NOT EXISTS phone_agent_kv')));
});

test('invalid protected keys fail closed without opening or replacing the database', async () => {
  const modules = createTestModules({ savedKey: 'not-a-256-bit-key' });
  await assert.rejects(createSqlCipherKeyValueStorage({ ...modules, maxValueBytes: 64 }), /refusing to create a replacement/);
  assert.deepEqual(modules.calls.open, []);
  assert.equal(modules.secureValues.get('phone-agent.database-key.v1'), 'not-a-256-bit-key');
  assert.equal(modules.calls.random, 0);
});
