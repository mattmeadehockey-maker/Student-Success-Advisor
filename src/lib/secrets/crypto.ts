/**
 * Encrypting secrets that live in the database (Canvas tokens and feed links): AES-256-GCM with a key
 * kept outside the database, so a copy of `app.db` alone doesn't reveal them. Pure functions over a key,
 * so they're tested apart from where the key comes from (see ./key.ts).
 */

import { createCipheriv, createDecipheriv, randomBytes } from "node:crypto";

const VERSION = "v1";

export function encryptSecret(plain: string, key: Buffer): string {
  const iv = randomBytes(12);
  const cipher = createCipheriv("aes-256-gcm", key, iv);
  const body = Buffer.concat([cipher.update(plain, "utf8"), cipher.final()]);
  return [VERSION, iv.toString("base64"), cipher.getAuthTag().toString("base64"), body.toString("base64")].join(":");
}

/** The original text, or null if the value is malformed, was encrypted with another key, or was altered. */
export function decryptSecret(blob: string, key: Buffer): string | null {
  const [version, iv, tag, body] = blob.split(":");
  if (version !== VERSION || !iv || !tag || body === undefined) return null;
  try {
    const decipher = createDecipheriv("aes-256-gcm", key, Buffer.from(iv, "base64"));
    decipher.setAuthTag(Buffer.from(tag, "base64"));
    return Buffer.concat([decipher.update(Buffer.from(body, "base64")), decipher.final()]).toString("utf8");
  } catch {
    return null;
  }
}
