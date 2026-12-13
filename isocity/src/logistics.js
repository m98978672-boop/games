import { CITIES } from './world.js?v=steady-cruise-1';
import { severity } from './incidents.js?v=steady-cruise-1';
import { ROAD_TYPES } from './road-rules.js?v=steady-cruise-1';
// Игровые правила перевозок без зависимости от браузера и Three.js.
export const TRUCKS = {
  pickup: { name: 'Пикап', capacity: 3, price: 0, maxSpeed: 110 / 3.6 },
  box: { name: 'Фургон-грузовик', capacity: 8, price: 6000, maxSpeed: 90 / 3.6 },
  dump: { name: 'Самосвал', capacity: 12, price: 11000, maxSpeed: 80 / 3.6 },
  semi: { name: 'Седельный тягач', capacity: 20, price: 19000, maxSpeed: 90 / 3.6, reputation: 30, delay: 40 },
};
export const DEPOTS = [
  { id: 'warehouse', name: 'Северный склад', i: 3, j: 3 },
  { id: 'market', name: 'Городской рынок', i: 7, j: 3 },
  { id: 'factory', name: 'Завод', i: 8, j: 7 },
  { id: 'port', name: 'Грузовой терминал', i: 3, j: 8 },
  { id: 'west', name: 'Западная база', i: 1, j: 10 },
  { id: 'east', name: 'Восточный логопарк', i: 10, j: 1 },
  ...[0, 2, 7].map(edge => ({ id: `forest-${edge}`, name: `Лесная база · трасса ${CITIES[edge]} — ${CITIES[(edge + 1) % CITIES.length]}`, edge, remote: true })),
  { id: 'farm-0', name: 'Ферма в полях', edge: 0, remote: true, node: 0, side: -1 },
  { id: 'mountain-0', name: 'Горная станция', edge: 0, remote: true, node: 10, side: 1 },
  { id: 'river-2', name: 'Речная пристань', edge: 2, remote: true, node: 1, side: -1 },
  ...CITIES.slice(1).map((name, index) => ({ id: `city-${index + 1}`, name: `${name}: склад`, city: index + 1, i: 5, j: 5 })),
];
export const DEALER = { id: 'dealer', name: 'Дилер грузовиков', i: 3, j: 5 };
export const SERVICE = { id: 'service', name: 'АЗС и сервис', i: 2, j: 5 };
export const FUEL_PRICE = 40;
export const REPAIR_PRICE = 25;
const JOBS = [
  { cargo: 'Продукты', from: 'warehouse', to: 'market', weight: 2, pay: 2500, rep: 10 },
  { cargo: 'Запчасти', from: 'market', to: 'factory', weight: 3, pay: 3000, rep: 10 },
  { cargo: 'Стройматериалы', from: 'factory', to: 'port', weight: 6, pay: 5200, rep: 15 },
  { cargo: 'Промышленное оборудование', from: 'port', to: 'warehouse', weight: 10, pay: 8000, rep: 20 },
  { cargo: 'Контейнеры', from: 'warehouse', to: 'factory', weight: 18, pay: 13000, rep: 25 },
  { cargo: 'Посылки в пригород', from: 'warehouse', to: 'west', weight: 3, pay: 4500, rep: 12 },
  { cargo: 'Дальняя доставка', from: 'west', to: 'east', weight: 8, pay: 9500, rep: 20 },
  { cargo: 'Тяжёлая техника', from: 'east', to: 'port', weight: 18, pay: 16000, rep: 30 },
  ...CITIES.slice(1).map((name, index) => ({ cargo: `Груз в ${name}`, from: 'warehouse', to: `city-${index + 1}`, weight: index < 3 ? 3 : index < 7 ? 8 : 18, pay: 6000 + index * 1200, rep: 15 + index * 2 })),
  { cargo: 'Припасы лесникам', from: 'warehouse', to: 'forest-0', weight: 3, pay: 7200, rep: 15 },
  { cargo: 'Оборудование лесной станции', from: 'warehouse', to: 'forest-2', weight: 3, pay: 10500, rep: 20 },
  { cargo: 'Материалы на лесную базу', from: 'factory', to: 'forest-7', weight: 6, pay: 16000, rep: 25 },
  { cargo: 'Семена на ферму', from: 'warehouse', to: 'farm-0', weight: 2, pay: 8000, rep: 16 },
  { cargo: 'Припасы на горную станцию', from: 'warehouse', to: 'mountain-0', weight: 3, pay: 11000, rep: 20 },
  { cargo: 'Оборудование для пристани', from: 'warehouse', to: 'river-2', weight: 3, pay: 13000, rep: 22 },
];
export function initialState() {
  return { money: 1000, reputation: 0, completed: 0, owned: ['pickup'], truck: 'pickup', job: null, operation: null, pending: null, fleet: { pickup: { fuel: 100, condition: 100 } }, earnings: 0, expenses: 0, accidents: 0 };
}
export function offers(state) {
  // Новые перевозки открываются грузоподъёмностью, а не случайностью.
  return JOBS.map((job, index) => ({ ...job, id: index }));
}
export function takeJob(state, id) {
  const job = offers(state).find(j => j.id === id);
  if (!job) return 'Заказ не найден';
  if (state.job) return 'Сначала завершите текущую доставку';
  if (job.weight > TRUCKS[state.truck].capacity) return 'Недостаточная грузоподъёмность';
  state.job = { id, stage: 'pickup' };
  return null;
}
export function jobInfo(state) { return state.job ? offers(state).find(j => j.id === state.job.id) : null; }
export function advanceJob(state, depotId) {
  const job = jobInfo(state);
  if (!job) return null;
  if (state.job.stage === 'pickup' && depotId === job.from) {
    state.job.stage = 'delivery';
    return { type: 'pickup', job };
  }
  if (state.job.stage === 'delivery' && depotId === job.to) {
    state.money += job.pay; state.earnings += job.pay; state.reputation += job.rep; state.completed++;
    state.job = null;
    return { type: 'delivery', job };
  }
  return null;
}
// Погрузка и разгрузка занимают игровое время; состояние операции сохраняется.
export function startCargoOperation(state, depotId) {
  const job = jobInfo(state);
  if (!job || state.operation || !state.job || (state.job.stage === 'pickup' ? job.from : job.to) !== depotId) return false;
  const total = 10 + job.weight * 2;
  state.operation = { jobId: job.id, stage: state.job.stage, depotId, remaining: total, total };
  return true;
}
export function advanceCargoOperation(state, seconds) {
  const op = state.operation;
  if (!op || !Number.isFinite(seconds) || seconds < 0) return null;
  op.remaining = Math.max(0, op.remaining - seconds);
  if (op.remaining > 0) return null;
  state.operation = null;
  return advanceJob(state, op.depotId);
}
export function cancelJob(state) {
  if (!state.job) return false;
  state.reputation = Math.max(0, state.reputation - 5);
  state.job = null; state.operation = null;
  return true;
}
export function acquireTruck(state, kind, atDealer) {
  const truck = TRUCKS[kind];
  if (!truck || kind === 'pickup') return 'Модель недоступна';
  if (!atDealer) return 'Подъезжайте к дилеру';
  if (state.owned.includes(kind)) return 'Этот грузовик уже куплен';
  if (state.pending) return 'Сначала получите заказанный грузовик';
  if (state.reputation < (truck.reputation || 0)) return `Нужна репутация ${truck.reputation}`;
  if (state.money < truck.price) return 'Недостаточно денег';
  state.money -= truck.price; state.expenses += truck.price;
  if (truck.delay) state.pending = { kind, remaining: truck.delay };
  else { state.owned.push(kind); state.fleet[kind] = { fuel: 100, condition: 100 }; }
  return null;
}
export function advanceOrder(state, dt) {
  if (state.pending) state.pending.remaining = Math.max(0, state.pending.remaining - dt);
}
export function collectTruck(state, atDealer) {
  if (!atDealer) return 'Подъезжайте к дилеру';
  if (!state.pending || state.pending.remaining > 0) return 'Грузовик ещё не прибыл';
  state.owned.push(state.pending.kind); state.fleet[state.pending.kind] = { fuel: 100, condition: 100 }; state.pending = null;
  return null;
}
export function switchTruck(state, kind, atDealer) {
  if (!atDealer) return 'Подъезжайте к дилеру';
  if (!state.owned.includes(kind) || !TRUCKS[kind]) return 'Грузовик не принадлежит вам';
  if (jobInfo(state)?.weight > TRUCKS[kind].capacity) return 'Груз не поместится в этот грузовик';
  state.truck = kind;
  return null;
}
export function restoreState(data) {
  const fallback = initialState();
  if (!data || typeof data !== 'object' || !Number.isFinite(data.money) || data.money < 0 || !Number.isFinite(data.reputation) || data.reputation < 0) return fallback;
  const owned = Array.isArray(data.owned) ? [...new Set(data.owned.filter(k => Object.hasOwn(TRUCKS, k)))] : [];
  if (!owned.includes('pickup')) owned.push('pickup');
  const state = { ...fallback, money: data.money, reputation: data.reputation, completed: Number.isInteger(data.completed) && data.completed >= 0 ? data.completed : 0, owned, truck: owned.includes(data.truck) ? data.truck : 'pickup' };
  state.fleet = Object.fromEntries(owned.map(kind => {
    const value = data.fleet?.[kind];
    const clamp = (n, fallback) => Number.isFinite(n) ? Math.max(0, Math.min(100, n)) : fallback;
    return [kind, { fuel: clamp(value?.fuel, 100), condition: clamp(value?.condition, 100) }];
  }));
  for (const key of ['earnings', 'expenses', 'accidents']) state[key] = Number.isFinite(data[key]) && data[key] >= 0 ? data[key] : 0;
  if (data.pending && TRUCKS[data.pending.kind]?.delay && !owned.includes(data.pending.kind) && Number.isFinite(data.pending.remaining) && data.pending.remaining >= 0) state.pending = { kind: data.pending.kind, remaining: data.pending.remaining };
  if (data.job && Number.isInteger(data.job.id) && ['pickup', 'delivery'].includes(data.job.stage)) {
    const job = JOBS[data.job.id];
    if (job && job.weight <= TRUCKS[state.truck].capacity) state.job = { id: data.job.id, stage: data.job.stage };
  }
  const op = data.operation, job = jobInfo(state);
  if (job && op && op.jobId === job.id && op.stage === state.job.stage && op.depotId === (op.stage === 'pickup' ? job.from : job.to)
      && Number.isFinite(op.total) && op.total === 10 + job.weight * 2 && Number.isFinite(op.remaining) && op.remaining > 0 && op.remaining <= op.total) {
    state.operation = { jobId: op.jobId, stage: op.stage, depotId: op.depotId, remaining: op.remaining, total: op.total };
  }
  return state;
}

