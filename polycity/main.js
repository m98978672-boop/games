import { restoreCampaign, startCampaign, markCampaignTheft, cancelCampaign, completeCampaign, campaignTarget, campaignRepairPrice } from './campaign.js';
import { createFrameTelemetry } from './telemetry.js';
import { pedestrianGroup, skipHiddenPedestrian } from './pedestrian-render.js';
import {objCarRecipe,MODEL_LIMITS} from './local-car-import.js';
import {BANSHEE_DFF_URL} from './banshee-source.js';
import {getPackModels} from './traffic-pack-store.js';
import {saveLocalModel,loadLocalModel,clearLocalModel} from './local-model-store.js';
import { createTouchInput, bindHold } from './touch-input.js';
import {createPoliceFire,resetPoliceFire,stepPoliceFire,POLICE_DAMAGE} from './police-fire.js';
import { createFirearm, fire, reload, buyAmmo, aimedTarget, MAX_RESERVE, AMMO_PRICE } from './firearm.js';
import { emitImpact } from './impact-effects.js';
import { loadPhotoHead, loadPhotoBollard } from './photo-character.js';
import { vehicleJobAvailable, startVehicleJob, finishVehicleJob, VEHICLE_JOB_TARGET } from './vehicle-job.js';
import { createWanted, reportCrime, clearWanted, stunOfficer, stepWanted } from './wanted.js?v=heat2';
import { stepPoliceCar } from './police-car.js?v=pursuit1';
import { CITY_NPCS, FLOOR_NPC, npcLine, nearestNpc } from './npcs.js?v=freeroam1';
import { driveCamera } from './drive-camera.js';
import { walkCamera } from './walk-camera.js';
import { configureFreeRoam, freeRoamTarget } from './free-roam.js';
import { contractOffer, stepContract, contractAction } from './contracts.js';
import { enterCar, leaveCar, driveCar, canReportTheft, reportCarTheft } from './vehicles.js?v=theft1';
import { beginTaxi, taxiOffer, taxiTarget, taxiAction, stepTaxi } from './taxi.js';
import { findRoute, clearSegment } from './navigation.js';
import { startRace, stepRace, raceTarget, RACE_PAY } from './races.js';
import { restoreStory } from './story.js';
import { STASHES, restoreStashes, collectStash } from './side-activities.js';
import { SHOPS, shopEntrance, goods, till, createEconomy, price, basketCost, takeItem, returnBasket, checkout, replenish, repairPrice, restoreCondition } from './economy.js';
import { PEOPLE_CLEARANCE, pickResident, movingCarImpact } from './street-life.js';
import { GARAGE, deliveryAction, drive, nearGarage, service, vehicleBlocks } from './delivery.js';
import { RING, createSparring, startSparring, playerPunch, stepSparring, trainingPulse } from './sparring.js';
import { FLOOR_SPAWN, furnitureBlocked, floorElevation, dayLighting } from './floors.js';
import { FERRY_STOPS, FERRY_X, ferryState, nearStop, canBoard, arrivalEstimate } from './ferry.js';
import { stepTraffic, carPose } from './traffic.js?v=theft1';
import { canStealTraffic, stealTrafficCar } from './traffic-theft.js';
import { SIZE, HALF, CELL, SPAWN, createCity, checked, blocked, inside } from './world.js?v=workshop1';

const el = id => document.getElementById(id);
const view = el('view'), canvas = el('scene'), start = el('start'), guide = el('guide'), importDialog = el('import-dialog'), campaignDialog=el('campaign-dialog');
const map = el('minimap'), ctx = map.getContext('2d');
const player = { ...SPAWN, pitch: 0, bob: 0, stride: 0 };
const keys = new Set(), touchInput = createTouchInput(), visited = new Set(), examined = new Set(), mapEntries = new Map();
const held = key => keys.has(key) || touchInput.has(key);
const clearControls = () => { keys.clear(); touchInput.clear(); };
const reduced = matchMedia('(prefers-reduced-motion: reduce)');
let pixelMode = false;
try { pixelMode = localStorage.getItem('polycity.pixelMode') === 'on'; } catch {}
function applyPixelMode() {
  view.classList.toggle('pixel-mode', pixelMode);
  el('pixel-graphics').checked = pixelMode;
}
applyPixelMode();
el('pixel-graphics').onchange = e => {
  pixelMode = e.currentTarget.checked;
  applyPixelMode();
  try { localStorage.setItem('polycity.pixelMode', pixelMode ? 'on' : 'off'); } catch {}
};
let calmCamera = true;
try { calmCamera = localStorage.getItem('polycity.calmCamera') !== 'off'; } catch {}
const steady = () => calmCamera || reduced.matches;
el('calm-camera').checked = calmCamera;
el('calm-camera').onchange = e => {
  calmCamera = e.currentTarget.checked;
  try { localStorage.setItem('polycity.calmCamera', calmCamera ? 'on' : 'off'); } catch {}
};
let thirdPerson=true;
try{thirdPerson=localStorage.getItem('polycity.walkCamera')!=='first';}catch{}
function updateWalkCamera(){
  el('third-person').checked=thirdPerson;
  try{localStorage.setItem('polycity.walkCamera',thirdPerson?'third':'first');}catch{}
}
el('third-person').onchange=e=>{thirdPerson=e.currentTarget.checked;updateWalkCamera();};
updateWalkCamera();
let vehicleCamera='chase';
try{vehicleCamera=localStorage.getItem('polycity.vehicleCamera')==='inside'?'inside':'chase';}catch{}
function toggleVehicleCamera(){
  vehicleCamera=vehicleCamera==='inside'?'chase':'inside';
  try{localStorage.setItem('polycity.vehicleCamera',vehicleCamera);}catch{}
  notify(vehicleCamera==='inside'?'Камера в салоне':'Камера за автомобилем');
}
el('vehicle-camera').onclick=toggleVehicleCamera;
const daylight = [0.60, 0.65, 0.65];
let lightMode = 0, lighting = dayLighting(0), daylightAmount = lighting.sun;
const blend = (a, b, f) => a.map((n, i) => n + (b[i] - n) * f);
el('light-toggle').onclick = () => {
  lightMode = (lightMode + 1) % 3;
  const name = ['Авто: смена дня и ночи', 'День', 'Ночь'][lightMode];
  el('light-toggle').title = name;
  el('light-toggle').setAttribute('aria-label', `Освещение: ${name}`);
  el('light-toggle').setAttribute('aria-pressed', String(lightMode !== 0));
};
const speedKeys = { ArrowUp: 'KeyW', ArrowLeft: 'KeyA', ArrowDown: 'KeyS', ArrowRight: 'KeyD' };
let T, city, playing = false, raf = 0, toastTimer, drag, dragging = false;
let importedCarActive=false, importedSource=null;
const packTrafficActive=new Set();
// Install downloaded meshes incrementally without holding up the start screen.
async function installTrafficPack(){
  let models;try{models=(await getPackModels()).filter(m=>/^[a-zA-Z0-9]+$/.test(m.id)&&Array.isArray(m.ops)&&m.ops.length).sort((a,b)=>a.id.localeCompare(b.id)).slice(0,20);}catch{return;}
  for(let k=0;k<models.length;k++){
    await new Promise(resolve=>setTimeout(resolve,25));
    const model=models[k];
    try{
      const mesh=checked(T.build.fromRecipe({modelId:`cc0-traffic:${model.id}`,ops:model.ops,preserveColors:true,stitch:false}));
      for(let i=k;i<city.cars.length;i+=models.length){
        const id=`car-pack-${i}`,car=city.cars[i];
        checked(T.build.placeEntity({id,mesh,x:0,y:0,h:1.14,tag:'vehicle-material'}));
        city.actors.push({id,pose:()=>carPose(car)});packTrafficActive.add(i);
      }
    }catch(error){console.warn(`Не удалось построить модель ${model.id}`,error);}
  }
}
let last = 0, report = 0, frames = 0, mapTimer = 0, resolution = 1, slowReports = 0, fastReports = 0;
const detailed = new Set();
let lockTime = 0;
let audio, stepGain, stepBuffers, stepIndex = 0, hornBuffer, cityAmbience, sirenGain;
let lastArrival = -1;
let muted = false;
function prepareAudio() {
  try {
    const Audio = window.AudioContext || window.webkitAudioContext;
    if (!Audio || muted) return;
    if (!audio) {
      audio = new Audio();
      stepGain = audio.createGain();
      stepGain.gain.value = .21;
      stepGain.connect(audio.destination);
      stepBuffers = [151, 113, 176, 129].map((freq, seed) => {
        const sound = checked(T.audio.synthesize({ preset: 'step', freq, seed: seed + 1 }));
        const buffer = audio.createBuffer(1, sound.samples, sound.sampleRate);
        buffer.copyToChannel(sound.pcm, 0);
        return buffer;
      });
      const call = checked(T.audio.synthesize({ preset: 'engine', wave: 'sine', freq: 168, duration: .42, decay: 4 }));
      hornBuffer = audio.createBuffer(1, call.samples, call.sampleRate);
      hornBuffer.copyToChannel(call.pcm, 0);
      const water = checked(T.audio.synthesize({ preset: 'step', wave: 'noise', duration: 2, decay: 0, seed: 773 }));
      const waterLoop = audio.createBuffer(1, water.samples, water.sampleRate);
      waterLoop.copyToChannel(water.pcm, 0);
      const ambience = audio.createBufferSource(), filter = audio.createBiquadFilter();
      filter.type = 'lowpass'; filter.frequency.value = 440;
      ambience.buffer = waterLoop; ambience.loop = true;
      cityAmbience = audio.createGain(); cityAmbience.gain.value = 0;
      ambience.connect(filter).connect(cityAmbience).connect(audio.destination);
      ambience.start();
      // A quiet synthesized patrol siren; no external samples or looping files.
      const siren=audio.createOscillator(),lfo=audio.createOscillator(),depth=audio.createGain();
      siren.type='triangle';siren.frequency.value=610;lfo.frequency.value=.8;depth.gain.value=180;
      sirenGain=audio.createGain();sirenGain.gain.value=0;
      lfo.connect(depth).connect(siren.frequency);siren.connect(sirenGain).connect(audio.destination);
      siren.start();lfo.start();
    }
    audio.resume().catch(() => {});
  } catch { /* Exploration remains available without audio. */ }
}
function footstep(running, indoors) {
  if (muted || audio?.state !== 'running' || !stepBuffers) return;
  const source = audio.createBufferSource();
  source.buffer = stepBuffers[stepIndex++ % stepBuffers.length];
  source.playbackRate.value = indoors ? .9 : running ? 1.1 : 1;
  source.connect(stepGain);
  source.start();
}
el('sound-toggle').onclick = () => {
  muted = !muted;
  el('sound-toggle').setAttribute('aria-pressed', muted);
  el('sound-toggle').title = muted ? 'Включить звук' : 'Выключить звук';
  if (muted && sirenGain && audio?.state==='running') sirenGain.gain.setTargetAtTime(0,audio.currentTime,.03);
  if (!muted && playing) prepareAudio();
};
const sparring = createSparring();
const wanted = createWanted();
const policeFire=createPoliceFire();
let nextHeal = 0, streetPunchAt = -Infinity, roadHitAt = -Infinity, painAt = -Infinity;
const nearRing = () => playing && !activeFleet() && !city?.van.driving && !floorRoom && !aboard && Math.hypot(player.x-RING.x,player.y-RING.y) < 2.7;
function sparAction() {
  if (sparring.active) { sparring.active = false; sparring.strikeAt = 0; nextHeal = sceneTime + 2; return; }
  if (!nearRing() || (guide.open||importDialog.open||campaignDialog.open) || floorDialog.open) return;
  startSparring(sparring, sceneTime);
  city.sparPose.fallAt=-Infinity;
  Object.assign(player, { x: RING.x, y: RING.y, yaw: 0, pitch: 0, bob: 0 });
  notify('Спарринг: F — удар, удерживай G — блок');
}
function impactAt(x,y,h,t,kind='hit') {
  if (!city || !emitImpact(city.effects,{x,y,h},t,kind)) return;
  if(kind==='crash'){
    const fx=el('impact-flash');fx.classList.remove('active');void fx.offsetWidth;fx.classList.add('active');
  }
}
function punch() {
  if (!playing || (guide.open||importDialog.open||campaignDialog.open) || floorDialog.open) return;
  if (!sparring.active) {
    if (city.van.driving || activeFleet() || aboard || floorRoom || sceneTime-streetPunchAt<.50 || sceneTime-roadHitAt<.7) return;
    const resident=pickResident(city.people,player,sceneTime);
    if (!resident) return;
    const p=resident.pose(sceneTime);
    // An intervening solid partition still blocks an interaction.
    for (const f of [.25,.5,.75]) if (blocked(city,player.x+(p.x-player.x)*f,player.y+(p.y-player.y)*f,.10)) return;
    streetPunchAt=sceneTime;
    const reaction=resident.hit(sceneTime);
    impactAt(p.x,p.y,(p.h??1.25)+.98,sceneTime);
    const reported=reportCrime(wanted);
    notify(reported?'Драка замечена: полиция вызвана!':reaction==='stunned'?'Прохожий присел и прикрылся руками.':'Прохожий отшатнулся и прикрылся руками.');
    return;
  }
  const result = playerPunch(sparring, player, sceneTime);
  if (!result) return;
  if(result==='hit'||result==='win'){city.sparPose.hitAt=sceneTime;impactAt(RING.x,RING.opponentY,2.23,sceneTime);}
  const hands = el('spar-hands');
  hands.classList.remove('striking'); void hands.offsetWidth; hands.classList.add('striking');
  if (result === 'win') finishSparring();
  else if (result === 'miss') el('spar-status').textContent = 'Промах — подойди и повернись к сопернику';
}
function finishSparring() {
  city.sparPose.fallAt=sceneTime;
  nextHeal=sceneTime+2;
  notify('Победа в спарринге! Партнёр поднимется через несколько секунд.');
}
function pulse() {
  if(!playing || !sparring.active || (guide.open||importDialog.open||campaignDialog.open) || floorDialog.open) return;
  const occluded=[.25,.5,.75].some(f=>blocked(city,player.x+(RING.x-player.x)*f,player.y+(RING.opponentY-player.y)*f,.07));
  const result=trainingPulse(sparring,player,sceneTime,occluded);
  if(!result) return;
  const fx=el('pulse-fx');
  fx.classList.remove('fire');void fx.offsetWidth;fx.classList.add('fire');
  if (result==='win') finishSparring();
  else el('spar-status').textContent=result==='hit'?'Импульс попал':'Импульс прошёл мимо';
}
el('spar-pulse').onclick=pulse;
el('spar-action').onclick = sparAction;
el('spar-punch').onclick = punch;
el('street-punch').onclick = punch;

