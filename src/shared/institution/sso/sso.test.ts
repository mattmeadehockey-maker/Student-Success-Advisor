import { staffInstitutionFor } from "../staff";
import { beforeEach, describe, expect, it } from "vitest";
import { createSign, generateKeyPairSync, randomBytes } from "node:crypto";
import { eq } from "drizzle-orm";
import { openDb, type Db } from "@/shared/db/connection";
import { createAccount } from "@/shared/auth/accounts";
import { accounts, institutions, students } from "@/shared/db/schema";
import { listAdvisors } from "../advisor";
import { setSeatLimit } from "../capacity";
import { saveInstitutionConnection } from "../connections";
import { createInstitution } from "../institutions";
import { signInWithSso, institutionForEmail } from "./identity";
import { authority, verifyIdToken, type IdClaims } from "./oidc";

const TENANT = "11111111-2222-3333-4444-555555555555";
const CLIENT = "99999999-8888-7777-6666-555555555555";
const GROUP = "aaaaaaaa-bbbb-cccc-dddd-eeeeeeeeeeee";
const NOW = new Date("2026-12-13T12:00:00Z");
const { publicKey, privateKey } = generateKeyPairSync("rsa", { modulusLength: 2048 });
const jwks = { keys: [{ ...publicKey.export({ format: "jwk" }), kid: "k1" }] };

function token(over: Record<string, unknown> = {}, kid = "k1", signer = privateKey) {
  const h = Buffer.from(JSON.stringify({ alg: "RS256", kid })).toString("base64url");
  const b = Buffer.from(
    JSON.stringify({
      iss: authority(TENANT),
      tid: TENANT,
      aud: CLIENT,
      nonce: "n1",
      exp: Math.floor(NOW.getTime() / 1000) + 600,
      oid: "oid-1",
      email: "Ann.Lee@Babson.edu",
      name: "Ann Lee",
      ...over,
    }),
  ).toString("base64url");
  const sig = createSign("RSA-SHA256").update(`${h}.${b}`).sign(signer).toString("base64url");
  return `${h}.${b}.${sig}`;
}
const check = (t: string, nonce = "n1") =>
  verifyIdToken(t, { cfg: { tenantId: TENANT, clientId: CLIENT }, nonce, jwks, now: NOW });

describe("id token checks", () => {
  it("accepts a good token and lowercases the email", () => {
    const r = check(token());
    expect(r).toMatchObject({ ok: true, claims: { subject: "oid-1", email: "ann.lee@babson.edu" } });
  });
  it.each([
    ["wrong nonce", token(), "other"],
    ["other tenant", token({ tid: "x", iss: authority("x") }), "n1"],
    ["other app", token({ aud: "someone-else" }), "n1"],
    ["expired", token({ exp: Math.floor(NOW.getTime() / 1000) - 3600 }), "n1"],
    ["unknown key", token({}, "zzz"), "n1"],
    ["forged signature", token({}, "k1", generateKeyPairSync("rsa", { modulusLength: 2048 }).privateKey), "n1"],
    ["no email", token({ email: undefined, preferred_username: undefined }), "n1"],
  ])("rejects %s", (_n, t, nonce) => {
    expect(check(t as string, nonce as string).ok).toBe(false);
  });
});

let db: Db;
let school: string;
const claims = (over: Partial<IdClaims> = {}): IdClaims => ({
  subject: "oid-1",
  tenantId: TENANT,
  email: "ann.lee@babson.edu",
  name: "Ann Lee",
  groups: [],
  ...over,
});

beforeEach(() => {
  db = openDb(":memory:");
  createAccount(db, { username: "boss", email: "boss@example.com", passwordHash: "x" });
  school = createInstitution(db, "SSO College")!.id;
  db.update(institutions).set({ emailDomains: "babson.edu" }).where(eq(institutions.id, school)).run();
  saveInstitutionConnection(
    db,
    school,
    "sso",
    { config: { tenantId: TENANT, clientId: CLIENT, advisorGroupId: GROUP }, secret: "s3cret" },
    randomBytes(32),
  );
});

describe("school sign-in accounts", () => {
  it("finds the institution by email domain", () => {
    expect(institutionForEmail(db, "x@babson.edu")?.id).toBe(school);
    expect(institutionForEmail(db, "x@gmail.com")).toBeNull();
  });

  it("creates a covered student on first sign-in and the same account after", () => {
    const a = signInWithSso(db, school, claims(), NOW);
    expect(a).toMatchObject({ ok: true, created: true });
    const b = signInWithSso(db, school, claims(), NOW);
    expect(b).toMatchObject({ ok: true, created: false });
    if (a.ok && b.ok) expect(b.accountId).toBe(a.accountId);
    const acc = db.select().from(accounts).where(eq(accounts.email, "ann.lee@babson.edu")).get()!;
    expect(acc.emailVerifiedAt).not.toBeNull();
    expect(db.select().from(students).where(eq(students.id, acc.studentId!)).get()?.institutionId).toBe(school);
  });

  it("refuses another domain, and a full institution", () => {
    expect(signInWithSso(db, school, claims({ email: "ann@gmail.com" }), NOW).ok).toBe(false);
    setSeatLimit(db, school, 1);
    expect(signInWithSso(db, school, claims(), NOW).ok).toBe(true);
    expect(signInWithSso(db, school, claims({ subject: "oid-2", email: "bo@babson.edu" }), NOW).ok).toBe(false);
  });

  it("makes someone in the advisor group an advisor without taking a seat", () => {
    setSeatLimit(db, school, 0);
    const r = signInWithSso(db, school, claims({ groups: [GROUP], email: "adv@babson.edu", subject: "oid-9" }), NOW);
    expect(r).toMatchObject({ ok: true, newAdvisor: true });
    expect(listAdvisors(db, school)).toHaveLength(0); // waiting for an Administrator's approval (D7)
    if (r.ok) expect(staffInstitutionFor(db, r.accountId)?.staff.status).toBe("pending");
  });

  it("links a confirmed password account with the same email but not an unconfirmed one", () => {
    const r = createAccount(
      db,
      { username: "annl", email: "ann.lee@babson.edu", passwordHash: "x" },
      { policy: "open", now: NOW },
    );
    expect(r.ok).toBe(true);
    expect(signInWithSso(db, school, claims(), NOW).ok).toBe(false);
    db.update(accounts).set({ emailVerifiedAt: NOW }).where(eq(accounts.email, "ann.lee@babson.edu")).run();
    const ok = signInWithSso(db, school, claims(), NOW);
    expect(ok).toMatchObject({ ok: true, created: false });
    if (r.ok) expect(db.select().from(students).where(eq(students.id, r.studentId)).get()?.institutionId).toBe(school);
  });

  it("will not sign in a disabled account", () => {
    const a = signInWithSso(db, school, claims(), NOW);
    if (!a.ok) throw new Error("setup");
    db.update(accounts).set({ disabledAt: NOW }).where(eq(accounts.id, a.accountId)).run();
    expect(signInWithSso(db, school, claims(), NOW).ok).toBe(false);
  });
});
