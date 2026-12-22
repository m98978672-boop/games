// Поведение бандитов, волков, животных и жителей.
import { findPath, standable, snapToStand } from '../world/pathfind.js';
import { moveBody } from './physics.js';
import { enemyShoot, throwGrenade } from './combat.js';

const TAU = Math.PI * 2;
export const yawTo = (dx, dz) => Math.atan2(-dx, -dz);

function turnToward(e, yaw, rate, dt) {
  let diff = ((yaw - e.yaw + Math.PI * 3) % TAU) - Math.PI;
  const step = rate * dt;
  if (diff > step) diff = step;
  else if (diff < -step) diff = -step;
  e.yaw += diff;
}

function stop(e) {
  e.vx *= 0.6;
  e.vz *= 0.6;
}

function steer(e, tx, tz, speed, dt, face = true) {
  const dx = tx - e.x;
  const dz = tz - e.z;
  const d = Math.hypot(dx, dz);
  if (d < 0.08) {
    stop(e);
    return true;
  }
  const k = Math.min(1, d / (speed * dt * 3));
  e.vx = (dx / d) * speed * k;
  e.vz = (dz / d) * speed * k;
  if (face) turnToward(e, yawTo(dx, dz), 9, dt);
  return false;
}

// Идти к цели по A*; true — пришли.
export function goTo(game, e, target, speed, dt, { face = true } = {}) {
  const ai = e.ai;
  const flat = Math.hypot(target.x - e.x, target.z - e.z);
  if (flat < 0.7 && Math.abs(target.y - e.y) < 1.6) {
    stop(e);
    ai.path = null;
    return true;
  }
  ai.repath = (ai.repath || 0) - dt;
  const moved = !ai.pathTarget || Math.hypot(ai.pathTarget.x - target.x, ai.pathTarget.z - target.z) > 2.5;
  if ((!ai.path || ai.pathI >= ai.path.length || ai.repath <= 0 || moved) && game.pathBudget > 0) {
    game.pathBudget--;
    ai.path = findPath(game.world, e, target);
    ai.pathI = 0;
    ai.pathTarget = { x: target.x, y: target.y, z: target.z };
    ai.repath = 1.4 + game.random.next();
  }
  const node = ai.path && ai.path[ai.pathI];
  if (!node) {
    steer(e, target.x, target.z, speed, dt, face);
    return false;
  }
  if (Math.hypot(node.x - e.x, node.z - e.z) < 0.3 && Math.abs(node.y - e.y) < 1.2) {
    ai.pathI++;
  }
  steer(e, node.x, node.z, speed, dt, face);
  if (node.y > e.y + 0.45 && e.onGround) e.vy = 8.2;
  return false;
}

export function applyPhysics(game, e, dt) {
  const inWater = game.world.isWater(Math.floor(e.x), Math.floor(e.y + 0.4), Math.floor(e.z));
  if (inWater) {
    e.vy = Math.max(e.vy - 6 * dt, -2);
    e.vy += 14 * dt;
    e.vy = Math.min(e.vy, 2.5);
    e.vx *= 0.8;
    e.vz *= 0.8;
  } else {
    e.vy -= 27 * dt;
    if (e.vy < -40) e.vy = -40;
  }
  const blocked = moveBody(game.world, e, dt);
  if (blocked && e.onGround && (e.moveSpeed > 0.5)) e.vy = 8.2;
  const speed = Math.hypot(e.vx, e.vz);
  e.moveSpeed = speed;
  e.walk += speed * dt * 2.6;
  e.hurtTime = Math.max(0, e.hurtTime - dt);
  e.recoil = Math.max(0, e.recoil - dt * 6);
}

function playerDistance(game, e) {
  const p = game.player;
  return Math.hypot(p.x - e.x, p.y - e.y, p.z - e.z);
}

function canSeePlayer(game, e) {
  const p = game.player;
  const eyeY = e.y + e.height * 0.86;
  return game.world.lineOfSight(e.x, eyeY, e.z, p.x, p.y + (p.sneaking ? 1.0 : 1.5), p.z)
    || game.world.lineOfSight(e.x, eyeY, e.z, p.x, p.y + 0.6, p.z);
}

