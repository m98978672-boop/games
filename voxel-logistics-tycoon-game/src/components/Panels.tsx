"use client";

import { useEffect, useMemo, useRef, useState } from "react";
import { BODIES, BRANDS, CLASS_NAME, MODELS, type CargoClass } from "@/game/catalog";
import {
  BASE_INFO, GARAGE_SLOTS, MAX_LEVEL, OFFICE_SLOTS, UP_INFO, atFuel, atService, baseCost, fuelPrice, hireCost, levelOf, passiveRate, repairPrice, sellPrice, truckStats, upCost,
  type BaseKey, type Truck, type UpKey,
} from "@/game/rules";
import { CITIES, cargoById, siteById, stopName, tripKm } from "@/game/world";
import type { Preview } from "@/game/engine";
import { plural, rub, short, tons, type PanelProps, type PublicPlayer } from "./ui";

const Skill = ({ n }: { n: number }) => <span className="text-mute">Опыт {n} из 5</span>;

export function Orders({ s, act, busy }: PanelProps) {
  const t = s.fleet.find((q) => q.uid === s.active)!, st = truckStats(t);
  return (
    <div>
      <p className="mb-3 text-sm text-mute">
        Вы за рулём: {MODELS[t.model].name}, {CLASS_NAME[st.cls].toLowerCase()}, до {tons(st.cap)}
      </p>
      {s.job && <p className="mb-3 rounded-md bg-yellow/30 px-3 py-2 text-sm">Сначала завершите текущий рейс. Новые заказы можно посмотреть заранее.</p>}
      <ul className="divide-y divide-line border-y border-line">
        {s.offers.map((o) => {
          const c = cargoById(o.cargo), a = siteById(o.from), b = siteById(o.to);
          const why = c.cls !== st.cls ? `Нужен кузов: ${CLASS_NAME[c.cls].toLowerCase()}` : st.cap < o.mass ? "Груз слишком тяжёлый" : "";
          return (
            <li key={o.id} className="py-3">
              <div className="flex items-baseline justify-between gap-3">
                <b className="font-semibold">{c.name}, {tons(o.mass)}</b>
                <b className="shrink-0 font-semibold">{rub(o.pay)}</b>
              </div>
              <p className="mt-1 text-sm leading-snug">
                {a.name}, {CITIES[a.city].name}
                <br />→ {b.name}, {CITIES[b.city].name}
              </p>
              <div className="mt-2 flex items-center justify-between gap-3">
                <span className="text-sm text-mute">
                  {tripKm(o.from, o.to).toFixed(1).replace(".", ",")} км, бонус до {Math.floor(o.limit / 60)}:{String(o.limit % 60).padStart(2, "0")}
                  {o.fragile && <span className="text-red">, хрупкий</span>}
                </span>
                {why ? <span className="text-right text-sm text-mute">{why}</span> : <button className="btn" disabled={busy || !!s.job} onClick={() => act({ type: "accept", id: o.id })}>Взять</button>}
              </div>
            </li>
          );
        })}
      </ul>
      <button className="btn btn-line mt-3 w-full" disabled={busy} onClick={() => act({ type: "refresh" })}>Запросить другие заказы, 300 ₽</button>
    </div>
  );
}

function VehicleView({ id }: { id: number }) {
  const ref = useRef<HTMLCanvasElement>(null), view = useRef<Preview | null>(null), want = useRef(id);
  useEffect(() => {
    let dead = false;
    import("@/game/engine").then(({ Preview }) => {
      if (dead || !ref.current) return;
      view.current = new Preview(ref.current);
      view.current.show(want.current);
    });
    return () => { dead = true; view.current?.dispose(); view.current = null; };
  }, []);
  useEffect(() => { want.current = id; view.current?.show(id); }, [id]);
  return <canvas ref={ref} className="touch block h-44 w-full cursor-grab rounded-md bg-[#cfdcd8]" aria-label={"Модель " + MODELS[id].name} />;
}

