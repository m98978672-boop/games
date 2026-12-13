/* ============================================================
   ИЗОСИТИ — трафик: агенты на дорожном графе города
   ------------------------------------------------------------
   Каждая машина едет по своей полосе (правостороннее движение),
   на перекрёстках выбирает направление, останавливается на
   красный свет и держит дистанцию до машины впереди.

   Дорожный граф: перекрёстки (i, j), рёбра между соседними.
   Полоса смещена вправо от оси дороги на LANE.
   ============================================================ */

import * as THREE from '../vendor/three.module.js';
import { buildVehicle, VEHICLE_KINDS, glowMats } from './models.js?v=rural-network-2';
import { BLOCKS, PITCH } from './city.js?v=rural-network-2';
import { ROAD_TYPES } from './road-rules.js?v=rural-network-2';
import { STOP_LINE_OFFSET } from './signals.js?v=rural-network-2';

export const TRAFFIC_PROFILES = {
  mixed: ['sedan', 'sedan', 'hatch', 'taxi', 'sport', 'van', 'bus', 'box', 'semi', 'pickup', 'dump', 'tanker', 'police', 'fire'],
  cars: ['sedan', 'hatch', 'taxi', 'sport', 'van', 'bus'],
  freight: ['box', 'semi', 'pickup', 'dump', 'tanker'],
  services: ['police', 'fire', 'bus', 'van'],
};

const LANE = 1.7;          // смещение полосы от оси дороги
const EDGE_LEN = PITCH;       // длина ребра = шаг решётки (BLOCK + ROAD)

function angleLerp(a, b, maxStep) {
  let d = b - a;
  while (d > Math.PI) d -= Math.PI * 2;
  while (d < -Math.PI) d += Math.PI * 2;
  return a + THREE.MathUtils.clamp(d, -maxStep, maxStep);
}

export class Traffic {
  constructor(city, scene, rng) {
    this.city = city;
    this.scene = scene;
    this.rng = rng;
    this.vehicles = [];
    this.target = 24;
    this.profile = 'mixed';
    this.time = 0;
    /* сетка перекрёстков для быстрого доступа */
    this.grid = [];
    for (let i = 0; i <= BLOCKS; i++) {
      this.grid.push([]);
      for (let j = 0; j <= BLOCKS; j++) {
        const inter = city.intersections.find((x) => x.i === i && x.j === j);
        this.grid[i].push(inter);
      }
    }
  }

  count() { return this.vehicles.length; }

  setTarget(n) { this.target = THREE.MathUtils.clamp(Math.round(n), 0, 64); }

  setProfile(profile, reset = false) {
    this.profile = Object.hasOwn(TRAFFIC_PROFILES, profile) ? profile : 'mixed';
    if (reset) while (this.vehicles.length) this.remove(this.vehicles[this.vehicles.length - 1]);
  }

  /* Точки полосы ребра from→to (две точки: у перекрёстков) */
  lanePoints(from, to) {
    const dx = Math.sign(to.x - from.x), dz = Math.sign(to.z - from.z);
    /* право = forward × up */
    const rx = dz === 0 ? 0 : -dz;
    const rz = dx === 0 ? 0 : dx;
    /* для ребра вдоль X: forward=(dx,0,0), right=(0,0,dx) */
    const right = dx !== 0 ? [0, dx] : [-dz, 0];
    void rx; void rz;
    return [
      new THREE.Vector3(from.x + right[0] * LANE, 0, from.z + right[1] * LANE),
      new THREE.Vector3(to.x + right[0] * LANE, 0, to.z + right[1] * LANE),
    ];
  }

  axisOf(from, to) { return from.x !== to.x ? 'EW' : 'NS'; }

  randomKind() {
    const kinds = TRAFFIC_PROFILES[this.profile];
    return kinds[Math.floor(this.rng.next() * kinds.length)];
  }

