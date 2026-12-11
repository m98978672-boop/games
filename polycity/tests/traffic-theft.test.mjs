import {test} from 'node:test';
import assert from 'node:assert/strict';
import {makeCar,carPose,stepTraffic} from '../traffic.js';
import {canStealTraffic,stealTrafficCar,TRAFFIC_THEFT_LIMIT} from '../traffic-theft.js';
import {driveCar,leaveCar,enterCar} from '../vehicles.js';

test('только остановившуюся и близкую машину можно угнать; поза и поведение переходят водителю',()=>{
 const car=makeCar(0),fleet=[],p=carPose(car),player={x:p.x+2,y:p.y};
 assert.equal(canStealTraffic(car,player,fleet),false); // Unknown / moving speed is never considered stopped.
 car.trafficSpeed=8.4;assert.equal(stealTrafficCar(car,player,fleet,0),false);
 car.trafficSpeed=0;assert.equal(canStealTraffic(car,{x:1000,y:1000},fleet),false);
 assert.equal(stealTrafficCar(car,player,fleet,0),true);assert.deepEqual(carPose(car),p);
 assert.equal(fleet[0],car);assert.equal(car.driving,true);assert.equal(car.id,'traffic:0');
 assert.equal(stealTrafficCar(car,player,fleet,0),false);
 const oldProgress=car.progress;driveCar(car,.4,1,0,()=>false);const moved=carPose(car);
 assert.notDeepEqual(moved,p);stepTraffic([car],0,1,[]);assert.equal(car.progress,oldProgress);assert.deepEqual(carPose(car),moved);
 car.speed=0;assert.equal(leaveCar(car,player,()=>false),'exit');assert.equal(enterCar(car,player),true);
});

test('оставленная угнанная машина блокирует поток, но больше не участвует в маршруте',()=>{
 const taken=makeCar(0);taken.trafficSpeed=0;let p=carPose(taken);stealTrafficCar(taken,{x:p.x+2,y:p.y},[],0);
 const follower=makeCar(0);follower.progress=taken.progress-5;follower.trafficSpeed=0;
 const before=follower.progress;stepTraffic([follower,taken],0,1,[taken]);
 assert.ok(Math.abs(follower.progress-before-1.3)<1e-9);assert.deepEqual(carPose(taken),p);
});

test('угон ограничен четырьмя машинами за сессию и не принимает неверный индекс',()=>{
 const fleet=[];
 for(let i=0;i<TRAFFIC_THEFT_LIMIT;i++){
  const c=makeCar(i);c.trafficSpeed=0;const p=carPose(c);
  assert.equal(stealTrafficCar(c,p,fleet,i),true);
 }
 const c=makeCar(5);c.trafficSpeed=0;assert.equal(stealTrafficCar(c,carPose(c),fleet,5),false);
 assert.equal(stealTrafficCar(c,carPose(c),[],-1),false);assert.equal(c.taken,undefined);
});
