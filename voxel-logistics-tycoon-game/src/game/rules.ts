import { MODELS, STARTER_MODEL, type CargoClass } from "./catalog";
import { rng } from "./voxel";
import { CARGO, CITIES, SITES, STOPS, cargoById, tripKm } from "./world";
import { cargoName, fmtMoney, fmtNum, isLang, t, type Key, type Lang } from "./i18n";

export type FxSound = "cash" | "pickup" | "buy" | "confirm";

export type BaseKey = "garage" | "warehouse" | "fuel" | "workshop" | "office" | "training";
export type UpKey = "engine" | "tank" | "cargo";

export interface Trip { from: string; to: string; cargo: string; start: number; dur: number; pay: number; cost: number; lagMs?: number }
export interface Truck {
  uid: string;
  model: number;
  fuel: number; // литры
  cond: number; // 0..100
  up: Record<UpKey, number>;
  driver?: string;
  trip?: Trip;
  loc: string;
  km?: number; // пробег, км (у БУ-машин стартует с пробега у продавца)
}
export interface Staff { id: string; name: string; skill: number; runs: number }
export interface Offer { id: string; cargo: string; from: string; to: string; mass: number; pay: number; limit: number; fragile: boolean; chain?: number }
export interface Job { offer: Offer; stage: "pickup" | "deliver"; accepted: number; loaded?: number; hits: number; uid: string; legsLeft: number; chainTot: number }
export interface UsedOffer { id: string; model: number; price: number; cond: number; km: number; fuelPct: number; seller: string }
export interface GameState {
  v: 1;
  company: string;
  money: number;
  xp: number;
  base: Record<BaseKey, number>;
  fleet: Truck[];
  active: string;
  staff: Staff[];
  pool: Staff[];
  offers: Offer[];
  job: Job | null;
  log: { t: number; text: string; amt: number; key?: string; runs?: number }[];
  lang?: Lang;
  used?: UsedOffer[];
  usedAt?: number;
  rep: number;
  dayBonusDay?: number;
  stats: { own: number; staff: number; km: number; earned: number };
  seat: number;
  seq: number;
  last: number;
}

export type Action =
  | { type: "buy"; model: number }
  | { type: "sell"; uid: string }
  | { type: "select"; uid: string }
  | { type: "accept"; id: string }
  | { type: "cancel" }
  | { type: "refuel"; uid: string; x: number; z: number }
  | { type: "repair"; uid: string; x: number; z: number }
  | { type: "upgrade"; uid: string; key: UpKey }
  | { type: "base"; key: BaseKey }
  | { type: "hire"; id: string }
  | { type: "fire"; id: string }
  | { type: "assign"; id: string; uid: string | null }
  | { type: "refresh" }
  | { type: "rename"; name: string }
  | { type: "buyUsed"; id: string }
  | { type: "lang"; lang: string };

export const MAX_LEVEL = 6;
export const GARAGE_SLOTS = [0, 2, 4, 7, 11, 16, 25];
export const OFFICE_SLOTS = [0, 1, 3, 6, 10, 15, 24];
export const BASE_INFO: Record<BaseKey, { name: string; cost: number; text: (l: number) => string }> = {
  garage: { name: "Гараж", cost: 26000, text: (l) => `Мест для машин: ${GARAGE_SLOTS[l]}` },
  office: { name: "Офис", cost: 22000, text: (l) => `Водителей в штате: до ${OFFICE_SLOTS[l]}` },
  warehouse: { name: "Склад", cost: 30000, text: (l) => (l > 1 ? `Оплата рейсов: +${(l - 1) * 6}%` : "Обычная оплата рейсов") },
  fuel: { name: "Топливный парк", cost: 18000, text: (l) => (l > 1 ? `Топливо дешевле на ${(l - 1) * 10}%` : "Обычная цена топлива") },
  workshop: { name: "Мастерская", cost: 20000, text: (l) => (l > 1 ? `Износ и ремонт: −${(l - 1) * 12}%` : "Обычный износ и ремонт") },
  training: { name: "Учебная площадка", cost: 24000, text: (l) => (l > 1 ? `Водители быстрее на ${(l - 1) * 7}%` : "Обычная скорость водителей") },
};
export const UP_INFO: Record<UpKey, { name: string; text: string }> = {
  engine: { name: "Двигатель", text: "+8% к скорости и разгону" },
  tank: { name: "Бак", text: "+20% к запасу топлива" },
  cargo: { name: "Кузов", text: "+7% к грузоподъёмности" },
};
export const FUEL_PRICE = 62;

export const levelOf = (xp: number) => Math.min(16, 1 + Math.floor(Math.pow(xp / 150, 0.62)));
export const xpFor = (level: number) => Math.ceil(150 * Math.pow(level - 1, 1 / 0.62));
export const baseCost = (k: BaseKey, l: number) => Math.round((BASE_INFO[k].cost * Math.pow(2.7, l - 1)) / 1000) * 1000;
export const upCost = (t: Truck, k: UpKey) => Math.round((MODELS[t.model].price * 0.09 * (t.up[k] + 1) + 1500) / 100) * 100;
export const hireCost = (s: Staff) => 4000 + s.skill * 3500;
export const sellPrice = (t: Truck) => Math.round((MODELS[t.model].price * (0.45 + 0.2 * (t.cond / 100)) + (t.up.engine + t.up.tank + t.up.cargo) * MODELS[t.model].price * 0.04) / 100) * 100;