function canUseFirearm(){
  return playing && !(guide.open||importDialog.open||campaignDialog.open) && !floorDialog.open && !floorRoom && !aboard && !sparring.active && !city.van.driving && !activeFleet();
}
function toggleFirearm(){
  if(!canUseFirearm())return;
  firearm.selected=!firearm.selected;
  notify(firearm.selected?'Пистолет: F — выстрел, Q — перезарядка':'Пистолет убран: F — удар');
}
function reloadFirearm(){
  if(!canUseFirearm()||!firearm.selected)return;
  const count=reload(firearm);
  if(count){saveEconomy();notify(`Перезаряжено: ${firearm.mag} / ${firearm.reserve}`);}
  else notify(firearm.reserve?'Магазин полон.':'Нет патронов: запас можно купить у сервиса.');
}
function fireSound(){
  if(muted||audio?.state!=='running')return;
  try{
    const osc=audio.createOscillator(),gain=audio.createGain(),now=audio.currentTime;
    osc.type='triangle';osc.frequency.setValueAtTime(155,now);osc.frequency.exponentialRampToValueAtTime(45,now+.11);
    gain.gain.setValueAtTime(.14,now);gain.gain.exponentialRampToValueAtTime(.001,now+.12);
    osc.connect(gain).connect(audio.destination);osc.start(now);osc.stop(now+.13);
  }catch{}
}
function fireWeapon(){
  if(!canUseFirearm()||!firearm.selected)return;
  const result=fire(firearm,sceneTime);
  if(result==='cooldown')return;
  if(result==='empty'){notify('Магазин пуст: Q — перезарядить.');return;}
  saveEconomy();fireSound();
  const flash=el('weapon-flash');flash.classList.remove('fire');void flash.offsetWidth;flash.classList.add('fire');
  const targets=city.people.map(person=>({kind:'resident',person,pose:person.pose(sceneTime)}));
  if(city.officer.active)targets.push({kind:'officer',person:city.policeResident,pose:city.policeResident.pose(sceneTime)});
  const target=aimedTarget(player,targets,(a,b)=>clearSegment(a,b,(x,y,r)=>blocked(city,x,y,r)||trafficBlocks(x,y,r)||vehicleBlocks(city.van,x,y,r)||otherFleetBlocks(x,y,r)||policeCarBlocks(x,y,r),.07));
  for(const person of city.people){const p=person.pose(sceneTime);if(Math.hypot(p.x-player.x,p.y-player.y)<12)person.startle(sceneTime);}
  const escalated=target?.kind==='officer' && wanted.level<2;
  reportCrime(wanted,target?.kind==='officer'?2:1);
  if(target){
    // Existing non-lethal reactions keep named mission characters available.
    target.person.hit(sceneTime);target.person.hit(sceneTime);target.person.hit(sceneTime);
    if(target.kind==='officer')stunOfficer(wanted);
    impactAt(target.pose.x,target.pose.y,(target.pose.h??1.25)+.95,sceneTime);
    firearm.hitAt=sceneTime;
  }
  notify(escalated?'Нападение на полицейского: две звезды!':target?'Попадание. Полиция вызвана!':'Выстрел замечен: полиция вызвана!');
}
function purchaseAmmo(){
  if(!canUseFirearm()||Math.hypot(player.x-GARAGE.x,player.y-GARAGE.y)>5)return;
  const paid=buyAmmo(firearm,economy.cash);
  if(!paid){notify(economy.cash<AMMO_PRICE?'Не хватает монет на патроны.':'Запас патронов полон.');return;}
  economy.cash-=paid;saveEconomy();notify(`Патроны пополнены. −${paid} монет.`);
}
el('weapon-toggle').onclick=toggleFirearm;
el('weapon-fire').onclick=fireWeapon;
el('weapon-reload').onclick=reloadFirearm;
el('ammo-buy').onclick=purchaseAmmo;

for (const button of [el('spar-guard'),el('street-guard')]) bindHold(button,'KeyG',touchInput);
let floorRoom = null, pendingEntry;
let destination, aboard = false, exitAtDock = false, sceneTime = 0;
let mapBase, positionLabel = '', currentPlace;
const clock = GamesEngine.clock({ tickHz: 60 });
const diagnostics=createFrameTelemetry();
let diagnosticsEnabled=false, diagnosticsSampling=false, lastRenderStats=null;
function diagnosticReport() {
  const s=diagnostics.snapshot();
  const fmt=x=>x===null?'—':x.toFixed(1);
  el('diagnostics-report').textContent=!s.enabled?'Замер выключен.':!s.raw.length?'Замер включён. Закрой справку и поиграй, чтобы собрать кадры.':
    `Кадров: ${s.raw.length} · FPS: ${fmt(s.fps)}\np50: ${fmt(s.p50)} мс · p95: ${fmt(s.p95)} мс · p99: ${fmt(s.p99)} мс\nПоследний кадр: ${lastRenderStats?.drawCalls ?? '—'} draw calls, ${lastRenderStats?.drawnTris ?? '—'} треугольников\n3D-буфер: ${lastRenderStats?.width ?? '—'} × ${lastRenderStats?.height ?? '—'} · DPR: ${devicePixelRatio}`;
  el('diagnostics-export').disabled=!s.raw.length;
}
el('diagnostics-toggle').onchange=e=>{diagnosticsEnabled=e.currentTarget.checked;diagnostics.setEnabled(diagnosticsEnabled);lastRenderStats=null;diagnosticReport();};
el('diagnostics-reset').onclick=()=>{diagnostics.reset();lastRenderStats=null;diagnosticReport();};
el('diagnostics-export').onclick=()=>{
  const data={schema:1,seed:7742,kind:'requestAnimationFrame intervals, milliseconds',...diagnostics.snapshot(),
    viewport:{width:innerWidth,height:innerHeight,dpr:devicePixelRatio},render:{width:lastRenderStats?.width??null,height:lastRenderStats?.height??null,scale:lastRenderStats?.scale??null,drawCalls:lastRenderStats?.drawCalls??null,triangles:lastRenderStats?.drawnTris??null},
    environment:{userAgent:navigator.userAgent},notes:'No GPU time; samples exclude hidden tabs and dialogs. Context and physical device should be recorded separately.'};
  if(!data.raw.length)return;
  const url=URL.createObjectURL(new Blob([JSON.stringify(data,null,2)],{type:'application/json'}));
  const link=document.createElement('a');link.href=url;link.download='polycity-frame-samples.json';link.click();setTimeout(()=>URL.revokeObjectURL(url),1000);
};


