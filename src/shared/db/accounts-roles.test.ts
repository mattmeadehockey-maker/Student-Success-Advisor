import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import Database from "better-sqlite3";
import { drizzle } from "drizzle-orm/better-sqlite3";
import { migrate } from "drizzle-orm/better-sqlite3/migrator";
import { afterEach, beforeEach, describe, expect, it } from "vitest";
import { splitStaffFromStudents } from "./accounts-roles";
import { openDb } from "./connection";

/**
 * The accounts rebuild (restructure plan 5.2), run on a database as it was before Phase 2: migrated up to 0075 only, with
 * students, an owner, sessions, and advisors, then migration 0076 and the rebuild.
 */

const ROOT = path.resolve(__dirname, "../../..");
let dir: string;
let sqlite: Database.Database;

function oldDatabase() {
  // A copy of the migrations folder that stops at 0075, so the database has the old `accounts` and `school_advisors`.
  fs.mkdirSync(path.join(dir, "meta"));
  const journal = JSON.parse(fs.readFileSync(path.join(ROOT, "drizzle/meta/_journal.json"), "utf8")) as {
    entries: { idx: number; tag: string }[];
  };
  const kept = journal.entries.filter((e) => e.idx <= 75);
  fs.writeFileSync(path.join(dir, "meta/_journal.json"), JSON.stringify({ ...journal, entries: kept }));
  for (const e of kept) fs.copyFileSync(path.join(ROOT, `drizzle/${e.tag}.sql`), path.join(dir, `${e.tag}.sql`));
  sqlite = new Database(":memory:");
  sqlite.pragma("foreign_keys = ON");
  migrate(drizzle(sqlite), { migrationsFolder: dir });
}

function applyMigration0076() {
  const sql = fs.readFileSync(path.join(ROOT, "drizzle/0076_institution_staff.sql"), "utf8");
  for (const stmt of sql.split("--> statement-breakpoint")) sqlite.exec(stmt);
}

function seed() {
  sqlite.exec(`INSERT INTO institutions (id, name) VALUES ('inst1', 'Test College')`);
  for (const [id, name] of [
    ["s-student", "Sam"],
    ["s-owner", "Olive"],
    ["s-empty", "Dana"],
    ["s-busy", "Bo"],
  ])
    sqlite.exec(`INSERT INTO students (id, name) VALUES ('${id}', '${name}')`);
  const acc = (id: string, student: string, admin = 0) =>
    sqlite.exec(
      `INSERT INTO accounts (id, student_id, username, email, password_hash, is_admin) VALUES ('${id}', '${student}', '${id}', '${id}@x.test', 'h', ${admin})`,
    );
  acc("a-student", "s-student");
  acc("a-owner", "s-owner", 1);
  acc("a-empty", "s-empty");
  acc("a-busy", "s-busy");
  sqlite.exec(`INSERT INTO sessions (id, account_id) VALUES ('sess1', 'a-student')`);
  sqlite.exec(
    `INSERT INTO courses (id, student_id, name, code, term, term_start_date, target_grade) VALUES ('c1', 's-busy', 'Chem', 'CHEM 201', 'Fall 2026', '2026-09-01', 'A')`,
  );
  sqlite.exec(`INSERT INTO school_advisors (id, institution_id, account_id) VALUES ('sa1', 'inst1', 'a-empty')`);
  sqlite.exec(`INSERT INTO school_advisors (id, institution_id, account_id) VALUES ('sa2', 'inst1', 'a-busy')`);
}

beforeEach(() => {
  dir = fs.mkdtempSync(path.join(os.tmpdir(), "roles-"));
  oldDatabase();
  seed();
  applyMigration0076();
});

afterEach(() => {
  sqlite.close();
  fs.rmSync(dir, { recursive: true, force: true });
});

