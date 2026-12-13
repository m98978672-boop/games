import { MAX_LOCAL_MODEL_BYTES } from '../../../core/scheduler.mjs';

function safeFileName(name) {
  const cleaned = name.replace(/[^a-zA-Z0-9._-]/g, '_').replace(/^\.+/, '').slice(-120);
  if (!cleaned || !cleaned.toLowerCase().endsWith('.gguf')) throw new TypeError('Choose a GGUF model file.');
  return cleaned;
}

export async function inspectPickedModel({ picker, fileSystem } = {}) {
  if (typeof picker?.getDocumentAsync !== 'function') throw new TypeError('A document picker is required');
  if (typeof fileSystem?.getInfoAsync !== 'function') throw new TypeError('FileSystem.getInfoAsync is required');
  const result = await picker.getDocumentAsync({ type: '*/*', copyToCacheDirectory: false, multiple: false });
  if (result?.canceled === true) return null;
  const asset = result?.assets?.[0];
  if (!asset || typeof asset.uri !== 'string' || typeof asset.name !== 'string') {
    throw new TypeError('The selected document did not provide a readable file.');
  }
  const fileName = safeFileName(asset.name);
  const info = await fileSystem.getInfoAsync(asset.uri);
  const bytes = info?.size;
  if (info?.exists !== true || !Number.isFinite(bytes) || bytes <= 0) {
    throw new Error('The selected model file size could not be verified.');
  }
  if (bytes >= MAX_LOCAL_MODEL_BYTES) {
    throw new RangeError('Files at or above 40 decimal GB are not accepted. No model was installed.');
  }
  return { asset, fileName, bytes };
}

export async function copyPickedModelToAppStorage({ selected, fileSystem, now = Date.now, suffix = () => Math.random().toString(36).slice(2, 8) } = {}) {
  if (typeof selected?.asset?.uri !== 'string' || !selected.asset.uri || !Number.isFinite(selected.bytes) || selected.bytes <= 0) {
    throw new TypeError('A previously inspected GGUF file is required.');
  }
  const fileName = safeFileName(selected.fileName);
  if (selected.bytes >= MAX_LOCAL_MODEL_BYTES) throw new RangeError('Files at or above 40 decimal GB are not accepted.');
  if (typeof fileSystem?.documentDirectory !== 'string' || typeof fileSystem.copyAsync !== 'function') {
    throw new TypeError('Persistent app storage and copyAsync are required.');
  }

  const directory = `${fileSystem.documentDirectory.replace(/\/+$/, '')}/PhoneAgentModels/`;
  const directoryInfo = await fileSystem.getInfoAsync(directory);
  if (!directoryInfo?.exists) await fileSystem.makeDirectoryAsync(directory, { intermediates: true });
  const destination = `${directory}${now()}-${suffix()}-${fileName}`;
  try {
    await fileSystem.copyAsync({ from: selected.asset.uri, to: destination });
  } catch (error) {
    try { await fileSystem.deleteAsync?.(destination, { idempotent: true }); } catch { /* best effort cleanup */ }
    throw error;
  }
  const copiedInfo = await fileSystem.getInfoAsync(destination);
  if (!copiedInfo?.exists || !Number.isFinite(copiedInfo.size) || copiedInfo.size !== selected.bytes) {
    try { await fileSystem.deleteAsync?.(destination, { idempotent: true }); } catch { /* best effort cleanup */ }
    throw new Error('The imported model file did not pass its post-copy size check.');
  }
  return {
    modelPath: destination,
    modelBytes: copiedInfo.size,
    fileName,
  };
}

// Kept as a compatibility alias for callers that used the previous helper name.
export const copyPickedModelToAppCache = copyPickedModelToAppStorage;
export const LOCAL_MODEL_FILE_LIMIT_BYTES = MAX_LOCAL_MODEL_BYTES;
