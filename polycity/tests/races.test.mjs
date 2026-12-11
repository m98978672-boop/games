import {test} from 'node:test';
import assert from 'node:assert/strict';
import {startRace,stepRace,raceTarget,RACE_POINTS} from '../races.js';
import {GARAGE} from '../delivery.js';
test('заезд доступен у сервиса и проходит контрольные точки по порядку',()=>{
 const van={...GARAGE,driving:true,phase:3,condition:100,speed:0};
 assert.equal(startRace({...van,driving:false}),null);assert.equal(startRace({...van,speed:3}),null);
 const race=startRace(van);assert.ok(race);assert.equal(raceTarget(race),RACE_POINTS[0]);
 assert.equal(stepRace(race,{...van,...RACE_POINTS[2]},1),null);
 assert.equal(stepRace(race,{...van,...RACE_POINTS[0]},1),'checkpoint');
 assert.equal(stepRace(race,{...van,...RACE_POINTS[1]},1),'checkpoint');
 assert.equal(stepRace(race,{...van,...RACE_POINTS[2]},1),'finish');
});
test('заезд отменяется при выходе, поломке или просрочке',()=>{
 const van={...GARAGE,driving:true,phase:3,condition:100,speed:0};
 assert.equal(stepRace(startRace(van),{...van,driving:false},1),'abandoned');
 assert.equal(stepRace(startRace(van),{...van,condition:0},1),'broken');
 assert.equal(stepRace(startRace(van),van,70),'late');
});