  spawn(kind) {
    const rng = this.rng;
    for (let attempt = 0; attempt < 12; attempt++) {
      const i = Math.floor(rng.next() * BLOCKS);
      const j = Math.floor(rng.next() * BLOCKS);
      const horizontal = rng.next() < 0.5;
      const from = this.grid[i][j];
      const to = horizontal ? this.grid[i + 1][j] : this.grid[i][j + 1];
      const flip = rng.next() < 0.5;
      const a = flip ? to : from;
      const b = flip ? from : to;
      const pts = this.lanePoints(a, b);
      const t = 0.15 + rng.next() * 0.5;
      const pos = pts[0].clone().lerp(pts[1], t);
      /* не спавним вплотную к другой машине */
      if (this.vehicles.some((v) => v.pos.distanceTo(pos) < 7)) continue;

      let kindName = kind;
      if (!kindName || kindName === 'any') kindName = this.randomKind();
      else if (kindName === 'car' || kindName === 'truck') {
        const kinds = Object.keys(VEHICLE_KINDS).filter(k => VEHICLE_KINDS[k].category === kindName);
        kindName = kinds[Math.floor(rng.next() * kinds.length)];
      }
      const v = buildVehicle(kindName, rng);
      v.group.position.copy(pos);
      const heading = Math.atan2(pts[1].z - pts[0].z, pts[1].x - pts[0].x);
      v.group.rotation.y = -heading;
      this.scene.add(v.group);
      const agent = {
        v, pos, heading, speed: 0, traveled: t * EDGE_LEN,
        from: a, to: b, path: pts, pathIdx: 1,
        axis: this.axisOf(a, b), maxSpeed: v.maxSpeed * (0.75 + rng.next() * 0.45),
      };
      this.vehicles.push(agent);
      return agent;
    }
    return null;
  }

  remove(agent) {
    this.scene.remove(agent.v.group);
    const idx = this.vehicles.indexOf(agent);
    if (idx >= 0) this.vehicles.splice(idx, 1);
  }

  /* Спавн на ближайшем к точке (x, z) ребре дороги */
  spawnNear(x, z, category) {
    const rng = this.rng;
    let best = null, bestD = Infinity;
    for (let i = 0; i < BLOCKS; i++) {
      for (let j = 0; j < BLOCKS; j++) {
        for (const [a, b] of [[this.grid[i][j], this.grid[i + 1][j]], [this.grid[i][j], this.grid[i][j + 1]]]) {
          const mx = (a.x + b.x) / 2, mz = (a.z + b.z) / 2;
          const d = Math.hypot(mx - x, mz - z);
          if (d < bestD) { bestD = d; best = { a, b }; }
        }
      }
    }
    if (!best || bestD > 18) return null;
    const flip = rng.next() < 0.5;
    const a = flip ? best.b : best.a;
    const b = flip ? best.a : best.b;
    const pts = this.lanePoints(a, b);
    const t = 0.3 + rng.next() * 0.4;
    const pos = pts[0].clone().lerp(pts[1], t);
    if (this.vehicles.some((v) => v.pos.distanceTo(pos) < 7)) return null;
    const kinds = Object.keys(VEHICLE_KINDS).filter((k) => !category || VEHICLE_KINDS[k].category === category);
    const kindName = kinds[Math.floor(rng.next() * kinds.length)];
    const v = buildVehicle(kindName, rng);
    v.group.position.copy(pos);
    const heading = Math.atan2(pts[1].z - pts[0].z, pts[1].x - pts[0].x);
    v.group.rotation.y = -heading;
    this.scene.add(v.group);
    const agent = {
      v, pos, heading, speed: 0, traveled: t * EDGE_LEN,
      from: a, to: b, path: pts, pathIdx: 1,
      axis: this.axisOf(a, b), maxSpeed: v.maxSpeed * (0.75 + rng.next() * 0.45),
    };
    this.vehicles.push(agent);
    return agent;
  }

  /* Выбор следующего ребра на перекрёстке */
  nextEdge(agent) {
    const rng = this.rng;
    const at = agent.to;
    const options = [];
    const cand = [
      { node: this.grid[at.i + 1]?.[at.j], w: 0.3 },
      { node: this.grid[at.i - 1]?.[at.j], w: 0.3 },
      { node: this.grid[at.i]?.[at.j + 1], w: 0.3 },
      { node: this.grid[at.i]?.[at.j - 1], w: 0.3 },
    ];
    for (const c of cand) {
      if (!c.node) continue;
      if (c.node === agent.from) continue; /* без разворота */
      /* прямо — чаще */
      const straight = (c.node.x - at.x) === (at.x - agent.from.x) && (c.node.z - at.z) === (at.z - agent.from.z);
      options.push({ node: c.node, w: straight ? 0.55 : 0.22 });
    }
    if (!options.length) return false;
    /* на границе города машина может уехать */
    const onBorder = at.i === 0 || at.j === 0 || at.i === BLOCKS || at.j === BLOCKS;
    if (onBorder && rng.next() < 0.55) return false;
    const sum = options.reduce((s, o) => s + o.w, 0);
    let r = rng.next() * sum;
    let chosen = options[0].node;
    for (const o of options) { r -= o.w; if (r <= 0) { chosen = o.node; break; } }
    agent.from = at;
    agent.to = chosen;
    agent.path = this.lanePoints(at, chosen);
    agent.pathIdx = 1;
    agent.traveled = 0;
    agent.axis = this.axisOf(at, chosen);
    agent.enteredSignal = undefined;
    return true;
  }

