/* ============================================================
   3DМОДЕЛЕР — логика (ai-modeller/app.js)
   Как у популярных AI-3D сайтов, только бесплатно и локально:
     • Текст → 3D   — build.auto (семейства RU/EN + детерминированная сборка)
     • Фото → 3D    — build.photo (силуэты → marching cubes)
     • Галерея      — 12 живых моделей, собранных движком при загрузке
     • Результат    — build.snapshot (front/iso/top), дефекты из авто-проверки
     • Скачать      — engine.call(threejs, exportGltf|exportObj) + STL из OBJ
   Ничего никуда не отправляется.
   ============================================================ */
(function () {
  'use strict';

  const $ = (sel) => document.querySelector(sel);

  /* ---------------- состояние ---------------- */
  const GALLERY = ['стул', 'стол', 'машина', 'дом', 'башня', 'робот', 'колесо', 'бочка', 'ваза', 'дерево', 'мост', 'диван'];

  const state = {
    engine: null,
    busy: false,
    current: null,
    currentName: '',
    galleryMeshes: new Map(), // слово → запечатанный меш (собираем один раз)
    photoInputs: new Map(),
  };

  const PHOTO_VIEWS = [
    { value: 'front', label: 'фронт' }, { value: 'side', label: 'сбоку' }, { value: 'top', label: 'сверху' },
    { value: 'back', label: 'сзади' }, { value: 'left', label: 'слева' }, { value: 'right', label: 'справа' }, { value: 'bottom', label: 'снизу' },
  ];
  const PHOTO_SLOTS = [
    { id: 'slot-1', caption: 'Ракурс 1 · основной', view: 'front' },
    { id: 'slot-2', caption: 'Ракурс 2 · сбоку', view: 'side' },
    { id: 'slot-3', caption: 'Ракурс 3 · сверху', view: 'top' },
    { id: 'slot-4', caption: 'Ракурс 4 · по желанию', view: 'back' },
  ];

  /* ---------------- мелочи ---------------- */
  function setStatus(text, kind) {
    const el = $('#status');
    el.textContent = text;
    el.classList.remove('ok', 'err');
    if (kind) el.classList.add(kind);
  }
  function generateButtons() {
    return ['#make-text', '#make-photo', '#download-gltf', '#download-obj', '#download-stl']
      .map((sel) => document.querySelector(sel)).filter(Boolean);
  }
  function setBusy(flag, note) {
    state.busy = flag;
    for (const btn of generateButtons()) btn.disabled = flag;
    if (note) setStatus(note);
  }

  const TRANSLIT = { а:'a',б:'b',в:'v',г:'g',д:'d',е:'e',ё:'yo',ж:'zh',з:'z',и:'i',й:'y',к:'k',л:'l',м:'m',н:'n',о:'o',п:'p',р:'r',с:'s',т:'t',у:'u',ф:'f',х:'h',ц:'ts',ч:'ch',ш:'sh',щ:'sch',ъ:'',ы:'y',ь:'',э:'e',ю:'yu',я:'ya' };
  function safeName(text) {
    const tr = String(text || 'model').toLowerCase().split('').map((ch) => TRANSLIT[ch] ?? ch).join('');
    return tr.replace(/[^a-z0-9]+/g, '-').replace(/^-+|-+$/g, '') || 'model';
  }

  function firstError(res) {
    const e = res && res.error;
    if (!e) return 'неизвестная ошибка';
    return `${e.code || ''} ${e.message || ''}`.trim() + (e.autoFixHint ? ` — ${e.autoFixHint}` : '');
  }

  /* ---------------- движок ---------------- */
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
  const tools = () => {
    if (!state.engine || !state.engine.tools) throw new Error('Движок не готов');
    return state.engine.tools;
  };

  /* ---------------- фото → data-URL ---------------- */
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
        } catch (err) { reject(err); } finally { URL.revokeObjectURL(url); }
      };
      img.onerror = () => { URL.revokeObjectURL(url); reject(new Error(`файл «${file.name}» не читается как картинка`)); };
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
        <select class="mini-select view-select" data-slot="${slot.id}" aria-label="Ракурс этого файла">
          ${PHOTO_VIEWS.map((v) => `<option value="${v.value}" ${v.value === slot.view ? 'selected' : ''}>${v.label}</option>`).join('')}
        </select>
        <span class="fname" data-fname="${slot.id}"></span>`;
      host.appendChild(div);
    }
    host.addEventListener('change', (event) => {
      const input = event.target;
      if (!input || input.tagName !== 'INPUT' || !input.dataset || !input.dataset.slot) return;
      const slotId = input.dataset.slot;
      const file = input.files && input.files[0];
      if (file) {
        state.photoInputs.set(slotId, { file });
        const label = host.querySelector(`[data-fname="${slotId}"]`);
        if (label) label.textContent = file.name;
      } else {
        state.photoInputs.delete(slotId);
        const label = host.querySelector(`[data-fname="${slotId}"]`);
        if (label) label.textContent = '';
      }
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

  /* ---------------- снимок в 3 окна ---------------- */
  function sliceSnapshot(dataUrl, count) {
    return new Promise((resolve, reject) => {
      const img = new Image();
      img.onload = () => {
        const tiles = [];
        const tile = Math.floor(img.width / count) || img.width;
        for (let i = 0; i < count; i++) {
          const c = document.createElement('canvas');
          c.width = tile; c.height = img.height;
          const ctx = c.getContext('2d');
          ctx.drawImage(img, -i * tile, 0);
          tiles.push(c.toDataURL('image/png'));
        }
        resolve(tiles);
      };
      img.onerror = () => reject(new Error('не удалось открыть снимок движка'));
      img.src = dataUrl;
    });
  }

  /* ---------------- рендер результата ---------------- */
  function renderStats(handle, defects, meta) {
    $('#stat-name').textContent = meta.label;
    $('#stat-source').textContent = meta.source;
    $('#stat-tris').textContent = String(handle.triCount ?? '—');
    $('#stat-verts').textContent = String(handle.vertexCount ?? '—');
    const defEl = $('#stat-defects');
    const wtEl = $('#stat-watertight');
    if (defects) {
      defEl.textContent = String(defects.open ?? 0);
      defEl.className = defects.watertight ? 'good' : 'bad';
      wtEl.textContent = defects.watertight ? 'закрытая ✓' : 'есть разрывы';
      wtEl.className = defects.watertight ? 'good' : 'bad';
    } else {
      defEl.textContent = '—'; defEl.className = '';
      wtEl.textContent = '—'; wtEl.className = '';
    }
  }

  async function showResult(handle, defects, meta) {
    state.current = handle;
    state.currentName = safeName(meta.fileName || meta.label);
    $('#result').hidden = false;
    renderStats(handle, defects, meta);

    const snap = tools().build.snapshot({ mesh: handle, views: ['front', 'iso', 'top'], size: 320 });
    const viewsBox = document.querySelector('.result-views');
    if (snap && snap.ok && snap.data && snap.data.dataUrl) {
      if (viewsBox) viewsBox.style.display = '';
      const tiles = await sliceSnapshot(snap.data.dataUrl, 3);
      $('#view-front').src = tiles[0];
      $('#view-iso').src = tiles[1];
      $('#view-top').src = tiles[2];
    } else {
      // Снимок не обязателен: модель уже собрана — честно говорим и прячем битые кадры.
      if (viewsBox) viewsBox.style.display = 'none';
      setStatus(`Снимок не сформировался (${snap && snap.error ? firstError(snap) : 'нет данных'}). Модель собрана — скачивание работает.`);
    }
  }

  /* ---------------- «по тексту» ---------------- */
  async function makeFromText() {
    const input = $('#prompt');
    const name = input.value.trim();
    if (!name) { setStatus('Впиши слово — например «стул» или «tower».', 'err'); return; }
    if (state.busy) return;
    setBusy(true, 'Собираю модель…');
    try {
      const t = tools();
      const res = t.build.auto({ name });
      if (!res || !res.ok) throw new Error(firstError(res));
      const handle = res.data;
      const origin = handle && handle.origin ? handle.origin : null;
      let source = 'самосборка';
      if (origin && origin.auto) source = origin.family ? `«${origin.family}»` : `seed ${origin.seed}`;
      await showResult(handle, res.defects || null, { label: name, fileName: name, source });
      setStatus('Готово — модель собрана в этом браузере.', 'ok');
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
    if (!picked.length) { setStatus('Выбери хотя бы одно фото.', 'err'); return; }
    setBusy(true, 'Читаю фото…');
    try {
      const images = [];
      for (const item of picked) {
        const dataUrl = await fileToPngDataUrl(item.file, 320);
        images.push({ image: dataUrl, view: item.view });
      }
      setStatus('Слепляю силуэты…');
      const resolution = Number($('#resolution').value) || 48;
      const t = tools();
      const res = t.build.photo({ images, resolution });
      if (!res || !res.ok) throw new Error(firstError(res));
      const handle = res.data && res.data.mesh ? res.data.mesh : res.data;
      await showResult(handle, res.defects || null, {
        label: `фото · ${picked.map((p) => p.view).join('+')}`,
        fileName: 'photo-model',
        source: `силуэты ${picked.length} ракурс(а/ов)`,
      });
      setStatus('Готово — модель слеплена с фото на твоём устройстве.', 'ok');
    } catch (err) {
      console.error(err);
      setStatus(`Не получилось: ${err.message || err}`, 'err');
    } finally {
      setBusy(false);
    }
  }

  /* ---------------- галерея ---------------- */
  async function buildGallery() {
    const grid = $('#gallery-grid');
    if (!grid) return;
    const loading = $('#gallery-loading');
    if (loading) loading.remove();

    const cards = [];
    for (const word of GALLERY) {
      let handle = state.galleryMeshes.get(word);
      try {
        if (!handle) {
          const t = tools();
          const res = t.build.auto({ name: word });
          if (res && res.ok) handle = res.data;
        }
      } catch (err) { console.warn('галерея: сборка', word, err); }
      if (!handle) continue;
      state.galleryMeshes.set(word, handle);

      let thumb = '';
      try {
        const t = tools();
        const snap = t.build.snapshot({ mesh: handle, views: ['iso'], size: 192 });
        if (snap && snap.ok && snap.data && snap.data.dataUrl) thumb = snap.data.dataUrl;
      } catch (err) { console.warn('галерея: снимок', word, err); }

      const origin = handle.origin && handle.origin.auto ? handle.origin : null;
      const meta = `${handle.triCount ?? '—'} трис · ${origin && origin.family ? `«${origin.family}»` : 'процедуральная'}`;

      const card = document.createElement('div');
      card.className = 'card';
      card.innerHTML = `
        ${thumb ? `<img class="card-thumb" src="${thumb}" alt="Модель «${word}»" width="192" height="192">` : '<div class="card-thumb"></div>'}
        <div class="card-body">
          <div class="card-name">${word}</div>
          <div class="card-meta">${meta}</div>
          <div class="card-actions">
            <button class="card-btn accent" data-make="${word}">Сделать такую</button>
            <button class="card-btn" data-gltf="${word}">⭳ glTF</button>
          </div>
        </div>`;
      cards.push(card);
      grid.appendChild(card);
      // даём кадру отрисоваться между тяжёлыми вызовами
      await new Promise((r) => setTimeout(r, 0));
    }

    grid.addEventListener('click', (event) => {
      const target = event.target;
      if (!target || !target.dataset) return;
      const make = target.dataset.make, gltf = target.dataset.gltf;
      if (make) {
        $('#prompt').value = make;
        activateTab('text');
        window.scrollTo({ top: 0, behavior: 'smooth' });
        makeFromText();
      } else if (gltf) {
        const handle = state.galleryMeshes.get(gltf);
        if (handle) downloadMeshFrom(handle, safeName(gltf), 'gltf');
      }
    });
    if (!cards.length) grid.innerHTML = '<div class="gallery-loading">Галерея не собралась — попробуйте обновить страницу.</div>';
  }

  /* ---------------- скачивание ---------------- */
  function triggerDownload(filename, text, mime) {
    const blob = new Blob([text], { type: mime });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url; a.download = filename;
    document.body.appendChild(a);
    a.click();
    a.remove();
    setTimeout(() => URL.revokeObjectURL(url), 4000);
  }

  // ASCII STL из OBJ, который движок умеет отдавать штатно: это те же
  // треугольники, просто другой синтаксис файла. Честный путь без нового op.
  function objToStl(objText, name) {
    const verts = [];
    const tris = [];
    for (const raw of String(objText).split('\n')) {
      const p = raw.trim().split(/\s+/);
      if (p[0] === 'v') verts.push([Number(p[1]), Number(p[2]), Number(p[3])]);
      else if (p[0] === 'f') {
        const idx = p.slice(1).map((tok) => {
          const i = parseInt(String(tok).split('/')[0], 10);
          return (i > 0 ? i - 1 : verts.length + i);
        });
        for (let k = 1; k + 1 < idx.length; k++) tris.push([idx[0], idx[k], idx[k + 1]]);
      }
    }
    if (!verts.length || !tris.length) return null;
    const v = (i) => verts[i] || [0, 0, 0];
    const lines = [`solid ${name}`];
    for (const [a, b, c] of tris) {
      const A = v(a), B = v(b), C = v(c);
      const u = [B[0] - A[0], B[1] - A[1], B[2] - A[2]];
      const w = [C[0] - A[0], C[1] - A[1], C[2] - A[2]];
      let n = [u[1] * w[2] - u[2] * w[1], u[2] * w[0] - u[0] * w[2], u[0] * w[1] - u[1] * w[0]];
      const len = Math.hypot(n[0], n[1], n[2]) || 1;
      n = [n[0] / len, n[1] / len, n[2] / len];
      lines.push(
        `  facet normal ${n[0]} ${n[1]} ${n[2]}`,
        '    outer loop',
        `      vertex ${A[0]} ${A[1]} ${A[2]}`,
        `      vertex ${B[0]} ${B[1]} ${B[2]}`,
        `      vertex ${C[0]} ${C[1]} ${C[2]}`,
        '    endloop',
        '  endfacet',
      );
    }
    lines.push(`endsolid ${name}`);
    return lines.join('\n') + '\n';
  }

  function downloadMeshFrom(handle, name, kind) {
    try {
      const t = tools();
      if (kind === 'stl') {
        const obj = t.engine.call({ engine: 'threejs', op: 'exportObj', args: { mesh: handle, name } });
        if (!obj || !obj.ok) throw new Error(firstError(obj));
        const stl = objToStl(obj.data && obj.data.text, name);
        if (!stl) throw new Error('не удалось собрать STL из OBJ');
        triggerDownload(`${name}.stl`, stl, 'model/stl');
        setStatus(`Файл ${name}.stl скачан.`, 'ok');
        return;
      }
      const op = kind === 'gltf' ? 'exportGltf' : 'exportObj';
      const res = t.engine.call({ engine: 'threejs', op, args: { mesh: handle, name } });
      if (!res || !res.ok) throw new Error(firstError(res));
      const out = res.data || {};
      if (!out.text) throw new Error('пустой ответ экспорта');
      triggerDownload(`${name}.${kind === 'gltf' ? 'gltf' : 'obj'}`, out.text, kind === 'gltf' ? 'model/gltf+json' : 'model/obj');
      setStatus(`Файл скачан.`, 'ok');
    } catch (err) {
      console.error(err);
      setStatus(`Скачивание не удалось: ${err.message || err}`, 'err');
    }
  }

  function downloadCurrent(kind) {
    if (!state.current) { setStatus('Сначала собери модель.', 'err'); return; }
    downloadMeshFrom(state.current, state.currentName || 'model', kind);
  }

  /* ---------------- вкладки ---------------- */
  const tabText = () => $('#tab-btn-text');
  const tabPhoto = () => $('#tab-btn-photo');
  const paneText = () => $('#tab-text');
  const panePhoto = () => $('#tab-photo');
  function activateTab(which) {
    const isText = which === 'text';
    tabText().classList.toggle('is-active', isText);
    tabPhoto().classList.toggle('is-active', !isText);
    tabText().setAttribute('aria-selected', String(isText));
    tabPhoto().setAttribute('aria-selected', String(!isText));
    paneText().hidden = !isText;
    panePhoto().hidden = isText;
  }

  /* ---------------- старт ---------------- */
  function init() {
    // чипы-примеры в генераторе
    const chipsHost = $('#chips');
    for (const word of GALLERY) {
      const btn = document.createElement('button');
      btn.className = 'chip';
      btn.type = 'button';
      btn.textContent = word;
      btn.addEventListener('click', () => { $('#prompt').value = word; makeFromText(); });
      chipsHost.appendChild(btn);
    }

    $('#tab-btn-text').addEventListener('click', () => activateTab('text'));
    $('#tab-btn-photo').addEventListener('click', () => activateTab('photo'));
    $('#make-text').addEventListener('click', makeFromText);
    $('#prompt').addEventListener('keydown', (event) => { if (event.key === 'Enter') makeFromText(); });
    $('#make-photo').addEventListener('click', makeFromPhoto);
    $('#download-gltf').addEventListener('click', () => downloadCurrent('gltf'));
    $('#download-obj').addEventListener('click', () => downloadCurrent('obj'));
    $('#download-stl').addEventListener('click', () => downloadCurrent('stl'));

    buildPhotoSlots();

    setStatus('Движок загружается…');
    bootEngine().then(() => {
      setStatus('Движок готов — пиши или загружай.', 'ok');
      buildGallery(); // галерея — уже после готовности движка
    }).catch((err) => {
      console.error(err);
      setStatus(`Движок не загрузился: ${err.message || err}.`, 'err');
      const loading = $('#gallery-loading');
      if (loading) loading.textContent = 'Галерея недоступна: движок не загрузился.';
    });
  }

  init();
})();
