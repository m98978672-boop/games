/* ============================================================
   HF3D — ретранслятор Hunyuan3D-2.1 (v7).
   Сейф-канал для сетей, где huggingface.co/hf.space недоступны
   напрямую. Ничего не хранит, секретов нет.
   ------------------------------------------------------------
   Порядок работы:
     1. generate: upload в Space → выясняем api_name и параметры
        через /gradio_api/info → POST call/{api_name} → event_id.
        Предпочтителен shape_generation: текстурный путь
        (generation_all) на этом Space мёртв — texgen_worker
        нигде не назначается, будет NameError после очереди.
        Если info разобрать не удалось — та же сборка, но статически.
     2. wait: SSE до 'event: complete' (кап ~110 с на вызов).
     3. file: байты .GLB (только файлы этого Space).
   Апстримы: канонический hf.space первым, huggingface.co/spaces
   запасным. generate возвращает рабочий upstream, клиент
   пробрасывает его в wait (произвольную строку не принимаем).
   ============================================================ */

const UPSTREAMS = [
  'https://tencent-hunyuan3d-2-1.hf.space',        // 2.1 — живой: shape_generation @ GPU(duration=60)
  'https://huggingface.co/spaces/tencent/Hunyuan3D-2.1',
  'https://tencent-hunyuan3d-2.hf.space',          // 2.0 — мёртв (404), оставлен как быстрый отказ
  'https://huggingface.co/spaces/tencent/Hunyuan3D-2',
] as const;
type Upstream = (typeof UPSTREAMS)[number];
const WAIT_CAP_MS = 110_000;
const STATIC_API = 'shape_generation'; // текстура на Space отключена — берём гарантированно рабочий путь

function pickUpstream(v: unknown): Upstream | null {
  return typeof v === 'string' && (UPSTREAMS as readonly string[]).includes(v) ? (v as Upstream) : null;
}
function pickApiName(v: unknown): string | null {
  // имя api_endpoint: только из известного набора или по жёсткой маске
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

/* ---------- самонастройка по /gradio_api/info ---------- */
interface CallPayload { data: unknown[]; apiName: string; fileIndex: number }
function fileIndexFor(apiName: string): number {
  // generation_all отдаёт [shape, textured, html, stats, seed] → берём [1];
  // shape_generation отдаёт [shape, html, stats, seed] → берём [0]
  return /generation_all/.test(apiName) ? 1 : 0;
}
interface InfoParam {
  label?: string; component?: string; type?: string; default?: unknown;
  python_type?: { type?: string };
}

function isImageParam(p: InfoParam): boolean {
  const c = String(p.component || '').toLowerCase();
  const t = String(p.type || '').toLowerCase();
  const pt = String((p.python_type && p.python_type.type) || '').toLowerCase();
  const l = String(p.label || '').toLowerCase();
  if (c === 'image' || pt.includes('imagedata') || pt === 'filepath' || t === 'filepath') return true;
  return /\bimage\b|изображение|фото/.test(l) && (c === 'file' || t === 'file');
}

async function buildPayloadFromInfo(base: string, serverPath: string, filename: string): Promise<CallPayload> {
  const resp = await fetch(base + '/gradio_api/info', { signal: AbortSignal.timeout(15_000) });
  if (!resp.ok) throw new Error('info HTTP ' + resp.status);
  const info = await resp.json() as { named_endpoints?: Record<string, { parameters?: InfoParam[] }> };
  const eps = info.named_endpoints || {};
  const names = Object.keys(eps);
  let ep = eps['/' + STATIC_API];
  let apiKey = '/' + STATIC_API;
  if (!ep) {
    const k = names.find((n) => /shape_generation/i.test(n));
    if (k) { ep = eps[k]; apiKey = k; }
  }
  if (!ep) {
    const k = names.find((n) => /generation/i.test(n));
    if (k) { ep = eps[k]; apiKey = k; }
  }
  if (!ep) {
    const k = names.find((n) => Array.isArray(eps[n].parameters || []) && (eps[n].parameters || []).some(isImageParam));
    if (k) { ep = eps[k]; apiKey = k; }
  }
  if (!ep || !Array.isArray(ep.parameters)) {
    throw new Error('не нашёл image-to-3d endpoint (доступны: ' + names.join(', ') + ')');
  }
  const params = ep.parameters;
  const imgIdx = params.findIndex(isImageParam);
  if (imgIdx === -1) throw new Error('в endpoint нет image-параметра');
  const data = params.map((p, i) => {
    if (i === imgIdx) return { path: serverPath, orig_name: filename, meta: { _type: 'gradio.ImageData' } };
    if (p.default !== undefined) return p.default;
    return null;
  });
  const apiName = apiKey.replace(/^\//, '');
  return { data, apiName, fileIndex: fileIndexFor(apiName) };
}

function staticPayload(serverPath: string, filename: string): CallPayload {
  return {
    apiName: STATIC_API,
    fileIndex: 0,
    data: [
      null,
      { path: serverPath, orig_name: filename, meta: { _type: 'gradio.ImageData' } },
      null, null, null, null,
      5, 5, 1234, 256, true, 8000, true,
    ],
  };
}

async function postCall(base: string, payload: CallPayload): Promise<{ event_id?: string; error?: string }> {
  try {
    const call = await fetch(base + '/gradio_api/call/' + payload.apiName, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ data: payload.data }),
      signal: AbortSignal.timeout(30_000),
    });
    if (!call.ok) return { error: 'HTTP ' + call.status };
    const callJson = await call.json();
    return callJson.event_id ? { event_id: String(callJson.event_id) } : { error: 'Space не выдал event_id' };
  } catch (e) {
    return { error: String(e).slice(0, 120) };
  }
}

async function tryCall(base: string, serverPath: string, filename: string): Promise<{ event_id?: string; error?: string; apiName?: string; fileIndex?: number }> {
  const infoPayload = await buildPayloadFromInfo(base, serverPath, filename).catch((e) => ({ error: String(e).slice(0, 160) }));
  if ('data' in infoPayload) {
    const r = await postCall(base, infoPayload);
    if (r.event_id) return { event_id: r.event_id, apiName: infoPayload.apiName, fileIndex: infoPayload.fileIndex };
    // info-payload не сработал — пробуем исторический
    const s = await postCall(base, staticPayload(serverPath, filename));
    if (s.event_id) return { event_id: s.event_id, apiName: STATIC_API, fileIndex: 0 };
    return { error: 'info: ' + (r.error || '?') + ' | static: ' + (s.error || '?') };
  }
  const s = await postCall(base, staticPayload(serverPath, filename));
  if (s.event_id) return { event_id: s.event_id, apiName: STATIC_API, fileIndex: 0 };
  return { error: 'info: ' + infoPayload.error + ' | static: ' + (s.error || '?') };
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
    const call = await tryCall(base, up.serverPath, filename);
    if (call.event_id) return json({ ok: true, event_id: call.event_id, upstream: base, api: call.apiName || STATIC_API, fileIndex: call.fileIndex ?? 0 }, 200, origin);
    errors.push(base + ' call: ' + (call.error || '?'));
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
    if (/^https?:\/\/(tencent-hunyuan3d-2(-1)?\.hf\.space|huggingface\.co\/spaces\/tencent\/Hunyuan3D-2(\.1)?)\//.test(v)) return v;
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
