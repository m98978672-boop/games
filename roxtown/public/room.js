// RoxTown Carnage — in-page transports for the artifact build.
// SOLO: the whole game runs in this page against bots.
// ONLINE ROOM: everyone with the page open shares a city. One player's page runs the game (the host);
// the others send their inputs through room presence and draw the host's compact snapshots.
(() => {
  'use strict';
  const COLORS = S.PLAYER_COLORS;
  const enc = (v) => Math.round(v).toString(36);
  const dec = (s) => parseInt(s, 36) || 0;
  const encodeCarDamage = (parts) => {
    let out = '';
    if (Array.isArray(parts)) for (let i = 0; i < Math.min(12, parts.length); i++) if (parts[i]) out += i.toString(36) + (parts[i] | 0).toString(36);
    return out;
  };
  const decodeCarDamage = (packed) => {
    const out = new Array(12).fill(0);
    if (typeof packed === 'string') for (let i = 0; i + 1 < packed.length; i += 2) {
      const zone = parseInt(packed[i], 36), value = parseInt(packed[i + 1], 36);
      if (zone >= 0 && zone < out.length && value > 0) out[zone] = value;
    }
    return out;
  };
  const clean = (t) => String(t).replace(/[\u0000-\u001f\u007f-\u009f\u00ad\u200b-\u200f\u2028-\u202e\u2060-\u206f\ufeff]/g, '').slice(0, 120);
  const tr = (s, vars) => window.CC_I18N ? window.CC_I18N.t(s, vars) : String(s);

  // ---------------------------------------------------------------- automatic matchmaking
  // One default city is created when no one is playing; if a live room exists the player joins it instead.
  const stEl = document.getElementById('roomst'), nameEl = document.getElementById('name');
  const lobbyBots = 0, lobbySkill = 3, lobbySize = 1, lobbyIsl = 0;
  const canJoinArtifactRoom = !!(window.claude && typeof window.claude.use === 'function');
  const hasNodeServer = !!window.CC_SERVER_TRANSPORT;
  const transportUnavailable = !canJoinArtifactRoom && !hasNodeServer;
  if (transportUnavailable) { const inviteButton = document.getElementById('copyinvite'); if (inviteButton) inviteButton.hidden = true; }
  let room = null, roomState = 'wait'; // wait | ok | none
  let inGame = false, hostedWith = null;
  const myOpts = () => ({ b: lobbyBots, s: lobbySize, i: lobbyIsl, k: lobbySkill });
  let settleTransportReady, transportReadySettled = false;
  window.CC_TRANSPORT_STATE = 'waiting';
  window.CC_TRANSPORT_READY = new Promise((resolve) => { settleTransportReady = resolve; });
  const finishTransportDiscovery = (available) => {
    if (transportReadySettled) return;
    transportReadySettled = true; window.CC_TRANSPORT_STATE = available ? 'online' : 'solo'; settleTransportReady(!!available);
  };
  // Start screens share only presence and the fixed default; users no longer choose a map or transport mode.
  function lobbyShare() {
    if (!room || roomState !== 'ok') return;
    const l = { ...(hostedWith || myOpts()), n: clean(nameEl.value.trim() || 'Someone').slice(0, 16), z: document.hidden ? 0 : 1 };
    room.presence({ l }).catch(() => {});
  }
  // who decides the city: { me, n, b, s, i, run } or null when no room leader exists
  function lobbyLead() {
    if (!room || roomState !== 'ok') return null;
    const peers = room.peers(), now = Date.now();
    const h = peers.filter((p) => p.presence && p.presence.g && p.presence.h && now - p.updatedAt < 4000);
    if (h.length) { // a city is running: its host's choices
      const hp = h.reduce((a, b) => (a.peer < b.peer ? a : b)), l = hp.presence.l || {}, mo = hp.presence.h.mo;
      const o = mo == null ? { s: 1, i: 0 } : { s: (mo >> 2) & 3, i: mo & 3 };
      return { me: hp.sameTab, run: true, n: clean(hp.presence.n || l.n || 'Someone'), b: l.b ?? lobbyBots, k: l.k || 3, s: o.s, i: o.i };
    }
    let c = peers.filter((p) => p.presence && p.presence.l);
    if (!c.length) return { me: true, ...myOpts() };
    const vis = c.filter((p) => p.presence.l.z);
    if (vis.length) c = vis;
    const lp = c.reduce((a, b) => (a.peer < b.peer ? a : b)), l = lp.presence.l;
    return { me: !!lp.sameTab, run: false, n: clean(l.n || 'Someone'), b: l.b | 0, k: l.k || 3, s: l.s | 0, i: l.i | 0 };
  }
  const SIZE = (s) => (S.MAP_SIZES[s] || 'MEDIUM').toLowerCase();
  const titleCase = (s) => s.charAt(0).toUpperCase() + s.slice(1);
  const cityText = (L) => {
    const size = tr(`${titleCase(SIZE(L.s))} city`);
    const island = L.i ? ` ${tr(L.i === 1 ? 'with one island' : 'with two islands')}` : '';
    const skill = L.b ? ` (${tr(S.BOT_SKILLS[L.k || 3] || '').toLowerCase()})` : '';
    const bots = L.b ? `, ${L.b} ${tr(L.b === 1 ? 'bot' : 'bots')}${skill}` : `, ${tr('no bots')}`;
    return size + island + bots;
  };
  function lobbyStatus() {
    if (transportUnavailable || roomState === 'none') { stEl.textContent = tr('Online play is not available in this view, so you will play solo against bots.'); return; }
    if (roomState === 'wait') { stEl.textContent = tr('Searching for the best available city…'); return; }
    const L = lobbyLead();
    if (L && L.run) stEl.textContent = `${L.n} · ${cityText(L)} · ${tr('JOIN THE CITY')}`;
    else stEl.textContent = tr('No city is active yet. Press Play to start one.');
  }
  function lobbyRefresh() {
    if (inGame) return;
    lobbyStatus();
    const L = lobbyLead();
    if (window.CC_LOBBY_RUNNING) {
      const ps = (room && roomState === 'ok' ? room.peers() : []).filter((p) => p.presence && p.presence.g && !p.sameTab), nm = ps.map((p) => clean(p.presence.n || p.name || '').slice(0, 16)).filter(Boolean).slice(0, 4);
      window.CC_LOBBY_RUNNING(!!(L && L.run), ps.length ? `● ${tr('{n} playing now', { n: ps.length })}${nm.length ? ' · ' + nm.join(', ') : ''}` : '');
    }
  }
  window.CC_LOBBY_REFRESH = lobbyRefresh;
  lobbyRefresh();
  nameEl.addEventListener('input', () => lobbyShare());
  document.addEventListener('visibilitychange', () => lobbyShare());
  const roomListeners = [];
  const roomStatusListeners = [];
  let roomConnectionStatus = 'connected';
  let roomConnect;
  try {
    roomConnect = window.claude && typeof window.claude.use === 'function'
      ? window.claude.use('room')
      : Promise.resolve(null);
  } catch (error) { roomConnect = Promise.reject(error); }
  Promise.resolve(roomConnect).then((r) => {
    if (!r) { roomState = 'none'; finishTransportDiscovery(false); lobbyRefresh(); return; }
    room = r; roomState = 'ok';
    r.onPeers((ch) => { lobbyRefresh(); for (const f of roomListeners) f(ch); }, () => { roomState = 'none'; roomConnectionStatus = 'failed'; window.CC_TRANSPORT_STATE = 'solo'; lobbyRefresh(); for (const f of roomListeners) f(null); }, (status) => { roomConnectionStatus = status; for (const f of roomStatusListeners) f(status); });
    lobbyShare(); lobbyRefresh();
    setInterval(lobbyRefresh, 1000); // a host that quietly went away stops counting after 4 s
    finishTransportDiscovery(true);
  }).catch((error) => {
    console.warn('[RoxTown] online room unavailable; using solo mode', error && error.message || error);
    roomState = 'none'; finishTransportDiscovery(false); lobbyRefresh();
  });

  function runLoop(game, every) {
    let last = performance.now();
    const id = setInterval(() => {
      const n = performance.now();
      game.advance((n - last) / 1000);
      last = n;
      if (every) every(n);
    }, 4);
    return () => clearInterval(id);
  }

  // ---------------------------------------------------------------- solo
  function soloTransport(o) {
    const game = S.createGame({ bots: lobbyBots, botSkill: lobbySkill, mapSize: lobbySize, islands: lobbyIsl });
    if (/[?&]debug\b/.test(location.search)) window.__game = game;
    const conn = game.connect((str) => o.onMsg(JSON.parse(str)));
    conn.message({ t: 'j', n: o.name, c: o.color, identity: o.identity });
    runLoop(game);
    return { send: (m) => conn.message(m), ok: () => true };
  }

  // ---------------------------------------------------------------- event codec ("type.v.v.v", numbers ×10 in base 36)
  function encEv(e) {
    if (e[0] === 'c') return 'c.' + enc(e[1] * 10) + '.' + String(e[2]);
    let s = e[0];
    for (let i = 1; i < e.length; i++) s += '.' + enc(e[i] * 10);
    return s;
  }
  function decEv(s) {
    const i = s.indexOf('.');
    const t = i < 0 ? s : s.slice(0, i);
    if (t === 'c') { const j = s.indexOf('.', 2); return ['c', dec(s.slice(2, j)) / 10, s.slice(j + 1)]; }
    if (i < 0) return [t];
    return [t, ...s.slice(i + 1).split('.').map((v) => dec(v) / 10)];
  }
  const jsonBytes = (o) => new TextEncoder().encode(JSON.stringify(o)).length;
  const inputEnd = (packed) => {
    if (typeof packed !== 'string') return -1;
    const i = packed.indexOf(':');
    if (i < 0) return -1;
    let next = dec(packed.slice(0, i));
    for (const run of packed.slice(i + 1).split('.')) {
      if (run.length < 3) continue;
      next += Math.min(240, dec(run.slice(2)));
    }
    return next - 1;
  };

  // ---------------------------------------------------------------- shared room
  function roomTransport(o) {
    const R = room;
    inGame = true;
    const t0 = performance.now();
    let myPeer = null, role = 'none', host = null, noHostSince = performance.now();
    let hiddenSince = document.hidden ? performance.now() : 0;
    let carry = null; // last known scores/time, handed over if this page becomes host
    const F = { peer: null, epoch: null, worldEpoch: null, worldMap: null, pres: null, myId: 0, seed: 0, pk: null, cars: new Map(), seenAt: new Map(), lastEv: null, rosterKey: '', roster: [] };
    const inputs = [], actions = [], extendedActions = [], sentAt = new Map();
    let aseq = 0, xseq = 0, cseq = 0;
    const pres = (patch) => R.presence(patch).catch(() => {});
    pres({ g: 1, n: o.name, c: Math.max(0, COLORS.indexOf(o.color)), identity: o.identity, z: document.hidden ? 0 : 1, h: null, i: null, ac: null, ax: null, ch: null });
    document.addEventListener('visibilitychange', () => {
      hiddenSince = document.hidden ? performance.now() : 0;
      pres({ z: document.hidden ? 0 : 1 });
    });
    const pkCache = new Map();
    // h.mo = map size * 4 + islands (missing: an older host, medium city without rivers)
    const mapOpts = (mo) => (mo == null ? { size: 1, islands: 0 } : { size: (mo >> 2) & 3, islands: mo & 3 });
    const pickupsFor = (seed, mo) => {
      const key = seed + ':' + mo;
      if (!pkCache.has(key)) pkCache.set(key, S.pickupDefs(S.genMap(seed, mapOpts(mo))).map((d) => [d.id, d.x, d.y, d.k]));
      return pkCache.get(key);
    };

    // ---------------- who hosts?
    function elect() {
      const peers = R.peers();
      const mine = peers.find((p) => p.sameTab);
      if (mine) myPeer = mine.peer;
      if (!myPeer) return;
      const now = Date.now();
      const playing = peers.filter((p) => p.presence && p.presence.g);
      const hosts = playing.filter((p) => !p.sameTab && p.presence.h && now - p.updatedAt < 4000);
      if (role === 'host') {
        const rival = hosts.find((p) => p.peer < myPeer);
        const othersVisible = playing.some((p) => !p.sameTab && p.presence.z);
        if (rival || (hiddenSince && performance.now() - hiddenSince > 2000 && othersVisible)) stopHosting();
        return;
      }
      if (hosts.length) {
        const h = hosts.reduce((a, b) => (a.peer < b.peer ? a : b));
        noHostSince = 0;
        if (F.peer !== h.peer) { F.peer = h.peer; F.epoch = null; F.pres = null; }
        role = 'client';
        return;
      }
      if (!noHostSince) noHostSince = performance.now();
      F.peer = null;
      if (performance.now() - t0 < 1800 || performance.now() - noHostSince < 900) return;
      let cands = playing.filter((p) => (p.sameTab ? !document.hidden : p.presence.z));
      if (!cands.length) cands = playing;
      const pick = cands.reduce((a, b) => (a.peer < b.peer ? a : b), cands[0]);
      if (pick && pick.peer === myPeer) startHosting();
    }
    const electId = setInterval(elect, 200);

    const peerUpdate = (ch) => {
      if (!ch) { clearInterval(electId); if (host) host.stop(); o.onClose('CONNECTION LOST'); return; }
      if (role === 'host') hostPeers(ch.peers);
      else if (F.peer) {
        const hp = ch.peers.find((p) => p.peer === F.peer);
        if (hp && hp.presence.h && hp.presence !== F.pres) { F.pres = hp.presence; follow(hp.presence.h); }
      }
    };
    const transportStatus = (status) => {
      if (typeof o.onStatus === 'function' && (status === 'reconnecting' || status === 'connected' || status === 'failed')) o.onStatus(status);
    };
    roomListeners.push(peerUpdate);
    roomStatusListeners.push(transportStatus);
    if (roomConnectionStatus === 'reconnecting') transportStatus('reconnecting');

    // ---------------- client side: decode the host's snapshot
    function follow(h) {
      if (h.e !== F.epoch || h.mo !== F.mo) {
        // A replacement host starts a fresh simulation with sequence numbers at zero. Do not replay the
        // previous world's buffered key frames into that simulation; keep the client's own sequence counter
        // monotonic, but only resend frames entered after this world was observed.
        if (F.worldEpoch !== null && (F.worldEpoch !== h.e || F.worldMap !== h.mo)) {
          inputs.length = 0;
          sentAt.clear();
        }
        F.worldEpoch = h.e; F.worldMap = h.mo;
        F.epoch = h.e; F.mo = h.mo; F.myId = 0; F.seed = h.s; F.cars.clear(); F.seenAt.clear(); F.lastEv = null; F.rosterKey = '';
      }
      const now = performance.now();
      const rk = h.r.join(',');
      if (rk !== F.rosterKey) {
        F.rosterKey = rk;
        F.roster = h.r.map((s) => { const [id, name, ci, bot, peer] = s.split('|'); return { id: +id, name, color: COLORS[+ci] || COLORS[0], bot: +bot, peer }; });
        const mine = F.roster.find((r) => r.peer === myPeer);
        if (mine && mine.id !== F.myId) { F.myId = mine.id; const mo = mapOpts(h.mo); o.onMsg({ t: 'w', id: mine.id, seed: h.s, ms: mo.size, is: mo.islands, pk: pickupsFor(h.s, h.mo) }); }
        o.onMsg({ t: 'r', l: F.roster.map((r) => [r.id, r.name, r.color, r.bot]) });
      }
      // remember scores so the match carries on if the host leaves
      const sb = h.b.map((s) => s.split('.').map(dec));
      const g = h.g.split('.').map(dec);
      const mode = g.length > 7 ? (g[7] ? 'deathmatch' : 'free-roam') : 'deathmatch';
      carry = { seed: h.s, mo: h.mo, tl: g[0] ? 0 : g[1], mode, bn: g[5], bs: g[6], wallDamage: WorldTransfer.decodeWallDamage(h.WD || []), byPeer: new Map() };
      for (const r of F.roster) {
        const row = sb.find((x) => x[0] === r.id);
        if (!r.peer || !row) continue;
        const story = row.length > 6 ? {
          mission: row[4] || 1,
          phase: S.STORY.phaseFromCode(row[5] || 0),
          status: S.STORY.statusFromCode(row[6] || 0),
          revision: row[7] || 0,
        } : null;
        const jail = row.length > 11 && row[10] > 0 ? { left: row[10] / 10, bail: row[11] || 0 } : null;
        const detail = (h.m || []).find((entry) => entry.startsWith(`${r.peer}|`));
        const personal = detail ? (detail.split('|')[2] || '').split('.').map(dec) : [];
        // Courier destinations live on the same deterministic map and do not depend on a vehicle.
        // Vehicle-bound taxi/mechanic jobs are intentionally cleared with the fresh handoff world.
        const job = personal[33] === 1 && personal[39] > 0
          ? { type: 1, x: personal[34] / 8, y: personal[35] / 8, remaining: personal[39] / 10 }
          : null;
        carry.byPeer.set(r.peer, { fr: row[1], de: row[2], sc: row[3], ...(story ? { story } : {}), ...(row.length > 9 ? { cash: row[8], home: row[9] } : {}), ...(jail ? { jail } : {}), ...(job ? { job } : {}) });
      }

      for (const s of h.C) {
        const raw = s.split('.'), v = raw.slice(0, 14).map(dec), damage = decodeCarDamage(raw[14] || ''), fuel = raw[15] === undefined ? S.CAR_FUEL_MAX : dec(raw[15]) / 10, steer = raw[16] === undefined ? 0 : dec(raw[16]) / 1000;
        F.cars.set(v[0], [v[0], v[1], v[2], v[3] / 8, v[4] / 8, v[5] / 1000, v[6] / 2, v[7] / 2, v[8], v[9], v[10], v[11] || 0, (v[12] || 0) / 4, (v[13] || 0) / 100, damage, fuel, steer]);
        F.seenAt.set(v[0], now);
      }
      const evs = [];
      const first = dec(h.v[0]);
      for (let i = 1; i < h.v.length; i++) {
        const sq = first + i - 1;
        if (F.lastEv !== null && sq <= F.lastEv) continue;
        const e = decEv(h.v[i]);
        if (e[0] === 'rc') { F.cars.delete(e[1]); F.seenAt.delete(e[1]); }
        if (F.lastEv !== null) evs.push(e);
      }
      F.lastEv = Math.max(F.lastEv === null ? -1 : F.lastEv, first + h.v.length - 2);
      for (const [id, t] of F.seenAt) if (now - t > 6000) { F.seenAt.delete(id); F.cars.delete(id); }
      if (!F.myId) return;
      const mrow = h.m.find((s) => s.startsWith(myPeer + '|'));
      if (!mrow) return;
      const [, ack36, base, ped, car, cw, carws] = mrow.split('|');
      const b = base.split('.').map(dec);
      const me = { al: b[0], rs: b[1], hp: b[2], ar: b[3], w: b[4], fr: b[5], sc: b[6], q: b[7], iv: b[8], inv: b.slice(9, 18), wl: b[19] || 0, wi: b[20] || 0, cu: (b[21] || 0) / 10, pp: b[22] || 0, cr: b[23] || 0 };
      if (b.length > 24) me.story = { mission: b[24] || 1, phase: S.STORY.phaseFromCode(b[25] || 0), status: S.STORY.statusFromCode(b[26] || 0), revision: b[27] || 0 };
      if (b.length > 28) me.cash = b[28];
      if (b.length > 29) me.interior = b[29];
      if (b.length > 30) me.home = b[30];
      if (b.length > 31 && b[31] > 0) me.jail = { left: b[31] / 10, bail: b[32] || 0 };
      if (b.length > 33 && b[33] > 0) me.job = { type: b[33], x: (b[34] || 0) / 8, y: (b[35] || 0) / 8, reward: b[36] || 0, partner: b[37] || 0, waiting: !!b[38], remaining: (b[39] || 0) / 10 };
      if (b.length > 44 && b[40] > 0) me.lost = [[b[40], (b[41] || 0) / 8, (b[42] || 0) / 8, b[43] || 0, b[44] || 0]];
      if (ped) { const v = ped.split('.').map(dec); me.ped = [v[0] / 64, v[1] / 64, v[2] / 10000, v[3] / 16, v[4] / 16, v[5] / 64, v[6] / 16, v[7] / 16, v[8] / 16, v[9] / 64, v[10] || 0, (v[11] || 0) / 64, v[12] || 0]; }
      if (car) {
        const raw = car.split('.'), v = raw.map(dec);
        me.car = [v[0] / 64, v[1] / 64, v[2] / 10000, v[3] / 16, v[4] / 16, v[5] / 1000, v[6] / 1000, v[7], v[8] || 0,
          (v[9] || 0) / 64, (v[10] || 0) / 16, v[11] || 0, v[12] == null ? 100 : v[12],
          v[13] == null ? S.CAR_FUEL_MAX : v[13] / 10, v[14] == null ? 0 : v[14] / 1000];
        if (raw.length > 15) me.car[15] = v[15] / 1000;
        if (raw.length > 16) me.car[16] = decodeCarDamage(raw[16]);
      }
      me.cw = cw ? cw.split('.').map(dec) : null;
      me.carws = carws ? carws.split('.').map(dec) : null;
      const ack = dec(ack36);
      if (sentAt.has(ack)) o.onMsg({ t: 'po', c: sentAt.get(ack) });
      o.onMsg({
        t: 's', tm: h.t, a: ack, me,
        P: h.P.map((s) => { const v = s.split('.').map(dec); return [v[0], v[1] / 8, v[2] / 8, v[3] / 1000, v[4], v[5], v[6], v[7], v[8], v[9] / 4]; }),
        C: [...F.cars.values()],
        PR: h.R.map((s) => { const v = s.split('.').map(dec); return [v[0], v[1], v[2] / 2, v[3] / 2, v[4] === undefined ? 9 : v[4] / 10]; }),
        wd: WorldTransfer.decodeWallDamage(h.WD || []).map((w) => [w.id, w.bId, w.face, w.u, w.floor, w.stage, w.damage]),
        pk: h.k, ev: evs,
        g: { st: g[0] ? 'over' : 'play', tl: g[1], fl: g[2], win: g[3], po: g[4] || 0, bn: g[5] || 0, bs: g[6] || 3, md: mode, tm: Math.floor(h.t / 1000), du: h.D && h.D.length ? h.D.map((s) => s.split('.').map(dec)) : undefined, rc: typeof h.RC === 'string' ? h.RC.split('.').map(dec) : undefined },
        N: (h.N || []).map((s) => { const v = s.split('.').map(dec); return [v[0], v[1] / 4, v[2] / 4, v[3] / 100, v[4], v[5], v[6] || 0]; }),
        sb: sb.map((r) => [r[0], r[1], r[2], r[3], 0]),
      });
    }

    // ---------------- host side
    function startHosting() {
      role = 'host'; F.peer = null;
      const cr = carry;
      // the city the start screen agreed on (the lobby host's choices), unless a running match is being carried over
      const L = lobbyLead(), pick = L && !L.run ? { b: L.b, s: L.s, i: L.i, k: L.k } : myOpts();
      hostedWith = cr ? { ...pick, s: mapOpts(cr.mo).size, i: mapOpts(cr.mo).islands, ...(cr.bn != null ? { b: cr.bn, k: cr.bs } : {}) } : pick;
      const H = { epoch: Math.random().toString(36).slice(2, 8), remotes: new Map(), ring: [], evSeq: 0, latest: null, lastPub: 0, carSent: new Map(), rot: 0 };
      const game = S.createGame({
        mode: cr ? cr.mode : 'free-roam',
        bots: hostedWith.b, botSkill: hostedWith.k || 3, peds: 14, seed: cr ? cr.seed : 0,
        mapSize: hostedWith.s, islands: hostedWith.i,
        traffic: [5, 7, 9][hostedWith.s], // a little lighter: every moving car has to fit in the host's presence
        timeLeft: cr && cr.tl > 10 ? cr.tl : 0, wallDamage: cr ? cr.wallDamage : [], queueMax: 45, queueKeep: 15,
        onSnap: (snap) => {
          H.latest = snap;
          const now = performance.now();
          for (const e of snap.ev) H.ring.push({ q: H.evSeq++, t: now, s: encEv(e) });
          while (H.ring.length && now - H.ring[0].t > 1000) H.ring.shift();
        },
      });
      H.game = game;
      if (/[?&]debug\b/.test(location.search)) window.__game = game;
      H.carryOf = (peer) => (cr && cr.byPeer.get(peer)) || null;
      H.local = game.connect((str) => o.onMsg(JSON.parse(str)));
      H.local.message({ t: 'j', n: o.name, c: o.color, identity: o.identity, peer: myPeer, carry: H.carryOf(myPeer), quiet: !!cr });
      H.stop = runLoop(game, (now) => { if (now - H.lastPub >= 50 && H.latest) { H.lastPub = now; publish(); } });
      host = H;
      hostPeers(R.peers(), true);
      lobbyShare(); // the start screens show the city this page is running
    }
    function stopHosting() {
      if (!host) return;
      host.stop(); host = null; role = 'none'; noHostSince = performance.now();
      pres({ h: null });
    }
    function hostPeers(peers, skipBufferedInputs = false) {
      const H = host, seen = new Set();
      for (const pr of peers) {
        const pz = pr.presence;
        if (pr.sameTab || !pz || !pz.g) continue;
        seen.add(pr.peer);
        let r = H.remotes.get(pr.peer);
        if (!r) {
          // A newly elected host has a fresh simulation with empty input queues. Seed its relay cursor to
          // the current end of existing clients' key history so old-world controls aren't replayed into it.
          r = { conn: H.game.connect(null), pres: null, lastI: skipBufferedInputs ? inputEnd(pz.i) : -1, lastA: -1, lastX: -1, lastCh: -1 };
          H.remotes.set(pr.peer, r);
          const c = H.carryOf(pr.peer);
          const identity = typeof pz.identity === 'string' && /^[a-f0-9]{32}$/.test(pz.identity) ? pz.identity : null;
          r.conn.message({ t: 'j', n: clean(pz.n || 'Player'), c: COLORS[pz.c | 0] || COLORS[0], identity, peer: pr.peer, carry: c, quiet: !!c });
          if (typeof pz.ac === 'string') { const [f, codes] = pz.ac.split(':'); r.lastA = dec(f) + (codes || '').length - 1; }
          if (typeof pz.ax === 'string') { const [f, body] = pz.ax.split(':'); r.lastX = dec(f) + (body ? body.split('~').filter(Boolean).length : 0) - 1; }
          if (Array.isArray(pz.ch)) r.lastCh = pz.ch[0] | 0;
        }
        if (pz === r.pres) continue;
        r.pres = pz;
        if (typeof pz.i === 'string') {
          const [f, body] = pz.i.split(':'), first = dec(f), l = [];
          let s = first;
          for (const run of (body || '').split('.')) {
            if (run.length < 3) continue;
            const k = parseInt(run.slice(0, 2), 16) | 0, n = Math.min(240, dec(run.slice(2)));
            for (let j = 0; j < n; j++, s++) if (s > r.lastI) l.push([s, k]);
          }
          if (l.length) { r.lastI = l[l.length - 1][0]; r.conn.message({ t: 'i', l, v: pz.v | 0 }); } // keys are lossless, but never replay history from before a new host's game
        }
        if (typeof pz.ac === 'string') {
          const [f, codes] = pz.ac.split(':'), first = dec(f);
          for (let j = 0; j < (codes || '').length; j++) if (first + j > r.lastA) { r.lastA = first + j; r.conn.message({ t: 'a', a: codes[j] }); }
        }
        if (typeof pz.ax === 'string') {
          const [f, body] = pz.ax.split(':'), first = dec(f), commands = (body || '').split('~').filter(Boolean);
          for (let j = 0; j < commands.length; j++) if (first + j > r.lastX) {
            r.lastX = first + j;
            try { r.conn.message({ t: 'a', a: decodeURIComponent(commands[j]) }); } catch {}
          }
        }
        if (Array.isArray(pz.ch) && (pz.ch[0] | 0) > r.lastCh) { r.lastCh = pz.ch[0] | 0; r.conn.message({ t: 'c', m: clean(pz.ch[1] || '') }); }
      }
      for (const [peer, r] of H.remotes) if (!seen.has(peer)) { r.conn.close(); H.remotes.delete(peer); }
    }
    function publish() {
      const H = host, snap = H.latest, game = H.game;
      const P = snap.P.map((r) => [r[0], r[1] * 8, r[2] * 8, r[3] * 1000, r[4], r[5], r[6], r[7], r[8], r[9] * 4].map(enc).join('.'));
      const C = [], incl = new Set(), live = new Set();
      for (const r of snap.C) {
        live.add(r[0]);
        const damage = encodeCarDamage(r[14]), fuel = Number.isFinite(r[15]) ? r[15] : S.CAR_FUEL_MAX, steer = Number.isFinite(r[16]) ? r[16] : 0;
        const s = [r[0], r[1], r[2], r[3] * 8, r[4] * 8, r[5] * 1000, r[6] * 2, r[7] * 2, r[8], r[9], r[10], r[11] || 0, (r[12] || 0) * 4, Math.round((r[13] || 0) * 100)].map(enc).join('.') + '.' + damage + '.' + enc(Math.round(fuel * 10)) + '.' + enc(Math.round(steer * 1000));
        let cs = H.carSent.get(r[0]);
        if (!cs || cs.s !== s) { cs = { s, n: 4 }; H.carSent.set(r[0], cs); }
        if (cs.n > 0) { cs.n--; C.push(s); incl.add(r[0]); }
      }
      for (const id of H.carSent.keys()) if (!live.has(id)) H.carSent.delete(id);
      const rot = [];
      for (let k = 0; k < snap.C.length && rot.length < 6; k++) {
        const r = snap.C[(H.rot + k) % snap.C.length];
        if (!incl.has(r[0])) rot.push(H.carSent.get(r[0]).s);
      }
      H.rot = (H.rot + 6) % Math.max(1, snap.C.length);
      const roster = [...game.players.values()].map((p) => `${p.id}|${p.name}|${Math.max(0, COLORS.indexOf(p.color))}|${p.bot ? 1 : 0}|${p.peer || ''}`);
      const m = [];
      for (const { p, me, a } of snap.mes) {
        if (!p.peer || p.peer === myPeer) continue;
        const story = me.story || null, lost = me.lost && me.lost[0] || null;
        const base = [me.al, me.rs, me.hp || 0, me.ar || 0, me.w, me.fr, me.sc, me.q, me.iv, ...me.inv, 0, me.wl || 0, me.wi || 0, (me.cu || 0) * 10, me.pp || 0, me.cr || 0,
          story ? story.mission : 0, story ? S.STORY.phaseCode(story.phase) : 0, story ? S.STORY.statusCode(story.status) : 0, story ? story.revision || 0 : 0,
          me.cash || 0, me.interior == null ? -1 : me.interior, me.home == null ? -1 : me.home, me.jail ? Math.ceil((me.jail.left || 0) * 10) : 0, me.jail ? me.jail.bail || 0 : 0,
          me.job ? me.job.type || 0 : 0, me.job ? (me.job.x || 0) * 8 : 0, me.job ? (me.job.y || 0) * 8 : 0, me.job ? me.job.reward || 0 : 0,
          me.job ? me.job.partner || 0 : 0, me.job && me.job.waiting ? 1 : 0, me.job ? (me.job.remaining || 0) * 10 : 0,
          lost ? lost[0] : 0, lost ? lost[1] * 8 : 0, lost ? lost[2] * 8 : 0, lost ? lost[3] : 0, lost ? lost[4] : 0].map(enc).join('.');
        const ped = me.ped ? [me.ped[0] * 64, me.ped[1] * 64, me.ped[2] * 10000, me.ped[3] * 16, me.ped[4] * 16, me.ped[5] * 64, me.ped[6] * 16, me.ped[7] * 16, me.ped[8] * 16, me.ped[9] * 64, me.ped[10] || 0, (me.ped[11] || 0) * 64, me.ped[12] || 0].map(enc).join('.') : '';
        const car = me.car ? (() => {
          const base = [me.car[0] * 64, me.car[1] * 64, me.car[2] * 10000, me.car[3] * 16, me.car[4] * 16, me.car[5] * 1000, me.car[6] * 1000,
            me.car[7], me.car[8] || 0, (me.car[9] || 0) * 64, (me.car[10] || 0) * 16, me.car[11] || 0, me.car[12] == null ? 100 : me.car[12],
            Math.round((me.car[13] == null ? S.CAR_FUEL_MAX : me.car[13]) * 10), Math.round((me.car[14] || 0) * 1000)].map(enc).join('.');
          const hp = Number.isFinite(me.car[15]) ? me.car[15] : S.carStats({ t: me.car[7], up: me.car[8] || 0 }).hp;
          return `${base}.${enc(Math.round(hp * 1000))}.${encodeCarDamage(me.car[16])}`;
        })() : '';
        const cw = me.cw ? me.cw.map(enc).join('.') : '';
        const carws = me.carws ? me.carws.map(enc).join('.') : '';
        m.push(`${p.peer}|${enc(a)}|${base}|${ped}|${car}|${cw}|${carws}`);
      }
      const ring = H.ring.slice();
      const h = {
        e: H.epoch, s: game.seed, mo: game.map.size * 4 + game.map.islands, t: snap.tm,
        g: [snap.g.st === 'play' ? 0 : 1, snap.g.tl, snap.g.fl, snap.g.win, snap.g.po || 0, snap.g.bn || 0, snap.g.bs || 3, snap.g.md === 'deathmatch' ? 1 : 0].map(enc).join('.'),
        N: snap.N.map((r) => [r[0], r[1] * 4, r[2] * 4, r[3] * 100, r[4], r[5], r[6] || 0].map(enc).join('.')),
        k: snap.pk, r: roster,
        b: snap.sb.map((r) => [r[0], r[1], r[2], r[3], r[5] || 0, r[6] || 0, r[7] || 0, r[8] || 0, r[9] || 0, r[10] == null ? -1 : r[10], Math.ceil((r[11] || 0) * 10), r[12] || 0].map(enc).join('.')),
        P, C: C.concat(rot), R: snap.PR.map((r) => [r[0], r[1], r[2] * 2, r[3] * 2, (r[4] === undefined ? 9 : r[4]) * 10].map(enc).join('.')),
        v: null, m,
      };
      if (snap.g.du) h.D = snap.g.du.map((r) => r.map(enc).join('.')); // car fist fights in progress
      if (snap.g.rc) h.RC = snap.g.rc.map(enc).join('.'); // race mode
      if (snap.wd && snap.wd.length) h.WD = WorldTransfer.encodeWallDamage(snap.wd);
      const setV = () => { h.v = [enc(ring.length ? ring[0].q : H.evSeq), ...ring.map((x) => x.s)]; };
      setV();
      // stay inside the 4 KiB presence budget: drop the rotation first, then the oldest events, then cars
      if (jsonBytes(h) > 3700) h.C = C;
      while (jsonBytes(h) > 3700 && h.N.length > 6) h.N.pop();
      while (jsonBytes(h) > 3700 && ring.length) { ring.shift(); setV(); }
      while (jsonBytes(h) > 3700 && h.C.length) h.C.pop();
      pres({ h });
    }

    // ---------------- transport API used by client.js
    return {
      interp: R.interp || 170,
      minInterp: R.minInterp || 110,
      ok: () => true,
      leave() {
        clearInterval(electId);
        const peerIndex = roomListeners.indexOf(peerUpdate), statusIndex = roomStatusListeners.indexOf(transportStatus);
        if (peerIndex >= 0) roomListeners.splice(peerIndex, 1);
        if (statusIndex >= 0) roomStatusListeners.splice(statusIndex, 1);
        if (host) { host.stop(); host = null; }
        try { R.presence({ g: null, h: null, i: null }).catch(() => {}); if (R.leave) R.leave(); } catch {}
      }, // quit: off the room's list at once
      send(msg) {
        if (role === 'host' && host) { host.local.message(msg); return; }
        if (msg.t === 'i') {
          const now = performance.now();
          for (const x of msg.l) { inputs.push(x); sentAt.set(x[0], now); }
          // every update carries the last ~2 s of keys, run-length encoded (keys rarely change, so it stays short):
          // even a relay that only passes on a few updates a second loses none of them
          while (inputs.length > 120) inputs.shift();
          if (sentAt.size > 400) for (const k of [...sentAt.keys()].slice(0, 200)) sentAt.delete(k);
          const runs = [];
          for (const x of inputs) { const k = x[1] & 255; if (runs.length && runs[runs.length - 1][0] === k) runs[runs.length - 1][1]++; else runs.push([k, 1]); }
          pres({ v: msg.v | 0, i: inputs[0][0].toString(36) + ':' + runs.map(([k, n]) => k.toString(16).padStart(2, '0') + n.toString(36)).join('.') });
        } else if (msg.t === 'a') {
          const action = String(msg.a || '').slice(0, 96);
          if (action.length <= 1) {
            actions.push({ seq: ++aseq, code: action });
            while (actions.length > 8) actions.shift();
            pres({ ac: actions[0].seq.toString(36) + ':' + actions.map((x) => x.code).join('') });
          } else {
            extendedActions.push({ seq: ++xseq, command: encodeURIComponent(action) });
            while (extendedActions.length > 8) extendedActions.shift();
            pres({ ax: extendedActions[0].seq.toString(36) + ':' + extendedActions.map((x) => x.command).join('~') });
          }
        } else if (msg.t === 'c') {
          pres({ ch: [++cseq, clean(msg.m)] });
        }
      },
    };
  }

  window.CC_ARTIFACT = true; // the artifact frame blocks outside audio, so the car radio is generated in-page
  window.CC_TRANSPORT = (o) => (room && roomState === 'ok' ? roomTransport(o) : soloTransport(o));
})();
