import assert from 'node:assert/strict';
import {handleUpdate} from './core.mjs';
const starts=new Set(), promotions=new Set(), points=new Map(), out=[];
const add=(id,n)=>points.set(id,(points.get(id)||0)+n);
const db={consumeRate:async()=>true,getBan:async()=>null,clearDraft:async()=>{},clearCompose:async()=>{},getRank:async u=>points.get(u)||0,
 startBonus:async(user,_update,payload)=>{const fresh=!starts.has(user); starts.add(user);if(payload==='promo10'){if(promotions.has(user))return {promo_already:true};promotions.add(user);add(user,10);return {promo:true};} const m=payload.match(/^invite_(\d+)$/);if(fresh&&m&&+m[1]!==user&&starts.has(+m[1])){add(user,1);add(+m[1],1);return {invited:true,inviter:+m[1]}}return {};}};
const send=async(id,text,k)=>out.push({id,text,k});let update=1;
const msg=(id,text)=>handleUpdate({update_id:update++,message:{chat:{id,type:'private'},from:{id},text}},db,send,99);
await msg(1,'/start');await msg(1,'🎁 Пригласить друга');assert.match(out.at(-1).text,/https:\/\/t.me\/newsmiras_bot\?start=invite_1/);
await msg(2,'/start invite_1');assert.equal(points.get(1),1);assert.equal(points.get(2),1);assert.equal(out.at(-2).id,1);assert.match(out.at(-1).text,/\+1/);
await msg(2,'/start invite_1');assert.equal(points.get(1),1);assert.equal(points.get(2),1);
await msg(2,'/start promo10');assert.equal(points.get(2),11);assert.match(out.at(-1).text,/\+10/);
await msg(2,'/start promo10');assert.equal(points.get(2),11);assert.match(out.at(-1).text,/уже получен/);
await msg(3,'/start invite_3');assert.equal(points.get(3),undefined);
await msg(4,'/start promo10');assert.equal(points.get(4),10);
await msg(2,'🏅 Мой ранг');assert.match(out.at(-1).text,/\+11/);
console.log('bot invitations: welcome, +1 each, +10 once, repeats, self-invite and rank OK');
// Deep links deliver their parameter as /start; old users cannot become a new referral later.
await msg(5,'/start');await msg(5,'/start invite_1');assert.equal(points.get(5),undefined);assert.equal(points.get(1),1);
await msg(6,'/start invite_777');assert.equal(points.get(6),undefined);
await msg(7,'/start promo10');await msg(7,'/start invite_1');assert.equal(points.get(7),10);assert.equal(points.get(1),1);
await msg(8,'/start@newsmiras_bot invite_1');assert.equal(points.get(8),1);assert.equal(points.get(1),2);
console.log('bot invitations: existing user, unknown inviter, promotion-first and addressed /start OK');
