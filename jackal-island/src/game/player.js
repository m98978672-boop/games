// Игрок: движение, выживание (здоровье, голод, воздух), оружие, добыча, стройка.
import { PLAYER, WORLD_H } from '../core/constants.js';
import { B, BLOCKS, isLadder } from '../world/blocks.js';
import { targetable } from '../world/world.js';
import { ITEMS } from './items.js';
import { Inventory } from './inventory.js';
import { moveBody, boxHits, overlapsBlock } from './physics.js';
import { lookVector, playerShoot, rayEntity, throwGrenade } from './combat.js';
import { reloadPlan } from './gunanim.js';

export function createPlayer(spawn) {
  return {
    x: spawn.x, y: spawn.y, z: spawn.z,
    vx: 0, vy: 0, vz: 0,
    yaw: spawn.yaw || 0,
    pitch: 0,
    width: PLAYER.width,
    height: PLAYER.height,
    onGround: false,
    hp: 20,
    maxHp: 20,
    hunger: 20,
    air: 10,
    coins: 0,
    selected: 0,
    inventory: new Inventory(),
    spawnPoint: null,
    dead: false,
    deathCause: null,
    sneaking: false,
    sprinting: false,
    sinceHurt: 99,
    exhaust: 0,
    regenTimer: 0,
    starveTimer: 0,
    drownTimer: 0,
    stepDist: 0,
    fallFrom: spawn.y,
    cooldown: 0,
    reloading: 0,
    reloadTotal: 0,
    reload: null,
    spin: 0,
    aim: 0,
    bloom: 0,
    swing: 0,
    recoilKick: 0,
    using: null,
    mining: null,
    target: null,
    targetEntity: null,
  };
}

export const heldItem = (p) => {
  const slot = p.inventory.slots[p.selected];
  return slot ? ITEMS[slot.id] : null;
};

export const armorValue = (p) => (p.inventory.has('steel_armor') ? 0.5 : p.inventory.has('vest') ? 0.35 : 0);

export function selectSlot(game, index) {
  const p = game.player;
  if (index === p.selected) return;
  p.selected = index;
  p.reloading = 0;
  p.spin = 0;
  p.using = null;
  p.mining = null;
  p.aim = 0;
  p.cooldown = Math.max(p.cooldown, 0.18);
  game.emit('switch', { item: heldItem(p)?.key || null });
}

export function startReload(game) {
  const p = game.player;
  const slot = p.inventory.slots[p.selected];
  const item = heldItem(p);
  if (!item || item.type !== 'gun' || p.reloading > 0) return false;
  const count = Math.min(item.clip - slot.ammo, p.inventory.count(item.ammo));
  if (count <= 0) return false;
  const plan = reloadPlan(item, count);
  p.reloading = plan.time;
  p.reloadTotal = plan.time;
  p.reload = { key: item.key, tl: plan.tl, t: 0, interruptible: plan.interruptible };
  p.using = null;
  game.emit('reload', { weapon: item.key, time: plan.time });
  return true;
}

function loadRounds(p, slot, item, amount) {
  const take = Math.min(amount, item.clip - slot.ammo, p.inventory.count(item.ammo));
  if (take > 0) {
    p.inventory.remove(item.ammo, take);
    slot.ammo += take;
  }
}

function finishReload(game) {
  const p = game.player;
  const slot = p.inventory.slots[p.selected];
  const item = heldItem(p);
  if (!item || item.type !== 'gun') return;
  loadRounds(p, slot, item, item.clip);
  game.emit('reloaded', { weapon: item.key });
}

function updateReload(game, slot, item, dt) {
  const p = game.player;
  p.reloading -= dt;
  const state = p.reload;
  if (state?.key === item.key) {
    const t = (1 - Math.max(0, p.reloading) / p.reloadTotal) * state.tl.duration;
    for (const e of state.tl.events) if (e.ammo && e.t > state.t && e.t <= t) loadRounds(p, slot, item, e.ammo);
    state.t = t;
  }
  if (p.reloading <= 0) {
    p.reloading = 0;
    finishReload(game);
  }
}

