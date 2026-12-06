import {modelFamilies,assetName,modelRecipe,BASE_MODEL_COUNT,SERIES} from './assets.js';
import {clipBoxJoints} from './joints.js';
import {CC0_CITY_MODELS} from './cc0-city-data.js?v=citykit3';
import {kenneyCarRecipe} from './kenney-cars.js';
import {workshopFacadeRecipe,workshopInteriorRecipe} from './workshop-facade.js';
import {validateManifest} from './traffic-pack-loader.js';
import {loadLocalModel} from './local-model-store.js';
import {objCarRecipe} from './local-car-import.js';
import {emptyScene,validateScene,MAX_OBJECTS} from './editor-state.js?v=3';
import {readCityGeometry} from './city-glb-geometry.js?v=3';
import {createCityNavigation,cityChunkVisible} from './city-navigation.js?v=6';
import {readWalker,bakeWalkerFrame} from './walker-model.js';
import {CITY_WATER_TOP,CITY_WATER_DEPTH,CITY_WATER_SIZE} from './city-water.js';
import {BRIDGE_DECK,BUILDING_COLLIDER,SECOND_COLLIDER,BUILDING_REGIONS,bridgeDetails,buildingDetails,secondBuildingDetails,bridgeApproachDetails,approachRamps} from './city-details.js?v=3';
import {partitionCityRegions} from './city-segmentation.js?v=2';
import {COURIER_KEY,PICKUP,DROP_OFF,freshCourier,readCourier,near,interactCourier,advanceCourier,cancelCourier,updateCourierPosition} from './courier-mission.js';

