import { validateTask } from '../core/scheduler.mjs';

export class WorkerExecutionError extends Error {
  constructor(message, { code = 'worker-error', retryable = false, safeMessage = message } = {}) {
    super(message);
    this.name = 'WorkerExecutionError';
    this.code = code;
    this.retryable = retryable;
    this.safeMessage = safeMessage;
  }
}

function cancelledError() {
  return new WorkerExecutionError('Task cancelled.', {
    code: 'cancelled',
    retryable: false,
    safeMessage: 'Task cancelled.',
  });
}

function makeRequestSignal(parentSignal, timeoutMs) {
  const controller = new AbortController();
  let timedOut = false;
  const onParentAbort = () => controller.abort();
  if (parentSignal?.aborted) controller.abort();
  else parentSignal?.addEventListener('abort', onParentAbort, { once: true });
  const timer = setTimeout(() => {
    timedOut = true;
    controller.abort();
  }, timeoutMs);
  return {
    signal: controller.signal,
    timedOut: () => timedOut,
    dispose() {
      clearTimeout(timer);
      parentSignal?.removeEventListener('abort', onParentAbort);
    },
  };
}

function delay(ms, signal) {
  return new Promise((resolve, reject) => {
    if (signal?.aborted) return reject(cancelledError());
    const timer = setTimeout(() => {
      signal?.removeEventListener('abort', onAbort);
      resolve();
    }, ms);
    const onAbort = () => {
      clearTimeout(timer);
      signal?.removeEventListener('abort', onAbort);
      reject(cancelledError());
    };
    signal?.addEventListener('abort', onAbort, { once: true });
  });
}

function parseDeadline(value) {
  if (value === undefined || value === null || value === '') return Number.POSITIVE_INFINITY;
  return typeof value === 'number' ? value : Date.parse(value);
}

function utf8ByteLength(value) {
  if (typeof TextEncoder === 'function') return new TextEncoder().encode(value).byteLength;
  return value.length * 3;
}

function safeStatusMessage() {
  // Do not persist or surface remote error text: it may echo private task input.
  return 'Remote worker failed the job.';
}

function safeRemoteCode(value) {
  return typeof value === 'string' && /^[a-z0-9][a-z0-9._-]{0,79}$/i.test(value)
    ? value
    : 'remote-job-failed';
}

/**
 * Generic async HTTP worker protocol for a user-controlled gateway:
 * POST v1/jobs -> { jobId }, then GET v1/jobs/{jobId} until a terminal state.
 * This deliberately does not target Kaggle, Colab or any provider-specific API.
 */
export class HttpJobWorker {
  #baseUrl;
  #fetch;
  #tokenProvider;
  #pollIntervalMs;
  #requestTimeoutMs;
  #maxWaitMs;
  #maxRequestBytes;
  #maxResponseBytes;
  #now;

  constructor({
    descriptor,
    baseUrl,
    tokenProvider = async () => null,
    fetchImpl = globalThis.fetch,
    pollIntervalMs = 1_000,
    requestTimeoutMs = 15_000,
    maxWaitMs = 5 * 60_000,
    maxRequestBytes = 8 * 1024 * 1024,
    maxResponseBytes = 8 * 1024 * 1024,
    now = () => Date.now(),
  } = {}) {
    if (!descriptor || descriptor.type !== 'gpu' || typeof descriptor.id !== 'string') {
      throw new TypeError('descriptor must identify a GPU worker');
    }
    if (descriptor.openWeightsVerified !== true || typeof descriptor.openWeightsLicense !== 'string' || !descriptor.openWeightsLicense.trim()) {
      throw new TypeError('HTTP GPU workers require verified open model weights and a license');
    }
    if (descriptor.freeTierVerified !== true) throw new TypeError('HTTP GPU workers must have a verified free tier');
    if (typeof descriptor.modelId !== 'string' || !descriptor.modelId.trim()) throw new TypeError('descriptor.modelId is required');
    if (!Array.isArray(descriptor.capabilities) || descriptor.capabilities.some((item) => typeof item !== 'string')) {
      throw new TypeError('descriptor.capabilities must be an array of supported task types');
    }
    if (typeof baseUrl !== 'string') throw new TypeError('baseUrl is required');
    const parsedUrl = new URL(baseUrl);
    if (parsedUrl.username || parsedUrl.password || parsedUrl.search || parsedUrl.hash) {
      throw new TypeError('worker baseUrl must not contain credentials, query parameters, or fragments');
    }
    const localHosts = new Set(['localhost', '127.0.0.1', '[::1]']);
    if (parsedUrl.protocol !== 'https:' && !(parsedUrl.protocol === 'http:' && localHosts.has(parsedUrl.hostname))) {
      throw new TypeError('worker baseUrl must use HTTPS (HTTP is allowed only for loopback development)');
    }
    if (typeof fetchImpl !== 'function') throw new TypeError('fetch is not available; provide fetchImpl');
    if (typeof tokenProvider !== 'function') throw new TypeError('tokenProvider must be a function');
    if (typeof now !== 'function') throw new TypeError('now must be a function');
    for (const [name, value] of Object.entries({ pollIntervalMs, requestTimeoutMs, maxWaitMs })) {
      if (!Number.isFinite(value) || value < 0 || (name !== 'pollIntervalMs' && value === 0)) {
        throw new TypeError(`${name} must be a non-negative number${name === 'pollIntervalMs' ? '' : ' greater than zero'}`);
      }
    }
    for (const [name, value] of Object.entries({ maxRequestBytes, maxResponseBytes })) {
      if (!Number.isInteger(value) || value < 1) throw new TypeError(`${name} must be a positive integer`);
    }

    parsedUrl.pathname = `${parsedUrl.pathname.replace(/\/+$/, '')}/`;
    this.#baseUrl = parsedUrl;
    this.#fetch = fetchImpl;
    this.#tokenProvider = tokenProvider;
    this.#pollIntervalMs = pollIntervalMs;
    this.#requestTimeoutMs = requestTimeoutMs;
    this.#maxWaitMs = maxWaitMs;
    this.#maxRequestBytes = maxRequestBytes;
    this.#maxResponseBytes = maxResponseBytes;
    this.#now = now;
    this.descriptor = Object.freeze({ ...descriptor });
  }

