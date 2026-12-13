import * as THREE from '../vendor/three.module.js';
import { buildVehicle } from './models.js';
import { CITY_SIZE, ROAD } from './city.js';
import { TRUCKS, DEPOTS, DEALER, initialState, restoreState, offers, takeJob, jobInfo, advanceJob, cancelJob, acquireTruck, advanceOrder, collectTruck, switchTruck } from './logistics.js';

const SAVE = 'isocity-driver-v1';
const money = n => `${Math.round(n).toLocaleString('ru-RU')} ₽`;
const el = id => document.getElementById(id);

export function createDriver({ scene, city, rng, camera, cam, resize, notify }) {
  let saved = null;
  try { saved = JSON.parse(localStorage.getItem(SAVE)); } catch { /* storage unavailable */ }
  let state = saved ? restoreState(saved.state) : initialState();
  const point = site => ({ x: city.roadX[site.i], z: city.roadZ[site.j] });
  const dealerPos = point(DEALER);
  const coordsValid = saved?.position && Number.isFinite(saved.position.x) && Number.isFinite(saved.position.z) && Math.abs(saved.position.x) <= CITY_SIZE / 2 && Math.abs(saved.position.z) <= CITY_SIZE / 2;
  const position = coordsValid ? { x: saved.position.x, z: saved.position.z } : { ...dealerPos };
  let heading = coordsValid && Number.isFinite(saved.heading) ? saved.heading : 0;
  let speed = 0, vehicle, follow = true, navigateDealer = false, refreshTimer = 0, saveTimer = 0;
  const keys = new Set();
  const markerGroup = new THREE.Group();
  scene.add(markerGroup);
  const markers = new Map();
  for (const site of [DEALER, ...DEPOTS]) {
    const pos = point(site);
    const group = new THREE.Group();
    const color = site === DEALER ? 0x61d5ee : 0xffd45b;
    const ring = new THREE.Mesh(new THREE.RingGeometry(3.1, 3.5, 32), new THREE.MeshBasicMaterial({ color, side: THREE.DoubleSide, depthTest: false, transparent: true, opacity: 0.9 }));
    ring.rotation.x = -Math.PI / 2; ring.position.y = 0.4; ring.renderOrder = 5;
    const beam = new THREE.Mesh(new THREE.CylinderGeometry(0.12, 0.12, 12, 8), new THREE.MeshBasicMaterial({ color, transparent: true, opacity: 0.72, depthTest: false }));
    beam.position.y = 6; beam.renderOrder = 5;
    const diamond = new THREE.Mesh(new THREE.OctahedronGeometry(1.5), new THREE.MeshBasicMaterial({ color, depthTest: false }));
    diamond.position.y = 13; diamond.renderOrder = 5;
    group.add(ring, beam, diamond); group.position.set(pos.x, 0, pos.z); markerGroup.add(group);
    markers.set(site.id, group);
  }
  function model() {
    if (vehicle) scene.remove(vehicle.group);
    vehicle = buildVehicle(state.truck, rng);
    vehicle.group.userData.isPlayer = true;
    // Голова водителя в кабине; машина всегда остаётся управляемой игроком.
    const head = new THREE.Mesh(new THREE.BoxGeometry(0.35, 0.4, 0.35), new THREE.MeshStandardMaterial({ color: 0xf0c49a }));
    head.position.set(state.truck === 'pickup' ? 0.9 : state.truck === 'semi' ? 4.9 : state.truck === 'dump' ? 3.5 : 3.7, state.truck === 'pickup' ? 1.35 : 2.15, 0.4);
    vehicle.group.add(head);
    const indicator = new THREE.Mesh(new THREE.OctahedronGeometry(1.0), new THREE.MeshBasicMaterial({ color: 0x61d5ee, depthTest: false }));
    indicator.position.set(0, 5.3, 0); indicator.renderOrder = 6; vehicle.group.add(indicator);
    scene.add(vehicle.group);
    vehicle.group.position.set(position.x, 0.2, position.z);
    vehicle.group.rotation.y = -heading;
  }
  model();
  const depot = id => DEPOTS.find(d => d.id === id);
  const distance = p => Math.hypot(position.x - p.x, position.z - p.z);
  const atDealer = () => distance(dealerPos) < 7 && Math.abs(speed) < 2;
  const currentTarget = () => {
    if (navigateDealer) return DEALER;
    const job = jobInfo(state);
    return job ? depot(state.job.stage === 'pickup' ? job.from : job.to) : null;
  };
  function save() {
    try { localStorage.setItem(SAVE, JSON.stringify({ state, position, heading })); } catch { /* private mode / full storage */ }
  }
  function notice(err, success) { notify(err || success); if (!err) save(); render(); }
  function button(text, action, disabled = false) {
    const b = document.createElement('button'); b.className = 'driver-action'; b.textContent = text; b.disabled = disabled; b.addEventListener('click', action); return b;
  }
  function line(parent, text, className) { const p = document.createElement('p'); p.textContent = text; if (className) p.className = className; parent.append(p); return p; }
  function render() {
    el('driverSummary').textContent = `${money(state.money)} · ★ ${state.reputation} · ${TRUCKS[state.truck].name} (${TRUCKS[state.truck].capacity} т)`;
    const job = jobInfo(state), target = currentTarget();
    const arrow = el('routeArrow');
    arrow.hidden = !target;
    if (target) {
      const targetPos = point(target);
      const a = new THREE.Vector3(position.x, 0, position.z).project(camera);
      const b = new THREE.Vector3(targetPos.x, 0, targetPos.z).project(camera);
      arrow.style.transform = `rotate(${Math.atan2(b.x - a.x, b.y - a.y)}rad)`;
    }
    el('driverGoal').textContent = target ? `${navigateDealer ? 'Дилер' : state.job.stage === 'pickup' ? 'Погрузка' : 'Доставка'}: ${target.name} · ${Math.round(distance(point(target)))} м` : 'Выберите заказ или посетите дилера';
    for (const [id, marker] of markers) marker.visible = id === 'dealer' || id === target?.id;
    const orders = el('ordersContent'); orders.replaceChildren();
    if (job) {
      line(orders, `${job.cargo} · ${job.weight} т · ${money(job.pay)}`, 'driver-emphasis');
      line(orders, `${depot(job.from).name} → ${depot(job.to).name}`);
      line(orders, state.job.stage === 'pickup' ? 'Едьте к жёлтому маркеру погрузки и остановитесь.' : 'Груз на борту. Остановитесь у жёлтого маркера доставки.');
      orders.append(button('Показать маршрут', () => { navigateDealer = false; follow = true; render(); }));
      orders.append(button('Отменить заказ · −5 репутации', () => { cancelJob(state); navigateDealer = false; notice(null, 'Заказ отменён'); }));
    } else {
      line(orders, 'Выберите перевозку. Для погрузки и разгрузки остановитесь у маркера.');
      for (const j of offers(state)) {
        const item = document.createElement('div'); item.className = 'offer';
        line(item, `${j.cargo} · ${j.weight} т · ${money(j.pay)} · +${j.rep} ★`, 'driver-emphasis');
        line(item, `${depot(j.from).name} → ${depot(j.to).name}`);
        item.append(button(j.weight > TRUCKS[state.truck].capacity ? 'Нужен грузовик больше' : 'Взять заказ', () => { const err = takeJob(state, j.id); if (!err) { navigateDealer = false; follow = true; } notice(err, 'Заказ принят: следуйте к погрузке'); }, j.weight > TRUCKS[state.truck].capacity));
        orders.append(item);
      }
    }
    const shop = el('dealerContent'); shop.replaceChildren();
    line(shop, atDealer() ? 'Вы у дилера. Можно купить или сменить грузовик.' : 'Чтобы купить, получить или сменить грузовик, остановитесь у голубого маркера дилера.');
    shop.append(button('Показать дорогу к дилеру', () => { navigateDealer = true; follow = true; render(); }));
    if (state.pending) {
      const t = TRUCKS[state.pending.kind];
      line(shop, state.pending.remaining > 0 ? `Заказан ${t.name}: прибудет через ${Math.ceil(state.pending.remaining)} с игры` : `${t.name} прибыл к дилеру.`, 'driver-emphasis');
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
  const panel = el('driverPanel');
  function openPanel(tab) {
    const isOpen = !panel.hidden && panel.dataset.tab === tab;
    panel.hidden = isOpen;
    panel.dataset.tab = tab;
    el('ordersContent').hidden = tab !== 'orders';
    el('dealerContent').hidden = tab !== 'dealer';
    render();
  }
  el('ordersButton').addEventListener('click', () => openPanel('orders'));
  el('dealerButton').addEventListener('click', () => openPanel('dealer'));
  el('driverClose').addEventListener('click', () => { panel.hidden = true; });
  el('followButton').addEventListener('click', () => { follow = !follow; el('followButton').classList.toggle('active', follow); if (follow) notify('Камера следует за грузовиком'); });
  window.addEventListener('keydown', e => {
    if (/^(INPUT|SELECT|TEXTAREA)$/.test(document.activeElement?.tagName || '') || document.querySelector('dialog[open]')) return;
    if (['KeyW', 'KeyA', 'KeyS', 'KeyD', 'ArrowUp', 'ArrowLeft', 'ArrowDown', 'ArrowRight', 'Space'].includes(e.code)) { e.preventDefault(); keys.add(e.code); }
  });
  window.addEventListener('keyup', e => keys.delete(e.code));
  window.addEventListener('blur', () => keys.clear());
  for (const b of document.querySelectorAll('[data-drive]')) {
    const key = b.dataset.drive;
    b.addEventListener('pointerdown', e => { e.preventDefault(); b.setPointerCapture(e.pointerId); keys.add(key); });
    for (const event of ['pointerup', 'pointercancel', 'lostpointercapture']) b.addEventListener(event, () => keys.delete(key));
  }
  function update(dt) {
    const throttle = (keys.has('KeyW') || keys.has('ArrowUp') ? 1 : 0) - (keys.has('KeyS') || keys.has('ArrowDown') ? 1 : 0);
    const steer = (keys.has('KeyD') || keys.has('ArrowRight') ? 1 : 0) - (keys.has('KeyA') || keys.has('ArrowLeft') ? 1 : 0);
    const max = TRUCKS[state.truck].maxSpeed;
    if (throttle) speed = THREE.MathUtils.clamp(speed + throttle * 8 * dt, -max * 0.4, max);
    else speed *= Math.exp(-2.2 * dt);
    if (keys.has('Space')) speed *= Math.exp(-8 * dt);
    if (Math.abs(speed) < 0.03) speed = 0;
    heading += steer * Math.min(1, Math.abs(speed) / 3) * Math.sign(speed) * 1.45 * dt;
    const nx = THREE.MathUtils.clamp(position.x + Math.cos(heading) * speed * dt, -CITY_SIZE / 2 + 3, CITY_SIZE / 2 - 3);
    const nz = THREE.MathUtils.clamp(position.z + Math.sin(heading) * speed * dt, -CITY_SIZE / 2 + 3, CITY_SIZE / 2 - 3);
    // Машина остаётся на дорожной сети, а не проезжает сквозь кварталы.
    const onRoad = (x, z) => city.roadX.some(r => Math.abs(x - r) < ROAD / 2 - 0.25) || city.roadZ.some(r => Math.abs(z - r) < ROAD / 2 - 0.25);
    if (onRoad(nx, nz)) { position.x = nx; position.z = nz; } else speed = 0;
    vehicle.group.position.set(position.x, 0.2, position.z); vehicle.group.rotation.y = -heading;
    for (const wheel of vehicle.wheels) { wheel.mesh.rotation.z -= speed / wheel.r * dt; if (wheel.steer) wheel.mesh.rotation.y = -steer * 0.35; }
    if (follow) { cam.target.x += (position.x - cam.target.x) * Math.min(1, dt * 4); cam.target.z += (position.z - cam.target.z) * Math.min(1, dt * 4); }
    advanceOrder(state, dt);
    if (Math.abs(speed) < 1.5) {
      for (const site of DEPOTS) if (distance(point(site)) < 6) {
        const event = advanceJob(state, site.id);
        if (event) { navigateDealer = false; notice(null, event.type === 'pickup' ? `Груз «${event.job.cargo}» погружен. Везите к месту доставки!` : `Доставка завершена: ${money(event.job.pay)}, +${event.job.rep} репутации`); }
      }
    }
    if ((refreshTimer += dt) >= 0.35) { refreshTimer = 0; render(); }
    if ((saveTimer += dt) >= 3) { saveTimer = 0; save(); }
  }
  // Ближе к машине при первом запуске; обзор и старые инструменты сохраняются.
  cam.view = 27; resize(); cam.target.set(position.x, 0, position.z);
  render();
  return { update, get player() { return vehicle.group; }, isPlayer: root => root === vehicle.group, stopFollow() { follow = false; el('followButton').classList.remove('active'); }, save };
}
