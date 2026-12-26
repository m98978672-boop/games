"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import type { Engine, Hud, Mode, Pick3D } from "@/game/engine";
import { sfx } from "@/game/sound";
import { MODELS, PASSENGER_MODELS } from "@/game/catalog";
import { cargoName, className, detectLang, fmtNum, isLang, LANGS, t as tr, type Key, type Lang } from "@/game/i18n";
import { levelOf, passiveRate, truckStats, xpFor, type Action, type GameState } from "@/game/rules";
import { SEAT_COLOR, siteById, stopName } from "@/game/world";
import { Base, Dealer, Drivers, Garage, Orders, Players, UsedMarket } from "./Panels";
import Minimap from "./Minimap";
import { rub, short, tons, type PublicPlayer } from "./ui";

type Tab = "orders" | "dealer" | "used" | "garage" | "drivers" | "base" | "players";
const TABS: [Tab, Key][] = [["orders", "tab_orders"], ["dealer", "tab_dealer"], ["used", "tab_used"], ["garage", "tab_garage"], ["drivers", "tab_drivers"], ["base", "tab_base"], ["players", "tab_players"]];
const KEY = "cargo.token";
const SAVE_KEY = "cargo.save.v1";
type PoseLike = { x: number; z: number; h: number; v: number };
type SaveData = { state: GameState; pose: PoseLike | null; savedAt: number };
function readSave(): SaveData | null {
  try { const r = localStorage.getItem(SAVE_KEY); if (!r) return null; const o = JSON.parse(r); return o?.state ? o as SaveData : null; } catch { return null; }
}

const post = async (url: string, body: unknown) => {
  const r = await fetch(url, { method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify(body) });
  return { status: r.status, data: await r.json() };
};

function goal(s: GameState, lang: Lang): string {
  if (!s.job && s.stats.own === 0) return tr(lang, "goal1");
  if (s.job?.stage === "pickup") return tr(lang, "goal2");
  if (s.job) return tr(lang, "goal3");
  if (s.fleet.length < 2) return tr(lang, "goal4");
  if (!s.staff.length) return tr(lang, "goal5");
  if (!s.fleet.some((t) => t.driver)) return tr(lang, "goal6");
  if (s.staff.length < 5) return tr(lang, "goal7", { n: s.staff.length });
  if (s.staff.length < 24) return tr(lang, "goal8");
  return tr(lang, "goal9");
}

