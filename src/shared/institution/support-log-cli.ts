/**
 *   npm run support:log -- --institution <id or name> --reason "why"
 *
 * Writes "Support looked at the data on the server" to the institution's activity record. Use it every time you open one
 * institution's data outside the app (a database query, a backup, a log). Its Administrators can read it.
 */

import { defaultDbPath, openDb } from "@/shared/db/connection";
import { recordEvent } from "./events";
import { listInstitutions } from "./institutions";

const arg = (name: string) => {
  const i = process.argv.indexOf(`--${name}`);
  return i > 0 ? process.argv[i + 1] : undefined;
};

const key = arg("institution")?.trim().toLowerCase();
const reason = arg("reason")?.trim();
if (!key || !reason) {
  console.error('Usage: npm run support:log -- --institution <id or name> --reason "why"');
  process.exit(1);
}
const db = openDb(defaultDbPath());
const found = listInstitutions(db).find((i) => i.id.toLowerCase() === key || i.name.toLowerCase() === key);
if (!found) {
  console.error("No institution with that id or name.");
  process.exit(1);
}
recordEvent(db, found.id, "support.server_access", "Support", reason);
console.log(`Recorded for ${found.name}.`);
