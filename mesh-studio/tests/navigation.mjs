import assert from 'node:assert/strict';
import {fly, flyVector, look, pan, scaleMesh} from '../navigation.js';
import {capture} from '../engine-adapter.js';
const camera = {x:0,y:-5,h:2,targetX:0,targetY:0,targetH:2,fovDeg:60};
const moved = fly(camera,1,0,0,1);
assert.equal(moved.y,-4); assert.equal(moved.targetY,1);
const right = fly(camera,0,1,0,1); assert.equal(right.x,1);
const diagonal = flyVector(camera,new Set(['forward','right']),1);
assert.ok(Math.abs(Math.hypot(diagonal.x-camera.x,diagonal.y-camera.y,diagonal.h-camera.h)-1)<1e-10);
assert.deepEqual(flyVector(camera,new Set(),1),camera);
const oneSecond = flyVector(camera,new Set(['forward']),2.6);
let sixtyFrames = camera;
for(let i=0;i<60;i++) sixtyFrames=flyVector(sixtyFrames,new Set(['forward']),2.6/60);
assert.ok(Math.abs(sixtyFrames.y-oneSecond.y)<1e-9);
const turned = look(camera,100,0); assert.equal(turned.x,camera.x); assert.notEqual(turned.targetX,camera.targetX);
const shifted = pan(camera,50,0,400); assert.notEqual(shifted.x,camera.x); assert.equal(shifted.targetX-shifted.x,camera.targetX-camera.x);
const mesh = {positions:[0,0,0,2,2,2], indices:[0,1,0]};
assert.deepEqual(scaleMesh(mesh,[2,1,0.5]).positions,[-1,0,0.5,3,2,1.5]);
assert.deepEqual(mesh.positions,[0,0,0,2,2,2]);
assert.throws(() => scaleMesh(mesh,[0,1,1]));
console.log('Камера и масштаб: все проверки пройдены');

// Старый софтверный рендерер ошибочно заменяет нулевые координаты камеры.
let cameraArgs;
const fakeEngine = { tools: { look: { at(args) { cameraArgs = args; }, capture() { return {ok:true, data:{width:1,height:1,pixels:[0]}}; } } } };
capture(fakeEngine, { x:0,y:0,h:0,targetX:0,targetY:0,targetH:0 },1,1);
assert.ok(Math.abs(cameraArgs.y) < 1e-7 && cameraArgs.y !== 0);
assert.ok(Math.abs(cameraArgs.h) < 1e-7 && cameraArgs.h !== 0);
assert.ok(Math.abs(cameraArgs.targetH) < 1e-7 && cameraArgs.targetH !== 0);
