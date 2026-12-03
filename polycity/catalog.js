import { modelReferences, materialReferences } from './asset-references.js';
import { ratTexSide } from './ratcore-assets.js';
import { modelFamilies, materialFamilies, sides, assetName, modelRecipe, materialRecipe } from './assets.js';
import { clipBoxJoints } from './joints.js';
const $=id=>document.getElementById(id);
const kind=$('kind'), family=$('family'), item=$('item'), variant=$('variant'), generator=$('generator');
const canvas=$('mesh'), status=$('model-status');
const gl=canvas.getContext('webgl2',{antialias:true});
const tiles=sides.map(label=>{
  const fig=document.createElement('figure'), tile=document.createElement('canvas'), caption=document.createElement('figcaption');
  tile.width=tile.height=64; tile.setAttribute('aria-label',label);
  caption.textContent=label; fig.append(tile,caption); $('texture').append(fig); return tile;
});
const options=(field,labels)=>field.replaceChildren(...labels.map((label,i)=>new Option(label,String(i))));
const isTexture=()=>kind.value==='texture';
const selected=()=>Number(family.value)*64+Number(item.value);
const checked=r=>{ if(!r.ok) throw new Error(r.error.message); return r.data; };
let T, loadedId, currentEntity, engine, textureEngine, texturesReady=false;
function draw() {
  if (!T||isTexture()) return;
  try {
    const id=selected();
    if (id!==loadedId) {
      // Replace the preview session to keep the geometry vault and GPU cache bounded.
      if (loadedId !== undefined) {
        // A WebGL backend replacement disposes the previous renderer.
        checked(T.look.setBackend({backend:'webgl2',canvas:{}}));
        T=engine().tools;
      }
      loadedId=undefined;
      checked(T.look.setBackend({backend:'webgl2',gl}));
      const ops=clipBoxJoints(modelRecipe(id));
      const mesh=checked(T.build.fromRecipe({ops,preserveColors:true,stitch:false}));
      currentEntity='preview';
      checked(T.build.placeEntity({id:currentEntity,mesh,x:0,y:0,h:1}));
      const inspection=checked(T.build.inspect({mesh}));
      const silhouette=checked(T.build.readability({mesh}));
      $('mesh-report').textContent=`${inspection.triCount} треугольников · ${silhouette.verdict}`;
      loadedId=id;
    }
    const angle=Number($('angle').value)*Math.PI/180;
    checked(T.look.at({x:Math.sin(angle)*4.5,y:-Math.cos(angle)*4.5,h:3.65,targetX:0,targetY:0,targetH:1.9,fovDeg:40}));
    checked(T.look.renderWebGL2({ids:[currentEntity],width:canvas.width,height:canvas.height,twoSided:true,bgRgb:[.09,.15,.18]}));
    status.textContent='';
  } catch (error) { status.textContent=`Не удалось показать модель: ${error.message}`; }
}
function refresh() {
  const texture=isTexture(), id=selected();
  $('reference').textContent=`Реальный аналог: ${(texture?materialReferences:modelReferences)[id>>6]}.`;
  $('name').textContent=`${assetName(id,texture)} · ${String(id+1).padStart(4,'0')}`;
  $('variant-field').hidden=$('generator-field').hidden=$('texture').hidden=!texture;
  $('model').hidden=texture;
  $('download').textContent=texture?'Скачать PNG · 6 сторон':'Скачать рецепт RatCore · JSON';
  $('format').textContent=texture?'Атлас 192 × 128. Сверху: перед, зад, лево. Снизу: право, верх, низ.':'Параметры примитивов для build.fromRecipe, с подрезанными стыками коробок.';
  texturesReady=false;
  if(texture) {
    try {
      const rattex=generator.value==='rattex';
      if (!textureEngine) throw new Error('RatTex пока недоступен');
      const tools=textureEngine().tools;
      tiles.forEach((tile,i)=>{
        const v=Number(variant.value);
        const pixels=rattex?ratTexSide(tools,id,v,i,checked).pixels:
          checked(tools.bridge.exportTexture({texture:checked(tools.build.texGenerate(materialRecipe(id,v,i)))})).pixels;
        tile.getContext('2d').putImageData(new ImageData(new Uint8ClampedArray(pixels),64,64),0,0);
      });
      texturesReady=true;
    } catch(error) {
      tiles.forEach(tile=>tile.getContext('2d').clearRect(0,0,64,64));
      $('format').textContent=error.message;
    }
  } else draw();
  $('download').disabled=texture&&!texturesReady;
}
function setupItems(){ options(item,Array.from({length:64},(_,i)=>assetName(Number(family.value)*64+i,isTexture())));refresh(); }
kind.onchange=()=>{options(family,isTexture()?materialFamilies:modelFamilies);setupItems();};
family.onchange=setupItems;
item.onchange=variant.onchange=generator.onchange=refresh;
$('angle').oninput=draw;
for(const button of $('view-presets').querySelectorAll('button')) button.onclick=()=>{$('angle').value=button.dataset.angle;draw();};
$('download').onclick=()=>{
  const id=selected(), variantNumber=Number(variant.value)+1, source=generator.value==='rattex'?'-rattex':'';
  const download=(blob,ext)=>{
    if(!blob) return;
    const url=URL.createObjectURL(blob), link=document.createElement('a');
    link.href=url;link.download=`polis-${ext==='png'?`texture-${id+1}-v${variantNumber}${source}`:`model-${id+1}`}.${ext}`;link.click();
    setTimeout(()=>URL.revokeObjectURL(url),1000);
  };
  if(isTexture()){
    const atlas=document.createElement('canvas');atlas.width=192;atlas.height=128;
    const ctx=atlas.getContext('2d');tiles.forEach((tile,i)=>ctx.drawImage(tile,(i%3)*64,Math.floor(i/3)*64));atlas.toBlob(blob=>download(blob,'png'));
  } else download(new Blob([JSON.stringify({modelId:`polis-${id+1}`,ops:clipBoxJoints(modelRecipe(id)),preserveColors:true,stitch:false},null,2)],{type:'application/json'}),'json');
};
kind.onchange();
status.textContent=gl?'Загрузка RatCore…':'WebGL 2 недоступен. Рецепт всё равно можно скачать.';
GamesEngine.ready().then(rc=>{textureEngine=()=>rc.createEngine({packs:['pack:ai-team']});if(gl){engine=()=>rc.createEngine({});T=engine().tools;}refresh();}).catch(error=>{status.textContent=`RatCore не загрузился: ${error.message}`;});
