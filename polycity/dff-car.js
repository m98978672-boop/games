// Decode local/native RenderWare geometry into an OBJ/MTL intermediate. The
// resulting mesh is still validated and built through RatCore. Texture dictionaries,
// animation and the original vehicle physics are not imported.
import DFFReader from './third-party/dff-reader/Reader.js';
import {MODEL_LIMITS} from './local-car-import.js';
const LIMIT=MODEL_LIMITS;
const frameName=f=>String(f?.RWExtension?.CHUNK_FRAME||'');
export function dffCarToObj(buffer){
  if(!(buffer instanceof ArrayBuffer)||buffer.byteLength<12||buffer.byteLength>LIMIT.bytes)throw Error('Неверный размер DFF (максимум 4 МБ).');
  const d=new DFFReader().parse(buffer),frames=d?.RWFrameList,geoms=d?.RWGeometryList,atomics=d?.RWAtomicList;
  if(!Array.isArray(frames)||!Array.isArray(geoms)||!Array.isArray(atomics)||!atomics.length)throw Error('В DFF не найдена геометрия машины.');
  const transform=(p,frameIndex,parentOverride)=>{
    let [x,y,z]=[p.x,p.y,p.z],index=frameIndex,visited=new Set();
    while(index>=0){
      if(!Number.isInteger(index)||index>=frames.length||visited.has(index)||visited.size>128)throw Error('Неверная иерархия DFF.');
      visited.add(index);const f=frames[index]?.RWFrame,m=f?.rotationMatrix,t=f?.position;
      if(!m||m.length!==9||!t||t.length!==3||![...m,...t,x,y,z].every(Number.isFinite))throw Error('Некорректная матрица DFF.');
      [x,y,z]=[m[0]*x+m[3]*y+m[6]*z+t[0],m[1]*x+m[4]*y+m[7]*z+t[1],m[2]*x+m[5]*y+m[8]*z+t[2]];
      index=parentOverride?.has(index)?parentOverride.get(index):f.parentIndex;
    }
    if(![x,y,z].every(Number.isFinite))throw Error('Некорректные координаты DFF.');return [x,y,z];
  };
  const wheelFrames=frames.map((f,i)=>({i,name:frameName(f)})).filter(f=>/^wheel_(?:lf|rf|lb|rb|lr|rr)_dummy$/i.test(f.name));
  const colors=new Map(),lines=[],parts=[];let offset=0,triangleCount=0,vertexCount=0;
  const getColor=mat=>{
    const data=mat?.RWMaterial||{},c=data.color||{},texture=String(data.RWTexture?.name||'').toLowerCase();
    let rgb=[c.r,c.g,c.b].map(n=>Number.isFinite(n)?Math.max(0,Math.min(255,n)):165);
    // Without TXD textures, approximate common tyre/glass and paint markers.
    if(/tyre|tire/.test(texture))rgb=[48,52,54];
    else if(c.a<200 && c.r>180 && c.g>180 && c.b>180)rgb=[62,82,88];
    else if(c.r===60 && c.g===255 && c.b===0)rgb=[175,73,57];
    const key=rgb.map(Math.round).join(',');if(!colors.has(key)){if(colors.size>=LIMIT.materials)throw Error('В DFF больше 32 различных цветов.');colors.set(key,`m${colors.size}`);}return colors.get(key);
  };
  for(const a of atomics){
    if(!a||!Number.isInteger(a.frameIndex)||!Number.isInteger(a.geometryIndex)||!frames[a.frameIndex]||!geoms[a.geometryIndex])throw Error('Неверная ссылка на геометрию DFF.');
    const name=frameName(frames[a.frameIndex]);
    if(/(?:_dam|_vlo|_lod)(?:_|$)/i.test(name))continue;
    const geom=geoms[a.geometryIndex],verts=geom.morphTargets?.[0]?.vertices,tris=geom.triangles;
    if(!Array.isArray(verts)||!Array.isArray(tris))throw Error('Формат геометрии DFF не поддерживается.');
    let parents=[null];const parent=frames[a.frameIndex].RWFrame?.parentIndex;
    if(/^wheel$/i.test(name)&&wheelFrames.length>1&&wheelFrames.some(f=>f.i===parent))parents=wheelFrames.map(w=>new Map([[a.frameIndex,w.i]]));
    for(const override of parents){
      vertexCount+=verts.length;triangleCount+=tris.length;
      if(vertexCount>LIMIT.vertices||triangleCount>LIMIT.triangles)throw Error('DFF слишком сложный для игры.');
      for(const v of verts){const p=transform(v,a.frameIndex,override);lines.push(`v ${p[0]} ${p[1]} ${p[2]}`);}
      const byMat=new Map();
      for(const tri of tris){
        const ids=[tri.vertex1,tri.vertex2,tri.vertex3];if(ids.some(i=>!Number.isInteger(i)||i<0||i>=verts.length))throw Error('Неверный индекс DFF.');
        const color=getColor(geom.RWMaterialList?.[tri.materialId]);if(!byMat.has(color))byMat.set(color,[]);
        byMat.get(color).push(`f ${ids.map(i=>offset+i+1).join(' ')}`);
      }
      for(const [mat,faces] of byMat)parts.push(`usemtl ${mat}\n${faces.join('\n')}`);
      offset+=verts.length;
    }
  }
  if(!triangleCount)throw Error('В DFF нет подходящих граней.');
  const mtl=[...colors].map(([key,name])=>`newmtl ${name}\nKd ${key.split(',').map(n=>Number(n)/255).join(' ')}`).join('\n');
  return {obj:`${lines.join('\n')}\n${parts.join('\n')}\n`,mtl,triangles:triangleCount};
}
