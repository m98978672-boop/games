import { MAX_LOCAL_MODEL_BYTES } from '../../../core/scheduler.mjs';
import { RECOMMENDED_LOCAL_MODEL } from './curated-model.mjs';

export const APPROVED_OPEN_MODEL_LICENSES = Object.freeze([
  'Apache-2.0',
  'MIT',
  'BSD-2-Clause',
  'BSD-3-Clause',
  'ISC',
  'MPL-2.0',
  'CC0-1.0',
  'CC-BY-4.0',
  'CC-BY-SA-4.0',
]);

export function validateLocalModelRegistration(model) {
  if (!model || typeof model !== 'object' || Array.isArray(model)) throw new TypeError('model metadata is required');
  if (typeof model.id !== 'string' || !model.id.trim()) throw new TypeError('model.id is required');
  if (typeof model.modelPath !== 'string' || !model.modelPath.startsWith('file://')) {
    throw new TypeError('modelPath must be a local file URI');
  }
  if (!Number.isFinite(model.modelBytes) || model.modelBytes <= 0 || model.modelBytes >= MAX_LOCAL_MODEL_BYTES) {
    throw new RangeError('Local model files must be measured and smaller than 40 decimal GB.');
  }
  if (!APPROVED_OPEN_MODEL_LICENSES.includes(model.license)) {
    throw new TypeError('The selected license is not in the reviewed open-license allowlist.');
  }
  if (typeof model.sourceUrl !== 'string' || !model.sourceUrl.trim()) throw new TypeError('model.sourceUrl is required');
  let source;
  try {
    source = new URL(model.sourceUrl);
  } catch {
    throw new TypeError('model.sourceUrl must be a valid HTTPS URL');
  }
  if (source.protocol !== 'https:' || source.username || source.password) {
    throw new TypeError('model.sourceUrl must use HTTPS and must not contain credentials');
  }
  const appVerified = model.licenseVerifiedByApp === RECOMMENDED_LOCAL_MODEL.verificationId
    && model.id === RECOMMENDED_LOCAL_MODEL.id
    && model.modelBytes === RECOMMENDED_LOCAL_MODEL.fileBytes
    && model.license === RECOMMENDED_LOCAL_MODEL.license
    && model.sourceUrl === RECOMMENDED_LOCAL_MODEL.sourceUrl
    && model.licenseUrl === RECOMMENDED_LOCAL_MODEL.licenseUrl
    && model.sha256 === RECOMMENDED_LOCAL_MODEL.sha256;
  if (model.licenseVerifiedByUser !== true && !appVerified) {
    throw new TypeError('The model and quantized file license must be verified by the app catalog or explicitly by the user.');
  }
  return {
    id: model.id.trim(),
    modelPath: model.modelPath,
    modelBytes: model.modelBytes,
    license: model.license,
    sourceUrl: source.href,
    ...(appVerified
      ? {
          licenseUrl: RECOMMENDED_LOCAL_MODEL.licenseUrl,
          sha256: RECOMMENDED_LOCAL_MODEL.sha256,
          licenseVerifiedByApp: RECOMMENDED_LOCAL_MODEL.verificationId,
        }
      : { licenseVerifiedByUser: true }),
  };
}

export function createLocalModelWorker({ model, runtime, estimatedTotalMs = 20_000, onToken } = {}) {
  const verifiedModel = validateLocalModelRegistration(model);
  if (!runtime || typeof runtime.execute !== 'function') throw new TypeError('runtime.execute(task, context) is required');
  if (!Number.isFinite(estimatedTotalMs) || estimatedTotalMs < 0) throw new TypeError('estimatedTotalMs must be non-negative');
  if (typeof onToken !== 'undefined' && typeof onToken !== 'function') throw new TypeError('onToken must be a function');

  return {
    descriptor: {
      id: 'local-model',
      type: 'device',
      status: 'online',
      capabilities: ['text-reasoning'],
      availableSlots: 1,
      openWeightsVerified: true,
      openWeightsLicense: verifiedModel.license,
      modelBytes: verifiedModel.modelBytes,
      modelId: verifiedModel.id,
      estimatedTotalMs,
    },
    executor: {
      execute(task, context) {
        if (task.kind !== 'model' || task.capability !== 'text-reasoning') {
          throw new TypeError('The local model worker only accepts text-reasoning model tasks.');
        }
        // Streamed token chunks go to the UI listener so the chat can show the
        // answer while the local model is still generating it.
        return runtime.execute(task, {
          ...context,
          onToken: (chunk) => {
            context?.onToken?.(chunk);
            onToken?.(task.id, chunk);
          },
        });
      },
    },
    model: verifiedModel,
  };
}
