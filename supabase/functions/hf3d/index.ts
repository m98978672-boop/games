/* ============================================================
   HF3D — ретранслятор TRELLIS.2 (v8).
   Сейф-канал для сетей, где huggingface.co/hf.space недоступны
   напрямую. Ничего не хранит, секретов нет.
   Апстрим: microsoft-trellis-2.hf.space (Space microsoft/TRELLIS.2,
   MIT; RUNNING, zero-a10g). У Hunyuan3D /gradio_api/* — 404.
   ------------------------------------------------------------
   Порядок работы (зеркалит конвейер самого Space):
     1. generate: upload в Space → preprocess_image (вырезает фон
        через briaai RMBG, обрезает по объекту; если шаг упал —
        работаем с исходным фото и помечаем degraded) → POST
        call/generate_glb @ GPU(duration=240) → event_id.
     2. wait: SSE до 'event: complete' (кап ~110 с на вызов; клиент
        опрашивает повторно, генерация может занять до ~4 мин).
     3. file: байты .GLB (только файлы этого Space).
   generate возвращает рабочий upstream, клиент пробрасывает
   его в wait (произвольную строку не принимаем).
   ============================================================ */

const UPSTREAMS = [
  'https://microsoft-trellis-2.hf.space',
  'https://huggingface.co/spaces/microsoft/TRELLIS.2',
] as const;
type Upstream = (typeof UPSTREAMS)[number];
const WAIT_CAP_MS = 110_000;
const PRE_CAP_MS = 170_000;
const STATIC_API = 'generate_glb'; // GPU duration=240; PBR-текстура, MIT

function pickUpstream(v: unknown): Upstream | null {
  return typeof v === 'string' && (UPSTREAMS as readonly string[]).includes(v) ? (v as Upstream) : null;
}
function pickApiName(v: unknown): string | null {
  if (typeof v !== 'string') return null;
  const s = v.replace(/^\//, '');
  return /^[a-zA-Z0-9_]{1,60}$/.test(s) ? s : null;
}
const ALLOWED_ORIGINS = [
  /^https:\/\/m98978672-boop\.github\.io$/,
  /^https:\/\/[a-z0-9-]+\.e2b\.app$/i,
  /^https?:\/\/(localhost|127\.0\.0\.1)(:\d+)?$/,
];
const SITE_URL = 'https://m98978672-boop.github.io';

function originAllowed(req: Request): boolean {
  const origin = req.headers.get('origin');
  if (!origin) return true;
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
  } catch (_) { /* timeout/abort */ }
  try { await reader.cancel(); } catch (_) { /* уже закрыт */ }
  return out;
}

/* ---------- вызов endpoint'а и ожидание SSE ---------- */
interface SseCallResult { outputs?: unknown[]; eventId?: string; error?: string }
async function sseCall(base: string, api: string, data: unknown[], capMs: number): Promise<SseCallResult> {
  let call: Response;
  try {
    call = await fetch(base + '/gradio_api/call/' + api, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ data }),
      signal: AbortSignal.timeout(30_000),
    });
  } catch (e) {
    return { error: 'call ' + String(e).slice(0, 120) };
  }
  if (!call.ok) return { error: 'call HTTP ' + call.status };
  const callJson = await call.json().catch(() => ({} as Record<string, unknown>));
  const eventId = callJson && (callJson as Record<string, unknown>).event_id ? String((callJson as Record<string, unknown>).event_id) : '';
  if (!eventId) return { error: 'Space не выдал event_id (' + api + ')' };
  let resp: Response;
  try {
    resp = await fetch(base + '/gradio_api/call/' + api + '/' + encodeURIComponent(eventId), {
      signal: AbortSignal.timeout(capMs + 5_000),
    });
  } catch (e) {
    return { error: 'sse ' + String(e).slice(0, 120), eventId };
  }
  if (!resp.ok) return { error: 'sse HTTP ' + resp.status, eventId };
  const text = await readSse(resp, capMs);
  try {
    return { outputs: parseComplete(text), eventId };
  } catch (e) {
    return { error: (e as Error).message, eventId };
  }
}

/* ---------- upload ---------- */
interface GeneratedUpload { serverPath?: string; error?: string }
async function tryUpload(base: string, bytes: Uint8Array, filename: string, contentType: string): Promise<GeneratedUpload> {
  const form = new FormData();
  form.append('files', new File([bytes.buffer as ArrayBuffer], filename, { type: contentType }));
  try {
    const up = await fetch(base + '/gradio_api/upload', { method: 'POST', body: form, signal: AbortSignal.timeout(60_000) });
    if (!up.ok) return { error: 'HTTP ' + up.status };
    const uploaded = await up.json();
    const serverPath = Array.isArray(uploaded) ? uploaded[0] : (uploaded && (uploaded.path || uploaded.url));
    return serverPath ? { serverPath: String(serverPath) } : { error: 'нет пути к файлу в ответе' };
  } catch (e) {
    return { error: String(e).slice(0, 120) };
  }
}

