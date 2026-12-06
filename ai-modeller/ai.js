/* ============================================================
   3DМОДЕЛЕР — нейросетевой режим (ai-modeller/ai.js)
   ------------------------------------------------------------
   Tripo3D v3 (openapi.tripo3d.ai/v3): текст/фото → GLB с PBR-
   текстурами. Это НАСТОЯЩАЯ нейросеть на серверах VAST/Tripo —
   не RatCore. Ключ — пользователя, хранится только в его браузере.

   Почему файл устроен так: его можно проверить в Node без сети —
   fetch и sleep внедряются (см. tests/ai.mjs). В браузере это
   обычный классический скрипт: window.AI3D.
   ============================================================ */
(function (root, factory) {
  if (typeof module !== 'undefined' && module.exports) {
    module.exports = factory();
  } else {
    root.AI3D = factory();
  }
}(typeof self !== 'undefined' ? self : globalThis, function () {
  'use strict';

  const DEFAULT_BASE = 'https://openapi.tripo3d.ai/v3';
  const DEFAULT_MODEL = 'v3.1-20260211';
  const QUALITY = new Set(['fast', 'standard', 'detailed', 'extreme']);

  /* Человеческая ошибка вместо «Failed to fetch». */
  function errorMessage(status, data) {
    const inner = data && (data.message || (data.data && data.data.message) || data.raw);
    if (status === 401 || status === 403) {
      return 'Tripo отклонил ключ (HTTP ' + status + '). Проверь ключ на platform.tripo3d.ai → API Keys.';
    }
    if (status === 402) return 'Tripo: недостаточно кредитов. Пополни на platform.tripo3d.ai → Billing (от $1 = 100 кредитов).';
    if (status === 429) return 'Tripo: слишком много запросов — подожди минуту.';
    const text = inner ? String(inner).slice(0, 280) : 'HTTP ' + status;
    return 'Tripo: ' + text;
  }

  async function parseBody(res) {
    const text = await res.text();
    try { return text ? JSON.parse(text) : null; } catch { return { raw: text }; }
  }

  function createTripoClient(options) {
    const opts = options || {};
    const key = String(opts.key || '').trim();
    if (!key) throw new Error('Нет API-ключа Tripo3D. Получить бесплатно: platform.tripo3d.ai → API Keys.');
    const fetchImpl = opts.fetchImpl || (typeof fetch !== 'undefined' ? fetch.bind(globalThis) : null);
    if (!fetchImpl) throw new Error('fetch недоступен в этой среде');
    const base = String(opts.baseUrl || DEFAULT_BASE).replace(/\/+$/, '');
    const sleep = opts.sleep || ((ms) => new Promise((r) => setTimeout(r, ms)));
    const auth = { Authorization: 'Bearer ' + key };

    async function request(method, path, { body, formData } = {}) {
      const headers = { ...auth };
      if (body !== undefined) headers['Content-Type'] = 'application/json';
      let payload;
      if (formData) payload = formData;
      else if (body !== undefined) payload = JSON.stringify(body);
      const res = await fetchImpl(base + path, { method, headers, body: payload });
      const data = await parseBody(res);
      return { status: res.status, data };
    }
    async function expectOk({ status, data }) {
      if (status !== 200 || !data || data.code !== 0) throw new Error(errorMessage(status, data));
      return data.data || {};
    }

    return {
      base,

      /* Годность ключа и остаток кредитов: GET /v3/account/balance */
      async balance() {
        return expectOk(await request('GET', '/account/balance'));
      },

      /* Фото для image-to-model: POST /v3/files (multipart) → file_token */
      async uploadImage(file, filename) {
        if (typeof FormData === 'undefined') throw new Error('FormData недоступен в этой среде');
        const form = new FormData();
        form.append('file', file, filename || (file && file.name) || 'photo.png');
        return expectOk(await request('POST', '/files', { formData: form }));
      },

      async createTextToModel({ prompt, model, textureQuality } = {}) {
        const text = String(prompt || '').trim();
        if (!text) throw new Error('Пустой запрос: напиши, что сгенерировать.');
        const body = {
          prompt: text.slice(0, 1024),
          model: model || DEFAULT_MODEL,
          texture: true,
          pbr: true,
          texture_quality: QUALITY.has(textureQuality) ? textureQuality : 'standard',
        };
        const data = await expectOk(await request('POST', '/generation/text-to-model', { body }));
        if (!data.task_id) throw new Error('Tripo не вернул task_id');
        return data.task_id;
      },

      async createImageToModel({ fileToken, model, textureQuality } = {}) {
        if (!fileToken) throw new Error('Нет file_token — сначала загрузи фото.');
        const body = {
          input: String(fileToken),
          model: model || DEFAULT_MODEL,
          texture: true,
          pbr: true,
          texture_quality: QUALITY.has(textureQuality) ? textureQuality : 'standard',
        };
        const data = await expectOk(await request('POST', '/generation/image-to-model', { body }));
        if (!data.task_id) throw new Error('Tripo не вернул task_id');
        return data.task_id;
      },

      /* Опрос задачи: GET /v3/tasks/{task_id} до success/failed. */
      async waitForTask(taskId, { intervalMs = 2000, timeoutMs = 5 * 60 * 1000, onProgress } = {}) {
        const started = Date.now();
        for (;;) {
          const data = await expectOk(await request('GET', '/tasks/' + encodeURIComponent(String(taskId))));
          const status = data.status;
          const progress = Number(data.progress) || 0;
          if (typeof onProgress === 'function') onProgress(status, progress);
          if (status === 'success') {
            return {
              output: data.output || {},
              credits: data.consumed_credit ?? (data.output && data.output.consumed_credit) ?? null,
            };
          }
          if (status === 'failed' || status === 'banned' || status === 'expired' || status === 'cancelled') {
            throw new Error('Tripo завершил задачу без результата: ' + status);
          }
          if (Date.now() - started > timeoutMs) {
            throw new Error('Tripo не ответил за 5 минут. Проверь задачу позже (task_id: ' + taskId + ').');
          }
          await sleep(intervalMs);
        }
      },
    };
  }

  return { createTripoClient, DEFAULT_BASE, DEFAULT_MODEL };
}));
