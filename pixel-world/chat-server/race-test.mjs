import assert from 'node:assert/strict';
import {createChatServer} from './server.mjs';
import {SimulatedPlayer} from '../roblox-emulation/remote-event.mjs';
let release,started;
const begin=()=>new Promise(r=>{started=r;});
let entered=begin();
const moderate=async(text,kind)=>{if(kind==='message' && text==='delayed') {started();await new Promise(r=>release=r);} return true;};
const translate=async(text,locale)=>locale==='en-US'?'English translation':'Traducción';
const {server,wss}=createChatServer({moderate,translate});await new Promise(r=>server.listen(0,'127.0.0.1',r));
const origin=`http://127.0.0.1:${server.address().port}`,url=origin.replace('http:','ws:')+'/chat',players=[];
async function join(name,locale){const p=new SimulatedPlayer({origin,url,room:'race_room',name,locale});players.push(p);await p.connected;return p;}
try {
 const sender=await join('Alice','ru'),receiver=await join('Bob','en-US');
 sender.fireServer({type:'text',text:'delayed'});await entered;
 const late=await join('Late','es');receiver.setLocale('es');receiver.fireServer({type:'phrase',phrase:'hello'});await receiver.receive(m=>m.type==='phrase');
 release();const message=await receiver.receive(m=>m.type==='text');assert.equal(message.text,'delayed');assert.equal(message.translation,'unavailable');
 await sender.receive(m=>m.type==='text');await new Promise(r=>setTimeout(r,80));assert.equal(late.messages.filter(m=>m.type==='text').length,0,'late joiner must not see earlier messages');
 entered=begin();sender.fireServer({type:'text',text:'delayed'});await entered;sender.close();await new Promise(r=>setTimeout(r,30));release();await new Promise(r=>setTimeout(r,80));assert.equal(receiver.messages.filter(m=>m.type==='text').length,0,'disconnected sender must not deliver pending messages');
 const spammer=await join('Spammer','ru');const closed=new Promise(r=>spammer.socket.once('close',r));for(let i=0;i<6;i++)spammer.setLocale('es');assert.equal(await closed,1008);
 console.log('Chat race checks: locale changes, late joins, disconnection and locale rate limit OK');
} finally {for(const p of players)p.close();for(const c of wss.clients)c.terminate();await new Promise(r=>server.close(r));}
