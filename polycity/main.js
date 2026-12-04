import { contractOffer, stepContract, contractAction } from './contracts.js';
import { STASHES, restoreStashes, collectStash } from './side-activities.js';
import { SHOPS, shopEntrance, WAGE, goods, till, createEconomy, price, basketCost, takeItem, returnBasket, checkout, replenish, payDelivery } from './economy.js';
import { PEOPLE_CLEARANCE, pickResident, movingCarImpact } from './street-life.js';
import { GARAGE, deliveryAction, deliveryTarget, drive, nearGarage, service, vehicleBlocks } from './delivery.js';
import { RING, createSparring, startSparring, playerPunch, stepSparring, trainingPulse } from './sparring.js';
import { FLOOR_SPAWN, furnitureBlocked, floorElevation, dayLighting } from './floors.js';
import { FERRY_STOPS, FERRY_X, ferryState, nearStop, canBoard, arrivalEstimate } from './ferry.js';
import { stepTraffic, carPose } from './traffic.js';
import { SIZE, HALF, CELL, SPAWN, createCity, checked, blocked, inside } from './world.js';

const el = id => document.getElementById(id);
const view = el('view'), canvas = el('scene'), start = el('start'), guide = el('guide');
const map = el('minimap'), ctx = map.getContext('2d');
const player = { ...SPAWN, pitch: 0, bob: 0, stride: 0 };
const keys = new Set(), visited = new Set(), examined = new Set(), mapEntries = new Map();
const reduced = matchMedia('(prefers-reduced-motion: reduce)');
let pixelMode = true;
try { pixelMode = localStorage.getItem('polycity.pixelMode') !== 'off'; } catch {}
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
let last = 0, report = 0, frames = 0, mapTimer = 0, resolution = 1, slowReports = 0, fastReports = 0;
const detailed = new Set();
let lockTime = 0;
let audio, stepGain, stepBuffers, stepIndex = 0, hornBuffer, cityAmbience;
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
  if (!muted && playing) prepareAudio();
};
const sparring = createSparring();
let nextHeal = 0, guardTouch = false, streetPunchAt = -Infinity, roadHitAt = -Infinity;
const nearRing = () => playing && !floorRoom && !aboard && Math.hypot(player.x-RING.x,player.y-RING.y) < 2.7;
function sparAction() {
  if (sparring.active) { sparring.active = false; sparring.strikeAt = 0; nextHeal = sceneTime + 2; return; }
  if (!nearRing() || guide.open || floorDialog.open) return;
  startSparring(sparring, sceneTime);
  city.sparPose.fallAt=-Infinity;
  Object.assign(player, { x: RING.x, y: RING.y, yaw: 0, pitch: 0, bob: 0 });
  notify('Спарринг: F — удар, удерживай G — блок');
}
function punch() {
  if (!playing || guide.open || floorDialog.open) return;
  if (!sparring.active) {
    if (city.van.driving || aboard || floorRoom || sceneTime-streetPunchAt<.50 || sceneTime-roadHitAt<.7) return;
    const resident=pickResident(city.people,player,sceneTime);
    if (!resident) return;
    const p=resident.pose(sceneTime);
    // An intervening solid partition still blocks an interaction.
    for (const f of [.25,.5,.75]) if (blocked(city,player.x+(p.x-player.x)*f,player.y+(p.y-player.y)*f,.10)) return;
    streetPunchAt=sceneTime;
    const reaction=resident.hit(sceneTime);
    notify(reaction==='stunned'?'Прохожий присел и прикрылся руками.':'Прохожий отшатнулся и прикрылся руками.');
    return;
  }
  const result = playerPunch(sparring, player, sceneTime);
  if (!result) return;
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
  if(!playing || !sparring.active || guide.open || floorDialog.open) return;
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
const guardButton = el('spar-guard');
guardButton.onpointerdown = e => { guardButton.setPointerCapture(e.pointerId); guardTouch = true; };
for (const event of ['pointerup','pointercancel','lostpointercapture']) guardButton.addEventListener(event, () => { guardTouch = false; });
let floorRoom = null, pendingEntry;
let destination, aboard = false, exitAtDock = false, sceneTime = 0;
let mapBase, positionLabel = '', currentPlace;
const clock = GamesEngine.clock({ tickHz: 60 });

function mapToggle() {
  const open = view.classList.toggle('map-open');
  el('map-toggle').setAttribute('aria-pressed', open);
}
el('map-toggle').onclick = mapToggle;
el('guide-toggle').onclick = () => {
  keys.clear();
  if (document.pointerLockElement === canvas) document.exitPointerLock();
  guide.showModal();
  el('guide-toggle').setAttribute('aria-expanded', 'true');
};
guide.addEventListener('close', () => el('guide-toggle').setAttribute('aria-expanded', 'false'));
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
  playing = false;
  keys.clear();
  view.classList.remove('playing');
  if (document.pointerLockElement === canvas) document.exitPointerLock();
  start.focus();
};
/* Финал: город пройден, когда открыты все здания и описаны все экспонаты.
   Показывается один раз за прохождение — сам факт запоминается в прогрессе,
   поэтому перезагрузка не возвращает экран и не отнимает его навсегда. */
