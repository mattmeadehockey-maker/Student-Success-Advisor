import { beforeEach, describe, expect, it, vi } from "vitest";

vi.mock("server-only", () => ({}));
import { eq } from "drizzle-orm";
import { createAccount } from "@/shared/auth/accounts";
import { openDb, type Db } from "@/shared/db/connection";
import { accounts, emailPreferences, emailSends, sessions } from "@/shared/db/schema";
import { emailConfig } from "@/shared/email/config";
import { ensurePrefs, insertSend } from "./store";
import { attributeReturns, backOffIfIgnored, emailMetrics, recordClick, safeTarget, trackedLink } from "./tracking";

const D = 86_400_000;
const NOW = new Date("2026-12-11T15:00:00Z");
let db: Db;
let sid: string;
let accId: string;

beforeEach(() => {
  db = openDb(":memory:");
  const r = createAccount(db, { username: "ann", email: "ann@example.com", passwordHash: "x" });
  if (!r.ok) throw new Error(r.message);
  sid = r.studentId;
  accId = db.select().from(accounts).where(eq(accounts.studentId, sid)).get()!.id;
});

const send = (key: string, kind: string, daysAgo: number, id?: string) =>
  insertSend(db, {
    id,
    studentId: sid,
    kind,
    dedupeKey: key,
    status: "sent",
    at: new Date(NOW.getTime() - daysAgo * D),
  });
const row = (key: string) => db.select().from(emailSends).where(eq(emailSends.dedupeKey, key)).get()!;

describe("links", () => {
  const cfg = emailConfig({ APP_URL: "https://example.test" });
  it("goes through the click recorder and keeps the path and query", () => {
    const id = "11111111-1111-4111-8111-111111111111";
    const u = new URL(trackedLink(cfg, id, "/courses/abc", { tab: "x" }));
    expect(u.pathname).toBe(`/e/${id}`);
    expect(u.searchParams.get("to")).toBe("/courses/abc?tab=x");
  });
  it("only follows paths on this site", () => {
    expect(safeTarget("/gradebook?tab=gpa")).toBe("/gradebook?tab=gpa");
    for (const bad of ["//evil.com", "https://evil.com", "/\\evil.com", "javascript:1", "", null, "/a\nb"])
      expect(safeTarget(bad)).toBe("/");
  });
});

describe("clicks and returns", () => {
  it("records the first click only, and rejects an unknown id", () => {
    send("a", "weekly_recap", 1, "22222222-2222-4222-8222-222222222222");
    expect(recordClick(db, "22222222-2222-4222-8222-222222222222", NOW)).toBe(true);
    expect(recordClick(db, "22222222-2222-4222-8222-222222222222", new Date(NOW.getTime() + D))).toBe(true);
    expect(row("a").clickedAt?.getTime()).toBe(NOW.getTime());
    expect(recordClick(db, "33333333-3333-4333-8333-333333333333", NOW)).toBe(false);
  });

  it("stamps a return when the student used the site within three days after the send", () => {
    send("a", "weekly_recap", 2);
    send("b", "weekly_recap", 9);
    db.insert(sessions)
      .values({ id: "s", accountId: accId, lastUsedAt: new Date(NOW.getTime() - 1 * D) })
      .run();
    attributeReturns(db, NOW);
    expect(row("a").returnedAt).not.toBeNull();
    expect(row("b").returnedAt).toBeNull(); // too old to look at
  });

  it("no return when they were last here before the send", () => {
    send("a", "weekly_recap", 1);
    db.insert(sessions)
      .values({ id: "s", accountId: accId, lastUsedAt: new Date(NOW.getTime() - 5 * D) })
      .run();
    attributeReturns(db, NOW);
    expect(row("a").returnedAt).toBeNull();
  });
});

describe("metrics", () => {
  it("counts sent, clicked and returned per kind, real sends only", () => {
    send("a", "weekly_recap", 1);
    send("b", "weekly_recap", 2);
    send("c", "winback", 2);
    insertSend(db, { studentId: sid, kind: "winback", dedupeKey: "d", status: "dry_run", at: NOW });
    db.update(emailSends).set({ clickedAt: NOW }).where(eq(emailSends.dedupeKey, "a")).run();
    db.update(emailSends).set({ returnedAt: NOW }).where(eq(emailSends.dedupeKey, "a")).run();
    const m = emailMetrics(db, 30, NOW);
    expect(m.find((x) => x.kind === "weekly_recap")).toMatchObject({
      sent: 2,
      clicked: 1,
      returned: 1,
      clickRate: 0.5,
    });
    expect(m.find((x) => x.kind === "winback")).toMatchObject({ sent: 1, clicked: 0 });
  });
});

describe("backing off when ignored", () => {
  const setup = (source: "default" | "auto" | "user" | "admin", cadence: "normal" | "light" | "minimal" = "normal") => {
    ensurePrefs(db, sid);
    db.update(emailPreferences)
      .set({ cadenceSource: source, cadence, updatedAt: new Date(NOW.getTime() - 30 * D) })
      .where(eq(emailPreferences.studentId, sid))
      .run();
  };
  const three = () => ["a", "b", "c"].forEach((k, i) => send(k, "weekly_recap", 4 + i));

  it("drops one level after three ignored emails, marked automatic", () => {
    setup("default");
    three();
    expect(backOffIfIgnored(db, sid, NOW)).toBe(true);
    const p = ensurePrefs(db, sid);
    expect([p.cadence, p.cadenceSource]).toEqual(["light", "auto"]);
    expect(backOffIfIgnored(db, sid, NOW)).toBe(false); // those three are now before the change
  });

  it("not when one was clicked or returned, or there are fewer than three, or one is under three days old", () => {
    setup("auto");
    three();
    db.update(emailSends).set({ clickedAt: NOW }).where(eq(emailSends.dedupeKey, "b")).run();
    expect(backOffIfIgnored(db, sid, NOW)).toBe(false);
    db.update(emailSends).set({ clickedAt: null }).run();
    db.delete(emailSends).where(eq(emailSends.dedupeKey, "c")).run();
    expect(backOffIfIgnored(db, sid, NOW)).toBe(false);
    send("c", "weekly_recap", 1);
    expect(backOffIfIgnored(db, sid, NOW)).toBe(false);
  });

  it("leaves a cadence the student or an admin chose, and never goes below minimal", () => {
    setup("user");
    three();
    expect(backOffIfIgnored(db, sid, NOW)).toBe(false);
    setup("admin");
    expect(backOffIfIgnored(db, sid, NOW)).toBe(false);
    setup("auto", "minimal");
    expect(backOffIfIgnored(db, sid, NOW)).toBe(false);
  });

  it("service emails do not count as ignored", () => {
    setup("auto");
    send("a", "canvas_broken", 4);
    send("b", "canvas_broken", 5);
    send("c", "canvas_broken", 6);
    expect(backOffIfIgnored(db, sid, NOW)).toBe(false);
  });
});
