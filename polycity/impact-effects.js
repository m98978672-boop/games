// A bounded reusable burst: no new meshes or unbounded particle arrays.
export const IMPACT_DURATION=.55;
export function createImpactEffects(){return {at:-Infinity,x:0,y:0,h:1.4,kind:'hit'};}
export function emitImpact(fx,{x,y,h},time,kind='hit'){
  if(![x,y,h,time].every(Number.isFinite))return false;
  Object.assign(fx,{x,y,h,at:time,kind});return true;
}
export function impactParticle(fx,index,time){
  const age=time-fx.at;
  if(age<0 || age>=IMPACT_DURATION || !Number.isInteger(index) || index<0 || index>=6)return null;
  const a=index*Math.PI/3+.2, speed=fx.kind==='crash'?2.5:1.5;
  return {x:fx.x+Math.cos(a)*age*speed,y:fx.y+Math.sin(a)*age*speed,
    h:Math.max(1.29,fx.h+age*(1.25+(index%3)*.35)-2.4*age*age),
    scale:Math.max(.15,1-age/IMPACT_DURATION)};
}
