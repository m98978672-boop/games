export const PHONE_AGENT_REPOSITORY = 'm98978672-boop/games';
export const PHONE_AGENT_RELEASE_PREFIX = 'phone-agent-preview-';
export const PHONE_AGENT_APK_ASSET = 'PhoneAgent-Android-preview.apk';
export const PHONE_AGENT_CHECKSUM_ASSET = 'SHA256SUMS.txt';
export const MAX_UPDATE_APK_BYTES = 1_073_741_824;

export const CURRENT_PHONE_AGENT_BUILD_TAG =
  process.env.EXPO_PUBLIC_PHONE_AGENT_RELEASE_TAG || 'phone-agent-preview-10-1';

const RELEASES_API_URL = `https://api.github.com/repos/${PHONE_AGENT_REPOSITORY}/releases?per_page=100`;
const RELEASE_TAG_PATTERN = /^phone-agent-preview-(\d+)-(\d+)$/;

export function parsePhoneAgentReleaseTag(tag) {
  if (typeof tag !== 'string') return null;
  const match = RELEASE_TAG_PATTERN.exec(tag);
  if (!match) return null;

  const runNumber = Number(match[1]);
  const runAttempt = Number(match[2]);
  if (!Number.isSafeInteger(runNumber) || !Number.isSafeInteger(runAttempt)) return null;

  return { tag, runNumber, runAttempt, label: `${runNumber}.${runAttempt}` };
}

export function comparePhoneAgentReleaseTags(leftTag, rightTag) {
  const left = parsePhoneAgentReleaseTag(leftTag);
  const right = parsePhoneAgentReleaseTag(rightTag);
  if (!left || !right) throw new Error('Invalid Phone Agent preview release tag.');
  if (left.runNumber !== right.runNumber) return left.runNumber < right.runNumber ? -1 : 1;
  if (left.runAttempt !== right.runAttempt) return left.runAttempt < right.runAttempt ? -1 : 1;
  return 0;
}

function getAndroidPreviewRelease(releases) {
  return releases
    .filter((release) => {
      if (!release || release.draft || release.prerelease !== true) return false;
      if (!parsePhoneAgentReleaseTag(release.tag_name)) return false;
      return Array.isArray(release.assets)
        && release.assets.some((asset) => asset?.name === PHONE_AGENT_APK_ASSET);
    })
    .sort((left, right) => comparePhoneAgentReleaseTags(right.tag_name, left.tag_name))[0] ?? null;
}

export async function checkForPhoneAgentUpdate({
  currentTag = CURRENT_PHONE_AGENT_BUILD_TAG,
  platform = 'android',
  fetchImpl = globalThis.fetch,
  timeoutMs = 8_000,
} = {}) {
  if (platform !== 'android') {
    return { supported: false, available: false, reason: 'platform-not-supported' };
  }

  const current = parsePhoneAgentReleaseTag(currentTag);
  if (!current) throw new Error('The installed Phone Agent build has no release tag.');
  if (typeof fetchImpl !== 'function') throw new Error('Network requests are unavailable.');

  const controller = typeof AbortController === 'function' ? new AbortController() : null;
  const timeout = controller ? setTimeout(() => controller.abort(), timeoutMs) : null;
  let response;
  let releases;
  try {
    response = await fetchImpl(RELEASES_API_URL, {
      headers: { Accept: 'application/vnd.github+json' },
      ...(controller ? { signal: controller.signal } : {}),
    });
    if (!response?.ok) throw new Error(`GitHub returned status ${response?.status ?? 'unknown'}.`);
    releases = await response.json();
  } catch (error) {
    if (error?.name === 'AbortError') throw new Error('GitHub update check timed out.');
    throw new Error('Unable to check the public GitHub releases.');
  } finally {
    if (timeout) clearTimeout(timeout);
  }

  if (!Array.isArray(releases)) throw new Error('GitHub returned an unexpected release list.');

  const release = getAndroidPreviewRelease(releases);
  if (!release) {
    return {
      supported: true,
      available: false,
      currentTag: current.tag,
      currentVersionLabel: current.label,
      latestTag: null,
    };
  }

  const latest = parsePhoneAgentReleaseTag(release.tag_name);
  const available = comparePhoneAgentReleaseTags(latest.tag, current.tag) > 0;
  const encodedTag = encodeURIComponent(latest.tag);
  const releaseUrl = `https://github.com/${PHONE_AGENT_REPOSITORY}/releases/tag/${encodedTag}`;
  const checksumAsset = release.assets.find((asset) => asset?.name === PHONE_AGENT_CHECKSUM_ASSET) ?? null;

  return {
    supported: true,
    available,
    currentTag: current.tag,
    currentVersionLabel: current.label,
    latestTag: latest.tag,
    versionLabel: latest.label,
    releaseUrl,
    apkUrl: `https://github.com/${PHONE_AGENT_REPOSITORY}/releases/download/${encodedTag}/${PHONE_AGENT_APK_ASSET}`,
    apkSizeBytes: release.assets.find((asset) => asset?.name === PHONE_AGENT_APK_ASSET)?.size ?? null,
    checksumUrl: checksumAsset
      ? `https://github.com/${PHONE_AGENT_REPOSITORY}/releases/download/${encodedTag}/${PHONE_AGENT_CHECKSUM_ASSET}`
      : null,
    publishedAt: release.published_at ?? null,
  };
}