// Баланс, топливо и состояние относятся к конкретному купленному грузовику.
export function vehicleStatus(state) { return state.fleet[state.truck]; }
export function burnFuel(state, metres, roadType) {
  const status = vehicleStatus(state);
  const load = state.job?.stage === 'delivery' ? (jobInfo(state)?.weight || 0) : 0;
  const sizeFactor = 1 + TRUCKS[state.truck].capacity * 0.025 + load * 0.02;
  const used = Math.min(status.fuel, Math.max(0, metres) * 0.018 * sizeFactor * (ROAD_TYPES[roadType]?.fuelFactor || 1));
  status.fuel = Math.max(0, status.fuel - used);
  return used;
}
export function refuel(state, atService) {
  if (!atService) return 'Остановитесь у АЗС';
  const status = vehicleStatus(state);
  const litres = Math.min(100 - status.fuel, Math.floor(state.money / FUEL_PRICE));
  if (litres < 0.01) return status.fuel > 99.99 ? 'Бак уже полон' : 'Недостаточно денег на топливо';
  const cost = Math.min(state.money, Math.ceil(litres * FUEL_PRICE));
  status.fuel = Math.min(100, status.fuel + litres); state.money -= cost; state.expenses += cost;
  return null;
}
export function repair(state, atService) {
  if (!atService) return 'Остановитесь у сервиса';
  const status = vehicleStatus(state);
  const points = Math.min(100 - status.condition, Math.floor(state.money / REPAIR_PRICE));
  if (points < 0.01) return status.condition > 99.99 ? 'Ремонт не нужен' : 'Недостаточно денег на ремонт';
  const cost = Math.min(state.money, Math.ceil(points * REPAIR_PRICE));
  status.condition = Math.min(100, status.condition + points); state.money -= cost; state.expenses += cost;
  return null;
}
export function emergencyFuel(state) {
  const status = vehicleStatus(state);
  if (status.fuel > 1) return 'Аварийная доставка доступна при почти пустом баке';
  const cost = Math.min(state.money, 400);
  status.fuel = Math.min(100, status.fuel + 8); state.money -= cost; state.expenses += cost;
  state.reputation = Math.max(0, state.reputation - 2);
  return null;
}
export function recordAccident(state, joules) {
  const effect = severity(joules), status = vehicleStatus(state);
  const charged = Math.min(state.money, effect.penalty);
  state.money -= charged; state.expenses += charged; state.accidents++;
  state.reputation = Math.max(0, state.reputation - effect.reputation);
  status.condition = Math.max(0, status.condition - effect.damage);
  return { ...effect, charged, kilojoules: Math.round(joules / 1000) };
}
