// Ядро игры без графики: мир, персонажи, урон, предметы, время и сохранения.
// Рендер, звук и интерфейс подписываются на события.
import { STORY_SEED, DAY_SECONDS, PLAYER, CHUNK, WORLD_W, WORLD_D, ORIGIN_X, ORIGIN_Z } from '../core/constants.js';
import { Emitter } from '../core/events.js';
import { createRandom } from '../core/random.js';
import { World } from '../world/world.js';
import { generateWorld } from '../world/terrain.js';
import { computeAllLight, relight, markChunks } from '../world/light.js';
import { B, BLOCKS } from '../world/blocks.js';
import { snapToStand, standable } from '../world/pathfind.js';
import { SITES } from '../world/sites.js';
import { boxHits } from './physics.js';
import { GUNS } from './weapons.js';
import { createPlayer, updatePlayer, interactPrompt, armorValue } from './player.js';
import { createMob, DIFFICULTY, nextEntityId } from './mobs.js';
import {
  updateBandit, updateWolf, updateAnimal, updateNpc, applyPhysics, onBanditHurt, alertBandit,
} from './ai.js';
import { updateProjectiles, updateFuses } from './combat.js';
import { Inventory } from './inventory.js';
import { ITEMS } from './items.js';
import { RECIPES, canCraft } from './recipes.js';
import { LOOT, TRADE, SELL } from './loot.js';
import { Story } from './story.js';
import { Weather } from './weather.js';

export const SAVE_VERSION = 2;

// Правила появления существ: фиксированные интервалы и локальные цели, а не
// случайный «весь остров сразу» или полное отсутствие животных рядом с игроком.
export const SPAWN_RULES = Object.freeze({
  wildlifeInterval: 12,
  wildlifeNearRadius: 80,
  wildlifeNearTarget: 10,
  wildlifeGlobalMax: 48,
  wildlifeGlobalMin: 32,
  wolfInterval: 18,
  wolfNearRadius: 60,
  wolfNearTarget: 2,
});

// Сохранения первой версии были для острова 384×384: переносим их на большую карту.
export function upgradeSave(save) {
  if (!save || typeof save !== 'object') return null;
  if (save.v === SAVE_VERSION) return save;
  if (save.v !== 1) return null;
  const OLD = 384;
  const move = (p) => (p ? { ...p, x: p.x + ORIGIN_X, z: p.z + ORIGIN_Z } : p);
  const mods = [];
  const old = Array.isArray(save.mods) ? save.mods : [];
  for (let k = 0; k + 1 < old.length; k += 2) {
    const i = old[k];
    const x = i % OLD;
    const z = Math.floor(i / OLD) % OLD;
    const y = Math.floor(i / (OLD * OLD));
    mods.push(x + ORIGIN_X + WORLD_W * (z + ORIGIN_Z + WORLD_D * y), old[k + 1]);
  }
  return {
    ...save,
    v: SAVE_VERSION,
    mods,
    player: save.player && { ...move(save.player), spawnPoint: move(save.player.spawnPoint) || null },
    items: (save.items || []).map(move),
  };
}

// Штучные вещи: не исчезают с земли и попадают в сохранение, даже если не влезли в сумку.
const NEVER_DESPAWN = new Set(['key', 'crystal', ...Object.keys(GUNS)]);
const DEATH_TEXT = {
  bullet: 'Вас застрелили', bite: 'Вас загрызли волки', fall: 'Вы разбились', drown: 'Вы утонули',
  explosion: 'Вы подорвались', starve: 'Вы умерли от голода',
};

export class Game extends Emitter {
  constructor({ seed = STORY_SEED, difficulty = 'normal', settings = {} } = {}) {
    super();
    this.seed = seed;
    this.difficulty = DIFFICULTY[difficulty] ? difficulty : 'normal';
    this.settings = { autoJump: true, ...settings };
    this.world = new World(seed);
    this.features = generateWorld(this.world);
  }

  // Начать новую игру или продолжить сохранённую.
  start(save = null) {
    const f = this.features;
    this.random = createRandom((this.seed ^ 0x5eed) + Math.floor(save?.stats?.playTime || 0));
    this.player = createPlayer(f.spawn);
    this.entities = [];
    this.items = [];
    this.projectiles = [];
    this.fuses = [];
    this.timers = [];
    this.opened = new Set();
    this.deadTags = new Set();
    this.bought = new Set();
    this.time = (2 / 24) * DAY_SECONDS;
    this.stats = { playTime: 0, kills: 0, deaths: 0, shots: 0, hits: 0, headshots: 0, blocksMined: 0, blocksPlaced: 0 };
    this.pathBudget = 0;
    this.ambientTimer = SPAWN_RULES.wildlifeInterval;
    this.wolfTimer = SPAWN_RULES.wolfInterval;
    this.weather = new Weather((this.seed ^ 0x57ea7) + Math.floor(save?.stats?.playTime || 0));
    this.story = new Story(this);
    if (save) this.restore(save);
    if (save) this.unstick(this.player);
    computeAllLight(this.world);
    this.spawnWorld();
    this.story.start();
    return this;
  }

