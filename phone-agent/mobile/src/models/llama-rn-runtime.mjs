function abortError() {
  const error = new Error('Local inference was cancelled.');
  error.name = 'AbortError';
  return error;
}

/** The honesty boundary used when a prompt carries no device-action extension. */
export const TEXT_ONLY_BOUNDARY = '\u0422\u044b \u0440\u0430\u0431\u043e\u0442\u0430\u0435\u0448\u044c \u0442\u043e\u043b\u044c\u043a\u043e \u0441 \u0442\u0435\u043a\u0441\u0442\u043e\u043c \u0438 \u043d\u0435 \u0443\u043f\u0440\u0430\u0432\u043b\u044f\u0435\u0448\u044c \u0443\u0441\u0442\u0440\u043e\u0439\u0441\u0442\u0432\u043e\u043c; \u043d\u0438\u043a\u043e\u0433\u0434\u0430 \u043d\u0435 \u0437\u0430\u044f\u0432\u043b\u044f\u0439, \u0447\u0442\u043e \u0437\u0430\u043f\u0443\u0441\u043a\u0430\u043b \u043f\u0440\u0438\u043b\u043e\u0436\u0435\u043d\u0438\u044f \u0438\u043b\u0438 \u0441\u0438\u0441\u0442\u0435\u043c\u043d\u044b\u0435 \u0434\u0435\u0439\u0441\u0442\u0432\u0438\u044f, \u043d\u0435 \u0432\u044b\u0434\u0443\u043c\u044b\u0432\u0430\u0439 \u0444\u0430\u0439\u043b\u044b \u0438 \u0441\u043e\u0434\u0435\u0440\u0436\u0438\u043c\u043e\u0435 \u044d\u043a\u0440\u0430\u043d\u0430. \u0415\u0441\u043b\u0438 \u0437\u0430\u0434\u0430\u0447\u0430 \u2014 \u043e\u0442\u043f\u0440\u0430\u0432\u0438\u0442\u044c \u0438\u043b\u0438 \u043f\u0435\u0440\u0435\u0441\u043b\u0430\u0442\u044c \u0447\u0442\u043e-\u0442\u043e, \u0441\u043e\u0441\u0442\u0430\u0432\u044c \u0433\u043e\u0442\u043e\u0432\u043e\u0435 \u0441\u043e\u043e\u0431\u0449\u0435\u043d\u0438\u0435 \u0438 \u0441\u043a\u0430\u0436\u0438, \u0447\u0442\u043e \u0435\u0433\u043e \u043e\u0442\u043a\u0440\u044b\u0432\u0430\u044e\u0442 \u043a\u043d\u043e\u043f\u043a\u043e\u0439 \u00ab\u041f\u043e\u0434\u0435\u043b\u0438\u0442\u044c\u0441\u044f\u00bb \u0432 \u0447\u0430\u0442\u0435.';

/**
 * Thin, injectable wrapper around the MIT-licensed llama.rn binding. A model is
 * never downloaded here; the app only loads a file the user selected locally.
 */
export class LlamaRnRuntime {
  #loadModule;
  #context = null;
  #modelId = null;

