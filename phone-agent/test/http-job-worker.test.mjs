import test from 'node:test';
import assert from 'node:assert/strict';
import { HttpJobWorker, WorkerExecutionError } from '../adapters/http-job-worker.mjs';

function descriptor(overrides = {}) {
  return {
    id: 'free-gpu-a',
    type: 'gpu',
    openWeightsVerified: true,
    openWeightsLicense: 'Apache-2.0',
    freeTierVerified: true,
    modelId: 'open-model-small',
    capabilities: ['text-reasoning'],
    ...overrides,
  };
}

function task(overrides = {}) {
  return {
    id: 'job-1',
    kind: 'model',
    capability: 'text-reasoning',
    dataClass: 'cloud-allowed',
    cloudConsent: true,
    estimatedGpuSeconds: 10,
    idempotencyKey: 'idem-1',
    payload: { prompt: 'Summarize public text.' },
    ...overrides,
  };
}

function response(body, status = 200) {
  return {
    ok: status >= 200 && status < 300,
    status,
    text: async () => body === null ? '' : JSON.stringify(body),
  };
}

test('HTTP worker submits once and polls the async job to completion', async () => {
  const requests = [];
  let polls = 0;
  const worker = new HttpJobWorker({
    descriptor: descriptor(),
    baseUrl: 'https://worker.example/api',
    tokenProvider: async () => 'test-token',
    pollIntervalMs: 0,
    fetchImpl: async (url, options) => {
      requests.push({ url, options });
      if (options.method === 'POST') return response({ jobId: 'remote-123' });
      polls++;
      return polls === 1
        ? response({ status: 'running' })
        : response({ status: 'succeeded', result: { summary: 'done' } });
    },
  });

  const result = await worker.execute(task());
  assert.deepEqual(result, { summary: 'done' });
  assert.equal(requests.length, 3);
  assert.equal(requests[0].url, 'https://worker.example/api/v1/jobs');
  assert.equal(requests[0].options.headers.authorization, 'Bearer test-token');
  assert.equal(requests[0].options.headers['idempotency-key'], 'idem-1');
  assert.deepEqual(JSON.parse(requests[0].options.body), {
    protocolVersion: 1,
    taskId: 'job-1',
    capability: 'text-reasoning',
    modelId: 'open-model-small',
    deadlineAt: null,
    payload: { prompt: 'Summarize public text.' },
  });
  assert.equal(requests[1].url, 'https://worker.example/api/v1/jobs/remote-123');
});

test('HTTP worker refuses tasks without explicit cloud consent before making a request', async () => {
  let calls = 0;
  const worker = new HttpJobWorker({
    descriptor: descriptor(),
    baseUrl: 'https://worker.example/',
    fetchImpl: async () => { calls++; return response({}); },
  });
  await assert.rejects(worker.execute(task({ cloudConsent: false })), (error) => error.code === 'policy-denied');
  assert.equal(calls, 0);
});

test('HTTP worker requires verified open weights and a verified free tier', () => {
  assert.throws(() => new HttpJobWorker({
    descriptor: descriptor({ openWeightsVerified: false }),
    baseUrl: 'https://worker.example/',
  }), /verified open model weights/);
  assert.throws(() => new HttpJobWorker({
    descriptor: descriptor({ freeTierVerified: false }),
    baseUrl: 'https://worker.example/',
  }), /verified free tier/);
});

test('remote HTTP 429 is retryable without exposing response body text', async () => {
  const worker = new HttpJobWorker({
    descriptor: descriptor(),
    baseUrl: 'https://worker.example/',
    fetchImpl: async () => response({ prompt: 'private text' }, 429),
  });
  await assert.rejects(worker.execute(task()), (error) => {
    assert.ok(error instanceof WorkerExecutionError);
    assert.equal(error.retryable, true);
    assert.ok(!error.message.includes('private text'));
    return true;
  });
});