  // Если после загрузки игрок оказался внутри блока — поднимаем на свободное место.
  unstick(p) {
    while (p.y < this.world.h && boxHits(this.world, p.x, p.y, p.z, p.width, p.height)) p.y = Math.floor(p.y) + 1;
    p.fallFrom = p.y;
  }

  // ——— Служебное ———
  nextId() {
    return nextEntityId();
  }

  difficultyInfo() {
    return DIFFICULTY[this.difficulty];
  }

  eyePosition() {
    const p = this.player;
    return { x: p.x, y: p.y + (p.sneaking ? PLAYER.sneakEye : PLAYER.eye), z: p.z };
  }

  clockHour() {
    return (6 + (this.time / DAY_SECONDS) * 24) % 24;
  }

  day() {
    return Math.floor(this.time / DAY_SECONDS) + 1;
  }

  isNight() {
    const h = this.clockHour();
    return h >= 20 || h < 5;
  }

  // Переводит часы вперёд до указанного часа.
  setClock(hour) {
    const dayStart = Math.floor(this.time / DAY_SECONDS) * DAY_SECONDS;
    let t = dayStart + (((hour - 6 + 24) % 24) / 24) * DAY_SECONDS;
    while (t <= this.time) t += DAY_SECONDS;
    this.time = t;
    this.emit('timeskip', { hour });
  }

  schedule(delay, fn) {
    this.timers.push({ t: delay, fn });
  }

  message(text) {
    this.emit('message', { text });
  }

  bark(entity, text) {
    this.emit('bark', { entity, text });
  }

  dialog(data) {
    this.emit('dialog', data);
  }

  // Подсказка под прицелом: что сделает клавиша F.
  interactionHint() {
    return this.player.dead ? null : interactPrompt(this);
  }

  // ——— Персонажи ———
  spawnNpc(type, pos) {
    const e = createMob(type, pos.x, pos.y, pos.z, { yaw: pos.yaw ?? 0 });
    e.ai.baseYaw = e.yaw;
    this.entities.push(e);
    return e;
  }

  spawnBandit(type, x, y, z, extra = {}) {
    const e = createMob(type, x, y, z, extra);
    e.ai.state = 'idle';
    e.ai.home = { x, y, z };
    e.ai.baseYaw = e.yaw;
    this.entities.push(e);
    return e;
  }

  spawnGuard(g) {
    if (this.deadTags.has(g.tag)) return null;
    if (g.type === 'hook' && this.story.flags.hookDefeated) return null;
    if (g.camp === 'fort' && this.story.flags.hookDefeated) return null;
    const patrol = g.patrol?.map(([px, pz]) => {
      const spot = snapToStand(this.world, px, g.y, pz);
      return { x: px + 0.5, y: spot ? spot.y : g.y, z: pz + 0.5 };
    });
    return this.spawnBandit(g.type, g.x, g.y, g.z, { tag: g.tag, camp: g.camp, patrol, post: !!g.post, yaw: g.yaw || 0 });
  }

  spawnWorld() {
    const f = this.features;
    for (const g of f.guards) this.spawnGuard(g);
    for (const w of f.wolves) {
      if (this.deadTags.has(w.tag)) continue;
      const e = createMob('wolf', w.x, w.y, w.z, { tag: w.tag });
      e.ai.home = { x: w.x, y: w.y, z: w.z };
      this.entities.push(e);
    }
    const rnd = createRandom(this.seed + 7);
    const kinds = ['pig', 'pig', 'cow', 'chicken', 'chicken'];
    // Небольшая группа рядом с местом крушения makes первых минут не пустыми;
    // остальные звери равномерно распределены по острову.
    for (let n = 0; n < 32; n++) this.spawnWildlife(kinds[n % kinds.length], rnd);
    for (let n = 0; n < 6; n++) this.spawnWildlife(kinds[n % kinds.length], rnd, { nearPlayer: 58, awayFromPlayer: 14 });
    for (let n = 0; n < 4; n++) this.spawnWildlife('wolf', rnd, { minVillage: 90 });
  }

