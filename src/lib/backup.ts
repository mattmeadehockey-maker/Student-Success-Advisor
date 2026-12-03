/**
 * Consistent copies of the database. SQLite's VACUUM INTO writes a complete, defragmented copy while the app
 * keeps running (copying the .db file by hand can catch it mid-write, and misses the -wal file). The copy is
 * written under a temporary name and renamed, so a crash never leaves a half-written backup that looks real.
 * No Next imports, so the command-line tool and tests can use it.
 */

import fs from "node:fs";
import path from "node:path";
import Database from "better-sqlite3";

export const BACKUP_KEEP = 7;
const NAME = /^app-(\d{4}-\d{2}-\d{2})\.db$/;

export const backupName = (now: Date) => `app-${now.toISOString().slice(0, 10)}.db`;

/** Backups in a folder, newest first. */
export function listBackups(dir: string): string[] {
  if (!fs.existsSync(dir)) return [];
  return fs
    .readdirSync(dir)
    .filter((f) => NAME.test(f))
    .sort()
    .reverse();
}

/** Writes today's backup (replacing one already made today) and deletes all but the newest `keep`. */
export function backupDatabase(
  dbFile: string,
  dir: string,
  now: Date = new Date(),
  keep: number = BACKUP_KEEP,
): string {
  fs.mkdirSync(dir, { recursive: true });
  const target = path.join(dir, backupName(now));
  const temp = `${target}.partial`;
  fs.rmSync(temp, { force: true });

  const source = new Database(dbFile, { readonly: true, fileMustExist: true });
  try {
    source.exec(`VACUUM INTO '${temp.replace(/'/g, "''")}'`);
  } finally {
    source.close();
  }
  fs.renameSync(temp, target);

  for (const old of listBackups(dir).slice(Math.max(keep, 1))) fs.rmSync(path.join(dir, old), { force: true });
  return target;
}

/** True when there is no backup yet for today's date. */
export function backupDue(dir: string, now: Date = new Date()): boolean {
  return !listBackups(dir).includes(backupName(now));
}