export default function Game() {
  const canvas = useRef<HTMLCanvasElement>(null), engine = useRef<Engine | null>(null);
  const [load, setLoad] = useState({ p: 0, text: "" }), [fatal, setFatal] = useState("");
  const [state, setState] = useState<GameState | null>(null), [players, setPlayers] = useState<PublicPlayer[]>([]);
  const [room, setRoom] = useState(""), [tab, setTab] = useState<Tab | null>(null), [mode, setModeS] = useState<Mode>("follow");
  const [hud, setHud] = useState<Hud | null>(null), [busy, setBusy] = useState(false);
  const [toast, setToast] = useState<{ text: string; bad?: boolean; id: number } | null>(null), [offline, setOffline] = useState(false);
  const [muted, setMuted] = useState(sfx.muted);
  const toggleMute = useCallback(() => { setMuted((m) => { sfx.setMuted(!m); return !m; }); }, []);
  const musicRef = useRef<HTMLAudioElement | null>(null);
  useEffect(() => {
    const a = new Audio("/music/ambient.wav");
    a.loop = true; a.volume = 0.15; a.preload = "auto";
    musicRef.current = a;
    const start = () => { if (!sfx.muted) a.play().catch(() => {}); };
    window.addEventListener("pointerdown", start, { once: true });
    window.addEventListener("keydown", start, { once: true });
    return () => { window.removeEventListener("pointerdown", start); window.removeEventListener("keydown", start); a.pause(); };
  }, []);
  useEffect(() => { const a = musicRef.current; if (!a) return; if (muted) a.pause(); else a.play().catch(() => {}); }, [muted]);
  const [lang, setLang] = useState<Lang>("ru");
  const langRef = useRef<Lang>("ru");
  useEffect(() => {
    let v: Lang = detectLang();
    try { const saved = localStorage.getItem("ct-lang"); if (isLang(saved)) v = saved; } catch { /* noop */ }
    langRef.current = v; setLang(v);
  }, []);
  const [picked, setPicked] = useState(0), [card, setCard] = useState<Pick3D | null>(null), [clock, setClock] = useState(0);
  const [tut, setTut] = useState<number | null>(null);
  useEffect(() => { try { if (!localStorage.getItem("ct-tut-done")) setTut(0); } catch { setTut(0); } }, []);
  const finishTut = useCallback(() => { try { localStorage.setItem("ct-tut-done", "1"); } catch { /* noop */ } setTut(null); }, []);
  const openTutorial = useCallback(() => { try { localStorage.removeItem("ct-tut-done"); } catch { /* noop */ } setTut(0); }, []);
  const token = useRef(""), meId = useRef(""), lastNow = useRef(0), stateRef = useRef<GameState | null>(null), hudRef = useRef<Hud | null>(null), busyRef = useRef(false), lastSaveAt = useRef(0), followUidRef = useRef<string | null>(null);

  // автосейв: состояние и позиция в localStorage (восстановится на сервере, даже если тот перезапустился)
  const saveNow = useCallback((st: GameState, pose?: PoseLike | null, force = false) => {
    const now = Date.now();
    if (!force && now - lastSaveAt.current < 2000) return;
    lastSaveAt.current = now;
    const d = engine.current?.drive;
    const p = pose ?? (d ? { x: d.x, z: d.z, h: d.h, v: d.v } : null);
    try { localStorage.setItem(SAVE_KEY, JSON.stringify({ state: st, pose: p, savedAt: now })); } catch { /* noop */ }
  }, []);
  useEffect(() => {
    const save = () => { const st = stateRef.current; if (st) saveNow(st, null, true); };
    const vis = () => { if (document.visibilityState === "hidden") save(); };
    window.addEventListener("pagehide", save);
    document.addEventListener("visibilitychange", vis);
    return () => { window.removeEventListener("pagehide", save); document.removeEventListener("visibilitychange", vis); };
  }, [saveNow]);

  const say = useCallback((text: string, bad = false) => setToast({ text, bad, id: Date.now() }), []);
  useEffect(() => { if (!toast) return; const t = setTimeout(() => setToast(null), 4200); return () => clearTimeout(t); }, [toast]);

  const accept = useCallback((s: GameState, now: number, pose?: { x: number; z: number; h: number; v: number } | null) => {
    if (now < lastNow.current) return;
    lastNow.current = now;
    stateRef.current = s;
    setState(s);
    setClock(now);
    const e = engine.current;
    if (e) { e.timeOffset = now - Date.now(); e.setMe(meId.current, s, pose); }
    if (s.job?.uid) {
      const cur = followUidRef.current;
      const curTruck = cur ? s.fleet.find((q) => q.uid === cur) : undefined;
      if (!cur || (curTruck && !curTruck.trip && cur !== s.job.uid)) {
        followUidRef.current = s.job.uid;
        setFollowUid(s.job.uid);
        if (e?.mode === "follow") e.followTruck(s.job.uid);
      }
    }
    saveNow(s, pose);
  }, [saveNow]);

  const act = useCallback(async (a: Action) => {
    if (busyRef.current) return false;
    busyRef.current = true;
    setBusy(true);
    try {
      const { data } = await post("/api/action", { token: token.current, action: a });
      if (data.state) accept(data.state, data.now);
      if (data.error) { say(data.error, true); sfx.denied(); }
      else if (data.ok) {
        say(data.ok);
        if (data.fx === "cash") sfx.cash();
        else if (data.fx === "pickup") sfx.pickup();
        else if (data.fx === "buy") sfx.buy();
        else if (data.fx === "confirm") sfx.confirm();
        else sfx.click();
      }
      return !data.error;
    } catch {
      sfx.denied();
      say(tr(langRef.current, "noServer"), true);
      return false;
    } finally { busyRef.current = false; setBusy(false); }
  }, [accept, say]);

  const changeLang = useCallback((next: Lang) => {
    langRef.current = next;
    setLang(next);
    try { localStorage.setItem("ct-lang", next); } catch { /* noop */ }
    if (token.current) void act({ type: "lang", lang: next });
  }, [act]);

  const [followUid, setFollowUid] = useState<string | null>(null);
  const startFollow = useCallback((uid: string) => {
    followUidRef.current = uid;
    setFollowUid(uid);
    setTab(null);
    engine.current?.followTruck(uid);
    setModeS("follow");
  }, []);
  const setMode = useCallback((m: Mode) => {
    if (m === "follow") {
      const st = stateRef.current;
      const target = followUidRef.current ?? st?.job?.uid ?? st?.active;
      if (target) { startFollow(target); return; }
    }
    setModeS(m); engine.current?.setMode(m);
  }, [startFollow]);
  const cycleFollow = useCallback((dir: number) => {
    const st = stateRef.current;
    if (!st?.fleet.length) return;
    const cur = followUidRef.current ?? st.job?.uid ?? st.active;
    const i = Math.max(0, st.fleet.findIndex((t) => t.uid === cur));
    startFollow(st.fleet[(i + dir + st.fleet.length) % st.fleet.length].uid);
  }, [startFollow]);

  useEffect(() => {
    let dead = false, e: Engine | null = null;
    (async () => {
      try {
        const { Engine } = await import("@/game/engine");
        await document.fonts?.load('700 44px "Golos Text Variable"', "Порт").catch(() => {});
        if (dead) return;
        e = new Engine(canvas.current!, {
          onHud: (h) => { hudRef.current = h; setHud(h); },
          onPick: (p) => setCard(p),
          onHit: () => {},
          onInteract: () => {},
          onIncident: (i) => {
            if (i.mine) say(tr(langRef.current, "crashMine"), true);
            else if (i.dist < 350 && i.sev >= 2) say(tr(langRef.current, "crashSeen"));
          },
        });
        engine.current = e;
        (window as unknown as { __engine: Engine }).__engine = e;
        e.controls.target.set(-560, 6, 300);
        e.camera.position.set(-470, 62, 418);
        e.mode = "base";
        e.controls.autoRotate = true;
        e.controls.autoRotateSpeed = 0.25;
        await e.build((p) => !dead && setLoad({ p, text: tr(langRef.current, "loadWorld") }));
      } catch (err) {
        console.error(err);
        if (!dead) setFatal(tr(langRef.current, "fatal3d"));
      }
    })();
    return () => { dead = true; e?.dispose(); engine.current = null; };
  }, []);

  const enter = useCallback(async (company: string, code: string) => {
    const name = company.trim().slice(0, 22);
    const savedToken = localStorage.getItem(KEY) ?? undefined;
    const save = readSave();
    const { data } = await post("/api/join", { token: savedToken, company: name, room: code || undefined, lang: langRef.current, save });
    if (data.error) throw new Error(data.error);
    token.current = data.token; meId.current = data.id; localStorage.setItem(KEY, data.token);
    setRoom(data.room);
    history.replaceState(null, "", "/?room=" + data.room);
    accept(data.state, data.now, data.pose);
    // введённое на старте имя применяем и к существующей/восстановленной компании
    const localName = save?.state?.company;
    if (name.length >= 2 && data.state.company !== name && (!localName || name !== localName)) {
      const r = await post("/api/action", { token: data.token, action: { type: "rename", name } });
      if (r.data.state) accept(r.data.state, r.data.now);
    }
    saveNow(data.state, data.pose, true);
    engine.current?.setPlayers([]);
    setMode("follow");
    if (data.state.stats.own === 0 && window.innerWidth > 760) setTab("orders");
  }, [accept, setMode, saveNow]);

  const joined = !!state;
  useEffect(() => {
    if (!joined) return;
    let busySync = false, fails = 0;
    const t = setInterval(async () => {
      const e = engine.current;
      if (!e || busySync) return;
      busySync = true;
      const pose = e.followPose();
      try {
        const { status, data } = await post("/api/sync", { token: token.current, pose, jobLag: e.jobLagMs(), inc: e.takeIncidents() });
        if (status === 200) {
          fails = 0;
          setOffline(false);
          if (!data.seated) { await enter("", data.room).catch(() => enter("", "")); }
          else { accept(data.state, data.now); setPlayers(data.players); e.setPlayers(data.players); }
        } else if (++fails > 2) setOffline(true);
      } catch { if (++fails > 2) setOffline(true); }
      busySync = false;
    }, 1000);
    return () => clearInterval(t);
  }, [joined, accept, enter]);

  const s = state;
  const lvl = s ? levelOf(s.xp) : 1, from = s ? (lvl === 1 ? 0 : xpFor(lvl)) : 0, next = xpFor(lvl + 1);
  const lvlRef = useRef(lvl);
  useEffect(() => { if (lvl > lvlRef.current) sfx.levelup(); lvlRef.current = lvl; }, [lvl]);
  // авто-продвижение обучения по состоянию игры
  useEffect(() => {
    if (tut === null || !s) return;
    if (tut === 1 && s.job) setTut(2);
    else if (tut === 2 && s.job?.stage === "deliver") setTut(3);
    else if (tut === 3 && s.stats.own > 0) setTut(4);
  }, [tut, s?.job, s?.stats.own]); // eslint-disable-line react-hooks/exhaustive-deps
  const truck = s?.fleet.find((t) => t.uid === s.active), st = truck ? truckStats(truck) : null;
  const rate = s ? Math.max(0, passiveRate(s)) : 0;
  const pos = { x: hud?.x ?? 0, z: hud?.z ?? 0 };
  const job = s?.job;
  const left = job?.stage === "deliver" && job.loaded ? Math.round(job.offer.limit - (clock - job.loaded) / 1000) : null;
  const cm = card && card.model >= 0 && card.model < MODELS.length ? MODELS[card.model] : null;
  const pm = card && !cm ? PASSENGER_MODELS[card.model - MODELS.length] : undefined;
  const followedTruck = s?.fleet.find((t) => t.uid === followUid) ?? s?.fleet.find((t) => t.uid === s.job?.uid) ?? truck;
  const followedDriver = followedTruck?.driver ? s?.staff.find((d) => d.id === followedTruck.driver) : undefined;
  const followedStats = followedTruck ? truckStats(followedTruck) : null;
  const followedDest = !followedTruck ? "" : s?.job?.uid === followedTruck.uid ? siteById(s.job.stage === "pickup" ? s.job.offer.from : s.job.offer.to).name : followedTruck.trip ? stopName(followedTruck.trip.to) : tr(lang, "atBaseMsg");

  return (
    <main className="fixed inset-0 overflow-hidden">
      <div className="absolute inset-0"><canvas ref={canvas} className="touch block size-full" aria-label={tr(lang, "canvasAria")} /></div>

      {!s && <Start load={load} fatal={fatal} onEnter={enter} lang={lang} onLang={changeLang} />}

      {s && truck && st && (
        <>
          <header className="sign absolute left-2 top-2 w-[min(15.5rem,calc(100vw-8.25rem))] bg-green px-4 py-3 sm:left-4 sm:top-4 sm:w-[22rem]">
            <div className="flex items-baseline justify-between gap-2">
              <h1 className="font-plate min-w-0 truncate text-base font-semibold sm:text-lg">{s.company}</h1>
              <span className="shrink-0 text-xs sm:text-sm">{tr(lang, "level", { n: lvl })}</span>
            </div>
            <p className="font-plate mt-0.5 text-xl font-semibold leading-tight sm:text-3xl">{short(s.money, lang)}</p>
            <div className="mt-1.5 h-1.5 overflow-hidden rounded-sm bg-green-d" title={tr(lang, "xpTitle", { xp: s.xp, next })}><i className="block h-full bg-white" style={{ width: Math.min(100, ((s.xp - from) / (next - from)) * 100) + "%" }} /></div>
            <p className="mt-2 hidden text-sm leading-snug sm:block">{goal(s, lang)}</p>
            {rate > 0 && <p className="mt-1 text-xs sm:text-sm">{tr(lang, "driversEarn", { sum: rub(rate, lang) })}</p>}
          </header>

          <div className="absolute right-2 top-2 flex w-24 flex-col items-end gap-2 sm:right-4 sm:top-4 sm:w-60">
            <Minimap engine={engine} lang={lang} onClick={() => setMode(mode === "map" ? "follow" : "map")} />
            <div className="flex overflow-hidden rounded-md bg-paper shadow-[0_2px_8px_rgba(0,0,0,.2)]" role="group" aria-label={tr(lang, "cameraGr")}>
              {([["follow", "camDrive"], ["base", "camBase"], ["map", "camMap"]] as [Mode, Key][]).map(([m, k]) => (
                <button key={m} aria-pressed={mode === m} onClick={() => setMode(m)} className={`px-1.5 py-2 text-[11px] font-semibold sm:px-3 sm:text-sm ${mode === m ? "bg-ink text-white" : "hover:bg-[#e1e5e0]"}`}>{tr(lang, k)}</button>
              ))}
            </div>
            <div className="flex items-center gap-2">
              <select value={lang} onChange={(e) => changeLang(e.target.value as Lang)} aria-label={tr(lang, "langLabel")} title={tr(lang, "langLabel")}
                className="min-w-0 rounded-md bg-paper px-2 py-1.5 text-sm font-semibold shadow-[0_2px_8px_rgba(0,0,0,.2)]">
                {LANGS.map((l) => <option key={l.code} value={l.code}>{l.native}</option>)}
              </select>
              <button onClick={openTutorial} aria-label={tr(lang, "tutHelpAria")} title={tr(lang, "tutHelpAria")}
                className="size-8 shrink-0 rounded-full bg-paper text-base font-bold shadow-[0_2px_8px_rgba(0,0,0,.2)] hover:bg-[#e1e5e0]">?</button>
            </div>
            <button onClick={toggleMute} className="rounded-md bg-paper px-3 py-1.5 text-sm font-semibold shadow-[0_2px_8px_rgba(0,0,0,.2)]" aria-label={tr(lang, "muteAria")}>{muted ? tr(lang, "muteOn") : tr(lang, "muteOff")}</button>
          </div>

          {job && (
            <section className={`absolute left-2 top-[7.75rem] w-[min(15.5rem,calc(100vw-8.25rem))] rounded-lg bg-paper px-3 py-2.5 shadow-[0_2px_8px_rgba(0,0,0,.2)] sm:left-auto sm:right-4 sm:top-[16.5rem] sm:w-60 ${tab ? "max-sm:hidden" : ""}`}>
              <p className="text-sm text-mute">{hud?.loading ? (job.stage === "pickup" ? tr(lang, "loadingNow") : tr(lang, "unloadingNow")) : job.stage === "pickup" ? tr(lang, "stagePickup") : tr(lang, "stageDeliver")}{job.chainTot > 1 && <span> · {tr(lang, "jobChain", { a: job.chainTot - job.legsLeft + 1, b: job.chainTot })}</span>}</p>
              <b className="block font-semibold leading-snug">{siteById(job.stage === "pickup" ? job.offer.from : job.offer.to).name}</b>
              <p className="mt-1 text-sm">{cargoName(lang, job.offer.cargo)}, {tons(job.offer.mass, lang)}, {rub(job.offer.pay, lang)}</p>
              <p className="text-sm">
                {hud?.dist != null && (hud.dist < 950 ? tr(lang, "distM", { n: fmtNum(lang, Math.round(hud.dist / 10) * 10) }) : tr(lang, "distKm", { n: fmtNum(lang, hud.dist / 1000, 1) }))}
                {left !== null && (left > 0 ? <span>, {tr(lang, "bonusLeft", { t: `${Math.floor(left / 60)}:${String(left % 60).padStart(2, "0")}` })}</span> : <span className="text-mute">{tr(lang, "noBonus")}</span>)}
              </p>
              <button className="mt-1 text-sm text-red underline underline-offset-2" disabled={busy} onClick={() => act({ type: "cancel" })}>{tr(lang, "cancelJob")}</button>
            </section>
          )}

          {mode === "follow" && followedTruck && (
            <section className="absolute left-1/2 top-20 w-[min(19rem,calc(100vw-2rem))] -translate-x-1/2 rounded-lg bg-paper px-3 py-2.5 text-center shadow-[0_2px_8px_rgba(0,0,0,.2)] sm:top-4">
              <p className="text-sm text-mute">{tr(lang, "camDrive")}</p>
              <div className="flex items-center justify-center gap-1">
                <button className="rounded-md px-2 py-1 text-base font-bold hover:bg-[#e1e5e0]" aria-label="‹" onClick={() => cycleFollow(-1)}>‹</button>
                <b className="font-semibold leading-snug">{MODELS[followedTruck.model].name}</b>
                <button className="rounded-md px-2 py-1 text-base font-bold hover:bg-[#e1e5e0]" aria-label="›" onClick={() => cycleFollow(1)}>›</button>
              </div>
              {followedDriver && <p className="mt-0.5 text-sm">{tr(lang, "watchDriver", { name: followedDriver.name })}</p>}
              <p className="mt-0.5 text-sm text-mute">→ {followedDest}</p>
            </section>
          )}

          <div className={`pointer-events-none absolute bottom-[4.25rem] left-1/2 -translate-x-1/2 flex-col items-center gap-2 sm:bottom-20 ${tab ? "hidden lg:flex" : "flex"}`}>
            {mode === "follow" && followedTruck && followedStats && (
              <div className="pointer-events-auto flex items-center gap-3 rounded-lg bg-ink px-3 py-2 text-white sm:gap-5 sm:px-5">
                <span className="font-plate w-16 text-right text-2xl font-semibold leading-none sm:w-20 sm:text-3xl">{Math.round(hud?.speed ?? 0)}<small className="block text-[11px] font-normal text-white/75">{tr(lang, "kmh")}</small></span>
                <Gauge name={tr(lang, "gaugeFuel")} v={followedTruck.fuel / followedStats.tank} text={`${fmtNum(lang, Math.round(followedTruck.fuel))} ${tr(lang, "unitL")}`} />
                <Gauge name={tr(lang, "gaugeTruck")} v={followedTruck.cond / 100} text={Math.round(followedTruck.cond) + "%"} />
                {followedTruck.fuel < followedStats.tank * 0.9 && (
                  <button className="whitespace-nowrap rounded-md px-2 py-1.5 text-xs font-semibold ring-1 ring-white/50 hover:bg-white/15 sm:text-sm" disabled={busy} onClick={() => act({ type: "refuel", uid: followedTruck.uid, ...pos })}>{followedTruck.fuel < followedStats.tank * 0.2 ? tr(lang, "lowFuelBtn") : tr(lang, "refuelMobile")}</button>
                )}
              </div>
            )}
            {mode === "follow" && !tab && s.stats.own === 0 && tut === null && <p className="hidden w-max max-w-[90vw] rounded-md bg-paper px-3 py-1.5 text-sm sm:block">{tr(lang, "helpHint")}</p>}
          </div>

          {tab && (
            <section className="absolute inset-x-2 bottom-[4rem] top-[30%] flex min-w-0 flex-col rounded-xl bg-paper shadow-[0_2px_16px_rgba(0,0,0,.25)] ring-1 ring-black/10 sm:inset-x-auto sm:bottom-20 sm:left-4 sm:top-[13.25rem] sm:w-[22rem]" aria-label={tr(lang, TABS.find((t) => t[0] === tab)![1])}>
              <div className="flex shrink-0 items-center justify-between px-4 pb-2 pt-3">
                <h2 className="font-plate text-xl font-semibold">{tr(lang, TABS.find((t) => t[0] === tab)![1])}</h2>
                <button className="rounded-md px-2 py-1 text-sm font-semibold hover:bg-[#e1e5e0]" onClick={() => setTab(null)}>{tr(lang, "closeBtn")}</button>
              </div>
              <div className="scroll min-h-0 min-w-0 flex-1 overflow-x-hidden px-4 pb-4">
                {tab === "orders" && <Orders s={s} act={act} busy={busy} pos={pos} lang={lang} />}
                {tab === "dealer" && <Dealer s={s} act={act} busy={busy} pos={pos} lang={lang} picked={picked} onPicked={setPicked} />}
                {tab === "used" && <UsedMarket s={s} act={act} busy={busy} pos={pos} lang={lang} />}
                {tab === "garage" && <Garage s={s} act={act} busy={busy} pos={pos} lang={lang} onFocus={(u) => { setModeS("map"); engine.current?.focusTruck(u); }} onFollow={(u) => startFollow(u)} />}
                {tab === "drivers" && <Drivers s={s} act={act} busy={busy} pos={pos} lang={lang} onFollow={(u) => startFollow(u)} />}
                {tab === "base" && <Base s={s} act={act} busy={busy} pos={pos} lang={lang} />}
                {tab === "players" && <Players s={s} players={players} room={room} seatColor={SEAT_COLOR} lang={lang} />}
              </div>
            </section>
          )}

          {card && (cm || pm) && (
            <aside className="absolute bottom-20 right-4 hidden w-60 rounded-lg bg-paper p-3 shadow-[0_2px_8px_rgba(0,0,0,.2)] sm:block">
              <b className="font-semibold">{cm ? cm.name : pm!.arch.name}</b>
              <p className="text-sm text-mute">{cm ? `${cm.body.name}, ${className(lang, cm.body.cls).toLowerCase()}` : pm!.arch.name}</p>
              <p className="text-sm">{card.owner ? tr(lang, "cardOwner", { name: card.owner }) : cm ? `${tons(cm.cap, lang)}, ${short(cm.price, lang)}` : `${fmtNum(lang, pm!.arch.kmh)} ${tr(lang, "kmh")}`}</p>
              <div className="mt-2 flex gap-2">
                {cm && <button className="btn flex-1" onClick={() => { setPicked(cm.id); setTab("dealer"); setCard(null); }}>{tr(lang, "toDealerBtn")}</button>}
                <button className="btn btn-line" onClick={() => setCard(null)}>{tr(lang, "hideBtn")}</button>
              </div>
            </aside>
          )}

          <nav className="absolute inset-x-0 bottom-0 flex overflow-x-auto bg-paper [scrollbar-width:none] sm:inset-x-auto sm:bottom-4 sm:left-1/2 sm:-translate-x-1/2 sm:rounded-lg sm:shadow-[0_2px_8px_rgba(0,0,0,.25)]" aria-label={tr(lang, "navAria")}>
            {TABS.map(([k, key]) => (
              <button key={k} aria-pressed={tab === k} onClick={() => { setTab(tab === k ? null : k); if (k === "base" && tab !== k) setMode("base"); }} className={`min-h-14 shrink-0 px-3.5 text-sm font-semibold sm:min-h-12 sm:px-4 ${tab === k ? "bg-ink text-white" : "hover:bg-[#e1e5e0]"}`}>{tr(lang, key)}</button>
            ))}
          </nav>

          {tut !== null && (
            <div className="pointer-events-none absolute inset-x-3 bottom-44 z-30 flex justify-center sm:bottom-28">
              <div className="pointer-events-auto w-full max-w-md rounded-xl bg-paper p-4 shadow-[0_10px_36px_rgba(0,0,0,.4)] ring-1 ring-black/10">
                <div className="flex items-baseline justify-between gap-3">
                  <b className="font-plate text-lg font-semibold">{tr(lang, ("tut" + tut + "t") as Key)}</b>
                  <span className="shrink-0 text-xs text-mute">{tr(lang, "tutStep", { n: tut + 1 })}</span>
                </div>
                <p className="mt-1.5 text-sm leading-snug">{tr(lang, ("tut" + tut) as Key)}</p>
                <div className="mt-3 flex items-center justify-between gap-3">
                  <div className="flex gap-1.5">{[0, 1, 2, 3, 4].map((i) => <i key={i} className={`size-2 rounded-full ${i === tut ? "bg-green" : "bg-line"}`} />)}</div>
                  <div className="flex gap-2">
                    {tut < 4 && <button className="btn btn-line" onClick={finishTut}>{tr(lang, "tutSkip")}</button>}
                    <button className="btn" onClick={() => (tut < 4 ? setTut(tut + 1) : finishTut())}>{tr(lang, tut < 4 ? "tutNext" : "tutDoneBtn")}</button>
                  </div>
                </div>
              </div>
            </div>
          )}
        </>
      )}

      <div aria-live="polite" className="pointer-events-none absolute left-1/2 top-3 z-20 w-max max-w-[min(26rem,90vw)] -translate-x-1/2">
        {offline && <p className="mb-2 rounded-md bg-red px-4 py-2 text-sm font-semibold text-white">{tr(lang, "offlineMsg")}</p>}
        {toast && <p key={toast.id} className={`toast rounded-md px-4 py-2.5 text-sm font-semibold shadow-[0_2px_10px_rgba(0,0,0,.25)] ${toast.bad ? "bg-red text-white" : "bg-yellow text-ink"}`}>{toast.text}</p>}
      </div>
    </main>
  );
}

