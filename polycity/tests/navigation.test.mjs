import {test} from 'node:test';
import assert from 'node:assert/strict';
import {findRoute,clearSegment} from '../navigation.js';
const wall=(x,y,r=0)=>Math.abs(x)<2+r && Math.abs(y)<10+r;
test('маршрут огибает стену и каждый сегмент свободен',()=>{
  const a={x:-12,y:0},b={x:12,y:0},route=findRoute(a,b,wall);
  assert.ok(route && route.length>2);
  assert.deepEqual(route[0],a);assert.deepEqual(route.at(-1),b);
  for(let i=1;i<route.length;i++)assert.ok(clearSegment(route[i-1],route[i],wall));
});
test('недоступная цель не превращается в прямую через препятствие',()=>{
  assert.equal(findRoute({x:-12,y:0},{x:0,y:0},wall),null);
  assert.equal(findRoute({x:NaN,y:0},{x:0,y:0},wall),null);
});


test('для автомобиля узкий проход отвергается, хотя пешком он доступен',()=>{
  const corridor=(x,y,r=0)=>Math.abs(y)>1.5-r;
  assert.ok(findRoute({x:-10,y:0},{x:10,y:0},corridor,.4));
  assert.equal(findRoute({x:-10,y:0},{x:10,y:0},corridor,2.02),null);
});
