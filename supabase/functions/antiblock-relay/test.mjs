/* Локальный тест ретранслятора «Антиблока» (без сети и без Deno).
   Запуск из корня репозитория:
     node supabase/functions/antiblock-relay/test.mjs
   Функция написана без TS-типов, поэтому импортируется Node'ом напрямую. */

import { handler, validateTargetString, rewriteHtml } from './index.ts';

let failed = 0;
function ok(cond, msg) {
  if (cond) console.log('  ✓ ' + msg);
  else { console.error('  ✗ ' + msg); failed++; }
}

console.log('ANTIBLOCK-RELAY — локальная проверка');

/* ---------- SSRF-валидация ---------- */
const badTargets = [
  'http://127.0.0.1/x',
  'http://10.0.0.5',
  'http://192.168.1.1',
  'http://172.16.0.9',
  'http://169.254.169.254/latest/meta-data',
  'http://[::1]/',
  'http://[fc00::1]/',
  'http://[fe80::1]/',
  'http://[::ffff:127.0.0.1]/',
  'http://localhost:8080',
  'http://myservice.local/',
  'http://x.internal/',
  'file:///etc/passwd',
  'gopher://example.com',
  'ftp://example.com/x',
  'not-a-url',
];
for (const t of badTargets) {
  const r = validateTargetString(t);
  ok(Boolean(r.error), 'отклонён опасный адрес: ' + t);
}
const goodTargets = [
  'https://example.com',
  'https://www.youtube.com/watch?v=abc',
  'http://8.8.8.8/',
  'https://m98978672-boop.github.io/games/antiblock/',
];
for (const t of goodTargets) {
  const r = validateTargetString(t);
  ok(!r.error, 'пропущен нормальный адрес: ' + t);
}

/* ---------- Перезапись HTML ---------- */
const relayBase = 'https://ref.supabase.co/functions/v1/antiblock-relay';
const sample = `<!doctype html><html><head>
<base href="https://example.com/old/"><link rel="stylesheet" href="/style.css">
</head><body>
<a href="/page2">внутренняя</a>
<a href="relative/path">относительная</a>
<a href="//cdn.example.com/x">протокол-относительная</a>
<a href="https://other.example.org/deep?x=1&amp;y=2">внешняя</a>
<a href="mailto:a@b.c">почта</a><a href="#anchor">анкер</a>
<img src="/img.png" srcset="/a.png 1x, /b.png 2x">
<form action="/search" method="get"><input name="q"></form>
</body></html>`;
const out = rewriteHtml(sample, 'https://example.com/dir/index.html', relayBase);
ok(!out.includes('<base'), '<base> удалён');
ok(out.includes('id="ab-relay-banner"'), 'баннер режима вставлен');
// в HTML «&» внутри атрибута корректно экранируется как «&amp;»
ok(out.includes('?key=' + encodeURIComponent('b54721ba6e27ef22a92d966d57746ade') + '&amp;url=' + encodeURIComponent('https://example.com/page2')), 'абсолютная ссылка /page2 завёрнута');
ok(out.includes(encodeURIComponent('https://example.com/dir/relative/path')), 'относительная ссылка разрешена и завёрнута');
ok(out.includes(encodeURIComponent('https://cdn.example.com/x')), '//cdn-ссылка разрешена и завёрнута');
ok(out.includes(encodeURIComponent('https://other.example.org/deep?x=1&y=2')), 'внешняя абсолютная ссылка завёрнута');
ok(!out.includes('mailto:a@b.c') === false, 'mailto не тронут (остаётся как есть)');
ok(out.includes('href="#anchor"') || out.includes('#anchor'), 'анкер не тронут');
ok(out.includes(encodeURIComponent('https://example.com/img.png')), 'src картинки завёрнут');
ok((out.match(/srcset=/g) || []).length === 1 && out.includes(encodeURIComponent('https://example.com/a.png')), 'srcset переписан по частям');
ok(out.includes(encodeURIComponent('https://example.com/search')), 'action формы завёрнут');

/* ---------- Обработчик: сетевые пути не нужны ---------- */
const mk = (search, headers = {}) => new Request('https://ref.supabase.co/functions/v1/antiblock-relay' + search, { headers });

let r = await handler(mk('?url=https://example.com'));
ok(r.status === 403, 'без ключа — 403');

r = await handler(mk('?key=wrong&url=https://example.com'));
ok(r.status === 403, 'неверный ключ — 403');

r = await handler(mk('?key=secret&url=https://example.com', { origin: 'https://evil.example.org' }));
ok(r.status === 403, 'чужой Origin — 403');

r = await handler(mk('?key=b54721ba6e27ef22a92d966d57746ade&url=http://127.0.0.1/', { origin: 'https://m98978672-boop.github.io' }));
ok(r.status === 400, 'разрешённый Origin проходит проверку и доходит до валидации цели — 400 (не 403)');

r = await handler(mk('?key=b54721ba6e27ef22a92d966d57746ade'));
ok(r.status === 200, 'без url — usage-подсказка 200');
const usage = await r.json();
ok(usage.relay === 'antiblock-relay v1', 'usage отдаёт версию');

r = await handler(mk('?key=b54721ba6e27ef22a92d966d57746ade&url=http://169.254.169.254/'));
ok(r.status === 400, 'metadata-адрес отклонён на уровне обработчика — 400');
const errJson = await r.json();
ok(errJson.error === 'bad_target', 'ошибка bad_target');

r = await handler(new Request('https://ref.supabase.co/functions/v1/antiblock-relay', { method: 'POST', headers: { 'x-relay-key': 'b54721ba6e27ef22a92d966d57746ade' } }));
ok(r.status === 405, 'POST — 405');

r = await handler(new Request('https://ref.supabase.co/functions/v1/antiblock-relay', { method: 'OPTIONS' }));
ok(r.status === 204, 'OPTIONS — CORS 204');

console.log(failed === 0 ? '\nRELAY TESTS OK' : '\nRELAY TESTS FAILED: ' + failed);
process.exit(failed === 0 ? 0 : 1);