import test from 'node:test';
import assert from 'node:assert/strict';
import {
  checkForPhoneAgentUpdate,
  comparePhoneAgentReleaseTags,
  parsePhoneAgentReleaseTag,
  PHONE_AGENT_APK_ASSET,
  PHONE_AGENT_REPOSITORY,
} from './github-updates.mjs';

function release(tag, { draft = false, prerelease = true, assets = [PHONE_AGENT_APK_ASSET] } = {}) {
  return {
    tag_name: tag,
    draft,
    prerelease,
    published_at: '2026-12-13T12:00:00Z',
    assets: assets.map((name) => ({ name, size: 1234 })),
  };
}

function githubFetch(releases, { ok = true, status = 200 } = {}) {
  return async (url, options) => {
    assert.equal(url, `https://api.github.com/repos/${PHONE_AGENT_REPOSITORY}/releases?per_page=100`);
    assert.equal(options.headers.Accept, 'application/vnd.github+json');
    return { ok, status, json: async () => releases };
  };
}

test('parses only the workflow preview release tag format', () => {
  assert.deepEqual(parsePhoneAgentReleaseTag('phone-agent-preview-10-1'), {
    tag: 'phone-agent-preview-10-1',
    runNumber: 10,
    runAttempt: 1,
    label: '10.1',
  });
  assert.equal(parsePhoneAgentReleaseTag('phone-agent-preview-10'), null);
  assert.equal(parsePhoneAgentReleaseTag('v11.0.0'), null);
  assert.equal(parsePhoneAgentReleaseTag('phone-agent-preview-9007199254740992-1'), null);
});

test('compares workflow run number and retry attempt numerically', () => {
  assert.equal(comparePhoneAgentReleaseTags('phone-agent-preview-9-99', 'phone-agent-preview-10-1'), -1);
  assert.equal(comparePhoneAgentReleaseTags('phone-agent-preview-10-1', 'phone-agent-preview-10-2'), -1);
  assert.equal(comparePhoneAgentReleaseTags('phone-agent-preview-10-2', 'phone-agent-preview-10-2'), 0);
  assert.throws(() => comparePhoneAgentReleaseTags('v1.0.0', 'phone-agent-preview-10-2'));
});

test('finds the newest valid prerelease with the APK and returns install links', async () => {
  const result = await checkForPhoneAgentUpdate({
    currentTag: 'phone-agent-preview-10-1',
    fetchImpl: githubFetch([
      release('phone-agent-preview-12-2'),
      release('phone-agent-preview-11-4'),
      release('phone-agent-preview-13-1', { draft: true }),
      release('phone-agent-preview-14-1', { prerelease: false }),
      release('phone-agent-preview-15-1', { assets: ['SHA256SUMS.txt'] }),
      release('unrelated-99-99'),
    ]),
  });

  assert.equal(result.supported, true);
  assert.equal(result.available, true);
  assert.equal(result.versionLabel, '12.2');
  assert.equal(result.releaseUrl, 'https://github.com/m98978672-boop/games/releases/tag/phone-agent-preview-12-2');
  assert.equal(result.apkUrl, 'https://github.com/m98978672-boop/games/releases/download/phone-agent-preview-12-2/PhoneAgent-Android-preview.apk');
  assert.equal(result.apkSizeBytes, 1234);
});

test('reports current when the newest eligible release is not newer', async () => {
  const result = await checkForPhoneAgentUpdate({
    currentTag: 'phone-agent-preview-10-1',
    fetchImpl: githubFetch([
      release('phone-agent-preview-10-1'),
      release('phone-agent-preview-9-99'),
    ]),
  });
  assert.equal(result.available, false);
  assert.equal(result.currentVersionLabel, '10.1');
  assert.equal(result.latestTag, 'phone-agent-preview-10-1');
});

test('skips GitHub requests on iOS', async () => {
  const result = await checkForPhoneAgentUpdate({
    platform: 'ios',
    fetchImpl: () => assert.fail('iOS must not request an Android APK'),
  });
  assert.deepEqual(result, { supported: false, available: false, reason: 'platform-not-supported' });
});

test('reports GitHub HTTP failures and unexpected payloads', async () => {
  await assert.rejects(
    checkForPhoneAgentUpdate({ fetchImpl: githubFetch([], { ok: false, status: 403 }) }),
    /Unable to check the public GitHub releases/,
  );
  await assert.rejects(
    checkForPhoneAgentUpdate({ fetchImpl: githubFetch({ releases: [] }) }),
    /unexpected release list/,
  );
});
