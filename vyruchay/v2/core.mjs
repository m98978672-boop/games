import { referralInput, assessLink, inspectSharedMessage } from './link-safety.mjs';
// Логика второй версии. db и send — серверные зависимости; identity берётся только из Telegram webhook.
export const CATEGORIES = { '🎁 Рефералы': 'referral', '🧪 Тестирование': 'testing', '💡 Советы': 'advice', '📚 Учёба': 'learning', '🎨 Творчество': 'creative', '📍 Рядом': 'local', '🤝 Другое': 'other' };
export const OWNER_RANK = 2147483647;
export function ratRank(rank) {
 if (rank === OWNER_RANK) return {title:'👑 Главный Крыс', value:'∞'};
 if (rank <= -10) return {title:'🐀 Крыса-одиночка', value:String(rank)};
 if (rank < 0) return {title:'🐾 Осторожный крысёныш', value:String(rank)};
 const value = rank > 0 ? `+${rank}` : '0';
 if (rank < 5) return {title:'🐭 Крысёнок', value};
 if (rank < 15) return {title:'🧀 Сырный искатель', value};
 if (rank < 30) return {title:'🐀 Крыс-помощник', value};
 if (rank < 60) return {title:'🛡 Хранитель норы', value};
 if (rank < 100) return {title:'👑 Вожак стаи', value};
 return {title:'🌟 Легендарный Крыс', value};
}
const labels = Object.fromEntries(Object.entries(CATEGORIES).map(([label, code]) => [code, label]));
export const MENU = { keyboard: [['📝 Подать запрос', '🔎 Найти запрос'], ['💬 Мои диалоги', '📋 Мои просьбы'], ['🏅 Мой ранг', '🛡 Безопасность'], ['🎁 Пригласить друга', '🐭 Мой СтикРет']], resize_keyboard: true };
const ADMIN_MENU = { ...MENU, keyboard: [...MENU.keyboard, ['📊 Статистика']] };
export const SAFETY = '🛡 Безопасность\n🔐 Не передавай пароли, одноразовые коды входа, паспортные и платёжные данные. Не плати незнакомцам.\n🔎 Проверяй ссылки и условия программ: бот не проверяет выполнение, а рейтинг не гарантирует честность.\n💬 Сообщения проходят через сервер бота — не раскрывай личные данные. Если что-то не так, останови диалог или пожалуйся.';
const idok = value => /^\d{1,15}$/.test(value || '') && +value > 0;
const chatButtons = id => ({inline_keyboard:[[{text:'✍️ Написать',callback_data:`act:write:${id}`}],[{text:'🎁 Условия рефералов',callback_data:`act:refsetup:${id}`},{text:'📋 Посмотреть условия',callback_data:`act:showterms:${id}`}],[{text:'✅ Готово',callback_data:`act:done:${id}`},{text:'↩️ Отказаться',callback_data:`act:decline:${id}`}],[{text:'🚩 Пожаловаться',callback_data:`act:reportinfo:${id}`},{text:'🛑 Остановить',callback_data:`act:stopask:${id}`}]]});
const viewButton = id => ({inline_keyboard:[[{text:'📋 Посмотреть условия',callback_data:`act:showterms:${id}`}],[{text:'↩️ Отказаться',callback_data:`act:decline:${id}`}]]});
const categoryChoices = mode => {
 const items = Object.entries(CATEGORIES).map(([label,code]) => ({text:`${mode === 'create' ? '➕' : '🔎'} ${label}`, callback_data:`category:${mode}:${code}`}));
 return {inline_keyboard: Array.from({length:Math.ceil(items.length/2)},(_,i)=>items.slice(i*2,i*2+2))};
};

