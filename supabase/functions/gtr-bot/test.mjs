import assert from 'node:assert/strict';
import { createHandler, DEFAULT_GAME_URL, validHttpsUrl } from './core.mjs';

const BOT_TOKEN = '123456789:mock-token-not-a-real-credential';
const WEBHOOK_SECRET = 'mock-webhook-secret-with-enough-entropy-for-tests';
const SUPABASE_URL = 'https://test-project.supabase.co';
const HOOK_URL = `${SUPABASE_URL}/functions/v1/gtr-bot?action=hook`;

function makeTelegramFetch({ username = 'GrandTheftRat_bot', editDescription = '' } = {}) {
  const calls = [];
  const fetchFn = async (url, init) => {
    const method = String(url).split('/').pop();
    const payload = JSON.parse(init.body || '{}');
    calls.push({ method, payload, url: String(url) });
    let result = true;
    if (method === 'getMe') result = { id: 99, is_bot: true, username };
    if (method === 'getWebhookInfo') result = {
      url: calls.find((call) => call.method === 'setWebhook')?.payload.url ?? '',
      pending_update_count: 0,
      allowed_updates: ['message', 'callback_query'],
    };
    if (method === 'sendMessage') result = { message_id: 7, chat: { id: payload.chat_id } };
    if (method === 'editMessageText' && editDescription) {
      return new Response(JSON.stringify({ ok: false, description: editDescription }), { status: 400, headers: { 'content-type': 'application/json' } });
    }
    if (method === 'editMessageText') result = { message_id: payload.message_id };
    return new Response(JSON.stringify({ ok: true, result }), { status: 200, headers: { 'content-type': 'application/json' } });
  };
  return { fetchFn, calls };
}

function makeHandler(options = {}) {
  const mocked = makeTelegramFetch(options);
  const handler = createHandler({
    botToken: BOT_TOKEN,
    webhookSecret: WEBHOOK_SECRET,
    supabaseUrl: SUPABASE_URL,
    fetchFn: mocked.fetchFn,
    ...options,
  });
  return { handler, ...mocked };
}

const info = await createHandler({}) (new Request('https://edge.example/functions/v1/gtr-bot?action=info'));
assert.equal(info.status, 200);
assert.equal((await info.json()).gameUrl, DEFAULT_GAME_URL);
assert.equal(validHttpsUrl('http://example.com'), null);
assert.equal(validHttpsUrl('https://localhost/game'), null);
assert.equal(validHttpsUrl('https://user:pass@example.com/game'), null);
assert.equal(validHttpsUrl('https://game.example/'), 'https://game.example/');

{
  const { handler, calls } = makeHandler();
  const response = await handler(new Request(`https://edge.example/functions/v1/gtr-bot?action=hook`, {
    method: 'POST',
    headers: { 'content-type': 'application/json' },
    body: JSON.stringify({ message: { text: '/start', chat: { id: 1, type: 'private' } } }),
  }));
  assert.equal(response.status, 401, 'unauthenticated webhook is rejected');
  assert.equal(calls.length, 0, 'rejected webhook never calls Telegram');
}

{
  const { handler, calls } = makeHandler();
  const response = await handler(new Request('https://edge.example/functions/v1/gtr-bot?action=setup', {
    method: 'POST',
    body: '{}',
  }));
  assert.equal(response.status, 401, 'unauthenticated setup is rejected');
  assert.equal(calls.length, 0, 'rejected setup never calls Telegram');
}

{
  const { handler, calls } = makeHandler();
  const response = await handler(new Request('https://edge.example/functions/v1/gtr-bot?action=setup', {
    method: 'POST',
    headers: { 'x-roxtown-setup-secret': WEBHOOK_SECRET, 'content-type': 'application/json' },
    body: '{}',
  }));
  const body = await response.json();
  assert.equal(response.status, 200);
  assert.equal(body.ok, true);
  assert.equal(body.bot, 'GrandTheftRat_bot');
  assert.equal(body.gameUrl, DEFAULT_GAME_URL);
  assert.equal(body.webhook.url, HOOK_URL);
  assert.equal(body.webhook.configured, true);
  assert.equal(body.pendingUpdatesDropped, false);
  const webhookCall = calls.find((call) => call.method === 'setWebhook');
  assert.equal(webhookCall.payload.url, HOOK_URL);
  assert.equal(webhookCall.payload.secret_token, WEBHOOK_SECRET);
  assert.equal(webhookCall.payload.drop_pending_updates, false);
  assert.deepEqual(webhookCall.payload.allowed_updates, ['message', 'callback_query']);
  assert.equal(calls.find((call) => call.method === 'setChatMenuButton').payload.menu_button.web_app.url, DEFAULT_GAME_URL);
  assert.equal(JSON.stringify(body).includes(BOT_TOKEN), false, 'setup response never contains the Telegram token');
}

