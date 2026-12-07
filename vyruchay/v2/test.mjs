import assert from 'node:assert/strict';
import { handleUpdate } from './core.mjs';
const tasks = [], conversations = [], ratings = [], drafts = new Map(), composes = new Map(), reports = [], out = [];
const db = {
 startBonus: async ()=>({}),
 getPrivateLink: async()=>({token:'a'.repeat(32),used:false}),
 setReferralDraft: async (u,state,link=null)=>drafts.set(u,{state,category:'referral',referral_link:link}),
 publishReferral: async (u,description)=>{const d=drafts.get(u);if(!d||d.state!=='ref_terms')return null;drafts.delete(u);const t={id:tasks.length+1,owner_id:u,category:'referral',description,referral_link:d.referral_link,status:'open'};tasks.push(t);return t},
 clearCompose: async u=>composes.delete(u), getCompose: async u=>composes.get(u), setCompose: async (u,id)=>composes.set(u,{conversation_id:id}),
 consumeRate: async ()=>true, getBan: async ()=>null, getRank: async ()=>0,
 fileCase: async (c,u,severity,reason)=>{reports.push([c,u,severity,reason]);return {case_id:1,subject_id:1,strikes:1,new_ban:false}},
 submitAppeal: async ()=>({not_banned:true}), listAppeals: async ()=>[], listSerious: async ()=>[], resolveAppeal: async ()=>null,
 clearDraft: async u=>drafts.delete(u), setDraft: async (u,state,category)=>drafts.set(u,{state,category}), getDraft: async u=>drafts.get(u),
 publishTask: async (u,description)=>{const d=drafts.get(u);if(!d)return null;drafts.delete(u);const t={id:tasks.length+1,owner_id:u,category:d.category,description,status:'open'};tasks.push(t);return t},
 createTask: async (u,category,description)=>{const t={id:tasks.length+1,owner_id:u,category,description,status:'open'};tasks.push(t);return t},
 getTask: async id=>tasks.find(t=>t.id===+id), listTasks: async (category,u)=>tasks.filter(t=>t.category===category&&t.owner_id!==u&&t.status==='open'), listOwnTasks: async u=>tasks.filter(t=>t.owner_id===u),
 requestConversation: async (task,owner,helper)=>{if(conversations.some(c=>c.task_id===task&&c.helper_id===helper))return null;const c={id:conversations.length+1,task_id:task,owner_id:owner,helper_id:helper,status:'pending',owner_done:false,helper_done:false};conversations.push(c);return c},
 deletePending: async ()=>{}, getConversation: async id=>conversations.find(c=>c.id===+id), listConversations: async u=>conversations.filter(c=>[c.owner_id,c.helper_id].includes(u)),
 acceptConversation: async (id,u)=>{const c=conversations.find(c=>c.id===+id&&c.owner_id===u&&c.status==='pending');if(c)c.status='active';return c},
 stopConversation: async (id,u)=>{const c=conversations.find(c=>c.id===+id&&[c.owner_id,c.helper_id].includes(u)&&c.status!=='stopped');if(c)c.status='stopped';return c},
 confirmDone: async (id,u)=>{const c=conversations.find(c=>c.id===+id&&[c.owner_id,c.helper_id].includes(u)&&c.status==='active');if(c){const k=c.owner_id===u?'owner_done':'helper_done'; const changed=!c[k];c[k]=true;return {...c,changed};}return c},
 saveRating: async (c,r,s,stars)=>{if(ratings.some(x=>x.c===c&&x.r===r))return false;ratings.push({c,r,s,stars});return true},
 getRating: async u=>{const rows=ratings.filter(x=>x.s===u);return {count:rows.length,average:rows.reduce((sum,x)=>sum+x.stars,0)/(rows.length||1)}},
 report: async (...x)=>reports.push(x), closeTask: async (id,u)=>{const t=tasks.find(t=>t.id===+id&&t.owner_id===u&&t.status==='open');if(t)t.status='closed';return !!t}
};
const send=async (id,text)=>out.push({id,text});
const msg=(id,text)=>handleUpdate({message:{chat:{type:'private',id},from:{id,username:'ignored_username'},text}},db,send);
await msg(1,'➕ Создать');assert.match(out.at(-1).text,/СОЗДАТЬ ОБЪЯВЛЕНИЕ/);await msg(1,'🎁 Рефералы');assert.match(out.at(-1).text,/ссылку/);await msg(1,'это не ссылка и не код');assert.equal(tasks.length,0);await msg(1,'https://example.com/myref');assert.match(out.at(-1).text,/условия/);await msg(1,'Ищу обмен приглашениями в приложение');assert.equal(tasks[0].referral_link,'https://example.com/myref');
await msg(2,'🗂 Каталог');assert.match(out.at(-1).text,/КАТАЛОГ/);await msg(2,'🎁 Рефералы');assert.match(out.at(-1).text,/Ищу обмен/);assert.doesNotMatch(out.at(-1).text,/myref/);
await msg(2,'/respond 1');assert.equal(conversations[0].status,'pending'); assert.doesNotMatch(out.at(-2).text,/ignored_username/);
await msg(3,'/accept 1');assert.equal(conversations[0].status,'pending');
await msg(1,'/accept 1');assert.equal(conversations[0].status,'active');
await msg(3,'/msg 1 test');assert.match(out.at(-1).text,/недоступен/);
await msg(2,'/referral 1 https://example.com/ref');assert.match(out.at(-2).text,/не проверена/);
await msg(2,'/checkref 1');assert.match(out.at(-1).text,/не проверка/);
await msg(2,'/msg 1 Привет!');assert.equal(out.at(-2).id,1);assert.doesNotMatch(out.at(-2).text,/ignored_username/);
await msg(2,'/rate 1 5');assert.equal(ratings.length,0);
await msg(1,'/done 1');await msg(2,'/done 1');await handleUpdate({callback_query:{data:'rate:1:5',from:{id:1},message:{chat:{id:1,type:'private'}}}},db,send);await msg(1,'/rate 1 5');assert.equal(ratings.length,1);
await msg(2,'/reportchat 1 спам');assert.equal(reports.length,1);
await msg(3,'/severe 1 мошенник');assert.equal(reports.length,1);
await msg(2,'/severe 1 мошенник');assert.equal(reports.length,2);
await msg(2,'/appeals');assert.match(out.at(-1).text,/только администратору/);
await msg(1,'/stop 1');await msg(2,'/msg 1 hello');assert.match(out.at(-1).text,/недоступен/);
console.log('v2: categories, consent, anonymous relay, ratings and access checks OK');

