// Local OBJ -> RatCore recipe. This code never fetches or persists model files.
// Textures, vertex normals and animation are intentionally not imported.
export const MODEL_LIMITS=Object.freeze({bytes:4*1024*1024,vertices:60000,triangles:12000,materials:32,faceVertices:64});
export function parseMtl(text=''){
  const result=Object.create(null);let current='';
  for(const line of text.split(/\r?\n/)){
    const [kind,...rest]=line.trim().split(/\s+/);
    if(kind==='newmtl')current=rest.join(' ');
    if(kind==='Kd'&&current&&rest.length>=3){
      const rgb=rest.slice(0,3).map(Number);
      if(rgb.every(Number.isFinite))result[current]='#'+rgb.map(v=>Math.round(Math.max(0,Math.min(1,v))*255).toString(16).padStart(2,'0')).join('');
    }
  }
  return result;
}
export function objCarRecipe(text,mtl='',{up='y',reverse=false}={}){
  if(typeof text!=='string'||!text.trim())throw Error('OBJ пустой. Выбери файл модели .obj.');
  if(text.length>MODEL_LIMITS.bytes || mtl.length>MODEL_LIMITS.bytes)throw Error('Файл слишком большой: максимум 4 МБ.');
  if(up!=='y'&&up!=='z')throw Error('Неизвестное направление вертикальной оси.');
  const vertices=[],rawGroups=new Map(),palette=parseMtl(mtl);let material='',triangles=0;
  for(const line of text.split(/\r?\n/)){
    const clean=line.split('#',1)[0].trim();if(!clean)continue;
    const [kind,...args]=clean.split(/\s+/);
    if(kind==='v'){
      const p=args.slice(0,3).map(Number);
      if(p.length!==3||!p.every(Number.isFinite))throw Error('Некорректная вершина в OBJ.');
      vertices.push(up==='z'?[p[0],p[2],-p[1]]:p);
      if(vertices.length>MODEL_LIMITS.vertices)throw Error('Слишком много вершин для браузера.');
    }else if(kind==='usemtl')material=args.join(' ');
    else if(kind==='f'){
      if(args.length<3||args.length>MODEL_LIMITS.faceVertices)throw Error('Некорректная грань OBJ.');
      const face=args.map(ref=>{
        const token=ref.split('/')[0];if(!/^-?\d+$/.test(token))throw Error('Некорректный индекс грани OBJ.');
        const n=Number(token),i=n<0?vertices.length+n:n-1;
        if(!Number.isSafeInteger(n)||n===0||i<0||i>=vertices.length)throw Error('Индекс грани за пределами OBJ.');
        return i;
      });
      if(!rawGroups.has(material))rawGroups.set(material,[]);
      if(rawGroups.size>MODEL_LIMITS.materials)throw Error('Слишком много материалов: максимум 32.');
      const group=rawGroups.get(material);
      for(let i=1;i+1<face.length;i++){group.push(face[0],face[i],face[i+1]);if(++triangles>MODEL_LIMITS.triangles)throw Error('Слишком много полигонов: максимум 12 000 треугольников.');}
    }
  }
  if(!triangles)throw Error('В OBJ не найдены грани автомобиля.');
  const used=new Set([...rawGroups.values()].flat()),bounds={min:[Infinity,Infinity,Infinity],max:[-Infinity,-Infinity,-Infinity]};
  for(const i of used)for(let k=0;k<3;k++){bounds.min[k]=Math.min(bounds.min[k],vertices[i][k]);bounds.max[k]=Math.max(bounds.max[k],vertices[i][k]);}
  const span=bounds.max.map((v,k)=>v-bounds.min[k]);
  if(span.some(n=>!Number.isFinite(n)||n<1e-6))throw Error('Модель слишком плоская или некорректна. Попробуй другую модель.');
  // Make the longest horizontal axis the car's longitudinal axis.
  const sideways=span[0]>span[2],width=sideways?span[2]:span[0],length=sideways?span[0]:span[2];
  const scale=Math.min(1.72/width,1.7/span[1],3.35/length);
  const transform=i=>{
    const v=vertices[i],x=(v[0]-(bounds.min[0]+bounds.max[0])/2)*scale,y=(v[1]-bounds.min[1])*scale,z=(v[2]-(bounds.min[2]+bounds.max[2])/2)*scale;
    let a=sideways?-z:x,b=sideways?x:z;if(reverse){a=-a;b=-b;}return [a,y,b];
  };
  let dropped=0;const ops=[];
  for(const [name,indices] of rawGroups){
    const positions=[],out=[],map=new Map();
    const idx=i=>{if(!map.has(i)){map.set(i,positions.length/3);positions.push(...transform(i));}return map.get(i);};
    for(let j=0;j<indices.length;j+=3){
      const [a,b,c]=indices.slice(j,j+3).map(transform),u=b.map((x,k)=>x-a[k]),v=c.map((x,k)=>x-a[k]);
      if(Math.hypot(u[1]*v[2]-u[2]*v[1],u[2]*v[0]-u[0]*v[2],u[0]*v[1]-u[1]*v[0])<1e-12){dropped++;continue;}
      out.push(...indices.slice(j,j+3).map(idx));
    }
    if(out.length)ops.push({tool:'build.indexed',args:{positions,indices:out,color:palette[name]||'#a5a6a0',stitch:false}});
  }
  if(!ops.length)throw Error('Модель содержит только вырожденные грани.');
  return {ops,triangles:triangles-dropped,dropped,sideways};
}
