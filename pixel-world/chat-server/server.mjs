import http from 'node:http';
import { readFile, realpath } from 'node:fs/promises';
import path from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';
import { WebSocketServer, WebSocket } from 'ws';
import { moderateText } from './moderation.mjs';
import { createLibreTranslator, isChatLocale } from './translation.mjs';
import { createModerationService } from './moderation-service.mjs';
import { validBuiltPhrase } from '../phrase-builder.mjs';

const root=path.resolve(path.dirname(fileURLToPath(import.meta.url)),'../..');
const mime={'.html':'text/html; charset=utf-8','.js':'text/javascript; charset=utf-8','.mjs':'text/javascript; charset=utf-8','.css':'text/css; charset=utf-8','.png':'image/png','.jpg':'image/jpeg','.svg':'image/svg+xml','.json':'application/json','.ogg':'audio/ogg'};
const clean=(v,max)=>typeof v==='string' ? [...v.replace(/[\u0000-\u001f\u007f-\u009f\u202a-\u202e\u2066-\u2069]/g,'').trim()].slice(0,max).join('') : '';
const PHRASES=new Set(['hello','follow','help','here','thanks','danger']);

// An ephemeral room relay, not a production chat or moderation service.
// Rooms are not secret or authenticated; deploy only where this is appropriate.
export function createChatServer({origins=[],translate=null,moderate=null}={}) {
  const allowed=new Set(origins), rooms=new Map();
  const server=http.createServer(async(req,res)=>{
    if(req.method!=='GET' && req.method!=='HEAD') {res.writeHead(405).end();return;}
    let pathname;
    try {pathname=decodeURIComponent(new URL(req.url,'http://local').pathname);} catch {res.writeHead(400).end();return;}
    if(pathname==='/') {res.writeHead(302,{Location:'/pixel-world/'}).end();return;}
    if(pathname==='/health') {res.writeHead(200,{'content-type':'application/json','cache-control':'no-store'}).end('{"ok":true}');return;}
    if(pathname==='/pixel-world') {res.writeHead(302,{Location:'/pixel-world/'}).end();return;}
    if(pathname==='/pixel-world/') pathname='/pixel-world/index.html';
    if(pathname.includes('\0') || pathname.includes('\\') || pathname.split('/').some(x=>x==='..' || x.startsWith('.')) || (!pathname.startsWith('/pixel-world/') && !pathname.startsWith('/shared/') && pathname!=='/ratcore/ratcore.bundle.js') || pathname.startsWith('/pixel-world/chat-server/')) {res.writeHead(404).end();return;}
    const ext=path.extname(pathname),contentType=mime[ext];if(!contentType) {res.writeHead(404).end();return;}
    try {
      const requested=path.join(root,pathname), target=await realpath(requested);
      const permitted=pathname.startsWith('/shared/')?path.join(root,'shared'):pathname.startsWith('/ratcore/')?path.join(root,'ratcore'):path.join(root,'pixel-world');
      if(!target.startsWith(permitted+path.sep)) {res.writeHead(404).end();return;}
      const bytes=await readFile(target);
      res.writeHead(200,{'content-type':contentType,'x-content-type-options':'nosniff','cache-control':'no-cache'});res.end(req.method==='HEAD'?undefined:bytes);
    } catch {res.writeHead(404).end();}
  });
  const wss=new WebSocketServer({noServer:true,maxPayload:2048,perMessageDeflate:false});
  server.on('upgrade',(req,socket,head)=>{
    let url,origin;try{url=new URL(req.url,'http://local');origin=new URL(req.headers.origin);}catch{socket.destroy();return;}
    if(url.pathname!=='/chat' || (origin.protocol!=='http:' && origin.protocol!=='https:') || (origin.host!==req.headers.host && !allowed.has(origin.origin)) || wss.clients.size>=200) {socket.destroy();return;}
    wss.handleUpgrade(req,socket,head,ws=>wss.emit('connection',ws,req));
  });
  wss.on('connection',ws=>{
    let room=null,name='',locale='ru',sent=[],alive=true,pending=0,joining=false,queue=Promise.resolve();
    const notice=code=>{if(ws.readyState===WebSocket.OPEN)ws.send(JSON.stringify({type:'notice',code}));};
    const joinTimeout=setTimeout(()=>{if(!room) ws.close(1008,'join timeout');},10000);joinTimeout.unref();
    ws.on('pong',()=>{alive=true;});
    const heartbeat=setInterval(()=>{if(!alive){ws.terminate();return;}alive=false;ws.ping();},30000);heartbeat.unref();
    ws.on('error',()=>{});
    ws.on('message',(buffer,isBinary)=>{
      if(isBinary) {ws.close(1003);return;}
      let msg;try{msg=JSON.parse(buffer.toString());}catch{ws.close(1007);return;}
      if(!msg || typeof msg!=='object' || Array.isArray(msg)){ws.close(1008);return;}
      if(!room) {
        if(joining) {ws.close(1008,'join pending');return;}
        if(msg.type!=='join' || typeof msg.room!=='string' || !/^[A-Za-z0-9_-]{4,32}$/.test(msg.room) || !(name=clean(msg.name,20))) {ws.close(1008,'invalid join');return;}
        if(!moderateText(name).allowed) {notice('nameBlocked');ws.close(1008,'name rejected');return;}
        if(msg.locale!==undefined && !isChatLocale(msg.locale)) {ws.close(1008,'invalid locale');return;}
        joining=true;const wantedRoom=msg.room;locale=msg.locale||'ru'; ws.chatLocale=locale;
        Promise.resolve().then(()=>moderate ? moderate(name,'name') : true).then(allowed=>{
          if(ws.readyState!==WebSocket.OPEN)return;
          if(allowed!==true) {notice('nameBlocked');ws.close(1008,'name rejected');return;}
          room=wantedRoom;const peers=rooms.get(room)||new Set();if(peers.size>=20){room=null;ws.close(1008,'room full');return;}
          peers.add(ws);rooms.set(room,peers);clearTimeout(joinTimeout);ws.send(JSON.stringify({type:'ready',translation:!!translate,moderation:moderate?'enhanced':'basic'}));
        }).catch(()=>{if(ws.readyState===WebSocket.OPEN){notice('moderationUnavailable');ws.close(1013,'moderation unavailable');}});
        return;
      }
      const now=Date.now();sent=sent.filter(t=>now-t<5000);if(sent.length>=5){ws.close(1008,'rate limited');return;}sent.push(now);
      if(msg.type==='locale') {if(isChatLocale(msg.locale)) {locale=msg.locale;ws.chatLocale=locale;} return;}
      if(msg.type==='builtPhrase' && validBuiltPhrase(msg.parts)) {
        const serialized=JSON.stringify({type:'builtPhrase',name,parts:msg.parts});
        for(const peer of rooms.get(room)||[]) if(peer.readyState===WebSocket.OPEN && peer.bufferedAmount<32768) peer.send(serialized);
        return;
      }
      if(msg.type==='phrase' && PHRASES.has(msg.phrase)) {
        const serialized=JSON.stringify({type:'phrase',name,phrase:msg.phrase});
        for(const peer of rooms.get(room)||[]) if(peer.readyState===WebSocket.OPEN && peer.bufferedAmount<32768) peer.send(serialized);
        return;
      }
      if(msg.type!=='text') return;
      const text=clean(msg.text,250);if(!text)return;
      if(!moderateText(text).allowed) {notice('blocked');return;}
      if(pending>=3){notice('busy');return;}
      pending++;
      // Freeze membership and language at send time; late joiners must not receive old messages.
      const recipients=[...(rooms.get(room)||[])].map(peer=>({peer,locale:peer.chatLocale}));
      // Preserve order per sender and bound waiting work. Other rooms keep running.
      queue=queue.then(async()=>{
        if(ws.readyState!==WebSocket.OPEN)return;
        if(moderate) {try {if(await moderate(text,'message')!==true) {notice('blocked');return;}} catch (_) {notice('moderationUnavailable');return;}}
        if(ws.readyState!==WebSocket.OPEN)return;
        const members=recipients.filter(({peer})=>peer.readyState===WebSocket.OPEN && peer.bufferedAmount<32768 && rooms.get(room)?.has(peer));
        const perLocale=new Map();
        if(translate) for(const {peer,locale:target} of members) if(peer!==ws && !perLocale.has(target)) {
          perLocale.set(target,Promise.resolve().then(()=>translate(text,target)).then(async result=>{
            const cleaned=clean(result,250);
            if(!cleaned) return {status:'unavailable'};
            if(!moderateText(cleaned).allowed) return {status:'filtered'};
            if(moderate) {try {if(await moderate(cleaned,'translation')!==true)return {status:'filtered'};} catch (_) {return {status:'moderationUnavailable'};}}
            return {status:cleaned===text?'original':'translated',text:cleaned};
          }).catch(()=>({status:'unavailable'})));
        }
        const results=new Map(await Promise.all([...perLocale].map(async([key,promise])=>[key,await promise])));
        if(ws.readyState!==WebSocket.OPEN)return;
        for(const {peer,locale:target} of members) {
          if(peer.readyState!==WebSocket.OPEN || peer.bufferedAmount>=32768 || !rooms.get(room)?.has(peer)) continue;
          const result=peer===ws?{status:'original',text}:(peer.chatLocale===target?results.get(target):null)||{status:'unavailable'};
          if(result.status==='filtered' || result.status==='moderationUnavailable') {peer.send(JSON.stringify({type:'notice',code:result.status==='filtered'?'translationFiltered':'moderationUnavailable'}));continue;}
          peer.send(JSON.stringify({type:'text',name,text:result.text||text,translation:result.status,locale:result.status==='translated'?target:peer.chatLocale}));
        }
      }).catch(()=>notice('busy')).finally(()=>{pending--;});
    });
    ws.on('close',()=>{clearTimeout(joinTimeout);clearInterval(heartbeat);if(room){const peers=rooms.get(room);peers?.delete(ws);if(peers && !peers.size)rooms.delete(room);}});
  });
  return {server,wss};
}