  spawnWildlife(type, rnd = this.random, { minVillage = 0, awayFromPlayer = 0, nearPlayer = 0 } = {}) {
    const { heights } = this.features;
    const w = this.world;
    for (let tries = 0; tries < 100; tries++) {
      let x;
      let z;
      if (nearPlayer) {
        const angle = rnd.next() * Math.PI * 2;
        const distance = awayFromPlayer + rnd.next() * Math.max(1, nearPlayer - awayFromPlayer);
        x = Math.floor(this.player.x + Math.cos(angle) * distance);
        z = Math.floor(this.player.z + Math.sin(angle) * distance);
        if (!w.inside(x, 0, z)) continue;
      } else {
        x = 30 + Math.floor(rnd.next() * (w.w - 60));
        z = 30 + Math.floor(rnd.next() * (w.d - 60));
      }
      if (Object.values(SITES).some((s) => Math.hypot(x - s.x, z - s.z) < s.r + 12)) continue;
      if (minVillage && Math.hypot(x - SITES.village.x, z - SITES.village.z) < minVillage) continue;
      if (awayFromPlayer && Math.hypot(x - this.player.x, z - this.player.z) < awayFromPlayer) continue;
      const y = heights[x + z * w.w] + 1;
      const below = w.get(x, y - 1, z);
      if (below !== B.grass && below !== B.snowy_grass) continue;
      if (!standable(w, x, y, z)) continue;
      const e = createMob(type, x + 0.5, y, z + 0.5, { yaw: rnd.next() * Math.PI * 2 });
      e.ai.home = { x: e.x, y: e.y, z: e.z };
      this.entities.push(e);
      return e;
    }
    return null;
  }

  alertMob(e, delay = 0.6) {
    alertBandit(this, e, delay);
  }

  alarm(camp, text) {
    let barked = false;
    for (const e of this.entities) {
      if (e.camp !== camp || e.dead || e.kind !== 'bandit') continue;
      alertBandit(this, e, 1.5);
      if (!barked && text) {
        this.bark(e, text);
        barked = true;
      }
    }
  }

  spawnReinforcements(phase) {
    const points = this.features.reinforcements;
    const types = phase === 1 ? ['thug', 'thug', 'gunner'] : ['brute', 'gunner', 'thug'];
    types.forEach((type, i) => {
      const [px, pz] = points[i % points.length];
      const spot = snapToStand(this.world, px, SITES.fort.y + 1, pz);
      const e = this.spawnBandit(type, px + 0.5, spot ? spot.y : SITES.fort.y + 1, pz + 0.5, { camp: 'fort' });
      alertBandit(this, e, 1);
    });
  }

  // Шум от выстрелов и взрывов привлекает бандитов.
  noise(x, y, z, radius) {
    for (const e of this.entities) {
      if (e.dead || e.kind !== 'bandit' || e.ai.state === 'combat' || e.ai.state === 'march') continue;
      const d = Math.hypot(e.x - x, e.z - z);
      if (d > radius) continue;
      e.ai.state = 'investigate';
      e.ai.noise = { x: x + this.random.range(-2, 2), y, z: z + this.random.range(-2, 2) };
      e.ai.wait = 7 + this.random.next() * 4;
      e.ai.path = null;
    }
  }

  // ——— Урон ———
  damageEntity(e, amount, opts = {}) {
    if (!e || e.dead || e.kind === 'npc' || !(amount > 0)) return null;
    if (e.def.boss && !e.ai.gaveUp && e.hp - amount <= 0) {
      this.surrender(e);
      return { killed: true };
    }
    e.hp -= amount;
    e.hurtTime = 0.25;
    if (!opts.silent) this.emit('hurt', { entity: e, amount });
    if (e.hp <= 0) {
      this.killEntity(e, opts);
      return { killed: true };
    }
    if (e.kind === 'bandit') onBanditHurt(this, e);
    else if (e.kind === 'animal') e.ai.flee = 4;
    else if (e.kind === 'wolf') e.ai.angry = true;
    return { killed: false };
  }

  surrender(e) {
    e.hp = 1;
    e.ai.gaveUp = true;
    e.ai.burst = 0;
    e.kind = 'npc';
    e.surrendered = true;
    e.aimTime = 0;
    e.vx = 0;
    e.vz = 0;
    e.ai.baseYaw = e.yaw;
    this.bark(e, 'Всё! Всё, сдаюсь!');
    this.projectiles = this.projectiles.filter((g) => g.owner !== 'enemy');
    for (const other of this.entities) {
      if (other.camp === 'fort' && other !== e && !other.dead && other.kind === 'bandit') {
        if (other.tag) this.deadTags.add(other.tag);
        this.schedule(0.6 + this.random.next() * 1.5, () => { other.remove = true; });
        other.ai.state = 'march';
        other.ai.target = { x: this.features.fortGate.x, y: this.features.fortGate.y, z: this.features.fortGate.z + 30 };
        this.bark(other, 'Крюк сдался! Ноги!');
      }
    }
    this.story.handle('surrender', { entity: e });
  }

