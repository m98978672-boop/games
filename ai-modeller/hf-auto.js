/* ============================================================
   3DМОДЕЛЕР — «одна кнопка» для Hunyuan3D-2 (hf-auto.js, классический)
   Нажал кнопку → предупреждение → выбрал фото → ВСЁ САМО:
   загрузка в открытый Space Tencent на Hugging Face → очередь на
   бесплатном GPU → ожидание → .GLB скачивается в браузер.
   Без ключей, аккаунта, карт и ручных действий внутри окна.
   Реализовано поверх публичного Gradio API Space'а
   (tencent/Hunyuan3D-2): /gradio_api/upload → /gradio_api/call/
   generation_all → SSE-поток → файл по url из ответа.
   Если API изменится или очередь упадёт — ошибка + запасной путь
   (живое окно на этой странице / ссылка в новой вкладке).
   ============================================================ */
(function () {
  'use strict';

  var SPACE = 'https://tencent-hunyuan3d-2-1.hf.space'; // живой Space 2.1 (у 2.0 — 404) // канонический API Space (huggingface.co/spaces/…/gradio_api на upload отвечает 404)
  var SPACE_PAGE = 'https://huggingface.co/spaces/tencent/Hunyuan3D-2.1'; // страница для iframe/запасных ссылок
  var API = SPACE + '/gradio_api';
  var DIRECT_API = 'shape_generation'; // texture-путь (generation_all) на Space мёртв (texgen_worker не назначается)
  var RELAY = 'https://cuhfnzgytndyntpbnbda.supabase.co/functions/v1/hf3d'; // наш ретранслятор: HF недоступен в некоторых сетях
  var MAX_WAIT_MS = 12 * 60 * 1000; // 12 минут — очередь на бесплатном GPU бывает долгой

  var $ = function (id) { return document.getElementById(id); };
  var running = false;
  var timer = null;

  function setStatus(text, isError) {
    var el = $('auto-status');
    if (!el) return;
    el.hidden = false;
    el.textContent = text;
    el.classList.toggle('auto-status--error', !!isError);
  }

  function clearStatusLink() {
    var el = $('auto-status');
    if (el) { el.hidden = true; el.textContent = ''; el.classList.remove('auto-status--error'); }
  }

  function setStage(text, showTime) {
    var wrap = $('auto-progress');
    if (wrap) wrap.hidden = false;
    var stage = $('auto-stage');
    if (stage) stage.textContent = text;
    if (!showTime && timer) { clearInterval(timer); timer = null; }
  }

  function hideProgress() {
    var wrap = $('auto-progress');
    if (wrap) wrap.hidden = true;
    if (timer) { clearInterval(timer); timer = null; }
  }

  function startElapsed() {
    var t0 = Date.now();
    var timeEl = $('auto-time');
    if (timer) clearInterval(timer);
    timer = setInterval(function () {
      if (timeEl) timeEl.textContent = Math.round((Date.now() - t0) / 1000) + ' с';
    }, 1000);
  }

  /* ---------- чтение SSE-потока вызова ---------- */
  function readAll(resp) {
    if (resp && typeof resp.text === 'function') return resp.text();
    var reader = resp.body.getReader();
    var dec = new TextDecoder();
    var out = '';
    var step = function () {
      return reader.read().then(function (r) {
        if (r.done) return out;
        out += dec.decode(r.value, { stream: true });
        return step();
      });
    };
    return step();
  }

  function parseComplete(text) {
    var idx = text.lastIndexOf('event: complete');
    if (idx === -1) {
      var errIdx = text.lastIndexOf('event: error');
      if (errIdx !== -1) {
        var seg = text.slice(errIdx);
        var mErr = seg.match(/data:\s*(.+)/);
        throw new Error('Space вернул ошибку: ' + (mErr ? mErr[1].trim().slice(0, 200) : 'неизвестная'));
      }
      throw new Error('поток ответа оборвался до готовности (очередь переполнена или Space спит)');
    }
    var m = text.slice(idx).match(/data:\s*([\s\S]*)/);
    if (!m) throw new Error('не удалось разобрать ответ Space');
    return JSON.parse(m[1].trim());
  }

  /* ---------- скачивание результата ---------- */
  function saveBlob(blob, name) {
    var url = URL.createObjectURL(blob);
    var a = document.createElement('a');
    a.href = url;
    a.download = name;
    document.body.appendChild(a);
    a.click();
    a.remove();
    setTimeout(function () { URL.revokeObjectURL(url); }, 4000);
  }

  function resolveFileUrl(v) {
    if (!v) return null;
    if (typeof v === 'string') return v.indexOf('http') === 0 ? v : API + '/file=' + encodeURIComponent(v);
    var url = v.url || v.path || (v.name && (API + '/file=' + encodeURIComponent(v.path || v.name)));
    if (url && /^https?:\/\//.test(url)) return url;
    if (url) return API + '/file=' + encodeURIComponent(String(url).replace(/^\//, ''));
    return null;
  }

  /* ---------- фото телефона → ≤1536px JPEG ---------- */
  function downscaleImage(file) {
    return new Promise(function (resolve) {
      try {
        var img = new Image();
        var url = URL.createObjectURL(file);
        img.onload = function () {
          try {
            var max = 1536;
            var scale = Math.min(1, max / Math.max(img.width, img.height));
            if (scale >= 1 && file.type === 'image/jpeg') { URL.revokeObjectURL(url); resolve(file); return; }
            var canvas = document.createElement('canvas');
            canvas.width = Math.max(1, Math.round(img.width * scale));
            canvas.height = Math.max(1, Math.round(img.height * scale));
            canvas.getContext('2d').drawImage(img, 0, 0, canvas.width, canvas.height);
            URL.revokeObjectURL(url);
            canvas.toBlob(function (blob) { resolve(blob || file); }, 'image/jpeg', 0.9);
          } catch (e) { URL.revokeObjectURL(url); resolve(file); }
        };
        img.onerror = function () { URL.revokeObjectURL(url); resolve(file); };
        img.src = url;
      } catch (e) { resolve(file); }
    });
  }

  async function blobToBase64(blob) {
    var bytes = new Uint8Array(await blob.arrayBuffer());
    var binary = '';
    var CHUNK = 0x8000; // fromCharCode со стеком не дружит — кусками
    for (var i = 0; i < bytes.length; i += CHUNK) {
      binary += String.fromCharCode.apply(null, bytes.subarray(i, Math.min(i + CHUNK, bytes.length)));
    }
    return btoa(binary);
  }

  /* ---------- ретранслятор: HF закрыт в этой сети ---------- */
  async function relayGenerate(blob) {
    var b64 = await blobToBase64(blob);
    var resp = await fetch(RELAY, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ action: 'generate', filename: 'photo.jpg', contentType: 'image/jpeg', dataBase64: b64 }),
    });
    var data = await resp.json().catch(function () { return null; });
    if (!resp.ok || !data || !data.ok) throw new Error((data && data.error) || ('ретранслятор ответил HTTP ' + resp.status));
    return { event_id: data.event_id, upstream: data.upstream || null, api: data.api || null, fileIndex: (typeof data.fileIndex === 'number' ? data.fileIndex : 0) };
  }

  async function relayWait(eventId, upstream, api) {
    var resp = await fetch(RELAY, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ action: 'wait', event_id: eventId, upstream: upstream || undefined, api: api || undefined }),
    });
    var data = await resp.json().catch(function () { return null; });
    if (!resp.ok || !data) throw new Error('ретранслятор вернул HTTP ' + resp.status);
    if (data.ok === false) throw new Error(data.error || 'ретранслятор упал');
    return data;
  }

  async function relayDownload(fileVal) {
    var target = fileVal;
    if (fileVal && typeof fileVal === 'object') target = fileVal.url || fileVal.path || null;
    if (!target) throw new Error('в ответе нет файла');
    var resp = await fetch(RELAY, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ action: 'file', path: target }),
    });
    if (!resp.ok) {
      var data = await resp.json().catch(function () { return null; });
      throw new Error((data && data.error) || ('файл не скачался (HTTP ' + resp.status + ')'));
    }
    return resp.blob();
  }

  /* ---------- основной конвейер ---------- */
  async function runPipeline(file) {
    setStage('Готовлю фото…', true);
    var photo = await downscaleImage(file);
    try {
      return await directPipeline(photo, file);
    } catch (err) {
      // Любое падение прямого пути (сеть, 404, 5xx, изменившийся API Space) — тот же путь, но через наш ретранслятор
      setStage('Прямой путь не сработал (' + String((err && err.message) || err).slice(0, 80) + ') — иду через наш канал…', true);
      return await relayPipeline(photo);
    }
  }

  async function relayPipeline(photo) {
    var t0 = Date.now();
    startElapsed();
    setStage('Загружаю фото через наш канал…', true);
    var gen = await relayGenerate(photo);
    var eventId = gen.event_id, upstream = gen.upstream, api = gen.api, fileIndex = gen.fileIndex || 0;

    setStage('В очереди на бесплатном GPU… (обычно 1–5 минут)', true);
    var outputs = null;
    for (;;) {
      if (Date.now() - t0 > MAX_WAIT_MS) throw new Error('ожидание превысило 12 минут — очередь бесплатного GPU переполнена');
      var r = await relayWait(eventId, upstream, api);
      if (r.upstream) upstream = r.upstream;
      if (r.done) { outputs = r.outputs; break; }
      await new Promise(function (r2) { setTimeout(r2, 800); });
    }

    var fileVal = outputs && (outputs[fileIndex] !== undefined ? outputs[fileIndex] : (outputs[0] || outputs[1]));
    setStage('Скачиваю .GLB через наш канал…', true);
    var blob = await relayDownload(fileVal);
    saveBlob(blob, 'hunyuan3d.glb');
    hideProgress();
    setStatus('Готово ✓ .GLB скачан (белая модель без текстуры — текстурная стадия на бесплатном Space отключена; текстуру добавь в Blender или на 3d.hunyuan.tencent.com).', false);
  }

  async function directPipeline(photo, originalFile) {
    var t0 = Date.now();
    setStage('Загружаю фото в Hunyuan3D-2…', true);
    startElapsed();

    // 1) загрузка файла в Space
    var uploadResp = await fetch(API + '/upload', { method: 'POST', body: (function () {
      var fd = new FormData();
      fd.append('files', photo, 'photo.jpg');
      return fd;
    })() });
    if (!uploadResp.ok) throw new Error('загрузка фото отклонена (HTTP ' + uploadResp.status + ')');
    var uploaded = await uploadResp.json();
    var serverPath = Array.isArray(uploaded) ? uploaded[0] : (uploaded && uploaded.path) || (uploaded && uploaded.url);
    if (!serverPath) throw new Error('Space не вернул путь к файлу');

    // 2) запуск генерации (Turbo, фон убираем, зерно случайное — как в Space по умолчанию)
    setStage('В очереди на бесплатном GPU… (обычно 1–5 минут)', true);
    var callResp = await fetch(API + '/call/' + DIRECT_API, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        data: [
          null,                                   // текстовый промпт — не нужен
          { path: serverPath, orig_name: 'photo.jpg', meta: { _type: 'gradio.ImageData' } },
          null, null, null, null,                 // мультиракурс — не используем
          5,                                      // шаги (Turbo)
          5,                                      // guidance scale
          1234,                                   // seed (randomize_seed всё равно пересоздаст)
          256,                                    // octree resolution
          true,                                   // удалить фон
          8000,                                   // num_chunks
          true                                    // randomize seed
        ]
      })
    });
    if (!callResp.ok) throw new Error('Space отклонил запуск (HTTP ' + callResp.status + ')');
    var callJson = await callResp.json();
    var eventId = callJson.event_id;
    if (!eventId) throw new Error('Space не выдал event_id');

    // 3) ждём готовности (SSE), с жёстким лимитом 12 минут
    setStage('Нейросеть рисует твой 3D… (обычно 1–5 минут)', true);
    var pollResp = await fetch(API + '/call/' + DIRECT_API + '/' + eventId);
    if (!pollResp.ok) throw new Error('не удалось открыть поток результата (HTTP ' + pollResp.status + ')');

    var completeP = readAll(pollResp);
    var timeoutP = new Promise(function (_, reject) {
      setTimeout(function () { reject(new Error('ожидание превысило 12 минут — очередь бесплатного GPU переполнена')); }, MAX_WAIT_MS);
    });
    var text = await Promise.race([completeP, timeoutP]);
    if (Date.now() - t0 > MAX_WAIT_MS) throw new Error('ожидание превысило 12 минут');

    var outputs = parseComplete(text);
    // 4) достаём файл: shape_generation отдаёт [shape(.glb), html, stats, seed]
    var fileVal = outputs && (outputs[0] || outputs[1]);
    var url = resolveFileUrl(fileVal);
    if (!url) throw new Error('Space завершил, но файл не вернулся');

    // 5) скачиваем .GLB прямо в браузер
    setStage('Скачиваю .GLB…', true);
    try {
      var fileResp = await fetch(url);
      if (!fileResp.ok) throw new Error('HTTP ' + fileResp.status);
      var blob = await fileResp.blob();
      saveBlob(blob, 'hunyuan3d.glb');
      hideProgress();
      setStatus('Готово ✓ .GLB скачан (белая модель без текстуры — текстурная стадия на бесплатном Space отключена; текстуру добавь в Blender или на 3d.hunyuan.tencent.com).', false);
    } catch (e) {
      hideProgress();
      setStatus('Не смог скачать файл автоматически. Открой ссылку справа/ниже: ' + url, true);
      var el = $('auto-status');
      if (el) {
        var a = document.createElement('a');
        a.href = url;
        a.target = '_blank';
        a.rel = 'noopener';
        a.textContent = 'скачать .GLB ↗';
        a.className = 'auto-status-link';
        el.appendChild(a);
      }
    }
  }

  async function start(file) {
    if (running) return;
    running = true;
    var makeBtn = $('auto-make');
    if (makeBtn) makeBtn.disabled = true;
    clearStatusLink();
    var modal = $('auto-modal');
    if (modal) modal.hidden = true;
    try {
      await runPipeline(file);
    } catch (err) {
      hideProgress();
      var msg = err && err.message ? err.message : String(err);
      setStatus('Не получилось: ' + msg + '. Обычно это значит, что бесплатный Space временно не отвечает. Рабочий путь: бесплатный ключ Tripo3D (текстуры в .GLB), 2 минуты без карты — ', true);
      var el = $('auto-status');
      if (el) {
        var a = document.createElement('a');
        a.href = '#key';
        a.textContent = '→ как получить ключ';
        a.className = 'auto-status-link';
        el.appendChild(a);
      }
    } finally {
      running = false;
      if (makeBtn) makeBtn.disabled = false;
    }
  }

  /* ---------- привязка к странице ---------- */
  function boot() {
    var modal = $('auto-modal');
    var makeBtn = $('auto-make');
    var photo = $('auto-photo');
    var cancel = $('auto-cancel');
    var confirmBtn = $('auto-confirm');

    if (makeBtn) makeBtn.addEventListener('click', function () {
      if (running) return;
      clearStatusLink();
      if (modal) {
        modal.hidden = false;
        var first = $('auto-confirm') || $('auto-cancel');
        if (first && first.focus) first.focus();
      }
    });

    if (cancel) cancel.addEventListener('click', function () { if (modal) modal.hidden = true; });
    if (modal) modal.addEventListener('click', function (ev) {
      if (ev.target === modal) modal.hidden = true; // клик по фону
    });
    document.addEventListener('keydown', function (ev) {
      if (ev.key === 'Escape' && modal && !modal.hidden) modal.hidden = true;
    });

    if (confirmBtn) confirmBtn.addEventListener('click', function () {
      if (modal) modal.hidden = true;          // предупреждение было показано — только теперь к выбору фото
      if (photo) photo.click();
    });

    if (photo) photo.addEventListener('change', function () {
      var file = photo.files && photo.files[0];
      if (file) start(file);
      photo.value = ''; // повторный выбор того же файла тоже сработает
    });
  }

  window.AI3DAuto = { boot: boot, SPACE: SPACE, SPACE_PAGE: SPACE_PAGE };
  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', boot);
  else boot();
})();
