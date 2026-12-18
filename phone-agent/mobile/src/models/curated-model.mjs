import { sha256 } from '@noble/hashes/sha256';

export const RECOMMENDED_LOCAL_MODEL = Object.freeze({
  id: 'qwen3-1.7b-instruct-q4_k_m',
  name: 'Qwen3 1.7B Instruct · Q4_K_M (сильнее)',
  fileName: 'Qwen3-1.7B-Q4_K_M.gguf',
  fileBytes: 1_107_409_472,
  sha256: 'b139949c5bd74937ad8ed8c8cf3d9ffb1e99c866c823204dc42c0d91fa181897',
  license: 'Apache-2.0',
  sourceUrl: 'https://huggingface.co/unsloth/Qwen3-1.7B-GGUF',
  licenseUrl: 'https://huggingface.co/Qwen/Qwen3-1.7B/blob/main/LICENSE',
  downloadUrl: 'https://huggingface.co/unsloth/Qwen3-1.7B-GGUF/resolve/d7f544eead698dbd1f15126ef60b45a1e1933222/Qwen3-1.7B-Q4_K_M.gguf',
  verificationId: 'phone-agent-curated-qwen3-17b-q4km-v1',
});

/**
 * The default model shipped inside the APK itself: no download is needed for
 * the first launch. The app extracts this file from its own assets on the
 * device and verifies its SHA-256 before loading it.
 */
export const BUNDLED_LOCAL_MODEL = Object.freeze({
  id: 'qwen3-0.6b-instruct-q4_k_m',
  name: 'Qwen3 0.6B Instruct · Q4_K_M (встроенная)',
  fileName: 'Qwen3-0.6B-Q4_K_M.gguf',
  fileBytes: 396_705_472,
  sha256: 'ac2d97712095a558e31573f62f466a3f9d93990898b0ec79d7c974c1780d524a',
  license: 'Apache-2.0',
  sourceUrl: 'https://huggingface.co/unsloth/Qwen3-0.6B-GGUF',
  licenseUrl: 'https://huggingface.co/Qwen/Qwen3-0.6B/blob/main/LICENSE',
  downloadUrl: 'https://huggingface.co/unsloth/Qwen3-0.6B-GGUF/resolve/50968a4468ef4233ed78cd7c3de230dd1d61a56b/Qwen3-0.6B-Q4_K_M.gguf',
  verificationId: 'phone-agent-bundled-qwen3-06b-q4km-v1',
});

export const BUNDLED_ASSET_NAME = 'bundled-model.gguf';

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
 * Install the model that ships inside the APK. The file is copied from the
 * app's own assets to persistent storage and SHA-256 verified against the
 * manifest baked into this build — no network access happens at any point.
 */
