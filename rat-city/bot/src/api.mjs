/* ============================================================
   GTR — Telegram Bot API (bot/src/api.mjs)
   ------------------------------------------------------------
   Тонкий клиент Bot API на fetch: без внешних библиотек.
   Токен передаётся сюда из config; ответы нормализуются так,
   чтобы тестам было удобно подменять fetch.
   ============================================================ */

export function createApi(token, options = {}) {
  const base = options.base || 'https://api.telegram.org';
  const fetchImpl = options.fetchImpl || fetch;
  let counter = 0;

  async function call(method, payload = {}) {
    const url = `${base}/bot${token}/${method}`;
    let response;
    try {
      response = await fetchImpl(url, {
        method: 'POST',
        headers: { 'content-type': 'application/json' },
        body: JSON.stringify(payload),
      });
    } catch (err) {
      return { ok: false, error: 'network', message: String(err && err.message || err) };
    }
    let data = null;
    try { data = await response.json(); } catch { /* не JSON */ }
    counter += 1;
    if (!data || data.ok !== true) {
      return {
        ok: false,
        error: data && data.error_code ? String(data.error_code) : 'http-' + (response.status || 0),
        message: data && data.description ? data.description : 'Bot API error',
        status: response.status,
      };
    }
    return { ok: true, result: data.result, calls: counter };
  }

  return {
    call,
    getMe: () => call('getMe'),
    sendMessage: (chatId, text, keyboard) => call('sendMessage', {
      chat_id: chatId,
      text,
      parse_mode: 'HTML',
      disable_web_page_preview: true,
      ...(keyboard ? { reply_markup: keyboard } : {}),
    }),
    answerCallbackQuery: (id, text, showAlert) => call('answerCallbackQuery', { callback_query_id: id, text, show_alert: Boolean(showAlert) }),
    editMessageText: (chatId, messageId, text, keyboard) => call('editMessageText', {
      chat_id: chatId,
      message_id: messageId,
      text,
      parse_mode: 'HTML',
      disable_web_page_preview: true,
      ...(keyboard ? { reply_markup: keyboard } : {}),
    }),
    setMyCommands: (commands) => call('setMyCommands', { commands }),
    deleteMessage: (chatId, messageId) => call('deleteMessage', { chat_id: chatId, message_id: messageId }),
    getUpdates: (offset, timeout) => call('getUpdates', { offset, timeout, allowed_updates: ['message', 'callback_query'] }),
    // Кнопка «Меню» в чате открывает игру как Mini App. Без HTTPS-URL
    // Telegram её не примет, поэтому вызываем только когда адрес реальный.
    setChatMenuButton: (url) => call('setChatMenuButton', {
      menu_button: { type: 'web_app', text: 'Играть в GTR', web_app: { url } },
    }),
    getChatMenuButton: () => call('getChatMenuButton'),
  };
}

/** Инлайн-клавиатуры бота. */
export function keyboards(gameUrl) {
  const openGame = gameUrl
    ? { text: '🎮 Открыть город', web_app: { url: gameUrl } }
    : { text: '🎮 Открыть город', callback_data: 'game:offline' };
  return {
    main: {
      inline_keyboard: [
        [openGame],
        [
          { text: '⏳ Выбор дня', callback_data: 'choice:open' },
          { text: '🐀 Профиль', callback_data: 'profile:show' },
        ],
        [
          { text: '🏆 Лидеры', callback_data: 'board:show' },
          { text: '❓ Как играть', callback_data: 'help:show' },
        ],
      ],
    },
    choice: {
      inline_keyboard: [
        [{ text: 'Действовать', callback_data: 'choice:act' }],
        [{ text: 'Не лезть', callback_data: 'choice:ignore' }],
      ],
    },
  };
}
