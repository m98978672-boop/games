'use strict';

const assert = require('node:assert/strict');
const { spawn } = require('node:child_process');
const http = require('node:http');
const net = require('node:net');
const path = require('node:path');
const WebSocket = require('ws');

const root = path.join(__dirname, '..');
const timeoutError = (what) => new Error(`Timed out waiting for ${what}`);

async function freePort() {
  const server = net.createServer();
  await new Promise((resolve, reject) => server.once('error', reject).listen(0, '127.0.0.1', resolve));
  const { port } = server.address();
  await new Promise((resolve, reject) => server.close((error) => error ? reject(error) : resolve()));
  return port;
}

function getHome(port, timeoutMs = 9000) {
  const url = `http://127.0.0.1:${port}/`;
  const started = Date.now();
  return new Promise((resolve, reject) => {
    const attempt = () => {
      const req = http.get(url, (res) => {
        let body = '';
        res.setEncoding('utf8');
        res.on('data', (chunk) => { body += chunk; });
        res.on('end', () => {
          if (res.statusCode === 200) return resolve(body);
          retry();
        });
      });
      req.on('error', retry);
      req.setTimeout(700, () => req.destroy());
      function retry() {
        if (Date.now() - started >= timeoutMs) return reject(timeoutError('RoxTown HTTP server'));
        setTimeout(attempt, 100);
      }
    };
    attempt();
  });
}

function getAsset(port, pathname) {
  return new Promise((resolve, reject) => {
    http.get(`http://127.0.0.1:${port}/${pathname}`, (res) => {
      let body = '';
      res.setEncoding('utf8');
      res.on('data', (chunk) => { body += chunk; });
      res.on('end', () => res.statusCode === 200 ? resolve(body) : reject(new Error(`${pathname} returned HTTP ${res.statusCode}`)));
    }).on('error', reject);
  });
}

function nextMessage(socket, predicate, label, timeoutMs = 5000) {
  return new Promise((resolve, reject) => {
    const timer = setTimeout(() => finish(timeoutError(label)), timeoutMs);
    const onMessage = (data) => {
      let message;
      try { message = JSON.parse(data.toString()); } catch { return; }
      if (predicate(message)) finish(null, message);
    };
    const onClose = () => finish(new Error(`WebSocket closed while waiting for ${label}`));
    const onError = (error) => finish(error);
    function finish(error, message) {
      clearTimeout(timer);
      socket.off('message', onMessage);
      socket.off('close', onClose);
      socket.off('error', onError);
      if (error) reject(error); else resolve(message);
    }
    socket.on('message', onMessage);
    socket.once('close', onClose);
    socket.once('error', onError);
  });
}

function openSocket(url) {
  const socket = new WebSocket(url);
  return new Promise((resolve, reject) => {
    const timer = setTimeout(() => { socket.terminate(); reject(timeoutError('WebSocket connection')); }, 5000);
    socket.once('open', () => { clearTimeout(timer); resolve(socket); });
    socket.once('error', (error) => { clearTimeout(timer); reject(error); });
  });
}

async function stopProcess(child) {
  if (!child || child.exitCode !== null) return;
  await new Promise((resolve) => {
    const timer = setTimeout(() => child.kill('SIGKILL'), 2500);
    child.once('exit', () => { clearTimeout(timer); resolve(); });
    child.kill('SIGTERM');
  });
}

