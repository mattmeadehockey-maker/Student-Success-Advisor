/**
 *   npm run invite -- create "Sam" [--days 7]   makes a one-time sign-up code (shown once)
 *   npm run invite -- list                      who has been invited and what became of it
 *   npm run invite -- revoke <id>               deletes an unused invite (id or its first characters, from `list`)
 */

import path from "node:path";
import { openDb } from "@/shared/db/connection";
import { createInvite, DEFAULT_INVITE_DAYS, listInvites, MAX_INVITE_DAYS, revokeInvite } from "./invites";

const USAGE = `Usage:
  npm run invite -- create "<who it's for>" [--days ${DEFAULT_INVITE_DAYS}]
  npm run invite -- list
  npm run invite -- revoke <id>`;

function main() {
  const [command, ...rest] = process.argv.slice(2);
  const db = openDb();

  if (command === "create") {
    const daysAt = rest.indexOf("--days");
    const days = daysAt >= 0 ? Number(rest[daysAt + 1]) : DEFAULT_INVITE_DAYS;
    const labelWords = daysAt >= 0 ? rest.filter((_, i) => i !== daysAt && i !== daysAt + 1) : rest;
    const label = labelWords.join(" ");
    if (!label.trim() || !Number.isInteger(days) || days < 1 || days > MAX_INVITE_DAYS) {
      console.error(`${USAGE}\n(--days is a whole number from 1 to ${MAX_INVITE_DAYS})`);
      process.exitCode = 1;
      return;
    }
    const { code, expiresAt } = createInvite(db, { label, days });
    console.log(`Invite for ${label.trim()}: ${code}`);
    console.log(`Works once, until ${expiresAt.toLocaleString()}. This is the only time the code is shown.`);
    console.log("They enter it on the Create account page.");
    return;
  }

  if (command === "list") {
    const rows = listInvites(db);
    if (rows.length === 0) console.log("No invites yet.");
    for (const r of rows)
      console.log(
        `${r.id.slice(0, 8)}  ${r.status.padEnd(7)}  ${r.label}` +
          (r.status === "used"
            ? `  → ${r.usedBy ?? "(account deleted)"}`
            : `  until ${r.expiresAt.toLocaleDateString()}`),
      );
    return;
  }

  if (command === "revoke" && rest[0]) {
    if (revokeInvite(db, rest[0]) === 1) console.log("Deleted.");
    else {
      console.error("No single unused invite starts with that. Run `npm run invite -- list` for the ids.");
      process.exitCode = 1;
    }
    return;
  }

  console.error(USAGE);
  process.exitCode = 1;
}

if (process.argv[1]?.split(path.sep).join("/").endsWith("src/shared/auth/invites-cli.ts")) main();
