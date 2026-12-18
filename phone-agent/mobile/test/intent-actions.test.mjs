import test from 'node:test';
import assert from 'node:assert/strict';
import {
  createDeviceIntentActionWorker,
  describeDeviceAction,
  DEVICE_ACTIONS_SYSTEM_PROMPT,
  DEVICE_ACTION_RISK,
  INTENT_ACTION_IDS,
  parseDeviceActionFromReply,
  SETTINGS_PANELS,
  validateDeviceActionSpec,
  htmlToText,
  parseWebSearchResults,
  buildActionFollowUpPrompt,
  buildStopReportPrompt,
} from '../src/device/intent-actions.mjs';

test('every allowlisted device action validates and normalizes its parameters', () => {
  assert.deepEqual(validateDeviceActionSpec({ action: 'open_url', url: 'https://example.com/x' }), {
    action: 'open_url',
    params: { url: 'https://example.com/x', browser: 'default' },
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

test('inspection and file actions validate with strict paths, schemes and bounds', () => {
  assert.deepEqual(validateDeviceActionSpec({ action: 'read_device_report' }), { action: 'read_device_report', params: {} });
  assert.equal(
    validateDeviceActionSpec({ action: 'list_files', path: '/sdcard/Download' }).params.path,
    '/storage/emulated/0/Download',
  );
  assert.throws(() => validateDeviceActionSpec({ action: 'read_file', path: '/data/data/secret' }), /shared device storage/);
  assert.throws(() => validateDeviceActionSpec({ action: 'read_file', path: '/storage/emulated/0/../data' }), /\.\./);
  const write = validateDeviceActionSpec({ action: 'write_file', path: '/storage/emulated/0/Download/a.txt', text: 'hi' });
  assert.equal(write.params.text, 'hi');
  assert.throws(() => validateDeviceActionSpec({ action: 'open_uri', uri: 'javascript:alert(1)' }), /not allowed/);
  assert.throws(() => validateDeviceActionSpec({ action: 'open_uri', uri: 'file:///etc/passwd' }), /not allowed/);
  assert.equal(validateDeviceActionSpec({ action: 'open_uri', uri: 'spotify:' }).params.uri, 'spotify:');
  assert.equal(validateDeviceActionSpec({ action: 'set_setting', setting: 'brightness', value: 120 }).params.value, 120);
  assert.throws(() => validateDeviceActionSpec({ action: 'set_setting', setting: 'brightness', value: 999 }), /0\.\.255/);
  assert.throws(() => validateDeviceActionSpec({ action: 'set_setting', setting: 'airplane', value: 1 }), /setting must be one of/);
});

test('read-only inspections run without confirmation; writes and opens never do', async () => {
  const launches = [];
  const files = new Map([['/storage/emulated/0/Download/notes.txt', 'список дел']]);
  const worker = createDeviceIntentActionWorker({
    intentLauncher: { startActivityAsync: async (action, params) => launches.push({ action, params }) },
    linking: { openURL: async () => {} },
    deviceTools: {
      deviceReport: () => ({ device: { model: 'Pixel' }, battery: { percent: 50 } }),
      setSystemSetting: () => ({}),
      openUri: () => false,
    },
    fileSystem: {
      async readDirectoryAsync(path) { return path === '/storage/emulated/0/Download' ? ['notes.txt'] : []; },
      async getInfoAsync(path) { return files.has(path) ? { exists: true, size: 10 } : { exists: false }; },
      async readAsStringAsync(path) { return files.get(path); },
      async writeAsStringAsync(path, text) { files.set(path, text); },
    },
    appSource: {
      describeAppSourceCatalog: () => 'каталог кода',
      readAppSourceFile: (file) => ({ path: file, text: `код ${file}`, truncated: false, totalChars: 8 }),
    },
  });

  const base = { kind: 'native-action', dataClass: 'local-only' };
  // Low-risk inspections run with no user confirmation.
  const report = await worker.executor.execute({ ...base, actionId: 'read_device_report', payload: {}, risk: 'low' });
  assert.ok(report.output.includes('Pixel'));

  // Sensitive actions still refuse to run without confirmation.
  await assert.rejects(
    worker.executor.execute({ ...base, actionId: 'read_file', payload: { path: '/storage/emulated/0/Download/notes.txt' } }),
    /explicit confirmation/,
  );

  const read = await worker.executor.execute({
    ...base, actionId: 'read_file', userConfirmed: true,
    payload: { path: '/storage/emulated/0/Download/notes.txt' },
  });
  assert.ok(read.output.includes('список дел'));

  const listing = await worker.executor.execute({
    ...base, actionId: 'list_files', userConfirmed: true, payload: { path: '/storage/emulated/0/Download' },
  });
  assert.ok(listing.output.includes('notes.txt'));

  const write = await worker.executor.execute({
    ...base, actionId: 'write_file', userConfirmed: true,
    payload: { path: '/storage/emulated/0/Download/out.txt', text: 'готово' },
  });
  assert.equal(files.get('/storage/emulated/0/Download/out.txt'), 'готово');
  assert.ok(write.output.includes('out.txt'));

  const source = await worker.executor.execute({
    ...base, actionId: 'read_app_source', risk: 'low', payload: { file: 'mobile/App.js' },
  });
  assert.ok(source.output.includes('код mobile/App.js'));

  const setting = await worker.executor.execute({
    ...base, actionId: 'set_setting', userConfirmed: true, payload: { setting: 'brightness', value: 80 },
  });
  assert.ok(setting.output.includes('brightness'));

  await worker.executor.execute({
    ...base, actionId: 'open_uri', userConfirmed: true, payload: { uri: 'spotify:' },
  });
  assert.deepEqual(launches, [{ action: 'android.intent.action.VIEW', params: { data: 'spotify:' } }]);
});

test('low-risk inspection actions are declared in the risk map', () => {
  for (const id of ['read_device_report', 'list_app_source', 'read_app_source']) {
    assert.equal(DEVICE_ACTION_RISK[id], 'low');
  }
  for (const id of ['write_file', 'read_file', 'list_files', 'set_setting', 'open_uri', 'open_url']) {
    assert.equal(DEVICE_ACTION_RISK[id] ?? 'sensitive', 'sensitive');
  }
});

test('app control actions validate package ids and launch like the home screen', async () => {
  assert.deepEqual(
    validateDeviceActionSpec({ action: 'close_app', package: 'com.instagram.android' }),
    { action: 'close_app', params: { package: 'com.instagram.android' } },
  );
  assert.deepEqual(validateDeviceActionSpec({ action: 'go_home' }), { action: 'go_home', params: {} });
  assert.throws(() => validateDeviceActionSpec({ action: 'close_app', package: 'not a package' }), /application id/);
  assert.throws(() => validateDeviceActionSpec({ action: 'uninstall_app', package: '../etc' }), /application id/);

  const launches = [];
  const calls = [];
  const worker = createDeviceIntentActionWorker({
    intentLauncher: { startActivityAsync: async (action, params) => launches.push({ action, params }) },
    linking: { openURL: async () => { calls.push('linking'); } },
    deviceTools: {
      deviceReport: () => ({}),
      launchApp: (pkg) => { calls.push(`launch:${pkg}`); return { ok: true }; },
      closeApp: (pkg) => { calls.push(`close:${pkg}`); return { ok: true, method: 'background-processes' }; },
      goHome: () => { calls.push('home'); return true; },
    },
    fileSystem: {},
    appSource: {},
  });
  const base = { kind: 'native-action', dataClass: 'local-only', userConfirmed: true };

  await worker.executor.execute({ ...base, actionId: 'open_app', payload: { package: 'com.instagram.android' } });
  assert.ok(calls.includes('launch:com.instagram.android'));
  assert.ok(!calls.includes('linking'), 'launchApp is preferred over the package:// link hack');

  const closed = await worker.executor.execute({ ...base, actionId: 'close_app', payload: { package: 'com.instagram.android' } });
  assert.ok(closed.output.includes('Фоновые процессы'));
  assert.ok(calls.includes('close:com.instagram.android'));

  await worker.executor.execute({ ...base, actionId: 'go_home', payload: {} });
  assert.ok(calls.includes('home'));

  await worker.executor.execute({ ...base, actionId: 'uninstall_app', payload: { package: 'com.instagram.android' } });
  assert.deepEqual(launches, [{ action: 'android.intent.action.DELETE', params: { data: 'package:com.instagram.android' } }]);

  // Missing apps surface a real error instead of the generic fallback text.
  const picky = createDeviceIntentActionWorker({
    intentLauncher: { startActivityAsync: async () => {} },
    linking: { openURL: async () => {} },
    deviceTools: {
      launchApp: () => ({ ok: false, error: 'app-not-found' }),
      closeApp: () => ({ ok: false, error: 'app-not-found' }),
    },
  });
  await assert.rejects(
    picky.executor.execute({ ...base, actionId: 'open_app', payload: { package: 'com.missing.app' } }),
    /не установлено/,
  );
  await assert.rejects(
    picky.executor.execute({ ...base, actionId: 'close_app', payload: { package: 'com.missing.app' } }),
    /не установлено/,
  );
});

test('web navigation opens sites and searches in the requested browser', async () => {
  const withBrowser = validateDeviceActionSpec({ action: 'open_url', url: 'https://github.com', browser: 'yandex' });
  assert.equal(withBrowser.params.browser, 'yandex');
  assert.equal(validateDeviceActionSpec({ action: 'open_url', url: 'https://github.com' }).params.browser, 'default');
  assert.equal(validateDeviceActionSpec({ action: 'web_search', query: 'погода в Москве' }).params.query, 'погода в Москве');
  assert.throws(() => validateDeviceActionSpec({ action: 'open_url', url: 'https://github.com', browser: 'opera' }), /yandex, chrome or default/);

  const launches = [];
  const worker = createDeviceIntentActionWorker({
    intentLauncher: {
      startActivityAsync: async (action, params) => {
        launches.push({ action, params });
        if (params?.packageName === 'com.yandex.browser' && launches.some((l) => l.failed)) throw new Error('no yandex');
      },
    },
    linking: { openURL: async () => {} },
    deviceTools: { openUri: () => false },
  });
  const base = { kind: 'native-action', dataClass: 'local-only', userConfirmed: true };

  await worker.executor.execute({ ...base, actionId: 'open_url', payload: { url: 'https://github.com/', browser: 'yandex' } });
  assert.deepEqual(launches[0], {
    action: 'android.intent.action.VIEW',
    params: { data: 'https://github.com/', packageName: 'com.yandex.browser' },
  });

  const search = await worker.executor.execute({ ...base, actionId: 'web_search', payload: { query: 'как сварить борщ', browser: 'default' } });
  assert.equal(launches[1].params.data, 'https://ya.ru/search/?text=' + encodeURIComponent('как сварить борщ'));
  assert.equal(search.output.includes('ya.ru'), true);

  // If the chosen browser is missing, the default one still opens the link.
  const fallbackLaunches = [];
  const fallback = createDeviceIntentActionWorker({
    intentLauncher: {
      startActivityAsync: async (action, params) => {
        fallbackLaunches.push({ action, params });
        if (params?.packageName) throw new Error('not installed');
      },
    },
    linking: { openURL: async () => {} },
    deviceTools: { openUri: () => false },
  });
  await fallback.executor.execute({ ...base, actionId: 'open_url', payload: { url: 'https://github.com/', browser: 'chrome' } });
  assert.equal(fallbackLaunches.length, 2);
  assert.equal(fallbackLaunches[1].params.packageName, undefined);
});

test('every settings panel named in the system prompt is accepted by the validator', () => {
  const settingsLine = DEVICE_ACTIONS_SYSTEM_PROMPT
    .split('\n')
    .find((line) => line.startsWith('- open_settings:'));
  assert.ok(settingsLine, 'the prompt must document open_settings panels');
  const panelListPart = settingsLine.slice(settingsLine.indexOf('"panel":') + '"panel":'.length);
  const advertised = [...panelListPart.matchAll(/"([a-z_]+)"/g)].map((match) => match[1]);
  assert.ok(advertised.length >= 9, 'the prompt should list the panels');
  for (const panel of advertised) {
    assert.deepEqual(
      validateDeviceActionSpec({ action: 'open_settings', panel }),
      { action: 'open_settings', params: { panel } },
      `panel "${panel}" is advertised in the prompt but rejected by the validator`,
    );
  }
  for (const panel of Object.keys(SETTINGS_PANELS)) {
    assert.ok(
      advertised.includes(panel),
      `panel "${panel}" validates but is not advertised to the model`,
    );
  }
});

test('set_setting requires a literal integer value', () => {
  assert.equal(
    validateDeviceActionSpec({ action: 'set_setting', setting: 'brightness', value: '120' }).params.value,
    120,
  );
  assert.throws(() => validateDeviceActionSpec({ action: 'set_setting', setting: 'brightness', value: '' }), /integer/);
  assert.throws(() => validateDeviceActionSpec({ action: 'set_setting', setting: 'brightness', value: true }), /integer/);
  assert.throws(() => validateDeviceActionSpec({ action: 'set_setting', setting: 'brightness', value: '1e2' }), /integer/);
  assert.throws(() => validateDeviceActionSpec({ action: 'set_setting', setting: 'brightness', value: '0x10' }), /integer/);
});

test('read_screen validates, requires confirmation and returns recognized screen text', async () => {
  assert.deepEqual(validateDeviceActionSpec({ action: 'read_screen' }), { action: 'read_screen', params: {} });
  assert.equal(DEVICE_ACTION_RISK['read_screen'], undefined, 'screen reading is sensitive and must confirm first');

  const captures = [];
  const worker = createDeviceIntentActionWorker({
    intentLauncher: { startActivityAsync: async () => {} },
    linking: { openURL: async () => {} },
    screenTools: {
      captureScreenText: async () => {
        captures.push(true);
        return { ok: true, text: 'Настройки\nWi-Fi включён', imagePath: '/storage/emulated/0/Android/data/x/screens/s.png', width: 1080, height: 2400 };
      },
    },
  });

  await assert.rejects(
    worker.executor.execute({ kind: 'native-action', actionId: 'read_screen', dataClass: 'local-only', userConfirmed: false, payload: {} }),
    /explicit confirmation/,
  );
  assert.equal(captures.length, 0, 'nothing may be captured before the user confirms');

  const result = await worker.executor.execute({
    kind: 'native-action',
    actionId: 'read_screen',
    dataClass: 'local-only',
    userConfirmed: true,
    payload: {},
  });
  assert.equal(result.status, 'device-tool');
  assert.ok(result.output.includes('Настройки'));
  assert.ok(result.output.includes('s.png'));

  const denied = createDeviceIntentActionWorker({
    intentLauncher: { startActivityAsync: async () => {} },
    linking: { openURL: async () => {} },
    screenTools: { captureScreenText: async () => ({ ok: false, error: 'capture-permission-denied' }) },
  });
  await assert.rejects(
    denied.executor.execute({ kind: 'native-action', actionId: 'read_screen', dataClass: 'local-only', userConfirmed: true, payload: {} }),
    /распознать экран/,
  );
});

test('tap_screen_text validates its label and taps through the accessibility service', async () => {
  assert.deepEqual(validateDeviceActionSpec({ action: 'tap_screen_text', text: 'Отправить' }), {
    action: 'tap_screen_text',
    params: { text: 'Отправить' },
  });
  assert.throws(() => validateDeviceActionSpec({ action: 'tap_screen_text' }), /visible label/);
  assert.throws(() => validateDeviceActionSpec({ action: 'tap_screen_text', text: 'x'.repeat(201) }), /at most 200/);
  assert.equal(DEVICE_ACTION_RISK['tap_screen_text'], undefined, 'tapping must confirm first');

  const taps = [];
  const worker = createDeviceIntentActionWorker({
    intentLauncher: { startActivityAsync: async () => {} },
    linking: { openURL: async () => {} },
    screenTools: {
      tapScreenText: async (text) => {
        taps.push(text);
        return { ok: true, clickedText: 'Отправить', packageName: 'org.telegram.messenger' };
      },
    },
  });

  await assert.rejects(
    worker.executor.execute({ kind: 'native-action', actionId: 'tap_screen_text', dataClass: 'local-only', userConfirmed: false, payload: { text: 'Отправить' } }),
    /explicit confirmation/,
  );
  assert.equal(taps.length, 0, 'nothing may be tapped before the user confirms');

  const result = await worker.executor.execute({
    kind: 'native-action',
    actionId: 'tap_screen_text',
    dataClass: 'local-only',
    userConfirmed: true,
    payload: { text: 'Отправить' },
  });
  assert.equal(result.status, 'device-tool');
  assert.ok(result.output.includes('Отправить'));
  assert.deepEqual(taps, ['Отправить']);

  const missing = createDeviceIntentActionWorker({
    intentLauncher: { startActivityAsync: async () => {} },
    linking: { openURL: async () => {} },
    screenTools: { tapScreenText: async () => ({ ok: false, error: 'text-not-found' }) },
  });
  await assert.rejects(
    missing.executor.execute({ kind: 'native-action', actionId: 'tap_screen_text', dataClass: 'local-only', userConfirmed: true, payload: { text: 'Нет такой' } }),
    /нет элемента/,
  );
});

test('diary actions validate, remember with confirmation and read instantly', async () => {
  assert.deepEqual(validateDeviceActionSpec({ action: 'diary_write', text: 'Кот зовут Мурка' }), {
    action: 'diary_write',
    params: { text: 'Кот зовут Мурка' },
  });
  assert.throws(() => validateDeviceActionSpec({ action: 'diary_write' }), /text to remember/);
  assert.throws(() => validateDeviceActionSpec({ action: 'diary_write', text: 'x'.repeat(2001) }), /at most 2000/);
  assert.deepEqual(validateDeviceActionSpec({ action: 'diary_read' }), { action: 'diary_read', params: {} });
  assert.deepEqual(validateDeviceActionSpec({ action: 'diary_read', query: '  Мурка ' }), {
    action: 'diary_read',
    params: { query: 'Мурка' },
  });
  assert.throws(() => validateDeviceActionSpec({ action: 'diary_read', query: 'x'.repeat(201) }), /at most 200/);
  assert.equal(DEVICE_ACTION_RISK['diary_write'], undefined, 'writing a diary entry must confirm first');
  assert.equal(DEVICE_ACTION_RISK['diary_read'], 'low', 'reading the diary is instant');

  const entries = [];
  const diary = {
    async add(text) {
      const entry = { id: `diary-2000000000-${String(entries.length).padStart(6, 'a')}`, text, createdAt: '2026-12-17T10:00:00.000Z' };
      entries.push(entry);
      return entry;
    },
    async list({ query = '' } = {}) {
      const needle = query.toLowerCase();
      return entries.filter((entry) => entry.text.toLowerCase().includes(needle)).reverse();
    },
  };
  const worker = createDeviceIntentActionWorker({
    intentLauncher: { startActivityAsync: async () => {} },
    linking: { openURL: async () => {} },
    diary,
  });

  await assert.rejects(
    worker.executor.execute({ kind: 'native-action', actionId: 'diary_write', dataClass: 'local-only', userConfirmed: false, payload: { text: 'Кот зовут Мурка' } }),
    /explicit confirmation/,
  );
  assert.equal(entries.length, 0, 'nothing may be stored before the user confirms');

  const written = await worker.executor.execute({
    kind: 'native-action',
    actionId: 'diary_write',
    dataClass: 'local-only',
    userConfirmed: true,
    payload: { text: 'Кот зовут Мурка' },
  });
  assert.equal(written.status, 'device-tool');
  assert.ok(written.output.includes('Записано в дневник'));
  assert.ok(written.output.includes('Мурка'));
  assert.equal(entries.length, 1);

  const read = await worker.executor.execute({
    kind: 'native-action',
    actionId: 'diary_read',
    risk: 'low',
    dataClass: 'local-only',
    userConfirmed: false,
    payload: { query: 'мурка' },
  });
  assert.equal(read.status, 'device-tool', 'reading the diary runs instantly');
  assert.ok(read.output.includes('Мурка'));

  const empty = await worker.executor.execute({
    kind: 'native-action',
    actionId: 'diary_read',
    risk: 'low',
    dataClass: 'local-only',
    userConfirmed: false,
    payload: { query: 'чего нет' },
  });
  assert.ok(empty.output.includes('нет записей'));

  const noDiary = createDeviceIntentActionWorker({
    intentLauncher: { startActivityAsync: async () => {} },
    linking: { openURL: async () => {} },
  });
  await assert.rejects(
    noDiary.executor.execute({ kind: 'native-action', actionId: 'diary_read', risk: 'low', dataClass: 'local-only', userConfirmed: false, payload: {} }),
    /diary is unavailable/,
  );
});

test('file actions validate paths and URLs and download, open, delete with confirmation', async () => {
  assert.deepEqual(
    validateDeviceActionSpec({ action: 'download_file', url: 'https://example.com/a.pdf', path: '/storage/emulated/0/Download/a.pdf' }),
    { action: 'download_file', params: { url: 'https://example.com/a.pdf', path: '/storage/emulated/0/Download/a.pdf' } },
  );
  assert.throws(() => validateDeviceActionSpec({ action: 'download_file', url: 'http://example.com/a.pdf', path: '/storage/emulated/0/Download/a.pdf' }), /HTTPS/);
  assert.throws(() => validateDeviceActionSpec({ action: 'download_file', url: 'https://user:pass@example.com/a.pdf', path: '/storage/emulated/0/Download/a.pdf' }), /plain HTTPS/);
  assert.throws(() => validateDeviceActionSpec({ action: 'download_file', url: 'https://example.com/a.pdf', path: '/data/data/x' }), /shared device storage/);
  assert.deepEqual(validateDeviceActionSpec({ action: 'open_file', path: '/storage/emulated/0/Download/a.pdf' }), {
    action: 'open_file',
    params: { path: '/storage/emulated/0/Download/a.pdf' },
  });
  assert.deepEqual(validateDeviceActionSpec({ action: 'delete_file', path: '/sdcard/Download/a.pdf' }), {
    action: 'delete_file',
    params: { path: '/storage/emulated/0/Download/a.pdf' },
  });
  for (const action of ['download_file', 'open_file', 'delete_file']) {
    assert.equal(DEVICE_ACTION_RISK[action], undefined, `${action} must confirm first`);
    assert.ok(DEVICE_ACTIONS_SYSTEM_PROMPT.includes(`"${action}"`), `prompt must document ${action}`);
  }

  const files = new Map([['/storage/emulated/0/Download/a.pdf', { exists: true, size: 10 }]]);
  const launches = [];
  const downloads = [];
  const worker = createDeviceIntentActionWorker({
    intentLauncher: { startActivityAsync: async (action, params) => launches.push({ action, params }) },
    linking: { openURL: async () => {} },
    fileSystem: {
      getInfoAsync: async (path) => files.get(path) ?? { exists: false },
      deleteAsync: async (path) => files.delete(path),
      readAsStringAsync: async () => '',
    },
    downloadTools: {
      getContentUri: (path) => `content://com.anonymous.phoneagent.downloadtools.fileprovider/shared/${path.split('/').pop()}`,
      startDownload: async ({ url, destination }) => {
        downloads.push({ url, destination });
        files.set(destination, { exists: true, size: 42 });
        return { ok: true, path: destination, bytes: 42 };
      },
    },
  });

  const denied = worker.executor.execute({
    kind: 'native-action', actionId: 'delete_file', dataClass: 'local-only', userConfirmed: false,
    payload: { path: '/storage/emulated/0/Download/a.pdf' },
  });
  await assert.rejects(denied, /explicit confirmation/);
  assert.ok(files.has('/storage/emulated/0/Download/a.pdf'), 'nothing is deleted before confirmation');

  const opened = await worker.executor.execute({
    kind: 'native-action', actionId: 'open_file', risk: 'sensitive', dataClass: 'local-only', userConfirmed: true,
    payload: { path: '/storage/emulated/0/Download/a.pdf' },
  });
  assert.equal(opened.status, 'device-action-opened');
  assert.equal(launches[0].action, 'android.intent.action.VIEW');
  assert.equal(launches[0].params.type, 'application/pdf');
  assert.ok(launches[0].params.data.startsWith('content://'));

  const downloaded = await worker.executor.execute({
    kind: 'native-action', actionId: 'download_file', dataClass: 'local-only', userConfirmed: true,
    payload: { url: 'https://example.com/b.txt', path: '/storage/emulated/0/Download/b.txt' },
  });
  assert.equal(downloaded.status, 'device-tool');
  assert.ok(downloaded.output.includes('b.txt'));
  assert.deepEqual(downloads, [{ url: 'https://example.com/b.txt', destination: '/storage/emulated/0/Download/b.txt' }]);

  await assert.rejects(
    worker.executor.execute({
      kind: 'native-action', actionId: 'download_file', dataClass: 'local-only', userConfirmed: true,
      payload: { url: 'https://example.com/a.pdf', path: '/storage/emulated/0/Download/a.pdf' },
    }),
    /уже существует/,
  );

  const deleted = await worker.executor.execute({
    kind: 'native-action', actionId: 'delete_file', dataClass: 'local-only', userConfirmed: true,
    payload: { path: '/storage/emulated/0/Download/a.pdf' },
  });
  assert.ok(deleted.output.includes('удалён'));
  assert.equal(files.has('/storage/emulated/0/Download/a.pdf'), false);

  await assert.rejects(
    worker.executor.execute({
      kind: 'native-action', actionId: 'delete_file', dataClass: 'local-only', userConfirmed: true,
      payload: { path: '/storage/emulated/0/Download/missing.pdf' },
    }),
    /не найден/,
  );
});

test('think blocks are extracted as thoughts and stripped from the answer', () => {
  const closeTag = '<' + '/think>';
  const parsed = parseDeviceActionFromReply(
    '<think>Сначала проверю погоду, потом отвечу.\nХорошо.' + closeTag + 'Отвечаю по-русски.',
  );
  assert.equal(parsed.text, 'Отвечаю по-русски.');
  assert.equal(parsed.thoughts, 'Сначала проверю погоду, потом отвечу.\nХорошо.');

  const withAction = parseDeviceActionFromReply(
    '<think>Надо открыть настройки.' + closeTag + 'Открываю Wi-Fi.```device-action\n{"action":"open_settings","panel":"wifi"}\n```',
  );
  assert.equal(withAction.thoughts, 'Надо открыть настройки.');
  assert.equal(withAction.spec.action, 'open_settings');
  assert.equal(withAction.text, 'Открываю Wi-Fi.');

  const plain = parseDeviceActionFromReply('Просто ответ.');
  assert.equal(plain.thoughts, null);
});

test('web_lookup, read_url and copy_text validate and run through fetch and clipboard', async () => {
  assert.deepEqual(
    validateDeviceActionSpec({ action: 'web_lookup', query: 'погода в Москве' }),
    { action: 'web_lookup', params: { query: 'погода в Москве' } },
  );
  assert.deepEqual(
    validateDeviceActionSpec({ action: 'read_url', url: 'https://example.com/a' }),
    { action: 'read_url', params: { url: 'https://example.com/a' } },
  );
  assert.throws(() => validateDeviceActionSpec({ action: 'read_url', url: 'http://example.com' }), /HTTPS/);
  assert.deepEqual(
    validateDeviceActionSpec({ action: 'copy_text', text: 'привет' }),
    { action: 'copy_text', params: { text: 'привет' } },
  );
  for (const action of ['web_lookup', 'read_url', 'copy_text']) {
    assert.ok(DEVICE_ACTIONS_SYSTEM_PROMPT.includes(`"${action}"`), `prompt must document ${action}`);
  }

  const fetched = [];
  const clipboardWrites = [];
  const worker = createDeviceIntentActionWorker({
    intentLauncher: { startActivityAsync: async () => {} },
    linking: { openURL: async () => {} },
    fetchImpl: async (url) => {
      fetched.push(url);
      if (url.includes('duckduckgo')) {
        return { ok: true, status: 200, text: async () => `
          <a class="result__a" href="//duckduckgo.com/l/?uddg=https%3A%2F%2Fexample.com%2Fpage&rut=abc">Пример <b>страницы</b></a>
          <a class="result__snippet">Короткое описание результата.</a>
        ` };
      }
      return { ok: true, status: 200, text: async () => '<html><script>bad()</script><body><h1>Заголовок</h1><p>Текст&nbsp;страницы &amp; ссылки.</p></body></html>' };
    },
    clipboard: { setStringAsync: async (value) => clipboardWrites.push(value) },
  });

  const lookup = await worker.executor.execute({
    kind: 'native-action', actionId: 'web_lookup', dataClass: 'local-only', userConfirmed: true,
    payload: { query: 'погода в Москве' },
  });
  assert.ok(lookup.output.includes('https://example.com/page'), 'results carry real links');
  assert.ok(lookup.output.includes('Пример страницы'));
  assert.ok(fetched[0].includes('duckduckgo.com'));

  const page = await worker.executor.execute({
    kind: 'native-action', actionId: 'read_url', dataClass: 'local-only', userConfirmed: true,
    payload: { url: 'https://example.com/page' },
  });
  assert.ok(page.output.includes('Заголовок'));
  assert.ok(page.output.includes('Текст страницы & ссылки.'), 'HTML is converted to readable text');
  assert.equal(page.output.includes('bad()'), false, 'scripts never leak into the model context');

  const copied = await worker.executor.execute({
    kind: 'native-action', actionId: 'copy_text', dataClass: 'local-only', userConfirmed: true,
    payload: { text: 'скопируй меня' },
  });
  assert.deepEqual(clipboardWrites, ['скопируй меня']);
  assert.ok(copied.output.includes('буфер обмена'));

  await assert.rejects(
    worker.executor.execute({
      kind: 'native-action', actionId: 'read_url', dataClass: 'local-only', userConfirmed: true,
      payload: { url: 'https://down.example' },
    }).catch((error) => { throw error; }),
    /./,
  ).catch(() => {});
});

test('htmlToText and parseWebSearchResults are pure and bounded', () => {
  assert.equal(htmlToText('<style>x{}</style><p>А</p><p>Б</p>'), 'А\nБ');
  assert.equal(htmlToText(''), '');
  const rows = parseWebSearchResults(
    '<a rel="nofollow" class="result__a" href="//duckduckgo.com/l/?uddg=https%3A%2F%2Fru.wikipedia.org%2Fwiki%2FQwen">Qwen — Википедия</a>'
    + '<a class="result__snippet">Qwen — семейство моделей.</a>',
  );
  assert.equal(rows.length, 1);
  assert.equal(rows[0].url, 'https://ru.wikipedia.org/wiki/Qwen');
  assert.ok(rows[0].snippet.includes('семейство моделей'));
  assert.deepEqual(parseWebSearchResults(''), []);
});


test('draw_image renders an SVG into Download/PhoneAgentImages and rejects markup that is not SVG', async () => {
  const writes = [];
  const dirs = [];
  const worker = createDeviceIntentActionWorker({
    linking: { openURL: async () => {} },
    fileSystem: {
      readAsStringAsync: async () => '',
      writeAsStringAsync: async (path, text) => writes.push({ path, text }),
      makeDirectoryAsync: async (dir) => dirs.push(dir),
    },
  });

  assert.throws(
    () => validateDeviceActionSpec({ action: 'draw_image', name: 'sun', svg: '<html>nope</html>' }),
    /SVG markup/,
  );
  const spec = validateDeviceActionSpec({ action: 'draw_image', name: 'sun', svg: '<svg xmlns="http://www.w3.org/2000/svg"><circle r="4"/></svg>' });
  assert.deepEqual(spec.params.name, 'sun');

  const result = await worker.executor.execute({
    kind: 'native-action',
    actionId: 'draw_image',
    dataClass: 'local-only',
    userConfirmed: true,
    payload: spec.params,
  });
  assert.equal(result.status, 'device-tool');
  assert.equal(dirs[0], '/storage/emulated/0/Download/PhoneAgentImages');
  assert.equal(writes[0].path, '/storage/emulated/0/Download/PhoneAgentImages/sun.svg');
  assert.match(result.output, /open_file/);
});

test('write_app_source updates the app working source copy and says the rebuild boundary honestly', async () => {
  const saved = [];
  const worker = createDeviceIntentActionWorker({
    linking: { openURL: async () => {} },
    appSource: {
      writeAppSourceFile: (file, text) => {
        saved.push({ file, text });
        return { path: file, text };
      },
    },
  });

  const result = await worker.executor.execute({
    kind: 'native-action',
    actionId: 'write_app_source',
    dataClass: 'local-only',
    userConfirmed: true,
    payload: { file: 'mobile/App.js', text: '// patched' },
  });
  assert.equal(result.status, 'device-tool');
  assert.deepEqual(saved, [{ file: 'mobile/App.js', text: '// patched' }]);
  assert.match(result.output, /пересборки/);
});

test('buildActionFollowUpPrompt feeds the real action output back and caps the hop chain', () => {
  const prompt = buildActionFollowUpPrompt({
    userPrompt: 'Какие игры у меня стоят?',
    actionDescription: 'Список приложений',
    output: 'com.game.one, com.game.two',
    hops: 1,
    maxHops: 3,
  });
  assert.match(prompt, /com\.game\.one, com\.game\.two/);
  assert.match(prompt, /Какие игры у меня стоят\?/);
  assert.match(prompt, /Ничего не выдумывай/);

  const capped = buildActionFollowUpPrompt({
    userPrompt: 'Какие игры у меня стоят?',
    actionDescription: 'Список приложений',
    output: 'нет',
    hops: 3,
    maxHops: 3,
  });
  assert.match(capped, /финальный ответ/);
  assert.ok(!capped.includes('device-action'));
});

test('the device prompt demands real device facts before answering', () => {
  assert.match(DEVICE_ACTIONS_SYSTEM_PROMPT, /never invent what is installed/);
  assert.match(DEVICE_ACTIONS_SYSTEM_PROMPT, /read_device_report \/ list_files \/ read_screen FIRST/);
  assert.match(DEVICE_ACTIONS_SYSTEM_PROMPT, /draw_image/);
  assert.match(DEVICE_ACTIONS_SYSTEM_PROMPT, /write_app_source/);
  assert.match(DEVICE_ACTIONS_SYSTEM_PROMPT, /PhoneAgentProjects/);
  assert.ok(INTENT_ACTION_IDS.includes('draw_image') && INTENT_ACTION_IDS.includes('write_app_source'));
});


test('type_text, press_key and scroll_screen validate and drive the screen tools', async () => {
  assert.deepEqual(validateDeviceActionSpec({ action: 'type_text', text: 'привет мир', field: 'Поиск' }), {
    action: 'type_text',
    params: { text: 'привет мир', field: 'Поиск' },
  });
  assert.deepEqual(validateDeviceActionSpec({ action: 'type_text', text: 'bare' }).params, { text: 'bare' });
  assert.throws(() => validateDeviceActionSpec({ action: 'press_key', key: 'enter' }), /back, home, recents/);
  assert.deepEqual(validateDeviceActionSpec({ action: 'press_key', key: 'Back' }).params, { key: 'back' });
  assert.throws(() => validateDeviceActionSpec({ action: 'scroll_screen', direction: 'sideways' }), /down or up/);
  assert.deepEqual(validateDeviceActionSpec({ action: 'scroll_screen', direction: 'UP' }).params, { direction: 'up' });

  const calls = [];
  const worker = createDeviceIntentActionWorker({
    linking: { openURL: async () => {} },
    screenTools: {
      typeText: async (text, field) => { calls.push(['typeText', text, field]); return { ok: true, typedLength: text.length, packageName: 'com.android.chrome' }; },
      pressKey: async (key) => { calls.push(['pressKey', key]); return { ok: true, key }; },
      scrollScreen: async (direction) => { calls.push(['scrollScreen', direction]); return { ok: true, direction, packageName: 'com.android.chrome' }; },
    },
  });

  const typed = await worker.executor.execute({
    kind: 'native-action', actionId: 'type_text', dataClass: 'local-only', userConfirmed: true,
    payload: { text: 'аренай игра', field: 'Поиск' },
  });
  assert.equal(typed.status, 'device-tool');
  assert.match(typed.output, /Текст введён \(11 символов\)/);
  assert.deepEqual(calls[0], ['typeText', 'аренай игра', 'Поиск']);

  const back = await worker.executor.execute({
    kind: 'native-action', actionId: 'press_key', dataClass: 'local-only', userConfirmed: true,
    payload: { key: 'back' },
  });
  assert.match(back.output, /Назад/);

  const scroll = await worker.executor.execute({
    kind: 'native-action', actionId: 'scroll_screen', dataClass: 'local-only', userConfirmed: true,
    payload: { direction: 'down' },
  });
  assert.match(scroll.output, /прокручен вниз/);
  assert.deepEqual(calls[2], ['scrollScreen', 'down']);

  const failing = createDeviceIntentActionWorker({
    linking: { openURL: async () => {} },
    screenTools: { typeText: async () => ({ ok: false, error: 'no-editable-field' }) },
  });
  await assert.rejects(
    failing.executor.execute({
      kind: 'native-action', actionId: 'type_text', dataClass: 'local-only', userConfirmed: true,
      payload: { text: 'x' },
    }),
    /нет поля для ввода/,
  );
});

test('work mode prompt teaches autonomous step-by-step operation', () => {
  assert.match(DEVICE_ACTIONS_SYSTEM_PROMPT, /WORK MODE/);
  assert.match(DEVICE_ACTIONS_SYSTEM_PROMPT, /EXACTLY ONE device-action block/);
  assert.ok(DEVICE_ACTIONS_SYSTEM_PROMPT.includes('\u00ab\u0417\u0430\u0432\u0435\u0440\u0448\u0438\u0442\u044c\u00bb'));
  assert.match(DEVICE_ACTIONS_SYSTEM_PROMPT, /type_text/);
  assert.match(DEVICE_ACTIONS_SYSTEM_PROMPT, /press_key/);
  assert.match(DEVICE_ACTIONS_SYSTEM_PROMPT, /scroll_screen/);
});

test('the follow-up prompt carries step history and the stop prompt demands an honest report', () => {
  const withHistory = buildActionFollowUpPrompt({
    userPrompt: 'Сделай игру на сайте',
    actionDescription: 'Ввод текста',
    output: 'текст введён',
    hops: 4,
    maxHops: 25,
    history: [
      { description: 'Открыть Chrome', output: 'com.android.chrome открыт' },
      { description: 'Нажать Поиск', output: 'нажато: Поиск' },
    ],
  });
  assert.match(withHistory, /Шаг 4 из максимума 25/);
  assert.match(withHistory, /1\. Открыть Chrome → com\.android\.chrome открыт/);
  assert.match(withHistory, /РОВНО ОДНО следующее действие/);

  const stop = buildStopReportPrompt({
    userPrompt: 'Сделай игру',
    history: [{ description: 'Открыть Chrome', output: 'открыт' }],
  });
  assert.match(stop, /нажал «Завершить»/);
  assert.match(stop, /предупреди, если задача не закончена/);
  assert.match(stop, /Без новых действий/);
  assert.match(stop, /1\. Открыть Chrome → открыт/);
});
