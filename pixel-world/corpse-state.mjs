// Pure data model: expiry uses wall-clock time, independent of rendering/chunks.
export const CORPSE_LIFETIME_MS=30*60*1000;
export function makeCorpse(position,inventory,now=Date.now()) {
  return {x:position.x,y:position.y,z:position.z,createdAt:now,expiresAt:now+CORPSE_LIFETIME_MS,items:{...inventory}};
}
export function corpseExpired(corpse,now=Date.now()) {return !Number.isFinite(corpse?.expiresAt)||now>=corpse.expiresAt;}
export function restoreCorpses(saved,validItem,inWorld,now=Date.now()) {
  if(!Array.isArray(saved))return [];
  const restored=[];
  for(const c of saved.slice(0,2000)) {
    if(!c || ![c.x,c.y,c.z,c.createdAt,c.expiresAt].every(Number.isFinite) || !inWorld(Math.floor(c.x),Math.floor(c.y),Math.floor(c.z)) || c.expiresAt<c.createdAt || c.expiresAt-c.createdAt>CORPSE_LIFETIME_MS || corpseExpired(c,now) || !c.items || typeof c.items!=='object' || Array.isArray(c.items))continue;
    const items={};for(const [type,count] of Object.entries(c.items))if(validItem(type)&&Number.isSafeInteger(count)&&count>0)items[type]=count;
    restored.push({x:c.x,y:c.y,z:c.z,createdAt:c.createdAt,expiresAt:c.expiresAt,items});
  }
  return restored;
}

// Allocation-free nearest-target scan for the periodically updated wolf AI.
export function nearestCorpse(corpses,position,now=Date.now(),radius=18) {
  let closest=null,best=radius*radius;
  for(const body of corpses) {
    if(corpseExpired(body,now) || Math.abs(body.y-position.y)>=2)continue;
    const dx=body.x-position.x,dz=body.z-position.z,dist=dx*dx+dz*dz;
    if(dist<best){best=dist;closest=body;}
  }
  return closest;
}
