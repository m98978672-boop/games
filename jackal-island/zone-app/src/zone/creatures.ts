import * as THREE from "three";
import { faceBoxes } from "@/game/characters";
import { b as px, buildVoxelGeometry, type Box, type V3 } from "@/game/voxel";
import { mulberry32 } from "@/game/textures";
import { G } from "./builder";
import { B, COLLIDE } from "./blocks";
import type { Voxels } from "./voxels";
import { ModelCollision, type CollisionBody } from "./collision";

/** one mob pixel in blocks: a 32-pixel zombie is 1.9 blocks tall */
const UNIT = 1 / 16.8;
const UP = new THREE.Vector3(0, 1, 0);

export type Species = "zombie" | "liquidator" | "wolf" | "horse" | "guard";

interface Part {
  boxes: Box[];
  /** joint the part swings around, in pixels */
  pivot: V3;
  /** swing amplitude and phase; `bob` parts nod instead */
  swing?: number;
  phase?: number;
  /** part rotates into the weapon-aim pose while the mob is aiming (`aim`) */
  aim?: boolean;
}

interface SpeciesInfo {
  parts: Part[];
  hp: number;
  speed: number;
  height: number;
  radius: number;
  hostile: boolean;
  /** damage per bite */
  bite: number;
  colors: string[];
  /** стрелок: стража открывает ответный огонь после обстрела (как бандиты-автоматчики в классике) */
  gun?: GunInfo;
}

interface GunInfo {
  /** урон за попадание (из 20 HP игрока) */
  damage: number;
  /** пауза между очередями */
  cooldown: number;
  /** дальность effective fire */
  range: number;
  /** разброс в радианах (±) */
  spread: number;
  /** выстрелов в очереди */
  burst: number;
  /** пауза между выстрелами очереди */
  gap: number;
  /** задержка первой очереди после обстрела */
  reaction: number;
}

/** одиночный выстрел стражи по игроку: трассер уходит из from в to, damage > 0 при попадании */
export interface Shot {
  from: THREE.Vector3;
  to: THREE.Vector3;
  damage: number;
  /** казнь в голову после окрика «Прекрати огонь!» */
  exec?: boolean;
}

/** Сколько стражников могут вести огонь одновременно — как «shooters» на «Нормальном» в классике. */
export const MAX_SHOOTERS = 3;

/** Угол подъёма правой руки со стволом на прицеле, радиан. */
const AIM_ANGLE = 1.45;

/** Урон казни в голову — смертелен (MAX_HP игрока = 20). */
const EXEC_DAMAGE = 20;
/** Если игрок не строял столько секунд после окрика — это «прекратил огонь». */
const EXEC_SHOT_AGE = 1.5;

const humanoid = (o: { skin: string; shirt: string; pants: string; face: string[]; palette: Record<string, string>; reach?: boolean; rifle?: boolean; extra?: Box[]; headExtra?: Box[] }): Part[] => [
  { boxes: [px(-2, 12, 4, 12, 8, o.shirt), px(-2.05, 12, 4.1, 1.4, 8.1, "#2b2722"), ...(o.extra ?? [])], pivot: [0, 12, 0] },
  { boxes: [px(-4, 24, 8, 8, 8, o.skin), ...faceBoxes(o.face, o.palette, 24), ...(o.headExtra ?? [])], pivot: [0, 24, 0], swing: 0.06, phase: 0.5 },
  { boxes: [px(-2, 0, 4, 12, 3.9, o.pants, 2)], pivot: [0, 12, 2], swing: 0.65, phase: 0 },
  { boxes: [px(-2, 0, 4, 12, 3.9, o.pants, -2)], pivot: [0, 12, -2], swing: 0.65, phase: Math.PI },
  ...[5.8, -5.8].map((z, i): Part => {
    const part: Part = o.reach
      ? { boxes: [px(-1.5, 20.2, 5, 3.4, 3.4, o.shirt, z), px(3.5, 20.3, 8.5, 3.2, 3.2, o.skin, z)], pivot: [0, 22, z], swing: 0.1, phase: i * 2 }
      : { boxes: [px(-1.7, 17, 3.4, 7, 3.4, o.shirt, z), px(-1.6, 12, 3.2, 5, 3.2, o.skin, z)], pivot: [0, 23, z], swing: 0.5, phase: i ? 0 : Math.PI };
    if (o.rifle && i === 0) {
      // Автомат в правой руке: в покое ствол опущен вдоль ноги, прицеливание
      // поднимает руку вперёд (part.aim), и ствол оказывается у трассера.
      part.boxes = [
        ...part.boxes,
        px(-0.7, 6, 1.4, 11.5, 1.5, "#2b2c2e", 6.6),
        px(-0.75, 15.5, 1.5, 3.5, 1.7, "#8a4a24", 6.6),
        px(-3, 12.5, 2.3, 3, 1.5, "#3f4348", 6.6),
      ];
      part.aim = true;
    }
    return part;
  }),
];

