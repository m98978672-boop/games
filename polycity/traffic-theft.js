import {carPose} from './traffic.js?v=theft1';

// A small bounded pool prevents every ambient car from disappearing after a
// long session. Taken vehicles persist only until the page is reloaded.
export const TRAFFIC_THEFT_LIMIT=4;
export function canStealTraffic(car,player,fleet){
  if(!car || car.taken || !Number.isFinite(car.trafficSpeed) || car.trafficSpeed>.5 || fleet.filter(c=>c.fromTraffic).length>=TRAFFIC_THEFT_LIMIT)return false;
  const p=carPose(car);
  return Math.hypot(player.x-p.x,player.y-p.y)<3.1;
}
export function stealTrafficCar(car,player,fleet,index){
  if(!Number.isInteger(index)||index<0||!canStealTraffic(car,player,fleet))return false;
  const p=carPose(car);
  Object.assign(car,{taken:true,fromTraffic:true,id:`traffic:${index}`,name:'Угнанная машина',physicsType:'compact',
    x:p.x,y:p.y,yaw:-p.yawDeg*Math.PI/180,speed:0,condition:100,driving:true,braking:false,lights:false,color:'#de8d69'});
  fleet.push(car);
  return true;
}
