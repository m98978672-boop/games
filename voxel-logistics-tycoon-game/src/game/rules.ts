import { MODELS, STARTER_MODEL, type CargoClass } from "./catalog";
import { rng } from "./voxel";
import { CARGO, CITIES, SITES, STOPS, cargoById, tripKm } from "./world";

export type BaseKey = "garage" | "warehouse" | "fuel" | "workshop" | "office" | "training";
export type UpKey = "engine" | "tank" | "cargo";

export interface Trip { from: string; to: string; cargo: string; start: number; dur: number; pay: number; cost: number }
export interface Truck {
  uid: string;
  model: number;
  fuel: number; // литры
  cond: number; // 0..100
  up: Record<UpKey, number>;
  driver?: string;
  trip?: Trip;
  loc: string;
}
export interface Staff { id: string; name: string; skill: number; runs: number }
export interface Offer { id: string; cargo: string; from: string; to: string; mass: number; pay: number; limit: number; fragile: boolean }
export interface Job { offer: Offer; stage: "pickup" | "deliver"; accepted: number; loaded?: number; hits: number }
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
  log: { t: number; text: string; amt: number }[];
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
  | { type: "pickup"; x: number; z: number }
  | { type: "deliver"; x: number; z: number }
  | { type: "refuel"; uid: string; x: number; z: number }
  | { type: "repair"; uid: string; x: number; z: number }
  | { type: "upgrade"; uid: string; key: UpKey }
  | { type: "base"; key: BaseKey }
  | { type: "hire"; id: string }
  | { type: "fire"; id: string }
  | { type: "assign"; id: string; uid: string | null }
  | { type: "refresh" }
  | { type: "rename"; name: string };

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

export const levelOf = (xp: number) => 1 + Math.floor(Math.pow(xp / 60, 0.55));
export const xpFor = (level: number) => Math.ceil(60 * Math.pow(level - 1, 1 / 0.55));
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
export const fuelPrice = (s: GameState) => FUEL_PRICE * (1 - (s.base.fuel - 1) * 0.1);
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
    const cargo = pool[Math.floor(r() * pool.length)];
    const from = SITES.filter((q) => q.out.includes(cargo.id));
    const a = from[Math.floor(r() * from.length)];
    const bs = SITES.filter((q) => q.id !== a.id && (i % 3 === 0 || q.city !== a.city));
    const b = bs[Math.floor(r() * bs.length)];
    const caps = { box: 6, flat: 10, fridge: 8, bulk: 14, tank: 12, cont: 20, cars: 10, heavy: 40 };
    const mass = Math.max(0.2, Math.round((st ? st.cap * (0.55 + r() * 0.45) : caps[cargo.cls] * (0.4 + r())) * 10) / 10);
    const km = tripKm(a.id, b.id), fragile = r() < 0.25;
    s.offers.push({
      id: "o" + s.seq, cargo: cargo.id, from: a.id, to: b.id, mass, fragile,
      pay: Math.round((jobPay(cargo.id, mass, km) * (fragile ? 1.2 : 1) * (0.92 + r() * 0.2)) / 50) * 50,
      limit: Math.round(35 + (km * 1000) / 11),
    });
  }
}

export function newGame(seat: number, company: string, now: number): GameState {
  const m = MODELS[STARTER_MODEL];
  const s: GameState = {
    v: 1, company, money: 30000, xp: 0, seat, seq: Math.floor(now / 1000) % 100000, last: now,
    base: { garage: 1, warehouse: 1, fuel: 1, workshop: 1, office: 1, training: 1 },
    fleet: [{ uid: "t1", model: STARTER_MODEL, fuel: m.tank, cond: 100, up: { engine: 0, tank: 0, cargo: 0 }, loc: "b" + seat }],
    active: "t1", staff: [], pool: [], offers: [], job: null, log: [], stats: { own: 0, staff: 0, km: 0, earned: 0 },
  };
  s.pool = [newStaff(s), newStaff(s), newStaff(s)];
  makeOffers(s);
  return s;
}

