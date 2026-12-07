import assert from 'node:assert/strict';
import {handleUpdate} from './core.mjs';
const profiles=new Map(),out=[];
const db={consumeRate:async()=>true,getBan:async()=>null,getRank:async()=>0,clearDraft:async()=>{},clearCompose:async()=>{},
 getStickrat:async u=>profiles.get(u)||{head:'none',body:'none',rank:0,progress:0},
 wearStickrat:async(u,slot,item)=>{let p=profiles.get(u)||{head:'none',body:'none',rank:0,progress:0};if(item==='crown'&&p.rank<30)return false;p={...p,[slot]:item};profiles.set(u,p);return true;}};
const send=async(id,text,k,photo)=>out.push({id,text,k,photo});
const msg=(id,text)=>handleUpdate({message:{chat:{id,type:'private'},from:{id},text}},db,send);
const tap=(id,data)=>handleUpdate({callback_query:{from:{id},message:{chat:{id,type:'private'}},data}},db,send);
await msg(1,'🐭 Мой СтикРет');assert.match(out.at(-1).photo,/none-none\.jpg/);assert.match(out.at(-1).text,/батлпасс/);
await tap(1,'stick:head:cap');await tap(1,'stick:body:scarf');assert.match(out.at(-1).photo,/cap-scarf\.jpg/);
await tap(1,'stick:head:crown');assert.match(out.at(-1).text,/закрыта/);assert.equal(profiles.get(1).head,'cap');
await msg(2,'🐭 Мой СтикРет');assert.match(out.at(-1).photo,/none-none\.jpg/);
console.log('StickRat: individual slots, locked items, private user state and photo selection OK');