function Gauge({ name, v, text }: { name: string; v: number; text: string }) {
  return (
    <span className="w-14 text-[11px] sm:w-28 sm:text-sm">
      <span className="flex flex-wrap justify-between"><span className="text-white/75">{name}</span><span>{text}</span></span>
      <span className="mt-1 block h-1.5 overflow-hidden rounded-sm bg-white/25"><i className="block h-full" style={{ width: v * 100 + "%", background: v < 0.2 ? "#ff7a63" : "#ffcc1f" }} /></span>
    </span>
  );
}


function Start({ load, fatal, onEnter, lang, onLang }: { load: { p: number; text: string }; fatal: string; onEnter: (c: string, r: string) => Promise<void>; lang: Lang; onLang: (l: Lang) => void }) {
  const [saved, setSaved] = useState(false), [company, setCompany] = useState(""), [room, setRoom] = useState(""), [err, setErr] = useState(""), [wait, setWait] = useState(false);
  useEffect(() => {
    // значения доступны только в браузере
    const t = setTimeout(() => {
      const sv = readSave();
      setSaved(!!localStorage.getItem(KEY) || !!sv?.state);
      if (sv?.state?.company) setCompany(sv.state.company);
      setRoom(new URLSearchParams(location.search).get("room")?.slice(0, 8) ?? "");
    }, 0);
    return () => clearTimeout(t);
  }, []);
  const freshCompany = () => {
    try { localStorage.removeItem(KEY); localStorage.removeItem(SAVE_KEY); } catch { /* noop */ }
    setSaved(false); setCompany(""); setErr("");
  };
  const ready = load.p >= 1;
  const go = async (e: React.FormEvent) => {
    e.preventDefault();
    setErr(""); setWait(true);
    try { await onEnter(company, room); } catch (x) { setErr(x instanceof Error ? x.message : tr(lang, "noServer")); setWait(false); }
  };
  return (
    <div className="absolute inset-0 flex items-end p-3 sm:items-center sm:p-10">
      <form onSubmit={go} className="w-full max-w-[25rem]">
        <div className="sign bg-green px-7 pb-6 pt-6">
          <div className="flex items-start justify-between gap-3">
            <h1 className="font-plate text-4xl font-semibold leading-none sm:text-5xl">{tr(lang, "startTitle")}</h1>
            <select value={lang} onChange={(e) => onLang(e.target.value as Lang)} aria-label={tr(lang, "langLabel")} title={tr(lang, "langLabel")}
              className="shrink-0 rounded-md bg-white/90 px-2 py-1.5 text-sm font-semibold text-ink shadow">
              {LANGS.map((l) => <option key={l.code} value={l.code}>{l.native}</option>)}
            </select>
          </div>
          <p className="mt-3 leading-snug">{tr(lang, "startIntro")}</p>
        </div>
        <div className="mx-auto h-3 w-[70%] border-x-[10px] border-[#8f989b]" />
        <div className="rounded-[10px] bg-paper p-5">
          {fatal ? <p className="text-red">{fatal}</p> : (
            <>
              <label className="block text-sm font-medium">{tr(lang, "startCompany")}<input className="field mt-1" maxLength={22} value={company} onChange={(e) => setCompany(e.target.value)} placeholder={tr(lang, "startCompanyPh")} autoComplete="off" /></label>
              <label className="mt-3 block text-sm font-medium first:mt-0">{tr(lang, "startRoom")}<input className="field mt-1 uppercase placeholder:normal-case" maxLength={8} value={room} onChange={(e) => setRoom(e.target.value)} placeholder={tr(lang, "startRoomPh")} /></label>
              {err && <p className="mt-2 text-sm text-red" role="alert">{err}</p>}
              <button className="btn mt-4 !min-h-12 w-full !text-base" disabled={!ready || wait}>{!ready ? load.text || tr(lang, "loadWorld") : wait ? tr(lang, "enteringBtn") : saved ? tr(lang, "continueBtn") : tr(lang, "startBtn")}</button>
              {!ready && <div className="bar mt-3" role="progressbar" aria-valuenow={Math.round(load.p * 100)} aria-valuemin={0} aria-valuemax={100}><i style={{ width: load.p * 100 + "%" }} /></div>}
              {saved && <button type="button" className="btn btn-line mt-3 w-full" onClick={freshCompany}>{tr(lang, "startNewCompany")}</button>}
            </>
          )}
        </div>
      </form>
    </div>
  );
}