function movePlayer(game, input, dt) {
  const p = game.player;
  const world = game.world;
  const fx = Math.floor(p.x);
  const fz = Math.floor(p.z);
  const inWater = world.isWater(fx, Math.floor(p.y + 0.6), fz);
  const headInWater = world.isWater(fx, Math.floor(p.y + PLAYER.eye), fz);
  const ladder = isLadder(world.get(fx, Math.floor(p.y + 0.1), fz)) || isLadder(world.get(fx, Math.floor(p.y + 1.1), fz));
  p.inWater = inWater;
  p.underwater = headInWater;
  p.onLadder = ladder;
  p.sneaking = !!input.sneak && !inWater && !ladder;
  p.sprinting = !!input.sprint && input.mz > 0 && !p.sneaking && p.hunger > 3 && p.aim < 0.4 && !p.using;

  let speed = p.sneaking ? PLAYER.sneak : p.sprinting ? PLAYER.sprint : PLAYER.walk;
  if (inWater) speed = p.sprinting ? PLAYER.swim * 1.3 : PLAYER.swim;
  if (p.aim > 0.5) speed *= 0.6;
  if (p.using) speed *= 0.55;
  speed *= heldItem(p)?.move || 1;

  let mx = input.mx || 0;
  let mz = input.mz || 0;
  const mlen = Math.hypot(mx, mz);
  if (mlen > 1) { mx /= mlen; mz /= mlen; }
  const sin = Math.sin(p.yaw);
  const cos = Math.cos(p.yaw);
  const wx = -sin * mz + cos * mx;
  const wz = -cos * mz - sin * mx;
  const k = 1 - Math.exp(-dt * (p.onGround || inWater || ladder ? 13 : 3));
  p.vx += (wx * speed - p.vx) * k;
  p.vz += (wz * speed - p.vz) * k;

  if (ladder) {
    if (input.jump || mz > 0) p.vy = 3.2;
    else if (input.sneak) p.vy = 0;
    else p.vy = -2.2;
  } else if (inWater) {
    p.vy -= 9 * dt;
    if (input.jump) p.vy += 24 * dt;
    else if (input.sneak) p.vy -= 10 * dt;
    p.vy = Math.max(-3.2, Math.min(3.6, p.vy));
  } else {
    p.vy -= PLAYER.gravity * dt;
    if (p.vy < -45) p.vy = -45;
    if (input.jump && p.onGround) {
      p.vy = PLAYER.jump;
      p.exhaust += 0.35;
    }
  }

  const prevX = p.x;
  const prevZ = p.z;
  const wasOnGround = p.onGround;
  const blocked = moveBody(world, p, dt, { step: 0.6 });

  if (blocked && inWater && (input.jump || mz > 0)) p.vy = Math.max(p.vy, 6.5);
  if (blocked && p.onGround && game.settings.autoJump && !p.sneaking && (mz !== 0 || mx !== 0)) {
    const nx = p.x + wx * 0.45;
    const nz = p.z + wz * 0.45;
    if (!boxHits(world, nx, p.y + 1.05, nz, p.width, p.height)) p.vy = PLAYER.jump;
  }
  // Крадучись нельзя сорваться с края.
  if (p.sneaking && wasOnGround && !input.jump && !boxHits(world, p.x, p.y - 0.12, p.z, p.width, p.height)) {
    p.x = prevX;
    p.z = prevZ;
    p.vx = 0;
    p.vz = 0;
    p.vy = 0;
    p.onGround = true;
  }

  // Урон от падения.
  if (inWater || ladder) {
    p.fallFrom = p.y;
  } else if (p.onGround) {
    const fall = p.fallFrom - p.y;
    if (fall > 3.4) game.damagePlayer(Math.floor(fall - 2.6), { type: 'fall' });
    p.fallFrom = p.y;
  } else {
    p.fallFrom = Math.max(p.fallFrom, p.y);
  }

  // Шаги.
  const ground = Math.hypot(p.x - prevX, p.z - prevZ);
  if (p.onGround && ground > 0.01) {
    p.stepDist += ground;
    if (p.stepDist > (p.sprinting ? 2.6 : 2.1)) {
      p.stepDist = 0;
      const below = world.get(Math.floor(p.x), Math.floor(p.y - 0.2), Math.floor(p.z));
      game.emit('step', { sound: BLOCKS[below].sound, sneaking: p.sneaking });
      if (p.sprinting) game.noise(p.x, p.y, p.z, 9);
    }
  }
  if (inWater && !p.wasInWater && p.vy < -1) game.emit('splash', { x: p.x, y: p.y, z: p.z });
  p.wasInWater = inWater;
  if (p.y < -8) {
    p.x = game.features.spawn.x;
    p.y = game.features.spawn.y;
    p.z = game.features.spawn.z;
    p.vy = 0;
  }
}

