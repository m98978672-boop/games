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

test('выход ищет пространство у носа и кормы и не проходит через препятствия',()=>{
 for(const yaw of [0,Math.PI/2,Math.PI, -Math.PI/3]){
  const car={...createFleet()[0],x:0,y:0,yaw,driving:true,speed:0}, player={x:0,y:0};
  const blocked=(x,y)=>Math.abs(x*Math.cos(yaw)-y*Math.sin(yaw))>1;
  assert.equal(leaveCar(car,player,blocked),'exit');
  assert.ok(!blocked(player.x,player.y));
  assert.ok(Math.abs(player.x*Math.sin(yaw)+player.y*Math.cos(yaw))>=2.5-1e-9);
 }
});
test('принудительный выход из фургона не выполняет доставку у цели',async()=>{
 const {createDelivery,deliveryAction,DELIVERY}=await import('../delivery.js');
 const van={...createDelivery(),...DELIVERY[0],driving:true,phase:1}, player={x:van.x,y:van.y};
 assert.equal(deliveryAction(van,player,()=>false,true),'exit');
 assert.equal(van.phase,1);assert.equal(van.driving,false);
});