let finaleShown = false;
function showFinale() {
  if (finaleShown || !city) return;
  finaleShown = true;
  keys.clear();
  if (document.pointerLockElement === canvas) document.exitPointerLock();
  el('finale-buildings').textContent = `${visited.size} / ${city.interiors.length}`;
  el('finale-exhibits').textContent = `${examined.size} / ${city.interiors.length}`;
  el('finale').showModal();
}
el('finale-close').onclick = () => el('finale').close();
el('finale-walk').onclick = () => {
  el('finale').close();
  Object.assign(player, SPAWN, { pitch: 0, bob: 0, stride: 0 });
  notify('Бульвар впереди — город можно пройти заново.');
};
function checkFinale() {
  if (city && visited.size === city.interiors.length && examined.size === city.interiors.length) showFinale();
}
function notify(message) {
  const toast = el('toast');
  toast.textContent = message;
  toast.hidden = false;
  clearTimeout(toastTimer);
  toastTimer = setTimeout(() => { toast.hidden = true; }, 3900);
}
const notes = {
  'ГАЛЕРЕЯ': 'Тор: кольцо, полученное вращением окружности.',
  'АРХИВ': 'Параллелепипед: шесть прямоугольных граней.',
  'КАФЕ': 'Цилиндр: два круглых основания и боковая поверхность.',
  'ПАВИЛЬОН': 'Сфера: все точки поверхности равноудалены от центра.',
  'МУЗЕЙ': 'Двускатная форма: профиль треугольника повторяется вдоль крыши.',
};
const nearbyExhibit = () => currentPlace && Math.hypot(currentPlace.x - player.x, currentPlace.y + 5.95 - player.y) < 3.1;
const SAVE_KEY = 'polycity.progress.v1';
function saveProgress() {
  try { localStorage.setItem(SAVE_KEY, JSON.stringify({ visited: [...visited], examined: [...examined] })); }
  catch { /* Storage is optional in private or embedded sessions. */ }
}
function updateProgress() {
  el('progress').textContent = `Открыто ${visited.size} / ${city.interiors.length} зданий`;
  el('journal').textContent = `Экспонаты: ${examined.size} / ${city.interiors.length}`;
  for (const [name, item] of mapEntries) item.classList.toggle('visited', visited.has(name));
}
function loadProgress() {
  try {
    const data = JSON.parse(localStorage.getItem(SAVE_KEY));
    for (const place of city.interiors) {
      if (Array.isArray(data?.visited) && data.visited.includes(place.name)) visited.add(place.name);
      if (Array.isArray(data?.examined) && data.examined.includes(place.name)) examined.add(place.name);
    }
  } catch { /* Invalid saves do not block the game. */ }
  finaleShown = visited.size === city.interiors.length && examined.size === city.interiors.length;
  updateProgress();
}
el('reset-progress').onclick = () => {
  if (!city || !confirm('Очистить посещения и коллекцию экспонатов?')) return;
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
  if (!entry || floorDialog.open || guide.open) return;
  keys.clear();
  if (document.pointerLockElement === canvas) document.exitPointerLock();
  pendingEntry = entry;
  el('floor-title').textContent = entry.name;
  const select = el('floor-number');
  select.replaceChildren(...Array.from({ length: entry.floors }, (_, i) => new Option(`Этаж ${i + 1} · ${floorElevation(i + 1).toFixed(1)} м`, i + 1)));
  select.value = floorRoom?.floor || 1;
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
  if (!playing || guide.open) return;
  const ferry = ferryState(sceneTime);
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
let job=null;
let jobsDone=Number.isSafeInteger(savedEconomy?.jobsDone)&&savedEconomy.jobsDone>=0?savedEconomy.jobsDone:0;
const foundStashes=restoreStashes(savedEconomy?.stashes);
let nextRestock=90;
function saveEconomy(){try{localStorage.setItem(ECON_KEY,JSON.stringify({...economy,stashes:[...foundStashes],jobsDone}));}catch{}}
function shopInteraction(){
  if(!playing||floorRoom||aboard||city.van.driving||sparring.active||guide.open||floorDialog.open) return null;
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
el('shop-use').onclick=()=>{
  const id=['meal','bun','water'].find(id=>economy.owned[id]>0);
  if(!id||sparring.active||sparring.hp>=100)return;
  economy.owned[id]--;sparring.hp=Math.min(100,sparring.hp+({meal:38,bun:22,water:11}[id]));saveEconomy();notify(`${goods[id].name}: здоровье восстановлено.`);
};
function inspect() {
  if (!playing || !nearbyExhibit()) return;
  examined.add(currentPlace.name);
  saveProgress(); updateProgress();
  notify(`${notes[currentPlace.kind]}${examined.size === city.interiors.length ? ' Коллекция собрана!' : ''}`);
  checkFinale();
}
el('inspect').onclick = inspect;
window.addEventListener('keydown', e => {
  if (guide.open || floorDialog.open || e.ctrlKey || e.metaKey || e.altKey) return;
  if (e.code === 'KeyM' && !e.repeat) mapToggle();
  if (!playing) return;
  const key = speedKeys[e.code] || e.code;
  if (['KeyW','KeyA','KeyS','KeyD','ShiftLeft','ShiftRight','KeyG','Space'].includes(key) && (key!=='Space'||city.van.driving)) {
    e.preventDefault(); keys.add(key);
  }
  if (e.code === 'KeyL' && !e.repeat) toggleLights();
  if (e.code === 'KeyH' && !e.repeat) useHorn();
  if (e.code === 'KeyT' && !e.repeat) serviceVan();
  if (e.code === 'KeyQ' && !e.repeat) pulse();
  if (e.code === 'KeyF' && !e.repeat) punch();
  if (e.code === 'KeyE' && !e.repeat) {
    if (floorRoom) leaveFloor();
    else if (canUseVan()) useVan();
    else if (sparring.active || nearRing()) sparAction();
    else if (aboard || canBoard(ferryState(sceneTime), player.x, player.y)) takeFerry();
    else {
      if (shopAction()) return;
      const entry = entranceNear();
      if (entry) chooseFloor(entry);
      else inspect();
    }
  }
  if (e.code === 'KeyR' && !e.repeat) {
    if (sparring.active) sparAction();
    leaveFloor();
    aboard = exitAtDock = false;
    city.van.driving = false; city.van.speed = 0; city.van.braking = false;
    Object.assign(player, SPAWN, { pitch: 0, bob: 0, stride: 0 });
  }
});
window.addEventListener('keyup', e => keys.delete(speedKeys[e.code] || e.code));
window.addEventListener('blur', () => { keys.clear(); dragging = false; });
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
for (const b of el('touch').querySelectorAll('button')) {
  b.addEventListener('pointerdown', e => { b.setPointerCapture(e.pointerId); keys.add(b.dataset.key); });
  for (const event of ['pointerup', 'pointercancel', 'lostpointercapture']) b.addEventListener(event, () => keys.delete(b.dataset.key));
}
const vanNearby = () => city && Math.hypot(player.x-city.van.x,player.y-city.van.y)<3.1;
const canUseVan = () => playing && !floorRoom && !aboard && !sparring.active && (city.van.driving || vanNearby());
function toggleLights() {
  if (city?.van.driving) city.van.lights=!city.van.lights;
}
let lastHorn=-Infinity;
function useHorn() {
  if (!city?.van.driving || muted || audio?.state!=='running' || audio.currentTime-lastHorn<.35) return;
  lastHorn=audio.currentTime;
  const oscillator=audio.createOscillator(), envelope=audio.createGain(), t=audio.currentTime;
  oscillator.type='triangle';oscillator.frequency.value=298;
  envelope.gain.setValueAtTime(.13,t);envelope.gain.exponentialRampToValueAtTime(.001,t+.26);
  oscillator.connect(envelope);envelope.connect(audio.destination);oscillator.start();oscillator.stop(t+.27);
}
function serviceVan() {
  if (!playing || !city?.van.driving || guide.open || floorDialog.open) return;
  const result=service(city.van,(x,y,r)=>blocked(city,x,y,r)||trafficBlocks(x,y,r)||pedestrianBlocks(x,y,r,sceneTime));
  if (result==='tow') Object.assign(player,{x:city.van.x,y:city.van.y,yaw:city.van.yaw,pitch:0,bob:0});
  if (result) notify({tow:'Фургон отбуксирован и отремонтирован. Груз на месте.',repair:'Фургон отремонтирован.',busy:'Место у сервиса занято. Повтори вызов через несколько секунд.'}[result]);
}
el('van-lights').onclick=toggleLights;
el('van-horn').onclick=useHorn;
el('van-service').onclick=serviceVan;
const brakeButton=el('van-brake');
brakeButton.onpointerdown=e=>{brakeButton.setPointerCapture(e.pointerId);keys.add('Space');};
for (const event of ['pointerup','pointercancel','lostpointercapture']) brakeButton.addEventListener(event,()=>keys.delete('Space'));
function trafficBlocks(x,y,r) {
  for(const car of city.cars) {
    const p=carPose(car);
    if(Math.abs(x-p.x)<(car.alongY?.85:1.68)+r && Math.abs(y-p.y)<(car.alongY?1.68:.85)+r) return true;
  }
  return false;
}
function pedestrianBlocks(x,y,r,t) {
  if (Math.hypot(x-RING.x,y-RING.opponentY)<r+.34) return true;
  return city.people.some(actor=>{const p=actor.pose(t);return Math.hypot(x-p.x,y-p.y)<r+(PEOPLE_CLEARANCE-.33);});
}
function startContract(){
  if(!playing||guide.open||floorDialog.open||!city.van.driving||city.van.phase!==3||job||Math.abs(city.van.speed)>=1.4)return;
  const offer=contractOffer(jobsDone);
  job={...offer,left:offer.seconds,loaded:false};
  notify(`${job.name}: забери груз. На рейс ${job.seconds} с.`);
}
el('contract-action').onclick=startContract;
function useVan() {
  if (!canUseVan() || guide.open || floorDialog.open) return;
  if(job){
    const result=contractAction(job,city.van);
    if(result==='loaded'){notify(`Груз принят. Следующая остановка: ${job.to.name}.`);return;}
    if(result==='paid'){
      economy.cash+=job.pay;
      notify(`${job.name}: выполнено. +${job.pay} монет.`);
      job=null;jobsDone++;saveEconomy();return;
    }
  }
  const result = deliveryAction(city.van,player,(x,y)=>blocked(city,x,y)||trafficBlocks(x,y,.33)||pedestrianBlocks(x,y,.33,sceneTime));
  if (city.van.driving) { Object.assign(player,{x:city.van.x,y:city.van.y,yaw:city.van.yaw,pitch:0,bob:0}); currentPlace=null; }
  const message = { start:'Редактор: ночной паром хотят отменить. На складе лежит запись разговора с докерами. Забери её.', pickup:'Диспетчер: запись здесь. Докеры объяснили, кто останется без переправы. Вези её на радио.', finish:'Редактор: запись в эфире. Теперь жители узнают, почему закрывают переправу.', moving:'Сбавь скорость, прежде чем выходить.', noExit:'С обеих сторон нет места для выхода.' }[result];
  if (result==='exit') { city.van.braking=false; keys.delete('Space'); }
  if(result==='finish' && payDelivery(economy)){saveEconomy();notify(`${message} Оплата: +${WAGE} монет.`);}
  else if (message) notify(message);
}
el('van-action').onclick=useVan;
function applyRoadImpact(hit,t) {
  roadHitAt=t; nextHeal=t+4;
  sparring.hp=Math.max(0,sparring.hp-hit.damage);
  const side=hit.alongY?Math.sign(player.x-hit.x)||1:Math.sign(player.y-hit.y)||1;
  for (const direction of [side,-side]) {
    const x=hit.alongY?hit.x+direction*1.49:player.x;
    const y=hit.alongY?player.y:hit.y+direction*1.49;
    if (!blocked(city,x,y) && !trafficBlocks(x,y,.33) && !vehicleBlocks(city.van,x,y) && !pedestrianBlocks(x,y,.33,t)) {
      player.x=x;player.y=y;break;
    }
  }
  if (!sparring.hp) {
    Object.assign(player,{...SPAWN,pitch:0,bob:0,stride:0});
    notify('Машина сбила тебя. Ты снова на бульваре; HP восстановится.');
  } else notify(`Машина задела тебя: −${hit.damage} HP`);
}
function tick(dt, t) {
  sceneTime = t;
  if(job&&playing&&!guide.open&&!floorDialog.open){
    const result=stepContract(job,city.van,dt);
    if(result){job=null;notify(result==='late'?'Время вышло. Рейс отменён.':'Фургон сломан. Рейс отменён.');}
  }
  if(t>=nextRestock && !economy.shop){nextRestock=t+90;replenish(economy);saveEconomy();}
  const exposed=playing && !city.van.driving && !floorRoom && !aboard && !guide.open && !floorDialog.open;
  if(exposed&&!sparring.active){
    const reward=collectStash(foundStashes,player.x,player.y);
    if(reward){economy.cash+=reward;saveEconomy();notify(`Тайник ${foundStashes.size}/${STASHES.length} · +${reward} монет`);}
  }
  const vulnerable=exposed && t-roadHitAt>=1.5;
  const before=vulnerable?city.cars.map(carPose):null;
  const crossers=playing?city.people.filter(p=>p.id.startsWith('cross:')).map(p=>p.pose(t-dt)):undefined;
  stepTraffic(city.cars, t, dt, city.van, crossers);
  if (before) for (let i=0;i<before.length;i++) {
    const hit=movingCarImpact(before[i],carPose(city.cars[i]),player,dt);
    if (hit) { applyRoadImpact(hit,t);break; }
  }
  if (playing) for (const person of city.people) {
    person.step(t,dt,(x,y)=>(exposed && Math.hypot(x-player.x,y-player.y)<PEOPLE_CLEARANCE) ||
      vehicleBlocks(city.van,x,y,.43) || (person.id.startsWith('cross:') && trafficBlocks(x,y,.43)));
  }
  if (aboard) {
    const ferry = ferryState(t);
    if (exitAtDock && ferry.ramp > .8) leaveFerry(ferry);
    else {
      player.x = FERRY_X + .6;
      player.y = ferry.y;
      currentPlace = null;
      return;
    }
  }
  if (!playing || guide.open || floorDialog.open) return;
  if (city.van.driving) {
    const axis=(a,b)=>Number(keys.has(a))-Number(keys.has(b));
    const damage=drive(city.van,dt,axis('KeyW','KeyS'),axis('KeyD','KeyA'),
      (x,y,r)=>blocked(city,x,y,r)||trafficBlocks(x,y,r)||pedestrianBlocks(x,y,r,t),keys.has('Space'));
    if (damage) notify(city.van.condition ? `Удар: −${damage}% состояния фургона` : 'Фургон не едет. T — вызвать ремонт и эвакуацию.');
    Object.assign(player,{x:city.van.x,y:city.van.y,yaw:city.van.yaw,bob:0});
    currentPlace=null;
    return;
  }
  const blockedNow = floorRoom ? (x,y) => furnitureBlocked(floorRoom.interior.style,x,y)
    : (x,y) => blocked(city,x,y) || vehicleBlocks(city.van,x,y) || trafficBlocks(x,y,.33) || pedestrianBlocks(x,y,.33,t);
  const guarding = keys.has('KeyG') || guardTouch;
  const result = stepSparring(sparring, player, t, guarding);
  if (result) {
    el('spar-status').textContent = ({ warn: 'Замах — поставь блок или отойди', guard: 'Блок: −4 HP', hurt: 'Получен удар: −19 HP', dodged: 'Удар мимо' })[result] || '';
    if (result === 'loss') {
      nextHeal = t + 3;
      Object.assign(player, { ...SPAWN, pitch: 0, bob: 0, stride: 0 });
      notify('Спарринг окончен. Ты на бульваре — HP восстановится.');
    } else if (result === 'left') { nextHeal = t + 2; notify('Ты вышел из зоны спарринга.'); }
  }
  city.sparPose.swing = sparring.strikeAt ? -0.7 + 1.7 * Math.max(0, 1 - (sparring.strikeAt - t) / .53) : 0;
  if (!sparring.active && t >= nextHeal) sparring.hp = Math.min(100, sparring.hp + dt * 16);
  const f = Number(keys.has('KeyW')) - Number(keys.has('KeyS'));
  const s = Number(keys.has('KeyD')) - Number(keys.has('KeyA'));
  const len = Math.hypot(f, s);
  let targetBob = 0;
  if (len > 0 && (!exposed || t-roadHitAt>.60)) {
    const running = keys.has('ShiftLeft') || keys.has('ShiftRight');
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
    notify(visited.size === city.interiors.length ? '◆ Все пять зданий исследованы!' : `◆ Открыто: ${currentPlace.name}`);
    checkFinale();
  }
}
const u = x => (x + HALF) * map.width / SIZE;
const v = y => (HALF - y) * map.height / SIZE;
function buildMap() {
  for (const place of [...city.interiors, ...FERRY_STOPS, GARAGE, ...SHOPS.map(s=>({...s,...shopEntrance(s),exact:true,color:'#f0ce74',retail:true}))]) {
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
  if(playing && !floorRoom && !aboard && !city.van.driving) for(const item of city.streetLabels) {
    const x=item.x-player.x,y=item.y-player.y,d=Math.hypot(x,y);
    if(d>near || x*Math.sin(player.yaw)+y*Math.cos(player.yaw)<d*.85) continue;
    near=d;best=item;
  }
  elLabel.hidden=!best;
  if(best) elLabel.textContent=best.name;
}
function drawMap() {
  updateStreetLabel();
  const interaction=shopInteraction();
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
  el('hp-meter').value = sparring.hp;
  el('hp-value').textContent = `${Math.ceil(sparring.hp)} / 100`;
  el('spar-action').hidden = !(nearRing() || sparring.active);
  el('spar-action').textContent = sparring.active ? 'Выйти из спарринга · E' : 'Начать спарринг · E';
  el('spar-controls').hidden = !sparring.active;
  const streetJab=playing && sceneTime-streetPunchAt<.27 && !city.van.driving && !floorRoom && !aboard;
  el('spar-hands').hidden = !playing || !(sparring.active || streetJab);
  el('spar-hands').classList.toggle('street-jab',streetJab);
  el('road-hit').hidden = !playing || sceneTime-roadHitAt>.30;
  el('street-punch').hidden = !playing || !!floorRoom || aboard || city.van.driving || sparring.active || !pickResident(city.people,player,sceneTime);
  el('spar-hands').classList.toggle('guarding', keys.has('KeyG') || guardTouch);
  el('spar-opponent').value = sparring.opponent;
  el('spar-guard').setAttribute('aria-pressed', String(keys.has('KeyG') || guardTouch));
  const { van } = city;
  const target = job?(job.loaded?job.to:job.from):deliveryTarget(van);
  const offer=contractOffer(jobsDone);
  el('contract-action').hidden=!playing||!van.driving||van.phase!==3||Boolean(job)||Math.abs(van.speed)>=1.4;
  el('contract-action').textContent=`Рейс: ${offer.name} · ${offer.pay} монет`;
  el('contract-status').textContent=job?`${job.name} · ${job.loaded?'доставить':'забрать'} · ${Math.ceil(job.left)} с`:'';
  el('van-action').hidden = !canUseVan();
  el('van-action').textContent = van.driving ? (target && Math.hypot(target.x-van.x,target.y-van.y)<4.4 ? (job&&!job.loaded?'Забрать груз · E':'Передать груз · E') : 'Выйти из фургона · E') : 'Сесть в фургон · E';
  el('delivery-hud').hidden = !playing || !!floorRoom || sparring.active;
  el('delivery-step').textContent = ['Сядь в фургон редакции','Забери запись со склада','Отвези запись на радио','Запись в эфире · задание выполнено'][van.phase];
  const vanTools=el('van-tools');
  vanTools.hidden=!van.driving || !playing;
  el('van-condition').value=van.condition;
  el('van-condition-text').textContent=`Кузов ${van.condition}%`;
  el('van-lights').setAttribute('aria-pressed',String(van.lights));
  brakeButton.setAttribute('aria-pressed',String(van.braking));
  el('van-service').hidden=!van.driving || van.condition===100 || !(nearGarage(van)||van.condition===0);
  el('van-service').disabled=Math.abs(van.speed)>1.4;
  el('van-service').textContent=van.condition===0&&!nearGarage(van)?'Эвакуатор · T':'Ремонт · T';
  el('van-speed').textContent = van.driving ? `${Math.round(Math.abs(van.speed)*3.6)} км/ч` : '';
  const floorButton = el('floor-action'), exitButton = el('floor-exit');
  const entrance = playing && !van.driving && entranceNear();
  floorButton.hidden = !(entrance || (playing && floorRoom));
  floorButton.textContent = floorRoom ? 'Выбрать этаж' : 'Выбрать этаж · E';
  exitButton.hidden = !(playing && floorRoom);
  const hh = Math.floor(lighting.minutes / 60), mm = Math.floor(lighting.minutes % 60);
  el('city-time').textContent = `${String(hh).padStart(2,'0')}:${String(mm).padStart(2,'0')}`;
  if (playing && floorRoom) {
    el('ferry-panel').hidden = true;
    el('waypoint').hidden = true;
    el('inspect').hidden = true;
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
  const ferry = ferryState(sceneTime);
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
  const navTarget = destination ?? (van.driving && van.condition<45 && van.condition>0 ? GARAGE : target);
  if (target) {
    ctx.fillStyle='#ffe295';ctx.strokeStyle='#263039';ctx.lineWidth=2;
    ctx.beginPath();ctx.arc(u(target.x),v(target.y),6,0,Math.PI*2);ctx.fill();ctx.stroke();
  }
  const goalY = navTarget ? navTarget.y - (navTarget.exact || FERRY_STOPS.includes(navTarget) ? 0 : 8) : 0;
  if (navTarget) {
    ctx.beginPath(); ctx.moveTo(u(player.x), v(player.y)); ctx.lineTo(u(navTarget.x), v(goalY));
    ctx.strokeStyle = '#d7f58a'; ctx.lineWidth = 2; ctx.setLineDash([4, 4]); ctx.stroke(); ctx.setLineDash([]);
  }
  const dx = navTarget ? navTarget.x - player.x : 0, dy = navTarget ? goalY - player.y : 0;
  el('waypoint').hidden = !playing || !navTarget;
  if (navTarget) {
    el('waypoint-arrow').style.transform = `rotate(${Math.atan2(dx, dy) - player.yaw}rad)`;
    el('waypoint-name').textContent = `${navTarget.name} · ${Math.round(Math.hypot(dx, dy))} м`;
  }
  ctx.save(); ctx.translate(u(Math.max(-157.2, player.x)), v(player.y)); ctx.rotate(player.yaw);
  ctx.beginPath(); ctx.moveTo(0, -15); ctx.lineTo(9, 8); ctx.lineTo(0, 4); ctx.lineTo(-9, 8); ctx.closePath();
  ctx.fillStyle = '#f4ffda'; ctx.strokeStyle = '#17282e'; ctx.lineWidth = 3; ctx.stroke(); ctx.fill(); ctx.restore();
  const coord = n => (n < 0 ? '−' : '+') + String(Math.abs(Math.round(n))).padStart(3, '0');
  el('coords').textContent = `X ${coord(player.x)} / Y ${coord(player.y)}`;
  const nearby = city.interiors.find(p => Math.hypot(p.x - player.x, p.y - 7.5 - player.y) < 5);
  el('inspect').hidden = !playing || !nearbyExhibit();
  const stopIndex = nearStop(player.x, player.y);
  const ferryPanel = el('ferry-panel'), action = el('ferry-action');
  ferryPanel.hidden = !playing || (!aboard && stopIndex === -1);
  if (!ferryPanel.hidden) {
    const message = aboard ? `Далее: ${FERRY_STOPS[ferry.nextIndex].name} · ${ferry.docked ? `отправление через ${ferry.seconds}` : `прибытие через ${ferry.seconds}`} с`
      : `${FERRY_STOPS[stopIndex].name} · ${ferry.docked && ferry.index === stopIndex ? `отправление через ${ferry.seconds} с` : `прибытие через ${arrivalEstimate(sceneTime, stopIndex)} с`}`;
    el('ferry-status').textContent = message;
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
  const density = pixelMode ? Math.min(.78, 490 / Math.max(1, canvas.clientHeight)) : Math.min(1.25, devicePixelRatio);
  const width = Math.max(1, Math.round(canvas.clientWidth * density * resolution));
  const height = Math.max(1, Math.round(canvas.clientHeight * density * resolution));
  if (canvas.width !== width || canvas.height !== height) { canvas.width = width; canvas.height = height; }
  let cam;
  if (playing && city.van.driving) {
    const {x,y,yaw}=city.van;
    let distance=6;
    while (distance>1 && blocked(city,x-Math.sin(yaw)*distance,y-Math.cos(yaw)*distance,.20)) distance-=.5;
    cam={x:x-Math.sin(yaw)*distance,y:y-Math.cos(yaw)*distance,h:4.8,targetX:x+Math.sin(yaw)*3,targetY:y+Math.cos(yaw)*3,targetH:1.9,fovDeg:66};
  } else if (playing) {
    const { x, y, yaw, pitch, bob } = player, h = (aboard ? 3.18 : 2.9) + (steady() ? 0 : aboard ? .035 * Math.sin(t * 3) : bob);
    cam = { x, y, h, targetX: x + Math.sin(yaw) * Math.cos(pitch) * 10,
      targetY: y + Math.cos(yaw) * Math.cos(pitch) * 10, targetH: h + Math.sin(pitch) * 10, fovDeg: 62 };
  } else {
    const drift = steady() ? 0 : Math.sin(t * .085);
    cam = { x: 61 + 5 * drift, y: -87 + 3 * drift, h: 52, targetX: width / height < 1 ? 14 : -22,
      targetY: 30, targetH: 8, fovDeg: 53 };
  }
  if (playing && floorRoom) {
    cam.h += floorElevation(floorRoom.floor);
    cam.targetH += floorElevation(floorRoom.floor);
  }
  checked(T.look.at(cam));
  if (playing && floorRoom) {
    const { id, surface } = floorRoom.interior;
    const pose = { h: 1 + floorElevation(floorRoom.floor) };
    checked(T.look.renderWebGL2({ ids: [id, surface], poses: { [id]: pose, [surface]: pose }, width, height, bgRgb: [.41,.45,.43], sunDir: [.38,.76,.39],
      lightTint: [1.0,.98,.92], twoSided: true }));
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
    if (distance<42) ids.push(...c.nearProps);
  }
  for(const p of city.stashes)if(!foundStashes.has(p.id)&&visible(p.x,p.y,1))ids.push(p.entity);
  for(const r of city.retailDisplays) if(visible(r.x,r.y,2)) ids.push(...r.entities.slice(0,economy.stock[r.id]-(economy.basket[r.id]||0)));
  const pulse = checked(T.anim.sampleClip({ id: 'beacon-hover', timeSec: t })).value;
  for (const actor of city.actors) {
    const p = actor.pose(t, pulse);
    if (!p || !visible(p.x, p.y, actor.id.startsWith('cloud') ? 24 : 5)) continue;
    if (actor.id.startsWith('leg') && Math.hypot(p.x - cam.x, p.y - cam.y) > 48) continue;
    ids.push(actor.id); poses[actor.id] = p;
  }
  const roadShadows = [...city.cars.map(car => ({ ...carPose(car), alongY: car.alongY })), { ...city.van, alongY: Math.abs(Math.cos(city.van.yaw))>.707 }]
    .map(p => ({ ...p, distance: (p.x - cam.x) ** 2 + (p.y - cam.y) ** 2 }))
    .filter(p => p.distance < (playing ? 54 : 85) ** 2 && visible(p.x, p.y, 8))
    .sort((a, b) => a.distance - b.distance).slice(0, 8)
    .flatMap(p => [p.x - lighting.direction[0] * .43, p.y + lighting.direction[2] * .40, Number(p.alongY)]);
  checked(T.look.renderWebGL2({ ids, poses, width, height, gridRoad: [CELL, 4.5, .12], roadShadows, bgRgb: blend([.12,.16,.27], daylight, daylightAmount), sunDir: lighting.direction, lightTint: blend([.57,.64,.83], [1.04,.99,.91], daylightAmount), night: 1 - daylightAmount, fog: playing ? [53, 130] : [88, 220], twoSided: true }));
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
function frame(now) { try { render(now); } catch (error) { fail(error); } }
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
GamesEngine.create({ seed: 7742, modules: ['anim', 'audio'], heightField: { width: 43, height: 35, cellSize: 10, originX: -230, originY: -170 } }).promise.then(({ engine }) => {
  T = engine.tools;
  initRenderer();
  city = createCity(T, GamesEngine.rng(7742).next);
  buildMap(); loadProgress(); drawMap();
  start.disabled = false;
  start.innerHTML = 'Войти в город <span aria-hidden="true">↗</span>';
  raf = requestAnimationFrame(frame);
}).catch(fail);
