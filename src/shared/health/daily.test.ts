import { describe, expect, it, vi } from "vitest";
import { createAccount } from "@/shared/auth/accounts";
import { openDb } from "@/shared/db/connection";
import { accounts } from "@/shared/db/schema";
import { eq } from "drizzle-orm";
import { recordUse } from "@/shared/usage/usage";
import { listDaily, rollUp, scoreboard } from "./daily";
import { logHealth } from "./log";

vi.mock("server-only", () => ({}));

const DAY = 86_400_000;

describe("scoreboard roll-up", () => {
  it("counts accounts, sign-ups, active students, AI calls and errors per day, and is safe to run twice", () => {
    const db = openDb(":memory:");
    const now = new Date("2026-12-20T12:00:00Z");
    const mk = (n: string, daysAgo: number) => {
      const r = createAccount(db, { username: n, email: `${n}@example.com`, passwordHash: "x" });
      if (!r.ok) throw new Error(r.message);
      db.update(accounts)
        .set({ createdAt: new Date(now.getTime() - daysAgo * DAY) })
        .where(eq(accounts.id, r.accountId))
        .run();
      return r.studentId;
    };
    const old = mk("old", 30);
    mk("mid", 10);
    const fresh = mk("fresh", 1);
    recordUse(db, old, "chat", now);
    recordUse(db, fresh, "journal", now);
    recordUse(db, fresh, "chat", now);
    logHealth(db, { kind: "ai", ok: true, source: "chat" }, now);
    logHealth(db, { kind: "ai", ok: false, source: "chat", detail: "429" }, now);
    logHealth(db, { kind: "ai", ok: true, source: "advisor-miss" }, now);
    logHealth(db, { kind: "error", ok: false, source: "/x", detail: "Error" }, now);

    rollUp(db, now);
    rollUp(db, now);
    const rows = listDaily(db, 60);
    const today = rows.at(-1)!;
    expect(today).toMatchObject({
      day: "2026-12-20",
      accounts: 3,
      signups: 0,
      active: 2,
      aiCalls: 2,
      aiFailures: 1,
      errors: 1,
    });
    expect(rows.find((r) => r.day === "2026-12-19")).toMatchObject({ signups: 1, accounts: 3 });
    expect(rows.find((r) => r.day === "2026-11-20")).toMatchObject({ signups: 1, accounts: 1 });

    const s = scoreboard(db, now);
    expect(s).toMatchObject({ accounts: 3, signups7: 1, active7: 2, errors7: 1, aiFailureRate7: 50 });
    expect(s.stillActive).toBe(100);
  });

  it("does nothing with no accounts", () => {
    const db = openDb(":memory:");
    rollUp(db);
    expect(listDaily(db, 10)).toEqual([]);
    expect(scoreboard(db).stillActive).toBeNull();
  });
});
