import {
  createAgentShareUrl,
  normalizeAgentRepository,
  sandboxDocument,
} from './agent-core.js';

const $ = (selector) => document.querySelector(selector);
const config = window.PLAYVERSE_AGENT_CONFIG || {};
const state = { idea: '', selectedRepo: null, projectCode: '', project: null, busy: false };
let toastTimer = 0;

function setNotice(element, text, kind = '') {
  element.textContent = text;
  element.dataset.kind = kind;
}

function showToast(text) {
  const toast = $('#toast');
  toast.textContent = text;
  toast.classList.add('is-visible');
  clearTimeout(toastTimer);
  toastTimer = window.setTimeout(() => toast.classList.remove('is-visible'), 2800);
}

function getAgentEndpoint() {
  const raw = String(config.endpoint || '').trim();
  if (!raw) throw new Error('Сервер агента ещё не настроен. Требуются Supabase Edge Function и секрет ARENA_API_KEY.');
  let url;
  try { url = new URL(raw, window.location.href); } catch { throw new Error('Некорректный адрес серверной функции.'); }
  const local = ['localhost', '127.0.0.1'].includes(url.hostname);
  if (url.protocol !== 'https:' && !(local && url.protocol === 'http:')) throw new Error('Сервер агента должен использовать HTTPS.');
  return url.toString();
}

async function callAgent(action, payload = {}) {
  const endpoint = getAgentEndpoint();
  const headers = { 'Content-Type': 'application/json' };
  if (config.anonKey) {
    headers.apikey = config.anonKey;
    headers.Authorization = `Bearer ${config.anonKey}`;
  }
  let response;
  try {
    response = await fetch(endpoint, {
      method: 'POST',
      headers,
      body: JSON.stringify({ action, ...payload }),
      signal: AbortSignal.timeout(100_000),
    });
  } catch (error) {
    if (error?.name === 'TimeoutError') throw new Error('Агент отвечает слишком долго. Повтори запрос позже.');
    throw new Error('Не удалось связаться с сервером агента. Проверь его настройку и соединение.');
  }
  let result;
  try { result = await response.json(); } catch { throw new Error(`Сервер агента ответил с кодом ${response.status}.`); }
  if (!response.ok || !result?.ok) throw new Error(result?.error || `Сервер агента ответил с кодом ${response.status}.`);
  return result;
}

function formatRepoDate(value) {
  if (!value) return 'дата неизвестна';
  const date = new Date(value);
  return Number.isNaN(date.getTime()) ? 'дата неизвестна' : `обновлён ${new Intl.DateTimeFormat('ru-RU', { year: 'numeric', month: 'short' }).format(date)}`;
}

function licenseName(repo) {
  return repo.license?.spdx_id || 'лицензия не указана';
}

function renderRepositoryCard(repo) {
  let repositoryUrl;
  try { repositoryUrl = normalizeAgentRepository(repo.html_url); }
  catch { return null; }
  const card = document.createElement('article');
  card.dataset.repoUrl = repositoryUrl;
  card.className = `repo-card${state.selectedRepo?.url === repositoryUrl ? ' is-selected' : ''}`;
  const header = document.createElement('div');
  header.className = 'repo-card-header';
  const title = document.createElement('a');
  title.className = 'repo-name repo-link';
  title.href = repositoryUrl;
  title.target = '_blank';
  title.rel = 'noopener noreferrer';
  title.textContent = repo.full_name || repositoryUrl.replace('https://github.com/', '');
  const choose = document.createElement('button');
  choose.type = 'button';
  choose.className = 'repo-select';
  choose.textContent = state.selectedRepo?.url === repositoryUrl ? 'Выбрано ✓' : 'Выбрать';
  choose.addEventListener('click', () => selectRepository(repo, repositoryUrl));
  header.append(title, choose);
  const description = document.createElement('p');
  description.className = 'repo-desc';
  description.textContent = repo.description || 'Описание в GitHub не указано.';
  const meta = document.createElement('div');
  meta.className = 'repo-meta';
  const facts = [
    `★ ${Number(repo.stargazers_count || 0).toLocaleString('ru-RU')}`,
    repo.language || 'язык не указан',
    licenseName(repo),
    formatRepoDate(repo.updated_at),
  ];
  for (const fact of facts) {
    const item = document.createElement('span');
    item.textContent = fact;
    meta.append(item);
  }
  card.append(header, description, meta);
  return card;
}

