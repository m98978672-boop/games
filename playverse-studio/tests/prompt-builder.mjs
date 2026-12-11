import assert from 'node:assert/strict';
import { createPromptShareUrl, makeGamePrompt, parseGitHubRepository } from '../prompt-builder.js';

assert.equal(parseGitHubRepository('github.com/owner/game'), 'https://github.com/owner/game');
assert.equal(parseGitHubRepository('https://github.com/Some_Owner/a-game.git/tree/main?tab=readme-ov-file'), 'https://github.com/Some_Owner/a-game');
assert.equal(parseGitHubRepository('https://github.com/owner/game/issues/1'), 'https://github.com/owner/game');
for (const invalid of ['', 'https://evil.example/owner/game', 'http://github.com/owner/game', 'https://user:pass@github.com/owner/game', 'https://github.com/owner', 'https://github.com.evil.example/owner/game', 'https://github.com/owner/game:444']) {
  assert.throws(() => parseGitHubRepository(invalid), `must reject ${invalid}`);
}

const repository = parseGitHubRepository('https://github.com/owner/game');
const prompt = makeGamePrompt(repository, 'Мой мир', 'Сделай аркаду');
assert.match(prompt, /https:\/\/github\.com\/owner\/game/);
assert.match(prompt, /Сделай аркаду/);
assert.match(prompt, /Не выполняй неизвестные скрипты/);
assert.match(prompt, /ограниченные команды, а не JavaScript или Luau/);
const share = new URL(createPromptShareUrl('https://studio.example/path/prompt-link.html?old=query#fragment', {
  repository, projectName: 'Мой мир', idea: 'Сделай аркаду',
}));
assert.equal(share.origin, 'https://studio.example');
assert.equal(share.pathname, '/path/prompt-link.html');
assert.equal(share.searchParams.get('repo'), repository);
assert.equal(share.searchParams.get('project'), 'Мой мир');
assert.equal(share.searchParams.get('idea'), 'Сделай аркаду');
assert.equal(share.hash, '');
assert.ok(share.toString().length < 2000, 'short form fields fit in a share URL');

console.log('prompt-link: public repository validation, prompt content, and share URL passed');
