import { beforeEach, describe, expect, it, vi } from "vitest";

vi.mock("server-only", () => ({}));
import { eq } from "drizzle-orm";
import { createAccount } from "@/shared/auth/accounts";
import { openDb, type Db } from "@/shared/db/connection";
import { accounts, emailCampaigns, emailSends, studentSegments } from "@/shared/db/schema";
import { emailConfig } from "@/shared/email/config";
import type { EmailMessage } from "@/shared/email/send";
import { parseAudience, resolveAudience, sendCampaign, sendTest, type Campaign } from "./campaigns";
import { unsubscribeAll } from "./preferences";
import { setEngineMode } from "./settings";
import { suppress } from "./store";
import { addTag } from "./tags";

const NOW = new Date("2026-12-11T15:00:00Z");
const cfg = emailConfig({ APP_URL: "https://example.test" });
let db: Db;
let sent: EmailMessage[];
const send = async (m: EmailMessage) => {
  sent.push(m);
  return { ok: true } as const;
};

function user(name: string, stage = "active") {
  const r = createAccount(db, { username: name, email: `${name}@example.com`, passwordHash: "x" });
  if (!r.ok) throw new Error(r.message);
  db.update(accounts).set({ emailVerifiedAt: NOW }).where(eq(accounts.studentId, r.studentId)).run();
  db.insert(studentSegments)
    .values({
      studentId: r.studentId,
      stage: stage as "active",
      signals: [],
      betweenTerms: false,
      engagement: 0,
      computedAt: NOW,
    })
    .run();
  return r.studentId;
}

function campaign(audience = parseAudience([], "", "")): Campaign {
  return db
    .insert(emailCampaigns)
    .values({
      name: "n",
      subject: "News",
      preheader: "p",
      body: "One.\n\nTwo.",
      ctaLabel: "Go",
      ctaPath: "/",
      audience,
    })
    .returning()
    .get();
}

beforeEach(() => {
  db = openDb(":memory:");
  sent = [];
  setEngineMode(db, "live");
});

describe("audience", () => {
  it("filters by stage, tags and excluded tags", () => {
    const a = user("alice", "active");
    const b = user("bob", "lapsed");
    const c = user("cara", "active");
    addTag(db, a, "beta");
    addTag(db, c, "beta");
    addTag(db, c, "vip");
    const names = (x: ReturnType<typeof parseAudience>) =>
      resolveAudience(db, x, "live", NOW)
        .map((r) => r.email.split("@")[0])
        .sort();
    expect(names(parseAudience([], "", ""))).toEqual(["alice", "bob", "cara"]);
    expect(names(parseAudience(["lapsed"], "", ""))).toEqual(["bob"]);
    expect(names(parseAudience([], "beta", "vip"))).toEqual(["alice"]);
    expect(b).toBeTruthy();
  });

  it("leaves out anyone who opted out, is suppressed, or isn't an admin in admins-only mode", () => {
    const a = user("alice");
    user("bob");
    user("cara");
    unsubscribeAll(db, a, NOW);
    suppress(db, "bob@example.com", "bounce");
    expect(resolveAudience(db, parseAudience([], "", ""), "live", NOW).map((r) => r.email)).toEqual([
      "cara@example.com",
    ]);
    expect(resolveAudience(db, parseAudience([], "", ""), "admins_only", NOW).map((r) => r.email)).toEqual(
      ["alice@example.com"].filter(() => false),
    );
  });
});

describe("sending", () => {
  it("sends once to each person with unsubscribe headers and a tracked button, and never twice", async () => {
    user("alice");
    user("bob");
    const c = campaign();
    const res = await sendCampaign(db, c, cfg, send, NOW);
    expect(res).toEqual({ sent: 2, failed: 0, dryRun: 0 });
    expect(sent[0].headers?.["List-Unsubscribe"]).toContain("unsubscribe/one-click");
    expect(sent[0].html).toContain("/e/");
    expect(
      db
        .select()
        .from(emailSends)
        .all()
        .every((r) => r.campaignId === c.id),
    ).toBe(true);
    const again = await sendCampaign(db, c, cfg, send, NOW);
    expect(again).toEqual({ error: "This campaign was already sent." });
    expect(sent).toHaveLength(2);
    expect(db.select().from(emailCampaigns).get()).toMatchObject({ status: "sent", recipientCount: 2 });
  });

  it("refuses when the engine is off, and only logs in a dry run", async () => {
    user("alice");
    const c = campaign();
    setEngineMode(db, "off");
    expect(await sendCampaign(db, c, cfg, send, NOW)).toHaveProperty("error");
    expect(db.select().from(emailCampaigns).get()?.status).toBe("draft");
    setEngineMode(db, "dry_run");
    expect(await sendCampaign(db, c, cfg, send, NOW)).toEqual({ sent: 0, failed: 0, dryRun: 1 });
    expect(sent).toHaveLength(0);
  });

  it("a test goes to the one address and leaves no log row", async () => {
    const res = await sendTest(campaign(), cfg, "me@example.com", send);
    expect(res.ok).toBe(true);
    expect(sent.map((m) => [m.to, m.subject])).toEqual([["me@example.com", "[Test] News"]]);
    expect(db.select().from(emailSends).all()).toHaveLength(0);
  });
});
