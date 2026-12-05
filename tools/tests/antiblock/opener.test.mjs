#!/usr/bin/env node
/* «Открой любую ссылку» — проверка разбора адресов и сборки способов.
   Чистые функции opener.js гоняются в Node, без браузера и сети.
   Запуск: node tools/tests/antiblock/opener.test.mjs */
import { readFileSync } from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const here = path.dirname(fileURLToPath(import.meta.url));
const src = readFileSync(path.resolve(here, '../../../antiblock/opener.js'), 'utf8');
const api = new Function(src + '\nreturn { extractUrl, parseLink, linkMethods, linkSchemes };')();
const { extractUrl, parseLink, linkMethods, linkSchemes } = api;

let total = 0;
let failed = 0;
function check(name, cond, detail) {
  total += 1;
  if (cond) return;
  failed += 1;
  console.log('  ✗ ' + name + (detail ? ' — ' + detail : ''));
}
function eq(name, got, want) {
  check(name, got === want, 'получено ' + JSON.stringify(got) + ', ждали ' + JSON.stringify(want));
}
function has(name, list, url) {
  check(name, list.some((m) => m.url === url), 'нет «' + url + '» среди ' + list.map((m) => m.url).join(' | '));
}
function first(name, list, url) {
  eq(name, list.length ? list[0].url : '', url);
}
function last(name, list, id) {
  eq(name, list.length ? list[list.length - 1].id : '', id);
}

const env = {
  invidious: ['https://inv.nadeko.net', 'https://invidious.nerdvpn.de'],
  piped: ['https://piped.video', 'https://cf.piped.video'],
  relayEnabled: true,
  relayBase: 'https://relay.example/functions/v1/antiblock-relay',
  relayWrap: (u) => 'https://relay.example/?url=' + encodeURIComponent(u),
};
const plain = { invidious: [], piped: [], relayEnabled: false, relayBase: '', relayWrap: (u) => u };

console.log('1. extractUrl');
eq('адрес в тексте с хвостовой точкой', extractUrl('глянь https://youtu.be/dQw4w9WgXcQ.'), 'https://youtu.be/dQw4w9WgXcQ');
eq('без адреса', extractUrl('просто текст'), '');
eq('адрес в скобках', extractUrl('(https://t.me/durov/1)'), 'https://t.me/durov/1');

console.log('2. YouTube');
let t = parseLink('https://www.youtube.com/watch?v=dQw4w9WgXcQ&si=abc123&pp=xyz');
eq('watch → видео', t.kind + '|' + t.parts.videoId, 'youtube|dQw4w9WgXcQ');
let m = linkMethods(t, env);
first('первый способ — мобильный YouTube', m.methods, 'https://m.youtube.com/watch?v=dQw4w9WgXcQ');
has('официальный сайт', m.methods, 'https://www.youtube.com/watch?v=dQw4w9WgXcQ');
has('плеер без cookie', m.methods, 'https://www.youtube-nocookie.com/embed/dQw4w9WgXcQ');
has('Invidious с тем же видео', m.methods, 'https://inv.nadeko.net/watch?v=dQw4w9WgXcQ');
has('Piped с тем же видео', m.methods, 'https://piped.video/watch?v=dQw4w9WgXcQ');
last('ретранслятор последний', m.methods, 'relay');
check('у ретранслятора своя точка проверки', m.methods[m.methods.length - 1].probeUrl === env.relayBase);
eq('схема Android', m.appSchemes.android[0], 'vnd.youtube:dQw4w9WgXcQ');
eq('схема iOS', m.appSchemes.ios[0], 'youtube://watch?v=dQw4w9WgXcQ');
eq('трекинг-параметры не попадают в адреса', m.methods.some((x) => /si=|pp=/.test(x.url)), false);
eq('youtu.be', parseLink('https://youtu.be/dQw4w9WgXcQ?t=42').parts.videoId, 'dQw4w9WgXcQ');
check('время старта сохраняется', linkMethods(parseLink('https://youtu.be/dQw4w9WgXcQ?t=42s'), env).methods[0].url.endsWith('&t=42s'));
eq('shorts', parseLink('https://youtube.com/shorts/abcdefghijk').parts.videoId, 'abcdefghijk');
eq('live', parseLink('https://www.youtube.com/live/abcdefghijk?feature=share').parts.videoId, 'abcdefghijk');
eq('плейлист', parseLink('https://www.youtube.com/playlist?list=PL1234567890').parts.listId, 'PL1234567890');
has('плейлист на Piped', linkMethods(parseLink('https://www.youtube.com/playlist?list=PL1234567890'), env).methods, 'https://piped.video/playlist?list=PL1234567890');
eq('канал по хэндлу', parseLink('https://www.youtube.com/@SomeChannel').parts.handle, '@SomeChannel');
has('канал на Invidious', linkMethods(parseLink('https://www.youtube.com/@SomeChannel'), env).methods, 'https://inv.nadeko.net/@SomeChannel');
eq('канал по id', parseLink('https://www.youtube.com/channel/UCabcdefghijklmnopqrst').parts.channelId, 'UCabcdefghijklmnopqrst');
eq('без ретранслятора способов меньше', linkMethods(t, plain).methods.some((x) => x.id === 'relay'), false);
// База инстанса с параметрами (Piped: ?instance=API, когда официальный API лежит):
// путь дописывается перед параметрами, а запросы сливаются.
const pipedAlt = { invidious: [], piped: ['https://piped.video/?instance=https%3A%2F%2Fpipedapi.alt.example'], relayEnabled: false, relayWrap: (u) => u, relayBase: '' };
has('видео на Piped с запасным API', linkMethods(t, pipedAlt).methods,
  'https://piped.video/watch?v=dQw4w9WgXcQ&instance=https%3A%2F%2Fpipedapi.alt.example');
