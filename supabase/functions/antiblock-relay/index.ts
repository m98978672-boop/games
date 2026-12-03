/* ============================================================
   АНТИБЛОК — РЕТРАНСЛЯТОР (web-прокси) на Supabase Edge Functions.
   ------------------------------------------------------------
   Раздел витрины Games: https://m98978672-boop.github.io/games/antiblock/

   Что это: последний слой защиты в «Антиблоке». Когда провайдер
   блокирует сервисы напрямую, браузер открывает страницу через
   эту функцию: Supabase скачивает целевой адрес со своей стороны
   и отдаёт его пользователю, переписывая ссылки так, чтобы весь
   просмотр шёл через ретранслятор.

   Честные ограничения (они же написаны на странице раздела):
     • это НЕ VPN: только HTTP(S)-просмотр, без UDP/сырых TCP-туннелей;
     • cookie не пересылаются — сайты с логином могут не держать сессию;
     • тяжёлые SPA (YouTube с видео) через ретранслятор могут ломаться;
     • действует квота бесплатного плана Supabase.

   Защита:
     • токен ?key=… — отсекает случайных ботов (репозиторий публичный,
       настоящую секретность токеном не считать);
     • проверка Origin/Referer (витрина Games, e2b-превью, localhost);
     • SSRF-защита: приватные диапазоны IPv4/IPv6, localhost, .local/
       .internal, облачные metadata-адреса — запрещены, в том числе на
       каждом редиректе;
     • лимит ответа 15 МБ, до 5 редиректов, таймаут 20 с.

   Локальный тест (из корня репозитория):
     node supabase/functions/antiblock-relay/test.mjs
   ============================================================ */

const RELAY_KEY = 'b54721ba6e27ef22a92d966d57746ade';
const MAX_BYTES = 15 * 1024 * 1024;
const MAX_REDIRECTS = 5;
const FETCH_TIMEOUT_MS = 20000;
const UPSTREAM_UA =
  'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/126.0 Safari/537.36';

const ALLOWED_SOURCES = [
  /^https:\/\/m98978672-boop\.github\.io$/,
  /^https:\/\/[a-z0-9-]+\.e2b\.app$/i,
  /^http:\/\/(localhost|127\.0\.0\.1)(:\d+)?$/,
  /^https:\/\/(localhost|127\.0\.0\.1)(:\d+)?$/,
];

const BANNER =
  '<div id="ab-relay-banner" style="position:sticky;top:0;z-index:2147483647;background:#141a24;color:#e8e2d4;' +
  'font:13px/1.4 system-ui,sans-serif;padding:7px 14px;display:flex;gap:10px;align-items:center;' +
  'justify-content:center;border-bottom:1px solid #2a3140;text-align:center">' +
  '<span>🛡 Режим ретранслятора: трафик идёт через ваш Supabase. Сайты с логином могут не работать.</span>' +
  '<button type="button" onclick="this.parentNode.remove()" style="background:none;border:1px solid #3a4356;' +
  'color:#e8e2d4;border-radius:6px;cursor:pointer;padding:1px 8px">✕</button></div>';

/* ---------- SSRF: разбор адресов ---------- */

function parseIpv4(host) {
  const parts = host.split('.');
  if (parts.length !== 4) return null;
  const nums = [];
  for (const p of parts) {
    if (!/^\d{1,3}$/.test(p)) return null;
    const n = Number(p);
    if (n > 255) return null;
    nums.push(n);
  }
  return nums;
}

function ipv4IsPrivate([a, b]) {
  return (
    a === 0 || a === 10 || a === 127 ||
    (a === 169 && b === 254) ||
    (a === 172 && b >= 16 && b <= 31) ||
    (a === 192 && b === 168) ||
    (a === 100 && b >= 64 && b <= 127) ||
    (a === 198 && (b === 18 || b === 19)) ||
    (a === 192 && b === 0) ||
    (a === 203 && b === 0) ||
    a >= 224
  );
}

function ipv6IsPrivate(host) {
  let h = String(host).toLowerCase().split('%')[0].replace(/^\[|\]$/g, '');
  if (h.startsWith('::ffff:')) {
    const v4 = parseIpv4(h.slice(7));
    return v4 ? ipv4IsPrivate(v4) : true;
  }
  const head = h.split('::')[0] || '';
  const first = head.split(':')[0] || '';
  const grp = parseInt(first || '0', 16) || 0;
  if (h === '::' || h === '::1') return true;
  if ((grp & 0xfe00) === 0xfc00) return true;  // fc00::/7 — unique local
  if ((grp & 0xffc0) === 0xfe80) return true;  // fe80::/10 — link-local
  if ((grp & 0xff00) === 0xff00) return true;  // ff00::/8 — multicast
  return false;
}

