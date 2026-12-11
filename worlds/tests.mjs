import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import { stat } from 'node:fs/promises';
import { pathToFileURL } from 'node:url';

const files = ['index.html', 'worlds.css', 'worlds.js'];
const contents = Object.fromEntries(await Promise.all(files.map(async f => [f, await readFile(new URL(`./${f}`, import.meta.url), 'utf8')])));
const html = contents['index.html'], js = contents['worlds.js'], css = contents['worlds.css'];
for (const id of ['worldCanvas','playMode','buildMode','worldList','sharePresence','playerList','touchControls','worldDialog','profileDialog','fullscreenButton']) assert.match(html, new RegExp(`id="${id}"`), `HTML control #${id} exists`);
assert.ok(js.includes("'../ai-modeller/vendor/three.module.js'"), 'Three.js module is imported locally');assert.ok(!html.includes('telegram.org/js/telegram-web-app.js'), 'No remote Telegram SDK script (bughunt #609; roxtown convention)');
assert.ok(js.includes('W.Telegram?.WebApp'), 'Telegram bridge access stays optional-chained (game works without the SDK)');
assert.match(js, /function syncPresence\(\)/, 'switching worlds refreshes presence without a missing callback');
for (const feature of ['WebGLRenderer','PerspectiveCamera','makeAvatar','createWorld','placeBlock','exportWorld','miniforge_world_presence','requestFullscreen']) assert.ok(js.includes(feature), `${feature} is implemented`);
assert.match(css,/max-width:700px/);assert.match(css,/\.touch-controls/);assert.doesNotMatch(js,/ratmes_presence|RatMes/,'world client uses its own MiniForge presence API');
const three = await import(pathToFileURL(new URL('../ai-modeller/vendor/three.module.js', import.meta.url).pathname));
assert.ok(Number(three.REVISION) >= 150, '3D engine module loads');
// Coin geometry is constructed during the first scene build. Polyhedron subdivision
// requires an integer detail level; a fractional value crashes with "reading x".
assert.match(js, /new THREE\.OctahedronGeometry\(\.42,\s*\d+\)/, 'coin geometry uses an integer subdivision detail');
assert.doesNotThrow(() => new three.OctahedronGeometry(.42, 1), 'coin geometry can be created without a Three.js runtime exception');
const game = JSON.parse(await readFile(new URL('../games.json', import.meta.url), 'utf8')).games.find(item => item.id === 'miniforge-worlds');
assert.equal(game?.url,'worlds/');assert.equal(game?.cover,'assets/covers/miniforge-worlds.svg');await stat(new URL('../assets/covers/miniforge-worlds.svg',import.meta.url));
const migration=await readFile(new URL('../supabase/migrations/20261210215100_miniforge_world_presence.sql',import.meta.url),'utf8');
assert.match(migration,/CREATE TABLE IF NOT EXISTS public\.miniforge_world_presence/);assert.match(migration,/ENABLE ROW LEVEL SECURITY/);
console.log('MiniForge Worlds: 3D engine, Telegram bridge, mobile controls, creator, catalog route and live-world schema passed.');
