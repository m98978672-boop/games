// Общая логика webhook: доступ к Telegram и базе передаётся как зависимость для тестирования.
export const MENU = { keyboard: [['➕ Создать просьбу', '🔎 Найти просьбу'], ['📋 Мои просьбы', 'ℹ️ Правила']], resize_keyboard: true };
export const RULES = 'Помогайте добровольно и соблюдайте правила сервисов. Запрещены обман, фальшивые отзывы и просьбы передать пароли, коды или платёжные данные. Не отправляйте незнакомцам деньги. Реферальные ссылки допустимы только там, где это разрешено. Жалоба: /report ID причина. Для отклика нужен публичный username: он будет передан автору.';

export async function handleUpdate(update, db, send) {
  const m = update?.message;
  if (m?.chat?.type !== 'private' || !Number.isSafeInteger(m?.from?.id) || !Number.isSafeInteger(m.chat.id) || typeof m.text !== 'string') return;
  const uid = m.from.id, cid = m.chat.id, text = m.text.trim();
  const [first = '', ...rest] = text.split(/\s+/);
  const cmd = first.split('@')[0];
  const say = (message) => send(cid, message);
  if (cmd === '/start' || cmd === '/cancel') {
    await db.deleteDraft(uid);
    return say('Привет! Я «Выручай» 🤝 Здесь можно попросить о небольшой помощи или помочь другим.\n\n' + RULES);
  }
  if (cmd === '/help' || text === 'ℹ️ Правила') return say(RULES + '\nОтменить создание: /cancel. Закрыть просьбу: /close ID.');
  if (cmd === '/report') {
    const match = text.match(/^\/report(?:@\w+)?\s+(\d+)\s+([\s\S]+)$/);
    const reason = match?.[2]?.trim();
    if (!match || !validId(match[1]) || reason.length < 3 || reason.length > 500) return say('Напишите: /report ID причина (от 3 до 500 символов).');
    if (!await db.getTask(match[1], false)) return say('Просьба с таким номером не найдена.');
    await db.report(match[1], uid, reason);
    return say('Жалоба сохранена. Спасибо! Просьба пока не скрывается автоматически.');
  }
  if (cmd === '/close') {
    if (rest.length !== 1 || !validId(rest[0])) return say('Напишите /close ID, чтобы закрыть свою просьбу.');
    const closed = await db.closeTask(rest[0], uid);
    return say(closed ? 'Просьба закрыта.' : 'Открытая просьба не найдена или принадлежит другому человеку.');
  }
  if (text === '➕ Создать просьбу') {
    await db.setDraft(uid);
    return say('Опишите задачу одним сообщением (10–500 символов): что нужно сделать, сколько это займёт и как вы отблагодарите. Не публикуйте личные данные. Отмена: /cancel.');
  }
  if (text === '🔎 Найти просьбу') {
    const tasks = await db.listOpen(uid);
    if (!tasks.length) return say('Пока нет открытых просьб других пользователей. Загляните позже!');
    for (const t of tasks) await say(`Просьба №${t.id}\n${t.description}\n\nОтклик: /respond ${t.id}\nЖалоба: /report ${t.id} причина`);
    return;
  }
  if (text === '📋 Мои просьбы') {
    const tasks = await db.listMine(uid);
    // Telegram ограничивает сообщение 4096 символами.
    if (!tasks.length) return say('Вы ещё не создали просьб.');
    for (const t of tasks) await say(`№${t.id} · ${t.status === 'open' ? 'открыта' : 'закрыта'}\n${t.description}\n/close ${t.id}`);
    return;
  }
  if (cmd === '/respond') {
    if (rest.length !== 1 || !validId(rest[0])) return say('Напишите /respond ID.');
    const task = await db.getTask(rest[0], true);
    if (!task || task.owner_id === uid) return say('Просьба недоступна или принадлежит вам.');
    const username = m.from.username || '';
    if (!/^[a-zA-Z0-9_]{5,32}$/.test(username)) return say('Для отклика установите публичное имя пользователя в настройках Telegram. Оно будет передано автору.');
    const created = await db.addResponse(rest[0], uid);
    if (!created) return say('Вы уже откликнулись на эту просьбу.');
    try { await send(task.owner_id, `На просьбу №${task.id} откликнулся человек: @${username}. Напишите ему в Telegram.`); }
    catch (_) {
      await db.deleteResponse(rest[0], uid);
      return say('Не удалось доставить отклик автору. Попробуйте позже.');
    }
    return say('Отклик отправлен! Автор получил ваше имя пользователя и может вам написать.');
  }
  if (await db.hasDraft(uid)) {
    if (text.length < 10 || text.length > 500 || text.startsWith('/')) return say('Описание должно содержать от 10 до 500 символов. Отмена: /cancel.');
    const task = await db.createTask(uid, text);
    await db.deleteDraft(uid);
    return say(`Просьба №${task.id} опубликована. Её увидят другие пользователи. Закрыть: /close ${task.id}.`);
  }
  return say('Выберите действие в меню. Справка: /help.');
}
function validId(id) { return /^\d{1,15}$/.test(id) && Number(id) > 0; }
