// Стрельба (hitscan), взрывы, гранаты и динамит.
import { B, BLOCKS } from '../world/blocks.js';
import { rayBox, stopsBullets } from '../world/world.js';
import { relight, markChunks } from '../world/light.js';
import { ITEMS } from './items.js';

export function lookVector(yaw, pitch) {
  const c = Math.cos(pitch);
  return { x: -Math.sin(yaw) * c, y: Math.sin(pitch), z: -Math.cos(yaw) * c };
}

export function jitter(dir, spread, random) {
  // Случайное отклонение внутри конуса.
  const u = random.next() * Math.PI * 2;
  const r = Math.sqrt(random.next()) * spread;
  let ax = -dir.z;
  const ay = 0;
  let az = dir.x;
  const al = Math.hypot(ax, az) || 1;
  ax /= al;
  az /= al;
  const bx = dir.y * az - dir.z * ay;
  const by = dir.z * ax - dir.x * az;
  const bz = dir.x * ay - dir.y * ax;
  const cu = Math.cos(u) * r;
  const su = Math.sin(u) * r;
  const x = dir.x + ax * cu + bx * su;
  const y = dir.y + by * su;
  const z = dir.z + az * cu + bz * su;
  const len = Math.hypot(x, y, z);
  return { x: x / len, y: y / len, z: z / len };
}

export function rayEntity(origin, dir, e, pad = 0) {
  const r = e.width / 2 + pad;
  return rayBox(origin.x, origin.y, origin.z, dir.x, dir.y, dir.z,
    e.x - r, e.y - pad, e.z - r, e.x + r, e.y + e.height + pad, e.z + r);
}

const isShootable = (e) => !e.dead && (e.kind === 'bandit' || e.kind === 'animal' || e.kind === 'wolf');

export function playerShoot(game, weapon) {
  const p = game.player;
  const origin = game.eyePosition();
  const base = lookVector(p.yaw, p.pitch);
  if (weapon.mode === 'rocket') {
    fireRocket(game, weapon, origin, jitter(base, weapon.spread + (weapon.aimSpread - weapon.spread) * p.aim, game.random));
    return;
  }
  const moving = Math.hypot(p.vx, p.vz) > 0.5;
  let spread = weapon.spread + (weapon.aimSpread - weapon.spread) * p.aim;
  if (moving) spread *= p.aim > 0.5 ? 1.3 : 1.55;
  if (!p.onGround) spread *= 1.6;
  if (p.sneaking) spread *= 0.75;
  const ends = [];
  let anyHit = null;
  for (let i = 0; i < weapon.pellets; i++) {
    const dir = jitter(base, weapon.pellets > 1 ? spread : spread * (0.4 + p.bloom), game.random);
    const hit = hitscan(game, origin, dir, weapon.range);
    ends.push(hit.point);
    if (hit.entity) {
      const e = hit.entity;
      const hitY = origin.y + dir.y * hit.t;
      const head = e.kind === 'bandit' && hitY > e.y + e.height * 0.74;
      let dmg = weapon.damage;
      const far = hit.t / weapon.range;
      if (far > 0.55) dmg *= 1 - (far - 0.55) * 0.7;
      if (head) dmg *= 2;
      const res = game.damageEntity(e, dmg, { source: 'player', head, dir, silent: true });
      game.emit('impact', { x: hit.point.x, y: hit.point.y, z: hit.point.z, kind: 'flesh' });
      if (res) {
        anyHit = anyHit || { head: false, killed: false };
        anyHit.head ||= head;
        anyHit.killed ||= res.killed;
      }
    } else if (hit.block) {
      const b = hit.block;
      game.emit('impact', { x: hit.point.x, y: hit.point.y, z: hit.point.z, kind: 'block', block: b.id, nx: b.nx, ny: b.ny, nz: b.nz });
      if (b.id === B.glass) game.breakBlock(b.x, b.y, b.z, { drop: false });
      else if (b.id === B.dynamite) game.lightFuse(b.x, b.y, b.z, 0.05);
    }
  }
  if (anyHit) {
    game.stats.hits++;
    if (anyHit.head) game.stats.headshots++;
    game.emit('hitmarker', anyHit);
  }
  game.stats.shots++;
  game.emit('shot', { by: 'player', weapon: weapon.sound, gun: weapon.key, origin, ends });
  game.noise(p.x, p.y, p.z, weapon.sound === 'smg' ? 30 : 36);
}

