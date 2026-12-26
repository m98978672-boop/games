"use client";

import { useEffect, useMemo, useRef, useState } from "react";
import { BODIES, BRANDS, CLASS_NAME, MODELS, type CargoClass } from "@/game/catalog";
import {
  BASE_INFO, GARAGE_SLOTS, MAX_LEVEL, OFFICE_SLOTS, UP_INFO, atFuel, atService, baseCost, fuelPrice, hireCost, hotCargo, levelOf, passiveRate, repairPrice, sellPrice, truckStats, upCost,
  type BaseKey, type Truck, type UpKey,
} from "@/game/rules";
import { CITIES, cargoById, siteById, stopName, tripKm } from "@/game/world";
import { cargoName, className, fmtNum, pluralWord, t as tt, type Key, type Lang } from "@/game/i18n";
import { thumbURL } from "@/game/preview2d";
import type { Preview } from "@/game/engine";
import { rub, short, tons, type PanelProps, type PublicPlayer } from "./ui";

const Skill = ({ n, lang }: { n: number; lang: Lang }) => <span className="text-mute">{tt(lang, "drSkill", { n })}</span>;

export function Orders({ s, act, busy, lang }: PanelProps) {
  const jobTruck = s.job ? s.fleet.find((q) => q.uid === s.job!.uid) : undefined;
  const free = s.fleet.filter((q) => !q.driver && !q.trip);
  const fitFor = (o: (typeof s.offers)[number]) => {
    const want = cargoById(o.cargo).cls;
    return free.find((q) => { const st = truckStats(q); return st.cls === want && st.cap >= o.mass; });
  };
  return (
    <div>
      <p className="mb-3 text-sm text-mute">
        {jobTruck
          ? tt(lang, "ordDriving", { name: MODELS[jobTruck.model].name, cls: className(lang, truckStats(jobTruck).cls).toLowerCase(), cap: tons(truckStats(jobTruck).cap, lang) })
          : tt(lang, "ordAuto")}
      </p>
      <p className="mb-3 text-sm text-mute">{tt(lang, "repLine", { n: Math.round(s.rep ?? 50) })} · {tt(lang, "demandHot", { cargo: cargoName(lang, hotCargo(Date.now())) })}</p>
      {s.job && <p className="mb-3 rounded-md bg-yellow/30 px-3 py-2 text-sm">{tt(lang, "ordFinishFirst")}</p>}
      <ul className="divide-y divide-line border-y border-line">
        {s.offers.map((o) => {
          const c = cargoById(o.cargo), a = siteById(o.from), b = siteById(o.to);
          const fit = fitFor(o);
          const why = fit ? "" : !free.length ? tt(lang, "rNoFreeTruck") : (() => { const st0 = truckStats(free[0]); return st0.cls !== c.cls ? tt(lang, "ordNeedBody", { cls: className(lang, c.cls).toLowerCase() }) : tt(lang, "ordTooHeavy"); })();
          return (
            <li key={o.id} className="py-3">
              <div className="flex items-baseline justify-between gap-3">
                <b className="font-semibold">{cargoName(lang, o.cargo)}, {tons(o.mass, lang)}</b>
                <b className="shrink-0 font-semibold">{rub(o.pay, lang)}</b>
              </div>
              <p className="mt-1 text-sm leading-snug">
                {a.name}, {CITIES[a.city].name}
                <br />→ {b.name}, {CITIES[b.city].name}
              </p>
              <div className="mt-2 flex items-center justify-between gap-3">
                <span className="text-sm text-mute">
                  {tt(lang, "ordKmBonus", { km: fmtNum(lang, tripKm(o.from, o.to), 1), t: `${Math.floor(o.limit / 60)}:${String(o.limit % 60).padStart(2, "0")}` })}
                  {o.fragile && <span className="text-red">{tt(lang, "ordFragile")}</span>}{o.chain && o.chain > 1 && <span className="font-semibold"> · {tt(lang, "ordChain", { n: o.chain })}</span>}{tripKm(o.from, o.to) > 650 && <span className="font-semibold"> · {tt(lang, "ordLong")}</span>}
                </span>
                {why ? <span className="text-right text-sm text-mute">{why}</span> : <button className="btn" disabled={busy || !!s.job} onClick={() => act({ type: "accept", id: o.id })}>{tt(lang, "ordTake")}</button>}
              </div>
            </li>
          );
        })}
      </ul>
      <button className="btn btn-line mt-3 w-full" disabled={busy} onClick={() => act({ type: "refresh" })}>{tt(lang, "ordRefresh", { price: rub(300, lang) })}</button>
    </div>
  );
}

