import {findRoute} from './navigation.js';

// A single pooled vehicle. Navigation uses a conservative circular hull so a
// turn cannot clip buildings. Dynamic traffic is checked separately each step.
const RADIUS=2.15, SPEED=10, STOP_DISTANCE=4.8;
export function createPoliceCar(){
  return {active:false,x:0,y:0,yaw:0,speed:0,arrival:4,route:[],repath:0,arrest:0};
}
export function resetPoliceCar(car){
  Object.assign(car,{active:false,speed:0,arrival:4,route:[],repath:0,arrest:0});
}
function spawn(target,blocked,occupied){
  const cx=Math.round(target.x/32)*32,cy=Math.round(target.y/32)*32;
  // Road centrelines, in a deterministic order, never on top of the player.
  const options=[];
  for(let dx=-2;dx<=2;dx++)for(let dy=-2;dy<=2;dy++){
    const p={x:cx+dx*32,y:cy+dy*32},d=Math.hypot(p.x-target.x,p.y-target.y);
    if(d>=20&&d<=65&&!blocked(p.x,p.y,RADIUS)&&!occupied(p.x,p.y,RADIUS))options.push({...p,d});
  }
  options.sort((a,b)=>a.d-b.d);
  return options[0]||null;
}
export function stepPoliceCar(car,target,dt,{driving,blocked,occupied,visible}){
  if(!car.active){
    if(!driving)return {seen:false,arrested:false};
    car.arrival-=dt;
    if(car.arrival>0)return {seen:false,arrested:false};
    const p=spawn(target,blocked,occupied);
    if(!p){car.arrival=2;return {seen:false,arrested:false};}
    Object.assign(car,{active:true,x:p.x,y:p.y,yaw:Math.atan2(target.x-p.x,target.y-p.y),repath:0});
  }
  let distance=Math.hypot(target.x-car.x,target.y-car.y);
  const seen=distance<20&&visible(car,target);
  car.arrest=driving && Math.abs(target.speed)<1 && distance<6 && seen ? car.arrest+dt : 0;
  if(car.arrest>=3.5)return {seen,arrested:true};
  car.speed=0;
  if(!driving)return {seen,arrested:false};
  car.repath-=dt;
  if(car.repath<=0){
    const tx=Math.round(target.x/32)*32,ty=Math.round(target.y/32)*32;
    const goals=[{x:target.x,y:target.y},{x:tx,y:target.y},{x:target.x,y:ty},{x:tx,y:ty}]
      .filter(p=>!blocked(p.x,p.y,RADIUS)).sort((a,b)=>Math.hypot(a.x-target.x,a.y-target.y)-Math.hypot(b.x-target.x,b.y-target.y));
    const route=goals.length?findRoute({x:car.x,y:car.y},goals[0],blocked,RADIUS):null;
    car.route=route?route.slice(1):[];
    car.repath=2;
  }
  while(car.route.length && Math.hypot(car.route[0].x-car.x,car.route[0].y-car.y)<.12)car.route.shift();
  const goal=car.route[0];
  if(goal && distance>STOP_DISTANCE){
    const dx=goal.x-car.x,dy=goal.y-car.y,len=Math.hypot(dx,dy);
    if(len>.001){
      const step=Math.min(SPEED*dt,len,Math.max(0,distance-STOP_DISTANCE));
      const nx=car.x+dx/len*step,ny=car.y+dy/len*step;
      if(step>0&&!blocked(nx,ny,RADIUS)&&!occupied(nx,ny,RADIUS)){
        Object.assign(car,{x:nx,y:ny,yaw:Math.atan2(dx,dy),speed:step/dt});
      }
    }
  }
  return {seen,arrested:false};
}
