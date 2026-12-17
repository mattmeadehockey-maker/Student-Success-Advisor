import { beforeEach, describe, expect, it, vi } from "vitest";

vi.mock("server-only", () => ({}));
import { eq } from "drizzle-orm";
import { createAccount } from "@/shared/auth/accounts";
import { openDb, type Db } from "@/shared/db/connection";
import { accounts, emailPreferences, emailSends } from "@/shared/db/schema";
import { emailConfig } from "@/shared/email/config";
import type { EmailMessage, SendResult } from "@/shared/email/send";
import { runEmailEngine } from "./run";
import { setEngineMode } from "./settings";
import { suppress } from "./store";
import type { Candidate, Detector } from "./types";

const NOW = new Date("2026-12-09T20:00:00Z"); // Wednesday 3 pm in New York
const cfg = emailConfig({ APP_URL: "https://example.test" });

let db: Db;
let sent: EmailMessage[];
let result: SendResult;
const send = async (m: EmailMessage) => {
  sent.push(m);
  return result;
};

function person(name: string, o: { confirmed?: boolean; admin?: boolean } = {}) {
  const r = createAccount(db, { username: name, email: `${name}@example.com`, passwordHash: "x" });
  if (!r.ok) throw new Error(r.message);
  db.update(accounts)
    .set({ emailVerifiedAt: o.confirmed === false ? null : NOW, isOwner: o.admin ?? false })
    .where(eq(accounts.studentId, r.studentId))
    .run();
  return r.studentId;
}

const gradeDetector =
  (
    build: Candidate["build"] = (c) => ({
      subject: `Hi ${c.firstName}`,
      html: "<p>hi</p>",
      text: "hi",
    }),
  ): Detector =>
  (ctx) => [{ kind: "grade_moved", dedupeKey: `grade_moved:${ctx.studentId}:a`, facts: ["FIN 310 B to B+"], build }];

const rows = () => db.select().from(emailSends).all();

beforeEach(() => {
  db = openDb(":memory:");
  sent = [];
  result = { ok: true };
});

