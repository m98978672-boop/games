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
// Matching uses database transactions, and the client cannot supply an owner for a task.
const requests=[];
const matchDb=createDb('https://example.invalid','test',async(url,opts)=>{requests.push({url,body:JSON.parse(opts.body)});return new Response('null',{status:200});});
await matchDb.requestConversation(12,999,123);await matchDb.acceptConversation(44,123);
assert.match(requests[0].url,/rpc\/vyruchay_v2_request_conversation$/);assert.deepEqual(requests[0].body,{p_task:12,p_helper:123});
assert.match(requests[1].url,/rpc\/vyruchay_v2_accept_conversation$/);assert.deepEqual(requests[1].body,{p_conversation:44,p_owner:123});
console.log('matching: atomic RPC endpoints and trusted task ownership OK');
