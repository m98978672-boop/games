import { drizzle } from "drizzle-orm/node-postgres";
import { Pool } from "pg";

const databaseUrl = process.env.DATABASE_URL;

// Без DATABASE_URL игра работает на in-memory комнатах (src/server/rooms.ts):
// пул ниже не используется, поэтому не бросаем ошибку при импорте (агент).

const globalForDb = globalThis as typeof globalThis & {
  __arenaNextJsPostgresqlPool?: Pool;
};

export const pool =
  globalForDb.__arenaNextJsPostgresqlPool ??
  new Pool({
    connectionString: databaseUrl ?? "postgres://unused:unused@127.0.0.1:1/unused",
    connectionTimeoutMillis: databaseUrl ? undefined : 1500,
  });

if (process.env.NODE_ENV !== "production") {
  globalForDb.__arenaNextJsPostgresqlPool = pool;
}

export const db = drizzle(pool);
