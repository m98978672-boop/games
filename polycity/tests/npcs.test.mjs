import {test} from 'node:test';
import assert from 'node:assert/strict';
import {CITY_NPCS,FLOOR_NPC,npcLine,nearestNpc} from '../npcs.js';
test('у сотрудников и персонажей миссий есть реплики и проверка доступности',()=>{
  for(const npc of [...CITY_NPCS,FLOOR_NPC])assert.ok(npcLine(npc.role,{phase:1,stage:1}).includes(':'));
  assert.match(npcLine('warehouse',{phase:1}),/запись/);
  assert.match(npcLine('radio',{phase:2}),/передай/);
  const n=CITY_NPCS[0];assert.equal(nearestNpc(CITY_NPCS,{x:n.x,y:n.y}),n);
  assert.equal(nearestNpc(CITY_NPCS,{x:n.x,y:n.y},2,()=>false),null);
  assert.equal(nearestNpc(CITY_NPCS,{x:999,y:999}),null);
});
