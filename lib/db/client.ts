import Database from "better-sqlite3";
import { drizzle, type BetterSQLite3Database } from "drizzle-orm/better-sqlite3";
import { migrate } from "drizzle-orm/better-sqlite3/migrator";
import fs from "node:fs";
import path from "node:path";
import * as schema from "./schema";
import { seedDatabase } from "./seed";

export type DB = BetterSQLite3Database<typeof schema>;

export const DB_FILE = process.env.DATABASE_FILE ?? path.join(process.cwd(), "data", "routine.db");

export function openDatabase(file: string = DB_FILE): DB {
  if (file !== ":memory:") fs.mkdirSync(path.dirname(file), { recursive: true });
  const sqlite = new Database(file);
  sqlite.pragma("journal_mode = WAL");
  sqlite.pragma("foreign_keys = ON");
  const db = drizzle(sqlite, { schema });
  migrate(db, { migrationsFolder: path.join(process.cwd(), "drizzle") });
  return db;
}

const g = globalThis as unknown as { __yeDb?: DB };

/** Singleton connection. Migrates on first open and seeds demo data into an empty database. */
export function getDb(): DB {
  if (!g.__yeDb) {
    const db = openDatabase();
    if (process.env.AUTO_SEED !== "false") seedDatabase(db);
    g.__yeDb = db;
  }
  return g.__yeDb;
}

export { schema };
