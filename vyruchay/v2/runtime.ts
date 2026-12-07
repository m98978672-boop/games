import { handleUpdate } from './core.mjs';
import { createDb } from './db.mjs';
import { formatTelegramText } from './format.mjs';
const token = Deno.env.get('VYRUCHAY_TELEGRAM_TOKEN') || '';
// Должен быть независимым случайным секретом, а не производным от раскрытого токена.
const secret = Deno.env.get('VYRUCHAY_WEBHOOK_SECRET_V2') || '';
const url = Deno.env.get('SUPABASE_URL') || '';
const key = Deno.env.get('SUPABASE_SERVICE_ROLE_KEY') || '';
const db = createDb(url, key);
const adminId = Number(Deno.env.get('VYRUCHAY_ADMIN_ID') || '5896173336');
async function send(chat_id: number, text: string, reply_markup: unknown, photo?: string) {
 const r = await fetch(`https://api.telegram.org/bot${token}/sendMessage`, {method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify({chat_id,text:formatTelegramText(text),parse_mode:'HTML',reply_markup}),signal:AbortSignal.timeout(7000)});
 if (!r.ok || !(await r.json()).ok) throw Error('Telegram send failed');
 if (photo) { try { const img=await fetch(`https://api.telegram.org/bot${token}/sendPhoto`, {method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify({chat_id,photo}),signal:AbortSignal.timeout(7000)}); if (!img.ok) console.error('StickRat image unavailable'); } catch { console.error('StickRat image unavailable'); } }
 if (/^🎉 Объявление №\d+ опубликовано!/.test(text)) {
  try { await fetch(`https://api.telegram.org/bot${token}/sendAnimation`, {method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify({chat_id,animation:'https://raw.githubusercontent.com/m98978672-boop/games/1766636a41289b1acadb059562d2e08f6bb33b4f/vyruchay/v2/searching.gif',caption:'🐭 Запрос опубликован — ждём отклика!'}),signal:AbortSignal.timeout(5000)}); } catch {}
 }
}
let inFlight = 0;
export async function handleRequest(req: Request) {
 if (!token || !secret || !url || !key) return new Response('Not configured', {status:503});
 if (req.method !== 'POST') return new Response('Method not allowed', {status:405});
 if (req.headers.get('x-telegram-bot-api-secret-token') !== secret) return new Response('Unauthorized', {status:401});
 // Per-instance overload shedding; Telegram may retry 503. Not a global queue or capacity guarantee.
 if (inFlight >= 40) return new Response('Busy', {status:503,headers:{'Retry-After':'2'}});
 inFlight++;
 try {
  const text = await req.text(); if (text.length > 65536) return new Response('Too large', {status:413});
  const update = JSON.parse(text);
  if (update.callback_query?.id) { try { await fetch(`https://api.telegram.org/bot${token}/answerCallbackQuery`, {method:'POST', headers:{'Content-Type':'application/json'}, body:JSON.stringify({callback_query_id:update.callback_query.id}),signal:AbortSignal.timeout(2000)}); } catch {} }
  const actionChat = update.message?.chat || update.callback_query?.message?.chat;
  const actionUser = update.message?.from || update.callback_query?.from;
  if (inFlight < 5 && actionChat?.type === 'private' && actionChat.id === actionUser?.id && (update.callback_query?.data || ['🗂 Каталог','➕ Создать','🔎 Найти запрос','📝 Подать запрос','🎁 Как обменяться'].includes(update.message?.text))) {
   await fetch(`https://api.telegram.org/bot${token}/sendChatAction`, {method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify({chat_id:actionChat.id,action:'typing'}),signal:AbortSignal.timeout(1500)}).catch(()=>{});
  }
  // Count only genuine private message / button updates; do not store content.
  const item = update.message || update.callback_query?.message;
  const actor = update.message?.from || update.callback_query?.from;
  if (Number.isSafeInteger(update.update_id) && update.update_id >= 0 && Number.isSafeInteger(actor?.id) && item?.chat?.type === 'private' && item.chat.id === actor.id && (typeof update.message?.text === 'string' || typeof update.callback_query?.data === 'string')) {
   try { await db.recordEvent(update.update_id, actor.id); } catch { console.error('Statistics recording failed'); }
  }
  await handleUpdate(update, db, send, adminId);
  // Иллюстрация — дополнительное оформление; отказ Telegram не блокирует /start.
  if (update.message?.chat?.type === 'private' && update.message?.chat?.id === update.message?.from?.id && /^\/start(?:@\w+)?(?:\s|$)/.test(update.message?.text || '')) {
   try { await fetch(`https://api.telegram.org/bot${token}/sendPhoto`, {method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify({chat_id:update.message.chat.id,photo:'https://raw.githubusercontent.com/m98978672-boop/games/23c9bfd6a0ce08a042c8a3aa2d4c9c986ae3e54f/vyruchay/v2/welcome-new.jpg',caption:'🐭 Выручай — вместе проще! Выбирай действие в меню 🤝'}),signal:AbortSignal.timeout(5000)}); } catch {}
  }
  if (update.message?.chat?.type === 'private' && update.message.chat.id === update.message?.from?.id && (/^\/refhelp(?:@\w+)?(?:\s|$)/.test(update.message?.text || '') || update.message?.text === '🎁 Как обменяться')) {
   try { await fetch(`https://api.telegram.org/bot${token}/sendPhoto`, {method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify({chat_id:update.message.chat.id,photo:'https://raw.githubusercontent.com/m98978672-boop/games/77cea6810f3a9f447cbd8cce4f5667446136ba94/vyruchay/v2/referral.png',caption:'🎁 Обменивайтесь добровольно и внимательно читайте условия!'}),signal:AbortSignal.timeout(5000)}); } catch {}
  }
  return new Response('ok');
 } catch { console.error('Webhook failed'); return new Response('Error', {status:500}); }
 finally { inFlight--; }
}