// Реактивная граната летит по прямой и взрывается от первого касания.
function fireRocket(game, weapon, origin, dir) {
  const speed = 46;
  game.projectiles.push({
    id: game.nextId(),
    kind: 'rocket',
    owner: 'player',
    x: origin.x + dir.x * 0.6, y: origin.y - 0.1 + dir.y * 0.6, z: origin.z + dir.z * 0.6,
    vx: dir.x * speed, vy: dir.y * speed, vz: dir.z * speed,
    damage: weapon.damage,
    fuse: weapon.range / speed,
    spin: 0,
  });
  game.stats.shots++;
  game.emit('shot', { by: 'player', weapon: weapon.sound, gun: weapon.key, origin, ends: [] });
  game.noise(origin.x, origin.y, origin.z, 50);
}

function updateRocket(game, g, dt) {
  g.fuse -= dt;
  g.spin += dt * 14;
  g.vy -= 2.5 * dt;
  const speed = Math.hypot(g.vx, g.vy, g.vz) || 1;
  const dir = { x: g.vx / speed, y: g.vy / speed, z: g.vz / speed };
  const hit = hitscan(game, g, dir, speed * dt);
  if (!hit.block && !hit.entity && g.fuse > 0) {
    g.x += g.vx * dt;
    g.y += g.vy * dt;
    g.z += g.vz * dt;
    return;
  }
  g.done = true;
  // Взрываем чуть не долетая до преграды, чтобы центр не оказался внутри блока.
  const back = hit.block || hit.entity ? 0.2 : 0;
  explode(game, hit.point.x - dir.x * back, hit.point.y - dir.y * back, hit.point.z - dir.z * back,
    { radius: 4.2, damage: g.damage, power: 6, owner: g.owner });
}

export function hitscan(game, origin, dir, maxDist) {
  const block = game.world.raycast(origin.x, origin.y, origin.z, dir.x, dir.y, dir.z, maxDist, stopsBullets);
  let t = block ? block.t : maxDist;
  let entity = null;
  for (const e of game.entities) {
    if (!isShootable(e)) continue;
    const dx = e.x - origin.x;
    const dz = e.z - origin.z;
    if (dx * dx + dz * dz > (t + 2) * (t + 2)) continue;
    const hit = rayEntity(origin, dir, e, e.kind === 'bandit' ? 0.06 : 0.1);
    if (hit && hit.t < t) {
      t = hit.t;
      entity = e;
    }
  }
  return {
    t,
    entity,
    block: entity ? null : block,
    point: { x: origin.x + dir.x * t, y: origin.y + dir.y * t, z: origin.z + dir.z * t },
  };
}

