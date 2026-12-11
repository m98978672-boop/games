import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import vm from 'node:vm';

const source = await readFile(new URL('./studio.js', import.meta.url), 'utf8');
const start = source.indexOf('function buildGameHTML(');
const end = source.indexOf('\nfunction hitObject', start);
assert(start >= 0 && end > start, 'standalone HTML builder must exist');
const escapeHtml = value => String(value ?? '').replace(/[&<>"']/g, char => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[char]);
const buildGameHTML = new Function('h', `${source.slice(start, end)}; return buildGameHTML`)(escapeHtml);
const project = {
  id: 'test-game', name: 'Тест </script>', background: '#cbe9f5', ground: '#9bd779', levelName: 'Уровень 1',
  objects: [
    { id: 'player', type: 'player', name: 'Игрок', x: 30, y: 30, w: 26, h: 34, color: '#8068dc' },
    { id: 'coin', type: 'coin', name: 'Монета', x: 30, y: 40, w: 20, h: 20, color: '#f2bd42' },
    { id: 'floor', type: 'platform', name: 'Земля', x: 0, y: 330, w: 640, h: 30, color: '#8cc76e' },
  ],
  rules: [{ event: 'coin', action: 'score', value: '5' }],
  code: "game.on('coin', () => game.addScore(2));",
};
const html = buildGameHTML(project);
assert.match(html, /<title>Тест &lt;\/script&gt;<\/title>/);
assert.doesNotMatch(html, /<script[^>]+src=/i, 'export must not depend on external scripts');
const dataTag = html.match(/<script type="application\/json" id="project">([\s\S]*?)<\/script>/);
assert(dataTag, 'project data must be embedded safely');
assert.deepEqual(JSON.parse(dataTag[1]), project, 'serialized project must round-trip exactly');
const runtimeTag = [...html.matchAll(/<script(.*?)>([\s\S]*?)<\/script>/g)].find(match => !match[1].includes('application/json'));
assert(runtimeTag, 'export must contain its own game runtime');
new Function(runtimeTag[2]);
assert.match(runtimeTag[2], /ArrowLeft/);
assert.match(runtimeTag[2], /data-key/);

const elements = {
  '#project': { textContent: dataTag[1] },
  '#game': { width: 640, height: 360, getContext: () => context2d },
  '#score': { textContent: '' }, '#message': { textContent: '' },
  '#finish': { hidden: true }, '#finishTitle': { textContent: '' }, '#finishText': { textContent: '' },
  '#restart': { onclick: null }, '#again': { onclick: null },
};
const context2d = { fillRect() {}, beginPath() {}, ellipse() {}, fill() {}, arc() {}, moveTo() {}, lineTo() {}, closePath() {} };
const listeners = {};
let frame;
const document = {
  querySelector: selector => elements[selector],
  querySelectorAll: () => [],
};
const window = { addEventListener: (name, fn) => { listeners[name] = fn; } };
vm.runInNewContext(runtimeTag[2], { document, window, requestAnimationFrame: fn => { frame = fn; }, setTimeout: () => 1, clearTimeout() {} });
assert.equal(typeof frame, 'function', 'runtime should start its animation loop');
frame();
assert.equal(elements['#score'].textContent, 'Очки: 8', 'coin collision must execute both custom code and configured rule');
console.log('MiniForge Studio: exported game HTML, embedded project, controls, collisions, and event rules passed.');
