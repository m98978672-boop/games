import test from 'node:test';
import assert from 'node:assert/strict';
import { MobileAgent } from '../src/agent/mobile-agent.mjs';
import { JsonTaskStore } from '../../core/task-store.mjs';

class MemoryStorage {
  values = new Map();
  async getItem(key) { return this.values.get(key) ?? null; }
  async setItem(key, value) { this.values.set(key, value); }
  async removeItem(key) { this.values.delete(key); }
}

function localModel(overrides = {}) {
  return {
    id: 'open-small-1',
    modelPath: 'file:///models/open-small.gguf',
    modelBytes: 1_200_000_000,
    license: 'Apache-2.0',
    sourceUrl: 'https://huggingface.co/example/open-small',
    licenseVerifiedByUser: true,
    ...overrides,
  };
}

function makeAgent({ storage = new MemoryStorage(), idFactory, runtimeCalls = [], shareCalls = [] } = {}) {
  const runtime = {
    loaded: null,
    async loadModel(model) { this.loaded = model.id; runtimeCalls.push(['load', model.id]); },
    async unload() { this.loaded = null; runtimeCalls.push(['unload']); },
    async execute(task, { signal } = {}) {
      if (signal?.aborted) throw new Error('aborted');
      runtimeCalls.push(['execute', task.payload.prompt]);
      return { text: `local: ${task.payload.prompt}` };
    },
  };
  const agent = new MobileAgent({
    storage,
    shareApi: { async share(value) { shareCalls.push(value); return {}; } },
    localModelRuntime: runtime,
    idFactory: idFactory ?? (() => `task-${Math.random().toString(36).slice(2)}`),
  });
  return { agent, storage, runtime };
}

test('sharing is queued for approval and the system share UI opens only after approval', async () => {
  const shareCalls = [];
  const { agent } = makeAgent({ idFactory: () => 'share-1', shareCalls });
  await agent.initialize();

  const waiting = await agent.prepareShare('A private draft');
  assert.equal(waiting.state, 'awaiting-confirmation');
  assert.equal(shareCalls.length, 0);

  const finished = await agent.resolveApproval('share-1', true);
  assert.equal(finished.state, 'succeeded');
  assert.deepEqual(shareCalls, [{ message: 'A private draft' }]);
});

test('denying a sensitive native action never opens the system share UI', async () => {
  const shareCalls = [];
  const { agent } = makeAgent({ idFactory: () => 'share-denied', shareCalls });
  await agent.initialize();
  await agent.prepareShare('Do not send');

  const denied = await agent.resolveApproval('share-denied', false);
  assert.equal(denied.state, 'cancelled');
  assert.deepEqual(shareCalls, []);
});

test('model prompts remain queued locally until a verified model is loaded', async () => {
  const runtimeCalls = [];
  const { agent } = makeAgent({ idFactory: () => 'prompt-1', runtimeCalls });
  await agent.initialize();

  const queued = await agent.askLocal('Keep this on-device');
  assert.equal(queued.state, 'queued');
  assert.equal(runtimeCalls.length, 0);
  assert.ok(!JSON.stringify(queued).includes('cloudConsent":true'));
});

test('a loaded local model receives only local-only prompt tasks', async () => {
  const runtimeCalls = [];
  const { agent } = makeAgent({ idFactory: () => 'prompt-2', runtimeCalls });
  await agent.initialize();
  await agent.loadLocalModel(localModel());

  const done = await agent.askLocal('Summarize this text');
  assert.equal(done.state, 'succeeded');
  assert.deepEqual(done.result, { text: 'local: Summarize this text' });
  assert.deepEqual(runtimeCalls, [
    ['load', 'open-small-1'],
    ['execute', 'Summarize this text'],
  ]);
});

test('interrupted in-flight tasks are blocked on restart rather than replayed', async () => {
  const storage = new MemoryStorage();
  const store = new JsonTaskStore(storage);
  await store.insert({
    id: 'interrupted', kind: 'native-action', capability: 'native-action.share',
    actionId: 'share.text', dataClass: 'local-only', state: 'running', payload: { message: 'maybe already shared' },
  });
  const { agent } = makeAgent({ storage, idFactory: () => 'unused' });

  const initialized = await agent.initialize();
  assert.equal(initialized.tasks[0].state, 'blocked');
  assert.equal(initialized.tasks[0].lastReason, 'app-restarted-after-dispatch-review-before-retry');
});

test('saved local model configuration is not loaded until the user asks to load it', async () => {
  const storage = new MemoryStorage();
  const runtimeCalls = [];
  const { agent } = makeAgent({ storage, runtimeCalls, idFactory: () => 'prompt-3' });
  await agent.loadLocalModel(localModel());
  assert.equal(agent.getLoadedModelId(), 'open-small-1');

  const restarted = makeAgent({ storage, runtimeCalls, idFactory: () => 'prompt-4' }).agent;
  const initialized = await restarted.initialize();
  assert.equal(initialized.configuredModel.id, 'open-small-1');
  assert.equal(restarted.getLoadedModelId(), null);
  await restarted.loadConfiguredModel();
  assert.equal(restarted.getLoadedModelId(), 'open-small-1');
});