// Administrative access and appeal availability during a ban.
const modMessages = [];
const modSend = async (id,text) => modMessages.push({id,text});
const modDb = {...db, getBan:async () => ({ban_until:new Date(Date.now()+3600000).toISOString()}),
 submitAppeal:async () => ({id:7}), listAppeals:async () => [{id:7,user_id:2,reason:'ошибка'}],
 resolveAppeal:async (id,ok) => ({id,user_id:2,status:ok?'approved':'rejected'})};
const modMsg = (id,text) => handleUpdate({message:{chat:{type:'private',id},from:{id},text}},modDb,modSend,5896173336);
await modMsg(2,'➕ Создать'); assert.match(modMessages.at(-1).text,/ограничен/);
await modMsg(2,'/appeal ошибочная блокировка'); assert.equal(modMessages.at(-2).id,5896173336);
await modMsg(3,'/resolve 7 approve'); assert.match(modMessages.at(-1).text,/администратору/);
await modMsg(5896173336,'/resolve 7 approve'); assert.equal(modMessages.at(-2).id,2);
console.log('v2: ban gating, appeals and administrator authorization OK');
// Refusal confirmation is explicit; no penalties before confirming or for a nonparticipant.
let declines=0;
const referralConvo={id:77,task_id:1,owner_id:1,helper_id:2,status:'active',owner_done:false,helper_done:false};
const refusalDb={...db, getConversation:async ()=>referralConvo, decline:async (_id,user)=>{if(![1,2].includes(user)||referralConvo.status!=='active')return null; referralConvo.status='stopped'; declines++; return {...referralConvo,count:declines,penalty:declines>3?1:0};}};
const ui=[];const uiSend=async (id,text,keyboard)=>ui.push({id,text,keyboard});
const uiMessage=(id,text)=>handleUpdate({message:{chat:{type:'private',id},from:{id},text}},refusalDb,uiSend);
await uiMessage(2,'/decline 77');assert.equal(declines,0);assert.match(ui.at(-1).text,/первые 3/i);assert.ok(ui.at(-1).keyboard.inline_keyboard);
await uiMessage(3,'/decline_confirm 77');assert.equal(declines,0);
await handleUpdate({callback_query:{data:'act:confirm:77',from:{id:2},message:{chat:{id:2,type:'private'}}}},refusalDb,uiSend);
assert.equal(declines,1);assert.match(ui.at(-2).text,/Без снижения/);
await uiMessage(2,'/decline_confirm 77');assert.equal(declines,1);
// An attacker cannot reuse a callback bound to a different private chat.
await handleUpdate({callback_query:{data:'act:confirm:77',from:{id:2},message:{chat:{id:3,type:'private'}}}},refusalDb,uiSend); assert.equal(declines,1);
console.log('v2: refusal confirmation, ownership and repeat protection OK');
// Aggregate stats and its button are only available to the configured administrator.
const statsOut=[];const statsSend=async (id,text,keyboard)=>statsOut.push({id,text,keyboard});
const statsDb={...db,usageSummary:async (excluded)=>{assert.equal(excluded,5896173336);return {users:4,operations:21}}};
const statsMsg=(id,text)=>handleUpdate({message:{chat:{type:'private',id},from:{id},text}},statsDb,statsSend,5896173336);
await statsMsg(5896173336,'/start');assert.ok(statsOut.at(-1).keyboard.keyboard.flat().includes('📊 Статистика'));
await statsMsg(2,'/start');assert.ok(!statsOut.at(-1).keyboard.keyboard.flat().includes('📊 Статистика'));
await statsMsg(2,'/stats');assert.match(statsOut.at(-1).text,/только администратору/);
await statsMsg(5896173336,'📊 Статистика');assert.match(statsOut.at(-1).text,/Пользователей без тебя: 4/);assert.match(statsOut.at(-1).text,/Действий без тебя: 21/);
console.log('v2: admin-only aggregate statistics and private keyboards OK');
// Two users keep separate drafts and their messages are only delivered to participants.
const messagesBefore=out.length;
await msg(11,'➕ Создать');await msg(12,'➕ Создать');
await msg(11,'💡 Советы');await msg(12,'🎁 Рефералы');
await msg(11,'Подскажите как выбрать подарок');
assert.equal(drafts.get(12).state,'ref_link');
assert.equal(tasks.at(-1).owner_id,11);assert.equal(tasks.at(-1).category,'advice');
await msg(12,'REF_123');await msg(12,'Нужен обмен приглашениями для сервиса');
assert.equal(tasks.at(-1).owner_id,12);assert.equal(tasks.at(-1).category,'referral');assert.equal(tasks.at(-1).referral_link,'REF_123');
assert.ok(out.slice(messagesBefore).every(item => [11,12].includes(item.id)));
console.log('v2: parallel users keep drafts and responses isolated');
// Rat titles cover thresholds without gaps; the reserved owner rank is displayed as infinity.
const {ratRank,OWNER_RANK}=await import('./core.mjs');
for (const [score,title] of [[-11,'одиночка'],[-10,'одиночка'],[-9,'Осторожный'],[-1,'Осторожный'],[0,'Крысёнок'],[4,'Крысёнок'],[5,'Сырный'],[14,'Сырный'],[15,'помощник'],[29,'помощник'],[30,'Хранитель'],[59,'Хранитель'],[60,'Вожак'],[99,'Вожак'],[100,'Легендарный']]) assert.match(ratRank(score).title,new RegExp(title));
assert.equal(ratRank(OWNER_RANK).value,'∞');assert.match(ratRank(OWNER_RANK).title,/Главный Крыс/);
const ownerOut=[];await handleUpdate({message:{chat:{type:'private',id:5896173336},from:{id:5896173336},text:'🏅 Мой ранг'}},{...db,getRank:async ()=>OWNER_RANK},async(_id,text)=>ownerOut.push(text),5896173336);
assert.match(ownerOut[0],/∞/);assert.match(ownerOut[0],/Главный Крыс/);
console.log('v2: rat title thresholds and infinite owner rank OK');