function survive(game, dt) {
  const p = game.player;
  if (p.underwater) {
    p.air -= dt;
    if (p.air <= 0) {
      p.air = 0;
      p.drownTimer += dt;
      if (p.drownTimer >= 1) {
        p.drownTimer = 0;
        game.damagePlayer(2, { type: 'drown' });
      }
    }
  } else {
    p.air = Math.min(10, p.air + dt * 4);
    p.drownTimer = 0;
  }
  p.exhaust += dt * (p.sprinting ? 2.6 : 1);
  if (p.exhaust > 38) {
    p.exhaust = 0;
    p.hunger = Math.max(0, p.hunger - 1);
  }
  p.sinceHurt += dt;
  if (p.hunger >= 14 && p.hp < p.maxHp && !p.dead) {
    p.regenTimer += dt;
    const rate = p.sinceHurt > 7 ? 1.4 : 4;
    if (p.regenTimer >= rate) {
      p.regenTimer = 0;
      p.hp = Math.min(p.maxHp, p.hp + 1);
      if (p.hp < p.maxHp) p.exhaust += 3;
    }
  }
  if (p.hunger <= 0) {
    p.starveTimer += dt;
    if (p.starveTimer > 4) {
      p.starveTimer = 0;
      if (p.hp > (game.difficulty === 'hard' ? 0 : 1)) game.damagePlayer(1, { type: 'starve' });
    }
  }
}

function updateTarget(game) {
  const p = game.player;
  const eye = game.eyePosition();
  const dir = lookVector(p.yaw, p.pitch);
  p.target = game.world.raycast(eye.x, eye.y, eye.z, dir.x, dir.y, dir.z, PLAYER.reach, targetable);
  const limit = p.target ? p.target.t + 0.2 : PLAYER.reach;
  let best = null;
  let bestT = Infinity;
  for (const e of game.entities) {
    if (e.dead) continue;
    const reach = e.kind === 'npc' ? 4.2 : 3.4;
    const hit = rayEntity(eye, dir, e, e.kind === 'npc' ? 0.25 : 0.12);
    if (hit && hit.t < Math.min(reach, e.kind === 'npc' ? PLAYER.reach : limit) && hit.t < bestT) {
      best = e;
      bestT = hit.t;
    }
  }
  p.targetEntity = best;
}

function nearbyNpc(game) {
  const p = game.player;
  const dir = lookVector(p.yaw, 0);
  let best = null;
  let bestD = 3.2;
  for (const e of game.entities) {
    if (e.kind !== 'npc' || e.dead) continue;
    const dx = e.x - p.x;
    const dz = e.z - p.z;
    const d = Math.hypot(dx, dz);
    if (d < bestD && (dx * dir.x + dz * dir.z) / (d || 1) > 0.5) {
      best = e;
      bestD = d;
    }
  }
  return best;
}

// Ключ в кармане и Анна ещё в клетке: F по решётке или по самой Анне открывает замок.
const atLockedCage = (game, npc) => {
  const p = game.player;
  if (game.story.flags.annaFreed || !p.inventory.has('key')) return false;
  if (npc?.type === 'anna') return true;
  return p.target?.id === B.bars && isCageBlock(game, p.target);
};
const isCageBlock = (game, t) => game.features.cage.some(([x, y, z]) => x === t.x && y === t.y && z === t.z);

export function interactPrompt(game) {
  const p = game.player;
  const npc = p.targetEntity?.kind === 'npc' ? p.targetEntity : nearbyNpc(game);
  if (atLockedCage(game, npc)) return 'F — открыть клетку';
  if (npc) return `F — ${npc.surrendered ? 'решить судьбу атамана' : `поговорить: ${npc.name}`}`;
  const t = p.target;
  if (!t) return null;
  switch (t.id) {
    case B.chest: return game.opened.has(game.world.containers.get(game.world.index(t.x, t.y, t.z))) ? 'Ящик пуст' : 'F — обыскать ящик';
    case B.crafting_table: return 'F — верстак';
    case B.furnace: return 'F — печь';
    case B.campfire: return p.inventory.slots[p.selected]?.id === 'meat_raw' ? 'F — пожарить мясо' : 'F — готовить на костре';
    case B.bed: return 'F — спать / сохранить точку возрождения';
    case B.bars: return !game.story.flags.annaFreed && isCageBlock(game, t) ? 'F — открыть клетку' : null;
    case B.radio: return 'F — передатчик';
    default: return null;
  }
}

