// Hand-measured additions over the supplied, unchanged city mesh. Coordinates
// are world X, north (-GLB Z), height. These are not an automatic rebuild.
export const BRIDGE_DECK=Object.freeze({minX:-11,maxX:24,minY:88.5,maxY:91.5,height:6.5});
export const BUILDING=Object.freeze({minX:-50.4,maxX:-36.5,minY:12.5,maxY:23.6,bottom:10.5,top:18.7});
export const BUILDING_COLLIDER=Object.freeze({minX:BUILDING.minX-.1,maxX:BUILDING.maxX+.1,minY:BUILDING.minY-.1,maxY:BUILDING.maxY+.1,bottom:BUILDING.bottom,top:BUILDING.top+.22});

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
export function buildingDetails(){
  const b=BUILDING,x=(b.minX+b.maxX)/2,y=(b.minY+b.maxY)/2,w=b.maxX-b.minX,d=b.maxY-b.minY,height=b.top-b.bottom,ops=[];
  const box=(w,h,d,color,offset)=>ops.push({tool:'build.primitive',args:{shape:'box',w,h,d,color},offset});
  // Opaque shell encloses the existing fuzzy building, including roof bumps.
  // The imported mesh is untouched and remains under this replacement shell.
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
