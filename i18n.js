(() => {
  const messages = {
    ru: {
      home_aria: 'MiniForge — главная', brand_subtitle: 'TELEGRAM · GITHUB · ИГРЫ', page_description: 'MiniForge — браузерные игры, друзья, история запусков и проекты сообщества.', search_aria: 'Поиск игр', search_placeholder: 'Поиск игр...', notifications: 'Уведомления',
      profile_settings: 'Профиль игрока и настройки', notifications_title: 'Уведомления', close: 'Закрыть',
      notifications_empty: 'Новых уведомлений нет', notifications_hint: 'Здесь появятся обновления и приглашения.',
      portal_actions: 'Действия портала', play_together: 'Играй вместе', welcome_subtitle: 'Находи друзей и возвращайся в недавние игры',
      settings: 'Настройки', create_project: 'Создать проект', notifications_none: 'Новых нет', friends_title: 'Друзья и игроки',
      presence_connecting: 'Подключаем список игроков сообщества…', online: 'онлайн', chat: 'Общение',
      friends_note: 'Статус игроков обновляется через сообщество RatMes. Добавленные друзья сохраняются в этом браузере.',
      games_title: 'Игры', games_hint: 'Нажми на игру, чтобы открыть описание и авторов', scroll_left_games: 'Прокрутить игры влево',
      scroll_right_games: 'Прокрутить игры вправо', games_not_found: 'Игры не найдены', games_not_found_hint: 'Проверь запрос или очисти поиск.',
      clear_search: 'Очистить поиск', history_title: 'История игр', history_subtitle: 'Недавно запускал', scroll_left_history: 'Прокрутить историю влево',
      scroll_right_history: 'Прокрутить историю вправо', history_empty: 'Здесь появятся недавние игры',
      history_empty_hint: 'Запусти игру — MiniForge сохранит её в истории этого браузера.', clear_history: 'Очистить историю',
      footer_tagline: 'Играй · Создавай · Делись', github_source: 'Исходный код на GitHub ↗', game_label: 'ИГРА', author: 'Автор',
      source: 'Исходники', developer: 'Разработчик', player_rating: 'Оценка игроков', rating_no_votes: 'Пока нет оценок', rating_votes_count: '{count} голосов', rating_like: 'Нравится', rating_dislike: 'Не нравится', rating_vote_saved: 'Голос учтён', rating_failed: 'Оценка временно недоступна. Попробуй позже.', open_github: 'Открыть GitHub ↗', launch_note: 'Игра откроется в новой вкладке. Чтобы вернуться сюда, закрой вкладку игры.',
      play: '▶ Играть', personalization: 'ПЕРСОНАЛИЗАЦИЯ', settings_intro: 'Параметры сохраняются в этом браузере.', player_name: 'Имя игрока',
      player_name_hint: 'Будет видно другим участникам RatMes', show_online: 'Показывать меня онлайн',
      show_online_hint: 'Разрешить показывать имя и статус в общем списке', language: 'Язык интерфейса', language_hint: 'Выбери язык меню',
      theme: 'Тема оформления', theme_hint: 'Выбери цветовую палитру', theme_light: 'Светлая', theme_dark: 'Тёмная',
      theme_forest: 'Лес', theme_ocean: 'Океан', notifications_setting: 'Панель уведомлений',
      notifications_setting_hint: 'Показывать состояние новых событий', settings_note: 'Настройки аккаунта появятся после подключения профилей и сервера.',
      community: 'Сообщество MiniForge — RatMes', back: 'Назад', open_separately: 'Открыть отдельно ↗',
      presence_failed: 'Не удалось подключиться к списку сообщества.', presence_community: 'Участники сообщества RatMes',
      presence_none: 'Сейчас другие игроки не в сети', empty_presence_title: 'Пока никого нет онлайн',
      empty_presence_failed: 'Список игроков временно недоступен', empty_presence_hint: 'Как только игроки сообщества войдут в MiniForge или RatMes, они появятся здесь.',
      empty_presence_retry: 'Проверь подключение и обнови страницу.', invite_friend: 'Пригласить друга', invite_hint: 'Поделиться MiniForge',
      add_friend: 'Добавить', write_friend: 'Написать', remove_friend: 'Удалить из друзей', status_online: 'В сети', status_offline: 'Не в сети',
      author_prefix: 'Автор: {name}', author_unknown: 'Автор не указан', category_multiplayer: 'МУЛЬТИПЛЕЕР',
      category_truck: 'СИМУЛЯТОР', category_racing: 'ГОНКИ', category_adventure: 'ПРИКЛЮЧЕНИЕ',
      category_arcade: 'АРКАДА', category_sandbox: 'ПЕСОЧНИЦА', category_game: 'БРАУЗЕРНАЯ ИГРА',
      description_missing: 'Описание пока не добавлено.', author_not_listed: 'Не указан в каталоге',
      launch_unavailable: 'Ссылка на эту игру пока не настроена.', popup_blocked: 'Браузер заблокировал новую вкладку. Разреши всплывающие окна для MiniForge.',
      launch_success: 'Открыл игру «{game}» в новой вкладке. История обновлена; закрой вкладку игры, чтобы вернуться.',
      game_returned: 'Ты вышел из игры «{game}». Запись в истории сохранена.', history_cleared: 'История игр очищена.',
      recently: 'Недавно', source_code: 'Исходный код', details_game: 'Подробнее об игре {title}', cover_title: 'Обложка {title}', favorite_add: 'Добавить в избранное', favorite_remove: 'Убрать из избранного', play_game: 'Играть: {title}', continue_game: 'Продолжить {title}', player_default: 'Игрок',
    },
    en: {
      home_aria: 'MiniForge — home', brand_subtitle: 'TELEGRAM · GITHUB · GAMES', page_description: 'MiniForge — browser games, friends, play history, and community projects.', search_aria: 'Search games', search_placeholder: 'Search games...', notifications: 'Notifications',
      profile_settings: 'Player profile and settings', notifications_title: 'Notifications', close: 'Close',
      notifications_empty: 'No new notifications', notifications_hint: 'Updates and invitations will appear here.',
      portal_actions: 'Portal actions', play_together: 'Play together', welcome_subtitle: 'Find friends and jump back into recent games',
      settings: 'Settings', create_project: 'Create project', notifications_none: 'None new', friends_title: 'Friends & players',
      presence_connecting: 'Connecting to the community…', online: 'online', chat: 'Chat',
      friends_note: 'Player status is shared through the RatMes community. Your friend list is saved in this browser.',
      games_title: 'Games', games_hint: 'Select a game to see its description and creators', scroll_left_games: 'Scroll games left',
      scroll_right_games: 'Scroll games right', games_not_found: 'No games found', games_not_found_hint: 'Check your search or clear it.',
      clear_search: 'Clear search', history_title: 'Recently played', history_subtitle: 'Your latest launches', scroll_left_history: 'Scroll history left',
      scroll_right_history: 'Scroll history right', history_empty: 'Your recent games will show up here',
      history_empty_hint: 'Launch a game and MiniForge will save it to this browser.', clear_history: 'Clear history',
      footer_tagline: 'Play · Create · Share', github_source: 'Source on GitHub ↗', game_label: 'GAME', author: 'Creator',
      source: 'Source', developer: 'Developer', player_rating: 'Player rating', rating_no_votes: 'No ratings yet', rating_votes_count: '{count} votes', rating_like: 'Like', rating_dislike: 'Dislike', rating_vote_saved: 'Vote saved', rating_failed: 'Ratings are temporarily unavailable. Try again later.', open_github: 'Open GitHub ↗', launch_note: 'The game opens in a new tab. Close that tab to return here.',
      play: '▶ Play', personalization: 'PERSONALIZATION', settings_intro: 'Your preferences are saved in this browser.', player_name: 'Player name',
      player_name_hint: 'Other RatMes members can see this name', show_online: 'Show me online',
      show_online_hint: 'Allow your name and status to appear in the player list', language: 'Interface language', language_hint: 'Choose the menu language',
      theme: 'Appearance', theme_hint: 'Choose a color palette', theme_light: 'Light', theme_dark: 'Dark',
      theme_forest: 'Forest', theme_ocean: 'Ocean', notifications_setting: 'Notification banner',
      notifications_setting_hint: 'Show the new-event status banner', settings_note: 'Account settings will be available when profiles and a server are connected.',
      community: 'MiniForge community — RatMes', back: 'Back', open_separately: 'Open separately ↗',
      presence_failed: 'Could not connect to the community player list.', presence_community: 'RatMes community members',
      presence_none: 'No other players are online right now', empty_presence_title: 'No one is online yet',
      empty_presence_failed: 'The player list is temporarily unavailable', empty_presence_hint: 'Community members will appear here when they sign in to MiniForge or RatMes.',
      empty_presence_retry: 'Check your connection and refresh the page.', invite_friend: 'Invite a friend', invite_hint: 'Share MiniForge',
      add_friend: 'Add', write_friend: 'Message', remove_friend: 'Remove friend', status_online: 'Online', status_offline: 'Offline',
      author_prefix: 'By {name}', author_unknown: 'Creator not listed', category_multiplayer: 'MULTIPLAYER',
      category_truck: 'SIMULATOR', category_racing: 'RACING', category_adventure: 'ADVENTURE',
      category_arcade: 'ARCADE', category_sandbox: 'SANDBOX', category_game: 'BROWSER GAME',
      description_missing: 'No description yet.', author_not_listed: 'Not listed in the catalog',
      launch_unavailable: 'This game does not have a launch link yet.', popup_blocked: 'The browser blocked the new tab. Allow pop-ups for MiniForge.',
      launch_success: 'Opened “{game}” in a new tab. History updated; close the game tab to return.',
      game_returned: 'You left “{game}”. Your play history is saved.', history_cleared: 'Play history cleared.',
      recently: 'Recently', source_code: 'Source code', details_game: 'Details for {title}', cover_title: 'Cover art: {title}', favorite_add: 'Add to favorites', favorite_remove: 'Remove from favorites', play_game: 'Play: {title}', continue_game: 'Continue {title}', player_default: 'Player',
    },
  };

  let current = (() => {
    try { return localStorage.getItem('miniforge:language') || 'ru'; } catch { return 'ru'; }
  })();
  if (!messages[current]) current = 'ru';

  function t(key, values = {}) {
    let text = messages[current][key] ?? messages.ru[key] ?? key;
    for (const [name, value] of Object.entries(values)) text = text.replaceAll(`{${name}}`, String(value));
    return text;
  }
  function apply() {
    document.documentElement.lang = current;
    document.title = current === 'en' ? 'MiniForge — games & friends' : 'MiniForge — игры и друзья';
    const description = document.querySelector('meta[name="description"]');
    if (description) description.content = t('page_description');
    document.querySelectorAll('[data-i18n]').forEach(el => { el.textContent = t(el.dataset.i18n); });
    document.querySelectorAll('[data-i18n-placeholder]').forEach(el => { el.placeholder = t(el.dataset.i18nPlaceholder); });
    document.querySelectorAll('[data-i18n-aria]').forEach(el => { el.setAttribute('aria-label', t(el.dataset.i18nAria)); });
    document.querySelectorAll('[data-i18n-title]').forEach(el => { el.title = t(el.dataset.i18nTitle); });
    const select = document.querySelector('#languageSelect');
    if (select) select.value = current;
  }
  function setLanguage(value) {
    current = messages[value] ? value : 'ru';
    try { localStorage.setItem('miniforge:language', current); } catch {}
    apply();
    window.dispatchEvent(new CustomEvent('miniforge:localechange', { detail: { language: current } }));
  }

  window.MiniForgeLocale = { t, apply, setLanguage, getLanguage: () => current };
  document.addEventListener('DOMContentLoaded', apply, { once: true });
  document.querySelector('#languageSelect')?.addEventListener('change', event => setLanguage(event.target.value));
  apply();
})();
