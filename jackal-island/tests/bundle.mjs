// Бандл не должен отставать от исходников: node jackal-island/tests/bundle.mjs
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import path from 'node:path';
import { root, sourceHash } from '../tools/source-hash.mjs';

const head = readFileSync(path.join(root, 'game.bundle.js'), 'utf8').slice(0, 300);
assert.ok(head.includes(`src:${sourceHash()} `), 'game.bundle.js отстал от src/: выполните npm run build в jackal-island/');
const html = readFileSync(path.join(root, 'index.html'), 'utf8');
assert.ok(html.includes('<script src="game.bundle.js"></script>'), 'index.html должен грузить game.bundle.js');
assert.ok(!html.includes('type="module"'), 'модульные скрипты не работают с file://');
console.log('✓ game.bundle.js собран из текущих исходников');
