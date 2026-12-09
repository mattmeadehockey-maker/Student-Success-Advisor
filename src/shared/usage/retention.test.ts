import { eq } from "drizzle-orm";
import { beforeEach, describe, expect, it } from "vitest";
import { createAccount } from "@/shared/auth/accounts";
import { openDb, type Db } from "@/shared/db/connection";
import { accounts, usageEvents } from "@/shared/db/schema";
import { MIN_COHORT, retentionByWeek } from "./retention";

// Wed 2026-12-23. Weeks (Mon-Sun): Dec 7, Dec 14, Dec 21 (this one).
const NOW = new Date("2026-12-23T12:00:00Z");
let db: Db;
let n = 0;

beforeEach(() => {
  db = openDb(":memory:");
  n = 0;
});

/** A student who signed up on `joined` and used the site on each of `days`. Optionally an admin. */
function student(joined: string, days: string[], admin = false) {
  n++;
  const made = createAccount(db, { username: `u${n}`, email: `u${n}@x.test`, passwordHash: "x" });
  if (!made.ok) throw new Error(made.message);
  db.update(accounts)
    .set({ createdAt: new Date(`${joined}T12:00:00Z`), isAdmin: admin })
    .where(eq(accounts.id, made.accountId))
    .run();
  for (const day of days) db.insert(usageEvents).values({ studentId: made.studentId, feature: "chat", day }).run();
}

describe("retentionByWeek", () => {
  it("is empty with no sign-ups, and ignores admins", () => {
    expect(retentionByWeek(db, NOW)).toEqual({ rows: [], hiddenSmall: 0 });
    student("2026-12-08", ["2026-12-09"], true);
    expect(retentionByWeek(db, NOW).rows).toEqual([]);
  });

  it("gives the share active in each week since sign-up, from the sign-up week itself", () => {
    // Four students joined the week of Dec 7.
    student("2026-12-08", ["2026-12-08", "2026-12-16"]); // week 0 and week 1
    student("2026-12-09", ["2026-12-10"]); // week 0 only
    student("2026-12-10", ["2026-12-22"]); // week 2
    student("2026-12-11", []); // never
    const row = retentionByWeek(db, NOW).rows[0];
    expect(row.week).toBe("2026-12-07");
    expect(row.size).toBe(4);
    expect(row.active.slice(0, 4)).toEqual([2, 1, 1, null]);
    expect(row.cells.slice(0, 4)).toEqual([50, 25, 25, null]); // week 3 (Dec 28) has not started
  });

  it("hides percentages for a cohort under the minimum and counts how many were hidden", () => {
    expect(MIN_COHORT).toBe(3);
    student("2026-12-15", ["2026-12-16"]);
    student("2026-12-16", ["2026-12-17"]);
    const out = retentionByWeek(db, NOW);
    expect(out.rows[0]).toMatchObject({ week: "2026-12-14", size: 2 });
    expect(out.rows[0].cells.every((c) => c === null)).toBe(true);
    expect(out.rows[0].active.slice(0, 3)).toEqual([2, 0, null]);
    expect(out.hiddenSmall).toBe(1);
  });

  it("lists cohorts oldest first and sets the week boundary on Monday", () => {
    for (const d of ["2026-12-06", "2026-12-07", "2026-12-14"]) for (let i = 0; i < 3; i++) student(d, []);
    const rows = retentionByWeek(db, NOW).rows;
    // Sunday Dec 6 belongs to the week of Nov 30; Monday Dec 7 starts a new one.
    expect(rows.map((r) => [r.week, r.size])).toEqual([
      ["2026-11-30", 3],
      ["2026-12-07", 3],
      ["2026-12-14", 3],
    ]);
  });
});
