// ============================================================================
// AfterDark — каталог роликов.
// ----------------------------------------------------------------------------
// Сейчас здесь абстрактные демо-клипы (градиенты, фракталы, визуализаторы):
// они нужны, чтобы интерфейс работал из коробки без единого внешнего файла.
// Чтобы добавить своё видео, положите файл в media/ и допишите запись:
//
//   {
//     id: 'my-video',                 // уникальный, латиница и дефисы
//     title: 'Название ролика',
//     category: 'Неон',               // попадёт в фильтр-чипсы автоматически
//     tags: ['тег1', 'тег2'],
//     duration: 754,                  // секунды
//     orientation: 'landscape',       // или 'portrait' для вертикальных
//     poster: 'media/my-video.webp',  // можно и .jpg/.png
//     sprite: 'media/my-video-sprite.webp', // лента кадров, необязательно
//     spriteFrames: 12,               // сколько кадров в ленте
//     sources: [                      // от низкого качества к высокому
//       { label: '360p', src: 'media/my-video-360.mp4' },
//       { label: '720p', src: 'media/my-video-720.mp4' },
//     ],
//     views: 0, likes: 0, rating: 0,  // стартовая статистика
//     addedDaysAgo: 0,
//     description: 'Пара слов о ролике.',
//   }
//
// Допустимы и внешние адреса (https://…/video.mp4) — плеер проиграет любой
// mp4/webm, который отдаёт сервер. Чужие ролики добавляются только с правами
// на публикацию и только для аудитории 18+.
// ============================================================================
window.AFTERDARK_CATALOG = [
  {
    id: 'neon-drift', title: 'Неоновый дрейф', category: 'Неон',
    tags: ['градиент', 'ночь', 'синтвейв'], duration: 20, orientation: 'landscape',
    poster: 'media/neon-drift.webp', sprite: 'media/neon-drift-sprite.webp', spriteFrames: 12,
    sources: [
      { label: '360p', src: 'media/neon-drift-360.mp4' },
      { label: '720p', src: 'media/neon-drift-720.mp4' },
    ],
    views: 184203, likes: 9312, rating: 4.8, addedDaysAgo: 2,
    description: 'Медленный розово-фиолетовый градиент с виньеткой. Единственный демо-ролик в двух качествах — проверьте переключатель 360p/720p в плеере.',
  },
  {
    id: 'fractal-zoom', title: 'Погружение во фрактал', category: 'Фракталы',
    tags: ['мандельброт', 'зум', 'психоделия'], duration: 15, orientation: 'landscape',
    poster: 'media/fractal-zoom.webp', sprite: 'media/fractal-zoom-sprite.webp', spriteFrames: 12,
    sources: [{ label: '360p', src: 'media/fractal-zoom.mp4' }],
    views: 97231, likes: 5408, rating: 4.7, addedDaysAgo: 5,
    description: 'Непрерывный зум в множество Мандельброта: граница фрактала не заканчивается никогда.',
  },
  {
    id: 'perlin-smoke', title: 'Розовый дым', category: 'Абстракция',
    tags: ['шум перлина', 'дым', 'нежность'], duration: 15, orientation: 'landscape',
    poster: 'media/perlin-smoke.webp', sprite: 'media/perlin-smoke-sprite.webp', spriteFrames: 12,
    sources: [{ label: '360p', src: 'media/perlin-smoke.mp4' }],
    views: 61204, likes: 2871, rating: 4.5, addedDaysAgo: 1,
    description: 'Тёплые клубы процедурного дыма на шуме Перлина. Хорошо смотрится фоном на весь экран.',
  },
  {
    id: 'spectrum', title: 'Спектр желания', category: 'Визуализаторы',
    tags: ['музыка', 'спектр', 'свип'], duration: 12, orientation: 'landscape',
    poster: 'media/spectrum.webp', sprite: 'media/spectrum-sprite.webp', spriteFrames: 12,
    sources: [{ label: '360p', src: 'media/spectrum.mp4' }],
    views: 43890, likes: 1944, rating: 4.4, addedDaysAgo: 9,
    description: 'Спектрограмма восходящего свипа поверх розового шума. Включите звук — это один из немногих роликов, где он что-то значит.',
  },
  {
    id: 'life', title: 'Игра жизни', category: 'Алгоритмы',
    tags: ['конвей', 'клетки', 'эволюция'], duration: 20, orientation: 'landscape',
    poster: 'media/life.webp', sprite: 'media/life-sprite.webp', spriteFrames: 12,
    sources: [{ label: '360p', src: 'media/life.mp4' }],
    views: 78512, likes: 4102, rating: 4.6, addedDaysAgo: 12,
    description: 'Клеточный автомат Конвея: розовые колонии рождаются, воюют и вымирают по трём простым правилам.',
  },
  {
    id: 'rule-30', title: 'Правило 30', category: 'Алгоритмы',
    tags: ['вольфрам', 'хаос', 'паттерн'], duration: 10, orientation: 'landscape',
    poster: 'media/rule-30.webp', sprite: 'media/rule-30-sprite.webp', spriteFrames: 12,
    sources: [{ label: '360p', src: 'media/rule-30.mp4' }],
    views: 31247, likes: 1204, rating: 4.2, addedDaysAgo: 16,
    description: 'Элементарный клеточный автомат Вольфрама: из одной точки вырастает хаос, который используют как генератор случайности.',
  },
  {
    id: 'zoneplate', title: 'Кольца Френеля', category: 'Абстракция',
    tags: ['оптика', 'кольца', 'гипноз'], duration: 8, orientation: 'landscape',
    poster: 'media/zoneplate.webp', sprite: 'media/zoneplate-sprite.webp', spriteFrames: 12,
    sources: [{ label: '360p', src: 'media/zoneplate.mp4' }],
    views: 52140, likes: 2987, rating: 4.5, addedDaysAgo: 4,
    description: 'Зонная пластинка Френеля дышит и переливается. Не смотрите слишком долго — затягивает.',
  },
  {
    id: 'sierpinski', title: 'Ковёр Серпинского', category: 'Фракталы',
    tags: ['фрактал', 'ковёр', 'рекурсия'], duration: 15, orientation: 'landscape',
    poster: 'media/sierpinski.webp', sprite: 'media/sierpinski-sprite.webp', spriteFrames: 12,
    sources: [{ label: '360p', src: 'media/sierpinski.mp4' }],
    views: 28455, likes: 1560, rating: 4.3, addedDaysAgo: 21,
    description: 'Фрактальный ковёр в розовом неоне: квадраты внутри квадратов, до самой глубины.',
  },
  {
    id: 'waves-vertical', title: 'Волны. Вертикаль', category: 'Вертикаль',
    tags: ['музыка', 'волна', '9:16'], duration: 10, orientation: 'portrait',
    poster: 'media/waves-vertical.webp', sprite: 'media/waves-vertical-sprite.webp', spriteFrames: 12,
    sources: [{ label: '360p', src: 'media/waves-vertical.mp4' }],
    views: 120934, likes: 7204, rating: 4.7, addedDaysAgo: 3,
    description: 'Двухканальная звуковая волна в вертикальном формате 9:16 — формат для телефона.',
  },
  {
    id: 'vertical-glow', title: 'Свечение', category: 'Вертикаль',
    tags: ['градиент', '9:16', 'неон'], duration: 6, orientation: 'portrait',
    poster: 'media/vertical-glow.webp', sprite: 'media/vertical-glow-sprite.webp', spriteFrames: 12,
    sources: [{ label: '360p', src: 'media/vertical-glow.mp4' }],
    views: 88210, likes: 4319, rating: 4.5, addedDaysAgo: 7,
    description: 'Короткая вертикальная заставка: бирюза уходит в фиолет над розовой вспышкой.',
  },
  {
    id: 'long-meditation', title: 'Шесть минут тишины', category: 'Медитация',
    tags: ['длинное', 'сон', 'фон'], duration: 360, orientation: 'landscape',
    poster: 'media/long-meditation.webp', sprite: 'media/long-meditation-sprite.webp', spriteFrames: 12,
    sources: [{ label: '180p', src: 'media/long-meditation.mp4' }],
    views: 203481, likes: 11230, rating: 4.9, addedDaysAgo: 30,
    description: 'Самый длинный ролик каталога: шесть минут медленного фиолетового тумана без звука. Удобно проверять перемотку, «Продолжить» и автовоспроизведение следующего.',
  },
  {
    id: 'mandala', title: 'Мандала', category: 'Медитация',
    tags: ['спираль', 'градиент', 'рассвет'], duration: 30, orientation: 'landscape',
    poster: 'media/mandala.webp', sprite: 'media/mandala-sprite.webp', spriteFrames: 12,
    sources: [{ label: '360p', src: 'media/mandala.mp4' }],
    views: 67418, likes: 3655, rating: 4.6, addedDaysAgo: 11,
    description: 'Тёплая спираль рассвета: полминуты спокойного вращения перед сном.',
  },
];