  killEntity(e, opts = {}) {
    e.dead = true;
    e.deadTime = 0;
    e.hp = 0;
    e.aimTime = 0;
    if (opts.source === 'player') this.stats.kills++;
    const def = e.def;
    const drop = (key, n) => {
      if (n > 0) this.dropItem(key, n, e.x, e.y + 0.6, e.z);
    };
    for (const [key, min, max] of def.drops || []) drop(key, this.random.int(min, max));
    if (def.coins) drop('coin', this.random.int(def.coins[0], def.coins[1]));
    if (e.type === 'scar' && !this.player.inventory.has('rifle')) drop('rifle', 1);
    if (e.type === 'sniper' && !this.player.inventory.has('sniper') && !this.items.some((i) => i.key === 'sniper')) drop('sniper', 1);
    if (e.tag) this.deadTags.add(e.tag);
    this.emit('kill', { entity: e, source: opts.source });
    if (e.kind === 'bandit') this.noise(e.x, e.y, e.z, 10);
    this.story.handle('kill', { entity: e });
  }

  damagePlayer(amount, { type = 'bullet', from = null } = {}) {
    const p = this.player;
    if (p.dead || p.invuln > 0 || !(amount > 0)) return;
    if (type === 'bullet' || type === 'bite' || type === 'explosion') amount *= 1 - armorValue(p);
    p.hp -= amount;
    p.sinceHurt = 0;
    p.using = null;
    this.emit('playerHurt', { amount, type, from: from ? { x: from.x, z: from.z } : null });
    if (p.hp <= 0.05) {
      p.hp = 0;
      p.dead = true;
      p.mining = null;
      this.stats.deaths++;
      this.emit('death', { cause: DEATH_TEXT[type] || 'Вы погибли', by: from?.name || null });
    }
  }

  respawn() {
    const p = this.player;
    const village = { x: SITES.village.x - 3.5, y: SITES.village.y + 1, z: SITES.village.z + 3.5 };
    const spot = p.spawnPoint || (this.story.flags.metMatvey ? village : this.features.spawn);
    Object.assign(p, {
      x: spot.x, y: spot.y, z: spot.z, vx: 0, vy: 0, vz: 0, fallFrom: spot.y,
      dead: false, hp: p.maxHp, hunger: Math.max(p.hunger, 14), air: 10, invuln: 4,
      reloading: 0, using: null, mining: null, aim: 0,
    });
    p.coins = Math.floor(p.coins * 0.8);
    this.projectiles = [];
    for (const e of this.entities) {
      if (e.kind !== 'bandit' || e.dead) continue;
      e.ai.lastSeen = null;
      e.ai.seen = 0;
      if (e.ai.state === 'combat') e.ai.state = e.wave ? 'march' : 'return';
      if (e.wave) e.ai.target = { ...(e.ai.home || this.features.villageCenter) };
      if (e.def.boss) e.hp = e.maxHp;
    }
    this.emit('respawn', {});
  }

  // ——— Блоки ———
  setBlock(x, y, z, id) {
    if (!this.world.set(x, y, z, id)) return false;
    const dirty = relight(this.world, x, z, x, z, CHUNK);
    markChunks(dirty, x, z, CHUNK);
    this.emit('chunks', { keys: [...dirty] });
    return true;
  }

  breakBlock(x, y, z, { drop = true } = {}) {
    const id = this.world.get(x, y, z);
    const info = BLOCKS[id];
    if (id === B.air || id === B.water || info.hardness >= 1000) return false;
    // У берега пустоту сразу заполняет вода.
    const flooded = y <= 20 && [[1, 0, 0], [-1, 0, 0], [0, 0, 1], [0, 0, -1], [0, 1, 0]]
      .some(([dx, dy, dz]) => this.world.get(x + dx, y + dy, z + dz) === B.water);
    this.setBlock(x, y, z, flooded ? B.water : B.air);
    const above = BLOCKS[this.world.get(x, y + 1, z)];
    if (above.shape === 'cross' || above.shape === 'torch') this.breakBlock(x, y + 1, z, { drop: true });
    this.emit('break', { x, y, z, id });
    if (drop) {
      const cx = x + 0.5;
      const cy = y + 0.3;
      const cz = z + 0.5;
      if (id === B.leaves) {
        if (this.random.chance(0.08)) this.dropItem('apple', 1, cx, cy, cz);
        if (this.random.chance(0.08)) this.dropItem('stick', 1, cx, cy, cz);
      } else if (id === B.berry_bush) {
        this.dropItem('berries', this.random.int(1, 3), cx, cy, cz);
      } else if (info.drop && ITEMS[info.drop]) {
        this.dropItem(info.drop, 1, cx, cy, cz);
      }
    }
    this.story.handle('break', { x, y, z, id });
    return true;
  }