// Private guided composition: only the participant can select and send to an active dialog.
const c2 = {id:88,task_id:1,owner_id:21,helper_id:22,status:'active'};
const pendingCompose=new Map(), chatOut=[];
const chatDb={...db,getConversation:async id=>+id===88?c2:null,clearDraft:async ()=>{},getDraft:async ()=>null,
 clearCompose:async id=>pendingCompose.delete(id),getCompose:async id=>pendingCompose.get(id),setCompose:async (id,cid)=>pendingCompose.set(id,{conversation_id:cid})};
const chatSend=async (id,text,keyboard)=>chatOut.push({id,text,keyboard});
const chatMsg=(id,text)=>handleUpdate({message:{chat:{id,type:'private'},from:{id},text}},chatDb,chatSend);
await chatMsg(23,'/write 88');assert.equal(pendingCompose.has(23),false);
await handleUpdate({callback_query:{data:'act:write:88',from:{id:21},message:{chat:{id:21,type:'private'}}}},chatDb,chatSend);
assert.equal(pendingCompose.get(21).conversation_id,88);
await chatMsg(21,'https://example.com/ref');assert.equal(chatOut.at(-2).id,22);assert.match(chatOut.at(-2).text,/не проверена/);assert.equal(pendingCompose.has(21),false);
await chatMsg(21,'/write 88');c2.status='stopped';await chatMsg(21,'Сообщение после закрытия');assert.match(chatOut.at(-1).text,/закрыт/);assert.equal(pendingCompose.has(21),false);
console.log('v2: guided private messages, links and closed-dialog checks OK');
// Both sides are notified, duplicate completion does not notify twice; nonparticipants cannot complete.
const finishC={id:95,task_id:1,owner_id:31,helper_id:32,status:'active',owner_done:false,helper_done:false};
const finishOut=[];const finishDb={...db,confirmDone:async (_id,u)=>{if(![31,32].includes(u))return null;const k=u===31?'owner_done':'helper_done',changed=!finishC[k];finishC[k]=true;return {...finishC,changed}}};
const finishMsg=(id)=>handleUpdate({message:{chat:{id,type:'private'},from:{id},text:'/done 95'}},finishDb,async (id,text,k)=>finishOut.push({id,text,k}));
await finishMsg(33);assert.match(finishOut.at(-1).text,/недоступен/);
await finishMsg(31);assert.equal(finishOut.at(-1).id,32);assert.match(finishOut.at(-1).text,/Собеседник подтвердил/);
const beforeRepeat=finishOut.length;await finishMsg(31);assert.equal(finishOut.length,beforeRepeat+1);
await finishMsg(32);assert.equal(finishOut.at(-1).id,31);assert.ok(finishOut.at(-1).k.inline_keyboard);
console.log('v2: completion notifications, duplicate and participant checks OK');

