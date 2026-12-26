"use client";

import { useCallback, useEffect, useRef, useState, type PointerEvent as RPE } from "react";
import type { Engine, Hud, Mode, Pick3D } from "@/game/engine";
import { sfx } from "@/game/sound";
import { CLASS_NAME, MODELS } from "@/game/catalog";
import { levelOf, passiveRate, truckStats, xpFor, type Action, type GameState } from "@/game/rules";
import { SEAT_COLOR, cargoById, siteById } from "@/game/world";
import { Base, Dealer, Drivers, Garage, Orders, Players, Roblox } from "./Panels";
import Minimap from "./Minimap";
import { rub, short, tons, type PublicPlayer } from "./ui";

type Tab = "orders" | "dealer" | "garage" | "drivers" | "base" | "players" | "roblox";
const TABS: [Tab, string][] = [["orders", "Заказы"], ["dealer", "Автосалон"], ["garage", "Гараж"], ["drivers", "Водители"], ["base", "База"], ["players", "Игроки"], ["roblox", "Roblox"]];
const KEY = "cargo.token";

const post = async (url: string, body: unknown) => {
  const r = await fetch(url, { method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify(body) });
  return { status: r.status, data: await r.json() };
};

function goal(s: GameState): string {
  if (!s.job && s.stats.own === 0) return "Откройте «Заказы» и возьмите первый рейс";
  if (s.job?.stage === "pickup") return "Следуйте по жёлтым стрелкам на погрузку";
  if (s.job) return "Доставьте груз по жёлтым стрелкам";
  if (s.fleet.length < 2) return "Накопите на вторую машину для водителя";
  if (!s.staff.length) return "Наймите первого водителя";
  if (!s.fleet.some((t) => t.driver)) return "Назначьте водителю машину";
  if (s.staff.length < 5) return `Соберите штат из 5 водителей: сейчас ${s.staff.length}`;
  if (s.staff.length < 24) return "Компания работает без вас. Расширяйте офис и гараж";
  return "Вы построили крупнейшую компанию края";
}

