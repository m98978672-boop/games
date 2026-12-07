/* ============================================================
   Проверки кооп-транспорта GTR (src/coop.js)
   ------------------------------------------------------------
   Сеть эмулируется: подменяем WebSocket на фейк, который пишет все
   исходящие кадры и умеет «отвечать» как Supabase Realtime.
   Проверяем главное:
     • кадры соответствуют Phoenix-протоколу Supabase (topic realtime:*,
       вложенный broadcast {type,event,payload}, join_ref);
     • крыса видна другим: hello → hello → обоюдные записи в players;
     • чужие сообщения обновляют позицию, своё эхо игнорируется;
     • bye убирает крысу, pushPos не забивает канал холостыми кадрами;
     • офлайн-город не ломается: без WebSocket просто нет сети.
   Никаких обращений к интернету.
   ============================================================ */
import { readFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { dirname, join } from 'node:path';
import vm from 'node:vm';

const here = dirname(fileURLToPath(import.meta.url));
const src = readFileSync(join(here, '..', 'src', 'coop.js'), 'utf8');

let pass = 0;
let fail = 0;
function ok(cond, name) {
  if (cond) { pass += 1; console.log('  ✓ ' + name); }
  else { fail += 1; console.log('  ✗ ' + name); }
}

/* ------------------------------------------------------------ фейковый WebSocket */
function makeFakeWs() {
  const sockets = [];
  class FakeWebSocket {
    constructor(url) {
      this.url = url;
      this.readyState = 0;
      this.sent = [];
      this.onopen = null;
      this.onmessage = null;
      this.onclose = null;
      this.onerror = null;
      sockets.push(this);
    }
    /* «Сервер принял соединение» */
    open() {
      this.readyState = 1;
      if (this.onopen) this.onopen();
    }
    /* «Сервер ответил статусом ok на phx_join» */
    replyOk(topic) {
      this.deliver({ topic: topic, event: 'phx_reply', payload: { status: 'ok', response: {} }, ref: '1', join_ref: '1' });
    }
    deliver(frame) {
      if (this.onmessage) this.onmessage({ data: JSON.stringify(frame) });
    }
    /* «Другой клиент что-то передал в канал» */
    peer(payload) {
      this.deliver({ topic: 'realtime:gtr-city-v1', event: 'broadcast', payload: { type: 'broadcast', event: payload.t, payload } });
    }
    send(data) { this.sent.push(JSON.parse(data)); }
    close() { this.readyState = 3; if (this.onclose) this.onclose({ code: 1000 }); }
  }
  return { sockets, WebSocket: FakeWebSocket };
}

/* Загружаем coop.js в отдельный контекст: свой WebSocket на каждый тест. */
function loadCoop(ws) {
  const sandbox = {
    WebSocket: ws ? ws.WebSocket : undefined,
    console,
    setTimeout,
    clearTimeout,
    setInterval,
    clearInterval,
    Date,
    Math,
    JSON,
    Object,
  };
  sandbox.window = sandbox;
  sandbox.globalThis = sandbox;
  vm.createContext(sandbox);
  vm.runInContext(src, sandbox, { filename: 'coop.js' });
  return sandbox.RatCityCoop;
}

console.log('\n[кадры Supabase Realtime]');
{
  const ws = makeFakeWs();
  const Coop = loadCoop(ws);
  ok(typeof Coop.create === 'function', 'модуль отдаёт create');
  ok(Coop.TOPIC === 'realtime:gtr-city-v1', 'тема с обязательным префиксом realtime:');
  ok(/^wss:\/\/.+realtime\/v1\/websocket\?apikey=.+vsn=1\.0\.0$/.test(Coop.wsUrl()), 'адрес сокета: wss + apikey + vsn');

  const net = Coop.create({ name: 'Тестовая Крыса', gangId: 'tail' });
  const closed = [];
  net.on('left', (m) => closed.push(m.id));

  net.connect();
  const sock = ws.sockets[0];
  ok(sock && sock.url === Coop.wsUrl(), 'сокет открыт на правильный адрес');

  sock.open();
  const join = sock.sent.find((f) => f.event === 'phx_join');
  ok(Boolean(join), 'после открытия уходит phx_join');
  ok(join.topic === 'realtime:gtr-city-v1', 'join в тему realtime:gtr-city-v1');
  ok(join.payload && join.payload.config && join.payload.config.broadcast &&
    join.payload.config.broadcast.self === false, 'broadcast.self=false — своё эхо не приходит');
  ok(typeof join.payload.access_token === 'string' && join.payload.access_token.length > 40, 'join несёт access_token');
  ok(join.join_ref && join.join_ref === join.ref, 'join_ref совпадает с ref (требование Phoenix)');

  sock.replyOk('realtime:gtr-city-v1');
  ok(net.state.online === true, 'после reply ok канал считается онлайн');

  // hello уходит не сразу, а через ~350 мс; ждём.
  await new Promise((r) => setTimeout(r, 420));
  const hellos = sock.sent.filter((f) => f.event === 'broadcast');
  ok(hellos.length >= 1, 'после входа отправляется hello');
  const hello = hellos[0];
  ok(hello.payload && hello.payload.type === 'broadcast', 'broadcast-кадр вложенный: type=broadcast');
  ok(hello.payload.event === 'hello', 'внутреннее имя события = hello');
  ok(hello.payload.payload && hello.payload.payload.t === 'hello', 'внутри — сообщение игры t=hello');
  ok(hello.payload.payload.name === 'Тестовая Крыса', 'в hello уходит имя крысы');
  ok(hello.join_ref === join.join_ref, 'у broadcast тот же join_ref, что у join');

  /* Сосед по городу здоровается — должен появиться в players. */
  sock.peer({ t: 'hello', id: 'peer-1', name: 'Крыс-Сосед', gangId: 'dock' });
  ok(net.state.players['peer-1'], 'чужая крыса добавлена в players');
  ok(net.state.players['peer-1'].name === 'Крыс-Сосед', 'имя соседа прочитано');

  /* Сосед двигается. */
  sock.peer({ t: 'pos', id: 'peer-1', x: 120, y: 340, facing: -1 });
  ok(net.state.players['peer-1'].x === 120, 'позиция соседа обновилась');

  /* Своё эхо игнорируется: id свой. */
  const me = net.state.selfId;
  sock.peer({ t: 'pos', id: me, x: 1, y: 2 });
  ok(net.state.players[me] === undefined, 'своё эхо не попадает в players');

  /* Внешний вид тоже доезжает. */
  sock.peer({ t: 'look', id: 'peer-1', look: { hat: 'cap', scarf: 'blue' } });
  ok(net.state.players['peer-1'].look && net.state.players['peer-1'].look.hat === 'cap', 'чужой look применяется');

  /* Уход. */
  sock.peer({ t: 'bye', id: 'peer-1' });
  ok(net.state.players['peer-1'] === undefined, 'bye убирает крысу');
  ok(closed.includes('peer-1'), 'событие left доставлено игре');
}

console.log('\n[позиция: без спама канала]');
{
  const ws = makeFakeWs();
  const Coop = loadCoop(ws);
  const net = Coop.create({ name: 'A' });
  net.connect();
  const sock = ws.sockets[0];
  sock.open();
  sock.replyOk('realtime:gtr-city-v1');
  await new Promise((r) => setTimeout(r, 380));
  const before = sock.sent.filter((f) => f.event === 'broadcast').length;

  /* 20 вызовов подряд в один миг: уйдёт максимум один кадр. */
  let sent = 0;
  for (let i = 0; i < 20; i += 1) {
    if (net.pushPos(100 + i, 200)) sent += 1;
  }
  ok(sent <= 1, 'толпа вызовов pushPos даёт максимум один кадр (получено ' + sent + ')');
  const after = sock.sent.filter((f) => f.event === 'broadcast').length;
  ok(after - before <= 1, 'канал не забивается холостыми кадрами');
  const pos = sock.sent.filter((f) => f.event === 'broadcast' && f.payload.payload.t === 'pos');
  ok(pos.length === 1 && typeof pos[0].payload.payload.x === 'number', 'позиция ушла одним кадром t=pos');
}

console.log('\n[офлайн-город]');
{
  const Coop = loadCoop(null); // WebSocket отсутствует
  const net = Coop.create({ name: 'Без сети' });
  ok(net.hasWs() === false, 'hasWs честно сообщает об отсутствии WebSocket');
  net.connect();
  ok(net.state.online === false, 'без WebSocket сеть не включается');
  ok(net.pushPos(1, 2) === false, 'pushPos не бросает и возвращает false');
  ok(net.tickRetry() === undefined, 'tickRetry безопасен без сокета');
  net.close();
  ok(true, 'close без подключения не падает');
}

console.log('\n[обрыв и переподключение]');
{
  const ws = makeFakeWs();
  const Coop = loadCoop(ws);
  const net = Coop.create({ name: 'A' });
  const statuses = [];
  net.on('status', (s) => statuses.push(s.online));
  net.connect();
  const sock = ws.sockets[0];
  sock.open();
  sock.replyOk('realtime:gtr-city-v1');
  ok(net.state.online === true, 'онлайн до обрыва');
  sock.close();
  ok(net.state.online === false, 'онлайн снят после обрыва');
  ok(net.state.attempts === 1, 'счётчик попыток увеличился');
  ok(net.state.nextRetryAt > Date.now(), 'запланирован повторный вход');
  ok(statuses.includes(true) && statuses.includes(false), 'игра получает оба состояния');
}

console.log('');
if (fail) {
  console.log('✗ Кооп-проверки провалены (' + fail + ' из ' + (pass + fail) + ')');
  process.exit(1);
} else {
  console.log('✓ Кооп-транспорт проверен (' + pass + ')');
  // Сокеты в тестах живут вне игры: гасим, чтобы Node не ждал таймеры.
  process.exit(0);
}
