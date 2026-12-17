import test from 'node:test';
import assert from 'node:assert/strict';
import {
  OpenRouterExecutionError,
  OpenRouterWorker,
  OPENROUTER_MODEL_ID,
  OPENROUTER_MODEL_LICENSE,
  validateOpenRouterApiBase,
  validateOpenRouterApiKey,
} from '../src/models/openrouter-worker.mjs';

const API_KEY = `sk-or-v1-${'d'.repeat(48)}`;

function modelCatalog({ id = OPENROUTER_MODEL_ID, prompt = '0', completion = '0' } = {}) {
  return { data: [{ id, pricing: { prompt, completion } }] };
}

function quotaResponse({ remaining = 42, limit = 50 } = {}) {
  return { data: { free_model_daily_requests: { remaining, limit } } };
}

function response(body, status = 200) {
  const text = JSON.stringify(body);
  return {
    ok: status >= 200 && status < 300,
    status,
    headers: { get: (name) => name.toLowerCase() === 'content-length' ? String(Buffer.byteLength(text)) : null },
    async text() { return text; },
  };
}

function task(overrides = {}) {
  return {
    id: 'cloud-task-1',
    kind: 'model',
    capability: 'text-reasoning',
    dataClass: 'cloud-allowed',
    routePreference: 'cloud',
    cloudConsent: true,
    idempotencyKey: 'cloud-idem-1',
    payload: { prompt: 'Summarize public text.' },
    ...overrides,
  };
}

function createTestWorker({ catalog = modelCatalog(), quota = quotaResponse(), completion, statuses = {} } = {}) {
  const requests = [];
  const worker = new OpenRouterWorker({
    tokenProvider: async () => API_KEY,
    fetchImpl: async (url, options) => {
      requests.push({ url, options });
      const path = new URL(url).pathname;
      if (path.endsWith('/key')) return response(quota, statuses.key ?? 200);
      if (path.endsWith('/models')) return response(catalog, statuses.models ?? 200);
      if (path.endsWith('/chat/completions')) return response(completion ?? {
        model: OPENROUTER_MODEL_ID,
        choices: [{ message: { content: 'A concise answer.' }, finish_reason: 'stop' }],
      }, statuses.completion ?? 200);
      return response({}, 404);
    },
  });
  return { worker, requests };
}

test('OpenRouter key validation rejects empty, short and whitespace-bearing values without echoing them', () => {
  assert.equal(validateOpenRouterApiKey(API_KEY), API_KEY);
  assert.throws(() => validateOpenRouterApiKey('short'), /format is invalid/);
  assert.equal(validateOpenRouterApiKey(` ${API_KEY} `), API_KEY);
  assert.throws(() => validateOpenRouterApiKey(`${API_KEY} ` + 'x'), /format is invalid/);
  assert.throws(() => validateOpenRouterApiKey(''), /format is invalid/);
});

test('worker status verifies the exact free model listing and current free-request quota', async () => {
  const { worker, requests } = createTestWorker();
  const descriptor = await worker.describe();
  assert.equal(descriptor.type, 'cloud');
  assert.equal(descriptor.status, 'online');
  assert.equal(descriptor.modelId, OPENROUTER_MODEL_ID);
  assert.equal(descriptor.openWeightsLicense, OPENROUTER_MODEL_LICENSE);
  assert.equal(descriptor.openWeightsVerified, true);
  assert.equal(descriptor.freeTierVerified, true);
  assert.equal(descriptor.quotaRemainingRequests, 42);
  assert.equal(descriptor.dailyRequestLimit, 50);
  assert.equal(requests.length, 2);
  assert.ok(requests.some(({ url }) => url.endsWith('/api/v1/key')));
  assert.ok(requests.some(({ url }) => url.endsWith('/api/v1/models')));
  const keyRequest = requests.find(({ url }) => url.endsWith('/api/v1/key'));
  assert.equal(keyRequest.options.headers.authorization, `Bearer ${API_KEY}`);
  assert.equal(requests.find(({ url }) => url.endsWith('/api/v1/models')).options.headers.authorization, undefined);
});

test('worker refuses a missing, changed or paid model before any prompt request', async () => {
  const unavailable = createTestWorker({ catalog: { data: [] } });
  await assert.rejects(unavailable.worker.describe(), (error) => error.code === 'free-model-unavailable');
  assert.equal(unavailable.requests.some(({ url }) => url.endsWith('/chat/completions')), false);

  const paid = createTestWorker({ catalog: modelCatalog({ prompt: '0.01', completion: '0.02' }) });
  await assert.rejects(paid.worker.describe(), (error) => error.code === 'model-not-free');

  const unknownQuota = createTestWorker({ quota: { data: {} } });
  await assert.rejects(unknownQuota.worker.describe(), (error) => error.code === 'free-quota-unknown');
});

test('chat sends only after explicit cloud consent and forbids provider fallbacks', async () => {
  const { worker, requests } = createTestWorker();
  const result = await worker.execute(task(), {});
  const request = requests[0];
  assert.equal(result.text, 'A concise answer.');
  assert.equal(result.modelId, OPENROUTER_MODEL_ID);
  assert.equal(request.url, 'https://openrouter.ai/api/v1/chat/completions');
  assert.equal(request.options.method, 'POST');
  assert.equal(request.options.headers.authorization, `Bearer ${API_KEY}`);
  const body = JSON.parse(request.options.body);
  assert.equal(body.model, OPENROUTER_MODEL_ID);
  assert.equal(body.provider.allow_fallbacks, false);
  assert.equal(body.messages[1].content, 'Summarize public text.');
  assert.equal(body.stream, false);
  assert.equal(Object.hasOwn(body, 'models'), false);
});

