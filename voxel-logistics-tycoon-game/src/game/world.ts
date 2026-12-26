import { BODIES, MODELS, PASSENGER_MODELS, totalLength, type CargoClass, type Model } from "./catalog";
import { noise, rng, type Rng } from "./voxel";

export type P2 = [number, number];
export const PITCH = 64;
export const ROAD = 13;
export const LANE = 3.1;
export const N = 5; // кварталов по стороне
export const HALF = (N * PITCH) / 2;
export const SEA_X = -648;
export const BOUND = 740;

export interface City { id: number; name: string; x: number; z: number; about: string }
export const CITIES: City[] = [
  { id: 0, name: "Портовск", x: -448, z: 320, about: "морской порт" },
  { id: 1, name: "Сталегорск", x: 448, z: 320, about: "заводы и уголь" },
  { id: 2, name: "Зерноград", x: 0, z: -416, about: "поля и лес" },
  { id: 3, name: "Тайгоград", x: -448, z: -320, about: "лес, север и стекло" },
  { id: 4, name: "Рудогорск", x: 448, z: -320, about: "руда, металл и авто" },
];

// ---------- грузы ----------
export interface Cargo { id: string; name: string; cls: CargoClass; mult: number }
export const CARGO: Cargo[] = [
  { id: "parcel", name: "Посылки", cls: "box", mult: 1 },
  { id: "tech", name: "Бытовая техника", cls: "box", mult: 1.15 },
  { id: "bread", name: "Хлеб", cls: "box", mult: 0.95 },
  { id: "planks", name: "Доски", cls: "flat", mult: 0.95 },
  { id: "brick", name: "Кирпич", cls: "flat", mult: 0.92 },
  { id: "pipes", name: "Стальные трубы", cls: "flat", mult: 1.08 },
  { id: "fish", name: "Рыба", cls: "fridge", mult: 1.2 },
  { id: "dairy", name: "Мороженое", cls: "fridge", mult: 1.15 },
  { id: "coal", name: "Уголь", cls: "bulk", mult: 0.9 },
  { id: "wheat", name: "Пшеница", cls: "bulk", mult: 0.94 },
  { id: "milk", name: "Молоко", cls: "tank", mult: 1.1 },
  { id: "petrol", name: "Топливо", cls: "tank", mult: 1.25 },
  { id: "cont", name: "Контейнер", cls: "cont", mult: 1.12 },
  { id: "auto", name: "Автомобили", cls: "cars", mult: 1.4 },
  { id: "turbine", name: "Турбина", cls: "heavy", mult: 1.5 },
  { id: "digger", name: "Экскаватор", cls: "heavy", mult: 1.4 },
  { id: "ore", name: "Руда", cls: "bulk", mult: 1.12 },
  { id: "glass", name: "Стекло", cls: "box", mult: 1.2 },
  { id: "iceblock", name: "Лёд", cls: "fridge", mult: 1.05 },
  { id: "cotton", name: "Хлопок", cls: "box", mult: 0.9 },
];
export const cargoById = (id: string) => CARGO.find((c) => c.id === id)!;