(async () => {
  const port = await freePort();
  let output = '';
  const server = spawn(process.execPath, ['server.js'], {
    cwd: root,
    env: { ...process.env, PORT: String(port), ALERTS: '0', BOTS: '0', IDLE: '0', AUTO_RESTART: '0' },
    stdio: ['ignore', 'pipe', 'pipe'],
  });
  server.stdout.on('data', (chunk) => { output += chunk.toString(); });
  server.stderr.on('data', (chunk) => { output += chunk.toString(); });
  const sockets = [];

  try {
    const html = await getHome(port);
    assert.match(html, /CC_SERVER_TRANSPORT = true;/, 'Node-served page should enable the RoxTown WebSocket transport');
    assert.match(html, /shared\/story\.js/, 'the Node-served page should load the story module');
    assert.match(await getAsset(port, 'story.js'), /S\.STORY/, 'the Node server should route the shared story module');
    assert.match(await getAsset(port, 'world-transfer.js'), /decodeWallDamage/, 'the Node server should serve the artifact handoff codec');

    const url = `ws://127.0.0.1:${port}/`;
    const first = await openSocket(url); sockets.push(first);
    const firstWorldPromise = nextMessage(first, (m) => m.t === 'w', 'first player world');
    const firstRosterPromise = nextMessage(first, (m) => m.t === 'r' && m.l.length === 1, 'single-player roster');
    first.send(JSON.stringify({ t: 'j', n: 'ArenaOne', c: 0, o: { ms: 1, is: 0, b: 0, k: 3 } }));
    const firstWorld = await firstWorldPromise;
    await firstRosterPromise;
    assert.ok(firstWorld.id > 0, 'first player should receive a server-assigned ID');

    const firstSharedRosterPromise = nextMessage(first, (m) => m.t === 'r' && m.l.length === 2, 'shared two-player roster');
    const second = await openSocket(url); sockets.push(second);
    const secondWorldPromise = nextMessage(second, (m) => m.t === 'w', 'second player world');
    const secondRosterPromise = nextMessage(second, (m) => m.t === 'r' && m.l.length === 2, 'second player roster');
    second.send(JSON.stringify({ t: 'j', n: 'Ёжик', c: 1, o: { ms: 1, is: 0, b: 0, k: 3 } }));
    const [sharedRoster, secondWorld] = await Promise.all([firstSharedRosterPromise, secondWorldPromise]);
    await secondRosterPromise;
    assert.notEqual(secondWorld.id, firstWorld.id, 'each connected player should get a unique ID');
    assert.deepEqual(sharedRoster.l.map((row) => row[1]).sort(), ['ArenaOne', 'Ёжик']);

    const snapshotPromise = nextMessage(second, (m) => m.t === 's', 'shared world snapshot');
    const pongPromise = nextMessage(first, (m) => m.t === 'po' && m.c === 12345, 'WebSocket ping response');
    first.send(JSON.stringify({ t: 'pi', c: 12345, r: 0 }));
    const [snapshot, pong] = await Promise.all([snapshotPromise, pongPromise]);
    assert.ok(Array.isArray(snapshot.P), 'server should broadcast simulation snapshots to connected players');
    assert.equal(snapshot.g.md, 'free-roam', 'the Node server should use free roam by default');
    assert.equal(snapshot.me.story.status, 'available', 'the WebSocket snapshot should carry the player story state');
    assert.equal(pong.c, 12345);

    const storySnapshotPromise = nextMessage(first, (m) => m.t === 's' && m.ev.some((event) => event[0] === 'st' && event[1] === firstWorld.id), 'story transition snapshot');
    const teammateStoryPromise = nextMessage(second, (m) => m.t === 's' && m.me && m.me.story && m.me.story.phase === 'free-roam', 'shared co-op story state');
    first.send(JSON.stringify({ t: 'a', a: 'I' }));
    const [storySnapshot, teammateStory] = await Promise.all([storySnapshotPromise, teammateStoryPromise]);
    assert.equal(storySnapshot.me.story.phase, 'free-roam', 'the WebSocket action should advance the story phase');
    assert.equal(teammateStory.me.story.phase, 'free-roam', 'the same story progression should reach the friend in the online city');

    const firstReady = nextMessage(first, (m) => m.t === 's' && m.me && m.me.al && m.me.story && m.me.story.phase === 'free-roam', 'first player spawn in free roam');
    await firstReady;
    const jobSnapshotPromise = nextMessage(first, (m) => m.t === 's' && m.me && m.me.job && m.me.job.type === 1, 'WebSocket city-job snapshot');
    const teammateJobPromise = nextMessage(second, (m) => m.t === 's' && m.ev.some((event) => event[0] === 'jw' && event[1] === firstWorld.id && event[2] === 1 && event[3] === 0), 'teammate city-job event');
    first.send(JSON.stringify({ t: 'a', a: 'job:1' }));
    const [jobSnapshot] = await Promise.all([jobSnapshotPromise, teammateJobPromise]);
    assert.equal(jobSnapshot.me.job.reward, 350, 'the authoritative WebSocket snapshot should include the courier reward');

    const cancelledJobPromise = nextMessage(first, (m) => m.t === 's' && m.me && !m.me.job && m.ev.some((event) => event[0] === 'jw' && event[1] === firstWorld.id && event[2] === 1 && event[3] === 2), 'WebSocket city-job cancellation');
    first.send(JSON.stringify({ t: 'a', a: 'job:1' }));
    await cancelledJobPromise;

    const rosterAfterLeavePromise = nextMessage(second, (m) => m.t === 'r' && m.l.length === 1 && m.l[0][0] === secondWorld.id, 'roster after WebSocket disconnect');
    first.close(1000, 'test disconnect');
    await rosterAfterLeavePromise;
    const returned = await openSocket(url); sockets.push(returned);
    const returnedWorldPromise = nextMessage(returned, (m) => m.t === 'w', 'returning player world');
    const returnedRosterPromise = nextMessage(returned, (m) => m.t === 'r' && m.l.length === 2, 'returning player roster');
    const friendReturnRosterPromise = nextMessage(second, (m) => m.t === 'r' && m.l.length === 2 && m.l.some((row) => row[1] === 'ArenaBack'), 'friend sees returning player');
    returned.send(JSON.stringify({ t: 'j', n: 'ArenaBack', c: 2, o: { ms: 1, is: 0, b: 0, k: 3 } }));
    const [returnedWorld] = await Promise.all([returnedWorldPromise, returnedRosterPromise, friendReturnRosterPromise]);
    assert.notEqual(returnedWorld.id, firstWorld.id, 'a reconnect returns as a fresh player with a new server ID');
    console.log('RoxTown multiplayer smoke test passed (shared story and city-job actions, roster, snapshots, disconnect and return).');
  } catch (error) {
    error.message += `\nServer output:\n${output}`;
    throw error;
  } finally {
    for (const socket of sockets) {
      try { if (socket.readyState === WebSocket.OPEN) socket.close(1000, 'test complete'); else socket.terminate(); } catch {}
    }
    await stopProcess(server);
  }
})().catch((error) => {
  console.error(error.stack || error);
  process.exitCode = 1;
});
