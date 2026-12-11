const DEFAULT_GAME_URL = 'https://m98978672-boop.github.io/games/roxtown/';
const EXPECTED_BOT_USERNAME = 'GrandTheftRat_bot';
const ALLOWED_UPDATES = ['message', 'callback_query'];
const MAX_UPDATE_BYTES = 1024 * 1024;

const COPY = {
  en: {
    home: 'Welcome to RoxTown Carnage — a top-down city game inspired by GTA2. Explore the streets, drive cars, take city jobs, visit shops, and meet other players. Open the Mini App or use the quick info buttons here in chat.',
    about: 'RoxTown Carnage is a top-down city sandbox. Play solo or join a shared city, explore the map, drive cars, take jobs, visit shops, and team up with other players.',
    how: 'Tap “Play RoxTown” to open the Mini App, enter a name, then press PLAY to join an active city or start a solo game. On phones and tablets, use the on-screen joystick and buttons.',
    controls: 'Keyboard: arrow keys move or steer; Enter gets in or out of a car; Ctrl fires; Space jumps or handbrakes; G opens the city map; Esc opens the menu. On touch screens, use the on-screen controls and CITY MAP button.',
    play: '🎮 Play RoxTown', aboutButton: 'ℹ️ About', howButton: '🕹 How to play', controlsButton: '⌨️ Controls',
    privateOnly: 'Open RoxTown in a private chat with the bot.',
    expired: 'That button has expired. Send /start to reopen the menu.',
  },
  ru: {
    home: 'Добро пожаловать в RoxTown Carnage — городской экшен с видом сверху, вдохновлённый GTA2. Исследуйте улицы, водите машины, берите задания, заходите в магазины и встречайте других игроков. Запустите Mini App или откройте краткую информацию прямо здесь, в чате.',
    about: 'RoxTown Carnage — городской экшен с видом сверху. Играйте в одиночку или заходите в общий город, исследуйте карту, водите машины, выполняйте задания, посещайте магазины и объединяйтесь с другими игроками.',
    how: 'Нажмите «Играть в RoxTown», чтобы открыть Mini App, введите имя и нажмите PLAY — вы присоединитесь к активному городу или начнёте одиночную игру. На телефоне используйте экранный джойстик и кнопки.',
    controls: 'Клавиатура: стрелки — движение и руль; Enter — сесть в машину или выйти; Ctrl — стрелять; Space — прыжок или ручник; G — карта города; Esc — меню. На телефоне используйте экранные кнопки и CITY MAP.',
    play: '🎮 Играть в RoxTown', aboutButton: 'ℹ️ Об игре', howButton: '🕹 Как играть', controlsButton: '⌨️ Управление',
    privateOnly: 'Откройте RoxTown в личном чате с ботом.',
    expired: 'Эта кнопка устарела. Отправьте /start, чтобы открыть меню снова.',
  },
};

const COMMANDS = [
  { command: 'start', description: 'Open RoxTown / Открыть RoxTown' },
  { command: 'play', description: 'Join the city / Играть в городе' },
  { command: 'info', description: 'About the game / Об игре' },
  { command: 'controls', description: 'Game controls / Управление' },
  { command: 'help', description: 'How to play / Как играть' },
];

const JSON_HEADERS = {
  'access-control-allow-origin': '*',
  'access-control-allow-headers': 'content-type, x-telegram-bot-api-secret-token, x-roxtown-setup-secret',
  'access-control-allow-methods': 'GET, POST, OPTIONS',
  'content-type': 'application/json; charset=utf-8',
};

function json(body, status = 200) {
  return new Response(JSON.stringify(body), { status, headers: JSON_HEADERS });
}

function validHttpsUrl(value) {
  try {
    const url = new URL(String(value || ''));
    const host = url.hostname.toLowerCase();
    const local = host === 'localhost' || host.endsWith('.localhost') || host === '127.0.0.1' || host === '[::1]';
    if (url.protocol !== 'https:' || !host || local || url.username || url.password) return null;
    return url.href;
  } catch {
    return null;
  }
}

function constantTimeEqual(actual, expected) {
  if (typeof actual !== 'string' || typeof expected !== 'string' || !actual || !expected) return false;
  const a = new TextEncoder().encode(actual);
  const b = new TextEncoder().encode(expected);
  let diff = a.length ^ b.length;
  const length = Math.max(a.length, b.length);
  for (let i = 0; i < length; i++) diff |= (a[i] ?? 0) ^ (b[i] ?? 0);
  return diff === 0;
}

function languageFor(update) {
  const code = update?.message?.from?.language_code ?? update?.callback_query?.from?.language_code ?? '';
  return /^ru(?:[-_]|$)/i.test(String(code)) ? 'ru' : 'en';
}

function menuMarkup(gameUrl, language) {
  const text = COPY[language];
  return {
    inline_keyboard: [
      [{ text: text.play, web_app: { url: gameUrl } }],
      [
        { text: text.aboutButton, callback_data: 'info:about' },
        { text: text.howButton, callback_data: 'info:how' },
      ],
      [{ text: text.controlsButton, callback_data: 'info:controls' }],
    ],
  };
}

