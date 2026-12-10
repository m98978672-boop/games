import {test} from 'node:test';
import assert from 'node:assert/strict';
import {walkCamera} from '../walk-camera.js';
import {configureFreeRoam,freeRoamTarget} from '../free-roam.js';
import {deliveryAction,createDelivery} from '../delivery.js';

test('камера следует за персонажем и не перескакивает через тонкую стену',()=>{
  const p={x:0,y:0,yaw:0,pitch:0};
  let cam=walkCamera(p,()=>false);
  assert.equal(cam.thirdPerson,true);assert.equal(cam.y,-4.5);assert.ok(cam.targetY>p.y);
  cam=walkCamera(p,(x,y)=>y<= -2 && y> -2.5);
  assert.equal(cam.thirdPerson,true);assert.ok(cam.y> -2);
  cam=walkCamera(p,(x,y)=>y< -.5);
  assert.equal(cam.thirdPerson,false);assert.equal(cam.y,0);
  cam=walkCamera({...p,yaw:Math.PI/2,pitch:.3},()=>false);
  assert.ok(cam.x< -4.49 && Math.abs(cam.y)<1e-9);assert.ok(cam.targetH>2.12);
});

test('свободная поездка не запускает сюжетный рейс и не создаёт цель сама',()=>{
  const van=createDelivery(),player={...van};configureFreeRoam(van);
  assert.equal(deliveryAction(van,player,()=>false),'enter');
  assert.equal(van.phase,3);
  assert.equal(deliveryAction(van,player,()=>false),'exit');
  const destination={x:1},heist={x:2},repair={x:3},activity={x:4};
  assert.equal(freeRoamTarget({}),null);
  assert.equal(freeRoamTarget({destination,heist,damagedVan:repair,activity}),destination);
  assert.equal(freeRoamTarget({heist,damagedVan:repair,activity}),heist);
  assert.equal(freeRoamTarget({damagedVan:repair,activity}),repair);
  assert.equal(freeRoamTarget({activity}),activity);
});
