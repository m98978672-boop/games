'use strict';

const TOKEN_PATTERN = /^\d+:[A-Za-z0-9_-]{20,}$/;
const COMMANDS = [
  { command: 'start', description: 'Open RoxTown / Открыть RoxTown' },
  { command: 'play', description: 'Join the city / Играть в городе' },
  { command: 'info', description: 'About the game / Об игре' },
  { command: 'controls', description: 'Game controls / Управление' },
  { command: 'help', description: 'How to play / Как играть' },
];

const COPY = {
  en: {
    home: 'Welcome to RoxTown Carnage — a top-down multiplayer city game inspired by GTA2. Explore the streets, drive and steal cars, take city jobs, visit shops, and start fights. Launch the Mini App or browse the quick info buttons here without leaving the chat.',
    about: 'RoxTown Carnage is a top-down city sandbox. Play solo or join a shared city, explore the map, drive cars, take jobs, visit shops, and team up with other players. Open the Mini App below to play.',
    how: 'Tap “Play RoxTown” to open the Mini App, enter a name, then press PLAY to join an active city or start a solo game. On phones and tablets, use the on-screen joystick and buttons.',
    controls: 'Keyboard: arrow keys move or steer; Enter gets in or out of a car; Ctrl fires; Space jumps or handbrakes; G opens the city map; Esc opens the menu. On touch screens, use the on-screen controls and CITY MAP button.',
    play: '🎮 Play RoxTown', aboutButton: 'ℹ️ About', howButton: '🕹 How to play', controlsButton: '⌨️ Controls',
    privateOnly: 'Open RoxTown in a private chat with the bot.',
    unknown: 'That button has expired. Use /start to reopen the menu.',
  },
  ru: {
    home: 'Добро пожаловать в RoxTown Carnage — многопользовательский город сверху, вдохновлённый GTA2. Исследуйте улицы, водите и угоняйте машины, берите городские задания, заходите в магазины и устраивайте драки. Запустите Mini App или откройте краткую информацию прямо здесь, не выходя из чата.',
    about: 'RoxTown Carnage — городской экшен с видом сверху. Играйте в одиночку или заходите в общий город, исследуйте карту, водите машины, выполняйте задания, посещайте магазины и объединяйтесь с другими игроками. Для игры откройте Mini App ниже.',
    how: 'Нажмите «Играть в RoxTown», чтобы открыть Mini App, введите имя и нажмите PLAY — вы присоединитесь к активному городу или начнёте одиночную игру. На телефоне используйте экранный джойстик и кнопки.',
    controls: 'Клавиатура: стрелки — движение и руль; Enter — сесть в машину или выйти; Ctrl — стрелять; Space — прыжок или ручник; G — карта города; Esc — меню. На телефоне используйте экранные кнопки и CITY MAP.',
    play: '🎮 Играть в RoxTown', aboutButton: 'ℹ️ Об игре', howButton: '🕹 Как играть', controlsButton: '⌨️ Управление',
    privateOnly: 'Откройте RoxTown в личном чате с ботом.',
    unknown: 'Эта кнопка устарела. Отправьте /start, чтобы открыть меню снова.',
  },
};

function validGameUrl(value) {
  try {
    const url = new URL(String(value || ''));
    const host = url.hostname.toLowerCase();
    const local = host === 'localhost' || host.endsWith('.localhost') || host === '127.0.0.1' || host === '[::1]';
    return url.protocol === 'https:' && !!host && !local && !url.username && !url.password ? url.href : null;
  } catch {
    return null;
  }
}

function languageFor(update) {
  const code = update && update.message && update.message.from && update.message.from.language_code
    || update && update.callback_query && update.callback_query.from && update.callback_query.from.language_code
    || '';
  return /^ru(?:[-_]|$)/i.test(code) ? 'ru' : 'en';
}