  update(dt) {
    this.time += dt;
    /* поддержание численности */
    if (this.vehicles.length < this.target) this.spawn();
    else if (this.vehicles.length > this.target) this.remove(this.vehicles[this.vehicles.length - 1]);

    const flash = Math.floor(this.time * 3.5) % 2 === 0;
    for (let idx = this.vehicles.length - 1; idx >= 0; idx--) {
      const a = this.vehicles[idx];
      this.updateAgent(a, dt);
      /* мигалки полиции/пожарных */
      if (a.v.lightbar) {
        a.v.lightbar.red.material.emissiveIntensity = flash ? 2.6 : 0.25;
        a.v.lightbar.blue.material.emissiveIntensity = flash ? 0.25 : 2.6;
      }
    }
  }

  updateAgent(a, dt) {
    /* доехали до конца ребра — выбираем следующее */
    if (a.pathIdx >= a.path.length) {
      if (!this.nextEdge(a)) { this.remove(a); return; }
    }
    const target = a.path[a.pathIdx];
    const dx = target.x - a.pos.x, dz = target.z - a.pos.z;
    const dist = Math.hypot(dx, dz);
    if (dist < 1.1) { a.pathIdx++; return; }

    const desired = Math.atan2(dz, dx);
    const prevHeading = a.heading;
    a.heading = angleLerp(a.heading, desired, 2.4 * dt);
    const steer = THREE.MathUtils.clamp((a.heading - prevHeading) / Math.max(dt, 1e-4) * 0.12, -0.5, 0.5);

    /* --- желаемая скорость --- */
    let want = Math.min(a.maxSpeed, ROAD_TYPES[this.city.roadTypeAt(a.pos.x, a.pos.z)].limit);
    // Увидев конус на своей полосе, водитель замедляется.
    for (const h of this.city.hazards) {
      const dx = h.x - a.pos.x, dz = h.z - a.pos.z;
      const ahead = dx * Math.cos(a.heading) + dz * Math.sin(a.heading);
      const side = Math.abs(-dx * Math.sin(a.heading) + dz * Math.cos(a.heading));
      if (ahead > 0 && ahead < 9 && side < 2) want = Math.min(want, 2.5);
    }

    /* светофор: стоп-линия перед перекрёстком */
    const far = a.to;
    let stopGap = Infinity, projection = 1, red = false;
    if (far.lights && far.lights.length) {
      const horizontal = a.axis === 'EW';
      const sign = Math.sign(horizontal ? far.x - a.from.x : far.z - a.from.z);
      stopGap = (horizontal ? far.x - a.pos.x : far.z - a.pos.z) * sign - STOP_LINE_OFFSET - a.v.length / 2 - 0.15;
      projection = (horizontal ? dx : dz) / dist * sign;
      // При появлении внутри перекрёстка не откатываем машину назад.
      if (a.enteredSignal === undefined) a.enteredSignal = stopGap < 0;
      red = far.phase !== a.axis && !a.enteredSignal;
      if (red) want = Math.min(want, Math.sqrt(18 * Math.max(0, stopGap)));
    }

    /* дистанция до машины впереди */
    const fx = Math.cos(a.heading), fz = Math.sin(a.heading);
    for (const o of this.vehicles) {
      if (o === a) continue;
      const rx = o.pos.x - a.pos.x, rz = o.pos.z - a.pos.z;
      const d = Math.hypot(rx, rz);
      if (d > 10 || d < 1e-4) continue;
      const dot = (rx * fx + rz * fz) / d;
      if (dot > 0.8) {
        const gap = a.v.length / 2 + o.v.length / 2 + 1.4;
        if (d < gap + 3.5) want = Math.min(want, Math.max(0, (d - gap) * 1.6));
      }
    }

    /* разгон/торможение */
    const accel = want > a.speed ? 3.5 : 9;
    a.speed += THREE.MathUtils.clamp(want - a.speed, -accel * dt, accel * dt);
    a.speed = Math.max(0, a.speed);

    let travel = Math.min(dist, a.speed * dt);
    if (red && projection > 0) {
      travel = Math.min(travel, Math.max(0, stopGap) / projection);
      if (stopGap - travel * projection < 0.001) a.speed = 0;
    } else if (Number.isFinite(stopGap) && projection > 0 && stopGap - travel * projection <= 0) a.enteredSignal = true;
    a.pos.x += dx / dist * travel;
    a.pos.z += dz / dist * travel;
    a.traveled += travel;

    /* применяем к модели */
    a.v.group.position.set(a.pos.x, 0, a.pos.z);
    a.v.group.rotation.y = -a.heading;
    for (const w of a.v.wheels) {
      w.mesh.rotation.z -= (a.speed / w.r) * dt;
      if (w.steer) w.mesh.rotation.y = steer;
    }
  }
}

