import {test} from 'node:test';
import assert from 'node:assert/strict';
import {createWanted,reportCrime,clearWanted,findOfficerSpawn,stepWanted,WANTED_ESCAPE_SECONDS} from '../wanted.js';
const open={blocked:()=>false,visible:()=>true};
test('потасовка вызывает патруль, затем задержание сблизи',()=>{
 const w=createWanted(),player={x:0,y:0};assert.equal(reportCrime(w),true);assert.equal(w.level,1);
 assert.equal(stepWanted(w,player,1,open),'');assert.equal(w.officer.active,false);
 stepWanted(w,player,1,open);assert.equal(w.officer.active,true);assert.ok(Math.hypot(w.officer.x,w.officer.y)<7 && Math.hypot(w.officer.x,w.officer.y)>1.4);
 let event='';for(let n=0;n<200&&event!=='arrested';n++) event=stepWanted(w,player,.05,open);
 assert.equal(event,'arrested');assert.equal(w.level,0);assert.equal(w.officer.active,false);
});
test('розыск продлевается на виду и снимается после 30 секунд вне видимости',()=>{
 const w=createWanted(),player={x:0,y:0};reportCrime(w);stepWanted(w,player,2,open);
 stepWanted(w,player,4,{...open,canArrest:false});assert.equal(w.remaining,WANTED_ESCAPE_SECONDS);
 for(let i=0;i<29;i++)assert.equal(stepWanted(w,player,1,{...open,visible:()=>false,canArrest:false}),'');
 assert.equal(stepWanted(w,player,1,{...open,visible:()=>false,canArrest:false}),'escaped');assert.equal(w.level,0);
});
test('патруль не проходит сквозь стены, не задерживает в машине и не возникает в препятствии',()=>{
 const w=createWanted(),player={x:0,y:0};reportCrime(w);
 assert.equal(findOfficerSpawn(player,()=>true,()=>true),null);
 stepWanted(w,player,3,{...open,blocked:()=>true});assert.equal(w.officer.active,false);
 stepWanted(w,player,3,open);assert.equal(w.officer.active,true);
 Object.assign(w.officer,{x:0,y:-7});
 let y=w.officer.y;for(let i=0;i<30;i++)stepWanted(w,player,.1,{...open,blocked:()=>true});assert.equal(w.officer.y,y);
 Object.assign(w.officer,{x:0,y:-1.2});for(let i=0;i<50;i++)assert.notEqual(stepWanted(w,player,.1,{...open,canArrest:false}),'arrested');
 assert.equal(w.level,1);clearWanted(w);assert.equal(w.level,0);
});
test('повторное нападение обновляет таймер без второго полицейского',()=>{
 const w=createWanted();reportCrime(w);w.remaining=3;w.officer.active=true;
 assert.equal(reportCrime(w),false);assert.equal(w.remaining,30);assert.equal(w.officer.active,true);
});
test('пеший офицер преследует водителя, но не задерживает в машине',()=>{
 const w=createWanted(),player={x:0,y:0};reportCrime(w);
 stepWanted(w,player,2,{...open,canArrest:false});
 assert.ok(w.officer.active);const before=Math.hypot(w.officer.x,w.officer.y);
 for(let i=0;i<80;i++)assert.notEqual(stepWanted(w,player,.05,{...open,canArrest:false}),'arrested');
 assert.ok(Math.hypot(w.officer.x,w.officer.y)<before);assert.equal(w.level,1);
});
