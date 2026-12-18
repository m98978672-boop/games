import { TaskCoordinator } from '../../../core/coordinator.mjs';
import { JsonTaskStore } from '../../../core/task-store.mjs';
import { createLocalModelWorker, validateLocalModelRegistration } from '../models/local-model-worker.mjs';
import { TEXT_ONLY_BOUNDARY } from '../models/llama-rn-runtime.mjs';
import { createShareActionWorker } from '../device/share-action.mjs';
import { createDeviceIntentActionWorker, describeDeviceAction, DEVICE_ACTIONS_SYSTEM_PROMPT, DEVICE_ACTION_RISK, validateDeviceActionSpec } from '../device/intent-actions.mjs';
import { createDiary } from './diary.mjs';
import {
  createOpenRouterWorker,
  OPENROUTER_BASE_URL,
  OPENROUTER_MODEL_ID,
  OPENROUTER_MODEL_NAME,
  validateOpenRouterApiBase,
  validateOpenRouterApiKey,
} from '../models/openrouter-worker.mjs';

const MODEL_CONFIG_KEY = 'phone-agent.local-model.v1';
const OPENROUTER_API_KEY_NAME = 'phone-agent.openrouter-api-key.v1';
const OPENROUTER_API_BASE_NAME = 'phone-agent.openrouter-api-base.v1';
const MAX_PROMPT_CHARS = 8_000;
const MAX_SHARE_CHARS = 12_000;

function defaultIdFactory() {
  return `task-${Date.now()}-${Math.random().toString(36).slice(2)}`;
}

function parseModelConfig(raw) {
  if (raw === null || raw === undefined) return null;
  let parsed;
  try {
    parsed = JSON.parse(raw);
  } catch {
    throw new Error('Saved local-model settings are invalid; refusing to replace them.');
  }
  return validateLocalModelRegistration(parsed);
}

function safeCloudTaskError(error) {
  const code = typeof error?.code === 'string' && /^[a-z0-9][a-z0-9._-]{0,79}$/i.test(error.code)
    ? error.code
    : 'cloud-request-failed';
  const message = typeof error?.safeMessage === 'string'
    ? error.safeMessage.slice(0, 200)
    : 'The cloud route could not be verified. No prompt was sent.';
  return { code, message, retryable: false };
}

function secureStoreOptions(secureStore) {
  return { keychainAccessible: secureStore?.WHEN_UNLOCKED ?? 'WHEN_UNLOCKED' };
}

export class MobileAgent {
  #storage;
  #store;
  #coordinator;
  #shareWorker;
  #deviceIntentWorker = null;
  #modelRuntime;
  #secureStore;
  #cloudWorker;
  #cloudWorkerFactory;
  #cloudConfigured = false;
  #idFactory;
  #configuredModel = null;
  #localModelWorker = null;
  #localTokenListeners = new Set();
  #diary;