export function alertBandit(game, e, delay = 0.6, known = null) {
  if (e.dead || e.kind !== 'bandit') return;
  const ai = e.ai;
  const p = known || game.player;
  ai.lastSeen = { x: p.x, y: p.y, z: p.z };
  if (ai.state !== 'combat') {
    ai.state = 'combat';
    ai.cooldown = delay * game.difficultyInfo().reaction / 0.7 + game.random.next() * 0.3;
    ai.settle = 0;
    ai.lost = 0;
    ai.path = null;
    ai.seeAt = -1;
    if (game.random.chance(0.45)) game.bark(e, game.random.pick(['Вон он!', 'Чужак! Вали его!', 'Стреляй, чего смотришь!', 'Шакалы, ко мне!', 'Ах ты ж!']));
  }
}

function alertAllies(game, e) {
  for (const other of game.entities) {
    if (other === e || other.kind !== 'bandit' || other.dead) continue;
    if (Math.hypot(other.x - e.x, other.z - e.z) < 16 && other.ai.state !== 'combat') alertBandit(game, other, 1.2);
  }
}

function findCover(game, e) {
  const p = game.player;
  const eye = { x: p.x, y: p.y + 1.6, z: p.z };
  let best = null;
  let bestScore = Infinity;
  for (let i = 0; i < 18; i++) {
    const angle = game.random.next() * TAU;
    const radius = 1.5 + game.random.next() * 5;
    const spot = snapToStand(game.world, e.x + Math.cos(angle) * radius, e.y, e.z + Math.sin(angle) * radius);
    if (!spot || Math.abs(spot.y - e.y) > 1.5) continue;
    const x = spot.x + 0.5;
    const z = spot.z + 0.5;
    if (game.world.lineOfSight(eye.x, eye.y, eye.z, x, spot.y + 0.9, z)) continue;
    const score = Math.hypot(x - e.x, z - e.z);
    if (score < bestScore) {
      bestScore = score;
      best = { x, y: spot.y, z };
    }
  }
  return best;
}

export function updateBandit(game, e, dt) {
  const ai = e.ai;
  const p = game.player;
  const def = e.def;
  const weapon = def.weapon;
  const dist = playerDistance(game, e);
  ai.think = (ai.think || 0) - dt;
  if (ai.think <= 0) {
    ai.think = 0.14 + game.random.next() * 0.06;
    let visible = false;
    if (!p.dead && dist < def.view * (game.isNight() ? 0.75 : 1)) {
      const facing = Math.abs(((yawTo(p.x - e.x, p.z - e.z) - e.yaw + Math.PI * 3) % TAU) - Math.PI);
      // Прямо перед собой видят далеко, вблизи — и боковым зрением (крадущегося — хуже).
      const near = p.sneaking ? 3 : 8;
      if (ai.state === 'combat' || dist < near || facing < 1.2) visible = canSeePlayer(game, e);
    }
    ai.visible = visible;
  }
  if (p.dead && ai.state === 'combat') {
    ai.state = e.post ? 'idle' : 'return';
    ai.path = null;
  }

  if (ai.state !== 'combat') {
    if (ai.visible) {
      const rate = (dist < 8 ? 3 : dist < 16 ? 1.5 : 0.75) * (p.sneaking ? 0.42 : p.sprinting ? 1.35 : 1);
      ai.seen = (ai.seen || 0) + dt * rate;
      if (ai.seen >= 1) {
        alertBandit(game, e);
        alertAllies(game, e);
      }
    } else {
      ai.seen = Math.max(0, (ai.seen || 0) - dt * 0.5);
    }
  }

  switch (ai.state) {
    case 'combat':
      combatStep(game, e, dt, dist);
      break;
    case 'investigate': {
      if (e.post || !ai.noise) {
        if (ai.noise) turnToward(e, yawTo(ai.noise.x - e.x, ai.noise.z - e.z), 4, dt);
        stop(e);
      } else if (goTo(game, e, ai.noise, def.speed * 0.7, dt)) {
        e.yaw += dt * 1.4;
      }
      ai.wait -= dt;
      if (ai.wait <= 0) { ai.state = e.post ? 'idle' : 'return'; ai.path = null; }
      break;
    }
    case 'march': {
      // Идут на посёлок, пока не увидят игрока.
      if (goTo(game, e, ai.target, def.speed * 0.55, dt)) ai.state = 'idle';
      break;
    }
    case 'return': {
      if (!ai.home || goTo(game, e, ai.home, def.speed * 0.6, dt)) ai.state = e.patrol ? 'patrol' : 'idle';
      break;
    }
    case 'patrol': {
      const point = e.patrol[ai.patrolI || 0];
      if (goTo(game, e, point, def.speed * 0.45, dt)) {
        ai.patrolI = ((ai.patrolI || 0) + 1) % e.patrol.length;
        ai.path = null;
      }
      break;
    }
    default: {
      stop(e);
      if (e.patrol) ai.state = 'patrol';
      ai.look = (ai.look || 0) - dt;
      if (ai.look <= 0) {
        ai.look = 2.5 + game.random.next() * 4;
        ai.lookYaw = (ai.baseYaw ?? e.yaw) + game.random.range(-1.3, 1.3);
      }
      if (ai.lookYaw !== undefined) turnToward(e, ai.lookYaw, 1.6, dt);
    }
  }
  e.aimTime = ai.state === 'combat' ? Math.min(1, e.aimTime + dt * 4) : Math.max(0, e.aimTime - dt * 2);
  if (e.def.boss) bossExtras(game, e, dt, dist);
}

