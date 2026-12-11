// Original city stashes, on the public approaches of these blocks.
export const STASHES=[[-16,5.7],[16,5.7],[16,-26.6],[-16,-58.6],[-48,37.4],[-151.6,0]].map(([x,y],id)=>({id,x,y}));
export function restoreStashes(ids){return new Set(Array.isArray(ids)?ids.filter(id=>Number.isInteger(id)&&id>=0&&id<STASHES.length):[]);}
export function collectStash(found,x,y){
  const p=STASHES.find(p=>!found.has(p.id)&&Math.hypot(p.x-x,p.y-y)<.85);
  if(!p)return 0;
  found.add(p.id);return found.size===STASHES.length?100:20;
}
