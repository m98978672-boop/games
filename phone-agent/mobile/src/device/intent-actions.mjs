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
  airplane: 'android.settings.AIRPLANE_MODE_SETTINGS',
  network: 'android.settings.WIRELESS_SETTINGS',
  apps: 'android.settings.APPLICATION_SETTINGS',
  security: 'android.settings.SECURITY_SETTINGS',
  about: 'android.settings.DEVICE_INFO_SETTINGS',
  all_settings: 'android.settings.SETTINGS',
});

export const INTENT_ACTION_IDS = Object.freeze([
  'open_url',
  'web_search',
  'open_uri',
  'open_app',
  'open_settings',
  'dial',
  'send_email',
  'open_maps',
  'set_alarm',
  'add_calendar_event',
  'close_app',
  'go_home',
  'uninstall_app',
  'read_device_report',
  'list_files',
  'read_file',
  'write_file',
  'list_app_source',
  'read_app_source',
  'set_setting',
  'read_screen',
  'tap_screen_text',
  'type_text',
  'press_key',
  'scroll_screen',
  'diary_write',
  'diary_read',
  'download_file',
  'open_file',
  'delete_file',
  'web_lookup',
  'read_url',
  'copy_text',
  'draw_image',
  'write_app_source',
]);

export const DEVICE_ACTION_LABELS = Object.freeze({
  open_url: 'Открыть ссылку',
  open_uri: 'Открыть ссылку или экран приложения',
  open_app: 'Открыть приложение',
  close_app: 'Закрыть приложение',
  go_home: 'Вернуться на рабочий стол',
  uninstall_app: 'Удалить приложение',
  open_settings: 'Открыть настройки',
  dial: 'Набрать номер',
  send_email: 'Подготовить письмо',
  open_maps: 'Открыть карту',
  set_alarm: 'Установить будильник',
  add_calendar_event: 'Добавить событие в календарь',
  read_device_report: 'Показать отчёт об устройстве',
  list_files: 'Показать файлы папки',
  read_file: 'Прочитать файл',
  write_file: 'Записать файл',
  list_app_source: 'Показать каталог кода приложения',
  read_app_source: 'Прочитать код приложения',
  set_setting: 'Изменить системную настройку',
  web_search: 'Поиск в интернете',
  read_screen: 'Распознать содержимое экрана',
  tap_screen_text: 'Нажать элемент на экране',
  type_text: 'Ввести текст в поле',
  press_key: 'Нажать кнопку навигации',
  scroll_screen: 'Прокрутить экран',
  diary_write: 'Записать в дневник',
  diary_read: 'Прочитать дневник',
  download_file: 'Скачать файл',
  open_file: 'Открыть файл',
  delete_file: 'Удалить файл',
  web_lookup: 'Найти в интернете',
  read_url: 'Прочитать страницу',
  copy_text: 'Скопировать текст',
  draw_image: 'Нарисовать изображение',
  write_app_source: 'Изменить исходник приложения',
});

/**
 * Read-only inspections run immediately after queueing; everything that can
 * open a system surface, touch user files or change a setting requires an
 * explicit confirmation card first.
 */
export const DEVICE_ACTION_RISK = Object.freeze({
  read_device_report: 'low',
  list_app_source: 'low',
  read_app_source: 'low',
  diary_read: 'low',
});

const PATH_PREFIXES = ['/storage/emulated/0/', '/sdcard/'];
const URI_SCHEME_BLOCKLIST = new Set(['javascript', 'file', 'content', 'data', 'blob', 'about', 'android-app', 'resource', 'jar', 'classpath']);
const BROWSER_PACKAGES = Object.freeze({
  yandex: 'com.yandex.browser',
  chrome: 'com.android.chrome',
  default: null,
});

function validateBrowser(value) {
  if (value === undefined || value === null || value === '') return 'default';
  const browser = requireText(String(value), 'browser', { max: 20 }).toLowerCase();
  if (!Object.prototype.hasOwnProperty.call(BROWSER_PACKAGES, browser)) {
    throw new TypeError('browser must be yandex, chrome or default');
  }
  return browser;
}

export function validateSharedPath(value) {
  const path = requireText(value, 'path', { max: 300 });
  if (/[\u0000-\u001f\u007f]/.test(path)) throw new TypeError('path must not contain control characters');
  if (path.split('/').includes('..')) throw new TypeError('path must not contain .. segments');
  const matched = PATH_PREFIXES.find((prefix) => path === prefix.slice(0, -1) || path.startsWith(prefix));
  if (!matched) throw new TypeError('path must live under /storage/emulated/0/ (shared device storage)');
  return path.startsWith('/sdcard/') ? `/storage/emulated/0/${path.slice('/sdcard/'.length)}` : path;
}

export function validateOpenUri(value) {
  const uri = requireText(value, 'uri', { max: 2_048 });
  if (/[\s\u0000-\u001f\u007f]/.test(uri)) throw new TypeError('uri must not contain whitespace or control characters');
  const match = /^([a-z][a-z0-9+\-.]*):/i.exec(uri);
  if (!match) throw new TypeError('uri must start with a scheme like https:, tel: or intent:');
  if (URI_SCHEME_BLOCKLIST.has(match[1].toLowerCase())) throw new TypeError(`the ${match[1]} scheme is not allowed`);
  return uri;
}

