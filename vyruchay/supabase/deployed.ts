// Self-contained Supabase Edge Function, deployed as "vyruchay".
const token = Deno.env.get('VYRUCHAY_TELEGRAM_TOKEN') || '';
const url = Deno.env.get('SUPABASE_URL') || '';
const key = Deno.env.get('SUPABASE_SERVICE_ROLE_KEY') || '';
const menu = {keyboard: [['➕ Создать просьбу', '🔎 Найти просьбу'], ['📋 Мои просьбы', 'ℹ️ Правила']], resize_keyboard: true};
const rules = 'Помогайте добровольно и соблюдайте правила сервисов. Запрещены обман, фальшивые отзывы и просьбы передать пароли, коды или платёжные данные. Не отправляйте незнакомцам деньги. Реферальные ссылки допустимы только там, где это разрешено. Жалоба: /report ID причина. Для отклика нужен публичный username: он будет передан автору.';
const valid = (id: string) => /^\d{1,15}$/.test(id || '') && Number(id) > 0;
async function request(table: string, query = '', method = 'GET', body?: unknown, prefer = 'return=representation') {
  const res = await fetch(`${url}/rest/v1/vyruchay_${table}${query}`, {method, headers: {apikey: key, Authorization: `Bearer ${key}`, 'Content-Type': 'application/json', Prefer: prefer}, ...(body === undefined ? {} : {body: JSON.stringify(body)})});
  if (res.status === 409) return null;
  if (!res.ok) throw Error('database error');
  const text = await res.text(); return text ? JSON.parse(text) : [];
}
async function send(chat_id: number, text: string) {
  const res = await fetch(`https://api.telegram.org/bot${token}/sendMessage`, {method:'POST', headers:{'Content-Type':'application/json'}, body:JSON.stringify({chat_id,text,reply_markup:menu})});
  if (!res.ok || !(await res.json()).ok) throw Error('telegram error');
}
async function handle(update: any) {
  const m = update?.message;
  if (m?.chat?.type !== 'private' || !Number.isSafeInteger(m?.from?.id) || !Number.isSafeInteger(m.chat.id) || typeof m.text !== 'string') return;
  const uid = m.from.id, cid = m.chat.id, text = m.text.trim();
  const [first = '', ...args] = text.split(/\s+/), cmd = first.split('@')[0];
  const say = (s: string) => send(cid, s);
  if (cmd === '/start' || cmd === '/cancel') { await request('drafts', `?user_id=eq.${uid}`, 'DELETE'); return say('Привет! Я «Выручай» 🤝 Здесь можно попросить о небольшой помощи или помочь другим.\n\n' + rules); }
  if (cmd === '/help' || text === 'ℹ️ Правила') return say(rules + '\nОтмена: /cancel. Закрыть просьбу: /close ID.');
  if (cmd === '/report') {
    const match = text.match(/^\/report(?:@\w+)?\s+(\d+)\s+([\s\S]+)$/), reason = match?.[2]?.trim();
    if (!match || !valid(match[1]) || reason.length < 3 || reason.length > 500) return say('Напишите: /report ID причина (от 3 до 500 символов).');
    if (!(await request('tasks', `?id=eq.${match[1]}&select=id`)).length) return say('Просьба с таким номером не найдена.');
    await request('reports', '', 'POST', {task_id:match[1],reporter_id:uid,reason}); return say('Жалоба сохранена. Спасибо! Просьба пока не скрывается автоматически.');
  }
  if (cmd === '/close') {
    if (args.length !== 1 || !valid(args[0])) return say('Напишите /close ID, чтобы закрыть свою просьбу.');
    const rows = await request('tasks', `?id=eq.${args[0]}&owner_id=eq.${uid}&status=eq.open`, 'PATCH', {status:'closed'});
    return say(rows.length ? 'Просьба закрыта.' : 'Открытая просьба не найдена или принадлежит другому человеку.');
  }
  if (text === '➕ Создать просьбу') { await request('drafts', '?on_conflict=user_id', 'POST', {user_id:uid}, 'resolution=merge-duplicates,return=representation'); return say('Опишите задачу одним сообщением (10–500 символов): что нужно сделать, сколько это займёт и как вы отблагодарите. Не публикуйте личные данные. Отмена: /cancel.'); }
  if (text === '🔎 Найти просьбу') {
    const rows = await request('tasks', `?owner_id=neq.${uid}&status=eq.open&select=id,description&order=id.desc&limit=10`);
    if (!rows.length) return say('Пока нет открытых просьб других пользователей. Загляните позже!');
    for (const t of rows) await say(`Просьба №${t.id}\n${t.description}\n\nОтклик: /respond ${t.id}\nЖалоба: /report ${t.id} причина`); return;
  }
  if (text === '📋 Мои просьбы') {
    const rows = await request('tasks', `?owner_id=eq.${uid}&select=id,description,status&order=id.desc&limit=10`);
    if (!rows.length) return say('Вы ещё не создали просьб.');
    for (const t of rows) await say(`№${t.id} · ${t.status === 'open' ? 'открыта' : 'закрыта'}\n${t.description}\n/close ${t.id}`); return;
  }
  if (cmd === '/respond') {
    if (args.length !== 1 || !valid(args[0])) return say('Напишите /respond ID.');
    const task = (await request('tasks', `?id=eq.${args[0]}&status=eq.open&select=id,owner_id`))[0];
    if (!task || task.owner_id === uid) return say('Просьба недоступна или принадлежит вам.');
    const username = m.from.username || '';
    if (!/^[a-zA-Z0-9_]{5,32}$/.test(username)) return say('Для отклика установите публичное имя пользователя в настройках Telegram. Оно будет передано автору.');
    if (await request('responses', '', 'POST', {task_id:args[0],user_id:uid}) === null) return say('Вы уже откликнулись на эту просьбу.');
    try { await send(task.owner_id, `На просьбу №${task.id} откликнулся человек: @${username}. Напишите ему в Telegram.`); }
    catch (_) { await request('responses', `?task_id=eq.${args[0]}&user_id=eq.${uid}`, 'DELETE'); return say('Не удалось доставить отклик автору. Попробуйте позже.'); }
    return say('Отклик отправлен! Автор получил ваше имя пользователя и может вам написать.');
  }
  if ((await request('drafts', `?user_id=eq.${uid}&select=user_id`)).length) {
    if (text.length < 10 || text.length > 500 || text.startsWith('/')) return say('Описание должно содержать от 10 до 500 символов. Отмена: /cancel.');
    const t = (await request('tasks', '', 'POST', {owner_id:uid,description:text}))[0];
    await request('drafts', `?user_id=eq.${uid}`, 'DELETE'); return say(`Просьба №${t.id} опубликована. Её увидят другие пользователи. Закрыть: /close ${t.id}.`);
  }
  return say('Выберите действие в меню. Справка: /help.');
}
async function webhookSecret() {
  const bytes = await crypto.subtle.digest('SHA-256', new TextEncoder().encode('vyruchay-webhook-v1:' + token));
  return Array.from(new Uint8Array(bytes), b => b.toString(16).padStart(2,'0')).join('');
}
Deno.serve(async (req: Request) => {
  if (!token || !url || !key) return new Response('Not configured', {status:503});
  if (req.method !== 'POST') return new Response('Method not allowed', {status:405});
  if (req.headers.get('x-telegram-bot-api-secret-token') !== await webhookSecret()) return new Response('Unauthorized', {status:401});
  try { const body = await req.text(); if (body.length > 65536) return new Response('Too large',{status:413}); await handle(JSON.parse(body)); return new Response('ok'); }
  catch (_) { console.error('Webhook processing failed'); return new Response('Error',{status:500}); }
});
