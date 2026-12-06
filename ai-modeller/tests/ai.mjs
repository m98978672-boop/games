#!/usr/bin/env node
/* Тест клиента Tripo3D (ai-modeller/ai.js) с подменённой сетью.
   Проверяем контракт, ради которого ai.js и вынесен отдельно:
     • создание text-to-model задачи (заголовки, тело, модель по умолчанию);
     • опрос задачи: queued → running → success, onProgress вызван, GLB-URL отдан;
     • ошибка 401 превращается в человеческое сообщение про ключ;
     • waitForTask падает при failed и при таймауте;
     • баланс и file_token из /files.
   Запуск: node ai-modeller/tests/ai.mjs                               */

import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { createRequire } from 'node:module';

const here = path.dirname(fileURLToPath(import.meta.url));
const require = createRequire(import.meta.url);
const AI3D = require(path.join(here, '../ai.js'));

let passed = 0;
let failed = 0;
function check(name, condition, detail = '') {
  if (condition) { passed++; console.log('  ✓', name); }
  else { failed++; console.log(`  ✗ ${name}${detail ? ' — ' + detail : ''}`); }
}

function makeRes(payload, status = 200) {
  return { status, ok: status >= 200 && status < 300, text: async () => JSON.stringify(payload) };
}

/* ---------- 1. text-to-model: запрос и task_id ---------- */
{
  const calls = [];
  const fetchImpl = async (url, init) => {
    calls.push({ url, init });
    return makeRes({ code: 0, data: { task_id: 'task-42' } });
  };
  const client = AI3D.createTripoClient({ key: 'tsk_test_abcdef', fetchImpl });
  const taskId = await client.createTextToModel({ prompt: '  кубический хомяк  ', textureQuality: 'detailed' });
  check('task_id вернулся', taskId === 'task-42');
  const call = calls[0];
  check('POST на v3 text-to-model', call.init.method === 'POST' && String(call.url).endsWith('/v3/generation/text-to-model'), String(call.url));
  const body = JSON.parse(call.init.body);
  check('промпт обрезан и отправлен', body.prompt === 'кубический хомяк');
  check('PBR-текстуры включены', body.texture === true && body.pbr === true && body.texture_quality === 'detailed');
  check('модель v3.1 по умолчанию', body.model === AI3D.DEFAULT_MODEL, String(body.model));
  check('авторизация Bearer', /^Bearer tsk_test_abcdef$/.test(call.init.headers.Authorization));
}

/* ---------- 2. waitForTask: queued → running → success ---------- */
{
  const statuses = ['queued', 'running', 'success'];
  const progresses = [0, 55, 100];
  let poll = 0;
  const fetchImpl = async () => {
    const s = statuses[Math.min(poll, statuses.length - 1)];
    const p = progresses[Math.min(poll, progresses.length - 1)];
    poll += 1;
    if (s === 'success') {
      return makeRes({ code: 0, data: { status: 'success', progress: 100, output: { model_url: 'https://cdn.example/x.glb', rendered_image_url: 'https://cdn.example/x.png' }, consumed_credit: 20 } });
    }
    return makeRes({ code: 0, data: { status: s, progress: p } });
  };
  const events = [];
  const client = AI3D.createTripoClient({ key: 'tsk_test_abcdef', fetchImpl, sleep: async () => {} });
  const result = await client.waitForTask('task-42', { intervalMs: 1, timeoutMs: 10000, onProgress: (s, p) => events.push(`${s}:${p}`) });
  check('GLB-URL из output', result.output.model_url === 'https://cdn.example/x.glb');
  check('списанные кредиты прочитаны', result.credits === 20);
  check('onProgress звался для каждой стадии', events.join(',') === 'queued:0,running:55,success:100', events.join(','));
}

/* ---------- 3. failed-задача → понятная ошибка ---------- */
{
  const fetchImpl = async () => makeRes({ code: 0, data: { status: 'failed', progress: 100 } });
  const client = AI3D.createTripoClient({ key: 'tsk_test_abcdef', fetchImpl, sleep: async () => {} });
  let message = '';
  try { await client.waitForTask('task-x', { intervalMs: 1, timeoutMs: 1000 }); }
  catch (err) { message = err.message; }
  check('failed → ошибка с причиной', /failed/.test(message), message);
}

/* ---------- 4. таймаут ожидания ---------- */
{
  const fetchImpl = async () => makeRes({ code: 0, data: { status: 'running', progress: 10 } });
  const client = AI3D.createTripoClient({ key: 'tsk_test_abcdef', fetchImpl, sleep: async () => {} });
  let message = '';
  const start = Date.now();
  try { await client.waitForTask('task-slow', { intervalMs: 1, timeoutMs: 50 }); }
  catch (err) { message = err.message; }
  check('таймаут срабатывает', /5 минут|тайм|не ответил|task-slow/.test(message), message);
  check('таймаут не висит вечно', Date.now() - start < 5000);
}

/* ---------- 5. 401 → человеческое сообщение ---------- */
{
  const fetchImpl = async () => makeRes({ code: 40101, message: 'invalid token' }, 401);
  const client = AI3D.createTripoClient({ key: 'tsk_wrong_000000', fetchImpl });
  let message = '';
  try { await client.balance(); } catch (err) { message = err.message; }
  check('401 объясняет про ключ', /ключ/i.test(message), message);
}

/* ---------- 6. баланс и загрузка файла ---------- */
{
  const calls = [];
  const fetchImpl = async (url, init) => {
    calls.push({ url, init });
    if (String(url).endsWith('/account/balance')) return makeRes({ code: 0, data: { balance: 250, frozen: 5 } });
    if (String(url).endsWith('/files')) return makeRes({ code: 0, data: { file_token: 'file_xyz789' } });
    return makeRes({ code: 1, message: 'nope' }, 500);
  };
  const client = AI3D.createTripoClient({ key: 'tsk_test_abcdef', fetchImpl });
  const balance = await client.balance();
  check('баланс прочитан', balance.balance === 250 && balance.frozen === 5);

  const blob = new Blob(['png-bytes'], { type: 'image/png' });
  const uploaded = await client.uploadImage(blob, 'photo.png');
  check('file_token получен', uploaded.file_token === 'file_xyz789');
  const uploadCall = calls.find((c) => String(c.url).endsWith('/files'));
  check('загрузка multipart без ручного Content-Type', !uploadCall.init.headers['Content-Type'] || !/multipart/.test(uploadCall.init.headers['Content-Type']));
}

/* ---------- 7. пустой ключ отклоняется сразу ---------- */
{
  let message = '';
  try { AI3D.createTripoClient({ key: '  ' }); } catch (err) { message = err.message; }
  check('пустой ключ — понятная ошибка', /ключ/i.test(message), message);
}

console.log(`\n════ ИИ-МОДЕЛЕР · ai.js: ${passed} прошло, ${failed} упало ════`);
process.exit(failed ? 1 : 0);
