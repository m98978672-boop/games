import {test} from 'node:test';
import assert from 'node:assert/strict';
import {createTouchInput,bindHold} from '../touch-input.js';

test('одинаковые и разные нажатия не теряются при отпускании одного пальца',()=>{
  const s=createTouchInput();
  s.press(1,'KeyW');s.press(2,'KeyW');s.press(3,'KeyD');s.release(1);
  assert.equal(s.has('KeyW'),true);assert.equal(s.has('KeyD'),true);
  s.release(2);assert.equal(s.has('KeyW'),false);assert.equal(s.has('KeyD'),true);
  s.clearAction('KeyD');assert.equal(s.has('KeyD'),false);
  s.press(4,'KeyG');s.clear();assert.equal(s.has('KeyG'),false);
});

test('удержание подавляет выделение и сбрасывается при отмене или потере захвата',()=>{
  const state=createTouchInput(),callbacks={},captured=[];
  const button={addEventListener:(type,fn)=>callbacks[type]=fn,setPointerCapture:id=>captured.push(id)};
  bindHold(button,'KeyW',state);
  let prevented=false;
  callbacks.pointerdown({pointerType:'touch',pointerId:7,preventDefault(){prevented=true;}});
  assert.equal(prevented,true);assert.deepEqual(captured,[7]);assert.equal(state.has('KeyW'),true);
  callbacks.pointercancel({pointerId:7});assert.equal(state.has('KeyW'),false);
  callbacks.pointerdown({pointerType:'touch',pointerId:9,preventDefault(){}});
  callbacks.lostpointercapture({pointerId:9});assert.equal(state.has('KeyW'),false);
  callbacks.pointerdown({pointerType:'mouse',button:2,pointerId:8,preventDefault(){throw Error('right click');}});
  assert.equal(state.has('KeyW'),false);
});
