import {test} from 'node:test';
import assert from 'node:assert/strict';
import {createWanted,reportCrime,clearWanted,stepWanted} from '../wanted.js';
import {createPoliceFire,resetPoliceFire,stepPoliceFire,POLICE_DAMAGE} from '../police-fire.js';
const options={enabled:true,visible:()=>true};
const officer=()=>({active:true,x:0,y:0,stun:0,aiming:false});
const player={x:0,y:8};
test('уровни розыска не понижаются от мелкого преступления, сброс и таймеры',()=>{
 const w=createWanted();assert.equal(reportCrime(w),true);assert.equal(w.level,1);assert.equal(w.remaining,30);
 assert.equal(reportCrime(w,2),false);assert.equal(w.level,2);assert.equal(w.remaining,45);
 reportCrime(w,1);assert.equal(w.level,2);assert.equal(w.remaining,45);
 stepWanted(w,{x:0,y:0},1,{blocked:()=>false,visible:()=>false,canSpawn:false});assert.equal(w.remaining,44);
 Object.assign(w.officer,{active:true,x:0,y:13});w.remaining=4;
 stepWanted(w,{x:0,y:0},1,{blocked:()=>false,visible:()=>true,canArrest:false});assert.equal(w.remaining,45);
 clearWanted(w);assert.equal(w.level,0);assert.equal(w.officer.aiming,false);
});
test('предупреждение перед выстрелом, пауза и повтор',()=>{
 const s=createPoliceFire(),c=officer();assert.equal(stepPoliceFire(s,c,player,0,options),'warn');assert.equal(c.aiming,true);
 assert.equal(stepPoliceFire(s,c,player,1.24,options),'');assert.equal(stepPoliceFire(s,c,player,1.25,options),'hit');
 assert.equal(c.aiming,false);assert.equal(POLICE_DAMAGE,14);assert.equal(stepPoliceFire(s,c,player,2,options),'');
 assert.equal(stepPoliceFire(s,c,player,3.75,options),'warn');
});
test('укрытие, оглушение, транспорт и пауза отменяют выстрел до попадания',()=>{
 for(const changes of [{visible:()=>false},{enabled:false}]){
  const s=createPoliceFire(),c=officer();stepPoliceFire(s,c,player,0,options);
  assert.equal(stepPoliceFire(s,c,player,1.3,{...options,...changes}),'');assert.equal(c.aiming,false);
  assert.equal(stepPoliceFire(s,c,player,1.31,options),'');
  assert.equal(stepPoliceFire(s,c,player,2.11,options),'warn');
 }
 const s=createPoliceFire(),c=officer();stepPoliceFire(s,c,player,0,options);c.stun=2;
 assert.equal(stepPoliceFire(s,c,player,1.3,options),'');assert.equal(c.aiming,false);
 c.stun=0;assert.equal(stepPoliceFire(s,c,player,1.4,options),'');resetPoliceFire(s);assert.equal(s.aimUntil,0);
});
test('не стреляет издалека, вблизи или при отсутствии патруля',()=>{
 const s=createPoliceFire(),c=officer();assert.equal(stepPoliceFire(s,c,{x:0,y:1},0,options),'');
 assert.equal(stepPoliceFire(s,c,{x:0,y:14},0,options),'');c.active=false;assert.equal(stepPoliceFire(s,c,player,0,options),'');
});
