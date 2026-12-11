import { createHmac } from "node:crypto";
import { beforeEach, describe, expect, it, vi } from "vitest";

vi.mock("server-only", () => ({}));
import { createAccount } from "@/shared/auth/accounts";
import { openDb, type Db } from "@/shared/db/connection";
import { emailSends } from "@/shared/db/schema";
import { getEmailView } from "./preferences";
import { insertSend, isSuppressed } from "./store";
import { handleResendEvent, verifySvix } from "./webhook";

const SECRET = "whsec_" + Buffer.from("super-secret-key-bytes").toString("base64");
const NOW = new Date("2026-12-09T20:00:00Z");
const ts = String(Math.floor(NOW.getTime() / 1000));
const sign = (id: string, t: string, body: string) =>
  "v1," +
  createHmac("sha256", Buffer.from(SECRET.slice(6), "base64"))
    .update(`${id}.${t}.${body}`)
    .digest("base64");

describe("verifySvix", () => {
  const body = '{"type":"email.bounced"}';
  it("accepts a good signature", () => {
    expect(verifySvix(SECRET, { id: "msg_1", timestamp: ts, signature: sign("msg_1", ts, body) }, body, NOW)).toBe(
      true,
    );
  });
  it("accepts one good signature among several", () => {
    const sig = `v1,AAAA ${sign("msg_1", ts, body)}`;
    expect(verifySvix(SECRET, { id: "msg_1", timestamp: ts, signature: sig }, body, NOW)).toBe(true);
  });
  it("rejects a changed body, id, secret, or missing headers", () => {
    const good = sign("msg_1", ts, body);
    expect(verifySvix(SECRET, { id: "msg_1", timestamp: ts, signature: good }, body + " ", NOW)).toBe(false);
    expect(verifySvix(SECRET, { id: "msg_2", timestamp: ts, signature: good }, body, NOW)).toBe(false);
    expect(
      verifySvix(
        "whsec_" + Buffer.from("other").toString("base64"),
        { id: "msg_1", timestamp: ts, signature: good },
        body,
        NOW,
      ),
    ).toBe(false);
    expect(verifySvix(SECRET, { id: null, timestamp: ts, signature: good }, body, NOW)).toBe(false);
    expect(verifySvix(SECRET, { id: "msg_1", timestamp: ts, signature: null }, body, NOW)).toBe(false);
    expect(verifySvix(SECRET, { id: "msg_1", timestamp: ts, signature: "v2," + good.slice(3) }, body, NOW)).toBe(false);
  });
  it("rejects an old or future timestamp (replay)", () => {
    const old = String(Math.floor(NOW.getTime() / 1000) - 3600);
    expect(verifySvix(SECRET, { id: "m", timestamp: old, signature: sign("m", old, body) }, body, NOW)).toBe(false);
    const future = String(Math.floor(NOW.getTime() / 1000) + 3600);
    expect(verifySvix(SECRET, { id: "m", timestamp: future, signature: sign("m", future, body) }, body, NOW)).toBe(
      false,
    );
    expect(verifySvix(SECRET, { id: "m", timestamp: "abc", signature: "v1,x" }, body, NOW)).toBe(false);
  });
});

describe("handleResendEvent", () => {
  let db: Db;
  let sid: string;
  beforeEach(() => {
    db = openDb(":memory:");
    const r = createAccount(db, { username: "ann", email: "Ann@Example.com", passwordHash: "x" });
    if (!r.ok) throw new Error(r.message);
    sid = r.studentId;
    insertSend(db, { studentId: sid, kind: "winback", dedupeKey: "k1", status: "sent", at: NOW });
    db.update(emailSends).set({ resendId: "re_1" }).run();
  });

  it("a spam complaint suppresses the address, unsubscribes the student and marks the send", () => {
    const r = handleResendEvent(
      db,
      { type: "email.complained", data: { email_id: "re_1", to: ["ann@example.com"] } },
      NOW,
    );
    expect(r).toBe("complained");
    expect(isSuppressed(db, "ann@example.com")).toBe(true);
    expect(getEmailView(db, sid).unsubscribedAt).not.toBeNull();
    expect(db.select().from(emailSends).get()!.status).toBe("complained");
  });

  it("a hard bounce suppresses but does not unsubscribe", () => {
    const r = handleResendEvent(
      db,
      { type: "email.bounced", data: { email_id: "re_1", to: ["ann@example.com"], bounce: { type: "Permanent" } } },
      NOW,
    );
    expect(r).toBe("bounced");
    expect(isSuppressed(db, "ann@example.com")).toBe(true);
    expect(getEmailView(db, sid).unsubscribedAt).toBeNull();
    expect(db.select().from(emailSends).get()!.status).toBe("bounced");
  });

  it("ignores a soft bounce and other events", () => {
    expect(
      handleResendEvent(
        db,
        { type: "email.bounced", data: { to: ["ann@example.com"], bounce: { type: "Transient" } } },
        NOW,
      ),
    ).toBe("ignored");
    expect(handleResendEvent(db, { type: "email.delivered", data: { to: ["ann@example.com"] } }, NOW)).toBe("ignored");
    expect(handleResendEvent(db, {}, NOW)).toBe("ignored");
    expect(isSuppressed(db, "ann@example.com")).toBe(false);
  });

  it("handles an address that belongs to no student", () => {
    expect(handleResendEvent(db, { type: "email.complained", data: { to: "nobody@example.com" } }, NOW)).toBe(
      "complained",
    );
    expect(isSuppressed(db, "nobody@example.com")).toBe(true);
    expect(getEmailView(db, sid).unsubscribedAt).toBeNull();
  });
});
