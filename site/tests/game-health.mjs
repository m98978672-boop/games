import assert from 'node:assert/strict';
import { mkdtemp, mkdir, rm, writeFile } from 'node:fs/promises';
import os from 'node:os';
import path from 'node:path';
import { checkGameCatalog, extractLocalReferences, resolvePublicPath } from '../scripts/check-game-health.mjs';

const root = await mkdtemp(path.join(os.tmpdir(), 'games-health-'));
try {
  await mkdir(path.join(root, 'toy'), { recursive: true });
  await writeFile(path.join(root, 'toy/index.html'), '<!doctype html><html><head><link rel="stylesheet" href="./style.css"><script type="module" src="./game.js"></script></head><body><img src="./cover.svg"></body></html>');
  await writeFile(path.join(root, 'toy/style.css'), 'body{background:url("./pixel.svg")}');
  await writeFile(path.join(root, 'toy/game.js'), "import './engine.mjs';\nconsole.log('ready');");
  await writeFile(path.join(root, 'toy/engine.mjs'), 'export const loaded = true;');
  await writeFile(path.join(root, 'toy/pixel.svg'), '<svg xmlns="http://www.w3.org/2000/svg"></svg>');
  await writeFile(path.join(root, 'toy/cover.svg'), '<svg xmlns="http://www.w3.org/2000/svg"></svg>');
  const games = [{ id: 'toy', play: '../toy/index.html' }];
  assert.equal(resolvePublicPath('/outside/index.html', root), null, 'paths outside the Pages prefix must be rejected');
  assert.deepEqual(extractLocalReferences('<img src="./cover.svg"><script src="https://cdn.example/app.js"></script>', 'https://example.test/games/toy/index.html'), ['https://example.test/games/toy/cover.svg']);
  assert.deepEqual(await checkGameCatalog({ games, rootDir: root, log: false }), { games: 1, ok: true });
  assert.deepEqual(await checkGameCatalog({ games: [{ id: 'toy', play: 'toy/' }], rootDir: root, catalogBasePath: '/games/games.json', log: false }), { games: 1, ok: true });

  await writeFile(path.join(root, 'toy/index.html'), '<!doctype html><html><body><script src="./missing.js"></script></body></html>');
  await assert.rejects(checkGameCatalog({ games, rootDir: root, log: false }), /missing\.js failed to load \(HTTP 404\)/, 'missing runtime assets must block publication');
  await assert.rejects(checkGameCatalog({ games: [{ id: 'remote', play: 'https://example.test/' }], rootDir: root, log: false }), /must be hosted inside the GitHub Pages project/, 'unverified external play pages must not be publishable');
} finally {
  await rm(root, { recursive: true, force: true });
}

console.log('Community game health: pages, linked runtime assets, and reject-on-404 policy passed.');
