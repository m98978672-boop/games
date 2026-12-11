export function parseGitHubRepository(value) {
  const raw = String(value || '').trim();
  if (!raw) throw new Error('Добавь адрес репозитория GitHub.');
  let url;
  try { url = new URL(/^https?:\/\//i.test(raw) ? raw : `https://${raw}`); }
  catch { throw new Error('Не получилось разобрать ссылку GitHub.'); }
  if (url.protocol !== 'https:' || url.hostname.toLowerCase() !== 'github.com' || url.username || url.password || (url.port && url.port !== '443')) {
    throw new Error('Нужна ссылка на публичный репозиторий github.com.');
  }
  const parts = url.pathname.split('/').filter(Boolean);
  if (parts.length < 2 || !/^[A-Za-z0-9_.-]{1,39}$/.test(parts[0]) || !/^[A-Za-z0-9_.-]{1,100}$/.test(parts[1])) {
    throw new Error('Ожидается адрес вида github.com/владелец/репозиторий.');
  }
  const repository = parts[1].replace(/\.git$/i, '');
  if (!repository) throw new Error('В ссылке не найдено имя репозитория.');
  return `https://github.com/${parts[0]}/${repository}`;
}

export function makeGamePrompt(repository, projectName, idea) {
  const project = String(projectName || '').trim().slice(0, 80) || 'PLAYVERSE Studio';
  const gameIdea = String(idea || '').trim().slice(0, 1000) || 'Предложи небольшую оригинальную игру, вдохновлённую тематикой репозитория.';
  return `Ты — помощник-разработчик проекта «${project}». Подготовь оригинальную браузерную игру по этому запросу.

ИСТОЧНИК ДЛЯ ИЗУЧЕНИЯ
Публичный GitHub-репозиторий: ${repository}
Сначала просмотри README, структуру и лицензию. Используй репозиторий как референс и источник разрешённых идей. Не копируй чужой код, бренд, графику, уровни или другие ассеты, если лицензия прямо не разрешает это; укажи атрибуцию и ограничения лицензии. Не выполняй неизвестные скрипты и не скачивай файлы автоматически.

ИДЕЯ ИГРЫ
${gameIdea}

ЦЕЛЕВАЯ СРЕДА
Собери результат для PLAYVERSE Studio — браузерного редактора на PlayCanvas. Если пользователь просит проект для текущей версии редактора, сначала проверь её README и формат проекта. Не выдумывай неподдерживаемые поля. Игровые скрипты в текущей версии — ограниченные команды, а не JavaScript или Luau.

РЕЗУЛЬТАТ
1. Кратко опиши игровую петлю, управление и условия победы/поражения.
2. Перечисли нужные сцены, объекты и безопасные ассеты с указанием лицензий.
3. Дай пошаговый план сборки и тестирования в браузере.
4. Если формат проекта подходит — выдай валидный JSON проекта; иначе честно укажи ограничения и предложи минимальный работающий прототип без небезопасного исполняемого кода.`;
}

export function createPromptShareUrl(pageUrl, { repository, projectName, idea }) {
  const url = new URL(pageUrl);
  url.search = '';
  url.hash = '';
  url.searchParams.set('repo', repository);
  url.searchParams.set('project', String(projectName || '').trim().slice(0, 80) || 'PLAYVERSE Studio');
  const normalizedIdea = String(idea || '').trim().slice(0, 1000);
  if (normalizedIdea) url.searchParams.set('idea', normalizedIdea);
  return url.toString();
}
