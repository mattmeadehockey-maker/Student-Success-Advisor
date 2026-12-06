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
import { backupDatabase, backupDue } from "./backup";
import { defaultDbPath } from "@/shared/db/connection";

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

if (process.argv.includes("--loop")) {
  const tick = () => {
    if (fs.existsSync(dbFile) && backupDue(dir)) once();
  };
  tick();
  setInterval(tick, 60 * 60_000);
} else {
  once();
}
