import { beforeEach, describe, expect, it, vi } from "vitest";

vi.mock("server-only", () => ({}));
import { eq } from "drizzle-orm";
import { createAccount } from "@/shared/auth/accounts";
import { openDb, type Db } from "@/shared/db/connection";
import { digestSettings, emailPreferences } from "@/shared/db/schema";
import { isDigestOn } from "@/shared/digest/store";
import {
  applyTokenChoice,
  getEmailView,
  pauseFor,
  resubscribe,
  resume,
  setCadence,
  setGroups,
  setRecapTime,
  studentForToken,
  unsubscribeAll,
} from "./preferences";
import { toPolicyPrefs, ensurePrefs } from "./store";
import { decide } from "./policy";
import { listUnsubscribeHeaders } from "./unsubscribe-headers";
import { emailConfig } from "@/shared/email/config";

let db: Db;
let sid: string;
const NOW = new Date("2026-12-09T20:00:00Z");

beforeEach(() => {
  db = openDb(":memory:");
  const r = createAccount(db, { username: "ann", email: "ann@example.com", passwordHash: "x" });
  if (!r.ok) throw new Error(r.message);
  sid = r.studentId;
});

describe("email preferences", () => {
  it("starts with the defaults and a token", () => {
    const v = getEmailView(db, sid);
    expect(v.cadence).toBe("normal");
    expect(v.cadenceSource).toBe("default");
    expect(v.groups.every((g) => g.on)).toBe(true);
    expect(v.token).toMatch(/^[0-9a-f]{48}$/);
    expect(v.recapDay).toBe(0);
    expect(v.recapHour).toBe(18);
  });

  it("records who chose the cadence", () => {
    setCadence(db, sid, "light", "user");
    expect(getEmailView(db, sid)).toMatchObject({ cadence: "light", cadenceSource: "user" });
    setCadence(db, sid, "minimal", "admin");
    expect(getEmailView(db, sid).cadenceSource).toBe("admin");
  });

  it("turns whole groups off and on, and keeps the old digest switch in step", () => {
    setGroups(db, sid, ["recap", "grades"]);
    let v = getEmailView(db, sid);
    expect(v.groups.filter((g) => g.on).map((g) => g.group)).toEqual(["recap", "grades"]);
    expect(ensurePrefs(db, sid).kindsOff).toContain("deadline_heads_up");
    expect(ensurePrefs(db, sid).kindsOff).toContain("winback");
    expect(ensurePrefs(db, sid).kindsOff).not.toContain("weekly_recap");
    expect(isDigestOn(db, sid)).toBe(true);
    setGroups(db, sid, ["grades"]);
    v = getEmailView(db, sid);
    expect(ensurePrefs(db, sid).kindsOff).toContain("weekly_recap");
    expect(isDigestOn(db, sid)).toBe(false);
  });

  it("does not make a digest row just to turn the recap off", () => {
    setGroups(db, sid, ["grades"]);
    expect(db.select().from(digestSettings).where(eq(digestSettings.studentId, sid)).all()).toHaveLength(0);
  });

  it("checks the recap day and hour", () => {
    expect(setRecapTime(db, sid, 3, 9)).toBe(true);
    expect(getEmailView(db, sid)).toMatchObject({ recapDay: 3, recapHour: 9 });
    expect(setRecapTime(db, sid, 7, 9)).toBe(false);
    expect(setRecapTime(db, sid, 3, 4)).toBe(false);
    expect(setRecapTime(db, sid, 3, 22)).toBe(false);
    expect(getEmailView(db, sid)).toMatchObject({ recapDay: 3, recapHour: 9 });
  });

  it("pauses and resumes", () => {
    pauseFor(db, sid, 7, new Date());
    expect(getEmailView(db, sid).pausedUntil).not.toBeNull();
    resume(db, sid);
    expect(getEmailView(db, sid).pausedUntil).toBeNull();
    pauseFor(db, sid, 7, new Date(Date.now() - 30 * 86_400_000));
    expect(getEmailView(db, sid).pausedUntil).toBeNull(); // already over
  });

  it("unsubscribe-all blocks the engine, and resubscribe brings the recap back only if it was on", () => {
    setGroups(db, sid, ["recap", "grades"]);
    unsubscribeAll(db, sid, NOW);
    expect(isDigestOn(db, sid)).toBe(false);
    const r = decide({
      now: NOW,
      timeZone: "America/New_York",
      prefs: toPolicyPrefs(ensurePrefs(db, sid)),
      suppressed: false,
      tags: [],
      lastActiveAt: null,
      betweenTerms: false,
      history: [],
      kindOverrides: {},
      candidates: [{ kind: "canvas_broken", dedupeKey: "k", facts: ["x"], build: () => null }],
    });
    expect(r.decisions[0].reason).toBe("unsubscribed");
    resubscribe(db, sid);
    expect(getEmailView(db, sid).unsubscribedAt).toBeNull();
    expect(isDigestOn(db, sid)).toBe(true);
  });
});

describe("tokens", () => {
  it("finds the student by an email token or the older digest token, and nothing for junk", () => {
    const t = getEmailView(db, sid).token;
    expect(studentForToken(db, t)).toBe(sid);
    db.insert(digestSettings)
      .values({ studentId: sid, enabled: true, token: "ab".repeat(24) })
      .run();
    expect(studentForToken(db, "ab".repeat(24))).toBe(sid);
    expect(studentForToken(db, "zz")).toBeNull();
    expect(studentForToken(db, "cd".repeat(24))).toBeNull();
    expect(studentForToken(db, "' or 1=1 --")).toBeNull();
  });

  it("applies each choice from the no-sign-in page", () => {
    const t = getEmailView(db, sid).token;
    expect(applyTokenChoice(db, t, "recap_only", NOW)).toBe(true);
    let v = getEmailView(db, sid);
    expect(v.groups.filter((g) => g.on).map((g) => g.group)).toEqual(["recap"]);
    expect(v.cadence).toBe("light");
    expect(applyTokenChoice(db, t, "pause_month", NOW)).toBe(true);
    expect(db.select().from(emailPreferences).get()!.pausedUntil!.getTime()).toBe(NOW.getTime() + 30 * 86_400_000);
    setGroups(db, sid, ["recap", "news", "grades"]);
    expect(applyTokenChoice(db, t, "turn_off_news")).toBe(true);
    v = getEmailView(db, sid);
    expect(v.groups.find((g) => g.group === "news")!.on).toBe(false);
    expect(v.groups.find((g) => g.group === "grades")!.on).toBe(true);
    expect(applyTokenChoice(db, t, "unsubscribe_all", NOW)).toBe(true);
    expect(getEmailView(db, sid).unsubscribedAt).not.toBeNull();
    expect(applyTokenChoice(db, t, "resubscribe")).toBe(true);
    expect(getEmailView(db, sid).unsubscribedAt).toBeNull();
  });

  it("rejects an unknown token or choice without changing anything", () => {
    const t = getEmailView(db, sid).token;
    expect(applyTokenChoice(db, "0".repeat(48), "unsubscribe_all")).toBe(false);
    expect(applyTokenChoice(db, t, "delete_everything")).toBe(false);
    expect(getEmailView(db, sid).unsubscribedAt).toBeNull();
  });

  it("builds the one-click headers Gmail and Yahoo require", () => {
    const h = listUnsubscribeHeaders(emailConfig({ APP_URL: "https://example.test" }), "abc");
    expect(h["List-Unsubscribe"]).toBe("<https://example.test/unsubscribe/one-click?t=abc>");
    expect(h["List-Unsubscribe-Post"]).toBe("List-Unsubscribe=One-Click");
  });
});
