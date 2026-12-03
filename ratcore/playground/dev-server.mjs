// RatCore Playground — лёгкий локальный сервер для песочницы и витрины модов
// (0 зависимостей, биндинг 0.0.0.0:8081).
//
// Зачем сервер вообще нужен витрине: браузер не может скачать чужой файл
// напрямую — это запрещает CORS, и правильно запрещает. Поэтому скачивает
// сервер, но ТОЛЬКО адрес, который человек уже подтвердил: он сверяется с
// очередью предложений движка, а размер ограничен. Никакого «скачай что
// сказали»: /api/fetch работает по белому списку подтверждённых адресов.
import http from 'node:http';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const RATCORE_ROOT = path.resolve(__dirname, '..');
const PORT = Number(process.env.PORT || 8081);

// Белый список подтверждённых адресов: его наполняет /api/propose, а не клиент.
const approved = new Map(); // url -> { at, kind, file }
const MAX_FETCH_BYTES = 8 * 1024 * 1024;
const FETCH_TIMEOUT_MS = 20000;

const MIME = {
  '.html': 'text/html; charset=utf-8',
  '.js': 'application/javascript; charset=utf-8',
  '.mjs': 'application/javascript; charset=utf-8',
  '.json': 'application/json; charset=utf-8',
  '.css': 'text/css; charset=utf-8',
  '.md': 'text/markdown; charset=utf-8',
  '.svg': 'image/svg+xml',
  '.png': 'image/png',
};

function sendJson(res, code, body) {
  const text = JSON.stringify(body);
  res.writeHead(code, {
    'Content-Type': 'application/json; charset=utf-8',
    'Cache-Control': 'no-store',
  });
  res.end(text);
}

function readBody(req, limit = 64 * 1024) {
  return new Promise((resolve, reject) => {
    let size = 0;
    const chunks = [];
    req.on('data', (c) => {
      size += c.length;
      if (size > limit) {
        reject(new Error('слишком большое тело запроса'));
        req.destroy();
        return;
      }
      chunks.push(c);
    });
    req.on('end', () => {
      try {
        resolve(chunks.length ? JSON.parse(Buffer.concat(chunks).toString('utf8')) : {});
      } catch (err) {
        reject(new Error(`тело не JSON: ${err.message}`));
      }
    });
    req.on('error', reject);
  });
}

/** Проверка адреса сервером: те же правила, что в движке, но без доверия клиенту. */
function checkUrl(raw) {
  let u;
  try {
    u = new URL(String(raw || ''));
  } catch {
    return { ok: false, why: 'это не ссылка' };
  }
  if (u.protocol !== 'https:') return { ok: false, why: 'нужен https' };
  const host = u.hostname.toLowerCase();
  const denied = ['localhost', '127.0.0.1', '0.0.0.0', '::1', 'metadata.google.internal'];
  if (denied.includes(host) || host.endsWith('.local')) return { ok: false, why: 'локальный адрес: так достают служебные сервисы машины' };
  if (/^\d+\.\d+\.\d+\.\d+$/.test(host) || host.startsWith('[')) return { ok: false, why: 'адрес по IP не принимается' };
  if (/\.(exe|msi|scr|bat|cmd|ps1|vbs|jar|dll|sys|hta|lnk|iso|sh|apk|dmg)$/i.test(u.pathname)) {
    return { ok: false, why: 'исполняемый файл: такие движок не ставит' };
  }
  return { ok: true, url: u.href, host, file: decodeURIComponent(u.pathname.split('/').pop() || '') };
}

