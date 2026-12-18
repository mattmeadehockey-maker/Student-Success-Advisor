/**
 * Two-step sign-in with an authenticator app (RFC 6238 codes: HMAC-SHA1, 30-second steps, 6 digits) and one-time
 * recovery codes. No Next imports and no extra package: Node's own crypto, and the secret is stored with
 * the same AES-256-GCM helper as other saved secrets, so a copy of the database alone can't make codes.
 * The key is passed in, so tests don't touch the key file.
 */

import { createHash, createHmac, randomBytes, timingSafeEqual } from "node:crypto";
import { eq } from "drizzle-orm";
import type { Db } from "@/shared/db/connection";
import { accounts } from "@/shared/db/schema";
import { decryptSecret, encryptSecret } from "@/shared/secrets/crypto";

export const STEP_S = 30;
export const DIGITS = 6;
export const RECOVERY_CODE_COUNT = 8;
/** How long the password step stays good for while the code is typed. */
export const CHALLENGE_MS = 5 * 60_000;

const B32 = "ABCDEFGHIJKLMNOPQRSTUVWXYZ234567";

export function base32(buf: Buffer): string {
  let bits = 0;
  let value = 0;
  let out = "";
  for (const byte of buf) {
    value = (value << 8) | byte;
    bits += 8;
    while (bits >= 5) {
      out += B32[(value >>> (bits - 5)) & 31];
      bits -= 5;
    }
  }
  if (bits > 0) out += B32[(value << (5 - bits)) & 31];
  return out;
}

export function fromBase32(text: string): Buffer {
  let bits = 0;
  let value = 0;
  const bytes: number[] = [];
  for (const ch of text.toUpperCase().replace(/[\s=-]/g, "")) {
    const i = B32.indexOf(ch);
    if (i < 0) throw new Error("Not base32");
    value = (value << 5) | i;
    bits += 5;
    if (bits >= 8) {
      bytes.push((value >>> (bits - 8)) & 255);
      bits -= 8;
    }
  }
  return Buffer.from(bytes);
}

/** The code for one 30-second step. */
export function codeAt(secret: Buffer, step: number): string {
  const counter = Buffer.alloc(8);
  counter.writeBigUInt64BE(BigInt(step));
  const h = createHmac("sha1", secret).update(counter).digest();
  const o = h[h.length - 1] & 15;
  const n = ((h[o] & 127) << 24) | (h[o + 1] << 16) | (h[o + 2] << 8) | h[o + 3];
  return String(n % 10 ** DIGITS).padStart(DIGITS, "0");
}

const stepOf = (now: Date) => Math.floor(now.getTime() / 1000 / STEP_S);

/** The step a code matches within one step either side (clock drift), or null. */
export function matchStep(secret: Buffer, code: string, now: Date): number | null {
  const clean = code.replace(/\s/g, "");
  if (!/^\d{6}$/.test(clean)) return null;
  const mid = stepOf(now);
  for (const step of [mid, mid - 1, mid + 1]) {
    const want = codeAt(secret, step);
    if (timingSafeEqual(Buffer.from(want), Buffer.from(clean))) return step;
  }
  return null;
}

export function newSecretText(): string {
  return base32(randomBytes(20));
}

/** What an authenticator app reads (a link; no QR picture is drawn, the key can be typed). */
export function otpauthUri(secretText: string, account: string, issuer = "Student Success Advisor"): string {
  const label = encodeURIComponent(`${issuer}:${account}`);
  return `otpauth://totp/${label}?secret=${secretText}&issuer=${encodeURIComponent(issuer)}&algorithm=SHA1&digits=${DIGITS}&period=${STEP_S}`;
}

const hashCode = (code: string) => createHash("sha256").update(code.replace(/[\s-]/g, "").toLowerCase()).digest("hex");

function newRecoveryCodes(): string[] {
  return Array.from({ length: RECOVERY_CODE_COUNT }, () => {
    const t = randomBytes(5).toString("hex"); // 10 hex characters
    return `${t.slice(0, 5)}-${t.slice(5)}`;
  });
}

export function mfaOn(db: Db, accountId: string): boolean {
  const a = db.select({ at: accounts.totpEnabledAt }).from(accounts).where(eq(accounts.id, accountId)).get();
  return !!a?.at;
}

