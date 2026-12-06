/* ============================================================
   3DМОДЕЛЕР — логика (ai-modeller/app.js)
     • Текст → 3D / Фото → 3D — Tripo3D (openapi.tripo3d.ai/v3),
       настоящие нейросети VAST/Tripo, PBR-текстуры, .GLB.
     • Ключ — пользователя: localStorage браузера, никому не отправляется.
     • Просмотр — три.js (viewer.js): PBR + орбита + сброс вида.
     • Офлайн-черновик — RatCore build.auto (плоский, без нейросети).
   ============================================================ */
(function () {
  'use strict';

  const $ = (sel) => document.querySelector(sel);

  /* ---------------- хранение ключа ---------------- */
  const LS = { key: 'ai3d.tripo.key', proxy: 'ai3d.tripo.proxy', quality: 'ai3d.tripo.quality' };
  /* Уже развёрнутый ретранслятор (supabase/functions/ai3d, без секретов, ключ транзитом).
     Используется как автоматический запасной путь, если прямой fetch к Tripo
     падает с сетевой ошибкой. Сессионный флаг; явный «Прокси» из настроек всегда важнее. */
  const RELAY_URL = 'https://cuhfnzgytndyntpbnbda.supabase.co/functions/v1/ai3d';
  function storage() { try { return window.localStorage || null; } catch { return null; } }
  function loadKey() { const s = storage(); return s ? String(s.getItem(LS.key) || '').trim() : ''; }
  function loadProxy() { const s = storage(); return s ? String(s.getItem(LS.proxy) || '').trim() : ''; }
  function saveSetting(name, value) {
    const s = storage(); if (!s) return false;
    try {
      if (value) s.setItem(name, value); else s.removeItem(name);
      return true;
    } catch { return false; }
  }

  const state = {
    engine: null,
    busy: false,
    useRelay: false,
    viewer: null,
    lastGlbUrl: '',
    lastRenderUrl: '',
    lastName: 'model',
    currentOffline: null,
    currentOfflineName: 'model',
    progressTimer: null,
    progressStarted: 0,
  };

  /* ---------------- статус ---------------- */
  function setStatus(text, kind) {
    const el = $('#status');
    el.textContent = text;
    el.classList.remove('ok', 'err');
    if (kind) el.classList.add(kind);
  }
  function setKeyError(text) {
    const el = $('#key-error');
    if (el) el.textContent = text || '';
  }
  function setBusy(flag, note) {
    state.busy = flag;
    for (const sel of ['#make-text', '#make-photo', '#off-make']) {
      const btn = document.querySelector(sel);
      if (btn) btn.disabled = flag;
    }
    if (note) setStatus(note);
  }

  const TRANSLIT = { а:'a',б:'b',в:'v',г:'g',д:'d',е:'e',ё:'yo',ж:'zh',з:'z',и:'i',й:'y',к:'k',л:'l',м:'m',н:'n',о:'o',п:'p',р:'r',с:'s',т:'t',у:'u',ф:'f',х:'h',ц:'ts',ч:'ch',ш:'sh',щ:'sch',ъ:'',ы:'y',ь:'',э:'e',ю:'yu',я:'ya' };
  function safeName(text) {
    const tr = String(text || 'model').toLowerCase().split('').map((ch) => TRANSLIT[ch] ?? ch).join('');
    return tr.replace(/[^a-z0-9]+/g, '-').replace(/^-+|-+$/g, '') || 'model';
  }

  function isNetworkError(err) {
    if (!err) return false;
    const msg = String(err.message || err);
    return err instanceof TypeError
      || /failed to fetch|networkerror|load failed|network request failed|aborted|timeout/i.test(msg);
  }

  /* Выбор точки подключения без двойной траты кредитов: сначала бесплатный
     зонд balance() прямым запросом; сетевой сбой → сессионно уходим на ретранслятор. */
  async function pickClient() {
    if (!window.AI3D) throw new Error('ai.js не загрузился');
    const key = loadKey();
    const direct = window.AI3D.DEFAULT_BASE;
    const explicit = loadProxy();
    if (explicit) return window.AI3D.createTripoClient({ key, baseUrl: explicit });
    if (state.useRelay) return window.AI3D.createTripoClient({ key, baseUrl: RELAY_URL });
    const directClient = window.AI3D.createTripoClient({ key, baseUrl: direct });
    try {
      await directClient.balance();
      return directClient;
    } catch (err) {
      if (!isNetworkError(err)) throw err; // ключ/кредиты/HTTP — это честная ошибка, не сеть
      state.useRelay = true;
      setStatus('Прямой доступ к Tripo закрыт сетью — включил ретранслятор на эту сессию.', 'ok');
      return window.AI3D.createTripoClient({ key, baseUrl: RELAY_URL });
    }
  }

  /* ---------------- подключение ключа ---------------- */
  function setConnPill(text, kind) {
    const pill = $('#conn-pill');
    pill.textContent = text;
    pill.classList.remove('ok', 'err', 'warn');
    if (kind) pill.classList.add(kind);
  }
  function setConnBalance(text) { $('#conn-balance').textContent = text || ''; }

  function refreshKeyForm() {
    const key = loadKey();
    const form = $('#key-form');
    const proxyInput = $('#proxy-input');
    if (proxyInput && !proxyInput.value) proxyInput.value = loadProxy();
    if (key) {
      // ключ уже сохранён — форму прячем за «Изменить»
      form.hidden = form.dataset.open !== '1';
      $('#key-toggle').setAttribute('aria-expanded', form.dataset.open === '1' ? 'true' : 'false');
    } else {
      form.hidden = false;
      $('#key-toggle').setAttribute('aria-expanded', 'true');
    }
  }

  async function refreshBalance({ silent } = {}) {
    if (!loadKey()) {
      setConnPill('Ключ не подключён', 'warn');
      setConnBalance('');
      return;
    }
    setConnPill('Проверяю ключ…');
    try {
      const client = await pickClient();
      const balance = await client.balance();
      const value = balance && (balance.balance ?? balance.credit ?? balance.available);
      setConnPill('Ключ подключён', 'ok');
      setConnBalance(value !== undefined && value !== null ? `баланс: ${value} кр` : 'баланс: см. platform.tripo3d.ai');
      if (!silent) setStatus('Ключ работает. Можно генерировать.', 'ok');
    } catch (err) {
      setConnPill('Ключ не работает', 'err');
      setConnBalance('');
      const msg = err && err.message ? err.message : String(err);
      if (!silent) setStatus(msg, 'err');
      else setKeyError(msg);
    }
  }

  function saveKeyFromForm() {
    const input = $('#key-input');
    const proxyInput = $('#proxy-input');
    const key = String(input.value || '').trim();
    const proxy = String(proxyInput && proxyInput.value || '').trim();
    setKeyError('');
    if (!key) { setKeyError('Пусто: вставь ключ tsk_… или нажми «Удалить».'); return; }
    if (!/^tsk_[A-Za-z0-9_-]{6,}$/.test(key)) {
      setKeyError('Ключ выглядит странно: ожидается tsk_… (скопируй на platform.tripo3d.ai → API Keys).');
      return;
    }
    if (proxy && !/^https:\/\/[^\s/$.?#].[^\s]*$/.test(proxy)) {
      setKeyError('Прокси должен быть https-URL, например https://xxx.supabase.co/functions/v1/ai3d');
      return;
    }
    if (!saveSetting(LS.key, key)) { setKeyError('localStorage недоступен (приватный режим?). Ключ не сохранён.'); return; }
    saveSetting(LS.proxy, proxy);
    saveSetting(LS.quality, ($('#quality-text') || {}).value || 'standard');
    input.value = '';
    $('#key-form').dataset.open = '0';
    refreshKeyForm();
    refreshBalance();
  }

  function clearKey() {
    saveSetting(LS.key, '');
    saveSetting(LS.proxy, '');
    $('#key-input').value = '';
    if ($('#proxy-input')) $('#proxy-input').value = '';
    setKeyError('');
    $('#key-form').dataset.open = '1';
    refreshKeyForm();
    setConnPill('Ключ не подключён', 'warn');
    setConnBalance('');
    setStatus('Ключ удалён из этого браузера.');
  }

  /* ---------------- прогресс ---------------- */
  function showProgress(show) {
    $('#progress').hidden = !show;
  }
  function setProgressStage(text, fraction) {
    $('#progress-stage').textContent = text;
    $('#progress-bar').style.width = `${Math.max(2, Math.min(100, Math.round((fraction || 0) * 100)))}%`;
  }
  function startProgressTimer() {
    stopProgressTimer();
    state.progressStarted = Date.now();
    const tick = () => {
      const s = Math.round((Date.now() - state.progressStarted) / 1000);
      $('#progress-time').textContent = `${s} с`;
    };
    tick();
    state.progressTimer = setInterval(tick, 500);
  }
  function stopProgressTimer() {
    if (state.progressTimer) clearInterval(state.progressTimer);
    state.progressTimer = null;
  }

  /* ---------------- скачивание результата ---------------- */
  function triggerDownload(filename, blobUrl, mime) {
    const a = document.createElement('a');
    a.href = blobUrl;
    a.download = filename;
    document.body.appendChild(a);
    a.click();
    a.remove();
  }

  async function downloadGlb() {
    if (!state.lastGlbUrl) { setStatus('Сначала создай модель.', 'err'); return; }
    try {
      const res = await fetch(state.lastGlbUrl);
      if (!res.ok) throw new Error('HTTP ' + res.status);
      const blob = await res.blob();
      const url = URL.createObjectURL(blob);
      triggerDownload(state.lastName + '.glb', url, 'model/gltf-binary');
      setTimeout(() => URL.revokeObjectURL(url), 4000);
      setStatus('Файл ' + state.lastName + '.glb скачан.', 'ok');
    } catch (err) {
      // CDN Tripo может не отдавать файл браузеру напрямую — открываем ссылку как есть
      console.warn('blob-загрузка не вышла, открываю напрямую', err);
      const a = document.createElement('a');
      a.href = state.lastGlbUrl;
      a.download = state.lastName + '.glb';
      a.target = '_blank';
      a.rel = 'noopener';
      document.body.appendChild(a);
      a.click();
      a.remove();
      setStatus('Открыл модель напрямую в новой вкладке — сохрани файл оттуда.', 'ok');
    }
  }

  /* ---------------- показ результата ---------------- */
  async function showModelResult({ modelUrl, renderUrl, name, credits, triCount }) {
    state.lastGlbUrl = modelUrl || '';
    state.lastRenderUrl = renderUrl || '';
    state.lastName = safeName(name);
    $('#stat-name').textContent = name;
    $('#stat-source').textContent = 'Tripo3D v3.1';
    $('#stat-tris').textContent = triCount ? String(triCount) : '—';
    $('#stat-credits').textContent = (credits === null || credits === undefined) ? '—' : String(credits);
    const renderLink = $('#download-render');
    if (renderUrl) { renderLink.href = renderUrl; renderLink.hidden = false; } else { renderLink.hidden = true; }
    $('#result').hidden = false;
    $('#result').scrollIntoView({ behavior: 'smooth', block: 'nearest' });
  }

  async function ensureViewer() {
    if (state.viewer) return state.viewer;
    const wrap = $('#viewer-wrap');
    if (!window.AI3DViewer) throw new Error('viewer.js не загрузился');
    state.viewer = window.AI3DViewer.createViewer(wrap);
    return state.viewer;
  }

  async function finishGeneration({ client, taskId, name }) {
    setProgressStage('Ждём Tripo…', 0.05);
    const result = await client.waitForTask(taskId, {
      intervalMs: 2000,
      timeoutMs: 5 * 60 * 1000,
      onProgress(statusValue, progress) {
        const stage = statusValue === 'queued' ? 'В очереди Tripo…' : `Генерируется… ${progress}%`;
        setProgressStage(stage, Math.max(0.05, progress / 100));
      },
    });
    const output = result.output || {};
    const modelUrl = output.model_url || output.model || output.glb_url || '';
    if (!modelUrl) throw new Error('Tripo вернул success, но без model_url — загляни в задачу ' + taskId);
    const renderUrl = output.rendered_image_url || output.rendered_image || output.front_view_url || '';

    setProgressStage('Скачиваю .GLB…', 0.97);
    let triCount = 0;
    try {
      const res = await fetch(modelUrl);
      if (!res.ok) throw new Error('HTTP ' + res.status);
      const buf = await res.arrayBuffer();
      const viewer = await ensureViewer();
      triCount = await viewer.loadFromArrayBuffer(buf);
    } catch (err) {
      console.error('просмотр GLB не удался', err);
      // Результат всё равно есть: дадим скачать по прямой ссылке
      const wrap = $('#viewer-wrap');
      if (wrap) {
        wrap.innerHTML = '<p class="viewer-fallback">Просмотр не загрузился (браузер не достал файл с CDN Tripo).<br>Скачай .GLB кнопкой справа — файл полностью валиден.</p>';
      }
    }
    await showModelResult({ modelUrl, renderUrl, name, credits: result.credits, triCount });
    setProgressStage('Готово ✓', 1);
    setStatus('Готово. .GLB с PBR-текстурами — справа.', 'ok');
    stopProgressTimer();
    setTimeout(() => showProgress(false), 1200);
  }

  function requireKey() {
    const key = loadKey();
    if (!key) {
      setStatus('Сначала вставь бесплатный ключ Tripo3D — поле выше, инструкция ниже.', 'err');
      const form = $('#key-form');
      if (form) form.dataset.open = '1';
      refreshKeyForm();
      $('#key-input').focus();
      return false;
    }
    return true;
  }

  /* ---------------- текст → 3D ---------------- */
  async function makeFromText() {
    if (state.busy) return;
    const input = $('#prompt');
    const name = input.value.trim();
    if (!name) { setStatus('Опиши объект — например «красный внедорожник» или «башня-маяк».', 'err'); return; }
    if (!requireKey()) return;
    const quality = ($('#quality-text') || {}).value || 'standard';
    setBusy(true, 'Отправляю задачу в Tripo…');
    showProgress(true); startProgressTimer();
    setProgressStage('Создаю задачу…', 0.02);
    try {
      const client = await pickClient();
      const taskId = await client.createTextToModel({ prompt: name, textureQuality: quality });
      await finishGeneration({ client, taskId, name });
    } catch (err) {
      console.error(err);
      stopProgressTimer();
      showProgress(false);
      setStatus(err && err.message ? err.message : String(err), 'err');
    } finally {
      setBusy(false);
    }
  }

  /* ---------------- фото → 3D ---------------- */
  function formatBytes(n) {
    if (n > 1024 * 1024) return (n / 1024 / 1024).toFixed(1) + ' МБ';
    return Math.max(1, Math.round(n / 1024)) + ' КБ';
  }

  async function makeFromPhoto() {
    if (state.busy) return;
    const input = $('#photo-input');
    const file = input.files && input.files[0];
    if (!file) { setStatus('Выбери фото предмета (PNG / JPEG / WebP).', 'err'); return; }
    if (file.size > 20 * 1024 * 1024) { setStatus(`Фото ${formatBytes(file.size)} — лимит Tripo 20 МБ.`, 'err'); return; }
    if (!requireKey()) return;
    const quality = ($('#quality-photo') || {}).value || 'standard';
    setBusy(true, 'Загружаю фото в Tripo…');
    showProgress(true); startProgressTimer();
    setProgressStage('Загружаю фото…', 0.02);
    try {
      const client = await pickClient();
      const uploaded = await client.uploadImage(file, file.name);
      const fileToken = uploaded && (uploaded.file_token || uploaded.token);
      if (!fileToken) throw new Error('Tripo не вернул file_token для фото');
      setProgressStage('Фото принято, создаю задачу…', 0.05);
      const taskId = await client.createImageToModel({ fileToken, textureQuality: quality });
      await finishGeneration({ client, taskId, name: file.name.replace(/\.[^.]+$/, '') || 'photo-model' });
    } catch (err) {
      console.error(err);
      stopProgressTimer();
      showProgress(false);
      setStatus(err && err.message ? err.message : String(err), 'err');
    } finally {
      setBusy(false);
    }
  }

  /* ============================================================
     Офлайн-черновик (RatCore) — НЕ нейросеть и без текстур
     ============================================================ */
  function bootEngine() {
    return new Promise((resolve, reject) => {
      if (!window.GamesEngine) { reject(new Error('shared/engine.js не загрузился')); return; }
      GamesEngine.ready().then((rc) => {
        try {
          state.engine = rc.createEngine({ packs: ['pack:ai-team'], seed: 2026 });
          resolve(state.engine);
        } catch (err) {
          try { state.engine = rc.createEngine({}); resolve(state.engine); }
          catch (err2) { reject(err2); }
        }
      }).catch(reject);
    });
  }
  const engineTools = () => {
    if (!state.engine || !state.engine.tools) throw new Error('Движок не готов');
    return state.engine.tools;
  };
  function firstError(res) {
    const e = res && res.error;
    if (!e) return 'неизвестная ошибка';
    return `${e.code || ''} ${e.message || ''}`.trim() + (e.autoFixHint ? ` — ${e.autoFixHint}` : '');
  }

  async function makeOfflineDraft() {
    if (state.busy) return;
    const input = $('#off-prompt');
    const name = input.value.trim();
    if (!name) { const el = $('#off-status'); if (el) { el.textContent = 'Впиши слово.'; el.classList.remove('ok'); } return; }
    const statusEl = $('#off-status');
    setBusy(true);
    if (statusEl) statusEl.textContent = 'Собираю черновик…';
    try {
      await bootEngine();
      const res = engineTools().build.auto({ name });
      if (!res || !res.ok) throw new Error(firstError(res));
      state.currentOffline = res.data;
      state.currentOfflineName = safeName(name);
      $('#off-downloads').hidden = false;
      if (statusEl) { statusEl.textContent = `Черновик «${name}» собран: ${state.currentOffline.triCount ?? '—'} треугольников. Это не нейросеть.`; statusEl.classList.add('ok'); }
    } catch (err) {
      console.error(err);
      if (statusEl) { statusEl.textContent = `Не получилось: ${err.message || err}`; statusEl.classList.remove('ok'); }
    } finally {
      setBusy(false);
    }
  }

  function downloadOffline(kind) {
    if (!state.currentOffline) return;
    try {
      const t = engineTools();
      const op = kind === 'gltf' ? 'exportGltf' : 'exportObj';
      const res = t.engine.call({ engine: 'threejs', op, args: { mesh: state.currentOffline, name: state.currentOfflineName } });
      if (!res || !res.ok) throw new Error(firstError(res));
      const out = res.data || {};
      const blob = new Blob([out.text || ''], { type: kind === 'gltf' ? 'model/gltf+json' : 'model/obj' });
      const url = URL.createObjectURL(blob);
      triggerDownload(`${state.currentOfflineName}.${kind === 'gltf' ? 'gltf' : 'obj'}`, url, blob.type);
      setTimeout(() => URL.revokeObjectURL(url), 4000);
    } catch (err) {
      console.error(err);
      const statusEl = $('#off-status');
      if (statusEl) statusEl.textContent = `Скачивание не удалось: ${err.message || err}`;
    }
  }

  /* ---------------- вкладки ---------------- */
  function activateTab(which) {
    const isText = which === 'text';
    $('#tab-btn-text').classList.toggle('is-active', isText);
    $('#tab-btn-photo').classList.toggle('is-active', !isText);
    $('#tab-btn-text').setAttribute('aria-selected', String(isText));
    $('#tab-btn-photo').setAttribute('aria-selected', String(!isText));
    $('#tab-text').hidden = !isText;
    $('#tab-photo').hidden = isText;
  }

  /* ---------------- старт ---------------- */
  function init() {
    $('#tab-btn-text').addEventListener('click', () => activateTab('text'));
    $('#tab-btn-photo').addEventListener('click', () => activateTab('photo'));
    $('#make-text').addEventListener('click', makeFromText);
    $('#prompt').addEventListener('keydown', (event) => { if (event.key === 'Enter') makeFromText(); });
    $('#make-photo').addEventListener('click', makeFromPhoto);
    $('#photo-input').addEventListener('change', () => {
      const file = $('#photo-input').files && $('#photo-input').files[0];
      $('#photo-name').textContent = file ? `${file.name} · ${formatBytes(file.size)}` : '';
      $('#photo-drop-text').innerHTML = file
        ? '<b>Фото выбрано</b><br>Нажми «Создать из фото»'
        : '<b>Выбери одно фото</b><br>PNG · JPEG · WebP, до 20 МБ, от 256×256 px';
    });

    $('#key-form').addEventListener('submit', (event) => {
      event.preventDefault();
      saveKeyFromForm();
    });
    $('#key-clear').addEventListener('click', clearKey);
    $('#key-check').addEventListener('click', () => refreshBalance({ silent: false }));
    $('#key-toggle').addEventListener('click', () => {
      const form = $('#key-form');
      form.dataset.open = form.dataset.open === '1' ? '0' : '1';
      refreshKeyForm();
    });

    $('#download-glb').addEventListener('click', downloadGlb);
    $('#btn-reset-view').addEventListener('click', () => { if (state.viewer) state.viewer.resetView(); });

    $('#off-make').addEventListener('click', makeOfflineDraft);
    $('#off-prompt').addEventListener('keydown', (event) => { if (event.key === 'Enter') makeOfflineDraft(); });
    $('#off-gltf').addEventListener('click', () => downloadOffline('gltf'));
    $('#off-obj').addEventListener('click', () => downloadOffline('obj'));

    // восстановить сохранённые настройки
    const savedQuality = (storage() && storage().getItem(LS.quality)) || 'standard';
    for (const sel of ['#quality-text', '#quality-photo']) {
      const select = $(sel);
      if (select) select.value = savedQuality;
    }
    refreshKeyForm();
    refreshBalance({ silent: true });
    if (loadKey()) setStatus('Ключ подключён. Опиши объект или загрузи фото.', 'ok');
  }

  init();
})();