const log = (s: GameState, t: number, text: string, amt: number) => {
  s.log.unshift({ t, text, amt });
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

/** Доигрывает рейсы сотрудников до момента now (в том числе пока игрок был офлайн) */
export function settle(s: GameState, now: number) {
  const from = Math.max(s.last, now - OFFLINE_CAP);
  let income = 0, runs = 0;
  for (const t of s.fleet) {
    const d = t.driver ? s.staff.find((q) => q.id === t.driver) : undefined;
    if (!d) { t.driver = undefined; t.trip = undefined; continue; }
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
      t.loc = tr.to;
      t.cond -= 1.1 * (1 - (s.base.workshop - 1) * 0.12);
      if (t.cond < 35) { const c = repairPrice(s, t); s.money -= c; income -= c; t.cond = 100; }
      t.trip = nextTrip(s, t, d, end);
    }
  }
  s.money = Math.round(s.money);
  if (runs > 0) {
    const h = s.log[0];
    if (h && h.text.startsWith("Рейсы водителей") && now - h.t < 60000) { h.amt += Math.round(income); h.text = `Рейсы водителей: ${(parseInt(h.text.split(": ")[1]) || 0) + runs}`; }
    else log(s, now, `Рейсы водителей: ${runs}`, Math.round(income));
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
}

const near = (id: string, x: number, z: number, r: number) => Math.hypot(STOPS[id].x - x, STOPS[id].z - z) < r;
export const atService = (s: GameState, x: number, z: number) => near("b" + s.seat, x, z, 45);
export const atFuel = (s: GameState, x: number, z: number) => atService(s, x, z) || CITIES.some((_, i) => near("f" + i, x, z, 24));
const rub = (n: number) => Math.round(n).toLocaleString("ru-RU") + "\u00a0₽";

/** Применяет действие. Возвращает текст ошибки либо сообщение об успехе. */
export function apply(s: GameState, a: Action, now: number): { error?: string; ok?: string } {
  const truck = (uid: string) => s.fleet.find((t) => t.uid === uid);
  const pay = (n: number) => { if (s.money < n) return false; s.money -= n; return true; };
  const need = (n: number) => ({ error: `Не хватает ${rub(n - s.money)}` });
  switch (a.type) {
    case "buy": {
      const m = MODELS[a.model];
      if (!m) return { error: "Нет такой модели" };
      if (levelOf(s.xp) < m.level) return { error: `Откроется на уровне ${m.level}` };
      if (s.fleet.length >= GARAGE_SLOTS[s.base.garage]) return { error: "В гараже нет места. Расширьте гараж на базе" };
      if (!pay(m.price)) return need(m.price);
      s.seq++;
      s.fleet.push({ uid: "t" + s.seq, model: m.id, fuel: m.tank, cond: 100, up: { engine: 0, tank: 0, cargo: 0 }, loc: "b" + s.seat });
      log(s, now, `Покупка: ${m.name}`, -m.price);
      return { ok: `${m.name} стоит на вашей базе` };
    }
    case "sell": {
      const t = truck(a.uid);
      if (!t) return { error: "Машина не найдена" };
      if (s.fleet.length < 2) return { error: "Последнюю машину продать нельзя" };
      if (t.uid === s.active) return { error: "Сначала пересядьте в другую машину" };
      if (t.driver) return { error: "Сначала снимите водителя" };
      const p = sellPrice(t);
      s.money += p;
      s.fleet = s.fleet.filter((q) => q !== t);
      log(s, now, `Продажа: ${MODELS[t.model].name}`, p);
      return { ok: `Продано за ${rub(p)}` };
    }
    case "select": {
      const t = truck(a.uid);
      if (!t) return { error: "Машина не найдена" };
      if (t.driver) return { error: "Машина занята водителем" };
      if (s.job) return { error: "Сначала завершите заказ" };
      s.active = t.uid;
      t.loc = "b" + s.seat;
      return { ok: "Вы за рулём" };
    }
    case "accept": {
      const o = s.offers.find((q) => q.id === a.id), t = truck(s.active);
      if (!o || !t) return { error: "Заказ уже недоступен" };
      if (s.job) return { error: "Сначала завершите текущий заказ" };
      const st = truckStats(t);
      if (st.cls !== cargoById(o.cargo).cls) return { error: "Нужен другой тип кузова" };
      if (st.cap < o.mass) return { error: `Груз ${o.mass} т, а машина берёт ${st.cap} т` };
      s.job = { offer: o, stage: "pickup", accepted: now, hits: 0 };
      s.offers = s.offers.filter((q) => q !== o);
      return { ok: "Заказ принят. Едем на погрузку" };
    }
    case "cancel": {
      if (!s.job) return { error: "Нет активного заказа" };
      const fine = s.job.stage === "deliver" ? Math.min(Math.max(0, s.money), Math.round(s.job.offer.pay * 0.15)) : 0;
      s.money -= fine;
      if (fine) log(s, now, "Штраф за отказ", -fine);
      s.job = null;
      makeOffers(s);
      return { ok: fine ? `Заказ отменён, штраф ${rub(fine)}` : "Заказ отменён" };
    }
    case "pickup": {
      if (!s.job || s.job.stage !== "pickup") return { error: "Нет заказа на погрузку" };
      if (!near(s.job.offer.from, a.x, a.z, 26)) return { error: "Подъезжайте к зоне погрузки" };
      s.job.stage = "deliver";
      s.job.loaded = now;
      return { ok: "Груз на борту" };
    }
    case "deliver": {
      const j = s.job;
      if (!j || j.stage !== "deliver") return { error: "Кузов пуст" };
      if (!near(j.offer.to, a.x, a.z, 26)) return { error: "Подъезжайте к зоне разгрузки" };
      const A = STOPS[j.offer.from], B = STOPS[j.offer.to], sec = (now - j.loaded!) / 1000;
      if (sec < Math.hypot(A.x - B.x, A.z - B.z) / 60) return { error: "Груз ещё оформляют" };
      let k = 1 + (s.base.warehouse - 1) * 0.06;
      const notes: string[] = [];
      if (sec <= j.offer.limit * 0.5) { k += 0.2; notes.push("экспресс +20%"); }
      if (sec <= j.offer.limit) { k += 0.25; notes.push("в срок +25%"); }
      if (j.offer.fragile) { const p = Math.min(0.5, j.hits * 0.05); if (p) { k -= p; notes.push(`бой груза −${Math.round(p * 100)}%`); } }
      const sum = Math.round(j.offer.pay * k);
      s.money += sum;
      s.xp += 12 + Math.round(sum / 320);
      s.stats.own++;
      s.stats.earned += sum;
      log(s, now, `${cargoById(j.offer.cargo).name}, ${j.offer.mass} т`, sum);
      s.job = null;
      makeOffers(s);
      return { ok: `Оплата ${rub(sum)}${notes.length ? " (" + notes.join(", ") + ")" : ""}` };
    }
    case "refuel": {
      const t = truck(a.uid);
      if (!t) return { error: "Машина не найдена" };
      const st = truckStats(t), want = st.tank - t.fuel;
      if (want < 0.5) return { error: "Бак полный" };
      const price = fuelPrice(s) * (atFuel(s, a.x, a.z) || t.uid !== s.active ? 1 : 2.2);
      const l = Math.min(want, Math.max(0, s.money) / price);
      if (l < 1) { t.fuel = Math.max(t.fuel, Math.min(st.tank, 8)); return { ok: "Коллеги поделились канистрой: 8 л" }; }
      s.money -= Math.round(l * price);
      t.fuel += l;
      log(s, now, `Топливо, ${Math.round(l)} л`, -Math.round(l * price));
      return { ok: `Залито ${Math.round(l)} л за ${rub(l * price)}` };
    }
    case "repair": {
      const t = truck(a.uid);
      if (!t) return { error: "Машина не найдена" };
      if (t.cond > 99) return { error: "Машина исправна" };
      const c = Math.round(repairPrice(s, t) * (atService(s, a.x, a.z) || t.uid !== s.active ? 1 : 2));
      if (!pay(c)) return need(c);
      t.cond = 100;
      log(s, now, `Ремонт: ${MODELS[t.model].name}`, -c);
      return { ok: `Ремонт выполнен, ${rub(c)}` };
    }
    case "upgrade": {
      const t = truck(a.uid);
      if (!t || !(a.key in UP_INFO)) return { error: "Машина не найдена" };
      if (t.up[a.key] >= 5) return { error: "Улучшено до предела" };
      const c = upCost(t, a.key);
      if (!pay(c)) return need(c);
      t.up[a.key]++;
      log(s, now, `${UP_INFO[a.key].name}: ${MODELS[t.model].name}`, -c);
      return { ok: `${UP_INFO[a.key].name}: ступень ${t.up[a.key]}` };
    }
    case "base": {
      if (!(a.key in BASE_INFO)) return { error: "Нет такой постройки" };
      const l = s.base[a.key];
      if (l >= MAX_LEVEL) return { error: "Построено полностью" };
      const c = baseCost(a.key, l);
      if (!pay(c)) return need(c);
      s.base[a.key]++;
      log(s, now, `${BASE_INFO[a.key].name}, уровень ${l + 1}`, -c);
      return { ok: `${BASE_INFO[a.key].name}: уровень ${l + 1}` };
    }
    case "hire": {
      const d = s.pool.find((q) => q.id === a.id);
      if (!d) return { error: "Кандидат уже ушёл" };
      if (s.staff.length >= OFFICE_SLOTS[s.base.office]) return { error: "Нет рабочих мест. Расширьте офис на базе" };
      const c = hireCost(d);
      if (!pay(c)) return need(c);
      s.staff.push(d);
      s.pool = s.pool.filter((q) => q !== d);
      s.pool.push(newStaff(s));
      log(s, now, `Найм: ${d.name}`, -c);
      return { ok: `${d.name} в штате. Назначьте машину` };
    }
    case "fire": {
      s.fleet.forEach((t) => { if (t.driver === a.id) { t.driver = undefined; t.trip = undefined; t.loc = "b" + s.seat; } });
      s.staff = s.staff.filter((q) => q.id !== a.id);
      return { ok: "Договор расторгнут" };
    }
    case "assign": {
      const d = s.staff.find((q) => q.id === a.id);
      if (!d) return { error: "Водитель не найден" };
      const t = a.uid ? truck(a.uid) : undefined;
      if (a.uid && !t) return { error: "Машина не найдена" };
      if (t?.uid === s.active) return { error: "На этой машине ездите вы" };
      if (t?.driver && t.driver !== d.id) return { error: "Машина уже занята" };
      s.fleet.forEach((q) => { if (q.driver === d.id && q !== t) { q.driver = undefined; q.trip = undefined; q.loc = "b" + s.seat; } });
      if (t && t.driver !== d.id) { t.driver = d.id; t.loc = "b" + s.seat; t.trip = nextTrip(s, t, d, now); }
      return { ok: t ? `${d.name} выехал в рейс` : `${d.name} отдыхает` };
    }
    case "refresh": {
      if (!pay(300)) return need(300);
      makeOffers(s);
      return { ok: "Новые заказы получены" };
    }
    case "rename": {
      const n = String(a.name).trim().slice(0, 22);
      if (n.length < 2) return { error: "Слишком короткое название" };
      s.company = n;
      return { ok: "Название изменено" };
    }
    default:
      return { error: "Неизвестное действие" };
  }
}
