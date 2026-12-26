import { randomBytes } from "crypto";
import { and, eq, isNotNull, sql } from "drizzle-orm";
import { db } from "@/db";
import { players, type Pose } from "@/db/schema";
import { apply, incident, newGame, restoreSave, settle, type Action, type GameState } from "@/game/rules";
import { isLang } from "@/game/i18n";

export const SEATS = 5;
const AWAY_MS = 90_000; // после этого место в комнате может занять другой

let ready: Promise<unknown> | null = null;
/** Создаёт таблицу при первом запуске на чистой базе */
export function ensureSchema() {
  ready ??= db
    .execute(sql`
      create table if not exists players (
        id uuid primary key default gen_random_uuid(),
        token text not null constraint players_token_unique unique,
        room text not null, seat integer, state jsonb not null, pose jsonb, last_seen bigint not null
      );
      create unique index if not exists players_room_seat on players (room, seat);
      create index if not exists players_room on players (room);`)
    .catch((e) => { ready = null; throw e; });
  return ready;
}

type Tx = Parameters<Parameters<typeof db.transaction>[0]>[0];
const lockRooms = (tx: Tx) => tx.execute(sql`select pg_advisory_xact_lock(77123)`);

async function freeSeat(tx: Tx, room: string, now: number): Promise<number | null> {
  const rows = await tx.select({ id: players.id, seat: players.seat, last: players.lastSeen }).from(players).where(and(eq(players.room, room), isNotNull(players.seat)));
  for (let i = 0; i < SEATS; i++) if (!rows.some((r) => r.seat === i)) return i;
  const away = rows.filter((r) => now - r.last > AWAY_MS).sort((a, b) => a.last - b.last)[0];
  if (!away) return null;
  await tx.update(players).set({ seat: null }).where(eq(players.id, away.id));
  return away.seat;
}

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

export async function join(input: { token?: string; company?: string; room?: string; lang?: string; save?: unknown }) {
  await ensureSchema();
  return db.transaction(async (tx) => {
    await lockRooms(tx);
    const now = Date.now();
    const want = (input.room ?? "").trim().toUpperCase().slice(0, 8);
    const me = input.token ? (await tx.select().from(players).where(eq(players.token, input.token)))[0] : undefined;
    let room = want || me?.room || "";
    let seat: number | null = null;
    if (me && me.seat !== null && me.room === room) seat = me.seat;
    else if (want) {
      seat = await freeSeat(tx, want, now);
      if (seat === null) return { error: "В этой комнате уже 5 игроков" };
    } else {
      // быстрый вход: своя прежняя комната, затем любая живая со свободным местом
      const live = await tx.select({ room: players.room, n: sql<number>`count(*)::int` }).from(players)
        .where(and(isNotNull(players.seat), sql`${players.lastSeen} > ${now - AWAY_MS}`)).groupBy(players.room);
      const options = [room, ...live.filter((r) => r.n < SEATS).sort((a, b) => b.n - a.n).map((r) => r.room)].filter(Boolean);
      for (const r of options) {
        seat = await freeSeat(tx, r, now);
        if (seat !== null) { room = r; break; }
      }
      if (seat === null) { room = code(); seat = 0; }
    }
    if (me) {
      const s = me.state;
      if (isLang(input.lang)) s.lang = input.lang;
      settle(s, now);
      if (s.seat !== seat) reseat(s, seat);
      await tx.update(players).set({ room, seat, state: s, pose: me.seat === seat && me.room === room ? me.pose : null, lastSeen: now }).where(eq(players.id, me.id));
      return { token: me.token, id: me.id, room, seat, state: s, pose: me.seat === seat ? me.pose : null, now };
    }
    const token = randomBytes(24).toString("hex");
    // автосейв клиента на случай, если запись в БД не найдена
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
    const [row] = await tx.insert(players).values({ token, room, seat, state: s, pose, lastSeen: now }).returning({ id: players.id });
    return { token, id: row.id, room, seat, state: s, pose, now };
  });
}

export interface PublicPlayer {
  id: string;
  seat: number;
  online: boolean;
  pose: Pose | null;
  state: Pick<GameState, "company" | "money" | "xp" | "base" | "fleet" | "active" | "stats"> & { staff: number; loaded: boolean };
}

async function others(room: string, meId: string, now: number): Promise<PublicPlayer[]> {
  const rows = await db.select().from(players).where(and(eq(players.room, room), isNotNull(players.seat)));
  return rows.filter((r) => r.id !== meId).map((r) => {
    const s = r.state;
    if (now - r.lastSeen > 3000) settle(s, now); // только для показа, без записи
    return {
      id: r.id, seat: r.seat!, online: now - r.lastSeen < 8000, pose: r.pose,
      state: { company: s.company, money: s.money, xp: s.xp, base: s.base, fleet: s.fleet, active: s.active, stats: s.stats, staff: s.staff.length, loaded: s.job?.stage === "deliver" },
    };
  });
}

const num = (v: unknown) => (typeof v === "number" && Number.isFinite(v) ? v : 0);

async function withPlayer<T>(token: string, fn: (s: GameState, now: number, last: number) => { pose?: Pose; out: T }) {
  await ensureSchema();
  return db.transaction(async (tx) => {
    const [me] = await tx.select().from(players).where(eq(players.token, token)).for("update");
    if (!me) return null;
    const now = Date.now(), s = me.state;
    settle(s, now);
    const { pose, out } = fn(s, now, me.lastSeen);
    await tx.update(players).set({ state: s, lastSeen: now, ...(pose ? { pose } : {}) }).where(eq(players.id, me.id));
    return { me, state: s, now, out };
  });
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
  const r = await withPlayer(token, (s, now) => {
    applyBotReport(s, body, now);
    const p = body.pose;
    return { pose: p ? { x: num(p.x), z: num(p.z), h: num(p.h), v: num(p.v) } : undefined, out: null };
  });
  if (!r) return null;
  return { state: r.state, now: r.now, seated: r.me.seat !== null, room: r.me.room, players: await others(r.me.room, r.me.id, r.now) };
}

export async function act(token: string, action: Action) {
  const r = await withPlayer(token, (s, now) => ({ out: apply(s, action, now) }));
  return r && { ...r.out, state: r.state, now: r.now };
}
