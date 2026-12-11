import {test} from 'node:test';
import assert from 'node:assert/strict';
import {shopCustomerRoute} from '../shop-customers.js';
import {SHOPS} from '../economy.js';
import {driveCamera} from '../drive-camera.js';
test('покупатели заходят в магазин, ждут и возвращаются к улице',()=>{
 for(const shop of SHOPS){
  const route=shopCustomerRoute(shop), states=Array.from({length:1501},(_,i)=>route(i*.1));
  assert.ok(states.some(p=>p.y>shop.y-5 && Math.abs(p.x-shop.x)>1.8));
  assert.ok(states.some(p=>p.y>shop.y-5 && p.gait===0));
  assert.ok(states.some(p=>p.y<shop.y-12));
  assert.ok(states.every(p=>Object.values(p).every(Number.isFinite)));
 }
});
test('камера следует за машиной и проверяет каждую точку до стены',()=>{
 const car={x:0,y:0,yaw:0};const rear=driveCamera(car,'chase',()=>false);
 assert.equal(rear.y,-6);assert.equal(rear.targetY,2.5);
 const limited=driveCamera(car,'chase',(x,y)=>y<-3);
 assert.ok(limited.y>=-3);assert.ok(limited.y<0);
 const close=driveCamera(car,'chase',(x,y)=>y<-.5);
 assert.ok(close.y>0);const inside=driveCamera(car,'inside',()=>false);
 assert.equal(inside.y,1.8);assert.equal(inside.targetY,11.8);
});

test('короткий маршрут в здании останавливается и плавно поворачивает',async()=>{
 const {indoorPatrol}=await import('../indoor-life.js');
 const route=indoorPatrol(0,2.65,4.35);
 assert.deepEqual([route(0).y,route(3).y,route(5).y,route(8).y],[2.65,4.35,4.35,2.65]);
 assert.equal(route(3.5).gait,0);
 assert.ok(Math.abs(route(4.999).yawDeg-route(5).yawDeg)<1);
 for(let t=0;t<10;t+=.05){const p=route(t);assert.ok(p.y>=2.65-1e-9&&p.y<=4.35+1e-9);assert.ok(Object.values(p).every(Number.isFinite));}
});

test('остановка для обуви не двигает маршрут и плавно завершается',async()=>{
 const {walkingStyle}=await import('../walking-style.js');
 const walk=walkingStyle([{x:0,y:0},{x:0,y:20}],1),start=35-3.8;
 assert.equal(walk.tie(start),0);assert.equal(walk.tie(start+2),1);
 assert.equal(walk.tie(start+4),0);
 for(let t=start+.1;t<start+3.9;t+=.1){
  assert.deepEqual(walk.pose(t),walk.pose(start));assert.equal(walk.gait(t),0);
 }
 const a=walk.pose(start-.001),b=walk.pose(start+.001),c=walk.pose(start+3.999),d=walk.pose(start+4.001);
 assert.ok(Math.hypot(a.x-b.x,a.y-b.y)<.01);
 assert.ok(Math.hypot(c.x-d.x,c.y-d.y)<.01);
 assert.equal(walkingStyle([{x:0,y:0},{x:0,y:1}],2).tie(start+2),0);
});
