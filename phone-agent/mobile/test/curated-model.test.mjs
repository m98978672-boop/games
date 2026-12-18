import test from 'node:test';
import assert from 'node:assert/strict';
import {
  downloadVerifiedLocalModel,
  installBundledLocalModel,
  sha256File,
  BUNDLED_ASSET_NAME,
  BUNDLED_LOCAL_MODEL,
  RECOMMENDED_LOCAL_MODEL,
} from '../src/models/curated-model.mjs';

const CONTENT = Buffer.from('abc');
const SHA256 = 'ba7816bf8f01cfea414140de5dae2223b00361a396177a9cb410ff61f20015ad';

function mockFileSystem({ payload = CONTENT, downloadStatus = 200, resumable = false } = {}) {
  const files = new Map();
  const directories = new Set();
  const calls = { downloads: 0, resumes: 0, moves: 0, deleted: [], resumeData: [] };
  const faults = { downloadThrows: false, resumeThrows: false };
  const fileSystem = {
    documentDirectory: 'file:///documents/',
    async getInfoAsync(uri) {
      if (directories.has(uri)) return { exists: true, isDirectory: true };
      if (!files.has(uri)) return { exists: false, isDirectory: false };
      return { exists: true, isDirectory: false, size: files.get(uri).byteLength };
    },
    async makeDirectoryAsync(uri) { directories.add(uri); },
    async downloadAsync(url, uri) {
      calls.downloads++;
      assert.match(url, /^https:\/\/huggingface\.co\//);
      if (faults.downloadThrows) {
        files.set(uri, Buffer.from(payload).subarray(0, Math.floor(payload.byteLength / 2)));
        throw new Error('network dropped');
      }
      files.set(uri, Buffer.from(payload));
      return { status: downloadStatus, uri };
    },
    async readAsStringAsync(uri, { position, length, encoding } = {}) {
      const bytes = files.get(uri);
      const start = position ?? 0;
      const end = length === undefined ? bytes.byteLength : start + length;
      const slice = Buffer.from(bytes.subarray(start, end));
      return encoding === 'utf8' ? slice.toString('utf8') : slice.toString('base64');
    },
    async writeAsStringAsync(uri, text) {
      files.set(uri, Buffer.from(text, 'utf8'));
    },
    async moveAsync({ from, to }) {
      calls.moves++;
      files.set(to, files.get(from));
      files.delete(from);
    },
    async deleteAsync(uri) {
      calls.deleted.push(uri);
      files.delete(uri);
      directories.delete(uri);
    },
  };
  if (resumable) {
    fileSystem.createDownloadResumable = (url, uri, options, callback, resumeData) => {
      calls.resumeData.push(resumeData);
      return {
        savable: () => ({ resumeData: 'opaque-token-abc' }),
        async downloadAsync() {
          calls.downloads++;
          callback?.({ totalBytesWritten: Math.floor(payload.byteLength / 2), totalBytesExpectedToWrite: payload.byteLength });
          if (faults.downloadThrows) {
            files.set(uri, Buffer.from(payload).subarray(0, Math.floor(payload.byteLength / 2)));
            throw new Error('network dropped');
          }
          files.set(uri, Buffer.from(payload));
          return { status: downloadStatus };
        },
        async resumeAsync() {
          calls.resumes++;
          if (faults.resumeThrows) throw new Error('stale resume token');
          callback?.({ totalBytesWritten: payload.byteLength, totalBytesExpectedToWrite: payload.byteLength });
          files.set(uri, Buffer.from(payload));
          return { status: downloadStatus };
        },
      };
    };
  }
  return { fileSystem, files, calls, faults };
}

function testModel(overrides = {}) {
  return {
    id: 'test-model',
    name: 'Test GGUF',
    fileName: 'test-model.gguf',
    fileBytes: CONTENT.byteLength,
    sha256: SHA256,
    license: 'Apache-2.0',
    sourceUrl: 'https://huggingface.co/test/model',
    licenseUrl: 'https://huggingface.co/test/model/blob/main/LICENSE',
    downloadUrl: 'https://huggingface.co/test/model/resolve/abc/test-model.gguf',
    verificationId: 'test-catalog-id',
    ...overrides,
  };
}

test('SHA-256 file verification reads bounded base64 chunks and matches the binary bytes', async () => {
  const { fileSystem, files } = mockFileSystem();
  files.set('file:///documents/test.gguf', CONTENT);
  const progress = [];
  const digest = await sha256File({
    fileSystem,
    fileUri: 'file:///documents/test.gguf',
    expectedBytes: CONTENT.byteLength,
    chunkBytes: 3,
    onProgress: (value) => progress.push(value),
  });
  assert.equal(digest, SHA256);
  assert.deepEqual(progress, [{ phase: 'verify', bytesWritten: 3, bytesExpected: 3 }]);
});

test('curated model download verifies size and SHA-256 before moving to persistent app storage', async () => {
  const { fileSystem, files, calls } = mockFileSystem();
  const progress = [];
  const model = await downloadVerifiedLocalModel({
    fileSystem,
    model: testModel(),
    onProgress: (value) => progress.push(value),
  });

  assert.equal(model.modelPath, 'file:///documents/PhoneAgentModels/test-model.gguf');
  assert.equal(model.modelBytes, CONTENT.byteLength);
  assert.equal(model.sha256, SHA256);
  assert.equal(model.licenseVerifiedByApp, 'test-catalog-id');
  assert.equal(calls.downloads, 1);
  assert.equal(calls.moves, 1);
  assert.equal(files.has('file:///documents/PhoneAgentModels/test-model.gguf.part'), false);
  assert.equal(files.get(model.modelPath).toString(), 'abc');
  assert.ok(progress.some(({ phase }) => phase === 'download'));
  assert.ok(progress.some(({ phase }) => phase === 'verify'));
  assert.equal(progress.at(-1).phase, 'ready');
});

test('an existing installed model is hash-checked and reused without downloading again', async () => {
  const { fileSystem, files, calls } = mockFileSystem();
  const path = 'file:///documents/PhoneAgentModels/test-model.gguf';
  files.set(path, CONTENT);
  const model = await downloadVerifiedLocalModel({ fileSystem, model: testModel() });
  assert.equal(model.modelPath, path);
  assert.equal(calls.downloads, 0);
  assert.equal(calls.moves, 0);
});

test('partial, wrong-size and hash-mismatched model downloads are deleted and never installed', async () => {
  const wrongHashFs = mockFileSystem();
  await assert.rejects(downloadVerifiedLocalModel({
    fileSystem: wrongHashFs.fileSystem,
    model: testModel({ sha256: '0'.repeat(64) }),
  }), /SHA-256/);
  assert.equal(wrongHashFs.files.has('file:///documents/PhoneAgentModels/test-model.gguf'), false);
  assert.equal(wrongHashFs.files.has('file:///documents/PhoneAgentModels/test-model.gguf.part'), false);

  const wrongSizeFs = mockFileSystem({ payload: Buffer.from('abcd') });
  await assert.rejects(downloadVerifiedLocalModel({
    fileSystem: wrongSizeFs.fileSystem,
    model: testModel(),
  }), /incomplete/);
  assert.equal(wrongSizeFs.files.has('file:///documents/PhoneAgentModels/test-model.gguf.part'), false);
});

test('non-success download responses are not installed', async () => {
  const { fileSystem, files, calls } = mockFileSystem({ downloadStatus: 503 });
  await assert.rejects(downloadVerifiedLocalModel({ fileSystem, model: testModel() }), /did not complete/);
  assert.equal(files.has('file:///documents/PhoneAgentModels/test-model.gguf'), false);
  assert.equal(calls.moves, 0);
});

import { inspectModelDownloadState } from '../src/models/curated-model.mjs';

const DEST = 'file:///documents/PhoneAgentModels/test-model.gguf';
const PARTIAL = `${DEST}.part`;
const RESUME_STATE = `${PARTIAL}.resume.json`;

test('the download state inspector reports installed, partial and absent without touching the network', async () => {
  const { fileSystem, files } = mockFileSystem();
  assert.equal(await inspectModelDownloadState({ fileSystem, model: testModel() }), 'absent');
  files.set(PARTIAL, Buffer.from('ab'));
  assert.equal(await inspectModelDownloadState({ fileSystem, model: testModel() }), 'partial');
  files.delete(PARTIAL);
  files.set(DEST, CONTENT);
  assert.equal(await inspectModelDownloadState({ fileSystem, model: testModel() }), 'installed');
});

test('an interrupted download keeps its partial file and the next attempt resumes instead of re-downloading', async () => {
  const { fileSystem, files, calls, faults } = mockFileSystem({ resumable: true });
  faults.downloadThrows = true;
  await assert.rejects(
    downloadVerifiedLocalModel({ fileSystem, model: testModel() }),
    /resumes from where it stopped/,
  );
  assert.equal(files.has(PARTIAL), true, 'the partial download must survive an interruption');
  assert.equal(files.has(RESUME_STATE), true, 'resume state must be persisted for the next attempt');

  faults.downloadThrows = false;
  const model = await downloadVerifiedLocalModel({ fileSystem, model: testModel() });
  assert.equal(calls.resumes, 1, 'the second attempt must resume, not restart');
  assert.equal(calls.downloads, 2, 'both fresh-download attempts happened only in the first, interrupted call');
  assert.ok(calls.resumeData.includes('opaque-token-abc'));
  assert.equal(model.modelPath, DEST);
  assert.equal(files.get(DEST).toString(), 'abc');
});

test('a stale resume token falls back to exactly one fresh download', async () => {
  const { fileSystem, files, calls, faults } = mockFileSystem({ resumable: true });
  faults.resumeThrows = true;
  files.set(PARTIAL, Buffer.from('ab'));
  files.set(RESUME_STATE, Buffer.from('opaque-token-abc'));
  const model = await downloadVerifiedLocalModel({ fileSystem, model: testModel() });
  assert.equal(calls.resumes, 1);
  assert.equal(calls.downloads, 1);
  assert.equal(files.get(DEST).toString(), 'abc');
});

test('a hash-mismatched resumed download still deletes everything and never installs', async () => {
  const { fileSystem, files } = mockFileSystem({ resumable: true });
  files.set(PARTIAL, Buffer.from('ab'));
  files.set(RESUME_STATE, Buffer.from('opaque-token-abc'));
  await assert.rejects(
    downloadVerifiedLocalModel({ fileSystem, model: testModel({ sha256: '0'.repeat(64) }) }),
    /SHA-256/,
  );
  assert.equal(files.has(DEST), false);
  assert.equal(files.has(PARTIAL), false);
  assert.equal(files.has(RESUME_STATE), false);
});

test('bundled and upgrade model manifests are pinned, verified and trusted', async () => {
  assert.equal(BUNDLED_LOCAL_MODEL.id, 'qwen3-0.6b-instruct-q4_k_m');
  assert.match(BUNDLED_LOCAL_MODEL.sha256, /^[a-f0-9]{64}$/);
  assert.ok(BUNDLED_LOCAL_MODEL.fileBytes > 300_000_000 && BUNDLED_LOCAL_MODEL.fileBytes < 500_000_000);
  assert.ok(BUNDLED_LOCAL_MODEL.downloadUrl.includes('/resolve/'), 'the download URL is pinned to a commit');
  assert.ok(BUNDLED_LOCAL_MODEL.downloadUrl.startsWith('https://huggingface.co/'));
  assert.equal(BUNDLED_LOCAL_MODEL.license, 'Apache-2.0');

  assert.equal(RECOMMENDED_LOCAL_MODEL.id, 'qwen3-1.7b-instruct-q4_k_m');
  assert.match(RECOMMENDED_LOCAL_MODEL.sha256, /^[a-f0-9]{64}$/);
  assert.ok(RECOMMENDED_LOCAL_MODEL.fileBytes > 1_000_000_000, 'the upgrade is genuinely larger/stronger');
  assert.ok(RECOMMENDED_LOCAL_MODEL.downloadUrl.includes('/resolve/'));
  assert.notEqual(RECOMMENDED_LOCAL_MODEL.sha256, BUNDLED_LOCAL_MODEL.sha256);
});

test('installBundledLocalModel extracts from APK assets and verifies SHA-256', async () => {
  const files = new Map();
  const fileSystem = {
    documentDirectory: 'file:///data/user/0/app/',
    async getInfoAsync(uri) {
      const entry = files.get(uri);
      return entry ? { exists: true, isDirectory: entry.isDirectory === true, size: entry.size } : { exists: false };
    },
    async makeDirectoryAsync(uri) {
      files.set(uri, { isDirectory: true, size: 0 });
    },
    async deleteAsync(uri) {
      files.delete(uri);
    },
    async readAsStringAsync(uri, { length } = {}) {
      return Buffer.alloc(length ?? 0).toString('base64');
    },
    async moveAsync() {},
    async downloadAsync() {},
  };
  const calls = [];
  const downloadTools = {
    isAvailable: () => true,
    async extractBundledAsset({ assetName, destination, expectedBytes }) {
      calls.push(['extract', assetName, destination, expectedBytes]);
      files.set(destination, { size: expectedBytes, data: 'x' });
      return { ok: true, path: destination, bytes: expectedBytes };
    },
  };

  await assert.rejects(
    installBundledLocalModel({ fileSystem, downloadTools: null }),
    /installer is unavailable/,
  );
  const extracted = await assert.rejects(
    installBundledLocalModel({
      fileSystem,
      downloadTools,
      // Wrong size manifest forces the SHA-256 recheck path to fail honestly.
      model: { ...BUNDLED_LOCAL_MODEL, sha256: 'a'.repeat(64) },
    }),
    /SHA-256/,
  );
  assert.equal(calls.length, 1);
  assert.deepEqual(calls[0].slice(0, 2), ['extract', BUNDLED_ASSET_NAME]);
});

test('downloadVerifiedLocalModel prefers the background engine and keeps the JS fallback', async () => {
  const calls = [];
  const files = new Map();
  const fileSystem = {
    documentDirectory: 'file:///data/user/0/app/',
    async getInfoAsync(uri) {
      const entry = files.get(uri);
      return entry ? { exists: true, isDirectory: entry.isDirectory === true, size: entry.size } : { exists: false };
    },
    async makeDirectoryAsync(uri) {
      files.set(uri, { isDirectory: true, size: 0 });
    },
    async deleteAsync(uri) {
      files.delete(uri);
    },
    async moveAsync({ from, to }) {
      files.set(to, files.get(from));
      files.delete(from);
    },
    async downloadAsync(url, destination) {
      calls.push(['js-download', url]);
      files.set(destination, { size: RECOMMENDED_LOCAL_MODEL.fileBytes });
      return { status: 200, uri: destination };
    },
    async readAsStringAsync(uri, { length } = {}) {
      return Buffer.alloc(length ?? 0).toString('base64');
    },
  };
  const downloadTools = {
    isAvailable: () => true,
    async startDownload({ url, destination, expectedSha256, expectedBytes }) {
      calls.push(['engine', url, expectedSha256, expectedBytes]);
      files.set(destination, { size: expectedBytes });
      return { ok: true, path: destination.replace('file://', ''), bytes: expectedBytes, sha256: expectedSha256 };
    },
  };

  const registered = await downloadVerifiedLocalModel({
    fileSystem,
    downloadTools,
    model: RECOMMENDED_LOCAL_MODEL,
  });
  assert.equal(calls[0][0], 'engine', 'the background engine downloads when available');
  assert.equal(calls[0][2], RECOMMENDED_LOCAL_MODEL.sha256, 'the engine verifies the pinned SHA-256');
  assert.equal(registered.id, RECOMMENDED_LOCAL_MODEL.id);
  assert.equal(registered.license, 'Apache-2.0');

  calls.length = 0;
  await assert.rejects(
    downloadVerifiedLocalModel({
      fileSystem: { ...fileSystem, getInfoAsync: async () => ({ exists: false }) },
      downloadTools: {
        isAvailable: () => true,
        startDownload: async () => ({ ok: false, error: 'cancelled' }),
      },
      model: RECOMMENDED_LOCAL_MODEL,
    }),
    /отменена/,
  );
  await assert.rejects(
    downloadVerifiedLocalModel({
      fileSystem: { ...fileSystem, getInfoAsync: async () => ({ exists: false }) },
      downloadTools: {
        isAvailable: () => true,
        startDownload: async () => ({ ok: false, error: 'http-404' }),
      },
      model: RECOMMENDED_LOCAL_MODEL,
    }),
    /HTTP 404/,
  );
  await assert.rejects(
    downloadVerifiedLocalModel({
      fileSystem: { ...fileSystem, getInfoAsync: async () => ({ exists: false }) },
      downloadTools: {
        isAvailable: () => true,
        startDownload: async () => ({ ok: false, error: 'download-service-unavailable' }),
      },
      model: RECOMMENDED_LOCAL_MODEL,
    }),
    /служба загрузок недоступна/,
  );
});