export default function Game() {
  const canvas = useRef<HTMLCanvasElement>(null), engine = useRef<Engine | null>(null);
  const [load, setLoad] = useState({ p: 0, text: "Загружаем мир" }), [fatal, setFatal] = useState("");
  const [state, setState] = useState<GameState | null>(null), [players, setPlayers] = useState<PublicPlayer[]>([]);
  const [room, setRoom] = useState(""), [tab, setTab] = useState<Tab | null>(null), [mode, setModeS] = useState<Mode>("drive");
  const [hud, setHud] = useState<Hud | null>(null), [busy, setBusy] = useState(false), [working, setWorking] = useState(false);
  const [toast, setToast] = useState<{ text: string; bad?: boolean; id: number } | null>(null), [offline, setOffline] = useState(false);
  const [muted, setMuted] = useState(sfx.muted);
  const toggleMute = useCallback(() => { setMuted((m) => { sfx.setMuted(!m); return !m; }); }, []);
  const [picked, setPicked] = useState(0), [card, setCard] = useState<Pick3D | null>(null), [clock, setClock] = useState(0);
  const token = useRef(""), meId = useRef(""), lastNow = useRef(0), stateRef = useRef<GameState | null>(null), hudRef = useRef<Hud | null>(null), busyRef = useRef(false);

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
  }, []);

  const soundFor = (text: string) => {
    if (text.includes("Оплата")) sfx.cash();
    else if (text.includes("Груз на борту")) sfx.pickup();
    else if (text.includes("Продано") || text.includes("стоит на вашей базе")) sfx.buy();
    else if (text.includes("Заказ принят")) sfx.confirm();
    else sfx.click();
  };
  const act = useCallback(async (a: Action) => {
    if (busyRef.current) return false;
    busyRef.current = true;
    setBusy(true);
    try {
      const { data } = await post("/api/action", { token: token.current, action: a });
      if (data.state) accept(data.state, data.now);
      if (data.error) { say(data.error, true); sfx.denied(); }
      else if (data.ok) { say(data.ok); soundFor(data.ok); }
      return !data.error;
    } catch {
      sfx.denied();
      say("Нет связи с сервером. Попробуйте ещё раз", true);
      return false;
    } finally { busyRef.current = false; setBusy(false); }
  }, [accept, say]);

  const setMode = useCallback((m: Mode) => { setModeS(m); engine.current?.setMode(m); }, []);

  const interact = useCallback(() => {
    const e = engine.current, s = stateRef.current, h = hudRef.current;
    if (!e || !s?.job || !h?.atStop || e.busy) return;
    const loading = s.job.stage === "pickup";
    setWorking(true);
    e.playLoad(loading, async () => { await act({ type: loading ? "pickup" : "deliver", x: e.drive.x, z: e.drive.z }); setWorking(false); });
  }, [act]);
  const interactRef = useRef(interact);
  useEffect(() => { interactRef.current = interact; }, [interact]);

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
          onInteract: () => interactRef.current(),
        });
        engine.current = e;
        (window as unknown as { __engine: Engine }).__engine = e;
        e.controls.target.set(-560, 6, 300);
        e.camera.position.set(-470, 62, 418);
        e.mode = "base";
        e.controls.autoRotate = true;
        e.controls.autoRotateSpeed = 0.25;
        await e.build((p, text) => !dead && setLoad({ p, text }));
      } catch (err) {
        console.error(err);
        if (!dead) setFatal("Не удалось запустить 3D. Включите аппаратное ускорение в браузере или откройте игру в другом браузере.");
      }
    })();
    return () => { dead = true; e?.dispose(); engine.current = null; };
  }, []);

  const enter = useCallback(async (company: string, code: string) => {
    const saved = localStorage.getItem(KEY) ?? undefined;
    const { data } = await post("/api/join", { token: saved, company, room: code || undefined });
    if (data.error) throw new Error(data.error);
    token.current = data.token; meId.current = data.id; localStorage.setItem(KEY, data.token);
    setRoom(data.room);
    history.replaceState(null, "", "/?room=" + data.room);
    accept(data.state, data.now, data.pose);
    engine.current?.setPlayers([]);
    setMode("drive");
    if (data.state.stats.own === 0 && window.innerWidth > 760) setTab("orders");
  }, [accept, setMode]);

  const joined = !!state;
  useEffect(() => {
    if (!joined) return;
    let busySync = false, fails = 0;
    const t = setInterval(async () => {
      const e = engine.current;
      if (!e || busySync) return;
      busySync = true;
      const meters = e.meters, hits = e.hits, d = e.drive;
      try {
        const { status, data } = await post("/api/sync", { token: token.current, pose: { x: d.x, z: d.z, h: d.h, v: d.v }, meters, hits });
        if (status === 200) {
          e.meters -= meters; e.hits -= hits; fails = 0;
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
  const truck = s?.fleet.find((t) => t.uid === s.active), st = truck ? truckStats(truck) : null;
  const rate = s ? Math.max(0, passiveRate(s)) : 0;
  const pos = { x: hud?.x ?? 0, z: hud?.z ?? 0 };
  const job = s?.job;
  const left = job?.stage === "deliver" && job.loaded ? Math.round(job.offer.limit - (clock - job.loaded) / 1000) : null;
  const goHome = () => {
    const e = engine.current;
    if (!e) return;
    if (job?.stage === "deliver") { e.unstick(); say("Тягач вытащил вас на дорогу"); } else { e.toBase(); say("Машина на базе"); }
    setMode("drive");
  };

  return (
    <main className="fixed inset-0 overflow-hidden">
      <div className="absolute inset-0"><canvas ref={canvas} className="touch block size-full" aria-label="Карта игры" /></div>

      {!s && <Start load={load} fatal={fatal} onEnter={enter} />}

      {s && truck && st && (
        <>
          <header className="sign absolute left-2 top-2 w-[min(15.5rem,calc(100vw-8.25rem))] bg-green px-4 py-3 sm:left-4 sm:top-4 sm:w-[22rem]">
            <div className="flex items-baseline justify-between gap-2">
              <h1 className="font-plate min-w-0 truncate text-base font-semibold sm:text-lg">{s.company}</h1>
              <span className="shrink-0 text-xs sm:text-sm">Уровень {lvl}</span>
            </div>
            <p className="font-plate mt-0.5 text-xl font-semibold leading-tight sm:text-3xl">{short(s.money)}</p>
            <div className="mt-1.5 h-1.5 overflow-hidden rounded-sm bg-green-d" title={`Опыт: ${s.xp} из ${next}`}><i className="block h-full bg-white" style={{ width: Math.min(100, ((s.xp - from) / (next - from)) * 100) + "%" }} /></div>
            <p className="mt-2 hidden text-sm leading-snug sm:block">{goal(s)}</p>
            {rate > 0 && <p className="mt-1 text-xs sm:text-sm">Водители приносят около {rub(rate)}/мин</p>}
          </header>

          <div className="absolute right-2 top-2 flex w-24 flex-col items-end gap-2 sm:right-4 sm:top-4 sm:w-60">
            <Minimap engine={engine} onClick={() => setMode(mode === "map" ? "drive" : "map")} />
            <div className="flex overflow-hidden rounded-md bg-paper shadow-[0_2px_8px_rgba(0,0,0,.2)]" role="group" aria-label="Камера">
              {([["drive", "Руль"], ["base", "База"], ["map", "Карта"]] as [Mode, string][]).map(([m, n]) => (
                <button key={m} aria-pressed={mode === m} onClick={() => setMode(m)} className={`px-1.5 py-2 text-[11px] font-semibold sm:px-3 sm:text-sm ${mode === m ? "bg-ink text-white" : "hover:bg-[#e1e5e0]"}`}>{n}</button>
              ))}
            </div>
            <button onClick={toggleMute} className="rounded-md bg-paper px-3 py-1.5 text-sm font-semibold shadow-[0_2px_8px_rgba(0,0,0,.2)]" aria-label="Включить или выключить звук">{muted ? "🔇 Без звука" : "🔊 Звук"}</button>
          </div>

          {job && (
            <section className={`absolute left-2 top-[7.75rem] w-[min(15.5rem,calc(100vw-8.25rem))] rounded-lg bg-paper px-3 py-2.5 shadow-[0_2px_8px_rgba(0,0,0,.2)] sm:left-auto sm:right-4 sm:top-[16.5rem] sm:w-60 ${tab ? "max-sm:hidden" : ""}`}>
              <p className="text-sm text-mute">{job.stage === "pickup" ? "Погрузка" : "Доставка"}</p>
              <b className="block font-semibold leading-snug">{siteById(job.stage === "pickup" ? job.offer.from : job.offer.to).name}</b>
              <p className="mt-1 text-sm">{cargoById(job.offer.cargo).name}, {tons(job.offer.mass)}, {rub(job.offer.pay)}</p>
              <p className="text-sm">
                {hud?.dist != null && `${hud.dist < 950 ? Math.round(hud.dist / 10) * 10 + " м" : (hud.dist / 1000).toFixed(1).replace(".", ",") + " км"}`}
                {left !== null && (left > 0 ? <span>, бонус ещё {Math.floor(left / 60)}:{String(left % 60).padStart(2, "0")}</span> : <span className="text-mute">, без бонуса</span>)}
              </p>
              <button className="mt-1 text-sm text-red underline underline-offset-2" disabled={busy || working} onClick={() => act({ type: "cancel" })}>Отказаться</button>
            </section>
          )}

          {mode === "drive" && !tab && <TouchPad engine={engine} />}

          <div className={`pointer-events-none absolute bottom-[4.25rem] left-1/2 -translate-x-1/2 flex-col items-center gap-2 sm:bottom-20 ${tab ? "hidden lg:flex" : "flex"}`}>
            {hud?.atStop && job && mode === "drive" && (
              <button className="btn pointer-events-auto !min-h-12 !px-6 !text-lg shadow-[0_2px_10px_rgba(0,0,0,.3)]" disabled={working || busy} onClick={interact}>
                {working ? (job.stage === "pickup" ? "Грузим…" : "Разгружаем…") : (job.stage === "pickup" ? "Загрузить (E)" : "Разгрузить (E)")}
              </button>
            )}
            {mode === "drive" && !job && (hud?.fuel || truck.fuel < st.tank * 0.2) && truck.fuel < st.tank * 0.9 && (
              <button className="btn pointer-events-auto" disabled={busy} onClick={() => act({ type: "refuel", uid: truck.uid, ...pos })}>{hud?.fuel ? "Заправить" : "Вызвать заправщик (дороже)"}</button>
            )}
            {mode === "drive" && job && truck.fuel < st.tank * 0.15 && (
              <button className="btn pointer-events-auto" disabled={busy} onClick={() => act({ type: "refuel", uid: truck.uid, ...pos })}>Мало топлива: заправить</button>
            )}
            {mode === "drive" && (
              <div className="pointer-events-auto flex items-center gap-3 rounded-lg bg-ink px-3 py-2 text-white sm:gap-5 sm:px-5">
                <span className="font-plate w-16 text-right text-2xl font-semibold leading-none sm:w-20 sm:text-3xl">{Math.round(hud?.speed ?? 0)}<small className="block text-[11px] font-normal text-white/75">км/ч</small></span>
                <Gauge name="Топливо" v={truck.fuel / st.tank} text={Math.round(truck.fuel) + " л"} />
                <Gauge name="Машина" v={truck.cond / 100} text={Math.round(truck.cond) + "%"} />
                <button className="whitespace-nowrap rounded-md px-2 py-1.5 text-xs font-semibold ring-1 ring-white/50 hover:bg-white/15 sm:text-sm" onClick={goHome} disabled={working}>{job?.stage === "deliver" ? "На дорогу" : "На базу"}</button>
              </div>
            )}
            {mode === "drive" && !tab && s.stats.own === 0 && <p className="hidden w-max max-w-[90vw] rounded-md bg-paper px-3 py-1.5 text-sm sm:block">WASD: езда, пробел: тормоз, E: погрузка, B: клаксон, мышь: камера. Щёлкните любую машину, чтобы узнать модель.</p>}
          </div>

          {tab && (
            <section className="absolute inset-x-0 bottom-[3.5rem] top-[32%] flex flex-col bg-paper shadow-[0_2px_16px_rgba(0,0,0,.25)] max-sm:rounded-t-xl sm:inset-x-auto sm:bottom-20 sm:left-4 sm:top-[12.25rem] sm:w-[22rem] sm:rounded-lg" aria-label={TABS.find((t) => t[0] === tab)![1]}>
              <div className="flex items-center justify-between px-4 pb-2 pt-3">
                <h2 className="font-plate text-xl font-semibold">{TABS.find((t) => t[0] === tab)![1]}</h2>
                <button className="rounded-md px-2 py-1 text-sm font-semibold hover:bg-[#e1e5e0]" onClick={() => setTab(null)}>Закрыть</button>
              </div>
              <div className="scroll min-h-0 flex-1 px-4 pb-4">
                {tab === "orders" && <Orders s={s} act={act} busy={busy} pos={pos} />}
                {tab === "dealer" && <Dealer s={s} act={act} busy={busy} pos={pos} picked={picked} onPicked={setPicked} />}
                {tab === "garage" && <Garage s={s} act={act} busy={busy} pos={pos} onFocus={(u) => { setModeS("map"); engine.current?.focusTruck(u); }} />}
                {tab === "drivers" && <Drivers s={s} act={act} busy={busy} pos={pos} />}
                {tab === "base" && <Base s={s} act={act} busy={busy} pos={pos} />}
                {tab === "players" && <Players s={s} players={players} room={room} seatColor={SEAT_COLOR} />}
                {tab === "roblox" && <Roblox />}
              </div>
            </section>
          )}

          {card && (
            <aside className="absolute bottom-20 right-4 hidden w-60 rounded-lg bg-paper p-3 shadow-[0_2px_8px_rgba(0,0,0,.2)] sm:block">
              <b className="font-semibold">{MODELS[card.model].name}</b>
              <p className="text-sm text-mute">{MODELS[card.model].body.name}, {CLASS_NAME[MODELS[card.model].body.cls].toLowerCase()}</p>
              <p className="text-sm">{card.owner ? `Владелец: ${card.owner}` : `${tons(MODELS[card.model].cap)}, ${short(MODELS[card.model].price)}`}</p>
              <div className="mt-2 flex gap-2">
                <button className="btn flex-1" onClick={() => { setPicked(card.model); setTab("dealer"); setCard(null); }}>В автосалон</button>
                <button className="btn btn-line" onClick={() => setCard(null)}>Скрыть</button>
              </div>
            </aside>
          )}

          <nav className="absolute inset-x-0 bottom-0 flex overflow-x-auto bg-paper [scrollbar-width:none] sm:inset-x-auto sm:bottom-4 sm:left-1/2 sm:-translate-x-1/2 sm:rounded-lg sm:shadow-[0_2px_8px_rgba(0,0,0,.25)]" aria-label="Разделы">
            {TABS.map(([k, n]) => (
              <button key={k} aria-pressed={tab === k} onClick={() => { setTab(tab === k ? null : k); if (k === "base" && tab !== k) setMode("base"); }} className={`min-h-14 shrink-0 px-3.5 text-sm font-semibold sm:min-h-12 sm:px-4 ${tab === k ? "bg-ink text-white" : "hover:bg-[#e1e5e0]"}`}>{n}</button>
            ))}
          </nav>
        </>
      )}

      <div aria-live="polite" className="pointer-events-none absolute left-1/2 top-3 z-20 w-max max-w-[min(26rem,90vw)] -translate-x-1/2">
        {offline && <p className="mb-2 rounded-md bg-red px-4 py-2 text-sm font-semibold text-white">Связь потеряна. Пробуем подключиться снова</p>}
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

function TouchPad({ engine }: { engine: React.RefObject<Engine | null> }) {
  const hold = (on: (e: Engine) => void, off: (e: Engine) => void) => ({
    onPointerDown: (e: RPE<HTMLButtonElement>) => { e.currentTarget.setPointerCapture(e.pointerId); if (engine.current) on(engine.current); },
    onPointerUp: () => engine.current && off(engine.current),
    onPointerCancel: () => engine.current && off(engine.current),
    onContextMenu: (e: React.MouseEvent) => e.preventDefault(),
  });
  const cls = "touch size-16 rounded-lg bg-paper/90 text-sm font-semibold active:bg-yellow";
  return (
    <div className="pointer-events-none absolute inset-x-3 bottom-36 hidden justify-between [&_button]:pointer-events-auto [@media(pointer:coarse)]:flex">
      <div className="flex items-end gap-2">
        <button className={cls} aria-label="Налево" {...hold((e) => (e.input.steer = 1), (e) => (e.input.steer = 0))}>◀</button>
        <button className={cls} aria-label="Направо" {...hold((e) => (e.input.steer = -1), (e) => (e.input.steer = 0))}>▶</button>
      </div>
      <div className="flex items-end gap-2">
        <button className={cls} aria-label="Клаксон" onPointerDown={() => sfx.horn(true)} onPointerUp={() => sfx.horn(false)} onPointerLeave={() => sfx.horn(false)}>📣</button>
        <button className={cls} {...hold((e) => (e.input.gas = -1), (e) => (e.input.gas = 0))}>Назад</button>
        <button className={cls + " !h-24"} {...hold((e) => (e.input.gas = 1), (e) => (e.input.gas = 0))}>Газ</button>
      </div>
    </div>
  );
}

function Start({ load, fatal, onEnter }: { load: { p: number; text: string }; fatal: string; onEnter: (c: string, r: string) => Promise<void> }) {
  const [saved, setSaved] = useState(false), [company, setCompany] = useState(""), [room, setRoom] = useState(""), [err, setErr] = useState(""), [wait, setWait] = useState(false);
  useEffect(() => {
    // значения доступны только в браузере
    const t = setTimeout(() => { setSaved(!!localStorage.getItem(KEY)); setRoom(new URLSearchParams(location.search).get("room")?.slice(0, 8) ?? ""); }, 0);
    return () => clearTimeout(t);
  }, []);
  const ready = load.p >= 1;
  const go = async (e: React.FormEvent) => {
    e.preventDefault();
    setErr(""); setWait(true);
    try { await onEnter(company, room); } catch (x) { setErr(x instanceof Error ? x.message : "Нет связи с сервером"); setWait(false); }
  };
  return (
    <div className="absolute inset-0 flex items-end p-3 sm:items-center sm:p-10">
      <form onSubmit={go} className="w-full max-w-[25rem]">
        <div className="sign bg-green px-7 pb-6 pt-6">
          <h1 className="font-plate text-4xl font-semibold leading-none sm:text-5xl">Грузовой край</h1>
          <p className="mt-3 leading-snug">Возите грузы между пятью городами, копите на машины и нанимайте водителей, пока компания не начнёт работать без вас.</p>
        </div>
        <div className="mx-auto h-3 w-[70%] border-x-[10px] border-[#8f989b]" />
        <div className="rounded-[10px] bg-paper p-5">
          {fatal ? <p className="text-red">{fatal}</p> : (
            <>
              {!saved && <label className="block text-sm font-medium">Название компании<input className="field mt-1" maxLength={22} value={company} onChange={(e) => setCompany(e.target.value)} placeholder="Например, Северный путь" /></label>}
              <label className="mt-3 block text-sm font-medium first:mt-0">Код комнаты, если играете с друзьями<input className="field mt-1 uppercase placeholder:normal-case" maxLength={8} value={room} onChange={(e) => setRoom(e.target.value)} placeholder="Можно не заполнять" /></label>
              {err && <p className="mt-2 text-sm text-red" role="alert">{err}</p>}
              <button className="btn mt-4 !min-h-12 w-full !text-base" disabled={!ready || wait}>{!ready ? load.text : wait ? "Входим…" : saved ? "Продолжить игру" : "Открыть компанию"}</button>
              {!ready && <div className="bar mt-3" role="progressbar" aria-valuenow={Math.round(load.p * 100)} aria-valuemin={0} aria-valuemax={100}><i style={{ width: load.p * 100 + "%" }} /></div>}
            </>
          )}
        </div>
      </form>
    </div>
  );
}
