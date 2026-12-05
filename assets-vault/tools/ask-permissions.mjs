#!/usr/bin/env node
/* «Автоспрашивание»: готовит запросы разрешения авторам ассетов и ведёт их учёт.

   Что делает сама машина:
     1) читает registry.json и находит ассеты, которые НЕ проходят по лицензии
        (вне белого списка, либо NC с коммерческой целью);
     2) генерирует персональное письмо (RU + EN) с точным ассетом, игрой,
        охватом использования и планом атрибуции;
     3) ведёт реестр запросов permissions/<id>.json (pending → approved/denied);
     4) по сигналу «одобрили» — переносит permission в реестр, и check.mjs
        перестаёт ругаться: легальность = слово владельца.

   Чего машина НЕ делает никогда: не отправляет письма сама. Отправка —
   руками человека (или агентом с явным «да» по каждому адресату): спам
   не является разрешением.

   Команды:
     node tools/ask-permissions.mjs --game "Неоновый отскок" [--commercial yes|no]
         → печатает список pending и пишет черновики в permissions/<id>.md
     node tools/ask-permissions.mjs --mark-sent <id> --channel gmail --to author@example.com --date 2026-12-06
         → фиксирует отправку (status: pending)
     node tools/ask-permissions.mjs --mark-approved <id> --date 2026-12-07 --scope "коммерческое использование в игре X, указание авторства" --where "письмо от 07.12 или тред #123"
         → переносит permission в реестр (entry получает поле permission)
     node tools/ask-permissions.mjs --mark-denied <id> --date 2026-12-07 --where "ответ автора"
   Коды: 0 — ok, 1 — ошибка записи/невалидно, 2 — вызов. */

import { readFileSync, writeFileSync, existsSync, mkdirSync } from 'node:fs';
import { join } from 'node:path';
import { pathToFileURL } from 'node:url';
import { ALLOWED_LICENSES, NC_LICENSES } from './check.mjs';

const vaultRoot = join(new URL('.', import.meta.url).pathname, '..');
const permissionsDir = join(vaultRoot, 'permissions');
const registryPath = join(vaultRoot, 'registry.json');
const readRegistry = () => { try { return JSON.parse(readFileSync(registryPath, 'utf8')); } catch { return []; } };
const writeRegistry = (r) => writeFileSync(registryPath, JSON.stringify(r, null, 2) + '\n');
const permissionPath = (id) => join(permissionsDir, `${id}.json`);
const draftPath = (id) => join(permissionsDir, `${id}.md`);
const iso = /^\d{4}-\d{2}-\d{2}$/;

// ассет нуждается в разрешении, если его не пускает лицензия сама по себе
export function needsPermission(e) {
  if (!e || typeof e !== 'object') return false;
  if (ALLOWED_LICENSES.includes(e.license)) return false;              // белые лицензии не требуют письма
  if (NC_LICENSES.includes(e.license) && e.useCase === 'non-commercial') return false; // условие выполнено
  if (e.permission && validPermission(e.permission)) return false;      // слово владельца уже получено
  return true;
}
export function validPermission(p) {
  return !!p && typeof p === 'object'
    && typeof p.from === 'string' && p.from.trim().length >= 2
    && typeof p.received === 'string' && iso.test(p.received)
    && typeof p.scope === 'string' && p.scope.trim().length >= 10
    && typeof p.where === 'string' && p.where.trim().length >= 4;
}

function messageFor(e, game, commercial) {
  const attribution = e.attribution && e.attribution.trim().length >= 10
    ? e.attribution.trim()
    : `«${e.title}» — ${e.author}; лицензия: ${e.license || 'не указана'}; ${e.source && e.source.url ? e.source.url : ''}`;
  const scope = commercial
    ? 'коммерческое распространение в составе игры (в том числе витрина с рекламой/сборами)'
    : 'бесплатное распространение в составе некоммерческой игры';
  return [
    `Тема: Разрешение использовать «${e.title}» в игре «${game}»`,
    '',
    `Здравствуйте, ${e.author}!`,
    '',
    `Мы делаем браузерную игру «${game}». Хотим использовать ваш ассет «${e.title}» (${e.source && e.source.url ? e.source.url : 'источник не записан'}) в ней.`,
    '',
    `Охват: ${scope}. Атрибуция, которую мы укажем: ${attribution}. Изменение файла: не вносится / вносится — отметим.`,
    '',
    'Можем ли мы использовать ассет на этих условиях? Отдельно скажите, если есть лицензионный сбор или обязательные изменения атрибуции.',
    '',
    'Спасибо и удачи в ваших проектах!',
    '',
    '---',
    '',
    `Subject: Permission to use "${e.title}" in the game "${game}"`,
    '',
    `Hello ${e.author},`,
    '',
    `We are making a browser game "${game}" and would like to use your asset "${e.title}" (${e.source && e.source.url ? e.source.url : 'source not recorded'}) in it.`,
    '',
    `Scope: ${commercial ? 'commercial distribution as part of the game (including ad/revenue storefront)' : 'free distribution as part of a non-commercial game'}. Attribution we will show: ${attribution}. File modification: none / noted if any.`,
    '',
    'May we use the asset on these terms? Please also let us know about any licensing fee or required attribution changes.',
    '',
    'Thank you!',
  ].join('\n');
}