  lightFuse(x, y, z, t) {
    if (this.fuses.some((f) => f.x === x && f.y === y && f.z === z)) return;
    this.fuses.push({ x, y, z, t });
    this.emit('fuse', { x, y, z, t });
  }

  // ——— Предметы ———
  dropItem(key, count, x, y, z, data = null, velocity = null, delay = 0.45) {
    if (this.items.length > 200) this.items.shift();
    const v = velocity || { x: this.random.range(-1.5, 1.5), y: this.random.range(2, 4), z: this.random.range(-1.5, 1.5) };
    const item = { id: this.nextId(), key, count, x, y, z, vx: v.x, vy: v.y, vz: v.z, age: 0, delay, data: data ? { ammo: data.ammo } : null };
    this.items.push(item);
    return item;
  }

  giveItem(key, count = 1, data = null) {
    const p = this.player;
    if (key === 'coin') {
      p.coins += count;
      this.emit('pickup', { key, count });
      return;
    }
    const left = p.inventory.add(key, count, data);
    if (left > 0) this.dropItem(key, left, p.x, p.y + 1, p.z, data, null, 2);
    if (count > left) this.emit('pickup', { key, count: count - left });
  }

  updateItems(dt) {
    const p = this.player;
    for (const item of this.items) {
      item.age += dt;
      item.delay -= dt;
      const dx = p.x - item.x;
      const dy = p.y + 0.7 - item.y;
      const dz = p.z - item.z;
      const dist = Math.hypot(dx, dy, dz);
      const canTake = !p.dead && item.delay <= 0 && (item.key === 'coin' || p.inventory.hasSpaceFor(item.key, 1));
      if (canTake && dist < 2.6) {
        const pull = 14 * dt / Math.max(0.3, dist);
        item.x += dx * pull;
        item.y += dy * pull;
        item.z += dz * pull;
        if (dist < 1.1) {
          if (item.key === 'coin') {
            this.giveItem('coin', item.count);
            item.count = 0;
          } else {
            const left = p.inventory.add(item.key, item.count, item.data);
            if (left < item.count) this.emit('pickup', { key: item.key, count: item.count - left });
            item.count = left;
          }
        }
        continue;
      }
      item.vy -= 18 * dt;
      const nx = item.x + item.vx * dt;
      const nz = item.z + item.vz * dt;
      if (!this.world.isSolid(Math.floor(nx), Math.floor(item.y + 0.1), Math.floor(nz))) {
        item.x = nx;
        item.z = nz;
      } else {
        item.vx *= -0.3;
        item.vz *= -0.3;
      }
      const ny = item.y + item.vy * dt;
      if (this.world.isSolid(Math.floor(item.x), Math.floor(ny), Math.floor(item.z))) {
        item.vy = 0;
        item.vx *= 0.8;
        item.vz *= 0.8;
      } else {
        item.y = ny;
      }
      if (this.world.isWater(Math.floor(item.x), Math.floor(item.y + 0.1), Math.floor(item.z))) {
        item.vy = Math.min(item.vy + 30 * dt, 1.2);
      }
      if (this.world.isSolid(Math.floor(item.x), Math.floor(item.y + 0.05), Math.floor(item.z))) item.y = Math.floor(item.y + 0.05) + 1;
    }
    this.items = this.items.filter((i) => i.count > 0 && i.y > -10 && (i.age < 300 || NEVER_DESPAWN.has(i.key) || i.noDespawn));
  }

  // ——— Взаимодействие ———
  talk(npc) {
    this.story.talk(npc);
  }

  openChest(key) {
    if (!key) return;
    if (this.opened.has(key)) {
      this.message('Ящик пуст.');
      return;
    }
    this.opened.add(key);
    const loot = LOOT[key] || [];
    for (const [item, count] of loot) this.giveItem(item, count);
    this.emit('chest', { key, loot });
    this.story.handle('chest', { key });
  }

  // Ящик уничтожен взрывом: выбрасываем добычу в мир (без исчезновения),
  // отмечаем как вскрытый и прокручиваем сюжетную метку, как при открытии.
  explodeChest(bx, by, bz) {
    const chests = this.features.chests || {};
    let key = null;
    for (const k in chests) {
      const c = chests[k];
      if (c.x === bx && c.y === by && c.z === bz) { key = k; break; }
    }
    if (!key || this.opened.has(key)) return;
    this.opened.add(key);
    const loot = LOOT[key] || [];
    for (const [item, count] of loot) {
      const it = this.dropItem(item, count, bx + 0.5, by + 0.4, bz + 0.5, null, { x: 0, y: 2, z: 0 });
      if (it) it.noDespawn = true;
    }
    this.emit('chest', { key, loot });
    this.story.handle('chest', { key });
  }

