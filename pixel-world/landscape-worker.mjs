import { terrainColumn } from './streaming-world.mjs';
// Low resolution horizon only: it has no collision and does not generate chunks.
self.onmessage = ({data}) => {
  const {id,seed,version,originX,originZ,step,n,observedHeight,observedTile}=data;
  try {
    const heights=new Float32Array(n*n), predicted=new Float32Array(n*n), colors=new Uint8Array(n*n);
    for(let z=0;z<n;z++) for(let x=0;x<n;x++) {
      const i=z*n+x, wx=originX+x*step, wz=originZ+z*step, c=terrainColumn(seed,wx,wz,version);
      predicted[i]=c.water ? c.waterY+1 : c.height+1;
      heights[i]=observedHeight[i]>=0 ? observedHeight[i] : predicted[i];
      colors[i]=observedHeight[i]>=0 ? observedTile[i] : c.water ? 21 : c.surface==='sand' ? 12 : c.biome==='cold' ? 25 : c.biome==='warm' ? 26 : 1;
    }
    // Blend predictions towards nearby observed heights across generator seams.
    // This is visual only; it never modifies the world or creates chunks.
    for(let z=0;z<n;z++) for(let x=0;x<n;x++) {
      const i=z*n+x; if(observedHeight[i]>=0) continue;
      let sum=0,weight=0,nearest=5;
      for(let dz=-4;dz<=4;dz++) for(let dx=-4;dx<=4;dx++) {
        const nx=x+dx,nz=z+dz,dist=Math.hypot(dx,dz);
        if(dist>4 || nx<0 || nz<0 || nx>=n || nz>=n) continue;
        const j=nz*n+nx; if(observedHeight[j]<0) continue;
        const w=1/(1+dist*dist); sum+=(observedHeight[j]-predicted[j])*w; weight+=w; nearest=Math.min(nearest,dist);
      }
      if(weight) heights[i]+=sum/weight * Math.max(0,1-nearest/5);
    }
    const palette={1:[.34,.52,.24],2:[.48,.37,.25],3:[.43,.43,.40],5:[.40,.31,.19],6:[.55,.43,.29],7:[.45,.45,.41],12:[.69,.63,.39],13:[.53,.49,.41],17:[.25,.43,.19],18:[.32,.50,.22],19:[.23,.38,.22],20:[.22,.36,.20],21:[.25,.43,.58],22:[.36,.29,.22],23:[.56,.73,.78],24:[.82,.86,.84],25:[.42,.55,.38],26:[.53,.56,.27]};
    const positions=[],rgb=[];
    const emit=(x,z) => {const i=z*n+x; positions.push(originX+x*step,heights[i]-.35,originZ+z*step); const c=palette[colors[i]]||palette[3];rgb.push(...c);};
    for(let z=0;z<n-1;z++) for(let x=0;x<n-1;x++) {
      const dx=(x+.5)*step-(n-1)*step/2,dz=(z+.5)*step-(n-1)*step/2;
      if(Math.max(Math.abs(dx),Math.abs(dz))<48) continue;
      emit(x,z);emit(x,z+1);emit(x+1,z);emit(x+1,z);emit(x,z+1);emit(x+1,z+1);
    }
    const vertices=Float32Array.from(positions), vertexColors=Float32Array.from(rgb);
    self.postMessage({id,vertices,vertexColors},[vertices.buffer,vertexColors.buffer]);
  } catch (error) { self.postMessage({id,error:String(error)}); }
};
