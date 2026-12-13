export const PHONE_AGENT_REPOSITORY = 'm98978672-boop/games';
export const PHONE_AGENT_RELEASE_PREFIX = 'phone-agent-preview-';
export const PHONE_AGENT_APK_ASSET = 'PhoneAgent-Android-preview.apk';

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
    publishedAt: release.published_at ?? null,
  };
}
