import { FACTIONS, GROUP_IDS, RULES, teamLimit, trancheFor, type GroupId, type Team } from '../data/factions';
import { BUILDINGS, STR, STRUCTS, structLimit, type BuildingDef, type StructDef } from '../data/structures';
import { VEH, vehiclesOf, type VehicleDef } from '../data/vehicles';
import { W, WEAPONS, infantryOf, type WeaponDef } from '../data/weapons';
import { buildBuilding, buildStructure } from '../models/buildings';
import { buildSoldier } from '../models/infantry';
import type { VModel } from '../models/kit';
import { buildVehicle } from '../models/vehicles';
import { BASE_Z, HALF, LANE_X, World, baseYaw, clamp, lanePath, riverZ, toWorld, type Solid } from './world';

const G_ACC = 20, TAU = Math.PI * 2;
const R = Math.random;
const rr = (a: number, b: number) => a + R() * (b - a);
export const wrap = (a: number) => { a = (a + Math.PI) % TAU; return (a < 0 ? a + TAU : a) - Math.PI; };
const pickOf = <T,>(a: T[]) => a[Math.floor(R() * a.length)];

const cache = new Map<string, VModel>();
/** Модель по ключу: id машины, постройки, здания или inf:<сторона>:<оружие> */
export function modelOf(key: string, f: Team = 0): VModel {
  const id = `${key}|${f}`;
  let m = cache.get(id);
  if (!m) {
    if (VEH[key]) m = buildVehicle(VEH[key]);
    else if (STR[key]) m = buildStructure(key, f);
    else if (key.startsWith('inf:')) m = buildSoldier(f, W[key.slice(4)]);
    else m = buildBuilding(key, f);
    cache.set(id, m);
  }
  return m;
}

export interface WS { d: WeaponDef; ammo: number; cd: number; rl: number }
export interface Ctl { thr: number; turn: number; climb: number; mx: number; mz: number; fire: boolean; jump: boolean; sprint: boolean; ax: number; ay: number; az: number; lock: Unit | null }
export const newCtl = (): Ctl => ({ thr: 0, turn: 0, climb: 0, mx: 0, mz: 0, fire: false, jump: false, sprint: false, ax: 0, ay: 0, az: 0, lock: null });

type Mode = 'assault' | 'defend' | 'aa' | 'arty' | 'support' | 'fortify' | 'patrol';
/** Стратегия стороны: наступление, удержание или всё для обороны */
export type Stance = 'attack' | 'hold' | 'defend';
interface Ai {
  scan: number; mode: Mode; path: [number, number][]; i: number; px: number; pz: number;
  hold: number; pat: number; stuck: number; lx: number; lz: number; back: number;
  phase: 'run' | 'away'; pt: number; off: number; re: number;
  /** есть ли траектория для выстрела (не упираемся ли в стену) */
  clear: boolean; /** таймер проверки прямой видимости */ los: number;
  /** таймер уклонения после попадания */ dodge: number; /** счётчик неудачных распутываний */ stuckN: number;
  /** таймер земляных работ: окопы и укрепления */ dig: number;
  /** слот ровной траншеи (чередование влево-вправо от центра) */ slot: number;
  /** счётчик попыток доехать до воронки (недостижимую бросаем) */ tries: number;
  /** таймер ожидания в колонне (заклинило — прорываемся) */ wait: number;
  /** цель посадки: юнит-техника, к которой бот идёт и садится */
  rideId: number;
}

export interface Unit {
  id: number; team: Team; kind: 'veh' | 'inf' | 'str' | 'bld'; key: string; name: string;
  veh?: VehicleDef; str?: StructDef; bld?: BuildingDef; gun?: WeaponDef;
  /** модель движения: g земля, w пехота, h вертолёт, p самолёт, s неподвижно */
  fm: 'g' | 'w' | 'h' | 'p' | 's';
  x: number; y: number; z: number; vx: number; vy: number; vz: number;
  yaw: number; pitch: number; roll: number; speed: number; side: number; alt: number;
  hp: number; max: number; armor: number; spd: number; turn: number; r: number; h: number; hx: number; hz: number;
  ty: number; tp: number; turret: boolean; tr: number; gy: number;
  ws: WS[]; wi: number; rg: number; ra: number; boost: number; recoil: number; shotAt: number; mzI: number;
  model: VModel; tgt: Unit | null; ai: Ai; ctl: Ctl | null; who: Person | null;
  dead: boolean; deadT: number; falling: boolean; air: boolean; taxi: boolean; hitT: number; flare: number; built: number; sup: number; solid: Solid | null; gone: boolean; lastBy: Person | null;
  /** пассажир: сидит в технике (ride — юнит-техника) */
  ride?: Unit | null; /** ящики боеприпасов в технике снабжения */ cargo?: number; /** несёт ящик (носильщик) */ crate?: boolean; /** отряд (группа из 4) */ sq: number;
  /** таймер аварийного рывка от уступа */ uk: number;
  /** бомбардировщик государственного налёта: летит только на штаб */
  raid: boolean;
  /** запасы на складе (припасы на будущее) */
  stock?: number;
}

export interface Shot { id: number; w: WeaponDef; x: number; y: number; z: number; vx: number; vy: number; vz: number; t: number; life: number; team: Team; by: Unit; tgt: Unit | null; aa: boolean }

type Role = 'assault' | 'pilot' | 'defend' | 'engineer' | 'guard';
export interface Wish { kind: 'veh' | 'inf'; id: string; at: 'base' | 'front' | 'post'; cost: number }
export interface Person { id: number; name: string; team: Team; human: boolean; role: Role; state: 'dead' | 'choose' | 'money' | 'order' | 'alive'; t: number; total: number; wish: Wish | null; unit: Unit | null; kills: number; deaths: number }
export interface TeamState { budget: number; got: number; spent: number; kills: number; lost: number; hq: Unit; bld: Unit[]; used: Record<GroupId, number>; buildT: number; lane: number; laneT: number; stance: Stance; stanceT: number; /** уже получила экстренную поддержку */ aid: boolean }
export interface FeedItem { id: number; t: number; a?: string; at?: Team; b?: string; bt?: Team; text?: string; me?: boolean }

export interface Hooks {
  shot?(u: Unit, w: WeaponDef, x: number, y: number, z: number, dx: number, dy: number, dz: number): void;
  boom?(x: number, y: number, z: number, size: number, kind: 'he' | 'dirt' | 'air' | 'base' | 'water'): void;
  hit?(x: number, y: number, z: number, kind: 'metal' | 'dirt' | 'flesh' | 'stone'): void;
  spawn?(u: Unit): void;
  kill?(u: Unit): void;
  remove?(u: Unit): void;
  solid?(s: Solid): void;
  terrain?(r: [number, number, number, number]): void;
  fund?(sum: number): void;
  reset?(): void;
  end?(winner: Team): void;
}

const ROLES: Role[] = ['assault', 'pilot', 'assault', 'defend', 'assault', 'assault', 'pilot', 'engineer', 'assault', 'defend', 'assault', 'assault'];
const NAMES = 'Danya_2013 MrTankist Vorobey77 xX_Lis_Xx kirill_pro Sova4ka BlokMaster egor_play Tishka09 PelmenKing Mark_offroad snegir_1 GusevTV Kubik_Rubik artem_goo Polina_Sky RedPanda_ru Zheka_88 Makar4ik NeBoysa LevaTop Hamster_X Yarik_YT dimon_drift Kotleta22 Alisa_blox StepanOK Grisha_AFK Ilya_Falcon Barsuk_01 mishka_mod Vafelka NikitaZzz Timur_boss Lera_pixel Fedya_Fix SanyaVzvod Kostya_Kub TankoviyKot Roma_Raketa Ded_Moroz7 oleg_block Vika_Vint Shurik_404 Petya_Ptur Sushka_ru MaxGrad Yulia_Bee Senya_SAU Zubr_Live Kesha_3D Platon_ok'.split(' ');

const usable = (w: WeaponDef, air: boolean) => w.tgt === 'b' || (air ? w.tgt === 'a' : w.tgt === 'g');
const pierce = (pen: number, armor: number) => (pen >= armor ? 1 : Math.max(0.05, (pen / armor) ** 2));
const dps = (w: WeaponDef) => (w.dmg * w.pellets * w.mag) / ((w.mag * 60) / w.rpm + w.reload);

export class Sim {
  world = new World();
  people = RULES.maxPeople;
  t = 0; warN = 0;
  phase: 'war' | 'end' = 'war';
  winner: Team | null = null;
  endT = 0;
  units: Unit[] = [];
  shots: Shot[] = [];
  persons: Person[] = [];
  teams!: [TeamState, TeamState];
  fundT = 0; fundN = 0;
  raidT = 0; raidN = 0;
  me: Person | null = null;
  feed: FeedItem[] = [];
  /** линия фронта на каждой из трёх дорог: координата z */
  front: [number, number, number] = [0, 0, 0];
  /** воронки от бомб: сапёры-боты засыпают их грунтом */
  craters: { x: number; z: number }[] = [];
  /** таймер автопополнения инженерной бригады */
  engT: [number, number] = [15, 15];
  /** таймер выдвижения патрулей по захваченной территории */
  patT = 10;
  /** наводка патруля для авиации */
  spot?: { t: number; x: number; z: number; team: Team };
  on: Hooks = {};
  private uid = 1; private pid = 1; private fid = 1; private big: Team = R() < 0.5 ? 0 : 1; private healT = 0; private sqSeq = 0;

  constructor(people = RULES.maxPeople) {
    this.people = people;
    this.newWar();
    this.fillPeople();
  }

  /* ---------------- люди на сервере ---------------- */

  count(t: Team) { let n = 0; for (const p of this.persons) if (p.team === t && p.role !== 'guard') n++; return n; }
  /** В сторону, где людей больше, вступить нельзя */
  canJoin(t: Team) { return this.count(t) <= this.count(t ? 0 : 1); }

  private addPerson(team: Team, human: boolean, role?: Role): Person {
    const used = new Set(this.persons.map((p) => p.name)), free = NAMES.filter((n) => !used.has(n));
    const p: Person = { id: this.pid++, name: human ? 'Вы' : role === 'guard' ? 'Часовой' : pickOf(free.length ? free : NAMES), team, human, role: role ?? ROLES[this.count(team) % ROLES.length], state: 'choose', t: rr(0.2, 9), total: 1, wish: null, unit: null, kills: 0, deaths: 0 };
    this.persons.push(p);
    return p;
  }

  private dropPerson(p: Person) {
    if (p.unit && !p.unit.dead) { p.unit.who = null; this.kill(p.unit, null); }
    this.persons.splice(this.persons.indexOf(p), 1);
  }

  setPeople(n: number) { this.people = clamp(Math.round(n), RULES.minPeople, RULES.maxPeople); this.fillPeople(); }

  private fillPeople() {
    const bots = this.people - 1, a = Math.ceil(bots / 2), want = this.big === 0 ? [a, bots - a] : [bots - a, a];
    if (this.me) want[this.me.team] = Math.max(0, this.people - want[this.me.team ? 0 : 1] - 1);
    for (const t of [0, 1] as Team[]) {
      const have = () => this.persons.filter((p) => p.team === t && !p.human && p.role !== 'guard');
      while (have().length < want[t]) this.addPerson(t, false);
      while (have().length > want[t]) this.dropPerson(have()[have().length - 1]);
      let g = this.persons.filter((p) => p.team === t && p.role === 'guard').length;
      while (g++ < RULES.guards) this.addPerson(t, false, 'guard');
    }
  }

  /** Пока игрок выбирает сторону, люди приходят и уходят */
  churn() {
    if (this.me) return;
    const from = this.big, p = this.persons.filter((q) => q.team === from && !q.human && q.role !== 'guard' && q.state !== 'alive')[0] ?? this.persons.filter((q) => q.team === from && q.role !== 'guard')[0];
    this.big = from ? 0 : 1;
    this.dropPerson(p);
    const q = this.addPerson(this.big, false);
    this.say({ text: `${p.name} вышел, ${q.name} зашёл в «${FACTIONS[this.big].name}»` });
  }

  join(team: Team): boolean {
    if (this.me || !this.canJoin(team)) return false;
    this.me = this.addPerson(team, true, 'assault');
    this.me.t = 0;
    return true;
  }
  leave() { if (this.me) { this.dropPerson(this.me); this.me = null; } }

  say(f: Omit<FeedItem, 'id' | 't'>) { this.feed.push({ ...f, id: this.fid++, t: this.t }); if (this.feed.length > 9) this.feed.shift(); }

  /** Быстрый чат: сообщение в ленту + команда стороне (как в опубликованной сборке) */
  quickChat(n: number) {
    const p = this.me;
    if (!p) return;
    const T = this.teams[p.team];
    const msgs = ['Атака! За мной!', 'Отступаем всей командой!', 'Нужна поддержка!', 'ПВО сюда, срочно!', 'Груз — на склад!', 'Спасибо!', 'Все в машины!', 'Танк справа!'];
    this.say({ a: p.name, at: p.team, text: `${p.name}: ${msgs[n] ?? msgs[5]}` });
    if (n === 0) {
      T.stance = 'attack'; T.stanceT = 30;
      this.say({ text: `${FACTIONS[p.team].name}: полное наступление — по команде игрока!` });
    } else if (n === 1) {
      T.stance = 'defend'; T.stanceT = 30;
      this.say({ text: `${FACTIONS[p.team].name}: всё для обороны — по команде игрока` });
    } else if (n === 3) {
      // «ПВО сюда» — сапёры ставят зенитку у линии фронта
      const l = T.lane, d = clamp(318 + (p.team ? -1 : 1) * this.front[l] - rr(50, 110), 12, 330);
      const [x, z] = this.along(p.team, l, d);
      if (this.build(p.team, 'taa', x, z, baseYaw(p.team)) === null) this.say({ text: 'По команде игрока построена зенитка' });
    } else if (n === 4) {
      // «Груз на склад» — снабженцы едут к складу и разгружаются припасами
      const st = this.units.find((u) => u.team === p.team && !u.dead && u.kind === 'str' && u.key === 'store');
      if (st) {
        for (const u of this.units) if (u.team === p.team && !u.dead && u.veh && (u.veh.cls === 'truck' || u.veh.cls === 'eng')) {
          u.ai.mode = 'fortify'; u.ai.px = st.x + rr(-8, 8); u.ai.pz = st.z + rr(-6, 6);
        }
        this.say({ text: 'Снабженцы везут груз на склад' });
      }
    }
    // 2 «Нужна поддержка!», 5 «Спасибо!», 7 «Танк справа!» — только сообщение
    if (n === 6) {
      // «Все в машины!» — пехота садится в ближайшую свободную технику
      for (const r of this.units) if (r.team === p.team && r.fm === 'w' && !r.dead && !r.ride) {
        let v: Unit | null = null, bd = 60;
        for (const h of this.units) if (h.team === p.team && !h.dead && this.capOf(h) > this.riders(h)) {
          const d = Math.hypot(h.x - r.x, h.z - r.z);
          if (d < bd) { bd = d; v = h; }
        }
        if (v) r.ai.rideId = v.id;
      }
    }
  }

