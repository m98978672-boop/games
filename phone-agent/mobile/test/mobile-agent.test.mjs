import test from 'node:test';
import assert from 'node:assert/strict';
import { MobileAgent } from '../src/agent/mobile-agent.mjs';
import { JsonTaskStore } from '../../core/task-store.mjs';
import { OPENROUTER_MODEL_ID, OpenRouterWorker } from '../src/models/openrouter-worker.mjs';
import { parseDeviceActionFromReply } from '../src/device/intent-actions.mjs';

class MemoryStorage {
  values = new Map();
  async getItem(key) { return this.values.get(key) ?? null; }
  async setItem(key, value) { this.values.set(key, value); }
  async removeItem(key) { this.values.delete(key); }
}

class MemorySecureStore {
  WHEN_UNLOCKED = 'WHEN_UNLOCKED';
  values = new Map();
  async getItemAsync(key) { return this.values.get(key) ?? null; }
  async setItemAsync(key, value) { this.values.set(key, value); }
  async deleteItemAsync(key) { this.values.delete(key); }
}

function cloudWorkerFactory(calls, { quotaRemainingRequests = 8 } = {}) {
  return ({ tokenProvider }) => ({
    descriptor: { id: 'openrouter-nemotron-free' },
    async describe() {
      const token = await tokenProvider();
      if (!token) throw Object.assign(new Error('missing'), { safeMessage: 'Connect OpenRouter.' });
      calls.push(['describe']);
      return {
        id: 'openrouter-nemotron-free',
        type: 'cloud',
        status: 'online',
        capabilities: ['text-reasoning'],
        availableSlots: 1,
        openWeightsVerified: true,
        openWeightsLicense: 'Apache-2.0',
        freeTierVerified: true,
        quotaRemainingRequests,
        estimatedTotalMs: 10_000,
        modelId: OPENROUTER_MODEL_ID,
      };
    },
    async execute(task) {
      calls.push(['execute', task.payload.prompt]);
      return { text: `cloud: ${task.payload.prompt}`, modelId: OPENROUTER_MODEL_ID };
    },
  });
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

function makeAgent({
  storage = new MemoryStorage(),
  secureStore,
  cloudWorkerFactory,
  idFactory,
  runtimeCalls = [],
  shareCalls = [],
} = {}) {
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
    secureStore,
    cloudWorkerFactory,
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

test('OpenRouter keys are verified, stored only in OS-secure storage, and cloud prompts need per-request consent', async () => {
  const storage = new MemoryStorage();
  const secureStore = new MemorySecureStore();
  const cloudCalls = [];
  const apiKey = `sk-or-v1-${'a'.repeat(48)}`;
  const { agent } = makeAgent({
    storage,
    secureStore,
    cloudWorkerFactory: cloudWorkerFactory(cloudCalls),
    idFactory: () => 'cloud-prompt-1',
  });
  await agent.initialize();
  const connection = await agent.connectCloudApiKey(apiKey);

  assert.equal(connection.modelId, OPENROUTER_MODEL_ID);
  assert.equal(connection.quotaRemainingRequests, 8);
  assert.equal(agent.getCloudConnectionStatus().configured, true);
  assert.ok([...secureStore.values.values()].includes(apiKey));
  assert.equal(JSON.stringify([...storage.values.values()]).includes(apiKey), false);

  await assert.rejects(agent.queueCloudPrompt('Not approved', { consentConfirmed: false }), /consent/);
  assert.deepEqual(await agent.listTasks(), []);
  assert.equal(cloudCalls.filter(([kind]) => kind === 'execute').length, 0);

  const staged = await agent.queueCloudPrompt('Public text only', { consentConfirmed: true });
  assert.equal(staged.state, 'pending');
  assert.equal(staged.cloudConsent, true);
  assert.equal(staged.routePreference, 'cloud');
  assert.equal(staged.dataClass, 'cloud-allowed');
  assert.equal(cloudCalls.filter(([kind]) => kind === 'execute').length, 0);

  await agent.runQueuedTasks();
  const finished = await agent.listTasks();
  assert.equal(finished[0].state, 'succeeded');
  assert.equal(finished[0].result.text, 'cloud: Public text only');
  assert.deepEqual(cloudCalls.filter(([kind]) => kind === 'execute'), [['execute', 'Public text only']]);
});

test('a cloud approval is reset after restart and cannot dispatch without another confirmation', async () => {
  const storage = new MemoryStorage();
  const secureStore = new MemorySecureStore();
  await secureStore.setItemAsync('phone-agent.openrouter-api-key.v1', `sk-or-v1-${'b'.repeat(48)}`);
  const store = new JsonTaskStore(storage);
  await store.insert({
    id: 'cloud-restart',
    kind: 'model',
    capability: 'text-reasoning',
    dataClass: 'cloud-allowed',
    routePreference: 'cloud',
    cloudConsent: true,
    state: 'queued',
    payload: { prompt: 'Previously approved public text' },
  });
  const cloudCalls = [];
  const { agent } = makeAgent({ storage, secureStore, cloudWorkerFactory: cloudWorkerFactory(cloudCalls) });

  const initialized = await agent.initialize();
  assert.equal(initialized.tasks[0].state, 'awaiting-consent');
  assert.equal(initialized.tasks[0].cloudConsent, false);
  await agent.runQueuedTasks();
  assert.equal((await agent.listTasks())[0].state, 'awaiting-consent');
  assert.equal(cloudCalls.filter(([kind]) => kind === 'execute').length, 0);
});

test('disconnecting OpenRouter removes the protected key and disables cloud routing', async () => {
  const secureStore = new MemorySecureStore();
  const cloudCalls = [];
  const { agent } = makeAgent({
    secureStore,
    cloudWorkerFactory: cloudWorkerFactory(cloudCalls),
  });
  await agent.initialize();
  await agent.connectCloudApiKey(`sk-or-v1-${'c'.repeat(48)}`);
  await agent.disconnectCloud();
  assert.equal(agent.getCloudConnectionStatus().configured, false);
  assert.equal(secureStore.values.size, 0);
});

test('a failed runtime load keeps the model registered so the user never downloads it twice', async () => {
  const storage = new MemoryStorage();
  const failingRuntime = {
    async loadModel() { throw new Error('llama init failed on this device'); },
    async unload() {},
    async execute() { throw new Error('not loaded'); },
  };
  const agent = new MobileAgent({
    storage,
    shareApi: { async share() { return {}; } },
    localModelRuntime: failingRuntime,
    idFactory: () => `task-${Math.random().toString(36).slice(2)}`,
  });

  await assert.rejects(agent.loadLocalModel(localModel()), /llama init failed/);
  const saved = JSON.parse(await storage.getItem('phone-agent.local-model.v1'));
  assert.equal(saved.id, 'open-small-1');
  assert.equal(saved.modelPath, 'file:///models/open-small.gguf');
  assert.equal(agent.getConfiguredModel().id, 'open-small-1');

  // The next launch restores the same registration: loading it again needs no
  // download and no re-verification of the file.
  const runtimeCalls = [];
  const { agent: restarted } = makeAgent({ storage, runtimeCalls });
  await restarted.initialize();
  assert.equal(restarted.getConfiguredModel().id, 'open-small-1');
  await restarted.loadConfiguredModel();
  assert.deepEqual(runtimeCalls.slice(0, 1), [['load', 'open-small-1']]);
});

test('a model-requested device action runs only after explicit user confirmation', async () => {
  const launches = [];
  let n = 0;
  const agent = new MobileAgent({
    storage: new MemoryStorage(),
    shareApi: { async share() { return {}; } },
    localModelRuntime: {
      async loadModel() {},
      async unload() {},
      async execute() { return { text: 'ok' }; },
    },
    intentLauncher: { startActivityAsync: async (action, params) => launches.push({ action, params }) },
    linking: { openURL: async () => {} },
    idFactory: () => `device-${++n}`,
  });

  const task = await agent.prepareDeviceAction({ action: 'open_settings', panel: 'bluetooth' });
  assert.equal(task.state, 'awaiting-confirmation');
  assert.equal(task.actionId, 'open_settings');
  assert.deepEqual(launches, [], 'nothing may run before the confirmation');

  const done = await agent.resolveApproval(task.id, true);
  assert.equal(done.state, 'succeeded');
  assert.deepEqual(launches, [{ action: 'android.settings.BLUETOOTH_SETTINGS', params: undefined }]);

  const denied = await agent.prepareDeviceAction({ action: 'dial', number: '12345' });
  const deniedTask = await agent.resolveApproval(denied.id, false);
  assert.equal(deniedTask.state, 'cancelled');
  assert.equal(launches.length, 1, 'a denied action never reaches the system');
});

test('device actions are unavailable without a system intent launcher instead of failing silently', async () => {
  const { agent } = makeAgent();
  await assert.rejects(
    agent.prepareDeviceAction({ action: 'open_settings', panel: 'wifi' }),
    /unavailable/,
  );
});

test('local prompts can carry the device-action capability while cloud prompts never do', async () => {
  const launches = [];
  let n = 0;
  const agent = new MobileAgent({
    storage: new MemoryStorage(),
    shareApi: { async share() { return {}; } },
    localModelRuntime: {
      async loadModel() {},
      async unload() {},
      async execute() { return { text: 'ok' }; },
    },
    intentLauncher: { startActivityAsync: async (action, params) => launches.push({ action, params }) },
    linking: { openURL: async () => {} },
    idFactory: () => `capability-${++n}`,
  });

  const withActions = await agent.queueLocalPrompt('Открой настройки Wi-Fi', { deviceActions: true });
  assert.ok(withActions.payload.systemExtension.includes('```device-action'));
  const plain = await agent.queueLocalPrompt('Просто текст');
  assert.equal(plain.payload.systemExtension, undefined);
  assert.equal(plain.payload.prompt, 'Просто текст');
  const withPhoto = await agent.queueLocalPrompt('Что на фото?', { deviceActions: true, mediaPaths: ['file:///img/a.jpg', '  ', 7] });
  assert.deepEqual(withPhoto.payload.mediaPaths, ['file:///img/a.jpg']);
  const noPhoto = await agent.queueLocalPrompt('Без фото');
  assert.ok(!('mediaPaths' in noPhoto.payload));

  // A parsed model reply feeds prepareDeviceAction unchanged.
  const parsed = parseDeviceActionFromReply('Открываю.\n```device-action\n{"action":"open_settings","panel":"wifi"}\n```');
  const task = await agent.prepareDeviceAction(parsed.spec);
  assert.equal(task.actionId, 'open_settings');
  assert.equal(task.payload.panel, 'wifi');
  assert.equal(task.summary, 'Открыть настройки: wifi');
  const done = await agent.resolveApproval(task.id, true);
  assert.equal(done.state, 'succeeded');
  assert.deepEqual(launches, [{ action: 'android.settings.WIFI_SETTINGS', params: undefined }]);
});

test('connectCloudApiKey accepts and stores a custom API base for blocked regions', async () => {
  const storage = new MemoryStorage();
  const secure = new MemorySecureStore();
  const requests = [];
  const { agent } = makeAgent({
    storage,
    secureStore: secure,
    cloudWorkerFactory: ({ tokenProvider, apiBase }) => {
      const worker = new OpenRouterWorker({
        tokenProvider,
        ...(apiBase ? { apiBase } : {}),
        fetchImpl: async (url) => {
          requests.push(url);
          if (new URL(url).pathname.endsWith('/key')) {
            return { ok: true, status: 200, headers: { get: () => null }, async text() { return JSON.stringify({ data: { free_model_daily_requests: { remaining: 5, limit: 50 } } }); } };
          }
          return { ok: true, status: 200, headers: { get: () => null }, async text() { return JSON.stringify({ data: [{ id: OPENROUTER_MODEL_ID, pricing: { prompt: '0', completion: '0' } }] }); } };
        },
      });
      return worker;
    },
  });

  const connection = await agent.connectCloudApiKey(`sk-or-v1-${'k'.repeat(48)}`, { apiBase: 'https://mirror.example.org/v1' });
  assert.equal(connection.apiBase, 'https://mirror.example.org/v1/');
  assert.ok(requests.every((url) => url.startsWith('https://mirror.example.org/v1/')));
  assert.equal(secure.values.get('phone-agent.openrouter-api-base.v1'), 'https://mirror.example.org/v1/');

  await agent.disconnectCloud();
  assert.equal(secure.values.has('phone-agent.openrouter-api-base.v1'), false);
});

test('local prompts carry the diary memory block so the bot remembers between conversations', async () => {
  const storage = new MemoryStorage();
  storage.values.set('phone-agent.diary.v1', JSON.stringify({
    version: 1,
    entries: [{ id: 'diary-2000000000-entry001', text: 'Кот пользователя зовут Мурка', createdAt: '2026-12-17T10:00:00.000Z' }],
  }));
  const captured = [];
  const agent = new MobileAgent({
    storage,
    shareApi: { async share() { return {}; } },
    localModelRuntime: {
      async loadModel() {},
      async unload() {},
      async execute(task) {
        captured.push(task);
        return { text: 'ok' };
      },
    },
    idFactory: (() => { let n = 0; return () => `mem-${n++}`; })(),
  });
  await agent.initialize();
  await agent.loadLocalModel(localModel());

  await agent.queueLocalPrompt('Что ты знаешь о моём коте?', { deviceActions: true });
  await agent.runQueuedTasks();
  assert.equal(captured.length, 1);
  const withActions = captured[0].payload.systemExtension;
  assert.ok(withActions.includes('ДНЕВНИК'), 'memory block is labeled');
  assert.ok(withActions.includes('Мурка'), 'the remembered fact is present');
  assert.ok(withActions.includes('device-action'), 'device actions stay available');

  captured.length = 0;
  await agent.queueLocalPrompt('просто поболтать');
  await agent.runQueuedTasks();
  assert.equal(captured.length, 1);
  const plain = captured[0].payload.systemExtension;
  assert.ok(plain.includes('Мурка'), 'plain prompts remember too');
  assert.ok(plain.includes('не управляешь устройством'), 'the text-only honesty boundary stays');

});

test('the cloud route never receives diary contents', async () => {
  const storage = new MemoryStorage();
  storage.values.set('phone-agent.diary.v1', JSON.stringify({
    version: 1,
    entries: [{ id: 'diary-2000000000-entry002', text: 'Секретный личный факт', createdAt: '2026-12-17T10:00:00.000Z' }],
  }));
  const secureStore = new MemorySecureStore();
  await secureStore.setItemAsync('phone-agent.openrouter-api-key.v1', `sk-or-v1-${'a'.repeat(48)}`);
  const cloudCalls = [];
  const { agent } = makeAgent({ storage, secureStore, cloudWorkerFactory: cloudWorkerFactory(cloudCalls) });
  await agent.initialize();

  await agent.queueCloudPrompt('Расскажи анекдот', { consentConfirmed: true });
  await agent.runQueuedTasks();
  const executed = cloudCalls.find(([name]) => name === 'execute');
  assert.ok(executed, 'the cloud worker ran');
  assert.equal(executed[1], 'Расскажи анекдот', 'exactly the approved prompt is sent');
  assert.ok(!JSON.stringify(cloudCalls).includes('Секретный'), 'diary contents never travel to the cloud');
});

test('streamed local tokens reach subscribers with their task id and a broken listener cannot break generation', async () => {
  const storage = new MemoryStorage();
  const agent = new MobileAgent({
    storage,
    shareApi: { async share() { return {}; } },
    localModelRuntime: {
      async loadModel() { return { modelId: 'm' }; },
      async unload() {},
      async execute(task, context) {
        context.onToken({ kind: 'thought', text: 'дум' });
        context.onToken({ kind: 'answer', text: 'Прив' });
        context.onToken({ kind: 'answer', text: 'ет' });
        return { text: 'Привет', thoughts: 'дум' };
      },
    },
    idFactory: (() => { let n = 0; return () => `stream-${++n}`; })(),
  });
  await agent.initialize();
  await agent.loadLocalModel({
    id: 'test-model',
    modelPath: 'file:///models/m.gguf',
    modelBytes: 100,
    license: 'Apache-2.0',
    sourceUrl: 'https://huggingface.co/example/m',
    licenseVerifiedByUser: true,
  });

  const received = [];
  const unsubscribe = agent.subscribeLocalTokens((payload) => received.push(payload));
  agent.subscribeLocalTokens(() => { throw new Error('listener crash'); });

  await agent.askLocal('Скажи привет.');
  const [finishedTask] = (await agent.listTasks()).filter((task) => task.id === 'stream-1');
  assert.equal(finishedTask.state, 'succeeded');
  assert.deepEqual(received, [
    { taskId: 'stream-1', kind: 'thought', text: 'дум' },
    { taskId: 'stream-1', kind: 'answer', text: 'Прив' },
    { taskId: 'stream-1', kind: 'answer', text: 'ет' },
  ]);

  unsubscribe();
  await agent.queueLocalPrompt('Ещё раз.', { deviceActions: true });
  await agent.runQueuedTasks();
  assert.equal(received.length, 3, 'unsubscribe stops the stream');
  assert.throws(() => agent.subscribeLocalTokens(null), /function/);
});
