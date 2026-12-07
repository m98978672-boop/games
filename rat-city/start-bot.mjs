#!/usr/bin/env node
/* ============================================================
   GTR — запуск бота одной командой (rat-city/start-bot.mjs)
   ------------------------------------------------------------
   Что делает:
     1) принимает токен аргументом (--token 123:AA...) или из .env;
     2) проверяет его через getMe;
     3) кладёт Mini App-кнопку «Играть в GTR» на ссылку игры;
     4) поднимает сервер комнат (если порт свободен) и сам бот.

   Запуск:
       node rat-city/start-bot.mjs --token 123456:AA...
       BOT_TOKEN=123456:AA... node rat-city/start-bot.mjs
       node rat-city/start-bot.mjs --dry-run     # проверка без сети

   Токен НЕ пишется в git: он живёт только в переменной окружения
   или в rat-city/.env (этот файл в .gitignore).
   ============================================================ */
import { spawn } from 'node:child_process';
import { createServer } from 'node:net';
import { existsSync, readFileSync } from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { loadConfig } from './bot/src/config.mjs';
import { createApi } from './bot/src/api.mjs';

const ROOT = path.dirname(fileURLToPath(import.meta.url));
const args = process.argv.slice(2);

function argValue(name) {
  const i = args.indexOf(name);
  return i >= 0 && args[i + 1] ? args[i + 1] : '';
}

const dryRun = args.includes('--dry-run');
const tokenArg = argValue('--token') || argValue('--bot-token');
const config = loadConfig(tokenArg ? { ...process.env, BOT_TOKEN: tokenArg } : process.env);

function log(icon, text) {
  console.log(`${icon} ${text}`);
}

/** Свободен ли порт — чтобы не поднимать второй сервер комнат. */
function portFree(port) {
  return new Promise((resolve) => {
    const probe = createServer();
    probe.once('error', () => resolve(false));
    probe.once('listening', () => probe.close(() => resolve(true)));
    probe.listen(port, '0.0.0.0');
  });
}

function spawnChild(name, argv, env) {
  const child = spawn(process.execPath, argv, {
    cwd: ROOT,
    env: { ...process.env, ...env },
    stdio: ['ignore', 'pipe', 'pipe'],
  });
  const prefix = `[${name}] `;
  const pipe = (stream) => stream.on('data', (chunk) => {
    String(chunk).split('\n').filter(Boolean).forEach((line) => console.log(prefix + line));
  });
  pipe(child.stdout);
  pipe(child.stderr);
  child.on('exit', (code) => log('ℹ', `${name} завершился (код ${code})`));
  return child;
}

async function main() {
  const token = config.token;
  if (!/^\d+:[A-Za-z0-9_-]{20,}$/.test(token)) {
    console.error('✗ Нет токена.');
    console.error('  Передай его аргументом:  node rat-city/start-bot.mjs --token 123456:AA...');
    console.error('  или положи строку BOT_TOKEN=123456:AA... в файл rat-city/.env');
    console.error('  Токен берётся у @BotFather командой /newbot — он не попадает в git.');
    process.exitCode = 2;
    return;
  }

  log('🔑', `Токен найден (${token.slice(0, 6)}…${token.slice(-4)}), длина ${token.length}`);
  log('🎮', `Ссылка на игру: ${config.gameUrl}${config.gameUrlFromDefault ? ' (по умолчанию)' : ''}`);

  if (dryRun) {
    log('✓', 'Dry-run: токен по формату верный, сеть не трогаем. Бот не запущен.');
    return;
  }

  const api = createApi(token);
  const me = await api.getMe();
  if (!me.ok) {
    console.error(`✗ Telegram не принял токен: ${me.message}`);
    console.error('  Проверь, что токен скопирован целиком и не отозван в @BotFather.');
    process.exitCode = 1;
    return;
  }
  log('✅', `Бот @${me.result.username} на связи (${me.result.first_name})`);

  if (!existsSync(path.join(ROOT, '.env'))) {
    log('ℹ', 'rat-city/.env нет — токен живёт только в этой сессии процесса, в git не попадёт.');
  }

  // Сервер комнат нужен для онлайна; если порт занят, считаем, что он уже поднят.
  const port = Number(process.env.PORT || 8787);
  const free = await portFree(port);
  let room = null;
  if (free) {
    room = spawnChild('комната', [path.join(ROOT, 'server/src/server.mjs')], { PORT: String(port) });
    await new Promise((r) => setTimeout(r, 700));
    log('🌐', `Сервер комнат: http://localhost:${port}/ (игра и WebSocket)`);
  } else {
    log('ℹ', `Порт ${port} уже занят — использую работающий сервер комнат.`);
  }

  const bot = spawnChild('бот', [path.join(ROOT, 'bot/src/bot.mjs')], {
    BOT_TOKEN: token,
    GAME_URL: config.gameUrl,
  });

  const stop = () => {
    log('…', 'Останавливаю бота и комнату');
    bot.kill('SIGINT');
    if (room) room.kill('SIGINT');
    setTimeout(() => process.exit(0), 400);
  };
  process.on('SIGINT', stop);
  process.on('SIGTERM', stop);
}

main().catch((err) => {
  console.error('✗ Ошибка запуска:', err && err.message ? err.message : err);
  process.exitCode = 1;
});
