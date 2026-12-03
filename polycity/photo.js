const $=id=>document.getElementById(id);
const views=['front','side','top'], titles=['Спереди','Сбоку','Сверху'];
const gl=$('mesh').getContext('webgl2');
let factory, tools, photo;
const checked=r=>{if(!r.ok)throw new Error(r.error.message);return r.data;};
// Authored orthographic drawings, not photographs or a render of an existing mesh.
const diagrams=[[[37,16,54,36],[58,52,12,56],[44,108,40,8]],[[49,16,32,36],[58,52,13,56],[48,108,33,8]],[[37,49,54,32],[44,47,40,36]]];
function diagram(parts){const c=document.createElement('canvas');c.width=c.height=128;const ctx=c.getContext('2d');ctx.fillStyle='#ffffff';ctx.fillRect(0,0,128,128);ctx.fillStyle='#151b1c';for(const p of parts)ctx.fillRect(...p);return c.toDataURL();}
async function image(file){
  if(file.size>12*1024*1024)throw new Error('Размер файла превышает 12 МБ.');
  const bitmap=await createImageBitmap(file);
  try{const c=document.createElement('canvas'),s=Math.min(1,512/Math.max(bitmap.width,bitmap.height));c.width=Math.max(1,Math.round(bitmap.width*s));c.height=Math.max(1,Math.round(bitmap.height*s));c.getContext('2d').drawImage(bitmap,0,0,c.width,c.height);return c.toDataURL();}finally{bitmap.close();}
}
function draw(){if(!photo||!gl)return;const yaw=Number($('angle').value)*Math.PI/180;checked(tools.look.at({x:Math.sin(yaw)*4.5,y:-Math.cos(yaw)*4.5,h:3.0,targetX:0,targetY:0,targetH:1.7,fovDeg:38}));checked(tools.look.renderWebGL2({width:640,height:420,ids:['photo'],twoSided:true}));}
async function build(source){
  $('build').disabled=$('demo').disabled=$('export').disabled=true;
  try{
    const inputs=await source();
    $('references').replaceChildren(...inputs.map((src,i)=>{const img=new Image();img.src=src;img.alt=titles[i];return img;}));
    if(tools&&gl)checked(tools.look.setBackend({backend:'webgl2',canvas:{}}));
    photo=null;tools=factory();
    const result=checked(tools.build.photo({images:inputs.map((image,i)=>({image,view:views[i]})),resolution:36,color:'#b4966c'}));
    if(gl){checked(tools.look.setBackend({backend:'webgl2',gl}));checked(tools.build.placeEntity({id:'photo',mesh:result.mesh,x:0,y:0,h:1}));}
    photo=result;draw();$('export').disabled=false;
    $('result').textContent=`${result.triCount} треугольников · открытых рёбер: ${result.checks.open} · неманифолдных: ${result.checks.nonManifold}.${gl?'':' WebGL 2 недоступен; экспорт работает.'}`;
  }catch(e){$('result').textContent=`Не удалось собрать: ${e.message}`;}
  finally{$('build').disabled=$('demo').disabled=false;}
}
document.querySelector('form').onsubmit=e=>{e.preventDefault();build(()=>Promise.all([...e.currentTarget.querySelectorAll('input')].map(i=>image(i.files[0]))));};
$('demo').onclick=()=>build(async()=>diagrams.map(diagram));$('angle').oninput=draw;
$('export').onclick=()=>{if(!photo)return;const data=checked(tools.bridge.exportMesh({mesh:photo.mesh})).payload;const a=document.createElement('a');a.download='polis-photo.json';a.href=URL.createObjectURL(new Blob([JSON.stringify({name:'Полис — три ракурса',positions:Array.from(data.positions),indices:Array.from(data.index)})],{type:'application/json'}));a.click();setTimeout(()=>URL.revokeObjectURL(a.href),1000);};
GamesEngine.ready().then(rc=>{factory=()=>rc.createEngine({packs:['pack:ai-team']}).tools;$('build').disabled=$('demo').disabled=false;$('result').textContent='Выбери файлы или открой пример из трёх нарисованных силуэтов.';}).catch(e=>{$('result').textContent=e.message;});