function renderSelectedRepository() {
  const panel = $('#selected-panel');
  const container = $('#selected-repository');
  container.replaceChildren();
  const repo = state.selectedRepo;
  panel.hidden = !repo;
  $('#approve-remake').checked = false;
  $('#start-remake').disabled = true;
  if (!repo) return;
  const title = document.createElement('h3');
  title.textContent = repo.full_name;
  const link = document.createElement('a');
  link.className = 'repo-link';
  link.href = repo.url;
  link.target = '_blank';
  link.rel = 'noopener noreferrer';
  link.textContent = 'Открыть публичный репозиторий ↗';
  const description = document.createElement('p');
  description.textContent = repo.description || 'Описание отсутствует.';
  const license = document.createElement('p');
  license.className = 'license';
  license.textContent = `Лицензия: ${repo.license || 'не указана'}. При неясных правах агент использует репозиторий только как справочный материал.`;
  container.append(title, link, description, license);
}

function selectRepository(repo, repositoryUrl) {
  state.selectedRepo = {
    url: repositoryUrl,
    full_name: String(repo.full_name || repositoryUrl.split('/').slice(-2).join('/')).slice(0, 120),
    description: String(repo.description || '').slice(0, 500),
    language: String(repo.language || '').slice(0, 80),
    license: licenseName(repo),
    stars: Number(repo.stargazers_count || 0),
  };
  $('#search-results').querySelectorAll('.repo-card').forEach((card) => {
    const selected = card.dataset.repoUrl === repositoryUrl;
    card.classList.toggle('is-selected', selected);
    const button = card.querySelector('.repo-select');
    if (button) button.textContent = selected ? 'Выбрано ✓' : 'Выбрать';
  });
  renderSelectedRepository();
  setNotice($('#search-notice'), `Выбран ${state.selectedRepo.full_name}. Переделка начнётся только после подтверждения ниже.`, 'success');
}

async function searchGitHub() {
  const idea = $('#game-idea').value.trim();
  if (!idea) return setNotice($('#search-notice'), 'Сначала опиши игру или механику, которую ищем.', 'error');
  state.idea = idea.slice(0, 1200);
  const queryTerms = state.idea.replace(/[\r\n]+/g, ' ').trim().split(/\s+/).slice(0, 10).join(' ');
  const query = `${queryTerms} game in:name,description,readme`;
  const url = new URL('https://api.github.com/search/repositories');
  url.searchParams.set('q', query);
  url.searchParams.set('sort', 'stars');
  url.searchParams.set('order', 'desc');
  url.searchParams.set('per_page', '8');
  const results = $('#search-results');
  results.replaceChildren();
  state.selectedRepo = null;
  renderSelectedRepository();
  setNotice($('#search-notice'), 'Ищу подходящие публичные репозитории GitHub…', 'busy');
  $('#search-games').disabled = true;
  try {
    const response = await fetch(url, {
      headers: { Accept: 'application/vnd.github+json', 'X-GitHub-Api-Version': '2022-11-28' },
      signal: AbortSignal.timeout(20_000),
    });
    if (response.status === 403 || response.status === 429) throw new Error('GitHub ограничил частоту поиска. Подожди минуту или сузь запрос.');
    if (!response.ok) throw new Error(`GitHub API ответил с кодом ${response.status}.`);
    const data = await response.json();
    const repos = Array.isArray(data.items) ? data.items : [];
    if (!repos.length) {
      results.append(Object.assign(document.createElement('p'), { className: 'empty-results', textContent: 'Совпадений не найдено. Попробуй короткие ключевые слова на английском.' }));
      setNotice($('#search-notice'), 'Поиск завершён. Ничего не найдено.', '');
      return;
    }
    for (const repo of repos) {
      const card = renderRepositoryCard(repo);
      if (card) results.append(card);
    }
    setNotice($('#search-notice'), `Найдено ${repos.length} публичных репозиториев. Проверь лицензию и выбери один как референс.`, 'success');
  } catch (error) {
    setNotice($('#search-notice'), error.message || 'Не удалось выполнить GitHub-поиск.', 'error');
  } finally {
    $('#search-games').disabled = false;
  }
}

