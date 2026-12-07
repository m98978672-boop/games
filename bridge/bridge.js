/* ============================================================
   МОСТ — телефон ↔ ИИ (bridge/bridge.js)
   «Гуморальная система»: команды «плавают в крови» (таблица
   bridge_messages в бесплатном Supabase), страница на телефоне
   сама их подхватывает и показывает с кнопками. Ничего не
   выполняется без нажатия владельца. Отчёты = статус done/rejected.
   ============================================================ */
(function () {
  'use strict';

  var SUPABASE_URL = 'https://cuhfnzgytndyntpbnbda.supabase.co';
  var PUBLISHABLE_KEY = 'sb_publishable_e_wAa_4GG_81zYOcpGE1-A_j6iNnoKn'; // publishable: только чтение команд + отметка статуса (RLS)
  var POLL_MS = 6000;

  var rest = SUPABASE_URL + '/rest/v1/bridge_messages';

  function headers() {
    return { 'apikey': PUBLISHABLE_KEY, 'Authorization': 'Bearer ' + PUBLISHABLE_KEY, 'Content-Type': 'application/json' };
  }

  function safeHttpUrl(u) {
    try { var p = new URL(u); return (p.protocol === 'https:' || p.protocol === 'http:') ? p.href : null; }
    catch (e) { return null; }
  }

  function timeAgo(iso) {
    var s = Math.max(0, Math.floor((Date.now() - new Date(iso).getTime()) / 1000));
    if (s < 60) return s + ' с назад';
    var m = Math.floor(s / 60);
    if (m < 60) return m + ' мин назад';
    var h = Math.floor(m / 60);
    if (h < 24) return h + ' ч назад';
    return Math.floor(h / 24) + ' д назад';
  }

  var ICONS = { pending: '◌', done: '✓', rejected: '✕' };
  var KIND_LABEL = { note: 'Записка', link: 'Ссылка', download: 'Файл', copy: 'Текст' };

  var lastSeenPending = 0;
  var pollTimer = null;

  function $(id) { return document.getElementById(id); }

  function setBlood(text, state) {
    $('blood-text').textContent = text;
    var dot = $('blood-dot');
    dot.dataset.state = state; // ok | warn | off
  }

  async function fetchMessages(status) {
    var url = rest + '?status=eq.' + encodeURIComponent(status) + '&order=created_at.asc&limit=20';
    var resp = await fetch(url, { headers: headers() });
    if (!resp.ok) throw new Error('HTTP ' + resp.status);
    return resp.json();
  }

  async function patchMessage(id, fields) {
    var resp = await fetch(rest + '?id=eq.' + encodeURIComponent(id), {
      method: 'PATCH',
      headers: Object.assign(headers(), { 'Prefer': 'return=minimal' }),
      body: JSON.stringify(fields),
    });
    if (!resp.ok) throw new Error('HTTP ' + resp.status);
  }

  function actionLabel(kind) {
    return { note: 'Принял ✓', link: 'Открыть ↗', download: 'Скачать ⬇', copy: 'Копировать' }[kind] || 'Выполнить';
  }

  async function perform(msg) {
    var result = 'готово';
    if (msg.kind === 'link') {
      var url = safeHttpUrl(msg.action_url || '');
      if (!url) return { ok: false, result: 'адрес отклонён (только http/https)' };
      window.open(url, '_blank', 'noopener');
      result = 'ссылка открыта';
    } else if (msg.kind === 'download') {
      var dl = safeHttpUrl(msg.action_url || '');
      if (!dl) return { ok: false, result: 'адрес отклонён (только http/https)' };
      var a = document.createElement('a');
      a.href = dl;
      a.download = (msg.payload && msg.payload.filename) || 'file';
      a.rel = 'noopener';
      document.body.appendChild(a);
      a.click();
      a.remove();
      result = 'скачивание начато';
    } else if (msg.kind === 'copy') {
      var text = (msg.payload && msg.payload.text) || msg.body || '';
      try {
        await navigator.clipboard.writeText(text);
        result = 'текст скопирован';
      } catch (e) {
        var ta = document.createElement('textarea');
        ta.value = text;
        document.body.appendChild(ta);
        ta.select();
        var copied = false;
        try { copied = document.execCommand('copy'); } catch (e2) { copied = false; }
        ta.remove();
        result = copied ? 'текст скопирован' : 'не удалось скопировать — открой карточку и выдели текст вручную';
      }
    } else { // note
      result = 'принято';
    }
    return { ok: true, result: result };
  }

  function cardHtml(msg) {
    var card = document.createElement('article');
    card.className = 'cmd-card';
    card.dataset.id = msg.id;

    var top = document.createElement('div');
    top.className = 'cmd-top';
    var badge = document.createElement('span');
    badge.className = 'cmd-kind';
    badge.textContent = KIND_LABEL[msg.kind] || msg.kind;
    var time = document.createElement('time');
    time.className = 'cmd-time';
    time.textContent = timeAgo(msg.created_at);
    top.appendChild(badge);
    top.appendChild(time);
    card.appendChild(top);

    var h = document.createElement('h2');
    h.className = 'cmd-title';
    h.textContent = msg.title;
    card.appendChild(h);

    if (msg.body) {
      var p = document.createElement('p');
      p.className = 'cmd-body';
      p.textContent = msg.body;
      card.appendChild(p);
    }
    if (msg.kind === 'link' || msg.kind === 'download') {
      var url = document.createElement('code');
      url.className = 'cmd-url';
      url.textContent = msg.action_url || '';
      card.appendChild(url);
    }

    var row = document.createElement('div');
    row.className = 'cmd-actions';
    var go = document.createElement('button');
    go.className = 'cmd-btn cmd-btn-primary';
    go.type = 'button';
    go.textContent = actionLabel(msg.kind);
    go.addEventListener('click', function () { decide(msg, go); });
    var no = document.createElement('button');
    no.className = 'cmd-btn cmd-btn-ghost';
    no.type = 'button';
    no.textContent = 'Отклонить';
    no.addEventListener('click', function () { reject(msg, no); });
    row.appendChild(go);
    row.appendChild(no);
    card.appendChild(row);
    return card;
  }

  async function decide(msg, btn) {
    btn.disabled = true;
    var prev = btn.textContent;
    btn.textContent = 'Делаю…';
    try {
      var outcome = await perform(msg);
      await patchMessage(msg.id, {
        status: 'done',
        result: outcome.result,
        decided_at: new Date().toISOString(),
      });
      await refresh();
    } catch (e) {
      btn.disabled = false;
      btn.textContent = prev;
      setBlood('Не вышло: ' + (e.message || e) + ' — попробуй ещё раз.', 'warn');
    }
  }

  async function reject(msg, btn) {
    btn.disabled = true;
    btn.textContent = 'Отклоняю…';
    try {
      await patchMessage(msg.id, { status: 'rejected', result: 'отклонено на телефоне', decided_at: new Date().toISOString() });
      await refresh();
    } catch (e) {
      btn.disabled = false;
      btn.textContent = 'Отклонить';
      setBlood('Не вышло: ' + (e.message || e), 'warn');
    }
  }

  function renderPending(list) {
    var box = $('pending');
    box.innerHTML = '';
    if (!list.length) {
      var empty = document.createElement('p');
      empty.className = 'empty';
      empty.textContent = 'В крови пусто. Когда я что-то пришлю — карточка появится здесь сама.';
      box.appendChild(empty);
      return;
    }
    for (var i = 0; i < list.length; i++) box.appendChild(cardHtml(list[i]));
  }

  function renderJournal(list) {
    var box = $('journal');
    box.innerHTML = '';
    for (var i = 0; i < list.length; i++) {
      var msg = list[i];
      var li = document.createElement('li');
      li.className = 'journal-item journal-' + msg.status;
      li.innerHTML = '';
      var icon = document.createElement('span');
      icon.className = 'journal-icon';
      icon.textContent = ICONS[msg.status] || '·';
      var what = document.createElement('span');
      what.className = 'journal-text';
      what.textContent = msg.title + (msg.result ? ' — ' + msg.result : '');
      var when = document.createElement('time');
      when.className = 'journal-time';
      when.textContent = timeAgo(msg.decided_at || msg.created_at);
      li.appendChild(icon);
      li.appendChild(what);
      li.appendChild(when);
      box.appendChild(li);
    }
    $('journal-empty').hidden = list.length !== 0;
  }

  async function refresh() {
    try {
      var pending = await fetchMessages('pending');
      var done = await fetchMessages('done');
      var rejected = await fetchMessages('rejected');
      var journal = done.concat(rejected)
        .sort(function (a, b) { return new Date(b.decided_at || b.created_at) - new Date(a.decided_at || a.created_at); })
        .slice(0, 15);
      renderPending(pending);
      renderJournal(journal);
      setBlood(pending.length ? ('В крови: ' + pending.length + ' ждут решения') : 'В крови пусто — всё принято', pending.length ? 'warn' : 'ok');

      if (pending.length > lastSeenPending && lastSeenPending !== 0 && typeof Notification !== 'undefined' && Notification.permission === 'granted' && document.hidden) {
        var newest = pending[pending.length - 1];
        try { new Notification('Мост', { body: 'Новая команда: ' + newest.title }); } catch (e) { /* политики телефона */ }
      }
      lastSeenPending = pending.length;
    } catch (e) {
      setBlood('Нет связи: ' + (e.message || e) + '. Проверь интернет на телефоне.', 'off');
    }
  }

  function startPolling() {
    if (pollTimer) clearInterval(pollTimer);
    pollTimer = setInterval(function () { if (!document.hidden) refresh(); }, POLL_MS);
  }

  function boot() {
    var check = $('check');
    if (check) check.addEventListener('click', refresh);

    var ask = $('notify');
    if (ask) ask.addEventListener('click', async function () {
      if (typeof Notification === 'undefined') { $('notify-state').textContent = 'Этот браузер не умеет уведомления.'; return; }
      var perm = await Notification.requestPermission();
      $('notify-state').textContent = perm === 'granted' ? 'Уведомления включены (пока страница открыта или установлена).' : 'Уведомления не разрешены — карточки всё равно будут ждать на странице.';
    });

    document.addEventListener('visibilitychange', function () { if (!document.hidden) refresh(); });

    // PWA: оболочка кэшируется, данные всегда из сети
    if ('serviceWorker' in navigator) {
      navigator.serviceWorker.register('sw.js').catch(function () { /* не критично */ });
    }

    refresh();
    startPolling();
  }

  window.Bridge = { refresh: refresh };
  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', boot);
  else boot();
})();