function combatStep(game, e, dt, dist) {
  const ai = e.ai;
  const p = game.player;
  const def = e.def;
  const weapon = def.weapon;
  const visible = ai.visible;
  if (visible) {
    ai.lastSeen = { x: p.x, y: p.y, z: p.z };
    ai.lost = 0;
    ai.settle = Math.min(1, ai.settle + dt / 1.7);
  } else {
    ai.lost += dt;
    ai.settle = Math.max(0, ai.settle - dt * 0.6);
  }
  ai.cooldown -= dt;
  const toPlayer = yawTo(p.x - e.x, p.z - e.z);

  // Укрытие после ранения.
  if (ai.cover) {
    ai.coverTime -= dt;
    const arrived = goTo(game, e, ai.cover, def.speed, dt, { face: false });
    if (arrived || ai.coverTime <= 0) {
      turnToward(e, toPlayer, 7, dt);
      if (ai.coverTime <= 0) ai.cover = null;
    }
    if (!ai.cover || !visible) return;
  }

  if (visible && dist <= weapon.range) {
    turnToward(e, toPlayer, 7, dt);
    e.pitch = Math.atan2(p.y + 1.2 - (e.y + 1.45), Math.hypot(p.x - e.x, p.z - e.z));
    if (!e.post && !ai.cover) {
      const want = e.type === 'brute' ? 4 : weapon.range * 0.55;
      if (dist > want + 2) {
        goTo(game, e, p, def.speed * (e.type === 'brute' ? 1 : 0.7), dt, { face: false });
        turnToward(e, toPlayer, 9, dt);
      } else {
        ai.strafeTime = (ai.strafeTime || 0) - dt;
        if (ai.strafeTime <= 0) {
          ai.strafeTime = 0.8 + game.random.next() * 1.4;
          ai.strafe = game.random.pick([-1, 0, 0, 1]);
        }
        const sx = Math.cos(e.yaw) * ai.strafe;
        const sz = -Math.sin(e.yaw) * ai.strafe;
        const nx = e.x + sx * 0.9;
        const nz = e.z + sz * 0.9;
        if (ai.strafe && standable(game.world, Math.floor(nx), Math.floor(e.y + 0.01), Math.floor(nz))) {
          e.vx = sx * def.speed * 0.45;
          e.vz = sz * def.speed * 0.45;
        } else {
          stop(e);
        }
      }
    } else if (e.post) {
      stop(e);
    }
    fire(game, e, dt, dist);
  } else {
    ai.burst = 0;
    ai.aiming = 0;
    if (ai.lost > 0.8 && !e.post && ai.lastSeen) {
      const arrived = goTo(game, e, ai.lastSeen, def.speed * (def.boss ? 0.6 : 0.85), dt);
      if (arrived) e.yaw += dt * 2.2;
    } else if (visible && !e.post) {
      goTo(game, e, p, def.speed, dt, { face: false });
      turnToward(e, toPlayer, 9, dt);
    } else {
      stop(e);
      if (ai.lastSeen) turnToward(e, yawTo(ai.lastSeen.x - e.x, ai.lastSeen.z - e.z), 4, dt);
    }
    if (ai.lost > (def.boss ? 30 : 11)) {
      ai.state = e.post ? 'idle' : 'return';
      ai.path = null;
      if (game.random.chance(0.6)) game.bark(e, game.random.pick(['Ушёл, гад…', 'Где он?', 'Показалось…']));
    }
  }
}

