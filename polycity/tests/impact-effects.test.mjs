import {test} from 'node:test';import assert from 'node:assert/strict';
import {createImpactEffects,emitImpact,impactParticle,IMPACT_DURATION} from '../impact-effects.js';
import {createResident,startleResident,stepResident,residentAnimation} from '../street-life.js';
test('искры привязаны к точке удара и исчезают, не создавая бесконечный поток',()=>{
 const fx=createImpactEffects();assert.equal(impactParticle(fx,0,0),null);
 assert.equal(emitImpact(fx,{x:3,y:5,h:1.7},10,'crash'),true);
 for(let i=0;i<6;i++){const p=impactParticle(fx,i,10.2);assert.ok(p);assert.ok(p.h>=1.29);assert.ok(Object.values(p).every(Number.isFinite));}
 assert.equal(impactParticle(fx,0,10+IMPACT_DURATION),null);
 assert.equal(impactParticle(fx,6,10.2),null);
 assert.equal(emitImpact(fx,{x:NaN,y:0,h:1},11),false);
});
test('испуг от сигнала останавливает походку, затем прохожий продолжает путь',()=>{
 const s=createResident(),motion=t=>({x:0,y:t}),time=10;startleResident(s,time);
 const before=residentAnimation(s,time+.1,.7);assert.equal(before.gait,0);assert.ok(before.left<0);
 stepResident(s,motion,time+.1,.1,()=>false);assert.equal(s.delay,.1);
 stepResident(s,motion,time+1,.1,()=>false);assert.equal(s.delay,.1);
 assert.equal(residentAnimation(s,time+1,.7).gait,.7);
});
