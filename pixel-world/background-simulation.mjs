// Approximate unloaded vegetation from elapsed *in-game* time and current
// neighbouring conditions. No real blocks are modified by this planner.
// Time buckets make the result deterministic for the same inputs and make a
// retried job safe; the host validates every proposed position before applying.
function mix(n) {
  n=Math.imul(n ^ n>>>16,0x7feb352d); n=Math.imul(n ^ n>>>15,0x846ca68b);
  return (n ^ n>>>16)>>>0;
}
export function estimateChunkGrowth({seed,cx,cz,from,to,neighborPlants=0,wetNeighbors=0,temperature=10}) {
  if (![seed,cx,cz,from,to].every(Number.isFinite) || to<=from) return [];
  const start=Math.max(0,Math.floor(from/80)), end=Math.max(0,Math.floor(to/80));
  // Fixed work budget even if the player returns after many game days.
  const first=Math.max(start,end-32), result=[];
  const chance=Math.max(.05,Math.min(.8,.20+Math.min(24,Math.max(0,neighborPlants))*.012+
    Math.min(4,Math.max(0,wetNeighbors))*.05+(temperature>0&&temperature<30?.08:-.05)));
  for (let period=first+1;period<=end && result.length<16;period++) {
    let h=mix((seed>>>0)^Math.imul(cx,73856093)^Math.imul(cz,19349663)^Math.imul(period,83492791));
    if (h/4294967296>=chance) continue;
    const lx=(h>>>8)&15, lz=(h>>>12)&15;
    h=mix(h^0x7f4a7c15);
    result.push({x:cx*16+lx,z:cz*16+lz,type:h%5===0?'flower':'tuft',variant:1+(h%3),underground:(h&8)!==0});
  }
  return result;
}
