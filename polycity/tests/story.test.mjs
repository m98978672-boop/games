import { test } from 'node:test';
import assert from 'node:assert/strict';
import { FERRY_STOPS, ferryState, arrivalEstimate, restoreFerryService } from '../ferry.js';
import { createEconomy, payDelivery, takeItem, checkout, WAGE } from '../economy.js';
import { restoreStory, restoreDeliveryPhase, finishDelivery, talkToDockworker, storyBoard, storyLeave, storyTarget, DOCK_REWARD, FERRY_REWARD } from '../story.js';

test('сюжет: запись, разговор и поездка на пароме только в правильном порядке', () => {
  const s = restoreStory();
  assert.equal(talkToDockworker(s,FERRY_STOPS[0]),0);
  storyBoard(s,0); assert.equal(storyLeave(s,1),0);
  assert.equal(finishDelivery(s),true);
  assert.equal(finishDelivery(s),false);
  assert.equal(talkToDockworker(s,FERRY_STOPS[2]),0);
  assert.equal(talkToDockworker(s,FERRY_STOPS[0]),DOCK_REWARD);
  assert.equal(talkToDockworker(s,FERRY_STOPS[0]),0);
  storyBoard(s,1); assert.equal(storyLeave(s,1),0);
  storyBoard(s,0); assert.equal(storyLeave(s,0),0);
  storyBoard(s,0); assert.equal(storyTarget(s).name,FERRY_STOPS[1].name);
  assert.equal(storyLeave(s,1),FERRY_REWARD);
  assert.equal(storyLeave(s,1),0);
  assert.equal(s.stage,3);
});

test('цикл: зарплата, покупка, восстановление и отсутствие повторных наград', () => {
  const e=createEconomy(), story=restoreStory();
  assert.equal(e.cash,85);
  assert.equal(payDelivery(e),true); finishDelivery(story);
  assert.equal(e.cash,85+WAGE);
  assert.equal(takeItem(e,'cafe','bun'),'taken');
  assert.equal(checkout(e,'cafe'),true);
  const snapshot=JSON.parse(JSON.stringify({...e,story,deliveryPhase:3}));
  const loaded=createEconomy(snapshot), restored=restoreStory(snapshot.story,loaded.wages);
  assert.equal(loaded.owned.bun,1); assert.equal(loaded.cash,85+WAGE-22);
  assert.equal(restoreDeliveryPhase(snapshot.deliveryPhase,loaded.wages),3);
  assert.equal(payDelivery(loaded),false); assert.equal(finishDelivery(restored),false);
  assert.equal(talkToDockworker(restored,FERRY_STOPS[0]),DOCK_REWARD);
  loaded.cash+=DOCK_REWARD; storyBoard(restored,0); loaded.cash+=storyLeave(restored,1);
  const again=restoreStory(JSON.parse(JSON.stringify(restored)),loaded.wages);
  assert.equal(talkToDockworker(again,FERRY_STOPS[0]),0);
  assert.equal(storyLeave(again,1),0);
});

test('старые и повреждённые сохранения безопасно восстанавливаются', () => {
  assert.equal(restoreStory(undefined,1).stage,1);
  assert.equal(restoreDeliveryPhase(undefined,1),3);
  assert.equal(restoreDeliveryPhase(1,0),1);
  assert.equal(restoreDeliveryPhase(42,0),0);
  assert.equal(restoreStory({stage:-1},0).stage,0);
  const s=restoreStory({stage:2,boardedSouth:true});
  assert.equal(s.boardedSouth,false);
});


test('восстановленное расписание ускоряет паром и не телепортирует его при переключении',()=>{
  const schedule={restored:false,offset:0},time=27;
  const before=ferryState(time,schedule);
  assert.ok(before.docked);assert.equal(before.index,1);
  assert.equal(restoreFerryService(schedule,time,1),true);
  const after=ferryState(time,schedule);
  assert.equal(after.y,before.y);assert.equal(after.index,before.index);assert.equal(after.docked,true);
  assert.equal(ferryState(time+18,schedule).index,2);
  assert.ok(arrivalEstimate(time,0,schedule)<arrivalEstimate(time,0));
  assert.equal(restoreFerryService(schedule,time,99),false);
});
