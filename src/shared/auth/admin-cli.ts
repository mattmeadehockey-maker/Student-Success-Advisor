/**
 *   npm run admin -- grant <username>    lets that account open the Admin page
 *   npm run admin -- revoke <username>   takes it away
 *   npm run admin -- list                who is an admin
 *   npm run admin -- mfa-off <username>  turns two-step sign-in off for an account that lost its phone and codes
 * For when no admin can sign in (run on the server: fly ssh console -u node, then cd /app).
 */

import path from "node:path";
import { openDb } from "@/shared/db/connection";
import { deleteSessionsFor, findAccountByUsername } from "./accounts";
import { grantAdminByUsername, listUsers } from "./admin-store";
import { disableMfa } from "./mfa";

const USAGE = `Usage:
  npm run admin -- grant <username>
  npm run admin -- revoke <username>
  npm run admin -- list
  npm run admin -- mfa-off <username>`;

function main() {
  const [command, username] = process.argv.slice(2);
  const db = openDb();
  if (command === "list") {
    const admins = listUsers(db).filter((u) => u.isOwner);
    console.log(admins.length ? admins.map((u) => `${u.username} <${u.email}>`).join("\n") : "No admins.");
    return;
  }
  if (command === "mfa-off" && username?.trim()) {
    const account = findAccountByUsername(db, username.trim());
    if (!account) {
      console.error(`No account named "${username}".`);
      process.exitCode = 1;
      return;
    }
    disableMfa(db, account.id);
    deleteSessionsFor(db, account.id);
    console.log(`Two-step sign-in is off for ${username}, and every session was signed out.`);
    return;
  }
  if ((command !== "grant" && command !== "revoke") || !username?.trim()) {
    console.error(USAGE);
    process.exitCode = 1;
    return;
  }
  if (!grantAdminByUsername(db, username, command === "grant")) {
    console.error(`No account named "${username}".`);
    process.exitCode = 1;
    return;
  }
  console.log(command === "grant" ? `${username} is now an admin.` : `${username} is no longer an admin.`);
}

if (process.argv[1]?.split(path.sep).join("/").endsWith("src/shared/auth/admin-cli.ts")) main();
