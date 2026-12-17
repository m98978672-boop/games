function abortError() {
  const error = new Error('Local inference was cancelled.');
  error.name = 'AbortError';
  return error;
}

/** The honesty boundary used when a prompt carries no device-action extension. */
export const TEXT_ONLY_BOUNDARY = 'You can only produce text and cannot control the device; never claim to have run apps or system actions. If the task is to send or forward something, produce the final message and tell the user to use the in-app share button, which asks for their confirmation before opening the system share menu.';

/**
 * Thin, injectable wrapper around the MIT-licensed llama.rn binding. A model is
 * never downloaded here; the app only loads a file the user selected locally.
 */
export class LlamaRnRuntime {
  #loadModule;
  #context = null;
  #modelId = null;

  constructor({ loadModule = () => import('llama.rn'), contextLength = 2048, predictionLimit = 512 } = {}) {
    if (typeof loadModule !== 'function') throw new TypeError('loadModule must be a function');
    if (!Number.isInteger(contextLength) || contextLength < 256) throw new TypeError('contextLength must be at least 256');
    if (!Number.isInteger(predictionLimit) || predictionLimit < 1 || predictionLimit > 2048) {
      throw new TypeError('predictionLimit must be between 1 and 2048');
    }
    this.#loadModule = loadModule;
    this.contextLength = contextLength;
    this.predictionLimit = predictionLimit;
  }

  get loadedModelId() {
    return this.#modelId;
  }

  async loadModel(model) {
    if (!model || typeof model.modelPath !== 'string' || !model.modelPath.startsWith('file://')) {
      throw new TypeError('A local model file URI is required.');
    }
    await this.unload();
    const llama = await this.#loadModule();
    if (typeof llama?.initLlama !== 'function') throw new Error('llama.rn is unavailable in this native build.');

    const context = await llama.initLlama({
      model: model.modelPath,
      n_ctx: this.contextLength,
      n_batch: 256,
      n_gpu_layers: 0,
      use_mlock: false,
      verbose: false,
    });
    this.#context = context;
    this.#modelId = model.id;
    return {
      modelId: model.id,
      gpu: context.gpu === true,
      reasonNoGPU: typeof context.reasonNoGPU === 'string' ? context.reasonNoGPU : '',
    };
  }

  async execute(task, { signal } = {}) {
    if (!this.#context) throw new Error('No local model is loaded.');
    if (typeof task?.payload?.prompt !== 'string' || !task.payload.prompt.trim()) {
      throw new TypeError('Model task must contain a non-empty text prompt.');
    }
    if (signal?.aborted) throw abortError();

    const context = this.#context;
    const onAbort = () => {
      try {
        const stopping = context.stopCompletion?.();
        if (stopping && typeof stopping.catch === 'function') void stopping.catch(() => {});
      } catch {
        // Cancellation must never leak a native error into an aborted task.
      }
    };
    signal?.addEventListener('abort', onAbort, { once: true });
    try {
      const baseSystemPrompt = 'You are Phone Agent, a helpful assistant running locally on the user’s device. Actually complete the task in your reply: write the answer, text, message, plan, translation or summary the user asked for, in the user’s language. Always deliver the finished text deliverable instead of refusing.';
      const textOnlyBoundary = TEXT_ONLY_BOUNDARY;
      const systemExtension = typeof task.payload.systemExtension === 'string' ? task.payload.systemExtension.trim() : '';
      const result = await context.completion({
        messages: [
          {
            role: 'system',
            content: `${baseSystemPrompt} ${systemExtension || textOnlyBoundary}`,
          },
          { role: 'user', content: task.payload.prompt },
        ],
        n_predict: this.predictionLimit,
        temperature: 0.2,
      });
      if (signal?.aborted) throw abortError();
      if (typeof result?.text !== 'string') throw new Error('Local model returned no text result.');
      return { text: result.text };
    } finally {
      signal?.removeEventListener('abort', onAbort);
    }
  }

  async unload() {
    const context = this.#context;
    this.#context = null;
    this.#modelId = null;
    if (context && typeof context.release === 'function') await context.release();
  }
}