describe("runEmailEngine", () => {
  it("does nothing while the engine is off (the default)", async () => {
    person("ann");
    const run = await runEmailEngine({ db, send, cfg, now: NOW, detectors: [gradeDetector()] });
    expect(run.mode).toBe("off");
    expect(sent).toHaveLength(0);
    expect(rows()).toHaveLength(0);
  });

  it("dry run decides and logs but sends nothing", async () => {
    person("ann");
    setEngineMode(db, "dry_run");
    const run = await runEmailEngine({ db, send, cfg, now: NOW, detectors: [gradeDetector()] });
    expect(run.dryRun).toBe(1);
    expect(sent).toHaveLength(0);
    expect(rows().map((r) => r.status)).toEqual(["dry_run"]);
    expect(rows()[0].facts).toEqual(["FIN 310 B to B+"]);
  });

  it("live sends once and never repeats the same fact", async () => {
    person("ann");
    setEngineMode(db, "live");
    await runEmailEngine({ db, send, cfg, now: NOW, detectors: [gradeDetector()] });
    await runEmailEngine({ db, send, cfg, now: new Date(NOW.getTime() + 15 * 60_000), detectors: [gradeDetector()] });
    expect(sent).toHaveLength(1);
    expect(sent[0].to).toBe("ann@example.com");
    expect(rows().filter((r) => r.status === "sent")).toHaveLength(1);
  });

  it("adds one-click unsubscribe headers and a reply-to to non-account email, not to service email", async () => {
    person("ann");
    setEngineMode(db, "live");
    const withReply = emailConfig({ APP_URL: "https://example.test", EMAIL_REPLY_TO: "help@example.test" });
    await runEmailEngine({ db, send, cfg: withReply, now: NOW, detectors: [gradeDetector()] });
    expect(sent[0].headers?.["List-Unsubscribe"]).toMatch(
      /^<https:\/\/example\.test\/unsubscribe\/one-click\?t=[0-9a-f]{48}>$/,
    );
    expect(sent[0].headers?.["List-Unsubscribe-Post"]).toBe("List-Unsubscribe=One-Click");
    expect(sent[0].replyTo).toBe("help@example.test");
    const service: Detector = (ctx) => [
      {
        kind: "canvas_broken",
        dedupeKey: `cb:${ctx.studentId}`,
        facts: ["x"],
        build: () => ({ subject: "s", html: "h", text: "t" }),
      },
    ];
    await runEmailEngine({ db, send, cfg: withReply, now: new Date(NOW.getTime() + 60_000), detectors: [service] });
    expect(sent[1].headers).toBeUndefined();
    expect(sent[1].replyTo).toBeUndefined();
  });

  it("remembers the provider's message id so the webhook can find the row", async () => {
    person("ann");
    setEngineMode(db, "live");
    result = { ok: true, id: "re_abc" };
    await runEmailEngine({ db, send, cfg, now: NOW, detectors: [gradeDetector()] });
    expect(rows()[0].resendId).toBe("re_abc");
  });

  it("admins_only skips everyone else", async () => {
    person("ann");
    person("boss", { admin: true });
    setEngineMode(db, "admins_only");
    await runEmailEngine({ db, send, cfg, now: NOW, detectors: [gradeDetector()] });
    expect(sent.map((m) => m.to)).toEqual(["boss@example.com"]);
  });

  it("ignores unconfirmed and disabled accounts", async () => {
    person("new", { confirmed: false });
    const off = person("off");
    db.update(accounts).set({ disabledAt: NOW }).where(eq(accounts.studentId, off)).run();
    setEngineMode(db, "live");
    const run = await runEmailEngine({ db, send, cfg, now: NOW, detectors: [gradeDetector()] });
    expect(run.considered).toBe(0);
    expect(sent).toHaveLength(0);
  });

  it("logs why it held an email back, once a day", async () => {
    const id = person("ann");
    setEngineMode(db, "live");
    await runEmailEngine({ db, send, cfg, now: NOW, detectors: [gradeDetector()] });
    db.update(emailPreferences).set({ unsubscribedAt: NOW }).where(eq(emailPreferences.studentId, id)).run();
    const d2 = (): Detector => (ctx) => [
      { kind: "winback", dedupeKey: `winback:${ctx.studentId}`, facts: ["2 new scores"], build: () => null },
    ];
    await runEmailEngine({ db, send, cfg, now: new Date(NOW.getTime() + 3_600_000), detectors: [d2()] });
    await runEmailEngine({ db, send, cfg, now: new Date(NOW.getTime() + 2 * 3_600_000), detectors: [d2()] });
    const skipped = rows().filter((r) => r.status === "skipped");
    expect(skipped).toHaveLength(1);
    expect(skipped[0].skipReason).toBe("unsubscribed");
    expect(sent).toHaveLength(1);
  });

  it("does not email a suppressed address", async () => {
    person("ann");
    suppress(db, "ann@example.com", "bounce");
    setEngineMode(db, "live");
    await runEmailEngine({ db, send, cfg, now: NOW, detectors: [gradeDetector()] });
    expect(sent).toHaveLength(0);
    expect(rows()[0].skipReason).toBe("suppressed");
  });

  it("sends nothing and records 'empty' when the template has nothing to say", async () => {
    person("ann");
    setEngineMode(db, "live");
    await runEmailEngine({ db, send, cfg, now: NOW, detectors: [gradeDetector(() => null)] });
    expect(sent).toHaveLength(0);
    expect(rows().map((r) => r.skipReason)).toEqual(["empty"]);
  });

  it("a failed send is recorded, retried later, and gives up after three failures", async () => {
    person("ann");
    setEngineMode(db, "live");
    result = { ok: false, message: "down" };
    for (let i = 0; i < 5; i++)
      await runEmailEngine({
        db,
        send,
        cfg,
        now: new Date(NOW.getTime() + i * 15 * 60_000),
        detectors: [gradeDetector()],
      });
    expect(sent).toHaveLength(3);
    expect(rows().every((r) => r.status === "failed")).toBe(true);
    // Back up: the next success goes through and is then final.
    result = { ok: true };
    await runEmailEngine({
      db,
      send,
      cfg,
      now: new Date(NOW.getTime() + 25 * 3_600_000),
      detectors: [gradeDetector()],
    });
    expect(sent).toHaveLength(4);
  });

  it("counts a dry run toward the budget only while in dry-run mode", async () => {
    person("ann");
    setEngineMode(db, "dry_run");
    await runEmailEngine({ db, send, cfg, now: NOW, detectors: [gradeDetector()] });
    setEngineMode(db, "live");
    const other: Detector = (ctx) => [
      {
        kind: "winback",
        dedupeKey: `winback:${ctx.studentId}`,
        facts: ["x"],
        build: () => ({ subject: "s", html: "h", text: "t" }),
      },
    ];
    await runEmailEngine({ db, send, cfg, now: new Date(NOW.getTime() + 3_600_000), detectors: [other] });
    expect(sent).toHaveLength(1);
  });

  it("one student failing does not stop the others", async () => {
    person("ann");
    person("bob");
    setEngineMode(db, "live");
    let n = 0;
    const flaky: Detector = (ctx) => {
      if (n++ === 0) throw new Error("boom");
      return gradeDetector()(ctx);
    };
    const run = await runEmailEngine({ db, send, cfg, now: NOW, detectors: [flaky] });
    expect(run.failed).toBe(1);
    expect(sent).toHaveLength(1);
  });

  it("a held lock stops an overlapping tick", async () => {
    person("ann");
    setEngineMode(db, "live");
    const { takeLock } = await import("./settings");
    takeLock(db, NOW);
    const run = await runEmailEngine({ db, send, cfg, now: NOW, detectors: [gradeDetector()] });
    expect(run.considered).toBe(0);
    expect(sent).toHaveLength(0);
  });
});
