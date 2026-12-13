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

// ---- verified auto-download and one-button install ----

import { createHash } from 'node:crypto';
import {
  downloadVerifiedPhoneAgentUpdate,
  installDownloadedPhoneAgentUpdate,
  parsePhoneAgentChecksumFile,
  PhoneAgentUpdateError,
  PHONE_AGENT_CHECKSUM_ASSET,
} from './github-updates.mjs';

const APK_DOWNLOAD_URL = 'https://github.com/m98978672-boop/games/releases/download/phone-agent-preview-14-1/PhoneAgent-Android-preview.apk';
const SUMS_DOWNLOAD_URL = 'https://github.com/m98978672-boop/games/releases/download/phone-agent-preview-14-1/SHA256SUMS.txt';

function sha256Hex(bytes) {
  return createHash('sha256').update(bytes).digest('hex');
}

function sumsFile(digest, name = PHONE_AGENT_APK_ASSET) {
  return `${digest}  ${name}\n`;
}

function utf8Bytes(value) {
  return new TextEncoder().encode(value);
}

function fakeFileSystem({ downloads = {} } = {}) {
  const files = new Map();
  const directories = new Set(['file:///data/app/PhoneAgentUpdates/']);
  const requested = [];
  const documentDirectory = 'file:///data/app/';

  function write(uri, bytes) {
    files.set(uri, bytes instanceof Uint8Array ? bytes : utf8Bytes(String(bytes)));
  }

  async function fetchBytes(url) {
    requested.push(url);
    const payload = downloads[url];
    if (payload === undefined) {
      const error = new Error('network down');
      error.name = 'TypeError';
      throw error;
    }
    return payload;
  }

  return {
    documentDirectory,
    files,
    requested,
    write,
    async makeDirectoryAsync(dir) {
      directories.add(dir.endsWith('/') ? dir : `${dir}/`);
    },
    async getInfoAsync(uri) {
      if (files.has(uri)) return { exists: true, isDirectory: false, size: files.get(uri).byteLength };
      if (uri.endsWith('/') && directories.has(uri)) return { exists: true, isDirectory: true };
      return { exists: false };
    },
    async deleteAsync(uri) {
      files.delete(uri);
    },
    async moveAsync({ from, to }) {
      files.set(to, files.get(from));
      files.delete(from);
    },
    async readAsStringAsync(uri, { encoding = 'utf8', position = 0, length } = {}) {
      const bytes = files.get(uri);
      if (!bytes) throw new Error('missing file');
      const slice = bytes.slice(position, length === undefined ? undefined : position + length);
      if (encoding === 'base64') return Buffer.from(slice).toString('base64');
      return new TextDecoder().decode(slice);
    },
    async downloadAsync(url, destination) {
      const bytes = await fetchBytes(url);
      write(destination, bytes);
      return { status: 200 };
    },
    createDownloadResumable(url, destination, _options, onProgress) {
      return {
        async downloadAsync() {
          const bytes = await fetchBytes(url);
          onProgress?.({ totalBytesWritten: 0, totalBytesExpectedToWrite: bytes.byteLength });
          write(destination, bytes);
          onProgress?.({ totalBytesWritten: bytes.byteLength, totalBytesExpectedToWrite: bytes.byteLength });
          return { status: 200 };
        },
      };
    },
    async getContentUriAsync(uri) {
      return `content://com.phoneagent.fileprovider${uri.replace('file:///data/app', '')}`;
    },
  };
}

function updateResult(overrides = {}) {
  return {
    supported: true,
    available: true,
    currentTag: 'phone-agent-preview-13-1',
    currentVersionLabel: '13.1',
    latestTag: 'phone-agent-preview-14-1',
    versionLabel: '14.1',
    releaseUrl: 'https://github.com/m98978672-boop/games/releases/tag/phone-agent-preview-14-1',
    apkUrl: APK_DOWNLOAD_URL,
    apkSizeBytes: null,
    checksumUrl: SUMS_DOWNLOAD_URL,
    publishedAt: '2026-12-13T22:06:21Z',
    ...overrides,
  };
}

test('parses the release checksum file and rejects malformed or wrong entries', () => {
  const digest = 'a'.repeat(64);
  assert.equal(parsePhoneAgentChecksumFile(sumsFile(digest)), digest);
  assert.equal(parsePhoneAgentChecksumFile(`${digest.toUpperCase()} *${PHONE_AGENT_APK_ASSET}\n\n`), digest);
  assert.throws(() => parsePhoneAgentChecksumFile(''), PhoneAgentUpdateError);
  assert.throws(() => parsePhoneAgentChecksumFile(sumsFile(digest, 'other.apk')), /does not pin the APK/);
  assert.throws(() => parsePhoneAgentChecksumFile(`${sumsFile(digest)}${sumsFile('b'.repeat(64))}`), /exactly once/);
  assert.throws(() => parsePhoneAgentChecksumFile('not a checksum line'), /malformed/);
});