function arg(name) { const args = process.argv.slice(2); const i = args.indexOf('--' + name); return i !== -1 && args[i + 1] && !args[i + 1].startsWith('--') ? args[i + 1] : undefined; }
const has = (name) => process.argv.includes('--' + name);

function loadLedger(id) { const p = permissionPath(id); return existsSync(p) ? JSON.parse(readFileSync(p, 'utf8')) : null; }
function saveLedger(rec) { mkdirSync(permissionsDir, { recursive: true }); writeFileSync(permissionPath(rec.id), JSON.stringify(rec, null, 2) + '\n'); }

function main() {
  const registry = readRegistry();

  if (has('mark-sent')) {
    const id = arg('mark-sent') || process.argv[process.argv.indexOf('--mark-sent') + 1];
    const channel = arg('channel'), to = arg('to'), date = arg('date');
    if (!id || !channel || !to || !date || !iso.test(date)) { console.error('нужны: --mark-sent <id> --channel <gmail|email|github|discord> --to <адрес/тред> --date YYYY-MM-DD'); process.exit(2); }
    const e = registry.find((x) => x.id === id);
    if (!e) { console.error(`нет id «${id}» в реестре`); process.exit(1); }
    const rec = loadLedger(id) || { id, asset: { title: e.title, source: e.source && e.source.url, license: e.license } };
    rec.status = 'pending'; rec.channel = channel; rec.to = to; rec.sentAt = date; rec.updatedAt = date;
    saveLedger(rec);
    console.log(`✓ отправка зафиксирована: ${id} → ${channel}:${to} (${date}). Ждём ответа.`);
    process.exit(0);
  }

  if (has('mark-approved')) {
    const id = arg('mark-approved') || process.argv[process.argv.indexOf('--mark-approved') + 1];
    const date = arg('date'), scope = arg('scope'), where = arg('where');
    if (!id || !date || !iso.test(date) || !scope || scope.trim().length < 10 || !where) { console.error('нужны: --mark-approved <id> --date YYYY-MM-DD --scope "что разрешено (≥10 символов)" --where "ссылка на письмо/тред"'); process.exit(2); }
    const e = registry.find((x) => x.id === id);
    if (!e) { console.error(`нет id «${id}» в реестре`); process.exit(1); }
    const permission = { from: e.author, received: date, scope: scope.trim(), where: where.trim() };
    e.permission = permission;
    writeRegistry(registry);
    const rec = loadLedger(id) || { id };
    Object.assign(rec, { status: 'approved', permission, updatedAt: date });
    saveLedger(rec);
    console.log(`✓ разрешение в реестре: ${id} — теперь check.mjs пропустит ассет (по слову владельца от ${date}).`);
    process.exit(0);
  }

  if (has('mark-denied')) {
    const id = arg('mark-denied') || process.argv[process.argv.indexOf('--mark-denied') + 1];
    const date = arg('date'), where = arg('where');
    if (!id || !date || !iso.test(date)) { console.error('нужны: --mark-denied <id> --date YYYY-MM-DD [--where …]'); process.exit(2); }
    const rec = loadLedger(id) || { id };
    Object.assign(rec, { status: 'denied', updatedAt: date, where: where || rec.where || '' });
    saveLedger(rec);
    console.log(`✗ отказ зафиксирован: ${id}. Ассет остаётся недоступным.`);
    process.exit(0);
  }

  // режим по умолчанию: собрать pending и написать черновики
  const game = arg('game') || 'Безымянная игра';
  const commercial = /^(yes|y|да|true|1)$/i.test(arg('commercial') || 'no');
  const pending = registry.filter(needsPermission);
  mkdirSync(permissionsDir, { recursive: true });
  if (!pending.length) { console.log('Никто не ждёт писем: все ассеты в реестре проходят по лицензии или уже с разрешением.'); process.exit(0); }
  console.log(`Ассетам без права — письма-черновики (отправка только вручную, с твоего «да»):`);
  for (const e of pending) {
    writeFileSync(draftPath(e.id), messageFor(e, game, commercial) + '\n');
    const rec = loadLedger(e.id);
    const status = rec ? rec.status : 'not-sent';
    console.log(`  · ${e.id} — ${e.license || 'без лицензии'} · черновик permissions/${e.id}.md · статус: ${status}`);
  }
  console.log('Дальше: проверь черновики → отправь (почта/GitHub/Discord) → --mark-sent → ответ → --mark-approved.');
  process.exit(0);
}

if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) main();