describe("splitStaffFromStudents", () => {
  it("keeps students, the owner flag and sessions", () => {
    const result = splitStaffFromStudents(sqlite);
    expect(result.rebuilt).toBe(true);
    const rows = sqlite.prepare("SELECT id, role, student_id, is_owner FROM accounts ORDER BY id").all() as {
      id: string;
      role: string;
      student_id: string | null;
      is_owner: number;
    }[];
    expect(rows.find((r) => r.id === "a-student")).toMatchObject({
      role: "student",
      student_id: "s-student",
      is_owner: 0,
    });
    expect(rows.find((r) => r.id === "a-owner")).toMatchObject({ role: "student", is_owner: 1 });
    expect(sqlite.prepare("SELECT account_id FROM sessions WHERE id = 'sess1'").get()).toEqual({
      account_id: "a-student",
    });
    expect(sqlite.pragma("foreign_key_check")).toEqual([]);
  });

  it("turns an advisor with an empty student record into staff and removes that record", () => {
    const result = splitStaffFromStudents(sqlite);
    expect(result.convertedToStaff).toBe(1);
    expect(sqlite.prepare("SELECT role, student_id FROM accounts WHERE id = 'a-empty'").get()).toEqual({
      role: "staff",
      student_id: null,
    });
    expect(sqlite.prepare("SELECT id FROM students WHERE id = 's-empty'").get()).toBeUndefined();
    expect(sqlite.prepare("SELECT role, status FROM institution_staff WHERE account_id = 'a-empty'").get()).toEqual({
      role: "advisor",
      status: "active",
    });
  });

  it("never deletes real data: an advisor whose student record has courses stays a student, without staff access", () => {
    const result = splitStaffFromStudents(sqlite);
    expect(result.keptAsStudent).toEqual(["a-busy"]);
    expect(sqlite.prepare("SELECT role, student_id FROM accounts WHERE id = 'a-busy'").get()).toEqual({
      role: "student",
      student_id: "s-busy",
    });
    expect(sqlite.prepare("SELECT count(*) AS n FROM courses WHERE student_id = 's-busy'").get()).toEqual({ n: 1 });
    expect(
      sqlite.prepare("SELECT account_id FROM institution_staff WHERE account_id = 'a-busy'").get(),
    ).toBeUndefined();
  });

  it("does nothing the second time", () => {
    splitStaffFromStudents(sqlite);
    expect(splitStaffFromStudents(sqlite)).toEqual({ rebuilt: false, convertedToStaff: 0, keptAsStudent: [] });
  });

  it("enforces rule R1: a student account has a student record and a staff account has none", () => {
    splitStaffFromStudents(sqlite);
    const insert = (role: string, student: string | null) =>
      sqlite
        .prepare(
          "INSERT INTO accounts (id, role, student_id, username, email, password_hash) VALUES (?, ?, ?, ?, ?, 'h')",
        )
        .run(`x-${role}-${student}`, role, student, `u-${role}-${student}`, `${role}${student}@x.test`);
    expect(() => insert("student", null)).toThrow();
    expect(() => insert("staff", "s-student")).toThrow();
    sqlite.exec(`INSERT INTO students (id, name) VALUES ('s-new', 'New')`);
    expect(() => insert("student", "s-new")).not.toThrow();
    expect(() => insert("staff", null)).not.toThrow();
  });

  it("refuses a staff row for a student account", () => {
    splitStaffFromStudents(sqlite);
    expect(() =>
      sqlite
        .prepare(
          "INSERT INTO institution_staff (account_id, institution_id, role) VALUES ('a-student', 'inst1', 'advisor')",
        )
        .run(),
    ).toThrow(/Only a staff account/);
  });

  it("is already in place on a fresh database", () => {
    const fresh = openDb(":memory:");
    expect(fresh.$client.pragma("table_info(accounts)")).toEqual(
      expect.arrayContaining([
        expect.objectContaining({ name: "role" }),
        expect.objectContaining({ name: "is_owner" }),
      ]),
    );
  });
});