  /** Вместимость техники (мест) */
  capOf(v: Unit) { const c = v.veh?.cls; return c === 'apc' ? 4 : c === 'ifv' ? 3 : c === 'truck' ? 6 : 0; }
  /** Сколько бойцов уже сидит в технике */
  riders(v: Unit) { let n = 0; for (const u of this.units) if (u.ride === v && !u.dead) n++; return n; }

  /** Сесть в ближайшую технику / высадиться; своя техника — пересесть за руль */
  toggleRide(e: Unit): boolean {
    if (e.dead || e.fm !== 'w') return false;
    if (e.ride) {
      const v = e.ride; e.ride = null;
      e.x = clamp(v.x + Math.cos(v.yaw) * 3.2, -HALF + 30, HALF - 30);
      e.z = clamp(v.z - Math.sin(v.yaw) * 3.2, -HALF + 24, HALF - 24);
      e.y = this.world.ground(e.x, e.z);
      return true;
    }
    let best: Unit | null = null, bd = 6;
    for (const v of this.units) {
      if (v === e || v.kind !== 'veh') continue; // цель — только техника (не сам боец)
      const own = !!v.who && v.who === e.who;
      if (v.team !== e.team || v.dead || (!this.capOf(v) && !own) || (!own && this.riders(v) >= this.capOf(v))) continue;
      const d = Math.hypot(v.x - e.x, v.z - e.z);
      if (d < bd) { bd = d; best = v; }
    }
    if (!best) return false;
    e.ai.rideId = 0;
    if (best.who && best.who === e.who) {
      // своя техника — игрок пересаживается за руль
      const p = e.who;
      e.gone = true; e.dead = true; e.who = null; e.ctl = null; this.on.remove?.(e);
      p.unit = best;
      return true;
    }
    e.ride = best;
    return true;
  }

  /** Водитель выходит из техники бойцом (hp масштабируется, ящик груза — носильщику) */
  exitVehicle(e: Unit): boolean {
    const p = e.who;
    if (!p || e.dead || e.fm === 'w' || e.fm === 's') return false;
    const f = e.team ? 's' : 'g';
    const gun = infantryOf(e.team)[0]?.id;
    if (!gun) return false;
    const x = clamp(e.x + Math.cos(e.yaw) * (e.hx + 1.8), -HALF + 30, HALF - 30);
    const z = clamp(e.z - Math.sin(e.yaw) * (e.hx + 1.8), -HALF + 24, HALF - 24);
    const s = this.make(e.team, 'inf', `inf:${gun}`, p.name, x, z, e.yaw, 90, 1, 'w');
    s.gun = W[gun]; s.r = 0.55; s.h = 1.95; s.turn = 6; s.spd = 4.6;
    s.hp = clamp(Math.round((e.hp / Math.max(1, e.max)) * 90), 25, 90); s.max = 90;
    s.who = p;
    this.arm(s, [gun, `${f}-ps1`, `${f}-gr1`]);
    if (e.veh?.group === 'support' && (e.cargo ?? 0) > 0) { e.cargo!--; s.crate = true; }
    e.who = null; e.ctl = null;
    e.ai.mode = 'defend'; e.ai.px = e.x; e.ai.pz = e.z; e.ai.rideId = 0; e.ai.path = [];
    this.add(s);
    p.unit = s;
    return true;
  }

  /* ---------------- война ---------------- */

  newWar() {
    this.on.reset?.();
    this.units = []; this.shots = []; this.phase = 'war'; this.winner = null; this.endT = 0; this.t = 0; this.fundT = RULES.trancheEvery; this.fundN = 0; this.raidT = RULES.raidStart; this.raidN = 0; this.warN++; this.craters = []; this.engT = [30, 30]; this.front = LANE_X.map((x) => riverZ(x)) as [number, number, number];
    if (this.warN > 1) { this.world = new World(); this.on.reset?.(); }
    this.teams = ([0, 1] as Team[]).map((t) => {
      const bld = BUILDINGS.map((b) => {
        const [x, z] = toWorld(t, b.x, b.z), u = this.make(t, 'bld', b.id, b.name, x, z, baseYaw(t) + b.yaw, b.hp, b.armor, 's');
        u.bld = b; u.hx = b.hx; u.hz = b.hz; u.h = b.h; u.r = Math.max(b.hx, b.hz); u.y = this.world.cellH(x, z);
        u.solid = this.world.addSolid({ x, z, hx: b.hx, hz: b.hz, y: u.y, h: b.h, kind: 'unit', hp: 1, dead: false, owner: u.id, team: t });
        this.add(u);
        return u;
      });
      return { budget: RULES.startBudget, got: RULES.startBudget, spent: 0, kills: 0, lost: 0, hq: bld[0], bld, used: Object.fromEntries(GROUP_IDS.map((g) => [g, 0])) as Record<GroupId, number>, buildT: rr(6, 14), lane: Math.floor(R() * 3), laneT: rr(40, 80), stance: 'hold' as Stance, stanceT: rr(15, 35), aid: false };
    }) as [TeamState, TeamState];
    for (const p of this.persons) { p.unit = null; p.wish = null; p.state = 'choose'; p.t = p.human ? 0 : rr(0.2, 9); p.kills = p.deaths = 0; }
    for (const t of [0, 1] as Team[]) for (const [id, lx, lz] of [['taa', -40, 48], ['taa', 64, 34], ['tmg', -22, 82], ['tmg', 22, 82], ['tat', 34, 92]] as [string, number, number][]) { const [x, z] = toWorld(t, lx, lz); this.putStruct(t, STR[id], x, z, baseYaw(t), 1); }
    // инженерная бригада каждой стороны: техникой управляют боты — игрокам не нужно самим возить грунт
    for (const t of [0, 1] as Team[]) this.spawnEngBrigade(t);
    this.say({ text: `Государства выделили по $${RULES.startBudget.toLocaleString('ru-RU')}. Война началась` });
  }

  private make(team: Team, kind: Unit['kind'], key: string, name: string, x: number, z: number, yaw: number, hp: number, armor: number, fm: Unit['fm']): Unit {
    const model = modelOf(key, team), tp = model.piv.gun ?? model.piv.arms;
    return {
      id: this.uid++, team, kind, key, name, fm, x, y: this.world.ground(x, z), z, vx: 0, vy: 0, vz: 0, yaw, pitch: 0, roll: 0, speed: 0, side: 0, alt: 0,
      hp, max: hp, armor, spd: 0, turn: 1, r: (model.hx + model.hz) * 0.46, h: model.h, hx: model.hx, hz: model.hz,
      ty: 0, tp: 0, turret: !!model.piv.turret, tr: 1.7, gy: tp ? tp[1] : model.h * 0.6, ws: [], wi: 0, rg: 0, ra: 0, boost: 1, recoil: 0, shotAt: -9, mzI: 0,
      model, tgt: null, ctl: null, who: null, dead: false, deadT: 0, falling: false, air: false, taxi: false, hitT: 0, flare: 4, built: 1, sup: 0, solid: null, gone: false, lastBy: null, raid: false, uk: 0, sq: 0,
      ai: { scan: R(), mode: 'assault', path: [], i: 0, px: x, pz: z, hold: 0, pat: rr(5, 12), stuck: 0, lx: x, lz: z, back: 0, phase: 'run', pt: 0, off: rr(-1, 1), re: 0, clear: true, los: 0, dodge: 0, stuckN: 0, dig: rr(5, 14), slot: 0, tries: 0, wait: 0, rideId: 0 },
    };
  }

  private arm(u: Unit, ids: string[]) {
    u.ws = ids.map((id) => ({ d: W[id], ammo: W[id].mag, cd: 0, rl: 0 }));
    for (const s of u.ws) { if (usable(s.d, false)) u.rg = Math.max(u.rg, s.d.range); if (usable(s.d, true)) u.ra = Math.max(u.ra, s.d.range); }
  }
  private add(u: Unit) { this.units.push(u); this.on.spawn?.(u); return u; }

  /** маршрут стороны: выход с базы, дорога, вход на чужую базу */
  private route(team: Team, lane: number, from: 'plant' | 'barr' | 'front'): [number, number][] {
    const out: [number, number][] = [];
    if (from === 'plant') out.push(toWorld(team, -52, 8), toWorld(team, -24, 34), toWorld(team, 0, 56), toWorld(team, 0, 80));
    if (from === 'barr') out.push(toWorld(team, 34, 8), toWorld(team, 8, 44), toWorld(team, 0, 80));
    const L = lanePath(lane), e: Team = team ? 0 : 1;
    out.push(...(team ? [...L].reverse() : L), toWorld(e, 0, 64), toWorld(e, 0, 22));
    return out;
  }
  /** точка на дороге на расстоянии d от своей базы */
  private along(team: Team, lane: number, d: number): [number, number] {
    const L = team ? [...lanePath(lane)].reverse() : lanePath(lane);
    for (let i = 0; i < L.length - 1; i++) {
      const [ax, az] = L[i], [bx, bz] = L[i + 1], l = Math.hypot(bx - ax, bz - az);
      if (d <= l) return [ax + ((bx - ax) * d) / l, az + ((bz - az) * d) / l];
      d -= l;
    }
    return L[L.length - 1];
  }

  spawnVehicle(p: Person, v: VehicleDef): Unit {
    const team = p.team, T = this.teams[team], yaw = baseYaw(team);
    let lx = -54 + rr(-3, 3), lz = -9;
    const fm: Unit['fm'] = v.dom === 'g' ? 'g' : v.dom === 'h' ? 'h' : v.dom === 'p' ? 'p' : v.s.k === 'quad' ? 'h' : 'p';
    if (v.dom === 'p') { lx = -118; lz = -62; }
    if (v.dom === 'h') { lx = 112; lz = pickOf([-33, 1, 35]); }
    if (v.dom === 'd') { lx = 112 + rr(-5, 5); lz = 62; }
    if (v.dom === 'g') {
      // подбираем свободное место впереди по площадке, чтобы не появиться в колонне или в заводе
      for (let k = 0; k < 12; k++) {
        const [px, pz] = toWorld(team, lx, lz);
        const busy = this.units.some((q) => !q.dead && Math.hypot(q.x - px, q.z - pz) < q.hx + 3.4)
          || (this.world.near(px, pz) ?? []).some((s) => !s.dead && Math.abs(s.x - px) < s.hx + 2.5 && Math.abs(s.z - pz) < s.hz + 2.5);
        if (!busy) break;
        lz = Math.min(4, lz + 4);
        if (k === 6) { lz = -9; lx += 9; }
      }
    }
    const [x, z] = toWorld(team, lx, lz), u = this.make(team, 'veh', v.id, v.name, x, z, yaw, v.hp, v.armor, fm);
    u.veh = v; u.spd = v.speed; u.turn = v.turn; u.who = p; u.taxi = v.dom === 'p';
    u.tr = v.cls === 'ht' ? 0.9 : v.cls === 'mbt' || v.cls === 'spg' || v.cls === 'mlrs' ? 1.2 : 2.6;
    this.arm(u, v.w);
    if (v.group === 'support') u.cargo = 3; // три ящика боеприпасов
    const a = u.ai, lane = R() < (T.stance === 'attack' ? 0.85 : T.stance === 'defend' ? 0.45 : 0.62) ? T.lane : Math.floor(R() * 3);
    a.path = this.route(team, lane, 'plant');
    a.mode = v.group === 'aa' ? 'aa' : v.group === 'arty' ? 'arty' : v.group === 'support' ? 'support' : (p.role === 'defend' || (T.stance === 'defend' && p.role !== 'pilot')) ? 'defend' : 'assault';
    const line = 318 + (team ? -1 : 1) * this.front[lane];
    const deep = v.group === 'support' ? Math.max(12, line - rr(45, 90)) : v.group === 'arty' ? clamp(line - rr(190, 270), 12, 330) : v.cls === 'aag' ? clamp(line - rr(120, 230), 10, 260) : v.group === 'aa' ? clamp(line - rr(60, 170), 14, 380) : T.stance === 'defend' ? rr(24, 130) : rr(20, 90);
    const [px, pz] = this.along(team, lane, deep), side = R() < 0.5 ? -1 : 1;
    a.px = px + side * rr(11, 20); a.pz = pz + rr(-8, 8);
    a.off = rr(-1, 1);
    return this.add(u);
  }

  /** Инженерная бригада стороны: техникой управляют боты — игрокам не нужно самим возить грунт */
  private spawnEngBrigade(team: Team) {
    const v = VEH[`${team ? 's' : 'g'}-eng-1`];
    if (!v) return;
    const p: Person = { id: -10 - team, name: 'Сапёр', team, human: false, role: 'engineer', state: 'alive', t: 0, total: 1, wish: null, unit: null, kills: 0, deaths: 0 };
    this.spawnVehicle(p, v);
  }

