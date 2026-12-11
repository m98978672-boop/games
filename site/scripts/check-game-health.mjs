#!/usr/bin/env node
// Fail CI if any community game fails to serve its entry page or a local asset it needs to render.
// The server is mounted under /games/ to mirror the repository's GitHub Pages subpath.
import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import http from 'node:http';
import { createReadStream } from 'node:fs';
import { stat } from 'node:fs/promises';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const scriptDir = path.dirname(fileURLToPath(import.meta.url));
const repoRoot = path.resolve(scriptDir, '../..');
const catalogPath = path.join(repoRoot, 'site/community-games.json');
const PUBLIC_MOUNT = '/games/';
const MAX_ASSETS_PER_GAME = 1200;
const MIME = {
  '.html': 'text/html; charset=utf-8', '.htm': 'text/html; charset=utf-8', '.css': 'text/css; charset=utf-8',
  '.js': 'text/javascript; charset=utf-8', '.mjs': 'text/javascript; charset=utf-8', '.json': 'application/json; charset=utf-8',
  '.svg': 'image/svg+xml', '.png': 'image/png', '.jpg': 'image/jpeg', '.jpeg': 'image/jpeg', '.webp': 'image/webp',
  '.gif': 'image/gif', '.ico': 'image/x-icon', '.woff': 'font/woff', '.woff2': 'font/woff2', '.ttf': 'font/ttf',
  '.wasm': 'application/wasm', '.mp3': 'audio/mpeg', '.ogg': 'audio/ogg', '.mp4': 'video/mp4',
};
const LOCAL_ATTRS = [
  /<(?:script|img|iframe|frame|source|video|audio|embed|object)\b[^>]*\bsrc\s*=\s*(["'])(.*?)\1/gi,
  /<(?:video)\b[^>]*\bposter\s*=\s*(["'])(.*?)\1/gi,
  /<link\b[^>]*\bhref\s*=\s*(["'])(.*?)\1/gi,
];

export function resolvePublicPath(pathname, rootDir = repoRoot) {
  if (!pathname.startsWith(PUBLIC_MOUNT)) return null;
  let decoded;
  try { decoded = decodeURIComponent(pathname.slice(PUBLIC_MOUNT.length)); }
  catch { return null; }
  const target = path.resolve(rootDir, decoded || '.');
  if (target !== rootDir && !target.startsWith(`${rootDir}${path.sep}`)) return null;
  return target;
}

function isIgnoredReference(value) {
  const ref = String(value || '').trim();
  return !ref || /^(?:#|https?:|\/\/|data:|blob:|javascript:|mailto:|tel:|about:)/i.test(ref);
}

export function extractLocalReferences(html, pageUrl) {
  const refs = new Set();
  for (const regex of LOCAL_ATTRS) {
    regex.lastIndex = 0;
    for (const match of html.matchAll(regex)) {
      const raw = match[2].trim();
      if (isIgnoredReference(raw)) continue;
      const url = new URL(raw, pageUrl);
      if (url.origin === new URL(pageUrl).origin) refs.add(url.href);
    }
  }
  for (const style of html.matchAll(/<style\b[^>]*>([\s\S]*?)<\/style>/gi)) {
    for (const urlMatch of style[1].matchAll(/url\(\s*(["']?)(.*?)\1\s*\)/gi)) {
      const raw = urlMatch[2].trim();
      if (isIgnoredReference(raw)) continue;
      const url = new URL(raw, pageUrl);
      if (url.origin === new URL(pageUrl).origin) refs.add(url.href);
    }
  }
  return [...refs];
}

function extractCssReferences(css, stylesheetUrl) {
  const refs = [];
  for (const match of css.matchAll(/url\(\s*(["']?)(.*?)\1\s*\)/gi)) {
    const raw = match[2].trim();
    if (isIgnoredReference(raw)) continue;
    const url = new URL(raw, stylesheetUrl);
    if (url.origin === new URL(stylesheetUrl).origin) refs.push(url.href);
  }
  return refs;
}

function extractModuleImports(js, moduleUrl) {
  const refs = [];
  const patterns = [
    /\b(?:import|export)\s+(?:[^'";]*?\s+from\s*)?(["'])(\.{1,2}\/[^"']+)\1/g,
    /\bimport\s*\(\s*(["'])(\.{1,2}\/[^"']+)\1\s*\)/g,
  ];
  for (const regex of patterns) {
    for (const match of js.matchAll(regex)) {
      const url = new URL(match[2], moduleUrl);
      if (url.origin === new URL(moduleUrl).origin) refs.push(url.href);
    }
  }
  return refs;
}

async function readRequest(url, timeoutMs = 8000) {
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), timeoutMs);
  try {
    const response = await fetch(url, { signal: controller.signal, redirect: 'manual' });
    const type = response.headers.get('content-type') || '';
    if (!response.ok) {
      await response.body?.cancel();
      throw new Error(`HTTP ${response.status}`);
    }
    if (new URL(url).pathname.endsWith('.html') && !/text\/html/i.test(type)) {
      await response.body?.cancel();
      throw new Error(`expected HTML, received ${type || 'no Content-Type'}`);
    }
    const pathname = new URL(url).pathname;
    const isHtml = /text\/html/i.test(type) || /\.(?:html?|htm)$/i.test(pathname);
    const shouldRead = isHtml || /\.(?:css|m?js|json)$/i.test(pathname);
    if (!shouldRead) {
      await response.body?.cancel();
      return { type, text: '' };
    }
    const text = await response.text();
    if (isHtml && !/<(?:!doctype\s+html|html|body)\b/i.test(text)) {
      throw new Error('response is not an HTML document');
    }
    return { type, text };
  } finally {
    clearTimeout(timer);
  }
}

export async function checkGameCatalog({ games, rootDir = repoRoot, catalogBasePath = '/games/site/community-games.json', log = true }) {
  assert.ok(Array.isArray(games), 'community catalog must have a games array');
  const server = http.createServer(async (request, response) => {
    const url = new URL(request.url || '/', 'http://127.0.0.1');
    let file = resolvePublicPath(url.pathname, rootDir);
    if (!file) { response.writeHead(404).end('outside GitHub Pages project path'); return; }
    try {
      let info = await stat(file);
      if (info.isDirectory()) { file = path.join(file, 'index.html'); info = await stat(file); }
      response.writeHead(200, { 'Content-Type': MIME[path.extname(file).toLowerCase()] || 'application/octet-stream', 'Content-Length': info.size });
      createReadStream(file).pipe(response);
    } catch {
      response.writeHead(404).end('not found');
    }
  });
  await new Promise((resolve, reject) => { server.once('error', reject); server.listen(0, '127.0.0.1', resolve); });
  const address = server.address();
  const origin = `http://127.0.0.1:${address.port}`;
  const failures = [];

  try {
    for (const game of games) {
      const id = String(game?.id || 'unknown');
      const play = String(game?.play || '').trim();
      let pageUrl;
      try { pageUrl = new URL(play, `${origin}${catalogBasePath}`); }
      catch { failures.push(`${id}: invalid play URL: ${play}`); continue; }
      if (pageUrl.origin !== origin || !pageUrl.pathname.startsWith(PUBLIC_MOUNT)) {
        failures.push(`${id}: play page must be hosted inside the GitHub Pages project, not ${play}`);
        continue;
      }

      const queue = [pageUrl.href];
      const visited = new Set();
      let pageOk = false;
      while (queue.length && visited.size < MAX_ASSETS_PER_GAME) {
        const currentUrl = queue.shift();
        if (visited.has(currentUrl)) continue;
        visited.add(currentUrl);
        try {
          const { type, text } = await readRequest(currentUrl);
          if (currentUrl === pageUrl.href) {
            pageOk = /text\/html/i.test(type) && text.length > 80;
          }
          if (!text) continue;
          const pathname = new URL(currentUrl).pathname;
          if (/\.css$/i.test(pathname) || /text\/css/i.test(type)) queue.push(...extractCssReferences(text, currentUrl));
          else if (/\.(?:m?js)$/i.test(pathname) || /javascript/i.test(type)) queue.push(...extractModuleImports(text, currentUrl));
          if (/\.html?$/i.test(pathname) || /text\/html/i.test(type)) queue.push(...extractLocalReferences(text, currentUrl));
        } catch (error) {
          failures.push(`${id}: ${new URL(currentUrl).pathname} failed to load (${error.message})`);
        }
      }
      if (!pageOk) failures.push(`${id}: launch page did not return a usable HTML document`);
      if (queue.length && visited.size >= MAX_ASSETS_PER_GAME) failures.push(`${id}: exceeded ${MAX_ASSETS_PER_GAME} local asset requests`);
      if (log) console.log(`[${pageOk ? 'OK' : 'FAIL'}] ${id}: ${visited.size} local page/assets checked`);
    }
  } finally {
    await new Promise(resolve => server.close(resolve));
  }

  if (failures.length) throw new Error(`Community game health check failed:\n${failures.map(message => `- ${message}`).join('\n')}`);
  return { games: games.length, ok: true };
}

async function main() {
  const community = JSON.parse(await readFile(catalogPath, 'utf8'));
  const rootCatalog = JSON.parse(await readFile(path.join(repoRoot, 'games.json'), 'utf8'));
  const communityResult = await checkGameCatalog({ games: community.games, catalogBasePath: '/games/site/community-games.json' });
  const rootResult = await checkGameCatalog({
    games: (rootCatalog.games || []).map(game => ({ ...game, play: game.url })),
    catalogBasePath: '/games/games.json',
  });
  console.log(`Game smoke check passed: ${communityResult.games} community and ${rootResult.games} main-menu launch pages, plus their local render assets, loaded over HTTP.`);
}

if (process.argv[1] && path.resolve(process.argv[1]) === fileURLToPath(import.meta.url)) {
  try { await main(); }
  catch (error) { console.error(error.message); process.exitCode = 1; }
}
