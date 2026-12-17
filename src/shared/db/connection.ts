/**
 * Opens the SQLite database and applies pending migrations.
 *
 * No `server-only` import here so CLI scripts (seed) and tests can use it.
 * App code should import from ./client instead.
 */

import fs from "node:fs";
import path from "node:path";
import Database from "better-sqlite3";
import { drizzle } from "drizzle-orm/better-sqlite3";
import { migrate } from "drizzle-orm/better-sqlite3/migrator";
import { splitStaffFromStudents } from "./accounts-roles";
import { makeGoalNullable } from "./goal-nullable";
import * as schema from "./schema";

export type Db = ReturnType<typeof openDb>;

export function defaultDbPath(): string {
  // Runtime-only path: keep the bundler from tracing the whole project.
  return path.resolve(/*turbopackIgnore: true*/ process.cwd(), process.env.DATABASE_PATH ?? "data/app.db");
}

export function openDb(file: string = defaultDbPath()) {
  if (file !== ":memory:") fs.mkdirSync(path.dirname(file), { recursive: true });
  const sqlite = new Database(file);
  sqlite.pragma("journal_mode = WAL");
  sqlite.pragma("foreign_keys = ON");
  const db = drizzle(sqlite, { schema });
  migrate(db, { migrationsFolder: path.resolve(/*turbopackIgnore: true*/ process.cwd(), "drizzle") });
  // Older databases still say a course must have a goal; this lifts that (and does nothing once done).
  makeGoalNullable(sqlite);
  // Staff accounts have no student record: loosens `accounts` and turns the old advisors into staff (once).
  splitStaffFromStudents(sqlite);
  return db;
}