const quadruped = (body: Box[], head: Box[], neck: V3, leg: { x: number; z: number; h: number; w: number; color: string }, tail: Box[], tailPivot: V3): Part[] => [
  { boxes: body, pivot: [0, leg.h, 0] },
  { boxes: head, pivot: neck, swing: 0.12, phase: 1 },
  { boxes: tail, pivot: tailPivot, swing: 0.2, phase: 2 },
  ...[
    [leg.x, leg.z, 0],
    [leg.x, -leg.z, Math.PI],
    [-leg.x, leg.z, Math.PI],
    [-leg.x, -leg.z, 0],
  ].map(([x, z, phase]): Part => ({ boxes: [px(x - leg.w / 2, 0, leg.w, leg.h, leg.w, leg.color, z)], pivot: [x, leg.h, z], swing: 0.6, phase })),
];

const INFO: Record<Species, SpeciesInfo> = {
  zombie: {
    parts: humanoid({
      skin: "#5d8f4c",
      shirt: "#5c5148",
      pants: "#3c4152",
      face: ["GGGGGGGG", "GGGGGGGG", "SSSSSSSS", "SSSSSSSS", "SKKSSKKS", "SSSNNSSS", "SSMMMMSS", "SSSSSSSS"],
      palette: { G: "#3f6a33", K: "#151a12", N: "#4a7a3c", M: "#34542a" },
      reach: true,
      extra: [px(1.95, 14, 0.2, 6, 3, "#6b2a22", 1.5)],
    }),
    hp: 20,
    speed: 1.5,
    height: 1.9,
    radius: 0.42,
    hostile: true,
    bite: 3,
    colors: ["#5d8f4c", "#5c5148", "#3c4152"],
  },
  liquidator: {
    parts: humanoid({
      skin: "#d8d2ba",
      shirt: "#d8d2ba",
      pants: "#c8c2aa",
      face: ["SSSSSSSS", "SGGGGGGS", "GKKGGKKG", "GKLGGKLG", "GGGNNGGG", "GGNNNNGG", "SGNRRNGS", "SSGNNGSS"],
      palette: { G: "#4d5140", K: "#1b2420", L: "#8fe06a", N: "#30342a", R: "#7a7d70" },
      reach: true,
      extra: [px(1.9, 17, 1.2, 4, 3, "#e0b21c"), px(-3.6, 14, 1.8, 8, 5, "#5a5f4a")],
    }),
    hp: 26,
    speed: 1.2,
    height: 1.95,
    radius: 0.42,
    hostile: true,
    bite: 4,
    colors: ["#d8d2ba", "#4d5140", "#8fe06a"],
  },
  guard: {
    parts: humanoid({
      skin: "#b07f5b",
      shirt: "#5a693c",
      pants: "#4c5834",
      face: ["HHHHHHHH", "HHHHHHHH", "HHHHHHHH", "SSSSSSSS", "SWESSEWS", "SSSNNSSS", "SSSMMSSS", "SSSSSSSS"],
      palette: { H: "#4f5d2e", W: "#f4f4f4", E: "#2f2f2f", N: "#8d5b3e", M: "#6b3f2e" },
      // Разгрузка и подсумок на ремне; автомат — в правой руке (rifle ниже):
      // в покое ствол опущен, при ответном огне стражник поднимает его.
      extra: [px(-2.6, 15, 5.2, 7.4, 8.3, "#3f4a2a"), px(2.1, 11.8, 2.2, 2.8, 2.6, "#4f5d2e", 2.6)],
      rifle: true,
      headExtra: [
        // A real helmet/cap volume: the old mob only painted the front of a
        // bare skin cube, leaving the top and sides looking bald.
        px(-4.4, 32, 8.8, 0.8, 8.8, "#3f4a2a"),
        px(-4.6, 27.5, 0.8, 4.5, 8.4, "#4f5d2e"),
        px(-4.4, 28, 8.8, 4, 0.8, "#4f5d2e", 4.2),
        px(-4.4, 28, 8.8, 4, 0.8, "#4f5d2e", -4.2),
        px(4.1, 30.5, 1, 1.5, 9, "#55632f"),
        px(4.65, 29.8, 0.45, 0.6, 8.4, "#2b2c2e"),
      ],
    }),
    hp: 40,
    speed: 0.9,
    height: 2,
    radius: 0.42,
    hostile: false,
    bite: 0,
    colors: ["#5a693c", "#4c5834", "#b07f5b"],
    gun: { damage: 4, cooldown: 1.5, range: 26, spread: 0.07, burst: 3, gap: 0.14, reaction: 0.85 },
  },
  wolf: {
    parts: quadruped(
      [px(-7, 7, 9, 6, 6, "#77736c"), px(1, 6.5, 6, 7.4, 7.4, "#8b867d")],
      [px(6, 9, 5, 5, 6, "#8b867d"), px(11, 9, 3.6, 2.6, 3, "#6a665f"), px(6.6, 14, 1.4, 2, 1.6, "#5d5952", 2), px(6.6, 14, 1.4, 2, 1.6, "#5d5952", -2), px(11, 12, 0.2, 1, 1.2, "#ffd23a", 1.8), px(11, 12, 0.2, 1, 1.2, "#ffd23a", -1.8)],
      [6, 11, 0],
      { x: 4.6, z: 1.9, h: 7, w: 2, color: "#6a665f" },
      [px(-14, 9.4, 7.4, 2, 2, "#6a665f")],
      [-7, 10.4, 0],
    ),
    hp: 12,
    speed: 3.4,
    height: 1,
    radius: 0.5,
    hostile: true,
    bite: 2,
    colors: ["#77736c", "#8b867d", "#7a2a22"],
  },
  horse: {
    parts: quadruped(
      [px(-11, 14, 22, 9, 9, "#b98c52"), px(-11, 13.4, 22, 3, 8.4, "#d6b684")],
      [px(8, 19, 5, 11, 5, "#b98c52"), px(9, 27, 11, 5.4, 5, "#c39a60"), px(17, 26.4, 4, 4.4, 5.2, "#e0cfae"), px(7, 21, 2.4, 12, 2, "#3a2c20"), px(10, 32, 1.4, 2.4, 1.4, "#b98c52", 1.6), px(10, 32, 1.4, 2.4, 1.4, "#b98c52", -1.6), px(16, 30, 0.4, 1, 5.3, "#1d1712")],
      [10, 21, 0],
      { x: 8.6, z: 2.8, h: 14, w: 3, color: "#5a4128" },
      [px(-13, 9, 2, 12, 2.4, "#3a2c20")],
      [-11, 21, 0],
    ),
    hp: 30,
    speed: 1.5,
    height: 1.9,
    radius: 0.7,
    hostile: false,
    bite: 0,
    colors: ["#b98c52", "#3a2c20", "#d6b684"],
  },
};

