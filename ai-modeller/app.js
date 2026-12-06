/* ============================================================
   ИИ-МОДЕЛЕР — логика одной страницы (ai-modeller/app.js)
   ------------------------------------------------------------
   Всё считает RatCore (window.RatCore → бандл ratcore.bundle.js):
     • «по тексту» — build.auto: имя → самосборка из проверенных
       примитивов (семейства RU/EN) или детерминированная форма;
     • «по фото»   — build.photo: силуэты с ракурсов → marching cubes;
     • просмотр    — build.snapshot: орто-рендер front/iso/top PNG;
     • выгрузка    — engine.call(threejs, exportGltf | exportObj).
   Ничего никуда не отправляется: фото и текст остаются в браузере.
   ============================================================ */
(function () {
  'use strict';

  const $ = (sel) => document.querySelector(sel);
  const $$ = (sel) => Array.from(document.querySelectorAll(sel));

  const state = {
    engine: null,        // экземпляр движка (pack:ai-team)
    busy: false,
    current: null,       // запечатанный меш-хэндл из движка
    currentName: '',     // имя для скачивания и подписи
    photoInputs: new Map(), // id слота → { file, view }
  };

  /* Слова движка: известные семейства (RU/EN). Всё остальное движок
     всё равно соберёт — детерминированно по имени. */
  const CHIPS = ['стул', 'стол', 'машина', 'дом', 'башня', 'робот', 'колесо', 'бочка', 'ваза', 'дерево', 'мост', 'диван'];

  const PHOTO_VIEWS = [
    { value: 'front', label: 'фронт' },
    { value: 'side', label: 'сбоку' },
    { value: 'top', label: 'сверху' },
    { value: 'back', label: 'сзади' },
    { value: 'left', label: 'слева' },
    { value: 'right', label: 'справа' },
    { value: 'bottom', label: 'снизу' },
  ];
  const PHOTO_SLOTS = [
    { id: 'slot-1', caption: 'Ракурс 1 · основной', view: 'front' },
    { id: 'slot-2', caption: 'Ракурс 2 · сбоку', view: 'side' },
    { id: 'slot-3', caption: 'Ракурс 3 · сверху', view: 'top' },
    { id: 'slot-4', caption: 'Ракурс 4 · по желанию', view: 'back' },
  ];

  /* ---------------- статус и вспомогательное ---------------- */

  function setStatus(text, kind) {
    const el = $('#status');
    el.textContent = text;
    el.classList.remove('ok', 'err');
    if (kind) el.classList.add(kind);
  }

  function setBusy(flag, note) {
    state.busy = flag;
    $$('.btn-primary').forEach((b) => { b.disabled = flag; });
    if (note) setStatus(note);
  }

  /* Кириллица на диске и в glTF — плохая идея (файловая система, Blender,
     Godot). Транслитерируем RU→EN перед тем, как чистить строку. */
  const TRANSLIT = {
    а:'a',б:'b',в:'v',г:'g',д:'d',е:'e',ё:'yo',ж:'zh',з:'z',и:'i',й:'y',к:'k',л:'l',
    м:'m',н:'n',о:'o',п:'p',р:'r',с:'s',т:'t',у:'u',ф:'f',х:'h',ц:'ts',ч:'ch',ш:'sh',
    щ:'sch',ъ:'',ы:'y',ь:'',э:'e',ю:'yu',я:'ya',
  };
  function safeName(text) {
    const transliterated = String(text || 'model').toLowerCase().split('').map((ch) => TRANSLIT[ch] ?? ch).join('');
    const cleaned = transliterated.replace(/[^a-z0-9]+/g, '-').replace(/^-+|-+$/g, '');
    return cleaned || 'model';
  }

  function formatNumber(n) {
    if (!Number.isFinite(n)) return '—';
    return String(Math.round(n * 100) / 100);
  }

  /* ---------------- движок ---------------- */

  function bootEngine() {
    return new Promise((resolve, reject) => {
      if (!window.GamesEngine) {
        reject(new Error('shared/engine.js не загрузился'));
        return;
      }
      GamesEngine.ready().then((rc) => {
        try {
          state.engine = rc.createEngine({ packs: ['pack:ai-team'], seed: 2026 });
          resolve(state.engine);
        } catch (err) {
          try {
            state.engine = rc.createEngine({});
            resolve(state.engine);
          } catch (err2) {
            reject(err2);
          }
        }
      }).catch(reject);
    });
  }

  function tools() {
    if (!state.engine || !state.engine.tools) throw new Error('Движок не готов');
    return state.engine.tools;
  }

  function firstError(res) {
    const e = res && res.error;
    if (!e) return 'неизвестная ошибка';
    return `${e.code || ''} ${e.message || ''}`.trim() + (e.autoFixHint ? ` — ${e.autoFixHint}` : '');
  }

  /* ---------------- картинки для «по фото» ---------------- */

  function fileToPngDataUrl(file, maxDim = 320) {
    return new Promise((resolve, reject) => {
      const url = URL.createObjectURL(file);
      const img = new Image();
      img.onload = () => {
        try {
          const scale = Math.min(1, maxDim / Math.max(img.width, img.height));
          const w = Math.max(1, Math.round(img.width * scale));
          const h = Math.max(1, Math.round(img.height * scale));
          const c = document.createElement('canvas');
          c.width = w; c.height = h;
          const ctx = c.getContext('2d');
          ctx.fillStyle = '#ffffff';
          ctx.fillRect(0, 0, w, h);
          ctx.drawImage(img, 0, 0, w, h);
          resolve(c.toDataURL('image/png'));
        } catch (err) {
          reject(err);
        } finally {
          URL.revokeObjectURL(url);
        }
      };
      img.onerror = () => {
        URL.revokeObjectURL(url);
        reject(new Error(`файл «${file.name}» не читается как картинка`));
      };
      img.src = url;
    });
  }

  function buildPhotoSlots() {
    const host = $('#photo-slots');
    for (const slot of PHOTO_SLOTS) {
      const div = document.createElement('div');
      div.className = 'photo-slot';
      div.innerHTML = `
        <b>${slot.caption}</b>
        <input type="file" accept="image/png,image/jpeg,image/bmp,image/*" data-slot="${slot.id}">
        <select class="text-input select view-select" data-slot="${slot.id}" aria-label="Ракурс этого файла">
          ${PHOTO_VIEWS.map((v) => `<option value="${v.value}" ${v.value === slot.view ? 'selected' : ''}>${v.label}</option>`).join('')}
        </select>
        <span class="fname" data-fname="${slot.id}"></span>
      `;
      host.appendChild(div);
    }
    host.addEventListener('change', (event) => {
      const input = event.target;
      if (!(input instanceof HTMLInputElement)) return;
      const slotId = input.dataset.slot;
      if (!slotId) return;
      const file = input.files && input.files[0];
      const slot = state.photoInputs.get(slotId) || {};
      if (file) {
        state.photoInputs.set(slotId, { ...slot, file });
        $(`[data-fname="${slotId}"]`).textContent = file.name;
      } else {
        state.photoInputs.delete(slotId);
        $(`[data-fname="${slotId}"]`).textContent = '';
      }
    });
    host.addEventListener('input', (event) => {
      const select = event.target;
      if (!(select instanceof HTMLSelectElement)) return;
      const slotId = select.dataset.slot;
      if (!slotId) return;
      const slot = state.photoInputs.get(slotId);
      if (slot) state.photoInputs.set(slotId, { ...slot, view: select.value });
    });
  }

  function collectPhotoImages() {
    const images = [];
    for (const slot of PHOTO_SLOTS) {
      const entry = state.photoInputs.get(slot.id);
      if (!entry || !entry.file) continue;
      const viewSelect = document.querySelector(`select.view-select[data-slot="${slot.id}"]`);
      images.push({ file: entry.file, view: viewSelect ? viewSelect.value : slot.view });
    }
    return images;
  }

  /* ---------------- просмотр результата ---------------- */

  function sliceSnapshot(dataUrl, count, size) {
    return new Promise((resolve, reject) => {
      const img = new Image();
      img.onload = () => {
        const views = [];
        const tile = Math.floor(img.width / count);
        for (let i = 0; i < count; i++) {
          const c = document.createElement('canvas');
          c.width = tile; c.height = img.height;
          const ctx = c.getContext('2d');
          ctx.drawImage(img, -i * tile, 0);
          views.push(c.toDataURL('image/png'));
        }
        resolve(views);
      };
      img.onerror = () => reject(new Error('не удалось открыть снимок движка'));
      img.src = dataUrl;
    });
  }

  function renderStats(handle, defects, meta) {
    $('#stat-name').textContent = meta.label;
    $('#stat-source').textContent = meta.source;
    $('#stat-tris').textContent = String(handle.triCount ?? '—');
    $('#stat-verts').textContent = String(handle.vertexCount ?? '—');

    const defEl = $('#stat-defects');
    const wtEl = $('#stat-watertight');
    if (defects) {
      defEl.textContent = `дыр ${defects.open ?? 0}, неманифолдных рёбер ${defects.nonManifold ?? 0}`;
      defEl.className = defects.watertight ? 'good' : 'bad';
      wtEl.textContent = defects.watertight ? 'закрытая ✓' : 'есть разрывы';
      wtEl.className = defects.watertight ? 'good' : 'bad';
      const rep = $('#defects-report');
      rep.hidden = false;
      rep.textContent = defects.verdict || '';
    } else {
      defEl.textContent = 'не проверялось';
      defEl.className = '';
      wtEl.textContent = '—';
      wtEl.className = '';
      $('#defects-report').hidden = true;
    }
  }

  async function showResult(handle, defects, meta) {
    state.current = handle;
    state.currentName = safeName(meta.label);

    $('#empty-state').hidden = true;
    $('#result').hidden = false;
    renderStats(handle, defects, meta);

    const snap = tools().build.snapshot({ mesh: handle, views: ['front', 'iso', 'top'], size: 384 });
    const viewsWrap = document.querySelector('.views');
    if (viewsWrap) viewsWrap.style.display = '';
    if (snap && snap.ok && snap.data && snap.data.dataUrl) {
      const tiles = await sliceSnapshot(snap.data.dataUrl, 3, 384);
      $('#view-front').src = tiles[0];
      $('#view-iso').src = tiles[1];
      $('#view-top').src = tiles[2];
    } else {
      // Снимок не обязателен: модель и так уже собрана, сообщаем об этом.
      // Картинки без исходника не показываем — битые иконки пугают.
      // viewsWrap уже объявлен выше — здесь просто прячем тот же контейнер.
      if (viewsWrap) viewsWrap.style.display = 'none';
      $('#view-front').removeAttribute('src');
      $('#view-iso').removeAttribute('src');
      $('#view-top').removeAttribute('src');
      const rep = $('#defects-report');
      rep.hidden = false;
      rep.textContent = `Снимок не сформировался (${snap && snap.error ? firstError(snap) : 'нет данных'}). Модель при этом собрана — скачивание работает.`;
    }
  }

  /* ---------------- «по тексту» ---------------- */

  async function makeFromText() {
    const input = $('#prompt');
    const name = input.value.trim();
    if (!name) { setStatus('Впиши слово — например «стул» или «ракета».', 'err'); return; }
    if (state.busy) return;
    setBusy(true, 'Собираю модель по тексту…');
    try {
      const t = tools();
      const res = t.build.auto({ name });
      if (!res || !res.ok) throw new Error(firstError(res));
      const handle = res.data;
      const origin = handle && handle.origin ? handle.origin : null;
      let source = 'самосборка по имени';
      if (origin && origin.auto) {
        source = origin.family
          ? `семейство «${origin.family}» (${origin.parts} дет.)`
          : `процедуральная форма · seed ${origin.seed}`;
      }
      await showResult(handle, res.defects || null, { label: name, source });
      setStatus('Готово: модель собрана движком в этом браузере.', 'ok');
    } catch (err) {
      console.error(err);
      setStatus(`Не получилось: ${err.message || err}`, 'err');
    } finally {
      setBusy(false);
    }
  }

  /* ---------------- «по фото» ---------------- */

  async function makeFromPhoto() {
    if (state.busy) return;
    const picked = collectPhotoImages();
    if (!picked.length) { setStatus('Выбери хотя бы одно фото в слот выше.', 'err'); return; }
    setBusy(true, 'Читаю фото…');
    try {
      const images = [];
      for (const item of picked) {
        const dataUrl = await fileToPngDataUrl(item.file, 320);
        images.push({ image: dataUrl, view: item.view });
      }
      setStatus('Слепляю силуэты (это может занять пару секунд)…');
      const resolution = Number($('#resolution').value) || 48;
      const t = tools();
      const res = t.build.photo({ images, resolution });
      if (!res || !res.ok) throw new Error(firstError(res));

      const handle = res.data && res.data.mesh ? res.data.mesh : res.data;
      const label = picked.map((p) => p.view).join('+');
      await showResult(handle, res.defects || null, {
        label: `фото (${label})`,
        source: `силуэты ${picked.length} ракурс(а/ов) · сетка ${resolution}³`,
      });
      setStatus('Готово: модель слеплена с фото на твоём устройстве.', 'ok');
    } catch (err) {
      console.error(err);
      setStatus(`Не получилось: ${err.message || err}`, 'err');
    } finally {
      setBusy(false);
    }
  }

  /* ---------------- скачивание ---------------- */

  function triggerDownload(filename, text, mime) {
    const blob = new Blob([text], { type: mime });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = filename;
    document.body.appendChild(a);
    a.click();
    a.remove();
    setTimeout(() => URL.revokeObjectURL(url), 4000);
  }

  function downloadMesh(kind) {
    if (!state.current) { setStatus('Сначала собери модель.', 'err'); return; }
    try {
      const t = tools();
      const name = state.currentName || 'model';
      const op = kind === 'gltf' ? 'exportGltf' : 'exportObj';
      const res = t.engine.call({ engine: 'threejs', op, args: { mesh: state.current, name } });
      if (!res || !res.ok) throw new Error(firstError(res));
      const out = res.data || {};
      if (!out.text) throw new Error('пустой ответ экспорта');
      if (kind === 'gltf') triggerDownload(`${name}.gltf`, out.text, 'model/gltf+json');
      else triggerDownload(`${name}.obj`, out.text, 'model/obj');
      setStatus(`Файл ${name}.${kind === 'gltf' ? 'gltf' : 'obj'} скачан.`, 'ok');
    } catch (err) {
      console.error(err);
      setStatus(`Скачивание не удалось: ${err.message || err}`, 'err');
    }
  }

  /* ---------------- запуск ---------------- */

  function init() {
    // чипы
    const chipsHost = $('#chips');
    for (const word of CHIPS) {
      const btn = document.createElement('button');
      btn.className = 'chip';
      btn.type = 'button';
      btn.textContent = word;
      btn.addEventListener('click', () => { $('#prompt').value = word; makeFromText(); });
      chipsHost.appendChild(btn);
    }

    // вкладки
    const tabText = $('#tab-btn-text'), tabPhoto = $('#tab-btn-photo');
    const paneText = $('#tab-text'), panePhoto = $('#tab-photo');
    function activate(which) {
      const isText = which === 'text';
      tabText.classList.toggle('is-active', isText);
      tabPhoto.classList.toggle('is-active', !isText);
      tabText.setAttribute('aria-selected', String(isText));
      tabPhoto.setAttribute('aria-selected', String(!isText));
      paneText.hidden = !isText;
      panePhoto.hidden = isText;
    }
    tabText.addEventListener('click', () => activate('text'));
    tabPhoto.addEventListener('click', () => activate('photo'));

    buildPhotoSlots();

    $('#make-text').addEventListener('click', makeFromText);
    $('#prompt').addEventListener('keydown', (event) => { if (event.key === 'Enter') makeFromText(); });
    $('#make-photo').addEventListener('click', makeFromPhoto);
    $('#download-gltf').addEventListener('click', () => downloadMesh('gltf'));
    $('#download-obj').addEventListener('click', () => downloadMesh('obj'));

    setStatus('Движок загружается…');
    bootEngine().then(() => {
      setStatus('Движок готов. Текст или фото выше — и вперёд.', 'ok');
    }).catch((err) => {
      console.error(err);
      setStatus(`Движок не загрузился: ${err.message || err}. Проверь, что рядом лежат shared/engine.js и ratcore/ratcore.bundle.js.`, 'err');
    });
  }

  init();
})();