function interact(game) {
  const p = game.player;
  const npc = p.targetEntity?.kind === 'npc' ? p.targetEntity : nearbyNpc(game);
  if (atLockedCage(game, npc)) {
    game.useCage();
    return true;
  }
  if (npc) {
    game.talk(npc);
    return true;
  }
  const t = p.target;
  if (!t) return false;
  if (t.id === B.chest) {
    game.openChest(game.world.containers.get(game.world.index(t.x, t.y, t.z)));
    return true;
  }
  if (t.id === B.crafting_table) {
    game.emit('openInventory', { station: 'table' });
    return true;
  }
  if (t.id === B.furnace) {
    game.emit('openInventory', { station: 'furnace' });
    return true;
  }
  if (t.id === B.campfire) {
    const slot = p.inventory.slots[p.selected];
    if (slot?.id === 'meat_raw') {
      p.inventory.takeFromSlot(p.selected, 1);
      game.giveItem('meat_cooked', 1);
      game.emit('cook', { x: t.x, y: t.y, z: t.z });
    } else {
      game.emit('openInventory', { station: 'furnace' });
    }
    return true;
  }
  if (t.id === B.bed) {
    game.sleep(t);
    return true;
  }
  if (t.id === B.bars && isCageBlock(game, t)) {
    game.useCage();
    return true;
  }
  if (t.id === B.radio) {
    game.useRadio();
    return true;
  }
  return false;
}

function ladderFacing(nx, nz, yaw) {
  if (nz === 1) return B.ladder;
  if (nz === -1) return B.ladder_s;
  if (nx === 1) return B.ladder_w;
  if (nx === -1) return B.ladder_e;
  const f = lookVector(yaw, 0);
  if (Math.abs(f.x) > Math.abs(f.z)) return f.x > 0 ? B.ladder_e : B.ladder_w;
  return f.z > 0 ? B.ladder_s : B.ladder;
}

export function placeBlock(game, item) {
  const p = game.player;
  const t = p.target;
  if (!t) return false;
  const world = game.world;
  let { x, y, z } = t;
  if (BLOCKS[t.id].shape !== 'cross') {
    x += t.nx;
    y += t.ny;
    z += t.nz;
  }
  if (!world.inside(x, y, z) || y >= WORLD_H - 1) return false;
  const current = world.get(x, y, z);
  if (current !== B.air && current !== B.water && BLOCKS[current].shape !== 'cross') return false;
  let id = item.block;
  if (id === B.ladder) {
    id = ladderFacing(t.nx, t.nz, p.yaw);
    const back = { [B.ladder]: [0, -1], [B.ladder_s]: [0, 1], [B.ladder_w]: [-1, 0], [B.ladder_e]: [1, 0] }[id];
    if (!world.isSolid(x + back[0], y, z + back[1])) {
      game.message('Лестницу нужно ставить на стену');
      return false;
    }
  }
  const info = BLOCKS[id];
  if ((info.shape === 'torch' || info.shape === 'cross') && !world.isSolid(x, y - 1, z)) return false;
  if (info.solid) {
    if (overlapsBlock(p, x, y, z)) return false;
    if (game.entities.some((e) => !e.dead && overlapsBlock(e, x, y, z))) return false;
  }
  game.setBlock(x, y, z, id);
  p.inventory.takeFromSlot(p.selected, 1);
  p.swing = 1;
  game.stats.blocksPlaced++;
  game.emit('place', { x, y, z, id });
  if (id === B.dynamite) {
    game.lightFuse(x, y, z, 3);
    game.message('Динамит горит! Отбегай!');
  }
  game.story?.handle('placed', { key: info.key, x, y, z });
  return true;
}

function throwHeldGrenade(game) {
  const p = game.player;
  if (!p.inventory.remove('grenade', 1)) return false;
  const eye = game.eyePosition();
  const dir = lookVector(p.yaw, p.pitch);
  throwGrenade(game, { x: eye.x + dir.x * 0.5, y: eye.y + dir.y * 0.5 - 0.1, z: eye.z + dir.z * 0.5 },
    { x: dir.x * 17 + p.vx * 0.5, y: dir.y * 17 + 3.2, z: dir.z * 17 + p.vz * 0.5 });
  p.swing = 1;
  p.cooldown = 0.5;
  return true;
}

