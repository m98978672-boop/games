import test from 'node:test';
import assert from 'node:assert/strict';
import configFactory from '../app.config.js';

function withReleaseTag(tag, run) {
  const previousTag = process.env.EXPO_PUBLIC_PHONE_AGENT_RELEASE_TAG;
  if (tag === null) delete process.env.EXPO_PUBLIC_PHONE_AGENT_RELEASE_TAG;
  else process.env.EXPO_PUBLIC_PHONE_AGENT_RELEASE_TAG = tag;
  try {
    return run();
  } finally {
    if (previousTag === undefined) delete process.env.EXPO_PUBLIC_PHONE_AGENT_RELEASE_TAG;
    else process.env.EXPO_PUBLIC_PHONE_AGENT_RELEASE_TAG = previousTag;
  }
}

function resolveConfig(tag) {
  return withReleaseTag(tag, () => configFactory({
    config: { android: { package: 'com.anonymous.phoneagent', versionCode: 1 } },
  }));
}

test('derives strictly increasing Android version codes from release runs and retries', () => {
  const codes = [
    resolveConfig('phone-agent-preview-10-1').android.versionCode,
    resolveConfig('phone-agent-preview-10-2').android.versionCode,
    resolveConfig('phone-agent-preview-11-1').android.versionCode,
  ];
  assert.deepEqual(codes, [10_001, 10_002, 11_001]);
  assert.ok(codes[0] < codes[1] && codes[1] < codes[2]);
});

test('defaults local builds to versionCode 1 and rejects malformed preview tags', () => {
  assert.equal(resolveConfig(null).android.versionCode, 1);
  assert.throws(() => resolveConfig('phone-agent-preview-1'), /must use phone-agent-preview/);
  assert.throws(() => resolveConfig('phone-agent-preview-1-0'), /valid Android versionCode/);
  assert.throws(() => resolveConfig('phone-agent-preview-10-1000'), /valid Android versionCode/);
});

test('rejects preview tags that overflow Android versionCode', () => {
  assert.throws(() => resolveConfig('phone-agent-preview-2100001-1'), /valid Android versionCode/);
});
