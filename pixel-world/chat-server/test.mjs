import assert from 'node:assert/strict';
import { WebSocket } from 'ws';
import { createChatServer } from './server.mjs';
const {server,wss}=createChatServer();
await new Promise(r=>server.listen(0,'127.0.0.1',r));
const port=server.address().port,base=`http://127.0.0.1:${port}`,url=`ws://127.0.0.1:${port}/chat`;
function socket(origin=base) {return new WebSocket(url,{headers:{Origin:origin}});}
function event(target,name) {return new Promise((resolve,reject)=>{target.once(name,(...x)=>resolve(x));if(name!=='error')target.once('error',reject);});}
async function join(room,name) {const s=socket();await event(s,'open');s.send(JSON.stringify({type:'join',room,name}));const [raw]=await event(s,'message');assert.equal(JSON.parse(raw).type,'ready');return s;}
try {
 assert.equal((await fetch(base+'/health')).status,200);
 assert.equal((await fetch(base+'/pixel-world/')).status,200);
 assert.equal((await fetch(base+'/ratcore/ratcore.bundle.js')).status,200);
 assert.equal((await fetch(base+'/pixel-world/chat-server/server.mjs')).status,404);
 const bad=socket('https://untrusted.example'); await event(bad,'error');
 const a=await join('room_one','Alice'),b=await join('room_one','Bob'),c=await join('room_two','Other');
 let leaked=false;c.on('message',()=>{leaked=true;});
 const gotA=event(a,'message'), gotB=event(b,'message');
 a.send(JSON.stringify({type:'text',name:'Spoofed',text:'<img src=x> Привет'}));
 const [rawA]=await gotA,[rawB]=await gotB;const m=JSON.parse(rawB);
 assert.equal(JSON.parse(rawA).text,m.text);assert.equal(m.name,'Alice');assert.equal(m.text,'<img src=x> Привет');
 await new Promise(r=>setTimeout(r,100));assert.equal(leaked,false,'rooms must be isolated');
 const msg=event(b,'message');a.send(JSON.stringify({type:'phrase',phrase:'hello'}));assert.equal(JSON.parse((await msg)[0]).phrase,'hello');
 const closed=event(a,'close');for(let i=0;i<6;i++)a.send(JSON.stringify({type:'text',text:'spam'}));assert.equal((await closed)[0],1008);
 b.close();c.close();console.log('Chat server: origin, rooms, spoofing, text and rate limits OK');
} finally {for(const client of wss.clients) client.terminate();await new Promise(r=>server.close(r));}
