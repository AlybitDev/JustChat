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
  });
  const db = createDb(client);

  if (process.env.NODE_ENV !== "production") {
    globalForDb.justchatDb = db;
    globalForDb.justchatClient = client;
  }

  return db;
}

export { schema };
