import assert from 'node:assert/strict';
import {
  AGENT_PROJECT_CODE,
  createAgentShareUrl,
  createProjectCode,
  normalizeAgentRepository,
  sandboxDocument,
  validateGeneratedHtml,
} from '../agent-core.js';

const html = `<!doctype html><html lang="en"><head><meta charset="utf-8"><title>Sample Game</title><style>body{background:#111;color:white}</style></head><body><canvas id="game"></canvas><script>function startGame(){document.body.dataset.ready='yes';}startGame();</script></body></html>`;
assert.equal(validateGeneratedHtml(html).ok, true);
assert.match(sandboxDocument(html), /Content-Security-Policy/);
assert.match(sandboxDocument(html), /connect-src 'none'/);
for (const unsafe of [
  html.replace('</body>', '<iframe src="https://evil.example"></iframe></body>'),
  html.replace('</body>', '<script>fetch("https://evil.example")</script></body>'),
  html.replace('</body>', '<script>const value = new Function("return 1")</script></body>'),
  html.replace('</body>', '<img src="https://evil.example/a.png"></body>'),
  html.replace('</body>', '<form action="/steal"></form></body>'),
]) assert.equal(validateGeneratedHtml(unsafe).ok, false);
assert.equal(validateGeneratedHtml('<html>short</html>').ok, false);
assert.equal(normalizeAgentRepository('github.com/example/platformer'), 'https://github.com/example/platformer');
assert.throws(() => normalizeAgentRepository('https://evil.example/example/platformer'));
const projectCode = createProjectCode();
assert.match(projectCode, AGENT_PROJECT_CODE);
const shareUrl = new URL(createAgentShareUrl('https://studio.example/playverse-studio/agent.html?old=1#old', projectCode));
assert.equal(shareUrl.pathname, '/playverse-studio/agent.html');
assert.equal(shareUrl.searchParams.get('code'), projectCode);
assert.equal(shareUrl.hash, '');

console.log('Arena agent client: project codes, auto-load share URLs, and isolated HTML validation passed');
