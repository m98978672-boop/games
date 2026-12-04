// Доступные автомобили, отличающиеся физикой, и проверка выхода из них.
export const CAR_TYPES = Object.freeze({
  compact: Object.freeze({id:'compact',name:'Легковой автомобиль',x:-2.6,y:-42,yaw:Math.PI,acceleration:10.5,brake:28,maxSpeed:20,turn:1.8,damage:2.1}),
  taxi: Object.freeze({id:'taxi',name:'Такси',x:-2.6,y:10,yaw:Math.PI,acceleration:9,brake:25,maxSpeed:18,turn:1.6,damage:2.4}),
});
export const createFleet=()=>Object.values(CAR_TYPES).map(p=>({id:p.id,name:p.name,x:p.x,y:p.y,yaw:p.yaw,speed:0,condition:100,driving:false,braking:false,lights:false}));
export function enterCar(car,player) {
  if(car.driving || Math.hypot(car.x-player.x,car.y-player.y)>3.1) return false;
  car.driving=true;car.speed=0;return true;
}
export function leaveCar(car,player,blocked){
  if(!car.driving)return '';
  if(Math.abs(car.speed)>1.4)return 'moving';
  for(const offset of [2.05,-2.05]){
    const x=car.x+Math.cos(car.yaw)*offset,y=car.y-Math.sin(car.yaw)*offset;
    if(!blocked(x,y)){
      Object.assign(player,{x,y,yaw:car.yaw,pitch:0,bob:0});car.driving=false;car.speed=0;car.braking=false;
      return 'exit';
    }
  }
  return 'noExit';
}
export function driveCar(car,dt,throttle,turn,blocked,handbrake=false){
  const p=CAR_TYPES[car.id];if(!p)return;
  const before=car.speed;if(car.condition<=0)throttle=0;
  car.braking=handbrake || before>0&&throttle<0;
  const max=p.maxSpeed*(.5+car.condition*.005);
  car.speed=handbrake?before*Math.max(0,1-dt*7):throttle?Math.max(-6,Math.min(max,before+throttle*(throttle*before<0?p.brake:p.acceleration)*dt)):before*Math.max(0,1-dt*2.3);
  if(Math.abs(car.speed)<.06)car.speed=0;
  const yaw=car.yaw+turn*Math.max(-1,Math.min(1,car.speed/4))*dt*(handbrake?p.turn*1.3:p.turn);
  const x=car.x+Math.sin(yaw)*car.speed*dt,y=car.y+Math.cos(yaw)*car.speed*dt;
  if([-1.03,0,1.03].some(d=>blocked(x+Math.sin(yaw)*d,y+Math.cos(yaw)*d,.94))){
    const impact=Math.abs(car.speed);car.speed=0;
    if(impact>=4){const damage=Math.min(car.condition,Math.round((impact-3)*p.damage));car.condition-=damage;return damage;}
  } else Object.assign(car,{x,y,yaw});
}