  useCage() {
    const p = this.player;
    if (this.story.flags.annaFreed) return;
    if (!p.inventory.has('key')) {
      this.message('Заперто. Ключ, наверное, у главаря на мельнице.');
      return;
    }
    p.inventory.remove('key', 1);
    for (const [x, y, z] of this.features.cage) {
      if (this.world.get(x, y, z) === B.bars) this.world.set(x, y, z, B.air);
    }
    const [cx, , cz] = this.features.cage[0];
    const dirty = relight(this.world, cx, cz, cx + 4, cz + 4, CHUNK);
    for (const [x, , z] of this.features.cage) markChunks(dirty, x, z, CHUNK);
    this.emit('chunks', { keys: [...dirty] });
    this.emit('unlock', {});
    this.story.handle('cage', {});
  }

  useRadio() {
    this.story.useRadio();
  }

  sleep(bed) {
    const p = this.player;
    const spot = [[0, 1], [1, 0], [-1, 0], [0, -1]]
      .map(([dx, dz]) => ({ x: bed.x + dx, z: bed.z + dz }))
      .find((c) => standable(this.world, c.x, bed.y, c.z));
    p.spawnPoint = spot ? { x: spot.x + 0.5, y: bed.y, z: spot.z + 0.5 } : { x: bed.x + 0.5, y: bed.y + 0.6, z: bed.z + 0.5 };
    if (!this.isNight()) {
      this.message('Точка возрождения сохранена. Спать можно ночью.');
      return;
    }
    const danger = this.story.wave || this.entities.some((e) => !e.dead && e.kind === 'bandit' && e.ai.state === 'combat');
    if (danger) {
      this.message('Нельзя спать: рядом враги!');
      return;
    }
    this.setClock(7);
    p.hp = Math.min(p.maxHp, p.hp + 6);
    p.hunger = Math.max(0, p.hunger - 2);
    this.emit('sleep', {});
    this.message('Доброе утро!');
  }

  consume(key) {
    const p = this.player;
    const item = ITEMS[key];
    if (!item) return;
    if (item.type === 'food') {
      p.hunger = Math.min(20, p.hunger + item.food);
      if (item.heal) p.hp = Math.min(p.maxHp, p.hp + item.heal);
      if (item.sick && this.random.chance(item.sick)) {
        p.hunger = Math.max(0, p.hunger - 4);
        this.message('Фу… Сырое мясо лучше жарить на костре.');
      }
    } else if (item.type === 'medical') {
      p.hp = Math.min(p.maxHp, p.hp + item.heal);
    }
    this.emit('consumed', { key });
  }

  // ——— Крафт и торговля ———
  stations() {
    const p = this.player;
    const found = { table: false, furnace: false };
    const cx = Math.floor(p.x);
    const cy = Math.floor(p.y);
    const cz = Math.floor(p.z);
    for (let y = cy - 2; y <= cy + 2; y++) {
      for (let z = cz - 4; z <= cz + 4; z++) {
        for (let x = cx - 4; x <= cx + 4; x++) {
          const id = this.world.get(x, y, z);
          if (id === B.crafting_table) found.table = true;
          else if (id === B.furnace || id === B.campfire) found.furnace = true;
        }
      }
    }
    return found;
  }

  recipes() {
    return RECIPES.filter((r) => !r.need || this.story.flags[r.need]);
  }

  craft(id) {
    const recipe = this.recipes().find((r) => r.id === id);
    if (!recipe) return false;
    const stations = this.stations();
    if (recipe.station && !stations[recipe.station]) return false;
    const inv = this.player.inventory;
    if (!canCraft(inv, recipe)) return false;
    for (const [key, n] of Object.entries(recipe.in)) inv.remove(key, n);
    this.giveItem(recipe.out, recipe.count);
    this.emit('crafted', { id, out: recipe.out });
    this.story.handle('craft', { id });
    return true;
  }

  offers() {
    return TRADE.filter((o) => (!o.need || this.story.flags[o.need]) && !(o.once && this.bought.has(o.id)));
  }

  buy(id) {
    const offer = this.offers().find((o) => o.id === id);
    const p = this.player;
    if (!offer || p.coins < offer.price) return false;
    if (!p.inventory.hasSpaceFor(offer.key, offer.count)) {
      this.message('Нет места в сумке.');
      return false;
    }
    p.coins -= offer.price;
    if (offer.once) this.bought.add(offer.id);
    this.giveItem(offer.key, offer.count);
    this.emit('traded', {});
    return true;
  }

  sell(key) {
    const price = SELL[key];
    const p = this.player;
    if (!price || !p.inventory.remove(key, 1)) return false;
    p.coins += price;
    this.emit('traded', {});
    return true;
  }

