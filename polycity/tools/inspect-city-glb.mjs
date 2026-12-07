// Read-only structural inspection for an externally supplied GLB, not an importer.
// Usage: node polycity/tools/inspect-city-glb.mjs path/to/file.glb
import {readFileSync} from 'node:fs';
import {createHash} from 'node:crypto';
import {pathToFileURL} from 'node:url';

export function inspectGlb(buf) {
  if (!Buffer.isBuffer(buf) || buf.length < 20 || buf.toString('ascii',0,4)!=='glTF' || buf.readUInt32LE(4)!==2 || buf.readUInt32LE(8)!==buf.length) throw Error('Некорректный заголовок GLB 2.0.');
  let cursor=12,json=null,bin=null;
  while(cursor<buf.length){
    if(cursor+8>buf.length)throw Error('Оборван заголовок блока.');
    const len=buf.readUInt32LE(cursor),type=buf.readUInt32LE(cursor+4);cursor+=8;
    if(len%4||cursor+len>buf.length)throw Error('Некорректная длина блока GLB.');
    if(type===0x4e4f534a){if(json)throw Error('Повторный JSON-блок.');json=JSON.parse(buf.subarray(cursor,cursor+len).toString('utf8'));}
    if(type===0x004e4942){if(bin)throw Error('Повторный BIN-блок.');bin=buf.subarray(cursor,cursor+len);}
    cursor+=len;
  }
  if(!json||!bin||json.asset?.version!=='2.0'||json.buffers?.length!==1||json.buffers[0].uri||json.buffers[0].byteLength>bin.length)throw Error('Поддерживается GLB 2.0 с одним встроенным буфером.');
  const types={SCALAR:1,VEC2:2,VEC3:3,VEC4:4},sizes={5121:1,5123:2,5125:4,5126:4};
  function accessor(id,expected){
    const a=json.accessors?.[id],v=json.bufferViews?.[a?.bufferView];
    if(!a||!v||v.buffer!==0||a.sparse||a.type!==expected||!sizes[a.componentType]||!Number.isSafeInteger(a.count)||a.count<0)throw Error(`Неподдерживаемый accessor ${id}.`);
    const n=types[a.type],size=sizes[a.componentType],stride=v.byteStride||n*size,start=(v.byteOffset||0)+(a.byteOffset||0),end=start+(a.count?((a.count-1)*stride+n*size):0),vEnd=(v.byteOffset||0)+v.byteLength;
    if(stride<n*size||start<0||end>vEnd||vEnd>bin.length)throw Error(`Accessor ${id} выходит за пределы буфера.`);
    const read=(i,c)=>{const o=start+i*stride+c*size;return a.componentType===5126?bin.readFloatLE(o):a.componentType===5125?bin.readUInt32LE(o):a.componentType===5123?bin.readUInt16LE(o):bin.readUInt8(o)};
    return {count:a.count,read,componentType:a.componentType};
  }
  let triangles=0,vertices=0,invalidIndices=0,degenerate=0,nonFinite=0;
  const bounds={min:[Infinity,Infinity,Infinity],max:[-Infinity,-Infinity,-Infinity]};
  for(const mesh of json.meshes||[])for(const prim of mesh.primitives||[]){
    if(prim.mode!==undefined&&prim.mode!==4)throw Error('Поддерживается только треугольная сетка.');
    const p=accessor(prim.attributes?.POSITION,'VEC3'),idx=prim.indices===undefined?null:accessor(prim.indices,'SCALAR');
    if(p.componentType!==5126 || idx&&![5121,5123,5125].includes(idx.componentType))throw Error('Неподдерживаемый тип координат или индексов.');
    vertices+=p.count;const count=idx?idx.count:p.count;if(count%3)throw Error('Число индексов не кратно трём.');triangles+=count/3;
    for(let i=0;i<p.count;i++)for(let c=0;c<3;c++){const x=p.read(i,c);if(!Number.isFinite(x)){nonFinite++;continue;}bounds.min[c]=Math.min(bounds.min[c],x);bounds.max[c]=Math.max(bounds.max[c],x);}
    for(let i=0;i<count;i+=3){const a=idx?idx.read(i,0):i,b=idx?idx.read(i+1,0):i+1,c=idx?idx.read(i+2,0):i+2;
      if(a>=p.count||b>=p.count||c>=p.count){invalidIndices++;continue;}
      const x1=p.read(b,0)-p.read(a,0),y1=p.read(b,1)-p.read(a,1),z1=p.read(b,2)-p.read(a,2),x2=p.read(c,0)-p.read(a,0),y2=p.read(c,1)-p.read(a,1),z2=p.read(c,2)-p.read(a,2);
      if(Math.hypot(y1*z2-z1*y2,z1*x2-x1*z2,x1*y2-y1*x2)<1e-12)degenerate++;
    }
  }
  return {sha256:createHash('sha256').update(buf).digest('hex'),bytes:buf.length,generator:json.asset.generator||null,scenes:json.scenes?.length||0,nodes:json.nodes?.length||0,meshes:json.meshes?.length||0,primitives:(json.meshes||[]).reduce((n,m)=>n+(m.primitives?.length||0),0),materials:json.materials?.length||0,images:(json.images||[]).map(i=>({type:i.mimeType||null,embedded:i.bufferView!==undefined,external:!!i.uri})),animations:json.animations?.length||0,skins:json.skins?.length||0,vertices,triangles,invalidIndices,degenerate,nonFinite,bounds};
}
if(process.argv[1] && import.meta.url===pathToFileURL(process.argv[1]).href){try{if(!process.argv[2])throw Error('Укажи путь к GLB.');console.log(JSON.stringify(inspectGlb(readFileSync(process.argv[2])),null,2));}catch(e){console.error(e.message);process.exitCode=1;}}