// Выстрел бандита по игроку.
export function enemyShoot(game, e, spread) {
  const weapon = e.def.weapon;
  const p = game.player;
  const origin = { x: e.x - Math.sin(e.yaw) * 0.45, y: e.y + e.height * 0.78, z: e.z - Math.cos(e.yaw) * 0.45 };
  const targetY = p.y + (p.sneaking ? 0.9 : 1.15);
  const dx = p.x - origin.x;
  const dy = targetY - origin.y;
  const dz = p.z - origin.z;
  const len = Math.hypot(dx, dy, dz) || 1;
  const base = { x: dx / len, y: dy / len, z: dz / len };
  const ends = [];
  let damage = 0;
  const playerBox = {
    x: p.x, y: p.y, z: p.z, width: 0.62, height: p.sneaking ? 1.5 : 1.8,
  };
  for (let i = 0; i < weapon.pellets; i++) {
    const dir = jitter(base, spread, game.random);
    const block = game.world.raycast(origin.x, origin.y, origin.z, dir.x, dir.y, dir.z, weapon.range * 1.3, stopsBullets);
    const limit = block ? block.t : weapon.range * 1.3;
    const hit = rayEntity(origin, dir, playerBox);
    let t = limit;
    if (hit && hit.t < limit && !p.dead) {
      t = hit.t;
      damage += weapon.damage;
    } else if (block) {
      game.emit('impact', {
        x: origin.x + dir.x * t, y: origin.y + dir.y * t, z: origin.z + dir.z * t,
        kind: 'block', block: block.id, nx: block.nx, ny: block.ny, nz: block.nz,
      });
    }
    ends.push({ x: origin.x + dir.x * t, y: origin.y + dir.y * t, z: origin.z + dir.z * t });
  }
  const gun = ITEMS[weapon.item];
  game.emit('shot', { by: e.id, weapon: gun?.sound || 'pistol', gun: weapon.item, origin, ends });
  e.recoil = 1;
  if (damage > 0) game.damagePlayer(damage * game.difficultyInfo().damage, { from: e, type: 'bullet' });
}

export function throwGrenade(game, origin, velocity, owner = 'player', fuse = 2.1) {
  game.projectiles.push({
    id: game.nextId(),
    kind: 'grenade',
    owner,
    x: origin.x, y: origin.y, z: origin.z,
    vx: velocity.x, vy: velocity.y, vz: velocity.z,
    fuse,
    spin: 0,
  });
  game.emit('throw', { x: origin.x, y: origin.y, z: origin.z });
}

export function updateProjectiles(game, dt) {
  for (const g of game.projectiles) {
    if (g.kind === 'rocket') {
      updateRocket(game, g, dt);
      continue;
    }
    g.fuse -= dt;
    g.spin += dt * 9;
    g.vy -= 22 * dt;
    const next = { x: g.x + g.vx * dt, y: g.y + g.vy * dt, z: g.z + g.vz * dt };
    for (const axis of ['x', 'y', 'z']) {
      const probe = { x: g.x, y: g.y, z: g.z };
      probe[axis] = next[axis];
      if (game.world.isSolid(Math.floor(probe.x), Math.floor(probe.y), Math.floor(probe.z))) {
        const v = `v${axis}`;
        if (Math.abs(g[v]) > 2) game.emit('bounce', { x: g.x, y: g.y, z: g.z });
        g[v] = -g[v] * 0.35;
        g.vx *= 0.75;
        g.vz *= 0.75;
      } else {
        g[axis] = next[axis];
      }
    }
    if (g.fuse <= 0) {
      g.done = true;
      explode(game, g.x, g.y + 0.2, g.z, { radius: 3.8, damage: 40, power: 1.6, owner: g.owner });
    }
  }
  game.projectiles = game.projectiles.filter((g) => !g.done);
}

export function updateFuses(game, dt) {
  const due = [];
  for (const fuse of game.fuses) {
    fuse.t -= dt;
    if (fuse.t <= 0) due.push(fuse);
  }
  if (!due.length) return;
  game.fuses = game.fuses.filter((f) => f.t > 0);
  for (const fuse of due) {
    if (game.world.get(fuse.x, fuse.y, fuse.z) !== B.dynamite) continue;
    game.setBlock(fuse.x, fuse.y, fuse.z, B.air);
    explode(game, fuse.x + 0.5, fuse.y + 0.5, fuse.z + 0.5, { radius: 4.4, damage: 48, power: 6, owner: 'dynamite' });
  }
}

