import { TaskCoordinator } from '../../../core/coordinator.mjs';
import { JsonTaskStore } from '../../../core/task-store.mjs';
import { createLocalModelWorker, validateLocalModelRegistration } from '../models/local-model-worker.mjs';
import { createShareActionWorker } from '../device/share-action.mjs';

const MODEL_CONFIG_KEY = 'phone-agent.local-model.v1';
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

export class MobileAgent {
  #storage;
  #store;
  #coordinator;
  #shareWorker;
  #modelRuntime;
  #idFactory;
  #configuredModel = null;
  #localModelWorker = null;

  constructor({ storage, shareApi, localModelRuntime, idFactory = defaultIdFactory } = {}) {
    if (!storage || typeof storage.getItem !== 'function' || typeof storage.setItem !== 'function') {
      throw new TypeError('storage must implement getItem() and setItem()');
    }
    if (!localModelRuntime || typeof localModelRuntime.execute !== 'function' || typeof localModelRuntime.loadModel !== 'function') {
      throw new TypeError('localModelRuntime must implement loadModel() and execute()');
    }
    if (typeof idFactory !== 'function') throw new TypeError('idFactory must be a function');

    this.#storage = storage;
    this.#store = new JsonTaskStore(storage);
    this.#shareWorker = createShareActionWorker({ shareApi });
    this.#modelRuntime = localModelRuntime;
    this.#idFactory = idFactory;
    this.#coordinator = new TaskCoordinator({
      store: this.#store,
      workers: () => [
        this.#shareWorker.descriptor,
        ...(this.#localModelWorker ? [this.#localModelWorker.descriptor] : []),
      ],
      executors: new Map([
        [this.#shareWorker.descriptor.id, this.#shareWorker.executor],
        ['local-model', { execute: (task, context) => this.#modelRuntime.execute(task, context) }],
      ]),
    });
  }

  async initialize() {
    const tasks = await this.#store.list();
    for (const task of tasks) {
      if (task.state !== 'running') continue;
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
    }
    this.#configuredModel = parseModelConfig(await this.#storage.getItem(MODEL_CONFIG_KEY));
    return { tasks: await this.#store.list(), configuredModel: this.#configuredModel };
  }

  async listTasks() {
    return this.#store.list();
  }

  getConfiguredModel() {
    return this.#configuredModel ? { ...this.#configuredModel } : null;
  }

  getLoadedModelId() {
    return this.#localModelWorker?.descriptor.modelId ?? null;
  }

  async loadConfiguredModel() {
    if (!this.#configuredModel) throw new Error('No verified local model has been configured.');
    return this.loadLocalModel(this.#configuredModel);
  }

  async loadLocalModel(model) {
    const verifiedModel = validateLocalModelRegistration(model);
    if (typeof this.#modelRuntime.loadModel !== 'function') throw new Error('Local inference runtime is unavailable.');

    if (this.#localModelWorker) await this.#modelRuntime.unload?.();
    this.#localModelWorker = null;
    await this.#modelRuntime.loadModel(verifiedModel);
    try {
      await this.#storage.setItem(MODEL_CONFIG_KEY, JSON.stringify(verifiedModel));
    } catch (error) {
      await this.#modelRuntime.unload?.();
      throw error;
    }

    this.#configuredModel = verifiedModel;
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

  async queueLocalPrompt(prompt) {
    if (typeof prompt !== 'string' || !prompt.trim()) throw new TypeError('prompt must not be empty');
    if (prompt.length > MAX_PROMPT_CHARS) throw new RangeError(`prompt must be at most ${MAX_PROMPT_CHARS} characters`);
    const id = this.#idFactory();
    await this.#coordinator.enqueue({
      id,
      kind: 'model',
      capability: 'text-reasoning',
      dataClass: 'local-only',
      idempotencyKey: `local-${id}`,
      payload: { prompt: prompt.trim() },
    });
    return this.#store.get(id);
  }

  async askLocal(prompt) {
    const queued = await this.queueLocalPrompt(prompt);
    await this.#coordinator.runBatch();
    return this.#store.get(queued.id);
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

  async resolveApproval(taskId, approved) {
    await this.#coordinator.resolveGate(taskId, approved);
    if (approved) await this.#coordinator.runBatch();
    return this.#store.get(taskId);
  }

  async cancelTask(taskId) {
    return this.#coordinator.cancel(taskId);
  }

  async runQueuedTasks() {
    return this.#coordinator.runBatch();
  }
}
