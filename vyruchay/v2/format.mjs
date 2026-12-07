// Telegram HTML: escape all content first, including untrusted messages, links and descriptions.
const escapeHtml = value => value.replace(/&/g,'&amp;').replace(/</g,'&lt;').replace(/>/g,'&gt;');
const heading = /^(?:🐭 Добро пожаловать в «Выручай»!|📝 СОЗДАТЬ ОБЪЯВЛЕНИЕ|🔎 КАТАЛОГ ОБЪЯВЛЕНИЙ|🏅 Ваш ранг:|📊 Статистика бота|🎁 Приглашайте друзей в «Выручай»!|🎁 Как обменяться рефералами|📋 Сделка №\d+|🚩 Жалоба на собеседника|(?:🎁 Рефералы|🧪 Тестирование|💡 Советы|📚 Учёба|🎨 Творчество|📍 Рядом|🤝 Другое) · запрос №\d+|🛡 Безопасность)/;
const sectionHeads = new Set(['✨ Как меняется ранг', '🐀 Звания', '💡 Полезные команды', '👤 Твоё задание для партнёра', '🤝 Задание партнёра для тебя', '🔗 Твоя ссылка или реферальный код', '🔗 Ссылка или реферальный код партнёра', '🔗 Твоя ссылка, текст или реферальный код', '🔗 Ссылка, текст или реферальный код партнёра', '🔗 Твоя личная ссылка']);
const contextual = /^(?:📋 Сделка №\d+|🏅 Ваш ранг:|🛡 Безопасность|🎁 Приглашайте друзей в «Выручай»!)/;
const emphasis = /^(?:🎁 Рекламный бонус: \+10 к рангу!|🎁 Вы пришли по приглашению: \+1 к рангу!)$/;
export function formatTelegramText(text) {
 const sections = contextual.test(text);
 return text.split('\n').map((line,index) => {
  const safe=escapeHtml(line);
  if ((index===0 && line.length<=100 && heading.test(line)) || line==='🛡 Безопасность' || emphasis.test(line) || (sections && sectionHeads.has(line))) return `<b>${safe}</b>`;
  return safe;
 }).join('\n');
}
