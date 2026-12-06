import assert from 'node:assert/strict';
import {handleUpdate} from './core.mjs';
const c={id:100,task_id:90,owner_id:1,helper_id:2,status:'active',referral_ready_at:null,owner_done:false,helper_done:false};
const compose=new Map(), offers=new Map(), sent=[];
const db={consumeRate:async()=>true,getBan:async()=>null,clearDraft:async()=>{},getDraft:async()=>null,
 clearCompose:async u=>compose.delete(u),getCompose:async u=>compose.get(u),
 setReferralCompose:async (u,id,mode,link=null)=>compose.set(u,{conversation_id:id,mode,referral_link:link}),
 getConversation:async id=>+id===100?c:null,getTask:async ()=>({id:90,category:'referral'}),
 submitReferral:async(id,u,link,terms)=>{if(c.referral_ready_at)return {ready:true,already_ready:true};offers.set(u,{user_id:u,link,terms,viewed_at:null});if(offers.size===2)c.referral_ready_at=new Date().toISOString();return {ready:offers.size===2}},
 getReferralOffers:async()=>Array.from(offers.values()), markReferralViewed:async(id,u)=>{offers.get(u).viewed_at ||= new Date().toISOString();return true},
 confirmDone:async(id,u)=>{const o=offers.get(u);if(!c.referral_ready_at||!o?.viewed_at)return {needs_view:true};const k=u===1?'owner_done':'helper_done',changed=!c[k];c[k]=true;return {...c,changed}},
};
const send=async(id,text,k)=>sent.push({id,text,k});
const msg=(id,text)=>handleUpdate({message:{chat:{id,type:'private'},from:{id},text}},db,send,99);
const cb=(id,action)=>handleUpdate({callback_query:{from:{id},data:`act:${action}:100`,message:{chat:{id,type:'private'}}}},db,send,99);
await cb(3,'refsetup');assert.equal(compose.has(3),false);
await cb(1,'refsetup');await msg(1,'not a link');assert.equal(compose.get(1).mode,'ref_link');
await msg(1,'https://example.com/ref1');assert.equal(compose.get(1).mode,'ref_terms');await msg(1,'Зарегистрироваться в сервисе');assert.equal(offers.size,1);assert.equal(c.referral_ready_at,null);
await cb(1,'showterms');assert.match(sent.at(-1).text,/пока не заполнены/);await cb(1,'done');assert.match(sent.at(-1).text,/Сначала оба/);
await cb(2,'refsetup');await msg(2,'XYZ-123');await msg(2,'Подписаться на один канал');assert.equal(offers.size,2);assert.ok(c.referral_ready_at);assert.equal(sent.at(-1).id,1);
await cb(3,'showterms');assert.match(sent.at(-1).text,/недоступен/);
await cb(1,'showterms');assert.match(sent.at(-1).text,/Подписаться на один канал/);assert.match(sent.at(-1).text,/XYZ-123/);assert.match(sent.at(-1).text,/25 секунд/);assert.ok(offers.get(1).viewed_at);const seen=offers.get(1).viewed_at;
await cb(1,'showterms');assert.equal(offers.get(1).viewed_at,seen);
await cb(1,'done');assert.equal(c.owner_done,true);await cb(2,'done');assert.match(sent.at(-1).text,/Сначала оба/);
await cb(2,'showterms');await cb(2,'done');assert.equal(c.helper_done,true);assert.ok(sent.at(-1).k.inline_keyboard);
console.log('mutual referrals: both links, terms, access checks, review gating and completion OK');
