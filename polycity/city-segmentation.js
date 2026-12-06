// Conservative triangle partition for the baked city. Only triangles whose
// three vertices are inside the reviewed region are separated; crossing
// triangles remain in the city. No interpolation, clipping or geometry repair.
export function partitionCityChunk(chunk,box){
 const {positions:p,indices:ix,uvs}=chunk;
 if(!box||![box.minX,box.maxX,box.minY,box.maxY,box.bottom,box.top].every(Number.isFinite)||box.minX>=box.maxX||box.minY>=box.maxY||box.bottom>=box.top)throw Error('Неверные границы выделения.');
 function inside(index){const i=index*3,x=p[i],h=p[i+1],y=-p[i+2];return x>=box.minX&&x<=box.maxX&&y>=box.minY&&y<=box.maxY&&h>=box.bottom&&h<=box.top;}
 const city=[],object=[];let crossing=0;
 for(let i=0;i<ix.length;i+=3){const a=ix[i],b=ix[i+1],c=ix[i+2],n=Number(inside(a))+Number(inside(b))+Number(inside(c));const target=n===3?object:city;target.push(a,b,c);if(n>0&&n<3)crossing++;}
 if(!object.length)return {city:chunk,object:null,crossing};
 function extract(list){
  if(!list.length)return null;
  const remap=new Map(),positions=[],indices=[],uv=[];
  for(const src of list){let dst=remap.get(src);if(dst===undefined){dst=remap.size;remap.set(src,dst);positions.push(p[src*3],p[src*3+1],p[src*3+2]);if(uvs)uv.push(uvs[src*2],uvs[src*2+1]);}indices.push(dst);}
  return {positions,indices,...(uvs?{uvs:uv}:{}),stitch:false,color:chunk.color};
 }
 return {city:extract(city),object:extract(object),crossing};
}
