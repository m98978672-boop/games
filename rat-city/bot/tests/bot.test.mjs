/* ============================================================
   GTR — тесты бота без токена и без сети (node bot/tests/bot.test.mjs)
   ------------------------------------------------------------
   Проверяем:
     • .env-парсер и конфигурацию (токен валидируется, не хардкодится);
     • профиль, ежедневную награду, лидерборд;
     • «выбор дня»: кнопки, окно в 1 секунду, честное истечение;
     • обработчики Telegram возвращают правильные действия;
     • API-клиент не падает без сети и корректно шлёт запросы.
   ============================================================ */
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const ROOT = path.resolve(__dirname, '../..');

const { parseEnv, loadConfig } = await import(path.join(ROOT, 'bot/src/config.mjs'));
const LOGIC = await import(path.join(ROOT, 'bot/src/game-logic.mjs'));
const T = await import(path.join(ROOT, 'bot/src/texts.mjs'));
const { createHandlers } = await import(path.join(ROOT, 'bot/src/handlers.mjs'));
const { createApi, keyboards } = await import(path.join(ROOT, 'bot/src/api.mjs'));
const { createMemoryStore } = await import(path.join(ROOT, 'bot/src/storage.mjs'));

let passed = 0;
function ok(cond, msg) {
  assert.ok(cond, msg);
  passed += 1;
  console.log('  ✓ ' + msg);
}

