/**
 *   npm run account:reset -- <username>
 * Prints a one-time password for the account. The person signs in with it and is sent to change it.
 */

import path from "node:path";
import { openDb } from "@/shared/db/connection";
import { resetPassword } from "./reset";

async function main() {
  const username = process.argv[2]?.trim();
  if (!username) {
    console.error("Usage: npm run account:reset -- <username>");
    process.exitCode = 1;
    return;
  }
  const result = await resetPassword(openDb(), username);
  if (!result.ok) {
    console.error(`No account named "${username}".`);
    process.exitCode = 1;
    return;
  }
  console.log(`New password for ${username}: ${result.password}`);
  console.log(
    "Give it to them privately. They are signed out everywhere and asked to change it at their next sign-in.",
  );
}

if (process.argv[1]?.split(path.sep).join("/").endsWith("src/shared/auth/reset-cli.ts")) void main();
