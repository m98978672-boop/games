import assert from 'node:assert/strict';
import {handleUpdate} from './core.mjs';
const token='a'.repeat(32), inbox=[], sent=[]; let used=false, closed=false, seq=0;
const conversations=new Map(), task={id:1,owner_id:101,status:'open',description:'Зарегистрируйся и подтверди почту',category:'referral',referral_link:'https://example.com/secret'};
const db={startBonus:async()=>({}),consumeRate:async()=>true,getBan:async()=>null,clearDraft:async()=>{},clearCompose:async()=>{},getRank:async()=>0,getRating:async()=>({count:0}),
 getPrivateLink:async(id,u)=>+id===1&&u===101&&!closed ? (used?{used:true}:{token}):null,
 resolvePrivate:async(t,u)=>t===token&&u!==101&&!used&&!closed?task:null,
 requestPrivate:async(t,u)=>{if(t!==token||u===101||used||closed||[...conversations.values()].some(c=>c.helper_id===u))return null; const c={id:++seq,task_id:1,owner_id:101,helper_id:u,status:'pending',private:true};conversations.set(c.id,c);return c;},
 deletePending:async(id)=>conversations.delete(id),getConversation:async(id)=>conversations.get(+id),getTask:async()=>task,
 acceptConversation:async(id,owner)=>{const c=conversations.get(+id);if(!c||c.status!=='pending'||owner!==101||closed||(c.private&&used))return null;if(c.private)used=true;c.status='active';return c;},
};
const send=async(id,text,k)=>{sent.push({id,text,k});};
const msg=(id,text)=>handleUpdate({message:{chat:{id,type:'private'},from:{id},text}},db,send);
const tap=(id,data)=>handleUpdate({callback_query:{from:{id},message:{chat:{id,type:'private'}},data}},db,send);
await msg(101,'/requestlink 1');assert.match(sent.at(-1).text,new RegExp(token));
await msg(102,`/start request_${token}`);assert.match(sent.at(-1).text,/Зарегистрируйся/);assert.doesNotMatch(sent.at(-1).text,/secret/);
await tap(102,`private:${token}`);assert.match(sent.at(-1).text,/Отклик отправлен/);
await msg(103,`/start request_${token}`);await tap(103,`private:${token}`);assert.equal(conversations.size,2);
await msg(101,'/accept 1');assert.equal(used,true);await msg(101,'/accept 2');assert.match(sent.at(-1).text,/недоступен/);
await msg(104,`/start request_${token}`);assert.match(sent.at(-1).text,/недоступно/);await msg(101,'/requestlink 1');assert.match(sent.at(-1).text,/уже использована/);
console.log('private invitation: preview, consent, single accepted response, reuse and ownership OK');