export interface TruckStats { cap: number; tank: number; speed: number; accel: number; use: number; cls: CargoClass }
export function truckStats(t: Truck): TruckStats {
  const m = MODELS[t.model];
  const weak = t.cond < 25 ? 0.6 : 1;
  return {
    cap: Math.round(m.cap * (1 + t.up.cargo * 0.07) * 10) / 10,
    tank: Math.round(m.tank * (1 + t.up.tank * 0.2)),
    speed: (m.kmh / 3.6) * (1 + t.up.engine * 0.08) * weak,
    accel: m.accel * (1 + t.up.engine * 0.08) * weak,
    use: m.use,
    cls: m.body.cls,
  };
}
export const dayOf = (now: number) => Math.floor(now / 86_400_000);
export const hotCargo = (now: number) => CARGO[(((dayOf(now) * 5 + 3) % CARGO.length) + CARGO.length) % CARGO.length].id;
export const coldCargo = (now: number) => CARGO[(((dayOf(now) * 5 + 8) % CARGO.length) + CARGO.length) % CARGO.length].id;
/** Спрос дня: один груз тарифицируется дороже, другой — дешевле (меняется ежедневно) */
export const demandMult = (cargo: string, now: number) => (cargo === hotCargo(now) ? 1.35 : cargo === coldCargo(now) ? 0.8 : 1);
const fuelDayMult = (now: number) => { const h = ((dayOf(now) * 2654435761) >>> 0) % 1000 / 1000; return 0.85 + h * 0.35; };
export const fuelPrice = (s: GameState) => Math.round(FUEL_PRICE * (1 - (s.base.fuel - 1) * 0.1) * fuelDayMult(Date.now()));
export const repairPrice = (s: GameState, t: Truck) => Math.round((100 - t.cond) * (18 + MODELS[t.model].price * 0.0009) * (1 - (s.base.workshop - 1) * 0.12));

export const jobPay = (cargo: string, mass: number, km: number) => (1600 + Math.pow(mass, 0.75) * km * 3300) * cargoById(cargo).mult;

const FIRST = ["Андрей", "Марина", "Олег", "Тимур", "Светлана", "Игорь", "Руслан", "Нина", "Павел", "Дамир", "Елена", "Степан", "Юлия", "Артур", "Галина", "Михаил"];
const LAST = ["Дорохов", "Ким", "Литвин", "Ахмедов", "Гончар", "Ткач", "Шевчук", "Бойко", "Рогач", "Мельник", "Черных", "Седых", "Коваль", "Белых", "Глушко", "Долгих"];

function rand(s: GameState) {
  s.seq++;
  return rng(s.seq * 7919 + s.seat * 104729 + Math.floor(s.last / 1000));
}
const newStaff = (s: GameState): Staff => {
  const r = rand(s), top = Math.min(5, 1 + Math.floor(levelOf(s.xp) / 3) + 1);
  return { id: "d" + s.seq, name: `${FIRST[Math.floor(r() * 16)]} ${LAST[Math.floor(r() * 16)]}`, skill: 1 + Math.floor(r() * top), runs: 0 };
};

export function makeOffers(s: GameState) {
  s.offers = [];
  for (let i = 0; i < 9; i++) {
    const r = rand(s);
    // шесть заказов под свой парк, остальные случайные
    const t = s.fleet[Math.floor(r() * s.fleet.length)];
    const fit = i < 6 && t;
    const active = s.fleet.find((q) => q.uid === s.active);
    const base = i < 4 && active ? active : t;
    const st = fit ? truckStats(base) : null;
    const pool = CARGO.filter((c) => (st ? c.cls === st.cls : true));
    const wts = pool.map((c) => demandMult(c.id, s.last));
    let wr = r() * wts.reduce((a2, b2) => a2 + b2, 0), cargo = pool[0];
    for (let ci = 0; ci < pool.length; ci++) { wr -= wts[ci]; if (wr <= 0) { cargo = pool[ci]; break; } }
    const from = SITES.filter((q) => q.out.includes(cargo.id));
    const a = from[Math.floor(r() * from.length)];
    const bs = SITES.filter((q) => q.id !== a.id && (i % 3 === 0 || q.city !== a.city));
    const b = bs[Math.floor(r() * bs.length)];
    const caps = { box: 6, flat: 10, fridge: 8, bulk: 14, tank: 12, cont: 20, cars: 10, heavy: 40 };
    const mass = Math.max(0.2, Math.round((st ? st.cap * (0.55 + r() * 0.45) : caps[cargo.cls] * (0.4 + r())) * 10) / 10);
    const km = tripKm(a.id, b.id), fragile = r() < 0.25;
    const chain = ((s.rep ?? 50) >= 25 || levelOf(s.xp) >= 2) && r() < 0.15 ? 2 + Math.floor(r() * 3) : 1;
    s.offers.push({
      id: "o" + s.seq, cargo: cargo.id, from: a.id, to: b.id, mass, fragile, ...(chain > 1 ? { chain } : {}),
      pay: Math.round((jobPay(cargo.id, mass, km) * (fragile ? 1.2 : 1) * (0.92 + r() * 0.2) * demandMult(cargo.id, s.last) * (0.9 + Math.min(100, s.rep ?? 50) / 500) * (km > 650 ? 1.15 : 1)) / 50) * 50,
      limit: Math.round(35 + (km * 1000) / 11),
    });
  }
}

