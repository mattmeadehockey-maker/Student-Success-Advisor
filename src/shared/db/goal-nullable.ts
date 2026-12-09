/**
 * Lets a course have no goal: removes NOT NULL (and the default "A") from `courses.target_grade`.
 * SQLite can't do that in place, so the table is rebuilt the way SQLite's own documentation prescribes: foreign keys
 * off, copy into a new table, swap, check, foreign keys back on. It has to run outside a migration because a
 * migration runs inside a transaction, where switching foreign keys off does nothing and dropping `courses` would
 * erase everything attached to it. Does nothing once the column is already nullable, so it is safe on every start.
 */

import type Database from "better-sqlite3";

export function makeGoalNullable(sqlite: Database.Database): boolean {
  const col = (sqlite.pragma("table_info(courses)") as { name: string; notnull: number }[]).find(
    (c) => c.name === "target_grade",
  );
  if (!col || col.notnull === 0) return false;

  const rows = sqlite
    .prepare("SELECT type, sql FROM sqlite_master WHERE tbl_name = 'courses' AND sql IS NOT NULL")
    .all() as {
    type: string;
    sql: string;
  }[];
  const table = rows.find((r) => r.type === "table")!.sql;
  const next = table
    .replace(/(`?target_grade`?)\s+text[^,]*?NOT NULL/i, "$1 text")
    .replace(/CREATE TABLE\s+`?courses`?/i, "CREATE TABLE `courses_new`");
  if (next === table || !next.includes("courses_new")) throw new Error("Unexpected courses table definition.");
  const indexes = rows.filter((r) => r.type === "index").map((r) => r.sql);

  sqlite.pragma("foreign_keys = OFF");
  try {
    sqlite.exec("BEGIN");
    try {
      sqlite.exec(next);
      sqlite.exec("INSERT INTO `courses_new` SELECT * FROM `courses`");
      sqlite.exec("DROP TABLE `courses`");
      sqlite.exec("ALTER TABLE `courses_new` RENAME TO `courses`");
      for (const ix of indexes) sqlite.exec(ix);
      const broken = sqlite.pragma("foreign_key_check") as unknown[];
      if (broken.length > 0) throw new Error("Foreign key check failed after rebuilding courses.");
      sqlite.exec("COMMIT");
    } catch (e) {
      sqlite.exec("ROLLBACK");
      throw e;
    }
  } finally {
    sqlite.pragma("foreign_keys = ON");
  }
  return true;
}
