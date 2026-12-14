import path from "node:path";
import Database from "better-sqlite3";
import { drizzle } from "drizzle-orm/better-sqlite3";
import { migrate } from "drizzle-orm/better-sqlite3/migrator";
import { describe, expect, it } from "vitest";
import * as schema from "@/shared/db/schema";
import type { Db } from "@/shared/db/connection";
import { loadFinalGrades } from "./history";

function setup() {
  const sqlite = new Database(":memory:");
  sqlite.pragma("foreign_keys = ON");
  const db = drizzle(sqlite, { schema });
  migrate(db, { migrationsFolder: path.resolve(process.cwd(), "drizzle") });
  sqlite.prepare("INSERT INTO students (id, name) VALUES ('s1', 'Ann')").run();
  const course = (id: string, extra = "") =>
    sqlite
      .prepare(
        `INSERT INTO courses (id, student_id, name, code, term, term_start_date, graded_credits ${extra ? ", completed_at, final_grade, final_percent" : ""}) VALUES (?, 's1', 'Chem', ?, 'F26', '2026-09-01', 4 ${extra ? ", ?, ?, ?" : ""})`,
      )
      .run(id, id, ...(extra ? [1, "A-", 91.5] : []));
  return { sqlite, db: db as unknown as Db, course };
}

describe("loadFinalGrades with a reported final", () => {
  it("counts a course the student marked completed", () => {
    const { db, course } = setup();
    course("c1", "done");
    course("c2");
    const finals = loadFinalGrades(db, "s1");
    expect(finals.get("c1")).toMatchObject({
      grade: "A-",
      gradeType: "letter",
      credits: 4,
      source: "reported",
      percent: 91.5,
    });
    expect(finals.has("c2")).toBe(false);
  });
});
