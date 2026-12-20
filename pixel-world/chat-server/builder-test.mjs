import assert from 'node:assert/strict';
import {createChatServer} from './server.mjs';
import {SimulatedPlayer} from '../roblox-emulation/remote-event.mjs';
import {phraseBuilderCoverage,PHRASE_COMBINATIONS,formatBuiltPhrase,validBuiltPhrase} from '../phrase-builder.mjs';
const languages=['ru','en-US','es','pt-BR','fr','de','hi','ar','zh-CN','ja'];
assert.equal(PHRASE_COMBINATIONS,1600);
for(const lang of languages) {assert(phraseBuilderCoverage(lang),lang);const unique=new Set();for(let a=0;a<5;a++)for(let b=0;b<20;b++)for(let c=0;c<16;c++)unique.add(formatBuiltPhrase(lang,[a,b,c]));assert.equal(unique.size,1600,lang);}
for(const invalid of [null,[],[0,0],[0,20,0],[-1,0,0],[0,0,16],[0,0,0,1],[0,'0',0],[0,0,NaN]])assert.equal(validBuiltPhrase(invalid),false);
const {server,wss}=createChatServer();await new Promise(r=>server.listen(0,'127.0.0.1',r));const origin=`http://127.0.0.1:${server.address().port}`,url=origin.replace('http:','ws:')+'/chat';const players=[];
async function join(name,locale,room='test_room'){const p=new SimulatedPlayer({url,origin,name,locale,room});players.push(p);await p.connected;return p;}
try {const a=await join('Alice','ru'),b=await join('Bob','en-US'),c=await join('Other','es','other_room');a.fireServer({type:'builtPhrase',name:'Spoofed',parts:[0,0,1]});const m=await b.receive(x=>x.type==='builtPhrase');assert.equal(m.name,'Alice');assert.equal(formatBuiltPhrase('ru',m.parts),'Мне нужно: вода — здесь.');assert.equal(formatBuiltPhrase('en-US',m.parts),'I need: water — here.');await a.receive(x=>x.type==='builtPhrase');a.fireServer({type:'builtPhrase',parts:[0,20,0]});await new Promise(r=>setTimeout(r,100));assert.equal(b.messages.length,0);assert.equal(c.messages.length,0);console.log('Phrase builder: 1600 unique choices in 10 languages, validation, routing and isolation OK');}
finally {for(const p of players)p.close();for(const s of wss.clients)s.terminate();await new Promise(r=>server.close(r));}
