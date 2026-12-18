import test from 'node:test';
import assert from 'node:assert/strict';
import { createLocalModelWorker, validateLocalModelRegistration } from '../src/models/local-model-worker.mjs';
import { LlamaRnRuntime } from '../src/models/llama-rn-runtime.mjs';
import { inspectPickedModel, copyPickedModelToAppStorage } from '../src/models/model-file-picker.mjs';
import { createRecommendedModelRegistration, RECOMMENDED_LOCAL_MODEL } from '../src/models/curated-model.mjs';

const validModel = (overrides = {}) => ({
  id: 'small-open-model',
  modelPath: 'file:///models/model.gguf',
  modelBytes: 1_250_000_000,
  license: 'Apache-2.0',
  sourceUrl: 'https://huggingface.co/example/small-open-model',
  licenseVerifiedByUser: true,
  ...overrides,
});

test('local model worker requires an approved license, source and explicit user verification', () => {
  assert.equal(validateLocalModelRegistration(validModel()).id, 'small-open-model');
  assert.throws(() => validateLocalModelRegistration(validModel({ license: 'LicenseRef-Unknown' })), /allowlist/);
  assert.throws(() => validateLocalModelRegistration(validModel({ licenseVerifiedByUser: false })), /verified by the app catalog or explicitly by the user/);
  assert.throws(() => validateLocalModelRegistration(validModel({ sourceUrl: 'http://example.test/model' })), /HTTPS/);
  assert.throws(() => validateLocalModelRegistration(validModel({ modelBytes: 40_000_000_000 })), /smaller than 40/);
});

test('the app-curated Qwen registration is accepted only with its pinned model hash and license metadata', () => {
  const curated = createRecommendedModelRegistration('file:///models/qwen.gguf');
  assert.equal(curated.id, RECOMMENDED_LOCAL_MODEL.id);
  assert.equal(validateLocalModelRegistration(curated).sha256, RECOMMENDED_LOCAL_MODEL.sha256);
  assert.throws(() => validateLocalModelRegistration({
    ...curated,
    sha256: '0'.repeat(64),
  }), /verified by the app catalog or explicitly by the user/);
});

test('local model descriptor is a device worker and never declares a cloud route', async () => {
  const calls = [];
  const worker = createLocalModelWorker({
    model: validModel(),
    runtime: { async execute(task) { calls.push(task.id); return { text: 'ok' }; } },
  });
  assert.equal(worker.descriptor.type, 'device');
  assert.equal(worker.descriptor.openWeightsVerified, true);
  assert.equal(worker.descriptor.modelBytes, 1_250_000_000);
  assert.deepEqual(worker.descriptor.capabilities, ['text-reasoning']);
  assert.deepEqual(await worker.executor.execute({ id: 't', kind: 'model', capability: 'text-reasoning' }, {}), { text: 'ok' });
  assert.deepEqual(calls, ['t']);
  assert.throws(() => worker.executor.execute({ kind: 'native-action', capability: 'native-action.share' }, {}), /only accepts text-reasoning/);
});

test('llama.rn runtime loads only the selected local file, bounds generation and releases native memory', async () => {
  const calls = [];
  const context = {
    gpu: false,
    reasonNoGPU: 'CPU configuration selected',
    async completion(params) { calls.push(params); return { text: 'local answer' }; },
    async release() { calls.push('released'); },
  };
  const runtime = new LlamaRnRuntime({
    loadModule: async () => ({ async initLlama(options) { calls.push(options); return context; } }),
    predictionLimit: 32,
  });

  const status = await runtime.loadModel(validModel());
  assert.deepEqual(status, { modelId: 'small-open-model', gpu: false, reasonNoGPU: 'CPU configuration selected' });
  const result = await runtime.execute({ payload: { prompt: 'Summarize locally.' } });
  assert.deepEqual(result, { text: 'local answer' });
  assert.equal(calls[0].model, 'file:///models/model.gguf');
  assert.equal(calls[0].n_ctx, 4096);
  assert.equal(calls[1].n_predict, 32);
  assert.equal(calls[1].messages[1].content, 'Summarize locally.');
  await runtime.unload();
  assert.equal(calls.at(-1), 'released');
});

