/* ============================================================
   Свой VPN — страница-руководство + генератор клиентского
   конфига WireGuard. Всё считается В БРАУЗЕРЕ пользователя:
   ключи никуда не отправляются, файл .conf собирается локально.

   Правило репозитория: shared/engine.js подключается ДО наших
   скриптов, shared/engine-bootstrap.js — после (см. index.html).
   ============================================================ */
'use strict';

const $ = (sel) => document.querySelector(sel);

/* ---------- Тост ---------- */
let toastTimer = null;
function toast(msg, isErr) {
  const t = $('#vpn-toast');
  if (!t) return;
  t.textContent = msg;
  t.classList.toggle('is-err', Boolean(isErr));
  t.removeAttribute('hidden');
  clearTimeout(toastTimer);
  toastTimer = setTimeout(() => t.setAttribute('hidden', ''), 3200);
}

/* ---------- Копирование ---------- */
async function copyText(text, what) {
  try {
    if (navigator.clipboard && navigator.clipboard.writeText) {
      await navigator.clipboard.writeText(text);
      toast(what + ' — скопировано');
      return;
    }
  } catch (err) { /* приватный режим/старый браузер — запасной путь */ }
  try {
    const ta = document.createElement('textarea');
    ta.value = text;
    ta.setAttribute('readonly', '');
    ta.style.position = 'fixed';
    ta.style.left = '-9999px';
    document.body.appendChild(ta);
    ta.select();
    const okCopy = document.execCommand && document.execCommand('copy');
    ta.remove();
    toast(okCopy ? what + ' — скопировано' : 'Не удалось скопировать — выдели вручную', !okCopy);
  } catch (err) {
    toast('Не удалось скопировать — выдели текст вручную', true);
  }
}

/* ---------- Генератор конфига ---------- */
function genValues() {
  const host = $('#gen-host').value.trim();
  const port = ($('#gen-port').value.trim() || '51820');
  const serverPub = $('#gen-server-pub').value.trim();
  const clientPriv = $('#gen-client-priv').value.trim();
  const clientAddr = ($('#gen-client-addr').value.trim() || '10.66.66.2/24');
  const dnsSel = $('#gen-dns').value;
  const dns = dnsSel === 'custom'
    ? ($('#gen-dns-custom').value.trim() || '1.1.1.1')
    : dnsSel;
  const allowed = ($('#gen-allowed').value.trim() || '0.0.0.0/0, ::/0');
  return { host, port, serverPub, clientPriv, clientAddr, dns, allowed };
}

function buildConf() {
  const v = genValues();
  const lines = [
    '[Interface]',
    'PrivateKey = ' + (v.clientPriv || '<приватный-ключ-клиента>'),
    'Address = ' + v.clientAddr,
    'DNS = ' + v.dns,
    '',
    '[Peer]',
    'PublicKey = ' + (v.serverPub || '<публичный-ключ-сервера>'),
    'Endpoint = ' + (v.host || '<IP-или-домен-сервера>') + ':' + v.port,
    'AllowedIPs = ' + v.allowed,
    'PersistentKeepalive = 25',
    '',
  ];
  return lines.join('\n');
}

function refreshPreview() {
  const ta = $('#gen-preview');
  if (!ta) return;
  ta.value = buildConf();
  const wrap = $('#gen-dns-custom-wrap');
  if (wrap) wrap.hidden = $('#gen-dns').value !== 'custom';
}

function validateGen() {
  const v = genValues();
  const problems = [];
  if (!v.host) problems.push('укажи IP или домен сервера');
  if (!/^\d{1,5}$/.test(v.port) || Number(v.port) < 1 || Number(v.port) > 65535) problems.push('порт должен быть числом 1–65535');
  if (!v.serverPub) problems.push('нужен публичный ключ сервера (из вывода скрипта установки)');
  if (!v.clientPriv) problems.push('нужен приватный ключ клиента (из вывода скрипта установки)');
  return problems;
}

function downloadConf() {
  const problems = validateGen();
  if (problems.length) {
    toast('Не хватает данных: ' + problems.join('; '), true);
    return;
  }
  const blob = new Blob([buildConf()], { type: 'text/plain;charset=utf-8' });
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = 'wireguard-client.conf';
  document.body.appendChild(a);
  a.click();
  setTimeout(() => { a.remove(); URL.revokeObjectURL(url); }, 400);
  toast('Конфиг скачан — импортируй его в приложение WireGuard');
}

function initGenerator() {
  ['gen-host', 'gen-port', 'gen-server-pub', 'gen-client-priv', 'gen-client-addr', 'gen-dns', 'gen-dns-custom', 'gen-allowed']
    .forEach((id) => {
      const el = document.getElementById(id);
      if (el) {
        el.addEventListener('input', refreshPreview);
        el.addEventListener('change', refreshPreview);
      }
    });
  const dl = $('#gen-download');
  if (dl) dl.addEventListener('click', downloadConf);
  const cp = $('#gen-copy');
  if (cp) cp.addEventListener('click', () => copyText(buildConf(), 'Конфиг'));
  refreshPreview();
}

/* ---------- Кнопки «копировать» у команд ---------- */
function initCopyButtons() {
  document.querySelectorAll('[data-copy-target]').forEach((btn) => {
    btn.addEventListener('click', () => {
      const target = document.getElementById(btn.getAttribute('data-copy-target'));
      if (target) copyText(target.textContent.trim(), 'Команда');
    });
  });
}

/* ---------- Старт ---------- */
function init() {
  initGenerator();
  initCopyButtons();
}

if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', init);
else init();