test('remote job failures do not echo private response text into task errors', async () => {
  const worker = new HttpJobWorker({
    descriptor: descriptor(),
    baseUrl: 'https://worker.example/',
    pollIntervalMs: 0,
    fetchImpl: async (_url, options) => options.method === 'POST'
      ? response({ jobId: 'remote-456' })
      : response({ status: 'failed', code: 'model_error', message: 'private prompt contents', retryable: false }),
  });
  await assert.rejects(worker.execute(task()), (error) => {
    assert.equal(error.safeMessage, 'Remote worker failed the job.');
    assert.ok(!error.message.includes('private prompt contents'));
    return true;
  });
});

test('oversized job payloads are rejected before reaching a worker', async () => {
  let calls = 0;
  const worker = new HttpJobWorker({
    descriptor: descriptor(),
    baseUrl: 'https://worker.example/',
    maxRequestBytes: 100,
    fetchImpl: async () => { calls++; return response({ jobId: 'remote' }); },
  });
  await assert.rejects(worker.execute(task({ payload: { prompt: 'x'.repeat(1_000) } })), (error) => error.code === 'request-too-large');
  assert.equal(calls, 0);
});

test('oversized worker results are rejected', async () => {
  const worker = new HttpJobWorker({
    descriptor: descriptor(),
    baseUrl: 'https://worker.example/',
    pollIntervalMs: 0,
    maxResponseBytes: 100,
    fetchImpl: async (_url, options) => options.method === 'POST'
      ? response({ jobId: 'remote-789' })
      : response({ status: 'succeeded', result: { text: 'x'.repeat(500) } }),
  });
  await assert.rejects(worker.execute(task()), (error) => error.code === 'response-too-large');
});

test('worker status reports fresh capacity/quota but cannot override trusted model metadata', async () => {
  const worker = new HttpJobWorker({
    descriptor: descriptor({ capabilities: ['text-reasoning'], quotaRemainingGpuSeconds: 999 }),
    baseUrl: 'https://worker.example/',
    fetchImpl: async () => response({
      workerId: 'free-gpu-a', modelId: 'open-model-small', status: 'online',
      capabilities: ['text-reasoning', 'unconfigured-tool'], availableSlots: 2,
      quotaRemainingGpuSeconds: 42, estimatedTotalMs: 3_000,
      openWeightsVerified: false, freeTierVerified: false, openWeightsLicense: 'closed',
    }),
  });
  const live = await worker.describe();
  assert.equal(live.quotaRemainingGpuSeconds, 42);
  assert.equal(live.availableSlots, 2);
  assert.deepEqual(live.capabilities, ['text-reasoning']);
  assert.equal(live.openWeightsVerified, true);
  assert.equal(live.freeTierVerified, true);
  assert.equal(live.openWeightsLicense, 'Apache-2.0');
});

test('worker status identity must match local configuration', async () => {
  const worker = new HttpJobWorker({
    descriptor: descriptor(),
    baseUrl: 'https://worker.example/',
    fetchImpl: async () => response({
      workerId: 'other-worker', modelId: 'open-model-small', status: 'online',
      capabilities: ['text-reasoning'], availableSlots: 1, quotaRemainingGpuSeconds: 100,
    }),
  });
  await assert.rejects(worker.describe(), (error) => error.code === 'worker-identity-mismatch');
});

test('insecure non-loopback worker URLs are rejected', () => {
  assert.throws(() => new HttpJobWorker({ descriptor: descriptor(), baseUrl: 'http://worker.example/' }), /HTTPS/);
  assert.doesNotThrow(() => new HttpJobWorker({ descriptor: descriptor(), baseUrl: 'http://localhost:8787/' }));
});

test('worker credentials cannot be embedded in its URL', () => {
  assert.throws(() => new HttpJobWorker({ descriptor: descriptor(), baseUrl: 'https://user:secret@worker.example/' }), /must not contain credentials/);
  assert.throws(() => new HttpJobWorker({ descriptor: descriptor(), baseUrl: 'https://worker.example/?token=secret' }), /must not contain credentials/);
});