function renderProject(project, projectCode) {
  if (!project || typeof project !== 'object') throw new Error('Сервер вернул пустой проект.');
  state.project = project;
  state.projectCode = projectCode;
  if (typeof project.idea === 'string') {
    state.idea = project.idea;
    $('#game-idea').value = project.idea;
    $('#idea-count').textContent = String(project.idea.length);
  }
  $('#project-panel').hidden = false;
  $('#project-code').textContent = projectCode;
  $('#project-link').value = createAgentShareUrl(new URL('./agent.html', window.location.href), projectCode);
  $('#copy-project-link').disabled = false;
  $('#project-summary').textContent = [project.title || 'HTML-игра', project.summary || 'Проект готов к продолжению.'].join('\n');
  $('#html-code').value = typeof project.html === 'string' ? project.html : '';
  const hasHtml = Boolean(project.html);
  $('#download-html').disabled = !hasHtml;
  $('#change-request').disabled = !hasHtml;
  $('#apply-change').disabled = !hasHtml;
  if (hasHtml) {
    $('#game-preview').srcdoc = sandboxDocument(project.html);
    $('#project-title').scrollIntoView({ behavior: 'smooth', block: 'nearest' });
  }
}

async function startRemake() {
  if (!$('#approve-remake').checked) return;
  if (!state.selectedRepo) return setNotice($('#search-notice'), 'Сначала выбери GitHub-репозиторий.', 'error');
  state.idea = $('#game-idea').value.trim().slice(0, 1200);
  if (!state.idea) return setNotice($('#search-notice'), 'Добавь описание игры.', 'error');
  setNotice($('#agent-status'), 'Подготавливаю проект и отправляю запрос Arena API…', 'busy');
  $('#start-remake').disabled = true;
  try {
    if (!state.projectCode) {
      const created = await callAgent('create', {
        idea: state.idea,
        repositoryUrl: state.selectedRepo.url,
        repositoryName: state.selectedRepo.full_name,
      });
      state.projectCode = created.projectCode;
      if (!/^[A-HJ-NP-Z2-9]{6}-[A-HJ-NP-Z2-9]{6}$/.test(String(state.projectCode || '').replace(/^PV-/, ''))) {
        throw new Error('Сервер вернул некорректный код проекта.');
      }
      renderProject({
        title: 'Новая HTML-игра',
        idea: state.idea,
        repository: state.selectedRepo,
        html: '',
        summary: 'Код проекта создан. Запускаю генерацию…',
      }, state.projectCode);
    }
    const result = await callAgent('generate', {
      projectCode: state.projectCode,
      idea: state.idea,
      repositoryUrl: state.selectedRepo.url,
    });
    renderProject(result.project, state.projectCode);
    setNotice($('#agent-status'), 'HTML-игра создана и сохранена. Можно играть в превью или запросить правку.', 'success');
    setNotice($('#search-notice'), 'Переделка завершена. Исходный код GitHub не запускался.', 'success');
  } catch (error) {
    setNotice($('#agent-status'), error.message || 'Не удалось создать игру.', 'error');
    if (/не настроен|серверной функции|не подключено/i.test(error.message || '')) {
      setNotice($('#search-notice'), 'Поиск GitHub доступен. Для генерации HTML требуется развернуть серверную функцию и настроить Arena API key.', 'error');
    }
  } finally {
    $('#start-remake').disabled = !$('#approve-remake').checked;
  }
}

async function loadProjectCode(projectCode) {
  $('#project-code').textContent = projectCode;
  $('#project-panel').hidden = false;
  setNotice($('#agent-status'), 'Загружаю проект по коду…', 'busy');
  try {
    const result = await callAgent('load', { projectCode });
    if (!result.project) throw new Error('Проект с таким кодом не найден.');
    renderProject(result.project, projectCode);
    if (result.project.repository?.url) {
      state.selectedRepo = {
        url: result.project.repository.url,
        full_name: result.project.repository.fullName || result.project.repository.url,
        description: result.project.repository.description || '',
        language: result.project.repository.language || '',
        license: result.project.repository.license || 'NOASSERTION',
      };
      renderSelectedRepository();
    }
    setNotice($('#agent-status'), 'Проект загружен. Запроси правку — код проекта останется прежним.', 'success');
  } catch (error) {
    $('#project-panel').hidden = true;
    setNotice($('#agent-status'), error.message || 'Не удалось загрузить проект.', 'error');
  }
}