function menuMarkup(gameUrl, language) {
  const text = COPY[language] || COPY.en;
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

function buildReply(update, gameUrl) {
  const message = update && update.message;
  if (!message || !message.chat || message.chat.type !== 'private' || !Number.isSafeInteger(message.chat.id)) return null;
  const match = /^\/([a-z0-9_]+)(?:@[a-z0-9_]+)?(?:\s|$)/i.exec(String(message.text || '').trim());
  if (!match || !['start', 'play', 'game', 'help', 'info', 'controls'].includes(match[1].toLowerCase())) return null;
  const url = validGameUrl(gameUrl);
  if (!url) throw new Error('TELEGRAM_GAME_URL must be a public HTTPS URL.');
  const language = languageFor(update), copy = COPY[language];
  const command = match[1].toLowerCase();
  const page = command === 'help' ? 'how' : command === 'info' ? 'about' : command === 'controls' ? 'controls' : 'home';
  return {
    chat_id: message.chat.id,
    text: copy[page],
    reply_markup: menuMarkup(url, language),
    disable_web_page_preview: true,
  };
}

function buildCallbackReply(update, gameUrl) {
  const query = update && update.callback_query;
  if (!query || typeof query.id !== 'string' || !query.id) return null;
  const language = languageFor(update), copy = COPY[language];
  const answerCallbackQuery = { callback_query_id: query.id };
  const message = query.message, chat = message && message.chat;
  if (!chat || chat.type !== 'private' || !Number.isSafeInteger(chat.id)
    || !Number.isSafeInteger(message.message_id)) {
    answerCallbackQuery.text = copy.privateOnly;
    return { answerCallbackQuery };
  }
  const match = /^info:(home|about|how|controls)$/.exec(String(query.data || ''));
  if (!match) {
    answerCallbackQuery.text = copy.unknown;
    return { answerCallbackQuery };
  }
  const url = validGameUrl(gameUrl);
  if (!url) throw new Error('TELEGRAM_GAME_URL must be a public HTTPS URL.');
  return {
    answerCallbackQuery,
    editMessageText: {
      chat_id: chat.id,
      message_id: message.message_id,
      text: copy[match[1]],
      reply_markup: menuMarkup(url, language),
      disable_web_page_preview: true,
    },
  };
}

async function handleUpdate(update, api, gameUrl) {
  if (update && update.callback_query) {
    const reply = buildCallbackReply(update, gameUrl);
    if (!reply) return false;
    await api('answerCallbackQuery', reply.answerCallbackQuery);
    if (reply.editMessageText) {
      try { await api('editMessageText', reply.editMessageText); }
      catch (error) {
        if (!/message is not modified/i.test(String(error && error.message || error))) throw error;
      }
    }
    return true;
  }
  const reply = buildReply(update, gameUrl);
  if (!reply) return false;
  await api('sendMessage', reply);
  return true;
}

function createTelegramApi(token, fetchFn = globalThis.fetch) {
  if (!TOKEN_PATTERN.test(String(token || ''))) throw new Error('Set TELEGRAM_BOT_TOKEN to a valid BotFather token.');
  if (typeof fetchFn !== 'function') throw new Error('This Node.js runtime must provide fetch().');
  const base = `https://api.telegram.org/bot${token}`;
  return async (method, payload = {}) => {
    const response = await fetchFn(`${base}/${method}`, {
      method: 'POST',
      headers: { 'content-type': 'application/json' },
      body: JSON.stringify(payload),
      signal: AbortSignal.timeout(35000),
    });
    let data;
    try { data = await response.json(); } catch { data = null; }
    if (!response.ok || !data || data.ok !== true) {
      const error = new Error(`Telegram ${method} failed${response.status ? ` (HTTP ${response.status})` : ''}${data && data.description ? `: ${data.description}` : ''}`);
      error.status = response.status;
      throw error;
    }
    return data.result;
  };
}

async function run({ token, gameUrl, api = createTelegramApi(token) }) {
  const url = validGameUrl(gameUrl);
  if (!url) throw new Error('Set TELEGRAM_GAME_URL to the public HTTPS address of the RoxTown game.');
  const webhook = await api('getWebhookInfo');
  if (webhook && webhook.url) throw new Error('This bot already has a webhook. Do not start polling alongside it; remove the webhook intentionally or use a separate bot token.');
  await api('setMyCommands', { commands: COMMANDS });
  await api('setChatMenuButton', { menu_button: { type: 'web_app', text: 'Play RoxTown', web_app: { url } } });

  let running = true;
  const stop = () => { running = false; };
  process.once('SIGINT', stop);
  process.once('SIGTERM', stop);
  let offset = 0;
  console.log('RoxTown Telegram bot is polling. Ctrl+C stops it.');
  try {
    while (running) {
      try {
        const updates = await api('getUpdates', { offset, timeout: 25, allowed_updates: ['message', 'callback_query'] });
        for (const update of Array.isArray(updates) ? updates : []) {
          try { await handleUpdate(update, api, url); }
          catch (error) {
            const message = String(error && error.message || error).split(String(token)).join('[redacted]');
            console.error('[RoxTown Telegram bot]', message);
          }
          if (Number.isSafeInteger(update.update_id)) offset = Math.max(offset, update.update_id + 1);
        }
      } catch (error) {
        if (error && error.status === 409) throw new Error('Telegram rejected polling (HTTP 409). A webhook is active or another poller is using this bot.');
        const message = String(error && error.message || error).split(String(token)).join('[redacted]');
        console.error('[RoxTown Telegram bot]', message);
        await new Promise((resolve) => setTimeout(resolve, 2000));
      }
    }
  } finally {
    process.removeListener('SIGINT', stop);
    process.removeListener('SIGTERM', stop);
  }
}

if (require.main === module) {
  const token = process.env.TELEGRAM_BOT_TOKEN || '';
  const gameUrl = process.env.TELEGRAM_GAME_URL || '';
  if (!TOKEN_PATTERN.test(token) || !validGameUrl(gameUrl)) {
    console.error('Configure TELEGRAM_BOT_TOKEN and TELEGRAM_GAME_URL (a public HTTPS game URL) before starting the bot.');
    process.exitCode = 1;
  } else {
    run({ token, gameUrl }).catch((error) => {
      console.error('[RoxTown Telegram bot]', String(error && error.message || error).split(token).join('[redacted]'));
      process.exitCode = 1;
    });
  }
}

module.exports = { COMMANDS, validGameUrl, buildReply, buildCallbackReply, handleUpdate, createTelegramApi, run };
