import assert from 'node:assert/strict';
import {WebSocket} from 'ws';
import {createChatServer} from './server.mjs';
import {createModerationService} from './moderation-service.mjs';
let request;
const service=createModerationService({url:'http://127.0.0.1:99/check',apiKey:'secret',fetchImpl:async (url,options)=>{request={url,...options};return new Response('{"allowed":true}');}});
assert.equal(await service('hello','message'),true);assert.equal(request.headers.authorization,'Bearer secret');assert.deepEqual(JSON.parse(request.body),{text:'hello',kind:'message'});
assert.throws(()=>createModerationService({url:'http://example.org/check'}));
await assert.rejects(()=>createModerationService({url:'http://localhost/check',fetchImpl:async()=>new Response('{}')})('hello','message'));
let mode='allow';
const moderate=async (text,kind)=>{if(mode==='failure')throw Error('down');if(kind==='message' && text==='contextual block')return false;if(kind==='translation' && mode==='translatedBlock')return false;return true;};
const {server,wss}=createChatServer({moderate,translate:async()=> 'translated text'});await new Promise(r=>server.listen(0,'127.0.0.1',r));const origin=`http://127.0.0.1:${server.address().port}`;
const once=(socket,type)=>new Promise((resolve,reject)=>{socket.once(type,resolve);socket.once('error',reject);});
const next=async socket=>JSON.parse((await once(socket,'message')).toString());
async function join(name){let s=new WebSocket(origin.replace('http','ws')+'/chat',{headers:{Origin:origin}});await once(s,'open');let ready=next(s);s.send(JSON.stringify({type:'join',room:'room1',name,locale:'en-US'}));assert.equal((await ready).moderation,'enhanced');return s;}
try {let a=await join('Alice'),b=await join('Bob');let result=next(a);a.send(JSON.stringify({type:'text',text:'contextual block'}));assert.equal((await result).code,'blocked');
mode='failure';result=next(a);a.send(JSON.stringify({type:'text',text:'hello'}));assert.equal((await result).code,'moderationUnavailable');
mode='translatedBlock';let aa=next(a),bb=next(b);a.send(JSON.stringify({type:'text',text:'hello'}));assert.equal((await aa).text,'hello');assert.equal((await bb).code,'translationFiltered');
console.log('Moderation adapter: decisions, failures and filtered translation OK');
} finally {for(const s of wss.clients)s.terminate();await new Promise(r=>server.close(r));}