test('aborting llama.rn inference stops native generation', async () => {
  let stopCalls = 0;
  const runtime = new LlamaRnRuntime({
    loadModule: async () => ({
      async initLlama() {
        return {
          async completion() { await new Promise((resolve) => setTimeout(resolve, 20)); return { text: 'late' }; },
          async stopCompletion() { stopCalls++; },
          async release() {},
        };
      },
    }),
  });
  await runtime.loadModel(validModel());
  const controller = new AbortController();
  const request = runtime.execute({ payload: { prompt: 'test' } }, { signal: controller.signal });
  controller.abort();
  await assert.rejects(request, { name: 'AbortError' });
  assert.equal(stopCalls, 1);
});

test('model picker rejects non-GGUF and at-or-above-40-GB files before installation', async () => {
  const fileSystem = {
    documentDirectory: 'file:///app/documents/',
    async getInfoAsync(uri) {
      return { exists: true, size: uri.endsWith('.large.gguf') ? 40_000_000_000 : 100 };
    },
  };
  await assert.rejects(inspectPickedModel({
    picker: { async getDocumentAsync() { return { canceled: false, assets: [{ name: 'notes.txt', uri: 'file:///cache/notes.txt' }] }; } },
    fileSystem,
  }), /GGUF/);
  await assert.rejects(inspectPickedModel({
    picker: { async getDocumentAsync() { return { canceled: false, assets: [{ name: 'weights.large.gguf', uri: 'file:///cache/weights.large.gguf' }] }; } },
    fileSystem,
  }), /40 decimal GB/);
});

test('a selected GGUF is copied to persistent app storage and its actual byte size is rechecked', async () => {
  const calls = [];
  const fileSystem = {
    documentDirectory: 'file:///app/documents/',
    async getInfoAsync(uri) {
      if (uri.endsWith('/PhoneAgentModels/')) return { exists: true, isDirectory: true };
      return { exists: true, size: 4096 };
    },
    async copyAsync(copy) { calls.push(copy); },
    async makeDirectoryAsync() { throw new Error('directory should already exist'); },
  };
  const result = await copyPickedModelToAppStorage({
    selected: { asset: { uri: 'file:///cache/model.gguf' }, fileName: 'model.gguf', bytes: 4096 },
    fileSystem,
    now: () => 10,
    suffix: () => 'abc123',
  });
  assert.deepEqual(result, {
    modelPath: 'file:///app/documents/PhoneAgentModels/10-abc123-model.gguf',
    modelBytes: 4096,
    fileName: 'model.gguf',
  });
  assert.equal(calls.length, 1);
  assert.equal(calls[0].from, 'file:///cache/model.gguf');
});

test('llama.rn runtime streams tokens to the UI and keeps the assembled answer', async () => {
  const seen = [];
  let completionParams = null;
  const context = {
    async completion(params, onToken) {
      completionParams = params;
      onToken({ token: 'd', reasoning_content: 'Сначала подум' });
      onToken({ token: 'аю.', reasoning_content: 'аю.' });
      onToken({ token: 'Прив', content: 'Прив' });
      onToken({ token: 'ет!', content: 'ет!' });
      return { text: 'Привет!', reasoning_content: 'Сначала подумаю.' };
    },
    async release() {},
  };
  const runtime = new LlamaRnRuntime({
    loadModule: async () => ({ async initLlama() { return context; } }),
    predictionLimit: 64,
  });
  await runtime.loadModel(validModel());
  const result = await runtime.execute(
    { payload: { prompt: 'Скажи привет.' } },
    { onToken: (piece) => seen.push(piece) },
  );
  assert.equal(completionParams.enable_thinking, true, 'thinking is enabled');
  assert.equal(completionParams.reasoning_format, 'deepseek');
  assert.deepEqual(seen, [
    { kind: 'thought', text: 'Сначала подум' },
    { kind: 'thought', text: 'аю.' },
    { kind: 'answer', text: 'Прив' },
    { kind: 'answer', text: 'ет!' },
  ], 'thought and answer tokens stream separately');
  assert.deepEqual(result, { text: 'Привет!', thoughts: 'Сначала подумаю.' });
});

