/**
 *   npm run backup            one backup now, into <data folder>/backups (keeps the newest 7)
 *   npm run backup -- --loop  stays running: makes today's backup if there isn't one, checks again every hour
 *
 * The container runs the loop next to the app (see docker-entrypoint.sh). Backups are on the same volume as
 * the database, so they protect against a bad deploy or a deleted row, not against losing the volume: pull
 * a copy to your own computer too (docs/deploy.md).
 */

import fs from "node:fs";
import path from "node:path";
import { backupDatabase, backupDue, listBackups } from "./backup";
import { offsiteConfig, offsiteDue, pushOffsite, writeOffsiteStatus } from "./offsite";
import Database from "better-sqlite3";
import { drizzle } from "drizzle-orm/better-sqlite3";
import { defaultDbPath } from "@/shared/db/connection";
import * as schema from "@/shared/db/schema";
import { deleteStaleVisitorDemos } from "@/shared/data/demo-store";

const dbFile = defaultDbPath();
const dir = path.join(path.dirname(dbFile), "backups");

function once(): void {
  try {
    const file = backupDatabase(dbFile, dir);
    console.log(`Backup written: ${path.basename(file)}`);
  } catch (error) {
    // The message names no secrets: it is SQLite's or the file system's.
    console.error(`Backup failed: ${error instanceof Error ? error.message : "unknown error"}`);
    process.exitCode = 1;
  }
}

/** Removes visitors' demo students older than a day (opened from /demo). Best effort: a failure never stops backups. */
function sweepDemos(): void {
  try {
    if (!fs.existsSync(dbFile)) return;
    // Its own short connection: no migrations here (the app runs those), and foreign keys on so a deleted demo takes
    // its courses and scores with it.
    const sqlite = new Database(dbFile, { timeout: 5000 });
    try {
      sqlite.pragma("foreign_keys = ON");
      const removed = deleteStaleVisitorDemos(drizzle(sqlite, { schema }));
      if (removed > 0) console.log(`Removed ${removed} old demo student${removed === 1 ? "" : "s"}.`);
    } finally {
      sqlite.close();
    }
  } catch (error) {
    console.error(`Demo cleanup failed: ${error instanceof Error ? error.message : "unknown error"}`);
  }
}

/**
 * Pushes the newest backup and the uploads, encrypted, to off-site storage when it is set up (OFFSITE_* and BACKUP_KEY
 * secrets) and today's copy isn't there yet. Best effort: the result goes to a status file the Admin page reads, and a
 * failure is retried at the next hourly check.
 */
async function offsiteTick(force = false): Promise<void> {
  const cfg = offsiteConfig();
  if (!cfg || (!force && !offsiteDue(dir))) return;
  const newest = listBackups(dir)[0];
  if (!newest) return;
  try {
    const r = await pushOffsite({
      cfg,
      backupFile: path.join(dir, newest),
      uploadsDir: path.join(path.dirname(dbFile), "uploads"),
    });
    writeOffsiteStatus(dir, { at: new Date().toISOString(), ok: true, detail: `${r.key}, ${r.bytes} bytes` });
    console.log(`Off-site copy written: ${r.key}${r.deleted ? `, removed ${r.deleted} old` : ""}`);
  } catch (error) {
    const detail = error instanceof Error ? error.message : "unknown error";
    writeOffsiteStatus(dir, { at: new Date().toISOString(), ok: false, detail });
    console.error(`Off-site copy failed: ${detail}`);
    process.exitCode = 1;
  }
}

if (process.argv.includes("--loop")) {
  const tick = () => {
    if (fs.existsSync(dbFile) && backupDue(dir)) once();
    sweepDemos();
    void offsiteTick();
  };
  tick();
  setInterval(tick, 60 * 60_000);
} else {
  once();
  if (process.argv.includes("--offsite")) void offsiteTick(true);
}
