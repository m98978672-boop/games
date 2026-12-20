// Find the nearest reachable lower surface, never crossing a wall and never
// searching farther than nine horizontal blocks from the poured bucket.
export function planBucketFlow(origin, radius, inspect) {
  const limit = Math.max(0, Math.min(9, Math.floor(radius)));
  const queue = [{...origin, distance: 0, parent: -1}], seen = new Set([`${origin.x},${origin.z}`]);
  let goal = 0, destination = null;
  for (let i = 0; i < queue.length; i++) {
    const p = queue[i];
    if (p.distance > 0 && (p.y < origin.y || p.body != null)) { goal = i; destination = p.body ?? null; break; }
    if (p.distance >= limit) continue;
    for (const [dx,dz] of [[1,0],[-1,0],[0,1],[0,-1]]) {
      const x = p.x + dx, z = p.z + dz, key = `${x},${z}`;
      if (Math.abs(x-origin.x) + Math.abs(z-origin.z) > limit || seen.has(key)) continue;
      const next = inspect(x, p.y, z);
      if (!next || next.y > p.y) continue;
      seen.add(key); queue.push({x, y:next.y, z, body:next.body, distance:p.distance+1, parent:i});
    }
  }
  const path = [];
  for (let i = goal; i >= 0; i = queue[i].parent) path.push(queue[i]);
  path.reverse();
  // One bucket is distributed in tenths over no more than ten connected cells.
  if (destination != null) return {cells:path, destination, hasSlope:true};
  const cells = path.slice();
  const used = new Set(cells.map(p => `${p.x},${p.z}`));
  const work = [queue[goal]];
  for (let i = 0; i < work.length && cells.length < 10; i++) {
    const p = work[i];
    for (const [dx,dz] of [[1,0],[-1,0],[0,1],[0,-1]]) {
      const x=p.x+dx, z=p.z+dz, key=`${x},${z}`;
      if (used.has(key) || Math.abs(x-origin.x)+Math.abs(z-origin.z)>limit) continue;
      const next=inspect(x,p.y,z);
      if (!next || next.y!==p.y || next.body!=null) continue;
      const q={x,y:next.y,z}; used.add(key); work.push(q); cells.push(q);
      if (cells.length >= 10) break;
    }
  }
  return {cells, destination:null, hasSlope:goal!==0};
}
