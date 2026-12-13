import { sha256 } from '@noble/hashes/sha256';

export const RECOMMENDED_LOCAL_MODEL = Object.freeze({
  id: 'qwen2.5-0.5b-instruct-q4_k_m',
  name: 'Qwen2.5 0.5B Instruct · Q4_K_M',
  fileName: 'Qwen2.5-0.5B-Instruct-Q4_K_M.gguf',
  fileBytes: 397_808_192,
  sha256: '6eb923e7d26e9cea28811e1a8e852009b21242fb157b26149d3b188f3a8c8653',
  license: 'Apache-2.0',
  sourceUrl: 'https://huggingface.co/bartowski/Qwen2.5-0.5B-Instruct-GGUF',
  licenseUrl: 'https://huggingface.co/Qwen/Qwen2.5-0.5B-Instruct/blob/main/LICENSE',
  downloadUrl: 'https://huggingface.co/bartowski/Qwen2.5-0.5B-Instruct-GGUF/resolve/21ef23001f314d0895bd8439b08157c2d4cd9bb7/Qwen2.5-0.5B-Instruct-Q4_K_M.gguf',
  verificationId: 'phone-agent-curated-qwen25-05b-q4km-v1',
});

const BASE64_ALPHABET = 'ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz0123456789+/';
const BASE64_LOOKUP = new Int16Array(128).fill(-1);
for (let index = 0; index < BASE64_ALPHABET.length; index++) {
  BASE64_LOOKUP[BASE64_ALPHABET.charCodeAt(index)] = index;
}

function decodeBase64(value) {
  if (typeof value !== 'string' || value.length % 4 !== 0) {
    throw new Error('The model file could not be read for integrity verification.');
  }
  const padding = value.endsWith('==') ? 2 : value.endsWith('=') ? 1 : 0;
  const bytes = new Uint8Array((value.length / 4) * 3 - padding);
  let output = 0;

  for (let offset = 0; offset < value.length; offset += 4) {
    const codeA = value.charCodeAt(offset);
    const codeB = value.charCodeAt(offset + 1);
    const codeC = value.charCodeAt(offset + 2);
    const codeD = value.charCodeAt(offset + 3);
    const a = codeA < 128 ? BASE64_LOOKUP[codeA] : -1;
    const b = codeB < 128 ? BASE64_LOOKUP[codeB] : -1;
    const c = codeC === 61 ? 0 : codeC < 128 ? BASE64_LOOKUP[codeC] : -1;
    const d = codeD === 61 ? 0 : codeD < 128 ? BASE64_LOOKUP[codeD] : -1;
    const finalQuartet = offset + 4 === value.length;

    if (a < 0 || b < 0 || c < 0 || d < 0
      || (!finalQuartet && (codeC === 61 || codeD === 61))
      || (codeC === 61 && codeD !== 61)) {
      throw new Error('The model file could not be read for integrity verification.');
    }

    const word = (a << 18) | (b << 12) | (c << 6) | d;
    if (output < bytes.length) bytes[output++] = (word >>> 16) & 255;
    if (output < bytes.length) bytes[output++] = (word >>> 8) & 255;
    if (output < bytes.length) bytes[output++] = word & 255;
  }
  return bytes;
}

function toHex(bytes) {
  return Array.from(bytes, (byte) => byte.toString(16).padStart(2, '0')).join('');
}

function ensureRecommendedModelShape(model) {
  if (!model || typeof model !== 'object'
    || typeof model.fileName !== 'string' || !model.fileName.toLowerCase().endsWith('.gguf')
    || !Number.isSafeInteger(model.fileBytes) || model.fileBytes <= 0
    || typeof model.sha256 !== 'string' || !/^[a-f0-9]{64}$/i.test(model.sha256)) {
    throw new TypeError('A verified GGUF model manifest is required.');
  }
  let source;
  let download;
  try {
    source = new URL(model.sourceUrl);
    download = new URL(model.downloadUrl);
  } catch {
    throw new TypeError('The model manifest must contain HTTPS source URLs.');
  }
  if (source.protocol !== 'https:' || download.protocol !== 'https:'
    || source.username || source.password || download.username || download.password
    || source.hostname !== 'huggingface.co' || download.hostname !== 'huggingface.co') {
    throw new TypeError('The model manifest must use trusted HTTPS sources.');
  }
  return model;
}

