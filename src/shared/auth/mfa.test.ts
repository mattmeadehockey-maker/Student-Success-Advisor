import { beforeEach, describe, expect, it } from "vitest";
import { randomBytes } from "node:crypto";
import { openDb, type Db } from "@/shared/db/connection";
import { createAccount, findAccountById } from "./accounts";
import {
  base32,
  beginEnroll,
  checkSecondStep,
  codeAt,
  confirmEnroll,
  disableMfa,
  fromBase32,
  matchStep,
  mfaOn,
  readChallenge,
  recoveryCodesLeft,
  signChallenge,
} from "./mfa";

const KEY = randomBytes(32);
const NOW = new Date("2026-12-18T12:00:00Z");
let db: Db;
let id: string;

beforeEach(() => {
  db = openDb(":memory:");
  const r = createAccount(db, { username: "oscar", email: "oscar@example.com", passwordHash: "x" });
  if (!r.ok) throw new Error("setup: " + JSON.stringify(r));
  id = r.accountId;
});

const live = (secretText: string, at: Date) => codeAt(fromBase32(secretText), Math.floor(at.getTime() / 30_000));

describe("codes", () => {
  it("matches the RFC 6238 test vector", () => {
    const secret = Buffer.from("12345678901234567890");
    // RFC 6238 appendix B, SHA-1, time 59 s: 94287082, whose last six digits are 287082.
    expect(codeAt(secret, 1)).toBe("287082");
    expect(codeAt(secret, 37037036)).toBe("081804");
  });
  it("round-trips base32", () => {
    const b = randomBytes(20);
    expect(fromBase32(base32(b))).toEqual(b);
  });
  it("accepts one step of drift and no more", () => {
    const s = Buffer.from("12345678901234567890");
    const step = Math.floor(NOW.getTime() / 30_000);
    expect(matchStep(s, codeAt(s, step - 1), NOW)).toBe(step - 1);
    expect(matchStep(s, codeAt(s, step + 1), NOW)).toBe(step + 1);
    expect(matchStep(s, codeAt(s, step - 2), NOW)).toBeNull();
    expect(matchStep(s, "12345", NOW)).toBeNull();
    expect(matchStep(s, "abcdef", NOW)).toBeNull();
  });
});

describe("enrolling and signing in", () => {
  it("is off until the first code is confirmed, and the stored secret is not plain text", () => {
    const secret = beginEnroll(db, id, KEY);
    expect(mfaOn(db, id)).toBe(false);
    expect(findAccountById(db, id)?.totpSecret).not.toContain(secret);
    expect(confirmEnroll(db, id, "000000", KEY, NOW)).toBeNull();
    expect(mfaOn(db, id)).toBe(false);
    const codes = confirmEnroll(db, id, live(secret, NOW), KEY, NOW);
    expect(codes).toHaveLength(8);
    expect(mfaOn(db, id)).toBe(true);
    expect(recoveryCodesLeft(db, id)).toBe(8);
  });

  it("takes each app code once and refuses older ones", () => {
    const secret = beginEnroll(db, id, KEY);
    confirmEnroll(db, id, live(secret, NOW), KEY, NOW);
    const later = new Date(NOW.getTime() + 60_000);
    const code = live(secret, later);
    expect(checkSecondStep(db, id, code, KEY, later)).toBe("app");
    expect(checkSecondStep(db, id, code, KEY, later)).toBeNull(); // replay
    expect(checkSecondStep(db, id, live(secret, NOW), KEY, later)).toBeNull(); // older step
    expect(checkSecondStep(db, id, "123456", KEY, later)).toBeNull();
  });

  it("spends a recovery code once, in any case or spacing", () => {
    const secret = beginEnroll(db, id, KEY);
    const codes = confirmEnroll(db, id, live(secret, NOW), KEY, NOW)!;
    expect(checkSecondStep(db, id, codes[0].toUpperCase(), KEY, NOW)).toBe("recovery");
    expect(checkSecondStep(db, id, codes[0], KEY, NOW)).toBeNull();
    expect(recoveryCodesLeft(db, id)).toBe(7);
  });

  it("does nothing for an account without two-step, and turns off cleanly", () => {
    expect(checkSecondStep(db, id, "123456", KEY, NOW)).toBeNull();
    const secret = beginEnroll(db, id, KEY);
    confirmEnroll(db, id, live(secret, NOW), KEY, NOW);
    disableMfa(db, id);
    expect(mfaOn(db, id)).toBe(false);
    expect(findAccountById(db, id)?.totpSecret).toBeNull();
    expect(recoveryCodesLeft(db, id)).toBe(0);
  });

  it("a different key can't use the secret", () => {
    const secret = beginEnroll(db, id, KEY);
    confirmEnroll(db, id, live(secret, NOW), KEY, NOW);
    const later = new Date(NOW.getTime() + 60_000);
    expect(checkSecondStep(db, id, live(secret, later), randomBytes(32), later)).toBeNull();
  });
});

describe("the password-step note", () => {
  it("is good for five minutes, for that account only, and can't be altered", () => {
    const c = signChallenge(id, KEY, NOW);
    expect(readChallenge(c, KEY, NOW)).toBe(id);
    expect(readChallenge(c, KEY, new Date(NOW.getTime() + 6 * 60_000))).toBeNull();
    expect(readChallenge(c.replace(id, "other"), KEY, NOW)).toBeNull();
    expect(readChallenge(c, randomBytes(32), NOW)).toBeNull();
    expect(readChallenge(undefined, KEY, NOW)).toBeNull();
    expect(readChallenge("junk", KEY, NOW)).toBeNull();
  });
});
