// Spatial index for walking against the supplied GLB's original triangles.
// Coordinates here are world X, north (-GLB Z), and height (GLB Y).
// This is collision/query data only; it is never submitted to the renderer.
const cellSize=4, eps=1e-7;
const cell=n=>Math.floor(n/cellSize);
const key=(x,y)=>`${x},${y}`;
export function createCityNavigation(){
  const chunks=[],cells=new Map();
  function addChunk({positions,indices}){
    const p=Float32Array.from(positions),ix=Uint32Array.from(indices),chunk=chunks.length;
    chunks.push({p,ix});
    for(let t=0;t<ix.length;t+=3){
      const a=ix[t]*3,b=ix[t+1]*3,c=ix[t+2]*3;
      const minX=cell(Math.min(p[a],p[b],p[c])),maxX=cell(Math.max(p[a],p[b],p[c]));
      const minY=cell(Math.min(-p[a+2],-p[b+2],-p[c+2])),maxY=cell(Math.max(-p[a+2],-p[b+2],-p[c+2]));
      // Reject pathological extents rather than allocating an unbounded index.
      if((maxX-minX+1)*(maxY-minY+1)>10000)throw Error('Слишком большой треугольник карты для навигации.');
      for(let x=minX;x<=maxX;x++)for(let y=minY;y<=maxY;y++){
        const k=key(x,y);let list=cells.get(k);if(!list)cells.set(k,list=[]);list.push(chunk,t);
      }
    }
  }
  function candidates(x,y,r=0){
    const out=[], seen=new Set();
    for(let cx=cell(x-r);cx<=cell(x+r);cx++)for(let cy=cell(y-r);cy<=cell(y+r);cy++){
      const list=cells.get(key(cx,cy))||[];
      for(let i=0;i<list.length;i+=2){const id=`${list[i]}:${list[i+1]}`;if(!seen.has(id)){seen.add(id);out.push([list[i],list[i+1]]);}}
    }
    return out;
  }
  function triangle(ci,t){const {p,ix}=chunks[ci],a=ix[t]*3,b=ix[t+1]*3,c=ix[t+2]*3;return [p[a],-p[a+2],p[a+1],p[b],-p[b+2],p[b+1],p[c],-p[c+2],p[c+1]];}
  function properties(a){
    const ux=a[3]-a[0],uy=a[4]-a[1],uz=a[5]-a[2],vx=a[6]-a[0],vy=a[7]-a[1],vz=a[8]-a[2];
    const nx=uy*vz-uz*vy,ny=uz*vx-ux*vz,nz=ux*vy-uy*vx;
    return Math.abs(nz)/(Math.hypot(nx,ny,nz)||1);
  }
  function elevation(a,x,y){
    const det=(a[4]-a[7])*(a[0]-a[6])+(a[6]-a[3])*(a[1]-a[7]);if(Math.abs(det)<eps)return null;
    const u=((a[4]-a[7])*(x-a[6])+(a[6]-a[3])*(y-a[7]))/det;
    const v=((a[7]-a[1])*(x-a[6])+(a[0]-a[6])*(y-a[7]))/det;
    if(u < -eps || v < -eps || u+v>1+eps)return null;return u*a[2]+v*a[5]+(1-u-v)*a[8];
  }
  function heights(x,y){const out=[];for(const [ci,t] of candidates(x,y)){const a=triangle(ci,t);if(properties(a)<.55)continue;const h=elevation(a,x,y);if(h!==null)out.push(h);}return out.sort((a,b)=>a-b);}
  function distanceToEdge(x,y,ax,ay,bx,by){const dx=bx-ax,dy=by-ay,l=dx*dx+dy*dy,u=l?Math.max(0,Math.min(1,((x-ax)*dx+(y-ay)*dy)/l)):0;return Math.hypot(x-ax-u*dx,y-ay-u*dy);}
  function wallAt(x,y,h,radius=.22){
    for(const [ci,t] of candidates(x,y,radius)){
      const a=triangle(ci,t);if(properties(a)>=.55)continue;
      const lo=Math.min(a[2],a[5],a[8]),hi=Math.max(a[2],a[5],a[8]);
      if(hi<h+.3||lo>h+1.55)continue;
      const intersect=elevation(a,x,y);if(intersect!==null&&intersect>h+.3&&intersect<h+1.55)return true;
      if(Math.min(distanceToEdge(x,y,a[0],a[1],a[3],a[4]),distanceToEdge(x,y,a[3],a[4],a[6],a[7]),distanceToEdge(x,y,a[6],a[7],a[0],a[1]))<radius)return true;
    }return false;
  }
  function step(state,x,y){
    const found=heights(x,y);
    const surfaces=found.filter(h=>h<=state.h+.5&&h>=state.h-.65).sort((a,b)=>Math.abs(a-state.h)-Math.abs(b-state.h));
    for(const h of surfaces){if(!wallAt(x,y,h)&&!found.some(z=>z>h+.32&&z<h+1.6))return {x,y,h};}
    return null;
  }
  return {addChunk,heights,wallAt,step,get triangleCount(){return chunks.reduce((n,c)=>n+c.ix.length/3,0);}};
}

// Conservative 2D AABB/frustum + fog culling. A point still visible before
// the fog's far plane must never be discarded, even at extreme aspect ratios.
export function cityChunkVisible(b,walk,width,height,fogEnd=38){
  const tanV=Math.tan(35*Math.PI/180),aspect=width/height;
  const radius=Math.max(65,(fogEnd+2)*Math.hypot(1,tanV,tanV*aspect));
  const dx=Math.max(b.minX-walk.x,0,walk.x-b.maxX),dy=Math.max(-b.maxZ-walk.y,0,walk.y+b.minZ);
  if(dx*dx+dy*dy>radius*radius)return false;
  const minimumForward=Math.cos(Math.abs(walk.pitch)+35*Math.PI/180);
  if(minimumForward<=0)return true;
  const x=(b.minX+b.maxX)/2-walk.x,y=-(b.minZ+b.maxZ)/2-walk.y;
  const r=Math.hypot((b.maxX-b.minX)/2,(b.maxZ-b.minZ)/2);
  const forward=x*Math.sin(walk.yaw)+y*Math.cos(walk.yaw),side=x*Math.cos(walk.yaw)-y*Math.sin(walk.yaw);
  const slope=tanV*aspect/minimumForward;
  return forward+r>=0&&Math.abs(side)<=Math.max(0,forward)*slope+r*Math.hypot(1,slope);
}
