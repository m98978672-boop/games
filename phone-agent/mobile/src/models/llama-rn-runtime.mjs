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

    // GPU layers make inference much faster on devices where llama.rn can use
    // the GPU; if the driver/toolchain refuses, fall back to CPU and say so.
    let context;
    const gpuAttempts = [{ n_gpu_layers: 99 }, { n_gpu_layers: 0 }];
    let lastError = null;
    for (const attempt of gpuAttempts) {
      try {
        context = await llama.initLlama({
          model: model.modelPath,
          n_ctx: this.contextLength,
          n_batch: 512,
          use_mlock: false,
          verbose: false,
          ...attempt,
        });
        break;
      } catch (error) {
        lastError = error;
        context = null;
      }
    }
    if (!context) throw lastError ?? new Error('The model could not be loaded on this device.');
    this.#context = context;
    this.#modelId = model.id;
    return {
      modelId: model.id,
      gpu: context.gpu === true,
      reasonNoGPU: typeof context.reasonNoGPU === 'string' ? context.reasonNoGPU : '',
    };
  }

  async execute(task, { signal, onToken } = {}) {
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
      const baseSystemPrompt = 'You are Phone Agent, a helpful assistant running locally on the user’s device. Actually complete the task in your reply: write the answer, text, message, plan, translation or summary the user asked for, in the user’s language. Always deliver the finished text deliverable instead of refusing. Keep answers short and direct.';
      const textOnlyBoundary = TEXT_ONLY_BOUNDARY;
      const systemExtension = typeof task.payload.systemExtension === 'string' ? task.payload.systemExtension.trim() : '';
      // Streaming keeps the UI responsive: tokens appear in the chat as the
      // local model generates them instead of after the whole answer.
      let accumulated = '';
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
        streaming: true,
        onToken: (chunk) => {
          const piece = typeof chunk === 'string'
            ? chunk
            : Array.isArray(chunk)
              ? chunk.join('')
              : typeof chunk?.text === 'string'
                ? chunk.text
                : '';
          if (!piece) return;
          accumulated += piece;
          if (typeof onToken === 'function') {
            try {
              onToken(piece);
            } catch {
              // UI listeners must never break generation.
            }
          }
        },
      });
      if (signal?.aborted) throw abortError();
      const text = typeof result?.text === 'string' && result.text.trim() ? result.text : accumulated;
      if (typeof text !== 'string' || !text.trim()) throw new Error('Local model returned no text result.');
      return { text };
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
