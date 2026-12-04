import {test} from 'node:test';import assert from 'node:assert/strict';
import {createFleet,enterCar,leaveCar,driveCar} from '../vehicles.js';
import {beginTaxi,taxiAction,stepTaxi,taxiTarget,TAXI_TRIPS} from '../taxi.js';
test('два автомобиля с разной физикой, корректный безопасный вход и выход',()=>{
 const [a,b]=createFleet();assert.notEqual(a.id,b.id);
 assert.equal(enterCar(a,{x:100,y:100}),false);const player={x:a.x,y:a.y};assert.equal(enterCar(a,player),true);
 a.speed=3;assert.equal(leaveCar(a,player,()=>false),'moving');a.speed=0;assert.equal(leaveCar(a,player,()=>true),'noExit');
 assert.equal(leaveCar(a,player,()=>false),'exit');assert.equal(a.driving,false);
 a.speed=b.speed=0;for(let i=0;i<20;i++){driveCar(a,.05,1,0,()=>false);driveCar(b,.05,1,0,()=>false);}assert.ok(a.speed>b.speed);
});
test('такси требует пассажира, остановок и не выдаёт деньги до высадки',()=>{
 const car={...createFleet()[1],driving:true,speed:0};const job=beginTaxi(car,0);assert.ok(job);
 assert.equal(taxiAction(job,{...car,...job.to}),null);assert.equal(taxiAction(job,{...car,...job.from,speed:2}),null);
 assert.equal(taxiAction(job,{...car,...job.from}),'loaded');assert.equal(taxiTarget(job),TAXI_TRIPS[0].to);
 assert.equal(taxiAction(job,{...car,...job.to}),'paid');
 assert.equal(stepTaxi(beginTaxi(car,0),{...car,driving:false},1),'abandoned');
 assert.equal(stepTaxi(beginTaxi(car,0),car,100),'late');
});
