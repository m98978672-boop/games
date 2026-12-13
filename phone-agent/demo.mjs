import { TaskCoordinator } from './core/coordinator.mjs';
import { JsonTaskStore } from './core/task-store.mjs';

class DemoStorage {
  #values = new Map();
  async getItem(key) { return this.#values.get(key) ?? null; }
  async setItem(key, value) { this.#values.set(key, value); }
}

const workers = [
  {
    id: 'free-gpu-a', type: 'gpu', status: 'online',
    capabilities: ['summarize'], availableSlots: 1,
    openWeightsVerified: true, openWeightsLicense: 'Apache-2.0',
    freeTierVerified: true, quotaRemainingGpuSeconds: 900,
    estimatedTotalMs: 8_000, modelId: 'open-small-a',
  },
  {
    id: 'free-gpu-b', type: 'gpu', status: 'online',
    capabilities: ['summarize'], availableSlots: 1,
    openWeightsVerified: true, openWeightsLicense: 'Apache-2.0',
    freeTierVerified: true, quotaRemainingGpuSeconds: 600,
    estimatedTotalMs: 12_000, modelId: 'open-small-b',
  },
];

const executors = new Map(workers.map((worker) => [worker.id, {
  async execute(task) {
    return {
      summary: `Mock summary for ${task.id}`,
      servedBy: worker.id,
      model: worker.modelId,
    };
  },
}]));

const coordinator = new TaskCoordinator({
  store: new JsonTaskStore(new DemoStorage()),
  workers,
  executors,
});

await coordinator.enqueue({
  id: 'summary-a', kind: 'model', capability: 'summarize',
  dataClass: 'cloud-allowed', estimatedGpuSeconds: 20,
  idempotencyKey: 'demo-summary-a', payload: { source: 'public-document-a' },
});
await coordinator.enqueue({
  id: 'summary-b', kind: 'model', capability: 'summarize',
  dataClass: 'cloud-allowed', estimatedGpuSeconds: 20,
  idempotencyKey: 'demo-summary-b', payload: { source: 'public-document-b' },
});

await coordinator.runBatch();
await coordinator.resolveGate('summary-a', true);
await coordinator.resolveGate('summary-b', true);
await coordinator.runBatch();

console.log(JSON.stringify(await coordinator.list(), null, 2));
