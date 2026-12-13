import test from 'node:test';
import assert from 'node:assert/strict';
import { JsonTaskStore } from '../core/task-store.mjs';

class MemoryKeyValueStorage {
  values = new Map();

  async getItem(key) {
    return this.values.get(key) ?? null;
  }

  async setItem(key, value) {
    this.values.set(key, value);
  }
}

function record(id, state = 'pending') {
  return { id, kind: 'model', state, payload: { text: `task ${id}` } };
}

test('JSON task store persists records across store instances', async () => {
  const storage = new MemoryKeyValueStorage();
  const first = new JsonTaskStore(storage);
  await first.insert(record('one'));
  await first.insert(record('two'));

  const reopened = new JsonTaskStore(storage);
  assert.deepEqual((await reopened.list()).map((item) => item.id), ['one', 'two']);
});

test('concurrent inserts are serialized without losing a queued task', async () => {
  const store = new JsonTaskStore(new MemoryKeyValueStorage());
  await Promise.all([store.insert(record('one')), store.insert(record('two'))]);
  assert.equal((await store.list()).length, 2);
});

test('compare-and-set state updates prevent stale dispatch claims', async () => {
  const store = new JsonTaskStore(new MemoryKeyValueStorage());
  await store.insert(record('one', 'pending'));
  const claimed = await store.updateIfState('one', ['pending', 'queued'], { state: 'running' });
  const duplicateClaim = await store.updateIfState('one', ['pending', 'queued'], { state: 'running' });
  assert.equal(claimed.state, 'running');
  assert.equal(duplicateClaim, null);
});

test('task IDs are immutable and duplicates are rejected', async () => {
  const store = new JsonTaskStore(new MemoryKeyValueStorage());
  await store.insert(record('one'));
  await assert.rejects(store.insert(record('one')), /already exists/);
  assert.throws(() => store.update('one', { id: 'two' }), /cannot be changed/);
});

test('corrupt stored data is not silently overwritten', async () => {
  const storage = new MemoryKeyValueStorage();
  storage.values.set('phone-agent.queue.v1', '{broken');
  const store = new JsonTaskStore(storage);
  await assert.rejects(store.list(), /invalid JSON/);
  assert.equal(storage.values.get('phone-agent.queue.v1'), '{broken');
});
