'use strict';

const TOKEN_PATTERN = /^\d+:[A-Za-z0-9_-]{20,}$/;
const COMMANDS = [
  { command: 'start', description: 'Open RoxTown' },
  { command: 'play', description: 'Join the city' },
  { command: 'help', description: 'How to play' },
];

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

function buildReply(update, gameUrl) {
  const message = update && update.message;
  if (!message || !message.chat || message.chat.type !== 'private' || !Number.isSafeInteger(message.chat.id)) return null;
  const match = /^\/([a-z0-9_]+)(?:@[a-z0-9_]+)?(?:\s|$)/i.exec(String(message.text || '').trim());
  if (!match || !['start', 'play', 'game', 'help'].includes(match[1].toLowerCase())) return null;
  const url = validGameUrl(gameUrl);
  if (!url) throw new Error('TELEGRAM_GAME_URL must be a public HTTPS URL.');
  const text = match[1].toLowerCase() === 'help'
    ? 'Open RoxTown below to join the shared city. Choose a name, then use the lobby controls to start or join.'
    : 'Welcome to RoxTown Carnage. Open the game to join the city with friends.';
  return {
    chat_id: message.chat.id,
    text,
    reply_markup: { inline_keyboard: [[{ text: '🎮 Play RoxTown', web_app: { url } }]] },
    disable_web_page_preview: true,
  };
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
        const updates = await api('getUpdates', { offset, timeout: 25, allowed_updates: ['message'] });
        for (const update of Array.isArray(updates) ? updates : []) {
          const reply = buildReply(update, url);
          if (reply) await api('sendMessage', reply);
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

module.exports = { COMMANDS, validGameUrl, buildReply, createTelegramApi, run };
