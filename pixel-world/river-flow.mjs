// Transfer water downhill between connected one-block-deep river reaches.
// Volumes are measured in blocks; a body's fractional level is uniform over
// all its cells. Excess held above the banks is drained before the reach itself.
export function advanceRiverFlow(bodies, seconds, canFlow = () => true) {
  const dt = Math.max(0, Number.isFinite(seconds) ? seconds : 0);
  if (!dt) return 0;
  const owners = new Map();
  for (const body of bodies) {
    if (!['river','sea','ocean','lake'].includes(body.kind) || !body.cells?.length) continue;
    for (const cell of body.cells) owners.set(`${cell.x},${cell.y},${cell.z}`, body);
  }
  const links = new Map();
  for (const source of bodies) {
    if (source.kind !== 'river' || !source.cells?.length) continue;
    for (const high of source.cells) for (const [dx,dz] of [[1,0],[-1,0],[0,1],[0,-1]]) {
      const low={x:high.x+dx,y:high.y-1,z:high.z+dz};
      const target=owners.get(`${low.x},${low.y},${low.z}`);
      if (!target || target===source || !canFlow(high,low)) continue;
      let targets=links.get(source); if (!targets) links.set(source, targets=new Map());
      targets.set(target,(targets.get(target)||0)+1);
    }
  }
  let transferred=0;
  for (const [source, targets] of links) for (const [target, contacts] of targets) {
    const count=source.cells.length, destinationCount=target.cells.length;
    const extra=Math.max(0,source.overflowVolume||0);
    const available=extra + Math.max(0,(source.level||0) - .1)*count;
    const capacity=Math.max(0,1-(target.level||0))*destinationCount;
    const amount=Math.min(available,capacity,dt*.005*contacts);
    if (amount <= 1e-12) continue;
    const fromExtra=Math.min(extra,amount);
    source.overflowVolume=extra-fromExtra;
    source.level=Math.max(0,source.level-(amount-fromExtra)/count);
    target.level=Math.min(1,target.level+amount/destinationCount);
    transferred+=amount;
  }
  return transferred;
}