export const SPAWN_RULES = Object.freeze({
  /** Every home has a fixed population; a dead mob returns after this delay. */
  respawnDelay: 18,
  /** The initial population is exactly the sum of HOMES counts (63 mobs). */
  initialPopulation: 63,
} as const);

export const HOMES: [Species, number, number, number, number][] = [
  // species, x, z, wandering radius, count
  ["zombie", 110, 94, 22, 5],
  ["zombie", 52, 52, 12, 3],
  ["zombie", 104, 42, 14, 3],
  ["zombie", 150, 108, 20, 3],
  ["zombie", 60, 146, 22, 3],
  ["zombie", 240, 326, 26, 4],
  ["zombie", 44, 170, 14, 2],
  ["liquidator", 226, 178, 24, 5],
  ["liquidator", 300, 178, 28, 3],
  ["liquidator", 262, 160, 26, 3],
  ["liquidator", 138, 212, 20, 4],
  ["wolf", 130, 232, 18, 3],
  ["wolf", 50, 236, 24, 4],
  ["wolf", 300, 30, 40, 4],
  ["horse", 150, 330, 26, 5],
  ["horse", 334, 356, 26, 3],
  ["guard", 190, 372, 5, 2],
  ["guard", 204, 352, 6, 2],
  ["guard", 88, 288, 20, 2],
];

