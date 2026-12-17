import test from 'node:test';
import assert from 'node:assert/strict';
import { TaskCoordinator } from '../core/coordinator.mjs';
import { JsonTaskStore } from '../core/task-store.mjs';

const GB = 1024 ** 3;

class MemoryKeyValueStorage {
  values = new Map();
  async getItem(key) { return this.values.get(key) ?? null; }
  async setItem(key, value) { this.values.set(key, value); }
}

function store() {
  return new JsonTaskStore(new MemoryKeyValueStorage());
}

function phone(overrides = {}) {
  return {
    id: 'phone', type: 'device', status: 'online',
    capabilities: ['text-reasoning', 'native-action'], availableSlots: 1,
    openWeightsVerified: true, openWeightsLicense: 'Apache-2.0', modelBytes: GB,
    estimatedTotalMs: 500, allowedActionIds: ['email.send', 'torch.toggle'],
    ...overrides,
  };
}

function gpu(id, overrides = {}) {
  return {
    id, type: 'gpu', status: 'online', capabilities: ['text-reasoning'],
    availableSlots: 1, openWeightsVerified: true, openWeightsLicense: 'Apache-2.0',
    freeTierVerified: true, quotaRemainingGpuSeconds: 120, estimatedTotalMs: 10_000,
    modelId: 'open-model-small',
    ...overrides,
  };
}

function modelTask(overrides = {}) {
  return {
    id: 'job-1', kind: 'model', capability: 'text-reasoning',
    dataClass: 'cloud-allowed', estimatedGpuSeconds: 10,
    idempotencyKey: 'idem-job-1', payload: { prompt: 'Summarize public text.' },
    ...overrides,
  };
}

function coordinator({ taskStore = store(), workers, executors, ...options }) {
  return new TaskCoordinator({ store: taskStore, workers, executors, ...options });
}

test('cloud task waits for explicit consent before a worker is called', async () => {
  let calls = 0;
  const agent = coordinator({
    workers: [gpu('gpu-a')],
    executors: new Map([['gpu-a', { execute: async () => { calls++; return { answer: 'done' }; } }]]),
  });
  await agent.enqueue(modelTask());

  await agent.runBatch();
  assert.equal((await agent.get('job-1')).state, 'awaiting-consent');
  assert.equal(calls, 0);

  await agent.resolveGate('job-1', true);
  await agent.runBatch();
  const done = await agent.get('job-1');
  assert.equal(done.state, 'succeeded');
  assert.deepEqual(done.result, { answer: 'done' });
  assert.equal(calls, 1);
});

test('sensitive native actions wait for confirmation and never go to a GPU worker', async () => {
  const called = [];
  const agent = coordinator({
    workers: [phone(), gpu('gpu-a')],
    executors: new Map([
      ['phone', { execute: async (task) => { called.push(task.actionId); return { ok: true }; } }],
      ['gpu-a', { execute: async () => { throw new Error('must not run in cloud'); } }],
    ]),
  });
  await agent.enqueue({
    id: 'send-email', kind: 'native-action', capability: 'native-action',
    actionId: 'email.send', risk: 'sensitive', dataClass: 'local-only', payload: { to: 'person@example.test' },
  });

  await agent.runBatch();
  assert.equal((await agent.get('send-email')).state, 'awaiting-confirmation');
  assert.deepEqual(called, []);

  await agent.resolveGate('send-email', true);
  await agent.runBatch();
  assert.equal((await agent.get('send-email')).state, 'succeeded');
  assert.deepEqual(called, ['email.send']);
});

