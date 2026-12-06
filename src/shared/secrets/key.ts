import "server-only";
import { createHash, randomBytes } from "node:crypto";
import fs from "node:fs";
import path from "node:path";
import { defaultDbPath } from "@/shared/db/connection";

let cached: Buffer | null = null;

/**
 * The key that encrypts stored secrets. `APP_ENCRYPTION_KEY` in the environment wins (any string of 16 or
 * more characters; it is hashed to 32 bytes). Otherwise a random key is made once and kept in
 * `secret.key` next to the database, readable only by the owner. Losing the key means saved Canvas
 * links and tokens can't be read again and have to be pasted again; nothing else is affected.
 */
export function getSecretKey(): Buffer {
  if (cached) return cached;
  const fromEnv = process.env.APP_ENCRYPTION_KEY?.trim();
  if (fromEnv) {
    if (fromEnv.length < 16) throw new Error("APP_ENCRYPTION_KEY must be at least 16 characters.");
    return (cached = createHash("sha256").update(fromEnv).digest());
  }
  const file = path.join(path.dirname(defaultDbPath()), "secret.key");
  try {
    const hex = fs.readFileSync(file, "utf8").trim();
    if (/^[0-9a-f]{64}$/.test(hex)) return (cached = Buffer.from(hex, "hex"));
  } catch {
    // not there yet: made below
  }
  const key = randomBytes(32);
  fs.mkdirSync(path.dirname(file), { recursive: true });
  try {
    fs.writeFileSync(file, key.toString("hex"), { mode: 0o600, flag: "wx" });
    return (cached = key);
  } catch {
    // another request made it first: use theirs
    return (cached = Buffer.from(fs.readFileSync(file, "utf8").trim(), "hex"));
  }
}