export class Creature implements CollisionBody {
  pos = new THREE.Vector3();
  yaw = 0;
  hp: number;
  dead = 0;
  private hurt = 0;
  private phase = Math.random() * 6;
  private stride = 0;
  private turnIn = 0;
  private wanted = 0;
  private walking = false;
  private lift = 0;
  private cooldown = 0;
  /** стражника обстреляли — он переходит в ответный огонь */
  private angered = false;
  /** задержка до первой очереди после вспышки */
  private reaction = 0;
  /** 0..1 — плавный подъём оружия в прицельную позу (см. Part.aim) */
  private aim = 0;
  /** стражник ещё не отдал окрик «Прекрати огонь!» */
  private warned = false;
  private burstLeft = 0;
  private burstGap = 0;
  readonly info: SpeciesInfo;
  get radius() { return this.info.radius; }
  get height() { return this.info.height; }

  constructor(
    readonly species: Species,
    private home: [number, number, number],
    private world: Voxels,
    private models: ModelCollision,
    rnd: () => number,
  ) {
    this.info = INFO[species];
    this.hp = this.info.hp;
    this.place(rnd);
  }

  private place(rnd: () => number) {
    const [hx, hz, r] = this.home;
    for (let i = 0; i < 40; i++) {
      const a = rnd() * Math.PI * 2;
      const d = Math.sqrt(rnd()) * r;
      const x = hx + Math.cos(a) * d;
      const z = hz + Math.sin(a) * d;
      const y = this.world.floor(x, z, G + 9);
      if (y >= G - 1 && y <= G + 6 && this.free(x, y, z)) {
        this.pos.set(x, y, z);
        break;
      }
      if (i === 39) this.pos.set(hx, this.world.floor(hx, hz), hz);
    }
    this.yaw = this.wanted = rnd() * 6.28;
  }

  private free(x: number, y: number, z: number, ignore: CollisionBody = this) {
    const ix = Math.floor(x);
    const iz = Math.floor(z);
    const r = this.info.radius;
    if (COLLIDE[this.world.get(ix, y, iz)] || COLLIDE[this.world.get(ix, y + 1, iz)]) return false;
    // Check the edges of the body as well as its centre, then use the shared
    // model/creature collision layer.
    for (const [ox, oz] of [[r, 0], [-r, 0], [0, r], [0, -r]]) {
      if (COLLIDE[this.world.get(Math.floor(x + ox), y, Math.floor(z + oz))]) return false;
    }
    return !this.models.hitsCylinder(x, y, z, r, this.info.height, ignore);
  }

  center(out: THREE.Vector3) {
    return out.set(this.pos.x, this.pos.y + this.info.height * 0.55, this.pos.z);
  }

  /** стражник узнал об обстреле (свой выстрел или соседний) */
  anger() {
    if (this.dead || this.angered || !this.info.gun) return;
    this.angered = true;
    this.reaction = this.info.gun.reaction;
    this.warned = true; // окрик «Прекрати огонь!»
  }

  /** отдать окрик (один раз на злобу) — звук играет Zone по позиции стражника */
  takeWarn() {
    if (!this.warned) return false;
    this.warned = false;
    return true;
  }

  /** игрок погиб: стража опускает оружие и возвращается к патрулированию */
  standDown() {
    this.angered = false;
    this.burstLeft = 0;
    this.reaction = 0;
    this.warned = false;
  }

  get isAngered() {
    return this.angered;
  }

  /** сейчас идёт очередь — учитывается в лимите одновременных стрелков */
  get isFiring() {
    return this.burstLeft > 0;
  }