  /** Место высадки: на своей стороне в полусотне метров за линией фронта */
  frontSpawn(team: Team, lane: number): [number, number] {
    const sg = team ? -1 : 1, d0 = Math.max(6, 318 + sg * this.front[lane] - rr(52, 74));
    for (let d = d0; d > 0; d -= 12) { const [x, z] = this.along(team, lane, d), px = x + rr(-12, 12); if (Math.abs(z - riverZ(x)) > 34 && !this.world.near(px, z)?.some((o) => !o.dead && Math.abs(o.x - px) < o.hx + 1.5 && Math.abs(o.z - z) < o.hz + 1.5)) return [px, z]; }
    return this.along(team, lane, 4);
  }
  /** Точка патруля: своя (захваченная) территория между базой и линией фронта */
  private patrolPoint(team: Team): [number, number] {
    const l = Math.floor(R() * 3), line = 318 + (team ? -1 : 1) * this.front[l];
    const d = Math.min(clamp(rr(80, line - 60), 60, 320), Math.max(50, line - 45));
    const [x, z] = this.along(team, l, d);
    return [x + rr(-14, 14), z + rr(-14, 14)];
  }
  /** доля карты под контролем стороны, 0…1 */
  land(team: Team) { const m = (this.front[0] + this.front[1] + this.front[2]) / 3 / 640 + 0.5; return clamp(team ? 1 - m : m, 0, 1); }
  private tickFront(dt: number) {
    for (let l = 0; l < 3; l++) {
      const S = [0, 0], F = this.front[l];
      for (const u of this.units) {
        if (u.dead || u.kind === 'bld' || u.air || Math.abs(u.z - F) > 150) continue;
        const lx = l === 1 ? 0 : LANE_X[l] * clamp(1.42 - Math.abs(u.z) / 330, 0, 1);
        if (Math.abs(u.x - lx) > 125) continue;
        S[u.team] += u.kind === 'inf' ? 1 : u.kind === 'str' ? (u.ws.length ? 1.6 : 0) : u.veh!.group === 'tank' ? 5 : u.veh!.group === 'armor' ? 3.4 : 1.6;
      }
      this.front[l] = clamp(F + ((S[0] - S[1]) / (S[0] + S[1] + 4)) * 3.6 * dt, -318, 318);
    }
  }

  spawnSoldier(p: Person, gun: string, at: Wish['at']): Unit {
    const team = p.team, T = this.teams[team], lane = R() < 0.6 ? T.lane : Math.floor(R() * 3), w = W[gun];
    let x: number, z: number;
    const post = at === 'post' ? this.units.find((u) => u.str?.spawn && u.team === team && !u.dead) : undefined;
    if (post) { x = post.x + rr(-3, 3); z = post.z + rr(3, 5) * (team ? -1 : 1); }
    else if (at === 'front') [x, z] = this.frontSpawn(team, lane);
    else [x, z] = toWorld(team, 50 + rr(-6, 6), -8 + rr(-1, 3));
    const u = this.make(team, 'inf', `inf:${gun}`, p.role === 'guard' ? 'Часовой' : p.name, x, z, baseYaw(team), 120, 1, 'w');
    u.gun = w; u.who = p; u.r = 0.55; u.h = 1.95; u.turn = 6;
    u.spd = w.s.tube || w.cat === 'mg' ? 5.6 : 6.6;
    const f = team ? 's' : 'g';
    this.arm(u, p.human ? [gun, `${f}-ps1`, `${f}-gr1`] : [gun, `${f}-gr1`]);
    const a = u.ai;
    a.path = this.route(team, lane, at === 'base' ? 'barr' : 'front');
    if (at !== 'base') { const s = team ? -1 : 1; a.i = a.path.findIndex(([, pz]) => pz * s > z * s + 4); if (a.i < 0) a.i = a.path.length - 1; }
    a.mode = p.role === 'guard' || (p.role === 'defend' && at === 'base') || T.stance === 'defend' ? 'defend' : 'assault';
    if (a.mode === 'defend') { const [px, pz] = toWorld(team, rr(-70, 70), pickOf([rr(60, 68), rr(78, 100), rr(20, 40)])); a.px = px; a.pz = pz; }
    a.pat = rr(3, 7);
    // отряды: боты делятся на группы по 4
    u.sq = Math.floor(this.sqSeq++ / 4);
    // штурмовик с базы садится в ближайшую свободную технику (БТР/БМП/грузовик)
    if (a.mode === 'assault' && at === 'base') {
      let best: Unit | null = null, bd = 170;
      for (const v of this.units) if (v.team === team && !v.dead && this.capOf(v) > this.riders(v)) {
        const dd = Math.hypot(v.x - x, v.z - z);
        if (dd < bd) { bd = dd; best = v; }
      }
      if (best) a.rideId = best.id;
    }
    return this.add(u);
  }

  /** Авианалёт: бомбардировщики приходят с края карты и летят на чужой штаб */
  private raid() {
    const n = Math.min(3, 1 + Math.floor(this.raidN++ / 4));
    for (const t of [0, 1] as Team[]) {
      const s = t ? -1 : 1, list = vehiclesOf(t).filter((v) => v.cls === 'bomber');
      for (let i = 0; i < n; i++) {
        const v = list[Math.min(list.length - 1, Math.floor(this.raidN / 4))], u = this.make(t, 'veh', v.id, v.name, (i - (n - 1) / 2) * 46 + rr(-60, 60), -(HALF + 40) * s, baseYaw(t), v.hp, v.armor, 'p');
        u.veh = v; u.spd = v.speed; u.speed = v.speed; u.turn = v.turn; u.raid = true; u.air = true; u.y = this.world.ground(u.x, u.z) + 84;
        this.arm(u, v.w); u.tgt = this.teams[t ? 0 : 1].hq; u.ai.re = 1e9;
        this.add(u);
      }
    }
    this.say({ text: n > 1 ? `Авианалёт: по ${n} бомбардировщика идут на каждый штаб` : 'Авианалёт: бомбардировщики идут на оба штаба' });
  }

  /* ---------------- деньги и заказы ---------------- */

  wishCost(kind: Wish['kind'], id: string) { return kind === 'veh' ? VEH[id].cost : W[id].cost + RULES.soldierBase; }
  limitLeft(team: Team, g: GroupId) { return teamLimit(g, this.people) - this.teams[team].used[g]; }

  /** Заказ бойца или машины. Нет денег — ждём транша, нет места в лимите — отказ. */
  request(p: Person, w: Omit<Wish, 'cost'>): 'ok' | 'limit' | 'money' {
    const wish: Wish = { ...w, cost: this.wishCost(w.kind, w.id) };
    if (w.kind === 'veh' && this.limitLeft(p.team, VEH[w.id].group) <= 0) return 'limit';
    p.wish = wish;
    if (!this.pay(p)) { p.state = 'money'; p.t = 0; return 'money'; }
    return 'ok';
  }
  private pay(p: Person) {
    const T = this.teams[p.team], w = p.wish!;
    if (T.budget < w.cost) return false;
    if (w.kind === 'veh') { const g = VEH[w.id].group; if (this.limitLeft(p.team, g) <= 0) { p.wish = null; p.state = 'choose'; p.t = 1; return false; } T.used[g]++; }
    T.budget -= w.cost; T.spent += w.cost;
    p.state = 'order'; p.t = p.total = w.kind === 'veh' ? VEH[w.id].build : 1.6;
    return true;
  }
  cancel(p: Person) {
    if (p.state === 'order' && p.wish) { this.teams[p.team].budget += p.wish.cost; this.teams[p.team].spent -= p.wish.cost; }
    if (p.state === 'order' || p.state === 'money') { p.state = 'choose'; p.wish = null; p.t = 0; }
  }

  private botWish(p: Person): Omit<Wish, 'cost'> | null {
    const T = this.teams[p.team], b = T.budget, e = this.teams[p.team ? 0 : 1];
    const inf = (): Omit<Wish, 'cost'> | null => {
      const air = e.used.plane + e.used.heli + e.used.bomber + e.used.drone, arm = e.used.tank + e.used.armor;
      const wt: Record<string, number> = { ar: 8, sm: 2, lm: 2, gm: 1.4, hm: 0.8, dm: 1.4, sn: 1, am: 0.6, sg: 0.4, gl: 1, rl: 1.2 + arm * 0.35, at: 0.5 + arm * 0.22, ma: 0.2 + air * 0.28 };
      const list = infantryOf(p.team).filter((w) => wt[w.id.slice(2, 4)] && w.cost + RULES.soldierBase <= b);
      let s = 0; for (const w of list) s += wt[w.id.slice(2, 4)];
      let q = R() * s; for (const w of list) if ((q -= wt[w.id.slice(2, 4)]) <= 0) return { kind: 'inf', id: w.id, at: p.role === 'guard' || p.role === 'defend' || T.stance === 'defend' ? 'base' : R() < 0.78 ? 'front' : 'base' };
      return null;
    };
    if (p.role === 'guard') return inf();
    const air = e.used.plane + e.used.heli * 0.8 + e.used.bomber * 2 + e.used.drone * 0.4;
    const pref: Partial<Record<GroupId, number>> = p.role === 'pilot' ? { plane: 4, heli: 4, bomber: 2, drone: 1.6 }
      : p.role === 'defend' ? { aa: 3 + air, armor: 1, support: 0.6, arty: 0.8 }
      : p.role === 'engineer' ? { support: 4, arty: 2, aa: 1 }
      // сторонa приняла стратегию: полное наступление или всё для обороны
      : T.stance === 'attack' ? { tank: 8, armor: 7, light: 5, arty: 1.6, drone: 1.2, plane: 1.4, heli: 1, aa: 0.3 + air * 0.15 }
      : T.stance === 'defend' ? { aa: 4 + air * 1.4, armor: 3.5, arty: 2.2, tank: 2, support: 1.4, light: 1.6, drone: 0.8 }
      : { tank: 6, armor: 5, light: 3.4, arty: 1, drone: 0.7, aa: 0.5 + air * 0.2 };
    const foot = p.role === 'pilot' ? 1 : p.role === 'defend' ? 3 : T.stance === 'defend' ? 6 : 4;
    for (let n = 0; n < 3; n++) {
      const gs = (Object.keys(pref) as GroupId[]).filter((g) => this.limitLeft(p.team, g) > 0);
      let s = foot; for (const g of gs) s += pref[g]!;
      let q = R() * s - foot;
      if (q < 0) return inf();
      const g = gs.find((x) => (q -= pref[x]!) <= 0) ?? gs[0];
      const defs = vehiclesOf(p.team).filter((v) => v.group === g && v.cost <= b * (b > 500000 ? 0.6 : 0.85));
      if (defs.length) return { kind: 'veh', id: pickOf(defs).id, at: 'base' };
    }
    return inf();
  }

  /** Стратегия стороны: боты выбирают одну линию поведения и держатся её */
  private tickStance(dt: number) {
    for (const t of [0, 1] as Team[]) {
      const T = this.teams[t];
      if ((T.stanceT -= dt) > 0) continue;
      T.stanceT = rr(40, 70);
      const land = this.land(t), hq = T.hq.dead ? 0 : T.hq.hp / T.hq.max;
      let want: Stance = T.stance;
      if (hq < 0.55 || land < 0.4) want = 'defend';
      else if (land > 0.56 && hq > 0.72) want = 'attack';
      else if (T.stance === 'defend' && land > 0.5 && hq > 0.75) want = 'hold';
      else if (T.stance === 'attack' && (land < 0.48 || hq < 0.6)) want = 'hold';
      if (want === T.stance) continue;
      T.stance = want;
      if (want === 'attack') {
        // бьёмся на самом успешном направлении
        let bi = T.lane, bv = -1e9;
        for (let l = 0; l < 3; l++) { const v = (t ? -1 : 1) * this.front[l]; if (v > bv) { bv = v; bi = l; } }
        T.lane = bi;
        this.say({ text: `${FACTIONS[t].name}: полное наступление!` });
      } else if (want === 'defend') this.say({ text: `${FACTIONS[t].name}: всё для обороны — окапываются у базы` });
      else this.say({ text: `${FACTIONS[t].name}: переходят к удержанию линии` });
    }
  }

  private tickPersons(dt: number) {
    for (const p of this.persons) {
      if (p.state === 'dead') { p.t -= dt; if (p.t <= 0) { p.state = 'choose'; p.t = p.human ? 0 : rr(0.3, 2); p.wish = null; } }
      else if (p.state === 'choose' && !p.human) { p.t -= dt; if (p.t <= 0) { const w = this.botWish(p); if (!w || this.request(p, w) === 'limit') p.t = rr(2, 5); } }
      else if (p.state === 'money') { p.t += dt; if (!this.pay(p) && !p.human && p.t > 10) { p.state = 'choose'; p.wish = null; p.t = 1; } }
      else if (p.state === 'order') {
        p.t -= dt;
        if (p.t <= 0) { const w = p.wish!; p.unit = w.kind === 'veh' ? this.spawnVehicle(p, VEH[w.id]) : this.spawnSoldier(p, w.id, w.at); p.state = 'alive'; p.wish = null; }
      }
    }
  }

  /* ---------------- стройка ---------------- */

