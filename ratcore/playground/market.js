/* Витрина модов: браузерная часть. Работает и без сервера (тогда только
   проверка адреса и разбор вставленного текста), и с сервером витрины —
   тогда файл действительно скачивается и проверяется.

   Каждый шаг показывает, ЧТО именно происходит и на каком основании. Если
   что-то не так — говорит прямо, а не «ошибка загрузки». */
(function () {
  'use strict';

  const $ = (id) => document.getElementById(id);
  const engine = window.RatCore && window.RatCore.createEngine
    ? window.RatCore.createEngine({ packs: ['pack:ai-team'] })
    : null;
  const T = engine ? engine.tools : null;
  const state = { proposal: null, prepare: null, canFetch: false, cleanedText: null, fileName: 'file.txt' };

  function restart() {
    const box = $('linkResult');
    box.className = 'card hidden';
    $('fileReport').className = 'card hidden';
    $('verify').className = 'card hidden';
    $('final').className = 'card hidden';
    $('decideActions').style.display = 'none';
    state.prepare = null;
  }

  function say(text, kind) {
    const node = $('mode');
    node.textContent = text;
    node.className = `badge ${kind || ''}`;
  }

  function escapeHtml(s) {
    return String(s).replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
  }

  function list(items, cls) {
    if (!items || !items.length) return '';
    return `<ul class="list">${items.map((x) => `<li${cls ? ` class="${cls}"` : ''}>${escapeHtml(x)}</li>`).join('')}</ul>`;
  }

  // 1. Режим: есть ли сервер витрины
  async function detectServer() {
    try {
      const r = await fetch('./api/approved', { method: 'GET' });
      if (r.ok) {
        state.canFetch = true;
        say('сервер витрины на связи: файл можно скачать', 'live');
        return;
      }
    } catch (err) {
      void err;
    }
    state.canFetch = false;
    say('без сервера: адрес проверю, скачать не смогу', 'dead');
    $('fetch').title = 'Откройте страницу через dev-server.mjs: node ratcore/playground/dev-server.mjs';
  }

  // 2. Проверка адреса движком (локально, без сети)
  $('check').addEventListener('click', () => {
    restart();
    const url = $('url').value.trim();
    const kind = $('kind').value;
    const box = $('linkResult');
    box.className = 'card';
    if (!T) {
      box.innerHTML = '<h3>Движок не загрузился</h3><div class="note">Нет ratcore.bundle.js рядом со страницей.</div>';
      return;
    }
    let result;
    try {
      result = T.market.check({ url, kind });
    } catch (err) {
      box.innerHTML = `<h3>Ссылка не принята</h3><div class="status err">${escapeHtml(err.message)}</div>
        <div class="note">${escapeHtml(err.hint || '')}</div>`;
      $('fetch').disabled = true;
      return;
    }
    const r = result.data;
    const okCls = r.ok ? 'ok' : 'err';
    box.innerHTML = `
      <h3>${r.ok ? 'Адрес выглядит прилично' : 'С этим адресом есть проблемы'}</h3>
      <div class="tags">
        <span class="tag ${okCls}">${r.ok ? 'можно качать' : 'качать не стоит'}</span>
        <span class="tag">${escapeHtml(r.host)}</span>
        <span class="tag">${escapeHtml(r.file)}</span>
        ${r.ext ? `<span class="tag">${escapeHtml(r.ext)}</span>` : ''}
      </div>
      ${list(r.problems, 'err')}
      ${list(r.warnings, 'warn')}
      <div class="note">${escapeHtml(r.honesty)}</div>`;
    // Предложение уходит на сервер ТОЛЬКО когда человек нажал «Проверить».
    if (r.ok && state.canFetch) {
      $('fetch').disabled = false;
      fetch('./api/propose', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ url: r.url, kind }),
      }).catch(() => {});
    } else {
      $('fetch').disabled = true;
    }
  });

  // 3. Скачивание через сервер + разбор движком
  $('fetch').addEventListener('click', async () => {
    const url = $('url').value.trim();
    const kind = $('kind').value;
    const box = $('fileReport');
    box.className = 'card';
    box.innerHTML = '<h3>Скачиваю…</h3><div class="note">Сервер витрины забирает файл по подтверждённому адресу.</div>';
    $('fetch').disabled = true;
    let got;
    try {
      const resp = await fetch('./api/fetch', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ url }),
      });
      got = await resp.json();
    } catch (err) {
      box.innerHTML = `<h3>Не получилось</h3><div class="status err">${escapeHtml(err.message)}</div>`;
      $('fetch').disabled = false;
      return;
    }
    if (!got.ok) {
      box.innerHTML = `<h3>Файл не скачался</h3><div class="status err">${escapeHtml(got.error)}</div>
        <div class="note">Это не «повторяйте чаще»: причина названа выше.</div>`;
      $('fetch').disabled = false;
      return;
    }
    // base64 → байты без внешних функций
    const bin = atob(got.bytesBase64);
    const bytes = new Uint8Array(bin.length);
    for (let i = 0; i < bin.length; i++) bytes[i] = bin.charCodeAt(i);

    // Дальше — движок: он же и предложение заводит, и проверяет.
    const p = T.market.propose({ url, kind, reason: $('reason').value.trim() || '', proposedBy: 'ai' });
    state.proposal = p.data;
    const rec = T.market.receive({ id: p.data.id, bytes });

    if (!rec.data.accepted) {
      box.innerHTML = `<h3>Файл не принят</h3><div class="status err">${escapeHtml(rec.data.error)}</div>
        <div class="note">${escapeHtml(rec.data.hint || 'Файл не того формата или его нельзя разобрать — установка запрещена.')}</div>`;
      $('fetch').disabled = false;
      return;
    }
    state.prepare = rec.data;
    renderReport(rec.data, bytes, kind);
  });

  function renderReport(data, bytes, kind) {
    const p = data.prepared;
    const box = $('fileReport');
    const bits = [];
    bits.push(`<div class="kv">
      <span>Формат</span><span>${escapeHtml(p.format)}</span>
      <span>Размер</span><span>${p.bytes} Б</span>
      <span>Отпечаток</span><span><code>${escapeHtml(p.sha256.slice(0, 24))}…</code></span>
      <span>Что это</span><span>${kind === 'texture'
        ? `картинка ${p.image.width}×${p.image.height}`
        : escapeHtml(p.words.replace(/^модель: /, ''))}</span>
    </div>`);
    if (p.cleaned && p.cleaned.length) {
      bits.push('<div class="note">Что сделала очистка (файл не испорчен, входной не менялся):</div>');
      bits.push(list(p.cleaned));
    } else {
      bits.push('<div class="note">Скрытых символов, хвостов и исполняемых вставок не нашлось.</div>');
    }
    if (p.model && p.model.notes && p.model.notes.length) {
      bits.push('<div class="note">Замечания по модели:</div>');
      bits.push(list(p.model.notes, 'warn'));
    }
    if (p.preview && p.preview.base64) {
      bits.push(`<div class="preview"><img alt="Предпросмотр модели" src="data:image/png;base64,${p.preview.base64}"></div>`);
    } else if (kind === 'texture') {
      // Текстуру показываем как есть: это и есть файл.
      const b64 = btoa(String.fromCharCode.apply(null, bytes.subarray(0, Math.min(bytes.length, 400000))));
      bits.push(`<div class="preview"><img alt="Текстура" src="data:${p.format === 'jpeg' ? 'image/jpeg' : p.format === 'bmp' ? 'image/bmp' : 'image/png'};base64,${b64}"></div>`);
    }
    if (p.install && p.install.note) bits.push(list(p.install.note));
    bits.push(`<div class="note">${escapeHtml(p.honesty)}</div>`);
    box.innerHTML = `<h3>Разбор файла</h3>${bits.join('')}`;

    // Антивирус: что нашлось и почему это важно
    const scan = data.scan;
    const v = $('verify');
    v.className = 'card';
    const blocked = !scan.allowed;
    v.innerHTML = `
      <h3>${blocked ? 'Проверка не пропустила файл' : 'Проверка чистая'}</h3>
      <div class="tags">
        <span class="tag ${blocked ? 'err' : 'ok'}">вердикт: ${escapeHtml(scan.verdict)}</span>
        ${scan.rules.map((r) => `<span class="tag warn">${escapeHtml(r)}</span>`).join('')}
      </div>
      <div class="note">${blocked
        ? 'Опасное не запускается: файл можно сохранить и посмотреть, но установка запрещена.'
        : 'Опасного поведения не нашлось. Установка возможна — но только после вашего «да».'}</div>
      <div class="note">Отпечаток: <code>${escapeHtml((data.approvalToken || '').slice(0, 32))}…</code> — согласие будет привязано именно к нему.</div>`;
    $('decideActions').style.display = 'flex';
    $('approve').disabled = blocked;
    $('approve').title = blocked ? 'Файл не прошёл проверку: подтверждать нечего' : 'Установить этот файл';
  }

  // 4. Решение человека
  $('approve').addEventListener('click', () => {
    if (!state.prepare || !state.proposal) return;
    const box = $('final');
    box.className = 'card';
    try {
      // Токен берём из результата проверки: подменили файл — токен не подойдёт.
      T.market.approve({ id: state.proposal.id, token: state.prepare.approvalToken });
      const inst = T.market.install({ id: state.proposal.id });
      const target = inst.data.install.target;
      box.innerHTML = `<h3>Подтверждено и готово к установке</h3>
        <div class="status ok">${escapeHtml(inst.data.words)}</div>
        <div class="kv"><span>Куда класть</span><span><code>${escapeHtml(target)}</code></span>
        <span>Что дальше</span><span>${escapeHtml((state.prepare.prepared.install.note || []).join(' '))}</span></div>
        <div class="note">Движок не записывает файлы сам: путь выше — для вашей папки игры. Так вы видите, что и куда попадает.</div>`;
      $('decideActions').style.display = 'none';
    } catch (err) {
      box.innerHTML = `<h3>Не вышло</h3><div class="status err">${escapeHtml(err.message)}</div>`;
    }
  });

  $('reject').addEventListener('click', () => {
    if (!state.proposal) return;
    T.market.reject({ id: state.proposal.id, why: 'человек отклонил на витрине' });
    const box = $('final');
    box.className = 'card';
    box.innerHTML = '<h3>Отклонено</h3><div class="status">Файл не будет установлен. Можно предложить другой адрес.</div>';
    $('decideActions').style.display = 'none';
  });

  // 5. Чистка текста прямо на странице
  $('doClean').addEventListener('click', () => {
    const text = $('cleanIn').value;
    const box = $('cleanReport');
    box.className = 'card';
    if (!T) {
      box.innerHTML = '<h3>Движок не загрузился</h3>';
      return;
    }
    const r = T.clean.file({ path: 'upload.txt', content: text });
    const d = r.data;
    state.cleanedText = d.base64 ? atob(d.base64) : '';
    $('downloadClean').disabled = !d.ok;
    box.innerHTML = `<h3>${d.canRun ? 'Очищено' : 'Очищено, но запускать нельзя'}</h3>
      <div class="tags"><span class="tag">${escapeHtml(d.encoding || 'текст')}</span>
      ${d.actions.map((a) => `<span class="tag ok">${escapeHtml(a)}</span>`).join('')}</div>
      ${d.dangerous.length ? `<div class="status err">Остались опасные возможности: ${d.dangerous.map(escapeHtml).join(', ')}. Их не вырезаем — вырезать значит сломать файл.</div>` : ''}
      <div class="note">${escapeHtml(d.why)}</div>
      <div class="note">Итоговый текст:</div>
      <textarea readonly>${escapeHtml(state.cleanedText)}</textarea>`;
  });

  $('downloadClean').addEventListener('click', () => {
    if (state.cleanedText == null) return;
    const blob = new Blob([state.cleanedText], { type: 'text/plain;charset=utf-8' });
    const a = document.createElement('a');
    a.href = URL.createObjectURL(blob);
    a.download = 'cleaned.txt';
    a.click();
    setTimeout(() => URL.revokeObjectURL(a.href), 4000);
  });

  detectServer();
})();