function meleeHit(game, item) {
  const p = game.player;
  const e = p.targetEntity;
  if (!e || e.kind === 'npc') return false;
  const dir = lookVector(p.yaw, p.pitch);
  const bonus = !p.onGround && p.vy < -1 ? 1.5 : 1;
  const res = game.damageEntity(e, (item?.damage || 3) * bonus, { source: 'player', dir, melee: true });
  if (res) game.emit('hitmarker', { head: false, killed: res.killed });
  if (!e.dead) {
    e.vx += dir.x * 4;
    e.vz += dir.z * 4;
    e.vy += 2.5;
  }
  return true;
}

function mine(game, t, item, dt) {
  const p = game.player;
  const info = BLOCKS[t.id];
  if (info.hardness >= 100 || t.id === B.water) {
    p.mining = null;
    return;
  }
  const m = p.mining;
  if (!m || m.x !== t.x || m.y !== t.y || m.z !== t.z) p.mining = { x: t.x, y: t.y, z: t.z, progress: 0, tick: 0 };
  const matches = item?.type === 'tool' && item.tool === info.tool;
  let speed = matches ? item.speed : item?.type === 'melee' ? 1.4 : 1;
  const tier = item?.tool === 'pick' ? item.tier : 0;
  const enough = info.tier <= tier;
  if (!enough) speed = 0.45;
  p.mining.progress += (dt * speed) / info.hardness;
  p.mining.tick -= dt;
  if (p.mining.tick <= 0) {
    p.mining.tick = 0.24;
    p.swing = 1;
    game.emit('dig', { x: t.x, y: t.y, z: t.z, id: t.id, nx: t.nx, ny: t.ny, nz: t.nz });
  }
  if (p.mining.progress >= 1) {
    p.mining = null;
    p.cooldown = 0.2;
    if (!enough) game.message(info.tier > 1 ? 'Нужна кирка получше, чтобы получить этот блок' : 'Без кирки этот блок не добыть');
    game.breakBlock(t.x, t.y, t.z, { drop: enough });
    game.stats.blocksMined++;
    p.exhaust += 0.4;
  }
}