  structCount(team: Team, id: string) { let n = 0; for (const u of this.units) if (u.str?.id === id && u.team === team && !u.dead) n++; return n; }
  canBuild(team: Team, id: string, x: number, z: number): string | null {
    const s = STR[id], w = this.world;
    if (this.structCount(team, id) >= structLimit(s, this.people)) return 'Лимит построек исчерпан';
    if (this.teams[team].budget < s.cost) return 'Не хватает денег, ждите транша';
    if (Math.abs(x) > HALF - 40 || Math.abs(z) > HALF - 30) return 'Слишком близко к краю карты';
    if ((team ? -1 : 1) * z > 60) return 'Строить можно на своём берегу';
    if (w.wet(x, z) || w.onBridge(x, z)) return 'Нужна твёрдая земля';
    if (s.solid && w.typeAt(x, z) === 5) return 'Дорогу перекрывать нельзя';
    const hs = [w.cellH(x + s.hx, z + s.hz), w.cellH(x - s.hx, z + s.hz), w.cellH(x + s.hx, z - s.hz), w.cellH(x - s.hx, z - s.hz)];
    if (Math.max(...hs) - Math.min(...hs) > 2) return 'Слишком крутой склон';
    for (const u of this.units) if (!u.dead && (u.kind === 'str' || u.kind === 'bld') && Math.abs(u.x - x) < u.hx + s.hx + 0.2 && Math.abs(u.z - z) < u.hz + s.hz + 0.2) return 'Место занято';
    for (const o of w.near(x, z) ?? []) if (!o.dead && Math.abs(o.x - x) < o.hx + s.hx && Math.abs(o.z - z) < o.hz + s.hz) return 'Место занято';
    return null;
  }
  private putStruct(team: Team, s: StructDef, x: number, z: number, yaw: number, built = 0) {
    const u = this.make(team, 'str', s.id, s.name, x, z, yaw, s.hp, s.armor, 's'), turned = Math.abs(Math.sin(yaw)) > 0.7;
    u.str = s; u.hx = turned ? s.hz : s.hx; u.hz = turned ? s.hx : s.hz; u.h = s.h; u.r = Math.max(s.hx, s.hz); u.built = built; u.tr = 2.4; u.y = this.world.cellH(x, z);
    this.arm(u, s.w);
    if (s.solid) u.solid = this.world.addSolid({ x, z, hx: u.hx, hz: u.hz, y: u.y, h: s.h, kind: 'unit', hp: 1, dead: false, owner: u.id, team });
    return this.add(u);
  }
  build(team: Team, id: string, x: number, z: number, yaw: number): string | null {
    const err = this.canBuild(team, id, x, z);
    if (err) return err;
    const T = this.teams[team]; T.budget -= STR[id].cost; T.spent += STR[id].cost;
    this.putStruct(team, STR[id], x, z, yaw);
    return null;
  }
  private tickBuild(dt: number) {
    for (const t of [0, 1] as Team[]) {
      const T = this.teams[t];
      if ((T.laneT -= dt) <= 0) { T.laneT = rr(60, 120); T.lane = Math.floor(R() * 3); }
      if ((T.buildT -= dt) > 0) continue;
      T.buildT = rr(9, 18);
      if (T.budget < 230000 || this.units.reduce((n, u) => n + (u.team === t && u.str?.w.length && !u.dead ? 1 : 0), 0) > 8) continue;
      const e = this.teams[t ? 0 : 1], air = e.used.plane + e.used.heli + e.used.bomber;
      const list = T.stance === 'defend' ? ['taa', 'taa', air > 1 ? 'tsam' : 'tmg', 'tmg', 'rep', 'rad', 'bunk', 'hog', 'bag', 'store']
        : T.stance === 'attack' ? ['tat', 'post', 'mine', 'taa', 'tmg', 'bag', 'rep', 'bunk', 'store']
          : ['taa', air > 1 ? 'tsam' : 'tmg', 'tmg', 'tat', 'rad', 'rep', 'bunk', 'bag', 'mine', 'post', 'hog', 'store'],
        id = pickOf(list), lane = Math.floor(R() * 3), side = R() < 0.5 ? -1 : 1;
      if (id === 'store') {
        // склад — в опорной зоне снабжения (где возят грузовики и работают сапёры)
        const [sx, sz] = this.along(t, lane, Math.max(14, 318 + (t ? -1 : 1) * this.front[lane] - rr(35, 100)));
        this.build(t, id, sx + side * rr(8, 26), sz + rr(-8, 8), baseYaw(t));
        continue;
      }
      const [ax, az] = this.along(t, lane, Math.max(8, 318 + (t ? -1 : 1) * this.front[lane] - (id === 'mine' ? rr(40, 80) : rr(60, 200))));
      this.build(t, id, ax + side * (id === 'mine' ? rr(0, 4) : rr(10, 24)), az + rr(-6, 6), baseYaw(t));
    }
  }

  /* ---------------- урон ---------------- */

  damage(u: Unit, amt: number, by: Unit | null) {
    if (u.dead || this.phase === 'end') return;
    if (u.kind === 'bld') amt *= 1 + Math.max(0, this.t - RULES.raidStart) / 400;
    u.hp -= amt; u.hitT = 0.16;
    // под огнём бот уворачивается: рывком боком, пока не стихнет
    if (!u.ctl && u.ai && u.fm !== 's') u.ai.dodge = Math.max(u.ai.dodge, rr(0.7, 1.4));
    if (by?.who) u.lastBy = by.who;
    if (u.hp <= 0) this.kill(u, by);
  }

  kill(u: Unit, by: Unit | null) {
    if (u.dead) return;
    u.dead = true; u.hp = 0; u.deadT = 0; u.ctl = null;
    u.falling = u.air && u.fm !== 'w';
    if (u.solid) u.solid.dead = true;
    const E = this.teams[u.team ? 0 : 1], p = u.who, k = by?.who ?? u.lastBy;
    if (by || k) E.kills++;
    this.teams[u.team].lost++;
    if (p) { p.unit = null; p.state = 'dead'; p.t = p.role === 'guard' ? rr(12, 20) : p.human ? 3 : rr(4, 8); p.deaths++; }
    if (k && k.team !== u.team) k.kills++;
    if (u.kind === 'veh' || u.kind === 'bld' || p?.human || k?.human) this.say({ a: k?.name ?? (by ? by.name : undefined), at: k?.team ?? by?.team, b: u.kind === 'inf' ? u.name : `«${u.name}»`, bt: u.team, me: !!(k?.human || p?.human) });
    this.on.kill?.(u);
    if (u.kind === 'veh' && !u.falling) this.on.boom?.(u.x, u.y + 1, u.z, clamp(u.max / 520, 0.8, 2.6), 'he');
    if (u.kind === 'str') this.on.boom?.(u.x, u.y + 1, u.z, u.str!.mine ? 0.5 : 1.6, 'he');
    // вражеский склад взорван — трофей, содержимое сгорело вместе с ним
    if (u.kind === 'str' && u.key === 'store' && by && by.team !== u.team) {
      const B = this.teams[by.team]; B.budget += 25000; B.got += 25000;
      this.say({ text: `${FACTIONS[by.team].gen}: склад врага взорван — трофей $25 000` });
    }
    if (u.kind === 'bld') this.on.boom?.(u.x, u.y + 3, u.z, u.key === 'hq' ? 7 : 4.6, 'base');
    if (u.kind === 'bld' && u.key !== 'hq') { const hq = this.teams[u.team].hq; this.say({ text: `${u.name} ${FACTIONS[u.team].gen}: здание взорвано, штаб теряет ${Math.round(RULES.chain * 100)}%` }); this.damage(hq, hq.max * RULES.chain, by); }
    if (u.key === 'hq') { this.phase = 'end'; this.winner = u.team ? 0 : 1; this.endT = 0; this.shots = []; this.say({ text: `Штаб ${FACTIONS[u.team].gen} взорван. Победа ${FACTIONS[this.winner].gen}` }); this.on.end?.(this.winner); }
  }

  private explode(x: number, y: number, z: number, w: WeaponDef, by: Unit, direct: Unit | null) {
    if (w.splash <= 0) return;
    for (const e of this.units) {
      if (e.dead || e.team === by.team || e === direct) continue;
      const dx = Math.max(0, Math.abs(e.x - x) - e.hx), dz = Math.max(0, Math.abs(e.z - z) - e.hz), dy = Math.max(0, Math.abs(e.y + e.h / 2 - y) - e.h / 2), d = Math.hypot(dx, dy, dz);
      if (d < w.splash) this.damage(e, w.dmg * 0.62 * (1 - d / w.splash) * pierce(w.pen * 0.7, e.armor), by);
    }
    const a = this.world.near(x, z);
    if (a) for (const s of a) if (!s.dead && s.kind !== 'unit' && Math.abs(s.x - x) < s.hx + w.splash * 0.6 && Math.abs(s.z - z) < s.hz + w.splash * 0.6) this.hurtSolid(s, w.dmg * 0.7);
  }
  private hurtSolid(s: Solid, d: number) {
    if (s.dead || s.hp > 1e8) return;
    s.hp -= d;
    if (s.hp <= 0) { s.dead = true; this.on.solid?.(s); if (s.kind === 'house') this.on.boom?.(s.x, s.y + 2, s.z, 2.4, 'dirt'); }
  }

  boomSize(w: WeaponDef) { return clamp(w.splash * 0.22 + w.dmg / 900, 0.3, 7); }

  private impact(s: Shot, x: number, y: number, z: number, e: Unit | null, solid: Solid | null) {
    const w = s.w;
    if (e) this.damage(e, w.dmg * pierce(w.pen, e.armor), s.by);
    if (solid) this.hurtSolid(solid, w.dmg * (w.splash ? 1 : 0.4));
    if (w.splash > 0) {
      this.explode(x, y, z, w, s.by, e);
      const size = this.boomSize(w), g = this.world.ground(x, z), low = y - g < 2.5, wet = this.world.wet(x, z) && y < 1.5;
      this.on.boom?.(x, Math.max(y, wet ? 0 : g), z, size, wet ? 'water' : !low ? 'air' : e || solid ? 'he' : 'dirt');
      if (low && !wet && size >= 1.15 && w.kind !== 'f') { const r = this.world.crater(x, z, 1.4 + size * 1.5, size > 5 ? 3 : size > 2.4 ? 2 : 1); if (r) { this.on.terrain?.(r); this.craters.push({ x, z }); if (this.craters.length > 80) this.craters.shift(); } }
    } else this.on.hit?.(x, y, z, e ? (e.kind === 'inf' ? 'flesh' : e.kind === 'bld' ? 'stone' : 'metal') : solid ? 'stone' : 'dirt');
  }

  /* ---------------- стрельба ---------------- */

  private mp: [number, number, number] = [0, 0, 0];
  muzzle(u: Unit): [number, number, number] {
    const m = u.model, p = m.mz.length ? m.mz[u.mzI++ % m.mz.length] : ([0, u.gy, 1] as const), t = m.piv.turret;
    let x = p[0], y = p[1], z = p[2];
    if (t && u.fm !== 'p') {
      const gp = m.piv.gun ?? t, len = p[2] - gp[2], lz = gp[2] - t[2] + len * Math.cos(u.tp), lx = p[0] - t[0], c = Math.cos(u.ty), s = Math.sin(u.ty);
      y = p[1] + len * Math.sin(u.tp); x = t[0] + lx * c + lz * s; z = t[2] + lz * c - lx * s;
    }
    const c = Math.cos(u.yaw), s = Math.sin(u.yaw);
    this.mp[0] = u.x + x * c + z * s; this.mp[1] = u.y + y; this.mp[2] = u.z + z * c - x * s;
    return this.mp;
  }

  private fireAt(u: Unit, ws: WS, ax: number, ay: number, az: number, tgt: Unit | null) {
    const w = ws.d;
    if (ws.cd > 0 || ws.rl > 0 || ws.ammo <= 0) return false;
    // бот промахивается с вероятностью 2/3: уводим точку прицеливания мимо цели
    let miss = false;
    if (!u.ctl && tgt && w.kind !== 'x') {
      miss = R() >= 1 / 3;
      if (miss) {
        const fx = ax - u.x, fz = az - u.z, fd = Math.hypot(fx, fz) || 1;
        const off = (R() < 0.5 ? -1 : 1) * ((tgt.r || 1.5) + rr(1.5, 3.5) + fd * 0.015);
        ax += (-fz / fd) * off; az += (fx / fd) * off;
        ay += rr(-0.5, 1.5) + Math.abs(off) * 0.2;
      }
    }
    ws.ammo--; ws.cd = 60 / w.rpm;
    if (ws.ammo <= 0) ws.rl = w.reload;
    u.recoil = 1; u.shotAt = this.t;
    const [mx, my, mz] = this.muzzle(u);
    if (w.kind === 'x') { this.explode(u.x, u.y, u.z, w, u, null); if (tgt && !tgt.dead && Math.hypot(tgt.x - u.x, tgt.z - u.z) < tgt.r + 5) this.damage(tgt, w.dmg * pierce(w.pen, tgt.armor), u); this.on.boom?.(u.x, u.y, u.z, 1.9, 'he'); u.air = false; this.kill(u, null); return true; }
    let dx = ax - mx, dy = ay - my, dz = az - mz;
    const hd = Math.hypot(dx, dz) || 1, d = Math.hypot(hd, dy) || 1;
    for (let i = 0; i < w.pellets; i++) {
      let vx: number, vy: number, vz: number, life = (w.range * 1.25) / Math.max(20, w.vel);
      if (w.kind === 'a' || w.kind === 'k') {
        const s = w.spread * (u.ctl ? 0.5 : 1), T = Math.max(0.45, hd / w.vel), ex = ax + rr(-1, 1) * hd * s, ez = az + rr(-1, 1) * hd * s;
        vx = (ex - mx) / T; vz = (ez - mz) / T; vy = dy / T + 0.5 * G_ACC * T; life = T + 3;
      } else if (w.kind === 'd') { vx = u.vx + rr(-1, 1); vy = Math.min(0, u.vy * 0.5) - 1; vz = u.vz + rr(-1, 1); life = 14; }
      else {
        const s = w.spread * (u.ctl ? 0.6 : 1), v = w.kind === 'm' ? w.vel * 0.55 : w.vel;
        vx = (dx / d + rr(-s, s)) * v; vy = (dy / d + rr(-s, s)) * v; vz = (dz / d + rr(-s, s)) * v;
        if (w.kind === 'm') { life = (w.range * 1.7) / w.vel; if (w.cat === 'sam') vy += w.vel * 0.3; if (w.id === 'bgl') { vx = u.vx; vy = -3; vz = u.vz; } }
      }
      this.shots.push({ id: this.uid++, w, x: mx, y: my, z: mz, vx, vy, vz, t: 0, life, team: u.team, by: u, tgt: w.kind === 'm' && !miss ? tgt : null, aa: w.tgt === 'a' && w.splash > 0 });
      dx = ax - mx; dy = ay - my; dz = az - mz;
    }
    const L = Math.hypot(dx, dy, dz) || 1;
    this.on.shot?.(u, w, mx, my, mz, dx / L, dy / L, dz / L);
    return true;
  }