export interface Site { id: string; name: string; city: number; i: number; j: number; kind: string; out: string[] }
export const SITES: Site[] = [
  { id: "s0", name: "Контейнерный терминал", city: 0, i: 0, j: 1, kind: "port", out: ["cont", "tech", "auto", "parcel"] },
  { id: "s1", name: "Рыбный порт", city: 0, i: 0, j: 3, kind: "fish", out: ["fish", "parcel", "planks"] },
  { id: "s2", name: "Верфь", city: 0, i: 3, j: 4, kind: "yard", out: ["pipes", "turbine", "cont", "brick"] },
  { id: "s3", name: "Нефтебаза", city: 0, i: 3, j: 0, kind: "oil", out: ["petrol", "coal", "tech"] },
  { id: "s4", name: "Сталелитейный завод", city: 1, i: 4, j: 1, kind: "steel", out: ["pipes", "digger", "coal", "parcel"] },
  { id: "s5", name: "Угольный склад", city: 1, i: 4, j: 3, kind: "coal", out: ["coal", "brick", "digger"] },
  { id: "s6", name: "Автозавод", city: 1, i: 1, j: 4, kind: "auto", out: ["auto", "tech", "cont", "turbine"] },
  { id: "s7", name: "Химкомбинат", city: 1, i: 0, j: 0, kind: "chem", out: ["petrol", "parcel", "dairy", "bread"] },
  { id: "s8", name: "Элеватор", city: 2, i: 0, j: 0, kind: "grain", out: ["wheat", "bread", "parcel"] },
  { id: "s9", name: "Молокозавод", city: 2, i: 4, j: 1, kind: "milk", out: ["milk", "dairy", "bread"] },
  { id: "s10", name: "Лесопилка", city: 2, i: 1, j: 4, kind: "saw", out: ["planks", "cont", "digger", "bread"] },
  { id: "s11", name: "Оптовый рынок", city: 2, i: 3, j: 4, kind: "market", out: ["parcel", "tech", "fish", "auto"] },
  { id: "s12", name: "Тайгалес", city: 3, i: 0, j: 1, kind: "saw", out: ["planks", "cont", "glass"] },
  { id: "s13", name: "Рыбхоз «Север»", city: 3, i: 4, j: 0, kind: "fish", out: ["fish", "iceblock", "parcel"] },
  { id: "s14", name: "Стеклозавод «Тайга»", city: 3, i: 1, j: 4, kind: "chem", out: ["glass", "tech", "cont"] },
  { id: "s15", name: "Ярмарка Тайгограда", city: 3, i: 4, j: 4, kind: "market", out: ["cotton", "parcel", "dairy", "bread"] },
  { id: "s16", name: "Рудный карьер", city: 4, i: 0, j: 0, kind: "coal", out: ["ore", "coal", "digger"] },
  { id: "s17", name: "ГОК «Рудогорск»", city: 4, i: 4, j: 1, kind: "steel", out: ["ore", "pipes", "turbine", "coal"] },
  { id: "s18", name: "Автосборочный цех", city: 4, i: 1, j: 4, kind: "auto", out: ["auto", "tech", "glass"] },
  { id: "s19", name: "Криотерминал", city: 4, i: 4, j: 4, kind: "oil", out: ["iceblock", "milk", "petrol"] },
];
export const siteById = (id: string) => SITES.find((s) => s.id === id)!;

export const blockCenter = (c: number, i: number, j: number): P2 => [CITIES[c].x + (i - 2) * PITCH, CITIES[c].z + (j - 2) * PITCH];
export const STATION_BLOCK: P2[] = [[2, 3], [2, 1], [2, 3], [2, 3], [2, 1]];
export const PARKING_BLOCK: P2[] = [[1, 1], [3, 3], [3, 1], [1, 1], [3, 3]];
export const PARK_BLOCK: P2 = [2, 2];

// ---------- базы игроков ----------
export const HIGHWAY_Z = 288;
export const BASE_Z = 250;
export const BASE_W = 92;
export const BASE_D = 58;
export const BASE_X = [-208, -104, 0, 104, 208];
export const SEAT_COLOR = [0xd8452e, 0x2f7fb8, 0xe5a823, 0x3f9160, 0x8a5a3c];

// ---------- точки, куда можно приехать ----------
export interface Stop { x: number; z: number; roadZ: number }
export const STOPS: Record<string, Stop> = {};
SITES.forEach((s) => {
  const [x, z] = blockCenter(s.city, s.i, s.j);
  STOPS[s.id] = { x, z: z + 14, roadZ: z + PITCH / 2 };
});
STATION_BLOCK.forEach(([i, j], c) => {
  const [x, z] = blockCenter(c, i, j);
  STOPS["f" + c] = { x, z: z + 12, roadZ: z + PITCH / 2 };
});
BASE_X.forEach((x, i) => (STOPS["b" + i] = { x, z: BASE_Z + 16, roadZ: HIGHWAY_Z }));