export class PhoneAgentUpdateError extends Error {
  constructor(code, safeMessage) {
    super(safeMessage);
    this.name = 'PhoneAgentUpdateError';
    this.code = code;
    this.safeMessage = safeMessage;
  }
}

const SHA256_LINE_PATTERN = /^([a-f0-9]{64})\s+\*?(.+)$/i;

/**
 * Parse a GNU `sha256sum` file and return the pinned digest for the APK.
 * Exactly one entry for the release APK must be present.
 */
export function parsePhoneAgentChecksumFile(text) {
  if (typeof text !== 'string' || !text.trim()) {
    throw new PhoneAgentUpdateError('checksum-invalid', 'The release checksum file is empty. The update was not downloaded.');
  }
  const entries = [];
  for (const rawLine of text.split(/\r?\n/)) {
    const line = rawLine.trim();
    if (!line) continue;
    const match = SHA256_LINE_PATTERN.exec(line);
    if (!match || !match[2].trim()) {
      throw new PhoneAgentUpdateError('checksum-invalid', 'The release checksum file is malformed. The update was not downloaded.');
    }
    entries.push({ digest: match[1].toLowerCase(), name: match[2].trim() });
  }
  const apkEntries = entries.filter((entry) => entry.name === PHONE_AGENT_APK_ASSET);
  if (apkEntries.length !== 1) {
    throw new PhoneAgentUpdateError('checksum-invalid', 'The release checksum file does not pin the APK exactly once. The update was not downloaded.');
  }
  return apkEntries[0].digest;
}

function assertUpdateDownloadUrl(url, tag, assetName) {
  let parsed;
  try {
    parsed = new URL(url);
  } catch {
    throw new PhoneAgentUpdateError('download-url-invalid', 'The update download URL is not valid. The update was not downloaded.');
  }
  const expectedPath = `/${PHONE_AGENT_REPOSITORY}/releases/download/${encodeURIComponent(tag)}/${assetName}`;
  if (parsed.protocol !== 'https:' || parsed.hostname !== 'github.com' || parsed.username || parsed.password
    || parsed.pathname !== expectedPath) {
    throw new PhoneAgentUpdateError('download-url-invalid', 'The update download URL does not match the verified GitHub release. The update was not downloaded.');
  }
}

function updateDirectory(fileSystem) {
  if (typeof fileSystem?.documentDirectory !== 'string' || !fileSystem.documentDirectory.startsWith('file://')) {
    throw new PhoneAgentUpdateError('storage-unavailable', 'Persistent app storage is not available for the update download.');
  }
  return `${fileSystem.documentDirectory.replace(/\/+$/, '')}/PhoneAgentUpdates/`;
}

async function makeDirectory(fileSystem, directory) {
  const info = await fileSystem.getInfoAsync(directory);
  if (info?.exists) return;
  if (typeof fileSystem.makeDirectoryAsync !== 'function') {
    throw new PhoneAgentUpdateError('storage-unavailable', 'Persistent app storage is not available for the update download.');
  }
  await fileSystem.makeDirectoryAsync(directory, { intermediates: true });
}

async function removeFile(fileSystem, fileUri) {
  try {
    await fileSystem.deleteAsync?.(fileUri, { idempotent: true });
  } catch {
    // Preserve the download/verification error; cleanup is best-effort.
  }
}