// Interactive safety controls require membership; stopping requires confirmation.
const safeConvo={id:812,task_id:1,owner_id:31,helper_id:32,status:'active'};
let stopped=0; const safeOut=[];
const safeDb={...db,getConversation:async ()=>safeConvo,stopConversation:async (_id,u)=>{if(![31,32].includes(u)||safeConvo.status!=='active')return null; stopped++; safeConvo.status='stopped'; return safeConvo}};
const tap=(id,act)=>handleUpdate({callback_query:{data:`act:${act}:812`,from:{id},message:{chat:{type:'private',id}}}},safeDb,async(id,text,keyboard)=>safeOut.push({id,text,keyboard}));
await tap(31,'reportinfo');assert.match(safeOut.at(-1).text,/\/reportchat 812 причина/);
await tap(33,'stopask');assert.match(safeOut.at(-1).text,/недоступен/);await tap(33,'stopnow');assert.equal(stopped,0);
await tap(31,'stopask');assert.equal(stopped,0);assert.ok(safeOut.at(-1).keyboard.inline_keyboard);
await tap(31,'back');assert.match(safeOut.at(-1).text,/выберите действие/);assert.equal(stopped,0);
await tap(31,'stopnow');assert.equal(stopped,1);await tap(31,'stopnow');assert.equal(stopped,1);
console.log('v2: interactive report guidance and safe stop confirmation OK');

