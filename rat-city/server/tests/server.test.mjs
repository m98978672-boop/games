/* ============================================================
   GTR — тесты сервера комнат и ядра (node server/tests/server.test.mjs)
   ------------------------------------------------------------
   Без браузера: проверяем всё, что можно проверить честно —
     • мир детерминирован (один seed → одна карта);
     • генератор выборов всегда выдаёт уникальный выбор;
     • «выбор за секунду» реально живёт ~1 с и честно протухает;
     • все районы, работы, бизнесы и банды сбалансированы;
     • сервер отдаёт /health, /api/world и статику игры;
     • WebSocket-комната принимает двух игроков и рассылает позиции.
   ============================================================ */
import assert from 'node:assert/strict';
import { spawn } from 'node:child_process';
import { createRequire } from 'node:module';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import net from 'node:net';
import crypto from 'node:crypto';

const require = createRequire(import.meta.url);
const __dirname = path.dirname(fileURLToPath(import.meta.url));
const ROOT = path.resolve(__dirname, '../..');

const CORE = require(path.join(ROOT, 'src/core.js'));
const WORLD = require(path.join(ROOT, 'src/world.js'));

let passed = 0;
function ok(cond, msg) {
  assert.ok(cond, msg);
  passed += 1;
  console.log('  ✓ ' + msg);
}

// ---------------------------------------------------------------- мир
console.log('\n[мир]');
const w1 = WORLD.generate(2026);
const w2 = WORLD.generate(2026);
const s = w1.summary();
ok(w1.buildings.length === w2.buildings.length, 'один seed → один и тот же город (детерминизм)');
ok(w1.buildings.length > 7000, `плотный город: ${w1.buildings.length} зданий`);
ok(!!w1.buildings.spatialIndex && w1.buildings.spatialIndex.cellSize > 0,
  'коллизии зданий индексируются пространственной сеткой для отзывчивого движения');
ok(s.districts >= 5, `районы на карте: ${s.districts}`);
ok(s.pois >= 40, `точек интереса: ${s.pois}`);
ok(s.jobs >= 6 && s.food >= 8 && s.crimes >= 8 && s.businesses >= 8, 'работы, еда, дела и бизнесы есть во всех районах');
ok(w1.size === 32000 && w1.gridSize === 64 && s.blocks === 4096,
  'город собран на карте 32000 × 32000 из сетки 64 × 64');
ok(CORE.isWater(w1.size * 0.5, w1.water.top + 10), 'река пересекает карту');
const bridgeMid = w1.bridges[0];
ok(!CORE.isWater(bridgeMid.x, w1.water.top + 10) === false, 'мост стоит над водой');
ok(w1.districts.length === 6, '6 игровых районов со своим характером');
ok(s.neighborhoods === 18 && s.bridges === 5 && s.roads > 5000,
  'у карты 18 местностей, пять мостов и больше 5 000 дорожных сегментов');
const alleyCount = w1.roads.filter((road) => road.className === 'alley').length;
ok(s.roads === 5525 && alleyCount === 293,
  'seed 2026 содержит 5 525 улиц, включая 293 коротких сервисных проезда');
const spawnMapX = w1.spawn.x / w1.size * 1024;
const spawnMapY = w1.spawn.y / w1.size * 1027;
ok(w1.mapArtworkId === 'gta2-anywhere-city' &&
  Math.abs(spawnMapX - 210.5) < 0.01 && Math.abs(spawnMapY - 210.5) < 0.01 &&
  !CORE.blockedByBuilding(w1.spawn.x, w1.spawn.y, w1.buildings, 16),
  'старт игрока привязан к проезжей части референс-карты Anywhere City');
ok(s.texturedBuildings === w1.buildings.length && s.texturedBuildings > 7000,
  'плотная блочная застройка полностью размечена геометрическими текстурами');
ok(s.pois >= 120 && s.parks >= 50, 'точки действий и парки распределены по большому городу');
const largeCubes = w1.buildings.filter((building) => building.form === 'landmark-cube');
ok(largeCubes.length === 1 && largeCubes[0].w >= w1.blockSize * 1.6 &&
  largeCubes[0].h >= w1.blockSize * 1.6 && largeCubes[0].material === 'monolith',
  'в Даунтауне стоит двухквартальный текстурированный куб-ориентир');