export const langOf = (s: GameState): Lang => (isLang(s.lang) ? s.lang : "ru");

const SELLERS = ["VostokAuto", "TransNord", "PitStop", "АвтоМир", "SeverTrans", "EuroLog", "Дальнобой", "GRUZOVIK", "KamazCity", "TruckPoint", "СеверАвто", "MotorHub"];
function genUsed(s: GameState): UsedOffer {
  const r = rng(s.seq++ * 31337 + s.seat * 7717 + 41);
  const m = MODELS[Math.floor(r() * MODELS.length)];
  const cond = Math.round((34 + r() * 56) * 10) / 10;
  const km = Math.round(12000 + r() * 560000);
  const price = Math.max(3000, Math.round((m.price * (0.38 + r() * 0.34) * (0.55 + cond / 260)) / 50) * 50);
  return { id: "u" + s.seq, model: m.id, price, cond, km, fuelPct: 0.15 + r() * 0.65, seller: SELLERS[Math.floor(r() * SELLERS.length)] };
}
export function makeUsed(s: GameState, now: number) { s.usedAt = now; s.used = Array.from({ length: 6 }, () => genUsed(s)); }
export function ensureUsed(s: GameState, now: number) { if (!s.used?.length || !s.usedAt || now - s.usedAt > 900_000) makeUsed(s, now); }

export function newGame(seat: number, company: string, now: number, lang?: string): GameState {
  const m = MODELS[STARTER_MODEL];
  const s: GameState = {
    v: 1, company, money: 30000, xp: 0, rep: 50, seat, seq: Math.floor(now / 1000) % 100000, last: now,
    base: { garage: 1, warehouse: 1, fuel: 1, workshop: 1, office: 1, training: 1 },
    fleet: [{ uid: "t1", model: STARTER_MODEL, fuel: m.tank, cond: 100, up: { engine: 0, tank: 0, cargo: 0 }, loc: "b" + seat }],
    active: "t1", staff: [], pool: [], offers: [], job: null, log: [], stats: { own: 0, staff: 0, km: 0, earned: 0 },
    lang: isLang(lang) ? lang : "ru", used: [], usedAt: now,
  };
  s.pool = [newStaff(s), newStaff(s), newStaff(s)];
  makeOffers(s);
  makeUsed(s, now);
  return s;
}

/** Проверка и нормализация клиентского автосейва (localStorage): сервер принимает
 *  его только если токен уже не найден (например, сервер перезапущен и память потеряна). */
