import assert from 'node:assert/strict';
import test from 'node:test';
import { createDiary, DIARY_LIMITS } from '../src/agent/diary.mjs';

function fakeStorage(initial = null) {
  const data = new Map();
  if (initial !== null) data.set('phone-agent.diary.v1', initial);
  return {
    data,
    async getItem(key) {
      return data.has(key) ? data.get(key) : null;
    },
    async setItem(key, value) {
      data.set(key, value);
    },
    async removeItem(key) {
      data.delete(key);
    },
  };
}

test('diary stores, lists and removes entries in the encrypted storage', async () => {
  const storage = fakeStorage();
  let seq = 0;
  const diary = createDiary({
    storage,
    idFactory: () => `diary-2000000000-entry${String(seq++).padStart(3, '0')}`,
    now: () => '2026-12-17T10:00:00.000Z',
  });

  const saved = await diary.add('  Мой кот зовут Мурка  ');
  assert.equal(saved.text, 'Мой кот зовут Мурка');
  await diary.add('День рождения — 15 марта');

  const all = await diary.list();
  assert.equal(all.length, 2);
  assert.equal(all[0].text, 'День рождения — 15 марта', 'newest first');
  assert.ok(all[0].id.startsWith('diary-'));

  const found = await diary.list({ query: 'мурка' });
  assert.equal(found.length, 1);
  assert.equal(found[0].text, 'Мой кот зовут Мурка');

  assert.equal(await diary.count(), 2);
  assert.equal(await diary.remove(found[0].id), true);
  assert.equal(await diary.remove('diary-9999999999-zzzzzzzz'), false);
  assert.equal(await diary.count(), 1);

  await diary.clear();
  assert.equal(await diary.count(), 0);
  assert.equal(await diary.formatSystemBlock(), '');
});

test('diary validates entry text strictly', async () => {
  const diary = createDiary({ storage: fakeStorage() });
  await assert.rejects(diary.add('   '), /must not be empty/);
  await assert.rejects(diary.add(123), /must be a string/);
  await assert.rejects(diary.add('x'.repeat(DIARY_LIMITS.MAX_TEXT_CHARS + 1)), /at most 2000/);
  assert.equal(await diary.count(), 0);
});

test('diary refuses corrupt saved data instead of silently replacing it', async () => {
  const corrupt = createDiary({ storage: fakeStorage('{not json') });
  await assert.rejects(corrupt.list(), /invalid; refusing to replace/);

  const badEntry = createDiary({
    storage: fakeStorage(JSON.stringify({ version: 1, entries: [{ id: 'nope', text: 'x', createdAt: '2026-01-01T00:00:00Z' }] })),
  });
  await assert.rejects(badEntry.list(), /invalid id/);
});

test('diary keeps at most the newest entries and formats a compact prompt block', async () => {
  const storage = fakeStorage();
  const diary = createDiary({ storage, idFactory: () => `diary-${Date.now()}-${Math.random().toString(36).slice(2, 10)}` });
  for (let index = 0; index < DIARY_LIMITS.MAX_ENTRIES + 5; index += 1) {
    await diary.add(`Запись номер ${index}`);
  }
  assert.equal(await diary.count(), DIARY_LIMITS.MAX_ENTRIES);
  const oldest = await diary.list({ limit: DIARY_LIMITS.MAX_ENTRIES });
  assert.ok(!oldest.some((entry) => entry.text === 'Запись номер 0'), 'oldest entries are dropped');

  const block = await diary.formatSystemBlock();
  assert.ok(block.startsWith('ДНЕВНИК'), 'block is labeled');
  assert.ok(block.includes('Запись номер 204'), 'newest entry is present');
  assert.ok(block.length <= 200 + DIARY_LIMITS.CONTEXT_MAX_CHARS, 'block stays compact');
});

test('diary context never exceeds its char budget even with huge entries', async () => {
  const diary = createDiary({ storage: fakeStorage() });
  await diary.add('Ф'.repeat(2_000));
  await diary.add('И'.repeat(2_000));
  const block = await diary.formatSystemBlock();
  assert.ok(block.length <= 200 + DIARY_LIMITS.CONTEXT_MAX_CHARS);
  assert.ok(block.includes('…'), 'long entries are truncated');
});

test('concurrent diary adds never lose an entry', async () => {
  const diary = createDiary({ storage: fakeStorage() });
  await Promise.all(Array.from({ length: 25 }, (_, index) => diary.add(`Факт ${index}`)));
  assert.equal(await diary.count(), 25);
});