export function Dealer({ s, act, busy, picked, onPicked }: PanelProps & { picked: number; onPicked: (n: number) => void }) {
  const lvl = levelOf(s.xp);
  const [cls, setCls] = useState(""), [brand, setBrand] = useState(""), [q, setQ] = useState(""), [can, setCan] = useState(false), [n, setN] = useState(40);
  const list = useMemo(() => {
    const w = q.trim().toLowerCase();
    return MODELS.filter((m) => (!cls || m.body.cls === cls) && (!brand || m.brand.name === brand) && (!can || (m.price <= s.money && m.level <= lvl)) && (!w || (m.name + " " + m.body.name).toLowerCase().includes(w))).sort((a, b) => a.price - b.price);
  }, [cls, brand, q, can, s.money, lvl]);
  const m = MODELS[picked], full = s.fleet.length >= GARAGE_SLOTS[s.base.garage];
  const why = m.level > lvl ? `Нужен уровень ${m.level}` : m.price > s.money ? `Не хватает ${rub(m.price - s.money)}` : full ? "Гараж заполнен" : "";
  return (
    <div>
      <VehicleView id={picked} />
      <div className="mt-3 flex items-start justify-between gap-3">
        <div>
          <h3 className="font-semibold">{m.name}</h3>
          <p className="text-sm text-mute">{m.body.name}</p>
        </div>
        <b className="shrink-0 font-semibold">{rub(m.price)}</b>
      </div>
      <dl className="mt-2 grid grid-cols-2 gap-x-6 gap-y-0.5 text-sm">
        {[["Груз", tons(m.cap)], ["Кузов", CLASS_NAME[m.body.cls]], ["Скорость", m.kmh + " км/ч"], ["Бак", m.tank + " л"], ["Расход", m.use.toLocaleString("ru-RU") + " л/км"], ["Уровень", "от " + m.level]].map(([a, b]) => (
          <div key={a} className="flex justify-between gap-2"><dt className="text-mute">{a}</dt><dd>{b}</dd></div>
        ))}
      </dl>
      <button className="btn mt-3 w-full" disabled={busy || !!why} onClick={() => act({ type: "buy", model: picked })}>{why || "Купить"}</button>

      <div className="mt-4 grid grid-cols-2 gap-2">
        <select className="field" aria-label="Тип кузова" value={cls} onChange={(e) => { setCls(e.target.value); setN(40); }}>
          <option value="">Все кузова</option>
          {(Object.keys(CLASS_NAME) as CargoClass[]).map((c) => <option key={c} value={c}>{CLASS_NAME[c]}</option>)}
        </select>
        <select className="field" aria-label="Марка" value={brand} onChange={(e) => { setBrand(e.target.value); setN(40); }}>
          <option value="">Все марки</option>
          {BRANDS.map((b) => <option key={b.name}>{b.name}</option>)}
        </select>
        <input className="field" placeholder="Поиск по названию" aria-label="Поиск по названию" value={q} onChange={(e) => setQ(e.target.value)} />
        <label className="flex items-center gap-2 text-sm"><input type="checkbox" className="size-4 accent-green" checked={can} onChange={(e) => setCan(e.target.checked)} />Могу купить</label>
      </div>
      <p className="mt-3 text-sm text-mute">{list.length ? `Найдено: ${list.length} из ${BODIES.length * BRANDS.length}` : "Ничего не найдено. Измените фильтры."}</p>
      <ul className="mt-1 divide-y divide-line border-y border-line">
        {list.slice(0, n).map((x) => (
          <li key={x.id}>
            <button onClick={(e) => { onPicked(x.id); e.currentTarget.closest(".scroll")?.scrollTo({ top: 0, behavior: "smooth" }); }} className={`flex w-full items-center gap-3 px-2 py-2 text-left text-sm hover:bg-[#e6eae5] ${x.id === picked ? "bg-[#dfe8e2]" : ""}`}>
              <i className="size-4 shrink-0 rounded-[3px] ring-1 ring-black/20" style={{ background: "#" + x.color.toString(16).padStart(6, "0") }} />
              <span className="min-w-0 flex-1"><span className="block truncate font-medium">{x.name}</span><span className="block truncate text-mute">{x.body.name}, {tons(x.cap)}</span></span>
              <span className="shrink-0 text-right">{short(x.price)}{x.level > lvl && <span className="block text-mute">уровень {x.level}</span>}</span>
            </button>
          </li>
        ))}
      </ul>
      {list.length > n && <button className="btn btn-line mt-3 w-full" onClick={() => setN(n + 60)}>Показать ещё</button>}
    </div>
  );
}

