/* ============================================================
   Антиблок — список сервисов и способов доступа.

   У каждого сервиса:
     • appSchemes — схемы для запуска установленного приложения
       (на телефоне: android / ios / any);
     • methods    — веб-способы в порядке приоритета. Страница
       проверяет их со смартфона пользователя и открывает
       первый живой.

   Чтобы добавить сервис навсегда, добавьте пункт сюда.
   Чтобы добавить сервис «для себя» — используйте «Настройки»
   на странице (сохраняется в localStorage устройства).
   ============================================================ */
'use strict';

const SERVICES = [
  {
    id: 'youtube',
    name: 'YouTube',
    icon: '▶️',
    appSchemes: { android: ['vnd.youtube://'], ios: ['youtube://'], any: [] },
    // Дополнительно подгружаются живые инстансы Invidious и Piped —
    // альтернативные клиенты YouTube. Списки проверяет CI (instances.json),
    // при его недоступности — публичный API и встроенный резерв.
    dynamicInstances: ['invidious', 'piped'],
    // Сценарий «открывается, но медленно»: это плановое замедление YouTube
    // провайдерами через ТСПУ (с июля 2024; веб-методы скорость не чинят).
    // Рендерится на карточке как <details class="slow-hint"> в app.js.
    slowHint:
      'Открывается, но видео грузится очень медленно? Дело почти наверняка не в «Антиблоке»: ' +
      'YouTube планово замедляют провайдеры через ТСПУ (с июля 2024), и «работает, но медленно» — ' +
      'именно эта картина. Веб-способы (Piped, Invidious, ретранслятор) скорость видео не чинят — ' +
      'они спасают, когда доступ заблокирован совсем. Что реально возвращает скорость:<br>' +
      '1) <a href="https://one.one.one.one" target="_blank" rel="noopener">1.1.1.1 (Cloudflare WARP)</a> — ' +
      'бесплатное приложение без своего сервера: шифрует трафик, и замедлению не видно, что это YouTube;<br>' +
      '2) свой VPN на бесплатном VPS — <a href="../vpn/">инструкция и скрипты</a>: WireGuard ' +
      '(если UDP режут — сменить порт) или Shadowsocks по TCP 443 (маскируется под обычный HTTPS);<br>' +
      '3) мобильный интернет — замедление часто навязывают только домашним провайдерам.',
    methods: [
      { id: 'yt-m',   label: 'Мобильный сайт m.youtube.com',     url: 'https://m.youtube.com' },
      { id: 'yt-www', label: 'Классический сайт www.youtube.com', url: 'https://www.youtube.com' },
      // Альтернативные клиенты (Invidious + Piped) добавляются динамически:
      // см. dynamicInstances выше и getMethods() в app.js.
    ],
  },
  {
    id: 'telegram',
    name: 'Telegram',
    icon: '✈️',
    // any — на компьютере: tg:// открывает Telegram Desktop, если он установлен.
    appSchemes: { android: ['tg://'], ios: ['tg://'], any: ['tg://'] },
    // Свои MTProto-прокси добавляются в «Настройках» и встают сюда сверху.
    // Автопрокси: список собирает CI (tools/proxies/sync-mtproto.mjs) в
    // antiblock/proxies.json каждые 3 часа; карточка подхватывает его сама.
    dynamicProxies: true,
    hint: 'Если Telegram не открывается — ничего настраивать не нужно: «Способы доступа» → тапни любой автопрокси → Telegram сам предложит подключиться. Список обновляется автоматически (источники проверяют прокси каждый час). Самый устойчивый — «WEB-proxy»: трафик выглядит как обычный HTTPS-сайт (нужен свежий Telegram: Desktop 7.1+, Android 12.10.4+, iOS 13.0+). Прокси публичные: переписку шифрует Telegram, но владелец прокси видит факт подключения.',
    methods: [
      { id: 'tg-k', label: 'Telegram Web (версия K)', url: 'https://web.telegram.org/k/' },
      { id: 'tg-a', label: 'Telegram Web (версия A)', url: 'https://web.telegram.org/a/' },
    ],
  },
  {
    id: 'instagram',
    name: 'Instagram',
    icon: '📸',
    // Заблокирован в РФ с октября 2024. Полного доступа без входа не даёт
    // ни один сторонний сервис; веб-вьюеры показывают только открытые
    // профили/сторис и сами периодически ломаются — поэтому честная
    // пометка в подсказке, а мёртвые вьюеры отсеиваются пробами.
    hint: 'Просмотр открытых профилей и сторис — через сторонние веб-вьюеры (могут исчезать в любой момент). Вход, лайки и закрытые профили недоступны нигде и никогда — так устроен Instagram. Если все вьюеры заблокированы — без VPN на устройстве не обойтись.',
    methods: [
      { id: 'ig-com', label: 'instagram.com (официальный сайт)', url: 'https://www.instagram.com/' },
      { id: 'ig-imginn', label: 'Imginn — просмотр профилей и сторис', url: 'https://imginn.com/' },
      // Picuki закрылся (домен уводит на чужой TikTok-сайт) — удалён 05.12.2026.
      // Dumpor переехал на dumpor.io.
      { id: 'ig-dumpor', label: 'Dumpor — профили и сторис', url: 'https://dumpor.io/' },
    ],
  },
  {
    id: 'tiktok',
    name: 'TikTok',
    icon: '🎵',
    // Заблокирован в РФ с августа 2024. Вьюеры/загрузчики показывают только
    // открытые видео; вход и лайки через них невозможны — пароль вводят
    // только на официальном сайте.
    hint: 'TikTok заблокирован в РФ с августа 2024. Вьюер и загрузчик смотрят только ОТКРЫТЫЕ видео: вход, лайки и подписки через них недоступны, и пароль нигде, кроме официального сайта, вводить нельзя. Полный TikTok (лента, лайки, свои видео) — только через VPN или VLESS-подписку с панели выше.',
    methods: [
      { id: 'tt-com', label: 'TikTok (официальный сайт)', url: 'https://www.tiktok.com/' },
      { id: 'tt-urlebird', label: 'Urlebird — смотреть анонимно: видео, профили, тренды', url: 'https://urlebird.com/' },
      { id: 'tt-tikwm', label: 'TikWM — скачать видео без водяного знака', url: 'https://tikwm.com/' },
    ],
  },
  {
    id: 'google',
    name: 'Google',
    icon: '🔍',
    methods: [
      { id: 'g-com', label: 'www.google.com', url: 'https://www.google.com' },
    ],
  },
  {
    id: 'whatsapp',
    name: 'WhatsApp',
    icon: '💬',
    methods: [
      { id: 'wa-web', label: 'web.whatsapp.com', url: 'https://web.whatsapp.com' },
    ],
  },
  {
    id: 'x',
    name: 'X (Twitter)',
    icon: '🐦',
    methods: [
      { id: 'x-com', label: 'x.com', url: 'https://x.com' },
    ],
  },
  {
    id: 'discord',
    name: 'Discord',
    icon: '🎮',
    // discord:// открывает и мобильное приложение, и Discord на компьютере.
    appSchemes: { android: ['discord://'], ios: ['discord://'], any: ['discord://'] },
    methods: [
      { id: 'dc-com', label: 'discord.com', url: 'https://discord.com' },
      // Те же серверы на соседних доменах: блокировка по имени не уносит их.
      { id: 'dc-canary', label: 'canary.discord.com (другой домен)', url: 'https://canary.discord.com' },
      { id: 'dc-ptb', label: 'ptb.discord.com (другой домен)', url: 'https://ptb.discord.com' },
    ],
  },
  {
    id: 'twitch',
    name: 'Twitch',
    icon: '🟣',
    appSchemes: { android: ['twitch://'], ios: ['twitch://'], any: [] },
    hint: 'Сторонних клиентов для Twitch нет: если домен заблокирован, веб-версия и приложение не подключатся без VPN. Соседние домены (m., clips.) иногда остаются доступны — проверка покажет.',
    methods: [
      { id: 'tw-com', label: 'Twitch (официальный сайт)', url: 'https://www.twitch.tv' },
      { id: 'tw-m', label: 'Мобильная версия m.twitch.tv', url: 'https://m.twitch.tv' },
      { id: 'tw-clips', label: 'Клипы clips.twitch.tv', url: 'https://clips.twitch.tv' },
    ],
  },
  {
    id: 'facebook',
    name: 'Facebook',
    icon: '📘',
    appSchemes: { android: ['fb://'], ios: ['fb://'], any: [] },
    hint: 'Лёгкая версия mbasic.facebook.com отдаёт статику и часто открывается даже через ретранслятор: лента и публичные страницы без входа. Вход, лайки и закрытые профили — только через VPN.',
    methods: [
      { id: 'fb-com', label: 'Facebook (официальный сайт)', url: 'https://www.facebook.com' },
      { id: 'fb-mbasic', label: 'Лёгкая версия mbasic.facebook.com', url: 'https://mbasic.facebook.com' },
      { id: 'fb-m', label: 'Мобильная версия m.facebook.com', url: 'https://m.facebook.com' },
      { id: 'fb-web', label: 'web.facebook.com', url: 'https://web.facebook.com' },
    ],
  },
  {
    id: 'wikipedia',
    name: 'Wikipedia',
    icon: '📚',
    hint: 'Статьи читаются без входа. Если домен заблокирован, статьи обычно открываются через ретранслятор — он отдаёт статику.',
    methods: [
      { id: 'wp-ru', label: 'Русская Wikipedia', url: 'https://ru.wikipedia.org' },
      { id: 'wp-ru-m', label: 'Мобильная версия ru.m.wikipedia.org', url: 'https://ru.m.wikipedia.org' },
      { id: 'wp-en', label: 'Английская Wikipedia', url: 'https://en.wikipedia.org' },
    ],
  },
];