  async #getToken() {
    try {
      const token = await this.#tokenProvider({ workerId: this.descriptor.id });
      if (token === null || token === undefined || token === '') return null;
      if (typeof token !== 'string') throw new TypeError('token must be a string');
      return token;
    } catch {
      throw new WorkerExecutionError('Could not read worker credentials.', {
        code: 'credential-unavailable',
        retryable: false,
        safeMessage: 'Worker credentials are unavailable.',
      });
    }
  }

  async #request(path, { method = 'GET', body, token, signal, idempotencyKey } = {}) {
    let serializedBody;
    if (body !== undefined) {
      try {
        serializedBody = JSON.stringify(body);
      } catch {
        throw new WorkerExecutionError('Task payload is not JSON-serializable.', {
          code: 'invalid-payload', retryable: false, safeMessage: 'Task payload is invalid.',
        });
      }
      if (serializedBody === undefined || utf8ByteLength(serializedBody) > this.#maxRequestBytes) {
        throw new WorkerExecutionError('Task request exceeded the configured size limit.', {
          code: 'request-too-large', retryable: false, safeMessage: 'Task request is too large for this worker.',
        });
      }
    }

    const requestSignal = makeRequestSignal(signal, this.#requestTimeoutMs);
    const headers = { accept: 'application/json' };
    if (body !== undefined) headers['content-type'] = 'application/json';
    if (token) headers.authorization = `Bearer ${token}`;
    if (idempotencyKey) headers['idempotency-key'] = idempotencyKey;

    try {
      let response;
      try {
        const url = new URL(path, this.#baseUrl);
        response = await this.#fetch(url.href, {
          method,
          headers,
          body: serializedBody,
          signal: requestSignal.signal,
        });
      } catch {
        if (signal?.aborted) throw cancelledError();
        if (requestSignal.timedOut()) {
          throw new WorkerExecutionError('Remote worker request timed out.', {
            code: 'request-timeout', retryable: true, safeMessage: 'Remote worker request timed out.',
          });
        }
        throw new WorkerExecutionError('Remote worker is unreachable.', {
          code: 'network-error', retryable: true, safeMessage: 'Remote worker is unreachable.',
        });
      }

      if (!response.ok) {
        const retryable = response.status === 408 || response.status === 425 || response.status === 429 || response.status >= 500;
        throw new WorkerExecutionError(`Remote worker returned HTTP ${response.status}.`, {
          code: `http-${response.status}`,
          retryable,
          safeMessage: retryable ? 'Remote worker is temporarily unavailable.' : 'Remote worker rejected the request.',
        });
      }

      const advertisedLength = Number(response.headers?.get?.('content-length'));
      if (Number.isFinite(advertisedLength) && advertisedLength > this.#maxResponseBytes) {
        throw new WorkerExecutionError('Remote response exceeded the configured size limit.', {
          code: 'response-too-large', retryable: false, safeMessage: 'Remote result is too large.',
        });
      }

      let text;
      try {
        text = await response.text();
      } catch {
        if (signal?.aborted) throw cancelledError();
        if (requestSignal.timedOut()) {
          throw new WorkerExecutionError('Remote worker response timed out.', {
            code: 'request-timeout', retryable: true, safeMessage: 'Remote worker response timed out.',
          });
        }
        throw new WorkerExecutionError('Remote worker response could not be read.', {
          code: 'invalid-response', retryable: true, safeMessage: 'Remote worker returned an unreadable response.',
        });
      }
      if (typeof text !== 'string' || utf8ByteLength(text) > this.#maxResponseBytes) {
        throw new WorkerExecutionError('Remote response exceeded the configured size limit.', {
          code: 'response-too-large', retryable: false, safeMessage: 'Remote result is too large.',
        });
      }
      if (!text) return {};
      try {
        return JSON.parse(text);
      } catch {
        throw new WorkerExecutionError('Remote worker response is not valid JSON.', {
          code: 'invalid-response', retryable: false, safeMessage: 'Remote worker returned an invalid response.',
        });
      }
    } finally {
      requestSignal.dispose();
    }
  }

  async #bestEffortCancel(jobId, token) {
    try {
      await this.#request(`v1/jobs/${encodeURIComponent(jobId)}`, { method: 'DELETE', token });
    } catch {
      // The client still reports cancellation even if the remote worker is offline.
    }
  }

  async describe({ signal } = {}) {
    const token = await this.#getToken();
    const live = await this.#request('v1/worker', { token, signal });
    if (live.workerId !== this.descriptor.id || live.modelId !== this.descriptor.modelId) {
      throw new WorkerExecutionError('Worker identity does not match configured metadata.', {
        code: 'worker-identity-mismatch', retryable: false, safeMessage: 'Worker identity could not be verified.',
      });
    }
    if (!['online', 'offline', 'busy'].includes(live.status)) {
      throw new WorkerExecutionError('Worker returned an invalid health state.', {
        code: 'invalid-worker-state', retryable: false, safeMessage: 'Worker status could not be verified.',
      });
    }
    const capabilities = Array.isArray(live.capabilities)
      ? live.capabilities.filter((capability) => this.descriptor.capabilities.includes(capability))
      : [];
    const availableSlots = Number.isInteger(live.availableSlots) && live.availableSlots >= 0
      ? live.availableSlots
      : 0;
    const quotaRemainingGpuSeconds = Number.isFinite(live.quotaRemainingGpuSeconds) && live.quotaRemainingGpuSeconds >= 0
      ? live.quotaRemainingGpuSeconds
      : null;
    const estimatedTotalMs = Number.isFinite(live.estimatedTotalMs) && live.estimatedTotalMs >= 0
      ? live.estimatedTotalMs
      : this.descriptor.estimatedTotalMs;
    return {
      ...this.descriptor,
      status: live.status,
      capabilities,
      availableSlots,
      quotaRemainingGpuSeconds,
      ...(Number.isFinite(estimatedTotalMs) ? { estimatedTotalMs } : {}),
    };
  }

  async execute(task, { signal } = {}) {
    validateTask(task);
    if (task?.kind !== 'model' || task.dataClass !== 'cloud-allowed' || task.cloudConsent !== true
      || !Number.isFinite(task.estimatedGpuSeconds) || task.estimatedGpuSeconds <= 0) {
      throw new WorkerExecutionError('Task is not approved for cloud inference.', {
        code: 'policy-denied', retryable: false, safeMessage: 'Task is not approved for cloud inference.',
      });
    }
    if (signal?.aborted) throw cancelledError();

    const token = await this.#getToken();
    let jobId = null;
    const startedAt = this.#now();
    try {
      const submitted = await this.#request('v1/jobs', {
        method: 'POST',
        token,
        signal,
        idempotencyKey: task.idempotencyKey,
        body: {
          protocolVersion: 1,
          taskId: task.id,
          capability: task.capability,
          modelId: this.descriptor.modelId,
          deadlineAt: task.deadlineAt ?? null,
          payload: task.payload ?? {},
        },
      });
      if (typeof submitted.jobId !== 'string' || !submitted.jobId.trim()) {
        throw new WorkerExecutionError('Remote worker did not return a job id.', {
          code: 'invalid-submit-response', retryable: false, safeMessage: 'Remote worker returned an invalid job receipt.',
        });
      }
      jobId = submitted.jobId;

      while (true) {
        if (signal?.aborted) throw cancelledError();
        if (this.#now() - startedAt >= this.#maxWaitMs) {
          throw new WorkerExecutionError('Remote job exceeded the client wait limit.', {
            code: 'job-timeout', retryable: true, safeMessage: 'Remote job timed out.',
          });
        }
        if (parseDeadline(task.deadlineAt) <= this.#now()) {
          throw new WorkerExecutionError('Task deadline expired while waiting for remote output.', {
            code: 'deadline-expired', retryable: false, safeMessage: 'Task deadline expired.',
          });
        }

        await delay(this.#pollIntervalMs, signal);
        const current = await this.#request(`v1/jobs/${encodeURIComponent(jobId)}`, { token, signal });
        if (current.status === 'succeeded') return current.result;
        if (current.status === 'failed') {
          const message = safeStatusMessage();
          throw new WorkerExecutionError(message, {
            code: safeRemoteCode(current.code),
            retryable: current.retryable === true,
            safeMessage: message,
          });
        }
        if (current.status === 'cancelled') {
          throw new WorkerExecutionError('Remote job was cancelled.', {
            code: 'remote-job-cancelled', retryable: false, safeMessage: 'Remote job was cancelled.',
          });
        }
        if (current.status !== 'queued' && current.status !== 'running') {
          throw new WorkerExecutionError('Remote worker returned an unknown job state.', {
            code: 'invalid-job-state', retryable: false, safeMessage: 'Remote worker returned an invalid job state.',
          });
        }
      }
    } catch (error) {
      if (signal?.aborted && jobId) await this.#bestEffortCancel(jobId, token);
      throw error;
    }
  }
}