export function restoreSave(raw: unknown): GameState | null {
  if (!raw || typeof raw !== "object") return null;
  const src = (raw as { state?: unknown }).state ?? raw;
  if (!src || typeof src !== "object") return null;
  let s: GameState;
  try { s = JSON.parse(JSON.stringify(src)) as GameState; } catch { return null; }
  if (s.v !== 1 || typeof s.company !== "string" || !s.company.trim()) return null;
  if (typeof s.money !== "number" || !Number.isFinite(s.money)) return null;
  if (!Array.isArray(s.fleet) || !s.fleet.length) return null;
  if (!s.fleet.every((t) => t && typeof t.uid === "string" && Number.isInteger(t.model) && !!MODELS[t.model])) return null;
  if (!s.base || typeof s.base !== "object" || !s.stats || typeof s.stats !== "object") return null;
  const num = (v: unknown, d: number) => (typeof v === "number" && Number.isFinite(v) ? v : d);
  s.company = s.company.trim().slice(0, 22);
  s.xp = Math.max(0, num(s.xp, 0));
  s.rep = Math.max(0, Math.min(100, num(s.rep, 50)));
  if (s.dayBonusDay != null) s.dayBonusDay = Math.floor(num(s.dayBonusDay, 0));
  s.seat = Math.max(0, Math.min(4, Math.floor(num(s.seat, 0))));
  s.seq = Math.max(0, Math.floor(num(s.seq, 0)));
  s.last = Math.max(0, num(s.last, Date.now()));
  s.staff = Array.isArray(s.staff) ? s.staff : [];
  s.pool = Array.isArray(s.pool) ? s.pool : [];
  s.offers = Array.isArray(s.offers) ? s.offers : [];
  s.log = Array.isArray(s.log) ? s.log.slice(0, 24) : [];
  if (!s.job || typeof s.job !== "object") s.job = null;
  if (s.job) {
    if (typeof s.job.uid !== "string" || !s.fleet.some((t) => t.uid === s.job!.uid)) s.job.uid = s.fleet.some((t) => t.uid === s.active) ? s.active : s.fleet[0].uid;
    s.job.hits = Math.max(0, Math.floor(num(s.job.hits, 0)));
    s.job.legsLeft = Math.max(1, Math.floor(num(s.job.legsLeft, 1)));
    s.job.chainTot = Math.max(s.job.legsLeft, Math.floor(num(s.job.chainTot, s.job.legsLeft)));
    s.job.loaded = s.job.loaded ? num(s.job.loaded, s.last) : undefined;
  }
  s.lang = isLang(s.lang) ? s.lang : "ru";
  s.used = Array.isArray(s.used) ? s.used.filter((u) => u && Number.isInteger(u.model) && !!MODELS[u.model]) : [];
  s.usedAt = num(s.usedAt, Date.now());
  s.stats = { own: Math.max(0, num(s.stats.own, 0)), staff: Math.max(0, num(s.stats.staff, 0)), km: Math.max(0, num(s.stats.km, 0)), earned: Math.max(0, num(s.stats.earned, 0)) };
  for (const t of s.fleet) {
    t.fuel = Math.max(0, num(t.fuel, 0));
    t.cond = Math.max(0, Math.min(100, num(t.cond, 100)));
    t.up = { engine: Math.max(0, Math.min(5, Math.floor(num(t.up?.engine, 0)))), tank: Math.max(0, Math.min(5, Math.floor(num(t.up?.tank, 0)))), cargo: Math.max(0, Math.min(5, Math.floor(num(t.up?.cargo, 0)))) };
    if (typeof t.loc !== "string" || !t.loc) t.loc = "b" + s.seat;
    if (t.km != null) t.km = Math.max(0, num(t.km, 0));
  }
  if (!s.fleet.some((t) => t.uid === s.active)) s.active = s.fleet[0].uid;
  return s;
}

const log = (s: GameState, t: number, text: string, amt: number, key?: string, runs?: number) => {
  s.log.unshift({ t, text, amt, key, runs });
  s.log.length = Math.min(s.log.length, 24);
};

function nextTrip(s: GameState, t: Truck, d: Staff, start: number): Trip {
  const r = rand(s), st = truckStats(t);
  const fits = (id: string) => (id[0] === "s" ? SITES.find((q) => q.id === id)!.out.map(cargoById).filter((c) => c.cls === st.cls) : []);
  let to: string, cargo: string;
  const here = fits(t.loc);
  if (here.length || t.loc[0] !== "b") {
    const opts = SITES.filter((q) => q.id !== t.loc && (here.length > 0 || fits(q.id).length > 0));
    to = opts[Math.floor(r() * opts.length)].id;
    cargo = here.length ? here[Math.floor(r() * here.length)].id : "";
  } else {
    const opts = SITES.filter((q) => fits(q.id).length > 0);
    to = opts[Math.floor(r() * opts.length)].id;
    cargo = "";
  }
  const km = tripKm(t.loc, to);
  const v = Math.min(st.speed, 25) * (0.5 + d.skill * 0.05) * (1 + (s.base.training - 1) * 0.07);
  const mass = st.cap * (0.6 + r() * 0.35);
  const gross = cargo ? jobPay(cargo, mass, km) * (1 + (s.base.warehouse - 1) * 0.06) * (0.6 + d.skill * 0.05) : 0;
  const cost = km * st.use * fuelPrice(s) * 0.5 + gross * 0.16;
  return { from: t.loc, to, cargo, start, dur: Math.round(((km * 1000) / v + 6) * 1000), pay: Math.round(gross), cost: Math.round(cost) };
}

const OFFLINE_CAP = 8 * 3600_000;

/** Нога рейса бота: порожняя к погрузке или с грузом к заказчику. Скорость — как у водителя средней руки. */
function legTrip(s: GameState, t: Truck, from: string, to: string, cargo: string, start: number): Trip {
  const st = truckStats(t), km = tripKm(from, to);
  const v = Math.min(st.speed, 27) * 0.8;
  return { from, to, cargo, start, dur: Math.round(((km * 1000) / v + 10) * 1000), pay: 0, cost: 0 };
}

/** Учёт одной завершённой ноги рейса: топливо, износ, пробег */
function applyLeg(s: GameState, t: Truck, tr: Trip) {
  const st = truckStats(t), km = tripKm(tr.from, tr.to);
  t.fuel = Math.max(0, t.fuel - km * st.use);
  t.cond = Math.max(5, t.cond - km * 0.8 * (1 - (s.base.workshop - 1) * 0.12));
  s.stats.km += km;
  t.km = (t.km ?? 0) + km;
  if (t.cond < 35) { const c = repairPrice(s, t); s.money -= c; t.cond = 100; }
}

