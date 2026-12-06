// Hand-measured additions over the supplied, unchanged city mesh. Coordinates
// are world X, north (-GLB Z), height. These are not an automatic rebuild.
export const BRIDGE_DECK=Object.freeze({minX:-11,maxX:24,minY:88.5,maxY:91.5,height:6.5});
export const BUILDING=Object.freeze({minX:-50.4,maxX:-36.5,minY:12.5,maxY:23.6,bottom:10.5,top:18.7});
export const BUILDING_COLLIDER=Object.freeze({minX:BUILDING.minX-.1,maxX:BUILDING.maxX+.1,minY:BUILDING.minY-.1,maxY:BUILDING.maxY+.1,bottom:BUILDING.bottom,top:BUILDING.top+.22});

// The neighboring low-rise was measured independently. It remains a manual
// approximate reconstruction, not an automatically recovered GLB object.
export const SECOND_BUILDING=Object.freeze({minX:-50,maxX:-36.3,minY:-4.7,maxY:6.7,bottom:10.7,top:18.4});
export const SECOND_COLLIDER=Object.freeze({minX:SECOND_BUILDING.minX-.1,maxX:SECOND_BUILDING.maxX+.1,minY:SECOND_BUILDING.minY-.1,maxY:SECOND_BUILDING.maxY+.1,bottom:SECOND_BUILDING.bottom,top:SECOND_BUILDING.top+.22});
export const BUILDING_REGIONS=Object.freeze([
 Object.freeze({id:'north',box:BUILDING}),Object.freeze({id:'south',box:SECOND_BUILDING})
]);

export function bridgeDetails(){
  const b=BRIDGE_DECK, x=(b.minX+b.maxX)/2,y=(b.minY+b.maxY)/2,ops=[];
  const box=(w,h,d,color,offset)=>ops.push({tool:'build.primitive',args:{shape:'box',w,h,d,color},offset});
  // A narrow raised wearing surface fits within the measured original deck;
  // ends and historic parapets remain untouched.
  box(b.maxX-b.minX,.08,b.maxY-b.minY,'#4b5050',[0,0,0]);
  for(let px=-9;px<=22;px+=4)box(1.8,.014,.11,'#e6dfb8',[px-x,.083,0]);
  for(const dz of [-1.25,1.25])box(b.maxX-b.minX-.4,.014,.075,'#d9d4bf',[0,.083,dz]);
  return {id:'city-detail-bridge',x,y,h:b.height-.08,ops};
}
// Short measured overlays; heights follow the original approaches. They stop
// before irregular obstacles and do not claim to repair the connecting streets.
export const BRIDGE_APPROACHES=Object.freeze([
  Object.freeze({id:'city-approach-west',points:Object.freeze([[-21.5,9.55],[-20,8.75],[-19,8.25],[-18,7.85],[-17,7.3],[-16,6.85],[-15.5,6.65],[-15,6.5],[-11,6.5]].map(Object.freeze))}),
  Object.freeze({id:'city-approach-east',points:Object.freeze([[24,6.5],[25.5,6.56],[26,6.68],[27,7.68],[28,8.68],[28.5,8.98],[29,9.48],[30,10.5],[30.5,10.75],[31,10.92]].map(Object.freeze))})
]);
export function approachRamps(){return BRIDGE_APPROACHES.flatMap(({points})=>points.slice(1).map(([x,h],i)=>({minX:points[i][0],maxX:x,minY:88.5,maxY:91.5,startHeight:points[i][1],endHeight:h})));}
// Closed thin prisms are submitted as recipes through RatCore. The same
// endpoints also define the collision surfaces; the lines sit above them.
function slopedPrism(x0,x1,h0,h1,z0,z1,thickness,color){
 const positions=[x0,h0,z0,x0,h0,z1,x1,h1,z1,x1,h1,z0,x0,h0-thickness,z0,x0,h0-thickness,z1,x1,h1-thickness,z1,x1,h1-thickness,z0];
 const indices=[0,1,2,0,2,3, 4,6,5,4,7,6, 0,4,5,0,5,1, 3,2,6,3,6,7, 0,3,7,0,7,4, 1,5,6,1,6,2];
 return {tool:'build.indexed',args:{positions,indices,color,stitch:false}};
}
export function bridgeApproachDetails(){
 return BRIDGE_APPROACHES.map(({id,points})=>{
  const ops=[];
  for(let i=1;i<points.length;i++){
   const [x0,h0]=points[i-1],[x1,h1]=points[i];
   ops.push(slopedPrism(x0,x1,h0,h1,-1.5,1.5,.08,'#4b5050'));
   for(const z of [-1.25,1.25])ops.push(slopedPrism(x0,x1,h0+.014,h1+.014,z-.0375,z+.0375,.014,'#d9d4bf'));
   // Continue the bridge's 1.8 m dashes with the same 4 m spacing;
   // clipping at slope joints preserves the continuous height profile.
   for(let center=-25;center<=31;center+=4){
    const a=Math.max(x0,center-.9),b=Math.min(x1,center+.9);if(b-a<.001)continue;
    const t0=(a-x0)/(x1-x0),t1=(b-x0)/(x1-x0);
    ops.push(slopedPrism(a,b,h0+(h1-h0)*t0+.014,h0+(h1-h0)*t1+.014,-.055,.055,.014,'#e6dfb8'));
   }
  }
  return {id,x:0,y:90,h:0,ops};
 });
}
export function buildingDetails(){
  const b=BUILDING,x=(b.minX+b.maxX)/2,y=(b.minY+b.maxY)/2,w=b.maxX-b.minX,d=b.maxY-b.minY,height=b.top-b.bottom,ops=[];
  const box=(w,h,d,color,offset)=>ops.push({tool:'build.primitive',args:{shape:'box',w,h,d,color},offset});
  // Opaque replacement encloses the fuzzy building including roof bumps.
  // The imported GLB is untouched; a conservative interior fragment can be
  // hidden at render time, and boundary triangles remain with the city.
  box(w,height,d,'#b3a895',[0,0,0]);
  box(w+.18,.22,d+.18,'#555c5c',[0,height,0]);
  box(w+.12,.16,d+.12,'#807b70',[0,3.85,0]);
  // Framed windows are built as separate, slightly offset sealed surfaces.
  for(const sign of [-1,1])for(const py of [1.15,5.05])for(const px of [-5,-3,-1,1,3,5]){
    box(1.45,2.2,.08,'#736e64',[px,py-.1,sign*(d/2+.035)]);
    box(1.25,2,.03,'#435d65',[px,py,sign*(d/2+.09)]);
  }
  for(const sign of [-1,1])for(const py of [1.15,5.05])for(const z of [-4,-2,0,2,4]){
    box(.08,2.2,1.45,'#736e64',[sign*(w/2+.035),py-.1,z]);
    box(.03,2,1.25,'#435d65',[sign*(w/2+.09),py,z]);
  }
  // Roof equipment makes the large flat roof readable at a distance.
  box(2.8,.55,1.5,'#7a7e79',[-3,height+.22,-1.5]);
  box(1.8,.8,1.4,'#747a76',[2,height+.22,1.2]);
  // Entrance panel on the south-facing facade; visual only, not an interior.
  box(1.55,2.5,.09,'#2c3939',[0,0,d/2+.04]);
  box(2.1,.14,.65,'#77786e',[0,2.55,d/2+.26]);
  return {id:'city-detail-building',x,y,h:b.bottom,ops};
}