  private tickShots(dt: number) {
    const out: Shot[] = [];
    for (const s of this.shots) {
      const w = s.w;
      s.t += dt;
      if (w.kind === 'a' || w.kind === 'k' || w.kind === 'd') s.vy -= G_ACC * dt;
      else if (w.kind === 's') s.vy -= 3 * dt;
      else if (w.kind === 'm') {
        const v = Math.min(w.vel, Math.hypot(s.vx, s.vy, s.vz) + w.vel * 0.9 * dt), e = s.tgt;
        let dx = s.vx, dy = s.vy, dz = s.vz;
        if (e && !e.gone && (!e.dead || e.falling)) {
          const d = Math.hypot(e.x - s.x, e.z - s.z), T = d / v;
          dx = e.x + e.vx * T * 0.7 - s.x; dy = e.y + e.h * 0.5 + e.vy * T * 0.7 + (w.tgt === 'g' ? Math.min(9, d * 0.09) : 0) - s.y; dz = e.z + e.vz * T * 0.7 - s.z;
          if (e.air && d < 70 && e.flare <= 0 && !e.dead && (!e.ctl || e.ctl.jump)) { e.flare = 11; this.on.hit?.(e.x, e.y, e.z, 'metal'); if (R() < 0.62) s.tgt = null; }
        }
        const l = Math.hypot(dx, dy, dz) || 1, cv = Math.hypot(s.vx, s.vy, s.vz) || 1, k = Math.min(1, (w.tgt === 'a' ? 3.4 : 2.6) * dt);
        s.vx = s.vx / cv + (dx / l - s.vx / cv) * k; s.vy = s.vy / cv + (dy / l - s.vy / cv) * k; s.vz = s.vz / cv + (dz / l - s.vz / cv) * k;
        const n = Math.hypot(s.vx, s.vy, s.vz) || 1; s.vx *= v / n; s.vy *= v / n; s.vz *= v / n;
      } else if (w.kind === 'f') { s.vy -= 4 * dt; s.vx *= 1 - dt; s.vz *= 1 - dt; }
      const nx = s.x + s.vx * dt, ny = s.y + s.vy * dt, nz = s.z + s.vz * dt;
      if (s.t > s.life) { if (s.aa) this.impact(s, nx, ny, nz, null, null); continue; }
      const sx = nx - s.x, sy = ny - s.y, sz = nz - s.z, ll = sx * sx + sy * sy + sz * sz || 1, pad = s.aa ? w.splash * 0.55 : w.splash > 0 ? 0.35 : 0.12;
      let best: Unit | null = null, bt = 2;
      for (const e of this.units) {
        if (e.team === s.team || e.dead) continue;
        const cx = e.x - s.x, cy = e.y + e.h * 0.5 - s.y, cz = e.z - s.z, R0 = e.r + e.h * 0.5 + pad;
        const t = clamp((cx * sx + cy * sy + cz * sz) / ll, 0, 1), qx = cx - sx * t, qy = cy - sy * t, qz = cz - sz * t;
        if (qx * qx + qy * qy + qz * qz > R0 * R0 + 40) continue;
        // точная проверка: столкновение с габаритом
        const hit = e.kind === 'bld' || e.kind === 'str' ? this.segBox(s.x, s.y, s.z, sx, sy, sz, e.x - e.hx - pad, e.y, e.z - e.hz - pad, e.x + e.hx + pad, e.y + e.h, e.z + e.hz + pad)
          : qx * qx + qz * qz < (e.r + pad) ** 2 && Math.abs(qy) < e.h * 0.5 + pad + 0.15 ? t : -1;
        if (hit >= 0 && hit < bt) { bt = hit; best = e; }
      }
      let so: Solid | null = null;
      if (s.t > 0.03) { const a = this.world.near(nx, nz); if (a) for (const o of a) if (!o.dead && o.kind !== 'unit' && !(o.kind === 'bag' && s.t < 0.25)) { const t = this.segBox(s.x, s.y, s.z, sx, sy, sz, o.x - o.hx, o.y - 1, o.z - o.hz, o.x + o.hx, o.y + o.h, o.z + o.hz); if (t >= 0 && t < bt) { bt = t; so = o; best = null; } } }
      if (best || so) { this.impact(s, s.x + sx * bt, s.y + sy * bt, s.z + sz * bt, best, so); continue; }
      if (ny < this.world.ground(nx, nz) || (ny < 0 && this.world.wet(nx, nz))) { this.impact(s, nx, this.world.ground(nx, nz) + 0.1, nz, null, null); continue; }
      s.x = nx; s.y = ny; s.z = nz;
      out.push(s);
    }
    this.shots = this.phase === 'end' ? [] : out;
  }
  private segBox(x: number, y: number, z: number, dx: number, dy: number, dz: number, x0: number, y0: number, z0: number, x1: number, y1: number, z1: number) {
    let a = 0, b = 1;
    for (const [o, d, lo, hi] of [[x, dx, x0, x1], [y, dy, y0, y1], [z, dz, z0, z1]]) {
      if (Math.abs(d) < 1e-9) { if (o < lo || o > hi) return -1; continue; }
      let p = (lo - o) / d, q = (hi - o) / d;
      if (p > q) [p, q] = [q, p];
      a = Math.max(a, p); b = Math.min(b, q);
      if (a > b) return -1;
    }
    return a;
  }

  /* ---------------- движение ---------------- */

  private collide(u: Unit, r: number) {
    const a = this.world.near(u.x, u.z);
    if (!a) return;
    for (const s of a) {
      if (s.dead || u.y > s.y + s.h - 0.4) continue;
      const cx = clamp(u.x, s.x - s.hx, s.x + s.hx), cz = clamp(u.z, s.z - s.hz, s.z + s.hz), dx = u.x - cx, dz = u.z - cz, d2 = dx * dx + dz * dz;
      if (d2 >= r * r) continue;
      if (s.kind === 'bag' && u.kind === 'veh' && u.max > 500) { this.hurtSolid(s, 1e6); continue; }
      if (d2 > 1e-6) { const d = Math.sqrt(d2), k = (r - d) / d; u.x += dx * k; u.z += dz * k; }
      else { const ex = s.hx + r - Math.abs(u.x - s.x), ez = s.hz + r - Math.abs(u.z - s.z); if (ex < ez) u.x += Math.sign(u.x - s.x || 1) * ex; else u.z += Math.sign(u.z - s.z || 1) * ez; }
    }
  }

  private drive(u: Unit, thr: number, turn: number, dt: number) {
    const w = this.world, max = u.spd * (w.wet(u.x, u.z) ? 0.42 : 1), want = thr * max * (thr < 0 ? 0.5 : 1), acc = u.spd * 0.8;
    u.speed += clamp(want - u.speed, -acc * 2 * dt, acc * dt);
    const tr = u.turn * (0.55 + 0.45 * clamp(Math.abs(u.speed) / 5, 0, 1));
    u.yaw = wrap(u.yaw + clamp(turn, -1, 1) * tr * dt * (u.speed < -0.5 ? -1 : 1));
    const ox = u.x, oz = u.z, s = Math.sin(u.yaw), c = Math.cos(u.yaw), g0 = w.ground(u.x, u.z), sg = Math.sign(thr || u.speed || 1);
    let mvx = s * u.speed, mvz = c * u.speed;
    const rise = w.ground(u.x + s * 2.4 * sg, u.z + c * 2.4 * sg) - g0;
    if (rise > 3.4) {
      // уступ впереди: скольжение вдоль склона вместо вечного торможения
      const base = Math.atan2(mvx, mvz);
      let slid = false;
      for (const da of [0.55, -0.55, 1.1, -1.1, 1.6, -1.6]) {
        const r2 = w.ground(u.x + Math.sin(base + da) * 2.4, u.z + Math.cos(base + da) * 2.4) - g0;
        if (r2 <= 3.4) { mvx = Math.sin(base + da) * u.speed; mvz = Math.cos(base + da) * u.speed; slid = true; break; }
      }
      if (!slid) {
        u.speed *= 1 - Math.min(1, 9 * dt);
        // аварийный рывок: откат с доворотом, чтобы не впечататься в рельеф насовсем
        if (thr !== 0 && Math.abs(u.speed) < u.spd * 0.08) {
          if ((u.uk -= dt) <= 0) { u.speed = -Math.sign(thr) * u.spd * 0.4; u.yaw = wrap(u.yaw + (R() < 0.5 ? -1 : 1) * 0.7); u.uk = rr(1.1, 1.8); }
        } else u.uk = 1.2;
      } else u.uk = 1.2;
    } else u.uk = 1.2;
    u.x = clamp(u.x + mvx * dt, -HALF + 30, HALF - 30); u.z = clamp(u.z + mvz * dt, -HALF + 24, HALF - 24);
    this.collide(u, Math.min(u.hx, u.hz) + 0.2);
    u.vx = (u.x - ox) / dt; u.vz = (u.z - oz) / dt; u.vy = 0;
    const g = w.ground(u.x, u.z), L = u.hz * 0.8, Wd = u.hx * 0.8, k = Math.min(1, dt * 7);
    u.y += (g - u.y) * Math.min(1, dt * 11);
    u.pitch += (Math.atan2(w.ground(u.x + s * L, u.z + c * L) - w.ground(u.x - s * L, u.z - c * L), 2 * L) - u.pitch) * k;
    u.roll += (Math.atan2(w.ground(u.x + c * Wd, u.z - s * Wd) - w.ground(u.x - c * Wd, u.z + s * Wd), 2 * Wd) - (u.veh?.cls === 'moto' ? turn * u.speed * 0.013 : 0) - u.roll) * k;
  }

  private walk(u: Unit, mx: number, mz: number, k: number, dt: number) {
    const w = this.world, sp = u.spd * k * (w.wet(u.x, u.z) ? 0.5 : 1), l = Math.hypot(mx, mz), ox = u.x, oz = u.z;
    if (l > 0.05) { u.x = clamp(u.x + (mx / l) * sp * dt, -HALF + 30, HALF - 30); u.z = clamp(u.z + (mz / l) * sp * dt, -HALF + 24, HALF - 24); }
    this.collide(u, 0.5);
    u.vx = (u.x - ox) / dt; u.vz = (u.z - oz) / dt;
    const v = Math.hypot(u.vx, u.vz); u.speed += (v - u.speed) * Math.min(1, dt * 12);
    const g = w.ground(u.x, u.z);
    if (u.alt > 0 || u.vy > 0) { u.vy -= G_ACC * dt; u.alt = Math.max(0, u.alt + u.vy * dt); if (u.alt === 0) u.vy = 0; }
    u.y = u.alt > 0 ? g + u.alt : u.y + (g - u.y) * Math.min(1, dt * 14);
  }

  private fly(u: Unit, dx: number, dy: number, dz: number, thr: number, dt: number) {
    const w = this.world, l = Math.hypot(dx, dy, dz) || 1, err = wrap(Math.atan2(dx, dz) - u.yaw), rate = clamp(err * 1.9, -u.turn, u.turn);
    u.yaw = wrap(u.yaw + rate * dt);
    u.roll += (clamp(-rate * 1.1, -1.15, 1.15) - u.roll) * Math.min(1, dt * 3.2);
    u.pitch += clamp(clamp(Math.asin(dy / l), -0.85, 0.65) - u.pitch, -u.turn * 0.75 * dt, u.turn * 0.75 * dt);
    u.speed += (u.spd * thr - u.speed) * Math.min(1, dt * 0.8);
    const c = Math.cos(u.pitch);
    u.vx = Math.sin(u.yaw) * c * u.speed; u.vy = Math.sin(u.pitch) * u.speed; u.vz = Math.cos(u.yaw) * c * u.speed;
    u.x = clamp(u.x + u.vx * dt, -HALF - 60, HALF + 60); u.y += u.vy * dt; u.z = clamp(u.z + u.vz * dt, -HALF - 60, HALF + 60);
    const g = w.ground(u.x, u.z) + (u.veh?.dom === 'd' ? 4 : 7);
    if (u.y < g) { u.y += (g - u.y) * Math.min(1, dt * 8); u.pitch = Math.max(u.pitch, 0.06); }
    u.y = Math.min(u.y, 170);
  }

  private hover(u: Unit, thr: number, side: number, turn: number, alt: number, dt: number) {
    u.yaw = wrap(u.yaw + clamp(turn, -1, 1) * u.turn * dt);
    u.speed += (thr * u.spd - u.speed) * Math.min(1, dt * 1.3); u.side += (side * u.spd * 0.5 - u.side) * Math.min(1, dt * 1.3);
    const s = Math.sin(u.yaw), c = Math.cos(u.yaw), g = this.world.ground(u.x, u.z);
    u.vx = s * u.speed + c * u.side; u.vz = c * u.speed - s * u.side;
    u.x = clamp(u.x + u.vx * dt, -HALF, HALF); u.z = clamp(u.z + u.vz * dt, -HALF, HALF);
    const near = Math.max(g, this.world.ground(u.x + u.vx * 0.7, u.z + u.vz * 0.7));
    u.vy += (clamp((near + alt - u.y) * 1.3, -11, 11) - u.vy) * Math.min(1, dt * 2.5);
    u.y = Math.max(g, u.y + u.vy * dt);
    u.pitch += (-(u.speed / u.spd) * 0.3 - u.pitch) * Math.min(1, dt * 2.6);
    u.roll += (-(u.side / u.spd) * 0.5 - turn * (u.speed / u.spd) * 0.3 - u.roll) * Math.min(1, dt * 2.6);
  }

  /* ---------------- боты ---------------- */

  private acquire(u: Unit): Unit | null {
    let a: Unit | null = null, b: Unit | null = null, sa = 1e9, sb = 1e9;
    const pen = Math.max(...u.ws.map((s) => s.d.pen)), aa = u.ra > u.rg, arc = u.ws[0]?.d.kind === 'a' || u.ws[0]?.d.kind === 'k', my = u.y + u.gy, big = pen > 200;
    for (const e of this.units) {
      if (e.team === u.team || e.dead || e.str?.mine || e.ride) continue;
      const rg = (e.air ? u.ra : u.rg) * u.boost;
      if (!rg) continue;
      const dx = e.x - u.x, dz = e.z - u.z, d = Math.hypot(dx, dz) - (e.kind === 'bld' ? e.r : 0);
      if (d > rg || (arc && d < 26)) continue;
      let s = d;
      if (e.kind === 'bld') s += arc ? 20 : 34; else if (e.kind === 'str') s += e.ws.length ? 6 : 95;
      if (e.kind === 'inf' && big) s += 46;
      if (e.armor > 90 && pen < 70) s += 130;
      if (aa && e.air) s -= 200;
      if (e === u.tgt) s -= 22;
      // наводка патруля: вся техника подтягивается к отмеченной цели
      if (this.spot && this.spot.team === u.team && this.t - this.spot.t < 25 && Math.hypot(e.x - this.spot.x, e.z - this.spot.z) < 70) s -= 80;
      if (s < sa) { sb = sa; b = a; sa = s; a = e; } else if (s < sb) { sb = s; b = e; }
    }
    if (arc || !a) return a;
    const see = (e: Unit) => e.air || this.world.los(u.x, my, u.z, e.x, e.y + Math.max(1.2, e.h * 0.7), e.z);
    return see(a) ? a : b && see(b) ? b : null;
  }

