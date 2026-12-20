// Local deterministic emulation; no Roblox services are contacted.
import assert from 'node:assert/strict';
import http from 'node:http';
import {createChatServer} from '../chat-server/server.mjs';
import {createLibreTranslator} from '../chat-server/translation.mjs';
import {createModerationService} from '../chat-server/moderation-service.mjs';
import {SimulatedPlayer} from './remote-event.mjs';

const calls=[];
const provider=http.createServer(async(req,res)=>{
  let body='';for await(const chunk of req)body+=chunk;
  const data=JSON.parse(body);calls.push({path:req.url,...data});
  if(req.url==='/moderate') {
    if(data.text==='service down') {res.writeHead(503).end();return;}
    res.writeHead(200,{'content-type':'application/json'}).end(JSON.stringify({allowed:data.text!=='context rejected' && data.text!=='unsafe translation'}));return;
  }
  if(data.q==='translator down') {res.writeHead(503).end();return;}
  if(data.q==='translator slow') {setTimeout(()=>res.writeHead(200,{'content-type':'application/json'}).end('{"translatedText":"late"}'),600);return;}
  const dict={'Привет!':{en:'Hello!',es:'¡Hola!'},'dangerous result':{en:'unsafe translation',es:'traducción segura'}};
  const translatedText=dict[data.q]?.[data.target]||data.q;
  res.writeHead(200,{'content-type':'application/json'}).end(JSON.stringify({translatedText}));
});
await new Promise(r=>provider.listen(0,'127.0.0.1',r));
const base=`http://127.0.0.1:${provider.address().port}`;
const translate=createLibreTranslator({url:base+'/translate',timeoutMs:100});
const moderate=createModerationService({url:base+'/moderate',timeoutMs:300});
const {server,wss}=createChatServer({translate,moderate});await new Promise(r=>server.listen(0,'127.0.0.1',r));
const origin=`http://127.0.0.1:${server.address().port}`, url=origin.replace('http:','ws:')+'/chat';
const players=[];
async function player(name,locale,room='roblox_test') {const p=new SimulatedPlayer({url,origin,room,name,locale});players.push(p);const ready=await p.connected;assert.equal(ready.translation,true);assert.equal(ready.moderation,'enhanced');return p;}
const text=p=>p.receive(m=>m.type==='text');const notice=(p,code)=>p.receive(m=>m.type==='notice'&&m.code===code);
try {
  const alice=await player('Alice','ru'),bob=await player('Bob','en-US'),carlos=await player('Carlos','es'),other=await player('Other','en-US','other_room');
  // Client-supplied name is untrusted: the server binds sender identity on join.
  alice.fireServer({type:'text',name:'Fake',text:'Привет!'});
  const [original,english,spanish]=await Promise.all([text(alice),text(bob),text(carlos)]);
  assert.deepEqual([original.text,english.text,spanish.text],['Привет!','Hello!','¡Hola!']);
  assert.deepEqual([original.translation,english.translation,spanish.translation],['original','translated','translated']);
  assert.equal(english.name,'Alice');await new Promise(r=>setTimeout(r,80));assert.equal(other.messages.length,0,'rooms must be isolated');
  // Wait for a round trip after locale update before sending the next message.
  bob.setLocale('es');bob.fireServer({type:'phrase',phrase:'hello'});await bob.receive(m=>m.type==='phrase');
  alice.fireServer({type:'text',text:'Привет!'});
  assert.equal((await text(bob)).text,'¡Hola!');await text(alice);await text(carlos);
  alice.fireServer({type:'text',text:'f.u.c.k'});await notice(alice,'blocked');
  assert(!calls.some(c=>c.q==='f.u.c.k'),'blocked input must not reach translator');
  alice.fireServer({type:'text',text:'context rejected'});await notice(alice,'blocked');
  alice.fireServer({type:'text',text:'service down'});await notice(alice,'moderationUnavailable');
  // Rate limiter is deliberately stricter than the emulator's instant sends.
  await new Promise(r=>setTimeout(r,5100));bob.setLocale('en-US');bob.fireServer({type:'phrase',phrase:'hello'});await bob.receive(m=>m.type==='phrase');
  alice.fireServer({type:'text',text:'dangerous result'});
  const [a,filtered,c]=await Promise.all([text(alice),notice(bob,'translationFiltered'),text(carlos)]);
  assert.equal(a.text,'dangerous result');assert.equal(filtered.code,'translationFiltered');assert.equal(c.text,'traducción segura');
  for(const failure of ['translator down','translator slow']) {
    alice.fireServer({type:'text',text:failure});
    const [a,b,c]=await Promise.all([text(alice),text(bob),text(carlos)]);
    assert.equal(a.text,failure);assert.equal(b.text,failure);assert.equal(b.translation,'unavailable');assert.equal(c.translation,'unavailable');
  }
  console.log('Roblox-style event simulation (not Roblox): 4 players, per-recipient translation, locale change, sender binding, isolated rooms, filter, moderation failure, unsafe translation, translator failure and timeout: OK');
} finally {for(const p of players)p.close();for(const client of wss.clients)client.terminate();await new Promise(r=>server.close(r));await new Promise(r=>provider.close(r));}
