'use strict';

const assert = require('node:assert/strict');
const TelegramBot = require('../telegram-bot.js');

const gameUrl = 'https://play.example.org/roxtown/';
assert.equal(TelegramBot.validGameUrl(gameUrl), gameUrl);
for (const invalid of ['', 'http://play.example.org/', 'https://localhost/game', 'https://127.0.0.1/game', 'javascript:alert(1)']) {
  assert.equal(TelegramBot.validGameUrl(invalid), null, `unsafe or non-HTTPS URL should be rejected: ${invalid}`);
}

const reply = TelegramBot.buildReply({
  update_id: 5,
  message: { chat: { id: 4321, type: 'private' }, text: '/start@RoxTownBot payload' },
}, gameUrl);
assert.equal(reply.chat_id, 4321);
assert.match(reply.text, /RoxTown Carnage/);
assert.deepEqual(reply.reply_markup.inline_keyboard[0][0], { text: '🎮 Play RoxTown', web_app: { url: gameUrl } });
assert.equal(TelegramBot.buildReply({ message: { chat: { id: 1, type: 'group' }, text: '/play' } }, gameUrl), null,
  'Telegram Mini App launch buttons should only be sent in private chats');
assert.equal(TelegramBot.buildReply({ message: { chat: { id: 1, type: 'private' }, text: 'hello' } }, gameUrl), null);
assert.throws(() => TelegramBot.buildReply({ message: { chat: { id: 1, type: 'private' }, text: '/play' } }, 'http://insecure.example'), /HTTPS/);

(async () => {
  const token = '123456:ABCDEFGHIJKLMNOPQRSTUVWXYZ_123456';
  let request;
  const api = TelegramBot.createTelegramApi(token, async (url, options) => {
    request = { url, options };
    return { ok: true, status: 200, json: async () => ({ ok: true, result: { id: 9 } }) };
  });
  assert.deepEqual(await api('getMe', {}), { id: 9 });
  assert.match(request.url, /api\.telegram\.org\/bot123456:/);
  assert.equal(request.options.method, 'POST');
  assert.equal(request.options.headers['content-type'], 'application/json');
  assert.throws(() => TelegramBot.createTelegramApi('invalid'), /TELEGRAM_BOT_TOKEN/);
  console.log('RoxTown Telegram integration test passed (private-chat Mini App launch, HTTPS validation, and mocked Bot API).');
})().catch((error) => {
  console.error(error.stack || error);
  process.exitCode = 1;
});