  hit(damage: number, from: THREE.Vector3) {
    if (this.dead) return false;
    this.hp -= damage;
    this.hurt = 0.22;
    this.anger();
    const dx = this.pos.x - from.x;
    const dz = this.pos.z - from.z;
    const d = Math.hypot(dx, dz) || 1;
    this.step((dx / d) * 0.25, (dz / d) * 0.25);
    if (this.hp > 0) return false;
    this.dead = 0.001;
    return true;
  }

  private step(dx: number, dz: number, player: THREE.Vector3 | null = null) {
    const x = this.pos.x + dx;
    const z = this.pos.z + dz;
    if (x < 3 || z < 3 || x > 380 || z > 380) return false;
    const y = this.world.floor(x + Math.sign(dx) * 0.3, z + Math.sign(dz) * 0.3, this.pos.y + 1.2);
    if (y - this.pos.y > 1.05 || this.pos.y - y > 3 || !this.free(x, y, z)) return false;
    if (this.world.get(Math.floor(x), y, Math.floor(z)) === B.water) return false;
    if (player && Math.abs(player.y - y) < 1.6) {
      const px = player.x - x;
      const pz = player.z - z;
      const r = this.info.radius + 0.3;
      if (px * px + pz * pz < r * r) return false;
    }
    this.lift += this.pos.y - y;
    this.pos.set(x, y, z);
    return true;
  }

  /** returns bite damage dealt to the player this frame */
  update(dt: number, player: THREE.Vector3 | null, rnd: () => number, shots: Shot[] = [], budget = { left: 0 }, shotAge = 0) {
    this.hurt = Math.max(0, this.hurt - dt);
    this.cooldown = Math.max(0, this.cooldown - dt);
    this.lift *= Math.exp(-dt * 12);
    if (this.dead) {
      this.dead += dt;
      if (this.dead > SPAWN_RULES.respawnDelay) {
        this.dead = 0;
        this.hp = this.info.hp;
        this.place(rnd);
        this.angered = false;
        this.burstLeft = 0;
        this.reaction = 0;
        this.aim = 0;
      }
      return 0;
    }
    let speed = 0;
    const dx = player ? player.x - this.pos.x : 0;
    const dz = player ? player.z - this.pos.z : 0;
    const d = player ? Math.hypot(dx, dz) : Infinity;
    const gun = this.info.gun;
    const aggro = !!gun && this.angered && player !== null;
    const chase = (this.info.hostile || aggro) && d < (aggro ? gun!.range + 8 : 17) && player !== null && Math.abs(player.y - this.pos.y) < 5;
    // Подъём оружия: стражник целится, пока игрок в зоне обстрела с прямой
    // видимостью — ствол поднимается за ~0.1 с до первой очереди и опускается
    // вне боя. Раньше рука стояла мёртво и выстрел шёл «из тела».
    const aiming =
      aggro && gun !== undefined && player !== null && d <= gun.range && Math.abs(player.y - this.pos.y) < 5 && this.losTo(player);
    this.aim += ((aiming ? 1 : 0) - this.aim) * Math.min(1, dt * (aiming ? 11 : 6));
    if (chase) {
      this.wanted = Math.atan2(-dz, dx);
      if (aggro && gun && player) {
        // Ответный огонь: дойти до зоны обстрела, держать дистанцию,
        // после задержки — очередь из `burst` выстрелов (как «shooters» в классике).
        const inRange = aiming;
        speed = inRange ? 0 : this.info.speed * 1.2;
        if (this.reaction > 0) this.reaction -= dt;
        if (!inRange) this.burstLeft = 0;
        else if (this.reaction <= 0 && this.cooldown === 0 && this.burstLeft === 0 && this.aim > 0.7 && budget.left > 0) {
          budget.left--;
          this.cooldown = gun.cooldown;
          if (shotAge > EXEC_SHOT_AGE) {
            // Игрок «прекратил огонь» после окрика — стражник бьёт в голову.
            this.fire(player, gun, rnd, shots, true);
          } else {
            this.burstLeft = gun.burst;
            this.burstGap = 0;
          }
        }
        if (this.burstLeft > 0 && inRange) {
          this.burstGap -= dt;
          if (this.burstGap <= 0) {
            this.burstGap = gun.gap;
            this.burstLeft--;
            this.fire(player, gun, rnd, shots);
          }
        }
      } else {
        speed = d > 1 ? this.info.speed * 1.9 : 0;
        if (this.info.hostile && d < 1.35 && this.cooldown === 0 && Math.abs(player.y - this.pos.y) < 1.6) {
          this.cooldown = 1.1;
          return this.info.bite;
        }
      }
    } else {
      this.turnIn -= dt;
      if (this.turnIn <= 0) {
        this.turnIn = 2 + rnd() * 5;
        this.walking = rnd() < 0.62;
        const [hx, hz, r] = this.home;
        const away = Math.hypot(this.pos.x - hx, this.pos.z - hz) > r;
        this.wanted = away ? Math.atan2(this.pos.z - hz, hx - this.pos.x) + (rnd() - 0.5) : rnd() * 6.28;
      }
      speed = this.walking ? this.info.speed * 0.55 : 0;
    }
    const turn = Math.atan2(Math.sin(this.wanted - this.yaw), Math.cos(this.wanted - this.yaw));
    this.yaw += turn * Math.min(1, dt * 5);
    if (speed > 0) {
      const sx = Math.cos(this.yaw) * speed * dt;
      const sz = -Math.sin(this.yaw) * speed * dt;
      if (!this.step(sx, sz, player) && !(this.step(sx, 0, player) || this.step(0, sz, player))) this.turnIn = Math.min(this.turnIn, chase ? 1 : 0.1);
    }
    this.stride += ((speed > 0 ? 1 : 0) - this.stride) * Math.min(1, dt * 7);
    this.phase += dt * (2 + speed * 3.4);
    return 0;
  }

