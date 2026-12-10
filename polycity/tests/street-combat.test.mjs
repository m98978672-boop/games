import {test} from 'node:test';
import assert from 'node:assert/strict';
import {createStreetCombat,provoke,stepStreetCombat} from '../street-combat.js';
import {walkingStyle} from '../walking-style.js';
const clear=()=>false,see=()=>true,pose={x:0,y:0,yawDeg:0};
test('нападение после провокации: сближение, замах, удар, уход и возвращение',()=>{
 const s=createStreetCombat(),player={x:0,y:2};provoke(s,pose,0);
 let warning=false,hit=false;
 for(let t=.05;t<5;t+=.05){const r=stepStreetCombat(s,player,t,.05,clear,see);warning ||= r==='warn';hit ||= r==='hit';assert.ok(s.y<=.89);}
 assert.ok(warning&&hit);assert.equal(s.mode,'pursue');
 for(let t=13;t<17;t+=.05)stepStreetCombat(s,player,t,.05,clear,see);
 assert.equal(s.mode,'calm');assert.ok(Math.abs(s.y)<.06);
});
test('стена и расстояние блокируют удар; при уходе в салон преследование прекращается',()=>{
 const s=createStreetCombat(),player={x:0,y:1.2};provoke(s,pose,0);let hit=false;
 for(let t=.1;t<4;t+=.1)hit ||= stepStreetCombat(s,player,t,.1,clear,()=>false)==='hit';
 assert.equal(hit,false);assert.equal(s.strikeAt,0);
 stepStreetCombat(s,player,4,.1,clear,see,false);assert.notEqual(s.mode,'pursue');
});
test('манёвры не проходят сквозь препятствие',()=>{
 const s=createStreetCombat(),player={x:0,y:3};provoke(s,pose,0);
 for(let t=.1;t<3;t+=.1)stepStreetCombat(s,player,t,.1,(x,y)=>y>.5,see);
 assert.ok(s.y<=.5);
});
test('походки имеют разные темпы и остановки, оставаясь на маршруте',()=>{
 const points=[{x:0,y:0},{x:0,y:10}],a=walkingStyle(points,0),b=walkingStyle(points,1);
 assert.notEqual(a.pose(5).y,b.pose(5).y);
 assert.equal(a.gait(11.5),0);assert.equal(a.pose(11.2).y,a.pose(11.8).y);
 for(let t=0;t<100;t+=.1){const p=a.pose(t);assert.equal(p.x,0);assert.ok(p.y>=0&&p.y<=10);}
});
