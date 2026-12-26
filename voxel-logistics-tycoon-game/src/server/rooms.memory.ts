// In-memory реализация комнат (добавлена агентом при распаковке ZIP):
// тот же контракт join/act/sync, что у PostgreSQL-версии (rooms.pg.ts),
// но состояние живёт в Map внутри процесса. Используется, когда не задан
// DATABASE_URL. Вся мультиплеерная логика общая — правила в @/game/rules.
// Данные сбрасываются при перезапуске сервера.
import { randomBytes, randomUUID } from "crypto";
import { apply, incident, newGame, restoreSave, settle, type Action, type GameState } from "@/game/rules";
import { isLang } from "@/game/i18n";
import type { Pose } from "@/db/schema";

export const SEATS = 5;
const AWAY_MS = 90_000; // после этого место в комнате может занять другой

interface Row {
  id: string;
  token: string;
  room: string;
  seat: number | null;
  state: GameState;
  pose: Pose | null;
  lastSeen: number;
}

const byToken = new Map<string, Row>();

const code = () => {
  const abc = "ABCDEFGHKMNPQRSTUVWXYZ23456789";
  return Array.from(randomBytes(4), (b) => abc[b % abc.length]).join("");
};

function reseat(s: GameState, seat: number) {
  const old = "b" + s.seat, now = "b" + seat;
  s.seat = seat;
  for (const t of s.fleet) {
    if (t.loc === old) t.loc = now;
    if (t.trip?.from === old) t.trip.from = now;
  }
}

/** Свободное место в комнате; при нехватке вытесняет самого давно отсутствующего */
function freeSeat(room: string, now: number): number | null {
  const seated = [...byToken.values()].filter((r) => r.room === room && r.seat !== null);
  for (let i = 0; i < SEATS; i++) if (!seated.some((r) => r.seat === i)) return i;
  const away = seated
    .filter((r) => now - r.lastSeen > AWAY_MS)
    .sort((a, b) => a.lastSeen - b.lastSeen)[0];
  if (!away || away.seat === null) return null;
  const seat = away.seat;
  away.seat = null;
  return seat;
}

export async function join(input: { token?: string; company?: string; room?: string; lang?: string; save?: unknown }) {
  const now = Date.now();
  const me = input.token ? byToken.get(input.token) : undefined;
  const want = (input.room ?? "").trim().toUpperCase().slice(0, 8);
  let room = want || me?.room || "";
  let seat: number | null = null;
  if (me && me.seat !== null && me.room === room) seat = me.seat;
  else if (want) {
    seat = freeSeat(want, now);
    if (seat === null) return { error: "В этой комнате уже 5 игроков" };
  } else {
    // быстрый вход: своя прежняя комната, затем любая живая со свободным местом
    const liveCounts = new Map<string, number>();
    for (const r of byToken.values()) {
      if (r.seat !== null && r.lastSeen > now - AWAY_MS) {
        liveCounts.set(r.room, (liveCounts.get(r.room) ?? 0) + 1);
      }
    }
    const live = [...liveCounts.entries()]
      .filter(([, n]) => n < SEATS)
      .sort((a, b) => b[1] - a[1])
      .map(([r]) => r);
    const options = [room, ...live].filter(Boolean);
    for (const r of options) {
      const s = freeSeat(r, now);
      if (s !== null) { room = r; seat = s; break; }
    }
    if (seat === null) { room = code(); seat = 0; }
  }
  if (me) {
    const s = me.state;
    if (isLang(input.lang)) s.lang = input.lang;
    settle(s, now);
    if (s.seat !== seat) reseat(s, seat);
    const pose = me.seat === seat && me.room === room ? me.pose : null;
    me.room = room;
    me.seat = seat;
    me.state = s;
    me.pose = pose;
    me.lastSeen = now;
    return { token: me.token, id: me.id, room, seat, state: s, pose, now };
  }
  const token = randomBytes(24).toString("hex");
  // автосейв клиента: если токен не найден (сервер перезапущен), восстанавливаем состояние и позицию из localStorage
  const restored = restoreSave(input.save);
  let pose: Pose | null = null;
  let s: GameState;
  if (restored) {
    s = restored;
    if (isLang(input.lang)) s.lang = input.lang;
    if (s.seat !== seat) reseat(s, seat);
    settle(s, now);
    const sp = (input.save as { pose?: unknown })?.pose as Partial<Pose> | undefined;
    if (sp && typeof sp === "object") pose = { x: num(sp.x), z: num(sp.z), h: num(sp.h), v: num(sp.v) };
  } else {
    const company = (input.company ?? "").trim().slice(0, 22) || "Новая компания";
    s = newGame(seat, company, now, input.lang);
  }
  const row: Row = { id: randomUUID(), token, room, seat, state: s, pose, lastSeen: now };
  byToken.set(token, row);
  return { token, id: row.id, room, seat, state: s, pose, now };
}