async function downloadToFile(fileSystem, url, destination, { onProgress, bytesExpected, downloadTools, expectedSha256 = '' } = {}) {
  if (downloadTools && downloadTools.isAvailable?.() === true) {
    // The native engine keeps downloading in a foreground service even when
    // the app is minimized, resumes partial files and verifies the checksum.
    const result = await downloadTools.startDownload({
      url,
      destination,
      expectedSha256,
      expectedBytes: Number.isSafeInteger(bytesExpected) && bytesExpected > 0 ? bytesExpected : 0,
      onProgress,
    });
    if (!result || result.ok !== true) {
      const reason = typeof result?.error === 'string' ? result.error : 'download-failed';
      if (reason === 'cancelled') {
        throw new PhoneAgentUpdateError('download-failed', 'Загрузка обновления отменена. Частичный файл сохранён — повтор продолжит с того же места.');
      }
      throw new PhoneAgentUpdateError('download-failed', 'Загрузка обновления прервалась. Частичный файл сохранён — повтор продолжит с того же места.');
    }
    return { status: 200, uri: `file://${result.path}` };
  }
  if (typeof fileSystem.createDownloadResumable === 'function') {
    const download = fileSystem.createDownloadResumable(url, destination, {}, (progress) => {
      const total = Number.isFinite(progress?.totalBytesExpectedToWrite) && progress.totalBytesExpectedToWrite > 0
        ? progress.totalBytesExpectedToWrite
        : bytesExpected ?? 0;
      onProgress?.({
        phase: 'download',
        bytesWritten: Math.max(0, progress?.totalBytesWritten ?? 0),
        bytesExpected: total,
      });
    });
    return download.downloadAsync();
  }
  onProgress?.({ phase: 'download', bytesWritten: 0, bytesExpected: bytesExpected ?? 0 });
  const result = await fileSystem.downloadAsync(url, destination);
  onProgress?.({ phase: 'download', bytesWritten: bytesExpected ?? 0, bytesExpected: bytesExpected ?? 0 });
  return result;
}

/**
 * Download the newest preview APK only from the verified GitHub release and
 * refuse to expose it to the installer unless its SHA-256 matches the pinned
 * SHA256SUMS.txt of the same release. Returns a local file URI for the
 * installer step.
 */
