import {test} from 'node:test';
import assert from 'node:assert/strict';
import {createPoliceCar,resetPoliceCar,stepPoliceCar} from '../police-car.js';
import {createWanted,reportCrime,stepWanted} from '../wanted.js';
const open={driving:true,blocked:()=>false,occupied:()=>false,visible:()=>true};

test('машина вызывается только за водителем и безопасно преследует его',()=>{
 const car=createPoliceCar(),target={x:0,y:0,speed:5};
 stepPoliceCar(car,target,8,{...open,driving:false});assert.equal(car.active,false);
 stepPoliceCar(car,target,4,open);assert.ok(car.active);
 const before=Math.hypot(car.x,car.y);
 for(let i=0;i<300;i++)stepPoliceCar(car,target,.02,open);
 assert.ok(Math.hypot(car.x,car.y)<before);assert.ok(Math.hypot(car.x,car.y)>=4.79);
 assert.equal(car.arrest,0);
});
test('остановка рядом приводит к задержанию, а потеря видимости сбрасывает отсчёт',()=>{
 const car=createPoliceCar(),target={x:0,y:0,speed:0};
 Object.assign(car,{active:true,x:0,y:-5});
 for(let i=0;i<30;i++)assert.equal(stepPoliceCar(car,target,.1,open).arrested,false);
 stepPoliceCar(car,target,.1,{...open,visible:()=>false});assert.equal(car.arrest,0);
 let result;for(let i=0;i<36;i++)result=stepPoliceCar(car,target,.1,open);
 assert.equal(result.arrested,true);
 resetPoliceCar(car);assert.equal(car.active,false);assert.equal(car.arrest,0);
});
test('посторонний транспорт останавливает патруль, препятствие нельзя пересечь',()=>{
 const car=createPoliceCar(),target={x:15,y:0,speed:5};
 Object.assign(car,{active:true,x:-15,y:0});
 const blocked=(x,y,r=0)=>Math.abs(x)<2+r && Math.abs(y)<8+r;
 let progressed=false;
 for(let i=0;i<600;i++){
  const prev={x:car.x,y:car.y};stepPoliceCar(car,target,.02,{...open,blocked});
  assert.equal(blocked(car.x,car.y,2.15),false);
  progressed ||= Math.hypot(car.x-prev.x,car.y-prev.y)>0;
 }
 assert.ok(progressed);assert.ok(car.x>2,`патруль не обошёл стену: ${car.x}, ${car.y}`);
 const before={x:car.x,y:car.y};
 for(let i=0;i<100;i++)stepPoliceCar(car,{x:30,y:car.y,speed:5},.02,{...open,blocked,occupied:()=>true});
 assert.deepEqual({x:car.x,y:car.y},before);
});
test('видимость машины продлевает розыск, его снятие убирает оба патруля',()=>{
 const w=createWanted(),car=createPoliceCar();w.vehicle=car;reportCrime(w);car.active=true;
 w.remaining=1;stepWanted(w,{x:0,y:0},2,{...open,visible:()=>false,canSpawn:false,seenByVehicle:true});
 assert.equal(w.remaining,30);
 assert.equal(stepWanted(w,{x:0,y:0},31,{...open,visible:()=>false,canSpawn:false}),'escaped');
 assert.equal(car.active,false);assert.equal(w.officer.active,false);
});
test('если безопасного места нет, появление откладывается',()=>{
 const car=createPoliceCar();stepPoliceCar(car,{x:0,y:0,speed:0},5,{...open,occupied:()=>true});
 assert.equal(car.active,false);assert.equal(car.arrival,2);
});
