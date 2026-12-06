// Telegram HTML: escape all content first, including untrusted messages, links and descriptions.
const escapeHtml = value => value.replace(/&/g,'&amp;').replace(/</g,'&lt;').replace(/>/g,'&gt;');
const heading = /^(?:🐭 Добро пожаловать в «Выручай»!|📝 СОЗДАТЬ ОБЪЯВЛЕНИЕ|🔎 КАТАЛОГ ОБЪЯВЛЕНИЙ|🏅 Ваш ранг:|📊 Статистика бота|🎁 Приглашайте друзей в «Выручай»!|🎁 Как обменяться рефералами|📋 Сделка №\d+|🚩 Жалоба на собеседника|(?:🎁 Рефералы|🧪 Тестирование|💡 Советы|📚 Учёба|🎨 Творчество|📍 Рядом|🤝 Другое) · запрос №\d+|🛡 Безопасность)/;
const emphasis = /^(?:🎁 Рекламный бонус: \+10 к рангу!|🎁 Вы пришли по приглашению: \+1 к рангу!)$/;
export function formatTelegramText(text) {
 return text.split('\n').map((line,index) => {
  const safe=escapeHtml(line);
  if ((index===0 && line.length<=100 && heading.test(line)) || line==='🛡 Безопасность' || emphasis.test(line)) return `<b>${safe}</b>`;
  return safe;
 }).join('\n');
}