function actions(game, input, dt) {
  const p = game.player;
  const slot = p.inventory.slots[p.selected];
  const item = heldItem(p);
  p.cooldown -= dt;
  p.bloom = Math.max(0, p.bloom - dt * 2.4);
  p.swing = Math.max(0, p.swing - dt * 4);
  p.recoilKick = Math.max(0, p.recoilKick - dt * 7);

  const wantAim = item?.type === 'gun' && input.use && p.reloading <= 0;
  p.aim = Math.max(0, Math.min(1, p.aim + (wantAim ? 8 : -8) * dt));

  let used = false;
  if (input.interactPressed || input.usePressed) used = interact(game);

  if (input.grenadePressed && p.cooldown <= 0) throwHeldGrenade(game);
  if (input.meleePressed && p.cooldown <= 0) {
    const weapon = p.inventory.has('machete') ? ITEMS.machete : p.inventory.has('knife') ? ITEMS.knife : null;
    p.swing = 1;
    p.meleeSwing = 0.35;
    p.cooldown = weapon?.cooldown || 0.45;
    p.reloading = 0;
    game.emit('swing', {});
    meleeHit(game, weapon);
  }
  p.meleeSwing = Math.max(0, (p.meleeSwing || 0) - dt);
  if (input.dropPressed && slot && ITEMS[slot.id].type !== 'quest') {
    const taken = p.inventory.takeFromSlot(p.selected, 1);
    const eye = game.eyePosition();
    const dir = lookVector(p.yaw, p.pitch);
    game.dropItem(taken.id, 1, eye.x, eye.y - 0.3, eye.z, taken, { x: dir.x * 6, y: dir.y * 6 + 2, z: dir.z * 6 }, 1.4);
    p.reloading = 0;
  }

  if (item?.type === 'gun') {
    p.mining = null;
    if (input.reloadPressed) startReload(game);
    if (p.reloading > 0) updateReload(game, slot, item, dt);
    if (input.attackPressed) p.triggerBuffer = 0.12;
    p.triggerBuffer = Math.max(0, (p.triggerBuffer || 0) - dt);
    let trigger = item.auto ? input.attack : p.triggerBuffer > 0;
    // Дробовик с поштучным заряжанием можно прервать выстрелом.
    if (p.reloading > 0 && p.reload?.interruptible && input.attackPressed && slot.ammo > 0) {
      p.reloading = 0;
      p.cooldown = Math.max(p.cooldown, 0.3);
    }
    // Стволы минигана сначала раскручиваются.
    if (item.spinUp) {
      const spinning = input.attack && p.reloading <= 0 && slot.ammo > 0;
      if (spinning && p.spin === 0) game.emit('spinup', { time: item.spinUp });
      p.spin = Math.max(0, Math.min(1, p.spin + (spinning ? dt / item.spinUp : -dt / 0.9)));
      if (p.spin < 1) trigger = false;
    }
    if (trigger && p.cooldown <= 0 && p.reloading <= 0 && !used) {
      if (slot.ammo > 0) {
        slot.ammo--;
        p.triggerBuffer = 0;
        p.cooldown = 1 / item.rate;
        p.recoilKick = 1;
        playerShoot(game, item);
        const kick = item.recoil * (p.aim > 0.5 ? 0.65 : 1) * (p.sneaking ? 0.8 : 1);
        p.pitch = Math.min(1.55, p.pitch + kick);
        p.yaw += game.random.range(-kick, kick) * 0.45;
        p.bloom = Math.min(1.6, p.bloom + 0.45);
      } else {
        p.triggerBuffer = 0;
        p.cooldown = 0.3;
        if (!startReload(game)) game.emit('empty', {});
      }
    }
    if (slot && slot.ammo === 0 && p.reloading <= 0 && p.cooldown <= 0 && p.inventory.has(item.ammo)) startReload(game);
    return;
  }

  p.reloading = 0;
  // Еда и лечение: удерживать ПКМ.
  if (p.using) {
    if (!input.use || p.inventory.slots[p.selected]?.id !== p.using.key) {
      p.using = null;
    } else {
      p.using.t += dt;
      p.using.tick -= dt;
      if (p.using.tick <= 0) {
        p.using.tick = 0.32;
        game.emit('consume', { type: item.type });
      }
      if (p.using.t >= p.using.total) {
        p.inventory.takeFromSlot(p.selected, 1);
        game.consume(p.using.key);
        p.using = null;
      }
    }
  }

  if (!used && input.usePressed && item) {
    if (item.type === 'food' || item.type === 'medical') {
      const needs = item.type === 'food' ? p.hunger < 20 || (item.heal && p.hp < p.maxHp) : p.hp < p.maxHp;
      if (needs) p.using = { key: item.key, t: 0, total: item.time || 1.3, tick: 0 };
      else game.message(item.type === 'food' ? 'Вы не голодны' : 'Вы и так здоровы');
    } else if (item.type === 'block') {
      placeBlock(game, item);
    } else if (item.type === 'throwable' && p.cooldown <= 0) {
      throwHeldGrenade(game);
    }
  } else if (!used && input.use && item?.type === 'block' && p.cooldown <= -0.22) {
    if (placeBlock(game, item)) p.cooldown = 0;
  }

  if (input.attack && !used) {
    if (item?.type === 'throwable') {
      if (input.attackPressed && p.cooldown <= 0) throwHeldGrenade(game);
      return;
    }
    if (p.targetEntity && p.targetEntity.kind !== 'npc') {
      p.mining = null;
      if (p.cooldown <= 0) {
        p.swing = 1;
        p.cooldown = item?.cooldown || 0.45;
        game.emit('swing', {});
        meleeHit(game, item);
      }
    } else if (p.target && p.cooldown <= 0) {
      mine(game, p.target, item, dt);
    } else if (input.attackPressed && p.cooldown <= 0) {
      p.swing = 1;
      p.cooldown = 0.3;
      game.emit('swing', {});
    }
  } else {
    p.mining = null;
  }
}

export function updatePlayer(game, input, dt) {
  const p = game.player;
  if (p.dead) return;
  if (input.slot !== null && input.slot !== undefined) selectSlot(game, input.slot);
  if (input.wheel) selectSlot(game, (((p.selected + input.wheel) % 9) + 9) % 9);
  movePlayer(game, input, dt);
  updateTarget(game);
  actions(game, input, dt);
  if (!p.dead) survive(game, dt);
}