const BLOCKED_HOSTNAMES = /^(localhost|metadata|metadata\.google\.internal)$/i;

function hostnameBlocked(hostname) {
  const h = String(hostname || '').toLowerCase().replace(/\.$/, '');
  if (!h) return 'пустой хост';
  if (BLOCKED_HOSTNAMES.test(h)) return 'локальное имя «' + h + '»';
  if (/(^|\.)localhost$/.test(h)) return 'localhost-домен';
  if (/(^|\.)(local|internal|intranet|lan)$/.test(h)) return 'внутренний домен «' + h + '»';
  if (parseIpv4(h)) return null;      // проверка диапазонов — в validateTargetString
  if (h.includes(':')) return null;   // IPv6-literal — там же
  return null;
}

/* Возвращает { url } либо { error }. */
function validateTargetString(input) {
  let u;
  try {
    u = new URL(String(input));
  } catch (err) {
    return { error: 'не разборный URL' };
  }
  if (u.protocol !== 'http:' && u.protocol !== 'https:') {
    return { error: 'разрешены только http/https (получено: ' + u.protocol + ')' };
  }
  const nameBlocked = hostnameBlocked(u.hostname);
  if (nameBlocked) return { error: nameBlocked };
  const h = u.hostname.toLowerCase().replace(/\.$/, '');
  const v4 = parseIpv4(h);
  if (v4 && ipv4IsPrivate(v4)) return { error: 'приватный IPv4-адрес' };
  if (!v4 && h.includes(':') && ipv6IsPrivate(h)) return { error: 'приватный IPv6-адрес' };
  return { url: u };
}

/* ---------- Перезапись HTML под ретранслятор ---------- */

