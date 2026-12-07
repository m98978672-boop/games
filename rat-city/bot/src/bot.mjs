/* ============================================================
   GTR — точка входа бота (bot/src/bot.mjs)
   ------------------------------------------------------------
   Long polling Bot API, без библиотек. Токен пока не задан —
   бот не падает, а объясняет, куда его положить.

   Запуск с токеном:
       1) положи BOT_TOKEN=... в rat-city/.env
       2) node bot/src/bot.mjs
   Проверка без токена (демо-режим, ничего не отправляет):
       2) node bot/src/bot.mjs --dry-run
   ============================================================ */
import { loadConfig } from './config.mjs';
import { createApi, keyboards } from './api.mjs';
import { createFileStore } from './storage.mjs';
import { createHandlers, COMMANDS } from './handlers.mjs';

const OFFSET_FILE = '.bot-offset';

async function main() {
  const dryRun = process.argv.includes('--dry-run');
  const config = loadConfig();
  const store = createFileStore();
  const kb = keyboards(config.gameUrl);

  if (!config.hasToken) {
    console.log('🐀 GTR бот готов, но токена ещё нет.');
    console.log(`   Положи строку  BOT_TOKEN=123456:AA...  в файл ${config.envPath}`);
    console.log('   (файл .env в git не попадает — это проверяет .gitignore)');
    console.log('   Пока токен не добавлен, сервер комнат и игра работают без бота:');
    console.log('     node rat-city/server/src/server.mjs');
    if (!dryRun) process.exitCode = 0;
    return;
  }

  const api = createApi(config.token);
  const handlers = createHandlers({
    store,
    keyboards: kb,
    gameUrl: config.gameUrl,
  });

  const me = await api.getMe();
  if (!me.ok) {
    console.error('❌ Telegram не принял токен:', me.message);
    process.exitCode = 1;
    return;
  }
  console.log(`✅ Бот @${me.result.username} на связи (${me.result.first_name})`);
  await api.setMyCommands(COMMANDS);

  // Кнопка «Играть» слева от поля ввода. Telegram требует https-адрес,
  // поэтому при пустом GAME_URL просто пропускаем — бот работает и так.
  // «Первый запуск»: если задан ADMIN_IDS (через запятую), шлём владельцу
  // короткое подтверждение — так видно, что публикация удалась, без /start.
  if (config.adminIds.length) {
    const ping = await api.sendMessage(
      config.adminIds[0],
      `🚀 <b>GTR · Grand Theft Rat</b> на связи.\n\nГород: ${config.gameUrl}\nОткрой игру кнопкой ниже.`,
      kb.main,
    );
    if (ping.ok) console.log(`📨 Приветствие отправлено владельцу (${config.adminIds[0]})`);
    else console.log(`ℹ Владельцу не написали: ${ping.message} (нужно один раз нажать /start у бота)`);
  }

  const appUrl = config.gameUrl || config.publicUrl;
  if (/^https:\/\//i.test(appUrl)) {
    const menu = await api.setChatMenuButton(appUrl);
    if (menu.ok) console.log(`🎮 Кнопка «Играть» открывает ${appUrl}`);
    else console.log(`⚠ Кнопку Mini App не поставили: ${menu.message}`);
  } else {
    console.log('ℹ GAME_URL не задан (нужен https) — кнопка Mini App пропущена,');
    console.log('  игра всё равно открывается ссылкой из /play и кнопкой в чате.');
  }

  let offset = 0;
  let running = true;
  process.on('SIGINT', () => { running = false; console.log('\nОстанавливаюсь…'); });

  // Исполнение действий, которые вернули обработчики.
  async function runActions(actions, chatId, messageId) {
    for (const action of actions) {
      if (action.type === 'send') {
        await api.sendMessage(chatId, action.text, action.keyboard);
      } else if (action.type === 'edit') {
        await api.editMessageText(chatId, messageId, action.text, action.keyboard);
      } else if (action.type === 'answer') {
        await api.answerCallbackQuery(action.id, action.text);
      } else if (action.type === 'commands') {
        await api.setMyCommands(action.commands);
      }
    }
  }

  while (running) {
    const updates = await api.getUpdates(offset, 25);
    if (!updates.ok) {
      if (updates.status === 401 || updates.error === '401') {
        console.error('❌ Токен отозван или неверен — остановка.');
        process.exitCode = 2;
        return;
      }
      // Сеть/лимиты: короткая пауза и дальше.
      await new Promise((r) => setTimeout(r, 1500));
      continue;
    }
    for (const update of updates.result || []) {
      offset = update.update_id + 1;
      try {
        if (update.message) {
          const actions = handlers.onMessage(update.message);
          await runActions(actions, update.message.chat.id, update.message.message_id);
        } else if (update.callback_query) {
          const cb = update.callback_query;
          const actions = handlers.onCallback(cb);
          const msg = cb.message;
          await runActions(actions, msg ? msg.chat.id : cb.from.id, msg ? msg.message_id : null);
        }
      } catch (err) {
        console.error('[update]', err && err.message ? err.message : err);
      }
    }
  }
  void OFFSET_FILE;
}

main().catch((err) => {
  console.error('❌ Бот упал:', err && err.stack || err);
  process.exitCode = 1;
});
