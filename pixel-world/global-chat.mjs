// A single global chat. No privileged Supabase credentials belong in the browser.
export const GLOBAL_CHAT_URL='https://cuhfnzgytndyntpbnbda.supabase.co/functions/v1/pixel-world-chat';
const CLIENT_KEY='pixel-world-chat-guest-v1';
export function getGuestId(storage, random=globalThis.crypto) {
  try {const saved=storage?.getItem(CLIENT_KEY);if(/^[a-f0-9]{32}$/.test(saved||''))return saved;} catch (_) {}
  if(!random?.getRandomValues) throw Error('secure randomness unavailable');
  const bytes=random.getRandomValues(new Uint8Array(16));
  const id=Array.from(bytes,v=>v.toString(16).padStart(2,'0')).join('');
  try {storage?.setItem(CLIENT_KEY,id);}catch (_) {}
  return id;
}
export function createGlobalChat({url=GLOBAL_CHAT_URL,storage,fetcher=fetch,random=globalThis.crypto,active=()=>true,enabled=()=>true,onStatus=()=>{},onMessage=()=>{},schedule=setTimeout,cancel=clearTimeout,timeout=10000}={}) {
  const client=getGuestId(storage,random),seen=new Set();
  let closed=false,online=false,timer=null,polling=false;
  async function request(options={}) {
    const abort=new AbortController(), expiry=setTimeout(()=>abort.abort(),timeout);
    try {return await fetcher(url,{...options,cache:'no-store',signal:abort.signal});} finally {clearTimeout(expiry);}
  }
  function setOnline(value){if(online!==value){online=value;onStatus(value?'connected':'error');}}
  async function poll() {
    if(closed || polling)return;
    if(!enabled()){timer=schedule(poll,30000);return;}
    polling=true;
    try {
      const response=await request();if(!response.ok)throw Error('chat unavailable');
      const data=await response.json();if(closed)return;if(!Array.isArray(data?.messages) || data.messages.length>40)throw Error('invalid chat data');
      setOnline(true);
      for(const m of data.messages) {
        if(!m || typeof m.id!=='string' || !/^\d{1,20}$/.test(m.id) || seen.has(m.id) || typeof m.name!=='string' || !/^Player-[A-F0-9]{6}$/.test(m.name))continue;
        let safe=null;
        if(m.type==='text' && typeof m.text==='string' && [...m.text].length<=250 && m.text.trim())safe={type:'text',name:m.name,text:m.text,translation:'original'};
        else if(m.type==='phrase' && ['hello','follow','help','here','thanks','danger'].includes(m.phrase))safe={type:'phrase',name:m.name,phrase:m.phrase};
        else if(m.type==='builtPhrase' && Array.isArray(m.parts) && m.parts.length===3 && m.parts.every((v,i)=>Number.isInteger(v)&&v>=0&&v<[5,20,16][i]))safe={type:'builtPhrase',name:m.name,parts:m.parts};
        if(safe){seen.add(m.id);onMessage(safe);}
      }
      while(seen.size>200)seen.delete(seen.values().next().value);
    } catch (_) {if(!closed){online=false;onStatus('error');}}
    finally {polling=false;if(!closed)timer=schedule(poll,active()?8000:30000);}
  }
  async function send(message) {
    if(closed || !online)return {ok:false,error:'unavailable'};
    try {
      const response=await request({method:'POST',headers:{'content-type':'application/json'},body:JSON.stringify({...message,client})});
      if(!response.ok){const error=response.status===422?'blocked':response.status===429?'busy':'unavailable';onStatus(error);return {ok:false,error};}
      const result=await response.json();if(result?.ok!==true)throw Error('invalid response');
      onStatus('connected');
      if(timer!==null){cancel(timer);timer=null;} void poll();
      return {ok:true};
    }catch(_){setOnline(false);onStatus('error');return {ok:false,error:'unavailable'};}
  }
  return {start(){if(!closed){onStatus('connecting');void poll();}},send,refresh(){if(timer!==null){cancel(timer);timer=null;}void poll();},close(){closed=true;if(timer!==null)cancel(timer);}};
}
