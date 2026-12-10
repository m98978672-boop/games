import { test } from 'node:test';
import assert from 'node:assert/strict';
import { pedestrianGroup, skipHiddenPedestrian } from '../pedestrian-render.js';

test('дальние части персонажа пропускаются только после решения для тела', () => {
  const decisions=new Map();
  for(const id of ['walk-12:body','walk-12:head','walk-12:arm:-1','walk-12:leg:1','walk-12:shin:1']) assert.equal(pedestrianGroup(id),'walk-12');
  assert.equal(pedestrianGroup('cross:-32:0:body'),'cross:-32:0');
  assert.equal(pedestrianGroup('customer:cafe:browse0:shin:-1'),'customer:cafe:browse0');
  assert.equal(pedestrianGroup('avatar:body'),null);
  assert.equal(skipHiddenPedestrian('walk-12',decisions),false);
  decisions.set('walk-12',false);
  assert.equal(skipHiddenPedestrian('walk-12',decisions),true);
  decisions.set('walk-12',true);
  assert.equal(skipHiddenPedestrian('walk-12',decisions),false);
  assert.equal(skipHiddenPedestrian(null,decisions),false);
});
