import * as THREE from '../vendor/three.module.js';
import { buildVehicle } from './models.js?v=steady-cruise-1';
import { CITY_SIZE, ROAD, BLOCKS, PITCH } from './city.js?v=steady-cruise-1';
import { CITIES, GATE_ROW, CITY_EXIT_LENGTH, neighbour, directionTo, exitDirection, nextLocation, routeDirection, BIOME_NAMES, SECTIONS_PER_BIOME, routeSectionAt, citySectionTarget } from './world.js?v=steady-cruise-1';
import { ROAD_TYPES, permittedSpeed } from './road-rules.js?v=steady-cruise-1';
import { followTruck } from './responsive.js?v=steady-cruise-1';
import { worldMapData, renderWorldMap, renderLocalMap } from './world-map.js?v=steady-cruise-1';
import { ROUTE_SIZE, migrateRoutePosition } from './routes.js?v=steady-cruise-1';
import { ruralNetwork, ruralSitePosition, ruralStep } from './rural.js?v=steady-cruise-1';
import { passingCandidate, canReturn, passingLaneStep } from './overtaking.js?v=steady-cruise-1';
import { highwayCruiseTarget, trafficSpeedLimit } from './autotravel.js?v=steady-cruise-1';
import { sectionSpeed, continueStraight } from './motion.js?v=steady-cruise-1';
import { signalStep, stopCenter } from './signals.js?v=steady-cruise-1';
import { guidance, remoteExit } from './navigation.js?v=steady-cruise-1';
import { nearestRoadLine, laneCenter, alignSavedPosition, lanePoint, intersectionAnchor } from './lanes.js?v=steady-cruise-1';
import { massOf, impactEnergy, accidentKind, rectanglesOverlap } from './incidents.js?v=steady-cruise-1';
import { TRUCKS, DEPOTS, DEALER, SERVICE, FUEL_PRICE, REPAIR_PRICE, initialState, restoreState, offers, takeJob, jobInfo, startCargoOperation, advanceCargoOperation, cancelJob, acquireTruck, advanceOrder, collectTruck, switchTruck, vehicleStatus, burnFuel, refuel, repair, emergencyFuel, recordAccident } from './logistics.js?v=steady-cruise-1';

const SAVE = 'isocity-driver-v1';
const money = n => `${Math.round(n).toLocaleString('ru-RU')} ₽`;
const el = id => document.getElementById(id);

