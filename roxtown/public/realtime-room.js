// Shared cross-origin room for static RoxTown frontends. The elected browser runs the simulation;
// Supabase Realtime only relays presence/snapshots. A Node WSS server always takes precedence.
(() => {
  'use strict';
  if (window.CC_SERVER_TRANSPORT || String(window.CC_GAME_SERVER_URL || '').trim()) return;

  const SDK = window.CC_REALTIME_SDK;
  const projectUrl = String(window.CC_SUPABASE_REALTIME_URL || '').trim();
  const publishableKey = String(window.CC_SUPABASE_PUBLISHABLE_KEY || '').trim();
  const topic = String(window.CC_SUPABASE_ROOM_TOPIC || 'roxtown-public-city-v1').trim();
  if (!SDK || typeof SDK.RealtimeClient !== 'function' || !projectUrl || !publishableKey || !topic) return;

  const newPeerId = () => {
    try {
      const bytes = new Uint8Array(12);
      crypto.getRandomValues(bytes);
      return `p-${[...bytes].map((value) => value.toString(16).padStart(2, '0')).join('')}`;
    } catch {
      return `p-${Math.random().toString(36).slice(2)}${Date.now().toString(36)}`;
    }
  };

  async function connectRoom() {
    let endpoint;
    try {
      endpoint = new URL(projectUrl);
      if (endpoint.protocol !== 'https:' || endpoint.username || endpoint.password || endpoint.search || endpoint.hash) return null;
    } catch { return null; }
    if (!/^sb_publishable_[A-Za-z0-9_-]{12,}$/.test(publishableKey) || !/^[a-z0-9_-]{3,80}$/i.test(topic)) return null;

    const peerId = newPeerId();
    const client = new SDK.RealtimeClient(`${endpoint.origin}/realtime/v1`, {
      params: { apikey: publishableKey },
      heartbeatIntervalMs: 25000,
      reconnectAfterMs: (attempt) => Math.min(1000 * (2 ** Math.min(attempt, 4)), 15000),
      logLevel: 'error',
    });
    const channel = client.channel(topic, {
      config: {
        private: false,
        broadcast: { self: false, ack: false },
        presence: { key: peerId },
      },
    });

    let connected = false, closed = false, settled = false, dirty = false, pulse = 0;
    let flushTimer = null, graceTimer = null, joinTimer = null;
    let onUpdate = () => {}, onError = () => {};
    let lastTrackAt = 0;
    const localPresence = { peer: peerId };
    const observed = new Map(), stablePresence = new Map();
    const UPDATE_INTERVAL_MS = 100; // cap the public relay at 10 presence writes per player per second
    const emptyPeers = () => ({ peers: [] });

    const stop = () => {
      if (closed) return;
      closed = true; connected = false;
      clearTimeout(flushTimer); clearTimeout(graceTimer); clearTimeout(joinTimer);
      flushTimer = graceTimer = joinTimer = null;
      try {
        Promise.resolve(client.removeChannel(channel)).catch(() => {}).finally(() => {
          try { client.disconnect(); } catch {}
        });
      } catch {
        try { client.disconnect(); } catch {}
      }
    };
    const fail = (error) => {
      if (closed) return;
      onError(error || new Error('Realtime room disconnected'));
      stop();
    };

    function peers() {
      if (!connected || closed) return [];
      let state = {};
      try { state = channel.presenceState() || {}; } catch { return []; }
      const now = Date.now(), out = [], seen = new Set();
      for (const [key, metas] of Object.entries(state)) {
        if (!Array.isArray(metas) || !metas.length) continue;
        const raw = metas[metas.length - 1];
        if (!raw || typeof raw !== 'object') continue;
        const id = String(raw.peer || key).slice(0, 80);
        if (!id || seen.has(id)) continue;
        seen.add(id);
        const signature = JSON.stringify(raw);
        let presence = stablePresence.get(id);
        if (!presence || presence.signature !== signature) {
          presence = { signature, value: { ...raw } };
          stablePresence.set(id, presence);
        }
        const current = observed.get(id), pulseValue = raw._ccPulse == null ? null : raw._ccPulse;
        if (!current || current.pulse !== pulseValue) observed.set(id, { pulse: pulseValue, at: now });
        const seenAt = (observed.get(id) || {}).at || now;
        out.push({
          peer: id,
          sameTab: id === peerId,
          name: typeof raw.n === 'string' ? raw.n : '',
          presence: presence.value,
          updatedAt: seenAt,
        });
      }
      for (const id of observed.keys()) if (!seen.has(id)) observed.delete(id);
      for (const id of stablePresence.keys()) if (!seen.has(id)) stablePresence.delete(id);
      return out.slice(0, 32);
    }

    function notifyPeers() {
      if (closed || !connected) return;
      onUpdate({ peers: peers() });
    }

    function scheduleFlush() {
      if (closed || !connected || !dirty || flushTimer) return;
      const wait = Math.max(0, UPDATE_INTERVAL_MS - (Date.now() - lastTrackAt));
      flushTimer = setTimeout(() => {
        flushTimer = null;
        if (closed || !connected || !dirty) return;
        dirty = false;
        lastTrackAt = Date.now();
        const payload = { ...localPresence, peer: peerId, _ccPulse: ++pulse };
        Promise.resolve(channel.track(payload, { timeout: 5000 })).then((status) => {
          if (status !== 'ok' && !closed) {
            dirty = true;
            scheduleFlush();
          }
        }).catch(() => {
          if (!closed) { dirty = true; scheduleFlush(); }
        });
      }, wait);
    }

    const room = {
      interp: 220,
      minInterp: 130,
      peers,
      presence(patch) {
        if (closed) return Promise.reject(new Error('Room is closed'));
        if (!patch || typeof patch !== 'object' || Array.isArray(patch)) return Promise.reject(new TypeError('Presence must be an object'));
        Object.assign(localPresence, patch, { peer: peerId });
        dirty = true;
        scheduleFlush();
        return Promise.resolve('queued');
      },
      onPeers(update, error) {
        onUpdate = typeof update === 'function' ? update : () => {};
        onError = typeof error === 'function' ? error : () => {};
        if (connected && !closed) queueMicrotask(notifyPeers);
      },
      leave: stop,
    };

    channel.on('presence', { event: 'sync' }, notifyPeers);
    channel.on('presence', { event: 'join' }, notifyPeers);
    channel.on('presence', { event: 'leave' }, notifyPeers);

    return new Promise((resolve, reject) => {
      joinTimer = setTimeout(() => {
        if (!settled) {
          settled = true;
          stop();
          reject(new Error('Realtime room connection timed out'));
        }
      }, 12000);
      channel.subscribe((status, error) => {
        if (closed) return;
        if (status === 'SUBSCRIBED') {
          connected = true;
          clearTimeout(graceTimer); graceTimer = null;
          if (!settled) {
            settled = true;
            clearTimeout(joinTimer); joinTimer = null;
            resolve(room);
          } else {
            notifyPeers();
            scheduleFlush();
          }
          return;
        }
        if (status === 'CHANNEL_ERROR' || status === 'TIMED_OUT' || status === 'CLOSED') {
          connected = false;
          if (!settled) {
            settled = true;
            clearTimeout(joinTimer); joinTimer = null;
            stop();
            reject(error || new Error(`Realtime room ${status.toLowerCase()}`));
            return;
          }
          if (!graceTimer) graceTimer = setTimeout(() => fail(error), 8000);
        }
      }, 10000);
    });
  }

  const current = window.claude && typeof window.claude === 'object' ? window.claude : {};
  if (typeof current.use !== 'function') current.use = (capability) => capability === 'room' ? connectRoom() : Promise.resolve(null);
  window.claude = current;
})();