test('local-only tasks, missing consent and oversized prompts never reach OpenRouter', async () => {
  const { worker, requests } = createTestWorker();
  await assert.rejects(worker.execute(task({ dataClass: 'local-only' })), { code: 'policy-denied' });
  await assert.rejects(worker.execute(task({ cloudConsent: false })), { code: 'policy-denied' });
  await assert.rejects(worker.execute(task({ routePreference: 'local' })), { code: 'policy-denied' });
  await assert.rejects(worker.execute(task({ payload: { prompt: 'x'.repeat(8_001) } })), { code: 'prompt-too-large' });
  assert.equal(requests.length, 0);
});

test('HTTP errors never expose remote response text or automatically retry a model request', async () => {
  const { worker, requests } = createTestWorker({
    completion: { message: 'secret prompt echoed by server' },
    statuses: { completion: 429 },
  });
  await assert.rejects(worker.execute(task()), (error) => {
    assert.ok(error instanceof OpenRouterExecutionError);
    assert.equal(error.code, 'free-model-busy');
    assert.equal(error.retryable, false);
    assert.ok(!error.message.includes('secret prompt echoed by server'));
    return true;
  });
  assert.equal(requests.length, 1);
});

test('invalid API keys are classified without displaying the server body', async () => {
  const { worker } = createTestWorker({
    quota: { error: { message: 'private provider detail' } },
    statuses: { key: 401 },
  });
  await assert.rejects(worker.describe(), (error) => {
    assert.equal(error.code, 'invalid-api-key');
    assert.ok(!error.message.includes('private provider detail'));
    return true;
  });
});

test('cancelled cloud requests are aborted rather than retried', async () => {
  let started;
  const start = new Promise((resolve) => { started = resolve; });
  const worker = new OpenRouterWorker({
    tokenProvider: async () => API_KEY,
    fetchImpl: async (_url, { signal }) => {
      started();
      await new Promise((resolve, reject) => {
        signal.addEventListener('abort', () => reject(new Error('aborted')), { once: true });
      });
      return response({});
    },
  });
  const controller = new AbortController();
  const operation = worker.execute(task(), { signal: controller.signal });
  await start;
  controller.abort();
  await assert.rejects(operation, { name: 'AbortError' });
});

test('custom OpenRouter-compatible API bases are normalized and used for requests', async () => {
  assert.equal(validateOpenRouterApiBase('https://mirror.example.org/v1'), 'https://mirror.example.org/v1/');
  assert.equal(validateOpenRouterApiBase('https://mirror.example.org/v1/'), 'https://mirror.example.org/v1/');
  assert.equal(validateOpenRouterApiBase(''), null);
  assert.throws(() => validateOpenRouterApiBase('http://mirror.example.org/v1/'), /HTTPS/);
  assert.throws(() => validateOpenRouterApiBase('https://user:pass@mirror.example.org/'), /credentials/);
  assert.throws(() => validateOpenRouterApiBase('not a url'), /valid URL/);

  const requests = [];
  const worker = new OpenRouterWorker({
    tokenProvider: async () => API_KEY,
    apiBase: 'https://mirror.example.org/v1',
    fetchImpl: async (url) => {
      requests.push(url);
      if (new URL(url).pathname.endsWith('/key')) return response(quotaResponse());
      return response(modelCatalog());
    },
  });
  await worker.describe();
  assert.ok(requests.every((url) => url.startsWith('https://mirror.example.org/v1/')));
});

test('a stored custom base from apiBaseProvider is applied per request', async () => {
  const requests = [];
  const worker = new OpenRouterWorker({
    tokenProvider: async () => API_KEY,
    apiBaseProvider: async () => 'https://gateway.example.net/openrouter/api/v1',
    fetchImpl: async (url) => {
      requests.push(url);
      if (new URL(url).pathname.endsWith('/key')) return response(quotaResponse());
      return response(modelCatalog());
    },
  });
  await worker.describe();
  assert.ok(requests.every((url) => url.startsWith('https://gateway.example.net/openrouter/api/v1/')));
});

test('an HTML block page is reported as a network block instead of a bad key', async () => {
  const html = '<html><body>К сожалению, вы заблокированы</body></html>';
  const worker = new OpenRouterWorker({
    tokenProvider: async () => API_KEY,
    fetchImpl: async () => ({
      ok: false,
      status: 403,
      headers: {
        get: (name) => name.toLowerCase() === 'content-type' ? 'text/html; charset=utf-8'
          : name.toLowerCase() === 'content-length' ? String(html.length) : null,
      },
      async text() { return html; },
    }),
  });
  await assert.rejects(worker.describe(), (error) => {
    assert.ok(error instanceof OpenRouterExecutionError);
    assert.equal(error.code, 'network-blocked');
    assert.ok(error.safeMessage.includes('заблокирован'));
    return true;
  });
});

test('an error object inside an HTTP 200 response is a rejection, not an empty answer', async () => {
  const rateLimited = createTestWorker({
    completion: { error: { code: 429, message: 'rate limited' } },
  });
  await assert.rejects(rateLimited.worker.execute(task()), (error) => {
    assert.equal(error.code, 'free-model-busy');
    return true;
  });

  const otherError = createTestWorker({
    completion: { error: { message: 'provider exploded with private prompt text' } },
  });
  await assert.rejects(otherError.worker.execute(task()), (error) => {
    assert.equal(error.code, 'cloud-request-rejected');
    assert.ok(!error.safeMessage.includes('private prompt text'), 'remote error text must not be surfaced');
    return true;
  });
});
