// PostgREST adapter. Нельзя передавать service key в браузер или Telegram.
export function createDb(url, key, fetcher = fetch) {
 async function safeFetch(url, options, retryRead = false) {
  for (let attempt=0; ; attempt++) {
   try {
    const response = await fetcher(url, {...options,signal:AbortSignal.timeout(6000)});
    if (!retryRead || attempt || ![502,503,504].includes(response.status)) return response;
   } catch (e) { if (!retryRead || attempt) throw e; }
   await new Promise(resolve => setTimeout(resolve, 150));
  }
 }
 async function req(table, query = '', method = 'GET', body, prefer = 'return=representation') {
  const res = await safeFetch(`${url}/rest/v1/vyruchay_v2_${table}${query}`, {
   method, headers: { apikey: key, Authorization: `Bearer ${key}`, 'Content-Type': 'application/json', Prefer: prefer },
   ...(body === undefined ? {} : { body: JSON.stringify(body) })
  }, method === 'GET');
  if (res.status === 409) return null;
  if (!res.ok) throw Error('Database request failed');
  const text = await res.text(); return text ? JSON.parse(text) : [];
 }
 const first = rows => rows?.[0] || null;
 async function rpc(name, payload) {
  const res = await fetcher(`${url}/rest/v1/rpc/vyruchay_v2_${name}`, {method:'POST',headers:{apikey:key,Authorization:`Bearer ${key}`,'Content-Type':'application/json'},body:JSON.stringify(payload),signal:AbortSignal.timeout(6000)});
  if (!res.ok) throw Error('Moderation request failed');
  const text = await res.text(); return text ? JSON.parse(text) : null;
 }
 return {
  getStickrat: user => rpc('stickrat_profile',{p_user:user}),
  wearStickrat: (user,slot,item) => rpc('stickrat_wear',{p_user:user,p_slot:slot,p_item:item}),
  getPrivateLink: (task,owner) => rpc('get_private_link',{p_task:task,p_owner:owner}),
  resolvePrivate: (token,user) => rpc('resolve_private',{p_token:token,p_user:user}),
  requestPrivate: (token,user) => rpc('request_private',{p_token:token,p_helper:user}),
  startBonus: (user,update,payload) => rpc('start_bonus',{p_user:user,p_update:update,p_payload:payload}),
  recordEvent: (update,user) => rpc('record_event',{p_update_id:update,p_user_id:user}),
  usageSummary: exclude => rpc('usage_summary',{p_exclude:exclude}),
  publishReferral: (user,terms) => rpc('publish_referral',{p_user:user,p_terms:terms}),
  publishTask: (user,description) => rpc('publish_task',{p_user:user,p_description:description}),
  submitReferral: (conversation,user,link,terms) => rpc('submit_referral',{p_conversation:conversation,p_user:user,p_link:link,p_terms:terms}),
  markReferralViewed: (conversation,user) => rpc('view_referral',{p_conversation:conversation,p_user:user}),
  getReferralOffers: id => req('referral_offers', `?conversation_id=eq.${id}&select=user_id,link,terms,viewed_at`),
  decline: (id,user) => rpc('decline',{p_conversation:id,p_user:user}),
  getBan: async id => first(await req('moderation_accounts', `?user_id=eq.${id}&select=ban_until`)),
  fileCase: (conversation,reporter,severity,reason) => rpc('file_case',{p_conversation:conversation,p_reporter:reporter,p_severity:severity,p_reason:reason}),
  submitAppeal: (user,reason) => rpc('submit_appeal',{p_user:user,p_reason:reason}),
  resolveAppeal: (id,approved) => rpc('resolve_appeal',{p_id:id,p_approved:approved}),
  listAppeals: () => req('appeals','?status=eq.pending&select=id,user_id,reason,created_at&order=id.asc&limit=10'),
  listSerious: () => req('cases','?severity=eq.serious&select=id,conversation_id,reporter_id,subject_id,reason,created_at&order=id.desc&limit=10'),
  consumeRate: async user => {
   const res = await fetcher(`${url}/rest/v1/rpc/vyruchay_v2_consume_rate`, {method:'POST', headers:{apikey:key, Authorization:`Bearer ${key}`, 'Content-Type':'application/json'}, body:JSON.stringify({p_user_id:user}),signal:AbortSignal.timeout(6000)});
   if (!res.ok) throw Error('Rate limit request failed');
   return await res.json();
  },
  clearCompose: id => req('compose', `?user_id=eq.${id}`, 'DELETE'),
  getCompose: async id => first(await req('compose', `?user_id=eq.${id}&expires_at=gt.${encodeURIComponent(new Date().toISOString())}&select=conversation_id,mode,referral_link`)),
  setCompose: (id,conversation) => req('compose', '?on_conflict=user_id', 'POST', {user_id:id,conversation_id:conversation,mode:'message',referral_link:null,expires_at:new Date(Date.now()+1800000).toISOString()}, 'resolution=merge-duplicates,return=representation'),
  setReferralCompose: (id,conversation,mode,link=null) => req('compose', '?on_conflict=user_id', 'POST', {user_id:id,conversation_id:conversation,mode,referral_link:link,expires_at:new Date(Date.now()+1800000).toISOString()}, 'resolution=merge-duplicates,return=representation'),
  clearDraft: id => req('drafts', `?user_id=eq.${id}`, 'DELETE'),
  getDraft: async id => first(await req('drafts', `?user_id=eq.${id}&select=state,category,referral_link`)),
  setDraft: (id, state, category) => req('drafts', '?on_conflict=user_id', 'POST', {user_id:id,state,category}, 'resolution=merge-duplicates,return=representation'),
  setReferralDraft: (id, state, link=null) => req('drafts', '?on_conflict=user_id', 'POST', {user_id:id,state,category:'referral',referral_link:link}, 'resolution=merge-duplicates,return=representation'),
  createTask: async (owner_id,category,description) => first(await req('tasks', '', 'POST', {owner_id,category,description})),
  getTask: async id => first(await req('tasks', `?id=eq.${id}&select=id,owner_id,status,category,referral_link`)),
  listTasks: (category,id) => rpc('catalog_fast',{p_user_id:id,p_category:category}),
  getRank: id => rpc('rank',{p_user_id:id}),
  listOwnTasks: id => req('tasks', `?owner_id=eq.${id}&select=id,category,description,status&order=id.desc&limit=10`),
  closeTask: async (id,owner) => !!(await req('tasks', `?id=eq.${id}&owner_id=eq.${owner}&status=eq.open`, 'PATCH', {status:'closed'})).length,
  requestConversation: (task_id,_owner_id,helper_id) => rpc('request_conversation',{p_task:task_id,p_helper:helper_id}),
  deletePending: (id,helper) => req('conversations', `?id=eq.${id}&helper_id=eq.${helper}&status=eq.pending`, 'DELETE'),
  getConversation: async id => first(await req('conversations', `?id=eq.${id}&select=*`)),
  listConversations: id => req('conversations', `?or=(owner_id.eq.${id},helper_id.eq.${id})&select=*&order=id.desc&limit=10`),
  acceptConversation: (id,owner) => rpc('accept_conversation',{p_conversation:id,p_owner:owner}),
  stopConversation: async (id,user) => first(await req('conversations', `?id=eq.${id}&status=in.(pending,active)&or=(owner_id.eq.${user},helper_id.eq.${user})`, 'PATCH', {status:'stopped'})),
  confirmDone: (id,user) => rpc('confirm_completion',{p_conversation:id,p_user:user}),
  saveRating: async (conversation_id,rater_id,subject_id,stars) => (await req('ratings', '', 'POST', {conversation_id,rater_id,subject_id,stars})) !== null,
  getRating: async id => {
   // Ограничение защищает функцию от больших ответов; указано только число учтённых оценок.
   const rows = await req('ratings', `?subject_id=eq.${id}&select=stars&order=created_at.desc&limit=100`);
   return {count:rows.length,average:rows.length ? rows.reduce((s,r)=>s+r.stars,0)/rows.length : 0};
  },
  report: (reporter_id,task_id,conversation_id,reason) => req('reports', '', 'POST', {reporter_id,task_id,conversation_id,reason})
 };
}
