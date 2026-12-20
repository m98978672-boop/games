// Only connect on an explicit user action. HTTPS pages must use secure WebSockets.
export function chatServerURL(input,pageURL) {
  let url;try {url=new URL((input||'/chat').trim(),pageURL);} catch {return null;}
  if(url.username || url.password || url.hash || url.search) return null;
  if(url.protocol==='http:') url.protocol='ws:';
  else if(url.protocol==='https:') url.protocol='wss:';
  if(!['ws:','wss:'].includes(url.protocol) || !url.hostname) return null;
  if(new URL(pageURL).protocol==='https:' && url.protocol!=='wss:') return null;
  return url.href;
}
export function validJoin(room,name) {return /^[A-Za-z0-9_-]{4,32}$/.test(room) && typeof name==='string' && !!name.trim() && [...name].length<=20 && !/[\u0000-\u001f\u007f-\u009f\u202a-\u202e\u2066-\u2069]/.test(name);}
