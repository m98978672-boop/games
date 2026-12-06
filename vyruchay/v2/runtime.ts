import { handleUpdate } from './core.mjs';
import { createDb } from './db.mjs';
const token = Deno.env.get('VYRUCHAY_TELEGRAM_TOKEN') || '';
// Должен быть независимым случайным секретом, а не производным от раскрытого токена.
const secret = Deno.env.get('VYRUCHAY_WEBHOOK_SECRET_V2') || '';
const url = Deno.env.get('SUPABASE_URL') || '';
const key = Deno.env.get('SUPABASE_SERVICE_ROLE_KEY') || '';
const db = createDb(url, key);
const adminId = Number(Deno.env.get('VYRUCHAY_ADMIN_ID') || '5896173336');
async function send(chat_id: number, text: string, reply_markup: unknown) {
 // Короткий индикатор «печатает» — штатная анимация Telegram.
 try { await fetch(`https://api.telegram.org/bot${token}/sendChatAction`, {method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify({chat_id,action:'typing'})}); } catch {}
 const r = await fetch(`https://api.telegram.org/bot${token}/sendMessage`, {method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify({chat_id,text,reply_markup})});
 if (!r.ok || !(await r.json()).ok) throw Error('Telegram send failed');
}
export async function handleRequest(req: Request) {
 if (!token || !secret || !url || !key) return new Response('Not configured', {status:503});
 if (req.method !== 'POST') return new Response('Method not allowed', {status:405});
 if (req.headers.get('x-telegram-bot-api-secret-token') !== secret) return new Response('Unauthorized', {status:401});
 try {
  const text = await req.text(); if (text.length > 65536) return new Response('Too large', {status:413});
  const update = JSON.parse(text);
  if (update.callback_query?.id) { try { await fetch(`https://api.telegram.org/bot${token}/answerCallbackQuery`, {method:'POST', headers:{'Content-Type':'application/json'}, body:JSON.stringify({callback_query_id:update.callback_query.id})}); } catch {} }
  await handleUpdate(update, db, send, adminId); return new Response('ok');
 } catch { console.error('Webhook failed'); return new Response('Error', {status:500}); }
}
