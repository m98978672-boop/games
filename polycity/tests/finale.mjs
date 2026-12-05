/* Free roam replaces the former interactive story but keeps legacy saves. */
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {configureFreeRoam,freeRoamTarget} from '../free-roam.js';
import {createDelivery} from '../delivery.js';
import {restoreStory,restoreDeliveryPhase} from '../story.js';
const main=readFileSync(new URL('../main.js',import.meta.url),'utf8');
const html=readFileSync(new URL('../index.html',import.meta.url),'utf8');
const saved={story:{stage:1},deliveryPhase:1};
const oldStory=restoreStory(saved.story),van=createDelivery();
configureFreeRoam(van);
assert.equal(van.phase,3);assert.equal(oldStory.stage,1);assert.equal(restoreDeliveryPhase(saved.deliveryPhase),1);
assert.match(main,/story:savedEconomy\?\.story/);
assert.match(main,/deliveryPhase:savedEconomy\?\.deliveryPhase/);
assert.doesNotMatch(main,/storyTarget\(|storyBoard\(|storyLeave\(|finishDelivery\(|showFinale\(/);
assert.doesNotMatch(html,/Задание «Запись в эфир»|Ночной паром спасён|id="story-action"/);
assert.equal(freeRoamTarget({}),null);
console.log('POLYCITY: свободная игра без сюжетных целей; старый прогресс сохранён');
