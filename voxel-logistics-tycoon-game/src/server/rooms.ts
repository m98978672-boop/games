// Диспетчер комнат (добавлен агентом при распаковке ZIP):
// есть DATABASE_URL — работает PostgreSQL-версия (rooms.pg.ts, как в исходном ZIP),
// нет DATABASE_URL — in-memory версия (rooms.memory.ts), состояние в памяти процесса.
import * as memory from "./rooms.memory";
import * as pg from "./rooms.pg";
import type { Action } from "@/game/rules";
import type { Pose } from "@/db/schema";

export type { PublicPlayer } from "./rooms.memory";
export const SEATS = 5;

const usePg = () => !!process.env.DATABASE_URL;

export function join(input: { token?: string; company?: string; room?: string; lang?: string; save?: unknown }) {
  return usePg() ? pg.join(input) : memory.join(input);
}

export function sync(token: string, body: { pose?: Partial<Pose>; meters?: number; hits?: number; jobLag?: number; inc?: { uid: string; sev: number; fault: boolean }[] }) {
  return usePg() ? pg.sync(token, body) : memory.sync(token, body);
}

export function act(token: string, action: Action) {
  return usePg() ? pg.act(token, action) : memory.act(token, action);
}