const $=id=>document.getElementById(id), canvas=$('scene');
const checked=r=>{if(!r.ok)throw Error(r.error?.message||'Ошибка RatCore');return r.data};
const STORAGE='polycity.model-editor.scene.v1';
const cityLabels={'city-kit-commercial/low-detail-building-a':'Здание A','city-kit-commercial/low-detail-building-b':'Здание B','city-kit-commercial/low-detail-building-n':'Здание N','city-kit-commercial/low-detail-building-f':'Здание F','city-kit-roads/road-sign-warning':'Дорожный знак','city-kit-roads/light-curved':'Уличный фонарь','city-kit-roads/construction-cone':'Конус','city-kit-roads/construction-barrier':'Ограждение','furniture-kit/cardboardboxopen':'Коробка','furniture-kit/pottedplant':'Комнатное растение','furniture-kit/trashcan':'Урна','nature-kit/tree-default':'Хвойное дерево','nature-kit/tree-fat':'Лиственное дерево'};
const baseCars=['sedan','taxi','police','sedanSports','suv'];
const workshopLabels={facade:'Фасадные детали и ворота',interior:'Инструменты и ящик'};
let T, scene=emptyScene(), selected=null, manifest=[], serial=0, busy=false;
let mapIds=[],mapChunks=[],fragmentChunks=[],mapTexture=null,mapVisible=false,navigation=null,buildingColliders=[],buildingMode='repair',buildingTarget='north';
let walkerTexture=null,walkerIds=[],waterId=null,detailIds=[],courierIds=[];
let courier=freshCourier(),courierClock=null,courierSaveEnabled=true,courierLastSecond=-1;
const walk={active:false,x:-100,y:-50,h:0,yaw:0,pitch:0,facing:0,phase:0,moving:false,keys:new Set(),last:0,frame:0};
const loadStatus=(message,percent)=>{$('load-status').textContent=message;$('load-progress').value=percent;};
const yieldUI=()=>new Promise(resolve=>setTimeout(resolve,0));
// A cached older engine still supports the bounded synchronous importer.
const importTexture=async bytes=>checked(typeof T.build.texImportFast==='function'?await T.build.texImportFast({bytes}):T.build.texImport({bytes}));
const meshes=new Map();
let camera={angle:35*Math.PI/180,elevation:.55,distance:22,x:0,y:0,h:0};
const fields=['x','y','h','yaw','scale'];
function notify(s){$('status').textContent=s;}
function name(source){
  const [kind,...rest]=source.split(':'), key=rest.join(':');
  if(kind==='catalog'){try{return assetName(Number(key));}catch{return source;}}
  if(kind==='city')return cityLabels[key]||key;
  if(kind==='map')return key==='building-south-repair'?'Южное здание · копия':'Северное здание · копия';
  if(kind==='car')return `Автомобиль · ${key}`;
  if(kind==='basecar')return `Базовый автомобиль · ${key}`;
  if(kind==='workshop')return `Мастерская · ${workshopLabels[key]||key}`;
  if(kind==='local')return 'Моя сохранённая машина';
  return source;
}
function choices(){
  const kind=$('source').value, family=Number($('family').value)||0;
  $('family-wrap').hidden=kind!=='catalog';
  let list=[];
  if(kind==='catalog') list=Array.from({length:64*SERIES},(_,i)=>{const id=Math.floor(i/64)*BASE_MODEL_COUNT+family*64+i%64;return [`catalog:${id}`,assetName(id)]});
  if(kind==='map')list=[['map:building-repair','Северное здание · копия'],['map:building-south-repair','Южное здание · копия']];
  if(kind==='city')list=Object.keys(cityLabels).map(key=>[`city:${key}`,cityLabels[key]]);
  if(kind==='car')list=manifest.map(m=>[`car:${m.id}`,m.id]);
  if(kind==='basecar')list=baseCars.map(id=>[`basecar:${id}`,id]);
  if(kind==='workshop')list=Object.entries(workshopLabels).map(([k,v])=>[`workshop:${k}`,v]);
  if(kind==='local')list=[['local:vehicle','Моя сохранённая машина (если есть)']];
  $('model').replaceChildren(...list.map(([v,n])=>new Option(n,v)));
  $('add').disabled=!T||busy||!list.length;
}
async function getMesh(source){
  if(meshes.has(source))return meshes.get(source);
  const [kind,key]=source.split(':'); let ops;
  if(kind==='catalog')ops=clipBoxJoints(modelRecipe(Number(key)));
  else if(source==='map:building-repair')ops=buildingDetails().ops;
  else if(source==='map:building-south-repair')ops=secondBuildingDetails().ops;
  else if(kind==='city'&&Object.hasOwn(CC0_CITY_MODELS,key))ops=CC0_CITY_MODELS[key].ops;
  else if(kind==='basecar'&&baseCars.includes(key))ops=kenneyCarRecipe(key);
  else if(kind==='car'){
    const item=manifest.find(m=>m.id===key);if(!item)throw Error(`Модель ${key} не найдена в каталоге машин.`);
    const response=await fetch(item.file);if(!response.ok)throw Error(`Машина ${key}: HTTP ${response.status}`);
    const buffer=await response.arrayBuffer();if(buffer.byteLength!==item.bytes)throw Error(`Машина ${key}: неверный размер файла.`);
    const hash=[...new Uint8Array(await crypto.subtle.digest('SHA-256',buffer))].map(n=>n.toString(16).padStart(2,'0')).join('');
    if(hash!==item.sha256)throw Error(`Машина ${key}: не совпадает контрольная сумма.`);
    const model=JSON.parse(new TextDecoder().decode(buffer));if(model.id!==key||!Array.isArray(model.ops))throw Error('Некорректный файл автомобиля.');ops=model.ops;
  }else if(kind==='workshop'&&key==='facade')ops=clipBoxJoints(workshopFacadeRecipe());
  else if(kind==='workshop'&&key==='interior')ops=clipBoxJoints(workshopInteriorRecipe());
  else if(source==='local:vehicle'){
    const saved=await loadLocalModel();if(!saved?.obj)throw Error('В этом браузере нет сохранённой собственной машины.');
    ops=objCarRecipe(saved.obj,saved.mtl||'',{up:saved.up||'y',reverse:!!saved.reverse}).ops;
  } else throw Error(`Источник модели недоступен: ${source}`);
  const mesh=checked(T.build.fromRecipe({modelId:`editor:${source}`,ops,preserveColors:true,stitch:false}));
  meshes.set(source,mesh);return mesh;
}
function place(o,mesh){checked(T.build.placeEntity({id:o.id,mesh,x:o.x,y:o.y,h:o.h,yaw:o.yaw*Math.PI/180,scale:o.scale,allowWater:true,allowUnderground:true}));}
function persist(){try{localStorage.setItem(STORAGE,JSON.stringify(scene));return true}catch(e){notify('Не удалось сохранить в браузере. Скачай JSON: '+e.message);return false;}}
function renderList(){
  $('objects').replaceChildren(...scene.objects.map(o=>new Option(name(o.source)+' · '+o.id,o.id)));
  $('objects').value=selected||'';
  const o=scene.objects.find(v=>v.id===selected);
  $('transform').disabled=!o;$('duplicate').disabled=$('delete').disabled=!o;
  fields.forEach(k=>$(k).value=o?o[k]:'');
  $('empty').hidden=mapVisible||scene.objects.length>0;
  $('object-count').textContent=`${scene.objects.length} / ${MAX_OBJECTS} ОБЪЕКТОВ`;
}
function draw(){
  if(!T)return;
  const width=Math.max(1,Math.round(canvas.clientWidth*Math.min(devicePixelRatio,1.5))),height=Math.max(1,Math.round(canvas.clientHeight*Math.min(devicePixelRatio,1.5)));
  if(canvas.width!==width||canvas.height!==height){canvas.width=width;canvas.height=height;}
  let view=walk, extra=[];
  if(walk.active){
    const {x,y,h,yaw,pitch}=walk;
    // The camera follows behind the person; looking up/down moves it on an arc.
    const distance=4, elevation=.42-pitch*.5, horizontal=Math.cos(elevation)*distance;
    const cx=x-Math.sin(yaw)*horizontal,cy=y-Math.cos(yaw)*horizontal,ch=h+1.05+Math.sin(elevation)*distance;
    checked(T.look.at({x:cx,y:cy,h:ch,targetX:x+Math.sin(yaw),targetY:y+Math.cos(yaw),targetH:h+1.1+pitch*2,fovDeg:70}));
    view={x:cx,y:cy,h:ch,yaw,pitch:Math.atan2((h+1.1+pitch*2)-ch,horizontal+1)};
    const id=walkerIds[walk.moving?1+Math.floor(walk.phase*8)%8:0];
    checked(T.move.entity({id,x,y,h,yaw:Math.PI-walk.facing,allowWater:true,allowUnderground:true}));extra=[id];
  }else{
    const {angle,elevation,distance,x,y,h}=camera, horizontal=Math.cos(elevation)*distance;
    checked(T.look.at({x:x+Math.sin(angle)*horizontal,y:y-Math.cos(angle)*horizontal,h:h+Math.sin(elevation)*distance,targetX:x,targetY:y,targetH:h,fovDeg:mapVisible?55:42}));
  }
  const visibleMap=walk.active?mapChunks.filter(({bounds})=>cityChunkVisible(bounds,view,width,height)).map(c=>c.id):mapIds;
  const markers=walk.active&&courierIds.length?[courierIds[courier.status==='active'?1:0]]:[];
  const isolated=mapVisible&&!walk.active&&buildingMode==='fragment';
  const fragments=buildingMode==='original'||isolated?fragmentChunks.filter(({bounds,building})=>(!isolated||building===buildingTarget)&&(!walk.active||cityChunkVisible(bounds,view,width,height))).map(c=>c.id):[];
  const fixed=buildingMode==='repair'?detailIds:detailIds.filter(id=>id!=='city-detail-building'&&id!=='city-detail-building-south');
  const ids=isolated?fragments:[...(mapVisible?[waterId,...visibleMap,...fragments,...fixed]:['editor-grid']),...scene.objects.map(o=>o.id),...extra,...markers];
  checked(T.look.renderWebGL2({ids,textureByTag:mapVisible?{'uploaded-city':mapTexture,'walker':walkerTexture}:null,width,height,twoSided:true,bgRgb:mapVisible?[.55,.68,.72]:[.17,.24,.23],fog:walk.active?[28,38]:[0,0],sunDir:[.4,.8,.45]}));
}
function focus(){
  const o=scene.objects.find(v=>v.id===selected);
  if(!o){camera={...camera,x:0,y:0,h:mapVisible?10:0,distance:mapVisible?360:22,elevation:mapVisible?.72:.55};draw();return;}
  const b=meshes.get(o.source)?.bounds;
  const span=b?Math.max(b.maxX-b.minX,b.maxY-b.minY,b.maxZ-b.minZ,1)*o.scale:4;
  camera={...camera,x:o.x,y:o.y,h:o.h+(b?(b.minY+b.maxY)*.5*o.scale:0),distance:Math.max(4,Math.min(200,span*3))};draw();
}
async function add(source,copy=null){
  if(busy)return;
  if(scene.objects.length>=MAX_OBJECTS){notify('Достигнут лимит 100 объектов на сцене.');return;}
  busy=true;choices();notify('Подготавливаем модель…');
  try{
    const mesh=await getMesh(source);
    leaveFragmentPreview();
    const id=`obj-${Date.now().toString(36)}-${++serial}`;
    const o=copy?{...copy,id,x:Math.min(490,copy.x+2)}:{id,source,x:0,y:0,h:0,yaw:0,scale:1};
    place(o,mesh);scene.objects.push(o);selected=id;renderList();focus();if(persist())notify('Модель добавлена. Сцена сохранена в браузере.');
  }catch(e){notify('Не удалось добавить модель: '+e.message);}finally{busy=false;choices();}
}
async function loadScene(raw,fromFile){
  if(busy)return;busy=true;choices();
  try{
    const next=validateScene(raw);
    // Resolve everything before touching the current scene: a failed import leaves it intact.
    await Promise.all([...new Set(next.objects.map(o=>o.source))].map(getMesh));
    leaveFragmentPreview();
    const old=scene;for(const o of old.objects)checked(T.remove.entity({id:o.id}));
    const placed=[];
    try{for(const o of next.objects){place(o,meshes.get(o.source));placed.push(o)}}catch(e){for(const o of placed)checked(T.remove.entity({id:o.id}));for(const o of old.objects)place(o,meshes.get(o.source));throw e;}
    scene=next;selected=scene.objects[0]?.id||null;renderList();focus();
    if(fromFile&&persist())notify('Сцена открыта и сохранена в браузере.');else if(!fromFile)notify('Сцена восстановлена из браузера.');
  }catch(e){notify('Сцену не удалось открыть: '+e.message);}finally{busy=false;choices();}
}
$('load-retry').onclick=()=>location.reload();
$('load-skip').onclick=()=>{$('loading').hidden=true;renderList();focus();};
$('source').onchange=choices;$('family').onchange=choices;
$('add').onclick=()=>add($('model').value);
$('duplicate').onclick=()=>{const o=scene.objects.find(v=>v.id===selected);if(o)add(o.source,o)};
$('delete').onclick=()=>{const i=scene.objects.findIndex(v=>v.id===selected);if(i<0)return;checked(T.remove.entity({id:selected}));scene.objects.splice(i,1);selected=scene.objects[Math.min(i,scene.objects.length-1)]?.id||null;renderList();focus();if(persist())notify('Объект удалён из сцены, исходная модель сохранена.');};
$('objects').onchange=()=>{selected=$('objects').value;renderList();focus()};
for(const k of fields)$(k).addEventListener('change',()=>{
  const o=scene.objects.find(v=>v.id===selected),field=$(k);if(!o)return;
  if(!field.value.trim()||!field.validity.valid||!Number.isFinite(field.valueAsNumber)){field.value=o[k];notify('Введите число в допустимом диапазоне.');return;}
  const v=field.valueAsNumber;try{checked(T.move.entity({id:o.id,[k]:k==='yaw'?v*Math.PI/180:v,allowWater:true,allowUnderground:true}));o[k]=v;draw();if(persist())notify('Положение сохранено в браузере.')}catch(e){field.value=o[k];notify(e.message)}
});
$('focus').onclick=()=>{if(walk.active)endWalk();else focus()};
$('map-toggle').onclick=()=>{if(walk.active)endWalk();if(!mapIds.length){notify('Карта ещё не загружена.');return;}if(mapVisible)leaveFragmentPreview();mapVisible=!mapVisible;$('map-toggle').textContent=mapVisible?'Скрыть карту / пустая сцена':'Показать карту';renderList();focus();};
function showDetail(x,y){if(!mapIds.length)return;if(walk.active)endWalk();mapVisible=true;$('map-toggle').textContent='Скрыть карту / пустая сцена';renderList();camera={...camera,x,y,h:10,distance:32,elevation:.65,angle:.6};draw();}
function leaveFragmentPreview(){
  if(buildingMode!=='fragment')return;
  $('building-mode').value='repair';buildingMode='repair';
  if(navigation)for(const id of buildingColliders)navigation.setBoxObstacleEnabled(id,true);
  $('walk-toggle').disabled=!mapIds.length;
}
$('building-mode').onchange=()=>{
  buildingMode=$('building-mode').value;
  if(navigation)for(const id of buildingColliders)navigation.setBoxObstacleEnabled(id,buildingMode==='repair');
  $('walk-toggle').disabled=buildingMode==='fragment'||!mapIds.length;
  showBuilding();
};
function showBuilding(){if(buildingTarget==='north')showDetail(-44,20);else{showDetail(-43,1);camera={...camera,h:13,angle:3.7};draw();}}
$('building-target').onchange=()=>{buildingTarget=$('building-target').value;showBuilding()};
$('detail-building').onclick=showBuilding;
$('detail-bridge').onclick=()=>{leaveFragmentPreview();showDetail(0,90)};
function pan(direction){
 const step=Math.max(1,camera.distance*.045), forward=[-Math.sin(camera.angle),Math.cos(camera.angle)],right=[Math.cos(camera.angle),Math.sin(camera.angle)];
 const d=direction==='forward'?forward:direction==='back'?forward.map(v=>-v):direction==='right'?right:right.map(v=>-v);
 camera.x=Math.max(-250,Math.min(250,camera.x+d[0]*step));camera.y=Math.max(-250,Math.min(250,camera.y+d[1]*step));draw();
}
const directionKeys={KeyW:'forward',ArrowUp:'forward',KeyS:'back',ArrowDown:'back',KeyA:'left',ArrowLeft:'left',KeyD:'right',ArrowRight:'right'};
function courierHUD(){
  const active=courier.status==='active',target=active?DROP_OFF:PICKUP,reachable=near(target,walk),distance=Math.round(Math.hypot(walk.x-target.x,walk.y-target.y));
  const text={ready:'Возьми посылку у жёлтой стойки и доставь её на другой конец моста.',completed:`Доставка выполнена! Всего: ${courier.completed}. Вернись к стойке, чтобы повторить.`,failed:'Время вышло. Вернись к стойке и попробуй ещё раз.',cancelled:'Доставка отменена. Вернись к стойке, чтобы начать снова.'};
  $('courier-status').textContent=active?`Отнеси посылку к жёлтой стойке. Осталось: ${Math.ceil(courier.remaining)} игровых с · до цели: ${distance} м.`:text[courier.status];
  $('courier-action').textContent=active?'Сдать посылку':'Взять посылку';$('courier-action').disabled=!reachable;
  $('courier-cancel').hidden=!active;
}
function saveCourier(){
  if(!courierSaveEnabled)return;
  try{courier=updateCourierPosition(courier,walk);localStorage.setItem(COURIER_KEY,JSON.stringify(courier));}
  catch(e){courierSaveEnabled=false;$('courier-storage').hidden=false;$('courier-storage').textContent='Не удалось сохранить доставку: '+e.message;}
}
function restoreCourier(){
  try{const raw=localStorage.getItem(COURIER_KEY);if(raw!==null)courier=readCourier(JSON.parse(raw));}
  catch(e){courierSaveEnabled=false;$('courier-storage').hidden=false;$('courier-storage').textContent='Сохранение доставки повреждено или недоступно. Оно не удалено; прогресс этой сессии не сохранится.';}
}
function scheduleWalk(){if(walk.active&&!walk.frame){walk.last=0;walk.frame=requestAnimationFrame(frameWalk)}}
function courierAction(){
  if(!walk.active)return;const before=courier;courier=interactCourier(courier,walk);if(courier!==before){saveCourier();courierHUD();draw();scheduleWalk();}canvas.focus({preventScroll:true});
}
$('courier-action').onclick=courierAction;
$('courier-cancel').onclick=()=>{courier=cancelCourier(courier);saveCourier();courierHUD();draw();canvas.focus({preventScroll:true});};
function frameWalk(time){
  walk.frame=0;if(!walk.active)return;
  const dt=walk.last?Math.min(.25,(time-walk.last)/1000):0;walk.last=time;
  const previousStatus=courier.status;
  if(courier.status==='active'&&!document.hidden)courierClock.advance(dt,step=>{courier=advanceCourier(courier,step)});
  const second=Math.ceil(courier.remaining);
  if(second!==courierLastSecond||previousStatus!==courier.status){courierLastSecond=second;courierHUD();saveCourier();if(previousStatus!==courier.status)draw();}
  if(!walk.keys.size){if(courier.status==='active')walk.frame=requestAnimationFrame(frameWalk);else walk.last=0;return;}
  const f=Number(walk.keys.has('forward'))-Number(walk.keys.has('back'));
  const side=Number(walk.keys.has('right'))-Number(walk.keys.has('left'));
  const mag=Math.hypot(f,side)||1,dist=3*dt/mag;
  const dx=(f*Math.sin(walk.yaw)+side*Math.cos(walk.yaw))*dist,dy=(f*Math.cos(walk.yaw)-side*Math.sin(walk.yaw))*dist;
  const oldX=walk.x,oldY=walk.y;
  const count=Math.max(1,Math.ceil(Math.hypot(dx,dy)/.15));
  for(let i=0;i<count;i++){
    const next=navigation.step(walk,walk.x+dx/count,walk.y+dy/count);
    if(next)Object.assign(walk,next);else {
      const sx=navigation.step(walk,walk.x+dx/count,walk.y);if(sx)Object.assign(walk,sx);
      const sy=navigation.step(walk,walk.x,walk.y+dy/count);if(sy)Object.assign(walk,sy);
    }
  }
  walk.moving=Math.hypot(walk.x-oldX,walk.y-oldY)>.0001;
  if(walk.moving){walk.facing=Math.atan2(walk.x-oldX,walk.y-oldY);walk.phase=(walk.phase+dt/.6666667)%1;}
  $('walk-position').textContent=`X ${walk.x.toFixed(1)} · Y ${walk.y.toFixed(1)} · H ${walk.h.toFixed(1)}`;
  courierHUD();draw();walk.frame=requestAnimationFrame(frameWalk);
}
function hold(direction){walk.keys.add(direction);scheduleWalk()}
function release(direction){walk.keys.delete(direction);if(walk.active&&!walk.keys.size){walk.moving=false;draw();}}
function endWalk(){saveCourier();walk.active=false;$('courier-panel').hidden=true;walk.keys.clear();walk.last=0;if(walk.frame)cancelAnimationFrame(walk.frame);walk.frame=0;$('walk-toggle').textContent='▶ Прогуляться по карте';$('view-mode').textContent='ГОРОД / РЕДАКТОР';$('view-help').textContent='Перетащи для вращения · колесо — масштаб · WASD — перемещение';$('map-toggle').disabled=false;$('walk-position').hidden=true;$('walk-exit').hidden=true;document.querySelector('.layout').classList.remove('walking');$('zoom-in').disabled=$('zoom-out').disabled=false;focus();}
$('walk-exit').onclick=()=>{endWalk();notify('Режим редактора.');};
$('walk-toggle').onclick=()=>{
  if(walk.active){endWalk();notify('Режим редактора.');return;}
  if(!navigation||!mapIds.length)return;
  if(!mapVisible){mapVisible=true;renderList();$('map-toggle').textContent='Скрыть карту / пустая сцена';}
  let start=courier.status==='active'?courier.position:PICKUP;
  let surface=navigation.step({h:start.h},start.x,start.y);
  if(!surface&&courier.status==='active'){
    courierSaveEnabled=false;$('courier-storage').hidden=false;$('courier-storage').textContent='Сохранённая позиция недоступна. Исходное сохранение не изменено.';
    courier={...courier,status:'cancelled',position:null};start=PICKUP;surface=navigation.step({h:start.h},start.x,start.y);
  }
  if(!surface){notify('Не удалось найти безопасную стартовую точку.');return;}
  Object.assign(walk,{active:true,x:start.x,y:start.y,h:surface.h,yaw:Math.PI/2,pitch:0,facing:Math.PI/2,phase:0,moving:false,last:0});
  $('courier-panel').hidden=false;courierHUD();if(courier.status==='active')scheduleWalk();
  $('walk-toggle').textContent='← Вернуться в редактор';$('view-mode').textContent='ГОРОД / ПРОГУЛКА С ПЕРСОНАЖЕМ';$('view-help').textContent='WASD / стрелки — идти · E — действие · перетащи для обзора';$('map-toggle').disabled=true;$('walk-exit').hidden=false;document.querySelector('.layout').classList.add('walking');$('zoom-in').disabled=$('zoom-out').disabled=true;$('walk-position').hidden=false;$('walk-position').textContent=`X ${walk.x.toFixed(1)} · Y ${walk.y.toFixed(1)} · H ${walk.h.toFixed(1)}`;draw();canvas.focus({preventScroll:true});notify('Прогулка: экспериментальная физика, здания и мосты ещё не отремонтированы.');
};
window.addEventListener('keydown',e=>{if(e.target.closest('input,select,textarea,button'))return;if(walk.active&&e.code==='KeyE'&&!e.repeat){e.preventDefault();courierAction();return;}const direction=directionKeys[e.code];if(direction){e.preventDefault();if(walk.active)hold(direction);else if(!e.repeat)pan(direction);}});
window.addEventListener('keyup',e=>{const direction=directionKeys[e.code];if(direction)release(direction)});
window.addEventListener('blur',()=>{walk.keys.clear();walk.last=0;walk.moving=false;if(walk.active){saveCourier();draw();}});
document.addEventListener('visibilitychange',()=>{walk.last=0;if(document.hidden&&walk.active)saveCourier();});
window.addEventListener('pagehide',()=>{if(walk.active)saveCourier()});
for(const button of document.querySelectorAll('[data-pan]')){
  button.addEventListener('pointerdown',e=>{if(!walk.active)return;e.preventDefault();button.setPointerCapture(e.pointerId);hold(button.dataset.pan);});
  for(const ev of ['pointerup','pointercancel','lostpointercapture'])button.addEventListener(ev,()=>release(button.dataset.pan));
  button.addEventListener('click',()=>{if(!walk.active)pan(button.dataset.pan)});
}
$('zoom-in').onclick=()=>{if(walk.active)return;camera.distance=Math.max(2,camera.distance*.8);draw()};
$('zoom-out').onclick=()=>{if(walk.active)return;camera.distance=Math.min(400,camera.distance*1.25);draw()};
let drag=null;
canvas.addEventListener('pointerdown',e=>{drag={id:e.pointerId,x:e.clientX,y:e.clientY};canvas.setPointerCapture(e.pointerId)});
canvas.addEventListener('pointermove',e=>{if(!drag||drag.id!==e.pointerId)return;const dx=e.clientX-drag.x,dy=e.clientY-drag.y;if(walk.active){walk.yaw+=dx*.006;walk.pitch=Math.max(-.6,Math.min(.6,walk.pitch-dy*.006));}else{camera.angle-=dx*.008;camera.elevation=Math.max(-1.45,Math.min(1.45,camera.elevation+dy*.008));}drag.x=e.clientX;drag.y=e.clientY;draw()});
for(const ev of ['pointerup','pointercancel','lostpointercapture'])canvas.addEventListener(ev,()=>{drag=null});
canvas.addEventListener('wheel',e=>{e.preventDefault();camera.distance=Math.max(2,Math.min(400,camera.distance*Math.exp(e.deltaY*.001)));draw()},{passive:false});
window.addEventListener('resize',()=>draw());
$('export').onclick=()=>{const blob=new Blob([JSON.stringify(scene,null,2)],{type:'application/json'}),url=URL.createObjectURL(blob),a=document.createElement('a');a.href=url;a.download='polis-scene.json';a.click();setTimeout(()=>URL.revokeObjectURL(url),1000)};
$('import').onchange=async e=>{const file=e.target.files[0];e.target.value='';if(!file)return;if(file.size>256000){notify('Файл сцены слишком большой.');return;}try{await loadScene(JSON.parse(await file.text()),true)}catch(err){notify('Неверный JSON: '+err.message)}};
$('clear').onclick=()=>{if(!scene.objects.length)return;if(!confirm('Очистить сцену? Исходные модели и старые игровые сохранения не удалятся.'))return;for(const o of scene.objects)checked(T.remove.entity({id:o.id}));scene=emptyScene();selected=null;renderList();focus();if(persist())notify('Сцена очищена. Модели сохранены.');};
$('family').replaceChildren(...modelFamilies.map((n,i)=>new Option(n,String(i))));choices();renderList();
try{
  const rc=await GamesEngine.ready();const gl=canvas.getContext('webgl2',{antialias:true});if(!gl)throw Error('WebGL 2 недоступен в этом браузере.');
  courierClock=GamesEngine.clock({tickHz:10});restoreCourier();
  T=rc.createEngine({heightField:{width:101,height:101,cellSize:10,originX:-500,originY:-500}}).tools;
  checked(T.look.setBackend({backend:'webgl2',gl}));
  const ops=[{tool:'build.primitive',args:{shape:'box',w:160,h:.04,d:160,color:'#344946'},offset:[0,-.04,0]}];
  for(let i=-80;i<=80;i+=5){const c=i===0?'#8eaa8a':'#516762';ops.push({tool:'build.primitive',args:{shape:'box',w:.025,h:.005,d:160,color:c},offset:[i,0,0]},{tool:'build.primitive',args:{shape:'box',w:160,h:.005,d:.025,color:c},offset:[0,.006,i]});}
  const grid=checked(T.build.fromRecipe({ops,preserveColors:true,stitch:false}));checked(T.build.placeEntity({id:'editor-grid',mesh:grid,x:0,y:0,h:0,allowWater:true,allowUnderground:true}));
  try{const r=await fetch('model-pack/manifest.json');if(!r.ok)throw Error(`HTTP ${r.status}`);manifest=validateManifest(await r.json());}catch(e){notify('Двигатель готов, но каталог машин недоступен: '+e.message);}
  choices();draw();
  await loadMap();
  let saved;try{saved=localStorage.getItem(STORAGE)}catch(e){notify('Хранилище браузера недоступно: '+e.message)}
  if(saved){try{await loadScene(JSON.parse(saved),false)}catch(e){notify('Сохранённая сцена повреждена. Она не удалена: '+e.message)}}else if(manifest.length)notify('Сцена готова. Выбери модель и нажми «Добавить».');
}catch(e){notify('Не удалось запустить редактор: '+e.message);loadStatus('Не удалось запустить: '+e.message,0);$('load-retry').hidden=false;}