test('downloads the update and verifies it against the release SHA-256 before exposing it', async () => {
  const apkBytes = utf8Bytes('fake-apk-payload');
  const fileSystem = fakeFileSystem({
    downloads: {
      [APK_DOWNLOAD_URL]: apkBytes,
      [SUMS_DOWNLOAD_URL]: utf8Bytes(sumsFile(sha256Hex(apkBytes))),
    },
  });
  const phases = [];
  const result = await downloadVerifiedPhoneAgentUpdate({
    update: updateResult({ apkSizeBytes: apkBytes.byteLength }),
    fileSystem,
    onProgress: (event) => phases.push(event.phase),
  });

  assert.equal(result.tag, 'phone-agent-preview-14-1');
  assert.equal(result.versionLabel, '14.1');
  assert.equal(result.bytes, apkBytes.byteLength);
  assert.ok(result.apkUri.endsWith('/PhoneAgentUpdates/update-phone-agent-preview-14-1.apk'));
  assert.ok(fileSystem.files.has(result.apkUri));
  assert.ok(phases.includes('download') && phases.includes('verify') && phases.includes('ready'));
  assert.deepEqual(fileSystem.requested, [SUMS_DOWNLOAD_URL, APK_DOWNLOAD_URL]);
});

test('deletes a tampered update and refuses to expose it when the SHA-256 check fails', async () => {
  const apkBytes = utf8Bytes('tampered-apk-payload');
  const fileSystem = fakeFileSystem({
    downloads: {
      [APK_DOWNLOAD_URL]: apkBytes,
      [SUMS_DOWNLOAD_URL]: utf8Bytes(sumsFile('c'.repeat(64))),
    },
  });
  await assert.rejects(
    downloadVerifiedPhoneAgentUpdate({
      update: updateResult({ apkSizeBytes: apkBytes.byteLength }),
      fileSystem,
    }),
    (error) => error instanceof PhoneAgentUpdateError && error.code === 'checksum-mismatch',
  );
  for (const uri of fileSystem.files.keys()) {
    assert.ok(!uri.endsWith('.apk') && !uri.endsWith('.partial'), `unverified file must be deleted: ${uri}`);
  }
});

test('refuses a release that does not publish its checksum file, before any APK download', async () => {
  const fileSystem = fakeFileSystem({ downloads: { [APK_DOWNLOAD_URL]: utf8Bytes('apk') } });
  await assert.rejects(
    downloadVerifiedPhoneAgentUpdate({ update: updateResult({ checksumUrl: null }), fileSystem }),
    (error) => error instanceof PhoneAgentUpdateError && error.code === 'checksum-missing',
  );
  assert.deepEqual(fileSystem.requested, []);
});

test('rejects update download URLs outside the verified GitHub release', async () => {
  for (const apkUrl of [
    'http://github.com/m98978672-boop/games/releases/download/phone-agent-preview-14-1/PhoneAgent-Android-preview.apk',
    'https://evil.example.com/PhoneAgent-Android-preview.apk',
    'https://github.com/m98978672-boop/games/releases/download/phone-agent-preview-15-1/PhoneAgent-Android-preview.apk',
  ]) {
    const fileSystem = fakeFileSystem();
    await assert.rejects(
      downloadVerifiedPhoneAgentUpdate({ update: updateResult({ apkUrl }), fileSystem }),
      (error) => error instanceof PhoneAgentUpdateError && error.code === 'download-url-invalid',
    );
    assert.deepEqual(fileSystem.requested, []);
  }
});

test('reuses an already verified update file after an interruption instead of downloading again', async () => {
  const apkBytes = utf8Bytes('already-downloaded-apk');
  const fileSystem = fakeFileSystem({
    downloads: { [SUMS_DOWNLOAD_URL]: utf8Bytes(sumsFile(sha256Hex(apkBytes))) },
  });
  fileSystem.write('file:///data/app/PhoneAgentUpdates/update-phone-agent-preview-14-1.apk', apkBytes);
  const result = await downloadVerifiedPhoneAgentUpdate({
    update: updateResult({ apkSizeBytes: apkBytes.byteLength }),
    fileSystem,
  });
  assert.equal(result.bytes, apkBytes.byteLength);
  assert.ok(result.apkUri.endsWith('update-phone-agent-preview-14-1.apk'));
  assert.ok(!fileSystem.requested.includes(APK_DOWNLOAD_URL));
});

test('hands the verified APK to the Android system installer with read permission only', async () => {
  const launches = [];
  await installDownloadedPhoneAgentUpdate({
    apkUri: 'file:///data/app/PhoneAgentUpdates/update-phone-agent-preview-14-1.apk',
    fileSystem: fakeFileSystem(),
    intentLauncher: {
      startActivityAsync: async (action, params) => launches.push({ action, params }),
    },
  });
  assert.equal(launches.length, 1);
  assert.equal(launches[0].action, 'android.intent.action.VIEW');
  assert.equal(launches[0].params.type, 'application/vnd.android.package-archive');
  assert.equal(launches[0].params.flags, 1);
  assert.ok(launches[0].params.data.startsWith('content://'));

  await assert.rejects(
    installDownloadedPhoneAgentUpdate({
      apkUri: 'file:///data/app/PhoneAgentUpdates/update-phone-agent-preview-14-1.apk',
      fileSystem: fakeFileSystem(),
      intentLauncher: { startActivityAsync: async () => { throw new Error('no installer'); } },
    }),
    (error) => error instanceof PhoneAgentUpdateError && error.code === 'install-failed',
  );
});