/** Доигрывает заказ игрока (машиной ведёт бот) до момента now */
function settleJob(s: GameState, now: number) {
  const j = s.job;
  if (!j) return;
  const tk = s.fleet.find((q) => q.uid === j.uid);
  if (!tk) { s.job = null; return; }
  const lang = langOf(s);
  let guard = 0;
  while (s.job && guard++ < 4) {
    if (!tk.trip) {
      const to = j.stage === "pickup" ? j.offer.from : j.offer.to;
      const from = j.stage === "pickup" ? tk.loc : j.offer.from;
      tk.trip = legTrip(s, tk, from, to, j.stage === "pickup" ? "" : j.offer.cargo, Math.max(s.last, now - 900_000));
      if (tk.trip.start + tk.trip.dur + (tk.trip.lagMs ?? 0) < now && j.stage === "deliver") tk.trip.start = now - tk.trip.dur - 2000;
    }
    const tr = tk.trip, end = tr.start + tr.dur + (tr.lagMs ?? 0);
    if (end > now) return;
    applyLeg(s, tk, tr);
    if (j.stage === "pickup") {
      j.stage = "deliver";
      j.loaded = end;
      tk.loc = tr.to;
      tk.trip = legTrip(s, tk, tr.to, j.offer.to, j.offer.cargo, end);
    } else {
      const sec = (end - (j.loaded ?? end)) / 1000;
      let k = 1 + (s.base.warehouse - 1) * 0.06;
      if (sec <= j.offer.limit * 0.5) k += 0.2;
      if (sec <= j.offer.limit) k += 0.25;
      if (j.offer.fragile) k -= Math.min(0.5, j.hits * 0.05);
      let sum = Math.round(j.offer.pay * k);
      s.rep = Math.max(0, Math.min(100, (s.rep ?? 50) + 1));
      tk.loc = tr.to;
      let dailyExtra = 0;
      const day = dayOf(end);
      if (s.dayBonusDay !== day) { s.dayBonusDay = day; dailyExtra = Math.round(sum * 0.15); sum += dailyExtra; }
      s.money += sum;
      s.xp += 12 + Math.round(sum / 320);
      s.stats.own++;
      s.stats.earned += sum;
      log(s, end, t(lang, "logCargo", { cargo: cargoName(lang, j.offer.cargo), mass: fmtNum(lang, j.offer.mass, 1), unit: t(lang, "unitT") }), sum);
      if (dailyExtra) log(s, end, t(lang, "logDailyBonus"), dailyExtra);
      if (j.legsLeft > 1) {
        // следующая нога цепочки: сразу новый рейс из этого же места, бонус — за всю цепочку в конце
        const r = rand(s);
        const cls = cargoById(j.offer.cargo).cls;
        const outs = SITES.filter((q) => q.id !== tr.to && q.out.some((c) => cargoById(c).cls === cls));
        const dest = outs[Math.floor(r() * outs.length)];
        if (dest) {
          const cargo2 = dest.out.map(cargoById).find((c) => c.cls === cls)!.id;
          const km2 = tripKm(tr.to, dest.id);
          j.offer = { id: "o" + s.seq, cargo: cargo2, from: tr.to, to: dest.id, mass: j.offer.mass, fragile: r() < 0.25, pay: Math.round((jobPay(cargo2, j.offer.mass, km2) * (0.92 + r() * 0.2) * demandMult(cargo2, end) * (0.9 + s.rep / 500) * (km2 > 650 ? 1.15 : 1)) / 50) * 50, limit: Math.round(35 + (km2 * 1000) / 11) };
          j.legsLeft--;
          j.stage = "pickup";
          j.loaded = undefined;
          j.hits = 0;
          tk.trip = legTrip(s, tk, tr.to, dest.id, "", end);
          return;
        }
      }
      if (j.chainTot > 1) { const bonus = Math.round(j.offer.pay * 0.3); s.money += bonus; s.stats.earned += bonus; s.rep = Math.min(100, s.rep + 2); log(s, end, t(lang, "logChainBonus"), bonus); }
      tk.trip = undefined;
      s.job = null;
      makeOffers(s);
      return;
    }
  }
}