function fire(game, e, dt, dist) {
  const ai = e.ai;
  const weapon = e.def.weapon;
  if (ai.burst > 0) {
    ai.burstTimer -= dt;
    if (ai.burstTimer <= 0) {
      ai.burst--;
      ai.burstTimer = weapon.gap;
      ai.firedAt = game.stats.playTime;
      enemyShoot(game, e, spreadFor(game, e, dist));
    }
    return;
  }
  if (ai.cooldown > 0) return;
  // Очередь на стрельбу: толпа не расстреливает игрока залпом.
  const now = game.stats.playTime;
  let firing = 0;
  for (const other of game.entities) {
    if (other !== e && !other.dead && other.ai.firedAt > now - 0.6) firing++;
  }
  if (firing >= game.difficultyInfo().shooters) {
    ai.cooldown = 0.25 + game.random.next() * 0.45;
    return;
  }
  ai.firedAt = now;
  if (weapon.telegraph) {
    ai.aiming = (ai.aiming || 0) + dt;
    if (ai.aiming < weapon.telegraph) {
      game.emit('laser', { from: e, t: ai.aiming / weapon.telegraph });
      return;
    }
    ai.aiming = 0;
  }
  ai.cooldown = weapon.cooldown * (0.8 + game.random.next() * 0.5);
  ai.burst = weapon.burst;
  ai.burstTimer = 0;
}

function spreadFor(game, e, dist) {
  const weapon = e.def.weapon;
  const p = game.player;
  let spread = weapon.spread * game.difficultyInfo().spread;
  spread *= 1 + (1 - e.ai.settle) * 1.6;
  const speed = Math.hypot(p.vx, p.vz);
  spread *= 1 + Math.min(1, speed / 6) * 0.8;
  if (dist > 24 && !weapon.telegraph) spread *= 1.2;
  if (game.isNight() && !weapon.telegraph) spread *= 1.15;
  return spread;
}

// Атаман: гранаты и подкрепление.
function bossExtras(game, e, dt, dist) {
  const ai = e.ai;
  if (ai.state !== 'combat') return;
  ai.grenadeTimer = (ai.grenadeTimer ?? 7) - dt;
  if (ai.grenadeTimer <= 0 && dist > 6 && dist < 26 && ai.lastSeen) {
    ai.grenadeTimer = 8 + game.random.next() * 4;
    const from = { x: e.x, y: e.y + 1.6, z: e.z };
    const t = 1.1;
    const tx = ai.lastSeen.x + game.random.range(-1.2, 1.2);
    const tz = ai.lastSeen.z + game.random.range(-1.2, 1.2);
    throwGrenade(game, from, { x: (tx - from.x) / t, y: (ai.lastSeen.y - from.y) / t + 11 * t, z: (tz - from.z) / t }, 'enemy', 1.8);
    game.bark(e, game.random.pick(['Лови подарочек!', 'А ну попробуй это!', 'Бах!']));
  }
  const phase = e.hp < e.maxHp * 0.34 ? 2 : e.hp < e.maxHp * 0.67 ? 1 : 0;
  if (phase > (ai.phase || 0)) {
    ai.phase = phase;
    game.bark(e, phase === 1 ? 'Шакалы! Ко мне, бездельники!' : 'Все сюда! Разорвите его!');
    game.spawnReinforcements(phase);
  }
}