  private turnTo(u: Unit, ax: number, ay: number, az: number, w: WeaponDef, dt: number) {
    const hd = Math.hypot(ax - u.x, az - u.z), want = Math.atan2(ax - u.x, az - u.z), my = u.y + u.gy;
    let err: number;
    if (u.turret) { const l = wrap(want - u.yaw), k = u.tr * dt; u.ty = wrap(u.ty + clamp(wrap(l - u.ty), -k, k)); err = Math.abs(wrap(l - u.ty)); }
    else { const k = 7 * dt; u.yaw = wrap(u.yaw + clamp(wrap(want - u.yaw), -k, k)); err = Math.abs(wrap(want - u.yaw)); }
    let p = Math.atan2(ay - my, hd);
    if (w.kind === 'a' || w.kind === 'k') { const T = Math.max(0.45, hd / w.vel); p = Math.atan2((ay - my) / T + 0.5 * G_ACC * T, hd / T); }
    if (w.cat === 'sam') p = Math.max(p, 0.35);
    p = clamp(p, -0.3, 1.35);
    u.tp += clamp(p - u.tp, -1.8 * dt, 1.8 * dt);
    return err < 0.075 && Math.abs(p - u.tp) < 0.14;
  }

  /** Есть ли траектория для выстрела: прямой — прямая видимость, навесной — перелёт преграды */
  private shotClear(u: Unit, t: Unit, w: WeaponDef): boolean {
    const my = u.y + u.gy;
    if (w.kind === 'a' || w.kind === 'k') {
      const dx = t.x - u.x, dz = t.z - u.z, hd = Math.hypot(dx, dz), ay = t.y + t.h * 0.5;
      const T = Math.max(0.45, hd / Math.max(20, w.vel)), vy = (ay - my) / T + 0.5 * G_ACC * T;
      const n = clamp(Math.floor(hd / 10), 4, 16);
      for (let i = 1; i < n; i++) {
        const s = i / n, px = u.x + dx * s, pz = u.z + dz * s, tt = T * s;
        const py = my + vy * tt - 0.5 * G_ACC * tt * tt - 0.4;
        if (this.world.ground(px, pz) > py) return false;
        const a = this.world.near(px, pz);
        if (a) for (const o of a) if (!o.dead && o.kind !== 'unit' && o.y + o.h > py && Math.abs(o.x - px) < o.hx + 1 && Math.abs(o.z - pz) < o.hz + 1) return false;
      }
      return true;
    }
    return this.world.los(u.x, my, u.z, t.x, t.y + Math.max(1.2, t.h * 0.7), t.z);
  }

  private engage(u: Unit, t: Unit, dt: number): boolean {
    const d = Math.max(1, Math.hypot(t.x - u.x, t.z - u.z) - (t.kind === 'bld' ? t.r * 0.8 : 0));
    let bi = -1, bs = -1;
    u.ws.forEach((s, i) => {
      if (!usable(s.d, t.air) || d > s.d.range * u.boost) return;
      const q = dps(s.d) * pierce(s.d.pen, t.armor) * (s.rl > 0 ? 0.5 : 1) * (i === u.wi ? 1.2 : 1);
      if (q > bs) { bs = q; bi = i; }
    });
    if (bi < 0) { u.ai.clear = true; return false; }
    u.wi = bi;
    const lead = (w: WeaponDef) => (w.kind === 'm' || !w.vel ? 0 : d / w.vel), m = u.ws[bi].d, L = lead(m);
    // не стрелять в стенку: раз в 0,3 с сверяем траекторию, иначе бот ищет позицию
    if ((u.ai.los -= dt) <= 0) { u.ai.los = 0.3; u.ai.clear = this.shotClear(u, t, m); }
    const aimed = this.turnTo(u, t.x + t.vx * L, t.y + t.h * 0.5 + t.vy * L, t.z + t.vz * L, m, dt) && u.built >= 1;
    if (!u.ai.clear) return false;
    if (aimed)
      for (const s of u.ws) if (usable(s.d, t.air) && d <= s.d.range * u.boost && s.cd <= 0 && s.rl <= 0) { const q = lead(s.d); this.fireAt(u, s, t.x + t.vx * q, t.y + t.h * (t.kind === 'inf' ? 0.6 : 0.5) + t.vy * q, t.z + t.vz * q, t); }
    return true;
  }

  private groundAI(u: Unit, dt: number) {
    const a = u.ai, t = u.tgt, foot = u.fm === 'w', lim = Math.min(u.rg || 60, 400);
    // идёт к своей технике и садится
    if (a.rideId) {
      const v = this.units.find((x) => x.id === a.rideId);
      if (!v || v.dead || v.gone || this.riders(v) >= this.capOf(v)) a.rideId = 0;
      // порог с учётом ширины машины: расталкивание не даёт подойти ближе
      else if (Math.hypot(v.x - u.x, v.z - u.z) < Math.max(3.2, v.hx + 1)) { u.ride = v; a.rideId = 0; return; }
      else { this.walk(u, v.x - u.x, v.z - u.z, 1, dt); u.yaw = wrap(u.yaw + clamp(wrap(Math.atan2(v.x - u.x, v.z - u.z) - u.yaw), -6 * dt, 6 * dt)); return; }
    }
    let gx: number, gz: number, thr = 1;
    if (a.mode === 'assault' && a.path.length) {
      const last = a.path.length - 1;
      while (a.i < last && Math.hypot(a.path[a.i][0] - u.x, a.path[a.i][1] - u.z) < (foot ? 7 : 10)) a.i++;
      const [px, pz] = a.path[a.i], [qx, qz] = a.path[Math.max(0, a.i - 1)], l = Math.hypot(px - qx, pz - qz) || 1, wide = Math.abs(pz - riverZ(px)) < 46 ? 3.4 : Math.abs(pz) > BASE_Z - 130 ? 5 : foot ? 15 : 8;
      gx = px + ((pz - qz) / l) * a.off * wide; gz = pz - ((px - qx) / l) * a.off * wide;
      if (a.i === last && Math.hypot(gx - u.x, gz - u.z) < 8) thr = 0;
    } else {
      gx = a.px; gz = a.pz;
      if (Math.hypot(gx - u.x, gz - u.z) < 6) {
        thr = 0;
        if (a.mode === 'defend' && (a.re -= dt) < 0) { a.re = rr(8, 20); const [nx, nz] = toWorld(u.team, rr(-74, 74), pickOf([rr(60, 68), rr(78, 104), rr(24, 40)])); a.px = nx; a.pz = nz; }
        // патруль дошёл до точки — идёт к следующей в захваченной зоне
        else if (a.mode === 'patrol' && (a.re -= dt) < 0) { a.re = rr(9, 16); const [nx, nz] = this.patrolPoint(u.team); a.px = nx; a.pz = nz; }
      }
      // сначала выезд по дороге, потом к позиции
      if (thr && a.path.length && a.i < 4 && Math.abs(u.z) > BASE_Z - 76) { const p = a.path[a.i]; if (Math.hypot(p[0] - u.x, p[1] - u.z) < 9) a.i++; else { gx = p[0]; gz = p[1]; } }
      if (a.mode === 'support' && (a.re -= dt) < 0) { a.re = rr(9, 16); let best: Unit | null = null, q = 0; for (const f of this.units) if (f.team === u.team && !f.dead && f !== u && f.fm !== 's' && !f.air && (1 - f.hp / f.max) > q && Math.hypot(f.x - u.x, f.z - u.z) < 220) { q = 1 - f.hp / f.max; best = f; } if (best) { a.px = best.x + rr(-7, 7); a.pz = best.z + rr(5, 9) * (u.team ? 1 : -1); } }
    }
    let fight = false;
    if (t) {
      const d = Math.hypot(t.x - u.x, t.z - u.z) - (t.kind === 'bld' ? t.r : 0);
      fight = this.engage(u, t, dt);
      if (!fight && !u.ai.clear) {
        // в стенку/склон стрелять некуда — фланкируем, ищем позицию с траекторией
        const ang = Math.atan2(t.x - u.x, t.z - u.z) + (a.off >= 0 ? 1 : -1) * rr(0.9, 1.4);
        gx = u.x + Math.sin(ang) * 26; gz = u.z + Math.cos(ang) * 26; thr = 0.9;
        if (Math.hypot(gx - u.x, gz - u.z) < 6) a.off = a.off >= 0 ? -1 : 1;
      } else if (fight && a.mode === 'assault') {
        const stand = t.kind === 'bld' ? lim * 0.55 : foot ? lim * 0.8 : lim * 0.82;
        if (d < stand) { a.hold += dt; thr = a.hold > a.pat ? 0.5 : 0; if (a.hold > a.pat + 3.5) { a.hold = 0; a.pat = rr(3, foot ? 7 : 11); } } else thr = 0.8;
        if (t.kind === 'bld' && d < 34) thr = 0;
      } else if (fight && a.mode === 'arty') thr = 0;
    } else { a.hold = Math.max(0, a.hold - dt); if (u.turret) { u.ty *= 1 - Math.min(1, dt * 1.5); u.tp += (0 - u.tp) * Math.min(1, dt * 1.5); } }
    // окопы: обороняющаяся пехота ставит мешки перед собой — ровным рядом на одной линии
    if (foot && a.mode === 'defend' && thr <= 0 && (a.dig -= dt) <= 0) {
      a.dig = rr(11, 19);
      const bx = u.x + Math.sin(u.yaw) * 5.5 + Math.sin(u.yaw + Math.PI / 2) * rr(-0.8, 0.8);
      const bz = u.z + Math.cos(u.yaw) * 5.5 + Math.cos(u.yaw + Math.PI / 2) * rr(-0.8, 0.8);
      this.build(u.team, 'bag', bx, bz, u.yaw);
    }
    // только что получили урон — рывком боком, пока не стихнет
    if (a.dodge > 0) {
      a.dodge -= dt;
      const base = t ? Math.atan2(u.x - t.x, u.z - t.z) : u.yaw + Math.PI;
      const wob = Math.sin(this.t * 7 + u.id) * 0.9;
      gx = u.x + Math.sin(base + wob) * 16; gz = u.z + Math.cos(base + wob) * 16;
      thr = foot ? 1 : 0.95;
    }
    const dx = gx - u.x, dz = gz - u.z, busy = !!t && this.t - u.shotAt < 1.2;
    if (foot) {
      if (thr <= 0) {
        if (t) {
          // под огнём пехота не стоит столбом — боком зигзагом, не сходя с прицела
          const side = Math.sin(this.t * 2.6 + u.id * 1.3) > 0 ? 1 : -1;
          const ang = Math.atan2(t.x - u.x, t.z - u.z) + side * 1.45;
          this.walk(u, Math.sin(ang), Math.cos(ang), 0.7, dt);
        } else this.walk(u, 0, 0, 0, dt);
      } else {
        let wx = dx, wz = dz;
        // пехота не втыкается в стену — уходит боком вдоль препятствия
        if (thr > 0.3) {
          const dl = Math.hypot(wx, wz) || 1, px2 = u.x + (wx / dl) * (u.r + 1.7), pz2 = u.z + (wz / dl) * (u.r + 1.7);
          if ((this.world.near(px2, pz2) ?? []).some((s) => !s.dead && s.kind !== 'bag' && u.y <= s.y + s.h - 0.4 && Math.abs(s.x - px2) < s.hx + u.r && Math.abs(s.z - pz2) < s.hz + u.r)) {
            const ang = Math.atan2(wx, wz) + (a.off >= 0 ? 1 : -1) * 1.25;
            wx = Math.sin(ang) * dl; wz = Math.cos(ang) * dl;
          }
        }
        this.walk(u, wx, wz, thr * (t ? 0.85 : 1), dt);
        if (!busy) { const k = 6 * dt; u.yaw = wrap(u.yaw + clamp(wrap(Math.atan2(wx, wz) - u.yaw), -k, k)); u.tp *= 0.9; }
      }
    } else {
      const err = wrap(Math.atan2(dx, dz) - u.yaw);
      let turn = clamp(err * 2.4, -1, 1);
      if (Math.abs(err) > 1) thr *= 0.3;
      // зигзаг под огнём: машина не стоит мишенью
      if (t && fight && thr > 0) turn = clamp(turn + Math.sin(this.t * 1.9 + u.id * 1.7) * 0.5, -1, 1);
      if (a.back > 0) { a.back -= dt; thr = -0.8; turn = a.off > 0 ? 0.8 : -0.8; }
      // обход стен: если впереди твёрдое препятствие — доворачиваем вдоль него мягко, не тараним
      if (thr > 0 && a.back <= 0) {
        const probe = u.hz + 4.5, hx2 = u.x + Math.sin(u.yaw) * probe, hz2 = u.z + Math.cos(u.yaw) * probe;
        const hit = (this.world.near(hx2, hz2) ?? []).find((s) => !s.dead && s.kind !== 'bag' && u.y <= s.y + s.h - 0.4 && Math.abs(s.x - hx2) < s.hx + u.hx && Math.abs(s.z - hz2) < s.hz + u.hz);
        if (hit) {
          const lat = (hit.x - u.x) * Math.cos(u.yaw) - (hit.z - u.z) * Math.sin(u.yaw);
          turn = Math.abs(lat) < 0.6 ? (a.off >= 0 ? 1 : -1) : lat > 0 ? -1 : 1;
          thr = Math.min(thr, 0.5); // не давим в стену — объезжаем
        }
      }
      // не втыкаться в хвост колонны у ворот; если колонна встала намертво — прорываемся
      let queued = false;
      if (thr > 0) {
        const qx = u.x + Math.sin(u.yaw) * (u.hz + 4.2), qz = u.z + Math.cos(u.yaw) * (u.hz + 4.2);
        for (const f of this.units) {
          if (f === u || f.dead || f.team !== u.team || f.fm !== 'g' || Math.abs(f.speed) > 2.5) continue;
          if (Math.sin(f.yaw) * Math.sin(u.yaw) + Math.cos(f.yaw) * Math.cos(u.yaw) < 0.25) continue;
          if (Math.hypot(f.x - qx, f.z - qz) < f.hx + 2.8) { queued = true; break; }
        }
        if (queued) { thr = 0; a.wait += dt; } else a.wait = 0;
      } else a.wait = 0;
      if (a.wait > 3.5) { a.wait = 0; a.back = 1.2; a.off = rr(-1, 1); a.stuckN++; } // рывок назад и вбок
      this.drive(u, thr, thr === 0 ? 0 : turn, dt);
    }
    if (thr > 0.3) {
      a.stuck += dt;
      if (a.stuck > 2) {
        if (Math.hypot(u.x - a.lx, u.z - a.lz) < (foot ? 1.6 : 2)) {
          a.stuckN++;
          a.back = 1.1 + Math.min(1.4, a.stuckN * 0.35);
          a.off = rr(-1, 1);
          if (foot) u.x += rr(-3, 3);
          else if (a.stuckN >= 3) {
            // намертво застряли — краткий рывок на свободное место рядом
            for (let k = 0; k < 8; k++) {
              const ang = u.yaw + (k % 2 ? 1 : -1) * (1.2 + k * 0.22), dist = 4 + k * 1.6;
              const nx = u.x + Math.sin(ang) * dist, nz = u.z + Math.cos(ang) * dist;
              if ((this.world.near(nx, nz) ?? []).some((s) => !s.dead && u.y <= s.y + s.h - 0.4 && Math.abs(s.x - nx) < s.hx + u.hx + 0.4 && Math.abs(s.z - nz) < s.hz + u.hz + 0.4)) continue;
              if (this.units.some((q) => q !== u && !q.dead && (q.fm === 'g' || q.fm === 'w') && Math.hypot(q.x - nx, q.z - nz) < q.r + u.r + 1.2)) continue;
              u.x = nx; u.z = nz; a.stuckN = 0; a.back = 0; break;
            }
          }
        } else a.stuckN = 0;
        a.stuck = 0; a.lx = u.x; a.lz = u.z;
      }
    }
  }

