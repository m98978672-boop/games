import test from 'node:test';import assert from 'node:assert/strict';import {freshCourier,readCourier,interactCourier,advanceCourier,cancelCourier,updateCourierPosition,PICKUP,DROP_OFF,COURIER_SECONDS} from '../courier-mission.js';
test('delivery requires proximity, starts, succeeds once, saves and repeats',()=>{
 let m=freshCourier();assert.equal(interactCourier(m,DROP_OFF),m);m=interactCourier(m,PICKUP);assert.equal(m.status,'active');assert.equal(m.remaining,COURIER_SECONDS);assert.equal(interactCourier(m,PICKUP),m);
 m=updateCourierPosition(m,DROP_OFF);m=readCourier(JSON.parse(JSON.stringify(m)));assert.deepEqual(m.position,DROP_OFF);m=interactCourier(m,DROP_OFF);assert.equal(m.status,'completed');assert.equal(m.completed,1);assert.equal(interactCourier(m,DROP_OFF),m);m=interactCourier(m,PICKUP);m=interactCourier(m,DROP_OFF);assert.equal(m.completed,2);
});
test('timeout, cancellation, retry and invalid saves are safe',()=>{
 let m=interactCourier(freshCourier(),PICKUP);m=advanceCourier(m,COURIER_SECONDS);assert.equal(m.status,'failed');assert.equal(m.completed,0);m=interactCourier(m,PICKUP);assert.equal(m.status,'active');m=cancelCourier(m);assert.equal(m.status,'cancelled');assert.equal(m.completed,0);assert.equal(interactCourier(m,PICKUP).status,'active');
 for(const raw of [null,{}, {...freshCourier(),version:2}, {...freshCourier(),completed:-1}, {...freshCourier(),status:'active',position:null}, {...freshCourier(),status:'active',position:{x:Infinity,y:0,h:0}}, {...freshCourier(),status:'active',remaining:0,position:PICKUP}])assert.throws(()=>readCourier(raw));
});