function pageText(language, page) {
  return COPY[language][page] ?? COPY[language].home;
}

function createTelegramApi(token, fetchFn) {
  if (!token) throw new Error('missing_bot_token');
  return async (method, payload = {}) => {
    const timeout = typeof AbortSignal?.timeout === 'function' ? AbortSignal.timeout(12000) : undefined;
    let response;
    try {
      response = await fetchFn(`https://api.telegram.org/bot${token}/${method}`, {
        method: 'POST',
        headers: { 'content-type': 'application/json' },
        body: JSON.stringify(payload),
        ...(timeout ? { signal: timeout } : {}),
      });
    } catch {
      throw new Error(`telegram_${method}_unreachable`);
    }
    let data;
    try { data = await response.json(); } catch { data = null; }
    if (!response.ok || !data || data.ok !== true) {
      const error = new Error(`telegram_${method}_failed`);
      error.telegramDescription = String(data?.description ?? '');
      throw error;
    }
    return data.result;
  };
}

async function sendPage(api, gameUrl, chatId, language, page) {
  return await api('sendMessage', {
    chat_id: chatId,
    text: pageText(language, page),
    reply_markup: menuMarkup(gameUrl, language),
    disable_web_page_preview: true,
  });
}

async function editPage(api, gameUrl, query, language, page) {
  const chat = query?.message?.chat;
  const messageId = query?.message?.message_id;
  if (!chat || chat.type !== 'private' || !Number.isSafeInteger(chat.id) || !Number.isSafeInteger(messageId)) {
    await api('answerCallbackQuery', { callback_query_id: query.id, text: COPY[language].privateOnly });
    return;
  }
  await api('answerCallbackQuery', { callback_query_id: query.id });
  try {
    await api('editMessageText', {
      chat_id: chat.id,
      message_id: messageId,
      text: pageText(language, page),
      reply_markup: menuMarkup(gameUrl, language),
      disable_web_page_preview: true,
    });
  } catch (error) {
    const reason = error?.telegramDescription ?? error?.message ?? error;
    if (!/message is not modified/i.test(String(reason))) throw error;
  }
}

async function onUpdate(api, gameUrl, update) {
  const language = languageFor(update);
  const message = update?.message;
  const callback = update?.callback_query;
  if (callback) {
    const raw = String(callback.data ?? '');
    const legacyPages = { help: 'how', profile: 'about', top: 'about', choice: 'home', act: 'home', skip: 'home' };
    const page = legacyPages[raw] ?? (/^info:(home|about|how|controls)$/.exec(raw)?.[1] ?? '');
    if (!page) {
      await api('answerCallbackQuery', { callback_query_id: callback.id, text: COPY[language].expired });
      return;
    }
    await editPage(api, gameUrl, callback, language, page);
    return;
  }

  if (!message?.chat || message.chat.type !== 'private' || !Number.isSafeInteger(message.chat.id)) return;
  const match = /^\/([a-z0-9_]+)(?:@[a-z0-9_]+)?(?:\s|$)/i.exec(String(message.text ?? '').trim());
  if (!match) return;
  const command = match[1].toLowerCase();
  if (!['start', 'play', 'game', 'help', 'info', 'controls'].includes(command)) return;
  const page = command === 'help' ? 'how' : command === 'info' ? 'about' : command === 'controls' ? 'controls' : 'home';
  await sendPage(api, gameUrl, message.chat.id, language, page);
}

function canonicalWebhookUrl(projectUrl) {
  const base = validHttpsUrl(projectUrl);
  if (!base) return null;
  const root = new URL(base);
  root.pathname = '/functions/v1/gtr-bot';
  root.search = '?action=hook';
  root.hash = '';
  return root.href;
}

function safeWebhookSummary(info, expectedUrl) {
  return {
    url: info?.url ?? '',
    configured: info?.url === expectedUrl,
    pendingUpdates: Number.isSafeInteger(info?.pending_update_count) ? info.pending_update_count : null,
    allowedUpdates: Array.isArray(info?.allowed_updates) ? info.allowed_updates : [],
    lastErrorDate: Number.isSafeInteger(info?.last_error_date) ? info.last_error_date : null,
  };
}

async function readLimitedText(request, maxBytes) {
  const declared = Number(request.headers.get('content-length'));
  if (Number.isFinite(declared) && declared > maxBytes) return { tooLarge: true, text: '' };
  if (!request.body) return { tooLarge: false, text: '' };
  const reader = request.body.getReader();
  const decoder = new TextDecoder();
  let bytes = 0, text = '';
  try {
    while (true) {
      const { done, value } = await reader.read();
      if (done) break;
      bytes += value.byteLength;
      if (bytes > maxBytes) {
        await reader.cancel().catch(() => {});
        return { tooLarge: true, text: '' };
      }
      text += decoder.decode(value, { stream: true });
    }
    text += decoder.decode();
    return { tooLarge: false, text };
  } catch {
    return { tooLarge: false, text: null };
  }
}

