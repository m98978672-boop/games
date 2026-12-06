import { test } from 'node:test';
import assert from 'node:assert/strict';
import {createFrameTelemetry} from '../telemetry.js';

test('телеметрия выключена по умолчанию; процентиль и FPS считаются по сырым интервалам',()=>{
  const t=createFrameTelemetry(4);t.sample(0);t.sample(10);assert.equal(t.snapshot().raw.length,0);
  t.setEnabled(true);[0,10,30,60,100].forEach(x=>t.sample(x));
  let s=t.snapshot();assert.deepEqual(s.raw,[10,20,30,40]);assert.equal(s.p50,20);assert.equal(s.p95,40);assert.equal(s.p99,40);assert.equal(s.fps,40);
  t.sample(150);s=t.snapshot();assert.deepEqual(s.raw,[20,30,40,50]);assert.equal(s.p50,30);
  t.setEnabled(false);assert.equal(t.snapshot().enabled,false);assert.deepEqual(t.snapshot().raw,[]);
});

test('пауза, скрытая вкладка и некорректное время не создают искусственный интервал',()=>{
  const t=createFrameTelemetry();t.setEnabled(true);t.sample(0);t.sample(20);t.sample(50,false);t.sample(10000);t.sample(10030);
  t.sample(NaN);t.sample(20000);t.sample(20040);assert.deepEqual(t.snapshot().raw,[20,30,40]);
  t.sample(20040);t.sample(20010);t.sample(20020);assert.deepEqual(t.snapshot().raw,[20,30,40,10]);
  t.reset();assert.equal(t.snapshot().p95,null);
  assert.throws(()=>createFrameTelemetry(0),RangeError);
});
