/* ============================================================
   HF3D — ретранслятор Hunyuan3D-2 для сетей, где huggingface.co
   недоступен напрямую (VPN / провайдер / корпоративный фильтр).
   ------------------------------------------------------------
   Поток (один в один как у браузера, только с наших серверов):
     1. POST {action:'generate', filename, contentType, dataBase64}
        → upload в Space → POST call/generation_all → { ok, event_id }
     2. POST {action:'wait', event_id}
        → читаем SSE до 'event: complete' (макс ~110 с на вызов)
        → { ok, done:true, outputs } | { ok, done:false } (ещё ждём)
     3. POST {action:'file', path | url}
        → отдаём байты .GLB (только huggingface.co / gradio_api/file=)
   Ограничения (как в ai3d): origin-allowlist, только Space
   tencent/Hunyuan3D-2, никаких произвольных хостов.
   Секреты не требуются. Фото нигде не сохраняется.
   ============================================================ */

const HF = 'https://huggingface.co/spaces/tencent/Hunyuan3D-2';
const API = HF + '/gradio_api';
const WAIT_CAP_MS = 110_000;
const ALLOWED_ORIGINS = [
  /^https:\/\/m98978672-boop\.github\.io$/,
  /^https:\/\/[a-z0-9-]+\.e2b\.app$/i,
  /^https?:\/\/(localhost|127\.0\.0\.1)(:\d+)?$/,
];
const SITE_URL = 'https://m98978672-boop.github.io';

function originAllowed(req: Request): boolean {
  const origin = req.headers.get('origin');
  if (!origin) return true; // не браузер — не блокируем
  return ALLOWED_ORIGINS.some((re) => re.test(origin));
}
function cors(origin: string | null): HeadersInit {
  const o = origin && ALLOWED_ORIGINS.some((re) => re.test(origin)) ? origin : SITE_URL;
  return {
    'Access-Control-Allow-Origin': o,
    'Access-Control-Allow-Headers': 'content-type',
    'Access-Control-Allow-Methods': 'POST, OPTIONS',
    'Vary': 'Origin',
  };
}
function json(body: unknown, status = 200, origin: string | null = null): Response {
  return new Response(JSON.stringify(body), {
    status,
    headers: { 'Content-Type': 'application/json; charset=utf-8', ...cors(origin) },
  });
}

function parseComplete(text: string): unknown[] {
  const idx = text.lastIndexOf('event: complete');
  if (idx === -1) {
    const errIdx = text.lastIndexOf('event: error');
    if (errIdx !== -1) {
      const m = text.slice(errIdx).match(/data:\s*(.+)/);
      throw new Error('Space вернул ошибку: ' + (m ? m[1].trim().slice(0, 300) : 'неизвестная'));
    }
    throw new Error('поток оборвался: Space не ответил вовремя');
  }
  const m = text.slice(idx).match(/data:\s*([\s\S]*)/);
  if (!m) throw new Error('не удалось разобрать ответ Space');
  return JSON.parse(m[1].trim());
}

async function readSse(resp: Response, capMs: number): Promise<string> {
  const start = Date.now();
  const reader = resp.body!.getReader();
  const decoder = new TextDecoder();
  let out = '';
  try {
    for (;;) {
      if (Date.now() - start > capMs) break;
      const { done, value } = await reader.read();
      if (done) break;
      out += decoder.decode(value, { stream: true });
      if (out.includes('event: complete') || out.includes('event: error')) break;
    }
  } catch (_) { /* timeout/abort — вернём что успели */ }
  try { await reader.cancel(); } catch (_) { /* уже закрыт */ }
  return out;
}

async function handleGenerate(body: Record<string, unknown>, origin: string | null): Promise<Response> {
  const filename = String(body.filename || 'photo.png').slice(0, 120);
  const contentType = String(body.contentType || 'image/jpeg');
  const b64 = String(body.dataBase64 || '');
  if (!b64) return json({ ok: false, error: 'нет dataBase64' }, 400, origin);
  if (b64.length > 14_000_000) return json({ ok: false, error: 'файл слишком большой (макс ~10 МБ)' }, 413, origin);

  let bytes: Uint8Array;
  try {
    const bin = atob(b64);
    bytes = new Uint8Array(bin.length);
    for (let i = 0; i < bin.length; i++) bytes[i] = bin.charCodeAt(i);
  } catch (_) {
    return json({ ok: false, error: 'dataBase64 не разобран' }, 400, origin);
  }

  // 1) загрузка фото в Space
  const form = new FormData();
  form.append('files', new File([bytes], filename, { type: contentType }));
  const up = await fetch(API + '/upload', { method: 'POST', body: form, signal: AbortSignal.timeout(60_000) });
  if (!up.ok) return json({ ok: false, error: 'загрузка в Space отклонена (HTTP ' + up.status + ')' }, 502, origin);
  const uploaded = await up.json();
  const serverPath = Array.isArray(uploaded) ? uploaded[0] : (uploaded && (uploaded.path || uploaded.url));
  if (!serverPath) return json({ ok: false, error: 'Space не вернул путь к файлу' }, 502, origin);

  // 2) запуск генерации (те же дефолты, что и в кнопке на странице)
  const call = await fetch(API + '/call/generation_all', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({
      data: [
        null,
        { path: serverPath, orig_name: filename, meta: { _type: 'gradio.ImageData' } },
        null, null, null, null,
        5, 5, 1234, 256, true, 8000, true,
      ],
    }),
    signal: AbortSignal.timeout(30_000),
  });
  if (!call.ok) return json({ ok: false, error: 'Space отклонил запуск (HTTP ' + call.status + ')' }, 502, origin);
  const callJson = await call.json();
  if (!callJson.event_id) return json({ ok: false, error: 'Space не выдал event_id' }, 502, origin);
  return json({ ok: true, event_id: callJson.event_id }, 200, origin);
}