// Разрушает блоки со стойкостью до power, ранит всех в радиусе.
export function explode(game, x, y, z, { radius, damage, power, owner = 'player' }) {
  const world = game.world;
  const destroyed = [];
  const chain = [];
  const r = Math.ceil(radius);
  let x0 = Infinity;
  let z0 = Infinity;
  let x1 = -Infinity;
  let z1 = -Infinity;
  for (let by = Math.floor(y) - r; by <= Math.floor(y) + r; by++) {
    for (let bz = Math.floor(z) - r; bz <= Math.floor(z) + r; bz++) {
      for (let bx = Math.floor(x) - r; bx <= Math.floor(x) + r; bx++) {
        if (!world.inside(bx, by, bz)) continue;
        const d = Math.hypot(bx + 0.5 - x, by + 0.5 - y, bz + 0.5 - z);
        if (d > radius) continue;
        const id = world.get(bx, by, bz);
        if (id === B.air || id === B.water) continue;
        if (id === B.dynamite) {
          game.lightFuse(bx, by, bz, 0.15 + game.random.next() * 0.25);
          continue;
        }
        const info = BLOCKS[id];
        const strength = power * (1.15 - (d / radius) * 0.45);
        if (info.blast > strength) continue;
        world.set(bx, by, bz, B.air);
        if (id === B.chest) game.explodeChest(bx, by, bz);
        else if (info.explosive) chain.push([bx, by, bz, info.explosive]);
        destroyed.push([bx, by, bz, id]);
        x0 = Math.min(x0, bx); x1 = Math.max(x1, bx);
        z0 = Math.min(z0, bz); z1 = Math.max(z1, bz);
        if (info.drop && game.random.chance(0.22)) game.dropItem(info.drop, 1, bx + 0.5, by + 0.4, bz + 0.5);
      }
    }
  }
  // Растения и факелы без опоры.
  for (const [bx, by, bz] of destroyed) {
    const above = BLOCKS[world.get(bx, by + 1, bz)];
    if (above.shape === 'cross' || above.shape === 'torch') world.set(bx, by + 1, bz, B.air);
  }
  if (destroyed.length) {
    const dirty = relight(world, x0, z0, x1, z1);
    for (const [bx, , bz] of destroyed) markChunks(dirty, bx, bz);
    game.emit('chunks', { keys: [...dirty] });
  }
  // Цепная детонация ёмкостей с топливом и прочих взрывоопасных блоков.
  for (const [bx, by, bz, ex] of chain) {
    explode(game, bx + 0.5, by + 0.5, bz + 0.5, { radius: ex.radius, damage: ex.damage, power: ex.power, owner });
  }
  const hurt = (target, height) => {
    const tx = target.x;
    const ty = target.y + height / 2;
    const tz = target.z;
    const d = Math.hypot(tx - x, ty - y, tz - z);
    if (d > radius + 1) return 0;
    let amount = damage * (1 - d / (radius + 1.2));
    if (!world.lineOfSight(x, y, z, tx, ty, tz)) amount *= 0.3;
    const push = (1 - d / (radius + 1.2)) * 7;
    target.vx += ((tx - x) / (d || 1)) * push;
    target.vz += ((tz - z) / (d || 1)) * push;
    target.vy += push * 0.6;
    return amount;
  };
  for (const e of game.entities) {
    if (e.dead || e.kind === 'npc') continue;
    const amount = hurt(e, e.height);
    if (amount > 0.5) game.damageEntity(e, amount, { source: owner === 'enemy' ? 'enemy' : 'player', explosion: true });
  }
  if (!game.player.dead) {
    const amount = hurt(game.player, 1.8);
    if (amount > 0.5) {
      const scale = owner === 'enemy' ? game.difficultyInfo().damage : 0.55;
      game.damagePlayer(amount * scale * 0.5, { type: 'explosion' });
    }
  }
  game.emit('explosion', { x, y, z, radius, destroyed });
  game.noise(x, y, z, 45);
  game.story?.handle('explosion', { x, y, z, destroyed });
}
