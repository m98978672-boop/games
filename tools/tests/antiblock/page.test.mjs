#!/usr/bin/env node
/* Страница «Антиблока» целиком в jsdom: отрисовка, быстрый путь, «Открой любую
   ссылку», share target, зеркала, офлайн-копия, QR, пометка мёртвых ссылок.
   Сеть полностью подменена (harness.mjs) — тест ничего не скачивает.
   Запуск: node tools/tests/antiblock/page.test.mjs */
import { readFileSync } from 'node:fs';
import path from 'node:path';
import {
  boot, bootHtml, ciRoutes, makeFetch, hostIs, pathIs, has, jsonRes, textRes, opaque, hang, fail,
  waitFor, sleep, readAb, reporter, root, testSecret,
} from './harness.mjs';
import { runPlayerTests } from './player.test.mjs';

const r = reporter('Страница «Антиблок» в jsdom');
const ANDROID = 'Mozilla/5.0 (Linux; Android 14; Pixel 8) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/126.0 Mobile Safari/537.36';
const FAST_SPY = 'navImpl = function (u) { window.__navs.push(String(u)); };' +
  'launchApp = function (schemes, wait) { window.__launches.push({ schemes: schemes, wait: wait }); return Promise.resolve("fallback"); };';
const jsErrors = (errors) => errors.filter((e) => /TypeError|ReferenceError|SyntaxError|is not a function|is not defined|Uncaught/.test(e));
const close = (b) => { try { b.window.close(); } catch (err) { /* уже закрыт */ } };

/* ───────── 1. Страница рисуется ───────── */
{
  const b = boot({ fetch: makeFetch(ciRoutes()), prefs: { autoCheck: false } });
  const w = b.window;
  const d = w.document;
  r.check('карточки нарисованы', await waitFor(() => d.querySelectorAll('#ab-cards .card').length === 11),
    'карточек: ' + d.querySelectorAll('#ab-cards .card').length);
  r.eq('есть новые карточки', ['card-twitch', 'card-facebook', 'card-wikipedia'].every((id) => d.getElementById(id)), true);
  r.eq('навигация: 8 ссылок + настройки', d.querySelectorAll('#ab-nav a').length + (d.getElementById('ab-nav-settings') ? 1 : 0), 9);
  r.check('панель «Открой любую ссылку»', Boolean(d.getElementById('ab-link-form') && d.getElementById('ab-link-input')));
  r.check('панель плеера', Boolean(d.getElementById('ab-player-form') && d.getElementById('ab-video') && d.getElementById('ab-player-results')));
  r.eq('плеер скрыт до загрузки', d.getElementById('ab-player-box').hasAttribute('hidden'), true);
  r.check('опечатка «запустя» исправлена', !/запустя/.test(d.body.textContent));
  r.eq('результат ссылки скрыт до ввода', d.getElementById('ab-link-result').hasAttribute('hidden'), true);
  r.eq('зеркал в списке', d.querySelectorAll('#ab-mirrors li').length, 5);
  r.check('кнопка офлайн-копии', Boolean(d.getElementById('ab-offline')));
  r.check('системный статус показан', await waitFor(() => /Система проверена/.test(d.getElementById('sys-status').textContent)),
    d.getElementById('sys-status').textContent);
  r.check('статус считает клиентов YouTube', /альтернативных клиентов YouTube: 3/.test(d.getElementById('sys-status').textContent),
    d.getElementById('sys-status').textContent);
  r.eq('ошибок JS нет', jsErrors(b.errors).length, 0, b.errors.join(' | '));
  close(b);
}

/* ───────── 2. Способы YouTube и Telegram ───────── */
{
  const b = boot({ fetch: makeFetch(ciRoutes()), prefs: { autoCheck: false } });
  const w = b.window;
  const d = w.document;
  await waitFor(() => d.querySelectorAll('#ab-cards .card').length === 11);
  d.querySelector('[data-more="youtube"]').click();
  r.check('способы YouTube', await waitFor(() => d.querySelectorAll('#card-youtube [data-methods] li').length === 6),
    'методов: ' + d.querySelectorAll('#card-youtube [data-methods] li').length);
  const yt = d.getElementById('card-youtube').textContent;
  const ytUrls = [...d.querySelectorAll('#card-youtube [data-methods] li')].map((li) => li.getAttribute('data-url'));
  r.check('Invidious из instances.json', ytUrls.includes('https://inv1.example') && /\(Invidious\)/.test(yt), ytUrls.join(' '));
  r.check('Piped из instances.json', ytUrls.includes('https://piped1.example') && /\(Piped\)/.test(yt), ytUrls.join(' '));
  r.check('ретранслятор последний', /Ретранслятор/.test(yt) && /relay/.test(ytUrls[ytUrls.length - 1]));
  r.eq('кнопок «открыть» + QR по две на способ', d.querySelectorAll('#card-youtube [data-methods] .mini').length, 12);
  d.querySelector('[data-more="telegram"]').click();
  r.check('способы Telegram', await waitFor(() => d.querySelectorAll('#card-telegram [data-methods] li').length === 6),
    'методов: ' + d.querySelectorAll('#card-telegram [data-methods] li').length);
  const tg = d.getElementById('card-telegram').textContent;
  r.check('автопрокси подхвачены', /Автопрокси №1/.test(tg) && /WEB-proxy/.test(tg));
  r.check('приложение в списке способов', /Приложение Telegram/.test(tg));
  r.eq('у Telegram тоже по две кнопки', d.querySelectorAll('#card-telegram [data-methods] .mini').length, 12);
  r.eq('ошибок JS нет', jsErrors(b.errors).length, 0, b.errors.join(' | '));
  close(b);
}

/* ───────── 3. Быстрый путь: прошлый победитель отвечает — открываем сразу ───────── */
{
  const routes = ciRoutes([
    { test: hostIs('inv1.example'), respond: () => opaque(20) },
    { test: hostIs('m.youtube.com', 'www.youtube.com', 'inv2.example', 'piped1.example', 'www.youtube-nocookie.com'), respond: () => hang() },
  ]);
  const b = boot({
    fetch: makeFetch(routes),
    prefs: { autoCheck: false, timeout: 5, fastest: { youtube: { url: 'https://inv1.example', label: 'x', ts: Date.now() } } },
  });
  const w = b.window;
  await waitFor(() => w.document.querySelectorAll('#ab-cards .card').length === 11);
  const t0 = Date.now();
  w.eval("openService(findService('youtube'))");
  const opened = await waitFor(() => w.__navs.length > 0, 3000);
  const dt = Date.now() - t0;
  r.check('переход состоялся', opened, 'navs=' + JSON.stringify(w.__navs));
  r.eq('открыт прошлый победитель', w.__navs[0], 'https://inv1.example');
  r.check('быстрый путь: быстрее бюджета 700 мс', dt < 600, 'заняло ' + dt + ' мс');
  r.check('победитель запомнен', /"url":"https:\/\/inv1\.example"/.test(w.localStorage.getItem('antiblock.prefs.v1') || ''));
  close(b);
}

/* ───────── 4. Гонка: ничего не отвечает ───────── */
{
  const b = boot({ fetch: makeFetch(ciRoutes()), prefs: { autoCheck: false } });
  const w = b.window;
  const d = w.document;
  await waitFor(() => d.querySelectorAll('#ab-cards .card').length === 11);
  w.eval("openService(findService('youtube'))");
  r.check('тост об отказе', await waitFor(() => /Ни один способ не сработал/.test(d.getElementById('ab-toast').textContent)),
    d.getElementById('ab-toast').textContent);
  r.eq('перехода не было', w.__navs.length, 0);
  r.check('бейдж красный', /b-bad/.test(d.querySelector('#card-youtube [data-badge]').className));
  close(b);
}

/* ───────── 5. Приложение: не установлено — не тратим время ───────── */
{
  const base = { autoCheck: false, appFirst: true };
  // 5а: два промаха подряд за сутки → приложение не пробуем вовсе
  let b = boot({
    fetch: makeFetch(ciRoutes([{ test: hostIs('m.youtube.com'), respond: () => opaque(5) }])),
    prefs: Object.assign({}, base, { appMiss: { youtube: { n: 2, ts: Date.now() } } }),
    ua: ANDROID, spy: FAST_SPY,
  });
  let w = b.window;
  await waitFor(() => w.document.querySelectorAll('#ab-cards .card').length === 11);
  w.eval("openService(findService('youtube'))");
  r.check('5а: веб открыт', await waitFor(() => w.__navs.length > 0, 3000));
  r.eq('5а: приложение не запускалось', w.__launches.length, 0);
  close(b);

  // 5б: один промах → ждём 800 мс; 5в: без истории → 1800 мс
  b = boot({
    fetch: makeFetch(ciRoutes([{ test: hostIs('m.youtube.com'), respond: () => opaque(5) }])),
    prefs: Object.assign({}, base, { appMiss: { youtube: { n: 1, ts: Date.now() } } }),
    ua: ANDROID, spy: FAST_SPY,
  });
  w = b.window;
  await waitFor(() => w.document.querySelectorAll('#ab-cards .card').length === 11);
  w.eval("openService(findService('youtube'))");
  r.check('5б: веб открыт после приложения', await waitFor(() => w.__navs.length > 0, 3000));
  r.eq('5б: приложение пробовали один раз', w.__launches.length, 1);
  r.eq('5б: короткое ожидание', w.__launches[0] && w.__launches[0].wait, 800);
  r.eq('5б: схема Android', w.__launches[0] && w.__launches[0].schemes[0], 'vnd.youtube://');
  r.check('5б: промах записан', /"n":2/.test(w.localStorage.getItem('antiblock.prefs.v1') || ''));
  close(b);

  b = boot({
    fetch: makeFetch(ciRoutes([{ test: hostIs('m.youtube.com'), respond: () => opaque(5) }])),
    prefs: base, ua: ANDROID, spy: FAST_SPY,
  });
  w = b.window;
  await waitFor(() => w.document.querySelectorAll('#ab-cards .card').length === 11);
  w.eval("openService(findService('youtube'))");
  r.check('5в: веб открыт', await waitFor(() => w.__navs.length > 0, 3000));
  r.eq('5в: первое ожидание полное', w.__launches[0] && w.__launches[0].wait, 1800);
  close(b);
}

