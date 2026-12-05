#!/usr/bin/env node
/* Какие инстансы отвечают браузеру со страницы «Антиблока»?

   Сборщик instances.json проверяет инстансы из дата-центра, а браузер задаёт
   ещё одно условие: ответ должен разрешать чтение со страницы (заголовок
   Access-Control-Allow-Origin), а поток — быть медиа, а не HTML (иначе Chrome
   блокирует его как ORB). Здесь мы повторяем запросы так, как их делает
   браузер: с тем же Origin, что у живой страницы, и смотрим заголовки.

   Запуск: node tools/tests/antiblock/cors-probe.mjs [live|local]
   Отчёт — в консоль, в аннотации прогона и в $GITHUB_STEP_SUMMARY. */
import path from 'node:path';
import { appendFile, readFile } from 'node:fs/promises';
import { fileURLToPath } from 'node:url';

const here = path.dirname(fileURLToPath(import.meta.url));
const ROOT = path.resolve(here, '../../..');
const ORIGIN = process.env.AB_PROBE_ORIGIN || 'https://m98978672-boop.github.io';
const VIDEO = 'jNQXAC9IVRw';
const UA = 'Mozilla/5.0 (X11; Linux x86_64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/131.0.0.0 Safari/537.36';
const TIMEOUT_MS = 15000;
const INVIDIOUS_API = 'https://api.invidious.io/instances.json?pretty=0';
/* Кроме официального списка api.invidious.io: известные публичные инстансы
   прошлых лет — проверяем, не осталось ли среди них живых с API и CORS. */
const EXTRA_INVIDIOUS = [
  'https://yewtu.be', 'https://invidious.f5.si', 'https://invidious.privacyredirect.com', 'https://inv.tux.pizza',
  'https://invidious.jing.rocks', 'https://invidious.reallyaweso.me', 'https://invidious.perditum.com',
  'https://invidious.einfachzocken.eu', 'https://invidious.dhusch.de', 'https://invidious.projectsegfau.lt',
  'https://inv.in.projectsegfau.lt', 'https://invidious.lunar.icu', 'https://inv.zzls.xyz', 'https://invidious.slipfox.xyz',
  'https://invidious.privacy.com.de', 'https://invidious.protokolla.fi', 'https://invidious.namazso.eu',
  'https://invidious.materialio.us', 'https://invidious.kavin.rocks', 'https://invidious.rhyshl.live',
  'https://invidious.sethforprivacy.com', 'https://invidious.tokhmi.xyz', 'https://invidious.l5.ca',
  'https://yt.artemislena.eu', 'https://invidious.0011.lt', 'https://invidious.flokinet.to',
  'https://invidious.esmailelbob.xyz', 'https://invidious.privacydev.net', 'https://invidious.whatever.social',
  'https://invidious.vern.cc', 'https://invidious.weblibre.org', 'https://invidious.pufe.org',
  'https://invidious.adminforge.de', 'https://invidious.drgns.space', 'https://invidious.ducks.party',
  'https://invidious.orangenet.cc', 'https://invidious.darkness.services', 'https://invidious.private.coffee',
  'https://invidious.gg', 'https://invidious.tube', 'https://invidious.zapashcanon.fr', 'https://invidious.13ad.de',
  'https://invidious.mutahar.rocks', 'https://invidious.nikkosphere.com', 'https://invidious.yewtu.be',
];
const PIPED_APIS = [
  'https://pipedapi.kavin.rocks', 'https://pipedapi.leptons.xyz', 'https://pipedapi.nosebs.ru', 'https://pipedapi-libre.kavin.rocks',
  'https://piped-api.privacy.com.de', 'https://pipedapi.adminforge.de', 'https://api.piped.yt', 'https://pipedapi.drgns.space',
  'https://pipedapi.owo.si', 'https://pipedapi.ducks.party', 'https://piped-api.codespace.cz', 'https://pipedapi.reallyaweso.me',
  'https://api.piped.private.coffee', 'https://pipedapi.darkness.services', 'https://pipedapi.orangenet.cc',
];