test('llama.rn runtime assembles the answer from streamed tokens when the binding returns empty text', async () => {
  const context = {
    async completion(params, onToken) {
      onToken({ token: 'раз ' });
      onToken({ token: 'два' });
      return { text: '', reasoning_content: '' };
    },
    async release() {},
  };
  const runtime = new LlamaRnRuntime({
    loadModule: async () => ({ async initLlama() { return context; } }),
    predictionLimit: 64,
  });
  await runtime.loadModel(validModel());
  const result = await runtime.execute({ payload: { prompt: 'считай' } }, { onToken: () => {} });
  assert.deepEqual(result, { text: 'раз два' });
});

test('llama.rn runtime falls back to CPU when the GPU backend refuses to load', async () => {
  const attempts = [];
  const context = { async completion() { return { text: 'ok' }; }, async release() {} };
  const runtime = new LlamaRnRuntime({
    loadModule: async () => ({
      async initLlama(options) {
        attempts.push(options.n_gpu_layers);
        if (options.n_gpu_layers > 0) throw new Error('vulkan unavailable');
        return context;
      },
    }),
  });
  const status = await runtime.loadModel(validModel());
  assert.deepEqual(attempts, [99, 0], 'GPU is tried first and CPU is the fallback');
  assert.equal(status.modelId, 'small-open-model');
  assert.deepEqual(await runtime.execute({ payload: { prompt: 'hi' } }), { text: 'ok' });
});

test('the local model worker forwards streamed chunks with their task id', async () => {
  const streamed = [];
  const worker = createLocalModelWorker({
    model: validModel(),
    runtime: {
      async execute(task, context) {
        context.onToken('a');
        context.onToken('b');
        return { text: 'ab' };
      },
    },
    onToken: (taskId, chunk) => streamed.push([taskId, chunk]),
  });
  const result = await worker.executor.execute({ id: 'task-7', kind: 'model', capability: 'text-reasoning' }, {});
  assert.deepEqual(result, { text: 'ab' });
  assert.deepEqual(streamed, [['task-7', 'a'], ['task-7', 'b']]);
});

test('attached images are forwarded to llama.rn as media_paths and omitted otherwise', async () => {
  const calls = [];
  const context = {
    async completion(params) { calls.push(params); return { text: 'на фото солнце' }; },
    async release() {},
  };
  const runtime = new LlamaRnRuntime({
    loadModule: async () => ({ async initLlama() { return context; } }),
    predictionLimit: 32,
  });
  await runtime.loadModel(validModel());

  await runtime.execute({ payload: { prompt: 'Что на фото?', mediaPaths: ['file:///img/one.jpg', 'file:///img/two.jpg'] } });
  assert.deepEqual(calls[0].media_paths, ['file:///img/one.jpg', 'file:///img/two.jpg']);

  await runtime.execute({ payload: { prompt: 'Привет' } });
  assert.ok(!('media_paths' in calls[1]));

  await runtime.unload();
});

test('a media-capability failure with attached photos is reported honestly', async () => {
  const runtime = new LlamaRnRuntime({
    loadModule: async () => ({
      async initLlama() {
        return {
          async completion() { throw new Error('mmproj projector not found'); },
          async release() {},
        };
      },
    }),
  });
  await runtime.loadModel(validModel());
  await assert.rejects(
    runtime.execute({ payload: { prompt: 'Что на фото?', mediaPaths: ['file:///img/one.jpg'] } }),
    /vision-модель/,
  );
  await runtime.unload();
});
