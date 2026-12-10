// Повторяемые пассажирские поездки; каждая фаза требует остановки.
export const TAXI_TRIPS=Object.freeze([
  Object.freeze({name:'Работник радио',from:{x:2.4,y:37,name:'Посадка у склада',exact:true},to:{x:2.4,y:91,name:'Высадка у радио',exact:true},seconds:80,pay:45}),
  Object.freeze({name:'Гость кафе',from:{x:2.4,y:91,name:'Посадка у радио',exact:true},to:{x:2.4,y:37,name:'Высадка у склада',exact:true},seconds:80,pay:45}),
]);
export const taxiOffer=n=>TAXI_TRIPS[n%TAXI_TRIPS.length];
export function beginTaxi(car,n){if(!car?.driving||car.id!=='taxi'||Math.abs(car.speed)>=1.4||car.condition<=0)return null;const t=taxiOffer(n);return {...t,left:t.seconds,loaded:false};}
export const taxiTarget=job=>job ? (job.loaded?job.to:job.from) : null;
export function taxiAction(job,car){
  const p=taxiTarget(job);if(!job||!car?.driving||car.id!=='taxi'||Math.abs(car.speed)>=1.4||Math.hypot(p.x-car.x,p.y-car.y)>=4.4)return null;
  if(job.loaded)return 'paid';job.loaded=true;return 'loaded';
}
export function stepTaxi(job,car,dt){
  if(!car?.driving)return 'abandoned';if(car.condition<=0)return 'broken';
  job.left=Math.max(0,job.left-dt);return job.left===0?'late':null;
}
