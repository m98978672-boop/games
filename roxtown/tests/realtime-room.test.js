'use strict';

const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const vm = require('node:vm');
const { webcrypto } = require('node:crypto');

const root = path.join(__dirname, '..');
const source = fs.readFileSync(path.join(root, 'public/realtime-room.js'), 'utf8');
assert.match(source, /const RECONNECT_GRACE_MS = 120_000/, 'a mobile background pause should not permanently close the room after a brief timeout');
const hub = { topics: new Map() };
const copy = (value) => JSON.parse(JSON.stringify(value));

class FakeChannel {
  constructor(client, topic, options) {
    this.client = client;
    this.topic = topic;
    this.options = options;
    this.key = options.config.presence.key;
    this.payload = null;
    this.handlers = new Map();
    this.subscribed = false;
  }
  on(type, filter, callback) {
    const key = `${type}:${filter.event}`;
    if (!this.handlers.has(key)) this.handlers.set(key, []);
    this.handlers.get(key).push(callback);
    return this;
  }
  subscribe(callback) {
    this.subscribed = true;
    this.statusCallback = callback;
    if (!hub.topics.has(this.topic)) hub.topics.set(this.topic, new Set());
    hub.topics.get(this.topic).add(this);
    callback('SUBSCRIBED');
    this.notifyTopic();
    return this;
  }
  emitStatus(status, error) {
    if (status === 'CLOSED') {
      this.subscribed = false;
      hub.topics.get(this.topic)?.delete(this);
      // The Supabase SDK removes CLOSED channels from its client registry before channel(topic)
      // is called again, allowing the new call to return a genuinely fresh channel object.
      this.client.channels = this.client.channels.filter((channel) => channel !== this);
      this.notifyTopic();
    }
    this.statusCallback?.(status, error);
  }
  presenceState() {
    const state = {};
    for (const channel of hub.topics.get(this.topic) || []) {
      if (channel.subscribed && channel.payload) state[channel.key] = [copy(channel.payload)];
    }
    return state;
  }
  async track(payload) {
    if (!this.subscribed) return 'error';
    this.payload = copy(payload);
    this.notifyTopic();
    return 'ok';
  }
  async untrack() {
    this.payload = null;
    this.notifyTopic();
    return 'ok';
  }
  async unsubscribe() {
    this.subscribed = false;
    const peers = hub.topics.get(this.topic);
    if (peers) peers.delete(this);
    this.client.channels = this.client.channels.filter((channel) => channel !== this);
    this.notifyTopic();
    return 'ok';
  }
  notifyTopic() {
    for (const channel of hub.topics.get(this.topic) || []) {
      for (const callback of channel.handlers.get('presence:sync') || []) callback();
    }
  }
}

const constructed = [];
class FakeRealtimeClient {
  constructor(endpoint, options) {
    this.endpoint = endpoint;
    this.options = options;
    this.channels = [];
    this.disconnected = false;
    constructed.push(this);
  }
  channel(topic, options) {
    const existing = this.channels.find((channel) => channel.topic === topic);
    if (existing) return existing;
    const channel = new FakeChannel(this, topic, options);
    this.channels.push(channel);
    return channel;
  }
  removeChannel(channel) { return channel.unsubscribe(); }
  disconnect() { this.disconnected = true; }
}

function makePage(origin, extra = {}) {
  const window = {
    CC_REALTIME_SDK: { RealtimeClient: FakeRealtimeClient },
    CC_SUPABASE_REALTIME_URL: 'https://shared.example.supabase.co',
    CC_SUPABASE_PUBLISHABLE_KEY: 'sb_publishable_abcdefghijklmnop123456',
    CC_SUPABASE_ROOM_TOPIC: 'roxtown-public-city-v1',
    location: { origin },
    ...extra,
  };
  const context = {
    window,
    URL,
    Date,
    Math,
    Map,
    Set,
    Promise,
    Object,
    JSON,
    Error,
    TypeError,
    Uint8Array,
    crypto: webcrypto,
    setTimeout,
    clearTimeout,
    queueMicrotask,
  };
  vm.runInNewContext(source, context, { filename: 'public/realtime-room.js' });
  return window;
}

const wait = (ms) => new Promise((resolve) => setTimeout(resolve, ms));

