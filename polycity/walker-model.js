// Kenney Mini Characters (CC0): bounded reader and CPU baking of its original
// rigid-skin animation into number arrays passed to RatCore.build.indexed.
const sizes={SCALAR:1,VEC2:2,VEC3:3,VEC4:4,MAT4:16};
const components={5121:[1,'getUint8'],5123:[2,'getUint16'],5126:[4,'getFloat32']};
const identity=()=>[1,0,0,0,0,1,0,0,0,0,1,0,0,0,0,1];
function multiply(a,b){const r=Array(16).fill(0);for(let c=0;c<4;c++)for(let row=0;row<4;row++)for(let k=0;k<4;k++)r[c*4+row]+=a[k*4+row]*b[c*4+k];return r;}
function transform(m,p){const [x,y,z]=p;return [m[0]*x+m[4]*y+m[8]*z+m[12],m[1]*x+m[5]*y+m[9]*z+m[13],m[2]*x+m[6]*y+m[10]*z+m[14]];}
function trs(t,q,s){const [x,y,z,w]=q,[sx,sy,sz]=s;return [(1-2*(y*y+z*z))*sx,2*(x*y+z*w)*sx,2*(x*z-y*w)*sx,0,2*(x*y-z*w)*sy,(1-2*(x*x+z*z))*sy,2*(y*z+x*w)*sy,0,2*(x*z+y*w)*sz,2*(y*z-x*w)*sz,(1-2*(x*x+y*y))*sz,0,t[0],t[1],t[2],1];}
function slerp(a,b,t){let dot=a.reduce((v,x,i)=>v+x*b[i],0),target=b;if(dot<0){dot=-dot;target=b.map(x=>-x)}let out;if(dot>.9995)out=a.map((x,i)=>x+(target[i]-x)*t);else{const theta=Math.acos(Math.max(-1,Math.min(1,dot))),sin=Math.sin(theta);out=a.map((x,i)=>(x*Math.sin((1-t)*theta)+target[i]*Math.sin(t*theta))/sin)}const len=Math.hypot(...out)||1;return out.map(v=>v/len);}
export function readWalker(input){
 const bytes=input instanceof Uint8Array?input:new Uint8Array(input);if(bytes.byteLength<28||bytes.byteLength>200000)throw Error('Неверный размер модели персонажа.');
 const v=new DataView(bytes.buffer,bytes.byteOffset,bytes.byteLength);if(v.getUint32(0,true)!==0x46546c67||v.getUint32(4,true)!==2||v.getUint32(8,true)!==bytes.length)throw Error('Неверный GLB персонажа.');
 const n=v.getUint32(12,true);if(n%4||v.getUint32(16,true)!==0x4e4f534a||20+n+8>bytes.length)throw Error('Нет JSON персонажа.');
 const j=JSON.parse(new TextDecoder().decode(bytes.subarray(20,20+n))),start=28+n,binLength=v.getUint32(20+n,true);
 if(v.getUint32(24+n,true)!==0x004e4942||start+binLength!==bytes.length||j.nodes?.length!==10||j.meshes?.length!==2||j.skins?.length!==2)throw Error('Неподдерживаемый персонаж.');
 function read(id,expected){
  const a=j.accessors?.[id],bv=j.bufferViews?.[a?.bufferView],spec=components[a?.componentType],num=sizes[a?.type];
  if(!a||!bv||bv.buffer!==0||a.sparse||a.type!==expected||!spec||!num||!Number.isSafeInteger(a.count)||a.count<1||a.count>5000)throw Error('Неподдерживаемый атрибут персонажа.');
  const [size,method]=spec,off=(bv.byteOffset||0)+(a.byteOffset||0),stride=bv.byteStride||num*size,end=off+(a.count-1)*stride+num*size,viewEnd=(bv.byteOffset||0)+bv.byteLength;
  if(![off,stride,end,viewEnd].every(Number.isSafeInteger)||off<0||stride<num*size||end>viewEnd||viewEnd>binLength)throw Error('Оборван атрибут персонажа.');
  const result=[];for(let i=0;i<a.count;i++){const row=[];for(let k=0;k<num;k++){const n=v[method](start+off+i*stride+k*size,true);if(!Number.isFinite(n))throw Error('Некорректные данные персонажа.');row.push(n)}result.push(row)}return result;
 }
 const meshes=j.meshes.map((mesh,m)=>{const p=mesh.primitives?.[0];if(mesh.primitives.length!==1||p.mode!==undefined&&p.mode!==4)throw Error('Неверный меш персонажа.');
   const pos=read(p.attributes.POSITION,'VEC3'),uv=read(p.attributes.TEXCOORD_0,'VEC2'),joints=read(p.attributes.JOINTS_0,'VEC4'),weights=read(p.attributes.WEIGHTS_0,'VEC4'),idx=read(p.indices,'SCALAR').map(a=>a[0]);
   if(![uv,joints,weights].every(a=>a.length===pos.length)||idx.length%3||idx.some(i=>i>=pos.length)||weights.some(w=>Math.abs(w[0]-1)>1e-5||w.slice(1).some(n=>Math.abs(n)>1e-5)))throw Error('Неподдерживаемый скелет или индексы персонажа.');
   const skin=j.skins[m];if(skin.joints.length!==7||joints.some(x=>x[0]>=7))throw Error('Неподдерживаемые суставы.');return {pos,uv,joints,idx,skin,inverse:read(skin.inverseBindMatrices,'MAT4')};
 });
 const animations={};for(const clip of j.animations||[]){if(!['walk','idle'].includes(clip.name))continue;const channels=[];
  for(const c of clip.channels){const path=c.target.path,s=clip.samplers[c.sampler];if(!['translation','rotation'].includes(path)||s.interpolation!=='LINEAR'||!Number.isInteger(c.target.node)||c.target.node<0||c.target.node>=j.nodes.length)throw Error('Неподдерживаемая анимация.');const times=read(s.input,'SCALAR').map(a=>a[0]),values=read(s.output,path==='rotation'?'VEC4':'VEC3');if(times.length!==values.length||times.some((t,i)=>i&&t<=times[i-1]))throw Error('Неверные ключи анимации.');channels.push({node:c.target.node,path,times,values});}
  animations[clip.name]={channels,duration:Math.max(...channels.map(c=>c.times.at(-1)))};
 }
 if(!animations.walk||!animations.idle)throw Error('Нет клипов ходьбы или ожидания.');
 const parent=Array(j.nodes.length).fill(-1);for(let i=0;i<j.nodes.length;i++)for(const c of j.nodes[i].children||[]){if(!Number.isInteger(c)||c<=i||c>=j.nodes.length||parent[c]!==-1)throw Error('Неверная иерархия скелета.');parent[c]=i;}
 return {nodes:j.nodes,parent,meshes,animations};
}
export function bakeWalkerFrame(model,clipName,time=0,scale=2.6){
 const clip=model.animations[clipName];if(!clip||!Number.isFinite(time)||!Number.isFinite(scale)||scale<=0)throw Error('Неверный кадр персонажа.');
 const t=clip.duration>0?((time%clip.duration)+clip.duration)%clip.duration:0;
 const states=model.nodes.map(n=>({translation:n.translation?.slice()||[0,0,0],rotation:n.rotation?.slice()||[0,0,0,1],scale:n.scale?.slice()||[1,1,1]}));
 for(const c of clip.channels){let i=0;while(i+1<c.times.length&&c.times[i+1]<t)i++;const next=Math.min(i+1,c.times.length-1),delta=c.times[next]-c.times[i],f=delta?Math.max(0,Math.min(1,(t-c.times[i])/delta)):0;states[c.node][c.path]=c.path==='rotation'?slerp(c.values[i],c.values[next],f):c.values[i].map((v,k)=>v+(c.values[next][k]-v)*f);}
 const world=[];for(let i=0;i<states.length;i++){const a=states[i],local=trs(a.translation,a.rotation,a.scale);world[i]=model.parent[i]<0?local:multiply(world[model.parent[i]],local);}
 const positions=[],uvs=[],indices=[];
 for(const m of model.meshes){const offset=positions.length/3,matrices=m.skin.joints.map((node,i)=>multiply(world[node],m.inverse[i]));
  for(let i=0;i<m.pos.length;i++){const xyz=transform(matrices[m.joints[i][0]],m.pos[i]);positions.push(...xyz.map(x=>x*scale));uvs.push(...m.uv[i]);}indices.push(...m.idx.map(i=>i+offset));
 }
 return {positions,uvs,indices,color:'#ffffff',stitch:false};
}
