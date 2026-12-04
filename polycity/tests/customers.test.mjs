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
