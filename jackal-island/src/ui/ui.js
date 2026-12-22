// HUD и все окна: инвентарь с крафтом, лавка, диалоги, смерть, финал, карта.
import { ITEMS } from '../game/items.js';
import { SELL } from '../game/loot.js';
import { HOTBAR, SIZE } from '../game/inventory.js';
import { heldItem, armorValue } from '../game/player.js';
import { B } from '../world/blocks.js';
import { SITES } from '../world/sites.js';
import { SEA } from '../core/constants.js';
import { lookVector } from '../game/combat.js';
import { iconURL, hudIcon, blockColor } from './icons.js';

const $ = (sel) => document.querySelector(sel);
const DIRS = ['С', 'СВ', 'В', 'ЮВ', 'Ю', 'ЮЗ', 'З', 'СЗ'];
const STATION_NAMES = { table: 'верстак', furnace: 'печь или костёр' };
const esc = (s) => String(s).replace(/[&<>"]/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]));
const wrap = (a) => Math.atan2(Math.sin(a), Math.cos(a));

function itemInfo(key) {
  const item = ITEMS[key];
  if (!item) return '';
  switch (item.type) {
    case 'food': return `Еда: +${item.food} сытости${item.heal ? `, +${item.heal} здоровья` : ''}. Держите ПКМ.${item.sick ? ' Сырым можно отравиться — пожарьте на костре.' : ''}`;
    case 'medical': return `Лечит ${item.heal} здоровья. Держите ПКМ.`;
    case 'gun': return `Урон ${item.pellets > 1 ? `${item.pellets}×${item.damage}` : item.damage} · магазин ${item.clip} · ${ITEMS[item.ammo].name}. ЛКМ — огонь, ПКМ — прицел, R — перезарядка.`;
    case 'melee': return `Урон ${item.damage}. ЛКМ — удар, V — быстрый удар с любым предметом в руках.`;
    case 'tool': return item.tool === 'pick' ? 'Кирка: быстрее ломает камень и руду.' : item.tool === 'axe' ? 'Топор: быстрее рубит дерево.' : 'Лопата: быстрее копает землю и песок.';
    case 'ammo': return 'Патроны. Перезарядка — R.';
    case 'armor': return `Снижает урон на ${Math.round(item.armor * 100)}%. Работает, пока лежит в рюкзаке.`;
    case 'throwable': return 'Бросить: G или ЛКМ.';
    case 'quest': return 'Нужен по заданию.';
    case 'block':
      if (key === 'dynamite') return 'Поставьте (ПКМ) — фитиль горит 3 секунды. Ломает железные ворота.';
      if (key === 'bed') return 'ПКМ — поставить. Сон (F) сохраняет точку возрождения.';
      if (key === 'campfire') return 'Поставьте и жарьте на нём мясо (F).';
      return 'Блок: ПКМ — поставить.';
    default: return 'Материал для крафта.';
  }
}

const formatTime = (s) => {
  const m = Math.floor(s / 60);
  return m >= 60 ? `${Math.floor(m / 60)} ч ${m % 60} мин` : `${m} мин ${Math.floor(s % 60)} с`;
};

export class UI {
  constructor(app) {
    this.app = app;
    this.current = null;
    this.cache = {};
    this.damageFlash = 0;
    this.hitTimer = 0;
    this.bannerTimer = 0;
    this.toastTimer = 0;
    this.nameTimer = 0;
    this.dirs = [];
    this.cursor = null;
    this.dialogState = null;
    this.mouse = { x: 0, y: 0 };
    this.buildCompass();
    $('#coins-icon').src = iconURL('coin');
    this.bindDom();
  }

  buildCompass() {
    const strip = $('#compass-strip');
    this.compassLabels = DIRS.map((d, i) => {
      const el = document.createElement('span');
      el.textContent = d;
      if (i % 2 === 0) el.className = 'big';
      strip.appendChild(el);
      return el;
    });
  }

  bindDom() {
    $('#screens').addEventListener('click', (e) => {
      const button = e.target.closest('[data-action],[data-difficulty]');
      if (!button) return;
      this.app.audio.unlock();
      this.app.audio.ui('click');
      if (button.dataset.difficulty) this.app.action('start', button.dataset.difficulty);
      else this.app.action(button.dataset.action);
    });
    $('#dialog-text').addEventListener('click', () => this.revealDialog());
    for (const input of document.querySelectorAll('[data-setting]')) {
      input.addEventListener('input', () => {
        const value = input.type === 'checkbox' ? input.checked : Number(input.value);
        this.app.setSetting(input.dataset.setting, value);
      });
    }
    window.addEventListener('mousemove', (e) => {
      this.mouse.x = e.clientX;
      this.mouse.y = e.clientY;
      this.moveCursor();
    });
    $('#screen-inventory').addEventListener('mousedown', (e) => {
      if (e.target.id === 'screen-inventory' && this.cursor) this.dropCursor();
    });
  }

  fillSettings(settings) {
    for (const input of document.querySelectorAll('[data-setting]')) {
      const value = settings[input.dataset.setting];
      if (input.type === 'checkbox') input.checked = !!value;
      else input.value = value;
    }
  }

  show(name) {
    this.current = name;
    for (const el of document.querySelectorAll('.screen')) el.classList.toggle('on', el.id === `screen-${name}`);
    // Пока открыто окно, надписи посреди экрана и журнал не лезут поверх него.
    $('#hud').classList.toggle('modal', !!name);
    if (name !== 'inventory') this.hideTooltip();
  }

  hideAll() {
    this.show(null);
  }

  showHud(on) {
    $('#hud').classList.toggle('hidden', !on);
  }

  // ——— События игры ———
  bind(game) {
    this.unbind?.forEach((off) => off());
    this.game = game;
    this.cache = {};
    this.damageFlash = 0;
    $('#messages').innerHTML = '';
    this.dirs.forEach((d) => d.el.remove());
    this.dirs = [];
    this.gains = new Map();
    this.unbind = [
      game.on('message', ({ text }) => this.addMessage(esc(text))),
      game.on('bark', ({ entity, text }) => {
        const p = game.player;
        if (Math.hypot(entity.x - p.x, entity.z - p.z) < 34) this.addMessage(`<b>${esc(entity.name)}:</b> ${esc(text)}`, 'bark');
      }),
      game.on('pickup', ({ key, count }) => this.addGain(key, count)),
      game.on('chapter', ({ title }) => this.banner(title)),
      game.on('toast', ({ title, text }) => this.toast(title, text)),
      game.on('wave', ({ name, index, total }) => this.toast(name === 'defend' ? 'Оборона радиовышки' : 'Налёт!', `Волна ${index + 1} из ${total}`)),
      game.on('objective', () => this.flashObjective()),
      game.on('playerHurt', ({ amount, from, type }) => {
        this.damageFlash = Math.min(1, this.damageFlash + 0.25 + amount * 0.06);
        if (from && type !== 'fall') this.addDirection(from);
      }),
      game.on('hitmarker', ({ head, killed }) => {
        const el = $('#hitmarker');
        el.classList.toggle('kill', !!killed || !!head);
        this.hitTimer = killed ? 0.35 : 0.15;
      }),
      game.on('switch', ({ item }) => {
        $('#item-name').textContent = item ? ITEMS[item].name : '';
        $('#item-name').style.opacity = 1;
        this.nameTimer = 1.8;
      }),
      game.on('sleep', () => this.banner(`День ${game.day()}`)),
    ];
  }

  addMessage(html, cls = '') {
    const box = $('#messages');
    const el = document.createElement('div');
    el.innerHTML = html;
    if (cls) el.className = cls;
    box.appendChild(el);
    while (box.children.length > 6) box.firstChild.remove();
    setTimeout(() => el.remove(), 6200);
    return el;
  }

  // Одинаковые находки подряд складываются в одну строку.
  addGain(key, count) {
    const name = key === 'coin' ? 'Монеты' : ITEMS[key]?.name || key;
    const prev = this.gains.get(key);
    if (prev && prev.el.isConnected && performance.now() - prev.time < 3000) {
      prev.count += count;
      prev.time = performance.now();
      prev.el.textContent = `+${prev.count} ${name}`;
      return;
    }
    const el = this.addMessage(`+${count} ${esc(name)}`, 'gain');
    this.gains.set(key, { el, count, time: performance.now() });
  }

  banner(text) {
    const el = $('#banner');
    el.textContent = text;
    el.classList.add('on');
    this.bannerTimer = 3.5;
  }

  toast(title, text = '') {
    const el = $('#toast');
    el.innerHTML = `<b>${esc(title)}</b><span>${esc(text)}</span>`;
    el.classList.add('on');
    this.toastTimer = 3.5;
  }

  flashObjective() {
    const el = $('#objective');
    el.classList.remove('flash');
    void el.offsetWidth;
    el.classList.add('flash');
  }

  addDirection(from) {
    const el = document.createElement('i');
    $('#damage-dirs').appendChild(el);
    this.dirs.push({ el, from, life: 1.2 });
    if (this.dirs.length > 4) this.dirs.shift().el.remove();
  }

  // ——— HUD ———
  set(id, value, apply) {
    if (this.cache[id] === value) return;
    this.cache[id] = value;
    if (apply) apply(value);
    else $(`#${id}`).textContent = value;
  }

  statRow(id, name, value, max, per = 2) {
    const key = `${Math.ceil(value)}/${max}`;
    this.set(`${id}-row`, key, () => {
      const el = $(`#${id}`);
      const icons = Math.ceil(max / per);
      let html = '';
      for (let i = 0; i < icons; i++) {
        const left = Math.ceil(value) - i * per;
        const fill = left >= per ? 'full' : left > 0 ? 'half' : 'empty';
        html += `<img alt="" src="${hudIcon(name, fill)}">`;
      }
      el.innerHTML = html;
    });
  }

  update(dt, game, objective) {
    this.damageFlash = Math.max(0, this.damageFlash - dt * 1.6);
    const p = game.player;
    const low = p.hp <= 6 && !p.dead ? 0.25 + Math.sin(performance.now() / 180) * 0.1 : 0;
    $('#fx-damage').style.opacity = Math.max(this.damageFlash, low).toFixed(2);
    $('#fx-water').style.opacity = this.app.renderer.underwater ? 1 : 0;
    const item = heldItem(p);
    const scoped = item?.scope && p.aim > 0.85 && !p.dead;
    this.set('scope', scoped, (v) => $('#fx-scope').classList.toggle('on', v));

    // Показатели.
    this.statRow('health', 'heart', p.hp, p.maxHp);
    this.statRow('hunger', 'food', p.hunger, 20);
    $('#health').classList.toggle('low', p.hp <= 6);
    const armor = armorValue(p);
    this.set('armor-v', armor, () => {
      const n = Math.round(armor * 10);
      $('#armor').innerHTML = armor ? Array.from({ length: n }, () => `<img alt="" src="${hudIcon('armor')}">`).join('') : '';
    });
    const air = p.air < 10 ? Math.ceil(p.air) : -1;
    this.set('air-v', air, () => {
      $('#air').innerHTML = air < 0 ? '' : Array.from({ length: air }, () => `<img alt="" src="${hudIcon('air')}">`).join('');
    });

    // Панель быстрого доступа.
    const hot = JSON.stringify(p.inventory.slots.slice(0, HOTBAR)) + p.selected;
    this.set('hot', hot, () => {
      $('#hotbar').innerHTML = p.inventory.slots.slice(0, HOTBAR).map((slot, i) => this.slotHTML(slot, i, i === p.selected, `<span class="k">${i + 1}</span>`)).join('');
    });

    // Патроны.
    const slot = p.inventory.slots[p.selected];
    const gun = item?.type === 'gun';
    this.set('ammo-on', gun, (v) => $('#ammo').classList.toggle('hidden', !v));
    if (gun) {
      const reserve = p.inventory.count(item.ammo);
      this.set('ammo-v', `${item.key}:${slot.ammo}:${reserve}`, () => {
        $('#ammo-name').textContent = item.name;
        const el = $('#ammo-count');
        el.innerHTML = `${slot.ammo} <small>/ ${reserve}</small>`;
        el.classList.toggle('empty', slot.ammo === 0);
      });
      $('#reload').style.visibility = p.reloading > 0 ? 'visible' : 'hidden';
      if (p.reloading > 0) $('#reload span').style.width = `${(1 - p.reloading / p.reloadTotal) * 100}%`;
    }

    // Еда/лечение.
    this.set('using', !!p.using, (v) => $('#use-progress').classList.toggle('hidden', !v));
    if (p.using) $('#use-progress span').style.width = `${Math.min(100, (p.using.t / p.using.total) * 100)}%`;

    // Прицел.
    const cross = $('#crosshair');
    const spread = gun ? (p.aim > 0.5 ? 2 : 6 + p.bloom * 10 + Math.hypot(p.vx, p.vz) * 1.2) : 4;
    cross.style.visibility = scoped || p.dead ? 'hidden' : 'visible';
    const [t, btm, l, r] = cross.querySelectorAll('b');
    t.style.top = `${-spread - 7}px`;
    btm.style.top = `${spread}px`;
    l.style.left = `${-spread - 7}px`;
    r.style.left = `${spread}px`;
    cross.classList.toggle('enemy', !!p.targetEntity && p.targetEntity.kind === 'bandit');
    this.hitTimer = Math.max(0, this.hitTimer - dt);
    $('#hitmarker').style.opacity = this.hitTimer > 0 ? 1 : 0;

    // Подсказка действия.
    this.set('prompt', this.app.paused ? '' : game.interactionHint() || '');

    // Направления урона.
    this.dirs = this.dirs.filter((d) => {
      d.life -= dt;
      if (d.life <= 0) {
        d.el.remove();
        return false;
      }
      const bearing = Math.atan2(d.from.x - p.x, -(d.from.z - p.z));
      d.el.style.transform = `rotate(${wrap(bearing + p.yaw)}rad)`;
      d.el.style.opacity = Math.min(1, d.life);
      return true;
    });

    // Компас и цель.
    this.updateCompass(p, objective);
    this.set('objective-chapter', game.story.chapter || '');
    this.set('objective-text', objective?.text || '');
    this.set('coins-value', String(p.coins));
    const hour = game.clockHour();
    this.set('clock', `День ${game.day()} · ${String(Math.floor(hour)).padStart(2, '0')}:${String(Math.floor((hour % 1) * 6) * 10).padStart(2, '0')}`);
    this.set('weather', game.weather?.label || '');
    const spawning = game.spawnStatus();
    const spawnText = `Звери ${spawning.animals}/${spawning.animalMax} · +${spawning.animalNext} с${spawning.night ? ` · волки ${spawning.wolves}/${spawning.wolfTarget}` : ''}`;
    this.set('spawn-rule', spawnText);
    const spawnInfo = $('#spawn-rule');
    spawnInfo.title = `Остров: минимум 32 зверя, максимум ${spawning.animalMax}; рядом с игроком цель ${spawning.nearTarget}. Один зверь каждые 12 с. Ночью вне посёлка до ${spawning.wolfTarget} волков рядом, один каждые 18 с.`;
    $('#fx-lightning').style.opacity = (this.app.renderer.lightning || 0) * 0.72;

    // Босс и таймер обороны.
    const hook = game.entities.find((e) => e.type === 'hook' && !e.dead && e.kind === 'bandit');
    const fight = hook && (hook.ai.state === 'combat' || Math.hypot(hook.x - p.x, hook.z - p.z) < 20);
    this.set('boss-on', !!fight, (v) => $('#boss').classList.toggle('hidden', !v));
    if (fight) $('#boss .bar span').style.width = `${Math.max(0, (hook.hp / hook.maxHp) * 100)}%`;
    const defend = game.story.step === 'defend' && !game.story.flags.defended ? Math.max(0, Math.ceil(game.story.timers.defend || 0)) : -1;
    this.set('countdown-v', defend, (v) => {
      $('#countdown').classList.toggle('hidden', v < 0);
      $('#countdown').textContent = v < 0 ? '' : `Катер через ${Math.floor(v / 60)}:${String(v % 60).padStart(2, '0')}`;
    });

    // Заголовки глав не «сгорают», пока игрок читает диалог.
    const reading = !!this.current;
    if (!reading && this.bannerTimer > 0 && (this.bannerTimer -= dt) <= 0) $('#banner').classList.remove('on');
    if (!reading && this.toastTimer > 0 && (this.toastTimer -= dt) <= 0) $('#toast').classList.remove('on');
    if (this.nameTimer > 0 && (this.nameTimer -= dt) <= 0) $('#item-name').style.opacity = 0;
  }

  updateCompass(p, objective) {
    const heading = -p.yaw;
    const scale = 340 / ((140 * Math.PI) / 180);
    this.compassLabels.forEach((el, i) => {
      const rel = wrap((i * Math.PI) / 4 - heading);
      const x = 170 + rel * scale;
      el.style.left = `${x}px`;
      el.style.display = Math.abs(rel) < 1.35 ? '' : 'none';
    });
    const target = objective?.target;
    const mark = $('#compass-mark');
    if (!target) {
      mark.style.display = 'none';
      this.set('compass-distance', '');
      return;
    }
    const dx = target.x - p.x;
    const dz = target.z - p.z;
    const rel = wrap(Math.atan2(dx, -dz) - heading);
    mark.style.display = '';
    mark.style.left = `${170 + Math.max(-1.2, Math.min(1.2, rel)) * scale}px`;
    this.set('compass-distance', `${Math.round(Math.hypot(dx, dz))} м`);
  }

  slotHTML(slot, index, selected = false, extra = '') {
    let inner = '';
    if (slot) {
      const item = ITEMS[slot.id];
      inner = `<img alt="" src="${iconURL(slot.id)}">`;
      if (item.type === 'gun') inner += `<span class="n">${slot.ammo}</span>`;
      else if (slot.count > 1) inner += `<span class="n">${slot.count}</span>`;
    }
    return `<div class="slot${selected ? ' selected' : ''}" data-slot="${index}">${extra}${inner}</div>`;
  }

  // ——— Инвентарь и крафт ———
  openInventory() {
    this.cursor = null;
    this.show('inventory');
    this.renderInventory();
  }

  renderInventory() {
    const game = this.game;
    const inv = game.player.inventory;
    const main = $('#inv-main');
    const hot = $('#inv-hot');
    main.innerHTML = inv.slots.slice(HOTBAR, SIZE).map((s, i) => this.slotHTML(s, i + HOTBAR)).join('');
    hot.innerHTML = inv.slots.slice(0, HOTBAR).map((s, i) => this.slotHTML(s, i, i === game.player.selected)).join('');
    for (const el of [...main.children, ...hot.children]) {
      const index = Number(el.dataset.slot);
      el.addEventListener('mousedown', (e) => {
        e.preventDefault();
        e.stopPropagation();
        if (e.shiftKey) inv.quickMove(index);
        else this.cursor = inv.click(index, this.cursor, e.button === 2);
        this.app.audio.ui('click');
        this.renderInventory();
      });
      el.addEventListener('mouseenter', () => {
        const s = inv.slots[index];
        if (s && !this.cursor) this.showTooltip(el, s.id);
      });
      el.addEventListener('mouseleave', () => this.hideTooltip());
    }
    this.moveCursor();

    const armor = armorValue(game.player);
    $('#inv-info').textContent = `Монеты: ${game.player.coins}${armor ? ` · Защита: ${Math.round(armor * 100)}%` : ''}`;

    const stations = game.stations();
    $('#craft-stations').innerHTML = ['table', 'furnace']
      .map((s) => `<span class="${stations[s] ? 'on' : ''}">${stations[s] ? '✔' : '✖'} ${STATION_NAMES[s]} рядом</span>`)
      .join('');
    const list = $('#craft-list');
    const scroll = list.scrollTop;
    list.innerHTML = '';
    const recipes = game.recipes();
    const ready = (r) => (!r.station || stations[r.station]) && Object.entries(r.in).every(([k, n]) => inv.has(k, n));
    for (const recipe of recipes) {
      const ok = ready(recipe);
      const el = document.createElement('div');
      el.className = `recipe${ok ? '' : ' no'}`;
      const needs = Object.entries(recipe.in)
        .map(([k, n]) => `<span class="need${inv.has(k, n) ? '' : ' miss'}" title="${esc(ITEMS[k].name)}"><img alt="" src="${iconURL(k)}">${n}</span>`)
        .join('');
      const station = recipe.station && !stations[recipe.station] ? `нужен ${STATION_NAMES[recipe.station]}` : '';
      el.innerHTML = `<img alt="" src="${iconURL(recipe.out)}"><div class="title">${esc(ITEMS[recipe.out].name)}${recipe.count > 1 ? ` ×${recipe.count}` : ''}<small>${station}</small></div><div class="needs">${needs}</div>`;
      el.addEventListener('mousedown', (e) => {
        e.preventDefault();
        const times = e.shiftKey ? 5 : 1;
        let done = 0;
        for (let i = 0; i < times; i++) if (game.craft(recipe.id)) done++;
        if (!done) this.app.audio.ui('error');
        this.renderInventory();
      });
      el.addEventListener('mouseenter', () => this.showTooltip(el, recipe.out));
      el.addEventListener('mouseleave', () => this.hideTooltip());
      list.appendChild(el);
    }
    list.scrollTop = scroll;
  }

  showTooltip(el, key) {
    const tip = $('#tooltip');
    tip.innerHTML = `<b>${esc(ITEMS[key].name)}</b>${esc(itemInfo(key))}`;
    tip.classList.remove('hidden');
    const rect = el.getBoundingClientRect();
    const w = tip.offsetWidth;
    tip.style.left = `${Math.max(4, Math.min(window.innerWidth - w - 4, rect.left + rect.width / 2 - w / 2))}px`;
    const above = rect.top - tip.offsetHeight - 6;
    tip.style.top = `${above > 4 ? above : rect.bottom + 6}px`;
  }

  hideTooltip() {
    $('#tooltip').classList.add('hidden');
  }

  moveCursor() {
    const el = $('#cursor-item');
    if (!this.cursor || this.current !== 'inventory') {
      el.style.display = 'none';
      return;
    }
    const n = this.cursor.count > 1 ? `<span>${this.cursor.count}</span>` : '';
    const html = `<img alt="" src="${iconURL(this.cursor.id)}">${n}`;
    if (el.innerHTML !== html) el.innerHTML = html;
    el.style.display = 'block';
    el.style.left = `${this.mouse.x}px`;
    el.style.top = `${this.mouse.y}px`;
  }

  dropCursor() {
    const stack = this.cursor;
    if (!stack) return;
    const game = this.game;
    if (ITEMS[stack.id].type === 'quest') {
      this.app.audio.ui('error');
      return;
    }
    const p = game.player;
    const eye = game.eyePosition();
    const dir = lookVector(p.yaw, p.pitch);
    game.dropItem(stack.id, stack.count, eye.x, eye.y - 0.3, eye.z, stack, { x: dir.x * 5, y: 2, z: dir.z * 5 }, 1.5);
    this.cursor = null;
    this.renderInventory();
  }

  // Возвращает предмет из «руки» обратно в рюкзак.
  closeInventory() {
    if (this.cursor) {
      const p = this.game.player;
      const left = p.inventory.add(this.cursor.id, this.cursor.count, this.cursor);
      if (left > 0) this.game.dropItem(this.cursor.id, left, p.x, p.y + 1, p.z, this.cursor, null, 2);
      this.cursor = null;
    }
    this.moveCursor();
    this.hideTooltip();
  }

  // ——— Лавка ———
  openTrade() {
    this.show('trade');
    this.renderTrade();
  }

  renderTrade() {
    const game = this.game;
    const p = game.player;
    $('#trade-coins').textContent = `Ваши монеты: ${p.coins}`;
    const buy = $('#trade-buy');
    buy.innerHTML = '';
    for (const offer of game.offers()) {
      const el = document.createElement('div');
      el.className = 'offer';
      const cant = p.coins < offer.price || !p.inventory.hasSpaceFor(offer.key, offer.count);
      el.innerHTML = `<img alt="" src="${iconURL(offer.key)}"><span>${esc(ITEMS[offer.key].name)}${offer.count > 1 ? ` ×${offer.count}` : ''}</span><button ${cant ? 'disabled' : ''}>${offer.price} мон.</button>`;
      el.title = itemInfo(offer.key);
      el.querySelector('button').addEventListener('click', (e) => {
        e.stopPropagation();
        if (game.buy(offer.id)) this.renderTrade();
      });
      buy.appendChild(el);
    }
    const sell = $('#trade-sell');
    sell.innerHTML = '';
    const have = Object.keys(SELL).filter((k) => p.inventory.count(k) > 0);
    if (!have.length) sell.innerHTML = '<p class="hint">Марфа берёт золото, шкуры, мясо, железо. Пока продавать нечего.</p>';
    for (const key of have) {
      const el = document.createElement('div');
      el.className = 'offer';
      el.innerHTML = `<img alt="" src="${iconURL(key)}"><span>${esc(ITEMS[key].name)} (${p.inventory.count(key)})</span><button data-n="1">+${SELL[key]}</button><button data-n="all">всё</button>`;
      for (const button of el.querySelectorAll('button')) {
        button.addEventListener('click', (e) => {
          e.stopPropagation();
          const n = button.dataset.n === 'all' ? p.inventory.count(key) : 1;
          for (let i = 0; i < n; i++) game.sell(key);
          this.renderTrade();
        });
      }
      sell.appendChild(el);
    }
  }

  // ——— Диалоги ———
  openDialog({ speaker, text, choices }) {
    this.show('dialog');
    this.dialogState = { text, choices, shown: 0, done: false };
    $('#dialog-speaker').textContent = speaker;
    $('#dialog-text').textContent = '';
    const box = $('#dialog-choices');
    box.innerHTML = '';
    choices.forEach((choice, i) => {
      const button = document.createElement('button');
      button.textContent = `${choices.length > 1 ? `${i + 1}. ` : ''}${choice.label}`;
      button.addEventListener('click', (e) => {
        e.stopPropagation();
        this.choose(i);
      });
      box.appendChild(button);
    });
  }

  choose(i) {
    const state = this.dialogState;
    if (!state || !state.choices[i]) return;
    this.dialogState = null;
    this.app.audio.ui('click');
    this.app.dialogChoice(state.choices[i]);
  }

  revealDialog() {
    const state = this.dialogState;
    if (!state || state.done) return false;
    state.shown = state.text.length;
    state.done = true;
    $('#dialog-text').textContent = state.text;
    return true;
  }

  updateDialog(dt) {
    const state = this.dialogState;
    if (!state || state.done) return;
    state.shown += dt * 80;
    if (state.shown >= state.text.length) this.revealDialog();
    else $('#dialog-text').textContent = state.text.slice(0, Math.floor(state.shown));
  }

  // ——— Смерть и финал ———
  showDeath({ cause, by }) {
    this.show('death');
    $('#death-cause').textContent = by ? `${cause}: ${by}` : cause;
  }

  showFinale({ title, subtitle, text, stats, ending }) {
    this.show('finale');
    $('#screen-finale [data-action="resume"]').textContent = ending === 'leave' ? 'Вернуться на остров (свободная игра)' : 'Остаться на острове';
    $('#finale-title').textContent = title;
    $('#finale-subtitle').textContent = subtitle;
    $('#finale-text').textContent = text;
    const accuracy = stats.shots ? `${Math.round((stats.hits / stats.shots) * 100)}%` : '—';
    const rows = [
      ['Время в игре', formatTime(stats.playTime)],
      ['Сложность', stats.difficulty],
      ['Побеждено врагов', stats.kills],
      ['Смертей', stats.deaths],
      ['Меткость', accuracy],
      ['Попаданий в голову', stats.headshots],
      ['Добыто блоков', stats.blocksMined],
      ['Построено блоков', stats.blocksPlaced],
    ];
    $('#finale-stats').innerHTML = rows.map(([k, v]) => `<dt>${k}</dt><dd>${esc(v)}</dd>`).join('');
  }

  // ——— Карта ———
  drawMap(game, objective) {
    const canvas = $('#map');
    const g = canvas.getContext('2d');
    const w = game.world;
    const image = g.createImageData(w.w, w.d);
    const heights = new Int16Array(w.w * w.d);
    const colors = new Map();
    const colorOf = (id) => {
      let c = colors.get(id);
      if (!c) colors.set(id, (c = blockColor(id)));
      return c;
    };
    for (let z = 0; z < w.d; z++) {
      for (let x = 0; x < w.w; x++) {
        let y = w.h - 1;
        let id = 0;
        for (; y > 0; y--) {
          id = w.data[w.index(x, y, z)];
          if (id !== B.air) break;
        }
        heights[x + z * w.w] = y;
        const i = (x + z * w.w) * 4;
        let [r, gg, b] = colorOf(id);
        if (id === B.water) {
          let depth = 0;
          while (depth < 12 && w.data[w.index(x, Math.max(0, SEA - depth), z)] === B.water) depth++;
          const k = 1 - depth / 18;
          [r, gg, b] = [30 + 40 * k, 70 + 80 * k, 130 + 90 * k];
        } else {
          const west = x > 0 ? heights[x - 1 + z * w.w] : y;
          const north = z > 0 ? heights[x + (z - 1) * w.w] : y;
          const shade = Math.max(0.62, Math.min(1.35, 1 + (y - west) * 0.09 + (y - north) * 0.09 + (y - SEA) * 0.006));
          r *= shade;
          gg *= shade;
          b *= shade;
        }
        image.data.set([r, gg, b, 255], i);
      }
    }
    const small = document.createElement('canvas');
    small.width = w.w;
    small.height = w.d;
    small.getContext('2d').putImageData(image, 0, 0);
    g.imageSmoothingEnabled = false;
    g.drawImage(small, 0, 0, canvas.width, canvas.height);
    const k = canvas.width / w.w;
    g.font = 'bold 17px "Tiny5", monospace';
    g.textAlign = 'center';
    g.lineWidth = 4;
    g.strokeStyle = 'rgba(0,0,0,0.75)';
    g.fillStyle = '#f4ead7';
    for (const site of Object.values(SITES)) {
      const tx = site.x * k;
      const tz = (site.z - site.r - 3) * k;
      g.strokeText(site.name, tx, tz);
      g.fillText(site.name, tx, tz);
    }
    const target = objective?.target;
    if (target) {
      g.font = 'bold 34px monospace';
      g.fillStyle = '#ffd23c';
      g.strokeText('◆', target.x * k, target.z * k + 12);
      g.fillText('◆', target.x * k, target.z * k + 12);
    }
    const p = game.player;
    g.save();
    g.translate(p.x * k, p.z * k);
    g.rotate(-p.yaw);
    g.beginPath();
    g.moveTo(0, -12);
    g.lineTo(8, 9);
    g.lineTo(0, 4);
    g.lineTo(-8, 9);
    g.closePath();
    g.fillStyle = '#ff4a3a';
    g.stroke();
    g.fill();
    g.restore();
  }
}
