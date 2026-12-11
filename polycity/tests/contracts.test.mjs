import {test} from 'node:test';
import assert from 'node:assert/strict';
import {CONTRACTS,contractOffer,contractAction,stepContract} from '../contracts.js';
test('рейс требует остановки, загрузки и доставки по разным адресам',()=>{
 for(const c of CONTRACTS){const j={...c,left:c.seconds};assert.equal(contractAction(j,{...c.to,driving:true,speed:0}),null);
 assert.equal(contractAction(j,{...c.from,driving:true,speed:8}),null);
 assert.equal(contractAction(j,{...c.from,driving:true,speed:0}),'loaded');
 assert.equal(contractAction(j,{...c.to,driving:true,speed:0}),'paid');}
 assert.equal(contractOffer(3),contractOffer(0));
});
test('рейс провален при поломке или истечении срока',()=>{
 const j={left:2};assert.equal(stepContract(j,{condition:50},1),null);assert.equal(stepContract(j,{condition:50},1),'late');
 assert.equal(stepContract(j,{condition:0},0),'broken');
});