export function stopName(id: string): string {
  if (id[0] === "s") return siteById(id).name;
  if (id[0] === "f") return "АЗС, " + CITIES[+id[1]].name;
  return "База " + (+id[1] + 1);
}

// ---------- граф дорог ----------
export const NODES: P2[] = [];
export const EDGES: [number, number][] = [];
const adj: number[][] = [];
const nodeAt = new Map<string, number>();
function node(x: number, z: number) {
  const k = x + "," + z;
  let n = nodeAt.get(k);
  if (n === undefined) {
    n = NODES.length;
    NODES.push([x, z]);
    adj.push([]);
    nodeAt.set(k, n);
  }
  return n;
}
function edge(a: number, b: number) {
  EDGES.push([a, b]);
  adj[a].push(b);
  adj[b].push(a);
}
for (const c of CITIES)
  for (let i = 0; i <= N; i++)
    for (let j = 0; j <= N; j++) {
      const n = node(c.x - HALF + i * PITCH, c.z - HALF + j * PITCH);
      if (i > 0) edge(node(c.x - HALF + (i - 1) * PITCH, c.z - HALF + j * PITCH), n);
      if (j > 0) edge(node(c.x - HALF + i * PITCH, c.z - HALF + (j - 1) * PITCH), n);
    }
export const HIGHWAYS: P2[][] = [
  [[-288, 288], [288, 288]],
  [[-416, 160], [-416, -352], [-416, -384], [-160, -384]],
  [[416, 160], [416, -352], [416, -384], [160, -384]],
  [[-160, -384], [160, -384]],
  [[-288, -160], [288, -160]],
];
for (const h of HIGHWAYS) for (let i = 1; i < h.length; i++) edge(node(...h[i - 1]), node(...h[i]));

// ---------- пути ----------
export interface Path { pts: P2[]; cum: number[]; len: number }

export function makePath(pts: P2[]): Path {
  const cum = [0];
  for (let i = 1; i < pts.length; i++) cum.push(cum[i - 1] + Math.hypot(pts[i][0] - pts[i - 1][0], pts[i][1] - pts[i - 1][1]));
  return { pts, cum, len: cum[cum.length - 1] };
}
export function sample(p: Path, s: number): P2 {
  if (s <= 0) {
    // продолжение назад по первой прямой
    const [a, b] = [p.pts[0], p.pts[1]], l = p.cum[1] || 1;
    return [a[0] + ((b[0] - a[0]) * s) / l, a[1] + ((b[1] - a[1]) * s) / l];
  }
  if (s >= p.len) return p.pts[p.pts.length - 1];
  let lo = 0, hi = p.cum.length - 1;
  while (hi - lo > 1) {
    const m = (lo + hi) >> 1;
    if (p.cum[m] <= s) lo = m;
    else hi = m;
  }
  const t = (s - p.cum[lo]) / (p.cum[hi] - p.cum[lo] || 1), a = p.pts[lo], b = p.pts[hi];
  return [a[0] + (b[0] - a[0]) * t, a[1] + (b[1] - a[1]) * t];
}