  // ——— Обновление ———
  update(dt, input) {
    const p = this.player;
    this.time += dt;
    this.stats.playTime += dt;
    this.pathBudget = 2;
    if (p.invuln > 0) p.invuln -= dt;
    if (input) updatePlayer(this, input, dt);
    for (const e of this.entities) this.updateEntity(e, dt);
    this.separate();
    updateProjectiles(this, dt);
    updateFuses(this, dt);
    this.updateItems(dt);
    if (this.timers.length) {
      for (const t of this.timers) t.t -= dt;
      const due = this.timers.filter((t) => t.t <= 0);
      this.timers = this.timers.filter((t) => t.t > 0);
      for (const t of due) t.fn();
    }
    this.story.update(dt);
    this.weather.update(dt, this);
    this.ambient(dt);
    this.entities = this.entities.filter((e) => !e.remove && !(e.dead && e.deadTime > 5));
  }

  updateEntity(e, dt) {
    if (e.dead) {
      e.deadTime += dt;
      e.vx *= 0.92;
      e.vz *= 0.92;
      if (e.deadTime < 1.5) applyPhysics(this, e, dt);
      return;
    }
    const dist = Math.hypot(e.x - this.player.x, e.z - this.player.z);
    const active = e.wave || (e.kind === 'bandit' && e.ai.state === 'combat');
    if (dist > 72 && !active) return;
    if (e.kind === 'bandit') updateBandit(this, e, dt);
    else if (e.kind === 'wolf') updateWolf(this, e, dt);
    else if (e.kind === 'animal') updateAnimal(this, e, dt);
    else updateNpc(this, e, dt);
    applyPhysics(this, e, dt);
    if (e.y < -5) e.remove = true;
  }

  // Персонажи не стоят друг в друге и не проходят сквозь игрока.
  separate() {
    const p = this.player;
    const list = this.entities.filter((e) => !e.dead && Math.abs(e.x - p.x) < 40 && Math.abs(e.z - p.z) < 40);
    for (let i = 0; i < list.length; i++) {
      const a = list[i];
      for (let j = i + 1; j <= list.length; j++) {
        const b = j < list.length ? list[j] : p;
        const min = (a.width + b.width) / 2;
        const dx = b.x - a.x;
        const dz = b.z - a.z;
        if (Math.abs(a.y - b.y) > 1.5 || Math.abs(dx) > min || Math.abs(dz) > min) continue;
        const d = Math.hypot(dx, dz);
        if (d >= min) continue;
        const push = (min - d) / 2;
        const nx = d > 0.001 ? dx / d : 1;
        const nz = d > 0.001 ? dz / d : 0;
        this.nudge(a, -nx * push, -nz * push);
        if (b !== p) this.nudge(b, nx * push, nz * push);
      }
    }
  }

  nudge(e, dx, dz) {
    if (e.kind === 'npc') return;
    const x = e.x + dx;
    const z = e.z + dz;
    if (!this.world.isSolid(Math.floor(x), Math.floor(e.y + 0.6), Math.floor(z))) {
      e.x = x;
      e.z = z;
    }
  }

  ambient(dt) {
    // Два независимых расписания: звери появляются днём и ночью, а ночные
    // волки имеют свой таймер. Никакого случайного 50% спавна каждый раз.
    this.ambientTimer -= dt;
    this.wolfTimer -= dt;
    if (this.ambientTimer <= 0) {
      this.ambientTimer += SPAWN_RULES.wildlifeInterval;
      this.spawnScheduledWildlife();
    }
    if (this.wolfTimer <= 0) {
      this.wolfTimer += SPAWN_RULES.wolfInterval;
      this.spawnScheduledWolves();
    }
    if (!this.isNight()) {
      for (const e of this.entities) if (e.night) e.remove = true;
    }
  }

  spawnStatus() {
    const p = this.player;
    let animals = 0;
    let near = 0;
    let wolves = 0;
    for (const e of this.entities) {
      if (e.dead) continue;
      const distance = Math.hypot(e.x - p.x, e.z - p.z);
      if (e.kind === 'animal') {
        animals++;
        if (distance < SPAWN_RULES.wildlifeNearRadius) near++;
      }
      if (e.kind === 'wolf' && distance < SPAWN_RULES.wolfNearRadius) wolves++;
    }
    return {
      animals, near, wolves,
      animalMax: SPAWN_RULES.wildlifeGlobalMax,
      nearTarget: SPAWN_RULES.wildlifeNearTarget,
      wolfTarget: SPAWN_RULES.wolfNearTarget,
      animalNext: Math.max(0, Math.ceil(this.ambientTimer)),
      wolfNext: Math.max(0, Math.ceil(this.wolfTimer)),
      night: this.isNight(),
    };
  }