/** Доигрывает рейсы сотрудников до момента now (в том числе пока игрок был офлайн) */
export function settle(s: GameState, now: number) {
  const from = Math.max(s.last, now - OFFLINE_CAP);
  let income = 0, runs = 0;
  for (const t of s.fleet) {
    const d = t.driver ? s.staff.find((q) => q.id === t.driver) : undefined;
    if (!d) { if (s.job?.uid !== t.uid) { t.driver = undefined; t.trip = undefined; } continue; }
    if (!t.trip) t.trip = nextTrip(s, t, d, Math.max(from, s.last));
    if (t.trip.start + t.trip.dur < from) t.trip.start = from - t.trip.dur;
    let guard = 0;
    while (t.trip.start + t.trip.dur <= now && guard++ < 1200) {
      const tr: Trip = t.trip, end = tr.start + tr.dur;
      const net = tr.pay - tr.cost;
      s.money += net; income += net;
      if (tr.cargo) { runs++; d.runs++; s.stats.staff++; s.xp += Math.round(tr.pay / 900); if (d.skill < 5 && d.runs % 40 === 0) d.skill++; }
      s.stats.earned += net;
      s.stats.km += tripKm(tr.from, tr.to);
      t.km = (t.km ?? 0) + tripKm(tr.from, tr.to);
      t.loc = tr.to;
      t.cond -= 1.1 * (1 - (s.base.workshop - 1) * 0.12);
      if (t.cond < 35) { const c = repairPrice(s, t); s.money -= c; income -= c; t.cond = 100; }
      t.trip = nextTrip(s, t, d, end);
    }
  }
  settleJob(s, now);
  s.money = Math.round(s.money);
  if (runs > 0) {
    const lang = langOf(s), h = s.log[0];
    if (h && h.key === "drivers" && now - h.t < 60000) { h.amt += Math.round(income); h.runs = (h.runs ?? 0) + runs; h.text = t(lang, "logDriversRuns", { n: h.runs }); }
    else log(s, now, t(lang, "logDriversRuns", { n: runs }), Math.round(income), "drivers", runs);
  }
  s.last = now;
}

/** Средний доход сотрудников в минуту с учётом порожних рейсов */
export function passiveRate(s: GameState) {
  const KM = 1.2; // средняя длина рейса
  let v = 0;
  for (const t of s.fleet) {
    const d = t.driver && s.staff.find((q) => q.id === t.driver);
    if (!d) continue;
    const st = truckStats(t), all = CARGO.filter((c) => c.cls === st.cls);
    const mult = all.reduce((a, c) => a + c.mult, 0) / all.length;
    const share = SITES.filter((q) => q.out.some((c) => cargoById(c).cls === st.cls)).length / SITES.length;
    const gross = (1600 + Math.pow(st.cap * 0.775, 0.75) * KM * 3300) * mult * (1 + (s.base.warehouse - 1) * 0.06) * (0.6 + d.skill * 0.05);
    const speed = Math.min(st.speed, 25) * (0.5 + d.skill * 0.05) * (1 + (s.base.training - 1) * 0.07);
    v += ((gross * 0.84) / (2 - share) - KM * st.use * fuelPrice(s) * 0.5) / (((KM * 1000) / speed + 6) / 60);
  }
  return Math.round(v / 100) * 100;
}

/** ДТП с машиной игрока: повреждения всегда, штраф — если виновата наша машина */
export function incident(s: GameState, uid: string, sev: number, fault: boolean, now: number) {
  const tk = s.fleet.find((q) => q.uid === uid);
  if (!tk) return;
  const sv = Math.max(1, Math.min(4, Math.round(sev)));
  tk.cond = Math.max(5, tk.cond - (2 + sv * 3.5) * (1 - (s.base.workshop - 1) * 0.12));
  if (s.job?.uid === uid) s.job.hits++;
  const lang = langOf(s);
  if (fault) {
    const drv = tk.driver ? s.staff.find((q) => q.id === tk.driver) : undefined;
    const fine = Math.round(Math.min(Math.max(0, s.money), MODELS[tk.model].price * (0.006 + sv * 0.009)) * (drv ? 1 - 0.06 * (drv.skill - 1) : 1));
    s.rep = Math.max(0, (s.rep ?? 50) - 3);
    s.money -= fine;
    log(s, now, t(lang, "logCrashFine"), -fine);
  } else log(s, now, t(lang, "logCrash"), 0);
}

/** Учёт пробега активной машины */
export function drive(s: GameState, meters: number, hits: number, elapsed: number) {
  const t = s.fleet.find((q) => q.uid === s.active);
  if (!t) return;
  const m = Math.max(0, Math.min(meters, (elapsed / 1000 + 2) * 50)), st = truckStats(t);
  const h = Math.max(0, Math.min(12, Math.floor(hits)));
  t.fuel = Math.max(0, t.fuel - (m / 1000) * st.use);
  t.cond = Math.max(5, t.cond - (m / 1000) * 0.8 * (1 - (s.base.workshop - 1) * 0.12) - h * 1.2);
  if (s.job?.stage === "deliver") s.job.hits += h;
  s.stats.km += m / 1000;
  t.km = (t.km ?? 0) + m / 1000;
}

const near = (id: string, x: number, z: number, r: number) => Math.hypot(STOPS[id].x - x, STOPS[id].z - z) < r;
export const atService = (s: GameState, x: number, z: number) => near("b" + s.seat, x, z, 45);
export const atFuel = (s: GameState, x: number, z: number) => atService(s, x, z) || CITIES.some((_, i) => near("f" + i, x, z, 24));
const rubOf = (s: GameState) => (n: number) => fmtMoney(langOf(s), n);