(async () => {
  const pageA = makePage('https://telegram.example');
  const pageB = makePage('https://mirror.example');
  assert.equal(typeof pageA.claude.use, 'function', 'static frontend should expose the existing room capability');
  assert.equal(typeof pageB.claude.use, 'function');
  const [roomA, roomB] = await Promise.all([pageA.claude.use('room'), pageB.claude.use('room')]);
  assert.equal(constructed[0].endpoint, 'https://shared.example.supabase.co/realtime/v1');
  assert.equal(constructed[0].options.params.apikey, 'sb_publishable_abcdefghijklmnop123456');
  assert.equal(constructed[0].channels[0].topic, constructed[1].channels[0].topic,
    'different frontend origins must join the same global room topic');
  assert.equal(constructed[0].channels[0].options.config.private, false,
    'the browser room must not require a privileged database credential');

  let updatesA = 0, updatesB = 0, errorsA = 0;
  const statusesA = [];
  roomA.onPeers(({ peers }) => { updatesA++; assert.ok(Array.isArray(peers)); }, () => { errorsA++; }, (status) => statusesA.push(status));
  roomB.onPeers(({ peers }) => { updatesB++; assert.ok(Array.isArray(peers)); }, () => assert.fail('page B should stay connected'));
  await wait(0);
  assert.equal(statusesA.at(-1), 'connected', 'the transport should report its initial ready state');
  const firstChannelA = constructed[0].channels[0];
  firstChannelA.emitStatus('CHANNEL_ERROR', new Error('short network pause'));
  assert.equal(statusesA.at(-1), 'reconnecting', 'a transient room disconnect should surface a nonfatal reconnect status');
  firstChannelA.emitStatus('SUBSCRIBED');
  await wait(20);
  assert.equal(statusesA.at(-1), 'connected', 'a recovered Realtime channel should clear reconnect status');
  assert.equal(errorsA, 0, 'a recovered transport must not close the game room');
  await Promise.all([
    roomA.presence({ n: 'Alice', l: { n: 'Alice', z: 1 } }),
    roomB.presence({ n: 'Bob', l: { n: 'Bob', z: 1 } }),
  ]);
  await wait(140);

  const aView = roomA.peers(), bView = roomB.peers();
  const aliceOnB = bView.find((peer) => peer.name === 'Alice');
  const bobOnA = aView.find((peer) => peer.name === 'Bob');
  assert.ok(aliceOnB && bobOnA, 'players on separate origins should see each other through the shared relay');
  assert.equal(aView.find((peer) => peer.name === 'Alice').sameTab, true);
  assert.equal(bView.find((peer) => peer.name === 'Bob').sameTab, true);
  assert.ok(updatesA > 0 && updatesB > 0, 'presence syncs should notify the existing matchmaking listener');

  await roomA.presence({ g: 1, h: { epoch: 'host-a' } });
  await wait(120);
  const hostedAlice = roomB.peers().find((peer) => peer.name === 'Alice');
  assert.equal(hostedAlice.presence.h.epoch, 'host-a', 'host snapshots should reach peers on other frontend origins');
  assert.equal(hostedAlice.presence.l.n, 'Alice', 'partial updates must preserve the player lobby presence');
  assert.ok(hostedAlice.updatedAt > 0, 'host heartbeat timestamps should support stale-host election');

  firstChannelA.emitStatus('CLOSED', new Error('server closed the channel'));
  assert.equal(statusesA.at(-1), 'reconnecting', 'a server-closed channel should enter recovery instead of showing a blocking disconnect');
  await wait(1150);
  assert.equal(constructed[0].channels.length, 1, 'the SDK client should retain only the active replacement channel');
  assert.notEqual(constructed[0].channels[0], firstChannelA, 'the replacement should be a fresh channel, not the SDK cached CLOSED one');
  assert.equal(statusesA.at(-1), 'connected', 'the replacement channel should restore the same room session');
  await wait(140);
  assert.ok(roomB.peers().some((peer) => peer.name === 'Alice'), 'a replacement channel should republish the existing player presence');
  assert.equal(errorsA, 0, 'a channel replacement should not require a page reload');

  await roomA.leave();
  await wait(10);
  assert.equal(roomB.peers().some((peer) => peer.name === 'Alice'), false,
    'leaving a room should remove the peer from the shared roster');
  await roomB.leave();

  const nodePage = makePage('https://node.example', { CC_SERVER_TRANSPORT: true });
  assert.equal(nodePage.claude, undefined, 'the Node server remains its own authoritative transport');
  const wssPage = makePage('https://pages.example', { CC_GAME_SERVER_URL: 'wss://game.example/' });
  assert.equal(wssPage.claude, undefined, 'an explicitly configured Node authority must bypass the browser relay');

  console.log('RoxTown shared Realtime room tests passed (cross-origin roster, reconnect recovery, host snapshots, leave and Node precedence).');
})().catch((error) => {
  console.error(error.stack || error);
  process.exitCode = 1;
});