  spawnScheduledWildlife() {
    const status = this.spawnStatus();
    const rules = SPAWN_RULES;
    // Сначала восстанавливаем минимальную популяцию острова, затем локальную
    // группу рядом с игроком. Один появившийся зверь на каждый интервал.
    if (status.animals >= rules.wildlifeGlobalMax) return;
    const globalLow = status.animals < rules.wildlifeGlobalMin;
    const localLow = status.near < rules.wildlifeNearTarget;
    if (!globalLow && !localLow) return;
    const type = this.random.pick(['pig', 'cow', 'chicken']);
    if (globalLow) this.spawnWildlife(type, this.random, { awayFromPlayer: 45 });
    else this.spawnWildlife(type, this.random, { awayFromPlayer: 45, nearPlayer: rules.wildlifeNearRadius });
  }

  spawnScheduledWolves() {
    const p = this.player;
    const status = this.spawnStatus();
    const nearVillage = Math.hypot(p.x - SITES.village.x, p.z - SITES.village.z) < 60;
    if (!this.isNight() || status.wolves >= SPAWN_RULES.wolfNearTarget || nearVillage || this.story.wave) return;
    // Точно один волк каждые 18 секунд, только ночью и вне поселения.
    for (let i = 0; i < 20; i++) {
      const a = this.random.next() * Math.PI * 2;
      const distance = 24 + this.random.next() * 12;
      const x = Math.floor(p.x + Math.cos(a) * distance);
      const z = Math.floor(p.z + Math.sin(a) * distance);
      if (!this.world.inside(x, 0, z)) continue;
      const y = this.features.heights[x + z * this.world.w] + 1;
      const below = this.world.get(x, y - 1, z);
      if ((below !== B.grass && below !== B.snowy_grass) || !standable(this.world, x, y, z) || this.world.glow[this.world.index(x, y, z)] >= 4) continue;
      const wolf = createMob('wolf', x + 0.5, y, z + 0.5, { night: true });
      wolf.ai.home = { x: wolf.x, y, z: wolf.z };
      this.entities.push(wolf);
      return;
    }
  }

  // ——— Сохранение ———
  serialize() {
    const p = this.player;
    const mods = [];
    for (const [i, id] of this.world.mods) mods.push(i, id);
    return {
      v: SAVE_VERSION,
      seed: this.seed,
      difficulty: this.difficulty,
      time: this.time,
      stats: { ...this.stats },
      mods,
      player: {
        x: p.x, y: p.y, z: p.z, yaw: p.yaw, pitch: p.pitch, hp: p.dead ? p.maxHp : p.hp, hunger: p.hunger,
        coins: p.coins, selected: p.selected, spawnPoint: p.spawnPoint,
      },
      inventory: p.inventory.serialize(),
      opened: [...this.opened],
      deadTags: [...this.deadTags],
      bought: [...this.bought],
      items: this.items.filter((i) => NEVER_DESPAWN.has(i.key))
        .map((i) => ({ key: i.key, count: i.count, x: i.x, y: i.y, z: i.z })),
      story: this.story.serialize(),
      weather: this.weather.serialize(),
      savedAt: Date.now(),
    };
  }

  restore(data) {
    const save = upgradeSave(data);
    if (!save) return;
    if (DIFFICULTY[save.difficulty]) this.difficulty = save.difficulty;
    const world = this.world;
    const mods = Array.isArray(save.mods) ? save.mods : [];
    for (let k = 0; k + 1 < mods.length; k += 2) {
      const i = mods[k];
      const id = mods[k + 1];
      if (i >= 0 && i < world.data.length && BLOCKS[id]) {
        world.data[i] = id;
        world.mods.set(i, id);
      }
    }
    if (Number.isFinite(save.time)) this.time = save.time;
    Object.assign(this.stats, save.stats || {});
    const p = this.player;
    const sp = save.player || {};
    for (const key of ['x', 'y', 'z', 'yaw', 'pitch', 'hp', 'hunger', 'coins', 'selected']) {
      if (Number.isFinite(sp[key])) p[key] = sp[key];
    }
    p.fallFrom = p.y;
    p.spawnPoint = sp.spawnPoint || null;
    p.inventory = new Inventory(save.inventory);
    this.opened = new Set(save.opened || []);
    this.deadTags = new Set(save.deadTags || []);
    this.bought = new Set(save.bought || []);
    for (const i of save.items || []) this.dropItem(i.key, i.count, i.x, i.y + 0.2, i.z, null, { x: 0, y: 0, z: 0 });
    this.story.load(save.story);
    this.weather.restore(save.weather);
  }

  setWeather(kind) {
    const changed = this.weather.set(kind, true);
    this.emit('weather', { kind: this.weather.kind, label: this.weather.label });
    return changed;
  }
}
