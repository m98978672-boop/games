import assert from 'node:assert/strict';
import {createDb} from './db.mjs';
// Only safe GET reads are retried; mutations must never be replayed automatically.
let calls=0;
const readDb=createDb('https://example.invalid','test',async ()=>{calls++;return calls===1 ? new Response('',{status:503}) : new Response('[{"state":"choose_category"}]');});
assert.equal((await readDb.getDraft(1)).state,'choose_category'); assert.equal(calls,2);
calls=0;
const writeDb=createDb('https://example.invalid','test',async ()=>{calls++;return new Response('',{status:503});});
await assert.rejects(()=>writeDb.setDraft(1,'choose_category',null)); assert.equal(calls,1);
console.log('load behavior: bounded read retry; no mutation retry OK');
// A local burst simulation exercises dispatch only; it is not a capacity benchmark of Supabase or Telegram.
const {handleUpdate} = await import('./core.mjs');
let delivered=0;
const fake={consumeRate:async ()=>true,getBan:async ()=>null};
const began=performance.now();
await Promise.all(Array.from({length:1000},(_,i)=>handleUpdate({message:{chat:{id:i+1,type:'private'},from:{id:i+1},text:'/help'}},fake,async ()=>{delivered++})));
assert.equal(delivered,1000);
console.log(`simulated 1000 in-memory help requests: ${Math.round(performance.now()-began)} ms (no network)`);
