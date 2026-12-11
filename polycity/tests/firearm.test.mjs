import {test} from 'node:test';
import assert from 'node:assert/strict';
import {createFirearm,fire,reload,buyAmmo,aimedTarget,MAX_RESERVE} from '../firearm.js';
import {createWanted,reportCrime,stunOfficer,stepWanted,clearWanted} from '../wanted.js';

test('старые и повреждённые сохранения безопасны; перезарядка и покупка ограничены',()=>{
 assert.deepEqual([createFirearm().mag,createFirearm().reserve],[8,24]);
 assert.deepEqual([createFirearm({mag:-1,reserve:Infinity}).mag,createFirearm({mag:9,reserve:'3'}).reserve],[8,24]);
 const w=createFirearm({mag:0,reserve:3});assert.equal(reload(w),3);assert.deepEqual([w.mag,w.reserve],[3,0]);
 assert.equal(buyAmmo(w,19),0);assert.equal(buyAmmo(w,20),20);assert.equal(w.reserve,24);
 w.reserve=MAX_RESERVE-1;assert.equal(buyAmmo(w,20),20);assert.equal(w.reserve,MAX_RESERVE);assert.equal(buyAmmo(w,20),0);
});
test('выстрел расходует патрон с интервалом, пустой магазин и перезарядка',()=>{
 const w=createFirearm({mag:2,reserve:4});assert.equal(fire(w,0),'fired');assert.equal(fire(w,.2),'cooldown');assert.equal(w.mag,1);
 assert.equal(fire(w,.4),'fired');assert.equal(fire(w,.8),'empty');assert.equal(reload(w),4);assert.equal(w.mag,4);assert.equal(w.reserve,0);
});
test('прицел выбирает ближайшую видимую цель, учитывает высоту, направление, дальность и преграды',()=>{
 const player={x:0,y:0,yaw:0,pitch:0},p=(x,y)=>({pose:{x,y,h:1.25}}),near=p(0,4),far=p(0,12),side=p(3,3),behind=p(0,-3),distant=p(0,29);
 assert.equal(aimedTarget(player,[far,side,behind,distant,near],()=>true),near);
 assert.equal(aimedTarget(player,[near,far],(_,b)=>b.y>5),far);
 assert.equal(aimedTarget({...player,pitch:1},[near,far],()=>true),null);
 assert.equal(aimedTarget({...player,yaw:Math.PI},[near,behind],()=>true),behind);
 assert.equal(aimedTarget(player,[near],()=>false),null);
});
test('оглушённый полицейский временно не видит и не арестовывает, затем возвращается к преследованию',()=>{
 const w=createWanted();reportCrime(w);Object.assign(w.officer,{active:true,x:0,y:-1.2});stunOfficer(w,2);
 const opts={blocked:()=>false,visible:()=>true};w.remaining=10;
 assert.equal(stepWanted(w,{x:0,y:0},1,opts),'');assert.equal(w.remaining,9);assert.equal(w.arrest,0);
 assert.equal(stepWanted(w,{x:0,y:0},1,opts),'');assert.equal(w.officer.stun,0);
 assert.equal(stepWanted(w,{x:0,y:0},1.5,opts),'arrested');
 assert.equal(w.officer.stun,0);clearWanted(w);
});