  constructor({
    storage,
    shareApi,
    localModelRuntime,
    secureStore,
    cloudWorkerFactory = createOpenRouterWorker,
    idFactory = defaultIdFactory,
    intentLauncher,
    linking,
    deviceTools,
    fileSystem,
    appSource,
    screenTools,
    downloadTools,
    clipboard,
  } = {}) {
    if (!storage || typeof storage.getItem !== 'function' || typeof storage.setItem !== 'function') {
      throw new TypeError('storage must implement getItem() and setItem()');
    }
    if (!localModelRuntime || typeof localModelRuntime.execute !== 'function' || typeof localModelRuntime.loadModel !== 'function') {
      throw new TypeError('localModelRuntime must implement loadModel() and execute()');
    }
    if (typeof idFactory !== 'function') throw new TypeError('idFactory must be a function');
    if (typeof cloudWorkerFactory !== 'function') throw new TypeError('cloudWorkerFactory must be a function');
    if (secureStore !== undefined && (!secureStore
      || typeof secureStore.getItemAsync !== 'function'
      || typeof secureStore.setItemAsync !== 'function'
      || typeof secureStore.deleteItemAsync !== 'function')) {
      throw new TypeError('secureStore must implement getItemAsync(), setItemAsync() and deleteItemAsync()');
    }

    this.#storage = storage;
    this.#store = new JsonTaskStore(storage);
    this.#shareWorker = createShareActionWorker({ shareApi });
    this.#modelRuntime = localModelRuntime;
    this.#secureStore = secureStore ?? null;
    this.#cloudWorkerFactory = cloudWorkerFactory;
    this.#cloudWorker = cloudWorkerFactory({
      tokenProvider: async () => {
        if (!this.#secureStore) return null;
        return this.#secureStore.getItemAsync(OPENROUTER_API_KEY_NAME, secureStoreOptions(this.#secureStore));
      },
      apiBaseProvider: async () => {
        if (!this.#secureStore) return null;
        return this.#secureStore.getItemAsync(OPENROUTER_API_BASE_NAME, secureStoreOptions(this.#secureStore));
      },
    });
    if (typeof this.#cloudWorker?.describe !== 'function' || typeof this.#cloudWorker?.execute !== 'function'
      || typeof this.#cloudWorker?.descriptor?.id !== 'string') {
      throw new TypeError('cloudWorkerFactory must create a worker with describe() and execute()');
    }
    this.#idFactory = idFactory;
    this.#diary = createDiary({ storage });
    this.#deviceIntentWorker = (typeof intentLauncher?.startActivityAsync === 'function' || typeof linking?.openURL === 'function')
      ? createDeviceIntentActionWorker({ intentLauncher, linking, deviceTools, fileSystem, appSource, screenTools, diary: this.#diary, downloadTools, clipboard })
      : null;
    const executors = new Map([
      [this.#shareWorker.descriptor.id, this.#shareWorker.executor],
      ['local-model', {
        execute: (task, context) => this.#modelRuntime.execute(task, {
          ...context,
          onToken: (chunk) => {
            context?.onToken?.(chunk);
            this.#emitLocalToken(task.id, chunk);
          },
        }),
      }],
      [this.#cloudWorker.descriptor.id, this.#cloudWorker],
    ]);
    if (this.#deviceIntentWorker) {
      executors.set(this.#deviceIntentWorker.descriptor.id, this.#deviceIntentWorker.executor);
    }
    this.#coordinator = new TaskCoordinator({
      store: this.#store,
      workers: async () => {
        const workers = [
          this.#shareWorker.descriptor,
          ...(this.#deviceIntentWorker ? [this.#deviceIntentWorker.descriptor] : []),
          ...(this.#localModelWorker ? [this.#localModelWorker.descriptor] : []),
        ];
        if (this.#cloudConfigured) {
          const tasks = await this.#store.list();
          const needsCloud = tasks.some((task) => task.kind === 'model'
            && task.routePreference === 'cloud'
            && ['pending', 'queued'].includes(task.state));
          if (needsCloud) workers.push(await this.#cloudWorker.describe());
        }
        return workers;
      },
      executors,
    });
  }

  async initialize() {
    const tasks = await this.#store.list();
    for (const task of tasks) {
      if (task.state === 'running') {
        // Do not replay an operation that may have reached a native/system API
        // before the process was killed. The user can inspect it before retrying.
        await this.#store.updateIfState(task.id, ['running'], {
          state: 'blocked',
          lastReason: 'app-restarted-after-dispatch-review-before-retry',
          lastError: {
            code: 'interrupted-after-dispatch',
            message: 'The app closed while this task was running. Review it before starting another attempt.',
            retryable: false,
          },
        });
        continue;
      }

      if (task.kind === 'model' && task.routePreference === 'cloud' && task.cloudConsent === true
        && ['pending', 'queued'].includes(task.state)) {
        // A cloud approval never survives a process restart. It must be granted
        // again against the exact prompt currently shown to the user.
        await this.#store.updateIfState(task.id, ['pending', 'queued'], {
          state: 'awaiting-consent',
          cloudConsent: false,
          lastReason: 'cloud-consent-reset-after-restart',
        });
      }
    }
    this.#configuredModel = parseModelConfig(await this.#storage.getItem(MODEL_CONFIG_KEY));
    this.#cloudConfigured = await this.#readCloudConfigured();
    return {
      tasks: await this.#store.list(),
      configuredModel: this.#configuredModel,
      cloudConfigured: this.#cloudConfigured,
    };
  }