has('канал на Piped с запасным API', linkMethods(parseLink('https://www.youtube.com/@SomeChannel'), pipedAlt).methods,
  'https://piped.video/@SomeChannel?instance=https%3A%2F%2Fpipedapi.alt.example');
has('плейлист на Piped с запасным API', linkMethods(parseLink('https://www.youtube.com/playlist?list=PL1234567890'), pipedAlt).methods,
  'https://piped.video/playlist?list=PL1234567890&instance=https%3A%2F%2Fpipedapi.alt.example');
// Twitch и Facebook: приложение есть, сторонних клиентов нет.
check('Twitch: приложение', linkMethods(parseLink('https://www.twitch.tv/somechannel'), env).methods.some((x) => x.id === 'app'));
check('Facebook: приложение', linkMethods(parseLink('https://m.facebook.com/somepage'), env).methods.some((x) => x.id === 'app'));
eq('example.org: приложения нет', linkMethods(parseLink('https://example.org/x'), env).methods.some((x) => x.id === 'app'), false);

console.log('3. Telegram');
t = parseLink('https://t.me/durov/123?single');
eq('пост', t.kind + '|' + t.parts.slug + '|' + t.parts.post, 'telegram|durov|123');
m = linkMethods(t, env);
eq('приложение: tg://resolve', m.methods[0].url, 'tg://resolve?domain=durov&post=123');
check('приложение не проверяется пробой', m.methods[0].noProbe === true);
has('предпросмотр без входа', m.methods, 'https://t.me/s/durov/123');
has('Telegram Web K', m.methods, 'https://web.telegram.org/k/#@durov/123');
eq('канал без поста', parseLink('https://t.me/durov').parts.post, '');
eq('предпросмотр t.me/s', parseLink('https://t.me/s/durov/5').parts.post, '5');
eq('старт бота', linkMethods(parseLink('https://t.me/mybot?start=abc'), env).methods[0].url, 'tg://resolve?domain=mybot&start=abc');
eq('приглашение +', parseLink('https://t.me/+AbCdEf').parts.invite, 'AbCdEf');
eq('приглашение joinchat', linkMethods(parseLink('https://t.me/joinchat/AbCdEf'), env).methods[0].url, 'tg://join?invite=AbCdEf');
eq('стикеры', linkMethods(parseLink('https://t.me/addstickers/MyPack'), env).methods[0].url, 'tg://addstickers?set=MyPack');
const px = parseLink('https://t.me/proxy?server=1.2.3.4&port=443&secret=dd0123456789abcdef0123456789abcd');
eq('прокси → tg://proxy', linkMethods(px, env).methods[0].url, 'tg://proxy?server=1.2.3.4&port=443&secret=dd0123456789abcdef0123456789abcd');
eq('приватный канал', linkMethods(parseLink('https://t.me/c/1234567890/55'), env).methods[0].url, 'tg://privatepost?channel=1234567890&post=55');
check('подсказка про автопрокси', /автопрокси/.test(m.note));

