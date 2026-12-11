import {walkRoute} from './walk-route.js';
// Individual cadence, pauses and a rare stopped shoe-adjustment gesture.
// During the gesture the route clock is paused so the NPC doesn't slide.
export function walkingStyle(points,index) {
  const speed=.72+(index%5)*.11, phase=index*3.8;
  const route=walkRoute(points,speed,phase);
  const canTie=index%8===1;
  const tieTime=t=>{const local=((t+phase)%50+50)%50;return canTie && local>=35 && local<39 ? local-35 : -1;};
  const tie=t=>{const a=tieTime(t);return a<0?0:Math.max(0,Math.min(1,a/.65,(4-a)/.65));};
  const time=t=>{
    if(!canTie)return t;
    const u=t+phase,n=Math.floor(u/50),local=u-n*50;
    return t-n*4-Math.max(0,Math.min(4,local-35));
  };
  const clock=t=>{const period=12+index%4*2, active=period-1.1;
    const n=Math.floor(t/period), local=t-n*period;return n*active+Math.min(local,active);};
  return {
    pose:t=>route(clock(time(t))),
    gait:t=>{const c=clock(time(t)),moving=c-clock(time(t-.03))>.001;return moving?Math.sin(c*(6.2+index%3*.45)+index):0;},
    tie
  };
}