  private muzzle(out: THREE.Vector3) {
    // Оружие опущено — дуло чуть впереди груди; ствол поднят (aim → 1) — дуло
    // у конца ствола правой руки, чтобы трассер вылетал из оружия, а не из тела.
    const f = this.aim;
    const fx = Math.cos(this.yaw);
    const fz = -Math.sin(this.yaw);
    const rx = Math.sin(this.yaw);
    const rz = Math.cos(this.yaw);
    const ahead = (1.6 + f * 15.5) * UNIT;
    const side = 6.6 * UNIT * f;
    const h = this.info.height * (0.72 - 0.09 * f);
    return out.set(this.pos.x + fx * ahead + rx * side, this.pos.y + h, this.pos.z + fz * ahead + rz * side);
  }

  /** прямая видимость до игрока: между дулом и целью нет блоков */
  private losTo(player: THREE.Vector3) {
    const from = this.muzzle(new THREE.Vector3());
    const to = new THREE.Vector3(player.x, player.y + 0.9, player.z);
    const delta = to.sub(from);
    const dist = delta.length();
    if (dist < 0.001) return true;
    return !this.world.raycast(from, delta.divideScalar(dist), dist - 0.5);
  }

  /** один выстрел очереди: трассер с разбросом, урон только при прямом попадании.
   * `exec` — казнь после окрика «Прекрати огонь!»: в голову, почти без разброса, смертельно. */
  private fire(player: THREE.Vector3, gun: GunInfo, rnd: () => number, shots: Shot[], exec = false) {
    const from = this.muzzle(new THREE.Vector3());
    const center = new THREE.Vector3(player.x, player.y + (exec ? 1.6 : 0.9), player.z);
    const spread = gun.spread * (exec ? 0.12 : 1);
    const dir = center.clone().sub(from).normalize();
    dir.applyAxisAngle(UP, (rnd() - 0.5) * spread * 2);
    const right = new THREE.Vector3().crossVectors(dir, UP);
    if (right.lengthSq() > 1e-8) dir.applyAxisAngle(right.normalize(), (rnd() - 0.5) * spread * 2);
    dir.normalize();
    const dist = center.distanceTo(from);
    const wall = this.world.raycast(from, dir, dist + 2);
    const wallDist = wall ? wall.dist : Infinity;
    const to = from.clone().addScaledVector(dir, Math.min(wallDist, dist + 40));
    let damage = 0;
    if (wallDist >= dist - 0.4) {
      const perp = center.clone().sub(from).cross(dir).length();
      if (perp < 0.5) {
        damage = exec ? EXEC_DAMAGE : gun.damage;
        to.copy(center);
      }
    }
    shots.push({ from, to, damage, exec });
  }

