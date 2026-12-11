// Shared cross-origin room for static RoxTown frontends. The elected browser runs the simulation;
// Supabase Realtime only relays presence/snapshots. A Node WSS server always takes precedence.
(() => {
  'use strict';
  if (window.CC_SERVER_TRANSPORT || String(window.CC_GAME_SERVER_URL || '').trim()) return;

  // Mobile browsers can suspend WebSockets while the app is backgrounded. Keep the SDK's
  // automatic reconnect loop alive long enough for the page to resume and resubscribe.
  const RECONNECT_GRACE_MS = 120_000;
  const MAX_TRACK_RETRY_MS = 15_000;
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
    const channelOptions = {
      config: {
        private: false,
        broadcast: { self: false, ack: false },
        presence: { key: peerId },
      },
    };
    let channel = client.channel(topic, channelOptions);

    let connected = false, closed = false, settled = false, dirty = false, tracking = false, pulse = 0;
    let flushTimer = null, graceTimer = null, joinTimer = null, rejoinTimer = null, rejoinAttempt = 0;
    let trackRetryMs = 0, resumeListener = null, visibilityListener = null;
    let resolveRoom = () => {};
    let onUpdate = () => {}, onStatus = () => {};
    let reportedStatus = '';
    let lastTrackAt = 0;
    const localPresence = { peer: peerId };
    const observed = new Map(), stablePresence = new Map();
    const UPDATE_INTERVAL_MS = 150; // keep the public presence relay below seven writes per player per second
    const emptyPeers = () => ({ peers: [] });

    const reportStatus = (status) => {
      if (reportedStatus === status) return;
      reportedStatus = status;
      try { onStatus(status); } catch {}
    };
    const stop = () => {
      if (closed) return;
      closed = true; connected = false;
      clearTimeout(flushTimer); clearTimeout(graceTimer); clearTimeout(joinTimer); clearTimeout(rejoinTimer);
      flushTimer = graceTimer = joinTimer = rejoinTimer = null;
      if (resumeListener && typeof window.removeEventListener === 'function') {
        window.removeEventListener('online', resumeListener);
        window.removeEventListener('pageshow', resumeListener);
      }
      if (visibilityListener && typeof document !== 'undefined' && typeof document.removeEventListener === 'function') {
        document.removeEventListener('visibilitychange', visibilityListener);
      }
      try {
        Promise.resolve(client.removeChannel(channel)).catch(() => {}).finally(() => {
          try { client.disconnect(); } catch {}
        });
      } catch {
        try { client.disconnect(); } catch {}
      }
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
      if (closed || !connected || !dirty || tracking || flushTimer) return;
      const hiddenDelay = typeof document !== 'undefined' && document.hidden ? 1000 : UPDATE_INTERVAL_MS;
      const wait = Math.max(trackRetryMs, hiddenDelay - (Date.now() - lastTrackAt), 0);
      flushTimer = setTimeout(() => {
        flushTimer = null;
        if (closed || !connected || !dirty || tracking) return;
        dirty = false;
        tracking = true;
        lastTrackAt = Date.now();
        const target = channel;
        const payload = { ...localPresence, peer: peerId, _ccPulse: ++pulse };
        const retryTrack = () => {
          dirty = true;
          trackRetryMs = Math.min(trackRetryMs ? trackRetryMs * 2 : 500, MAX_TRACK_RETRY_MS);
        };
        Promise.resolve().then(() => target.track(payload, { timeout: 5000 })).then((status) => {
          tracking = false;
          if (closed) return;
          if (target !== channel) {
            dirty = true;
          } else if (status === 'ok') {
            trackRetryMs = 0;
          } else {
            retryTrack();
          }
          scheduleFlush();
        }).catch(() => {
          tracking = false;
          if (closed) return;
          retryTrack();
          scheduleFlush();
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
      onPeers(update, _error, status) {
        onUpdate = typeof update === 'function' ? update : () => {};
        onStatus = typeof status === 'function' ? status : () => {};
        if (!closed) queueMicrotask(() => {
          try { onStatus(connected ? 'connected' : 'reconnecting'); } catch {}
          if (connected) notifyPeers();
        });
      },
      leave: stop,
    };

    const bindChannel = (target) => {
      target.on('presence', { event: 'sync' }, notifyPeers);
      target.on('presence', { event: 'join' }, notifyPeers);
      target.on('presence', { event: 'leave' }, notifyPeers);
    };
    const subscribeChannel = (target) => target.subscribe(
      (status, error) => handleChannelStatus(target, status, error), 10000,
    );
    const scheduleChannelRejoin = () => {
      if (closed || connected || rejoinTimer) return;
      const wait = Math.min(1000 * (2 ** Math.min(rejoinAttempt++, 4)), 15000);
      rejoinTimer = setTimeout(() => {
        rejoinTimer = null;
        if (closed || connected) return;
        channel = client.channel(topic, channelOptions);
        bindChannel(channel);
        subscribeChannel(channel);
      }, wait);
    };
    const resumeRoom = () => {
      if (closed || !settled) return;
      let socketConnected = false;
      try { socketConnected = typeof client.isConnected === 'function' && client.isConnected(); } catch {}
      if (socketConnected) {
        if (connected) { dirty = true; scheduleFlush(); }
        return;
      }
      if (reportedStatus !== 'failed') reportStatus('reconnecting');
      try {
        if (typeof client.isConnecting !== 'function' || !client.isConnecting()) client.connect();
      } catch {
        scheduleChannelRejoin();
      }
    };
    resumeListener = resumeRoom;
    visibilityListener = () => {
      if (typeof document !== 'undefined' && !document.hidden) {
        if (flushTimer) { clearTimeout(flushTimer); flushTimer = null; }
        resumeRoom();
        if (connected) { dirty = true; scheduleFlush(); }
      }
    };
    if (typeof window.addEventListener === 'function') {
      window.addEventListener('online', resumeListener);
      window.addEventListener('pageshow', resumeListener);
    }
    if (typeof document !== 'undefined' && typeof document.addEventListener === 'function') {
      document.addEventListener('visibilitychange', visibilityListener);
    }
    const handleChannelStatus = (target, status, error) => {
      if (closed || target !== channel) return;
      if (status === 'SUBSCRIBED') {
        connected = true;
        trackRetryMs = 0;
        rejoinAttempt = 0;
        clearTimeout(rejoinTimer); rejoinTimer = null;
        clearTimeout(graceTimer); graceTimer = null;
        if (!settled) {
          settled = true;
          clearTimeout(joinTimer); joinTimer = null;
          resolveRoom();
        } else {
          dirty = true; // a resumed/replaced presence channel needs to announce this peer again
          reportStatus('connected');
          notifyPeers();
          scheduleFlush();
        }
        return;
      }
      if (status !== 'CHANNEL_ERROR' && status !== 'TIMED_OUT' && status !== 'CLOSED') return;
      connected = false;
      if (!settled) {
        // Let the SDK retry transient join errors until the initial join deadline. A server-closed
        // channel needs a fresh channel object; ordinary socket errors are retried by the SDK itself.
        if (status === 'CLOSED') scheduleChannelRejoin();
        return;
      }
      if (reportedStatus !== 'failed') {
        reportStatus('reconnecting');
        if (!graceTimer) graceTimer = setTimeout(() => {
          graceTimer = null;
          // Do not tear down a room that the SDK is still retrying. Surface a persistent warning,
          // but leave the channel alive so a late network recovery can restore the running match.
          if (!closed && !connected) reportStatus('failed');
        }, RECONNECT_GRACE_MS);
      }
      if (status === 'CLOSED') scheduleChannelRejoin();
    };
    bindChannel(channel);

    return new Promise((resolve, reject) => {
      resolveRoom = () => resolve(room);
      joinTimer = setTimeout(() => {
        if (!settled) {
          settled = true;
          stop();
          reject(new Error('Realtime room connection timed out'));
        }
      }, 12000);
      subscribeChannel(channel);
    });
  }

  const current = window.claude && typeof window.claude === 'object' ? window.claude : {};
  if (typeof current.use !== 'function') current.use = (capability) => capability === 'room' ? connectRoom() : Promise.resolve(null);
  window.claude = current;
})();