async function get(url, opts = {}) {
  const ctrl = new AbortController();
  const timer = setTimeout(() => ctrl.abort(), opts.timeoutMs || TIMEOUT_MS);
  const t0 = Date.now();
  try {
    const res = await fetch(url, {
      signal: ctrl.signal,
      redirect: 'follow',
      headers: Object.assign({
        'User-Agent': UA, Origin: ORIGIN, Referer: ORIGIN + '/games/antiblock/', Accept: '*/*',
        // Как у настоящего fetch со страницы: некоторые инстансы и CDN смотрят на это.
        'Sec-Fetch-Mode': 'cors', 'Sec-Fetch-Site': 'cross-site', 'Sec-Fetch-Dest': 'empty',
      }, opts.headers || {}),
    });
    return { res, ms: Date.now() - t0 };
  } catch (err) {
    return { res: null, ms: Date.now() - t0, err: String((err && err.message) || err) };
  } finally {
    clearTimeout(timer);
  }
}
const acao = (res) => (res && res.headers && res.headers.get ? (res.headers.get('access-control-allow-origin') || '—') : '—');
const ctype = (res) => (res && res.headers && res.headers.get ? (res.headers.get('content-type') || '—') : '—');
const allowed = (res) => {
  const v = acao(res);
  return v === '*' || v === ORIGIN || v.split(',').map((x) => x.trim()).includes(ORIGIN);
};
const host = (u) => { try { return new URL(u).host; } catch (err) { return String(u); } };
const short = (u) => { try { const x = new URL(u); return x.host + x.pathname.slice(0, 40); } catch (err) { return String(u).slice(0, 60); } };

/* Первые адреса из манифеста: вариант (для variant-плейлиста) или сегмент. */
function firstUris(text) {
  return String(text || '').split(/\r?\n/).map((l) => l.trim()).filter((l) => l && l[0] !== '#');
}
function resolve(base, ref) {
  try { return new URL(ref, base).href; } catch (err) { return ''; }
}

