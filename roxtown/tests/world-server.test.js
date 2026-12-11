'use strict';

const assert = require('node:assert/strict');
const fs = require('node:fs');
const http = require('node:http');
const net = require('node:net');
const os = require('node:os');
const path = require('node:path');
const { spawn } = require('node:child_process');
const WebSocket = require('ws');
const S = require('../shared/game.js');
const WorldStore = require('../shared/world-store.js');

const root = path.join(__dirname, '..');

async function freePort() {
  const server = net.createServer();
  await new Promise((resolve, reject) => server.once('error', reject).listen(0, '127.0.0.1', resolve));
  const { port } = server.address();
  await new Promise((resolve, reject) => server.close((error) => error ? reject(error) : resolve()));
  return port;
}

function getCity(port, timeoutMs = 12000, origin = null) {
  const started = Date.now();
  return new Promise((resolve, reject) => {
    const attempt = () => {
      const req = http.get(`http://127.0.0.1:${port}/city`, origin ? { headers: { Origin: origin } } : {}, (res) => {
        if (origin && res.headers['access-control-allow-origin'] !== '*') return reject(new Error('Cross-origin /city must allow public frontend hosts'));
        let body = '';
        res.setEncoding('utf8');
        res.on('data', (chunk) => { body += chunk; });
        res.on('end', () => {
          if (res.statusCode === 200) {
            try { return resolve(JSON.parse(body)); } catch (error) { return reject(error); }
          }
          retry();
        });
      });
      req.on('error', retry);
      req.setTimeout(1000, () => req.destroy());
      function retry() {
        if (Date.now() - started >= timeoutMs) return reject(new Error('Timed out waiting for RoxTown /city'));
        setTimeout(attempt, 100);
      }
    };
    attempt();
  });
}

function waitForMessage(socket, predicate, label) {
  return new Promise((resolve, reject) => {
    const timer = setTimeout(() => finish(new Error(`Timed out waiting for ${label}`)), 5000);
    const onMessage = (raw) => {
      let message;
      try { message = JSON.parse(raw.toString()); } catch { return; }
      if (predicate(message)) finish(null, message);
    };
    const onError = (error) => finish(error);
    const onClose = () => finish(new Error(`WebSocket closed before ${label}`));
    function finish(error, message) {
      clearTimeout(timer); socket.off('message', onMessage); socket.off('error', onError); socket.off('close', onClose);
      if (error) reject(error); else resolve(message);
    }
    socket.on('message', onMessage); socket.once('error', onError); socket.once('close', onClose);
  });
}

function startServer(port, savePath, overrides = {}, unset = []) {
  const env = { ...process.env, PORT: String(port), WORLD_SAVE_PATH: savePath, ALERTS: '0', BOTS: '0', IDLE: '0', AUTO_RESTART: '0', TRAFFIC: '0', POLICE: '0', ...overrides };
  for (const key of unset) delete env[key];
  const child = spawn(process.execPath, ['server.js'], { cwd: root, env, stdio: ['ignore', 'pipe', 'pipe'] });
  let output = '';
  child.stdout.on('data', (chunk) => { output += chunk.toString(); });
  child.stderr.on('data', (chunk) => { output += chunk.toString(); });
  return { child, get output() { return output; } };
}

async function stopServer(child) {
  if (!child || child.exitCode !== null || child.signalCode !== null) return;
  await new Promise((resolve) => {
    const timer = setTimeout(() => child.kill('SIGKILL'), 3000);
    child.once('exit', () => { clearTimeout(timer); resolve(); });
    child.kill('SIGTERM');
  });
}

