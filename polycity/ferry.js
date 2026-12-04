// One ferry shuttles along the west bank. The HUD and the model use the
// same schedule and boarding rules, so a displayed departure is actionable.
export const FERRY_STOPS = Object.freeze([
  Object.freeze({ name: 'Южный причал', x: -157.1, y: -80 }),
  Object.freeze({ name: 'Речной парк', x: -157.1, y: 0 }),
  Object.freeze({ name: 'Северный причал', x: -157.1, y: 80 }),
]);
export const FERRY_X = -163.2;
const ROUTE = [0, 1, 2, 1];
const timetable = schedule => schedule?.restored ? { dwell:9, travel:10 } : { dwell:11, travel:14 };
// The offset is adjusted at the dock when service is restored, so the ferry
// does not teleport when its schedule changes. It is session-local.
export function restoreFerryService(schedule,time,index) {
  const leg=ROUTE.indexOf(index);
  if(leg<0 || !Number.isFinite(time)) return false;
  const {dwell,travel}=timetable({restored:true});
  schedule.restored=true;
  schedule.offset=leg*(dwell+travel)+1-Math.max(0,time);
  return true;
}
export function ferryState(time, schedule) {
  const {dwell:DWELL,travel:TRAVEL}=timetable(schedule), LEG=DWELL+TRAVEL;
  const tick = Math.max(0, time+(schedule?.offset||0)) % (LEG * ROUTE.length);
  const leg = Math.floor(tick / LEG), elapsed = tick - leg * LEG;
  const index = ROUTE[leg], nextIndex = ROUTE[(leg + 1) % ROUTE.length];
  const from = FERRY_STOPS[index], to = FERRY_STOPS[nextIndex];
  const docked = elapsed < DWELL;
  const f = Math.min(1, Math.max(0, (elapsed - DWELL) / TRAVEL));
  const eased = f * f * (3 - 2 * f);
  return { x: FERRY_X, y: from.y + (to.y - from.y) * eased,
    yawDeg: to.y > from.y ? 0 : 180, docked, index, nextIndex,
    seconds: Math.ceil(docked ? DWELL - elapsed : LEG - elapsed),
    ramp: !docked ? 0 : Math.max(0, Math.min(1, elapsed * 2, (DWELL - elapsed) * 2)),
    wake: Math.sin(Math.PI * f) };
}
export function nearStop(x, y, radius = 4) {
  return FERRY_STOPS.findIndex(stop => Math.hypot(x - stop.x, y - stop.y) <= radius);
}
export function canBoard(state, x, y) {
  return state.docked && state.ramp > .8 && nearStop(x, y, 2.5) === state.index;
}
export function arrivalEstimate(time, index, schedule) {
  const {dwell,travel}=timetable(schedule), LEG=dwell+travel;
  const t = Math.max(0, time+(schedule?.offset||0)), period = LEG * ROUTE.length;
  const current = ferryState(time,schedule);
  if (current.index === index && current.docked) return 0;
  const phase = t % period;
  return Math.ceil(Math.min(...ROUTE.flatMap((stop, i) => stop === index ? [(i * LEG - phase + period) % period] : [])));
}