export async function downloadVerifiedPhoneAgentUpdate({
  update,
  fileSystem,
  sha256FileImpl,
  onProgress,
  downloadTools,
  maxApkBytes = MAX_UPDATE_APK_BYTES,
} = {}) {
  if (!update || update.supported !== true || update.available !== true || typeof update.apkUrl !== 'string') {
    throw new PhoneAgentUpdateError('no-update', 'There is no verified Phone Agent update to download.');
  }
  if (typeof fileSystem?.getInfoAsync !== 'function' || typeof fileSystem?.moveAsync !== 'function') {
    throw new PhoneAgentUpdateError('storage-unavailable', 'Persistent app storage is not available for the update download.');
  }
  const hashFile = sha256FileImpl
    ?? (await import('../models/curated-model.mjs')).sha256File;
  const tag = update.latestTag;
  if (!parsePhoneAgentReleaseTag(tag)) {
    throw new PhoneAgentUpdateError('download-url-invalid', 'The update release tag is not valid. The update was not downloaded.');
  }
  assertUpdateDownloadUrl(update.apkUrl, tag, PHONE_AGENT_APK_ASSET);
  if (update.checksumUrl == null) {
    throw new PhoneAgentUpdateError('checksum-missing', 'This release does not publish SHA256SUMS.txt, so the update cannot be verified. Use the release page.');
  }
  assertUpdateDownloadUrl(update.checksumUrl, tag, PHONE_AGENT_CHECKSUM_ASSET);

  const directory = updateDirectory(fileSystem);
  await makeDirectory(fileSystem, directory);
  const finalUri = `${directory}update-${tag}.apk`;
  const partialUri = `${directory}update-${tag}.apk.partial`;
  const sumsUri = `${directory}update-${tag}.SHA256SUMS.txt`;

  // Reuse a previously verified download of the same release after an
  // interruption; its hash is rechecked before it can be installed.
  const existing = await fileSystem.getInfoAsync(finalUri);
  if (existing?.exists === true) {
    let expectedDigest;
    try {
      const sumsResult = await downloadToFile(fileSystem, update.checksumUrl, sumsUri);
      if (!sumsResult || !Number.isInteger(sumsResult.status) || sumsResult.status < 200 || sumsResult.status >= 300) {
        throw new PhoneAgentUpdateError('download-failed', 'The release checksum file could not be downloaded. Check your connection and try again.');
      }
      expectedDigest = parsePhoneAgentChecksumFile(await fileSystem.readAsStringAsync(sumsUri, { encoding: 'utf8' }));
    } catch (error) {
      await removeFile(fileSystem, sumsUri);
      throw error;
    }
    try {
      const digest = await hashFile({
        fileSystem,
        fileUri: finalUri,
        expectedBytes: Number.isSafeInteger(existing.size) ? existing.size : undefined,
        onProgress,
      });
      if (digest === expectedDigest) {
        onProgress?.({ phase: 'ready', bytesWritten: existing.size, bytesExpected: existing.size });
        return { apkUri: finalUri, tag, versionLabel: update.versionLabel, bytes: existing.size };
      }
    } catch {
      // The stored copy is unreadable or stale; download a fresh one below.
    }
    await removeFile(fileSystem, finalUri);
  }

  await removeFile(fileSystem, partialUri);
  await removeFile(fileSystem, sumsUri);

  const sumsResult = await downloadToFile(fileSystem, update.checksumUrl, sumsUri);
  if (!sumsResult || !Number.isInteger(sumsResult.status) || sumsResult.status < 200 || sumsResult.status >= 300) {
    await removeFile(fileSystem, sumsUri);
    throw new PhoneAgentUpdateError('download-failed', 'The release checksum file could not be downloaded. Check your connection and try again.');
  }
  const expectedDigest = parsePhoneAgentChecksumFile(await fileSystem.readAsStringAsync(sumsUri, { encoding: 'utf8' }));

  let result;
  try {
    result = await downloadToFile(fileSystem, update.apkUrl, partialUri, {
      onProgress,
      bytesExpected: Number.isSafeInteger(update.apkSizeBytes) ? update.apkSizeBytes : undefined,
      downloadTools,
      expectedSha256: expectedDigest,
    });
    if (!result || !Number.isInteger(result.status) || result.status < 200 || result.status >= 300) {
      throw new PhoneAgentUpdateError('download-failed', 'The update download did not complete. Check your connection and try again.');
    }

    const downloaded = await fileSystem.getInfoAsync(partialUri);
    if (downloaded?.exists !== true || !Number.isSafeInteger(downloaded.size) || downloaded.size <= 0) {
      throw new PhoneAgentUpdateError('download-failed', 'The update download is incomplete. No update was installed; try again.');
    }
    if (downloaded.size > maxApkBytes) {
      throw new PhoneAgentUpdateError('download-failed', 'The downloaded update is unexpectedly large and was discarded.');
    }
    if (Number.isSafeInteger(update.apkSizeBytes) && downloaded.size !== update.apkSizeBytes) {
      throw new PhoneAgentUpdateError('download-failed', 'The downloaded update does not match the release file size. It was discarded.');
    }

    const actualDigest = await hashFile({
      fileSystem,
      fileUri: partialUri,
      expectedBytes: downloaded.size,
      onProgress,
    });
    if (actualDigest !== expectedDigest) {
      throw new PhoneAgentUpdateError('checksum-mismatch', 'The downloaded update failed its SHA-256 check. It was deleted and was not installed.');
    }

    await fileSystem.moveAsync({ from: partialUri, to: finalUri });
    const installed = await fileSystem.getInfoAsync(finalUri);
    if (installed?.exists !== true || installed.size !== downloaded.size) {
      await removeFile(fileSystem, finalUri);
      throw new PhoneAgentUpdateError('storage-unavailable', 'The verified update could not be saved to persistent app storage.');
    }
    onProgress?.({ phase: 'ready', bytesWritten: installed.size, bytesExpected: installed.size });
    return { apkUri: finalUri, tag, versionLabel: update.versionLabel, bytes: installed.size };
  } catch (error) {
    await removeFile(fileSystem, partialUri);
    if (error instanceof PhoneAgentUpdateError) throw error;
    throw new PhoneAgentUpdateError('download-failed', 'The update could not be downloaded. Check your connection and try again.');
  }
}

/**
 * Hand the already verified APK to the Android system installer. The system
 * shows its own confirmation dialog; the app never installs silently.
 */
export async function installDownloadedPhoneAgentUpdate({ apkUri, fileSystem, intentLauncher }) {
  if (typeof apkUri !== 'string' || !apkUri.startsWith('file://')) {
    throw new PhoneAgentUpdateError('install-failed', 'No verified update is ready to install.');
  }
  if (typeof fileSystem?.getContentUriAsync !== 'function' || typeof intentLauncher?.startActivityAsync !== 'function') {
    throw new PhoneAgentUpdateError('install-failed', 'The Android installer could not be opened on this device.');
  }
  try {
    const contentUri = await fileSystem.getContentUriAsync(apkUri);
    await intentLauncher.startActivityAsync('android.intent.action.VIEW', {
      data: contentUri,
      flags: 1,
      type: 'application/vnd.android.package-archive',
    });
  } catch {
    throw new PhoneAgentUpdateError('install-failed', 'The Android installer could not be opened. Open the downloaded APK from the release page instead.');
  }
}