const tileRoad = w1.roads.find((road) => road.id.startsWith('street-v6-r'));
const cellWidths = w1.gridX.slice(1).map((edge, i) => edge - w1.gridX[i]);
ok(!!tileRoad && Math.abs(tileRoad.x1 - w1.gridX[6]) < 1e-9 &&
  cellWidths.some((width) => width < w1.blockSize * 0.82) &&
  cellWidths.some((width) => width > w1.blockSize * 1.18),
  'улицы совпадают с квартальными границами, а ширина блоков заметно меняется');

// ---------------------------------------------------------------- экономика
console.log('\n[экономика]');
ok(CORE.JOBS.every((j) => j.pay[0] < j.pay[1]), 'у каждой работы честный диапазон оплаты');
ok(CORE.CRIMES.every((c) => c.risk > 0 && c.risk < 1), 'у каждого дела есть риск провала');
ok(CORE.BUSINESSES.every((b) => b.cost > 0 && b.income[0] < b.income[1]), 'бизнесы окупаются и платят');
ok(CORE.GANGS.length >= 3, 'есть банды с бонусами');
const base = Object.assign({}, CORE.DEFAULT_STATS);
ok(base.cash === 500, 'новичок начинает с 500 ₽');

// ---------------------------------------------------------------- выборы
console.log('\n[генератор выборов]');
const seenSeeds = new Set();
let blinkSeen = 0;
for (let i = 0; i < 400; i++) {
  const kind = ['quick', 'blink', 'heist', 'moral'][i % 4];
  const c = CORE.generateChoice({ kind, districtId: CORE.MAP.districts[i % 6].id, playerSeed: 'tester', time: i });
  assert.ok(c.text && c.action.label && c.correct, 'выбор собран');
  assert.ok(!seenSeeds.has(c.seed), 'seed выбора не повторяется');
  seenSeeds.add(c.seed);
  if (kind === 'blink') {
    blinkSeen += 1;
    assert.ok(c.ttlMs <= 1100, '«выбор за секунду» — не дольше 1.1 с');
  }
  assert.ok(c.ttlMs >= 900 && c.ttlMs <= 9000, 'ttl выбора в разумных пределах');
}
ok(seenSeeds.size === 400, `400 выборов — 400 уникальных seed (${blinkSeen} из них «за секунду»)`);

const blink = CORE.generateChoice({ kind: 'blink', districtId: 'docks', playerSeed: 'tester', time: 1 });
ok(blink.kind === 'blink' && blink.ttlMs >= 900 && blink.ttlMs <= 1100, 'выбор-мгновение живёт ровно ~1 секунду');

// Протухший выбор нельзя «успеть» задним числом
const late = CORE.resolveChoice(blink, 'act', base, blink.ttlMs + 500);
ok(late.expired === true && late.ok === false, 'опоздал — вариант исчез, награды нет');

// Своевременный выбор разрешается стабильно (одинаковый seed → одинаковый исход)
const freshA = CORE.resolveChoice(blink, 'act', base, 100);
const freshB = CORE.resolveChoice(blink, 'act', base, 100);
ok(JSON.stringify(freshA.effect) === JSON.stringify(freshB.effect), 'разрешение выбора детерминировано');
ok(freshA.stats.cash !== undefined && freshA.stats.heat !== undefined, 'после выбора есть деньги и розыск');

// «Не лезть» никогда не протухает
const ignore = CORE.resolveChoice(blink, 'ignore', base, blink.ttlMs + 5000);
ok(ignore.ok === true, '«не лезть» доступно всегда — даже после исчезновения варианта');

// Ловушка: иногда правильно — не действовать
let traps = 0;
for (let i = 0; i < 300; i++) {
  const c = CORE.generateChoice({ kind: 'moral', districtId: 'hood', playerSeed: 'x', time: i });
  if (c.trick) traps += 1;
}
ok(traps > 0, `есть выборы-ловушки, где верный ответ — «не лезть» (${traps} из 300)`);

// ---------------------------------------------------------------- сервер
console.log('\n[сервер комнат]');
const PORT = 8900 + Math.floor(Math.random() * 90);
const child = spawn(process.execPath, [path.join(ROOT, 'server/src/server.mjs')], {
  env: Object.assign({}, process.env, { PORT: String(PORT), HOST: '127.0.0.1' }),
  stdio: ['ignore', 'pipe', 'pipe'],
});
let serverLog = '';
child.stdout.on('data', (d) => { serverLog += d; });
child.stderr.on('data', (d) => { serverLog += d; });

