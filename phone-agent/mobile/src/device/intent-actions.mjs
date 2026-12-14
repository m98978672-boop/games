/**
 * Allowlisted device actions executed through Android/iOS system intents.
 * The model may only REQUEST one of these actions; the app validates it,
 * shows the exact action to the user and executes it only after an explicit
 * confirmation — never automatically, never outside this list.
 */

const MAX_TEXT = 4_000;
const MAX_URL = 2_000;
const PACKAGE_PATTERN = /^[a-zA-Z][a-zA-Z0-9_]*(\.[a-zA-Z0-9_]+)+$/;
const PHONE_PATTERN = /^\+?[0-9]{3,15}$/;
const EMAIL_PATTERN = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;
const HOUR_MINUTE_PATTERN = /^([01]?\d|2[0-3]):([0-5]\d)$/;

export const SETTINGS_PANELS = Object.freeze({
  wifi: 'android.settings.WIFI_SETTINGS',
  bluetooth: 'android.settings.BLUETOOTH_SETTINGS',
  location: 'android.settings.LOCATION_SOURCE_SETTINGS',
  display: 'android.settings.DISPLAY_SETTINGS',
  sound: 'android.settings.SOUND_SETTINGS',
  battery: 'android.settings.BATTERY_SAVER_SETTINGS',
  date_time: 'android.settings.DATE_SETTINGS',
  accessibility: 'android.settings.ACCESSIBILITY_SETTINGS',
  all_settings: 'android.settings.SETTINGS',
});

export const INTENT_ACTION_IDS = Object.freeze([
  'open_url',
  'open_app',
  'open_settings',
  'dial',
  'send_email',
  'open_maps',
  'set_alarm',
  'add_calendar_event',
]);

export const DEVICE_ACTION_LABELS = Object.freeze({
  open_url: 'Открыть ссылку',
  open_app: 'Открыть приложение',
  open_settings: 'Открыть настройки',
  dial: 'Набрать номер',
  send_email: 'Подготовить письмо',
  open_maps: 'Открыть карту',
  set_alarm: 'Установить будильник',
  add_calendar_event: 'Добавить событие в календарь',
});

function requireText(value, field, { max = MAX_TEXT } = {}) {
  if (typeof value !== 'string' || !value.trim()) throw new TypeError(`${field} is required`);
  const trimmed = value.trim();
  if (trimmed.length > max) throw new RangeError(`${field} is too long`);
  return trimmed;
}

/**
 * Validate one model-requested action and return its normalized params.
 * Unknown actions and malformed fields throw before anything is queued.
 */
export function validateDeviceActionSpec(spec) {
  if (!spec || typeof spec !== 'object' || Array.isArray(spec)) {
    throw new TypeError('An action object is required');
  }
  // Accept both the flat wire shape ({action, url, …}) and the normalized
  // shape returned by this function ({action, params:{…}}).
  if (spec.params && typeof spec.params === 'object' && !Array.isArray(spec.params)) {
    spec = { action: spec.action, ...spec.params };
  }
  const action = spec.action;
  if (typeof action !== 'string') throw new TypeError('action is required');

  switch (action) {
    case 'open_url': {
      const url = requireText(spec.url, 'url', { max: MAX_URL });
      let parsed;
      try {
        parsed = new URL(url);
      } catch {
        throw new TypeError('url must be a valid HTTPS link');
      }
      if (parsed.protocol !== 'https:' || parsed.username || parsed.password) {
        throw new TypeError('url must be a valid HTTPS link without embedded credentials');
      }
      return { action, params: { url: parsed.href } };
    }
    case 'open_app': {
      const pkg = requireText(spec.package, 'package', { max: 120 });
      if (!PACKAGE_PATTERN.test(pkg)) throw new TypeError('package must be an Android/iOS application id');
      return { action, params: { package: pkg } };
    }
    case 'open_settings': {
      const panel = requireText(spec.panel, 'panel', { max: 40 });
      if (!Object.hasOwn(SETTINGS_PANELS, panel)) {
        throw new TypeError(`panel must be one of: ${Object.keys(SETTINGS_PANELS).join(', ')}`);
      }
      return { action, params: { panel } };
    }
    case 'dial': {
      const number = requireText(spec.number, 'number', { max: 20 });
      if (!PHONE_PATTERN.test(number)) throw new TypeError('number must contain 3 to 15 digits');
      return { action, params: { number } };
    }
    case 'send_email': {
      const to = requireText(spec.to, 'to', { max: 200 });
      if (!EMAIL_PATTERN.test(to)) throw new TypeError('to must be an email address');
      const subject = typeof spec.subject === 'string' ? spec.subject.trim().slice(0, 300) : '';
      const body = typeof spec.body === 'string' ? spec.body.trim().slice(0, MAX_TEXT) : '';
      return { action, params: { to, subject, body } };
    }
    case 'open_maps': {
      const query = requireText(spec.query, 'query', { max: 300 });
      return { action, params: { query } };
    }
    case 'set_alarm': {
      const time = requireText(spec.time, 'time', { max: 5 });
      const match = HOUR_MINUTE_PATTERN.exec(time);
      if (!match) throw new TypeError('time must look like 07:30');
      const label = typeof spec.label === 'string' ? spec.label.trim().slice(0, 120) : '';
      return {
        action,
        params: {
          hour: Number(match[1]),
          minute: Number(match[2]),
          label,
        },
      };
    }
    case 'add_calendar_event': {
      const title = requireText(spec.title, 'title', { max: 200 });
      const beginMs = Date.parse(spec.begin ?? '');
      const endMs = Date.parse(spec.end ?? '');
      if (!Number.isFinite(beginMs) || !Number.isFinite(endMs) || endMs < beginMs) {
        throw new TypeError('begin and end must be valid dates, end not before begin');
      }
      const description = typeof spec.description === 'string' ? spec.description.trim().slice(0, MAX_TEXT) : '';
      return {
        action,
        params: { title, beginMs, endMs, description },
      };
    }
    default:
      throw new TypeError(`Unsupported device action: ${String(action).slice(0, 40)}`);
  }
}

