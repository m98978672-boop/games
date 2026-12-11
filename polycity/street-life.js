export const PEOPLE_CLEARANCE=.76;
export function pickResident(people, player, time) {
  let best=null, range=1.75;
  for(const actor of people){
    const p=actor.pose(time), x=p.x-player.x, y=p.y-player.y, d=Math.hypot(x,y);
    if(d>=range || x*Math.sin(player.yaw)+y*Math.cos(player.yaw)<d*.67) continue;
    best=actor;range=d;
  }
  return best;
}
export function createResident() {
  return { delay:0, hitAt:-Infinity, yieldUntil:0, startledUntil:0, recovery:.9, balance:3 };
}
export function startleResident(state,time) { state.startledUntil=Math.max(state.startledUntil,time+.8); }
export function hitResident(state,time) {
  if (time-state.hitAt>4) state.balance=3;
  state.hitAt=time;
  state.balance=Math.max(0,state.balance-1);
  state.recovery=state.balance===0?2.6:.9;
  return state.balance===0?'stunned':'flinch';
}
export function stepResident(state, motion, time, dt, occupied) {
  const p=motion(time-state.delay);
  if (time<state.hitAt+state.recovery || time<state.startledUntil || occupied(p.x,p.y)) {
    state.delay+=dt;
    state.yieldUntil=time+.18;
  }
}
export function residentAnimation(state,time,gait) {
  const age=time-state.hitAt;
  if(age>=0 && age<state.recovery) {
    // Quick recoil, then recover gradually rather than holding a static bend.
    const impact=Math.exp(-age*2.3)*Math.sin(Math.min(1,age/.08)*Math.PI/2);
    const settle=Math.max(0,1-age/state.recovery);
    const stun=state.balance===0?Math.max(0,Math.min(1,age*5,(state.recovery-age)*4)):0;
    return {gait:0,lean:-29*impact+18*stun-4*settle,left:-72*impact-45*stun,right:-48*impact-38*stun,drop:.34*stun};
  }
  if(time<state.startledUntil) return {gait:0,lean:-5,left:-34,right:-24};
  if(time<state.yieldUntil) return {gait:0,lean:0,left:-22,right:-30};
  return {gait,lean:0,left:0,right:0};
}
// Ignore lane wrapping and stopped vehicles. The small fixed timestep plus the
// swept old/new hull catches a crossing even on a slow render frame.
export function movingCarImpact(before,after,player,dt) {
  const dx=after.x-before.x,dy=after.y-before.y,d=Math.hypot(dx,dy);
  if(d<dt*2 || d>dt*20) return null;
  const alongY=Math.abs(after.yawDeg)%180===0;
  const a=alongY?1.13:1.99, b=alongY?1.99:1.13;
  if(player.x<Math.min(before.x,after.x)-a || player.x>Math.max(before.x,after.x)+a ||
     player.y<Math.min(before.y,after.y)-b || player.y>Math.max(before.y,after.y)+b) return null;
  return { damage:Math.min(40,Math.round(9+d/dt*3.5)), alongY, x:after.x,y:after.y };
}