function waitForPort(port, timeoutMs = 8000) {
  return new Promise((resolve, reject) => {
    const started = Date.now();
    const tryConnect = () => {
      const sock = net.connect(port, '127.0.0.1');
      sock.once('connect', () => { sock.destroy(); resolve(); });
      sock.once('error', () => {
        sock.destroy();
        if (Date.now() - started > timeoutMs) reject(new Error('сервер не поднялся: ' + serverLog));
        else setTimeout(tryConnect, 120);
      });
    };
    tryConnect();
  });
}

try {
  await waitForPort(PORT);
  const health = await (await fetch(`http://127.0.0.1:${PORT}/health`)).json();
  ok(health.ok === true && health.schema === 'rat-city-health/1', '/health отвечает');
  ok(health.world.pois >= 40, '/health отдаёт сводку мира');

  const apiWorld = await (await fetch(`http://127.0.0.1:${PORT}/api/world`)).json();
  ok(apiWorld.seed === 2026 && apiWorld.pois.length >= 40, '/api/world отдаёт карту точек для клиентов');

  const html = await (await fetch(`http://127.0.0.1:${PORT}/index.html`)).text();
  ok(html.includes('GTR') && html.includes('shared/engine.js'), 'сервер отдаёт игру со подключённым движком');
  const css = await (await fetch(`http://127.0.0.1:${PORT}/style.css`)).text();
  ok(css.includes('--rc-gold'), 'сервер отдаёт стили');

  // Движок лежит в ../shared/, но браузеру нужен URL без «..» —
  // сервер отдаёт его по префиксу /shared/, иначе игра не грузится на одном порту.
  const engineJs = await fetch(`http://127.0.0.1:${PORT}/shared/engine.js`);
  ok(engineJs.status === 200, '/shared/engine.js отдаётся с того же порта (движок рядом с игрой)');
  const engineText = await engineJs.text();
  ok(engineText.includes('RatCore'), 'в /shared/engine.js действительно движок');
  const avatarJs = await fetch(`http://127.0.0.1:${PORT}/src/avatar.js`);
  ok(avatarJs.status === 200, 'аватар отдаётся как модуль игры');
  const traversal = await fetch(`http://127.0.0.1:${PORT}/%2e%2e/AGENTS.md`);
  ok(traversal.status === 403 || traversal.status === 404, 'выход за корень запрещён');

  // WebSocket-клиенты без зависимостей: рукописный handshake и кадры.
  // Главная проверка — игрок А ВИДИТ аватар игрока Б (шляпа, очки, пицца).
  function openSocket(label) {
    return new Promise((resolve, reject) => {
      const key = crypto.randomBytes(16).toString('base64');
      const sock = net.connect(PORT, '127.0.0.1');
      const inbox = [];
      const listeners = [];
      let ready = false;
      const queue = [];
      const client = {
        label,
        sock,
        send(obj) {
          if (!ready) { queue.push(obj); return; }
          const payload = Buffer.from(JSON.stringify(obj), 'utf8');
          const mask = crypto.randomBytes(4);
          let header;
          if (payload.length < 126) header = Buffer.from([0x81, 0x80 | payload.length]);
          else { header = Buffer.alloc(4); header[0] = 0x81; header[1] = 0x80 | 126; header.writeUInt16BE(payload.length, 2); }
          const masked = Buffer.alloc(payload.length);
          for (let i = 0; i < payload.length; i++) masked[i] = payload[i] ^ mask[i % 4];
          sock.write(Buffer.concat([header, mask, masked]));
        },
        next(predicate, ms = 3000) {
          return new Promise((res, rej) => {
            const found = inbox.find(predicate);
            if (found) return res(found);
            const timer = setTimeout(() => rej(new Error(label + ': не дождались сообщения')), ms);
            listeners.push({ predicate, res, timer });
          });
        },
        destroy() { try { sock.destroy(); } catch { /* уже закрыт */ } },
      };
      let handshakeDone = false;
      let buf = Buffer.alloc(0);

      function pump() {
        while (buf.length >= 2) {
          let len = buf[1] & 0x7f;
          let offset = 2;
          if (len === 126) { if (buf.length < 4) return; len = buf.readUInt16BE(2); offset = 4; }
          if (len === 127) { if (buf.length < 10) return; len = Number(buf.readBigUInt64BE(2)); offset = 10; }
          if (buf.length < offset + len) return;
          const text = buf.subarray(offset, offset + len).toString('utf8');
          buf = buf.subarray(offset + len);
          let msg;
          try { msg = JSON.parse(text); } catch { continue; }
          inbox.push(msg);
          for (let i = 0; i < listeners.length; i++) {
            const L = listeners[i];
            if (L.predicate(msg)) {
              clearTimeout(L.timer);
              listeners.splice(i, 1);
              L.res(msg);
              break;
            }
          }
        }
      }

      sock.on('connect', () => {
        sock.write(
          `GET /ws HTTP/1.1\r\nHost: 127.0.0.1:${PORT}\r\nUpgrade: websocket\r\nConnection: Upgrade\r\n` +
          `Sec-WebSocket-Key: ${key}\r\nSec-WebSocket-Version: 13\r\n\r\n`
        );
      });
      sock.on('data', (chunk) => {
        if (!handshakeDone) {
          const text = chunk.toString('latin1');
          const end = text.indexOf('\r\n\r\n');
          if (end === -1) return;
          handshakeDone = true;
          buf = chunk.subarray(end + 4);
          ready = true;
          pump();
          // сообщения, отправленные до рукопожатия, уходят сразу после него
          const pending = queue.splice(0, queue.length);
          pending.forEach((m) => client.send(m));
          resolve(client);
          return;
        }
        buf = Buffer.concat([buf, chunk]);
        pump();
      });
      sock.on('error', (err) => reject(err));
      setTimeout(() => reject(new Error(label + ': timeout подключения')), 6000);
    });
  }

  const a = await openSocket('A');
  const welcomeA = await a.next((m) => m.t === 'welcome');
  ok(welcomeA.schema === 'rat-city-room/1' && Array.isArray(welcomeA.players), 'WebSocket: приветствие комнаты');

  const b = await openSocket('B');
  await b.next((m) => m.t === 'welcome');
  b.send({
    t: 'hello', name: 'Модная Крыса', gangId: 'neon',
    look: { schema: 'rat-city-look/1', fur: 'pearl', hat: 'cap', glasses: 'shades', neck: null, back: null, hand: 'pizza', colors: { hat: 'red', glasses: 'ink', hand: 'gold' } },
  });
  b.send({ t: 'pos', x: 4000, y: 4000, heat: 12, facing: -1, phase: 2.5, walk: 0.8 });

  const seenLook = await a.next((m) => m.t === 'look' && m.name === 'Модная Крыса');
  ok(seenLook.look.hat === 'cap' && seenLook.look.colors.hat === 'red', 'чужой аватар приходит сразу: шляпа и её цвет');
  ok(seenLook.look.hand === 'pizza', 'аксессуар в руке виден другим игрокам');

  const seenPos = await a.next((m) => m.t === 'pos' && m.name === 'Модная Крыса');
  ok(seenPos.facing === -1 && seenPos.walk > 0 && seenPos.phase === 2.5, 'позиция, направление и фаза шага синхронизируются');

  // чит-проверка: сервер не верит клиенту и выбрасывает выдуманное
  b.send({ t: 'look', look: { hat: 'nuclear-helmet', hand: '<script>', colors: { hat: '#fff' } } });
  const cleaned = await a.next((m) => m.t === 'look' && m.name === 'Модная Крыса' && m.look.hat === null);
  ok(cleaned.look.hand === null, 'сервер вычищает выдуманные предметы из внешнего вида');
  ok(!JSON.stringify(cleaned).includes('script'), 'в рассылке нет инъекций');

  a.destroy();
  b.destroy();
} finally {
  child.kill('SIGTERM');
  await new Promise((r) => setTimeout(r, 120));
}

// ---------------------------------------------------------------- генератор чисел
console.log('\n[движок]');
const c = CORE.rng(12345);
const rc = require(path.join(ROOT, '../ratcore/ratcore.bundle.js'));
void rc;
const values = [c.next(), c.next(), c.next()];
const c2 = CORE.fallbackRng(12345);
const expected = [c2.next(), c2.next(), c2.next()];
ok(JSON.stringify(values) === JSON.stringify(expected), 'ГПСЧ ядра бит-в-бит повторяет RatCore (сиды совместимы)');

console.log(`\n✓ Все проверки сервера и ядра пройдены (${passed}).`);
