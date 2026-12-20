// The only destination is configured by the server operator, never by a player.
// No chat text, name or address is written to application logs or a cache.
const LANGUAGES=new Map([['ru','ru'],['en-US','en'],['es','es'],['pt-BR','pt'],['fr','fr'],['de','de'],['hi','hi'],['ar','ar'],['zh-CN','zh'],['ja','ja']]);
export function isChatLocale(locale) {return LANGUAGES.has(locale);}
export function translationTarget(locale) {return LANGUAGES.get(locale) || null;}
export function createLibreTranslator({url,apiKey='',fetchImpl=fetch,timeoutMs=4500,maxActive=6}={}) {
  if(!url) return null;
  const parsed=new URL(url);
  if(!['https:','http:'].includes(parsed.protocol) || parsed.username || parsed.password || parsed.hash || parsed.search || (parsed.protocol==='http:' && !['localhost','127.0.0.1','[::1]'].includes(parsed.hostname))) throw new Error('Translation URL must use HTTPS (HTTP only for loopback testing)');
  let active=0;
  return async function translate(text,locale) {
    const target=translationTarget(locale);if(!target || active>=maxActive) throw new Error('translator unavailable');
    active++;
    try {
      const body={q:text,source:'auto',target,format:'text'};if(apiKey)body.api_key=apiKey;
      const response=await fetchImpl(parsed.href,{method:'POST',headers:{'content-type':'application/json'},body:JSON.stringify(body),signal:AbortSignal.timeout(timeoutMs),redirect:'error'});
      if(!response.ok || !response.body) throw new Error('translator response');
      const reader=response.body.getReader(), chunks=[];let total=0;
      for(;;){const {done,value}=await reader.read();if(done)break;total+=value.byteLength;if(total>16384){await reader.cancel();throw new Error('translator response too large');}chunks.push(value);}
      const bytes=new Uint8Array(total);let offset=0;for(const part of chunks){bytes.set(part,offset);offset+=part.byteLength;}
      const result=JSON.parse(new TextDecoder().decode(bytes));
      if(typeof result.translatedText!=='string' || !result.translatedText.trim() || [...result.translatedText].length>250) throw new Error('invalid translator response');
      return result.translatedText;
    } finally {active--;}
  };
}