  private heliAI(u: Unit, dt: number) {
    const a = u.ai, t = u.tgt, quad = u.veh?.dom === 'd', s = u.team ? -1 : 1;
    let gx: number, gz: number, alt = quad ? 15 : 20 + 9 * (a.off + 1);
    if (t) {
      const d = Math.hypot(t.x - u.x, t.z - u.z) - (t.kind === 'bld' ? t.r : 0), w = u.ws[0].d;
      if (w.kind === 'x' || w.kind === 'd') {
        if (w.kind === 'x' && d < 26) alt = Math.max(1, d * 0.42);
        const err = wrap(Math.atan2(t.x - u.x, t.z - u.z) - u.yaw);
        this.hover(u, Math.abs(err) < 0.6 ? clamp(d / 14, 0.12, 1) : 0.1, 0, err * 2.5, alt, dt);
        if (w.kind === 'x' ? d < 3.6 && u.y - t.y < 5 : d < 3) this.fireAt(u, u.ws[0], t.x, t.y, t.z, t);
        return;
      }
      const err = wrap(Math.atan2(t.x - u.x, t.z - u.z) - u.yaw), stand = Math.min(...u.ws.map((q) => q.d.range)) * 0.72;
      a.pt += dt;
      this.hover(u, d > stand ? 0.75 : d < stand * 0.55 ? -0.4 : 0, Math.sin(a.pt * 0.45 + a.off * 3) * 0.7, err * 2.2, alt, dt);
      if (Math.abs(err) < 0.7) this.engage(u, t, dt);
      return;
    }
    while (a.i < a.path.length - 1 && Math.hypot(a.path[a.i][0] - u.x, a.path[a.i][1] - u.z) < 32) a.i++;
    [gx, gz] = a.path[Math.max(a.i, 5)] ?? [0, 0];
    if (gz * s > 330) gz = 330 * s;
    const err = wrap(Math.atan2(gx - u.x, gz - u.z) - u.yaw);
    this.hover(u, u.alt < 5 && u.y - this.world.ground(u.x, u.z) < 7 ? 0 : Math.abs(err) < 0.9 ? 0.85 : 0.25, 0, err * 1.8, alt, dt);
  }

  private planeAI(u: Unit, dt: number) {
    const a = u.ai, s = u.team ? -1 : 1, cls = u.veh!.cls, w = this.world;
    if (u.taxi) {
      u.speed += u.spd * 0.24 * dt; u.x += Math.sin(u.yaw) * u.speed * dt; u.z += Math.cos(u.yaw) * u.speed * dt; u.vx = Math.sin(u.yaw) * u.speed; u.vz = Math.cos(u.yaw) * u.speed; u.y = w.ground(u.x, u.z);
      if (u.speed > u.spd * 0.72) { u.taxi = false; a.phase = 'away'; a.pt = 2.4; }
      return;
    }
    if ((a.re -= dt) <= 0 || !u.tgt || u.tgt.dead) {
      a.re = rr(3, 5);
      let best: Unit | null = null, bs = 1e9;
      const reach = cls === 'bomber' || cls === 'drone' ? 2000 : 620;
      for (const e of this.units) {
        if (e.team === u.team || e.dead || e.str?.mine) continue;
        if (e.air ? !u.ra : !u.rg) continue;
        const d = Math.hypot(e.x - u.x, e.z - u.z);
        if (d > reach) continue;
        let q = d + R() * 90;
        // наводка патруля: авиация бьёт по отмеченной цели
        if (this.spot && this.spot.team === u.team && this.t - this.spot.t < 25 && Math.hypot(e.x - this.spot.x, e.z - this.spot.z) < 70) q -= 450;
        if (cls === 'fighter') q += e.air ? -400 : 160; else if (e.air) q += 300;
        if (cls === 'bomber') { if (e.kind === 'inf') continue; q = e.key === 'hq' ? R() * 260 : e.kind === 'bld' ? R() * 420 : 260 + d * 0.3; }
        else if (e.kind === 'inf') q += 120; else if (e.kind === 'bld') q += 10;
        if (q < bs) { bs = q; best = e; }
      }
      u.tgt = best;
    }
    const t = u.tgt, g = w.ground(u.x, u.z), cruise = cls === 'bomber' ? 82 : cls === 'drone' ? 48 : 58;
    a.pt -= dt;
    if (u.raid && a.phase === 'away') { this.fly(u, u.x * 0.2, 6, 100 * s, 1, dt); if (Math.abs(u.z) > HALF + 50) { u.gone = u.dead = true; this.on.remove?.(u); } return; }
    if (a.phase === 'away' || !t) {
      const hx = t ? u.x + Math.sin(u.yaw + a.off * 0.8) * 100 : a.off * 260, hz = t ? u.z + Math.cos(u.yaw + a.off * 0.8) * 100 : -60 * s;
      const far = Math.max(Math.abs(u.x), Math.abs(u.z)) > HALF - 60;
      this.fly(u, (far ? 0 : hx) - u.x, (g + cruise - u.y) * 0.8, (far ? 0 : hz) - u.z, 1, dt);
      if (a.pt <= 0) a.phase = 'run';
      return;
    }
    const dx = t.x - u.x, dz = t.z - u.z, d = Math.hypot(dx, dz), err = Math.abs(wrap(Math.atan2(dx, dz) - u.yaw)), kam = u.ws[0].d.kind === 'x';
    if (kam) { this.fly(u, dx, d > 90 ? (g + 30 - u.y) * 1.5 : t.y + 1 - u.y, dz, 1, dt); if (Math.hypot(d, t.y + 1 - u.y) < t.r + 4) this.fireAt(u, u.ws[0], t.x, t.y, t.z, t); return; }
    let ay = g + cruise - u.y;
    const dive = !t.air && cls !== 'bomber' && d < 230 && cls !== 'drone';
    if (t.air) ay = t.y - u.y; else if (dive) ay = Math.max(g + 17, t.y + d * 0.2) - u.y;
    this.fly(u, dx + t.vx, ay * (dive ? 1 : 0.8), dz + t.vz, t.air ? 1.05 : 0.92, dt);
    u.ws.forEach((q) => {
      const o = q.d;
      if (!usable(o, t.air)) return;
      if (o.kind === 'd') { const fall = Math.sqrt((2 * Math.max(4, u.y - t.y)) / G_ACC); if (Math.abs(d - u.speed * fall) < Math.max(7, t.r) && err < 0.3) this.fireAt(u, q, t.x, t.y, t.z, t); return; }
      if (d > o.range || err > (o.kind === 'm' ? 0.6 : 0.13)) return;
      const L = o.kind === 'm' ? 0 : d / o.vel;
      this.fireAt(u, q, t.x + t.vx * L, t.y + t.h * 0.5 + t.vy * L, t.z + t.vz * L, t);
    });
    if (d < (t.air ? 24 : 42) || (d < 90 && err > 1)) { a.phase = 'away'; a.pt = rr(3, 5); a.off = rr(-1, 1); a.re = 0; }
  }

  /* ---------------- игрок ---------------- */

  private control(u: Unit, c: Ctl, dt: number) {
    const ws = u.ws[u.wi], w = ws?.d, t = c.lock && !c.lock.dead ? c.lock : null;
    if (u.fm === 'w') {
      if (c.jump && u.alt === 0) u.vy = 7.4;
      this.walk(u, c.mx, c.mz, c.sprint ? 1.45 : 1, dt);
      const k = 14 * dt; u.yaw = wrap(u.yaw + clamp(wrap(Math.atan2(c.ax - u.x, c.az - u.z) - u.yaw), -k, k));
      const hd = Math.hypot(c.ax - u.x, c.az - u.z); u.tp = clamp(Math.atan2(c.ay - u.y - 1.4, Math.max(3, hd)), -0.7, 1);
    } else if (u.fm === 'g') { this.drive(u, c.thr, c.turn, dt); if (w) this.turnTo(u, c.ax, c.ay, c.az, w, dt * 1.25); }
    else if (u.fm === 'h') { u.alt = clamp((u.alt || 0.1) + c.climb * 13 * dt, 0, 95); this.hover(u, c.thr, 0, c.turn, u.alt, dt); if (w) this.turnTo(u, c.ax, c.ay, c.az, w, dt * 1.3); }
    else if (u.taxi) {
      u.speed = clamp(u.speed + (c.thr > 0 ? 0.3 : -0.1) * u.spd * dt, 0, u.spd); u.x += Math.sin(u.yaw) * u.speed * dt; u.z += Math.cos(u.yaw) * u.speed * dt; u.y = this.world.ground(u.x, u.z);
      if (u.speed > u.spd * 0.62) { u.taxi = false; u.pitch = 0.2; }
    } else this.fly(u, c.mx, c.climb, c.mz, 0.85 + c.thr * 0.25, dt);
    if (c.fire && w) {
      const near = u.fm !== 'p' || w.kind === 'd' || w.kind === 'm' || w.kind === 'x';
      let ax = c.ax, ay = c.ay, az = c.az;
      if (!near) { const cp = Math.cos(u.pitch); ax = u.x + Math.sin(u.yaw) * cp * 160; ay = u.y + Math.sin(u.pitch) * 160; az = u.z + Math.cos(u.yaw) * cp * 160; if (t) { const d = Math.hypot(t.x - u.x, t.z - u.z), L = d / Math.max(60, w.vel); if (Math.abs(wrap(Math.atan2(t.x - u.x, t.z - u.z) - u.yaw)) < 0.3) { ax = t.x + t.vx * L; ay = t.y + t.h / 2 + t.vy * L; az = t.z + t.vz * L; } } }
      else if (u.turret && u.fm !== 'p') { const e = Math.abs(wrap(Math.atan2(c.ax - u.x, c.az - u.z) - u.yaw - u.ty)); if (e > 0.12) { const hd = Math.hypot(c.ax - u.x, c.az - u.z); ax = u.x + Math.sin(u.yaw + u.ty) * hd; az = u.z + Math.cos(u.yaw + u.ty) * hd; } }
      if (t && w.kind === 'm') { ax = t.x; ay = t.y + t.h / 2; az = t.z; }
      this.fireAt(u, ws, ax, ay, az, t);
    }
  }
  reload(u: Unit) { const s = u.ws[u.wi]; if (s && s.rl <= 0 && s.ammo < s.d.mag) { s.rl = s.d.reload; s.ammo = 0; } }

  /* ---------------- шаг ---------------- */