/* Ночной режим: фары ярче, мигалки активнее */
export function setVehicleNight(night) {
  glowMats.headlight.emissiveIntensity = night ? 2.4 : 0.25;
  glowMats.taillight.emissiveIntensity = night ? 1.8 : 0.5;
  glowMats.lamp.emissiveIntensity = night ? 2.6 : 0.15;
}

// Редкий двусторонний поток на междугородней трассе.
export class HighwayTraffic {
  constructor(city, scene, rng) {
    this.city = city; this.scene = scene; this.rng = rng;
    this.vehicles = []; this.profile = 'mixed'; this.target = 0;
  }
  count() { return this.vehicles.length; }
  setTarget(n) { this.target = Math.min(10, Math.max(0, Math.round(Number(n) / 4))); }
  setProfile(profile, reset = false) {
    this.profile = Object.hasOwn(TRAFFIC_PROFILES, profile) ? profile : 'mixed';
    if (reset) while (this.vehicles.length) this.remove(this.vehicles[0]);
  }
  spawn(category, x) {
    const rng = this.rng, direction = rng.next() < 0.5 ? -1 : 1;
    const px = Number.isFinite(x) ? x : (rng.next() - 0.5) * (this.city.size || 220);
    const z = this.city.roadZ[0] + direction * 2.3;
    const player = this.getPlayer?.();
    if (player && Math.hypot(player.x - px, player.z - z) < 18) return null;
    if (this.vehicles.some(a => Math.hypot(a.pos.x - px, a.pos.z - z) < 12)) return null;
    let kinds = TRAFFIC_PROFILES[this.profile];
    if (category === 'car' || category === 'truck') kinds = Object.keys(VEHICLE_KINDS).filter(k => VEHICLE_KINDS[k].category === category);
    const v = buildVehicle(kinds[Math.floor(rng.next() * kinds.length)], rng);
    const pos = new THREE.Vector3(px, 0, z), heading = direction > 0 ? 0 : Math.PI;
    v.group.position.copy(pos); v.group.rotation.y = -heading; this.scene.add(v.group);
    const agent = { v, pos, heading, speed: Math.min(ROAD_TYPES.highway.limit, v.maxSpeed), direction };
    this.vehicles.push(agent); return agent;
  }
  spawnNear(x, z, category) {
    return this.city.onRoad(x, z) ? this.spawn(category, x) : null;
  }
  remove(agent) {
    this.scene.remove(agent.v.group);
    const i = this.vehicles.indexOf(agent); if (i >= 0) this.vehicles.splice(i, 1);
  }
  clearNear(x, z) {
    for (const a of [...this.vehicles]) if (Math.hypot(a.pos.x - x, a.pos.z - z) < 18) this.remove(a);
  }
  update(dt) {
    if (this.vehicles.length < this.target) this.spawn();
    else if (this.vehicles.length > this.target) this.remove(this.vehicles[0]);
    for (const a of this.vehicles) {
      const limit = ROAD_TYPES[this.city.roadTypeAt(a.pos.x, a.pos.z)].limit;
      let speed = Math.min(a.v.maxSpeed, limit);
      for (const other of this.vehicles) {
        const gap = (other.pos.x - a.pos.x) * a.direction;
        if (other !== a && other.direction === a.direction && gap > 0 && gap < 12) speed = Math.min(speed, Math.max(0, (gap - 6) * 1.5));
      }
      a.speed = speed; a.pos.x += a.direction * speed * dt;
      const half = (this.city.size || 238) / 2;
      if (a.pos.x > half + 5 || a.pos.x < -half - 5) {
        const nextX = a.pos.x > 0 ? -half - 5 : half + 5;
        const player = this.getPlayer?.();
        if (player && Math.hypot(player.x - nextX, player.z - a.pos.z) < 18) { this.remove(a); continue; }
        a.pos.x = nextX;
      }
      a.v.group.position.copy(a.pos);
      for (const wheel of a.v.wheels) wheel.mesh.rotation.z -= speed / wheel.r * dt;
    }
  }
}