async function probeInvidious(base) {
  const api = base + '/api/v1/videos/' + VIDEO + '?local=true';
  const out = { kind: 'invidious', base: base, api: '—', p: 0, hls: '—', seg: '—', ok: false };
  const a = await get(api);
  if (!a.res) { out.api = 'сеть: ' + (a.err || 'нет ответа'); return out; }
  out.api = a.res.status + ' ACAO=' + acao(a.res);
  if (a.res.status >= 400) return out;
  let data = null;
  try { data = await a.res.json(); } catch (err) { out.api += ' (не JSON)'; return out; }
  out.p = (Array.isArray(data.formatStreams) ? data.formatStreams : []).filter((s) => s && /^https:\/\//i.test(String(s.url || ''))).length;
  out.apiCors = allowed(a.res);
  const hls = String(data.hlsUrl || '');
  if (!/^https:\/\//i.test(hls)) { out.hls = 'нет манифеста'; return out; }
  const manifest = hls + (/(^|[?&])local=true(&|$)/.test(hls) ? '' : (hls.indexOf('?') >= 0 ? '&' : '?') + 'local=true');
  const m = await get(manifest);
  if (!m.res) { out.hls = 'манифест: сеть'; return out; }
  const text = m.res.status < 400 ? await m.res.text().catch(() => '') : '';
  out.hls = 'манифест ' + m.res.status + ' ACAO=' + acao(m.res) + (/^#EXTM3U/.test(text.trim()) ? '' : ' (не плейлист)');
  out.hlsCors = allowed(m.res) && /^#EXTM3U/.test(text.trim());
  const first = firstUris(text)[0];
  if (!first) return out;
  // Вариант → его плейлист → первый сегмент.
  const v = await get(resolve(m.res.url || manifest, first));
  if (!v.res) { out.seg = 'вариант: сеть'; return out; }
  const vtext = v.res.status < 400 ? await v.res.text().catch(() => '') : '';
  out.seg = 'вариант ' + v.res.status + ' ACAO=' + acao(v.res);
  const seg = firstUris(vtext)[0];
  if (!seg) return out;
  const s = await get(resolve(v.res.url || first, seg), { headers: { Range: 'bytes=0-1023' } });
  if (!s.res) { out.seg += ' · сегмент: сеть'; return out; }
  out.seg += ' · сегмент ' + s.res.status + ' ' + ctype(s.res).split(';')[0] + ' ACAO=' + acao(s.res);
  out.segCors = allowed(s.res);
  out.ok = Boolean(out.apiCors && out.hlsCors && out.segCors);
  return out;
}

async function probePiped(base) {
  const api = base + '/streams/' + VIDEO;
  const out = { kind: 'piped', base: base, api: '—', p: 0, hls: '—', seg: '—', ok: false };
  const a = await get(api);
  if (!a.res) { out.api = 'сеть: ' + (a.err || 'нет ответа'); return out; }
  out.api = a.res.status + ' ACAO=' + acao(a.res);
  if (a.res.status >= 400) return out;
  let data = null;
  try { data = await a.res.json(); } catch (err) { out.api += ' (не JSON)'; return out; }
  out.apiCors = allowed(a.res);
  const direct = (Array.isArray(data.videoStreams) ? data.videoStreams : []).filter((s) => s && s.videoOnly !== true && /^https:\/\//i.test(String(s.url || '')));
  out.p = direct.length;
  const hls = String(data.hls || '');
  out.hls = hls ? 'есть' : 'нет';
  if (direct.length) {
    const s = await get(direct[0].url, { headers: { Range: 'bytes=0-1023' }, timeoutMs: 12000 });
    if (!s.res) out.seg = 'поток: сеть';
    else {
      const ct = ctype(s.res).split(';')[0];
      out.seg = 'поток ' + s.res.status + ' ' + ct + ' (' + short(direct[0].url) + ')';
      out.media = /^(video|audio|application\/octet-stream)/i.test(ct);
    }
  } else {
    out.seg = 'прямых потоков нет';
  }
  out.ok = Boolean(out.apiCors && (out.media || hls));
  return out;
}

async function pool(items, limit, worker) {
  const out = new Array(items.length);
  let next = 0;
  await Promise.all(Array.from({ length: Math.min(limit, items.length) }, async () => {
    for (;;) {
      const i = next++;
      if (i >= items.length) return;
      out[i] = await worker(items[i]);
    }
  }));
  return out;
}

/* ---------- Кандидаты ---------- */
let known = { invidious: [], pipedApis: [] };
try {
  const j = JSON.parse(await readFile(path.join(ROOT, 'antiblock/instances.json'), 'utf8'));
  known = { invidious: (j.invidious || []).map((x) => x.url), pipedApis: (j.pipedApis || []).map((x) => x.url) };
} catch (err) { /* файла нет — берём только внешние списки */ }

const invSet = new Set(known.invidious.concat(EXTRA_INVIDIOUS));
let invFlag = {};
const list = await get(INVIDIOUS_API);
if (list.res && list.res.status < 400) {
  try {
    const arr = await list.res.json();
    for (const row of Array.isArray(arr) ? arr : Object.entries(arr || {})) {
      const meta = Array.isArray(row) ? row[1] : row;
      const u = meta && (meta.uri || meta.url || meta.address);
      if (!u || !/^https:\/\//i.test(String(u))) continue;
      if (meta.type && meta.type !== 'https') continue;
      if (meta.monitor && meta.monitor.down === true) continue;
      invFlag[String(u).replace(/\/+$/, '')] = { api: meta.api === true, cors: meta.cors === true };
      invSet.add(String(u).replace(/\/+$/, ''));
    }
  } catch (err) { /* список не разобрался — остаются известные */ }
}
const pipSet = new Set(known.pipedApis.concat(PIPED_APIS));

console.log('Проверка инстансов глазами браузера (Origin: ' + ORIGIN + ')');
const rows = (await pool([...invSet], 6, probeInvidious)).concat(await pool([...pipSet], 6, probePiped));
rows.sort((a, b) => Number(b.ok) - Number(a.ok) || a.kind.localeCompare(b.kind) || a.base.localeCompare(b.base));

const line = (r) => {
  const flag = r.kind === 'invidious' && invFlag[r.base] ? ' [api.invidious.io: api=' + (invFlag[r.base].api ? 'да' : 'нет') + ', cors=' + (invFlag[r.base].cors ? 'да' : 'нет') + ']' : '';
  return (r.ok ? '✅ ' : '⚠ ') + r.kind + ' ' + host(r.base) + ': API ' + r.api + ' · прямых ' + r.p + ' · HLS ' + r.hls + ' · ' + r.seg + flag;
};
const gh = (s) => String(s).replace(/%/g, '%25').replace(/\r/g, '%0D').replace(/\n/g, '%0A');
const good = rows.filter((r) => r.ok);
for (const r of rows) console.log('  ' + line(r));
console.log('');
console.log('ИТОГО: пригодны для страницы ' + good.length + ' из ' + rows.length + (good.length ? ' → ' + good.map((r) => host(r.base)).join(', ') : ''));
console.log('::notice title=cors-probe::пригодны для страницы ' + good.length + ' из ' + rows.length + (good.length ? ': ' + gh(good.map((r) => r.kind + ' ' + host(r.base)).join(', ')) : ''));
// Один check-run вмещает не больше десяти аннотаций — все строки в одной.
console.log('::notice title=cors-probe::' + gh(rows.map(line).join(' ⏎ ')));
if (process.env.GITHUB_STEP_SUMMARY) {
  const md = [
    '## Инстансы глазами браузера (Origin: ' + ORIGIN + ')', '',
    '| | вид | инстанс | API | прямых | HLS | поток/сегмент |', '|---|---|---|---|---|---|---|',
    ...rows.map((r) => '| ' + (r.ok ? '✅' : '⚠') + ' | ' + r.kind + ' | ' + host(r.base) + ' | ' + r.api + ' | ' + r.p + ' | ' + r.hls + ' | ' + r.seg + ' |'),
    '', 'Пригодны для страницы: **' + good.length + '** из ' + rows.length + '.', '',
  ].join('\n');
  await appendFile(process.env.GITHUB_STEP_SUMMARY, md + '\n').catch(() => {});
}
process.exit(0);