/** Смещает ось дороги в правую полосу и скругляет углы */
export function lanePath(src: P2[], closed: boolean, off = LANE): Path {
  const pts = src.filter((p, i) => i === 0 || Math.hypot(p[0] - src[i - 1][0], p[1] - src[i - 1][1]) > 0.5);
  const n = pts.length;
  const dir = (a: P2, b: P2): P2 => {
    const l = Math.hypot(b[0] - a[0], b[1] - a[1]) || 1;
    return [(b[0] - a[0]) / l, (b[1] - a[1]) / l];
  };
  const v: P2[] = [];
  const turn: boolean[] = [];
  for (let i = 0; i < n; i++) {
    const prev = closed ? pts[(i - 1 + n) % n] : pts[i - 1], next = closed ? pts[(i + 1) % n] : pts[i + 1];
    const d1 = prev ? dir(prev, pts[i]) : dir(pts[i], next!), d2 = next ? dir(pts[i], next) : d1;
    const r1: P2 = [-d1[1], d1[0]], r2: P2 = [-d2[1], d2[0]];
    const k = off / Math.max(0.3, 1 + r1[0] * r2[0] + r1[1] * r2[1]);
    v.push([pts[i][0] + (r1[0] + r2[0]) * k, pts[i][1] + (r1[1] + r2[1]) * k]);
    turn.push(Math.abs(d1[0] * d2[1] - d1[1] * d2[0]) > 0.1);
  }
  const out: P2[] = [];
  for (let i = 0; i < n; i++) {
    const prev = closed ? v[(i - 1 + n) % n] : v[i - 1], next = closed ? v[(i + 1) % n] : v[i + 1];
    if (!prev || !next || !turn[i]) {
      if (!closed || turn[i] || i === 0) out.push(v[i]);
      continue;
    }
    const lp = Math.hypot(v[i][0] - prev[0], v[i][1] - prev[1]), ln = Math.hypot(next[0] - v[i][0], next[1] - v[i][1]);
    const R = Math.min(7, lp * 0.45, ln * 0.45), a = dir(v[i], prev), b = dir(v[i], next);
    for (let k = 0; k <= 6; k++) {
      const t = k / 6, u = 1 - t;
      out.push([
        v[i][0] + a[0] * R * u * u + b[0] * R * t * t,
        v[i][1] + a[1] * R * u * u + b[1] * R * t * t,
      ]);
    }
  }
  if (closed) out.push(out[0]);
  return makePath(out);
}

const dist = (a: P2, b: P2) => Math.hypot(a[0] - b[0], a[1] - b[1]);

export function nearestEdge(x: number, z: number): { e: number; p: P2; d: number } {
  let best = { e: 0, p: NODES[0], d: Infinity };
  EDGES.forEach(([a, b], e) => {
    const A = NODES[a], B = NODES[b], dx = B[0] - A[0], dz = B[1] - A[1];
    const t = Math.max(0, Math.min(1, ((x - A[0]) * dx + (z - A[1]) * dz) / (dx * dx + dz * dz)));
    const p: P2 = [A[0] + dx * t, A[1] + dz * t], d = Math.hypot(p[0] - x, p[1] - z);
    if (d < best.d) best = { e, p, d };
  });
  return best;
}

/** Кратчайший путь по осям дорог между двумя точками на рёбрах */
function roadRoute(from: { e: number; p: P2 }, to: { e: number; p: P2 }): P2[] {
  if (from.e === to.e) return [from.p, to.p];
  const D = new Float64Array(NODES.length).fill(Infinity), prev = new Int32Array(NODES.length).fill(-1), done = new Uint8Array(NODES.length);
  for (const n of EDGES[from.e]) D[n] = dist(from.p, NODES[n]);
  for (;;) {
    let u = -1;
    for (let i = 0; i < D.length; i++) if (!done[i] && D[i] < Infinity && (u < 0 || D[i] < D[u])) u = i;
    if (u < 0) break;
    done[u] = 1;
    for (const w of adj[u]) {
      // небольшой штраф за поворот делает маршруты прямее
      const pu = prev[u] >= 0 ? NODES[prev[u]] : from.p;
      const bend = Math.abs((NODES[u][0] - pu[0]) * (NODES[w][1] - NODES[u][1]) - (NODES[u][1] - pu[1]) * (NODES[w][0] - NODES[u][0])) > 1 ? 6 : 0;
      const nd = D[u] + dist(NODES[u], NODES[w]) + bend;
      if (nd < D[w]) { D[w] = nd; prev[w] = u; }
    }
  }
  const [a, b] = EDGES[to.e];
  let u = D[a] + dist(NODES[a], to.p) < D[b] + dist(NODES[b], to.p) ? a : b;
  const pts: P2[] = [to.p];
  while (u >= 0) { pts.push(NODES[u]); u = prev[u]; }
  pts.push(from.p);
  return pts.reverse();
}

