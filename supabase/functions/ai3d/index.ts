/* ============================================================
   3DМОДЕЛЕР — ретранслятор Tripo3D API на Supabase Edge Functions
   ------------------------------------------------------------
   Зачем: браузер иногда не может достучаться до openapi.tripo3d.ai
   напрямую (CORS / корпоративный прокси). Тогда запросы идут сюда,
   а функция пересылает их в Tripo один в один.

   Что функция НЕ делает (важно для приватности пользователя):
     • НЕ хранит и НЕ логирует ключ: Authorization проезжает транзитом;
     • НЕ добавляет свой токен: ключ — пользователя, из его браузера;
     • НЕ проксирует ничего, кроме путей /v3 Tripo из белого списка;
     • НЕ сохраняет файлы и не кэширует ответы.

   Развернуть (один раз, из репозитория):
     supabase functions deploy ai3d --project-ref <ref-вашего-проекта>
   После этого впишите URL функции в поле «Прокси» на странице:
     https://<ref>.supabase.co/functions/v1/ai3d

   Секреты не нужны и не задаются: функция работает без единой env-переменной.
   ============================================================ */

const UPSTREAM = 'https://openapi.tripo3d.ai/v3';
const TIMEOUT_MS = 30000;
const SITE_URL = 'https://m98978672-boop.github.io';
// Только API Tripo, только нужные разделы. Никаких произвольных хостов и путей.
const ALLOWED_PREFIX = /^\/(generation\/(text-to-model|image-to-model)|tasks\/[A-Za-z0-9._-]+|account\/balance|files)$/;
// Как в antiblock-relay: витрина, превью e2b, localhost. Origin не из списка — 403.
const ALLOWED_SOURCES = [
  /^https:\/\/m98978672-boop\.github\.io$/,
  /^https:\/\/[a-z0-9-]+\.e2b\.app$/i,
  /^https?:\/\/(localhost|127\.0\.0\.1)(:\d+)?$/,
];

function originAllowed(req: Request): boolean {
  const origin = req.headers.get('origin');
  if (!origin) return true; // не браузер (curl и т.п.) — не блокируем
  return ALLOWED_SOURCES.some((re) => re.test(origin));
}

function cors(origin: string | null): HeadersInit {
  const allowedOrigin = origin && ALLOWED_SOURCES.some((re) => re.test(origin)) ? origin : SITE_URL;
  return {
    'Access-Control-Allow-Origin': allowedOrigin,
    'Access-Control-Allow-Headers': 'authorization, content-type',
    'Access-Control-Allow-Methods': 'GET, POST, OPTIONS',
    'Vary': 'Origin',
  };
}

Deno.serve(async (req: Request) => {
  if (!originAllowed(req)) return json({ error: 'Origin не разрешён' }, 403);
  if (req.method === 'OPTIONS') return new Response(null, { status: 204, headers: cors(req.headers.get('origin')) });

  const url = new URL(req.url);
  // Функция может быть смонтирована на любой префикс (/functions/v1/ai3d/…):
  // берём путь после сегмента «ai3d» и отсекаем его.
  const idx = url.pathname.indexOf('ai3d');
  let path = idx >= 0 ? url.pathname.slice(idx + 'ai3d'.length) : url.pathname;
  if (!path.startsWith('/')) path = '/' + path;

  if (!ALLOWED_PREFIX.test(path)) {
    return json({ error: 'Путь не разрешён: ' + path }, 404);
  }

  const auth = req.headers.get('authorization') || '';
  if (!/^Bearer\s+\S{8,}$/.test(auth)) {
    return json({ error: 'Нужен заголовок Authorization: Bearer <ваш ключ Tripo3D>' }, 401);
  }

  const init: RequestInit = {
    method: req.method,
    headers: { Authorization: auth },
    signal: AbortSignal.timeout(TIMEOUT_MS),
  };
  if (req.method === 'POST') {
    const contentType = req.headers.get('content-type') || 'application/json';
    init.headers = { ...init.headers, 'Content-Type': contentType };
    init.body = await req.arrayBuffer(); // JSON и multipart проезжают как есть
  }

  let upstream: Response;
  try {
    upstream = await fetch(UPSTREAM + path + (url.search || ''), init);
  } catch (err) {
    return json({ error: 'Tripo не ответил: ' + String(err && (err as Error).message || err) }, 502);
  }

  const body = await upstream.arrayBuffer();
  return new Response(body, {
    status: upstream.status,
    headers: {
      ...cors(req.headers.get('origin')),
      'Content-Type': upstream.headers.get('content-type') || 'application/json',
      'Cache-Control': 'no-store',
    },
  });
});

function json(payload: unknown, status: number): Response {
  return new Response(JSON.stringify(payload), {
    status,
    headers: { ...cors(null), 'Content-Type': 'application/json', 'Cache-Control': 'no-store' },
  });
}
