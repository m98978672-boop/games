import { GARAGE, DELIVERY } from './delivery.js';
export const CONTRACTS = [
  {name:'Газеты для редакции',from:DELIVERY[0],to:DELIVERY[1],seconds:75,pay:46},
  {name:'Детали для мастерской',from:DELIVERY[0],to:GARAGE,seconds:85,pay:54},
  {name:'Возврат аппаратуры',from:DELIVERY[1],to:DELIVERY[0],seconds:75,pay:49},
];
export const contractOffer=n=>CONTRACTS[n%CONTRACTS.length];
export function stepContract(job,van,dt){
  if (van.condition===0) return 'broken';
  job.left=Math.max(0,job.left-dt);
  return job.left===0?'late':null;
}
export function contractAction(job,van){
  const p=job.loaded?job.to:job.from;
  if(!van.driving||Math.abs(van.speed)>=1.4||Math.hypot(p.x-van.x,p.y-van.y)>=4.4)return null;
  if(job.loaded)return 'paid';
  job.loaded=true;return 'loaded';
}