export function createRecommendedModelRegistration(modelPath, model = RECOMMENDED_LOCAL_MODEL) {
  ensureRecommendedModelShape(model);
  if (typeof modelPath !== 'string' || !modelPath.startsWith('file://')) {
    throw new TypeError('A local file URI is required for the recommended model.');
  }
  return {
    id: model.id,
    modelPath,
    modelBytes: model.fileBytes,
    license: model.license,
    sourceUrl: model.sourceUrl,
    licenseUrl: model.licenseUrl,
    sha256: model.sha256.toLowerCase(),
    licenseVerifiedByApp: model.verificationId,
  };
}

/**
 * Hash a file a bounded chunk at a time. This avoids loading a ~398 MB model
 * into the JavaScript heap while the app is installing it on a phone.
 */
export async function sha256File({
  fileSystem,
  fileUri,
  expectedBytes,
  chunkBytes = 1_048_576,
  onProgress,
} = {}) {
  if (typeof fileSystem?.getInfoAsync !== 'function' || typeof fileSystem?.readAsStringAsync !== 'function') {
    throw new TypeError('FileSystem read methods are required to verify a model.');
  }
  if (typeof fileUri !== 'string' || !fileUri.startsWith('file://')) throw new TypeError('fileUri must be a local file URI');
  if (!Number.isSafeInteger(chunkBytes) || chunkBytes < 3) throw new TypeError('chunkBytes must be an integer of at least 3');

  const info = await fileSystem.getInfoAsync(fileUri);
  if (info?.exists !== true || !Number.isSafeInteger(info.size) || info.size <= 0) {
    throw new Error('The downloaded model file is missing or has no readable size.');
  }
  if (expectedBytes !== undefined && info.size !== expectedBytes) {
    throw new Error('The downloaded model size does not match the verified release.');
  }

  const hash = sha256.create();
  let position = 0;
  while (position < info.size) {
    const length = Math.min(chunkBytes, info.size - position);
    let encoded;
    try {
      encoded = await fileSystem.readAsStringAsync(fileUri, {
        encoding: 'base64',
        position,
        length,
      });
    } catch {
      throw new Error('The model file could not be read for integrity verification.');
    }
    const chunk = decodeBase64(encoded);
    if (chunk.byteLength !== length) throw new Error('The model file could not be read for integrity verification.');
    hash.update(chunk);
    position += length;
    onProgress?.({ phase: 'verify', bytesWritten: position, bytesExpected: info.size });
  }
  return toHex(hash.digest());
}

function modelDirectory(fileSystem) {
  if (typeof fileSystem?.documentDirectory !== 'string' || !fileSystem.documentDirectory.startsWith('file://')) {
    throw new TypeError('Persistent app storage is not available for the model download.');
  }
  return `${fileSystem.documentDirectory.replace(/\/+$/, '')}/PhoneAgentModels/`;
}

async function makeDirectory(fileSystem, directory) {
  const info = await fileSystem.getInfoAsync(directory);
  if (info?.exists) {
    if (info.isDirectory !== true) throw new Error('The model storage path is not a directory.');
    return;
  }
  if (typeof fileSystem.makeDirectoryAsync !== 'function') throw new TypeError('FileSystem.makeDirectoryAsync is required');
  await fileSystem.makeDirectoryAsync(directory, { intermediates: true });
}

async function removeFile(fileSystem, fileUri) {
  try {
    await fileSystem.deleteAsync?.(fileUri, { idempotent: true });
  } catch {
    // Preserve the verification/download error; cleanup is best-effort.
  }
}

