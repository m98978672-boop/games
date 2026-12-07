// Local heuristics only: never fetch user URLs, follow redirects, or claim a site is safe.
const URL_RE = /https?:\/\/[^\s<>"“”«»]+/gi;
const trimEnd = s => s.replace(/[.,!?;:…)\]}]+$/u,'');
export function assessLink(value) {
 if (typeof value !== 'string' || value.length > 1000 || /[\s\u0000-\u001f\\]/u.test(value)) return {blocked:true, reason:'некорректный адрес'};
 let url; try { url = new URL(value); } catch { return {blocked:true,reason:'некорректный адрес'}; }
 const host = url.hostname.toLowerCase().replace(/\.$/,'');
 if (url.protocol !== 'https:' || url.username || url.password) return {blocked:true,reason:'нужен HTTPS-адрес без логина и пароля'};
 if (!host.includes('.') || host === 'localhost' || host.endsWith('.localhost') || host.endsWith('.local') || host.startsWith('[') || /^\d+(?:\.\d+){3}$/.test(host)) return {blocked:true,reason:'числовой или локальный адрес'};
 if (host.split('.').some(label=>label.startsWith('xn--'))) return {blocked:false,warning:'интернациональный домен: внимательно проверьте написание'};
 if (['bit.ly','tinyurl.com','t.co','is.gd','cutt.ly','goo.gl'].includes(host)) return {blocked:false,warning:'сокращённая ссылка скрывает конечный адрес'};
 return {blocked:false,warning:'сайт и переходы не проверены, безопасность не гарантируется'};
}
export function referralInput(text, entities = []) {
 if (typeof text !== 'string' || text.length > 1000) return {error:'Сообщение должно быть не длиннее 1000 символов.'};
 const values = [];
 for (const e of Array.isArray(entities) ? entities : []) {
  if (e?.type === 'text_link' && typeof e.url === 'string') values.push(e.url);
  else if (e?.type === 'url' && Number.isInteger(e.offset) && Number.isInteger(e.length) && e.offset >= 0 && e.length > 0) values.push(trimEnd(text.slice(e.offset,e.offset+e.length)));
 }
 for (const match of text.matchAll(URL_RE)) values.push(trimEnd(match[0]));
 const links = [...new Set(values)];
 if (links.length > 1) return {error:'В сообщении несколько ссылок. Отправьте одну, чтобы не ошибиться.'};
 if (!links.length) {
  if (/^[A-Za-z0-9_-]{3,80}$/.test(text.trim())) return {value:text.trim(), code:true};
  return {error:'Отправьте HTTPS-ссылку (можно вместе с текстом) или реферальный код (3–80 латинских букв, цифр, дефисов или подчёркиваний).'};
 }
 const assessment = assessLink(links[0]);
 if (assessment.blocked) return {error:`⚠️ Ссылка отклонена: ${assessment.reason}. Отправьте другую.`};
 return {value:links[0],warning:assessment.warning,extracted:text.trim() !== links[0]};
}