  async #readCloudConfigured() {
    if (!this.#secureStore) return false;
    try {
      const key = await this.#secureStore.getItemAsync(OPENROUTER_API_KEY_NAME, secureStoreOptions(this.#secureStore));
      return typeof key === 'string' && key.length >= 20;
    } catch {
      return false;
    }
  }

  async listTasks() {
    return this.#store.list();
  }

  async listDiaryEntries(options) {
    return this.#diary.list(options);
  }

  async deleteDiaryEntry(id) {
    return this.#diary.remove(id);
  }

  async clearDiary() {
    return this.#diary.clear();
  }

  getConfiguredModel() {
    return this.#configuredModel ? { ...this.#configuredModel } : null;
  }

  getLoadedModelId() {
    return this.#localModelWorker?.descriptor.modelId ?? null;
  }

  getCloudConnectionStatus() {
    return {
      configured: this.#cloudConfigured,
      provider: 'OpenRouter',
      modelId: OPENROUTER_MODEL_ID,
      modelName: OPENROUTER_MODEL_NAME,
    };
  }

  async connectCloudApiKey(apiKey, { apiBase } = {}) {
    if (!this.#secureStore) throw new Error('OS-protected credential storage is unavailable.');
    const normalizedKey = validateOpenRouterApiKey(apiKey);
    const normalizedBase = validateOpenRouterApiBase(apiBase ?? null);
    const temporaryWorker = this.#cloudWorkerFactory({
      tokenProvider: async () => normalizedKey,
      ...(normalizedBase ? { apiBase: normalizedBase } : {}),
    });
    if (typeof temporaryWorker?.describe !== 'function') throw new TypeError('Cloud worker must implement describe().');
    const status = await temporaryWorker.describe();
    try {
      await this.#secureStore.setItemAsync(
        OPENROUTER_API_KEY_NAME,
        normalizedKey,
        secureStoreOptions(this.#secureStore),
      );
      if (normalizedBase) {
        await this.#secureStore.setItemAsync(
          OPENROUTER_API_BASE_NAME,
          normalizedBase,
          secureStoreOptions(this.#secureStore),
        );
      } else {
        await this.#secureStore.deleteItemAsync(OPENROUTER_API_BASE_NAME, secureStoreOptions(this.#secureStore)).catch(() => {});
      }
    } catch {
      throw new Error('Could not save the OpenRouter key in OS-protected storage.');
    }
    this.#cloudConfigured = true;
    return {
      provider: 'OpenRouter',
      modelId: status.modelId,
      quotaRemainingRequests: status.quotaRemainingRequests,
      dailyRequestLimit: status.dailyRequestLimit,
      apiBase: normalizedBase ?? OPENROUTER_BASE_URL,
    };
  }

  async disconnectCloud() {
    const cloudTasks = await this.#store.list();
    for (const task of cloudTasks) {
      if (task.kind === 'model' && task.routePreference === 'cloud'
        && !['succeeded', 'failed', 'cancelled', 'expired', 'blocked'].includes(task.state)) {
        await this.#coordinator.cancel(task.id);
      }
    }
    if (!this.#secureStore) {
      this.#cloudConfigured = false;
      return;
    }
    try {
      await this.#secureStore.deleteItemAsync(OPENROUTER_API_KEY_NAME, secureStoreOptions(this.#secureStore));
      await this.#secureStore.deleteItemAsync(OPENROUTER_API_BASE_NAME, secureStoreOptions(this.#secureStore)).catch(() => {});
    } catch {
      throw new Error('Could not remove the OpenRouter key from OS-protected storage.');
    }
    this.#cloudConfigured = false;
  }

  async loadConfiguredModel() {
    if (!this.#configuredModel) throw new Error('No verified local model has been configured.');
    return this.loadLocalModel(this.#configuredModel);
  }

  /**
   * Subscribe to streamed local-model tokens. The listener receives
   * `{ taskId, text }` per chunk so the chat can render the answer while the
   * model is still generating it. Returns an unsubscribe function.
   */
  subscribeLocalTokens(listener) {
    if (typeof listener !== 'function') throw new TypeError('listener must be a function');
    this.#localTokenListeners.add(listener);
    return () => this.#localTokenListeners.delete(listener);
  }

  #emitLocalToken(taskId, chunk) {
    if (this.#localTokenListeners.size === 0) return;
    const payload = {
      taskId,
      kind: chunk?.kind === 'thought' ? 'thought' : 'answer',
      text: String(chunk?.text ?? chunk ?? ''),
    };
    for (const listener of [...this.#localTokenListeners]) {
      try {
        listener(payload);
      } catch {
        // A broken UI listener must never break generation.
      }
    }
  }

  async loadLocalModel(model) {
    const verifiedModel = validateLocalModelRegistration(model);
    if (typeof this.#modelRuntime.loadModel !== 'function') throw new Error('Local inference runtime is unavailable.');

    // Persist the verified registration first: even if loading the model into
    // memory fails or is interrupted, the downloaded file stays registered and
    // the user never has to download the same model twice.
    await this.#storage.setItem(MODEL_CONFIG_KEY, JSON.stringify(verifiedModel));
    this.#configuredModel = verifiedModel;

    if (this.#localModelWorker) await this.#modelRuntime.unload?.();
    this.#localModelWorker = null;
    await this.#modelRuntime.loadModel(verifiedModel);
    this.#localModelWorker = createLocalModelWorker({ model: verifiedModel, runtime: this.#modelRuntime });
    return { ...verifiedModel };
  }

  async unloadLocalModel() {
    await this.#modelRuntime.unload?.();
    this.#localModelWorker = null;
  }

  async forgetLocalModel() {
    await this.unloadLocalModel();
    await this.#storage.removeItem?.(MODEL_CONFIG_KEY);
    this.#configuredModel = null;
  }

  async queueLocalPrompt(prompt, { deviceActions = false, mediaPaths = [] } = {}) {
    if (typeof prompt !== 'string' || !prompt.trim()) throw new TypeError('prompt must not be empty');
    if (prompt.length > MAX_PROMPT_CHARS) throw new RangeError(`prompt must be at most ${MAX_PROMPT_CHARS} characters`);
    // The diary excerpt is prepended to the local system prompt so the model
    // remembers the user between conversations. It is local-only data: the
    // cloud route never receives this extension or the diary contents.
    const memoryBlock = await this.#diary.formatSystemBlock();
    const extension = deviceActions === true ? DEVICE_ACTIONS_SYSTEM_PROMPT : TEXT_ONLY_BOUNDARY;
    const systemExtension = [memoryBlock, extension].filter(Boolean).join('\n\n');
    const id = this.#idFactory();
    await this.#coordinator.enqueue({
      id,
      kind: 'model',
      capability: 'text-reasoning',
      dataClass: 'local-only',
      routePreference: 'local',
      idempotencyKey: `local-${id}`,
      payload: {
        prompt: prompt.trim(),
        // Local prompts may request allowlisted device actions as a fenced
        // block the app parses and runs automatically. The cloud route never
        // gets this capability. Without actions and without diary entries the
        // runtime falls back to the same honesty boundary.
        ...(deviceActions === true || memoryBlock ? { systemExtension } : {}),
        // Attached images (local file:// URIs) for vision-capable models.
        ...(Array.isArray(mediaPaths) && mediaPaths.length
          ? { mediaPaths: mediaPaths.filter((entry) => typeof entry === 'string' && entry.trim()).slice(0, 4) }
          : {}),
      },
    });
    return this.#store.get(id);
  }

  async askLocal(prompt) {
    const queued = await this.queueLocalPrompt(prompt);
    await this.#coordinator.runBatch();
    return this.#store.get(queued.id);
  }

  async queueCloudPrompt(prompt, { consentConfirmed = false } = {}) {
    if (typeof prompt !== 'string' || !prompt.trim()) throw new TypeError('prompt must not be empty');
    if (prompt.length > MAX_PROMPT_CHARS) throw new RangeError(`prompt must be at most ${MAX_PROMPT_CHARS} characters`);
    if (consentConfirmed !== true) {
      throw new Error('Cloud consent is required for each request. No prompt was sent.');
    }
    if (!this.#cloudConfigured) throw new Error('Connect OpenRouter before using the cloud route.');

    const id = this.#idFactory();
    await this.#coordinator.enqueue({
      id,
      kind: 'model',
      capability: 'text-reasoning',
      dataClass: 'cloud-allowed',
      routePreference: 'cloud',
      cloudConsent: false,
      idempotencyKey: `cloud-${id}`,
      payload: { prompt: prompt.trim() },
    });

    try {
      // First let the live scheduler verify the model catalog and account quota.
      // It must reach the consent gate before MobileAgent records this approval.
      await this.#coordinator.runBatch();
      const gated = await this.#store.get(id);
      if (gated?.state !== 'awaiting-consent') {
        const failure = new Error('The free cloud route is unavailable or its request quota is exhausted. No prompt was sent.');
        await this.#store.updateIfState(id, ['pending', 'queued'], {
          state: 'failed',
          lastReason: 'cloud-route-not-available-at-send-time',
          lastError: safeCloudTaskError(failure),
          finishedAt: new Date().toISOString(),
        });
        throw failure;
      }
      return await this.resolveApproval(id, true, { dispatch: false });
    } catch (error) {
      const current = await this.#store.get(id);
      if (current && ['pending', 'queued', 'awaiting-consent'].includes(current.state)) {
        await this.#store.updateIfState(id, [current.state], {
          state: 'failed',
          lastReason: 'cloud-route-verification-failed',
          lastError: safeCloudTaskError(error),
          finishedAt: new Date().toISOString(),
        });
      }
      throw error;
    }
  }

  async prepareShare(message) {
    if (typeof message !== 'string' || !message.trim()) throw new TypeError('message must not be empty');
    if (message.length > MAX_SHARE_CHARS) throw new RangeError(`message must be at most ${MAX_SHARE_CHARS} characters`);
    const id = this.#idFactory();
    await this.#coordinator.enqueue({
      id,
      kind: 'native-action',
      capability: 'native-action.share',
      actionId: 'share.text',
      risk: 'sensitive',
      dataClass: 'local-only',
      payload: { message: message.trim() },
    });
    await this.#coordinator.runBatch();
    return this.#store.get(id);
  }

  /**
   * Queue one allowlisted device action requested by the model. The task
   * always passes through an explicit user confirmation before it can run.
   */
  async prepareDeviceAction(spec) {
    if (!this.#deviceIntentWorker) {
      throw new Error('Device action support is unavailable in this build.');
    }
    const { action, params } = validateDeviceActionSpec(spec);
    const id = this.#idFactory();
    await this.#coordinator.enqueue({
      id,
      kind: 'native-action',
      capability: 'native-action.intent',
      actionId: action,
      risk: DEVICE_ACTION_RISK[action] ?? 'sensitive',
      dataClass: 'local-only',
      idempotencyKey: `device-action-${id}`,
      payload: { ...params },
      summary: describeDeviceAction({ action, params }),
    });
    await this.#coordinator.runBatch();
    return this.#store.get(id);
  }

  async resolveApproval(taskId, approved, { dispatch = true } = {}) {
    await this.#coordinator.resolveGate(taskId, approved);
    if (approved && dispatch) await this.#coordinator.runBatch();
    return this.#store.get(taskId);
  }

  async cancelTask(taskId) {
    return this.#coordinator.cancel(taskId);
  }

  async runQueuedTasks() {
    return this.#coordinator.runBatch();
  }
}