export function onBanditHurt(game, e) {
  const ai = e.ai;
  if (e.dead) return;
  alertBandit(game, e, 0.35);
  alertAllies(game, e);
  if (!e.post && !e.def.boss && e.hp < e.maxHp * 0.6 && !ai.cover && game.random.chance(0.55)) {
    const cover = findCover(game, e);
    if (cover) {
      ai.cover = cover;
      ai.coverTime = 2.2 + game.random.next() * 2;
      ai.path = null;
      if (game.random.chance(0.4)) game.bark(e, game.random.pick(['Я ранен!', 'Прикройте!', 'Зацепил, зараза!']));
    }
  } else if (e.def.boss && game.random.chance(0.12) && !ai.cover) {
    const cover = findCover(game, e);
    if (cover) { ai.cover = cover; ai.coverTime = 1.6; ai.path = null; }
  }
}

export function updateWolf(game, e, dt) {
  const ai = e.ai;
  const p = game.player;
  const dist = playerDistance(game, e);
  ai.bite = (ai.bite || 0) - dt;
  const hunting = !p.dead && (ai.angry || (dist < (game.isNight() ? 18 : 9) && game.world.lineOfSight(e.x, e.y + 0.7, e.z, p.x, p.y + 1, p.z)));
  if (hunting && dist < 28) {
    if (dist < 1.5) {
      stop(e);
      turnToward(e, yawTo(p.x - e.x, p.z - e.z), 10, dt);
      if (ai.bite <= 0) {
        ai.bite = 1.25;
        e.recoil = 1;
        game.damagePlayer(e.def.damage * game.difficultyInfo().damage, { from: e, type: 'bite' });
        game.emit('growl', { x: e.x, y: e.y, z: e.z });
      }
    } else {
      goTo(game, e, p, e.def.speed, dt);
    }
    if (!ai.howled) {
      ai.howled = true;
      game.emit('growl', { x: e.x, y: e.y, z: e.z });
    }
  } else {
    ai.howled = false;
    wander(game, e, dt, 1.4);
  }
}

function wander(game, e, dt, speed) {
  const ai = e.ai;
  ai.timer = (ai.timer || 0) - dt;
  if (ai.timer <= 0) {
    ai.timer = 2 + game.random.next() * 4;
    ai.walking = game.random.chance(0.55);
    ai.heading = game.random.next() * TAU;
    if (ai.home && Math.hypot(ai.home.x - e.x, ai.home.z - e.z) > 14) ai.heading = yawTo(ai.home.x - e.x, ai.home.z - e.z);
  }
  if (!ai.walking) {
    stop(e);
    return;
  }
  const dx = -Math.sin(ai.heading);
  const dz = -Math.cos(ai.heading);
  const ax = Math.floor(e.x + dx * 0.8);
  const az = Math.floor(e.z + dz * 0.8);
  const y = Math.floor(e.y + 0.01);
  const safe = standable(game.world, ax, y, az) || standable(game.world, ax, y + 1, az) || standable(game.world, ax, y - 1, az);
  if (!safe || game.world.isWater(ax, y - 1, az)) {
    ai.heading += Math.PI * 0.75;
    stop(e);
    return;
  }
  e.vx = dx * speed;
  e.vz = dz * speed;
  turnToward(e, ai.heading, 5, dt);
}

export function updateAnimal(game, e, dt) {
  const ai = e.ai;
  if (ai.flee > 0) {
    ai.flee -= dt;
    const p = game.player;
    ai.walking = true;
    ai.timer = 0.3;
    const away = yawTo(e.x - p.x, e.z - p.z) + Math.sin(ai.flee * 3) * 0.6;
    e.vx = -Math.sin(away) * e.def.speed * 2.4;
    e.vz = -Math.cos(away) * e.def.speed * 2.4;
    turnToward(e, away, 9, dt);
    return;
  }
  wander(game, e, dt, e.def.speed);
}

export function updateNpc(game, e, dt) {
  stop(e);
  const p = game.player;
  const d = Math.hypot(p.x - e.x, p.z - e.z);
  if (d < 6) turnToward(e, yawTo(p.x - e.x, p.z - e.z), 4, dt);
  else if (e.ai.baseYaw !== undefined) turnToward(e, e.ai.baseYaw, 2, dt);
}
