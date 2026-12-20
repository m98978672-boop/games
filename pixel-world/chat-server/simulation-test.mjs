// Simulate separate players and a translation provider without external services.
import assert from 'node:assert/strict';
import { WebSocket } from 'ws';
import { createChatServer } from './server.mjs';
import { moderateText } from './moderation.mjs';
import { createLibreTranslator, translationTarget } from './translation.mjs';

for(const text of ['Привет, друзья!','Hello, friends!','класс','Scunthorpe','grass','こんにちは']) assert.equal(moderateText(text).allowed,true,`benign: ${text}`);
for(const text of ['fuck','f.u.c.k','f\u200bu\u200bc\u200bk','fucк','блЯдь','п и з д а']) assert.equal(moderateText(text).allowed,false,`restricted: ${text}`);
assert.equal(translationTarget('en-US'),'en');assert.equal(translationTarget('zh-CN'),'zh');assert.equal(translationTarget('unknown'),null);
let sent;
const adapter=createLibreTranslator({url:'http://127.0.0.1:4546/translate',fetchImpl:async (url,request)=>{sent={url,body:JSON.parse(request.body)};return new Response(JSON.stringify({translatedText:'Hello!'}),{status:200});}});
assert.equal(await adapter('Привет!','en-US'),'Hello!');assert.deepEqual(sent.body,{q:'Привет!',source:'auto',target:'en',format:'text'});
assert.throws(()=>createLibreTranslator({url:'http://example.com/translate'}));
await assert.rejects(()=>createLibreTranslator({url:'http://localhost/translate',fetchImpl:async()=>new Response('x'.repeat(20000),{status:200})})('hello','es'));

const calls=[];
const dictionary={'Привет!':{'en-US':'Hello!','es':'¡Hola!'},'Сломанный сервис':{},'Опасный перевод':{'en-US':'f.u.c.k'}};
const fakeTranslator=async (text,locale)=>{calls.push([text,locale]);if(!dictionary[text]?.[locale])throw Error('simulated provider failure');return dictionary[text][locale];};
const {server,wss}=createChatServer({translate:fakeTranslator});
await new Promise(r=>server.listen(0,'127.0.0.1',r));
const port=server.address().port,origin=`http://127.0.0.1:${port}`,url=`ws://127.0.0.1:${port}/chat`;
function event(target,name) {return new Promise((resolve,reject)=>{target.once(name,(...args)=>resolve(args));if(name!=='error')target.once('error',reject);});}
async function join(name,locale){const socket=new WebSocket(url,{headers:{Origin:origin}});await event(socket,'open');socket.send(JSON.stringify({type:'join',room:'test_room',name,locale}));const [raw]=await event(socket,'message');const ready=JSON.parse(raw);assert.equal(ready.type,'ready');assert.equal(ready.translation,true);return socket;}
async function next(socket){return JSON.parse((await event(socket,'message'))[0].toString());}
try {
 const ru=await join('Alice','ru'),en=await join('Bob','en-US'),es=await join('Carlos','es');
 let a=next(ru),b=next(en),c=next(es);ru.send(JSON.stringify({type:'text',text:'Привет!'}));
 assert.deepEqual([await a,await b,await c].map(x=>[x.text,x.translation]),[['Привет!','original'],['Hello!','translated'],['¡Hola!','translated']]);
 const count=calls.length;const rejected=next(ru);ru.send(JSON.stringify({type:'text',text:'f.u.c.k'}));assert.deepEqual(await rejected,{type:'notice',code:'blocked'});await new Promise(r=>setTimeout(r,80));assert.equal(calls.length,count,'blocked content is never sent to translator');
 a=next(ru);b=next(en);c=next(es);ru.send(JSON.stringify({type:'text',text:'Сломанный сервис'}));
 assert.equal((await a).translation,'original');assert.deepEqual([(await b).translation,(await c).translation],['unavailable','unavailable']);
 a=next(ru);b=next(en);c=next(es);ru.send(JSON.stringify({type:'text',text:'Опасный перевод'}));
 assert.equal((await a).text,'Опасный перевод');assert.equal((await b).code,'translationFiltered');assert.equal((await c).translation,'unavailable');
 en.send(JSON.stringify({type:'locale',locale:'es'}));await new Promise(r=>setTimeout(r,30));
 a=next(ru);b=next(en);c=next(es);ru.send(JSON.stringify({type:'text',text:'Привет!'}));assert.equal((await b).text,'¡Hola!');await a;await c;
 const badName=new WebSocket(url,{headers:{Origin:origin}});await event(badName,'open');const bad=next(badName);badName.send(JSON.stringify({type:'join',room:'test_room',name:'f.u.c.k',locale:'ru'}));assert.equal((await bad).code,'nameBlocked');
 for(const s of [ru,en,es])s.close();
 console.log('Simulation: locale per recipient, moderation, failed translation, safe output and locale change OK');
} finally {for(const socket of wss.clients)socket.terminate();await new Promise(r=>server.close(r));}
