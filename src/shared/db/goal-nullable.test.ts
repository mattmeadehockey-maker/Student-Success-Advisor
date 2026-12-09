import path from "node:path";
import Database from "better-sqlite3";
import { drizzle } from "drizzle-orm/better-sqlite3";
import { migrate } from "drizzle-orm/better-sqlite3/migrator";
import { describe, expect, it } from "vitest";
import { makeGoalNullable } from "./goal-nullable";

function legacyDb() {
  const sqlite = new Database(":memory:");
  sqlite.pragma("foreign_keys = ON");
  migrate(drizzle(sqlite), { migrationsFolder: path.resolve(process.cwd(), "drizzle") });
  return sqlite;
}

describe("making a course's goal optional", () => {
  it("keeps every course and everything attached to it, and lets a goal be empty", () => {
    const db = legacyDb();
    db.prepare("INSERT INTO students (id, name) VALUES ('s1', 'Ann')").run();
    db.prepare(
      "INSERT INTO courses (id, student_id, name, code, term, term_start_date, target_grade) VALUES ('c1','s1','Chem','CHEM 201','F26','2026-09-01','B+')",
    ).run();
    db.prepare(
      "INSERT INTO assignments (id, course_id, title, points_possible, status) VALUES ('a1','c1','HW 1',10,'upcoming')",
    ).run();
    db.prepare("INSERT INTO grading_categories (id, course_id, name, weight) VALUES ('g1','c1','HW',100)").run();

    expect(makeGoalNullable(db)).toBe(true);
    expect(makeGoalNullable(db)).toBe(false); // already done: nothing to do

    expect(db.prepare("SELECT target_grade FROM courses WHERE id='c1'").get()).toEqual({ target_grade: "B+" });
    expect(db.prepare("SELECT count(*) n FROM assignments").get()).toEqual({ n: 1 });
    expect(db.prepare("SELECT count(*) n FROM grading_categories").get()).toEqual({ n: 1 });
    db.prepare(
      "INSERT INTO courses (id, student_id, name, code, term, term_start_date) VALUES ('c2','s1','Math','MATH 1','F26','2026-09-01')",
    ).run();
    expect(db.prepare("SELECT target_grade FROM courses WHERE id='c2'").get()).toEqual({ target_grade: null });
    expect(db.pragma("foreign_key_check")).toEqual([]);
    expect(db.pragma("foreign_keys", { simple: true })).toBe(1);
    // The index and the cascade still work.
    expect(db.prepare("SELECT name FROM sqlite_master WHERE name='courses_student_idx'").get()).toBeTruthy();
    db.prepare("DELETE FROM courses WHERE id='c1'").run();
    expect(db.prepare("SELECT count(*) n FROM assignments").get()).toEqual({ n: 0 });
  });

  it("marks goals other than the old default A as chosen, and leaves A unconfirmed", () => {
    const db = new Database(":memory:");
    db.pragma("foreign_keys = ON");
    // Apply everything before 0038, add courses, then 0038's two statements by hand.
    migrate(drizzle(db), { migrationsFolder: path.resolve(process.cwd(), "drizzle") });
    db.prepare("INSERT INTO students (id, name) VALUES ('s1', 'Ann')").run();
    db.exec("UPDATE courses SET goal_set_at = NULL");
    const add = (id: string, goal: string) =>
      db
        .prepare(
          "INSERT INTO courses (id, student_id, name, code, term, term_start_date, target_grade) VALUES (?, 's1', 'n', ?, 'F', '2026-09-01', ?)",
        )
        .run(id, id, goal);
    add("a", "A");
    add("b", "B");
    add("p", "Pass");
    db.exec("UPDATE courses SET goal_set_at = unixepoch() * 1000 WHERE target_grade <> 'A'");
    const state = Object.fromEntries(
      (db.prepare("SELECT id, goal_set_at FROM courses").all() as { id: string; goal_set_at: number | null }[]).map(
        (r) => [r.id, r.goal_set_at !== null],
      ),
    );
    expect(state).toEqual({ a: false, b: true, p: true });
  });
});
