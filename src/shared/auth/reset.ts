/**
 * Admin password reset: gives an account a new random password and marks it "must change". There is no
 * email sending, so this is how a forgotten password is handled: run it on the server and pass the printed
 * password to the person (it is shown once). Every browser signed in as that account is signed out.
 */

import { randomBytes } from "node:crypto";
import type { Db } from "@/shared/db/connection";
import { findAccountByUsername, setPassword } from "./accounts";
import { hashPassword } from "./password";

export async function resetPassword(db: Db, username: string): Promise<{ ok: true; password: string } | { ok: false }> {
  const account = findAccountByUsername(db, username);
  if (!account) return { ok: false };
  const password = randomBytes(12).toString("base64url"); // 16 characters
  setPassword(db, account.id, await hashPassword(password), { mustChange: true });
  return { ok: true, password };
}
