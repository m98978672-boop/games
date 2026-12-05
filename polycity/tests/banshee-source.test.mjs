import {test} from 'node:test';
import assert from 'node:assert/strict';
import {BANSHEE_DFF_URL} from '../banshee-source.js';

test('адрес Banshee ведёт на конечный CORS-совместимый endpoint без редиректа', () => {
  const url = new URL(BANSHEE_DFF_URL);
  assert.equal(url.origin, 'https://gtastuff.com');
  assert.equal(url.pathname, '/api/file/');
  assert.equal(url.searchParams.get('name'), 'banshee.dff');
  assert.equal(url.searchParams.get('game'), 'gta3');
});