export function describeDeviceAction(spec) {
  const flat = spec && typeof spec.params === 'object' && spec.params !== null
    ? { action: spec.action, ...spec.params }
    : spec;
  const { action, params } = validateDeviceActionSpec(flat);
  const label = DEVICE_ACTION_LABELS[action] ?? action;
  switch (action) {
    case 'open_url': return `${label}: ${params.url}`;
    case 'open_app': return `${label}: ${params.package}`;
    case 'open_settings': return `${label}: ${params.panel}`;
    case 'dial': return `${label}: ${params.number}`;
    case 'send_email': return `${label}: ${params.to}${params.subject ? ` — ${params.subject}` : ''}`;
    case 'open_maps': return `${label}: ${params.query}`;
    case 'set_alarm': return `${label}: ${String(params.hour).padStart(2, '0')}:${String(params.minute).padStart(2, '0')}${params.label ? ` — ${params.label}` : ''}`;
    case 'add_calendar_event': return `${label}: ${params.title}`;
    default: return label;
  }
}

const DEVICE_ACTION_BLOCK = /```device-action\s*([\s\S]*?)```/;

/**
 * System-prompt extension for the local model: it teaches the model to
 * REQUEST allowlisted device actions as a fenced block the app parses. The
 * app always shows the exact action and asks the user before anything opens,
 * so the model must phrase the block as a proposal, never as a done deed.
 */
export const DEVICE_ACTIONS_SYSTEM_PROMPT = `On this device you can also PROPOSE allowlisted phone actions. When the user's request calls for one, end your reply with exactly one fenced block:

\`\`\`device-action
{"action":"open_settings","panel":"wifi"}
\`\`\`

The block contains exactly one JSON object with "action" and its exact fields:
- open_url: {"action":"open_url","url":"https://…"} (HTTPS links only)
- open_app: {"action":"open_app","package":"com.example.app"}
- open_settings: {"action":"open_settings","panel":"wifi"|"bluetooth"|"display"|"sound"|"battery"|"location"|"airplane"|"hotspot"|"network"|"apps"|"security"|"privacy"|"accessibility"|"about"}
- dial: {"action":"dial","number":"+15551234567"}
- send_email: {"action":"send_email","to":"a@b.com","subject":"…","body":"…"}
- open_maps: {"action":"open_maps","query":"coffee near me"}
- set_alarm: {"action":"set_alarm","time":"07:30","label":"…"}
- add_calendar_event: {"action":"add_calendar_event","title":"…","begin":"2026-01-01T10:00:00Z","end":"2026-01-01T11:00:00Z","description":"…"}

No other actions exist. The app shows the exact action and the user must confirm before anything opens, so describe it as a proposal ("Я могу открыть…"), never claim it already happened. For plain text requests answer normally without the block.`;

/**
 * Extract one device-action request from a model reply. Returns
 * { text, spec, description } when the reply contains a well-formed block
 * (the block is stripped from `text`), or { text, spec: null } otherwise.
 */
