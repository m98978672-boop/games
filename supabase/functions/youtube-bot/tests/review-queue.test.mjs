import assert from 'node:assert/strict';
import {webcrypto} from 'node:crypto';
if (!globalThis.crypto) globalThis.crypto = webcrypto;
let handler;
globalThis.Deno = {env:{get: name => ({SUPABASE_URL:'https://db.invalid',SUPABASE_SERVICE_ROLE_KEY:'service-test'})[name]}, serve: fn => {handler = fn;}};
const keys = await crypto.subtle.generateKey({name:'RSASSA-PKCS1-v1_5', modulusLength:2048, publicExponent:new Uint8Array([1,0,1]), hash:'SHA-256'}, true, ['sign','verify']);
const jwk = await crypto.subtle.exportKey('jwk', keys.publicKey); jwk.kid='test-key';
let jobs=[{publish_at:'2030-01-01T00:00:00Z',status:'scheduled',video_id:'abc'}]; let dbCalls=0;
globalThis.fetch = async (url, options) => {
  if (String(url) === 'https://token.actions.githubusercontent.com/.well-known/jwks') return Response.json({keys:[jwk]});
  const parsed = new URL(url);
  assert.equal(parsed.pathname,'/rest/v1/youtube_bot_autopilot_jobs');
  assert.equal(parsed.searchParams.get('limit'),'100');
  assert.match(parsed.searchParams.get('publish_at'),/^gte\./);
  assert.equal(options.method, 'GET'); dbCalls++;
  return Response.json(jobs);
};
await import('../../youtube-review-queue/index.ts');
const b64 = value => Buffer.from(JSON.stringify(value)).toString('base64url');
const now=Math.floor(Date.now()/1000);
const claims={iss:'https://token.actions.githubusercontent.com',aud:'youtube-bot',repository:'m98978672-boop/games',ref:'refs/heads/main',workflow_ref:'m98978672-boop/games/.github/workflows/youtube-shorts-autopilot.yml@refs/heads/main',event_name:'schedule',iat:now,exp:now+300};
async function jwt(data) { const msg=`${b64({alg:'RS256',kid:'test-key'})}.${b64(data)}`; const sig=await crypto.subtle.sign('RSASSA-PKCS1-v1_5',keys.privateKey,new TextEncoder().encode(msg)); return `${msg}.${Buffer.from(sig).toString('base64url')}`; }
async function request(token) { return handler(new Request('https://test.invalid/functions/v1/youtube-review-queue',{method:'POST',headers:{Authorization:`Bearer ${token}`}})); }
let response=await request(await jwt(claims)); assert.equal(response.status,200); assert.deepEqual(await response.json(),{status:'ok',jobs});
response=await request(await jwt({...claims,ref:'refs/heads/untrusted'})); assert.equal(response.status,401); assert.equal(dbCalls,1);
jobs=Array.from({length:100},()=>({publish_at:'2030-01-01T00:00:00Z',status:'scheduled',video_id:'abc'}));
response=await request(await jwt(claims)); assert.equal(response.status,503);
jobs=[{publish_at:'nonsense',status:'scheduled',video_id:'abc'}]; response=await request(await jwt(claims)); assert.equal(response.status,503);
console.log('Review queue: identity, bounded complete result and fail-closed checks passed');