// Separate inline category actions cannot accidentally switch a draft into the catalog.
const nav=[];const navSend=async(id,text,keyboard)=>nav.push({id,text,keyboard});
const navMsg=(id,text)=>handleUpdate({message:{chat:{type:'private',id},from:{id},text}},db,navSend);
const navTap=(id,data,chat=id)=>handleUpdate({callback_query:{data,from:{id},message:{chat:{type:'private',id:chat}}}},db,navSend);
await navMsg(61,'📝 Подать запрос');assert.equal(nav.at(-1).keyboard.inline_keyboard[0][0].callback_data,'category:create:referral');
await navTap(61,'category:create:referral');assert.equal(drafts.get(61).state,'ref_link');
await navTap(61,'category:create:referral');assert.match(nav.at(-1).text,/устарела/);assert.equal(drafts.get(61).state,'ref_link');
await navTap(61,'category:catalog:referral');assert.match(nav.at(-1).text,/незавершённый/);assert.equal(drafts.get(61).state,'ref_link');
await navMsg(61,'🔎 Найти запрос');assert.equal(nav.at(-1).keyboard.inline_keyboard[0][0].callback_data,'category:catalog:referral');
await navTap(61,'category:catalog:referral');assert.match(nav.at(-1).text,/обмен/);assert.equal(drafts.has(61),false);
const n=nav.length;await navTap(62,'category:create:referral',61);assert.equal(nav.length,n);
console.log('v2: distinct create and catalog controls, stale actions and private chats OK');
// Non-referral requests must not instruct participants to fill referral terms.
const normal=[];const normalDb={...db,getConversation:async ()=>({id:410,task_id:411,owner_id:41,helper_id:42,status:'pending'}),acceptConversation:async()=>({id:410,task_id:411,owner_id:41,helper_id:42,status:'active'}),getTask:async()=>({id:411,category:'advice'})};
await handleUpdate({message:{chat:{id:41,type:'private'},from:{id:41},text:'/accept 410'}},normalDb,async(id,text)=>normal.push({id,text}));
assert.equal(normal.length,2);assert.match(normal[0].text,/Обсудите задачу/);assert.doesNotMatch(normal[1].text,/оба участника нажимают/i);
console.log('non-referral dialogue: no irrelevant referral instructions OK');
// Personal request cards show the correct close action; foreign users cannot close them.
const cards=[];const cardSend=async(id,text,keyboard)=>cards.push({id,text,keyboard});
const cardTask={id:976,owner_id:501,category:'advice',description:'Нужен дружеский совет',status:'open'};tasks.push(cardTask);
await handleUpdate({message:{chat:{id:501,type:'private'},from:{id:501},text:'📋 Мои просьбы'}},db,cardSend);
assert.match(cards.at(-1).text,/🟢 Открыт/);assert.equal(cards.at(-1).keyboard.inline_keyboard[0][0].callback_data,'act:close:976');
const closeTap=id=>handleUpdate({callback_query:{from:{id},data:'act:close:976',message:{chat:{id,type:'private'}}}},db,cardSend);
await closeTap(502);assert.equal(cardTask.status,'open');await closeTap(501);assert.equal(cardTask.status,'closed');await closeTap(501);assert.match(cards.at(-1).text,/не найдена/);
await handleUpdate({message:{chat:{id:501,type:'private'},from:{id:501},text:'📋 Мои просьбы'}},db,cardSend);assert.match(cards.at(-1).text,/⚪ Закрыт/);
console.log('personal request cards: visible status, close action and ownership OK');
