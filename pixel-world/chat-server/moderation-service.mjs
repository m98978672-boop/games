// Optional operator-controlled semantic moderation adapter. No user-provided URL,
// no application logging of message content, and fail closed on service errors.
export function createModerationService({url,apiKey='',fetchImpl=fetch,timeoutMs=4500,maxActive=6}={}) {
  if(!url) return null;
  const parsed=new URL(url);
  if(!['https:','http:'].includes(parsed.protocol) || parsed.username || parsed.password || parsed.hash || parsed.search || (parsed.protocol==='http:' && !['localhost','127.0.0.1','[::1]'].includes(parsed.hostname))) throw new Error('Moderation URL must use HTTPS (HTTP only for loopback testing)');
  let active=0;
  return async function moderate(text,kind) {
    if(!['name','message','translation'].includes(kind) || active>=maxActive) throw new Error('moderation unavailable');
    active++;
    try {
      const headers={'content-type':'application/json'};if(apiKey) headers.authorization='Bearer '+apiKey;
      const response=await fetchImpl(parsed.href,{method:'POST',headers,body:JSON.stringify({text,kind}),signal:AbortSignal.timeout(timeoutMs),redirect:'error'});
      if(!response.ok || !response.body) throw new Error('moderation response');
      const reader=response.body.getReader(),chunks=[];let total=0;
      for(;;){const {done,value}=await reader.read();if(done)break;total+=value.byteLength;if(total>16384){await reader.cancel();throw new Error('moderation response too large');}chunks.push(value);}
      const bytes=new Uint8Array(total);let offset=0;for(const chunk of chunks){bytes.set(chunk,offset);offset+=chunk.byteLength;}
      const result=JSON.parse(new TextDecoder().decode(bytes));
      if(typeof result.allowed!=='boolean') throw new Error('invalid moderation response');
      return result.allowed;
    } finally {active--;}
  };
}