const cache = new Map<string, Path>();
export function tripPath(a: string, b: string): Path {
  const k = a + ">" + b;
  let p = cache.get(k);
  if (!p) {
    const A = STOPS[a], B = STOPS[b];
    const pts = roadRoute(nearestEdge(A.x, A.roadZ), nearestEdge(B.x, B.roadZ));
    p = lanePath([[A.x, A.z], ...pts, [B.x, B.z]], false);
    cache.set(k, p);
  }
  return p;
}
export const tripKm = (a: string, b: string) => tripPath(a, b).len / 1000;

/** Подсказка маршрута от произвольной точки */
export function guidePath(x: number, z: number, to: string): Path {
  const B = STOPS[to];
  if (Math.hypot(B.x - x, B.z - z) < 30) return makePath([[x, z], [B.x, B.z]]);
  const pts = roadRoute(nearestEdge(x, z), nearestEdge(B.x, B.roadZ));
  return lanePath([...pts, [B.x, B.z]], false);
}

// ---------- кольца трафика: обход граней графа с правыми поворотами ----------
export interface Loop { path: Path; kind: "block" | "tour" }
export const LOOPS: Loop[] = (() => {
  const seen = new Set<string>(), out: Loop[] = [];
  for (const [a0, b0] of EDGES)
    for (const [s, t] of [[a0, b0], [b0, a0]]) {
      if (seen.has(s + ">" + t)) continue;
      const pts: P2[] = [];
      let u = s, v = t;
      while (!seen.has(u + ">" + v)) {
        seen.add(u + ">" + v);
        pts.push(NODES[u]);
        const dx = NODES[v][0] - NODES[u][0], dz = NODES[v][1] - NODES[u][1];
        let best = u, ba = -Infinity;
        for (const w of adj[v]) {
          if (w === u) continue;
          const ex = NODES[w][0] - NODES[v][0], ez = NODES[w][1] - NODES[v][1];
          const ang = Math.atan2(ex * -dz + ez * dx, ex * dx + ez * dz);
          if (ang > ba) { ba = ang; best = w; }
        }
        u = v;
        v = best;
      }
      const path = lanePath(pts, true);
      out.push({ path, kind: path.len < 400 ? "block" : "tour" });
    }
  return out;
})();

/** Расстановка машин на карте: стоянка-витрина + реалистичный трафик.
 * Раньше все 700 грузовых моделей ездили ровно по одному разу (трафик был
 * на 100% грузовым). Теперь: движение — легковые, автобусы и ровно 15%
 * грузовиков (TOTAL_MOVING задаёт долю жёсткой квотой колоды, случайно
 * превысить 15% нельзя), а все кузова грузовиков показаны на стоянках. */
export interface Placed { model: number; loop: number; s: number; x: number; z: number; h: number }
export const TRAFFIC_STATS = { moving: 0, cars: 0, utility: 0, trucks: 0, truckShare: 0, parked: 0 };

function wpick<T>(r: Rng, items: readonly T[], weights: readonly number[]): T {
  let x = r() * weights.reduce((a, b) => a + b, 0);
  for (let i = 0; i < items.length; i++) {
    x -= weights[i];
    if (x <= 0) return items[i];
  }
  return items[items.length - 1];
}

