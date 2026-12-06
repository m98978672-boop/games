// Experimental, read-only import of simple embedded GLB triangle geometry.
// Extracts embedded base-color image and UVs; other GLB materials are not imported.
// Geometry is sealed by RatCore build.indexed, never sent to the renderer raw.
const COMPONENT_BYTES={5121:1,5123:2,5125:4,5126:4};
const TYPES={SCALAR:1,VEC2:2,VEC3:3};
export function readCityGeometry(input){
  const bytes=input instanceof Uint8Array?input:new Uint8Array(input);
  if(bytes.byteLength<20||bytes.byteLength>64*1024*1024)throw Error('GLB должен быть от 20 байт до 64 МиБ.');
  const view=new DataView(bytes.buffer,bytes.byteOffset,bytes.byteLength);
  if(view.getUint32(0,true)!==0x46546c67||view.getUint32(4,true)!==2||view.getUint32(8,true)!==bytes.byteLength)throw Error('Некорректный GLB 2.0.');
  let pos=12,json=null,bin=null;
  while(pos<bytes.byteLength){
    if(pos+8>bytes.byteLength)throw Error('Оборван заголовок блока.');
    const len=view.getUint32(pos,true),kind=view.getUint32(pos+4,true);pos+=8;
    if(len%4||pos+len>bytes.byteLength)throw Error('Некорректный блок GLB.');
    if(kind===0x4e4f534a){if(json)throw Error('Повторный JSON-блок.');json=JSON.parse(new TextDecoder().decode(bytes.subarray(pos,pos+len)));}
    if(kind===0x004e4942){if(bin)throw Error('Повторный BIN-блок.');bin=new DataView(bytes.buffer,bytes.byteOffset+pos,len);}
    pos+=len;
  }
  if(!json||!bin||json.asset?.version!=='2.0'||json.buffers?.length!==1||json.buffers[0].uri||json.buffers[0].byteLength>bin.byteLength||json.extensionsRequired?.length)throw Error('Нужен GLB со встроенным буфером без обязательных расширений.');
  // Do not silently ignore transforms, multi-object scenes, or separate materials.
  const node=json.nodes?.[0], identity=[1,0,0,0,0,1,0,0,0,0,1,0,0,0,0,1];
  const identityMatrix=!node?.matrix||(Array.isArray(node.matrix)&&node.matrix.length===16&&node.matrix.every((v,i)=>v===identity[i]));
  if(json.nodes?.length!==1||json.meshes?.length!==1||node.mesh!==0||!identityMatrix||node.rotation||node.scale||node.translation||node.children?.length||json.meshes[0].primitives?.length!==1)throw Error('Поддерживается только одна сетка без преобразований узла.');
  function accessor(id,type,componentTypes){
    const a=json.accessors?.[id],b=json.bufferViews?.[a?.bufferView],n=TYPES[type],size=COMPONENT_BYTES[a?.componentType];
    if(!a||!b||b.buffer!==0||a.sparse||a.type!==type||!componentTypes.includes(a.componentType)||!Number.isSafeInteger(a.count)||a.count<1||a.count>3_000_000)throw Error(`Неподдерживаемый accessor ${id}.`);
    const start=(b.byteOffset||0)+(a.byteOffset||0),stride=b.byteStride||n*size,end=start+(a.count-1)*stride+n*size,viewEnd=(b.byteOffset||0)+b.byteLength;
    if(![start,stride,end,viewEnd].every(Number.isSafeInteger)||start<0||stride<n*size||end>viewEnd||viewEnd>bin.byteLength)throw Error(`Некорректные границы accessor ${id}.`);
    const get=(i,c)=>{const at=start+i*stride+c*size;switch(a.componentType){case 5126:return bin.getFloat32(at,true);case 5125:return bin.getUint32(at,true);case 5123:return bin.getUint16(at,true);default:return bin.getUint8(at)}};
    return {count:a.count,get};
  }
  const primitive=json.meshes[0].primitives[0];
  if(primitive.mode!==undefined&&primitive.mode!==4)throw Error('Нужны треугольники.');
  const positions=accessor(primitive.attributes?.POSITION,'VEC3',[5126]);
  const uvs=primitive.attributes?.TEXCOORD_0===undefined?null:accessor(primitive.attributes.TEXCOORD_0,'VEC2',[5126]);
  if(uvs&&uvs.count!==positions.count)throw Error('Количество UV не соответствует вершинам.');
  const index=primitive.indices===undefined?null:accessor(primitive.indices,'SCALAR',[5121,5123,5125]);
  const indexCount=index?index.count:positions.count;if(indexCount%3||indexCount>3_000_000)throw Error('Некорректное количество треугольников.');
  const textureIndex=json.materials?.[primitive.material]?.pbrMetallicRoughness?.baseColorTexture?.index;
  const image=textureIndex===undefined?null:json.images?.[json.textures?.[textureIndex]?.source];
  let baseColorBytes=null;
  if(image){
    const b=json.bufferViews?.[image.bufferView];
    const start=b?.byteOffset||0,end=start+b?.byteLength;
    if(image.uri||!['image/png','image/jpeg'].includes(image.mimeType)||!b||b.buffer!==0||!Number.isSafeInteger(start)||!Number.isSafeInteger(end)||start<0||end>bin.byteLength||end-start>8*1024*1024)throw Error('Неподдерживаемая встроенная текстура.');
    baseColorBytes=new Uint8Array(bin.buffer,bin.byteOffset+start,end-start);
  }
  function makeChunk(sourceIndices){
    const mapping=new Map(),p=[],uv=[],idx=[];
    for(const src of sourceIndices){
      if(src>=positions.count)throw Error(`Индекс вне диапазона.`);
      let target=mapping.get(src);
      if(target===undefined){target=mapping.size;mapping.set(src,target);for(let c=0;c<3;c++){const n=positions.get(src,c);if(!Number.isFinite(n)||Math.abs(n)>10000)throw Error('Недопустимая координата.');p.push(n)}if(uvs)for(let c=0;c<2;c++){const n=uvs.get(src,c);if(!Number.isFinite(n))throw Error('Недопустимые UV.');uv.push(n)}}
      idx.push(target);
    }
    return {positions:p,indices:idx,...(uvs?{uvs:uv}:{}),stitch:false};
  }
  const sourceIndex=i=>index?index.get(i,0):i;
  function checkChunkSize(n){if(!Number.isSafeInteger(n)||n<1||n>16000)throw Error('Размер чанка вне диапазона.');}
  return {vertexCount:positions.count,triangleCount:indexCount/3,hasUV:!!uvs,baseColorBytes,
    *chunks(maxTriangles=5000){
      checkChunkSize(maxTriangles);
      for(let start=0;start<indexCount;start+=maxTriangles*3){
        const end=Math.min(start+maxTriangles*3,indexCount),src=[];
        for(let i=start;i<end;i++)src.push(sourceIndex(i));
        yield makeChunk(src);
      }
    },
    // Partition on triangle centroid without dropping or duplicating faces. Bounds
    // of each sealed mesh, not the centroid cell, are used for culling.
    *spatialChunks(maxTriangles=5000,cellSize=24){
      checkChunkSize(maxTriangles);
      if(!Number.isFinite(cellSize)||cellSize<1||cellSize>1000)throw Error('Неверный размер ячейки.');
      const buckets=new Map();
      for(let i=0;i<indexCount;i+=3){
        const a=sourceIndex(i),b=sourceIndex(i+1),c=sourceIndex(i+2);
        if(a>=positions.count||b>=positions.count||c>=positions.count)throw Error('Индекс вне диапазона.');
        const x=(positions.get(a,0)+positions.get(b,0)+positions.get(c,0))/3;
        const z=(positions.get(a,2)+positions.get(b,2)+positions.get(c,2))/3;
        if(!Number.isFinite(x)||!Number.isFinite(z)||Math.abs(x)>10000||Math.abs(z)>10000)throw Error('Недопустимая координата.');
        const key=`${Math.floor(x/cellSize)},${Math.floor(z/cellSize)}`;
        let bucket=buckets.get(key);if(!bucket)buckets.set(key,bucket=[]);bucket.push(a,b,c);
      }
      for(const bucket of buckets.values())for(let start=0;start<bucket.length;start+=maxTriangles*3)yield makeChunk(bucket.slice(start,start+maxTriangles*3));
    }
  };
}