export function Garage({ s, act, busy, pos, onFocus }: PanelProps & { onFocus: (uid: string) => void }) {
  const [open, setOpen] = useState(s.active);
  const home = atService(s, pos.x, pos.z), pump = atFuel(s, pos.x, pos.z);
  const row = (t: Truck) => {
    const m = MODELS[t.model], st = truckStats(t), on = t.uid === s.active, d = s.staff.find((q) => q.id === t.driver);
    const need = st.tank - t.fuel, fp = fuelPrice(s) * (on && !pump ? 2.2 : 1), rp = Math.round(repairPrice(s, t) * (on && !home ? 2 : 1));
    return (
      <li key={t.uid} className="py-3">
        <button className="flex w-full items-baseline justify-between gap-3 text-left" aria-expanded={open === t.uid} onClick={() => setOpen(open === t.uid ? "" : t.uid)}>
          <span><b className="font-semibold">{m.name}</b><span className="block text-sm text-mute">{m.body.name}, {tons(st.cap)}</span></span>
          <span className="shrink-0 text-right text-sm">{on ? "Вы за рулём" : d ? d.name : "Свободна"}{t.trip && <span className="block text-mute">→ {stopName(t.trip.to)}</span>}</span>
        </button>
        <div className="mt-2 grid grid-cols-2 gap-4 text-sm">
          <div><div className="mb-1 flex justify-between"><span className="text-mute">Топливо</span>{d ? "за рейс" : Math.round(t.fuel) + " л"}</div><div className="bar"><i style={{ width: (d ? 100 : (t.fuel / st.tank) * 100) + "%" }} /></div></div>
          <div><div className="mb-1 flex justify-between"><span className="text-mute">Состояние</span>{Math.round(t.cond)}%</div><div className="bar"><i style={{ width: t.cond + "%", background: t.cond < 30 ? "var(--color-red)" : undefined }} /></div></div>
        </div>
        {open === t.uid && (
          <div className="mt-3">
            <div className="grid grid-cols-2 gap-2">
              {!on && !d && <button className="btn" disabled={busy || !!s.job} onClick={() => act({ type: "select", uid: t.uid })}>Сесть за руль</button>}
              {d && <button className="btn btn-line" onClick={() => onFocus(t.uid)}>Показать на карте</button>}
              {!d && <button className="btn btn-line" disabled={busy || need < 0.5} onClick={() => act({ type: "refuel", uid: t.uid, ...pos })}>{need < 0.5 ? "Бак полный" : `Заправить, ${rub(need * fp)}`}</button>}
              <button className="btn btn-line" disabled={busy || t.cond > 99} onClick={() => act({ type: "repair", uid: t.uid, ...pos })}>{t.cond > 99 ? "Исправна" : `Ремонт, ${rub(rp)}`}</button>
              {!on && !d && <button className="btn btn-line" disabled={busy || s.fleet.length < 2} onClick={() => act({ type: "sell", uid: t.uid })}>Продать, {rub(sellPrice(t))}</button>}
            </div>
            {on && !home && <p className="mt-2 text-sm text-mute">Вдали от базы ремонт дороже вдвое, а топливо по обычной цене только на АЗС и базе.</p>}
            <ul className="mt-3 space-y-2">
              {(Object.keys(UP_INFO) as UpKey[]).map((k) => (
                <li key={k} className="flex items-center justify-between gap-3 text-sm">
                  <span>{UP_INFO[k].name} {t.up[k]}/5<span className="block text-mute">{UP_INFO[k].text}</span></span>
                  <button className="btn btn-line shrink-0" disabled={busy || t.up[k] >= 5 || s.money < upCost(t, k)} onClick={() => act({ type: "upgrade", uid: t.uid, key: k })}>{t.up[k] >= 5 ? "Максимум" : rub(upCost(t, k))}</button>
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
      <p className="mb-3 text-sm text-mute">Занято мест: {s.fleet.length} из {GARAGE_SLOTS[s.base.garage]}</p>
      <ul className="divide-y divide-line border-y border-line">{s.fleet.map(row)}</ul>
    </div>
  );
}

export function Drivers({ s, act, busy }: PanelProps) {
  const free = s.fleet.filter((t) => t.uid !== s.active);
  const full = s.staff.length >= OFFICE_SLOTS[s.base.office];
  return (
    <div>
      <p className="text-sm text-mute">Водители сами берут рейсы, заправляются и чинят машины. Работают, даже когда вы вышли из игры (до 8 часов).</p>
      <h3 className="mb-1 mt-4 font-semibold">В штате: {s.staff.length} из {OFFICE_SLOTS[s.base.office]}</h3>
      {s.staff.length === 0 && <p className="text-sm text-mute">Пока никого. Наймите первого водителя ниже.</p>}
      <ul className="divide-y divide-line">
        {s.staff.map((d) => {
          const t = s.fleet.find((q) => q.driver === d.id);
          return (
            <li key={d.id} className="py-3">
              <div className="flex justify-between gap-3"><b className="font-semibold">{d.name}</b><span className="text-sm"><Skill n={d.skill} /></span></div>
              <p className="text-sm text-mute">{t?.trip ? (t.trip.cargo ? `${cargoById(t.trip.cargo).name} → ${stopName(t.trip.to)}` : `Порожний → ${stopName(t.trip.to)}`) : "Без машины"}. Рейсов: {d.runs}</p>
              <div className="mt-2 flex gap-2">
                <select className="field" aria-label={"Машина для: " + d.name} disabled={busy} value={t?.uid ?? ""} onChange={(e) => act({ type: "assign", id: d.id, uid: e.target.value || null })}>
                  <option value="">Без машины</option>
                  {free.filter((q) => !q.driver || q.driver === d.id).map((q) => <option key={q.uid} value={q.uid}>{MODELS[q.model].name}, {tons(truckStats(q).cap)}</option>)}
                </select>
                <button className="btn btn-line shrink-0" disabled={busy} onClick={() => act({ type: "fire", id: d.id })}>Уволить</button>
              </div>
            </li>
          );
        })}
      </ul>
      {s.staff.length > 0 && free.length === 0 && <p className="mt-2 text-sm">Нужна вторая машина: на своей вы ездите сами.</p>}
      <h3 className="mb-1 mt-5 font-semibold">Кандидаты</h3>
      {full && <p className="mb-1 text-sm text-mute">Рабочие места заняты. Расширьте офис на базе.</p>}
      <ul className="divide-y divide-line border-y border-line">
        {s.pool.map((d) => (
          <li key={d.id} className="flex items-center justify-between gap-3 py-2.5">
            <span className="text-sm"><b className="block text-base font-semibold">{d.name}</b><Skill n={d.skill} /></span>
            <button className="btn" disabled={busy || full || s.money < hireCost(d)} onClick={() => act({ type: "hire", id: d.id })}>Нанять, {rub(hireCost(d))}</button>
          </li>
        ))}
      </ul>
    </div>
  );
}

export function Base({ s, act, busy }: PanelProps) {
  const [name, setName] = useState(s.company);
  return (
    <div>
      <ul className="divide-y divide-line border-y border-line">
        {(Object.keys(BASE_INFO) as BaseKey[]).map((k) => {
          const l = s.base[k], c = baseCost(k, l), max = l >= MAX_LEVEL;
          return (
            <li key={k} className="flex items-center justify-between gap-3 py-3">
              <div className="min-w-0">
                <b className="font-semibold">{BASE_INFO[k].name}</b><span className="text-sm text-mute"> {l}/{MAX_LEVEL}</span>
                <p className="text-sm">{BASE_INFO[k].text(l)}</p>
                {!max && <p className="text-sm text-mute">Дальше: {BASE_INFO[k].text(l + 1).toLowerCase()}</p>}
              </div>
              <button className="btn shrink-0" disabled={busy || max || s.money < c} onClick={() => act({ type: "base", key: k })}>{max ? "Готово" : rub(c)}</button>
            </li>
          );
        })}
      </ul>
      <form className="mt-4 flex gap-2" onSubmit={(e) => { e.preventDefault(); act({ type: "rename", name }); }}>
        <input className="field" aria-label="Название компании" maxLength={22} value={name} onChange={(e) => setName(e.target.value)} />
        <button className="btn btn-line shrink-0" disabled={busy || name.trim() === s.company}>Переименовать</button>
      </form>
      <h3 className="mb-1 mt-5 font-semibold">Касса</h3>
      <ul className="text-sm">
        {s.log.length === 0 && <li className="text-mute">Операций пока не было.</li>}
        {s.log.map((l, i) => <li key={i} className="flex justify-between gap-3 py-1"><span className="min-w-0 truncate">{l.text}</span><span className={l.amt < 0 ? "text-red" : "text-green"}>{l.amt > 0 ? "+" : ""}{rub(l.amt)}</span></li>)}
      </ul>
    </div>
  );
}

export function Players({ s, players, room, seatColor }: { s: PanelProps["s"]; players: PublicPlayer[]; room: string; seatColor: number[] }) {
  const [ok, setOk] = useState(false);
  const rows = [{ id: "me", seat: s.seat, online: true, me: true, state: { ...s, staff: s.staff.length } }, ...players.map((p) => ({ ...p, me: false }))].sort((a, b) => b.state.stats.earned - a.state.stats.earned);
  return (
    <div>
      <div className="flex items-center justify-between gap-3 rounded-md bg-white px-3 py-2 ring-1 ring-line">
        <span className="text-sm">Код комнаты<b className="font-plate block text-2xl tracking-wider">{room}</b></span>
        <button className="btn" onClick={() => navigator.clipboard?.writeText(`${location.origin}/?room=${room}`).then(() => { setOk(true); setTimeout(() => setOk(false), 1800); })}>{ok ? "Скопировано" : "Копировать ссылку"}</button>
      </div>
      <p className="mt-2 text-sm text-mute">В комнате до 5 компаний. У каждой своя база на трассе между Портовском и Сталегорском.</p>
      <ul className="mt-3 divide-y divide-line border-y border-line">
        {rows.map((p) => (
          <li key={p.id} className="flex items-center gap-3 py-3">
            <i className="size-5 shrink-0 rounded-[3px]" style={{ background: "#" + seatColor[p.seat].toString(16).padStart(6, "0") }} />
            <span className="min-w-0 flex-1"><b className="block truncate font-semibold">{p.state.company}{p.me && " (вы)"}</b><span className="text-sm text-mute">Уровень {levelOf(p.state.xp)}, {p.state.fleet.length} {plural(p.state.fleet.length, "машина", "машины", "машин")}, {p.state.staff} {plural(p.state.staff, "водитель", "водителя", "водителей")}{!p.online && ", не в сети"}</span></span>
            <span className="shrink-0 text-right text-sm">{short(p.state.stats.earned)}<span className="block text-mute">заработано</span></span>
          </li>
        ))}
      </ul>
      {rows.length < 5 && <p className="mt-2 text-sm text-mute">Свободно мест: {5 - rows.length}</p>}
    </div>
  );
}

export function Roblox() {
  return (
    <div className="text-sm leading-relaxed">
      <p>Та же игра на Luau: три города, 700 машин, заказы, водители, базы и сервер на 5 игроков. Файл открывается в Roblox Studio.</p>
      <a className="btn mt-3 w-full" href="/roblox/CargoTycoon.rbxlx" download>Скачать CargoTycoon.rbxlx</a>
      <a className="btn btn-line mt-2 w-full" href="/roblox/CargoTycoon-scripts.txt" target="_blank">Посмотреть исходный код</a>
      <ol className="mt-4 list-decimal space-y-1.5 pl-5">
        <li>Откройте файл в Roblox Studio и нажмите Play. Город строится скриптом при запуске, это занимает до минуты.</li>
        <li>Опубликуйте игру: File → Publish to Roblox.</li>
        <li>Для сохранений включите Game Settings → Security → Enable Studio Access to API Services.</li>
        <li>Проверьте, что в настройках сервера стоит максимум 5 игроков.</li>
      </ol>
      <p className="mt-4 text-mute">Прогресс сайта и Roblox хранится отдельно.</p>
    </div>
  );
}

export const dayRate = (s: PanelProps["s"]) => Math.max(0, passiveRate(s));