  write(batch: Batch) {
    batch.push(this.pos, this.yaw, this.lift, this.phase, this.stride, this.aim, this.hurt > 0 || this.dead > 0, this.dead);
  }
}

/** all mobs of one species drawn with a handful of instanced parts */
class Batch {
  private meshes: THREE.InstancedMesh[];
  private n = 0;
  private base = new THREE.Matrix4();
  private local = new THREE.Matrix4();
  private q = new THREE.Quaternion();
  private e = new THREE.Euler(0, 0, 0, "YXZ");
  private one = new THREE.Vector3(1, 1, 1);
  private v = new THREE.Vector3();
  private readonly red = new THREE.Color(1, 0.35, 0.35);
  private readonly white = new THREE.Color(1, 1, 1);

  constructor(
    private info: SpeciesInfo,
    max: number,
    material: THREE.Material,
    group: THREE.Group,
  ) {
    this.meshes = info.parts.map((p) => {
      const mesh = new THREE.InstancedMesh(buildVoxelGeometry(p.boxes, UNIT, p.pivot), material, max);
      mesh.frustumCulled = false;
      for (let i = 0; i < max; i++) mesh.setColorAt(i, this.white);
      group.add(mesh);
      return mesh;
    });
  }

  begin() {
    this.n = 0;
  }

  push(pos: THREE.Vector3, yaw: number, lift: number, phase: number, stride: number, aim: number, hurt: boolean, dead: number) {
    if (dead > 1.1) return;
    const fall = Math.min(1, dead / 0.4);
    this.e.set(fall * fall * 1.5, yaw, 0);
    this.base.compose(this.v.set(pos.x, pos.y + lift, pos.z), this.q.setFromEuler(this.e), this.one);
    this.info.parts.forEach((p, k) => {
      const swing = p.swing ?? 0;
      const idle = k === 1 || swing <= 0.2 ? 1 : 0;
      const swingRot = Math.sin(phase + (p.phase ?? 0)) * swing * Math.max(stride, idle * 0.6);
      // рука со стволом плавно уходит из замаха в прицельную позу и обратно
      this.local.makeRotationZ(p.aim ? swingRot + (AIM_ANGLE - swingRot) * aim : swingRot);
      this.local.setPosition(p.pivot[0] * UNIT, p.pivot[1] * UNIT, p.pivot[2] * UNIT);
      this.local.premultiply(this.base);
      this.meshes[k].setMatrixAt(this.n, this.local);
      this.meshes[k].setColorAt(this.n, hurt ? this.red : this.white);
    });
    this.n++;
  }

  end() {
    for (const m of this.meshes) {
      m.count = this.n;
      m.instanceMatrix.needsUpdate = true;
      if (m.instanceColor) m.instanceColor.needsUpdate = true;
    }
  }
}

interface Crow {
  cx: number;
  cz: number;
  y: number;
  r: number;
  speed: number;
  phase: number;
}

export class Creatures {
  readonly group = new THREE.Group();
  readonly list: Creature[] = [];
  private batches = new Map<Species, Batch>();
  private rnd = mulberry32(404);
  private crows: Crow[] = [];
  private crowBody: THREE.InstancedMesh;
  private crowWings: THREE.InstancedMesh;
  private dummy = new THREE.Object3D();
  private wing = new THREE.Matrix4();

  constructor(world: Voxels, material: THREE.Material, models: ModelCollision) {
    for (const [species, x, z, r, n] of HOMES) {
      for (let i = 0; i < n; i++) {
        const creature = new Creature(species, [x, z, r], world, models, this.rnd);
        this.list.push(creature);
        models.addBody(creature);
      }
    }
    for (const species of Object.keys(INFO) as Species[]) {
      const n = this.list.filter((c) => c.species === species).length;
      this.batches.set(species, new Batch(INFO[species], n, material, this.group));
    }

    // crows circling over the chimneys, the radar and the square
    for (const [cx, cz, y, n] of [
      [247, 136, 96, 7],
      [84, 262, 78, 6],
      [110, 92, 62, 6],
      [138, 214, 48, 5],
      [252, 312, 52, 4],
    ]) {
      for (let i = 0; i < n; i++)
        this.crows.push({ cx, cz, y: y + this.rnd() * 9, r: 9 + this.rnd() * 17, speed: (0.24 + this.rnd() * 0.2) * (i % 2 ? 1 : -1), phase: this.rnd() * 6.28 });
    }
    const black = "#1b1c20";
    const body = buildVoxelGeometry([px(-5, -1.4, 9, 3, 3, black), px(4, -0.6, 3, 2.8, 2.6, black), px(7, 0, 2, 0.9, 0.9, "#4a4438"), px(-8, -0.8, 3, 1, 3, black)], UNIT);
    const wing = buildVoxelGeometry([px(-3, 0, 5, 0.7, 8, black, 5)], UNIT);
    this.crowBody = new THREE.InstancedMesh(body, material, this.crows.length);
    this.crowWings = new THREE.InstancedMesh(wing, material, this.crows.length * 2);
    this.crowBody.frustumCulled = this.crowWings.frustumCulled = false;
    this.group.add(this.crowBody, this.crowWings);
  }

