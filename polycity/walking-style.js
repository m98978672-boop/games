import {walkRoute} from './walk-route.js';
// Individual speed, pauses and gentle changes in cadence without leaving the
// prevalidated polyline. Distance is a monotone function of time.
export function walkingStyle(points,index) {
  const speed=.72+(index%5)*.11, phase=index*3.8;
  const route=walkRoute(points,speed,phase);
  const clock=t=>{const period=12+index%4*2, active=period-1.1;
    const n=Math.floor(t/period), local=t-n*period;return n*active+Math.min(local,active);};
  return {
    pose:t=>route(clock(t)),
    gait:t=>{const moving=clock(t)-clock(t-.03)>.001;return moving?Math.sin(clock(t)*(6.2+index%3*.45)+index):0;}
  };
}