async function loadMap(){
  const overlay=$('loading');overlay.hidden=false;$('load-retry').hidden=true;$('load-skip').hidden=true;
  const created=[],chunks=[],fragments=[],actors=[],details=[],markers=[];let water=null;const splitFaces={north:0,south:0};
  try{
    loadStatus('Скачиваем карту…',2);await yieldUI();
    const response=await fetch('assets/uploaded-city.glb');if(!response.ok)throw Error(`Карта недоступна: HTTP ${response.status}`);
    const size=Number(response.headers.get('content-length'))||25122060;
    if(size>64*1024*1024)throw Error('Файл карты превышает допустимый размер.');
    let bytes;
    if(response.body){const reader=response.body.getReader(),parts=[];let got=0;for(;;){const {done,value}=await reader.read();if(done)break;got+=value.length;if(got>64*1024*1024)throw Error('Файл карты слишком большой.');parts.push(value);loadStatus(`Скачиваем карту: ${(got/1048576).toFixed(1)} из ${(size/1048576).toFixed(1)} МБ`,Math.min(25,2+got/size*23));}bytes=new Uint8Array(got);let at=0;for(const p of parts){bytes.set(p,at);at+=p.length;}}
    else bytes=new Uint8Array(await response.arrayBuffer());
    if(bytes.length!==25122060)throw Error('Файл карты загружен не полностью.');
    const model=readCityGeometry(bytes);if(!model.baseColorBytes||!model.hasUV)throw Error('В карте не найдены цветная текстура или UV.');
    loadStatus('Обрабатываем текстуру города…',27);await yieldUI();
    const texture=await importTexture(model.baseColorBytes);
    const nav=createCityNavigation();
    let i=0,triangles=0;
    for(const part of model.spatialChunks(5000,24)){
      nav.addChunk(part);part.color='#ffffff';const split=partitionCityRegions(part,BUILDING_REGIONS);
      for(const [section,source,building] of [['city',split.city,null],...split.objects.map(({id,chunk})=>['fragment',chunk,id])]){
        if(!source)continue;const mesh=checked(T.build.indexed(source)),id=`uploaded-city-${section}-${building||'base'}-${i}`;
        checked(T.build.placeEntity({id,mesh,tag:'uploaded-city',x:0,y:0,h:0,allowWater:true,allowUnderground:true}));created.push(id);
        (section==='city'?chunks:fragments).push({id,bounds:mesh.bounds,building});if(section==='fragment')splitFaces[building]+=source.indices.length/3;
      }
      i++;triangles+=part.indices.length/3;
      if(i%4===0){loadStatus(`Подготавливаем город: ${Math.floor(triangles/model.triangleCount*100)}%`,30+Math.round(triangles/model.triangleCount*55));await yieldUI();}
    }
    if(BUILDING_REGIONS.some(({id})=>!splitFaces[id]))throw Error('Не найден выделенный фрагмент здания.');
    loadStatus('Подготавливаем персонажа и воду…',86);await yieldUI();
    const [characterResponse,colorResponse]=await Promise.all([fetch('assets/kenney-walker.glb'),fetch('assets/kenney-walker-colormap.png')]);
    if(!characterResponse.ok||!colorResponse.ok)throw Error('Не удалось загрузить персонажа.');
    const character=readWalker(await characterResponse.arrayBuffer()),actorTexture=await importTexture(new Uint8Array(await colorResponse.arrayBuffer()));
    for(let f=0;f<9;f++){
      const mesh=checked(T.build.indexed(bakeWalkerFrame(character,f?'walk':'idle',f?(f-1)*character.animations.walk.duration/8:0))),id=`walker-${f}`;
      checked(T.build.placeEntity({id,mesh,tag:'walker',x:0,y:0,h:0,allowWater:true,allowUnderground:true}));actors.push(id);
    }
    // The imported city is never modified. Its lowest vertex is at height 0,
    // so this reversible sea surface cannot cover any original ground or road.
    const sea=checked(T.build.primitive({shape:'box',w:CITY_WATER_SIZE,h:CITY_WATER_DEPTH,d:CITY_WATER_SIZE,color:'#377f91'}));water='city-water';
    checked(T.build.placeEntity({id:water,mesh:sea,x:0,y:0,h:CITY_WATER_TOP-CITY_WATER_DEPTH,allowWater:true,allowUnderground:true}));
    for(const spec of [bridgeDetails(),buildingDetails(),secondBuildingDetails(),...bridgeApproachDetails()]){
      const mesh=checked(T.build.fromRecipe({ops:spec.ops,preserveColors:true,stitch:false}));
      checked(T.build.placeEntity({id:spec.id,mesh,x:spec.x,y:spec.y,h:spec.h,allowWater:true,allowUnderground:true}));details.push(spec.id);
    }
    const marker=checked(T.build.fromRecipe({ops:[
      {tool:'build.primitive',args:{shape:'cylinder',radius:.5,h:.08,segments:12,color:'#d5a431'}},
      {tool:'build.primitive',args:{shape:'cylinder',radius:.12,h:1.8,segments:8,color:'#f5cf4e'},offset:[0,.08,0]},
      {tool:'build.primitive',args:{shape:'sphere',radius:.26,segments:10,color:'#fce46b'},offset:[0,1.88,0]}
    ],preserveColors:true,stitch:false}));
    for(const [i,p] of [PICKUP,DROP_OFF].entries()){const id=`courier-marker-${i}`;checked(T.build.placeEntity({id,mesh:marker,x:p.x,y:p.y,h:p.h+.02,allowWater:true,allowUnderground:true}));markers.push(id);}
    nav.addPlatform(BRIDGE_DECK);for(const ramp of approachRamps())nav.addRamp(ramp);buildingColliders=[nav.addBoxObstacle(BUILDING_COLLIDER),nav.addBoxObstacle(SECOND_COLLIDER)];courierIds=markers;
    detailIds=details;mapIds=chunks.map(c=>c.id);mapChunks=chunks;fragmentChunks=fragments;mapTexture=texture;walkerTexture=actorTexture;walkerIds=actors;waterId=water;navigation=nav;mapVisible=true;$('walk-toggle').disabled=false;$('detail-building').disabled=$('detail-bridge').disabled=$('building-mode').disabled=$('building-target').disabled=false;renderList();
    loadStatus('Передаём карту видеокарте…',90);await yieldUI();focus();
    loadStatus('Город загружен',100);await yieldUI();overlay.hidden=true;
    notify('Карта загружена. Это режим осмотра и расстановки, не готовая игра.');
  }catch(e){
    for(const id of [...created,...actors,...details,...markers,...(water?[water]:[])])T.remove.entity({id});walkerIds=[];walkerTexture=null;waterId=null;detailIds=[];courierIds=[];mapIds=[];mapChunks=[];fragmentChunks=[];buildingColliders=[];mapTexture=null;navigation=null;mapVisible=false;$('walk-toggle').disabled=true;$('detail-building').disabled=$('detail-bridge').disabled=$('building-mode').disabled=$('building-target').disabled=true;
    loadStatus('Не удалось загрузить карту: '+e.message,0);$('load-retry').hidden=false;$('load-skip').hidden=false;notify('Карта не загружена: '+e.message);
  }
}