function rewriteHtml(html, targetUrl, relayBase) {
  const base = new URL(targetUrl);
  const wrap = (abs) => relayBase + '?key=' + encodeURIComponent(RELAY_KEY) + '&url=' + encodeURIComponent(abs);
  const skip = /^(javascript:|data:|mailto:|tel:|blob:|#|about:)/i;

  const decodeEntities = (s) => String(s).replace(/&(#?\d+|amp|lt|gt|quot|apos);/gi, (m, ent) => {
    const k = String(ent).toLowerCase();
    if (k === 'amp') return '&';
    if (k === 'lt') return '<';
    if (k === 'gt') return '>';
    if (k === 'quot') return '"';
    if (k === 'apos') return "'";
    if (k.charAt(0) === '#') {
      const code = k.charAt(1) === 'x' ? parseInt(k.slice(2), 16) : parseInt(k.slice(1), 10);
      if (!isNaN(code) && code > 0 && code <= 0x10ffff) {
        try { return String.fromCodePoint(code); } catch (err) { return m; }
      }
    }
    return m;
  });

  const toRelayed = (href) => {
    const h = decodeEntities(href || '').trim();
    if (!h || skip.test(h)) return null;
    let abs;
    try {
      if (h.startsWith('//')) abs = 'https:' + h;
      else if (h.startsWith('/')) abs = base.origin + h;
      else if (/^https?:\/\//i.test(h)) abs = h;
      else abs = new URL(h, base).toString();
    } catch (err) {
      return null;
    }
    return wrap(abs);
  };

  let out = String(html);
  // <base> ломает всю схему — убираем.
  out = out.replace(/<base\b[^>]*>/gi, '');
  // атрибуты ссылок/ресурсов: href, src, action, poster, data-src, srcset(по частям)
  out = out.replace(/(\b(?:href|src|action|poster|data-src)\s*=\s*)(["'])(.*?)\2/gis, (m, pre, q, val) => {
    const abs = toRelayed(val);
    return abs ? pre + q + abs.replace(/&/g, '&amp;') + q : m;
  });
  out = out.replace(/\bsrcset\s*=\s*(["'])(.*?)\1/gis, (m, q, val) => {
    const parts = String(val).split(',').map((piece) => {
      const trimmed = piece.trim();
      const urlPart = trimmed.split(/\s+/)[0];
      const abs = toRelayed(urlPart);
      if (!abs) return piece;
      return abs + trimmed.slice(urlPart.length).replace(/^\s+/, ' ');
    });
    return 'srcset=' + q + parts.join(', ') + q;
  });
  // баннер режима
  if (/<body\b/i.test(out)) out = out.replace(/(<body\b[^>]*>)/i, '$1' + BANNER);
  else out = BANNER + out;
  return out;
}

/* ---------- Обработчик ---------- */

function jsonBody(obj, status, extraHeaders) {
  const headers = new Headers(extraHeaders || {});
  headers.set('content-type', 'application/json; charset=utf-8');
  headers.set('cache-control', 'no-store');
  return new Response(JSON.stringify(obj), { status, headers });
}

const CORS = {
  'access-control-allow-origin': '*',
  'access-control-allow-methods': 'GET, OPTIONS',
  'access-control-allow-headers': '*',
  'access-control-max-age': '86400',
};

async function fetchWithLimits(startUrl) {
  let current = startUrl;
  for (let hop = 0; hop <= MAX_REDIRECTS; hop++) {
    const res = await fetch(current.toString(), {
      redirect: 'manual',
      headers: {
        'user-agent': UPSTREAM_UA,
        'accept-language': 'ru,en;q=0.9,*;q=0.8',
        'accept': '*/*',
      },
      signal: AbortSignal.timeout(FETCH_TIMEOUT_MS),
    });
    if ([301, 302, 303, 307, 308].includes(res.status)) {
      const loc = res.headers.get('location');
      if (!loc) return { res, current };
      let next;
      try {
        next = new URL(loc, current);
      } catch (err) {
        return { res, current };
      }
      const check = validateTargetString(next.toString());
      if (check.error) return { res: null, error: 'редирект на ' + check.error };
      current = check.url;
      continue;
    }
    return { res, current };
  }
  return { res: null, error: 'слишком много редиректов' };
}

export async function handler(req) {
  const url = new URL(req.url);

  if (req.method === 'OPTIONS') {
    return new Response(null, { status: 204, headers: CORS });
  }
  if (req.method !== 'GET') {
    return jsonBody({ error: 'method_not_allowed' }, 405, CORS);
  }

  const key = url.searchParams.get('key') || req.headers.get('x-relay-key') || '';
  if (key !== RELAY_KEY) {
    return jsonBody({ error: 'forbidden', hint: 'нужен ?key=' }, 403, CORS);
  }

  const source = req.headers.get('origin') || req.headers.get('referer') || '';
  if (source && !ALLOWED_SOURCES.some((rx) => rx.test(source.replace(/\/$/, '')))) {
    return jsonBody({ error: 'origin_denied', source }, 403, CORS);
  }

  const target = url.searchParams.get('url');
  if (!target) {
    return jsonBody({
      relay: 'antiblock-relay v1',
      usage: '?key=<token>&url=https://пример.org',
      note: 'Ретранслятор раздела «Антиблок» витрины Games.',
    }, 200, CORS);
  }

  const check = validateTargetString(target);
  if (check.error) {
    return jsonBody({ error: 'bad_target', detail: check.error }, 400, CORS);
  }

  let res;
  let finalUrl = check.url;
  try {
    const out = await fetchWithLimits(check.url);
    if (out.error) return jsonBody({ error: 'redirect_blocked', detail: out.error }, 400, CORS);
    res = out.res;
    finalUrl = out.current;
  } catch (err) {
    return jsonBody({ error: 'fetch_failed', detail: String((err && err.message) || err) }, 502, CORS);
  }
  if (!res) return jsonBody({ error: 'fetch_failed' }, 502, CORS);

  let buf;
  try {
    buf = await res.arrayBuffer();
  } catch (err) {
    return jsonBody({ error: 'body_read_failed', detail: String((err && err.message) || err) }, 502, CORS);
  }
  if (buf.byteLength > MAX_BYTES) {
    return jsonBody({ error: 'too_large', size: buf.byteLength, limit: MAX_BYTES }, 502, CORS);
  }

  const ctype = String(res.headers.get('content-type') || '').toLowerCase();
  const headers = new Headers(CORS);
  let body = buf;
  if (ctype.includes('text/html') || ctype.includes('application/xhtml')) {
    const text = new TextDecoder().decode(buf);
    const relayBase = url.origin + url.pathname;
    const rewritten = rewriteHtml(text, finalUrl.toString(), relayBase);
    body = new TextEncoder().encode(rewritten);
    headers.set('content-type', 'text/html; charset=utf-8');
  } else {
    headers.set('content-type', ctype || 'application/octet-stream');
  }
  headers.set('cache-control', 'no-store');
  headers.set('x-relay', 'antiblock-relay/1');
  // content-encoding/content-length/set-cookie/csp/x-frame-options намеренно
  // не пробрасываем: тело уже распаковано, cookie — не храним.

  return new Response(body, {
    status: res.status,
    statusText: res.statusText,
    headers,
  });
}

/* ---------- Точка входа Supabase Edge Runtime (Deno) ----------
   Голый `typeof`-гард: в Node-тесте Deno не определён (ветка пропускается),
   в Deno-рантайме Supabase — поднимает сервер. TS-объявления намеренно нет:
   рантайм и так знает тип Deno, а эсбид-сборка Supabase типы не проверяет. */

if (typeof Deno !== 'undefined' && typeof Deno.serve === 'function') {
  Deno.serve(handler);
}

export { validateTargetString, rewriteHtml, RELAY_KEY };