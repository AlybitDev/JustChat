import "server-only";

import { drizzle } from "drizzle-orm/postgres-js";
import postgres from "postgres";

import * as schema from "./schema";

function createDb(client: postgres.Sql) {
  return drizzle(client, { schema });
}

type Database = ReturnType<typeof createDb>;

const globalForDb = globalThis as unknown as {
  justchatDb?: Database;
  justchatClient?: postgres.Sql;
};

export function getDb(): Database {
  if (globalForDb.justchatDb) return globalForDb.justchatDb;

  const url = process.env.DATABASE_URL;
  if (!url) {
    throw new Error("DATABASE_URL is not set");
  }

  const client = postgres(url, {
    max: 10,
    prepare: false,
    // Drizzle passes `date` values through as text. Pin ISO so a server-level
    // DateStyle such as `SQL, MDY` cannot change `YYYY-MM-DD` into `12/20/2026`.
    connection: { DateStyle: "ISO, MDY" },
  });
  const db = createDb(client);

  // Next.js can evaluate multiple server bundles in the same process. Cache on
  // globalThis so production requests reuse one connection pool instead of
  // leaking a new pool per module instance.
  globalForDb.justchatDb = db;
  globalForDb.justchatClient = client;

  return db;
}

/**
 * Close the cached pool and forget it. Integration tests need this so Vitest
 * can exit; the app never calls it in normal operation.
 */
export async function closeDb(): Promise<void> {
  const client = globalForDb.justchatClient;
  delete globalForDb.justchatDb;
  delete globalForDb.justchatClient;
  if (client) await client.end({ timeout: 5 });
}

export { schema };