  update(dt: number, time: number, player: THREE.Vector3 | null, shotAge = 0) {
    const shots: Shot[] = [];
    const warns: THREE.Vector3[] = [];
    let firing = 0;
    for (const c of this.list) if (c.isFiring) firing++;
    const budget = { left: Math.max(0, MAX_SHOOTERS - firing) };
    // Стража рядом слышит обстрел своих — вся группа открывает ответный огонь.
    if (player && this.list.some((c) => c.species === "guard" && c.isAngered && !c.dead)) {
      for (const a of this.list) {
        if (a.species !== "guard" || !a.isAngered || a.dead) continue;
        for (const b of this.list) {
          if (b.species === "guard" && !b.isAngered && !b.dead && a.pos.distanceToSquared(b.pos) < 144) b.anger();
        }
      }
    }
    let damage = 0;
    this.batches.forEach((b) => b.begin());
    for (const c of this.list) {
      damage += c.update(dt, player, this.rnd, shots, budget, shotAge);
      if (c.takeWarn()) warns.push(new THREE.Vector3(c.pos.x, c.pos.y + 1.7, c.pos.z));
      c.write(this.batches.get(c.species)!);
    }
    this.batches.forEach((b) => b.end());

    this.crows.forEach((c, i) => {
      const a = c.phase + time * c.speed;
      const flap = Math.sin(time * 9 + c.phase * 7) * (Math.sin(time * 0.6 + c.phase) > 0 ? 0.75 : 0.12);
      this.dummy.position.set(c.cx + Math.cos(a) * c.r, c.y + Math.sin(time * 0.5 + c.phase) * 2, c.cz + Math.sin(a) * c.r);
      this.dummy.rotation.set(0, Math.atan2(-Math.cos(a) * c.speed, -Math.sin(a) * c.speed), 0);
      this.dummy.scale.setScalar(1.7);
      this.dummy.updateMatrix();
      this.crowBody.setMatrixAt(i, this.dummy.matrix);
      for (const side of [0, 1]) {
        this.wing.makeRotationX(side ? Math.PI - flap : flap).premultiply(this.dummy.matrix);
        this.crowWings.setMatrixAt(i * 2 + side, this.wing);
      }
    });
    this.crowBody.instanceMatrix.needsUpdate = this.crowWings.instanceMatrix.needsUpdate = true;
    return { damage, shots, warns };
  }

  /** игрок погиб: вся стража опускает оружие (свежая «прогулка начинается заново») */
  standDown() {
    for (const c of this.list) c.standDown();
  }

  /** closest living creature hit by a ray within `max` */
  raycast(o: THREE.Vector3, d: THREE.Vector3, max: number) {
    let best: { creature: Creature; dist: number } | null = null;
    const box = new THREE.Box3();
    const ray = new THREE.Ray(o, d);
    const hit = new THREE.Vector3();
    for (const c of this.list) {
      if (c.dead || c.pos.distanceToSquared(o) > max * max) continue;
      const { radius: r, height: h } = c.info;
      box.min.set(c.pos.x - r, c.pos.y, c.pos.z - r);
      box.max.set(c.pos.x + r, c.pos.y + h, c.pos.z + r);
      if (!ray.intersectBox(box, hit)) continue;
      const dist = hit.distanceTo(o);
      if (dist < (best?.dist ?? max)) best = { creature: c, dist };
    }
    return best;
  }
}
