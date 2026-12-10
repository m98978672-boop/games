// A grid route through existing city collision geometry. The same swept
// clearance check is used for endpoint connections and every graph edge.
const STEP=4, LIMIT=156, COUNT=LIMIT*2/STEP+1;
const key=(x,y)=>y*COUNT+x;
const point=(x,y)=>({x:-LIMIT+x*STEP,y:-LIMIT+y*STEP});
export function clearSegment(a,b,blocked,radius=.4) {
  const steps=Math.max(1,Math.ceil(Math.hypot(b.x-a.x,b.y-a.y)/.5));
  for(let i=0;i<=steps;i++) {
    const t=i/steps;
    if(blocked(a.x+(b.x-a.x)*t,a.y+(b.y-a.y)*t,radius)) return false;
  }
  return true;
}
export function findRoute(start,goal,blocked,radius=.4) {
  if(![start.x,start.y,goal.x,goal.y].every(Number.isFinite) || blocked(start.x,start.y,radius) || blocked(goal.x,goal.y,radius)) return null;
  if(clearSegment(start,goal,blocked,radius)) return [start,goal];
  const candidates=p=>{
    const cx=Math.round((p.x+LIMIT)/STEP),cy=Math.round((p.y+LIMIT)/STEP),out=[];
    for(let dy=-3;dy<=3;dy++)for(let dx=-3;dx<=3;dx++){
      const x=cx+dx,y=cy+dy;
      if(x<0||y<0||x>=COUNT||y>=COUNT)continue;
      const q=point(x,y),d=Math.hypot(q.x-p.x,q.y-p.y);
      if(d<=12 && clearSegment(p,q,blocked,radius))out.push({x,y,d});
    }
    return out.sort((a,b)=>a.d-b.d);
  };
  const begins=candidates(start),ends=candidates(goal);
  if(!begins.length||!ends.length)return null;
  const goals=new Map(ends.map(p=>[key(p.x,p.y),p.d]));
  const open=new Set(),dist=new Map(),prev=new Map();
  for(const p of begins){const k=key(p.x,p.y);dist.set(k,p.d);open.add(k);}
  const h=k=>{const p=point(k%COUNT,Math.floor(k/COUNT));return Math.hypot(p.x-goal.x,p.y-goal.y);};
  let end=null,best=Infinity;
  while(open.size){
    let current=null,score=Infinity;
    for(const k of open){const f=dist.get(k)+h(k);if(f<score){score=f;current=k;}}
    if(score>=best)break;
    open.delete(current);
    if(goals.has(current)) {const total=dist.get(current)+goals.get(current);if(total<best){best=total;end=current;}}
    const x=current%COUNT,y=Math.floor(current/COUNT),a=point(x,y);
    for(const [dx,dy] of [[1,0],[-1,0],[0,1],[0,-1]]){
      const nx=x+dx,ny=y+dy;if(nx<0||ny<0||nx>=COUNT||ny>=COUNT)continue;
      const n=key(nx,ny),cost=dist.get(current)+STEP;
      if(cost >= (dist.get(n)??Infinity) || !clearSegment(a,point(nx,ny),blocked,radius))continue;
      dist.set(n,cost);prev.set(n,current);open.add(n);
    }
  }
  if(end===null)return null;
  const nodes=[]; for(let k=end;k!==undefined;k=prev.get(k))nodes.push(point(k%COUNT,Math.floor(k/COUNT)));
  return [start,...nodes.reverse(),goal];
}