  private tickUnits(dt: number) {
    const w = this.world;
    for (const u of this.units) {
      if (u.recoil > 0) u.recoil = Math.max(0, u.recoil - dt * (u.ws[u.wi]?.d.rpm > 200 ? 14 : 3.4));
      if (u.hitT > 0) u.hitT -= dt;
      if (u.dead) {
        u.deadT += dt;
        if (u.falling) {
          u.vy -= G_ACC * 0.7 * dt; u.yaw += (u.fm === 'h' ? 5 : 0.9) * dt; u.roll += (u.fm === 'h' ? 0.3 : 1.7) * dt; u.pitch = Math.max(-1.1, u.pitch - 0.45 * dt);
          u.x += u.vx * dt; u.y += u.vy * dt; u.z += u.vz * dt;
          if (u.y <= w.ground(u.x, u.z)) { u.falling = false; u.deadT = 0; u.y = w.ground(u.x, u.z); u.vx = u.vy = u.vz = 0; this.on.boom?.(u.x, u.y + 1, u.z, clamp(u.max / 330, 0.9, 3.4), 'he'); if (u.max > 300) { const r = w.crater(u.x, u.z, 5, 2); if (r) { this.on.terrain?.(r); this.craters.push({ x: u.x, z: u.z }); if (this.craters.length > 80) this.craters.shift(); } } }
        }
        if (u.deadT > (u.kind === 'inf' ? 7 : u.kind === 'bld' ? 1e9 : 13)) { u.gone = true; this.on.remove?.(u); }
        continue;
      }
      if (u.built < 1) { u.built = Math.min(1, u.built + dt / 4); }
      for (const s of u.ws) { if (s.cd > 0) s.cd -= dt; if (s.rl > 0) { s.rl -= dt * (u.sup > 0 ? 1.4 : 1); if (s.rl <= 0) { s.rl = 0; s.ammo = s.d.mag; } } }
      if (u.sup > 0) u.sup -= dt;
      if (u.flare > 0) u.flare -= dt;
      if (u.fm === 'h' || u.fm === 'p') u.air = u.y - w.ground(u.x, u.z) > 4.5; else u.air = false;
      // наездник едет в технике: позиция и курс берутся у машины
      if (u.ride) {
        const v = u.ride;
        if (v.dead || v.gone) { u.ride = null; u.y = w.ground(u.x, u.z); }
        else {
          const seat = ([[-0.9, 0.5], [0.9, 0.5], [-0.9, -1], [0.9, -1], [0, 1.6], [0, -1.8]] as const)[this.units.filter((m) => m.ride === v).indexOf(u) % 6] ?? ([0, 0] as const);
          const c = Math.cos(v.yaw), sn = Math.sin(v.yaw);
          u.x = v.x + seat[0] * c + seat[1] * sn;
          u.z = v.z + seat[1] * c - seat[0] * sn;
          u.y = v.y + 0.3; u.vx = v.vx; u.vz = v.vz; u.vy = v.vy; u.yaw = v.yaw; u.speed = v.speed;
          // бот выходит, когда машина дошла к точке или сильно повреждена
          if (!u.ctl && (Math.hypot(v.ai.px - v.x, v.ai.pz - v.z) < 16 || v.hp < v.max * 0.45)) {
            u.ride = null;
            u.x = clamp(v.x + Math.cos(v.yaw) * 2.5, -HALF + 30, HALF - 30);
            u.z = clamp(v.z - Math.sin(v.yaw) * 2.5, -HALF + 24, HALF - 24);
            u.y = w.ground(u.x, u.z);
          }
        }
        if (u.ride) continue;
      }
      if (u.ctl) { this.control(u, u.ctl, dt); continue; }
      if (this.phase === 'end') { if (u.fm === 'p' && !u.taxi) this.fly(u, Math.sin(u.yaw + 0.5), (w.ground(u.x, u.z) + 60 - u.y) / 60, Math.cos(u.yaw + 0.5), 1, dt); else if (u.fm === 'h') this.hover(u, 0, 0, 0.1, 18, dt); else u.speed *= 0.9; continue; }
      const a = u.ai;
      if (u.fm !== 'p' && u.ws.length && (a.scan -= dt) <= 0) {
        a.scan = rr(0.4, 0.75); u.tgt = this.acquire(u);
        // патруль нашёл врага — наводка передана авиации
        if (u.tgt && a.mode === 'patrol' && this.t - (this.spot?.t ?? -99) > 8) {
          this.spot = { t: this.t, x: u.tgt.x, z: u.tgt.z, team: u.team };
          this.say({ text: `${FACTIONS[u.team].gen}: патруль — контакт! Наводка передана авиации` });
        }
      }
      if (u.tgt && u.tgt.dead) u.tgt = null;
      if (u.fm === 's') { if (u.tgt) this.engage(u, u.tgt, dt); else if (u.str?.w.length) { u.ty = wrap(u.ty + Math.sin(this.t * 0.4 + u.id) * 0.3 * dt); u.tp += (0.12 - u.tp) * dt; } }
      else if (u.fm === 'h') this.heliAI(u, dt); else if (u.fm === 'p') this.planeAI(u, dt); else this.groundAI(u, dt);
    }
    // расталкивание, наезд, мины
    const g = this.units.filter((u) => !u.dead && !u.ride && (u.fm === 'g' || u.fm === 'w'));
    for (let i = 0; i < g.length; i++) for (let j = i + 1; j < g.length; j++) {
      const a = g[i], b = g[j], dx = b.x - a.x, dz = b.z - a.z, m = Math.min(a.hx + b.hx + 0.4, a.r + b.r);
      if (Math.abs(dx) > m || Math.abs(dz) > m) continue;
      const d = Math.hypot(dx, dz) || 0.01;
      if (d >= m) continue;
      if (a.team !== b.team && a.fm !== b.fm) { const v = a.fm === 'g' ? a : b, s = v === a ? b : a; if (Math.abs(v.speed) > 5) { this.damage(s, 70, v); continue; } }
      const wa = a.fm === 'w' ? 1 : a.max, wb = b.fm === 'w' ? 1 : b.max, k = ((m - d) / d) * Math.min(1, dt * 6), fa = wb / (wa + wb);
      a.x -= dx * k * fa; a.z -= dz * k * fa; b.x += dx * k * (1 - fa); b.z += dz * k * (1 - fa);
    }
    for (const u of this.units) if (u.str?.mine && !u.dead && u.built >= 1) for (const e of g) if (e.team !== u.team && e.fm === 'g' && Math.abs(e.x - u.x) < e.hx + 0.6 && Math.abs(e.z - u.z) < e.hz + 0.4) { this.on.boom?.(u.x, u.y, u.z, 1.7, 'dirt'); this.damage(e, 620, u); this.kill(u, null); break; }
    // снабжение, ремонт, радары
    if ((this.healT -= dt) <= 0) {
      this.healT = 0.5;
      const src = this.units.filter((u) => !u.dead && u.built >= 1 && (u.veh?.heal || u.str?.heal || u.str?.radar));
      for (const u of this.units) if (u.veh?.group === 'aa' || u.str?.w.length) u.boost = 1;
      for (const s of src) for (const u of this.units) {
        if (u.team !== s.team || u.dead || u === s) continue;
        const d = Math.hypot(u.x - s.x, u.z - s.z);
        if (s.str?.radar) { if (d < s.str.radar && u.ra > u.rg) u.boost = 1.35; continue; }
        // ремонтники чинят и здания — база восстанавливается после бомбёжки
        if (d < 26 && u.kind === 'bld') { if (u.hp < u.max) u.hp = Math.min(u.max, u.hp + (s.veh?.heal ?? s.str!.heal!) * 0.4); continue; }
        if (d < 20) { u.sup = 1; if (u.hp < u.max) u.hp = Math.min(u.max, u.hp + (s.veh?.heal ?? s.str!.heal!) * 0.5); }
      }
      // склады: грузовики и сапёры привозят припасы на будущее, запасы уходят в бюджет стороны
      for (const u of this.units) {
        if (u.dead || u.kind !== 'str' || u.key !== 'store' || u.built < 1) continue;
        u.stock ??= 0;
        if ((u.ai.dig -= 0.5) <= 0) {
          u.ai.dig = rr(4, 8);
          if (u.stock < 10 && this.units.some((q) => !q.dead && q.built >= 1 && q.team === u.team && q.kind === 'veh' && (q.veh?.cls === 'truck' || q.veh?.cls === 'eng') && Math.hypot(q.x - u.x, q.z - u.z) < 30)) u.stock++;
        }
        if ((u.ai.re -= 0.5) <= 0) {
          u.ai.re = 10;
          if (u.stock > 0) { u.stock--; this.teams[u.team].budget += 5000; }
        }
      }
      // сапёры: чинят воронки, поднимают разрушенные здания, заранее укрепляют будущую линию фронта
      for (const s of this.units) {
        if (s.dead || s.kind !== 'veh' || s.veh?.cls !== 'eng' || s.built < 1) continue;
        if ((s.ai.dig -= 0.5) > 0) continue;
        // отряды сапёров: распределяем силы — половина держит линию и здания (приоритет защиты), остальные чинят карту
        const engs = this.units.filter((u) => u.team === s.team && !u.dead && u.veh?.cls === 'eng').sort((a, b) => a.id - b.id);
        const role: 'line' | 'map' | 'both' = engs.length >= 2 ? (engs.indexOf(s) < Math.ceil(engs.length / 2) ? 'line' : 'map') : 'both';
        // воронки от бомб: боты-сапёры засыпают их грунтом — игрокам не нужно самим возить землю
        if (this.craters.length) {
          let bi = 0, bd = 1e9;
          for (let i = 0; i < this.craters.length; i++) {
            const c = this.craters[i], d = Math.hypot(c.x - s.x, c.z - s.z);
            if (d < bd) { bd = d; bi = i; }
          }
          const c = this.craters[bi];
          // ближайшие воронки засыпаем; линейные сапёры (защита) — только возле себя
          if (bd <= (role === 'line' ? 45 : 130) && (s.ai.tries > 0 || R() < 0.55)) {
            if (bd > 13) {
              if (++s.ai.tries > 80) { this.craters.splice(bi, 1); s.ai.tries = 0; continue; } // недостижимую бросаем
              s.ai.dig = 0.7; s.ai.mode = 'fortify'; s.ai.px = c.x; s.ai.pz = c.z; continue;
            }
            s.ai.tries = 0;
            // работаем на месте: подсыпка грунта видна брызгами земли (каждые ~2 с)
            s.ai.dig = 2; s.ai.mode = 'fortify'; s.ai.px = s.x; s.ai.pz = s.z;
            this.on.boom?.(c.x + rr(-4, 4), this.world.ground(c.x, c.z) + 0.5, c.z + rr(-4, 4), rr(0.5, 1.2), 'dirt');
            if (!this.world.repair(c.x, c.z, 12)) this.craters.splice(bi, 1);
            continue;
          }
        }
        s.ai.dig = rr(2.5, 5);
        const cr = this.world.repair(s.x, s.z, 15);
        if (cr) { this.on.terrain?.(cr); continue; }
        let done = false;
        for (const b of this.teams[s.team].bld) {
          if (!b.dead || Math.hypot(b.x - s.x, b.z - s.z) > 20) continue;
          s.ai.mode = 'fortify'; s.ai.px = s.x; s.ai.pz = s.z; // стоят на месте и чинят
          b.hp += b.max * 0.03;
          this.on.hit?.(b.x + rr(-5, 5), b.y + rr(1, 5), b.z + rr(-5, 5), 'stone'); // пыль от восстановления
          if (b.hp >= b.max * 0.4) {
            b.dead = false; b.hp = Math.max(b.hp, b.max * 0.4); b.deadT = 0;
            if (b.solid) b.solid.dead = false;
            this.say({ text: `${b.name} ${FACTIONS[s.team].gen}: сапёры восстановили` });
          }
          done = true; break;
        }
        if (done) continue;
        // полевой ремонтник (вторая половина отряда) идёт с войсками вместо стройки линии
        if (role === 'map') { s.ai.mode = 'support'; s.ai.dig = rr(3, 6); continue; }
        // фронт скоро дойдёт — сапёры укрепляют позицию заранее, пока их прикрывают обороняющиеся
        const T = this.teams[s.team], line = 318 + (s.team ? -1 : 1) * this.front[T.lane];
        const [zx, zz] = this.along(s.team, T.lane, clamp(line - 46, 18, 330));
        // ровная траншея: сапёр встаёт позади линии, мешки строятся строго на одной прямой с ровным шагом
        const TH = baseYaw(s.team), lx2 = Math.sin(TH + Math.PI / 2), lz2 = Math.cos(TH + Math.PI / 2);
        if (Math.hypot(s.x - zx, s.z - zz) > 70) { s.ai.mode = 'fortify'; s.ai.px = zx - Math.sin(TH) * 9; s.ai.pz = zz - Math.cos(TH) * 9; continue; }
        const id = pickOf(['bag', 'bag', 'bag', 'tmg', 'bag', 'bag', 'taa', 'bunk']);
        const ord = [0, -1, 1, -2, 2, -3, 3, -4, 4, -5, 5];
        let ok = false;
        for (let i = 0; i < 3 && !ok; i++) {
          s.ai.slot = (s.ai.slot + 1) % ord.length;
          const k = ord[s.ai.slot];
          ok = this.build(s.team, id, zx + k * 2.3 * lx2, zz + k * 2.3 * lz2, TH) === null;
        }
        if (ok) continue;
        s.ai.mode = 'support';
      }
      for (const t of [0, 1] as Team[]) {
        const used = this.teams[t].used;
        for (const k of GROUP_IDS) used[k] = 0;
        for (const u of this.units) if (u.team === t && u.veh && !u.dead && !u.raid) used[u.veh.group]++;
        for (const p of this.persons) if (p.team === t && p.state === 'order' && p.wish?.kind === 'veh') used[VEH[p.wish.id].group]++;
      }
    }
    if (this.units.some((u) => u.gone)) this.units = this.units.filter((u) => !u.gone);
  }

  step(dt: number) {
    this.t += dt;
    if (this.phase === 'end') { this.endT += dt; if (this.endT > 20) { this.newWar(); return; } }
    else {
      // бригада сапёров: если погибли — сторона через 30 с получает новую, техникой управляют боты
      for (const t of [0, 1] as Team[]) {
        if ((this.engT[t] -= dt) > 0) continue;
        this.engT[t] = 30;
        if (!this.units.some((u) => u.team === t && !u.dead && u.veh?.cls === 'eng')) this.spawnEngBrigade(t);
      }
      // патрули по захваченной территории: нашли врага — наводка авиации или бьют сами
      if ((this.patT -= dt) <= 0) {
        this.patT = rr(7, 12);
        for (const t of [0, 1] as Team[]) {
          if (this.units.filter((u) => u.team === t && !u.dead && u.fm === 'w' && u.ai.mode === 'patrol').length >= 2) continue;
          const cand = this.units.find((u) => u.team === t && !u.dead && u.fm === 'w' && u.ai.mode === 'defend' && u.who?.role !== 'guard');
          if (!cand) continue;
          cand.ai.mode = 'patrol';
          const [px, pz] = this.patrolPoint(t);
          cand.ai.px = px; cand.ai.pz = pz; cand.ai.re = rr(5, 10);
        }
      }
      if ((this.fundT -= dt) <= 0) {
        this.fundT += RULES.trancheEvery;
        const sum = trancheFor(this.people, this.fundN++);
        for (const t of [0, 1] as Team[]) {
          const T = this.teams[t];
          // за хорошую работу (успехи в бою) сторона получает большую долю транша
          const perf = clamp(0.85 + 0.15 * (T.kills + 1) / (T.lost + 1), 0.85, 1.35);
          const part = Math.round((sum * (0.75 + 0.5 * this.land(t)) * perf) / 1000) * 1000;
          T.budget += part; T.got += part;
        }
        this.say({ text: `Транш государства: по $${sum.toLocaleString('ru-RU')} — доля растёт от земли и удачных боёв` });
        this.on.fund?.(sum);
      }
      this.tickStance(dt);
      // разгромленная сторона получает экстренную поддержку раз за игру
      for (const t of [0, 1] as Team[]) {
        const T = this.teams[t];
        if (!T.aid && this.land(t) < 0.4) {
          T.aid = true; T.budget += RULES.comeback; T.got += RULES.comeback;
          this.say({ text: `${FACTIONS[t].name} на грани поражения — государство выделило экстренную поддержку $${RULES.comeback.toLocaleString('ru-RU')}` });
          this.on.fund?.(RULES.comeback);
        }
      }
      this.tickPersons(dt);
      this.tickBuild(dt);
      this.tickFront(dt);
      if ((this.raidT -= dt) <= 0) { this.raidT = RULES.raidEvery; this.raid(); }
    }
    this.tickUnits(dt);
    this.tickShots(dt);
  }
}

export { STRUCTS, WEAPONS };