export const PLACED: Placed[] = (() => {
  const r = rng(20261226);
  const shuffle = <T,>(arr: T[]): T[] => {
    for (let i = arr.length - 1; i > 0; i--) {
      const j = Math.floor(r() * (i + 1));
      [arr[i], arr[j]] = [arr[j], arr[i]];
    }
    return arr;
  };
  const out: Placed[] = [];
  // стоянка-витрина: минимум по 3 машины каждого из 35 кузовов, добор до 200 (5 городов × 40)
  const parkedModels: number[] = [];
  const usedParked = new Set<number>();
  for (const b of BODIES) {
    const ofBody = shuffle(MODELS.filter((m) => m.body.id === b.id).map((m) => m.id));
    for (const id of ofBody.slice(0, 3)) {
      parkedModels.push(id);
      usedParked.add(id);
    }
  }
  while (parkedModels.length < 200) {
    const id = Math.floor(r() * MODELS.length);
    if (!usedParked.has(id)) {
      usedParked.add(id);
      parkedModels.push(id);
    }
  }
  let pk = 0;
  PARKING_BLOCK.forEach(([i, j], c) => {
    const [cx, cz] = blockCenter(c, i, j);
    for (let row = 0; row < 4; row++)
      for (let col = 0; col < 10; col++)
        out.push({ model: parkedModels[pk++], loop: -1, s: 0, x: cx - 20.7 + col * 4.6, z: cz + [-18, -6, 6, 18][row], h: row % 2 ? Math.PI : 0 });
  });
  // пулы моделей по видам трафика
  const carArchW: Record<string, number> = { sedan: 20, hatch: 16, wagon: 10, coupe: 5, suv: 15, cross: 13, minivan: 7, pickupP: 7 };
  const utilArchW: Record<string, number> = { bus: 45, coach: 25, vanP: 30 };
  const carPool: number[] = [], utilPool: number[] = [];
  PASSENGER_MODELS.forEach((p, i) => {
    const idx = MODELS.length + i;
    if (p.arch.kind === "car") for (let k = 0; k < (carArchW[p.arch.id] ?? 0); k++) carPool.push(idx);
    else for (let k = 0; k < (utilArchW[p.arch.id] ?? 0); k++) utilPool.push(idx);
  });
  // грузовики: лёгкие и среднетоннажные встречаются чаще тяжёлых и тягачей
  const truckW = (m: Model) => {
    let w = Math.pow(5.5 / totalLength(m), 1.6);
    if (m.body.tier >= 6) w *= 0.3;
    if (m.body.trailer) w *= 0.5;
    return w;
  };
  const rigid = MODELS.filter((m) => !m.body.trailer);
  const rigidIds = rigid.map((m) => m.id), rigidW = rigid.map(truckW);
  const allIds = MODELS.map((m) => m.id), allW = MODELS.map(truckW);
  const lenOf = (id: number) => (id < MODELS.length ? totalLength(MODELS[id]) : PASSENGER_MODELS[id - MODELS.length].arch.l);
  // колода видов: грузовиков ровно floor(15%), случайным перебором не превысить
  const TOTAL = 520;
  const trucksN = Math.floor(TOTAL * 0.15);
  const utilN = Math.round(TOTAL * 0.13);
  const carsN = TOTAL - trucksN - utilN;
  const deck = shuffle<string>([
    ...Array.from({ length: trucksN }, () => "truck"),
    ...Array.from({ length: utilN }, () => "utility"),
    ...Array.from({ length: carsN }, () => "car"),
  ]);
  const totalLen = LOOPS.reduce((s, l) => s + l.path.len, 0);
  let assigned = 0;
  LOOPS.forEach((loop, li) => {
    const isLast = li === LOOPS.length - 1;
    const want = isLast ? deck.length - assigned : Math.round((deck.length * loop.path.len) / totalLen);
    const n = Math.min(want, Math.floor(loop.path.len / 16));
    const entries: { model: number; s: number }[] = [];
    const spacing = loop.path.len / Math.max(1, n);
    for (let i = 0; i < n && assigned < deck.length; i++) {
      const kind = deck[assigned++];
      const model =
        kind === "car" ? carPool[Math.floor(r() * carPool.length)] :
        kind === "utility" ? utilPool[Math.floor(r() * utilPool.length)] :
        loop.kind === "tour" ? wpick(r, allIds, allW) : wpick(r, rigidIds, rigidW);
      entries.push({ model, s: (((i + 0.5) * spacing + (r() - 0.5) * spacing * 0.45) % loop.path.len + loop.path.len) % loop.path.len });
    }
    entries.sort((a, b) => a.s - b.s);
    // минимальные интервалы: машины не появляются внутри друг друга
    let prevS = -Infinity, prevLen = 0;
    for (const e of entries) {
      const L = lenOf(e.model);
      if (e.s < prevS + prevLen + 5) e.s = prevS + prevLen + 5;
      if (e.s >= loop.path.len) e.s -= loop.path.len;
      prevS = e.s;
      prevLen = L;
    }
    for (const e of entries) out.push({ model: e.model, loop: li, s: e.s, x: 0, z: 0, h: 0 });
  });
  // остаток колоды (если коротким петлям не хватило места) — на самую длинную тур-петлю
  if (assigned < deck.length) {
    let best = 0;
    LOOPS.forEach((l, i) => { if (l.path.len > LOOPS[best].path.len) best = i; });
    const loop = LOOPS[best];
    while (assigned < deck.length) {
      const kind = deck[assigned++];
      const model = kind === "car" ? carPool[Math.floor(r() * carPool.length)] : kind === "utility" ? utilPool[Math.floor(r() * utilPool.length)] : wpick(r, allIds, allW);
      out.push({ model, loop: best, s: r() * loop.path.len, x: 0, z: 0, h: 0 });
    }
  }
  for (const p of out) {
    if (p.loop < 0) TRAFFIC_STATS.parked++;
    else if (p.model < MODELS.length) TRAFFIC_STATS.trucks++;
    else if (PASSENGER_MODELS[p.model - MODELS.length].arch.kind === "utility") TRAFFIC_STATS.utility++;
    else TRAFFIC_STATS.cars++;
  }
  TRAFFIC_STATS.moving = TRAFFIC_STATS.cars + TRAFFIC_STATS.utility + TRAFFIC_STATS.trucks;
  TRAFFIC_STATS.truckShare = TRAFFIC_STATS.moving ? TRAFFIC_STATS.trucks / TRAFFIC_STATS.moving : 0;
  return out;
})();
export const bodyLen = (id: number) => (id < MODELS.length ? totalLength(MODELS[id]) : PASSENGER_MODELS[id - MODELS.length].arch.l);

