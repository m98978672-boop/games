import {CC0_CITY_MODELS} from './cc0-city-data.js';

// These recipes were extracted from the checked, CC0 Kenney source library.
// Atlas colors are approximated per triangle; repaired meshes use one color.
// Every mesh remains a sealed RatCore asset, shared by all its instances.
export function buildCityKit(build,checked){
  const raw=(id)=>checked(build.fromRecipe({modelId:`cc0-city:${id}`,ops:CC0_CITY_MODELS[id].ops,preserveColors:true,stitch:false}));
  const repaired=(id,color)=>checked(build.fillHoles({mesh:raw(id),maxLoop:128,color})).mesh;
  const lamp=repaired('city-kit-roads/light-curved','#536263');
  const cone=repaired('city-kit-roads/construction-cone','#c47845');
  const barrier=raw('city-kit-roads/construction-barrier');
  const box=raw('furniture-kit/cardboardboxopen');
  const plant=raw('furniture-kit/pottedplant');
  const bin=raw('furniture-kit/trashcan');
  const skyline=['a','b','n'].map((n,index)=>{
    const key=`city-kit-commercial/low-detail-building-${n}`;
    const body=repaired(key,['#5e6665','#6a6560','#5b6467'][index]);
    // Windows face the city across the river. Keep them slightly clear of the
    // facade so the original solid and its added details do not intersect.
    const ops=[];const height=CC0_CITY_MODELS[key].height;
    // Only add a window where all four corners meet the outer wall of the
    // source building. Upper storeys sometimes step back; a fixed rectangle
    // grid would leave windows floating in the air.
    const frontDepth=(y,z)=>{
      let closest=-Infinity;
      for(const {args:{positions:p,indices}} of CC0_CITY_MODELS[key].ops)for(let i=0;i<indices.length;i+=3){
        const a=indices[i]*3,b=indices[i+1]*3,c=indices[i+2]*3;
        const ay=p[a+1],az=p[a+2],by=p[b+1],bz=p[b+2],cy=p[c+1],cz=p[c+2];
        const den=(bz-cz)*(ay-cy)+(cy-by)*(az-cz);if(Math.abs(den)<1e-10)continue;
        const u=((bz-cz)*(y-cy)+(cy-by)*(z-cz))/den,v=((cz-az)*(y-cy)+(ay-cy)*(z-cz))/den,w=1-u-v;
        if(u>=-1e-6&&v>=-1e-6&&w>=-1e-6)closest=Math.max(closest,u*p[a]+v*p[b]+w*p[c]);
      }
      return closest;
    };
    for(let y=.36;y<height-.16;y+=.38)for(const z of [-.34,-.17,0,.17,.34]){
      const depths=[frontDepth(y,z),...[-.09,.09].flatMap(dy=>[-.052,.052].map(dz=>frontDepth(y+dy,z+dz)))];
      const x=Math.max(...depths);if(!depths.every(v=>Number.isFinite(v)&&x-v<.015))continue;
      ops.push({tool:'build.primitive',args:{shape:'box',w:.012,h:.18,d:.105,color:((Math.round(y*10)+Math.round(z*100))%5===0?'#b4ad94':'#809094')},offset:[x+.014,y,z]});
    }
    const windows=checked(build.fromRecipe({modelId:`cc0-skyline-windows:${n}`,ops,preserveColors:true,stitch:false}));
    return checked(build.combine({parts:[{mesh:body},{mesh:windows}],preserveColors:true,stitch:false}));
  });
  return {lamp,cone,barrier,box,plant,bin,skyline};
}
