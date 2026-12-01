export const VAN_START = Object.freeze({ x: 3, y: -11, yaw: 0 });
export const DELIVERY = Object.freeze([
  Object.freeze({ x: 2.4, y: 37, name: 'Курьерский склад', exact: true }),
  Object.freeze({ x: 2.4, y: 91, name: 'Радио «Полис»', exact: true }),
]);
export const createDelivery = () => ({ ...VAN_START, speed: 0, driving: false, phase: 0 });
export const deliveryTarget = van => !van.driving && van.phase < 3 ? { ...van, name: 'Фургон редакции', exact: true } : DELIVERY[van.phase - 1];
export function deliveryAction(van, player, blocked) {
  if (!van.driving) {
    if (Math.hypot(player.x-van.x,player.y-van.y)>3.1) return '';
    van.driving=true;
    if (van.phase===0) { van.phase=1; return 'start'; }
    return 'enter';
  }
  if (Math.abs(van.speed)>1.4) return 'moving';
  const target=DELIVERY[van.phase-1];
  if (target && Math.hypot(van.x-target.x,van.y-target.y)<4.4) {
    van.phase++;
    return van.phase===3?'finish':'pickup';
  }
  for (const offset of [2.05,-2.05]) {
    const x=van.x+Math.cos(van.yaw)*offset, y=van.y-Math.sin(van.yaw)*offset;
    if (!blocked(x,y)) {
      Object.assign(player,{x,y,yaw:van.yaw,pitch:0,bob:0});
      van.driving=false; van.speed=0; return 'exit';
    }
  }
  return 'noExit';
}
export function drive(van, dt, throttle, turn, blocked) {
  van.speed = throttle ? Math.max(-6,Math.min(16,van.speed+throttle*(throttle*van.speed<0?24:8)*dt)) : van.speed*Math.max(0,1-dt*2.6);
  if (Math.abs(van.speed)<.06) van.speed=0;
  const yaw=van.yaw+turn*Math.max(-1,Math.min(1,van.speed/4))*dt*1.45;
  const x=van.x+Math.sin(yaw)*van.speed*dt, y=van.y+Math.cos(yaw)*van.speed*dt;
  // A row of three overlapping circles approximates the long hull through turns.
  if ([-1.03,0,1.03].some(d=>blocked(x+Math.sin(yaw)*d,y+Math.cos(yaw)*d,.94))) {
    van.speed=0;
  } else Object.assign(van,{x,y,yaw});
}