// ---------- рельеф ----------
/** Расстояние до застройки: 0 внутри города/дороги */
export function clearance(x: number, z: number): number {
  let d = Infinity;
  for (const c of CITIES) d = Math.min(d, Math.hypot(Math.max(0, Math.abs(x - c.x) - HALF - 8), Math.max(0, Math.abs(z - c.z) - HALF - 8)));
  for (const h of HIGHWAYS)
    for (let i = 1; i < h.length; i++) {
      const [a, b] = [h[i - 1], h[i]];
      const dx = Math.max(Math.min(a[0], b[0]) - x, 0, x - Math.max(a[0], b[0])), dz = Math.max(Math.min(a[1], b[1]) - z, 0, z - Math.max(a[1], b[1]));
      d = Math.min(d, Math.max(0, Math.hypot(dx, dz) - 10));
    }
  d = Math.min(d, Math.hypot(Math.max(0, Math.abs(x) - 262), Math.max(0, Math.abs(z - BASE_Z) - 34)));
  d = Math.min(d, Math.max(0, Math.abs(z - RAIL_Z) - 8)); // железная дорога
  return d;
}
export const RAIL_Z = 530;
export function heightAt(x: number, z: number): number {
  if (x < SEA_X) return -5;
  const d = clearance(x, z);
  if (d < 26) return 0;
  const edge = Math.max(0, Math.max(Math.abs(x), Math.abs(z)) - 520) / 200;
  const h = (noise(x / 95 + 7, z / 95 + 3) - 0.42) * 26 + edge * 24 * noise(x / 60, z / 60);
  return Math.max(0, Math.round((Math.min(1, (d - 26) / 60) * h) / 1.5) * 1.5);
}
