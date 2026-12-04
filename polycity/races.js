// Повторяемый заезд по бульвару; начинать можно только у сервиса.
import { GARAGE } from './delivery.js';
export const RACE_POINTS=Object.freeze([
  Object.freeze({x:2.4,y:37,name:'Контрольная точка: склад',exact:true}),
  Object.freeze({x:2.4,y:91,name:'Контрольная точка: радио',exact:true}),
  Object.freeze({x:2.4,y:120,name:'Финиш на северном бульваре',exact:true}),
]);
export const RACE_PAY=65;
export function startRace(van){
  if(!van.driving || van.phase!==3 || Math.abs(van.speed)>=1.4 || Math.hypot(van.x-GARAGE.x,van.y-GARAGE.y)>=4 || van.condition===0)return null;
  return {index:0,left:70};
}
export const raceTarget=race=>race ? RACE_POINTS[race.index] : null;
export function stepRace(race,van,dt){
  if(!van.driving) return 'abandoned';
  if(van.condition===0) return 'broken';
  race.left=Math.max(0,race.left-dt);
  if(!race.left) return 'late';
  const p=raceTarget(race);
  if(Math.hypot(van.x-p.x,van.y-p.y)<4){
    race.index++;
    return race.index===RACE_POINTS.length?'finish':'checkpoint';
  }
  return null;
}
