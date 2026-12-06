import fs from "node:fs";
import path from "node:path";
import Database from "better-sqlite3";
import { eq } from "drizzle-orm";
import { beforeEach, describe, expect, it } from "vitest";
import { openDb, type Db } from "@/shared/db/connection";
import { courses, semesters, students } from "@/shared/db/schema";
import {
  addSemester,
  checkSemesterName,
  ensureSemester,
  listSemesters,
  reorderSemesters,
  semesterLabel,
} from "./semesters";

describe("semesterLabel", () => {
  it("uses the course's own term text when it has one", () => {
    expect(semesterLabel("  Fall 2027 ", "2027-08-30")).toBe("Fall 2027");
  });

  it("otherwise names the season from the start date", () => {
    expect(semesterLabel("", "2026-08-31")).toBe("Fall 2026");
    expect(semesterLabel("", "2026-12-01")).toBe("Fall 2026");
    expect(semesterLabel("", "2027-01-18")).toBe("Spring 2027");
    expect(semesterLabel("", "2027-05-10")).toBe("Spring 2027");
    expect(semesterLabel("", "2027-06-07")).toBe("Summer 2027");
  });
});

describe("semesters", () => {
  let db: Db;
  let studentId: string;
  let otherId: string;

  beforeEach(() => {
    db = openDb(":memory:");
    studentId = db.insert(students).values({ name: "A" }).returning().get().id;
    otherId = db.insert(students).values({ name: "B" }).returning().get().id;
  });

  const names = () => listSemesters(db, studentId).map((s) => s.name);

  it("puts a new semester at the top", () => {
    addSemester(db, studentId, "Fall 2026");
    addSemester(db, studentId, "Spring 2027");
    expect(names()).toEqual(["Spring 2027", "Fall 2026"]);
  });

  it("ensureSemester reuses a name, ignoring case, and only for the same student", () => {
    const a = ensureSemester(db, studentId, "Fall 2026");
    expect(ensureSemester(db, studentId, " fall 2026 ")).toBe(a);
    expect(ensureSemester(db, otherId, "Fall 2026")).not.toBe(a);
    expect(names()).toEqual(["Fall 2026"]);
  });

  it("checks names", () => {
    const id = addSemester(db, studentId, "Fall 2026");
    addSemester(db, otherId, "Spring 2027");
    expect(checkSemesterName(db, studentId, "   ")).toMatchObject({ ok: false });
    expect(checkSemesterName(db, studentId, "x".repeat(61))).toMatchObject({ ok: false });
    expect(checkSemesterName(db, studentId, "FALL 2026")).toMatchObject({ ok: false });
    // keeping its own name (or changing only the case) is fine; another student's name is free
    expect(checkSemesterName(db, studentId, "FALL 2026", id)).toEqual({ ok: true, name: "FALL 2026" });
    expect(checkSemesterName(db, studentId, "Spring   2027")).toEqual({ ok: true, name: "Spring 2027" });
  });

  it("reorders, and refuses ids that aren't exactly the student's own", () => {
    const a = addSemester(db, studentId, "A");
    const b = addSemester(db, studentId, "B");
    const c = addSemester(db, studentId, "C");
    expect(names()).toEqual(["C", "B", "A"]);

    expect(reorderSemesters(db, studentId, [a, c, b])).toBe(true);
    expect(names()).toEqual(["A", "C", "B"]);

    const foreign = addSemester(db, otherId, "Theirs");
    expect(reorderSemesters(db, studentId, [a, c, foreign])).toBe(false);
    expect(reorderSemesters(db, studentId, [a, c])).toBe(false);
    expect(reorderSemesters(db, studentId, [a, a, c])).toBe(false);
    expect(names()).toEqual(["A", "C", "B"]);
    expect(listSemesters(db, otherId).map((s) => s.name)).toEqual(["Theirs"]);
  });

  it("keeps courses when a semester is renamed", () => {
    const id = addSemester(db, studentId, "Fall 2026");
    db.insert(courses)
      .values({ studentId, semesterId: id, name: "N", code: "C 1", term: "", termStartDate: "2026-08-31" })
      .run();
    db.update(semesters).set({ name: "Junior fall" }).where(eq(semesters.id, id)).run();
    expect(db.select().from(courses).get()?.semesterId).toBe(id);
  });
});

describe("migration 0006 backfill", () => {
  it("files existing courses under a semester per term, newest first", () => {
    const sqlite = new Database(":memory:");
    sqlite.pragma("foreign_keys = ON");
    const dir = path.resolve(process.cwd(), "drizzle");
    const run = (file: string) => {
      for (const stmt of fs.readFileSync(path.join(dir, file), "utf8").split("--> statement-breakpoint"))
        sqlite.exec(stmt);
    };
    for (const f of fs
      .readdirSync(dir)
      .filter((f) => /^000[0-5]_.*\.sql$/.test(f))
      .sort())
      run(f);

    sqlite.exec(`INSERT INTO students (id, name) VALUES ('s1', 'A'), ('s2', 'B')`);
    const add = (id: string, student: string, term: string, start: string) =>
      sqlite
        .prepare(`INSERT INTO courses (id, student_id, name, code, term, term_start_date) VALUES (?, ?, 'n', ?, ?, ?)`)
        .run(id, student, id, term, start);
    add("a", "s1", "", "2026-08-31"); // no term text: named from the date
    add("b", "s1", "", "2026-09-08");
    add("c", "s1", "Spring 2026", "2026-01-12");
    add("d", "s1", "fall 2026", "2026-08-31"); // same semester as "Fall 2026", ignoring case
    add("e", "s2", "", "2027-01-18");

    run(fs.readdirSync(dir).find((f) => /^0006_.*\.sql$/.test(f))!);

    const rows = sqlite.prepare(`SELECT student_id s, name, position FROM semesters ORDER BY s, position`).all();
    expect(rows).toEqual([
      { s: "s1", name: expect.stringMatching(/^[Ff]all 2026$/), position: 0 },
      { s: "s1", name: "Spring 2026", position: 1 },
      { s: "s2", name: "Spring 2027", position: 0 },
    ]);
    const filed = sqlite
      .prepare(`SELECT c.id id, s.name name FROM courses c JOIN semesters s ON s.id = c.semester_id ORDER BY c.id`)
      .all() as { id: string; name: string }[];
    expect(filed.map((r) => r.id)).toEqual(["a", "b", "c", "d", "e"]);
    expect(new Set(filed.filter((r) => ["a", "b", "d"].includes(r.id)).map((r) => r.name)).size).toBe(1);
  });
});
