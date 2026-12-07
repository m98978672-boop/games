// Behavioral emulation: two independent Telegram inboxes. No production accounts or data.
import assert from 'node:assert/strict';
import {handleUpdate} from './core.mjs';
const drafts=new Map(),compose=new Map(),tasks=new Map(),dialogs=new Map(),offers=new Map(),ratings=[],cases=[];
let seq=140, clock=1000;
const db={
 startBonus: async ()=>({}),
 getPrivateLink: async()=>({token:'a'.repeat(32),used:false}),
 consumeRate:async()=>true,getBan:async()=>null,getRank:async()=>0,getRating:async()=>({count:0,average:0}),
 clearDraft:async u=>drafts.delete(u),getDraft:async u=>drafts.get(u),setDraft:async(u,state,category)=>drafts.set(u,{state,category}),
 setReferralDraft:async(u,state,referral_link=null)=>drafts.set(u,{state,category:'referral',referral_link}),
 clearCompose:async u=>compose.delete(u),getCompose:async u=>compose.get(u),setCompose:async(u,id)=>compose.set(u,{conversation_id:id,mode:'message'}),
 setReferralCompose:async(u,id,mode,referral_link=null)=>compose.set(u,{conversation_id:id,mode,referral_link}),
 publishReferral:async(u,description)=>{const d=drafts.get(u);if(d?.state!=='ref_terms')return null;drafts.delete(u);const t={id:++seq,owner_id:u,category:'referral',description,referral_link:d.referral_link,status:'open'};tasks.set(t.id,t);return t},
 listTasks:async(cat,u)=>[...tasks.values()].filter(t=>t.owner_id!==u&&t.status==='open'&&t.category===cat).map(({referral_link,...t})=>t),
 getTask:async id=>tasks.get(+id),listOwnTasks:async u=>[...tasks.values()].filter(t=>t.owner_id===u),
 requestConversation:async(task_id,owner_id,helper_id)=>{if([...dialogs.values()].some(c=>c.task_id===task_id&&c.helper_id===helper_id))return null;const c={id:++seq,task_id,owner_id,helper_id,status:'pending',owner_done:false,helper_done:false,referral_ready_at:null};dialogs.set(c.id,c);return {...c}},
 deletePending:async id=>dialogs.delete(+id),getConversation:async id=>{const c=dialogs.get(+id);return c&&{...c}},listConversations:async u=>[...dialogs.values()].filter(c=>[c.owner_id,c.helper_id].includes(u)),
 acceptConversation:async(id,u)=>{const c=dialogs.get(+id);if(!c||c.owner_id!==u||c.status!=='pending')return null;c.status='active';const t=tasks.get(c.task_id);if(t.category==='referral'&&t.referral_link)offers.set(`${c.id}:${u}`,{user_id:u,link:t.referral_link,terms:t.description,viewed_at:null});return {...c}},
 submitReferral:async(id,u,link,terms)=>{const c=dialogs.get(+id);if(!c||c.status!=='active'||![c.owner_id,c.helper_id].includes(u))return null;if(c.referral_ready_at)return {ready:true,already_ready:true};offers.set(`${id}:${u}`,{user_id:u,link,terms,viewed_at:null});const ready=offers.has(`${id}:${c.owner_id}`)&&offers.has(`${id}:${c.helper_id}`);if(ready)c.referral_ready_at=clock;return {ready,already_ready:false}},
 getReferralOffers:async id=>[...offers.entries()].filter(([k])=>k.startsWith(`${id}:`)).map(([,v])=>({...v})),
 markReferralViewed:async(id,u)=>{const o=offers.get(`${id}:${u}`);if(!o)return false;o.viewed_at??=clock;return true},
 confirmDone:async(id,u)=>{const c=dialogs.get(+id),o=offers.get(`${id}:${u}`);if(!c||c.status!=='active'||![c.owner_id,c.helper_id].includes(u))return null;if(!c.referral_ready_at||!o?.viewed_at)return {needs_view:true};const k=c.owner_id===u?'owner_done':'helper_done',changed=!c[k];c[k]=true;return {...c,changed}},
 decline:async(id,u)=>{const c=dialogs.get(+id);if(!c||c.status!=='active'||![c.owner_id,c.helper_id].includes(u)||c.owner_done&&c.helper_done)return null;const seen=offers.get(`${id}:${u}`)?.viewed_at;const grace=!c.referral_ready_at||!seen||clock<=seen+25;c.status='stopped';return {...c,grace,count:1,penalty:0}},
 saveRating:async(id,r,s,stars)=>{if(ratings.some(x=>x.id===id&&x.r===r))return false;ratings.push({id,r,s,stars});return true},
 fileCase:async(id,u,severity,reason)=>{cases.push({id,u,severity,reason});return {case_id:cases.length,subject_id:dialogs.get(+id).owner_id,new_ban:false}},
};
const inbox=new Map([[1001,[]],[1002,[]]]);
const send=async(id,text,k)=>{if(!inbox.has(id))throw Error('unexpected recipient '+id);inbox.get(id).push({text,k});};
const message=async(id,text)=>{await handleUpdate({message:{from:{id},chat:{id,type:'private'},text}},db,send);};
const tap=async(id,button)=>{const msgs=inbox.get(id);let item;for(let i=msgs.length-1;i>=0&&!item;i--)for(const row of msgs[i].k?.inline_keyboard||[])for(const b of row)if(b.text.includes(button)){item=b;break;}assert.ok(item,`user ${id}: missing button ${button}`);await handleUpdate({callback_query:{from:{id},message:{chat:{id,type:'private'}},data:item.callback_data}},db,send);};
const last=id=>inbox.get(id).at(-1).text;
const log=(id,label)=>console.log(`${id===1001?'Аня':'Борис'} · ${label}: ${last(id).split('\n')[0]}`);
const create=async()=>{await message(1001,'📝 Подать запрос');await tap(1001,'Рефералы');assert.match(last(1001),/ссылку или реферальный код/);await message(1001,'Привет! Вот моя ссылка: https://example.com/invite-anya');assert.match(last(1001),/сообщение со ссылкой сохранено/i);assert.equal(drafts.get(1001).referral_link,'Привет! Вот моя ссылка: https://example.com/invite-anya');assert.match(last(1001),/условия/);await message(1001,'Зарегистрируйтесь в сервисе и подтвердите почту');assert.match(last(1001),/опубликовано/);log(1001,'заявка');};
const discover=async()=>{await message(1002,'🔎 Найти запрос');await tap(1002,'Рефералы');assert.match(last(1002),/Зарегистрируйтесь/);assert.doesNotMatch(last(1002),/invite-anya/);await tap(1002,'Откликнуться');assert.match(last(1002),/Отклик отправлен/);assert.match(last(1001),/Отклик на задачу/);log(1002,'нашёл и откликнулся');await tap(1001,'Принять');assert.match(last(1002),/Автор принял/);log(1001,'приняла');};
await message(1001,'/start');await message(1002,'/start');await create();await discover();
await tap(1001,'Готово');assert.match(last(1001),/Сначала оба/);log(1001,'попытка завершить слишком рано');
await tap(1002,'Условия рефералов');await message(1002,'not a valid code');assert.match(last(1002),/3–80/);await message(1002,'BOB-2026');await message(1002,'Подпишитесь на один канал и зарегистрируйтесь');assert.match(last(1001),/Оба участника/);log(1002,'заполнил данные');
await tap(1001,'Посмотреть условия');assert.match(last(1001),/BOB-2026/);assert.match(last(1001),/Привет! Вот моя ссылка/);assert.match(last(1001),/25 секунд/);log(1001,'увидела условия');
await tap(1001,'Написать');await message(1001,'Подскажи, подписка обязательна?');assert.match(last(1002),/подписка обязательна/);assert.match(last(1001),/отправлено/);
await tap(1001,'Написать');await handleUpdate({message:{from:{id:1001},chat:{id:1001,type:'private'},text:'Нажми здесь',entities:[{type:'text_link',offset:0,length:11,url:'https://bit.ly/example'}]}},db,send);assert.match(last(1002),/https:\/\/bit.ly\/example/);assert.match(last(1002),/Сокращённая/);
clock+=10;await tap(1001,'Посмотреть условия');clock+=10;await tap(1001,'Отказаться');await tap(1001,'Да, отказаться');assert.match(last(1001),/период ознакомления/);assert.match(last(1002),/отказался/);await tap(1001,'Да, отказаться');assert.match(last(1001),/уже закрыта/);log(1001,'повторный отказ не засчитан');
await create();await discover();await tap(1002,'Условия рефералов');await message(1002,'BOB-NEW');await message(1002,'Зарегистрируйтесь и подтвердите почту');
await tap(1002,'Посмотреть условия');await tap(1001,'Посмотреть условия');
await tap(1002,'Готово');assert.match(last(1002),/Ожидаем второго/);assert.match(last(1001),/Собеседник подтвердил/);
await tap(1001,'Завершить');assert.match(last(1001),/Оба участника/);assert.match(last(1002),/Оба подтвердили/);
await tap(1001,'5⭐');await tap(1002,'4⭐');assert.equal(ratings.length,2);log(1001,'оценка');
await tap(1002,'Пожаловаться');assert.match(last(1002),/\/reportchat \d+ причина/);const cmd=last(1002).match(/\/reportchat \d+/)[0];await message(1002,`${cmd} Партнёр не выполнил задание`);assert.equal(cases.length,1);log(1002,'жалоба');
console.log('Two-user emulation: complete; no real Telegram or external service involved.');