(async () => {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'roxtown-server-world-'));
  const savePath = path.join(dir, 'persistent-world.json');
  const seed = 468201, identity = 'b72f3180a4c659e2d1930f7b5a6c8241';
  const wall = { id: 12, bId: 0, face: 2, u: 0.42, floor: 0, stage: 2, damage: 50 };
  const profileSpawn = S.genMap(seed, { size: 1, islands: 1 }).spawns[0];
  const prepared = S.createGame({ seed, mapSize: 1, islands: 1, bots: 0, peds: 0, traffic: 0, police: false, wallDamage: [wall],
    profiles: [{ id: identity, cash: 4321, frags: 8, deaths: 2, score: 7600, home: -1, w: S.FISTS, inv: [25, 4, 0, 0, 0, 0, 0, 0, 0], position: profileSpawn }],
    story: { run: 11, mission: 2, phase: 'free-roam', status: 'active', revision: 5 },
  });
  assert.equal(prepared.wallDamage.size, 1, 'the test fixture must contain a valid wall record');
  const purchasedCar = [...prepared.cars.values()].filter((car) => !car.home && car.t < S.CARS.length)
    .sort((a, b) => Math.hypot(a.x - profileSpawn.x, a.y - profileSpawn.y) - Math.hypot(b.x - profileSpawn.x, b.y - profileSpawn.y))[0];
  assert.ok(purchasedCar, 'the restart fixture needs a parked vehicle');
  purchasedCar.owner = `id:${identity}`; purchasedCar.stolen = true; purchasedCar.theftCount = 3;
  const purchasedPose = { id: purchasedCar.id, x: purchasedCar.x, y: purchasedCar.y };
  WorldStore.save(savePath, prepared, S.MAP_VERSION);
  let first, second, configured, socket, crossOriginSocket, configuredSocket;
  try {
    const firstPort = await freePort();
    first = startServer(firstPort, savePath, { SEED: String(seed), MAP_SIZE: 'medium', ISLANDS: '1' });
    const before = await getCity(firstPort);
    assert.equal(before.seed, seed);
    assert.equal(before.ms, 1);
    assert.equal(before.is, 1);
    await stopServer(first.child);
    const persisted = WorldStore.load(savePath, S.MAP_VERSION);
    assert.ok(persisted, 'the live server should retain a readable world save');
    assert.equal(persisted.seed, seed); assert.equal(persisted.size, 1); assert.equal(persisted.islands, 1);
    assert.deepEqual(persisted.wallDamage, [wall], 'the live server should retain wall state for migration/restart');
    assert.equal(persisted.profiles.find((profile) => profile.id === identity).cash, 4321, 'server startup must preserve saved player profiles');
    const savedCar = persisted.vehicles.find((car) => car.id === purchasedPose.id);
    assert.ok(savedCar && savedCar.owner === `id:${identity}` && savedCar.stolen, 'server startup must preserve purchased-car ownership/theft state');

    const secondPort = await freePort();
    second = startServer(secondPort, savePath, {}, ['SEED', 'MAP_SIZE', 'ISLANDS']);
    const after = await getCity(secondPort);
    assert.equal(after.seed, before.seed, 'a restarted server should recover the same seed without a SEED override');
    assert.equal(after.ms, before.ms, 'a restarted server should recover the saved map size');
    assert.equal(after.is, before.is, 'a restarted server should recover the saved island count');

    socket = new WebSocket(`ws://127.0.0.1:${secondPort}/`);
    await new Promise((resolve, reject) => { socket.once('open', resolve); socket.once('error', reject); });
    const welcome = waitForMessage(socket, (message) => message.t === 'w', 'restored world welcome');
    const snapshot = waitForMessage(socket, (message) => message.t === 's' && Array.isArray(message.wd) && message.wd.length > 0, 'restored wall snapshot');
    const profileSnapshot = waitForMessage(socket, (message) => message.t === 's' && message.me && message.me.al && message.me.cash === 4321
      && Array.isArray(message.me.lost) && message.me.lost.some((car) => car[0] === purchasedPose.id), 'restored player profile and stolen car pointer');
    socket.send(JSON.stringify({ t: 'j', n: 'Persisted', c: 0, identity, o: { ms: 0, is: 0, b: 2, k: 5 }, defaultCity: true }));
    await welcome;
    const [worldState, playerState] = await Promise.all([snapshot, profileSnapshot]);
    assert.deepEqual(worldState.wd[0], [12, 0, 2, 0.42, 0, 2, 50], 'the restarted simulation should publish its restored wall state to clients');
    assert.equal(playerState.me.story.phase, 'free-roam', 'the saved shared story state should be restored into the live city');
    assert.equal(playerState.me.story.mission, 2); assert.equal(playerState.me.story.status, 'active');
    assert.equal(playerState.me.w, S.FISTS, 'the returning profile should retain its selected fists slot');
    assert.equal(playerState.me.inv[0], 25, 'the returning profile should retain its weapon inventory');
    assert.ok(Math.hypot(playerState.me.ped[0] - profileSpawn.x, playerState.me.ped[1] - profileSpawn.y) < 20, 'the returning player should respawn near its saved position');
    const lostCar = playerState.me.lost.find((car) => car[0] === purchasedPose.id);
    assert.ok(Math.abs(lostCar[1] - purchasedPose.x) < 0.1 && Math.abs(lostCar[2] - purchasedPose.y) < 0.1, 'the live owner pointer should report the persisted vehicle position');
    const activeCity = await getCity(secondPort);
    assert.equal(activeCity.ms, before.ms, 'a one-button client should retain the server/persisted map size instead of overriding it with baked-in UI defaults');
    assert.equal(activeCity.is, before.is, 'a one-button client should preserve the server/persisted island count');
    assert.equal(activeCity.b, 0, 'the server-configured default bot count should survive automatic join');

    const frontendOrigin = 'https://m98978672-boop.github.io';
    const crossOriginCity = await getCity(secondPort, 12000, frontendOrigin);
    assert.equal(crossOriginCity.humans, 1, 'a static frontend on another origin should read the shared city lobby');
    crossOriginSocket = new WebSocket(`ws://127.0.0.1:${secondPort}/games/roxtown/`, { headers: { Origin: frontendOrigin } });
    await new Promise((resolve, reject) => { crossOriginSocket.once('open', resolve); crossOriginSocket.once('error', reject); });
    const firstSeesCrossOriginPlayer = waitForMessage(socket, (message) => message.t === 'r' && message.l.some((player) => player[1] === 'Front-end B'), 'cross-origin player on first frontend');
    const crossOriginWelcome = waitForMessage(crossOriginSocket, (message) => message.t === 'w', 'cross-origin frontend welcome');
    const crossOriginRoster = waitForMessage(crossOriginSocket, (message) => message.t === 'r' && message.l.some((player) => player[1] === 'Persisted'), 'shared roster on cross-origin frontend');
    crossOriginSocket.send(JSON.stringify({ t: 'j', n: 'Front-end B', c: 1, defaultCity: true }));
    await Promise.all([crossOriginWelcome, firstSeesCrossOriginPlayer, crossOriginRoster]);

    const configuredPort = await freePort(), configuredSave = path.join(dir, 'configured-default.json');
    configured = startServer(configuredPort, configuredSave, { MAP_SIZE: 'small', ISLANDS: '2', BOTS: '1' });
    const configuredInitial = await getCity(configuredPort);
    assert.equal(configuredInitial.ms, 0); assert.equal(configuredInitial.is, 2); assert.equal(configuredInitial.b, 1);
    configuredSocket = new WebSocket(`ws://127.0.0.1:${configuredPort}/`);
    await new Promise((resolve, reject) => { configuredSocket.once('open', resolve); configuredSocket.once('error', reject); });
    const configuredWelcome = waitForMessage(configuredSocket, (message) => message.t === 'w', 'configured-default welcome');
    configuredSocket.send(JSON.stringify({ t: 'j', n: 'Defaults', c: 0, o: { ms: 1, is: 0, b: 0, k: 3 }, defaultCity: true }));
    await configuredWelcome;
    const configuredActive = await getCity(configuredPort);
    assert.equal(configuredActive.ms, 0, 'Play should retain MAP_SIZE from the server environment');
    assert.equal(configuredActive.is, 2, 'Play should retain ISLANDS from the server environment');
    assert.equal(configuredActive.b, 1, 'Play should retain BOTS from the server environment');
    console.log('RoxTown server persistence/matchmaking test passed (walls, profiles, story, vehicle ownership/location and city defaults survive restart).');
  } catch (error) {
    error.message += `\nFirst server:\n${first && first.output || ''}\nSecond server:\n${second && second.output || ''}\nConfigured server:\n${configured && configured.output || ''}`;
    throw error;
  } finally {
    if (socket && socket.readyState === WebSocket.OPEN) socket.close();
    if (crossOriginSocket && crossOriginSocket.readyState === WebSocket.OPEN) crossOriginSocket.close();
    if (configuredSocket && configuredSocket.readyState === WebSocket.OPEN) configuredSocket.close();
    await stopServer(first && first.child);
    await stopServer(second && second.child);
    await stopServer(configured && configured.child);
    fs.rmSync(dir, { recursive: true, force: true });
  }
})().catch((error) => {
  console.error(error.stack || error);
  process.exitCode = 1;
});
