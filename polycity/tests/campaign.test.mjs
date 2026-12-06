import {test} from 'node:test';
import assert from 'node:assert/strict';
import {restoreCampaign,startCampaign,markCampaignTheft,cancelCampaign,completeCampaign,campaignTarget,campaignRepairPrice} from '../campaign.js';
import {GARAGE,createDelivery} from '../delivery.js';

test('выбор, повтор, награда один раз и независимость старых сохранений',()=>{
  for(const [choice,pay] of [['agree',35],['steal',55]]){
    let c=restoreCampaign(undefined),van=createDelivery();assert.equal(startCampaign(c,choice),true);
    assert.equal(startCampaign(c,choice),false);
    assert.equal(markCampaignTheft(c),choice==='steal');assert.equal(markCampaignTheft(c),false);
    c=restoreCampaign(JSON.parse(JSON.stringify(c)));assert.equal(c.stage,'drive');
    assert.equal(completeCampaign(c,van,GARAGE),0);
    Object.assign(van,{x:GARAGE.x,y:GARAGE.y,driving:true,speed:2});assert.equal(completeCampaign(c,van,GARAGE),0);
    van.speed=0;van.condition=0;assert.equal(completeCampaign(c,van,GARAGE),0);van.condition=100;
    assert.equal(completeCampaign(c,van,GARAGE),pay);assert.equal(completeCampaign(c,van,GARAGE),0);
    c=restoreCampaign(JSON.parse(JSON.stringify(c)));assert.equal(completeCampaign(c,van,GARAGE),0);
    assert.equal(c.stage,'done');assert.equal(campaignRepairPrice(10,c),choice==='agree'?8:12);
    assert.equal(cancelCampaign(c),false);
  }
});

test('отмена и повреждение сохраняют возможность повторить, будущая версия не перезаписывается',()=>{
  const c=restoreCampaign(null),van=createDelivery(),mechanic={x:-13,y:-50};
  assert.equal(campaignTarget(c,mechanic,van,GARAGE).x,mechanic.x);
  assert.equal(startCampaign(c,'bad'),false);assert.equal(startCampaign(c,'agree'),true);
  assert.equal(campaignTarget(c,mechanic,van,GARAGE).x,van.x);van.driving=true;
  assert.equal(campaignTarget(c,mechanic,van,GARAGE).x,GARAGE.x);
  assert.equal(cancelCampaign(c),true);assert.equal(cancelCampaign(c),false);assert.equal(startCampaign(c,'steal'),true);
  assert.equal(restoreCampaign({version:8,stage:'done'}),null);
  assert.equal(restoreCampaign({version:1,stage:'done',choice:'steal',rewardClaimed:false}),null);
  assert.equal(restoreCampaign({version:1,stage:'drive',choice:'unknown'}),null);
});
