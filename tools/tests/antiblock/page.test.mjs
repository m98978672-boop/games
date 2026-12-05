#!/usr/bin/env node
/* Страница «Антиблока» целиком в jsdom: отрисовка, быстрый путь, «Открой любую
   ссылку», share target, зеркала, офлайн-копия, QR, пометка мёртвых ссылок.
   Сеть полностью подменена (harness.mjs) — тест ничего не скачивает.
   Запуск: node tools/tests/antiblock/page.test.mjs */
import { readFileSync } from 'node:fs';
import path from 'node:path';
import {
  boot, bootHtml, ciRoutes, makeFetch, hostIs, pathIs, has, jsonRes, textRes, opaque, hang, fail,
  waitFor, sleep, readAb, reporter, root,
} from './harness.mjs';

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
  r.eq('навигация: 7 ссылок + настройки', d.querySelectorAll('#ab-nav a').length + (d.getElementById('ab-nav-settings') ? 1 : 0), 8);
  r.check('панель «Открой любую ссылку»', Boolean(d.getElementById('ab-link-form') && d.getElementById('ab-link-input')));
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
  const b = boot({ fetch: makeFetch(routes), prefs: { autoCheck: false } });
  const w = b.window;
  const d = w.document;
  await waitFor(() => d.querySelectorAll('#ab-cards .card').length === 11);
  d.getElementById('ab-link-input').value = 'https://youtu.be/dQw4w9WgXcQ';
  d.getElementById('ab-link-go').click();
  r.check('ссылка открыта', await waitFor(() => w.__navs.length > 0, 3000), JSON.stringify(w.__navs));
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
    fetch: makeFetch(routes), prefs: { autoCheck: false }, spy: FAST_SPY,
  });
  const w = b.window;
  r.check('shared-ссылка открыта сама', await waitFor(() => w.__navs.length > 0, 3000), JSON.stringify(w.__navs));
  r.eq('открыт предпросмотр поста', w.__navs[0], 'https://t.me/s/durov/123');
  r.eq('адрес очищен от параметров', w.location.search, '');
  close(b);

  const b2 = boot({
    url: 'https://m98978672-boop.github.io/games/antiblock/#open=' + encodeURIComponent('https://www.youtube.com/watch?v=abcdefghijk'),
    fetch: makeFetch(ciRoutes([{ test: hostIs('m.youtube.com', 'www.youtube.com'), respond: () => opaque(10) }])),
    prefs: { autoCheck: false }, spy: FAST_SPY,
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
      { server: '1.1.1.1', port: 443, secret: 'dd0123456789abcdef0123456789abcd', ms: 40 },
      { server: '2.2.2.2', port: 443, secret: 'dd0123456789abcdef0123456789abcde', ms: 60 },
      { server: 'web.example', port: 443, secret: 'ee0123456789abcdef0123456789abcd', type: 'web' },
    ],
  }) };
  const routes = [
    threeProxies,
    file('index.html'), file('style.css'), file('crypto.js'), file('services.js'), file('opener.js'),
    file('vendor/qrcode.js'), file('app.js'),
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
  r.eq('ярлыки приложения', Array.isArray(m.shortcuts) ? m.shortcuts.length : 0, 3);
  r.eq('иконки на месте', Array.isArray(m.icons) ? m.icons.length : 0, 3);
  const sw = readAb('sw.js');
  r.check('SW v16', sw.includes("'antiblock-v16'"));
  r.check('SW кэширует opener.js', sw.includes("'./opener.js'"));
  r.check('SW обновляет instances.json', sw.includes('instances.json'));
  r.check('SW: фоновая синхронизация', sw.includes('periodicsync'));
  r.check('opener.js подключён на странице', readAb('index.html').includes('<script src="opener.js"></script>'));
}

r.done();