/** Download, size-check and SHA-256 verify one fixed, app-reviewed GGUF manifest. */
export async function downloadVerifiedLocalModel({
  fileSystem,
  model = RECOMMENDED_LOCAL_MODEL,
  onProgress,
} = {}) {
  ensureRecommendedModelShape(model);
  if (typeof fileSystem?.getInfoAsync !== 'function'
    || typeof fileSystem?.moveAsync !== 'function'
    || (typeof fileSystem?.downloadAsync !== 'function' && typeof fileSystem?.createDownloadResumable !== 'function')) {
    throw new TypeError('Expo FileSystem download, move and info methods are required.');
  }
  if (typeof onProgress !== 'undefined' && typeof onProgress !== 'function') {
    throw new TypeError('onProgress must be a function.');
  }

  const directory = modelDirectory(fileSystem);
  await makeDirectory(fileSystem, directory);
  const destination = `${directory}${model.fileName}`;
  const partial = `${destination}.part`;

  const existing = await fileSystem.getInfoAsync(destination);
  if (existing?.exists === true && existing.size === model.fileBytes) {
    const existingHash = await sha256File({
      fileSystem,
      fileUri: destination,
      expectedBytes: model.fileBytes,
      onProgress,
    });
    if (existingHash === model.sha256.toLowerCase()) {
      return createRecommendedModelRegistration(destination, model);
    }
  }
  if (existing?.exists === true) await removeFile(fileSystem, destination);
  await removeFile(fileSystem, partial);

  try {
    let result;
    if (typeof fileSystem.createDownloadResumable === 'function') {
      const download = fileSystem.createDownloadResumable(
        model.downloadUrl,
        partial,
        {},
        (progress) => {
          const total = Number.isFinite(progress?.totalBytesExpectedToWrite) && progress.totalBytesExpectedToWrite > 0
            ? progress.totalBytesExpectedToWrite
            : model.fileBytes;
          onProgress?.({
            phase: 'download',
            bytesWritten: Math.max(0, progress?.totalBytesWritten ?? 0),
            bytesExpected: total,
          });
        },
      );
      result = await download.downloadAsync();
    } else {
      onProgress?.({ phase: 'download', bytesWritten: 0, bytesExpected: model.fileBytes });
      result = await fileSystem.downloadAsync(model.downloadUrl, partial);
      onProgress?.({ phase: 'download', bytesWritten: model.fileBytes, bytesExpected: model.fileBytes });
    }

    if (!result || !Number.isInteger(result.status) || result.status < 200 || result.status >= 300) {
      throw new Error('The model download did not complete successfully. Check your connection and try again.');
    }
    const downloaded = await fileSystem.getInfoAsync(partial);
    if (downloaded?.exists !== true || downloaded.size !== model.fileBytes) {
      throw new Error('The model download is incomplete. No model was installed; try again on Wi-Fi.');
    }

    const actualHash = await sha256File({
      fileSystem,
      fileUri: partial,
      expectedBytes: model.fileBytes,
      onProgress,
    });
    if (actualHash !== model.sha256.toLowerCase()) {
      throw new Error('The downloaded model failed its SHA-256 check. It was deleted and was not installed.');
    }

    await fileSystem.moveAsync({ from: partial, to: destination });
    const installed = await fileSystem.getInfoAsync(destination);
    if (installed?.exists !== true || installed.size !== model.fileBytes) {
      await removeFile(fileSystem, destination);
      throw new Error('The verified model could not be saved to persistent app storage.');
    }
    onProgress?.({ phase: 'ready', bytesWritten: model.fileBytes, bytesExpected: model.fileBytes });
    return createRecommendedModelRegistration(destination, model);
  } catch (error) {
    await removeFile(fileSystem, partial);
    throw error;
  }
}

export async function downloadRecommendedLocalModel(options = {}) {
  return downloadVerifiedLocalModel({ ...options, model: RECOMMENDED_LOCAL_MODEL });
}
