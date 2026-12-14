import test from 'node:test';
import assert from 'node:assert/strict';
import {
  createDeviceIntentActionWorker,
  describeDeviceAction,
  DEVICE_ACTIONS_SYSTEM_PROMPT,
  INTENT_ACTION_IDS,
  parseDeviceActionFromReply,
  SETTINGS_PANELS,
  validateDeviceActionSpec,
} from '../src/device/intent-actions.mjs';

test('every allowlisted device action validates and normalizes its parameters', () => {
  assert.deepEqual(validateDeviceActionSpec({ action: 'open_url', url: 'https://example.com/x' }), {
    action: 'open_url',
    params: { url: 'https://example.com/x' },
  });
  assert.deepEqual(validateDeviceActionSpec({ action: 'open_app', package: 'com.android.settings' }), {
    action: 'open_app',
    params: { package: 'com.android.settings' },
  });
  assert.deepEqual(validateDeviceActionSpec({ action: 'open_settings', panel: 'wifi' }), {
    action: 'open_settings',
    params: { panel: 'wifi' },
  });
  assert.deepEqual(validateDeviceActionSpec({ action: 'dial', number: '+31612345678' }), {
    action: 'dial',
    params: { number: '+31612345678' },
  });
  assert.deepEqual(validateDeviceActionSpec({ action: 'set_alarm', time: '7:05', label: 'Подъём' }), {
    action: 'set_alarm',
    params: { hour: 7, minute: 5, label: 'Подъём' },
  });
  const event = validateDeviceActionSpec({
    action: 'add_calendar_event',
    title: 'Встреча',
    begin: '2026-12-14T10:00:00Z',
    end: '2026-12-14T11:00:00Z',
  });
  assert.equal(event.params.title, 'Встреча');
  assert.equal(event.params.endMs - event.params.beginMs, 3_600_000);
});

test('malformed or unknown device actions are rejected before anything is queued', () => {
  assert.throws(() => validateDeviceActionSpec(null), /action object/);
  assert.throws(() => validateDeviceActionSpec({ action: 'wipe_phone' }), /Unsupported device action/);
  assert.throws(() => validateDeviceActionSpec({ action: 'open_url', url: 'http://insecure.example' }), /HTTPS/);
  assert.throws(() => validateDeviceActionSpec({ action: 'open_url', url: 'https://user:pass@example.com' }), /HTTPS/);
  assert.throws(() => validateDeviceActionSpec({ action: 'open_app', package: 'no dots allowed' }), /application id/);
  assert.throws(() => validateDeviceActionSpec({ action: 'open_settings', panel: 'camera' }), /panel must be one of/);
  assert.throws(() => validateDeviceActionSpec({ action: 'dial', number: 'call me maybe' }), /digits/);
  assert.throws(() => validateDeviceActionSpec({ action: 'set_alarm', time: '25:99' }), /07:30/);
  assert.throws(() => validateDeviceActionSpec({ action: 'add_calendar_event', title: 'X', begin: 'later', end: 'never' }), /valid dates/);
  assert.ok(INTENT_ACTION_IDS.every((id) => !['share_text'].includes(id)));
  assert.ok(Object.keys(SETTINGS_PANELS).includes('wifi'));
});

test('device-action requests are extracted from model replies and stripped from the shown text', () => {
  const reply = 'Хорошо, открываю настройки Wi-Fi.\n```device-action\n{"action":"open_settings","panel":"wifi"}\n```';
  const parsed = parseDeviceActionFromReply(reply);
  assert.equal(parsed.text, 'Хорошо, открываю настройки Wi-Fi.');
  assert.deepEqual(parsed.spec, { action: 'open_settings', params: { panel: 'wifi' } });
  assert.equal(parsed.description, describeDeviceAction(parsed.spec));

  assert.equal(parseDeviceActionFromReply('Просто текст').spec, null);
  assert.equal(parseDeviceActionFromReply('```device-action\n{not json}\n```').spec, null);
  assert.equal(parseDeviceActionFromReply('```device-action\n{"action":"reboot"}\n```').spec, null);
});

test('the intent worker executes only confirmed, allowlisted actions and opens the right system intent', async () => {
  const launches = [];
  const worker = createDeviceIntentActionWorker({
    intentLauncher: { startActivityAsync: async (action, params) => launches.push({ action, params }) },
    linking: { openURL: async () => {} },
  });

  await assert.rejects(
    worker.executor.execute({ kind: 'native-action', actionId: 'open_settings', dataClass: 'local-only', userConfirmed: false, payload: { panel: 'wifi' } }),
    /explicit confirmation/,
  );
  await assert.rejects(
    worker.executor.execute({ kind: 'native-action', actionId: 'share_text', dataClass: 'local-only', userConfirmed: true, payload: { message: 'hi' } }),
    /allowlisted/,
  );

  const result = await worker.executor.execute({
    kind: 'native-action',
    actionId: 'open_settings',
    dataClass: 'local-only',
    userConfirmed: true,
    payload: { panel: 'wifi' },
  });
  assert.equal(result.status, 'device-action-opened');
  assert.deepEqual(launches[0], { action: 'android.settings.WIFI_SETTINGS', params: undefined });

  await worker.executor.execute({
    kind: 'native-action',
    actionId: 'dial',
    dataClass: 'local-only',
    userConfirmed: true,
    payload: { number: '+31612345678' },
  });
  assert.deepEqual(launches[1], {
    action: 'android.intent.action.DIAL',
    params: { data: 'tel:+31612345678' },
  });
});

test('a failing system intent never pretends the action ran', async () => {
  const worker = createDeviceIntentActionWorker({
    intentLauncher: {
      startActivityAsync: async () => { throw new Error('no activity'); },
    },
    linking: { openURL: async () => {} },
  });
  await assert.rejects(
    worker.executor.execute({
      kind: 'native-action',
      actionId: 'open_url',
      dataClass: 'local-only',
      userConfirmed: true,
      payload: { url: 'https://example.com' },
    }),
    /could not be opened/,
  );
});

test('validateDeviceActionSpec accepts flat and normalized shapes', () => {
  const flat = validateDeviceActionSpec({ action: 'open_settings', panel: 'wifi' });
  assert.equal(flat.action, 'open_settings');
  assert.deepEqual(flat.params, { panel: 'wifi' });
  const nested = validateDeviceActionSpec({ action: 'open_settings', params: { panel: 'wifi' } });
  assert.deepEqual(nested, flat);
  assert.throws(() => validateDeviceActionSpec({ action: 'share_text', message: 'hi' }), /Unsupported device action/);
});

test('device actions system prompt teaches the fenced proposal contract', () => {
  assert.ok(DEVICE_ACTIONS_SYSTEM_PROMPT.includes('```device-action'));
  assert.ok(DEVICE_ACTIONS_SYSTEM_PROMPT.includes('"action":"open_settings"'));
  assert.ok(DEVICE_ACTIONS_SYSTEM_PROMPT.includes('confirm'));
  for (const id of INTENT_ACTION_IDS) {
    assert.ok(DEVICE_ACTIONS_SYSTEM_PROMPT.includes(id), `prompt must document ${id}`);
  }
});