export function createDriver({ scene, city, rng, camera, cam, resize, notify, onTravel, getTraffic, onSkipTime = () => {}, isPaused = () => false }) {
  let saved = null;
  try { saved = JSON.parse(localStorage.getItem(SAVE)); } catch { /* storage unavailable */ }
  let state = saved ? restoreState(saved.state) : initialState();
  const ruralNets = new Map();
  const point = site => {
    if (site.remote) {
      if (!ruralNets.has(site.edge)) ruralNets.set(site.edge, ruralNetwork(site.edge, ROUTE_SIZE, ROAD, city.roadZ[GATE_ROW]));
      return ruralSitePosition(site, ruralNets.get(site.edge));
    }
    return { x: city.roadX[site.i], z: city.roadZ[site.j] };
  };
  const dealerPos = point(DEALER);
  const previousPosition = city.isRoute && saved?.position ? migrateRoutePosition(saved.position, saved.routeSize, city.edge, city.roadZ[GATE_ROW]) : saved?.position;
  const coordsValid = previousPosition && Number.isFinite(previousPosition.x) && Number.isFinite(previousPosition.z) && Math.abs(previousPosition.x) <= city.size / 2 + (city.isRoute ? 0 : CITY_EXIT_LENGTH) && Math.abs(previousPosition.z) <= CITY_SIZE / 2;
  let heading = coordsValid && Number.isFinite(saved.heading) ? saved.heading : 0;
  const position = alignSavedPosition(coordsValid ? previousPosition : dealerPos, heading, city);
  let speed = 0, vehicle, navigateDealer = false, navigateService = false, navigateCity = null, refreshTimer = 0, saveTimer = 0, collisionCooldown = 0, lastAccident = null, fuelEmptyNotified = false;
  let sectionMove = null, autoDriving = false, straightCruise = false, playerPass = null, stopAfterPass = false;
  const markerGroup = new THREE.Group();
  scene.add(markerGroup);
  // Стрелка на дороге движется вместе с грузовиком и указывает именно следующий манёвр.
  const arrowShape = new THREE.Shape();
  arrowShape.moveTo(3.5, 0); arrowShape.lineTo(0.6, 1.8); arrowShape.lineTo(0.6, 0.7);
  arrowShape.lineTo(-2.5, 0.7); arrowShape.lineTo(-2.5, -0.7); arrowShape.lineTo(0.6, -0.7);
  arrowShape.lineTo(0.6, -1.8); arrowShape.closePath();
  const roadArrow = new THREE.Mesh(new THREE.ShapeGeometry(arrowShape), new THREE.MeshBasicMaterial({ color: 0xffde6e, side: THREE.DoubleSide, depthTest: false, transparent: true, opacity: 0.88 }));
  const arrowHolder = new THREE.Group(); arrowHolder.add(roadArrow); roadArrow.rotation.x = -Math.PI / 2; roadArrow.renderOrder = 8; scene.add(arrowHolder);
  let nextStep = null;
  function moveArrow() {
    arrowHolder.visible = !!nextStep;
    if (!nextStep) return;
    const dx = nextStep.axis === 'x' ? nextStep.direction : 0, dz = nextStep.axis === 'z' ? nextStep.direction : 0;
    arrowHolder.position.set(position.x + dx * 7, 0.6, position.z + dz * 7);
    arrowHolder.rotation.y = -Math.atan2(dz, dx);
  }
  const markers = new Map();
  for (const site of [DEALER, SERVICE, ...DEPOTS]) {
    const pos = point(site);
    const group = new THREE.Group();
    const color = site === DEALER ? 0x61d5ee : site === SERVICE ? 0x79e09d : 0xffd45b;
    const ring = new THREE.Mesh(new THREE.RingGeometry(3.1, 3.5, 32), new THREE.MeshBasicMaterial({ color, side: THREE.DoubleSide, depthTest: false, transparent: true, opacity: 0.9 }));
    ring.rotation.x = -Math.PI / 2; ring.position.y = 0.4; ring.renderOrder = 5;
    const beam = new THREE.Mesh(new THREE.CylinderGeometry(0.12, 0.12, 12, 8), new THREE.MeshBasicMaterial({ color, transparent: true, opacity: 0.72, depthTest: false }));
    beam.position.y = 6; beam.renderOrder = 5;
    const diamond = new THREE.Mesh(new THREE.OctahedronGeometry(1.5), new THREE.MeshBasicMaterial({ color, depthTest: false }));
    diamond.position.y = 13; diamond.renderOrder = 5;
    group.add(ring, beam, diamond); group.position.set(pos.x, 0, pos.z); markerGroup.add(group);
    markers.set(site.id, group);
  }
  // Два видимых выезда находятся на одной сквозной дороге, по которой можно ехать.
  for (const [id, i] of [['gate-west', 0], ['gate-east', BLOCKS]]) {
    const group = new THREE.Group();
    const ring = new THREE.Mesh(new THREE.RingGeometry(2.3, 2.7, 32), new THREE.MeshBasicMaterial({ color: 0x68dbf0, side: THREE.DoubleSide, depthTest: false }));
    ring.rotation.x = -Math.PI / 2; ring.position.y = 0.4; ring.renderOrder = 5;
    const sign = new THREE.Mesh(new THREE.OctahedronGeometry(1.2), new THREE.MeshBasicMaterial({ color: 0x68dbf0, depthTest: false }));
    sign.position.y = 7; sign.renderOrder = 5;
    group.add(ring, sign); group.position.set(city.roadX[i], 0, city.roadZ[GATE_ROW]); markerGroup.add(group); markers.set(id, group);
  }
  function model() {
    if (vehicle) scene.remove(vehicle.group);
    vehicle = buildVehicle(state.truck, rng);
    vehicle.group.userData.isPlayer = true;
    // Голова водителя в кабине; машина всегда остаётся управляемой игроком.
    const head = new THREE.Mesh(new THREE.BoxGeometry(0.35, 0.4, 0.35), new THREE.MeshStandardMaterial({ color: 0xf0c49a }));
    head.position.set(state.truck === 'pickup' ? 0.9 : state.truck === 'semi' ? 4.9 : state.truck === 'dump' ? 3.5 : 3.7, state.truck === 'pickup' ? 1.35 : 2.15, 0.4);
    vehicle.group.add(head);
    scene.add(vehicle.group);
    vehicle.group.position.set(position.x, 0.2, position.z);
    vehicle.group.rotation.y = -heading;
  }
  model();
  const depot = id => DEPOTS.find(d => d.id === id);
  const distance = p => Math.hypot(position.x - p.x, position.z - p.z);
  // Незавершённая операция восстанавливается только в соответствующей точке.
  if (state.operation) {
    const site = depot(state.operation.depotId);
    const sameLocation = site && (site.remote ? city.isRoute && site.edge === city.edge : !city.isRoute && (site.city ?? 0) === city.id);
    if (!sameLocation || distance(point(site)) >= 6) state.operation = null;
  }
  const atDealer = () => !city.isRoute && city.id === 0 && distance(dealerPos) < 7 && Math.abs(speed) < 2;
  const atService = () => !city.isRoute && distance(point(SERVICE)) < 7 && Math.abs(speed) < 1.5;
  function currentTarget() {
    const job = jobInfo(state);
    const destination = navigateCity !== null ? { city: navigateCity, name: CITIES[navigateCity] }
      : navigateService ? { ...SERVICE, city: city.id }
      : navigateDealer ? { ...DEALER, city: 0 }
      : job ? depot(state.job.stage === 'pickup' ? job.from : job.to) : null;
    if (!destination) return null;
    const destinationCity = destination.city ?? 0;
    if (city.isRoute) {
      if (destination.remote && destination.edge === city.edge) return destination;
      const direction = routeDirection(city.edge, destination.remote ? destination.edge : destinationCity, position.x, city.size);
      const endpoint = direction > 0 ? neighbour(city.edge, 1) : city.edge;
      return { id: direction > 0 ? 'gate-east' : 'gate-west', i: direction > 0 ? BLOCKS : 0, j: GATE_ROW,
        name: `Трасса → ${CITIES[endpoint]}`, gate: true, direction };
    }
    if (destination.remote || destinationCity !== city.id) {
      const direction = destination.remote ? remoteExit(city.id, destination.edge) : directionTo(city.id, destinationCity);
      return { id: direction > 0 ? 'gate-east' : 'gate-west', i: direction > 0 ? BLOCKS : 0, j: GATE_ROW,
        name: `${direction > 0 ? 'Восточный' : 'Западный'} выезд → ${CITIES[neighbour(city.id, direction)]}`, gate: true, direction };
    }
    return destination.i === undefined ? null : destination;
  }
  function save() {
    try { localStorage.setItem(SAVE, JSON.stringify({ state, position, heading, city: city.id, routeSize: city.isRoute ? city.size : undefined, location: city.isRoute ? { type: 'route', edge: city.edge } : { type: 'city', id: city.id } })); } catch { /* private mode / full storage */ }
  }
  function notice(err, success) { notify(err || success); if (!err) save(); render(); }
  function cargoFinished(event) {
    if (!event) return;
    navigateDealer = false;
    notice(null, event.type === 'pickup' ? `Груз «${event.job.cargo}» погружен. Везите к месту доставки!` : `Доставка завершена: ${money(event.job.pay)}, +${event.job.rep} репутации`);
  }
  function button(text, action, disabled = false) {
    const b = document.createElement('button'); b.className = 'driver-action'; b.textContent = text; b.disabled = disabled; b.addEventListener('click', action); return b;
  }
  function line(parent, text, className) { const p = document.createElement('p'); p.textContent = text; if (className) p.className = className; parent.append(p); return p; }
  function render() {
    el('driverCity').textContent = city.isRoute ? `Трасса: ${CITIES[city.edge]} ↔ ${CITIES[neighbour(city.edge, 1)]} · ${BIOME_NAMES[city.biomeAt(position.x)]}` : `${CITIES[city.id]} · выезды ← →`;
    const section = city.isRoute ? routeSectionAt(city.edge, position.x, city.size, ROAD) : null;
    el('sectionLabel').textContent = section
      ? `${BIOME_NAMES[section.biome]}${Math.abs(position.z - city.network.gateZ) > ROAD / 2 ? ' · местная дорога' : ''} · участок ${section.inBiome}/${SECTIONS_PER_BIOME} · трасса ${section.index + 1}/${section.total}`
      : 'Город · перемещение по участкам';
    for (const id of ['sectionWest', 'sectionEast', 'sectionNorth', 'sectionSouth']) {
      const vertical = id === 'sectionNorth' || id === 'sectionSouth';
      const direction = id === 'sectionWest' || id === 'sectionNorth' ? -1 : 1;
      const available = !city.isRoute || ruralStep(city.network, position, vertical ? 'z' : 'x', direction) !== null;
      el(id).disabled = autoDriving || !!sectionMove || !!state.operation || !available || !!playerPass && (vertical || direction !== playerPass.direction);
      el(id).classList.remove('recommended'); el(id).removeAttribute('aria-current');
    }
    const op = state.operation;
    el('cargoOperation').hidden = !op;
    if (op) {
      el('cargoOperationText').textContent = `${op.stage === 'pickup' ? 'Погрузка' : 'Разгрузка'} · осталось ${Math.ceil(op.remaining)} с`;
      el('cargoProgress').max = op.total; el('cargoProgress').value = op.total - op.remaining;
    }
    el('signalStatus').hidden = !sectionMove?.waiting;
    el('sectionProgress').hidden = !sectionMove;
    if (sectionMove) el('sectionProgress').value = Math.min(1, Math.abs(position[sectionMove.axis] - sectionMove.start) / sectionMove.distance);
    el('driverSummary').textContent = `${money(state.money)} · ★ ${state.reputation} · ${TRUCKS[state.truck].name} (${TRUCKS[state.truck].capacity} т)`;
    const status = vehicleStatus(state);
    const road = ROAD_TYPES[city.roadTypeAt(position.x, position.z)];
    el('vehicleStatus').textContent = `${road.name} · ${Math.round(Math.abs(speed) * 3.6)} км/ч · ⛽ ${Math.ceil(status.fuel)} л · 🔧 ${Math.round(status.condition)}%`;
    const limit = permittedSpeed(TRUCKS[state.truck].maxSpeed, status.condition, road.limit);
    const intactLimit = Math.min(TRUCKS[state.truck].maxSpeed, road.limit);
    const aheadLimit = autoDriving && sectionMove ? trafficSpeedLimit(position, heading, vehicle.length, state.truck === 'pickup' ? 1.9 : 2.2, getTraffic().vehicles, speed) : Infinity;
    const red = sectionMove?.signal && !sectionMove.crossedStop && sectionMove.signal.phase !== (sectionMove.axis === 'x' ? 'EW' : 'NS');
    const approachingStop = !autoDriving && sectionMove && Math.abs(sectionMove.target - position[sectionMove.axis]) < Math.max(3, speed * speed / 18 + 1);
    el('speedReason').textContent = red ? 'Причина замедления: красный свет' : aheadLimit < limit - .5 ? 'Причина замедления: транспорт впереди' :
      approachingStop ? 'Торможение: конец участка' : limit < intactLimit - .5 ? `Предел ${Math.round(limit * 3.6)} км/ч · состояние, нужен сервис` : `Предел здесь: ${Math.round(limit * 3.6)} км/ч`;
    const job = jobInfo(state), target = straightCruise ? null : currentTarget();
    const targetPos = target && point(target);
    const step = guidance(city, position, target && { ...target, ...targetPos }, city.size, ROAD);
    nextStep = step; moveArrow();
    const driveButton = el('autoDrive');
    driveButton.textContent = autoDriving ? '■ Остановить поездку' : '▶ Ехать к цели';
    driveButton.disabled = !autoDriving && (!step || !!sectionMove || !!state.operation);
    driveButton.setAttribute('aria-pressed', String(autoDriving));
    el('driverHud').classList.toggle('touring', autoDriving);
    const cruiseButton = el('cruiseDrive');
    cruiseButton.hidden = !city.isRoute || autoDriving;
    const onHighway = city.isRoute && Math.abs(position.z-city.network.gateZ) < ROAD / 2 - .25;
    const horizontal = sectionMove ? sectionMove.axis === 'x' : Math.abs(Math.cos(heading)) > .9;
    cruiseButton.disabled = !onHighway || !horizontal || !!state.operation || !!playerPass || status.fuel <= 0;
    el('overtake').disabled = !city.isRoute || !sectionMove || sectionMove.axis !== 'x' || !!playerPass;
    el('overtake').textContent = playerPass ? 'Обгон выполняется…' : '⇄ Обогнать';
    if (step) { el(step.id).classList.add('recommended'); el(step.id).setAttribute('aria-current', 'step'); }
    el('navigationHint').textContent = step ? `Следуйте подсвеченной стрелке ${step.id === 'sectionWest' ? '←' : step.id === 'sectionEast' ? '→' : step.id === 'sectionNorth' ? '↑' : '↓'}` : target ? 'Вы у цели' : 'Выберите цель для навигации';
    const arrow = el('routeArrow');
    arrow.hidden = !target;
    if (target) {
      const next = step ? { x: position.x + (step.axis === 'x' ? step.direction * 20 : 0), z: position.z + (step.axis === 'z' ? step.direction * 20 : 0) } : targetPos;
      const a = new THREE.Vector3(position.x, 0, position.z).project(camera);
      const b = new THREE.Vector3(next.x, 0, next.z).project(camera);
      arrow.style.transform = `rotate(${Math.atan2(b.x - a.x, b.y - a.y)}rad)`;
    }
    el('driverGoal').textContent = straightCruise ? 'Круиз: прямо до города' : target ? `${target.gate ? '' : navigateService ? 'Сервис: ' : navigateDealer ? 'Дилер: ' : state.job ? (state.job.stage === 'pickup' ? 'Погрузка: ' : 'Доставка: ') : ''}${target.name} · ${Math.round(distance(point(target)))} м` : 'Выберите заказ или город';
    for (const [id, marker] of markers) marker.visible = id.startsWith('gate-') ? !city.isRoute : (city.isRoute ? id === target?.id && !!target?.remote : id === 'service' || (id === 'dealer' && city.id === 0) || (id === target?.id && !target?.remote));
    const orders = el('ordersContent');
    if (!panel.hidden && panel.dataset.tab === 'orders') {
    orders.replaceChildren();
    if (job) {
      line(orders, `${job.cargo} · ${job.weight} т · ${money(job.pay)}`, 'driver-emphasis');
      line(orders, `${depot(job.from).name} → ${depot(job.to).name}`);
      line(orders, state.operation ? 'Идёт погрузка или разгрузка. Дождитесь завершения или пропустите время.' : state.job.stage === 'pickup' ? 'Едьте к жёлтому маркеру погрузки и остановитесь.' : 'Груз на борту. Остановитесь у жёлтого маркера доставки.');
      orders.append(button('Показать маршрут', () => { navigateDealer = false; navigateService = false; navigateCity = null; render(); }));
      orders.append(button('Отменить заказ · −5 репутации', () => { cancelJob(state); navigateDealer = false; navigateService = false; navigateCity = null; notice(null, 'Заказ отменён'); }));
    } else {
      line(orders, 'Выберите перевозку. Для погрузки и разгрузки остановитесь у маркера.');
      for (const j of offers(state)) {
        const item = document.createElement('div'); item.className = 'offer';
        line(item, `${j.cargo} · ${j.weight} т · ${money(j.pay)} · +${j.rep} ★`, 'driver-emphasis');
        line(item, `${depot(j.from).name} → ${depot(j.to).name}`);
        item.append(button(j.weight > TRUCKS[state.truck].capacity ? 'Нужен грузовик больше' : 'Взять заказ', () => { const err = takeJob(state, j.id); if (!err) { navigateDealer = false; navigateService = false; navigateCity = null; } notice(err, 'Заказ принят: следуйте к погрузке'); }, j.weight > TRUCKS[state.truck].capacity));
        orders.append(item);
      }
    }
    }
    const cities = el('citiesContent');
    if (!panel.hidden && panel.dataset.tab === 'cities') {
    cities.replaceChildren();
    line(cities, 'Выберите город. Голубые маркеры — выезды по дороге на восток и запад.');
    for (let id = 0; id < CITIES.length; id++) {
      const item = document.createElement('div'); item.className = 'offer';
      line(item, `${CITIES[id]}${!city.isRoute && id === city.id ? ' · вы здесь' : ''}`, 'driver-emphasis');
      item.append(button(!city.isRoute && id === city.id ? 'Вы здесь' : 'Проложить маршрут', () => {
        navigateCity = id; navigateDealer = false; navigateService = false; panel.hidden = true; render();
      }, !city.isRoute && id === city.id));
      cities.append(item);
    }
    }
    const service = el('serviceContent');
    if (!panel.hidden && panel.dataset.tab === 'service') {
      service.replaceChildren();
      line(service, `Баланс: ${money(state.money)} · Доход: ${money(state.earnings)} · Расходы: ${money(state.expenses)}`, 'driver-emphasis');
      line(service, `Бак: ${status.fuel.toFixed(1)} л / 100 л · Состояние: ${Math.round(status.condition)}%`);
      line(service, `АЗС: ${FUEL_PRICE} ₽/л · Ремонт: ${REPAIR_PRICE} ₽/%. Заправка и ремонт выполняются частично, если денег не хватает.`);
      line(service, atService() ? 'Вы остановились у АЗС и сервиса.' : 'Остановитесь у зелёного маркера АЗС в любом городе.');
      service.append(button('Показать АЗС', () => { navigateService = true; navigateDealer = false; navigateCity = null; panel.hidden = true; render(); }));
      service.append(button('Заправить', () => notice(refuel(state, atService()), 'Заправка выполнена'), !atService() || status.fuel >= 99.99));
      service.append(button('Отремонтировать', () => notice(repair(state, atService()), 'Ремонт выполнен'), !atService() || status.condition >= 99.99));
      if (status.fuel <= 1) service.append(button('Вызвать топливо: 8 л, до 400 ₽ и −2 репутации', () => notice(emergencyFuel(state), 'Аварийное топливо доставлено')));
      line(service, `Аварий: ${state.accidents}${lastAccident ? ` · ${lastAccident}` : ''}`);
    }
    const shop = el('dealerContent');
    if (!panel.hidden && panel.dataset.tab === 'dealer') {
    shop.replaceChildren();
    line(shop, atDealer() ? 'Вы у дилера. Можно купить или сменить грузовик.' : 'Чтобы купить, получить или сменить грузовик, остановитесь у голубого маркера дилера.');
    shop.append(button('Показать дорогу к дилеру', () => { navigateDealer = true; navigateService = false; navigateCity = null; panel.hidden = true; render(); }));
    if (state.pending) {
      const t = TRUCKS[state.pending.kind];
      line(shop, state.pending.remaining > 0 ? `Заказан ${t.name}: прибудет через ${Math.ceil(state.pending.remaining)} с игры` : `${t.name} прибыл к дилеру.`, 'driver-emphasis');
      if (state.pending.remaining > 0) shop.append(button('Пропустить ожидание грузовика', () => {
        if (isPaused()) { notify('Сначала снимите игру с паузы'); return; }
        if (!atDealer() || sectionMove || state.operation) { notify('Остановитесь у дилера и завершите текущую операцию'); return; }
        const seconds = state.pending.remaining;
        onSkipTime(seconds); advanceOrder(state, seconds); notice(null, 'Грузовик прибыл к дилеру');
      }, !atDealer() || !!sectionMove || !!state.operation));
      if (state.pending.remaining <= 0) shop.append(button('Получить грузовик', () => notice(collectTruck(state, atDealer()), 'Грузовик получен'), !atDealer()));
    }
    for (const [kind, t] of Object.entries(TRUCKS)) {
      const item = document.createElement('div'); item.className = 'offer';
      const owned = state.owned.includes(kind);
      line(item, `${t.name} · ${t.capacity} т${owned ? ' · ваш' : ` · ${money(t.price)}`}`, 'driver-emphasis');
      if (t.reputation) line(item, `Спецзаказ: репутация ${t.reputation} ★, ожидание ${t.delay} с`);
      if (owned) item.append(button(state.truck === kind ? 'За рулём' : 'Сесть за руль', () => { const err = switchTruck(state, kind, atDealer()); if (!err) { speed = 0; model(); } notice(err, `Вы выбрали ${t.name}`); }, !atDealer() || state.truck === kind));
      else item.append(button(t.delay ? 'Заказать' : 'Купить', () => notice(acquireTruck(state, kind, atDealer()), t.delay ? 'Грузовик заказан' : 'Грузовик куплен'), !atDealer() || !!state.pending || state.money < t.price || state.reputation < (t.reputation || 0)));
      shop.append(item);
    }
    }
  }
  const panel = el('driverPanel');
  function openPanel(tab) {
    const isOpen = !panel.hidden && panel.dataset.tab === tab;
    panel.hidden = isOpen;
    panel.dataset.tab = tab;
    el('ordersContent').hidden = tab !== 'orders';
    el('dealerContent').hidden = tab !== 'dealer';
    el('citiesContent').hidden = tab !== 'cities';
    el('serviceContent').hidden = tab !== 'service';
    render();
  }
  el('ordersButton').addEventListener('click', () => openPanel('orders'));
  el('citiesButton').addEventListener('click', () => openPanel('cities'));
  el('mapButton').addEventListener('click', () => {
    const dialog = el('worldMapDialog');
    const location = city.isRoute ? { type: 'route', edge: city.edge } : { type: 'city', id: city.id };
    const data = worldMapData(location, position, city.size, ROAD, navigateCity);
    const chooseCity = id => {
      if (!city.isRoute && city.id === id) {
        navigateCity = null; notify(`Вы уже в городе ${CITIES[id]}`);
      } else {
        navigateCity = id; navigateDealer = false; navigateService = false;
        notify(`Маршрут: ${CITIES[id]}`);
      }
      panel.hidden = true; dialog.close(); render();
    };
    const routeSelect = el('mapRouteSelect');
    routeSelect.replaceChildren();
    const placeholder = document.createElement('option'); placeholder.value = ''; placeholder.textContent = 'Выберите трассу'; placeholder.disabled = true; routeSelect.append(placeholder);
    data.edges.forEach(edge => {
      const option = document.createElement('option'); option.value = edge.edge;
      option.textContent = `${edge.from.name} ↔ ${edge.to.name}`; routeSelect.append(option);
    });
    const list = el('mapCityList'); list.replaceChildren();
    CITIES.forEach((name, id) => list.append(button(name, () => chooseCity(id))));
    el('worldMap').classList.remove('zoomed'); el('worldMap').scrollLeft = 0;
    el('mapZoom').setAttribute('aria-pressed', 'false'); el('mapZoom').textContent = 'Увеличить карту';
    const siteList = el('mapRouteSites');
    const showRoute = (edgeId, scroll = false) => {
      const edge = data.edges[edgeId];
      if (!edge) return;
      routeSelect.value = String(edgeId);
      renderWorldMap(el('worldMap'), data, chooseCity, id => showRoute(id, true), edgeId);
      const here = city.isRoute && city.edge === edgeId;
      const routeCity = { isRoute: true, edge: edgeId, network: edge.network };
      renderLocalMap(el('localMap'), routeCity, here ? position : null, edge.sites, ROUTE_SIZE, ROAD);
      el('localMapTitle').textContent = `${edge.from.name} ↔ ${edge.to.name}`;
      const section = here ? routeSectionAt(edgeId, position.x, ROUTE_SIZE, ROAD) : null;
      el('localMapInfo').textContent = (section ? `${BIOME_NAMES[section.biome]} · участок ${section.index + 1}/${section.total}. Голубая точка — вы. ` : '') + 'Цвета — биомы, светлые линии — местные дороги, жёлтые точки — базы.';
      siteList.replaceChildren();
      if (edge.sites.length) edge.sites.forEach(site => { const item = document.createElement('li'); item.textContent = site.name; siteList.append(item); });
      else { const item = document.createElement('li'); item.textContent = 'Баз на этой трассе нет'; siteList.append(item); }
      if (scroll && matchMedia('(max-width: 760px)').matches) el('localMapTitle').scrollIntoView({ block: 'nearest' });
    };
    routeSelect.onchange = () => showRoute(Number(routeSelect.value));
    const cityView = el('mapCityView'); cityView.hidden = city.isRoute;
    cityView.onclick = () => {
      const sites = [SERVICE, ...(city.id === 0 ? [DEALER] : []), ...DEPOTS.filter(site => !site.remote && (site.city ?? 0) === city.id)];
      renderLocalMap(el('localMap'), city, position, sites, city.size, ROAD);
      renderWorldMap(el('worldMap'), data, chooseCity, id => showRoute(id, true));
      el('localMapTitle').textContent = `Улицы: ${CITIES[city.id]}`;
      el('localMapInfo').textContent = 'Голубая точка — вы, жёлтые — склады, зелёная — сервис.' + (city.id === 0 ? ' Голубой маркер — дилер.' : '');
      siteList.replaceChildren(); routeSelect.value = '';
    };
    showRoute(city.isRoute ? city.edge : city.id);
    panel.hidden = true;
    dialog.showModal();
  });
  el('mapZoom').addEventListener('click', () => {
    const enlarged = el('worldMap').classList.toggle('zoomed');
    el('mapZoom').setAttribute('aria-pressed', String(enlarged));
    el('mapZoom').textContent = enlarged ? 'Показать всю карту' : 'Увеличить карту';
  });
  el('skipCargo').addEventListener('click', () => {
    if (!state.operation) return;
    if (isPaused()) { notify('Сначала снимите игру с паузы'); return; }
    const seconds = state.operation.remaining;
    onSkipTime(seconds); advanceOrder(state, seconds);
    cargoFinished(advanceCargoOperation(state, seconds));
    save(); render();
  });
  el('serviceButton').addEventListener('click', () => openPanel('service'));
  el('dealerButton').addEventListener('click', () => openPanel('dealer'));
  el('driverClose').addEventListener('click', () => { panel.hidden = true; });
  function travelSection(axis, direction) {
    if (sectionMove) return;
    if (playerPass && (axis !== 'x' || direction !== playerPass.direction)) { notify('Сначала завершите обгон'); return; }
    if (state.operation) { notify('Дождитесь завершения погрузки или разгрузки'); return; }
    if (isPaused()) { notify('Сначала снимите игру с паузы'); return; }
    if (vehicleStatus(state).fuel <= 0) { notify('Нет топлива: вызовите помощь через «Сервис»'); return; }
    let target;
    if (city.isRoute) {
      target = ruralStep(city.network, position, axis, direction);
      // В автоматической поездке по магистрали едем непрерывно, а не
      // тормозим на каждом из 45 участков. Поворот к базе остаётся реальным.
      if (autoDriving && axis === 'x') {
        const destination = straightCruise ? { gate:true, direction } : currentTarget();
        if (destination) {
          const goal = straightCruise ? destination : { ...destination, ...point(destination) };
          const cruise = highwayCruiseTarget(city, position, goal, direction);
          if (cruise !== null) target = cruise;
        }
      }
      if (target === null) { notify('В этом направлении нет дороги'); return; }
    } else {
      const crossAxis = axis === 'x' ? 'z' : 'x';
      const crossLines = axis === 'x' ? city.roadZ : city.roadX;
      if (!crossLines.some(v => Math.abs(position[crossAxis] - v) < ROAD / 2 - 0.25)) {
        notify('Повернуть можно на перекрёстке'); return;
      }
      const lines = axis === 'x' ? city.roadX : city.roadZ;
      target = citySectionTarget(intersectionAnchor(position, axis, city.roadX, city.roadZ, ROAD), lines, direction);
      if (target === null && axis === 'x' && Math.abs(position.z - city.roadZ[GATE_ROW]) < ROAD / 2 - 0.25)
        target = direction * (CITY_SIZE / 2 + CITY_EXIT_LENGTH - 3);
      if (target === null) { notify('Здесь край дороги'); return; }
    }
    const start = position[axis], distance = Math.abs(target - start);
    if (distance < 0.001) return;
    const crossAxis = axis === 'x' ? 'z' : 'x';
    const crossLines = city.isRoute ? (axis === 'z' ? city.network.xs : city.network.rows) : axis === 'x' ? city.roadZ : city.roadX;
    const lane = laneCenter(axis, direction, nearestRoadLine(crossLines, position[crossAxis]));
    const crossLine = nearestRoadLine(crossLines, position[crossAxis]);
    const signal = city.isRoute ? null : city.intersections.find(i => i.lights.length && Math.abs(i[axis] - target) < 0.01 && Math.abs(i[crossAxis] - crossLine) < 0.01);
    sectionMove = { axis, direction, target, start, distance, crossStart: position[crossAxis], lane, signal, crossedStop: false, waiting: false };
    render();
  }
  function advanceAuto() {
    if (!autoDriving || sectionMove || state.operation || isPaused()) return;
    if (straightCruise) { straightCruise = false; autoDriving = false; speed = 0; notify('Круиз завершён'); render(); return; }
    const target = currentTarget();
    const step = target && guidance(city, position, { ...target, ...point(target) }, city.size, ROAD);
    if (!step) {
      autoDriving = false; speed = 0;
      notify(target ? 'Вы прибыли к цели' : 'Поездка завершена'); render(); return;
    }
    travelSection(step.axis, step.direction);
    if (!sectionMove) { autoDriving = false; speed = 0; render(); }
  }
  el('autoDrive').addEventListener('click', () => {
    if (autoDriving) {
      if (playerPass) { stopAfterPass = true; notify('Остановимся после возвращения на свою полосу'); return; }
      autoDriving = false; straightCruise = false; sectionMove = null; speed = 0;
      notify('Поездка остановлена'); save(); render(); return;
    }
    if (isPaused()) { notify('Сначала снимите игру с паузы'); return; }
    if (sectionMove || state.operation || !currentTarget()) return;
    straightCruise = false; autoDriving = true; advanceAuto(); render();
  });
  el('cruiseDrive').addEventListener('click', () => {
    if (autoDriving || !city.isRoute || playerPass || state.operation) return;
    if (isPaused()) { notify('Сначала снимите игру с паузы'); return; }
    if (vehicleStatus(state).fuel <= 0) { notify('Нет топлива: вызовите помощь через «Сервис»'); return; }
    if (sectionMove && sectionMove.axis !== 'x') { notify('Выезжайте на основную трассу'); return; }
    if (!sectionMove && Math.abs(Math.cos(heading)) <= .9) { notify('Выберите стрелкой направление по трассе'); return; }
    const direction = sectionMove ? sectionMove.direction : Math.cos(heading) < 0 ? -1 : 1;
    const end = highwayCruiseTarget(city, position, { gate:true, direction }, direction);
    if (end === null) { notify('Круиз доступен на основной трассе до выезда в город'); return; }
    straightCruise = true; autoDriving = true;
    if (sectionMove) { sectionMove.target = end; sectionMove.distance = Math.abs(end - sectionMove.start); }
    else travelSection('x', direction);
    if (!sectionMove) { straightCruise = false; autoDriving = false; }
    else notify('Круиз: прямо до города, скорость зависит от дороги и трафика');
    render();
  });
  el('overtake').addEventListener('click', () => {
    if (!city.isRoute || !sectionMove || sectionMove.axis !== 'x' || playerPass || isPaused()) return;
    const direction = sectionMove.direction, roadZ = city.network.gateZ;
    const self = { pos:position, direction, v:vehicle, maxSpeed:Math.min(TRUCKS[state.truck].maxSpeed, ROAD_TYPES.highway.limit) };
    const lead = passingCandidate(self, getTraffic().vehicles, city.network.junctions, roadZ, city.size/2 - 12);
    if (!lead) { notify('Обгон невозможен: нет запаса места или встречная полоса занята'); return; }
    const span = Math.min(110, city.size/2 - 15 - direction * position.x,
      ...city.network.junctions.map(j => (j.x-position.x)*direction).filter(d => d > 0).map(d => d - 9));
    const intended = position.x + direction * span;
    if (direction * (intended-sectionMove.target) > 0) {
      // Не изменяем цель автоматической поездки/съезд к базе.
      if (autoDriving) { notify('Недостаточно места до поворота'); return; }
      sectionMove.target = intended; sectionMove.distance = Math.abs(intended-sectionMove.start);
    }
    playerPass = { lead, phase:'out', direction, pos:{x:position.x,z:position.z}, v:vehicle };
    notify('Обгон: следите за встречной полосой'); render();
  });
  el('sectionWest').addEventListener('click', () => travelSection('x', -1));
  el('sectionEast').addEventListener('click', () => travelSection('x', 1));
  el('sectionNorth').addEventListener('click', () => travelSection('z', -1));
  el('sectionSouth').addEventListener('click', () => travelSection('z', 1));
  function accident(name, joules) {
    if (collisionCooldown > 0 || joules < 1500) return false;
    collisionCooldown = 4;
    sectionMove = null; autoDriving = false; straightCruise = false; playerPass = null;
    const outcome = recordAccident(state, joules);
    lastAccident = `${name}, ${outcome.label}, ${outcome.kilojoules} кДж, штраф ${money(outcome.charged)}`;
    notify(`ДТП: ${lastAccident} · состояние −${outcome.damage}%`);
    save(); render();
    return true;
  }
  function update(dt) {
    collisionCooldown = Math.max(0, collisionCooldown - dt);
    const status = vehicleStatus(state);
    const surfaceType = city.roadTypeAt(position.x, position.z);
    const max = permittedSpeed(TRUCKS[state.truck].maxSpeed, status.condition, ROAD_TYPES[surfaceType].limit);
    if (sectionMove && status.fuel <= 0) { sectionMove = null; autoDriving = false; straightCruise = false; playerPass = null; speed = 0; notify('Топливо закончилось: вызовите помощь через «Сервис»'); render(); }
    let nx = position.x, nz = position.z, through = false;
    if (sectionMove) {
      heading = sectionMove.axis === 'x' ? (sectionMove.direction > 0 ? 0 : Math.PI) : (sectionMove.direction > 0 ? Math.PI / 2 : -Math.PI / 2);
      const remaining = Math.abs(sectionMove.target - position[sectionMove.axis]);
      const followingLimit = autoDriving ? trafficSpeedLimit(position, heading, vehicle.length, state.truck === 'pickup' ? 1.9 : 2.2, getTraffic().vehicles, speed) : Infinity;
      // В автопоездке на прямой не тормозим до нуля на каждом перекрёстке.
      // Следующий участок всё равно начинается отдельно и имеет свой светофор.
      if (autoDriving && !city.isRoute && !playerPass) {
        const dest = currentTarget();
        const end = { ...position, [sectionMove.axis]: sectionMove.target,
          [sectionMove.axis === 'x' ? 'z' : 'x']: sectionMove.lane };
        const next = dest && guidance(city, end, { ...dest, ...point(dest) }, city.size, ROAD);
        through = continueStraight(sectionMove, next, true);
      }
      const signal = sectionMove.signal;
      let signalLimit = Infinity;
      if (signal && !sectionMove.crossedStop && signal.phase !== (sectionMove.axis === 'x' ? 'EW' : 'NS')) {
        const stop = stopCenter(sectionMove.target, sectionMove.direction, vehicle.length);
        const gap = (stop - position[sectionMove.axis]) * sectionMove.direction;
        if ((stop - sectionMove.start) * sectionMove.direction >= -.01) signalLimit = Math.sqrt(18 * Math.max(0, gap));
      }
      speed = sectionSpeed(speed, Math.min(max, followingLimit, signalLimit), remaining + (through ? PITCH : 0), dt);
      let coordinate = position[sectionMove.axis] + sectionMove.direction * Math.min(remaining, speed * dt);
      const signalResult = signalStep(sectionMove, position[sectionMove.axis], coordinate, sectionMove.signal?.phase, vehicle.length);
      coordinate = signalResult.coordinate; sectionMove.crossedStop = signalResult.crossed; sectionMove.waiting = signalResult.waiting;
      if (signalResult.waiting) speed = 0;
      ({ x: nx, z: nz } = lanePoint(sectionMove, coordinate));
      if (playerPass) {
        const pass = playerPass; pass.pos.x = position.x; pass.pos.z = position.z;
        const others = getTraffic().vehicles, roadZ = city.network.gateZ;
        const leadPresent = others.includes(pass.lead);
        const danger = others.some(o => o !== pass.lead && Math.abs(o.pos.z-(roadZ-pass.direction*1.7)) < 2 &&
          (o.pos.x-position.x)*pass.direction > 0 && (o.pos.x-position.x)*pass.direction < 35 && o.direction !== pass.direction);
        if (pass.phase !== 'return' && (!leadPresent || danger || pass.phase === 'pass' && (position.x-pass.lead.pos.x)*pass.direction > (vehicle.length+pass.lead.v.length)/2+7) && canReturn(pass, others, roadZ)) pass.phase = 'return';
        if (pass.phase !== 'pass') {
          const prev = pass.pos.z;
          const complete = passingLaneStep(pass, dt, roadZ);
          const width = state.truck === 'pickup' ? 1.9 : 2.2;
          if (others.some(o => rectanglesOverlap({x:position.x,z:pass.pos.z,heading,length:vehicle.length,width}, {x:o.pos.x,z:o.pos.z,heading:o.heading,length:o.v.length,width:o.v.category === 'truck' || o.v.kind === 'bus' ? 2.3 : 1.9}))) pass.pos.z = prev;
          else if (complete) { if (pass.phase === 'out') pass.phase = 'pass'; else { playerPass = null; if (stopAfterPass) { stopAfterPass = false; autoDriving = false; straightCruise = false; sectionMove = null; speed = 0; notify('Поездка остановлена'); } } }
        }
        nz = pass.pos.z;
      }
    } else speed = 0;
    // Машина остаётся на дорожной сети, а не проезжает сквозь кварталы.
    const onRoad = (x, z) => city.isRoute ? city.onRoad(x, z) : city.roadX.some(r => Math.abs(x - r) < ROAD / 2 - 0.25) || city.roadZ.some(r => Math.abs(z - r) < ROAD / 2 - 0.25);
    if (onRoad(nx, nz)) {
      const distanceDriven = Math.hypot(nx - position.x, nz - position.z);
      position.x = nx; position.z = nz;
      burnFuel(state, distanceDriven, surfaceType);
      if (status.fuel <= 0 && !fuelEmptyNotified) { fuelEmptyNotified = true; notify('Топливо закончилось: вызовите помощь через «Сервис»'); }
      if (status.fuel > 0) fuelEmptyNotified = false;
    } else {
      if ((surfaceType === 'bridge' || surfaceType === 'highwayBridge') && Math.abs(speed) > 2) {
        const load = state.job?.stage === 'delivery' ? (jobInfo(state)?.weight || 0) * 1000 : 0;
        accident('Наезд на ограждение моста', impactEnergy(massOf(state.truck) + load, Infinity, Math.abs(speed)));
      }
      speed = 0;
      if (sectionMove) { sectionMove = null; autoDriving = false; straightCruise = false; notify('Участок недоступен'); render(); }
    }
    if (collisionCooldown === 0) {
      const width = state.truck === 'pickup' ? 1.9 : 2.2;
      const playerRect = { x: position.x, z: position.z, heading, length: vehicle.length, width };
      const load = state.job?.stage === 'delivery' ? (jobInfo(state)?.weight || 0) * 1000 : 0;
      for (const h of city.hazards) {
        if (Math.abs(speed) > 2 && rectanglesOverlap(playerRect, { x: h.x, z: h.z, heading: 0, length: h.radius * 2, width: h.radius * 2 }) &&
            accident('Наезд на дорожные работы', impactEnergy(massOf(state.truck) + load, Infinity, Math.abs(speed)))) { speed = 0; break; }
      }
      if (collisionCooldown === 0) for (const other of getTraffic().vehicles) {
        if (Math.hypot(other.pos.x - position.x, other.pos.z - position.z) > (vehicle.length + other.v.length) / 2 + 2) continue;
        const otherRect = { x: other.pos.x, z: other.pos.z, heading: other.heading, length: other.v.length, width: other.v.category === 'truck' || other.v.kind === 'bus' ? 2.3 : 1.9 };
        if (!rectanglesOverlap(playerRect, otherRect)) continue;
        const vx = Math.cos(heading) * speed - Math.cos(other.heading) * other.speed;
        const vz = Math.sin(heading) * speed - Math.sin(other.heading) * other.speed;
        const relative = Math.hypot(vx, vz);
        if (relative < 2) continue;
        const hit = impactEnergy(massOf(state.truck) + load, massOf(other.v.kind), relative);
        const headingA = speed < 0 ? heading + Math.PI : heading;
        if (accident(accidentKind(headingA, other.heading), hit)) { speed = 0; other.speed = 0; break; }
      }
    }
    // Переход только при движении наружу по сквозной дороге, без телепорта из меню.
    const deltaX = Math.cos(heading) * speed;
    const direction = exitDirection(position.x, position.z, deltaX, city.roadZ[GATE_ROW], city.size, ROAD, city.isRoute ? 0 : CITY_EXIT_LENGTH);
    if (direction) {
      const location = nextLocation(city.isRoute ? { type: 'route', edge: city.edge } : { type: 'city', id: city.id }, direction);
      city = onTravel(location, direction);
      if (sectionMove) { sectionMove = null; speed = 0; }
      position.x = direction > 0 ? city.roadX[0] + 2 : city.roadX[BLOCKS] - 2;
      position.z = laneCenter('x', direction, city.roadZ[GATE_ROW]);
      followTruck(cam.target, position);
      if (!city.isRoute && straightCruise) { straightCruise = false; autoDriving = false; }
      if (!city.isRoute && navigateCity === city.id) { navigateCity = null; autoDriving = false; }
      notify(city.isRoute ? `Трасса: ${CITIES[city.edge]} ↔ ${CITIES[neighbour(city.edge, 1)]}` : `Вы въехали в город ${CITIES[city.id]}`);
      save(); render();
    }
    if (sectionMove) {
      el('sectionProgress').value = Math.min(1, Math.abs(position[sectionMove.axis] - sectionMove.start) / sectionMove.distance);
      if (Math.abs(position[sectionMove.axis] - sectionMove.target) < 0.001) {
        sectionMove = null; if (!through) speed = 0; save(); render();
      }
    }
    vehicle.group.position.set(position.x, 0.2, position.z); vehicle.group.rotation.y = -heading;
    for (const wheel of vehicle.wheels) { wheel.mesh.rotation.z -= speed / wheel.r * dt; if (wheel.steer) wheel.mesh.rotation.y = 0; }
    followTruck(cam.target, position); moveArrow();
    advanceOrder(state, dt);
    if (state.operation) cargoFinished(advanceCargoOperation(state, dt));
    if (!sectionMove && !state.operation && Math.abs(speed) < 1.5) {
      for (const site of DEPOTS) if ((site.remote ? city.isRoute && site.edge === city.edge : !city.isRoute && (site.city ?? 0) === city.id) && distance(point(site)) < 6) {
        if (startCargoOperation(state, site.id)) { autoDriving = false; notify(state.job.stage === 'pickup' ? 'Началась погрузка' : 'Началась разгрузка'); save(); render(); break; }
      }
    }
    advanceAuto();
    if ((refreshTimer += dt) >= 0.35) { refreshTimer = 0; render(); }
    if ((saveTimer += dt) >= 3) { saveTimer = 0; save(); }
  }
  // Камера всегда привязана к грузовику.
  cam.view = 18; resize(); followTruck(cam.target, position);
  render();
  return { update, get player() { return vehicle.group; }, get trafficState() { return { pos: position, heading, speed, direction: Math.abs(Math.cos(heading)) > .9 ? (Math.cos(heading) < 0 ? -1 : 1) : 0, v: vehicle }; }, isPlayer: root => root === vehicle.group, save };
}
