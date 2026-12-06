// Supabase Edge Function. Telegram authentication uses its secret header, not Supabase JWT.
import { handleUpdate, MENU } from './handler.mjs';
const env = (key: string) => Deno.env.get(key) || '';
const url = env('SUPABASE_URL');
const key = env('SUPABASE_SERVICE_ROLE_KEY');
const token = env('TELEGRAM_BOT_TOKEN');
const secret = env('TELEGRAM_WEBHOOK_SECRET');

async function dbRequest(table: string, query = '', method = 'GET', body?: unknown, extra = '') {
  const response = await fetch(`${url}/rest/v1/${table}${query}`, {
    method, headers: { apikey: key, Authorization: `Bearer ${key}`, 'Content-Type': 'application/json', Prefer: extra || 'return=representation' },
    ...(body === undefined ? {} : { body: JSON.stringify(body) }),
  });
  if (response.status === 409) return null;
  if (!response.ok) throw new Error('database request failed');
  const text = await response.text();
  return text ? JSON.parse(text) : [];
}
const db = {
  deleteDraft: (id: number) => dbRequest('vyruchay_drafts', `?user_id=eq.${id}`, 'DELETE'),
  setDraft: (id: number) => dbRequest('vyruchay_drafts', '?on_conflict=user_id', 'POST', { user_id: id }, 'resolution=merge-duplicates,return=representation'),
  hasDraft: async (id: number) => (await dbRequest('vyruchay_drafts', `?user_id=eq.${id}&select=user_id`)).length > 0,
  createTask: async (id: number, description: string) => (await dbRequest('vyruchay_tasks', '', 'POST', { owner_id: id, description }))[0],
  getTask: async (id: string, open: boolean) => (await dbRequest('vyruchay_tasks', `?id=eq.${id}${open ? '&status=eq.open' : ''}&select=id,owner_id,status`))[0],
  closeTask: async (id: string, owner: number) => (await dbRequest('vyruchay_tasks', `?id=eq.${id}&owner_id=eq.${owner}&status=eq.open`, 'PATCH', { status: 'closed' })).length > 0,
  listOpen: (id: number) => dbRequest('vyruchay_tasks', `?owner_id=neq.${id}&status=eq.open&select=id,description&order=id.desc&limit=10`),
  listMine: (id: number) => dbRequest('vyruchay_tasks', `?owner_id=eq.${id}&select=id,description,status&order=id.desc&limit=10`),
  report: (task: string, reporter: number, reason: string) => dbRequest('vyruchay_reports', '', 'POST', { task_id: task, reporter_id: reporter, reason }),
  addResponse: async (task: string, user: number) => (await dbRequest('vyruchay_responses', '', 'POST', { task_id: task, user_id: user })) !== null,
  deleteResponse: (task: string, user: number) => dbRequest('vyruchay_responses', `?task_id=eq.${task}&user_id=eq.${user}`, 'DELETE'),
};
async function send(chat_id: number, text: string) {
  const response = await fetch(`https://api.telegram.org/bot${token}/sendMessage`, {
    method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ chat_id, text, reply_markup: MENU }),
  });
  if (!response.ok || !(await response.json()).ok) throw new Error('Telegram send failed');
}
Deno.serve(async (request: Request) => {
  if (!url || !key || !token || !secret) return new Response('Not configured', { status: 503 });
  if (request.method !== 'POST') return new Response('Method not allowed', { status: 405 });
  if (request.headers.get('x-telegram-bot-api-secret-token') !== secret) return new Response('Unauthorized', { status: 401 });
  try {
    const body = await request.text();
    if (body.length > 65536) return new Response('Too large', { status: 413 });
    await handleUpdate(JSON.parse(body), db, send);
    return new Response('ok');
  } catch (_) {
    // Не логируем исключения: адрес Telegram API содержит токен.
    console.error('Webhook processing failed');
    return new Response('Error', { status: 500 });
  }
});