if(process.argv[1] && import.meta.url===pathToFileURL(path.resolve(process.argv[1])).href) {
  const port=Number(process.env.PORT)||4173,host=process.env.HOST||'0.0.0.0';
  const origins=(process.env.CHAT_ALLOWED_ORIGINS||'').split(',').map(s=>s.trim()).filter(Boolean);
  let translate=null;
  try { translate=createLibreTranslator({url:process.env.TRANSLATE_URL,apiKey:process.env.TRANSLATE_API_KEY||''}); }
  catch (_) { console.error('Invalid translation configuration; refusing to start'); process.exit(1); }
  let moderate=null;
  try {moderate=createModerationService({url:process.env.CHAT_MODERATION_URL,apiKey:process.env.CHAT_MODERATION_API_KEY||''});}
  catch (_) {console.error('Invalid moderation configuration; refusing to start'); process.exit(1);}
  if(process.env.CHAT_REQUIRE_SERVICES==='1' && (!translate || !moderate)) {console.error('Translation and moderation services are required but not configured');process.exit(1);}
  const {server}=createChatServer({origins,translate,moderate});
  server.listen(port,host,()=>{
    console.log(`Pixel World preview and chat listening on ${host}:${port}`);
    console.log(`Translation: ${translate?'configured':'disabled'}; moderation: ${moderate?'external + basic':'basic only'}`);
  });
}
