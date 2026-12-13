// Игровые правила перевозок без зависимости от браузера и Three.js.
export const TRUCKS = {
  pickup: { name: 'Пикап', capacity: 3, price: 0, maxSpeed: 13 },
  box: { name: 'Фургон-грузовик', capacity: 8, price: 6000, maxSpeed: 11 },
  dump: { name: 'Самосвал', capacity: 12, price: 11000, maxSpeed: 10 },
  semi: { name: 'Седельный тягач', capacity: 20, price: 19000, maxSpeed: 10, reputation: 30, delay: 40 },
};
export const DEPOTS = [
  { id: 'warehouse', name: 'Северный склад', i: 1, j: 1 },
  { id: 'market', name: 'Городской рынок', i: 5, j: 1 },
  { id: 'factory', name: 'Завод', i: 6, j: 5 },
  { id: 'port', name: 'Грузовой терминал', i: 1, j: 6 },
];
export const DEALER = { id: 'dealer', name: 'Дилер грузовиков', i: 1, j: 3 };
const JOBS = [
  { cargo: 'Продукты', from: 'warehouse', to: 'market', weight: 2, pay: 2500, rep: 10 },
  { cargo: 'Запчасти', from: 'market', to: 'factory', weight: 3, pay: 3000, rep: 10 },
  { cargo: 'Стройматериалы', from: 'factory', to: 'port', weight: 6, pay: 5200, rep: 15 },
  { cargo: 'Промышленное оборудование', from: 'port', to: 'warehouse', weight: 10, pay: 8000, rep: 20 },
  { cargo: 'Контейнеры', from: 'warehouse', to: 'factory', weight: 18, pay: 13000, rep: 25 },
];
export function initialState() {
  return { money: 1000, reputation: 0, completed: 0, owned: ['pickup'], truck: 'pickup', job: null, pending: null };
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
    state.money += job.pay; state.reputation += job.rep; state.completed++;
    state.job = null;
    return { type: 'delivery', job };
  }
  return null;
}
export function cancelJob(state) {
  if (!state.job) return false;
  state.reputation = Math.max(0, state.reputation - 5);
  state.job = null;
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
  state.money -= truck.price;
  if (truck.delay) state.pending = { kind, remaining: truck.delay };
  else state.owned.push(kind);
  return null;
}
export function advanceOrder(state, dt) {
  if (state.pending) state.pending.remaining = Math.max(0, state.pending.remaining - dt);
}
export function collectTruck(state, atDealer) {
  if (!atDealer) return 'Подъезжайте к дилеру';
  if (!state.pending || state.pending.remaining > 0) return 'Грузовик ещё не прибыл';
  state.owned.push(state.pending.kind); state.pending = null;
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
  if (data.pending && TRUCKS[data.pending.kind]?.delay && !owned.includes(data.pending.kind) && Number.isFinite(data.pending.remaining) && data.pending.remaining >= 0) state.pending = { kind: data.pending.kind, remaining: data.pending.remaining };
  if (data.job && Number.isInteger(data.job.id) && ['pickup', 'delivery'].includes(data.job.stage)) {
    const job = JOBS[data.job.id];
    if (job && job.weight <= TRUCKS[state.truck].capacity) state.job = { id: data.job.id, stage: data.job.stage };
  }
  return state;
}
