import {CC0_CITY_MODELS} from './cc0-city-data.js?v=citykit3';

// Recipes extracted from the checked, CC0 Kenney library. Atlas colors are
// approximated per triangle; RatCore seals each mesh and repairs open edges.
const BUILDINGS=['a','b','n','f'].map(n=>`city-kit-commercial/low-detail-building-${n}`);
function scaledOps(id,sx,sy,sz){
  return CC0_CITY_MODELS[id].ops.map(step=>({...step,args:{...step.args,positions:step.args.positions.map((n,i)=>n*[sx,sy,sz][i%3])}}));
}
export function treeRecipe(scale,broadleaf){
  const id=broadleaf?'nature-kit/tree-fat':'nature-kit/tree-default';
  const size=(broadleaf?2.8:2)*scale;
  return scaledOps(id,size,size,size);
}
// Fits a downloaded building into the existing city footprint above an
// accessible ground floor. Geometry is scaled independently in each axis.
// Add approximate windows only where each rectangle lies on a planar outer
// face of the scaled source geometry. They are separate from the CC0 model.
function facadeWindows(ops,width,depth,height){
  const result=[];
  function surface(axis,sign,y,across){
    const other=axis===0?2:0; let nearest=-Infinity;
    for(const {args:{positions:p,indices}} of ops)for(let i=0;i<indices.length;i+=3){
      const a=indices[i]*3,b=indices[i+1]*3,c=indices[i+2]*3;
      const ay=p[a+1],az=p[a+other],by=p[b+1],bz=p[b+other],cy=p[c+1],cz=p[c+other];
      const den=(bz-cz)*(ay-cy)+(cy-by)*(az-cz);if(Math.abs(den)<1e-10)continue;
      const u=((bz-cz)*(y-cy)+(cy-by)*(across-cz))/den,v=((cz-az)*(y-cy)+(ay-cy)*(across-cz))/den,w=1-u-v;
      if(u>=-1e-6&&v>=-1e-6&&w>=-1e-6)nearest=Math.max(nearest,sign*(u*p[a+axis]+v*p[b+axis]+w*p[c+axis]));
    }
    return nearest;
  }
  for(const axis of [0,2])for(const sign of [-1,1]){
    const span=axis===0?depth:width, columns=Math.floor((span-1)/1.65);
    for(let y=1.18;y<height-.8;y+=2.35)for(let col=0;col<columns;col++){
      const across=(col-(columns-1)/2)*1.65;
      const depths=[surface(axis,sign,y,across),...[-.54,.54].flatMap(dy=>[-.46,.46].map(da=>surface(axis,sign,y+dy,across+da)))];
      const face=Math.max(...depths);if(!depths.every(v=>Number.isFinite(v)&&face-v<.025))continue;
      const offset=axis===0?[sign*(face+.035),y,across]:[across,y,sign*(face+.035)];
      result.push({tool:'build.primitive',args:{shape:'box',w:axis===0?.025:.92,h:1.08,d:axis===0?.92:.025,color:(col+Math.round(y))%7===0?'#a5aaa0':'#6d878d'},offset});
    }
  }
  return result;
}
export function buildCityBuilding(build,checked,type,width,depth,height){
  const id=BUILDINGS[type%BUILDINGS.length],model=CC0_CITY_MODELS[id];
  const ops=scaledOps(id,width,height/model.height,depth/model.depth);
  const mesh=checked(build.fromRecipe({modelId:`cc0-building:${id}`,ops,preserveColors:true,stitch:false}));
  const body=checked(build.fillHoles({mesh,maxLoop:128,color:['#777b75','#827b74','#737b7c','#85847b'][type%BUILDINGS.length]})).mesh;
  const windows=facadeWindows(ops,width,depth,height);
  // Combining also splits repaired T-junctions, including short buildings
  // where the facade sampler could not safely fit any windows.
  if(!windows.length)return checked(build.combine({parts:[{mesh:body}],preserveColors:true,stitch:false}));
  const glass=checked(build.fromRecipe({modelId:`cc0-building-windows:${id}`,ops:windows,preserveColors:true,stitch:false}));
  return checked(build.combine({parts:[{mesh:body},{mesh:glass}],preserveColors:true,stitch:false}));
}
export function buildCityKit(build,checked){
  const raw=(id)=>checked(build.fromRecipe({modelId:`cc0-city:${id}`,ops:CC0_CITY_MODELS[id].ops,preserveColors:true,stitch:false}));
  const repaired=(id,color)=>checked(build.fillHoles({mesh:raw(id),maxLoop:128,color})).mesh;
  const lamp=repaired('city-kit-roads/light-curved','#536263');
  const cone=repaired('city-kit-roads/construction-cone','#c47845');
  // Face and rim share vertices in the GLB. Put the yellow triangles first
  // so fillHoles' position-based colour transfer retains the warning face.
  const warningKey='city-kit-roads/road-sign-warning';
  const warningOps=[...CC0_CITY_MODELS[warningKey].ops].sort((a,b)=>Number(b.args.color.startsWith('#ff'))-Number(a.args.color.startsWith('#ff')));
  const warningSource=checked(build.fromRecipe({modelId:`cc0-city:${warningKey}`,ops:warningOps,preserveColors:true,stitch:false}));
  const warningBody=checked(build.fillHoles({mesh:warningSource,maxLoop:128})).mesh;
  // The PNG atlas' pictogram cannot be represented by one colour per
  // triangle. A small separate exclamation mark restores its meaning.
  const warningMark=checked(build.fromRecipe({modelId:'cc0-warning-mark',preserveColors:true,stitch:false,ops:[
    {tool:'build.primitive',args:{shape:'box',w:.02,h:.62,d:.13,color:'#39383a'},offset:[-.53,5.59,0]},
    {tool:'build.primitive',args:{shape:'box',w:.02,h:.13,d:.13,color:'#39383a'},offset:[-.53,5.13,0]},
  ]}));
  const warning=checked(build.combine({parts:[{mesh:warningBody},{mesh:warningMark}],preserveColors:true,stitch:false}));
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
  return {lamp,cone,barrier,box,plant,bin,warning,skyline};
}