function VehicleView({ id }: { id: number }) {
  const safeId = MODELS[id] ? id : 0;
  const ref = useRef<HTMLCanvasElement>(null), view = useRef<Preview | null>(null), want = useRef(safeId);
  useEffect(() => {
    let dead = false;
    import("@/game/engine").then(({ Preview }) => {
      if (dead || !ref.current) return;
      view.current = new Preview(ref.current);
      view.current.show(want.current);
    });
    return () => { dead = true; view.current?.dispose(); view.current = null; };
  }, []);
  useEffect(() => { want.current = safeId; view.current?.show(safeId); }, [safeId]);
  return <canvas ref={ref} className="touch block h-44 w-full cursor-grab sm:h-52" aria-label={MODELS[safeId].name} />;
}

function StatBar({ label, v, text }: { label: string; v: number; text: string }) {
  return (
    <div>
      <div className="flex items-baseline justify-between text-xs"><span className="text-mute">{label}</span><b className="font-semibold">{text}</b></div>
      <div className="bar mt-0.5"><i style={{ width: `${Math.max(4, Math.min(100, v * 100))}%` }} /></div>
    </div>
  );
}

export function Dealer({ s, act, busy, picked, onPicked, lang }: PanelProps & { picked: number; onPicked: (n: number) => void }) {
  const lvl = levelOf(s.xp);
  const [cls, setCls] = useState(""), [brand, setBrand] = useState(""), [q, setQ] = useState(""), [can, setCan] = useState(false), [n, setN] = useState(40), [sort, setSort] = useState("priceAsc");
  type M = (typeof MODELS)[number];
  const sorts: Record<string, (a: M, b: M) => number> = {
    priceAsc: (a, b) => a.price - b.price, priceDesc: (a, b) => b.price - a.price,
    cap: (a, b) => b.cap - a.cap, speed: (a, b) => b.kmh - a.kmh, level: (a, b) => a.level - b.level || a.price - b.price,
  };
  const list = useMemo(() => {
    const w = q.trim().toLowerCase();
    return MODELS.filter((m) => (!cls || m.body.cls === cls) && (!brand || m.brand.name === brand) && (!can || (m.price <= s.money && m.level <= lvl)) && (!w || (m.name + " " + m.body.name).toLowerCase().includes(w))).sort(sorts[sort] ?? sorts.priceAsc);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [cls, brand, q, can, s.money, lvl, sort]);
  const pickedSafe = MODELS[picked] ? picked : 0;
  const m = MODELS[pickedSafe], full = s.fleet.length >= GARAGE_SLOTS[s.base.garage];
  const why = m.level > lvl ? tt(lang, "dNeedLevel", { n: m.level }) : m.price > s.money ? tt(lang, "dNotEnough", { sum: rub(m.price - s.money, lang) }) : full ? tt(lang, "dGarageFull") : "";
  const chip = (active: boolean) => `shrink-0 rounded-full px-2.5 py-1 text-xs font-semibold ring-1 ring-line transition ${active ? "bg-ink text-white" : "bg-white hover:bg-[#e6eae5]"}`;
  return (
    <div>
      {/* герой-карточка выбранной модели */}
      <div className="overflow-hidden rounded-xl shadow-[0_2px_10px_rgba(0,0,0,.18)] ring-1 ring-black/10">
        <div className="relative" style={{ background: "linear-gradient(165deg,#d7e6dd 0%,#a9c3b2 55%,#8fb3a4 100%)" }}>
          <VehicleView id={pickedSafe} />
          <span className="font-plate absolute right-2 top-2 rounded-full bg-ink/85 px-2.5 py-1 text-sm font-semibold text-white">{rub(m.price, lang)}</span>
          {m.level > lvl && <span className="absolute left-2 top-2 rounded-full bg-amber-200/95 px-2.5 py-1 text-xs font-bold text-amber-900">🔒 {tt(lang, "dLvlBadge", { n: m.level })}</span>}
          <div className="pointer-events-none absolute bottom-2 left-3">
            <b className="font-plate text-lg font-semibold leading-tight text-ink drop-shadow-[0_1px_0_rgba(255,255,255,.6)]">{m.name}</b>
            <span className="block text-xs font-medium text-ink/70">{m.body.name} · {className(lang, m.body.cls)}</span>
          </div>
        </div>
        <div className="bg-paper p-3">
          <div className="grid grid-cols-2 gap-x-4 gap-y-2 text-sm">
            <StatBar label={tt(lang, "dSpeed")} v={m.kmh / 160} text={`${fmtNum(lang, m.kmh)} ${tt(lang, "kmh")}`} />
            <StatBar label={tt(lang, "dCap")} v={m.cap / 45} text={tons(m.cap, lang)} />
            <StatBar label={tt(lang, "dTank")} v={m.tank / 800} text={`${fmtNum(lang, m.tank)} ${tt(lang, "unitL")}`} />
            <StatBar label={tt(lang, "dLevel")} v={m.level / 12} text={tt(lang, "dLevelFrom", { n: m.level })} />
          </div>
          <button className="btn mt-3 w-full !min-h-11" disabled={busy || !!why} onClick={() => act({ type: "buy", model: pickedSafe })}>{why || tt(lang, "dBuy")}</button>
        </div>
      </div>

      {/* фильтры */}
      <div className="mt-4 flex gap-1.5 overflow-x-auto pb-1 [scrollbar-width:none]">
        <button className={chip(!cls)} onClick={() => { setCls(""); setN(40); }}>{tt(lang, "dAllBodies")}</button>
        {(Object.keys(CLASS_NAME) as CargoClass[]).map((c) => (
          <button key={c} className={chip(cls === c)} onClick={() => { setCls(c); setN(40); }}>{className(lang, c)}</button>
        ))}
      </div>
      <div className="mt-2 grid grid-cols-2 gap-2">
        <select className="field" aria-label={tt(lang, "dBrandAria")} value={brand} onChange={(e) => { setBrand(e.target.value); setN(40); }}>
          <option value="">{tt(lang, "dAllBrands")}</option>
          {BRANDS.map((b) => <option key={b.name}>{b.name}</option>)}
        </select>
        <select className="field" aria-label={tt(lang, "dSort")} value={sort} onChange={(e) => setSort(e.target.value)}>
          <option value="priceAsc">{tt(lang, "sortPriceAsc")}</option>
          <option value="priceDesc">{tt(lang, "sortPriceDesc")}</option>
          <option value="cap">{tt(lang, "sortCap")}</option>
          <option value="speed">{tt(lang, "sortSpeed")}</option>
          <option value="level">{tt(lang, "sortLevel")}</option>
        </select>
        <input className="field col-span-2" placeholder={tt(lang, "dSearchPh")} aria-label={tt(lang, "dSearchAria")} value={q} onChange={(e) => setQ(e.target.value)} />
      </div>
      <label className="mt-2 flex items-center gap-2 text-sm"><input type="checkbox" className="size-4 accent-green" checked={can} onChange={(e) => setCan(e.target.checked)} />{tt(lang, "dCanBuy")}</label>
      <p className="mt-2 text-sm text-mute">{list.length ? tt(lang, "dFound", { n: list.length, total: BODIES.length * BRANDS.length }) : tt(lang, "dNoneFound")}</p>

      {/* сетка карточек с миниатюрами */}
      <div className="mt-2 grid grid-cols-2 gap-2">
        {list.slice(0, n).map((x) => (
          <button key={x.id} onClick={(e) => { onPicked(x.id); e.currentTarget.closest(".scroll")?.scrollTo({ top: 0, behavior: "smooth" }); }}
            className={`overflow-hidden rounded-lg text-left transition ${x.id === pickedSafe ? "bg-[#e9f1ea] shadow-[0_2px_8px_rgba(0,0,0,.15)] ring-2 ring-green" : "bg-white ring-1 ring-line hover:shadow-[0_2px_8px_rgba(0,0,0,.12)]"}`}>
            <img src={thumbURL(x.id)} alt={x.name} loading="lazy" className="aspect-[7/4] w-full object-contain" style={{ background: "linear-gradient(160deg,#dfe9e1,#b7cdc0)" }} />
            <span className="block p-2">
              <span className="block truncate text-sm font-medium">{x.name}</span>
              <span className="block truncate text-xs text-mute">{x.body.name} · {tons(x.cap, lang)}</span>
              <span className="mt-1 flex items-center justify-between gap-1">
                <b className="text-sm font-semibold">{short(x.price, lang)}</b>
                {x.level > lvl
                  ? <span className="rounded bg-amber-100 px-1.5 py-0.5 text-[11px] font-bold text-amber-900">🔒{x.level}</span>
                  : <i className="size-3.5 shrink-0 rounded-[3px] ring-1 ring-black/20" style={{ background: "#" + x.color.toString(16).padStart(6, "0") }} />}
              </span>
            </span>
          </button>
        ))}
      </div>
      {list.length > n && <button className="btn btn-line mt-3 w-full" onClick={() => setN(n + 60)}>{tt(lang, "dShowMore")}</button>}
    </div>
  );
}

export function UsedMarket({ s, act, busy, lang }: PanelProps) {
  const full = s.fleet.length >= GARAGE_SLOTS[s.base.garage];
  const items = s.used ?? [];
  return (
    <div>
      <p className="text-sm text-mute">{tt(lang, "uNote")}</p>
      {items.length === 0 && <p className="mt-3 text-sm text-mute">{tt(lang, "uEmpty")}</p>}
      <ul className="mt-3 space-y-2">
        {items.map((u) => {
          const m = MODELS[u.model];
          const disc = Math.max(0, Math.round((1 - u.price / m.price) * 100));
          const why = full ? tt(lang, "uGarageFull") : u.price > s.money ? tt(lang, "uNotEnough", { sum: rub(u.price - s.money, lang) }) : "";
          return (
            <li key={u.id} className="flex gap-3 rounded-xl bg-white p-2.5 ring-1 ring-line shadow-[0_1px_4px_rgba(0,0,0,.06)]">
              <img src={thumbURL(u.model)} alt={m.name} loading="lazy" className="h-[4.5rem] w-28 shrink-0 rounded-lg object-cover" style={{ background: "linear-gradient(160deg,#e3d9c8,#c9bda6)" }} />
              <div className="min-w-0 flex-1">
                <div className="flex items-baseline justify-between gap-2">
                  <b className="min-w-0 truncate font-semibold">{m.name}</b>
                  <span className="shrink-0 rounded-full bg-green/15 px-1.5 py-0.5 text-[11px] font-bold text-green-800">−{disc}%</span>
                </div>
                <p className="truncate text-xs text-mute">{m.body.name} · {tt(lang, "uSeller", { name: u.seller })}</p>
                <div className="mt-1">
                  <div className="flex justify-between text-[11px]"><span className="text-mute">{tt(lang, "uCond")}</span><span>{Math.round(u.cond)}%</span></div>
                  <div className="bar"><i style={{ width: u.cond + "%", background: u.cond < 45 ? "var(--color-red)" : u.cond < 65 ? "#e5a823" : undefined }} /></div>
                </div>
                <p className="mt-0.5 text-[11px] text-mute">{tt(lang, "uKm", { n: fmtNum(lang, u.km) })} · {tt(lang, "uNewPrice", { price: rub(m.price, lang) })}</p>
                <div className="mt-1.5 flex items-center justify-between gap-2">
                  <b className="font-plate text-base font-semibold">{rub(u.price, lang)}</b>
                  <button className="btn shrink-0" disabled={busy || !!why} onClick={() => act({ type: "buyUsed", id: u.id })}>{why || tt(lang, "uBuy", { price: rub(u.price, lang) })}</button>
                </div>
              </div>
            </li>
          );
        })}
      </ul>
    </div>
  );
}

export function Garage({ s, act, busy, pos, onFocus, onFollow, lang }: PanelProps & { onFocus: (uid: string) => void; onFollow: (uid: string) => void }) {
  const [open, setOpen] = useState(s.active);
  const home = atService(s, pos.x, pos.z), pump = atFuel(s, pos.x, pos.z);
  const row = (t: Truck) => {
    const m = MODELS[t.model], st = truckStats(t), on = t.uid === s.active, d = s.staff.find((q) => q.id === t.driver);
    const onJob = s.job?.uid === t.uid;
    const need = st.tank - t.fuel, fp = fuelPrice(s) * (onJob && !pump ? 2.2 : 1), rp = Math.round(repairPrice(s, t) * (onJob && !home ? 2 : 1));
    return (
      <li key={t.uid} className="py-3">
        <button className="flex w-full items-baseline justify-between gap-3 text-left" aria-expanded={open === t.uid} onClick={() => setOpen(open === t.uid ? "" : t.uid)}>
          <span><b className="font-semibold">{m.name}</b><span className="block text-sm text-mute">{m.body.name}, {tons(st.cap, lang)}{t.km != null ? ` · ${tt(lang, "gKm", { n: fmtNum(lang, Math.round(t.km)) })}` : ""}</span></span>
          <span className="shrink-0 text-right text-sm">{d ? d.name : onJob ? tt(lang, "gOnJob") : on ? tt(lang, "gYou") : tt(lang, "gFree")}{t.trip && <span className="block text-mute">→ {stopName(t.trip.to)}</span>}</span>
        </button>
        <div className="mt-2 grid grid-cols-2 gap-4 text-sm">
          <div><div className="mb-1 flex justify-between"><span className="text-mute">{tt(lang, "gFuel")}</span>{d ? tt(lang, "gPerTrip") : `${fmtNum(lang, Math.round(t.fuel))} ${tt(lang, "unitL")}`}</div><div className="bar"><i style={{ width: (d ? 100 : (t.fuel / st.tank) * 100) + "%" }} /></div></div>
          <div><div className="mb-1 flex justify-between"><span className="text-mute">{tt(lang, "gCond")}</span>{Math.round(t.cond)}%</div><div className="bar"><i style={{ width: t.cond + "%", background: t.cond < 30 ? "var(--color-red)" : undefined }} /></div></div>
        </div>
        {open === t.uid && (
          <div className="mt-3">
            <div className="grid grid-cols-2 gap-2">
              <button className="btn" onClick={() => { act({ type: "select", uid: t.uid }); onFollow(t.uid); }}>{tt(lang, "camWatch")}</button>
              {(d || t.trip || on) && <button className="btn btn-line" onClick={() => onFocus(t.uid)}>{tt(lang, "gShowMap")}</button>}
              {!d && <button className="btn btn-line" disabled={busy || need < 0.5} onClick={() => act({ type: "refuel", uid: t.uid, ...pos })}>{need < 0.5 ? tt(lang, "gFullTank") : tt(lang, "gFill", { price: rub(need * fp, lang) })}</button>}
              <button className="btn btn-line" disabled={busy || t.cond > 99} onClick={() => act({ type: "repair", uid: t.uid, ...pos })}>{t.cond > 99 ? tt(lang, "gPristine") : tt(lang, "gRepair", { price: rub(rp, lang) })}</button>
              {!d && !t.trip && <button className="btn btn-line" disabled={busy || s.fleet.length < 2} onClick={() => act({ type: "sell", uid: t.uid })}>{tt(lang, "gSell", { price: rub(sellPrice(t), lang) })}</button>}
            </div>
            {onJob && !home && <p className="mt-2 text-sm text-mute">{tt(lang, "gFarNote")}</p>}
            <ul className="mt-3 space-y-2">
              {(Object.keys(UP_INFO) as UpKey[]).map((k) => (
                <li key={k} className="flex items-center justify-between gap-3 text-sm">
                  <span>{tt(lang, ("upn_" + k) as Key)} {t.up[k]}/5<span className="block text-mute">{tt(lang, ("upt_" + k) as Key)}</span></span>
                  <button className="btn btn-line shrink-0" disabled={busy || t.up[k] >= 5 || s.money < upCost(t, k)} onClick={() => act({ type: "upgrade", uid: t.uid, key: k })}>{t.up[k] >= 5 ? tt(lang, "gMax") : rub(upCost(t, k), lang)}</button>
                </li>
              ))}
            </ul>
          </div>
        )}
      </li>
    );
  };
  return (
    <div>
      <p className="mb-3 text-sm text-mute">{tt(lang, "gSlots", { n: s.fleet.length, max: GARAGE_SLOTS[s.base.garage] })}</p>
      <ul className="divide-y divide-line border-y border-line">{s.fleet.map(row)}</ul>
    </div>
  );
}

export function Drivers({ s, act, busy, lang, onFollow }: PanelProps & { onFollow: (uid: string) => void }) {
  const free = s.fleet.filter((q) => !q.trip); // машину с вашим заказом ведёт штатный бот
  const full = s.staff.length >= OFFICE_SLOTS[s.base.office];
  return (
    <div>
      <p className="text-sm text-mute">{tt(lang, "drHint")}</p>
      <p className="mt-2 text-sm text-mute">{tt(lang, "drHandHint")}</p>
      <h3 className="mb-1 mt-4 font-semibold">{tt(lang, "drStaff", { n: s.staff.length, max: OFFICE_SLOTS[s.base.office] })}</h3>
      {s.staff.length === 0 && <p className="text-sm text-mute">{tt(lang, "drNone")}</p>}
      <ul className="divide-y divide-line">
        {s.staff.map((d) => {
          const t = s.fleet.find((q) => q.driver === d.id);
          return (
            <li key={d.id} className="py-3">
              <div className="flex justify-between gap-3"><b className="font-semibold">{d.name}</b><span className="text-sm"><Skill n={d.skill} lang={lang} /></span></div>
              <p className="text-sm text-mute">{t?.trip ? (t.trip.cargo ? tt(lang, "drWithTrip", { cargo: cargoName(lang, t.trip.cargo), to: stopName(t.trip.to) }) : tt(lang, "drEmptyTrip", { to: stopName(t.trip.to) })) : tt(lang, "drNoTruckLine")}. {tt(lang, "drRuns", { n: d.runs })}</p>
              <div className="mt-2 flex gap-2">
                <select className="field" aria-label={tt(lang, "drFor", { name: d.name })} disabled={busy} value={t?.uid ?? ""} onChange={(e) => act({ type: "assign", id: d.id, uid: e.target.value || null })}>
                  <option value="">{tt(lang, "drNoTruckOpt")}</option>
                  {free.filter((q) => !q.driver || q.driver === d.id).map((q) => <option key={q.uid} value={q.uid}>{MODELS[q.model].name}, {tons(truckStats(q).cap, lang)}</option>)}
                </select>
                <button className="btn btn-line shrink-0" disabled={busy} onClick={() => act({ type: "fire", id: d.id })}>{tt(lang, "drFire")}</button>
              </div>
              {t && <button className="btn mt-2 w-full" onClick={() => onFollow(t.uid)}>{tt(lang, "camWatch")}</button>}
            </li>
          );
        })}
      </ul>
      <h3 className="mb-1 mt-5 font-semibold">{tt(lang, "drCandidates")}</h3>
      {full && <p className="mb-1 text-sm text-mute">{tt(lang, "drOfficeFull")}</p>}
      <ul className="divide-y divide-line border-y border-line">
        {s.pool.map((d) => (
          <li key={d.id} className="flex items-center justify-between gap-3 py-2.5">
            <span className="text-sm"><b className="block text-base font-semibold">{d.name}</b><Skill n={d.skill} lang={lang} /></span>
            <button className="btn" disabled={busy || full || s.money < hireCost(d)} onClick={() => act({ type: "hire", id: d.id })}>{tt(lang, "drHire", { price: rub(hireCost(d), lang) })}</button>
          </li>
        ))}
      </ul>
    </div>
  );
}

function baseText(lang: Lang, k: BaseKey, l: number): string {
  if (k === "garage") return tt(lang, "btext_garage", { n: GARAGE_SLOTS[l] });
  if (k === "office") return tt(lang, "btext_office", { n: OFFICE_SLOTS[l] });
  const pct = k === "warehouse" ? (l - 1) * 6 : k === "fuel" ? (l - 1) * 10 : k === "workshop" ? (l - 1) * 12 : (l - 1) * 7;
  return l > 1 ? tt(lang, ("btext_" + k + "N") as Key, { p: pct }) : tt(lang, ("btext_" + k + "0") as Key);
}

export function Base({ s, act, busy, lang }: PanelProps) {
  const [name, setName] = useState(s.company);
  return (
    <div>
      <ul className="divide-y divide-line border-y border-line">
        {(Object.keys(BASE_INFO) as BaseKey[]).map((k) => {
          const l = s.base[k], c = baseCost(k, l), max = l >= MAX_LEVEL;
          return (
            <li key={k} className="flex items-center justify-between gap-3 py-3">
              <div className="min-w-0">
                <b className="font-semibold">{tt(lang, ("bname_" + k) as Key)}</b><span className="text-sm text-mute"> {l}/{MAX_LEVEL}</span>
                <p className="text-sm">{baseText(lang, k, l)}</p>
                {!max && <p className="text-sm text-mute">{tt(lang, "bNext", { text: baseText(lang, k, l + 1).toLowerCase() })}</p>}
              </div>
              <button className="btn shrink-0" disabled={busy || max || s.money < c} onClick={() => act({ type: "base", key: k })}>{max ? tt(lang, "bDone") : rub(c, lang)}</button>
            </li>
          );
        })}
      </ul>
      <form className="mt-4 flex gap-2" onSubmit={(e) => { e.preventDefault(); act({ type: "rename", name }); }}>
        <input className="field" aria-label={tt(lang, "bCompanyAria")} maxLength={22} value={name} onChange={(e) => setName(e.target.value)} />
        <button className="btn btn-line shrink-0" disabled={busy || name.trim() === s.company}>{tt(lang, "bRename")}</button>
      </form>
      <h3 className="mb-1 mt-5 font-semibold">{tt(lang, "bCash")}</h3>
      <ul className="text-sm">
        {s.log.length === 0 && <li className="text-mute">{tt(lang, "bNoOps")}</li>}
        {s.log.map((l, i) => <li key={i} className="flex justify-between gap-3 py-1"><span className="min-w-0 truncate">{l.text}</span><span className={l.amt < 0 ? "text-red" : "text-green"}>{l.amt > 0 ? "+" : ""}{rub(l.amt, lang)}</span></li>)}
      </ul>
    </div>
  );
}

export function Players({ s, players, room, seatColor, lang }: { s: PanelProps["s"]; players: PublicPlayer[]; room: string; seatColor: number[]; lang: Lang }) {
  const [ok, setOk] = useState(false);
  const rows = [{ id: "me", seat: s.seat, online: true, me: true, state: { ...s, staff: s.staff.length } }, ...players.map((p) => ({ ...p, me: false }))].sort((a, b) => b.state.stats.earned - a.state.stats.earned);
  return (
    <div>
      <div className="flex items-center justify-between gap-3 rounded-md bg-white px-3 py-2 ring-1 ring-line">
        <span className="text-sm">{tt(lang, "pRoomCode")}<b className="font-plate block text-2xl tracking-wider">{room}</b></span>
        <button className="btn" onClick={() => navigator.clipboard?.writeText(`${location.origin}/?room=${room}`).then(() => { setOk(true); setTimeout(() => setOk(false), 1800); })}>{ok ? tt(lang, "pCopied") : tt(lang, "pCopyLink")}</button>
      </div>
      <p className="mt-2 text-sm text-mute">{tt(lang, "pNote")}</p>
      <ul className="mt-3 divide-y divide-line border-y border-line">
        {rows.map((p) => (
          <li key={p.id} className="flex items-center gap-3 py-3">
            <i className="size-5 shrink-0 rounded-[3px]" style={{ background: "#" + seatColor[p.seat].toString(16).padStart(6, "0") }} />
            <span className="min-w-0 flex-1"><b className="block truncate font-semibold">{p.state.company}{p.me && tt(lang, "pYou")}</b><span className="text-sm text-mute">{tt(lang, "pLevel", { n: levelOf(p.state.xp) })}, {p.state.fleet.length} {pluralWord(lang, p.state.fleet.length, "unit_truck")}, {p.state.staff} {pluralWord(lang, p.state.staff, "unit_driver")}{!p.online && tt(lang, "pOffline")}</span></span>
            <span className="shrink-0 text-right text-sm">{short(p.state.stats.earned, lang)}<span className="block text-mute">{tt(lang, "pEarned")}</span></span>
          </li>
        ))}
      </ul>
      {rows.length < 5 && <p className="mt-2 text-sm text-mute">{tt(lang, "pFreeSeats", { n: 5 - rows.length })}</p>}
    </div>
  );
}

export const dayRate = (s: PanelProps["s"]) => Math.max(0, passiveRate(s));
