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
assert.equal(reply.reply_markup.inline_keyboard[1][0].callback_data, 'info:about', 'the bot should expose an in-chat About button');
assert.equal(reply.reply_markup.inline_keyboard[1][1].callback_data, 'info:how', 'the bot should expose an in-chat How to play button');
assert.equal(reply.reply_markup.inline_keyboard[2][0].callback_data, 'info:controls', 'the bot should expose an in-chat Controls button');
assert.ok(TelegramBot.COMMANDS.some((command) => command.command === 'info'));
assert.ok(TelegramBot.COMMANDS.some((command) => command.command === 'controls'));
assert.equal(TelegramBot.buildReply({ message: { chat: { id: 1, type: 'group' }, text: '/play' } }, gameUrl), null,
  'Telegram Mini App launch buttons should only be sent in private chats');
assert.equal(TelegramBot.buildReply({ message: { chat: { id: 1, type: 'private' }, text: 'hello' } }, gameUrl), null);
assert.throws(() => TelegramBot.buildReply({ message: { chat: { id: 1, type: 'private' }, text: '/play' } }, 'http://insecure.example'), /HTTPS/);

const russianReply = TelegramBot.buildReply({
  message: { chat: { id: 4321, type: 'private' }, from: { language_code: 'ru' }, text: '/help' },
}, gameUrl);
assert.match(russianReply.text, /нажмите|Нажмите/);
assert.equal(russianReply.reply_markup.inline_keyboard[0][0].text, '🎮 Играть в RoxTown');

const callbackUpdate = {
  update_id: 6,
  callback_query: {
    id: 'callback-17', data: 'info:controls', from: { language_code: 'ru' },
    message: { message_id: 44, chat: { id: 4321, type: 'private' } },
  },
};
const callbackReply = TelegramBot.buildCallbackReply(callbackUpdate, gameUrl);
assert.deepEqual(callbackReply.answerCallbackQuery, { callback_query_id: 'callback-17' }, 'button taps should stop Telegram loading indicators');
assert.equal(callbackReply.editMessageText.chat_id, 4321);
assert.equal(callbackReply.editMessageText.message_id, 44);
assert.match(callbackReply.editMessageText.text, /Клавиатура/);
assert.equal(callbackReply.editMessageText.reply_markup.inline_keyboard[0][0].web_app.url, gameUrl,
  'the Mini App launch button should remain available on each info screen');
const groupCallback = TelegramBot.buildCallbackReply({
  callback_query: { id: 'group-callback', data: 'info:about', message: { message_id: 1, chat: { id: -12, type: 'group' } } },
}, gameUrl);
assert.ok(groupCallback.answerCallbackQuery.text, 'group taps should receive a short private-chat hint');
assert.equal(groupCallback.editMessageText, undefined, 'info callbacks must not edit group messages');
assert.equal(TelegramBot.buildCallbackReply({ callback_query: { id: 'invalid', data: 'unknown' } }, gameUrl).editMessageText, undefined,
  'unsupported callbacks should be answered without editing a message');
assert.equal(TelegramBot.buildCallbackReply({}, gameUrl), null);

(async () => {
  const handled = [];
  const fakeApi = async (method, payload) => { handled.push({ method, payload }); };
  await TelegramBot.handleUpdate(callbackUpdate, fakeApi, gameUrl);
  assert.deepEqual(handled.map((call) => call.method), ['answerCallbackQuery', 'editMessageText'],
    'button taps should be acknowledged and answered by editing the bot message in chat');
  assert.equal(handled[1].payload.message_id, 44);
  handled.length = 0;
  await TelegramBot.handleUpdate({ message: { chat: { id: 4321, type: 'private' }, text: '/start' } }, fakeApi, gameUrl);
  assert.deepEqual(handled.map((call) => call.method), ['sendMessage'], 'slash commands should send the same interactive chat menu');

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
  console.log('RoxTown Telegram integration test passed (Mini App launch, in-chat info callbacks, Russian labels, and mocked Bot API).');
})().catch((error) => {
  console.error(error.stack || error);
  process.exitCode = 1;
});
