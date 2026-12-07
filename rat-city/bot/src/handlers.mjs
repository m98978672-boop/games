/* ============================================================
   RAT CITY — обработчики команд и кнопок (bot/src/handlers.mjs)
   ------------------------------------------------------------
   Вся Telegram-логика собрана здесь и не зависит от сети:
   обработчики возвращают список «действий», которые исполняет
   bot.mjs (sendMessage / answerCallbackQuery / setMyCommands).
   Так фундамент можно тестировать без токена.
   ============================================================ */
import * as T from './texts.mjs';
import {
  createProfile, dailyChoice, deserializeChoice, serializeChoice,
  applyChoice, claimDaily, formatProfile, leaderboardRows,
  escapeHtml, fillTemplate, choiceButtons,
} from './game-logic.mjs';

export const COMMANDS = [
  { command: 'start', description: 'Войти в город' },
  { command: 'play', description: 'Открыть игру' },
  { command: 'choice', description: 'Выбор дня за секунду' },
  { command: 'daily', description: 'Ежедневная награда' },
  { command: 'profile', description: 'Мой профиль крысы' },
  { command: 'top', description: 'Лидеры города' },
  { command: 'help', description: 'Как играть' },
];

export function createHandlers({ store, keyboards, gameUrl, now = () => Date.now() }) {
  function getProfile(user) {
    let profile = store.get(user.id);
    if (!profile) {
      profile = createProfile({ id: user.id, name: user.username || user.first_name || 'Крыс' });
      store.save(profile);
    }
    return profile;
  }

  function menuAction(text) {
    return { type: 'send', text, keyboard: keyboards.main };
  }

  // ------------------------------------------------------------ /start
  function onStart(message) {
    const user = message.from || {};
    const profile = getProfile(user);
    if (String(profile.name) === 'Крыс' && (user.username || user.first_name)) {
      profile.name = String(user.username || user.first_name).slice(0, 24);
      store.save(profile);
    }
    return [menuAction(T.WELCOME)];
  }

  function onPlay() {
    return [menuAction(`🎮 <b>${T.GAME_NAME}</b>\n\nГород открывается в Mini App. Если кнопка не открылась из-за настроек клиента — используй ссылку:\n${escapeHtml(gameUrl || 'GAME_URL не настроен в .env')}`)];
  }

  function onHelp() {
    return [menuAction(T.HOWTO)];
  }

  // ------------------------------------------------------------ /profile
  function onProfile(message) {
    const profile = getProfile(message.from || {});
    const data = formatProfile(profile);
    return [menuAction(fillTemplate(T.PROFILE, data))];
  }

  // ------------------------------------------------------------ /daily
  function onDaily(message) {
    const profile = getProfile(message.from || {});
    const res = claimDaily(profile, now());
    if (!res.ok) {
      const hours = Math.ceil(res.nextInMs / 3600000);
      return [menuAction(`⏳ Ежедневная награда уже получена. Возвращайся через ~${hours} ч.`)];
    }
    store.save(res.profile);
    return [menuAction(`💵 <b>+${res.amount} ₽</b> — ежедневная награда!\nТеперь в кармане ${res.profile.cash} ₽.`)];
  }

  // ------------------------------------------------------------ /top
  function onTop() {
    const rows = leaderboardRows(store.top(10));
    return [menuAction(fillTemplate(T.LEADERBOARD, { rows: rows.length ? rows.join('\n') : 'Пока пусто — стань первым!' }))];
  }

  // ------------------------------------------------------------ /choice
  function onChoice(message) {
    const profile = getProfile(message.from || {});
    const state = dailyChoice(profile, now());
    profile.activeChoice = serializeChoice(state);
    store.save(profile);
    const text = fillTemplate(T.CHOICE_PROMPT, {
      tag: T.CHOICE_TAGS[state.choice.kind] || T.CHOICE_TAGS.quick,
      text: escapeHtml(state.choice.text),
      district: escapeHtml(state.choice.districtName),
      topic: escapeHtml(state.choice.topic),
    });
    const seconds = (state.ttlMs / 1000).toFixed(1);
    return [{
      type: 'send',
      text: text + `\n\n⏱ На «${escapeHtml(state.choice.action.label)}» — <b>${seconds} с</b>. Потом вариант исчезнет.`,
      keyboard: choiceButtons(state.id),
    }];
  }

  // ------------------------------------------------------------ кнопки выбора
  function onCallback(cb) {
    const user = cb.from || {};
    const data = String(cb.data || '');
    const parts = data.split(':');
    const action = parts[0];

    if (action === 'profile') return [{ type: 'answer', id: cb.id }].concat(onProfile({ from: user }));
    if (action === 'board') return [{ type: 'answer', id: cb.id }].concat(onTop());
    if (action === 'help') return [{ type: 'answer', id: cb.id }].concat(onHelp());
    if (action === 'choice' && parts[1] === 'open') {
      return [{ type: 'answer', id: cb.id, text: 'Готовься: вариант живёт секунду!' }].concat(onChoice({ from: user }));
    }

    if (action === 'game' && parts[1] === 'offline') {
      return [{ type: 'answer', id: cb.id, text: 'Mini App ещё не настроен: добавь GAME_URL в .env', show_alert: true }];
    }

    if (action === 'choice' && (parts[1] === 'act' || parts[1] === 'ignore')) {
      const pickId = parts[1];
      const profile = getProfile(user);
      const state = deserializeChoice(profile.activeChoice);
      if (!state) {
        return [
          { type: 'answer', id: cb.id, text: 'Выбор уже закрыт', show_alert: false },
          menuAction(T.NO_ACTIVE_CHOICE),
        ];
      }
      const expired = state.expired(now());
      if (pickId === 'act' && expired) {
        // Вариант исчез — «не лезть» остаётся, профиль ждёт его нажатия.
        profile.activeChoice = serializeChoice(state);
        store.save(profile);
        return [
          { type: 'answer', id: cb.id, text: 'Вариант исчез', show_alert: false },
          { type: 'edit', text: T.CHOICE_EXPIRED, keyboard: choiceButtons(state.id) },
        ];
      }
      const { profile: next, result } = applyChoice(profile, state, pickId, now());
      next.activeChoice = null;
      store.save(next);
      const icon = result.correct ? '✅' : (result.expired ? '⌛' : '❌');
      const title = result.correct ? 'Верно!' : (result.expired ? 'Опоздал' : 'Ошибка');
      const lines = (result.lines || []).map((l) => escapeHtml(l)).join('\n');
      const text = fillTemplate(T.CHOICE_RESULT, {
        icon, title, lines,
        cash: next.cash, respect: next.respect, heat: Math.round(next.heat),
      });
      return [
        { type: 'answer', id: cb.id, text: result.correct ? '✅ Верно!' : '❌' },
        { type: 'edit', text, keyboard: keyboards.main },
      ];
    }

    return [{ type: 'answer', id: cb.id, text: 'Кнопка устарела — начни с /start' }];
  }

  function onMessage(message) {
    if (!message || !message.text) return [];
    const text = message.text.trim();
    const command = text.split(/\s+/)[0].split('@')[0].toLowerCase();
    if (command === '/start' || command === '/menu') return onStart(message);
    if (command === '/play' || command === '/game') return onPlay(message);
    if (command === '/help') return onHelp();
    if (command === '/profile' || command === '/me') return onProfile(message);
    if (command === '/daily') return onDaily(message);
    if (command === '/top') return onTop(message);
    if (command === '/choice') return onChoice(message);
    // любой текст — вежливая подсказка
    return [menuAction('🐀 Я понимаю команды и кнопки. Жми <b>«Открыть город»</b> или <b>«Выбор дня»</b>, либо /help.')];
  }

  return {
    getProfile,
    onStart,
    onPlay,
    onHelp,
    onProfile,
    onDaily,
    onTop,
    onChoice,
    onCallback,
    onMessage,
    setup: () => [{ type: 'commands', commands: COMMANDS }],
  };
}
