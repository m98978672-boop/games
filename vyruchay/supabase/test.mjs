import { strict as assert } from 'node:assert';
import { handleUpdate } from './handler.mjs';
const tasks = [], drafts = new Set(), responses = new Set(), reports = [], sent = [];
const db = {
 deleteDraft: async id => drafts.delete(id), setDraft: async id => drafts.add(id), hasDraft: async id => drafts.has(id),
 createTask: async (owner_id, description) => { const task = {id: tasks.length+1, owner_id, description, status:'open'}; tasks.push(task); return task; },
 getTask: async (id, open) => tasks.find(t => t.id === +id && (!open || t.status === 'open')),
 closeTask: async (id, uid) => { const t = tasks.find(t => t.id === +id && t.owner_id === uid && t.status === 'open'); if (t) t.status='closed'; return !!t; },
 listOpen: async uid => tasks.filter(t => t.owner_id !== uid && t.status === 'open'), listMine: async uid => tasks.filter(t => t.owner_id === uid),
 report: async (...args) => reports.push(args), addResponse: async (id,uid) => { const k=id+':'+uid; if(responses.has(k)) return false; responses.add(k); return true; },
 deleteResponse: async (id,uid) => responses.delete(id+':'+uid)
};
const send = async (id,text) => sent.push({id,text});
const msg = (id,text,username='helper') => handleUpdate({message:{chat:{id,type:'private'},from:{id,username},text}},db,send);
await msg(1,'➕ Создать просьбу'); await msg(1,'Проверьте мой новый сайт');
assert.equal(tasks.length,1); await msg(2,'🔎 Найти просьбу'); assert.match(sent.at(-1).text,/Проверьте/);
await msg(2,'/respond 1'); assert.equal(sent.at(-2).id,1); await msg(2,'/respond 1'); assert.match(sent.at(-1).text,/уже откликнулись/);
await msg(2,'/close 1'); assert.equal(tasks[0].status,'open'); await msg(2,'/report 1 спам'); assert.equal(reports.length,1);
await msg(1,'/close 1'); assert.equal(tasks[0].status,'closed');
await msg(3,'➕ Создать просьбу'); await msg(3,'/cancel'); assert.equal(drafts.has(3),false);
await msg(1,'➕ Создать просьбу'); await msg(1,'Проверьте другую задачу');
await handleUpdate({message:{chat:{id:3,type:'private'},from:{id:3,username:'helper'},text:'/respond 2'}},db,async (id,text)=>{if(id===1) throw Error('blocked'); sent.push({id,text});});
assert.equal(responses.has('2:3'),false);
await handleUpdate({message:{chat:{id:99,type:'group'},from:{id:99},text:'➕ Создать просьбу'}},db,send); assert.equal(drafts.has(99),false);
console.log('Webhook logic: OK');