/** Применяет действие. Возвращает текст ошибки либо сообщение об успехе. */
export function apply(s: GameState, a: Action, now: number): { error?: string; ok?: string; fx?: FxSound } {
  ensureUsed(s, now);
  const lang = langOf(s), rub = rubOf(s);
  const M = (k: Key, p?: Record<string, string | number>) => t(lang, k, p);
  const TK = (k: Key) => t(lang, k);
  const truck = (uid: string) => s.fleet.find((t) => t.uid === uid);
  const pay = (n: number) => { if (s.money < n) return false; s.money -= n; return true; };
  const need = (n: number) => ({ error: M("rNeedMoney", { sum: rub(n - s.money) }) });
  switch (a.type) {
    case "buy": {
      const m = MODELS[a.model];
      if (!m) return { error: M("rNoModel") };
      if (levelOf(s.xp) < m.level) return { error: M("rLevelOpens", { n: m.level }) };
      if (s.fleet.length >= GARAGE_SLOTS[s.base.garage]) return { error: M("rGarageFull") };
      if (!pay(m.price)) return need(m.price);
      s.seq++;
      s.fleet.push({ uid: "t" + s.seq, model: m.id, fuel: m.tank, cond: 100, up: { engine: 0, tank: 0, cargo: 0 }, loc: "b" + s.seat });
      log(s, now, M("logBuy", { name: m.name }), -m.price);
      return { ok: M("rBuyOk", { name: m.name }), fx: "buy" };
    }
    case "buyUsed": {
      const u = s.used!.find((q) => q.id === a.id);
      if (!u) return { error: M("rUsedGone") };
      if (s.fleet.length >= GARAGE_SLOTS[s.base.garage]) return { error: M("rGarageFull") };
      if (!pay(u.price)) return need(u.price);
      const m = MODELS[u.model];
      s.seq++;
      s.fleet.push({ uid: "t" + s.seq, model: m.id, fuel: Math.round(m.tank * u.fuelPct), cond: u.cond, km: u.km, up: { engine: 0, tank: 0, cargo: 0 }, loc: "b" + s.seat });
      s.used = s.used!.filter((q) => q !== u);
      s.used.push(genUsed(s));
      log(s, now, M("logBuyUsed", { name: m.name }), -u.price);
      return { ok: M("rUsedBought", { name: m.name }), fx: "buy" };
    }
    case "sell": {
      const t = truck(a.uid);
      if (!t) return { error: M("rTruckNotFound") };
      if (s.fleet.length < 2) return { error: M("rLastTruck") };
      if (t.driver) return { error: M("rRemoveDriver") };
      if (t.trip || s.job?.uid === t.uid) return { error: M("rTruckBusy") };
      const p = sellPrice(t);
      s.money += p;
      s.fleet = s.fleet.filter((q) => q !== t);
      log(s, now, M("logSell", { name: MODELS[t.model].name }), p);
      return { ok: M("rSoldOk", { sum: rub(p) }), fx: "buy" };
    }
    case "select": {
      const t = truck(a.uid);
      if (!t) return { error: M("rTruckNotFound") };
      s.active = t.uid;
      return { ok: M("rDrivingYou") };
    }
    case "accept": {
      const o = s.offers.find((q) => q.id === a.id);
      if (!o) return { error: M("rOrderGone") };
      if (s.job) return { error: M("rFinishCurrent") };
      const free = s.fleet.filter((q) => !q.driver && !q.trip);
      const want = cargoById(o.cargo);
      const fit = free.filter((q) => { const st = truckStats(q); return st.cls === want.cls && st.cap >= o.mass; });
      if (!fit.length) {
        if (!free.length) return { error: M("rNoFreeTruck") };
        const st = truckStats(free[0]);
        if (st.cls !== want.cls) return { error: M("rNeedBodyType") };
        return { error: M("rTooHeavy", { mass: fmtNum(lang, o.mass, 1), cap: fmtNum(lang, st.cap, 1) }) };
      }
      const t = fit.find((q) => q.uid === s.active) ?? fit.sort((x, y) => truckStats(y).cap - truckStats(x).cap)[0];
      s.job = { offer: o, stage: "pickup", accepted: now, hits: 0, uid: t.uid, legsLeft: o.chain ?? 1, chainTot: o.chain ?? 1 };
      t.trip = legTrip(s, t, t.loc, o.from, "", now);
      s.offers = s.offers.filter((q) => q !== o);
      return { ok: M("rAccepted"), fx: "confirm" };
    }
    case "cancel": {
      if (!s.job) return { error: M("rNoActiveJob") };
      const fine = s.job.stage === "deliver" ? Math.min(Math.max(0, s.money), Math.round(s.job.offer.pay * 0.15)) : 0;
      s.money -= fine;
      s.rep = Math.max(0, (s.rep ?? 50) - 6);
      if (fine) log(s, now, M("logFine"), -fine);
      const jt = s.fleet.find((q) => q.uid === s.job!.uid);
      if (jt) { jt.trip = undefined; jt.loc = "b" + s.seat; }
      s.job = null;
      makeOffers(s);
      return { ok: fine ? M("rCancelledFine", { sum: rub(fine) }) : M("rCancelled") };
    }
    case "refuel": {
      const t = truck(a.uid);
      if (!t) return { error: M("rTruckNotFound") };
      const st = truckStats(t), want = st.tank - t.fuel;
      if (want < 0.5) return { error: M("rTankFull") };
      const price = fuelPrice(s) * (atFuel(s, a.x, a.z) || t.uid !== s.job?.uid ? 1 : 2.2);
      const l = Math.min(want, Math.max(0, s.money) / price);
      if (l < 1) { t.fuel = Math.max(t.fuel, Math.min(st.tank, 8)); return { ok: M("rCanister") }; }
      s.money -= Math.round(l * price);
      t.fuel += l;
      log(s, now, M("logFuel", { l: Math.round(l) }), -Math.round(l * price));
      return { ok: M("rRefuelOk", { l: Math.round(l), sum: rub(l * price) }) };
    }
    case "repair": {
      const t = truck(a.uid);
      if (!t) return { error: M("rTruckNotFound") };
      if (t.cond > 99) return { error: M("rTruckFine") };
      const c = Math.round(repairPrice(s, t) * (atService(s, a.x, a.z) || t.uid !== s.job?.uid ? 1 : 2));
      if (!pay(c)) return need(c);
      t.cond = 100;
      log(s, now, M("logRepair", { name: MODELS[t.model].name }), -c);
      return { ok: M("rRepairOk", { sum: rub(c) }) };
    }
    case "upgrade": {
      const t = truck(a.uid);
      if (!t || !(a.key in UP_INFO)) return { error: M("rTruckNotFound") };
      if (t.up[a.key] >= 5) return { error: M("rUpgradedMax") };
      const c = upCost(t, a.key);
      if (!pay(c)) return need(c);
      t.up[a.key]++;
      log(s, now, M("logUpgrade", { up: TK(("upn_" + a.key) as Key), name: MODELS[t.model].name }), -c);
      return { ok: M("rUpgraded", { name: TK(("upn_" + a.key) as Key), n: t.up[a.key] }) };
    }
    case "base": {
      if (!(a.key in BASE_INFO)) return { error: M("rNoBuilding") };
      const l = s.base[a.key];
      if (l >= MAX_LEVEL) return { error: M("rBuiltMax") };
      const c = baseCost(a.key, l);
      if (!pay(c)) return need(c);
      s.base[a.key]++;
      log(s, now, M("logBase", { base: t(lang, ("bname_" + a.key) as Key), n: l + 1 }), -c);
      return { ok: M("rBuilt", { name: t(lang, ("bname_" + a.key) as Key), n: l + 1 }) };
    }
    case "hire": {
      const d = s.pool.find((q) => q.id === a.id);
      if (!d) return { error: M("rCandidateGone") };
      if (s.staff.length >= OFFICE_SLOTS[s.base.office]) return { error: M("rNoWorkplaces") };
      const c = hireCost(d);
      if (!pay(c)) return need(c);
      s.staff.push(d);
      s.pool = s.pool.filter((q) => q !== d);
      s.pool.push(newStaff(s));
      log(s, now, M("logHire", { name: d.name }), -c);
      return { ok: M("rHired", { name: d.name }) };
    }
    case "fire": {
      s.fleet.forEach((t) => { if (t.driver === a.id) { t.driver = undefined; t.trip = undefined; t.loc = "b" + s.seat; } });
      s.staff = s.staff.filter((q) => q.id !== a.id);
      return { ok: M("rFired") };
    }
    case "assign": {
      const d = s.staff.find((q) => q.id === a.id);
      if (!d) return { error: M("rDriverNotFound") };
      const t = a.uid ? truck(a.uid) : undefined;
      if (a.uid && !t) return { error: M("rTruckNotFound") };
      if (t?.uid === s.job?.uid || t?.trip) return { error: M("rFinishCurrent") }; // машина на вашем заказе занята
      if (t?.driver && t.driver !== d.id) return { error: M("rTruckBusy") };
      s.fleet.forEach((q) => { if (q.driver === d.id && q !== t) { q.driver = undefined; q.trip = undefined; q.loc = "b" + s.seat; } });
      if (t && t.driver !== d.id) { t.driver = d.id; t.loc = "b" + s.seat; t.trip = nextTrip(s, t, d, now); }
      return { ok: t ? M("rDriverLeft", { name: d.name }) : M("rDriverResting", { name: d.name }) };
    }
    case "refresh": {
      if (!pay(300)) return need(300);
      makeOffers(s);
      return { ok: M("rNewOrders") };
    }
    case "rename": {
      const n = String(a.name).trim().slice(0, 22);
      if (n.length < 2) return { error: M("rShortName") };
      s.company = n;
      return { ok: M("rRenamed") };
    }
    case "lang": {
      if (isLang(a.lang)) s.lang = a.lang;
      return { ok: t(langOf(s), "rLangOk") };
    }
    default:
      return { error: M("rUnknownAction") };
  }
}