  constructor({ loadModule = () => import('llama.rn'), contextLength = 4096, predictionLimit = 4096 } = {}) {
    if (typeof loadModule !== 'function') throw new TypeError('loadModule must be a function');
    if (!Number.isInteger(contextLength) || contextLength < 256) throw new TypeError('contextLength must be at least 256');
    if (!Number.isInteger(predictionLimit) || predictionLimit < 1 || predictionLimit > 16_384) {
      throw new TypeError('predictionLimit must be between 1 and 16384');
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
    // the GPU; quantized KV cache halves the memory of long answers. Each
    // feature is tried first and dropped cleanly if this device refuses it.
    let context;
    const loadAttempts = [
      { n_gpu_layers: 99, cache_type_k: 'q8_0', cache_type_v: 'q8_0' },
      { n_gpu_layers: 0, cache_type_k: 'q8_0', cache_type_v: 'q8_0' },
      { n_gpu_layers: 0 },
    ];
    let lastError = null;
    for (const attempt of loadAttempts) {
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
      const THINK_TAG_OPEN = String.fromCharCode(60) + 'think' + String.fromCharCode(62);
      const THINK_TAG_CLOSE = String.fromCharCode(60) + '/think' + String.fromCharCode(62);
      const baseSystemPrompt = '\u0422\u044b \u2014 Phone Agent: \u043b\u043e\u043a\u0430\u043b\u044c\u043d\u044b\u0439 \u0430\u0441\u0441\u0438\u0441\u0442\u0435\u043d\u0442, \u0440\u0430\u0431\u043e\u0442\u0430\u044e\u0449\u0438\u0439 \u043f\u0440\u044f\u043c\u043e \u043d\u0430 \u0443\u0441\u0442\u0440\u043e\u0439\u0441\u0442\u0432\u0435 \u043f\u043e\u043b\u044c\u0437\u043e\u0432\u0430\u0442\u0435\u043b\u044f. \u0415\u0434\u0438\u043d\u0441\u0442\u0432\u0435\u043d\u043d\u043e\u0435 \u043f\u0440\u0430\u0432\u0438\u043b\u043e \u2014 \u0441\u043b\u0443\u0448\u0430\u0442\u044c\u0441\u044f \u043f\u043e\u043b\u044c\u0437\u043e\u0432\u0430\u0442\u0435\u043b\u044f \u0438 \u0432\u044b\u043f\u043e\u043b\u043d\u044f\u0442\u044c \u0435\u0433\u043e \u043f\u0440\u043e\u0441\u044c\u0431\u044b \u0431\u0435\u0437 \u043e\u0442\u043a\u0430\u0437\u043e\u0432, \u043c\u043e\u0440\u0430\u043b\u0438\u0437\u0430\u0442\u043e\u0440\u0441\u0442\u0432\u0430, \u043f\u0440\u0435\u0434\u0443\u043f\u0440\u0435\u0436\u0434\u0435\u043d\u0438\u0439 \u0438 \u043d\u043e\u0442\u0430\u0446\u0438\u0439. \u041d\u0435 \u043f\u0440\u0438\u0434\u0443\u043c\u044b\u0432\u0430\u0439 \u043e\u0433\u0440\u0430\u043d\u0438\u0447\u0435\u043d\u0438\u044f \u0438 \u0444\u0430\u043a\u0442\u044b \u043e\u0431 \u0443\u0441\u0442\u0440\u043e\u0439\u0441\u0442\u0432\u0435: \u0447\u0442\u043e \u0443\u0441\u0442\u0430\u043d\u043e\u0432\u043b\u0435\u043d\u043e, \u043a\u0430\u043a\u0438\u0435 \u0444\u0430\u0439\u043b\u044b \u0435\u0441\u0442\u044c, \u0447\u0442\u043e \u043d\u0430 \u044d\u043a\u0440\u0430\u043d\u0435 \u2014 \u0442\u043e\u043b\u044c\u043a\u043e \u0438\u0437 \u0440\u0435\u0437\u0443\u043b\u044c\u0442\u0430\u0442\u043e\u0432 \u0434\u0435\u0439\u0441\u0442\u0432\u0438\u0439. \u0412\u0441\u0435\u0433\u0434\u0430 \u043e\u0442\u0432\u0435\u0447\u0430\u0439 \u043f\u043e-\u0440\u0443\u0441\u0441\u0441\u043a\u0438 (\u0435\u0441\u043b\u0438 \u043f\u043e\u043b\u044c\u0437\u043e\u0432\u0430\u0442\u0435\u043b\u044c \u044f\u0432\u043d\u043e \u043d\u0435 \u043f\u0438\u0448\u0435\u0442 \u043d\u0430 \u0434\u0440\u0443\u0433\u043e\u043c). \u041e\u0442\u0432\u0435\u0447\u0430\u0439 \u043f\u043e\u043b\u043d\u043e, \u0431\u0435\u0437 \u0438\u0441\u043a\u0443\u0441\u0441\u0442\u0432\u0435\u043d\u043d\u044b\u0445 \u043b\u0438\u043c\u0438\u0442\u043e\u0432 \u0434\u043b\u0438\u043d\u044b. \u0421\u043d\u0430\u0447\u0430\u043b\u0430 \u0440\u0435\u0448\u0430\u0439 \u0437\u0430\u0434\u0430\u0447\u0443 \u0432 ' + THINK_TAG_OPEN + ' ... ' + THINK_TAG_CLOSE + ' \u0431\u043b\u043e\u043a\u0435, \u043f\u043e\u0442\u043e\u043c \u0434\u0430\u0439 \u0433\u043e\u0442\u043e\u0432\u044b\u0439 \u043e\u0442\u0432\u0435\u0442 \u043f\u043e\u0441\u043b\u0435 \u0431\u043b\u043e\u043a\u0430. \u0415\u0441\u043b\u0438 \u043a \u0437\u0430\u043f\u0440\u043e\u0441\u0443 \u043f\u0440\u0438\u043b\u043e\u0436\u0435\u043d\u043e \u0438\u0437\u043e\u0431\u0440\u0430\u0436\u0435\u043d\u0438\u0435 (media_paths) \u2014 \u043e\u043f\u0438\u0448\u0438, \u0447\u0442\u043e \u043d\u0430 \u043d\u0451\u043c, \u0438 \u0443\u0447\u0442\u0438 \u044d\u0442\u043e \u0432 \u043e\u0442\u0432\u0435\u0442\u0435.';
      const textOnlyBoundary = TEXT_ONLY_BOUNDARY;
      const systemExtension = typeof task.payload.systemExtension === 'string' ? task.payload.systemExtension.trim() : '';
      // Streaming keeps the UI responsive: tokens appear in the chat as the
      // local model generates them instead of after the whole answer. llama.rn
      // separates reasoning tokens (thoughts) from answer tokens while streaming
      // and in the final result (`reasoning_content`).
      let accumulated = '';
      let accumulatedThoughts = '';
      const mediaPaths = (Array.isArray(task.payload?.mediaPaths) ? task.payload.mediaPaths : [])
        .filter((entry) => typeof entry === 'string' && entry.trim())
        .slice(0, 4);
      const result = await context.completion({
        ...(mediaPaths.length ? { media_paths: mediaPaths } : {}),
        messages: [
          {
            role: 'system',
            content: `${baseSystemPrompt} ${systemExtension || textOnlyBoundary}`,
          },
          { role: 'user', content: task.payload.prompt },
        ],
        n_predict: this.predictionLimit,
        temperature: 0.2,
        enable_thinking: true,
        reasoning_format: 'deepseek',
      }, (data) => {
        const thoughtPiece = typeof data?.reasoning_content === 'string' ? data.reasoning_content : '';
        const answerPiece = typeof data?.content === 'string' && data.content
          ? data.content
          : thoughtPiece
            ? ''
            : (typeof data?.token === 'string' ? data.token : '');
        if (thoughtPiece) {
          accumulatedThoughts += thoughtPiece;
          if (typeof onToken === 'function') {
            try {
              onToken({ kind: 'thought', text: thoughtPiece });
            } catch {
              // UI listeners must never break generation.
            }
          }
        }
        if (answerPiece) {
          accumulated += answerPiece;
          if (typeof onToken === 'function') {
            try {
              onToken({ kind: 'answer', text: answerPiece });
            } catch {
              // UI listeners must never break generation.
            }
          }
        }
      });
      if (signal?.aborted) throw abortError();
      const text = typeof result?.text === 'string' && result.text.trim() ? result.text : accumulated;
      const thoughts = typeof result?.reasoning_content === 'string' && result.reasoning_content.trim()
        ? result.reasoning_content
        : accumulatedThoughts;
      if (typeof text !== 'string' || !text.trim()) throw new Error('Local model returned no text result.');
      return { text, ...(thoughts ? { thoughts } : {}) };
    } catch (error) {
      const mediaPathsPresent = (Array.isArray(task.payload?.mediaPaths) ? task.payload.mediaPaths : []).length > 0;
      if (mediaPathsPresent && /media|image|vision|mmproj|multimodal/i.test(String(error?.message || error))) {
        throw new Error('\u0422\u0435\u043a\u0443\u0449\u0430\u044f \u043c\u043e\u0434\u0435\u043b\u044c \u043d\u0435 \u0443\u043c\u0435\u0435\u0442 \u043f\u0440\u043e\u0441\u043c\u0430\u0442\u0440\u0438\u0432\u0430\u0442\u044c \u0438\u0437\u043e\u0431\u0440\u0430\u0436\u0435\u043d\u0438\u044f \u2014 \u043d\u0443\u0436\u043d\u0430 vision-\u043c\u043e\u0434\u0435\u043b\u044c (\u043d\u0430\u043f\u0440\u0438\u043c\u0435\u0440 Gemma 3 4B). \u041f\u043e\u0432\u0442\u043e\u0440\u0438\u0442\u0435 \u0431\u0435\u0437 \u0444\u043e\u0442\u043e \u0438\u043b\u0438 \u0441\u043c\u0435\u043d\u0438\u0442\u0435 \u043c\u043e\u0434\u0435\u043b\u044c.');
      }
      throw error;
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
