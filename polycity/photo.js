import { STREET_MODELS } from './street-models.js';
import { PHOTO_REFERENCES, TEXTURE_REFERENCES, PHOTO_VIEWS, referenceUrl, geometryIssues } from './photo-references.js';
const $=id=>document.getElementById(id);
const views=PHOTO_VIEWS, titles=['Спереди','Сбоку','Сверху'];
const titleByView={front:'Спереди',back:'Сзади',side:'Сбоку',top:'Сверху'};
const gl=$('mesh').getContext('webgl2');
let factory, tools, photo;
const checked=r=>{if(!r.ok)throw new Error(r.error.message);return r.data;};
$('street-example').replaceChildren(...STREET_MODELS.map((r,i)=>new Option(r.name,String(i))));
$('generated-example').replaceChildren(...PHOTO_REFERENCES.map(r=>new Option(r.name,r.id)));
$('gallery').replaceChildren(...PHOTO_REFERENCES.map(item=>{
  const card=document.createElement('article'),heading=document.createElement('h3'),note=document.createElement('p'),images=document.createElement('div'),button=document.createElement('button');
  card.className='reference-card';heading.textContent=item.name;note.className='note';note.textContent=item.note;images.className='reference-views';
  for(const view of (item.views || views)){
    const link=document.createElement('a'),img=document.createElement('img'),label=document.createElement('span');
    link.href=referenceUrl(item.id,view);img.src=link.href;img.alt=`${item.name}: ${titleByView[view]}`;img.loading='lazy';label.textContent=titleByView[view];link.append(img,label);images.append(link);
  }
  button.type='button';button.textContent='Собрать модель';button.addEventListener('click',()=>{$('generated-example').value=item.id;$('generated').click();$('mesh').scrollIntoView({behavior:'smooth',block:'center'});});
  card.append(heading,images,note,button);return card;
}));

$('texture-gallery').replaceChildren(...TEXTURE_REFERENCES.map(item=>{
  const card=document.createElement('article'),h=document.createElement('h3'),link=document.createElement('a'),img=document.createElement('img');
  card.className='reference-card texture-reference';h.textContent=item.name;link.href=`./references/texture-${item.id}.png`;
  img.src=link.href;img.alt=`Материал: ${item.name}`;img.loading='lazy';link.append(img,document.createTextNode('Открыть PNG'));card.append(h,link);return card;
}));
async function image(file){
  if(file.size>12*1024*1024)throw new Error('Размер файла превышает 12 МБ.');
  const bitmap=await createImageBitmap(file);
  try{const c=document.createElement('canvas'),s=Math.min(1,512/Math.max(bitmap.width,bitmap.height));c.width=Math.max(1,Math.round(bitmap.width*s));c.height=Math.max(1,Math.round(bitmap.height*s));c.getContext('2d').drawImage(bitmap,0,0,c.width,c.height);return c.toDataURL();}finally{bitmap.close();}
}
function draw(){
  if(!photo||!gl)return;
  const yaw=Number($('angle').value)*Math.PI/180,b=photo.mesh.bounds;
  const x=(b.minX+b.maxX)/2,y=-(b.minZ+b.maxZ)/2,h=1+(b.minY+b.maxY)/2;
  const span=Math.max(b.maxX-b.minX,b.maxY-b.minY,b.maxZ-b.minZ,.35),distance=span*2.6;
  checked(tools.look.at({x:x+Math.sin(yaw)*distance,y:y-Math.cos(yaw)*distance,h:h+span*.36,targetX:x,targetY:y,targetH:h,fovDeg:38}));
  checked(tools.look.renderWebGL2({width:640,height:420,ids:['photo'],twoSided:true}));
}
async function build(source,recipe,sourceViews=views){
  $('build').disabled=$('demo').disabled=$('generated').disabled=$('export').disabled=true;
  try{
    const inputs=await source();
    $('references').replaceChildren(...inputs.map((src,i)=>{const img=new Image();img.src=src;img.alt=titleByView[sourceViews[i]];return img;}));
    if(tools&&gl)checked(tools.look.setBackend({backend:'webgl2',canvas:{}}));
    photo=null;tools=factory();
    const result=checked(tools.build.photo({images:inputs.map((image,i)=>({image,view:sourceViews[i]})),resolution:36,strictViews:true,projectColors:true,bounds:recipe?.bounds,color:recipe?.color||'#b4966c'}));
    if(gl){checked(tools.look.setBackend({backend:'webgl2',gl}));checked(tools.build.placeEntity({id:'photo',mesh:result.mesh,x:0,y:0,h:1}));}
    const inspection=checked(tools.build.inspect({mesh:result.mesh})),issues=geometryIssues(inspection);
    photo=result;draw();$('export').disabled=issues.length>0;
    $('result').textContent=issues.length
      ? `${result.triCount} треугольников · обнаружены ошибки: ${issues.join(', ')}. Экспорт заблокирован.`
      : `${result.triCount} треугольников · открытых и неманифолдных рёбер, вырожденных граней, ошибок UV и нормалей, T-стыков: 0. Форма приблизительная; самопересечения и совпадение с картинками автоматически не проверены.${gl?'':' WebGL 2 недоступен; экспорт работает.'}`;
  }catch(e){$('result').textContent=`Не удалось собрать: ${e.message}`;}
  finally{$('build').disabled=$('demo').disabled=$('generated').disabled=false;}
}
document.querySelector('form').onsubmit=e=>{e.preventDefault();build(()=>Promise.all([...e.currentTarget.querySelectorAll('input')].map(i=>image(i.files[0]))));};
$('demo').onclick=()=>{const r=STREET_MODELS[Number($('street-example').value)];build(async()=>r.images.map(p=>`data:image/png;base64,${p}`),r);};$('angle').oninput=draw;
$('generated').onclick=()=>{
  const entry=PHOTO_REFERENCES.find(r=>r.id===$('generated-example').value);
  if(!entry)return;
  build(async()=>Promise.all((entry.views||views).map(async v=>{const r=await fetch(referenceUrl(entry.id,v));if(!r.ok)throw new Error('Не удалось загрузить изображение');return image(await r.blob());})),entry.bounds?entry:STREET_MODELS[entry.streetIndex],entry.views||views);
};
$('export').onclick=()=>{
  if(!photo || $('export').disabled)return;
  const data=checked(tools.bridge.exportMesh({mesh:photo.mesh})).payload;
  const a=document.createElement('a');a.download='polis-photo.json';
  a.href=URL.createObjectURL(new Blob([JSON.stringify({name:'Полис — три ракурса',positions:Array.from(data.positions),indices:Array.from(data.index),normals:Array.from(data.normals),colors:Array.from(data.colors),uvs:Array.from(data.uvs)})],{type:'application/json'}));
  a.click();setTimeout(()=>URL.revokeObjectURL(a.href),1000);
};
GamesEngine.ready().then(rc=>{factory=()=>rc.createEngine({packs:['pack:ai-team']}).tools;$('build').disabled=$('demo').disabled=$('generated').disabled=false;$('result').textContent='Выбери файлы или открой пример из трёх нарисованных силуэтов.';}).catch(e=>{$('result').textContent=e.message;});