export async function handleUpdate(update, db, send, adminId = 0) {
 const cb = update?.callback_query;
 const parsed = typeof cb?.data === 'string' ? cb.data.match(/^rate:(\d{1,15}):([1-5])$/) : null;
 const action = typeof cb?.data === 'string' ? cb.data.match(/^act:(respond|accept|done|decline|confirm|checkref|write|refsetup|showterms|reportinfo|stopask|stopnow|back|close):(\d{1,15})$/) : null;
 const wearAction = typeof cb?.data === 'string' ? cb.data.match(/^stick:(head|body):(none|cap|glasses|wizard|crown|beanie|scarf|bow|magiccape|royalcape|bag)$/) : null;
 const privateAction = typeof cb?.data === 'string' ? cb.data.match(/^private:([0-9a-f]{32})$/) : null;
 const categoryAction = typeof cb?.data === 'string' ? cb.data.match(/^category:(create|catalog):(referral|testing|advice|learning|creative|local|other)$/) : null;
 const actionCmd = action?.[1] === 'confirm' ? 'decline_confirm' : action?.[1];
 const m = parsed ? {chat:cb.message?.chat, from:cb.from, text:`/rate ${parsed[1]} ${parsed[2]}`} : action ? {chat:cb.message?.chat, from:cb.from, text:`/${actionCmd} ${action[2]}`} : categoryAction ? {chat:cb.message?.chat,from:cb.from,text:labels[categoryAction[2]]} : privateAction ? {chat:cb.message?.chat,from:cb.from,text:`/private ${privateAction[1]}`} : wearAction ? {chat:cb.message?.chat,from:cb.from,text:`/wear ${wearAction[1]} ${wearAction[2]}`} : update?.message;
 if (m?.chat?.type !== 'private' || !Number.isSafeInteger(m?.from?.id) || !Number.isSafeInteger(m?.chat?.id) || typeof m.text !== 'string' || m.chat.id !== m.from.id) return;
 const user = m.from.id, chat = m.chat.id, text = m.text.trim();
 const parts = text.split(/\s+/), cmd = (parts[0] || '').split('@')[0];
 const say = (s, keyboard = MENU, photo) => send(chat, s, keyboard === MENU && user === adminId ? ADMIN_MENU : keyboard, photo);
 const profile = async id => { try { if (db.getStickrat) return await db.getStickrat(id); } catch {} let rank=0; try { rank=await db.getRank(id); } catch {} return {head:'none',body:'none',rank,progress:0}; };
 let startBonus = null;
 if (cmd === '/start') {
  const payload = parts.length === 2 ? parts[1] : '';
  startBonus = await db.startBonus(user, Number.isSafeInteger(update?.update_id) ? update.update_id : null, payload);
 }
 if (!await db.consumeRate(user)) return; // Не усиливаем спам ответами при превышении лимита.
 // Aggregate statistics are visible only to the configured administrator.
 if (text === '📊 Статистика' || cmd === '/stats') {
  if (!adminId || user !== adminId) return say('Статистика доступна только администратору.');
  const stats = await db.usageSummary(adminId);
  return say(`📊 Статистика бота\n\n👥 Пользователей без тебя: ${stats.users}\n⚡ Действий без тебя: ${stats.operations}\n\nДействия — входящие сообщения и нажатия кнопок в личном чате; повторная доставка не учитывается дважды. Действия считаются с включения статистики. Пользователи включают сохранённые ранее обращения к боту v2.`);
 }
 // Appeals and safety are available during a ban; only the configured numeric ID can moderate.
 if (cmd === '/appeal') {
  const reason = text.slice(firstLength(text)).trim();
  if (reason.length < 3 || reason.length > 500) return say('Формат: /appeal причина (3–500 символов).');
  const a = await db.submitAppeal(user,reason);
  if (a.not_banned) return say('Сейчас у вас нет активной блокировки.');
  if (a.auto_approved) return say('✅ Автопроверка выявила недостаточно подтверждённых жалоб на момент блокировки: доступ восстановлен.');
  if (a.duplicate) return say('Ваша апелляция уже ожидает проверки.');
  try { await send(adminId, `⚖️ Апелляция №${a.id}. Пользователь ${user}.\n${reason}\n/resolve ${a.id} approve или /resolve ${a.id} reject`, MENU); } catch {}
  return say(`⚖️ Апелляция №${a.id} сохранена для ручной проверки.`);
 }
 if (cmd === '/appeals' || cmd === '/cases' || cmd === '/resolve') {
  if (!adminId || user !== adminId) return say('Команда доступна только администратору.');
  if (cmd === '/resolve') {
   if (parts.length !== 3 || !idok(parts[1]) || !['approve','reject'].includes(parts[2])) return say('Формат: /resolve ID approve или /resolve ID reject');
   const a = await db.resolveAppeal(parts[1],parts[2] === 'approve');
   if (!a) return say('Апелляция не найдена или уже рассмотрена.');
   try { await send(a.user_id, `⚖️ Апелляция №${a.id}: ${a.status === 'approved' ? 'одобрена, блокировка снята' : 'отклонена'}.`, MENU); } catch {}
   return say('Решение сохранено.');
  }
  const rows = cmd === '/appeals' ? await db.listAppeals() : await db.listSerious();
  if (!rows.length) return say('Нет записей.');
  for (const r of rows) await say(cmd === '/appeals' ? `⚖️ №${r.id} · пользователь ${r.user_id}\n${r.reason}\n/resolve ${r.id} approve или /resolve ${r.id} reject` : `🚨 Жалоба №${r.id} · диалог ${r.conversation_id}\nОт ${r.reporter_id} на ${r.subject_id}\n${r.reason}`);
  return;
 }
 const account = await db.getBan(user);
 if (account?.ban_until && Date.parse(account.ban_until) > Date.now() && !['/start','/help','/stop'].includes(cmd) && text !== '🛡 Безопасность')
  return say(`⛔ Доступ временно ограничен до ${account.ban_until}. Апелляция: /appeal причина.`);
 if (cmd === '/start' || cmd === '/cancel' || text === '↩️ Меню') {
  await db.clearDraft(user); await db.clearCompose(user);
  let bonusText = '';
  if (startBonus?.promo) bonusText = user === adminId ? '\n🎁 Рекламный бонус активирован. Ранг владельца остаётся ∞.' : '\n🎁 Рекламный бонус: +10 к рангу!';
  else if (startBonus?.promo_already) bonusText = '\n🎁 Рекламный бонус уже получен ранее; повторно он не начисляется.';
  else if (startBonus?.invited) {
   bonusText = user === adminId ? '\n🎁 Приглашение принято. Ранг владельца остаётся ∞.' : '\n🎁 Вы пришли по приглашению: +1 к рангу!';
   try { await send(startBonus.inviter, `🎉 По вашей ссылке присоединился новый участник! ${startBonus.inviter === adminId ? 'Ваш ранг остаётся ∞.' : '+1 к вашему рангу.'}`, MENU); } catch {}
  }
  const privateToken = cmd === '/start' && parts[1]?.match(/^request_([0-9a-f]{32})$/)?.[1];
  if (privateToken) {
   const task = await db.resolvePrivate(privateToken,user);
   if (!task) return say('🔗 Приглашение недоступно: ссылка использована, заявка закрыта или это ваша заявка.');
   const ownerProfile = await profile(task.owner_id);
   return say(`🎁 Вас приглашают в реферальный обмен!\n\n📝 Условия автора\n${task.description}\n\n${ratRank(ownerProfile.rank).title} · ранг ${ratRank(ownerProfile.rank).value}\nСсылка или код автора откроются после принятия и заполнения условий обоими. Отклик нужно принять автору.`,{inline_keyboard:[[{text:'🤝 Откликнуться',callback_data:`private:${privateToken}`}]]},stickratPhoto(ownerProfile));
  }
  return say((cmd === '/start' ? '🐭 Добро пожаловать в «Выручай»!\n\n📝 Подай запрос — расскажи, что тебе нужно.\n🔎 Найди запрос — предложи помощь другому.\n💬 Общайся и договаривайся прямо здесь.' : '🐾 Готово! Возвращаемся в главное меню.') + bonusText + '\n\n' + SAFETY);
 }
 if (text === '🐭 Мой СтикРет' || cmd === '/stickrat' || cmd === '/wear') {
  if (cmd === '/wear') {
   if (parts.length !== 3 || !['head','body'].includes(parts[1])) return say('Выберите вещь кнопкой в разделе СтикРета.');
   if (!await db.wearStickrat(user,parts[1],parts[2])) return say('🔒 Вещь пока закрыта или недоступна. Откройте «🐭 Мой СтикРет», чтобы узнать условия.');
  }
  const p=await profile(user), rank=ratRank(p.rank);
  const buttons={inline_keyboard:[
   [{text:'🎩 Без головного',callback_data:'stick:head:none'},{text:'🧢 Кепка',callback_data:'stick:head:cap'}],
   [{text:'👓 Очки · ранг 5',callback_data:'stick:head:glasses'},{text:'👑 Корона · ранг 30',callback_data:'stick:head:crown'}],
   [{text:'🧶 Шапка · 1 обмен',callback_data:'stick:head:beanie'},{text:'🪄 Колпак · 3 обмена',callback_data:'stick:head:wizard'}],
   [{text:'👕 Без вещи',callback_data:'stick:body:none'},{text:'🧣 Шарф',callback_data:'stick:body:scarf'}],
   [{text:'🎀 Бабочка · ранг 5',callback_data:'stick:body:bow'},{text:'🧥 Мантия · ранг 30',callback_data:'stick:body:royalcape'}],
   [{text:'👜 Сумка · 1 обмен',callback_data:'stick:body:bag'},{text:'🔮 Плащ · 3 обмена',callback_data:'stick:body:magiccape'}]]};
  return say(`🐭 Твой СтикРет\n${rank.title} · ранг ${rank.value}\n\n🎁 Бесплатный батлпасс: ${p.progress} разных партнёров с взаимным подтверждением. Шапка и сумка — за 1, колпак и плащ — за 3. Прошлые обмены учитываются. Бот не проверяет фактическое выполнение.\n\nВыбирай отдельно головную вещь и аксессуар для тела. Кепка и шарф доступны сразу.`,buttons,stickratPhoto(p));
 }
 if (text === '🎁 Пригласить друга' || cmd === '/invite') {
  return say(`🎁 Приглашайте друзей в «Выручай»!\n\n🔗 Твоя личная ссылка\nhttps://t.me/newsmiras_bot?start=invite_${user}\n\nКогда новый участник впервые запустит бота по вашей ссылке, вы оба получите +1 к рангу. Повторные приглашения и самоприглашение не засчитываются. Для владельца ранг остаётся ∞.\n\nНе передавайте коды входа и пароли.`);
 }
 if (text === '🏅 Мой ранг') {
  const rank = await db.getRank(user), r = ratRank(rank);
  return say(`🏅 Ваш ранг: ${r.value}\n${r.title}\n\n${rank === OWNER_RANK ? '👑 Твой ранг владельца бесконечен.\n\n' : ''}✨ Как меняется ранг\n🤝 Приглашения добавляют бонусы.\n⭐ Оценки после сделки: 1★ −2 · 2★ −1 · 3★ 0 · 4★ +1 · 5★ +2.\n↩️ Первые 3 подтверждённых отказа за 24 часа — бесплатно, каждый следующий −1.\n🛡 При ранге −10 и ниже доступны партнёры с рангом не выше 0.\n\n🐀 Звания\n−10 и ниже · Крыса-одиночка\n−9…−1 · Осторожный крысёныш\n0…4 · Крысёнок\n5…14 · Сырный искатель\n15…29 · Крыс-помощник\n30…59 · Хранитель норы\n60…99 · Вожак стаи\nот 100 · Легендарный Крыс`);
 }
 if (text === '🛡 Безопасность' || cmd === '/help') return say(SAFETY + '\n\n💡 Полезные команды\n✍️ Написать: /msg ID текст\n✅ Завершить: /done ID\n🛑 Остановить без штрафа: /stop ID\n⭐ Оценить: /rate ID 1–5\n🚩 Жалоба: /reportchat ID причина\n🚨 Серьёзная жалоба: /severe ID причина\n⚖️ Апелляция: /appeal причина');
 if (text === '➕ Создать' || text === '📝 Подать запрос') { await db.clearCompose(user); await db.setDraft(user, 'choose_category', null); return say('📝 СОЗДАТЬ ОБЪЯВЛЕНИЕ\n━━━━━━━━━━━━━━\nВыбери категорию — дальше я помогу заполнить запрос по шагам.\n\n↩️ Отменить ввод можно командой /cancel.', categoryChoices('create')); }
 if (text === '🎁 Как обменяться' || cmd === '/refhelp') return say('🎁 Как обменяться рефералами\n\n1️⃣ Подай запрос: укажи реферальную ссылку или код и напиши, что нужно сделать.\n\n2️⃣ Дождись отклика и прими его. Партнёр тоже отправит свою ссылку или код и условия.\n\n3️⃣ Открой условия обмена. Если они не подходят, подтверди отказ в течение 25 секунд после первого показа — без штрафа.\n\n4️⃣ Выполните задания и оба нажмите «✅ Готово». Общаться можно прямо в диалоге 💬\n\n⚠️ Проверяй ссылки и правила сервисов. Бот не проверяет выполнение и начисление бонуса.');
 if (text === '🗂 Каталог' || text === '🔎 Найти запрос') { await db.clearCompose(user); await db.clearDraft(user); return say('🔎 КАТАЛОГ ОБЪЯВЛЕНИЙ\n━━━━━━━━━━━━━━\nВыбери категорию и найди запросы других участников. Откликнуться можно кнопкой под объявлением 🤝', categoryChoices('catalog')); }
 if (CATEGORIES[text]) {
  const draft = await db.getDraft(user), category = CATEGORIES[text];
  if (categoryAction?.[1] === 'create' && draft?.state !== 'choose_category') return say('⏳ Эта кнопка создания устарела. Нажмите «📝 Подать запрос», чтобы начать заново.');
  if (categoryAction?.[1] === 'catalog' && (draft || await db.getCompose(user))) return say('✍️ У вас есть незавершённый ввод. Завершите его или нажмите «🔎 Найти запрос», чтобы отменить ввод и открыть каталог.');
  if (draft?.state === 'choose_category' && categoryAction?.[1] !== 'catalog') { if (category === 'referral') { await db.setReferralDraft(user,'ref_link'); return say('🎁 Шаг 1 из 2: отправьте свою реферальную HTTPS-ссылку или реферальный код. Можно переслать текст с одной ссылкой. Затем укажите условия и дождитесь партнёра, который заполнит свои.\n\n🔒 Ссылка или реферальный код откроются участникам после заполнения обеих сторон. Не отправляйте пароли и одноразовые коды входа. /cancel — отмена.'); } await db.setDraft(user, 'write_description', category); return say(`✍️ ${text}\nОпишите задачу одним сообщением (10–500 символов). Не указывайте личные данные. /cancel — отмена.`); }
  const tasks = await db.listTasks(category, user);
  if (!tasks.length) return say(`${text}\nПока здесь нет подходящих открытых задач. Попробуйте создать первую!${category === 'referral' ? '\nКак работает обмен: /refhelp' : ''}`, categoryChoices('catalog'));
  if (category === 'referral') await say('🎁 Рефералы: обменивайтесь только добровольно и соблюдайте правила сервисов. Инструкция: /refhelp');
  const scores = await Promise.all(tasks.map(task => task.rating_count == null ? db.getRating(task.owner_id) : {count:Number(task.rating_count),average:Number(task.rating_average)}));
  for (let i=0;i<tasks.length;i+=5) {
   const chunk = tasks.slice(i,i+5), entries = chunk.map((task,j) => `${text} · запрос №${task.id}\n${task.description}\n\n⭐ ${ratingText(scores[i+j])}\n${ratRank(task.rank ?? 0).title} · ранг ${ratRank(task.rank ?? 0).value}`);
   await say(entries.join('\n\n──────────────\n\n') + '\n\n👇 Выберите запрос, чтобы откликнуться.', {inline_keyboard:chunk.map(task => [{text:`🤝 Откликнуться №${task.id}`,callback_data:`act:respond:${task.id}`}])});
  }
  return;
 }
 if (text === '📋 Мои просьбы') {
  const rows = await db.listOwnTasks(user); if (!rows.length) return say('📭 У вас пока нет просьб.');
  for (const task of rows) await say(`${labels[task.category] || '🤝 Другое'} · запрос №${task.id}\n${task.status === 'open' ? '🟢 Открыт для откликов' : '⚪ Закрыт'}\n\n${task.description}${task.category === 'referral' && task.status === 'open' ? `\n\nЛичная ссылка: /requestlink ${task.id}` : ''}`, task.status === 'open' ? {inline_keyboard:[[{text:'🔒 Закрыть запрос',callback_data:`act:close:${task.id}`}]]} : MENU); return;
 }
 if (text === '💬 Мои диалоги') {
  const rows = await db.listConversations(user); if (!rows.length) return say('💬 У вас пока нет диалогов.');
  for (const c of rows) await say(`💬 Диалог №${c.id} · ${c.status === 'pending' ? 'ожидает согласия автора' : c.status === 'active' ? 'активен' : 'остановлен'}\nЗадача №${c.task_id}\n/msg ${c.id} текст · /stop ${c.id}${c.status === 'active' ? ` · /referral ${c.id} ссылка · /checkref ${c.id}` : ''}`, c.status === 'active' ? chatButtons(c.id) : MENU); return;
 }
 if (cmd === '/requestlink') {
  if (parts.length !== 2 || !idok(parts[1])) return say('Формат: /requestlink ID');
  const invitation = await db.getPrivateLink(parts[1],user);
  if (!invitation) return say('Открытая реферальная заявка не найдена или принадлежит другому человеку.');
  if (invitation.used) return say('Эта ссылка уже использована. Заявка остаётся доступной в каталоге, пока не закрыта.');
  return say(`🔗 Личная ссылка на заявку №${parts[1]}:\nhttps://t.me/newsmiras_bot?start=request_${invitation.token}\nПосле принятия одного человека по ней ссылка перестанет работать.`);
 }
 if (cmd === '/private') {
  if (!/^[0-9a-f]{32}$/.test(parts[1] || '') || parts.length !== 2) return say('Ссылка недействительна.');
  const c = await db.requestPrivate(parts[1],user);
  if (!c) return say('Отклик недоступен: ссылка использована, заявка закрыта, отклик уже отправлен или не подходят ранги.');
  const helperProfile = await profile(user);
  try { await send(c.owner_id, `🔔 Отклик по личной ссылке на задачу №${c.task_id}.\n⭐ Рейтинг откликнувшегося: ${ratingText(await db.getRating(user))}\n${ratRank(helperProfile.rank).title} · ранг ${ratRank(helperProfile.rank).value}\nМожно принять или просто не отвечать — это бесплатно.`, {inline_keyboard:[[{text:'💬 Принять',callback_data:`act:accept:${c.id}`}]]}, stickratPhoto(helperProfile)); }
  catch { await db.deletePending(c.id,user); return say('Не удалось доставить отклик автору. Попробуйте позже.'); }
  return say(`✅ Отклик отправлен. Диалог №${c.id} начнётся после согласия автора.`);
 }
 if (cmd === '/respond') {
  if (parts.length !== 2 || !idok(parts[1])) return say('Формат: /respond ID');
  const task = await db.getTask(parts[1]);
  if (!task || task.status !== 'open' || task.owner_id === user) return say('Задача недоступна.');
  const myRank = await db.getRank(user), ownerRank = await db.getRank(task.owner_id);
  if ((myRank <= -10 && ownerRank > 0) || (ownerRank <= -10 && myRank > 0)) return say('Подбор недоступен из-за ограничения по рангу.');
  const c = await db.requestConversation(task.id, task.owner_id, user);
  if (!c) return say('Отклик недоступен: объявление закрыто, уже есть ваш отклик или не подходят ранги.');
  const helperProfile = await profile(user), ownerProfile = await profile(task.owner_id);
  try { await send(task.owner_id, `🔔 Отклик на задачу №${task.id}.\n⭐ Рейтинг откликнувшегося: ${ratingText(await db.getRating(user))}\n${ratRank(helperProfile.rank).title} · ранг ${ratRank(helperProfile.rank).value}\nМожно принять или просто не отвечать — это бесплатно.`, {inline_keyboard:[[{text:'💬 Принять',callback_data:`act:accept:${c.id}`}]]}, stickratPhoto(helperProfile)); }
  catch { await db.deletePending(c.id, user); return say('Не удалось доставить отклик автору. Попробуйте позже.'); }
  return say(`✅ Отклик отправлен. Диалог №${c.id} начнётся после согласия автора. Ниже СтикРет автора заявки.`,MENU,stickratPhoto(ownerProfile));
 }
 if (cmd === '/accept') {
  if (parts.length !== 2 || !idok(parts[1])) return say('Формат: /accept ID');
  const pending = await db.getConversation(parts[1]);
  if (!pending || pending.owner_id !== user || pending.status !== 'pending') return say('Отклик недоступен или вы не являетесь автором.');
  const myRank = await db.getRank(user), helperRank = await db.getRank(pending.helper_id);
  if ((myRank <= -10 && helperRank > 0) || (helperRank <= -10 && myRank > 0)) return say('Подбор недоступен из-за ограничения по рангу.');
  const c = await db.acceptConversation(parts[1], user); if (!c) return say('Отклик недоступен: объявление закрыто, отклик уже обработан или не подходят ранги.');
  const acceptedTask = await db.getTask(c.task_id);
  const isReferral = acceptedTask?.category === 'referral', seeded = isReferral && acceptedTask.referral_link;
  const ownerIntro = !isReferral ? 'Обсудите задачу с партнёром.' : seeded ? 'Ваши ссылка или реферальный код и условия уже сохранены. Ждём, пока партнёр заполнит свои.' : 'Нажмите «🎁 Условия рефералов» и отправьте ссылку или реферальный код и условия.';
  const helperIntro = !isReferral ? 'Обсудите задачу с автором.' : seeded ? 'Теперь нажмите «🎁 Условия рефералов» и отправьте свою ссылку или реферальный код и условия.' : 'Оба участника нажимают «🎁 Условия рефералов» и отправляют ссылку или реферальный код и условия.';
  await say(`💬 Диалог №${c.id} открыт. ${ownerIntro} Общение — кнопкой «✍️ Написать».\n${SAFETY}`, chatButtons(c.id));
  try { await send(c.helper_id, `💬 Автор принял отклик! Диалог №${c.id}. ${helperIntro} Общение — кнопкой «✍️ Написать».\n${SAFETY}`, chatButtons(c.id)); } catch { return say('Не удалось уведомить собеседника.'); }
  return;
 }
 if (cmd === '/refsetup') {
  if (parts.length !== 2 || !idok(parts[1])) return say('Формат: /refsetup ID');
  const c = await db.getConversation(parts[1]);
  if (!c || c.status !== 'active' || ![c.owner_id,c.helper_id].includes(user)) return say('Диалог недоступен.');
  const task = await db.getTask(c.task_id);
  if (task?.category !== 'referral') return say('Условия обмена ссылками доступны только в реферальных сделках.');
  if (c.referral_ready_at) return say('Оба участника уже указали условия. Изменение после этого недоступно.',viewButton(c.id));
  await db.clearDraft(user); await db.setReferralCompose(user,c.id,'ref_link');
  return say(`🎁 Сделка №${c.id}. Шаг 1 из 2: отправьте свою реферальную HTTPS-ссылку или реферальный код одним сообщением. Не отправляйте пароли или одноразовые коды входа. /cancel — отмена.`);
 }
 if (cmd === '/showterms') {
  if (parts.length !== 2 || !idok(parts[1])) return say('Формат: /showterms ID');
  const c = await db.getConversation(parts[1]);
  if (!c || c.status !== 'active' || ![c.owner_id,c.helper_id].includes(user)) return say('Диалог недоступен.');
  const task = await db.getTask(c.task_id);
  if (task?.category !== 'referral') return say('Это не реферальная сделка.');
  if (!c.referral_ready_at) return say('⏳ Условия пока не заполнены обоими участниками.',chatButtons(c.id));
  const offers = await db.getReferralOffers(c.id), mine = offers.find(o=>o.user_id===user), theirs = offers.find(o=>o.user_id!==user);
  if (!mine || !theirs) return say('Условия пока недоступны. Попробуйте позже.');
  await say(`📋 Сделка №${c.id}\n\n👤 Твоё задание для партнёра\n${mine.terms}\n\n🔗 Твоя ссылка, текст или реферальный код\n${mine.link}\n\n🤝 Задание партнёра для тебя\n${theirs.terms}\n\n🔗 Ссылка, текст или реферальный код партнёра\n${theirs.link}\n\n⏱ После первого показа есть 25 секунд, чтобы подтвердить отказ без штрафа. Повторный показ не продлевает время.\n\n⚠️ Ссылки и реферальные коды не проверены ботом. Не вводи пароли и коды входа.`,chatButtons(c.id));
  await db.markReferralViewed(c.id,user);
  return;
 }
 if (cmd === '/write') {
  if (parts.length !== 2 || !idok(parts[1])) return say('Формат: /write ID');
  const c = await db.getConversation(parts[1]);
  if (!c || c.status !== 'active' || ![c.owner_id,c.helper_id].includes(user)) return say('Диалог недоступен.');
  await db.clearDraft(user); await db.setCompose(user,c.id);
  return say(`✍️ Диалог №${c.id}: отправьте следующее текстовое сообщение или ссылку. Оно будет доставлено только собеседнику через бота. Не передавайте коды и пароли. /cancel — отмена.`);
 }
 if (cmd === '/referral') {
  if (parts.length !== 3 || !idok(parts[1])) return say('Формат: /referral ID https://ссылка');
  let link; try { link = new URL(parts[2]); } catch { return say('Нужна корректная HTTPS-ссылка.'); }
  if (assessLink(parts[2]).blocked) return say('⚠️ Ссылка отклонена: разрешены публичные HTTPS-адреса без логина и пароля. Безопасность остальных сайтов не гарантируется.');
  const c = await db.getConversation(parts[1]);
  if (!c || c.status !== 'active' || ![c.owner_id,c.helper_id].includes(user)) return say('Диалог недоступен.');
  const task = await db.getTask(c.task_id);
  if (task?.category !== 'referral') return say('Обмен ссылками доступен только в категории рефералов.');
  const other = c.owner_id === user ? c.helper_id : c.owner_id;
  try { await send(other, `🎁 Ссылка в диалоге №${c.id}:\n${parts[2]}\n\n⚠️ Это ссылка другого пользователя, она не проверена ботом. Не вводите пароли и коды, проверяйте домен и условия сервиса. Для подтверждения участия: /done ${c.id}.`, MENU); }
  catch { return say('Не удалось доставить ссылку.'); }
  return say('🎁 Ссылка отправлена. Бот не может проверить регистрацию или начисление бонуса.');
 }
 if (cmd === '/checkref') {
  if (parts.length !== 2 || !idok(parts[1])) return say('Формат: /checkref ID');
  const c = await db.getConversation(parts[1]);
  if (!c || ![c.owner_id,c.helper_id].includes(user)) return say('Диалог недоступен.');
  const task = await db.getTask(c.task_id);
  if (task?.category !== 'referral') return say('Это не реферальная задача.');
  const mine = c.owner_id === user ? c.owner_done : c.helper_done, theirs = c.owner_id === user ? c.helper_done : c.owner_done;
  return say(`🎁 Обмен №${c.id}\nВаше подтверждение: ${mine ? 'есть' : 'нет'}\nПодтверждение партнёра: ${theirs ? 'есть' : 'нет'}\nПодтвердить: /done ${c.id}. Это слова участников, не проверка регистрации или бонуса.`);
 }
 if (cmd === '/msg') {
  const match = text.match(/^\/msg(?:@\w+)?\s+(\d+)\s+([\s\S]+)$/), message = match?.[2]?.trim();
  if (!match || !idok(match[1]) || !message || message.length > 1000) return say('Формат: /msg ID текст (до 1000 символов).');
  const c = await db.getConversation(match[1]);
  if (!c || c.status !== 'active' || ![c.owner_id,c.helper_id].includes(user)) return say('Диалог недоступен.');
  const other = c.owner_id === user ? c.helper_id : c.owner_id;
  const inspected=inspectSharedMessage(message,m.entities);
  if (inspected.display.length>1800) return say('Скрытые адреса вместе с текстом слишком длинные. Сократите сообщение.');
  try { await send(other, `💬 Диалог №${c.id}\n${inspected.display}${inspected.warning ? `\n\n${inspected.warning}` : ''}\n\nОтвет: /msg ${c.id} текст\nОстановить: /stop ${c.id} · Жалоба: /reportchat ${c.id} причина`, chatButtons(c.id)); }
  catch { return say('Не удалось доставить сообщение.'); }
  return say('✅ Сообщение отправлено. Не раскрывайте личные данные.');
 }
 if (['/reportinfo','/stopask','/back'].includes(cmd)) {
  if (parts.length !== 2 || !idok(parts[1])) return say('Диалог недоступен.');
  const c = await db.getConversation(parts[1]);
  if (!c || ![c.owner_id,c.helper_id].includes(user) || (cmd === '/reportinfo' ? !['active','stopped'].includes(c.status) : c.status !== 'active')) return say('Диалог недоступен.');
  if (cmd === '/back') return say(`💬 Диалог №${c.id}: выберите действие.`,chatButtons(c.id));
  if (cmd === '/reportinfo') return say(`🚩 Жалоба на собеседника в диалоге №${c.id}\n\nОпишите ситуацию одним сообщением:\n/reportchat ${c.id} причина\n\n🚨 При угрозах или мошенничестве отправьте:\n/severe ${c.id} причина\nСерьёзную жалобу рассмотрит администратор. При опасности остановите диалог без штрафа командой /stop ${c.id}.`);
  return say(`🛑 Остановить диалог №${c.id}? Переписка прекратится, штрафа не будет.`,{inline_keyboard:[[{text:'🛑 Да, остановить',callback_data:`act:stopnow:${c.id}`}],[{text:'↩️ Вернуться',callback_data:`act:back:${c.id}`}]]});
 }
 if (cmd === '/stopnow') {
  if (parts.length !== 2 || !idok(parts[1])) return say('Диалог недоступен.');
  const c = await db.stopConversation(parts[1],user); if (!c) return say('Диалог недоступен или уже остановлен.');
  await say('🛑 Диалог остановлен без штрафа. Дальнейшая пересылка через него недоступна.');
  try { await send(c.owner_id === user ? c.helper_id : c.owner_id, `⛔ Диалог №${c.id} остановлен.`, MENU); } catch {} return;
 }
 if (cmd === '/decline') {
  if (parts.length !== 2 || !idok(parts[1])) return say('Формат: /decline ID');
  const c = await db.getConversation(parts[1]);
  if (!c || c.status !== 'active' || ![c.owner_id,c.helper_id].includes(user) || (c.owner_done && c.helper_done)) return say('Незавершённый диалог недоступен.');
  return say(`↩️ Отказаться от сделки №${c.id}? Для реферальной сделки отказ до просмотра условий и в первые 25 секунд после их первого показа бесплатен и не считается в дневной лимит. Время проверяется при подтверждении отказа, а повторный просмотр его не продлевает. В остальных случаях первые 3 подтверждённых отказа от активных сделок за 24 часа бесплатны; каждый следующий снижает ранг на 1. Просмотр и отклонение предложений без принятия не штрафуются. При угрозе или мошенничестве используйте /stop ${c.id}: это безопасный выход без штрафа.`, {inline_keyboard:[[{text:'↩️ Да, отказаться',callback_data:`act:confirm:${c.id}`}],[{text:'💬 Вернуться к диалогу',callback_data:`act:back:${c.id}`}]]});
 }
 if (cmd === '/decline_confirm') {
  if (parts.length !== 2 || !idok(parts[1])) return say('Формат: /decline ID');
  const c = await db.decline(parts[1],user);
  if (!c) return say('Сделка уже закрыта или недоступна; новый отказ не засчитан.');
  await say(c.grace ? '↩️ Вы отказались от сделки в период ознакомления. Ранг не изменился, отказ не включён в дневной лимит.' : `↩️ Вы отказались от сделки. Отказов за 24 часа: ${c.count}. ${user === adminId ? 'Ранг владельца остаётся ∞.' : c.penalty ? 'Ранг снижен на 1.' : 'Без снижения ранга.'}`);
  try { await send(c.owner_id === user ? c.helper_id : c.owner_id, `↩️ Собеседник отказался от сделки №${c.id}. Ваш ранг не изменился.`, MENU); } catch {} return;
 }
 if (cmd === '/stop') {
  if (parts.length !== 2 || !idok(parts[1])) return say('Формат: /stop ID');
  const c = await db.stopConversation(parts[1], user); if (!c) return say('Диалог недоступен или уже остановлен.');
  await say('⛔ Диалог остановлен без штрафа. Дальнейшая пересылка через него недоступна.');
  try { await send(c.owner_id === user ? c.helper_id : c.owner_id, `⛔ Диалог №${c.id} остановлен.`, MENU); } catch {} return;
 }
 if (cmd === '/done') {
  if (parts.length !== 2 || !idok(parts[1])) return say('Формат: /done ID');
  const c = await db.confirmDone(parts[1], user); if (!c) return say('Диалог недоступен или не активен.');
  if (c.needs_view) return say('Сначала оба участника должны указать ссылки или реферальные коды и задания, затем откройте условия кнопкой «Посмотреть условия».',chatButtons(parts[1]));
  const other = c.owner_id === user ? c.helper_id : c.owner_id;
  if (!(c.owner_done && c.helper_done)) {
   await say(c.changed ? '✅ Ваше подтверждение сохранено. Ожидаем второго участника.' : '✅ Вы уже подтвердили. Ожидаем второго участника.');
   if (c.changed) try { await send(other, `🔔 Собеседник подтвердил завершение сделки №${c.id}. Если всё готово, нажмите кнопку ниже.`, {inline_keyboard:[[{text:'✅ Завершить',callback_data:`act:done:${c.id}`}]]}); } catch {}
   return;
  }
  const stars = {inline_keyboard: [[1,2,3,4,5].map(n => ({text: `${n}⭐`, callback_data: `rate:${c.id}:${n}`}))]};
  await say(`✅ Оба участника подтвердили завершение. Оцените партнёра кнопкой ниже или командой /rate ${c.id} 1–5.`, stars);
  if (c.changed) try { await send(other, `✅ Оба подтвердили завершение. Оцените партнёра:`, stars); } catch {} return;
 }
 if (cmd === '/rate') {
  if (parts.length !== 3 || !idok(parts[1]) || !/^[1-5]$/.test(parts[2])) return say('Формат: /rate ID 1–5');
  const c = await db.getConversation(parts[1]);
  if (!c || ![c.owner_id,c.helper_id].includes(user) || !c.owner_done || !c.helper_done) return say('Оценка доступна участникам после подтверждения обоими.');
  const saved = await db.saveRating(c.id, user, c.owner_id === user ? c.helper_id : c.owner_id, +parts[2]);
  return say(saved ? '⭐ Оценка сохранена.' : 'Вы уже оценили этот диалог.');
 }
 if (cmd === '/reportchat' || cmd === '/severe') {
  const match = text.match(/^\/\w+(?:@\w+)?\s+(\d+)\s+([\s\S]+)$/), reason = match?.[2]?.trim();
  if (!match || !idok(match[1]) || reason.length < 3 || reason.length > 500) return say('Формат: /reportchat ID причина (обычная) или /severe ID причина (серьёзная).');
  const c = await db.getConversation(match[1]);
  if (!c || !['active','stopped'].includes(c.status) || ![c.owner_id,c.helper_id].includes(user)) return say('Жаловаться можно только на собеседника из состоявшегося диалога.');
  const severity = cmd === '/severe' ? 'serious' : 'light';
  const result = await db.fileCase(c.id,user,severity,reason);
  if (result.duplicate) return say('Вы уже подали жалобу на этого человека за последние 24 часа.');
  if (severity === 'serious') {
   try { await send(adminId, `🚨 Серьёзная жалоба №${result.case_id} · диалог ${c.id}\nОт ${user} на ${result.subject_id}\nПричина: ${reason}\nПроверить список: /cases`, MENU); } catch {}
  }
  if (result.new_ban) {
   try { await send(result.subject_id, `⛔ Из-за жалоб ваш доступ временно ограничен до ${result.ban_until}. Апелляция: /appeal причина.`, MENU); } catch {}
  }
  return say(severity === 'serious' ? '🚨 Жалоба сохранена для ручной проверки администратором.' : '🚩 Жалоба сохранена. Уникальные обычные жалобы за 24 часа учитываются как крестики.');
 }
 if (cmd === '/report') return say('Жалоба доступна после диалога: /reportchat ID причина или /severe ID причина.');
 if (cmd === '/close') {
  if (parts.length !== 2 || !idok(parts[1])) return say('Формат: /close ID');
  return say(await db.closeTask(parts[1], user) ? '✅ Задача закрыта.' : 'Задача не найдена или принадлежит другому человеку.');
 }
 const draft = await db.getDraft(user);
 if (!draft && !text.startsWith('/')) {
  const pending = await db.getCompose(user);
  if (pending) {
   if (!text || text.length > 1000) return say('Сообщение должно быть длиной до 1000 символов. Отмена: /cancel.');
   const c = await db.getConversation(pending.conversation_id);
   if (pending.mode === 'ref_link' || pending.mode === 'ref_terms') {
    if (!c || c.status !== 'active' || ![c.owner_id,c.helper_id].includes(user)) { await db.clearCompose(user); return say('Диалог закрыт или недоступен.'); }
    if (c.referral_ready_at) { await db.clearCompose(user); return say('Условия уже заполнены обоими.',viewButton(c.id)); }
    if (pending.mode === 'ref_link') {
     const input = referralInput(m.text,m.entities);
     if (input.error) return say(input.error + ' /cancel — отмена.');
     await db.setReferralCompose(user,c.id,'ref_terms',input.value); return say(`${input.extracted ? '🔗 Сообщение со ссылкой сохранено; скрытый адрес будет показан полностью.\n' : ''}${input.warning ? `⚠️ ${input.warning}.\n` : ''}📝 Шаг 2 из 2: опишите, что должен сделать партнёр (от 3 до 500 символов), включая все подписки и требования. /cancel — отмена.`);
    }
    if (text.length < 3 || text.length > 500) return say('Опишите условия от 3 до 500 символов. /cancel — отмена.');
    const result = await db.submitReferral(c.id,user,pending.referral_link,text);
    if (!result) return say('Не удалось сохранить условия. Проверьте, что диалог открыт, и попробуйте снова.');
    await db.clearCompose(user);
    if (result.already_ready) return say('Условия уже заполнены обоими.',viewButton(c.id));
    const other = c.owner_id === user ? c.helper_id : c.owner_id;
    if (!result.ready) {
     await say('✅ Ваша ссылка или реферальный код и условия сохранены. Ждём данные партнёра.');
     try { await send(other, `🎁 Участник заполнил свои условия для сделки №${c.id}. Теперь нажмите «Условия рефералов» и укажите свои.`,chatButtons(c.id)); } catch {} return;
    }
    await say(`🎁 Оба участника указали данные для сделки №${c.id}. Нажмите «Посмотреть условия».`,viewButton(c.id));
    try { await send(other, `🎁 Оба участника указали данные для сделки №${c.id}. Нажмите «Посмотреть условия».`,viewButton(c.id)); } catch {} return;
   }

   if (!c || c.status !== 'active' || ![c.owner_id,c.helper_id].includes(user)) { await db.clearCompose(user); return say('Диалог закрыт или недоступен.'); }
   const other = c.owner_id === user ? c.helper_id : c.owner_id;
   const inspected=inspectSharedMessage(text,m.entities);
   if (inspected.display.length>1800) return say('Скрытые адреса вместе с текстом слишком длинные. Сократите сообщение.');
   try { await send(other, `💬 Диалог №${c.id}\n${inspected.display}${inspected.warning ? `\n\n${inspected.warning}` : ''}\n\nОстановить: /stop ${c.id} · Жалоба: /reportchat ${c.id} причина`, chatButtons(c.id)); }
   catch { return say('Не удалось доставить сообщение. Попробуйте ещё раз или отмените: /cancel.'); }
   await db.clearCompose(user); return say('✅ Сообщение отправлено.', chatButtons(c.id));
  }
 }
 if (draft?.state === 'ref_link' && !text.startsWith('/')) {
  const input = referralInput(m.text,m.entities);
  if (input.error) return say(input.error + ' /cancel — отмена.');
  await db.setReferralDraft(user,'ref_terms',input.value);
  return say(`${input.extracted ? '🔗 Сообщение со ссылкой сохранено; скрытый адрес будет показан полностью.\n' : ''}${input.warning ? `⚠️ ${input.warning}.\n` : ''}📝 Шаг 2 из 2: напишите условия реферала — что должен сделать партнёр, включая все подписки и ограничения (10–500 символов). Эти условия будут видны в каталоге. /cancel — отмена.`);
 }
 if (draft?.state === 'ref_terms' && !text.startsWith('/')) {
  if (text.length < 10 || text.length > 500) return say('📝 Условия должны содержать от 10 до 500 символов. /cancel — отмена.');
  const task = await db.publishReferral(user,text);
  if (!task) return say('Объявление уже опубликовано или отменено. Проверьте «📋 Мои просьбы».');
  let invitation; try { invitation = await db.getPrivateLink(task.id,user); } catch {}
  return say(`🎉 Объявление №${task.id} опубликовано! Дождитесь отклика и примите его. После этого партнёр отправит свою ссылку или реферальный код и условия.\n\n${invitation?.token ? `🔗 Личная ссылка на заявку (один принятый участник):\nhttps://t.me/newsmiras_bot?start=request_${invitation.token}\nЗаявка также остаётся в каталоге.\n\n` : `Личную ссылку можно получить командой /requestlink ${task.id}.\n\n`}Закрыть объявление: /close ${task.id}`);
 }
 if (draft?.state === 'write_description') {
  if (text.length < 10 || text.length > 500 || text.startsWith('/')) return say('Описание должно содержать от 10 до 500 символов. /cancel — отмена.');
  const task = await db.publishTask(user, text);
  if (!task) return say('Черновик уже опубликован или отменён. Проверьте раздел «Мои просьбы».');
  return say(`🎉 Задача №${task.id} опубликована в категории ${labels[task.category]}. Закрыть: /close ${task.id}.`);
 }
 return say('Выберите действие в меню. Справка: /help.');
}
function firstLength(text) { return (text.split(/\s+/)[0] || '').length; }
function ratingText(r) { return r?.count ? `${Number(r.average).toFixed(1)} / 5 (${r.count} оценок; основано на подтверждениях участников)` : 'Пока нет оценок'; }

function stickratPhoto(p) {
 const heads=['none','cap','glasses','wizard','crown','beanie'], bodies=['none','scarf','bow','magiccape','royalcape','bag'];
 const head=heads.includes(p?.head)?p.head:'none', body=bodies.includes(p?.body)?p.body:'none';
 return `https://raw.githubusercontent.com/m98978672-boop/games/23a15aa1ee47322cbfb0c826f0f056f2a6321300/vyruchay/v2/stickrat-outfits/${head}-${body}.jpg`;
}