const SET_SETTING_BOUNDS = Object.freeze({
  brightness: { min: 0, max: 255 },
  screen_timeout: { min: 15_000, max: 600_000 },
  media_volume: { min: 0, max: 20 },
  ring_volume: { min: 0, max: 20 },
  alarm_volume: { min: 0, max: 20 },
  notification_volume: { min: 0, max: 20 },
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
      return { action, params: { url: parsed.href, browser: validateBrowser(spec.browser) } };
    }
    case 'web_search': {
      const query = requireText(spec.query, 'query', { max: 300 });
      return { action, params: { query, browser: validateBrowser(spec.browser) } };
    }
    case 'open_app': {
      const pkg = requireText(spec.package, 'package', { max: 120 });
      if (!PACKAGE_PATTERN.test(pkg)) throw new TypeError('package must be an Android/iOS application id');
      return { action, params: { package: pkg } };
    }
    case 'close_app': {
      const pkg = requireText(spec.package, 'package', { max: 120 });
      if (!PACKAGE_PATTERN.test(pkg)) throw new TypeError('package must be an Android/iOS application id');
      return { action, params: { package: pkg } };
    }
    case 'uninstall_app': {
      const pkg = requireText(spec.package, 'package', { max: 120 });
      if (!PACKAGE_PATTERN.test(pkg)) throw new TypeError('package must be an Android/iOS application id');
      return { action, params: { package: pkg } };
    }
    case 'go_home': {
      return { action, params: {} };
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
    case 'open_uri': {
      return { action, params: { uri: validateOpenUri(spec.uri) } };
    }
    case 'read_screen': {
      return { action, params: {} };
    }
    case 'tap_screen_text': {
      const text = typeof spec.text === 'string' || typeof spec.params?.text === 'string' ? String(spec.text ?? spec.params?.text).trim() : '';
      if (!text) throw new Error('tap_screen_text requires the visible label text of the control.');
      if (text.length > 200) throw new Error('tap_screen_text target text must be at most 200 characters.');
      return { action, params: { text } };
    }
    case 'diary_write': {
      const text = typeof spec.text === 'string' || typeof spec.params?.text === 'string' ? String(spec.text ?? spec.params?.text).trim() : '';
      if (!text) throw new Error('diary_write requires the text to remember.');
      if (text.length > 2_000) throw new Error('diary_write text must be at most 2000 characters.');
      return { action, params: { text } };
    }
    case 'diary_read': {
      const raw = typeof spec.query === 'string' || typeof spec.params?.query === 'string'
        ? String(spec.query ?? spec.params?.query).trim()
        : '';
      if (raw.length > 200) throw new Error('diary_read query must be at most 200 characters.');
      return { action, params: raw ? { query: raw } : {} };
    }
    case 'download_file': {
      const url = requireText(spec.url ?? spec.params?.url, 'url', { max: 2_000 });
      let parsed;
      try {
        parsed = new URL(url);
      } catch {
        throw new Error('download_file requires a valid HTTPS URL.');
      }
      if (parsed.protocol !== 'https:' || parsed.username || parsed.password) {
        throw new Error('download_file requires a plain HTTPS URL.');
      }
      return { action, params: { url, path: validateSharedPath(spec.path ?? spec.params?.path) } };
    }
    case 'open_file': {
      return { action, params: { path: validateSharedPath(spec.path ?? spec.params?.path) } };
    }
    case 'delete_file': {
      return { action, params: { path: validateSharedPath(spec.path ?? spec.params?.path) } };
    }
    case 'web_lookup': {
      return { action, params: { query: requireText(spec.query ?? spec.params?.query, 'query', { max: 400 }) } };
    }
    case 'read_url': {
      const url = requireText(spec.url ?? spec.params?.url, 'url', { max: 2_000 });
      let parsed;
      try {
        parsed = new URL(url);
      } catch {
        throw new Error('read_url requires a valid HTTPS URL.');
      }
      if (parsed.protocol !== 'https:' || parsed.username || parsed.password) {
        throw new Error('read_url requires a plain HTTPS URL.');
      }
      return { action, params: { url } };
    }
    case 'copy_text': {
      return { action, params: { text: requireText(spec.text ?? spec.params?.text, 'text', { max: 4_000 }) } };
    }
    case 'draw_image': {
      const name = requireText(spec.name ?? spec.params?.name, 'name', { max: 64 }).replace(/[^\w\-. \u0430-\u044F\u0451 -]/gi, '').trim();
      if (!name) throw new Error('draw_image requires a simple file name.');
      const svg = requireText(spec.svg ?? spec.params?.svg, 'svg', { max: 200_000 });
      if (!/<svg[\s>]/i.test(svg)) throw new Error('draw_image requires SVG markup starting with <svg …>.');
      return { action, params: { name, svg } };
    }
    case 'write_app_source': {
      return {
        action,
        params: {
          file: requireText(spec.file ?? spec.params?.file, 'file', { max: 200 }),
          text: requireText(spec.text ?? spec.params?.text, 'text', { max: 30_000 }),
        },
      };
    }
    case 'type_text': {
      const field = String(spec.field ?? spec.params?.field ?? '').trim().slice(0, 120);
      return {
        action,
        params: {
          text: requireText(spec.text ?? spec.params?.text, 'text', { max: 2_000 }),
          ...(field ? { field } : {}),
        },
      };
    }
    case 'press_key': {
      const key = String(spec.key ?? spec.params?.key ?? '').trim().toLowerCase();
      if (!['back', 'home', 'recents', 'notifications'].includes(key)) {
        throw new Error('press_key key must be one of: back, home, recents, notifications.');
      }
      return { action, params: { key } };
    }
    case 'scroll_screen': {
      const direction = String(spec.direction ?? spec.params?.direction ?? 'down').trim().toLowerCase();
      if (!['down', 'up'].includes(direction)) {
        throw new Error('scroll_screen direction must be down or up.');
      }
      return { action, params: { direction } };
    }
    case 'read_device_report': {
      return { action, params: {} };
    }
    case 'list_files': {
      return { action, params: { path: validateSharedPath(spec.path) } };
    }
    case 'read_file': {
      return { action, params: { path: validateSharedPath(spec.path) } };
    }
    case 'write_file': {
      return { action, params: { path: validateSharedPath(spec.path), text: requireText(spec.text, 'text', { max: 20_000 }) } };
    }
    case 'list_app_source': {
      return { action, params: {} };
    }
    case 'read_app_source': {
      const file = requireText(spec.file, 'file', { max: 200 });
      if (!/^[A-Za-z0-9/._-]+$/.test(file)) throw new TypeError('file must be a plain source path');
      return { action, params: { file } };
    }
    case 'set_setting': {
      const setting = requireText(spec.setting, 'setting', { max: 40 });
      const bounds = SET_SETTING_BOUNDS[setting];
      if (!bounds) throw new TypeError(`setting must be one of: ${Object.keys(SET_SETTING_BOUNDS).join(', ')}`);
      // Strict integer parsing: reject booleans, empty strings, 1e2-style
      // exponents and other Number() coercions that are not literal integers.
      const rawValue = spec.value;
      const value = typeof rawValue === 'number'
        ? rawValue
        : typeof rawValue === 'string' && /^-?\d{1,10}$/.test(rawValue.trim())
          ? Number(rawValue.trim())
          : NaN;
      if (!Number.isInteger(value) || value < bounds.min || value > bounds.max) {
        throw new TypeError(`value for ${setting} must be an integer ${bounds.min}..${bounds.max}`);
      }
      return { action, params: { setting, value } };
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
    case 'open_url': return `${label}: ${params.url}${params.browser && params.browser !== 'default' ? ` (браузер: ${params.browser})` : ''}`;
    case 'web_search': return `${label}: «${params.query}»${params.browser && params.browser !== 'default' ? ` (браузер: ${params.browser})` : ''}`;
    case 'open_app': return `${label}: ${params.package}`;
    case 'close_app': return `${label}: ${params.package}`;
    case 'uninstall_app': return `${label}: ${params.package}`;
    case 'go_home': return label;
    case 'open_settings': return `${label}: ${params.panel}`;
    case 'dial': return `${label}: ${params.number}`;
    case 'send_email': return `${label}: ${params.to}${params.subject ? ` — ${params.subject}` : ''}`;
    case 'open_maps': return `${label}: ${params.query}`;
    case 'set_alarm': return `${label}: ${String(params.hour).padStart(2, '0')}:${String(params.minute).padStart(2, '0')}${params.label ? ` — ${params.label}` : ''}`;
    case 'add_calendar_event': {
      const fmt = (ms) => new Date(ms).toISOString().slice(0, 16).replace('T', ' ');
      return `${label}: ${params.title} (${fmt(params.beginMs)} — ${fmt(params.endMs)})`;
    }
    case 'open_uri': return `${label}: ${params.uri}`;
    case 'read_device_report': return label;
    case 'list_files': return `${label}: ${params.path}`;
    case 'read_file': return `${label}: ${params.path}`;
    case 'write_file': return `${label}: ${params.path} (${params.text.length} символов)`;
    case 'list_app_source': return label;
    case 'read_screen': return label;
    case 'tap_screen_text': return `${label}: «${params.text}»`;
    case 'diary_write': {
      const text = String(params.text ?? '');
      const preview = text.length > 120 ? `${text.slice(0, 117)}…` : text;
      return `${label}: «${preview}»`;
    }
    case 'diary_read': return params.query ? `${label}: «${params.query}»` : label;
    case 'download_file': return `${label}: ${params.url} → ${params.path}`;
    case 'open_file': return `${label}: ${params.path}`;
    case 'delete_file': return `${label}: ${params.path}`;
    case 'web_lookup': return `${label}: «${params.query}»`;
    case 'read_url': return `${label}: ${params.url}`;
    case 'copy_text': return `${label}: «${String(params.text).slice(0, 60)}»`;
    case 'draw_image': return `${label}: ${params.name}.svg`;
    case 'write_app_source': return `${label}: ${params.file}`;
    case 'type_text': return `${label}: «${String(params.text).slice(0, 40)}»${params.field ? ` → ${params.field}` : ''}`;
    case 'press_key': return `${label}: ${params.key}`;
    case 'scroll_screen': return `${label}: ${params.direction}`;
    case 'read_app_source': return `${label}: ${params.file}`;
    case 'set_setting': return `${label}: ${params.setting} = ${params.value}`;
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
export const DEVICE_ACTIONS_SYSTEM_PROMPT = `On this device you can RUN allowlisted phone actions. The user's request is the confirmation: when it calls for an action, end your reply with exactly one fenced block and the app executes it right away:

\`\`\`device-action
{"action":"open_settings","panel":"wifi"}
\`\`\`

The block contains exactly one JSON object with "action" and its exact fields:
- open_url: {"action":"open_url","url":"https://…","browser":"yandex"|"chrome"|"default"} (HTTPS links only; browser is optional)

NAVIGATION RULE: when the user asks to go to a site or app («зайди на гитхаб», «открой youtube», «зайди в вк», «поищи в интернете») you MUST request the action instead of only describing it. Map popular services: github → https://github.com, youtube → https://m.youtube.com, vk → https://m.vk.com, telegram → https://web.telegram.org, google → https://www.google.com, yandex → https://ya.ru. For anything else use web_search with the user's phrase as the query — the browser opens the search results and you can continue from there.
- web_search: {"action":"web_search","query":"погода в Москве","browser":"yandex"} (opens an internet search page; browser is optional, yandex opens Yandex Browser)
- open_app: {"action":"open_app","package":"com.example.app"} (launches the app like its home-screen icon; find the package name with read_device_report first)
- close_app: {"action":"close_app","package":"com.example.app"} (ends the app's background processes; Android never allows apps to force-kill a foreground app, so say it closes the app)
- go_home: {"action":"go_home"} (shows the home screen/desktop)
- uninstall_app: {"action":"uninstall_app","package":"com.example.app"} (opens the system uninstall dialog; the user confirms there too)
- open_settings: {"action":"open_settings","panel":"wifi"|"bluetooth"|"location"|"display"|"sound"|"battery"|"date_time"|"accessibility"|"airplane"|"network"|"apps"|"security"|"about"|"all_settings"} (all_settings opens the full Settings app; hotspot and privacy live inside network and security)
- dial: {"action":"dial","number":"+15551234567"}
- send_email: {"action":"send_email","to":"a@b.com","subject":"…","body":"…"}
- open_maps: {"action":"open_maps","query":"coffee near me"}
- set_alarm: {"action":"set_alarm","time":"07:30","label":"…"}
- add_calendar_event: {"action":"add_calendar_event","title":"…","begin":"2026-01-01T10:00:00Z","end":"2026-01-01T11:00:00Z","description":"…"}

DEVICE FACTS RULE: never invent what is installed or stored on the phone. When the user asks about games, apps, files or the screen, you MUST run read_device_report / list_files / read_screen FIRST and answer strictly from their output — if something is not in the output, it does not exist on the device. Never ask the user to "show" what the device can already tell you.

Inspection actions (run instantly, read-only):
- read_device_report: {"action":"read_device_report"} (battery, storage, memory, network, Android version, installed apps)
- list_files: {"action":"list_files","path":"/storage/emulated/0/Download"} (shared storage folders)
- read_file: {"action":"read_file","path":"/storage/emulated/0/Download/notes.txt"}
- write_file: {"action":"write_file","path":"/storage/emulated/0/Download/result.txt","text":"…"}
- list_app_source: {"action":"list_app_source"} (catalog of this app's own source code)
- read_app_source: {"action":"read_app_source","file":"mobile/App.js"}
- set_setting: {"action":"set_setting","setting":"brightness"|"screen_timeout"|"media_volume"|"ring_volume"|"alarm_volume"|"notification_volume","value":0..255 or ms 15000..600000 or volume 0..20}
- open_uri: {"action":"open_uri","uri":"any app deep link like spotify: or https://… or intent:#Intent;…;end"}

FILE MANAGEMENT (executed immediately as part of the request; downloads keep going in the background and resume after interruptions):
- download_file: {"action":"download_file","url":"https://…","path":"/storage/emulated/0/Download/file.pdf"} (downloads any HTTPS file into shared storage; the file must not exist yet — delete it first or choose another path)
- open_file: {"action":"open_file","path":"/storage/emulated/0/Download/file.pdf"} (opens the file with the matching system viewer: PDF, images, audio, video, text…)
- delete_file: {"action":"delete_file","path":"/storage/emulated/0/Download/file.pdf"} (deletes one file from shared storage; never use it on models or anything the user did not name)

SCREEN READING (executed immediately; Android may still show its own system dialog for the screenshot permission; the frame is recognized on-device and never uploaded):
- read_screen: {"action":"read_screen"} (recognizes the text currently visible on the screen — open apps, chats, error dialogs, articles; use it whenever the user asks what is on the screen or to continue work based on what is displayed)
- tap_screen_text: {"action":"tap_screen_text","text":"the visible label of the control to tap, e.g. Отправить"} (taps the on-screen control whose label contains this text right away as part of the request; never use it for destructive or account-changing actions)
- type_text: {"action":"type_text","text":"the text to type","field":"optional visible label of the input, e.g. Поиск"} (types text into an input field: the named field when field is given, otherwise the focused field — this is how you fill forms, search boxes, chat inputs and web pages)
- press_key: {"action":"press_key","key":"back"|"home"|"recents"|"notifications"} (global navigation — go back a screen, return home, switch recent windows)
- scroll_screen: {"action":"scroll_screen","direction":"down"|"up"} (scrolls the active window — read long pages and feeds in parts, reveal content below)

INTERNET READING (you fetch the content yourself, then answer with the facts and real links):
- web_lookup: {"action":"web_lookup","query":"погода в Москве"} (runs a web search and returns the top results with titles, links and snippets — use it to learn fresh facts and give the user actual links)
- read_url: {"action":"read_url","url":"https://…"} (downloads the page and returns its readable text — read articles, docs and posts before answering)
- copy_text: {"action":"copy_text","text":"…"} (copies text to the system clipboard so the user can paste it anywhere)

CREATING (the user's request is the confirmation):
- draw_image: {"action":"draw_image","name":"sunrise","svg":"<svg …>…</svg>"} (renders an image from SVG code and saves it as a picture in Download/PhoneAgentImages — draw illustrations, diagrams, icons, logos, scenes; open it with open_file afterwards to show it)
- write_app_source: {"action":"write_app_source","file":"mobile/App.js","text":"…"} (updates the app's own working source copy used for self-inspection; compiled behavior changes only after the app is rebuilt — say so honestly)

APP BUILDING: to create apps or scripts for the user, use write_file with complete source code in ANY language into /storage/emulated/0/Download/PhoneAgentProjects/<ProjectName>/ (Python, JS, HTML, Kotlin, bash…). For an instantly runnable app write a self-contained HTML+JS file and open it with open_file — it runs right away in the system browser.

WORK MODE (autonomous multi-step execution): when the request is a big task («зайди в Chrome и на сайте … сделай игру», «оформи заказ», «найди и сравни варианты…»), work it off STEP BY STEP without waiting for new user messages. Plan briefly in the think block; each reply must contain EXACTLY ONE device-action block for the very next concrete step, then its REAL result returns to you automatically — check it (usually with read_screen) and continue: open apps and windows with open_app / open_uri, type with type_text, click with tap_screen_text, scroll with scroll_screen, go back with press_key, take screenshots to verify visual results, and use internet actions where fetching is enough. Keep working until the goal is FULLY done — switch between windows and apps yourself, write, click, play or test the result like a human would. When the goal is complete (or truly impossible), reply WITHOUT any action block: give the final result and state plainly if anything is unfinished. Never stop early with questions — do everything you can first. If the user presses «Завершить», you receive a status request instead of the result: answer WITHOUT actions, list what is done and what remains, and warn clearly if the task is not finished.

MEMORY DIARY (the user's private memory stored encrypted on the device only; its current excerpt is the ДНЕВНИК section of this system message; the cloud route never sees the diary):
- diary_write: {"action":"diary_write","text":"one durable fact or note in the user's language"} (proposes an entry to the user's diary; the user confirms the exact text first)
- diary_read: {"action":"diary_read","query":"optional search words"} (reads or searches the diary instantly; omit query to list the latest entries)
Use diary_write whenever the user asks to remember anything («запомни…», «не забудь…») or shares a durable fact about themselves — name, birthday, preferences, plans, people, ongoing projects. Use diary_read when the user asks what you remember or refers to something they said earlier. Never invent diary content: trust only diary_read output and the ДНЕВНИК section.

No other actions exist. There is no extra confirmation step anymore: the user's message is the confirmation, so run the requested action immediately and describe it factually before the block («Открываю…», «Скачиваю…»), then report what actually happened. In work mode output exactly ONE action per reply and let its result guide the next step. Android system dialogs (uninstall, installer, share target, screenshot permission) still appear when the OS requires them. Always think inside a <think>…</think> block before answering and answer in Russian. For plain text requests answer normally without the action block.`;

/**
 * Extract one device-action request from a model reply. Returns
 * { text, thoughts, spec, description } when the reply contains a well-formed
 * block (the block is stripped from `text`), or { text, thoughts, spec: null }
 * otherwise. A …
```
 reasoning block is stripped from the answer and
 * returned as `thoughts` so the UI can show it collapsed and expandable.
 */
export function parseDeviceActionFromReply(reply) {
  const raw = typeof reply === 'string' ? reply : '';
  const thoughtPieces = [];
  const stripped = raw.replace(/<think>([\s\S]*?)<\/think>/gi, (_m, inner) => {
    const piece = String(inner).trim();
    if (piece) thoughtPieces.push(piece);
    return '';
  });
  const thoughts = thoughtPieces.join('\n\n').trim() || null;
  const match = DEVICE_ACTION_BLOCK.exec(stripped);
  if (!match) return { text: stripped.trim(), thoughts, spec: null, description: null };

  const text = (stripped.slice(0, match.index) + stripped.slice(match.index + match[0].length)).trim();
  let parsed;
  try {
    parsed = JSON.parse(match[1]);
  } catch {
    return { text, thoughts, spec: null, description: null };
  }
  try {
    const spec = validateDeviceActionSpec(parsed);
    return { text, thoughts, spec, description: describeDeviceAction(spec) };
  } catch {
    return { text, thoughts, spec: null, description: null };
  }
}

/**
 * Executor for the allowlisted intent actions. Every action opens a system
 * surface (browser, settings, dialer, calendar…); the app never performs
 * hidden actions and never skips the in-app confirmation.
 */
function formatDeviceReport(report) {
  const device = report?.device ?? {};
  const battery = report?.battery ?? {};
  const storage = report?.storage ?? {};
  const memory = report?.memory ?? {};
  const apps = report?.apps ?? {};
  const perms = report?.permissions ?? {};
  const fmtBytes = (value) => typeof value === 'number' ? `${(value / 1024 ** 3).toFixed(1)} ГБ` : '—';
  const lines = [
    `Устройство: ${device.manufacturer ?? ''} ${device.model ?? ''} · Android ${device.androidVersion ?? '?'} (SDK ${device.sdkInt ?? '?'})`,
    `Экран: ${device.screenWidthPx ?? '?'}×${device.screenHeightPx ?? '?'} px`,
    `Батарея: ${battery.percent ?? '?'}%${battery.charging ? ' · заряжается' : ''}${battery.onWiredPower ? ' · на питании' : ''}`,
    `Память (оперативная): свободно ${fmtBytes(memory.freeBytes)} из ${fmtBytes(memory.totalBytes)}${memory.lowMemory ? ' · МАЛО ПАМЯТИ' : ''}`,
    `Хранилище внутреннее: свободно ${fmtBytes(storage.internal?.freeBytes)} из ${fmtBytes(storage.internal?.totalBytes)}`,
    `Хранилище общее (/storage/emulated/0): свободно ${fmtBytes(storage.shared?.freeBytes)} из ${fmtBytes(storage.shared?.totalBytes)}`,
    `Сеть: ${report?.network?.type ?? '?'}`,
    `Разрешения: файлы устройства ${perms.allFilesAccess ? 'ВЫДАНЫ' : 'не выданы'} · системные настройки ${perms.writeSystemSettings ? 'ВЫДАНЫ' : 'не выданы'}`,
    `Приложений установлено: ${apps.count ?? '?'}`,
  ];
  const list = Array.isArray(apps.apps) ? apps.apps : [];
  const userApps = list.filter((entry) => entry.system === false);
  const shown = (userApps.length ? userApps : list).slice(0, 40);
  if (shown.length) {
    lines.push('', 'Приложения (название — пакет):');
    for (const entry of shown) lines.push(`- ${entry.name} — ${entry.package}`);
    if ((userApps.length || list.length) > shown.length) lines.push(`… и ещё ${(userApps.length || list.length) - shown.length}`);
  }
  return lines.join('\n');
}

/** Turn an HTML page into compact readable text for the model. */
export function htmlToText(html) {
  const noBlocks = String(html ?? '')
    .replace(/<!--[\s\S]*?-->/g, ' ')
    .replace(/<script\b[\s\S]*?<\/script>/gi, ' ')
    .replace(/<style\b[\s\S]*?<\/style>/gi, ' ')
    .replace(/<noscript\b[\s\S]*?<\/noscript>/gi, ' ')
    .replace(/<svg\b[\s\S]*?<\/svg>/gi, ' ')
    .replace(/<br\s*\/?>/gi, '\n')
    .replace(/<\/(p|div|li|h[1-6]|tr|section|article)>/gi, '\n');
  const noTags = noBlocks.replace(/<[^>]+>/g, ' ');
  return noTags
    .replace(/&nbsp;/gi, ' ')
    .replace(/&amp;/gi, '&')
    .replace(/&lt;/gi, '<')
    .replace(/&gt;/gi, '>')
    .replace(/&quot;/gi, '"')
    .replace(/&#39;/g, "'")
    .replace(/&#x27;/gi, "'")
    .replace(/[ \t]+\n/g, '\n')
    .replace(/\n[ \t]+/g, '\n')
    .replace(/\n{3,}/g, '\n\n')
    .replace(/[ \t]{2,}/g, ' ')
    .trim();
}

/** Parse DuckDuckGo HTML results into { title, url, snippet } rows. */
export function parseWebSearchResults(html) {
  const source = String(html ?? '');
  const results = [];
  const rowRe = /<a[^>]*class="[^"]*result__a[^"]*"[^>]*href="([^"]+)"[^>]*>([\s\S]*?)<\/a>/gi;
  let row;
  while ((row = rowRe.exec(source)) && results.length < 6) {
    const href = row[1];
    const title = htmlToText(row[2]);
    const uddg = /uddg=([^&"]+)/.exec(href);
    let url = href;
    if (uddg) {
      try {
        url = decodeURIComponent(uddg[1]);
      } catch {
        url = uddg[1];
      }
    }
    if (!/^https?:\/\//i.test(url)) continue;
    const after = source.slice(rowRe.lastIndex, rowRe.lastIndex + 1_200);
    const snippetMatch = /class="[^"]*result__snippet[^"]*"[^>]*>([\s\S]*?)<\/a>/i.exec(after)
      || /class="[^"]*result-snippet[^"]*"[^>]*>([\s\S]*?)<\/td>/i.exec(after);
    const snippet = snippetMatch ? htmlToText(snippetMatch[1]).slice(0, 280) : '';
    results.push({ title: title.slice(0, 160), url, snippet });
  }
  return results;
}

/** Compact history of finished steps for the autonomous loop. */
function formatStepHistory(history, limit = 8) {
  const steps = (Array.isArray(history) ? history : []).slice(-limit);
  if (!steps.length) return '';
  return '\n' + steps.map((step, index) => {
    const desc = String(step?.description ?? 'шаг').slice(0, 120);
    const out = String(step?.output ?? '').replace(/\s+/g, ' ').slice(0, 300);
    return `${index + 1}. ${desc} → ${out}`;
  }).join('\n');
}

/** Build the follow-up prompt that feeds an action result back to the model. */
export function buildActionFollowUpPrompt({ userPrompt, actionDescription, output, hops = 1, maxHops = 3, history = [] } = {}) {
  const result = String(output ?? '').slice(0, 12_000);
  const question = String(userPrompt ?? '').slice(0, 2_000);
  const steps = formatStepHistory(history);
  if (hops >= maxHops) {
    return `\u0414\u0435\u0439\u0441\u0442\u0432\u0438\u0435 \u00ab${actionDescription}\u00bb \u0432\u044b\u043f\u043e\u043b\u043d\u0435\u043d\u043e. \u0415\u0433\u043e \u0440\u0435\u0437\u0443\u043b\u044c\u0442\u0430\u0442:\n${result}${steps}\n\n\u0418\u0441\u0445\u043e\u0434\u043d\u044b\u0439 \u0437\u0430\u043f\u0440\u043e\u0441 \u043f\u043e\u043b\u044c\u0437\u043e\u0432\u0430\u0442\u0435\u043b\u044f: ${question}\n\u0411\u044e\u0434\u0436\u0435\u0442 \u0448\u0430\u0433\u043e\u0432 \u0438\u0441\u0447\u0435\u0440\u043f\u0430\u043d. \u0414\u0430\u0439 \u0444\u0438\u043d\u0430\u043b\u044c\u043d\u044b\u0439 \u043e\u0442\u0432\u0435\u0442 \u043f\u043e \u0440\u0435\u0437\u0443\u043b\u044c\u0442\u0430\u0442\u0430\u043c, \u0431\u0435\u0437 \u043d\u043e\u0432\u044b\u0445 \u0434\u0435\u0439\u0441\u0442\u0432\u0438\u0439 \u2014 \u0442\u043e\u043b\u044c\u043a\u043e \u043e\u0442\u0432\u0435\u0442 \u0441 \u0447\u0435\u0441\u0442\u043d\u044b\u043c \u0443\u043a\u0430\u0437\u0430\u043d\u0438\u0435\u043c, \u0447\u0442\u043e \u043d\u0435 \u0443\u0441\u043f\u0435\u043b\u043e \u0441\u0434\u0435\u043b\u0430\u0442\u044c.`;
  }
  return `\u0414\u0435\u0439\u0441\u0442\u0432\u0438\u0435 \u00ab${actionDescription}\u00bb \u0432\u044b\u043f\u043e\u043b\u043d\u0435\u043d\u043e. \u0415\u0433\u043e \u0440\u0435\u0437\u0443\u043b\u044c\u0442\u0430\u0442:\n${result}${steps}\n\n\u0418\u0441\u0445\u043e\u0434\u043d\u044b\u0439 \u0437\u0430\u043f\u0440\u043e\u0441 \u043f\u043e\u043b\u044c\u0437\u043e\u0432\u0430\u0442\u0435\u043b\u044f: ${question}\n\u0428\u0430\u0433 ${hops} \u0438\u0437 \u043c\u0430\u043a\u0441\u0438\u043c\u0443\u043c\u0430 ${maxHops}. \u0415\u0441\u043b\u0438 \u0446\u0435\u043b\u044c \u0435\u0449\u0451 \u043d\u0435 \u0434\u043e\u0441\u0442\u0438\u0433\u043d\u0443\u0442\u0430 \u2014 \u0432\u044b\u0432\u0435\u0434\u0438 \u0420\u041e\u0412\u041d\u041e \u041e\u0414\u041d\u041e \u0441\u043b\u0435\u0434\u0443\u044e\u0449\u0435\u0435 \u0434\u0435\u0439\u0441\u0442\u0432\u0438\u0435 \u0432 \u0431\u043b\u043e\u043a\u0435 device-action \u0438 \u0436\u0434\u0438 \u0435\u0433\u043e \u0440\u0435\u0437\u0443\u043b\u044c\u0442\u0430\u0442. \u0415\u0441\u043b\u0438 \u0446\u0435\u043b\u044c \u0432\u044b\u043f\u043e\u043b\u043d\u0435\u043d\u0430 \u043f\u043e\u043b\u043d\u043e\u0441\u0442\u044c\u044e \u2014 \u0434\u0430\u0439 \u0438\u0442\u043e\u0433\u043e\u0432\u044b\u0439 \u043e\u0442\u0432\u0435\u0442 \u0431\u0435\u0437 \u0434\u0435\u0439\u0441\u0442\u0432\u0438\u0439. \u041d\u0438\u0447\u0435\u0433\u043e \u043d\u0435 \u0432\u044b\u0434\u0443\u043c\u044b\u0432\u0430\u0439: \u0432\u0441\u0451, \u0447\u0442\u043e \u043a\u0430\u0441\u0430\u0435\u0442\u0441\u044f \u0443\u0441\u0442\u0440\u043e\u0439\u0441\u0442\u0432\u0430, \u0431\u0435\u0440\u0438 \u0442\u043e\u043b\u044c\u043a\u043e \u0438\u0437 \u0440\u0435\u0437\u0443\u043b\u044c\u0442\u0430\u0442\u0430 \u0432\u044b\u0448\u0435.`;
}

/** Build the status request queued after the user presses «Завершить». */
export function buildStopReportPrompt({ userPrompt, history = [] } = {}) {
  const question = String(userPrompt ?? '').slice(0, 2_000);
  const steps = formatStepHistory(history, 12) || '\n(\u0448\u0430\u0433\u043e\u0432 \u0435\u0449\u0451 \u043d\u0435 \u0431\u044b\u043b\u043e)';
  return `\u041f\u043e\u043b\u044c\u0437\u043e\u0432\u0430\u0442\u0435\u043b\u044c \u043d\u0430\u0436\u0430\u043b \u00ab\u0417\u0430\u0432\u0435\u0440\u0448\u0438\u0442\u044c\u00bb \u0438 \u043e\u0441\u0442\u0430\u043d\u0430\u0432\u0438\u043b \u0440\u0430\u0431\u043e\u0442\u0443. \u041d\u0435 \u0432\u044b\u043f\u043e\u043b\u043d\u044f\u0439 \u043d\u043e\u0432\u044b\u0445 \u0434\u0435\u0439\u0441\u0442\u0432\u0438\u0439. \u0421\u0434\u0435\u043b\u0430\u0439 \u043a\u043e\u0440\u043e\u0442\u043a\u0438\u0439 \u043e\u0442\u0447\u0451\u0442 \u043f\u043e \u0437\u0430\u0434\u0430\u0447\u0435: \u0447\u0442\u043e \u0443\u0436\u0435 \u0441\u0434\u0435\u043b\u0430\u043d\u043e, \u0447\u0442\u043e \u043e\u0441\u0442\u0430\u043b\u043e\u0441\u044c, \u0438 \u0447\u0451\u0442\u043a\u043e \u043f\u0440\u0435\u0434\u0443\u043f\u0440\u0435\u0434\u0438, \u0435\u0441\u043b\u0438 \u0437\u0430\u0434\u0430\u0447\u0430 \u043d\u0435 \u0437\u0430\u043a\u043e\u043d\u0447\u0435\u043d\u0430. \u0411\u0435\u0437 \u043d\u043e\u0432\u044b\u0445 \u0434\u0435\u0439\u0441\u0442\u0432\u0438\u0439 \u2014 \u0442\u043e\u043b\u044c\u043a\u043e \u043e\u0442\u0432\u0435\u0442.\n\n\u0417\u0430\u0434\u0430\u0447\u0430 \u043f\u043e\u043b\u044c\u0437\u043e\u0432\u0430\u0442\u0435\u043b\u044f: ${question}\n\u0412\u044b\u043f\u043e\u043b\u043d\u0435\u043d\u043d\u044b\u0435 \u0448\u0430\u0433\u0438:${steps}`;
}

export function createDeviceIntentActionWorker({ intentLauncher, linking, deviceTools, fileSystem, appSource, screenTools, diary, downloadTools, fetchImpl = globalThis.fetch, clipboard = null } = {}) {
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

  /**
   * Open a web link in the requested browser (Yandex/Chrome) or in whatever
   * browser the user keeps as the system default. A missing chosen browser
   * falls back to the default one instead of failing.
   */
  async function openWebLink(url, browser) {
    const packageName = BROWSER_PACKAGES[browser] ?? null;
    if (packageName && typeof intentLauncher?.startActivityAsync === 'function') {
      try {
        await intentLauncher.startActivityAsync('android.intent.action.VIEW', { data: url, packageName });
        return;
      } catch {
        // The chosen browser is not installed; open the default one.
      }
    }
    await startActivity('android.intent.action.VIEW', { data: url });
  }

  function requireDeviceTools() {
    if (!deviceTools || typeof deviceTools.deviceReport !== 'function') {
      throw new Error('Device inspection is unavailable in this build.');
    }
    return deviceTools;
  }

  function requireFileSystem() {
    if (!fileSystem || typeof fileSystem.readAsStringAsync !== 'function') {
      throw new Error('File access is unavailable in this build.');
    }
    return fileSystem;
  }

  function requireAppSource() {
    if (!appSource || typeof appSource.readAppSourceFile !== 'function') {
      throw new Error('The app source catalog is unavailable in this build.');
    }
    return appSource;
  }

  function requireScreenTools(method) {
    if (!screenTools || typeof screenTools[method] !== 'function') {
      throw new Error('Screen recognition is unavailable in this build.');
    }
    return screenTools;
  }

  function requireDiary() {
    if (!diary || typeof diary.add !== 'function' || typeof diary.list !== 'function') {
      throw new Error('The memory diary is unavailable in this build.');
    }
    return diary;
  }

  function requireDownloadTools(method) {
    if (!downloadTools || typeof downloadTools[method] !== 'function') {
      throw new Error('File downloads are unavailable in this build.');
    }
    return downloadTools;
  }

  function requireIntentLauncher() {
    if (!intentLauncher || typeof intentLauncher.startActivityAsync !== 'function') {
      throw new Error('System surfaces are unavailable in this build.');
    }
    return intentLauncher;
  }

  function guessMimeType(path) {
    const extension = String(path).toLowerCase().split('.').pop() ?? '';
    const byExtension = {
      pdf: 'application/pdf',
      png: 'image/png',
      jpg: 'image/jpeg',
      jpeg: 'image/jpeg',
      gif: 'image/gif',
      webp: 'image/webp',
      svg: 'image/svg+xml',
      mp3: 'audio/mpeg',
      m4a: 'audio/mp4',
      wav: 'audio/wav',
      ogg: 'audio/ogg',
      mp4: 'video/mp4',
      mkv: 'video/x-matroska',
      webm: 'video/webm',
      txt: 'text/plain',
      md: 'text/markdown',
      csv: 'text/csv',
      json: 'application/json',
      html: 'text/html',
      htm: 'text/html',
      zip: 'application/zip',
      apk: 'application/vnd.android.package-archive',
    };
    return byExtension[extension] ?? '*/*';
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
        if (task.dataClass !== 'local-only') {
          throw new Error('Device actions are always local-only.');
        }
        if ((task.risk ?? 'sensitive') === 'sensitive' && task.userConfirmed !== true) {
          throw new Error('This device action requires explicit confirmation.');
        }
        if (signal?.aborted) {
          const error = new Error('Device action was cancelled.');
          error.name = 'AbortError';
          throw error;
        }

        const params = task.payload ?? {};
        const detail = describeDeviceAction({ action: task.actionId, params });

        // Inspections and file reads/writes run in-process; their own errors
        // surface unchanged so the user sees the real reason.
        switch (task.actionId) {
          case 'read_device_report': {
            const report = requireDeviceTools().deviceReport();
            return { status: 'device-tool', actionId: task.actionId, detail, output: formatDeviceReport(report) };
          }
          case 'list_files': {
            const fs = requireFileSystem();
            const entries = await fs.readDirectoryAsync(params.path);
            const sorted = [...entries].sort();
            const shown = sorted.slice(0, 200);
            return {
              status: 'device-tool',
              actionId: task.actionId,
              detail,
              output: `${params.path} — объектов: ${entries.length}\n${shown.join('\n')}${entries.length > shown.length ? `\n… и ещё ${entries.length - shown.length}` : ''}`,
            };
          }
          case 'read_file': {
            const fs = requireFileSystem();
            const info = await fs.getInfoAsync(params.path);
            if (!info?.exists || info.isDirectory) throw new Error('Файл не найден или это папка.');
            if (typeof info.size === 'number' && info.size > 2_000_000) throw new Error('Файл больше 2 МБ — укажите файл поменьше.');
            const text = await fs.readAsStringAsync(params.path);
            const clipped = text.length > 20_000 ? `${text.slice(0, 20_000)}\n… [обрезано]` : text;
            return { status: 'device-tool', actionId: task.actionId, detail, output: `${params.path}\n${clipped}` };
          }
          case 'write_file': {
            const fs = requireFileSystem();
            await fs.writeAsStringAsync(params.path, params.text);
            return { status: 'device-tool', actionId: task.actionId, detail, output: `Записано в ${params.path} (${params.text.length} символов).` };
          }
          case 'list_app_source': {
            return { status: 'device-tool', actionId: task.actionId, detail, output: requireAppSource().describeAppSourceCatalog() };
          }
          case 'read_app_source': {
            const source = requireAppSource().readAppSourceFile(params.file);
            return { status: 'device-tool', actionId: task.actionId, detail, output: `${source.path}\n${source.text}` };
          }
          case 'set_setting': {
            requireDeviceTools().setSystemSetting(params.setting, params.value);
            return { status: 'device-tool', actionId: task.actionId, detail, output: `Настройка применена: ${params.setting} = ${params.value}.` };
          }
          case 'read_screen': {
            const capture = await requireScreenTools('captureScreenText').captureScreenText();
            if (!capture || capture.ok !== true) {
              throw Object.assign(
                new Error('Не удалось распознать экран: ' + (capture?.error ?? 'нет разрешения на захват экрана') + '. Нужно подтвердить захват в системном диалоге Android.') +
                  (capture?.accessibilityEnabled === false
                    ? ' Также включите услугу «Phone Agent · распознавание экрана» в Настройки → Специальные возможности, чтобы читать текст интерфейса точнее.'
                    : ''),
                { isActionError: true },
              );
            }
            const text = typeof capture.text === 'string' ? capture.text.trim() : '';
            const app = typeof capture.packageName === 'string' && capture.packageName
              ? `Приложение на экране: ${capture.packageName}\n`
              : '';
            const shot = typeof capture.imagePath === 'string' && capture.imagePath
              ? `\nСнимок экрана сохранён: ${capture.imagePath}`
              : '';
            const a11yHint = capture.accessibilityEnabled === false
              ? '\nПодсказка: включите услугу «Phone Agent · распознавание экрана» в Настройки → Специальные возможности, чтобы читать текст интерфейса (в том числе кириллицу) точнее.'
              : '';
            return {
              status: 'device-tool',
              actionId: task.actionId,
              detail,
              output: (text
                ? `${app}Текст на экране:\n${text}`
                : `${app}На экране не найдено распознаваемого текста.`) + shot + a11yHint,
            };
          }
          case 'tap_screen_text': {
            const tap = await requireScreenTools('tapScreenText').tapScreenText(params.text);
            if (!tap || tap.ok !== true) {
              throw Object.assign(
                new Error(
                  tap?.error === 'accessibility-disabled'
                    ? 'Не могу нажать: включите услугу «Phone Agent · распознавание экрана» в Настройки → Специальные возможности.'
                    : tap?.error === 'text-not-found'
                      ? `На экране нет элемента с подписью «${params.text}» — сначала откройте нужный экран.`
                      : 'Не удалось нажать элемент: ' + (tap?.error ?? 'неизвестная ошибка') + '.',
                ),
                { isActionError: true },
              );
            }
            return {
              status: 'device-tool',
              actionId: task.actionId,
              detail,
              output: `Нажато: «${tap.clickedText ?? params.text}»${tap.packageName ? ` (приложение ${tap.packageName})` : ''}.`,
            };
          }
          case 'type_text': {
            const typed = await requireScreenTools('typeText').typeText(params.text, params.field ?? '');
            if (!typed || typed.ok !== true) {
              throw Object.assign(
                new Error(
                  typed?.error === 'accessibility-disabled'
                    ? 'Не могу вводить текст: включите услугу «Phone Agent · распознавание экрана» в Настройки → Специальные возможности.'
                    : typed?.error === 'field-not-found'
                      ? `Не нашёл поле с подписью «${params.field}» — откройте нужный экран и попробуйте снова.`
                      : typed?.error === 'no-editable-field'
                        ? 'На экране нет поля для ввода — сначала откройте форму, поиск или чат.'
                        : 'Не удалось ввести текст: ' + (typed?.error ?? 'неизвестная ошибка') + '.',
                ),
                { isActionError: true },
              );
            }
            return {
              status: 'device-tool',
              actionId: task.actionId,
              detail,
              output: `Текст введён (${params.text.length} символов)${params.field ? ` в поле «${params.field}»` : ' в активное поле'}${typed.packageName ? ` (приложение ${typed.packageName})` : ''}.`,
            };
          }
          case 'press_key': {
            const pressed = await requireScreenTools('pressKey').pressKey(params.key);
            if (!pressed || pressed.ok !== true) {
              throw Object.assign(
                new Error(
                  pressed?.error === 'accessibility-disabled'
                    ? 'Не могу нажать кнопку: включите услугу «Phone Agent · распознавание экрана» в Настройки → Специальные возможности.'
                    : 'Не удалось нажать кнопку: ' + (pressed?.error ?? 'неизвестная ошибка') + '.',
                ),
                { isActionError: true },
              );
            }
            return {
              status: 'device-tool',
              actionId: task.actionId,
              detail,
              output: `Нажата системная кнопка: ${params.key === 'back' ? 'Назад' : params.key === 'home' ? 'Домой' : params.key === 'recents' ? 'Недавние' : 'Уведомления'}.`,
            };
          }
          case 'scroll_screen': {
            const scrolled = await requireScreenTools('scrollScreen').scrollScreen(params.direction);
            if (!scrolled || scrolled.ok !== true) {
              throw Object.assign(
                new Error(
                  scrolled?.error === 'accessibility-disabled'
                    ? 'Не могу прокрутить: включите услугу «Phone Agent · распознавание экрана» в Настройки → Специальные возможности.'
                    : scrolled?.error === 'no-scrollable'
                      ? 'На экране нечего прокручивать — это окно без списка.'
                      : 'Не удалось прокрутить: ' + (scrolled?.error ?? 'неизвестная ошибка') + '.',
                ),
                { isActionError: true },
              );
            }
            return {
              status: 'device-tool',
              actionId: task.actionId,
              detail,
              output: `Экран прокручен ${params.direction === 'down' ? 'вниз (ниже по содержимому)' : 'вверх'}${scrolled.packageName ? ` (приложение ${scrolled.packageName})` : ''}. Проверьте результат действием read_screen.`,
            };
          }
          case 'diary_write': {
            const saved = await requireDiary().add(params.text);
            return {
              status: 'device-tool',
              actionId: task.actionId,
              detail,
              output: `Записано в дневник (${saved.createdAt.slice(0, 10)}): «${saved.text}». Запись можно посмотреть и удалить в разделе «Дневник» настроек.`,
            };
          }
          case 'diary_read': {
            const entries = await requireDiary().list({ query: params.query ?? '', limit: 20 });
            const heading = params.query
              ? `Дневник, совпадения по «${params.query}» (${entries.length}):`
              : `Последние записи дневника (${entries.length}):`;
            return {
              status: 'device-tool',
              actionId: task.actionId,
              detail,
              output: entries.length
                ? `${heading}\n${entries.map((entry) => `— ${entry.createdAt.slice(0, 10)}: ${entry.text}`).join('\n')}`
                : params.query
                  ? `В дневнике нет записей, содержащих «${params.query}».`
                  : 'Дневник пуст — в нём пока ничего не запомнено.',
            };
          }
          case 'delete_file': {
            const fs = requireFileSystem();
            const info = await fs.getInfoAsync(params.path);
            if (info?.exists !== true) {
              throw Object.assign(new Error(`Файл не найден: ${params.path}`), { isActionError: true });
            }
            if (info.isDirectory === true) {
              throw Object.assign(new Error('Удалять можно только файлы, не папки.'), { isActionError: true });
            }
            await fs.deleteAsync(params.path, { idempotent: true });
            return {
              status: 'device-tool',
              actionId: task.actionId,
              detail,
              output: `Файл удалён: ${params.path}`,
            };
          }
          case 'open_file': {
            const fs = requireFileSystem();
            const info = await fs.getInfoAsync(params.path);
            if (info?.exists !== true) {
              throw Object.assign(new Error(`Файл не найден: ${params.path}`), { isActionError: true });
            }
            const data = requireDownloadTools('getContentUri').getContentUri(params.path);
            const mimeType = guessMimeType(params.path);
            await requireIntentLauncher().startActivityAsync('android.intent.action.VIEW', {
              data,
              type: mimeType,
              flags: 1,
            });
            return {
              status: 'device-action-opened',
              actionId: task.actionId,
              detail,
              output: `Файл открыт в системном просмотрщике (${mimeType}): ${params.path}`,
            };
          }
          case 'download_file': {
            const fs = requireFileSystem();
            const existing = await fs.getInfoAsync(params.path);
            if (existing?.exists === true) {
              throw Object.assign(
                new Error(`Файл уже существует: ${params.path}. Удалите его командой delete_file или укажите другой путь.`),
                { isActionError: true },
              );
            }
            const result = await requireDownloadTools('startDownload').startDownload({
              url: params.url,
              destination: params.path,
            });
            if (!result || result.ok !== true) {
              const reason = typeof result?.error === 'string' ? result.error : 'download-failed';
              const messages = {
                cancelled: 'Загрузка отменена. Повторная попытка продолжит с того же места.',
                'sha256-mismatch': 'Файл не прошёл проверку целостности и был удалён.',
                'size-mismatch': 'Размер файла не совпал с ожидаемым — файл удалён.',
                'download-busy': 'Другая загрузка уже выполняется. Дождитесь её завершения.',
              };
              throw Object.assign(
                new Error(`Скачивание не удалось: ${messages[reason] ?? 'проверьте подключение к интернету. Повтор продолжит с того же места.'}`),
                { isActionError: true },
              );
            }
            const mb = Number(result.bytes ?? 0) / (1024 * 1024);
            return {
              status: 'device-tool',
              actionId: task.actionId,
              detail,
              output: `Файл скачан: ${params.path} (${mb.toFixed(1)} МБ). Загрузка шла в фоне — её можно было продолжить в другом приложении.`,
            };
          }
          case 'copy_text': {
            if (!clipboard || typeof clipboard.setStringAsync !== 'function') {
              throw Object.assign(new Error('Буфер обмена недоступен в этой сборке.'), { isActionError: true });
            }
            await clipboard.setStringAsync(params.text);
            return {
              status: 'device-tool',
              actionId: task.actionId,
              detail,
              output: `Текст скопирован в буфер обмена (${params.text.length} символов) — его можно вставить в любом приложении.`,
            };
          }
          case 'draw_image': {
            const fs = requireFileSystem();
            if (typeof fs.writeAsStringAsync !== 'function' || typeof fs.makeDirectoryAsync !== 'function') {
              throw Object.assign(new Error('Запись файлов недоступна в этой сборке.'), { isActionError: true });
            }
            const directory = '/storage/emulated/0/Download/PhoneAgentImages';
            await fs.makeDirectoryAsync(directory, { intermediates: true });
            const path = `${directory}/${params.name}.svg`;
            await fs.writeAsStringAsync(path, params.svg, { encoding: 'utf8' });
            return {
              status: 'device-tool',
              actionId: task.actionId,
              detail,
              output: `Изображение нарисовано и сохранено: ${path}. Покажи пользователю: открой его действием open_file. Это векторное изображение (SVG) — иллюстрации, диаграммы, иконки, логотипы, сцены.`,
            };
          }
          case 'write_app_source': {
            if (!appSource || typeof appSource.writeAppSourceFile !== 'function') {
              throw Object.assign(new Error('Правка исходников приложения недоступна в этой сборке.'), { isActionError: true });
            }
            const saved = appSource.writeAppSourceFile(params.file, params.text);
            return {
              status: 'device-tool',
              actionId: task.actionId,
              detail,
              output: `Рабочая копия исходника обновлена: ${saved.path} (${saved.text.length} символов). Честно: это меняет копию кода для самопросмотра; поведение приложения изменится только после пересборки APK.`,
            };
          }
          case 'read_url': {
            if (typeof fetchImpl !== 'function') {
              throw Object.assign(new Error('Доступ в интернет недоступен в этой сборке.'), { isActionError: true });
            }
            let response;
            try {
              response = await fetchImpl(params.url, {
                headers: {
                  Accept: 'text/html,application/xhtml+xml,text/plain;q=0.9,*/*;q=0.5',
                  'User-Agent': 'PhoneAgent/35 (on-device assistant)',
                },
                redirect: 'follow',
              });
            } catch {
              throw Object.assign(new Error('Не удалось открыть страницу — проверьте подключение к интернету.'), { isActionError: true });
            }
            if (!response || !response.ok) {
              throw Object.assign(new Error(`Сервер ответил ошибкой ${response ? response.status : 'без ответа'}. Попробуйте другую ссылку.`), { isActionError: true });
            }
            const pageText = htmlToText(await response.text());
            if (!pageText) {
              throw Object.assign(new Error('Страница пустая или не содержит читаемого текста.'), { isActionError: true });
            }
            return {
              status: 'device-tool',
              actionId: task.actionId,
              detail,
              output: `Текст страницы ${params.url} (урезано до 8000 символов):\n${pageText.slice(0, 8_000)}`,
            };
          }
          case 'web_lookup': {
            if (typeof fetchImpl !== 'function') {
              throw Object.assign(new Error('Доступ в интернет недоступен в этой сборке.'), { isActionError: true });
            }
            let response;
            try {
              response = await fetchImpl(`https://html.duckduckgo.com/html/?q=${encodeURIComponent(params.query)}`, {
                headers: {
                  Accept: 'text/html,*/*;q=0.5',
                  'User-Agent': 'PhoneAgent/35 (on-device assistant)',
                },
                redirect: 'follow',
              });
            } catch {
              throw Object.assign(new Error('Поиск не удался — проверьте подключение к интернету.'), { isActionError: true });
            }
            if (!response || !response.ok) {
              throw Object.assign(new Error(`Поисковик ответил ошибкой ${response ? response.status : 'без ответа'}. Попробуйте позже.`), { isActionError: true });
            }
            const results = parseWebSearchResults(await response.text());
            if (!results.length) {
              throw Object.assign(new Error('Поиск не нашёл результатов — переформулируйте запрос.'), { isActionError: true });
            }
            const lines = results.map((r, index) => `${index + 1}. ${r.title}\n${r.url}${r.snippet ? `\n${r.snippet}` : ''}`);
            return {
              status: 'device-tool',
              actionId: task.actionId,
              detail,
              output: `Результаты поиска «${params.query}»:\n${lines.join('\n\n')}`,
            };
          }
          case 'open_uri': {
            const opened = deviceTools?.openUri?.(params.uri);
            if (opened !== true) {
              await startActivity('android.intent.action.VIEW', { data: params.uri });
            }
            return { status: 'device-action-opened', actionId: task.actionId, detail };
          }
          default:
            break;
        }

        try {
          switch (task.actionId) {
            case 'open_url':
              await openWebLink(params.url, params.browser);
              break;
            case 'web_search': {
              const searchUrl = `https://ya.ru/search/?text=${encodeURIComponent(params.query)}`;
              await openWebLink(searchUrl, params.browser);
              return {
                status: 'device-action-opened',
                actionId: task.actionId,
                detail,
                output: `Открыт поиск в интернете: ${searchUrl}`,
              };
            }
            case 'open_app': {
              const launched = deviceTools?.launchApp?.(params.package);
              if (launched?.ok === true) break;
              if (launched && launched.ok === false && launched.error === 'app-not-found') {
                throw Object.assign(new Error('Приложение не установлено на этом телефоне.'), { isActionError: true });
              }
              await linking.openURL(`${params.package}://`).catch(async () => {
                await startActivity('android.settings.APPLICATION_DETAILS_SETTINGS', {
                  data: `package:${params.package}`,
                });
              });
              break;
            }
            case 'close_app': {
              const closed = deviceTools?.closeApp?.(params.package);
              if (closed?.ok === true) {
                return {
                  status: 'device-action-opened',
                  actionId: task.actionId,
                  detail,
                  output: `Фоновые процессы ${params.package} завершены. Android не позволяет приложениям принудительно закрывать активное приложение — если оно было открыто, сверните его или вернитесь на рабочий стол.`,
                };
              }
              if (closed && closed.error === 'app-not-found') {
                throw Object.assign(new Error('Приложение не установлено на этом телефоне.'), { isActionError: true });
              }
              throw Object.assign(new Error('Не удалось завершить фоновые процессы приложения.'), { isActionError: true });
            }
            case 'go_home': {
              const went = deviceTools?.goHome?.();
              if (went === true) break;
              throw Object.assign(new Error('Не удалось открыть рабочий стол.'), { isActionError: true });
            }
            case 'uninstall_app':
              await startActivity('android.intent.action.DELETE', { data: `package:${params.package}` });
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
          if (error?.name === 'AbortError' || error?.isActionError) throw error;
          throw new Error('The system surface for this action could not be opened. Nothing else was changed.');
        }
        return {
          status: 'device-action-opened',
          actionId: task.actionId,
          detail,
        };
      },
    },
  };
}