async function fetchApproved(url) {
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), FETCH_TIMEOUT_MS);
  try {
    const resp = await fetch(url, {
      signal: controller.signal,
      redirect: 'follow',
      headers: { 'User-Agent': 'RatCore-Market/1.0 (+mod approval flow)' },
    });
    if (!resp.ok) return { ok: false, why: `сервер ответил ${resp.status}` };
    const type = resp.headers.get('content-type') || '';
    const chunks = [];
    let size = 0;
    for await (const chunk of resp.body) {
      size += chunk.length;
      if (size > MAX_FETCH_BYTES) {
        controller.abort();
        return { ok: false, why: `файл больше ${Math.round(MAX_FETCH_BYTES / 1048576)} МБ — не качаем` };
      }
      chunks.push(chunk);
    }
    return { ok: true, bytes: Buffer.concat(chunks), contentType: type };
  } catch (err) {
    return { ok: false, why: `не скачалось: ${err.message}` };
  } finally {
    clearTimeout(timer);
  }
}

const server = http.createServer(async (req, res) => {
  const urlPath = (req.url || '/').split('?')[0];

  // ───────── Витрина модов: предложение → подтверждение → скачивание ─────────
  if (urlPath.startsWith('/api/')) {
    try {
      if (urlPath === '/api/propose' && req.method === 'POST') {
        const body = await readBody(req);
        const check = checkUrl(body.url);
        if (!check.ok) return sendJson(res, 400, { ok: false, error: check.why });
        // Адрес попадает в список ТОЛЬКО после явного «предложено человеку».
        approved.set(check.url, { at: Date.now(), kind: body.kind === 'texture' ? 'texture' : 'model', file: check.file });
        return sendJson(res, 200, { ok: true, ...check, needsHumanApproval: true });
      }
      if (urlPath === '/api/fetch' && req.method === 'POST') {
        const body = await readBody(req);
        const check = checkUrl(body.url);
        if (!check.ok) return sendJson(res, 400, { ok: false, error: check.why });
        if (!approved.has(check.url)) {
          return sendJson(res, 403, { ok: false, error: 'этот адрес не был подтверждён: сначала предложите его в витрине' });
        }
        const got = await fetchApproved(check.url);
        if (!got.ok) return sendJson(res, 502, { ok: false, error: got.why });
        return sendJson(res, 200, {
          ok: true,
          url: check.url,
          bytesBase64: got.bytes.toString('base64'),
          size: got.bytes.length,
          contentType: got.contentType,
        });
      }
      if (urlPath === '/api/approved' && req.method === 'GET') {
        return sendJson(res, 200, { ok: true, count: approved.size, urls: [...approved.keys()] });
      }
      return sendJson(res, 404, { ok: false, error: 'неизвестный метод API' });
    } catch (err) {
      return sendJson(res, 500, { ok: false, error: err.message });
    }
  }

  if (urlPath === '/' || urlPath === '/index.html') {
    res.writeHead(302, { Location: '/ratcore/playground/index.html' });
    res.end();
    return;
  }

  // Отдаём файлы строго из каталога ratcore/
  const rel = urlPath.startsWith('/ratcore/') ? urlPath.slice('/ratcore/'.length) : urlPath.replace(/^\/+/, '');
  const resolved = path.resolve(RATCORE_ROOT, rel);
  if (!resolved.startsWith(RATCORE_ROOT + path.sep) && resolved !== RATCORE_ROOT) {
    res.writeHead(403);
    res.end('Forbidden');
    return;
  }

  let filePath = resolved;
  if (fs.existsSync(filePath) && fs.statSync(filePath).isDirectory()) {
    filePath = path.join(filePath, 'index.html');
  }
  if (!fs.existsSync(filePath)) {
    res.writeHead(404);
    res.end('Not found');
    return;
  }

  const ext = path.extname(filePath).toLowerCase();
  res.writeHead(200, {
    'Content-Type': MIME[ext] || 'application/octet-stream',
    'Cache-Control': 'no-cache',
  });
  fs.createReadStream(filePath).pipe(res);
});

server.listen(PORT, '0.0.0.0', () => {
  console.log(`RatCore Playground server listening on http://0.0.0.0:${PORT}/ratcore/playground/index.html`);
});
