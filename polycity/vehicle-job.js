// A single optional, original risk/reward job. Only completion is persistent;
// an interrupted job can be retried after reloading.
import { GARAGE } from './delivery.js';
export const VEHICLE_JOB_PAY=90;
export const VEHICLE_JOB_TARGET={...GARAGE,name:'Сдать седан в сервис',exact:true};
export const vehicleJobAvailable=(car,done)=>car?.id==='sedan' && !done;
export function startVehicleJob(car,done){
  if(!vehicleJobAvailable(car,done) || car.heistActive)return false;
  car.heistActive=true;return true;
}
export function finishVehicleJob(car,done){
  if(!vehicleJobAvailable(car,done) || !car.driving || !car.heistActive || car.condition<=0 || Math.abs(car.speed)>=1.4 || Math.hypot(car.x-GARAGE.x,car.y-GARAGE.y)>=4)return 0;
  car.heistActive=false;
  return VEHICLE_JOB_PAY;
}