/* ───────── 6. «Открой любую ссылку» + следующий способ ───────── */
{
  const routes = ciRoutes([
    { test: hostIs('m.youtube.com', 'www.youtube.com', 'www.youtube-nocookie.com'), respond: () => opaque(10) },
  ]);
  const b = boot({ fetch: makeFetch(routes), prefs: { autoCheck: false, playerFirst: false } });
  const w = b.window;
  const d = w.document;
  await waitFor(() => d.querySelectorAll('#ab-cards .card').length === 11);
  d.getElementById('ab-link-input').value = 'https://youtu.be/dQw4w9WgXcQ';
  d.getElementById('ab-link-go').click();
  r.check('ссылка открыта', await waitFor(() => w.__navs.length > 0, 3000), JSON.stringify(w.__navs));
  r.eq('кнопка «смотреть здесь» видна у видео', d.getElementById('ab-link-watch').hasAttribute('hidden'), false);
  r.check('плеер не пробовался (настройка выключена)', !b.fetch.log.some((u) => /\/api\/v1\/videos\//.test(u)));
  r.eq('открыто то же видео на мобильном YouTube', w.__navs[0], 'https://m.youtube.com/watch?v=dQw4w9WgXcQ');
  r.eq('панель результата показана', d.getElementById('ab-link-result').hasAttribute('hidden'), false);
  r.check('статус: открыт мобильный YouTube', /Открываю: Мобильный YouTube/.test(d.getElementById('ab-link-status').textContent),
    d.getElementById('ab-link-status').textContent);
  r.eq('в поле — разобранный адрес', d.getElementById('ab-link-input').value, 'https://youtu.be/dQw4w9WgXcQ');
  r.eq('кнопка «следующий способ» видна', d.getElementById('ab-link-next').hasAttribute('hidden'), false);
  const st = JSON.parse(w.sessionStorage.getItem('antiblock.link.v1') || '{}');
  r.eq('опробованный способ запомнен', st.tried && st.tried[0], w.__navs[0]);
  r.check('способы перечислены', d.querySelectorAll('#ab-link-methods li').length >= 6,
    'методов: ' + d.querySelectorAll('#ab-link-methods li').length);

  // «Не открылось»: первый способ умер — берём следующий, не повторяясь
  routes.unshift({ test: hostIs('m.youtube.com'), respond: () => fail() });
  w.eval("openLink('https://youtu.be/dQw4w9WgXcQ', { next: true })");
  r.check('следующий способ открыт', await waitFor(() => w.__navs.length > 1, 3000), JSON.stringify(w.__navs));
  r.eq('следующий — официальный сайт', w.__navs[1], 'https://www.youtube.com/watch?v=dQw4w9WgXcQ');
  r.eq('ошибок JS нет', jsErrors(b.errors).length, 0, b.errors.join(' | '));
  close(b);
}

/* ───────── 7. Плохая ссылка ───────── */
{
  const b = boot({ fetch: makeFetch(ciRoutes()), prefs: { autoCheck: false } });
  const w = b.window;
  const d = w.document;
  await waitFor(() => d.querySelectorAll('#ab-cards .card').length === 11);
  d.getElementById('ab-link-input').value = 'привет';
  d.getElementById('ab-link-go').click();
  r.check('честная подсказка', await waitFor(() => /Не нашёл ссылку/.test(d.getElementById('ab-toast').textContent)),
    d.getElementById('ab-toast').textContent);
  r.eq('перехода не было', w.__navs.length, 0);
  close(b);
}

/* ───────── 8. Share target: ссылку «поделились» в приложение ───────── */
{
  const routes = ciRoutes([{ test: hostIs('t.me'), respond: () => opaque(10) }]);
  const b = boot({
    url: 'https://m98978672-boop.github.io/games/antiblock/?url=' + encodeURIComponent('https://t.me/durov/123'),
    fetch: makeFetch(routes), prefs: { autoCheck: false, playerFirst: false }, spy: FAST_SPY,
  });
  const w = b.window;
  r.check('shared-ссылка открыта сама', await waitFor(() => w.__navs.length > 0, 3000), JSON.stringify(w.__navs));
  r.eq('открыт предпросмотр поста', w.__navs[0], 'https://t.me/s/durov/123');
  r.eq('адрес очищен от параметров', w.location.search, '');
  close(b);

  const b2 = boot({
    url: 'https://m98978672-boop.github.io/games/antiblock/#open=' + encodeURIComponent('https://www.youtube.com/watch?v=abcdefghijk'),
    fetch: makeFetch(ciRoutes([{ test: hostIs('m.youtube.com', 'www.youtube.com'), respond: () => opaque(10) }])),
    prefs: { autoCheck: false, playerFirst: false }, spy: FAST_SPY,
  });
  r.check('#open= тоже работает', await waitFor(() => b2.window.__navs.length > 0, 3000), JSON.stringify(b2.window.__navs));
  r.eq('то же видео', b2.window.__navs[0], 'https://m.youtube.com/watch?v=abcdefghijk');
  close(b2);
}

/* ───────── 9. Зеркала ───────── */
{
  const routes = ciRoutes([
    { test: hostIs('cdn.jsdelivr.net', 'cdn.statically.io', 'm98978672-boop.github.io'), respond: () => opaque(5) },
    { test: hostIs('fastly.jsdelivr.net', 'gcore.jsdelivr.net'), respond: () => fail() },
  ]);
  const b = boot({ fetch: makeFetch(routes), prefs: { autoCheck: false } });
  const w = b.window;
  const d = w.document;
  await waitFor(() => d.querySelectorAll('#ab-cards .card').length === 11);
  await w.eval('checkMirrors()');
  r.eq('зеркал пять', d.querySelectorAll('#ab-mirrors li').length, 5);
  r.eq('живых три', d.querySelectorAll('#ab-mirrors .dot.d-ok').length, 3);
  r.eq('мёртвых два', d.querySelectorAll('#ab-mirrors .dot.d-bad').length, 2);
  r.check('статус зеркал', /Отвечают 3 из 5/.test(d.getElementById('ab-mirrors-status').textContent),
    d.getElementById('ab-mirrors-status').textContent);
  r.check('текущее зеркало помечено', /ты сейчас здесь/.test(d.getElementById('ab-mirrors').textContent));
  close(b);
}

/* ───────── 10. Офлайн-копия: один файл, данные внутри ───────── */
{
  const file = (name) => ({ test: has(name), respond: () => textRes(readAb(name)) });
  const threeProxies = { test: pathIs('proxies.json'), respond: () => jsonRes({
    count: 3, updated: new Date().toISOString(), proxies: [
      { server: '1.1.1.1', port: 443, secret: testSecret(1), ms: 40 },
      { server: '2.2.2.2', port: 443, secret: testSecret(3), ms: 60 },
      { server: 'web.example', port: 443, secret: testSecret(2), type: 'web' },
    ],
  }) };
  const routes = [
    threeProxies,
    file('index.html'), file('style.css'), file('crypto.js'), file('services.js'), file('opener.js'), file('player.js'),
    file('vendor/qrcode.js'), file('vendor/hls.min.js'), file('app.js'),
    { test: has('shared/tokens.css'), respond: () => textRes(readAb('../shared/tokens.css')) },
    file('../shared/engine-bootstrap.js'), file('../shared/engine.js'),
    ...ciRoutes(),
  ];
  const b = boot({ fetch: makeFetch(routes), prefs: { autoCheck: false } });
  const w = b.window;
  const d = w.document;
  await waitFor(() => d.querySelectorAll('#ab-cards .card').length === 11);
  const built = await w.eval('buildOfflineCopy()');
  const html = String(built && built.html);
  r.eq('прокси в копии', built && built.proxies, 3);
  r.check('это целый HTML', html.startsWith('<!doctype html>'));
  // Структуру проверяем разбором, а не регуляркой: в комментариях движка
  // тоже встречается текст «<script src=…», но это не внешний скрипт.
  const parsed = new w.DOMParser().parseFromString(html, 'text/html');
  r.eq('внешних скриптов нет', parsed.querySelectorAll('script[src]').length, 0);
  r.eq('внешних стилей нет', parsed.querySelectorAll('link[rel="stylesheet"]').length, 0);
  r.eq('манифест убран', parsed.querySelectorAll('link[rel="manifest"]').length, 0);
  r.check('стили вшиты', /<style>/.test(html) && html.includes('--bg'));
  const firstStyle = (html.match(/<style>([\s\S]*?)<\/style>/) || [])[1] || '';
  r.check('токены вшиты: стиль начинается не с @import', firstStyle.length > 0 && !/^\s*@import/.test(firstStyle) && /:root/.test(firstStyle),
    firstStyle.slice(0, 60));
  r.check('данные вшиты', ['ab-embed-proxies', 'ab-embed-status', 'ab-embed-instances'].every((id) => html.includes('id="' + id + '"')));
  r.check('метка офлайн-копии', /name="ab-offline"/.test(html) && /id="ab-offline-banner"/.test(html));
  r.eq('плашка офлайн-копии одна', parsed.querySelectorAll('#ab-offline-banner').length, 1);
  r.check('плеер вшит в копию', parsed.querySelectorAll('#ab-player-form').length === 1 && /videoIdFrom/.test(html));
  r.check('hls.js вшит в копию', /attachMedia/.test(html) && !parsed.querySelector('script[src="vendor/hls.min.js"]'));
  r.check('размер вменяемый', html.length > 100000, 'байт: ' + html.length);

  // Копия работает без сети: всё из вшитых данных
  const off = bootHtml(html, { fetch: makeFetch([]), prefs: { autoCheck: false }, noScripts: true });
  const ow = off.window;
  const od = ow.document;
  r.check('копия рисует карточки', await waitFor(() => od.querySelectorAll('#ab-cards .card').length === 11));
  r.eq('плашка офлайн-копии видна', od.getElementById('ab-offline-banner').hasAttribute('hidden'), false);
  r.check('плашка говорит, что это копия', /офлайн-копия/.test(od.getElementById('ab-offline-banner').textContent));
  r.check('статус из вшитых данных', await waitFor(() => /Система проверена/.test(od.getElementById('sys-status').textContent)),
    od.getElementById('sys-status').textContent);
  od.querySelector('[data-more="telegram"]').click();
  r.check('прокси из копии', await waitFor(() => /Автопрокси №2/.test(od.getElementById('card-telegram').textContent)),
    od.getElementById('card-telegram').textContent.slice(0, 200));
  r.check('это не аварийные seed-ы', !/резервный встроенный список/.test(od.getElementById('card-telegram').textContent));
  r.check('плеер есть в копии', Boolean(od.getElementById('ab-player-form')) && typeof ow.videoIdFrom === 'function');
  od.querySelector('[data-more="youtube"]').click();
  r.check('инстансы из копии', await waitFor(() => [...od.querySelectorAll('#card-youtube [data-methods] li')]
    .some((li) => li.getAttribute('data-url') === 'https://inv1.example')));
  r.eq('ошибок JS в копии нет', jsErrors(off.errors).length, 0, off.errors.join(' | '));
  close(off);

  // Кнопка скачивания
  d.getElementById('ab-offline').click();
  r.check('кнопка отдаёт файл', await waitFor(() => /antiblock-offline\.html готов/.test(d.getElementById('ab-offline-status').textContent)),
    d.getElementById('ab-offline-status').textContent);
  close(b);
}

/* ───────── 11. Мёртвая ссылка помечается ───────── */
{
  const routes = [
    { test: pathIs('status.json'), respond: () => jsonRes({
      updated: new Date().toISOString(), relay: true,
      pages: { antiblock: true, vpn: true }, proxies: { count: 2 },
      subs: { jsdelivrVless: 494, mirror: 494 },
      links: { checked: 60, dead: ['https://www.newpipe.net/'], unknown: 0 },
    }) },
    ...ciRoutes(),
  ];
  const b = boot({ fetch: makeFetch(routes), prefs: { autoCheck: false } });
  const d = b.window.document;
  r.check('ссылка помечена', await waitFor(() => d.querySelectorAll('a.link-dead').length === 1));
  r.check('пометка видна словами', /может быть мертва/.test((d.querySelector('a.link-dead') || {}).textContent || ''));
  r.check('статус упоминает мёртвую', /Мёртвых ссылок: 1/.test(d.getElementById('sys-status').textContent),
    d.getElementById('sys-status').textContent);
  close(b);
}

/* ───────── 12. QR-чип ───────── */
{
  const b = boot({ fetch: makeFetch(ciRoutes()), prefs: { autoCheck: false } });
  const w = b.window;
  const d = w.document;
  await waitFor(() => d.querySelectorAll('#ab-cards .card').length === 11);
  d.querySelector('[data-more="youtube"]').click();
  await waitFor(() => d.querySelectorAll('#card-youtube [data-methods] li').length === 6);
  d.querySelector('#card-youtube [data-methods] .qr-chip').click();
  r.eq('модалка открыта', d.getElementById('qr-modal').hasAttribute('hidden'), false);
  r.check('QR построен', Boolean(d.querySelector('#qr-img svg')));
  r.eq('в модалке адрес способа', d.getElementById('qr-url').textContent, 'https://m.youtube.com');
  d.dispatchEvent(new w.KeyboardEvent('keydown', { key: 'Escape' }));
  r.eq('Esc закрывает', d.getElementById('qr-modal').hasAttribute('hidden'), true);
  close(b);
}

/* ───────── 13. Манифест и service worker ───────── */
{
  const m = JSON.parse(readFileSync(path.join(root, 'antiblock/manifest.webmanifest'), 'utf8'));
  r.eq('share target: действие', m.share_target && m.share_target.action, './');
  r.eq('share target: параметр url', m.share_target && m.share_target.params && m.share_target.params.url, 'url');
  r.eq('ярлыки приложения', Array.isArray(m.shortcuts) ? m.shortcuts.length : 0, 4);
  r.check('ярлык плеера', Array.isArray(m.shortcuts) && m.shortcuts.some((x) => x.url === './#ab-player'));
  r.eq('иконки на месте', Array.isArray(m.icons) ? m.icons.length : 0, 3);
  const sw = readAb('sw.js');
  r.check('SW v19', sw.includes("'antiblock-v19'"));
  r.check('SW кэширует opener.js', sw.includes("'./opener.js'"));
  r.check('SW кэширует player.js', sw.includes("'./player.js'"));
  r.check('SW кэширует hls.min.js', sw.includes("'./vendor/hls.min.js'"));
  r.check('SW обновляет instances.json', sw.includes('instances.json'));
  r.check('SW: фоновая синхронизация', sw.includes('periodicsync'));
  r.check('opener.js подключён на странице', readAb('index.html').includes('<script src="opener.js"></script>'));
  r.check('player.js подключён на странице', readAb('index.html').includes('<script src="player.js"></script>'));
  r.check('hls.min.js подключён на странице', readAb('index.html').includes('<script src="vendor/hls.min.js"></script>'));
  r.check('hls.min.js — тот же файл, что в пакете (без правок)', readAb('vendor/hls.min.js').length > 500000 && /hls\.js/.test(readAb('vendor/NOTICE.txt')) && /Apache License/.test(readAb('vendor/hls.LICENSE.txt')));
}

/* ───────── 14. Встроенный плеер: поиск и просмотр ───────── */
const PLAYER_VIDEO = {
  title: 'Me at the zoo <img src=x onerror=alert(1)>',
  videoId: 'dQw4w9WgXcQ',
  author: 'jawed',
  lengthSeconds: 19,
  viewCount: 450245039,
  videoThumbnails: [{ quality: 'medium', url: 'https://inv1.example/vi/dQw4w9WgXcQ/mqdefault.jpg' }],
  formatStreams: [
    { url: 'https://inv1.example/videoplayback?itag=18', itag: '18', type: 'video/mp4', qualityLabel: '360p', bitrate: '500000' },
    { url: 'https://inv1.example/videoplayback?itag=22', itag: '22', type: 'video/mp4', qualityLabel: '720p', bitrate: '1500000' },
  ],
  adaptiveFormats: [{ url: 'https://inv1.example/videoplayback?itag=140', itag: '140', type: 'audio/mp4', bitrate: '128000' }],
  hlsUrl: 'https://inv1.example/api/manifest/hls_variant/dQw4w9WgXcQ/index.m3u8',
  recommendedVideos: [{ videoId: 'A1qrLO8KQiI', title: 'Похожее', author: 'V', lengthSeconds: 32, viewCount: 10, videoThumbnails: [{ quality: 'medium', url: 'https://inv1.example/vi/A1qrLO8KQiI/mqdefault.jpg' }] }],
};
const HLS_URL = PLAYER_VIDEO.hlsUrl + '?local=true';
/* Заглушка <video>: в jsdom видео не играет. Поставили поток → через мгновение
   либо «играет» (playing), либо ошибка, если адрес в window.__badStreams.
   Порядок событий пишем в window.__events — по нему видно, как плеер перебирал
   источники. */
const mediaSpy = (bad = [], extra = [], hang = []) => [
  'navImpl = function (u) { window.__navs.push(String(u)); };',
  'window.__badStreams = ' + JSON.stringify(bad) + '; window.__hangStreams = ' + JSON.stringify(hang) + '; window.__events = []; window.__srcs = []; window.__hlsBad = false;',
  "Object.defineProperty(HTMLMediaElement.prototype, 'readyState', { configurable: true, get() { return this.__ready || 0; } });",
  "Object.defineProperty(HTMLMediaElement.prototype, 'src', {",
  '  configurable: true,',
  "  get() { return this.getAttribute('src') || ''; },",
  '  set(v) {',
  "    this.setAttribute('src', String(v)); window.__srcs.push(String(v)); window.__events.push('src:' + String(v));",
  '    this.__ready = 0;',
  '    setTimeout(() => {',
  '      if (window.__hangStreams.some((b) => String(v).indexOf(b) >= 0)) return;',
  '      if (window.__badStreams.some((b) => String(v).indexOf(b) >= 0)) { window.__events.push("error"); this.dispatchEvent(new Event("error")); return; }',
  '      this.__ready = 4; window.__events.push("playing"); this.dispatchEvent(new Event("playing"));',
  '    }, 5);',
  '  },',
  '});',
  'HTMLMediaElement.prototype.play = function () { return Promise.resolve(); };',
  'HTMLMediaElement.prototype.load = function () { this.__ready = 0; };',
  ...extra,
].join('\n');
/* Заглушка hls.js: страница общается с библиотекой только через этот интерфейс. */
const HLS_LINES = [
  'window.Hls = function (cfg) { this.cfg = cfg; this.levels = []; this.currentLevel = -1; this.handlers = {}; window.__hls = this; window.__hlsCalls = []; };',
  'window.Hls.isSupported = function () { return true; };',
  'window.Hls.Events = { MANIFEST_PARSED: "hlsManifestParsed", ERROR: "hlsError", FRAG_LOADED: "hlsFragLoaded" };',
  'window.Hls.ErrorTypes = { NETWORK_ERROR: "networkError", MEDIA_ERROR: "mediaError" };',
  'window.Hls.prototype.loadSource = function (u) { window.__hlsCalls.push("loadSource:" + u); window.__events.push("hls:load"); };',
  'window.Hls.prototype.attachMedia = function (v) { window.__hlsCalls.push("attachMedia"); window.__events.push("hls:attach"); setTimeout(() => { if (window.__hlsBad) return; v.__ready = 4; window.__events.push("playing"); v.dispatchEvent(new Event("playing")); }, 5); };',
  'window.Hls.prototype.on = function (ev, fn) { this.handlers[ev] = fn; };',
  'window.Hls.prototype.startLoad = function () { window.__hlsCalls.push("startLoad"); };',
  'window.Hls.prototype.recoverMediaError = function () { window.__hlsCalls.push("recover"); };',
  'window.Hls.prototype.destroy = function () { window.__hlsCalls.push("destroy"); };',
];
const HLS_SPY = mediaSpy([], HLS_LINES);
const srcEvents = (w) => (w.__events || []).map((e) => (e.indexOf('src:') === 0 ? 'src' : e));
const HLS_ONLY = {
  title: 'Только HLS', videoId: 'dQw4w9WgXcQ', author: 'jawed', lengthSeconds: 19, viewCount: 1,
  videoThumbnails: [], formatStreams: [],
  adaptiveFormats: [{ url: 'https://inv1.example/videoplayback?itag=140', itag: '140', type: 'audio/mp4', bitrate: '128000' }],
  hlsUrl: 'https://inv1.example/api/manifest/hls_variant/dQw4w9WgXcQ/index.m3u8',
  recommendedVideos: [],
};
{
  const routes = ciRoutes([
    { test: has('/api/v1/search'), respond: () => jsonRes([
      { type: 'video', title: 'Me at the zoo', videoId: 'dQw4w9WgXcQ', author: 'jawed', lengthSeconds: 19, viewCount: 450245039, videoThumbnails: [{ quality: 'medium', url: 'https://inv1.example/vi/dQw4w9WgXcQ/mqdefault.jpg' }] },
      { type: 'channel', title: 'jawed', author: 'jawed' },
      { type: 'video', title: 'Второе', videoId: 'A1qrLO8KQiI', author: 'V', lengthSeconds: 32, viewCount: 10, videoThumbnails: [] },
    ]) },
    { test: has('/api/v1/videos/'), respond: () => jsonRes(PLAYER_VIDEO) },
  ]);
  const b = boot({ fetch: makeFetch(routes), prefs: { autoCheck: false }, spy: mediaSpy() });
  const w = b.window;
  const d = w.document;
  await waitFor(() => d.querySelectorAll('#ab-cards .card').length === 11);
  d.getElementById('ab-player-input').value = 'me at the zoo';
  d.getElementById('ab-player-go').click();
  r.check('результаты поиска', await waitFor(() => d.querySelectorAll('#ab-player-results .player-pick').length === 2),
    'карточек: ' + d.querySelectorAll('#ab-player-results .player-pick').length);
  r.check('в списке только видео', /Me at the zoo/.test(d.getElementById('ab-player-results').textContent) && !/jawedКанал/.test(d.getElementById('ab-player-results').textContent));
  r.check('заголовок списка', /Результаты: me at the zoo/.test((d.querySelector('.player-heading') || {}).textContent || ''));
  r.check('карточка показывает автора и время', /jawed · 0:19 · 450,2 млн просм\./.test(d.querySelector('.player-pick').textContent),
    d.querySelector('.player-pick').textContent);

  // Тап по результату — видео играет прямо на странице.
  d.querySelector('#ab-player-results .player-pick').click();
  r.check('видео загружено', await waitFor(() => d.getElementById('ab-video').getAttribute('src') === 'https://inv1.example/videoplayback?itag=22'),
    d.getElementById('ab-video').getAttribute('src'));
  r.eq('плеер показан', d.getElementById('ab-player-box').hasAttribute('hidden'), false);
  r.eq('название — текстом', d.getElementById('ab-video-title').textContent, PLAYER_VIDEO.title);
  r.eq('название не стало разметкой', d.getElementById('ab-video-title').querySelectorAll('img').length, 0);
  r.check('автор, просмотры, длительность', /jawed · 450,2 млн просмотров · 0:19/.test(d.getElementById('ab-video-author').textContent),
    d.getElementById('ab-video-author').textContent);
  r.check('варианты качества', await waitFor(() => JSON.stringify([...d.getElementById('ab-video-quality').options].map((o) => o.value)) === JSON.stringify(['auto', '720p', '360p'])),
    [...d.getElementById('ab-video-quality').options].map((o) => o.value).join(','));
  r.eq('похожие видео', d.querySelectorAll('#ab-player-results .player-pick').length, 1);
  r.eq('похожее — то самое', d.querySelector('#ab-player-results .player-pick').getAttribute('data-video-id'), 'A1qrLO8KQiI');
  r.check('статус: видео играет', await waitFor(() => /Видео играет: Invidious inv1\.example/.test(d.getElementById('ab-player-status').textContent)),
    d.getElementById('ab-player-status').textContent);
  r.check('адрес обновлён', await waitFor(() => /#watch=dQw4w9WgXcQ$/.test(w.location.hash)), w.location.hash);
  r.check('источник запомнен', await waitFor(() => /"playerSrc":\{"kind":"invidious","base":"https:\/\/inv1\.example"/.test(w.localStorage.getItem('antiblock.prefs.v1') || '')),
    w.localStorage.getItem('antiblock.prefs.v1') || '');

  // Только звук: трафика в разы меньше.
  const audio = d.getElementById('ab-video-audio');
  audio.checked = true;
  audio.dispatchEvent(new w.Event('change'));
  r.eq('только звук: поток', d.getElementById('ab-video').getAttribute('src'), 'https://inv1.example/videoplayback?itag=140');
  r.eq('качество заблокировано', d.getElementById('ab-video-quality').disabled, true);
  audio.checked = false;
  audio.dispatchEvent(new w.Event('change'));
  r.eq('вернули видео', d.getElementById('ab-video').getAttribute('src'), 'https://inv1.example/videoplayback?itag=22');

  // Явное качество.
  const sel = d.getElementById('ab-video-quality');
  sel.value = '360p';
  sel.dispatchEvent(new w.Event('change'));
  r.eq('выбрано 360p', d.getElementById('ab-video').getAttribute('src'), 'https://inv1.example/videoplayback?itag=18');
  r.eq('ошибок JS нет', jsErrors(b.errors).length, 0, b.errors.join(' | '));
  close(b);
}

/* ───────── 15. Плеер: Invidious молчит — отдаёт Piped; молчат все — честный отказ ───────── */
{
  const piped = {
    title: 'Me at the zoo', uploader: 'jawed', duration: 19, views: 5,
    thumbnailUrl: 'https://i.ytimg.com/vi/dQw4w9WgXcQ/hqdefault.jpg',
    videoStreams: [{ url: 'https://api1.example/videoplayback?itag=18', itag: 18, format: 'MPEG_4', quality: '360p', videoOnly: false, bitrate: 500000, width: 640, height: 360 }],
    audioStreams: [{ url: 'https://api1.example/videoplayback?itag=140', itag: 140, format: 'M4A', bitrate: 128000 }],
    relatedStreams: [],
  };
  const routes = ciRoutes([
    { test: has('/api/v1/videos/'), respond: () => fail() },
    { test: has('/streams/'), respond: () => jsonRes(piped) },
  ]);
  let b = boot({ fetch: makeFetch(routes), prefs: { autoCheck: false }, spy: mediaSpy() });
  let w = b.window;
  let d = w.document;
  await waitFor(() => d.querySelectorAll('#ab-cards .card').length === 11);
  d.getElementById('ab-player-input').value = 'https://youtu.be/dQw4w9WgXcQ';
  d.getElementById('ab-player-go').click();
  r.check('Piped отдал видео', await waitFor(() => d.getElementById('ab-video').getAttribute('src') === 'https://api1.example/videoplayback?itag=18'),
    d.getElementById('ab-video').getAttribute('src'));
  r.check('статус называет источник', await waitFor(() => /Видео играет: Piped api1\.example/.test(d.getElementById('ab-player-status').textContent)),
    d.getElementById('ab-player-status').textContent);
  r.check('оба Invidious были опрошены', b.fetch.log.some((u) => u.includes('inv1.example/api/v1/videos')) && b.fetch.log.some((u) => u.includes('inv2.example/api/v1/videos')));
  close(b);

  b = boot({
    fetch: makeFetch(ciRoutes([{ test: hostIs('inv1.example', 'inv2.example', 'api1.example'), respond: () => fail() }])),
    prefs: { autoCheck: false }, spy: mediaSpy(),
  });
  w = b.window;
  d = w.document;
  await waitFor(() => d.querySelectorAll('#ab-cards .card').length === 11);
  w.eval("playVideo('dQw4w9WgXcQ')");
  r.check('честный отказ', await waitFor(() => /Ни один альтернативный клиент не отдал/.test(d.getElementById('ab-player-status').textContent)),
    d.getElementById('ab-player-status').textContent);
  r.eq('плеер остался скрыт', d.getElementById('ab-player-box').hasAttribute('hidden'), true);
  r.eq('перехода не было', w.__navs.length, 0);
  w.eval("playVideo('не-видео')");
  r.check('кривой id — честная подсказка', /не похоже на ссылку или id/.test(d.getElementById('ab-player-status').textContent),
    d.getElementById('ab-player-status').textContent);
  close(b);

  // Прошлый источник пробуется первым — он уже отдал видео с этой сети.
  b = boot({
    fetch: makeFetch(ciRoutes([{ test: has('/streams/'), respond: () => jsonRes(piped) }])),
    prefs: { autoCheck: false, playerSrc: { kind: 'piped', base: 'https://api1.example', ts: Date.now() } }, spy: mediaSpy(),
  });
  w = b.window;
  d = w.document;
  await waitFor(() => d.querySelectorAll('#ab-cards .card').length === 11);
  w.eval("playVideo('dQw4w9WgXcQ')");
  r.check('прошлый источник сработал', await waitFor(() => d.getElementById('ab-video').getAttribute('src') === 'https://api1.example/videoplayback?itag=18'),
    d.getElementById('ab-video').getAttribute('src'));
  r.eq('первый запрос — к нему', b.fetch.log.filter((u) => /\/streams\/|\/api\/v1\/videos\//.test(u))[0], 'https://api1.example/streams/dQw4w9WgXcQ');
  close(b);
}

/* ───────── 15б. Плеер: только HLS — играет там, где браузер его понимает ───────── */
{
  const routes = ciRoutes([{ test: has('/api/v1/videos/'), respond: () => jsonRes(HLS_ONLY) }]);
  let b = boot({ fetch: makeFetch(routes), prefs: { autoCheck: false }, spy: mediaSpy() });
  await waitFor(() => b.window.document.querySelectorAll('#ab-cards .card').length === 11);
  b.window.eval("playVideo('dQw4w9WgXcQ')");
  r.check('HLS не поддержан — честная подсказка', await waitFor(() => /нет прямого потока/.test(b.window.document.getElementById('ab-player-status').textContent)),
    b.window.document.getElementById('ab-player-status').textContent);
  close(b);

  b = boot({
    fetch: makeFetch(routes), prefs: { autoCheck: false },
    spy: mediaSpy([], ["HTMLMediaElement.prototype.canPlayType = function () { return 'maybe'; };"]),
  });
  await waitFor(() => b.window.document.querySelectorAll('#ab-cards .card').length === 11);
  b.window.eval("playVideo('dQw4w9WgXcQ')");
  r.check('HLS поддержан — играет поток', await waitFor(() => b.window.document.getElementById('ab-video').getAttribute('src') === HLS_ONLY.hlsUrl + '?local=true'),
    b.window.document.getElementById('ab-video').getAttribute('src'));
  r.check('статус: играет', await waitFor(() => /Видео играет: Invidious inv1\.example/.test(b.window.document.getElementById('ab-player-status').textContent)),
    b.window.document.getElementById('ab-player-status').textContent);
  close(b);
}

/* ───────── 15бис. Плеер: Chrome отвечает «maybe» на HLS — играет всё равно hls.js ───────── */
{
  const noStreams = Object.assign({}, HLS_ONLY, { adaptiveFormats: [] });
  const b = boot({
    fetch: makeFetch(ciRoutes([{ test: has('inv1.example/api/v1/videos/'), respond: () => jsonRes(noStreams) }])),
    prefs: { autoCheck: false },
    spy: mediaSpy([], HLS_LINES.concat(["HTMLMediaElement.prototype.canPlayType = function () { return 'maybe'; };"])),
  });
  const w = b.window;
  const d = w.document;
  await waitFor(() => d.querySelectorAll('#ab-cards .card').length === 11);
  w.eval("playVideo('dQw4w9WgXcQ')");
  r.check('манифест отдан hls.js, а не <video>', await waitFor(() => (w.__hlsCalls || []).some((c) => c.indexOf('loadSource:' + HLS_URL) === 0) &&
    d.getElementById('ab-video').getAttribute('src') === null), JSON.stringify(w.__hlsCalls));
  r.check('статус: играет через HLS', await waitFor(() => /Видео играет через HLS: Invidious inv1\.example/.test(d.getElementById('ab-player-status').textContent)),
    d.getElementById('ab-player-status').textContent);
  close(b);

  // Safari: hls.js есть, но нативный HLS надёжнее — отдаём манифест самому <video>.
  const s = boot({
    fetch: makeFetch(ciRoutes([{ test: has('inv1.example/api/v1/videos/'), respond: () => jsonRes(noStreams) }])),
    prefs: { autoCheck: false }, ua: 'Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7) AppleWebKit/605.1.15 (KHTML, like Gecko) Version/17.0 Safari/605.1.15',
    spy: mediaSpy([], HLS_LINES.concat(["HTMLMediaElement.prototype.canPlayType = function () { return 'maybe'; };"])),
  });
  const sw = s.window;
  await waitFor(() => sw.document.querySelectorAll('#ab-cards .card').length === 11);
  sw.eval("playVideo('dQw4w9WgXcQ')");
  r.check('Safari: нативный HLS', await waitFor(() => sw.document.getElementById('ab-video').getAttribute('src') === HLS_URL),
    sw.document.getElementById('ab-video').getAttribute('src'));
  r.eq('Safari: hls.js не трогали', sw.__hlsCalls, undefined);
  close(s);
}

/* ───────── 15в. Плеер: прямых потоков нет — играет hls.js ───────── */
{
  const noStreams = Object.assign({}, HLS_ONLY, { adaptiveFormats: [] }); // только манифест, потоков нет
  const b = boot({
    fetch: makeFetch(ciRoutes([{ test: has('inv1.example/api/v1/videos/'), respond: () => jsonRes(noStreams) }])),
    prefs: { autoCheck: false }, spy: HLS_SPY,
  });
  const w = b.window;
  const d = w.document;
  await waitFor(() => d.querySelectorAll('#ab-cards .card').length === 11);
  w.eval("playVideo('dQw4w9WgXcQ')");
  r.check('hls.js: манифест запрошен', await waitFor(() => (w.__hlsCalls || []).indexOf('loadSource:' + HLS_ONLY.hlsUrl + '?local=true') >= 0),
    JSON.stringify(w.__hlsCalls));
  r.check('статус: играет HLS', await waitFor(() => /Видео играет через HLS: Invidious inv1\.example/.test(d.getElementById('ab-player-status').textContent)),
    d.getElementById('ab-player-status').textContent);
  r.check('hls.js: подключён к <video>', (w.__hlsCalls || []).includes('attachMedia'));
  r.eq('у <video> нет прямого src', d.getElementById('ab-video').getAttribute('src'), null);
  r.eq('галочка «Только звук» отключена', d.getElementById('ab-video-audio').disabled, true);

  // Манифест разобран — уровни качества из него, дубликаты высот убраны.
  w.__hls.levels = [{ height: 1080 }, { height: 720 }, { height: 360 }, { height: 1080 }];
  w.__hls.handlers.hlsManifestParsed();
  const levels = [...d.getElementById('ab-video-quality').options].map((o) => o.value);
  r.check('уровни качества из манифеста', JSON.stringify(levels) === JSON.stringify(['auto', '1080p', '720p', '360p']), levels.join(','));
  r.eq('авто: уровень не фиксирован', w.__hls.currentLevel, -1);
  const sel = d.getElementById('ab-video-quality');
  sel.value = '720p';
  sel.dispatchEvent(new w.Event('change'));
  r.eq('выбрано 720p', w.__hls.currentLevel, 1);
  r.eq('манифест не перезапрошен', (w.__hlsCalls || []).filter((c) => c.indexOf('loadSource:') === 0).length, 1);
  w.eval("playerCurrent.quality = '900p'; applyStream();"); // уровня нет — берём ближайший ниже
  r.eq('нет такого уровня — ближайший ниже', w.__hls.currentLevel, 1);
  r.eq('в списке остаётся авто', sel.value, 'auto');

  // Фатальная ошибка сети: одна попытка восстановиться, дальше — честный отказ.
  w.__hls.handlers.hlsError(null, { fatal: true, type: 'networkError' });
  r.check('повторная загрузка', (w.__hlsCalls || []).includes('startLoad'));
  w.__hls.handlers.hlsError(null, { fatal: true, type: 'networkError' });
  r.check('вторая фатальная — отказ', await waitFor(() => /HLS не воспроизвёлся/.test(d.getElementById('ab-player-status').textContent)),
    d.getElementById('ab-player-status').textContent);
  r.check('hls.js уничтожен', (w.__hlsCalls || []).includes('destroy'));
  r.eq('ошибок JS нет', jsErrors(b.errors).length, 0, b.errors.join(' | '));
  close(b);
}

/* ───────── 15г. Плеер: прямой поток не пошёл — автоматический переход на HLS ───────── */
{
  const b = boot({
    fetch: makeFetch(ciRoutes([{ test: has('inv1.example/api/v1/videos/'), respond: () => jsonRes(PLAYER_VIDEO) }])),
    prefs: { autoCheck: false }, spy: mediaSpy(['inv1.example/videoplayback'], HLS_LINES),
  });
  const w = b.window;
  const d = w.document;
  await waitFor(() => d.querySelectorAll('#ab-cards .card').length === 11);
  w.eval("playVideo('dQw4w9WgXcQ')");
  r.check('сначала прямой поток', await waitFor(() => (w.__srcs || [])[0] === 'https://inv1.example/videoplayback?itag=22'),
    JSON.stringify(w.__srcs));
  r.check('порядок: прямой поток → ошибка → HLS → играет',
    await waitFor(() => JSON.stringify(srcEvents(w)) === JSON.stringify(['src', 'error', 'hls:load', 'hls:attach', 'playing'])),
    JSON.stringify(w.__events));
  r.check('статус: играет HLS', await waitFor(() => /Видео играет через HLS: Invidious inv1\.example/.test(d.getElementById('ab-player-status').textContent)),
    d.getElementById('ab-player-status').textContent);
  r.eq('у <video> нет прямого src', d.getElementById('ab-video').getAttribute('src'), null);
  // Смена качества не возвращает на неработающий прямой поток.
  w.__hls.levels = [{ height: 720 }, { height: 360 }];
  w.__hls.handlers.hlsManifestParsed();
  const sel = d.getElementById('ab-video-quality');
  sel.value = '360p';
  sel.dispatchEvent(new w.Event('change'));
  r.eq('остались на HLS', d.getElementById('ab-video').getAttribute('src'), null);
  r.eq('уровень 360p', w.__hls.currentLevel, 1);
  r.eq('прямой поток повторно не ставился', (w.__srcs || []).length, 1);
  // HLS тоже сломался — честное сообщение, без нового подключения.
  w.__hlsBad = true;
  w.__hls.handlers.hlsError(null, { fatal: true, type: 'otherError' });
  r.check('HLS не воспроизвёлся', await waitFor(() => /HLS не воспроизвёлся/.test(d.getElementById('ab-player-status').textContent)),
    d.getElementById('ab-player-status').textContent);
  d.getElementById('ab-video').dispatchEvent(new w.Event('error'));
  await sleep(60);
  r.eq('повторно HLS не подключается', (w.__hlsCalls || []).filter((c) => c.indexOf('loadSource:') === 0).length, 1);
  r.check('честное сообщение', /HLS не воспроизвёлся/.test(d.getElementById('ab-player-status').textContent),
    d.getElementById('ab-player-status').textContent);
  r.eq('ошибок JS нет', jsErrors(b.errors).length, 0, b.errors.join(' | '));
  close(b);
}

/* ───────── 15е. Плеер: первый инстанс не играет — берём следующий (как в жизни: поток Piped заблокирован) ───────── */
{
  const piped = {
    title: 'Me at the zoo', uploader: 'jawed', duration: 19, views: 5, thumbnailUrl: '',
    videoStreams: [{ url: 'https://api1.example/videoplayback?itag=18', itag: 18, format: 'MPEG_4', quality: '360p', videoOnly: false, bitrate: 500000, width: 640, height: 360 }],
    audioStreams: [], relatedStreams: [],
  };
  const noStreams = Object.assign({}, HLS_ONLY, { // у Invidious — только манифест, и адрес у него свой
    adaptiveFormats: [], hlsUrl: 'https://inv2.example/api/manifest/hls_variant/dQw4w9WgXcQ/index.m3u8',
  });
  const routes = ciRoutes([
    { test: has('/api/v1/videos/'), respond: (u) => (u.includes('inv1.example') ? fail() : jsonRes(noStreams)) },
    { test: has('/streams/'), respond: () => jsonRes(piped) },
  ]);
  const b = boot({
    fetch: makeFetch(routes), spy: mediaSpy(['api1.example/videoplayback'], HLS_LINES),
    prefs: { autoCheck: false, playerSrc: { kind: 'piped', base: 'https://api1.example', ts: Date.now() } },
  });
  const w = b.window;
  const d = w.document;
  await waitFor(() => d.querySelectorAll('#ab-cards .card').length === 11);
  w.eval("playVideo('dQw4w9WgXcQ')");
  r.check('сначала прошлый источник', await waitFor(() => (w.__srcs || [])[0] === 'https://api1.example/videoplayback?itag=18'),
    JSON.stringify(w.__srcs));
  r.check('порядок: поток Piped → ошибка → HLS другого инстанса → играет',
    await waitFor(() => JSON.stringify(srcEvents(w)) === JSON.stringify(['src', 'error', 'hls:load', 'hls:attach', 'playing'])),
    JSON.stringify(w.__events));
  r.check('играет HLS второго инстанса', await waitFor(() => /Видео играет через HLS: Invidious inv2\.example/.test(d.getElementById('ab-player-status').textContent)),
    d.getElementById('ab-player-status').textContent);
  r.check('запомнен тот, кто реально сыграл', await waitFor(() => /"playerSrc":\{"kind":"invidious","base":"https:\/\/inv2\.example"/.test(w.localStorage.getItem('antiblock.prefs.v1') || '')),
    w.localStorage.getItem('antiblock.prefs.v1') || '');
  r.check('оба инстанса опрошены сразу', b.fetch.log.some((u) => u.includes('inv2.example/api/v1/videos')) && b.fetch.log.some((u) => u.includes('api1.example/streams')));
  r.eq('ошибок JS нет', jsErrors(b.errors).length, 0, b.errors.join(' | '));
  close(b);
}

/* ───────── 15ж. Плеер: сменили качество — поток не пошёл, перебор продолжается ───────── */
{
  const b = boot({
    fetch: makeFetch(ciRoutes([{ test: has('/api/v1/videos/'), respond: () => jsonRes(PLAYER_VIDEO) }])),
    prefs: { autoCheck: false }, spy: mediaSpy([], HLS_LINES),
  });
  const w = b.window;
  const d = w.document;
  await waitFor(() => d.querySelectorAll('#ab-cards .card').length === 11);
  w.eval("playVideo('dQw4w9WgXcQ')");
  r.check('видео играет', await waitFor(() => /Видео играет: Invidious inv1\.example/.test(d.getElementById('ab-player-status').textContent)),
    d.getElementById('ab-player-status').textContent);
  w.__badStreams.push('itag=18'); // 360p с этого инстанса не отдаётся
  const sel = d.getElementById('ab-video-quality');
  sel.value = '360p';
  sel.dispatchEvent(new w.Event('change'));
  r.eq('поставили 360p', (w.__srcs || [])[1], 'https://inv1.example/videoplayback?itag=18');
  r.check('ошибка → HLS', await waitFor(() => (w.__hlsCalls || []).some((c) => c.indexOf('loadSource:' + HLS_URL) === 0)), JSON.stringify(w.__hlsCalls));
  r.check('статус: играет HLS', await waitFor(() => /Видео играет через HLS: Invidious inv1\.example/.test(d.getElementById('ab-player-status').textContent)),
    d.getElementById('ab-player-status').textContent);
  r.eq('ошибок JS нет', jsErrors(b.errors).length, 0, b.errors.join(' | '));
  close(b);
}

/* ───────── 15з. Плеер: новое видео сбрасывает попытку, которая ещё ждала ───────── */
{
  const second = Object.assign({}, PLAYER_VIDEO, {
    videoId: 'A1qrLO8KQiI', title: 'Второе видео',
    formatStreams: [{ url: 'https://inv1.example/videoplayback?itag=18', itag: '18', type: 'video/mp4', qualityLabel: '360p', bitrate: '500000' }],
  });
  const routes = ciRoutes([{ test: has('inv1.example/api/v1/videos/'), respond: (u) => jsonRes(/A1qrLO8KQiI/.test(u) ? second : PLAYER_VIDEO) }]);
  const b = boot({ fetch: makeFetch(routes), prefs: { autoCheck: false }, spy: mediaSpy([], HLS_LINES, ['itag=22']) });
  const w = b.window;
  const d = w.document;
  await waitFor(() => d.querySelectorAll('#ab-cards .card').length === 11);
  w.eval("playVideo('dQw4w9WgXcQ')"); // первый ролик: поток не отвечает — плеер ждёт
  r.check('первый ролик ждёт', await waitFor(() => (w.__srcs || [])[0] === 'https://inv1.example/videoplayback?itag=22'), JSON.stringify(w.__srcs));
  const asked = () => b.fetch.log.filter((u) => /dQw4w9WgXcQ/.test(u)).length;
  r.eq('опрошены все три инстанса', asked(), 3);
  r.eq('повторный клик по тому же ролику', await w.eval("playVideo('dQw4w9WgXcQ')"), null);
  r.eq('повторных запросов нет', asked(), 3);
  w.eval("playVideo('A1qrLO8KQiI')"); // пользователь передумал
  r.check('второй ролик играет', await waitFor(() => /Видео играет: Invidious inv1\.example/.test(d.getElementById('ab-player-status').textContent) &&
    d.getElementById('ab-video-title').textContent === 'Второе видео'), d.getElementById('ab-player-status').textContent);
  await sleep(150);
  r.eq('к первому не возвращается', (w.__srcs || []).length, 2);
  r.eq('HLS для первого не подключался', (w.__hlsCalls || []).length, 0);
  r.eq('ошибок JS нет', jsErrors(b.errors).length, 0, b.errors.join(' | '));
  close(b);
}

/* ───────── 15и. Плеер: HLS стартует медленно — ждём, пока идёт прогресс ───────── */
{
  const noStreams = Object.assign({}, HLS_ONLY, { adaptiveFormats: [] });
  const mk = () => boot({
    fetch: makeFetch(ciRoutes([{ test: has('inv1.example/api/v1/videos/'), respond: () => jsonRes(noStreams) }])),
    prefs: { autoCheck: false }, spy: mediaSpy([], HLS_LINES),
  });
  const b = mk();
  const w = b.window;
  const d = w.document;
  const status = () => d.getElementById('ab-player-status').textContent;
  await waitFor(() => d.querySelectorAll('#ab-cards .card').length === 11);
  w.__hlsBad = true; // сегменты ещё не пришли — кадров нет
  w.eval("playVideo('dQw4w9WgXcQ', { hlsMs: 800, hlsIdleMs: 150 })");
  r.check('HLS подключается', await waitFor(() => /подключаю HLS/.test(status())), status());
  // Сегменты приходят, но кадров всё нет: трижды по 80 мс — дольше, чем «затихло».
  for (let i = 0; i < 3; i += 1) {
    await sleep(80);
    w.__hls.handlers.hlsFragLoaded();
  }
  r.check('пока идёт прогресс — не сдаёмся', /подключаю HLS/.test(status()), status());
  r.eq('hls.js не уничтожен', (w.__hlsCalls || []).includes('destroy'), false);
  const v = d.getElementById('ab-video');
  v.__ready = 4;
  v.dispatchEvent(new w.Event('playing'));
  r.check('дождались первого кадра', await waitFor(() => /Видео играет через HLS/.test(status())), status());
  close(b);

  // Прогресса нет вовсе — сдаёмся по «затихло», не дожидаясь потолка.
  const c = mk();
  const cw = c.window;
  await waitFor(() => cw.document.querySelectorAll('#ab-cards .card').length === 11);
  cw.__hlsBad = true;
  const t0 = Date.now();
  cw.eval("playVideo('dQw4w9WgXcQ', { hlsMs: 5000, hlsIdleMs: 120, hlsColdMs: 120 })");
  r.check('затихло — честный отказ', await waitFor(() => /HLS не воспроизвёлся/.test(cw.document.getElementById('ab-player-status').textContent), 2500),
    cw.document.getElementById('ab-player-status').textContent);
  r.check('быстро, не дожидаясь потолка', Date.now() - t0 < 1500, String(Date.now() - t0) + ' мс');
  r.eq('ошибок JS нет', jsErrors(c.errors).length, 0, c.errors.join(' | '));
  close(c);

  // Холодный старт: сегмента ещё не было — ждём дольше, чем «затихло».
  const e = mk();
  const ew = e.window;
  await waitFor(() => ew.document.querySelectorAll('#ab-cards .card').length === 11);
  ew.__hlsBad = true;
  const t1 = Date.now();
  ew.eval("playVideo('dQw4w9WgXcQ', { hlsMs: 5000, hlsIdleMs: 120, hlsColdMs: 900 })");
  r.check('HLS подключается (холодный старт)', await waitFor(() => /подключаю HLS/.test(ew.document.getElementById('ab-player-status').textContent)), ew.document.getElementById('ab-player-status').textContent);
  await sleep(450); // «затихло» (120 мс) давно прошло бы, «холодный старт» (900 мс) — ещё нет
  r.check('без первого сегмента ждём дольше', /подключаю HLS/.test(ew.document.getElementById('ab-player-status').textContent),
    ew.document.getElementById('ab-player-status').textContent);
  r.check('но сдаёмся по холодному старту', await waitFor(() => /HLS не воспроизвёлся/.test(ew.document.getElementById('ab-player-status').textContent), 2500),
    ew.document.getElementById('ab-player-status').textContent);
  const cold = Date.now() - t1;
  r.check('в пределах холодного окна', cold >= 800 && cold < 2500, cold + ' мс');
  r.eq('ошибок JS нет', jsErrors(e.errors).length, 0, e.errors.join(' | '));
  close(e);

  // Первый сегмент пришёл — дальше «затихло» короткое, холодное окно больше не действует.
  const f = mk();
  const fw = f.window;
  await waitFor(() => fw.document.querySelectorAll('#ab-cards .card').length === 11);
  fw.__hlsBad = true;
  fw.eval("playVideo('dQw4w9WgXcQ', { hlsMs: 5000, hlsIdleMs: 120, hlsColdMs: 3000 })");
  r.check('HLS подключается (манифест)', await waitFor(() => /подключаю HLS/.test(fw.document.getElementById('ab-player-status').textContent)), fw.document.getElementById('ab-player-status').textContent);
  fw.__hls.handlers.hlsManifestParsed();
  await sleep(60);
  fw.__hls.handlers.hlsFragLoaded();
  const t2 = Date.now();
  r.check('после первого сегмента — «затихло»', await waitFor(() => /HLS не воспроизвёлся/.test(fw.document.getElementById('ab-player-status').textContent), 2500),
    fw.document.getElementById('ab-player-status').textContent);
  r.check('быстро, не дожидаясь холодного окна', Date.now() - t2 < 1200, String(Date.now() - t2) + ' мс');
  r.eq('ошибок JS нет', jsErrors(f.errors).length, 0, f.errors.join(' | '));
  close(f);
}

/* ───────── 15д. Плеер: порядок инстансов по данным CI (кто реально отдаёт потоки) ───────── */
{
  const piped = {
    title: 'Me at the zoo', uploader: 'jawed', duration: 19, views: 5, thumbnailUrl: '',
    videoStreams: [{ url: 'https://api1.example/videoplayback?itag=18', itag: 18, format: 'MPEG_4', quality: '360p', videoOnly: false, bitrate: 500000, width: 640, height: 360 }],
    audioStreams: [], relatedStreams: [],
  };
  const now = new Date().toISOString();
  const routes = [
    { test: pathIs('instances.json'), respond: () => jsonRes({
      updated: now,
      invidious: [{ url: 'https://inv1.example', ms: 120 }, { url: 'https://inv2.example', ms: 180 }],
      piped: [], pipedApis: [{ url: 'https://api1.example', ms: 90 }],
      player: { 'https://inv1.example': { p: 0, h: false }, 'https://api1.example': { p: 3, h: true } },
    }) },
    ...ciRoutes([
      { test: has('/streams/'), respond: () => jsonRes(piped) },
      { test: has('/api/v1/videos/'), respond: () => fail() },
    ]),
  ];
  const b = boot({ fetch: makeFetch(routes), prefs: { autoCheck: false }, spy: mediaSpy() });
  const w = b.window;
  await waitFor(() => w.document.querySelectorAll('#ab-cards .card').length === 11);
  w.eval("playVideo('dQw4w9WgXcQ')");
  r.check('видео отдал API Piped', await waitFor(() => w.document.getElementById('ab-video').getAttribute('src') === 'https://api1.example/videoplayback?itag=18'),
    w.document.getElementById('ab-video').getAttribute('src'));
  const asked = b.fetch.log.filter((u) => /\/streams\/|\/api\/v1\/videos\//.test(u));
  r.eq('первым опрошен тот, кто отдаёт потоки', asked[0], 'https://api1.example/streams/dQw4w9WgXcQ');
  r.check('инстанс без потоков не опрошен', !asked.some((u) => u.includes('inv1.example')), JSON.stringify(asked));
  close(b);
}

/* ───────── 16. Ссылка на видео YouTube: сначала встроенный плеер ───────── */
{
  const routes = ciRoutes([
    { test: has('/api/v1/videos/'), respond: () => jsonRes(PLAYER_VIDEO) },
    { test: hostIs('m.youtube.com', 'www.youtube.com', 'www.youtube-nocookie.com'), respond: () => opaque(10) },
  ]);
  const b = boot({ fetch: makeFetch(routes), prefs: { autoCheck: false }, spy: mediaSpy() }); // плеер включён по умолчанию
  const w = b.window;
  const d = w.document;
  await waitFor(() => d.querySelectorAll('#ab-cards .card').length === 11);
  d.getElementById('ab-link-input').value = 'https://youtu.be/dQw4w9WgXcQ';
  d.getElementById('ab-link-go').click();
  r.check('видео играет на странице', await waitFor(() => d.getElementById('ab-video').getAttribute('src') === 'https://inv1.example/videoplayback?itag=22'),
    d.getElementById('ab-video').getAttribute('src'));
  r.eq('перехода не было', w.__navs.length, 0);
  r.check('статус ссылки', await waitFor(() => /играет прямо на странице/.test(d.getElementById('ab-link-status').textContent)),
    d.getElementById('ab-link-status').textContent);
  r.eq('кнопка «смотреть здесь» видна', d.getElementById('ab-link-watch').hasAttribute('hidden'), false);
  r.eq('кнопка «следующий способ» видна', d.getElementById('ab-link-next').hasAttribute('hidden'), false);

  // Не играет — «следующий способ» идёт обычным путём.
  d.getElementById('ab-link-next').click();
  r.check('следующий способ открыт', await waitFor(() => w.__navs.length > 0, 3000), JSON.stringify(w.__navs));
  r.eq('открыт мобильный YouTube', w.__navs[0], 'https://m.youtube.com/watch?v=dQw4w9WgXcQ');
  r.eq('ошибок JS нет', jsErrors(b.errors).length, 0, b.errors.join(' | '));
  close(b);
}

/* ───────── 17. Прямые ссылки на плеер: #watch= и ?v= ───────── */
{
  const routes = ciRoutes([{ test: has('/api/v1/videos/'), respond: () => jsonRes(PLAYER_VIDEO) }]);
  let b = boot({
    url: 'https://m98978672-boop.github.io/games/antiblock/#watch=dQw4w9WgXcQ',
    fetch: makeFetch(routes), prefs: { autoCheck: false }, spy: mediaSpy(),
  });
  r.check('#watch= играет', await waitFor(() => b.window.document.getElementById('ab-video').getAttribute('src') === 'https://inv1.example/videoplayback?itag=22'),
    b.window.document.getElementById('ab-video').getAttribute('src'));
  close(b);

  b = boot({
    url: 'https://m98978672-boop.github.io/games/antiblock/?v=dQw4w9WgXcQ',
    fetch: makeFetch(routes), prefs: { autoCheck: false }, spy: mediaSpy(),
  });
  r.check('?v= играет', await waitFor(() => b.window.document.getElementById('ab-video').getAttribute('src') === 'https://inv1.example/videoplayback?itag=22'),
    b.window.document.getElementById('ab-video').getAttribute('src'));
  r.eq('параметр убран из адреса', b.window.location.search, '');
  close(b);
}

/* ───────── 18. Плеер: чистые функции (тот же набор, что и player.test.mjs) ───────── */
console.log('Встроенный плеер YouTube — разбор, адреса API, выбор потока');
await runPlayerTests(r);

/* ───────── 19. «Приложение скачано — что нажать дальше» ───────── */
{
  const TRACE_ON = 'fl=123f45\nip=1.2.3.4\nloc=RU\nwarp=on\n';
  const TRACE_OFF = 'fl=123f45\nip=5.6.7.8\nloc=RU\nwarp=off\n';
  const HASH = '#%D0%90%D0%BD%D1%82%D0%B8%D0%B1%D0%BB%D0%BE%D0%BA';
  const JSD = 'https://cdn.jsdelivr.net/gh/indelingDanil/MyAppVPN-subs@output/vless.txt';
  // init() асинхронный: ждём, пока шаги инициализируются (вкладка запоминается в localStorage).
  const ready = (win) => waitFor(() => win.localStorage.getItem('antiblock.nextTab') !== null
    && win.document.querySelectorAll('#ab-cards .card').length === 11, 4000);
  // Фолбэк «приложение не открылось» копирует ссылку и пишет тост. Считаем копирования
  // и даём цепочке обещаний завершиться, иначе окно закроется раньше отработки.
  const countCopies = (win) => {
    const c = { n: 0 };
    win.navigator.clipboard.writeText = async () => { c.n += 1; };
    return c;
  };

  // 19а: вкладки и панели, на компьютере часть кнопок скрыта
  let b = boot({ fetch: makeFetch(ciRoutes()), prefs: { autoCheck: false }, spy: FAST_SPY });
  let d = b.window.document;
  r.check('19а: шаги инициализированы', await ready(b.window));
  r.eq('19а: пять вкладок', d.querySelectorAll('#ab-next [data-next-tab]').length, 5);
  r.eq('19а: пять панелей', d.querySelectorAll('#ab-next [data-next-panel]').length, 5);
  r.eq('19а: по умолчанию открыт WARP', d.querySelector('[data-next-panel="warp"]').hasAttribute('hidden'), false);
  r.eq('19а: остальные панели скрыты', [...d.querySelectorAll('#ab-next [data-next-panel]')].filter((p) => p.hasAttribute('hidden')).length, 4);
  r.eq('19а: v2rayNG и «Открыть приложение» скрыты не на Android',
    d.querySelector('#ab-next [data-sub-app="v2rayng"]').hasAttribute('hidden') && d.querySelector('[data-open-warp]').hasAttribute('hidden'), true);
  r.check('19а: у WARP есть шаг про MASQUE', /Tunnel protocol/.test(d.querySelector('[data-next-panel="warp"]').textContent));
  const warpPanel = d.querySelector('[data-next-panel="warp"]').textContent;
  r.check('19а: разобрана ошибка «Устройство не прошло проверку подлинности»',
    /Устройство не прошло проверку подлинности/.test(warpPanel) && /CF_REGISTRATION_MISSING/.test(warpPanel));
  r.check('19а: есть прямые шаги сброса', /Reset all settings/.test(warpPanel) && /warp-cli registration delete/.test(warpPanel));
  r.eq('19а: жёлтая рамка одна', d.querySelectorAll('#ab-next .next-alert').length, 1);
  d.querySelector('[data-next-tab="tor"]').click();
  r.eq('19а: вкладка Tor открыта', d.querySelector('[data-next-panel="tor"]').hasAttribute('hidden'), false);
  r.eq('19а: панель WARP скрыта', d.querySelector('[data-next-panel="warp"]').hasAttribute('hidden'), true);
  r.check('19а: у Tor есть письмо за мостом', /mailto:frontdesk@torproject\.org/.test(d.querySelector('[data-next-panel="tor"]').innerHTML));
  r.eq('19а: вкладка выбрана', d.querySelector('[data-next-tab="tor"]').getAttribute('aria-selected'), 'true');
  r.eq('19а: выбор запомнен', b.window.localStorage.getItem('antiblock.nextTab'), 'tor');
  r.eq('19а: ошибок JS нет', jsErrors(b.errors).length, 0, b.errors.join(' | '));
  close(b);

  // 19б: Android — кнопки видны, подписка уходит глубокой ссылкой
  b = boot({ fetch: makeFetch(ciRoutes()), prefs: { autoCheck: false }, spy: FAST_SPY, ua: ANDROID });
  d = b.window.document;
  r.check('19б: шаги инициализированы', await ready(b.window));
  const copies = countCopies(b.window);
  r.eq('19б: v2rayNG виден на Android', d.querySelector('#ab-next [data-sub-app="v2rayng"]').hasAttribute('hidden'), false);
  r.eq('19б: «Открыть приложение» видно на Android', d.querySelector('[data-open-warp]').hasAttribute('hidden'), false);
  d.querySelector('#ab-next [data-sub-app="hiddify"]').click();
  r.check('19б: Hiddify получает подписку', await waitFor(() => b.window.__launches.length === 1 && copies.n === 1, 2000), JSON.stringify(b.window.__launches));
  r.eq('19б: ссылка Hiddify', b.window.__launches[0] && b.window.__launches[0].schemes[0], 'hiddify://import/' + JSD + HASH);
  r.check('19б: фолбэк скопировал ссылку', /ссылка на подписку скопирована/.test(d.getElementById('ab-toast').textContent), d.getElementById('ab-toast').textContent);
  d.querySelector('#ab-next [data-sub-app="v2rayng"]').click();
  r.check('19б: v2rayNG получает подписку', await waitFor(() => b.window.__launches.length === 2 && copies.n === 2, 2000), JSON.stringify(b.window.__launches));
  r.eq('19б: ссылка v2rayNG', b.window.__launches[1] && b.window.__launches[1].schemes[0],
    'v2rayng://install-sub?url=' + encodeURIComponent(JSD) + HASH);
  d.querySelector('[data-open-warp]').click();
  r.check('19б: WARP открывается по пакету', await waitFor(() => b.window.__launches.length === 3, 2000), JSON.stringify(b.window.__launches));
  r.check('19б: intent с пакетом 1.1.1.1', /package=com\.cloudflare\.onedotonedotonedotone/.test(b.window.__launches[2] && b.window.__launches[2].schemes[0]));
  r.check('19б: фолбэк на официальный сайт', await waitFor(() => b.window.__navs.length === 1, 3000), JSON.stringify(b.window.__navs));
  r.eq('19б: официальный сайт', b.window.__navs[0], 'https://1.1.1.1/');
  await sleep(60); // тосты фолбэка дожимаются
  r.eq('19б: ошибок JS нет', jsErrors(b.errors).length, 0, b.errors.join(' | '));
  close(b);

  // 19в: «Проверить» — вердикт по WARP + YouTube + Telegram
  const okRoutes = ciRoutes([
    { test: hostIs('1.1.1.1'), respond: () => textRes(TRACE_ON) },
    { test: hostIs('www.youtube.com'), respond: () => opaque() },
    { test: hostIs('web.telegram.org'), respond: () => opaque() },
  ]);
  b = boot({ fetch: makeFetch(okRoutes), prefs: { autoCheck: false }, spy: FAST_SPY });
  d = b.window.document;
  r.check('19в: шаги инициализированы', await ready(b.window));
  d.getElementById('ab-next-check').click();
  r.check('19в: всё работает', await waitFor(() => /✅ Всё работает: WARP включён/.test(d.getElementById('ab-next-status').textContent), 4000),
    d.getElementById('ab-next-status').textContent);
  r.check('19в: статус WARP наверху обновился', /WARP уже включён/.test(d.getElementById('ab-vpn-status').textContent), d.getElementById('ab-vpn-status').textContent);
  r.eq('19в: кнопка снова активна', d.getElementById('ab-next-check').disabled, false);
  r.eq('19в: ошибок JS нет', jsErrors(b.errors).length, 0, b.errors.join(' | '));
  close(b);

  const offRoutes = ciRoutes([{ test: hostIs('1.1.1.1'), respond: () => textRes(TRACE_OFF) }]);
  b = boot({ fetch: makeFetch(offRoutes), prefs: { autoCheck: false }, spy: FAST_SPY });
  d = b.window.document;
  r.check('19в: шаги инициализированы (WARP выключен)', await ready(b.window));
  d.getElementById('ab-next-check').click();
  r.check('19в: не работает — говорит, что нажать',
    await waitFor(() => /❌ Пока не работает: WARP не включён/.test(d.getElementById('ab-next-status').textContent), 4000),
    d.getElementById('ab-next-status').textContent);
  r.check('19в: сервер регистрации WARP молчит — объясняет ошибку приложения',
    /Сервер регистрации WARP .* не отвечает/.test(d.getElementById('ab-next-status').textContent),
    d.getElementById('ab-next-status').textContent);
  close(b);

  // сервер регистрации отвечает — про него в вердикте не упоминаем
  const regOkRoutes = ciRoutes([
    { test: hostIs('1.1.1.1'), respond: () => textRes(TRACE_OFF) },
    { test: hostIs('api.cloudflareclient.com'), respond: () => opaque() },
  ]);
  b = boot({ fetch: makeFetch(regOkRoutes), prefs: { autoCheck: false }, spy: FAST_SPY });
  d = b.window.document;
  r.check('19в: шаги инициализированы (регистрация доступна)', await ready(b.window));
  d.getElementById('ab-next-check').click();
  r.check('19в: вердикт получен', await waitFor(() => /❌ Пока не работает: WARP не включён/.test(d.getElementById('ab-next-status').textContent), 4000),
    d.getElementById('ab-next-status').textContent);
  r.eq('19в: сервер регистрации отвечает — молчим про него', /Сервер регистрации WARP/.test(d.getElementById('ab-next-status').textContent), false);
  close(b);

  const blindRoutes = ciRoutes([
    { test: hostIs('www.youtube.com'), respond: () => opaque() },
    { test: hostIs('web.telegram.org'), respond: () => opaque() },
  ]);
  b = boot({ fetch: makeFetch(blindRoutes), prefs: { autoCheck: false }, spy: FAST_SPY });
  d = b.window.document;
  r.check('19в: шаги инициализированы (trace недоступен)', await ready(b.window));
  d.getElementById('ab-next-check').click();
  r.check('19в: статус WARP не прочитать — честно',
    await waitFor(() => /Статус WARP с этой страницы не прочитать/.test(d.getElementById('ab-next-status').textContent), 4000),
    d.getElementById('ab-next-status').textContent);
  close(b);

  // trace недоступен и сервисы молчат: не утверждаем, что WARP выключен — отправляем смотреть приложение
  b = boot({ fetch: makeFetch(ciRoutes()), prefs: { autoCheck: false }, spy: FAST_SPY });
  d = b.window.document;
  r.check('19в: шаги инициализированы (trace недоступен, сеть лежит)', await ready(b.window));
  d.getElementById('ab-next-check').click();
  r.check('19в: trace не прочитать — не утверждаем, что WARP выключен',
    await waitFor(() => /⚪ Статус WARP с этой страницы не прочитать/.test(d.getElementById('ab-next-status').textContent), 4000),
    d.getElementById('ab-next-status').textContent);
  close(b);

  // 19г: подписка уходит с того канала, который жив (зеркало вместо jsDelivr)
  const mirrorRoutes = ciRoutes([
    { test: has('raw.githubusercontent.com/indelingDanil/MyAppVPN-subs/output/mobile.txt'), respond: () => textRes('vless://a\nvless://b\nvless://c\n') },
  ]);
  b = boot({ fetch: makeFetch(mirrorRoutes), prefs: { autoCheck: false }, spy: FAST_SPY });
  d = b.window.document;
  r.check('19г: шаги инициализированы', await ready(b.window));
  const copies19g = countCopies(b.window);
  r.check('19г: кнопка подписки переключилась на зеркало',
    await waitFor(() => (d.querySelector('#subs [data-path="vless.txt"]').getAttribute('data-copy') || '').indexOf('raw.githubusercontent.com') >= 0, 4000),
    d.querySelector('#subs [data-path="vless.txt"]').getAttribute('data-copy'));
  d.querySelector('#subs [data-sub-app="hiddify"]').click();
  r.check('19г: Hiddify получает адрес зеркала', await waitFor(() => b.window.__launches.length === 1 && copies19g.n === 1, 2000), JSON.stringify(b.window.__launches));
  r.check('19г: в ссылке — зеркало',
    /^hiddify:\/\/import\/https:\/\/raw\.githubusercontent\.com\/indelingDanil\/MyAppVPN-subs\/output\/vless\.txt#/.test(b.window.__launches[0] && b.window.__launches[0].schemes[0]),
    JSON.stringify(b.window.__launches[0]));
  await sleep(60); // тост фолбэка дожимается
  r.eq('19г: ошибок JS нет', jsErrors(b.errors).length, 0, b.errors.join(' | '));
  close(b);

  // 19д: новые технологии 2026 — карточки и честные статусы
  b = boot({ fetch: makeFetch(ciRoutes()), prefs: { autoCheck: false } });
  d = b.window.document;
  r.check('19д: страница инициализирована', await ready(b.window));
  r.eq('19д: карточек инструментов', d.querySelectorAll('#ab-tools .alt-card').length, 26);
  const tools = d.getElementById('ab-tools').textContent;
  ['MASQUE', 'Hysteria2', 'TUIC', 'AnyTLS', 'TrustTunnel', 'NaiveProxy', 'olcRTC', 'ML-KEM-768', 'ShadowTLS', 'ECH',
    'Cloudflare Worker', 'WebTunnel', 'ByeDPI'].forEach((t) => {
    r.check('19д: есть «' + t + '»', tools.indexOf(t) >= 0);
  });
  r.eq('19д: честные статусы у новых карточек', d.querySelectorAll('#ab-tools .alt-card .badge').length, 12);
  r.eq('19д: «не рекомендуется» и «не обход»', d.querySelectorAll('#ab-tools .alt-card .badge.b-bad').length, 2);
  r.check('19д: есть сводка «что работает»', /Коротко на 5 декабря 2026/.test(tools));
  r.eq('19д: ошибок JS нет', jsErrors(b.errors).length, 0, b.errors.join(' | '));
  close(b);
}

r.done();