export interface PublicPlayer {
  id: string;
  seat: number;
  online: boolean;
  pose: Pose | null;
  state: Pick<GameState, "company" | "money" | "xp" | "base" | "fleet" | "active" | "stats"> & { staff: number; loaded: boolean };
}

function others(room: string, meId: string, now: number): PublicPlayer[] {
  return [...byToken.values()]
    .filter((r) => r.room === room && r.seat !== null && r.id !== meId)
    .map((r) => {
      const s = structuredClone(r.state);
      if (now - r.lastSeen > 3000) settle(s, now); // только для показа, без записи
      return {
        id: r.id, seat: r.seat!, online: now - r.lastSeen < 8000, pose: r.pose,
        state: { company: s.company, money: s.money, xp: s.xp, base: s.base, fleet: s.fleet, active: s.active, stats: s.stats, staff: s.staff.length, loaded: s.job?.stage === "deliver" },
      };
    });
}

const num = (v: unknown) => (typeof v === "number" && Number.isFinite(v) ? v : 0);

function withPlayer<T>(token: string, fn: (s: GameState, now: number, last: number) => { pose?: Pose; out: T }) {
  const me = byToken.get(token);
  if (!me) return null;
  const now = Date.now(), s = me.state;
  settle(s, now);
  const { pose, out } = fn(s, now, me.lastSeen);
  me.state = s;
  me.lastSeen = now;
  if (pose) me.pose = pose;
  return { me, state: s, now, out };
}


/** События от клиента: задержка рейса бота (пробки/ДТП) и ДТП с машинами игрока */
function applyBotReport(s: GameState, body: { jobLag?: number; inc?: { uid: string; sev: number; fault: boolean }[] }, now: number) {
  if (typeof body.jobLag === "number" && s.job) {
    const t = s.fleet.find((q) => q.uid === s.job!.uid);
    if (t?.trip) t.trip.lagMs = Math.max(t.trip.lagMs ?? 0, Math.min(1_800_000, Math.round(body.jobLag)));
  }
  if (Array.isArray(body.inc)) for (const i of body.inc) if (i && typeof i.uid === "string" && typeof i.sev === "number") incident(s, i.uid, i.sev, !!i.fault, now);
}

export async function sync(token: string, body: { pose?: Partial<Pose>; meters?: number; hits?: number; jobLag?: number; inc?: { uid: string; sev: number; fault: boolean }[] }) {
  const r = withPlayer(token, (s, now) => {
    applyBotReport(s, body, now);
    const p = body.pose;
    return { pose: p ? { x: num(p.x), z: num(p.z), h: num(p.h), v: num(p.v) } : undefined, out: null };
  });
  if (!r) return null;
  return { state: r.state, now: r.now, seated: r.me.seat !== null, room: r.me.room, players: others(r.me.room, r.me.id, r.now) };
}

export async function act(token: string, action: Action) {
  const r = withPlayer(token, (s, now) => ({ out: apply(s, action, now) }));
  return r && { ...r.out, state: r.state, now: r.now };
}