function mapToggle() {
  const open = view.classList.toggle('map-open');
  el('map-toggle').setAttribute('aria-pressed', open);
}
el('map-toggle').onclick = mapToggle;
el('guide-toggle').onclick = () => {
  if(campaignDialog.open)return;
  clearControls();
  if (document.pointerLockElement === canvas) document.exitPointerLock();
  diagnostics.sample(0,false);
  diagnosticReport();
  guide.showModal();
  el('guide-toggle').setAttribute('aria-expanded', 'true');
};
guide.addEventListener('close', () => el('guide-toggle').setAttribute('aria-expanded', 'false'));
el('import-toggle').onclick=()=>{
  if(campaignDialog.open)return;
  clearControls();
  if(document.pointerLockElement===canvas)document.exitPointerLock();
  diagnostics.sample(0,false);
  importDialog.showModal();
};
function applyLocalCar(){
  if(!city || !T || !importedSource)throw Error('Сначала дождись загрузки города и выбери OBJ.');
  const result=objCarRecipe(importedSource.obj,importedSource.mtl,{up:el('import-up').value,reverse:el('import-reverse').checked});
  const mesh=checked(T.build.fromRecipe({modelId:'local-car',ops:result.ops,preserveColors:true,stitch:false}));
  checked(T.build.placeEntity({id:'local-car:sport',mesh,x:0,y:0,h:1.14,tag:'vehicle-material'}));
  importedCarActive=true;
  el('import-status').textContent=`Готово: ${importedSource.name}, ${result.triangles} треугольников. Модель заменяет спортивное купе. Текстуры не загружаются.`;
  el('import-reset').disabled=false;
}
async function rememberLocalCar(){
  try{
    await saveLocalModel({obj:importedSource.obj,mtl:importedSource.mtl,name:importedSource.name,up:el('import-up').value,reverse:el('import-reverse').checked});
    el('import-status').textContent+=' Сохранено в этом браузере.';return true;
  }catch{
    el('import-status').textContent+=' Хранилище недоступно: модель действует только до перезагрузки.';return false;
  }
}
function decodeLocalDff(buffer){
  return new Promise((resolve,reject)=>{
    const worker=new Worker(new URL('./dff-worker.js',import.meta.url),{type:'module'});
    const timer=setTimeout(()=>{worker.terminate();reject(Error('Превышено время обработки DFF.'));},15000);
    worker.onmessage=({data})=>{clearTimeout(timer);worker.terminate();data.ok?resolve(data.data):reject(Error(data.error));};
    worker.onerror=()=>{clearTimeout(timer);worker.terminate();reject(Error('Не удалось разобрать DFF.'));};
    worker.postMessage(buffer,[buffer]);
  });
}
async function applyDffBuffer(buffer,name){
  const converted=await decodeLocalDff(buffer),previous=importedSource,previousUp=el('import-up').value;
  importedSource={...converted,name};el('import-up').value='z';
  try{applyLocalCar();}catch(error){importedSource=previous;el('import-up').value=previousUp;throw error;}
  return rememberLocalCar();
}
async function downloadBanshee(){
  if(!city || !T)throw Error('Дождись загрузки города.');
  const controller=new AbortController(),timer=setTimeout(()=>controller.abort(),15000);
  try{
    const response=await fetch(BANSHEE_DFF_URL,{mode:'cors',credentials:'omit',signal:controller.signal});
    if(!response.ok)throw Error(`Сайт вернул ошибку ${response.status}.`);
    const reader=response.body?.getReader();if(!reader)throw Error('Ответ сайта пустой.');
    const chunks=[];let size=0;
    while(true){const {done,value}=await reader.read();if(done)break;size+=value.byteLength;if(size>MODEL_LIMITS.bytes){await reader.cancel();throw Error('Файл больше 4 МБ.');}chunks.push(value);}
    const data=new Uint8Array(size);let offset=0;for(const chunk of chunks){data.set(chunk,offset);offset+=chunk.length;}
    return await applyDffBuffer(data.buffer,'banshee.dff');
  } finally {clearTimeout(timer);}
}
async function tryBanshee(){
  const button=el('auto-banshee');button.disabled=true;
  for(const id of ['import-files','import-reset','import-up','import-reverse'])el(id).disabled=true;
  el('import-status').textContent='Загружаем и преобразуем Banshee…';
  try{const persisted=await downloadBanshee();return {ok:true,persisted};}
  catch(error){el('import-status').textContent=`Автозагрузка не удалась: ${error.message}. Сайт или браузер может блокировать запрос. Скачай DFF по ссылке ниже и выбери файл вручную.`;return {ok:false,persisted:false};}
  finally{button.disabled=false;el('import-files').disabled=false;el('import-up').disabled=false;el('import-reverse').disabled=false;el('import-reset').disabled=!importedCarActive;}
}
el('auto-banshee').onclick=tryBanshee;
el('import-files').addEventListener('change',async event=>{
  const input=event.currentTarget,files=Array.from(input.files||[]);input.value='';if(!files.length)return;
  const objs=files.filter(f=>/\.obj$/i.test(f.name)),mtls=files.filter(f=>/\.mtl$/i.test(f.name)),dffs=files.filter(f=>/\.dff$/i.test(f.name));
  try{
    if(files.some(f=>f.size>MODEL_LIMITS.bytes))throw Error('Файл слишком большой: максимум 4 МБ.');
    if(dffs.length===1 && files.length===1){await applyDffBuffer(await dffs[0].arrayBuffer(),dffs[0].name);return;}
    if(objs.length!==1||mtls.length>1||files.length!==objs.length+mtls.length)throw Error('Выбери один DFF либо один OBJ и, при наличии, один MTL. ZIP и TXD не поддерживаются.');
    const [obj,mtl]=await Promise.all([objs[0].text(),mtls[0]?.text()||Promise.resolve('')]);
    const previous=importedSource;importedSource={obj,mtl,name:objs[0].name};
    try{applyLocalCar();}catch(error){importedSource=previous;throw error;}
    await rememberLocalCar();
  }catch(error){el('import-status').textContent=`Не удалось загрузить: ${error.message}`;}
});
for(const id of ['import-up','import-reverse'])el(id).addEventListener('change',async()=>{
  if(!importedSource)return;
  try{applyLocalCar();await rememberLocalCar();}catch(error){el('import-status').textContent=`Не удалось применить: ${error.message}`;}
});
el('import-reset').onclick=async()=>{
  try{await clearLocalModel();}catch{el('import-status').textContent='Не удалось очистить хранилище браузера; попробуй ещё раз.';return;}
  importedCarActive=false;importedSource=null;el('import-reset').disabled=true;
  el('import-status').textContent='Исходное купе восстановлено, сохранённая модель удалена.';
};
function pointerLock() {
  if (!matchMedia('(pointer: fine)').matches || !canvas.requestPointerLock) return;
  try { canvas.requestPointerLock()?.catch(() => {}); } catch { /* Drag look remains available. */ }
}
start.addEventListener('click', () => {
  playing = true;
  view.classList.add('playing');
  canvas.focus({ preventScroll: true });
  prepareAudio();
});
el('overview').onclick = () => {
  if (sparring.active) sparAction();
  leaveFloor();
  if (city?.van.driving) city.van.speed = 0;
  if (activeFleet()) activeFleet().speed=0;
  playing = false;
  clearControls();
  view.classList.remove('playing');
  if (document.pointerLockElement === canvas) document.exitPointerLock();
  start.focus();
};
function notify(message) {
  const toast = el('toast');
  toast.textContent = message;
  toast.hidden = false;
  clearTimeout(toastTimer);
  toastTimer = setTimeout(() => { toast.hidden = true; }, 3900);
}
const SAVE_KEY = 'polycity.progress.v1';
function saveProgress() {
  try { localStorage.setItem(SAVE_KEY, JSON.stringify({ visited: [...visited], examined: [...examined] })); }
  catch { /* Storage is optional in private or embedded sessions. */ }
}
function updateProgress() {
  el('progress').textContent = `Городских мест посещено: ${visited.size}`;
  for (const [name, item] of mapEntries) item.classList.toggle('visited', visited.has(name));
}
function loadProgress() {
  try {
    const data = JSON.parse(localStorage.getItem(SAVE_KEY));
    for (const place of city.interiors) {
      if (Array.isArray(data?.visited) && (data.visited.includes(place.name) || data.visited.includes(place.legacyName))) visited.add(place.name);
      if (Array.isArray(data?.examined) && (data.examined.includes(place.name) || data.examined.includes(place.legacyName))) examined.add(place.name);
    }
  } catch { /* Invalid saves do not block the game. */ }
  updateProgress();
}
el('reset-progress').onclick = () => {
  if (!city || !confirm('Очистить журнал посещённых мест?')) return;
  visited.clear(); examined.clear(); saveProgress(); updateProgress();
};
const floorDialog = el('floor-dialog');
function entranceNear() {
  if (!city || aboard || floorRoom) return null;
  let best = null, distance = 2.2;
  for (const entry of city.entries) {
    if (entry.walkIn) continue;
    const d = Math.hypot(player.x - entry.x, player.y - entry.y);
    if (d < distance) { best = entry; distance = d; }
  }
  return best;
}
function chooseFloor(entry) {
  if (!entry || floorDialog.open || (guide.open||importDialog.open||campaignDialog.open)) return;
  clearControls();
  if (document.pointerLockElement === canvas) document.exitPointerLock();
  pendingEntry = entry;
  el('floor-title').textContent = entry.name;
  const select = el('floor-number');
  select.replaceChildren(...Array.from({ length: entry.floors }, (_, i) => new Option(`Этаж ${i + 1} · ${floorElevation(i + 1).toFixed(1)} м`, i + 1)));
  select.value = floorRoom?.floor || 1;
  diagnostics.sample(0,false);
  floorDialog.showModal();
}
el('floor-form').onsubmit = e => {
  e.preventDefault();
  const entry = pendingEntry, floor = Number(el('floor-number').value);
  if (!entry || !Number.isInteger(floor) || floor < 1 || floor > entry.floors) return;
  const outside = floorRoom?.outside ?? { ...player };
  floorRoom = { entry, floor, outside, interior: city.getFloor(entry) };
  currentPlace = null;
  Object.assign(player, FLOOR_SPAWN);
  view.classList.add('indoors');
  floorDialog.close();
  canvas.focus();
};
el('floor-cancel').onclick = () => floorDialog.close();
function leaveFloor() {
  if (!floorRoom) return;
  Object.assign(player, floorRoom.outside);
  floorRoom = null;
  view.classList.remove('indoors');
  canvas.focus();
}
el('floor-action').onclick = () => chooseFloor(floorRoom?.entry || entranceNear());
el('floor-exit').onclick = leaveFloor;
function takeFerry() {
  if (!playing || (guide.open||importDialog.open||campaignDialog.open) || floorRoom || city.van.driving || activeFleet()) return;
  const ferry = ferryState(sceneTime,city.ferrySchedule);
  if (aboard) {
    if (ferry.ramp > .8) leaveFerry(ferry);
    else {
      exitAtDock = !exitAtDock;
      notify(exitAtDock ? 'Выход на следующей остановке' : 'Запрос на остановку отменён');
    }
    return;
  }
  if (!canBoard(ferry, player.x, player.y)) return;
  aboard = true;
  exitAtDock = false;
  player.yaw = Math.PI / 2;
  player.pitch = 0;
  notify(`Речной маршрут · далее: ${FERRY_STOPS[ferry.nextIndex].name}`);
}
function leaveFerry(ferry) {
  aboard = false;
  exitAtDock = false;
  const stop = FERRY_STOPS[ferry.index];
  Object.assign(player, { x: stop.x + 1.15, y: stop.y, yaw: Math.PI / 2, pitch: 0, bob: 0 });
  notify(`Остановка: ${stop.name}`);
}
el('ferry-action').onclick = takeFerry;
const ECON_KEY='polycity.economy.v1';
let savedEconomy;try{savedEconomy=JSON.parse(localStorage.getItem(ECON_KEY));}catch{}
const economy=createEconomy(savedEconomy);
const story=restoreStory(savedEconomy?.story,economy.wages);
const campaign=restoreCampaign(savedEconomy?.campaign);
let job=null, race=null, taxiJob=null;
let taxiDone=Number.isSafeInteger(savedEconomy?.taxiDone)&&savedEconomy.taxiDone>=0?savedEconomy.taxiDone:0;
let racesDone=Number.isSafeInteger(savedEconomy?.racesDone)&&savedEconomy.racesDone>=0?savedEconomy.racesDone:0;
let vehicleJobDone=savedEconomy?.vehicleJobDone===true;
let jobsDone=Number.isSafeInteger(savedEconomy?.jobsDone)&&savedEconomy.jobsDone>=0?savedEconomy.jobsDone:0;
const foundStashes=restoreStashes(savedEconomy?.stashes);
const firearm=createFirearm(savedEconomy?.firearm);
let nextRestock=90;
function saveEconomy(){try{localStorage.setItem(ECON_KEY,JSON.stringify({...economy,stashes:[...foundStashes],jobsDone,
  story:savedEconomy?.story,campaign:campaign??savedEconomy?.campaign,racesDone,taxiDone,vehicleJobDone,firearm:{mag:firearm.mag,reserve:firearm.reserve},fleetConditions:city ? Object.fromEntries(city.fleet.filter(c=>!c.fromTraffic).map(c=>[c.id,c.condition])) : (savedEconomy?.fleetConditions ?? {}),deliveryCondition:city?.van.condition ?? restoreCondition(savedEconomy?.deliveryCondition),deliveryPhase:savedEconomy?.deliveryPhase}));}catch{}}
function shopInteraction(){
  if(!playing||floorRoom||aboard||city.van.driving||activeFleet()||sparring.active||(guide.open||importDialog.open||campaignDialog.open)||floorDialog.open) return null;
  const shop=SHOPS.find(s=>Math.abs(player.x-s.x)<7.5&&Math.abs(player.y-s.y)<7.1);
  if(!shop) return null;
  const counter=till(shop);
  if(Math.hypot(counter.x-player.x,counter.y-player.y)<1.55 && economy.shop===shop.id) return {shop};
  const items=city.retailDisplays.filter(r=>goods[r.id].shop===shop.id);
  const item=items.filter(r=>Math.hypot(r.x-player.x,r.y-player.y)<1.52)
    .sort((a,b)=>Math.hypot(a.x-player.x,a.y-player.y)-Math.hypot(b.x-player.x,b.y-player.y))[0];
  return item?{shop,item}:null;
}
function shopAction(){
  const action=shopInteraction();if(!action)return false;
  const {shop,item}=action;
  if(item){
    const result=takeItem(economy,shop.id,item.id);
    notify({taken:`В корзине: ${item.name}. Оплати на кассе.`,other:'Сначала оплати или верни текущую корзину.',empty:'Товар закончился.',full:'В корзину помещается не больше пяти товаров.'}[result]);
  }else{
    const amount=basketCost(economy);
    if(checkout(economy,shop.id)){saveEconomy();notify(`Покупка оплачена: ${amount} монет.`);}
    else notify('На покупку не хватает монет. Можно вернуть корзину.');
  }
  return true;
}
el('shop-action').onclick=shopAction;
el('shop-return').onclick=()=>{returnBasket(economy);notify('Товары возвращены на полку.');};
function nearbyNpc(){
  if(!playing||aboard||city.van.driving||activeFleet()||sparring.active||(guide.open||importDialog.open||campaignDialog.open)||floorDialog.open)return null;
  if(floorRoom){
    const pose=city.floorResident.pose(sceneTime);
    return nearestNpc([{...FLOOR_NPC,...pose}],player,2.1,n=>clearSegment(player,n,(x,y,r)=>furnitureBlocked(floorRoom.interior.style,x,y,r),.1));
  }
  return nearestNpc(CITY_NPCS,player,2.1,n=>clearSegment(player,n,(x,y,r)=>blocked(city,x,y,r),.1));
}
function talkNpc(){
  const npc=nearbyNpc();if(!npc)return false;
  if(npc.role==='mechanic' && campaign?.stage==='meet'){
    if(job||race||taxiJob){notify('Сначала заверши или отмени текущую поездку.');return true;}
    clearControls();if(document.pointerLockElement===canvas)document.exitPointerLock();
    saveEconomy();diagnostics.sample(0,false);campaignDialog.showModal();return true;
  }
  if(npc.role==='mechanic' && campaign?.stage==='drive'){notify('Кувалда: фургон нужен у автосервиса на бульваре.');return true;}
  if(npc.role==='mechanic' && campaign?.stage==='done'){
    notify(campaign.choice==='agree'?'Кувалда: спасибо за честную работу. Тебе скидка на ремонт.':'Кувалда: я помню угон. Ремонт обойдётся дороже.');return true;
  }
  notify(npcLine(npc.role,{freeRoam:true}));return true;
}
el('npc-action').onclick=talkNpc;
function chooseCampaign(choice){
  if(!campaignDialog.open||job||race||taxiJob||!startCampaign(campaign,choice))return;
  saveEconomy();campaignDialog.close();
  notify(choice==='agree'?'Кувалда: договорились. Сядь в фургон и пригони его к сервису.':'Ты решил угнать фургон. При посадке полиция объявит розыск.');
}
el('campaign-agree').onclick=()=>chooseCampaign('agree');
el('campaign-steal').onclick=()=>chooseCampaign('steal');
el('campaign-cancel').onclick=()=>{if(cancelCampaign(campaign)){saveEconomy();notify('Первая смена отложена. Вернись к Кувалде, чтобы начать снова.');}};