async function applyRevision() {
  const changeRequest = $('#change-request').value.trim().slice(0, 1000);
  if (!state.projectCode || !changeRequest) return;
  setNotice($('#agent-status'), 'Передаю правку Arena API…', 'busy');
  $('#apply-change').disabled = true;
  try {
    const result = await callAgent('revise', { projectCode: state.projectCode, changeRequest });
    renderProject(result.project, state.projectCode);
    $('#change-request').value = '';
    setNotice($('#agent-status'), 'Правка сохранена под тем же кодом проекта.', 'success');
  } catch (error) {
    setNotice($('#agent-status'), error.message || 'Не удалось применить правку.', 'error');
  } finally {
    $('#apply-change').disabled = !state.project?.html;
  }
}

async function copyValue(value, success) {
  if (!value) return;
  try {
    await navigator.clipboard.writeText(value);
    showToast(success);
  } catch {
    showToast('Не удалось скопировать автоматически. Выдели значение и скопируй вручную.');
  }
}

function downloadHtml() {
  if (!state.project?.html) return;
  const blob = new Blob([state.project.html], { type: 'text/html;charset=utf-8' });
  const url = URL.createObjectURL(blob);
  const link = document.createElement('a');
  link.href = url;
  link.download = `${String(state.project.title || 'playverse-game').replace(/[^a-z0-9_-]+/gi, '-').slice(0, 48) || 'playverse-game'}.html`;
  link.click();
  URL.revokeObjectURL(url);
}

function loadPrefilledRepository(rawUrl) {
  try {
    const repoUrl = normalizeAgentRepository(rawUrl);
    const parts = new URL(repoUrl).pathname.split('/').filter(Boolean);
    const owner = parts[0];
    const repo = parts[1];
    fetch(`https://api.github.com/repos/${encodeURIComponent(owner)}/${encodeURIComponent(repo)}`, {
      headers: { Accept: 'application/vnd.github+json', 'X-GitHub-Api-Version': '2022-11-28' },
      signal: AbortSignal.timeout(15_000),
    }).then(async (response) => {
      if (!response.ok) throw new Error('Не удалось загрузить выбранный GitHub-репозиторий.');
      const data = await response.json();
      selectRepository(data, repoUrl);
      setNotice($('#search-notice'), 'GitHub-репозиторий подставлен из ссылки. Проверь лицензию и подтверди запуск.', 'success');
    }).catch((error) => setNotice($('#search-notice'), error.message, 'error'));
  } catch (error) {
    setNotice($('#search-notice'), error.message, 'error');
  }
}

function bindEvents() {
  $('#game-idea').addEventListener('input', (event) => {
    $('#idea-count').textContent = String(event.target.value.length);
    state.idea = event.target.value;
  });
  $('#search-games').addEventListener('click', searchGitHub);
  $('#approve-remake').addEventListener('change', (event) => { $('#start-remake').disabled = !event.target.checked; });
  $('#start-remake').addEventListener('click', startRemake);
  $('#apply-change').addEventListener('click', applyRevision);
  $('#download-html').addEventListener('click', downloadHtml);
  $('#copy-project-code').addEventListener('click', () => copyValue(state.projectCode, 'Код проекта скопирован.'));
  $('#copy-project-link').addEventListener('click', () => copyValue($('#project-link').value, 'Ссылка проекта скопирована.'));
  $('#change-request').addEventListener('keydown', (event) => {
    if ((event.ctrlKey || event.metaKey) && event.key === 'Enter') applyRevision();
  });
}

async function initialize() {
  bindEvents();
  const params = new URLSearchParams(window.location.search);
  const idea = (params.get('idea') || '').slice(0, 1200);
  if (idea) {
    $('#game-idea').value = idea;
    $('#idea-count').textContent = String(idea.length);
    state.idea = idea;
  }
  const code = (params.get('code') || '').toUpperCase();
  if (code) {
    await loadProjectCode(code);
    return;
  }
  const repository = params.get('repo');
  if (repository) loadPrefilledRepository(repository);
  if (!config.endpoint) {
    setNotice($('#agent-status'), 'Поиск GitHub работает. Для запуска ИИ требуется серверная функция Arena API; ключ нельзя хранить в браузере.', 'error');
  } else {
    try {
      const status = await callAgent('status');
      setNotice($('#agent-status'), status.arenaConfigured
        ? 'Arena API key настроен на сервере. Выбери GitHub-референс и подтверди переделку.'
        : 'Сервер подключён, но Arena API key ещё не добавлен в Supabase Secrets.', status.arenaConfigured ? 'success' : 'error');
    } catch (error) {
      setNotice($('#agent-status'), error.message || 'Не удалось проверить сервер агента.', 'error');
    }
  }
}

initialize();