function trellisPayload(imageData: unknown, seed: number): unknown[] {
  return [
    imageData,          // image (ImageData) — уже вырезанный объект
    seed,               // seed
    '1024',             // resolution: 512 | 1024 | 1536
    7.5, 0.7, 12, 5.0,  // Stage 1 sparse structure
    7.5, 0.5, 12, 3.0,  // Stage 2 shape
    1.0, 0.0, 12, 3.0,  // Stage 3 material / PBR
    300000,             // decimation_target
    2048,               // texture_size
  ];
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

  const errors: string[] = [];
  for (const base of UPSTREAMS) {
    const up = await tryUpload(base, bytes, filename, contentType);
    if (!up.serverPath) { errors.push(base + ' upload: ' + (up.error || '?')); continue; }
    const imgdata = { path: up.serverPath, orig_name: filename, meta: { _type: 'gradio.ImageData' } };

    // 2) preprocess: вырезание фона + обрезка по объекту (как в самом Space)
    let imageForGen: unknown = imgdata;
    let degraded = false;
    const pre = await sseCall(base, 'preprocess_image', [imgdata], PRE_CAP_MS);
    const preImg = pre.outputs && pre.outputs[0];
    if (preImg && typeof preImg === 'object') {
      imageForGen = preImg;
    } else {
      degraded = true;
      errors.push(base + ' preprocess: ' + (pre.error || 'нет изображения в ответе') + ' (работаем с исходным фото)');
    }

    // 3) запуск GPU-генерации
    const seed = Math.floor(Math.random() * 2147483647);
    let call: Response;
    try {
      call = await fetch(base + '/gradio_api/call/' + STATIC_API, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ data: trellisPayload(imageForGen, seed) }),
        signal: AbortSignal.timeout(30_000),
      });
    } catch (e) {
      errors.push(base + ' call: ' + String(e).slice(0, 120));
      continue;
    }
    if (!call.ok) { errors.push(base + ' call: HTTP ' + call.status); continue; }
    const callJson = await call.json().catch(() => ({} as Record<string, unknown>));
    const eventId = callJson && (callJson as Record<string, unknown>).event_id ? String((callJson as Record<string, unknown>).event_id) : '';
    if (!eventId) { errors.push(base + ' call: Space не выдал event_id'); continue; }
    return json({ ok: true, event_id: eventId, upstream: base, api: STATIC_API, fileIndex: 0, degraded }, 200, origin);
  }
  return json({ ok: false, error: 'Space недоступен (' + errors.join(' | ') + ')' }, 502, origin);
}

async function handleWait(body: Record<string, unknown>, origin: string | null): Promise<Response> {
  const eventId = String(body.event_id || '').trim();
  if (!/^[\w.-]{1,100}$/.test(eventId)) return json({ ok: false, error: 'некорректный event_id' }, 400, origin);
  const apiName = pickApiName(body.api) || STATIC_API;
  const preferred = pickUpstream(body.upstream);
  const bases: Upstream[] = preferred ? [preferred] : [...UPSTREAMS];
  const notes: string[] = [];
  for (const base of bases) {
    let resp: Response;
    try {
      resp = await fetch(base + '/gradio_api/call/' + apiName + '/' + encodeURIComponent(eventId), {
        signal: AbortSignal.timeout(WAIT_CAP_MS + 5_000),
      });
    } catch (e) {
      notes.push(base + ': ' + String(e).slice(0, 80));
      continue;
    }
    if (!resp.ok) { notes.push(base + ': HTTP ' + resp.status); continue; }
    const text = await readSse(resp, WAIT_CAP_MS);
    if (!text.includes('event: complete') && !text.includes('event: error')) {
      return json({ ok: true, done: false, upstream: base }, 200, origin);
    }
    try {
      const outputs = parseComplete(text);
      return json({ ok: true, done: true, outputs, upstream: base }, 200, origin);
    } catch (e) {
      return json({ ok: false, error: (e as Error).message }, 502, origin);
    }
  }
  return json({ ok: true, done: false, note: notes.join(' | ').slice(0, 200) || 'нет ответа' }, 200, origin);
}

function fileTarget(v: unknown): string | null {
  if (!v) return null;
  if (typeof v === 'string') {
    if (/^https?:\/\/(microsoft-trellis-2\.hf\.space|huggingface\.co\/spaces\/microsoft\/TRELLIS(\.2)?)\//.test(v)) return v;
    if (v.startsWith('/gradio_api/')) return UPSTREAMS[0] + v;
    if (v.startsWith('gradio_api/')) return UPSTREAMS[0] + '/' + v;
    if (v.startsWith('/')) return UPSTREAMS[0] + '/gradio_api/file=' + encodeURIComponent(v);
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
      'Content-Disposition': 'attachment; filename="trellis2.glb"',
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