console.log('4. Instagram');
t = parseLink('https://www.instagram.com/p/CxYz1234/?igshid=MzRlODBiNWFlZA==');
eq('публикация', t.kind + '|' + t.parts.shortcode, 'instagram|CxYz1234');
m = linkMethods(t, env);
has('официальный', m.methods, 'https://www.instagram.com/p/CxYz1234/');
has('Imginn', m.methods, 'https://imginn.com/p/CxYz1234/');
t = parseLink('https://instagram.com/some_user/');
eq('профиль', t.parts.user, 'some_user');
m = linkMethods(t, env);
has('Imginn профиль', m.methods, 'https://imginn.com/some_user/');
has('Dumpor профиль', m.methods, 'https://dumpor.io/v/some_user/');
eq('схема приложения', m.appSchemes.android[0], 'instagram://user?username=some_user');
has('сторис', linkMethods(parseLink('https://www.instagram.com/stories/some_user/'), env).methods, 'https://imginn.com/stories/some_user/');
eq('реелс по короткому коду', parseLink('https://www.instagram.com/reel/CxYz1234/').parts.shortcode, 'CxYz1234');
eq('реелс внутри профиля', parseLink('https://www.instagram.com/some_user/reel/CxYz1234/').parts.shortcode, 'CxYz1234');

console.log('5. TikTok');
t = parseLink('https://www.tiktok.com/@user.name/video/7554970872528784658?is_from_webapp=1');
eq('видео', t.kind + '|' + t.parts.videoId, 'tiktok|7554970872528784658');
m = linkMethods(t, env);
has('официальный', m.methods, 'https://www.tiktok.com/@user.name/video/7554970872528784658');
has('TikWM', m.methods, 'https://www.tikwm.com/video/7554970872528784658.html');
eq('схема Android', m.appSchemes.android[0], 'snssdk1233://aweme/detail/7554970872528784658');
has('Urlebird профиль', linkMethods(parseLink('https://www.tiktok.com/@user.name'), env).methods, 'https://urlebird.com/user/user.name/');
t = parseLink('https://vm.tiktok.com/ZMhAbCdEf/');
eq('короткая ссылка', t.parts.short, true);
check('честная подсказка про короткую ссылку', /нельзя разобрать/.test(linkMethods(t, env).note));
eq('мобильная ссылка /v/', parseLink('https://m.tiktok.com/v/7554970872528784658.html').parts.videoId, '7554970872528784658');

console.log('6. X');
t = parseLink('https://x.com/some_user/status/1234567890123456789?s=20');
eq('пост', t.kind + '|' + t.parts.user + '|' + t.parts.tweetId, 'x|some_user|1234567890123456789');
m = linkMethods(t, env);
has('официальный', m.methods, 'https://x.com/some_user/status/1234567890123456789');
eq('схема приложения', m.appSchemes.ios[0], 'twitter://status?id=1234567890123456789');
check('честно: Nitter закрыт', /Nitter/.test(m.note));
eq('пост без пользователя', parseLink('https://twitter.com/i/status/1234567890123456789').parts.tweetId, '1234567890123456789');

console.log('7. Discord');
t = parseLink('https://discord.com/channels/1/2/3');
m = linkMethods(t, env);
has('официальный', m.methods, 'https://discord.com/channels/1/2/3');
has('canary', m.methods, 'https://canary.discord.com/channels/1/2/3');
has('ptb', m.methods, 'https://ptb.discord.com/channels/1/2/3');
eq('схема на ПК', m.appSchemes.any[0], 'discord://');
has('приглашение', linkMethods(parseLink('https://discord.gg/abc123'), env).methods, 'https://discord.com/invite/abc123');

console.log('8. Другой сайт и ошибки');
t = parseLink('https://example.org/some/page?x=1');
eq('вид', t.kind, 'other');
m = linkMethods(t, env);
first('прямой вход', m.methods, 'https://example.org/some/page?x=1');
has('главная', m.methods, 'https://example.org/');
last('ретранслятор последний', m.methods, 'relay');
eq('нет адреса', parseLink('привет').ok, false);
eq('не http', parseLink('ftp://example.org/file').ok, false);
eq('мусор в адресе', parseLink('https://').ok, false);
eq('linkSchemes: android', linkSchemes({ android: ['a://'], ios: ['i://'], any: ['any://'] }, 'android').join(','), 'a://,any://');
eq('linkSchemes: other', linkSchemes({ android: ['a://'], ios: ['i://'], any: ['any://'] }, 'other').join(','), 'any://');
eq('linkSchemes: пусто', linkSchemes(null, 'ios').length, 0);

console.log('');
if (failed) {
  console.log('OPENER TESTS: ' + failed + ' из ' + total + ' проверок не прошли');
  process.exit(1);
}
console.log('OPENER TESTS OK: ' + total + ' проверок');