async function handleWait(body: Record<string, unknown>, origin: string | null): Promise<Response> {
  const eventId = String(body.event_id || '').trim();
  if (!/^[\w.-]{1,100}$/.test(eventId)) return json({ ok: false, error: 'некорректный event_id' }, 400, origin);
  let resp: Response;
  try {
    resp = await fetch(API + '/call/generation_all/' + encodeURIComponent(eventId), {
      signal: AbortSignal.timeout(WAIT_CAP_MS + 5_000),
    });
  } catch (e) {
    return json({ ok: true, done: false, note: 'ожидание: ' + String(e).slice(0, 80) }, 200, origin);
  }
  if (!resp.ok) return json({ ok: false, error: 'не открылся поток результата (HTTP ' + resp.status + ')' }, 502, origin);
  const text = await readSse(resp, WAIT_CAP_MS);
  if (!text.includes('event: complete') && !text.includes('event: error')) {
    return json({ ok: true, done: false }, 200, origin); // ещё генерируется — зовите wait снова
  }
  try {
    const outputs = parseComplete(text);
    return json({ ok: true, done: true, outputs }, 200, origin);
  } catch (e) {
    return json({ ok: false, error: (e as Error).message }, 502, origin);
  }
}

function fileTarget(v: unknown): string | null {
  // Разрешаем только файлы этого Space: /gradio_api/file= или временный путь.
  if (!v) return null;
  if (typeof v === 'string') {
    if (/^https?:\/\/huggingface\.co\/spaces\/tencent\/Hunyuan3D-2\//.test(v)) return v;
    if (v.startsWith('/gradio_api/')) return HF + v; // уже готовая относительная ссылка gradio
    if (v.startsWith('gradio_api/')) return HF + '/' + v;
    if (v.startsWith('/')) return API + '/file=' + encodeURIComponent(v);
    return null;
  }
  const o = v as Record<string, unknown>;
  const url = (o.url as string) || (o.path as string) || '';
  if (typeof url === 'string' && url) return fileTarget(url);
  return null;
}

async function handleFile(body: Record<string, unknown>, origin: string | null): Promise<Response> {
  const target = fileTarget(body.path ?? body.url);
  if (!target) return json({ ok: false, error: 'адрес файла не из этого Space — отклонён' }, 400, origin);
  const up = await fetch(target, { signal: AbortSignal.timeout(120_000) });
  if (!up.ok || !up.body) return json({ ok: false, error: 'файл не скачался (HTTP ' + up.status + ')' }, 502, origin);
  return new Response(up.body, {
    status: 200,
    headers: {
      'Content-Type': up.headers.get('content-type') || 'model/gltf-binary',
      'Content-Disposition': 'attachment; filename="hunyuan3d.glb"',
      ...cors(origin),
    },
  });
}

Deno.serve(async (req: Request) => {
  if (!originAllowed(req)) return json({ error: 'Origin не разрешён' }, 403);
  const origin = req.headers.get('origin');
  if (req.method === 'OPTIONS') return new Response(null, { status: 204, headers: cors(origin) });
  if (req.method !== 'POST') return json({ error: 'только POST' }, 405, origin);

  let body: Record<string, unknown>;
  try { body = await req.json(); } catch (_) {
    return json({ ok: false, error: 'тело должно быть JSON' }, 400, origin);
  }
  const action = String(body.action || '');
  try {
    if (action === 'generate') return await handleGenerate(body, origin);
    if (action === 'wait') return await handleWait(body, origin);
    if (action === 'file') return await handleFile(body, origin);
    return json({ ok: false, error: 'неизвестное action: ' + action }, 400, origin);
  } catch (e) {
    return json({ ok: false, error: 'ретранслятор упал: ' + String(e).slice(0, 200) }, 500, origin);
  }
});