test('retryable model failures are re-queued only with an idempotency key', async () => {
  let calls = 0;
  const agent = coordinator({
    workers: [gpu('gpu-a')],
    executors: new Map([['gpu-a', { execute: async () => {
      calls++;
      if (calls === 1) {
        const error = new Error('do not store this private prompt');
        error.code = 'temporary-unavailable';
        error.retryable = true;
        error.safeMessage = 'Worker temporarily unavailable.';
        throw error;
      }
      return { answer: 'recovered' };
    } }]]),
  });
  await agent.enqueue(modelTask());
  await agent.runBatch();
  await agent.resolveGate('job-1', true);

  await agent.runBatch();
  const retry = await agent.get('job-1');
  assert.equal(retry.state, 'queued');
  assert.equal(retry.lastError.message, 'Worker temporarily unavailable.');
  assert.ok(!JSON.stringify(retry).includes('private prompt'));

  await agent.runBatch();
  const done = await agent.get('job-1');
  assert.equal(done.state, 'succeeded');
  assert.equal(done.attempts, 2);
  assert.deepEqual(done.result, { answer: 'recovered' });
});

test('independent jobs are executed concurrently on different available workers', async () => {
  const executed = [];
  const workers = [gpu('gpu-a'), gpu('gpu-b')];
  const executors = new Map(workers.map((worker) => [worker.id, {
    execute: async (task) => {
      executed.push({ taskId: task.id, workerId: worker.id });
      return { worker: worker.id };
    },
  }]));
  const agent = coordinator({ workers, executors });
  await agent.enqueue(modelTask({ id: 'a' }));
  await agent.enqueue(modelTask({ id: 'b' }));
  await agent.runBatch();
  await agent.resolveGate('a', true);
  await agent.resolveGate('b', true);

  const run = await agent.runBatch();
  assert.equal(run.results.length, 2);
  assert.deepEqual(executed.map((item) => item.workerId), ['gpu-a', 'gpu-b']);
  assert.deepEqual((await agent.list()).map((item) => item.state), ['succeeded', 'succeeded']);
});

test('cancel aborts a running executor and preserves cancelled state', async () => {
  let startedResolve;
  const started = new Promise((resolve) => { startedResolve = resolve; });
  const agent = coordinator({
    workers: [phone()],
    executors: new Map([['phone', { execute: async (_task, { signal }) => new Promise((_resolve, reject) => {
      signal.addEventListener('abort', () => reject(new Error('aborted')), { once: true });
      startedResolve();
    }) }]]),
  });
  await agent.enqueue({
    id: 'torch', kind: 'native-action', capability: 'native-action',
    actionId: 'torch.toggle', risk: 'low', dataClass: 'local-only',
  });
  const batch = agent.runBatch();
  await started;
  await agent.cancel('torch');
  await batch;
  assert.equal((await agent.get('torch')).state, 'cancelled');
});

test('the coordinator rejects an executor-missing worker instead of silently dispatching', async () => {
  const agent = coordinator({ workers: [phone()], executors: new Map() });
  await agent.enqueue({
    id: 'local-text', kind: 'model', capability: 'text-reasoning',
    dataClass: 'local-only', payload: { prompt: 'Keep local.' },
  });
  await agent.runBatch();
  assert.equal((await agent.get('local-text')).state, 'queued');
});

test('runBatch chains a follow-up pass so a task enqueued mid-run still dispatches', async () => {
  let releaseFirst;
  const firstGate = new Promise((resolve) => {
    releaseFirst = resolve;
  });
  const executed = [];
  const agent = coordinator({
    workers: [phone()],
    executors: new Map([['phone', { execute: async (task) => {
      executed.push(task.id);
      if (task.id === 'job-1') await firstGate;
      return { answer: task.id };
    } }]]),
  });

  await agent.enqueue(modelTask({
    id: 'job-1', dataClass: 'local-only', routePreference: 'local', idempotencyKey: 'idem-job-1',
  }));
  const firstBatch = agent.runBatch();
  while ((await agent.get('job-1')).state !== 'running') await new Promise((r) => setTimeout(r, 1));
  await agent.enqueue(modelTask({
    id: 'job-2', dataClass: 'local-only', routePreference: 'local', idempotencyKey: 'idem-job-2',
  }));
  const secondBatch = agent.runBatch();
  assert.notEqual((await agent.get('job-2')).state, 'succeeded');

  releaseFirst();
  await Promise.all([firstBatch, secondBatch]);

  assert.deepEqual(executed, ['job-1', 'job-2']);
  assert.equal((await agent.get('job-2')).state, 'succeeded');
});