/** Starts enrolling: saves a new secret, not yet active, and returns it to show once. */
export function beginEnroll(db: Db, accountId: string, key: Buffer): string {
  const secret = newSecretText();
  db.update(accounts)
    .set({ totpSecret: encryptSecret(secret, key), totpEnabledAt: null, totpLastStep: null, recoveryCodes: null })
    .where(eq(accounts.id, accountId))
    .run();
  return secret;
}

/** The pending secret's text (for showing the setup box again after a wrong code), or null. */
export function pendingSecret(db: Db, accountId: string, key: Buffer): string | null {
  const a = db
    .select({ s: accounts.totpSecret, at: accounts.totpEnabledAt })
    .from(accounts)
    .where(eq(accounts.id, accountId))
    .get();
  if (!a?.s || a.at) return null;
  return decryptSecret(a.s, key);
}

/** Turns two-step sign-in on if the first code is right. Returns the recovery codes (shown once), or null. */
export function confirmEnroll(
  db: Db,
  accountId: string,
  code: string,
  key: Buffer,
  now: Date = new Date(),
): string[] | null {
  const text = pendingSecret(db, accountId, key);
  if (!text) return null;
  const step = matchStep(fromBase32(text), code, now);
  if (step === null) return null;
  const codes = newRecoveryCodes();
  db.update(accounts)
    .set({ totpEnabledAt: now, totpLastStep: step, recoveryCodes: JSON.stringify(codes.map(hashCode)) })
    .where(eq(accounts.id, accountId))
    .run();
  return codes;
}

/**
 * The second step at sign-in: an app code (each step usable once) or an unused recovery code (spent when used).
 * Returns which one was used, or null.
 */
export function checkSecondStep(
  db: Db,
  accountId: string,
  input: string,
  key: Buffer,
  now: Date = new Date(),
): "app" | "recovery" | null {
  const a = db.select().from(accounts).where(eq(accounts.id, accountId)).get();
  if (!a?.totpSecret || !a.totpEnabledAt) return null;
  const secret = decryptSecret(a.totpSecret, key);
  if (secret) {
    const step = matchStep(fromBase32(secret), input, now);
    if (step !== null && step > (a.totpLastStep ?? -1)) {
      db.update(accounts).set({ totpLastStep: step }).where(eq(accounts.id, accountId)).run();
      return "app";
    }
  }
  const list: string[] = a.recoveryCodes ? JSON.parse(a.recoveryCodes) : [];
  const h = hashCode(input);
  if (list.includes(h)) {
    db.update(accounts)
      .set({ recoveryCodes: JSON.stringify(list.filter((x) => x !== h)) })
      .where(eq(accounts.id, accountId))
      .run();
    return "recovery";
  }
  return null;
}

export function recoveryCodesLeft(db: Db, accountId: string): number {
  const a = db.select({ r: accounts.recoveryCodes }).from(accounts).where(eq(accounts.id, accountId)).get();
  return a?.r ? (JSON.parse(a.r) as string[]).length : 0;
}

/** Turns two-step sign-in off (the caller has already checked the password and a code). */
export function disableMfa(db: Db, accountId: string): void {
  db.update(accounts)
    .set({ totpSecret: null, totpEnabledAt: null, totpLastStep: null, recoveryCodes: null })
    .where(eq(accounts.id, accountId))
    .run();
}

/** A signed, short-lived note that the password step passed, kept in a cookie while the code is typed. */
export function signChallenge(accountId: string, key: Buffer, now: Date = new Date()): string {
  const body = `${accountId}.${now.getTime() + CHALLENGE_MS}`;
  const mac = createHmac("sha256", key).update(`mfa:${body}`).digest("base64url");
  return `${body}.${mac}`;
}

export function readChallenge(value: string | undefined, key: Buffer, now: Date = new Date()): string | null {
  if (!value) return null;
  const [accountId, exp, mac] = value.split(".");
  if (!accountId || !exp || !mac) return null;
  const want = createHmac("sha256", key).update(`mfa:${accountId}.${exp}`).digest("base64url");
  if (want.length !== mac.length || !timingSafeEqual(Buffer.from(want), Buffer.from(mac))) return null;
  return Number(exp) > now.getTime() ? accountId : null;
}
