#!/usr/bin/env node
// One-shot миграция локального состояния в Supabase (PostgREST).
//
// Требования (env):
//   NEXCOIN_SUPABASE_URL — https://<project-ref>.supabase.co (или полный URL .../rest/v1)
//   NEXCOIN_SUPABASE_KEY — anon или service key проекта
//   NEXCOIN_DATA         — опц. путь к data.json (по умолчанию core/data.json)
//
// Запуск:
//   node scripts/migrate-to-supabase.js
//
// ВАЖНО: скрипт только пишет в Supabase. Локальный data.json НЕ удаляется и НЕ меняется.
// Если что-то упадёт — данные останутся только в JSON, ничего не потеряется.

const http = require('http');
const path = require('path');

// загружаем mirror ДО того, как require-ятся env-зависимые куски
const mirror = require('../core/supabase');

const DATA_FILE = process.env.NEXCOIN_DATA || path.join(__dirname, '..', 'core', 'data.json');

async function main() {
  const fs = require('fs');
  if (!fs.existsSync(DATA_FILE)) { console.error('data.json не найден:', DATA_FILE); process.exit(1); }
  const state = JSON.parse(fs.readFileSync(DATA_FILE, 'utf8'));

  const ok = await mirror.check();
  if (!ok) {
    console.error('Supabase недоступен. Проверь NEXCOIN_SUPABASE_URL / NEXCOIN_SUPABASE_KEY.');
    process.exit(1);
  }

  console.log('[migrate] Supabase OK. Пишу состояние…');
  await mirror.push(state);
  console.log('[migrate] Готово. Дописано:', Object.keys({
    servers: state.servers,
    wallets: state.wallets,
    bounties: state.bounties,
    escrows: state.escrows,
    ledger: state.ledger,
  }).join(', '));
}

main().catch(e => { console.error('[migrate] error:', e.message); process.exit(1); });