{
  const { handler, calls } = makeHandler({ username: 'SomeOtherBot' });
  const response = await handler(new Request('https://edge.example/functions/v1/gtr-bot?action=setup', {
    method: 'POST',
    headers: { 'x-roxtown-setup-secret': WEBHOOK_SECRET, 'content-type': 'application/json' },
    body: '{}',
  }));
  assert.equal(response.status, 409, 'setup refuses a changed or unexpected Telegram identity');
  assert.equal(calls.some((call) => call.method === 'setWebhook'), false);
}

{
  const { handler, calls } = makeHandler();
  const response = await handler(new Request('https://edge.example/functions/v1/gtr-bot?action=hook', {
    method: 'POST',
    headers: { 'x-telegram-bot-api-secret-token': WEBHOOK_SECRET, 'content-type': 'application/json' },
    body: JSON.stringify({
      update_id: 1,
      message: {
        text: '/start',
        chat: { id: 123, type: 'private' },
        from: { id: 123, language_code: 'en' },
      },
    }),
  }));
  assert.equal(response.status, 200);
  const sent = calls.find((call) => call.method === 'sendMessage');
  assert.ok(sent, 'authorized /start sends the in-chat welcome');
  assert.match(sent.payload.text, /Welcome to RoxTown/);
  assert.equal(sent.payload.reply_markup.inline_keyboard[0][0].web_app.url, DEFAULT_GAME_URL);
  assert.equal(sent.payload.reply_markup.inline_keyboard.flat().some((button) => button.callback_data === 'info:controls'), true);
}

{
  const { handler, calls } = makeHandler();
  const response = await handler(new Request('https://edge.example/functions/v1/gtr-bot?action=hook', {
    method: 'POST',
    headers: { 'x-telegram-bot-api-secret-token': WEBHOOK_SECRET, 'content-type': 'application/json' },
    body: JSON.stringify({
      update_id: 2,
      callback_query: {
        id: 'cb-1',
        data: 'info:controls',
        from: { id: 456, language_code: 'ru' },
        message: { message_id: 8, chat: { id: 456, type: 'private' } },
      },
    }),
  }));
  assert.equal(response.status, 200);
  const edited = calls.find((call) => call.method === 'editMessageText');
  assert.ok(edited, 'inline info button edits the bot message in the chat');
  assert.match(edited.payload.text, /Клавиатура/);
  assert.equal(edited.payload.reply_markup.inline_keyboard[0][0].web_app.url, DEFAULT_GAME_URL);
}

{
  const { handler } = makeHandler({ editDescription: 'Bad Request: message is not modified' });
  const response = await handler(new Request('https://edge.example/functions/v1/gtr-bot?action=hook', {
    method: 'POST',
    headers: { 'x-telegram-bot-api-secret-token': WEBHOOK_SECRET, 'content-type': 'application/json' },
    body: JSON.stringify({
      callback_query: {
        id: 'cb-unchanged',
        data: 'info:controls',
        from: { id: 456, language_code: 'en' },
        message: { message_id: 8, chat: { id: 456, type: 'private' } },
      },
    }),
  }));
  assert.equal(response.status, 200, 'duplicate info taps are acknowledged instead of retried');
}

{
  const { handler, calls } = makeHandler();
  const response = await handler(new Request('https://edge.example/functions/v1/gtr-bot?action=hook', {
    method: 'POST',
    headers: { 'x-telegram-bot-api-secret-token': WEBHOOK_SECRET, 'content-type': 'application/json' },
    body: JSON.stringify({ message: { text: '/start', chat: { id: -100, type: 'group' } } }),
  }));
  assert.equal(response.status, 200);
  assert.equal(calls.length, 0, 'group chats cannot invoke private Mini App buttons');
}

console.log('RoxTown Supabase Telegram webhook tests passed (authenticated setup, non-destructive webhook, identity guard, Mini App, and in-chat info).');
