import {test} from 'node:test';
import assert from 'node:assert/strict';
import {createFleet} from '../vehicles.js';
import {GARAGE} from '../delivery.js';
import {vehicleJobAvailable,startVehicleJob,finishVehicleJob,VEHICLE_JOB_PAY} from '../vehicle-job.js';
test('угон: цель, скорость и состояние машины проверяются; награда только один раз',()=>{
 const car=createFleet().find(c=>c.id==='sedan');
 assert.ok(vehicleJobAvailable(car,false));assert.equal(startVehicleJob(car,false),true);
 assert.equal(startVehicleJob(car,false),false);car.driving=true;
 assert.equal(finishVehicleJob(car,false),0);
 Object.assign(car,{x:GARAGE.x,y:GARAGE.y,speed:2});assert.equal(finishVehicleJob(car,false),0);
 Object.assign(car,{speed:0,condition:0});assert.equal(finishVehicleJob(car,false),0);
 car.condition=100;assert.equal(finishVehicleJob(car,false),VEHICLE_JOB_PAY);
 assert.equal(finishVehicleJob(car,false),0);assert.equal(startVehicleJob(car,true),false);
 assert.equal(vehicleJobAvailable(createFleet()[0],false),false);
});
