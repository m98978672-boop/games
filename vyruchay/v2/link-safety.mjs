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
 const message=text.trim();
 // A Telegram text_link can hide the destination behind arbitrary visible text.
 // Retain the original text while exposing the actual destination as plain text.
 const value=message.includes(links[0]) ? message : `${message}\n${links[0]}`;
 if (value.length>1000) return {error:'Текст вместе с адресом длиннее 1000 символов. Сократите сообщение.'};
 return {value,warning:assessment.warning,extracted:message !== links[0]};
}

// Surface Telegram hidden links in plain text and warn without fetching destinations.
// This deliberately does not claim to recognize every possible URL or malicious site.
export function inspectSharedMessage(text, entities = []) {
 const oversizedHidden = Array.isArray(entities) && entities.some(e => e?.type === 'text_link' && typeof e.url === 'string' && e.url.length > 1000);
 const hidden = [...new Set((Array.isArray(entities) ? entities : [])
  .filter(e => e?.type === 'text_link' && typeof e.url === 'string' && e.url.length <= 1000)
  .map(e => e.url))];
 const urls = [...new Set([...text.matchAll(URL_RE)].map(m => trimEnd(m[0])).concat(hidden))];
 const extras=hidden.filter(url=>!text.includes(url));
 const display=text+(extras.length ? '\n\n🔗 Адреса скрытых ссылок:\n'+extras.join('\n') : '')+(oversizedHidden ? '\n⚠️ Скрытая ссылка слишком длинная, адрес не показан.' : '');
 const hasLink=oversizedHidden || urls.length>0 || /\bwww\./i.test(text) || (Array.isArray(entities) && entities.some(e=>e?.type==='url'));
 if (!hasLink) return {display,warning:''};
 const findings=urls.map(assessLink);
 if(oversizedHidden || findings.some(x=>x.blocked)) return {display,warning:'⚠️ Обнаружен подозрительный или неподдерживаемый адрес. Не переходите по нему; бот не проверяет сайты на вредоносность.'};
 if(findings.some(x=>x.warning?.includes('сокращённая'))) return {display,warning:'⚠️ Сокращённая ссылка скрывает конечный адрес. Сайты и переходы не проверены.'};
 if(findings.some(x=>x.warning?.includes('интернациональный'))) return {display,warning:'⚠️ Интернациональный домен может выглядеть обманчиво. Сайты и переходы не проверены.'};
 return {display,warning:'⚠️ Ссылка не проверена ботом. Не вводите коды и пароли, проверяйте адрес.'};
}
