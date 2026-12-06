// Spatial index for walking against the supplied GLB's original triangles.
// Coordinates here are world X, north (-GLB Z), and height (GLB Y).
// This is collision/query data only; it is never submitted to the renderer.
const cellSize=4, eps=1e-7;
const cell=n=>Math.floor(n/cellSize);
const key=(x,y)=>`${x},${y}`;
export function createCityNavigation(){
  const chunks=[],cells=new Map(),platforms=[],boxes=[];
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
  function platformHeight(b,x){return b.height===undefined?b.startHeight+(b.endHeight-b.startHeight)*(x-b.minX)/(b.maxX-b.minX):b.height;}
  function heights(x,y){const out=platforms.filter(b=>x>=b.minX&&x<=b.maxX&&y>=b.minY&&y<=b.maxY).map(b=>platformHeight(b,x));for(const [ci,t] of candidates(x,y)){const a=triangle(ci,t);if(properties(a)<.55)continue;const h=elevation(a,x,y);if(h!==null)out.push(h);}return out.sort((a,b)=>a-b);}
  function distanceToEdge(x,y,ax,ay,bx,by){const dx=bx-ax,dy=by-ay,l=dx*dx+dy*dy,u=l?Math.max(0,Math.min(1,((x-ax)*dx+(y-ay)*dy)/l)):0;return Math.hypot(x-ax-u*dx,y-ay-u*dy);}
  function wallAt(x,y,h,radius=.22){
    // Added solid shells are separate from the baked city and must also block
    // the player. A player standing on their roof is not inside the shell.
    for(const b of boxes){
      if(!b.enabled)continue;
      const dx=Math.max(b.minX-x,0,x-b.maxX),dy=Math.max(b.minY-y,0,y-b.maxY);
      if(dx*dx+dy*dy<radius*radius&&h+1.55>b.bottom&&h+.3<b.top)return true;
    }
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
    // A thin replacement surface can lie just above the original road. Prefer
    // it over the buried original, without changing selection elsewhere.
    const platform=platforms.find(b=>{const h=platformHeight(b,x);return x>=b.minX&&x<=b.maxX&&y>=b.minY&&y<=b.maxY&&h<=state.h+.5&&h>=state.h-.65;});
    if(platform){const i=surfaces.indexOf(platformHeight(platform,x));if(i>=0)surfaces.unshift(...surfaces.splice(i,1));}
    for(const h of surfaces){if(!wallAt(x,y,h)&&!found.some(z=>z>h+.32&&z<h+1.6))return {x,y,h};}
    return null;
  }
  function addPlatform(b){
    if(!b||![b.minX,b.maxX,b.minY,b.maxY,b.height].every(Number.isFinite)||b.minX>=b.maxX||b.minY>=b.maxY)throw Error('Неверная площадка.');
    platforms.push({...b});
  }
  function addRamp(b){
    if(!b||![b.minX,b.maxX,b.minY,b.maxY,b.startHeight,b.endHeight].every(Number.isFinite)||b.minX>=b.maxX||b.minY>=b.maxY)throw Error('Неверный наклонный участок.');
    platforms.push({...b});
  }
  function addBoxObstacle(b){
    if(!b||![b.minX,b.maxX,b.minY,b.maxY,b.bottom,b.top].every(Number.isFinite)||b.minX>=b.maxX||b.minY>=b.maxY||b.bottom>=b.top)throw Error('Неверное препятствие.');
    boxes.push({...b,enabled:true});return boxes.length-1;
  }
  function setBoxObstacleEnabled(id,enabled){
    if(!Number.isInteger(id)||!boxes[id]||typeof enabled!=='boolean')throw Error('Неверное препятствие.');
    boxes[id].enabled=enabled;
  }
  return {addChunk,addPlatform,addRamp,addBoxObstacle,setBoxObstacleEnabled,heights,wallAt,step,get triangleCount(){return chunks.reduce((n,c)=>n+c.ix.length/3,0);}};
}

// Conservative 3D AABB/frustum + view-space fog plane test. A box is
// rejected only if wholly outside one plane; intersections are kept. Shader
// fog uses view-space depth (not Euclidean distance), so use the same axis.
export function cityChunkVisible(b,view,width,height,fogEnd=38){
  const tanV=Math.tan(35*Math.PI/180),tanH=tanV*width/height;
  const sy=Math.sin(view.yaw),cy=Math.cos(view.yaw),sp=Math.sin(view.pitch),cp=Math.cos(view.pitch);
  const center=[(b.minX+b.maxX)/2-view.x,(-b.maxZ-b.minZ)/2-view.y,(b.minY+b.maxY)/2-view.h];
  const extent=[(b.maxX-b.minX)/2,(b.maxZ-b.minZ)/2,(b.maxY-b.minY)/2];
  const forward=[sy*cp,cy*cp,sp],right=[cy,-sy,0],up=[-sy*sp,-cy*sp,cp];
  function outside(normal,offset=0){
    let maximum=offset;for(let i=0;i<3;i++)maximum+=normal[i]*center[i]+Math.abs(normal[i])*extent[i];
    return maximum < 0;
  }
  const side=(v,scale,sign)=>forward.map((n,i)=>n*scale+sign*v[i]);
  return !(outside(forward,-.1)||outside(forward.map(v=>-v),fogEnd+2)||
    outside(side(right,tanH,1))||outside(side(right,tanH,-1))||
    outside(side(up,tanV,1))||outside(side(up,tanV,-1)));
}
