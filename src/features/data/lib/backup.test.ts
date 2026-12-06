import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { afterEach, beforeEach, describe, expect, it } from "vitest";
import { openDb as open, type Db } from "@/shared/db/connection";
import { students } from "@/shared/db/schema";
import { backupDatabase, backupDue, backupName, BACKUP_KEEP, listBackups } from "./backup";

// Windows can't delete a folder while a database in it is open, so every one opened here is closed after.
const opened: Db[] = [];
const openDb = (file: string) => {
  const db = open(file);
  opened.push(db);
  return db;
};

let dir: string;
let dbFile: string;
const day = (n: number) => new Date(Date.UTC(2026, 11, n, 9, 30));

beforeEach(() => {
  dir = fs.mkdtempSync(path.join(os.tmpdir(), "ssa-backup-"));
  dbFile = path.join(dir, "app.db");
});
afterEach(() => {
  for (const db of opened.splice(0)) db.$client.close();
  fs.rmSync(dir, { recursive: true, force: true });
});

describe("backups", () => {
  it("makes a complete copy that opens and holds the same rows, even with writes still in the WAL file", () => {
    const live = openDb(dbFile); // stays open, like the running app
    live.insert(students).values({ name: "Ann" }).run();
    live.insert(students).values({ name: "Bob" }).run();

    const file = backupDatabase(dbFile, path.join(dir, "backups"), day(3));
    expect(path.basename(file)).toBe("app-2026-12-03.db");

    const restored = openDb(file); // also proves migrations are all in the copy
    expect(
      restored
        .select()
        .from(students)
        .all()
        .map((s) => s.name)
        .sort(),
    ).toEqual(["Ann", "Bob"]);
    // No half-written temporary file is left behind.
    expect(fs.readdirSync(path.join(dir, "backups")).filter((f) => f.endsWith(".partial"))).toEqual([]);
  });

  it("replaces the same day's backup with a fresher one", () => {
    const live = openDb(dbFile);
    const backups = path.join(dir, "backups");
    backupDatabase(dbFile, backups, day(3));
    live.insert(students).values({ name: "Late" }).run();
    backupDatabase(dbFile, backups, day(3));
    expect(listBackups(backups)).toEqual(["app-2026-12-03.db"]);
    expect(openDb(path.join(backups, "app-2026-12-03.db")).select().from(students).all()).toHaveLength(1);
  });

  it("keeps only the newest few, newest first", () => {
    openDb(dbFile);
    const backups = path.join(dir, "backups");
    for (let d = 1; d <= BACKUP_KEEP + 3; d++) backupDatabase(dbFile, backups, day(d));
    const kept = listBackups(backups);
    expect(kept).toHaveLength(BACKUP_KEEP);
    expect(kept[0]).toBe(backupName(day(BACKUP_KEEP + 3)));
    expect(kept.at(-1)).toBe(backupName(day(4)));
  });

  it("ignores files that aren't backups when counting or pruning", () => {
    openDb(dbFile);
    const backups = path.join(dir, "backups");
    fs.mkdirSync(backups);
    fs.writeFileSync(path.join(backups, "notes.txt"), "keep me");
    for (let d = 1; d <= 3; d++) backupDatabase(dbFile, backups, day(d), 1);
    expect(fs.existsSync(path.join(backups, "notes.txt"))).toBe(true);
    expect(listBackups(backups)).toHaveLength(1);
  });

  it("knows when today's backup is missing", () => {
    openDb(dbFile);
    const backups = path.join(dir, "backups");
    expect(backupDue(backups, day(3))).toBe(true);
    backupDatabase(dbFile, backups, day(3));
    expect(backupDue(backups, day(3))).toBe(false);
    expect(backupDue(backups, day(4))).toBe(true);
  });

  it("fails cleanly, writing nothing, when there is no database yet", () => {
    const backups = path.join(dir, "backups");
    expect(() => backupDatabase(path.join(dir, "missing.db"), backups, day(3))).toThrow();
    expect(listBackups(backups)).toEqual([]);
    expect(fs.existsSync(path.join(dir, "missing.db"))).toBe(false);
  });
});