/* ───────── ИИ добавляет свой мод сам ─────────
   Тот же движок, что и в консоли: сборка → проверка песочницей → подключение.
   Страница ничего не решает за движок и не «обходит» его проверку. */
(function () {
  'use strict';
  const $ = (id) => document.getElementById(id);
  const engine = window.RatCore && window.RatCore.createEngine
    ? window.RatCore.createEngine({ packs: ['pack:ai-team', 'pack:mods'] })
    : null;
  const T = engine ? engine.tools : null;
  const esc = (s) => String(s).replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
  const state = { zipBase64: null, zipName: 'mod.zip' };

  function addButton() {
    if (!T || !T.addmod) return;
    $('aiAdd').addEventListener('click', () => {
      const name = $('aiName').value.trim() || 'my_town';
      const palette = $('aiPalette').value.trim() || '#8a5a2a';
      const blockCount = Math.max(0, Math.min(16, Number($('aiBlocks').value) || 0));
      const blocks = [];
      for (let i = 0; i < blockCount; i++) blocks.push({ name: `block_${i}`, from: [0, 0, 0], to: [16, 16, 16] });
      const box = $('aiReport');
      box.className = 'card';
      const r = T.addmod.add({
        target: 'engine',
        name,
        texturePattern: ['AAAA', 'ABBA', 'ABBA', 'AAAA'],
        palette: { A: palette, B: '#2b1c0e' },
        blockModels: blocks,
        rules: ['allow build', 'allow move'],
      });
      if (!r.ok) {
        box.innerHTML = `<h3>Не добавлено</h3><div class="status err">${esc(r.error && r.error.message)}</div>`;
        return;
      }
      const d = r.data;
      const verdict = d.added
        ? `<div class="status ok">${esc(d.words)}</div>`
        : `<div class="status err">${esc(d.words)}</div>`;
      box.innerHTML = `<h3>${d.added ? 'Мод подключён' : 'Мод собран, но не подключён'}</h3>
        ${verdict}
        <div class="kv">
          <span>Имя</span><span>${esc(d.built ? d.built.modId : name)}</span>
          <span>Файл</span><span><code>${esc(d.packed ? d.packed.fileName : '—')}</code></span>
          <span>Размер</span><span>${d.packed ? d.packed.packageBytes + ' Б' : '—'}</span>
          <span>Квота</span><span>${d.mounted ? d.mounted.quotaPct + '% CPU' : '—'}</span>
        </div>
        ${d.why ? `<div class="note">${esc(d.why)}</div>` : ''}
        ${d.honesty ? `<div class="note">${esc(d.honesty)}</div>` : ''}`;
    });

    $('aiMc').addEventListener('click', () => {
      const name = ($('aiName').value.trim() || 'my_town').toLowerCase().replace(/[^a-z0-9_.-]/g, '_');
      const palette = $('aiPalette').value.trim() || '#8a5a2a';
      const box = $('aiReport');
      box.className = 'card';
      const r = T.addmod.minecraft({
        name,
        version: '1.21.4',
        textures: [{ pattern: ['AAAA', 'ABBA', 'ABBA', 'AAAA'], palette: { A: palette, B: '#2b1c0e' } }],
        blocks: [{ from: [0, 0, 0], to: [16, 16, 16] }],
        functions: [{ name: 'hello', commands: ['say привет from ' + name] }],
      });
      if (!r.ok) {
        box.innerHTML = `<h3>Не собралось</h3><div class="status err">${esc(r.error && r.error.message)}</div>`;
        return;
      }
      const d = r.data;
      state.zipBase64 = d.zip.base64;
      state.zipName = `${d.name}.zip`;
      $('aiDownload').style.display = 'flex';
      box.innerHTML = `<h3>Мод для Minecraft собран</h3>
        <div class="status ${d.zip.verified ? 'ok' : 'err'}">${esc(d.zip.words)} · ${esc(d.zip.checks)}</div>
        <div class="kv">
          <span>Версия</span><span>${esc(d.version)} · pack_format ${d.packFormat.resourcepack} (ресурспак) / ${d.packFormat.datapack} (датапак)</span>
          <span>Файлов</span><span>${d.plan.files.length} · ${esc(d.plan.words)}</span>
        </div>
        <div class="note">Куда класть (план раскладки):</div>
        <ul class="list">${d.plan.files.slice(0, 8).map((f) => `<li><code>${esc(f.path)}</code></li>`).join('')}${d.plan.files.length > 8 ? '<li>…</li>' : ''}</ul>
        <div class="note">${d.plan.steps.map(esc).join(' ')}</div>
        <div class="note">${esc(d.honesty)}</div>`;
    });

    $('downloadZip').addEventListener('click', () => {
      if (!state.zipBase64) return;
      const bin = atob(state.zipBase64);
      const bytes = new Uint8Array(bin.length);
      for (let i = 0; i < bin.length; i++) bytes[i] = bin.charCodeAt(i);
      const a = document.createElement('a');
      a.href = URL.createObjectURL(new Blob([bytes], { type: 'application/zip' }));
      a.download = state.zipName;
      a.click();
      setTimeout(() => URL.revokeObjectURL(a.href), 5000);
    });
  }

  addButton();
})();