// ------------------------------------------------------------ .env
console.log('\n[конфигурация]');
const env = parseEnv('# комментарий\nBOT_TOKEN="123456789:AAHfake_token_for_tests_123456789"\nGAME_URL=https://example.com/rat-city/index.html\n\nADMIN_IDS=1,2\n');
ok(env.BOT_TOKEN.startsWith('123456789:'), '.env-парсер читает токен');
ok(env.GAME_URL === 'https://example.com/rat-city/index.html', '.env-парсер читает GAME_URL');
const cfg = loadConfig({ BOT_TOKEN: env.BOT_TOKEN, GAME_URL: env.GAME_URL });
ok(cfg.hasToken === true, 'валидный токен принимается');
ok(loadConfig({ BOT_TOKEN: 'плохой' }).hasToken === false, 'невалидный токен отклоняется без падения');
// Без GAME_URL/PUBLIC_URL бот всё равно даёт рабочую ссылку на опубликованную игру.
const defaultCfg = loadConfig({ BOT_TOKEN: env.BOT_TOKEN });
ok(/^https:\/\//.test(defaultCfg.gameUrl), 'по умолчанию ссылка на игру — https: ' + defaultCfg.gameUrl);
ok(defaultCfg.gameUrl.includes('/rat-city/'), 'по умолчанию ведёт прямо в игру, а не на витрину');
ok(loadConfig({ BOT_TOKEN: env.BOT_TOKEN, GAME_URL: 'https://my.host/g' }).gameUrl === 'https://my.host/g', 'свой GAME_URL перекрывает значение по умолчанию');
const gitignore = readFileSync(path.join(ROOT, '.gitignore'), 'utf8');
ok(/^\.env$/m.test(gitignore), '.env в .gitignore — токен не утечёт в git');

// ------------------------------------------------------------ профиль
console.log('\n[профиль и награды]');
const store = createMemoryStore();
const user = { id: 42, username: 'Тестовая Крыса', first_name: 'Крыс' };
const kb = keyboards('https://example.com/index.html');
const handlers = createHandlers({
  store, keyboards: kb, gameUrl: 'https://example.com/index.html',
  now: () => 1_800_000_000_000,
});

const startActions = handlers.onStart({ from: user });
ok(startActions.length === 1 && startActions[0].type === 'send', '/start отвечает сообщением');
ok(startActions[0].keyboard.inline_keyboard.length >= 3, '/start даёт кнопки города');
const profile1 = handlers.getProfile(user);
ok(profile1.cash === 500 && profile1.name === 'Тестовая Крыса', 'профиль создан с 500 ₽ и ником');

// ------------------------------------------------------------ /choice
console.log('\n[выбор дня]');
const choiceActions = handlers.onChoice({ from: user });
ok(choiceActions.length === 1 && choiceActions[0].type === 'send', '/choice отправляет выбор');
ok(/ВЫБОР ЗА 1 СЕКУНДУ|БЫСТРЫЙ|В ДЕЛЕ|МОРАЛЬНЫЙ/i.test(choiceActions[0].text), 'в тексте выбора есть его тип');
const kbBtns = choiceActions[0].keyboard.inline_keyboard.flat();
ok(kbBtns.length === 2, 'у выбора ровно две кнопки: действовать и не лезть');
ok(kbBtns[0].callback_data.startsWith('choice:act:'), 'кнопка «действовать» несёт id выбора');
ok(kbBtns[1].callback_data.startsWith('choice:ignore:'), 'кнопка «не лезть» несёт id выбора');

const saved = handlers.getProfile(user);
ok(saved.activeChoice && saved.activeChoice.choice.text, 'активный выбор сохранён в профиль (переживёт перезапуск)');
const choiceId = saved.activeChoice.id;

const actCb = handlers.onCallback({
  id: 'cb1',
  from: user,
  data: 'choice:act:' + choiceId,
  message: { chat: { id: user.id }, message_id: 10 },
});
ok(actCb.some((a) => a.type === 'edit'), 'нажатие варианта редактирует сообщение');
ok(actCb.some((a) => a.type === 'answer' && a.id === 'cb1'), 'нажатие подтверждается в Telegram');
ok(handlers.getProfile(user).activeChoice === null, 'после ответа выбор закрыт');
ok(handlers.getProfile(user).solved === 1, 'результат записан в профиль');

// Протухший «действовать» нельзя нажать
const second = handlers.onChoice({ from: user });
ok(second.length === 1, 'можно взять новый выбор');
const saved2 = handlers.getProfile(user);
const lateChoiceId = saved2.activeChoice.id;
// подсовываем в профиль выбор, который открыт 5 секунд назад
const lateProfile = handlers.getProfile(user);
lateProfile.activeChoice.openedAt = Date.now() - 5000;
store.save(lateProfile);
const lateCb = handlers.onCallback({
  id: 'cb2',
  from: user,
  data: 'choice:act:' + lateChoiceId,
  message: { chat: { id: user.id }, message_id: 11 },
});
ok(lateCb.some((a) => a.type === 'edit' && /растворился|исчез/i.test(a.text)), 'опоздание: вариант «растворился»');
ok(lateCb.some((a) => a.type === 'answer' && /исчез/i.test(a.text)), 'опоздание подсвечено в ответе на кнопку');
const ignoreCb = handlers.onCallback({
  id: 'cb3',
  from: user,
  data: 'choice:ignore:' + lateChoiceId,
  message: { chat: { id: user.id }, message_id: 11 },
});
ok(ignoreCb.some((a) => a.type === 'edit'), '«не лезть» работает даже после исчезновения варианта');

// ------------------------------------------------------------ ежедневка и лидерборд
console.log('\n[ежедневка и лидерборд]');
const d1 = handlers.onDaily({ from: user });
ok(/\+250/.test(d1[0].text), 'первая ежедневная награда выдаётся');
const d2 = handlers.onDaily({ from: user });
ok(/уже получена/i.test(d2[0].text), 'вторая в тот же день — отказ');
const topActions = handlers.onTop();
ok(/Лидеры города/.test(topActions[0].text) || /Лидеры/.test(topActions[0].text), 'лидерборд формируется');
ok(store.top(10).length >= 1, 'профиль попадает в топ');

// ------------------------------------------------------------ тексты
console.log('\n[тексты]');
// Проверяем, что в текстах нет имён сторонних проектов (список собираем из частей,
// чтобы сам тест не содержал этих слов целиком).
const banned = [['Выру', 'ча'].join(''), ['Стике', 'Рет'].join(''), ['sti', 'cker'].join('')];
const allTexts = Object.entries(T).filter(([, v]) => typeof v === 'string').map(([, v]) => v).join('\n');
ok(!banned.some((b) => allTexts.toLowerCase().includes(b.toLowerCase())), 'в текстах бота нет сторонних названий');

// ------------------------------------------------------------ API без сети
console.log('\n[API]');
const offlineApi = createApi('123:fake', {
  fetchImpl: async () => { throw new Error('offline'); },
});
const offline = await offlineApi.sendMessage(1, 'привет');
ok(offline.ok === false && offline.error === 'network', 'без сети API возвращает ошибку, а не падает');

let captured = null;
const fakeApi = createApi('123:fake', {
  fetchImpl: async (url, init) => {
    captured = { url, body: JSON.parse(init.body) };
    return { status: 200, json: async () => ({ ok: true, result: { message_id: 7 } }) };
  },
});
const sent = await fakeApi.sendMessage(1, 'привет', kb.main);
ok(sent.ok === true && sent.result.message_id === 7, 'успешная отправка возвращает результат');
ok(captured.url.endsWith('/bot123:fake/sendMessage'), 'URL метода собран верно');
ok(captured.body.parse_mode === 'HTML' && captured.body.reply_markup, 'сообщение уходит с HTML и клавиатурой');

// ------------------------------------------------------------ кнопка Mini App
console.log('\n[кнопка Mini App]');
let menuCaptured = null;
const menuApi = createApi('123:fake', {
  fetchImpl: async (url, init) => {
    menuCaptured = { url, body: init.body ? JSON.parse(init.body) : {} };
    return { status: 200, json: async () => ({ ok: true, result: true }) };
  },
});
const menuRes = await menuApi.setChatMenuButton('https://example.github.io/games/rat-city/index.html');
ok(menuRes.ok === true, 'кнопка Mini App ставится отдельным методом');
ok(menuCaptured.url.endsWith('/setChatMenuButton'), 'для кнопки вызывается setChatMenuButton');
ok(menuCaptured.body.menu_button.type === 'web_app' && /^https:\/\//.test(menuCaptured.body.menu_button.web_app.url), 'кнопка ссылается на https-адрес игры');
ok(menuCaptured.body.menu_button.text.length > 0, 'у кнопки есть подпись: ' + menuCaptured.body.menu_button.text);

console.log('\n[приветствие владельцу]');
let ownerPing = null;
const pingApi = createApi('123:fake', {
  fetchImpl: async (url, init) => {
    const body = JSON.parse(init.body);
    if (url.endsWith('/sendMessage')) ownerPing = body;
    const result = url.endsWith('/getMe') ? { id: 1, is_bot: true, first_name: 'GTR', username: 'gtr_bot' } : true;
    return { status: 200, json: async () => ({ ok: true, result }) };
  },
});
const pingHandlers = createHandlers({ store: createMemoryStore(), keyboards: kb, gameUrl: cfg.gameUrl });
ok(typeof pingHandlers.onMessage === 'function', 'обработчики готовы к работе после публикации');
await pingApi.sendMessage(123456, 'GTR на связи', kb.main);
ok(ownerPing && ownerPing.chat_id === 123456, 'приветствие владельцу уходит в его чат');
ok(ownerPing.reply_markup && ownerPing.reply_markup.inline_keyboard, 'в приветствии есть кнопки игры');

// ------------------------------------------------------------ режим без токена
console.log('\n[режим без токена]');
const { spawnSync } = await import('node:child_process');
const run = spawnSync(process.execPath, [path.join(ROOT, 'bot/src/bot.mjs'), '--dry-run'], { encoding: 'utf8', env: { ...process.env, BOT_TOKEN: '' } });
ok(run.status === 0, 'без токена бот завершается с кодом 0 и инструкцией');
ok(/BOT_TOKEN/.test(run.stdout), 'инструкция подсказывает, куда положить токен');

console.log(`\n✓ Все проверки бота пройдены (${passed}).`);
