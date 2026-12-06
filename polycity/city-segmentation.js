// Conservative triangle partition for the baked city. Only triangles whose
// three vertices are inside the reviewed region are separated; crossing
// triangles remain in the city. No interpolation, clipping or geometry repair.
function validateBox(box){
 if(!box||![box.minX,box.maxX,box.minY,box.maxY,box.bottom,box.top].every(Number.isFinite)||box.minX>=box.maxX||box.minY>=box.maxY||box.bottom>=box.top)throw Error('Неверные границы выделения.');
}
export function partitionCityChunk(chunk,box){
 const {positions:p,indices:ix,uvs}=chunk;validateBox(box);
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

// Disjoint reviewed boxes only. Sequential partitioning keeps each source
// triangle in exactly one output; overlapping boxes are rejected, not guessed.
export function partitionCityRegions(chunk,regions){
 if(!Array.isArray(regions))throw Error('Неверный список областей.');
 const ids=new Set();
 for(let i=0;i<regions.length;i++){
  const {id,box}=regions[i];validateBox(box);if(typeof id!=='string'||!id||ids.has(id))throw Error('Неверное имя области.');ids.add(id);
  for(let j=0;j<i;j++){const b=regions[j].box;if(box.minX<=b.maxX&&box.maxX>=b.minX&&box.minY<=b.maxY&&box.maxY>=b.minY&&box.bottom<=b.top&&box.top>=b.bottom)throw Error('Области выделения пересекаются.');}
 }
 let city=chunk;const objects=[],crossings={};
 for(const {id,box} of regions){if(!city){crossings[id]=0;continue;}const part=partitionCityChunk(city,box);city=part.city;crossings[id]=part.crossing;if(part.object)objects.push({id,chunk:part.object});}
 return {city,objects,crossings};
}