export function createHandler({ botToken, webhookSecret, gameUrl, supabaseUrl, fetchFn = globalThis.fetch } = {}) {
  const appUrl = validHttpsUrl(gameUrl || DEFAULT_GAME_URL);
  const hookUrl = canonicalWebhookUrl(supabaseUrl);
  const api = botToken ? createTelegramApi(botToken, fetchFn) : null;

  return async (request) => {
    if (request.method === 'OPTIONS') return new Response(null, { status: 204, headers: JSON_HEADERS });
    const url = new URL(request.url);
    const action = url.searchParams.get('action');

    if (action === 'info' && request.method === 'GET') {
      if (!appUrl) return json({ ok: false, error: 'Invalid game URL configuration.' }, 500);
      return json({ ok: true, game: 'RoxTown Carnage', gameUrl: appUrl });
    }

    if (action === 'setup') {
      if (request.method !== 'POST') return json({ ok: false, error: 'Method not allowed.' }, 405);
      if (!webhookSecret || !constantTimeEqual(request.headers.get('x-roxtown-setup-secret') ?? '', webhookSecret)) {
        return json({ ok: false, error: 'Unauthorized.' }, 401);
      }
      if (!api || !appUrl || !hookUrl) return json({ ok: false, error: 'Bot setup is not configured.' }, 503);
      try {
        const me = await api('getMe');
        if (String(me?.username ?? '').toLowerCase() !== EXPECTED_BOT_USERNAME.toLowerCase()) {
          return json({ ok: false, error: 'The configured bot identity does not match the approved RoxTown bot.', bot: me?.username ?? null }, 409);
        }
        const webhookSet = await api('setWebhook', {
          url: hookUrl,
          secret_token: webhookSecret,
          allowed_updates: ALLOWED_UPDATES,
          drop_pending_updates: false,
        });
        const [commandsSet, menuSet, webhookInfo] = await Promise.all([
          api('setMyCommands', { commands: COMMANDS }),
          api('setChatMenuButton', {
            menu_button: { type: 'web_app', text: 'Play RoxTown', web_app: { url: appUrl } },
          }),
          api('getWebhookInfo'),
        ]);
        const webhook = safeWebhookSummary(webhookInfo, hookUrl);
        const ok = webhookSet === true && webhook.configured;
        return json({
          ok,
          bot: me.username,
          game: 'RoxTown Carnage',
          gameUrl: appUrl,
          webhook,
          commandsConfigured: commandsSet === true,
          menuConfigured: menuSet === true,
          pendingUpdatesDropped: false,
        }, ok ? 200 : 502);
      } catch {
        return json({ ok: false, error: 'Telegram setup failed; no pending updates were intentionally discarded.' }, 502);
      }
    }

    if (action === 'hook') {
      if (request.method !== 'POST') return json({ ok: false, error: 'Method not allowed.' }, 405);
      if (!webhookSecret || !constantTimeEqual(request.headers.get('x-telegram-bot-api-secret-token') ?? '', webhookSecret)) {
        return json({ ok: false, error: 'Unauthorized.' }, 401);
      }
      if (!api || !appUrl) return json({ ok: false, error: 'Bot handler is not configured.' }, 503);
      const requestBody = await readLimitedText(request, MAX_UPDATE_BYTES);
      if (requestBody.tooLarge) return json({ ok: false, error: 'Update too large.' }, 413);
      if (requestBody.text === null) return json({ ok: false, error: 'Could not read update.' }, 400);
      let update;
      try { update = JSON.parse(requestBody.text); } catch { return json({ ok: false, error: 'Invalid JSON.' }, 400); }
      if (!update || typeof update !== 'object' || Array.isArray(update)) return json({ ok: false, error: 'Invalid update.' }, 400);
      try {
        await onUpdate(api, appUrl, update);
        return json({ ok: true });
      } catch {
        return json({ ok: false, error: 'Update processing failed.' }, 502);
      }
    }

    return json({ ok: false, error: 'Not found.' }, 404);
  };
}

export { COMMANDS, COPY, DEFAULT_GAME_URL, EXPECTED_BOT_USERNAME, validHttpsUrl, menuMarkup, onUpdate };

// Supabase Edge Function runtime configuration.
const supabaseUrl = Deno.env.get('SUPABASE_URL') ?? 'https://cuhfnzgytndyntpbnbda.supabase.co';
const gameUrl = Deno.env.get('ROXTOWN_GAME_URL') ?? DEFAULT_GAME_URL;
const botToken = Deno.env.get('GTR_BOT_TOKEN') ?? '';
const webhookSecret = Deno.env.get('ROXTOWN_WEBHOOK_SECRET') ?? '';

Deno.serve(createHandler({ botToken, webhookSecret, gameUrl, supabaseUrl }));
