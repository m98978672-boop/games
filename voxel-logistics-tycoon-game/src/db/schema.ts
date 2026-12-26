import { bigint, index, integer, jsonb, pgTable, text, uniqueIndex, uuid } from "drizzle-orm/pg-core";
import type { GameState } from "@/game/rules";

export interface Pose {
  x: number;
  z: number;
  h: number;
  v: number;
}

export const players = pgTable(
  "players",
  {
    id: uuid("id").primaryKey().defaultRandom(),
    token: text("token").notNull().unique(),
    room: text("room").notNull(),
    // место 0..4; null, если игрок вышел и место занял другой
    seat: integer("seat"),
    state: jsonb("state").$type<GameState>().notNull(),
    pose: jsonb("pose").$type<Pose>(),
    lastSeen: bigint("last_seen", { mode: "number" }).notNull(),
  },
  (t) => [uniqueIndex("players_room_seat").on(t.room, t.seat), index("players_room").on(t.room)],
);
