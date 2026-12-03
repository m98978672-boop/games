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
    // Дополнительно подгружаются живые инстансы Invidious —
    // альтернативные клиенты YouTube (список обновляется с api.invidious.io).
    dynamicInstances: 'invidious',
    methods: [
      { id: 'yt-m',   label: 'Мобильный сайт m.youtube.com',     url: 'https://m.youtube.com' },
      { id: 'yt-www', label: 'Классический сайт www.youtube.com', url: 'https://www.youtube.com' },
      // Piped — второе семейство альтернативных клиентов (федерация инстансов).
      // Список живой: https://github.com/TeamPiped/Piped/wiki/Instances
      { id: 'yt-piped-1', label: 'Piped: piped.yt',              url: 'https://piped.yt' },
      { id: 'yt-piped-2', label: 'Piped: piped.video',           url: 'https://piped.video' },
      { id: 'yt-piped-3', label: 'Piped: projectsegfau.lt',      url: 'https://projectsegfau.lt' },
      { id: 'yt-piped-4', label: 'Piped: privacydev.net',        url: 'https://privacydev.net' },
    ],
  },
  {
    id: 'telegram',
    name: 'Telegram',
    icon: '✈️',
    appSchemes: { android: ['tg://'], ios: ['tg://'], any: [] },
    // Свои MTProto-прокси добавляются в «Настройках» и встают сюда сверху.
    methods: [
      { id: 'tg-k', label: 'Telegram Web (версия K)', url: 'https://web.telegram.org/k/' },
      { id: 'tg-a', label: 'Telegram Web (версия A)', url: 'https://web.telegram.org/a/' },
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
    methods: [
      { id: 'dc-com', label: 'discord.com', url: 'https://discord.com' },
    ],
  },
];