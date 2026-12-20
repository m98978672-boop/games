// Public, minimal global-chat gateway; never expose or return the service key.
// This is a baseline word filter, not a complete moderation service.
const allowedOrigins=new Set(['https://m98978672-boop.github.io']);
const phrases=new Set(['hello','follow','help','here','thanks','danger']);
const translit={а:'a',б:'b',в:'v',г:'g',д:'d',е:'e',ё:'e',ж:'zh',з:'z',и:'i',й:'y',к:'k',л:'l',м:'m',н:'n',о:'o',п:'p',р:'r',с:'s',т:'t',у:'u',ф:'f',х:'h',ц:'ts',ч:'ch',ш:'sh',щ:'sch',ы:'y',э:'e',ю:'yu',я:'ya',ь:'',ъ:'',і:'i',ї:'i',є:'e',ѕ:'s',ӏ:'l',α:'a',ο:'o'};
const leet={'0':'o','1':'i','3':'e','4':'a','5':'s','7':'t','@':'a','$':'s'};
const forms=['fuck','shit','bitch','cunt','pizd','huy','blyad','yob','yeb','ebal','ebat','eban','eblo','eblan','ebash'].map(root=>new RegExp('(?<![a-z])'+[...root].join('[^a-z]{0,3}')+'[a-z]*(?![a-z])','u'));
function allowedText(text) {
  let norm=''; for(const c of text.normalize('NFKC').toLowerCase().replace(/[\u200b-\u200f\u202a-\u202e\u2060-\u206f\ufeff]/gu,'')) norm+=translit[c]??leet[c]??c;
  norm=norm.normalize('NFKD').replace(/\p{M}/gu,'');
  return !forms.some(r=>r.test(norm));
}
function cleanMessage(value) {
  if(!value || typeof value!=='object' || Array.isArray(value)) return null;
  if(value.type==='text' && typeof value.text==='string') {
    const text=value.text.trim();
    if(!text || [...text].length>250 || /[\u0000-\u001f\u007f-\u009f\u202a-\u202e\u2066-\u2069]/u.test(text))return null;
    if(!allowedText(text))return {blocked:true};
    return {kind:'text',payload:{text}};
  }
  if(value.type==='phrase' && phrases.has(value.phrase))return {kind:'phrase',payload:{phrase:value.phrase}};
  if(value.type==='builtPhrase' && Array.isArray(value.parts) && value.parts.length===3 && value.parts.every((v,i)=>Number.isInteger(v)&&v>=0&&v<[5,20,16][i]))return {kind:'builtPhrase',payload:{parts:value.parts}};
  return null;
}
export function createHandler({url,key,fetcher=fetch,now=()=>Date.now()}) {
  return async req=>{
    const origin=req.headers.get('origin')||'';
    const cors=allowedOrigins.has(origin)?{'access-control-allow-origin':origin,'vary':'Origin'}:{};
    const reply=(status,data)=>new Response(JSON.stringify(data),{status,headers:{...cors,'content-type':'application/json; charset=utf-8','cache-control':'no-store','x-content-type-options':'nosniff'}});
    if(req.method==='OPTIONS') return new Response(null,{status:204,headers:{...cors,'access-control-allow-methods':'GET, POST, OPTIONS','access-control-allow-headers':'content-type','access-control-max-age':'600'}});
    if(origin && !allowedOrigins.has(origin)) return reply(403,{error:'origin'});
    if(!url || !key) return reply(503,{error:'unavailable'});
    const headers={apikey:key,authorization:`Bearer ${key}`,'content-type':'application/json'};
    try {
      if(req.method==='GET') {
        const cutoff=new Date(now()-24*60*60*1000).toISOString();
        const query=new URLSearchParams({select:'id,created_at,guest,kind,payload',created_at:'gte.'+cutoff,order:'id.desc',limit:'40'});
        const r=await fetcher(`${url}/rest/v1/pixel_world_chat_messages?${query}`,{headers});
        if(!r.ok)return reply(503,{error:'unavailable'});
        const rows=await r.json();if(!Array.isArray(rows))return reply(503,{error:'unavailable'});
        return reply(200,{messages:rows.reverse().map(x=>({id:String(x.id),name:x.guest,type:x.kind,...x.payload}))});
      }
      if(req.method!=='POST')return reply(405,{error:'method'});
      if(Number(req.headers.get('content-length')||0)>2048)return reply(413,{error:'size'});
      const reader=req.body?.getReader();if(!reader)return reply(400,{error:'invalid'});
      let size=0, chunks=[];for(;;){const {done,value}=await reader.read();if(done)break;size+=value.length;if(size>2048){await reader.cancel();return reply(413,{error:'size'});}chunks.push(value);}
      const bytes=new Uint8Array(size);let offset=0;for(const c of chunks){bytes.set(c,offset);offset+=c.length;}
      let data;try{data=JSON.parse(new TextDecoder().decode(bytes));}catch{return reply(400,{error:'invalid'});}
      if(typeof data?.client!=='string' || !/^[a-f0-9]{32}$/.test(data.client))return reply(400,{error:'invalid'});
      const clean=cleanMessage(data);if(clean?.blocked)return reply(422,{error:'blocked'});if(!clean)return reply(400,{error:'invalid'});
      // Supabase's edge proxy sets this header; fail closed if unavailable.
      const ip=req.headers.get('cf-connecting-ip') || req.headers.get('x-forwarded-for')?.split(',').at(-1)?.trim();if(!ip || ip.length>64 || !/^[0-9a-f:.]+$/i.test(ip))return reply(503,{error:'unavailable'});
      const digest=await crypto.subtle.digest('SHA-256',new TextEncoder().encode(key+'|pixel-world-chat|'+ip));
      const bucket=Array.from(new Uint8Array(digest),n=>n.toString(16).padStart(2,'0')).join('');
      const guest='Player-'+data.client.slice(0,6).toUpperCase();
      const r=await fetcher(`${url}/rest/v1/rpc/pixel_world_chat_send`,{method:'POST',headers,body:JSON.stringify({p_bucket:bucket,p_guest:guest,p_kind:clean.kind,p_payload:clean.payload})});
      if(!r.ok)return reply(503,{error:'unavailable'});
      return await r.json()===true?reply(200,{ok:true}):reply(429,{error:'busy'});
    }catch{return reply(503,{error:'unavailable'});}
  };
}
if(typeof Deno!=='undefined' && typeof Deno.serve==='function') Deno.serve(createHandler({url:Deno.env.get('SUPABASE_URL'),key:Deno.env.get('SUPABASE_SERVICE_ROLE_KEY')}));