export async function installBundledLocalModel({
  fileSystem,
  downloadTools,
  model = BUNDLED_LOCAL_MODEL,
  onProgress,
} = {}) {
  ensureRecommendedModelShape(model);
  if (typeof fileSystem?.getInfoAsync !== 'function') throw new TypeError('FileSystem.getInfoAsync is required');
  if (!downloadTools || typeof downloadTools.extractBundledAsset !== 'function') {
    throw new Error('The bundled model installer is unavailable in this build.');
  }
  const directory = modelDirectory(fileSystem);
  await makeDirectory(fileSystem, directory);
  const destination = `${directory}${model.fileName}`;

  const existing = await fileSystem.getInfoAsync(destination);
  if (existing?.exists === true && existing.size === model.fileBytes) {
    const existingHash = await sha256File({ fileSystem, fileUri: destination, expectedBytes: model.fileBytes, onProgress });
    if (existingHash === model.sha256.toLowerCase()) {
      return createRecommendedModelRegistration(destination, model);
    }
    await removeFile(fileSystem, destination);
  }

  const result = await downloadTools.extractBundledAsset({
    assetName: BUNDLED_ASSET_NAME,
    destination,
    expectedBytes: model.fileBytes,
    onProgress: onProgress
      ? ({ bytesWritten, bytesExpected }) => onProgress({ phase: 'extract', bytesWritten, bytesExpected })
      : undefined,
  });
  if (!result || result.ok !== true) {
    const reason = typeof result?.error === 'string' ? result.error : '';
    if (reason === 'no-context') {
      throw new Error('Приложение не готово распаковать модель — перезапустите его и повторите.');
    }
    throw new Error('Не удалось распаковать встроенную модель из приложения. Проверьте свободное место на телефоне и повторите установку.');
  }
  const hash = await sha256File({ fileSystem, fileUri: destination, expectedBytes: model.fileBytes, onProgress });
  if (hash !== model.sha256.toLowerCase()) {
    await removeFile(fileSystem, destination);
    throw new Error('Встроенная модель не прошла проверку SHA-256 и была удалена.');
  }
  return createRecommendedModelRegistration(destination, model);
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

const RESUME_STATE_SUFFIX = '.resume.json';

function resumeStateUriFor(partial) {
  return `${partial}${RESUME_STATE_SUFFIX}`;
}

async function readResumeToken(fileSystem, resumeStateUri) {
  try {
    const raw = await fileSystem.readAsStringAsync(resumeStateUri, { encoding: 'utf8' });
    if (typeof raw !== 'string' || !raw.trim()) return null;
    try {
      const parsed = JSON.parse(raw);
      if (typeof parsed === 'string' && parsed) return parsed;
      if (typeof parsed?.resumeData === 'string' && parsed.resumeData) return parsed.resumeData;
      return null;
    } catch {
      // The resume token can be an opaque, non-JSON string.
      return raw.trim();
    }
  } catch {
    // Missing or unreadable resume state falls back to a fresh download.
    return null;
  }
}

function saveResumeToken(fileSystem, resumeStateUri, downloadRef, bytesWritten, tracker) {
  if (typeof fileSystem?.writeAsStringAsync !== 'function') return;
  if (Math.abs(bytesWritten - tracker.savedAtBytes) < 2_000_000) return;
  tracker.savedAtBytes = bytesWritten;
  try {
    const savable = typeof downloadRef.current?.savable === 'function' ? downloadRef.current.savable() : null;
    const token = typeof savable === 'string' ? savable : savable?.resumeData ?? savable;
    if (token === null || token === undefined) return;
    const payload = typeof token === 'string' ? token : JSON.stringify(token);
    const write = fileSystem.writeAsStringAsync(resumeStateUri, payload);
    if (write && typeof write.catch === 'function') void write.catch(() => {});
  } catch {
    // Resume-state persistence is best-effort; the partial file is kept either way.
  }
}

/**
 * Reports whether the curated model is already installed ('installed'), is
 * mid-download ('partial'), or has never been downloaded ('absent').
 */
export async function inspectModelDownloadState({ fileSystem, model = RECOMMENDED_LOCAL_MODEL } = {}) {
  ensureRecommendedModelShape(model);
  if (typeof fileSystem?.getInfoAsync !== 'function') throw new TypeError('FileSystem.getInfoAsync is required');
  const directory = modelDirectory(fileSystem);
  const destination = `${directory}${model.fileName}`;
  const partial = `${destination}.part`;

  const installed = await fileSystem.getInfoAsync(destination);
  if (installed?.exists === true && installed.size === model.fileBytes) return 'installed';
  const inProgress = await fileSystem.getInfoAsync(partial);
  if (inProgress?.exists === true && Number.isSafeInteger(inProgress.size) && inProgress.size > 0) {
    return 'partial';
  }
  return 'absent';
}

/**
 * Download, size-check and SHA-256 verify one fixed, app-reviewed GGUF manifest.
 * The model is stored in persistent app storage exactly once: an already
 * verified install is reused without touching the network, and an interrupted
 * download is resumed from its partial file instead of restarting.
 */
export async function downloadVerifiedLocalModel({
  fileSystem,
  model = RECOMMENDED_LOCAL_MODEL,
  onProgress,
  downloadTools,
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
  const resumeStateUri = resumeStateUriFor(partial);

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

  if (downloadTools && typeof downloadTools.startDownload === 'function' && downloadTools.isAvailable?.() === true) {
    // The native engine downloads in an Android foreground service, so the
    // transfer continues while the app is in the background, resumes partial
    // files over HTTP Range and verifies size + SHA-256 before renaming.
    await removeFile(fileSystem, resumeStateUri);
    const result = await downloadTools.startDownload({
      url: model.downloadUrl,
      destination,
      expectedSha256: model.sha256,
      expectedBytes: model.fileBytes,
      onProgress: onProgress
        ? ({ bytesWritten, bytesExpected }) => onProgress({ phase: 'download', bytesWritten, bytesExpected })
        : undefined,
    });
    if (!result || result.ok !== true) {
      const reason = typeof result?.error === 'string' ? result.error : 'download-failed';
      if (reason === 'cancelled') {
        throw new Error('Загрузка модели отменена. Частичный файл сохранён — следующая попытка продолжит с того же места.');
      }
      if (reason === 'sha256-mismatch' || reason === 'size-mismatch') {
        throw new Error('Файл не прошёл проверку SHA-256/размера и был удалён. Попробуйте ещё раз.');
      }
      if (reason === 'download-busy') {
        throw new Error('Другая загрузка уже выполняется. Дождитесь её завершения.');
      }
      if (reason === 'download-service-unavailable' || reason === 'invalid-download-request') {
        throw new Error('Системная служба загрузок недоступна в этой сборке. Переустановите приложение или скачайте модель позже.');
      }
      if (/^http-/.test(reason)) {
        throw new Error(`Сервер не отдал файл модели (HTTP ${reason.slice(5)}). Попробуйте позже — загрузка продолжится с того же места.`);
      }
      throw new Error('Загрузка модели не удалась. Проверьте подключение — можно повторить, загрузка продолжится с того же места.');
    }
    return createRecommendedModelRegistration(destination, model);
  }

  const canResume = typeof fileSystem.createDownloadResumable === 'function';
  if (!canResume) {
    // Plain downloads cannot continue a partial file; start clean instead.
    await removeFile(fileSystem, partial);
    await removeFile(fileSystem, resumeStateUri);
  }

  let result = null;
  const maxAttempts = canResume ? 2 : 1;
  for (let attempt = 0; attempt < maxAttempts && !result; attempt++) {
    const partialInfo = await fileSystem.getInfoAsync(partial);
    const hasPartial = partialInfo?.exists === true && Number.isSafeInteger(partialInfo.size) && partialInfo.size > 0;
    const tryResume = canResume && attempt === 0 && hasPartial;

    if (canResume) {
      const resumeToken = tryResume ? await readResumeToken(fileSystem, resumeStateUri) : null;
      if (tryResume && resumeToken === null) {
        await removeFile(fileSystem, partial);
        await removeFile(fileSystem, resumeStateUri);
      }
      const downloadRef = { current: null };
      const tracker = { savedAtBytes: -2_000_000 };
      const resumeTokenNow = tryResume && resumeToken !== null ? resumeToken : undefined;
      downloadRef.current = fileSystem.createDownloadResumable(
        model.downloadUrl,
        partial,
        {},
        (progress) => {
          const written = Math.max(0, progress?.totalBytesWritten ?? 0);
          const total = Number.isFinite(progress?.totalBytesExpectedToWrite) && progress.totalBytesExpectedToWrite > 0
            ? progress.totalBytesExpectedToWrite
            : model.fileBytes;
          onProgress?.({ phase: 'download', bytesWritten: written, bytesExpected: total });
          saveResumeToken(fileSystem, resumeStateUri, downloadRef, written, tracker);
        },
        ...(resumeTokenNow !== undefined ? [resumeTokenNow] : []),
      );
      try {
        result = resumeTokenNow !== undefined
          ? await downloadRef.current.resumeAsync()
          : await downloadRef.current.downloadAsync();
      } catch {
        result = null;
      }
    } else {
      try {
        onProgress?.({ phase: 'download', bytesWritten: 0, bytesExpected: model.fileBytes });
        result = await fileSystem.downloadAsync(model.downloadUrl, partial);
        onProgress?.({ phase: 'download', bytesWritten: model.fileBytes, bytesExpected: model.fileBytes });
      } catch {
        result = null;
      }
    }

    const ok = result && Number.isInteger(result.status) && result.status >= 200 && result.status < 300;
    if (!ok) {
      result = null;
      if (attempt + 1 >= maxAttempts) {
        throw new Error(canResume
          ? 'The model download was interrupted. The partial file is kept: the next attempt resumes from where it stopped.'
          : 'The model download did not complete successfully. Check your connection and try again.');
      }
      // A failed resume falls back to one fresh download attempt.
      await removeFile(fileSystem, partial);
      await removeFile(fileSystem, resumeStateUri);
    }
  }

  try {
    const downloaded = await fileSystem.getInfoAsync(partial);
    if (downloaded?.exists !== true || downloaded.size !== model.fileBytes) {
      await removeFile(fileSystem, partial);
      await removeFile(fileSystem, resumeStateUri);
      throw new Error('The model download is incomplete. No model was installed; try again on Wi-Fi.');
    }

    const actualHash = await sha256File({
      fileSystem,
      fileUri: partial,
      expectedBytes: model.fileBytes,
      onProgress,
    });
    if (actualHash !== model.sha256.toLowerCase()) {
      await removeFile(fileSystem, partial);
      await removeFile(fileSystem, resumeStateUri);
      throw new Error('The downloaded model failed its SHA-256 check. It was deleted and was not installed.');
    }

    await fileSystem.moveAsync({ from: partial, to: destination });
    await removeFile(fileSystem, resumeStateUri);
    const installed = await fileSystem.getInfoAsync(destination);
    if (installed?.exists !== true || installed.size !== model.fileBytes) {
      await removeFile(fileSystem, destination);
      throw new Error('The verified model could not be saved to persistent app storage.');
    }
    onProgress?.({ phase: 'ready', bytesWritten: model.fileBytes, bytesExpected: model.fileBytes });
    return createRecommendedModelRegistration(destination, model);
  } catch (error) {
    // Keep the partial download and its resume state (saved during download)
    // so the next attempt continues instead of downloading the whole model
    // again. Only size/hash failures above delete them before throwing.
    throw error;
  }
}

export async function downloadRecommendedLocalModel(options = {}) {
  return downloadVerifiedLocalModel({ ...options, model: RECOMMENDED_LOCAL_MODEL });
}