export function secondBuildingDetails(){
  const b=SECOND_BUILDING,x=(b.minX+b.maxX)/2,y=(b.minY+b.maxY)/2,w=b.maxX-b.minX,d=b.maxY-b.minY,height=b.top-b.bottom,ops=[];
  const box=(w,h,d,color,offset)=>ops.push({tool:'build.primitive',args:{shape:'box',w,h,d,color},offset});
  box(w,height,d,'#bcae98',[0,0,0]);
  box(w+.18,.24,d+.18,'#5f6461',[0,height,0]);
  box(w+.08,.18,d+.08,'#8b7a68',[0,3.8,0]);
  for(const sign of [-1,1])for(const py of [1.05,4.65])for(const px of [-5,-3,-1,1,3,5]){
    box(1.45,2.15,.08,'#897766',[px,py-.1,sign*(d/2+.035)]);
    box(1.25,1.95,.03,'#49616a',[px,py,sign*(d/2+.09)]);
  }
  for(const sign of [-1,1])for(const py of [1.05,4.65])for(const z of [-4,-2,0,2,4]){
    box(.08,2.15,1.45,'#897766',[sign*(w/2+.035),py-.1,z]);
    box(.03,1.95,1.25,'#49616a',[sign*(w/2+.09),py,z]);
  }
  box(1.6,2.5,.09,'#344146',[0,0,d/2+.04]);
  box(2.2,.15,.65,'#7c7062',[0,2.58,d/2+.26]);
  box(2.1,.58,1.5,'#858783',[-3,height+.24,-1.7]);
  box(1.4,.68,1.4,'#7e817c',[2.4,height+.24,1]);
  return {id:'city-detail-building-south',x,y,h:b.bottom,ops};
}