el('shop-use').onclick=()=>{
  const id=['meal','bun','water'].find(id=>economy.owned[id]>0);
  if(!id||sparring.active||sparring.hp>=100)return;
  economy.owned[id]--;sparring.hp=Math.min(100,sparring.hp+({meal:38,bun:22,water:11}[id]));saveEconomy();notify(`${goods[id].name}: здоровье восстановлено.`);
};
window.addEventListener('keydown', e => {
  if ((guide.open||importDialog.open||campaignDialog.open) || floorDialog.open || e.ctrlKey || e.metaKey || e.altKey) return;
  if (e.code === 'KeyM' && !e.repeat) mapToggle();
  if (!playing) return;
  const key = speedKeys[e.code] || e.code;
  if (['KeyW','KeyA','KeyS','KeyD','ShiftLeft','ShiftRight','KeyG','Space'].includes(key) && (key!=='Space'||city.van.driving||activeFleet())) {
    e.preventDefault(); keys.add(key);
  }
  if (e.code === 'KeyX' && !e.repeat && (city.van.driving || activeFleet())) exitVehicle();
  if (e.code === 'KeyC' && !e.repeat && (city.van.driving || activeFleet())) toggleVehicleCamera();
  if (e.code === 'KeyV' && !e.repeat && !city.van.driving && !activeFleet()) {thirdPerson=!thirdPerson;updateWalkCamera();notify(thirdPerson?'Камера за персонажем':'Камера от первого лица');}
  if (e.code === 'KeyL' && !e.repeat) toggleLights();
  if (e.code === 'KeyH' && !e.repeat) useHorn();
  if (e.code === 'KeyT' && !e.repeat) serviceVan();
  if (e.code === 'KeyQ' && !e.repeat) {if(sparring.active)pulse();else reloadFirearm();}
  if (e.code === 'KeyZ' && !e.repeat) toggleFirearm();
  if (e.code === 'KeyF' && !e.repeat) {if(firearm.selected && canUseFirearm())fireWeapon();else punch();}
  if (e.code === 'KeyE' && !e.repeat) {
    if (floorRoom) { if (!talkNpc()) leaveFloor(); }
    else if (activeFleet()) useFleet();
    else if (canUseVan()) useVan();
    else if (nearbyFleet() || nearbyTraffic()) useFleet();
    else if (sparring.active || nearRing()) sparAction();
    else if (aboard || canBoard(ferryState(sceneTime,city.ferrySchedule), player.x, player.y)) takeFerry();
    else {
      if (shopAction() || talkNpc()) return;
      const entry = entranceNear();
      if (entry) chooseFloor(entry);
    }
  }
  if (e.code === 'KeyR' && !e.repeat) {
    if (sparring.active) sparAction();
    leaveFloor();
    aboard = exitAtDock = false;
    city.van.driving = false; city.van.speed = 0; city.van.braking = false;
    for(const c of city.fleet){c.driving=false;c.speed=0;c.braking=false;}
    if(taxiJob){taxiJob=null;notify('Заказ такси отменён.');}
    Object.assign(player, SPAWN, { pitch: 0, bob: 0, stride: 0 });
  }
});
window.addEventListener('keyup', e => keys.delete(speedKeys[e.code] || e.code));
window.addEventListener('blur', () => { clearControls(); drag = null; dragging = false; });
document.addEventListener('visibilitychange', () => { if (document.hidden) { diagnostics.sample(0,false); clearControls(); drag = null; dragging = false; if(sirenGain && audio?.state==='running')sirenGain.gain.setTargetAtTime(0,audio.currentTime,.03); } });
const look = (dx, dy) => {
  player.yaw = (player.yaw + dx * .0029) % (Math.PI * 2);
  player.pitch = Math.max(-1.42, Math.min(1.42, player.pitch - dy * .0029));
};
document.addEventListener('pointerlockchange', () => { lockTime = performance.now(); });
document.addEventListener('mousemove', e => {
  if (playing && document.pointerLockElement === canvas && performance.now() - lockTime > 100) {
    look(Math.max(-180, Math.min(180, e.movementX)), Math.max(-180, Math.min(180, e.movementY)));
  }
});
canvas.addEventListener('pointerdown', e => {
  if(playing && e.button===0 && document.pointerLockElement===canvas){fireWeapon();return;}
  if (!playing || e.button !== 0 || document.pointerLockElement === canvas) return;
  drag = { x: e.clientX, y: e.clientY, id: e.pointerId, touch: e.pointerType === 'touch' };
  dragging = false;
  canvas.setPointerCapture(e.pointerId);
});
canvas.addEventListener('pointermove', e => {
  if (!drag || drag.id !== e.pointerId || document.pointerLockElement === canvas) return;
  const dx = e.clientX - drag.x, dy = e.clientY - drag.y;
  if (Math.abs(dx) + Math.abs(dy) > 1) dragging = true;
  look(dx, dy);
  drag.x = e.clientX; drag.y = e.clientY;
});
canvas.addEventListener('pointerup', e => {
  if (drag?.id === e.pointerId && !dragging && !drag.touch) pointerLock();
  drag = null;
});
canvas.addEventListener('lostpointercapture', () => { drag = null; });
for (const b of el('touch').querySelectorAll('button')) bindHold(b,b.dataset.key,touchInput);
const activeFleet = () => city?.fleet.find(c=>c.driving) || null;
const otherFleetBlocks = (x,y,r=.33,except=null) => city.fleet.some(c=>c!==except && vehicleBlocks(c,x,y,r));
const nearbyFleet = () => playing && !floorRoom && !aboard && !sparring.active && !city.van.driving && city.fleet.find(c=>Math.hypot(player.x-c.x,player.y-c.y)<3.1 && clearSegment(player,c,(x,y,r)=>blocked(city,x,y,r),.1));
const nearbyTraffic = () => playing && !floorRoom && !aboard && !sparring.active && !city.van.driving && !activeFleet() && city.cars.find(c=>canStealTraffic(c,player,city.fleet) && clearSegment(player,carPose(c),(x,y,r)=>blocked(city,x,y,r),.1));
const vanNearby = () => city && Math.hypot(player.x-city.van.x,player.y-city.van.y)<3.1;
const canUseVan = () => playing && !activeFleet() && !floorRoom && !aboard && !sparring.active && (city.van.driving || vanNearby());
function toggleLights() {
  const v=activeFleet() || (city?.van.driving?city.van:null); if(v) v.lights=!v.lights;
}
let lastHorn=-Infinity;
function useHorn() {
  if(!playing || (guide.open||importDialog.open||campaignDialog.open) || floorDialog.open || !(city?.van.driving || activeFleet()) || sceneTime-lastHorn<.6)return;
  lastHorn=sceneTime;
  const car=activeFleet()||city.van;
  for(const person of city.people){
    const p=person.pose(sceneTime);
    if(Math.hypot(p.x-car.x,p.y-car.y)<8 && clearSegment(car,p,(x,y,r)=>blocked(city,x,y,r),.1))person.startle(sceneTime);
  }
  // The reaction still works with muted audio or a suspended AudioContext.
  if(muted || audio?.state!=='running')return;
  const oscillator=audio.createOscillator(), envelope=audio.createGain(), t=audio.currentTime;
  oscillator.type='triangle';oscillator.frequency.value=298;
  envelope.gain.setValueAtTime(.13,t);envelope.gain.exponentialRampToValueAtTime(.001,t+.26);
  oscillator.connect(envelope);envelope.connect(audio.destination);oscillator.start();oscillator.stop(t+.27);
}
function serviceVan() {
  if (!playing || !(city?.van.driving || activeFleet()) || (guide.open||importDialog.open||campaignDialog.open) || floorDialog.open) return;
  const van=activeFleet() || city.van;
  if(Math.abs(van.speed)>1.4 || (!nearGarage(van) && van.condition!==0) || van.condition===100)return;
  const cost=campaignRepairPrice(repairPrice(van.condition,!nearGarage(van)),campaign);
  if(economy.cash<cost){notify(`Для ремонта нужно ${cost} монет. Заработай на тайниках или заданиях.`);return;}
  const result=service(van,(x,y,r)=>blocked(city,x,y,r)||trafficBlocks(x,y,r)||pedestrianBlocks(x,y,r,sceneTime)||otherFleetBlocks(x,y,r,van)||policeCarBlocks(x,y,r)||(van!==city.van&&vehicleBlocks(city.van,x,y,r)));
  if (result==='tow') Object.assign(player,{x:van.x,y:van.y,yaw:van.yaw,pitch:0,bob:0});
  if(result==='tow'||result==='repair') { economy.cash-=cost; saveEconomy(); }
  if (result) notify({tow:`${van.name||'Фургон'} отбуксирован и отремонтирован. −${cost} монет.`,repair:`${van.name||'Фургон'} отремонтирован. −${cost} монет.`,busy:'Место у сервиса занято. Повтори вызов через несколько секунд.'}[result]);
}
el('van-lights').onclick=toggleLights;
el('van-horn').onclick=useHorn;
el('van-service').onclick=serviceVan;
const brakeButton=el('van-brake');
bindHold(brakeButton,'Space',touchInput);
function trafficBlocks(x,y,r) {
  for(const car of city.cars) {
    if(car.taken)continue; // A taken car is already covered by otherFleetBlocks.
    const p=carPose(car);
    if(Math.abs(x-p.x)<(car.alongY?.85:1.68)+r && Math.abs(y-p.y)<(car.alongY?1.68:.85)+r) return true;
  }
  return false;
}
function policeCarBlocks(x,y,r=.33){
  return city.policeCar.active && vehicleBlocks(city.policeCar,x,y,r);
}
function pedestrianBlocks(x,y,r,t) {
  if (Math.hypot(x-RING.x,y-RING.opponentY)<r+.34) return true;
  if(city.officer.active && Math.hypot(x-city.officer.x,y-city.officer.y)<r+(PEOPLE_CLEARANCE-.33))return true;
  return city.people.some(actor=>{const p=actor.pose(t);return Math.hypot(x-p.x,y-p.y)<r+(PEOPLE_CLEARANCE-.33);});
}
function startContract(){
  if(!playing||(guide.open||importDialog.open||campaignDialog.open)||floorDialog.open||!city.van.driving||city.van.phase!==3||job||race||taxiJob||campaign?.stage==='drive'||Math.abs(city.van.speed)>=1.4)return;
  const offer=contractOffer(jobsDone);
  job={...offer,left:offer.seconds,loaded:false};
  notify(`${job.name}: забери груз. На рейс ${job.seconds} с.`);
}
el('contract-action').onclick=startContract;
el('race-action').onclick=()=>{
  if(!playing||(guide.open||importDialog.open||campaignDialog.open)||floorDialog.open||job||race||taxiJob||campaign?.stage==='drive')return;
  race=startRace(city.van);
  if(race)notify('Заезд начался: проедь три точки на северном бульваре за 70 секунд.');
};
el('taxi-start').onclick=()=>{
  if(!playing||(guide.open||importDialog.open||campaignDialog.open)||floorDialog.open||job||race||taxiJob||campaign?.stage==='drive')return;
  taxiJob=beginTaxi(activeFleet(),taxiDone);
  if(taxiJob)notify(`Заказ такси: ${taxiJob.name}. Пассажир ждёт у места посадки.`);
};
el('cancel-job').onclick=()=>{ if(job||race||taxiJob){job=null;race=null;taxiJob=null;notify('Задание отменено, можно взять его снова.');} };
function useFleet(exitOnly=false){
  if(!playing||floorRoom||aboard||sparring.active||city.van.driving||(guide.open||importDialog.open||campaignDialog.open)||floorDialog.open)return;
  const car=activeFleet();
  if(car){
    if(!exitOnly){
      const pay=finishVehicleJob(car,vehicleJobDone);
      if(pay){vehicleJobDone=true;economy.cash+=pay;saveEconomy();notify(`Седан доставлен в сервис. +${pay} монет. Розыск остаётся до ухода или задержания.`);return;}
    }
    if(taxiJob && !exitOnly){
      const result=taxiAction(taxiJob,car);
      if(result==='loaded'){notify(`Пассажир сел. Следующая остановка: ${taxiJob.to.name}.`);return;}
      if(result==='paid'){const pay=taxiJob.pay;taxiJob=null;taxiDone++;economy.cash+=pay;saveEconomy();notify(`Пассажир доставлен. +${pay} монет.`);return;}
    }
    const result=leaveCar(car,player,(x,y)=>blocked(city,x,y)||vehicleBlocks(city.van,x,y)||otherFleetBlocks(x,y,.33,car)||trafficBlocks(x,y,.33)||policeCarBlocks(x,y)||pedestrianBlocks(x,y,.33,sceneTime));
    if(result==='exit'){keys.delete('Space'); touchInput.clearAction('Space'); if(taxiJob){taxiJob=null;notify('Заказ такси отменён: водитель вышел.');}}
    else if(result==='moving')notify('Остановись перед выходом.');
    else if(result==='noExit')notify('Рядом нет безопасного места для выхода. Переставь машину.');
    return;
  }
  let candidate=nearbyFleet();
  if(!candidate){
    const traffic=nearbyTraffic();
    if(traffic && stealTrafficCar(traffic,player,city.fleet,city.cars.indexOf(traffic))){
      Object.assign(player,{x:traffic.x,y:traffic.y,yaw:traffic.yaw,pitch:0,bob:0});currentPlace=null;
      reportCrime(wanted);notify('Машина из потока угнана: полиция вызвана!');
      return;
    }
  }
  if(candidate&&enterCar(candidate,player)){
    Object.assign(player,{x:candidate.x,y:candidate.y,yaw:candidate.yaw,pitch:0,bob:0});currentPlace=null;
    if(startVehicleJob(candidate,vehicleJobDone)){
      reportCrime(wanted);
      notify('Угон замечен: полиция вызвана! Доставь седан к сервису и остановись. Награда 90 монет.');
    } else if(reportCarTheft(candidate)){
      reportCrime(wanted);notify(`Угон замечен: полиция вызвана! ${candidate.name}.`);
    } else notify(`${candidate.name}: W/S — газ и тормоз, A/D — руль, E — выход.`);
  }
}
el('car-action').onclick=()=>useFleet();
function useVan(exitOnly=false) {
  if (!canUseVan() || (guide.open||importDialog.open||campaignDialog.open) || floorDialog.open) return;
  if(job && !exitOnly){
    const result=contractAction(job,city.van);
    if(result==='loaded'){notify(`Груз принят. Следующая остановка: ${job.to.name}.`);return;}
    if(result==='paid'){
      economy.cash+=job.pay;
      notify(`${job.name}: выполнено. +${job.pay} монет.`);
      job=null;jobsDone++;saveEconomy();return;
    }
  }
  if(!exitOnly && campaign?.stage==='drive'){
    const pay=completeCampaign(campaign,city.van,GARAGE);
    if(pay){const credited=Math.min(pay,1e9-economy.cash);economy.cash+=credited;saveEconomy();notify(`Первая смена: фургон доставлен. +${credited} монет. Поговори с Кувалдой.`);return;}
  }
  const result = deliveryAction(city.van,player,(x,y)=>blocked(city,x,y)||otherFleetBlocks(x,y)||trafficBlocks(x,y,.33)||policeCarBlocks(x,y)||pedestrianBlocks(x,y,.33,sceneTime),exitOnly);
  if(result==='enter' && markCampaignTheft(campaign)){reportCrime(wanted,1);saveEconomy();notify('Фургон угнан: полиция объявила розыск.');}
  if (city.van.driving) { Object.assign(player,{x:city.van.x,y:city.van.y,yaw:city.van.yaw,pitch:0,bob:0}); currentPlace=null; }
  const message = {moving:'Сбавь скорость, прежде чем выходить.', noExit:'Рядом нет безопасного места для выхода. Переставь машину.'}[result];
  if (result==='exit') { city.van.braking=false; keys.delete('Space'); touchInput.clearAction('Space'); }
  if(message) notify(message);
}
el('van-action').onclick=()=>useVan();
function drivenVehicle(){ return activeFleet() || (city.van.driving ? city.van : null); }
function exitVehicle(){ if(activeFleet()) useFleet(true); else if(city.van.driving) useVan(true); }
el('vehicle-exit').onclick=exitVehicle;
function applyRoadImpact(hit,t) {
  roadHitAt=t; painAt=t; nextHeal=t+4;
  sparring.hp=Math.max(0,sparring.hp-hit.damage);
  const side=hit.alongY?Math.sign(player.x-hit.x)||1:Math.sign(player.y-hit.y)||1;
  for (const direction of [side,-side]) {
    const x=hit.alongY?hit.x+direction*1.49:player.x;
    const y=hit.alongY?player.y:hit.y+direction*1.49;
    if (!blocked(city,x,y) && !trafficBlocks(x,y,.33) && !policeCarBlocks(x,y) && !vehicleBlocks(city.van,x,y) && !otherFleetBlocks(x,y) && !pedestrianBlocks(x,y,.33,t)) {
      player.x=x;player.y=y;break;
    }
  }
  if (!sparring.hp) {
    clearWanted(wanted);
    Object.assign(player,{...SPAWN,pitch:0,bob:0,stride:0});
    notify('Машина сбила тебя. Ты снова на бульваре; HP восстановится.');
  } else notify(`Машина задела тебя: −${hit.damage} HP`);
}
function tick(dt, t) {
  sceneTime = t;
  if(taxiJob&&playing&&!(guide.open||importDialog.open||campaignDialog.open)&&!floorDialog.open){
    const result=stepTaxi(taxiJob,activeFleet(),dt);
    if(result){taxiJob=null;notify({late:'Время заказа истекло.',broken:'Такси сломано: заказ отменён.',abandoned:'Заказ такси отменён.'}[result]);}
  }
  if(race&&playing&&!(guide.open||importDialog.open||campaignDialog.open)&&!floorDialog.open){
    const result=stepRace(race,city.van,dt);
    if(result==='checkpoint')notify(`Контрольная точка ${race.index}/3. Следующая: ${raceTarget(race).name}.`);
    else if(result==='finish'){race=null;racesDone++;economy.cash+=RACE_PAY;saveEconomy();notify(`Финиш! Награда: +${RACE_PAY} монет.`);}
    else if(result){race=null;notify({late:'Время вышло. Заезд отменён.',broken:'Фургон сломан. Заезд отменён.',abandoned:'Заезд отменён: ты вышел из фургона.'}[result]);}
  }
  if(job&&playing&&!(guide.open||importDialog.open||campaignDialog.open)&&!floorDialog.open){
    const result=stepContract(job,city.van,dt);
    if(result){job=null;notify(result==='late'?'Время вышло. Рейс отменён.':'Фургон сломан. Рейс отменён.');}
  }
  if(campaign?.stage==='drive' && city.van.condition===0 && cancelCampaign(campaign)){saveEconomy();notify('Фургон сломан. Отремонтируй его и вернись к Кувалде, чтобы повторить.');}
  if(t>=nextRestock && !economy.shop){nextRestock=t+90;replenish(economy);saveEconomy();}
  const exposed=playing && !city.van.driving && !activeFleet() && !floorRoom && !aboard && !(guide.open||importDialog.open||campaignDialog.open) && !floorDialog.open;
  if(exposed&&!sparring.active){
    const reward=collectStash(foundStashes,player.x,player.y);
    if(reward){economy.cash+=reward;saveEconomy();notify(`Тайник ${foundStashes.size}/${STASHES.length} · +${reward} монет`);}
  }
  const vulnerable=exposed && t-roadHitAt>=1.5;
  const before=vulnerable?city.cars.map(carPose):null;
  const crossers=playing?city.people.filter(p=>p.id.startsWith('cross:')).map(p=>p.pose(t-dt)):undefined;
  stepTraffic(city.cars, t, dt, [city.van,...city.fleet,...(city.policeCar.active?[city.policeCar]:[])], crossers);
  if (before) for (let i=0;i<before.length;i++) {
    if(city.cars[i].taken)continue;
    const hit=movingCarImpact(before[i],carPose(city.cars[i]),player,dt);
    if (hit) { applyRoadImpact(hit,t);break; }
  }
  if (playing) for (const person of city.people) {
    const result=person.step(t,dt,(x,y)=>(exposed && Math.hypot(x-player.x,y-player.y)<PEOPLE_CLEARANCE) ||
      (vehicleBlocks(city.van,x,y,.43)||otherFleetBlocks(x,y,.43)||policeCarBlocks(x,y,.43)) || (person.id.startsWith('cross:') && trafficBlocks(x,y,.43)),{
      player,available:exposed&&!sparring.active,
      blocked:(x,y)=>blocked(city,x,y,.36)||vehicleBlocks(city.van,x,y,.36)||otherFleetBlocks(x,y,.36)||trafficBlocks(x,y,.36),
      visible:(a,b)=>clearSegment(a,b,(x,y,r)=>blocked(city,x,y,r),.1)
    });
    if(result==='warn')notify('Прохожий замахивается! Отойди или удерживай G.');
    if(result==='hit' && exposed && !sparring.active && t-roadHitAt>=.7){
      const guarded=held('KeyG'),damage=guarded?3:12;
      sparring.hp=Math.max(0,sparring.hp-damage);painAt=t;roadHitAt=t;nextHeal=t+4;
      if(!sparring.hp){clearWanted(wanted);Object.assign(player,{...SPAWN,pitch:0,bob:0,stride:0});notify('Ты потерял сознание и очнулся на бульваре.');}
      else notify(guarded?`Блок: −${damage} HP`:`Прохожий ударил тебя: −${damage} HP`);
    }
  }
  if(playing && !(guide.open||importDialog.open||campaignDialog.open) && !floorDialog.open){
    const available=exposed&&!sparring.active;
    const driving=Boolean(city.van.driving||activeFleet());
    const target=drivenVehicle()||player;
    const response=wanted.level?stepPoliceCar(city.policeCar,target,dt,{
      driving,blocked:(x,y,r)=>blocked(city,x,y,r),
      occupied:(x,y,r)=>vehicleBlocks(city.van,x,y,r)||otherFleetBlocks(x,y,r)||trafficBlocks(x,y,r)||pedestrianBlocks(x,y,r,t),
      visible:(a,b)=>clearSegment(a,b,(x,y,r)=>blocked(city,x,y,r),.1)
    }):{seen:false,arrested:false};
    const policeResult=stepWanted(wanted,player,dt,{
      canSpawn:available||driving,canArrest:available,canPursue:available||driving,seenByVehicle:response.seen,
      blocked:(x,y)=>blocked(city,x,y,.36)||vehicleBlocks(city.van,x,y,.36)||otherFleetBlocks(x,y,.36)||trafficBlocks(x,y,.36)||policeCarBlocks(x,y,.36),
      visible:(a,b)=>clearSegment(a,b,(x,y,r)=>blocked(city,x,y,r),.1)
    });
    if(policeResult==='escaped'){resetPoliceFire(policeFire);notify('Ты ушёл от полиции. Розыск снят.');}
    const fireEvent=stepPoliceFire(policeFire,city.officer,player,t,{
      enabled:wanted.level>=2 && available,
      visible:(a,b)=>clearSegment(a,b,(x,y,r)=>blocked(city,x,y,r)||trafficBlocks(x,y,r)||vehicleBlocks(city.van,x,y,r)||otherFleetBlocks(x,y,r)||policeCarBlocks(x,y,r),.08)
    });
    if(fireEvent==='warn')notify('Полиция целится! Укройся за стеной или машиной.');
    if(fireEvent==='hit'){
      fireSound();impactAt(city.officer.x,city.officer.y,2.25,t);
      sparring.hp=Math.max(0,sparring.hp-POLICE_DAMAGE);painAt=t;roadHitAt=t;nextHeal=t+4;
      if(!sparring.hp){
        clearWanted(wanted);resetPoliceFire(policeFire);clearControls();
        for(const car of city.fleet)if(car.heistActive)car.heistActive=false;
        job=null;race=null;taxiJob=null;cancelCampaign(campaign);
        const fee=Math.min(35,economy.cash);economy.cash-=fee;returnBasket(economy);saveEconomy();
        Object.assign(player,{...SPAWN,pitch:0,bob:0,stride:0});sparring.hp=50;
        notify(`Ты потерял сознание. Лечение: ${fee} монет; ты вернулся на бульвар.`);
      }else notify(`Полицейский попал: −${POLICE_DAMAGE} HP`);
    }
    if(policeResult==='arrested'||response.arrested){
      if(response.arrested)clearWanted(wanted);
      resetPoliceFire(policeFire);
      const driven=drivenVehicle();
      if(driven){driven.driving=false;driven.speed=0;driven.braking=false;}
      for(const car of city.fleet)if(car.heistActive)car.heistActive=false;
      job=null;race=null;taxiJob=null;cancelCampaign(campaign);clearControls();
      const fine=Math.min(35,economy.cash);economy.cash-=fine;returnBasket(economy);saveEconomy();
      Object.assign(player,{...SPAWN,pitch:0,bob:0,stride:0});nextHeal=t+2;
      notify(`Полиция задержала тебя. Штраф: ${fine} монет; ты вернулся на бульвар.`);
    }
  } else {
    resetPoliceFire(policeFire);city.officer.aiming=false;
  }
  if (aboard) {
    const ferry = ferryState(t,city.ferrySchedule);
    if (exitAtDock && ferry.ramp > .8) leaveFerry(ferry);
    else {
      player.x = FERRY_X + .6;
      player.y = ferry.y;
      currentPlace = null;
      return;
    }
  }
  if (!playing || (guide.open||importDialog.open||campaignDialog.open) || floorDialog.open) return;
  if(floorRoom) city.floorResident.step(t,dt,(x,y)=>Math.hypot(x-player.x,y-player.y)<PEOPLE_CLEARANCE);
  if(activeFleet()){
    const car=activeFleet(),axis=(a,b)=>Number(held(a))-Number(held(b));
    const damage=driveCar(car,dt,axis('KeyW','KeyS'),axis('KeyD','KeyA'),
      (x,y,r)=>blocked(city,x,y,r)||vehicleBlocks(city.van,x,y,r)||otherFleetBlocks(x,y,r,car)||trafficBlocks(x,y,r)||policeCarBlocks(x,y,r)||pedestrianBlocks(x,y,r,t),held('Space'));
    if(damage){impactAt(car.x+Math.sin(car.yaw)*1.9,car.y+Math.cos(car.yaw)*1.9,1.65,t,'crash');saveEconomy();notify(car.condition?`Удар: −${damage}% состояния автомобиля`:'Автомобиль сломан. T — эвакуатор.');}
    Object.assign(player,{x:car.x,y:car.y,yaw:car.yaw,bob:0});currentPlace=null;return;
  }
  if (city.van.driving) {
    const axis=(a,b)=>Number(held(a))-Number(held(b));
    const damage=drive(city.van,dt,axis('KeyW','KeyS'),axis('KeyD','KeyA'),
      (x,y,r)=>blocked(city,x,y,r)||otherFleetBlocks(x,y,r)||trafficBlocks(x,y,r)||policeCarBlocks(x,y,r)||pedestrianBlocks(x,y,r,t),held('Space'));
    if (damage) {impactAt(city.van.x+Math.sin(city.van.yaw)*1.9,city.van.y+Math.cos(city.van.yaw)*1.9,1.65,t,'crash');saveEconomy();}
    if (damage) notify(city.van.condition ? `Удар: −${damage}% состояния фургона` : 'Фургон не едет. T — вызвать ремонт и эвакуацию.');
    Object.assign(player,{x:city.van.x,y:city.van.y,yaw:city.van.yaw,bob:0});
    currentPlace=null;
    return;
  }
  const floorPerson=floorRoom ? city.floorResident.pose(t) : null;
  const blockedNow = floorRoom ? (x,y) => furnitureBlocked(floorRoom.interior.style,x,y) || Math.hypot(x-floorPerson.x,y-floorPerson.y)<.67
    : (x,y) => blocked(city,x,y) || vehicleBlocks(city.van,x,y) || otherFleetBlocks(x,y) || trafficBlocks(x,y,.33) || policeCarBlocks(x,y) || pedestrianBlocks(x,y,.33,t);
  const guarding = held('KeyG');
  const result = stepSparring(sparring, player, t, guarding);
  if (result) {
    if(result==='hurt'||result==='guard'||result==='loss')painAt=t;
    el('spar-status').textContent = ({ warn: 'Замах — поставь блок или отойди', guard: 'Блок: −4 HP', hurt: 'Получен удар: −19 HP', dodged: 'Удар мимо' })[result] || '';
    if (result === 'loss') {
      nextHeal = t + 3;
      Object.assign(player, { ...SPAWN, pitch: 0, bob: 0, stride: 0 });
      notify('Спарринг окончен. Ты на бульваре — HP восстановится.');
    } else if (result === 'left') { nextHeal = t + 2; notify('Ты вышел из зоны спарринга.'); }
  }
  city.sparPose.swing = sparring.strikeAt ? -0.7 + 1.7 * Math.max(0, 1 - (sparring.strikeAt - t) / .53) : 0;
  if (!sparring.active && t >= nextHeal) sparring.hp = Math.min(100, sparring.hp + dt * 16);
  const f = Number(held('KeyW')) - Number(held('KeyS'));
  const s = Number(held('KeyD')) - Number(held('KeyA'));
  const len = Math.hypot(f, s);
  let targetBob = 0;
  if (len > 0 && (!exposed || t-roadHitAt>.60)) {
    const running = held('ShiftLeft') || held('ShiftRight');
    const dist = dt * (sparring.active ? (guarding ? 2.4 : 4.2) : running ? 10 : 5.8) / len;
    const x = player.x + (f * Math.sin(player.yaw) + s * Math.cos(player.yaw)) * dist;
    const y = player.y + (f * Math.cos(player.yaw) - s * Math.sin(player.yaw)) * dist;
    const beforeX = player.x, beforeY = player.y;
    if (!blockedNow(x, player.y)) player.x = x;
    if (!blockedNow(player.x, y)) player.y = y;
    const previousStep = Math.floor(player.stride / Math.PI);
    player.stride += Math.hypot(player.x - beforeX, player.y - beforeY) * 3.7;
    if (Math.floor(player.stride / Math.PI) > previousStep) footstep(running, Boolean(currentPlace || floorRoom));
    if (player.x !== beforeX || player.y !== beforeY) targetBob = Math.sin(player.stride) * .042;
  }
  player.bob += (targetBob - player.bob) * Math.min(1, dt * 14);
  if (floorRoom) return;
  currentPlace = city.interiors.find(p => inside(p, player.x, player.y));
  if (currentPlace && !visited.has(currentPlace.name)) {
    visited.add(currentPlace.name);
    saveProgress(); updateProgress();
    notify(`Место посещено: ${currentPlace.name}`);
  }
}
const u = x => (x + HALF) * map.width / SIZE;
const v = y => (HALF - y) * map.height / SIZE;
function buildMap() {
  for (const place of [...city.interiors, ...FERRY_STOPS, GARAGE, ...city.fleet.map(c=>Object.assign(c,{exact:true,color:c.id==='taxi'?'#f5ca54':c.id==='sedan'?'#ef8a75':c.id==='sport'?'#ef735c':c.id==='suv'?'#99b58a':'#8bc4d1'})), ...SHOPS.map(s=>({...s,...shopEntrance(s),exact:true,color:'#f0ce74',retail:true}))]) {
    const isDock = FERRY_STOPS.includes(place);
    const item = document.createElement('li');
    const dot = document.createElement('i');
    dot.style.background = place === GARAGE ? '#efac70' : isDock ? '#8cd2df' : place.color;
    const button = document.createElement('button');
    button.type = 'button';
    button.append(dot, place.name);
    button.setAttribute('aria-pressed', 'false');
    button.onclick = () => {
      destination = destination === place ? null : place;
      for (const [name, entry] of mapEntries) entry.firstElementChild.setAttribute('aria-pressed', name === destination?.name);
      drawMap();
    };
    item.append(button);
    el('map-list').append(item);
    mapEntries.set(place.name, item);
  }
  mapBase = document.createElement('canvas');
  mapBase.width = map.width; mapBase.height = map.height;
  const c = mapBase.getContext('2d');
  c.fillStyle = '#21383e'; c.fillRect(0, 0, map.width, map.height);
  const factor = map.width / SIZE;
  for (const { x, y, isPark, footprints } of city.map) {
    c.fillStyle = isPark ? '#466554' : '#3a5155';
    c.fillRect(u(x - 11.5), v(y + 11.5), 23 * factor, 23 * factor);
    for (const p of footprints) {
      c.fillStyle = p.color || '#7a9391';
      c.fillRect(u(x + p.x - p.w / 2), v(y + p.y + p.d / 2), p.w * factor, p.d * factor);
    }
  }
  c.fillStyle = '#52878c'; c.fillRect(0, 0, 5, map.height);
  c.strokeStyle = '#a9c9b52c'; c.lineWidth = 2;
  c.beginPath(); c.moveTo(u(0), 0); c.lineTo(u(0), map.height); c.moveTo(0, v(0)); c.lineTo(map.width, v(0)); c.stroke();
}
function updateStreetLabel() {
  const elLabel=el('street-label');
  let best=null, near=4.3;
  if(playing && !floorRoom && !aboard && !city.van.driving && !activeFleet()) for(const item of city.streetLabels) {
    const x=item.x-player.x,y=item.y-player.y,d=Math.hypot(x,y);
    if(d>near || x*Math.sin(player.yaw)+y*Math.cos(player.yaw)<d*.85) continue;
    near=d;best=item;
  }
  elLabel.hidden=!best;
  if(best) elLabel.textContent=best.name;
}
let routeCache=null;
function drawMap() {
  updateStreetLabel();
  if(sirenGain && audio?.state==='running'){
    const d=Math.hypot(player.x-city.policeCar.x,player.y-city.policeCar.y);
    const audible=playing && !muted && !floorRoom && !(guide.open||importDialog.open||campaignDialog.open) && city.policeCar.active;
    sirenGain.gain.setTargetAtTime(audible?Math.pow(Math.max(0,1-d/75),2)*.035:0,audio.currentTime,.15);
  }
  const interaction=shopInteraction();
  const npc=nearbyNpc();
  el('npc-action').hidden=!npc;
  if(npc)el('npc-action').textContent=`Поговорить: ${npc.name} · E`;
  el('economy-panel').hidden=!playing;
  el('wallet').textContent=`${economy.cash} монет · Тайники ${foundStashes.size}/${STASHES.length}`;
  const basket=Object.entries(economy.basket).map(([id,n])=>`${goods[id].name} ×${n}`).join(', ');
  el('basket-summary').textContent=basket?`${basket} · ${basketCost(economy)} монет`:'';
  el('shop-return').hidden=!basket;
  el('inventory').textContent=Object.entries(economy.owned).filter(([,n])=>n).map(([id,n])=>`${goods[id].name} ×${n}`).join(', ');
  el('shop-use').hidden=sparring.active||sparring.hp>=100||!['meal','bun','water'].some(id=>economy.owned[id]);
  el('shop-action').hidden=!interaction;
  if(interaction) el('shop-action').textContent=interaction.item?`В корзину: ${interaction.item.name} · ${price(economy,interaction.item.id)} монет · E`:`Оплатить ${basketCost(economy)} монет · E`;
  const sparPanel = el('spar-panel');
  sparPanel.hidden = !playing;
  view.classList.toggle('wanted-active',playing && wanted.level>0);
  el('wanted-status').hidden=!playing || !wanted.level;
  el('wanted-status').textContent=wanted.level?`${'★'.repeat(wanted.level)} РОЗЫСК · ${city.officer.aiming?'полиция целится':city.policeCar.active?'патруль на машине':wanted.officer.active?'полиция в городе':'полиция вызвана'} · до ухода ${Math.ceil(wanted.remaining)} с`:'';
  el('hp-meter').value = sparring.hp;
  el('hp-value').textContent = `${Math.ceil(sparring.hp)} / 100`;
  el('spar-action').hidden = !(nearRing() || sparring.active);
  el('spar-action').textContent = sparring.active ? 'Выйти из спарринга · E' : 'Начать спарринг · E';
  el('spar-controls').hidden = !sparring.active;
  const streetJab=playing && sceneTime-streetPunchAt<.27 && !city.van.driving && !activeFleet() && !floorRoom && !aboard;
  const hurt=playing && sceneTime-painAt<.45;
  const hostile=playing && !floorRoom && !aboard && !city.van.driving && !activeFleet() && !sparring.active && city.people.some(p=>p.isHostile?.() && Math.hypot(p.pose(sceneTime).x-player.x,p.pose(sceneTime).y-player.y)<8);
  el('street-guard').hidden=!hostile;
  el('street-guard').setAttribute('aria-pressed',String(held('KeyG')));
  el('spar-hands').hidden = !playing || !(sparring.active || streetJab || hurt || (hostile&&(held('KeyG'))));
  el('spar-hands').classList.toggle('hurt',hurt);
  el('spar-hands').classList.toggle('street-jab',streetJab);
  el('road-hit').hidden = !playing || sceneTime-painAt>.36;
  el('hit-marker').hidden=!playing || Math.min(sceneTime-streetPunchAt,sceneTime-city.sparPose.hitAt,sceneTime-(firearm.hitAt??-Infinity))>.22;
  el('weapon-controls').hidden=!canUseFirearm();
  el('weapon-toggle').textContent=firearm.selected?'Убрать · Z':'Пистолет · Z';
  el('weapon-fire').hidden=el('weapon-reload').hidden=!firearm.selected;
  el('weapon-ammo').textContent=firearm.selected?`${firearm.mag} / ${firearm.reserve}`:'';
  el('weapon-view').hidden=!canUseFirearm()||!firearm.selected;
  el('ammo-buy').hidden=!canUseFirearm() || Math.hypot(player.x-GARAGE.x,player.y-GARAGE.y)>5 || firearm.reserve>=MAX_RESERVE;
  el('street-punch').hidden = firearm.selected || !playing || !!floorRoom || aboard || city.van.driving || activeFleet() || sparring.active || !pickResident(city.people,player,sceneTime);
  el('spar-hands').classList.toggle('guarding', held('KeyG'));
  el('spar-opponent').value = sparring.opponent;
  el('spar-guard').setAttribute('aria-pressed', String(held('KeyG')));
  const { van } = city;
  const mechanic=CITY_NPCS.find(n=>n.role==='mechanic');
  const target = taxiJob?taxiTarget(taxiJob):job?(job.loaded?job.to:job.from):race?raceTarget(race):campaignTarget(campaign,mechanic,van,GARAGE);
  const offer=contractOffer(jobsDone);
  el('contract-action').hidden=!playing||!van.driving||van.phase!==3||Boolean(job)||Boolean(race)||Boolean(taxiJob)||campaign?.stage==='drive'||Math.abs(van.speed)>=1.4;
  el('contract-action').textContent=`Рейс: ${offer.name} · ${offer.pay} монет`;
  el('contract-status').textContent=activeFleet()?.heistActive?'Угон: доставь седан в сервис · 90 монет':taxiJob?`${taxiJob.name} · ${taxiJob.loaded?'везти пассажира':'забрать пассажира'} · ${Math.ceil(taxiJob.left)} с`:job?`${job.name} · ${job.loaded?'доставить':'забрать'} · ${Math.ceil(job.left)} с`:race?`Заезд ${race.index}/3 · ${Math.ceil(race.left)} с`:'';
  el('race-action').hidden=!playing||Boolean(job)||Boolean(race)||Boolean(taxiJob)||campaign?.stage==='drive'||!startRace(van);
  el('taxi-start').hidden=!playing||Boolean(job)||Boolean(race)||Boolean(taxiJob)||campaign?.stage==='drive'||!beginTaxi(activeFleet(),taxiDone);
  el('taxi-start').textContent=`Заказ такси: ${taxiOffer(taxiDone).name} · ${taxiOffer(taxiDone).pay} монет`;
  el('cancel-job').hidden=!playing||(!job&&!race&&!taxiJob);
  el('campaign-cancel').hidden=!playing||campaign?.stage!=='drive';
  const owned=activeFleet()||nearbyFleet(),trafficCandidate=!owned&&nearbyTraffic();
  el('car-action').hidden=!playing||!(owned||trafficCandidate);
  const deliveryCar=owned?.driving && owned.heistActive && Math.hypot(owned.x-GARAGE.x,owned.y-GARAGE.y)<4;
  el('car-action').textContent=trafficCandidate?'Угнать остановившуюся машину · E':owned?.driving?(deliveryCar?'Сдать седан · E':taxiJob&&Math.hypot(owned.x-target.x,owned.y-target.y)<4.4?(taxiJob.loaded?'Высадить пассажира · E':'Посадить пассажира · E'):'Выйти из машины · E'):vehicleJobAvailable(owned,vehicleJobDone)?'Угнать седан · розыск · E':canReportTheft(owned)?`Угнать: ${owned.name} · E`:`Сесть: ${owned?.name||'автомобиль'} · E`;
  el('vehicle-exit').hidden=!playing || !drivenVehicle();
  el('van-action').hidden = !canUseVan();
  const cargoTarget=job ? (job.loaded?job.to:job.from) : null;
  el('van-action').textContent = van.driving && campaign?.stage==='drive' && nearGarage(van) && Math.abs(van.speed)<1.4 ? 'Передать фургон · E' : van.driving ? (cargoTarget && Math.hypot(cargoTarget.x-van.x,cargoTarget.y-van.y)<4.4 ? (!job.loaded?'Забрать груз · E':'Передать груз · E') : 'Выйти из фургона · E') : 'Сесть в фургон · E';
  el('delivery-hud').hidden = !playing || !!floorRoom || sparring.active || !drivenVehicle();
  el('delivery-step').textContent = campaign?.stage==='drive' && van.driving ? 'Первая смена · к сервису' : '';
  const vanTools=el('van-tools');
  const driven=activeFleet()||(van.driving?van:null);
  vanTools.hidden=!driven || !playing;
  el('van-condition').value=driven?.condition??van.condition;
  el('van-condition-text').textContent=`Кузов ${driven?.condition??van.condition}%`;
  el('van-lights').setAttribute('aria-pressed',String(Boolean(driven?.lights)));
  brakeButton.setAttribute('aria-pressed',String(Boolean(driven?.braking)));
  el('van-service').hidden=!driven || driven.condition===100 || !(nearGarage(driven)||driven.condition===0);
  el('van-service').disabled=!!driven && Math.abs(driven.speed)>1.4;
  el('van-service').textContent=driven?`${driven.condition===0&&!nearGarage(driven)?'Эвакуатор':'Ремонт'} · ${repairPrice(driven.condition,driven.condition===0&&!nearGarage(driven))} монет · T`:'';
  el('vehicle-camera').hidden=!driven;
  el('vehicle-camera').textContent=vehicleCamera==='inside'?'Камера сзади · C':'Камера в салоне · C';
  el('van-speed').textContent = driven ? `${driven.name||'Фургон'} · ${Math.round(Math.abs(driven.speed)*3.6)} км/ч` : '';
  const floorButton = el('floor-action'), exitButton = el('floor-exit');
  const entrance = playing && !van.driving && !activeFleet() && entranceNear();
  floorButton.hidden = !(entrance || (playing && floorRoom));
  floorButton.textContent = floorRoom ? 'Выбрать этаж' : 'Выбрать этаж · E';
  exitButton.hidden = !(playing && floorRoom);
  const hh = Math.floor(lighting.minutes / 60), mm = Math.floor(lighting.minutes % 60);
  el('city-time').textContent = `${String(hh).padStart(2,'0')}:${String(mm).padStart(2,'0')}`;
  if (playing && floorRoom) {
    el('ferry-panel').hidden = true;
    el('waypoint').hidden = true;
    const label = `${floorRoom.entry.name} · этаж ${floorRoom.floor}`;
    if (label !== positionLabel) el('location').textContent = positionLabel = label;
    return;
  }
  ctx.drawImage(mapBase, 0, 0);
  ctx.fillStyle = '#e7ab9a'; ctx.fillRect(u(RING.x)-4,v(RING.y)-4,8,8);
  for (const p of city.interiors) {
    ctx.beginPath(); ctx.arc(u(p.x), v(p.y), 6.5, 0, Math.PI * 2);
    ctx.strokeStyle = '#152833'; ctx.lineWidth = 2; ctx.stroke();
    ctx.fillStyle = visited.has(p.name) ? '#e5ff9a' : '#ffd28f'; ctx.fill();
  }
  for (const p of city.interiors) {
    ctx.fillStyle = '#edf6d4'; ctx.fillRect(u(p.x) - 3, v(p.y - 8) - 3, 6, 6);
  }
  const ferry = ferryState(sceneTime,city.ferrySchedule);
  if (cityAmbience && audio.state === 'running') {
    const shore = Math.max(0, Math.min(1, (-player.x - 102) / 51));
    const wave = .65 + .27 * Math.sin(sceneTime * 1.5);
    cityAmbience.gain.setTargetAtTime(playing && !muted ? shore * wave * .13 : 0, audio.currentTime, .18);
    if (ferry.docked && ferry.index !== lastArrival) {
      lastArrival = ferry.index;
      const gain = 1 - Math.min(1, Math.hypot(player.x - FERRY_X, player.y - ferry.y) / 45);
      if (gain > .02 && playing && !muted) {
        const horn = audio.createBufferSource(), envelope = audio.createGain();
        horn.buffer = hornBuffer; envelope.gain.value = gain * .19;
        horn.connect(envelope).connect(audio.destination); horn.start();
      }
    }
  }
  ctx.strokeStyle = '#79b0b15f'; ctx.lineWidth = 3; ctx.beginPath();
  ctx.moveTo(u(-156.6), v(-80)); ctx.lineTo(u(-156.6), v(80)); ctx.stroke();
  ctx.fillStyle = '#8cd2df';
  for (const stop of FERRY_STOPS) ctx.fillRect(u(stop.x) - 3, v(stop.y) - 4, 8, 8);
  ctx.fillStyle = '#fcdd96'; ctx.fillRect(u(-157.3), v(ferry.y) - 3, 7, 6);
  ctx.fillStyle='#f0ce74';for(const s of SHOPS){const p=shopEntrance(s);ctx.fillRect(u(p.x)-3,v(p.y)-3,7,7);}
  ctx.fillStyle='#efac70';ctx.fillRect(u(GARAGE.x)-3,v(GARAGE.y)-3,6,6);
  if(wanted.officer.active){ctx.fillStyle=Math.floor(sceneTime*3)%2?'#ee7770':'#90c8ff';ctx.beginPath();ctx.arc(u(wanted.officer.x),v(wanted.officer.y),6,0,Math.PI*2);ctx.fill();}
  if(city.policeCar.active){ctx.fillStyle=Math.floor(sceneTime*3)%2?'#ee7770':'#90c8ff';ctx.fillRect(u(city.policeCar.x)-4,v(city.policeCar.y)-4,8,8);}
  for(const car of city.fleet){ctx.fillStyle=car.color;ctx.fillRect(u(car.x)-3,v(car.y)-3,6,6);}
  const navTarget = freeRoamTarget({destination,heist:activeFleet()?.heistActive ? VEHICLE_JOB_TARGET : null,damagedVan:van.driving && van.condition<45 && van.condition>0 ? GARAGE : null,activity:target});
  if (target) {
    ctx.fillStyle='#ffe295';ctx.strokeStyle='#263039';ctx.lineWidth=2;
    ctx.beginPath();ctx.arc(u(target.x),v(target.y),6,0,Math.PI*2);ctx.fill();ctx.stroke();
  }
  const goalY = navTarget ? navTarget.y - (navTarget.exact || FERRY_STOPS.includes(navTarget) ? 0 : 8) : 0;
  let route=null;
  if(navTarget && !aboard) {
    const goal={x:navTarget.x,y:goalY}, now=performance.now();
    // A circumscribed circle is conservative for the entire car body. Routes
    // remain static: moving traffic is handled by driving collision checks.
    const radius=van.driving||activeFleet()?2.02:.4;
    const changed=!routeCache || routeCache.radius!==radius || Math.hypot(routeCache.goal.x-goal.x,routeCache.goal.y-goal.y)>1 ||
      (now-routeCache.time>1000 && Math.hypot(routeCache.start.x-player.x,routeCache.start.y-player.y)>2) ||
      (routeCache.route?.[1] && !clearSegment(player,routeCache.route[1],(x,y,r)=>blocked(city,x,y,r),radius));
    if(changed){
      const start={x:player.x,y:player.y};
      routeCache={start,goal,time:now,radius,route:findRoute(start,goal,(x,y,r)=>blocked(city,x,y,r),radius)};
    }
    route=routeCache.route;
    if(route){
      ctx.beginPath();ctx.moveTo(u(player.x),v(player.y));
      for(const p of route.slice(1))ctx.lineTo(u(p.x),v(p.y));
      ctx.strokeStyle='#d7f58a';ctx.lineWidth=2;ctx.setLineDash([4,4]);ctx.stroke();ctx.setLineDash([]);
    }
  }
  el('waypoint').hidden = !playing || !navTarget;
  if (navTarget) {
    const next=route?.slice(1).find(p=>Math.hypot(p.x-player.x,p.y-player.y)>3) ?? (route ? {x:navTarget.x,y:goalY} : null);
    el('waypoint-arrow').hidden=!next;
    if(next) el('waypoint-arrow').style.transform = `rotate(${Math.atan2(next.x-player.x,next.y-player.y) - player.yaw}rad)`;
    const distance=Math.round(Math.hypot(navTarget.x-player.x,goalY-player.y));
    el('waypoint-name').textContent = `${navTarget.name} · ${distance} м${!route&&!aboard?' · маршрут не найден':''}`;
  } else routeCache=null;
  ctx.save(); ctx.translate(u(Math.max(-157.2, player.x)), v(player.y)); ctx.rotate(player.yaw);
  ctx.beginPath(); ctx.moveTo(0, -15); ctx.lineTo(9, 8); ctx.lineTo(0, 4); ctx.lineTo(-9, 8); ctx.closePath();
  ctx.fillStyle = '#f4ffda'; ctx.strokeStyle = '#17282e'; ctx.lineWidth = 3; ctx.stroke(); ctx.fill(); ctx.restore();
  const coord = n => (n < 0 ? '−' : '+') + String(Math.abs(Math.round(n))).padStart(3, '0');
  el('coords').textContent = `X ${coord(player.x)} / Y ${coord(player.y)}`;
  const nearby = city.interiors.find(p => Math.hypot(p.x - player.x, p.y - 7.5 - player.y) < 5);
  const stopIndex = nearStop(player.x, player.y);
  const ferryPanel = el('ferry-panel'), action = el('ferry-action');
  ferryPanel.hidden = !playing || (!aboard && stopIndex === -1);
  if (!ferryPanel.hidden) {
    const message = aboard ? `Далее: ${FERRY_STOPS[ferry.nextIndex].name} · ${ferry.docked ? `отправление через ${ferry.seconds}` : `прибытие через ${ferry.seconds}`} с`
      : `${FERRY_STOPS[stopIndex].name} · ${ferry.docked && ferry.index === stopIndex ? `отправление через ${ferry.seconds} с` : `прибытие через ${arrivalEstimate(sceneTime, stopIndex,city.ferrySchedule)} с`}`;
    el('ferry-status').textContent = `${story.stage>=3?'Восстановленное расписание · ':''}${message}`;
    action.hidden = !aboard && !canBoard(ferry, player.x, player.y);
    action.textContent = aboard ? (ferry.ramp > .8 ? 'Выйти · E' : exitAtDock ? 'Отменить выход · E' : 'Выйти на следующей · E') : 'Сесть на паром · E';
  }
  const label = (aboard ? 'На борту парома' : null) ?? currentPlace?.name ?? (entrance ? `Вход: ${entrance.name}` : null) ?? (nearby ? `Вход: ${nearby.name}` : null) ?? (Math.abs(player.x) < 7 ? 'Центральный бульвар' : player.x < -131 ? 'Речной парк' : player.y > 34 ? 'Северный квартал' : player.y < -34 ? 'Южный квартал' : 'Центральный район');
  if (label !== positionLabel) el('location').textContent = positionLabel = label;
}
function render(now) {
  const dt = last ? (now - last) / 1000 : 0;
  last = now;
  clock.advance(dt, (step, n) => tick(step, n * step));
  const t = clock.simTimeSec;
  lighting = dayLighting(t, lightMode);
  daylightAmount += (lighting.sun - daylightAmount) * (reduced.matches ? 1 : Math.min(1, dt * 1.7));
  // Only the 3D buffer is pixelated. Map, text and controls render at native resolution.
  const density = pixelMode ? Math.min(.78, 490 / Math.max(1, canvas.clientHeight)) : Math.min(1, 640 / Math.max(1, canvas.clientHeight), devicePixelRatio);
  const width = Math.max(1, Math.round(canvas.clientWidth * density * resolution));
  const height = Math.max(1, Math.round(canvas.clientHeight * density * resolution));
  if (canvas.width !== width || canvas.height !== height) { canvas.width = width; canvas.height = height; }
  let cam;
  city.avatar.visible=false;
  city.taxiPassenger.active=Boolean(taxiJob && !taxiJob.loaded);
  if(city.taxiPassenger.active)Object.assign(city.taxiPassenger,{x:-5.6,y:taxiJob.from.y});
  const driving=playing && (city.van.driving||activeFleet());
  if (driving) {
    cam=driveCamera(activeFleet()||city.van,vehicleCamera,(x,y,r)=>blocked(city,x,y,r));
  } else if (playing) {
    const { x, y, yaw, pitch, bob } = player, h = (aboard ? 3.18 : 2.9) + (steady() ? 0 : aboard ? .035 * Math.sin(t * 3) : bob);
    if(thirdPerson && !floorRoom && !currentPlace && !aboard && !sparring.active && !firearm.selected){
      cam=walkCamera(player,(cx,cy,r)=>blocked(city,cx,cy,r));
      if(cam.thirdPerson){
        const f=Number(held('KeyW'))-Number(held('KeyS')), side=Number(held('KeyD'))-Number(held('KeyA'));
        const facing=f||side?Math.atan2(f*Math.sin(yaw)+side*Math.cos(yaw),f*Math.cos(yaw)-side*Math.sin(yaw)):yaw;
        Object.assign(city.avatar,{visible:true,x,y,yaw:facing,stride:player.stride,walking:Boolean(f||side)});
      }
    } else cam={x,y,h,targetX:x+Math.sin(yaw)*Math.cos(pitch)*10,
      targetY:y+Math.cos(yaw)*Math.cos(pitch)*10,targetH:h+Math.sin(pitch)*10,fovDeg:62};
  } else {
    const drift = steady() ? 0 : Math.sin(t * .085);
    cam = { x: 61 + 5 * drift, y: -87 + 3 * drift, h: 52, targetX: width / height < 1 ? 14 : -22,
      targetY: 30, targetH: 8, fovDeg: 53 };
  }
  if (playing && floorRoom) {
    cam.h += floorElevation(floorRoom.floor);
    cam.targetH += floorElevation(floorRoom.floor);
  }
  const insideVehicle=Boolean(driving && ((cam.x-player.x)*Math.sin(player.yaw)+(cam.y-player.y)*Math.cos(player.yaw)>0));
  el('dashboard').hidden=!insideVehicle;
  checked(T.look.at(cam));
  if (playing && floorRoom) {
    const { id, surface } = floorRoom.interior;
    const pose = { h: 1 + floorElevation(floorRoom.floor) };
    const floorActors=city.actors.filter(a=>a.id.startsWith('floor-npc:'));
    const poses={ [id]:pose,[surface]:pose };
    for(const actor of floorActors){const p=actor.pose(t);poses[actor.id]={...p,h:(p.h??1.25)+floorElevation(floorRoom.floor)};}
    const stats=checked(T.look.renderWebGL2({ ids: [id, surface,...floorActors.map(a=>a.id)], poses, width, height, bgRgb: [.41,.45,.43], sunDir: [.38,.76,.39],
      lightTint: [1.0,.98,.92], twoSided: true }));
    if(diagnosticsSampling)lastRenderStats={drawCalls:stats.drawCalls,drawnTris:stats.drawnTris,width,height,scale:resolution};
  } else {
  const ids = [...city.extras], poses = Object.create(null);
  const forward = [cam.targetX - cam.x, cam.targetY - cam.y];
  const flen = Math.hypot(...forward);
  const [fx, fy] = forward.map(n => n / flen);
  const sideSlope = Math.tan(cam.fovDeg * Math.PI / 360) * width / height;
  const tilted = Math.abs(cam.targetH - cam.h) / flen > .58;
  const visible = (x, y, radius) => {
    const dx = x - cam.x, dy = y - cam.y;
    const d = Math.hypot(dx, dy);
    const depth = dx * fx + dy * fy;
    return d < (playing ? 138 : 235) + radius && depth > -radius &&
      (tilted || Math.abs(dx * fy - dy * fx) < (depth + radius) * sideSlope + radius * 1.65);
  };
  for (const c of city.chunks) {
    if (!visible(c.x, c.y, 24)) continue;
    ids.push(c.base);
    const distance = Math.hypot(c.x - cam.x, c.y - cam.y), cutoff = playing ? 85 : 120;
    if (distance < cutoff - 8) detailed.add(c.near);
    else if (distance > cutoff + 8) detailed.delete(c.near);
    const shape = detailed.has(c.near) ? c.near : c.far;
    if (shape) ids.push(shape);
    ids.push(...c.buildingProps);
    if (distance<42) ids.push(...c.nearProps,...c.kitProps);
  }
  for(const building of city.skyline) if(visible(building.x,building.y,building.radius)) ids.push(building.id);
  for(const p of city.stashes)if(!foundStashes.has(p.id)&&visible(p.x,p.y,1))ids.push(p.entity);
  for(const r of city.retailDisplays) if(visible(r.x,r.y,2)) ids.push(...r.entities.slice(0,economy.stock[r.id]-(economy.basket[r.id]||0)));
  const pulse = checked(T.anim.sampleClip({ id: 'beacon-hover', timeSec: t })).value;
  const pedestrianDistance = new Map();
  for (const actor of city.actors) {
    // The reused floor NPC has local coordinates and is never an outdoor actor.
    if(actor.id.startsWith('floor-npc:') || (actor.id.startsWith('police:') && !wanted.officer.active) || (actor.id.startsWith('taxi-passenger:') && !city.taxiPassenger.active))continue;
    if(importedCarActive && actor.id==='car-owned:sport')continue;
    const defaultTraffic=actor.id.match(/^car-(?:cabin-)?(\d+)$/);
    if(defaultTraffic && packTrafficActive.has(Number(defaultTraffic[1])))continue;
    // Do not draw the opaque body around the first-person driver camera.
    if (insideVehicle && ((city.van.driving && (actor.id==='car-delivery'||actor.id.startsWith('van-'))) ||
      (activeFleet() && ((activeFleet().id==='sport' && actor.id==='local-car:sport') || actor.id===`car-owned:${activeFleet().id}` || (activeFleet().fromTraffic && (actor.id===`car-${city.cars.indexOf(activeFleet())}` || actor.id===`car-cabin-${city.cars.indexOf(activeFleet())}` || actor.id===`car-pack-${city.cars.indexOf(activeFleet())}`)))))) continue;
    const group=pedestrianGroup(actor.id);
    if (skipHiddenPedestrian(group,pedestrianDistance)) continue;
    const p = actor.pose(t, pulse);
    if (!p) continue;
    // The body is registered before the limbs: make a single distance
    // decision per pedestrian so legs cannot pop out ahead of the torso.
    if (group !== null) {
      if (!pedestrianDistance.has(group)) pedestrianDistance.set(group,Math.hypot(p.x-cam.x,p.y-cam.y)<=58);
      if (!pedestrianDistance.get(group)) continue;
    }
    if (!visible(p.x, p.y, actor.id.startsWith('cloud') ? 24 : 5)) continue;
    ids.push(actor.id); poses[actor.id] = p;
  }
  const roadShadows = [...city.cars.filter(car=>!car.taken).map(car => ({ ...carPose(car), alongY: car.alongY })), { ...city.van, alongY: Math.abs(Math.cos(city.van.yaw))>.707 }, ...city.fleet.map(car=>({...car,alongY:Math.abs(Math.cos(car.yaw))>.707}))]
    .map(p => ({ ...p, distance: (p.x - cam.x) ** 2 + (p.y - cam.y) ** 2 }))
    .filter(p => p.distance < (playing ? 54 : 85) ** 2 && visible(p.x, p.y, 8))
    .sort((a, b) => a.distance - b.distance).slice(0, 8)
    .flatMap(p => [p.x - lighting.direction[0] * .43, p.y + lighting.direction[2] * .40, Number(p.alongY)]);
  const stats=checked(T.look.renderWebGL2({ ids, poses, width, height, gridRoad: [CELL, 4.5, .12], roadShadows, bgRgb: blend([.12,.16,.27], daylight, daylightAmount), sunDir: lighting.direction, lightTint: blend([.57,.64,.83], [1.04,.99,.91], daylightAmount), night: 1 - daylightAmount, fog: playing ? [53, 130] : [88, 220], twoSided: true }));
  if(diagnosticsSampling)lastRenderStats={drawCalls:stats.drawCalls,drawnTris:stats.drawnTris,width,height,scale:resolution};
  }
  if (now - mapTimer > 100) { drawMap(); mapTimer = now; }
  frames++;
  if (now - report > 1100) {
    if (report) {
      const fps = Math.round(frames * 1000 / (now - report));
      el('fps').textContent = fps;
      slowReports = fps < 43 ? slowReports + 1 : 0;
      fastReports = fps > 57 ? fastReports + 1 : 0;
      if (slowReports >= 2) { resolution = Math.max(.66, resolution - .07); slowReports = 0; }
      if (fastReports >= 4) { resolution = Math.min(1, resolution + .04); fastReports = 0; }
    }
    frames = 0; report = now;
  }
  raf = requestAnimationFrame(frame);
}
function fail(error) {
  cancelAnimationFrame(raf);
  console.error(error);
  start.disabled = true;
  start.textContent = 'Город недоступен';
  playing = false;
  view.classList.remove('playing');
  el('status').textContent = 'Для запуска нужен браузер с WebGL 2 и аппаратным ускорением.';
}
function frame(now) { try {
  diagnosticsSampling=diagnosticsEnabled && playing && !document.hidden && !guide.open && !importDialog.open && !campaignDialog.open && !floorDialog.open;
  if(diagnosticsEnabled)diagnostics.sample(now,diagnosticsSampling);
  render(now);
} catch (error) { fail(error); } }
function initRenderer() {
  const gl = canvas.getContext('webgl2', { antialias: true, alpha: false, powerPreference: 'high-performance' });
  if (!gl) throw new Error('WebGL 2 unavailable');
  checked(T.look.setBackend({ backend: 'webgl2', gl, uploadAndDrop: false }));
  checked(T.look.shaderPrewarm({ all: true }));
}
canvas.addEventListener('webglcontextlost', e => { e.preventDefault(); cancelAnimationFrame(raf); start.disabled = true; });
canvas.addEventListener('webglcontextrestored', () => {
  try { initRenderer(); start.disabled = false; last = report = 0; raf = requestAnimationFrame(frame); }
  catch (error) { fail(error); }
});
GamesEngine.create({ seed: 7742, modules: ['anim', 'audio'], heightField: { width: 43, height: 35, cellSize: 10, originX: -230, originY: -170 } }).promise.then(async ({ engine }) => {
  T = engine.tools;
  initRenderer();
  const loaded=await Promise.allSettled([loadPhotoHead(T.build),loadPhotoBollard(T.build)]);
  const [photoHead,photoBollard]=loaded.map(r=>r.status==='fulfilled'?r.value:null);
  for(const r of loaded)if(r.status==='rejected')console.warn('Референс недоступен; используется запасная модель.',r.reason);
  city = createCity(T, GamesEngine.rng(7742).next,{photoHead,photoBollard});
  city.actors.push({id:'local-car:sport',pose:()=>{
    if(!importedCarActive)return null;
    const car=city.fleet.find(c=>c.id==='sport');
    return {x:car.x,y:car.y,yawDeg:-car.yaw*180/Math.PI};
  }});
  if(!photoHead || !photoBollard)el('status').textContent='Часть исходных ракурсов недоступна: используются запасные модели.';
  wanted.officer=city.officer;wanted.vehicle=city.policeCar;
  city.ferrySchedule.restored=story.stage>=3;
  configureFreeRoam(city.van);
  city.van.condition=restoreCondition(savedEconomy?.deliveryCondition);
  for(const car of city.fleet)car.condition=restoreCondition(savedEconomy?.fleetConditions?.[car.id]);
  buildMap(); loadProgress(); drawMap();
  if(new URLSearchParams(location.search).get('setup')!=='banshee'){
    try{
      const saved=await loadLocalModel();
      if(saved && typeof saved.obj==='string' && typeof saved.mtl==='string' && typeof saved.name==='string'){
        importedSource=saved;el('import-up').value=saved.up==='z'?'z':'y';el('import-reverse').checked=!!saved.reverse;
        try{applyLocalCar();el('import-status').textContent+=' Восстановлено из этого браузера.';}catch{importedSource=null;}
      }
    }catch{/* Browser storage is optional; the original car still works. */}
  }
  start.disabled = false;
  start.innerHTML = 'Войти в город <span aria-hidden="true">↗</span>';
  raf = requestAnimationFrame(frame);
  void installTrafficPack();
  if(new URLSearchParams(location.search).get('setup')==='banshee'){
    history.replaceState(null,'',location.pathname);
    diagnostics.sample(0,false);
  importDialog.showModal();
    const result=await tryBanshee();
    if(result.ok){importDialog.close();start.click();notify(result.persisted?'Banshee установлена и сохранена в браузере.':'Banshee установлена до перезагрузки: хранилище недоступно.');}
  }
}).catch(fail);
