// Convert a small, fixed selection of saved Kenney GLBs into RatCore recipes.
// PNG atlases are sampled per triangle: colors are approximations, not UV textures.
// Usage: node polycity/tools/build-cc0-city.mjs
import {readFileSync,writeFileSync} from 'node:fs';
import {unzipSync} from '../third-party/fflate/fflate.js';
import {decodePng} from '../../ratcore/src/assets/image-decode.js';
import {pathToFileURL} from 'node:url';
const names=['city-kit-commercial/low-detail-building-a','city-kit-commercial/low-detail-building-b','city-kit-commercial/low-detail-building-n','city-kit-commercial/low-detail-building-f','city-kit-roads/road-sign-warning','city-kit-roads/light-curved','city-kit-roads/construction-cone','city-kit-roads/construction-barrier','furniture-kit/cardboardboxopen','furniture-kit/pottedplant','furniture-kit/trashcan','nature-kit/tree-default','nature-kit/tree-fat'];
const zip=unzipSync(readFileSync('source-assets/polycity-kenney/kenney-city-cc0.zip'));
export function parse(name){
  const bytes=zip[`models/${name}.glb`];if(!bytes)throw Error('Missing '+name);
  const buffer=Buffer.from(bytes);if(buffer.toString('ascii',0,4)!=='glTF'||buffer.readUInt32LE(4)!==2||buffer.readUInt32LE(8)!==buffer.length)throw Error('Bad GLB');
  let offset=12,json,bin;while(offset<buffer.length){const len=buffer.readUInt32LE(offset),kind=buffer.readUInt32LE(offset+4);offset+=8;if(offset+len>buffer.length)throw Error('Bad chunk');if(kind===0x4e4f534a)json=JSON.parse(buffer.subarray(offset,offset+len).toString('utf8'));if(kind===0x004e4942)bin=buffer.subarray(offset,offset+len);offset+=len;}
  if(!json||!bin||json.buffers?.length!==1||json.buffers[0].uri)throw Error('Unsupported buffer');
  const getView=i=>{const v=json.bufferViews[i];if(v.buffer!==0)throw Error('Unsupported view');return bin.subarray(v.byteOffset||0,(v.byteOffset||0)+v.byteLength)};
  const getAccessor=i=>{const a=json.accessors[i],v=json.bufferViews[a.bufferView],n={SCALAR:1,VEC2:2,VEC3:3,VEC4:4}[a.type],size={5121:1,5123:2,5125:4,5126:4}[a.componentType];if(!n||!size||a.sparse)throw Error('Unsupported accessor');const b=getView(a.bufferView),stride=v.byteStride||size*n,start=a.byteOffset||0,out=[];for(let k=0;k<a.count;k++){const row=[];for(let j=0;j<n;j++){const p=start+k*stride+j*size;if(p+size>b.length)throw Error('Accessor outside view');row.push(a.componentType===5126?b.readFloatLE(p):a.componentType===5125?b.readUInt32LE(p):a.componentType===5123?b.readUInt16LE(p):b.readUInt8(p));}out.push(row);}return out;};
  const images=(json.images||[]).map(i=>{if(i.mimeType!=='image/png')throw Error('Unsupported image');return decodePng(getView(i.bufferView));});
  const matmul=(a,b)=>Array.from({length:16},(_,k)=>{const c=Math.floor(k/4),r=k%4;let v=0;for(let i=0;i<4;i++)v+=a[i*4+r]*b[c*4+i];return v;});
  const identity=[1,0,0,0,0,1,0,0,0,0,1,0,0,0,0,1];
  function nodeMatrix(node){if(node.matrix)return node.matrix;const [x,y,z,w]=node.rotation||[0,0,0,1],[sx,sy,sz]=node.scale||[1,1,1],[tx,ty,tz]=node.translation||[0,0,0];return [(1-2*(y*y+z*z))*sx,2*(x*y+z*w)*sx,2*(x*z-y*w)*sx,0,2*(x*y-z*w)*sy,(1-2*(x*x+z*z))*sy,2*(y*z+x*w)*sy,0,2*(x*z+y*w)*sz,2*(y*z-x*w)*sz,(1-2*(x*x+y*y))*sz,0,tx,ty,tz,1];}
  const groups=new Map(),bounds={min:[Infinity,Infinity,Infinity],max:[-Infinity,-Infinity,-Infinity]};let triangles=0;
  const visit=(nodeIndex,parent)=>{const node=json.nodes[nodeIndex],m=matmul(parent,nodeMatrix(node));if(node.mesh!=null){for(const prim of json.meshes[node.mesh].primitives){if(prim.mode!==undefined&&prim.mode!==4)throw Error('Only triangles supported');const pos=getAccessor(prim.attributes.POSITION),uv=prim.attributes.TEXCOORD_0==null?null:getAccessor(prim.attributes.TEXCOORD_0),idx=prim.indices==null?pos.map((_,i)=>[i]):getAccessor(prim.indices);const material=json.materials?.[prim.material]?.pbrMetallicRoughness||{},factor=material.baseColorFactor||[1,1,1,1],texture=material.baseColorTexture?.index,image=texture==null?null:images[json.textures[texture].source];
    const positions=pos.map(([x,y,z])=>[m[0]*x+m[4]*y+m[8]*z+m[12],m[1]*x+m[5]*y+m[9]*z+m[13],m[2]*x+m[6]*y+m[10]*z+m[14]]);
    const determinant=m[0]*(m[5]*m[10]-m[6]*m[9])-m[4]*(m[1]*m[10]-m[2]*m[9])+m[8]*(m[1]*m[6]-m[2]*m[5]);
    for(let k=0;k<idx.length;k+=3){let ids=idx.slice(k,k+3).map(x=>x[0]);if(ids.length<3||ids.some(i=>!positions[i]))throw Error('Bad triangle');if(determinant<0)[ids[1],ids[2]]=[ids[2],ids[1]];const [a,b,c]=ids.map(i=>positions[i]),u=b.map((v,i)=>v-a[i]),v=c.map((v,i)=>v-a[i]);if(Math.hypot(u[1]*v[2]-u[2]*v[1],u[2]*v[0]-u[0]*v[2],u[0]*v[1]-u[1]*v[0])<1e-10)continue;
      let rgb=factor.slice(0,3).map(x=>x*255);if(image&&uv){const at=ids.map(i=>uv[i]),x=Math.max(0,Math.min(image.width-1,Math.floor((at[0][0]+at[1][0]+at[2][0])/3*image.width))),y=Math.max(0,Math.min(image.height-1,Math.floor((at[0][1]+at[1][1]+at[2][1])/3*image.height)));const p=image.pixels[y*image.width+x];rgb=rgb.map((n,i)=>n*((p>>>(8*i))&255)/255);}
      const color='#'+rgb.map(n=>Math.max(0,Math.min(255,Math.round(n/8)*8)).toString(16).padStart(2,'0')).join('');if(!groups.has(color))groups.set(color,{positions:[],indices:[]});const group=groups.get(color);for(const point of [a,b,c]){group.indices.push(group.positions.length/3);group.positions.push(...point);for(let i=0;i<3;i++){bounds.min[i]=Math.min(bounds.min[i],point[i]);bounds.max[i]=Math.max(bounds.max[i],point[i]);}}triangles++;
    }
  }}for(const child of node.children||[])visit(child,m);};
  for(const n of json.scenes[json.scene||0].nodes)visit(n,identity);
  const width=bounds.max[0]-bounds.min[0];if(!triangles||width<=0)throw Error('No geometry');
  const ops=[...groups].map(([color,g])=>({tool:'build.indexed',args:{positions:g.positions.map((n,i)=>Number(((n-(i%3===0?(bounds.max[0]+bounds.min[0])/2:i%3===1?bounds.min[1]:(name==='city-kit-roads/light-curved'?0:(bounds.max[2]+bounds.min[2])/2)))/width).toFixed(8))),indices:g.indices,color,stitch:false}}));
  return {name,ops,triangles,width:1,height:(bounds.max[1]-bounds.min[1])/width,depth:(bounds.max[2]-bounds.min[2])/width,source:'Kenney CC0',colorApproximation:'sampled atlas per triangle'};
}
if(import.meta.url===pathToFileURL(process.argv[1]).href){
const models=Object.fromEntries(names.map(n=>[n,parse(n)]));
writeFileSync('polycity/cc0-city-data.js','// Generated by tools/build-cc0-city.mjs; source: Kenney CC0.\nexport const CC0_CITY_MODELS = '+JSON.stringify(models)+';\n');
for(const [n,m] of Object.entries(models))console.log(n,m.triangles,'colors',m.ops.length,'h',m.height.toFixed(2),'d',m.depth.toFixed(2));
}