export function parseDeviceActionFromReply(reply) {
  const raw = typeof reply === 'string' ? reply : '';
  const match = DEVICE_ACTION_BLOCK.exec(raw);
  if (!match) return { text: raw.trim(), spec: null, description: null };

  const text = (raw.slice(0, match.index) + raw.slice(match.index + match[0].length)).trim();
  let parsed;
  try {
    parsed = JSON.parse(match[1]);
  } catch {
    return { text, spec: null, description: null };
  }
  try {
    const spec = validateDeviceActionSpec(parsed);
    return { text, spec, description: describeDeviceAction(spec) };
  } catch {
    return { text, spec: null, description: null };
  }
}

/**
 * Executor for the allowlisted intent actions. Every action opens a system
 * surface (browser, settings, dialer, calendar…); the app never performs
 * hidden actions and never skips the in-app confirmation.
 */
export function createDeviceIntentActionWorker({ intentLauncher, linking } = {}) {
  if (typeof intentLauncher?.startActivityAsync !== 'function' && typeof linking?.openURL !== 'function') {
    throw new TypeError('IntentLauncher.startActivityAsync or Linking.openURL is required');
  }

  async function startActivity(action, params) {
    if (typeof intentLauncher?.startActivityAsync === 'function') {
      await intentLauncher.startActivityAsync(action, params);
      return;
    }
    throw new Error('The Android system intent launcher is unavailable.');
  }

  return {
    descriptor: {
      id: 'device-intents',
      type: 'device',
      status: 'online',
      capabilities: ['native-action.intent'],
      allowedActionIds: [...INTENT_ACTION_IDS],
      availableSlots: 1,
      estimatedTotalMs: 500,
    },
    executor: {
      async execute(task, { signal } = {}) {
        if (task?.kind !== 'native-action' || !INTENT_ACTION_IDS.includes(task.actionId)) {
          throw new TypeError('Only allowlisted intent device actions are supported.');
        }
        if (task.dataClass !== 'local-only' || task.userConfirmed !== true) {
          throw new Error('Device actions require a local-only task and explicit confirmation.');
        }
        if (signal?.aborted) {
          const error = new Error('Device action was cancelled.');
          error.name = 'AbortError';
          throw error;
        }

        const params = task.payload ?? {};
        try {
          switch (task.actionId) {
            case 'open_url':
              await startActivity('android.intent.action.VIEW', { data: params.url });
              break;
            case 'open_app':
              await linking.openURL(`${params.package}://`).catch(async () => {
                await startActivity('android.settings.APPLICATION_DETAILS_SETTINGS', {
                  data: `package:${params.package}`,
                });
              });
              break;
            case 'open_settings':
              await startActivity(SETTINGS_PANELS[params.panel]);
              break;
            case 'dial':
              await startActivity('android.intent.action.DIAL', { data: `tel:${params.number}` });
              break;
            case 'send_email': {
              const mailto = `mailto:${encodeURIComponent(params.to)}?subject=${encodeURIComponent(params.subject ?? '')}&body=${encodeURIComponent(params.body ?? '')}`;
              await startActivity('android.intent.action.SENDTO', { data: mailto });
              break;
            }
            case 'open_maps':
              await startActivity('android.intent.action.VIEW', {
                data: `geo:0,0?q=${encodeURIComponent(params.query)}`,
              });
              break;
            case 'set_alarm':
              await startActivity('android.intent.action.SET_ALARM', {
                extra: {
                  'android.intent.extra.alarm.HOUR': params.hour,
                  'android.intent.extra.alarm.MINUTES': params.minute,
                  ...(params.label ? { 'android.intent.extra.alarm.MESSAGE': params.label } : {}),
                },
              });
              break;
            case 'add_calendar_event':
              await startActivity('android.intent.action.INSERT', {
                data: 'content://com.android.calendar/events',
                type: 'vnd.android.cursor.dir/event',
                extra: {
                  'android.intent.extra.event.TITLE': params.title,
                  'android.intent.extra.event.DESCRIPTION': params.description ?? '',
                  'android.intent.extra.event.BEGIN_TIME': params.beginMs,
                  'android.intent.extra.event.END_TIME': params.endMs,
                },
              });
              break;
            default:
              throw new TypeError('Unsupported device action.');
          }
        } catch (error) {
          if (error?.name === 'AbortError') throw error;
          throw new Error('The system surface for this action could not be opened. Nothing else was changed.');
        }
        return {
          status: 'device-action-opened',
          actionId: task.actionId,
          detail: describeDeviceAction({ action: task.actionId, params }),
        };
      },
    },
  };
}
