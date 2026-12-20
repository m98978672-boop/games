// Extrude opaque 16×16 sprite pixels into a single lightweight mesh. Internal
// side faces are omitted, while the exact sprite colours and silhouette remain.
export function pixelItemGeometry(rgba, size=16) {
  if(!rgba || rgba.length!==size*size*4 || !Number.isInteger(size) || size<1 || size>64) throw new RangeError('invalid sprite');
  const positions=[],colors=[],indices=[], width=.36,depth=.028,linear=x=>{x/=255;return x<=.04045?x/12.92:((x+.055)/1.055)**2.4;};
  const opaque=(x,y)=>x>=0&&x<size&&y>=0&&y<size&&rgba[(y*size+x)*4+3]>=128;
  function face(vertices,r,g,b,shade=1) {
    const base=positions.length/3;
    for(const p of vertices){positions.push(...p);colors.push(r*shade,g*shade,b*shade);}
    indices.push(base,base+1,base+2,base,base+2,base+3);
  }
  for(let y=0;y<size;y++)for(let x=0;x<size;x++) {
    if(!opaque(x,y))continue;const i=(y*size+x)*4,r=linear(rgba[i]),g=linear(rgba[i+1]),b=linear(rgba[i+2]);
    const l=(x/size-.5)*width,rr=((x+1)/size-.5)*width,t=(.5-y/size)*width,bt=(.5-(y+1)/size)*width,z=depth/2;
    face([[l,bt,z],[rr,bt,z],[rr,t,z],[l,t,z]],r,g,b);
    face([[rr,bt,-z],[l,bt,-z],[l,t,-z],[rr,t,-z]],r,g,b,.8);
    if(!opaque(x-1,y))face([[l,bt,-z],[l,bt,z],[l,t,z],[l,t,-z]],r,g,b,.75);
    if(!opaque(x+1,y))face([[rr,bt,z],[rr,bt,-z],[rr,t,-z],[rr,t,z]],r,g,b,.75);
    if(!opaque(x,y-1))face([[l,t,z],[rr,t,z],[rr,t,-z],[l,t,-z]],r,g,b,.9);
    if(!opaque(x,y+1))face([[l,bt,-z],[rr,bt,-z],[rr,bt,z],[l,bt,z]],r,g,b,.65);
  }
  return {positions,colors,indices};
}
